// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
// Note editor view: bar ruler, Phrase Length row, vertical and horizontal zoom of the piano roll.

/**
 * Hook from render.js renderSequence(): sequence identity changed -> the
 * selection refers to other notes and is cleared; otherwise only redraw
 * (resize/regeneration of the same block keeps the selection).
 */
/** Bar ruler above the piano roll: one label + tick per bar (geometry of the roll). */
function neRenderRuler() {
  const ruler = document.getElementById('seqRuler');
  if (!ruler) return;
  ruler.innerHTML = '';
  const geom = neCurrentGeometry();
  if (!geom) return;
  const spb = Math.max(1, +document.getElementById('stepsPerBeat').value || 4);
  const bpb = (typeof beatsPerBar === 'function') ? beatsPerBar() : 4;
  const stepsPerBar = spb * bpb;
  const bars = Math.ceil(geom.totalSteps / stepsPerBar);
  let stride = 1;   // long blocks: only every 2nd, 4th, ... bar gets a number
  while (stride * stepsPerBar * geom.pxPerStep < 26) stride *= 2;
  for (let b = 0; b < bars; b += stride) {
    const mark = document.createElement('span');
    mark.className = 'seq-ruler-mark';
    mark.style.left = (b * stepsPerBar * geom.pxPerStep) + 'px';
    mark.textContent = String(b + 1);
    ruler.appendChild(mark);
  }
  neRenderPhraseRow();
}

/** "Phrase Length" row below the piano roll: the generated pattern as the first segment, its repeats behind it. Dragging
 *  the right edge of the first segment sets the pattern length in steps (Ctrl: whole bars). */
function neRenderPhraseRow() {
  const row = document.getElementById('nePhraseRow');
  if (!row) return;
  row.innerHTML = '';
  const geom = neCurrentGeometry();
  const b = (typeof findOpenBlock === 'function') ? findOpenBlock() : null;
  if (!geom || !b || !b.params) return;
  const total = geom.totalSteps, px = geom.pxPerStep;
  const stepsPerBar = Math.max(1, +document.getElementById('stepsPerBeat').value || 4) * ((typeof beatsPerBar === 'function') ? beatsPerBar() : 4);
  const len = Math.max(1, Math.min(total, b.params.phraseLen || total));
  const locked = b.edited === true || (typeof isFollowingBlock === 'function' && isFollowingBlock(b));
  row.className = 'ne-phrase-row' + (locked ? ' ne-phrase-locked' : '');
  row.dataset.tooltip = 'Phrase Length\nThis much is generated; it repeats (with Variation) to the end of the block. Drag the right edge of the first part, Ctrl: whole bars.' +
    (locked ? '\nHand-edited or derived block: the length of its pattern is fixed.' : '');
  const seg = (start, n, cls, label) => {
    const e = document.createElement('div');
    e.className = 'ne-phrase-seg ' + cls;
    e.style.left = (start * px) + 'px';
    e.style.width = Math.max(1, n * px - 1) + 'px';
    e.textContent = label;
    row.appendChild(e);
    return e;
  };
  // the repeats: at most 200 boxes, further ones would be narrower than a pixel or two anyway
  const shown = Math.min(200, Math.ceil(total / len));
  for (let k = 1; k < shown; k++) seg(k * len, (k === shown - 1) ? total - k * len : len, '', len * px > 18 ? '\u2192' : '');
  const first = seg(0, len, 'ne-phrase-first', '');
  const label = document.createElement('span');
  label.className = 'ne-phrase-label';
  label.textContent = 'Phrase Length';
  row.appendChild(label);   // its own line above the segments
  if (locked) return;
  const handle = document.createElement('div');
  handle.className = 'ne-phrase-handle';
  first.appendChild(handle);
  let drag = null;
  handle.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault(); e.stopPropagation();
    drag = { x: e.clientX, len };
    try { handle.setPointerCapture(e.pointerId); } catch (_) {}
  });
  handle.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const s = (typeof uiScale === 'function') ? uiScale() : 1;
    let n = len + (e.clientX - drag.x) / s / px;
    n = e.ctrlKey ? Math.round(n / stepsPerBar) * stepsPerBar : Math.round(n);
    drag.len = Math.max(4, Math.min(total, n));
    first.style.width = Math.max(1, drag.len * px - 1) + 'px';  });
  handle.addEventListener('pointerup', () => {
    if (!drag) return;
    const n = drag.len;
    drag = null;
    neSetPhraseLength(n);
  });
  handle.addEventListener('pointercancel', () => { drag = null; neRenderPhraseRow(); });
}

/** New pattern length of the open block: through the Pattern control, so it behaves exactly like the knob. */
function neSetPhraseLength(steps) {
  const el = document.getElementById('phraseLen');
  if (!el || +el.value === steps) { neRenderPhraseRow(); return; }
  el.value = String(steps);
  el.dispatchEvent(new Event('input'));
  el.dispatchEvent(new Event('change'));
  if (window.knobRefresh && window.knobRefresh.phraseLen) window.knobRefresh.phraseLen();
}

/** Vertical view of the piano roll: null = fit to the notes, else {center, range} in semitones within MIDI 0..127.
 *  Wheel scrolls, Alt+wheel zooms, F goes back to the fit; another block starts fitted again. */
const NE_VRANGE_MIN = 12, NE_VRANGE_MAX = 128;
let neVView = null, neVViewBlock = null;
function neVerticalView() {
  const b = (typeof findOpenBlock === 'function') ? findOpenBlock() : null;
  if (neVView && b && b.id !== neVViewBlock) neVView = null;
  return neVView;
}
function neSetVerticalView(center, range) {
  const r = Math.max(NE_VRANGE_MIN, Math.min(NE_VRANGE_MAX, Math.round(range)));
  const half = r / 2;
  const c = (r >= 127) ? 64 : Math.max(half, Math.min(127 - half, Math.round(center)));
  const b = (typeof findOpenBlock === 'function') ? findOpenBlock() : null;
  neVViewBlock = b ? b.id : null;
  neVView = { center: c, range: r };
  if (typeof renderSequence === 'function') { try { renderSequence(); } catch (e) { console.error(e); } }
}
/** One wheel notch over roll or keys. frac = cursor height 0 (top) .. 1, it stays on the same pitch while zooming. */
function neWheelVertical(dir, zoom, frac) {
  const g = neCurrentGeometry();
  if (!g) return;
  if (!zoom) { neSetVerticalView(g.viewCenter + dir * Math.max(1, Math.round(g.viewRange / 12)), g.viewRange); return; }
  const range = Math.max(NE_VRANGE_MIN, Math.min(NE_VRANGE_MAX, Math.round(g.viewRange * (dir > 0 ? 1 / 1.15 : 1.15))));
  const atCursor = g.viewCenter + g.halfRange - frac * g.viewRange;
  neSetVerticalView(atCursor - range / 2 + frac * range, range);
}
function neInitVerticalView() {
  const box = document.querySelector ? document.querySelector('.seq-canvas-container') : null;
  if (!box || !box.addEventListener || box._neVAttached) return;
  box._neVAttached = true;
  box.addEventListener('wheel', (e) => {
    if (e.ctrlKey || e.shiftKey || !e.deltaY) return;      // Ctrl = horizontal zoom, Shift = horizontal scroll
    const canvas = document.getElementById('mainSeqCanvas');
    const r = canvas.getBoundingClientRect();
    if (e.clientY < r.top || e.clientY > r.bottom) return;   // ruler and velocity lane are not part of the roll
    e.preventDefault();
    neWheelVertical(e.deltaY < 0 ? 1 : -1, e.altKey, (e.clientY - r.top) / r.height);
  }, { passive: false });
}

/** Vertical bar right of the roll: the thumb is the visible pitch window within MIDI 0..127. Dragging the thumb scrolls,
 *  dragging an end zooms, double click fits. */
function neSyncVBar() {
  const thumb = document.getElementById('neVThumb');
  const g = thumb && thumb.style ? neCurrentGeometry() : null;
  if (!g) return;
  const range = Math.min(127, g.viewRange);
  const top = Math.max(0, Math.min(127 - range, 127 - (g.viewCenter + g.viewRange / 2)));
  thumb.style.top = (top / 127 * 100) + '%';
  thumb.style.height = (range / 127 * 100) + '%';
}
function neInitVBar() {
  const bar = document.getElementById('neVBar'), thumb = document.getElementById('neVThumb');
  if (!bar || !thumb || !bar.addEventListener || bar._neAttached) return;
  bar._neAttached = true;
  let drag = null;
  bar.addEventListener('pointerdown', (e) => {
    const g = neCurrentGeometry();
    if (!g || e.button !== 0) return;
    e.preventDefault();
    const b = bar.getBoundingClientRect(), t = thumb.getBoundingClientRect();
    let center = g.viewCenter;
    const edge = Math.min(16 * ((typeof uiScale === 'function') ? uiScale() : 1), t.height / 3);
    let part = 'move';
    if (e.clientY < t.top || e.clientY > t.bottom) center = 127 * (1 - (e.clientY - b.top) / b.height);   // click beside the thumb: jump
    else if (e.clientY - t.top <= edge) part = 'top';
    else if (t.bottom - e.clientY <= edge) part = 'bottom';
    drag = { part, y: e.clientY, h: b.height, center, range: g.viewRange };
    if (center !== g.viewCenter) neSetVerticalView(center, g.viewRange);
    try { bar.setPointerCapture(e.pointerId); } catch (_) {}
  });
  bar.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const d = (drag.y - e.clientY) / drag.h * 127;   // semitones, up = higher
    if (drag.part === 'move') { neSetVerticalView(drag.center + d, drag.range); return; }
    // one end moves, the other one stays
    const top = drag.part === 'top';
    const fixed = top ? drag.center - drag.range / 2 : drag.center + drag.range / 2;
    const range = Math.max(NE_VRANGE_MIN, Math.min(NE_VRANGE_MAX, drag.range + (top ? d : -d)));
    neSetVerticalView(fixed + (top ? range : -range) / 2, range);
  });
  const end = () => { drag = null; };
  bar.addEventListener('pointerup', end);
  bar.addEventListener('pointercancel', end);
  bar.addEventListener('dblclick', () => { neVView = null; renderSequence(); });
}

/** Horizontal zoom of the piano roll (0.25..16). Canvas, ruler and velocity lane widen together inside #seqMainCol,
 *  which scrolls sideways; the geometry follows the canvas rectangle. */
let neZoom = 1;
function neSetZoom(z) {
  const v = Math.max(0.25, Math.min(16, +z || 1));
  neZoom = v;
  const inner = document.getElementById('seqZoomInner');
  if (inner && inner.style) inner.style.setProperty('--ne-zoom', String(v));
  const slider = document.getElementById('neZoom');
  if (slider && +slider.value !== Math.round(v * 100)) slider.value = String(Math.round(v * 100));
  const lab = document.getElementById('neZoomVal');
  if (lab) lab.textContent = Math.round(v * 100) + '%';
  const col = document.getElementById('seqMainCol');
  if (col && v <= 1) col.scrollLeft = 0;
  if (typeof renderSequence === 'function') { try { renderSequence(); } catch (e) { console.error(e); } }
  neRenderRuler();
  return v;
}

function neInitZoom() {
  neInitVerticalView();
  neInitVBar();
  const slider = document.getElementById('neZoom');
  if (!slider || slider._neZoomAttached) return;
  slider._neZoomAttached = true;
  slider.addEventListener('input', () => neSetZoom(+slider.value / 100));
  const fit = document.getElementById('neZoomFitBtn');
  if (fit) fit.addEventListener('click', () => { neVView = null; neSetZoom(1); });   // fit both directions
  // Ctrl+wheel zooms at the cursor, middle drag pans, F fits.
  const col = document.getElementById('seqMainCol');
  if (col && !col._neViewAttached) {
    col._neViewAttached = true;
    col.addEventListener('wheel', (e) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      const rect = col.getBoundingClientRect();
      const s = (typeof uiScale === 'function') ? uiScale() : 1;
      const px = (e.clientX - rect.left) / s;                  // cursor inside the visible column (canvas px)
      const contentX = (col.scrollLeft + px) / neZoom;          // content position in 100% units
      neSetZoom(neZoom * (e.deltaY < 0 ? 1.15 : 1 / 1.15));
      col.scrollLeft = Math.max(0, contentX * neZoom - px);
    }, { passive: false });
    let pan = null;
    col.addEventListener('pointerdown', (e) => {
      if (e.button !== 1) return;
      e.preventDefault();
      pan = { x: e.clientX, left: col.scrollLeft };
      try { col.setPointerCapture(e.pointerId); } catch (_) {}
    });
    col.addEventListener('pointermove', (e) => {
      if (!pan) return;
      const s = (typeof uiScale === 'function') ? uiScale() : 1;
      col.scrollLeft = pan.left - (e.clientX - pan.x) / s;
    });
    const endPan = () => { pan = null; };
    col.addEventListener('pointerup', endPan);
    col.addEventListener('pointercancel', endPan);
  }
  document.addEventListener('keydown', (e) => {
    if ((e.key !== 'f' && e.key !== 'F') || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target, tag = t && t.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    if (typeof currentSection !== 'undefined' && currentSection !== 'sequencer') return;
    neVView = null;
    neSetZoom(1);
  });
}
