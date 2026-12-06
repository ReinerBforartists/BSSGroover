// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
// Pattern presets and applyPreset() / applySchulzePreset().

const PRESETS = {
  // --- Classic Mode ---
  phaedra:        { mode:'classic', scale:'dorian',     root:50, bpm:100, stepsPerBeat:4, numerator:4, denominator:4, phraseLen:16, repeats:4,  density:70, maxInterval:3, variation:20, swing:0,  minNoteLen:2, maxNoteLen:6  },
  rubycon:        { mode:'classic', scale:'phrygian',   root:48, bpm:88,  stepsPerBeat:4, numerator:4, denominator:4, phraseLen:16, repeats:6,  density:65, maxInterval:2, variation:15, swing:15, minNoteLen:2, maxNoteLen:8  },
  timewind:       { mode:'classic', scale:'aeolian',    root:55, bpm:72,  stepsPerBeat:2, numerator:4, denominator:4, phraseLen:16, repeats:4,  density:60, maxInterval:4, variation:10, swing:0,  minNoteLen:3, maxNoteLen:10 },
  ricochet:       { mode:'classic', scale:'minorPent',  root:52, bpm:132, stepsPerBeat:4, numerator:4, denominator:4, phraseLen:16, repeats:8,  density:80, maxInterval:4, variation:30, swing:30, minNoteLen:1, maxNoteLen:4  },
  mirage:         { mode:'classic', scale:'mixolydian', root:57, bpm:96,  stepsPerBeat:4, numerator:4, denominator:4, phraseLen:12, repeats:4,  density:68, maxInterval:3, variation:25, swing:20, minNoteLen:2, maxNoteLen:5  },
  irrlicht:       { mode:'classic', scale:'phrygian',   root:48, bpm:60,  stepsPerBeat:2, numerator:4, denominator:4, phraseLen:24, repeats:3,  density:40, maxInterval:2, variation:8,  swing:0,  minNoteLen:4, maxNoteLen:12 },

  // --- Klaus Schulze Mode ---
  xenoglossia:    { mode:'schulze', scale:'phrygian',   root:48, bpm:65,  stepsPerBeat:2, numerator:4, denominator:4, phraseLen:24, repeats:4,  noteCount:2, minNoteLen:10, variation:10, swing:0  },
  crystals:       { mode:'schulze', scale:'dorian',     root:52, bpm:90,  stepsPerBeat:4, numerator:4, denominator:4, phraseLen:16, repeats:6,  noteCount:3, minNoteLen:6,  variation:20, swing:0  },
  dune:           { mode:'schulze', scale:'aeolian',    root:48, bpm:55,  stepsPerBeat:2, numerator:4, denominator:4, phraseLen:32, repeats:3,  noteCount:1, minNoteLen:20, variation:5,  swing:0  },

  // --- Offbeat Anchor Mode ---
  moog_sequencer: { mode:'offbeat', scale:'dorian',     root:50, bpm:115, stepsPerBeat:4, numerator:4, denominator:4, phraseLen:16, repeats:8,  density:80, maxInterval:3, anchorPattern:'offbeat', variation:25, swing:10, minNoteLen:2, maxNoteLen:4 },
  berlin_pulse:   { mode:'offbeat', scale:'phrygian',   root:48, bpm:125, stepsPerBeat:4, numerator:4, denominator:4, phraseLen:16, repeats:4,  density:60, maxInterval:2, anchorPattern:'every4',  variation:15, swing:0,  minNoteLen:2, maxNoteLen:4 },
  hypnosis:       { mode:'offbeat', scale:'aeolian',    root:55, bpm:95,  stepsPerBeat:4, numerator:4, denominator:4, phraseLen:12, repeats:6,  density:70, maxInterval:4, anchorPattern:'every3',  variation:30, swing:20, minNoteLen:2, maxNoteLen:6 },

  // --- Arpeggiator Mode ---
  starlight:      { mode:'arp', scale:'majorPent',  root:57, bpm:110, stepsPerBeat:4, numerator:4, denominator:4, phraseLen:16, repeats:4, density:100, arpChord:'maj7',  arpPattern:'updown', arpOctaves:2, variation:10, swing:0,  minNoteLen:1, maxNoteLen:2 },
  cosmic_wind:    { mode:'arp', scale:'dorian',     root:50, bpm:85,  stepsPerBeat:4, numerator:4, denominator:4, phraseLen:16, repeats:6, density:90,  arpChord:'min9',  arpPattern:'up',     arpOctaves:3, variation:20, swing:10, minNoteLen:1, maxNoteLen:3 },
  nebula:         { mode:'arp', scale:'mixolydian', root:55, bpm:120, stepsPerBeat:4, numerator:4, denominator:4, phraseLen:12, repeats:8, density:80,  arpChord:'dom13', arpPattern:'random', arpOctaves:2, variation:40, swing:25, minNoteLen:1, maxNoteLen:2 },

  // --- Motivic Mode ---
  dna_structure:  { mode:'motivic', scale:'dorian',   root:50, bpm:105, stepsPerBeat:4, numerator:4, denominator:4, phraseLen:16, repeats:4, density:75, maxInterval:3, variation:20, swing:0,  minNoteLen:2, maxNoteLen:6 },
  recursive:      { mode:'motivic', scale:'phrygian', root:48, bpm:90,  stepsPerBeat:4, numerator:4, denominator:4, phraseLen:16, repeats:6, density:65, maxInterval:2, variation:15, swing:15, minNoteLen:2, maxNoteLen:5 },
  evolutionary:   { mode:'motivic', scale:'aeolian',  root:55, bpm:80,  stepsPerBeat:4, numerator:4, denominator:4, phraseLen:24, repeats:3, density:70, maxInterval:4, variation:30, swing:0,  minNoteLen:2, maxNoteLen:8 },
};


/** Fills the controls with a preset and regenerates the open block. The block type does not change. */
function applyPreset(name) {
  const p = PRESETS[name];
  if (!p) return;

  // Helper to set value and trigger 'input' event for UI updates (like labels)
  const set = (id, v) => {
    const el = document.getElementById(id);
    if (el) {
      el.value = v;
      el.dispatchEvent(new Event('input'));
    }
  };

  // Basic Timing & Rhythm
  set('bpm', p.bpm);
  if (typeof bpmSyncApply === 'function') bpmSyncApply();   // Host BPM wins over the preset tempo
  set('stepsPerBeat', p.stepsPerBeat);
  set('numerator', p.numerator);
  set('denominator', p.denominator);
  set('swing', p.swing);

  // Phrase & Notes structure
  set('phraseLen', p.phraseLen);
  set('repeats', p.repeats);
  if (p.maxInterval !== undefined) set('maxInterval', p.maxInterval);
  if (p.density !== undefined) set('density', p.density);
  if (p.noteCount !== undefined) set('noteCount', p.noteCount);

  // Note Lengths
  if (p.minNoteLen !== undefined) set('minNoteLen', p.minNoteLen);
  if (p.maxNoteLen !== undefined) set('maxNoteLen', p.maxNoteLen);

  // Expression & Nuances
  set('variation', p.variation);
  set('course', p.course || 'hold');

  // Mode-specific settings (will be applied if the controls exist/are active)
  if (p.anchorPattern !== undefined) set('anchorPattern', p.anchorPattern);
  if (p.arpChord !== undefined) set('arpChord', p.arpChord);
  if (p.arpPattern !== undefined) set('arpPattern', p.arpPattern);
  if (p.arpOctaves !== undefined) set('arpOctaves', p.arpOctaves);

  // Scale and Root
  document.getElementById('scale').value = p.scale;
  document.getElementById('root').value = p.root;

  const open = (typeof findOpenBlock === 'function') ? findOpenBlock() : null;
  if (open && open.edited !== true) delete open.bars;   // length = pattern x repeats of the preset
  if (open && open.params) open.params.phraseLen = p.phraseLen;

  // Finalize by generating the sequence with new parameters in the CURRENT mode
  triggerMainSequencerUpdate();
  if (typeof neUpdateBarsInput === 'function') neUpdateBarsInput();
  // The preset set #numerator without a 'change' event; sync the editor's tracker.
  if (typeof neSyncNumeratorPrev === 'function') { try { neSyncNumeratorPrev(); } catch (e) {} }
}

/**
 * Sets default values for the Schulze mode without overriding
 * global length settings that would affect other modes.
 */
function applySchulzePreset() {
  const set = (id, v) => {
    const el = document.getElementById(id);
    if (el) {
      el.value = v;
      el.dispatchEvent(new Event('input'));
    }
  };
  // Set parameters that are truly unique to the "feel" of this mode
  set('bpm', 72);
  if (typeof bpmSyncApply === 'function') bpmSyncApply();
  set('stepsPerBeat', 2);
  set('phraseLen', 16);
  set('repeats', 4);
  set('variation', 15);
  set('noteCount', 2);
  document.getElementById('scale').value = 'dorian';
}
