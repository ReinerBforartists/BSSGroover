// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
'use strict';
// Shortcut and gesture overview of the active tab ("?" button, "?" or F1).

const HOTKEY_SHEETS = {
  sequencer: [
    ['Click empty grid', 'Add a note (snapped to the Snap grid)'],
    ['Ctrl+drag', 'Paint notes; starting on a note erases'],
    ['Drag a note', 'Move it (time and pitch); right edge changes length'],
    ['Drag empty area', 'Rectangle-select; Shift toggles'],
    ['Right-drag', 'Erase every note swept over'],
    ['Delete / Backspace', 'Delete the selection'],
    ['Arrow keys', 'Nudge the selection (grid step / semitone)'],
    ['Ctrl+C / X / V', 'Copy, cut, paste at the playhead'],
    ['Ctrl+A / Alt+A / Ctrl+I', 'Select all / none / invert'],
    ['Ctrl+Z / Ctrl+Y', 'Undo / redo'],
    ['Ctrl+wheel', 'Zoom the piano roll at the cursor'],
    ['Wheel / Alt+wheel', 'Scroll / zoom the pitch range'],
    ['Middle-drag', 'Pan the piano roll'],
    ['F', 'Fit (back to 100%)'],
    ['Tab', 'Show / hide the sidebar'],
    ['Velocity lane', 'Drag a head to change velocity; Ctrl+drag paints']
  ],
  song: [
    ['Drag a chip', 'Insert the block on the timeline (later clips move right)'],
    ['Click a chip', 'Select the block (also the evolution start block)'],
    ['Drag a clip', 'Move it; Shift+drag duplicates'],
    ['Double-click a clip', 'Open its block in the Note Editor tab'],
    ['Right-click a clip', 'Delete it (all selected clips if it is selected)'],
    ['Right-drag over clips', 'Delete every clip swept over'],
    ['Drag on the empty lane', 'Rubber-band select; Shift adds, Ctrl toggles'],
    ['Delete / Backspace', 'Delete the selected clips'],
    ['Ctrl+A / Alt+A / Ctrl+I', 'Select all / none / invert'],
    ['Ctrl+Z / Ctrl+Y', 'Undo / redo'],
    ['Drag on the ruler', 'Set the loop range'],
    ['Right-click the ruler', 'Clear the loop range'],
    ['Ctrl+wheel', 'Zoom the timeline']
  ],
  synth: [
    ['Ctrl+Z / Ctrl+Y', 'Undo / redo'],
    ['Click / drag keys', 'Audition the sound (C0..B10)'],
    ['Drag a knob', 'Change the value; Shift = fine'],
    ['Wheel over a knob', 'One step; Shift = ten steps'],
    ['Double-click a knob / click its value', 'Type an exact number'],
    ['Ctrl or Shift + click', 'Reset to the default']
  ],
  howto: [['?  or  F1', 'Show / hide this sheet']]
};

function hotkeysRender() {
  const panel = document.getElementById('hotkeysPanel');
  if (!panel) return;
  const sec = (typeof currentSection !== 'undefined') ? currentSection : 'sequencer';
  const rows = HOTKEY_SHEETS[sec] || HOTKEY_SHEETS.sequencer;
  const title = { sequencer: 'Note Editor tab', song: 'Song tab', synth: 'Engine tab', howto: 'How To' }[sec] || 'Shortcuts';
  panel.innerHTML = '<div class="hotkeys-title">Shortcuts · ' + title + '</div>' +
    rows.concat([['Space', 'Play / stop']]).map(r => '<div class="hotkeys-row"><span class="hotkeys-key">' + r[0] + '</span><span>' + r[1] + '</span></div>').join('');
}

function hotkeysToggle(force) {
  const panel = document.getElementById('hotkeysPanel');
  if (!panel) return;
  const show = (force === undefined) ? panel.hidden : !!force;
  if (show) hotkeysRender();
  panel.hidden = !show;
}

// The How To section "Shortcuts" shows the same lists.
(function fillHowtoKeys() {
  const el = document.getElementById('howtoKeys');
  if (!el) return;
  el.innerHTML = [['sequencer', 'Note Editor'], ['song', 'Song'], ['synth', 'Engine']].map(([k, title]) =>
    '<p><b>' + title + '</b></p><ul>' + HOTKEY_SHEETS[k].map(r => '<li><b>' + r[0] + '</b> — ' + r[1] + '</li>').join('') + '</ul>').join('') +
    '<p><b>Everywhere</b></p><ul><li><b>Space</b> — play / stop</li></ul>';
})();

(function initHotkeys() {
  const btn = document.getElementById('helpBtn');
  if (btn) btn.addEventListener('click', () => hotkeysToggle());
  document.addEventListener('keydown', (e) => {
    const t = e.target, tag = t && t.tagName;
    if (e.key === 'Escape') { hotkeysToggle(false); return; }
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    if (e.key === 'F1' || e.key === '?') { e.preventDefault(); hotkeysToggle(); }
  });
  document.addEventListener('click', (e) => {
    const panel = document.getElementById('hotkeysPanel');
    if (panel && !panel.hidden && !panel.contains(e.target) && e.target.id !== 'helpBtn') panel.hidden = true;
  });
})();
