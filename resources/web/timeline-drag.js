// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
// Timeline clip drag: move and duplicate clips, drag clips and blocks out of the window into the DAW.

// Drop marker: a vertical line previewing where the dragged clip will land.
function tlShowDropMarker(beat) {
  const main = document.getElementById('tlMain');
  if (!main) return;
  let el = main.querySelector('.tl-drop-marker');
  if (!el) { el = document.createElement('div'); el.className = 'tl-drop-marker'; main.appendChild(el); }
  el.style.display = 'block';
  el.style.left = (beat * tlPxPerBeat() + TL_LEAD_IN_BEATS * tlPxPerBeat()) + 'px';
}
function tlHideDropMarker() {
  const el = document.querySelector('.tl-main .tl-drop-marker');
  if (el) el.style.display = 'none';
}

// Selection rules for a clip pointer event: plain -> this clip · Shift -> range from
// anchor · Ctrl/Cmd -> toggle. Extracted so the group-drag path can defer it to
// pointerup when no drag happened (the selection must not change on pointerdown of a
// multi-clip selection that is about to be dragged as a whole).
function applyClipSelection(idx, shiftKey, ctrlOrMeta) {
  if (shiftKey && tlSelectAnchorIdx != null) {
    const lo = Math.min(tlSelectAnchorIdx, idx), hi = Math.max(tlSelectAnchorIdx, idx);
    const range = []; for (let i = lo; i <= hi; i++) range.push(i);
    tlSetSelection(range);
  } else if (ctrlOrMeta) {
    const next = new Set(tlSelectedIndices);
    next.has(idx) ? next.delete(idx) : next.add(idx);
    tlSelectAnchorIdx = idx;
    tlSetSelection(next);
  } else {
    tlSelectAnchorIdx = idx;
    tlSetSelection([idx]);
  }
}

// True once a captured drag has left the plugin window: the OS keeps delivering
// pointer moves while a button is held, with coordinates outside the viewport.
function tlPointerLeftWindow(e) {
  return e.clientX <= 0 || e.clientY <= 0 || e.clientX >= innerWidth - 1 || e.clientY >= innerHeight - 1;
}

// Native drag-out of the plugin window: the selection (or the dragged clip when it is not
// selected) is handed to C++ as Base64 SMF bytes, which starts an OS-level file drag the DAW
// can drop. A single flag makes the handover one-shot per gesture — later pointer moves or a
// stray pointercancel must not start a second drag; it is cleared by tlResetDragOut() when C++
// replies that the drag ended or failed (bridge handlers in transport.js).
let tlDragOutActive = false;
function tlStartClipDragOut(idx) {
  if (tlDragOutActive) return;
  if (typeof hostBridge === 'undefined' || !hostBridge.isEmbedded) return;
  const selected = tlSelectedIndices.size >= 2 ? [...tlSelectedIndices].sort((a, b) => a - b)
    : (tlSelectedIndices.has(idx) ? [idx] : []);
  const data = typeof selectedSlotsSmfBase64 === 'function'
    ? selectedSlotsSmfBase64(selected, idx) : null;
  if (!data) return;
  tlDragOutActive = true;
  hostBridge.send('startNativeDragExport', {
    data,
    name: selected.length >= 2 ? 'bssgroover-selection.mid' : 'bssgroover-clip.mid'
  });
}

// Native drag-out of one block (Note Editor block line): the block as it plays (swing, gate), starting at tick 0.
function tlStartBlockDragOut(blockId) {
  if (tlDragOutActive) return;
  if (typeof hostBridge === 'undefined' || !hostBridge.isEmbedded) return;
  const b = findBlock(blockId);
  if (!b || !b.steps.length) return;
  const spb = +document.getElementById('stepsPerBeat').value || 1;
  const events = stepsToEvents(blockRampSteps(b.steps, b), spb, blockSwingAmount(b)).events;
  if (!events.length) return;
  const smf = buildSongSmfBytes(events, 0);
  let bin = '';
  for (let i = 0; i < smf.length; i += 0x8000) bin += String.fromCharCode.apply(null, smf.subarray(i, i + 0x8000));
  tlDragOutActive = true;
  hostBridge.send('startNativeDragExport', { data: btoa(bin), name: 'bssgroover-block.mid' });
}

// Clears the one-shot flag once C++ has replied that the native drag-out ended or failed, so
// the next gesture can hand over again. Called from the bridge reply handlers in transport.js.
function tlResetDragOut() {
  tlDragOutActive = false;
}

/// A clip that is part of a multi-selection is dragged together with the whole selection.
function tlIsGroupDrag(idx) {
  return tlSelectedIndices.has(idx) && tlSelectedIndices.size >= 2;
}

// Beat the dragged clip lands on: its left edge (content px), not the mouse, rounded to whole beats.
function tlClipDropBeat(drag, e) {
  return Math.round(tlBeatFromTrackX(drag.clipLeft0 + (uiX(e) - drag.startX)));
}

// Gesture state of a press on a clip. followEls = [[element, left at the start], ...]: the grabbed clip and the group
// members, which move with the pointer (without a real DOM only the grabbed clip).
function tlClipDragStart(clip, idx, e) {
  const group = !e.ctrlKey && !e.metaKey && tlIsGroupDrag(idx);
  if (!group) applyClipSelection(idx, e.shiftKey, e.ctrlKey || e.metaKey);
  const members = (group && clip.parentElement && typeof clip.parentElement.querySelectorAll === 'function')
    ? [...clip.parentElement.querySelectorAll('.tl-clip.selected')]
    : [clip];
  clip.classList.add('dragging');
  const drag = {
    startX: uiX(e), moved: false,
    selDeferred: group,   // a group member changes the selection only if the press turns out to be a click
    clipLeft0: parseFloat(clip.style.left) || 0,
    followEls: members.map((el) => [el, parseFloat(el.style.left) || 0]),
  };
  drag.followEls.forEach(([el]) => el.classList.add('dragging'));
  tlClipDragActive = true;   // renderTimeline() must not wipe the track while this gesture is live
  try { clip.setPointerCapture(e.pointerId); } catch (_) {}
  return drag;
}

// Ends the live follow and the drop marker.
function tlClipDragStop(clip, drag, e) {
  for (const [el] of drag.followEls) el.classList.remove('dragging', 'duplicating');
  tlClipDragActive = false;
  tlHideDropMarker();
  try { clip.releasePointerCapture(e.pointerId); } catch (_) {}
}

// Live preview: the clips follow the pointer, the marker shows the drop point, snapped as on release.
function tlClipDragFollow(clip, idx, drag, e) {
  const dx = uiX(e) - drag.startX;
  for (const [el, left0] of drag.followEls) el.style.left = (left0 + dx) + 'px';
  const desired = tlClipDropBeat(drag, e);
  let snap;
  if (tlIsGroupDrag(idx)) {
    const group = [...tlSelectedIndices].sort((a, b) => a - b).map(i => songEngine.songSequence[i]);
    snap = songEngine.snapBoundaryExcluding(desired, group);
  } else {
    snap = songEngine.nearestBoundary(desired, e.shiftKey ? null : songEngine.songSequence[idx]);
  }
  clip.classList.toggle('duplicating', e.shiftKey);
  tlShowDropMarker(Math.max(0, snap));
}

// Moves (or with duplicate = true copies) the dragged clip or the whole selection to the drop beat, pushing others.
function tlDropClips(idx, desired, duplicate) {
  const capture = (label) => { if (typeof songUndoCapture === 'function') songUndoCapture(label); };
  if (tlIsGroupDrag(idx)) {
    const indices = [...tlSelectedIndices].sort((a, b) => a - b);
    capture(duplicate ? 'Clips duplicated' : 'Clips moved');
    const result = duplicate
      ? songEngine.duplicateSlotsAtRipple(indices, idx, desired)
      : songEngine.moveSlotsRipple(indices, idx, desired);
    tlSetSelection(result && result.ok ? result.newIndices : []);
  } else if (duplicate) {
    capture('Clip duplicated');   // the original stays, a copy is inserted at the drop point
    const before = new Set(songEngine.songSequence);
    songEngine.duplicateSlotAtRipple(idx, desired);
    const created = songEngine.songSequence.find(s => !before.has(s));
    tlSetSelection(created ? [songEngine.songSequence.indexOf(created)] : []);
  } else {
    capture('Clip moved');
    const ref = songEngine.songSequence[idx];
    songEngine.moveSlotRipple(idx, desired);
    tlSetSelection([songEngine.songSequence.indexOf(ref)]);
  }
}

// Double click: opens the clip's block in the Note Editor, like opening it and switching the tab.
function tlOpenClipBlock(idx) {
  const slot = songEngine.songSequence[idx];
  if (!slot) return;
  let opened = false;
  if (typeof openBlock === 'function') { try { opened = openBlock(slot.blockId); } catch (e) { console.error(e); } }
  if (!opened) return;
  if (typeof setSection === 'function') { try { setSection('sequencer'); } catch (e) { console.error(e); } }
  if (typeof scheduleCacheState === 'function') { try { scheduleCacheState(); } catch (e) { console.error(e); } }
}

// Drag a clip: moves it (pushing others), Shift+drag duplicates. Leaving the window drags it into the DAW.
function attachClipDrag(clip, idx) {
  let drag = null;

  clip.addEventListener('pointerdown', (e) => {
    if (e.button === 0) drag = tlClipDragStart(clip, idx, e);   // the right button is reserved for delete
  });

  clip.addEventListener('pointermove', (e) => {
    if (!drag) return;
    if (Math.abs(uiX(e) - drag.startX) > 3) drag.moved = true;
    if (!drag.moved) return;
    if (tlPointerLeftWindow(e)) {
      // Abort the internal drag without any slot change, then start the native drag-out.
      tlClipDragStop(clip, drag, e);
      drag = null;
      renderSongTab();   // the clips followed the pointer: back to their data positions
      tlStartClipDragOut(idx);
      return;
    }
    tlClipDragFollow(clip, idx, drag, e);
  });

  const finish = (e) => {
    if (!drag) return;   // also covers a gesture already handed over to the native drag-out
    const d = drag;
    drag = null;
    tlClipDragStop(clip, d, e);
    if (!d.moved) {
      if (d.selDeferred) applyClipSelection(idx, e.shiftKey, e.ctrlKey || e.metaKey);
      return;
    }
    tlDropClips(idx, tlClipDropBeat(d, e), e.shiftKey);
    renderSongTab();
  };
  clip.addEventListener('pointerup', finish);
  clip.addEventListener('pointercancel', finish);

  clip.addEventListener('dblclick', () => tlOpenClipBlock(idx));

  // Right click deletes the clip, or all selected clips.
  clip.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const targets = (tlSelectedIndices.has(idx) && tlSelectedIndices.size > 1) ? [...tlSelectedIndices] : [idx];
    tlDeleteSlots(targets);
  });
}
