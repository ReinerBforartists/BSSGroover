// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
#pragma once
// Unbuffered four-stage ladder low-pass with feedback: the stages load each other, so the poles lie far apart and the
// response falls off early and softly before it reaches its full slope. Trapezoidal integration, no allocation.
#include <cmath>

namespace bssgroover {

class DiodeLadder
{
public:
  void SetSampleRate(double sr) { mSr = sr > 0.0 ? sr : 44100.0; }
  void Reset() { for (double& z : mZ) z = 0.0; }
  // cutoff as set on the filter; res 0..1.1
  void Set(double hz, double res)
  {
    double f = hz * 1.33;
    f = f < 10.0 ? 10.0 : (f > 0.45 * mSr ? 0.45 * mSr : f);
    mG = std::tan(3.14159265358979323846 * f / mSr);
    const double r = res < 0.0 ? 0.0 : (res > 1.1 ? 1.1 : res);
    mK = 8.0 * r * r;
    // forward elimination of the tridiagonal system (I - gA) v = z + g b u
    const double d[4] = { 1.0 + 2.0 * mG, 1.0 + 2.0 * mG, 1.0 + 2.0 * mG, 1.0 + mG };
    mInv[0] = 1.0 / d[0];
    for (int i = 1; i < 4; ++i) mInv[i] = 1.0 / (d[i] - mG * mG * mInv[i - 1]);
    double q[4] = { mG, 0.0, 0.0, 0.0 };
    Solve(q);
    for (int i = 0; i < 4; ++i) mQ[i] = q[i];
  }
  double Process(double x)
  {
    double v[4] = { mZ[0], mZ[1], mZ[2], mZ[3] };
    Solve(v);
    const double u = (x * (1.0 + 0.5 * mK) - mK * v[3]) / (1.0 + mK * mQ[3]);
    for (int i = 0; i < 4; ++i) { v[i] += mQ[i] * u; mZ[i] = 2.0 * v[i] - mZ[i]; }
    return v[3];
  }

private:
  void Solve(double (&v)[4]) const
  {
    v[0] *= mInv[0];
    for (int i = 1; i < 4; ++i) v[i] = (v[i] + mG * v[i - 1]) * mInv[i];
    for (int i = 2; i >= 0; --i) v[i] += mG * mInv[i] * v[i + 1];
  }
  double mSr = 44100.0, mG = 0.0, mK = 0.0, mZ[4] = {}, mQ[4] = {}, mInv[4] = { 1.0, 1.0, 1.0, 1.0 };
};

} // namespace bssgroover
