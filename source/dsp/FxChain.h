// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
#pragma once

// Effect parameters (FxParams) and the soft-clip drive. Header-only, double precision.

#include <cmath>

namespace bssgroover {

struct FxParams
{
  double distAmount = 0.0;      // 0..1 — soft-clip drive; 0 = bypass
  double delayTimeMs = 350.0;   // echo time in ms (StereoFx clamps it)
  double delayFeedback = 0.45;  // 0..1
  double delayMix = 0.25;       // wet amount, 0..1
  double revSize = 0.6;         // 0..1 — comb lengths / decay time
  double revDamp = 0.5;         // 0..1 — high-frequency damping inside the combs
  double revMix = 0.2;          // wet amount, 0..1 (default: sustained tones stay ~unity; push for cathedral)
  // --- Chorus, echo and hall extensions (defaults: off / neutral) ---
  double chorusMix = 0.0;       // ensemble chorus wet amount, 0..1
  double chorusRateHz = 0.6;    // 0.01..8
  double chorusDepthMs = 3.0;   // 0..30
  double delayFeed = 0.0;       // 0..1: the echo is fed from after the chorus/phaser/flanger (0) or from before the chorus (1)
  int    delayRight = 0;        // time of the right side: 0 as the left, 1 twice that, 2.. note value 1.. of delaySyncDiv
  double delayToneHz = 20000.0; // low-pass of the echoes behind the feedback loop; 20000 = off
  double chorusFeedback = 0.0;  // -0.99..0.99: every chorus voice fed back into its line; 0 = none
  int    delaySyncDiv = 0;      // 0 = free time (delayTimeMs); 1=1/2 2=1/4 3=dotted 1/8 4=1/8 5=1/8T 6=1/16 7=dotted 1/4, up to 21 (see DelaySyncBeats)
  double delayPingPong = 0.0;   // 0 = parallel L/R, 1 = repeats alternate between the channels
  double delayDamp = 0.3;       // 0..1 — darkening of the repeats
  double revPreDelayMs = 0.0;   // 0..200
  double revWidth = 1.0;        // 0 = mono hall, 1 = full stereo
  double outGainDb = 0.0;       // output level of the sound, applied after the whole chain (level match between presets)
  // --- Stereo width: mid/side gain behind the output level, in front of the limiter. 0 = mono, 1 = unchanged, 2 = side doubled.
  bool   widthOn = true;
  double width = 1.0;
  // --- Look-ahead limiter, the very last stage (behind the output level). Attack is the look-ahead and delays the signal.
  bool   limOn = false;   // off for a bare chain; every sound sets it
  double limCeilingDb = -0.3;
  double limAttackMs = 0.5;
  double limReleaseMs = 50.0;
  // --- Shaper type, phaser, flanger (defaults: off / soft clip) ---
  int    distType = 0;          // 0 soft clip (tanh), 1 tube (asymmetric, even harmonics), 2 wavefolder, 3 bitcrusher, 4..7 a.d.1/a.d.2/d.d/deci of the original
  int    phaserStages = 6;      // 2..12 all-pass stages, even
  double phaserCenterHz = 600.0; // 100..4000 sweep centre
  double phaserSpread = 1.0;    // 0..1 phase offset of the right channel
  bool   phaserTri = false;     // triangle sweep instead of sine
  double phaserMix = 0.0;       // 0..1; 0 = bypass
  double phaserRateHz = 0.3;    // 0.02..20
  double phaserDepth = 0.6;     // 0..1.1 sweep width (1 = three octaves each way)
  double phaserFeedback = 0.4;  // -0.97..0.97 resonance; negative feeds the chain back inverted
  double flangerMix = 0.0;      // 0..1; 0 = bypass
  double flangerRateHz = 0.2;   // 0.02..5
  double flangerDepthMs = 2.0;  // 0..5 sweep width in ms
  double flangerFeedback = 0.5; // 0..0.9 (jet-like resonance)
  // --- Tape echo wow & flutter: read-position modulation of the echo stage; depth 0 = off (exact identity) ---
  double delayWowDepthMs = 0.0;      // 0..2 — peak deviation of the delay time in ms
  double delayWowRateHz = 0.5;       // 0.1..2 Hz
  double delayFlutterDepthMs = 0.0;  // 0..1 — smaller depth, faster band
  double delayFlutterRateHz = 7.0;   // 2..15 Hz
  // --- Tape echo saturation: tanh stage on the delay-line read of both echo variants, one pass per loop round trip ---
  double delaySaturate = 0.0;        // 0..1 — saturation of the repeats; 0 = off (exact identity)
  // --- On/off per effect: off bypasses with a short fade, the settings stay ---
  bool distOn = true;
  bool chorusOn = true;
  bool phaserOn = true;
  bool flangerOn = true;
  bool delayOn = true;
  bool revOn = true;
  // --- Equalizer: one parametric band plus a tone filter, stereo, behind the reverb. Level 0 dB with tone 0 is off (exact identity). ---
  double distToneHz = 20000.0;  // low-pass behind the distortion, 20000 = off
  double distLevelDb = 0.0;     // -24..+12, gain behind the distortion
  double distMix = 1.0;         // share of the distorted signal
  int    distBits = 0;          // bit crusher: bit depth 1..16, 0 = follows the amount
  int    distHold = 0;          // bit crusher: samples held 1..64, 0 = follows the amount; original deci: period 1..128
  bool   ringOn = true;
  double ringMix = 0.0;         // 0..1: ring modulator over the whole sound
  double ringHz = 440.0;        // 1..8000, its sine carrier
  bool   compOn = true;
  double delaySpreadMs = 0.0;   // -100..100: above 0 the right echo comes later, below 0 the left one
  bool   delayStereo = false;   // the echo takes the two sides as they are instead of their sum
  bool   delayCross = false;    // cross delay: both sides take the input, the repeats change sides
  double delayLowCutHz = 20.0;  // high-pass on the echoes, 20 = off
  double delayTap2Time = 0.5;   // extra echo taps: position in the echo time (0.01..1), level (0 = off) and
  double delayTap2Level = 0.0;  // balance (-1 left .. 1 right); they are heard only, not fed back
  double delayTap2Pan = 0.0;
  double delayTap3Time = 0.75;
  double delayTap3Level = 0.0;
  double delayTap3Pan = 0.0;
  double chorusDelayMs = 14.0;  // 0.5..30, centre delay of the chorus voices
  int    chorusVoices = 3;      // 1..4
  double distBoostDb = 0.0;     // 0..36 dB into the shaper
  double distRefDb = 13.0;      // types 4..6 (the original's): their level is this much above ours, -36..36 dB
  double distPeak = 0.0;        // 0..1: resonance of the tone filter; 0 = one-pole
  double distLowCutHz = 20.0;   // high-pass behind the shaper, 20 = off
  double compAmount = 0.0;     // 0..2: lower threshold and higher ratio together (above 1 towards a limiter), 0 = no compression
  double compAttackMs = 10.0;  // 0.1..200
  double compLevelDb = 0.0;    // -48..40 dB gain behind the compressor
  bool   eqOn = true;
  double eqLevelDb = 0.0;      // -24..+24 dB, boost or cut of the band
  double eqFreqHz = 1000.0;    // 20..20000, centre of the band
  double eqQ = 1.0;            // 0.3..8
  double eqTone = 0.0;         // -1..1: below 0 a low-pass (20 kHz down to 200 Hz), above 0 a high-pass (20 Hz up to 4 kHz)
  int    fxOrder = 0;            // order of the effects, see FxOrderDecode; 0 = the order of the list there
  double compReleaseMs = 150.0;  // 10..2000
  double compMix = 1.0;          // share of the compressed signal (parallel compression)
  double revModDepth = 0.0;      // 0..1: the comb lengths of the hall sway; 0 = off (exact identity)
  double revModRateHz = 0.5;     // 0.05..5
  double revLowCutHz = 20.0;     // high-pass in front of the hall, 20 = off
  double revHighCutHz = 4000.0;  // low-pass in front of the hall, 20000 = off
  bool   revFreeze = false;      // the hall holds what is in it, nothing new enters
  int    chorusSync = 0;         // LFO period in beats, 0 = free rate (chorusRateHz)
  int    phaserSync = 0;         // like chorusSync
  int    flangerSync = 0;        // like chorusSync
  bool   compMulti = false;      // compressor in three bands
  double compLowDb = 0.0;        // -12..12 dB, level of the band below 200 Hz (Multi)
  double compMidDb = 0.0;        // 200 Hz .. 2.5 kHz
  double compHighDb = 0.0;       // above 2.5 kHz
  double compUp = 0.0;           // 0..1: lifts quiet parts of a band (Multi), 0 = only downward
};

// The movable effects, named in their default order. The limiter and the output level stay behind all of them.
enum FxSlot { kSlotDist, kSlotRing, kSlotComp, kSlotChorus, kSlotPhaser, kSlotFlanger, kSlotEcho, kSlotReverb, kSlotEq, kNumFxSlots };
inline constexpr int kNumFxOrders = 362880;   // 9!

// fxOrder is the number of a permutation in lexicographic order: 0 = the slots as listed, out[k] = slot at position k.
inline void FxOrderDecode(int code, int (&out)[kNumFxSlots])
{
  if (code < 0 || code >= kNumFxOrders) code = 0;
  int left[kNumFxSlots], n = kNumFxSlots, f = kNumFxOrders;
  for (int i = 0; i < kNumFxSlots; ++i) left[i] = i;
  for (int k = 0; k < kNumFxSlots; ++k)
  {
    f /= n;
    const int pick = code / f;
    code %= f;
    out[k] = left[pick];
    for (int i = pick; i < n - 1; ++i) left[i] = left[i + 1];
    --n;
  }
}

inline const FxParams& DefaultFxParams() { static const FxParams p; return p; }

inline double Clamped01(double v) { return v < 0.0 ? 0.0 : (v > 1.0 ? 1.0 : v); }

// --- Soft-clip drive: y = tanh(k x) / tanh(k), k in (1, 3]. Drive-pedal character:
// adds gain below unity, limits peaks above it (y(1)=1 by construction), saturates at
// ~±1. amount <= 0 bypasses (exact identity).
class BSSGrooverDrive
{
public:
  void SetAmount(double amount01)
  {
    mK = amount01 > 0.0 ? (1.0 + 2.0 * Clamped01(amount01)) : 0.0;
    mNorm = mK > 0.0 ? std::tanh(mK) : 1.0;
  }

  double Process(double x) const { return mK > 0.0 ? std::tanh(mK * x) / mNorm : x; }

private:
  double mK = 0.0, mNorm = 1.0;
};

// The effect chain is StereoFxChain (StereoFx.h).

} // namespace bssgroover