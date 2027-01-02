// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
// Response curves of the modulation assignments (Engine tab): a symbol on each assignment, dots on the tabs that hide
// one, and a window to draw it (curve-editor.js). A curve lives in the hidden input of its assignment as JSON; empty =
// Linear. x is the source across its range, y what the assignment passes on.
(function () {
  const $ = (id) => document.getElementById(id);
  const CE = () => window.curveEditor;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // The assignments in the order of the engine's modCurves: LFO 1-4 A/B, Env 3 A/B, Controller 1/2.
  const LIST = [];
  [1, 2, 3, 4].forEach((n) => ['A', 'B'].forEach((s) => LIST.push({ id: 'synL' + n + 'Resp' + s, lfo: n, amt: 'synL' + n + 'Amt' + s, dest: 'synL' + n + 'Dest' + s })));
  ['A', 'B'].forEach((s) => LIST.push({ id: 'synE3Resp' + s, env: true, amt: 'synE3Amt' + s, dest: 'synE3Dest' + s }));
  [1, 2].forEach((c) => LIST.push({ id: 'synC' + c + 'Resp', ctl: c, amt: 'synC' + c + 'Amt', dest: 'synC' + c + 'Dest' }));

  const DEST_AMP = 17, DEST_DECAY = [14, 15], DEST_PARAM = 26, SRC_BEND = 3;
  const srcOf = (a) => +$('synC' + a.ctl + 'Src').value;
  const bipolar = (a) => !!a.lfo || (!!a.ctl && srcOf(a) === SRC_BEND);
  const optionText = (id) => { const s = $(id), o = s && s.options && s.options[s.selectedIndex]; return o ? o.textContent.replace(/ \*$/, '') : ''; };
  const sourceName = (a) => (a.lfo ? 'LFO ' + a.lfo : a.env ? 'Env 3' : srcOf(a) ? optionText('synC' + a.ctl + 'Src') : 'No source');
  const targetName = (a) => (+$(a.dest).value === 0 ? 'No target' : a.ctl && +$(a.dest).value === DEST_PARAM ? optionText('synC' + a.ctl + 'Par') : optionText(a.dest));
  /** Why a drawn curve does nothing right now; '' = it acts. */
  function idleReason(a) {
    if (a.ctl && !srcOf(a)) return 'no source chosen';
    const d = +$(a.dest).value;
    if (!d) return 'no target chosen';
    return DEST_DECAY.indexOf(d) >= 0 ? 'the decay targets do not use a curve' : '';
  }
  const linear = (bi) => [[0, bi ? -1 : 0, 0.5], [1, 1, 0.5]];
  const stored = (a) => CE().parse($(a.id).value);
  const points = (a) => stored(a) || linear(bipolar(a));

  // Ready-made start shapes; drawn on like any other curve.
  function preset(name, bi) {
    const lo = bi ? -1 : 0;
    if (name === 'Exp') return [[0, lo, 0.15], [1, 1, 0.5]];
    if (name === 'Log') return [[0, lo, 0.85], [1, 1, 0.5]];
    if (name === 'S') return [[0, lo, 0.15], [0.5, (lo + 1) / 2, 0.85], [1, 1, 0.5]];
    if (name === 'One-way') return [[0, 0, 0.5], [1, 1, 0.5]];
    return null;   // Linear: no curve
  }

  function store(a, text) {
    const el = $(a.id);
    if (text && text === CE().encode(linear(bipolar(a)))) text = '';
    if (el.value === text) { draw(); return; }
    el.value = text;
    el.dispatchEvent(new Event('change', { bubbles: true }));   // engine push and project cache
    refresh();
  }

  // ---- the symbol on the assignment and the dots on the tabs ----
  function symbolPath(pts) {
    let d = '';
    for (let k = 0; k <= 20; k++) d += (k ? 'L' : 'M') + (0.75 + k * 8.5 / 20).toFixed(2) + ' ' + (4.5 - CE().valueAt(pts, k / 20) * 3.75).toFixed(2);
    return d;
  }
  function symbolOf(a) {
    const box = $(a.amt) && $(a.amt).closest && $(a.amt).closest('.ctrl');
    if (!box) return null;
    let b = box.querySelector('.resp-btn');
    if (b) return b;
    b = document.createElement('button');
    b.type = 'button'; b.className = 'resp-btn';
    b.innerHTML = '<svg width="10" height="9" viewBox="0 0 10 9"><path d=""/></svg>';
    b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); if (open === a) close(); else show(a); });
    b.addEventListener('pointerdown', (e) => e.stopPropagation());
    box.classList.add('resp-host');
    box.appendChild(b);
    return b;
  }
  function dot(button, has) {
    if (button && button.classList) button.classList.toggle('resp-dot', has);
  }
  function markSymbols() {
    LIST.forEach((a) => {
      const b = symbolOf(a);
      if (!b) return;
      const custom = !!stored(a), why = idleReason(a), d = +$(a.dest).value;
      b.hidden = !custom && (d === 0 || DEST_DECAY.indexOf(d) >= 0);
      b.classList.toggle('custom', custom);
      b.classList.toggle('idle', custom && !!why);
      b.querySelector('path').setAttribute('d', symbolPath(points(a)));
      b.setAttribute('data-tooltip', 'Response Curve\n' + (custom ? 'Own curve' + (why ? ', without effect: ' + why : '') + '. Click to edit.'
        : 'Linear. Click to draw how ' + sourceName(a) + ' acts on this target.'));
    });
    const has = (f) => LIST.some((a) => f(a) && !!$(a.id).value);
    [1, 2, 3, 4].forEach((n) => dot(document.querySelector('#engLfoTabs > button[data-lfo="' + n + '"]'), has((a) => a.lfo === n)));
    dot(document.querySelector('#engEnvTabs > button[data-env="env3"]'), has((a) => a.env));
    dot(document.querySelector('#engUniTabs > button[data-uni="lfo"]'), has((a) => a.lfo));
    dot(document.querySelector('#engUniTabs > button[data-uni="env"]'), has((a) => a.env));
    dot(document.querySelector('#engUniTabs > button[data-uni="ctl"]'), has((a) => a.ctl));
  }

  // ---- the window ----
  let win = null, cv = null, editor = null, open = null, moved = null;
  const grid = () => ({ x: +$('lfoGridX').value || 8, y: +$('lfoGridY').value || 4, snap: $('lfoSnap').checked });
  const scale = () => (typeof uiScale === 'function' ? uiScale() : 1) || 1;

  function draw() {
    if (!open || !win) return;
    const s = CE().surface(cv);
    if (!s) return;
    const { g, r } = s, gr = grid(), pts = editor.points();
    CE().grid(g, r, gr.x, gr.y);
    g.beginPath(); CE().path(g, r, linear(bipolar(open)));
    g.setLineDash([4, 4]); g.strokeStyle = 'rgba(138,145,158,.8)'; g.lineWidth = 1; g.stroke(); g.setLineDash([]);
    const acc = getComputedStyle(win).getPropertyValue('--acc').trim() || '#3FD0A0';
    CE().path(g, r, pts); g.strokeStyle = acc; g.lineWidth = 2; g.stroke();
    CE().handles(g, r, pts, acc, editor.hover());
  }

  /** Title, axis labels and offered presets follow the assignment. */
  function label() {
    const a = open, why = idleReason(a), bi = bipolar(a);
    win.querySelector('.resp-title').textContent = sourceName(a) + ' → ' + targetName(a) + ' · Response';
    win.querySelector('.resp-x').textContent = sourceName(a);
    win.querySelector('.resp-x0').textContent = bi ? '−1' : '0';
    const amp = !a.ctl && +$(a.dest).value === DEST_AMP;
    win.querySelector('.resp-y1').textContent = amp ? 'full' : '+1';
    win.querySelector('.resp-y0').textContent = amp ? 'no dip' : '−1';
    const note = win.querySelector('.resp-note');
    note.textContent = why ? 'Without effect: ' + why : '';
    note.hidden = !why;
    win.querySelector('[data-preset="One-way"]').hidden = !bi;
  }

  function build() {
    win = document.createElement('div');
    win.className = 'resp-win'; win.hidden = true;
    win.setAttribute('role', 'dialog'); win.setAttribute('aria-label', 'Response curve');
    const opts = (id) => $(id).innerHTML;
    win.innerHTML = '<div class="resp-head" data-tooltip="Drag to move the window"><span class="resp-title"></span><button type="button" class="resp-close" aria-label="Close">×</button></div>'
      + '<div class="resp-body"><div class="resp-yaxis"><span class="resp-y1"></span><span>0</span><span class="resp-y0"></span></div>'
      + '<canvas data-tooltip="Response Curve&#10;Source left to right, output bottom to top; dashed = Linear. Drag the points, drag the small rings to bend, double click adds or removes a point, right click removes. Shift draws steps, Ctrl toggles Snap."></canvas>'
      + '<div class="resp-xaxis"><span class="resp-x0"></span><span class="resp-x"></span><span>+1</span></div></div>'
      + '<div class="resp-note" hidden></div>'
      + '<div class="resp-row">' + ['Linear', 'Exp', 'Log', 'S', 'One-way'].map((n) => '<button type="button" data-preset="' + n + '">' + n + '</button>').join('') + '</div>'
      + '<div class="resp-row"><span>Grid</span><select class="resp-gx">' + opts('lfoGridX') + '</select><span>×</span><select class="resp-gy">' + opts('lfoGridY') + '</select>'
      + '<button type="button" class="resp-snap">SNAP</button></div>';
    document.body.appendChild(win);
    cv = win.querySelector('canvas');
    editor = CE().attach(cv, { editable: () => !!open, points: () => points(open), key: () => open, commit: store, grid, draw });
    win.querySelector('.resp-close').addEventListener('click', close);
    Array.prototype.forEach.call(win.querySelectorAll('[data-preset]'), (b) => b.addEventListener('click', () => {
      const p = preset(b.dataset.preset, bipolar(open));
      store(open, p ? CE().encode(p) : '');
    }));
    // The grid settings are the ones of the LFO editor.
    const share = (id, value, prop) => { $(id)[prop] = value; $(id).dispatchEvent(new Event('change', { bubbles: true })); syncGrid(); draw(); };
    win.querySelector('.resp-gx').addEventListener('change', (e) => share('lfoGridX', e.target.value, 'value'));
    win.querySelector('.resp-gy').addEventListener('change', (e) => share('lfoGridY', e.target.value, 'value'));
    win.querySelector('.resp-snap').addEventListener('click', () => share('lfoSnap', !$('lfoSnap').checked, 'checked'));

    // Moving the window by its title line.
    const head = win.querySelector('.resp-head');
    let from = null;
    head.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target.closest('button')) return;
      e.preventDefault();
      const r = win.getBoundingClientRect();
      from = { dx: e.clientX - r.left, dy: e.clientY - r.top };
      head.setPointerCapture(e.pointerId);
    });
    head.addEventListener('pointermove', (e) => { if (from) { moved = true; place(e.clientX - from.dx, e.clientY - from.dy); } });
    const stop = () => { from = null; };
    head.addEventListener('pointerup', stop);
    head.addEventListener('pointercancel', stop);
  }

  function syncGrid() {
    win.querySelector('.resp-gx').value = $('lfoGridX').value;
    win.querySelector('.resp-gy').value = $('lfoGridY').value;
    win.querySelector('.resp-snap').classList.toggle('on', $('lfoSnap').checked);
  }

  /** Puts the window's top left corner there, kept inside the view. */
  function place(left, top) {
    const b = win.getBoundingClientRect(), k = scale();
    const w = b.width || win.offsetWidth * k, h = b.height || win.offsetHeight * k;
    win.style.left = clamp(left, 2, Math.max(2, window.innerWidth - w - 2)) + 'px';
    win.style.top = clamp(top, 2, Math.max(2, window.innerHeight - h - 2)) + 'px';
  }

  /** Start position: under the assignment's row, else above it, else beside it - above the keyboard in every case. */
  function startPosition(a) {
    const box = $(a.amt).closest('.ctrl'), r = box.getBoundingClientRect(), row = box.parentElement.getBoundingClientRect();
    const b = win.getBoundingClientRect(), w = b.width, h = b.height, gap = 6;
    const kb = $('engineKeyboard'), kr = kb && kb.getBoundingClientRect();
    const floor = kr && kr.height ? Math.min(window.innerHeight, kr.top) : window.innerHeight;
    if (r.bottom + gap + h <= floor) return place(r.left, r.bottom + gap);
    if (r.top - gap - h >= 0) return place(r.left, r.top - gap - h);
    const right = row.right + gap + w <= window.innerWidth;
    place(right ? row.right + gap : row.left - gap - w, Math.min(r.top - h / 2, floor - h - gap));
  }

  function show(a) {
    if (!win) build();
    open = a; moved = false;
    editor.reset();
    const card = $(a.amt).closest('.ev-card');
    win.style.setProperty('--acc', (card && getComputedStyle(card).getPropertyValue('--acc').trim()) || '#3FD0A0');
    win.hidden = false;
    syncGrid(); label();
    startPosition(a);
    draw();
  }
  function close() {
    if (!win || win.hidden) return;
    win.hidden = true; open = null; editor.reset();
  }

  function refresh() {
    if (!$('synL1RespA')) return;
    markSymbols();
    if (!open) return;
    const box = $(open.amt).closest('.ctrl');
    if (box && !box.getClientRects().length) { close(); return; }   // its tab is no longer shown
    label(); draw();
  }

  function init() {
    if (!$('synL1RespA') || !CE() || !document.addEventListener) return;
    LIST.forEach((a) => $(a.id).addEventListener('change', refresh));
    document.addEventListener('change', (e) => { if (e.target && /^syn(L\d(Dest|Shape)|E3Dest|C\d(Src|Dest|Par))/.test(e.target.id || '')) refresh(); });
    // A press outside closes the window; the assignment itself stays usable while it is open.
    document.addEventListener('pointerdown', (e) => {
      if (!open || win.contains(e.target)) return;
      const box = $(open.amt).closest('.ctrl');
      if (box && box.contains(e.target)) return;
      close();
    }, true);
    document.addEventListener('keydown', (e) => { if (open && e.key === 'Escape') { e.stopPropagation(); close(); } }, true);
    window.addEventListener('resize', () => { if (open) setTimeout(() => { if (open) { const r = win.getBoundingClientRect(); if (moved) place(r.left, r.top); else startPosition(open); draw(); } }, 50); });
    refresh();
  }

  window.responseCurves = { init, refresh, close, ids: LIST.map((a) => a.id) };
})();
