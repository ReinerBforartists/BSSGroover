// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
//
// Derived blocks: computed from a parent block and following it.

// =========================================
// DERIVED BLOCKS: a child block is computed from a parent block and follows it until the child is edited by hand.
// block.derive = { parentId, recipe }. Recipes: transpose, thin, fade, break.
// =========================================

/** Valid recipe object (normalized copy) or null. */
function normalizeDeriveRecipe(r) {
  if (!r || typeof r !== 'object') return null;
  if (r.type === 'transpose') {
    const n = Math.round(Number(r.semitones));
    if (!Number.isFinite(n)) return null;
    return { type: 'transpose', semitones: Math.max(-48, Math.min(48, n)) };
  }
  if (r.type === 'thin') {            // keep every n-th note start (2..8), the rest becomes rest
    const n = Math.round(Number(r.every));
    if (!Number.isFinite(n)) return null;
    return { type: 'thin', every: Math.max(2, Math.min(8, n)) };
  }
  if (r.type === 'fade') {            // velocity ramp from the parent's velocity down to `to` percent at the end
    const n = Math.round(Number(r.to));
    if (!Number.isFinite(n)) return null;
    return { type: 'fade', to: Math.max(0, Math.min(100, n)) };
  }
  if (r.type === 'break') return { type: 'break' };   // only the lowest note of the parent stays (pedal tone)
  return null;
}

/** Editable parameter of a recipe: { field, label, min, max, tooltip } or null (break has none). */
function deriveParamSpec(rc) {
  if (!rc) return null;
  if (rc.type === 'transpose') return { field: 'semitones', label: 'Transpose', min: -48, max: 48, tooltip: 'Transpose\nSemitones added to every note of the parent (-48 to 48).' };
  if (rc.type === 'thin') return { field: 'every', label: 'Keep every', min: 2, max: 8, tooltip: 'Keep every\nKeeps every n-th note of the parent and turns the others into rests (2 to 8).' };
  if (rc.type === 'fade') return { field: 'to', label: 'Fade to (%)', min: 0, max: 100, tooltip: 'Fade to\nVelocity at the end of the block in percent of the parent\'s velocity; it falls linearly from the start (0 to 100).' };
  return null;
}

/** Short description of a recipe for tooltips ("transpose +5", "every 2nd note kept", "fade to 20%", "break (lowest note only)"). */
function describeRecipe(rc) {
  if (!rc) return '';
  if (rc.type === 'transpose') return 'transpose ' + (rc.semitones > 0 ? '+' : '') + rc.semitones;
  if (rc.type === 'thin') return 'every ' + rc.every + (rc.every === 2 ? 'nd' : rc.every === 3 ? 'rd' : 'th') + ' note kept';
  if (rc.type === 'fade') return 'fade to ' + rc.to + '%';
  if (rc.type === 'break') return 'break (lowest note only)';
  return '';
}

/** Valid derive object { parentId, recipe } (normalized copy) or null. */
function normalizeDerive(d) {
  if (!d || typeof d !== 'object') return null;
  if (typeof d.parentId !== 'string' || !d.parentId) return null;
  const recipe = normalizeDeriveRecipe(d.recipe);
  if (!recipe) return null;
  // Optional role: the Intro/Outro/Break helper blocks of Generate Song (they are not part of the A/B/C letters).
  return { parentId: d.parentId, recipe, ...((d.role === 'intro' || d.role === 'outro' || d.role === 'break') ? { role: d.role } : {}) };
}

/**
 * Pure: the steps of a child from the steps of its parent and a recipe. The input is never mutated.
 * transpose: every pitched step (note start: midi) and every tie step (tiedMidi) moves by `semitones`;
 * the shift is limited so that all notes stay within MIDI 0..127 (the shape of the phrase is kept).
 */
function deriveSteps(parentSteps, recipe) {
  const rc = normalizeDeriveRecipe(recipe);
  if (!rc || !Array.isArray(parentSteps)) throw new Error('deriveSteps: invalid input');
  const out = JSON.parse(JSON.stringify(parentSteps));
  const notes = notesOf(out);
  if (!notes.length) return out;
  const ids = notes.map(n => n.id);
  const pitches = notes.map(n => n.midi);
  const lo = Math.min(...pitches), hi = Math.max(...pitches);
  if (rc.type === 'transpose') {
    const shift = Math.max(-lo, Math.min(127 - hi, rc.semitones));
    if (shift !== 0) {
      for (const s of out) {
        if (!s) continue;
        if (s.tie) { if (s.tiedMidi != null) s.tiedMidi += shift; }
        else if (!s.rest && s.midi != null) { s.midi += shift; if (s.more) for (const m of s.more) m.midi += shift; }
      }
    }
  } else if (rc.type === 'thin') {
    // keep note starts 0, n, 2n, ... (counted through the block, a chord counts once)
    const starts = Array.from(new Set(notes.map(n => n.start)));
    const keep = new Set(starts.filter((_, k) => k % rc.every === 0));
    const drop = notes.filter(n => !keep.has(n.start)).map(n => n.id);
    return drop.length ? removeNotes(out, drop) : out;
  } else if (rc.type === 'fade') {
    // velocity of every note x (1 - (1 - to/100) * position), position 0 at the first step, 1 at the last
    const n = out.length, end = rc.to / 100;
    // all notes in one pass: a rebuild per note is far too slow for long blocks
    const edits = new Map();
    for (const note of notes) {
      const f = 1 - (1 - end) * (n > 1 ? note.start / (n - 1) : 0);
      edits.set(note.id, neeApplyVel(Object.assign({}, neeRequire(out, note.id, "fade")), Math.max(1, Math.min(127, Math.round(note.vel * f)))));
    }
    return neeApply(out, edits).steps;
  } else if (rc.type === 'break') {
    // pedal tone: only the notes on the block's lowest pitch stay
    const drop = ids.filter((id, i) => notes[i].midi !== lo);
    return drop.length ? removeNotes(out, drop) : out;
  }
  return out;
}

/** Display name of a new child: "<parent> +5" / "<parent> -3" / "<parent> Thin" / "<parent> Fade" / "<parent> Break"; numbered on collision. */
function derivedBlockName(parent, recipe) {
  const n = recipe.semitones;
  const suffix = recipe.type === 'transpose' ? (n > 0 ? '+' : '') + n
    : recipe.type === 'thin' ? 'Thin' : recipe.type === 'fade' ? 'Fade' : 'Break';
  return freeBlockName(parent.name + ' ' + suffix);
}

/** The name itself, or with the first free number behind it. */
function freeBlockName(base) {
  let name = base, k = 2;
  while (blocks.some(x => x.name === name)) { name = base + ' ' + k; k++; }
  return name;
}

/** Creates a block derived from parentId, appends it to the pool and opens it (no clip on the timeline).
 *  Returns null when the parent does not exist or the recipe is invalid. In the Song tab it captures an undo step. */
function newDerivedBlock(parentId, recipe, opts) {
  const parent = findBlock(parentId);
  const rc = normalizeDeriveRecipe(recipe);
  if (!parent || !rc) return null;
  opts = (opts && typeof opts === 'object') ? opts : {};
  // opts.noCapture: the caller already took an undo capture (generateSong). opts.role: 'intro' | 'outro'.
  if (opts.noCapture !== true && typeof songUndoCapture === 'function' && typeof currentSection !== 'undefined' && currentSection === 'song') {
    songUndoCapture('Block derived (' + parent.name + ')');
  }
  const name = (typeof opts.name === 'string' && opts.name) ? opts.name : derivedBlockName(parent, rc);
  // the parent may have no params; the child owns its steps anyway
  return newBlock(parent.type, (parent.params && typeof parent.params === 'object') ? parent.params : {}, parent.seed, {
    steps: deriveSteps(parent.steps, rc),
    origin: null,
    name,
    bars: (Number.isFinite(parent.bars) && parent.bars >= 1) ? parent.bars : undefined,
    feel: isValidBlockFeel(parent.feel) ? parent.feel : undefined,
    derive: { parentId, recipe: rc, role: opts.role }
  });
}

/** Recomputes one child from its parent (steps, bars, feel). Returns false when it has no valid link. */
function rederiveBlock(child) {
  if (!child || !child.derive) return false;
  const parent = findBlock(child.derive.parentId);
  if (!parent) return false;
  child.steps = deriveSteps(parent.steps, child.derive.recipe);
  if (Number.isFinite(parent.bars) && parent.bars >= 1) child.bars = parent.bars; else delete child.bars;
  if (isValidBlockFeel(parent.feel)) child.feel = parent.feel; else delete child.feel;
  if (child.id === openBlockId) sequence = child.steps;   // the editor aliases the open block's steps
  return true;
}

/**
 * Call after the steps of `parentId` changed: every follower is recomputed from them
 * (children of children too). A child with edited === true is detached and is left alone,
 * and so are its own children (its steps did not change). Safe against link loops.
 * Returns the number of recomputed blocks.
 */
function refreshDerivedBlocks(parentId) {
  let count = 0;
  const seen = new Set();
  const walk = (pid) => {
    if (seen.has(pid)) return;
    seen.add(pid);
    for (const c of blocks) {
      if (!c.derive || c.derive.parentId !== pid || c.edited === true) continue;
      if (rederiveBlock(c)) { count++; walk(c.id); }
    }
  };
  walk(parentId);
  return count;
}

/** True when `b` is a derived block that currently follows its parent (valid link to a block in the pool, not hand-edited). */
function isFollowingBlock(b) {
  return !!(b && b.derive && b.edited !== true && findBlock(b.derive.parentId));
}

/** Display name for chips and the block list: a block linked to a parent shows "↳ " in front. */
function blockLabel(b) {
  if (!b) return '';
  return (b.derive && findBlock(b.derive.parentId)) ? '↳ ' + b.name : b.name;
}

/** Tooltip line for a linked block ("Derived from C, transpose +5 — follows its parent" / "… — detached (hand-edited)"), else ''. */
function deriveInfoText(b) {
  if (!b || !b.derive) return '';
  const p = findBlock(b.derive.parentId);
  if (!p) return '';
  return 'Derived from ' + p.name + ', ' + describeRecipe(b.derive.recipe) + (b.edited === true ? ' — detached (hand-edited)' : ' — follows its parent');
}

/**
 * Changes the editable parameter of a derived block's recipe (transpose: semitones, thin: every, fade: to).
 * A follower is recomputed (and its own followers); a detached (hand-edited) block only stores the new value —
 * "Discard Edits" applies it. Returns false when the block is not derived, the recipe has no parameter, or the
 * value is invalid/unchanged.
 */
function setDeriveParam(blockId, value) {
  const b = findBlock(blockId);
  if (!b || !b.derive) return false;
  const spec = deriveParamSpec(b.derive.recipe);
  if (!spec) return false;
  const rc = normalizeDeriveRecipe({ type: b.derive.recipe.type, [spec.field]: value });
  if (!rc || rc[spec.field] === b.derive.recipe[spec.field]) return false;
  b.derive.recipe = rc;
  if (isFollowingBlock(b)) { rederiveBlock(b); refreshDerivedBlocks(b.id); }
  return true;
}

/** Removes the link of a derived block: it stays in the pool as a normal block with its current steps. */
function unlinkDerivedBlock(blockId) {
  const b = findBlock(blockId);
  if (!b || !b.derive) return false;
  delete b.derive;
  return true;
}
