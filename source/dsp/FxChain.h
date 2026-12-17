// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
#pragma once

// Effect parameters (FxParams) and the soft-clip drive. Header-only, double precision.

#include <cmath>

namespace bss {

struct FxParams
{
  double distAmount = 0.0;      // 0..1 — soft-clip drive; 0 = bypass
  double delayTimeMs = 350.0;   // echo time in ms (StereoFx clamps it)
  double delayFeedback = 0.45;  // 0..0.95; the Moog delay runs up to 1.0
  double delayMix = 0.25;       // wet amount, 0..1
  double revSize = 0.6;         // 0..1 — comb lengths / decay time
  double revDamp = 0.5;         // 0..1 — high-frequency damping inside the combs
  double revMix = 0.2;          // wet amount, 0..1 (default: sustained tones stay ~unity; push for cathedral)
  // --- Chorus, echo and hall extensions (defaults: off / neutral) ---
  double chorusMix = 0.0;       // ensemble chorus wet amount, 0..1
  double chorusRateHz = 0.6;    // 0.01..8
  double chorusDepthMs = 3.0;   // 0..12
  bool   delayMoog = false;     // the delay of the measured original; delayMix is then the level of the first echo
  bool   delayDouble = false;   // delayMoog: right side at twice the time
  double delayToneHz = 20000.0; // delayMoog: low-pass of the echoes
  bool   chorusMoog = false;    // the chorus of the measured original; chorusMix is then its level
  int    delaySyncDiv = 0;      // 0 = free time (delayTimeMs); 1=1/2 2=1/4 3=dotted 1/8 4=1/8 5=1/8T 6=1/16 7=dotted 1/4
  double delayPingPong = 0.0;   // 0 = parallel L/R, 1 = repeats alternate between the channels
  double delayDamp = 0.3;       // 0..1 — darkening of the repeats
  double revPreDelayMs = 0.0;   // 0..200
  double revWidth = 1.0;        // 0 = mono hall, 1 = full stereo
  double outGainDb = 0.0;       // output level of the sound, applied after the whole chain (level match between presets)
  // --- Shaper type, phaser, flanger (defaults: off / soft clip) ---
  int    distType = 0;          // 0 soft clip (tanh), 1 tube (asymmetric, even harmonics), 2 wavefolder, 3 bitcrusher
  double phaserMix = 0.0;       // 0..1; 0 = bypass
  double phaserRateHz = 0.3;    // 0.02..5
  double phaserDepth = 0.6;     // 0..1 sweep width
  double phaserFeedback = 0.4;  // 0..0.9 resonance of the notches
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
};

inline const FxParams& DefaultFxParams() { static const FxParams p; return p; }

inline double Clamped01(double v) { return v < 0.0 ? 0.0 : (v > 1.0 ? 1.0 : v); }

// --- Soft-clip drive: y = tanh(k x) / tanh(k), k in (1, 3]. Drive-pedal character:
// adds gain below unity, limits peaks above it (y(1)=1 by construction), saturates at
// ~±1. amount <= 0 bypasses (exact identity).
class BssDrive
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

} // namespace bss