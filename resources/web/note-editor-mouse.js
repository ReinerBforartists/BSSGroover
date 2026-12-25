// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
// Note editor mouse editing on the piano roll.

/** Gesture preview on the overlay layer (during the gesture; the selection is redrawn afterwards). */
function neRenderGesturePreview(drag) {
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
  if (!drag || !drag.geom) return;
  const geom = drag.geom, swing = drag.swing;

  if (drag.kind === 'paint') {
    for (const cs of drag.cells) {
      const r = cellRectAt(geom, cs, drag.midi, swing);
      if (drag.mode === 'add') { ctx.fillStyle = 'rgba(52,152,219,0.38)'; ctx.fillRect(r.x, r.y, r.w, r.h); }
      else { ctx.strokeStyle = '#ff5a5a'; ctx.lineWidth = 2; ctx.strokeRect(r.x + 1, r.y + 1, Math.max(1, r.w - 2), Math.max(1, r.h - 2)); }
    }
  } else if (drag.kind === 'erase') {
    for (const n of notesOf(sequence)) {
      if (!drag.cells.some((c) => c.midi === n.midi && c.step >= n.start && c.step < n.start + n.len)) continue;
      const r = noteRectAt(sequence, n.id, geom, swing);
      if (!r) continue;
      ctx.strokeStyle = '#ff5a5a'; ctx.lineWidth = 2;
      ctx.strokeRect(r.x + 1, r.y + 1, Math.max(1, r.w - 2), Math.max(1, r.h - 2));
      ctx.beginPath(); ctx.moveTo(r.x, r.y); ctx.lineTo(r.x + r.w, r.y + r.h); ctx.stroke();
    }
  } else if (drag.kind === 'move') {
    if (drag.curStep !== null && drag.curMidi !== null) {
      const d = neDragDelta(drag, drag.curStep, drag.curMidi);   // same offset as the commit on release
      ctx.fillStyle = 'rgba(255,176,0,0.55)';
      for (const id of neDragIds(drag)) {
        const r = noteRectAt(sequence, id, geom, swing);
        // higher pitch = further up (y grows downwards)
        if (r) ctx.fillRect(r.x + d.dStep * geom.pxPerStep, r.y - d.dMidi * geom.keyHeight, r.w, r.h);
      }
    }
  } else if (drag.kind === 'resize') {
    if (drag.curX !== null && drag.curX !== undefined) {
      // The bar snaps like the release: it is the note as the commit would write it.
      const r = noteRectAt(resizeNoteToX(sequence, drag.noteId, drag.curX, geom, swing), drag.noteId, geom, swing);
      if (r) {
        ctx.fillStyle = '#FFB000';   // orange: stands out over the old note, also when it gets shorter
        ctx.fillRect(r.x, r.y, r.w, r.h);
      }
    }
  }
}

/** Notes taken along by a move drag: the whole selection when the grabbed note is part of it, else just that note. */
function neDragIds(drag) {
  return (neSelection.has(drag.noteId) && neSelection.size > 1) ? Array.from(neSelection) : [drag.noteId];
}

/** Offset of a move drag. A purely vertical drag never shifts in time; the pitch offset keeps every note in 0..127. */
function neDragDelta(drag, curStep, curMidi) {
  const dStep = (curStep === drag.downStep) ? 0 : quantizeStep(curStep, neCurrentGrid()) - drag.downStep;
  const dragged = new Set(neDragIds(drag));
  const midis = notesOf(sequence).filter((n) => dragged.has(n.id)).map((n) => n.midi);
  let dMidi = curMidi - drag.downMidi;
  if (midis.length) dMidi = Math.max(-Math.min(...midis), Math.min(127 - Math.max(...midis), dMidi));
  return { dStep, dMidi };
}

/** Right-edge hit for length dragging: up to 10 px inside the note (at most 40 % of a narrow one) and 4 px beyond its
 *  end where no note lies. */
function neEdgeAt(x, y, geom, swing) {
  const inside = hitTestNote(sequence, x, y, geom, swing);
  if (inside !== null) {
    const r = noteRectAt(sequence, inside, geom, swing);
    return x >= r.x + r.w - Math.min(10, r.w * 0.4) ? inside : null;
  }
  return hitTestRightEdge(sequence, x - 4, y, geom, swing);
}

/** The gesture a pointer press starts: right button = erase, Ctrl = paint, right edge of a note = resize, note = move
 *  (a click selects), else empty (a click places a note, a drag selects a rectangle). */
function neGestureAt(e, x, y, geom, swing) {
  if (e.button === 2) return 'erase';
  if (e.ctrlKey || e.metaKey) return 'paint';
  if (neEdgeAt(x, y, geom, swing) !== null) return 'resize';
  return hitTestNote(sequence, x, y, geom, swing) !== null ? 'move' : 'empty';
}

/** Pointer position relative to an element, in canvas pixels. */
function neLocalPoint(el, e) {
  const rect = uiRect(el);
  return { x: uiX(e) - rect.left, y: uiY(e) - rect.top };
}

/** Gesture state of a pointer press on the roll: { kind, sx, sy, lx, ly, moved, rectEl, geom, swing, ... } */
function neStartDrag(canvas, e) {
  const { x, y } = neLocalPoint(canvas, e);
  const d = { kind: 'empty', sx: uiX(e), sy: uiY(e), lx: x, ly: y, moved: false, rectEl: null };
  if (!sequence || sequence.length === 0) return d;
  const geom = neCurrentGeometry();
  if (!geom) return d;
  d.geom = geom; d.swing = neSwingFraction();
  d.kind = neGestureAt(e, x, y, geom, d.swing);
  d.downStep = pixelToStep(x, geom, d.swing);
  d.downMidi = pixelToMidi(y, geom);
  if (d.kind === 'paint') {
    d.mode = (d.downStep !== null) ? paintModeForCell(sequence, d.downStep, d.downMidi) : 'add';
    d.midi = d.downMidi;
    d.cells = (d.downStep !== null) ? [d.downStep] : [];   // the pressed cell belongs to the gesture
    if (d.mode === 'add' && d.midi !== null) nePreviewNote(d.midi);
  } else if (d.kind === 'erase') {
    d.cells = [];
  } else if (d.kind === 'resize') {
    d.noteId = neEdgeAt(x, y, geom, d.swing);
  } else if (d.kind === 'move') {
    d.noteId = hitTestNote(sequence, x, y, geom, d.swing);
    d.lastPreviewMidi = d.downMidi;   // the pressed pitch is already sounding at the first move
  }
  if (d.kind === 'move' || d.kind === 'resize') neHoldNote(d.downMidi);   // pressed note sounds as long as it is held
  return d;
}

/** Mouse pointer without a button held: shows what a drag at this point would do. */
function neHoverCursor(canvas, e) {
  const geom = (sequence && sequence.length > 0) ? neCurrentGeometry() : null;
  if (!geom || !canvas.style) return;
  const { x, y } = neLocalPoint(canvas, e);
  const swing = neSwingFraction();
  canvas.style.cursor = neEdgeAt(x, y, geom, swing) !== null ? 'ew-resize'
    : (hitTestNote(sequence, x, y, geom, swing) !== null ? 'move' : '');
}

/** Rectangle of a selection drag in empty space (screen pixels, on the page body). */
function neUpdateSelectRect(drag, e) {
  if (!drag.rectEl) {
    const el = document.createElement('div');
    el.className = 'ne-select-rect';
    (document.body || document.documentElement).appendChild(el);
    drag.rectEl = el;
  }
  drag.rectEl.style.left = Math.min(drag.sx, uiX(e)) * uiScale() + 'px';
  drag.rectEl.style.top = Math.min(drag.sy, uiY(e)) * uiScale() + 'px';
  drag.rectEl.style.width = Math.abs(uiX(e) - drag.sx) * uiScale() + 'px';
  drag.rectEl.style.height = Math.abs(uiY(e) - drag.sy) * uiScale() + 'px';
}

/** Pointer move of a running gesture: collects cells or tracks the target, and draws the preview. */
function neDragMove(canvas, drag, e) {
  if (!drag.moved && (Math.abs(uiX(e) - drag.sx) > NE_DRAG_THRESHOLD_PX || Math.abs(uiY(e) - drag.sy) > NE_DRAG_THRESHOLD_PX)) {
    drag.moved = true;
    try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
  }
  if (!drag.moved || !drag.geom) return;
  const { x, y } = neLocalPoint(canvas, e);

  if (drag.kind === 'empty') { neUpdateSelectRect(drag, e); return; }
  if (drag.kind === 'paint') {
    const step = pixelToStep(x, drag.geom, drag.swing);
    if (step !== null && drag.cells.indexOf(step) === -1) {
      drag.cells.push(step);
      nePreviewNote(drag.midi);   // new cell -> tone (not on every mouse event)
    }
  } else if (drag.kind === 'erase') {
    const step = pixelToStep(x, drag.geom, drag.swing);
    const midi = pixelToMidi(y, drag.geom);   // only the note under the pointer
    if (step !== null && midi !== null && !drag.cells.some((c) => c.step === step && c.midi === midi)) drag.cells.push({ step, midi });
  } else if (drag.kind === 'move') {
    drag.curStep = pixelToStep(x, drag.geom, drag.swing);
    drag.curMidi = pixelToMidi(y, drag.geom);
    if (drag.curMidi !== null && drag.curMidi !== drag.lastPreviewMidi) {   // tone on a pitch change only
      drag.lastPreviewMidi = drag.curMidi;
      neHoldNote(drag.curMidi);
    }
  } else if (drag.kind === 'resize') {
    drag.curX = x;
  } else {
    return;
  }
  neRenderGesturePreview(drag);
}

/** Release of a selection gesture (click on a note or its edge, or a rectangle). False if the gesture is an edit. */
function neFinishSelection(canvas, d, e, geom, swing) {
  const mods = { shiftKey: !!(e && e.shiftKey), ctrlKey: !!(e && e.ctrlKey), metaKey: !!(e && e.metaKey) };
  if ((d.kind === 'move' || d.kind === 'resize') && !d.moved) {
    neSelection = neSelectionAfterClick(sequence, d.lx, d.ly, geom, swing, mods, neSelection);
  } else if (d.kind === 'empty' && d.moved) {
    const to = neLocalPoint(canvas, e);
    neSelection = neSelectionAfterRect(sequence, d.lx, d.ly, to.x, to.y, geom, swing, mods, neSelection);
  } else {
    return false;
  }
  neRenderHighlight();
  return true;
}

/** Result of an edit gesture: { steps (null = no change), movedIds (selection after a move) }. Throws when the core
 *  rejects it (collision, phrase boundary). */
function neGestureEdit(canvas, d, e, geom, swing) {
  const grid = neCurrentGrid();   // snap grid in steps
  const result = { steps: null, movedIds: null };
  if (d.kind === 'paint') {
    // Painted cells snap to the grid.
    const rawCells = d.cells.length ? d.cells : (d.downStep !== null ? [d.downStep] : []);
    const cells = [];
    for (const c of rawCells) { const q = quantizeStep(c, grid); if (q >= 0 && q < sequence.length && cells.indexOf(q) === -1) cells.push(q); }
    if (cells.length && d.midi !== null) result.steps = paintPath(sequence, cells, d.midi, d.mode).steps;
  } else if (d.kind === 'erase') {
    const cells = d.cells.length ? d.cells : ((d.downStep !== null && d.downMidi !== null) ? [{ step: d.downStep, midi: d.downMidi }] : []);
    if (cells.length) result.steps = erasePath(sequence, cells).steps;
  } else if (d.kind === 'move') {
    const to = neLocalPoint(canvas, e);
    const step = pixelToStep(to.x, geom, swing);
    const midi = pixelToMidi(to.y, geom);
    if (step === null || midi === null || d.downStep === null || d.downMidi === null) return result;
    const delta = neDragDelta(d, step, midi);
    const ids = neDragIds(d);
    if (!delta.dStep && !delta.dMidi) return result;
    const res = nudgeNotes(sequence, ids, delta.dStep, delta.dMidi);   // all or nothing
    if (res.error) neShowBlockLockPill('Cannot move selection: ' + res.error);
    else { result.steps = res.steps; if (neSelection.has(d.noteId)) result.movedIds = res.newIds; }
  } else if (d.kind === 'resize') {
    result.steps = resizeNoteToX(sequence, d.noteId, neLocalPoint(canvas, e).x, geom, swing);
  } else if (d.kind === 'empty' && !d.moved) {
    // Click in empty space: place a note as long as the snap grid.
    result.steps = placeNoteAt(sequence, d.lx, d.ly, geom, swing, grid);
    nePreviewNote(pixelToMidi(d.ly, geom));
  }
  return result;
}

/** Release of a gesture: selection, or one commit of the edit. A rejected gesture changes nothing. */
function neFinishDrag(canvas, d, e) {
  if (d.rectEl) d.rectEl.remove();
  if (!sequence || sequence.length === 0) return;
  const geom = d.geom || neCurrentGeometry();
  if (!geom) { neRenderHighlight(); return; }
  const swing = (d.swing !== undefined) ? d.swing : neSwingFraction();
  if (neFinishSelection(canvas, d, e, geom, swing)) return;

  let edit;
  try {
    edit = neGestureEdit(canvas, d, e, geom, swing);
  } catch (err) {
    console.error('neInit: Geste verworfen', err);
    neRenderHighlight();
    return;
  }
  if (edit.steps && edit.steps !== sequence) {
    neCommitSteps(edit.steps);   // renderSequence() runs neOnRender and redraws the selection
    if (edit.movedIds) { neSelection = new Set(edit.movedIds); neRenderHighlight(); }
  } else {
    neRenderHighlight();
  }
}

/** Pointer handlers of the piano roll. */
function neAttachRollPointer(canvas) {
  // Right-drag erases: no context menu.
  canvas.addEventListener('contextmenu', (e) => { if (e && e.preventDefault) e.preventDefault(); });
  let drag = null;
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button === 0 || e.button === 2) drag = neStartDrag(canvas, e);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (drag) neDragMove(canvas, drag, e);
    else neHoverCursor(canvas, e);
  });
  const finish = (e) => {
    if (!drag) return;
    const d = drag;
    drag = null;
    neReleaseNote();
    neFinishDrag(canvas, d, e);
  };
  canvas.addEventListener('pointerup', finish);
  canvas.addEventListener('pointercancel', finish);
}

/** The piano keys left of the roll: a press sounds the key, dragging glides over the keys. */
function neAttachKeysPointer(keys) {
  let down = false;
  const sound = (e) => {
    const geom = neCurrentGeometry();
    if (geom) neHoldNote(pixelToMidi(neLocalPoint(keys, e).y, geom));
  };
  keys.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    down = true;
    try { keys.setPointerCapture(e.pointerId); } catch (_) {}
    sound(e);
  });
  keys.addEventListener('pointermove', (e) => { if (down) sound(e); });
  const end = () => { down = false; neReleaseNote(); };
  keys.addEventListener('pointerup', end);
  keys.addEventListener('pointercancel', end);
}

/** Wires the Note Editor: piano roll gestures, velocity lane, block settings and keyboard shortcuts. */
function neInit() {
  const canvas = document.getElementById('mainSeqCanvas');
  if (!canvas || canvas._neAttached) return;
  canvas._neAttached = true;
  neAttachRollPointer(canvas);
  const keys = document.getElementById('seqPianoKeys');
  if (keys && keys.addEventListener) neAttachKeysPointer(keys);
  // A release outside the roll or a lost window must not leave a note hanging.
  if (typeof window !== 'undefined' && window.addEventListener) {
    for (const type of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(type, neReleaseNote);
  }
  neInitVelocityLane();
  // Block length, feel and derive box; time signature and genre; keyboard of the Note Editor and the Song tab.
  [typeof neInitBarsInput === 'function' ? neInitBarsInput : null,
   typeof neInitFeelSelect === 'function' ? neInitFeelSelect : null,
   typeof neInitTypeSelect === 'function' ? neInitTypeSelect : null,
   typeof neInitChordSelect === 'function' ? neInitChordSelect : null,
   typeof neInitDeriveControls === 'function' ? neInitDeriveControls : null,
   typeof neInitNumeratorSelect === 'function' ? neInitNumeratorSelect : null,
   typeof neInitGenreSelect === 'function' ? neInitGenreSelect : null,
   typeof neInitDenominatorSelect === 'function' ? neInitDenominatorSelect : null,
   typeof neInitKeyboard === 'function' ? neInitKeyboard : null,
   typeof tlInitKeyboard === 'function' ? tlInitKeyboard : null,
  ].forEach((init) => { if (init) { try { init(); } catch (e) { console.error(e); } } });
}

// =========================================================
// Velocity lane below the piano roll (#seqVelLane): one bar per note at the x position of the note.
// - Dragging a bar changes its velocity; if it is selected, all selected notes change by the same amount.
// - Ctrl+drag paints over the nearest bars.
// - A click selects (Shift toggles).
// The lane redraws during the gesture and commits once on release. It has no rectangle selection and plays no notes.
// =========================================================
