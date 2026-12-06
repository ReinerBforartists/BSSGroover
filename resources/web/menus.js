// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
// Toolbar dropdown menus: a click opens or closes one, hovering another button switches, a click outside closes.

const toolbarMenus = [];

function closeAllToolbarMenus() {
  toolbarMenus.forEach(m => {
    if (m.closeTimer) { clearTimeout(m.closeTimer); m.closeTimer = null; }
    m.menu.style.display = 'none';
  });
}

/**
 * Registers a toolbar menu (button + dropdown panel).
 * btnId/menuId: IDs of the button and the panel (the panel starts with inline display:none).
 * onOpen: optional callback BEFORE opening (e.g. to refresh the content).
 */
function registerToolbarMenu(btnId, menuId, onOpen) {
  const btn = document.getElementById(btnId);
  const menu = document.getElementById(menuId);
  if (!btn || !menu) return null;
  const wrap = (typeof btn.closest === 'function' && btn.closest('.palette-add-buttons')) || btn.parentElement;
  const entry = { btn, menu, wrap, closeTimer: null };
  toolbarMenus.push(entry);

  const openThis = () => {
    closeAllToolbarMenus();
    if (onOpen) onOpen();
    menu.style.display = 'block';
  };

  btn.addEventListener('click', (e) => {
    if (e && e.stopPropagation) e.stopPropagation();
    const wasOpen = menu.style.display !== 'none';
    if (wasOpen) closeAllToolbarMenus(); else openThis();
  });
  btn.addEventListener('mouseenter', () => {
    if (menu.style.display !== 'none') return;
    const anotherOpen = toolbarMenus.some(m => m !== entry && m.menu.style.display !== 'none');
    if (anotherOpen) openThis();
  });
  wrap.addEventListener('mouseleave', () => {
    entry.closeTimer = setTimeout(() => { menu.style.display = 'none'; entry.closeTimer = null; }, 200);
  });
  wrap.addEventListener('mouseenter', () => {
    if (entry.closeTimer) { clearTimeout(entry.closeTimer); entry.closeTimer = null; }
  });

  return entry;
}

// A click outside all menu wraps closes everything.
if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
  document.addEventListener('click', (e) => {
    const insideAny = toolbarMenus.some(m => m.wrap && typeof m.wrap.contains === 'function' && m.wrap.contains(e.target));
    if (!insideAny) closeAllToolbarMenus();
  });
}
