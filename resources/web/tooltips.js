// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
// Own tooltips for data-tooltip="Name&#10;Description". The native title attribute does not work inside the scaled
// canvas.
(function initTooltips() {
  const SHOW_DELAY_MS = 900;
  const OFFSET_X = 14;
  const OFFSET_Y = 18;
  const EDGE_PAD = 8;

  let el = null;
  let showTimer = null;
  let currentTarget = null;
  let buttonDown = false; // no tooltip while a mouse button is held (a drag in progress)
  let mouseX = 0, mouseY = 0;

  function ensureEl() {
    if (!el) {
      el = document.createElement('div');
      el.className = 'bssgroover-tooltip';
      document.body.appendChild(el);
    }
    return el;
  }

  // x/y are viewport (client) pixels — independent of --ui-scale. The tooltip's own
  // getBoundingClientRect() is the TRANSFORMED size. It is scaled from its top left corner (style.css), so left/top are
  // the visible corner on every side of the cursor.
  function position(x, y) {
    const tip = ensureEl();
    const vw = window.innerWidth, vh = window.innerHeight;
    // measure at the window corner: further right the box would be squeezed and wrap differently
    tip.style.left = '0px';
    tip.style.top = '0px';
    const rect = tip.getBoundingClientRect();
    let left = x + OFFSET_X;
    let top = y + OFFSET_Y;
    if (left + rect.width + EDGE_PAD > vw) left = x - rect.width - OFFSET_X;
    if (top + rect.height + EDGE_PAD > vh) top = y - rect.height - OFFSET_Y;
    tip.style.left = Math.max(EDGE_PAD, left) + 'px';
    tip.style.top = Math.max(EDGE_PAD, top) + 'px';
  }

  function show(target, x, y) {
    const text = target.getAttribute('data-tooltip');
    if (!text) return;
    const tip = ensureEl();
    tip.textContent = text;
    tip.style.display = 'block';
    position(x, y);
  }

  function hide() {
    if (el) el.style.display = 'none';
    clearTimeout(showTimer);
    currentTarget = null;
  }

  document.addEventListener('mouseover', (e) => {
    if (buttonDown) return;
    const target = e.target.closest('[data-tooltip]');
    if (!target || target === currentTarget) return;
    hide();
    currentTarget = target;
    mouseX = e.clientX;
    mouseY = e.clientY;
    showTimer = setTimeout(() => {
      if (currentTarget === target && !buttonDown) show(target, mouseX, mouseY);
    }, SHOW_DELAY_MS);
  });

  // The tooltip appears where the cursor is after the delay, not where it entered the control.
  document.addEventListener('mousemove', (e) => { mouseX = e.clientX; mouseY = e.clientY; }, { passive: true });

  document.addEventListener('mouseout', (e) => {
    const target = e.target.closest('[data-tooltip]');
    if (!target || target !== currentTarget) return;
    if (e.relatedTarget && target.contains(e.relatedTarget)) return;
    hide();
  });

  document.addEventListener('mousedown', hide, { capture: true });
  document.addEventListener('pointerdown', () => { buttonDown = true; hide(); }, { capture: true });
  const buttonUp = () => { buttonDown = false; };
  document.addEventListener('pointerup', buttonUp, { capture: true });
  document.addEventListener('pointercancel', buttonUp, { capture: true });
  window.addEventListener('blur', buttonUp);
  document.addEventListener('scroll', hide, { capture: true, passive: true });
})();
