// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
// 1. fitToViewport: scales the fixed 1440x810 canvas (.app) to the window with --ui-scale.
// 2. Own popup for <select> elements: the native popup is positioned wrongly inside the scaled canvas.
(function () {
  'use strict';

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

  let open = null; // { list, selectEl }

  function closePopup() {
    if (!open) return;
    open.list.remove();
    open.selectEl.classList.remove('custom-select-open');
    open = null;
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
    list.style.minWidth = (rect.width / scale) + 'px';
    list.style.transform = 'scale(' + scale + ')';
    list.style.transformOrigin = 'top left';

    Array.from(selectEl.options).forEach((opt) => {
      if (opt.hidden) return;   // entries the interface hides are not offered in the list
      const item = document.createElement('div');
      item.className = 'custom-select-item' + (opt.disabled ? ' disabled' : '') + (opt.value === selectEl.value ? ' selected' : '');
      item.textContent = opt.text;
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
      list.appendChild(item);
    });

    document.body.appendChild(list);

    let lr = list.getBoundingClientRect();
    if (lr.bottom > window.innerHeight) {
      list.style.top = 'auto';
      list.style.bottom = (window.innerHeight - rect.top) + 'px';
      list.style.transformOrigin = 'bottom left';
      lr = list.getBoundingClientRect();
    }
    if (lr.right > window.innerWidth) {
      list.style.left = (rect.left - (lr.right - window.innerWidth + 8)) + 'px';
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
