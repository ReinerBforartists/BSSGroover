// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
#pragma once

#include "Oversampler.h"

namespace bssgroover
{
// Sine shaper of one channel: sin(a x + phi). Up to a = kFrom the sine is read directly. Above kOsFrom it is computed
// at four times the sample rate between two linear phase filters, which keeps its aliasing down. That path is late by
// kDelay samples, so from kFrom to kOsFrom the direct path glides to the same delay, and from kOsFrom to kOsFull the
// two are cross faded in step with each other: no jump and no comb filter when the amount moves.
class SineShaper
{
public:
  static constexpr double kFrom = 5.5, kOsFrom = 6.0, kOsFull = 10.0;
  static constexpr int kDelay = Oversampler4::kDelay;

  void Reset() { *this = SineShaper(); }

  double Process(double x, double a, double phi)
  {
    const double direct = std::sin(a * x + phi);
    mDirect[mPos & kDirectMask] = direct;
    // the oversampled path runs below kOsFrom too, so that its filters are filled
    const double os = mOs.Process(x, [a, phi](double v) { return std::sin(a * v + phi); }, a > kFrom);
    double out = direct;
    if (a > kFrom)
    {
      const double late = kDelay * std::min((a - kFrom) / (kOsFrom - kFrom), 1.0);
      const int whole = static_cast<int>(late);
      const double frac = late - whole;
      const double d0 = mDirect[(mPos - whole) & kDirectMask], d1 = mDirect[(mPos - whole - 1) & kDirectMask];
      out = d0 + (d1 - d0) * frac;
      const double w = std::min(std::max((a - kOsFrom) / (kOsFull - kOsFrom), 0.0), 1.0);
      out += w * (os - out);
    }
    ++mPos;
    return out;
  }

private:
  static constexpr int kDirectMask = 31;

  Oversampler4 mOs;
  double mDirect[kDirectMask + 1] = {};
  unsigned mPos = 0;
};
}
