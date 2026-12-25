// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
//
// Block pool: typed blocks, their steps, lengths and deletion.

// =========================================
// BLOCK POOL: typed, self-contained patterns.
// Every block owns type, generator params, seed and its steps, so blocks of different types coexist and can be
// regenerated on their own. The globals sequence / currentMode (generator.js) are aliases of the open block.
// =========================================
const BLOCK_TYPES = ['classic', 'schulze', 'offbeat', 'arp', 'motivic'];
const BLOCK_TYPE_LABELS = {
  classic: 'Classic',
  schulze: 'Klaus Schulze',
  offbeat: 'Offbeat Anchor',
  arp: 'Arpeggiator',
  motivic: 'Motivic'
};

const blocks = [];   // { id, name, type, params, seed, steps, origin } — steps is a flat step array (see generator.js)
let blockCounter = 0;
let songEvoRunCounter = 0;   // counter for evolution runs (origin.runId); serialized
let openBlockId = null;    // the block currently shown in the Block tab editor
let songGenMode = 'structure';   // generator choice in the Song tab ('structure' | 'evolution')

function findBlock(id) { return blocks.find(b => b.id === id); }
function findOpenBlock() { return openBlockId ? findBlock(openBlockId) : (blocks.length ? blocks[0] : null); }

/**
 * Writes a saved params object into the DOM controls (+ knob visuals).
 * Programmatic .value sets do NOT fire 'input', so knob rotation + value labels are
 * refreshed via the window.knobRefresh registry afterwards.
 */
function writeGenParamsToUI(params) {
  if (!params || typeof params !== 'object') return;
  const set = (id, v) => {
    if (v === undefined || v === null) return;
    const el = document.getElementById(id);
    if (!el) return;
    if (el.type === 'checkbox') el.checked = !!v;
    else el.value = v;
  };
  set('scale', params.scaleKey);
  set('root', params.root);
  set('octave', params.octave ?? 4);
  set('phraseLen', params.phraseLen);
  set('repeats', params.repeats);
  set('density', params.density !== undefined ? Math.round(params.density * 100) : undefined);
  set('maxInterval', params.maxInterval);
  set('minNoteLen', params.minNoteLen);
  set('maxNoteLen', params.maxNoteLen);
  set('noteCount', params.noteCount);
  set('paletteSize', params.paletteSize);
  set('toneRange', params.toneRange);
  set('variation', params.variation !== undefined ? Math.round(params.variation * 100) : undefined);
  set('course', params.course || 'hold');
  set('courseAmt', Math.round((params.courseAmount ?? 0.5) * 100));
  set('chaos', Math.round((params.chaosAmount || 0) * 100));
  set('slideAmt', Math.round((params.slideAmount || 0) * 100));
  set('slideSeed', params.slideSeed || 0);
  set('anchorMelodyPos', params.anchorMelodyPos);
  set('anchorPattern', params.anchorPattern);
  set('anchorOnbeat', params.anchorOnbeat);
  set('arpChord', params.arpChord);
  set('arpPattern', params.arpPattern);
  set('arpOctaves', params.arpOctaves);

  if (window.knobRefresh) {
    for (const id of Object.keys(window.knobRefresh)) { try { window.knobRefresh[id](); } catch (_) {} }
  }
}

/**
 * Opens a block in the Block tab editor: loads its type + params + seed into the
 * controls and shows its frozen steps. Does NOT regenerate — opening never changes
 * content (selecting a block just opens it).
 */
function openBlock(id) {
  const b = findBlock(id);
  if (!b) return false;
  openBlockId = id;
  currentMode = BLOCK_TYPES.includes(b.type) ? b.type : 'classic';   // alias for render/evolution/presets
  writeGenParamsToUI(b.params);
  const seedEl = document.getElementById('seedValue');
  if (seedEl) seedEl.value = b.seed;
  applyModeUI();
  sequence = b.steps || [];
  // Render only while the canvas is visible: on other tabs it has zero width. setSection() renders when the tab is shown.
  const seqCanvas = document.getElementById('mainSeqCanvas');
  if (typeof renderSequence === 'function' && (!seqCanvas || seqCanvas.clientWidth > 0)) { try { renderSequence(); } catch (e) { console.error(e); } }
  if (typeof updatePills === 'function') { try { updatePills(); } catch (e) { console.error(e); } }
  if (typeof renderBlockEditorPalette === 'function') { try { renderBlockEditorPalette(); } catch (e) { console.error(e); } }
  if (typeof neUpdateDiscardBtn === 'function') { try { neUpdateDiscardBtn(); } catch (e) {} }   // discard button follows the open block
  // The evolution starts from the block that is selected in the block line (= the open block).
  if (typeof evoStartFollowOpenBlock === 'function') { try { evoStartFollowOpenBlock(b); } catch (e) { console.error(e); } }
  return true;
}

/**
 * Creates a new typed block purely from its own data: (type, params, seed).
 * No UI state is read here — callers that mean "current UI settings" must go through
 * createBlock(), the single place that reads the generative controls. `params` is
 * deep-copied so the block never aliases the caller's object. `seed` undefined → random.
 * Every new block starts as a normal block: origin = null.
 */
/**
 * Adoption: a user edit in the Block tab strips evo provenance.
 * No-op when origin is already null. openBlock() must NOT call this (opening is not an edit).
 */
function adoptBlock(block) {
  if (block && block.origin !== null) block.origin = null;
}

function newBlock(type, params, seed, opts) {
  if (!BLOCK_TYPES.includes(type)) type = 'classic';
  if (!params || typeof params !== 'object') throw new Error('newBlock: params is missing');
  if (seed === undefined || seed === null) seed = Math.floor(Math.random() * 9999999);
  // Optional opts = { steps, origin, name, bars, feel }: steps are taken over as a copy instead of being generated;
  // bars and feel only when they are valid.
  opts = (opts && typeof opts === 'object') ? opts : {};
  let steps;
  if (Array.isArray(opts.steps) && opts.steps.length > 0) {
    steps = JSON.parse(JSON.stringify(opts.steps));   // Deep Copy — the block owns its data
  } else {
    steps = buildSteps(params, type, seed);
    if (!steps || !steps.length) throw new Error('newBlock: generator returned no steps');
  }
  blockCounter++;
  const b = {
    id: 'blk_' + Date.now().toString(36) + '_' + blockCounter,
    name: (typeof opts.name === 'string' && opts.name.length > 0) ? opts.name : BLOCK_TYPE_LABELS[type] + ' ' + blockCounter,
    type,
    params: JSON.parse(JSON.stringify(params)),   // deep copy — the block owns its data
    seed: Math.floor(seed),
    steps,
    // Hand-edited block: locked against regeneration.
    edited: (opts.edited === true),
    // Stored length in bars; without it the length is that of the generated steps.
    ...(Number.isFinite(opts.bars) && opts.bars >= 1 ? { bars: opts.bars } : {}),
    // Groove feel; only for a valid value.
    ...(isValidBlockFeel(opts.feel) ? { feel: opts.feel } : {}),
    ...(normalizeRamp(opts.ramp) ? { ramp: normalizeRamp(opts.ramp) } : {}),
    ...(normalizeChord(opts.chord) ? { chord: opts.chord } : {}),
    ...(normalizeChordType(opts.chordType) ? { chordType: opts.chordType } : {}),
    // Derived block (follows its parent): { parentId, recipe }; only for a valid value.
    ...(normalizeDerive(opts.derive) ? { derive: normalizeDerive(opts.derive) } : {}),
    origin: (opts.origin && typeof opts.origin === 'object') ? JSON.parse(JSON.stringify(opts.origin)) : null
  };
  blocks.push(b);
  openBlock(b.id);
  if (typeof renderSongTab === 'function') { try { renderSongTab(); } catch (e) { console.error(e); } }
  return b;
}

/** Creates a block from the current controls (the only place that reads them for a new block). Klaus Schulze blocks start
 *  with the Schulze defaults. type overrides the type of the open block. */
function createBlock(seed, type) {
  const t = BLOCK_TYPES.includes(type) ? type
    : ((typeof currentMode !== 'undefined' && BLOCK_TYPES.includes(currentMode)) ? currentMode : 'classic');
  if (t === 'schulze' && typeof applySchulzePreset === 'function') applySchulzePreset();
  const params = newBlockLengthParams(readGenParamsFromUI());
  // The genre select sets the feel of new blocks only.
  const gEl = document.getElementById('genreSelect');
  const gFeel = (gEl && gEl.value === 'swing') ? 'swing'
    : (gEl && gEl.value === 'straight') ? 'straight' : undefined;
  return newBlock(t, params, seed, { feel: gFeel });
}

/**
 * Repairs the tie-step layout of a step array in place (invariant from
 * note-edit-core.js). One left-to-right pass over the steps:
 *
 *   - every note start (not rest, not tie, midi != null) owns the region i+1 .. i+h-1
 *     behind it, where h is its holdSteps; the region is shortened at the next note
 *     start or at the end of the array, and that distance becomes the start's new
 *     holdSteps;
 *   - inside an owned region every step (note or rest) becomes a tie step of that
 *     start: {rest:true, tie:true, tiedMidi:<midi of the start>};
 *   - every tie step outside any owned region is plain rest: {rest:true}.
 */
function normalizeBlockTies(steps) {
  const n = steps.length;
  const heads = (s) => (!s || s.tie || s.rest || s.midi == null) ? [] : (s.more ? [s, ...s.more] : [s]);
  const tied = new Array(n).fill(null);
  for (let i = 0; i < n; i++) {
    for (const note of heads(steps[i])) {
      let h = Math.max(1, Math.min(n - i, note.holdSteps || 1));
      for (let j = 1; j < h; j++) {
        if (heads(steps[i + j]).some(o => o.midi === note.midi)) { h = j; break; }   // the next start of this pitch shortens the hold
      }
      note.holdSteps = h;
      for (let j = 1; j < h; j++) if (tied[i + j] === null) tied[i + j] = note.midi;
    }
  }
  for (let i = 0; i < n; i++) {
    if (heads(steps[i]).length) continue;
    if (tied[i] !== null) steps[i] = { rest: true, tie: true, tiedMidi: tied[i] };
    else if (steps[i] && steps[i].tie) steps[i] = { rest: true };
  }
}

/** Halftime feel: stretches the notes by 2 without changing the length, bar by bar of stepsPerBar steps (the last bar
 *  may be shorter; without a valid value everything is one bar). Notes of the first half of a bar move to twice their
 *  position with twice their length, clipped at the bar end; the second half is dropped. Returns a new array. */
function halftimeSteps(steps, stepsPerBar) {
  const n = steps.length;
  const out = new Array(n).fill(null).map(() => ({ rest: true }));
  const barLen = (Number.isFinite(stepsPerBar) && stepsPerBar >= 1) ? stepsPerBar : n;
  for (let b = 0; b < n; b += barLen) {
    const L = Math.min(barLen, n - b);
    const half = Math.ceil(L / 2);
    for (let j = 0; j < half; j++) {
      const s = steps[b + j];
      if (!s || s.tie || s.rest || s.midi == null) continue;
      const copy = JSON.parse(JSON.stringify(s));
      for (const x of [copy, ...(copy.more || [])]) x.holdSteps = Math.min(2 * (x.holdSteps || 1), L - 2 * j);
      out[b + 2 * j] = copy;
    }
  }
  normalizeBlockTies(out);
  return out;
}

// beats in one bar, the global time-signature numerator; 4 when unset.
function beatsPerBar() {
  const el = document.getElementById('numerator');
  if (!el) return 4;
  const v = parseInt(el.value, 10);
  return Number.isInteger(v) && v >= 2 && v <= 16 ? v : 4;
}

// note value of one pulse, the global time-signature denominator; 4 when unset.
function denominator() {
  const el = document.getElementById('denominator');
  if (!el) return 4;
  const v = parseInt(el.value, 10);
  return (v === 2 || v === 4 || v === 8 || v === 16) ? v : 4;
}

/** Shortens the notes starting at step i of a block so that none reaches past `end`. */
function clipHoldsAt(step, i, end) {
  if (!step || step.tie || step.rest || step.midi == null) return;
  for (const x of [step, ...(step.more || [])]) if (i + Math.max(1, x.holdSteps || 1) > end) x.holdSteps = end - i;
}

/** Regenerates a block's steps from type, params and seed, with its stored length, feel and chord. */
function regenerateBlockSteps(block) {
  block.steps = buildBlockSteps(block);
  applyBlockBars(block);
  applyBlockFeel(block);
  applyBlockChord(block);
}

// =========================================
// CHORD: block.chord moves the root of a block's notes by semitones (-12..12, missing = 0), block.chordType (a key of
// CHORD_TYPES) puts its pitches on the tones of that chord. Without a type ("Auto") a root inside the key moves the
// notes by scale steps, which gives the chord of the key there; any other root moves the shape unchanged. A moved note remembers the pitch it
// was painted with (org) and the pitch the chord gave it (put), so every setting is computed from the painted notes.
// =========================================
const CHORD_REACH = 12;   // one octave each way

/** The scale a block's notes are moved in by steps. The arpeggiator has none: its chord is chosen while generating
 *  (arpChordType), the finished notes only move by semitones. */
function chordScale(block) {
  return (block && block.type !== 'arp' && block.params) ? keyScale(block.params.scaleKey) : null;
}

/** Valid root offset: an integer in -12..12, anything else is 0. */
function normalizeChord(v) {
  return (Number.isInteger(v) && v >= -CHORD_REACH && v <= CHORD_REACH) ? v : 0;
}

/** Valid chord type, or '' for Auto. */
function normalizeChordType(v) {
  return (typeof v === 'string' && Object.prototype.hasOwnProperty.call(CHORD_TYPES, v)) ? v : '';
}

/** The chords on offer, highest first: [{ value, name }]. On Auto the name carries the quality the notes get there. */
function chordOptions(block) {
  if (!block || !block.params) return [];
  const out = [];
  const scale = keyScale(block.params.scaleKey);
  const auto = block.type === 'arp' ? block.params.arpChord === 'auto' : !normalizeChordType(block.chordType);
  const pitch = (d) => scale[((d % 7) + 7) % 7] + 12 * Math.floor(d / 7);
  for (let v = CHORD_REACH; v >= -CHORD_REACH; v--) {
    let quality = '';
    if (auto && scale) {
      // outside the key the shape of the root chord moves along
      const deg = Math.max(0, scale.indexOf(((v % 12) + 12) % 12));
      const third = pitch(deg + 2) - pitch(deg), fifth = pitch(deg + 4) - pitch(deg);
      quality = third === 4 ? (fifth === 8 ? '+' : '') : (fifth === 6 ? '°' : 'm');
    }
    out.push({ value: v, name: NOTE_NAMES[(block.params.root + v + 120) % 12] + quality + (v > 0 ? '↑' : v < 0 ? '↓' : '') });
  }
  return out;
}

/** A copy of `steps` at the chord setting. The painted pitches, ordered upwards from the root note, take the tones of
 *  the chord in that order and keep their octave; further pitches go on an octave higher. */
function chordSteps(steps, rootPc, offset, type, scale) {
  const out = JSON.parse(JSON.stringify(steps));
  const notes = [];
  for (const s of out) {
    if (!s || s.tie || s.midi == null) continue;
    notes.push(s, ...(s.more || []));
  }
  // A note moved by hand since then takes its painted pitch along.
  const painted = notes.map((n) => (n.org !== undefined ? n.org + (n.midi - n.put) : n.midi));
  const degree = (m) => (((m - rootPc) % 12) + 12) % 12;
  const degrees = Array.from(new Set(painted.map(degree))).sort((a, b) => a - b);
  const tones = CHORD_TYPES[normalizeChordType(type)];
  const span = tones ? 12 * (Math.floor(Math.max(...tones) / 12) + 1) : 12;
  // Auto on a root inside the key: the number of scale steps to it.
  const at = (!tones && scale) ? scale.indexOf(((offset % 12) + 12) % 12) : -1;
  const steps7 = at < 0 ? null : at + 7 * Math.floor(offset / 12);
  notes.forEach((n, i) => {
    const src = painted[i];
    let midi = src;
    if (tones) {
      const k = degrees.indexOf(degree(src));
      midi = src - degree(src) + tones[k % tones.length] + span * Math.floor(k / tones.length);
    }
    if (steps7 === null) midi += offset;
    else {
      let k = 6;
      while (scale[k] > degree(src)) k--;
      const to = k + steps7;   // a note outside the scale keeps its distance to the scale note below it
      midi += scale[((to % 7) + 7) % 7] + 12 * Math.floor(to / 7) - scale[k];
    }
    while (midi > 127) midi -= 12;
    while (midi < 0) midi += 12;
    n.midi = midi;
    if (!tones && !offset) { delete n.org; delete n.put; }
    else { n.org = src; n.put = midi; }
  });
  normalizeBlockTies(out);
  return out;
}

/** Brings freshly generated steps to the block's stored chord. */
function applyBlockChord(block) {
  const offset = normalizeChord(block.chord), type = block.type === 'arp' ? '' : normalizeChordType(block.chordType);
  if (offset || type) block.steps = chordSteps(block.steps, block.params.root % 12, offset, type, chordScale(block));
}

/** Longest block, in bars. */
const BLOCK_MAX_BARS = 500;

/** Steps of a block from type, params and seed. A block with a stored length gets as many pattern repeats as that length
 *  needs (applyBlockBars cuts the rest); without one the length is pattern x params.repeats. */
function buildBlockSteps(block) {
  let params = block.params;
  if (Number.isFinite(block.bars) && block.bars >= 1 && params && params.phraseLen > 0) {
    const spb = +document.getElementById('stepsPerBeat').value || 1;
    const target = Math.min(block.bars, BLOCK_MAX_BARS) * beatsPerBar() * spb;
    const phrase = Math.min(params.phraseLen, target);   // a pattern never exceeds the block
    params = Object.assign({}, params, { phraseLen: phrase, repeats: Math.max(1, Math.ceil(target / phrase)),
      minNoteLen: Math.min(params.minNoteLen, phrase), maxNoteLen: Math.min(params.maxNoteLen, phrase) });
  }
  if (block.type === 'arp') params = Object.assign({}, params, { chordOffset: normalizeChord(block.chord) });
  return buildSteps(params, block.type, block.seed);
}

/** A new block starts with a short pattern and a few repeats, whatever the open (possibly very long) block uses. */
function newBlockLengthParams(params) {
  const p = Object.assign({}, params);
  if (p.phraseLen > 32) p.phraseLen = 32;
  if (p.repeats > 16) p.repeats = 16;
  return p;
}

/** Resizes a block to newBars bars of beatsInBar * stepsPerBeat steps, clamped to 1..BLOCK_MAX_BARS.
 *  Shortening cuts the steps and the notes reaching over the end. Lengthening appends whole bars that repeat the bars
 *  of the first phrase (params.phraseLen, else the whole block); notes end at their bar. A partial last bar is first
 *  filled with rests. params, seed and edited stay. Returns the new step count; the block stays untouched when it
 *  already has exactly that length. */
function resizeBlockSteps(block, newBars, stepsPerBeat, beatsInBar) {
  const spb = Math.max(1, Math.round(stepsPerBeat || 0));
  const stepsPerBar = (beatsInBar || 4) * spb;   // beats per bar from the caller, default 4
  const maxBars = BLOCK_MAX_BARS;
  const oldLen = block.steps ? block.steps.length : 0;
  const oldBars = Math.max(1, Math.ceil(oldLen / stepsPerBar));
  const len = Math.max(1, Math.min(maxBars, Math.round(newBars)));
  if (len === oldBars && oldLen % stepsPerBar === 0) return oldLen;
  const newLen = len * stepsPerBar;

  // Shorten: cut at the new end; clip each note start's hold to the end and let
  // normalizeBlockTies re-derive the tie layout.
  if (newLen < oldLen) {
    block.steps = block.steps.slice(0, newLen);
    for (let i = 0; i < newLen; i++) clipHoldsAt(block.steps[i], i, newLen);
    normalizeBlockTies(block.steps);
    return newLen;
  }

  // Lengthen: append whole bars copied from the first phrase.
  const params = block.params || {};
  const storedPhrase = Math.round(params.phraseLen || 0);
  const phraseSteps = storedPhrase > 0 ? Math.min(storedPhrase, oldLen) : oldLen;
  const periodBars = Math.max(1, Math.ceil(phraseSteps / stepsPerBar));
  // Source region: the first periodBars bars of the block (the whole block when no
  // phrase length is stored); appended bars copy it via their absolute number.
  const src = block.steps.slice(0, periodBars * stepsPerBar);
  // A partial last bar is filled with rests, so source and result are whole bars.
  if (oldLen % stepsPerBar !== 0) {
    while (block.steps.length < oldBars * stepsPerBar) block.steps.push({ rest: true });
  }
  const extra = [];
  for (let b = oldBars; b < len; b++) {
    const sb = b % periodBars;   // source bar of the appended bar
    for (let j = 0; j < stepsPerBar; j++) {
      const si = sb * stepsPerBar + j;
      extra.push(si < src.length ? JSON.parse(JSON.stringify(src[si])) : { rest: true });
    }
  }
  block.steps = block.steps.concat(extra);
  // In the appended bars a note start's hold may not overrun the end of its bar.
  for (let i = oldBars * stepsPerBar; i < newLen; i++) {
    clipHoldsAt(block.steps[i], i, Math.floor(i / stepsPerBar) * stepsPerBar + stepsPerBar);
  }
  normalizeBlockTies(block.steps);
  return newLen;
}

/** Brings the generated steps to the stored length in bars (block.bars); nothing happens without that field. */
function applyBlockBars(block) {
  if (Number.isFinite(block.bars) && block.bars >= 1) {
    const stepsPerBeat = +document.getElementById('stepsPerBeat').value || 1;
    resizeBlockSteps(block, block.bars, stepsPerBeat, beatsPerBar());
  }
}

/** Regenerates the steps of a halftime-feel block with the halftime feel; edited blocks are not regenerated and keep their steps. */
function applyBlockFeel(block) {
  if (block.feel === 'halftime' && Array.isArray(block.steps)) {
    const stepsPerBeat = +document.getElementById('stepsPerBeat').value || 1;
    block.steps = halftimeSteps(block.steps, beatsPerBar() * stepsPerBeat);
  }
}

/** Re-applies the stored length in bars at the current time-signature numerator:
 *  target = bars * beatsPerBar() * stepsPerBeat. A non-edited block is regenerated
 *  from params + seed and gets bars and feel applied (like discard edits); an edited
 *  block keeps its hand edits — longer than the target it is cut at the target with
 *  holdSteps clipped and ties re-derived, shorter it is padded with rests. No-op
 *  (false) when the block has no valid bars field. */
function applyBlockNumerator(block) {
  // A follower is recomputed from its parent afterwards (refreshDerivedBlocks in the numerator flow).
  if (isFollowingBlock(block)) return false;
  if (!Number.isFinite(block.bars) || block.bars < 1) return false;
  const stepsPerBeat = +document.getElementById('stepsPerBeat').value || 1;
  const target = block.bars * beatsPerBar() * stepsPerBeat;
  if (block.edited !== true) {
    regenerateBlockSteps(block);
  } else if (block.steps.length > target) {
    block.steps = block.steps.slice(0, target);
    for (let i = 0; i < target; i++) clipHoldsAt(block.steps[i], i, target);
    normalizeBlockTies(block.steps);
  } else if (block.steps.length < target) {
    while (block.steps.length < target) block.steps.push({ rest: true });
  }
  return true;
}

/** Valid values for the optional groove-feel field of a block. */
function isValidBlockFeel(v) {
  return v === 'straight' || v === 'swing' || v === 'halftime';
}

// Fixed 2:1 swing; the step offset is swing * 0.5 steps.
const BLOCK_FEEL_SWING = 2 / 3;

/** block.ramp = { from, to } (velocities 0..127), missing = off. Returns a clean copy or null. */
function normalizeRamp(r) {
  if (!r || typeof r !== 'object' || !Number.isFinite(+r.from) || !Number.isFinite(+r.to)) return null;
  const c = (v) => Math.max(0, Math.min(127, Math.round(+v)));
  return { from: c(r.from), to: c(r.to) };
}

/** Velocity ramp over the block: the loudest note gets `from` at the first step and `to` at the last note, the others
 *  keep their proportion to it. Playback, export and lane display only: the stored steps stay untouched. */
function blockRampSteps(arr, block) {
  const r = block ? normalizeRamp(block.ramp) : null;
  if (!r || !Array.isArray(arr)) return arr;
  const velOf = (n) => (n.vel !== undefined && n.vel !== null) ? n.vel : 100;
  const sounds = (s) => (isNoteStep(s) || s.isAnchor) && !s.tie;
  let last = 0, top = 1;
  arr.forEach((h, i) => { if (sounds(h)) { last = i; [h, ...(h.more || [])].forEach((n) => { top = Math.max(top, velOf(n)); }); } });
  return arr.map((h, i) => {
    if (!sounds(h)) return h;
    const level = r.from + (r.to - r.from) * (last ? i / last : 1);
    const ramp = (n) => Math.max(1, Math.min(127, Math.round(level * velOf(n) / top)));
    const c = Object.assign({}, h, { vel: ramp(h) });
    if (h.more) c.more = h.more.map((n) => Object.assign({}, n, { vel: ramp(n) }));
    return c;
  });
}

/** Swing fraction (0..1) of a block: only the feel 'swing' has one. */
function blockSwingAmount(block) {
  return (block && block.feel === 'swing') ? BLOCK_FEEL_SWING : 0;
}

/** The pool never gets empty: the last block cannot be deleted (Note Editor and Song tab alike). */
let _lastBlockNoteTimer = null;
function noteLastBlockStays() {
  if (typeof setStatus !== 'function') return;
  const el = document.getElementById('statusText');
  const msg = 'The last block stays';
  const before = (el && el.textContent !== msg) ? el.textContent : null;
  setStatus(msg);
  if (before === null) return;   // the note is already showing, its timer restores the text
  clearTimeout(_lastBlockNoteTimer);
  _lastBlockNoteTimer = setTimeout(() => { if (el.textContent === msg) setStatus(before); }, 2500);
}

/** Deletes a block: pool entry + every timeline slot referencing it. Re-opens the first remaining block. */
function deleteBlock(id) {
  const b = findBlock(id);
  if (!b) return false;
  if (blocks.length <= 1) { noteLastBlockStays(); return false; }
  removeBlockData(b);
  afterBlocksRemoved();
  return true;
}

/** Removes one block from the pool and its slots from the arrangement (no rendering). */
function removeBlockData(b) {
  const id = b.id;
  // Followers of the deleted block stay as normal blocks (their link is dropped, steps are kept).
  for (const c of blocks) { if (c.derive && c.derive.parentId === id) delete c.derive; }
  blocks.splice(blocks.indexOf(b), 1);
  for (let i = songEngine.songSequence.length - 1; i >= 0; i--) {
    if (songEngine.songSequence[i].blockId === id) songEngine.removeSlot(i);
  }
  if (openBlockId === id) openBlockId = null;
}

/** After blocks were removed: keep the open block when it still exists, otherwise open the first remaining block;
 *  clear the timeline selection and redraw. */
function afterBlocksRemoved() {
  if (blocks.length) {
    if (!openBlockId || !findBlock(openBlockId)) openBlock(blocks[0].id);
    else if (typeof renderBlockEditorPalette === 'function') { try { renderBlockEditorPalette(); } catch (_) {} }
  } else {
    sequence = [];
    if (typeof renderSequence === 'function') { try { renderSequence(); } catch (_) {} }
    if (typeof updatePills === 'function') { try { updatePills(); } catch (_) {} }
    if (typeof renderBlockEditorPalette === 'function') { try { renderBlockEditorPalette(); } catch (_) {} }
    if (typeof neUpdateDiscardBtn === 'function') { try { neUpdateDiscardBtn(); } catch (_) {} }   // no block -> button off
  }
  // block deleted -> the timeline selection is invalid, clear it.
  if (typeof tlSetSelection === 'function') { try { tlSetSelection([]); } catch (_) {} }
  if (typeof renderSongTab === 'function') { try { renderSongTab(); } catch (e) { console.error(e); } }
}

/**
 * Deletes several blocks at once (right-button paint delete in the block line): one redraw. Unknown ids are skipped. Returns the number of deleted blocks.
 */
function deleteBlocks(ids) {
  let targets = [...new Set(ids)].map((id) => findBlock(id)).filter(Boolean);
  if (!targets.length) return 0;
  if (targets.length >= blocks.length) {   // all of them: the open block stays
    const keep = targets.find((b) => b.id === openBlockId) || targets[0];
    targets = targets.filter((b) => b !== keep);
    noteLastBlockStays();
    if (!targets.length) return 0;
  }
  if (targets.length === 1) return deleteBlock(targets[0].id) ? 1 : 0;
  targets.forEach(removeBlockData);
  afterBlocksRemoved();
  return targets.length;
}

// Right-button paint delete in a block line: press the right button and drag; every chip passed is deleted on release.
// A right click without movement deletes that chip.
let _blockLineSuppressUntil = 0;
function armBlockLineContextSuppress() { _blockLineSuppressUntil = Date.now() + 500; }
/** True once after a paint delete: the contextmenu that follows the button release must not delete another chip. */
function blockLineContextSuppressed() {
  if (Date.now() < _blockLineSuppressUntil) { _blockLineSuppressUntil = 0; return true; }
  return false;
}

/** Collects the chips of a paint gesture: touch(id) for every chip the pointer meets, finish() deletes them. */
function createBlockLinePaint() {
  const ids = new Set();
  let moved = false;
  return {
    touch(id, isStart) { if (!id || ids.has(id)) return false; ids.add(id); if (!isStart) moved = true; return true; },
    count() { return ids.size; },
    wasMoved() { return moved; },
    /** Deletes the touched blocks when the pointer really moved over a chip; returns the number deleted. */
    finish() {
      if (!moved || !ids.size) return 0;
      armBlockLineContextSuppress();
      return deleteBlocks([...ids]);
    }
  };
}

function attachBlockLinePaintDelete(wrap) {
  if (!wrap || typeof wrap.addEventListener !== 'function' || wrap._paintAttached) return;
  wrap._paintAttached = true;
  let paint = null;
  const chipAt = (x, y) => {
    const el = (typeof document.elementFromPoint === 'function') ? document.elementFromPoint(x, y) : null;
    return (el && typeof el.closest === 'function') ? el.closest('.block-chip') : null;
  };
  const clearMarks = () => { try { wrap.querySelectorAll('.paint-marked').forEach((el) => el.classList.remove('paint-marked')); } catch (_) {} };
  wrap.addEventListener('pointerdown', (e) => {
    if (e.button !== 2) return;
    e.preventDefault();
    paint = createBlockLinePaint();
    const chip = (e.target && typeof e.target.closest === 'function') ? e.target.closest('.block-chip') : null;
    if (chip && chip.dataset.blockId) { paint.touch(chip.dataset.blockId, true); chip.classList.add('paint-marked'); }
    try { wrap.setPointerCapture(e.pointerId); } catch (_) {}
  });
  wrap.addEventListener('pointermove', (e) => {
    if (!paint) return;
    const chip = chipAt(e.clientX, e.clientY);
    if (chip && chip.dataset.blockId && paint.touch(chip.dataset.blockId, false)) chip.classList.add('paint-marked');
  });
  wrap.addEventListener('pointerup', (e) => {
    if (!paint || e.button !== 2) return;
    const p = paint; paint = null;
    clearMarks();
    p.finish();
  });
  wrap.addEventListener('pointercancel', () => { paint = null; clearMarks(); });
}

/**
 * "Duplicate Current": a copy of block `id` — deep copy of params and steps, same seed,
 * new id, name "<name> copy" (numbered on collision), origin = null, appended to the pool
 * and opened. NO slot entry in the timeline. Capture only in the Song tab (same convention
 * as deleteBlock). Returns the new block or null.
 */
function duplicateBlock(id) {
  const b = findBlock(id);
  if (!b) return null;
  const base = b.name + ' copy';
  let name = base, n = 2;
  while (blocks.some(x => x.name === name)) { name = base + ' ' + n; n++; }
  // newBlock deep-copies params AND opts.steps; origin null; name as computed.
  // The copy takes over edited (and thus the hand-edited steps) — it is itself locked
  // immediately and shows the discard button. bars are taken over when present;
  // feel is taken over only for a valid value.
  return newBlock(b.type, b.params, b.seed, { steps: b.steps, origin: null, name, edited: b.edited === true, bars: (Number.isFinite(b.bars) && b.bars >= 1) ? b.bars : undefined, feel: isValidBlockFeel(b.feel) ? b.feel : undefined, ramp: b.ramp, chord: b.chord, chordType: b.chordType });
}
