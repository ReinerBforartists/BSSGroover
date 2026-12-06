// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
// Note editor commands: the actions of the Edit menu and the keyboard shortcuts.

let neClipboard = null;   // module clipboard (copyNotes object), not the system clipboard

// =========================================================
// Shared edit actions of the Edit menu and the keyboard shortcuts.
// =========================================================

/** Select All: select all notes of the open block. */
function neSelectAll() {
  if (!sequence || sequence.length === 0) return false;
  neSelection = new Set(notesOf(sequence).map((n) => n.id));
  neRenderHighlight();
  return true;
}

/** Select None: clear the selection. */
function neSelectNone() {
  neClearSelection();
  return true;
}

/** Invert Selection (core: invertSelection(), pure — note-edit-core.js). */
function neInvertSelection() {
  if (!sequence || sequence.length === 0) return false;
  const allIds = notesOf(sequence).map((n) => n.id);
  neSelection = new Set(invertSelection(allIds, Array.from(neSelection)));
  neRenderHighlight();
  return true;
}

/** Copy: selection into the module clipboard. false = no selection. */
function neDoCopy() {
  if (neSelection.size === 0) return false;
  neClipboard = copyNotes(sequence, Array.from(neSelection));
  if (typeof setStatus === 'function') setStatus('Copied: ' + neClipboard.notes.length + ' note(s)', false);
  return true;
}

/** Cut: copy + delete (one commit). false = no selection. */
function neDoCut() {
  if (neSelection.size === 0) return false;
  const ids = Array.from(neSelection);
  const cut = cutNotes(sequence, ids);                          // copy + delete
  neClipboard = cut.clip;
  neCommitSteps(cut.steps);                                     // exactly one commit per action
  neSelection = new Set();
  if (typeof setStatus === 'function') setStatus('Selection: ' + ids.length + ' note(s)', false);
  return true;
}

/** Paste: clipboard at the playhead (otherwise block start); new notes = new selection.
 *  Returns the pasteNotes report object ({placed, skipped, replaced}) or null (empty). */
function neDoPaste() {
  if (!neClipboard || !neClipboard.notes.length) { if (typeof setStatus === 'function') setStatus('Paste: clipboard empty', false); return null; }
  const at = nePasteStepAtPlayhead();
  const res = pasteNotes(sequence, neClipboard, at);            // report contract (skipped/replaced/newIds)
  if (res.placed === 0) { if (typeof setStatus === 'function') setStatus('Paste: ' + res.skipped + ' note(s) discarded — outside the phrase', false); return res; }
  neCommitSteps(res.steps);                                      // exactly one commit per action
  // Set the selection AFTER the commit: renderSequence() -> neOnRender() clears the
  // selection on sequence change; set earlier it would be gone immediately.
  neSelection = new Set(res.newIds);                             // inserted notes = new selection
  if (typeof neRenderHighlight === 'function') neRenderHighlight();
  if (typeof setStatus === 'function') setStatus('Inserted: ' + res.placed + ' note(s)' + (res.replaced ? ' (' + res.replaced + ' replaced)' : '') + (res.skipped ? ' (' + res.skipped + ' discarded)' : ''), false);
  return res;
}

/** Delete: delete the selection (one commit). false = no selection. */
function neDoDelete() {
  if (neSelection.size === 0) return false;
  const ns = removeNotes(sequence, Array.from(neSelection));
  const n = neSelection.size;
  neSelection = new Set();
  neCommitSteps(ns);                                             // exactly one commit per action
  if (typeof setStatus === 'function') setStatus('Deleted: ' + n + ' note(s)', false);
  return true;
}

/** Nudge: move the selection by (dStep,dMidi) (atomic, core report contract).
 *  Returns the nudgeNotes report object (on error: {error}) or null (no selection). */
function neDoNudge(dStep, dMidi) {
  if (neSelection.size === 0) return null;
  const ids = Array.from(neSelection);
  const res = nudgeNotes(sequence, ids, dStep, dMidi);          // atomic (report contract)
  if (res.error) { if (typeof setStatus === 'function') setStatus('Nudge failed: ' + res.error, false); return res; }
  // nudgeNotes always returns a NEW array when ids>0 — reference equality therefore does
  // NOT detect "nothing moved". It is counted instead (moved=0 -> original position), then no commit.
  if (res.moved === 0) { return res; }
  neCommitSteps(res.steps);                                    // exactly one commit per action
  // Set the selection AFTER the commit (neOnRender() clears it on sequence change).
  neSelection = new Set(res.newIds);
  if (typeof neRenderHighlight === 'function') neRenderHighlight();
  return res;
}

/** Toggle the slide flag of the selection: if every selected note already slides it is removed, otherwise it is set. One commit. */
function neDoToggleSlide() {
  if (!sequence || sequence.length === 0) return false;
  if (neSelection.size === 0) { if (typeof setStatus === 'function') setStatus('Slide: no selection', false); return false; }
  const ids = Array.from(neSelection);
  const all = notesOf(sequence).filter((n) => neSelection.has(n.id)).every((n) => n.slide === true);
  let next;
  try { next = setSlide(sequence, ids, !all); } catch (err) { console.error(err); return false; }
  const keep = new Set(neSelection);
  neCommitSteps(next);
  neSelection = keep;
  if (typeof neRenderHighlight === 'function') neRenderHighlight();
  if (typeof setStatus === 'function') setStatus((all ? 'Slide removed from ' : 'Slide set on ') + keep.size + ' note(s)', false);
  return true;
}

/** Edit menu onOpen — disabled states per active tab.
 *  Block tab = note commands + block stack (open block); song tab = undo/redo on the
 *  song stack (undo.js), all note commands disabled; engine tab = everything disabled
 *  (no active target). Which tab uses which stack: block tab ONLY the block-undo.js
 *  stacks per block ID, song tab ONLY undo.js. */
function neEditMenuRefresh() {
  const set = (id, disabled) => { const el = document.getElementById(id); if (el) el.disabled = !!disabled; };
  const noteItems = ['editSelectAllBtn', 'editSelectNoneBtn', 'editInvertSelectionBtn',
    'editCopyBtn', 'editCutBtn', 'editPasteBtn', 'editDiscardBtn'];
  // The note-only commands (and their separators) are not shown in the Song tab.
  const inSong = typeof currentSection !== 'undefined' && currentSection === 'song';
  noteItems.slice(3).forEach((id) => {
    const el = document.getElementById(id);
    if (!el || !el.style) return;
    el.style.display = inSong ? 'none' : '';
    const sep = el.previousElementSibling;
    if (sep && sep.classList && sep.classList.contains('add-block-menu-sep')) sep.style.display = inSong ? 'none' : '';
  });
  if (typeof currentSection !== 'undefined' && currentSection === 'song') {
    set('editUndoBtn', !((typeof _undoStack !== 'undefined') ? _undoStack.length > 0 : false));
    set('editRedoBtn', !((typeof _redoStack !== 'undefined') ? _redoStack.length > 0 : false));
    // Selection commands in the song tab:
    // Select All/Invert active for a non-empty sequence, Select None only with an existing
    // timeline selection; the other note commands stay disabled.
    const hasClips = (typeof songEngine !== 'undefined') && songEngine.songSequence.length > 0;
    const hasTlSel = (typeof tlSelectedIndices !== 'undefined') && tlSelectedIndices.size > 0;
    set('editSelectAllBtn', !hasClips);
    set('editSelectNoneBtn', !hasTlSel);
    set('editInvertSelectionBtn', !hasClips);
    ['editCopyBtn', 'editCutBtn', 'editPasteBtn', 'editDiscardBtn'].forEach((id) => set(id, true));
    return;
  }
  if (typeof currentSection !== 'undefined' && currentSection === 'synth') {
    set('editUndoBtn', true);
    set('editRedoBtn', true);
    noteItems.forEach((id) => set(id, true));
    return;
  }
  // Block tab (default): state of the open block.
  const b = (typeof findOpenBlock === 'function') ? findOpenBlock() : null;
  const hasNotes = !!(sequence && sequence.length > 0);
  const sel = neSelection.size;
  set('editSelectAllBtn', !hasNotes);
  set('editSelectNoneBtn', sel === 0);
  set('editInvertSelectionBtn', !hasNotes);
  set('editCopyBtn', sel === 0);
  set('editCutBtn', sel === 0);
  set('editPasteBtn', !(neClipboard && neClipboard.notes.length));
  const openId = b ? b.id : null;
  set('editUndoBtn', !openId || (typeof blockUndoCanUndo !== 'function') || !blockUndoCanUndo(openId));
  set('editRedoBtn', !openId || (typeof blockUndoCanRedo !== 'function') || !blockUndoCanRedo(openId));
  set('editDiscardBtn', !(b && b.edited === true));
}

/** Block tab active? (#seqSection not hidden). */
function neBlockTabActive() {
  const pane = document.getElementById('seqSection');
  return !!pane && !pane.hidden;
}

/** Insertion position — playhead (loop fraction from render.js) converted to steps and
 *  quantized to the snap grid; no cursor (-1) -> block start step 0. */
function nePasteStepAtPlayhead() {
  if (sequence && sequence.length > 0 && typeof getPlayheadFrac === 'function') {
    const frac = getPlayheadFrac();
    if (frac >= 0) {
      let st = Math.floor(frac * sequence.length);
      if (st > sequence.length - 1) st = sequence.length - 1;
      return quantizeStep(st, neCurrentGrid());
    }
  }
  return 0;   // fallback: block start
}

/** Shortcut logic (pure dispatch layer on the core functions). true = handled
 *  (UI should preventDefault), false = ignore. */
function neHandleKey(e) {
  if (!e || !e.key) return false;
  if (!neBlockTabActive()) return false;   // block tab only
  const t = e.target && e.target.tagName;
  if (t === 'INPUT' || t === 'TEXTAREA' || t === 'SELECT') return false;   // not inside input fields
  const report = (msg) => { if (typeof setStatus === 'function') setStatus(msg, false); };
  const ctrl = !!(e.ctrlKey || e.metaKey);
  const key = e.key;
  if (!sequence || sequence.length === 0) return false;

  // Undo/redo on the block stack of the OPEN block (block-undo.js).
  // The song tab stays with undo.js (its guard there: currentSection === 'song'); here only
  // the block-tab guard above applies — the two stacks do not touch each other.
  if (ctrl && !e.altKey && (key === 'z' || key === 'Z')) {
    const dir = e.shiftKey ? 'redo' : 'undo';
    if (!neBlockUndoPerform(dir)) report(dir === 'undo' ? 'Nothing to undo' : 'Nothing to redo');
    return true;   // consumed in the block tab (no browser default)
  }
  if (ctrl && !e.altKey && (key === 'y' || key === 'Y')) {
    if (!neBlockUndoPerform('redo')) report('Nothing to redo');
    return true;
  }

  // The other shortcuts call the same actions as the Edit menu.
  if (ctrl && (key === 'a' || key === 'A')) {
    return neSelectAll();
  }
  if (e.altKey && !ctrl && (key === 'a' || key === 'A')) {
    neSelectNone();
    return true;
  }
  if (ctrl && !e.altKey && (key === 'i' || key === 'I')) {
    neInvertSelection();
    return true;
  }
  if (ctrl && (key === 'c' || key === 'C')) {
    return neDoCopy();
  }
  if (ctrl && (key === 'x' || key === 'X')) {
    return neDoCut();
  }
  if (ctrl && (key === 'v' || key === 'V')) {
    const res = neDoPaste();
    return res !== null;   // attempt counted (also for 'clipboard empty'/all discarded)
  }
  if (key === 'Delete' || key === 'Backspace') {
    return neDoDelete();
  }
  if (key === 'ArrowLeft' || key === 'ArrowRight' || key === 'ArrowUp' || key === 'ArrowDown') {
    const grid = neCurrentGrid();
    let dStep = 0, dMidi = 0;
    if (key === 'ArrowLeft') dStep = -grid;                        // one grid step
    else if (key === 'ArrowRight') dStep = grid;
    else if (key === 'ArrowUp') dMidi = +1;                        // semitone up
    else dMidi = -1;                                               // semitone down
    const res = neDoNudge(dStep, dMidi);
    return res !== null;   // attempt counted (also on collision/boundary — steps unchanged)
  }
  return false;
}

/** Thin wiring — document keydown. */
function neInitKeyboard() {
  neInitZoom();
  if (document._neKeyAttached) return;
  document._neKeyAttached = true;
  const slideBtn = document.getElementById('neSlideBtn');
  if (slideBtn && slideBtn.addEventListener) slideBtn.addEventListener('click', () => { try { neDoToggleSlide(); } catch (err) { console.error(err); } });
  neInitVelPanel();
  document.addEventListener('keydown', (e) => {
    try { if (neHandleKey(e) && e.preventDefault) e.preventDefault(); } catch (err) { console.error(err); }
  });
}
