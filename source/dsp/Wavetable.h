// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
#pragma once
#include "GeleeWaves.h"

// Band-limited single-cycle wavetables for the BSSGroover oscillators.
//
// A table is the Fourier series of the waveform truncated at Nyquist (maxK harmonics, at most kMaxHarmonics), normalised to peak 1.
// Building one costs kTabN x maxK sin() calls — far too much for the audio thread — so all tables are built ONCE, in
// WavetableBank (a function-local static, created when the first BSSGrooverVoice is constructed, i.e. in the plugin constructor),
// and voices only keep a pointer to the table matching their note. The bank builds each waveform cumulatively
// (table for maxK = table for maxK-1 plus one harmonic), adding the terms in the same order as BuildWaveTable(),
// so both give bit-identical tables.

#include "SynthParams.h"
#include "WtTables.h"

#include <atomic>
#include <cmath>
#include <mutex>
#include <vector>

namespace bssgroover {

// The cap must never exceed kTabN/2 - 1: harmonic kTabN/2 is identically zero in the table and everything above it
// would fold back inside the table (aliasing) — hence the static_assert. With kTabN = 2048 the bank covers every note
// down to f0 ~ sr/2046 (~23 Hz at 48 kHz) with all harmonics up to Nyquist; there is no fixed audio-band ceiling.
inline constexpr int kTabN = 2048;   // power of two (mask arithmetic in TabRead)
inline constexpr int kMaxHarmonics = 1023;   // saw/square/triangle bank: harmonics up to Nyquist for f0 >= sr/2046
static_assert(kMaxHarmonics <= kTabN / 2 - 1, "kMaxHarmonics must stay below kTabN/2 (aliasing inside the table)");
inline constexpr int kWtMaxHarmonics = 512;  // wavetable sets (their top level): 16 kHz on a C1

// Number of harmonics below Nyquist for a fundamental (1..kMaxHarmonics).
inline int HarmonicsFor(double freq, double sr)
{
  const double f = freq > 1.0 ? freq : 1.0;
  long k = static_cast<long>(std::floor(0.5 * sr / f));
  if (k < 1) k = 1;
  if (k > kMaxHarmonics) k = kMaxHarmonics;
  return static_cast<int>(k);
}

// The imported original types take the harmonics of the original instead: a fixed number per pitch, at most 801, whatever
// the sample rate, so the top ones may fold back (measured on its raw output, tools/messwerkzeuge/synth1/abnahme/C1k.txt,
// switch points C1bounds.txt and C1detune.txt). Up to 1245 Hz they sit exactly
// on the notes 24, 27 .. 87 (C1tabsweep.txt); which side a tone exactly on such a note reads is TieHz of the voice. Each entry: below this frequency in Hz the table has this many harmonics; above the last, 1.
struct OriginalStep { double below; int harmonics; };
inline constexpr OriginalStep kOriginalSteps[] = {
  { 32.703195663, 801 }, { 38.890872965, 674 }, { 46.249302839, 566 }, { 55.000000000, 476 }, { 65.406391325, 400 }, { 77.781745931, 337 },
  { 92.498605678, 283 }, { 110.000000000, 238 }, { 130.812782650, 200 }, { 155.563491861, 168 }, { 184.997211356, 141 },
  { 220.000000000, 119 }, { 261.625565301, 100 }, { 311.126983722, 84 }, { 369.994422712, 70 }, { 440.000000000, 59 }, { 523.251130601, 50 },
  { 622.253967444, 42 }, { 739.988845423, 35 }, { 880.000000000, 29 }, { 1046.502261202, 25 }, { 1244.507934888, 21 }, { 1574.789, 17 },
  { 1696.614, 13 }, { 1837.391, 12 }, { 2004.847, 11 }, { 2205.326, 10 }, { 2449.791, 9 }, { 2756.159, 8 },
  { 3148.726, 7 }, { 3674.783, 6 }, { 4410.652, 5 }, { 5512.317, 4 }, { 7349.565, 3 }, { 11024.634, 2 },
};
inline int OriginalHarmonicsFor(double freq)
{
  int lo = 0, hi = static_cast<int>(sizeof(kOriginalSteps) / sizeof(kOriginalSteps[0]));
  while (lo < hi) { const int mid = (lo + hi) / 2; if (freq < kOriginalSteps[mid].below) hi = mid; else lo = mid + 1; }
  return lo < static_cast<int>(sizeof(kOriginalSteps) / sizeof(kOriginalSteps[0])) ? kOriginalSteps[lo].harmonics : 1;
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
// falls off where the built one is flat. Cubic interpolation keeps it flat (-0.08 dB at that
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

// The original reads its tables with two points.
inline double TabReadLinear(const std::vector<double>& tab, double phase)
{
  if (tab.empty()) return 0.0;
  const double idx = phase * kTabN;
  int i0 = static_cast<int>(idx);
  const double t = idx - (double)i0;
  i0 &= kTabN - 1;
  return tab[i0] + t * (tab[(i0 + 1) & (kTabN - 1)] - tab[i0]);
}

// A table of the bank. It is normalised to its peak; level is that peak relative to the one at kRefHarmonics, so that
// table x level keeps every harmonic at the same height whatever the number of harmonics.
struct WaveTab : std::vector<double> { double level = 1.0; Wave wave = kSine; };
inline constexpr int kRefHarmonics = 168;

// All tables, built once. For(w, freq, sr) returns a stable pointer (valid for the life of the program).
class WavetableBank
{
public:
  static const WavetableBank& Get() { static const WavetableBank bank; return bank; }

  const WaveTab* For(Wave w, double freq, double sr) const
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

  // The table of the same waveform with the harmonics the original has at this pitch.
  const WaveTab* Original(const WaveTab& tab, double freq) const
  {
    if (tab.wave == kSine) return &tab;
    const int k = OriginalHarmonicsFor(freq);
    return tab.wave == kSquare ? &mSquare[k] : (tab.wave == kTriangle ? &mTriangle[k] : &mSaw[k]);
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
  static void BuildSeries(Wave w, WaveTab (&out)[kMaxHarmonics + 1])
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
      out[k].assign(raw.begin(), raw.end());
      double peak = 0.0;
      for (int n = 0; n < kTabN; ++n) { const double a = std::fabs(out[k][n]); if (a > peak) peak = a; }
      if (peak > 1e-9) for (int n = 0; n < kTabN; ++n) out[k][n] /= peak;
      out[k].level = peak;
      out[k].wave = w;
    }
    const double ref = out[kRefHarmonics].level;
    for (int k = 1; k <= kMaxHarmonics; ++k) out[k].level /= ref;
  }

  WaveTab mSine;
  WaveTab mSaw[kMaxHarmonics + 1], mSquare[kMaxHarmonics + 1], mTriangle[kMaxHarmonics + 1];
};

// ───────────── Wavetable oscillator sets ─────────────
// kWtSets sets of morphing frames, each frame a harmonic spectrum (built additively, band-limited): tables exist at 18
// harmonic limits, two per octave, so a voice picks the largest limit that stays below Nyquist for its note.
// A set is built when it is first needed (Prepare), with a sine LUT. Sets 0..11 are defined here, the rest in WtTables.h.
inline constexpr int kWtLevels = 18;
inline constexpr int kWtLimits[kWtLevels] = { 1, 2, 3, 4, 6, 8, 12, 16, 24, 32, 48, 64, 96, 128, 192, 256, 384, kWtMaxHarmonics };

class WtBank
{
public:
  static const WtBank& Get() { static const WtBank b; return b; }
  static int LevelFor(double freq, double sr)
  {
    const int k = HarmonicsFor(freq, sr);
    int best = 0;
    for (int i = 0; i < kWtLevels; ++i) if (kWtLimits[i] <= k) best = i;
    return best;
  }
  static int FramesOf(int set) { return set < 6 ? 5 : (set < 11 ? 17 : (set == 11 ? 4 : 9)); }
  const float* Frame(int set, int frame, int level) const
  {
    set = set < 0 ? 0 : (set >= kWtSets ? kWtSets - 1 : set);
    frame = frame < 0 ? 0 : (frame >= FramesOf(set) ? FramesOf(set) - 1 : frame);
    level = level < 0 ? 0 : (level >= kWtLevels ? kWtLevels - 1 : level);
    const float* data = mReady[set].load(std::memory_order_acquire);
    if (!data) data = Prepare(set);
    return data + (static_cast<size_t>(frame) * kWtLevels + level) * kTabN;
  }
  // True once a set is built. Reading a set that is not ready builds it on the calling thread.
  bool Ready(int set) const { return set >= 0 && set < kWtSets && mReady[set].load(std::memory_order_acquire) != nullptr; }
  // Builds a set if necessary (blocks and allocates; not for the audio thread while it plays in real time).
  const float* Prepare(int set) const
  {
    set = set < 0 ? 0 : (set >= kWtSets ? kWtSets - 1 : set);
    std::lock_guard<std::mutex> lock(mBuildMutex);
    const float* done = mReady[set].load(std::memory_order_relaxed);
    if (done) return done;
    Build(set);
    mReady[set].store(mData[set].data(), std::memory_order_release);
    return mData[set].data();
  }
  // Morphing read: pos 0..1 over the frames, linear blend of the two neighbouring frames.
  double Read(int set, int level, double pos, double phase) const
  {
    pos = pos < 0.0 ? 0.0 : (pos > 1.0 ? 1.0 : pos);
    set = set < 0 ? 0 : (set >= kWtSets ? kWtSets - 1 : set);
    const int frames = FramesOf(set);
    const double fp = pos * (frames - 1);
    int f0 = static_cast<int>(fp); if (f0 >= frames - 1) f0 = frames - 2;
    const double fr = fp - f0;
    const float* a = Frame(set, f0, level); const float* b = Frame(set, f0 + 1, level);
    const double idx = phase * kTabN; int i0 = static_cast<int>(idx); const double t = idx - i0;
    const int m = (i0 - 1) & (kTabN - 1), i1 = (i0 + 1) & (kTabN - 1), i2 = (i0 + 2) & (kTabN - 1); i0 &= kTabN - 1;
    // Catmull-Rom, as TabRead: a linear read would lose the top harmonics of the tables
    auto cubic = [&](const float* v) { return v[i0] + 0.5 * t * (v[i1] - v[m] + t * (2.0 * v[m] - 5.0 * v[i0] + 4.0 * v[i1] - v[i2] + t * (3.0 * (v[i0] - v[i1]) + v[i2] - v[m]))); };
    const double va = cubic(a), vb = cubic(b);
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

  // Gelee: frames 0..2 are the waves of GeleeWaves.h (Additive Formants, Vocal B, Analog 2), 3: channel B (the sample).
  static double GeleeAmp(int f, int k)
  {
    if (f == 2) return k <= kGeleeCHarmonics ? kGeleeCSin[k - 1] : 0.0;
    if (f == 1 && k >= kGeleeAHiFirst) return k <= kGeleeAHiLast ? kGeleeAHiSin[k - kGeleeAHiFirst] : 0.0;
    if (f < 3) return k <= kGeleeHarmonics ? kGeleeSin[f][k - 1] : 0.0;
    return k <= kGeleeBHarmonics ? kGeleeBSin[k - 1] : 0.0;
  }
  static double GeleePeak(int f)
  {
    double peak = 0.0;
    for (int n = 0; n < kTabN; ++n)
    {
      double v = 0.0;
      for (int k = 1; k <= (f == 1 ? kGeleeAHiLast : f == 2 ? kGeleeCHarmonics : (f < 3 ? kGeleeHarmonics : kGeleeBHarmonics)); ++k)
      {
        const double p = 2.0 * 3.14159265358979323846 * k * n / kTabN;
        v += GeleeAmp(f, k) * std::sin(p) + AmpCos(11, f, k) * std::cos(p);
      }
      peak = std::max(peak, std::fabs(v));
    }
    return peak;
  }
  static double AmpCos(int set, int f, int k)
  {
    if (set != 11) return 0.0;
    if (f == 2) return k <= kGeleeCHarmonics ? kGeleeCCos[k - 1] : 0.0;
    if (f == 1 && k >= kGeleeAHiFirst) return k <= kGeleeAHiLast ? kGeleeAHiCos[k - kGeleeAHiFirst] : 0.0;
    if (f < 3) return k <= kGeleeHarmonics ? kGeleeCos[f][k - 1] : 0.0;
    return k <= kGeleeBHarmonics ? kGeleeBCos[k - 1] : 0.0;
  }

  // amplitude of harmonic k (1..kWtMaxHarmonics) for the given set / frame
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
      case 6:   // PWM: a pulse narrowing from square to a thin needle
      {
        const double x = f / 16.0;
        return std::fabs(std::sin(kPi * kk * (0.5 - 0.44 * x))) / kk;
      }
      case 7:   // Choir: three formants gliding from "o" over "a" to "u"
      {
        const double x = f / 16.0, a = std::sin(kPi * x);
        return std::pow(kk, -1.1) * (0.08 + 2.5 * Gauss(kk, 3.0 + 2.0 * a - 0.5 * x, 1.0) + 1.8 * Gauss(kk, 5.0 + 4.0 * a - x, 1.4)
                                     + 0.9 * Gauss(kk, 14.0 + 4.0 * a - 3.0 * x, 2.5));
      }
      case 8:   // Strings: saw with body resonances, the bow opening the top
      {
        const double x = f / 16.0, roll = kk / (8.0 + 120.0 * x * x);
        return (0.7 + 1.2 * Gauss(kk, 3.0 + 4.0 * x, 1.5) + 0.9 * Gauss(kk, 14.0 - 6.0 * x, 3.0) + 0.6 * Gauss(kk, 25.0 + 20.0 * x, 8.0))
               / (kk * (1.0 + roll * roll));
      }
      case 9:   // Glass: the fundamental and three narrow partial groups drifting apart
      {
        const double x = f / 16.0;
        if (k == 1) return 1.0;
        return 0.6 * Gauss(kk, 7.0 + 10.0 * x, 0.6) + 0.45 * Gauss(kk, 16.0 + 22.0 * x, 0.7) + 0.3 * Gauss(kk, 29.0 + 36.0 * x, 0.9);
      }
      case 10:  // Haze: every harmonic swells and fades at its own pace
      {
        const double x = f / 16.0, c = 0.5 + 0.5 * std::cos(kk * 2.4 + x * (3.0 + (k % 7) * 1.3));
        return std::pow(kk, -1.2) * (0.15 + 0.85 * c * c);
      }
      case 11: return GeleeAmp(f, k);
      default:  // FM: sine with a rising modulation index (Bessel spectrum)
        if (k > 48) return 0.0;   // nothing left up there, and the numeric integral of Bessel() would alias
        return std::fabs(Bessel(k, 0.0 + 1.6 * f)) * (k == 1 || f > 0 ? 1.0 : 0.0) + (f == 0 && k == 1 ? 1.0 : 0.0);
    }
  }

  WtBank()
  {
    for (int n = 0; n < kTabN; ++n) mSin[n] = std::sin(2.0 * kPi * n / kTabN);
    for (auto& r : mReady) r.store(nullptr, std::memory_order_relaxed);
  }

  void Build(int s) const
  {
    std::vector<float>& data = mData[s];
    data.assign(static_cast<size_t>(FramesOf(s)) * kWtLevels * kTabN, 0.0f);
    wt::Spectrum spectrum;
    for (int f = 0; f < FramesOf(s); ++f)
    {
      const bool formula = s >= kWtFirstFormulaSet;
      if (formula) wt::FormulaSpectrum(s, f / static_cast<double>(FramesOf(s) - 1), spectrum);
      std::vector<double> acc(kTabN, 0.0);
      int lvl = 0;
      for (int k = 1; k <= kWtMaxHarmonics; ++k)
      {
        const double a = formula ? spectrum.s[k] : Amp(s, f, k);
        if (a != 0.0) for (int n = 0; n < kTabN; ++n) acc[n] += a * mSin[(k * n) & (kTabN - 1)];
        const double b = formula ? spectrum.c[k] : AmpCos(s, f, k);
        if (b != 0.0) for (int n = 0; n < kTabN; ++n) acc[n] += b * mSin[(k * n + kTabN / 4) & (kTabN - 1)];
        if (lvl < kWtLevels && k == kWtLimits[lvl])
        {
          double peak = 0.0; for (int n = 0; n < kTabN; ++n) peak = std::max(peak, std::fabs(acc[n]));
          // the Gelee frames are fixed waves: every level keeps the scale of the full wave (peak of the amplitudes as given)
          if (s == 11) peak = f == 1 ? 0.9977206 : f == 2 ? 1.0 : GeleePeak(f);   // fixed for the two long waves, so that the preset levels stay as they are
          float* dst = data.data() + (static_cast<size_t>(f) * kWtLevels + lvl) * kTabN;
          const double dc = (s == 11 && f == 3) ? kGeleeBDc : 0.0;   // channel B of Gelee has a mean, the others none
          if (peak > 1e-9) for (int n = 0; n < kTabN; ++n) dst[n] = static_cast<float>((acc[n] + dc) / peak);
          ++lvl;
        }
      }
      // the second wave of A and wave C of Gelee alias on purpose: every note reads the full table
      if (s == 11 && (f == 1 || f == 2))
      {
        float* all = data.data() + static_cast<size_t>(f) * kWtLevels * kTabN;
        for (int l = 0; l + 1 < kWtLevels; ++l) std::copy(all + (kWtLevels - 1) * kTabN, all + kWtLevels * kTabN, all + l * kTabN);
      }
    }
  }

  double mSin[kTabN];
  mutable std::mutex mBuildMutex;
  mutable std::vector<float> mData[kWtSets];          // float keeps the frames at half the memory
  mutable std::atomic<const float*> mReady[kWtSets];   // set once a set is complete
};

} // namespace bssgroover
