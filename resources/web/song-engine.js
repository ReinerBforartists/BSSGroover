// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
//
// Song arrangement: clips on the timeline and the playback payload of the whole song.

// =========================================
// SONG ENGINE — arrangement of blocks
// Slots: { blockId, startBeat, loopCount }. Positions are in beats; spans are
// exact (block step count / stepsPerBeat), so non-integer-bar blocks work too.
// =========================================
class BSSGrooverSongEngine {
  constructor() {
    this.songSequence = [];
    this.knownSpans = new WeakMap();   // slot -> length in beats, see followLengthChanges()
  }

  // Number of beats a slot occupies.
  slotSpanBeats(slot) {
    const b = findBlock(slot.blockId);
    if (!b) return 0;
    const spb = +document.getElementById('stepsPerBeat').value || 1;
    return (b.steps.length / spb) * (slot.loopCount || 1);
  }

  // End beat (exclusive) of a slot.
  slotEndBeat(slot) {
    return slot.startBeat + this.slotSpanBeats(slot);
  }

  // A placed block that gets longer or shorter (edit, repeats, steps per beat, undo) moves the clips behind it by the
  // same number of beats, so gaps stay. The last length is remembered per slot object; new and restored slots are only
  // noted. Whole beats, so a change can be reverted exactly.
  followLengthChanges() {
    let shift = 0;
    for (const slot of this.songSequence) {
      slot.startBeat += shift;
      const span = Math.ceil(this.slotSpanBeats(slot) - 1e-9);
      const before = this.knownSpans.get(slot);
      if (before !== undefined && span > 0) shift += span - before;
      if (span > 0) this.knownSpans.set(slot, span);
    }
  }

  // After restoring positions that were laid out with another steps-per-beat value (undo/redo): note those lengths,
  // so followLengthChanges() moves the clips to the current ones.
  noteSpansFor(stepsPerBeat) {
    for (const slot of this.songSequence) {
      const b = findBlock(slot.blockId);
      if (b && stepsPerBeat > 0) this.knownSpans.set(slot, Math.ceil((b.steps.length / stepsPerBeat) * (slot.loopCount || 1) - 1e-9));
    }
  }

  // Checks if a range overlaps any existing slot except the one excluded.
  overlapsAny(startBeat, spanBeats, excludeSlot) {
    return this.songSequence.some(s => {
      if (s === excludeSlot) return false;
      return startBeat < this.slotEndBeat(s) && (startBeat + spanBeats) > s.startBeat;
    });
  }

  // Finds the nearest free beat to place a slot of given span.
  findNearestFreeBeat(desiredStartBeat, spanBeats, excludeSlot) {
    desiredStartBeat = Math.max(0, Math.round(desiredStartBeat));
    if (!this.overlapsAny(desiredStartBeat, spanBeats, excludeSlot)) return desiredStartBeat;
    const others = this.songSequence.filter(s => s !== excludeSlot);
    const candidates = [0, ...others.flatMap(s => [this.slotEndBeat(s), Math.max(0, s.startBeat - spanBeats)])];
    let best = null, bestDist = Infinity;
    candidates.forEach(c => {
      c = Math.round(c);
      if (this.overlapsAny(c, spanBeats, excludeSlot)) return;
      const dist = Math.abs(c - desiredStartBeat);
      if (dist < bestDist) { bestDist = dist; best = c; }
    });
    return best !== null ? best : desiredStartBeat;
  }

  // Adds a new slot, defaulting to append after the last slot.
  addSlot(blockId, startBeat) {
    const span = this.slotSpanBeats({ blockId, loopCount: 1 });
    if (startBeat === undefined) {
      startBeat = this.songSequence.length ? Math.max(...this.songSequence.map(s => this.slotEndBeat(s))) : 0;
    }
    const finalBeat = this.findNearestFreeBeat(startBeat, span, null);
    this.songSequence.push({ blockId, startBeat: finalBeat, loopCount: 1 });
    this.songSequence.sort((a, b) => a.startBeat - b.startBeat);
  }

  // Places a ready-made slot object at a specific position.
  placeSlotAt(startBeat, slot) {
    const span = this.slotSpanBeats(slot);
    const finalBeat = this.findNearestFreeBeat(startBeat, span, null);
    this.songSequence.push({ ...slot, startBeat: finalBeat });
    this.songSequence.sort((a, b) => a.startBeat - b.startBeat);
  }

  updateSlot(index, updates) {
    if (index < 0 || index >= this.songSequence.length) return;
    this.songSequence[index] = { ...this.songSequence[index], ...updates };
    this.songSequence.sort((a, b) => a.startBeat - b.startBeat);
  }

  removeSlot(index) {
    this.songSequence.splice(index, 1);
  }

  // Moves an existing slot to (or nearest to) `desiredStartBeat`.
  moveSlot(index, desiredStartBeat) {
    const slot = this.songSequence[index];
    if (!slot) return;
    slot.startBeat = this.findNearestFreeBeat(desiredStartBeat, this.slotSpanBeats(slot), slot);
    this.songSequence.sort((a, b) => a.startBeat - b.startBeat);
  }

  // Duplicates an existing slot at (or nearest to) `desiredStartBeat`.
  duplicateSlotAt(index, desiredStartBeat) {
    const orig = this.songSequence[index];
    if (!orig) return;
    const finalBeat = this.findNearestFreeBeat(desiredStartBeat, this.slotSpanBeats(orig), null);
    this.songSequence.push({ ...orig, startBeat: finalBeat });
    this.songSequence.sort((a, b) => a.startBeat - b.startBeat);
  }

  // Returns the nearest slot boundary to `beat`, but only if `beat` is inside an existing slot.
  nearestBoundary(beat, excludeSlot) {
    const others = this.songSequence.filter(s => s !== excludeSlot);
    const covering = others.find(s => beat > s.startBeat && beat < this.slotEndBeat(s));
    if (!covering) return beat;
    const distToStart = beat - covering.startBeat;
    const distToEnd = this.slotEndBeat(covering) - beat;
    return distToStart <= distToEnd ? covering.startBeat : this.slotEndBeat(covering);
  }

  // Ripple-insert: makes room for a slot by pushing only overlapping slots.
  insertWithRipple(desiredStartBeat, spanBeats, excludeSlot) {
    const boundary = this.nearestBoundary(Math.max(0, desiredStartBeat), excludeSlot);
    let frontier = boundary + spanBeats;
    const others = this.songSequence
      .filter(s => s !== excludeSlot && this.slotEndBeat(s) > boundary)
      .sort((a, b) => a.startBeat - b.startBeat);
    others.forEach(s => {
      if (s.startBeat < frontier) {
        s.startBeat = frontier;
        frontier = s.startBeat + this.slotSpanBeats(s);
      }
    });
    return boundary;
  }

  placeSlotAtRipple(desiredStartBeat, slot) {
    const span = this.slotSpanBeats(slot);
    const boundary = this.insertWithRipple(desiredStartBeat, span, null);
    this.songSequence.push({ ...slot, startBeat: boundary });
    this.songSequence.sort((a, b) => a.startBeat - b.startBeat);
    return boundary;
  }

  moveSlotRipple(index, desiredStartBeat) {
    const slot = this.songSequence[index];
    if (!slot) return;
    const span = this.slotSpanBeats(slot);
    const boundary = this.insertWithRipple(desiredStartBeat, span, slot);
    slot.startBeat = boundary;
    this.songSequence.sort((a, b) => a.startBeat - b.startBeat);
    return boundary;
  }

  duplicateSlotAtRipple(index, desiredStartBeat) {
    const orig = this.songSequence[index];
    if (!orig) return;
    const span = this.slotSpanBeats(orig);
    const boundary = this.insertWithRipple(desiredStartBeat, span, null);
    this.songSequence.push({ ...orig, startBeat: boundary });
    this.songSequence.sort((a, b) => a.startBeat - b.startBeat);
    return boundary;
  }

  // Snap a desired beat to the nearest boundary of a non-excluded slot (the same
  // rule the group move/duplicate use internally). Returns the snapped beat; if no
  // non-excluded slot covers it, the input is returned unchanged.
  snapBoundaryExcluding(beat, excludedSlots) {
    const b = Math.max(0, beat);
    const covering = this.songSequence.find(s => !excludedSlots.includes(s)
      && b > s.startBeat && b < this.slotEndBeat(s));
    if (!covering) return b;
    const dS = b - covering.startBeat;
    const dE = this.slotEndBeat(covering) - b;
    return dS <= dE ? covering.startBeat : this.slotEndBeat(covering);
  }

  // Group move with ripple: moves every slot in `indices` by one shared delta so
  // that relative offsets inside the group stay intact. The dragged slot's target
  // is snapped like a single-slot move, but ALL group members are excluded from
  // snap candidates (not just the dragged one). Non-group slots overlapping a
  // moved member are pushed right, cascading; group gaps become empty space.
  // Returns { ok, delta, newIndices } — newIndices point at the moved slots after
  // the re-sort; on invalid input the sequence is untouched and newIndices is [].
  moveSlotsRipple(indices, draggedIndex, desiredStartBeat) {
    const n = this.songSequence.length;
    if (!Array.isArray(indices) || indices.length === 0
        || !indices.every(i => Number.isInteger(i) && i >= 0 && i < n)
        || !Number.isInteger(draggedIndex) || !indices.includes(draggedIndex)) {
      return { ok: false, delta: 0, newIndices: [] };
    }
    // Hold references to the affected slot objects BEFORE any mutation so the
    // returned indices can be resolved by identity after the re-sort.
    const group = indices.slice().sort((a, b) => a - b).map(i => this.songSequence[i]);
    if (group.length === 1) {
      const slot = group[0];
      const beforeBeat = slot.startBeat;
      // Delegates to the single-slot move; the sequence result is identical by
      // construction. The index is re-resolved from the held reference because
      // the sort may have changed the position.
      const b = this.moveSlotRipple(indices[0], desiredStartBeat);
      if (b === undefined) return { ok: false, delta: 0, newIndices: [] };
      return { ok: true, delta: slot.startBeat - beforeBeat,
        newIndices: [this.songSequence.indexOf(slot)] };
    }
    const dragged = this.songSequence[draggedIndex];
    // Snap like the single-slot move, but every group member is excluded from
    // the candidates (nearestBoundary takes one exclusion; filter them all here).
    const boundary = this.snapBoundaryExcluding(desiredStartBeat, group);
    const delta = Math.max(boundary - dragged.startBeat, -group[0].startBeat);
    // Place the non-group slots one by one in ascending original start order
    // (ties keep array order: stable sort). Obstacles are the shifted group
    // members AND the already placed non-group slots only — clips that have not
    // been processed yet are NOT obstacles, so the relative order of the
    // non-selected clips is preserved.
    const others = this.songSequence
      .filter(s => !group.includes(s))
      .sort((a, b) => a.startBeat - b.startBeat);
    const placed = [];
    for (const s of others) {
      // Re-check against every obstacle until the clip overlaps none; touching
      // edges is not an overlap.
      let guard = 0;
      while (guard++ < n + others.length + 2) {
        let end = -Infinity;
        for (const g of group) {
          const gs = g.startBeat + delta;
          if (gs < this.slotEndBeat(s) && (gs + this.slotSpanBeats(g)) > s.startBeat)
            end = Math.max(end, gs + this.slotSpanBeats(g));
        }
        for (const t of placed) {
          if (t === s) continue;
          if (t.startBeat < this.slotEndBeat(s) && this.slotEndBeat(t) > s.startBeat)
            end = Math.max(end, this.slotEndBeat(t));
        }
        if (end === -Infinity) break;
        s.startBeat = end;
      }
      placed.push(s);
    }
    group.forEach(g => { g.startBeat += delta; });
    this.songSequence.sort((a, b) => a.startBeat - b.startBeat);
    return {
      ok: true,
      delta,
      newIndices: group.map(g => this.songSequence.indexOf(g)).sort((a, b) => a - b),
    };
  }

  // Group duplicate with ripple: copies every slot in `indices` at the positions
  // produced by moveSlotsRipple (same snap/limit rules); the originals stay and
  // count as non-selected slots for collision — identical to how a single-slot
  // duplicateSlotAtRipple treats its original. Returns { ok, delta, newIndices }
  // with newIndices pointing at the freshly added copies; invalid input leaves
  // the sequence untouched (length unchanged) and returns newIndices [].
  duplicateSlotsAtRipple(indices, draggedIndex, desiredStartBeat) {
    const n = this.songSequence.length;
    if (!Array.isArray(indices) || indices.length === 0
        || !indices.every(i => Number.isInteger(i) && i >= 0 && i < n)
        || !Number.isInteger(draggedIndex) || !indices.includes(draggedIndex)) {
      return { ok: false, delta: 0, newIndices: [] };
    }
    // Hold references to the originals BEFORE any mutation (identity-based
    // resolution of the copy positions afterwards).
    const group = indices.slice().sort((a, b) => a - b).map(i => this.songSequence[i]);
    if (group.length === 1) {
      const orig = group[0];
      // Delegates to the single-slot duplicate; the copy is exactly the slot
      // object that this call added (objects after minus objects before).
      const beforeObjs = new Set(this.songSequence);
      const b = this.duplicateSlotAtRipple(indices[0], desiredStartBeat);
      if (b === undefined) return { ok: false, delta: 0, newIndices: [] };
      const copy = this.songSequence.find(s => !beforeObjs.has(s));
      if (!copy) return { ok: false, delta: 0, newIndices: [] };
      // The original is not re-sorted into a different object by the
      // single-slot duplicate, so identity resolution of its index is stable.
      return { ok: true, delta: copy.startBeat - orig.startBeat,
        newIndices: [this.songSequence.indexOf(copy)] };
    }
    const dragged = this.songSequence[draggedIndex];
    // Same snap as the group move: all originals excluded from candidates.
    const boundary = this.snapBoundaryExcluding(desiredStartBeat, group);
    const delta = Math.max(boundary - dragged.startBeat, -group[0].startBeat);
    // Originals stay and collide like non-selected slots (as the single-slot
    // duplicate does); copies land at the shifted positions.
    const copies = group.map(g => ({ ...g }));
    const all = this.songSequence.slice().sort((a, b) => a.startBeat - b.startBeat);
    for (const s of all) {
      let push = 0;
      for (const c of copies) {
        const cs = c.startBeat + delta;
        if (cs < this.slotEndBeat(s) && (cs + this.slotSpanBeats(c)) > s.startBeat) {
          push = Math.max(push, cs + this.slotSpanBeats(c) - s.startBeat);
        }
      }
      if (push > 0) s.startBeat += push;
    }
    copies.forEach(c => { c.startBeat += delta; });
    this.songSequence.push(...copies);
    this.songSequence.sort((a, b) => a.startBeat - b.startBeat);
    const newIndices = [];
    for (const c of copies) {
      const i = this.songSequence.indexOf(c);
      if (i !== -1) newIndices.push(i);
    }
    return { ok: true, delta, newIndices: newIndices.sort((a, b) => a - b) };
  }

  // Expanded sequence: loops expanded into consecutive entries.
  getExpandedSequence() {
    const expanded = [];
    this.songSequence.forEach(slot => {
      const b = findBlock(slot.blockId);
      if (!b) return;
      const spb = +document.getElementById('stepsPerBeat').value || 1;
      const len = b.steps.length / spb;
      for (let i = 0; i < (slot.loopCount || 1); i++) {
        expanded.push({ blockId: slot.blockId, startBeat: slot.startBeat + i * len });
      }
    });
    return expanded;
  }
}

const songEngine = new BSSGrooverSongEngine();

// =========================================
// SONG ASSEMBLY: the arrangement as one playback payload {events, totalBeats}.
// =========================================
function assembleSongPayload() {
  const spb   = +document.getElementById('stepsPerBeat').value || 1;
  let events = [];
  let totalBeats = 0;
  songEngine.followLengthChanges();
  for (const slot of songEngine.songSequence) {
    const b = findBlock(slot.blockId);
    if (!b || !b.steps.length) continue;
    const span = b.steps.length / spb;
    for (let l = 0; l < (slot.loopCount || 1); l++) {
      const base = slot.startBeat + l * span;
      const part = stepsToEvents(blockRampSteps(b.steps, b), spb, blockSwingAmount(b), base);
      events.push(...part.events);
      totalBeats = Math.max(totalBeats, base + span);
    }
  }
  events.sort((a, b) => a.start - b.start);

  // Loop window: when active, keep only events with beatStart in [loopStart,
  // loopEnd) — start inclusive, end exclusive. Events that begin before
  // loopStart are missing from the payload. totalBeats stays the window length
  // (end - start). Note lengths come from each event's beatLen; the scheduler
  // does not shorten them at the wrap.
  const loop = (typeof getTlLoop === 'function') ? getTlLoop() : null;
  if (loop) {
    const { start: ls, end: le } = loop;
    events = events
      .filter((e) => e.start >= ls - 1e-9 && e.start < le - 1e-9)
      .map((e) => Object.assign({}, e, { start: e.start - ls }));
    totalBeats = le - ls;
  }

  return { events, totalBeats };
}
