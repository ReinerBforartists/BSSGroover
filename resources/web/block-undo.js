// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
// Undo/redo of the block editor, one stack per block id. A snapshot is taken before and after each change; undo and
// redo restore them. Each stack is limited, the stacks are not saved.

const BLOCK_UNDO_MAX = 100;   // Limit per block stack

// blockId -> { undo: [{label, before, after}], redo: [] }
const _blockUndoStacks = new Map();

/** Deep copy; steps and origin are plain JSON data. */
function blockUndoClone(x) {
  return (x === undefined || x === null) ? x : JSON.parse(JSON.stringify(x));
}

/** Snapshot of a block: type, steps, edited, origin, and bars / feel when they hold a valid value. */
function blockUndoSnapshot(block) {
  if (!block || typeof block !== 'object') throw new Error('blockUndoSnapshot: no block');
  const snap = {
    type: block.type,
    steps: blockUndoClone(Array.isArray(block.steps) ? block.steps : []),
    edited: (block.edited === true),
    origin: (block.origin && typeof block.origin === 'object') ? blockUndoClone(block.origin) : null
  };
  // Optional bar count: only a finite number >= 1 is part of the snapshot.
  if (Number.isFinite(block.bars) && block.bars >= 1) snap.bars = block.bars;
  // Optional groove feel: only one of the valid values is part of the snapshot.
  if (typeof isValidBlockFeel === 'function' && isValidBlockFeel(block.feel)) snap.feel = block.feel;
  if (block.ramp) snap.ramp = blockUndoClone(block.ramp);
  return snap;
}

/** Push an entry onto the block's undo stack; redo is cleared, limit 100. */
function blockUndoPush(blockId, label, before, after) {
  if (typeof blockId !== 'string' || !blockId) throw new Error('blockUndoPush: no block ID');
  let st = _blockUndoStacks.get(blockId);
  if (!st) { st = { undo: [], redo: [] }; _blockUndoStacks.set(blockId, st); }
  st.undo.push({ label: String(label || 'Edit'), before: before, after: after });
  while (st.undo.length > BLOCK_UNDO_MAX) st.undo.shift();
  st.redo.length = 0;
}

/** Apply a snapshot to the block (deep copy — the stack entry stays unchanged). */
function blockUndoApplySnap(block, snap) {
  if (!block || typeof block !== 'object') throw new Error('blockUndoApplySnap: no block');
  if (!snap || !Array.isArray(snap.steps)) throw new Error('blockUndoApplySnap: no snapshot');
  block.steps = blockUndoClone(snap.steps);
  if (snap.type) block.type = snap.type;
  block.edited = (snap.edited === true);
  block.origin = (snap.origin && typeof snap.origin === 'object') ? blockUndoClone(snap.origin) : null;
  // Restore the bar count when the snapshot carries a valid one; a snapshot
  // without the field removes it from the block again.
  if (Number.isFinite(snap.bars) && snap.bars >= 1) block.bars = snap.bars;
  else delete block.bars;
  // Same for the groove feel: restore a valid value, otherwise drop the field.
  if (typeof isValidBlockFeel === 'function' && isValidBlockFeel(snap.feel)) block.feel = snap.feel;
  else delete block.feel;
  if (snap.ramp) block.ramp = blockUndoClone(snap.ramp);
  else delete block.ramp;
}

/** Undo: last entry of the block → apply before-snapshot, move entry to redo.
 *  Returns true on success, false if there is nothing to undo. */
function blockUndoUndo(blockId, block) {
  const st = _blockUndoStacks.get(blockId);
  if (!st || st.undo.length === 0) return false;
  const e = st.undo.pop();
  blockUndoApplySnap(block, e.before);
  st.redo.push(e);
  return true;
}

/** Redo: last entry of the redo stack → apply after-snapshot, move back to undo. */
function blockUndoRedo(blockId, block) {
  const st = _blockUndoStacks.get(blockId);
  if (!st || st.redo.length === 0) return false;
  const e = st.redo.pop();
  blockUndoApplySnap(block, e.after);
  st.undo.push(e);
  return true;
}

function blockUndoCanUndo(blockId) {
  const st = _blockUndoStacks.get(blockId);
  return !!(st && st.undo.length > 0);
}
function blockUndoCanRedo(blockId) {
  const st = _blockUndoStacks.get(blockId);
  return !!(st && st.redo.length > 0);
}

/** Block deleted: its stack is dropped. */
function blockUndoDropBlock(blockId) {
  if (typeof blockId === 'string' && blockId) _blockUndoStacks.delete(blockId);
}

/** New Project / Load Project: clear ALL block stacks. */
function blockUndoClearAll() {
  _blockUndoStacks.clear();
}
