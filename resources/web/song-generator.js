// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
//
// Song generator: structure codes, long takes and the evolution song.

// =========================================
// SONG GENERATOR — structure codes.
// Letters map to the block pool by position: A = Block 1, B = Block 2, C = Block 3.
// If the pool is too small for the structure, more blocks are generated first
// (current generative settings + fresh random seeds), so one click yields a full song.
// =========================================
const SONG_STRUCTURES = {
  'aaa':            'AAA',
  'aaba_short':     'AABA',
  'abab_short':     'ABAB',
  'chorus_first':   'BABCB',
  'standard_pop':   'ABABCB',
  'extended_pop':   'ABABCBB',
  'abcabc_short':   'ABCABC',
  'twelve_bar':     'AAAABBABBB',
  'aaba_long':      'AABAAABA',
  'abab_long':      'ABABABAB',
  'abcabc_long':    'ABCABCABCABC'
};

// Helper blocks of a song (derive.role): how each one is derived from its parent letter block.
const SONG_ROLE_RECIPES = { intro: { type: 'thin', every: 2 }, outro: { type: 'fade', to: 20 }, break: { type: 'break' } };

/** Block line in song order: Intro, each part followed by its Break, Outro, then all other blocks. */
function songSortBlockLine() {
  const helperOf = (role, parent) => blocks.find((b) => b.derive && b.derive.role === role && (!parent || b.derive.parentId === parent.id));
  const parts = songLetterBlocks().slice(0, 3);
  const order = [helperOf('intro'), ...parts.flatMap((p) => [p, helperOf('break', p)]), helperOf('outro')].filter(Boolean);
  const rest = blocks.filter((b) => !order.includes(b));
  blocks.splice(0, blocks.length, ...order, ...rest);
  if (typeof renderBlockEditorPalette === 'function') { try { renderBlockEditorPalette(); } catch (e) { console.error(e); } }
}

/** The blocks a song is made of. The letter blocks A, B, C are the first independent blocks of the pool (helper blocks
 *  with derive.role and evolution results do not count); missing letter and helper blocks are created. */
function ensureSongBlocks(opts) {
  opts = (opts && typeof opts === 'object') ? opts : {};
  const need = Math.max(1, Math.min(3, Math.round(opts.letters || 3)));
  while (songLetterBlocks().length < need) createBlock(Math.floor(Math.random() * 9999999));
  const letters = songLetterBlocks().slice(0, need);
  if (opts.fresh) letters.forEach((b, i) => { b.name = String.fromCharCode(65 + i); });
  if (opts.helpers === false) { songSortBlockLine(); return { letters, intro: null, outro: null, breaks: [] }; }
  const helper = (role, parent, name) =>
    blocks.find((b) => b.derive && b.derive.role === role && b.derive.parentId === parent.id)
    || newDerivedBlock(parent.id, SONG_ROLE_RECIPES[role], { name, role, noCapture: true });
  const intro = helper('intro', letters[0], 'Intro');
  const outro = helper('outro', letters[0], 'Outro');
  const breaks = letters.map((b) => helper('break', b, b.name + ' Break'));
  songSortBlockLine();
  if (opts.fresh) {
    openBlock(letters[0].id);
    if (typeof renderSongTab === 'function') { try { renderSongTab(); } catch (e) { console.error(e); } }
  }
  return { letters, intro, outro, breaks };
}

/** Lays out a song from a structure code with the blocks of ensureSongBlocks (A = block 1, B = block 2, ...). Unless
 *  opts.frame === false the song is Intro + structure + Outro, and every run of a letter ends with its Break. Missing
 *  blocks are created first. */
function generateSong(structureKey, opts) {
  const code = SONG_STRUCTURES[structureKey];
  if (!code) return;
  opts = (opts && typeof opts === 'object') ? opts : {};
  const frame = opts.frame !== false;
  if (typeof songUndoCapture === 'function') songUndoCapture('Song generated (' + code + ')');
  const prevOpen = openBlockId;
  const set = ensureSongBlocks({ letters: new Set([...code]).size, helpers: frame });
  songEngine.songSequence = [];
  if (frame && set.intro) songEngine.addSlot(set.intro.id);
  const chars = [...code];
  chars.forEach((ch, i) => {
    const li = ch.charCodeAt(0) - 65;
    if (set.letters[li]) songEngine.addSlot(set.letters[li].id);
    if (frame && chars[i + 1] !== ch && set.breaks[li]) songEngine.addSlot(set.breaks[li].id);   // end of a run: its Break
  });
  if (frame && set.outro) songEngine.addSlot(set.outro.id);
  // Creating blocks opened them; the block that was open before stays open.
  if (prevOpen && findBlock(prevOpen)) openBlock(prevOpen);
  // song regenerated -> the timeline selection is invalid, clear it.
  if (typeof tlSetSelection === 'function') { try { tlSetSelection([]); } catch (_) {} }
  renderSongTab();
  fitTimelineZoom();
}

// =========================================
// LONG TAKES (Berliner Schule): few sections, each one clip that loops many times (slot loopCount), so a sequence runs
// for minutes and changes only at the section borders.
// =========================================
const SONG_LONG_TAKES = {
  one_sequence:  { label: 'One Sequence',  parts: [['intro', 4], ['A', 48], ['outro', 4]] },
  slow_burn:     { label: 'Slow Burn',     parts: [['intro', 4], ['A', 16], ['A break', 1], ['B', 16], ['B break', 1], ['A', 16], ['A break', 1], ['outro', 4]] },
  two_movements: { label: 'Two Movements', parts: [['intro', 4], ['A', 24], ['A break', 1], ['B', 24], ['B break', 1], ['outro', 8]] },
  arch:          { label: 'Arch',          parts: [['intro', 4], ['A', 16], ['A break', 1], ['B', 16], ['B break', 1], ['C', 16], ['C break', 1], ['B', 16], ['B break', 1], ['A', 16], ['A break', 1], ['outro', 8]] }
};

/**
 * Lays out a long take (SONG_LONG_TAKES[key]): every part becomes one clip with its loop count, one after the
 * other. Missing blocks are created first (nothing is missing in a new project). One song-undo entry; the block
 * that was open stays open. Returns the number of clips (0 for an unknown key).
 */
function generateLongTake(takeKey) {
  const take = SONG_LONG_TAKES[takeKey];
  if (!take) return 0;
  if (typeof songUndoCapture === 'function') songUndoCapture('Long take generated (' + take.label + ')');
  const prevOpen = openBlockId;
  const letterCount = Math.max(...take.parts.map(([p]) => (/^[A-C]/.test(p) ? p.charCodeAt(0) - 64 : 1)));
  const set = ensureSongBlocks({ letters: letterCount });
  const pick = (part) => {
    if (part === 'intro') return set.intro;
    if (part === 'outro') return set.outro;
    const li = part.charCodeAt(0) - 65;
    return / break$/.test(part) ? set.breaks[li] : set.letters[li];
  };
  songEngine.songSequence = [];
  let beat = 0;
  for (const [part, loops] of take.parts) {
    const b = pick(part);
    if (!b) continue;
    const slot = { blockId: b.id, startBeat: beat, loopCount: loops };
    songEngine.songSequence.push(slot);
    beat += songEngine.slotSpanBeats(slot);
  }
  if (prevOpen && findBlock(prevOpen)) openBlock(prevOpen);
  if (typeof tlSetSelection === 'function') { try { tlSetSelection([]); } catch (_) {} }
  renderSongTab();
  fitTimelineZoom();
  return songEngine.songSequence.length;
}

/**
 * Evolution song generator. Start block -> chain of new blocks on the timeline.
 * - Start block missing: abort WITHOUT any change (no capture, no exception), status message only.
 * - The undo capture taken before all changes is the FIRST mutating action — a Ctrl+Z restores
 *   pool, slots and the runId counter.
 * - Blocks of previous evolution runs with origin.kind='evo' along with their slots are removed;
 *   adopted blocks (origin = null) stay. If the start block itself is a non-adopted evo block, it
 *   is exempt from deletion and adopted (origin = null) — then a normal block.
 * - Does NOT write to currentEvoChain — preview/export stay unchanged.
 */
function generateEvolutionSong(startBlockId) {
  const startBlock = findBlock(String(startBlockId || ''));
  if (!startBlock) {
    // abort without any change: no capture, no exception — status message only.
    if (typeof setStatus === 'function') { try { setStatus('Start block not found', false); } catch (e) {} }
    return null;
  }

  // COMPUTE the chain before the capture is taken — purely read-only. If evolveChain throws,
  // there is no undo entry and no change; status message + null returned.
  let chain;
  try {
    const evo = readEvoControlsFromDOM();        // song.evo form, seed under evoSeed
    chain = evolveChain(startBlock, evo);        // [{steps, root}, ...], index 0 = start block copy
  } catch (err) {
    if (typeof setStatus === 'function') {
      try { setStatus('Evolution failed: ' + ((err && err.message) ? err.message : String(err)), false); } catch (e) {}
    }
    return null;
  }

  // First MUTATING action: undo capture before all changes (pool, slots, runId).
  if (typeof songUndoCapture === 'function') songUndoCapture('Evolution generated');

  songEvoRunCounter++;
  const runId = songEvoRunCounter;

  // Start block protection — if it is a non-adopted evo block, it is exempt from deletion and
  // adopted (origin = null) so it survives as a normal block.
  if (startBlock.origin && typeof startBlock.origin === 'object' && startBlock.origin.kind === 'evo') {
    adoptBlock(startBlock);
  }

  // Remove previous evo blocks (non-adopted) along with their slots. Adopted ones stay.
  const deadIds = new Set(
    blocks.filter(b => b.id !== startBlock.id && b.origin && typeof b.origin === 'object' && b.origin.kind === 'evo').map(b => b.id)
  );
  if (deadIds.size > 0) {
    for (let i = blocks.length - 1; i >= 0; i--) if (deadIds.has(blocks[i].id)) blocks.splice(i, 1);
    for (const c of blocks) { if (c.derive && deadIds.has(c.derive.parentId)) delete c.derive; }   // followers of removed evo blocks stay as normal blocks
    for (let i = songEngine.songSequence.length - 1; i >= 0; i--) {
      if (deadIds.has(songEngine.songSequence[i].blockId)) songEngine.removeSlot(i);
    }
  }

  // openBlockId must stay valid: if its block was removed, open the start block.
  if (openBlockId && !findBlock(openBlockId)) {
    openBlockId = null;
    openBlock(startBlock.id);
  }

  // Rebuild the arrangement: slot for the start block, then one new block 'Evo i' each.
  songEngine.songSequence = [];
  songEngine.addSlot(startBlock.id);
  for (let i = 1; i < chain.length; i++) {
    const p = JSON.parse(JSON.stringify(startBlock.params || {}));   // copy — the start block stays unchanged
    if (p && typeof p === 'object') p.root = chain[i].root;
    const nb = newBlock(startBlock.type, p, startBlock.seed, {
      steps: chain[i].steps,
      origin: { kind: 'evo', runId: runId, index: i },
      name: 'Evo ' + i
    });
    songEngine.addSlot(nb.id);
  }

  // The start block stays the open one, so the preview keeps showing the chain of this song.
  openBlock(startBlock.id);
  renderSongTab();
  fitTimelineZoom();
  if (typeof scheduleCacheState === 'function') scheduleCacheState();
  return { runId: runId, blocks: chain.length - 1 };
}
