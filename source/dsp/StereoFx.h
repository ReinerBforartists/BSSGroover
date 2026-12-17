// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
#pragma once

// Stereo effects behind the voices:
// 
//   mono > [shaper: soft/tube/fold/crush] > [ensemble chorus -> L/R] > [phaser] > [flanger] > [ping-pong echo] > [stereo hall]
// 
// The voice is mono, the width comes from the effects: a slow 3-voice ensemble chorus (decorrelates L/R), a
// tempo-syncable echo that bounces between the channels and a stereo hall (8 damped combs + 4 allpasses per side, the
// right side detuned by 23 samples).
// Header-only, double precision. All parameters can change while audio runs; delay times are slewed.

#include "FxChain.h"   // FxParams, BssDrive, Clamped01

#include <cmath>
#include <initializer_list>
#include <vector>

namespace bss {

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
    case 10: return 0.0625;      // 1/64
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
class EnsembleChorus
{
public:
  void SetSampleRate(double sr)
  {
    mSr = sr > 0.0 ? sr : 44100.0;
    mL.Resize(static_cast<size_t>(0.06 * mSr));
    mR.Resize(static_cast<size_t>(0.06 * mSr));
  }
  void SetRate(double hz) { mInc = (hz < 0.01 ? 0.01 : (hz > 8.0 ? 8.0 : hz)) / mSr; }
  void SetDepthMs(double ms) { mDepth = (ms < 0.0 ? 0.0 : (ms > 12.0 ? 12.0 : ms)) * mSr / 1000.0; }
  void Clear() { mL.Clear(); mR.Clear(); }

  void Process(double x, double& wetL, double& wetR)
  {
    mL.Write(x); mR.Write(x);
    const double base = 0.014 * mSr;   // 14 ms centre delay
    double l = 0.0, r = 0.0;
    for (int v = 0; v < 3; ++v)
    {
      const double ph = mPhase + v / 3.0;
      const double sl = std::sin(2.0 * 3.14159265358979 * ph);
      const double sr = std::sin(2.0 * 3.14159265358979 * (ph + 0.5));
      l += mL.Read(base + mDepth * sl);
      r += mR.Read(base + mDepth * sr);
    }
    mPhase += mInc; if (mPhase >= 1.0) mPhase -= 1.0;
    wetL = l * (1.0 / 3.0);
    wetR = r * (1.0 / 3.0);
  }

private:
  double mSr = 44100.0, mInc = 0.6 / 44100.0, mDepth = 3.0 * 44.1, mPhase = 0.0;
  FracLine mL, mR;
};

// The chorus of the measured original (switchable): per side a delay line with feedback, swept at 2 Hz, and an
// equal-power blend with the direct signal. amount 0..1 is the original's level control.
class MoogChorus
{
public:
  void SetSampleRate(double sr)
  {
    mSr = sr > 0.0 ? sr : 44100.0;
    mL.Resize(static_cast<size_t>(0.02 * mSr));
    mR.Resize(static_cast<size_t>(0.02 * mSr));
  }
  void Clear() { mL.Clear(); mR.Clear(); mPhase = kStart; }
  void Process(double x, double amount, double& outL, double& outR, double dryL, double dryR)
  {
    constexpr double kPi4 = 0.78539816339744830962;
    const double c = std::cos(8.0 * kPi4 * mPhase);
    const double wl = mL.Read((1.6776 + 0.1172 * c) * 0.001 * mSr), wr = mR.Read((8.1479 + 0.2095 * c) * 0.001 * mSr);
    mL.Write(x + kFeedback * wl); mR.Write(x + kFeedback * wr);
    mPhase += 2.0 / mSr; if (mPhase >= 1.0) mPhase -= 1.0;
    const double dry = std::cos(amount * kPi4), wet = kWet * std::sin(amount * kPi4);
    outL = dryL * dry + wl * wet;
    outR = dryR * dry + wr * wet;
  }

private:
  static constexpr double kStart = 0.2067;   // position of the sweep at the start, as in the original
  static constexpr double kFeedback = 0.499, kWet = 0.997;
  double mSr = 44100.0, mPhase = kStart;
  FracLine mL, mR;
};

// The delay of the measured original (switchable): per side its own line and feedback, the right side at twice the time
// when asked for, and a 6 dB low-pass on the echoes behind the feedback loop. Both sides are fed with the input.
class MoogDelay
{
public:
  void SetSampleRate(double sr)
  {
    mSr = sr > 0.0 ? sr : 44100.0;
    mL.Resize(static_cast<size_t>(kMaxSec * mSr));
    mR.Resize(static_cast<size_t>(2.0 * kMaxSec * mSr));
    mLpL = mLpR = 0.0;
    mWob.SetSampleRate(mSr);
  }
  void Set(double sec, bool rightDouble, double feedback, double toneHz)
  {
    const double t = sec < 0.001 ? 0.001 : (sec > kMaxSec ? kMaxSec : sec);
    mDl = t * mSr; mDr = (rightDouble ? 2.0 : 1.0) * mDl;
    mFb = feedback < 0.0 ? 0.0 : (feedback > 1.0 ? 1.0 : feedback);   // the Moog delay may run at feedback 1.0; the regular echo stays limited to 0.95
    const double hz = toneHz < 20.0 ? 20.0 : (toneHz > 0.45 * mSr ? 0.45 * mSr : toneHz);
    mLpK = 1.0 - std::exp(-2.0 * 3.14159265358979323846 * hz / mSr);
  }
  void Clear() { mL.Clear(); mR.Clear(); mLpL = mLpR = 0.0; }
  // Wow & flutter of the tape transport on the read position (both sides share one transport).
  void SetWobble(double wowMs, double wowHz, double flutMs, double flutHz) { mWob.SetWow(wowMs, wowHz); mWob.SetFlutter(flutMs, flutHz); }
  // Tape saturation of the repeats on the read side (one stage for both sides); amount 0 = off (exact identity).
  void SetSaturation(double a) { mSat.SetAmount(a); }
  void Process(double x, double& wetL, double& wetR)
  {
    double dl = mDl, dr = mDr;
    if (mWob.Active()) { const double w = mWob.Step(); dl += w; dr += w; }
    const double l = mSat.Process(mL.Read(dl)), r = mSat.Process(mR.Read(dr));   // playback through the saturation stage
    mL.Write(x + mFb * l); mR.Write(x + mFb * r);
    mLpL += mLpK * (l - mLpL); mLpR += mLpK * (r - mLpR);
    wetL = mLpL; wetR = mLpR;
  }

private:
  static constexpr double kMaxSec = 12.0;   // 4 beats at 20 BPM; the original has no limit at 5 s
  double mSr = 44100.0, mDl = 24000.0, mDr = 48000.0, mFb = 0.0, mLpK = 1.0, mLpL = 0.0, mLpR = 0.0;
  FracLine mL, mR;
  TapeWobble mWob;
  TapeSat mSat;
};

// --- Waveshaper with four characters; amount 0 bypasses. Type 0: soft clip tanh(kx)/tanh(k), k = 1..3.
// 1 tube:       tanh with a bias, asymmetric, even harmonics
// 2 wavefolder: folds back at +-1 (k = 1..6), metallic overtones
// 3 bitcrusher: lowers bit depth (12 -> 3 bits) and sample rate (hold 1 -> 8 samples)
class Shaper
{
public:
  void SetType(int t) { mType = (t < 0 || t > 3) ? 0 : t; Recalc(); }
  void SetAmount(double a) { mAmt = Clamped01(a); Recalc(); }
  double Process(double x)
  {
    if (mAmt <= 0.0) return x;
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
private:
  static constexpr double kBias = 0.35;
  void Recalc()
  {
    if (mType == 0) { mK = 1.0 + 2.0 * mAmt; mNorm = std::tanh(mK); }
    else if (mType == 1) { mK = 1.0 + 2.5 * mAmt; mBiasOut = std::tanh(kBias); mNorm = std::tanh(mK - kBias) + mBiasOut; }   // normalise by the larger (negative) peak
    else if (mType == 2) mK = 1.0 + 5.0 * mAmt;
    else { mLevels = std::pow(2.0, 12.0 - 9.0 * mAmt - 1.0); mHold = 1 + static_cast<int>(mAmt * 7.0); }
  }
  int mType = 0, mHold = 1, mCnt = 0; double mAmt = 0.0, mK = 1.0, mNorm = 1.0, mBiasOut = 0.0, mLevels = 2048.0, mHeld = 0.0;
};

// --- Phaser: 6 first-order allpasses per channel swept by a sine LFO (right channel a quarter cycle apart), with feedback.
// Output = dry + allpass chain, which carves moving notches. mix 0 bypasses.
class Phaser
{
public:
  void SetSampleRate(double sr) { mSr = sr > 0.0 ? sr : 44100.0; mInc = mRate / mSr; }
  void SetRate(double hz) { mRate = hz < 0.02 ? 0.02 : (hz > 5.0 ? 5.0 : hz); mInc = mRate / mSr; }
  void SetDepth(double d) { mDepth = Clamped01(d); }
  void SetFeedback(double f) { mFb = f < 0.0 ? 0.0 : (f > 0.9 ? 0.9 : f); }
  void SetMix(double m) { mMix = Clamped01(m); }
  bool Active() const { return mMix > 0.0; }
  void Clear() { for (int c = 0; c < 2; ++c) { for (double& z : mZ[c]) z = 0.0; mLast[c] = 0.0; } }

  void Process(double inL, double inR, double& outL, double& outR)
  {
    if (mMix <= 0.0) { outL = inL; outR = inR; return; }
    if ((mCtr++ & 15) == 0) { UpdateCoef(0, mPhase); UpdateCoef(1, mPhase + 0.25); }
    mPhase += mInc; if (mPhase >= 1.0) mPhase -= 1.0;
    const double yl = Run(0, inL), yr = Run(1, inR);
    outL = inL * (1.0 - mMix) + mMix * 0.5 * (inL + yl);
    outR = inR * (1.0 - mMix) + mMix * 0.5 * (inR + yr);
  }
private:
  void UpdateCoef(int ch, double ph)
  {
    const double l = std::sin(2.0 * 3.14159265358979 * ph);                 // -1..1
    const double f = 600.0 * std::pow(2.0, l * 3.0 * mDepth);               // 75 Hz .. 4.8 kHz at full depth
    const double t = std::tan(3.14159265358979 * (f < 20.0 ? 20.0 : (f > 0.45 * mSr ? 0.45 * mSr : f)) / mSr);
    mA[ch] = (t - 1.0) / (t + 1.0);
  }
  double Run(int ch, double x)
  {
    double v = x + mFb * mLast[ch];
    for (int i = 0; i < 6; ++i) { const double y = mA[ch] * v + mZ[ch][i]; mZ[ch][i] = v - mA[ch] * y; v = y; }
    mLast[ch] = v;
    return v;
  }
  double mSr = 44100.0, mRate = 0.3, mInc = 0.3 / 44100.0, mDepth = 0.6, mFb = 0.4, mMix = 0.0, mPhase = 0.0;
  double mA[2] = { 0.0, 0.0 }, mZ[2][6] = {}, mLast[2] = { 0.0, 0.0 };
  unsigned mCtr = 0;
};

// --- Flanger: very short modulated delay (0.3 .. ~5 ms) with feedback; right channel a quarter cycle apart.
// Output = (1 - mix/2) * dry + mix/2 * delayed, i.e. a moving comb filter. mix 0 bypasses.
class Flanger
{
public:
  void SetSampleRate(double sr) { mSr = sr > 0.0 ? sr : 44100.0; mL.Resize(static_cast<size_t>(0.012 * mSr)); mR.Resize(static_cast<size_t>(0.012 * mSr)); mInc = mRate / mSr; }
  void SetRate(double hz) { mRate = hz < 0.02 ? 0.02 : (hz > 5.0 ? 5.0 : hz); mInc = mRate / mSr; }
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
  static constexpr double kMaxSec = 4.0;

  void SetSampleRate(double sr)
  {
    mSr = sr > 0.0 ? sr : 44100.0;
    mL.Resize(static_cast<size_t>(kMaxSec * mSr));
    mR.Resize(static_cast<size_t>(kMaxSec * mSr));
    mCur = mTarget = Clamp(mTimeSec * mSr);
    mLpL = mLpR = 0.0;
    mWob.SetSampleRate(mSr);
  }
  void SetTimeSec(double sec) { mTimeSec = sec; mTarget = Clamp(sec * mSr); }
  void SetFeedback(double g) { mFb = g < 0.0 ? 0.0 : (g > 0.95 ? 0.95 : g); }   // regular echo: limited to 0.95; only the Moog delay runs up to 1.0
  void SetPingPong(double p) { mPP = Clamped01(p); }
  void SetDamp(double d) { mDamp = Clamped01(d); }
  // Wow & flutter of the tape transport on the read position (both channels read the same position).
  void SetWobble(double wowMs, double wowHz, double flutMs, double flutHz) { mWob.SetWow(wowMs, wowHz); mWob.SetFlutter(flutMs, flutHz); }
  // Tape saturation of the repeats on the read side; amount 0 = off (exact identity).
  void SetSaturation(double a) { mSat.SetAmount(a); }
  void Clear() { mL.Clear(); mR.Clear(); mLpL = mLpR = 0.0; }

  // x = mono input; returns the wet-only stereo signal (normalised by 1 - feedback, so the
  // low-frequency resonance gain stays ~1 for any feedback setting).
  void Process(double x, double& wetL, double& wetR)
  {
    mCur += (mTarget - mCur) * 0.0008;   // tape-style glide when the time changes
    double d = mCur;
    if (mWob.Active()) d += mWob.Step();   // wow & flutter on the read position; depth 0 keeps the plain mCur (exact identity)
    const double oL = mSat.Process(mL.Read(d)), oR = mSat.Process(mR.Read(d));   // playback through the saturation stage
    const double a = 1.0 - mDamp * 0.85;   // one-pole lowpass in the feedback path
    mLpL += a * (oL - mLpL);
    mLpR += a * (oR - mLpR);
    // pp = 0: two parallel mono echoes; pp = 1: the repeat alternates between the channels (input enters left).
    mL.Write(x + mFb * ((1.0 - mPP) * mLpL + mPP * mLpR));
    mR.Write(mFb * ((1.0 - mPP) * mLpR + mPP * mLpL) + (1.0 - mPP) * x);
    const double n = 1.0 - mFb;
    wetL = oL * n; wetR = oR * n;
  }

private:
  double Clamp(double d) const { const double mx = kMaxSec * mSr - 8.0; return d < 8.0 ? 8.0 : (d > mx ? mx : d); }
  double mSr = 44100.0, mTimeSec = 0.35, mCur = 15000.0, mTarget = 15000.0;
  double mFb = 0.45, mPP = 0.0, mDamp = 0.3, mLpL = 0.0, mLpR = 0.0;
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
    for (int i = 0; i < 8; ++i) for (Comb* c : { &mCombL[i], &mCombR[i] }) { for (double& v : c->b) v = 0.0; c->store = 0.0; c->i = 0; }
    for (int i = 0; i < 4; ++i) for (Allpass* a : { &mAllL[i], &mAllR[i] }) { for (double& v : a->b) v = 0.0; a->i = 0; }
    mPreLine.Clear();
  }
  void SetPreDelayMs(double ms)
  {
    const double c = ms < 0.0 ? 0.0 : (ms > 200.0 ? 200.0 : ms);
    mPre = c * mSr / 1000.0;
  }

  // mono in -> stereo wet out
  void Process(double x, double& wetL, double& wetR)
  {
    mPreLine.Write(x);
    const double in = (mPre >= 1.0 ? mPreLine.Read(mPre) : x) * 0.015;
    const double fb = 0.75 + 0.245 * mSize;         // comb feedback: 0.75 .. 0.995 (size 1 = very long ambient tail)
    const double damp = mDamp * 0.4, damp1 = 1.0 - damp;
    double l = 0.0, r = 0.0;
    for (int i = 0; i < 8; ++i)
    {
      l += CombProcess(mCombL[i], in, fb, damp, damp1);
      r += CombProcess(mCombR[i], in, fb, damp, damp1);
    }
    for (int i = 0; i < 4; ++i) { l = AllpassProcess(mAllL[i], l); r = AllpassProcess(mAllR[i], r); }
    const double w1 = 0.5 * (1.0 + mWidth), w2 = 0.5 * (1.0 - mWidth);
    wetL = (l * w1 + r * w2) * 3.0;
    wetR = (r * w1 + l * w2) * 3.0;
  }

private:
  struct Comb { std::vector<double> b; size_t i = 0; double store = 0.0; };
  struct Allpass { std::vector<double> b; size_t i = 0; };

  static double CombProcess(Comb& c, double in, double fb, double damp, double damp1)
  {
    const double out = c.b[c.i];
    c.store = out * damp1 + c.store * damp;
    c.b[c.i] = in + c.store * fb;
    if (++c.i == c.b.size()) c.i = 0;
    return out;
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

  double mSr = 44100.0, mSize = 0.6, mDamp = 0.5, mWidth = 1.0, mPre = 0.0;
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
  // Moog mode only (D7 Ausklang): once the input has been exactly zero for kSilenceN samples or more, the stored charge
  // bleeds off with a fast pole instead of ringing on with the 0.9995 pole (tau = 41.7 ms at 48 kHz). A short release
  // otherwise leaves a tail of several hundred milliseconds after the voice is already silent (measured in D7: the
  // original ends in exact digital silence, the plugin rang on for 250-496 ms). The bleed never steps - the output keeps
  // decaying from its current value, only faster. While any input sounds, Step() computes exactly what it computed before,
  // so non-Moog renders stay bit-identical.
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

// --- The chain.
class StereoFxChain
{
public:
  void SetSampleRate(double sr)
  {
    mSr = sr;
    mChorus.SetSampleRate(sr); mMoogChorus.SetSampleRate(sr); mMoogDelay.SetSampleRate(sr); mEcho.SetSampleRate(sr); mHall.SetSampleRate(sr); mPhaser.SetSampleRate(sr); mFlanger.SetSampleRate(sr);
    Apply();
  }

  // Empties every effect. The next SetParams takes gates and output level at once, as before the first sample.
  void Reset()
  {
    for (int i = 0; i < kFxCount; ++i) ClearFx(i);
    mRunning = false; mFading = false;
  }

  // bpm is the tempo the synced echo follows (quarter note = one beat).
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
  void Process(double inL, double inR, double& outL, double& outR)
  {
    mRunning = true;
    if (mFading) Fade();
    double dL = inL, dR = inR;
    if (mGate[kDist] > 0.0)
    {
      dL = mShapeL.Process(inL); dR = mShapeR.Process(inR);
      if (mGate[kDist] < 1.0) { dL = inL + mGate[kDist] * (dL - inL); dR = inR + mGate[kDist] * (dR - inR); }
    }
    const double d = 0.5 * (dL + dR);
    const double chorusMix = mChorusMix * mGate[kChorus], delayMix = mDelayMix * mGate[kDelay], revMix = mRevMix * mGate[kRev];
    // chorus: dry stays centred, wet is the decorrelated stereo ensemble
    double cl = dL, cr = dR;
    if (chorusMix > 0.0 && mP.chorusMoog) mMoogChorus.Process(d, chorusMix, cl, cr, dL, dR);
    else if (chorusMix > 0.0)
    {
      double wl, wr; mChorus.Process(d, wl, wr);
      cl = dL * (1.0 - 0.5 * chorusMix) + wl * chorusMix;
      cr = dR * (1.0 - 0.5 * chorusMix) + wr * chorusMix;
    }
    // phaser, flanger (in place, mix 0 = bypass)
    mPhaser.Process(cl, cr, cl, cr);
    mFlanger.Process(cl, cr, cl, cr);
    // echo (wet adds to the stereo signal)
    double el = cl, er = cr;
    if (delayMix > 0.0 && mP.delayMoog)
    {
      // as in the original: the delay is fed from before the chorus (its echoes are the same with the chorus on or off)
      double wl, wr; mMoogDelay.Process(d, wl, wr);
      el = cl + wl * delayMix; er = cr + wr * delayMix;   // the direct signal stays, the mix is the first echo
    }
    else if (delayMix > 0.0)
    {
      double wl, wr; mEcho.Process(0.5 * (cl + cr), wl, wr);
      el = cl * (1.0 - 0.5 * delayMix) + wl * delayMix;
      er = cr * (1.0 - 0.5 * delayMix) + wr * delayMix;
    }
    // hall
    double rl = el, rr = er;
    if (revMix > 0.0)
    {
      double wl, wr; mHall.Process(0.5 * (el + er), wl, wr);
      rl = el * (1.0 - revMix) + wl * revMix;
      rr = er * (1.0 - revMix) + wr * revMix;
    }
    // output level of the sound: linear gain behind everything, slewed so a preset change does not click
    mOutGain += (mOutGainTarget - mOutGain) * 0.002;
    outL = rl * mOutGain;
    outR = rr * mOutGain;
  }

private:
  enum { kDist, kChorus, kPhaser, kFlanger, kDelay, kRev, kFxCount };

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
  void ClearFx(int i)
  {
    if (i == kChorus) { mChorus.Clear(); mMoogChorus.Clear(); }
    else if (i == kPhaser) mPhaser.Clear();
    else if (i == kFlanger) mFlanger.Clear();
    else if (i == kDelay) { mEcho.Clear(); mMoogDelay.Clear(); }
    else if (i == kRev) mHall.Clear();
  }

  void Apply()
  {
    const bool want[kFxCount] = { mP.distOn, mP.chorusOn, mP.phaserOn, mP.flangerOn, mP.delayOn, mP.revOn };
    for (int i = 0; i < kFxCount; ++i)
    {
      mGateTarget[i] = want[i] ? 1.0 : 0.0;
      if (!mRunning) mGate[i] = mGateTarget[i];          // before the first sample there is nothing to fade
      else if (mGate[i] != mGateTarget[i]) mFading = true;
    }
    mShapeL.SetType(mP.distType); mShapeR.SetType(mP.distType); mShapeL.SetAmount(mP.distAmount); mShapeR.SetAmount(mP.distAmount);
    mPhaser.SetRate(mP.phaserRateHz); mPhaser.SetDepth(mP.phaserDepth); mPhaser.SetFeedback(mP.phaserFeedback); mPhaser.SetMix(mP.phaserMix * mGate[kPhaser]);
    mFlanger.SetRate(mP.flangerRateHz); mFlanger.SetDepthMs(mP.flangerDepthMs); mFlanger.SetFeedback(mP.flangerFeedback); mFlanger.SetMix(mP.flangerMix * mGate[kFlanger]);
    mChorusMix = Clamped01(mP.chorusMix);
    mChorus.SetRate(mP.chorusRateHz); mChorus.SetDepthMs(mP.chorusDepthMs);
    const double beats = DelaySyncBeats(mP.delaySyncDiv);
    mEcho.SetTimeSec(beats > 0.0 ? beats * 60.0 / mBpm : mP.delayTimeMs / 1000.0);
    mMoogDelay.Set(beats > 0.0 ? beats * 60.0 / mBpm : mP.delayTimeMs / 1000.0, mP.delayDouble, mP.delayFeedback, mP.delayToneHz);
    mEcho.SetFeedback(mP.delayFeedback); mEcho.SetPingPong(mP.delayPingPong); mEcho.SetDamp(mP.delayDamp);
    mEcho.SetWobble(mP.delayWowDepthMs, mP.delayWowRateHz, mP.delayFlutterDepthMs, mP.delayFlutterRateHz);
    mMoogDelay.SetWobble(mP.delayWowDepthMs, mP.delayWowRateHz, mP.delayFlutterDepthMs, mP.delayFlutterRateHz);
    mEcho.SetSaturation(mP.delaySaturate); mMoogDelay.SetSaturation(mP.delaySaturate);
    mDelayMix = Clamped01(mP.delayMix);
    mHall.SetSize(mP.revSize); mHall.SetDamping(mP.revDamp); mHall.SetWidth(mP.revWidth); mHall.SetPreDelayMs(mP.revPreDelayMs);
    mRevMix = Clamped01(mP.revMix);
    mOutGainTarget = std::pow(10.0, (mP.outGainDb < -30.0 ? -30.0 : (mP.outGainDb > 30.0 ? 30.0 : mP.outGainDb)) / 20.0);
    if (!mRunning) mOutGain = mOutGainTarget;
  }

  double mSr = 44100.0, mBpm = 120.0, mChorusMix = 0.0, mDelayMix = 0.0, mRevMix = 0.0;
  double mGate[kFxCount] = { 1.0, 1.0, 1.0, 1.0, 1.0, 1.0 }, mGateTarget[kFxCount] = { 1.0, 1.0, 1.0, 1.0, 1.0, 1.0 };
  bool mRunning = false, mFading = false;
  double mOutGain = 1.0, mOutGainTarget = 1.0;
  FxParams mP;
  Shaper mShapeL, mShapeR;
  Phaser mPhaser;
  Flanger mFlanger;
  EnsembleChorus mChorus;
  MoogChorus mMoogChorus;
  PingPongEcho mEcho;
  MoogDelay mMoogDelay;
  StereoHall mHall;
};

} // namespace bss
