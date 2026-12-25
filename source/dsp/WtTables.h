// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
#pragma once

// Spectra of the formula wavetables (sets kWtFirstFormulaSet .. kWtSets - 1). A table is described either by its
// harmonics directly or by one cycle in the time domain, which is analysed with an FFT. x (0..1) is the morph position.

#include <cmath>
#include <complex>
#include <cstdint>
#include <utility>
#include <vector>

namespace bss {
namespace wt {

inline constexpr int kHarmonics = 512;
inline constexpr double kTau = 6.28318530717958647692;

struct Spectrum
{
  double s[kHarmonics + 1] = {};   // sine amplitude of harmonic k
  double c[kHarmonics + 1] = {};   // cosine amplitude of harmonic k
};

inline double Bump(double k, double centre, double width) { const double d = (k - centre) / width; return std::exp(-d * d); }

// Repeatable pseudo random number 0..1 for (index, seed).
inline double Rnd(int i, int seed)
{
  uint32_t h = static_cast<uint32_t>(i) * 0x9E3779B1u ^ static_cast<uint32_t>(seed) * 0x85EBCA77u;
  h ^= h >> 16; h *= 0x7FEB352Du; h ^= h >> 15; h *= 0x846CA68Bu; h ^= h >> 16;
  return h / 4294967296.0;
}

inline double Frac(double v) { return v - std::floor(v); }
inline double SawAt(double t) { return 1.0 - 2.0 * Frac(t); }
inline double SquareAt(double t) { return Frac(t) < 0.5 ? 1.0 : -1.0; }
inline double TriAt(double t) { const double p = Frac(t + 0.25); return p < 0.5 ? 4.0 * p - 1.0 : 3.0 - 4.0 * p; }
inline double SineAt(double t) { return std::sin(kTau * t); }

// Fills the spectrum from one cycle wave(t), t in [0,1).
template <class F> void Analyse(F wave, Spectrum& out)
{
  constexpr int N = 8192;
  std::vector<std::complex<double>> a(N);
  for (int n = 0; n < N; ++n) a[n] = wave(static_cast<double>(n) / N);
  for (int i = 1, j = 0; i < N; ++i)
  {
    int bit = N >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) std::swap(a[i], a[j]);
  }
  for (int len = 2; len <= N; len <<= 1)
  {
    const std::complex<double> step(std::cos(kTau / len), -std::sin(kTau / len));
    for (int i = 0; i < N; i += len)
    {
      std::complex<double> w(1.0, 0.0);
      for (int j = 0; j < len / 2; ++j)
      {
        const std::complex<double> u = a[i + j], v = a[i + j + len / 2] * w;
        a[i + j] = u + v;
        a[i + j + len / 2] = u - v;
        w *= step;
      }
    }
  }
  for (int k = 1; k <= kHarmonics; ++k)
  {
    const double s = -2.0 * a[k].imag() / N, c = 2.0 * a[k].real() / N;
    out.s[k] = std::fabs(s) > 1e-9 ? s : 0.0;
    out.c[k] = std::fabs(c) > 1e-9 ? c : 0.0;
  }
}

// Sine amplitudes from amp(k).
template <class F> void Harmonics(F amp, Spectrum& out)
{
  for (int k = 1; k <= kHarmonics; ++k) out.s[k] = amp(k);
}

// Sine partials at the given harmonics.
template <int N, class F> void Partials(const int (&at)[N], F amp, Spectrum& out)
{
  for (int i = 0; i < N; ++i) out.s[at[i]] += amp(i);
}

inline void FormulaSpectrum(int set, double x, Spectrum& out)
{
  out = Spectrum();
  switch (set)
  {
    // ----- Basics
    case 12:   // Shapes: sine - triangle - saw - square - narrow pulse
      Analyse([x](double t) {
        auto shape = [t](int i) { return i == 0 ? SineAt(t) : i == 1 ? TriAt(t) : i == 2 ? SawAt(t) : i == 3 ? SquareAt(t) : (Frac(t) < 0.12 ? 1.0 : -0.136); };
        const double p = x * 4.0; const int i = p >= 4.0 ? 3 : static_cast<int>(p); const double f = p - i;
        return shape(i) * (1.0 - f) + shape(i + 1) * f;
      }, out);
      break;
    case 13:   // Saw Open: a saw behind a steep low pass that opens
      Harmonics([x](int k) { const double r = k / std::pow(2.0, 9.0 * x); return 1.0 / (k * (1.0 + r * r * r * r)); }, out);
      break;
    case 14:   // Square Open
      Harmonics([x](int k) { const double r = k / std::pow(2.0, 9.0 * x); return (k & 1) ? 1.0 / (k * (1.0 + r * r * r * r)) : 0.0; }, out);
      break;
    case 15:   // Reso Sweep: a saw through a resonant low pass
      Harmonics([x](int k) {
        const double r = k / std::pow(2.0, 0.5 + 6.5 * x), re = 1.0 - r * r, im = r / 8.0;
        return 1.0 / (k * std::sqrt(re * re + im * im));
      }, out);
      break;
    case 16:   // Fold: a sine folded back onto itself
      Analyse([x](double t) { return std::sin(0.25 * kTau * (1.0 + 5.0 * x) * SineAt(t)); }, out);
      break;
    case 17:   // Drive: sine and octave into a soft clipper
      Analyse([x](double t) { return std::tanh((0.3 + 12.0 * x) * (SineAt(t) + 0.6 * x * std::cos(2.0 * kTau * t))); }, out);
      break;
    // ----- Harmonics
    case 18:   // Odd Stack: ever more odd harmonics at nearly equal level
      Harmonics([x](int k) { const double n = 3.0 + 40.0 * x; return (k & 1) && k <= n ? 1.0 / std::sqrt(std::sqrt(static_cast<double>(k))) : 0.0; }, out);
      break;
    case 19:   // Even Stack
      Harmonics([x](int k) { const double n = 2.0 + 40.0 * x; return k == 1 ? 1.0 : (!(k & 1) && k <= n ? 2.0 / k + 0.15 : 0.0); }, out);
      break;
    case 20:   // Octaves
    {
      static const int at[10] = { 1, 2, 4, 8, 16, 32, 64, 128, 256, 512 };
      Partials(at, [x](int i) { return std::pow(0.3 + 0.68 * x, static_cast<double>(i)); }, out);
      break;
    }
    case 21:   // Fifths: the octaves give way to the fifths above them
    {
      static const int oct[7] = { 1, 2, 4, 8, 16, 32, 64 }, fifth[7] = { 3, 6, 12, 24, 48, 96, 192 };
      Partials(oct, [x](int i) { return (i == 0 ? 1.0 : 1.0 - 0.9 * x) * std::pow(0.7, static_cast<double>(i)); }, out);
      Partials(fifth, [x](int i) { return (0.15 + 0.85 * x) * std::pow(0.7, static_cast<double>(i)); }, out);
      break;
    }
    case 22:   // Primes
      Harmonics([x](int k) {
        if (k > 1) for (int d = 2; d * d <= k; ++d) if (k % d == 0) return 0.0;
        return std::pow(static_cast<double>(k), -(1.3 - 0.9 * x));
      }, out);
      break;
    case 23:   // Comb
      Harmonics([x](int k) { const double m = 0.5 + 0.5 * std::cos(kTau * k / (2.0 + 9.0 * x)); return m * m * m / std::pow(static_cast<double>(k), 0.8) + (k == 1 ? 0.3 : 0.0); }, out);
      break;
    case 24:   // Buzz: the lowest harmonics all at the same level
      Harmonics([x](int k) { const double n = std::pow(2.0, 1.0 + 5.0 * x); return k <= n ? 1.0 : (k < n + 1.0 ? n + 1.0 - k : 0.0); }, out);
      break;
    // ----- Pulse
    case 25:   // Sine Gap: one sine cycle squeezed into the start of the period
      Analyse([x](double t) { const double w = 1.0 - 0.9 * x; return t < w ? SineAt(t / w) : 0.0; }, out);
      break;
    case 26:   // Double Pulse: the second pulse moves away from the first
      Analyse([x](double t) { const double p = 0.14 + 0.62 * x; return (t < 0.08 || (t >= p && t < p + 0.08)) ? 1.0 : 0.0; }, out);
      break;
    case 27:   // Stairs: a stepped saw gaining steps
      Analyse([x](double t) { const double n = std::floor(3.0 + 13.0 * x + 0.5); return 1.0 - 2.0 * std::floor(t * n) / (n - 1.0); }, out);
      break;
    case 28:   // Sync Saw
      Analyse([x](double t) { return SawAt(t * (1.0 + 4.7 * x)); }, out);
      break;
    case 29:   // Sync Square
      Analyse([x](double t) { return SquareAt(t * (1.1 + 4.6 * x)); }, out);
      break;
    case 30:   // Pulse Train: a burst of pulses in the first half
      Analyse([x](double t) { return t < 0.5 ? SquareAt(t * 2.0 * (1.0 + 11.0 * x)) : 0.0; }, out);
      break;
    // ----- Organ
    case 31:   // Tonewheel: from the dark drawbars to the bright ones
    {
      static const int at[9] = { 1, 2, 3, 4, 6, 8, 10, 12, 16 };
      Partials(at, [x](int i) { const double d = i / 8.0 - x; return (i == 0 ? 0.8 : 0.0) + std::exp(-d * d * 14.0); }, out);
      break;
    }
    case 32:   // Pipe: stopped pipe to open principal
      Harmonics([x](int k) {
        const double r = k / 14.0;
        return ((k & 1) ? 1.0 : x) * std::pow(static_cast<double>(k), -(2.4 - 1.5 * x)) / (1.0 + r * r * r * r);
      }, out);
      break;
    case 33:   // Reed: a narrow band of strong harmonics above the fundamental
      Harmonics([x](int k) { return (k == 1 ? 0.7 : 0.0) + (0.08 / std::sqrt(static_cast<double>(k)) + 0.5 * Bump(k, 7.0 + 12.0 * x, 4.0)) * (k <= 48 ? 1.0 : 0.0); }, out);
      break;
    case 34:   // Mixture: a flute with high ranks coming in
    {
      static const int at[8] = { 1, 8, 12, 16, 24, 32, 48, 64 };
      Partials(at, [x](int i) { return i == 0 ? 1.0 : 0.55 * std::max(0.0, std::min(1.0, x * 8.0 - (i - 1))) + 0.04; }, out);
      break;
    }
    // ----- Formant
    case 35:   // Talk: the vowels a - e - i - o - u of a low voice
    {
      static const double f[5][3] = { { 6.6, 10, 22 }, { 4.8, 17, 22.5 }, { 2.5, 21, 27 }, { 5, 7.6, 22 }, { 2.7, 8, 20 } };
      const double p = x * 4.0; const int i = p >= 4.0 ? 3 : static_cast<int>(p); const double m = p - i;
      double c[3]; for (int n = 0; n < 3; ++n) c[n] = f[i][n] * (1.0 - m) + f[i + 1][n] * m;
      Harmonics([&c](int k) { return (0.02 + Bump(k, c[0], 1.1) + 0.7 * Bump(k, c[1], 1.6) + 0.4 * Bump(k, c[2], 2.5)) / std::pow(static_cast<double>(k), 0.6); }, out);
      break;
    }
    case 36:   // Nasal
      Harmonics([x](int k) {
        const double hole = 1.0 - 0.95 * Bump(k, 8.0 + 6.0 * x, 3.0);
        return (1.0 / k + 0.5 * Bump(k, 3.0, 0.8) + 0.22 * Bump(k, 20.0 + 14.0 * x, 4.0)) * hole;
      }, out);
      break;
    case 37:   // Overtone: a drone with one whistling harmonic climbing
      Harmonics([x](int k) { return 1.0 / (static_cast<double>(k) * k) + 0.6 * Bump(k, 6.0 + 12.0 * x, 0.55) + (k <= 3 ? 0.25 / k : 0.0); }, out);
      break;
    case 38:   // Growl: two low formants moving against each other
      Harmonics([x](int k) {
        const double r = k / 24.0;
        return (0.05 / k + Bump(k, 2.0 + 6.0 * x, 1.0) + 0.8 * Bump(k, 12.0 - 6.0 * x, 1.0)) / (1.0 + r * r * r * r);
      }, out);
      break;
    // ----- Strings
    case 39:   // Cello
      Harmonics([x](int k) {
        const double r = k / (8.0 + 40.0 * x);
        return (0.5 + 1.6 * Bump(k, 2.0, 0.8) + 1.2 * Bump(k, 5.0, 1.0) + 0.9 * Bump(k, 9.0, 1.5)) / (k * (1.0 + r * r));
      }, out);
      break;
    case 40:   // Violin: the bow moves from the fingerboard to the bridge
      Harmonics([x](int k) {
        const double bow = std::fabs(std::sin(0.5 * kTau * k * (0.22 - 0.18 * x))), r = k / 40.0;
        return (0.1 + bow) * (0.6 + 1.5 * Bump(k, 3.0, 1.0) + 2.2 * Bump(k, 12.0, 3.0) + 1.5 * Bump(k, 28.0, 6.0)) / (k * (1.0 + r * r * r * r));
      }, out);
      break;
    case 41:   // Pluck: a string plucked in the middle, then ever closer to the end
      Harmonics([x](int k) { const double p = 0.5 - 0.47 * x; return std::sin(0.5 * kTau * k * p) / (static_cast<double>(k) * k); }, out);
      break;
    case 42:   // Clav
      Harmonics([x](int k) {
        const double r = k / (10.0 + 110.0 * x);
        return std::sin(0.5 * kTau * k * 0.13) / (std::pow(static_cast<double>(k), 0.55) * (1.0 + r * r));
      }, out);
      break;
    case 43:   // Hammer: a struck string without its seventh harmonics, brighter with the blow
      Harmonics([x](int k) { return (k % 7 == 0 ? 0.0 : 1.0) * std::exp(-k / (2.0 + 30.0 * x)) / std::sqrt(static_cast<double>(k)); }, out);
      break;
    // ----- Bell / Metal (partials rounded to harmonics)
    case 44:   // Tubular
    {
      static const int at[8] = { 1, 4, 9, 16, 25, 36, 49, 64 };
      Partials(at, [x](int i) { return std::exp(-std::fabs(i - 1.0 - 4.0 * x) * 0.7); }, out);
      break;
    }
    case 45:   // Gamelan
    {
      static const int at[7] = { 1, 3, 7, 11, 18, 29, 47 };
      Partials(at, [x](int i) { return i == 0 ? 1.0 : std::pow(0.45 + 0.5 * x, i - 1.0) * (0.5 + 0.5 * Rnd(i, 45)); }, out);
      break;
    }
    case 46:   // Chime
    {
      static const int at[8] = { 1, 7, 12, 19, 27, 41, 58, 83 };
      Partials(at, [x](int i) { return i == 0 ? 0.9 - 0.7 * x : std::exp(-std::fabs(i - 1.0 - 6.0 * x) * 0.45) * 0.7; }, out);
      break;
    }
    case 47:   // Mallet
    {
      static const int at[5] = { 1, 4, 10, 20, 35 };
      Partials(at, [x](int i) { static const double a[5] = { 1.0, 0.55, 0.3, 0.15, 0.08 }; return i == 0 ? 1.0 : a[i] * (0.15 + 1.7 * x); }, out);
      break;
    }
    case 48:   // Anvil: a dense cluster of high partials
      Harmonics([x](int k) {
        if (k == 1) return 0.35;
        return Rnd(k, 48) < 0.45 ? Bump(k, 23.0 + 50.0 * x, 14.0 + 10.0 * x) * (0.3 + 0.7 * Rnd(k, 49)) : 0.0;
      }, out);
      break;
    // ----- FM
    case 49:   // FM 1:2
      Analyse([x](double t) { return std::sin(kTau * t + 7.0 * x * SineAt(2.0 * t)); }, out);
      break;
    case 50:   // FM 1:3
      Analyse([x](double t) { return std::sin(kTau * t + 0.3 + 6.0 * x * SineAt(3.0 * t)); }, out);
      break;
    case 51:   // FM 1:7
      Analyse([x](double t) { return std::sin(kTau * t + 0.1 + 4.0 * x * SineAt(7.0 * t)); }, out);
      break;
    case 52:   // FM Stack: two modulators in a row
      Analyse([x](double t) { return std::sin(kTau * t + (0.5 + 3.0 * x) * std::sin(kTau * 3.0 * t + 3.5 * x * SineAt(5.0 * t))); }, out);
      break;
    case 53:   // FM Ratio: the modulator climbs through the ratios 1 to 9
      Analyse([x](double t) {
        const double p = 1.0 + 8.0 * x; const int i = p >= 9.0 ? 8 : static_cast<int>(p); const double m = p - i;
        return std::sin(kTau * t + 2.4 * SineAt(i * t)) * (1.0 - m) + std::sin(kTau * t + 2.4 * SineAt((i + 1) * t)) * m;
      }, out);
      break;
    case 54:   // Reso Window: a windowed cosine whose pitch climbs, as in phase distortion synths
      Analyse([x](double t) { return (1.0 - t) * (1.0 - std::cos(kTau * t * (1.0 + 15.0 * x))); }, out);
      break;
    // ----- Motion
    case 55:   // Phaser: notches wandering through a saw
      Harmonics([x](int k) { const double m = std::cos(0.5 * kTau * (1.3 * std::log2(static_cast<double>(k)) - 1.6 * x)); return (0.03 + m * m * m * m) / k; }, out);
      break;
    case 56:   // Twin Peaks: two resonances crossing
      Harmonics([x](int k) { return 0.08 / k + 0.7 * Bump(k, 3.0 + 26.0 * x, 1.6) + 0.7 * Bump(k, 29.0 - 26.0 * x, 1.6); }, out);
      break;
    case 57:   // Band: a band one octave wide rising from the bottom to the top
      Harmonics([x](int k) { const double d = (std::log2(static_cast<double>(k)) - 7.0 * x) / 0.7; return std::exp(-d * d) / std::sqrt(static_cast<double>(k)) + (k == 1 ? 0.004 : 0.0); }, out);
      break;
    // ----- Noise (one repeating cycle, so it keeps a pitch)
    case 58:   // Grit: random harmonics with random phases, morphing between two of them
      for (int k = 1; k <= kHarmonics; ++k)
      {
        const double a = Rnd(k, 581) * (1.0 - x) + Rnd(k, 582) * x, p = kTau * Rnd(k, 583);
        const double g = k == 1 ? 1.0 : 1.2 * a / std::sqrt(static_cast<double>(k));
        out.s[k] = g * std::cos(p); out.c[k] = g * std::sin(p);
      }
      break;
    case 59:   // Dust: a few scattered partials that change along the way
      Harmonics([x](int k) {
        if (k == 1) return 0.6;
        const double d = (Rnd(k, 591) - x) / 0.09;
        return Rnd(k, 592) < 0.25 && k <= 200 ? std::exp(-d * d) * 0.8 : 0.0;
      }, out);
      break;
    case 60:   // Digital: a sine with ever fewer steps and samples
      Analyse([x](double t) {
        const double n = std::floor(64.0 - 57.0 * std::sqrt(x)), lv = std::floor(9.0 - 8.0 * x);
        return std::floor(SineAt(std::floor(t * n) / n) * lv + 0.5) / lv;
      }, out);
      break;
    case 61:   // Glitch: random steps, finer towards the end
      Analyse([x](double t) {
        const double p = x * 4.0; const int i = p >= 4.0 ? 3 : static_cast<int>(p); const double m = p - i;
        auto step = [t](int j) { const int n = 6 << j; return 2.0 * Rnd(static_cast<int>(t * n), 610 + j) - 1.0; };
        return step(i) * (1.0 - m) + step(i + 1) * m;
      }, out);
      break;
    case 62:   // Breath: a tone with a band of noise above it
      for (int k = 1; k <= kHarmonics; ++k)
      {
        const double g = k == 1 ? 1.0 : 0.22 * Rnd(k, 621) * Bump(k, 20.0 + 110.0 * x, 10.0 + 50.0 * x), p = kTau * Rnd(k, 622);
        out.s[k] = k == 1 ? g : g * std::cos(p); out.c[k] = k == 1 ? 0.0 : g * std::sin(p);
      }
      break;
    // ----- Basics
    case 63:   // Trapezoid: a triangle clipped ever harder
      Analyse([x](double t) { return std::max(-1.0, std::min(1.0, (1.0 + 7.0 * x) * TriAt(t))); }, out);
      break;
    case 64:   // Rectified: a sine with its lower half folded up
      Analyse([x](double t) { const double v = SineAt(t); return v >= 0.0 ? v : v * (1.0 - 2.0 * x); }, out);
      break;
    case 65:   // Curve: a ramp bending from straight to a sharp exponential
      Analyse([x](double t) { const double a = 0.5 + 11.0 * x; return std::exp(-a * t); }, out);
      break;
    case 66:   // Thirds Out: a saw losing every third harmonic
      Harmonics([x](int k) { return (k % 3 == 0 ? 1.0 - std::min(1.0, 2.0 * x) : 1.0) * (k % 2 == 0 ? 1.0 - std::max(0.0, 2.0 * x - 1.0) : 1.0) / k; }, out);
      break;
    // ----- Harmonics
    case 67:   // Pairs: two neighbouring harmonics climbing over the fundamental
      Harmonics([x](int k) { const double c = 4.5 + 26.0 * x; return (k == 1 ? 0.8 : 0.0) + Bump(k, c - 0.5, 0.65) + Bump(k, c + 0.5, 0.65) + Bump(k, 2.0 * c - 0.5, 0.65) * 0.5; }, out);
      break;
    case 68:   // Rising: the harmonics grow louder up to an edge
      Harmonics([x](int k) { const double n = 3.0 + 28.0 * x; return k <= n ? 0.15 + k / n : 0.0; }, out);
      break;
    // ----- Pulse
    case 69:   // Bipolar: a positive and a negative pulse, both narrowing
      Analyse([x](double t) { const double w = 0.45 - 0.41 * x; return t < w ? 1.0 : (t >= 0.5 && t < 0.5 + w ? -1.0 : 0.0); }, out);
      break;
    case 70:   // Ramp Pulse: a ramp that runs into a flat top
      Analyse([x](double t) { const double w = 0.1 + 0.8 * x; return t < w ? -1.0 + t / w : 1.0; }, out);
      break;
    case 71:   // Warped Square: a square with a swinging phase
      Analyse([x](double t) { return SquareAt(t + 0.23 * x * SineAt(3.0 * t)); }, out);
      break;
    // ----- Organ
    case 72:   // Gospel: low drawbars with the highest ones coming in
    {
      static const int at[6] = { 1, 2, 3, 8, 12, 16 };
      Partials(at, [x](int i) { return i < 3 ? 1.0 : 0.05 + 0.95 * x; }, out);
      break;
    }
    case 73:   // Flute Stop: almost a sine, with a soft octave and fifth
      Harmonics([x](int k) { return k == 1 ? 1.0 : k == 2 ? 0.05 + 0.4 * x : k == 3 ? 0.12 * (1.0 - x) : k == 4 ? 0.18 * x * x : 0.0; }, out);
      break;
    case 74:   // Trumpet Stop
      Harmonics([x](int k) { return std::pow(static_cast<double>(k), -0.25) * std::exp(-k / (3.0 + 18.0 * x)) * (k == 1 ? 0.5 : 1.0); }, out);
      break;
    case 75:   // Diapason: principal with its octave ranks
      Harmonics([x](int k) {
        if (k > 24) return 0.0;
        return std::pow(static_cast<double>(k), -1.7) + ((k == 2 || k == 4 || k == 8) ? (0.1 + 0.5 * x) / std::sqrt(static_cast<double>(k)) : 0.0);
      }, out);
      break;
    case 76:   // Full Organ: rank after rank is drawn
    {
      static const int at[12] = { 1, 2, 3, 4, 6, 8, 12, 16, 24, 32, 48, 64 };
      Partials(at, [x](int i) { return std::max(0.0, std::min(1.0, 3.0 + 9.0 * x - i)) * std::pow(0.9, static_cast<double>(i)); }, out);
      break;
    }
    // ----- Formant
    case 77:   // Yoi: one sharp formant sliding over a fixed one
      Harmonics([x](int k) { return (0.3 / k + Bump(k, 3.0, 0.9) + 0.9 * Bump(k, 6.0 + 30.0 * x, 1.2)) / std::pow(static_cast<double>(k), 0.3); }, out);
      break;
    case 78:   // Whisper: vowel formants made of noise
      for (int k = 1; k <= kHarmonics; ++k)
      {
        const double a = Bump(k, 7.0 - 3.0 * x, 2.5) + 0.8 * Bump(k, 11.0 + 24.0 * x, 4.0) + 0.6 * Bump(k, 38.0, 8.0);
        const double g = k == 1 ? 0.12 : a * (0.2 + 0.8 * Rnd(k, 781)) * 0.5, p = kTau * Rnd(k, 782);
        out.s[k] = g * std::cos(p); out.c[k] = g * std::sin(p);
      }
      break;
    case 79:   // Monk: a low chanting voice with a ringing upper formant
      Harmonics([x](int k) { return (0.04 + Bump(k, 4.0 + x, 1.0) + 0.6 * Bump(k, 8.0 + 3.0 * x, 1.0) + 0.7 * Bump(k, 26.0 - 8.0 * x, 1.5)) / std::pow(static_cast<double>(k), 0.45); }, out);
      break;
    // ----- Strings
    case 80:   // Viola
      Harmonics([x](int k) {
        const double r = k / (10.0 + 30.0 * x);
        return (0.25 + Bump(k, 3.0, 0.7) + 1.4 * Bump(k, 7.0, 1.2) + 1.1 * Bump(k, 15.0, 2.0)) * (1.0 + 0.4 * std::cos(kTau * k * 0.5)) / (k * (1.0 + r * r * r * r));
      }, out);
      break;
    case 81:   // Contrabass: deep body, soft top
      Harmonics([x](int k) {
        const double r = k / (4.0 + 20.0 * x);
        return (0.3 + 0.5 * Bump(k, 1.0, 0.5) + 1.5 * Bump(k, 3.0, 1.0)) * (0.2 + std::fabs(std::sin(0.5 * kTau * k * 0.11))) / (std::pow(static_cast<double>(k), 0.8) * (1.0 + r * r * r));
      }, out);
      break;
    case 82:   // Sitar: a buzzing bridge, a bright hump wandering
      Harmonics([x](int k) {
        const double r = k / 90.0;
        return (std::fabs(std::sin(0.5 * kTau * k * 0.07)) * 0.5 + 2.0 * Bump(k, 18.0 + 30.0 * x, 8.0)) / (std::pow(static_cast<double>(k), 0.7) * (1.0 + r * r * r * r)) + (k == 1 ? 0.6 : 0.0);
      }, out);
      break;
    case 83:   // Harp
      Harmonics([x](int k) { return std::sin(0.5 * kTau * k * 0.31) * std::exp(-k / (3.0 + 40.0 * x)) / std::pow(static_cast<double>(k), 1.2); }, out);
      break;
    // ----- Bell / Metal
    case 84:   // Glocken: very few partials, far apart
    {
      static const int at[5] = { 1, 11, 29, 53, 89 };
      Partials(at, [x](int i) { return i == 0 ? 1.0 : (0.2 + 0.8 * x) * std::pow(0.7, i - 1.0); }, out);
      break;
    }
    case 85:   // Gong: crowded low partials with random phases
      for (int k = 1; k <= 48; ++k)
      {
        const double g = k == 1 ? 0.5 : (Rnd(k, 851) < 0.55 ? (0.2 + Rnd(k, 852)) * Bump(k, 6.0 + 18.0 * x, 8.0 + 8.0 * x) : 0.0), p = kTau * Rnd(k, 853);
        out.s[k] = g * std::cos(p); out.c[k] = g * std::sin(p);
      }
      break;
    case 86:   // Steel Drum
    {
      static const int at[7] = { 1, 2, 4, 9, 10, 19, 21 };
      Partials(at, [x](int i) { static const double a[7] = { 1.0, 0.8, 0.5, 0.3, 0.25, 0.15, 0.12 }; return i == 0 ? 1.0 : a[i] * (0.2 + 1.4 * x); }, out);
      break;
    }
    // ----- FM
    case 87:   // FM 2:1: the carrier an octave above the modulator
      Analyse([x](double t) { return std::sin(2.0 * kTau * t + 6.0 * x * SineAt(t)); }, out);
      break;
    case 88:   // FM 5:2
      Analyse([x](double t) { return std::sin(5.0 * kTau * t + 0.4 + 4.5 * x * SineAt(2.0 * t)); }, out);
      break;
    case 89:   // FM Saw: a saw as the modulator
      Analyse([x](double t) { return std::sin(kTau * t + 9.0 * x * SawAt(t)); }, out);
      break;
    // ----- Motion
    case 90:   // Ripple: waves of loudness running through the harmonics
      Harmonics([x](int k) { const double m = std::sin(k * (0.15 + 1.2 * x)); return (0.02 + m * m) / std::pow(static_cast<double>(k), 0.9); }, out);
      break;
    case 91:   // Ladder: one octave after the other lights up
      Harmonics([x](int k) {
        const double d = std::floor(std::log2(static_cast<double>(k))) - 7.0 * x;
        return (std::exp(-d * d * 3.0) + 0.02) / k;
      }, out);
      break;
    case 92:   // Odd Even: the odd harmonics hand over to the even ones
      Harmonics([x](int k) { return ((k & 1) ? 1.0 - x : x) / std::pow(static_cast<double>(k), 0.8) + (k == 1 ? 0.2 : 0.0); }, out);
      break;
    case 93:   // Zipper: blocks of harmonics taking turns
      Harmonics([x](int k) { const double m = 0.5 + 0.5 * std::cos(kTau * ((k - 1) / 8.0 - x)); return k <= 64 ? m * m * m * m / std::sqrt(static_cast<double>(k)) : 0.0; }, out);
      break;
    case 94:   // Scatter: harmonics come and go, each at its own moment
      Harmonics([x](int k) { const double d = (Rnd(k, 941) - x) / 0.25; return k == 1 ? 0.5 : (k <= 40 ? std::exp(-d * d) / std::sqrt(static_cast<double>(k)) : 0.0); }, out);
      break;
    // ----- Noise
    case 95:   // Hiss: noise far above a soft tone
      for (int k = 1; k <= kHarmonics; ++k)
      {
        const double g = k == 1 ? 0.4 : (k > 40 ? 0.09 * Rnd(k, 951) * Bump(k, 120.0 + 300.0 * x, 90.0) : 0.0), p = kTau * Rnd(k, 952);
        out.s[k] = g * std::cos(p); out.c[k] = g * std::sin(p);
      }
      break;
    case 96:   // Rumble: noise among the lowest harmonics
      for (int k = 1; k <= 24; ++k)
      {
        const double g = (Rnd(k, 961) * (1.0 - x) + Rnd(k, 962) * x) / (1.0 + k * k / (20.0 + 300.0 * x)), p = kTau * (Rnd(k, 963) + x * Rnd(k, 964));
        out.s[k] = g * std::cos(p); out.c[k] = g * std::sin(p);
      }
      break;
    case 97:   // Crackle: single clicks, ever more of them
      Analyse([x](double t) {
        const int at = static_cast<int>(t * 512.0), n = 2 + static_cast<int>(30.0 * x);
        for (int i = 0; i < n; ++i) if (at == static_cast<int>(Rnd(i, 971) * 512.0)) return (Rnd(i, 972) < 0.5 ? -1.0 : 1.0) * (0.4 + 0.6 * Rnd(i, 973));
        return 0.0;
      }, out);
      break;
    case 98:   // Static: held random values, two sets fading into each other
      Analyse([x](double t) { const int i = static_cast<int>(t * 256.0); return (2.0 * Rnd(i, 981) - 1.0) * (1.0 - x) + (2.0 * Rnd(i, 982) - 1.0) * x; }, out);
      break;
    default:   // 99, Tin: partials on the multiples of 13 and 17
      for (int k = 1; k <= kHarmonics; ++k)
      {
        const double g = k == 1 ? 0.3 : ((k % 13 == 0 || k % 17 == 0) ? (0.3 + Rnd(k, 991)) * std::exp(-k / (20.0 + 200.0 * x)) : 0.0), p = kTau * Rnd(k, 992);
        out.s[k] = g * std::cos(p); out.c[k] = g * std::sin(p);
      }
      break;
  }
  // without a fundamental the tables of the highest notes would be silent
  if (std::fabs(out.s[1]) + std::fabs(out.c[1]) < 1e-6) out.s[1] = 1e-6;
}

} // namespace wt
} // namespace bss
