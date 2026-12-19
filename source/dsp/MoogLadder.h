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
    q0 = q1 = q2 = q3 = mStageInPrev = mLeakState = 0.0;
    mPrevIn = 0.0; mHavePrev = false;
    for (int i = 0; i < 64; ++i) mHist[i] = 0.0;
    mHistPos = 0;
  }

  void SetSampleRate(double sr)
  {
    if (sr <= 0.0) sr = 48000.0;
    mSR = sr;
    Recompute();   // keep the stored cutoff pitch after a host rate change
  }

  void SetCutoffHz(double hz) { mCutoffHz = hz < 10.0 ? 10.0 : hz; Recompute(); }

  // ~0..1 is the musical range; just past ~1.2 the filter self-oscillates (filter-as-VCO).
  void SetResonance(double r) { r = r < 0.0 ? 0.0 : r; if (r != mRes) { mRes = r; UpdateFeedback(); } }

  // Input-stage overdrive: scales the signal before the first transistor stage's tanh, so higher
  // drive pushes harder into saturation and generates more harmonics (the Moog "growl"). 1.0 = clean.
  void SetDrive(double d) { mDrive = d < 0.5 ? 0.5 : d; }

  double GetCutoffHz() const { return mCutoffHz; }
  double GetResonance() const { return mRes; }

  // T3 share of the parallel bright path (wide mode only). The default is the measured calibration constant;
  // SetWideLeak exists for the test harness - nothing in the audio path changes it at runtime.
  void SetWideLeak(double v) { mWideLeak = v < 0.0 ? 0.0 : v; }
  double GetWideLeak() const { return mWideLeak; }

  // Nudge the pole states so self-oscillation has seed energy (real hardware is seeded by
  // circuit noise). Used by the test harness to kick a boundary system; harmless in the audio path.
  void Seed(double v = 1e-3) { p0 = p1 = p2 = p3 = v; }

  // Output-sample delay of ProcessSample (the anti-alias decimation filter is linear phase with this group delay);
  // anything that mixes the filtered output with an undelayed signal has to match it.
  static constexpr int kAADelayOut = 8;

  // Wide mode: the same four tanh stages, but every stage gets its own pre-warp coefficient, so the poles are spread
  // around the cutoff instead of sitting on it. The transition band widens (shallower near-band slope, later
  // steepening) and the stopband keeps a higher residual — the shape the measured reference curves show.
  // Off = the classic ladder, bit-identical.
  void SetWideMode(bool on) { if (mWide != on) { mWide = on; Recompute(); UpdateFeedback(); } }

  // One input sample in, one filtered sample out. The core runs kOversample (2) times per sample; the input is
  // linearly interpolated between the sub-steps instead of held - a held input creates spectral images at multiples
  // of the sample rate, and the tanh stages mix those images back into the audio band before any decimation filter
  // can see them. The first sub-step takes the midpoint to the previous input, the second takes the current one,
  // so the timing is unchanged. The two sub-step outputs are decimated by the anti-alias filter below, which lets
  // the cutoff open up to about 11 kHz at 44.1 kHz without folding the tanh harmonics back into the audible band.
  double ProcessSample(double in)
  {
    const double firstIn = mHavePrev ? 0.5 * (mPrevIn + in) : in;
    const double first = Step(firstIn);
    q0 = p0; q1 = p1; q2 = p2; q3 = p3; mStageInPrev = mStageIn;   // first sub-step, for Tap()
    const double second = Step(in);
    mPrevIn = in; mHavePrev = true;
    mHist[mHistPos] = first;  mHistPos = (mHistPos + 1) & 63;
    mHist[mHistPos] = second; mHistPos = (mHistPos + 1) & 63;
    double y = 0.0;
    int slot = (mHistPos + 64 - kAaTaps) & 63;   // oldest of the last kAaTaps core outputs
    for (int j = 0; j < kAaTaps; ++j) { y += kAA[j] * mHist[slot]; slot = (slot + 1) & 63; }
    return y;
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

  // Anti-alias decimation filter for the output stage. The core runs at twice the sample rate and its tanh stages
  // generate harmonics above the audio band; a plain two-point average as decimation would leave those harmonics to
  // fold back into the audible band (its first null sits exactly at the sample rate). This filter is a two-point
  // average convolved with a least-squares lowpass (22 kHz passband edge, 26 kHz stopband start): it keeps the cosine
  // droop of the average in the passband (<= 0.15 dB deviation up to 21 kHz, DC gain exactly 1) and adds >= ~27 dB of
  // attenuation across the fold zone; being the average times a lowpass, it can never attenuate less than the average
  // alone at any frequency. Length 33 (odd): linear phase with group delay 16 core steps = exactly kAADelayOut output
  // samples - BssVoice.h matches that delay in the parallel filter-2 branch so both stay coherent. The coefficients
  // are rate-independent: the design is referenced to the core rate, which tracks the sample rate.
  static constexpr int kAaTaps = 33;
  static constexpr double kAA[kAaTaps] =
  {
      1.34310463707911832e-03, -3.69445090936208797e-03, -3.70330650364875374e-03, 8.12635170544168811e-03,
      3.48343899454385325e-03, -1.24947249530103464e-02, -3.35108576400398482e-03, 1.83215653890814942e-02,
      2.96697511432527598e-03, -2.69242777403269906e-02, -1.81411897588640834e-03, 4.15769687690663373e-02,
      -2.01031513469904569e-03, -7.49140198928995443e-02, 2.48150438049796092e-02, 3.00002587632009432e-01,
      4.56540527654620665e-01, 3.00002587632009432e-01, 2.48150438049796092e-02, -7.49140198928995443e-02,
      -2.01031513469904569e-03, 4.15769687690663373e-02, -1.81411897588640834e-03, -2.69242777403269906e-02,
      2.96697511432527598e-03, 1.83215653890814942e-02, -3.35108576400398482e-03, -1.24947249530103464e-02,
      3.48343899454385325e-03, 8.12635170544168811e-03, -3.70330650364875374e-03, -3.69445090936208797e-03,
      1.34310463707911832e-03
  };

  // Wide mode (filterMode 4): per-stage pole scaling relative to the cutoff — calibrated against the measured
  // target curves of the reference filter — and the floor below which wide mode does not close any more.
  static constexpr double kWideScale[4] = { 1.2107, 1.2705, 1.5652, 13.9647 };
  static constexpr double kWideFloorHz = 323.0;

  // Wide-mode resonance law: feedback gain k = kWideResGain * res^kWideResPow replaces the classic
  // k = res * 4 (4.0 == the instability border by design). Wide mode needs the stronger gain because its
  // staggered poles give less loop gain around the phase crossover; both constants are calibrated against
  // the measured response of the reference filter.
  static constexpr double kWideResGain = 4.7300;
  static constexpr double kWideResPow = 0.7500;

  // T3 (design C F1): parallel bright path — a fixed share of a one-pole branch on the input is added to the output
  // in wide mode. It lifts the stopband residual without touching the ladder dynamics: the resonance feedback keeps
  // using the un-leaked output, so the leak only adds energy in parallel. Share calibrated by measurement (D6.4):
  // every positive share lifted the stopband residual further above the target, so the measured optimum is 0 -
  // at 0 the branch is inert and the filter is bit-identical to the staggered-pole core alone.
  static constexpr double kWideLeak = 0.000000;

  // One step of the ladder core at the oversampled rate.
  double Step(double in)
  {
    const double k = mK;   // feedback gain of the resonance law (cached in UpdateFeedback)
    const double outCore = p3 * 0.360891 + p32 * 0.417290 + p33 * 0.177896 + p34 * 0.0439725;
    double out = outCore;          // T3 leak adds to this copy only; the feedback below keeps using outCore
    p34 = p33; p33 = p32; p32 = p3;
    mStageIn = mDrive * in - k * outCore;                                   // input of the first stage: drive minus resonance feedback
    if (mWide)
    {
      // Wide mode: identical operations, only the step size differs per stage (poles spread around the cutoff).
      p0 += (std::tanh(mStageIn) - std::tanh(p0)) * mCutoffW[0];
      p1 += (std::tanh(p0) - std::tanh(p1)) * mCutoffW[1];
      p2 += (std::tanh(p1) - std::tanh(p2)) * mCutoffW[2];
      p3 += (std::tanh(p2) - std::tanh(p3)) * mCutoffW[3];
      mLeakState += (in - mLeakState) * mCutoff;   // T3 one-pole branch on the input (runs with the core rate)
      if (mWideLeak > 0.0) out += mWideLeak * mLeakState;
    }
    else
    {
      p0 += (std::tanh(mStageIn) - std::tanh(p0)) * mCutoff;
      p1 += (std::tanh(p0) - std::tanh(p1)) * mCutoff;
      p2 += (std::tanh(p1) - std::tanh(p2)) * mCutoff;
      p3 += (std::tanh(p2) - std::tanh(p3)) * mCutoff;
    }
    return out;
  }

  // The resonance law as a feedback gain: classic modes k = res * 4, wide mode k = gain * res^pow.
  // Runs whenever the resonance value or the mode changes - not per sample in steady state.
  void UpdateFeedback()
  {
    mK = mWide ? kWideResGain * std::pow(mRes, kWideResPow) : mRes * 4.0;
  }

  void Recompute()
  {
    double hz = mCutoffHz;
    if (mWide && hz < kWideFloorHz) hz = kWideFloorHz;   // wide mode never closes below the floor (measured reference behaviour)
    const double wc = hz * 2.0 * 3.14159265358979323846 / (mSR * kOversample);   // wanted angular frequency per core step
    mCutoff = PrewarpStep(wc);   // Microtracker's step size, corrected so the filter sits at the wanted frequency
    if (mWide)
      for (int i = 0; i < 4; ++i) mCutoffW[i] = PrewarpStep(wc * kWideScale[i]);   // one pre-warp coefficient per stage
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
  double mK = 0.4;   // cached feedback gain (0.1 * 4.0); UpdateFeedback keeps it in sync with mRes/mWide
  bool mWide = false;
  double mCutoffW[4] = {};
  double mWideLeak = kWideLeak;   // T3 share in use (default = the calibration constant above)
  double mLeakState = 0.0;   // T3 one-pole branch state (wide mode only)
  double p0, p1, p2, p3, p32, p33, p34, mStageIn = 0.0;
  double mPrevIn = 0.0;    // previous input sample, for the linear interpolation between sub-steps
  bool   mHavePrev = false;
  double mHist[64] = {};   // ring of recent core outputs (the last kAaTaps of them are used)
  int mHistPos = 0;        // next write slot
  double q0 = 0.0, q1 = 0.0, q2 = 0.0, q3 = 0.0, mStageInPrev = 0.0;
};

} // namespace bss
