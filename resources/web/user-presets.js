// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
// The user's own sounds: Save button next to "Sound:", rename and delete by right-click in the Sounds tab. The plugin
// stores one file per sound, a plain browser uses localStorage.
const USER_SOUNDS = new Set();
const USER_SOUND_CATS = ['Sequence', 'Bass', 'Lead', 'Pad', 'Strings', 'Drone', 'Keys', 'Rhythm', 'Percussion', 'FX', 'Modulation'];
let _userSoundAwaited = '', _userSoundSelect = '';

const userSoundEl = (id) => document.getElementById(id);
const userSoundEmbedded = () => typeof hostBridge !== 'undefined' && hostBridge.isEmbedded;

/** Existing sound with this name, ignoring case (file names do), or ''. */
function userSoundFind(name) {
  const low = name.toLowerCase();
  return Object.keys(SYNTH_PRESETS).find((n) => n.toLowerCase() === low) || '';
}
function userSoundNameError(name) {
  if (!name) return 'Please enter a name.';
  if (name.length > 60 || /[\\/:*?"<>|\x00-\x1f]/.test(name) || name.startsWith('.') || name.endsWith('.'))
    return 'Up to 60 characters, none of \\ / : * ? " < > | and no dot at the start or end.';
  const hit = userSoundFind(name);
  return hit && !USER_SOUNDS.has(hit) ? 'A factory sound has this name.' : '';
}

/** Current Engine controls as preset values (same ids and units as SYNTH_BASE). */
function userSoundValues() {
  const v = {};
  Object.keys(SYNTH_BASE).forEach((id) => {
    const el = userSoundEl(id);
    if (!el) return;
    v[id] = el.type === 'checkbox' ? (el.checked ? 1 : 0) : typeof SYNTH_BASE[id] === 'string' ? el.value : Number(el.value);
  });
  return v;
}

/** The value a control really takes when set to v: sliders clamp and snap to their step. */
function userSoundSnap(id, v) {
  const el = userSoundEl(id);
  if (!el || el.type !== 'range' || !el.cloneNode) return v;
  const probe = el.cloneNode(false);
  probe.value = String(v);
  return Number(probe.value);
}
/** True if the Engine controls differ from the selected sound, or no sound is selected. The comparison runs against
 *  the effective state of the preset (through the load migration, G1): an old gate pattern applied through
 *  migrateGateSteps must not look modified right after it was loaded. */
function userSoundDirty() {
  const sel = userSoundEl('synthPresetSelect'), p = sel && sel.value ? SYNTH_PRESETS[sel.value] : null;
  if (!p) return true;
  const eff = typeof migrateGateSteps === 'function' ? Object.assign({}, SYNTH_BASE, migrateGateSteps(p)) : Object.assign({}, SYNTH_BASE, p);
  const now = userSoundValues();
  return Object.keys(now).some((id) => {
    const want = id in eff ? eff[id] : SYNTH_BASE[id];
    return typeof SYNTH_BASE[id] === 'string' ? now[id] !== String(want) : now[id] !== userSoundSnap(id, Number(want));
  });
}
/** The Save button is only visible while there is something to save. */
function userSoundMarkDirty() {
  const btn = userSoundEl('soundSaveBtn');
  if (btn && btn.style) btn.style.visibility = userSoundDirty() ? '' : 'hidden';
}

/** Replaces all own sounds by the given list and rebuilds the quick-pick list and the Sounds tab. */
function userSoundsLoad(list) {
  const sel = userSoundEl('synthPresetSelect');
  const wanted = _userSoundSelect || (sel && sel.value) || _userSoundAwaited;
  USER_SOUNDS.forEach((n) => { delete SYNTH_PRESETS[n]; delete SYNTH_PRESET_CAT[n]; });
  USER_SOUNDS.clear();
  if (sel) Array.from(sel.querySelectorAll('option[data-user]')).forEach((o) => o.remove());
  (list || []).slice().sort((a, b) => String(a.name).localeCompare(String(b.name))).forEach((p) => {
    if (!p || !p.name || !p.values || userSoundFind(p.name)) return;
    if (typeof migrateLegacySubKeys === 'function') migrateLegacySubKeys(p.values);   // sounds saved before osc 3 replaced the sub
    if (typeof migrateSharedTable === 'function') migrateSharedTable(p.values);       // sounds saved with the shared wavetable table
    if (typeof migrateSharedPulse === 'function') migrateSharedPulse(p.values);       // sounds saved with shared pulse values and Own PW
    if (typeof migrateOsc3Special === 'function') migrateOsc3Special(p.values);       // sounds saved with the special wave of osc 3 in its own key
    SYNTH_PRESETS[p.name] = p.values;
    SYNTH_PRESET_CAT[p.name] = USER_SOUND_CATS.includes(p.cat) ? p.cat : 'Other';
    USER_SOUNDS.add(p.name);
    if (sel) { const o = document.createElement('option'); o.value = p.name; o.textContent = 'User · ' + p.name; o.dataset.user = '1'; sel.appendChild(o); }
  });
  if (sel) sel.value = SYNTH_PRESETS[wanted] ? wanted : '';
  if (SYNTH_PRESETS[wanted]) _userSoundAwaited = '';
  _userSoundSelect = '';
  if (window.soundBrowser) window.soundBrowser.refresh();
}
/** applyHostState(): the project names this sound; select it once it is known (the values come from the project). */
function userSoundAwait(name) { _userSoundAwaited = SYNTH_PRESETS[name] ? '' : name; }

function userSoundStored() {
  try { return JSON.parse(localStorage.getItem('bssUserSounds') || '[]'); } catch (_) { return []; }
}
function userSoundStore(list) {
  try { localStorage.setItem('bssUserSounds', JSON.stringify(list)); } catch (e) { console.error(e); }
  userSoundsLoad(list);
}
function userSoundWrite(name, cat, values) {
  if (userSoundEmbedded()) hostBridge.send('userPresetSave', { name, cat, values });
  else userSoundStore(userSoundStored().filter((p) => p.name.toLowerCase() !== name.toLowerCase()).concat({ name, cat, values }));
}
function userSoundRemove(name) {
  if (userSoundEmbedded()) hostBridge.send('userPresetDelete', { name });
  else userSoundStore(userSoundStored().filter((p) => p.name !== name));
}

/** Dialog for name and category. Resolves {name, cat} or null. */
function userSoundDialog(title, name, cat) {
  return new Promise((resolve) => {
    const make = (tag, cls, text) => { const e = document.createElement(tag); e.className = cls; if (text) e.textContent = text; return e; };
    const overlay = make('div', 'usnd-overlay'), box = make('div', 'usnd-box');
    const input = make('input', 'usnd-in'), sel = make('select', 'usnd-in'), err = make('div', 'usnd-err'), row = make('div', 'usnd-row');
    input.type = 'text'; input.value = name; input.spellcheck = false;
    USER_SOUND_CATS.forEach((c) => { const o = make('option', '', c); o.value = c; sel.appendChild(o); });
    sel.value = USER_SOUND_CATS.includes(cat) ? cat : 'Pad';
    const cancel = make('button', 'btn', 'Cancel'), ok = make('button', 'btn primary', 'Save');
    cancel.type = ok.type = 'button';
    row.append(cancel, ok);
    box.append(make('div', 'usnd-title', title), make('label', '', 'Name'), input, make('label', '', 'Category'), sel, err, row);
    overlay.appendChild(box);
    document.body.appendChild(overlay);
    let unguard = null;
    const finish = (v) => { overlay.remove(); if (unguard) unguard(); resolve(v); };
    if (typeof _bssModalKeys === 'function') unguard = _bssModalKeys(overlay, () => finish(null));
    const submit = () => {
      const n = input.value.trim(), problem = userSoundNameError(n);
      if (problem) { err.textContent = problem; return; }
      finish({ name: n, cat: sel.value });
    };
    box.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') submit(); else if (e.key === 'Escape') finish(null); });
    ok.addEventListener('click', submit);
    cancel.addEventListener('click', () => finish(null));
    input.focus(); input.select();
  });
}

async function userSoundSave() {
  const sel = userSoundEl('synthPresetSelect'), cur = (sel && sel.value) || '';
  let suggest = cur;
  if (cur && !USER_SOUNDS.has(cur)) { let i = 2; while (userSoundFind(cur + ' ' + i)) i++; suggest = cur + ' ' + i; }
  const r = await userSoundDialog('Save Sound', suggest.replace(/[\\/:*?"<>|]/g, '-'), SYNTH_PRESET_CAT[cur]);
  if (!r) return;
  const hit = userSoundFind(r.name);
  if (hit && !(await _bssConfirm('Save Sound', 'Replace your sound "' + hit + '"?', 'Replace', 'saveOverSound'))) return;
  const values = userSoundValues();
  _userSoundSelect = r.name;
  if (hit && hit !== r.name) userSoundRemove(hit);   // same file, new spelling
  _userSoundSelect = r.name;
  userSoundWrite(r.name, r.cat, values);
  if (typeof scheduleCacheState === 'function') setTimeout(scheduleCacheState, 500);
}

async function userSoundRename(name) {
  const r = await userSoundDialog('Rename Sound', name, SYNTH_PRESET_CAT[name]);
  if (!r) return;
  const hit = userSoundFind(r.name);
  if (hit && hit !== name && !(await _bssConfirm('Rename Sound', 'Replace your sound "' + hit + '"?', 'Replace', 'renameOverSound'))) return;
  const values = SYNTH_PRESETS[name], sel = userSoundEl('synthPresetSelect');
  const select = sel && sel.value === name ? r.name : '';
  if (window.soundBrowser && r.name !== name) window.soundBrowser.renameFav(name, r.name);
  // other spelling of the same file: remove first; otherwise write first, so nothing is lost if writing fails
  const sameFile = r.name.toLowerCase() === name.toLowerCase();
  if (sameFile && r.name !== name) userSoundRemove(name);
  _userSoundSelect = select;
  userSoundWrite(r.name, r.cat, values);
  if (!sameFile) { _userSoundSelect = select; userSoundRemove(name); }
}

async function userSoundDelete(name) {
  if (!(await _bssConfirm('Delete Sound', 'Delete your sound "' + name + '"? This cannot be undone.', 'Delete', 'deleteSound'))) return;
  if (window.soundBrowser) window.soundBrowser.renameFav(name, '');
  userSoundRemove(name);
}

function userSoundMenu(name, x, y) {
  const old = document.querySelector('.usnd-menu'); if (old) old.remove();
  const menu = document.createElement('div'); menu.className = 'usnd-menu';
  const close = () => { menu.remove(); document.removeEventListener('pointerdown', outside, true); };
  const outside = (e) => { if (!menu.contains(e.target)) close(); };
  [['Rename…', userSoundRename], ['Delete', userSoundDelete]].forEach(([text, fn]) => {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = text;
    b.addEventListener('click', () => { close(); fn(name); });
    menu.appendChild(b);
  });
  document.body.appendChild(menu);
  const scale = (typeof uiScale === 'function') ? uiScale() : 1;
  menu.style.left = (x / scale) + 'px'; menu.style.top = (y / scale) + 'px';
  document.addEventListener('pointerdown', outside, true);
}

(function initUserSounds() {
  if (typeof document === 'undefined' || !document.getElementById) return;
  const btn = userSoundEl('soundSaveBtn');
  if (btn && btn.addEventListener) btn.addEventListener('click', () => { userSoundSave(); });
  if (userSoundEmbedded()) {
    hostBridge.on('userPresets', (p) => {
      userSoundsLoad(p && p.presets);
      if (p && p.error) _bssConfirm('User Sounds', p.error, 'OK');
    });
    hostBridge.send('userPresetList', {});
  } else if (typeof localStorage !== 'undefined') userSoundsLoad(userSoundStored());
  // Polled: knobs, graphs, LFO curve editor, preset load and project restore all write the controls, not all with events.
  if (btn && btn.style && typeof setInterval === 'function') {
    userSoundMarkDirty();
    const timer = setInterval(userSoundMarkDirty, 200);
    if (timer && timer.unref) timer.unref();   // lets the test processes exit
  }
})();
