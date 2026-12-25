// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
#pragma once

#include <cmath>

namespace bssgroover
{

// Oscillator wave "Texture": a cloud of up to 16 short sine grains around the played note. Every grain gets its own
// pitch offset, glide direction and life time; with Shape its phase is shaken until it turns into noise (whistle > wind).
// The grains follow from the seed, the note and the oscillator, so a preset sounds the same every time.
struct OscTexture
{
  static constexpr int kGrains = 16, kTick = 32;
  enum Par { kDensity = 0, kRange, kGlide, kSpeed, kShape, kPulse, kPars };   // all 0..1

  const double* par = nullptr;   // kPars values of the voice
  const double* mod = nullptr;   // LFO / envelope offsets: density, range, speed
  const int* seed = nullptr;     // 0..99
  double sr = 44100.0;

  struct Grain { double ph, u, len, off, dir, inc, pp, prate; };
  Grain g[kGrains] = {};
  unsigned st = 1u, osc = 0u;
  int count = 0, note = 60, usedSeed = -1, voices = 1;
  double range = 0.0, glide = 0.0, du = 0.0, jit = 0.0, pulse = 0.0, pulseHz = 0.0, last = 1.0, norm = 1.0;

  double Rand() { st ^= st << 13; st ^= st >> 17; st ^= st << 5; return static_cast<double>(st) / 4294967296.0; }   // 0..1

  void Reset(int midi)
  {
    note = midi; usedSeed = seed != nullptr ? *seed : 0; count = 0;
    st = 0x9E3779B9u * static_cast<unsigned>(1 + usedSeed) ^ 0x85EBCA6Bu * static_cast<unsigned>(1 + note) ^ 0xC2B2AE35u * (1u + osc);
    if (st == 0u) st = 1u;
    for (int i = 0; i < 8; ++i) Rand();
    for (Grain& v : g) { Born(v); v.u = Rand(); v.ph = Rand(); v.pp = Rand(); }   // the cloud is there from the first sample
  }

  void Born(Grain& v)
  {
    v.u = 0.0;
    v.len = 0.5 + Rand();
    v.off = 2.0 * Rand() - 1.0;
    v.dir = 2.0 * Rand() - 1.0;
    v.prate = 0.7 + 0.6 * Rand();
    v.inc = -1.0;   // set from the current base pitch before the grain sounds
  }

  void Pitch(Grain& v, double base) const
  {
    const double semis = 36.0 * range * v.off + 24.0 * glide * v.dir * (v.u - 0.5);
    v.inc = base * std::exp2(semis / 12.0);
  }

  void Tick(double base)
  {
    if (seed != nullptr && *seed != usedSeed) Reset(note);
    auto at = [](double v) { return v < 0.0 ? 0.0 : (v > 1.0 ? 1.0 : v); };
    const double dens = at(par[kDensity] + mod[0]), speed = at(par[kSpeed] + mod[2]);
    range = at(par[kRange] + mod[1]); glide = at(par[kGlide]); pulse = at(par[kPulse]);
    const double shape = at(par[kShape]);
    jit = shape * shape * shape;
    du = 1.0 / (8.0 * std::pow(0.005, speed) * sr);   // grain life: 8 s (speed 0) down to 40 ms (speed 1)
    pulseHz = (2.0 + 14.0 * speed) / sr;
    const double n = 1.0 + 15.0 * dens;
    voices = static_cast<int>(std::ceil(n));
    last = n - (voices - 1);
    norm = 0.85 / std::sqrt(n);
    for (int i = 0; i < voices; ++i) Pitch(g[i], base);
  }

  static double Sine(double ph)
  {
    static const struct Table { double v[1025]; Table() { for (int i = 0; i <= 1024; ++i) v[i] = std::sin(2.0 * 3.14159265358979323846 * i / 1024.0); } } t;
    const double x = ph * 1024.0;
    const int i = static_cast<int>(x);
    return t.v[i & 1023] + (x - i) * (t.v[(i & 1023) + 1] - t.v[i & 1023]);
  }

  double Next(double base)
  {
    if (par == nullptr) return 0.0;
    if (count-- <= 0) { Tick(base); count = kTick - 1; }
    double sum = 0.0;
    for (int i = 0; i < voices; ++i)
    {
      Grain& v = g[i];
      if (v.u >= 1.0) { Born(v); Pitch(v, base); }
      v.u += du / v.len;
      v.pp += pulseHz * v.prate; if (v.pp >= 1.0) v.pp -= 1.0;
      v.ph += v.inc + (jit > 0.0 ? jit * (Rand() - 0.5) : 0.0);
      v.ph -= std::floor(v.ph);
      if (v.inc > 0.45) continue;   // above Nyquist
      double env = 4.0 * (v.u < 0.5 ? v.u : 1.0 - v.u);   // a quarter of the life fades in, a quarter fades out
      env = env > 1.0 ? 1.0 : (env < 0.0 ? 0.0 : env);
      env = env * env * (3.0 - 2.0 * env);
      if (pulse > 0.0)
      {
        double gate = 20.0 * (v.pp < 0.25 ? v.pp : 0.5 - v.pp);
        gate = gate > 1.0 ? 1.0 : (gate < 0.0 ? 0.0 : gate);
        env *= 1.0 - pulse * (1.0 - gate);
      }
      sum += Sine(v.ph) * env * (i == voices - 1 ? last : 1.0);
    }
    return sum * norm;
  }
};

}   // namespace bssgroover
