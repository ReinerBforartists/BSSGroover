// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
#pragma once

// Stereo effects behind the voices:
// 
//   mono > [shaper: soft/tube/fold/crush] > [ring] > [compressor] > [ensemble chorus -> L/R] > [phaser] > [flanger] > [ping-pong echo] > [stereo hall] > [equalizer]
//
// This is the default order; FxParams::fxOrder rearranges these stages. Output level and limiter are always last.
// The voice is mono, the width comes from the effects: a slow 3-voice ensemble chorus (decorrelates L/R), a
// tempo-syncable echo that bounces between the channels and a stereo hall (8 damped combs + 4 allpasses per side, the
// right side detuned by 23 samples).
// Header-only, double precision. All parameters can change while audio runs; delay times are slewed.

#include "FxChain.h"   // FxParams, BSSGrooverDrive, Clamped01
#include "Oversampler.h"

#include <cmath>
#include <cstdint>
#include <cstring>
#include <initializer_list>
#include <vector>

namespace bssgroover {

// Echo time as a note value of the tempo (quarter note = one beat). 0 = free time in ms.
inline double DelaySyncBeats(int div)
{
  switch (div)
  {
    case 1: return 2.0;          // 1/2
    case 2: return 1.0;          // 1/4
    case 3: return 0.75;         // dotted 1/8  (3/16)
    case 4: return 0.5;          // 1/8
    case 5: return 1.0 / 3.0;    // 1/8 triplet
    case 6: return 0.25;         // 1/16
    case 7: return 1.5;          // dotted 1/4
    case 8: return 4.0;          // 1/1
    case 9: return 0.125;        // 1/32
    case 11: return 3.0;         // dotted 1/2
    case 12: return 4.0 / 3.0;   // 1/2 triplet
    case 13: return 2.0 / 3.0;   // 1/4 triplet
    case 14: return 0.375;       // dotted 1/16
    case 15: return 1.0 / 6.0;   // 1/16 triplet
    case 16: return 0.1875;      // dotted 1/32
    case 17: return 1.0 / 12.0;  // 1/32 triplet
    case 18: return 0.875;       // 1/8 + 1/16 + 1/32
    case 19: return 8.0 / 3.0;   // 1/1 triplet
    case 20: return 1.75;        // 1/4 + 1/8 + 1/16
    case 21: return 3.5;         // 1/2 + 1/4 + 1/8
    case 10: return 0.0625;      // 1/64
    case 22: return 1.0 / 24.0;  // 1/64 triplet
    default: return 0.0;
  }
}

// Delay line with linear interpolation (fractional read position).
class FracLine
{
public:
  void Resize(size_t n) { mBuf.assign(n + 4, 0.0); mHead = 0; }
  size_t Size() const { return mBuf.size(); }
  void Clear() { for (double& v : mBuf) v = 0.0; mHead = 0; }
  void Write(double x) { mBuf[mHead] = x; ++mHead; if (mHead == mBuf.size()) mHead = 0; }
  // Sample written d samples ago (d >= 1).
  double Read(double d) const
  {
    const size_t N = mBuf.size();
    if (d < 1.0) d = 1.0;
    if (d > static_cast<double>(N - 2)) d = static_cast<double>(N - 2);
    const double pos = static_cast<double>(mHead) - d;
    double fl = std::floor(pos);
    const double fr = pos - fl;
    long i0 = static_cast<long>(fl);
    while (i0 < 0) i0 += static_cast<long>(N);
    const size_t a = static_cast<size_t>(i0) % N, b = (a + 1) % N;
    return mBuf[a] * (1.0 - fr) + mBuf[b] * fr;
  }
private:
  std::vector<double> mBuf;
  size_t mHead = 0;
};

// --- Tape transport wobble: wow (slow, larger depth) and flutter (fast, smaller depth) modulate the delay
// read position in samples, as tape speed variation does to a band echo. Depth is the peak deviation of the
// read time in ms; both depths 0 = inactive, and readers then keep the plain base time (exact identity).
// The phases run only while active, so switching on starts at zero deviation.
class TapeWobble
{
public:
  void SetSampleRate(double sr) { mSr = sr > 0.0 ? sr : 44100.0; }
  void SetWow(double ms, double hz)
  {
    mWowA = (ms < 0.0 ? 0.0 : (ms > kWowMaxMs ? kWowMaxMs : ms)) * mSr / 1000.0;
    mWowI = (hz < kWowMinHz ? kWowMinHz : (hz > kWowMaxHz ? kWowMaxHz : hz)) / mSr;
  }
  void SetFlutter(double ms, double hz)
  {
    mFlutA = (ms < 0.0 ? 0.0 : (ms > kFlutMaxMs ? kFlutMaxMs : ms)) * mSr / 1000.0;
    mFlutI = (hz < kFlutMinHz ? kFlutMinHz : (hz > kFlutMaxHz ? kFlutMaxHz : hz)) / mSr;
  }
  bool Active() const { return mWowA > 0.0 || mFlutA > 0.0; }
  // Advance both phases and return the current read-position deviation in samples.
  double Step()
  {
    mPhW += mWowI; if (mPhW >= 1.0) mPhW -= 1.0;
    mPhF += mFlutI; if (mPhF >= 1.0) mPhF -= 1.0;
    return mWowA * std::sin(2.0 * 3.14159265358979 * mPhW) + mFlutA * std::sin(2.0 * 3.14159265358979 * mPhF);
  }

private:
  static constexpr double kWowMaxMs = 2.0, kWowMinHz = 0.1, kWowMaxHz = 2.0;
  static constexpr double kFlutMaxMs = 1.0, kFlutMinHz = 2.0, kFlutMaxHz = 15.0;
  double mSr = 44100.0;
  double mWowA = 0.0, mWowI = 0.5 / 44100.0, mPhW = 0.0;
  double mFlutA = 0.0, mFlutI = 7.0 / 44100.0, mPhF = 0.0;
};

// --- Tape saturation of the echo repeats: a normalized tanh on the delay-line read, so every pass through the
// feedback loop colours the repeats again, like a band. y = tanh(k x)/tanh(k) with k = 1 + 2·amount; amount 0
// takes the identity branch (exact identity).
class TapeSat
{
public:
  void SetAmount(double a)
  {
    mK = a > 0.0 ? (1.0 + 2.0 * Clamped01(a)) : 0.0;
    mNorm = mK > 0.0 ? std::tanh(mK) : 1.0;
  }
  double Process(double x) const { return mK > 0.0 ? std::tanh(mK * x) / mNorm : x; }
private:
  double mK = 0.0, mNorm = 1.0;
};

// --- Ensemble chorus: 3 voices per channel, LFO phases spread over 360 degrees; the right channel runs half a
// cycle ahead of the left. Wet only (dry is mixed by the chain).
// Every voice has its own delay line and feeds back into it alone, so its comb stays sharp while the voices move apart.
class EnsembleChorus
{
public:
  void SetSampleRate(double sr)
  {
    mSr = sr > 0.0 ? sr : 44100.0;
    for (auto& q : mL) q.Resize(static_cast<size_t>(0.06 * mSr));
    for (auto& q : mR) q.Resize(static_cast<size_t>(0.06 * mSr));
  }
  void SetRate(double hz) { mInc = (hz < 0.01 ? 0.01 : (hz > 400.0 ? 400.0 : hz)) / mSr; }
  void SetDepthMs(double ms) { mDepth = (ms < 0.0 ? 0.0 : (ms > 30.0 ? 30.0 : ms)) * mSr / 1000.0; }
  void SetFeedback(double g) { mFb = g < -0.99 ? -0.99 : (g > 0.99 ? 0.99 : g); }   // every voice fed back into its line, negative = inverted; 0 = none (exact identity)
  void SetDelayMs(double ms) { mDelayMs = ms < 0.02 ? 0.02 : (ms > 30.0 ? 30.0 : ms); }
  void SetVoices(int n)
  {
    n = n < 1 ? 1 : (n > kVoices ? kVoices : n);
    for (int v = mVoices; v < n; ++v) { mL[v].Clear(); mR[v].Clear(); mLastL[v] = mLastR[v] = 0.0; }   // a voice joining starts silent
    mVoices = n;
  }
  void Clear()
  {
    for (int v = 0; v < kVoices; ++v) { mL[v].Clear(); mR[v].Clear(); mLastL[v] = mLastR[v] = mAt[v] = 0.0; }
  }

  // Imported sounds (original filter types): the voice layout of Synth1, measured with clicks. One voice sits in the
  // middle; two (and three) stand one left and one right, the right one a quarter cycle behind; four stand a quarter
  // apart and are panned. The sum is not divided by the voice count: the echo is as loud as the sound itself.
  void SetOriginal(bool on) { mOrig = on; }
  // run with the same modulation as another chorus
  void Follow(const EnsembleChorus& other) { mPhase = other.mPhase; }

  void Process(double x, double& wetL, double& wetR)
  {
    const double base = mDelayMs / 1000.0 * mSr;
    double l = 0.0, r = 0.0;
    if (mOrig)
    {
      static const double kPh[3][4] = { { 0.0 }, { 0.0, 0.75 }, { 0.0, 0.25, 0.5, 0.75 } };
      static const double kL[3][4] = { { 1.0 }, { 1.0, 0.0 }, { 0.88, 0.30, 0.12, 0.70 } };
      static const double kR[3][4] = { { 1.0 }, { 0.0, 1.0 }, { 0.12, 0.70, 0.88, 0.30 } };
      const int set = mVoices >= 4 ? 2 : (mVoices >= 2 ? 1 : 0), n = set == 2 ? 4 : set + 1;
      for (int v = 0; v < n; ++v)
      {
        const double s = std::sin(2.0 * 3.14159265358979 * (mPhase + kPh[set][v]));
        // four voices have only two lines with feedback: the second and third are further taps on the lines of the
        // fourth and first (measured with clicks)
        const int line = set == 2 && (v == 1 || v == 2) ? (v == 1 ? 3 : 0) : v;
        if (line == v) mL[v].Write(x + mFb * mLastL[v]);
        // Synth1 delays by whole samples: a still echo loses nothing per round. The line of the fourth voice is written
        // after the second has read it, so that tap is one sample shorter in the call.
        // Its delay moves by at most kSlew samples per sample: a fast and deep modulation comes out much flatter
        // (measured with clicks). mAt is the distance from the set time.
        mAt[v] += std::max(-kSlew, std::min(kSlew, mDepth * s - mAt[v]));
        mLastL[v] = mL[line].Read(std::max(1.0, std::floor(base + 0.02) + mAt[v] - (line > v ? 1.0 : 0.0)));
        l += kL[set][v] * mLastL[v]; r += kR[set][v] * mLastL[v];
      }
      mPhase += mInc; if (mPhase >= 1.0) mPhase -= 1.0;
      wetL = l; wetR = r;
      return;
    }
    // Right runs half a cycle behind left. With an even number of voices that would land on the left voices again
    // (mono), so it runs half a voice spacing behind instead.
    const double side = (mVoices % 2) ? 0.5 : 0.5 / mVoices;
    for (int v = 0; v < mVoices; ++v)
    {
      const double ph = mPhase + v / static_cast<double>(mVoices);
      const double sl = std::sin(2.0 * 3.14159265358979 * ph);
      const double sr = std::sin(2.0 * 3.14159265358979 * (ph + side));
      mL[v].Write(x + mFb * mLastL[v]); mR[v].Write(x + mFb * mLastR[v]);
      mLastL[v] = mL[v].Read(std::max(1.0, base + mDepth * sl));
      mLastR[v] = mR[v].Read(std::max(1.0, base + mDepth * sr));
      l += mLastL[v];
      r += mLastR[v];
    }
    mPhase += mInc; if (mPhase >= 1.0) mPhase -= 1.0;
    wetL = l * (1.0 / mVoices);
    wetR = r * (1.0 / mVoices);
  }

private:
  static constexpr int kVoices = 4;
  static constexpr double kSlew = 0.68;
  double mAt[kVoices] = {};
  double mSr = 44100.0, mInc = 0.6 / 44100.0, mDepth = 3.0 * 44.1, mPhase = 0.0, mFb = 0.0, mLastL[kVoices] = {}, mLastR[kVoices] = {};
  double mDelayMs = 14.0;
  bool mOrig = false;
  int mVoices = 3;
  FracLine mL[kVoices], mR[kVoices];
};

// --- Waveshaper with four characters; amount 0 bypasses. Type 0: soft clip tanh(kx)/tanh(k), k = 1..3.
// 1 tube:       tanh with a bias, asymmetric, even harmonics
// 2 wavefolder: folds back at +-1 (k = 1..6), metallic overtones
// 3 bitcrusher: lowers bit depth (12 -> 3 bits) and sample rate (hold 1 -> 8 samples)
// Types 0..2 run oversampled and are late by Oversampler4::kDelay samples, the dry share with them.
class Shaper
{
public:
  void SetType(int t) { mType = (t < 0 || t > 7) ? 0 : t; Recalc(); }
  // Types 4..7 only: how much louder the signal is in the original than here, in dB, and the sample rate.
  void SetReference(double db, double sr) { mRef = std::pow(10.0, (db < -36.0 ? -36.0 : (db > 36.0 ? 36.0 : db)) / 20.0); mRefSr = sr > 0.0 ? sr : 44100.0; }
  void SetAmount(double a) { mAmt = Clamped01(a); Recalc(); }
  void Clear()
  {
    mOs.Reset(); for (double& v : mDry) v = 0.0;
    mDryPos = 0; mLp = mHp = mS1 = mS2 = mHeld = 0.0; mCnt = 0;
    mEdge1 = mEdge2 = mTone1 = mTone2 = 0.0;
    mFbS = mFbLp = mHpA = mHpB = mHpC = 0.0;
  }
  // Behind the shaper: low-pass (20 kHz and above = off), output gain and the share of the shaped signal.
  void SetOutput(double toneHz, double levelDb, double mix, double sr)
  {
    mToneK = toneHz >= 20000.0 ? 0.0 : 1.0 - std::exp(-2.0 * 3.14159265358979323846 * (toneHz < 200.0 ? 200.0 : toneHz) / sr);
    mGain = std::pow(10.0, (levelDb < -37.0 ? -37.0 : (levelDb > 12.0 ? 12.0 : levelDb)) / 20.0);
    mMix = Clamped01(mix);
    mToneHz = toneHz < 200.0 ? 200.0 : toneHz;
  }
  // Around the shaper: extra gain into it, a resonant two-pole in place of the one-pole tone filter (peak 0 = the one-pole)
  // and a high-pass behind it (20 Hz = off). The crusher keeps the one-pole and has no high-pass.
  void SetEdge(double boostDb, double peak, double lowCutHz, double toneHz, double sr)
  {
    mPre = std::pow(10.0, (boostDb < 0.0 ? 0.0 : (boostDb > 36.0 ? 36.0 : boostDb)) / 20.0);
    mCutK = mType == 3 || lowCutHz <= 20.0 ? 0.0 : 1.0 - std::exp(-2.0 * 3.14159265358979323846 * (lowCutHz > 2000.0 ? 2000.0 : lowCutHz) / sr);
    const bool res = mType != 3 && peak > 0.0 && toneHz < 20000.0;
    if (res != mRes) { mRes = res; mS1 = mS2 = 0.0; }
    if (!res) return;
    const double f = toneHz < 200.0 ? 200.0 : (toneHz > 0.45 * sr ? 0.45 * sr : toneHz);
    mG = std::tan(3.14159265358979323846 * f / sr);
    mQinv = 1.0 / (0.5 + 4.5 * Clamped01(peak));
  }
  // Bit crusher only: bit depth and hold length of their own; 0 = both follow the amount.
  void SetCrush(int bits, int hold) { mBits = bits < 0 ? 0 : (bits > 16 ? 16 : bits); mOwnHold = hold < 0 ? 0 : (hold > 128 ? 128 : hold); Recalc(); }
  double Process(double x)
  {
    if (mAmt <= 0.0 || mMix <= 0.0) return x;
    if (mType >= 4) return Original(x);
    const double in = mPre == 1.0 ? x : mPre * x;
    double y, dry = x;
    if (mType == 3) y = Shape(in);   // the crusher is meant to alias
    else
    {
      y = mOs.Process(in, [this](double v) { return Shape(v); });
      mDry[mDryPos & kDryMask] = x;
      dry = mDry[(mDryPos - Oversampler4::kDelay) & kDryMask];
      ++mDryPos;
    }
    if (mRes)   // trapezoidal state-variable low-pass
    {
      const double hp = (y - (mQinv + mG) * mS1 - mS2) / (1.0 + mG * (mG + mQinv));
      const double bp = mG * hp + mS1; mS1 = mG * hp + bp;
      y = mG * bp + mS2; mS2 = mG * bp + y;
    }
    else if (mToneK > 0.0) { mLp += mToneK * (y - mLp); y = mLp; }
    if (mCutK > 0.0) { mHp += mCutK * (y - mHp); y -= mHp; }
    if (mGain != 1.0) y *= mGain;
    return mMix >= 1.0 ? y : dry + mMix * (y - dry);
  }
private:
  // The three distortions of the original, measured against it (a.d.1: see Ad1 below). The other two: drive > soft
  // clipper or triangle fold > resonant high-pass > resonant tone low-pass. They work at the level of the original.
  static double Clip4(double v) { const double v2 = v * v; return v / std::sqrt(std::sqrt(1.0 + v2 * v2)); }
  static void Svf(double x, double g, double k, double& s1, double& s2, double& low, double& high)
  {
    const double a1 = 1.0 / (1.0 + g * (g + k)), a2 = g * a1, a3 = g * a2;
    const double v3 = x - s2, v1 = a1 * s1 + a2 * v3, v2 = s2 + a2 * s1 + a3 * v3;
    s1 = 2.0 * v1 - s1; s2 = 2.0 * v2 - s2; low = v2; high = x - k * v1 - v2;
  }
  // deci of the original: one sample every `hold` samples, held in between (measured). It always rounds down, to a step
  // at the level of the original.
  double Decimate(double x)
  {
    if (mCnt == 0) mHeld = std::floor(x * mRef / mStep) * mStep / mRef;
    if (++mCnt >= (mOwnHold > 1 ? mOwnHold : 1)) mCnt = 0;
    const double y = mHeld * mGain;
    return mMix >= 1.0 ? y : x + mMix * (y - x);
  }
  double Original(double x)
  {
    if (mType == 7) return Decimate(x);
    double u = x * mRef;
    if (mType == 4) return Ad1(x, u);
    // the fold of the original aliases: it runs at the plain rate
    double y = mType == 6 ? Curve(u) : mOs.Process(u, [this](double v) { return Curve(v); });
    mDry[mDryPos & kDryMask] = x;
    const double dry = mType == 6 ? x : mDry[(mDryPos - Oversampler4::kDelay) & kDryMask];
    ++mDryPos;
    double low, high;
    Svf(y, std::tan(3.14159265358979323846 * 100.3 / mRefSr), 1.0 / 2.31, mEdge1, mEdge2, low, high);
    y = high;
    if (mToneHz < 0.45 * mRefSr)
    {
      Svf(y, std::tan(3.14159265358979323846 * mToneHz / mRefSr), 1.0 / 3.0, mTone1, mTone2, low, high);
      y = low;
    }
    y *= mGain / mRef;
    return mMix >= 1.0 ? y : dry + mMix * (y - dry);
  }
  // a.d.1: drive into an asymmetric soft clipper whose output is fed back through a low-pass (that damps the lows while
  // the clipper is in its linear range and lets go when it saturates), then three one-pole high-passes and the resonant
  // high-pass. Gain and clipping level over the knob are the measured ones.
  static double Knee(double v, double n) { return v / std::pow(1.0 + std::pow(std::fabs(v), n), 1.0 / n); }
  // Knee for v >= 0 from a table: std::pow is most of the cost of a.d.1. The nodes are spaced evenly inside every octave
  // (the index comes straight from the bits of the number), cubic between them: off by less than 1e-9.
  struct KneeTable
  {
    static constexpr int kBits = 6, kPer = 1 << kBits, kLow = -24, kHigh = 16, kNodes = (kHigh - kLow) * kPer + 1;
    double y[kNodes], d[kNodes], n;   // value, and slope times the width of the step behind the node
    explicit KneeTable(double knee) : n(knee)
    {
      for (int i = 0; i < kNodes; ++i)
      {
        const int oct = kLow + i / kPer;
        const double v = std::ldexp(1.0 + (i % kPer) / static_cast<double>(kPer), oct), p = 1.0 + std::pow(v, n);
        y[i] = v * std::pow(p, -1.0 / n); d[i] = std::pow(p, -1.0 / n - 1.0) * std::ldexp(1.0, oct - kBits);
      }
    }
    double operator()(double v) const
    {
      std::uint64_t bits; std::memcpy(&bits, &v, sizeof bits);
      const std::int64_t i = static_cast<std::int64_t>(bits >> (52 - kBits)) - static_cast<std::int64_t>(1023 + kLow) * kPer;
      if (i < 0 || i >= kNodes - 1) return Knee(v, n);
      const double t = static_cast<double>(bits & ((std::uint64_t(1) << (52 - kBits)) - 1)) / static_cast<double>(std::uint64_t(1) << (52 - kBits));
      // the slope at the right end is given for the step behind it, which is twice as wide at the end of an octave
      const double d1 = (i + 1) % kPer == 0 ? 0.5 * d[i + 1] : d[i + 1], diff = y[i + 1] - y[i];
      return y[i] + t * (d[i] + t * ((3.0 * diff - 2.0 * d[i] - d1) + t * (d[i] + d1 - 2.0 * diff)));
    }
  };
  static void OnePoleHp(double& x, double g, double& s) { const double v = (x - s) * g / (1.0 + g), lp = v + s; s = lp + v; x -= lp; }
  double Ad1(double x, double u)
  {
    if (mRefSr != mAd1Sr || mToneHz != mAd1ToneHz) Ad1Coefficients();
    const double fk = mAd1Fk, zero = mAd1Zero;
    static const KneeTable up(1.793), down(0.318);
    double y = mOs.Process(u, [&](double in) {
      const double v = mAd1Gain * in / mAd1Level - 13.32 * mFbLp + 1.04;
      const double w = (v >= 0.0 ? up(v) : -down(-v)) - zero;
      const double d = (w - mFbS) * fk;
      mFbLp = d + mFbS; mFbS = mFbLp + d;
      return w * mAd1Level;
    });
    mDry[mDryPos & kDryMask] = x;
    const double dry = mDry[(mDryPos - Oversampler4::kDelay) & kDryMask];
    ++mDryPos;
    OnePoleHp(y, mAd1GA, mHpA);
    OnePoleHp(y, mAd1GB, mHpB);
    OnePoleHp(y, mAd1GC, mHpC);
    double low, high;
    Svf(y, mAd1GRes, 1.0 / 2.418, mEdge1, mEdge2, low, high);
    y = high;
    if (mToneHz < 0.45 * mRefSr)
    {
      Svf(y, mAd1GTone, 1.0 / 3.0, mTone1, mTone2, low, high);
      y = low;
    }
    y *= mGain / mRef;
    return mMix >= 1.0 ? y : dry + mMix * (y - dry);
  }
  // only when the sample rate or the tone knob changes
  void Ad1Coefficients()
  {
    const double pi = 3.14159265358979323846;
    const double fg = std::tan(pi * 84.37 / (4.0 * mRefSr));
    mAd1Fk = fg / (1.0 + fg); mAd1Zero = Knee(1.04, 1.793);
    mAd1GA = std::tan(pi * 12.92 / mRefSr); mAd1GB = std::tan(pi * 206.7 / mRefSr); mAd1GC = std::tan(pi * 10.76 / mRefSr);
    mAd1GRes = std::tan(pi * 96.85 / mRefSr);
    mAd1GTone = mToneHz < 0.45 * mRefSr ? std::tan(pi * mToneHz / mRefSr) : 0.0;
    mAd1Sr = mRefSr; mAd1ToneHz = mToneHz;
  }
  double mAd1Sr = 0.0, mAd1ToneHz = 0.0, mAd1Fk = 0.0, mAd1Zero = 0.0, mAd1GA = 0.0, mAd1GB = 0.0, mAd1GC = 0.0, mAd1GRes = 0.0, mAd1GTone = 0.0;
  double mAd1Gain = 7.0, mAd1Level = 11.0, mFbS = 0.0, mFbLp = 0.0, mHpA = 0.0, mHpB = 0.0, mHpC = 0.0;
  double Curve(double v) const
  {
    if (mType == 5) return 0.82 * Clip4(mK * v);
    double w = std::fmod(mK * v + 1.0, 4.0); if (w < 0.0) w += 4.0;
    return mFold * (w < 2.0 ? w - 1.0 : 3.0 - w);
  }
  double mFold = 0.565, mRef = 1.0, mRefSr = 44100.0, mToneHz = 20000.0, mEdge1 = 0.0, mEdge2 = 0.0, mTone1 = 0.0, mTone2 = 0.0;
  double Shape(double x)
  {
    switch (mType)
    {
      case 1: return (std::tanh(mK * x + kBias) - mBiasOut) / mNorm;
      case 2:
      {
        double v = mK * x;                         // fold into [-1, 1] (triangle fold)
        v = std::fmod(v + 1.0, 4.0); if (v < 0.0) v += 4.0;
        return v < 2.0 ? v - 1.0 : 3.0 - v;
      }
      case 3:
      {
        if (++mCnt >= mHold) { mCnt = 0; mHeld = std::floor(x * mLevels + 0.5) / mLevels; }
        return mHeld;
      }
      default: return std::tanh(mK * x) / mNorm;
    }
  }
  static constexpr double kBias = 0.35;
  static constexpr int kDryMask = 31;
  double mStep = 1.0;
  Oversampler4 mOs;
  double mDry[kDryMask + 1] = {};
  unsigned mDryPos = 0;
  void Recalc()
  {
    if (mType == 0) { mK = 1.0 + 2.0 * mAmt; mNorm = std::tanh(mK); }
    else if (mType == 1) { mK = 1.0 + 2.5 * mAmt; mBiasOut = std::tanh(kBias); mNorm = std::tanh(mK - kBias) + mBiasOut; }   // normalise by the larger (negative) peak
    else if (mType == 2) mK = 1.0 + 5.0 * mAmt;
    else if (mType == 4)   // a.d.1 of the original: {knob, gain, clipping level}, amount 0.01..1
    {
      static const double kAd1[21][3] = {{0, 6.9608, 9.4360}, {4, 5.3093, 5.3175}, {8, 4.2815, 3.1640}, {12, 3.7565, 2.0482}, {16, 3.6485, 1.4739}, {20, 3.9019, 1.1762}, {24, 4.5158, 0.96525}, {28, 5.4085, 0.94487}, {32, 6.7262, 0.89614}, {40, 10.881, 0.84551}, {48, 18.076, 0.79063}, {56, 30.406, 0.75396}, {64, 50.977, 0.71743}, {72, 84.906, 0.69308}, {80, 135.21, 0.69406}, {88, 222.22, 0.66830}, {96, 353.01, 0.65345}, {104, 598.90, 0.63032}, {112, 1032.8, 0.60969}, {120, 1728.9, 0.59288}, {127, 2446.7, 0.58975}};
      const double d = (Clamped01(mAmt) * 100.0 - 1.0) / 99.0 * 127.0;
      int i = 1; while (i < 20 && d > kAd1[i][0]) ++i;
      double t = (d - kAd1[i - 1][0]) / (kAd1[i][0] - kAd1[i - 1][0]); t = t < 0.0 ? 0.0 : (t > 1.0 ? 1.0 : t);
      mAd1Gain = kAd1[i - 1][1] * std::pow(kAd1[i][1] / kAd1[i - 1][1], t);
      mAd1Level = kAd1[i - 1][2] * std::pow(kAd1[i][2] / kAd1[i - 1][2], t);
    }
    else if (mType == 6)   // triangle fold of the original: drive and fold level over its knob (amount 0.01..1)
    {
      static const double kFold[11][3] = {{0, 0.0, 0.9}, {8, 1.5, 0.81}, {16, 4.0, 0.73}, {24, 8.0, 0.646}, {32, 12.4, 0.596}, {48, 21.22, 0.578}, {64, 30.04, 0.565}, {72, 34.45, 0.565}, {80, 38.46, 0.565}, {96, 47.45, 0.565}, {127, 64.69, 0.565}};
      const double knob = mAmt <= 0.01 ? 0.0 : 127.0 * (mAmt - 0.01) / 0.99;
      int i = 1;
      while (i < 10 && knob > kFold[i][0]) ++i;
      const double t = (knob - kFold[i - 1][0]) / (kFold[i][0] - kFold[i - 1][0]);
      mK = std::pow(10.0, (kFold[i - 1][1] + t * (kFold[i][1] - kFold[i - 1][1])) / 20.0);
      mFold = kFold[i - 1][2] + t * (kFold[i][2] - kFold[i - 1][2]);
    }
    else if (mType == 7)   // deci: the amount sets the step, one bit per eight steps of the knob of the original
    {
      const double knob = mAmt <= 0.01 ? 0.0 : 127.0 * (mAmt - 0.01) / 0.99;
      mStep = 0.825 * std::pow(2.0, (knob - 120.0) / 8.0);
    }
    else if (mType >= 4)   // drive of the original over its knob; the knob is amount 0.01..1
    {
      static const double kDb[7][2] = {{0, 1.25}, {16, 4}, {32, 11}, {48, 19.2}, {64, 27.5}, {96, 44}, {127, 58}};
      const double knob = mAmt <= 0.01 ? 0.0 : 127.0 * (mAmt - 0.01) / 0.99;
      int i = 1;
      while (i < 6 && knob > kDb[i][0]) ++i;
      const double db = kDb[i - 1][1] + (kDb[i][1] - kDb[i - 1][1]) * (knob - kDb[i - 1][0]) / (kDb[i][0] - kDb[i - 1][0]);
      mK = std::pow(10.0, db / 20.0);
    }
    else { mLevels = std::pow(2.0, mBits > 0 ? mBits - 1.0 : 12.0 - 9.0 * mAmt - 1.0); mHold = mOwnHold > 0 ? mOwnHold : 1 + static_cast<int>(mAmt * 7.0); }
  }
  int mType = 0, mHold = 1, mCnt = 0; double mAmt = 0.0, mK = 1.0, mNorm = 1.0, mBiasOut = 0.0, mLevels = 2048.0, mHeld = 0.0;
  int mBits = 0, mOwnHold = 0;
  double mToneK = 0.0, mGain = 1.0, mMix = 1.0, mLp = 0.0;
  double mPre = 1.0, mCutK = 0.0, mHp = 0.0, mG = 0.0, mQinv = 2.0, mS1 = 0.0, mS2 = 0.0;
  bool mRes = false;
};

// --- Phaser: 6 first-order allpasses per channel swept by a sine LFO (right channel a quarter cycle apart), with feedback.
// Output = dry + allpass chain, which carves moving notches. mix 0 bypasses.
class Phaser
{
public:
  void SetSampleRate(double sr) { mSr = sr > 0.0 ? sr : 44100.0; mInc = mRate / mSr; }
  void SetRate(double hz) { mRate = hz < 0.005 ? 0.005 : (hz > 20.0 ? 20.0 : hz); mInc = mRate / mSr; }
  // 1 = three octaves each way; up to 1.1 = 3.3 octaves
  void SetDepth(double d) { mDepth = d < 0.0 ? 0.0 : (d > 1.1 ? 1.1 : d); }
  void SetFeedback(double f) { mFb = f < -0.99 ? -0.99 : (f > 0.99 ? 0.99 : f); }
  // Sweep: centre frequency, sine or triangle, right channel offset (1 = a quarter turn, 0 = both sides alike).
  void SetCenter(double hz) { mCenter = hz < 20.0 ? 20.0 : (hz > 4000.0 ? 4000.0 : hz); }
  void SetTriangle(bool t) { mTri = t; }
  void SetSpread(double s) { mSpread = Clamped01(s); }
  void SetMix(double m) { mMix = Clamped01(m); }
  // All-pass stages 2..12 in steps of two: one notch per pair.
  void SetStages(int n) { const int s = n < 2 ? 2 : (n > 12 ? 12 : n - n % 2); if (s != mStages) { mStages = s; Clear(); } }
  bool Active() const { return mMix > 0.0; }
  void Clear() { for (int c = 0; c < 2; ++c) { for (double& z : mZ[c]) z = 0.0; mLast[c] = 0.0; } mLive = false; }
  // Imported sounds (original filter types): the sweep of Synth1, as measured. It waits at 254 Hz for the first
  // sound, goes down from there and turns around at the two ends (the same ends and speed as the triangle).
  void SetOriginal(bool on) { mOrig = on; }

  void Process(double inL, double inR, double& outL, double& outR)
  {
    if (mMix <= 0.0) { outL = inL; outR = inR; return; }
    if (mOrig) Sweep(std::fabs(inL) + std::fabs(inR) > 1e-7);
    if ((mCtr++ & 15) == 0) { UpdateCoef(0, mPhase); UpdateCoef(1, mPhase + 0.25 * mSpread); }
    mPhase += mInc; if (mPhase >= 1.0) mPhase -= 1.0;
    const double yl = Run(0, inL), yr = Run(1, inR);
    outL = inL * (1.0 - mMix) + mMix * 0.5 * (inL + yl);
    outR = inR * (1.0 - mMix) + mMix * 0.5 * (inR + yr);
  }
private:
  void Sweep(bool sound)
  {
    if (!mLive) { mX = std::log2(254.0 / mCenter); mDir = -1.0; mLive = sound; if (!sound) return; }
    const double r = 3.0 * mDepth;
    if (r <= 0.0) return;
    mX += mDir * 4.0 * r * mInc;
    if (mX >= r) mDir = -1.0; else if (mX <= -r) mDir = 1.0;
  }
  void UpdateCoef(int ch, double ph)
  {
    const double w = ph - std::floor(ph);
    const double l = mTri ? (w < 0.25 ? 4.0 * w : (w < 0.75 ? 2.0 - 4.0 * w : 4.0 * w - 4.0))
                          : std::sin(2.0 * 3.14159265358979 * ph);            // -1..1
    const double f = mCenter * std::pow(2.0, mOrig ? mX : l * 3.0 * mDepth);               // three octaves each way at full depth
    const double t = std::tan(3.14159265358979 * (f < 20.0 ? 20.0 : (f > 0.45 * mSr ? 0.45 * mSr : f)) / mSr);
    mA[ch] = (t - 1.0) / (t + 1.0);
  }
  double Run(int ch, double x)
  {
    double v = x + mFb * mLast[ch];
    for (int i = 0; i < mStages; ++i) { const double y = mA[ch] * v + mZ[ch][i]; mZ[ch][i] = v - mA[ch] * y; v = y; }
    mLast[ch] = v;
    return v;
  }
  double mSr = 44100.0, mRate = 0.3, mInc = 0.3 / 44100.0, mDepth = 0.6, mFb = 0.4, mMix = 0.0, mPhase = 0.0;
  double mA[2] = { 0.0, 0.0 }, mZ[2][12] = {}, mLast[2] = { 0.0, 0.0 };
  bool mOrig = false, mLive = false;
  double mX = 0.0, mDir = 1.0;
  unsigned mCtr = 0;
  int mStages = 6;
  double mCenter = 600.0, mSpread = 1.0;
  bool mTri = false;
};

// --- Flanger: very short modulated delay (0.3 .. ~5 ms) with feedback; right channel a quarter cycle apart.
// Output = (1 - mix/2) * dry + mix/2 * delayed, i.e. a moving comb filter. mix 0 bypasses.
class Flanger
{
public:
  void SetSampleRate(double sr) { mSr = sr > 0.0 ? sr : 44100.0; mL.Resize(static_cast<size_t>(0.012 * mSr)); mR.Resize(static_cast<size_t>(0.012 * mSr)); mInc = mRate / mSr; }
  void SetRate(double hz) { mRate = hz < 0.005 ? 0.005 : (hz > 5.0 ? 5.0 : hz); mInc = mRate / mSr; }
  void SetDepthMs(double ms) { mDepth = (ms < 0.0 ? 0.0 : (ms > 5.0 ? 5.0 : ms)) * mSr / 1000.0; }
  void SetFeedback(double f) { mFb = f < 0.0 ? 0.0 : (f > 0.9 ? 0.9 : f); }
  void SetMix(double m) { mMix = Clamped01(m); }
  void Clear() { mL.Clear(); mR.Clear(); }

  void Process(double inL, double inR, double& outL, double& outR)
  {
    if (mMix <= 0.0 || mL.Size() < 8) { outL = inL; outR = inR; return; }
    const double base = 0.0005 * mSr;   // 0.5 ms centre
    const double dl = base + mDepth * (0.5 + 0.5 * std::sin(2.0 * 3.14159265358979 * mPhase));
    const double dr = base + mDepth * (0.5 + 0.5 * std::sin(2.0 * 3.14159265358979 * (mPhase + 0.25)));
    mPhase += mInc; if (mPhase >= 1.0) mPhase -= 1.0;
    const double wl = mL.Read(dl), wr = mR.Read(dr);
    mL.Write(inL + mFb * wl); mR.Write(inR + mFb * wr);
    outL = inL * (1.0 - 0.5 * mMix) + 0.5 * mMix * wl;
    outR = inR * (1.0 - 0.5 * mMix) + 0.5 * mMix * wr;
  }
private:
  double mSr = 44100.0, mRate = 0.2, mInc = 0.2 / 44100.0, mDepth = 2.0 * 44.1, mFb = 0.5, mMix = 0.0, mPhase = 0.0;
  FracLine mL, mR;
};

// --- Ping-pong echo (stereo feedback delay with damping, slewed time).
class PingPongEcho
{
public:
  static constexpr double kMaxSec = 12.0;   // per side; the right side may run at twice the time (24 s of line)
  enum { kRightSame = 0, kRightDouble, kRightOwn };

  void SetSampleRate(double sr)
  {
    mSr = sr > 0.0 ? sr : 44100.0;
    mL.Resize(static_cast<size_t>((kMaxSec + 0.11) * mSr));
    mR.Resize(static_cast<size_t>((2.0 * kMaxSec + 0.11) * mSr));
    mCur = mTarget = Clamp(mTimeSec * mSr);
    mCurR = mTargetR = Clamp(mRightSec * mSr);
    SetSpread(mSpreadMs); mSpread = mSpreadT;
    mLpL = mLpR = 0.0;
    mWob.SetSampleRate(mSr);
  }
  void SetTimeSec(double sec) { mTimeSec = sec; mTarget = Clamp(sec * mSr); }
  void SetFeedback(double g) { mFb = g < 0.0 ? 0.0 : (g > 1.0 ? 1.0 : g); }
  // Time of the right side: that of the left, twice that, or its own (ownSec, only used then).
  void SetRight(int mode, double ownSec) { mRight = mode; if (mode == kRightOwn) { mRightSec = ownSec; mTargetR = Clamp(ownSec * mSr); } }
  // ms > 0: the right echo comes that much later, below 0 the left one.
  void SetSpread(double ms) { mSpreadT = (ms < -100.0 ? -100.0 : (ms > 100.0 ? 100.0 : ms)) * mSr / 1000.0; mSpreadMs = ms; }
  void SetCross(bool on) { mCross = on; }   // both sides take the input, the repeats change sides
  void SetLowCut(double hz) { mCutK = hz <= 20.0 ? 0.0 : 1.0 - std::exp(-2.0 * 3.14159265358979323846 * (hz > 8000.0 ? 8000.0 : hz) / mSr); }   // 6 dB high-pass on the echoes; 20 Hz = off
  // Low-pass on the echoes behind the feedback loop (6 dB); 20 kHz and above = off (exact identity).
  void SetTone(double hz)
  {
    mToneK = hz >= 20000.0 ? 0.0 : 1.0 - std::exp(-2.0 * 3.14159265358979323846 * (hz < 20.0 ? 20.0 : (hz > 0.45 * mSr ? 0.45 * mSr : hz)) / mSr);
  }
  void SetPingPong(double p) { mPP = Clamped01(p); }
  // Imported sounds (original filter types), as measured on Synth1: tone and low cut sit inside the loop (every repeat
  // goes through them once more), and in ping-pong the step to the right side keeps the level, the feedback acting once
  // per round trip.
  void SetOriginal(bool on) { mOrig = on; }
  void SetDamp(double d) { mDamp = Clamped01(d); }
  // Extra taps n = 0, 1: time = share of the echo time, level 0 = off, pan = balance.
  void SetTap(int n, double time, double level, double pan)
  {
    mTapTime[n] = time < 0.01 ? 0.01 : (time > 1.0 ? 1.0 : time);
    mTapLvl[n] = Clamped01(level);
    mTapPan[n] = pan < -1.0 ? -1.0 : (pan > 1.0 ? 1.0 : pan);
  }
  // Wow & flutter of the tape transport on the read position (both channels read the same position).
  void SetWobble(double wowMs, double wowHz, double flutMs, double flutHz) { mWob.SetWow(wowMs, wowHz); mWob.SetFlutter(flutMs, flutHz); }
  // Tape saturation of the repeats on the read side; amount 0 = off (exact identity).
  void SetSaturation(double a) { mSat.SetAmount(a); }
  void Clear() { mL.Clear(); mR.Clear(); mLpL = mLpR = mTnL = mTnR = mHpL = mHpR = 0.0; }

  // x = mono input; returns the wet-only stereo signal: the first echo has the level of the input, the repeats follow
  // the feedback.
  void Process(double x, double& wetL, double& wetR) { Process(x, x, wetL, wetR); }
  // Stereo input: each side feeds its own line, cross swaps them, ping-pong takes the sum on the left.
  void Process(double inL, double inR, double& wetL, double& wetR)
  {
    mCur += (mTarget - mCur) * 0.0008;   // tape-style glide when the time changes
    double dl = mCur, dr = mRight == kRightDouble ? 2.0 * mCur : mCur;
    if (mRight == kRightOwn) { mCurR += (mTargetR - mCurR) * 0.0008; dr = mCurR; }
    else mCurR = dr;   // an own time glides on from here
    if (mSpread != mSpreadT) { mSpread += (mSpreadT - mSpread) * 0.0008; if (std::fabs(mSpreadT - mSpread) < 1e-6) mSpread = mSpreadT; }
    if (mSpread > 0.0) dr += mSpread; else if (mSpread < 0.0) dl -= mSpread;
    if (mWob.Active()) { const double w = mWob.Step(); dl += w; dr += w; }   // wow & flutter on the read position; depth 0 keeps the plain mCur (exact identity)
    const double oL = mSat.Process(mL.Read(dl)), oR = mSat.Process(mR.Read(dr));   // playback through the saturation stage
    double fL = oL, fR = oR;
    if (mOrig) Filter(fL, fR);
    const double a = 1.0 - mDamp * 0.85;   // one-pole lowpass in the feedback path
    mLpL += a * (fL - mLpL);
    mLpR += a * (fR - mLpR);
    // pp = 0: two parallel mono echoes; pp = 1: the repeat alternates between the channels (input enters left).
    if (mCross) { mL.Write(inR + mFb * mLpR); mR.Write(inL + mFb * mLpL); }
    else if (mOrig && mPP >= 0.999)   // the feedback is set per side here, so the round trip is its square
    {
      mL.Write(0.5 * (inL + inR) + mFb * mFb * mLpR);
      mR.Write(mLpL);
    }
    else
    {
      mL.Write(inL + mPP * (0.5 * (inL + inR) - inL) + mFb * ((1.0 - mPP) * mLpL + mPP * mLpR));
      mR.Write(mFb * ((1.0 - mPP) * mLpR + mPP * mLpL) + (1.0 - mPP) * inR);
    }
    double sL = fL, sR = fR;
    for (int n = 0; n < 2; ++n)
    {
      if (mTapLvl[n] <= 0.0) continue;   // off: exact identity
      const double tl = dl * mTapTime[n], tr = dr * mTapTime[n];
      sL += mTapLvl[n] * (mTapPan[n] > 0.0 ? 1.0 - mTapPan[n] : 1.0) * mL.Read(tl < 2.0 ? 2.0 : tl);
      sR += mTapLvl[n] * (mTapPan[n] < 0.0 ? 1.0 + mTapPan[n] : 1.0) * mR.Read(tr < 2.0 ? 2.0 : tr);
    }
    if (!mOrig) Filter(sL, sR);
    wetL = sL; wetR = sR;
  }

private:
  void Filter(double& l, double& r)
  {
    if (mToneK > 0.0) { mTnL += mToneK * (l - mTnL); mTnR += mToneK * (r - mTnR); l = mTnL; r = mTnR; }
    if (mCutK > 0.0) { mHpL += mCutK * (l - mHpL); mHpR += mCutK * (r - mHpR); l -= mHpL; r -= mHpR; }
  }
  double Clamp(double d) const { const double mx = kMaxSec * mSr - 8.0; return d < 2.0 ? 2.0 : (d > mx ? mx : d); }
  double mSr = 44100.0, mTimeSec = 0.35, mCur = 15000.0, mTarget = 15000.0;
  double mFb = 0.45, mPP = 0.0, mDamp = 0.3, mLpL = 0.0, mLpR = 0.0, mToneK = 0.0, mTnL = 0.0, mTnR = 0.0;
  double mTapTime[2] = { 0.5, 0.75 }, mTapLvl[2] = {}, mTapPan[2] = {};
  int mRight = kRightSame;
  double mRightSec = 0.35, mCurR = 15000.0, mTargetR = 15000.0;
  double mSpread = 0.0, mSpreadT = 0.0, mSpreadMs = 0.0;
  bool mCross = false, mOrig = false;
  double mCutK = 0.0, mHpL = 0.0, mHpR = 0.0;
  FracLine mL, mR;
  TapeWobble mWob;
  TapeSat mSat;
};

// --- Stereo hall: FreeVerb topology (8 parallel damped combs -> 4 series allpasses) per side + predelay.
class StereoHall
{
public:
  void SetSampleRate(double sr) { mSr = sr > 0.0 ? sr : 44100.0; Rebuild(); }
  void SetSize(double s) { mSize = Clamped01(s); }
  void SetDamping(double d) { mDamp = Clamped01(d); }
  void SetWidth(double w) { mWidth = Clamped01(w); }
  void Clear()
  {
    for (int i = 0; i < 8; ++i) for (Comb* c : { &mCombL[i], &mCombR[i] }) { for (double& v : c->b) v = 0.0; c->store = 0.0; c->ap = 0.0; c->i = 0; }
    for (int i = 0; i < 4; ++i) for (Allpass* a : { &mAllL[i], &mAllR[i] }) { for (double& v : a->b) v = 0.0; a->i = 0; }
    mPreLine.Clear();
    mCutLp = 0.0; mHiLp = 0.0; mModPhase = 0.0; mModCount = 0; mSwaying = false;
    for (int i = 0; i < 16; ++i) mOff[i] = mOffStep[i] = 0.0;
  }
  // The read point of every comb sways by up to kSwaySamples, each comb at its own phase, so the resonances of the
  // hall do not stand still. depth 0 reads the plain line.
  void SetModulation(double depth, double hz)
  {
    mModDepth = Clamped01(depth);
    mModInc = (hz < 0.05 ? 0.05 : (hz > 5.0 ? 5.0 : hz)) / mSr;
  }
  void SetLowCut(double hz) { mCutK = hz <= 20.0 ? 0.0 : 1.0 - std::exp(-2.0 * 3.14159265358979323846 * (hz > 2000.0 ? 2000.0 : hz) / mSr); }
  // One-pole low-pass in front of the hall, 20000 Hz = off.
  void SetHighCut(double hz) { mHiK = hz >= 20000.0 ? 0.0 : 1.0 - std::exp(-2.0 * 3.14159265358979323846 * (hz < 500.0 ? 500.0 : hz) / mSr); }
  // Lossless loop with the input shut: the tail stands.
  void SetFreeze(bool on)
  {
    if (on && !mFreeze) for (int i = 0; i < 16; ++i) { mOff[i] = std::floor(mOff[i] + 0.5); mOffStep[i] = 0.0; }
    if (!on && mFreeze) mModCount = 0;
    mFreeze = on;
  }
  void SetPreDelayMs(double ms)
  {
    const double c = ms < 0.0 ? 0.0 : (ms > 200.0 ? 200.0 : ms);
    mPre = c * mSr / 1000.0;
  }

  // mono in -> stereo wet out
  void Process(double x, double& wetL, double& wetR)
  {
    if (mCutK > 0.0) { mCutLp += mCutK * (x - mCutLp); x -= mCutLp; }
    if (mHiK > 0.0) { mHiLp += mHiK * (x - mHiLp); x = mHiLp; }
    mPreLine.Write(x);
    const double in = mFreeze ? 0.0 : (mPre >= 1.0 ? mPreLine.Read(mPre) : x) * 0.015;
    const double fb = mFreeze ? 1.0 : 0.75 + 0.245 * mSize;         // comb feedback: 0.75 .. 0.995 (size 1 = very long ambient tail)
    const double damp = mFreeze ? 0.0 : mDamp * 0.4, damp1 = 1.0 - damp;
    if (!mFreeze && (mModDepth > 0.0 || mSwaying)) Sway();
    double l = 0.0, r = 0.0;
    if (mSwaying)
    {
      for (int i = 0; i < 8; ++i)
      {
        l += SwayComb(mCombL[i], mOff[2 * i], in, fb, damp, damp1);
        r += SwayComb(mCombR[i], mOff[2 * i + 1], in, fb, damp, damp1);
        mOff[2 * i] += mOffStep[2 * i]; mOff[2 * i + 1] += mOffStep[2 * i + 1];
      }
    }
    else
    {
      for (int i = 0; i < 8; ++i)
      {
        l += CombProcess(mCombL[i], in, fb, damp, damp1);
        r += CombProcess(mCombR[i], in, fb, damp, damp1);
      }
    }
    for (int i = 0; i < 4; ++i) { l = AllpassProcess(mAllL[i], l); r = AllpassProcess(mAllR[i], r); }
    const double w1 = 0.5 * (1.0 + mWidth), w2 = 0.5 * (1.0 - mWidth);
    wetL = (l * w1 + r * w2) * 3.0;
    wetR = (r * w1 + l * w2) * 3.0;
  }

private:
  struct Comb { std::vector<double> b; size_t i = 0; double store = 0.0, ap = 0.0; };
  struct Allpass { std::vector<double> b; size_t i = 0; };

  static double CombProcess(Comb& c, double in, double fb, double damp, double damp1)
  {
    const double out = c.b[c.i];
    c.store = out * damp1 + c.store * damp;
    c.b[c.i] = in + c.store * fb;
    if (++c.i == c.b.size()) c.i = 0;
    return out;
  }
  // Comb read `off` samples short of the full length. Between two samples a first-order all-pass interpolates: it keeps
  // the level at every frequency, so a swaying tail does not get duller with each pass.
  static double SwayComb(Comb& c, double off, double in, double fb, double damp, double damp1)
  {
    const size_t n = c.b.size();
    double out;
    if (off == std::floor(off))
    {
      size_t a = c.i + static_cast<size_t>(off); if (a >= n) a -= n;
      out = c.b[a];
    }
    else
    {
      const double len = static_cast<double>(n) - off;          // the wanted delay
      const size_t m = static_cast<size_t>(len - 0.5);          // whole part, the all-pass adds 0.5 .. 1.5
      const double d = len - static_cast<double>(m), eta = (1.0 - d) / (1.0 + d);
      size_t a = c.i + n - m; if (a >= n) a -= n;
      out = eta * (c.b[a] - c.ap) + c.b[a == 0 ? n - 1 : a - 1];
    }
    c.ap = out;
    c.store = out * damp1 + c.store * damp;
    c.b[c.i] = in + c.store * fb;
    if (++c.i == n) c.i = 0;
    return out;
  }
  // New sway targets every kSwayStep samples, straight lines in between.
  void Sway()
  {
    if (mModCount-- > 0) return;
    mModCount = kSwayStep - 1;
    bool moving = mModDepth > 0.0;
    mModPhase += mModInc * kSwayStep; mModPhase -= std::floor(mModPhase);
    const double reach = kSwaySamples * mSr / 44100.0 * mModDepth;
    for (int i = 0; i < 16; ++i)
    {
      const double to = mModDepth > 0.0 ? 1.0 + reach * 0.5 * (1.0 + std::sin(2.0 * 3.14159265358979323846 * (mModPhase + i / 16.0))) : 0.0;
      if (!mSwaying) mOff[i] = mModDepth > 0.0 ? 1.0 : 0.0;
      mOffStep[i] = (to - mOff[i]) / kSwayStep;
      if (mOff[i] != 0.0) moving = true;
    }
    mSwaying = moving;
  }

  static double AllpassProcess(Allpass& a, double in)
  {
    const double bo = a.b[a.i];
    const double out = -in + bo;
    a.b[a.i] = in + bo * 0.5;
    if (++a.i == a.b.size()) a.i = 0;
    return out;
  }

  void Rebuild()
  {
    static const int kComb[8] = { 1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617 };
    static const int kAll[4] = { 556, 441, 341, 225 };
    const double f = mSr / 44100.0;
    for (int i = 0; i < 8; ++i)
    {
      mCombL[i].b.assign(static_cast<size_t>(std::llround(kComb[i] * f)), 0.0); mCombL[i].i = 0; mCombL[i].store = 0.0;
      mCombR[i].b.assign(static_cast<size_t>(std::llround((kComb[i] + 23) * f)), 0.0); mCombR[i].i = 0; mCombR[i].store = 0.0;
    }
    for (int i = 0; i < 4; ++i)
    {
      mAllL[i].b.assign(static_cast<size_t>(std::llround(kAll[i] * f)), 0.0); mAllL[i].i = 0;
      mAllR[i].b.assign(static_cast<size_t>(std::llround((kAll[i] + 23) * f)), 0.0); mAllR[i].i = 0;
    }
    mPreLine.Resize(static_cast<size_t>(0.21 * mSr));
  }

  static constexpr int kSwayStep = 16;
  static constexpr double kSwaySamples = 24.0;   // peak sway at full depth, at 44.1 kHz
  double mSr = 44100.0, mSize = 0.6, mDamp = 0.5, mWidth = 1.0, mPre = 0.0;
  double mHiK = 0.0, mHiLp = 0.0;
  double mCutK = 0.0, mCutLp = 0.0, mModDepth = 0.0, mModInc = 0.5 / 44100.0, mModPhase = 0.0, mOff[16] = {}, mOffStep[16] = {};
  int mModCount = 0;
  bool mSwaying = false, mFreeze = false;
  Comb mCombL[8], mCombR[8];
  Allpass mAllL[4], mAllR[4];
  FracLine mPreLine;
};

// --- DC blocker (one-pole highpass ~3.5 Hz): saturating ladders with asymmetric waves and long drones leave a DC offset that
// eats headroom; this removes it without touching the audible band.
class DcBlocker
{
public:
  double Process(double x) { return Step(x, false); }
  // Moog mode only: once the input has been exactly zero for kSilenceN samples or more, the stored charge bleeds off with
  // a fast pole instead of ringing on with the 0.9995 pole (tau = 41.7 ms at 48 kHz); a short release would otherwise
  // leave a tail of several hundred milliseconds after the voice is already silent. The bleed never steps - the output
  // keeps decaying from its current value, only faster. While any input sounds, Step() computes what it always computes.
  double Process(double x, bool silenceBleed) { return Step(x, silenceBleed); }
  void Reset() { mX1 = mY1 = 0.0; mZeroRun = 0; }
private:
  static constexpr int kSilenceN = 8;      // consecutive exactly-zero input samples before the bleed starts
  static constexpr double kBleedP = 0.9;   // fast pole while silent: tau ~ 0.2 ms at 48 kHz
  double Step(double x, bool bleed)
  {
    mZeroRun = x == 0.0 ? (mZeroRun < kSilenceN ? mZeroRun + 1 : kSilenceN) : 0;
    const double p = bleed && mZeroRun >= kSilenceN ? kBleedP : 0.9995;
    const double y = x - mX1 + p * mY1;
    mX1 = x; mY1 = y;
    return y;
  }
  double mX1 = 0.0, mY1 = 0.0;
  int mZeroRun = 0;
};

// --- Equalizer: a parametric bell and a 12 dB tone filter in series, both channels (state-variable form, bilinear).
// The settings glide, so a turned knob does not crackle. At rest with level 0 dB and tone 0 nothing runs.
// Linkwitz-Riley crossover of 4th order (two Butterworth halves in series) for one channel: low and high add up to an
// all-pass of the input, so bands that are left alone sum to a flat response.
struct CompCrossover
{
  struct Half
  {
    double s1 = 0.0, s2 = 0.0;
    void Run(double x, double g, double& lp, double& hp)
    {
      const double k = 1.4142135623730951, a1 = 1.0 / (1.0 + g * (g + k)), v3 = x - s2;
      const double v1 = a1 * s1 + g * a1 * v3, v2 = s2 + g * a1 * s1 + g * g * a1 * v3;
      s1 = 2.0 * v1 - s1; s2 = 2.0 * v2 - s2;
      if (std::fabs(s1) < 1e-20) s1 = 0.0;
      if (std::fabs(s2) < 1e-20) s2 = 0.0;
      lp = v2; hp = x - k * v1 - v2;
    }
  };
  Half first, low, high;
  void Clear() { first = Half{}; low = Half{}; high = Half{}; }
  void Split(double x, double g, double& outLow, double& outHigh)
  {
    double lp, hp, other;
    first.Run(x, g, lp, hp);
    low.Run(lp, g, outLow, other);
    high.Run(hp, g, other, outHigh);
  }
};

// Stereo-linked peak compressor. Amount lowers the threshold (-6 down to -36 dBFS) and raises the ratio (1 up to 10 : 1)
// together; mix blends the compressed signal with the untouched one.
// Multi splits at 200 Hz and 2.5 kHz: every band has its own detector and gain, Up also lifts what is quiet in a band.
class StereoComp
{
public:
  void SetSampleRate(double sr)
  {
    mSr = sr > 0.0 ? sr : 44100.0; mSmooth = 1.0 - std::exp(-1.0 / (0.01 * mSr));
    mG1 = std::tan(3.14159265358979323846 * 200.0 / mSr); mG2 = std::tan(3.14159265358979323846 * std::min(2500.0, 0.45 * mSr) / mSr);
    Clear();
  }
  void SetMulti(bool multi, double lowDb, double midDb, double highDb, double up, bool snap)
  {
    mBlendT = multi ? 1.0 : 0.0;
    const double db[3] = { lowDb, midDb, highDb };
    for (int b = 0; b < 3; b++) mBandT[b] = db[b] < -12.0 ? -12.0 : (db[b] > 12.0 ? 12.0 : db[b]);
    mUpT = Clamped01(up);
    if (snap) { mBlend = mBlendT; mUp = mUpT; for (int b = 0; b < 3; b++) mBand[b] = mBandT[b]; }
  }
  // Imported sounds: the compressor of the original (measured, within 0.2 %). The mean E of the rectified signal, one
  // pole with the attack time in both directions (the release has no part), and the gain G / (1 + k E): G = the level
  // setting, k = the amount setting as (100 amount - 40) dB.
  void SetOriginal(bool on) { mOrig = on; }
  void Set(double amount, double attackMs, double releaseMs, double mix, double levelDb, bool snap)
  {
    const double rel = releaseMs < 10.0 ? 10.0 : (releaseMs > 2000.0 ? 2000.0 : releaseMs);
    mRelease = 1.0 - std::exp(-1.0 / (rel / 1000.0 * mSr));
    mMixT = Clamped01(mix);
    mAmountT = amount < 0.0 ? 0.0 : (amount > 2.0 ? 2.0 : amount);   // above 1 the threshold keeps going down
    mLevelT = levelDb < -48.0 ? -48.0 : (levelDb > 60.0 ? 60.0 : levelDb);
    const double a = attackMs < 0.1 ? 0.1 : (attackMs > 200.0 ? 200.0 : attackMs);
    mAttack = 1.0 - std::exp(-1.0 / (a * 0.001 * mSr));
    if (snap) { mAmount = mAmountT; mLevel = mLevelT; mMix = mMixT; }
  }
  bool Active() const { return mBlend != 0.0 || mBlendT != 0.0 || mAmount != 0.0 || mAmountT != 0.0 || mLevel != 0.0 || mLevelT != 0.0; }
  void Clear()
  {
    mEnv = 0.0;
    for (int b = 0; b < 3; b++) { mBandEnv[b] = 0.0; mMostDb[b] = 0.0; mMostUp[b] = 0.0; }
    for (int c = 0; c < 2; c++) { mSplitLow[c].Clear(); mSplitHigh[c].Clear(); mAlign[c].Clear(); }
  }
  void Process(double& l, double& r)
  {
    Glide(mAmount, mAmountT); Glide(mLevel, mLevelT); Glide(mMix, mMixT); Glide(mBlend, mBlendT);
    if (mBlend == 0.0) { Single(l, r); return; }
    double ml = l, mr = r;
    Multi(ml, mr);
    if (mBlend < 1.0) { Single(l, r); l += mBlend * (ml - l); r += mBlend * (mr - r); }
    else { l = ml; r = mr; }
  }

private:
  // share of the overshoot that is taken away: 10:1 at full amount, towards a limiter above it
  double Slope() const { return std::min(0.97, 0.9 * mAmount); }

  void Single(double& l, double& r)
  {
    const double peak = std::max(std::fabs(l), std::fabs(r));
    if (mOrig)
    {
      mEnv += (0.5 * (std::fabs(l) + std::fabs(r)) - mEnv) * mAttack;
      if (mEnv < 1e-12) mEnv = 0.0;
      double g = std::pow(10.0, mLevel / 20.0) / (1.0 + std::pow(10.0, 5.0 * mAmount - 2.0) * mEnv);
      if (mMix < 1.0) g = 1.0 + mMix * (g - 1.0);
      l *= g; r *= g;
      return;
    }
    mEnv += (peak - mEnv) * (peak > mEnv ? mAttack : mRelease);
    if (mEnv < 1e-12) mEnv = 0.0;
    const double threshold = -6.0 - 30.0 * mAmount, over = mEnv > 0.0 ? 20.0 * std::log10(mEnv) - threshold : -1.0;
    double db = mLevel;
    if (over > 0.0)
    {
      const double cut = Slope() * over;
      db -= cut;
      if (cut > mMostDb[0]) mMostDb[0] = cut;
    }
    double g = std::pow(10.0, db / 20.0);
    if (mMix < 1.0) g = 1.0 + mMix * (g - 1.0);
    l *= g; r *= g;
  }

  void Multi(double& l, double& r)
  {
    Glide(mUp, mUpT);
    double band[3][2];
    const double in[2] = { l, r };
    for (int c = 0; c < 2; c++)
    {
      double low, rest, a, b;
      mSplitLow[c].Split(in[c], mG1, low, rest);
      mAlign[c].Split(low, mG2, a, b);              // the low band goes through the second split's all-pass as well
      band[0][c] = a + b;
      mSplitHigh[c].Split(rest, mG2, band[1][c], band[2][c]);
    }
    const double threshold = -6.0 - 30.0 * mAmount;
    l = 0.0; r = 0.0;
    for (int b = 0; b < 3; b++)
    {
      Glide(mBand[b], mBandT[b]);
      const double peak = std::max(std::fabs(band[b][0]), std::fabs(band[b][1]));
      double& env = mBandEnv[b];
      env += (peak - env) * (peak > env ? mAttack : mRelease);
      if (env < 1e-12) env = 0.0;
      const double envDb = env > 0.0 ? 20.0 * std::log10(env) : -240.0;
      double change = 0.0;
      if (envDb > threshold) change = -Slope() * (envDb - threshold);
      // Up: below -30 dBFS the band is lifted, at most 18 dB, fading out again towards -80 dBFS so that silence stays.
      if (mUp > 0.0 && envDb < -30.0 && envDb > -80.0)
        change += mUp * std::min(18.0, 0.6 * (-30.0 - envDb)) * std::min(1.0, (envDb + 80.0) / 20.0);
      if (-change > mMostDb[b]) mMostDb[b] = -change;
      if (change > mMostUp[b]) mMostUp[b] = change;
      double g = std::pow(10.0, (change + mBand[b] + mLevel) / 20.0);
      if (mMix < 1.0) g = 1.0 + mMix * (g - 1.0);   // the dry share runs through the same split, so it stays in phase
      l += g * band[b][0]; r += g * band[b][1];
    }
  }

public:
  // The most the compressor has taken away / added in a band since the last call, in dB of the blended signal (Level
  // and the band levels not counted). Single mode reports in band 0.
  double TakeReductionDb(int band = 0)
  {
    const double most = mMostDb[band];
    mMostDb[band] = 0.0;
    return most > 0.0 ? -20.0 * std::log10(1.0 + mMix * (std::pow(10.0, -most / 20.0) - 1.0)) : 0.0;
  }
  double TakeBoostDb(int band)
  {
    const double most = mMostUp[band];
    mMostUp[band] = 0.0;
    return most > 0.0 ? 20.0 * std::log10(1.0 + mMix * (std::pow(10.0, most / 20.0) - 1.0)) : 0.0;
  }

private:
  void Glide(double& v, double target) const { if (v != target) { v += (target - v) * mSmooth; if (std::fabs(target - v) < 1e-6) v = target; } }
  CompCrossover mSplitLow[2], mSplitHigh[2], mAlign[2];
  double mG1 = 0.0, mG2 = 0.0, mBlend = 0.0, mBlendT = 0.0, mUp = 0.0, mUpT = 0.0;
  double mBand[3] = {}, mBandT[3] = {}, mBandEnv[3] = {}, mMostDb[3] = {}, mMostUp[3] = {};
  double mSr = 44100.0, mSmooth = 1.0, mRelease = 1.0, mAttack = 1.0, mEnv = 0.0;
  bool mOrig = false;
  double mAmount = 0.0, mAmountT = 0.0, mLevel = 0.0, mLevelT = 0.0, mMix = 1.0, mMixT = 1.0;
};

// Ring modulator over both channels with one sine carrier.
class StereoRing
{
public:
  void SetSampleRate(double sr) { mSr = sr > 0.0 ? sr : 44100.0; mSmooth = 1.0 - std::exp(-1.0 / (0.01 * mSr)); Clear(); }
  void Set(double mix, double hz, bool snap)
  {
    mMixT = mix < 0.0 ? 0.0 : (mix > 1.0 ? 1.0 : mix);
    mInc = (hz < 1.0 ? 1.0 : (hz > 8000.0 ? 8000.0 : hz)) / mSr;
    if (snap) mMix = mMixT;
  }
  bool Active() const { return mMix != 0.0 || mMixT != 0.0; }
  void Clear() { mPhase = 0.0; }
  void Process(double& l, double& r)
  {
    if (mMix != mMixT) { mMix += (mMixT - mMix) * mSmooth; if (std::fabs(mMixT - mMix) < 1e-6) mMix = mMixT; }
    mPhase += mInc; if (mPhase >= 1.0) mPhase -= 1.0;
    const double g = 1.0 - mMix + mMix * std::sin(2.0 * 3.14159265358979323846 * mPhase);
    l *= g; r *= g;
  }

private:
  double mSr = 44100.0, mSmooth = 1.0, mInc = 0.01, mPhase = 0.0, mMix = 0.0, mMixT = 0.0;
};

class StereoEq
{
public:
  void SetSampleRate(double sr) { mSr = sr > 0.0 ? sr : 44100.0; mSmooth = 1.0 - std::exp(-kStep / (0.01 * mSr)); Update(); Clear(); }
  void Set(double levelDb, double freqHz, double q, double tone, bool snap)
  {
    mLevelT = levelDb < -25.5 ? -25.5 : (levelDb > 25.5 ? 25.5 : levelDb);
    mFreqT = std::log(freqHz < 20.0 ? 20.0 : (freqHz > 20000.0 ? 20000.0 : freqHz));
    mQT = q < 0.3 ? 0.3 : (q > 8.0 ? 8.0 : q);
    mToneT = tone < -1.0 ? -1.0 : (tone > 1.0 ? 1.0 : tone);
    if (snap) { mLevel = mLevelT; mFreq = mFreqT; mQ = mQT; mTone = mToneT; }
    mMoving = mLevel != mLevelT || mFreq != mFreqT || mQ != mQT || mTone != mToneT;
    Update();
  }
  // Imported sounds (original filter types): the tone knob is the one of Synth1, two 6 dB filters. Its centre is the
  // lowpass at 13580 Hz that the voice already has, so this stage only does what differs from that.
  void SetOriginal(bool on) { if (on != mOrig) { mOrig = on; mCut = Stage(); mOne = One(); Update(); } }
  bool Active() const { return mMoving || mLevel != 0.0 || mTone != 0.0; }
  void Clear() { mBell = Stage(); mCut = Stage(); mOne = One(); mCount = 0; }

  void Process(double& l, double& r)
  {
    if (mMoving && ++mCount >= kStep) { mCount = 0; Glide(); }
    if (mLevel != 0.0) { l = Bell(l, 0); r = Bell(r, 1); } else mBell = Stage();
    if (mTone == 0.0) { mCut = Stage(); mOne = One(); }
    else if (mOrig) { l = Original(l, 0); r = Original(r, 1); }
    else { l = Cut(l, 0); r = Cut(r, 1); }
  }

  // Corner frequency of the tone filter at a tone setting other than 0.
  static double ToneHz(double tone) { return tone < 0.0 ? 20000.0 * std::pow(0.01, -tone) : 20.0 * std::pow(200.0, tone); }

private:
  struct Stage { double a[2] = {}, b[2] = {}; };
  struct Coef { double a1 = 0.0, a2 = 0.0, a3 = 0.0, k = 1.0, m = 0.0; };

  static Coef Make(double g, double k)
  {
    Coef c; c.k = k; c.a1 = 1.0 / (1.0 + g * (g + k)); c.a2 = g * c.a1; c.a3 = g * c.a2;
    return c;
  }
  double Warp(double hz) const { return std::tan(3.14159265358979323846 * (hz < 0.45 * mSr ? hz : 0.45 * mSr) / mSr); }
  void Update()
  {
    const double amp = std::pow(10.0, mLevel / 40.0);
    // imported sounds: the original takes the width of the band from the frequency itself, not from its sine
    const double w0 = 2.0 * 3.14159265358979323846 * std::min(std::exp(mFreq), 0.45 * mSr) / mSr;
    mB = Make(Warp(std::exp(mFreq)), (mOrig ? w0 / std::sin(w0) : 1.0) / (mQ * amp));
    mB.m = mB.k * (amp * amp - 1.0);
    if (mTone != 0.0 && !mOrig) mC = Make(Warp(ToneHz(mTone)), 1.41421356237309504880);
    if (mTone != 0.0 && mOrig) UpdateOne();
  }
  // Synth1's tone over its knob (0..127, centre 64): below, a lowpass whose bilinear gain g runs through the measured
  // points; above, a highpass instead of the 13580 Hz lowpass. Both are divided by that lowpass.
  void UpdateOne()
  {
    static const double kLp[5] = { 0.0140, 0.046, 0.150, 0.472, 1.45 };   // knob 0, 16, 32, 48, 64
    const double base = Warp(13580.0), scale = base / std::tan(3.14159265358979323846 * 13580.0 / 44100.0);
    mHigh = mTone > 0.0;
    if (!mHigh)
    {
      const double k = 4.0 * (1.0 + mTone), at = k < 0.0 ? 0.0 : k;
      const int i = at >= 3.0 ? 3 : static_cast<int>(at);
      const double g = scale * kLp[i] * std::pow(kLp[i + 1] / kLp[i], at - i);
      const double r = g / base / (1.0 + g);
      mB0 = r * (1.0 + base); mB1 = -r * (1.0 - base); mP = (1.0 - g) / (1.0 + g);
    }
    else
    {
      const double g = scale * 0.02035 * std::pow(5.25, (63.0 * mTone - 32.0) / 16.0);
      const double r = 0.5 * 1.95 / (1.0 + g) / base;
      mB0 = r * (1.0 + base); mB1 = -r * (1.0 - base); mP = (1.0 - g) / (1.0 + g);
    }
  }
  double Original(double x, int ch)
  {
    double in = x;
    if (mHigh) { in = x - mOne.x[ch]; mOne.x[ch] = x; }   // the zero of the highpass
    double y = mB0 * in + mB1 * mOne.u[ch] + mP * mOne.y[ch];
    mOne.u[ch] = in; mOne.y[ch] = std::fabs(y) < 1e-20 ? 0.0 : y;
    if (mHigh) { y -= 0.95 * mOne.z[ch]; mOne.z[ch] = std::fabs(y) < 1e-20 ? 0.0 : y; }   // nearly the pole at Nyquist of the inverted lowpass
    return y;
  }
  void Glide()
  {
    bool moving = false;
    auto step = [&](double& v, double target, double eps) { v += mSmooth * (target - v); if (std::fabs(target - v) < eps) v = target; else moving = true; };
    step(mLevel, mLevelT, 1e-3); step(mFreq, mFreqT, 1e-4); step(mQ, mQT, 1e-3); step(mTone, mToneT, 1e-4);
    mMoving = moving;
    Update();
  }
  static void Tick(const Coef& c, Stage& s, int ch, double x, double& v1, double& v2)
  {
    const double v3 = x - s.b[ch];
    v1 = c.a1 * s.a[ch] + c.a2 * v3;
    v2 = s.b[ch] + c.a2 * s.a[ch] + c.a3 * v3;
    s.a[ch] = 2.0 * v1 - s.a[ch]; s.b[ch] = 2.0 * v2 - s.b[ch];
    if (std::fabs(s.a[ch]) < 1e-20) s.a[ch] = 0.0;
    if (std::fabs(s.b[ch]) < 1e-20) s.b[ch] = 0.0;
  }
  double Bell(double x, int ch) { double v1, v2; Tick(mB, mBell, ch, x, v1, v2); return x + mB.m * v1; }
  double Cut(double x, int ch) { double v1, v2; Tick(mC, mCut, ch, x, v1, v2); return mTone < 0.0 ? v2 : x - mC.k * v1 - v2; }

  static constexpr int kStep = 16;
  double mSr = 44100.0, mSmooth = 1.0;
  double mLevel = 0.0, mFreq = 6.907755278982137, mQ = 1.0, mTone = 0.0;
  double mLevelT = 0.0, mFreqT = 6.907755278982137, mQT = 1.0, mToneT = 0.0;
  bool mMoving = false;
  int mCount = 0;
  Coef mB, mC;
  Stage mBell, mCut;
  struct One { double x[2] = {}, u[2] = {}, y[2] = {}, z[2] = {}; };
  One mOne;
  double mB0 = 1.0, mB1 = 0.0, mP = 0.0;
  bool mOrig = false, mHigh = false;
};

// --- The chain.
// Look-ahead peak limiter, after DrumGroover's: the gain each incoming sample needs is min-filtered over the look-ahead
// and then averaged over it, so the gain is already down when the peak leaves the delay; release is a one-pole recovery.
// Look-ahead peak limiter: the gain each incoming sample needs is min-filtered over the look-ahead
class StereoLimiter
{
public:
  static constexpr int kMaxLook = 2048;   // 10 ms at 192 kHz
  // Look-ahead length in samples; the delay of the stage is one less.
  static int Look(double attackMs, double sr) { const int n = static_cast<int>(std::lround(std::min(5.0, std::max(0.05, attackMs)) * 1e-3 * sr)); return std::max(1, std::min(kMaxLook, n)); }
  void Set(bool on, double ceilingDb, double attackMs, double releaseMs, double sr)
  {
    mOn = on;
    mCeiling = std::pow(10.0, std::min(12.0, std::max(-60.0, ceilingDb)) / 20.0);
    mRel = std::exp(-1.0 / (std::min(500.0, std::max(1.0, releaseMs)) * 1e-3 * sr));
    const int n = on ? Look(attackMs, sr) : 1;
    if (n != mL) { mL = n; Clear(); }
  }
  void Clear()
  {
    mGain = 1.0; mN = 0; mHead = 0; mCount = 0; mSum = static_cast<double>(mL);
    std::fill(mDl, mDl + kMaxLook, 0.0); std::fill(mDr, mDr + kMaxLook, 0.0); std::fill(mAvg, mAvg + kMaxLook, 1.0);
  }
  void Process(double& l, double& r)
  {
    const double a = std::max(std::fabs(l), std::fabs(r));
    const double need = mOn && a > mCeiling ? mCeiling / a : 1.0;
    while (mCount > 0 && mVal[(mHead + mCount - 1) % mL] >= need) --mCount;
    while (mCount > 0 && mIdx[mHead] <= mN - mL) { mHead = (mHead + 1) % mL; --mCount; }
    const int tail = (mHead + mCount) % mL;
    mVal[tail] = need; mIdx[tail] = mN; ++mCount;
    const double lowest = mVal[mHead];
    const int w = static_cast<int>(mN % mL);
    mSum += lowest - mAvg[w]; mAvg[w] = lowest;
    if (w == 0) { double s = 0.0; for (int i = 0; i < mL; ++i) s += mAvg[i]; mSum = s; }
    const double ahead = std::min(1.0, mSum / mL);
    mGain = std::min(ahead, 1.0 - (1.0 - mGain) * mRel);
    if (!mOn) mGain = 1.0;
    mDl[w] = l; mDr[w] = r;
    const int out = static_cast<int>((mN + 1) % mL);
    l = mDl[out] * mGain; r = mDr[out] * mGain;
    ++mN;
    if (mOn) { l = std::min(mCeiling, std::max(-mCeiling, l)); r = std::min(mCeiling, std::max(-mCeiling, r)); }   // numeric safety only
  }
  double Gain() const { return mGain; }

private:
  bool mOn = true;
  double mCeiling = 1.0, mRel = 0.0, mGain = 1.0, mSum = 1.0;
  int mL = 1, mHead = 0, mCount = 0;
  long long mN = 0;
  double mDl[kMaxLook] = {}, mDr[kMaxLook] = {}, mVal[kMaxLook] = {}, mAvg[kMaxLook] = {};
  long long mIdx[kMaxLook] = {};
};

// What the limiter did since the last TakeMeter(): peak before and after it, and the lowest gain it applied.
struct LimiterMeter { double in = 0.0, out = 0.0, gain = 1.0, compDb[3] = {}, compUp[3] = {}; };   // compDb/compUp: what the compressor took away/added per band

class StereoFxChain
{
public:
  void SetSampleRate(double sr)
  {
    mSr = sr;
    mChorus.SetSampleRate(sr); for (auto& c : mChorusEcho) c.SetSampleRate(sr); mEcho.SetSampleRate(sr); mHall.SetSampleRate(sr); mPhaser.SetSampleRate(sr); mFlanger.SetSampleRate(sr); mEq.SetSampleRate(sr); mComp.SetSampleRate(sr); mRing.SetSampleRate(sr);
    Apply();
  }

  // Empties every effect. The next SetParams takes gates and output level at once, as before the first sample.
  void Reset()
  {
    for (int i = 0; i < kFxCount; ++i) ClearFx(i);
    mLimiter.Clear(); mMeter = LimiterMeter{};
    mRunning = false; mFading = false;
    mDipping = false; mDip = 1.0;
  }

  // bpm is the tempo the synced echo follows (quarter note = one beat).
  // the sound uses the original filter types (an imported Synth1 sound)
  void SetOriginal(bool on) { mOrigFx = on; mEq.SetOriginal(on); mChorus.SetOriginal(on); for (auto& c : mChorusEcho) c.SetOriginal(on); mEcho.SetOriginal(on); mPhaser.SetOriginal(on); mComp.SetOriginal(on); }
  void SetParams(const FxParams& p, double bpm)
  {
    mP = p; mBpm = bpm > 0.0 ? bpm : 120.0;
    Apply();
  }
  void SetTempo(double bpm)
  {
    const double b = bpm > 0.0 ? bpm : 120.0;
    if (std::fabs(b - mBpm) < 1e-6) return;
    mBpm = b;
    Apply();
  }

  // Mono input.
  void Process(double x, double& outL, double& outR) { Process(x, x, outL, outR); }

  // Stereo input (the voice itself can be stereo through unison): the dry signal stays stereo, the effects are fed
  // from the mono sum and add their own width.
  void Process(double inL, double inR, double& outL, double& outR) { Process(inL, inR, outL, outR, [](double&, double&) {}); }

  // beforeLimiter(l, r) filters the finished signal in place (the DC blocker). Behind the limiter it would raise peaks
  // above the ceiling again.
  template <class Filter>
  void Process(double inL, double inR, double& outL, double& outR, Filter&& beforeLimiter)
  {
    mRunning = true;
    if (mFading) Fade();
    double l = inL, r = inR;
    double tapL = 0.0, tapR = 0.0; bool tapped = false;   // the signal as it entered the chorus, for Echo Feed
    for (int pos = 0; pos < kNumFxSlots; ++pos)
    {
      switch (mOrder[pos])
      {
        case kSlotDist:
          if (mGate[kDist] > 0.0)
          {
            double ql = mShapeL.Process(l), qr = mShapeR.Process(r);
            if (mGate[kDist] < 1.0) { ql = l + mGate[kDist] * (ql - l); qr = r + mGate[kDist] * (qr - r); }
            l = ql; r = qr;
          }
          break;
        case kSlotRing:
          if (mGate[kRing] > 0.0 && mRing.Active())
          {
            double ql = l, qr = r; mRing.Process(ql, qr);
            l += mGate[kRing] * (ql - l); r += mGate[kRing] * (qr - r);
          }
          break;
        case kSlotComp:
          if (mGate[kComp] > 0.0 && mComp.Active())
          {
            double ql = l, qr = r; mComp.Process(ql, qr);
            l += mGate[kComp] * (ql - l); r += mGate[kComp] * (qr - r);
          }
          break;
        case kSlotChorus:
        {
          tapL = l; tapR = r; tapped = true;
          const double mix = mChorusMix * mGate[kChorus];
          if (mix > 0.0)
          {
            // dry stays where it is, wet is the decorrelated stereo ensemble; equal-power blend: the level stays steady
            // over the whole mix range
            double wl, wr; mChorus.Process(0.5 * (l + r), wl, wr);
            const double ang = mix * 0.78539816339744830962, dry = std::cos(ang), wet = std::sin(ang);
            l = l * dry + wl * wet;
            r = r * dry + wr * wet;
          }
          break;
        }
        case kSlotPhaser:  mPhaser.Process(l, r, l, r); break;    // in place, mix 0 = bypass
        case kSlotFlanger: mFlanger.Process(l, r, l, r); break;
        case kSlotEcho:
        {
          const double mix = mDelayMix * mGate[kDelay];
          if (mix > 0.0)
          {
            // Echo Feed: 0 = fed from the signal at this place, 1 = from before the chorus (the echoes then do not
            // depend on the chorus); without a chorus in front of the echo both are the same. The direct signal stays,
            // the mix is the level of the first echo.
            const double fl = tapped ? tapL : l, fr = tapped ? tapR : r;
            // Imported sounds with chorus and delay (measured): Synth1 does not run them one behind the other. Its
            // echoes are taken from the dry signal and reach the output only through the delay lines of the chorus, at
            // the level of the dry signal whatever the chorus level is.
            const double chorusMix = mChorusMix * mGate[kChorus];
            const bool intoChorus = mOrigFx && tapped && chorusMix > 0.0;
            const double feed = intoChorus ? 1.0 : mDelayFeed;
            double wl, wr; if (mP.delayStereo) mEcho.Process((1.0 - feed) * l + feed * fl, (1.0 - feed) * r + feed * fr, wl, wr);
            else mEcho.Process((1.0 - feed) * 0.5 * (l + r) + feed * (0.5 * (fl + fr)), wl, wr);
            if (intoChorus)
            {
              const double gain = std::cos(chorusMix * 0.78539816339744830962);
              double left, right, unused;
              mChorusEcho[0].Follow(mChorus); mChorusEcho[1].Follow(mChorus);
              mChorusEcho[0].Process(wl, left, unused); mChorusEcho[1].Process(wr, unused, right);
              wl = left * gain; wr = right * gain;
            }
            // above 1 (200 %) the direct signal fades out instead: 2 = echoes only
            const double wet = mix < 1.0 ? mix : 1.0, dry = mix > 1.0 ? 2.0 - mix : 1.0;
            l = l * dry + wl * wet; r = r * dry + wr * wet;
          }
          break;
        }
        case kSlotReverb:
        {
          const double mix = mRevMix * mGate[kRev];
          if (mix > 0.0)
          {
            double wl, wr; mHall.Process(0.5 * (l + r), wl, wr);
            l = l * (1.0 - mix) + wl * mix;
            r = r * (1.0 - mix) + wr * mix;
          }
          break;
        }
        case kSlotEq:   // both channels; its switch fades between the signal with and without it
          if (mGate[kEq] > 0.0 && mEq.Active())
          {
            double ql = l, qr = r; mEq.Process(ql, qr);
            l += mGate[kEq] * (ql - l); r += mGate[kEq] * (qr - r);
          }
          break;
        default: break;
      }
    }
    // a new order takes over in a short dip, so the jump between the two signals does not click
    if (mDipping)
    {
      const double step = 1.0 / (0.008 * (mSr > 0.0 ? mSr : 44100.0));
      if (mOrderCode != mP.fxOrder) { mDip -= step; if (mDip <= 0.0) { mDip = 0.0; TakeOrder(); } }
      else { mDip += step; if (mDip >= 1.0) { mDip = 1.0; mDipping = false; } }
      l *= mDip; r *= mDip;
    }
    // output level of the sound: linear gain behind everything, slewed so a preset change does not click
    mOutGain += (mOutGainTarget - mOutGain) * 0.002;
    outL = l * mOutGain;
    outR = r * mOutGain;
    // stereo width: only the side signal is scaled; at 100 % the samples stay untouched
    if (mWidth != 1.0 || mWidthTarget != 1.0)
    {
      mWidth += (mWidthTarget - mWidth) * 0.002;
      if (std::fabs(mWidthTarget - mWidth) < 1.0e-6) mWidth = mWidthTarget;
      const double mid = 0.5 * (outL + outR), side = 0.5 * (outL - outR) * mWidth;
      outL = mid + side;
      outR = mid - side;
    }
    beforeLimiter(outL, outR);
    mMeter.in = std::max(mMeter.in, std::max(std::fabs(outL), std::fabs(outR)));
    mLimiter.Process(outL, outR);
    mMeter.out = std::max(mMeter.out, std::max(std::fabs(outL), std::fabs(outR)));
    mMeter.gain = std::min(mMeter.gain, mLimiter.Gain());
  }

  LimiterMeter TakeMeter() { LimiterMeter m = mMeter; mMeter = LimiterMeter{}; for (int b = 0; b < 3; b++) { m.compDb[b] = mComp.TakeReductionDb(b); m.compUp[b] = mComp.TakeBoostDb(b); } return m; }
  int LatencySamples() const { return mP.limOn ? StereoLimiter::Look(mP.limAttackMs, mSr) - 1 : 0; }

private:
  enum { kDist, kChorus, kPhaser, kFlanger, kDelay, kRev, kEq, kComp, kRing, kFxCount };

  // On/off gates: 1 = on, 0 = bypassed. A switch fades over ~15 ms (no click); an effect that has faded out is cleared, so
  // switching it on again does not replay an old echo or reverb tail.
  void Fade()
  {
    const double step = 1.0 / (0.015 * (mSr > 0.0 ? mSr : 44100.0));
    bool busy = false;
    for (int i = 0; i < kFxCount; ++i)
    {
      if (mGate[i] == mGateTarget[i]) continue;
      if (mGate[i] < mGateTarget[i]) { mGate[i] += step; if (mGate[i] > mGateTarget[i]) mGate[i] = mGateTarget[i]; }
      else { mGate[i] -= step; if (mGate[i] <= 0.0) { mGate[i] = 0.0; ClearFx(i); } }
      if (i == kPhaser) mPhaser.SetMix(mP.phaserMix * mGate[kPhaser]);
      if (i == kFlanger) mFlanger.SetMix(mP.flangerMix * mGate[kFlanger]);
      if (mGate[i] != mGateTarget[i]) busy = true;
    }
    mFading = busy;
  }
  void TakeOrder() { mOrderCode = mP.fxOrder; FxOrderDecode(mOrderCode, mOrder); }

  void ClearFx(int i)
  {
    if (i == kDist) { mShapeL.Clear(); mShapeR.Clear(); }
    if (i == kChorus) { mChorus.Clear(); for (auto& c : mChorusEcho) c.Clear(); }
    else if (i == kPhaser) mPhaser.Clear();
    else if (i == kFlanger) mFlanger.Clear();
    else if (i == kDelay) mEcho.Clear();
    else if (i == kRev) mHall.Clear();
    else if (i == kEq) mEq.Clear();
    else if (i == kComp) mComp.Clear();
    else if (i == kRing) mRing.Clear();
  }

  void Apply()
  {
    const bool want[kFxCount] = { mP.distOn, mP.chorusOn, mP.phaserOn, mP.flangerOn, mP.delayOn, mP.revOn, mP.eqOn, mP.compOn, mP.ringOn };
    for (int i = 0; i < kFxCount; ++i)
    {
      mGateTarget[i] = want[i] ? 1.0 : 0.0;
      if (!mRunning) mGate[i] = mGateTarget[i];          // before the first sample there is nothing to fade
      else if (mGate[i] != mGateTarget[i]) mFading = true;
    }
    mShapeL.SetType(mP.distType); mShapeR.SetType(mP.distType); mShapeL.SetAmount(mP.distAmount); mShapeR.SetAmount(mP.distAmount);
    for (Shaper* s : { &mShapeL, &mShapeR }) { s->SetReference(mP.distRefDb, mSr); s->SetOutput(mP.distToneHz, mP.distLevelDb, mP.distMix, mSr); s->SetCrush(mP.distBits, mP.distHold); s->SetEdge(mP.distBoostDb, mP.distPeak, mP.distLowCutHz, mP.distToneHz, mSr); }
    mPhaser.SetStages(mP.phaserStages); mPhaser.SetCenter(mP.phaserCenterHz); mPhaser.SetSpread(mP.phaserSpread); mPhaser.SetTriangle(mP.phaserTri); mPhaser.SetRate(SyncedHz(mP.phaserSync, mP.phaserRateHz)); mPhaser.SetDepth(mP.phaserDepth); mPhaser.SetFeedback(mP.phaserFeedback); mPhaser.SetMix(mP.phaserMix * mGate[kPhaser]);
    mFlanger.SetRate(SyncedHz(mP.flangerSync, mP.flangerRateHz)); mFlanger.SetDepthMs(mP.flangerDepthMs); mFlanger.SetFeedback(mP.flangerFeedback); mFlanger.SetMix(mP.flangerMix * mGate[kFlanger]);
    mChorusMix = Clamped01(mP.chorusMix);
    mChorus.SetRate(SyncedHz(mP.chorusSync, mP.chorusRateHz)); mChorus.SetDepthMs(mP.chorusDepthMs); mChorus.SetFeedback(mP.chorusFeedback);
    mChorus.SetDelayMs(mP.chorusDelayMs); mChorus.SetVoices(mP.chorusVoices);
    for (auto& c : mChorusEcho)
    {
      c.SetRate(SyncedHz(mP.chorusSync, mP.chorusRateHz)); c.SetDepthMs(mP.chorusDepthMs); c.SetFeedback(mP.chorusFeedback);
      c.SetDelayMs(mP.chorusDelayMs); c.SetVoices(mP.chorusVoices);
    }
    const double beats = DelaySyncBeats(mP.delaySyncDiv);
    mEcho.SetTimeSec(beats > 0.0 ? beats * 60.0 / mBpm : mP.delayTimeMs / 1000.0);
    const double rightBeats = DelaySyncBeats(mP.delayRight - 1);   // delayRight 2.. = note value 1..
    mEcho.SetRight(mP.delayRight == 1 ? PingPongEcho::kRightDouble : (rightBeats > 0.0 ? PingPongEcho::kRightOwn : PingPongEcho::kRightSame), rightBeats * 60.0 / mBpm);
    mEcho.SetSpread(mP.delaySpreadMs); mEcho.SetCross(mP.delayCross); mEcho.SetLowCut(mP.delayLowCutHz); mEcho.SetTone(mP.delayToneHz); mDelayFeed = Clamped01(mP.delayFeed);
    mEcho.SetFeedback(mP.delayFeedback); mEcho.SetPingPong(mP.delayPingPong); mEcho.SetDamp(mP.delayDamp);
    mEcho.SetWobble(mP.delayWowDepthMs, mP.delayWowRateHz, mP.delayFlutterDepthMs, mP.delayFlutterRateHz);
    mEcho.SetSaturation(mP.delaySaturate);
    mEcho.SetTap(0, mP.delayTap2Time, mP.delayTap2Level, mP.delayTap2Pan); mEcho.SetTap(1, mP.delayTap3Time, mP.delayTap3Level, mP.delayTap3Pan);
    mDelayMix = mP.delayMix < 0.0 ? 0.0 : (mP.delayMix > 2.0 ? 2.0 : mP.delayMix);
    mHall.SetSize(mP.revSize); mHall.SetDamping(mP.revDamp); mHall.SetWidth(mP.revWidth); mHall.SetPreDelayMs(mP.revPreDelayMs);
    mHall.SetModulation(mP.revModDepth, mP.revModRateHz); mHall.SetLowCut(mP.revLowCutHz); mHall.SetHighCut(mP.revHighCutHz); mHall.SetFreeze(mP.revFreeze);
    mRevMix = Clamped01(mP.revMix);
    mRing.Set(mP.ringMix, mP.ringHz, !mRunning);
    mComp.Set(mP.compAmount, mP.compAttackMs, mP.compReleaseMs, mP.compMix, mP.compLevelDb, !mRunning);
    mComp.SetMulti(mP.compMulti, mP.compLowDb, mP.compMidDb, mP.compHighDb, mP.compUp, !mRunning);
    if (!mRunning) TakeOrder();                       // before the first sample there is nothing to fade
    else if (mP.fxOrder != mOrderCode) mDipping = true;
    mEq.Set(mP.eqLevelDb, mP.eqFreqHz, mP.eqQ, mP.eqTone, !mRunning);
    mOutGainTarget = std::pow(10.0, (mP.outGainDb < -48.0 ? -48.0 : (mP.outGainDb > 48.0 ? 48.0 : mP.outGainDb)) / 20.0);
    if (!mRunning) mOutGain = mOutGainTarget;
    mWidthTarget = !mP.widthOn ? 1.0 : (mP.width < 0.0 ? 0.0 : (mP.width > 2.0 ? 2.0 : mP.width));
    if (!mRunning) mWidth = mWidthTarget;
    mLimiter.Set(mP.limOn, mP.limCeilingDb, mP.limAttackMs, mP.limReleaseMs, mSr);
  }

  // LFO rate of an effect: one period per `beats` quarter notes, or the free rate.
  double SyncedHz(int beats, double freeHz) const { return beats > 0 ? mBpm / 60.0 / beats : freeHz; }

  int mOrder[kNumFxSlots] = { 0, 1, 2, 3, 4, 5, 6, 7, 8 }, mOrderCode = 0;
  double mDip = 1.0;
  bool mDipping = false;
  double mSr = 44100.0, mBpm = 120.0, mChorusMix = 0.0, mDelayMix = 0.0, mDelayFeed = 0.0, mRevMix = 0.0;
  double mGate[kFxCount] = { 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0 }, mGateTarget[kFxCount] = { 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0 };
  bool mRunning = false, mFading = false;
  double mOutGain = 1.0, mOutGainTarget = 1.0;
  double mWidth = 1.0, mWidthTarget = 1.0;
  StereoLimiter mLimiter; LimiterMeter mMeter;
  FxParams mP;
  Shaper mShapeL, mShapeR;
  Phaser mPhaser;
  Flanger mFlanger;
  EnsembleChorus mChorus, mChorusEcho[2];   // the second pair carries the echoes of imported sounds, left and right
  bool mOrigFx = false;
  PingPongEcho mEcho;
  StereoHall mHall;
  StereoEq mEq; StereoComp mComp; StereoRing mRing;
};

} // namespace bssgroover
