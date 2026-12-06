// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
#pragma once

// 12 dB state-variable filter (Cytomic / Zavalishin TPT form) with lowpass, bandpass, highpass and notch outputs.
// Used as the voice's optional second filter. Stable for cutoffs up to ~0.45 x sample rate, resonance 0..1.

#include <cmath>

namespace bss {

class Svf
{
public:
  void SetSampleRate(double sr) { mSr = sr > 0.0 ? sr : 44100.0; Update(); }
  void Reset() { mIc1 = mIc2 = 0.0; }
  void Set(double hz, double reso01)
  {
    const double mx = 0.45 * mSr;
    mHz = hz < 20.0 ? 20.0 : (hz > mx ? mx : hz);
    mK = 2.0 - 1.92 * (reso01 < 0.0 ? 0.0 : (reso01 > 1.0 ? 1.0 : reso01));   // 2 = no resonance ... 0.08 = ringing
    Update();
  }
  // mode: 1 lowpass, 2 bandpass (peak gain 1), 3 highpass, 4 notch
  double Process(double x, int mode)
  {
    const double v3 = x - mIc2;
    const double v1 = mA1 * mIc1 + mA2 * v3;
    const double v2 = mIc2 + mA2 * mIc1 + mA3 * v3;
    mIc1 = 2.0 * v1 - mIc1; mIc2 = 2.0 * v2 - mIc2;
    switch (mode)
    {
      case 2: return v1 * mK;
      case 3: return x - mK * v1 - v2;
      case 4: return x - mK * v1;
      default: return v2;
    }
  }
private:
  void Update()
  {
    const double g = std::tan(3.14159265358979323846 * mHz / mSr);
    mA1 = 1.0 / (1.0 + g * (g + mK)); mA2 = g * mA1; mA3 = g * mA2;
  }
  double mSr = 44100.0, mHz = 1000.0, mK = 1.5, mA1 = 0.0, mA2 = 0.0, mA3 = 0.0, mIc1 = 0.0, mIc2 = 0.0;
};

} // namespace bss
