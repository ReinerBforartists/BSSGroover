// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
#pragma once

// How long the instrument sounds on after the last note ends (down to -60 dB): release, echo repeats and hall. Told to
// the host, so that a render does not cut the tail.

#include "FxChain.h"
#include "StereoFx.h"   // DelaySyncBeats

#include <algorithm>
#include <cmath>

namespace bssgroover {

inline constexpr double kMaxTailSec = 60.0;   // feedback close to 1 would otherwise mean minutes

inline double TailSeconds(double releaseMs, const FxParams& f, double bpm)
{
  const double floorLog = std::log(0.001);
  double t = releaseMs * 0.001;
  if (f.delayOn && f.delayMix > 0.0)
  {
    const double beats = DelaySyncBeats(f.delaySyncDiv);
    const double one = beats > 0.0 ? beats * 60.0 / std::max(1.0, bpm) : f.delayTimeMs * 0.001;
    // the echo goes to 12 s per side, the right one twice that
    const double rightBeats = DelaySyncBeats(f.delayRight - 1);
    const double right = f.delayRight == 1 ? 2.0 * std::min(12.0, one) : std::min(12.0, rightBeats * 60.0 / std::max(1.0, bpm));
    const double time = std::max(std::min(12.0, one), right);
    const double fb = std::min(1.0, std::max(0.0, f.delayFeedback));
    if (fb >= 0.999) t = kMaxTailSec;   // feedback ~1: the echoes never decay -> fixed maximum instead of a division by zero
    else t += time * (1.0 + (fb > 0.001 ? floorLog / std::log(fb) : 0.0));
  }
  if (f.revOn && f.revMix > 0.0)
  {
    if (f.revFreeze) return kMaxTailSec;
    const double fb = 0.75 + 0.245 * std::min(1.0, std::max(0.0, f.revSize));   // comb feedback of the hall
    t += f.revPreDelayMs * 0.001 + (1640.0 / 44100.0) * floorLog / std::log(fb);   // longest comb
  }
  return std::min(kMaxTailSec, t);
}

} // namespace bssgroover
