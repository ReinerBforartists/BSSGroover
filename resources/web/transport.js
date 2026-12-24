// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
// Playback and plugin state: Play/Stop, DAW sync, messages from the plugin and saving/restoring the UI state. In a
// plain browser playback uses Web Audio.

// Gate length as a fraction of the step (Gate knob).
function gateFrac() {
  const el = (typeof document !== 'undefined') ? document.getElementById('synGate') : null;
  const v = el ? parseFloat(el.value) : NaN;
  return isFinite(v) ? Math.max(0.1, Math.min(1, v / 100)) : 0.9;
}

// Converts a step array into playback events. offsetBeats shifts the whole block, which assembles a song from blocks.
function stepsToEvents(arr, spb, swing, offsetBeats = 0) {
  const events = [];
  // The loop is as long as the block, also when it ends in rests.
  const totalBeats = offsetBeats + arr.length / spb;
  for (let i = 0; i < arr.length; i++) {
    const head = arr[i];
    if ((!isNoteStep(head) && !head.isAnchor) || head.tie) continue;
    // chord: the step itself plus the further notes starting on it (note-edit-core.js `more`)
    for (const s of (head.more ? [head, ...head.more] : [head])) {
    const beatStart = offsetBeats + i / spb + ((i % 2 === 1) ? (swing * 0.5) / spb : 0);
    const holdBeats = (s.holdSteps || 1) / spb;
    // Velocity of the step, 1..127; missing = 100.
    const vel = (s.vel !== undefined && s.vel !== null) ? Math.max(1, Math.min(127, Math.round(s.vel))) : 100;
    const ev = { midi: s.midi, vel: vel, start: beatStart, len: Math.max(0.02, holdBeats * gateFrac()) };
    if (s.slide) ev.slide = true;   // legato slide into this note (only hand-set notes carry it)
    events.push(ev);
    }
  }
  return { events, totalBeats };
}

/** The C++ scheduler measures one beat as one quarter note (samplesPerBeat =
 *  sampleRate*60/bpm). A model beat lasts (4/denominator) quarter notes, so the
 *  payload carries the scaled BPM — secPerBeat = (4/denominator)*(60/bpm), the same
 *  pulse length as the SMF export. Beats in the payload stay unchanged. */
function effectivePlaybackBpm() {
  const raw = +document.getElementById('bpm').value || 120;
  const den = (typeof denominator === 'function') ? denominator() : 4;
  return raw * (den / 4);
}

// Sync: the DAW tempo as last reported by the plugin (null = none yet, e.g. in a plain browser).
let _hostTempo = null;

/** With "Sync" on, the BPM control is locked and holds the host tempo (decimals included), so
 *  everything that reads #bpm (Play, MIDI export, LFO view) follows it. Returns true if the value changed. */
function bpmSyncApply() {
  const sync = document.getElementById('bpmSync'), el = document.getElementById('bpm');
  if (!sync || !el) return false;
  const on = !!sync.checked;
  const ctrl = el.closest ? el.closest('.ctrl') : null;
  if (ctrl) ctrl.classList.toggle('locked', on);
  el.readOnly = on;
  const before = +el.value;
  el.step = on ? '0.01' : '1';
  el.value = String(on ? (_hostTempo !== null ? Math.round(_hostTempo * 100) / 100 : before) : Math.round(before));
  if (el.dispatchEvent) el.dispatchEvent(new Event('input'));   // display only: no 'change', the blocks are not regenerated
  return +el.value !== before;
}

function onHostTempo(bpm) {
  if (!(bpm > 0)) return;
  _hostTempo = bpm;
  if (!document.getElementById('bpmSync')?.checked) return;
  if (!bpmSyncApply()) return;
  rearmPlayback();
  scheduleCacheState();
}

/** The note lengths are part of the sequence: send it again after the gate changed. */
function resendSequence() {
  if (playing) rearmPlayback(); else armExternalPlayback();
}

function buildSeqPayload(arr) {
  arr = arr || sequence;
  const spb   = +document.getElementById('stepsPerBeat').value || 1;
  // The open block owns the groove feel.
  const b = (typeof findOpenBlock === 'function') ? findOpenBlock() : null;
  const swingFraction = (typeof blockSwingAmount === 'function') ? blockSwingAmount(b) : 0;
  return stepsToEvents(typeof blockRampSteps === 'function' ? blockRampSteps(arr, b) : arr, spb, swingFraction);
}

function _setPlayingUI(on, statusText, playingClassOn) {
  playing = on;
  playToken++;   // kill any stale Web Audio loop token
  document.getElementById('playBtn').classList.toggle('on', on);
  document.getElementById('statusArea').classList.toggle('playing', !!playingClassOn);
  if (statusText) setStatus(statusText, true);
}

// --- Playback source: 'block' (current sequence loop) or
//     'song' (the arranged Song from the Song tab — blocks on the timeline). ---
let playSource = 'block';

function activeSourceArray() {
  // The playback source follows the active tab.
  return sequence;
}

function setPlaySource(name) {
  if (name !== 'block' && name !== 'song') return;
  playSource = name;
  scheduleCacheState();
  armExternalPlayback();
}

// Payload of the active source: the assembled arrangement (song) or the open block.
function activePayload() {
  if (playSource === 'song') {
    return (typeof assembleSongPayload === 'function') ? assembleSongPayload() : { events: [], totalBeats: 0 };
  }
  let arr = activeSourceArray();
  if (!arr || !arr.length) { generateSequence(); arr = activeSourceArray(); }
  return buildSeqPayload(arr);
}

// Output gain of the volume knob: 0..400 % = gain 0..4 (100 % = unity, 400 % = +12 dB, 0 % is silence).
function masterVolGain() {
  const v = parseFloat(document.getElementById('masterVol').value);
  return (Number.isFinite(v) ? v : 100) / 100;
}

// External (DAW-transport-synced) playback: the armed pattern lives in the C++ host scheduler and sounds whenever the
// DAW transport runs, independent of Play/Stop. The DAW plays the Song only, never the open block: in the DAW the notes
// of a block would sound on top of (or instead of) the piano roll. No-op in a plain browser.

// Is there anything in the song? Without it the plugin is a plain synthesizer in the DAW: it plays no notes of its own.
function songHasNotes() {
  if (typeof songEngine === 'undefined' || !songEngine.songSequence) return false;
  return songEngine.songSequence.some((slot) => {
    const b = findBlock(slot.blockId);
    return !!b && stepsToEvents(b.steps, 4).events.length > 0;
  });
}

// What the DAW gets. Empty song: armed with no notes, so tempo, gate steps and synced LFOs still follow the DAW.
// Disarmed only when the song has notes but none of them is to be played (empty loop window).
function syncPayload() {
  const gate = gateFrac() * 100;
  if (!songHasNotes() || typeof assembleSongPayload !== 'function') return { armed: true, gate, events: [], totalBeats: 0 };
  const seq = assembleSongPayload();
  return Object.assign({ armed: seq.events.length > 0, gate }, seq);
}

function armExternalPlayback() {
  if (typeof hostBridge === 'undefined' || !hostBridge.isEmbedded) return;
  hostBridge.send('syncArm', Object.assign({ masterVol: masterVolGain() }, syncPayload()));
}

function hostPlay() {
  // Internal playback ("preview"): starts immediately on the plugin's own clock
  // (BPM knob), independent of the DAW transport.
  const seq = activePayload();
  if (!seq.events.length) { setStatus('nothing to play', false); return; }
  const masterVol = masterVolGain();
  const srcName = (playSource === 'song') ? 'song ' : '';
  hostBridge.send('previewPlay', Object.assign({ bpm: effectivePlaybackBpm(), masterVol, gate: gateFrac() * 100 }, seq));
  _setPlayingUI(true, srcName + (playSource === 'song' && songHasNotes() ? 'playing… · DAW transport plays it in sync' : 'playing…'), true);
}

// Pushes the (possibly regenerated) sequence to the running playback: the internal one keeps its position, the
// DAW-synced one follows, so changes are heard without stop and start.
function rearmPlayback() {
  if (!playing) return;
  if (typeof hostBridge === 'undefined' || !hostBridge.isEmbedded) return;
  // The song is assembled again (also picks up steps per beat and swing); otherwise the steps of the open block.
  const seq = (playSource === 'song')
    ? ((typeof assembleSongPayload === 'function') ? assembleSongPayload() : { events: [], totalBeats: 0 })
    : buildSeqPayload(activeSourceArray());
  const masterVol = masterVolGain();
  hostBridge.send('previewSwap', Object.assign({ bpm: effectivePlaybackBpm(), masterVol, gate: gateFrac() * 100 }, seq));
  armExternalPlayback();
}

function hostStop() {
  // Stops only the internal playback. External (DAW-synced) playback stays armed — it is under
  // DAW transport control.
  hostBridge.send('previewStop');
  _setPlayingUI(false, 'ready', false);
}

function onPlayClick() {
  if (playing) { onStopClick(); return; }   // Play is an on/off button
  if (typeof hostBridge !== 'undefined' && hostBridge.isEmbedded) hostPlay();
  else playSequence().catch(e => console.error(e));
}
function onStopClick() {
  if (typeof hostBridge !== 'undefined' && hostBridge.isEmbedded) hostStop();
  else stopPlayback();
}

// --- Host state snapshot / restore: the C++ side caches this for host project
// save/recall (SerializeState) and pushes it back via 'restoreState' after a
// recall or an editor restart. ---
function collectHostState() {
  const openB = (typeof findOpenBlock === 'function') ? findOpenBlock() : null;
  const state = {
    v: 1,
    mode: openB ? openB.type : ((typeof currentMode !== 'undefined') ? currentMode : 'classic'),
    // The playback source is not saved: it follows the active tab.
    section: (typeof currentSection !== 'undefined') ? currentSection : 'sequencer'
  };
  // The evolution controls are saved once, in song.evo; flat values of a state are read as a fallback.
  const EVO_PERSIST_SKIP = new Set(['exportStretchEvo', 'evoIterations', 'evoMutation', 'evoDrift',
    'octaveDriftEvo', 'evoGrip', 'evoChaos', 'evolutionCurve', 'evoMutationStyle', 'evoRootMode',
    'evoRootInterval', 'evoRootPalette', 'evoRootRange', 'evoSeedValue', 'evoStartBlock']);
  document.querySelectorAll('input[id], select[id]').forEach(el => {
    if (EVO_PERSIST_SKIP.has(el.id) || el.id === 'blockBars' || el.id === 'beatsSelect' || (el.dataset && el.dataset.fxPreset)) return;   // blockBars only shows the open block's length
    if (el.type === 'checkbox') state[el.id] = el.checked;
    else state[el.id] = el.value;
  });
  // Song tab state (block pool + arrangement) is not DOM input — collect it explicitly.
  if (typeof serializeSongState === 'function') Object.assign(state, serializeSongState());
  // Mute state; the key 'mixerParams' is part of the project format.
  if (typeof mixPayloadFromUI === 'function') state.mixerParams = mixPayloadFromUI();
  // Physical engine values: C++ applies them on a host recall without an open editor (Bss::ApplyEngineState).
  if (typeof synthPayloadFromUI === 'function' && typeof fxPayloadFromUI === 'function') {
    try {
      state.engine = { synth: synthPayloadFromUI(), fx: fxPayloadFromUI(),
        mix: Object.assign({ masterVol: masterVolGain() }, typeof mixPayloadFromUI === 'function' ? mixPayloadFromUI() : {}) };
    } catch (e) { console.error('collectHostState: engine values failed', e); }
  }
  return JSON.stringify(state);
}

function applyHostState(text) {
  let st;
  try { st = typeof text === 'string' ? JSON.parse(text) : text; } catch (e) { console.error('restoreState: bad JSON', e); return; }
  if (!st || typeof st !== 'object') return;
  // Old projects and DAW sessions carry the pre-migration sub keys: map them onto osc 3 before anything is applied
  // (the loop below silently drops ids without a control).
  if (typeof migrateLegacySubKeys === 'function') migrateLegacySubKeys(st);
  if (typeof migrateSharedTable === 'function') migrateSharedTable(st);   // old projects carry the shared wavetable table
  if (typeof migrateSharedPulse === 'function') migrateSharedPulse(st);   // old projects carry the shared pulse values and Own PW
  if (typeof migrateOsc3Special === 'function') migrateOsc3Special(st);   // old projects carry the special wave of osc 3 in its own key
  if (typeof resetSynthControls === 'function') resetSynthControls();
  // A state with synth settings but without the Mono entry loads polyphonic.
  const monoEl = document.getElementById('synMono');
  if (monoEl && st.synCutoff !== undefined && st.synMono === undefined) monoEl.checked = false;
  // Without a Level entry: 0 dB.
  const levelEl = document.getElementById('fxLevel');
  if (levelEl && st.synCutoff !== undefined && st.fxLevel === undefined) levelEl.value = 0;
  for (const id of Object.keys(st)) {
    // Reserved keys: meta + Song-tab state (restored below, not DOM inputs).
    if (id === 'v' || id === 'mode' || id === 'section' || id === 'engine'
      || id === 'blocks' || id === 'blockCounter' || id === 'songSequence') continue;
    const el = document.getElementById(id);
    if (!el) continue;
    if (el.type === 'checkbox') el.checked = !!st[id];
    else el.value = st[id];
  }

  // A state with its own tempo but without the Sync entry loads with the switch off.
  const syncEl = document.getElementById('bpmSync');
  if (syncEl) {
    if (st.bpmSync === undefined && st.bpm !== undefined) syncEl.checked = false;
    const bpmEl = document.getElementById('bpm');
    if (bpmEl && st.bpm !== undefined) { bpmEl.step = syncEl.checked ? '0.01' : '1'; bpmEl.value = st.bpm; }
    bpmSyncApply();
  }

  if (st.synthPresetSelect && typeof userSoundAwait === 'function') userSoundAwait(st.synthPresetSelect);

  // Redraw the knobs: setting .value fires no 'input' event.
  if (window.knobRefresh) {
    for (const id of Object.keys(window.knobRefresh)) {
      if (st[id] !== undefined) window.knobRefresh[id]();
    }
  }
  if (window.soundBrowser) window.soundBrowser.refresh();   // the Sounds tab marks the restored sound
  // A stored playback source is ignored: it follows the active tab (setSection below).

  // Restore blocks and arrangement, then open the saved block. Nothing is regenerated: a restore reproduces exactly what
  // was saved.
  if (typeof restoreSongState === 'function') {
    try { restoreSongState(st); } catch (e) { console.error('restoreState: song restore failed', e); }
  }

  // A state without blocks: create the first block from the controls.
  if ((!sequence || !sequence.length) && typeof generateSequence === 'function') {
    try { generateSequence(); } catch (e) { console.error('restoreState: regenerate failed', e); }
  }
  // Mute state; other stored values of it are ignored.
  if (st.mixerParams && typeof applyMixParams === 'function') {
    try { applyMixParams(st.mixerParams); } catch (e) { console.error('restoreState: mixer restore failed', e); }
  }
  if (st.section && typeof setSection === 'function') setSection(st.section);
  if (typeof _updateSynthVal === 'function') { SYNTH_KNOBS.forEach(_updateSynthVal); pushSynthParams(); }
  if (typeof _updateFxVal === 'function') { FX_KNOBS.forEach(_updateFxVal); pushFxParams(); }
  if (typeof syncFxPresets === 'function') syncFxPresets();
  if (typeof syncHiddenOptions === 'function') syncHiddenOptions();   // restored values may set a type that is not offered
  if (typeof syncGateLengthVisibility === 'function') syncGateLengthVisibility();   // G1: a restored length hides the step buttons beyond it
  if (typeof window !== 'undefined' && typeof window.engineViewRedraw === 'function') window.engineViewRedraw();
  scheduleCacheState();   // a loaded project file must also reach the C++ copy that the host saves
  // The restore set #numerator without any event; sync the editor's tracker.
  if (typeof neSyncNumeratorPrev === 'function') { try { neSyncNumeratorPrev(); } catch (e) {} }
}

/** State text for the plugin: collectHostState() plus the sequence for DAW-synced playback, so a reloaded DAW project
 *  plays before the plugin window was ever opened. Not part of project files or the unsaved-changes check. */
function hostCacheText() {
  const state = JSON.parse(collectHostState());
  if (state.engine) state.engine.sync = syncPayload();
  return JSON.stringify(state);
}

let _cacheStateTimer = null;
function scheduleCacheState() {
  if (typeof hostBridge === 'undefined' || !hostBridge.isEmbedded) return;
  if (_cacheStateTimer) clearTimeout(_cacheStateTimer);
  _cacheStateTimer = setTimeout(() => {
    try { hostBridge.send('cacheState', { text: hostCacheText() }); } catch (e) { console.error(e); }
  }, 250);
}

/** Messages of the plugin that concern playback and state (embedded only). */
function initHostMessages() {
  hostBridge.on('exportResult', (p) => {
    if (!p) return;
    if (p.ok)            setStatus('MIDI exported: ' + (p.path || ''), false);
    else if (p.cancelled) setStatus('export cancelled', false);
    else                 setStatus('export failed' + (p.error ? ': ' + p.error : ''), false);
  });

  hostBridge.on('playPos', (p) => {
    if (!p) return;
    _playheadFrac = (p.beat >= 0 && p.totalBeats > 0) ? (p.beat / p.totalBeats) : -1;
    // Without the preview running the position is the DAW's, which plays the song: it says nothing about the open block.
    if (playSource === 'block' && !playing) _playheadFrac = -1;
    drawPlayhead(_playheadFrac);
    // Timeline playhead: only meaningful while playing the arranged Song — there
    // p.beat is the position relative to the payload. With an active loop window
    // the payload starts at loopStart, so add it back for the absolute song beat.
    if (typeof tlSetPlayheadBeat === 'function') {
      let absBeat = -1;
      if (playSource === 'song' && p.beat >= 0) {
        const loop = (typeof getTlLoop === 'function') ? getTlLoop() : null;
        absBeat = p.beat + (loop ? loop.start : 0);
      }
      tlSetPlayheadBeat(absBeat);
    }
  });

  hostBridge.on('limMeter', (p) => { if (p && typeof limScopePush === 'function') limScopePush(+p.in, +p.out, +p.gain); if (p && typeof compMeterPush === 'function') compMeterPush(p.comp); });
  hostBridge.on('hostTempo', (p) => { if (p) onHostTempo(+p.bpm); });
  // The DAW transport started: the plugin stopped the internal playback, the Play button follows.
  hostBridge.on('previewStopped', () => { if (playing) _setPlayingUI(false, 'DAW is playing', false); });

  hostBridge.on('restoreState', (p) => {
    if (p && p.text) applyHostState(p.text);
    SYNTH_KNOBS.forEach(_updateSynthVal);   // refresh knob displays after restore
    pushSynthParams();                      // restored values must also reach the C++ engine
    hostBridge.send('mixParams', { masterVol: masterVolGain() });   // restored volume: also for MIDI keyboard play
    document.getElementById('volVal').textContent = document.getElementById('masterVol').value + ' %';
    if (typeof _updateFxVal === 'function') { FX_KNOBS.forEach(_updateFxVal); pushFxParams(); }
  });

  // Native drag-out replies (timeline.js): both arrive only after the OS drag has ended or
  // failed, so they clear the one-shot flag and let the next gesture hand over again. A real
  // export error only warns.
  hostBridge.on('dragExportReady', () => {
    if (typeof tlResetDragOut === 'function') tlResetDragOut();
  });
  hostBridge.on('dragExportFailed', (p) => {
    if (typeof tlResetDragOut === 'function') tlResetDragOut();
    if (p && p.error) console.warn('native drag export failed: ' + p.error);
  });
}

/** Export button of the Evolution panel (the File menu clicks it). */
function initEvoExport() {
  document.getElementById('exportEvoBtn').addEventListener('click', async () => {
    setStatus('exporting...', true);
    await new Promise(resolve => setTimeout(resolve, 10));
    try {
      // Use the buffered chain from the preview.
      // If it's empty for some reason, generate it once.
      let evoSeq = currentEvoChain;
      if (!evoSeq || evoSeq.length === 0) {
        evoSeq = generateEvolutionaryChain();
        currentEvoChain = evoSeq;
      }

      exportMidi(evoSeq);
      setStatus('MIDI exported', false);
    } catch (e) {
      console.error(e);
      setStatus('Error during export', false);
    }
  });
}

/** Mouse wheel on the volume slider and on every dropdown (one entry per notch). */
function initWheelControls() {
  // Mousewheel on masterVol (plain range slider, not a knob)
  document.getElementById('masterVol')?.addEventListener('wheel', (e) => {
    e.preventDefault();
    const slider = document.getElementById('masterVol');
    const step = parseFloat(slider.step) || 1;
    const min  = parseFloat(slider.min) || 0;
    const max  = parseFloat(slider.max) || 100;
    const dir  = e.deltaY < 0 ? 1 : -1;
    const newVal = Math.min(max, Math.max(min, parseFloat(slider.value) + dir * step));
    slider.value = newVal;
    slider.dispatchEvent(new Event('input'));
    slider.dispatchEvent(new Event('change'));
  }, { passive: false });

  // Mousewheel on select dropdowns — cycle through options
  // The whole .ctrl container is the hit-box so it works even when zoomed.
  document.querySelectorAll('select').forEach(sel => {
    // Use the parent .ctrl as hit-box if available, otherwise the select itself
    const hitTarget = sel.closest('.ctrl') || sel;
    hitTarget.addEventListener('wheel', (e) => {
      // Only act when the pointer is actually over this element
      // (prevents stealing scroll from siblings)
      e.preventDefault();
      const dir = e.deltaY < 0 ? -1 : 1;
      const n = sel.options.length;
      // The sound list goes round in both directions; the other lists stop at their ends and skip
      // entries the interface hides.
      let newIdx;
      if (sel.id === 'synthPresetSelect') {
        newIdx = sel.selectedIndex < 0 ? (dir > 0 ? 0 : n - 1) : (sel.selectedIndex + dir + n) % n;
      } else {
        newIdx = sel.selectedIndex;
        for (let i = sel.selectedIndex + dir; i >= 0 && i < n; i += dir) {
          if (!sel.options[i].hidden) { newIdx = i; break; }
        }
      }
      if (newIdx !== sel.selectedIndex) {
        sel.selectedIndex = newIdx;
        sel.dispatchEvent(new Event('change'));
      }
    }, { passive: false });
  });
}

/** The knobs of the Engine tab: formatted values, and the payloads to the plugin. Bound after initKnobs(). */
function initEngineKnobs() {
  const bind = (ids, show, push) => ids.forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    show(id);                             // initial display (overrides the raw value of initKnobs)
    el.addEventListener('input', () => show(id));
    el.addEventListener('change', push);  // drag end / wheel notch / typed value
    if (el.options && typeof syncHiddenOptions === 'function') el.addEventListener('change', syncHiddenOptions);
  });
  const embedded = () => typeof hostBridge !== 'undefined' && hostBridge.isEmbedded;

  bind(SYNTH_KNOBS, (id) => _updateSynthVal(id), () => pushSynthParams());
  document.getElementById('synGate')?.addEventListener('change', resendSequence);
  // G1: the pattern length hides the step buttons beyond it while it is dragged (the payload follows on change).
  document.getElementById('synGateLen')?.addEventListener('input', () => { if (typeof syncGateLengthVisibility === 'function') syncGateLengthVisibility(); });
  // Oscillator selects and the oscillator on/off switches are no knobs: just send on change.
  ['synOsc1', 'synOsc2', 'synOsc1On', 'synOsc2On', 'synOsc3Wave', 'synOsc3On'].forEach(id => document.getElementById(id)?.addEventListener('change', pushSynthParams));
  window.synthFmt = SYNTH_FMT;   // the knobs format their values with it
  // The interface is the source of truth: send the control state to the engine on load.
  if (embedded()) pushSynthParams();

  bind(FX_KNOBS, (id) => _updateFxVal(id), () => pushFxParams());
  if (typeof initFxPresets === 'function') initFxPresets();
  window.synthFmt = Object.assign(window.synthFmt || {}, FX_FMT);
  if (embedded()) pushFxParams();
  if (typeof syncHiddenOptions === 'function') syncHiddenOptions();   // start state: the unoffered types stay hidden
  if (typeof syncGateLengthVisibility === 'function') syncGateLengthVisibility();   // G1 start state: length 32 shows all steps
}

function initTransport() {
  document.addEventListener('input', () => scheduleCacheState(), true);
  document.addEventListener('change', () => scheduleCacheState(), true);
  if (typeof hostBridge !== 'undefined' && hostBridge.isEmbedded) initHostMessages();

  document.getElementById('playBtn').addEventListener('click', onPlayClick);
  bpmSyncApply();   // on by default: lock the BPM knob from the start
  document.getElementById('bpmSync')?.addEventListener('change', () => {
    if (bpmSyncApply()) rearmPlayback();
    scheduleCacheState();
  });
  initEvoExport();

  ['scale','root','anchorPattern','anchorOnbeat','anchorMelodyPos','arpChord','arpPattern','arpOctaves'].forEach(id=>{
    document.getElementById(id)?.addEventListener('change',generateSequence);
  });

  document.addEventListener('keydown',e=>{
    if(e.code==='Space'&&e.target.tagName!=='INPUT'&&e.target.tagName!=='SELECT'){
      e.preventDefault();
      if(playing)onStopClick(); else onPlayClick();
    }
  });

  document.getElementById('presetSelect').addEventListener('change', (e) => {
    applyPreset(e.target.value);
  });
  initWheelControls();

  // UI Listeners for Root Constraints
  document.getElementById('evoRootPalette')?.addEventListener('input', (e) => {
    document.getElementById('evoRootPalVal').textContent = e.target.value;
    syncRootConstraints();
  });
  document.getElementById('evoRootRange')?.addEventListener('input', (e) => {
    document.getElementById('evoRootRangeVal').textContent = e.target.value;
    syncRootConstraints();
  });

  applyModeUI();
  // Random starting seeds
  document.getElementById('seedValue').value = Math.floor(Math.random() * 9999999);
  document.getElementById('evoSeedValue').value = Math.floor(Math.random() * 9999999);
  generateSequence();
  initKnobs();
  if (typeof engineViewInit === 'function') engineViewInit();   // Engine tab graphs (engine-view.js), after the knobs exist
  initEngineKnobs();
}
