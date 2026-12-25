// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
// Curve editor of the two LFOs (Engine tab). A drawn curve lives in the hidden input synL<n>Curve as JSON
// [[x, y, m], ...] (m = progress at the middle of the segment); empty = the built-in shape.
(function () {
  const $ = (id) => document.getElementById(id);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const P = (x, y, m) => [x, y, m === undefined ? 0.5 : m];
  const MAX_POINTS = 64, PAD = 9;
  // Start points per shape (0 sine, 1 triangle, 2 saw, 3 square), matching LfoShape() in BSSGrooverVoice.h.
  const SHAPE_POINTS = [
    () => [P(0, 0, 0.707), P(0.25, 1, 0.293), P(0.5, 0, 0.707), P(0.75, -1, 0.293), P(1, 0)],
    () => [P(0, 1), P(0.5, -1), P(1, 1)],
    () => [P(0, -1), P(1, 1)],
    () => [P(0, 1), P(0.5, 1), P(0.5, -1), P(1, -1)],
    null,   // sample & hold has no start curve
    () => [P(0, 1), P(1, -1)]
  ];
  const SH_PREVIEW = [0.3, -0.6, 0.8, 0.1, -0.9, 0.55, -0.2, -0.45];
  const SYNC_BEATS = [0, 16, 8, 4, 2, 1, 0.5, 0.25];

  const history = { 1: { undo: [], redo: [], seen: '' }, 2: { undo: [], redo: [], seen: '' }, 3: { undo: [], redo: [], seen: '' }, 4: { undo: [], redo: [], seen: '' } };
  let hover = null, drag = null, work = null;
  // Draw mode: the curve editor is a mode of the shape buttons instead of a second system. Outside it the canvas
  // shows the active shape as a preview and ignores pointer edits; the Draw button toggles it per LFO.
  const drawOn = { 1: false, 2: false, 3: false, 4: false };
  window.lfoDrawMode = (n) => !!drawOn[+n];
  window.lfoSetDrawMode = (n, v) => { drawOn[+n] = !!v; hover = null; draw(); };

  const card = () => $('engLfoCard');
  const lfo = () => { const c = card(); return +((c && c.dataset && c.dataset.lfo) || 1); };
  const shape = (n) => +$('synL' + n + 'Shape').value;
  const isSH = () => shape(lfo()) === 4 || shape(lfo()) === 6;   // both random shapes ignore drawn curves
  const stored = (n) => ($('synL' + n + 'Curve') || {}).value || '';
  function parse(text) {
    try { const a = JSON.parse(text); return Array.isArray(a) && a.length >= 2 ? a : null; } catch (_) { return null; }
  }
  const points = (n) => work || parse(stored(n)) || (SHAPE_POINTS[shape(n)] || SHAPE_POINTS[0])();
  const segT = (m, t) => (t <= 0 ? 0 : t >= 1 ? 1 : Math.pow(t, Math.log(m) / Math.log(0.5)));
  function valueAt(pts, x) {
    let i = 0;
    while (i < pts.length - 2 && x >= pts[i + 1][0]) i++;
    const a = pts[i], b = pts[i + 1], w = b[0] - a[0];
    return a[1] + (b[1] - a[1]) * segT(a[2], w > 0 ? clamp((x - a[0]) / w, 0, 1) : 1);
  }
  const grid = () => ({ x: +$('lfoGridX').value || 8, y: +$('lfoGridY').value || 4, snap: $('lfoSnap').checked });

  // ---- store, undo ----
  function write(n, text) {
    const el = $('synL' + n + 'Curve');
    history[n].seen = text;
    el.value = text;
    el.dispatchEvent(new Event('change', { bubbles: true }));   // engine push and project cache
    draw();
  }
  // A shape that switches hard (saw, square, sample & hold, drawn steps) clicks on Amp or PWM without smoothing: Smooth
  // goes up to this value when such a shape is chosen or drawn. It stays adjustable.
  const SMOOTH_HARD = 8;
  const hasJump = (text) => {
    if (!text) return false;
    const pts = parse(text) || [];
    return pts.some((p, i) => i > 0 && p[0] - pts[i - 1][0] < 0.02 && Math.abs(p[1] - pts[i - 1][1]) > 0.25);
  };
  function smoothHardShape(n) {
    const el = $('synL' + n + 'Smooth');
    if (!el || +el.value >= SMOOTH_HARD) return;
    el.value = String(SMOOTH_HARD);
    el.dispatchEvent(new Event('input'));
    el.dispatchEvent(new Event('change'));
    if (window.knobRefresh && window.knobRefresh['synL' + n + 'Smooth']) window.knobRefresh['synL' + n + 'Smooth']();
  }
  function commit(n, text) {
    if (text === stored(n)) return;
    if (hasJump(text) && !hasJump(stored(n))) smoothHardShape(n);
    const h = history[n];
    h.undo.push(stored(n)); if (h.undo.length > 100) h.undo.shift();
    h.redo.length = 0;
    write(n, text);
  }
  window.lfoLoadCurve = (n, text) => commit(+n, text);   // ready-made curves (engine-presets.js); undo works as after drawing
  const encode = (pts) => JSON.stringify(pts.map((p) => p.map((v) => Math.round(v * 10000) / 10000)));
  function step(from, to) {
    const n = lfo(), h = history[n];
    if (!h[from].length) return;
    h[to].push(stored(n));
    write(n, h[from].pop());
  }

  // ---- drawing ----
  const px = (r, x) => PAD + x * (r.width - 2 * PAD);
  const py = (r, y) => r.height / 2 - y * (r.height / 2 - PAD);
  const mid = (a, b) => [(a[0] + b[0]) / 2, a[1] + (b[1] - a[1]) * a[2]];
  const bendable = (a, b) => b[0] - a[0] >= 0.02 && a[1] !== b[1];
  function line(g, x1, y1, x2, y2, alpha) {
    g.strokeStyle = 'rgba(200,205,215,' + alpha + ')'; g.lineWidth = 1; g.beginPath();
    g.moveTo(Math.round(x1) + 0.5, Math.round(y1) + 0.5); g.lineTo(Math.round(x2) + 0.5, Math.round(y2) + 0.5); g.stroke();
  }
  function ring(g, x, y, rad, col, hot) {
    g.beginPath(); g.arc(x, y, hot ? rad + 2 : rad, 0, 7); g.fillStyle = hot ? '#fff' : '#101114'; g.fill();
    g.strokeStyle = col; g.lineWidth = 1.6; g.stroke();
  }
  function cycleSeconds(n) {
    const div = +$('synL' + n + 'Sync').value;
    const ext = (+($('synL' + n + 'BeatsExt') || {}).value || 0) / 3;   // B2: raw value = beats x 3; > 0 wins over the Sync list
    const beats = ext > 0 ? ext : SYNC_BEATS[div];
    if (beats) { const bpm = +(($('bpm') || {}).value) || 120; return beats * 60 / bpm; }
    return 100 / (+$({ 1: 'synLfoRate', 2: 'synL2Rate', 3: 'synL3Rate', 4: 'synL4Rate' }[n]).value || 1);
  }
  function markShape() {
    [1, 2, 3, 4].forEach((n) => {
      const sel = $('synL' + n + 'Shape'), edited = !!stored(n);
      Array.prototype.forEach.call(sel.options || [], (o, i) => {
        if (o.dataset.name === undefined) o.dataset.name = o.textContent;
        const text = o.dataset.name + (edited && i === sel.selectedIndex && +o.value !== 4 ? ' *' : '');
        if (o.textContent !== text) o.textContent = text;
      });
    });
  }
  // The other LFOs as pale dashed references (one cycle each, in the colour of their tab) while they are switched on.
  const REF_RGB = { 1: '217,83,79', 2: '229,115,168', 3: '232,131,58', 4: '123,104,238' };
  function drawOther(g, r, m) {
    const onEl = $('synL' + m + 'On');
    if (!onEl || !onEl.checked) return;
    g.beginPath();
    if (shape(m) === 4 || shape(m) === 6) SH_PREVIEW.forEach((v, i) => { g.lineTo(px(r, i / 8), py(r, v)); g.lineTo(px(r, (i + 1) / 8), py(r, v)); });
    else {
      const drawn = parse(stored(m)), pts = drawn || SHAPE_POINTS[shape(m)]();
      for (let k = 0; k <= 400; k++) {
        const x = k / 400;
        g.lineTo(px(r, x), py(r, !drawn && shape(m) === 0 ? Math.sin(2 * Math.PI * x) : valueAt(pts, x)));
      }
    }
    g.strokeStyle = 'rgba(' + (REF_RGB[m] || REF_RGB[1]) + ',.55)';
    g.lineWidth = 1.3; g.setLineDash([4, 4]); g.stroke(); g.setLineDash([]);
  }
  function draw() {
    const cv = $('engLfo');
    if (!cv || !cv.getContext || !$('synL1Curve')) return;
    // A preset or a loaded project replaced the curve: its undo history does not belong to it.
    [1, 2, 3, 4].forEach((n) => { const h = history[n]; if (h.seen !== stored(n)) { h.undo.length = h.redo.length = 0; h.seen = stored(n); } });
    markShape();
    const r = cv.getBoundingClientRect();
    if (!r.width) return;
    const d = window.devicePixelRatio || 1;
    cv.width = r.width * d; cv.height = r.height * d;
    const g = cv.getContext('2d'); g.scale(d, d);
    const n = lfo(), gr = grid(), acc = getComputedStyle(card()).getPropertyValue('--acc').trim() || '#D9534F';
    for (let i = 0; i <= gr.x; i++) line(g, px(r, i / gr.x), PAD, px(r, i / gr.x), r.height - PAD, 0.13);
    for (let i = 0; i <= gr.y; i++) { const y = py(r, i / gr.y * 2 - 1); line(g, PAD, y, r.width - PAD, y, i * 2 === gr.y ? 0.38 : 0.13); }
    [1, 2, 3, 4].forEach((m) => { if (m !== n) drawOther(g, r, m); });
    if (isSH()) {
      g.strokeStyle = acc; g.globalAlpha = 0.5; g.lineWidth = 2; g.beginPath();
      SH_PREVIEW.forEach((v, i) => { g.lineTo(px(r, i / 8), py(r, v)); g.lineTo(px(r, (i + 1) / 8), py(r, v)); });
      g.stroke(); g.globalAlpha = 1; g.fillStyle = '#D4D8DE'; g.font = '11px sans-serif';
      g.fillText('Sample & Hold \u2014 not editable', PAD + 4, PAD + 12);
      return;
    }
    const pts = points(n), pureSine = !work && !stored(n) && shape(n) === 0;
    const path = () => {
      g.beginPath();
      if (pureSine) { for (let k = 0; k <= 200; k++) g.lineTo(px(r, k / 200), py(r, Math.sin(2 * Math.PI * k / 200))); return; }
      g.moveTo(px(r, pts[0][0]), py(r, pts[0][1]));
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1];
        for (let k = 1; k <= 40; k++) g.lineTo(px(r, a[0] + (b[0] - a[0]) * k / 40), py(r, a[1] + (b[1] - a[1]) * segT(a[2], k / 40)));
      }
    };
    path(); g.strokeStyle = acc; g.lineWidth = 2; g.stroke();
    // Filled area = how far the curve moves the cutoff: its height follows the Cutoff knob (square root, so small depths stay visible).
    const cut = $(n === 1 ? 'synLfoDepth' : 'synL2Cut'), depth = Math.sqrt(clamp(+cut.value / (+cut.max || 1), 0, 1));
    if (depth > 0) {
      g.beginPath(); g.moveTo(px(r, 0), py(r, 0));
      for (let k = 0; k <= 400; k++) { const x = k / 400; g.lineTo(px(r, x), py(r, depth * (pureSine ? Math.sin(2 * Math.PI * x) : valueAt(pts, x)))); }
      g.lineTo(px(r, 1), py(r, 0)); g.closePath();
      g.globalAlpha = 0.3; g.fillStyle = acc; g.fill(); g.globalAlpha = 0.8; g.strokeStyle = acc; g.lineWidth = 1; g.stroke(); g.globalAlpha = 1;
    }
    const sm = +$('synL' + n + 'Smooth').value / 100;
    if (sm > 0) {   // same one-pole as the engine, shown for the second cycle
      const k = 1 - Math.exp(-(cycleSeconds(n) / 400) / (0.5 * sm * sm));
      const at = (x) => (pureSine ? Math.sin(2 * Math.PI * x) : valueAt(pts, x));
      let v = at(0);
      g.beginPath();
      for (let i = 0; i < 800; i++) { v += k * (at((i % 400) / 400) - v); if (i >= 400) g.lineTo(px(r, (i - 400) / 399), py(r, v)); }
      g.strokeStyle = '#E8EAED'; g.lineWidth = 1.2; g.setLineDash([4, 3]); g.stroke(); g.setLineDash([]);
    }
    const phase = +$('synL' + n + 'Phase').value / 360;
    if (phase > 0) line(g, px(r, phase), PAD, px(r, phase), r.height - PAD, 0.85);
    if (drawOn[n]) {   // edit handles only while the curve is in its draw mode
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1]; if (!bendable(a, b)) continue;
        const c = mid(a, b); ring(g, px(r, c[0]), py(r, c[1]), 3, '#ABB3BF', hover && hover.type === 'bend' && hover.i === i);
      }
      pts.forEach((p, i) => ring(g, px(r, p[0]), py(r, p[1]), 4.5, acc, hover && hover.type === 'point' && hover.i === i));
    }
  }

  // ---- editing ----
  function hit(r, mx, my) {
    const pts = points(lfo());
    let best = null, dist = 10;
    pts.forEach((p, i) => { const d = Math.hypot(px(r, p[0]) - mx, py(r, p[1]) - my); if (d <= dist) { dist = d; best = { type: 'point', i }; } });
    if (best) return best;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1]; if (!bendable(a, b)) continue;
      const c = mid(a, b);
      if (Math.hypot(px(r, c[0]) - mx, py(r, c[1]) - my) <= 8) return { type: 'bend', i };
    }
    return null;
  }
  // Pointer position in canvas pixels; offsetX/Y stay correct under the UI zoom (Options > UI scale).
  function pos(e, cv) {
    const b = cv.getBoundingClientRect(), r = { width: cv.clientWidth || b.width, height: cv.clientHeight || b.height };
    const mx = (e.clientX - b.left) * r.width / (b.width || 1), my = (e.clientY - b.top) * r.height / (b.height || 1);
    return { r, mx, my, x: clamp((mx - PAD) / (r.width - 2 * PAD), 0, 1), y: clamp((r.height / 2 - my) / (r.height / 2 - PAD), -1, 1) };
  }
  const snapping = (e) => grid().snap !== !!(e.ctrlKey || e.metaKey);
  const sx = (v) => Math.round(v * grid().x) / grid().x;
  const sy = (v) => { const n = grid().y; return Math.round((v + 1) / 2 * n) / n * 2 - 1; };
  const copy = (pts) => pts.map((p) => p.slice());
  // Shift-draw: one flat step per grid column.
  function paintStep(p, e) {
    const cols = grid().x, col = Math.min(cols - 1, Math.floor(p.x * cols)), a = col / cols, b = (col + 1) / cols;
    const y = snapping(e) ? sy(p.y) : p.y, old = work;
    const next = old.filter((q) => q[0] < a - 1e-4);
    if (a > 0) next.push(P(a, valueAt(old, a - 1e-3)));
    next.push(P(a, y), P(b, y));
    if (b < 1) next.push(P(b, valueAt(old, b + 1e-3)));
    next.push(...old.filter((q) => q[0] > b + 1e-4));
    if (next.length <= MAX_POINTS) work = next;
  }

  function initEditing(cv) {
    let changed = false;
    const finish = () => {
      if (!drag) return;
      const text = changed ? encode(work) : null, n = drag.n;
      drag = null; work = null;
      if (text !== null) commit(n, text); else draw();
    };
    cv.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || isSH() || !drawOn[lfo()]) return;
      const p = pos(e, cv), target = e.shiftKey ? { type: 'paint' } : hit(p.r, p.mx, p.my);
      if (!target) return;
      e.preventDefault();
      work = copy(points(lfo()));
      drag = Object.assign({ n: lfo() }, target); changed = false;
      cv.setPointerCapture(e.pointerId);
      if (drag.type === 'paint') { paintStep(p, e); changed = true; draw(); }
    });
    cv.addEventListener('pointermove', (e) => {
      if (isSH()) return;
      const p = pos(e, cv);
      if (!drag && !drawOn[lfo()]) { hover = null; cv.style.cursor = 'default'; return; }
      if (!drag) {
        hover = hit(p.r, p.mx, p.my);
        cv.style.cursor = e.shiftKey ? 'crosshair' : hover ? (hover.type === 'bend' ? 'ns-resize' : 'grab') : 'default';
        draw(); return;
      }
      if (drag.type === 'paint') paintStep(p, e);
      else if (drag.type === 'point') {
        const i = drag.i, q = work[i];
        q[1] = snapping(e) ? sy(p.y) : p.y;
        if (i > 0 && i < work.length - 1) q[0] = clamp(snapping(e) ? sx(p.x) : p.x, work[i - 1][0], work[i + 1][0]);
        hover = drag;
      } else {
        const a = work[drag.i], b = work[drag.i + 1];
        a[2] = clamp((p.y - a[1]) / (b[1] - a[1]), 0.04, 0.96); hover = drag;
      }
      changed = true; draw();
    });
    cv.addEventListener('pointerup', finish);
    cv.addEventListener('pointercancel', finish);
    cv.addEventListener('pointerleave', () => { if (!drag) { hover = null; draw(); } });
    const remove = (i) => {
      const pts = copy(points(lfo()));
      if (i <= 0 || i >= pts.length - 1) return;
      pts.splice(i, 1); hover = null; commit(lfo(), encode(pts));
    };
    cv.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      if (isSH() || !drawOn[lfo()]) return;
      const p = pos(e, cv), h = hit(p.r, p.mx, p.my);
      if (h && h.type === 'point') remove(h.i);
    });
    cv.addEventListener('dblclick', (e) => {
      if (isSH() || e.shiftKey || !drawOn[lfo()]) return;
      const p = pos(e, cv), h = hit(p.r, p.mx, p.my), pts = copy(points(lfo()));
      if (h && h.type === 'point') { remove(h.i); return; }
      if (h) pts[h.i][2] = 0.5;
      else {
        if (pts.length >= MAX_POINTS) return;
        let i = pts.findIndex((q) => q[0] > (snapping(e) ? sx(p.x) : p.x));
        if (i < 0) i = pts.length - 1;
        pts.splice(Math.max(1, i), 0, P(snapping(e) ? sx(p.x) : p.x, snapping(e) ? sy(p.y) : p.y));
      }
      commit(lfo(), encode(pts));
    });
  }

  window.lfoEditorDraw = draw;
  window.lfoEditorInit = function () {
    const cv = $('engLfo');
    if (!cv || !cv.addEventListener || !$('synL1Curve')) return;
    initEditing(cv);
    // Choosing a shape loads its start curve (undo brings the drawn one back).
    [1, 2, 3, 4].forEach((n) => $('synL' + n + 'Shape').addEventListener('change', () => {
      if (['2', '3', '4'].includes($('synL' + n + 'Shape').value)) smoothHardShape(n);
      commit(n, '');
    }));
    ['lfoGridX', 'lfoGridY', 'lfoSnap'].forEach((id) => $(id).addEventListener('change', draw));
    // Ctrl+Z / Ctrl+Y / Ctrl+Shift+Z while the Engine tab is open: curve of the shown LFO.
    document.addEventListener('keydown', (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const k = (e.key || '').toLowerCase();
      if ((k !== 'z' && k !== 'y') || typeof currentSection === 'undefined' || currentSection !== 'synth') return;
      if (e.target && e.target.tagName === 'INPUT' && e.target.type === 'text') return;
      e.preventDefault();
      if (k === 'y' || e.shiftKey) step('redo', 'undo'); else step('undo', 'redo');
    });
  };
})();
