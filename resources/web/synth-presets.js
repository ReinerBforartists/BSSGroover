// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
// Sound presets of the Engine tab in a Berlin School and ambient palette. A preset holds values of Engine controls;
// everything it leaves out comes from SYNTH_BASE.

// Defaults of all Engine controls; they have to match index.html.
const SYNTH_BASE = {
  synGateOn: 0, synGateRate: 2, synGateLen: 32, synGate1: 1, synGate2: 1, synGate3: 1, synGate4: 1, synGate5: 1, synGate6: 1, synGate7: 1, synGate8: 1, synGate9: 1, synGate10: 1, synGate11: 1, synGate12: 1, synGate13: 1, synGate14: 1, synGate15: 1, synGate16: 1, synGate17: 1, synGate18: 1, synGate19: 1, synGate20: 1, synGate21: 1, synGate22: 1, synGate23: 1, synGate24: 1, synGate25: 1, synGate26: 1, synGate27: 1, synGate28: 1, synGate29: 1, synGate30: 1, synGate31: 1, synGate32: 1,
  synRingMix: 0, synRingHz: 220, synRingFine: 0, synRingFollow: 1,
  synL1DestA: 0, synL1AmtA: 0, synL1DestB: 0, synL1AmtB: 0, synL2DestA: 0, synL2AmtA: 0, synL2DestB: 0, synL2AmtB: 0,
  synL1Trig: 0, synL1Delay: 0, synL1Smooth: 0, synL1Phase: 0, synL1Curve: '', synL2Trig: 0, synL2Delay: 0, synL2Smooth: 0, synL2Phase: 0, synL2Curve: '',
  synOsc1: 1, synOsc2: 1, synCutoff: 950, synReso: 60, synDrive: 180, synResTrim: 100, synOsc1Inv: 0, synOsc2Inv: 0, synOsc3Inv: 0, synClipDist: 0, synEnvCurve: 0, synGlideCurve: 0, synVelAmpCurve: 100, synVelCutAnchor: 79, synClipGain: 100, synClipHigh: 116, synClipLow: 116, synFAmt: 12, synFAtt: 350,
  // Osc 3: off by default. The uni flag (switch in the row since D3.2) decides whether osc 3 joins the unison voices;
  // it persists through project files and user sounds like every other value.
  synOsc3On: 0, synOsc3Wave: 1, synOsc3Oct: 0, synOsc3Level: 0, synOsc3Fine: 0, synOsc3Wt: 0, synOsc3Uni: 1,
  // Osc 3 as modulation source (D4): off / 0 = feature silent. Key track defaults on - the measured MMVA source
  // follows the note exactly (D4.1); off = fixed pitch at middle C plus the osc 3 octave/fine.
  synOsc3LowMode: 0, synOsc3ModFilter: 0, synOsc3ModTrack: 1,
  synOsc1LowMode: 0, synOsc1ModFilter: 0, synOsc1ModTrack: 1, synOsc2LowMode: 0, synOsc2ModFilter: 0, synOsc2ModTrack: 1,
  // Wheel Depth (step 6 v5c, decision of the user 2026-12-20 after consultation): default 50 % - half depth while the
  // wheel rests so Pitch Mod sounds immediately, the wheel sweeps from half to full; 0 % stays available for the classic
  // constant depth and 100 % for the full original scaling. No bank sound changes: every preset without the key has all
  // three Pitch Mod at 0 (measured), where the wheel depth does nothing.
  synOsc1Kbd: 1, synOsc2Kbd: 1, synOsc3Kbd: 1, synOsc1ModPitch: 0, synOsc2ModPitch: 0, synOsc3ModPitch: 0, synWheelDepth: 50,
  // Osc 1/2 octave and fine tuning (D1): 0 = as before; they persist through project files and user sounds like every other value.
  synOsc1Fine: 0, synOsc1Oct: 0, synOsc2Fine: 0, synOsc2Oct: 0,
  // Osc 1/2 on-off switches (D3.3): on by default, so a sound saved before they existed keeps sounding; off takes the
  // oscillator out of the mix while its phase runs on (osc sync).
  synOsc1On: 1, synOsc2On: 1,
  // Osc 3 detune (D3.3): cents like the detune of osc 2; 0 = as before.
  synOsc3Detune: 0,
  // Tuning step 1 (ARCHITEKTUR_OSZILLATOREN): pitch in whole semitones per oscillator and the detune of osc 1;
  // 0 = as before. They persist through project files and user sounds like every other value.
  synOsc1Pitch: 0, synOsc2Pitch: 0, synOsc3Pitch: 0, synOsc1Detune: 0,
  // Table selection and pulse width/PWM/rate per oscillator; the defaults are Monster for every oscillator. They persist
  // like every other value.
  synOsc1WtSet: 0, synOsc2WtSet: 0, synOsc3WtSet: 0,
  synOsc1Width: 50, synOsc1PwmDepth: 0, synOsc1PwmRate: 30,
  synOsc2Width: 50, synOsc2PwmDepth: 0, synOsc2PwmRate: 30,
  synOsc3Width: 50, synOsc3PwmDepth: 0, synOsc3PwmRate: 30,
  // Rectify per oscillator (D2): 0 = clean = today's behaviour; all three have a knob in their oscillator row.
  synOsc1Rect: 0, synOsc2Rect: 0, synOsc3Rectify: 0,
  // Saturation per oscillator (D5): 0 = linear = today's behaviour; all three have a knob in their oscillator row.
  synOsc1Sat: 0, synOsc2Sat: 0, synOsc3Sat: 0, synOsc1Lp: 100, synOsc2Lp: 100, synOsc3Lp: 100, synShapeCurve: 0, synShapeDraw: '', synOsc1Pan: 0, synOsc2Pan: 0, synOsc3Pan: 0, synOsc1Phase: 0, synOsc1DblPhase: 0, synOsc2Phase: 0, synOsc2DblPhase: 0, synOsc3Phase: 0, synOsc3DblPhase: 0, synO1EnvCurve: 1, synO2EnvCurve: 1, synO3EnvCurve: 1,
  synShape: 0, synShapePhase: 0, synApMix: 0, synApHz: 100, synApFb: 50, synApTrack: 0, synOsc1Dbl: 0, synOsc1DblSemi: 0, synOsc1DblPos: 0, synOsc2Dbl: 0, synOsc2DblSemi: 0, synOsc2DblPos: 0, synOsc3Dbl: 0, synOsc3DblSemi: 0, synOsc3DblPos: 0,
  synFDec: 2500, synFSus: 30, synAAtt: 250, synACurve: 0, synDrift: 0, synADec: 2000, synASus: 70, synRel: 400, synLfoRate: 70, synLfoDepth: 300,
  synDetune: 7, synPitch: 0, synOsc1Lvl: 100, synOsc2Lvl: 100, synUniVoices: 1, synUniDetune: 12, synUniSpread: 80, synPan: 0, synPhase: 0, synUniPhase: 0, synUniInt: 0, synPoly: 32, synOsc1Super: 0, synOsc2Super: 0, synOsc3Super: 0, synC1Src: 0, synC1Cc: 11, synC1Par: '', synC1Dest: 0, synC1Amt: 0, synC2Src: 0, synC2Cc: 11, synC2Par: '', synC2Dest: 0, synC2Amt: 0, synGlideAuto: 0, synFm: 0, synFm2: 0, synFm3: 0, synRingOsc: 0,
  synNoise: 0, synFiltMode: 0, synKeyTrack: 0, synVelCut: 0, synAftertouch: 2, synBendRange: 2, synGlide: 0, synSlide: 70, synSync: 0, synOsc3Sync: 0, synOsc1Uni: 1, synOsc2Uni: 1, synL1Shape: 0, synL1Sync: 0, synL1Fade: 0,
  synL1Pitch: 0, synL1Amp: 0, synL1Pwm: 0, synL2On: 0, synL2Rate: 20, synL2Shape: 0, synL2Sync: 0, synL2Fade: 0, synL2Cut: 0,
  synL2Pitch: 0, synL2Amp: 0, synL2Pwm: 0, synFRel: 0, synL1On: 1, synNoiseType: 0, synOsc1TexDensity: 50, synOsc1TexRange: 30, synOsc1TexGlide: 30, synOsc1TexSpeed: 40, synOsc1TexShape: 0, synOsc1TexPulse: 0, synOsc1TexSeed: 0, synOsc2TexDensity: 50, synOsc2TexRange: 30, synOsc2TexGlide: 30, synOsc2TexSpeed: 40, synOsc2TexShape: 0, synOsc2TexPulse: 0, synOsc2TexSeed: 0, synOsc3TexDensity: 50, synOsc3TexRange: 30, synOsc3TexGlide: 30, synOsc3TexSpeed: 40, synOsc3TexShape: 0, synOsc3TexPulse: 0, synOsc3TexSeed: 0, synOsc1Wt: 0, synOsc2Wt: 0, synF2Mode: 0, synF2Hz: 1200, synF2Reso: 30, synF2Follow: 0, synF2Par: 0, synF2MorphOn: 0, synF2Morph: 50, synMono: 1, synLegato: 0, synGate: 90,
  // B2 (ARBEITSAUFTRAG Teil B): extended LFO division - beats per cycle as a number; raw value = beats x 3,
  // 0 = Off (the Sync list decides). Old sounds carry no key: they keep this default and sound as before.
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
  synE3Att: 100, synE3Dec: 1000, synE3Sus: 50, synE3Rel: 300, synE3Inv: 0,
  synE3DestA: 0, synE3AmtA: 0, synE3DestB: 0, synE3AmtB: 0,
  // C2 (ARBEITSAUFTRAG Teil C): range of the pitch targets - off = amount 1.0 is +-1 octave (old behaviour),
  // on = a fixed factor 5, amount 1.0 is +-5 octaves (the original's depth at knob 10). Old sounds carry no key.
  synPitchRange: 1,
  // Z2.4 quantized S&H: the switch per LFO (off = former sound) and the global scale grid - root pitch class (C = 0)
  // and scale type (0 chromatic, 1 major, 2 minor, 3 pentatonic). Old sounds carry no key: they keep these defaults.
  synL1Quant: 0, synL2Quant: 0, synScaleRoot: 0, synScaleType: 0,
  fxDist: 0, fxDelayTime: 350, fxDelayFb: 45, fxDelayMix: 25, fxRevSize: 60, fxRevDamp: 50, fxRevMix: 20, fxChorusMix: 0,
  fxChorusRate: 60, fxChorusDepth: 30, fxDelaySync: 0, fxDelayPP: 0, fxDelayDamp: 30, fxRevPre: 0, fxRevWidth: 100,
  // Tape echo wow & flutter: depth in ms of the delay-time deviation, rate in Hz; depth 0 = off, old sounds keep this default.
  fxDelayWowDepth: 0, fxDelayWowRate: 50, fxDelayFlutterDepth: 0, fxDelayFlutterRate: 700,
  // Tape echo saturation: soft tanh on every pass through the echo loop; 0 = off, old sounds keep this default.
  fxDelaySat: 0,
  fxDistType: 0, fxDistBoost: 0, fxDistPeak: 0, fxDistLowCut: 20, fxPhStages: 6, fxPhCenter: 600, fxPhSpread: 100, fxPhTri: 0, fxPhMix: 0, fxPhRate: 30, fxPhDepth: 60, fxPhFb: 40, fxFlMix: 0, fxFlRate: 20, fxFlDepth: 20, fxFlFb: 50,
  fxDistOn: 1, fxChorusOn: 1, fxChorusFb: 0, fxDelayFeed: 0, fxDelayDouble: 0, fxDelayTone: 20000, fxPhOn: 1, fxFlOn: 1, fxDelayOn: 1, fxRevOn: 1, fxDelaySpread: 0, fxDelayCross: 0, fxOrder: 0, fxCompRel: 150, fxCompMix: 100, fxRevMod: 0, fxRevModRate: 50, fxRevLowCut: 20, fxRevFreeze: 0, fxChorusSync: 0, fxPhSync: 0, fxFlSync: 0, fxDelayStereo: 0, fxDelayLowCut: 20, fxWidthOn: 1, fxWidth: 100, fxDelayTap2: 50, fxDelayTap2Lvl: 0, fxDelayTap2Pan: 0, fxDelayTap3: 75, fxDelayTap3Lvl: 0, fxDelayTap3Pan: 0, fxChorusTime: 140, fxChorusVoices: 3, fxDistTone: 20000, fxDistLevel: 0, fxDistMix: 100, fxDistBits: 0, fxDistHold: 0, fxRingOn: 1, fxRing: 0, fxRingHz: 440, fxCompOn: 1, fxComp: 0, fxCompAtt: 100, fxCompLevel: 0, fxCompMulti: 0, fxCompLow: 0, fxCompMid: 0, fxCompHigh: 0, fxCompUp: 0, fxEqOn: 1, fxEqLevel: 0, fxEqFreq: 1000, fxEqQ: 10, fxEqTone: 0, fxLimOn: 1, fxLimCeiling: -0.3, fxLimAttack: 0.5, fxLimRelease: 50, fxLevel: 0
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
  // Demo preset P1 (Berliner-Schule series "BS"): Env 3 as a pitch zap and a slow filter journey - one ADSR curve drives
  // two slots. The fast attack is the short pitch accent on Vibrato (amount 0.15 = +180 cents at full envelope, law of
  // Z1.1d), the multi-second decay is the slow cutoff movement (amount 0.30 = +1.2 octaves at full envelope, law of
  // Z1.1b); sustain 0 so both settle back to the base. Filter envelope and LFO 1 are off, so Env 3 is the only movement.
  // Calibration values used (EICHWERTE_BERLINER_SCHULE.md): Teil A EMS VCS3 envelope times - attack 2 ms - 1 s and
  // decay 3 ms - 15 s (30 ms / 2600 ms inside), Minimoog contour width 0-4 octaves (bloom of 1.2 inside); Teil B
  // profile - note attack 25-125 ms (amp attack 60 ms) and slow brightness travel 0.13-2.54 octaves (bloom+settle
  // stays inside). It demonstrates the mechanism; it does not claim to "sound like Berlin School".
  'BS Zap & Swell': {
    synCutoff: 750, synFAmt: 0, synAAtt: 60, synRel: 1200, synL1On: 0,
    synE3Att: 30, synE3Dec: 2600, synE3Sus: 0, synE3Rel: 700,
    synE3DestA: 16, synE3AmtA: 30,   // Cutoff: amount 0.30 = +4 octaves x 0.30 at full envelope
    synE3DestB: 18, synE3AmtB: 15,   // Vibrato: amount 0.15 = +1 octave of raw cents x 0.15 at full envelope
    fxLevel: 6, fxLevel: 5 },                     // loudness matched like the other presets (level_presets.js procedure, target -10 LUFS short-term)
  // Demo preset P2 (Berlin School series "BS"): quantized S&H random sequence - LFO 1 as sample & hold, tempo-synced to
  // eighth notes, a new value drawn every cycle; with Quantize the held value snaps to the scale grid on Pitch 1 (Z2.4a):
  // root C, minor pentatonic, amount 1.0 = +-1 octave of raw range, so the sequence wanders over two octaves of C minor
  // pentatonic, anchored to whichever note plays. Smooth 10 gives each step a ~5 ms glide instead of a click. The filter
  // pluck and the fast amp attack articulate the steps; LFO depth 0 keeps LFO 1 on the pitch slot alone.
  // Calibration values used (EICHWERTE_BERLINER_SCHULE.md): Teil B - step width 90.9-680 ms (draw interval 250 ms at
  // 120 BPM inside), note attack 25-125 ms (amp attack 25 ms at its lower edge) and the brightness ranges as plausibility
  // for the profile check; Teil A carries no scale-quantization values ("not found"), so the grid is the Z2.4a definition
  // measured in the harness. It demonstrates the mechanism; it does not claim to "sound like Berlin School".
  'BS Random Steps': {
    synCutoff: 1400, synFAmt: 10, synFAtt: 6, synAAtt: 25,
    synLfoDepth: 0,                     // LFO 1 drives the Pitch-1 slot only - no random cutoff drift on top
    synL1Shape: 4,                      // sample & hold
    synL1Sync: 6,                       // 1/8 note: one draw per eighth, tempo-synced
    synL1DestA: 12, synL1AmtA: 100,     // Pitch 1, amount 1.0 = +-1 octave raw range -> grid offsets within +-12 semitones
    synL1Quant: 1,                      // quantize on (Z2.4a)
    synScaleRoot: 0, synScaleType: 4,   // C, minor pentatonic {0,3,5,7,10, fxLevel: 6}
    synL1Smooth: 10,                    // ~5 ms glide between the steps
    fxLevel: 8 },                       // loudness matched like the other presets (level_presets.js procedure, target -10 LUFS short-term)
  // Demo preset P3 (Berlin School series "BS"): a held tone into a long tape echo - the movement comes from the echo loop,
  // not from the synth. Oscillators stay calm: LFO 1 off, filter envelope amount 0, slow amp attack and a long release,
  // so a note swells in and rings out. The echo runs tempo-synced (dotted quarter) with high feedback, so every repeat
  // passes the loop again and collects the two wobbles and the saturation stage: wow (slow, larger) and flutter (fast,
  // smaller) modulate the read time per pass (Z3.1a), and the tanh stage colours each pass like a band (Z3.1b). Damping
  // darkens the repeats so the loop settles instead of stacking brightness.
  // Calibration values used (EICHWERTE_BERLINER_SCHULE.md Teil A.1): Echoplex wow & flutter below 0.3 % (EP-3) and below
  // 0.15 % (EP-4) of tape speed, audible from about 0.2-0.3 %, DIN 45500 allowed at most 0.2 %. At the wow rate of 0.5 Hz
  // that is roughly 0.95 ms for 0.3 % and 0.3-0.6 ms for the audible range, so the wow depth of 0.45 ms sits inside the
  // audible band and below the EP-3 figure; flutter keeps the smaller depth Z3.1a asks for. Both rate knobs stay at their
  // defaults (0.50 Hz and 7.00 Hz): the wow rate is inside the documented wow band (0.1-10 Hz, tape wow about 0.3-1 Hz),
  // while the flutter rate of 7 Hz sits in the Z3.1a band (2-15 Hz) and therefore *below* the definition band of Teil A.1
  // (flutter 10-100 Hz) - noted, not changed, since the knob range ends at 15 Hz. The saturation curve of the loop is
  // listed as "not found" in Teil A: there is no calibration value for the amount, it is a design choice inside the knob
  // range. It demonstrates the mechanism; it does not claim to "sound like Berlin School".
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
  // Demo preset P4 (Berlin School series "BS"): slow wavetable journey - LFO 1 as a free-running sine sweeps the morph
  // position through the table (slot A = WtPos, law of Z1.1f: amount 1.0 = +-1.0 of the position range), so the timbre
  // travels frame by frame like a PPG scan; slot B = Cutoff rides along on the same sine at a quarter of that depth
  // (amount 0.25 = +-1 octave, law of Z1.1b), so brightness and table move together in one journey. The morph knob sits
  // centred (50 %) and the sweep is +-0.5, so it spans frames 0..1 exactly and never reaches the clamp at the ends -
  // the original wraps on overflow instead, our read clamps to 0..1 (Z1.1f). The fixed LFO cutoff depth is 0, so the
  // two slots are the only movement; osc 2 is off, a single wavetable voice keeps the scan clean.
  // Calibration values used (EICHWERTE_BERLINER_SCHULE.md): Teil A.7 - the PPG Wave LFO adds/subtracts up to +-32 on
  // the wave number of a table that holds 64 waves, i.e. half the table; in our scale (amount 1.0 = full range) that is
  // amount 0.5, which is what slot A uses. Teil B - slow brightness travels show periods of 9.93-14.90 s and depths of
  // 0.24-2.54 octaves peak-to-peak; the rate of 0.10 Hz (one cycle ~10 s) sits in that period band and the +-1 octave
  // cutoff slot (2 octaves peak-to-peak) inside the depth band. It demonstrates the mechanism; it does not claim to
  // "sound like Berlin School".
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
  // Demo preset P5 (Berlin School series "BS"): a polyphonic pad with three independent slow movements - LFO 1 sweeps
  // the filter cutoff (slot A = Cutoff, amount 0.30 = ±1.2 octaves at full depth, law of Z1.1b), LFO 2 breathes the level
  // as a unipolar tremolo (slot A = Amp, amount 0.30: gain from 1.0 down to 0.7 at the LFO peak, law of Z1.1c) and LFO 3
  // moves the pulse width of both pulse oscillators (slot A = PW, amount 0.20 = ±0.09 width around the 40 % centre, law
  // of Z1.1e). All three run free (no sync) at rates that are not integer multiples of each other - 0.07 / 0.11 /
  // 0.13 Hz - so the pad never settles into one repeating pattern. Unison: 3 voices with the base detune of ±12 cents;
  // poly mode lets notes overlap and ring like the Pad presets of the bank. The fixed LFO cutoff depth is 0 and the
  // filter envelope amount is 0, so the three slots are the only movement.
  // Calibration values used (EICHWERTE_BERLINER_SCHULE.md): Teil A.5 - Minimoog LFO rate range 0.05-200 Hz, all three
  // rates inside it; Teil B.2/B.4 - slow brightness travels show periods of 9.93-14.90 s ("order of magnitude for slow
  // journeys") and modulation depths of 0.09-4.08 octaves peak-to-peak: the cycles here are 14.3 / 9.1 / 7.7 s long and
  // the cutoff sweep is 2.4 octaves peak-to-peak, both inside those bands. Teil A carries no value for tremolo depth or
  // PWM width (like the saturation amount in P3: "not found"), so those two amounts are design choices inside the knob
  // range. It demonstrates the mechanism; it does not claim to "sound like Berlin School".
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
    synL1DestA: 16, synL1AmtA: 30,        // Cutoff: amount 0.30 = ±1.2 octaves (law of Z1.1b)
    synL2On: 1, synL2Rate: 11,            // 0.11 Hz free: one tremolo cycle per ~9.1 s
    synL2DestA: 17, synL2AmtA: 30,        // Amp: unipolar, amount 0.30 = gain 1.0..0.7 (law of Z1.1c)
    synL3On: 1, synL3Rate: 13,            // 0.13 Hz free: one width cycle per ~7.7 s
    synL3DestA: 19, synL3AmtA: 20,        // PW: amount 0.20 = ±0.09 width (law of Z1.1e)
    fxLevel: 9, fxLevel: 8 },                         // loudness matched like the other presets (level_presets.js procedure, target -10 LUFS short-term)
  // Demo preset P6 (Berlin School series "BS"): a sequencer bass whose filter opens per note by velocity. With the Moog
  // velocity switch on, the loudness stays fixed (BssVoice.h:352, Z0.1a) and Vel > Cut moves only the cutoff: the
  // multiplier is 2^(semi * (vel - 1) / 12), so velocity 1.0 plays the written cutoff and a soft note is darker -
  // 24 semitones span two octaves (velocity 0.5 = -12 st, 0.25 = -18 st; law measured in Z0.1a). A short filter pluck on
  // top gives every note the same snap. Saw plus a saw an octave below, ladder LP24 with moderate resonance (mono is set per category by the bank, Modulation is poly).
  // Calibration values used (EICHWERTE_BERLINER_SCHULE.md): Teil B - note attack 25-125 ms (amp attack 3 ms is a bass
  // pluck, below the profile of the pad-like excerpts; plausibility only), step width 90.9-680 ms with the pluck decay of
  // 160 ms inside; slow brightness travel is not the point here, the per-note opening is. It demonstrates the mechanism;
  // it does not claim to "sound like Berlin School".
  'BS Velocity Sequence Bass': {
    synOsc1: 1, synOsc2: 1, synOsc2Pitch: -12, synOsc2Lvl: 80,   // saw + saw one octave below
    synCutoff: 1500, synReso: 40, synKeyTrack: 40,                 // cutoff at velocity 1.0; key tracking like the sequencer voice
    synVelAmpCurve: 0, synVelCutAnchor: 100, synVelCut: 24,                                  // fixed loudness, velocity opens the filter over 2 octaves
    synFAmt: 14, synFAtt: 2, synFDec: 160, synFSus: 10,            // short filter pluck per note
    synAAtt: 3, synADec: 220, synASus: 70, synRel: 90,
    fxLevel: 10, fxLevel: 9 },                                                  // loudness matched like the other presets (level_presets.js procedure, target -10 LUFS short-term)
  // Demo preset P7 (Berlin School series "BS"): a notch that wanders through the spectrum - Filter 2 with the morph switch
  // on and the morph knob on the middle (50 % = notch anchor, Z4.1: lowpass + highpass in parallel), its cutoff moved by
  // LFO 1 through the F2 Cut slot (slot A, amount 0.40 = +-1.6 octaves around 1200 Hz = ~400..3640 Hz at full depth, law
  // 2^(4*amount) of BssVoice.h). The source is broadband - two detuned saws plus noise - so the notch has something to cut
  // out; the ladder stays wide open and does no work. LFO 1 runs free at 0.12 Hz (one pass per ~8.3 s); the fixed LFO
  // cutoff depth and the filter envelope amount are 0, so the notch is the only movement.
  // Calibration values used (EICHWERTE_BERLINER_SCHULE.md): Teil B.2/B.4 - slow brightness travels with periods of
  // 9.93-14.90 s and modulation depths of 0.09-4.08 octaves peak-to-peak (the sweep here is 3.2 octaves peak-to-peak,
  // the period 8.3 s is a little faster than the lower edge: plausibility only); note attack 25-125 ms (amp attack
  // 400 ms is a slow pad swell). The morph interpolation between the anchors is defined, not taken from the original
  // (Z4.1). It demonstrates the mechanism; it does not claim to "sound like Berlin School".
  'BS Wandering Notch': {
    synOsc1: 1, synOsc2: 1, synDetune: 7, synNoise: 12,             // broadband source: two detuned saws plus noise
    synCutoff: 9000, synReso: 15, synFAmt: 0,                       // ladder wide open, no filter envelope
    synF2Mode: 1, synF2MorphOn: 1, synF2Morph: 50,                  // Filter 2 on, morph on the notch anchor
    synF2Hz: 1200, synF2Reso: 35,                                   // notch centre 1200 Hz, moderate resonance
    synLfoDepth: 0, synLfoRate: 12,                                 // 0.12 Hz free; fixed LFO cutoff depth off
    synL1DestA: 2, synL1AmtA: 40,                                   // F2 Cut: amount 0.40 = +-1.6 octaves
    synAAtt: 400, synASus: 100, synRel: 1500,                       // pad swell and ring-out
    fxLevel: 9, fxLevel: 8 },                                                   // loudness matched like the other presets (level_presets.js procedure, target -10 LUFS short-term)
  // Demo preset P8 (Berlin School series "BS"): a step sequence on three targets - three drawn 8-step curves with hard
  // steps run in time: LFO 1 walks Pitch 1 over a minor-pentatonic grid, LFO 3 steps the cutoff and LFO 4 steps the
  // resonance. Principle from Surge XT's "Acid Seq 1" (S1 table, tools/out/surge_rezepte.txt): three step-sequencer
  // LFOs with 8-step loops on pitch, cutoff and resonance - only what modulates what and the loop length, no values
  // (Surge is GPL-3). "Tempo-synced to eighths" means steps on the eighth-note grid: every LFO cycle is one bar (Sync
  // 3), so each of the 8 steps lasts an eighth note - 250 ms at 120 BPM, inside the Teil B step-width band 90.9-680 ms
  // (min/median/max over the 26 excerpts); the bank's "Accent Pattern" and "Gate Pattern Eight" use the same scheme.
  // The pitch curve places its steps exactly on C minor-pentatonic degrees {0,3,5,7,10} semitones above the played note
  // (v = st/12 at amount 1.0 = +-1 octave, law of the Pitch-1 target): the Z2.4a quantize switch only snaps S&H
  // (shape 4), so a drawn curve carries its grid in the values. Cutoff amount 0.40 = +-1.6 octaves around 950 Hz
  // (law of Z1.1b, kSlotCutoffCents = 4800); the widest step reaches +-1.2 octaves. Resonance: resLive = base +
  // 0.8 * amount * v (BssVoice.h), so base 0.5 with amount 0.50 keeps it inside 0.26..0.82 - below the ~1.0 where the
  // ladder self-oscillates, as the task asks. Smooth stays 0: the curve's own landing ramps (0.004 of a cycle, ~8 ms)
  // are the steep edges; hard steps need no smoother (the bank's step presets add 8 for a glide). Filter envelope off
  // and fixed LFO depth 0 so the three curves are the only movement; free trig lets the sequence run across notes while
  // the divisions lock their phase to the transport. It demonstrates the mechanism; it does not claim to "sound like
  // Berlin School".
  'BS Step Sequence': {
    synLfoDepth: 0,                          // fixed LFO cutoff depth off - LFO 1 drives the Pitch-1 slot alone
    synFAmt: 0,                              // no filter envelope: the three step curves are the only movement
    synReso: 50,                             // resonance base 0.5; amount 0.50 keeps resLive inside 0.26..0.82 (< 1.0)
    synAAtt: 40, synADec: 240, synRel: 150,  // step articulation: fast attack inside the Teil B band, decay over one eighth
    synL1Sync: 3,                            // 1 bar cycle: 8 steps = eighth notes, phase locked to the transport
    synL1Curve: '[[0,0,0.5],[0.121,0,0.5],[0.125,0.25,0.5],[0.246,0.25,0.5],[0.25,0.5833333333,0.5],[0.371,0.5833333333,0.5],[0.375,0.8333333333,0.5],[0.496,0.8333333333,0.5],[0.5,1,0.5],[0.621,1,0.5],[0.625,0.8333333333,0.5],[0.746,0.8333333333,0.5],[0.75,0.5833333333,0.5],[0.871,0.5833333333,0.5],[0.875,0.25,0.5],[0.996,0.25,0.5]]',
    synL1DestA: 12, synL1AmtA: 100,          // Pitch 1: amount 1.0 = +-1 octave; highest step +12 st on the grid
    synL3On: 1, synL3Sync: 3,                // LFO 3: second curve source, same bar cycle
    synL3Curve: '[[0,0.75,0.5],[0.121,0.75,0.5],[0.125,-0.75,0.5],[0.246,-0.75,0.5],[0.25,0.25,0.5],[0.371,0.25,0.5],[0.375,-0.25,0.5],[0.496,-0.25,0.5],[0.5,0.75,0.5],[0.621,0.75,0.5],[0.625,-0.75,0.5],[0.746,-0.75,0.5],[0.75,0.5,0.5],[0.871,0.5,0.5],[0.875,-0.5,0.5],[0.996,-0.5,0.5]]',
    synL3DestA: 16, synL3AmtA: 40,           // Cutoff: amount 0.40 = +-1.6 octaves (law of Z1.1b)
    synL4On: 1, synL4Sync: 3,                // LFO 4: third curve source, same bar cycle
    synL4Curve: '[[0,-0.6,0.5],[0.121,-0.6,0.5],[0.125,-0.2,0.5],[0.246,-0.2,0.5],[0.25,0.8,0.5],[0.371,0.8,0.5],[0.375,-0.4,0.5],[0.496,-0.4,0.5],[0.5,-0.6,0.5],[0.621,-0.6,0.5],[0.625,0.2,0.5],[0.746,0.2,0.5],[0.75,0.8,0.5],[0.871,0.8,0.5],[0.875,-0.2,0.5],[0.996,-0.2,0.5]]',
    synL4DestA: 1, synL4AmtA: 50,            // Resonance: resLive = 0.5 + 0.8*0.5*v -> 0.26..0.82, no self-oscillation
    fxLevel: 10, fxLevel: 9 },                           // loudness matched like the other presets (level_presets.js procedure, target -10 LUFS short-term)
  // Demo preset (Berlin School series "BS"): a polymeter - three step-sequencer curves of different length run against
  // each other on one eighth-note grid, so their patterns keep shifting. Principle from Surge XT's "Sin sequencer 1"
  // (only what modulates what and the loop lengths, no values; Surge is GPL-3). The extended division carries the cycle
  // lengths (raw value = beats x 3): LFO 1 cycles every 4 beats over 8 steps, LFO 3 every 6 beats over 12 steps and LFO 4
  // every 8 beats over 16 steps - one step is an eighth note in all three (250 ms at 120 BPM, inside the measured note-step
  // band 90.9-680 ms), and the lengths stand as 2:3:4, so the whole figure only repeats after 24 beats. LFO 1 walks Pitch 1
  // (amount 1.0 = +-1 octave) with its steps exactly on C minor-pentatonic degrees {0,3,5,7,10} as construction values of
  // the curve (v = degree/12; the quantize switch snaps sample & hold only, so a drawn curve carries its grid in the
  // values). LFO 3 steps the cutoff (amount 0.40 = +-1.6 octaves around 950 Hz, 4800 cents per unit of amount; the widest
  // step reaches +-1.44) and ends on its first value so the cycle turns without a jump. LFO 4 accents the amp: unipolar
  // tremolo (gain 1.0 at -1, 0.5 at +1), amount 0.50 and steps inside -1..+0.6 keep the gain inside 1.0..0.6 - strong on
  // the downbeats, medium on beat 3 and a pickup on the last eighth; Smooth 8 rounds those amplitude steps (a hard step on
  // Amp clicks). Fixed LFO depth and filter envelope are 0 so the three curves are the only movement; free trig lets the
  // loops run across notes while the divisions lock their phase to the transport. It demonstrates the mechanism; it does
  // not claim to "sound like Berlin School".
  'BS Polymeter': {
    synLfoDepth: 0,                          // fixed LFO cutoff depth off - the three step curves are the only movement
    synFAmt: 0,                              // no filter envelope
    synAAtt: 45, synADec: 600, synASus: 90,  // fast attack inside the measured note-attack band, long enough that the accents shape a held note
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
  'BS Chain Bells': {
    synOsc1: 0, synOsc2: 0, synOsc3Wave: 0, synOsc2On: 0, synOsc3On: 0, synOsc2Oct: 1, synOsc3Oct: 1, synOsc3Pitch: 7, synDetune: 0,
    synFm: 25, synFm2: 23, synE3DestA: 23, synE3AmtA: 37, synE3DestB: 27, synE3AmtB: 34, synE3Att: 1, synE3Dec: 1100, synE3Sus: 0, synE3Rel: 900,
    synCutoff: 9000, synReso: 5, synFAmt: 0, synLfoDepth: 0, synAAtt: 2, synADec: 2200, synASus: 0, synRel: 1800,
    fxDelayMix: 28, fxDelayFb: 45, fxRevMix: 22, fxRevSize: 70, synKeyTrack: 50, fxLevel: -2 },
  // Metal drone: the full FM ring at small amounts, osc 2 a fifth up (not a whole ratio with osc 1, hence the metal).
  // Two slow free LFOs move FM 2 and FM 3 and a third the cutoff, none of them in step.
  'BS Metal Drone': {
    synOsc1: 1, synOsc2: 1, synOsc3Wave: 3, synOsc2Pitch: 7, synOsc3On: 1, synOsc3Oct: -1, synOsc3Level: 45, synOsc2Lvl: 45, synDetune: 3,
    synFm: 30, synFm2: 20, synFm3: 12, synL1DestA: 27, synL1AmtA: 6, synLfoRate: 7, synL2On: 1, synL2Rate: 11, synL2DestA: 28, synL2AmtA: 5,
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
    synOsc1: 0, synOsc2: 0, synOsc2Oct: 1, synOsc2On: 0, synDetune: 0, synFm: 53, synE3DestA: 23, synE3AmtA: 34, synE3Att: 1, synE3Dec: 140, synE3Sus: 0, synE3Rel: 120,
    synCutoff: 5000, synReso: 18, synFAmt: 18, synFDec: 260, synFSus: 0, synAAtt: 2, synADec: 420, synASus: 0, synRel: 220, synVelCut: 18, synGate: 60,
    fxDelayMix: 30, fxDelayFb: 45, synKeyTrack: 50, fxLevel: 5 },
  // Glass: triangle carrier, modulator two octaves up; a slow LFO changes how glassy each pass is.
  'BS Glass Sequence': {
    synOsc1: 3, synOsc2: 0, synOsc2Oct: 2, synOsc2On: 0, synDetune: 0, synFm: 55, synLfoRate: 8, synL1DestA: 23, synL1AmtA: 3, synE3DestA: 23, synE3AmtA: 24, synE3Att: 1, synE3Dec: 300, synE3Sus: 0, synE3Rel: 200,
    synCutoff: 7000, synReso: 12, synFAmt: 0, synLfoDepth: 0, synAAtt: 3, synADec: 700, synASus: 25, synRel: 500, synGate: 70,
    fxDelayMix: 32, fxDelayFb: 50, fxRevMix: 18, fxRevSize: 60, synKeyTrack: 50, fxLevel: 5 },
  // Rubber bass: the modulator at the same pitch bites at the attack, a sine an octave below carries the weight.
  'BS Rubber Bass': {
    synOsc1: 2, synOsc1Oct: -1, synOsc2: 0, synOsc2Oct: -1, synOsc2On: 0, synOsc3On: 1, synOsc3Wave: 0, synOsc3Oct: -2, synOsc3Level: 55, synDetune: 0,
    synFm: 37, synE3DestA: 23, synE3AmtA: 32, synE3Att: 1, synE3Dec: 180, synE3Sus: 12, synE3Rel: 100,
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
  'BS Glass Pad': {
    synOsc1: 1, synOsc2: 0, synOsc2Oct: 1, synOsc2On: 0, synOsc3On: 1, synOsc3Wave: 0, synOsc3Oct: 1, synOsc3Level: 35, synOsc1Super: 14, synMono: 0,
    synE3DestA: 23, synE3AmtA: 47, synE3Att: 4000, synE3Dec: 6000, synE3Sus: 50, synE3Rel: 3000, synLfoRate: 11, synL1DestA: 23, synL1AmtA: 5,
    synCutoff: 6000, synReso: 10, synFAmt: 0, synLfoDepth: 0, synAAtt: 1500, synASus: 100, synRel: 3500,
    fxDelayMix: 18, fxDelayFb: 40, fxRevMix: 38, fxRevSize: 85, synKeyTrack: 50, fxLevel: -2 },
  // Deep drone: saw FM ring at small amounts under a stacked third oscillator, two very slow movements.
  'BS Deep Ring Drone': {
    synOsc1: 1, synOsc1Oct: -1, synOsc2: 1, synOsc2Oct: 0, synOsc3Wave: 1, synOsc3On: 1, synOsc3Oct: -1, synOsc3Level: 50, synOsc3Super: 20, synDetune: 4,
    synFm: 24, synFm2: 18, synFm3: 10, synLfoRate: 4, synL1DestA: 16, synL1AmtA: 30, synL2On: 1, synL2Rate: 3, synL2DestA: 27, synL2AmtA: 5,
    synCutoff: 3000, synReso: 28, synFAmt: 0, synLfoDepth: 0, synAAtt: 2500, synASus: 100, synRel: 6000, synDrift: 20,
    fxDelayMix: 20, fxDelayFb: 55, fxRevMix: 40, fxRevSize: 95, fxLevel: -7 },
};

// Gate steps 17..32 were appended on 2026-12-21 (the pattern is 32 steps long now, user request). A saved state that only
// knows the first sixteen keeps its old pattern by repeating it in the second half: the gate then opens exactly where it
// opened before, so those sounds stay bit-identical. Missing steps are filled, present ones are never overwritten.
// G1 (2026-12-21): the pattern length synGateLen joins them - data without it gets its length from the steps it carries:
// upper half present -> 32, only the first sixteen -> 16 (the old pattern). A present value is never overwritten.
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
  if (typeof syncGateLengthVisibility === 'function') syncGateLengthVisibility();   // G1: the length hides the step buttons beyond it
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

// R1 (decision of the user 2026-12-18): the modulation modules (LFO 1-4, Env 3) are randomized only when they are ACTIVE in
// the parent sound, and only inside their knob limits: a value scatters around the parent value (log scale for the
// time/rate knobs, linear for amounts), total width RANDOM_SPREAD of the knob range (+-12.5 % with 0.25). An inactive
// module stays exactly as the parent has it ("off means off"); destinations, shapes, sync switches stay the parent's.
// Knob limits [min, max, step, log] as in index.html (synth_presets_test compares them).
const RANDOM_SPREAD = 0.25;
const RANDOM_BOUNDS = {
  synLfoRate: [1, 10000, 0.001, 1], synL2Rate: [1, 10000, 0.001, 1], synL3Rate: [1, 10000, 0.001, 1], synL4Rate: [1, 10000, 0.001, 1],
  synE3Att: [1, 16000, 0.1, 1], synE3Dec: [1, 45000, 1, 1], synE3Sus: [0, 100, 0.1, 0], synE3Rel: [0, 45000, 1, 1],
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
// values come from the demo presets P1, P2 and P5. Left out on purpose because they would touch what Explore never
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
  const own = (n) => !(typeof USER_SOUNDS !== 'undefined' && USER_SOUNDS.has(n));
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
// The level chosen next to the Random button (R3); Variation when the control is missing.
const RANDOM_LEVEL_KEY = 'bssRandomLevel';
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
