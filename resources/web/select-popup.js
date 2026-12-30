// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
// 1. fitToViewport: scales the fixed 1440x810 canvas (.app) to the window with --ui-scale.
// 2. Own popup for <select> elements: the native popup is positioned wrongly inside the scaled canvas.
(function () {
  'use strict';

  // Lists of names are offered in alphabetical order (inside each category of a grouped list). Lists of values - numbers,
  // note lengths, note names - keep their order by value, and the "nothing" entry (title, dash, Off, Free) stays on top.
  // The options themselves are moved, so the popup and the mouse wheel step through the same order.
  const PINNED = /^(—|--|off\b|none\b|free$)/i;
  const VALUE = /^(\d|[A-G]#?$)/;
  const byName = new Intl.Collator("en", { numeric: true }).compare;
  window.sortSelect = function (sel) {
    if (sel.hasAttribute && sel.hasAttribute("data-keeporder")) return;   // a list in its own order (chords by pitch)
    const selected = sel.options[sel.selectedIndex];
    [sel].concat(Array.from(sel.querySelectorAll("optgroup"))).forEach((box) => {
      const names = Array.from(box.children).filter((o) => o.tagName === "OPTION" && o.value !== "" && !PINNED.test(o.text));
      if (names.every((o) => VALUE.test(o.text))) return;
      const sorted = names.slice().sort((a, b) => byName(a.text, b.text));
      if (sorted.every((o, i) => o === names[i])) return;
      const places = names.map((o) => { const mark = document.createComment(""); o.replaceWith(mark); return mark; });
      sorted.forEach((o, i) => places[i].replaceWith(o));
    });
    if (selected) selected.selected = true;
  };

  function currentViewportScale() {
    // min(): a window that is not exactly 16:9 never clips the right or bottom edge.
    return Math.min(window.innerWidth / 1440, window.innerHeight / 810);
  }
  function fitToViewport() {
    const de = document.documentElement;
    if (de && de.style && de.style.setProperty) de.style.setProperty('--ui-scale', String(currentViewportScale()));
  }
  if (typeof window.addEventListener !== 'function') return;   // not a browser (test harness)
  window.addEventListener('resize', fitToViewport);
  // Also follow the viewport without relying on window resize events (a host drag-resize may not deliver them).
  if (typeof ResizeObserver === 'function' && document.documentElement) new ResizeObserver(fitToViewport).observe(document.documentElement);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', fitToViewport);
  fitToViewport();
  window.fitToViewport = fitToViewport;

  function currentUIScale() {
    const de = document.documentElement;
    return (de && de.style && de.style.getPropertyValue) ? (parseFloat(de.style.getPropertyValue('--ui-scale')) || 1) : 1;
  }

  // Pointer geometry inside the scaled canvas: getBoundingClientRect()/clientX are in screen pixels, layout is in canvas (CSS) pixels.
  // uiRect(el) and uiX(e)/uiY(e) return canvas pixels, so existing hit-test code keeps working at every --ui-scale.
  window.uiScale = currentUIScale;
  window.uiRect = function (el) {
    const r = el.getBoundingClientRect(), s = currentUIScale();
    return { left: r.left / s, top: r.top / s, right: r.right / s, bottom: r.bottom / s, width: r.width / s, height: r.height / s, x: r.left / s, y: r.top / s };
  };
  window.uiX = function (e) { return e.clientX / currentUIScale(); };
  window.uiY = function (e) { return e.clientY / currentUIScale(); };

  // Curve shapes of the oscillator waves (lists with class ev-wave), keyed by option value, drawn in a 36 x 16 box.
  // The popup shows them beside the names, the closed box through the style rules built here.
  const pulse = (duty) => 'M3 13 H6 V3 H' + (6 + 24 * duty) + ' V13 H33';
  const WAVE_ICONS = {
    0: 'M3 8 C7 0 14 0 18 8 S29 16 33 8',                                          // sine
    1: 'M3 13 L33 3',                                                              // saw
    2: 'M3 3 H18 V13 H33',                                                         // square
    3: 'M3 8 L10 3 L25 13 L33 8',                                                  // triangle
    4: 'M3 13 V3 H7 V13 H13 V3 H22 V13 H26 V3 H33 V13',                            // PWM pulse
    5: 'M3 11 C9 1 14 1 18 9 S27 15 33 7 M3 14 L10 7 L18 14 L26 9 L33 13',         // wavetable
    6: pulse(0.35), 10: pulse(0.25), 7: pulse(0.15),
    8: 'M3 8 L5 3 L7 13 L9 5 L11 11 L13 2 L15 12 L17 6 L19 14 L21 4 L23 10 L25 3 L27 13 L29 7 L31 11 L33 6',   // white noise
    9: 'M3 9 L6 5 L8 8 L11 3 L13 7 L16 6 L19 12 L21 9 L24 13 L27 8 L30 10 L33 7',  // pink noise
    11: 'M3 6 H7 V12 H11 V3 H15 V9 H19 V14 H23 V5 H27 V11 H33',                    // pitch noise
    12: 'M3 8 L5 6 L7 10 L9 8 M13 8 L15 3 L17 13 L19 3 L21 13 L23 8 M27 8 L29 6 L31 10 L33 8'                  // texture
  };
  // one colour per family: basic shapes, pulses, noises, special waves
  const WAVE_COLORS = { 0: '#4DD8C8', 1: '#4DD8C8', 2: '#4DD8C8', 3: '#4DD8C8', 4: '#42A5F5', 6: '#42A5F5', 7: '#42A5F5', 10: '#42A5F5',
    8: '#B9A6FF', 9: '#B9A6FF', 11: '#B9A6FF', 5: '#D9DE5A', 12: '#D9DE5A' };
  const waveSvg = (v) => '<svg xmlns="http://www.w3.org/2000/svg" width="36" height="16" viewBox="0 0 36 16"><path d="' + WAVE_ICONS[v] +
    '" fill="none" stroke="' + WAVE_COLORS[v] + '" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"/></svg>';
  if (document.head && document.createElement) {
    const rules = document.createElement('style');
    rules.textContent = Object.keys(WAVE_ICONS).map((v) => '.ev-oschead select.ev-wave:has(option[value="' + v + '"]:checked) { background-image:url("data:image/svg+xml,' +
      encodeURIComponent(waveSvg(v)) + '"); }').join('\n');
    document.head.appendChild(rules);
  }

  let open = null; // { list, selectEl }

  function closePopup() {
    if (!open) return;
    open.list.remove();
    open.selectEl.classList.remove('custom-select-open');
    open = null;
  }

  // The list takes all the room the viewport offers in its direction and splits the entries into columns while they still
  // do not fit - column by column, like a catalogue. POPUP_MAX_COLS is the break-away: a very long list (the preset library
  // has hundreds of entries) stays one column and scrolls instead of turning into a wall of columns.
  const POPUP_MAX_COLS = 4;

  function buildPopupColumns(list, items, cols, colW) {
    list.textContent = '';   // the entry nodes stay alive with their click handlers
    const per = Math.ceil(items.length / cols);
    const columns = [];
    for (let c = 0; c < cols; c++) columns.push(items.slice(c * per, (c + 1) * per));
    appendPopupColumns(list, columns, colW);
  }

  function appendPopupColumns(list, columns, colW) {
    columns.forEach((entries) => {
      const col = document.createElement('div');
      col.className = 'custom-select-col';
      col.style.minWidth = colW + 'px';   // every column is as wide as the widest entry of the whole list
      entries.forEach((it) => col.appendChild(it));
      list.appendChild(col);
    });
  }

  function openPopupFor(selectEl) {
    if (selectEl.disabled) return;
    if (open && open.selectEl === selectEl) { closePopup(); return; }
    closePopup();

    const scale = currentUIScale();
    const rect = selectEl.getBoundingClientRect();
    const list = document.createElement('div');
    list.className = 'custom-select-list';
    list.style.left = rect.left + 'px';
    list.style.top = rect.bottom + 'px';
    list.style.transform = 'scale(' + scale + ')';
    list.style.transformOrigin = 'top left';

    window.sortSelect(selectEl);
    const items = [];
    const groups = [];   // a list with categories: heading and entries of each one
    let group = null;
    let waveGroup = null;
    Array.from(selectEl.options).forEach((opt) => {
      if (opt.hidden) return;   // entries the interface hides are not offered in the list
      const parent = opt.parentElement;
      if (parent && parent.tagName === 'OPTGROUP' && parent !== group) {   // category heading, not clickable
        group = parent;
        if (parent.label) {   // a group without a name has no heading
          const head = document.createElement('div');
          head.className = 'custom-select-group';
          head.textContent = parent.label;
          items.push(head);
          groups.push([head]);
          list.appendChild(head);
        }
      }
      const item = document.createElement('div');
      item.className = 'custom-select-item' + (opt.disabled ? ' disabled' : '') + (opt.value === selectEl.value ? ' selected' : '');
      item.textContent = opt.text;
      if (selectEl.classList.contains('ev-wave') && WAVE_ICONS[opt.value]) {
        item.classList.add('wave');
        if (parent !== waveGroup) { if (waveGroup) item.classList.add('sep'); waveGroup = parent; }   // a line between the families
        item.insertAdjacentHTML('afterbegin', waveSvg(opt.value));
      }
      if (opt.dataset && opt.dataset.user) item.classList.add('own');   // the user's own preset or sound
      if (opt.disabled && opt.dataset && opt.dataset.fxSave) item.classList.add('idle');   // nothing to save
      if (!opt.disabled) {
        item.addEventListener('click', () => {
          if (selectEl.value !== opt.value) {
            selectEl.value = opt.value;
            selectEl.dispatchEvent(new Event('input', { bubbles: true }));
            selectEl.dispatchEvent(new Event('change', { bubbles: true }));
          }
          closePopup();
        });
      }
      items.push(item);
      if (groups.length) groups[groups.length - 1].push(item);
      list.appendChild(item);
    });

    // Grouped lists stand side by side, one column per group. data-onecolumn keeps one column with headings - needed when
    // entries stand outside of any group (the factory presets of an effect): the columns would leave them out.
    const asColumns = groups.length > 0 && !(selectEl.dataset && selectEl.dataset.onecolumn);

    document.body.appendChild(list);
    if (!items.length) { list.remove(); return; }   // an empty select opens nothing instead of an empty box

    // --- room and columns -------------------------------------------------
    // Everything is measured in canvas pixels: the list is scaled by --ui-scale, its left/top are screen pixels.
    list.style.maxHeight = 'none';   // measure unhindered - style.css only carries a fallback cap
    list.style.minWidth = '0px';     // the entries decide the column width, not the width of the select
    const n = items.length;
    const itemH = items[0].offsetHeight || 1;
    const colW = Math.max.apply(null, items.map((it) => it.offsetWidth));
    const chrome = Math.max(0, list.offsetHeight - n * itemH);   // padding + border of the list
    const roomDown = (window.innerHeight - rect.bottom) / scale;
    const roomUp = rect.top / scale;
    const rows = asColumns ? Math.max.apply(null, groups.map((g) => g.length)) : 0;
    const heightOf = (c) => (rows || Math.ceil(n / c)) * itemH + chrome;

    const room = Math.max(roomDown, roomUp);
    // Columns may help only when the maximum number of them fits into that room. A list of hundreds of entries (the
    // sound library) stays one narrow column and scrolls: four columns of it would be wide and still not fit.
    const canSplit = !asColumns && heightOf(POPUP_MAX_COLS) <= room;

    let cols = 1;
    while (canSplit && cols < POPUP_MAX_COLS && heightOf(cols) > room) cols++;

    // opens downwards as before; upwards when the entries do not fit below and above has the better of it
    const flip = heightOf(cols) > roomDown && (heightOf(cols) <= roomUp || roomUp > roomDown);
    if (flip) {
      list.style.top = 'auto';
      list.style.bottom = (window.innerHeight - rect.top) + 'px';
      list.style.transformOrigin = 'bottom left';
    }

    list.style.minWidth = (rect.width / scale) + 'px';
    if (asColumns) { list.classList.add('multi', 'grouped'); list.textContent = ''; appendPopupColumns(list, groups, colW); }
    else if (cols > 1) { list.classList.add('multi'); buildPopupColumns(list, items, cols, colW); }
    list.style.maxHeight = Math.max(80, (flip ? roomUp : roomDown)) + 'px';

    // safety net for font metrics and rounding: a column that still overflows costs one more column
    let guard = 0;
    while (canSplit && cols < POPUP_MAX_COLS && guard++ < POPUP_MAX_COLS && list.scrollHeight > list.clientHeight + 1) {
      cols++; buildPopupColumns(list, items, cols, colW);
    }

    let lr = list.getBoundingClientRect();
    if (lr.right > window.innerWidth) {
      list.style.left = Math.max(4, rect.left - (lr.right - window.innerWidth + 8)) + 'px';
    }
    selectEl.classList.add('custom-select-open');
    open = { list, selectEl };
  }

  document.addEventListener('mousedown', (e) => {
    const sel = e.target && e.target.closest ? e.target.closest('select') : null;
    if (!sel || e.button !== 0) return;
    e.preventDefault();
    sel.focus();
    openPopupFor(sel);
  }, true);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { closePopup(); return; }
    const sel = e.target;
    if (!sel || sel.tagName !== 'SELECT') return;
    const opens = e.key === 'Enter' || e.key === ' ' || e.key === 'F4' ||
      ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && e.altKey);
    if (!opens) return;
    e.preventDefault();
    openPopupFor(sel);
  }, true);

  document.addEventListener('click', (e) => {
    if (!open) return;
    if (e.target === open.selectEl || open.list.contains(e.target)) return;
    closePopup();
  });
  window.addEventListener('resize', closePopup);
  document.addEventListener('scroll', (e) => { if (open && e.target && (e.target === open.list || (open.list.contains && open.list.contains(e.target)))) return; closePopup(); }, true);
})();

// Diagnostics: Ctrl+Shift+D shows the viewport numbers the scaling is computed from (for window-size problems in the plugin).
(function () {
  if (typeof document === 'undefined' || typeof document.addEventListener !== 'function') return;
  let box = null, timer = null;
  function line() {
    const app = document.querySelector('.app'), r = app ? app.getBoundingClientRect() : null;
    const de = document.documentElement, vv = window.visualViewport;
    return 'inner ' + innerWidth + 'x' + innerHeight + ' | outer ' + outerWidth + 'x' + outerHeight + ' | docEl ' + de.clientWidth + 'x' + de.clientHeight +
      (vv ? ' | vv ' + Math.round(vv.width) + 'x' + Math.round(vv.height) + ' s' + vv.scale : '') + ' | dpr ' + devicePixelRatio +
      ' | --ui-scale ' + (parseFloat(de.style.getPropertyValue('--ui-scale')) || '-').toString().slice(0, 6) +
      (r ? ' | .app ' + Math.round(r.width) + 'x' + Math.round(r.height) + ' bottom ' + Math.round(r.bottom) : '');
  }
  document.addEventListener('keydown', (e) => {
    if (!(e.ctrlKey && e.shiftKey && (e.key === 'D' || e.key === 'd'))) return;
    e.preventDefault();
    if (box) { box.remove(); box = null; clearInterval(timer); return; }
    box = document.createElement('div');
    box.style.cssText = 'position:fixed;left:0;bottom:0;z-index:99999;background:#000c;color:#0f0;font:11px monospace;padding:3px 6px;pointer-events:none;';
    document.body.appendChild(box);
    const upd = () => { box.textContent = line(); };
    upd(); timer = setInterval(upd, 250);
  });
})();
