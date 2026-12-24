// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
// =============================================================================
// ENGINE KEYBOARD — on-screen piano at the bottom of the Engine tab.
// Press and hold = the current synth sound sounds until the button is let go (neHoldNote / neReleaseNote, played
// like a MIDI key). Dragging across keys glides over them. 128..131 are beyond MIDI and hold like the others.
// Range: C0..B10 (MIDI 0..127 plus the rest of the C10 octave).
// =============================================================================
const EK_FIRST_MIDI = 0;
const EK_LAST_MIDI = 131;   // full C10 octave; 128..131 are beyond MIDI and only sound here
const EK_BLACK = new Set([1, 3, 6, 8, 10]);   // pitch classes of the black keys
const EK_NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

function ekNoteName(midi) {
  return EK_NOTE_NAMES[midi % 12] + Math.floor(midi / 12);
}

/** Builds the key elements into #engineKeyboard. Returns the number of keys created. */
function ekBuild() {
  const host = document.getElementById('engineKeyboard');
  if (!host) return 0;
  host.innerHTML = '';
  const whites = [];
  for (let m = EK_FIRST_MIDI; m <= EK_LAST_MIDI; m++) if (!EK_BLACK.has(m % 12)) whites.push(m);
  const whiteW = 100 / whites.length;   // percent of the width
  let n = 0;
  whites.forEach((m, i) => {
    const k = document.createElement('div');
    k.className = 'ek-key ek-white' + (m % 12 === 0 ? ' ek-c' : '');
    k.dataset.midi = String(m);
    k.style.left = (i * whiteW) + '%';
    k.style.width = whiteW + '%';
    k.dataset.tooltip = ekNoteName(m);
    if (m % 12 === 0) { const l = document.createElement('span'); l.className = 'ek-label'; l.textContent = ekNoteName(m); k.appendChild(l); }
    host.appendChild(k);
    n++;
  });
  for (let m = EK_FIRST_MIDI; m <= EK_LAST_MIDI; m++) {
    if (!EK_BLACK.has(m % 12)) continue;
    const left = whites.indexOf(m - 1);   // the white key to its left
    if (left < 0) continue;
    const k = document.createElement('div');
    k.className = 'ek-key ek-black';
    k.dataset.midi = String(m);
    k.style.left = ((left + 1) * whiteW - whiteW * 0.3) + '%';
    k.style.width = (whiteW * 0.6) + '%';
    k.dataset.tooltip = ekNoteName(m);
    host.appendChild(k);
    n++;
  }
  return n;
}

function ekKeyAt(target) {
  return (target && target.closest) ? target.closest('.ek-key') : null;
}

function ekInit() {
  const host = document.getElementById('engineKeyboard');
  if (!host || host._ekAttached) return;
  host._ekAttached = true;
  ekBuild();
  let down = false;
  let lastMidi = null;
  const press = (key) => {
    if (!key) return;
    const midi = parseInt(key.dataset.midi, 10);
    if (midi === lastMidi) return;
    lastMidi = midi;
    host.querySelectorAll('.ek-key.ek-down').forEach(e => e.classList.remove('ek-down'));
    key.classList.add('ek-down');
    if (typeof neHoldNote === 'function') neHoldNote(midi);
  };
  const release = () => {
    down = false; lastMidi = null;
    if (typeof neReleaseNote === 'function') neReleaseNote();
    host.querySelectorAll('.ek-key.ek-down').forEach(e => e.classList.remove('ek-down'));
  };
  host.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    down = true;
    if (host.setPointerCapture && e.pointerId !== undefined) { try { host.setPointerCapture(e.pointerId); } catch (_) {} }
    press(ekKeyAt(document.elementFromPoint ? document.elementFromPoint(e.clientX, e.clientY) : e.target) || ekKeyAt(e.target));
  });
  host.addEventListener('pointermove', (e) => {
    if (!down) return;
    press(ekKeyAt(document.elementFromPoint ? document.elementFromPoint(e.clientX, e.clientY) : e.target));
  });
  host.addEventListener('pointerup', release);
  host.addEventListener('pointercancel', release);
  host.addEventListener('lostpointercapture', release);
  // a window that loses the focus gets no pointerup: the note must not hang
  if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('blur', release);
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ekInit);
  else ekInit();
}
