// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
// The curve editor on a canvas, used by the LFO card (lfo-editor.js) and the response curves (response-curve.js).
// A curve is [[x, y, m], ...]: x 0..1 ascending, y -1..1, m = progress at the middle of the segment (0.5 = straight).
(function () {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const P = (x, y, m) => [x, y, m === undefined ? 0.5 : m];
  const MAX_POINTS = 64, PAD = 9;

  function parse(text) {
    try { const a = JSON.parse(text); return Array.isArray(a) && a.length >= 2 ? a : null; } catch (_) { return null; }
  }
  const encode = (pts) => JSON.stringify(pts.map((p) => p.map((v) => Math.round(v * 10000) / 10000)));
  const segT = (m, t) => (t <= 0 ? 0 : t >= 1 ? 1 : Math.pow(t, Math.log(m) / Math.log(0.5)));
  function valueAt(pts, x) {
    let i = 0;
    while (i < pts.length - 2 && x >= pts[i + 1][0]) i++;
    const a = pts[i], b = pts[i + 1], w = b[0] - a[0];
    return a[1] + (b[1] - a[1]) * segT(a[2], w > 0 ? clamp((x - a[0]) / w, 0, 1) : 1);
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
  /** Sizes the canvas to its box at the screen's resolution; null while it is hidden. */
  function surface(cv) {
    const r = cv.getBoundingClientRect();
    const w = cv.clientWidth || r.width, h = cv.clientHeight || r.height;
    if (!w) return null;
    const d = (window.devicePixelRatio || 1) * (r.width && cv.clientWidth ? r.width / cv.clientWidth : 1);
    cv.width = w * d; cv.height = h * d;
    const g = cv.getContext('2d'); g.scale(d, d);
    return { g, r: { width: w, height: h } };
  }
  function grid(g, r, gx, gy) {
    for (let i = 0; i <= gx; i++) line(g, px(r, i / gx), PAD, px(r, i / gx), r.height - PAD, 0.13);
    for (let i = 0; i <= gy; i++) { const y = py(r, i / gy * 2 - 1); line(g, PAD, y, r.width - PAD, y, i * 2 === gy ? 0.38 : 0.13); }
  }
  function path(g, r, pts) {
    g.beginPath();
    g.moveTo(px(r, pts[0][0]), py(r, pts[0][1]));
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      for (let k = 1; k <= 40; k++) g.lineTo(px(r, a[0] + (b[0] - a[0]) * k / 40), py(r, a[1] + (b[1] - a[1]) * segT(a[2], k / 40)));
    }
  }
  function handles(g, r, pts, col, hover) {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1]; if (!bendable(a, b)) continue;
      const c = mid(a, b); ring(g, px(r, c[0]), py(r, c[1]), 3, '#ABB3BF', hover && hover.type === 'bend' && hover.i === i);
    }
    pts.forEach((p, i) => ring(g, px(r, p[0]), py(r, p[1]), 4.5, col, hover && hover.type === 'point' && hover.i === i));
  }

  // ---- editing ----
  // host: editable(), points() (the stored curve), key() (what is being edited, kept over a drag), commit(key, text),
  // grid() = { x, y, snap }, draw(). Returns { points() (the dragged curve while one is open), dragging(), hover() }.
  function attach(cv, host) {
    let hover = null, drag = null, work = null, changed = false;
    const points = () => work || host.points();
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
    // Pointer position in canvas pixels; the ratio of the shown to the laid out size takes out the UI scale.
    function pos(e) {
      const b = cv.getBoundingClientRect(), r = { width: cv.clientWidth || b.width, height: cv.clientHeight || b.height };
      const mx = (e.clientX - b.left) * r.width / (b.width || 1), my = (e.clientY - b.top) * r.height / (b.height || 1);
      return { r, mx, my, x: clamp((mx - PAD) / (r.width - 2 * PAD), 0, 1), y: clamp((r.height / 2 - my) / (r.height / 2 - PAD), -1, 1) };
    }
    const snapping = (e) => host.grid().snap !== !!(e.ctrlKey || e.metaKey);
    const sx = (v) => Math.round(v * host.grid().x) / host.grid().x;
    const sy = (v) => { const n = host.grid().y; return Math.round((v + 1) / 2 * n) / n * 2 - 1; };
    const copy = (pts) => pts.map((p) => p.slice());
    // Shift-draw: one flat step per grid column.
    function paintStep(p, e) {
      const cols = host.grid().x, col = Math.min(cols - 1, Math.floor(p.x * cols)), a = col / cols, b = (col + 1) / cols;
      const y = snapping(e) ? sy(p.y) : p.y, old = work;
      const next = old.filter((q) => q[0] < a - 1e-4);
      if (a > 0) next.push(P(a, valueAt(old, a - 1e-3)));
      next.push(P(a, y), P(b, y));
      if (b < 1) next.push(P(b, valueAt(old, b + 1e-3)));
      next.push(...old.filter((q) => q[0] > b + 1e-4));
      if (next.length <= MAX_POINTS) work = next;
    }
    const finish = () => {
      if (!drag) return;
      const text = changed ? encode(work) : null, key = drag.key;
      drag = null; work = null;
      if (text !== null) host.commit(key, text); else host.draw();
    };
    cv.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || !host.editable()) return;
      const p = pos(e), target = e.shiftKey ? { type: 'paint' } : hit(p.r, p.mx, p.my);
      if (!target) return;
      e.preventDefault();
      work = copy(host.points());
      drag = Object.assign({ key: host.key() }, target); changed = false;
      cv.setPointerCapture(e.pointerId);
      if (drag.type === 'paint') { paintStep(p, e); changed = true; host.draw(); }
    });
    cv.addEventListener('pointermove', (e) => {
      const p = pos(e);
      if (!drag && !host.editable()) { hover = null; cv.style.cursor = 'default'; return; }
      if (!drag) {
        hover = hit(p.r, p.mx, p.my);
        cv.style.cursor = e.shiftKey ? 'crosshair' : hover ? (hover.type === 'bend' ? 'ns-resize' : 'grab') : 'default';
        host.draw(); return;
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
      changed = true; host.draw();
    });
    cv.addEventListener('pointerup', finish);
    cv.addEventListener('pointercancel', finish);
    cv.addEventListener('pointerleave', () => { if (!drag) { hover = null; host.draw(); } });
    const remove = (i) => {
      const pts = copy(host.points());
      if (i <= 0 || i >= pts.length - 1) return;
      pts.splice(i, 1); hover = null; host.commit(host.key(), encode(pts));
    };
    cv.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      if (!host.editable()) return;
      const p = pos(e), h = hit(p.r, p.mx, p.my);
      if (h && h.type === 'point') remove(h.i);
    });
    cv.addEventListener('dblclick', (e) => {
      if (e.shiftKey || !host.editable()) return;
      const p = pos(e), h = hit(p.r, p.mx, p.my), pts = copy(host.points());
      if (h && h.type === 'point') { remove(h.i); return; }
      if (h) pts[h.i][2] = 0.5;
      else {
        if (pts.length >= MAX_POINTS) return;
        let i = pts.findIndex((q) => q[0] > (snapping(e) ? sx(p.x) : p.x));
        if (i < 0) i = pts.length - 1;
        pts.splice(Math.max(1, i), 0, P(snapping(e) ? sx(p.x) : p.x, snapping(e) ? sy(p.y) : p.y));
      }
      host.commit(host.key(), encode(pts));
    });
    return { points, dragging: () => !!drag, hover: () => hover, reset: () => { hover = null; drag = null; work = null; } };
  }

  window.curveEditor = { P, MAX_POINTS, PAD, clamp, parse, encode, segT, valueAt, px, py, line, surface, grid, path, handles, attach };
})();
