// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
//
// Song tab and block lines: chips, drag and drop, scrollbars, wiring.

// =========================================
// SONG TAB — palette + rendering + wiring
// =========================================
// =========================================
// BLOCK PALETTES — chips in both tabs (same model, different actions)
// Block tab: click = open in editor · right-click = delete.
// Song tab:  click = append to arrangement · right-click = delete.
// =========================================
function renderBlockEditorPalette() {
  const wrap = document.getElementById('blockPaletteEditor');
  if (!wrap) return;
  wrap.innerHTML = '';
  const spb = +document.getElementById('stepsPerBeat').value || 1;
  blocks.forEach((b, i) => {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'block-chip tl-block-' + ((i % 6) + 1);
    if (b.id === openBlockId) chip.classList.add('active');
    const beats = b.steps.length / spb;
    chip.textContent = blockLabel(b) + ' · ' + (Number.isInteger(beats) ? beats : beats.toFixed(1)) + ' beats';
    chip.dataset.tooltip = (BLOCK_TYPE_LABELS[b.type] || b.type) + (deriveInfoText(b) ? '\n' + deriveInfoText(b) : '') + '\nClick: open in editor · Drag into the DAW: export as MIDI · Right-click: delete';
    attachEditorChipDragOut(chip, b.id);
    chip.addEventListener('click', () => {
      if (chip._justDragged) return;
      openBlock(b.id);
      if (typeof scheduleCacheState === 'function') scheduleCacheState();
    });
    chip.dataset.blockId = b.id;   // the paint delete (attachBlockLinePaintDelete) finds the block through it
    chip.addEventListener('contextmenu', (e) => { e.preventDefault(); if (blockLineContextSuppressed()) return; deleteBlock(b.id); });
    wrap.appendChild(chip);
  });
  // Keeps the block line's scrollbar in step with the chips.
  if (typeof updatePaletteScrollbar === 'function') updatePaletteScrollbar('blockPaletteEditor', 'blockPaletteScrollTrack', 'blockPaletteScrollThumb');
}

/** Note Editor block line: dragging a chip out of the plugin window hands the block to the DAW as a .mid file. */
function attachEditorChipDragOut(chip, blockId) {
  let down = null, ghost = null;
  const end = () => {
    down = null;
    if (ghost) {
      ghost.remove(); ghost = null;
      chip._justDragged = true;   // the click that follows the release must not open the block
      setTimeout(() => { chip._justDragged = false; }, 0);
    }
  };
  chip.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    down = { x: e.clientX, y: e.clientY };
    try { chip.setPointerCapture(e.pointerId); } catch (_) {}
  });
  chip.addEventListener('pointermove', (e) => {
    if (!down) return;
    if (!ghost) {
      if (Math.hypot(e.clientX - down.x, e.clientY - down.y) <= 5) return;
      ghost = chip.cloneNode(true);
      ghost.classList.add('chip-ghost');
      ghost.style.transform = 'scale(' + uiScale() + ')';
      document.body.appendChild(ghost);
    }
    ghost.style.left = (e.clientX + 8) + 'px';
    ghost.style.top = (e.clientY + 8) + 'px';
    if (!tlPointerLeftWindow(e)) return;
    end();
    try { chip.releasePointerCapture(e.pointerId); } catch (_) {}
    tlStartBlockDragOut(blockId);
  });
  chip.addEventListener('pointerup', end);
  chip.addEventListener('pointercancel', end);
}

/** Dragging a chip onto the timeline: a ghost follows the pointer, a marker shows where the block lands (nearest clip
 *  boundary), releasing inserts it there and pushes later clips right. A click without movement only opens the block. */
function attachPaletteChipDrag(chip, blockId) {
  let down = null, ghost = null, dragged = false;
  const overTimeline = (e) => {
    const main = document.getElementById('tlMain');
    if (!main) return false;
    const r = main.getBoundingClientRect();
    return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
  };
  const dropBeat = (e) => Math.max(0, songEngine.nearestBoundary(Math.round(tlBeatFromClientX(uiX(e))), null));
  chip.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    down = { x: e.clientX, y: e.clientY };
    dragged = false;
    try { chip.setPointerCapture(e.pointerId); } catch (_) {}
  });
  chip.addEventListener('pointermove', (e) => {
    if (!down) return;
    if (!dragged && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) {
      dragged = true;
      ghost = chip.cloneNode(true);
      ghost.classList.add('chip-ghost');
      ghost.style.transform = 'scale(' + uiScale() + ')';
      document.body.appendChild(ghost);
    }
    if (!dragged) return;
    ghost.style.left = (e.clientX + 8) + 'px';
    ghost.style.top = (e.clientY + 8) + 'px';
    if (overTimeline(e)) tlShowDropMarker(dropBeat(e)); else tlHideDropMarker();
  });
  const finish = (e) => {
    if (!down) return;
    const wasDrag = dragged, onTl = wasDrag && e.type === 'pointerup' && overTimeline(e);
    down = null; dragged = false;
    if (ghost) { ghost.remove(); ghost = null; }
    tlHideDropMarker();
    try { chip.releasePointerCapture(e.pointerId); } catch (_) {}
    if (!wasDrag) return;                       // plain click is handled by the click listener
    chip._justDragged = true;
    setTimeout(() => { chip._justDragged = false; }, 0);
    if (!onTl) return;
    if (typeof songUndoCapture === 'function') songUndoCapture('Block inserted');
    const span = songEngine.slotSpanBeats({ blockId, loopCount: 1 });
    const boundary = songEngine.insertWithRipple(dropBeat(e), span, null);
    songEngine.songSequence.push({ blockId, startBeat: boundary, loopCount: 1 });
    songEngine.songSequence.sort((a, b) => a.startBeat - b.startBeat);
    renderSongTab();
  };
  chip.addEventListener('pointerup', finish);
  chip.addEventListener('pointercancel', finish);
}

function renderBlockPalette() {
  const wrap = document.getElementById('blockPalette');
  if (!wrap) return;
  wrap.innerHTML = '';
  const spb = +document.getElementById('stepsPerBeat').value || 1;
  blocks.forEach((b, i) => {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'block-chip tl-block-' + ((i % 6) + 1);
    if (b.id === openBlockId) chip.classList.add('active');
    const beats = b.steps.length / spb;
    chip.textContent = blockLabel(b) + ' · ' + (Number.isInteger(beats) ? beats : beats.toFixed(1)) + ' beats';
    chip.dataset.tooltip = (BLOCK_TYPE_LABELS[b.type] || b.type) + (deriveInfoText(b) ? '\n' + deriveInfoText(b) : '') + '\nClick: activate block · Drag onto the timeline: insert there · Double-click: rename · Right-click: delete';
    attachPaletteChipDrag(chip, b.id);
    // A plain click opens the block; it does not append it to the song and does not switch the tab.
    chip.addEventListener('click', () => {
      if (chip._justDragged) return;
      openBlock(b.id);
      renderBlockPalette();   // the active chip (and with it the evolution start block) follows the click at once
      if (typeof scheduleCacheState === 'function') scheduleCacheState();
    });
    chip.addEventListener('dblclick', async () => {
      const nn = await _bssPrompt('Rename block', 'New name', b.name, 'Rename');
      if (nn && nn !== b.name) {
        // Undo capture only where the undo UI is active (Song tab), like deleteBlock().
        if (typeof songUndoCapture === 'function' && typeof currentSection !== 'undefined' && currentSection === 'song') {
          songUndoCapture('Block renamed (' + b.name + ')');
        }
        b.name = nn;
        renderSongTab();
        renderBlockEditorPalette();
      }
    });
    chip.dataset.blockId = b.id;   // the paint delete (attachBlockLinePaintDelete) finds the block through it
    chip.addEventListener('contextmenu', (e) => { e.preventDefault(); if (blockLineContextSuppressed()) return; deleteBlock(b.id); });
    wrap.appendChild(chip);
  });
  // Keeps the block line's scrollbar in step with the chips.
  if (typeof updatePaletteScrollbar === 'function') updatePaletteScrollbar('blockPalette', 'songPaletteScrollTrack', 'songPaletteScrollThumb');
}

/**
 * Closes every gap in the arrangement: the clips keep their order and each one starts right
 * after the one before it. Returns true when the arrangement changed, false when it was empty
 * or already tight (nothing is captured for undo then).
 */
function consolidateSong() {
  const report = (msg) => { if (typeof setStatus === 'function') setStatus(msg, false); };
  if (!songEngine.songSequence.length) { report('Nothing to consolidate'); return false; }
  const sorted = [...songEngine.songSequence].sort((a, b) => a.startBeat - b.startBeat);
  let cursor = 0;
  const alreadyTight = sorted.every((slot) => {
    const tight = Math.abs(slot.startBeat - cursor) < 1e-9;
    cursor += songEngine.slotSpanBeats(slot);
    return tight;
  });
  if (alreadyTight) { report('Already consolidated — no gaps to close'); return false; }
  if (typeof songUndoCapture === 'function') songUndoCapture('Song consolidated');
  let beat = 0;
  songEngine.songSequence = sorted.map((slot) => {
    const moved = { ...slot, startBeat: beat };
    beat += songEngine.slotSpanBeats(slot);
    return moved;
  });
  if (typeof tlSetSelection === 'function') { try { tlSetSelection([]); } catch (_) {} }
  renderSongTab();
  if (typeof fitTimelineZoom === 'function') { try { fitTimelineZoom(); } catch (_) {} }
  return true;
}

function renderTlBlocksList() {
  const list = document.getElementById('tlBlocksList');
  if (!list) return;
  list.innerHTML = '';
  const spb = +document.getElementById('stepsPerBeat').value || 1;
  const bpb = (typeof beatsPerBar === 'function') ? beatsPerBar() : 4;
  blocks.forEach((b, i) => {
    const row = document.createElement('div');
    row.className = 'tl-blocks-row';
    const notes = (typeof notesOf === 'function') ? notesOf(b.steps).length : 0;
    const bars = b.steps.length / spb / bpb;
    const cell = (cls, txt) => { const s = document.createElement('span'); s.className = cls; s.textContent = txt; row.appendChild(s); };
    cell('c-idx', String(i + 1));
    cell('c-name', blockLabel(b));
    cell('c-type', BLOCK_TYPE_LABELS[b.type] || b.type);
    cell('c-bars', Number.isInteger(bars) ? String(bars) : bars.toFixed(1));
    cell('c-notes', String(notes));
    row.dataset.tooltip = (deriveInfoText(b) ? deriveInfoText(b) + '\n' : '') + 'Double-click: open in the Note Editor tab';
    row.addEventListener('dblclick', () => {
      if (typeof openBlock === 'function') openBlock(b.id);
      if (typeof setSection === 'function') setSection('sequencer');
    });
    list.appendChild(row);
  });
}

function renderSongTab() {
  renderTlBlocksList();
  // Keep the generator switch in sync with the state (idempotent).
  setGenMode(songGenMode);
  // Refresh the start-block dropdown after every pool change (selection stays where possible).
  syncEvoStartBlockOptions();
  // Block pool changed — recompute the evo preview (only when evolution mode is visible).
  if (songGenMode === 'evolution' && typeof refreshEvolutionData === 'function') {
    try { refreshEvolutionData(); } catch (e) { console.error(e); }
    if (typeof renderEvolutionPreview === 'function') { try { renderEvolutionPreview(); } catch (e) {} }
  }
  renderBlockPalette();
  if (typeof renderTimeline === 'function') renderTimeline();
  // Every arrangement change ends here — keep the external (DAW-synced) armed pattern current.
  if (typeof armExternalPlayback === 'function') {
    try { armExternalPlayback(); } catch (e) { console.error(e); }
  }
  // Click-based edits don't fire input/change events, so persist explicitly (debounced;
  // no-op outside the plugin). Closes the gap where click-only changes waited for a
  // later knob move to reach cacheState.
  if (typeof scheduleCacheState === 'function') {
    try { scheduleCacheState(); } catch (e) { console.error(e); }
  }
}

function initSongUI() {
  // Right-button paint delete in both block lines (Song tab and Note Editor).
  attachBlockLinePaintDelete(document.getElementById('blockPalette'));
  attachBlockLinePaintDelete(document.getElementById('blockPaletteEditor'));
  // Blocks are added with the Add Block menu.

  // Generate evolution — start block from #evoStartBlock -> chain of new blocks.
  document.getElementById('evoGenerateBtn')?.addEventListener('click', () => {
    try {
      generateEvolutionSong(document.getElementById('evoStartBlock').value);
    } catch (e) { console.error(e); }
  });

  // Start block changed — recompute the preview (only when the evolution panel is visible).
  document.getElementById('evoStartBlock')?.addEventListener('change', () => {
    // The dropdown and the block line are one selection: choosing a start block here selects it in the block line too.
    const chosen = findBlock(String(document.getElementById('evoStartBlock').value || ''));
    if (chosen && !isSongHelperBlock(chosen) && chosen.id !== openBlockId) {
      openBlock(chosen.id);
      if (typeof renderBlockPalette === 'function') { try { renderBlockPalette(); } catch (e) {} }
    }
    const pe = document.getElementById('genPanelEvolution');
    if (pe && pe.hidden) return;
    if (typeof refreshEvolutionData === 'function') { try { refreshEvolutionData(); } catch (e) { console.error(e); } }
    if (typeof renderEvolutionPreview === 'function') { try { renderEvolutionPreview(); } catch (e) {} }
  });

  // Evolution panel toggle (open/closed) — NOT an arrangement edit (no undo capture).
  document.getElementById('genModeEvolution')?.addEventListener('click', () => setGenMode(songGenMode === 'evolution' ? 'structure' : 'evolution'));

  document.getElementById('consolidateSongBtn')?.addEventListener('click', () => consolidateSong());

  document.getElementById('clearSongBtn')?.addEventListener('click', () => {
    if (typeof songUndoCapture === 'function') songUndoCapture('Song cleared');
    songEngine.songSequence = [];
    renderSongTab();
  });

  // Zoom controls (timeline.js provides the mechanics): slider like the Note Editor's #neZoom
  const tlZoomSlider = document.getElementById('tlZoom');
  if (tlZoomSlider && !tlZoomSlider._tlZoomAttached) {
    tlZoomSlider._tlZoomAttached = true;
    tlZoomSlider.addEventListener('input', () => tlSetZoom(+tlZoomSlider.value / 100));
  }
  document.getElementById('tlZoomFit')?.addEventListener('click', fitTimelineZoom);

  // Ctrl+wheel over the timeline = zoom
  const main = document.getElementById('tlMain');
  if (main) {
    main.addEventListener('wheel', (e) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      tlZoomBy(e.deltaY < 0 ? 1.1 : 1 / 1.1);
    }, { passive: false });
  }

  // Rectangle lasso over the empty lane area, incl. click-to-clear (timeline.js).
  if (typeof attachLassoSelectOnce === 'function') attachLassoSelectOnce();
  // Right-drag paint delete over clips, one undo entry per gesture (timeline.js).
  if (typeof attachPaintDeleteOnce === 'function') attachPaintDeleteOnce();
  // Height grip below the lane: drag resizes the clip lane, double-click resets (timeline.js).
  if (typeof attachTlResizeOnce === 'function') attachTlResizeOnce();
  // Loop row: drag on the ruler sets a new loop range (timeline.js).
  if (typeof attachTlLoopOnce === 'function') attachTlLoopOnce();

  // Undo/Redo buttons + Ctrl+Z wiring (undo.js; guarded so the page works without it).
  if (typeof initSongUndo === 'function') initSongUndo();

  renderSongTab();
}

// =========================================
// BLOCK LINE SCROLLBAR: a block line scrolls sideways when its chips do not fit. The native scrollbar is hidden; a thin
// track below the row has a draggable thumb. Wheel and dragging the empty area scroll too.
// =========================================
function updatePaletteScrollbar(palId, trackId, thumbId) {
  const pal = document.getElementById(palId);
  const track = document.getElementById(trackId);
  const thumb = document.getElementById(thumbId);
  if (!pal || !track || !thumb) return;
  track.style.left = pal.offsetLeft + 'px';
  track.style.width = pal.offsetWidth + 'px';
  const overflow = pal.scrollWidth - pal.clientWidth;
  if (overflow <= 1) { track.classList.remove('visible'); return; }
  track.classList.add('visible');
  const trackWidth = track.clientWidth;
  const thumbWidth = Math.max(30, trackWidth * (pal.clientWidth / pal.scrollWidth));
  const thumbLeft = (trackWidth - thumbWidth) * (pal.scrollLeft / overflow);
  thumb.style.width = thumbWidth + 'px';
  thumb.style.left = thumbLeft + 'px';
}

function initPaletteScroll(palId, trackId, thumbId) {
  const pal = document.getElementById(palId);
  const track = document.getElementById(trackId);
  const thumb = document.getElementById(thumbId);
  if (!pal || !track || !thumb) return;

  // The mouse wheel scrolls the block line sideways.
  pal.addEventListener('wheel', (e) => {
    if (pal.scrollWidth <= pal.clientWidth) return;
    e.preventDefault();
    pal.scrollLeft += (e.deltaY !== 0 ? e.deltaY : e.deltaX);
  }, { passive: false });

  // Dragging on the empty area of the block line pans it (pointer must not be on a chip).
  let pan = null;
  pal.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || e.target !== pal) return;
    pan = { startX: e.clientX, startScroll: pal.scrollLeft };
    pal.setPointerCapture(e.pointerId);
  });
  pal.addEventListener('pointermove', (e) => {
    if (!pan) return;
    pal.scrollLeft = pan.startScroll - (e.clientX - pan.startX);
  });
  const endPan = () => { pan = null; };
  pal.addEventListener('pointerup', endPan);
  pal.addEventListener('lostpointercapture', endPan);

  pal.addEventListener('scroll', () => updatePaletteScrollbar(palId, trackId, thumbId));
  window.addEventListener('resize', () => updatePaletteScrollbar(palId, trackId, thumbId));

  // Thumb: drag to scroll; clicking on the track jumps the line.
  let thumbDrag = null;
  thumb.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    thumbDrag = { startX: e.clientX, startLeft: thumb.offsetLeft };
    thumb.classList.add('dragging');
    thumb.setPointerCapture(e.pointerId);
  });
  thumb.addEventListener('pointermove', (e) => {
    if (!thumbDrag) return;
    const trackWidth = track.clientWidth;
    const thumbWidth = thumb.offsetWidth;
    const overflow = pal.scrollWidth - pal.clientWidth;
    let newLeft = thumbDrag.startLeft + (e.clientX - thumbDrag.startX);
    newLeft = Math.max(0, Math.min(trackWidth - thumbWidth, newLeft));
    pal.scrollLeft = overflow * (newLeft / (trackWidth - thumbWidth));
  });
  const endThumbDrag = () => { thumbDrag = null; thumb.classList.remove('dragging'); };
  thumb.addEventListener('pointerup', endThumbDrag);
  thumb.addEventListener('lostpointercapture', endThumbDrag);

  track.addEventListener('pointerdown', (e) => {
    if (e.target !== track) return;
    const rect = track.getBoundingClientRect();
    const thumbWidth = thumb.offsetWidth;
    const trackWidth = track.clientWidth;
    const clickX = Math.max(0, Math.min(trackWidth - thumbWidth, e.clientX - rect.left - thumbWidth / 2));
    const overflow = pal.scrollWidth - pal.clientWidth;
    pal.scrollLeft = overflow * (clickX / (trackWidth - thumbWidth));
  });

  updatePaletteScrollbar(palId, trackId, thumbId);
}

// One scrollbar per block line (Note Editor + Song tab).
initPaletteScroll('blockPaletteEditor', 'blockPaletteScrollTrack', 'blockPaletteScrollThumb');
initPaletteScroll('blockPalette', 'songPaletteScrollTrack', 'songPaletteScrollThumb');
