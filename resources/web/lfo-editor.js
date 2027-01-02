// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
// Curve editor of the LFOs (Engine tab). A drawn curve lives in the hidden input synL<n>Curve as JSON
// [[x, y, m], ...]; empty = the built-in shape. Drawing and editing of the points: curve-editor.js.
(function () {
  const $ = (id) => document.getElementById(id);
  const CE = () => window.curveEditor;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const P = (x, y, m) => [x, y, m === undefined ? 0.5 : m];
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

  let editor = null;   // the point editing of curve-editor.js on this card's canvas
  // Draw mode: the curve editor is a mode of the shape buttons instead of a second system. Outside it the canvas
  // shows the active shape as a preview and ignores pointer edits; the Draw button toggles it per LFO.
  const drawOn = { 1: false, 2: false, 3: false, 4: false };
  window.lfoDrawMode = (n) => !!drawOn[+n];
  window.lfoSetDrawMode = (n, v) => { drawOn[+n] = !!v; if (editor) editor.reset(); draw(); };

  const card = () => $('engLfoCard');
  const lfo = () => { const c = card(); return +((c && c.dataset && c.dataset.lfo) || 1); };
  const shape = (n) => +$('synL' + n + 'Shape').value;
  const isSH = () => shape(lfo()) === 4 || shape(lfo()) === 6;   // both random shapes ignore drawn curves
  const stored = (n) => ($('synL' + n + 'Curve') || {}).value || '';
  const points = (n) => CE().parse(stored(n)) || (SHAPE_POINTS[shape(n)] || SHAPE_POINTS[0])();
  const shown = (n) => (editor && editor.dragging() ? editor.points() : points(n));
  const grid = () => ({ x: +$('lfoGridX').value || 8, y: +$('lfoGridY').value || 4, snap: $('lfoSnap').checked });

  // ---- store ----
  function write(n, text) {
    const el = $('synL' + n + 'Curve');
    el.value = text;
    el.dispatchEvent(new Event('change', { bubbles: true }));   // engine push and project cache
    draw();
  }
  // A shape that switches hard (saw, square, sample & hold, drawn steps) clicks on Amp or PWM without smoothing: Smooth
  // goes up to this value when such a shape is chosen or drawn. It stays adjustable.
  const SMOOTH_HARD = 8;
  const hasJump = (text) => {
    if (!text) return false;
    const pts = CE().parse(text) || [];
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
    write(n, text);
  }
  window.lfoLoadCurve = (n, text) => commit(+n, text);   // ready-made curves (engine-presets.js)
  // ---- drawing ----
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
    const { px, py, parse, valueAt } = CE();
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
    markShape();
    const { px, py, valueAt, line, PAD } = CE();
    const s = CE().surface(cv);
    if (!s) return;
    const g = s.g, r = s.r;
    const n = lfo(), gr = grid(), acc = getComputedStyle(card()).getPropertyValue('--acc').trim() || '#D9534F';
    CE().grid(g, r, gr.x, gr.y);
    [1, 2, 3, 4].forEach((m) => { if (m !== n) drawOther(g, r, m); });
    if (isSH()) {
      g.strokeStyle = acc; g.globalAlpha = 0.5; g.lineWidth = 2; g.beginPath();
      SH_PREVIEW.forEach((v, i) => { g.lineTo(px(r, i / 8), py(r, v)); g.lineTo(px(r, (i + 1) / 8), py(r, v)); });
      g.stroke(); g.globalAlpha = 1; g.fillStyle = '#D4D8DE'; g.font = '11px sans-serif';
      g.fillText('Sample & Hold \u2014 not editable', PAD + 4, PAD + 12);
      return;
    }
    const pts = shown(n), pureSine = !(editor && editor.dragging()) && !stored(n) && shape(n) === 0;
    if (pureSine) { g.beginPath(); for (let k = 0; k <= 200; k++) g.lineTo(px(r, k / 200), py(r, Math.sin(2 * Math.PI * k / 200))); }
    else CE().path(g, r, pts);
    g.strokeStyle = acc; g.lineWidth = 2; g.stroke();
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
    if (drawOn[n]) CE().handles(g, r, pts, acc, editor && editor.hover());   // edit handles only while the curve is in its draw mode
  }

  window.lfoEditorDraw = draw;
  window.lfoEditorInit = function () {
    const cv = $('engLfo');
    if (!cv || !cv.addEventListener || !$('synL1Curve')) return;
    editor = CE().attach(cv, {
      editable: () => !isSH() && !!drawOn[lfo()], points: () => points(lfo()), key: lfo, commit, grid, draw
    });
    // Choosing a shape loads its start curve.
    [1, 2, 3, 4].forEach((n) => $('synL' + n + 'Shape').addEventListener('change', () => {
      if (['2', '3', '4'].includes($('synL' + n + 'Shape').value)) smoothHardShape(n);
      commit(n, '');
    }));
    ['lfoGridX', 'lfoGridY', 'lfoSnap'].forEach((id) => $(id).addEventListener('change', draw));
  };
})();
