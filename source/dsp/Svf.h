// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
#pragma once

// 12 dB state-variable filter (Cytomic / Zavalishin TPT form) with lowpass, bandpass, highpass and notch outputs.
// Used as the voice's optional second filter. Stable for cutoffs up to ~0.45 x sample rate, resonance 0..1.

#include <cmath>

namespace bssgroover {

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
  // Damping given directly (2 = no resonance, towards 0 = undamped): the Moog filter's 12 dB position.
  void SetDamping(double hz, double k)
  {
    const double mx = 0.499 * mSr;
    mHz = hz < 10.0 ? 10.0 : (hz > mx ? mx : hz);
    mK = k < 0.002 ? 0.002 : (k > 2.0 ? 2.0 : k);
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
  // LP/HP crossfade of the same state step (the filter-2 morph): weights 1-m / m with the level compensation
  // g = 1/max(1-m, m), so the dominant passband keeps unity gain over the whole range; at the midpoint the
  // compensated sum equals the notch output (LP + HP).
  double ProcessMorph(double x, double m)
  {
    const double v3 = x - mIc2;
    const double v1 = mA1 * mIc1 + mA2 * v3;
    const double v2 = mIc2 + mA2 * mIc1 + mA3 * v3;
    mIc1 = 2.0 * v1 - mIc1; mIc2 = 2.0 * v2 - mIc2;
    const double w = m < 0.0 ? 0.0 : (m > 1.0 ? 1.0 : m);
    const double g = 1.0 / ((1.0 - w) > w ? (1.0 - w) : w);
    return g * ((1.0 - w) * v2 + w * (x - mK * v1 - v2));
  }
private:
  void Update()
  {
    const double g = std::tan(3.14159265358979323846 * mHz / mSr);
    mA1 = 1.0 / (1.0 + g * (g + mK)); mA2 = g * mA1; mA3 = g * mA2;
  }
  double mSr = 44100.0, mHz = 1000.0, mK = 1.5, mA1 = 0.0, mA2 = 0.0, mA3 = 0.0, mIc1 = 0.0, mIc2 = 0.0;
};

// The Moog filter's 24 dB position: four equal one-pole lowpasses with feedback, linear and without a sample of delay
// in the loop (TPT form). H(s) = 1 / ((1 + s)^4 + k); k = 4 is undamped.
class LinearLadder
{
public:
  void SetSampleRate(double sr) { mSr = sr > 0.0 ? sr : 44100.0; }
  void Reset() { mZ1 = mZ2 = mZ3 = mZ4 = 0.0; mY[0] = mY[1] = mY[2] = mY[3] = 0.0; }
  // Output behind `poles` stages (1..4 = 6..24 dB per octave, in between a mix of the two neighbours); call after Process.
  double Tap(double poles) const
  {
    const double p = poles < 1.0 ? 1.0 : (poles > 4.0 ? 4.0 : poles);
    const int i = p >= 4.0 ? 2 : static_cast<int>(p) - 1;
    return mY[i] + (p - 1.0 - i) * (mY[i + 1] - mY[i]);
  }
  void Set(double hz, double k)
  {
    const double mx = 0.45 * mSr;
    const double f = hz < 10.0 ? 10.0 : (hz > mx ? mx : hz);
    const double g = std::tan(3.14159265358979323846 * f / mSr);
    mG = g / (1.0 + g);
    mK = k;
    const double g4 = mG * mG * mG * mG;
    mNorm = 1.0 / (1.0 + mK * g4);
  }
  // The same four stages with the feedback one sample late (the original's 24 dB low pass). The delay lowers the
  // point of self oscillation below k = 4 as the cutoff rises; above `limit` the fed back signal stops growing.
  void SetLate(double hz, double k)
  {
    const double mx = 0.457 * mSr;
    const double f = hz < 10.0 ? 10.0 : (hz > mx ? mx : hz);
    const double g = std::tan(3.14159265358979323846 * f / mSr);
    mG = g / (1.0 + g);
    mK = k;
  }
  double ProcessLate(double x, double limit)
  {
    const double last = mY[3] > limit ? limit : (mY[3] < -limit ? -limit : mY[3]);
    double u = x - mK * last;
    double v = (u - mZ1) * mG; u = v + mZ1; mZ1 = u + v; mY[0] = u;
    v = (u - mZ2) * mG; u = v + mZ2; mZ2 = u + v; mY[1] = u;
    v = (u - mZ3) * mG; u = v + mZ3; mZ3 = u + v; mY[2] = u;
    v = (u - mZ4) * mG; u = v + mZ4; mZ4 = u + v; mY[3] = u;
    return u;
  }
  // Takes the last stage back to the limit: at the top of the resonance the oscillation then holds its level and
  // pushes the signal aside.
  void Hold(double limit)
  {
    if (mY[3] > limit) mY[3] = mZ4 = limit; else if (mY[3] < -limit) mY[3] = mZ4 = -limit;
  }
  double Process(double x)
  {
    const double h = 1.0 - mG;
    const double state = h * (mG * mG * mG * mZ1 + mG * mG * mZ2 + mG * mZ3 + mZ4);
    const double out = (mG * mG * mG * mG * x + state) * mNorm;
    double u = x - mK * out;
    double v = (u - mZ1) * mG; u = v + mZ1; mZ1 = u + v; mY[0] = u;
    v = (u - mZ2) * mG; u = v + mZ2; mZ2 = u + v; mY[1] = u;
    v = (u - mZ3) * mG; u = v + mZ3; mZ3 = u + v; mY[2] = u;
    v = (u - mZ4) * mG; u = v + mZ4; mZ4 = u + v; mY[3] = u;
    return out;
  }
private:
  double mSr = 44100.0, mG = 0.0, mK = 0.0, mNorm = 1.0, mZ1 = 0.0, mZ2 = 0.0, mZ3 = 0.0, mZ4 = 0.0;
  double mY[4] = {0.0, 0.0, 0.0, 0.0};
};

} // namespace bssgroover
