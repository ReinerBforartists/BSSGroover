// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
#pragma once

#include <algorithm>
#include <cmath>

namespace bssgroover
{
// Runs a curve at four times the sample rate between two linear phase low passes, which keeps its aliasing down.
// The result is late by kDelay samples.
class Oversampler4
{
public:
  static constexpr int kFactor = 4, kTaps = 97, kDelay = (kTaps - 1) / kFactor;   // 24 samples

  void Reset() { *this = Oversampler4(); }

  // Takes in the next sample. With run false only the input history is kept, so that the filters are filled when the
  // curve starts to be used; the result is then 0.
  template <class Curve>
  double Process(double x, Curve curve, bool run = true)
  {
    mIn[mPos & kInMask] = x;
    double y = 0.0;
    if (run)
    {
      const double* h = Filter().h;
      for (int p = 0; p < kFactor; ++p)
      {
        double u = 0.0;
        for (int n = p, k = 0; n < kTaps; n += kFactor, ++k) u += h[n] * mIn[(mPos - k) & kInMask];
        mOut[(mPos * kFactor + p) & kOutMask] = curve(kFactor * u);
      }
      const unsigned newest = mPos * kFactor;   // read at the first of the four: the total delay is a whole number of samples
      for (int n = 0; n < kTaps; ++n) y += h[n] * mOut[(newest - n) & kOutMask];
    }
    ++mPos;
    return y;
  }

private:
  static constexpr int kInLen = 32, kInMask = kInLen - 1, kOutLen = 128, kOutMask = kOutLen - 1;

  // low pass at 0.45 of the base rate (Kaiser window), unity gain at DC
  struct Fir
  {
    double h[kTaps];
    Fir()
    {
      constexpr double pi = 3.14159265358979323846, beta = 6.0, fc = 0.45 / kFactor;
      auto bessel = [](double v) { double sum = 1.0, term = 1.0; for (int k = 1; k < 30; ++k) { term *= (v / (2.0 * k)) * (v / (2.0 * k)); sum += term; } return sum; };
      double total = 0.0;
      for (int n = 0; n < kTaps; ++n)
      {
        const double m = n - (kTaps - 1) / 2, r = 2.0 * n / (kTaps - 1) - 1.0;
        const double sinc = m == 0.0 ? 2.0 * fc : std::sin(2.0 * pi * fc * m) / (pi * m);
        h[n] = sinc * bessel(beta * std::sqrt(std::max(0.0, 1.0 - r * r))) / bessel(beta);
        total += h[n];
      }
      for (double& v : h) v /= total;
    }
  };
  static const Fir& Filter() { static const Fir f; return f; }

  double mIn[kInLen] = {}, mOut[kOutLen] = {};
  unsigned mPos = 0;
};
}
