// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
// Undo/redo of the Song tab, snapshot based. Every arrangement edit calls songUndoCapture(label) before it changes
// blocks or arrangement; the snapshot is serializeSongState(). Undo and redo restore snapshots, which also redraws and
// re-arms playback. The stacks are not saved.

const UNDO_MAX = 50;              // snapshots kept (oldest dropped first)
let _undoStack = [];             // [{ label, before }] — oldest first
let _redoStack = [];             // same shape; cleared by any new edit

function songStepsPerBeat() {
  const el = document.getElementById('stepsPerBeat');
  return (el && +el.value) || 1;
}

/** Restores a snapshot; positions taken with another steps-per-beat value are moved to the current clip lengths. */
function songRestoreSnapshot(e) {
  restoreSongState(e.before);
  if (e.spb === songStepsPerBeat() || typeof songEngine === 'undefined' || !songEngine.noteSpansFor) return;
  songEngine.noteSpansFor(e.spb);
  if (typeof renderSongTab === 'function') renderSongTab();
}

/** Call BEFORE a mutation. Stores the current Song state; clears the redo branch. */
// Undo and redo are in the Edit menu.
function songUndoCapture(label) {
  if (typeof serializeSongState !== 'function') return;
  const before = serializeSongState();
  _undoStack.push({ label: String(label || 'Edit'), before, spb: songStepsPerBeat() });
  if (_undoStack.length > UNDO_MAX) _undoStack.shift();
  _redoStack.length = 0;
  if (typeof neEditMenuRefresh === 'function') { try { neEditMenuRefresh(); } catch (_) {} }
}

function songUndo() {
  const e = _undoStack.pop();
  if (!e) return false;
  const after = serializeSongState();
  _redoStack.push({ label: e.label, before: after, spb: songStepsPerBeat() });
  songRestoreSnapshot(e);
  if (typeof neEditMenuRefresh === 'function') { try { neEditMenuRefresh(); } catch (_) {} }
  return true;
}

function songRedo() {
  const e = _redoStack.pop();
  if (!e) return false;
  const after = serializeSongState();
  _undoStack.push({ label: e.label, before: after, spb: songStepsPerBeat() });
  songRestoreSnapshot(e);
  if (typeof neEditMenuRefresh === 'function') { try { neEditMenuRefresh(); } catch (_) {} }
  return true;
}

function initSongUndo() {
  // Ctrl+Z / Ctrl+Shift+Z (and Ctrl+Y) — only while the Song tab is active, so the
  // shortcut never surprises on the other tabs. Browser back/refresh stay untouched.
  document.addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    const k = (e.key || '').toLowerCase();
    if (k !== 'z' && k !== 'y') return;
    if (typeof currentSection !== 'undefined' && currentSection !== 'song') return;
    e.preventDefault();
    if (k === 'y' || (k === 'z' && e.shiftKey)) songRedo();
    else songUndo();
  });
}
