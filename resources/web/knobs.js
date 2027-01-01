// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
// Rotary knobs built on <input type="range">. The range input
// stays the data store and fires 'input' / 'change'; window.knobRefresh redraws a control after its value was set
// by code, window.synthFmt formats values.
// Drag = change (Shift = fine), click on the value = type it, wheel = step, Ctrl or Shift click = default.

/** "2.5 s" -> 2500 (ms formatter writes seconds above 1000 ms); "950 Hz" -> 950; "Off" -> 0. */
function knobParseNumber(str) {
  const s = String(str).trim();
  if (/^off$/i.test(s)) return 0;
  let n = parseFloat(s.replace(',', '.'));
  if (isNaN(n)) return NaN;
  if (/\d\s*s$/i.test(s) && !/ms$/i.test(s)) n *= 1000;
  if (/khz$/i.test(s)) n *= 1000;
  return n;
}

/** Default of a control. Engine controls: the value of the selected sound preset (preset over SYNTH_BASE, as
 *  applySynthPreset does it, so e.g. a gate pattern resets to its effective length).
 *  Everything else, or no preset selected: the value attribute in index.html. */
function knobDefault(slider) {
  const sel = document.getElementById('synthPresetSelect');
  if (sel && sel.value && typeof SYNTH_PRESETS !== 'undefined' && SYNTH_PRESETS[sel.value] && slider.id in SYNTH_BASE) {
    const p = SYNTH_PRESETS[sel.value];
    const eff = typeof migrateGateSteps === 'function' ? Object.assign({}, SYNTH_BASE, migrateGateSteps(p)) : p;
    return parseFloat(slider.id in eff ? eff[slider.id] : SYNTH_BASE[slider.id]);
  }
  return parseFloat(slider.defaultValue);
}

/** Ctrl or Shift click: back to the default. */
function knobResetToDefault(slider) {
  const def = knobDefault(slider);
  if (slider.disabled || isNaN(def) || +slider.value === def) return;
  slider.value = def;
  slider.dispatchEvent(new Event('input'));
  slider.dispatchEvent(new Event('change'));
}

/** Turns every range input into a control: a rotary knob inside a .ctrl box, otherwise it stays a plain slider. */
function initKnobs() {
  document.querySelectorAll('input[type="range"]').forEach(slider => {
    const ctrlBox = slider.closest('.ctrl');
    if (ctrlBox) { initRotaryKnob(slider, ctrlBox); return; }
    slider.addEventListener('pointerdown', (e) => {   // plain slider: Ctrl or Shift click = default
      if (e.button !== 0 || !(e.ctrlKey || e.metaKey || e.shiftKey)) return;
      e.preventDefault();
      knobResetToDefault(slider);
    });
  });
}

// Display text and upper bound of a knob: percent values, "Off" at 0, note lengths limited by the phrase length.
const KNOB_PCT = ['density', 'variation', 'courseAmt', 'chaos', 'slideAmt', 'neRndAmount', 'evoMutation', 'evoDrift', 'evoGrip', 'octaveDriftEvo', 'evoChaos'];
const KNOB_OFFABLE = ['chaos', 'slideAmt', 'evoChaos', 'octaveDriftEvo'];
function knobFormat(slider, v) {
  const f = window.synthFmt && window.synthFmt[slider.id];
  if (f) return f(v);
  if (slider.id === 'masterVol') return v + ' %';
  if (KNOB_OFFABLE.indexOf(slider.id) >= 0 && +v === 0) return 'Off';
  return KNOB_PCT.indexOf(slider.id) >= 0 ? v + '%' : String(v);
}
/** A numeric attribute of a slider, or the fallback if it is not set. 0 is a value like any other. */
function knobAttr(text, fallback) {
  const n = parseFloat(text);
  return isNaN(n) ? fallback : n;
}
function knobMax(slider) {
  const max = knobAttr(slider.max, 100);
  if (slider.id === 'phraseLen') {   // the pattern can be as long as the open block (never below the current value)
    const b = (typeof findOpenBlock === 'function') ? findOpenBlock() : null;
    return Math.max(32, +slider.value || 0, b && b.steps ? b.steps.length : 0);
  }
  if (slider.id === 'minNoteLen' || slider.id === 'maxNoteLen') {
    const pl = document.getElementById('phraseLen');
    return Math.min(max, (pl && parseInt(pl.value)) || 16);
  }
  return max;
}

/** Travel position (0..1) <-> value. Wide ranges (Engine times, Hz, cents; the pattern length) are cubic: fine steps
 *  near 0 (or near the centre of a +/- range), coarse ones towards the far end. */
function knobTravel(slider) {
  const min = parseFloat(slider.min) || 0;
  const wide = slider.id === 'phraseLen' || (!!slider.closest('#synthPanel') && knobAttr(slider.max, 100) - min >= 1000);
  const toPos = (v) => {
    const max = knobMax(slider);
    if (!wide) return (v - min) / ((max - min) || 1);
    if (min < 0) return 0.5 + 0.5 * Math.cbrt(v < 0 ? -v / min : v / max);
    return Math.cbrt(Math.max(0, v - min) / (max - min));
  };
  const toValue = (p) => {
    const max = knobMax(slider), q = Math.min(1, Math.max(0, p));
    if (!wide) return min + q * (max - min);
    if (min < 0) { const c = 2 * q - 1; return c < 0 ? -min * c * c * c : max * c * c * c; }
    return min + q * q * q * (max - min);
  };
  return { wide, toPos, toValue };
}

/** Sets the slider to the nearest step within its range and fires 'input'. False if the value did not change. */
function knobSet(slider, v) {
  const min = parseFloat(slider.min) || 0;
  const step = parseFloat(slider.step) || 1;
  const n = Math.min(knobMax(slider), Math.max(min, Math.round(v / step) * step));
  if (+slider.value === n) return false;
  slider.value = n;
  slider.dispatchEvent(new Event('input'));
  return true;
}

/** Applies a typed value. It is in display units (0.80, 950 Hz, 2.5 s): the step whose display is closest wins. */
function knobCommitTyped(slider, text) {
  const typed = knobParseNumber(text);
  if (isNaN(typed)) return;
  const min = parseFloat(slider.min) || 0;
  const step = parseFloat(slider.step) || 1;
  let best = null, bestD = Infinity;
  // a slider with millions of steps is searched in the steps of its wheel
  const grid = (knobMax(slider) - min) / step > 1e6 ? parseFloat(slider.dataset.wheel) || step : step;
  for (let v = min; v <= knobMax(slider) + 1e-9; v += grid) {
    const n = knobParseNumber(knobFormat(slider, v));
    if (isNaN(n)) continue;
    const d = Math.abs(n - typed);
    if (d < bestD || (d === bestD && Math.abs(v - typed) < Math.abs(best - typed))) { bestD = d; best = v; }
  }
  knobSet(slider, best === null ? typed : best);
  slider.dispatchEvent(new Event('change'));
}

/** Returns a function that opens an edit box on the value of a knob; its .active() tells whether it is open. */
function knobEditor(slider, ctrlBox, valSpan) {
  let editing = null;
  const open = () => {
    if (editing || ctrlBox.classList.contains('locked')) return;
    const inp = document.createElement('input');
    inp.type = 'text'; inp.className = 'ev-edit'; inp.spellcheck = false;
    inp.value = knobFormat(slider, slider.value);
    editing = inp;
    ctrlBox.appendChild(inp);
    // The edit box sits exactly on the value it replaces.
    if (valSpan) {
      inp.style.top = (valSpan.offsetTop + (valSpan.offsetHeight - inp.offsetHeight) / 2) + 'px';
      inp.style.left = (valSpan.offsetLeft + (valSpan.offsetWidth - inp.offsetWidth) / 2) + 'px';
    }
    inp.focus(); inp.select();
    const done = (apply) => {
      if (editing !== inp) return;
      editing = null;
      const text = inp.value;
      inp.remove();
      if (apply) knobCommitTyped(slider, text);
    };
    inp.addEventListener('keydown', (ev) => {
      ev.stopPropagation();
      if (ev.key === 'Enter') done(true); else if (ev.key === 'Escape') done(false);
    });
    inp.addEventListener('blur', () => done(true));
  };
  open.active = () => !!editing;
  return open;
}

/** Dragging a knob: up or right = more, Shift = fine; a Shift click without movement resets. */
function knobAttachDrag(slider, ctrlBox, knob, travelMap, editor) {
  const { wide, toPos, toValue } = travelMap;
  const step = parseFloat(slider.step) || 1;
  let drag = null;
  knob.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || editor.active()) return;
    e.preventDefault();
    if (e.ctrlKey || e.metaKey) { knobResetToDefault(slider); return; }
    drag = { x: e.clientX, y: e.clientY, v: +slider.value, changed: false, shift: e.shiftKey, moved: false };
    try { knob.setPointerCapture(e.pointerId); } catch (_) {}
    ctrlBox.classList.add('active');
    document.body.classList.add('knob-dragging');
  });
  knob.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const scale = (typeof uiScale === 'function') ? uiScale() : 1;
    const travel = ((drag.y - e.clientY) + (e.clientX - drag.x)) / scale;
    // A Shift press only becomes a (fine) drag after 4 px; without that it is a Shift+click = reset.
    if (Math.abs(e.clientX - drag.x) >= 4 || Math.abs(e.clientY - drag.y) >= 4) drag.moved = true;
    if (drag.shift && !drag.moved) return;
    // Wide ranges with Shift: one step per 2 px, so every single value can be reached.
    let target = (wide && e.shiftKey) ? drag.v + Math.round(travel / 2) * step
      : toValue(toPos(drag.v) + travel / (slider.id === 'bpm' ? 490 : wide ? 250 : 140) * (e.shiftKey ? 0.1 : 1));
    if (slider.id === 'masterVol' && !e.shiftKey && Math.abs(target - 100) <= 14) target = 100;   // detent at 100 %
    if (knobSet(slider, target)) drag.changed = true;
  });
  const end = (e) => {
    if (!drag) return;
    const changed = drag.changed, reset = drag.shift && !drag.moved && e.type === 'pointerup';
    drag = null;
    ctrlBox.classList.remove('active');
    document.body.classList.remove('knob-dragging');
    if (reset) knobResetToDefault(slider);
    else if (changed) slider.dispatchEvent(new Event('change'));
  };
  knob.addEventListener('pointerup', end);
  knob.addEventListener('pointercancel', end);
}

/** Rotary knob with its value below. Drag up or right = more (Shift = fine), wheel = step, Ctrl/Shift click = default,
 *  double click or click on the value = type it. */
function initRotaryKnob(slider, ctrlBox) {
  const valSpan = ctrlBox.querySelector('.val');
  const knob = document.createElement('div');
  knob.className = 'ev-knob';
  const parts = ['face', 'arc', 'rot'].map((c) => { const e = document.createElement('span'); e.className = c; knob.appendChild(e); return e; });
  const ind = document.createElement('span'); ind.className = 'ind'; parts[2].appendChild(ind);
  slider.parentNode.insertBefore(knob, slider);
  // Every rotary knob shows its value permanently below itself (.t1 = that layout); the volume knob keeps its own spot.
  if (valSpan && !ctrlBox.classList.contains('tr-vol')) { ctrlBox.classList.add('t1'); ctrlBox.appendChild(valSpan); }

  const travelMap = knobTravel(slider);
  const update = () => {
    const max = knobMax(slider);
    if (+slider.value > max) slider.value = max;          // self-heal (restored state from a longer phrase)
    knob.style.setProperty('--p', Math.min(1, Math.max(0, travelMap.toPos(+slider.value))).toFixed(4));
    if (valSpan) valSpan.textContent = knobFormat(slider, slider.value);
  };
  update();
  slider.addEventListener('input', update);
  slider.addEventListener('change', () => setTimeout(update, 0));   // handlers may reset the value on release
  if (slider.id) {
    if (!window.knobRefresh) window.knobRefresh = {};
    window.knobRefresh[slider.id] = () => { try { update(); } catch (_) {} };
  }

  const editor = knobEditor(slider, ctrlBox, valSpan);
  knobAttachDrag(slider, ctrlBox, knob, travelMap, editor);

  // Wheel: one step per notch, with Shift ten.
  ctrlBox.addEventListener('wheel', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (editor.active()) return;
    const delta = e.deltaY || e.deltaX;   // Shift + wheel arrives as horizontal scrolling
    if (!delta) return;
    const step = parseFloat(slider.dataset.wheel || slider.step) || 1;   // data-wheel: a coarser notch than the finest step
    const target = +slider.value + (delta < 0 ? 1 : -1) * step * (e.shiftKey ? 10 : 1);
    if (knobSet(slider, target)) slider.dispatchEvent(new Event('change'));
  }, { passive: false });

  knob.addEventListener('dblclick', (e) => {
    e.preventDefault();
    if (editor.active() || e.shiftKey || e.ctrlKey || e.metaKey) return;
    if (slider.id === 'masterVol') { if (knobSet(slider, 100)) slider.dispatchEvent(new Event('change')); return; }   // reset
    editor();
  });
  // A click on the shown value types it too.
  if (valSpan) valSpan.addEventListener('click', (e) => { e.preventDefault(); editor(); });
}
