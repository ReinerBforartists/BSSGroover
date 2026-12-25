// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
// =========================================================
// Note editor core: pure functions on block.steps, without DOM or state. Every operation returns a new steps array
// and leaves its input untouched. Invalid operations and collisions throw an error with a reason.
// 
// Step shapes:
// note start : {rest:false, midi, holdSteps, noteStart:true} (+ degree/octave from generation)
// tie step   : {rest:true, tie:true, tiedMidi:<midi of the start>}
// rest       : {rest:true}
// anchor     : {isAnchor:true, midi} (offbeat mode; stepsToEvents emits it with holdSteps||1)
// Chords: further notes starting on the same step hang off the start step as
// more: [{midi, holdSteps, vel?, slide?}, ...]
// Notes may overlap as long as their pitch differs. Generated steps have no `more`.
// A step carries notes if (isNoteStep(s) || s.isAnchor) && !s.tie.
// Note ID = step index + k * NE_ID_STRIDE (k = 0: the step itself, k >= 1: more[k-1]).
// Tie steps are derived: a step covered by a note on which nothing starts.
// 
// Velocity: optional `vel` (1..127) at the note start, missing = 100. Only edited notes carry it.
// =========================================================

'use strict';

/** Does the step produce an event in stepsToEvents()? */
function neeStepEmitsEvent(s) {
  return !!s && !s.tie && s.midi != null && (!s.rest || s.isAnchor);
}

const NE_ID_STRIDE = 65536;

/** Note objects starting on a step: [step, ...step.more]; empty for rests/ties. */
function neeSlotNotes(s) {
  if (!neeStepEmitsEvent(s)) return [];
  return Array.isArray(s.more) ? [s, ...s.more] : [s];
}

function neeIdStep(id) { return id % NE_ID_STRIDE; }

/** The note object behind an ID (the step itself or an entry of its `more`), or null. */
function neeNoteObj(steps, id) {
  if (!Number.isInteger(id) || id < 0) return null;
  return neeSlotNotes(steps[neeIdStep(id)])[Math.floor(id / NE_ID_STRIDE)] || null;
}

function neeRequire(steps, id, who) {
  const n = neeNoteObj(steps, id);
  if (!n) throw new Error(who + ': no note at step ' + id);
  return n;
}

function neeLen(n) { return Math.max(1, n.holdSteps || 1); }

/** List of notes as {id, start, len, midi, vel} (+ isAnchor/slide when present), in step order.
 *  vel = note velocity (missing = 100, clamped 1..127). */
function notesOf(steps) {
  if (!Array.isArray(steps)) throw new Error('notesOf: steps must be an array');
  const out = [];
  for (let i = 0; i < steps.length; i++) {
    const slot = neeSlotNotes(steps[i]);
    for (let k = 0; k < slot.length; k++) {
      const s = slot[k];
      const note = { id: i + k * NE_ID_STRIDE, start: i, len: neeLen(s), midi: s.midi };
      if (s.isAnchor) note.isAnchor = true;
      note.vel = neeStepVel(s);
      if (s.slide) note.slide = true;   // legato slide: the pitch glides in from the previous note
      out.push(note);
    }
  }
  return out;
}

/**
 * Rebuilds the steps after a change. edits = Map id -> new note object | null (remove);
 * adds = [{start, note}]. Replaced notes keep their place; added ones go behind the notes
 * already on that step. Returns {steps, addedIds}. The input is never mutated.
 */
function neeApply(steps, edits, adds) {
  const slots = steps.map((s, i) => neeSlotNotes(s)
    .map((n, k) => { const id = i + k * NE_ID_STRIDE; return (edits && edits.has(id)) ? edits.get(id) : n; })
    .filter((n) => n));
  const addedIds = [];
  for (const a of (adds || [])) {
    addedIds.push(a.start + slots[a.start].length * NE_ID_STRIDE);
    slots[a.start].push(a.note);
  }
  const tied = new Array(steps.length).fill(null);
  slots.forEach((list, i) => {
    for (const n of list) {
      for (let j = i + 1; j < i + neeLen(n) && j < steps.length; j++) if (tied[j] === null) tied[j] = n.midi;
    }
  });
  const next = slots.map((list, i) => {
    if (!list.length) {
      if (tied[i] !== null) return { rest: true, tie: true, tiedMidi: tied[i] };
      const old = steps[i];
      return (old && old.rest && !old.tie && !neeStepEmitsEvent(old)) ? old : { rest: true };
    }
    const first = Object.assign({}, list[0]);
    delete first.more;
    if (!first.isAnchor) { first.rest = false; first.noteStart = true; }
    if (list.length > 1) first.more = list.slice(1).map((n) => {
      const m = { midi: n.midi, holdSteps: neeLen(n) };
      if (n.vel !== undefined) m.vel = n.vel;
      if (n.slide) m.slide = true;
      if (n.org !== undefined) { m.org = n.org; m.put = n.put; }   // painted pitch of a chord-moved note (blocks.js)
      return m;
    });
    return first;
  });
  return { steps: next, addedIds: addedIds };
}

/** A fresh note object; vel only when != 100, slide only when set. */
function neeMakeNote(midi, len, vel, slide, isAnchor) {
  const n = { rest: false, midi: midi, holdSteps: len, noteStart: true };
  if (isAnchor) n.isAnchor = true;
  neeApplyVel(n, (vel === undefined || vel === null) ? 100 : vel);
  if (slide) n.slide = true;
  return n;
}

/** Velocity of a step — missing/null = 100, otherwise clamped 1..127 (integer). */
function neeStepVel(s) {
  if (!s || s.vel === undefined || s.vel === null) return 100;
  const v = Math.round(+s.vel);
  if (!isFinite(v)) return 100;
  return Math.max(1, Math.min(127, v));
}

/** Writes the velocity of a step; 100 is the default and is not stored. */
function neeApplyVel(stepObj, vel) {
  const v = Math.max(1, Math.min(127, Math.round(+vel)));
  if (v === 100) { delete stepObj.vel; return stepObj; }
  stepObj.vel = v;
  return stepObj;
}

/**
 * Collision rule: returns the ID of the colliding note or -1. A collision is a span overlap
 * [start, start+len) with a note of the SAME pitch; without `midi` any pitch counts
 * (lookup of "a note on this step").
 */
function findCollision(steps, start, len, skipId, midi) {
  if (!Array.isArray(steps)) throw new Error('findCollision: steps must be an array');
  for (const n of notesOf(steps)) {
    if (n.id === skipId) continue;
    if (midi !== undefined && n.midi !== midi) continue;
    if (n.start < start + len && n.start + n.len > start) return n.id;
  }
  return -1;
}

function neeCheckInt(v, name) { if (!Number.isInteger(v)) throw new Error(name + ' must be an integer'); }

/** addNote(steps, stepIdx, midi, len): place a note; overlapping a note of the same pitch is an error. */
function addNote(steps, stepIdx, midi, len) {
  if (!Array.isArray(steps)) throw new Error('addNote: steps must be an array');
  neeCheckInt(stepIdx, 'stepIdx'); neeCheckInt(midi, 'midi'); neeCheckInt(len, 'len');
  if (stepIdx < 0 || stepIdx >= steps.length) throw new Error('addNote: stepIdx outside the phrase (0..' + (steps.length - 1) + ')');
  if (len < 1) throw new Error('addNote: len must be >= 1');
  if (stepIdx + len > steps.length) throw new Error('addNote: note exceeds the phrase boundary');
  if (midi < 0 || midi > 127) throw new Error('addNote: midi outside of 0..127');
  const hit = findCollision(steps, stepIdx, len, -1, midi);
  if (hit !== -1) throw new Error('addNote: collision with note at step ' + neeIdStep(hit));
  return neeApply(steps, null, [{ start: stepIdx, note: neeMakeNote(midi, len) }]).steps;
}

/** removeNotes(steps, noteIds): remove several notes at once (IDs of one step shift on removal). */
function removeNotes(steps, noteIds) {
  if (!Array.isArray(steps)) throw new Error('removeNotes: steps must be an array');
  const edits = new Map();
  for (const id of neeNormIds(noteIds)) { neeCheckInt(id, 'noteId'); neeRequire(steps, id, 'removeNote'); edits.set(id, null); }
  return neeApply(steps, edits).steps;
}

function removeNote(steps, noteId) { return removeNotes(steps, [noteId]); }

/**
 * moveNote(steps, noteId, dStep, dMidi): move the note by dStep steps and dMidi semitones.
 * Phrase boundary and same-pitch collision are errors.
 */
function moveNote(steps, noteId, dStep, dMidi) {
  if (!Array.isArray(steps)) throw new Error('moveNote: steps must be an array');
  neeCheckInt(noteId, 'noteId'); neeCheckInt(dStep, 'dStep'); neeCheckInt(dMidi, 'dMidi');
  neeRequire(steps, noteId, 'moveNote');
  const res = nudgeNotes(steps, [noteId], dStep, dMidi);
  if (res.error) throw new Error('moveNote: ' + res.error);
  return res.steps;
}

/** resizeNote(steps, noteId, newLen): change the length (min. 1 step, phrase boundary, collision → error). */
function resizeNote(steps, noteId, newLen) {
  if (!Array.isArray(steps)) throw new Error('resizeNote: steps must be an array');
  neeCheckInt(noteId, 'noteId'); neeCheckInt(newLen, 'newLen');
  const n = neeRequire(steps, noteId, 'resizeNote');
  const start = neeIdStep(noteId);
  if (newLen < 1) throw new Error('resizeNote: newLen must be >= 1');
  if (start + newLen > steps.length) throw new Error('resizeNote: note exceeds the phrase boundary');
  const hit = findCollision(steps, start, newLen, noteId, n.midi);
  if (hit !== -1) throw new Error('resizeNote: collision with note at step ' + neeIdStep(hit));
  return neeApply(steps, new Map([[noteId, Object.assign({}, n, { holdSteps: newLen })]])).steps;
}

/** stepsFromNotes(steps): rebuilds the steps from notesOf(steps); decorative generation fields are dropped. */
function stepsFromNotes(steps) {
  if (!Array.isArray(steps)) throw new Error('stepsFromNotes: steps must be an array');
  const blank = steps.map(() => ({ rest: true }));
  const adds = notesOf(steps).map((n) => ({ start: n.start, note: neeMakeNote(n.midi, n.len, n.vel, n.slide, n.isAnchor) }));
  return neeApply(blank, null, adds).steps;
}

// =========================================================
// Velocity: pure functions on block.steps. noteIds is one ID or an array or set of IDs.
// =========================================================

/** Slide on/off for all given notes (legato slide: the pitch glides in from the previous note, SynthParams.slideMs).
 *  on === false removes the field again. Non-note ID -> error. */
function setSlide(steps, noteIds, on) {
  if (!Array.isArray(steps)) throw new Error('setSlide: steps must be an array');
  const edits = new Map();
  for (const id of neeNormIds(noteIds)) {
    neeCheckInt(id, 'noteId');
    const n = Object.assign({}, neeRequire(steps, id, 'setSlide'));
    if (on) n.slide = true; else delete n.slide;
    edits.set(id, n);
  }
  return edits.size ? neeApply(steps, edits).steps : steps.slice();
}

/** Set vel on all given notes (1..127, clamped). vel === 100 removes the field again
 *  (default = unchanged in JSON). Non-note ID → error. */
function setVelocity(steps, noteIds, vel) {
  if (!Array.isArray(steps)) throw new Error('setVelocity: steps must be an array');
  const v = Math.max(1, Math.min(127, Math.round(+vel)));
  if (!isFinite(v)) throw new Error('setVelocity: vel must be a number in 1..127');
  const edits = new Map();
  for (const id of neeNormIds(noteIds)) {
    neeCheckInt(id, 'noteId');
    edits.set(id, neeApplyVel(Object.assign({}, neeRequire(steps, id, 'setVelocity')), v));
  }
  return edits.size ? neeApply(steps, edits).steps : steps.slice();
}

/** Scale the vel of the given notes by factor (e.g. 0.8 = quieter, 1.2 = louder),
 *  starting from the existing vel or 100; result clamped 1..127, rounded. */
function scaleVelocity(steps, noteIds, factor) {
  if (!Array.isArray(steps)) throw new Error('scaleVelocity: steps must be an array');
  const f = +factor;
  if (!isFinite(f) || f <= 0) throw new Error('scaleVelocity: factor must be a number > 0');
  const ids = (noteIds === null || typeof noteIds === 'number') ? [noteIds] : Array.from(noteIds);
  if (!ids.length) return steps.slice();
  let next = steps;
  for (const id of ids) {
    const oldVel = neeStepVel(neeNoteObj(steps, id));   // scale from the ORIGINAL state
    next = setVelocity(next, [id], Math.round(oldVel * f));
  }
  return next;
}

// =========================================================
// Velocity lane — pure geometry/hit-test functions for the DOM lane below the piano
// roll (#seqVelLane, index.html). Same X geometry as noteRectAt (same swing formula),
// so clicks on bars hit exactly the drawn note. The UI layer (note-editor.js) stays
// thin: pointer -> these functions -> setVelocity() -> neCommitSteps().
// =========================================================

const NE_VEL_LANE_H = 140;        // CSS height of the lane (.seq-vel-lane, style.css)
const NE_VEL_PAD = 4;             // px below the bars (baseline); usable height = LANE_H - PAD
const NE_VEL_BAR_W = 10;          // bar width in px
const NE_VEL_PAINT_RADIUS = 14;   // paint radius: the nearest bar counts within this distance (< 14 px)

/** yPx (CSS pixels above the bar baseline) -> velocity 1..127 (rounded, clamped).
 *  laneH = usable bar height (NE_VEL_LANE_H - NE_VEL_PAD). Inverse of velBarHeight(). */
function velLaneYToVelocity(yPx, laneH) {
  if (!(laneH > 0)) throw new Error('velLaneYToVelocity: laneH must be > 0');
  const h = Math.max(0, Math.min(laneH, +yPx));
  return Math.max(1, Math.min(127, Math.round((h / laneH) * 127)));
}

/** Bar height (px) for a velocity — exact inverse of velLaneYToVelocity(). */
function velBarHeight(vel, laneH) {
  if (!(laneH > 0)) throw new Error('velBarHeight: laneH must be > 0');
  const v = Math.max(1, Math.min(127, Math.round(+vel)));
  return Math.max(2, (v / 127) * laneH);
}

/** Bar width (px) — min(NE_VEL_BAR_W, note width), at least 4 px. */
function velBarWidth(noteW) {
  return Math.max(4, Math.min(NE_VEL_BAR_W, +noteW));
}

/** Hit test — the note ID whose bar [r.x, r.x + velBarWidth(r.w)] contains the X point
 *  (same X geometry as noteRectAt incl. swing), otherwise null. Among several (chord) a note
 *  in `prefer` (the selection) wins, else the first one. */
function velHitTest(steps, xPx, geom, swingFraction, prefer) {
  if (!Array.isArray(steps)) throw new Error('velHitTest: steps must be an array');
  let first = null;
  for (const n of notesOf(steps)) {
    const r = noteRectAt(steps, n.id, geom, swingFraction);
    if (!r || xPx < r.x || xPx > r.x + velBarWidth(r.w)) continue;
    if (prefer && prefer.has(n.id)) return n.id;
    if (first === null) first = n.id;
  }
  return first;
}

/** Nearest bar — the note ID with the smallest |xPx - r.x| within radius
 *  (default NE_VEL_PAINT_RADIUS); on equal distance a note in `prefer` wins, else the earlier one. */
function velNearestBar(steps, xPx, geom, swingFraction, radius, prefer) {
  if (!Array.isArray(steps)) throw new Error('velNearestBar: steps must be an array');
  const rad = (radius === undefined) ? NE_VEL_PAINT_RADIUS : +radius;
  let best = null, bestDist = Infinity;
  for (const n of notesOf(steps)) {
    const r = noteRectAt(steps, n.id, geom, swingFraction);
    if (!r) continue;
    const d = Math.abs(xPx - r.x);
    const wins = d < bestDist || (d === bestDist && prefer && prefer.has(n.id) && !prefer.has(best));
    if (wins) { bestDist = d; best = n.id; }
  }
  return (best === null || bestDist > rad) ? null : best;
}

// =========================================================
// Display and selection — pure geometry, hit-test and selection-semantics functions
// (coordinates = CSS pixels of #mainSeqCanvas). These formulas are the SINGLE source:
// render.js renderSequenceBackground calls seqViewGeometry()/noteRectAt(), and the hit
// test uses the same ones — clicks hit exactly what is drawn.
// =========================================================

const SEQ_GAP = 2;            // note gap in px
const SEQ_MIN_NOTE_H = 2;     // minimum note height
const SEQ_MIN_NOTE_W = 1.5;   // minimum note width

/**
 * seqViewGeometry(steps, width, height, rootMidi): view configuration of the piano roll
 * as a pure function. viewRange/viewCenter from the existing notes (fallback: rootMidi,
 * min. 24 semitones), keyHeight and pxPerStep from the canvas dimensions. width/height > 0,
 * steps not empty.
 */
function seqViewGeometry(steps, width, height, rootMidi, view) {
  if (!Array.isArray(steps) || steps.length === 0) throw new Error('seqViewGeometry: steps must be a non-empty array');
  const w = +width, h = +height;
  if (!(w > 0) || !(h > 0)) throw new Error('seqViewGeometry: width/height must be > 0');
  const seqNotes = [];
  for (const s of steps) {
    if (!s || s.midi === undefined) continue;
    seqNotes.push(s.midi);
    if (s.more) for (const m of s.more) seqNotes.push(m.midi);
  }
  let viewRange = 24;
  let viewCenter = (rootMidi !== null && rootMidi !== undefined && isFinite(+rootMidi)) ? +rootMidi : 60;
  if (seqNotes.length > 0) {
    const minN = Math.min(...seqNotes);
    const maxN = Math.max(...seqNotes);
    viewCenter = (minN + maxN) / 2;
    viewRange = Math.max(24, (maxN - minN) + 6);   // 3 semitones of padding top & bottom
  }
  // Manual vertical view (zoom/scroll of the editor) wins over the fit to the notes.
  if (view) { viewRange = view.range; viewCenter = view.center; }
  return {
    viewCenter,
    viewRange,
    keyHeight: h / viewRange,
    halfRange: viewRange / 2,
    totalSteps: steps.length,
    pxPerStep: w / steps.length,
  };
}

/**
 * noteRectAt(steps, noteId, geom, swingFraction): pixel rectangle {x,y,w,h} of the note
 * that starts at step index noteId. null when no note starts at this position (same
 * condition as drawing: midi present, no tie, noteStart or isAnchor). Odd steps get the
 * same swing offset as playback/drawing.
 */
function noteRectAt(steps, noteId, geom, swingFraction) {
  if (!Array.isArray(steps) || !geom) throw new Error('noteRectAt: steps/geom missing');
  const start = neeIdStep(noteId);
  const head = steps[start];
  if (!head || head.midi === undefined || head.tie || !(head.noteStart || head.isAnchor)) return null;
  const k = Math.floor(noteId / NE_ID_STRIDE);
  const s = k === 0 ? head : (head.more && head.more[k - 1]);
  if (!s) return null;
  const swing = (typeof swingFraction === 'number' && isFinite(swingFraction)) ? swingFraction : 0;
  const x = start * geom.pxPerStep + ((start % 2 === 1) ? geom.pxPerStep * swing * 0.5 : 0);
  const y = (geom.halfRange - (s.midi - geom.viewCenter)) * geom.keyHeight;
  return {
    x,
    y,
    w: Math.max(SEQ_MIN_NOTE_W, (s.holdSteps || 1) * geom.pxPerStep - SEQ_GAP),
    h: Math.max(SEQ_MIN_NOTE_H, geom.keyHeight - 2),
  };
}

/**
 * cellRectAt(geom, stepIdx, midi, swingFraction): pixel rectangle {x,y,w,h} of an EMPTY
 * cell (length 1) at step index stepIdx / MIDI note midi — exactly the geometry of
 * noteRectAt for a one-step note, but without needing the steps array. For gesture
 * previews (painting/erasing) in note-editor.js. Same formulas as noteRectAt: x with
 * swing offset, y from midi, w/h = minimum size + keyHeight/pxPerStep.
 */
function cellRectAt(geom, stepIdx, midi, swingFraction) {
  if (!geom || !(geom.pxPerStep > 0)) throw new Error('cellRectAt: invalid geometry');
  if (!Number.isInteger(stepIdx)) throw new Error('cellRectAt: stepIdx must be an integer');
  const m = +midi;
  if (!isFinite(m)) throw new Error('cellRectAt: midi missing');
  const swing = (typeof swingFraction === 'number' && isFinite(swingFraction)) ? swingFraction : 0;
  const x = stepIdx * geom.pxPerStep + ((stepIdx % 2 === 1) ? geom.pxPerStep * swing * 0.5 : 0);
  const y = (geom.halfRange - (m - geom.viewCenter)) * geom.keyHeight;
  return {
    x,
    y,
    w: Math.max(SEQ_MIN_NOTE_W, geom.pxPerStep - SEQ_GAP),
    h: Math.max(SEQ_MIN_NOTE_H, geom.keyHeight - 2),
  };
}

/**
 * hitTestNote(steps, xPx, yPx, geom, swingFraction): coordinate -> note ID
 * or null. First note whose rectangle contains the point (notes of one pitch never overlap).
 */
function hitTestNote(steps, xPx, yPx, geom, swingFraction) {
  if (!Array.isArray(steps)) throw new Error('hitTestNote: steps must be an array');
  for (const n of notesOf(steps)) {
    const r = noteRectAt(steps, n.id, geom, swingFraction);
    if (r && xPx >= r.x && xPx <= r.x + r.w && yPx >= r.y && yPx <= r.y + r.h) return n.id;
  }
  return null;
}

/**
 * notesInRect(steps, x0, y0, x1, y1, geom, swingFraction): all note IDs whose rectangle
 * overlaps the (arbitrarily oriented) selection rectangle. Return order = step order.
 */
function notesInRect(steps, x0, y0, x1, y1, geom, swingFraction) {
  if (!Array.isArray(steps)) throw new Error('notesInRect: steps must be an array');
  const rx0 = Math.min(x0, x1), rx1 = Math.max(x0, x1);
  const ry0 = Math.min(y0, y1), ry1 = Math.max(y0, y1);
  const out = [];
  for (const n of notesOf(steps)) {
    const r = noteRectAt(steps, n.id, geom, swingFraction);
    if (!r) continue;
    if (r.x < rx1 && r.x + r.w > rx0 && r.y < ry1 && r.y + r.h > ry0) out.push(n.id);
  }
  return out;
}

/**
 * neSelectionAfterClick(steps, xPx, yPx, geom, swingFraction, mods, current):
 * selection after a CLICK (Ctrl/Meta act as additive). mods = {shiftKey, ctrlKey, metaKey}.
 * Clicking empty space clears the selection; otherwise: additive toggles, non-additive
 * single selection. Returns a NEW Set (current is never mutated); steps stay unchanged.
 */
function neSelectionAfterClick(steps, xPx, yPx, geom, swingFraction, mods, current) {
  const additive = !!(mods && (mods.shiftKey || mods.ctrlKey || mods.metaKey));
  const hit = hitTestNote(steps, xPx, yPx, geom, swingFraction);
  const next = new Set(current instanceof Set ? current : []);
  if (hit === null) { next.clear(); return next; }
  if (additive) { if (next.has(hit)) next.delete(hit); else next.add(hit); }
  else { next.clear(); next.add(hit); }
  return next;
}

/**
 * neSelectionAfterRect(steps, x0, y0, x1, y1, geom, swingFraction, mods, current):
 * selection after a RECTANGLE selection: Shift/Ctrl/Meta toggles the captured notes in
 * the existing selection; without modifiers the rectangle replaces the selection.
 * New Set, no mutation.
 */
function neSelectionAfterRect(steps, x0, y0, x1, y1, geom, swingFraction, mods, current) {
  const additive = !!(mods && (mods.shiftKey || mods.ctrlKey || mods.metaKey));
  const hit = notesInRect(steps, x0, y0, x1, y1, geom, swingFraction);
  const next = new Set(current instanceof Set ? current : []);
  if (additive) { for (const id of hit) { if (next.has(id)) next.delete(id); else next.add(id); } }
  else { next.clear(); for (const id of hit) next.add(id); }
  return next;
}

/** Invert Selection (pure): returns the inverted selection as an array of note IDs.
 *  allIds = all note IDs of the block (e.g. from notesOf(steps)), selected = current selection.
 *  Unselected notes become selected, selected ones are cleared. Input is never mutated. */
function invertSelection(allIds, selected) {
  if (!Array.isArray(allIds)) throw new Error('invertSelection: allIds must be an array');
  const sel = new Set(Array.isArray(selected) ? selected : []);
  return allIds.filter((id) => !sel.has(id));
}

// =========================================================
// Mouse editing — pure gesture functions and pixel conversion (counterpart to
// noteRectAt, same geometry). All functions: steps in -> NEW steps out (input is never
// mutated), built on the core functions addNote/removeNote/moveNote/resizeNote.
// =========================================================

/** Width of the right-edge zone for length dragging, in px. */
const NE_RESIZE_EDGE_PX = 6;

/**
 * pixelToStep(xPx, geom, swingFraction): converts CSS pixel X -> step index.
 * Counterpart to the X formula of noteRectAt (Start_i = i*pxPerStep + odd
 * pxPerStep*swingFraction*0.5). Rule: the step with the NEAREST drawn start
 * (smallest |xPx - Start_i|); on exactly equal distance the earlier index wins.
 * This is the clean inverse of noteRectAt — pixelToStep(noteRectAt(n).x) === n.id,
 * also with swing (there shifted cells overlap, "cell contains point" would break
 * the round trip). Outside [0, last cell end] -> null.
 */
function pixelToStep(xPx, geom, swingFraction) {
  if (!geom || !(geom.pxPerStep > 0) || !Number.isInteger(geom.totalSteps) || geom.totalSteps <= 0)
    throw new Error('pixelToStep: invalid geometry');
  if (typeof xPx !== 'number' || !isFinite(xPx)) throw new Error('pixelToStep: xPx missing');
  const p = geom.pxPerStep;
  const swing = (typeof swingFraction === 'number' && isFinite(swingFraction)) ? swingFraction : 0;
  if (xPx < 0) return null;
  const lastStart = (geom.totalSteps - 1) * p + (((geom.totalSteps - 1) % 2 === 1) ? p * swing * 0.5 : 0);
  if (xPx > lastStart + p) return null;   // beyond the last cell end
  let best = -1, bestDist = Infinity;
  for (let i = 0; i < geom.totalSteps; i++) {
    const start = i * p + ((i % 2 === 1) ? p * swing * 0.5 : 0);
    const d = Math.abs(xPx - start);
    if (d < bestDist) { bestDist = d; best = i; }   // strictly smaller -> earlier cell wins ties
  }
  return best;
}

/**
 * pixelToMidi(yPx, geom): converts CSS pixel Y -> MIDI note (the row under the point, 0..127).
 * A row reaches from the Y of its note down by one keyHeight. Counterpart to the Y formula of noteRectAt: y = (halfRange - (midi - viewCenter)) * keyHeight.
 * Outside the visible range -> null.
 */
function pixelToMidi(yPx, geom) {
  if (!geom || !(geom.keyHeight > 0)) throw new Error('pixelToMidi: invalid geometry');
  if (typeof yPx !== 'number' || !isFinite(yPx)) throw new Error('pixelToMidi: yPx missing');
  const viewH = geom.viewRange * geom.keyHeight;
  if (yPx < 0 || yPx > viewH) return null;
  const midiFloat = geom.viewCenter + geom.halfRange - yPx / geom.keyHeight;
  return Math.max(0, Math.min(127, Math.ceil(midiFloat - 1e-9)));
}

/**
 * placeNoteAt(steps, xPx, yPx, geom, swingFraction, len): PLACE a note at the point
 * (click on empty space). Length = len (default 1 step — the snap field supplies it).
 * An occupied start throws 'collision' (addNote) — the UI sends such points to
 * selection/moving instead of here. New steps, input unchanged.
 */
function placeNoteAt(steps, xPx, yPx, geom, swingFraction, len) {
  const stepIdx = pixelToStep(xPx, geom, swingFraction);
  const midi = pixelToMidi(yPx, geom);
  if (stepIdx === null || midi === null) throw new Error('placeNoteAt: point outside the view');
  return addNote(steps, stepIdx, midi, (len === undefined) ? 1 : len);
}

/**
 * paintModeForCell(steps, stepIdx, midi): add/delete mode of a PAINT gesture based on the
 * START CELL (a note of that pitch there -> 'delete', otherwise 'add').
 */
function paintModeForCell(steps, stepIdx, midi) {
  return findCollision(steps, stepIdx, 1, -1, midi) >= 0 ? 'delete' : 'add';
}

/**
 * paintCell(steps, stepIdx, midi, mode, touched): ONE cell of a paint gesture in row midi.
 * mode 'add': occupied cells are skipped; mode 'delete': the note there is removed.
 * Returns {steps, touched} with a NEW Set — inputs are never mutated.
 */
function paintCell(steps, stepIdx, midi, mode, touched) {
  if (mode !== 'add' && mode !== 'delete') throw new Error("paintCell: mode must be 'add' or 'delete'");
  neeCheckInt(stepIdx, 'stepIdx'); neeCheckInt(midi, 'midi');
  const t = new Set(touched instanceof Set ? touched : []);
  if (t.has(stepIdx)) return { steps: steps, touched: t };
  t.add(stepIdx);
  const hit = findCollision(steps, stepIdx, 1, -1, midi);
  if (mode === 'add') return { steps: hit >= 0 ? steps : addNote(steps, stepIdx, midi, 1), touched: t };
  return { steps: hit < 0 ? steps : removeNote(steps, hit), touched: t };
}

/** paintPath(steps, cells, midi, mode): PAINT gesture as a sequence of cells (Ctrl+drag). */
function paintPath(steps, cells, midi, mode) {
  if (!Array.isArray(cells)) throw new Error('paintPath: cells must be an array');
  let cur = steps;
  let touched = new Set();
  for (const idx of cells) {
    const r = paintCell(cur, idx, midi, mode, touched);
    cur = r.steps; touched = r.touched;
  }
  return { steps: cur, touched: touched };
}

/**
 * erasePath(steps, cells): ERASE gesture along a right-drag path. A cell is {step, midi}
 * (only the note in that row) or a step index (every note on that step). Returns {steps}.
 */
function erasePath(steps, cells) {
  if (!Array.isArray(cells)) throw new Error('erasePath: cells must be an array');
  let cur = steps;
  for (const c of cells) {
    const step = (typeof c === 'number') ? c : c.step;
    const midi = (typeof c === 'number') ? undefined : c.midi;
    neeCheckInt(step, 'stepIdx');
    for (;;) {
      const hit = findCollision(cur, step, 1, -1, midi);
      if (hit < 0) break;
      cur = removeNote(cur, hit);
    }
  }
  return { steps: cur };
}

/**
 * hitTestRightEdge(steps, xPx, yPx, geom, swingFraction, edgePx): hit test for the RIGHT
 * EDGE of a note (length dragging). Zone = the last NE_RESIZE_EDGE_PX pixels of the drawn
 * width (for very narrow notes: the full width); the row must hit the note. Returns note ID or null.
 */
function hitTestRightEdge(steps, xPx, yPx, geom, swingFraction, edgePx) {
  if (!Array.isArray(steps)) throw new Error('hitTestRightEdge: steps must be an array');
  const edge = (edgePx === undefined) ? NE_RESIZE_EDGE_PX : edgePx;
  for (const n of notesOf(steps)) {
    const r = noteRectAt(steps, n.id, geom, swingFraction);
    if (!r) continue;
    if (yPx < r.y || yPx > r.y + r.h) continue;
    const x0 = Math.max(r.x, r.x + r.w - edge);
    if (xPx >= x0 && xPx <= r.x + r.w) return n.id;
  }
  return null;
}

/**
 * resizeNoteToX(steps, noteId, xPx, geom, swingFraction): CHANGE LENGTH via the right edge —
 * target position in pixels (newLen from the X difference to the note start, pxPerStep as in
 * the drawing). newLen >= 1, limited by the phrase end and the next note of the same pitch. New steps.
 */
function resizeNoteToX(steps, noteId, xPx, geom, swingFraction) {
  const r = noteRectAt(steps, noteId, geom, swingFraction);
  if (!r) throw new Error('resizeNoteToX: no note at start ' + noteId);
  if (typeof xPx !== 'number' || !isFinite(xPx)) throw new Error('resizeNoteToX: xPx missing');
  // The drag stops at the phrase end and at the next note of the same pitch.
  const start = neeIdStep(noteId), midi = neeNoteObj(steps, noteId).midi;
  let max = steps.length - start;
  for (const n of notesOf(steps)) if (n.id !== noteId && n.midi === midi && n.start > start) max = Math.min(max, n.start - start);
  const newLen = Math.max(1, Math.min(max, Math.round((xPx - r.x) / geom.pxPerStep)));
  return resizeNote(steps, noteId, newLen);
}

// =========================================================
// Copy / cut / paste, nudge (arrow keys), grid. Batch operations return a result object with an `error` field
// instead of throwing, because they are applied completely or not at all. Collisions are the same as everywhere: an
// overlap of notes of one pitch.
// 
// copyNotes keeps starts, lengths and pitches relative to the selection anchor, plus velocity. pasteNotes drops notes
// beyond the end of the phrase (skipped), replaces colliding notes (replaced) and returns the pasted ones (newIds).
// =========================================================

/** Snap grid in STEPS from steps-per-beat + subdivision (8th/16th/32nd/64th =
 *  subdivision 2/4/8/16). BSSGroover mapping: grid(steps) = max(1, round(stepsPerBeat /
 *  subdivision)). spb=4: 8th→2, 16th→1, 32nd→1 (clamped — a sub-step cannot be
 *  represented in the integer step model), 64th→1. No triplets (BSSGroover has no triplet
 *  zones). Default grid = 1 step. */
function snapGridFromSubdivision(stepsPerBeat, subdivision) {
  const spb = +stepsPerBeat; if (!isFinite(spb) || spb <= 0) return 1;
  const sub = +subdivision; if (!isFinite(sub) || sub <= 0) return 1;
  return Math.max(1, Math.round(spb / sub));
}

/** Quantize a step to the grid. */
function quantizeStep(step, grid) {
  const g = Math.max(1, Math.round(+grid));
  return Math.round((+step) / g) * g;
}

/** Randomize the velocity of the given notes by +/- amountPct percent of the full range
 *  (127): each note gets vel + (rnd*2-1) * amountPct/100 * 127, clamped 1..127. rnd = injectable
 *  random source (default Math.random). Returns NEW steps. */
function randomizeVelocity(steps, noteIds, amountPct, rnd) {
  if (!Array.isArray(steps)) throw new Error('randomizeVelocity: steps must be an array');
  const a = Math.max(0, Math.min(100, +amountPct));
  if (!isFinite(a)) throw new Error('randomizeVelocity: amount must be a number 0..100');
  const rand = (typeof rnd === 'function') ? rnd : Math.random;
  const ids = (noteIds === null || typeof noteIds === 'number') ? [noteIds] : Array.from(noteIds);
  let next = steps;
  for (const id of ids) {
    const oldVel = neeStepVel(neeNoteObj(steps, id));
    next = setVelocity(next, [id], Math.round(oldVel + (rand() * 2 - 1) * (a / 100) * 127));
  }
  return next;
}

/** Normalize noteIds (number | array | Set) to an array, as in setVelocity. */
function neeNormIds(noteIds) {
  return (noteIds === null || typeof noteIds === 'number') ? [noteIds] : Array.from(noteIds);
}

/** Build the clipboard object from the selection — starts/lengths/MIDI offsets
 *  relative to the selection anchor + velocity. Returns { notes:[{offset,len,midiOffset,vel}],
 *  anchorStart, anchorMidi }. Empty selection -> empty clipboard (notes=[], anchors null). */
function copyNotes(steps, noteIds) {
  if (!Array.isArray(steps)) throw new Error('copyNotes: steps must be an array');
  const ids = neeNormIds(noteIds);
  if (!ids.length) return { notes: [], anchorStart: null, anchorMidi: null };
  const picked = ids.map((id) => {
    neeCheckInt(id, 'noteId');
    const n = neeRequire(steps, id, 'copyNotes');
    return { start: neeIdStep(id), len: neeLen(n), midi: n.midi, vel: neeStepVel(n), slide: !!n.slide };
  });
  const anchorStart = Math.min(...picked.map((p) => p.start));
  const anchorMidi = Math.min(...picked.map((p) => p.midi));
  return {
    notes: picked.map((p) => ({ offset: p.start - anchorStart, len: p.len, midiOffset: p.midi - anchorMidi, vel: p.vel, slide: p.slide })),
    anchorStart: anchorStart,
    anchorMidi: anchorMidi,
  };
}

/** Paste the clipboard at atStep (pitch reference atMidi optional — default is the
 *  selection anchor). Beyond the phrase boundary = DROPPED + counted (skipped); a
 *  same-pitch COLLISION REPLACES the note there (replaced); the pasted notes are the new
 *  selection (newIds). Returns { steps, placed, skipped, replaced, newIds }. */
function pasteNotes(steps, clip, atStep, atMidi) {
  if (!Array.isArray(steps)) throw new Error('pasteNotes: steps must be an array');
  if (!clip || !Array.isArray(clip.notes) || !clip.notes.length) return { steps: steps.slice(), placed: 0, skipped: 0, replaced: 0, newIds: [] };
  neeCheckInt(atStep, 'atStep');
  const baseMidi = (atMidi !== null && atMidi !== undefined && isFinite(+atMidi)) ? Math.round(+atMidi) : clip.anchorMidi;
  const adds = [];
  let skipped = 0;
  for (const cn of clip.notes) {
    const len = Math.max(1, Math.round(cn.len));
    const start = atStep + cn.offset;
    if (start < 0 || start + len > steps.length) { skipped++; continue; }   // beyond the phrase -> drop (not trimmed)
    const midi = Math.max(0, Math.min(127, baseMidi + cn.midiOffset));
    adds.push({ start: start, note: neeMakeNote(midi, len, cn.vel, cn.slide) });
  }
  const edits = new Map();
  for (const n of notesOf(steps)) {
    if (adds.some((a) => a.note.midi === n.midi && n.start < a.start + a.note.holdSteps && n.start + n.len > a.start)) edits.set(n.id, null);
  }
  const res = neeApply(steps, edits, adds);
  return { steps: res.steps, placed: adds.length, skipped: skipped, replaced: edits.size, newIds: res.addedIds };
}

/** Cut — copy (copyNotes) + remove the selection. Returns { steps, clip }. */
function cutNotes(steps, noteIds) {
  if (!Array.isArray(steps)) throw new Error('cutNotes: steps must be an array');
  const clip = copyNotes(steps, noteIds);
  return { steps: removeNotes(steps, noteIds), clip: clip };
}

/** Moves notes to new positions, all or nothing. plan(note, step) -> {start, midi} or an
 *  error string. A same-pitch overlap with an unselected or another moved note fails.
 *  Returns { steps, moved, error, newIds } (newIds in the order of noteIds). */
function neeRelocate(steps, ids, plan) {
  const fail = (msg) => ({ steps: steps.slice(), moved: 0, error: msg, newIds: ids.slice() });
  const plans = [];
  for (const id of ids) {
    neeCheckInt(id, 'noteId');
    const n = neeNoteObj(steps, id);
    if (!n) return fail('no note at ' + id);
    const len = neeLen(n);
    const p = plan(n, neeIdStep(id));
    if (typeof p === 'string') return fail(p);
    plans.push({ id: id, n: n, len: len, start: p.start, midi: p.midi });
  }
  const moving = new Set(ids);
  const others = notesOf(steps).filter((n) => !moving.has(n.id));
  const hits = (a, start, len, midi) => a.midi === midi && a.start < start + len && start < a.start + a.len;
  for (let i = 0; i < plans.length; i++) {
    const p = plans[i];
    const hit = others.find((o) => hits(p, o.start, o.len, o.midi));
    if (hit) return fail('collision with note at step ' + hit.start);
    for (let j = i + 1; j < plans.length; j++) {
      if (hits(p, plans[j].start, plans[j].len, plans[j].midi)) return fail('collision between selected notes');
    }
  }
  const changed = plans.filter((p) => p.start !== neeIdStep(p.id) || p.midi !== p.n.midi);
  if (!changed.length) return { steps: steps.slice(), moved: 0, error: null, newIds: ids.slice() };
  const edits = new Map(), adds = [], newIds = ids.slice();
  const addedAt = [];
  plans.forEach((p, i) => {
    const note = Object.assign({}, p.n, { midi: p.midi });
    delete note.more;
    if (p.start === neeIdStep(p.id)) edits.set(p.id, note);
    else { edits.set(p.id, null); adds.push({ start: p.start, note: note }); addedAt.push(i); }
  });
  const res = neeApply(steps, edits, adds);
  addedAt.forEach((i, k) => { newIds[i] = res.addedIds[k]; });
  // Notes that stayed on their step may have shifted down behind notes that left it.
  plans.forEach((p, i) => {
    if (p.start !== neeIdStep(p.id)) return;
    const k = neeSlotNotes(res.steps[p.start]).findIndex((n) => n.midi === p.midi);
    newIds[i] = p.start + k * NE_ID_STRIDE;
  });
  return { steps: res.steps, moved: changed.length, error: null, newIds: newIds };
}

/** Nudge the selection by dStep steps (time) and dMidi semitones (pitch).
 *  ATOMIC (report contract). Returns { steps, moved, error, newIds }. */
function nudgeNotes(steps, noteIds, dStep, dMidi) {
  if (!Array.isArray(steps)) throw new Error('nudgeNotes: steps must be an array');
  neeCheckInt(dStep, 'dStep'); neeCheckInt(dMidi, 'dMidi');
  return neeRelocate(steps, neeNormIds(noteIds), (n, step) => {
    const start = step + dStep;
    if (start < 0) return 'target outside the phrase (before the start)';
    if (start >= steps.length) return 'target outside the phrase';
    if (start + neeLen(n) > steps.length) return 'note exceeds the phrase boundary';
    return { start: start, midi: Math.max(0, Math.min(127, n.midi + dMidi)) };
  });
}
