// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
//
// Saving and restoring blocks, arrangement and evolution settings.

// =========================================
// PERSISTENCE: block pool and arrangement as JSON-safe state. transport.js merges serializeSongState() into
// collectHostState() and hands the parsed object back to restoreSongState().
// =========================================
function cloneDeep(x) { return JSON.parse(JSON.stringify(x)); }

/** Opens or closes the Evolution panel of the Song tab. The stored value 'evolution' means open, 'structure' closed. */
function setGenMode(mode) {
  if (mode !== 'structure' && mode !== 'evolution') mode = 'structure';
  songGenMode = mode;
  const pe = document.getElementById('genPanelEvolution');
  if (pe) pe.hidden = (mode !== 'evolution');
  const be = document.getElementById('genModeEvolution');
  if (be) {
    be.classList.toggle('active', mode === 'evolution');
    be.textContent = (mode === 'evolution') ? 'Evolution ▾' : 'Evolution ▸';
    if (typeof be.setAttribute === 'function') be.setAttribute('aria-expanded', mode === 'evolution' ? 'true' : 'false');
  }
  if (typeof scheduleCacheState === 'function') scheduleCacheState();
  // Render the preview when switching to evolution mode (only then is the canvas visible).
  // Recompute on switch (start block/pool may have changed), then render.
  if (mode === 'evolution' && typeof renderEvolutionPreview === 'function') {
    try {
      if (typeof refreshEvolutionData === 'function') refreshEvolutionData();
      setTimeout(renderEvolutionPreview, 0);
    } catch (e) {}
  }
}

// song.evo <-> DOM controls. The DOM is the source of truth (evolution.js reads live from it);
// song.evo is its serialization. Field name -> control id.
const EVO_CONTROL_MAP = {
  iterations:   'evoIterations',
  mutation:     'evoMutation',
  drift:        'evoDrift',
  octDrift:     'octaveDriftEvo',
  grip:         'evoGrip',
  chaos:        'evoChaos',
  curve:        'evolutionCurve',
  style:        'evoMutationStyle',
  rootMode:     'evoRootMode',
  rootInterval: 'evoRootInterval',
  rootPalette:  'evoRootPalette',
  rootRange:    'evoRootRange',
  evoSeed:      'evoSeedValue',
  stretchEvo:   'exportStretchEvo'
};

function readEvoControlsFromDOM() {
  const evo = {};
  for (const key in EVO_CONTROL_MAP) {
    const el = document.getElementById(EVO_CONTROL_MAP[key]);
    if (el && typeof el.value === 'string') evo[key] = el.value;
  }
  const sb = document.getElementById('evoStartBlock');
  evo.startBlockId = (sb && sb.value) ? String(sb.value) : null;
  return evo;
}

function applyEvoControls(st) {
  if (!st || typeof st !== 'object') return;
  const evo = (st.evo && typeof st.evo === 'object') ? st.evo : null;
  for (const key in EVO_CONTROL_MAP) {
    const id = EVO_CONTROL_MAP[key];
    const el = document.getElementById(id);
    if (!el) continue;
    let v = (evo && typeof evo[key] === 'string' && evo[key].length > 0) ? evo[key] : null;
    if (v === null && typeof st[id] === 'string') v = st[id];   // flat control values of a state without song.evo
    if (v !== null) el.value = v;                                 // otherwise: the control default from index.html stays
  }
  // Refresh knob visuals + root-mode UI + preview (visual/data only — no edit).
  if (window.knobRefresh) {
    for (const key in EVO_CONTROL_MAP) {
      const id = EVO_CONTROL_MAP[key];
      if (typeof window.knobRefresh[id] === 'function') { try { window.knobRefresh[id](); } catch (e) {} }
    }
  }
  if (typeof updateEvoRootUI === 'function') { try { updateEvoRootUI(); } catch (e) {} }
  if (typeof renderEvolutionPreview === 'function') { try { setTimeout(renderEvolutionPreview, 0); } catch (e) {} }
}

/** True for the helper blocks of a song (derive.role: Intro, Outro, Breaks) — not a sensible start for an evolution. */
function isSongHelperBlock(b) { return !!(b && b.derive && b.derive.role); }

/** The letter blocks of a song (A = first, B = second, ...): the independent blocks of the pool — no helper block
 *  (Intro/Outro/Break) and no evolution block that was not adopted ("Evo 3" is a result, not a letter). */
function songLetterBlocks() {
  return blocks.filter((b) => !isSongHelperBlock(b) && !(b.origin && typeof b.origin === 'object' && b.origin.kind === 'evo'));
}

/** Fill the start-block dropdown from the block pool: every block except the helper blocks (Intro/Outro/Breaks).
 *  The start block is the block selected in the block line (the open block). While a helper block is open the
 *  previous choice stays; otherwise block A (the first letter block), then the first offered block; empty pool -> empty. */
function syncEvoStartBlockOptions() {
  const sel = document.getElementById('evoStartBlock');
  if (!sel) return;
  const prev = (sel.value && String(sel.value)) ? String(sel.value) : '';
  try { sel.innerHTML = ''; } catch (e) {}
  const offered = blocks.filter((b) => !isSongHelperBlock(b));
  for (const b of offered) {
    const opt = document.createElement('option');
    opt.value = b.id;
    opt.textContent = b.name || ('Block ' + b.id);
    sel.appendChild(opt);
  }
  const ids = new Set(offered.map(b => b.id));
  let choice = '';
  const ob = (typeof findOpenBlock === 'function') ? findOpenBlock() : null;
  if (ob && ids.has(ob.id)) choice = ob.id;                       // the selected block
  if (!choice && prev && ids.has(prev)) choice = prev;            // a helper block is open: keep the last start block
  if (!choice) { const a = songLetterBlocks()[0]; if (a) choice = a.id; }
  if (!choice && offered.length) choice = offered[0].id;
  sel.value = choice;
}

/**
 * Called by openBlock: selecting another block in the block line makes it the start block of the evolution.
 * A helper block (Intro/Outro/Break) does not change the start block. When the Evolution panel is open the
 * preview is recomputed for the new start block.
 */
function evoStartFollowOpenBlock(b) {
  const sel = document.getElementById('evoStartBlock');
  if (!sel || !b || isSongHelperBlock(b) || sel.value === b.id) return;
  sel.value = b.id;
  if (sel.value !== b.id) syncEvoStartBlockOptions();   // no such option yet (a new block): rebuild the list, it picks the open block
  const pe = document.getElementById('genPanelEvolution');
  if (pe && !pe.hidden) {
    if (typeof refreshEvolutionData === 'function') { try { refreshEvolutionData(); } catch (e) { console.error(e); } }
    if (typeof renderEvolutionPreview === 'function') { try { renderEvolutionPreview(); } catch (e) {} }
  }
}

/** Snapshot of the Song tab: block pool (with params and seed), arrangement and name counter. */
function serializeSongState() {
  const loop = (typeof getTlLoop === 'function') ? getTlLoop() : null;
  const snap = {
    blocks: cloneDeep(blocks),                       // [{id, name, type, params, seed, steps, edited, bars?, feel?, origin}]
    blockCounter: blockCounter,
    songSequence: (songEngine.followLengthChanges(), cloneDeep(songEngine.songSequence)), // [{blockId, startBeat, loopCount}]
    numerator: beatsPerBar(),                         // global time-signature numerator
    denominator: denominator(),                       // global time-signature denominator (2/4/8/16)
    openBlockId: openBlockId || null,
    genMode: songGenMode,                            // generator choice ('structure' | 'evolution')
    evoRunCounter: songEvoRunCounter,                // evolution-run counter (provenance runId)
    evo: readEvoControlsFromDOM(),                   // evo controls (DOM = source of truth)
    loopStart: loop ? loop.start : null,             // loop window (null = no loop)
    loopEnd:   loop ? loop.end   : null
  };
  // Marks in-memory undo/redo snapshots. Not enumerable, so it is never copied or saved.
  Object.defineProperty(snap, '_undoSnapshot', { value: true });
  return snap;
}

/** A saved block with only valid fields. Optional fields that are missing or invalid are left out. */
function restoredBlock(b) {
  return {
    id: b.id,
    name: b.name,
    // A block without a known type is classic; its stored steps play as saved.
    type: BLOCK_TYPES.includes(b.type) ? b.type : 'classic',
    params: (b.params && typeof b.params === 'object') ? cloneDeep(b.params) : null,
    seed: (Number.isFinite(b.seed) && b.seed >= 0) ? Math.floor(b.seed) : 0,
    steps: cloneDeep(b.steps),
    // hand-edited (locked); missing = false
    edited: (b.edited === true),
    // Stored length in bars; applied to regenerated steps. Missing or invalid = field dropped (generated length stays).
    ...(Number.isFinite(b.bars) && b.bars >= 1 ? { bars: b.bars } : {}),
    // Groove feel ('straight' | 'swing' | 'halftime'). Missing or invalid = field dropped (no feel applied).
    ...(isValidBlockFeel(b.feel) ? { feel: b.feel } : {}),
    ...(normalizeRamp(b.ramp) ? { ramp: normalizeRamp(b.ramp) } : {}),
    // Derived block link { parentId, recipe }. Missing or invalid = normal block.
    ...(normalizeDerive(b.derive) ? { derive: normalizeDerive(b.derive) } : {}),
    // Origin (evolution chain); null = normal block.
    origin: (b.origin && typeof b.origin === 'object') ? cloneDeep(b.origin) : null
  };
}

/** Drops derive links to a parent that is not in the pool, and links that form a loop (the steps stay as saved). */
function dropBrokenDeriveLinks(list) {
  const ids = new Set(list.map(b => b.id));
  for (const nb of list) {
    if (!nb.derive) continue;
    const seen = new Set([nb.id]);
    let cur = nb.derive.parentId, ok = ids.has(cur);
    while (ok && cur) {
      if (seen.has(cur)) { ok = false; break; }
      seen.add(cur);
      const p = list.find(x => x.id === cur);
      cur = (p && p.derive) ? p.derive.parentId : null;
    }
    if (!ok) delete nb.derive;
  }
}

/** Applies the saved time signature to the controls; missing or invalid values keep them. */
function restoreTimeSignature(st) {
  // Time-signature numerator; missing or invalid keeps the control as it is.
  const numEl = document.getElementById('numerator');
  if (numEl && Number.isInteger(st.numerator) && st.numerator >= 2 && st.numerator <= 16) {
    numEl.value = String(st.numerator);
    // Keep the editor's applied-numerator tracker in sync with the restored control.
    if (typeof neSyncNumeratorPrev === 'function') { try { neSyncNumeratorPrev(); } catch (e) {} }
  }

  // Time-signature denominator; missing or invalid keeps the control as it is. No tracker to
  // sync — the denominator only affects export ticks and playback tempo, not block lengths.
  const denEl = document.getElementById('denominator');
  if (denEl && Number.isInteger(st.denominator) && [2, 4, 8, 16].includes(st.denominator)) {
    denEl.value = String(st.denominator);
  }
}

/**
 * Replaces pool + arrangement with saved state. Validates the input and drops
 * orphan slots (unknown blockId); malformed entries are filtered out rather
 * than throwing. Returns true if any song data was applied.
 */
function restoreSongState(st) {
  if (!st || typeof st !== 'object') return false;
  if (st.blocks === undefined && st.songSequence === undefined) return false;

  const newBlocks = Array.isArray(st.blocks)
    ? st.blocks
        .filter(b => b && typeof b.id === 'string' && typeof b.name === 'string' && Array.isArray(b.steps) && b.steps.length > 0)
        .map(restoredBlock)
    : [];

  const ids = new Set(newBlocks.map(b => b.id));
  dropBrokenDeriveLinks(newBlocks);
  const slots = Array.isArray(st.songSequence)
    ? st.songSequence
        .filter(s => s && typeof s.blockId === 'string' && ids.has(s.blockId)
          && Number.isFinite(s.startBeat) && s.startBeat >= 0
          && Number.isFinite(s.loopCount) && s.loopCount >= 1)
        .map(s => ({ blockId: s.blockId, startBeat: Math.round(s.startBeat), loopCount: Math.round(s.loopCount) }))
    : [];

  blocks.length = 0;
  newBlocks.forEach(b => blocks.push(b));
  blockCounter = (Number.isFinite(st.blockCounter) && st.blockCounter >= 0)
    ? Math.floor(st.blockCounter) : newBlocks.length;
  // Evolution run counter; missing = 0.
  songEvoRunCounter = (Number.isFinite(st.evoRunCounter) && st.evoRunCounter >= 0)
    ? Math.floor(st.evoRunCounter) : 0;
  songEngine.songSequence = slots;

  restoreTimeSignature(st);

  // Loop window: restored without undo entry and without the song-end check; without the fields there is no loop.
  if (typeof tlApplyLoop === 'function') {
    const ls = st.loopStart, le = st.loopEnd;
    if (ls === undefined && le === undefined) {
      tlApplyLoop(null, null);
    } else {
      tlApplyLoop(ls, le);   // invalid values clear the loop inside tlApplyLoop
    }
  }

  // Selection is transient UI state — reset it, then re-render palette + timeline.
  if (typeof tlSetSelection === 'function') tlSetSelection([]);

  // Open the saved block (or the first one) with its type, params and seed, showing its stored steps. Nothing is
  // regenerated: a restore reproduces exactly what was saved.
  const wantOpen = (st.openBlockId && ids.has(st.openBlockId)) ? st.openBlockId : (newBlocks.length ? newBlocks[0].id : null);
  openBlockId = null;
  if (wantOpen) {
    try { openBlock(wantOpen); } catch (e) { console.error(e); }
  } else {
    sequence = [];
    if (typeof renderSequence === 'function') { try { renderSequence(); } catch (_) {} }
  }

  // song.evo -> controls. Undo/redo snapshots keep the current values; a restore from the host or a file applies them,
  // missing or invalid values give the control defaults.
  if (!st._undoSnapshot) applyEvoControls(st);

  // Generator choice: kept on undo/redo, applied on a restore.
  if (st._undoSnapshot) setGenMode(songGenMode);
  else setGenMode(st.genMode);

  renderSongTab();

  // song.evo.startBlockId -> #evoStartBlock. Here and not in applyEvoControls, because the
  // assignment must run AFTER syncEvoStartBlockOptions — that builds the options in renderSongTab()
  // exactly from `blocks`; before it a value without a matching option in the select would be
  // dropped and the fallback (open block) would win. Same condition as applyEvoControls: no
  // _undoSnapshot (undo/redo keep the current selection). Only if the block is in the pool — that
  // is exactly "the id exists as an option"; otherwise the previous behavior stays.
  if (!st._undoSnapshot && st.evo && typeof st.evo.startBlockId === 'string' && st.evo.startBlockId) {
    const sbSel = document.getElementById('evoStartBlock');
    if (sbSel && blocks.some(b => b.id === st.evo.startBlockId && !isSongHelperBlock(b))) sbSel.value = st.evo.startBlockId;
  }

  if (typeof neUpdateDiscardBtn === 'function') { try { neUpdateDiscardBtn(); } catch (e) {} }   // discard button follows the restored pool

  return true;
}
