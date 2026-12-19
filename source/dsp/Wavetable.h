// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
#pragma once

// Band-limited single-cycle wavetables for the BSS oscillators.
//
// A table is the Fourier series of the waveform truncated at Nyquist (maxK harmonics, at most kMaxHarmonics), normalised to peak 1.
// Building one costs kTabN x maxK sin() calls — far too much for the audio thread — so all tables are built ONCE, in
// WavetableBank (a function-local static, created when the first BssVoice is constructed, i.e. in the plugin constructor),
// and voices only keep a pointer to the table matching their note. The bank builds each waveform cumulatively
// (table for maxK = table for maxK-1 plus one harmonic), adding the terms in the same order as BuildWaveTable(),
// so both give bit-identical tables.

#include "SynthParams.h"

#include <cmath>
#include <vector>

namespace bss {

// The cap must never exceed kTabN/2 - 1: harmonic kTabN/2 is identically zero in the table and everything above it
// would fold back inside the table (aliasing) — hence the static_assert. With kTabN = 2048 the bank covers every note
// down to f0 ~ sr/2046 (~23 Hz at 48 kHz) with all harmonics up to Nyquist; there is no fixed audio-band ceiling.
inline constexpr int kTabN = 2048;   // power of two (mask arithmetic in TabRead)
inline constexpr int kMaxHarmonics = 1023;   // saw/square/triangle bank: harmonics up to Nyquist for f0 >= sr/2046
static_assert(kMaxHarmonics <= kTabN / 2 - 1, "kMaxHarmonics must stay below kTabN/2 (aliasing inside the table)");
inline constexpr int kWtMaxHarmonics = 96;  // wavetable sets stay at 96 (their top level)

// Number of harmonics below Nyquist for a fundamental (1..kMaxHarmonics).
inline int HarmonicsFor(double freq, double sr)
{
  const double f = freq > 1.0 ? freq : 1.0;
  long k = static_cast<long>(std::floor(0.5 * sr / f));
  if (k < 1) k = 1;
  if (k > kMaxHarmonics) k = kMaxHarmonics;
  return static_cast<int>(k);
}

// Reference builder (one table, computed directly). Kept for tests and as the specification of the bank.
inline void BuildWaveTable(Wave w, double freq, double sr, std::vector<double>& tab)
{
  const long maxK = HarmonicsFor(freq, sr);
  tab.assign(kTabN, 0.0);
  if (w == kSine)
  {
    for (int n = 0; n < kTabN; ++n) tab[n] = std::sin(2.0 * kPi * n / kTabN);
    return;
  }
  for (int n = 0; n < kTabN; ++n)
  {
    const double ph = 2.0 * kPi * n / kTabN;
    double v = 0.0;
    for (long k = 1; k <= maxK; ++k)
    {
      double amp = 0.0, sign = 1.0;
      if (w == kSaw || w == kPulse)
        amp = 1.0 / (double)k;   // all harmonics, 1/k (kPulse: two of these, offset in phase)
      else if (w == kSquare && (k & 1))
        amp = 1.0 / (double)k;   // odd harmonics, 1/k
      else if (w == kTriangle && (k & 1))
      {
        amp = 1.0 / ((double)k * (double)k);   // odd harmonics, 1/k^2
        sign = (((k - 1) / 2) & 1) ? -1.0 : 1.0;
      }
      else
        continue;
      v += sign * amp * std::sin((double)k * ph);
    }
    tab[n] = v;
  }
  double peak = 0.0;
  for (int n = 0; n < kTabN; ++n) { const double a = std::fabs(tab[n]); if (a > peak) peak = a; }
  if (peak > 1e-9) for (int n = 0; n < kTabN; ++n) tab[n] /= peak;
}

// Cubic (Catmull-Rom) read-out of the tables. Linear two-point interpolation tilts every harmonic k of a
// table by sinc^2(k/kTabN) — about -0.64 dB at harmonic 305 (~10 kHz on a C1) — so the played spectrum
// falls off where the built one is flat. Cubic interpolation keeps it flat (measured: -0.08 dB at that
// harmonic, <= -0.22 dB up to ~13 kHz); the tables themselves stay exactly as built.
inline double TabRead(const std::vector<double>& tab, double phase)
{
  if (tab.empty()) return 0.0;
  double idx = phase * kTabN;
  int i0 = static_cast<int>(idx);
  if (i0 >= kTabN) i0 -= kTabN;
  const double t = idx - (double)i0;
  const double ym = tab[(i0 + kTabN - 1) & (kTabN - 1)];
  const double y0 = tab[i0];
  const double y1 = tab[(i0 + 1) & (kTabN - 1)];
  const double y2 = tab[(i0 + 2) & (kTabN - 1)];
  return 0.5 * ((2.0 * y0) + (-ym + y1) * t
                + (2.0 * ym - 5.0 * y0 + 4.0 * y1 - y2) * t * t
                + (-ym + 3.0 * y0 - 3.0 * y1 + y2) * t * t * t);
}

// All tables, built once. For(w, freq, sr) returns a stable pointer (valid for the life of the program).
class WavetableBank
{
public:
  static const WavetableBank& Get() { static const WavetableBank bank; return bank; }

  const std::vector<double>* For(Wave w, double freq, double sr) const
  {
    if (w == kSine) return &mSine;
    const int k = HarmonicsFor(freq, sr);
    switch (w)
    {
      case kSquare:   return &mSquare[k];
      case kTriangle: return &mTriangle[k];
      default:        return &mSaw[k];   // kSaw and kPulse (pulse = two phase-offset saws)
    }
  }

private:
  WavetableBank()
  {
    BuildWaveTable(kSine, 1.0, 44100.0, mSine);
    BuildSeries(kSaw, mSaw);
    BuildSeries(kSquare, mSquare);
    BuildSeries(kTriangle, mTriangle);
  }

  // out[k] = normalised table with k harmonics (index 0 unused). Cumulative: same additions, same order as BuildWaveTable.
  static void BuildSeries(Wave w, std::vector<double> (&out)[kMaxHarmonics + 1])
  {
    std::vector<double> raw(kTabN, 0.0);
    out[0].assign(kTabN, 0.0);
    for (int k = 1; k <= kMaxHarmonics; ++k)
    {
      double amp = 0.0, sign = 1.0;
      bool has = true;
      if (w == kSaw) amp = 1.0 / (double)k;
      else if (w == kSquare && (k & 1)) amp = 1.0 / (double)k;
      else if (w == kTriangle && (k & 1)) { amp = 1.0 / ((double)k * (double)k); sign = (((k - 1) / 2) & 1) ? -1.0 : 1.0; }
      else has = false;
      if (has)
        for (int n = 0; n < kTabN; ++n)
        {
          const double ph = 2.0 * kPi * n / kTabN;
          raw[n] += sign * amp * std::sin((double)k * ph);
        }
      out[k] = raw;
      double peak = 0.0;
      for (int n = 0; n < kTabN; ++n) { const double a = std::fabs(out[k][n]); if (a > peak) peak = a; }
      if (peak > 1e-9) for (int n = 0; n < kTabN; ++n) out[k][n] /= peak;
    }
  }

  std::vector<double> mSine;
  std::vector<double> mSaw[kMaxHarmonics + 1], mSquare[kMaxHarmonics + 1], mTriangle[kMaxHarmonics + 1];
};

// ───────────── Wavetable oscillator sets ─────────────
// Six sets x 5 frames, each frame a harmonic spectrum (built additively, band-limited): tables exist at 8 harmonic limits
// (1,2,4,8,16,32,64,96) so a voice picks the largest limit that stays below Nyquist for its note. Built once, with a sine LUT.
inline constexpr int kWtSets = 6;
inline constexpr int kWtFrames = 5;
inline constexpr int kWtLevels = 8;

class WtBank
{
public:
  static const WtBank& Get() { static const WtBank b; return b; }
  static int LevelFor(double freq, double sr)
  {
    static const int lv[kWtLevels] = { 1, 2, 4, 8, 16, 32, 64, 96 };
    const int k = HarmonicsFor(freq, sr);
    int best = 0;
    for (int i = 0; i < kWtLevels; ++i) if (lv[i] <= k) best = i;
    return best;
  }
  const double* Frame(int set, int frame, int level) const
  {
    set = set < 0 ? 0 : (set >= kWtSets ? kWtSets - 1 : set);
    frame = frame < 0 ? 0 : (frame >= kWtFrames ? kWtFrames - 1 : frame);
    level = level < 0 ? 0 : (level >= kWtLevels ? kWtLevels - 1 : level);
    return mData.data() + ((static_cast<size_t>(set) * kWtFrames + frame) * kWtLevels + level) * kTabN;
  }
  // Morphing read: pos 0..1 over the frames, linear blend of the two neighbouring frames.
  double Read(int set, int level, double pos, double phase) const
  {
    pos = pos < 0.0 ? 0.0 : (pos > 1.0 ? 1.0 : pos);
    const double fp = pos * (kWtFrames - 1);
    int f0 = static_cast<int>(fp); if (f0 >= kWtFrames - 1) f0 = kWtFrames - 2;
    const double fr = fp - f0;
    const double* a = Frame(set, f0, level); const double* b = Frame(set, f0 + 1, level);
    double idx = phase * kTabN; int i0 = static_cast<int>(idx); if (i0 >= kTabN) i0 -= kTabN;
    const double t = idx - i0; const int i1 = (i0 + 1) & (kTabN - 1);
    const double va = a[i0] * (1.0 - t) + a[i1] * t, vb = b[i0] * (1.0 - t) + b[i1] * t;
    return va * (1.0 - fr) + vb * fr;
  }

private:
  static double Bessel(int k, double x)   // J_k(x) by numeric integration (only used at build time)
  {
    double s = 0.0; const int N = 96;
    for (int i = 0; i < N; ++i) { const double t = kPi * (i + 0.5) / N; s += std::cos(k * t - x * std::sin(t)); }
    return s / N;
  }
  static double Gauss(double k, double c, double w) { const double d = (k - c) / w; return std::exp(-d * d); }

  // amplitude of harmonic k (1..96) for the given set / frame
  static double Amp(int set, int f, int k)
  {
    const double kk = static_cast<double>(k);
    switch (set)
    {
      case 0:   // Monster: saw -> formant-boosted saw -> hollow (odd) -> comb -> bright/harsh
      {
        static const double c[5] = { 0, 4, 0, 0, 0 };
        if (f == 0) return 1.0 / kk;
        if (f == 1) return (1.0 / kk) * (1.0 + 4.0 * Gauss(kk, 5.0, 2.0));
        if (f == 2) return (k & 1) ? 1.0 / kk : 0.0;
        if (f == 3) return (k % 3 == 1) ? 1.0 / std::sqrt(kk) : 0.05 / kk;
        (void)c; return 1.0 / std::sqrt(kk);
      }
      case 1:   // Drift: a resonance peak that travels up the spectrum
      {
        static const double c[5] = { 2.0, 4.0, 7.0, 11.0, 17.0 };
        return (1.0 / kk) * (0.4 + 4.5 * Gauss(kk, c[f], 1.5 + 0.25 * f));
      }
      case 2:   // Vocal: rough formant shapes A E I O U
      {
        static const double p1[5] = { 4, 3, 2, 3, 2 }, p2[5] = { 9, 12, 15, 6, 4 };
        return (1.0 / kk) * (0.15 + 3.0 * Gauss(kk, p1[f], 1.2) + 2.0 * Gauss(kk, p2[f], 1.6));
      }
      case 3:   // Bells: sparse Fibonacci-like partials, moving from soft to glassy
      {
        static const int fib[8] = { 1, 2, 3, 5, 8, 13, 21, 34 };
        double a = 0.0; for (int i = 0; i < 8; ++i) if (k == fib[i]) a = std::pow(0.82 - 0.06 * f, (double)i) * (1.0 + 0.25 * f);
        return a;
      }
      case 4:   // Organ: drawbar registrations
      {
        static const double reg[5][6] = { { 1, 0, 0, 0, 0, 0 }, { 1, 1, 0, 0, 0, 0 }, { 1, 0.8, 0.6, 0, 0, 0 }, { 1, 0.7, 0.8, 0.9, 0, 0 }, { 1, 0.9, 0.8, 0.7, 0.6, 0.5 } };
        static const int hk[6] = { 1, 2, 3, 4, 6, 8 };
        for (int i = 0; i < 6; ++i) if (k == hk[i]) return reg[f][i];
        return 0.0;
      }
      default:  // FM: sine with a rising modulation index (Bessel spectrum)
        return std::fabs(Bessel(k, 0.0 + 1.6 * f)) * (k == 1 || f > 0 ? 1.0 : 0.0) + (f == 0 && k == 1 ? 1.0 : 0.0);
    }
  }

  WtBank()
  {
    static const int lv[kWtLevels] = { 1, 2, 4, 8, 16, 32, 64, 96 };
    mData.assign(static_cast<size_t>(kWtSets) * kWtFrames * kWtLevels * kTabN, 0.0);
    std::vector<double> sinT(kTabN);
    for (int n = 0; n < kTabN; ++n) sinT[n] = std::sin(2.0 * kPi * n / kTabN);
    for (int s = 0; s < kWtSets; ++s)
      for (int f = 0; f < kWtFrames; ++f)
      {
        std::vector<double> acc(kTabN, 0.0);
        int lvl = 0;
        for (int k = 1; k <= kWtMaxHarmonics; ++k)
        {
          const double a = Amp(s, f, k);
          if (a != 0.0) for (int n = 0; n < kTabN; ++n) acc[n] += a * sinT[(k * n) & (kTabN - 1)];
          if (lvl < kWtLevels && k == lv[lvl])
          {
            double peak = 0.0; for (int n = 0; n < kTabN; ++n) peak = std::max(peak, std::fabs(acc[n]));
            double* dst = mData.data() + ((static_cast<size_t>(s) * kWtFrames + f) * kWtLevels + lvl) * kTabN;
            if (peak > 1e-9) for (int n = 0; n < kTabN; ++n) dst[n] = acc[n] / peak;
            ++lvl;
          }
        }
      }
  }

  std::vector<double> mData;
};

} // namespace bss
