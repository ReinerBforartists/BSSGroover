// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
// Moog ladder filter: 4-pole, 24 dB/oct transistor ladder.
// 
// Implementation: MicrotrackerMoog by Magnus Jonsson (microtracker), Unlicense / public domain:
// "This is free and unencumbered software released into the public domain."
// https://github.com/magnusjonsson/microtracker
// 
// Unlike a biquad cascade the model keeps the properties of the analog filter: tanh saturation in every stage, a
// resonance that grows into self-oscillation just above 1.0, and thinner lows with rising resonance.

#pragma once

#include <cmath>

namespace bss {

class MoogLadder
{
public:
  explicit MoogLadder(double sampleRate) : mSR(sampleRate > 0.0 ? sampleRate : 48000.0)
  {
    Reset();
    SetCutoffHz(1000.0);
    SetResonance(0.1);
  }

  void Reset()
  {
    p0 = p1 = p2 = p3 = p32 = p33 = p34 = mStageIn = 0.0;
    q0 = q1 = q2 = q3 = mStageInPrev = 0.0;
  }

  void SetSampleRate(double sr)
  {
    if (sr <= 0.0) sr = 48000.0;
    mSR = sr;
    Recompute();   // keep the stored cutoff pitch after a host rate change
  }

  void SetCutoffHz(double hz) { mCutoffHz = hz < 10.0 ? 10.0 : hz; Recompute(); }

  // ~0..1 is the musical range; just past ~1.2 the filter self-oscillates (filter-as-VCO).
  void SetResonance(double r) { mRes = r < 0.0 ? 0.0 : r; }

  // Input-stage overdrive: scales the signal before the first transistor stage's tanh, so higher
  // drive pushes harder into saturation and generates more harmonics (the Moog "growl"). 1.0 = clean.
  void SetDrive(double d) { mDrive = d < 0.5 ? 0.5 : d; }

  double GetCutoffHz() const { return mCutoffHz; }
  double GetResonance() const { return mRes; }

  // Nudge the pole states so self-oscillation has seed energy (real hardware is seeded by
  // circuit noise). Used by the test harness to kick a boundary system; harmless in the audio path.
  void Seed(double v = 1e-3) { p0 = p1 = p2 = p3 = v; }

  // One input sample in, one filtered sample out. The core runs kOversample (2) times per sample with the input held and
  // the outputs averaged, which lets the cutoff open up to about 11 kHz at 44.1 kHz.
  double ProcessSample(double in)
  {
    const double first = Step(in);
    q0 = p0; q1 = p1; q2 = p2; q3 = p3; mStageInPrev = mStageIn;   // first sub-step, for Tap()
    return 0.5 * (first + Step(in));
  }

  // Filter-mode taps (call right after ProcessSample with the same input): the stage states are a cascade of one-pole
  // lowpasses, so other responses are combinations of them.
  // mode 1 = LP12 (stage 2), 2 = BP (stage 2 - stage 4), 3 = HP. Mode 0 is the normal 24 dB output.
  // HP starts from the first stage's input (feedback already subtracted), so resonance does not let the lows through.
  double Tap(int mode, double /*in*/) const
  {
    switch (mode)
    {
      case 1: return 0.5 * (q1 + p1);
      case 2: return (q1 - q3) + (p1 - p3);
      case 3: return 0.5 * ((mStageInPrev - 4.0 * q0 + 6.0 * q1 - 4.0 * q2 + q3) + (mStageIn - 4.0 * p0 + 6.0 * p1 - 4.0 * p2 + p3));
      default: return 0.0;
    }
  }

private:
  static constexpr double kOversample = 2.0;

  // One step of the ladder core at the oversampled rate.
  double Step(double in)
  {
    const double k = mRes * 4.0;   // feedback gain; 4.0 == the instability border by design
    const double out = p3 * 0.360891 + p32 * 0.417290 + p33 * 0.177896 + p34 * 0.0439725;
    p34 = p33; p33 = p32; p32 = p3;
    mStageIn = mDrive * in - k * out;                                       // input of the first stage: drive minus resonance feedback
    p0 += (std::tanh(mStageIn) - std::tanh(p0)) * mCutoff;
    p1 += (std::tanh(p0) - std::tanh(p1)) * mCutoff;
    p2 += (std::tanh(p1) - std::tanh(p2)) * mCutoff;
    p3 += (std::tanh(p2) - std::tanh(p3)) * mCutoff;
    return out;
  }

  void Recompute()
  {
    const double wc = mCutoffHz * 2.0 * 3.14159265358979323846 / (mSR * kOversample);   // wanted angular frequency per core step
    mCutoff = PrewarpStep(wc);   // Microtracker's step size, corrected so the filter sits at the wanted frequency
  }

  // The forward-Euler stages put the characteristic frequency above the set cutoff, more the higher cutoff / sample rate.
  // The table inverts that error (measured), so a cutoff sounds the same at every sample rate. Linear between the points,
  // extrapolated above the last one and clamped inside the stability limit.
  static double PrewarpStep(double wc)
  {
    static const double kWanted[] = { 0.0, 0.0529, 0.1088, 0.2310, 0.5211, 0.5796 };
    static const double kStep[]   = { 0.0, 0.0524, 0.1047, 0.2094, 0.4189, 0.4560 };
    const int n = 6;
    double m;
    if (wc >= kWanted[n - 1]) m = kStep[n - 1] + (wc - kWanted[n - 1]) * 0.634;
    else
    {
      int i = 1; while (i < n - 1 && wc > kWanted[i]) ++i;
      const double t = (wc - kWanted[i - 1]) / (kWanted[i] - kWanted[i - 1]);
      m = kStep[i - 1] + t * (kStep[i] - kStep[i - 1]);
    }
    return m > 0.6 ? 0.6 : m;
  }

  double mSR, mCutoffHz = 1000.0, mCutoff = 0.1, mRes = 0.1, mDrive = 1.0;
  double p0, p1, p2, p3, p32, p33, p34, mStageIn = 0.0;
  double q0 = 0.0, q1 = 0.0, q2 = 0.0, q3 = 0.0, mStageInPrev = 0.0;
};

} // namespace bss
