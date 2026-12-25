// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
// Undo/redo of the program: one history for sound, curves, notes and song, in the order of the changes. An entry is the
// whole state (collectHostState) from before one action of the user - a knob drag, a drawn curve, a loaded sound. The
// state is taken when the action starts, so what the DAW changes on its own in between is not part of it.

const HISTORY_MAX = 100;
// View and monitoring settings: they make no entry of their own and undo leaves them as they are.
const HISTORY_VIEW = ['v', 'mode', 'section', 'engine', 'openBlockId', 'mixerParams', 'masterVol', 'loadProjectInput', 'devToolsToggle',
  'soundRandomLevel', 'neZoom', 'tlZoom', 'shapeSelect', 'vcfPreset', 'envPreset', 'lfoCurvePreset', 'lfoGridX', 'lfoGridY', 'lfoSnap'];
const _history = { undo: [], redo: [], before: null, timer: null, down: false };

function historyState() { return JSON.parse(collectHostState()); }

/** Which parts differ between two states: the sound, the song arrangement, the blocks, anything at all. */
function historyDiff(a, b) {
  const t = (x) => JSON.stringify(x === undefined ? null : x);
  const differs = (keys) => keys.some((k) => t(a[k]) !== t(b[k]));
  const d = {
    sound: a.synthPresetSelect !== b.synthPresetSelect || Object.keys(Object.assign({}, a, b)).some((k) => /^(syn|fx)/.test(k)
      && HISTORY_VIEW.indexOf(k) < 0 && a[k] !== b[k]),
    song: differs(['songSequence', 'loopStart', 'loopEnd']),
    blocks: differs(['blocks'])
  };
  // Opening another block shows its settings in the controls: that alone is no change.
  const navigation = a.openBlockId !== b.openBlockId && !d.sound && !d.song && !d.blocks;
  d.any = !navigation && Object.keys(Object.assign({}, a, b)).some((k) => HISTORY_VIEW.indexOf(k) < 0 && t(a[k]) !== t(b[k]));
  return d;
}

function historyBegin() {
  if (_history.before) return;
  try { _history.before = historyState(); } catch (e) { console.error('history', e); }
}

/** Closes the running action: an entry if it changed something. */
function historyCommit() {
  clearTimeout(_history.timer);
  const before = _history.before;
  _history.before = null;
  if (!before) return;
  try {
    if (!historyDiff(before, historyState()).any) return;
    _history.undo.push(before);
    if (_history.undo.length > HISTORY_MAX) _history.undo.shift();
    _history.redo.length = 0;
  } catch (e) { console.error('history', e); }
}

/** New or loaded project: the entries belong to the old one. */
function historyClear() {
  clearTimeout(_history.timer);
  _history.undo.length = _history.redo.length = 0;
  _history.before = null;
}

function historyCanUndo() { historyCommit(); return _history.undo.length > 0; }
function historyCanRedo() { historyCommit(); return _history.redo.length > 0; }

/** Restores the entry and shows the tab where it changes something. */
function historyStep(from, to) {
  historyCommit();
  const target = _history[from].pop();
  if (!target) return false;
  const now = historyState();
  _history[to].push(now);
  const d = historyDiff(now, target);
  const here = now.section;
  const visible = (here === 'song' && (d.song || d.blocks)) || (here === 'sequencer' && d.blocks && !d.song)
    || ((here === 'synth' || here === 'sounds') && d.sound);
  const section = visible ? here : d.song ? 'song' : d.blocks ? 'sequencer' : d.sound ? 'synth' : here;
  const st = Object.assign({}, target, { section });
  HISTORY_VIEW.forEach((k) => { if (k !== 'section' && k !== 'openBlockId' && now[k] !== undefined) st[k] = now[k]; });
  delete st.engine;
  if (d.blocks) {   // open the block that changes
    const old = new Map((now.blocks || []).map((b) => [b.id, JSON.stringify(b)]));
    const changed = (target.blocks || []).filter((b) => old.get(b.id) !== JSON.stringify(b));
    if (changed.length && !changed.some((b) => b.id === now.openBlockId)) st.openBlockId = changed[0].id;
    else st.openBlockId = (target.blocks || []).some((b) => b.id === now.openBlockId) ? now.openBlockId : target.openBlockId;
  } else st.openBlockId = now.openBlockId;
  // another sound starts from silence, like any change of sound
  if (now.synthPresetSelect !== target.synthPresetSelect && typeof pushSoundChange === 'function') pushSoundChange();
  applyHostState(st);
  if (typeof rearmPlayback === 'function') rearmPlayback();
  return true;
}

function historyUndo() {
  const ok = historyStep('undo', 'redo');
  if (typeof setStatus === 'function') setStatus(ok ? 'Undo' : 'Nothing to undo', false);
  return ok;
}
function historyRedo() {
  const ok = historyStep('redo', 'undo');
  if (typeof setStatus === 'function') setStatus(ok ? 'Redo' : 'Nothing to redo', false);
  return ok;
}

function initHistory() {
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
  const isTyping = (t) => !!t && (t.tagName === 'TEXTAREA' || (t.tagName === 'INPUT' && (t.type === 'text' || t.type === 'number')));
  const isShortcut = (e) => (e.ctrlKey || e.metaKey) && !e.altKey && /^[zy]$/i.test(e.key || '');
  // an action ends a moment after the last release, so that wheel steps and follow-up work count into it
  const later = () => {
    clearTimeout(_history.timer);
    _history.timer = setTimeout(() => { if (!_history.down) historyCommit(); }, 350);
  };
  const on = (type, fn) => window.addEventListener(type, fn, true);
  on('pointerdown', () => { if (!_history.down) historyCommit(); _history.down = true; historyBegin(); });
  ['pointerup', 'pointercancel', 'blur'].forEach((type) => on(type, (e) => {
    if (type === 'blur' && e.target !== window) return;
    _history.down = false; later();
  }));
  on('wheel', () => { historyBegin(); later(); });
  on('keydown', (e) => {
    if (!isShortcut(e)) { historyBegin(); later(); return; }
    if (isTyping(e.target) || _history.down) return;   // a text field undoes its own typing
    e.preventDefault();
    e.stopPropagation();
    if (e.key.toLowerCase() === 'y' || e.shiftKey) historyRedo(); else historyUndo();
  });
  ['keyup', 'click', 'change'].forEach((type) => on(type, () => { if (_history.before) later(); }));
}
