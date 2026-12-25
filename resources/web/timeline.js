// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
// Arrangement view of the Song tab: bar ruler, loop row, block clips, playhead, zoom and editing.

const TL_ZOOM_MIN = 0.25, TL_ZOOM_MAX = 8;   // same range as the Note Editor zoom slider (25..800 %)
const TL_BASE_PX_PER_BAR = 40;
const TL_FIT_MIN_PX_PER_BAR = 2;   // lowest px per bar the auto-fit may choose (long takes)
// Clip lane height in px, dragged with the handle below the timeline; the chosen value is stored.
const TL_TRACK_H_MIN = 44, TL_TRACK_H_MAX = 400, TL_TRACK_H_DEFAULT = 96;
// localStorage is only available in the embedded WebView; a plain browser has no
// window.localStorage, so every access must be guarded (tests stub it).
function tlStorage() { return (typeof localStorage !== 'undefined') ? localStorage : null; }
let tlTrackH = TL_TRACK_H_DEFAULT;
// Auto height: until the user drags the handle (or a height was saved), the lane grows to fill the free
// height of the timeline panel instead of staying at the 96 px minimum.
let tlTrackAuto = true;
try {
  const ls = tlStorage();
  if (ls) {
    const savedTlH = parseInt(ls.getItem('bssgroover.tlTrackH.v1'), 10);
    if (savedTlH >= TL_TRACK_H_MIN && savedTlH <= TL_TRACK_H_MAX) { tlTrackH = savedTlH; tlTrackAuto = false; }
  }
} catch (_) {}
// One empty bar before beat 1 to give the playhead marker room (otherwise clipped).
const TL_LEAD_IN_BEATS = 4;
// Padding past the song end so new clips have a visible drop area. Not counted in fit.
const TL_ENDLESS_BEATS = 8;

let tlClipDragActive = false;                // a clip drag gesture is live (attachClipDrag): renderTimeline() must not wipe the track meanwhile
let tlAutoFit = false;                       // set by app.js when the Song tab opens (real browser only); follows the visible width
let tlUserZoomed = false;                    // true after a manual zoom: auto-fit stays off
let tlZoom = 1;                              // Multiplier on tlFitRefPxPerBar.
let tlFitRefPxPerBar = TL_BASE_PX_PER_BAR;   // Set only by explicit fit actions.
let tlPlayheadBeat = -1;                     // -1 = hidden (not playing a song)

// --- Editing: selection set and anchor for Shift ranges. ---
let tlSelectedIndices = new Set();
let tlSelectAnchorIdx = null;

// A bar is beatsPerBar() beats.
const TL_BEATS_PER_BAR = 4;
function tlBeatsPerBar() { return (typeof beatsPerBar === 'function') ? beatsPerBar() : TL_BEATS_PER_BAR; }
function tlCurrentPxPerBar() { return tlFitRefPxPerBar * tlZoom; }
function tlPxPerBeat() { return tlCurrentPxPerBar() / tlBeatsPerBar(); }

// --- Loop window -----------------------------------------------------------
// null/null = no loop. The window is a JS-side payload filter: assembleSongPayload
// keeps only events with beatStart in [loopStart, loopEnd) — start inclusive,
// end exclusive. Events that begin before loopStart are missing from the payload.
// note lengths come from each event's beatLen; the scheduler does not shorten
// them at the wrap.
let tlLoopStart = null, tlLoopEnd = null;

/**
 * Internal apply: sets or clears the loop window without undo capture and
 * without the song-end check. Used by restoreSongState so that recall and
 * undo/redo never create their own undo entries. Validation: both values
 * finite, start >= 0, end - start >= one bar (4 beats); anything else (or
 * null/null) clears the loop.
 */
function tlApplyLoop(start, end) {
  if (start === null && end === null) { tlLoopStart = null; tlLoopEnd = null; return; }
  if (!Number.isFinite(start) || !Number.isFinite(end)
      || start < 0 || (end - start) < tlBeatsPerBar()) {
    tlLoopStart = null; tlLoopEnd = null;
    return;
  }
  tlLoopStart = start; tlLoopEnd = end;
}

/**
 * Set or clear the loop window from the UI. Returns true if accepted.
 * Validation: both values finite, start >= 0, end > start, (end - start) >= one bar
 * (4 beats), and end <= song end (tlSongEndBeat). Exactly one undo entry per
 * action ('Loop set' / 'Loop cleared'), captured before the mutation because the
 * loop window is part of the Song state snapshot (serializeSongState reads
 * getTlLoop) and must appear in the 'before' image.
 */
function setTlLoop(start, end) {
  const wasActive = (tlLoopStart !== null);
  if (start === null && end === null) {
    // Clearing: only capture when a loop was actually active (no-op otherwise).
    if (wasActive && typeof songUndoCapture === 'function') songUndoCapture('Loop cleared');
    tlApplyLoop(null, null);
    return true;
  }
  if (!Number.isFinite(start) || !Number.isFinite(end)) return false;
  if (start < 0) return false;
  if (end - start < tlBeatsPerBar()) return false;
  const songEnd = tlSongEndBeat();
  if (songEnd > 0 && end > songEnd) return false;
  if (typeof songUndoCapture === 'function') songUndoCapture('Loop set');
  tlApplyLoop(start, end);
  return true;
}

/** Current loop window, or null when no loop is active. */
function getTlLoop() { return (tlLoopStart === null) ? null : { start: tlLoopStart, end: tlLoopEnd }; }

/**
 * Loop range from a drag gesture over the ruler row: both beats are rounded to
 * whole beats, ordered so that start <= end, and clamped to [0, songEnd] (the
 * upper clamp only when songEnd > 0, same rule as setTlLoop). Returns
 * {start, end}, or null when the span is shorter than one bar.
 */
function tlLoopFromDrag(anchorBeat, curBeat, songEnd) {
  let a = Math.round(anchorBeat), b = Math.round(curBeat);
  if (a > b) { const t = a; a = b; b = t; }
  if (a < 0) a = 0;
  if (songEnd > 0 && b > songEnd) b = songEnd;
  if (b - a < tlBeatsPerBar()) return null;
  return { start: a, end: b };
}

/**
 * Loop range after dragging one edge of an existing loop. The beat is rounded
 * to whole beats; 'start' moves the start down to at most loop.end - one bar,
 * never below 0; 'end' moves the end up to at least loop.start + one bar and,
 * only when songEnd > 0 and songEnd >= loop.start + one bar, at most songEnd.
 */
function tlLoopEdgeDrag(edge, beat, loop, songEnd) {
  const b = Math.round(beat);
  if (edge === 'start') {
    let s = Math.min(b, loop.end - tlBeatsPerBar());
    if (s < 0) s = 0;
    return { start: s, end: loop.end };
  }
  let e = Math.max(b, loop.start + tlBeatsPerBar());
  if (songEnd > 0 && songEnd >= loop.start + tlBeatsPerBar() && e > songEnd) e = songEnd;
  return { start: loop.start, end: e };
}

function tlSongEndBeat() {
  if (!songEngine.songSequence.length) return 0;
  return Math.max(...songEngine.songSequence.map(s => songEngine.slotEndBeat(s)));
}

// =========================================
// Clip note preview — pure data function (no DOM, no drawing).
// For every note of the block (notesOf from note-edit-core.js) one rectangle {x, y, w, h},
// scaled into the clip area w x h: x/width from start step and length relative to the
// block length (block.steps.length); y/height from MIDI relative to the min/max of the
// block's notes — every semitone in [min..max] gets one row, highest note on top. A row is
// never taller than h/12 (one octave); a narrower range sits centered. Minimum height 1 px. Empty block or no notes =
// empty list. No side effects. Rendering happens in renderTimeline.
// =========================================
function buildClipNotePreview(block, w, h) {
  const out = [];
  if (!block || !Array.isArray(block.steps) || block.steps.length === 0) return out;
  const W = Math.max(1, Math.round(+w) || 1);
  const H = Math.max(1, Math.round(+h) || 1);
  const notes = notesOf(block.steps);
  if (!notes.length) return out;
  const len = block.steps.length;
  let minMidi = Infinity, maxMidi = -Infinity;
  for (const n of notes) {
    if (n.midi < minMidi) minMidi = n.midi;
    if (n.midi > maxMidi) maxMidi = n.midi;
  }
  const span = maxMidi - minMidi;
  const rowH = H / Math.max(span + 1, 12);          // maximum note height
  const top = (H - rowH * (span + 1)) / 2;          // narrow ranges are centered
  for (const n of notes) {
    const xF = (n.start / len) * W;
    const wF = (n.len / len) * W;
    const yF = top + (maxMidi - n.midi) * rowH;      // highest note on top (small y)
    const hF = rowH;
    out.push({ x: Math.round(xF), y: Math.round(yF), w: Math.max(1, Math.round(wF)), h: Math.max(1, Math.round(hF)) });
  }
  return out;
}

// =========================================
// RENDERING — ruler + clips + playhead (DOM-based)
// =========================================
// Beat length of one slot: block step count over steps-per-beat, times loop count.
function tlClipSpanBeats(slot) {
  const b = findBlock(slot.blockId);
  if (!b) return 0;
  const spb = +document.getElementById('stepsPerBeat').value || 1;
  return (b.steps.length / spb) * (slot.loopCount || 1);
}

/** Loop row of the ruler: display only, from getTlLoop(); the overlay is hidden without a loop. */
function tlRenderLoopRow(loopRuler, pxPerBeat, leadInPx) {
  const loopRow = document.createElement('div');
  loopRow.className = 'tl-loop-ruler';
  loopRow.dataset.tooltip = 'Loop Range\nDrag to set a loop range. Right-click to clear it.';
  const loopOverlay = document.createElement('div');
  loopOverlay.className = 'tl-loop-overlay';
  const tlLoop = getTlLoop();
  if (tlLoop) {
    loopOverlay.style.display = 'block';
    loopOverlay.style.left = (tlLoop.start * pxPerBeat + leadInPx) + 'px';
    loopOverlay.style.width = ((tlLoop.end - tlLoop.start) * pxPerBeat) + 'px';
  } else {
    loopOverlay.style.display = 'none';
  }
  ['start', 'end'].forEach((edge) => {
    const h = document.createElement('div');
    h.className = 'loop-handle ' + edge;
    h.dataset.edge = edge;   // the pointer handlers read this to know which edge is being dragged
    loopOverlay.appendChild(h);
  });
  loopRow.appendChild(loopOverlay);
  if (loopRuler) loopRuler.replaceChildren(loopRow);
}

/** Beat marks, with a bar number every few bars (thinned when zoomed out). */
function tlRenderRulerMarks(ruler, totalBeats, pxPerBar, pxPerBeat, leadInPx) {
  const showBeats = pxPerBeat >= 8;
  const MIN_BAR_LABEL_PX = 26;
  const beatsInBar = tlBeatsPerBar();
  let barLabelStride = 1;
  while (barLabelStride * pxPerBar < MIN_BAR_LABEL_PX) barLabelStride *= 2;
  for (let b = 0; b < totalBeats; b++) {
    if (!showBeats && b % beatsInBar !== 0) continue;
    const isBar = (b % beatsInBar === 0);
    if (isBar && (b / beatsInBar) % barLabelStride !== 0) continue;
    const mark = document.createElement('div');
    mark.className = 'tl-ruler-mark' + (isBar ? ' tl-ruler-bar' : '');
    mark.style.left = (b * pxPerBeat + leadInPx) + 'px';
    mark.style.width = Math.max(1, pxPerBeat - 1) + 'px';
    if (isBar) mark.textContent = String(b / beatsInBar + 1);
    ruler.appendChild(mark);
  }
}

/** Fill colour of the clip miniatures: the CSS variable --bg as "r,g,b", white where it cannot be resolved. */
function tlNoteRgb() {
  try {
    const v = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
    if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v)) {
      let hx = v.slice(1);
      if (hx.length === 3) hx = hx.split('').map((c) => c + c).join('');
      return parseInt(hx.slice(0, 2), 16) + ',' + parseInt(hx.slice(2, 4), 16) + ',' + parseInt(hx.slice(4, 6), 16);
    }
    if (/^rgba?\(/.test(v)) return v.replace(/^rgba?\(|\)$/g, '').split(',').slice(0, 3).join(',');
  } catch (_) {}
  return '255,255,255';
}

/** Note miniature of a clip: a canvas over the whole clip (the label is drawn on top) that takes no pointer events.
 *  Opacity follows the velocity. */
function tlAppendClipNotes(clip, block, clipWpx, trackHeight) {
  const notes = (typeof notesOf === 'function') ? notesOf(block.steps) : [];
  if (!notes.length) return;
  const w = Math.max(1, clipWpx - 2);
  const h = Math.max(1, (trackHeight || 96) - 24) - 4;   // lane height minus the clip padding
  const dpr = Math.min(2, (typeof devicePixelRatio !== 'undefined' ? devicePixelRatio : 1) || 1);
  const canvas = document.createElement('canvas');
  canvas.className = 'tl-clip-notes';
  canvas.style.left = '0px';
  canvas.style.top = '2px';
  canvas.style.width = w + 'px';
  canvas.style.height = h + 'px';
  const rects = buildClipNotePreview(block, w, h);
  if (rects.length > 0) {
    canvas.width = Math.max(1, Math.round(w * dpr));
    canvas.height = Math.max(1, Math.round(h * dpr));
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.scale(canvas.width / w, canvas.height / h);
      const rgb = tlNoteRgb();
      for (let k = 0; k < rects.length && k < notes.length; k++) {
        const r = rects[k];
        ctx.fillStyle = 'rgba(' + rgb + ',' + (0.35 + 0.6 * Math.min(1, (notes[k].vel || 100) / 127)).toFixed(2) + ')';
        ctx.fillRect(r.x, r.y, r.w, r.h);
      }
    }
  }
  clip.appendChild(canvas);
}

/** Appends the clip of timeline slot i to the track. */
function tlAppendClip(track, slot, i, pxPerBeat, leadInPx) {
  const b = findBlock(slot.blockId);
  if (!b) return;
  const span = tlClipSpanBeats(slot);
  const clipWpx = Math.max(4, span * pxPerBeat - 2);   // reused for the note preview below
  const clip = document.createElement('div');
  const colorIdx = Math.max(0, blocks.findIndex(x => x.id === b.id)) % 6;
  clip.className = 'tl-clip tl-block-' + (colorIdx + 1);
  clip.style.left = (slot.startBeat * pxPerBeat + leadInPx) + 'px';
  clip.style.width = clipWpx + 'px';
  const label = document.createElement('span');
  label.textContent = b.name;
  clip.appendChild(label);
  if (slot.loopCount > 1) {
    const rep = document.createElement('span');
    rep.className = 'tl-clip-rep';
    rep.textContent = '\u00d7' + slot.loopCount;
    clip.appendChild(rep);
  }
  clip.dataset.tooltip = b.name + ' · ' + span + ' beats, from beat ' + (slot.startBeat + 1) +
    (slot.loopCount > 1 ? ' (\u00d7' + slot.loopCount + ')' : '') +
    '\nDrag: move · Shift+drag: duplicate · Right-click / right-drag: delete';
  clip.dataset.idx = i;
  clip.classList.toggle('selected', tlSelectedIndices.has(i));

  attachClipDrag(clip, i);
  track.appendChild(clip);
  tlAppendClipNotes(clip, b, clipWpx, track.clientHeight);   // after appendChild: the track has its height then
}

function renderTimeline() {
  if (typeof songEngine !== 'undefined' && songEngine.followLengthChanges) songEngine.followLengthChanges();
  const main  = document.getElementById('tlMain');
  const ruler = document.getElementById('tlRuler');
  const loopRuler = document.getElementById('tlLoopRuler');
  const track = document.getElementById('tlTrack');
  if (!main || !ruler || !track) return;

  const savedScrollLeft = main.scrollLeft;
  // A clip drag is live (attachClipDrag): wiping #tlTrack would detach the captured clip
  // element and kill the gesture — the drop marker lives in #tlMain and would survive as a
  // frozen line over an empty lane while the dragged block is gone. The renderSongTab() at
  // the end of the drag paints the final state, so skipping this render loses nothing.
  if (tlClipDragActive) return;
  ruler.innerHTML = '';
  track.innerHTML = '';

  // Until the user zooms by hand, the song follows the visible width.
  if (tlAutoFit && tlZoom === 1 && main.clientWidth > 0 && tlSongEndBeat() > 0) {
    const ppb = main.clientWidth / (TL_LEAD_IN_BEATS + tlSongEndBeat() + TL_ENDLESS_BEATS);
    // The floor keeps a short song readable; it is low on purpose so a long take (minutes of loops) still fits the width.
    tlFitRefPxPerBar = Math.max(TL_FIT_MIN_PX_PER_BAR, Math.min(160, ppb * tlBeatsPerBar()));
  }
  const pxPerBar  = tlCurrentPxPerBar();
  const pxPerBeat = pxPerBar / tlBeatsPerBar();
  const leadInPx  = TL_LEAD_IN_BEATS * pxPerBeat;
  const songEnd   = tlSongEndBeat();

  // Fill the viewport at least; extend past the song end for a drop area.
  const viewportBeats = (Math.max(50, main.clientWidth) - leadInPx) / pxPerBeat;
  const totalBeats = Math.max(songEnd + TL_ENDLESS_BEATS, viewportBeats);
  const totalW = totalBeats * pxPerBeat + 20 + leadInPx;
  ruler.style.width = totalW + 'px';
  if (loopRuler) loopRuler.style.width = totalW + 'px';
  track.style.width = totalW + 'px';
  let laneH = tlTrackH;
  if (tlTrackAuto && main.clientHeight > 0 && ruler.offsetHeight > 0) {
    const free = main.clientHeight - ruler.offsetHeight - (loopRuler ? loopRuler.offsetHeight : 0) - 24;
    laneH = Math.max(tlTrackH, Math.min(TL_TRACK_H_MAX, free));
  }
  track.style.height = laneH + 'px';   // the handle below the lane resizes this

  tlRenderLoopRow(loopRuler, pxPerBeat, leadInPx);
  tlRenderRulerMarks(ruler, totalBeats, pxPerBar, pxPerBeat, leadInPx);

  // Clips: one per slot, in arrangement order.
  songEngine.songSequence.forEach((slot, i) => tlAppendClip(track, slot, i, pxPerBeat, leadInPx));

  // Empty arrangement: say how to fill it.
  if (songEngine.songSequence.length === 0) {
    const hint = document.createElement('div');
    hint.className = 'tl-empty-hint';
    hint.textContent = 'Empty song \u2014 click a block above to append it, or use Generate Song.';
    track.appendChild(hint);
  }

  // Playhead: reposition if a song playhead is active.
  tlSetPlayheadBeat(tlPlayheadBeat);

  main.scrollLeft = savedScrollLeft;
}

// Called from transport.js on every 'playPos' bridge event (and after renders).
function tlSetPlayheadBeat(beat) {
  tlPlayheadBeat = (beat === undefined || beat < 0) ? -1 : beat;
  const main = document.getElementById('tlMain');
  if (!main) return;
  let el = main.querySelector('.tl-playhead');
  if (!el) {
    el = document.createElement('div');
    el.className = 'tl-playhead';
    main.appendChild(el);
  }
  if (tlPlayheadBeat < 0) { el.style.display = 'none'; return; }
  el.style.display = 'block';
  el.style.left = (tlPlayheadBeat * tlPxPerBeat() + TL_LEAD_IN_BEATS * tlPxPerBeat()) + 'px';
}

// =========================================
// ZOOM
// =========================================
function updateZoomLabel() {
  const el = document.getElementById('tlZoomVal');
  if (el) el.textContent = Math.round(tlZoom * 100) + '%';
  // Keep the slider thumb in sync with programmatic zooms (fit, auto-fit, Ctrl+wheel).
  const s = document.getElementById('tlZoom');
  if (s && +s.value !== Math.round(tlZoom * 100)) s.value = String(Math.round(tlZoom * 100));
}

// Absolute zoom from the #tlZoom slider (like neSetZoom in note-editor.js): fraction, 1 = 100 %.
function tlSetZoom(z) {
  const next = Math.min(TL_ZOOM_MAX, Math.max(TL_ZOOM_MIN, +z || 1));
  if (Math.abs(next - tlZoom) < 1e-9) return;
  tlAutoFit = false; tlUserZoomed = true;   // manual zoom: stop following the width
  tlZoom = next;
  renderTimeline();
  updateZoomLabel();
}

function tlZoomBy(factor) {
  const next = Math.min(TL_ZOOM_MAX, Math.max(TL_ZOOM_MIN, tlZoom * factor));
  if (Math.abs(next - tlZoom) < 1e-9) return;
  tlAutoFit = false; tlUserZoomed = true;   // manual zoom: stop following the width
  tlZoom = next;
  renderTimeline();
  updateZoomLabel();
}

// Fit the whole song into the visible width (with trailing reserve).
function fitTimelineZoom() {
  const main = document.getElementById('tlMain');
  if (!main) return;
  const songEnd = tlSongEndBeat();
  if (songEnd <= 0) {
    tlFitRefPxPerBar = TL_BASE_PX_PER_BAR;
    tlZoom = 1;
  } else {
    const avail = Math.max(50, main.clientWidth);
    const pxPerBeat = avail / (TL_LEAD_IN_BEATS + songEnd + TL_ENDLESS_BEATS);
    tlFitRefPxPerBar = pxPerBeat * tlBeatsPerBar();
    tlZoom = 1;
  }
  renderTimeline();
  updateZoomLabel();
}

// =========================================
// EDITING: selection, drag to move, Shift drag to duplicate, right click to delete.
// =========================================
