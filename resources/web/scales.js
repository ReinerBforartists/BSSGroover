// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
// Scales, tone palettes and the seeded random generator.

// =========================================
// MUSIC THEORY & SCALE DEFINITIONS
// =========================================

const SCALES = {
  dorian:     [0,2,3,5,7,9,10],
  phrygian:   [0,1,3,5,7,8,10],
  aeolian:    [0,2,3,5,7,8,10],
  mixolydian: [0,2,4,5,7,9,10],
  minorPent:  [0,3,5,7,10],
  majorPent:  [0,2,4,7,9],
  locrian:    [0,1,3,5,6,8,10],
  wholeTone:  [0,2,4,6,8,10],
  halfWhole:  [0,1,3,4,6,7,9,10],
  chromatic:  [0,1,2,3,4,5,6,7,8,9,10,11],
};
/** The seven-note scale chords are built from, or null (chromatic, whole tone, half-whole). The pentatonic scales use
 *  the scale they are part of. */
function keyScale(scaleKey) {
  if (scaleKey === 'minorPent') return SCALES.aeolian;
  if (scaleKey === 'majorPent') return [0, 2, 4, 5, 7, 9, 11];
  const s = SCALES[scaleKey];
  return (s && s.length === 7) ? s : null;
}
const NOTE_NAMES = ["C","C#","D","D#","E","F","F#","G","G#","A","A#","B"];

// Note names count octaves from 0, so MIDI 60 = C5.
function midiToName(m) {
  return NOTE_NAMES[m % 12] + Math.floor(m/12);
}

/** Weights of the scale degrees, favouring tonic, dominant and subdominant. Used where no tone palette exists. */
function getWeights(len) {
  const w = new Array(len).fill(1);
  w[0] = 4;
  const fi = len >= 5 ? (len===5?3:4) : Math.min(3,len-1);
  w[fi] = 3;
  if (len>3) w[2] = 1.5;
  if (len>5) w[len-2] = 1.2;
  return w;
}

/**
 * Calculates a multiplier between 0.0 and 1.0 based on the selected evolution curve.
 */
function getCurveMultiplier(curve, i, total) {
  const t = i / Math.max(1, total - 1);
  switch(curve) {
    case 'rampUp':   return t;
    case 'rampDown': return 1 - t;
    case 'arch':     return Math.sin(t * Math.PI);
    case 'valley':   return 1 - Math.sin(t * Math.PI);
    case 'easeIn':   return t * t;
    case 'easeOut':  return 1 - (1 - t) * (1 - t);
    case 'easeInOut': return t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t);
    default:         return 1;
  }
}

/**
 * Builds a corridor of allowed MIDI notes and selects a subset as the palette.
 * Ensures all phrase builders operate within a controlled harmonic range.
 */
function buildPalette(rng, scale, size, root, toneRange) {
  // Build the corridor: concrete MIDI values within range
  const corridor = [];
  let oct = 0;
  let steps = 0;
  while (steps <= toneRange) {
    for (let d = 0; d < scale.length && steps <= toneRange; d++) {
      const midi = root + oct * 12 + scale[d];
      if (midi >= 24 && midi <= 84) corridor.push(midi);
      steps++;
    }
    oct++;
  }
  if (corridor.length === 0) return [root];

  // Pick `size` notes from corridor, always including root
  const result = [root];
  const pool = corridor.filter(m => m !== root).sort(() => rng.next() - 0.5);
  while (result.length < size && pool.length > 0) {
    result.push(pool.shift());
  }
  return result.sort((a, b) => a - b);
}

/**
 * Shifts the melody palette by whole octaves so it sits above, below, or
 * straddling ("around") the fixed Anchor Note. The anchor note is always
 * the current Root Note (no separate control). Instead, the melody's palette is octave-shifted
 * as a whole (preserving its internal pitch-class structure/intervals) so
 * that its register sits in the chosen position relative to the anchor.
 */
function shiftPaletteToAnchor(palette, anchorMidi, position) {
  if (!palette || palette.length === 0 || !position || position === 'none') return palette;

  const min = Math.min(...palette);
  const max = Math.max(...palette);

  if (position === 'above') {
    // Shift the whole palette up in octave steps until every note is above the anchor.
    let shift = 0;
    while (min + shift <= anchorMidi) shift += 12;
    const shifted = palette.map(m => m + shift);
    if (shifted.some(m => m < 0 || m > 127)) return palette;
    return shifted;
  }

  if (position === 'below') {
    // Shift the whole palette down in octave steps until every note is below the anchor.
    let shift = 0;
    while (max + shift >= anchorMidi) shift -= 12;
    const shifted = palette.map(m => m + shift);
    if (shifted.some(m => m < 0 || m > 127)) return palette;
    return shifted;
  }

  if (position === 'around') {
    // buildPalette() always constructs the corridor starting AT the root and
    // moving upward, so min === anchorMidi (root) and the whole palette sits
    // at-or-above it. A single constant octave-shift can't fix that (the
    // midpoint is already close to the anchor, so shift would round to 0).
    // Instead, drop the lower half of the palette down an octave so the
    // melody actually straddles the anchor: roughly half below, half at/above.
    const sorted = [...palette].sort((a, b) => a - b);
    const splitIdx = Math.ceil(sorted.length / 2);
    const straddled = sorted.map((m, idx) => (idx < splitIdx ? m - 12 : m));
    if (straddled.some(m => m < 0 || m > 127)) return palette;
    return straddled.sort((a, b) => a - b);
  }

  return palette;
}



// =========================================
// PSEUDO-RANDOM NUMBER GENERATOR
// =========================================

class RNG {
  constructor(seed) { this.s = seed>>>0 || (Date.now()&0xffffffff); }
  next() { this.s=(this.s*1664525+1013904223)>>>0; return this.s/0xffffffff; }
  int(a,b) { return a+Math.floor(this.next()*(b-a+1)); }
  chance(p) { return this.next()<p; }
  pickWeighted(w) {
    const t=w.reduce((a,b)=>a+b,0); let r=this.next()*t;
    for (let i=0;i<w.length;i++){r-=w[i];if(r<=0)return i;}
    return w.length-1;
  }
}

function scaleDegreeToMidi(root, scale, deg, oct) {
  const len=scale.length;
  const o=Math.floor(deg/len);
  const d=((deg%len)+len)%len;
  return root+scale[d]+(oct+o)*12;
}

function isNoteStep(s) { return s&&!s.rest&&!s.tie&&s.midi!=null; }
