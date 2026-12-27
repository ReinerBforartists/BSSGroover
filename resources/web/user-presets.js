// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
// The user's own sounds: Save button next to "Sound:", rename and delete by right-click in the Sounds tab. The plugin
// stores one file per sound, a plain browser uses localStorage.
const USER_SOUNDS = new Set();
const USER_SOUND_CATS = ['Sequence', 'Bass', 'Lead', 'Pad', 'Strings', 'Drone', 'Keys', 'Rhythm', 'Percussion', 'FX', 'Modulation'];
let _userSoundAwaited = '', _userSoundSelect = '';

const userSoundEl = (id) => document.getElementById(id);
const isBankSound = (name) => typeof BANK_SOUNDS !== 'undefined' && BANK_SOUNDS.has(name);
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
  if (!hit || USER_SOUNDS.has(hit)) return '';
  return isBankSound(hit) ? 'An imported sound has this name.' : 'A factory sound has this name.';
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
 *  the effective state of the preset, so a gate pattern completed while loading does not look modified. */
function userSoundDirty() {
  const sel = userSoundEl('synthPresetSelect'), p = sel && sel.value ? SYNTH_PRESETS[sel.value] : null;
  if (!p || isBankSound(sel.value)) return true;   // an imported sound can always be kept as an own one
  const eff = typeof migrateGateSteps === 'function' ? Object.assign({}, SYNTH_BASE, migrateGateSteps(p)) : Object.assign({}, SYNTH_BASE, p);
  const now = userSoundValues();
  return Object.keys(now).some((id) => {
    const want = id in eff ? eff[id] : SYNTH_BASE[id];
    if (typeof SYNTH_BASE[id] === 'string') return now[id] !== String(want);
    return now[id] !== Number(want) && now[id] !== userSoundSnap(id, Number(want));   // snapping clones the slider: only on a difference
  });
}
/** The Save button is only visible while there is something to save. */
function userSoundMarkDirty() {
  const btn = userSoundEl('soundSaveBtn');
  if (btn && btn.style) btn.style.visibility = userSoundDirty() ? '' : 'hidden';
}

/** The group "User" of the quick-pick list: own sounds and imported bank sounds share it. */
function userSoundGroup(sel) {
  let g = sel.querySelector('optgroup[data-usergroup]');
  if (!g) { g = document.createElement('optgroup'); g.label = 'User'; g.dataset.usergroup = '1'; sel.appendChild(g); }
  return g;
}
/** An empty group would show as a heading without sounds. */
function userSoundGroupTidy(sel) {
  const g = sel.querySelector('optgroup[data-usergroup]');
  if (g && !g.querySelector('option')) g.remove();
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
    SYNTH_PRESETS[p.name] = p.values;
    SYNTH_PRESET_CAT[p.name] = USER_SOUND_CATS.includes(p.cat) ? p.cat : 'Other';
    USER_SOUNDS.add(p.name);
    if (sel) { const o = document.createElement('option'); o.value = p.name; o.textContent = 'User · ' + p.name; o.dataset.user = '1'; userSoundGroup(sel).appendChild(o); }
  });
  if (sel) userSoundGroupTidy(sel);
  if (sel) sel.value = SYNTH_PRESETS[wanted] ? wanted : '';
  if (SYNTH_PRESETS[wanted]) _userSoundAwaited = '';
  _userSoundSelect = '';
  if (window.soundBrowser) window.soundBrowser.refresh();
}
/** applyHostState(): the project names this sound; select it once it is known (the values come from the project). */
function userSoundAwait(name) { _userSoundAwaited = SYNTH_PRESETS[name] ? '' : name; }

function userSoundStored() {
  try { return JSON.parse(localStorage.getItem('bssgrooverUserSounds') || '[]'); } catch (_) { return []; }
}
function userSoundStore(list) {
  try { localStorage.setItem('bssgrooverUserSounds', JSON.stringify(list)); } catch (e) { console.error(e); }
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

/** Dialog for name and category. Resolves {name, cat} or null. With nameError (an effect preset) there is no category. */
function userSoundDialog(title, name, cat, nameError) {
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
    box.append(make('div', 'usnd-title', title), make('label', '', 'Name'), input);
    if (!nameError) box.append(make('label', '', 'Category'), sel);
    box.append(err, row);
    overlay.appendChild(box);
    document.body.appendChild(overlay);
    let unguard = null;
    const finish = (v) => { overlay.remove(); if (unguard) unguard(); resolve(v); };
    if (typeof _bssgrooverModalKeys === 'function') unguard = _bssgrooverModalKeys(overlay, () => finish(null));
    const submit = () => {
      const n = input.value.trim(), problem = (nameError || userSoundNameError)(n);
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
  if (hit && !(await _bssgrooverConfirm('Save Sound', 'Replace your sound "' + hit + '"?', 'Replace', 'saveOverSound'))) return;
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
  if (hit && hit !== name && !(await _bssgrooverConfirm('Rename Sound', 'Replace your sound "' + hit + '"?', 'Replace', 'renameOverSound'))) return;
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
  if (!(await _bssgrooverConfirm('Delete Sound', 'Delete your sound "' + name + '"? This cannot be undone.', 'Delete', 'deleteSound'))) return;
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

// ---- Own presets of the Preset boxes: the effects, VCF, envelope and LFO curve. "Save…" at the end of a box keeps what a
// factory preset of that box sets (effects: not Mix), "Delete…" is there while an own one is shown. They are kept like the
// sounds, outside of the project. A box is named by its key; its presets belong to a group (the envelope box has two). ----
const FX_SAVE = '\u0001save', FX_DELETE = '\u0001delete';   // control characters: no preset can be named like this
const ENGINE_PRESET_GROUPS = ['vcf', 'envAmp', 'envMod', 'lfoCurve'];
const fxUserShown = {};   // the preset a box showed last, so that it is not lost while a command is chosen

/** The box of a key: { sel, group, values() } - values is null while there is nothing to save. */
function userBox(key) {
  if (typeof FX_PRESET_GROUPS !== 'undefined' && FX_PRESET_GROUPS[key])
    return { sel: userSoundEl(FX_PRESET_GROUPS[key].sel), group: key, values: () => fxUserValues(key) };
  return window.enginePresetBox ? window.enginePresetBox(key) : null;
}
function userFactory(group) {
  if (typeof FX_PRESET_GROUPS !== 'undefined' && FX_PRESET_GROUPS[group]) return FX_PRESET_GROUPS[group].presets;
  return window.enginePresetFactory ? window.enginePresetFactory(group) : {};
}
function fxUserNameError(group, name) {
  if (!name) return 'Please enter a name.';
  if (name.length > 60 || /[\\/:*?"<>|\x00-\x1f]/.test(name) || name.startsWith('.') || name.endsWith('.'))
    return 'Up to 60 characters, none of \\ / : * ? " < > | and no dot at the start or end.';
  const low = name.toLowerCase();
  return Object.keys(userFactory(group)).some((n) => n.toLowerCase() === low) ? 'A factory preset has this name.' : '';
}
function fxUserFind(group, name) {
  const low = name.toLowerCase();
  return Object.keys(FX_USER_PRESETS[group] || {}).find((n) => n.toLowerCase() === low) || '';
}
/** The controls of an effect group as they stand, in the ids and units of the factory presets. */
function fxUserValues(group) {
  const v = {};
  Object.keys(FX_PRESET_GROUPS[group].base).forEach((id) => {
    const el = userSoundEl(id);
    if (el) v[id] = el.type === 'checkbox' ? (el.checked ? 1 : 0) : Number(el.value);
  });
  return v;
}
/** The entries "Save…" and "Delete…" behind the presets of a box. Save is grey while the controls stand on a preset. */
function fxUserPresetActions(key) {
  const box = userBox(key);
  if (!box || !box.sel || !box.sel.querySelector) return;
  const sel = box.sel, own = !!(FX_USER_PRESETS[box.group] || {})[sel.value];
  fxUserShown[key] = sel.value;
  const save = sel.querySelector('option[data-fx-save]');
  if (save) save.disabled = !!sel.value || !box.values();
  const del = sel.querySelector('option[data-fx-delete]');
  if (del) { del.hidden = !own; del.disabled = !own; if (own) del.textContent = 'Delete "' + sel.value + '"…'; }
}
/** Puts the own presets and the two commands behind the factory presets of a box. */
function fxUserPresetsBuild(key) {
  const box = userBox(key), sel = box && box.sel;
  if (!sel || !sel.appendChild || !sel.querySelectorAll) return;
  const shown = sel.value;
  sel.dataset.onecolumn = '1';   // factory presets stand outside of the groups below
  Array.from(sel.querySelectorAll('[data-user]')).forEach((o) => o.remove());
  const groupEl = (label) => { const g = document.createElement('optgroup'); g.label = label; g.dataset.user = '1'; sel.appendChild(g); return g; };
  const option = (parent, value, text) => { const o = document.createElement('option'); o.value = value; o.textContent = text; parent.appendChild(o); return o; };
  const names = Object.keys(FX_USER_PRESETS[box.group] || {});
  if (names.length) { const g = groupEl(''); names.forEach((n) => { option(g, n, n).dataset.user = '1'; }); }
  const cmds = groupEl('──────');
  option(cmds, FX_SAVE, 'Save…').dataset.fxSave = '1';
  option(cmds, FX_DELETE, 'Delete…').dataset.fxDelete = '1';
  sel.value = shown;
}
/** After the own presets changed: every box is built again and shows what the controls stand on. */
function userBoxesRefresh() {
  if (typeof FX_PRESET_GROUPS !== 'undefined')
    Object.keys(FX_PRESET_GROUPS).forEach((group) => { fxUserPresetsBuild(group); syncFxPreset(group); });
  if (window.enginePresetsRebuild) window.enginePresetsRebuild();
}
/** Replaces all own presets by the given list of {group, name, values}. */
function fxUserPresetsLoad(list) {
  const fx = typeof FX_PRESET_GROUPS !== 'undefined' ? Object.keys(FX_PRESET_GROUPS) : [];
  fx.concat(ENGINE_PRESET_GROUPS).forEach((group) => {
    FX_USER_PRESETS[group] = {};
    (list || []).filter((p) => p && p.group === group && p.name && p.values && !fxUserNameError(group, p.name))
      .sort((a, b) => String(a.name).localeCompare(String(b.name)))
      .forEach((p) => { FX_USER_PRESETS[group][p.name] = p.values; });
  });
  userBoxesRefresh();
}
function fxUserStored() {
  try { return JSON.parse(localStorage.getItem('bssgrooverFxPresets') || '[]'); } catch (_) { return []; }
}
function fxUserStore(list) {
  try { localStorage.setItem('bssgrooverFxPresets', JSON.stringify(list)); } catch (e) { console.error(e); }
  fxUserPresetsLoad(list);
}
function fxUserWrite(group, name, values) {
  if (userSoundEmbedded()) hostBridge.send('fxPresetSave', { group, name, values });
  else fxUserStore(fxUserStored().filter((p) => p.group !== group || p.name.toLowerCase() !== name.toLowerCase()).concat({ group, name, values }));
}
function fxUserRemove(group, name) {
  if (userSoundEmbedded()) hostBridge.send('fxPresetDelete', { group, name });
  else fxUserStore(fxUserStored().filter((p) => p.group !== group || p.name !== name));
}
async function fxUserSave(key, shown) {
  const box = userBox(key), group = box.group, values = box.values();   // taken now: the dialog does not change them
  if (!values) return;
  const own = !!(FX_USER_PRESETS[group] || {})[shown];
  const r = await userSoundDialog('Save Preset', own ? shown : '', '', (n) => fxUserNameError(group, n));
  if (!r) return;
  const hit = fxUserFind(group, r.name);
  if (hit && !(await _bssgrooverConfirm('Save Preset', 'Replace your preset "' + hit + '"?', 'Replace', 'saveOverFxPreset'))) return;
  if (hit && hit !== r.name) fxUserRemove(group, hit);   // same file, new spelling
  // known at once, so the box shows the new name before the plugin has answered
  (FX_USER_PRESETS[group] = FX_USER_PRESETS[group] || {})[r.name] = values;
  userBoxesRefresh();
  const now = userBox(key);
  if (now.group === group) { now.sel.value = r.name; fxUserPresetActions(key); }
  fxUserWrite(group, r.name, values);
}
async function fxUserDelete(key, name) {
  const group = userBox(key).group;
  if (!(FX_USER_PRESETS[group] || {})[name]) return;
  if (!(await _bssgrooverConfirm('Delete Preset', 'Delete your preset "' + name + '"? This cannot be undone.', 'Delete', 'deleteFxPreset'))) return;
  delete FX_USER_PRESETS[group][name];
  userBoxesRefresh();
  fxUserRemove(group, name);
}
/** A command chosen in a Preset box. True: it was one, the box is back on the preset it showed. */
function fxUserPresetCommand(key, value) {
  if (value !== FX_SAVE && value !== FX_DELETE) return false;
  const shown = fxUserShown[key] || '';
  userBox(key).sel.value = shown;
  if (value === FX_SAVE) fxUserSave(key, shown); else fxUserDelete(key, shown);
  return true;
}

(function initFxUserPresets() {
  if (typeof document === 'undefined' || !document.getElementById || typeof FX_PRESET_GROUPS === 'undefined') return;
  if (userSoundEmbedded()) {
    userBoxesRefresh();
    hostBridge.on('fxPresets', (p) => {
      fxUserPresetsLoad(p && p.presets);
      if (p && p.error) _bssgrooverConfirm('Presets', p.error, 'OK');
    });
    hostBridge.send('fxPresetList', {});
  } else if (typeof localStorage !== 'undefined') fxUserPresetsLoad(fxUserStored());
})();

(function initUserSounds() {
  if (typeof document === 'undefined' || !document.getElementById) return;
  const btn = userSoundEl('soundSaveBtn');
  if (btn && btn.addEventListener) btn.addEventListener('click', () => { userSoundSave(); });
  if (userSoundEmbedded()) {
    hostBridge.on('userPresets', (p) => {
      userSoundsLoad(p && p.presets);
      if (p && p.error) _bssgrooverConfirm('User Sounds', p.error, 'OK');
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
