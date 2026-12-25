// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
// WebAudio playback (plain browser) and MIDI file export.

// =========================================
// AUDIO ENGINE (WEB AUDIO API)
// =========================================

function getAudio() {
  if (!audioCtx) audioCtx=new (window.AudioContext||window.webkitAudioContext)();
  return audioCtx;
}

let activeGains = [];

function playNote(ctx, midi, dur, velocity) {
  if (!audioCtx) return;
  dur = Math.max(0.05, dur);
  const freq = 440 * Math.pow(2, (midi - 69) / 12);
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const filt = ctx.createBiquadFilter();
  filt.type = 'lowpass'; filt.frequency.value = 1600; filt.Q.value = 3;
  osc.type = 'sawtooth';

  const masterVol = parseInt(document.getElementById('masterVol')?.value || 50) / 100;
  const velFactor = velocity / 127;
  const maxAmp = 0.25 * masterVol;
  const currentMax = maxAmp * velFactor;

  const t0 = ctx.currentTime;
  osc.frequency.setValueAtTime(freq, t0);
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(currentMax, t0 + 0.02);
  gain.gain.setValueAtTime(currentMax * 0.8, t0 + Math.max(0.03, dur - 0.06));
  gain.gain.linearRampToValueAtTime(0, t0 + dur);

  osc.connect(filt); filt.connect(gain); gain.connect(ctx.destination);
  osc.start(t0); osc.stop(t0 + dur + 0.02);
  activeGains.push(gain);
  osc.onended = () => { activeGains = activeGains.filter(g => g !== gain); };
}

/** Sustained version of playNote(): sounds until the returned function is called. */
function holdNote(ctx, midi, velocity) {
  if (!audioCtx) return function () {};
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const filt = ctx.createBiquadFilter();
  filt.type = 'lowpass'; filt.frequency.value = 1600; filt.Q.value = 3;
  osc.type = 'sawtooth';
  const masterVol = parseInt(document.getElementById('masterVol')?.value || 50) / 100;
  const t0 = ctx.currentTime;
  osc.frequency.setValueAtTime(440 * Math.pow(2, (midi - 69) / 12), t0);
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(0.2 * masterVol * (velocity / 127), t0 + 0.02);
  osc.connect(filt); filt.connect(gain); gain.connect(ctx.destination);
  osc.start(t0);
  return function () {
    const t = ctx.currentTime;
    gain.gain.cancelScheduledValues(t);
    gain.gain.setValueAtTime(gain.gain.value, t);
    gain.gain.linearRampToValueAtTime(0, t + 0.06);
    osc.stop(t + 0.08);
  };
}

async function playSequence() {
  if (!sequence.length) generateSequence();
  const ctx = getAudio();
  if (ctx.state === 'suspended') await ctx.resume().catch(() => { });

  playing = true;
  playToken++;
  const token = playToken;

  document.getElementById('playBtn').classList.add('on');
  document.getElementById('statusArea').classList.add('playing');
  setStatus('playing…', true);

  let nextStepTime = ctx.currentTime + 0.02;
  let i = 0;

  while (playing && token === playToken) {
    const bpm          = +document.getElementById('bpm').value;
    const stepsPerBeat = +document.getElementById('stepsPerBeat').value;
    // One beat lasts (4/denominator) quarter notes — secPerBeat = (4/den)*(60/bpm),
    // the same pulse length as the SMF export and the C++ scheduler payload.
    const den          = (typeof denominator === 'function') ? denominator() : 4;
    const stepDur      = (4 / den) * 60 / bpm / stepsPerBeat;
    // Swing for the scheduler preview: from the open block's feel.
    const openB = (typeof findOpenBlock === 'function') ? findOpenBlock() : null;
    const swingFraction = (openB && typeof blockSwingAmount === 'function') ? blockSwingAmount(openB) : 0;
    const swingOffset = (i % 2 === 1) ? stepDur * swingFraction * 0.5 : 0;
    const targetTime = nextStepTime + swingOffset;

    const waitMs = Math.max(0, (targetTime - ctx.currentTime) * 1000);
    await sleep(waitMs);

    if (i >= sequence.length) i = i % sequence.length;
    highlightStep(i);
    const s = (typeof blockRampSteps === 'function' ? blockRampSteps(sequence, openB) : sequence)[i];

    if (!s.tie && (isNoteStep(s) || s.isAnchor)) for (const n of (s.more ? [s, ...s.more] : [s])) {
      // Step velocity (missing = 100, clamped to 1..127).
      const vel = (n.vel !== undefined && n.vel !== null) ? Math.max(1, Math.min(127, Math.round(n.vel))) : 100;
      const heldDur = stepDur * (n.holdSteps || 1);
      // A small fixed gap (a fraction of one step) before the note-off keeps consecutive notes apart. It does not grow with
      // the held steps, so long notes do not end early.
      const noteDur = Math.max(0.03, heldDur - stepDur * 0.1);
      playNote(ctx, n.midi, noteDur, vel);
    }
    nextStepTime += stepDur;
    i++;

    if (i >= sequence.length) {
      i = 0;
    }
  }

  highlightStep(-1);
  document.getElementById('playBtn').classList.remove('on');
  document.getElementById('statusArea').classList.remove('playing');
  setStatus('ready', false);
}

function sleep(ms){return new Promise(r=>setTimeout(r,ms));}

function stopPlayback(){
  playing=false; playToken++;
  if (audioCtx) {
    const t = audioCtx.currentTime;
    activeGains.forEach(g => {
      try { g.gain.cancelScheduledValues(t); g.gain.linearRampToValueAtTime(0, t + 0.02); } catch(e){}
    });
    activeGains = [];
  }
  document.getElementById('playBtn').classList.remove('on');
  document.getElementById('statusArea').classList.remove('playing');
  highlightStep(-1);
  setStatus('ready', false);
}

function setStatus(t,p){
  document.getElementById('statusText').textContent = t;
}

// --- BINARY MIDI EXPORT ENGINE ---

/**
 * Implements Variable Length Quantity (VLQ) encoding.
 * This is a requirement of the Standard MIDI File (SMF) specification for
 * encoding delta-times and length values.
 */
function vlq(n) {
  n = Math.max(0, n | 0);
  const buf = [n & 0x7f];
  n >>>= 7;
  while (n > 0) {
    buf.unshift((n & 0x7f) | 0x80);
    n >>>= 7;
  }
  return buf;
}

function eventsToTrack(evts) {
  evts.sort((a, b) => a.tick - b.tick);
  const out = [];
  let lastTick = 0;
  for (const ev of evts) {
    const delta = ev.tick - lastTick;
    if (delta < 0) continue;
    out.push(...vlq(delta), ...ev.data);
    lastTick = ev.tick;
  }
  return out;
}

/**
 * Assembles the Standard MIDI File (SMF) binary structure.
 * Creates the header chunk (MThd) and the track chunks (MTrk).
 */
function buildSmf(tracks) {
  const tpq=480;
  const hdr=new Uint8Array([0x4d,0x54,0x68,0x64,0,0,0,6,0,1,0,tracks.length,(tpq>>8)&0xff,tpq&0xff]);
  const chunks=[hdr];
  for(const tr of tracks){
    const c=new Uint8Array(8+tr.length);
    c.set([0x4d,0x54,0x72,0x6b],0);
    c[4]=(tr.length>>24)&0xff;c[5]=(tr.length>>16)&0xff;c[6]=(tr.length>>8)&0xff;c[7]=tr.length&0xff;
    c.set(tr,8); chunks.push(c);
  }
  const tot=chunks.reduce((n,c)=>n+c.length,0);
  const out=new Uint8Array(tot); let off=0;
  for(const c of chunks){out.set(c,off);off+=c.length;}
  return out;
}

/** MIDI file of a block sequence. stepsPerBar names the control to read ('exportStretch' or 'exportStretchEvo'). */
function buildBlockSmfBytes(seq, stepsPerBar, block) {
  const swing = (typeof blockSwingAmount === 'function') ? blockSwingAmount(block) : 0;
  const tpq   = 480;
  if (typeof blockRampSteps === 'function') seq = blockRampSteps(seq, block);

  /** One beat is TPQ * (4 / denominator) ticks, one bar beatsPerBar() beats; the selected steps per bar give the
   *  length of one step. */
  const beatsInBar = (typeof beatsPerBar === 'function') ? beatsPerBar() : 4;
  const den = (typeof denominator === 'function') ? denominator() : 4;
  const denLog2 = Math.log2(den);
  const ticksPerStep = beatsInBar * tpq * (4 / den) / stepsPerBar;

  const metaTrack = [...eventsToTrack([
    { tick: 0, data: [0xff, 0x58, 0x04, beatsInBar, denLog2, 24, 8] }
  ]), ...vlq(0), 0xff, 0x2f, 0x00];

  const noteEvts = [];

  for (let i = 0; i < seq.length; i++) {
    const head = seq[i];
    if (!isNoteStep(head) && !head.isAnchor) continue;
    if (head.tie) continue;
    for (const s of (head.more ? [head, ...head.more] : [head])) {

    // Calculate absolute position based on the stretched ticksPerStep
    const stepPosition = i * ticksPerStep;
    const swingOffset = (i % 2 === 1) ? (ticksPerStep * swing * 0.5) : 0;
    const startTick = Math.round(stepPosition + swingOffset);

    // Duration also scales with the stretched ticksPerStep
    const holdTicks = Math.round((s.holdSteps || 1) * ticksPerStep);
    const endTick   = startTick + holdTicks - 2;

    // Step velocity (missing = 100, clamped to 1..127) — the SMF carries the
    // edited dynamics; blocks without a vel field export as 100 unchanged.
    const velocity = (s.vel !== undefined && s.vel !== null) ? Math.max(1, Math.min(127, Math.round(s.vel))) : 100;

    noteEvts.push({ tick: startTick, type: 'on',  data: [0x90, s.midi, velocity] });
    noteEvts.push({ tick: endTick,   type: 'off', data: [0x80, s.midi, 0] });
    }
  }

  // Sort events by tick, then ensure 'off' comes before 'on' for the same tick
  noteEvts.sort((a, b) => a.tick - b.tick || (a.type === 'off' ? -1 : 1));
  const noteTrack = [...eventsToTrack(noteEvts), ...vlq(0), 0xff, 0x2f, 0x00];
  return buildSmf([metaTrack, noteTrack]);
}

/** Exports the current or a given sequence as a MIDI file. A given sequence is an evolution export and reads
 *  #exportStretchEvo, otherwise #exportStretch applies. */
function exportMidi(customSequence = null) {
  const seqToExport = customSequence || sequence;
  if (!seqToExport.length) {
    alert("No sequence to export!");
    return;
  }

  const stretchId = customSequence ? 'exportStretchEvo' : 'exportStretch';
  const stepsPerBar = +document.getElementById(stretchId).value;

  // One MIDI builder for single-block and all-blocks export. Block swing: standard exports use the open block's feel.
  const b = (!customSequence && typeof findOpenBlock === 'function') ? findOpenBlock() : null;
  const smf = buildBlockSmfBytes(seqToExport, stepsPerBar, b);
  const suggestedName = customSequence ? 'berliner-schule-evolution.mid' : 'berliner-schule.mid';

  if (typeof hostBridge !== 'undefined' && hostBridge.isEmbedded) {
    // In the plugin the bytes go to C++, which shows the save dialog.
    let bin = '';
    const CH = 0x8000;
    for (let i = 0; i < smf.length; i += CH) bin += String.fromCharCode.apply(null, smf.subarray(i, i + CH));
    hostBridge.send('exportMidi', { data: btoa(bin), suggestedFilename: suggestedName });
    setStatus('MIDI export…', true);
    return;
  }

  const a   = document.createElement('a');
  a.href    = URL.createObjectURL(new Blob([smf], { type: 'audio/midi' }));
  a.download = suggestedName;
  a.click();
  URL.revokeObjectURL(a.href);
  setStatus('MIDI exported', false);
}

/** MIDI file of a song payload (events {midi, vel, start, len} in beats, 480 ticks per quarter). */
function buildSongSmfBytes(events, startBeatShift) {
  const tpq = 480;
  const bpm = +document.getElementById('bpm').value || 120;
  const usPerQuarter = Math.round(60000000 / bpm);

  // Meta track: tempo (from the controller) + TimeSig with the current time signature.
  const beatsInBar = (typeof beatsPerBar === 'function') ? beatsPerBar() : 4;
  const den = (typeof denominator === 'function') ? denominator() : 4;
  const denLog2 = Math.log2(den);
  const metaTrack = [...eventsToTrack([
    { tick: 0, data: [0xff, 0x51, 0x03, (usPerQuarter >> 16) & 0xff, (usPerQuarter >> 8) & 0xff, usPerQuarter & 0xff] },
    { tick: 0, data: [0xff, 0x58, 0x04, beatsInBar, denLog2, 24, 8] }
  ]), ...vlq(0), 0xff, 0x2f, 0x00];

  // Note track: payload events — beats → ticks (1 beat = tpq * (4 / denominator),
  // the same pulse length as the block export).
  const noteEvts = [];
  for (const e of events) {
    const startTick = Math.round((e.start - startBeatShift) * tpq * (4 / den));
    const endTick = Math.max(startTick + 1, Math.round((e.start + e.len - startBeatShift) * tpq * (4 / den)));
    noteEvts.push({ tick: startTick, type: 'on',  data: [0x90, e.midi, e.vel || 100] });
    noteEvts.push({ tick: endTick,   type: 'off', data: [0x80, e.midi, 0] });
  }
  // Sort by tick; for the same tick 'off' before 'on' (as in the block export).
  noteEvts.sort((a, b) => a.tick - b.tick || (a.type === 'off' ? -1 : 1));
  const noteTrack = [...eventsToTrack(noteEvts), ...vlq(0), 0xff, 0x2f, 0x00];

  return buildSmf([metaTrack, noteTrack]);
}

/** SMF bytes (base64) of selected clips, for dragging them into a DAW. slotIndices are indices of songSequence; without
 *  usable indices fallbackIndex is exported. The events come from assembleSongPayload(), so they match playback. The
 *  file starts at the first chosen clip; notes that began before it are dropped. Returns null if nothing is left. */
function selectedSlotsSmfBase64(indices, fallbackIndex) {
  const seq = songEngine.songSequence;
  let idxs = Array.isArray(indices) ? indices.filter((i) => Number.isInteger(i) && i >= 0 && i < seq.length) : [];
  if (!idxs.length) {
    const f = Number.isInteger(fallbackIndex) && fallbackIndex >= 0 && fallbackIndex < seq.length ? fallbackIndex : -1;
    if (f === -1) return null;
    idxs = [f];
  }

  const payload = assembleSongPayload();
  if (!payload.events.length) return null;

  // Events per slot: the loop copies of a block are consecutive in the
  // payload, so each event belongs to exactly one slot — the one whose
  // [startBeat, startBeat + span * loopCount) window contains its beat.
  const chosen = idxs.map((i) => {
    const b = findBlock(seq[i].blockId);
    const spb = +document.getElementById('stepsPerBeat').value || 1;
    const span = b && b.steps.length ? b.steps.length / spb : 0;
    return { i, start: seq[i].startBeat, end: seq[i].startBeat + span * (seq[i].loopCount || 1) };
  });

  let shift = Infinity;
  const picked = [];
  for (const e of payload.events) {
    const c = chosen.find((c) => e.start >= c.start - 1e-9 && e.start < c.end - 1e-9);
    if (!c) continue;
    shift = Math.min(shift, c.start);
    picked.push(e);
  }
  if (!picked.length || !isFinite(shift)) return null;

  const smf = buildSongSmfBytes(picked, shift);
  let bin = '';
  const CH = 0x8000;
  for (let i = 0; i < smf.length; i += CH) bin += String.fromCharCode.apply(null, smf.subarray(i, i + CH));
  return btoa(bin);
}

/** Export Song: the arrangement as one .mid file with the events of assembleSongPayload(), the same as playback. In the
 *  plugin the bytes go to C++ ('exportMidi'), a browser downloads them. An empty arrangement only shows a message. */
async function exportSongMidi() {
  const payload = assembleSongPayload();
  if (!payload.events.length) {
    await _bssgrooverConfirm('Export Song', 'No arrangement to export — the timeline is empty.', 'OK');
    return;
  }

  const smf = buildSongSmfBytes(payload.events, 0);

  // Filename bssgroover-song-{timestamp}.mid (same format as defaultProjectFilename).
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  const suggestedName = 'bssgroover-song-' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + '.mid';

  if (typeof hostBridge !== 'undefined' && hostBridge.isEmbedded) {
    // In the plugin the bytes go to C++, which shows the save dialog.
    let bin = '';
    const CH = 0x8000;
    for (let i = 0; i < smf.length; i += CH) bin += String.fromCharCode.apply(null, smf.subarray(i, i + CH));
    hostBridge.send('exportMidi', { data: btoa(bin), suggestedFilename: suggestedName });
    setStatus('Song export…', true);
    return;
  }

  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([smf], { type: 'audio/midi' }));
  a.download = suggestedName;
  a.click();
  URL.revokeObjectURL(a.href);
  setStatus('Song exported', false);
}

/** Export All Blocks: one .mid file per block, named after the block (duplicates: name-2, name-3). In the plugin one
 *  'exportBlocks' message asks once for a file name prefix; a browser downloads the files one after the other. */
async function exportAllBlocksMidi() {
  if (!blocks.length) {
    await _bssgrooverConfirm('Export All Blocks', 'No blocks to export — the block pool is empty.', 'OK');
    return;
  }

  // Slugify + deduplication (name, name-2, name-3) like HandleExportBlocks.
  const slug = (str) => String(str || 'block').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || 'block';
  const stepsPerBar = +document.getElementById('exportStretch').value;

  // One shared timestamp for the whole batch.
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  const stamp = d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes());

  const toB64 = (bytes) => {
    let bin = '';
    const CH = 0x8000;
    for (let i = 0; i < bytes.length; i += CH) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
    return btoa(bin);
  };

  const files = [];
  const used = new Set();
  for (const b of blocks) {
    let name = slug(b.name);
    let unique = name;
    // Set.add() returns the Set itself (always truthy) — check membership with has().
    for (let n = 2; used.has(unique); n++) unique = name + '-' + n;
    used.add(unique);
    const smf = buildBlockSmfBytes(b.steps || [], stepsPerBar, b);
    files.push({ name: unique, data: toB64(smf), bytes: smf });
  }

  if (typeof hostBridge !== 'undefined' && hostBridge.isEmbedded) {
    // In the plugin: one 'exportBlocks' message, one save dialog, one file per block.
    hostBridge.send('exportBlocks', {
      files: files.map((f) => ({ name: f.name, data: f.data })),
      suggestedFilename: 'bssgroover-blocks-' + stamp + '.mid'
    });
    setStatus('Blocks export…', true);
    return;
  }

  // Standalone: blob downloads in sequence with 200 ms offset (browser prompts per file).
  files.forEach((f, i) => {
    setTimeout(() => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([f.bytes], { type: 'audio/midi' }));
      a.download = 'bssgroover-block-' + f.name + '-' + stamp + '.mid';
      a.click();
      URL.revokeObjectURL(a.href);
    }, i * 200);
  });
  setStatus('Blocks exported (' + files.length + ')', false);
}
