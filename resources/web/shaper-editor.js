// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
// Shaper tab of the Filters card: the transfer curve of the shaper (input left to right, output bottom to top). Sine and
// Gelee are formulas and only shown; the own curve is drawn with points, stored in the hidden input synShapeDraw as JSON
// [[x, y, m], ...] like an LFO curve (x 0..1 = input -1..1, m = progress at the middle of the segment); empty = straight line.
(function () {
  const $ = (id) => document.getElementById(id);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const P = (x, y, m) => [x, y, m === undefined ? 0.5 : m];
  const MAX_POINTS = 64, PAD = 9, OWN = 2;
  const LINE = () => [P(0, -1), P(1, 1)];
  // a smooth curve from few points: each segment bent so that its middle lies on the function
  const fit = (f, xs) => xs.map((x, i) => {
    const y = f(2 * x - 1);
    if (i === xs.length - 1) return P(x, y);
    const next = f(2 * xs[i + 1] - 1), middle = f(x + xs[i + 1] - 1);
    return P(x, y, next === y ? 0.5 : clamp((middle - y) / (next - y), 0.04, 0.96));
  });
  const TEMPLATES = [
    ['Linear', LINE],
    ['Soft', () => fit((u) => Math.tanh(3 * u) / Math.tanh(3), [0, 0.3, 0.5, 0.7, 1])],
    ['Tube', () => fit((u) => (u >= 0 ? (1 - Math.exp(-3 * u)) / (1 - Math.exp(-3)) : -0.8 * (1 - Math.exp(1.2 * u)) / (1 - Math.exp(-1.2))), [0, 0.25, 0.5, 0.65, 1])],
    ['Fold', () => [P(0, 1), P(1 / 3, -1), P(2 / 3, 1), P(1, -1)]],
    ['Clip', () => [P(0, -1), P(0.35, -1), P(0.65, 1), P(1, 1)]],
    ['Rectify', () => [P(0, 1), P(0.5, -1), P(1, 1)]],
    ['Steps', () => { const a = []; for (let k = 0; k < 8; k++) { const y = -1 + 2 * k / 7; a.push(P(k / 8, y), P((k + 1) / 8, y)); } return a; }]
  ];
  const history = { undo: [], redo: [], seen: '' };
  let hover = null, drag = null, work = null;

  const stored = () => ($('synShapeDraw') || {}).value || '';
  const mode = () => +($('synShapeCurve') || {}).value || 0;
  function parse(text) { try { const a = JSON.parse(text); return Array.isArray(a) && a.length >= 2 ? a : null; } catch (_) { return null; } }
  const points = () => work || parse(stored()) || LINE();
  const segT = (m, t) => (t <= 0 ? 0 : t >= 1 ? 1 : Math.pow(t, Math.log(m) / Math.log(0.5)));
  function valueAt(pts, x) {
    let i = 0;
    while (i < pts.length - 2 && x >= pts[i + 1][0]) i++;
    const a = pts[i], b = pts[i + 1], w = b[0] - a[0];
    return a[1] + (b[1] - a[1]) * segT(a[2], w > 0 ? clamp((x - a[0]) / w, 0, 1) : 1);
  }
  const encode = (pts) => JSON.stringify(pts.map((p) => p.map((v) => Math.round(v * 10000) / 10000)));

  // ---- store, undo ----
  function setControl(id, value) {
    const el = $(id);
    if (!el || +el.value === value) return;
    el.value = String(value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    if (window.knobRefresh && window.knobRefresh[id]) window.knobRefresh[id]();
  }
  function write(text) {
    const el = $('synShapeDraw');
    history.seen = text;
    el.value = text;
    el.dispatchEvent(new Event('change', { bubbles: true }));   // engine push and project cache
    draw();
  }
  function commit(text) {
    if (text === stored()) return;
    history.undo.push(stored()); if (history.undo.length > 100) history.undo.shift();
    history.redo.length = 0;
    write(text);
  }
  function step(from, to) {
    if (!history[from].length) return;
    history[to].push(stored());
    write(history[from].pop());
  }
  // A template switches to the own curve; a shaper at 0 is off, so it goes to unity (50 %).
  function loadTemplate(name) {
    const t = TEMPLATES.find((e) => e[0] === name);
    if (!t) return;
    commit(encode(t[1]()));
    setControl('synShapeCurve', OWN);
    if (+$('synShape').value === 0) setControl('synShape', 50);
    draw();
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
  // The two formula curves as the engine computes them (SineShape, MeasuredShape in BSSGrooverVoice.h), for input -1..1.
  function formula(u) {
    const amt = +$('synShape').value / 100, a = 25 * amt * amt;
    if (a <= 0) return u;
    if (mode() === 1) { const off = 66.4 * Math.PI / 180; return -0.5138 * (Math.sin(5.236 * u * a / 5.5225 + off) - Math.sin(off)); }
    const phi = 2 * Math.PI * +$('synShapePhase').value / 360, g = a < 2 ? 1 / a : 0.5;
    return g * (Math.sin(a * u + phi) - Math.sin(phi));
  }
  function draw() {
    const cv = $('engShaper');
    if (!cv || !cv.getContext || !$('synShapeDraw')) return;
    if (history.seen !== stored()) { history.undo.length = history.redo.length = 0; history.seen = stored(); }   // a preset replaced the curve
    const r = cv.getBoundingClientRect();
    if (!r.width) return;
    const d = window.devicePixelRatio || 1;
    cv.width = r.width * d; cv.height = r.height * d;
    const g = cv.getContext('2d'); g.scale(d, d);
    const acc = getComputedStyle($('engFiltCard')).getPropertyValue('--acc').trim() || '#72B01D';
    const own = mode() === OWN, amt = +$('synShape').value / 100;
    if (own && amt > 0) {   // the part of the curve a full-scale signal reaches: gain and working point
      const drive = Math.pow(2, 6 * amt - 3), o = 0.5 * Math.sin(2 * Math.PI * +$('synShapePhase').value / 360);
      const x0 = px(r, (clamp(o - drive, -1, 1) + 1) / 2), x1 = px(r, (clamp(o + drive, -1, 1) + 1) / 2);
      g.fillStyle = 'rgba(200,205,215,.08)'; g.fillRect(x0, PAD, x1 - x0, r.height - 2 * PAD);
    }
    for (let i = 0; i <= 8; i++) line(g, px(r, i / 8), PAD, px(r, i / 8), r.height - PAD, i === 4 ? 0.38 : 0.13);
    for (let i = 0; i <= 4; i++) { const y = py(r, i / 2 - 1); line(g, PAD, y, r.width - PAD, y, i === 2 ? 0.38 : 0.13); }
    const pts = points();
    g.beginPath();
    if (!own) for (let k = 0; k <= 400; k++) g.lineTo(px(r, k / 400), py(r, formula(k / 200 - 1)));
    else {
      g.moveTo(px(r, pts[0][0]), py(r, pts[0][1]));
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1];
        for (let k = 1; k <= 40; k++) g.lineTo(px(r, a[0] + (b[0] - a[0]) * k / 40), py(r, a[1] + (b[1] - a[1]) * segT(a[2], k / 40)));
      }
    }
    g.strokeStyle = acc; g.lineWidth = 2; g.stroke();
    if (!own) return;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1]; if (!bendable(a, b)) continue;
      const c = mid(a, b); ring(g, px(r, c[0]), py(r, c[1]), 3, '#ABB3BF', hover && hover.type === 'bend' && hover.i === i);
    }
    pts.forEach((p, i) => ring(g, px(r, p[0]), py(r, p[1]), 4, acc, hover && hover.type === 'point' && hover.i === i));
  }

  // ---- editing (own curve only) ----
  function hit(r, mx, my) {
    const pts = points();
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
  function pos(e, cv) {   // canvas pixels, correct under the UI zoom
    const b = cv.getBoundingClientRect(), r = { width: cv.clientWidth || b.width, height: cv.clientHeight || b.height };
    const mx = (e.clientX - b.left) * r.width / (b.width || 1), my = (e.clientY - b.top) * r.height / (b.height || 1);
    return { r, mx, my, x: clamp((mx - PAD) / (r.width - 2 * PAD), 0, 1), y: clamp((r.height / 2 - my) / (r.height / 2 - PAD), -1, 1) };
  }
  const snap = (e, v, n) => (e.ctrlKey || e.metaKey ? Math.round(v * n) / n : v);
  const copy = (pts) => pts.map((p) => p.slice());

  function initEditing(cv) {
    let changed = false;
    const finish = () => {
      if (!drag) return;
      const text = changed ? encode(work) : null;
      drag = null; work = null;
      if (text !== null) commit(text); else draw();
    };
    cv.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || mode() !== OWN) return;
      const p = pos(e, cv), target = hit(p.r, p.mx, p.my);
      if (!target) return;
      e.preventDefault();
      work = copy(points()); drag = target; changed = false;
      cv.setPointerCapture(e.pointerId);
    });
    cv.addEventListener('pointermove', (e) => {
      if (mode() !== OWN) { cv.style.cursor = 'default'; return; }
      const p = pos(e, cv);
      if (!drag) { hover = hit(p.r, p.mx, p.my); cv.style.cursor = hover ? (hover.type === 'bend' ? 'ns-resize' : 'grab') : 'default'; draw(); return; }
      if (drag.type === 'point') {
        const i = drag.i, q = work[i];
        q[1] = snap(e, p.y, 4);
        if (i > 0 && i < work.length - 1) q[0] = clamp(snap(e, p.x, 8), work[i - 1][0], work[i + 1][0]);
      } else {
        const a = work[drag.i], b = work[drag.i + 1];
        a[2] = clamp((p.y - a[1]) / (b[1] - a[1]), 0.04, 0.96);
      }
      hover = drag; changed = true; draw();
    });
    cv.addEventListener('pointerup', finish);
    cv.addEventListener('pointercancel', finish);
    cv.addEventListener('pointerleave', () => { if (!drag) { hover = null; draw(); } });
    const remove = (i) => {
      const pts = copy(points());
      if (i <= 0 || i >= pts.length - 1) return;
      pts.splice(i, 1); hover = null; commit(encode(pts));
    };
    cv.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      if (mode() !== OWN) return;
      const p = pos(e, cv), h = hit(p.r, p.mx, p.my);
      if (h && h.type === 'point') remove(h.i);
    });
    cv.addEventListener('dblclick', (e) => {
      if (mode() !== OWN) return;
      const p = pos(e, cv), h = hit(p.r, p.mx, p.my), pts = copy(points());
      if (h && h.type === 'point') { remove(h.i); return; }
      if (h) pts[h.i][2] = 0.5;
      else {
        if (pts.length >= MAX_POINTS) return;
        let i = pts.findIndex((q) => q[0] > p.x);
        if (i < 0) i = pts.length - 1;
        pts.splice(Math.max(1, i), 0, P(snap(e, p.x, 8), snap(e, p.y, 4)));
      }
      commit(encode(pts));
    });
  }

  window.shaperEditorDraw = draw;
  window.shaperEditorInit = function () {
    const cv = $('engShaper'), tpl = $('shapeTemplate');
    if (!cv || !cv.addEventListener || !tpl) return;
    initEditing(cv);
    tpl.innerHTML = '<option value="">Template\u2026</option>' + TEMPLATES.map((t) => '<option value="' + t[0] + '">' + t[0] + '</option>').join('');
    tpl.addEventListener('change', () => { const name = tpl.value; tpl.value = ''; loadTemplate(name); });
    $('shapeUndo').addEventListener('click', () => step('undo', 'redo'));
    $('shapeRedo').addEventListener('click', () => step('redo', 'undo'));
    ['synShapeCurve', 'synShape', 'synShapePhase'].forEach((id) => ['input', 'change'].forEach((ev) => $(id).addEventListener(ev, draw)));
  };
  window.shaperTemplates = TEMPLATES;
})();
