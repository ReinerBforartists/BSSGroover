// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
// Start of the application: control wiring, tabs and menus.

// =========================================
// UI HELPERS & TABS
// =========================================

/**
 * Updates DOM text without blocking the UI thread.
 */
function fastUpdateText(id, value, isPercent = false) {
  requestAnimationFrame(() => {
    const el = document.getElementById(id);
    if (el) {
      el.textContent = isPercent ? value + '%' : value;
    }
  });
}

/** Switches between the MIDI and the Evolution export panel. */
function initExportTabs() {
  const tabs = document.querySelectorAll('.export-tab');
  const panels = document.querySelectorAll('.export-panel');

  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      const target = tab.dataset.target;

      tabs.forEach(t => t.classList.remove('active'));
      tab.classList.add('active');

      panels.forEach(p => {
        p.classList.toggle('active', p.id === target);
      });
    });
  });
}
initExportTabs();

/**
 * Toggles visibility of the Root Interval dropdown based on selected Root Mode.
 */
function updateEvoRootUI() {
  const mode = document.getElementById('evoRootMode').value;
  const container = document.getElementById('evoIntervalContainer');
  const sep        = document.getElementById('evoRootConstraintSep');
  const palCtrl    = document.getElementById('evoRootPaletteCtrl');
  const rangeCtrl  = document.getElementById('evoRootRangeCtrl');

  // Show interval dropdown for everything except "none"
  container.style.display = (mode === 'none') ? 'none' : 'flex';

  // Show constraint knobs (inline, in the same row) ONLY for "free" mode
  const showFree = (mode === 'free');
  if (sep)      sep.style.display      = showFree ? 'block' : 'none';
  if (palCtrl)  palCtrl.style.display  = showFree ? 'flex'  : 'none';
  if (rangeCtrl) rangeCtrl.style.display = showFree ? 'flex' : 'none';
}


document.getElementById('evoRootMode').addEventListener('change', updateEvoRootUI);

updateEvoRootUI();




// =========================================
// UI HELPERS & PARAMETER SYNC
// =========================================

function syncNoteLengths() {
  const minEl = document.getElementById('minNoteLen');
  const maxEl = document.getElementById('maxNoteLen');
  if (!minEl || !maxEl) return;
  let minVal = parseInt(minEl.value);
  let maxVal = parseInt(maxEl.value);

  // Min above max: max follows.
  if (minVal > maxVal) {
    maxEl.value = minVal;
    document.getElementById('maxNoteLenVal').textContent = minVal;
    maxEl.dispatchEvent(new Event('input'));
  }

  // Max below min: min follows (a separate if, so both directions work).
  if (maxVal < minVal) {
    minEl.value = maxVal;
    document.getElementById('minLenVal').textContent = maxVal;
    minEl.dispatchEvent(new Event('input'));
  }
}

function syncPaletteRange() {
  const paletteEl = document.getElementById('paletteSize');
  const rangeEl   = document.getElementById('toneRange');
  if (!paletteEl || !rangeEl) return;
  const paletteVal = parseInt(paletteEl.value);
  const rangeVal   = parseInt(rangeEl.value);

  // Palette can never be larger than range
  if (paletteVal > rangeVal) {
    paletteEl.value = rangeVal;
    document.getElementById('paletteVal').textContent = rangeVal;
    paletteEl.dispatchEvent(new Event('input'));
  }

  // Range can never be smaller than palette
  if (rangeVal < paletteVal) {
    rangeEl.value = paletteVal;
    document.getElementById('rangeVal').textContent = paletteVal;
    rangeEl.dispatchEvent(new Event('input'));
  }
}

/**
 * Ensures that the root palette size does not exceed the
 * number of available notes within the specified root range.
 */
function syncRootConstraints() {
  const palEl = document.getElementById('evoRootPalette');
  const rangeEl = document.getElementById('evoRootRange');
  if (!palEl || !rangeEl) return;

  let palVal = parseInt(palEl.value);
  let rangeVal = parseInt(rangeEl.value);

  // Max available notes in range = (range * 2) + 1
  const maxPossibleNotes = (rangeVal * 2) + 1;

  // Palette cannot be larger than available notes in range
  if (palVal > maxPossibleNotes) {
    palEl.value = maxPossibleNotes;
    document.getElementById('evoRootPalVal').textContent = maxPossibleNotes;
    palEl.dispatchEvent(new Event('input'));
  }

  // Range must be at least large enough to accommodate the palette size
  // minRange = (palette - 1) / 2
  const minRequiredRange = Math.ceil((palVal - 1) / 2);
  if (rangeVal < minRequiredRange) {
    rangeEl.value = minRequiredRange;
    document.getElementById('evoRootRangeVal').textContent = minRequiredRange;
    rangeEl.dispatchEvent(new Event('input'));
  }
}

// =========================================
// EVENT WIRING & INITIALIZATION
// =========================================

document.getElementById('minNoteLen')?.addEventListener('input', () => {
  syncNoteLengths();
});

document.getElementById('maxNoteLen')?.addEventListener('input', () => {
  syncNoteLengths();
});

// Volume Monitoring Update
document.getElementById('masterVol')?.addEventListener('input', (e) => {
  document.getElementById('volVal').textContent = e.target.value + ' %';
  if (typeof hostBridge !== 'undefined' && hostBridge.isEmbedded) hostBridge.send('mixParams', { masterVol: masterVolGain() });
});

// ─── UI wiring ───
const sliderMap={
  phraseLen:'phraseVal', repeats:'repsVal',
  maxInterval:'intervalVal', noteCount:'noteCountVal',
  minNoteLen:'minLenVal', maxNoteLen:'maxNoteLenVal', paletteSize:'paletteVal', toneRange:'rangeVal',
};
const pctSliders={density:'densityVal',variation:'varVal',courseAmt:'courseAmtVal'};

// A. Pure Label Updates (No Logic)
Object.entries(sliderMap).forEach(([id,valId])=>{
  document.getElementById(id)?.addEventListener('input',(e)=>{
    fastUpdateText(valId, e.target.value);
  });
});

Object.entries(pctSliders).forEach(([id,valId])=>{
  document.getElementById(id)?.addEventListener('input',(e)=>{
    fastUpdateText(valId, e.target.value, true);
  });
});

// Offable sliders: show "Off" at 0, otherwise show percentage
[
  { id: 'chaos', valId: 'chaosVal' },
  { id: 'slideAmt', valId: 'slideAmtVal' },
].forEach(s => {
  document.getElementById(s.id)?.addEventListener('input', (e) => {
    const val = +e.target.value;
    fastUpdateText(s.valId, val === 0 ? 'Off' : val + '%', false);
  });
});

// B. Note length sync
['minNoteLen', 'maxNoteLen'].forEach(id => {
  document.getElementById(id)?.addEventListener('input', () => {
    syncNoteLengths();
  });
});

// B2. Palette/Range sync
['paletteSize', 'toneRange'].forEach(id => {
  document.getElementById(id)?.addEventListener('input', () => {
    syncPaletteRange();
  });
});

// C. Evolution Labels
const evoSliderConfigs = [
  { id: 'evoIterations', valId: 'evoIterVal', isPct: false },
  { id: 'evoMutation',   valId: 'evoMutVal',  isPct: true  },
  { id: 'evoDrift',      valId: 'evoDriftVal', isPct: true  },
  { id: 'evoGrip',       valId: 'evoGripVal',  isPct: true  },
  { id: 'octaveDriftEvo',valId: 'driftValEvo', isPct: true  },
  { id: 'evoChaos',      valId: 'evoChaosVal', isPct: true  },
];

evoSliderConfigs.forEach(s => {
  document.getElementById(s.id)?.addEventListener('input', (e) => {
    const val = +e.target.value;
    const isOffable = s.id === 'evoChaos' || s.id === 'octaveDriftEvo';
    const displayText = isOffable && val === 0 ? 'Off' : (s.isPct ? val + '%' : val);
    fastUpdateText(s.valId, displayText, false);
  });
});




// ─── Block editor ───
// New blocks are created from the current settings; existing ones are opened with the chips of the block line.
/** Create a new block of the given type from the current settings and open it in the editor. */
function createTypedBlock(mode) {
  try { createBlock(undefined, mode); } catch (e) { console.error(e); }
  if (typeof scheduleCacheState === 'function') scheduleCacheState();
}

/** Click handler on an element, if it exists. Errors and rejected promises are only logged. */
function onClick(id, fn) {
  const el = document.getElementById(id);
  if (el) el.addEventListener('click', () => {
    try {
      const result = fn();
      if (result && typeof result.catch === 'function') result.catch((e) => console.error(e));
    } catch (e) { console.error(e); }
  });
}

/** Toolbar dropdowns (menus.js). */
function initToolbarMenus() {
  if (typeof registerToolbarMenu === 'function') {
    registerToolbarMenu('fileMenuBtn', 'fileMenu');
    registerToolbarMenu('addBlockBtn', 'addBlockMenu');
    // Edit menu: entries enabled per tab (neEditMenuRefresh).
    registerToolbarMenu('editMenuBtn', 'editMenu', (typeof neEditMenuRefresh === 'function') ? neEditMenuRefresh : null);
    // Options menu: UI scale, engine layout + developer tools.
    registerToolbarMenu('optionsMenuBtn', 'optionsMenu');
    // Generate Song (Song tab only): Consolidate and Clear All are disabled while the timeline is empty.
    registerToolbarMenu('generateSongBtn', 'generateSongMenu', () => {
      const empty = (typeof songEngine === 'undefined') || !songEngine.songSequence || songEngine.songSequence.length === 0;
      const c = document.getElementById('consolidateSongBtn');
      const x = document.getElementById('clearSongBtn');
      if (c) c.disabled = empty;
      if (x) x.disabled = empty;
    });
  }
  // Close menus whose toolbar wrap is hidden (e.g. Add Block on the Song tab, Generate
  // Song elsewhere): a click can land inside the still-open menu after a tab switch,
  // and the outside-click closer ignores it because the menu sits in its own wrap.
  if (typeof closeAllToolbarMenus === 'function' && Array.isArray(toolbarMenus)) {
    document.addEventListener('click', () => {
      try {
        toolbarMenus.forEach((m) => {
          if (m && m.wrap && m.menu && m.menu.style.display !== 'none' && m.wrap.style.display === 'none') closeAllToolbarMenus();
        });
      } catch (e) { /* cosmetic only */ }
    });
  }
}

/** Generate Song menu: structure and long-take entries generate; every entry closes the menu. */
function initGenerateSongMenu() {
  try {
    const menu = document.getElementById('generateSongMenu');
    if (!menu) return;
    const entries = (selector, run) => menu.querySelectorAll(selector).forEach((btn) => {
      btn.addEventListener('click', () => {
        menu.style.display = 'none';
        try { run(btn.dataset); } catch (e) { console.error(e); }
      });
    });
    entries('.add-block-menu-item[data-structure]', (data) => generateSong(data.structure));
    entries('.add-block-menu-item[data-take]', (data) => generateLongTake(data.take));
    ['consolidateSongBtn', 'clearSongBtn'].forEach((id) => onClick(id, () => { menu.style.display = 'none'; }));
  } catch (e) { console.error(e); }
}

/** Options menu: UI scale buttons, the engine layout switch and the developer tools toggle. */
function initOptionsMenu() {
  try {
    const DEVTOOLS_KEY = 'bssgrooverDevToolsEnabled.v1';
    const uiScaleSubmenu = document.getElementById('uiScaleSubmenu');
    if (uiScaleSubmenu) {
      uiScaleSubmenu.querySelectorAll('.add-block-menu-item[data-scale]').forEach(btn => {
        btn.addEventListener('click', () => {
          try { hostBridge.send('setUIScale', { scale: parseFloat(btn.dataset.scale) }); } catch (e) {}
          // The host resizes the window; the resize event then re-fits --ui-scale (select-popup.js fitToViewport).
          if (typeof fitToViewport === "function") fitToViewport();
        });
      });
    }
    // Engine layout (engine-view.js): "tabs" puts Filters / Envelope / LFO in one tab card, "side" keeps their
    // columns; engine-view stores the choice itself.
    const layoutSubmenu = document.getElementById('engineLayoutSubmenu');
    if (layoutSubmenu) {
      layoutSubmenu.querySelectorAll('.add-block-menu-item[data-engine-layout]').forEach(btn => {
        btn.addEventListener('click', () => {
          const mode = btn.dataset && btn.dataset.engineLayout;
          if (!mode) return;
          try { if (typeof window.engineLayoutSet === 'function') window.engineLayoutSet(mode); } catch (e) {}
          const om = document.getElementById('optionsMenu');
          if (om) om.style.display = 'none';
        });
      });
    }
    // Effect panels (engine-view.js): one open at a time or several; engine-view stores the choice itself.
    const fxToggle = document.getElementById('fxPanelsToggle');
    if (fxToggle) {
      fxToggle.checked = typeof window.fxPanelsMany === 'function' && window.fxPanelsMany();
      fxToggle.addEventListener('change', (e) => { if (typeof window.fxPanelsSetMany === 'function') window.fxPanelsSetMany(e.target.checked); });
    }
    const devToggle = document.getElementById('devToolsToggle');
    if (devToggle) {
      try { devToggle.checked = localStorage.getItem(DEVTOOLS_KEY) === '1'; } catch (e) { devToggle.checked = false; }
      // The plugin starts with them off: a stored "on" has to be sent to it.
      if (devToggle.checked) { try { hostBridge.send('setDevTools', { enabled: true }); } catch (e) {} }
      devToggle.addEventListener('change', (e) => {
        try { localStorage.setItem(DEVTOOLS_KEY, e.target.checked ? '1' : '0'); } catch (err) {}
        try { hostBridge.send('setDevTools', { enabled: e.target.checked }); } catch (err) {}
      });
    }
  } catch (e) { console.error(e); }
}

/** Derive > Transpose: asks for the semitones. */
async function deriveTransposeFromPrompt() {
  const b = (typeof findOpenBlock === 'function') ? findOpenBlock() : null;
  if (!b || typeof newDerivedBlock !== 'function') return;
  const answer = (typeof _bssgrooverPrompt === 'function')
    ? await _bssgrooverPrompt('Derive: Transpose', 'Transpose in semitones (-48 to 48)', '5', 'Create')
    : '5';
  if (answer === null) return;
  const n = parseInt(answer, 10);
  if (!Number.isFinite(n) || String(n) !== String(answer).trim().replace(/^\+/, '')) {
    if (typeof setStatus === 'function') setStatus('Enter a whole number of semitones', false);
    return;
  }
  newDerivedBlock(b.id, { type: 'transpose', semitones: n });
}

/** Add Block menu. Clicking a block type does not close it, so several blocks can be created in a row. */
function initAddBlockMenu() {
  ['classic', 'schulze', 'offbeat', 'arp', 'motivic'].forEach(mode => onClick('addBlock_' + mode, () => createTypedBlock(mode)));
  const withOpenBlock = (fn) => () => {
    const b = (typeof findOpenBlock === 'function') ? findOpenBlock() : null;
    if (b) fn(b.id);
  };
  onClick('addBlockDuplicateBtn', withOpenBlock((id) => { if (typeof duplicateBlock === 'function') duplicateBlock(id); }));
  onClick('addBlockDeriveBtn', deriveTransposeFromPrompt);
  // Intro / Outro / Break start with default values, editable in the sidebar afterwards. Names and roles are those of
  // Generate Song, which therefore reuses these blocks.
  const helper = (role) => withOpenBlock((id) => {
    const parent = findBlock(id);
    const base = role === 'break' ? parent.name + ' Break' : role === 'intro' ? 'Intro' : 'Outro';
    newDerivedBlock(id, SONG_ROLE_RECIPES[role], { role, name: freeBlockName(base) });
  });
  onClick('addBlockDeriveThinBtn', helper('intro'));
  onClick('addBlockDeriveFadeBtn', helper('outro'));
  onClick('addBlockDeriveBreakBtn', helper('break'));
}

/** File menu: MIDI exports (audio.js) and the project file (project-io.js). */
function initFileMenu() {
  onClick('exportBlockMenuItem', () => exportMidi());
  onClick('exportEvoMenuItem', () => {
    const orig = document.getElementById('exportEvoBtn');
    if (orig && typeof orig.click === 'function') orig.click();
  });
  onClick('exportSongMenuItem', () => exportSongMidi());
  onClick('exportAllBlocksMenuItem', () => exportAllBlocksMidi());
  onClick('newProjectMenuItem', () => newProject());
  onClick('saveProjectMenuItem', () => saveProjectToFile());
  onClick('loadProjectMenuItem', () => {
    if (typeof hostBridge !== 'undefined' && hostBridge.isEmbedded) hostBridge.send('requestLoadProject');
    else { const inp = document.getElementById('loadProjectInput'); if (inp) inp.click(); }
  });
  // Plain browser: the file picker.
  const loadProjInp = document.getElementById('loadProjectInput');
  if (loadProjInp) loadProjInp.addEventListener('change', (e) => {
    const file = e && e.target && e.target.files ? e.target.files[0] : null;
    if (e && e.target) e.target.value = '';   // make the same file selectable again
    if (file) loadProjectFromFile(file).catch((err) => console.error(err));
  });
}

/** Edit menu. The entries call the same actions as the keyboard shortcuts. Which tab is meant is read at click time:
 *  Note Editor = note commands and block undo, Song = selection and song undo, Engine = nothing. */
function initEditMenu() {
  const editTab = () => ((typeof currentSection !== 'undefined') ? currentSection : 'sequencer');
  // One handler per tab; a missing one makes the entry inert there.
  const bind = (id, noteFn, songFn) => {
    if (typeof noteFn !== 'function' && typeof songFn !== 'function') return;
    onClick(id, () => {
      const fn = editTab() === 'sequencer' ? noteFn : editTab() === 'song' ? songFn : null;
      if (typeof fn === 'function') fn();
    });
  };
  bind('editSelectAllBtn', (typeof neSelectAll === 'function') ? neSelectAll : null, (typeof tlSelectAll === 'function') ? tlSelectAll : null);
  bind('editSelectNoneBtn', (typeof neSelectNone === 'function') ? neSelectNone : null, (typeof tlSelectNone === 'function') ? tlSelectNone : null);
  bind('editInvertSelectionBtn', (typeof neInvertSelection === 'function') ? neInvertSelection : null, (typeof tlInvertSelection === 'function') ? tlInvertSelection : null);
  bind('editCopyBtn', (typeof neDoCopy === 'function') ? neDoCopy : null);
  bind('editCutBtn', (typeof neDoCut === 'function') ? neDoCut : null);
  bind('editPasteBtn', (typeof neDoPaste === 'function') ? neDoPaste : null);
  bind('editDiscardBtn', (typeof neDiscardEdits === 'function') ? neDiscardEdits : null);
  const blockUndo = (dir) => () => { if (typeof neBlockUndoPerform === 'function') neBlockUndoPerform(dir); };
  bind('editUndoBtn', blockUndo('undo'), () => { if (typeof songUndo === 'function') songUndo(); });
  bind('editRedoBtn', blockUndo('redo'), () => { if (typeof songRedo === 'function') songRedo(); else if (typeof songUndo === 'function') songUndo(); });
}

/** At least one block exists and is open. The further blocks of a song come with Generate Song. */
function ensureStartBlocks() {
  if (typeof renderBlockEditorPalette === 'function') renderBlockEditorPalette();
  // initTransport's generateSequence() normally already created the first block.
  if (!(typeof findOpenBlock === 'function' && findOpenBlock())) {
    try { createBlock(); } catch (e) { console.error(e); }
  }
}

function initBlockEditor() {
  initToolbarMenus();
  initGenerateSongMenu();
  initOptionsMenu();
  initAddBlockMenu();
  initFileMenu();
  initEditMenu();
  ensureStartBlocks();
  // Note selection and mouse editing on #mainSeqCanvas (note-editor.js), skipped when that file is not loaded (tests).
  if (typeof neInit === 'function') { try { neInit(); } catch (e) { console.error(e); } }
}

/**
 * Updates the visibility of control panels based on the selected mode.
 * Min/Max Length are basic settings and visible in all modes EXCEPT Klaus Schulze.
 */
function applyModeUI() {
  const isSchulze = currentMode === 'schulze';
  const isArp     = currentMode === 'arp';
  const isOffbeat = currentMode === 'offbeat';
  const hasPalette = isSchulze || currentMode === 'classic' || currentMode === 'motivic' || isOffbeat;

  // Basic Generative Controls
  document.getElementById('densityCtrl').classList.toggle('hidden', isSchulze);
  document.getElementById('minNoteLenCtrl').classList.toggle('hidden', isSchulze || isArp);
  document.getElementById('maxNoteLenCtrl').classList.toggle('hidden', isSchulze || isArp);

  // Scale is irrelevant in Arp mode (chord intervals define all pitches)
  // Root stays visible — it sets the chord root
  document.getElementById('scaleCtrl').classList.toggle('hidden', isArp);
  // Interval is irrelevant in Arp mode (buildArpPhrase ignores maxInterval)
  document.getElementById('intervalCtrl').classList.toggle('hidden', isArp);

  // Schulze specific control
  document.getElementById('noteCountCtrl').classList.toggle('hidden', !isSchulze);

  // Palette control
  document.getElementById('paletteCtrl').classList.toggle('hidden', !hasPalette);
  document.getElementById('rangeCtrl').classList.toggle('hidden', !hasPalette);

  // Mode specific panels
  document.getElementById('anchorPanel').classList.toggle('visible', isOffbeat);
  document.getElementById('arpPanel').classList.toggle('visible', isArp);

  const sepArp = document.getElementById('sepArpMode');
  if (sepArp) {
    sepArp.classList.toggle('hidden', isArp);
  }
}

// Playback and plugin wiring (transport.js); it has to run after all other modules are set up.
if (typeof setPageBooting === 'function') setPageBooting(true);
initTransport();
// Fresh instance: start with the default sound (a host recall arrives later and overrides it).
if (typeof loadDefaultSound === 'function') loadDefaultSound();

// Song tab wiring + first render (blocks.js/timeline.js loaded just before app.js).
if (typeof initSongUI === 'function') initSongUI();

// Block editor wiring (typed blocks) — after the Song tab so both
// palettes exist; opens/creates the first block if boot didn't already.
initBlockEditor();

// =========================================
// SECTION TABS (Block | Song | Engine | Sounds | How To) — switch the main work area. The transport row
// stays visible in all panes so playback can keep running while tuning the synth.
// =========================================
let currentSection = 'sequencer';

function setSection(name) {
  if (name !== 'sequencer' && name !== 'synth' && name !== 'sounds' && name !== 'song' && name !== 'howto') return;
  if (name === currentSection) return;
  currentSection = name;

  // The active tab decides the playback source (Song tab: the song, else the open block); running playback switches over.
  if (typeof setPlaySource === 'function') setPlaySource(name === 'song' ? 'song' : 'block');

  document.querySelectorAll('.section-tab').forEach(b => b.classList.toggle('active', b.dataset.section === name));
  const seqPane   = document.getElementById('seqSection');
  const synPane   = document.getElementById('synthSection');
  const songPane  = document.getElementById('songSection');
  const howtoPane = document.getElementById('howtoSection');
  const engOnly   = document.getElementById('trEngineOnly');   // sound list in the transport row
  if (engOnly)   engOnly.hidden   = (name === 'howto');
  const patSel = document.getElementById('trPattern');   // pattern presets act on the open block
  if (patSel)    patSel.hidden    = (name !== 'sequencer');
  const rndBox = document.getElementById('trRandom');   // random sound: Engine tab only
  if (rndBox)    rndBox.hidden    = (name !== 'synth');
  const sndPane   = document.getElementById('soundsSection');
  if (sndPane)   sndPane.hidden   = (name !== 'sounds');
  // Edit menu: only where there is something to edit (notes or clips).
  const editWrap = document.getElementById('editMenuWrap');
  if (editWrap) editWrap.style.display = (name === 'sequencer' || name === 'song') ? '' : 'none';
  // Generate Song menu: only on the Song tab.
  const genSongWrap = document.getElementById('generateSongMenuWrap');
  if (genSongWrap) genSongWrap.style.display = (name === 'song') ? '' : 'none';
  // Engine layout submenu: it arranges the cards of the Engine tab, so it is only offered there.
  const engLayoutWrap = document.getElementById('engineLayoutWrap');
  if (engLayoutWrap) engLayoutWrap.style.display = (name === 'synth') ? '' : 'none';
  // Add Block menu: hidden outside the Note Editor.
  const addBlockWrap = document.getElementById('addBlockMenuWrap');
  if (addBlockWrap) addBlockWrap.style.display = (name === 'song' || name === 'synth' || name === 'sounds' || name === 'howto') ? 'none' : '';
  if (seqPane)   seqPane.hidden   = (name !== 'sequencer');
  if (synPane)   synPane.hidden   = (name !== 'synth');
  if (songPane)  songPane.hidden  = (name !== 'song');
  if (howtoPane) howtoPane.hidden = (name !== 'howto');

  // Block lines (Note Editor + Song tab) were hidden while another tab was up — re-sync their scrollbars.
  // While hidden a palette reports zero width and its track hides itself; this restores the visible one.
  requestAnimationFrame(() => {
    try {
      if (typeof updatePaletteScrollbar === 'function') {
        updatePaletteScrollbar('blockPaletteEditor', 'blockPaletteScrollTrack', 'blockPaletteScrollThumb');
        updatePaletteScrollbar('blockPalette', 'songPaletteScrollTrack', 'songPaletteScrollThumb');
      }
    } catch (e) { console.error(e); }
  });

  if (name === 'sequencer') {
    // While the Synth tab was up the canvases were hidden (clientWidth 0). Their backing
    // stores may have been resized to 1px by a resize/refresh in the meantime — re-render
    // now that they are visible again; ensureSeqCanvasSize() restores the real size.
    requestAnimationFrame(() => {
      try { renderSequence(); } catch (e) { console.error(e); }
      try { drawPlayhead(_playheadFrac); } catch (e) { console.error(e); }
      try { renderEvolutionPreview(); } catch (e) { console.error(e); }
    });
  }

  if (name === 'song' && typeof renderSongTab === 'function') {
    // The pane was hidden (clientWidth 0) — lay out the timeline now that it is visible.
    requestAnimationFrame(() => {
      if (typeof ResizeObserver === 'function' && typeof tlUserZoomed !== 'undefined' && !tlUserZoomed) tlAutoFit = true;   // follow the visible width
      try { renderSongTab(); } catch (e) { console.error(e); }
    });
  }
}

document.querySelectorAll('.section-tab').forEach(btn => {
  btn.addEventListener('click', () => {
    setSection(btn.dataset.section);
    scheduleCacheState();   // persist the active section with the UI state
  });
});

// =========================================
// EVENT BINDING
// =========================================

function triggerEvoPreviewUpdate() {
  refreshEvolutionData();
  renderEvolutionPreview();
}

function triggerMainSequencerUpdate() {
  generateSequence();
  if (typeof neUpdateBarsInput === 'function') setTimeout(neUpdateBarsInput, 0);   // after the block took the new steps
  // User edit in the Block tab adopts the open block (origin -> null).
  // Boot/recall/playback call generateSequence() directly and therefore never adopt.
  if (typeof adoptBlock === 'function' && typeof findOpenBlock === 'function') {
    adoptBlock(findOpenBlock());
  }
  triggerEvoPreviewUpdate();
}

// 1. Explicit binding for all Evolution sliders
const evoSliderIds = [
  'evoIterations', 'evoMutation', 'evoDrift', 'evoGrip', 'octaveDriftEvo', 'evoChaos',
  'evoRootPalette', 'evoRootRange', 'evolutionCurve', 'evoMutationStyle', 'exportStretchEvo'
];

evoSliderIds.forEach(id => {
  const el = document.getElementById(id);
  if (!el) return;
  el.addEventListener('input', () => {
    clearTimeout(evoDebounceTimer);
    evoDebounceTimer = setTimeout(triggerEvoPreviewUpdate, 150);
  });
});

// Evo Seed Roll: randomise seed and regenerate
document.getElementById('evoSeedRollBtn')?.addEventListener('click', () => {
  document.getElementById('evoSeedValue').value = Math.floor(Math.random() * 9999999);
  triggerEvoPreviewUpdate();
});

// Evo Seed: manual input also triggers regeneration
document.getElementById('evoSeedValue')?.addEventListener('change', triggerEvoPreviewUpdate);

// 2. Root Mode & Interval Dropdowns (needs explicit UI toggle + data refresh)
document.getElementById('evoRootMode')?.addEventListener('change', (e) => {
  updateEvoRootUI(); // Toggles constraint sliders visibility
  triggerEvoPreviewUpdate(); // Regenerates evolution data immediately
});

document.getElementById('evoRootInterval')?.addEventListener('change', triggerEvoPreviewUpdate);

// Seed Roll: randomises the OPEN BLOCK's seed and regenerates it (generateSequence()
// writes the DOM seed into the open block before rebuilding its steps).
document.getElementById('seedRollBtn')?.addEventListener('click', () => {
  // A locked (hand-edited) block keeps its seed.
  const ob = (typeof findOpenBlock === 'function') ? findOpenBlock() : null;
  if (ob && ob.edited === true) { if (typeof neShowBlockLockPill === 'function') neShowBlockLockPill(); return; }
  document.getElementById('seedValue').value = Math.floor(Math.random() * 9999999);
  triggerMainSequencerUpdate();
});

// Lock next to the parameters: shown only for a hand-edited block (neUpdateDiscardBtn, note-editor.js); discards the edits.
document.getElementById('blockLockIcon')?.addEventListener('click', () => {
  try { neDiscardEdits().catch((e) => console.error(e)); } catch (e) { console.error(e); }
});

// Seed dice: spin the icon like the slide dice.
['seedRollBtn', 'evoSeedRollBtn'].forEach((id) => document.getElementById(id)?.addEventListener('click', (e) => {
  const icon = e?.currentTarget?.querySelector('.dice-icon');   // the tests click without an event
  if (!icon) return;
  icon.classList.remove('dice-roll');
  void icon.offsetWidth;
  icon.classList.add('dice-roll');
}));

// Slide dice: new slide seed for the open block, the notes stay.
document.getElementById('slideDice')?.addEventListener('click', (e) => {
  e.stopPropagation();
  const icon = e.currentTarget;
  icon.classList.remove('dice-roll');
  void icon.offsetWidth;   // restart the animation on rapid clicks
  icon.classList.add('dice-roll');
  document.getElementById('slideSeed').value = 1 + Math.floor(Math.random() * 999999);
  triggerMainSequencerUpdate();
});

// Seed: manual input applies to the open block as well (regenerates it)
document.getElementById('seedValue')?.addEventListener('change', triggerMainSequencerUpdate);

const sequencerControls = [
  'scale', 'root', 'density', 'variation', 'minNoteLen', 'maxNoteLen',
  'noteCount', 'phraseLen', 'repeats', 'bpm', 'maxInterval',
  'paletteSize', 'toneRange', 'chaos', 'slideAmt', 'octave', 'courseAmt'
];

// A new octave moves the notes: back to the fitted view (before the regeneration renders).
document.getElementById('octave')?.addEventListener('change', () => { neVView = null; });

// Pattern (cells per beat): the blocks move to the new grid first.
document.getElementById('stepsPerBeat')?.addEventListener('change', () => { neApplyStepsPerBeat(); triggerMainSequencerUpdate(); });

// A typed tempo stays within the field's range.
document.getElementById('bpm')?.addEventListener('change', (e) => {
  const v = +e.target.value;
  e.target.value = String(v ? Math.max(10, Math.min(500, v)) : 120);
});

sequencerControls.forEach(id => {
  document.getElementById(id)?.addEventListener('change', triggerMainSequencerUpdate);
});

// 4. Mode-specific controls
['course', 'anchorPattern', 'anchorOnbeat', 'anchorMelodyPos', 'arpChord', 'arpPattern', 'arpOctaves'].forEach(id => {
  document.getElementById(id)?.addEventListener('change', triggerMainSequencerUpdate);
});

// 5. Window resize
window.addEventListener('resize', () => {
  const sp = document.getElementById('seqSection');
  if (sp && sp.hidden) return;   // Block tab not visible (zero-size canvas): it re-renders when the tab is shown
  renderSequence();
  renderEvolutionPreview();
});

/** The positions of the Min/Max Length knobs depend on the pattern length: an input event makes them redraw. */
document.getElementById('phraseLen')?.addEventListener('input', () => {
  document.getElementById('minNoteLen')?.dispatchEvent(new Event('input'));
  document.getElementById('maxNoteLen')?.dispatchEvent(new Event('input'));
});






// ── Toolbar extras + note-editor chrome (sidebar toggle, expand, Mute, ?) ──
(function initChrome() {
  const $ = (id) => document.getElementById(id);
  const side = $('neSidebarToggle'), layout = document.querySelector('.ne-layout');
  // True while Expand has closed an open sidebar and still has to reopen it.
  let expandClosedSide = false;
  const redraw = () => {
    if (typeof renderSequence === 'function') { try { renderSequence(); } catch (e) {} }
    if (typeof neRenderRuler === 'function') neRenderRuler();
  };
  const setSide = (collapsed) => {
    layout.classList.toggle('side-collapsed', collapsed);
    side.textContent = collapsed ? '\u2039' : '\u203a';
  };
  if (side && layout) {
    side.addEventListener('click', () => {
      expandClosedSide = false;   // the user's own choice stays
      setSide(!layout.classList.contains('side-collapsed'));
      redraw();
    });
    // Tab toggles the sidebar, except while typing in a field.
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Tab' || e.ctrlKey || e.altKey || e.metaKey) return;
      const t = e.target, tag = t && t.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      if (typeof currentSection !== 'undefined' && currentSection !== 'sequencer') return;
      e.preventDefault();
      side.click();
    });
  }
  const exp = $('neExpandBtn'), sec = $('seqSection');
  if (exp && sec) {
    exp.addEventListener('click', () => {
      const on = sec.classList.toggle('ne-expanded');
      if (side && layout) {
        if (on) {
          expandClosedSide = !layout.classList.contains('side-collapsed');
          if (expandClosedSide) setSide(true);
        } else if (expandClosedSide) {
          expandClosedSide = false;
          setSide(false);
        }
      }
      redraw();
    });
  }
})();


// In the editors the keys belong to the notes and clips: the sound list gives the focus back after a choice.
document.getElementById('synthPresetSelect')?.addEventListener?.('change', (e) => {
  if (currentSection === 'sequencer' || currentSection === 'song') e.target.blur?.();
});

// Everything is set up: from here on, changed controls are choices of the user.
if (typeof setPageBooting === 'function') setPageBooting(false);
