// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
// Timeline gestures on empty space: lasso, right-drag delete, lane height handle and loop row.

// Pure hit test for the rectangle lasso: clip spans as { i, start, end } in beats,
// lo/hi from a possibly reversed drag. A span counts when it overlaps the
// rectangle horizontally (strictly), never on a boundary touch. Modes: 'replace'
// ignores baseSet, 'add' unions with it, 'toggle' flips every hit index against it.
function tlLassoIndices(startBeat, endBeat, clipSpans, mode, baseSet) {
  const lo = Math.min(startBeat, endBeat), hi = Math.max(startBeat, endBeat);
  const hit = new Set();
  for (const s of clipSpans) if (s.start < hi && s.end > lo) hit.add(s.i);
  if (mode === 'toggle') {
    const out = new Set(baseSet);
    hit.forEach((i) => { if (out.has(i)) out.delete(i); else out.add(i); });
    return out;
  }
  if (mode === 'add') return new Set([...baseSet, ...hit]);
  return hit;
}

// A lasso drag needs at least this much horizontal travel to count as a drag;
// shorter movements are treated as plain clicks.
const TL_LASSO_MIN_DRAG_PX = 3;
function tlIsLassoDrag(startPx, endPx) {
  return Math.abs(endPx - startPx) >= TL_LASSO_MIN_DRAG_PX;
}

// Rectangle lasso over the empty lane area: left-button drag selects every clip
// the rectangle overlaps; Ctrl/Cmd toggles each hit clip against the selection at
// gesture start, Shift adds to it, a plain drag replaces it. A movement under the
// minimum distance is a click and clears the selection (plain click only). The
// preview rect #tlLassoRect is created in the track on demand and hidden again at
// the end of the gesture; renderTimeline wipes the track, so the next gesture
// re-creates it. Attached once.
let tlLassoAttached = false;

function attachLassoSelectOnce() {
  if (tlLassoAttached) return;
  tlLassoAttached = true;
  const track = document.getElementById('tlTrack');
  if (!track) return;
  let lasso = null; // { startX, startBeat, mode, baseSelection, moved, rectEl, previewSelection }

  const clipSpansNow = () => songEngine.songSequence
    .map((slot, i) => ({ slot, i }))
    .filter(({ slot }) => findBlock(slot.blockId))
    .map(({ slot, i }) => ({ i, start: slot.startBeat, end: slot.startBeat + tlClipSpanBeats(slot) }));

  track.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;                    // left button only
    if (e.target.closest('.tl-clip')) return;      // clips handle their own selection
    let rectEl = document.getElementById('tlLassoRect');
    if (!rectEl) {
      rectEl = document.createElement('div');
      rectEl.id = 'tlLassoRect';
      rectEl.className = 'tl-lasso-rect';
      track.appendChild(rectEl);
    }
    lasso = {
      startX: uiX(e),
      startBeat: tlBeatFromClientX(uiX(e)),
      mode: (e.ctrlKey || e.metaKey) ? 'toggle' : e.shiftKey ? 'add' : 'replace',
      baseSelection: new Set(tlSelectedIndices),
      moved: false,
      rectEl: rectEl,
    };
    try { track.setPointerCapture(e.pointerId); } catch (_) {}
  });

  track.addEventListener('pointermove', (e) => {
    if (!lasso) return;
    const curBeat = tlBeatFromClientX(uiX(e));
    if (!lasso.moved && tlIsLassoDrag(lasso.startX, uiX(e))) lasso.moved = true;
    if (!lasso.moved) return;
    const lo = Math.min(lasso.startBeat, curBeat), hi = Math.max(lasso.startBeat, curBeat);
    if (lasso.rectEl) {
      lasso.rectEl.style.display = 'block';
      lasso.rectEl.style.left = (lo * tlPxPerBeat() + TL_LEAD_IN_BEATS * tlPxPerBeat()) + 'px';
      lasso.rectEl.style.width = Math.max(1, (hi - lo) * tlPxPerBeat()) + 'px';
    }
    // Live preview: apply the would-be selection to the clip highlights while dragging.
    const preview = tlLassoIndices(lasso.startBeat, curBeat, clipSpansNow(), lasso.mode, lasso.baseSelection);
    lasso.previewSelection = preview;
    track.querySelectorAll('.tl-clip').forEach((el) => {
      el.classList.toggle('selected', preview.has(+el.dataset.idx));
    });
  });

  const finishLasso = () => {
    if (!lasso) return;
    if (lasso.moved) {
      tlSetSelection(lasso.previewSelection || []);
    } else if (tlSelectedIndices.size && lasso.mode === 'replace') {
      // Plain click on the empty lane clears the selection.
      tlSetSelection([]);
    }
    if (lasso.rectEl) lasso.rectEl.style.display = 'none';
    lasso = null;
  };
  track.addEventListener('pointerup', finishLasso);
  track.addEventListener('pointercancel', finishLasso);
}


// Pure step of the paint-delete collection: returns a new touched set with the clip
// under the pointer added; a null hit (empty lane area) leaves the set unchanged.
function tlPaintCollect(touched, hitIdx) {
  const next = new Set(touched);
  if (hitIdx != null) next.add(hitIdx);
  return next;
}

// Swallows the contextmenu event browsers fire after a right-button drag ends;
// disarms on the first event or after a short timeout.
let tlSuppressNextContextMenu = false;
document.addEventListener('contextmenu', (e) => {
  if (tlSuppressNextContextMenu) { e.preventDefault(); e.stopPropagation(); tlSuppressNextContextMenu = false; }
}, true);
function armTlContextMenuSuppress() {
  tlSuppressNextContextMenu = true;
  setTimeout(() => { tlSuppressNextContextMenu = false; }, 400);
}

// Right-button paint delete: press on the empty lane or on a clip and drag — every clip
// the pointer passes over is marked (.paint-marked) and deleted in one undo entry when
// the button is released (a single tlDeleteSlots call). elementFromPoint resolves the
// clip under the pointer because pointer capture pins e.target to the track. A right
// click without a real gesture (no clip passed over, no travel beyond the lasso
// threshold) deletes nothing and does not suppress the following contextmenu event.
// Attached once.
let tlPaintDeleteAttached = false;

function attachPaintDeleteOnce() {
  if (tlPaintDeleteAttached) return;
  tlPaintDeleteAttached = true;
  const track = document.getElementById('tlTrack');
  if (!track) return;
  let painting = null;   // { startX, downIdx, touchedIdx, movedPx, passedOver }
  const markedEls = [];  // clip elements currently carrying .paint-marked

  const clearMarks = () => {
    for (const el of markedEls) el.classList.remove('paint-marked');
    markedEls.length = 0;
  };

  track.addEventListener('pointerdown', (e) => {
    if (e.button !== 2) return;   // right button only
    e.preventDefault();
    const clip = e.target.closest('.tl-clip');
    painting = {
      startX: uiX(e),
      downIdx: clip ? +clip.dataset.idx : null,
      touchedIdx: new Set(clip ? [+clip.dataset.idx] : []),
      movedPx: false,
      passedOver: false,
    };
    try { track.setPointerCapture(e.pointerId); } catch (_) {}
  });

  track.addEventListener('pointermove', (e) => {
    if (!painting) return;
    if (!painting.movedPx && tlIsLassoDrag(painting.startX, uiX(e))) painting.movedPx = true;
    const el = document.elementFromPoint(e.clientX, e.clientY);
    const clipEl = el && el.closest('.tl-clip');
    if (!clipEl) return;
    const idx = +clipEl.dataset.idx;
    if (painting.touchedIdx.has(idx)) return;
    painting.passedOver = true;
    painting.touchedIdx = tlPaintCollect(painting.touchedIdx, idx);
    clipEl.classList.add('paint-marked');
    markedEls.push(clipEl);
  });

  const finishPaint = () => {
    if (!painting) return;
    const realGesture = painting.movedPx || painting.passedOver;
    // The clip under the initial press is deleted only when the pointer actually
    // moved beyond the lasso threshold; otherwise it stays untouched.
    const toDelete = [...painting.touchedIdx].filter(i =>
      i !== painting.downIdx || realGesture);
    painting = null;
    clearMarks();
    if (realGesture) armTlContextMenuSuppress();
    if (realGesture && toDelete.length) tlDeleteSlots(toDelete);
  };
  track.addEventListener('pointerup', finishPaint);
  track.addEventListener('pointercancel', () => { if (painting) { painting = null; clearMarks(); } });
}

// =========================================
// Track height handle — drag the grip below the lane to resize it, double-click
// resets. One pointer pixel is one height pixel; the result is clamped to the
// named limits above and applied live while dragging.
// =========================================
let tlResizeAttached = false;

function attachTlResizeOnce() {
  if (tlResizeAttached) return;
  const handle = document.getElementById('tlResizeHandle');
  if (!handle) return;
  tlResizeAttached = true;
  let drag = null, raf = 0;

  handle.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;   // left button only, other buttons stay inert
    tlTrackAuto = false;
    const shown = document.getElementById('tlTrack');
    const shownH = shown ? parseInt(shown.style.height, 10) : 0;
    if (shownH > 0) tlTrackH = Math.max(TL_TRACK_H_MIN, Math.min(TL_TRACK_H_MAX, shownH));
    drag = { startY: uiY(e), startH: tlTrackH };
    try { handle.setPointerCapture(e.pointerId); } catch (_) {}
    e.preventDefault();
  });

  handle.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const h = drag.startH + Math.round(uiY(e) - drag.startY);
    tlTrackH = Math.max(TL_TRACK_H_MIN, Math.min(TL_TRACK_H_MAX, h));
    // The height itself updates immediately; the render is coalesced so at most
    // one renderTimeline runs per animation frame.
    if (!raf) raf = requestAnimationFrame(() => { raf = 0; renderTimeline(); });
  });

  const end = () => {
    if (!drag) return;
    drag = null;
    const ls = tlStorage();
    if (ls) { try { ls.setItem('bssgroover.tlTrackH.v1', String(tlTrackH)); } catch (_) {} }
  };
  handle.addEventListener('pointerup', end);
  handle.addEventListener('pointercancel', end);

  handle.addEventListener('dblclick', () => {
    tlTrackH = TL_TRACK_H_DEFAULT;
    tlTrackAuto = false;
    const ls = tlStorage();
    if (ls) { try { ls.setItem('bssgroover.tlTrackH.v1', String(tlTrackH)); } catch (_) {} }
    renderTimeline();
  });
}

// Live re-arm after a loop change: push the fresh sequence to running playback so
// the new window is audible without stop/start. rearmPlayback() checks "playing"
// and "embedded" itself, so this is a no-op in a browser.
function tlRearmPlayback() {
  if (typeof rearmPlayback === 'function') { try { rearmPlayback(); } catch (e) { console.error(e); } }
}

// Loop row: dragging on the ruler sets a new loop range; a click or a too-short
// span changes nothing. The row element itself is persistent (renderTimeline only
// replaces its children), so the listeners attach once.
let tlLoopDragAttached = false;

function attachTlLoopOnce() {
  if (tlLoopDragAttached) return;
  const rulerRow = document.getElementById('tlLoopRuler');
  if (!rulerRow) return;
  tlLoopDragAttached = true;
  let drag = null;

  rulerRow.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;   // left button only, other buttons stay inert
    const handle = e.target && e.target.closest ? e.target.closest('.loop-handle') : null;
    if (handle) {
      // Dragging one edge of the active loop. Without a loop there is nothing to grab and the pointer is ignored.
      if (!getTlLoop()) return;
      drag = { edge: handle.dataset.edge, startX: uiX(e), moved: false };
      try { rulerRow.setPointerCapture(e.pointerId); } catch (_) {}
      e.preventDefault();
      return;
    }
    drag = { startX: uiX(e), anchorBeat: tlBeatFromClientX(uiX(e)), moved: false };
    try { rulerRow.setPointerCapture(e.pointerId); } catch (_) {}
    e.preventDefault();
  });

  const preview = (range) => {
    if (!range) return;
    const row = Array.from(rulerRow.children).find((c) => c.className === 'tl-loop-ruler');   // children is an HTMLCollection (no .find)
    const ov = row ? Array.from(row.children).find((c) => c.className === 'tl-loop-overlay') : null;
    if (!ov) return;
    // Live preview only: position the existing overlay, do not touch the loop state.
    const pxPerBeat = tlPxPerBeat();
    ov.style.display = 'block';
    ov.style.left = (range.start * pxPerBeat + TL_LEAD_IN_BEATS * pxPerBeat) + 'px';
    ov.style.width = ((range.end - range.start) * pxPerBeat) + 'px';
  };

  const restore = () => {
    // Plain click, cancelled gesture, or too-short span: show the current state again.
    renderTimeline();
  };

  // Right-click on the ruler row clears the loop: discard any running gesture,
  // clear via setTlLoop (which adds one 'Loop cleared' undo entry only when a
  // loop was active) and re-render.
  rulerRow.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    drag = null;
    setTlLoop(null, null);
    renderTimeline();
    tlRearmPlayback();
  });

  rulerRow.addEventListener('pointermove', (e) => {
    if (!drag) return;
    // Edge gesture without an active loop: nothing to grab, discard it before the drag math.
    if (drag.edge && getTlLoop() === null) { drag = null; restore(); return; }
    if (!drag.moved && Math.abs(uiX(e) - drag.startX) <= 4) return;   // dead zone before the gesture counts as a drag
    drag.moved = true;
    const beat = tlBeatFromClientX(uiX(e));
    if (drag.edge) preview(tlLoopEdgeDrag(drag.edge, beat, getTlLoop(), tlSongEndBeat()));
    else preview(tlLoopFromDrag(drag.anchorBeat, beat, tlSongEndBeat()));
  });

  rulerRow.addEventListener('pointerup', (e) => {
    if (!drag) return;
    // Edge gesture without an active loop: nothing to grab, discard it before the drag math.
    if (drag.edge && getTlLoop() === null) { drag = null; restore(); return; }
    const wasDrag = drag.moved;
    let range = null;
    if (wasDrag) {
      const beat = tlBeatFromClientX(uiX(e));
      range = drag.edge
        ? tlLoopEdgeDrag(drag.edge, beat, getTlLoop(), tlSongEndBeat())
        : tlLoopFromDrag(drag.anchorBeat, beat, tlSongEndBeat());
    }
    drag = null;
    const cur = getTlLoop();
    if (range && (!cur || range.start !== cur.start || range.end !== cur.end)) {
      setTlLoop(range.start, range.end); renderTimeline(); tlRearmPlayback();
    } else restore();
  });

  rulerRow.addEventListener('pointercancel', () => {
    if (!drag) return;
    drag = null;
    restore();
  });
}
