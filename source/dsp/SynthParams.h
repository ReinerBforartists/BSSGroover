// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
#pragma once

// Parameters of the synth voice (see SynthParamsJson.h) and the shared constants. No DSP code here.

namespace bssgroover {

inline constexpr int kWtSets = 100;   // wavetable sets (Wavetable.h)
inline constexpr int kWtFirstFormulaSet = 12;   // sets from here on are defined in WtTables.h

// Free targets of the LFO slots (LFO 1..4). Full amount: resonance +/-0.8, main cutoff +/-5 octaves, filter 2 cutoff +/-4 octaves, drive +/-2 octaves,
// levels, filter 2 resonance and ring mix +/-1 of their range, oscillator pitch +/-12 semitones, ring carrier +/-4 octaves.
// Pitch targets: pitchModRange sets the octaves the three pitch targets span at amount 1.0 (default 1 = ±12 semitones,
// 5 = ±60 semitones). The amount knobs stay 0..1.
// Amp Decay / Flt Decay: stretch the time axis of the decay stage by a factor S - the amount is a level, NOT an
// oscillating deflection: the fall runs with constant speed S.
// Cutoff: the slot value adds cents to the main filter cutoff at control rate, at the same point as the fixed LFO
// depth; amount 1.0 = +/-5 octaves (two slots span the whole cutoff knob), zero is an exact no-op.
// Amp: unipolar tremolo factor like the fixed amp depth - it only ever attenuates; amount 1.0 = silence at the LFO
// peak, zero is an exact no-op.
// Vibrato: global pitch target - raw cents added in the exponent of the fixed LFO pitch depths, moving every
// oscillator together; amount 1.0 = +/-1 octave, never scaled by the pitch x5 switch, zero is an exact no-op.
// PW: shared pulse width target - added to the width deviation at the same point as the fixed LFO PWM depths, so it
// moves every pulse and wavetable oscillator; amount 1.0 = +/-0.45 width like the maximum of pwmDepth, clamped to
// 0.05..0.95, zero is an exact no-op.
// WtPos: shared wavetable position target - added to the morph position of every oscillator reading a wavetable,
// beside the PWM side effect that moves the position too; amount 1.0 = +/-1.0 of the position range (clamped to
// 0..1 in the read), oscillators with another wave ignore it, zero is an exact no-op.
enum LfoDest { kDestOff = 0, kDestReso, kDestF2Cut, kDestF2Reso, kDestDrive, kDestOsc1, kDestOsc2, kDestNoise, kDestOsc3, kDestPitch2, kDestRingMix, kDestRingHz, kDestPitch1, kDestPitch3, kDestAmpDecay, kDestFltDecay, kDestCutoff, kDestAmp, kDestVibrato, kDestPw, kDestWtPos, kDestPan, kDestPitchMod, kDestFm, kDestFm2 = 27, kDestFm3, kDestTexDensity, kDestTexRange, kDestTexSpeed, kDestShape, kDestShapePhase, kDestApFreq, kDestFilters, kDestCount };
// Targets only a controller can take. Their numbers are part of saved sounds, so the targets added later start behind them.
inline constexpr int kCtlLfo1Depth = 24, kCtlLfo1Rate = 25, kCtlParameter = 26;

// A drawn LFO cycle, sampled from the editor's points (see SynthParamsJson.h). on = false: the LFO uses its built-in shape.
inline constexpr int kLfoTabN = 1024;
struct LfoCurve
{
  bool  on = false;
  float tab[kLfoTabN + 1] = {};   // value -1..1 at phase i / kLfoTabN, the last entry is the end of the cycle
};

// The response curve of a modulation assignment uses the same table: x = the source across its range (0..1; LFO and
// pitch bend from -1 to 1), value = what the assignment passes on. on = false: straight.
inline double CurveAt(const LfoCurve& c, double x)
{
  const double f = (x < 0.0 ? 0.0 : (x > 1.0 ? 1.0 : x)) * kLfoTabN;
  const int i = f < kLfoTabN - 1 ? static_cast<int>(f) : kLfoTabN - 1;
  return c.tab[i] + (c.tab[i + 1] - c.tab[i]) * (f - i);
}
// The value of a controller source (1 wheel, 2 touch, 3 bend -1..1, 4 CC) through the curve of its assignment.
inline double CtlShaped(const LfoCurve& c, int src, double v) { return c.on ? CurveAt(c, src == 3 ? 0.5 * (v + 1.0) : v) : v; }
// Assignments that take a response curve: the two slots of LFO 1..4 and of Env 3, then the two controllers.
inline constexpr int kModCurves = 12;

// lfoTrig values: free running, restart on every note, run once and hold.
enum LfoTrig { kLfoFree = 0, kLfoRetrig = 1, kLfoEnvelope = 2 };

// Waveforms for the band-limited wavetable oscillators.
enum Wave { kSine = 0, kSaw = 1, kSquare = 2, kTriangle = 3, kPulse = 4, kWavetable = 5, kPulse35 = 6, kPulse15 = 7, kNoiseWhite = 8, kNoisePink = 9, kPulse25 = 10, kNoisePitched = 11, kTexture = 12 };   // kPulse = variable pulse width (PWM), built from two saws;
// kNoiseWhite / kNoisePink / kPulse25: a 25 % pulse and two noise waves (white and -3 dB/oct); every oscillator can select them
// kPulse35 / kPulse15 = two fixed pulses: always the same level span as the square, not renormalised

inline constexpr double kEnv3RunOnMs = 61000.0;   // an Env 3 release above this lets its line run on past the note end
inline constexpr double kPi = 3.14159265358979323846;   // portable pi (M_PI is not guaranteed under MSVC)
inline constexpr double kHeldNoteDurSec = 3600.0;       // keyboard notes: "held" = one hour of sustain until released

// Voice parameters. The defaults are a Berlin School sequencer sound: two detuned saws, resonant
// 4-pole lowpass with drive, plucked filter envelope, soft amp envelope and a slow cutoff LFO. Plain data, filled from
// the interface. Times in ms, frequencies in Hz.
struct SynthParams
{
  // --- Oscillators ---
  Wave   osc1Wave = kSaw;           // main voice (bright sequences: kSquare)
  Wave   osc2Wave = kSaw;
  bool   osc1On = true;             // an oscillator can be switched off - then it leaves the mix completely,
  bool   osc2On = true;             // but its phase keeps running so that osc sync still restarts osc 2 at every wrap
  double osc2DetuneCents = 7.0;     // beating between the two mains (analog width)
  int    osc1Octave = 0;            // -4..+4 octaves relative to the note; like osc 2 and osc 3
  int    osc1Semi = 0;              // pitch of osc 1 in whole semitones (-12..+12), a selector like its octave
  double osc1FineCents = 0.0;       // -50..+50 cents fine tuning of osc 1
  double osc1DetuneCents = 0.0;     // detuning of osc 1 in cents (-2400..+2400), like the one of osc 2
  int    osc2Octave = 0;            // -4..+4 octaves relative to the note, on top of the detune above
  int    osc2Semi = 0;              // pitch of osc 2 in whole semitones (-12..+12)
  double osc2FineCents = 0.0;       // -50..+50 cents fine tuning of osc 2
  int    pitchSemi = 0;             // global transpose in semitones (-12..+12); live — retunes running voices too (UI: Transpose)
  double osc1Level = 1.0;           // mix weights, 0..1
  double osc2Level = 1.0;
  // --- Oscillator 3: a full third oscillator like osc 1/2 (waveforms 0..5 incl. pulse and wavetable). Default off,
  // so sounds without the keys keep their mix; sounds with sub-oscillator values are mapped onto it
  bool   osc3On = false;
  Wave   osc3Wave = kSaw;
  int    osc3Octave = 0;            // -4..+4 octaves relative to the mains
  int    osc3Semi = 0;              // pitch of osc 3 in whole semitones (-12..+12); it moves the modulation source too
  double osc3FineCents = 0.0;       // -50..+50 cents fine tuning
  double osc3DetuneCents = 0.0;     // -2400..+2400 cents detuning, like the detune of osc 2; it moves osc 3
                                    // as well when it only runs as a modulation source
  double osc3Level = 0.0;           // mix level 0..1
  bool   osc3Uni = true;            // unison participation: true = detuned copies like osc 1/2; false = one single voice outside the voice loop
  bool   osc1Uni = true;            // unison participation of osc 1 and 2, like osc3Uni
  bool   osc2Uni = true;
  bool   osc3Sync = false;          // osc 3 hard-synced to osc 1, like oscSync for osc 2
  bool   osc1LowMode = false;       // osc 1 / 2 as modulation sources, like the three osc 3 keys below
  bool   osc2LowMode = false;
  double osc1ModFilter = 0.0;
  double osc2ModFilter = 0.0;
  bool   osc1ModTrack = true;
  bool   osc2ModTrack = true;
  bool   osc1Kbd = true;            // false = the oscillator runs at a fixed pitch (middle C + transpose + its own tuning)
  bool   osc2Kbd = true;
  bool   osc3Kbd = true;
  double osc1ModPitch = 0.0;        // pitch modulation by this oscillator 0..1 (curve: 1 = +/-6000 cents), moves the other two
  double osc2ModPitch = 0.0;
  double osc3ModPitch = 0.0;
  double wheelDepth = 0.5;          // 0..1: how far the Pitch Mod depth follows the mod wheel (0 = constant, 1 = the wheel scales it by PitchModCurve, wheel down = none). Default 0.5: half depth at wheel rest, the wheel sweeps to full.
  double osc3WtPos = 0.0;           // kWavetable: morph position across the 5 frames (like osc1WtPos/osc2WtPos)

  // --- Rectify per oscillator: asymmetric soft shaping in front of level and mix, 0..1, 0 = clean. ---
  // Waveform polarity per oscillator: there are sawtooths of both directions; inverted waves add and cancel differently
  // with the other oscillators.
  bool   osc1Invert = false;
  bool   osc2Invert = false;
  bool   osc3Invert = false;
  double osc1Rectify = 0.0;
  double osc2Rectify = 0.0;
  double osc3Rectify = 0.0;

  // --- Saturation per oscillator: a normalized tanh stage after the level multiplication, 0..1,
  // 0 = linear. Same curve family as BSSGrooverDrive (FxChain.h): y = tanh(k x)/tanh(k) with
  // k = 3 s, so y(1) = 1 by construction and the identity is reached continuously as s -> 0; Clamp01 at the
  // point of use like the levels. ---
  double osc1Sat = 0.0;
  double osc2Sat = 0.0;
  double osc3Sat = 0.0;

  // --- Sine shaper on the oscillator mix of every voice, before drive and filter: y = sin(a x + phase) - sin(phase).
  // shape 0 = off; a = 25 * shape^2 radians. shapePhase 0..1 = 0..360 degrees: 0 gives odd harmonics only, a quarter
  // turn even ones only. Because it works on the sum, several oscillators also produce combination tones. ---
  double shape = 0.0;
  double shapePhase = 0.0;

  // --- Allpass with feedback per voice, after the sine shaper and before drive and filter:
  // out = (1 - apMix) x + apMix y, y = A(x + apFb y[n-1]), A = four first order allpasses at apHz. apMix 0 = off,
  // 0.5 = half direct, half loop. apTrack 0..1: how far the corner follows the note (1 = one octave per octave, apHz
  // then applies at middle C). ---
  double apMix = 0.0;
  double apHz = 100.0;
  double apFb = 0.5;
  double apTrack = 0.0;
  // Double (wavetable only): a second wave of an oscillator running beside the first at its own pitch. oscNDbl 0..1 is
  // its level relative to that oscillator, oscNDblSemi its distance in semitones, oscNDblPos its morph position in the same set.
  double osc1Dbl = 0.0;
  double osc1DblSemi = 0.0;
  double osc1DblPos = 0.0;
  double osc2Dbl = 0.0;
  double osc2DblSemi = 0.0;
  double osc2DblPos = 0.0;
  double osc3Dbl = 0.0;
  double osc3DblSemi = 0.0;
  double osc3DblPos = 0.0;
  // low pass per oscillator, before the mix: 0..1 = 20 Hz..22 kHz (log), 1 = off
  double osc1Lp = 1.0;
  double osc2Lp = 1.0;
  double osc3Lp = 1.0;
  // shaper curve: 0 = sine, 1 = own curve (shapeDraw); shape and shapePhase act on both
  bool shapeMs = false;   // the curve bends mid and side of a stereo signal instead of left and right
  int shapeCurve = 0;
  // Panorama of the single oscillator, -1 left .. 1 right (balance law: the far side is turned down, the centre is
  // untouched). Acts before the shaper; unison copies keep their own spread on top (not with the ring modulator).
  double osc1Pan = 0.0;
  double osc2Pan = 0.0;
  double osc3Pan = 0.0;
  // start phase of each oscillator and of its Double at note on, part of a cycle; both 0 = as before
  double osc1Phase = 0.0;
  double osc1DblPhase = 0.0;
  double osc2Phase = 0.0;
  double osc2DblPhase = 0.0;
  double osc3Phase = 0.0;
  double osc3DblPhase = 0.0;

  // --- Osc 3 as a modulation source: low mode takes osc 3 out of the audio path (it keeps running as a modulation
  // source); filter mod injects its raw signal into the cutoff at audio rate, independent of its level. ---
  bool   osc3LowMode = false;
  double osc3ModFilter = 0.0;        // amount 0..1; full deflection = +/-2400 cents of cutoff (kOsc3ModMaxCents)
  bool   osc3ModTrack = true;        // keyboard tracking of the modulation source: on = follows the note,
                                     // off = fixed pitch at middle C plus the osc 3 octave/fine

  // --- Filter: 4-pole ladder lowpass (Moog-style) ---
  double cutoffHz = 950.0;          // base cutoff (bright sequences: raise, pads: lower)
  double resonance = 0.6;           // ladder resonance; self-oscillates above about 1.0
  double drive = 1.8;               // input drive into the ladder's tanh stages (warmth); 1.0 = clean
  double sat = 0.0;                 // 0..1: peak-preserving saturation, in front of the filter or behind it (satPost)
  // --- Live arpeggiator (Arpeggiator.h): acts on the played keys, not on the sequencer's notes ---
  bool arpOn = false;
  int arpMode = 0;                  // 0 up/down, 1 up, 2 down, 3 random
  int arpOct = 1;                   // 1..4 octaves
  int arpBeat = 14;                 // note value, 0..18 (Arpeggiator::BeatLength); 14 = 1/16
  double arpGate = 0.5;             // 0..1: sounding share of a step
  bool arpHold = false;             // lifted keys go on
  double filterSlope = 24.0;        // dB per octave of the original's 24 dB low pass (mode 12): 6..24
  bool satPost = false;             // saturation behind the filter: what the filter has removed comes back as overtones
  // Mixer clipper before drive and filter: gain, then a hard clip with separate positive and negative limits, in
  // oscillator level units. A limit of 0 means no clip on that side; gain 1 with both limits 0 = bypassed.
  bool   clipDist = false;          // dist switch: clipGain and the two limits below take effect
  double velAmpCurve = 1.0;         // 0..1: loudness follows velocity^curve (1 = linear, 0 = fixed loudness)
  bool wheelVib = true;              // an unassigned modulation wheel adds the built-in vibrato
  bool ctlWideRate = false;          // a controller on the LFO 1 rate reaches 127/12.03 octaves instead of 4
  double velAmpDb = 0.0;             // 0..30: loudness range of the velocity in dB, linear in dB; 0 = off
  double velToFEnv = 0.0;            // 0..1: how far the velocity scales the depth of the filter envelope
  double velCutAnchor = 0.79;       // 0..1: the velocity at which velToCutoffSemi leaves the cutoff unchanged
  double glideCurve = 0.0;          // 0..1: glide shape, 0 = exponential approach, 1 = linear in pitch over glideMs
  double envCurve = 0.0;            // 0..1: envelope shapes, 0 = classic, 1 = exponential shapes with the VCA law, in between a mix (Amp, Filter and Env 3)
  bool envExp = false;              // Amp, Filter and Env 3: straight attack, exponential decay and release (the set time reaches -60 dB); replaces envCurve
  double clipGain = 1.0;            // 0..5
  double clipHigh = 1.16;           // 0..2; used with clipDist
  double clipLow = 1.16;             // 0..2; used with clipDist
  double resTrimAmt = 1.0;          // scale of the ladder input trim with rising resonance;
                                    // 1 = full trim, 0 = no trim: more saturation and growl under high
                                    // resonance. Clamp01 at the point of use.

  // --- Filter envelope: moves the cutoff by fEnvAmtSemi at its peak and decays to the sustain fraction of it ---
  double fEnvAmtSemi = 12.0;        // semitones at the peak, -120..+120: above 0 the filter blooms open, below 0 it closes
  double fEnvAttackMs = 350.0;      // slow attack: the note "blooms" open
  double fEnvDecayMs = 2500.0;      // slow close after the bloom
  double fEnvSustain = 0.3;         // fraction of the boost held (0..1)

  // --- Amp envelope (over the note's fixed duration) ---
  double aAttackMs = 250.0;         // slow fade-in
  double aAttackCurve = 0.0;        // attack shape -1..1: 0 linear, >0 soft start, <0 fast start
  double drift = 0.0;               // analog drift 0..1: oscillators wander in pitch, every note scatters a little in cutoff
  double aDecayMs = 2000.0;         // slow fall to sustain
  double aSustain = 0.7;            // level held after decay (0..1)
  double aReleaseMs = 400.0;        // fall to zero across the note's end

  // --- LFO: slow movement on the cutoff frequency ("floating" pads) ---
  bool   lfoOn = true;
  double lfoRateHz = 0.7;
  double lfoCents = 300.0;          // +/- depth on the cutoff, in cents

  // --- Pulse width, noise, unison, sync, mono, glide, filter mode (defaults: off) ---
  // --- Table and pulse per oscillator: every oscillator picks its own wavetable table (0..5) and runs on its own pulse
  // width, PWM depth and rate (its own PWM clock). The PWM depths of the LFOs are shared and move all three oscillators. ---
  int    osc1WtSet = 0;             // wavetable selection of osc 1: 0 Monster, 1 Drift, 2 Vocal, 3 Bells, 4 Organ, 5 FM, 6 PWM, 7 Choir, 8 Strings, 9 Glass, 10 Haze, 11 Gelee, 12.. see WtTables.h
  int    osc2WtSet = 0;
  int    osc3WtSet = 0;
  double osc1PulseWidth = 0.5;      // centre width 0.05..0.95, clamped at the point of use
  double osc1PwmDepth = 0.0;        // PWM depth 0..0.45, clamped at the point of use
  double osc1PwmRateHz = 0.3;       // PWM rate in Hz, clamped at the point of use
  double osc2PulseWidth = 0.5;
  double osc2PwmDepth = 0.0;
  double osc2PwmRateHz = 0.3;
  double osc3PulseWidth = 0.5;
  double osc3PwmDepth = 0.0;
  double osc3PwmRateHz = 0.3;
  double noiseLevel = 0.0;          // noise before the filter, 0..1
  // Wave "Texture" (Texture.h), one set per oscillator; 0..1, seed 0..99.
  double osc1TexDensity = 0.5;
  double osc1TexRange = 0.3;
  double osc1TexGlide = 0.3;
  double osc1TexSpeed = 0.4;
  double osc1TexShape = 0;
  double osc1TexPulse = 0;
  int    osc1TexSeed = 0;
  double osc2TexDensity = 0.5;
  double osc2TexRange = 0.3;
  double osc2TexGlide = 0.3;
  double osc2TexSpeed = 0.4;
  double osc2TexShape = 0;
  double osc2TexPulse = 0;
  int    osc2TexSeed = 0;
  double osc3TexDensity = 0.5;
  double osc3TexRange = 0.3;
  double osc3TexGlide = 0.3;
  double osc3TexSpeed = 0.4;
  double osc3TexShape = 0;
  double osc3TexPulse = 0;
  int    osc3TexSeed = 0;
  int    noiseType = 0;             // 0 white, 1 pink, 2 brown, 3 crackle (sparse clicks, vinyl / fire)
  int    unisonVoices = 1;          // 1..7 detuned copies of both oscillators (stereo-spread)
  double unisonDetuneCents = 12.0;  // outermost voices +/- this many cents
  double unisonSpread = 0.8;        // stereo spread of the unison voices 0..1
  double fm = 0.0;                  // linear FM 0..1: osc 2 modulates the frequency of osc 1
  double fm2 = 0.0;                 // the same from osc 3 to osc 2
  double fm3 = 0.0;                 // the same from osc 1 to osc 3
  double fmTrack = 1.0;             // how the three FM amounts follow the note: 1 = same timbre on every key, 0 = same swing in Hz (half as strong per octave up)
  bool ringOsc = false;             // ring modulator: false = own sine carrier, true = osc 1 x osc 2
  // Two controller assignments: source 0 off, 1 mod wheel, 2 aftertouch, 3 pitch bend, 4 MIDI CC number ctlCc; target =
  // LfoDest, LFO 1 depth / rate, or any parameter (kCtlParameter, its index in ctlPar); amount -1..1.
  int    ctl1Src = 0;
  int    ctl1Cc = 11;
  int    ctl1Par = -1;
  int    ctl1Dest = 0;
  double ctl1Amt = 0.0;
  int    ctl2Src = 0;
  int    ctl2Cc = 11;
  int    ctl2Par = -1;
  int    ctl2Dest = 0;
  double ctl2Amt = 0.0;
  double osc1SuperCents = 0.0;      // 0..140: osc 1 as a stack of nine, spread up to +- this; 0 = one oscillator
  double osc2SuperCents = 0.0;      // the same stack for osc 2
  double osc3SuperCents = 0.0;      // the same stack for osc 3
  int    polyphony = 32;            // 1..32 voices a polyphonic sound may use
  double oscPhase = 0.0;            // 0 = oscillators run free; above 0 they restart from silence, osc 2 shifted by this part of a cycle
  int    unisonInterval = 0;        // semitones -24..24: all unison copies but the first are transposed by this
  bool   glideAuto = false;         // portamento only while the previous note is still held
  double unisonPhase = 0.0;         // above 0 the unison copies restart too, spread over this part of a cycle
  double pan = 0.0;                 // position of the voice in the stereo field -1..1, 0 = centre
  bool   oscSync = false;           // osc2 hard-synced to osc1
  // Gate steps: 32 steps on the tempo grid; every active step opens the amp envelope (soft retrigger from the level it
  // has), the filter envelope keeps running with the held note. gateRate: 0 = 1/8, 1 = 1/4T, 2 = 1/16, 3 = 1/32.
  bool   gateOn = false;
  int    gateRate = 2;
  int    gateLength = 32;       // pattern length in steps (1..32) - the pattern runs over the first gateLength steps and
                                // starts again there; the rate (step length) is untouched, so a short length against the
                                // tempo gives polymeter. Data without the key: upper steps present -> 32, else 16.
  bool   gateStep1 = true;
  bool   gateStep2 = true;
  bool   gateStep3 = true;
  bool   gateStep4 = true;
  bool   gateStep5 = true;
  bool   gateStep6 = true;
  bool   gateStep7 = true;
  bool   gateStep8 = true;
  bool   gateStep9 = true;
  bool   gateStep10 = true;
  bool   gateStep11 = true;
  bool   gateStep12 = true;
  bool   gateStep13 = true;
  bool   gateStep14 = true;
  bool   gateStep15 = true;
  bool   gateStep16 = true;
  bool   gateStep17 = true;
  bool   gateStep18 = true;
  bool   gateStep19 = true;
  bool   gateStep20 = true;
  bool   gateStep21 = true;
  bool   gateStep22 = true;
  bool   gateStep23 = true;
  bool   gateStep24 = true;
  bool   gateStep25 = true;
  bool   gateStep26 = true;
  bool   gateStep27 = true;
  bool   gateStep28 = true;
  bool   gateStep29 = true;
  bool   gateStep30 = true;
  bool   gateStep31 = true;
  bool   gateStep32 = true;
  unsigned GateMask() const
  {
    const bool st[32] = { gateStep1, gateStep2, gateStep3, gateStep4, gateStep5, gateStep6, gateStep7, gateStep8, gateStep9, gateStep10, gateStep11, gateStep12, gateStep13, gateStep14, gateStep15, gateStep16,
                          gateStep17, gateStep18, gateStep19, gateStep20, gateStep21, gateStep22, gateStep23, gateStep24, gateStep25, gateStep26, gateStep27, gateStep28, gateStep29, gateStep30, gateStep31, gateStep32 };
    unsigned m = 0; for (int i = 0; i < 32; ++i) if (st[i]) m |= 1u << i;
    return m;
  }
  bool   mono = true;            // one voice: every new note fades out the sounding one (handled by the voice allocation)
  bool   legato = false;            // mono, MIDI keyboard: a key played while another is down does not restart the envelopes
  double glideMs = 0.0;             // portamento time (0 = off)
  double slideMs = 70.0;            // glide time of notes marked "slide" in the sequence (legato slide)
  int    filterMode = 0;            // 0 LP24, 1 LP12, 2 BP, 3 HP, 4 Wide (stretched-pole ladder), 5 LP24 Moog, 6 LP12 Moog, 7 LP soft (unbuffered ladder), 8 off, 9..12 the original's LP12, HP12, BP12, LP24
  double keyTrack = 0.0;            // cutoff follows the note, 0..2 (1 = one octave per octave, centred on MIDI 60)
  double velToCutoffSemi = 0.0;     // cutoff shift in semitones per unit velocity (relative to vel 0.79)
  double aftertouchOct = 2.0;       // channel pressure opens the main filter by this many octaves at full deflection (0..4); 0 switches the effect off
  int    bendRangeSemi = 2;         // pitch bend moves by this many semitones at full wheel deflection (0..24); 0 switches the bend off

  // --- Modulation. LFO 1: lfoOn / lfoRateHz / lfoCents (cutoff depth) plus further shapes and targets. ---
  // shape: 0 sine, 1 triangle, 2 saw, 3 square, 4 sample & hold. syncDiv: 0 = free (rate in Hz), else one cycle per
  // 1 = 4 bars, 2 = 2 bars, 3 = 1 bar, 4 = 1/2, 5 = 1/4, 6 = 1/8, 7 = 1/16 note of the tempo.
  int    lfo1Shape = 0;
  int    lfo1SyncDiv = 0;
  // General LFO division - beats per cycle as a number instead of the fixed table.
  // > 0 wins over lfo1SyncDiv, 0 = off (the sync division decides).
  double lfo1BeatsExt = 0.0;        // beats per LFO 1 cycle; the JSON parser clamps to 0..kLfoBeatsExtMax
  double lfo1FadeInMs = 0.0;        // fade-in after each note start
  double lfo1PitchCents = 0.0;      // vibrato depth
  double lfo1AmpDepth = 0.0;        // tremolo / gate depth 0..1
  double lfo1PwmDepth = 0.0;        // pulse-width modulation, 0..0.45
  bool   lfo2On = false;
  double lfo2RateHz = 0.2;
  int    lfo2Shape = 0;
  int    lfo2SyncDiv = 0;
  double lfo2BeatsExt = 0.0;        // beats per LFO 2 cycle, like lfo1BeatsExt
  double lfo2FadeInMs = 0.0;
  double lfo2CutoffCents = 0.0;
  double lfo2PitchCents = 0.0;
  double lfo2AmpDepth = 0.0;
  double lfo2PwmDepth = 0.0;
  // LFO editor settings of the LFOs. lfoNFadeInMs is the rise time; it starts after the delay.
  int    lfo1Trig = 0;               // LfoTrig
  double lfo1DelayMs = 0.0;          // silent time after each note start
  double lfo1Smooth = 0.0;           // 0..1, one-pole with a time constant of 0.5 s * value^2
  double lfo1Phase = 0.0;            // 0..1 start position inside the cycle
  int    lfo2Trig = 0;               // LfoTrig
  double lfo2DelayMs = 0.0;          // silent time after each note start
  double lfo2Smooth = 0.0;           // 0..1, one-pole with a time constant of 0.5 s * value^2
  double lfo2Phase = 0.0;            // 0..1 start position inside the cycle
  int    lfo1DestA = 0;               // LfoDest
  double lfo1AmtA = 0.0;              // 0..1
  int    lfo1DestB = 0;               // LfoDest
  double lfo1AmtB = 0.0;              // 0..1
  int    lfo2DestA = 0;               // LfoDest
  double lfo2AmtA = 0.0;              // 0..1
  int    lfo2DestB = 0;               // LfoDest
  double lfo2AmtB = 0.0;              // 0..1
  // --- Quantized S&H: the switch per LFO (1 and 2) and the global scale grid. On, the held value of an S&H-shaped LFO
  // snaps to a degree of the scale on the pitch targets only (Pitch 1/2/3 and Vibrato); off is the former sound exactly.
  bool   lfo1Quantize = false;
  bool   lfo2Quantize = false;
  int    scaleRoot = 0;               // 0..11, pitch class of the tonic (C = 0)
  int    scaleType = 0;               // 0 chromatic, 1 major, 2 natural minor, 3 major pentatonic, 4 minor pentatonic
  // --- LFO 3: a third independent slot source next to LFO 1/2 - rate, shape, trigger and the two slots below, no fixed
  // depths. Default off = silent; on it runs like LFO 2 (transport-anchored phase, same retrigger). ---
  bool   lfo3On = false;
  double lfo3RateHz = 0.2;
  int    lfo3Shape = 0;
  int    lfo3SyncDiv = 0;
  double lfo3BeatsExt = 0.0;        // beats per LFO 3 cycle, like lfo1BeatsExt
  double lfo3FadeInMs = 0.0;
  int    lfo3Trig = 0;               // LfoTrig
  double lfo3DelayMs = 0.0;          // silent time after each note start
  double lfo3Smooth = 0.0;           // 0..1, one-pole with a time constant of 0.5 s * value^2
  double lfo3Phase = 0.0;            // 0..1 start position inside the cycle
  int    lfo3DestA = 0;               // LfoDest
  double lfo3AmtA = 0.0;              // 0..1
  int    lfo3DestB = 0;               // LfoDest
  double lfo3AmtB = 0.0;              // 0..1
  // --- LFO 4: a fourth independent slot source next to LFO 1/2/3 - rate, shape, trigger and the two slots below, no
  // fixed depths. Its own state, nothing is shared with LFO 3. Default off = silent; on it runs like LFO 2. ---
  bool   lfo4On = false;
  double lfo4RateHz = 0.2;
  int    lfo4Shape = 0;
  int    lfo4SyncDiv = 0;
  double lfo4BeatsExt = 0.0;        // beats per LFO 4 cycle, like lfo1BeatsExt
  double lfo4FadeInMs = 0.0;
  int    lfo4Trig = 0;               // LfoTrig
  double lfo4DelayMs = 0.0;          // silent time after each note start
  double lfo4Smooth = 0.0;           // 0..1, one-pole with a time constant of 0.5 s * value^2
  double lfo4Phase = 0.0;            // 0..1 start position inside the cycle
  int    lfo4DestA = 0;               // LfoDest
  double lfo4AmtA = 0.0;              // 0..1
  int    lfo4DestB = 0;               // LfoDest
  double lfo4AmtB = 0.0;              // 0..1
  // --- Env 3: a free ADSR that is not tied to the filter - it runs per note like the filter envelope and reaches its
  // targets through the two slots below. Unipolar 0..1; there is no switch of its own, a slot amount above 0 is what
  // turns it on (both amounts 0 = the former sound, exactly). ---
  // --- Level envelope per oscillator (Delay, ADSR). Off = the oscillator follows the amp envelope alone. It multiplies the
  // oscillator's level; release 0 = hold. Takes effect from the next note.
  bool   osc1EnvOn = false;
  double osc1EnvDelayMs = 0.0;
  double osc1EnvAttackMs = 100.0;
  double osc1EnvDecayMs = 1000.0;
  double osc1EnvSustain = 1.0;
  double osc1EnvReleaseMs = 0.0;
  // shape of the attack of the oscillator envelopes: level = time ^ value; 1 = straight, below 1 fast start
  double osc1EnvCurve = 1.0;
  double osc2EnvCurve = 1.0;
  double osc3EnvCurve = 1.0;
  bool   osc2EnvOn = false;
  double osc2EnvDelayMs = 0.0;
  double osc2EnvAttackMs = 100.0;
  double osc2EnvDecayMs = 1000.0;
  double osc2EnvSustain = 1.0;
  double osc2EnvReleaseMs = 0.0;
  bool   osc3EnvOn = false;
  double osc3EnvDelayMs = 0.0;
  double osc3EnvAttackMs = 100.0;
  double osc3EnvDecayMs = 1000.0;
  double osc3EnvSustain = 1.0;
  double osc3EnvReleaseMs = 0.0;

  bool   env3Invert = false;          // inverted: the envelope runs from 1 down to 0 instead of 0 up to 1
  double env3AttackMs = 100.0;
  double env3DecayMs = 1000.0;
  double env3Sustain = 0.5;           // fraction of the peak held after the decay (0..1)
  double env3Linear = 0.0;            // 0..1: share of a straight line in decay and release; 0 = the curved shape
  double env3ReleaseMs = 300.0;       // > 0: fall to zero over this time after the note (0 = it holds); above kEnv3RunOnMs: no notice of the note end
  int    env3DestA = 0;               // LfoDest
  double env3AmtA = 0.0;              // 0..1
  int    env3DestB = 0;               // LfoDest
  double env3AmtB = 0.0;              // 0..1
  // Range of the three pitch targets (kDestPitch1/2/3): amount 1.0 = pitchModRange octaves (1 = ±1 octave).
  double pitchModRange = 1.0;       // range of the three pitch targets in octaves at amount 1.0 (0..8)
  LfoCurve lfo1Curve, lfo2Curve, lfo3Curve, lfo4Curve;      // drawn shape; ignored for sample & hold
  LfoCurve modCurve[kModCurves];   // response curve per assignment
  LfoCurve shapeDraw;   // shaper curve 2: transfer curve, table position 0..1 = input -1..1; off = straight line
  // --- Ring modulator: the oscillator mix times a sine carrier, before the filters. ringMix 0 = off. ---
  double ringMix = 0.0;             // 0..1 dry -> ring
  double ringHz = 220.0;            // carrier 1..5000 Hz (with ringFollow: the frequency at middle C)
  double ringFineCents = 0.0;       // -100..100
  bool   ringFollow = true;         // carrier moves with the note
  // --- Wavetable oscillator (kWavetable): a set of 5 morphing frames. The oscillator's morph position is set here and moved by the
  // PWM sources (PWM depth / rate, LFO PWM), which act as morph modulation for wavetable oscillators. The table itself
  // is picked per oscillator above (osc1WtSet / osc2WtSet / osc3WtSet). ---
  double osc1WtPos = 0.0;           // 0..1 position across the 5 frames
  double osc2WtPos = 0.0;
  // --- Second filter (state-variable, 12 dB) behind or beside the ladder ---
  int    filter2Mode = 0;           // 0 off, 1 lowpass, 2 bandpass, 3 highpass, 4 notch
  double filter2Hz = 1200.0;        // 30..20000
  double filter2Reso = 0.3;         // 0..1
  double filter2Follow = 0.0;       // 0..1: how much of the main cutoff's envelope / LFO movement it follows
  bool   filter2Parallel = false;   // false = in series after the ladder, true = in parallel (average)
  bool   filter2MorphOn = false;    // morph switch: off = filter2Mode as before, filter2Morph ignored
  double filter2Morph = 0.5;        // 0..1: 0 lowpass, 0.5 notch (equal LP/HP weights), 1 highpass
  double fEnvReleaseMs = 0.0;       // > 0: the filter envelope falls to zero over this time after the note (0 = it holds)
};

// Cycle length in beats for the LFO tempo-sync divisions (see SynthParams::lfo1SyncDiv).
inline double LfoSyncBeats(int div)
{
  switch (div) { case 1: return 16.0; case 2: return 8.0; case 3: return 4.0; case 4: return 2.0; case 5: return 1.0; case 6: return 0.5; case 7: return 0.25; default: return 0.0; }
}

// Upper bound of the extended division: the UI options reach 128 beats, the bound leaves room;
// SynthParamsFromJson clamps to it.
constexpr double kLfoBeatsExtMax = 512.0;

// Effective cycle length in beats of one LFO: the extended division wins when it is on (> 0), else the table.
inline double LfoBeatsOf(int syncDiv, double extBeats) { return extBeats > 0.0 ? extBeats : LfoSyncBeats(syncDiv); }

inline const SynthParams& DefaultSynthParams() { static const SynthParams p; return p; }

} // namespace bssgroover
