// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
// =========================================================
// Note editor: display and selection (UI state and event wiring). Geometry, hit tests and selection rules are pure
// functions in note-edit-core.js.
// 
// The selection (neSelection, a set of note IDs) is not part of the saved state, so selecting never marks the project
// as changed.
// =========================================================

const NE_DRAG_THRESHOLD_PX = 4;

let neSelection = new Set();     // note IDs (index of the note start step)
let neLastSeqRef = null;         // sequence that neSelection refers to

function neGetSelection() { return neSelection; }

function neClearSelection() {
  neSelection = new Set();
  neRenderHighlight();
}

/** Geometry from the real canvas (CSS pixels) — same source as render.js. */
function neCurrentGeometry() {
  const canvas = document.getElementById('mainSeqCanvas');
  if (!canvas || !sequence || sequence.length === 0) return null;
  const rect = uiRect(canvas);
  if (!(rect.width > 0) || !(rect.height > 0)) return null;   // hidden tab
  try {
    return seqViewGeometry(sequence, rect.width, rect.height, currentRootMidi(), neVerticalView());
  } catch (_) { return null; }
}

// Swing for the editor geometry: the open block's feel when it has one, otherwise the global control.
function neSwingFraction() {
  const b = (typeof findOpenBlock === 'function') ? findOpenBlock() : null;
  if (b && typeof blockSwingAmount === 'function') return blockSwingAmount(b);
  return 0;
}

/** Snap grid in steps: notes always snap to one cell of the grid. */
function neCurrentGrid() {
  return 1;
}

/** Highlighting: fill + outline on the overlay canvas (#seqSelectionCanvas). */
/** Controls of the selection: Slide is lit if all selected notes slide; the velocity panel follows. */
function neSyncSelectedControls() {
  const sel = (sequence && neSelection.size) ? notesOf(sequence).filter((n) => neSelection.has(n.id)) : [];
  const slide = document.getElementById('neSlideBtn');
  if (slide && slide.setAttribute) slide.setAttribute('aria-pressed', sel.length && sel.every((n) => n.slide === true) ? 'true' : 'false');
  neVelPanelSync(sel);
}

function neRenderHighlight() {
  neRenderVelocityLane();   // the lane mirrors the selection — re-render on every selection change
  neSyncSelectedControls();
  const canvas = document.getElementById('mainSeqCanvas');
  const overlay = document.getElementById('seqSelectionCanvas');
  if (!canvas || !overlay) return;
  const rect = uiRect(canvas);
  const dpr = (typeof window !== 'undefined' && window.devicePixelRatio) ? window.devicePixelRatio : 1;
  const w = Math.max(1, Math.round(rect.width * dpr));
  const h = Math.max(1, Math.round(rect.height * dpr));
  if (overlay.width !== w) overlay.width = w;
  if (overlay.height !== h) overlay.height = h;
  const ctx = overlay.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, rect.width, rect.height);
  if (!sequence || sequence.length === 0) return;
  const geom = neCurrentGeometry();
  if (!geom) return;
  const swing = neSwingFraction();
  for (const id of neSelection) {
    const r = noteRectAt(sequence, id, geom, swing);
    if (!r) continue;
    ctx.fillStyle = '#FFB000';
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2;
    ctx.strokeRect(r.x + 1, r.y + 1, Math.max(1, r.w - 2), Math.max(1, r.h - 2));
    const note = notesOf(sequence).find((n) => n.id === id);
    if (note && note.slide) {   // the slide triangle of render.js, on top of the selection colour
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath(); ctx.moveTo(r.x, r.y + r.h); ctx.lineTo(r.x + Math.min(10, r.w), r.y + r.h); ctx.lineTo(r.x, r.y); ctx.closePath(); ctx.fill();
    }
  }
}

function neOnRender() {
  if (neLastSeqRef !== null && sequence !== neLastSeqRef) neSelection = new Set();
  neLastSeqRef = sequence;
  neRenderHighlight();
  neRenderVelocityLane();   // re-render the lane for the new sequence/selection
  neRenderRuler();
  neSyncVBar();
}

// =========================================================
// Mouse editing. All changes go through note-edit-core.js; a gesture is previewed on the overlay (#seqSelectionCanvas)
// and committed once on release. If the core rejects it (collision, phrase boundary), the steps stay as they are.
// =========================================================

/** Stores the state and hands the changed sequence to playback (preview and DAW sync). */
function neSaveAndRearm() {
  for (const fn of [typeof scheduleCacheState === 'function' && scheduleCacheState,
    typeof rearmPlayback === 'function' && rearmPlayback, typeof armExternalPlayback === 'function' && armExternalPlayback]) {
    if (fn) { try { fn(); } catch (e) { console.error(e); } }
  }
}

/** Follow-up of a block change made in the editor: song timeline (and optionally the status pills), then save and re-arm. */
function neAfterBlockChange(pills) {
  if (typeof renderTimeline === 'function') { try { renderTimeline(); } catch (e) { console.error(e); } }
  if (pills && typeof updatePills === 'function') { try { updatePills(); } catch (e) { console.error(e); } }
  neSaveAndRearm();
}

function nePreviewDurSec() {
  const bpm = +document.getElementById('bpm').value || 120;
  const spb = +document.getElementById('stepsPerBeat').value || 4;
  // One step is one beat (secPerBeat = (4/denominator)*60/bpm) divided by stepsPerBeat.
  const den = (typeof denominator === 'function') ? denominator() : 4;
  return Math.max(0.05, (4 / den) * (60 / bpm / spb) * 0.9);   // one step minus a small gap
}

/** Preview a note (placing / pitch change while moving / new painted cell).
 *  Embedded: bridge 'notePreview' {midi, vel, durSec} -> HandleNotePreview (BSSGroover.cpp,
 *  free voice, no stealing). Standalone: playNote() (audio.js). */
function nePreviewNote(midi, durSec) {
  if (midi === null || midi === undefined) return;
  try {
    const dur = durSec || nePreviewDurSec();
    if (typeof hostBridge !== 'undefined' && hostBridge.isEmbedded) {
      hostBridge.send('notePreview', { midi: midi, vel: 100, durSec: dur });
      return;
    }
    const ctx = (typeof getAudio === 'function') ? getAudio() : null;
    if (ctx && typeof playNote === 'function') playNote(ctx, midi, dur, 100);
  } catch (_) {}
}

/** The note held by the pointer: { midi, stop } or null. */
let neHeld = null;

/** Sounds `midi` until neReleaseNote(). Embedded: bridge 'noteHold' {midi, vel, on} -> HandleNoteHold (BSSGroover.cpp, played
 *  like a MIDI key). Standalone: holdNote() (audio.js). */
function neHoldNote(midi) {
  if (midi === null || midi === undefined || (neHeld && neHeld.midi === midi)) return;
  neReleaseNote();
  try {
    if (typeof hostBridge !== 'undefined' && hostBridge.isEmbedded) {
      hostBridge.send('noteHold', { midi: midi, vel: 100, on: true });
      neHeld = { midi: midi, stop: () => hostBridge.send('noteHold', { midi: midi, on: false }) };
      return;
    }
    const ctx = (typeof getAudio === 'function') ? getAudio() : null;
    if (ctx && typeof holdNote === 'function') neHeld = { midi: midi, stop: holdNote(ctx, midi, 100) };
  } catch (_) {}
}

function neReleaseNote() {
  const h = neHeld;
  neHeld = null;
  if (h) { try { h.stop(); } catch (_) {} }
}

/** Commit: write new steps to the open block + sequence, then the standard pattern.
 *  Every hand edit marks the block `edited` (lock against regeneration) and adopts it
 *  (origin -> null — also for evo blocks). Central undo snapshot BEFORE the change
 *  (block-undo.js, one entry per gesture); no-op commits (steps unchanged) store no entry. */
function neCommitSteps(newSteps) {
  const b = (typeof findOpenBlock === 'function') ? findOpenBlock() : null;
  // Unchanged steps are no edit: no flag, no undo entry, no redraw, the project does not become dirty.
  if (b && Array.isArray(newSteps) && JSON.stringify(b.steps) === JSON.stringify(newSteps)) return;
  let undoBefore = null;   // snapshot before the change (only if a stack exists)
  if (b && typeof blockUndoSnapshot === 'function') undoBefore = blockUndoSnapshot(b);
  if (b) {
    b.steps = newSteps;
    b.edited = true;
    if (typeof adoptBlock === 'function') adoptBlock(b);
    // Followers of this block are recomputed from the new steps (a derived block that is edited here is detached).
    if (typeof refreshDerivedBlocks === 'function') refreshDerivedBlocks(b.id);
  }
  sequence = newSteps;
  if (typeof renderSequence === 'function') { try { renderSequence(); } catch (e) { console.error(e); } }
  neAfterBlockChange();
  neUpdateDiscardBtn();   // hand edit -> the 'Discard Edits' button becomes active
  // Stack entry AFTER the change (after-snapshot), only if the steps really changed.
  if (undoBefore && b && typeof blockUndoPush === 'function' && JSON.stringify(undoBefore.steps) !== JSON.stringify(newSteps)) {
    blockUndoPush(b.id, 'Note edited', undoBefore, blockUndoSnapshot(b));
  }
}

/** Undo/redo on the stack of the OPEN block (block tab). Applies the snapshot and does
 *  exactly the same UI cleanup as neCommitSteps/neDiscardEdits.
 *  true = an entry was performed, false = nothing to undo/redo. */
function neBlockUndoPerform(dir) {
  const b = (typeof findOpenBlock === 'function') ? findOpenBlock() : null;
  if (!b) return false;
  let ok = false;
  try {
    ok = (dir === 'redo')
      ? !!(typeof blockUndoRedo === 'function' && blockUndoRedo(b.id, b))
      : !!(typeof blockUndoUndo === 'function' && blockUndoUndo(b.id, b));
  } catch (err) { console.error('neBlockUndoPerform', err); return false; }
  if (!ok) return false;
  applyBlockBars(b);    // restore a stored bars length after the step swap
  // A follower is recomputed from its parent (the restored steps may be older than the parent), and so are this block's followers.
  if (typeof isFollowingBlock === 'function' && isFollowingBlock(b)) rederiveBlock(b);
  if (typeof refreshDerivedBlocks === 'function') refreshDerivedBlocks(b.id);
  sequence = b.steps;   // global alias to the restored array
  if (typeof neShowBlockType === 'function' && b.type !== currentMode) neShowBlockType(b);   // undo of a type change
  if (typeof renderSequence === 'function') { try { renderSequence(); } catch (e) { console.error(e); } }
  neAfterBlockChange(true);
  neUpdateDiscardBtn();   // edited may have changed (undo of the first hand edit)
  if (typeof neUpdateBarsInput === 'function') { try { neUpdateBarsInput(); } catch (e) {} }
  if (typeof neUpdateFeelSelect === 'function') { try { neUpdateFeelSelect(); } catch (e) {} }
  if (typeof neUpdateTypeSelect === 'function') { try { neUpdateTypeSelect(); } catch (e) {} }
  return true;
}
