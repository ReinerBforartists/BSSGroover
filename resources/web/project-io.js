// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
// Project files (.json): serialize and apply the state, New / Save / Load, unsaved-changes tracking and the dialogs.
// The state is that of collectHostState().

const PROJECT_FORMAT_VERSION = 1;
const PROJECT_APP_ID = 'BSSGroover';

/**
 * Serializes the entire current project: EXACTLY the state of collectHostState()
 * (transport.js) plus header {app, version}. Returns a JSON-safe object.
 */
function serializeProject() {
  if (typeof collectHostState !== 'function') throw new Error('collectHostState() missing — transport.js not loaded.');
  const st = JSON.parse(collectHostState());
  return Object.assign({ app: PROJECT_APP_ID, version: PROJECT_FORMAT_VERSION }, st);
}

/** Checks the header of a project object and applies its state. Missing or unknown fields are filled with defaults. */
function deserializeProject(proj) {
  if (!proj || typeof proj !== 'object' || Array.isArray(proj)) {
    throw new Error('Not a BSSGroover project: the content is not a JSON object.');
  }
  if (proj.app !== PROJECT_APP_ID) {
    throw new Error('Not a BSSGroover project: app is ' + JSON.stringify(proj.app) + ' (expected "BSSGroover").');
  }
  if (typeof proj.version === 'number' && proj.version > PROJECT_FORMAT_VERSION) {
    throw new Error('This project comes from a newer BSSGroover version (format v' + proj.version + ') — please update BSSGroover.');
  }
  // State portion: same keys as collectHostState(). Header keys are not state.
  const st = Object.assign({}, proj);
  delete st.app;
  delete st.version;
  if (typeof applyHostState !== 'function') throw new Error('applyHostState() missing — transport.js not loaded.');
  applyHostState(st);
  // An invalid time-signature numerator (not an integer 2..16) becomes 4; without the field the control keeps its value.
  const numEl = document.getElementById('numerator');
  if (numEl && st.numerator !== undefined && st.numerator !== '') {
    const nv = parseInt(st.numerator, 10);
    if (!(Number.isInteger(nv) && nv >= 2 && nv <= 16)) numEl.value = '4';
  }
  // The select offers 2, 4, 8, 16; any other denominator becomes 4. Without the field the control keeps its value.
  const denEl = document.getElementById('denominator');
  if (denEl && st.denominator !== undefined && st.denominator !== '') {
    const dv = parseInt(st.denominator, 10);
    if (![2, 4, 8, 16].includes(dv)) denEl.value = '4';
  }
}


// =========================================
// UNSAVED CHANGES: savedStateJson is the state at the last save or load; the project is dirty while the current
// state differs from it.
// =========================================
let savedStateJson = null;

function projectSnapshotForCompare() {
  const p = serializeProject();
  // Active tab (section) is UI state, not project content — exclude it from the
  // comparison snapshot. A pure tab switch must NOT make the project dirty.
  delete p.section;
  return JSON.stringify(p);
}

/** True if the state has changed since the last markProjectClean(). */
function isProjectDirty() {
  if (savedStateJson === null) return false;   // no baseline yet (startup)
  return projectSnapshotForCompare() !== savedStateJson;
}

/** Sets the dirty indicator in the toolbar (#dirtyIndicator, index.html). */
function updateDirtyIndicator(dirty) {
  const el = document.getElementById('dirtyIndicator');
  if (el) el.hidden = !dirty;
}

/** Call after a successful Save/Load: current state becomes the baseline. */
function markProjectClean() {
  savedStateJson = projectSnapshotForCompare();
  updateDirtyIndicator(false);
}

// Refreshes the unsaved-changes mark every second. The first tick takes the baseline, after the app has started.
function periodicDirtyTick() {
  if (savedStateJson === null) { markProjectClean(); return; }
  updateDirtyIndicator(isProjectDirty());
}
setInterval(periodicDirtyTick, 1000);


// =========================================
// NEW / SAVE / LOAD — file transport:
//   Embedded: Bridge saveProject/requestLoadProject -> C++ handlers with native dialogs
//             (BSSGroover.cpp HandleSaveProject/HandleRequestLoadProject; events projectSaved/
//              projectLoaded/projectIoDone).
//   Standalone: blob download or <input type=file> (#loadProjectInput, index.html).
// markProjectClean() after successful save and load; cancelling the dialog changes nothing.
// =========================================

function defaultProjectFilename() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return 'bssgroover-project-' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + '.json';
}

/* Switchable confirmations (Options menu "Confirmations" and "Don't show again" in the dialog). Stored: the keys
 * that are switched off. A switched-off confirmation counts as confirmed. */
const CONFIRM_OFF_KEY = 'bssgrooverConfirmOff.v1';
let _confirmOff = null;
function confirmOffSet() {
  if (!_confirmOff) {
    try { _confirmOff = new Set(JSON.parse(localStorage.getItem(CONFIRM_OFF_KEY) || '[]')); } catch (_) { _confirmOff = new Set(); }
  }
  return _confirmOff;
}
function setConfirmEnabled(key, on) {
  const off = confirmOffSet();
  if (on) off.delete(key); else off.add(key);
  try { localStorage.setItem(CONFIRM_OFF_KEY, JSON.stringify([...off])); } catch (_) {}
  syncConfirmSwitches();
}
function syncConfirmSwitches() {
  if (typeof document.querySelectorAll !== 'function') return;
  document.querySelectorAll('input[data-confirm]').forEach((el) => { el.checked = !confirmOffSet().has(el.dataset.confirm); });
}
function initConfirmSwitches() {
  if (typeof document.querySelectorAll !== 'function') return;
  document.querySelectorAll('input[data-confirm]').forEach((el) => {
    el.addEventListener('change', () => setConfirmEnabled(el.dataset.confirm, el.checked));
  });
  syncConfirmSwitches();
}
initConfirmSwitches();

/** Confirmation dialog. Resolves true (OK button) or false (Cancel, Escape, click outside). The texts are set with
 *  textContent. */
/** Keeps every key inside a modal overlay, so shortcuts do not act on the app behind it. Escape calls onEscape.
 *  Returns the function that removes the guard. */
function _bssgrooverModalKeys(overlay, onEscape) {
  const outside = (e) => {
    if (overlay.contains && overlay.contains(e.target)) return;
    e.stopPropagation(); e.preventDefault();
    if (e.key === 'Escape') onEscape();
  };
  overlay.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') onEscape(); });
  const win = (typeof window !== 'undefined' && window.addEventListener) ? window : null;
  if (win) win.addEventListener('keydown', outside, true);
  return () => { if (win && win.removeEventListener) win.removeEventListener('keydown', outside, true); };
}

function _bssgrooverConfirm(title, message, okLabel = 'Yes, replace', confirmKey) {
  if (confirmKey && confirmOffSet().has(confirmKey)) return Promise.resolve(true);
  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;';
    const box = document.createElement('div');
    box.style.cssText = 'background:var(--panel,#23252B);border:1px solid var(--border,#4A4E56);border-radius:var(--r,3px);padding:18px 20px;max-width:420px;width:calc(100% - 48px);transform:scale(var(--ui-scale,1));color:var(--text,#E6E6E6);font-size:14px;line-height:1.5;';
    const t = document.createElement('div');
    t.textContent = title;
    t.style.cssText = 'font-weight:600;margin-bottom:8px;font-size:15px;';
    const m = document.createElement('div');
    m.textContent = message;
    m.style.cssText = 'margin-bottom:14px;';
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;gap:8px;justify-content:flex-end;';
    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.textContent = 'Cancel';
    cancelBtn.className = 'btn';
    const okBtn = document.createElement('button');
    okBtn.type = 'button';
    okBtn.textContent = okLabel;
    const danger = (okLabel !== 'OK');
    okBtn.className = danger ? 'btn danger' : 'btn';
    let never = null;
    if (confirmKey) {
      const label = document.createElement('label');
      label.style.cssText = 'display:flex;align-items:center;gap:6px;margin-right:auto;font-size:12px;cursor:pointer;';
      never = document.createElement('input');
      never.type = 'checkbox';
      label.appendChild(never);
      label.appendChild(document.createTextNode("Don't show again"));
      row.appendChild(label);
    }
    row.appendChild(cancelBtn);
    row.appendChild(okBtn);
    box.appendChild(t); box.appendChild(m); box.appendChild(row);
    overlay.appendChild(box);
    document.body.appendChild(overlay);
    let done = false;
    let unguard = null;
    const finish = (val) => { if (done) return; done = true; overlay.remove(); if (unguard) unguard(); resolve(val); };
    okBtn.addEventListener('click', () => { if (never && never.checked) setConfirmEnabled(confirmKey, false); finish(true); });
    cancelBtn.addEventListener('click', () => finish(false));
    overlay.addEventListener('click', (e) => { if (e.target === overlay) finish(false); });
    unguard = _bssgrooverModalKeys(overlay, () => finish(false));
    okBtn.focus();
  });
}

/** Dirty check before New/Load. Not dirty -> immediately true. */
async function confirmDiscardCurrentProject(verb = 'Load', verbing = 'Load a project') {
  if (!isProjectDirty()) return true;
  return _bssgrooverConfirm(verb + ' Project',
    verbing + ' replaces everything currently open. Unsaved changes will be lost — continue?',
    'Yes, replace', verb === 'New' ? 'newProject' : 'loadProject');
}

/** Variant with a text input: Enter confirms, Escape cancels. Resolves the trimmed text or null. */
function _bssgrooverPrompt(title, label, value, okLabel = 'OK') {
  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;';
    const box = document.createElement('div');
    box.style.cssText = 'background:var(--panel,#23252B);border:1px solid var(--border,#4A4E56);border-radius:var(--r,3px);padding:18px 20px;max-width:420px;width:calc(100% - 48px);transform:scale(var(--ui-scale,1));color:var(--text,#E6E6E6);font-size:14px;line-height:1.5;';
    const t = document.createElement('div');
    t.textContent = title;
    t.style.cssText = 'font-weight:600;margin-bottom:8px;font-size:15px;';
    const l = document.createElement('label');
    l.textContent = label;
    l.style.cssText = 'display:block;font-size:12px;color:var(--muted,#9AA2AE);margin-bottom:4px;';
    const input = document.createElement('input');
    input.type = 'text';
    input.value = value;
    input.style.cssText = 'width:100%;box-sizing:border-box;padding:6px 8px;border-radius:var(--r,3px);border:1px solid var(--border,#4A4E56);background:var(--bg,#17181C);color:var(--text,#E6E6E6);font-size:13px;outline:none;';
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;gap:8px;justify-content:flex-end;margin-top:14px;';
    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.textContent = 'Cancel';
    cancelBtn.className = 'btn';
    const okBtn = document.createElement('button');
    okBtn.type = 'button';
    okBtn.textContent = okLabel;
    okBtn.className = 'btn';
    row.appendChild(cancelBtn);
    row.appendChild(okBtn);
    box.appendChild(t); box.appendChild(l); box.appendChild(input); box.appendChild(row);
    overlay.appendChild(box);
    document.body.appendChild(overlay);
    let done = false;
    let unguard = null;
    const finish = (val) => { if (done) return; done = true; overlay.remove(); if (unguard) unguard(); resolve(val); };
    unguard = _bssgrooverModalKeys(overlay, () => finish(null));
    input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') finish(input.value.trim());
      else if (e.key === 'Escape') finish(null);
    });
    okBtn.addEventListener('click', () => finish(input.value.trim()));
    cancelBtn.addEventListener('click', () => finish(null));
    overlay.addEventListener('click', (e) => { if (e.target === overlay) finish(null); });
    input.focus();
    input.select();
  });
}

/** File > New: the state of a first start, with empty undo stacks. */
async function newProject() {
  const ok = await confirmDiscardCurrentProject('New', 'Start a new project');
  if (!ok) return;
  try { stopPlayback(); } catch (e) { console.error(e); }
  // Clear undo/redo: snapshots belong to the old project.
  if (typeof _undoStack !== 'undefined') _undoStack.length = 0;
  if (typeof _redoStack !== 'undefined') _redoStack.length = 0;
  // Per-block stacks also belong to the old project.
  if (typeof blockUndoClearAll === 'function') blockUndoClearAll();
  // Empty pool and arrangement, one classic block.
  blocks.length = 0;
  blockCounter = 0;
  songEngine.songSequence.length = 0;
  openBlockId = null;
  const sync = document.getElementById('bpmSync');
  if (sync) { sync.checked = true; if (typeof bpmSyncApply === 'function') bpmSyncApply(); }
  if (typeof loadDefaultSound === 'function') loadDefaultSound();
  // note lengths of a first start (the controls still show those of the old project)
  ['minNoteLen', 'maxNoteLen'].forEach((id) => { const el = document.getElementById(id); if (el && el.defaultValue) el.value = el.defaultValue; });
  try { createBlock(undefined, 'classic'); } catch (e) { console.error('newProject: boot block failed', e); }
  markProjectClean();
  setStatus('New project started', false);
}

/** Save: embedded via Bridge (C++ dialog + write), standalone as blob download. */
function saveProjectToFile() {
  const json = JSON.stringify(serializeProject());
  const name = defaultProjectFilename();
  if (typeof hostBridge !== 'undefined' && hostBridge.isEmbedded) {
    hostBridge.send('saveProject', { json, suggestedFilename: name });
    return;   // markProjectClean comes with the 'projectSaved' event (C++ has written).
  }
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
  setStatus('Project saved', false);
  markProjectClean();
}

/** Shared apply logic for loaded project text (bridge response or standalone file). */
async function applyLoadedProjectText(text) {
  let proj;
  try { proj = JSON.parse(text); }
  catch (err) {
    await _bssgrooverConfirm('Load Project', 'This file is not valid JSON — is it a BSSGroover project file?', 'OK');
    return;
  }
  const ok = await confirmDiscardCurrentProject();
  if (!ok) return;
  try {
    try { stopPlayback(); } catch (e) { console.error(e); }
    deserializeProject(proj);   // throws on invalid header — state remains unchanged
    if (typeof _undoStack !== 'undefined') _undoStack.length = 0;
    if (typeof _redoStack !== 'undefined') _redoStack.length = 0;
    // Discard per-block stacks of the replaced project.
    if (typeof blockUndoClearAll === 'function') blockUndoClearAll();
    markProjectClean();
    setStatus('Project loaded', false);
  } catch (err) {
    await _bssgrooverConfirm('Load Project', 'Could not load the project: ' + err.message, 'OK');
  }
}

/** Standalone only: read a file from the browser and apply it. */
async function loadProjectFromFile(file) {
  const text = await file.text().catch(() => null);
  if (text === null) {
    await _bssgrooverConfirm('Load Project', 'Could not read the file.', 'OK');
    return;
  }
  await applyLoadedProjectText(text);
}

// --- Bridge events from C++ (embedded mode) --------------------------------------------
if (typeof hostBridge !== 'undefined') {
  hostBridge.on('projectSaved', () => {
    setStatus('Project saved', false);
    markProjectClean();
  });
  hostBridge.on('projectLoaded', (payload) => {
    if (payload && typeof payload.text === 'string') applyLoadedProjectText(payload.text);
  });
  hostBridge.on('projectIoDone', () => { /* dialog cancelled or file error — nothing to do. */ });
}
