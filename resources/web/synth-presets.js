// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
// Sound presets of the Engine tab in a Berlin School and ambient palette. A preset holds values of Engine controls;
// everything it leaves out comes from SYNTH_BASE.

// Defaults of all Engine controls; they have to match index.html.
const SYNTH_BASE = {
  synGateOn: 0, synGateRate: 2, synGateLen: 32, synGate1: 1, synGate2: 1, synGate3: 1, synGate4: 1, synGate5: 1, synGate6: 1, synGate7: 1, synGate8: 1, synGate9: 1, synGate10: 1, synGate11: 1, synGate12: 1, synGate13: 1, synGate14: 1, synGate15: 1, synGate16: 1, synGate17: 1, synGate18: 1, synGate19: 1, synGate20: 1, synGate21: 1, synGate22: 1, synGate23: 1, synGate24: 1, synGate25: 1, synGate26: 1, synGate27: 1, synGate28: 1, synGate29: 1, synGate30: 1, synGate31: 1, synGate32: 1,
  synRingMix: 0, synRingHz: 220, synRingFine: 0, synRingFollow: 1,
  synL1DestA: 0, synL1AmtA: 0, synL1DestB: 0, synL1AmtB: 0, synL2DestA: 0, synL2AmtA: 0, synL2DestB: 0, synL2AmtB: 0,
  // Response curves of the assignments, empty = Linear.
  synL1RespA: '', synL1RespB: '', synL2RespA: '', synL2RespB: '', synL3RespA: '', synL3RespB: '', synL4RespA: '', synL4RespB: '', synE3RespA: '', synE3RespB: '', synC1Resp: '', synC2Resp: '',
  synL1Trig: 0, synL1Delay: 0, synL1Smooth: 0, synL1Phase: 0, synL1Curve: '', synL2Trig: 0, synL2Delay: 0, synL2Smooth: 0, synL2Phase: 0, synL2Curve: '',
  synOsc1: 1, synOsc2: 1, synCutoff: 950, synReso: 60, synDrive: 180, synResTrim: 100, synOsc1Inv: 0, synOsc2Inv: 0, synOsc3Inv: 0, synClipDist: 0, synEnvCurve: 0, synGlideCurve: 0, synVelAmpCurve: 100, synVelCutAnchor: 79, synClipGain: 100, synClipHigh: 116, synClipLow: 116, synFAmt: 12, synFAtt: 350,
  // Osc 3: off by default. The uni flag decides whether osc 3 joins the unison voices.
  synOsc3On: 0, synOsc3Wave: 1, synOsc3Oct: 0, synOsc3Level: 0, synOsc3Fine: 0, synOsc3Wt: 0, synOsc3Uni: 1,
  // Osc 3 as modulation source: off / 0 = feature silent. Key track on follows the note exactly; off = fixed pitch at
  // middle C plus the osc 3 octave/fine.
  synOsc3LowMode: 0, synOsc3ModFilter: 0, synOsc3ModTrack: 1,
  synOsc1LowMode: 0, synOsc1ModFilter: 0, synOsc1ModTrack: 1, synOsc2LowMode: 0, synOsc2ModFilter: 0, synOsc2ModTrack: 1,
  // Wheel Depth: default 50 % - half depth while the wheel rests so Pitch Mod sounds immediately, the wheel sweeps from
  // half to full; 0 % = constant depth, 100 % = full scaling by the wheel.
  synOsc1Kbd: 1, synOsc2Kbd: 1, synOsc3Kbd: 1, synOsc1ModPitch: 0, synOsc2ModPitch: 0, synOsc3ModPitch: 0, synWheelDepth: 50,
  // Osc 1/2 octave and fine tuning.
  synOsc1Fine: 0, synOsc1Oct: 0, synOsc2Fine: 0, synOsc2Oct: 0,
  // Osc 1/2 on-off switches: off takes the oscillator out of the mix while its phase runs on (osc sync).
  synOsc1On: 1, synOsc2On: 1,
  // Osc 3 detune in cents like the detune of osc 2.
  synOsc3Detune: 0,
  // Pitch in whole semitones per oscillator and the detune of osc 1.
  synOsc1Pitch: 0, synOsc2Pitch: 0, synOsc3Pitch: 0, synOsc1Detune: 0,
  // Table selection and pulse width/PWM/rate per oscillator; the defaults are Monster for every oscillator. They persist
  // like every other value.
  synOsc1WtSet: 0, synOsc2WtSet: 0, synOsc3WtSet: 0,
  synOsc1Width: 50, synOsc1PwmDepth: 0, synOsc1PwmRate: 30,
  synOsc2Width: 50, synOsc2PwmDepth: 0, synOsc2PwmRate: 30,
  synOsc3Width: 50, synOsc3PwmDepth: 0, synOsc3PwmRate: 30,
  // Rectify per oscillator: 0 = clean.
  synOsc1Rect: 0, synOsc2Rect: 0, synOsc3Rectify: 0,
  // Saturation per oscillator: 0 = linear.
  synOsc1Sat: 0, synOsc2Sat: 0, synOsc3Sat: 0, synOsc1Lp: 100, synOsc2Lp: 100, synOsc3Lp: 100, synShapeCurve: 0, synShapeMs: 0, synShapeDraw: '', synOsc1Pan: 0, synOsc2Pan: 0, synOsc3Pan: 0, synOsc1Phase: 0, synOsc1DblPhase: 0, synOsc2Phase: 0, synOsc2DblPhase: 0, synOsc3Phase: 0, synOsc3DblPhase: 0, synO1EnvCurve: 1, synO2EnvCurve: 1, synO3EnvCurve: 1,
  synShape: 0, synShapePhase: 0, synApMix: 0, synApHz: 100, synApFb: 50, synApTrack: 0, synOsc1Dbl: 0, synOsc1DblSemi: 0, synOsc1DblPos: 0, synOsc2Dbl: 0, synOsc2DblSemi: 0, synOsc2DblPos: 0, synOsc3Dbl: 0, synOsc3DblSemi: 0, synOsc3DblPos: 0,
  synFDec: 2500, synFSus: 30, synAAtt: 250, synACurve: 0, synDrift: 0, synADec: 2000, synASus: 70, synRel: 400, synLfoRate: 70, synLfoDepth: 300,
  synDetune: 7, synPitch: 0, synOsc1Lvl: 100, synOsc2Lvl: 100, synUniVoices: 1, synUniDetune: 12, synUniSpread: 80, synPan: 0, synPhase: 0, synFmTrack: 100, synEnvExp: 0, synSatPost: 0, synArpOn: 0, synArpMode: 0, synArpOct: 1, synArpBeat: 14, synArpGate: 50, synArpHold: 0, synVelFEnv: 0, synVelAmpDb: 0, synCtlWideRate: 0, synWheelVib: 1, synSat: 0, synUniPhase: 0, synUniInt: 0, synPoly: 32, synOsc1Super: 0, synOsc2Super: 0, synOsc3Super: 0, synC1Src: 0, synC1Cc: 11, synC1Par: '', synC1Dest: 0, synC1Amt: 0, synC2Src: 0, synC2Cc: 11, synC2Par: '', synC2Dest: 0, synC2Amt: 0, synGlideAuto: 0, synFm: 0, synFm2: 0, synFm3: 0, synRingOsc: 0,
  synNoise: 0, synFiltMode: 0, synFiltSlope: 24, synKeyTrack: 0, synVelCut: 0, synAftertouch: 2, synBendRange: 2, synGlide: 0, synSlide: 70, synSync: 0, synOsc3Sync: 0, synOsc1Uni: 1, synOsc2Uni: 1, synL1Shape: 0, synL1Sync: 0, synL1Fade: 0,
  synL1Pitch: 0, synL1Amp: 0, synL1Pwm: 0, synL2On: 0, synL2Rate: 20, synL2Shape: 0, synL2Sync: 0, synL2Fade: 0, synL2Cut: 0,
  synL2Pitch: 0, synL2Amp: 0, synL2Pwm: 0, synFRel: 0, synL1On: 1, synNoiseType: 0, synOsc1TexDensity: 50, synOsc1TexRange: 30, synOsc1TexGlide: 30, synOsc1TexSpeed: 40, synOsc1TexShape: 0, synOsc1TexPulse: 0, synOsc1TexSeed: 0, synOsc2TexDensity: 50, synOsc2TexRange: 30, synOsc2TexGlide: 30, synOsc2TexSpeed: 40, synOsc2TexShape: 0, synOsc2TexPulse: 0, synOsc2TexSeed: 0, synOsc3TexDensity: 50, synOsc3TexRange: 30, synOsc3TexGlide: 30, synOsc3TexSpeed: 40, synOsc3TexShape: 0, synOsc3TexPulse: 0, synOsc3TexSeed: 0, synOsc1Wt: 0, synOsc2Wt: 0, synF2Mode: 0, synF2Hz: 1200, synF2Reso: 30, synF2Follow: 0, synF2Par: 0, synF2MorphOn: 0, synF2Morph: 50, synMono: 1, synLegato: 0, synGate: 90,
  // Extended LFO division - beats per cycle as a number; raw value = beats x 3, 0 = Off (the Sync list decides).
  synL1BeatsExt: 0, synL2BeatsExt: 0,
  // LFO 3: a third slot source next to LFO 1/2 - off by default; the raw rate value is Hz x 100, like the one of LFO 2.
  synL3On: 0, synL3Rate: 20, synL3Shape: 0, synL3Sync: 0, synL3BeatsExt: 0, synL3Trig: 0, synL3Delay: 0, synL3Fade: 0,
  synL3Smooth: 0, synL3Phase: 0, synL3Curve: '', synL3DestA: 0, synL3AmtA: 0, synL3DestB: 0, synL3AmtB: 0,
  // LFO 4: a fourth slot source with its own state - off by default; the raw rate value is Hz x 100, like the one of LFO 2.
  synL4On: 0, synL4Rate: 20, synL4Shape: 0, synL4Sync: 0, synL4BeatsExt: 0, synL4Trig: 0, synL4Delay: 0, synL4Fade: 0,
  synL4Smooth: 0, synL4Phase: 0, synL4Curve: '', synL4DestA: 0, synL4AmtA: 0, synL4DestB: 0, synL4AmtB: 0,
  // Env 3: a free ADSR with two slots - no switch of its own, both amounts 0 keep the former sound. The raw values are
  // milliseconds (attack/decay/release), sustain in percent and the target lists as everywhere else.
  synO1EnvOn: 0, synO1EnvDly: 0, synO1EnvAtt: 100, synO1EnvDec: 1000, synO1EnvSus: 100, synO1EnvRel: 0,
  synO2EnvOn: 0, synO2EnvDly: 0, synO2EnvAtt: 100, synO2EnvDec: 1000, synO2EnvSus: 100, synO2EnvRel: 0,
  synO3EnvOn: 0, synO3EnvDly: 0, synO3EnvAtt: 100, synO3EnvDec: 1000, synO3EnvSus: 100, synO3EnvRel: 0,
  synE3Att: 100, synE3Dec: 1000, synE3Sus: 50, synE3Rel: 300, synE3Inv: 0, synE3Lin: 0,
  synE3DestA: 0, synE3AmtA: 0, synE3DestB: 0, synE3AmtB: 0,
  // Range of the pitch targets: off = amount 1.0 is +-1 octave, on = a fixed factor 5, amount 1.0 is +-5 octaves.
  synPitchRange: 1,
  // Quantized S&H: the switch per LFO and the global scale grid - root pitch class (C = 0) and scale type
  // (0 chromatic, 1 major, 2 minor, 3 pentatonic).
  synL1Quant: 0, synL2Quant: 0, synScaleRoot: 0, synScaleType: 0,
  fxDist: 0, fxDelayTime: 350, fxDelayFb: 45, fxDelayMix: 25, fxRevSize: 60, fxRevDamp: 50, fxRevMix: 20, fxChorusMix: 0,
  fxChorusRate: 60, fxChorusDepth: 30, fxDelaySync: 0, fxDelayPP: 0, fxDelayDamp: 30, fxRevPre: 0, fxRevWidth: 100,
  // Tape echo wow & flutter: depth in ms of the delay-time deviation, rate in Hz; depth 0 = off.
  fxDelayWowDepth: 0, fxDelayWowRate: 50, fxDelayFlutterDepth: 0, fxDelayFlutterRate: 700,
  // Tape echo saturation: soft tanh on every pass through the echo loop; 0 = off.
  fxDelaySat: 0,
  fxDistType: 0, fxDistBoost: 0, fxDistRef: 13, fxDistPeak: 0, fxDistLowCut: 20, fxPhStages: 6, fxPhCenter: 600, fxPhSpread: 100, fxPhTri: 0, fxPhMix: 0, fxPhRate: 30, fxPhDepth: 60, fxPhFb: 40, fxFlMix: 0, fxFlRate: 20, fxFlDepth: 20, fxFlFb: 50,
  fxDistOn: 1, fxChorusOn: 1, fxChorusFb: 0, fxDelayFeed: 0, fxDelayRight: 0, fxDelayTone: 20000, fxPhOn: 1, fxFlOn: 1, fxDelayOn: 1, fxRevOn: 1, fxDelaySpread: 0, fxDelayCross: 0, fxOrder: 0, fxCompRel: 150, fxCompMix: 100, fxRevMod: 0, fxRevModRate: 50, fxRevLowCut: 20, fxRevHighCut: 4000, fxRevFreeze: 0, fxChorusSync: 0, fxPhSync: 0, fxFlSync: 0, fxDelayStereo: 0, fxDelayLowCut: 20, fxWidthOn: 1, fxWidth: 100, fxDelayTap2: 50, fxDelayTap2Lvl: 0, fxDelayTap2Pan: 0, fxDelayTap3: 75, fxDelayTap3Lvl: 0, fxDelayTap3Pan: 0, fxChorusTime: 140, fxChorusVoices: 3, fxDistTone: 20000, fxDistLevel: 0, fxDistMix: 100, fxDistBits: 0, fxDistHold: 0, fxRingOn: 1, fxRing: 0, fxRingHz: 440, fxCompOn: 1, fxComp: 0, fxCompAtt: 100, fxCompLevel: 0, fxCompMulti: 0, fxCompLow: 0, fxCompMid: 0, fxCompHigh: 0, fxCompUp: 0, fxEqOn: 1, fxEqLevel: 0, fxEqFreq: 1000, fxEqQ: 10, fxEqTone: 0, fxLimOn: 1, fxLimCeiling: -0.3, fxLimAttack: 0.5, fxLimRelease: 50, fxLevel: 0
};

// Waves: 0 sine, 1 saw, 2 square, 3 triangle, 4 pulse. Filter mode: 0 LP24, 1 LP12, 2 BP, 3 HP. LFO shape: 0 sine, 1 tri, 2 saw,
// 3 square, 4 S&H. Sync: 0 free, 1..7 = 4 bars, 2 bars, 1 bar, 1/2, 1/4, 1/8, 1/16 (LFO) | echo: 1/2, 1/4, dotted 1/8, 1/8, 1/8T, 1/16, dotted 1/4.
const SYNTH_PRESETS = {
  // Sequencer voice: even notes, one cutoff swell per two bars (tempo-synced LFO), little echo and hall.
  'Schulze Sequenz (70 to 07)': {
    synOsc1: 1, synOsc2: 1, synOsc2Lvl: 80, synDetune: 3, synOsc3On: 1, synOsc3Wave: 0, synOsc3Oct: -1, synOsc3Level: 25, synCutoff: 2200, synReso: 30, synDrive: 160,
    synFAmt: 3, synFAtt: 2, synFDec: 200, synFSus: 10, synAAtt: 60, synADec: 300, synASus: 55, synRel: 90,
    synLfoRate: 4, synLfoDepth: 1600, synL1Sync: 2, synKeyTrack: 40, synVelCut: 8,
    fxDelaySync: 3, fxDelayMix: 25, fxDelayFb: 40, fxDelayPP: 60, fxDelayDamp: 25,
    fxRevSize: 55, fxRevMix: 12, fxRevDamp: 35, fxLevel: 9 },
  'Pulsing Gate': {
    synOsc1: 2, synOsc2: 1, synDetune: 6, synOsc3On: 1, synOsc3Wave: 0, synOsc3Oct: -1, synOsc3Level: 30, synCutoff: 1260, synReso: 20, synDrive: 160,
    synFAmt: 10, synFAtt: 20, synFDec: 400, synFSus: 40, synAAtt: 10, synADec: 100, synASus: 100, synRel: 150,
    synLfoDepth: 0, synL1Shape: 3, synL1Smooth: 8, synL1Sync: 6, synL1Amp: 80,
    fxDelaySync: 3, fxDelayMix: 30, fxDelayFb: 45, fxDelayPP: 70, fxRevSize: 55, fxRevMix: 18, fxChorusMix: 20, fxLevel: 5 },
  // Env 3 as a pitch zap and a slow filter journey: one ADSR curve drives two slots. The fast attack is the pitch accent
  // on Vibrato, the long decay the cutoff movement; sustain 0 so both settle back. Env 3 is the only movement.
  'BS Zap & Swell': {
    synCutoff: 750, synFAmt: 0, synAAtt: 60, synRel: 1200, synL1On: 0,
    synE3Att: 30, synE3Dec: 2600, synE3Sus: 0, synE3Rel: 700,
    synE3DestA: 16, synE3AmtA: 30,   // Cutoff: amount 0.30 = +4 octaves x 0.30 at full envelope
    synE3DestB: 18, synE3AmtB: 15,   // Vibrato: amount 0.15 = +1 octave of raw cents x 0.15 at full envelope
    fxLevel: 6, fxLevel: 5 },                     // loudness matched like the other presets (level_presets.js procedure, target -10 LUFS short-term)
  // Quantized S&H random sequence: LFO 1 as sample & hold, tempo-synced to eighth notes, snapped to C minor pentatonic on
  // Pitch 1, so the sequence wanders over two octaves anchored to the played note.
  'BS Random Steps': {
    synCutoff: 1400, synFAmt: 10, synFAtt: 6, synAAtt: 25,
    synLfoDepth: 0,                     // LFO 1 drives the Pitch-1 slot only - no random cutoff drift on top
    synL1Shape: 4,                      // sample & hold
    synL1Sync: 6,                       // 1/8 note: one draw per eighth, tempo-synced
    synL1DestA: 12, synL1AmtA: 100,     // Pitch 1, amount 1.0 = +-1 octave raw range -> grid offsets within +-12 semitones
    synL1Quant: 1,                      // quantize on
    synScaleRoot: 0, synScaleType: 4,   // C, minor pentatonic {0,3,5,7,10, fxLevel: 6}
    synL1Smooth: 10,                    // ~5 ms glide between the steps
    fxLevel: 8 },                       // loudness matched like the other presets (level_presets.js procedure, target -10 LUFS short-term)
  // A held tone into a long tape echo: the movement comes from the echo loop. Tempo-synced dotted quarter with high
  // feedback, so every repeat passes the loop again and collects wow, flutter and saturation; damping darkens the repeats.
  'BS Tape Echo Drone': {
    synCutoff: 700, synReso: 30,        // dark and steady - the filter does not move
    synFAmt: 0,                         // no filter envelope: the tone stays where it is
    synAAtt: 400, synASus: 100, synRel: 3000,   // slow swell, held level, long ring-out into the echo
    synL1On: 0,                         // LFO 1 off - calm oscillators, the echo is the only movement
    fxDelaySync: 7,                     // dotted quarter note, tempo-synced
    fxDelayFb: 85,                      // high feedback: many audible passes through the loop
    fxDelayMix: 60, fxDelayDamp: 60,    // wet-heavy and damped - the repeats sink back instead of piling up
    fxDelayWowDepth: 45,                // 0.45 ms peak deviation of the read time (audible band, below the EP-3 figure)
    fxDelayFlutterDepth: 20,            // 0.20 ms - the smaller, faster wobble
    fxDelaySat: 45,                     // tanh stage in the loop on every pass
    fxLevel: 8, fxLevel: -6 },                       // loudness matched like the other presets (level_presets.js procedure, target -10 LUFS short-term)
  // Slow wavetable journey: a free-running sine LFO sweeps the morph position through the table (slot A = WtPos) and
  // moves the cutoff along with it (slot B).
  'BS Wavetable Drift': {
    synOsc1: 5,                         // wavetable - the wave the scan travels through (shared table "Monster")
    synOsc2On: 0,                       // single voice: one clean scan instead of two oscillators
    synOsc1Wt: 50,                      // morph centred so the +-0.5 slot sweep spans frames 0..1 without clamping
    synLfoDepth: 0,                     // fixed LFO cutoff depth off - the slots below are the only movement
    synLfoRate: 10,                     // 0.10 Hz free: one full table traversal per ~10 s (slow journey)
    synL1DestA: 20, synL1AmtA: 50,      // WtPos: amount 0.5 = +-half the position range (PPG: +-32 of 64 waves)
    synL1DestB: 16, synL1AmtB: 25,      // Cutoff: amount 0.25 = +-1 octave, following the same sine
    synFAmt: 0,                         // no filter envelope: a steady base for the journey
    synRel: 1000,                       // longer ring-out so the scan does not stop abruptly
    fxLevel: 12, fxLevel: 11 },                       // loudness matched like the other presets (level_presets.js procedure, target -10 LUFS short-term)
  // A polyphonic pad with three independent slow movements: cutoff, level (tremolo) and pulse width, each on its own free
  // LFO at rates that are not multiples of each other, so the pad never settles into one repeating pattern.
  'BS Triple Drift Pad': {
    synOsc1: 4, synOsc2: 4,               // both pulse (PWM) - the PW slot only moves pulse oscillators
    synOsc1Width: 40, synOsc2Width: 40, synOsc3Width: 40,   // centre width; the ±0.09 sweep spans 0.31..0.49
    synUniVoices: 3,                      // unison with detune (the base ±12 cents stays)
    synMono: 0,                           // polyphonic pad: notes overlap and ring like the bank's Pad presets
    synCutoff: 1200, synReso: 25,         // journey base; ±1.2 octaves sweeps ~517..2785 Hz
    synFAmt: 0,                           // no filter envelope: a steady base for the LFO journey
    synAAtt: 600, synASus: 100, synRel: 2500,   // pad swell, held level, long ring-out (bank Pad practice)
    synLfoDepth: 0,                       // fixed LFO cutoff depth off - the slots are the only movement
    synLfoRate: 7,                        // 0.07 Hz free: one cutoff cycle per ~14.3 s
    synL1DestA: 16, synL1AmtA: 30,        // Cutoff: amount 0.30 = ±1.2 octaves
    synL2On: 1, synL2Rate: 11,            // 0.11 Hz free: one tremolo cycle per ~9.1 s
    synL2DestA: 17, synL2AmtA: 30,        // Amp: unipolar, amount 0.30 = gain 1.0..0.7
    synL3On: 1, synL3Rate: 13,            // 0.13 Hz free: one width cycle per ~7.7 s
    synL3DestA: 19, synL3AmtA: 20,        // PW: amount 0.20 = ±0.09 width
    fxLevel: 9, fxLevel: 8 },                         // loudness matched like the other presets (level_presets.js procedure, target -10 LUFS short-term)
  // A sequencer bass whose filter opens per note by velocity: with the Moog velocity switch the loudness stays fixed and
  // Vel > Cut moves only the cutoff; a short filter pluck gives every note the same snap.
  'BS Velocity Sequence Bass': {
    synOsc1: 1, synOsc2: 1, synOsc2Pitch: -12, synOsc2Lvl: 80,   // saw + saw one octave below
    synCutoff: 1500, synReso: 40, synKeyTrack: 40,                 // cutoff at velocity 1.0; key tracking like the sequencer voice
    synVelAmpCurve: 0, synVelCutAnchor: 100, synVelCut: 24,                                  // fixed loudness, velocity opens the filter over 2 octaves
    synFAmt: 14, synFAtt: 2, synFDec: 160, synFSus: 10,            // short filter pluck per note
    synAAtt: 3, synADec: 220, synASus: 70, synRel: 90,
    fxLevel: 10, fxLevel: 9 },                                                  // loudness matched like the other presets (level_presets.js procedure, target -10 LUFS short-term)
  // A notch that wanders through the spectrum: Filter 2 morphed to notch, its cutoff moved by a slow free LFO over two
  // detuned saws plus noise; the ladder stays wide open.
  'BS Wandering Notch': {
    synOsc1: 1, synOsc2: 1, synDetune: 7, synNoise: 12,             // broadband source: two detuned saws plus noise
    synCutoff: 9000, synReso: 15, synFAmt: 0,                       // ladder wide open, no filter envelope
    synF2Mode: 1, synF2MorphOn: 1, synF2Morph: 50,                  // Filter 2 on, morph on the notch anchor
    synF2Hz: 1200, synF2Reso: 35,                                   // notch centre 1200 Hz, moderate resonance
    synLfoDepth: 0, synLfoRate: 12,                                 // 0.12 Hz free; fixed LFO cutoff depth off
    synL1DestA: 2, synL1AmtA: 40,                                   // F2 Cut: amount 0.40 = +-1.6 octaves
    synAAtt: 400, synASus: 100, synRel: 1500,                       // pad swell and ring-out
    fxLevel: 9, fxLevel: 8 },                                                   // loudness matched like the other presets (level_presets.js procedure, target -10 LUFS short-term)
  // A step sequence on three targets: three drawn 8-step curves on the eighth-note grid walk the pitch (C minor
  // pentatonic), the cutoff and the resonance.
  'BS Step Sequence': {
    synLfoDepth: 0,                          // fixed LFO cutoff depth off - LFO 1 drives the Pitch-1 slot alone
    synFAmt: 0,                              // no filter envelope: the three step curves are the only movement
    synReso: 50,                             // resonance base 0.5; amount 0.50 keeps resLive inside 0.26..0.82 (< 1.0)
    synAAtt: 40, synADec: 240, synRel: 150,  // step articulation: fast attack, decay over one eighth
    synL1Sync: 3,                            // 1 bar cycle: 8 steps = eighth notes, phase locked to the transport
    synL1Curve: '[[0,0,0.5],[0.121,0,0.5],[0.125,0.25,0.5],[0.246,0.25,0.5],[0.25,0.5833333333,0.5],[0.371,0.5833333333,0.5],[0.375,0.8333333333,0.5],[0.496,0.8333333333,0.5],[0.5,1,0.5],[0.621,1,0.5],[0.625,0.8333333333,0.5],[0.746,0.8333333333,0.5],[0.75,0.5833333333,0.5],[0.871,0.5833333333,0.5],[0.875,0.25,0.5],[0.996,0.25,0.5]]',
    synL1DestA: 12, synL1AmtA: 100,          // Pitch 1: amount 1.0 = +-1 octave; highest step +12 st on the grid
    synL3On: 1, synL3Sync: 3,                // LFO 3: second curve source, same bar cycle
    synL3Curve: '[[0,0.75,0.5],[0.121,0.75,0.5],[0.125,-0.75,0.5],[0.246,-0.75,0.5],[0.25,0.25,0.5],[0.371,0.25,0.5],[0.375,-0.25,0.5],[0.496,-0.25,0.5],[0.5,0.75,0.5],[0.621,0.75,0.5],[0.625,-0.75,0.5],[0.746,-0.75,0.5],[0.75,0.5,0.5],[0.871,0.5,0.5],[0.875,-0.5,0.5],[0.996,-0.5,0.5]]',
    synL3DestA: 16, synL3AmtA: 40,           // Cutoff: amount 0.40 = +-1.6 octaves
    synL4On: 1, synL4Sync: 3,                // LFO 4: third curve source, same bar cycle
    synL4Curve: '[[0,-0.6,0.5],[0.121,-0.6,0.5],[0.125,-0.2,0.5],[0.246,-0.2,0.5],[0.25,0.8,0.5],[0.371,0.8,0.5],[0.375,-0.4,0.5],[0.496,-0.4,0.5],[0.5,-0.6,0.5],[0.621,-0.6,0.5],[0.625,0.2,0.5],[0.746,0.2,0.5],[0.75,0.8,0.5],[0.871,0.8,0.5],[0.875,-0.2,0.5],[0.996,-0.2,0.5]]',
    synL4DestA: 1, synL4AmtA: 50,            // Resonance: resLive = 0.5 + 0.8*0.5*v -> 0.26..0.82, no self-oscillation
    fxLevel: 10, fxLevel: 9 },                           // loudness matched like the other presets (level_presets.js procedure, target -10 LUFS short-term)
  // A polymeter: three step curves of 8, 12 and 16 steps (cycles of 4, 6 and 8 beats) on one eighth-note grid walk the
  // pitch, step the cutoff and accent the level; the figure repeats only after 24 beats.
  'BS Polymeter': {
    synLfoDepth: 0,                          // fixed LFO cutoff depth off - the three step curves are the only movement
    synFAmt: 0,                              // no filter envelope
    synAAtt: 45, synADec: 600, synASus: 90,  // fast attack, long enough that the accents shape a held note
    synL1BeatsExt: 12,                       // 4-beat cycle: 8 steps = eighth notes (raw value = beats x 3)
    synL1Curve: '[[0.0,0.0,0.5],[0.121,0.0,0.5],[0.125,0.25,0.5],[0.246,0.25,0.5],[0.25,0.4167,0.5],[0.371,0.4167,0.5],[0.375,0.5833,0.5],[0.496,0.5833,0.5],[0.5,0.8333,0.5],[0.621,0.8333,0.5],[0.625,0.5833,0.5],[0.746,0.5833,0.5],[0.75,0.4167,0.5],[0.871,0.4167,0.5],[0.875,0.25,0.5],[0.996,0.25,0.5]]',
    synL1DestA: 12, synL1AmtA: 100,          // Pitch 1: amount 1.0 = +-1 octave; the steps sit on C minor-pentatonic degrees
    synL3On: 1, synL3BeatsExt: 18,           // LFO 3: 6-beat cycle = 12 eighth-note steps
    synL3Curve: '[[0.0,-0.7,0.5],[0.079333,-0.7,0.5],[0.083333,-0.3,0.5],[0.162667,-0.3,0.5],[0.166667,0.1,0.5],[0.246,0.1,0.5],[0.25,0.5,0.5],[0.329333,0.5,0.5],[0.333333,0.8,0.5],[0.412667,0.8,0.5],[0.416667,0.9,0.5],[0.496,0.9,0.5],[0.5,0.4,0.5],[0.579333,0.4,0.5],[0.583333,-0.1,0.5],[0.662667,-0.1,0.5],[0.666667,-0.5,0.5],[0.746,-0.5,0.5],[0.75,-0.8,0.5],[0.829333,-0.8,0.5],[0.833333,-0.6,0.5],[0.912667,-0.6,0.5],[0.916667,-0.7,0.5],[0.996,-0.7,0.5]]',
    synL3DestA: 16, synL3AmtA: 40,           // Cutoff: amount 0.40 = +-1.6 octaves; widest step +-1.44
    synL4On: 1, synL4BeatsExt: 24,           // LFO 4: 8-beat cycle = 16 eighth-note steps
    synL4Curve: '[[0.0,-1.0,0.5],[0.0585,-1.0,0.5],[0.0625,0.6,0.5],[0.125,0.6,0.5],[0.1875,0.6,0.5],[0.246,0.6,0.5],[0.25,0.0,0.5],[0.3085,0.0,0.5],[0.3125,0.6,0.5],[0.375,0.6,0.5],[0.4335,0.6,0.5],[0.4375,-0.5,0.5],[0.496,-0.5,0.5],[0.5,-1.0,0.5],[0.5585,-1.0,0.5],[0.5625,0.6,0.5],[0.621,0.6,0.5],[0.625,0.3,0.5],[0.6835,0.3,0.5],[0.6875,0.6,0.5],[0.746,0.6,0.5],[0.75,0.0,0.5],[0.8085,0.0,0.5],[0.8125,0.6,0.5],[0.875,0.6,0.5],[0.9335,0.6,0.5],[0.9375,-0.5,0.5],[0.996,-0.5,0.5]]',
    synL4DestA: 17, synL4AmtA: 50,           // Amp: unipolar, amount 0.50 -> gain 1.0..0.6 (accents)
    synL4Smooth: 8,                          // hard amplitude steps click without a smoother
    fxLevel: 10, fxLevel: 9 },                           // loudness matched like the other presets (level_presets.js procedure, target -10 LUFS short-term)

  // Four sounds for the per-oscillator FM and stack. Chain bells: sine carriers, osc 3 -> osc 2 -> osc 1 at the ratios
  // 3 : 2 : 1, the modulators silent; Env 3 lets both FM amounts die away, so the brightness falls like a struck bell.
  'BS Chain Bells': { synE3Lin: 16,
    synOsc1: 0, synOsc2: 0, synOsc3Wave: 0, synOsc2On: 0, synOsc3On: 0, synOsc2Oct: 1, synOsc3Oct: 1, synOsc3Pitch: 7, synDetune: 0,
    synFm: 25.02, synFm2: 24, synE3DestA: 23, synE3AmtA: 38.07, synE3DestB: 27, synE3AmtB: 33.64, synE3Att: 1.1, synE3Dec: 1123, synE3Sus: 0, synE3Rel: 424,
    synCutoff: 9000, synReso: 5, synFAmt: 0, synLfoDepth: 0, synAAtt: 2, synADec: 2200, synASus: 0, synRel: 1800,
    fxDelayMix: 28, fxDelayFb: 45, fxRevMix: 22, fxRevSize: 70, synKeyTrack: 50, fxLevel: -2 },
  // Metal drone: the full FM ring at small amounts, osc 2 a fifth up (not a whole ratio with osc 1, hence the metal).
  // Two slow free LFOs move FM 2 and FM 3 and a third the cutoff, none of them in step.
  'BS Metal Drone': {
    synOsc1: 1, synOsc2: 1, synOsc3Wave: 3, synOsc2Pitch: 7, synOsc3On: 1, synOsc3Oct: -1, synOsc3Level: 45, synOsc2Lvl: 45, synDetune: 3,
    synFm: 29.95, synFm2: 20, synFm3: 12, synL1DestA: 27, synL1AmtA: 6.42, synLfoRate: 7, synL2On: 1, synL2Rate: 11, synL2DestA: 28, synL2AmtA: 6.37,
    synL3On: 1, synL3Rate: 5, synL3DestA: 16, synL3AmtA: 22, synCutoff: 4000, synReso: 30, synFAmt: 0, synLfoDepth: 0,
    synAAtt: 900, synASus: 100, synRel: 5000, synDrift: 15, fxDelayMix: 22, fxDelayFb: 55, fxRevMix: 35, fxRevSize: 90, fxLevel: -2 },
  // Stacked field: all three oscillators stacked, an octave apart, a slow cutoff LFO underneath.
  'BS Stacked Field': {
    synOsc1: 1, synOsc2: 1, synOsc3Wave: 1, synOsc3On: 1, synOsc3Oct: -1, synOsc3Level: 55, synOsc2Oct: 1, synOsc2Lvl: 40,
    synOsc1Super: 28, synOsc2Super: 36, synOsc3Super: 14, synMono: 0, synCutoff: 5000, synReso: 18, synFAmt: 0, synLfoDepth: 0,
    synL1DestA: 16, synL1AmtA: 25, synLfoRate: 6, synAAtt: 1200, synASus: 100, synRel: 3500, fxRevMix: 32, fxRevSize: 85, synKeyTrack: 50, fxLevel: -1 },
  // Shimmer pad: a lean saw below, wide stacks only on the two upper oscillators, their level breathing slowly.
  'BS Shimmer Pad': {
    synOsc1: 1, synOsc2: 1, synOsc3Wave: 2, synOsc1Oct: -1, synOsc2Oct: 1, synOsc3On: 1, synOsc3Oct: 2, synOsc3Level: 22, synOsc2Lvl: 45,
    synOsc2Super: 55, synOsc3Super: 40, synMono: 0, synCutoff: 5000, synReso: 15, synFAmt: 0, synLfoDepth: 0,
    synL1DestA: 8, synL1AmtA: 18, synLfoRate: 9, synL2On: 1, synL2Rate: 6, synL2DestA: 16, synL2AmtA: 20,
    synAAtt: 900, synASus: 100, synRel: 3000, fxDelayMix: 20, fxDelayFb: 40, fxRevMix: 35, fxRevSize: 80, synKeyTrack: 50, fxLevel: -2 },
  // Eight more of the same family (sequences, basses, leads, pads, a drone).
  // Pluck: sine pair 1:2, Env 3 snaps the FM shut on every step.
  'BS FM Pluck Sequence': {
    synOsc1: 0, synOsc2: 0, synOsc2Oct: 1, synOsc2On: 0, synDetune: 0, synFm: 53.5, synE3DestA: 23, synE3AmtA: 52.4, synE3Att: 0.6, synE3Dec: 137, synE3Sus: 0, synE3Rel: 120,
    synCutoff: 5000, synReso: 18, synFAmt: 18, synFDec: 260, synFSus: 0, synAAtt: 2, synADec: 420, synASus: 0, synRel: 220, synVelCut: 18, synGate: 60,
    fxDelayMix: 30, fxDelayFb: 45, synKeyTrack: 50, fxLevel: 5 },
  // Glass: triangle carrier, modulator two octaves up; a slow LFO changes how glassy each pass is.
  'BS Glass Sequence': { synE3Lin: 12,
    synOsc1: 3, synOsc2: 0, synOsc2Oct: 2, synOsc2On: 0, synDetune: 0, synFm: 53.435694156, synLfoRate: 8, synL1DestA: 23, synL1AmtA: 1.297716282, synE3DestA: 23, synE3AmtA: 36.77, synE3Att: 0.5, synE3Dec: 302, synE3Sus: 9.5, synE3Rel: 362,
    synCutoff: 7000, synReso: 12, synFAmt: 0, synLfoDepth: 0, synAAtt: 3, synADec: 700, synASus: 25, synRel: 500, synGate: 70,
    fxDelayMix: 32, fxDelayFb: 50, fxRevMix: 18, fxRevSize: 60, synKeyTrack: 50, fxLevel: 5 },
  // Rubber bass: the modulator at the same pitch bites at the attack, a sine an octave below carries the weight.
  'BS Rubber Bass': { synE3Lin: 23,
    synOsc1: 2, synOsc1Oct: -1, synOsc2: 0, synOsc2Oct: -1, synOsc2On: 0, synOsc3On: 1, synOsc3Wave: 0, synOsc3Oct: -2, synOsc3Level: 55, synDetune: 0,
    synFm: 37, synE3DestA: 23, synE3AmtA: 37.38, synE3Att: 1.2, synE3Dec: 157, synE3Sus: 12, synE3Rel: 108,
    synCutoff: 1800, synReso: 35, synFAmt: 30, synFDec: 220, synFSus: 10, synAAtt: 2, synADec: 500, synASus: 60, synRel: 120, synGate: 70, synVelCut: 20, fxLevel: 6 },
  // Stack bass: one wide saw stack over a clean sine, gliding.
  'BS Stack Bass': {
    synOsc1: 0, synOsc1Oct: -2, synOsc2: 1, synOsc2Oct: -1, synOsc2Super: 22, synDetune: 0,
    synCutoff: 2000, synReso: 22, synFAmt: 22, synFDec: 700, synFSus: 25, synAAtt: 4, synADec: 900, synASus: 75, synRel: 200, synGlide: 60, synOsc1Lvl: 40, fxLevel: 7 },
  // Chain lead: saw with a little FM; the mod wheel drives FM 2 and turns the chain on.
  'BS Chain Lead': {
    synOsc1: 1, synOsc2: 0, synOsc3Wave: 0, synOsc2On: 0, synOsc3Oct: 1, synDetune: 0, synFm: 43, synC1Src: 1, synC1Dest: 27, synC1Amt: 30,
    synCutoff: 4500, synReso: 24, synFAmt: 14, synFDec: 900, synFSus: 40, synAAtt: 8, synADec: 1200, synASus: 80, synRel: 350, synGlide: 70,
    synL2On: 1, synL2Rate: 560, synL2DestA: 18, synL2AmtA: 1, synL2Fade: 900,
    fxDelayMix: 28, fxDelayFb: 40, fxRevMix: 16, fxRevSize: 55, synKeyTrack: 50, fxLevel: 5 },
  // Stack lead: all three stacked, the top one an octave up.
  'BS Stack Lead': {
    synOsc1: 1, synOsc2: 1, synOsc3Wave: 1, synOsc3On: 1, synOsc3Oct: 1, synOsc3Level: 30, synOsc1Super: 18, synOsc2Super: 30, synOsc3Super: 24, synDetune: 5,
    synCutoff: 3400, synReso: 16, synFAmt: 16, synFDec: 800, synFSus: 45, synAAtt: 10, synADec: 1000, synASus: 85, synRel: 450, synGlide: 45,
    fxDelayMix: 26, fxDelayFb: 42, fxRevMix: 20, fxRevSize: 60, synKeyTrack: 50, fxLevel: 4 },
  // Glass pad: a saw carrier, the FM swells in slowly after the note and keeps moving.
  'BS Glass Pad': { synFm: 6.675273018,
    synOsc1: 1, synOsc2: 0, synOsc2Oct: 1, synOsc2On: 0, synOsc3On: 1, synOsc3Wave: 0, synOsc3Oct: 1, synOsc3Level: 35, synOsc1Super: 14, synMono: 0,
    // synL2 runs once and adds what the envelope alone cannot: the slow, curved rise of the FM.
    synL2On: 1, synL2Trig: 2, synL2Rate: 10.000, synL2DestA: 23, synL2AmtA: 1.565, synL2Curve: '[[0,-1,0.5],[0.01,-1,0.5],[0.02,-1,0.5],[0.03,-1,0.5],[0.04,-1,0.5],[0.05,-1,0.5],[0.06,-1,0.5],[0.07,-1,0.5],[0.08,-1,0.5],[0.09,-0.8085,0.5],[0.1,-0.5591,0.5],[0.11,-0.3198,0.5],[0.12,-0.0958,0.5],[0.13,0.1094,0.5],[0.14,0.2937,0.5],[0.15,0.4562,0.5],[0.16,0.5963,0.5],[0.17,0.7152,0.5],[0.18,0.8123,0.5],[0.19,0.8878,0.5],[0.2,0.9438,0.5],[0.21,0.98,0.5],[0.22,0.998,0.5],[0.23,0.9979,0.5],[0.24,0.9816,0.5],[0.25,0.9489,0.5],[0.26,0.9011,0.5],[0.27,0.8392,0.5],[0.28,0.7634,0.5],[0.29,0.6747,0.5],[0.3,0.5735,0.5],[0.31,0.4605,0.5],[0.32,0.3365,0.5],[0.33,0.2019,0.5],[0.34,0.0571,0.5],[0.35,-0.0974,0.5],[0.36,-0.2611,0.5],[0.37,-0.4336,0.5],[0.38,-0.6145,0.5],[0.39,-0.8034,0.5],[0.4,-1,0.5],[0.41,-0.9173,0.5],[0.42,-0.8363,0.5],[0.43,-0.7569,0.5],[0.44,-0.6791,0.5],[0.45,-0.6032,0.5],[0.46,-0.5287,0.5],[0.47,-0.4561,0.5],[0.48,-0.3851,0.5],[0.49,-0.3158,0.5],[0.5,-0.2483,0.5],[0.51,-0.1824,0.5],[0.52,-0.1184,0.5],[0.53,-0.0561,0.5],[0.54,0.0045,0.5],[0.55,0.0632,0.5],[0.56,0.1203,0.5],[0.57,0.1755,0.5],[0.58,0.2289,0.5],[0.59,0.2806,0.5],[0.6,0.3303,0.5],[0.61,0.3784,0.5],[0.62,0.4246,0.5],[0.63,0.4689,0.5],[0.64,0.5116,0.5],[0.65,0.5522,0.5],[0.66,0.5913,0.5],[0.67,0.6283,0.5],[0.68,0.6635,0.5],[0.69,0.6971,0.5],[0.7,0.7284,0.5],[0.71,0.7585,0.5],[0.72,0.7863,0.5],[0.73,0.8126,0.5],[0.74,0.837,0.5],[0.75,0.8594,0.5],[0.76,0.8805,0.5],[0.77,0.8993,0.5],[0.78,0.9168,0.5],[0.79,0.9324,0.5],[0.8,0.9462,0.5],[0.81,0.9586,0.5],[0.82,0.9689,0.5],[0.83,0.9781,0.5],[0.84,0.9854,0.5],[0.85,0.9912,0.5],[0.86,0.9956,0.5],[0.87,0.9982,0.5],[0.88,1,0.5],[0.89,1,0.5],[0.9,0.9988,0.5],[0.91,0.9967,0.5],[0.92,0.9929,0.5],[0.93,0.9887,0.5],[0.94,0.9833,0.5],[0.95,0.9768,0.5],[0.96,0.9705,0.5],[0.97,0.9634,0.5],[0.98,0.9558,0.5],[0.99,0.949,0.5],[1,0.9438,0.5]]',
    synE3DestA: 23, synE3AmtA: 41.09, synE3Att: 4000, synE3Dec: 6000, synE3Sus: 50, synE3Rel: 3000, synLfoRate: 11, synL1DestA: 23, synL1AmtA: 3.55,
    synCutoff: 6000, synReso: 10, synFAmt: 0, synLfoDepth: 0, synAAtt: 1500, synASus: 100, synRel: 3500,
    fxDelayMix: 18, fxDelayFb: 40, fxRevMix: 38, fxRevSize: 85, synKeyTrack: 50, fxLevel: -2 },
  // Deep drone: saw FM ring at small amounts under a stacked third oscillator, two very slow movements.
  'BS Deep Ring Drone': {
    synOsc1: 1, synOsc1Oct: -1, synOsc2: 1, synOsc2Oct: 0, synOsc3Wave: 1, synOsc3On: 1, synOsc3Oct: -1, synOsc3Level: 50, synOsc3Super: 20, synDetune: 4,
    synFm: 24, synFm2: 18, synFm3: 10, synLfoRate: 4, synL1DestA: 16, synL1AmtA: 30, synL2On: 1, synL2Rate: 3, synL2DestA: 27, synL2AmtA: 5.5,
    synCutoff: 3000, synReso: 28, synFAmt: 0, synLfoDepth: 0, synAAtt: 2500, synASus: 100, synRel: 6000, synDrift: 20,
    fxDelayMix: 20, fxDelayFb: 55, fxRevMix: 40, fxRevSize: 95, fxLevel: -7 },
};

// Gate data with only the first sixteen steps repeats them in the second half; present steps are never overwritten.
// Data without synGateLen gets it from the steps it carries: upper half present -> 32, only the first sixteen -> 16.
function migrateGateSteps(vals) {
  if (!vals || vals.synGate1 === undefined) return vals;
  const out = Object.assign({}, vals);
  if (out.synGateLen === undefined) {
    let upperSeen = false;
    for (let n = 17; n <= 32 && !upperSeen; ++n) if (out['synGate' + n] !== undefined) upperSeen = true;
    out.synGateLen = upperSeen ? 32 : 16;
  }
  for (let n = 17; n <= 32; ++n) { const k = 'synGate' + n; if (out[k] === undefined) out[k] = out['synGate' + (n - 16)]; }
  return out;
}

// Sets the Engine controls to a preset (all other controls back to SYNTH_BASE), refreshes knobs/graphs, sends to the engine.
function applySynthPreset(name) {
  const p = SYNTH_PRESETS[name];
  if (!p) return false;
  applySynthValues(Object.assign({}, SYNTH_BASE, migrateGateSteps(p)));
  return true;
}

/** Writes a complete set of Engine values into the controls and sends the sound to the engine. */
function applySynthValues(vals) {
  vals = migrateGateSteps(vals);
  Object.keys(vals).forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    if (el.type === 'checkbox') el.checked = !!vals[id];
    else el.value = String(vals[id]);
    if (window.knobRefresh && window.knobRefresh[id]) { try { window.knobRefresh[id](); } catch (e) {} }
    if (typeof _updateSynthVal === 'function') _updateSynthVal(id);
    if (typeof _updateFxVal === 'function') _updateFxVal(id);
  });
  if (typeof syncFxPresets === 'function') syncFxPresets();
  if (typeof syncHiddenOptions === 'function') syncHiddenOptions();   // a sound may set a type that is not offered
  if (typeof syncGateLengthVisibility === 'function') syncGateLengthVisibility();   // the length hides the step buttons beyond it
  // A new sound starts from silence: the engine fades out, drops all notes and tails, then takes the new values.
  if (typeof pushSoundChange === 'function') pushSoundChange();
  if (typeof pushSynthParams === 'function') pushSynthParams();
  if (typeof pushFxParams === 'function') pushFxParams();
  if (typeof resendSequence === 'function') resendSequence();   // the preset may change the gate
  if (typeof window.engineViewRedraw === 'function') window.engineViewRedraw();
  if (typeof scheduleCacheState === 'function') scheduleCacheState();
}

// ── Randomize ──
// A random sound is bred from two sounds of the same category. Oscillators, filter and level always come from the same
// parent (together they decide how loud a sound is); envelope, modulation and effects may come from the other one.
const RANDOM_TONE = /^(syn(Osc|Detune|Pitch|PulseW|Pwm|Uni|WtSet|Noise|Ring|Sync|Cutoff|Reso|Drive|FiltMode|KeyTrack|F2)|fxLevel|fxDist)/;
const RANDOM_SECTIONS = [/^syn(AAtt|ADec|ASus|ACurve|Rel|FAmt|FAtt|FDec|FSus|FRel|VelCut(?!Anchor))/, /^syn(Lfo|L1|L2|Drift)/, /^fx(?!Level|Dist)/];

// The modulation modules (LFO 1-4, Env 3) are randomized only when they are ACTIVE in the parent sound, and only inside
// their knob limits: a value scatters around the parent value (log scale for the time/rate knobs, linear for amounts),
// total width RANDOM_SPREAD of the knob range (+-12.5 % with 0.25). An inactive module stays exactly as the parent has it
// ("off means off"); destinations, shapes and sync switches stay the parent's.
// Knob limits [min, max, step, log] as in index.html; step is the wheel notch where a knob has one (data-wheel).
const RANDOM_SPREAD = 0.25;
const RANDOM_BOUNDS = {
  synLfoRate: [1, 10000, 0.001, 1], synL2Rate: [1, 10000, 0.001, 1], synL3Rate: [1, 10000, 0.001, 1], synL4Rate: [1, 10000, 0.001, 1],
  synE3Att: [0.1, 16000, 0.1, 1], synE3Dec: [1, 61000, 1, 1], synE3Sus: [0, 100, 0.1, 0], synE3Rel: [0, 62000, 1, 1],
};
['synL1', 'synL2', 'synL3', 'synL4', 'synE3'].forEach((p) => {
  const low = p === 'synE3' ? -100 : 0;   // the Env 3 amounts carry a sign
  RANDOM_BOUNDS[p + 'AmtA'] = [low, 100, 0.01, 0]; RANDOM_BOUNDS[p + 'AmtB'] = [low, 100, 0.01, 0];
  if (p !== 'synE3') { RANDOM_BOUNDS[p + 'Fade'] = [0, 20000, 1, 0]; RANDOM_BOUNDS[p + 'Delay'] = [0, 20000, 1, 0]; }
});
const wheelDepth = (v) => (v.synC1Src > 0 && v.synC1Dest === 24) || (v.synC2Src > 0 && v.synC2Dest === 24);   // a controller brings in the LFO 1 depth
const slotUsed = (v, p) => (v[p + 'DestA'] !== 0 && v[p + 'AmtA'] !== 0) || (v[p + 'DestB'] !== 0 && v[p + 'AmtB'] !== 0);
const fixedUsed = (v, p) => ['Pitch', 'Amp', 'Pwm', 'Cut'].some((k) => v[p + k] > 0);
// Module table: active test and the keys that scatter. rate/sync/beats: the rate scatters only for a free-running LFO.
const RANDOM_MODULES = [
  { id: 'lfo1', pre: 'synL1', rate: 'synLfoRate', active: (v) => v.synL1On !== 0 && (slotUsed(v, 'synL1') || v.synLfoDepth > 0 || fixedUsed(v, 'synL1') || wheelDepth(v)) },
  { id: 'lfo2', pre: 'synL2', rate: 'synL2Rate', active: (v) => v.synL2On !== 0 && (slotUsed(v, 'synL2') || fixedUsed(v, 'synL2')) },
  { id: 'lfo3', pre: 'synL3', rate: 'synL3Rate', active: (v) => v.synL3On !== 0 },
  { id: 'lfo4', pre: 'synL4', rate: 'synL4Rate', active: (v) => v.synL4On !== 0 },
  { id: 'env3', pre: 'synE3', env: true, active: (v) => slotUsed(v, 'synE3') },
];

// LFO Rise and Delay reach 20 s by hand, but a random sound scatters them as over 5 s, so that an LFO does not start late.
const RANDOM_LFO_TIME_SPAN = 5000;
function randomKey(out, id, rnd) {
  const b = RANDOM_BOUNDS[id], v = out[id];
  if (!b || !(v > 0)) return;                         // 0 stays 0 (off / not used)
  const lo = b[3] ? Math.max(b[0], 1) : b[0], hi = /(Fade|Delay)$/.test(id) ? Math.max(v, RANDOM_LFO_TIME_SPAN) : b[1], f = (x) => (b[3] ? Math.log(x) : x);
  const pos = (f(Math.min(Math.max(v, lo), hi)) - f(lo)) / (f(hi) - f(lo));
  const p2 = Math.min(1, Math.max(0, pos + (rnd() - 0.5) * RANDOM_SPREAD));
  let nv = b[3] ? Math.exp(f(lo) + p2 * (f(hi) - f(lo))) : lo + p2 * (hi - lo);
  nv = Math.min(hi, Math.max(b[0], Math.round(nv / b[2]) * b[2]));
  if (nv === 0 && v !== 0 && /Amt[AB]$/.test(id)) nv = v < 0 ? -b[2] : b[2];   // a used slot stays used
  out[id] = +nv.toFixed(3);
}
function randomModules(out, rnd) {
  RANDOM_MODULES.forEach((m) => {
    if (!m.active(out)) return;
    const keys = m.env ? ['synE3Att', 'synE3Dec', 'synE3Sus', 'synE3Rel'] : [m.pre + 'Fade', m.pre + 'Delay'];
    if (!m.env && out[m.pre + 'Sync'] === 0 && !(out[m.pre + 'BeatsExt'] > 0)) keys.push(m.rate);   // tempo-synced: the division stays
    ['A', 'B'].forEach((s) => { if (out[m.pre + 'Dest' + s] !== 0) keys.push(m.pre + 'Amt' + s); });
    keys.forEach((id) => randomKey(out, id, rnd));
  });
}

// R2 "Explore": a catalog of purposes (each module has a purpose, purposes combine when their modules are free). The
// values come from the demo presets "BS Zap & Swell", "BS Random Steps" and "BS Triple Drift Pad". Left out on purpose because they would touch what Explore never
// changes (oscillator/filter choice, effects, Filter-2 morph, Moog switches): P3 tape echo, P4 wavetable, P6 velocity, P7 notch.
const PURPOSES = [
  { name: 'env3-zap-swell', needs: ['env3'], keys: { synE3Att: 30, synE3Dec: 2600, synE3Sus: 0, synE3Rel: 700, synE3DestA: 16, synE3AmtA: 30, synE3DestB: 18, synE3AmtB: 15 } },
  { name: 'sh-random-steps', needs: ['lfo1'], keys: { synL1On: 1, synLfoDepth: 0, synL1Pitch: 0, synL1Amp: 0, synL1Pwm: 0, synL1Shape: 4, synL1Sync: 6, synL1BeatsExt: 0, synL1Curve: '', synL1DestA: 12, synL1AmtA: 100, synL1DestB: 0, synL1AmtB: 0, synL1Quant: 1, synScaleRoot: 0, synScaleType: 4, synL1Smooth: 10 } },
  { name: 'cutoff-drift-lfo1', needs: ['lfo1'], keys: { synL1On: 1, synLfoRate: 7, synLfoDepth: 0, synL1Shape: 0, synL1Sync: 0, synL1BeatsExt: 0, synL1Curve: '', synL1DestA: 16, synL1AmtA: 30, synL1DestB: 0, synL1AmtB: 0 } },
  { name: 'amp-breath-lfo2', needs: ['lfo2'], keys: { synL2On: 1, synL2Rate: 11, synL2Shape: 0, synL2Sync: 0, synL2BeatsExt: 0, synL2Curve: '', synL2DestA: 17, synL2AmtA: 30, synL2DestB: 0, synL2AmtB: 0 } },
  { name: 'cutoff-drift-lfo3', needs: ['lfo3'], keys: { synL3On: 1, synL3Rate: 9, synL3Shape: 0, synL3Sync: 0, synL3BeatsExt: 0, synL3Curve: '', synL3DestA: 16, synL3AmtA: 30, synL3DestB: 0, synL3AmtB: 0 } },
  { name: 'amp-breath-lfo4', needs: ['lfo4'], keys: { synL4On: 1, synL4Rate: 13, synL4Shape: 0, synL4Sync: 0, synL4BeatsExt: 0, synL4Curve: '', synL4DestA: 17, synL4AmtA: 30, synL4DestB: 0, synL4AmtB: 0 } },
];
const RANDOM_EXPLORE_ADD = 0.35, RANDOM_EXPLORE_CHANGE = 0.25;
// Destinations Explore may switch to, with the largest amount (laws in the index.html tooltips: Cutoff 1.0 = +-4 oct,
// Amp 1.0 = silence at the peak, Vibrato 1.0 = +-1 oct, PW 1.0 = +-0.45, WtPos 1.0 = +-1.0; F2 Cut = 4 oct like Cutoff).
// Pitch targets are left out: they could shift the pitch by more than an octave.
const EXPLORE_DESTS = [[16, 0.5], [17, 0.5], [18, 0.2], [19, 0.5], [20, 0.5], [2, 0.5]];
const EXPLORE_SHAPES = [0, 1, 2, 3];

function exploreSound(out, rnd) {
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const used = new Set(RANDOM_MODULES.filter((m) => m.active(out)).map((m) => m.id));
  let added = null;
  if (rnd() < RANDOM_EXPLORE_ADD) {
    const free = PURPOSES.filter((p) => p.needs.every((n) => !used.has(n)));
    if (free.length) { const p = pick(free); Object.assign(out, p.keys); added = p.needs; }
  }
  if (rnd() < RANDOM_EXPLORE_CHANGE) {
    const cand = [];
    RANDOM_MODULES.filter((m) => m.active(out) && !(added && added.includes(m.id))).forEach((m) => {
      ['A', 'B'].forEach((s) => { if (EXPLORE_DESTS.some((d) => d[0] === out[m.pre + 'Dest' + s])) cand.push({ t: 'dest', m, s }); });
      if (!m.env && (m.id === 'lfo3' || m.id === 'lfo4') && out[m.pre + 'Curve'] === '') cand.push({ t: 'shape', m });
      if (!m.env && out[m.pre + 'Sync'] > 0 && !(out[m.pre + 'BeatsExt'] > 0)) cand.push({ t: 'sync', m });
    });
    if (cand.length) {
      const c = pick(cand), pre = c.m.pre;
      if (c.t === 'dest') {
        const cur = out[pre + 'Dest' + c.s], next = pick(EXPLORE_DESTS.filter((d) => d[0] !== cur && (d[0] !== 2 || out.synF2Mode !== 0)));
        out[pre + 'Dest' + c.s] = next[0];
        out[pre + 'Amt' + c.s] = Math.min(out[pre + 'Amt' + c.s], next[1] * 100);
      } else if (c.t === 'shape') {
        out[pre + 'Shape'] = pick(EXPLORE_SHAPES.filter((x) => x !== out[pre + 'Shape']));
      } else {
        out[pre + 'Sync'] = Math.min(7, Math.max(1, out[pre + 'Sync'] + pick([-2, -1, 1, 2])));
      }
    }
  }
}

/** Parents of a new sound: the sounds of the category; with fewer than 4 the sounds of its group (Simple / Moog / Complex). */
function randomPool(category) {
  const own = (n) => !(typeof USER_SOUNDS !== 'undefined' && USER_SOUNDS.has(n)) && !(typeof BANK_SOUNDS !== 'undefined' && BANK_SOUNDS.has(n));
  let names = Object.keys(SYNTH_PRESETS).filter((n) => SYNTH_PRESET_CAT[n] === category && own(n));
  if (names.length < 4 && typeof presetGroupOf === 'function' && names.length) {
    const g = presetGroupOf(names[0]);
    names = Object.keys(SYNTH_PRESETS).filter((n) => own(n) && presetGroupOf(n) === g);
  }
  return names;
}

/** A new sound bred from the two parents (full value sets); level 'variation' (default) or 'explore'; rnd() gives 0..1. */
function randomSoundFrom(tone, other, rnd, level) {
  const out = Object.assign({}, tone);
  RANDOM_SECTIONS.forEach((re) => {
    if (rnd() < 0.5) Object.keys(out).forEach((id) => { if (re.test(id) && !RANDOM_TONE.test(id)) out[id] = other[id]; });
  });
  const scale = (id, lo, hi) => { out[id] = Math.round(out[id] * (lo + rnd() * (hi - lo))); };
  scale('synCutoff', 0.8, 1.25);
  scale('synFDec', 0.7, 1.5);
  scale('synADec', 0.8, 1.3);
  scale('synRel', 0.8, 1.3);
  out.synReso = Math.max(0, Math.round(out.synReso - rnd() * 12));
  out.fxLevel = Math.max(-12, tone.fxLevel - 6);
  if (level === 'explore') exploreSound(out, rnd);
  randomModules(out, rnd);
  return out;
}

/** Values of a new sound of the category; rnd() gives 0..1. */
function randomSoundValues(category, rnd, level) {
  const names = randomPool(category);
  const pick = () => Object.assign({}, SYNTH_BASE, SYNTH_PRESETS[names[Math.floor(rnd() * names.length)]]);
  const tone = pick(), other = pick();
  return randomSoundFrom(tone, other, rnd, level);
}

const _randomHistory = [];
function randomSoundButtons() {
  const back = document.getElementById('soundBackBtn');
  if (back && back.style) back.style.visibility = _randomHistory.length ? '' : 'hidden';
  if (typeof userSoundMarkDirty === 'function') userSoundMarkDirty();
}
// The level chosen next to the Random button; Variation when the control is missing.
const RANDOM_LEVEL_KEY = 'bssgrooverRandomLevel';
function randomLevel() {
  const el = typeof document !== 'undefined' && document.getElementById ? document.getElementById('soundRandomLevel') : null;
  return el && el.value === 'explore' ? 'explore' : 'variation';
}
function randomSound() {
  const sel = document.getElementById('synthPresetSelect');
  const category = (sel && SYNTH_PRESET_CAT[sel.value]) || 'Sequence';
  _randomHistory.push(userSoundValues());
  if (_randomHistory.length > 30) _randomHistory.shift();
  applySynthValues(randomSoundValues(category, Math.random, randomLevel()));
  randomSoundButtons();
}
function randomSoundBack() {
  const before = _randomHistory.pop();
  if (before) applySynthValues(before);
  randomSoundButtons();
}
(function initRandomSound() {
  if (typeof document === 'undefined' || !document.getElementById) return;
  document.getElementById('soundRandomBtn')?.addEventListener?.('click', randomSound);
  document.getElementById('soundBackBtn')?.addEventListener?.('click', randomSoundBack);
  const lv = document.getElementById('soundRandomLevel');
  if (lv) {
    try { if (localStorage.getItem(RANDOM_LEVEL_KEY) === 'explore') lv.value = 'explore'; } catch (_) {}
    lv.addEventListener?.('change', () => { try { localStorage.setItem(RANDOM_LEVEL_KEY, lv.value); } catch (_) {} });
  }
  document.getElementById('synthPresetSelect')?.addEventListener?.('change', () => { _randomHistory.length = 0; randomSoundButtons(); });
})();

// Sound of a fresh instance and of File > New. Saved projects and host recalls bring their own values.
const SYNTH_DEFAULT_PRESET = 'Schulze Sequenz (70 to 07)';

// Selects it through the quick-pick list, so the list and the Sounds tab show it as the current sound.
function loadDefaultSound() {
  const sel = document.getElementById('synthPresetSelect');
  if (!sel || typeof sel.dispatchEvent !== 'function') return;
  sel.value = SYNTH_DEFAULT_PRESET;
  sel.dispatchEvent(new Event('change'));
}

// Before a restore the controls go back to SYNTH_BASE, so a state without some of them does not inherit them from the
// active sound.
function resetSynthControls() {
  const sel = document.getElementById('synthPresetSelect');
  if (sel) sel.value = '';
  Object.keys(SYNTH_BASE).forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    if (el.type === 'checkbox') el.checked = !!SYNTH_BASE[id];
    else el.value = String(SYNTH_BASE[id]);
    if (window.knobRefresh && window.knobRefresh[id]) { try { window.knobRefresh[id](); } catch (e) {} }
  });
}

(function initSynthPresets() {
  if (typeof document === 'undefined' || !document.getElementById) return;
  const sel = document.getElementById('synthPresetSelect');
  if (!sel) return;
  Object.keys(SYNTH_PRESETS).forEach((n) => {
    const o = document.createElement('option'); o.value = n; o.textContent = n; sel.appendChild(o);
  });
  sel.addEventListener('change', () => { if (sel.value) applySynthPreset(sel.value); });
})();
