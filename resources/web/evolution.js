// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
// Evolution: the chain of varied phrases and its preview.


// Holds the seed used for the last preview render, so that clicking
// "EXPORT EVOLUTION" right after a preview reproduces exactly that result.
let evoForcedSeed = null;
let evoDebounceTimer = null;
// Length in steps of every segment of the last generated chain (0 = start block), for the selection highlight.
let evoSegmentLens = [];

// =========================================
// EVOLUTION & MUTATION SYSTEM
// =========================================

/**
 * Renders a graphical piano-roll style preview of the full evolution chain
 * onto the evoPreviewCanvas, without touching playback or export.
 */
/** Segments of the preview that belong to the clips selected in the timeline: an evolution block stands for its
 *  origin.index, the start block for segment 0. Other clips have no part in the preview. */
function evoSelectedSegments() {
  const set = new Set();
  if (typeof tlSelectedIndices === 'undefined' || typeof songEngine === 'undefined') return set;
  const startId = document.getElementById('evoStartBlock')?.value;
  for (const i of tlSelectedIndices) {
    const slot = songEngine.songSequence[i];
    const b = slot && findBlock(slot.blockId);
    if (!b) continue;
    if (b.origin && b.origin.kind === 'evo') set.add(b.origin.index);
    else if (b.id === startId) set.add(0);
  }
  return set;
}

/**
 * Logic: Handles seed locking and generates the actual evolution data.
 * This should ONLY be called when parameters change or a refresh is requested.
 */
function refreshEvolutionData() {
  evoForcedSeed = parseInt(document.getElementById('evoSeedValue').value) || 0;
  const info = document.getElementById('evoPreviewInfo');
  try {
    currentEvoChain = generateEvolutionaryChain();
    if (info) info.textContent = '';   // clear the error message on success
  } catch (e) {
    console.error('Evolution generation failed:', e);
    // Clear the buffer — after an error, preview and export must not show a stale
    // chain of another start block. The export handler recomputes on an empty buffer
    // and lands in its own catch ("Error during export") on a repeated error.
    currentEvoChain = [];
    // A start block without params is expected for some states: show a short message.
    if (info && /startBlock\.params is missing/.test(String((e && e.message) || ''))) {
      info.textContent = 'Start block has no parameters';
    }
  }
}

/** Visible pitch range of the preview, like the piano roll: whole octaves (at least two) around the notes. */
function evoPreviewView(notes) {
  let viewCenter = 60;
  let viewRange = 24;
  if (notes.length > 0) {
    const midis = notes.map(s => s.midi);
    const minN = Math.min(...midis);
    const maxN = Math.max(...midis);
    viewCenter = (minN + maxN) / 2;
    const span = (maxN - minN) + 2; // small padding so notes don't touch the edge
    viewRange = Math.max(24, Math.ceil(span / 12) * 12); // round up to full octaves
  }
  return { viewCenter, viewRange };
}

/** Semitone stripes, and a faint orange behind the parts of the clips selected in the timeline. */
function evoDrawBackground(ctx, width, height, viewRange, pxPerStep) {
  const keyHeight = height / viewRange;
  for (let k = 0; k < viewRange; k++) {
    ctx.fillStyle = (k % 2 === 0) ? 'rgba(255, 255, 255, 0.03)' : 'rgba(0, 0, 0, 0.03)';
    ctx.fillRect(0, k * keyHeight, width, keyHeight);
  }
  const selected = evoSelectedSegments();
  if (!selected.size) return;
  ctx.fillStyle = 'rgba(255, 150, 40, 0.10)';
  let start = 0;
  evoSegmentLens.forEach((len, i) => {
    if (selected.has(i)) ctx.fillRect(start * pxPerStep, 0, len * pxPerStep, height);
    start += len;
  });
}

/** Notes on semitone rows, sized like in the piano roll, with the swing of the playback. */
function evoDrawNotes(ctx, chain, view, height, pxPerStep) {
  const keyHeight = height / view.viewRange;
  const halfRange = view.viewRange / 2;
  const viewCenter = view.viewCenter;
  const cssHeight = height;
  const GAP = 2;
  const swingFraction = (+document.getElementById('swing')?.value || 0) / 100;

  // Minimum rendered dimensions so notes stay visible even with many steps
  // or a wide pitch range: at least 2px tall, at least 1.5px wide.
  const MIN_NOTE_H = 2;
  const MIN_NOTE_W = 1.5;

  ctx.fillStyle = (parseInt(document.getElementById('evoChaos')?.value || 0) > 0) ? '#72B01D' : '#3498DB';
  for (let i = 0; i < chain.length; i++) {
    const s = chain[i];
    if (!s || !s.noteStart || s.rest || typeof s.midi !== 'number') continue;

    const noteY = (halfRange - (s.midi - viewCenter)) * keyHeight;
    if (noteY < 0 || noteY > cssHeight) continue;

    // Mirror the playback engine's swing timing: odd-numbered steps are
    // delayed by half a step times the swing amount.
    const swingOffset = (i % 2 === 1) ? pxPerStep * swingFraction * 0.5 : 0;
    const xPos = i * pxPerStep + swingOffset;
    const blockWidth = Math.max(MIN_NOTE_W, (s.holdSteps || 1) * pxPerStep - GAP);
    const noteH = Math.max(MIN_NOTE_H, keyHeight - 2);

    ctx.fillRect(xPos, noteY, blockWidth, noteH);
  }
}

/** Draws the chain that is already computed; safe on resize and zoom. */
function renderEvolutionPreview() {
  const canvas = document.getElementById('evoPreviewCanvas');
  const info = document.getElementById('evoPreviewInfo');
  if (!canvas) return;

  // A hidden panel has width 0; drawing into it would destroy the canvas content.
  const cssWidth = canvas.parentElement.clientWidth;

  // Compute only when needed — while the panel is hidden (width 0), no
  // refreshEvolutionData (exception: export, which recomputes by itself).
  if (cssWidth === 0) return;

  // Safety: If no data exists yet, generate it once
  if (!currentEvoChain || currentEvoChain.length === 0) {
    refreshEvolutionData();
  }

  const chain = currentEvoChain;
  const cssHeight = 140;
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.max(1, Math.round(cssWidth * dpr));
  canvas.height = Math.max(1, Math.round(cssHeight * dpr));
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const pxPerStep = Math.max(cssWidth / Math.max(chain.length, 1), 0.5);

  const css = getComputedStyle(document.documentElement);
  const bgColor = (css.getPropertyValue('--bg') || '#0a0a0a').trim();
  const accentColor = (css.getPropertyValue('--amber') || '#FFB000').trim();
  const lineColor = 'rgba(255,255,255,0.08)';

  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, cssWidth, cssHeight);

  const notes = chain.filter(s => s && s.noteStart && !s.rest && typeof s.midi === 'number');
  const view = evoPreviewView(notes);

  drawPianoKeys(document.getElementById('evoPianoKeys'), view.viewCenter, view.viewRange, currentRootMidi());

  evoDrawBackground(ctx, cssWidth, cssHeight, view.viewRange, pxPerStep);

  // 2. Block-boundary grid lines
  const blockLen = (typeof sequence !== 'undefined' && sequence.length) ? sequence.length : 16;
  const iterations = +document.getElementById('evoIterations').value || 1;

  ctx.strokeStyle = lineColor;
  ctx.lineWidth = 1;
  for (let b = 1; b < iterations; b++) {
    const x = Math.round(b * blockLen * pxPerStep) + 0.5;
    if (x > cssWidth) break;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, cssHeight);
    ctx.stroke();
  }

  evoDrawNotes(ctx, chain, view, cssHeight, pxPerStep);

  // 4. Orange repeat/block markers on top
  ctx.fillStyle = accentColor;
  for (let b = 0; b < iterations; b++) {
    const x = Math.round(b * blockLen * pxPerStep);
    if (x > cssWidth) break;
    ctx.fillRect(x, 0, 1, 6);
  }

  // An empty chain is the error state: the message set by refreshEvolutionData stays.
  if (info && chain.length > 0) {
    const totalSteps = chain.length;
    const lo = notes.length ? Math.min(...notes.map(s => s.midi)) : null;
    const hi = notes.length ? Math.max(...notes.map(s => s.midi)) : null;
    info.textContent = `${iterations} blocks · ${totalSteps} steps${lo !== null ? ` · pitch range ${midiToName(lo)}–${midiToName(hi)}` : ''}`;
  }
}


/**
 * Generates a set of allowed root notes within a specific range
 */
function buildRootPalette(rng, root, size, range) {
  const corridor = [];
  for (let i = -range; i <= range; i++) {
    corridor.push(root + i);
  }
  const result = [root];
  const pool = corridor.filter(m => m !== root).sort(() => rng.next() - 0.5);
  while (result.length < size && pool.length > 0) {
    result.push(pool.shift());
  }
  return result.sort((a, b) => a - b);
}

/** Evolutionary chain of phrases, with chaos tones in the arpeggiator palette. */
// ============================================================================
// EVOLUTION core: no DOM access, all inputs are parameters.
// musical = { mode, scaleKey, root, phraseLen, repeats, noteCount, minNoteLen,
// maxNoteLen, anchorPattern, anchorOnbeat, anchorMelodyPos, paletteSize,
// toneRange, maxInterval, density (0-1), arpChord, arpPattern, arpOctaves }
// evo     = { iterations, mutation (0-100), drift (0-100), grip (0-100), rootMode,
// rootInterval, rootPalette, rootRange, octDrift (0-100), chaos (0-100),
// curve, style, seed }
// startSequence = expanded steps of the start block; if empty, a phrase is built
// Returns [{ steps, root }, ...]: index 0 = copy of the start block (not expanded again),
// index >= 1 = evolved segments.
// ============================================================================
function evolveCore(startSequence, musical, evo) {
  const mode = musical.mode;
  const scaleKey = musical.scaleKey;
  const scale = SCALES[scaleKey];
  const root = parseInt(musical.root);
  const initialRoot = root; // Base root for absolute cycling
  const phraseLen = +musical.phraseLen;
  const repeats = +musical.repeats;
  const blockLen = phraseLen * repeats; // The full length of one sequence loop
  const iterations = +evo.iterations;
  const mutationRate = +evo.mutation / 100;
  const driftProb = +evo.drift / 100;
  const gripStrength = +evo.grip / 100;

  const rootShiftMode = evo.rootMode;
  const rootShiftInterval = parseInt(evo.rootInterval || "2");

  const seed = (evo.seed !== undefined && evo.seed !== null) ? evo.seed : 0;
  const rng = new RNG(seed);

  const noteCount  = +musical.noteCount;
  const minNoteLen = +musical.minNoteLen;
  const maxNoteLen = +musical.maxNoteLen;

  const anchorMidi = root;
  const anchorPattern = musical.anchorPattern;
  const anchorOnbeat = !!musical.anchorOnbeat;

  const paletteSize = parseInt(musical.paletteSize) || 3;
  const toneRange = parseInt(musical.toneRange) || 5;

  // --- EVO CHAOS ---
  const evoChaosAmount = parseFloat(evo.chaos || 0) / 100;
  const evoEffectivePaletteSize = evoChaosAmount > 0 ? Math.min(12, paletteSize + Math.round(evoChaosAmount * 6)) : paletteSize;
  const evoEffectiveToneRange   = evoChaosAmount > 0 ? Math.min(24, toneRange   + Math.round(evoChaosAmount * 12)) : toneRange;
  const evoEffectiveMaxInterval = evoChaosAmount > 0 ? Math.min(11, +musical.maxInterval + Math.round(evoChaosAmount * 6)) : +musical.maxInterval;

  let palette = (mode === 'classic' || mode === 'schulze' || mode === 'motivic' || mode === 'offbeat')
    ? buildPalette(rng, scale, evoEffectivePaletteSize, root, evoEffectiveToneRange)
    : null;

  // Chromatic contamination
  if (evoChaosAmount > 0 && palette) {
    const contaminants = Math.round(evoChaosAmount * 6);
    for (let i = 0; i < contaminants; i++) {
      const foreignNote = root + rng.int(-6, 6);
      if (foreignNote >= 24 && foreignNote <= 84) palette.push(foreignNote);
    }
    palette = [...new Set(palette)].sort((a, b) => a - b);
  }

  if (palette && palette.length < 2) {
    const fallback = Math.max(24, Math.min(84, root + (scale[1] !== undefined ? scale[1] : 2)));
    if (!palette.includes(fallback)) palette = [...palette, fallback].sort((a, b) => a - b);
  }

  // Offbeat Anchor mode: the anchor note itself stays fixed at the picked
  // pitch; instead the melody palette is octave-shifted to sit above,
  // below, or straddling that fixed anchor.
  const effectiveAnchorMidi = anchorMidi;
  if (mode === 'offbeat' && palette) {
    palette = shiftPaletteToAnchor(palette, anchorMidi, musical.anchorMelodyPos);
  }

  const params = {
    scale, root, phraseLen,
    maxInterval: evoEffectiveMaxInterval,
    density: +musical.density,
    weights: getWeights(scale.length),
    noteCount,
    minNoteLen,
    maxNoteLen,
    palette
  };

  const arpParams = {
    root: root % 12,
    chord: musical.arpChord,
    pattern: musical.arpPattern,
    octaves: musical.arpOctaves
  };

  // 1. STARTING STATE
  let fullCompositionSteps = [];
  let currentEvents = [];
  let currentRoot = root;
  const clampMidi = (m) => Math.max(24, Math.min(84, m));

  // Use the provided starting sequence as the absolute source for Block 0
  if (startSequence && startSequence.length > 0) {
    fullCompositionSteps = [...startSequence]; // BLOCK 0: Exact copy of the starting block

    // Extract events from the starting sequence to use as seed for subsequent mutations
    startSequence.forEach((s, idx) => {
      if (s.noteStart && !s.rest) {
        currentEvents.push({ start: idx, duration: s.holdSteps, midi: s.midi, degree: s.degree, octave: s.octave });
      }
    });
    // Update palette to match the actual notes used in the sequence —
    // but only when Chaos is off to prevent palette drift issues.
    if (params.palette && evoChaosAmount === 0) {
      const distinctTones = [...new Set(currentEvents.map(e => e.midi))].sort((a, b) => a - b);
      if (distinctTones.length >= 2) params.palette = distinctTones;
    }
  } else {
    // Fallback if no sequence is active
    if (mode === 'schulze') {
      const expanded = buildSchulzePhrase(rng, { ...params, octaveStart: 0 });
      currentEvents = [];
      expanded.forEach((s, idx) => { if(s.noteStart) currentEvents.push({start: idx, duration: s.holdSteps, midi: s.midi, degree: s.degree, octave: s.octave}); });
    } else if (mode === 'offbeat') {
      currentEvents = buildOffbeatPhrase(rng, { ...params, octaveStart: 0 }, effectiveAnchorMidi, anchorPattern, anchorOnbeat);
    } else if (mode === 'arp') {
      currentEvents = buildArpPhrase(rng, { phraseLen, density: params.density, maxNoteLen, chaosAmount: evoChaosAmount }, arpParams.root, arpParams.chord, arpParams.pattern, arpParams.octaves);
    } else if (mode === 'motivic') {
      currentEvents = buildMotivicPhrase(rng, { ...params, octaveStart: 0 });
    } else {
      currentEvents = buildPhrase(rng, { ...params, octaveStart: 0 });
    }
    fullCompositionSteps = expandEvents(currentEvents, blockLen);
  }

  const ROOT_SHIFTS = {
    free:       { type: 'random', vals: [3, -3, 4, -4, 5, -5, 7, -7] },
    thirds:     { type: 'random', vals: [3, -3, 4, -4] },
    fourths:    { type: 'random', vals: [5, -5] },
    // Cycle of 5ths: absolute semitone offsets from initial root, stepping +7 each time (mod 12).
    // After 12 steps the sequence returns to 0. Stays within one octave of origin.
    fifths:     { type: 'cycle',  vals: [0, 7, 2, 9, 4, 11, 6, 1, 8, 3, 10, 5] },
    alt_whole:  { type: 'cycle',  vals: [0, 2, 0, 2] },
    alt_semi:   { type: 'cycle',  vals: [0, 1, 0, 1] },
    modal_iii:  { type: 'cycle',  vals: [0, 4] },
    modal_iv:   { type: 'cycle',  vals: [0, 5] },
    circulating:{ type: 'cycle',  vals: [0, 7, 2, 9, 4, 11, 6, 0] },
    slow_osc:   { type: 'cycle',  vals: [0, 5, 0, 7] },
    pop_standard: { type: 'cycle', vals: [0, 7, 9, 5] },
    fifties:      { type: 'cycle', vals: [9, 5, 0, 7] },
    andalusian:   { type: 'cycle', vals: [0, -2, -3, -5] },
    minor_common: { type: 'cycle', vals: [9, 4, 5, 7] },
    jazz_standard:{ type: 'cycle', vals: [2, 7, 0, 5, 11, 4, 9, 0] },
    pachelbel:    { type: 'cycle', vals: [0, 7, 4, 2, 0, 7, 4, 2] },
    chromatic:    { type: 'cycle', vals: [0, 1, 2, 3, 4, 5, 6, 7] },
    pentatonic:   { type: 'cycle', vals: [0, 3, 5, 7, 10] }
  };

  const snapToPalette = (midi, tones) => {
    if (!tones || tones.length === 0) return clampMidi(midi);
    return tones.reduce((a, b) => Math.abs(b - midi) < Math.abs(a - midi) ? b : a);
  };

  // Builds every instance of the given scale's pitch classes across the
  // full usable MIDI range, sorted ascending. Used so Drift can step
  // note-by-note through the actual scale instead of in raw semitones.
  const buildScaleTones = (scaleIntervals, rootMidi) => {
    const pcs = [...new Set(scaleIntervals.map(iv => ((rootMidi + iv) % 12 + 12) % 12))];
    const tones = [];
    for (let m = 0; m <= 127; m++) {
      if (pcs.includes(m % 12)) tones.push(m);
    }
    return tones;
  };

  const curve = evo.curve;
  const mutationStyle = evo.style || 'walk';

  // Accumulates the gentle, gradual scale-step drift driven by "Drift".
  // Distinct from the sudden, full-octave leaps driven by "Oct Drift" below.
  let driftAccumulator = 0;

  // Segment 0 is the start block, copied as it is; the loop appends the evolved segments.
  const blocks = [{ steps: fullCompositionSteps, root: initialRoot }];

  // Block 0 is the start sequence, so the loop starts at 1.
  for (let i = 1; i < iterations; i++) {

    // 1. ROOT CALCULATION
    if (rootShiftMode !== 'none') {
      const config = ROOT_SHIFTS[rootShiftMode] || ROOT_SHIFTS.free;
      let targetRoot;
      if (config.type === 'cycle') {
        // Absolute offset from initial root
        const interval = config.vals[Math.floor(i / rootShiftInterval) % config.vals.length];
        targetRoot = initialRoot + interval;
      } else {
        // Relative walk for random mode
        const interval = config.vals[rng.int(0, config.vals.length - 1)];
        targetRoot = currentRoot + interval;
      }
      if (rootShiftMode === 'free') {
        const rRange = parseInt(evo.rootRange) || 7;
        const rPalSize = parseInt(evo.rootPalette) || 4;
        const rootPalette = buildRootPalette(rng, root, rPalSize, rRange);
        const snappedRoot = rootPalette.reduce((prev, curr) => Math.abs(curr - targetRoot) < Math.abs(prev - targetRoot) ? curr : prev);
        if (Math.abs(snappedRoot - root) <= rRange) targetRoot = snappedRoot;
      }
      const shift = targetRoot - currentRoot;
      currentRoot = targetRoot;
      params.root = currentRoot;
      // In Arp mode, keep arpParams.root in sync so the chord follows the root shift
      if (mode === 'arp') {
        arpParams.root = currentRoot % 12;
      }
      // Shift the palette and current events linearly
      if (params.palette) {
        params.palette = params.palette.map(p => clampMidi(p + shift));
      }
      currentEvents = currentEvents.map(e => {
        const shifted = clampMidi(e.midi + shift);
        return {...e, midi: params.palette ? snapToPalette(shifted, params.palette) : shifted};
      });
    }

    // 2. ARPEGGIO PALETTE UPDATE
    let arpTones = null;
    if (mode === 'arp') {
      const intervals = CHORD_TYPES[arpParams.chord] || [0,4,7];
      const octaves = parseInt(arpParams.octaves) || 2;
      const baseOct = 4;
      arpTones = [];
      for (let o = 0; o < octaves; o++) {
        for (const iv of intervals) {
          const midi = (baseOct + o) * 12 + arpParams.root + iv;
          if (midi >= 24 && midi <= 127) arpTones.push(midi);
        }
      }
      arpTones = [...new Set(arpTones)].sort((a, b) => a - b);

      // --- CHAOS: Inject contaminants into the evolution's arp palette ---
      if (evoChaosAmount > 0) {
        const contaminants = Math.round(evoChaosAmount * 6);
        for (let c = 0; c < contaminants; c++) {
          const foreignNote = (baseOct * 12 + arpParams.root) + rng.int(-evoChaosAmount * 12, evoChaosAmount * 12);
          if (foreignNote >= 24 && foreignNote <= 127) arpTones.push(foreignNote);
        }
        arpTones = [...new Set(arpTones)].sort((a, b) => a - b);
      }
    }

    const tones = mode === 'arp' ? arpTones : (params.palette && params.palette.length > 0 ? params.palette : null);
    const curveMult = getCurveMultiplier(curve, i, iterations);
    const effectiveMutationRate = mutationRate * curveMult;

    // DRIFT — gentle drift that steps note-by-note through the current
    // scale and accumulates gradually across blocks ("Drift" / evoDrift).
    const DRIFT_MAX_STEPS = scale.length; // roughly one octave of scale motion

    if (driftProb > 0.01 && rng.chance(driftProb)) {
      const scaleTones = buildScaleTones(scale, currentRoot);
      const stepFor = (midi, dir) => {
        let idx = 0, minDist = Infinity;
        for (let k = 0; k < scaleTones.length; k++) {
          const d = Math.abs(scaleTones[k] - midi);
          if (d < minDist) { minDist = d; idx = k; }
        }
        const newIdx = idx + dir;
        if (newIdx < 0 || newIdx >= scaleTones.length) return null;
        return scaleTones[newIdx];
      };

      const refTones = (mode === 'arp' && arpTones) ? arpTones : (params.palette || []);
      const allValues = [...refTones, ...currentEvents.map(e => e.midi)];
      const upResults   = allValues.map(m => stepFor(m, 1));
      const downResults = allValues.map(m => stepFor(m, -1));
      const canGoUp   = allValues.length > 0 && upResults.every(v => v !== null && v <= 84) && driftAccumulator + 1 <= DRIFT_MAX_STEPS;
      const canGoDown = allValues.length > 0 && downResults.every(v => v !== null && v >= 24) && driftAccumulator - 1 >= -DRIFT_MAX_STEPS;
      let dir = null;
      if (canGoUp && canGoDown) dir = rng.chance(0.5) ? 1 : -1;
      else if (canGoUp) dir = 1;
      else if (canGoDown) dir = -1;

      if (dir !== null) {
        driftAccumulator += dir;
        currentEvents = currentEvents.map(e => ({...e, midi: stepFor(e.midi, dir)}));
        if (mode === 'arp' && arpTones) arpTones.forEach((t, idx) => arpTones[idx] = stepFor(t, dir));
        else if (params.palette) params.palette.forEach((t, idx) => params.palette[idx] = stepFor(t, dir));
      }
    }

    // OCT DRIFT — sudden, full-octave transposition between blocks
    // ("Oct Drift" / octaveDriftEvo).
    const rawOctDriftValue = +(evo.octDrift ?? 0) || 0;
    const octaveDriftProbability = Math.max(0, Math.min(1, rawOctDriftValue / 100));

    if (octaveDriftProbability > 0.01 && rng.chance(octaveDriftProbability)) {
      const refTones = (mode === 'arp' && arpTones) ? arpTones : (params.palette || []);
      const allValues = [...refTones, ...currentEvents.map(e => e.midi)];
      const canGoUp   = allValues.length > 0 && allValues.every(m => m + 12 <= 84);
      const canGoDown = allValues.length > 0 && allValues.every(m => m - 12 >= 24);
      let driftDir = null;
      if (canGoUp && canGoDown) driftDir = rng.chance(0.5) ? 12 : -12;
      else if (canGoUp) driftDir = 12;
      else if (canGoDown) driftDir = -12;

      if (driftDir !== null) {
        currentEvents = currentEvents.map(e => ({...e, midi: e.midi + driftDir}));
        if (mode === 'arp' && arpTones) arpTones.forEach((t, idx) => arpTones[idx] = t + driftDir);
        else if (params.palette) params.palette.forEach((t, idx) => params.palette[idx] = t + driftDir);
      }
    }

    // 4. MUTATION & GRIP
    const mutateTone = (ev) => {
      if (!tones) return ev.midi;
      const currentIdx = tones.indexOf(ev.midi);
      if (currentIdx === -1) {
        let nearestIdx = 0, minDist = Infinity;
        for (let k = 0; k < tones.length; k++) {
          const dist = Math.abs(tones[k] - ev.midi);
          if (dist < minDist) { minDist = dist; nearestIdx = k; }
        }
        return tones[nearestIdx];
      }
      const useRandom = mutationStyle === 'random' || (mutationStyle === 'mix' && rng.chance(0.5));
      if (useRandom && tones.length > 1) {
        let newIdx; do { newIdx = rng.int(0, tones.length - 1); } while (newIdx === currentIdx);
        return tones[newIdx];
      }
      let step = rng.chance(0.5) ? 1 : -1;
      return tones[Math.max(0, Math.min(tones.length - 1, currentIdx + step))];
    };

    const enforcePaletteCoverage = (events, mutableIndices, rng) => {
      // Hard guard: never override if no mutable targets or palette is invalid
      if (!tones || tones.length < 2 || mutableIndices.length === 0) return events;

      const present = new Set(events.map(e => e.midi));
      const missing = tones.filter(t => !present.has(t));
      if (missing.length === 0) return events;

      const copy = events.map(e => ({...e}));
      missing.forEach((mt) => {
        // Only notes of the mutable pool are replaced.
        const targetIdx = mutableIndices[rng.int(0, mutableIndices.length - 1)];
        copy[targetIdx].midi = mt;
      });
      return copy;
    };

    // Grip decides which notes may change in this block.
    const mutableIndices = [];
    currentEvents = currentEvents.map((ev, idx) => {
      // Grip first, then mutation (the order fixes the random sequence).
      if (rng.chance(gripStrength)) return ev;

      // Mutation check
      if (tones && rng.chance(effectiveMutationRate)) {
        mutableIndices.push(idx);
        return {...ev, midi: mutateTone(ev)};
      }
      return ev;
    });

    // HARD GUARD: Only enforce palette coverage if mutation is active AND grip is not locking everything
    if (effectiveMutationRate > 0 && gripStrength < 1.0 && mutableIndices.length > 0) {
      currentEvents = enforcePaletteCoverage(currentEvents, mutableIndices, rng);
    }

    // 5. ADD EVOLVED BLOCK TO COMPOSITION
    const evolvedSteps = expandEvents(currentEvents, blockLen);
    fullCompositionSteps = fullCompositionSteps.concat(evolvedSteps);
    blocks.push({ steps: evolvedSteps, root: currentRoot });
  }
  return blocks;
}

// ============================================================================
// generateEvolutionaryChain(): reads the controls and returns the chain as one step array.
// ============================================================================
/** The start block is #evoStartBlock, else the open block. */
function generateEvolutionaryChain() {
  let startBlock = null;
  const sbEl = document.getElementById('evoStartBlock');
  if (sbEl && sbEl.value && typeof findBlock === 'function') {
    startBlock = findBlock(String(sbEl.value));
  }
  if (!startBlock && typeof findOpenBlock === 'function') startBlock = findOpenBlock();
  if (!startBlock || !Array.isArray(startBlock.steps) || startBlock.steps.length === 0) {
    throw new Error('generateEvolutionaryChain: no usable start block');
  }
  const evo = (typeof readEvoControlsFromDOM === 'function') ? readEvoControlsFromDOM() : {};
  const chain = evolveChain(startBlock, evo);
  evoSegmentLens = chain.map((b) => b.steps.length);
  return chain.reduce((all, b) => all.concat(b.steps), []);
}

// ============================================================================
// evolveChain(startBlock, evo) — public entry point. PURE:
// no DOM access, no globals (no currentMode etc.).
//   startBlock = { type, params, seed, steps } — block object from the block pool.
//                .type and .params are required; missing one => error.
//   evo        = evolution parameters in song.evo form (iterations, mutation, drift,
//                grip, ..., evoSeed). Seed rule: evo.evoSeed takes precedence over
//                evo.seed; if evoSeed is missing, evo.seed is used.
// Derives the start events itself from startBlock.steps and returns [{ steps, root }, ...]:
//   index 0 = copy of startBlock.steps (NOT re-expanded),
//   index >= 1 = evolved segments.
// ============================================================================
function evolveChain(startBlock, evo) {
  if (!startBlock || typeof startBlock !== 'object' || Array.isArray(startBlock)) {
    throw new Error('evolveChain: startBlock must be a block object { type, params, seed, steps } (no bare array)');
  }
  const steps = startBlock.steps;
  if (!steps || steps.length === 0) throw new Error('evolveChain: startBlock.steps is missing or empty');
  if (!startBlock.type) throw new Error('evolveChain: startBlock.type is missing (required field)');
  if (!startBlock.params) throw new Error('evolveChain: startBlock.params is missing (required field)');
  const e = evo || {};
  // Seed rule: evoSeed (song.evo form) takes precedence over seed; otherwise seed.
  const ev = Object.assign({}, e, { seed: (e.evoSeed !== undefined && e.evoSeed !== null) ? e.evoSeed : e.seed });
  // Evolve in the base register, then move the result back into the block's octave (index 0 stays the original).
  const off = (typeof octaveOffset === 'function') ? octaveOffset(startBlock.params) : 0;
  const params = Object.assign({}, startBlock.params, { mode: startBlock.type });
  if (!off) return evolveCore(steps, params, ev);
  const chain = evolveCore(shiftStepPitches(steps, -off), params, ev);
  return chain.map((seg, i) => Object.assign({}, seg, {
    steps: i === 0 ? JSON.parse(JSON.stringify(steps)) : shiftStepPitches(seg.steps, off)
  }));
}
