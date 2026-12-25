// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
// Phrase builders and mutators, and the generation of block steps.

// =========================================
// GENERATIVE ENGINES
// =========================================

/**
 * Motivic Logic: Creates a short "DNA" motif and builds the phrase
 * using classical transformations: Original, Inversion, Retrograde, and Transposition.
 */
function buildMotivicPhrase(rng, {scale, root, phraseLen, weights, octaveStart, density, minNoteLen, maxNoteLen, palette})
 {
  const motifLen = 4;
  const tones = palette && palette.length > 0 ? palette : [root];

  // Build core motif from palette MIDI values directly
  const motifMidi = [];
  let toneIdx = rng.int(0, tones.length - 1);
  for (let i = 0; i < motifLen; i++) {
    motifMidi.push(tones[toneIdx]);
    const step = rng.chance(0.6) ? 0 : (rng.chance(0.5) ? 1 : -1);
    toneIdx = Math.max(0, Math.min(tones.length - 1, toneIdx + step));
  }

  const fullEvents = [];
  let currentStep = 0;
  while (currentStep < phraseLen) {
    const roll = rng.next();
    const transformType = roll < 0.70 ? 0 : roll < 0.80 ? 1 : roll < 0.90 ? 2 : 3;
    const transShift = rng.chance(0.5) ? 1 : -1; // +1 or -1 in palette index

    for (let i = 0; i < motifLen && currentStep < phraseLen; i++) {
      let midi = motifMidi[i];
      if (transformType === 1) {
        const diff = motifMidi[i] - motifMidi[0];
        const target = motifMidi[0] - diff;
        midi = tones.reduce((a, b) => Math.abs(b - target) < Math.abs(a - target) ? b : a);
      } else if (transformType === 2) {
        midi = motifMidi[motifLen - 1 - i];
      } else if (transformType === 3) {
        const idx = tones.indexOf(midi);
        midi = tones[Math.max(0, Math.min(tones.length - 1, idx + transShift))];
      }

      if (rng.chance(density ?? 1)) {
        // Length is rolled independently of position/density, only clipped if it overruns the phrase end
        const dur = rng.int(minNoteLen, maxNoteLen);
        const available = phraseLen - currentStep;
        const finalDur = Math.min(dur, available);
        fullEvents.push({start: currentStep, duration: finalDur, midi, degree: 0, octave: 0});
        currentStep += finalDur;
      } else {
        currentStep++;
      }
    }
  }
  if (fullEvents.length === 0) {
    const start = rng.int(0, phraseLen - 1);
    const dur = rng.int(minNoteLen, maxNoteLen);
    const finalDur = Math.min(dur, phraseLen - start);
    fullEvents.push({start, duration: finalDur, midi: motifMidi[0], degree: 0, octave: 0});
  }
  return fullEvents;
}

function mutateMotivicPhrase(rng, events, variation, params) {
  if (!variation || variation <= 0) return events;
  const copy = events.map(e => ({...e}));
  const tones = params.palette && params.palette.length > 0 ? params.palette : [params.root];
  const n = Math.max(1, Math.floor(copy.length * variation));
  for (let m = 0; m < n; m++) {
    const idx = rng.int(0, copy.length - 1);
    copy[idx].midi = tones[rng.int(0, tones.length - 1)];
  }
  return copy;
}

/**
 * Classic Mode: Generates a basic melodic phrase based on random walk logic.
 * Respects minNoteLen and maxNoteLen to avoid unwanted short notes.
 * Dynamically clamps bounds to remaining available steps to prevent rng.int(a,b) collapse.
 */
function buildPhrase(rng, {scale, root, phraseLen, maxInterval, density, weights, octaveStart, maxNoteLen, minNoteLen, palette}) {
  const events = [];
  const tones = palette && palette.length > 0 ? palette : [root];
  let toneIdx = rng.int(0, tones.length - 1);

  let i = 0;
  while (i < phraseLen) {
    if (rng.chance(density)) {
      // Length is rolled independently of position/density -- density only flags note-or-not per step.
      const dur = rng.int(minNoteLen, maxNoteLen);
      const available = phraseLen - i;
      const finalDur = Math.min(dur, available); // only clip if it overruns the phrase end

      events.push({start: i, duration: finalDur, midi: tones[toneIdx], degree: 0, octave: 0});

      const step = rng.int(-maxInterval, maxInterval);
      toneIdx = Math.max(0, Math.min(tones.length - 1, toneIdx + step));

      i += finalDur;
    } else {
      i += 1; // miss -> advance one step, next step gets its own fair chance
    }
  }
  if (events.length === 0) {
    const start = rng.int(0, phraseLen - 1);
    const dur = rng.int(minNoteLen, maxNoteLen);
    const finalDur = Math.min(dur, phraseLen - start);
    events.push({start, duration: finalDur, midi: tones[toneIdx], degree: 0, octave: 0});
  }
  return events;
}

function mutatePhrase(rng, events, variation, params) {
  if (!variation || variation <= 0) return events;
  const copy = events.map(e => ({...e}));
  const tones = params.palette && params.palette.length > 0 ? params.palette : [params.root];

  if (copy.length === 0) {
    const start = rng.int(0, params.phraseLen - 1);
    const dur = rng.int(params.minNoteLen || 1, params.maxNoteLen || params.minNoteLen || 1);
    const finalDur = Math.min(dur, params.phraseLen - start);
    return [{start, duration: finalDur, midi: tones[0], degree: 0, octave: 0}];
  }

  const n = Math.max(1, Math.floor(copy.length * variation));
  // Course "hold" changes pitches only: the number of notes stays
  const structuralChance = params.course === 'hold' ? 0 : Math.min(0.4, variation * 0.8);

  // Notes are never removed when density is 100%
  const removeChance = (params.density >= 1.0) ? 0 : structuralChance / 2;
  const addChance = structuralChance / 2;

  for (let m = 0; m < n; m++) {
    const roll = rng.next();
    if (roll < removeChance) {
      if (copy.length > 1) copy.splice(rng.int(0, copy.length - 1), 1);
    } else if (roll < removeChance + addChance) {
      const start = rng.int(0, params.phraseLen - 1);
      const dur = rng.int(params.minNoteLen, params.maxNoteLen);
      const finalDur = Math.min(dur, params.phraseLen - start);
      if (!copy.find(e => e.start === start)) {
        const midi = tones[rng.int(0, tones.length - 1)];
        copy.push({ start, duration: finalDur, midi, degree: 0, octave: 0 });
      }
    } else {
          const idx = rng.int(0, copy.length - 1);
          if (copy[idx]) {
            copy[idx].midi = tones[rng.int(0, tones.length - 1)];
          }
        }
      }
      return copy;
    }

function expandEvents(events, len) {
  const t=Array.from({length:len},()=>({rest:true}));
  for (const ev of events) {
    const s=Math.min(ev.start,len-1);
    const d=Math.min(ev.duration,len-s);
    t[s]={rest:false,midi:ev.midi,degree:ev.degree,octave:ev.octave,holdSteps:d,noteStart:true};
    for (let j=1;j<d;j++) t[s+j]={rest:true,tie:true,tiedMidi:ev.midi};
  }
  return t;
}

function layoutLongNotes(rng,phraseLen,noteCount,minLen) {
  if (noteCount===1) return [{start:0,duration:phraseLen}];
  if (noteCount===2) {
    const gap=rng.int(2,Math.min(8,Math.floor(phraseLen*0.2)));
    const usable=phraseLen-gap;
    let d1=Math.max(minLen,Math.floor(usable*(0.42+rng.next()*0.18)));
    let d2=usable-d1;
    if (d2<minLen){d2=minLen;d1=Math.max(minLen,usable-d2);}
    return [{start:0,duration:d1},{start:d1+gap,duration:Math.min(d2,phraseLen-d1-gap)}];
  }
  const slots=[];let pos=0;
  for (let n=0;n<noteCount;n++) {
    const rem=phraseLen-pos;
    if (rem<minLen) break;
    const isLast=n===noteCount-1;
    const dur=isLast?rem:rng.int(minLen,Math.max(minLen,Math.floor(rem/(noteCount-n))-2));
    slots.push({start:pos,duration:dur});
    pos+=dur;
    if (!isLast) pos+=rng.int(1,4);
  }
  return slots;
}

/**
 * Schulze Mode: Creates sparse, long-held notes and drones.
 */
function buildSchulzePhrase(rng,{scale,root,phraseLen,weights,octaveStart,noteCount,minNoteLen,palette}) {
  const tones = palette && palette.length > 0
    ? palette.slice(0, Math.min(palette.length, noteCount + 1))
    : [root];
  const layout = layoutLongNotes(rng, phraseLen, noteCount, minNoteLen);
  const events = layout.map((slot, i) => {
    const midi = tones[Math.min(i, tones.length - 1)];
    return {start: slot.start, duration: slot.duration, midi, degree: 0, octave: 0};
  });
  return expandEvents(events, phraseLen);
}

function mutateSchulzePhrase(rng, phrase, variation, params) {
  if (!variation || variation <= 0) return phrase;
  const events = [];
  for (let i = 0; i < phrase.length; i++) {
    const s = phrase[i];
    if (s.noteStart) events.push({start: i, duration: s.holdSteps, midi: s.midi, degree: 0, octave: 0});
  }
  if (events.length === 0) return phrase;

  const tones = params.palette && params.palette.length > 0 ? params.palette : [params.root];
  const n = Math.max(1, Math.floor(events.length * variation * 2));
  for (let m = 0; m < n; m++) {
    const ev = events[rng.int(0, events.length - 1)];
    if (rng.chance(0.5)) {
      // Move to adjacent tone in corridor only
      const currentIdx = tones.indexOf(ev.midi);
      const step = rng.chance(0.5) ? 1 : -1;
      const nextIdx = Math.max(0, Math.min(tones.length - 1, currentIdx + step));
      ev.midi = tones[nextIdx];
    } else {
      ev.duration = Math.max(params.minNoteLen, ev.duration + rng.int(-1, 1));
    }
  }
  return expandEvents(events, phrase.length);
}

// ─── Offbeat anchor mode ───
function buildOffbeatPhrase(rng, {scale, root, phraseLen, maxInterval, density, weights, octaveStart, minNoteLen, maxNoteLen, palette}, anchorMidi, anchorPattern, anchorOnbeat) {
  const events=[];
  const usePalette = palette && palette.length > 0;
  let paletteIdx = usePalette ? rng.int(0, palette.length - 1) : 0;
  let degree = !usePalette ? rng.int(0, scale.length - 1) : 0;
  let octave = octaveStart;

  for (let i=0; i<phraseLen; i++) {
    if (checkAnchorPos(i, anchorPattern, phraseLen, anchorOnbeat)) {
      events.push({start: i, duration: 1, midi: anchorMidi, degree: null, octave: null, isAnchor: true});
    } else if (rng.chance(density)) {
      const midi = usePalette ? palette[paletteIdx] : scaleDegreeToMidi(root, scale, degree, octave);
      // Length is rolled independently of position/density, only clipped if it overruns the phrase end
      const dur = rng.int(minNoteLen, maxNoteLen);
      const available = phraseLen - i;
      const finalDur = Math.min(dur, available);
      events.push({start: i, duration: finalDur, midi, degree, octave});
      i += finalDur - 1;

      const step = rng.int(-maxInterval, maxInterval);
      if (usePalette) {
        paletteIdx = Math.max(0, Math.min(palette.length - 1, paletteIdx + step));
      } else {
        degree += step || (rng.chance(0.5) ? 1 : -1);
        while(degree >= scale.length) { degree -= scale.length; octave++; }
        while(degree < 0) { degree += scale.length; octave--; }
        octave = Math.max(-1, Math.min(2, octave));
      }
    }
  }
  return events;
}

function checkAnchorPos(i, pattern, len, onbeat) {
  const beat = onbeat ? 0 : 1;
  if (pattern==='offbeat')  return i%2 === (onbeat ? 0 : 1);
  if (pattern==='every3')   return i%3 === (onbeat ? 0 : 2);
  if (pattern==='every4')   return i%4 === (onbeat ? 0 : 3);
  if (pattern==='every5')   return i%5 === (onbeat ? 0 : 4);
  if (pattern==='offbeat16') return i%4 === (onbeat ? 0 : 2);
  return false;
}

function mutateOffbeatPhrase(rng, events, variation, params, anchorMidi, anchorPattern, anchorOnbeat) {
  if (!variation || variation <= 0) return events;
  const copy = events.map(e => ({...e}));
  const n = Math.max(1, Math.floor(copy.length * variation));
  const tones = params.palette && params.palette.length > 0 ? params.palette : null;

  for (let m=0; m<n; m++) {
    if (copy.length === 0) break;
    const idx = rng.int(0, copy.length - 1);
    const ev = copy[idx];
    if (ev.isAnchor) continue;

    // Removal probability scales with variation; disabled at full density and in course "hold"
    const removeChance = (params.course === 'hold' || params.density >= 1.0) ? 0 : (variation * 0.3);
    if (rng.chance(removeChance)) {
      copy.splice(idx, 1);
    } else {
      if (tones) {
        ev.midi = tones[rng.int(0, tones.length - 1)];
      } else {
        const deg = rng.pickWeighted(params.weights);
        const oct = rng.int(-1, 1);
        ev.degree = deg;
        ev.octave = oct;
        ev.midi = scaleDegreeToMidi(params.root, params.scale, deg, oct);
      }
    }
  }
  return copy;
}

// ─── Arpeggiator Logic ───
const CHORD_TYPES = {
  maj:     [0,4,7],
  min:     [0,3,7],
  dim:     [0,3,6],
  aug:     [0,4,8],
  sus2:    [0,2,7],
  sus4:    [0,5,7],
  maj7:    [0,4,7,11],
  dom7:    [0,4,7,10],
  min7:    [0,3,7,10],
  minmaj7: [0,3,7,11],
  hdim7:   [0,3,6,10],
  dim7:    [0,3,6,9],
  add9:    [0,4,7,14],
  maj9:    [0,4,7,11,14],
  dom9:    [0,4,7,10,14],
  min9:    [0,3,7,10,14],
  maj6:    [0,4,7,9],
  min6:    [0,3,7,9],
  dom11:   [0,4,7,10,14,17],
  dom13:   [0,4,7,10,14,17,21],
};

/** The arpeggiator's chord: the chosen one, or on 'auto' the triad the key has `offset` semitones above the root note
 *  (outside the key: the triad of the root note itself). */
function arpChordType(arpChord, scaleKey, offset) {
  if (arpChord !== 'auto') return arpChord;
  const scale = keyScale(scaleKey);
  if (!scale) return 'maj';
  const deg = Math.max(0, scale.indexOf((((offset || 0) % 12) + 12) % 12));
  const pitch = (d) => scale[d % 7] + 12 * Math.floor(d / 7);
  const third = pitch(deg + 2) - pitch(deg), fifth = pitch(deg + 4) - pitch(deg);
  return third === 4 ? (fifth === 8 ? 'aug' : 'maj') : (fifth === 6 ? 'dim' : 'min');
}

function buildArpPhrase(rng, {phraseLen, density, maxNoteLen, chaosAmount = 0}, arpRoot, arpChord, arpPattern, arpOctaves) {
  const intervals = CHORD_TYPES[arpChord] || [0,4,7];
  const octaves = parseInt(arpOctaves);
  const baseOct = 4; // Starting octave C4
  let tones = [];
  for (let o = 0; o < octaves; o++) {
    for (const iv of intervals) {
      const midi = (baseOct + o) * 12 + arpRoot + iv;
      if (midi <= 127) tones.push(midi);
    }
  }

  // Chaos: inject chromatic foreign tones outside the chord, widen octave spread
  if (chaosAmount > 0) {
    const contaminants = Math.round(chaosAmount * 6);
    for (let i = 0; i < contaminants; i++) {
      const foreignNote = (baseOct * 12 + arpRoot) + rng.int(-chaosAmount * 12, chaosAmount * 12);
      if (foreignNote >= 24 && foreignNote <= 84) tones.push(foreignNote);
    }
  }

  // Always sort by pitch so extension intervals (9ths, 11ths, 13ths) land
  // in the correct ascending position rather than jumping back to root octave
  tones = [...new Set(tones)].sort((a, b) => a - b);

  let ordered;
  if (arpPattern === 'down') {
    ordered = [...tones].reverse();
  } else if (arpPattern === 'updown') {
    ordered = [...tones, ...[...tones].reverse().slice(1, -1)];
  } else {
    ordered = [...tones];
  }

  const events = [];
  let pos = 0;
  for (let i = 0; i < phraseLen; i++) {
    if (!rng.chance(density)) continue;
    let midi;
    if (arpPattern === 'random') {
      midi = ordered[rng.int(0, ordered.length - 1)];
    } else {
      midi = ordered[pos % ordered.length];
      pos++;
    }
    events.push({start: i, duration: 1, midi, degree: 0, octave: 0});
  }
  if (events.length === 0) {
    const start = rng.int(0, phraseLen - 1);
    events.push({start, duration: 1, midi: ordered[0], degree: 0, octave: 0});
  }
  return events;
}

function mutateArpPhrase(rng, events, variation, params, arpRoot, arpChord, arpPattern, arpOctaves) {
  if (!variation || variation <= 0) return events;
  const copy = events.map(e => ({...e}));
  const n = Math.max(1, Math.floor(copy.length * variation));
  for (let m = 0; m < n; m++) {
    if (copy.length === 0) break;
    const idx = rng.int(0, copy.length - 1);

    // Removal probability scales with variation; disabled at full density and in course "hold"
    const removeChance = (params.course === 'hold' || params.density >= 1.0) ? 0 : (variation * 0.25);
    if (rng.chance(removeChance)) {
      copy.splice(idx, 1);
    } else {
      const fresh = buildArpPhrase(rng, {...params, phraseLen: params.phraseLen, chaosAmount: params.chaosAmount || 0}, arpRoot, arpChord, arpPattern, arpOctaves);
      if (fresh.length > 0) {
        const ev = fresh[rng.int(0, fresh.length - 1)];
        copy[idx] = {...ev, start: copy[idx].start};
      }
    }
  }
  return copy;
}

// =========================================
// SEQUENCE STATE & BLOCK MANAGEMENT
// =========================================

let sequence=[];
// Cache of the static (non-cursor) pianoroll content so highlightStep()
// doesn't have to redraw the entire grid + all note blocks on every step.
let seqBgCanvas = null;
let seqBgSeqRef = null; // Tracks which sequence the cached background was built from
let seqBgGridKey = '';  // Tracks the grid settings (steps per beat : beats per bar) of the cached background
let currentEvoChain = []; // Stores the result of the last evolution generation for instant export
let playing=false;
let playToken=0;
let audioCtx=null;
let currentMode='classic';

/** Thins out the repeats of a block according to the course: "up" lets the notes arrive, "down" lets them drop away,
 *  "updown" does both with the full phrase in the middle, "hold" changes nothing. amount (0..1) is the share of notes
 *  missing at the thinnest repeat; one note always stays. The notes leave in an order fixed per step position (own random
 *  stream), offbeat anchors last, so a note that has arrived stays. */
function applyCourse(steps, phraseLen, course, amount, seed) {
  if (course === 'hold' || !(amount > 0)) return steps;
  const repeats = Math.ceil(steps.length / phraseLen);
  const rng = new RNG((Math.floor(seed) || 0) * 31 + 104651);
  const order = Array.from({ length: phraseLen }, () => rng.next());
  const half = Math.ceil(repeats / 2);
  for (let r = 0; r < repeats; r++) {
    let thin = 0;   // 0 = full phrase, 1 = thinnest
    if (repeats > 1 && course === 'up') thin = 1 - r / (repeats - 1);
    else if (repeats > 1 && course === 'down') thin = r / (repeats - 1);
    else if (half > 1 && course === 'updown') thin = (r < repeats / 2 ? half - 1 - r : r - Math.floor(repeats / 2)) / (half - 1);
    const from = r * phraseLen, to = Math.min(from + phraseLen, steps.length);
    const notes = [];
    for (let i = from; i < to; i++) if (steps[i].noteStart) notes.push(i);
    const rank = (i) => order[i - from] + (steps[i].degree === null ? 1 : 0);   // anchors have no scale degree
    notes.sort((x, y) => rank(x) - rank(y));
    const missing = Math.max(0, Math.min(notes.length - 1, Math.round(amount * thin * notes.length)));
    for (const i of notes.slice(0, missing)) {
      steps[i] = { rest: true };
      for (let j = i + 1; j < to && steps[j].tie; j++) steps[j] = { rest: true };
    }
  }
  return steps;
}

/** Repeats a phrase to the length of a block; from repeat to repeat the mutator of the block type varies it. */
function createFullBlock(rng, startEvents, params, repeats, mode, anchorMidi, anchorPattern, arpParams, anchorOnbeat, internalVariation) {
  const block = [];
  let currentEvents = [...startEvents];

  for (let r = 0; r < repeats; r++) {
    // Expand the current event set into actual steps
    block.push(...expandEvents(currentEvents, params.phraseLen));

    // Use the passed internalVariation instead of reading directly from DOM
    const varRate = internalVariation;

    if (mode === 'schulze') {
      const expanded = expandEvents(currentEvents, params.phraseLen);
      const mutated = mutateSchulzePhrase(rng, expanded, varRate, params);
      currentEvents = [];
      mutated.forEach((s, idx) => {
        if(s.noteStart) currentEvents.push({start: idx, duration: s.holdSteps, midi: s.midi, degree: s.degree, octave: s.octave});
      });
    } else if (mode === 'offbeat') {
      currentEvents = mutateOffbeatPhrase(rng, currentEvents, varRate, params, anchorMidi, anchorPattern, anchorOnbeat);
    } else if (mode === 'arp') {
      currentEvents = mutateArpPhrase(rng, currentEvents, varRate, params, arpParams.root, arpParams.chord, arpParams.pattern, arpParams.octaves);
    } else if (mode === 'motivic') {
      currentEvents = mutateMotivicPhrase(rng, currentEvents, varRate, params);
    } else {
      currentEvents = mutatePhrase(rng, currentEvents, varRate, params);
    }
  }
  return block;
}

// =========================================
// SEQUENCE GENERATION
// =========================================

/** Reads the generator controls into a plain params object. The only place that reads them. */
function readGenParamsFromUI() {
  const scaleKey = document.getElementById('scale').value;
  const root = parseInt(document.getElementById('root').value);
  const octaveRaw = parseInt(document.getElementById('octave')?.value, 10);
  const octave = Number.isFinite(octaveRaw) ? octaveRaw : 4;

  const phraseLen = parseInt(document.getElementById('phraseLen').value) || 16;
  const repeats = parseInt(document.getElementById('repeats').value) || 4;
  const density = (parseFloat(document.getElementById('density').value) || 72) / 100;
  const maxInterval = parseInt(document.getElementById('maxInterval').value) || 3;

  // --- STRICT CONSTRAINT RESOLUTION ---
  // Guarantees minNoteLen and maxNoteLen always stay within valid bounds relative to phraseLen
  const rawMin = parseInt(document.getElementById('minNoteLen').value) || 1;
  const rawMax = parseInt(document.getElementById('maxNoteLen').value) || 4;

  // Clamp both to phraseLen, enforce minimum of 1
  const clampedMin = Math.max(1, Math.min(rawMin, phraseLen));
  // Enforce max >= min, and clamp to phraseLen
  const clampedMax = Math.max(clampedMin, Math.min(rawMax, phraseLen));

  // Synchronize UI only if values were adjusted to prevent silent mismatches
  if (rawMin !== clampedMin) {
    document.getElementById('minNoteLen').value = clampedMin;
    fastUpdateText('minLenVal', clampedMin);
  }
  if (rawMax !== clampedMax) {
    document.getElementById('maxNoteLen').value = clampedMax;
    fastUpdateText('maxNoteLenVal', clampedMax);
  }

  const anchorMelodyPos = document.getElementById('anchorMelodyPos') ? document.getElementById('anchorMelodyPos').value : 'above';
  const anchorPattern = document.getElementById('anchorPattern') ? document.getElementById('anchorPattern').value : 'offbeat';
  const anchorOnbeat = !!(document.getElementById('anchorOnbeat') && document.getElementById('anchorOnbeat').checked);
  const arpChord = document.getElementById('arpChord') ? document.getElementById('arpChord').value : 'maj7';
  const arpPattern = document.getElementById('arpPattern') ? document.getElementById('arpPattern').value : 'updown';
  const arpOctaves = document.getElementById('arpOctaves') ? document.getElementById('arpOctaves').value : '2';

  const noteCount  = parseInt(document.getElementById('noteCount').value) || 2;
  const paletteSize = parseInt(document.getElementById('paletteSize').value) || 3;
  const toneRange = parseInt(document.getElementById('toneRange').value) || 5;

  // --- CHAOS ---
  const chaosAmount = parseFloat(document.getElementById('chaos').value || 0) / 100;
  const slideAmount = parseFloat(document.getElementById('slideAmt')?.value || 0) / 100;
  const slideSeed = parseInt(document.getElementById('slideSeed')?.value || 0) || 0;
  // Get current UI variation
  const variation = +document.getElementById('variation').value / 100;
  const course = document.getElementById('course')?.value || 'hold';
  const courseAmountRaw = parseFloat(document.getElementById('courseAmt')?.value);
  const courseAmount = Number.isFinite(courseAmountRaw) ? courseAmountRaw / 100 : 0.5;

  return {
    scaleKey, root, octave, phraseLen, repeats, density, maxInterval,
    minNoteLen: clampedMin, maxNoteLen: clampedMax,
    noteCount, paletteSize, toneRange, variation, course, courseAmount, chaosAmount, slideAmount, slideSeed,
    anchorMelodyPos, anchorPattern, anchorOnbeat, arpChord, arpPattern, arpOctaves
  };
}

// Octave 0..10 (C4 = MIDI 48). The generator works in the base register (root 48..59 = octave 4); the chosen octave
// transposes the result. Notes outside MIDI 0..127 fold back.
function octaveOffset(params) {
  const o = parseInt(params && params.octave, 10);
  return Number.isFinite(o) ? (Math.max(0, Math.min(10, o)) - 4) * 12 : 0;
}
function shiftStepPitches(steps, off) {
  if (!off) return steps;
  const mv = (m) => { let v = m + off; while (v > 127) v -= 12; while (v < 0) v += 12; return v; };
  const one = (s) => {
    if (!s) return s;
    const c = Object.assign({}, s);
    if (typeof c.midi === 'number') c.midi = mv(c.midi);
    if (typeof c.tiedMidi === 'number') c.tiedMidi = mv(c.tiedMidi);
    if (c.more) c.more = c.more.map(one);
    return c;
  };
  return steps.map(one);
}
/** Root note of the controls including the octave (piano keys, view fallback). */
function currentRootMidi() {
  const root = parseInt(document.getElementById('root').value) || 60;
  return root + octaveOffset({ octave: document.getElementById('octave')?.value });
}

/**
 * Pure generation core: params object + block type + seed → flat step array.
 * No DOM reads, no state, no rendering — shared by new blocks
 * and per-block regeneration (newBlock / generateSequence). `params` is the shape
 * returned by readGenParamsFromUI().
 */
function buildSteps(params, mode, seed) {
  const scale = SCALES[params.scaleKey] || SCALES.dorian;
  const root = params.root;
  const phraseLen = params.phraseLen;
  const repeats = params.repeats;
  const density = params.density;
  const maxInterval = params.maxInterval;
  const minNoteLen = params.minNoteLen;
  const maxNoteLen = params.maxNoteLen;

  const rng = new RNG(seed);

  const anchorMidi = root;
  const anchorPattern = params.anchorPattern;
  const anchorOnbeat = params.anchorOnbeat;
  const arpParams = {
    root: root % 12,
    chord: arpChordType(params.arpChord, params.scaleKey, params.chordOffset),
    pattern: params.arpPattern,
    octaves: params.arpOctaves
  };

  // --- CHAOS ---
  const chaosAmount = params.chaosAmount;
  const effectivePaletteSize = chaosAmount > 0 ? Math.min(12, params.paletteSize + Math.round(chaosAmount * 6)) : params.paletteSize;
  const effectiveToneRange   = chaosAmount > 0 ? Math.min(24, params.toneRange   + Math.round(chaosAmount * 12)) : params.toneRange;
  const effectiveMaxInterval = chaosAmount > 0 ? Math.min(11, maxInterval + Math.round(chaosAmount * 6)) : maxInterval;

  let palette = (mode === 'classic' || mode === 'schulze' || mode === 'motivic' || mode === 'offbeat')
      ? buildPalette(rng, scale, effectivePaletteSize, root, effectiveToneRange)
      : null;

  // Chromatic contamination: inject foreign semitones into palette
  if (chaosAmount > 0 && palette) {
    const contaminants = Math.round(chaosAmount * 6);
    for (let i = 0; i < contaminants; i++) {
      const foreignNote = root + rng.int(-6, 6);
      if (foreignNote >= 24 && foreignNote <= 84) palette.push(foreignNote);
    }
    palette = [...new Set(palette)].sort((a, b) => a - b);
  }

  // Offbeat Anchor mode: the anchor note itself stays fixed at the picked
  // pitch; instead the melody palette is octave-shifted to sit above,
  // below, or straddling that fixed anchor.
  const effectiveAnchorMidi = anchorMidi;
  if (mode === 'offbeat' && palette) {
    palette = shiftPaletteToAnchor(palette, anchorMidi, params.anchorMelodyPos);
  }

  const gen = {
    scale,
    root,
    phraseLen,
    maxInterval: effectiveMaxInterval,
    density,
    weights: getWeights(scale.length),
    noteCount: params.noteCount,
    minNoteLen,
    maxNoteLen,
    palette,
    chaosAmount,
    course: 'hold'   // the mutators keep the number of notes; applyCourse() thins out afterwards
  };

  let octaveStart = 0;
  let currentEvents = [];

  try {
    if (mode === 'schulze') {
      const p = buildSchulzePhrase(rng, { ...gen, octaveStart });
      currentEvents = [];
      p.forEach((s, idx) => {
        if(s.noteStart) currentEvents.push({start: idx, duration: s.holdSteps, midi: s.midi, degree: s.degree, octave: s.octave});
      });
    } else if (mode === 'offbeat') {
      currentEvents = buildOffbeatPhrase(rng, { ...gen, octaveStart }, effectiveAnchorMidi, anchorPattern, anchorOnbeat);
    } else if (mode === 'arp') {
      currentEvents = buildArpPhrase(rng, { phraseLen, density, maxNoteLen, chaosAmount }, arpParams.root, arpParams.chord, arpParams.pattern, arpParams.octaves);
    } else if (mode === 'motivic') {
      currentEvents = buildMotivicPhrase(rng, { ...gen, octaveStart });
    } else {
      currentEvents = buildPhrase(rng, { ...gen, octaveStart });
    }

    const full = createFullBlock(rng, currentEvents, gen, repeats, mode, effectiveAnchorMidi, anchorPattern, arpParams, anchorOnbeat, params.variation);
    const shaped = applyCourse(full, phraseLen, params.course || 'hold', params.courseAmount ?? 0.5, seed);
    const steps = applyRandomSlides(shaped, params.slideAmount, seed, params.slideSeed);
    return shiftStepPitches(steps, octaveOffset(params));
  } catch (err) {
    throw err;
  }
}

/** Marks the share `amount` (0..1) of the notes whose pitch differs from the previous note as slide. Own random stream:
 *  the notes stay the same at every amount, and a higher amount only adds slides. */
function applyRandomSlides(steps, amount, seed, slideSeed) {
  if (!(amount > 0)) return steps;
  const rng = new RNG((Math.floor(seed) || 0) * 31 + 7919 + (slideSeed || 0) * 104729);
  let prev = null;
  return steps.map((s) => {
    if ((!isNoteStep(s) && !s.isAnchor) || s.tie) return s;
    const glides = prev !== null && prev !== s.midi;
    prev = s.midi;
    return (glides && rng.next() < amount) ? Object.assign({}, s, { slide: true }) : s;
  });
}

/** Regenerates the open block from the controls: they are stored as its params, its steps are rebuilt with its type and
 *  seed. sequence / currentMode alias the open block. If no block exists yet, one is created. */
function generateSequence() {
  const seed = parseInt(document.getElementById('seedValue').value) || 0;

  let b, locked = false;   // true = hand-edited block, steps write is skipped
  let lockedMsg = null;    // set for a derived block: pill text instead of the hand-edited message
  try {
    b = (typeof findOpenBlock === 'function') ? findOpenBlock() : null;
    if (!b && typeof createBlock === 'function') b = createBlock(seed);
    if (!b) throw new Error('generateSequence: no open block');

    // The block's length is its own value: fix it before a changed pattern length can move it.
    if (b.edited !== true && !(b.bars >= 1) && Array.isArray(b.steps) && b.steps.length && b.params
        && +document.getElementById('phraseLen').value !== b.params.phraseLen) {
      const perBar = beatsPerBar() * (+document.getElementById('stepsPerBeat').value || 1);
      b.bars = Math.max(1, Math.ceil(b.steps.length / perBar));
    }
    const params = readGenParamsFromUI();
    // Parameters AND seed are ALWAYS stored in the block — even for hand-edited
    // blocks, where they only take effect after "Discard Edits". Only the steps write is locked.
    b.params = JSON.parse(JSON.stringify(params));
    b.seed = Math.floor(seed);
    if (b.edited === true) {
      locked = true;   // message below, AFTER updatePills() — that would wipe the pill otherwise
    } else if (typeof isFollowingBlock === 'function' && isFollowingBlock(b)) {
      // A derived block follows its parent: its steps come from the parent, not from params + seed.
      rederiveBlock(b);
      lockedMsg = 'Derived block — follows its parent. Edit it by hand to unlink it.';
    } else {
      if (typeof regenerateBlockSteps === 'function') regenerateBlockSteps(b);
      else b.steps = buildSteps(b.params, b.type, b.seed);
    }
    // The steps of this block may have changed: its followers are recomputed from them.
    if (typeof refreshDerivedBlocks === 'function') refreshDerivedBlocks(b.id);
  } catch (err) {
    console.error("Generation failed:", err);
    setStatus('Error generating', false);
    sequence = [];
    return;
  }

  sequence = b.steps;
  // Scale, root and type decide which chords are on offer.
  if (typeof neUpdateChordSelect === 'function') { try { neUpdateChordSelect(); } catch (e) { console.error(e); } }
  // Cosmetic refreshes are isolated: a pills/preview failure must not wipe the generated block.
  try { renderSequence(); } catch (e) { console.error(e); }
  // Clip preview follows the regeneration — for edited blocks this changes nothing
  // (steps stay locked), the call is then a harmless re-render.
  if (typeof renderTimeline === 'function') { try { renderTimeline(); } catch (e) {} }
  try { updatePills(); } catch (e) { console.error(e); }
  try { refreshEvolutionData(); renderEvolutionPreview(); } catch (e) { console.error(e); }

  // Lock message "Block is hand-edited" — deliberately AFTER updatePills() (that would
  // overwrite the pill in #statPills immediately). The steps themselves are unchanged.
  if (locked && typeof neShowBlockLockPill === 'function') neShowBlockLockPill();
  else if (lockedMsg && typeof neShowBlockLockPill === 'function') neShowBlockLockPill(lockedMsg);

  // Live re-arm: playback running in the plugin? Push the fresh sequence now so generative
  // changes (root, scale, lengths, …) are audible without stop/start. No-op in a browser.
  if (playing && typeof hostBridge !== 'undefined' && hostBridge.isEmbedded) {
    try { rearmPlayback(); } catch (e) { console.error(e); }
  }

  // External (DAW-synced) playback follows every regeneration.
  if (typeof armExternalPlayback === 'function') {
    try { armExternalPlayback(); } catch (e) { console.error(e); }
  }
}
