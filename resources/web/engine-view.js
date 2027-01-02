// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
// Engine tab graphs: VCF (ladder modes combined with filter 2), filter 2, the envelopes and the LFO cards.
// The graphs show the values of the controls and can be dragged.
(function () {
  'use strict';
  if (typeof document === 'undefined') return;

  const $ = (id) => document.getElementById(id);
  const num = (id) => { const e = $(id); return e ? (+e.value || 0) : 0; };
  const on = (id) => { const e = $(id); return e ? !!e.checked : false; };
  const CANVASES = ['engVcf', 'engAp', 'engShaper', 'engEnv', 'engLfo', 'engEq', 'limScope'];
  let scheduled = false;

  // ---- canvas helpers (geometry in canvas pixels of the scaled UI: uiRect / uiX / uiY) ----
  const rectOf = (el) => (typeof uiRect === 'function') ? uiRect(el) : el.getBoundingClientRect();
  const posIn = (c, e) => { const r = rectOf(c); return { x: ((typeof uiX === 'function') ? uiX(e) : e.clientX) - r.left, y: ((typeof uiY === 'function') ? uiY(e) : e.clientY) - r.top, w: r.width, h: r.height }; };
  function setup(id) {
    const c = $(id);
    if (!c || !c.getContext) return null;
    const r = rectOf(c);
    const w = Math.round(r.width), h = Math.round(r.height);
    if (!(w > 4) || !(h > 4)) return null;                 // hidden tab
    const dpr = Math.min(2, window.devicePixelRatio || 1) * ((typeof uiScale === 'function') ? uiScale() : 1);
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
    const g = c.getContext('2d');
    g.setTransform(c.width / w, 0, 0, c.height / h, 0, 0);
    g.clearRect(0, 0, w, h);
    const acc = (getComputedStyle(c).getPropertyValue('--acc') || '').trim() || '#3498DB';
    return { g, w, h, acc };
  }
  function rgb(hex) { return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(','); }
  function fillGrad(g, h, col, top) {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, 'rgba(' + rgb(col) + ',' + top + ')');
    gr.addColorStop(1, 'rgba(' + rgb(col) + ',.04)');
    return gr;
  }
  function dot(g, x, y, acc, r) { g.fillStyle = '#141417'; g.strokeStyle = acc; g.lineWidth = 2.5; g.beginPath(); g.arc(x, y, r || 6, 0, 7); g.fill(); g.stroke(); }
  function dashed(g, x0, y0, x1, y1, col) { g.setLineDash([2, 4]); g.strokeStyle = col || 'rgba(230,230,230,.5)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); g.setLineDash([]); }

  function setSlider(id, v) {
    const e = $(id); if (!e) return;
    const lo = +e.min, hi = +e.max, st = +e.step || 1;
    v = Math.min(hi, Math.max(lo, Math.round(v / st) * st));
    if (+e.value !== v) { e.value = v; e.dispatchEvent(new Event('input')); }
  }
  function commit(ids) { ids.forEach((id) => { const e = $(id); if (e) e.dispatchEvent(new Event('change')); }); }
  // pointer drag on a graph: down(pos) returns false to ignore the press
  function dragGraph(id, down, move, up) {
    const c = $(id); if (!c) return;
    const box = c.parentElement;
    if (!box || !box.style || !box.addEventListener) return;   // not a real DOM (test harness)
    box.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      if (down(posIn(c, e)) === false) return;
      e.preventDefault();
      try { box.setPointerCapture(e.pointerId); } catch (_) {}
      const mv = (ev) => { move(posIn(c, ev)); schedule(); };
      const end = () => { box.removeEventListener('pointermove', mv); box.removeEventListener('pointerup', end); box.removeEventListener('pointercancel', end); if (up) up(); schedule(); };
      box.addEventListener('pointermove', mv); box.addEventListener('pointerup', end); box.addEventListener('pointercancel', end);
      mv(e);
    });
  }

  // ---- filters: complex responses of the analog prototypes, s = j f / fc ----
  // Ladder taps as in MoogLadder::Tap, all over D = (1+s)^4 + 4k: LP24 1, LP12 (1+s)^2, BP 2s(s+2), HP s^4.
  // Wide mode (filterMode 4) as in MoogLadder.h: every stage gets its own pre-warp coefficient, so the poles
  // k = gain * res^pow instead of k = res * 4. The parallel bright path has a share of 0, so it does not appear here.
  // Idealized analog model like the other modes (no pre-warp table, no oversampling).
  const WIDE_SCALE = [1.2107, 1.2705, 1.5652, 13.9647];
  const WIDE_FLOOR_HZ = 323;
  const WIDE_RES_GAIN = 4.73, WIDE_RES_POW = 0.75;
  function ladderC(f, fc, k, mode) {
    if (mode === 4) {   // wide reads the normal ladder output: H = 1 / D over the staggered poles
      const x = f / Math.max(fc, WIDE_FLOOR_HZ);
      let re = 1, im = 0;
      for (let i = 0; i < 4; i++) { const sx = x / WIDE_SCALE[i]; const r2 = re - im * sx; const i2 = re * sx + im; re = r2; im = i2; }
      re += WIDE_RES_GAIN * Math.pow(Math.max(k, 0), WIDE_RES_POW);
      const d = re * re + im * im;
      return [re / d, -im / d];
    }
    const x = f / fc;
    let re = 1, im = 0;
    for (let i = 0; i < 4; i++) { const r2 = re - im * x; const i2 = re * x + im; re = r2; im = i2; }
    re += 4 * k;
    const d = re * re + im * im, inv = [re / d, -im / d];
    const n = mode === 1 ? [1 - x * x, 2 * x] : mode === 2 ? [-2 * x * x, 4 * x] : mode === 3 ? [x * x * x * x, 0] : [1, 0];
    return [n[0] * inv[0] - n[1] * inv[1], n[0] * inv[1] + n[1] * inv[0]];
  }
  // 12 dB state-variable filter (Filter 2): H(s) over s^2 + K s + 1, K = 2 - 1.92 * reso (as in Svf.h)
  function svfC(f, fc, reso, mode) {
    const x = f / fc, K = 2 - 1.92 * Math.max(0, Math.min(1, reso));
    const dr = 1 - x * x, di = K * x, d = dr * dr + di * di;
    let nr, ni;
    if (mode === 1) { nr = 1; ni = 0; }               // lowpass
    else if (mode === 2) { nr = 0; ni = K * x; }      // bandpass (peak gain 1)
    else if (mode === 3) { nr = -x * x; ni = 0; }     // highpass
    else { nr = 1 - x * x; ni = 0; }                  // notch
    return [(nr * dr + ni * di) / d, (ni * dr - nr * di) / d];
  }
  // The morph curve of Filter 2: the lowpass and highpass responses blended with the weights 1-m / m and the
  // level compensation g = 1/max(1-m, m), as in Svf::ProcessMorph; m is clamped to 0..1 like in the DSP.
  function svfMorphC(f, fc, reso, m) {
    const w = Math.max(0, Math.min(1, m));
    const gm = 1 / Math.max(1 - w, w);
    const lp = svfC(f, fc, reso, 1), hp = svfC(f, fc, reso, 3);
    return [gm * ((1 - w) * lp[0] + w * hp[0]), gm * ((1 - w) * lp[1] + w * hp[1])];
  }
  const cmul = (p, q) => [p[0] * q[0] - p[1] * q[1], p[0] * q[1] + p[1] * q[0]];
  const cdb = (p) => 20 * Math.log10(Math.max(1e-6, Math.hypot(p[0], p[1])));
  const F_MIN = 20, F_MAX = 20000;
  const fToX = (f) => Math.log(f / F_MIN) / Math.log(F_MAX / F_MIN);
  const xToF = (x) => F_MIN * Math.pow(F_MAX / F_MIN, Math.max(0, Math.min(1, x)));
  const dbToY = (db, h) => h * 0.9 - (Math.max(-36, Math.min(24, db)) + 36) / 60 * (h * 0.78);

  function curve(g, w, h, dbAt) { g.beginPath(); for (let x = 0; x <= w; x++) { const y = dbToY(dbAt(xToF(x / w)), h); if (x) g.lineTo(x, y); else g.moveTo(x, y); } }

  // The 12 dB filters of the original: the state variable filter of the engine.
  function origC(f, fc, res, type) {
    const knob = 127 * Math.max(0, Math.min(1, res)), t = Math.tan(Math.PI * Math.min(0.49 * 44100, fc) / 44100), x = Math.tan(Math.PI * Math.min(f, 22000) / 44100) / t;
    const d = 1.1 * (1 - knob / 128), g = Math.pow(10, -10.3 * Math.pow(knob / 127, 1.3) / 20), dr = 1 - x * x, di = d * x, m = dr * dr + di * di;
    const n = type === 9 ? [1, 0] : (type === 10 ? [-x * x, 0] : [0, x]);
    return [g * (n[0] * dr + n[1] * di) / m, g * (n[1] * dr - n[0] * di) / m];
  }
  /** The original's 24 dB low pass (mode 12): four one poles, the feedback one sample late. */
  function origC4(f, fc, res, poles) {
    const T = [[101, 4], [301, 3.89], [929, 3.63], [1667, 3.36], [3025, 3.01], [5699, 2.47], [10739, 1.85], [17390, 1.33], [20127, 1.14]];
    const hz = Math.max(20, Math.min(20000, fc)), c = Math.max(T[0][0], hz);
    let i = 1; while (i < T.length - 1 && c > T[i][0]) i++;
    const t = Math.log(c / T[i - 1][0]) / Math.log(T[i][0] / T[i - 1][0]), k = res * (T[i - 1][1] + t * (T[i][1] - T[i - 1][1]));
    const w = 2 * Math.PI * Math.min(f, 22000) / 44100, x = Math.tan(w / 2) / Math.tan(Math.PI * hz / 44100);
    const re = 1 - 6 * x * x + x * x * x * x + k * Math.cos(w), im = 4 * x - 4 * x * x * x - k * Math.sin(w), m = Math.max(1e-4, re * re + im * im);
    // a lower slope takes the output behind fewer stages: H(4 poles) * (1 + jx)^(4 - n), mixed between neighbours
    const h = [re / m, -im / m];
    const tap = (n) => { let v = h; for (let k = n; k < 4; k++) v = [v[0] - v[1] * x, v[1] + v[0] * x]; return v; };
    const p = Math.max(1, Math.min(4, poles)), n = Math.min(3, Math.floor(p)), a = tap(n), b = tap(n + 1);
    return [a[0] + (p - n) * (b[0] - a[0]), a[1] + (p - n) * (b[1] - a[1])];
  }
  function drawVcf() {
    const s = setup('engVcf'); if (!s) return;
    const { g, w, h, acc } = s;
    const fc = Math.max(30, num('synCutoff')), k = num('synReso') / 100, vcfOff = num('synFiltMode') === 8, mode = num('synFiltMode') === 7 || num('synFiltMode') >= 9 ? 0 : num('synFiltMode') % 5;
    const m2 = num('synF2Mode'), f2 = Math.max(30, num('synF2Hz')), r2 = num('synF2Reso') / 100, par = on('synF2Par');
    const fm = num('synFiltMode');
    const vcfC = (f) => (vcfOff ? [1, 0] : (fm === 12 ? origC4(f, fc, k, num('synFiltSlope') / 6) : (fm >= 9 ? origC(f, fc, k, fm) : ladderC(f, fc, k, mode))));
    const alone = (f) => cdb(vcfC(f));
    const dbAt = (f) => {
      if (!m2) return alone(f);
      const L = vcfC(f), F = svfC(f, f2, r2, m2);
      return par ? cdb([0.5 * (L[0] + F[0]), 0.5 * (L[1] + F[1])]) : cdb(cmul(L, F));
    };
    if (m2) { curve(g, w, h, alone); g.strokeStyle = 'rgba(160,160,170,.45)'; g.lineWidth = 1.4; g.setLineDash([4, 4]); g.stroke(); g.setLineDash([]); }   // ladder alone
    curve(g, w, h, dbAt); g.strokeStyle = acc; g.lineWidth = 2.4; g.stroke();
    g.lineTo(w, h); g.lineTo(0, h); g.closePath(); g.fillStyle = fillGrad(g, h, acc, 0.5); g.fill();
    const fcDot = mode === 4 ? Math.max(fc, WIDE_FLOOR_HZ) : fc;   // wide never closes below its floor
    const cx = fToX(fcDot) * w, cy = dbToY(alone(fcDot), h);
    if (!vcfOff) { dashed(g, cx, cy, cx, h); dot(g, cx, cy, acc); }
    if (m2) {   // Filter 2 as a dashed reference over the VCF graph, like the LFO references:
      // its own curve with its morph law applied, plus its cutoff dot; the legend names the three curves.
      const morphOn = on('synF2MorphOn'), mm = Math.max(0, Math.min(1, num('synF2Morph') / 100));
      const dbAt2 = (f) => cdb(morphOn ? svfMorphC(f, f2, r2, mm) : svfC(f, f2, r2, m2));
      curve(g, w, h, dbAt2); g.strokeStyle = '#F0A030'; g.lineWidth = 1.4; g.setLineDash([5, 4]); g.stroke(); g.setLineDash([]);
      const x2 = fToX(f2) * w, y2 = dbToY(dbAt2(f2), h);
      dot(g, x2, y2, '#F0A030', 4);
      g.font = '9px Inter, "Segoe UI", sans-serif'; g.textAlign = 'left';
      const leg = [[acc, [], 'out'], ['rgba(160,160,170,.8)', [4, 4], 'VCF'], ['#F0A030', [5, 4], 'F2']];
      const x0 = w - 6 - leg.length * 34;
      leg.forEach((e, i) => {
        const lx = x0 + i * 34;
        g.strokeStyle = e[0]; g.lineWidth = 1.6; g.setLineDash(e[1]);
        g.beginPath(); g.moveTo(lx, 9); g.lineTo(lx + 14, 9); g.stroke(); g.setLineDash([]);
        g.fillStyle = 'rgba(210,214,220,.85)'; g.fillText(e[2], lx + 18, 12);
      });
    }
  }

  // Allpass stage as the engine computes it (four first-order sections, feedback over one sample, then the mix):
  // complex response at f. The sample rate is taken as 44.1 kHz.
  function apDbAt(f, hz, fb, mix) {
    const sr = 44100, t = Math.tan(Math.PI * Math.min(0.45 * sr, Math.max(2, hz)) / sr), c = (t - 1) / (t + 1), w = 2 * Math.PI * f / sr;
    const z = [Math.cos(w), -Math.sin(w)];   // one sample of delay
    const mul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
    const div = (a, b) => { const d = b[0] * b[0] + b[1] * b[1]; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; };
    const one = div([c + z[0], z[1]], [1 + c * z[0], c * z[1]]), four = mul(mul(one, one), mul(one, one));
    const loop = mul(z, four), v = div(four, [1 - fb * loop[0], -fb * loop[1]]);
    return cdb([1 - mix + mix * v[0], mix * v[1]]);
  }
  function drawAp() {
    const s = setup('engAp'); if (!s) return;
    const { g, w, h, acc } = s;
    const hz = num('synApHz'), fb = Math.max(-0.9, Math.min(0.9, num('synApFb') / 100)), mix = num('synApMix') / 100;
    curve(g, w, h, (f) => apDbAt(f, hz, fb, mix)); g.strokeStyle = acc; g.lineWidth = 2.4; g.globalAlpha = mix > 0 ? 1 : 0.45; g.stroke();
    g.lineTo(w, h); g.lineTo(0, h); g.closePath(); g.fillStyle = fillGrad(g, h, acc, 0.5); g.fill(); g.globalAlpha = 1;
    const cx = fToX(Math.max(F_MIN, Math.min(F_MAX, hz))) * w, cy = dbToY(apDbAt(Math.max(F_MIN, hz), hz, fb, mix), h);
    dashed(g, cx, cy, cx, h); dot(g, cx, cy, acc);
    // With Track the frequency follows the note: the curve above is the one at middle C, two more show low and high notes.
    const track = num('synApTrack') / 100;
    if (track <= 0) return;
    const notes = [['#F0A030', [5, 4], 'C2', -2], [acc, [], 'C4', 0], ['#5AB4E8', [2, 3], 'C6', 2]];
    g.font = '9px sans-serif'; g.textAlign = 'left';
    notes.forEach((n, i) => {
      g.strokeStyle = n[0]; g.lineWidth = 1.6; g.setLineDash(n[1]);
      if (n[3]) {
        const at = hz * Math.pow(2, track * n[3]);
        g.globalAlpha = mix > 0 ? 1 : 0.45; curve(g, w, h, (f) => apDbAt(f, at, fb, mix)); g.stroke(); g.globalAlpha = 1;
      }
      const lx = 8 + i * 46;
      g.beginPath(); g.moveTo(lx, 9); g.lineTo(lx + 14, 9); g.stroke(); g.setLineDash([]);
      g.fillStyle = 'rgba(210,214,220,.85)'; g.fillText(n[2], lx + 18, 12);
    });
  }
  function initApDrag() {
    dragGraph('engAp', () => true, (p) => {
      setSlider('synApHz', xToF(p.x / p.w));
      setSlider('synApFb', Math.round(Math.max(-90, Math.min(90, (0.5 - p.y / p.h) * 220))));
    }, () => commit(['synApHz', 'synApFb']));
  }

  // One graph for both filters: the drag follows the active tab - on VCF it moves cutoff and reso of the ladder, on
  // Filter 2 its own cutoff and reso while that filter is on.
  function initFilterDrag() {
    const f2Active = () => { const c = $('engFiltCard'); return !!c && c.dataset.filt === 'f2' && num('synF2Mode') !== 0; };
    dragGraph('engVcf', () => true, (p) => {
      if (f2Active()) {
        setSlider('synF2Hz', xToF(p.x / p.w));
        setSlider('synF2Reso', Math.max(0, Math.min(1, 1.15 - p.y / p.h * 1.3)) * 100);
      } else if (num('synFiltMode') !== 8) {
        setSlider('synCutoff', xToF(p.x / p.w));
        setSlider('synReso', Math.max(0, Math.min(1.6, (1 - p.y / p.h) * 1.9)) * 100);
      }
    }, () => commit(f2Active() ? ['synF2Hz', 'synF2Reso'] : ['synCutoff', 'synReso']));
  }

  // ---- Filters card: tabs in signal-chain order and the Filter 2 pill. The dropdown has no "Off" entry: a hidden option
  // value 0 carries the off state, the pill in the card head switches it like the LFO switches, and while Filter 2 is off
  // its tab content is greyed out as a whole. ----
  let lastF2Mode = 1;
  function syncF2Pill() {
    const sel = $('synF2Mode'), pill = $('synF2Sw'), panel = $('evFiltF2');
    if (!sel || !pill) return;
    const m = num('synF2Mode');
    if (m !== 0) lastF2Mode = m;
    pill.checked = m !== 0;
    if (panel) panel.classList.toggle('ev-off', m === 0);
  }
  function initFiltTabs() {
    const tabs = $('engFiltTabs'), card = $('engFiltCard'); if (!tabs || !card || !tabs.addEventListener) return;
    tabs.addEventListener('click', (e) => {
      const b = e.target.closest && e.target.closest('button[data-filt]'); if (!b) return;
      card.dataset.filt = b.dataset.filt;
      [...tabs.children].forEach((x) => x.classList.toggle('on', x === b));
      const bodies = { shape: $('evFiltShape'), ap: $('evFiltAp'), vcf: $('evFiltVcf'), f2: $('evFiltF2') };
      const graph = $('engVcf'), own = { shape: $('evShapeDisp'), ap: $('evApDisp') };   // Shaper and Allpass have their own graph
      if (graph && graph.parentNode) graph.parentNode.hidden = b.dataset.filt in own;
      Object.keys(own).forEach((key) => { if (own[key]) own[key].hidden = key !== b.dataset.filt; });
      Object.keys(bodies).forEach((key) => { if (bodies[key]) bodies[key].hidden = key !== b.dataset.filt; });
      schedule();
    });
    const pill = $('synF2Sw'), sel = $('synF2Mode');
    if (pill && pill.addEventListener) pill.addEventListener('change', () => {
      if (!sel) return;
      sel.value = pill.checked ? String(lastF2Mode || 1) : '0';
      commit(['synF2Mode']);
    });
    if (sel && sel.addEventListener) sel.addEventListener('change', () => syncF2Pill());
    window.syncF2Pill = syncF2Pill;
  }

  // ---- Ring Modulator carrier: Fixed | Follow | Osc 1x2, stored in the two switches synRingFollow / synRingOsc. ----
  function syncRingMode() {
    const seg = $('ringModeSeg'); if (!seg || !seg.querySelectorAll) return;
    const mode = on('synRingOsc') ? 'osc' : (on('synRingFollow') ? 'follow' : 'fixed');
    seg.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.ring === mode));
  }
  // ---- Compressor mode: Single | Multi, stored in the hidden switch fxCompMulti. ----
  function syncCompMode() {
    const seg = $('compModeSeg'); if (!seg || !seg.querySelectorAll) return;
    const multi = on('fxCompMulti');
    seg.querySelectorAll('button').forEach((b) => b.classList.toggle('on', (b.dataset.multi === '1') === multi));
    const bands = $('compBands'); if (bands) bands.hidden = !multi;
    ['compGrVal1', 'compGrVal2'].forEach((id) => { const e = $(id); if (e && e.parentElement) e.parentElement.hidden = !multi; });
    const lbl = $('compGrLbl'); if (lbl) lbl.textContent = multi ? 'Low' : 'Reduction';
  }
  function initCompMode() {
    const seg = $('compModeSeg'); if (!seg || !seg.addEventListener) return;
    seg.addEventListener('click', (e) => {
      const b = e.target.closest && e.target.closest('button[data-multi]'); if (!b) return;
      const sw = $('fxCompMulti'); if (!sw) return;
      sw.checked = b.dataset.multi === '1';
      sw.dispatchEvent(new Event('input', { bubbles: true }));
      commit(['fxCompMulti']);
      schedule();
    });
  }
  // ---- Voice mode: MONO | POLY, stored in the hidden switch synMono. Legato works in mono only. ----
  function syncPlayMode() {
    const seg = $('playModeSeg'); if (!seg || !seg.querySelectorAll) return;
    const mono = on('synMono');
    seg.querySelectorAll('button').forEach((b) => b.classList.toggle('on', (b.dataset.mono === '1') === mono));
    const row = $('playLegatoRow'); if (row && row.style) row.style.visibility = mono ? '' : 'hidden';
  }
  function initPlayMode() {
    const seg = $('playModeSeg'); if (!seg || !seg.addEventListener) return;
    seg.addEventListener('click', (e) => {
      const b = e.target.closest && e.target.closest('button[data-mono]'); if (!b) return;
      const sw = $('synMono'); if (!sw) return;
      sw.checked = b.dataset.mono === '1';
      sw.dispatchEvent(new Event('input', { bubbles: true }));
      commit(['synMono']);
      schedule();
    });
  }
  // ---- Saturation position: Pre | Post the filter, stored in the hidden switch synSatPost. ----
  function syncSatMode() {
    const seg = $('satModeSeg'); if (!seg || !seg.querySelectorAll) return;
    const post = on('synSatPost');
    seg.querySelectorAll('button').forEach((b) => b.classList.toggle('on', (b.dataset.post === '1') === post));
  }
  function initSatMode() {
    const seg = $('satModeSeg'); if (!seg || !seg.addEventListener) return;
    seg.addEventListener('click', (e) => {
      const b = e.target.closest && e.target.closest('button[data-post]'); if (!b) return;
      const sw = $('synSatPost'); if (!sw) return;
      sw.checked = b.dataset.post === '1';
      commit(['synSatPost']);
      schedule();
    });
  }
  function initRingMode() {
    const seg = $('ringModeSeg'); if (!seg || !seg.addEventListener) return;
    seg.addEventListener('click', (e) => {
      const b = e.target.closest && e.target.closest('button[data-ring]'); if (!b) return;
      const osc = $('synRingOsc'), follow = $('synRingFollow'); if (!osc || !follow) return;
      osc.checked = b.dataset.ring === 'osc';
      if (!osc.checked) follow.checked = b.dataset.ring === 'follow';
      commit(['synRingOsc', 'synRingFollow']);
      schedule();
    });
  }

  // ---- Envelopes: one graph. The active one has drag nodes, the others run along dashed on the SAME time axis and with the same
  // note end. Filter and Env 3 release 0 = "hold": their curve stays on its sustain level after the note end. Env 3 is a free
  // ADSR that modulates through its two slots, so it only counts as a reference while one of them is above zero. ----
  const ENV_IDS = { amp: { A: 'synAAtt', D: 'synADec', S: 'synASus', R: 'synRel' }, filt: { A: 'synFAtt', D: 'synFDec', S: 'synFSus', R: 'synFRel' }, env3: { A: 'synE3Att', D: 'synE3Dec', S: 'synE3Sus', R: 'synE3Rel' } };
  // the level envelopes of the oscillators sit behind the Env 3 tab; L = delay, on = their switch
  [1, 2, 3].forEach((n) => { const p = 'synO' + n + 'Env'; ENV_IDS['osc' + n] = { L: p + 'Dly', A: p + 'Att', D: p + 'Dec', S: p + 'Sus', R: p + 'Rel', on: p + 'On' }; });
  const isOsc = (k) => k.indexOf('osc') === 0;
  const ENV_RGB = { amp: '155,89,182', filt: '38,166,154', env3: '66,165,245' };
  let envDrag = null;                    // { node, gate, T }: the time axis is frozen while a node is dragged
  const curEnv = () => { const c = $('engEnvCard'); return (c && c.dataset && c.dataset.env) || 'amp'; };
  function envVals(k) { const i = ENV_IDS[k], r = num(i.R); return { L: i.L ? num(i.L) : 0, A: num(i.A), D: num(i.D), S: num(i.S) / 100, R: r > 61000 ? 0 : r }; }   // above 61000 Env 3 runs on: drawn without a release
  /** Env 3 does something only while one of its two amounts is above zero (it has no switch of its own). */
  function env3Active() { return num('synE3AmtA') !== 0 || num('synE3AmtB') !== 0; }
  function envAxis() {
    if (envDrag) return envDrag;
    const a = envVals('amp'), f = envVals('filt');
    let ad = Math.max(a.A + a.D, f.A + f.D), r = Math.max(a.R, f.R);
    if (curEnv() === 'env3' || env3Active()) { const e = envVals('env3'); ad = Math.max(ad, e.A + e.D); r = Math.max(r, e.R); }
    [1, 2, 3].forEach((n) => { const k = 'osc' + n; if (curEnv() === k || on(ENV_IDS[k].on)) { const o = envVals(k); ad = Math.max(ad, o.L + o.A + o.D); r = Math.max(r, o.R); } });
    const gate = ad + (ad + r) * 0.3;
    return { gate, T: Math.max(1, (gate + r) * 1.12) };
  }
  const envRise = (x) => (Math.exp(3.30 * x) - 1) / (Math.exp(3.30) - 1);
  const envFall = (x) => (Math.exp(-3.30 * x) - Math.exp(-3.30)) / (1 - Math.exp(-3.30));
  const vcaGain = (v) => (Math.exp(3 * v) - 1) / (Math.exp(3) - 1);
  const vcaCv = (g) => Math.log(1 + g * (Math.exp(3) - 1)) / 3;
  function envShapeOf(k, ax, moog) {
    const v = envVals(k), hold = (k === 'filt' || k === 'env3') && v.R === 0 || (isOsc(k) && v.R === 0);
    if (isOsc(k)) {   // as the engine computes it: delay, straight attack, curved decay, straight release
      const top = v.L + v.A, end = hold ? [ax.T, v.S] : [ax.gate + v.R, 0];
      const decay = Array.from({ length: 24 }, (_, i) => i / 24).map((x) => [top + v.D * x, v.S + (1 - v.S) * (1 - x) * (1 - x)]);
      const pts = [[0, 0], [v.L, 0], [top, 1], ...decay, [top + v.D, v.S], [ax.gate, v.S], end];
      return { v, pts, nodes: [[top, 1], [top + v.D, v.S], hold ? [ax.gate, v.S] : end] };
    }
    const end = hold ? [ax.T, v.S] : [ax.gate + v.R, 0];
    const amp = k === 'amp', e = amp ? Math.pow(4, num('synACurve') / 100) : 1;
    const out = moog && amp ? vcaGain : (x) => x, sus = moog && amp ? vcaCv(v.S) : v.S;
    const up = moog ? envRise : (x) => x;
    const exp = on('synEnvExp'), expFall = (x) => (Math.exp(-6.907755 * x) - 0.001) / 0.999;
    const down = moog ? envFall : (exp ? expFall : (x) => Math.pow(1 - x, 1.25));
    const tail = moog ? envFall : (exp ? expFall : (x) => (amp ? Math.pow(1 - x, 1.25) : 1 - x));
    const steps = Array.from({ length: 24 }, (_, i) => i / 24);
    const rise = steps.map((x) => [v.A * x, out(up(Math.pow(x, e)))]);
    const span = moog ? v.D * (1 - sus) : v.D;
    // Env 3 only: "Linear" blends decay and release toward a straight line, like the engine
    const lin = k === 'env3' ? num('synE3Lin') / 100 : 0;
    const decay = steps.map((x) => [v.A + span * x, out(sus + (1 - sus) * ((1 - lin) * down(x) + lin * (1 - (moog ? x * (1 - sus) : x))))]);
    const fall = moog ? v.R * sus : v.R;
    const release = hold ? [] : steps.map((x) => [ax.gate + fall * x, out(sus * ((1 - lin) * tail(x) + lin * (1 - x)))]);
    const pts = [...rise, [v.A, 1], ...decay, [v.A + v.D, v.S], [ax.gate, v.S], ...release, end];
    const nodes = [[v.A, 1], [v.A + v.D, v.S], hold ? [ax.gate, v.S] : end];
    // "Invert" mirrors the whole curve of Env 3 (1 - v), the release included - the graph shows what comes out.
    if (k === 'env3' && on('synE3Inv')) {
      const mir = (p) => [p[0], 1 - p[1]];
      return { v, pts: pts.map(mir), nodes: nodes.map(mir) };
    }
    return { v, pts, nodes };
  }
  // Env Curve: the drawn curve is the mix of the two shapes, like the engine mixes the two levels.
  function envShape(k, ax) {
    const m = on('synEnvExp') ? 0 : Math.max(0, Math.min(1, num('synEnvCurve') / 100));
    if (isOsc(k) || m <= 0) return envShapeOf(k, ax, false);
    if (m >= 1) return envShapeOf(k, ax, true);
    const a = envShapeOf(k, ax, false), b = envShapeOf(k, ax, true);
    const at = (pts, t) => {
      for (let i = 1; i < pts.length; i++) {
        const [t0, v0] = pts[i - 1], [t1, v1] = pts[i];
        if (t >= t0 && t <= t1 && t1 > t0) return v0 + (v1 - v0) * (t - t0) / (t1 - t0);
      }
      return pts[pts.length - 1][1];
    };
    const T = Math.max(a.pts[a.pts.length - 1][0], b.pts[b.pts.length - 1][0]);
    const pts = Array.from({ length: 97 }, (_, i) => { const t = T * i / 96; return [t, (1 - m) * at(a.pts, t) + m * at(b.pts, t)]; });
    const nodes = a.nodes.map((p, i) => [(1 - m) * p[0] + m * b.nodes[i][0], (1 - m) * p[1] + m * b.nodes[i][1]]);
    return { v: a.v, pts, nodes };
  }
  const envX = (t, ax, w) => t / ax.T * (w - 16) + 8;
  const envY = (val, h) => h - 9 - val * (h - 18);
  function drawEnv() {
    const s = setup('engEnv'); if (!s) return;
    const { g, w, h, acc } = s;
    const k = curEnv(), ax = envAxis();
    const path = (pts) => { g.beginPath(); pts.forEach(([t, v], i) => { if (i) g.lineTo(envX(t, ax, w), envY(v, h)); else g.moveTo(envX(t, ax, w), envY(v, h)); }); };
    Object.keys(ENV_IDS).forEach((o) => {
      if (o === k || (o === 'env3' && !env3Active()) || (isOsc(o) && !on(ENV_IDS[o].on))) return;
      path(envShape(o, ax).pts); g.strokeStyle = 'rgba(' + ENV_RGB[o] + ',.55)'; g.lineWidth = 1.3; g.setLineDash([4, 4]); g.stroke(); g.setLineDash([]);
    });
    const act = envShape(k, ax), last = act.pts[act.pts.length - 1];
    path(act.pts); g.strokeStyle = acc; g.lineWidth = 2.2; g.stroke();
    g.lineTo(envX(last[0], ax, w), envY(0, h)); g.lineTo(envX(0, ax, w), envY(0, h)); g.closePath(); g.fillStyle = fillGrad(g, h, acc, 0.45); g.fill();
    act.nodes.forEach(([t, v]) => dot(g, envX(t, ax, w), envY(v, h), acc, 5.5));
  }
  function initEnvDrag() {
    dragGraph('engEnv', (p) => {
      const ax = envAxis(), nodes = envShape(curEnv(), ax).nodes;
      let node = -1, best = 22;                              // only a node that is actually hit moves
      nodes.forEach(([t, v], i) => { const d = Math.hypot(envX(t, ax, p.w) - p.x, envY(v, p.h) - p.y); if (d < best) { best = d; node = i; } });
      if (node < 0) return false;
      envDrag = { node, gate: ax.gate, T: ax.T };
      return true;
    }, (p) => {
      if (!envDrag) return;
      const k = curEnv(), ids = ENV_IDS[k], v = envVals(k);
      const t = Math.max(0, Math.min(1, (p.x - 8) / (p.w - 16))) * envDrag.T;
      const inv = k === 'env3' && on('synE3Inv');   // the graph shows the mirrored curve, so the drag reads it back mirrored
      if (envDrag.node === 0) setSlider(ids.A, t - v.L);
      else if (envDrag.node === 1) { setSlider(ids.D, t - v.L - v.A); const lvl = Math.max(0, Math.min(1, (p.h - 9 - p.y) / (p.h - 18))); setSlider(ids.S, (inv ? 1 - lvl : lvl) * 100); }
      else setSlider(ids.R, Math.max(0, t - envDrag.gate));
    }, () => { const ids = ENV_IDS[curEnv()]; envDrag = null; commit([ids.A, ids.D, ids.S, ids.R]); });
  }
  function initEnvTabs() {
    const tabs = $('engEnvTabs'), card = $('engEnvCard'); if (!tabs || !card || !tabs.addEventListener) return;
    let sub = 'env3';   // which page of the Env 3 tab was open last
    const show = (key) => {
      card.dataset.env = key;
      const bodies = { amp: $('engEnvAmp'), filt: $('engEnvFilt'), env3: $('engEnv3'), osc1: $('engEnvOsc1'), osc2: $('engEnvOsc2'), osc3: $('engEnvOsc3') };
      Object.keys(bodies).forEach((k) => { if (bodies[k]) bodies[k].hidden = k !== key; });
      const row = $('env3SubRow'); if (row) row.hidden = key === 'amp' || key === 'filt';
      const seg = $('env3Seg'); if (seg && seg.querySelectorAll) seg.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x.dataset.sub === key));
      schedule();
    };
    tabs.addEventListener('click', (e) => {
      const b = e.target.closest && e.target.closest('button[data-env]'); if (!b) return;
      [...tabs.children].forEach((x) => x.classList.toggle('on', x === b));
      show(b.dataset.env === 'env3' ? sub : b.dataset.env);
    });
    const seg = $('env3Seg');
    if (seg && seg.addEventListener) seg.addEventListener('click', (e) => {
      const b = e.target.closest && e.target.closest('button[data-sub]'); if (!b) return;
      sub = b.dataset.sub;
      show(sub);
    });
  }

  // ---- LFOs: tabs and card state; the curve editor itself is lfo-editor.js ----
  const LFO = {
    1: { on: 'synL1On', shape: 'synL1Shape', sync: 'synL1Sync', beats: 'synL1BeatsExt', rate: 'synLfoRate' },
    2: { on: 'synL2On', shape: 'synL2Shape', sync: 'synL2Sync', beats: 'synL2BeatsExt', rate: 'synL2Rate' },
    3: { on: 'synL3On', shape: 'synL3Shape', sync: 'synL3Sync', beats: 'synL3BeatsExt', rate: 'synL3Rate' },
    4: { on: 'synL4On', shape: 'synL4Shape', sync: 'synL4Sync', beats: 'synL4BeatsExt', rate: 'synL4Rate' }
  };
  const LFO_ICON = ['M1 7 Q9 -6 17 7 T33 7', 'M1 12 L9 2 L17 12 L25 2 L33 12', 'M1 12 L10 2 L10 12 L19 2 L19 12 L28 2 L28 12 L33 6', 'M1 2 H10 V12 H20 V2 H30 V12 H33', 'M1 9 H7 V4 H13 V11 H19 V6 H25 V10 H31 V3 H33', 'M1 2 L9 12 L9 2 L17 12 L17 2 L25 12 L25 2 L33 12', 'M1 9 C5 9 5 3 9 3 S14 11 19 11 S24 5 28 5 S31 8 33 8'];
  const curLfo = () => { const c = $('engLfoCard'); return +((c && c.dataset && c.dataset.lfo) || 1); };

  // ---- LFO rate unit: one control per LFO for Free/Sync and all divisions. The Sync/BeatsExt selects stay hidden
  // data stores; the unit shows the effective state — the extended division wins while it is on, like the engine —
  // and an edit writes the mechanism that carries it. Loading never goes through here: it only reads.
  const RATE_LIST_LABEL = { 1: '4 bars', 2: '2 bars', 3: '1 bar', 4: '1/2', 5: '1/4', 6: '1/8', 7: '1/16' };
  // The option texts of the division select carry both units ("2 bars / 8 beats"): the dropdown is the only place the
  // cycle length is shown, so it names the division and translates it into beats in one go.
  const RATE_LIST_LABEL2 = { 1: '4 bars / 16 beats', 2: '2 bars / 8 beats', 3: '1 bar / 4 beats', 4: '1/2 / 2 beats',
                             5: '1/4 / 1 beat', 6: '1/8 / 0.5 beats', 7: '1/16 / 0.25 beats' };
  const RATE_EXT_LABEL = { 20: '20/3 beats', 96: '32 beats', 192: '64 beats', 384: '128 beats' };
  const SYNC_BEATS_UI = [0, 16, 8, 4, 2, 1, 0.5, 0.25];   // cycle length of the Sync-list divisions, in beats
  /** Effective state of one LFO from the stores (read-only): free, or a list/extended division — the extended wins. */
  function lfoRateState(n) {
    const ext = num(LFO[n].beats), div = num(LFO[n].sync);
    if (ext > 0) return { mode: 'sync', kind: 'ext', raw: ext };
    if (div > 0 && SYNC_BEATS_UI[div]) return { mode: 'sync', kind: 'list', div: div };
    return { mode: 'free' };
  }
  /** Cycle length in beats of the effective state (0 = free). */
  function lfoRateBeats(n) { const s = lfoRateState(n); return s.mode === 'free' ? 0 : (s.kind === 'ext' ? s.raw / 3 : SYNC_BEATS_UI[s.div]); }
  /** Display label of the rate unit in Sync mode: the division with its cycle length in one text -
   *  list divisions as "2 bars / 8 beats", extended ones as they are named ("32 beats"), and for a host value outside
   *  both option lists the plain cycle length ("4 beats"). Free keeps the Hz formatting of the knob via _updateSynthVal. */
  function lfoRateText(n) {
    const s = lfoRateState(n);
    if (s.mode === 'free') return '';
    const b = Math.round(lfoRateBeats(n) * 100) / 100;
    const beats = b + (b === 1 ? ' beat' : ' beats');
    if (s.kind === 'ext') return RATE_EXT_LABEL[s.raw] || beats;
    return RATE_LIST_LABEL2[s.div] || beats;
  }
  /** An edit of the rate unit: 'free' resets both divisions, 'sync' enters Sync (1/4 when coming from Free), a division
   *  value writes the mechanism that carries it — a list division clears the extended one and vice versa, so exactly
   *  one mechanism is on afterwards. */
  function lfoRateApply(n, v) {
    const ids = LFO[n], syncEl = $(ids.sync), extEl = $(ids.beats);
    if (!syncEl || !extEl) return;
    let ws = null, we = null;
    if (v === 'free') { ws = 0; we = 0; }
    else if (v === 'sync') { if (lfoRateState(n).mode !== 'free') return; ws = 5; we = 0; }
    else if (RATE_LIST_LABEL[+v]) { ws = +v; we = 0; }
    else if (RATE_EXT_LABEL[+v] !== undefined) { ws = 0; we = +v; }
    else return;
    const set = (el, v2) => { if (+el.value === v2) return; el.value = String(v2); el.dispatchEvent(new Event('change')); };
    if (ws !== null) set(syncEl, ws);
    if (we !== null) set(extEl, we);
    lfoRateSync(n);
  }
  /** Display of one rate unit from the stores (read-only on them): mode buttons, division select, value line. */
  function lfoRateSync(n) {
    const slider = $(LFO[n].rate); if (!slider || !slider.closest) return;
    const ctrl = slider.closest('.ctrl'); if (!ctrl || !ctrl.querySelectorAll) return;
    const s = lfoRateState(n), sync = s.mode === 'sync';
    ctrl.classList.toggle('sync', sync);
    Array.prototype.forEach.call(ctrl.querySelectorAll('.lm-fsb'), (b) => { b.classList.toggle('on', (+b.dataset.fs === 1) === sync); });
    const divSel = ctrl.querySelector('.lm-div');
    if (divSel && divSel.value !== undefined) {
      const v = sync ? String(s.kind === 'ext' ? s.raw : s.div) : '';
      // The option list carries the seven list divisions and the four extended ones; a value outside both lists
      // (a host automation lane, a preset like BS Polymeter) gets one dynamic option, so the closed select never
      // shows blank - the dropdown is the only place the cycle length is shown now.
      let dyn = divSel.querySelector('option[data-dyn]');
      if (v !== '' && !divSel.querySelector('option[value="' + v + '"]')) {
        if (!dyn) { dyn = document.createElement('option'); dyn.setAttribute('data-dyn', '1'); divSel.appendChild(dyn); }
        dyn.value = v;
        const t = lfoRateText(n);
        if (dyn.textContent !== t) dyn.textContent = t;
      } else if (dyn) { dyn.remove(); }
      if (divSel.value !== v) divSel.value = v;
    }
    const valSpan = ctrl.querySelector('.val');
    if (valSpan) {
      // In Sync the dropdown names division and cycle length; in Free the value line stays the Hz formatting of the knob.
      if (sync) { if (valSpan.textContent !== '') valSpan.textContent = ''; }
      else if (typeof _updateSynthVal === 'function') _updateSynthVal(LFO[n].rate);
      if (valSpan.style) valSpan.style.pointerEvents = sync ? 'none' : '';
    }
  }

  // ---- LFO card Sample & Hold line: Quant of the shown LFO plus the global scale grid sit together as their own first
  // row, hidden while no shape runs sample & hold (LFO 3 and 4 carry no Quant switch). The pitch-range knob belongs to the
  // targets: it is re-parented into the active set's target row so the single instance sits beside Slot A and Slot B.
  function lmMoreSync(card, n) {
    const row = card.querySelector ? card.querySelector('.lm-shrow') : null;
    if (!row || !row.querySelectorAll) return;
    const sh = (k) => num(LFO[k].shape) === 4;
    [1, 2].forEach((k) => {
      const qSw = $('synL' + k + 'Quant');
      const qBox = qSw && qSw.closest ? qSw.closest('.ev-switch') : null;
      if (qBox) qBox.hidden = !(k === n && sh(k));
    });
    // Root and Scale only snap the held S&H value, so they show while any quantize switch is on - not merely while a
    // shape runs sample & hold.
    const qOn = (k) => { const s = $('synL' + k + 'Quant'); return !!(s && s.checked); };
    const quantActive = [1, 2].some((k) => qOn(k) && sh(k));
    const grid = row.querySelector('.lm-qgrid');
    if (grid) grid.hidden = !quantActive;
    row.hidden = !(sh(1) || sh(2));
    const prEl = $('synPitchRange');
    const prBox = prEl && prEl.closest ? prEl.closest('.ctrl') : null;
    const trow = card.querySelector('.ev-lfoset:not([hidden]) .lm-trow');
    if (prBox && trow && prBox.parentElement !== trow) trow.appendChild(prBox);
  }

  // Everything of the LFO card that depends on values (presets and state restore set them without events).
  function syncLfoUi() {
    const card = $('engLfoCard'); if (!card || !card.querySelectorAll) return;
    const n = curLfo();
    card.classList.toggle('off', !on(LFO[n].on));
    card.querySelectorAll('.ev-lfoset').forEach((x) => { x.hidden = +x.dataset.set !== n; });
    // the Trig select follows the tab like the sets do: it lives in the head, one per LFO
    [1, 2, 3, 4].forEach((k) => { const t = $('synL' + k + 'Trig'); if (t) t.hidden = k !== n; });
    card.querySelectorAll('.ev-lfotabs button').forEach((b) => {
      const k = +b.dataset.lfo;
      b.classList.toggle('on', k === n);
      b.classList.toggle('off', !on(LFO[k].on));
      const p = b.querySelector('path'); if (p) p.setAttribute('d', LFO_ICON[num(LFO[k].shape)] || LFO_ICON[0]);
    });
    Array.prototype.forEach.call(card.querySelectorAll('.lm-shapebtn'), (b) => {
      b.classList.toggle('on', num(LFO[n].shape) === +b.dataset.shape);
    });
    // Draw mode is a status button: checked follows the edit mode of the shown LFO, the white dot marks a drawn curve, and
    // the button hides while that shape ignores drawn curves - then the mode switches off.
    const drawBtn = card.querySelector('.lm-drawbtn');
    if (drawBtn && drawBtn.querySelectorAll) {
      const cb = drawBtn.querySelector('input');
      if ((num(LFO[n].shape) === 4 || num(LFO[n].shape) === 6) && window.lfoDrawMode && window.lfoDrawMode(n)) window.lfoSetDrawMode(n, false);
      if (cb) cb.checked = !!(window.lfoDrawMode && window.lfoDrawMode(n));
      const cv = $('synL' + n + 'Curve');
      drawBtn.classList.toggle('drawn', !!(cv && cv.value && cv.value !== '[]'));
      drawBtn.hidden = num(LFO[n].shape) === 4 || num(LFO[n].shape) === 6;
    }
    lfoRateSync(1); lfoRateSync(2); lfoRateSync(3); lfoRateSync(4);
    lmMoreSync(card, n);
  }
  function initLfoUi() {
    const card = $('engLfoCard'), tabs = $('engLfoTabs');
    if (!card || !tabs || !tabs.addEventListener) return;
    tabs.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('button[data-lfo]'); if (!b) return; card.dataset.lfo = b.dataset.lfo; schedule(); });
    // Shape buttons and the Draw mode act on the shown LFO; the hidden shape selects stay the data store.
    Array.prototype.forEach.call(card.querySelectorAll('.lm-shapebtn'), (b) => {
      if (!b.addEventListener) return;
      b.addEventListener('click', () => {
        const n = curLfo(), d = b.dataset.shape;
        const sel = $('synL' + n + 'Shape'); if (sel) { sel.value = String(+d); sel.dispatchEvent(new Event('change')); }
        schedule();
      });
    });
    // Draw button toggles the curve editor's edit mode of the shown LFO. The listener sits on the
    // checkbox, not on the label: a label click also synthesizes one on its input, which would toggle twice.
    const drawBtn = card.querySelector('.lm-drawbtn');
    if (drawBtn && drawBtn.querySelectorAll) {
      const dcb = drawBtn.querySelector('input');
      if (dcb && dcb.addEventListener) dcb.addEventListener('change', () => {
        const n = curLfo();
        if (window.lfoSetDrawMode) window.lfoSetDrawMode(n, dcb.checked);
        schedule();
      });
    }
    // Rate units: the mode buttons and the division select write the stores; while Sync carries the rate the wheel
    // stays out of the hidden knob.
    [1, 2, 3, 4].forEach((n) => {
      const slider = $(LFO[n].rate), ctrl = slider && slider.closest && slider.closest('.ctrl');
      if (!ctrl || !ctrl.addEventListener) return;
      ctrl.addEventListener('wheel', (e) => { if (lfoRateState(n).mode === 'sync') { e.preventDefault(); e.stopPropagation(); } }, { capture: true });
      Array.prototype.forEach.call(ctrl.querySelectorAll('.lm-fsb'), (b) => {
        if (!b.addEventListener) return;
        b.addEventListener('click', () => lfoRateApply(n, +b.dataset.fs === 1 ? 'sync' : 'free'));
      });
      const divSel = ctrl.querySelector('.lm-div');
      if (divSel && divSel.addEventListener) divSel.addEventListener('change', () => lfoRateApply(n, +divSel.value));
    });
  }

  // per-oscillator tabs. Tuning is always available; Pulse only for pulse / wavetable waves,
  // Wavetable only for the wavetable wave, Cloud and Grain only for the texture wave. The active tab is pure UI state (not saved); if the wave change
  // makes it unavailable, the row falls back to Tuning. Level belongs to the Tuning tab; the Table list sits in the row header.
  const OSC_WAVE_IDS = ['synOsc1', 'synOsc2', 'synOsc3Wave'];
  function applyOscTab(row) {
    const tab = row.dataset.tab || 'tuning';
    if (!document.querySelectorAll) return;
    row.querySelectorAll('.ev-osctabs button').forEach((b) => b.classList.toggle('on', b.dataset.oscTab === tab));
    row.querySelectorAll('[data-panel]').forEach((p) => { p.hidden = p.dataset.panel !== tab; });
    row.querySelectorAll('.ev-lvlend').forEach((l) => { l.hidden = tab !== 'tuning'; });
  }
  function syncOscTabs() {
    if (!document.querySelectorAll) return;
    document.querySelectorAll('.ev-oscrow').forEach((row, idx) => {
      const wave = num(OSC_WAVE_IDS[idx]);
      row.querySelectorAll('.ev-table').forEach((s) => { s.hidden = wave !== 5; });
      row.querySelectorAll('.ev-osctabs button').forEach((b) => {
        b.hidden = b.dataset.oscTab === 'pulse' ? !(wave === 4 || wave === 5)
                 : b.dataset.oscTab === 'wavetable' ? wave !== 5
                 : (b.dataset.oscTab === 'cloud' || b.dataset.oscTab === 'grain') ? wave !== 12 : false;
      });
      const cur = row.dataset.tab || 'tuning';
      if ((cur === 'pulse' && !(wave === 4 || wave === 5)) || (cur === 'wavetable' && wave !== 5) || ((cur === 'cloud' || cur === 'grain') && wave !== 12)) row.dataset.tab = 'tuning';
      applyOscTab(row);
    });
  }
  function initOscTabs() {
    if (!document.querySelectorAll) return;
    document.querySelectorAll('.ev-osctabs').forEach((tabs) => {
      tabs.addEventListener('click', (e) => {
        const b = e.target.closest && e.target.closest('button[data-osc-tab]'); if (!b || b.hidden) return;
        const row = tabs.closest('.ev-oscrow'); if (!row) return;
        row.dataset.tab = b.dataset.oscTab; applyOscTab(row);
      });
    });
  }

  // the Pulse panel is shown by the row's tab (syncOscTabs), only for pulse / wavetable waves.
  // Inside it Width/PWM/Rate stay dimmed while the wave cannot use them -
  // Width only for the pulse wave, PWM and Rate also for the wavetable morph.
  function syncPulseUse() {
    [['synOsc1', ['synOsc1Width', 'synOsc1PwmDepth', 'synOsc1PwmRate']],
     ['synOsc2', ['synOsc2Width', 'synOsc2PwmDepth', 'synOsc2PwmRate']],
     ['synOsc3Wave', ['synOsc3Width', 'synOsc3PwmDepth', 'synOsc3PwmRate']]].forEach((row) => {
      const wave = num(row[0]);
      row[1].forEach((id) => {
        const el = $(id), box = el && el.closest('.ctrl');
        if (!box) return;
        const uses = id.endsWith('Width') ? wave === 4 : (wave === 4 || wave === 5);
        box.classList.toggle('own-off', !uses);
      });
    });
  }

  // An oscillator that is off dims its whole row except the On pill, which stays bright as the way back on. Dimmed stays
  // operable like .idle - Filter Mod and Pitch Mod keep using the signal of an off oscillator (their tooltips say so), so
  // nothing here gets locked.
  const OSC_ON_IDS = ['synOsc1On', 'synOsc2On', 'synOsc3On'];
  function syncOscOff() {
    if (!document.querySelectorAll) return;
    document.querySelectorAll('.ev-oscrow').forEach((row, idx) => {
      row.classList.toggle('ev-off', !on(OSC_ON_IDS[idx]));
    });
  }


  // What depends on a mode is hidden; what belongs to a section that is switched off is dimmed (and stays operable).
  function syncIdle() {
    const dim = (ids, idle) => ids.forEach((id) => {
      const el = $(id), box = el && el.closest('.ctrl, .ev-switch');
      if (box) box.classList.toggle('idle', idle);
      else if (el) el.classList.toggle('idle', idle);
    });
    const dests = ['synL1DestA', 'synL1DestB', 'synL2DestA', 'synL2DestB', 'synL3DestA', 'synL3DestB', 'synL4DestA', 'synL4DestB', 'synE3DestA', 'synE3DestB'].map(num);
    // While Filter 2 is off its whole tab content is greyed out (syncF2Pill). The ring knobs stay active at Mix 0 - they are
    // settings of a module that may be switched on again at any time.
    // the sine carrier and its knobs have no part in the oscillator product
    ['synRingHz', 'synRingFine'].forEach((id) => { const el = $(id), box = el && el.closest ? el.closest('.ctrl') : null; if (box) box.hidden = on('synRingOsc'); });
    syncRingMode();
    syncSatMode();
    const hide = (id, away) => { const el = $(id), box = el && el.closest ? el.closest('.ctrl') : null; if (box) box.hidden = away; };
    hide('synF2Morph', !on('synF2MorphOn'));   // the knob does nothing while the morph switch is off
    // FM Track only while FM is in play: an FM knob up, a slot or a controller aiming at FM
    const fmDest = (d) => d === 23 || d === 27 || d === 28;
    const fmUsed = ['synFm', 'synFm2', 'synFm3'].some((id) => num(id) > 0) || dests.some(fmDest)
      || [1, 2].some((n) => num('synC' + n + 'Src') > 0 && (fmDest(num('synC' + n + 'Dest')) || (num('synC' + n + 'Dest') === 26 && /^synFm[23]?$/.test(($('synC' + n + 'Par') || {}).value || ''))));
    hide('synFmTrack', !fmUsed);
    // Wide Rate only while a controller aims at the LFO 1 rate
    const box = $('synCtlWideRateBox');
    if (box) box.style.display = [1, 2].some((n) => num('synC' + n + 'Src') > 0 && num('synC' + n + 'Dest') === 25) ? '' : 'none';
    // A control without effect in the current state is not shown at all. Pitch Range scales the pitch targets only, so it
    // appears while any LFO or Env 3 slot targets Pitch 1/2/3 (dests 9/12/13); the global line hides with it whenever the
    // scale grid is hidden too (same S&H condition as lmMoreSync), so no empty row is left behind.
    const hasPitchDest = dests.some((d) => d === 9 || d === 12 || d === 13);
    const prEl = $('synPitchRange');
    const prBox = prEl && prEl.closest ? prEl.closest('.ctrl') : null;
    if (prBox) prBox.hidden = !hasPitchDest;
    // a synced echo takes its time from the tempo; the LFO rate unit shows its own mode instead of dimming
    // A control without effect in the current state is not shown at all - the LFO PWM knobs appear only while an oscillator
    // runs "PWM Pulse" (wave 4) or Wavetable (wave 5), the two waves the DSP modulates pulse width on (the fixed pulse
    // variants carry a fixed width and ignore it). Hiding keeps the row closed up ("we do not grey out, we hide").
    const hasPulse = [num('synOsc1'), num('synOsc2'), num('synOsc3Wave')].some((w) => w === 4 || w === 5);
    ['synL1Pwm', 'synL2Pwm'].forEach((id) => { const el = $(id), box = el && el.closest ? el.closest('.ctrl') : null; if (box) box.hidden = !hasPulse; });
    dim(['synClipGain', 'synClipHigh', 'synClipLow'], !on('synClipDist'));
    // VCF Off: its controls have nothing to act on (Drive stays, as the level into the voice)
    ['synCutoff', 'synReso', 'synKeyTrack', 'synVelCut', 'synVelCutAnchor', 'synAftertouch'].forEach((id) => { const el = $(id), box = el && el.closest ? el.closest('.ctrl') : null; if (box) box.hidden = num('synFiltMode') === 8; });
    // the filter envelope only moves cutoffs: with the VCF off it matters only while Filter 2 follows the VCF
    const tabs = $('engEnvTabs'), tab = tabs && tabs.querySelector ? tabs.querySelector('button[data-env="filt"]') : null;
    if (tab) {
      const idle = num('synFiltMode') === 8 && !(num('synF2Mode') !== 0 && num('synF2Follow') > 0);
      tab.style.display = idle ? 'none' : '';
      if (idle && curEnv() === 'filt') tabs.querySelector('button[data-env="amp"]').click();
    }
    hide('synResTrim', num('synFiltMode') >= 5);   // the Moog types, the soft ladder and VCF Off have no resonance trim
    hide('synFiltSlope', num('synFiltMode') !== 12);
    // the noise type stays active at Level 0 - it is a setting of the module that takes effect as soon as the level rises
    // no dim rule for the MKT buttons: they exist at every setting; greying them out while Filter/Pitch Mod sit at 0 (or
    // Kbd is off) would read as "broken", not as "no effect".
    hide('synPoly', on('synMono'));
    // the level envelope of an oscillator does nothing while its switch is off
    [1, 2, 3].forEach((n) => dim(['Att', 'Dec', 'Sus', 'Rel', 'Dly', 'Curve'].map((k) => 'synO' + n + 'Env' + k), !on('synO' + n + 'EnvOn')));
    syncPlayMode();
    // the arpeggiator's settings are greyed out while it is off
    dim(['synArpHold', 'synArpMode', 'synArpBeat', 'synArpOct', 'synArpGate'], !on('synArpOn'));
  }
  // While Voices is at 1 Detune and Spread are hidden instead of dimmed (they keep their space via visibility:hidden so
  // the card layout does not jump). The three Include Osc buttons stay visible at every voice count: their state is preset
  // data that takes effect as soon as Voices rises, so hiding them would make it unadjustable.
  function syncUnisonVisibility() {
    const idle = num('synUniVoices') < 2;
    ['synUniDetune', 'synUniSpread', 'synUniPhase', 'synUniInt'].forEach((id) => { const el = $(id), box = el && el.closest('.ctrl'); if (box) box.classList.toggle('ev-ghost', idle); });
  }

  // Step gate: while the switch in the head row is off, everything below it - rate, Length and the 32 step buttons - is
  // greyed out, so the block reads as inactive at a glance. Like every other dimmed control in this tab it stays operable:
  // the pattern can be set before the gate is switched on.
  function syncGateOff() {
    const sec = $('engGateRow');
    if (sec && sec.classList) sec.classList.toggle('off', !on('synGateOn'));
  }

  // An effect that is switched off stays open and editable, only dimmed.
  function syncFxSwitches() {
    if (!document.querySelectorAll) return;
    document.querySelectorAll('.ev-fxgrp').forEach((g) => { const sw = g.querySelector('.ev-fxsw input'); if (sw) g.classList.toggle('off', !sw.checked); });
  }

  // Controls without an effect are hidden: the free rate of a synced effect, and Echo Feed while the echo stands in
  // front of the chorus (both taps are then the same signal).
  function syncFxUse() {
    const ghost = (id, away) => { const e = $(id), box = e && e.closest && e.closest('.ctrl'); if (box) box.classList.toggle('ev-ghost', away); };
    ghost('fxChorusRate', num('fxChorusSync') > 0);
    ghost('fxPhRate', num('fxPhSync') > 0);
    ghost('fxFlRate', num('fxFlSync') > 0);
    const order = fxOrderNames(num('fxOrder'));
    ghost('fxDelayFeed', order.indexOf('echo') < order.indexOf('chorus'));
    ghost('fxDelayTime', num('fxDelaySync') > 0);
    syncEchoLamps();
    ghost('fxRevModRate', num('fxRevMod') === 0);
    drawReverbCurve();
  }

  // Reverb tail: area = all of it, line = around 6 kHz. Times are T60 measured on StereoHall (impulse, 44.1 kHz):
  // rows = Size, columns = Damp 0 / 0.5 / 1; Size 100 is extrapolated.
  const REV_SIZES = [0, 0.3, 0.6, 0.85, 0.95, 1];
  const REV_ALL = [[0.79, 0.65, 0.62], [1.17, 0.97, 0.93], [2.08, 1.74, 1.74], [5.30, 4.49, 4.47], [13.0, 11.1, 11.0], [44, 38, 37]];
  const REV_HIGH = [[0.80, 0.60, 0.43], [1.17, 0.81, 0.55], [2.09, 1.22, 0.81], [5.29, 2.31, 1.70], [13.0, 4.66, 3.43], [44, 9, 6]];
  function reverbT60(tab, size, damp) {
    let i = 0; while (i < REV_SIZES.length - 2 && size > REV_SIZES[i + 1]) i++;
    const f = (size - REV_SIZES[i]) / (REV_SIZES[i + 1] - REV_SIZES[i]);
    const at = (row) => damp <= 0.5 ? row[0] + (row[1] - row[0]) * damp * 2 : row[1] + (row[2] - row[1]) * (damp - 0.5) * 2;
    return Math.exp(Math.log(at(tab[i])) * (1 - f) + Math.log(at(tab[i + 1])) * f);
  }
  function drawReverbCurve() {
    const svg = $('revCurve');
    if (!svg) return;
    const mix = num('fxRevMix') / 100, size = num('fxRevSize') / 100, damp = num('fxRevDamp') / 100, pre = num('fxRevPre') / 1000;
    const hc = num('fxRevHighCut'), frozen = !!($('fxRevFreeze') && $('fxRevFreeze').checked);
    if (!(mix > 0)) { svg.innerHTML = '<text x="145" y="36" text-anchor="middle">Mix 0: no reverb</text>'; return; }
    const x = (s) => 4 + 282 * Math.sqrt(Math.min(s, 12) / 12), y = (db) => 4 + 56 * Math.min(1, -db / 60);
    const line = (level, rt) => {
      const pts = [];
      for (let i = 0; i <= 120; i++) {
        const s = pre + (12 - pre) * (i / 120) * (i / 120), db = frozen ? level : level - 60 * (s - pre) / rt;
        pts.push(x(s).toFixed(1) + ' ' + y(Math.max(db, -60)).toFixed(1));
        if (db <= -60) break;
      }
      return pts;
    };
    const level = Math.max(-30, 20 * Math.log10(mix));
    const cut = hc > 0 && hc < 20000 ? 10 * Math.log10(1 + Math.pow(6000 / hc, 2)) : 0;
    const rt = reverbT60(REV_ALL, size, damp);
    const all = line(level, rt), high = line(level - cut, reverbT60(REV_HIGH, size, damp));
    svg.innerHTML = '<path class="ev-revarea" d="M' + x(pre).toFixed(1) + ' 60 L' + all.join(' L') + ' L' + all[all.length - 1].split(' ')[0] + ' 60 Z"/>'
      + '<polyline class="ev-revhigh" points="' + high.join(' ') + '"/>'
      + '<line class="ev-revdry" x1="4" y1="4" x2="4" y2="60"/>'
      + '<text x="284" y="14" text-anchor="end">' + (frozen ? 'frozen' : (rt >= 10 ? rt.toFixed(0) : rt.toFixed(1)) + ' s') + '</text>';
  }

  // Echo tabs: 1 = the echo with its repeats, 2 and 3 = the single echoes. The dot of a tab is lit while that echo is audible.
  function syncEchoLamps() {
    if (!document.querySelectorAll) return;
    document.querySelectorAll('#engEchoTabs button').forEach((b) => {
      const i = b.dataset.echo, lamp = b.querySelector('.ev-lamp');
      if (lamp) lamp.classList.toggle('lit', i === '1' ? num('fxDelayMix') > 0 : num('fxDelayTap' + i + 'Lvl') > 0);
    });
  }
  function initEchoTabs() {
    if (!document.querySelectorAll) return;
    const tabs = document.querySelectorAll('#engEchoTabs button');
    tabs.forEach((b) => b.addEventListener('click', () => {
      tabs.forEach((x) => x.classList.toggle('on', x === b));
      document.querySelectorAll('.ev-echotab').forEach((t) => { t.hidden = t.dataset.echotab !== b.dataset.echo; });
    }));
  }

  // ---- Effect order: the panels stand in the order of the chain (width and limiter stay last). Dragging the grip in a head line
  // moves its panel; the order is the value of the hidden control fxOrder, so it is part of the sound. ----
  let fxDrag = null;

  function fxGroupList() { return Array.from(document.querySelectorAll('.ev-fxgrp')); }
  function syncFxOrder() {
    if (!document.querySelectorAll || fxDrag) return;
    const groups = fxGroupList();
    if (!groups.length || !groups[0].dataset) return;
    const want = fxOrderNames(num('fxOrder')).concat('width', 'lim');
    if (groups.every((g, i) => g.dataset.fx === want[i])) return;
    const box = groups[0].parentElement;
    want.forEach((n) => { const g = groups.find((x) => x.dataset.fx === n); if (g) box.appendChild(g); });
  }

  // A panel that changed its place starts where it was and glides to where it is now.
  function fxGlide(el, dy) {
    if (!dy) return;
    el.style.transition = 'none'; el.style.transform = 'translateY(' + dy + 'px)';
    void el.offsetHeight;   // the start position has to be laid out before the transition
    el.style.transition = 'transform .18s ease'; el.style.transform = '';
  }

  function initFxDrag(g) {
    const grip = g.querySelector('.ev-fxgrip');
    if (!grip || !g.dataset || g.dataset.fx === 'lim' || g.dataset.fx === 'width') return;
    grip.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();   // no text selection while dragging
      const box = g.parentElement, scroller = g.closest('.ev-col'), from = e.clientY;
      let moved = false, grab = 0;   // grab: pointer position below the upper edge of the panel
      const move = (ev) => {
        if (!moved && Math.abs(ev.clientY - from) < 5) return;
        if (!moved) {
          moved = true; fxDrag = g; grab = from - g.getBoundingClientRect().top;   // on screen
          g.style.transition = 'none'; g.classList.add('dragging');
        }
        // near the upper or lower edge the column scrolls along
        if (scroller) {
          const r = scroller.getBoundingClientRect();
          if (ev.clientY < r.top + 30) scroller.scrollTop -= 12; else if (ev.clientY > r.bottom - 30) scroller.scrollTop += 12;
        }
        // places are read from the layout (offsetTop), which a gliding panel does not disturb
        const b = box.getBoundingClientRect(), k = box.offsetHeight ? b.height / box.offsetHeight : 1;   // the page is zoomed: screen to layout pixels
        const y = (ev.clientY - b.top) / k, list = fxGroupList();
        const next = list.find((o) => o !== g && (o.dataset.fx === 'width' || y < o.offsetTop + o.offsetHeight / 2));
        if (next && g.nextElementSibling !== next) {
          const was = list.map((o) => o.offsetTop);
          box.insertBefore(g, next);
          list.forEach((o, i) => { if (o !== g) fxGlide(o, was[i] - o.offsetTop); });
        }
        const lim = list.find((o) => o.dataset.fx === 'width');   // the first of the two fixed panels
        const top = Math.max(0, Math.min(y - grab / k, lim ? lim.offsetTop - g.offsetHeight : y - grab / k));
        g.style.transform = 'translateY(' + (top - g.offsetTop) + 'px)';   // the panel hangs on the pointer
      };
      const end = () => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', end);
        window.removeEventListener('pointercancel', end);
        if (!moved) return;
        fxDrag = null;
        g.style.transition = 'transform .18s ease'; g.style.transform = '';   // settles into its place
        setTimeout(() => { if (fxDrag !== g) { g.classList.remove('dragging'); g.style.transition = ''; } }, 190);
        const input = $('fxOrder');
        input.value = String(fxOrderCode(fxGroupList().map((x) => x.dataset.fx)));
        input.dispatchEvent(new Event('input', { bubbles: true }));
        schedule();
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', end);
      window.addEventListener('pointercancel', end);
    });
  }

  // Effect panels: Echo is open at the start. The head line (name and triangle) opens and closes its group; the On pill
  // keeps its own job. Which groups are open is session-only. How many may be open at once is an option (Options menu,
  // stored in localStorage): one - the default - or as many as you like.
  const FX_MANY_KEY = 'bssgrooverFxPanelsMany.v1';
  let fxMany = false;
  window.fxPanelsMany = function () { return fxMany; };
  window.fxPanelsSetMany = function (many) {
    fxMany = !!many;
    try { localStorage.setItem(FX_MANY_KEY, fxMany ? '1' : '0'); } catch (_) {}
    if (fxMany || !document.querySelectorAll) return;
    // back to one: the first open group stays
    Array.from(document.querySelectorAll('.ev-fxgrp')).filter((g) => !g.classList.contains('collapsed')).slice(1)
      .forEach((g) => g.classList.add('collapsed'));
    schedule();
  };

  function initFxGroups() {
    if (!document.querySelectorAll) return;
    try { fxMany = localStorage.getItem(FX_MANY_KEY) === '1'; } catch (_) { fxMany = false; }
    const groups = Array.from(document.querySelectorAll('.ev-fxgrp'));
    groups.forEach((g) => {
      g.classList.toggle('collapsed', !(g.dataset && g.dataset.fx === 'echo'));
      const head = g.querySelector ? g.querySelector('.ev-fxhead') : null;
      if (!head || !head.addEventListener) return;
      initFxDrag(g);
      head.addEventListener('click', (e) => {
        if (e.target && e.target.closest && e.target.closest('.ev-switch, select, .ev-fxgrip')) return;
        const open = g.classList.contains('collapsed');
        if (!fxMany) groups.forEach((o) => o.classList.add('collapsed'));
        g.classList.toggle('collapsed', !open);
        schedule();
      });
    });
  }

  // ---- Engine layout option: Filters / Envelope / LFO side by side in their columns or inside one tab card. Pure UI
  // state - no parameter, only the mode itself is stored (localStorage); the three sections move while it is switched. ----
  const LAYOUT_KEY = 'bssgrooverEngineLayout.v1';
  const UNI_IDS = { filters: 'engFiltCard', arp: 'engArpCard', env: 'engEnvCard', lfo: 'engLfoCard', ctl: 'engCtlCard' };
  let uniMode = false, uniCur = 'filters';
  function storedLayout() {
    try { return localStorage.getItem(LAYOUT_KEY) === 'side' ? 'side' : 'tabs'; } catch (_) { return 'tabs'; }
  }
  function applyUniTab() {
    // in side-by-side mode all three sections stand visible again - the hidden flag only belongs to tab mode
    Object.keys(UNI_IDS).forEach((k) => { const sec = $(UNI_IDS[k]); if (sec) sec.hidden = uniMode && (k !== uniCur); });
    const tabs = $('engUniTabs');
    if (tabs && tabs.querySelectorAll) tabs.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.uni === uniCur));
  }
  function applyEngineLayout(mode) {
    const panel = $('synthPanel'), shell = $('engUniCard'), body = $('engUniBody');
    if (!panel || !shell || !body || !panel.classList) return;
    uniMode = (mode === 'tabs');
    panel.classList.toggle('ev-unimode', uniMode);
    shell.hidden = !uniMode;
    Object.keys(UNI_IDS).forEach((k) => {
      const sec = $(UNI_IDS[k]); if (!sec || !sec.parentElement) return;
      if (uniMode) body.appendChild(sec);   // into the tab card; the key order fixes their sequence
      else {                                 // back into their own column, behind the hidden shell of c3
        const col = document.querySelector(k === 'filters' || k === 'arp' ? '.ev-c3' : k === 'env' ? '.ev-c4' : '.ev-c5');
        if (col) col.appendChild(sec);
      }
    });
    applyUniTab();
    schedule();   // the canvases moved and resized - redraw what is visible
  }
  function initEngineLayout() {
    const tabs = $('engUniTabs');
    if (tabs && tabs.addEventListener) tabs.addEventListener('click', (e) => {
      const b = e.target && e.target.closest ? e.target.closest('button[data-uni]') : null; if (!b) return;
      uniCur = b.dataset.uni; applyUniTab(); schedule();
    });
    applyEngineLayout(storedLayout());
  }
  window.engineLayoutSet = function (mode) {
    try { localStorage.setItem(LAYOUT_KEY, mode === 'side' ? 'side' : 'tabs'); } catch (_) {}
    applyEngineLayout(mode);
  };

  // ---- Live push: while a control is moved the engine gets the values (at most every 60 ms), so a running block or song follows ----
  let liveTimer = 0;
  function pushLive() {
    if (liveTimer) return;
    liveTimer = setTimeout(() => {
      liveTimer = 0;
      try {
        if (typeof pushSynthParams === 'function') pushSynthParams();
        if (typeof pushFxParams === 'function') pushFxParams();
      } catch (_) {}
    }, 60);
  }
  function isControl(t) { return t && (t.tagName === 'SELECT' || (t.tagName === 'INPUT' && (t.type === 'range' || t.type === 'checkbox'))); }

  // Controller assignments: the CC number only with the source CC, the parameter list only with the target Param.
  function syncCtlUi() {
    [1, 2].forEach((n) => {
      const cc = $('synC' + n + 'Cc'), par = $('synC' + n + 'Par');
      if (cc && cc.closest) cc.closest('.ctrl').hidden = num('synC' + n + 'Src') !== 4;
      if (par) par.hidden = num('synC' + n + 'Dest') !== 26;
    });
  }

  // The crusher has no tone resonance and no low cut.
  function syncDistUi() {
    ['fxDistPeak', 'fxDistLowCut'].forEach((id) => { const e = $(id); if (e && e.closest) e.closest('.ctrl').hidden = num('fxDistType') >= 3; });
    { const e = $('fxDistRef'); if (e && e.closest) e.closest('.ctrl').hidden = num('fxDistType') < 4; }
    { const e = $('fxDistTone'); if (e && e.closest) e.closest('.ctrl').hidden = num('fxDistType') === 7; }   // deci has no filter
    { const e = $('fxDistBits'); if (e && e.closest) e.closest('.ctrl').hidden = num('fxDistType') !== 3; }
    { const e = $('fxDistHold'); if (e && e.closest) e.closest('.ctrl').hidden = num('fxDistType') !== 3 && num('fxDistType') !== 7; }
  }

  // ---- EQ graph: the response of StereoEq (StereoFx.h) - the bell and the 12 dB tone filter, at 48 kHz. The point is
  // the bell (across = frequency, up = boost), the wheel over it sets Q, a double click sets the boost to 0. ----
  const EQ_SR = 48000, EQ_DB = 27, EQ_PAD = 7;
  const eqY = (db, h) => h / 2 - Math.max(-EQ_DB - 6, Math.min(EQ_DB + 6, db)) / EQ_DB * (h / 2 - EQ_PAD);
  const eqDbAtY = (y, h) => (h / 2 - y) / (h / 2 - EQ_PAD) * EQ_DB;
  const eqWarp = (f) => Math.tan(Math.PI * Math.min(f, 0.45 * EQ_SR) / EQ_SR);
  function eqDb(f, p) {
    const t = Math.tan(Math.PI * Math.min(f, 0.499 * EQ_SR) / EQ_SR);
    const a = Math.pow(10, p.boost / 40), w = t / eqWarp(p.freq), re = 1 - w * w;
    let db = 10 * Math.log10((re * re + Math.pow(w * a / p.q, 2)) / (re * re + Math.pow(w / (a * p.q), 2)));
    if (p.tone !== 0) {   // Butterworth: low-pass left of the middle, high-pass right of it
      const u = t / eqWarp(p.tone < 0 ? 20000 * Math.pow(0.01, -p.tone) : 20 * Math.pow(200, p.tone));
      db += 10 * Math.log10((p.tone < 0 ? 1 : Math.pow(u, 4)) / (1 + Math.pow(u, 4)));
    }
    return db;
  }
  const eqValues = () => ({ boost: num('fxEqLevel'), freq: Math.max(20, num('fxEqFreq')), q: Math.max(3, num('fxEqQ')) / 10, tone: num('fxEqTone') / 100 });
  function drawEq() {
    const s = setup('engEq'); if (!s) return;
    const { g, w, h, acc } = s, p = eqValues();
    g.font = '9px Consolas, monospace'; g.textBaseline = 'alphabetic'; g.textAlign = 'left'; g.lineWidth = 1;
    [100, 1000, 10000].forEach((f) => {
      const x = fToX(f) * w;
      g.strokeStyle = '#2C3038'; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke();
      g.fillStyle = '#8A919E'; g.fillText(f < 1000 ? String(f) : (f / 1000) + 'k', x + 2, h - 2);
    });
    [12, 0, -12].forEach((d) => {
      const y = eqY(d, h);
      g.strokeStyle = d === 0 ? '#5A606C' : '#33373F'; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
      g.fillStyle = '#8A919E'; g.fillText((d > 0 ? '+' : '') + d, 2, y - 2);
    });
    const path = () => { g.beginPath(); for (let x = 0; x <= w; x++) { const y = eqY(eqDb(xToF(x / w), p), h); if (x) g.lineTo(x, y); else g.moveTo(x, y); } };
    path(); g.lineTo(w, eqY(0, h)); g.lineTo(0, eqY(0, h)); g.closePath(); g.fillStyle = 'rgba(' + rgb(acc) + ',.22)'; g.fill();
    path(); g.strokeStyle = acc; g.lineWidth = 2.2; g.stroke();
    dot(g, fToX(p.freq) * w, eqY(p.boost, h), acc, 5);
  }
  function initEqDrag() {
    const ids = ['fxEqLevel', 'fxEqFreq'];
    dragGraph('engEq', () => true, (pos) => {
      const db = eqDbAtY(pos.y, pos.h);
      setSlider('fxEqFreq', xToF(pos.x / pos.w));
      setSlider('fxEqLevel', Math.abs(db) < 0.8 ? 0 : db);   // catches at 0
    }, () => commit(ids));
    const c = $('engEq'), box = c && c.parentElement;
    if (!box || !box.style || !box.addEventListener) return;
    box.addEventListener('dblclick', (e) => { e.preventDefault(); setSlider('fxEqLevel', 0); commit(['fxEqLevel']); schedule(); });
    box.addEventListener('wheel', (e) => {   // only on the point: elsewhere the wheel scrolls the effects column
      const pos = posIn(c, e), p = eqValues();
      if (Math.hypot(pos.x - fToX(p.freq) * pos.w, pos.y - eqY(p.boost, pos.h)) > 18) return;
      e.preventDefault(); e.stopPropagation();
      const q = num('fxEqQ'), next = e.deltaY < 0 ? Math.max(q + 1, q * 1.15) : Math.min(q - 1, q / 1.15);
      setSlider('fxEqQ', next); commit(['fxEqQ']); schedule();
    }, { passive: false });
  }

  function drawAll() {
    scheduled = false;
    const sec = $('synthSection');
    if (!sec || sec.hidden) return;
    syncOscTabs(); syncPulseUse(); syncOscOff(); syncIdle(); syncUnisonVisibility(); syncLfoUi(); syncGateOff(); syncFxSwitches(); syncFxOrder(); syncFxUse(); syncCompMode(); syncF2Pill(); syncCtlUi(); syncDistUi();
    drawVcf(); drawAp(); drawEnv(); drawEq(); if (window.lfoEditorDraw) window.lfoEditorDraw(); if (window.shaperEditorDraw) window.shaperEditorDraw();
    if (window.responseCurves) window.responseCurves.refresh();
    if (window.limScopeDraw) window.limScopeDraw();
  }
  function schedule() { if (scheduled) return; scheduled = true; requestAnimationFrame(drawAll); }

  window.engineViewInit = function () {
    const sec = $('synthSection'); if (!sec || !sec.addEventListener) return;
    // capture: the knobs send 'input' events that do not bubble
    sec.addEventListener('input', (e) => { schedule(); if (isControl(e.target)) pushLive(); }, true);
    sec.addEventListener('change', (e) => { schedule(); if (isControl(e.target)) pushLive(); }, true);
    window.addEventListener('resize', schedule);
    if (typeof ResizeObserver === 'function') {
      const ro = new ResizeObserver(schedule);
      CANVASES.forEach((id) => { const c = $(id); if (c) ro.observe(c); });
    }
    // State restore sets values without events: hook the knob refresh registry (knobs.js).
    if (window.knobRefresh) {
      Object.keys(window.knobRefresh).forEach((id) => {
        const f = window.knobRefresh[id];
        window.knobRefresh[id] = function () { f(); schedule(); };
      });
    }
    initEqDrag(); initFilterDrag(); initFiltTabs(); initApDrag(); initRingMode(); initSatMode(); initPlayMode(); initCompMode(); initEnvDrag(); initEnvTabs(); initOscTabs(); initLfoUi(); initEchoTabs(); initFxGroups(); initEngineLayout();
    if (window.lfoEditorInit) window.lfoEditorInit();
    if (window.responseCurves) window.responseCurves.init();
    if (window.shaperEditorInit) window.shaperEditorInit();
    schedule();
  };
  window.engineViewRedraw = schedule;
  window.lfoRate = { state: lfoRateState, beats: lfoRateBeats, text: lfoRateText, apply: lfoRateApply, sync: lfoRateSync };
})();

// ───────────── Limiter scope: one column per meter message, newest at the right ─────────────
// White: the output (heard). Violet: the input where it was above the ceiling. Green: the ceiling. Orange, hanging from
// the top: the gain reduction. Scale +12 .. -60 dB.
(() => {
  const N = 240, TOP = 12, BOT = -60, HOLD = 25;   // HOLD: quiet columns still shown, then the picture stands
  const inB = new Float32Array(N).fill(-100), outB = new Float32Array(N).fill(-100), grB = new Float32Array(N);
  let at = 0, pkIn = -100, pkOut = -100, quiet = 0, pending = false;
  const db = (x) => x > 1e-5 ? 20 * Math.log10(x) : -100;
  const text = (v) => v <= -99 ? '-' : (v > 0 ? '+' : '') + v.toFixed(1) + ' dB';
  function draw() {
    pending = false;
    const c = document.getElementById('limScope');
    if (!c || !c.clientWidth || !c.getContext) return;
    const dpr = window.devicePixelRatio || 1, W = c.clientWidth, H = c.clientHeight, g = c.getContext('2d');
    if (c.width !== Math.round(W * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    const y = (v) => 3 + (H - 6) * (TOP - Math.max(BOT, Math.min(TOP, v))) / (TOP - BOT);
    const x = (i) => i / (N - 1) * W;
    g.font = '9px Consolas, monospace'; g.textBaseline = 'middle'; g.lineWidth = 1;
    for (let d = 12; d >= -48; d -= 12) { g.strokeStyle = d === 0 ? '#5A606C' : '#33373F'; g.beginPath(); g.moveTo(0, y(d)); g.lineTo(W, y(d)); g.stroke(); g.fillStyle = '#8A919E'; g.fillText((d > 0 ? '+' : '') + d, 2, y(d) - 5); }
    const line = (buf) => { g.beginPath(); for (let i = 0; i < N; i++) { const v = y(buf[(at + i) % N]); if (i) g.lineTo(x(i), v); else g.moveTo(x(i), v); } };
    line(outB); g.lineTo(W, H); g.lineTo(0, H); g.closePath(); g.fillStyle = 'rgba(230,233,240,0.18)'; g.fill();
    const ceilEl = document.getElementById('fxLimCeiling'), ceil = y(ceilEl ? +ceilEl.value : -0.3);
    g.save(); g.beginPath(); g.rect(0, 0, W, ceil); g.clip(); line(inB); g.strokeStyle = 'rgba(167,139,250,0.8)'; g.lineWidth = 1.3; g.stroke(); g.restore();
    line(outB); g.strokeStyle = '#E6E9F0'; g.lineWidth = 1.4; g.stroke();
    g.setLineDash([5, 3]); g.strokeStyle = '#34D399'; g.beginPath(); g.moveTo(0, ceil); g.lineTo(W, ceil); g.stroke(); g.setLineDash([]);
    g.beginPath(); g.moveTo(0, y(TOP));
    for (let i = 0; i < N; i++) g.lineTo(x(i), y(TOP - grB[(at + i) % N]));
    g.lineTo(W, y(TOP)); g.closePath(); g.fillStyle = 'rgba(251,146,60,0.45)'; g.fill();
  }
  function request() { if (!pending) { pending = true; requestAnimationFrame(draw); } }
  function show() { const a = document.getElementById('limPkIn'), b = document.getElementById('limPkOut'); if (a) a.textContent = text(pkIn); if (b) b.textContent = text(pkOut); }
  // Linear peaks and gain as the plugin sends them.
  // Silence (nothing above -32 dB, or 20 dB under a low ceiling, and no reduction) scrolls only for a moment, so the last sound stays visible after a stop.
  window.limScopePush = (i, o, gain) => {
    const c = document.getElementById('fxLimCeiling'), floor = Math.max(BOT, Math.min(-32, (c ? +c.value : 0) - 20));
    quiet = db(i) > floor || db(o) > floor || gain < 0.995 ? 0 : quiet + 1;
    if (quiet > HOLD) return;
    inB[at] = db(i); outB[at] = db(o); grB[at] = gain < 0.995 ? -db(Math.max(1e-3, gain)) : 0; at = (at + 1) % N;
    pkIn = Math.max(pkIn, db(i)); pkOut = Math.max(pkOut, db(o)); show(); request();
  };
  document.addEventListener('click', (e) => { if (e.target && e.target.closest && e.target.closest('.ev-limscope')) { pkIn = pkOut = -100; show(); } });
  window.limScopeDraw = request;   // the Engine tab redraws: a control was set, or the card got its size
})();

// ---- Compressor: what the plugin reports per band (reduction positive, lift of Up negative), bars of 0..24 dB. ----
(function () {
  window.compMeterPush = (bands) => {
    ['', '1', '2'].forEach((n, i) => {
      const bar = document.getElementById('compGrBar' + n), val = document.getElementById('compGrVal' + n);
      const db = (bands && +bands[i]) || 0, v = Math.abs(db) > 0.05 ? Math.abs(db) : 0;
      if (bar) { bar.style.width = Math.min(100, v / 24 * 100) + '%'; bar.classList.toggle('up', db < 0); }
      if (val) val.textContent = (v ? (db > 0 ? '-' : '+') : '') + v.toFixed(1) + ' dB';
    });
  };
})();
