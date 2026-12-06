// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
// Timeline editing: selection, keyboard commands and deleting clips.

// Client X -> absolute beat on the timeline (lead-in excluded). The track rect
// already reflects the current horizontal scroll of the .tl-wrap container.
function tlBeatFromClientX(clientX) {
  const track = document.getElementById('tlTrack');
  if (!track) return 0;
  const rect = uiRect(track);
  const pxPerBeat = tlPxPerBeat();
  const x = clientX - rect.left;                 // content px, lead-in included
  return Math.max(0, (x - TL_LEAD_IN_BEATS * pxPerBeat) / pxPerBeat);
}

// Beat at a content x inside #tlTrack (lead-in included). The clip drag uses it with the dragged clip's left edge.
function tlBeatFromTrackX(x) {
  return Math.max(0, (x - TL_LEAD_IN_BEATS * tlPxPerBeat()) / tlPxPerBeat());
}

// Replace the selection set and refresh the clip highlight without a full re-render.
function tlSetSelection(indices) {
  tlSelectedIndices = new Set(indices);
  const anchor = tlSelectedIndices.size ? Math.max(...tlSelectedIndices) : null;
  if (anchor !== null) tlSelectAnchorIdx = anchor;
  syncTlSelection();
}

function syncTlSelection() {
  // the evolution preview shades the part of the selected clips
  if (typeof songGenMode !== 'undefined' && songGenMode === 'evolution' && typeof renderEvolutionPreview === 'function') {
    try { renderEvolutionPreview(); } catch (e) { console.error(e); }
  }
  document.querySelectorAll('#tlTrack .tl-clip').forEach(el => {
    el.classList.toggle('selected', tlSelectedIndices.has(+el.dataset.idx));
  });
}

// Selection commands for the Song tab.
function tlSelectAll() {
  const n = songEngine.songSequence.length;
  tlSetSelection(n ? Array.from({ length: n }, (_, i) => i) : []);
}

function tlSelectNone() {
  tlSetSelection([]);
}

function tlInvertSelection() {
  const n = songEngine.songSequence.length;
  const all = new Set(Array.from({ length: n }, (_, i) => i));
  tlSetSelection([...all].filter(i => !tlSelectedIndices.has(i)));
}

// Same guards as neHandleKey in note-editor.js:
// Song tab active + #songSection visible, focus not in INPUT/TEXTAREA/SELECT.
// true = handled (UI should preventDefault), false = ignore.
function tlHandleKey(e) {
  if (!e || !e.key) return false;
  if (typeof currentSection !== 'undefined' && currentSection === 'song') {
    const pane = document.getElementById('songSection');
    if (!pane || pane.hidden) return false;
  } else {
    return false;
  }
  const t = e.target && e.target.tagName;
  if (t === 'INPUT' || t === 'TEXTAREA' || t === 'SELECT') return false;   // not inside input fields
  const key = e.key;
  if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && (key === 'a' || key === 'A')) {
    tlSelectAll();
    return true;
  }
  if (e.altKey && !e.ctrlKey && (key === 'a' || key === 'A')) {
    tlSelectNone();
    return true;
  }
  if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && (key === 'i' || key === 'I')) {
    tlInvertSelection();
    return true;
  }
  if (!e.ctrlKey && !e.altKey && !e.metaKey && (key === 'Delete' || key === 'Backspace')) {
    if (tlSelectedIndices.size > 0) {
      tlDeleteSlots([...tlSelectedIndices]);
      return true;
    }
    return false;
  }
  return false;
}

// Thin wiring — document keydown (like neInitKeyboard in note-editor.js).
function tlInitKeyboard() {
  if (document._tlKeyAttached) return;
  document._tlKeyAttached = true;
  document.addEventListener('keydown', (e) => {
    try { if (tlHandleKey(e) && e.preventDefault) e.preventDefault(); } catch (err) { console.error(err); }
  });
}

// Delete the given slot indices (descending so splicing stays valid), then re-render.
function tlDeleteSlots(indices) {
  const idxArr = [...indices].sort((a, b) => b - a);
  if (!idxArr.length) return;
  if (typeof songUndoCapture === 'function') songUndoCapture('Clip deleted');
  tlSetSelection([]);
  idxArr.forEach(i => songEngine.removeSlot(i));
  renderSongTab();
}
