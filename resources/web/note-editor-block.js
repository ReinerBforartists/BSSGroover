// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
// Note editor, settings of the open block: type, length, feel, lock, derive box and the time signature controls.

/** Keep the #blockBars input in sync with the OPEN block: shows its length in bars
 *  (stored bars field when valid, otherwise the step count rounded up to whole bars),
 *  caps the max attribute at maxBars for the current steps per beat and disables the
 *  field when no block is open. Runs on every neUpdateDiscardBtn call. */
function neUpdateBarsInput() {
  const el = document.getElementById('blockBars');
  if (!el) return;
  const b = (typeof findOpenBlock === 'function') ? findOpenBlock() : null;
  const stepsPerBeat = Math.max(1, +document.getElementById('stepsPerBeat').value || 1);
  el.max = String(BLOCK_MAX_BARS);
  if (!b) { el.disabled = true; return; }
  el.disabled = (typeof isFollowingBlock === 'function') && isFollowingBlock(b);   // a follower's length comes from its parent
  const bars = Number.isFinite(b.bars) && b.bars >= 1
    ? Math.round(b.bars)
    : Math.max(1, Math.ceil(b.steps.length / ((typeof beatsPerBar === 'function' ? beatsPerBar() : 4) * stepsPerBeat)));
  el.value = String(bars);
}

/** Keep the #blockFeel select in sync with the OPEN block: shows its stored feel when
 *  valid ('straight'/'swing'/'halftime'), otherwise Straight. Disabled when no
 *  block is open. Runs on every neUpdateDiscardBtn call plus after a change in
 *  neInitFeelSelect. */
function neUpdateFeelSelect() {
  const el = document.getElementById('blockFeel');
  if (!el) return;
  const b = (typeof findOpenBlock === 'function') ? findOpenBlock() : null;
  if (!b) { el.disabled = true; return; }
  el.disabled = (typeof isFollowingBlock === 'function') && isFollowingBlock(b);   // a follower's feel comes from its parent
  el.value = (b.feel === 'swing' || b.feel === 'halftime') ? b.feel : 'straight';
}

/** Keep the chord selects (#blockChord root, #blockChordType) in sync with the OPEN block. The type box is
 *  hidden for the arpeggiator (its ARP bar has the chord list); both are disabled for a follower. */
function neUpdateChordSelect() {
  const el = document.getElementById('blockChord');
  if (!el) return;
  const type = document.getElementById('blockChordType');
  const b = (typeof findOpenBlock === 'function') ? findOpenBlock() : null;
  if (type && type.classList) type.classList.toggle('hidden', !!b && b.type === 'arp');
  const list = b ? chordOptions(b) : [];
  el.innerHTML = list.length ? list.map((o) => '<option value="' + o.value + '">' + o.name + '</option>').join('') : '<option value="0">–</option>';
  el.value = String(list.length ? normalizeChord(b.chord) : 0);
  const off = !list.length || ((typeof isFollowingBlock === 'function') && isFollowingBlock(b));
  el.disabled = off;
  if (type) { type.value = b ? normalizeChordType(b.chordType) : ''; type.disabled = off; }
}

/** Set the chord of the OPEN block: root offset in semitones and chord type ('' = Auto). A generated block is
 *  rebuilt with them; a hand-edited one has its notes recomputed. No-op (false) without a change. */
function neSetBlockChord(offset, type) {
  const b = (typeof findOpenBlock === 'function') ? findOpenBlock() : null;
  if (!b || !b.params || (typeof isFollowingBlock === 'function' && isFollowingBlock(b))) return false;
  const next = normalizeChord(offset), nextType = normalizeChordType(type);
  if (next === normalizeChord(b.chord) && nextType === normalizeChordType(b.chordType)) return false;
  if (next) b.chord = next; else delete b.chord;
  if (nextType) b.chordType = nextType; else delete b.chordType;
  if (b.edited === true) b.steps = chordSteps(b.steps, b.params.root % 12, next, nextType, chordScale(b));
  else regenerateBlockSteps(b);
  if (typeof refreshDerivedBlocks === 'function') refreshDerivedBlocks(b.id);
  sequence = b.steps;
  if (typeof neSelection !== 'undefined') neSelection = new Set();
  if (typeof renderSequence === 'function') { try { renderSequence(); } catch (e) { console.error(e); } }
  neAfterBlockChange(true);
  neUpdateDiscardBtn();
  return true;
}

function neInitChordSelect() {
  const sel = document.getElementById('blockChord'), type = document.getElementById('blockChordType');
  if (!sel || sel._neAttached) return;
  sel._neAttached = true;
  const apply = () => {
    try { neSetBlockChord(parseInt(sel.value, 10), type ? type.value : ''); neUpdateChordSelect(); } catch (e) { console.error(e); }
  };
  sel.addEventListener('change', apply);
  if (type) type.addEventListener('change', apply);
}

/** Keep the #blockType select in sync with the OPEN block. A follower takes its notes from the parent, so it has no
 *  type of its own to change. */
function neUpdateTypeSelect() {
  const el = document.getElementById('blockType');
  if (!el) return;
  const b = (typeof findOpenBlock === 'function') ? findOpenBlock() : null;
  if (!b) { el.disabled = true; return; }
  el.disabled = (typeof isFollowingBlock === 'function') && isFollowingBlock(b);
  el.value = BLOCK_TYPES.includes(b.type) ? b.type : 'classic';
}

/** Shows the controls of the open block's type. */
function neShowBlockType(b) {
  currentMode = b.type;
  if (typeof applyModeUI === 'function') applyModeUI();
  if (typeof renderBlockEditorPalette === 'function') { try { renderBlockEditorPalette(); } catch (e) { console.error(e); } }
  if (typeof renderSongTab === 'function') { try { renderSongTab(); } catch (e) { console.error(e); } }
}

/** Change the type of the OPEN block: the notes are generated anew from params + seed. Hand edits are lost, so
 *  an edited block asks first. */
async function neSetBlockType(type) {
  const b = (typeof findOpenBlock === 'function') ? findOpenBlock() : null;
  if (!b || !BLOCK_TYPES.includes(type) || type === b.type) return false;
  if (typeof isFollowingBlock === 'function' && isFollowingBlock(b)) return false;
  if (b.edited === true && !(await _bssgrooverConfirm('Change Block Type', 'The hand edits of this block will be replaced by new notes — continue?', 'Change'))) return false;
  const old = { type: b.type, steps: b.steps };
  try {
    b.type = type;
    regenerateBlockSteps(b);
    if (!b.steps || !b.steps.length) throw new Error('generator returned no steps');
  } catch (err) {
    b.type = old.type; b.steps = old.steps;
    if (typeof setStatus === 'function') setStatus('Type change failed: ' + ((err && err.message) || err), false);
    return false;
  }
  b.edited = false;
  adoptBlock(b);
  if (typeof refreshDerivedBlocks === 'function') refreshDerivedBlocks(b.id);
  sequence = b.steps;
  neShowBlockType(b);
  if (typeof renderSequence === 'function') { try { renderSequence(); } catch (e) { console.error(e); } }
  neAfterBlockChange(true);
  neUpdateDiscardBtn();
  return true;
}

function neInitTypeSelect() {
  const sel = document.getElementById('blockType');
  if (!sel || sel._neAttached) return;
  sel._neAttached = true;
  sel.addEventListener('change', () => {
    neSetBlockType(sel.value).then(neUpdateTypeSelect).catch((e) => console.error(e));
  });
}

/** Set the length of the OPEN block in bars. The value is rounded and clamped
 *  to [1, BLOCK_MAX_BARS]. No-op (false) when the step count already matches the target. The steps
 *  are resized via applyBlockBars; edited, params and seed stay untouched. */
function neSetBlockBars(bars) {
  const b = (typeof findOpenBlock === 'function') ? findOpenBlock() : null;
  if (!b) return false;
  if (typeof isFollowingBlock === 'function' && isFollowingBlock(b)) {   // length comes from the parent
    if (typeof setStatus === 'function') { try { setStatus('Derived block follows its parent — change the parent', false); } catch (e) {} }
    return false;
  }
  const v0 = Math.round(bars);
  if (!Number.isFinite(v0)) return false;   // NaN/Infinity input -> no change
  const stepsPerBeat = Math.max(1, +document.getElementById('stepsPerBeat').value || 1);
  const maxBars = BLOCK_MAX_BARS;
  const v = Math.min(maxBars, Math.max(1, v0));
  // Current length in whole bars; no change when the step count already matches.
  const currentBars = Math.max(1, Math.ceil(b.steps.length / ((typeof beatsPerBar === 'function' ? beatsPerBar() : 4) * stepsPerBeat)));
  if (v === currentBars) return false;
  b.bars = v;
  if (b.edited !== true) {   // generated block: the pattern repeats (with its variation) into the new length
    regenerateBlockSteps(b);
  } else if (typeof applyBlockBars === 'function') applyBlockBars(b);   // hand-edited: the existing bars are continued
  if (typeof refreshDerivedBlocks === 'function') refreshDerivedBlocks(b.id);
  sequence = b.steps;
  if (typeof renderBlockEditorPalette === 'function') { try { renderBlockEditorPalette(); } catch (e) {} }   // the chips show the length
  if (typeof renderSequence === 'function') { try { renderSequence(); } catch (e) { console.error(e); } }
  neAfterBlockChange(true);
  neUpdateDiscardBtn();
  return true;
}

/** Set the groove feel of the OPEN block. value must be '', 'straight',
 *  'swing' or 'halftime'; '' clears the stored feel field (which plays straight). No-op (false) when no block is open, the value is invalid or it
 *  equals the current feel. For a non-edited block, setting or clearing 'halftime'
 *  regenerates the steps from params + seed and applies the bars and feel afterwards;
 *  an edited block only changes the field (its hand-edited steps stay untouched). */
function neSetBlockFeel(value) {
  const b = (typeof findOpenBlock === 'function') ? findOpenBlock() : null;
  if (!b) return false;
  if (value !== '' && value !== 'straight' && value !== 'swing' && value !== 'halftime') return false;
  if (typeof isFollowingBlock === 'function' && isFollowingBlock(b)) {   // feel comes from the parent
    if (typeof setStatus === 'function') { try { setStatus('Derived block follows its parent — change the parent', false); } catch (e) {} }
    return false;
  }
  // Current feel: the stored field when valid, otherwise none ('').
  const current = (b.feel === 'straight' || b.feel === 'swing' || b.feel === 'halftime') ? b.feel : '';
  if (value === current) return false;
  if (value === '') delete b.feel;
  else b.feel = value;
  // Half-Time changes the generated steps: for a non-edited block, set or clear of
  // 'halftime' regenerates them from params + seed (like neDiscardEdits).
  if (b.edited !== true && (current === 'halftime' || value === 'halftime')) {
    regenerateBlockSteps(b);
    sequence = b.steps;
  }
  if (typeof refreshDerivedBlocks === 'function') refreshDerivedBlocks(b.id);
  if (typeof renderSequence === 'function') { try { renderSequence(); } catch (e) { console.error(e); } }
  neAfterBlockChange(true);
  neUpdateDiscardBtn();
  return true;
}

// Lock message "Block is hand-edited" as a temporary pill in #statPills
// (style .pill/.ne-lock-pill, the row next to the seed bar).
// updatePills() overwrites statPills on every render — so generateSequence() shows the
// pill AFTER the cosmetic refresh; the timer restores the stat pills afterwards.
let _neLockPillTimer = null;
function neShowBlockLockPill(text) {
  const pills = document.getElementById('statPills');
  if (!pills) return;
  const msg = (typeof text === 'string' && text) ? text : '🔒 Block is hand-edited — regeneration skipped. "Discard Edits" restores the generated state.';
  pills.innerHTML = '<span class="pill ne-lock-pill">' + msg + '</span>';   // msg: fixed strings only (no user input)
  clearTimeout(_neLockPillTimer);
  _neLockPillTimer = setTimeout(() => { if (typeof updatePills === 'function') updatePills(); }, 3000);
}

/** The lock (discard hand edits) is only visible for a hand-edited open block.
 *  Called on: hand edit (neCommitSteps), block switch (openBlock), pool cleanups without
 *  a block (deleteBlock/restoreSongState) and after discard. */
function neUpdateDiscardBtn() {
  const b = (typeof findOpenBlock === 'function') ? findOpenBlock() : null;
  const show = !!(b && b.edited === true);
  // Lock icon next to the parameters; the knobs are dimmed while the block is hand-edited.
  const lock = document.getElementById('blockLockIcon');
  if (lock) lock.hidden = !show;
  const panels = document.getElementById('ctlPanels');
  if (panels && panels.classList) panels.classList.toggle('ne-ctl-locked', show);
  const seedBtn = document.getElementById('seedRollBtn');
  if (seedBtn) seedBtn.classList.toggle('ne-ctl-locked', show);
  // The length field follows the same call sites as the discard button.
  if (typeof neUpdateBarsInput === 'function') { try { neUpdateBarsInput(); } catch (e) {} }
  if (typeof neUpdateFeelSelect === 'function') { try { neUpdateFeelSelect(); } catch (e) {} }
  if (typeof neUpdateTypeSelect === 'function') { try { neUpdateTypeSelect(); } catch (e) {} }
  if (typeof neUpdateChordSelect === 'function') { try { neUpdateChordSelect(); } catch (e) { console.error(e); } }
  if (typeof neUpdateDeriveBox === 'function') { try { neUpdateDeriveBox(); } catch (e) {} }
}

/** Derived-block box in the sidebar (#blockDeriveBox): visible only while the open block is linked
 *  to a parent; shows the parent's name and the transpose. Called on every neUpdateDiscardBtn call. */
function neUpdateDeriveBox() {
  const box = document.getElementById('blockDeriveBox');
  if (!box) return;
  const b = (typeof findOpenBlock === 'function') ? findOpenBlock() : null;
  const parent = (b && b.derive && typeof findBlock === 'function') ? findBlock(b.derive.parentId) : null;
  box.hidden = !parent;
  if (!parent) return;
  const lbl = document.getElementById('blockDeriveParent');
  if (lbl) lbl.textContent = parent.name + (b.edited === true ? ' (detached)' : '');
  // One numeric parameter per recipe (transpose / thin / fade); break has none -> row hidden.
  const spec = (typeof deriveParamSpec === 'function') ? deriveParamSpec(b.derive.recipe) : null;
  const row = document.getElementById('blockDeriveParamRow');
  if (row) row.hidden = !spec;
  if (!spec) return;
  const lblP = document.getElementById('blockDeriveParamLabel');
  if (lblP) lblP.textContent = spec.label;
  const inp = document.getElementById('blockDeriveParam');
  if (inp) {
    inp.min = String(spec.min); inp.max = String(spec.max);
    inp.value = String(b.derive.recipe[spec.field]);
    if (typeof inp.setAttribute === 'function') inp.setAttribute('data-tooltip', spec.tooltip);   // real newline: name line + description (like chip tooltips)
  }
}

/** Wire the derived-block controls: #blockDeriveParam (change) and #blockUnlinkBtn (click). */
function neInitDeriveControls() {
  const inp = document.getElementById('blockDeriveParam');
  if (inp && !inp._neAttached) {
    inp._neAttached = true;
    inp.addEventListener('change', () => {
      try {
        const b = (typeof findOpenBlock === 'function') ? findOpenBlock() : null;
        const n = parseInt(inp.value, 10);
        if (b && !Number.isNaN(n) && setDeriveParam(b.id, n)) {
          sequence = b.steps;
          if (typeof renderSequence === 'function') { try { renderSequence(); } catch (e) { console.error(e); } }
          if (typeof renderSongTab === 'function') { try { renderSongTab(); } catch (e) {} }
          neSaveAndRearm();
        }
        neUpdateDeriveBox();   // reverts a non-numeric entry, shows the clamped value
      } catch (e) { console.error(e); }
    });
  }
  const btn = document.getElementById('blockUnlinkBtn');
  if (btn && !btn._neAttached) {
    btn._neAttached = true;
    btn.addEventListener('click', () => {
      try {
        const b = (typeof findOpenBlock === 'function') ? findOpenBlock() : null;
        if (b && unlinkDerivedBlock(b.id)) {
          if (typeof renderSongTab === 'function') { try { renderSongTab(); } catch (e) {} }
          if (typeof scheduleCacheState === 'function') { try { scheduleCacheState(); } catch (e) {} }
          neUpdateDiscardBtn();   // Bars/Feel/derive box follow the new state
        }
      } catch (e) { console.error(e); }
    });
  }
}

/** 'Discard Edits' — discard hand edits, regenerate the block from params + seed.
 *  Only active for an edited block (otherwise no-op). Confirmation via _bssgrooverConfirm
 *  (project-io.js) because the hand edits are lost. Afterwards: redraw, scheduleCacheState(),
 *  rearmPlayback() — like neCommitSteps. */
async function neDiscardEdits() {
  const b = (typeof findOpenBlock === 'function') ? findOpenBlock() : null;
  if (!b || b.edited !== true) return;   // the button is not active in this state anyway
  let ok = false;
  try {
    if (typeof _bssgrooverConfirm === 'function') {
      ok = await _bssgrooverConfirm('Discard Edits',
        'The manual edits of this block will be lost. The block will be regenerated from its saved parameters and seed.',
        'Yes, discard', 'discardEdits');
    } else {
      ok = true;   // no dialog available (tests): continue
    }
  } catch (e) { console.error(e); return; }
  if (!ok) return;
  let newSteps;
  // A derived block is "discarded" back to its parent's state (re-linked), not to params + seed.
  const derivedParent = (b.derive && typeof findBlock === 'function') ? findBlock(b.derive.parentId) : null;
  try {
    newSteps = derivedParent ? deriveSteps(derivedParent.steps, b.derive.recipe) : buildBlockSteps(b);
    if (!Array.isArray(newSteps) || !newSteps.length) throw new Error('buildSteps returned no steps');
  } catch (err) {
    if (typeof setStatus === 'function') setStatus('Discard failed: ' + ((err && err.message) ? err.message : String(err)), false);
    return;   // edited stays true, steps unchanged
  }
  b.edited = false;
  b.steps = newSteps;
  if (derivedParent) {
    rederiveBlock(b);   // steps, bars and feel from the parent
  } else {
    if (typeof applyBlockBars === 'function') applyBlockBars(b);
    if (typeof applyBlockFeel === 'function') applyBlockFeel(b);
  }
  if (typeof refreshDerivedBlocks === 'function') refreshDerivedBlocks(b.id);
  sequence = b.steps;
  if (typeof renderSequence === 'function') { try { renderSequence(); } catch (e) { console.error(e); } }
  neAfterBlockChange(true);
  neUpdateDiscardBtn();
}

/** Wire the #blockBars length field: on change, apply the typed bar count to the open
 *  block via neSetBlockBars and resync the display. Non-numeric input is reverted by
 *  redrawing from the block; an unchanged value leaves the block untouched. */
function neInitBarsInput() {
  const el = document.getElementById('blockBars');
  if (!el || el._neAttached) return;
  el._neAttached = true;
  neSyncGridControls();
  neInitBeatsSelect();
  el.addEventListener('change', () => {
    try {
      const v = parseInt(el.value, 10);
      if (Number.isNaN(v)) { neUpdateBarsInput(); return; }
      neSetBlockBars(v);
      neUpdateBarsInput();
    } catch (e) { console.error(e); }
  });
}

/** Wire the #blockFeel select: on change, apply the chosen feel to the open block via
 *  neSetBlockFeel and resync the display. An unchanged value leaves the block untouched. */
function neInitFeelSelect() {
  const sel = document.getElementById('blockFeel');
  if (!sel || sel._neAttached) return;
  sel._neAttached = true;
  sel.addEventListener('change', () => {
    try {
      neSetBlockFeel(sel.value);
      neUpdateFeelSelect();
    } catch (e) { console.error(e); }
  });
}

// Last time-signature numerator applied to the blocks; initialized on first neInit call.
let neNumeratorPrev = (typeof beatsPerBar === 'function') ? beatsPerBar() : 4;

// Re-read #numerator into neNumeratorPrev without touching the blocks; presets and host-state restores set the select directly and must not replay the
// change flow. A value that does not parse to an integer in 2-16 leaves neNumeratorPrev
// unchanged.
function neSyncNumeratorPrev() {
  neSyncGridControls();
  const sel = document.getElementById('numerator');
  if (!sel) return;
  const v = parseInt(sel.value, 10);
  if (v >= 2 && v <= 16) neNumeratorPrev = v;
}

// Cells per beat the blocks were made for.
let neStepsPerBeatPrev = 0;

/** Presets and restores set the grid controls without events: take over the cell count and show the beats per bar. */
function neSyncGridControls() {
  neStepsPerBeatPrev = +document.getElementById('stepsPerBeat')?.value || 0;
  const beats = document.getElementById('beatsSelect');
  if (beats) beats.value = String(beatsPerBar());
}

/** A block without a stored length gets the one it has on the given grid, so a grid change can resize it. */
function neFixBlockBars(b, beats, stepsPerBeat) {
  if (!(b.bars >= 1)) b.bars = Math.max(1, Math.ceil(b.steps.length / (beats * stepsPerBeat)));
}

/** Pattern changed: every generated block keeps its bars and its phrase length in beats and is regenerated.
 *  Hand-edited and evolution blocks keep their steps, derived blocks follow their parent. */
function neApplyStepsPerBeat() {
  const neu = +document.getElementById('stepsPerBeat').value || 0;
  const old = neStepsPerBeatPrev;
  neStepsPerBeatPrev = neu;
  if (!old || !neu || neu === old) return;
  const open = findOpenBlock();
  for (const b of blocks) {
    if (b.edited === true || b.origin || !b.params || !(b.params.phraseLen > 0)) continue;
    neScalePhrase(b, beatsPerBar() * old, beatsPerBar() * neu);
    if (isFollowingBlock(b)) continue;
    neFixBlockBars(b, beatsPerBar(), old);
    regenerateBlockSteps(b);
  }
  for (const b of blocks.slice()) refreshDerivedBlocks(b.id);
  if (typeof renderBlockEditorPalette === 'function') { try { renderBlockEditorPalette(); } catch (e) { console.error(e); } }
}

// Exact phrase/bar ratio per block, so that rounding to whole cells does not add up over several grid changes.
const nePhraseExact = new Map();

/** A grid change keeps the ratio of phrase length to bar length (1, 1.5, 0.7 bars ...); oldBar and newBar are the cells
 *  of one bar. */
function neScalePhrase(b, oldBar, newBar) {
  const len = b.params.phraseLen;
  const known = nePhraseExact.get(b.id);
  const ratio = (known && known.len === len) ? known.ratio : len / oldBar;
  b.params.phraseLen = Math.max(4, Math.round(ratio * newBar));
  nePhraseExact.set(b.id, { len: b.params.phraseLen, ratio });
  if (b === findOpenBlock()) document.getElementById('phraseLen').value = String(b.params.phraseLen);
}

/** Beats per bar changed: the phrases of the generated and derived blocks follow. */
function neScalePhrasesForBeats(oldBeats, newBeats) {
  const spb = +document.getElementById('stepsPerBeat').value || 1;
  for (const b of blocks) {
    if (b.edited === true || b.origin || !b.params || !(b.params.phraseLen > 0)) continue;
    neScalePhrase(b, oldBeats * spb, newBeats * spb);
  }
}

/** Sidebar Steps/Beat: sets the beats per bar through the time-signature numerator. */
function neInitBeatsSelect() {
  const sel = document.getElementById('beatsSelect');
  if (!sel || sel._neAttached) return;
  sel._neAttached = true;
  sel.addEventListener('change', () => {
    const num = document.getElementById('numerator');
    num.value = sel.value;
    num.dispatchEvent(new Event('change'));
  });
}

/** Wire the #numerator select: on change, re-apply every block's stored bar length at the
 *  new numerator via applyBlockNumerator — non-edited blocks are regenerated from params +
 *  seed; an edited block keeps its hand edits and is cut or padded at the new target. */
function neInitNumeratorSelect() {
  const sel = document.getElementById('numerator');
  if (!sel || sel._neAttached) return;
  sel._neAttached = true;
  sel.addEventListener('change', () => {
    try {
      const neu = (typeof beatsPerBar === 'function') ? beatsPerBar() : 4;
      if (neu === neNumeratorPrev) return;
      for (const b of blocks) if (!isFollowingBlock(b)) neFixBlockBars(b, neNumeratorPrev, +document.getElementById('stepsPerBeat').value || 1);
      neScalePhrasesForBeats(neNumeratorPrev, neu);
      for (const b of blocks) applyBlockNumerator(b);
      for (const b of blocks.slice()) { if (typeof refreshDerivedBlocks === 'function') refreshDerivedBlocks(b.id); }   // followers: from their parents' new steps
      neNumeratorPrev = neu;
      neSyncGridControls();
      const open = (typeof findOpenBlock === 'function') ? findOpenBlock() : null;
      if (open) sequence = open.steps;
      if (typeof renderSequence === 'function') { try { renderSequence(); } catch (e) { console.error(e); } }
      neAfterBlockChange(true);
      neUpdateDiscardBtn();
      if (typeof neUpdateBarsInput === 'function') { try { neUpdateBarsInput(); } catch (e) {} }
    } catch (e) { console.error(e); }
  });
}

// Genre -> time signature and feel of new blocks.
const GENRE_NUMERATOR = { straight: 4, three_four: 3, swing: 4 };

/** Wire the #genreSelect: switching the genre sets the time signature (#numerator,
 *  replayed through neInitNumeratorSelect's change flow — existing blocks are resized) and the baseline Feel for NEW blocks (createBlock reads the
 *  select; existing blocks keep their stored feel). No-op when the value is unchanged.
 *  The numerator change handler is invoked directly (not via dispatchEvent) so it works
 *  in test harnesses where dispatchEvent is a no-op stub. */
function neInitGenreSelect() {
  const sel = document.getElementById('genreSelect');
  if (!sel || sel._neAttached) return;
  sel._neAttached = true;
  sel.addEventListener('change', () => {
    try {
      const num = GENRE_NUMERATOR[sel.value];
      if (num === undefined) return;   // unknown value: leave everything as it is
      const numSel = document.getElementById('numerator');
      if (!numSel || parseInt(numSel.value, 10) === num) return;
      numSel.value = String(num);
      // Invoke the bound change handler directly (same effect as a real 'change' event,
      // but works in harnesses where dispatchEvent is stubbed out).
      const l = numSel.listeners && numSel.listeners['change'];
      if (l && l.length) { l.forEach((fn) => fn.call(numSel, { target: numSel })); }
    } catch (e) { console.error(e); }
  });
}

/** Wire the #denominator select: it only scales the pulse length (secPerBeat =
 *  (4/denominator)*60/bpm), so no blocks or lengths are touched — the
 *  running playback just re-arms to pick up the new tempo mapping. */
function neInitDenominatorSelect() {
  const sel = document.getElementById('denominator');
  if (!sel || sel._neAttached) return;
  sel._neAttached = true;
  sel.addEventListener('change', () => {
    try {
      neSaveAndRearm();
    } catch (e) { console.error(e); }
  });
}

// =========================================================
// Keyboard shortcuts of the Note Editor (only while it is visible and no field has the focus):
// Ctrl/Cmd+C, X, V   copy, cut, paste (own clipboard; paste at the playhead, else at the start)
// Ctrl/Cmd+A         select all
// Del                delete the selection
// Arrows             nudge by one grid step or one semitone
// =========================================================
