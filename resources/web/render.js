// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
// Canvas drawing: piano keys, piano roll, playhead and the status pills.

// Pointer geometry of the scaled canvas (select-popup.js); identity fallbacks when it is not loaded (tests).
var uiScale = (typeof uiScale === 'function') ? uiScale : function () { return 1; };
var uiRect = (typeof uiRect === 'function') ? uiRect : function (el) { return el.getBoundingClientRect(); };
var uiX = (typeof uiX === 'function') ? uiX : function (e) { return e.clientX; };
var uiY = (typeof uiY === 'function') ? uiY : function (e) { return e.clientY; };

// =========================================
// UI RENDERING & CANVAS ENGINE
// =========================================

/**
 * Draws a piano strip with a flexible number of keys centered around a value.
 * @param {HTMLCanvasElement} canvas - The piano keys canvas
 * @param {number} centerMidi - The MIDI value that should be in the exact center
 * @param {number} viewRange - Total number of keys to draw (e.g., 24 or 36)
 */
function drawPianoKeys(canvas, centerMidi, viewRange, rootMidi) {
  if (!canvas) return;
  const rect = uiRect(canvas);

  const dpr = window.devicePixelRatio || 1;
  canvas.width = rect.width * dpr;
  canvas.height = rect.height * dpr;
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);

  const keyHeight = rect.height / viewRange;
  const blackPC = new Set([1, 3, 6, 8, 10]);
  const halfRange = viewRange / 2;
  const css = getComputedStyle(document.documentElement);
  const accentColor = (css.getPropertyValue('--amber') || '#FFB000').trim();
  const hasRoot = typeof rootMidi === 'number';
  const roundedRoot = hasRoot ? Math.round(rootMidi) : null;

  ctx.clearRect(0, 0, rect.width, rect.height);

  // Draw from center + halfRange (top) down to center - halfRange (bottom)
  for (let i = halfRange; i >= -halfRange; i--) {
    // Math.round prevents floating point centerMidi from breaking the pitch class check
    const midi = Math.round(centerMidi + i);
    const y = (halfRange - i) * keyHeight;
    const pc = ((midi % 12) + 12) % 12;
    const isBlack = blackPC.has(pc);
    const isRoot = hasRoot && midi === roundedRoot;

    ctx.fillStyle = isRoot ? accentColor : (pc === 0 ? '#9AD4FF' : '#e0e0e0');   // C keys: blue, visible even when zoomed out
    ctx.fillRect(0, y, rect.width, keyHeight - 1);
    ctx.strokeStyle = '#ccc';
    ctx.strokeRect(0, y, rect.width, keyHeight - 1);

    if (isBlack && !isRoot) {
      ctx.fillStyle = '#1a1a1a';
      ctx.fillRect(0, y, rect.width * 0.6, keyHeight - 1);
    } else if (isBlack && isRoot) {
      // Keep the root highlight visible but still indicate it was a black key
      ctx.fillStyle = accentColor;
      ctx.globalAlpha = 0.55;
      ctx.fillRect(0, y, rect.width * 0.6, keyHeight - 1);
      ctx.globalAlpha = 1;
    }
    // Octave label on every C, so the position stays readable while scrolling.
    if (pc === 0 && keyHeight >= 7 && ctx.fillText) {
      ctx.fillStyle = '#1a1a1a';
      ctx.font = Math.min(11, keyHeight) + 'px sans-serif';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText('C' + Math.floor(midi / 12), rect.width - 2, y + keyHeight / 2);
    }
  }
}

/**
 * Resizes the visible canvas backing store to match its CSS size * dpr,
 * but only when the size actually changed — resetting canvas.width/height
 * tears down the whole GPU texture and is expensive to do every frame.
 */
function ensureSeqCanvasSize(canvas) {
  const rect = uiRect(canvas);
  const dpr = window.devicePixelRatio || 1;
  const neededW = Math.max(1, Math.round(rect.width * dpr));
  const neededH = Math.max(1, Math.round(rect.height * dpr));
  if (canvas.width !== neededW || canvas.height !== neededH) {
    canvas.width = neededW;
    canvas.height = neededH;
  }
  return { rect, dpr, neededW, neededH };
}

/**
 * Draws the static content (zebra stripes, grid, repeat markers, note
 * blocks) into the offscreen seqBgCanvas. This is the expensive part
 * (up to a couple thousand note/grid draws) and should only run when the
 * sequence, view, or canvas size actually changes — NOT on every playback
 * step.
 */
function seqGridStepsPerBeat() {
  return Math.max(1, parseInt(document.getElementById('stepsPerBeat')?.value) || 1);
}

function seqGridBeatsPerBar() {
  return (typeof beatsPerBar === 'function') ? beatsPerBar() : 4;
}

/** Key of the grid settings the cached background depends on besides the sequence itself. */
function seqGridKey() {
  return seqGridStepsPerBeat() + ':' + seqGridBeatsPerBar();
}

function renderSequenceBackground() {
  if (!sequence || sequence.length === 0) return null;

  const canvas = document.getElementById('mainSeqCanvas');
  if (!canvas) return null;

  const { rect, dpr, neededW, neededH } = ensureSeqCanvasSize(canvas);

  if (!seqBgCanvas) seqBgCanvas = document.createElement('canvas');
  if (seqBgCanvas.width !== neededW || seqBgCanvas.height !== neededH) {
    seqBgCanvas.width = neededW;
    seqBgCanvas.height = neededH;
  }
  const ctx = seqBgCanvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // --- VIEW CONFIGURATION ---
  // Always derive view range from actual notes so Chaos/Arp notes outside
  // a fixed window are never clipped. seqViewGeometry() in note-edit-core.js is the
  // single source of truth — the hit-test (clicks) uses the same geometry and hits
  // exactly what is drawn.
  if (!(rect.width > 0 && rect.height > 0)) return null;   // hidden tab: drawn when it is shown again
  const seqGeom = seqViewGeometry(sequence, rect.width, rect.height, currentRootMidi(),
    (typeof neVerticalView === 'function') ? neVerticalView() : null);
  const viewRange = seqGeom.viewRange;
  const viewCenter = seqGeom.viewCenter;
  const keyHeight = seqGeom.keyHeight;
  const halfRange = seqGeom.halfRange;
  const totalSteps = seqGeom.totalSteps;
  const pxPerStep = seqGeom.pxPerStep;

  // Sync Piano Keys
  const pianoCanvas = document.getElementById('seqPianoKeys');
  if (pianoCanvas) {
    drawPianoKeys(pianoCanvas, viewCenter, viewRange, currentRootMidi());
  }

  // 1. Clear and Draw Horizontal Zebra Stripes
  ctx.clearRect(0, 0, rect.width, rect.height);
  for (let k = 0; k < viewRange; k++) {
    ctx.fillStyle = (k % 2 === 0) ? 'rgba(255, 255, 255, 0.03)' : 'rgba(0, 0, 0, 0.03)';
    ctx.fillRect(0, k * keyHeight, rect.width, keyHeight);
  }

  // 2. Grid: step lines, brighter beat lines, brighter bar lines (beats per bar = time-signature numerator), brightest
  // repeat boundaries.
  const phraseLenForGrid = parseInt(document.getElementById('phraseLen')?.value) || 0;
  const gridStepsPerBeat = seqGridStepsPerBeat();
  const gridStepsPerBar = gridStepsPerBeat * seqGridBeatsPerBar();
  seqBgGridKey = seqGridKey();
  ctx.lineWidth = 1;
  for (let i = 0; i <= totalSteps; i++) {
    const x = i * pxPerStep;
    const isRepeatBoundary = phraseLenForGrid > 0 && i % phraseLenForGrid === 0;
    const isBarLine = i % gridStepsPerBar === 0;
    const isBeatLine = i % gridStepsPerBeat === 0;
    ctx.strokeStyle = isRepeatBoundary ? 'rgba(255, 255, 255, 0.18)'
      : isBarLine ? 'rgba(255, 255, 255, 0.12)'
      : isBeatLine ? 'rgba(255, 255, 255, 0.08)'
      : 'rgba(255, 255, 255, 0.05)';
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, rect.height);
    ctx.stroke();
  }

  // 2b. Orange repeat markers on top
  if (phraseLenForGrid > 0) {
    const css = getComputedStyle(document.documentElement);
    const accentColor = (css.getPropertyValue('--amber') || '#FFB000').trim();
    ctx.fillStyle = accentColor;
    for (let i = 0; i <= totalSteps; i += phraseLenForGrid) {
      const x = i * pxPerStep;
      ctx.fillRect(x, 0, 1, 6);
    }
  }

  // 3. Notes, with the rectangle of noteRectAt() (also used for hit tests). Drawn at the note start only; tied steps
  // belong to the same rectangle.
  const openB = (typeof findOpenBlock === 'function') ? findOpenBlock() : null;
  const swingFraction = (openB && typeof blockSwingAmount === 'function')
    ? blockSwingAmount(openB)
    : ((+document.getElementById('swing')?.value || 0) / 100);
  for (const n of notesOf(sequence)) {
    const r = noteRectAt(sequence, n.id, seqGeom, swingFraction);
    if (!r) continue;
    if (r.y < 0 || r.y > rect.height) continue;

    ctx.fillStyle = (parseInt(document.getElementById('chaos')?.value || 0) > 0) ? '#72B01D' : '#3498DB';
    ctx.fillRect(r.x, r.y, r.w, r.h);
    if (n.slide) {
      // legato slide: light triangle ramp into the note start + outline
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath(); ctx.moveTo(r.x, r.y + r.h); ctx.lineTo(r.x + Math.min(10, r.w), r.y + r.h); ctx.lineTo(r.x, r.y); ctx.closePath(); ctx.fill();
    }
  }

  seqBgSeqRef = sequence;
  return { rect, dpr };
}

/**
 * Copies the cached static background onto the visible canvas (1:1 pixel
 * blit — cheap, no per-note/per-gridline drawing).
 */
function blitSeqBackground(ctx, dpr) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  if (seqBgCanvas) ctx.drawImage(seqBgCanvas, 0, 0);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

/** Redraws the whole piano roll. */
function renderSequence() {
  const meta = renderSequenceBackground();
  if (!meta) return;
  const canvas = document.getElementById('mainSeqCanvas');
  const ctx = canvas.getContext('2d');
  blitSeqBackground(ctx, meta.dpr);
  // Update selection highlighting after every (re-)render — a new sequence
  // reference means the old selection is stale and gets stored there.
  if (typeof neOnRender === 'function') { try { neOnRender(); } catch (_) {} }
}

// --- Playhead (play position pushed by the plugin as 'playPos') ---
// frac: position in the loop 0..1, -1 clears it. Nothing is drawn while the canvas is hidden.
let _playheadFrac = -1;
/** Read-only getter for the playhead (loop position 0..1, -1 = no cursor). */
function getPlayheadFrac() { return _playheadFrac; }
function drawPlayhead(frac) {
  const canvas = document.getElementById('mainSeqCanvas');
  if (!canvas || !seqBgCanvas) return;
  const rect = uiRect(canvas);
  if (rect.width === 0) return;   // hidden pane

  ensureSeqCanvasSize(canvas);
  const dpr = window.devicePixelRatio || 1;
  const ctx = canvas.getContext('2d');
  blitSeqBackground(ctx, dpr);

  if (frac < 0) return;           // cleared: background only

  const css = getComputedStyle(document.documentElement);
  const color = (css.getPropertyValue('--amber') || '#fbbf24').trim();
  const x = Math.max(0, Math.min(1, frac)) * rect.width;
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, 0);
  ctx.lineTo(x, rect.height);
  ctx.stroke();
}

/**
 * Draws a vertical cursor on the canvas to show current playback position.
 */
function highlightStep(idx) {
  if (!sequence.length) return;
  const canvas = document.getElementById('mainSeqCanvas');
  if (!canvas) return;

  const rect = uiRect(canvas);
  const dpr = window.devicePixelRatio || 1;
  const neededW = Math.max(1, Math.round(rect.width * dpr));
  const neededH = Math.max(1, Math.round(rect.height * dpr));

  // Only rebuild the (expensive) static background when something that
  // affects it actually changed — new/regenerated sequence, or a resize.
  // On every other step we just blit the cached bitmap, which is what
  // keeps the cursor in sync with the audio at high step counts.
  const needsRebuild = !seqBgCanvas
    || seqBgSeqRef !== sequence
    || seqBgGridKey !== seqGridKey()
    || canvas.width !== neededW
    || canvas.height !== neededH;

  if (needsRebuild) {
    renderSequenceBackground();
  }

  const ctx = canvas.getContext('2d');
  ensureSeqCanvasSize(canvas);
  blitSeqBackground(ctx, dpr);

  if (idx === -1) return;

  const totalSteps = sequence.length;
  const pxPerStep = rect.width / totalSteps;
  const x = idx * pxPerStep;
  const css = getComputedStyle(document.documentElement);
  const cursorColor = (css.getPropertyValue('--green') || '#10b981').trim();

  ctx.strokeStyle = cursorColor;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, 0);
  ctx.lineTo(x, rect.height);
  ctx.stroke();

  // Glow pass
  ctx.shadowBlur = 10;
  ctx.shadowColor = cursorColor;
  ctx.stroke();
  ctx.shadowBlur = 0;
}

function updatePills() {
  const rootEl = document.getElementById('root').selectedOptions[0].text + (document.getElementById('octave')?.value ?? '');
  const isArp = currentMode === 'arp';
  const modeLabel = isArp
    ? document.getElementById('arpChord').selectedOptions[0].text
    : document.getElementById('scale').selectedOptions[0].text.split(' ')[0];
  const notes = sequence.filter(isNoteStep);
  const anchors = sequence.filter(s => s.isAnchor);
  let lo = 127, hi = 0;
  notesOf(sequence).forEach(s => { if (s.midi < lo) lo = s.midi; if (s.midi > hi) hi = s.midi; });

  const pills = document.getElementById('statPills');
  const p = (...t) => `<span class="pill">${t.join('')}</span>`;
  pills.innerHTML = [
    p(rootEl, ' ', modeLabel),
    p('Notes: ', notesOf(sequence).length, '/', sequence.length),
    anchors.length ? p('Anchors: ', anchors.length) : '',
    lo <= 127 ? p('↓ ', midiToName(lo)) : '',
    hi >= 0 ? p('↑ ', midiToName(hi)) : '',
  ].filter(Boolean).join('');
}

