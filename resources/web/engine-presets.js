// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
// Ready-made shapes of the Engine tab: LFO curves, envelopes (the tab that is open) and VCF settings. A preset only
// sets the controls; everything stays editable afterwards.

// ---- LFO curves: points [x, y, m] as the curve editor stores them; "Env:" curves run once per note (Trig Envelope). ----
const LFO_CURVE_PRESETS = (() => {
  const P = (x, y, m) => [x, y, m === undefined ? 0.5 : m];
  // held steps: every value for the same time, with a short slope between two of them
  const steps = (values) => {
    const n = values.length, out = [];
    values.forEach((v, i) => out.push(P(i / n, v), P((i + 1) / n - 0.004, v)));
    out[out.length - 1][0] = 1;
    return out;
  };
  const semis = (list) => steps(list.map((s) => s / 12));   // semitones on a pitch target at amount 100, Pitch Range 1
  const ramp = (n) => Array.from({ length: n }, (_, i) => -1 + 2 * i / (n - 1));
  const gate = (pattern) => steps(pattern.split('').map((c) => (c === 'x' ? 1 : -1)));
  return {
    'Exp Rise':       [P(0, -1, 0.15), P(1, 1)],
    'Log Rise':       [P(0, -1, 0.85), P(1, 1)],
    'Exp Fall':       [P(0, 1, 0.85), P(1, -1)],
    'Log Fall':       [P(0, 1, 0.15), P(1, -1)],
    'S Curve':        [P(0, -1, 0.15), P(0.5, 0, 0.85), P(1, 1)],
    'Steps 4 Up':     steps(ramp(4)),
    'Steps 8 Up':     steps(ramp(8)),
    'Steps 16 Up':    steps(ramp(16)),
    'Steps 8 Down':   steps(ramp(8).reverse()),
    'Steps Up Down':  steps([-1, -0.5, 0, 0.5, 1, 0.5, 0, -0.5]),
    'Octaves':        semis([0, 12, 0, 12, 0, 12, 0, 12]),
    'Fifths':         semis([0, 7, 12, 7, 0, 7, 12, 7]),
    'Minor Arp':      semis([0, 3, 7, 12, 7, 3, 0, -5]),
    'Gate Offbeat':   gate('.x.x.x.x'),
    'Gate 3-3-2':     gate('x..x..x.'),
    'Gate Gallop':    gate('x.xxx.xxx.xxx.xx'),
    'Pump':           [P(0, -1, 0.2), P(0.6, 1), P(1, 1)],
    'Double Hit':     [P(0, 1, 0.85), P(0.24, -1), P(0.25, 1, 0.85), P(0.5, -1), P(1, -1)],
    'Breathe':        [P(0, -1, 0.3), P(0.4, 1), P(0.55, 1, 0.3), P(1, -1)],
    'Swell':          [P(0, -1, 0.2), P(0.75, 1, 0.8), P(1, -1)],
    'Slow Drift':     [P(0, 0), P(0.13, 0.55), P(0.31, -0.2), P(0.44, 0.3), P(0.62, -0.75), P(0.78, 0.1), P(0.9, -0.35), P(1, 0)],
    'Long Glide Down': [P(0, 1, 0.45), P(0.2, 0.9, 0.55), P(0.55, -0.1, 0.65), P(0.8, -0.8, 0.6), P(1, -1)],
    'Env: Attack Decay':  [P(0, -1, 0.7), P(0.08, 1, 0.8), P(1, -1)],
    'Env: Two Stage':     [P(0, -1), P(0.02, 1, 0.8), P(0.2, 0, 0.6), P(1, -1)],
    'Env: Double Attack': [P(0, -1), P(0.02, 1, 0.8), P(0.18, -0.6), P(0.2, 1, 0.8), P(1, -1)],
    'Env: Late Bloom':    [P(0, -1), P(0.45, -0.85, 0.3), P(0.8, 1, 0.6), P(1, 0.4)],
    'Env: Bloom Fade':    [P(0, -1, 0.75), P(0.3, 1), P(0.6, 1, 0.3), P(1, -1)]
  };
})();

// ---- Envelopes: Attack, Decay (ms), Sustain (%), Release (ms). One list for the amp, one for filter and Env 3. ----
const ADSR_AMP_PRESETS = {
  'Pluck': [2, 350, 0, 250], 'Stab': [2, 180, 0, 90], 'Percussion': [1, 90, 0, 60], 'Organ': [5, 100, 100, 60],
  'Piano': [3, 3500, 0, 400], 'Brass': [70, 500, 75, 180], 'Strings': [450, 1500, 85, 900], 'Pad': [1200, 3000, 80, 2500],
  'Slow Swell': [6000, 4000, 100, 5000], 'Drone': [3000, 2000, 100, 8000]
};
const ADSR_MOD_PRESETS = {
  'Pluck': [1, 280, 0, 250], 'Acid Snap': [1, 120, 10, 80], 'Blip': [1, 40, 0, 40], 'Brass Swell': [120, 700, 55, 300],
  'Slow Open': [4000, 3000, 80, 3000], 'Close on Hold': [1, 9000, 0, 1500], 'Wah': [180, 450, 20, 250],
  'Open Pad': [1800, 4000, 65, 3000], 'Gate': [1, 10, 100, 10], 'Long Fall': [5, 20000, 0, 6000]
};
const ADSR_IDS = { amp: ['synAAtt', 'synADec', 'synASus', 'synRel'], filt: ['synFAtt', 'synFDec', 'synFSus', 'synFRel'], env3: ['synE3Att', 'synE3Dec', 'synE3Sus', 'synE3Rel'] };
[1, 2, 3].forEach((n) => { ADSR_IDS['osc' + n] = ['Att', 'Dec', 'Sus', 'Rel'].map((k) => 'synO' + n + 'Env' + k); });
const ampLike = (tab) => tab === 'amp' || tab.indexOf('osc') === 0;   // volume curves share the amp presets

// ---- VCF: Mode, Cutoff (Hz), Reso (x100), Drive (x100), Key Track (%). ----
const VCF_IDS = ['synFiltMode', 'synCutoff', 'synReso', 'synDrive', 'synKeyTrack'];
const VCF_PRESETS = {
  'Open':            [0, 18000, 0, 100, 0],
  'Warm':            [0, 2200, 20, 140, 40],
  'Dull Bass':       [0, 260, 25, 180, 20],
  'Deep Sweep':      [0, 420, 90, 180, 50],
  'Acid':            [0, 600, 125, 260, 40],
  'Singing':         [0, 1200, 145, 120, 100],
  'Soft Top':        [1, 4500, 10, 100, 30],
  'Hollow Band':     [2, 900, 70, 120, 60],
  'Telephone':       [2, 1600, 40, 220, 0],
  'Thin Air':        [3, 1400, 30, 100, 50],
  'Low Cut':         [3, 180, 10, 100, 0],
  'Wide Body':       [4, 1100, 55, 160, 30],
  'Growl':           [7, 700, 95, 340, 30]
};

(function () {
  if (typeof document === 'undefined') return;
  const $ = (id) => document.getElementById(id);
  const envTab = () => { const c = $('engEnvCard'); return (c && c.dataset && c.dataset.env) || 'amp'; };
  const lfo = () => { const c = $('engLfoCard'); return +((c && c.dataset && c.dataset.lfo) || 1); };

  function set(id, v) {
    const el = $(id);
    if (!el) return;
    el.value = String(v);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    if (window.knobRefresh && window.knobRefresh[id]) window.knobRefresh[id]();
  }
  function fill(key, sel, group, names, title) {
    const stamp = group + '|' + names.join('|');
    if (sel.dataset.filled === stamp) return;
    sel.dataset.filled = stamp;
    sel.innerHTML = '';
    [title, ...names].forEach((n, i) => { const o = document.createElement('option'); o.value = i ? n : ''; o.textContent = n; sel.appendChild(o); });
    if (typeof fxUserPresetsBuild === 'function') fxUserPresetsBuild(key);   // own presets, Save… and Delete…
  }
  const owns = (group) => (typeof FX_USER_PRESETS !== 'undefined' && FX_USER_PRESETS[group]) || {};
  // The preset the controls stand on: the shown one first, so an own preset with the values of another one stays selected.
  function show(key, sel, factory, group, matches) {
    const own = owns(group), find = (n) => factory[n] || own[n];
    sel.value = (sel.value && find(sel.value) && matches(find(sel.value)) && sel.value)
      || Object.keys(factory).concat(Object.keys(own)).find((n) => matches(find(n))) || '';
    if (typeof fxUserPresetActions === 'function') fxUserPresetActions(key);
  }
  const envGroup = () => (ampLike(envTab()) ? 'envAmp' : 'envMod');
  const envList = () => (ampLike(envTab()) ? ADSR_AMP_PRESETS : ADSR_MOD_PRESETS);
  const listOf = (p) => (Array.isArray(p) ? p : p.v);              // factory: an array, own: { v: [...] }
  const curveOf = (p) => (Array.isArray(p) ? p : p.points);        // factory: the points, own: { points, env }
  const readAll = (ids) => ids.map((id) => +($(id) || {}).value);
  const storedCurve = () => ($('synL' + lfo() + 'Curve') || {}).value || '';

  const factories = { vcf: VCF_PRESETS, envAmp: ADSR_AMP_PRESETS, envMod: ADSR_MOD_PRESETS, lfoCurve: LFO_CURVE_PRESETS };
  window.enginePresetFactory = (group) => factories[group] || {};
  /** For the own presets (user-presets.js): the box of a key and what saving it would keep. */
  window.enginePresetBox = (key) => {
    if (key === 'vcf') return { sel: $('vcfPreset'), group: 'vcf', values: () => ({ v: readAll(VCF_IDS) }) };
    if (key === 'env') return { sel: $('envPreset'), group: envGroup(), values: () => ({ v: readAll(ADSR_IDS[envTab()]) }) };
    if (key !== 'lfoCurve') return null;
    return { sel: $('lfoCurvePreset'), group: 'lfoCurve', values: () => {
      const s = storedCurve(), trig = $('synL' + lfo() + 'Trig');
      let points = null;
      try { points = s ? JSON.parse(s) : null; } catch (_) {}
      return points && points.length ? { points, env: !!trig && +trig.value === 2 } : null;   // no drawn curve: nothing to save
    } };
  };
  window.enginePresetsRebuild = () => {
    ['vcfPreset', 'envPreset', 'lfoCurvePreset'].forEach((id) => { const s = $(id); if (s) s.dataset.filled = ''; });
    sync();
  };
  const same = (ids, values) => ids.every((id, i) => { const el = $(id); return el && +el.value === values[i]; });
  const curveText = (pts) => JSON.stringify(pts.map((p) => p.map((v) => Math.round(v * 10000) / 10000)));

  // The boxes show the preset the controls match, else their title.
  function sync() {
    const env = $('envPreset'), vcf = $('vcfPreset'), cur = $('lfoCurvePreset');
    if (env) {
      const list = envList();
      fill('env', env, envGroup(), Object.keys(list), 'Preset');
      show('env', env, list, envGroup(), (p) => same(ADSR_IDS[envTab()], listOf(p)));
    }
    if (vcf) {
      fill('vcf', vcf, 'vcf', Object.keys(VCF_PRESETS), 'Preset');
      show('vcf', vcf, VCF_PRESETS, 'vcf', (p) => same(VCF_IDS, listOf(p)));
    }
    if (cur) {
      fill('lfoCurve', cur, 'lfoCurve', Object.keys(LFO_CURVE_PRESETS), 'Curve');
      const stored = storedCurve();
      show('lfoCurve', cur, LFO_CURVE_PRESETS, 'lfoCurve', (p) => curveText(curveOf(p)) === stored);
    }
  }
  window.syncEnginePresets = sync;

  function init() {
    const env = $('envPreset'), vcf = $('vcfPreset'), cur = $('lfoCurvePreset');
    const command = (key, sel) => typeof fxUserPresetCommand === 'function' && fxUserPresetCommand(key, sel.value);
    if (env) env.addEventListener('change', () => {
      if (command('env', env)) return;
      const tab = envTab(), p = envList()[env.value] || owns(envGroup())[env.value];
      if (p) ADSR_IDS[tab].forEach((id, i) => set(id, listOf(p)[i]));
      sync();
    });
    if (vcf) vcf.addEventListener('change', () => {
      if (command('vcf', vcf)) return;
      const p = VCF_PRESETS[vcf.value] || owns('vcf')[vcf.value];
      if (p) VCF_IDS.forEach((id, i) => set(id, listOf(p)[i]));
      sync();
    });
    if (cur) cur.addEventListener('change', () => {
      if (command('lfoCurve', cur)) return;
      const name = cur.value, p = LFO_CURVE_PRESETS[name] || owns('lfoCurve')[name], n = lfo();
      if (!p || !window.lfoLoadCurve) return;
      const once = Array.isArray(p) ? name.startsWith('Env:') : !!p.env;   // runs once per note
      // the random shapes ignore curves: back to Sine first
      const shape = +$('synL' + n + 'Shape').value;
      if (shape === 4 || shape === 6) set('synL' + n + 'Shape', 0);
      const trig = $('synL' + n + 'Trig');
      if (once) set('synL' + n + 'Trig', 2);
      else if (trig && +trig.value === 2) set('synL' + n + 'Trig', 1);
      const on = $('synL' + n + 'On');
      if (on && !on.checked) { on.checked = true; on.dispatchEvent(new Event('change', { bubbles: true })); }
      window.lfoLoadCurve(n, curveText(curveOf(p)));
      sync();
    });
    // Knob moves, tab clicks and loaded sounds: look again afterwards.
    let due = false;
    const later = () => { if (due) return; due = true; setTimeout(() => { due = false; sync(); }, 30); };
    ['input', 'change', 'click', 'pointerup'].forEach((ev) => document.addEventListener(ev, later, true));
    sync();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
