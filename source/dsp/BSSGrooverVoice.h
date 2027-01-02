// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
#pragma once

#include <atomic>
#include <algorithm>
#include <cmath>
#include <cstddef>
#include <mutex>
#include <vector>

#include "DiodeLadder.h"
#include "MoogLadder.h"
#include "Svf.h"
#include "Texture.h"
#include "SynthParams.h"
#include "Wavetable.h"
#include "SineShaper.h"

namespace bssgroover {

// Saturation curve per oscillator: the normalized tanh family of BSSGrooverDrive (FxChain.h),
// y = tanh(k x)/tanh(k) with k = kSatKMax * s; y(1) = 1 by construction and the identity is reached
// continuously as s -> 0, so an amount of 0 stays bit-identical.
inline constexpr double kSatKMax = 3.0;   // full amount = the FX distortion soft clip at 100 %
inline constexpr double kMinPulseWidth = 10.0 / 2048.0;   // narrowest pulse: ten 2048ths of a period

// Envelope shapes of the Env Curve setting: one exponential shape for attack, decay and release, x = time / set time.
// Rise(x) = (e^(a x) - 1) / (e^a - 1), Fall(x) = (e^(-a x) - e^(-a)) / (1 - e^(-a)).
// The filter envelope uses the value directly (linear in octaves); the amplifier sends it through an exponential
// VCA law, Vca(v) = (e^(k v) - 1) / (e^k - 1).
inline constexpr double kEnvShapeA = 3.30;
// The filters of the original (modes 9..12). Modes 9..11: a Chamberlin state variable filter run twice per sample, as
// low, high or band pass. Measured against it: the frequency coefficient is linear in the cutoff (0.916 of it), the
// damping falls from 1 to almost none with the resonance knob, and the level falls with it. Mode 12, its 24 dB low pass:
// four equal one poles with feedback and no delay in the loop. res = 0..1 is the knob.
struct OrigSvf
{
  double f = 0.0, k = 1.0, gain = 1.0, lo = 0.0, bp = 0.0;
  static constexpr double kFourLimit = 0.67;   // where the self oscillation settles
  LinearLadder four;
  bool top = false;     // 24 dB low pass near the end of the resonance knob
  double poles = 4.0;   // slope of the 24 dB low pass: 4 = 24 dB, down to 1 = 6 dB per octave
  // The original is duller at the top than we are: a 6 dB low pass at 13.6 kHz (measured on saw, the same at every note),
  // behind filter and saturation. Only imported sounds use the original's filters and so this.
  double toneG = 0.0, toneZ = 0.0, toneSr = 0.0;
  double Tone(double x) { const double v = (x - toneZ) * toneG, y = v + toneZ; toneZ = y + v; return y; }
  void Reset() { lo = bp = toneZ = 0.0; four.Reset(); }
  // The 24 dB low pass: four one poles at the cutoff (Hz), the feedback one sample late. The table holds the feedback at
  // full resonance over the cutoff (measured: within 0.5 dB of the original).
  void SetFour(double hz, double res, double sr)
  {
    static const double kT[14][2] = {{101, 4.0}, {171, 4.0}, {301, 3.89}, {529, 3.78}, {929, 3.63}, {1667, 3.36}, {3025, 3.01},
      {5699, 2.47}, {7845, 2.16}, {10739, 1.85}, {14079, 1.55}, {17390, 1.33}, {19170, 1.196}, {20127, 1.14}};
    const double c = hz < kT[0][0] ? kT[0][0] : (hz > kT[13][0] ? kT[13][0] : hz);
    int i = 1;
    while (i < 13 && c > kT[i][0]) ++i;
    const double t = std::log(c / kT[i - 1][0]) / std::log(kT[i][0] / kT[i - 1][0]);
    four.SetSampleRate(sr);
    // above 0.9 the original goes into self oscillation a little earlier than the table says (measured)
    top = res > 0.9;
    four.SetLate(hz, (top ? res * (1.0 + 0.02 * (res - 0.9) / 0.09) : res) * (kT[i - 1][1] + t * (kT[i][1] - kT[i - 1][1])));
  }
  void Set(double hz, double res, double sr, int type)
  {
    if (sr != toneSr)
    {
      const double g = std::tan(3.14159265358979323846 * std::min(13580.0, 0.45 * sr) / sr);
      toneG = g / (1.0 + g);
      toneSr = sr;
    }
    if (type == 12) { SetFour(hz, res, sr); return; }
    static const double kDb[10][2] = {{0, 0}, {16, -0.8}, {32, -1.7}, {48, -2.7}, {64, -3.8}, {80, -5.0}, {96, -6.5}, {110, -8.1}, {120, -9.2}, {127, -10.2}};
    const double r = res < 0.0 ? 0.0 : (res > 1.0 ? 1.0 : res), knob = 127.0 * r;
    int i = 1;
    while (i < 9 && knob > kDb[i][0]) ++i;
    gain = std::pow(10.0, (kDb[i - 1][1] + (kDb[i][1] - kDb[i - 1][1]) * (knob - kDb[i - 1][0]) / (kDb[i][0] - kDb[i - 1][0])) / 20.0);
    f = 2.0 * std::sin(3.14159265358979323846 * std::min(hz, 0.46 * sr) / (2.0 * sr));   // the cutoff as set, run twice a sample
    // stable while f^2 + 2 k f < 4: only above 19 kHz and without resonance the damping gives way, never the cutoff
    k = std::max(0.0012, std::min(1.0 - r, (4.0 - f * f) / (2.0 * f) - 0.02));
  }
  // type 9 = low pass, 10 = high pass, 11 = band pass, 12 = 24 dB low pass
  double Process(double x, int type)
  {
    if (type == 12)
    {
      const double y = four.ProcessLate(x, top ? 1.0 : kFourLimit);
      if (top) four.Hold(1.0);
      return poles >= 4.0 ? y : four.Tap(poles);
    }
    double hp = 0.0;
    for (int i = 0; i < 2; ++i) { lo += f * bp; hp = x - lo - k * bp; bp += f * hp; }
    return gain * (type == 9 ? lo : (type == 10 ? hp : bp));
  }
};

// Saturation of the oscillator mix (in front of the filter) or of the filtered signal (behind it): x (1 + k) / (1 + k |x|), which keeps a full-scale peak where it
// is. k over the knob (0..1), measured against the original.
inline double SatK(double amount)
{
  static const double kK[17][2] = {{0, 0}, {4, 0.0113}, {8, 0.0273}, {16, 0.079}, {24, 0.172}, {32, 0.326}, {40, 0.595}, {48, 1.02}, {56, 1.72}, {64, 2.83}, {72, 4.57}, {80, 7.39}, {88, 11.7}, {96, 18.2}, {104, 28.8}, {112, 43.8}, {127, 97.5}};
  const double knob = 127.0 * (amount < 0.0 ? 0.0 : (amount > 1.0 ? 1.0 : amount));
  int i = 1;
  while (i < 16 && knob > kK[i][0]) ++i;
  return kK[i - 1][1] + (kK[i][1] - kK[i - 1][1]) * (knob - kK[i - 1][0]) / (kK[i][0] - kK[i - 1][0]);
}

// Behind the original's filters the saturation refers to a lower level: it holds a full-scale saw at 0.97 of its peak
// (measured; the strength k is the same).
inline constexpr double kOrigSatRef = 0.808;
inline constexpr double kSatPerCopyHz = 2000.0;   // imported unison sounds: from this cutoff on every copy saturates on its own

// Moog filter types. Cutoff up to 14080 Hz in the 24 dB position. Both positions are linear; res = 0..1 is the knob
// 0..10. 12 dB: state variable filter with damping 2 (1 - res). 24 dB: four poles with feedback 4 (10 res - 0.2) / 9.8.
// Each position also changes the level as a whole with the resonance (dB against the open 12 dB filter).
inline constexpr double kMoogCutoffMaxHz = 14080.0;
inline constexpr double kMoog12Gain = 0.5848;   // 12 dB position: 4.66 dB below the plugin's unity
inline double Moog12Damping(double res) { return 2.0 * (1.0 - res); }
// Resonance frequency relative to the set cutoff: 12 dB sits slightly above, rising towards the top of the range;
// 24 dB sits 0.4 cent below.
inline double Moog12Hz(double hz) { const double x = hz / 14674.0, x2 = x * x; return hz * (1.00011 + 0.00049 * x2 + 0.00082 * x2 * x2); }
inline constexpr double kMoog24Tune = 0.99977;
inline double Moog24Feedback(double res)
{
  const double k = 4.0 * (10.0 * (res > 1.0 ? 1.0 : res) - 0.2) / 9.8;   // slightly negative at resonance 0
  return k > 4.0 ? 4.0 : k;   // undamped at the end stop
}
inline double MoogTable(const double* x, const double* db, int n, double v)
{
  if (v <= x[0]) return db[0];
  if (v >= x[n - 1]) return db[n - 1];
  int i = 0;
  while (v > x[i + 1]) ++i;
  return db[i] + (v - x[i]) / (x[i + 1] - x[i]) * (db[i + 1] - db[i]);
}
// In the 24 dB position the oscillator sum is amplified before the filter and saturated softly (symmetric; no saturation
// in the 12 dB position).
inline constexpr double kMoog24PreGain = 1.719, kMoog24Sat = 2.137;
inline double Moog24Input(double x) { return kMoog24Sat * std::tanh(kMoog24PreGain / kMoog24Sat * x); }
// Key tracking of the Moog Filter: the shift is (track * (note - 9) - 1) / 12 octaves. So without tracking the cutoff sits
// one semitone below the set value, and at track 1/3 the set value belongs to MIDI note 12.
inline constexpr int kMoogTrackPivot = 9;
inline constexpr double kMoogGlideTailSec = 0.0073;
inline constexpr double kOsc3LowHz = 3.4375;   // osc 3 in low mode at octave 0 (440 / 128 Hz)
inline constexpr double kVcaK = 3.0;
// --- LFO -> decay time targets (kDestAmpDecay / kDestFltDecay):
// ln S = K_g * f * vca(L) * shape(wave) + W(wave) * vca(L),
// S = time stretch of the decay stage (the fall runs with constant speed S, independent of the LFO phase).
// L = amount 0..1; f = tempo-synced or free LFO frequency in Hz; the K_g group depends on the cycle length
// (cycles <= 4 beats -> fast group).
inline constexpr double kDecayKgSlow = 3.48;    // K_g [s] for cycles >= 8 beats and free-running LFOs
inline constexpr double kDecayKgFast = 0.183;   // K_g [s] for cycles <= 4 beats (original rate index 5-9)
// The curves are read from tables (built once at load): no exp or log per sample.
struct EnvTable
{
  static constexpr int kSize = 4096;
  double v[kSize + 1];
  template <typename F> explicit EnvTable(F f) { for (int i = 0; i <= kSize; ++i) v[i] = f((double)i / kSize); }
  double operator()(double x) const
  {
    if (x <= 0.0) return v[0];
    if (x >= 1.0) return v[kSize];
    const double p = x * kSize;
    const int i = (int)p;
    return v[i] + (v[i + 1] - v[i]) * (p - i);
  }
};
inline const EnvTable kEnvRise([](double x) { return (std::exp(kEnvShapeA * x) - 1.0) / (std::exp(kEnvShapeA) - 1.0); });
inline const EnvTable kEnvFall([](double x) { return (std::exp(-kEnvShapeA * x) - std::exp(-kEnvShapeA)) / (1.0 - std::exp(-kEnvShapeA)); });
inline const EnvTable kVca([](double v) { return (std::exp(kVcaK * v) - 1.0) / (std::exp(kVcaK) - 1.0); });
inline const EnvTable kVcaInv([](double g) { return std::log(1.0 + g * (std::exp(kVcaK) - 1.0)) / kVcaK; });
inline double EnvRise(double x) { return kEnvRise(x); }
// Level of the Moog filter: the resonance does not turn the filter down but the master control, from vol to
// vol * (1 - c), in front of the VCA law. vol = 0..10, the master position.
inline double MoogVolume(double vol, double c)
{
  const double v = vol / 10.0;
  return v < 1e-3 ? 1.0 - c : kVca(v * (1.0 - c)) / kVca(v);
}
// 12 dB: c = 0.5 exp(-4 pi (1 - res)); above 13.1 kHz the factor is 0.2 (a step, not a slope).
inline double Moog12Gain(double res, double hz, double vol)
{
  const double r = res > 1.0 ? 1.0 : res;
  return kMoog12Gain * MoogVolume(vol, (hz > 13100.0 ? 0.2 : 0.5) * std::exp(-4.0 * 3.14159265358979323846 * (1.0 - r)));
}
// 24 dB: the ladder itself has the gain 1 / (1 + K) (K slightly negative at resonance 0); the master curve is steeper.
inline double Moog24Gain(double res, double vol)
{
  static const double x[] = { 0.6, 0.7, 0.75, 0.8, 0.825, 0.85, 0.875, 0.9, 0.9125, 0.925, 0.9375, 0.95, 0.9625, 0.975, 0.9825, 0.99, 0.995, 1.0 };
  static const double c[] = { 0.00002, 0.0002, 0.00073, 0.00274, 0.00536, 0.0106, 0.02131, 0.04364, 0.06289, 0.09095, 0.13167, 0.18994, 0.27091, 0.37759, 0.45298, 0.53426, 0.58992, 0.6452 };
  return kMoog12Gain * MoogVolume(vol, MoogTable(x, c, 18, res));
}
inline double EnvFall(double x) { return kEnvFall(x); }
// The exponential decay of the Exp envelopes: from 1 down 60 dB at x = 1.
inline const EnvTable kExpFall([](double x) { return (std::exp(-6.907755 * x) - 0.001) / 0.999; });
inline double ExpFall(double x) { return kExpFall(x); }
inline double VcaGain(double v) { return kVca(v); }
inline double VcaCv(double gain) { return kVcaInv(gain); }

// One note voice of the internal synth, a small virtual-analogue engine:
//
//   osc 1 + osc 2 + osc 3 + noise > ring modulator > drive > ladder VCF > filter 2 > amp envelope > (output clip) > out
//
// The cutoff follows the filter envelope, the LFOs, the key and the velocity. The oscillators read band-limited
// wavetables (only harmonics below Nyquist), so bright settings do not alias.

// An oscillator that plays a noise wave (white or pink): one new value per sample, used by the audio path and by the modulator alike.
// The levels give the same output RMS as a periodic wave at the same level setting.
struct OscNoise
{
  bool on = false, pink = false, held = false, tex = false; OscTexture cloud; unsigned st; double now = 0.0, at = 1.0, b[7] = {};
  static constexpr double kWhiteGain = 0.854, kPinkGain = 1.312, kHeldPerCycle = 8.0;
  explicit OscNoise(unsigned seed) : st(seed) {}
  // Hard sync: the wave of a follower starts again with every cycle of osc 1 (and while FM runs osc 1 backwards), so white noise repeats at that pitch and
  // becomes a tone. Its wave is then a fixed bit sequence (20-bit shift register, one bit per sample) at the level
  // measured against the original. On the sample of a restart, and on the first sample of a note that begins from silence,
  // the register gives its start value without moving on. Pink, pitched and texture noise run on.
  static constexpr double kSyncGain = 0.65;
  // The imported sounds (original filter types) play their white noise from this register with sync off too: the noise of
  // the original is this two valued sequence. One register per voice, which runs only while the voice sounds and is not
  // set back by a new note; on the very first sample it holds its start value.
  // The generator of the synced noise. A unison copy that restarts with its own copy of osc 1 has one of its own.
  struct SyncReg
  {
    static constexpr unsigned kStart = 0x14u;
    unsigned reg = kStart; double now = 0.0; bool fresh = false;
    void Restart() { reg = kStart; fresh = true; }
    void Step()
    {
      const int bit = (reg >> 19) & 1u ? 1 : -1;
      if (fresh) fresh = false; else reg = ((reg << 1) | (((reg >> 19) ^ (reg >> 18) ^ (reg >> 17) ^ (reg >> 12)) & 1u)) & 0xFFFFFu;
      now = kSyncGain * 0.75 * bit;
    }
  };
  bool synced = false, orig = false; SyncReg sync;
  void UseRegister(bool original) { if (original && !orig) sync.fresh = true; orig = original; }
  bool FromRegister() const { return on && (synced || orig) && !pink && !held && !tex; }
  bool Tone() const { return on && synced && !pink && !held && !tex; }   // sync turns this noise into a tone
  void Restart() { sync.Restart(); }
  void Set(Wave w) { tex = (w == kTexture); on = (tex || w == kNoiseWhite || w == kNoisePink || w == kNoisePitched); pink = (w == kNoisePink); held = (w == kNoisePitched); }
  void Step(double inc)
  {
    if (tex) { now = cloud.Next(inc); return; }
    if ((synced || orig) && !pink && !held) { sync.Step(); now = sync.now; return; }
    if (held)   // a new value kHeldPerCycle times per oscillator cycle, held in between: the noise follows the pitch
    {
      at += kHeldPerCycle * inc;
      if (at < 1.0) return;
      at -= std::floor(at);
    }
    st ^= st << 13; st ^= st >> 17; st ^= st << 5;
    const double w = static_cast<double>(st) / 2147483648.0 - 1.0;
    if (!pink) { now = kWhiteGain * w; return; }
    b[0] = 0.99886 * b[0] + w * 0.0555179; b[1] = 0.99332 * b[1] + w * 0.0750759; b[2] = 0.96900 * b[2] + w * 0.1538520;   // Paul Kellet, -3 dB/oct
    b[3] = 0.86650 * b[3] + w * 0.3104856; b[4] = 0.55000 * b[4] + w * 0.5329522; b[5] = -0.7616 * b[5] - w * 0.0168980;
    const double out = (b[0] + b[1] + b[2] + b[3] + b[4] + b[5] + b[6] + w * 0.5362) * 0.22;
    b[6] = w * 0.115926;
    now = kPinkGain * out;
  }
};

class BSSGrooverVoice
{
public:
  static constexpr int kMaxUnison = 8;
  BSSGrooverVoice() { WavetableBank::Get(); CurvePow(0.5); SeedDrift(); }   // build all wavetables now (UI/constructor thread), not at the first note on the audio thread

  // Tempo for the tempo-synced LFOs (audio thread, once per block).
  void SetTempo(double bpm) { mLiveBpm.store(bpm > 0.0 ? bpm : 120.0, std::memory_order_relaxed); }
  // Position of the gate clock in beats at the start of the block (host PPQ, or the internal clock); audio thread, once per block.
  void SetGateBeat(double beat) { mGateBeat = beat; }
  // Clock position (beats) of the latest note-on of the instrument: the gate pattern starts with the grid step that contains it (every note-on restarts the pattern on the step grid, all voices follow the latest one). < 0: none yet, the pattern is anchored at the clock's zero.
  void SetGateNoteBeat(double beat) { mGateNoteBeat = beat; }
  // Transport position of the LFO clock in beats at the start of a segment (host PPQ while the DAW transport runs).
  // A tempo-synced LFO takes its phase from it (absolute phase from transport 0), so restarts and position jumps are
  // reproducible. Free-rate LFOs (beats == 0) have no transport counterpart and keep their own phase; retrig/envelope
  // triggers keep theirs too (their whole point is the per-note phase). A negative beat leaves everything alone.
  void SetLfoBeat(double beat)
  {
    if (!(std::isfinite(beat) && beat >= 0.0)) return;
    if (mLfo1Beats > 0.0 && mMod1.trig == kLfoFree) mLfoPhase = std::fmod(beat / mLfo1Beats, 1.0);
    if (mLfo2Beats > 0.0 && mMod2.trig == kLfoFree) mLfo2Phase = std::fmod(beat / mLfo2Beats, 1.0);
    if (mLfo3Beats > 0.0 && mMod3.trig == kLfoFree) mLfo3Phase = std::fmod(beat / mLfo3Beats, 1.0);
    if (mLfo4Beats > 0.0 && mMod4.trig == kLfoFree) mLfo4Phase = std::fmod(beat / mLfo4Beats, 1.0);
  }

  // Replaces the voice parameters (UI thread). A sounding note takes them over in Process() (ApplyLive); cutoff,
  // resonance and drive additionally have lock-free live values. Unison voice count, glide times and the amp and filter
  // attack apply from the next note on.
  void SetParams(const SynthParams& p)
  {
    std::lock_guard<std::mutex> lock(mParamMutex);
    mParams = p;
    mVersion.fetch_add(1, std::memory_order_release);
    const double maxCut = mSampleRate * 0.45;
    mLiveCutoff.store(p.cutoffHz < kMinCutoffHz ? kMinCutoffHz : (p.cutoffHz > maxCut ? maxCut : p.cutoffHz), std::memory_order_relaxed);
    mLiveResonance.store(p.resonance < 0.0 ? 0.0 : (p.resonance > 1.6 ? 1.6 : p.resonance), std::memory_order_relaxed);
    mLiveDrive.store(p.drive > 0.5 ? p.drive : 0.5, std::memory_order_relaxed);
    // Live pitch: publish the desired transpose; the audio thread applies it in ApplyPendingRetune()
    // (Process), so table rebuilds never race with the audio thread's reads.
    mDesiredPitchSemi.store(p.pitchSemi, std::memory_order_relaxed);
  }

  void SetSampleRate(double sampleRate)
  {
    mSampleRate = sampleRate > 0.0 ? sampleRate : 44100.0;
    // Phase increments depend on the rate; recompute from the stored frequency so a
    // running note keeps its pitch after a host rate change.
    if (mSamplesSinceTrigger >= 0)
    {
      mOsc1Inc = mFreq * mOsc1Ratio / mSampleRate;
      mOsc1RefInc = mFreq * mOsc1RingRatio / mSampleRate;   // ring follow carrier: octave + fine of osc 1 only (arch. 5.1)
      mOsc2Inc = mFreq * mOsc2Ratio / mSampleRate;
      mOsc3Inc = (mOsc3Run ? mFreq * mOsc3Ratio : 0.0) / mSampleRate;
      UpdateModInc();
    }
  }

  // Applies a pending live-pitch change (requested via SetParams) on the audio thread: rebuilds the
  // band-limited tables at the new frequency and updates the phase increments — phases are kept, so
  // the pitch jumps like an analog VCO and the waveform stays continuous (no click). No-op when
  // nothing is pending. Public so test harnesses can force it deterministically.
  void ApplyPendingRetune()
  {
    const int want = mDesiredPitchSemi.load(std::memory_order_relaxed);
    if (want == mPitchSemi) return;
    if (!IsActive()) { mPitchSemi = want; return; }   // idle: just remember it for the next Trigger()
    const double sr = mSampleRate;
    const SynthParams& p = TakeParams();
    mFreq = 440.0 * std::pow(2.0, (mBaseMidi - 69 + want) / 12.0);
    mPitchSemi = want;
    const WavetableBank& bank = WavetableBank::Get();
    mTab1 = bank.For(p.osc1Wave, HzOf(mKbd1) * mOsc1Ratio, sr);
    mTab2 = bank.For(p.osc2Wave, HzOf(mKbd2) * mOsc2Ratio, sr);
    mTabOsc3 = mOsc3Run ? bank.For(p.osc3Wave, HzOf(mKbd3) * mOsc3Ratio, sr) : nullptr;
    mWtLvl1 = WtBank::LevelFor(HzOf(mKbd1) * mOsc1Ratio, sr); mWtLvl2 = WtBank::LevelFor(HzOf(mKbd2) * mOsc2Ratio, sr);
    mWtLvl3 = mOsc3Run ? WtBank::LevelFor(HzOf(mKbd3) * mOsc3Ratio, sr) : 0;
    mOsc1Inc = std::min(0.49, mFreq * mOsc1Ratio / sr);
    mOsc1RefInc = std::min(0.49, mFreq * mOsc1RingRatio / sr);   // ring follow carrier: octave + fine only (arch. 5.1)
    mOsc2Inc = std::min(kStep2Max, (mFreq * mOsc2Ratio) / sr);
    mOsc3Inc = mOsc3Run ? std::min(0.49, (mFreq * mOsc3Ratio) / sr) : 0.0;
    UpdateModInc();   // the fixed-pitch oscillators follow the global transpose too
  }

  // midi: 0-131; velocity01: 0..1; durSec: note length in seconds; masterVol: 0..1 (UI VOL knob).
  // glideFromMidi: previous note of the playing line (>= 0) for portamento when SynthParams::glideMs > 0.
  // samples since the keys of the arpeggiator were pressed; 0 for a note that is played directly
  void SetKeyElapsed(int samples) { mKeyElapsed = samples; }
  void Trigger(int midi, double velocity01, double durSec, double masterVol, int glideFromMidi = -1, bool slide = false)
  {
    if (midi < 0) midi = 0;
    if (midi > 131) midi = 131;   // 128..131: top of the Engine keyboard

    const SynthParams& p = TakeParams();
    const double sr = mSampleRate;
    mSeenVersion = mTakenVersion;
    mVelocity = velocity01;
    mNoteMidi = midi;
    mRampCount = 0; mSwapLeft = 0; mSwapDown = false; mEnvFixLeft = 0;

    // The oscillators run free: first bring them up to date for the silent time since the last note (with the old pitch).
    const long long pause = mIdleSamples;
    if (mIdleSamples > 0) { AdvancePhases(mIdleSamples); mIdleSamples = 0; }

    // A note on a voice that is still sounding takes over from the current levels. The filters keep their state then, and in
    // mono also across pauses; a silent poly voice starts with fresh filters.
    const bool sounding = IsActive();
    const bool keepFilter = mPrimed && (sounding || p.mono);
    double ampNow = 0.0, fenvNow = 0.0, e3Now = 0.0;
    if (sounding)
    {
      ampNow = AmpAt(mSamplesSinceTrigger);
      if (mChokeLeft >= 0) ampNow *= (double)mChokeLeft / (double)mChokeLen;
      fenvNow = FEnvAt(mSamplesSinceTrigger);
      e3Now = E3Raw(mSamplesSinceTrigger);   // the level before the invert switch, so a mirrored curve stays continuous
    }

    // Global transpose (live pitch knob): applied to the base note; mBaseMidi is kept so a later
    // live retune (ApplyPendingRetune) can rebuild from the same base.
    mBaseMidi = midi;
    mPitchSemi = p.pitchSemi;
    mDesiredPitchSemi.store(p.pitchSemi, std::memory_order_relaxed);   // no redundant rebuild after this trigger
    mFreq = 440.0 * std::pow(2.0, (midi - 69 + p.pitchSemi) / 12.0);
    // octave and pitch are multiplicative ratio factors on the oscillator frequency; osc 2/3 work the same.
    mOsc1Oct = p.osc1Octave < -4 ? -4 : (p.osc1Octave > 4 ? 4 : p.osc1Octave);
    mOsc1Semi = p.osc1Semi < -12 ? -12 : (p.osc1Semi > 12 ? 12 : p.osc1Semi);
    mOsc1FineCents = p.osc1FineCents < -50.0 ? -50.0 : (p.osc1FineCents > 50.0 ? 50.0 : p.osc1FineCents);
    mOsc1DetuneCents = p.osc1DetuneCents < -2400.0 ? -2400.0 : (p.osc1DetuneCents > 2400.0 ? 2400.0 : p.osc1DetuneCents);
    mOsc1RingRatio = std::pow(2.0, (double)mOsc1Oct + mOsc1FineCents / 1200.0);   // ring follow carrier: octave + fine only (arch. 5.1)
    mOsc1Ratio = std::pow(2.0, (double)mOsc1Oct + mOsc1Semi / 12.0 + mOsc1FineCents / 1200.0 + mOsc1DetuneCents / 1200.0);
    mOsc2Oct = p.osc2Octave < -4 ? -4 : (p.osc2Octave > 4 ? 4 : p.osc2Octave);
    mOsc2Semi = p.osc2Semi < -12 ? -12 : (p.osc2Semi > 12 ? 12 : p.osc2Semi);
    mOsc2FineCents = p.osc2FineCents < -50.0 ? -50.0 : (p.osc2FineCents > 50.0 ? 50.0 : p.osc2FineCents);
    mOsc2Ratio = std::pow(2.0, (double)mOsc2Oct + mOsc2Semi / 12.0 + mOsc2FineCents / 1200.0 + p.osc2DetuneCents / 1200.0);
    SetOriginalFactors(p.osc2DetuneCents);
    mOsc1On = p.osc1On; mOsc2On = p.osc2On;   // latched per note like the other switches
    mKbd1 = p.osc1Kbd; mKbd2 = p.osc2Kbd; mKbd3 = p.osc3Kbd;   // before the tables are chosen

    // Band-limited wavetables for the oscillators (rebuilt per note: frequency-dependent). Osc 3 only when on.
    const WavetableBank& bank = WavetableBank::Get();
    mTab1 = bank.For(p.osc1Wave, HzOf(mKbd1) * mOsc1Ratio, sr);
    mTab2 = bank.For(p.osc2Wave, HzOf(mKbd2) * mOsc2Ratio, sr);
    mOsc3On = p.osc3On;
    mOsc3Run = p.osc3On || p.osc3ModFilter > 0.0 || p.osc3ModPitch > 0.0 || UsesFm2(p);   // a modulator runs even with the oscillator switched off
    mFm2Src = UsesFm2(p);
    mOsc3Oct = p.osc3Octave < -4 ? -4 : (p.osc3Octave > 4 ? 4 : p.osc3Octave);
    mOsc3Semi = p.osc3Semi < -12 ? -12 : (p.osc3Semi > 12 ? 12 : p.osc3Semi);
    mOsc3FineCents = p.osc3FineCents < -50.0 ? -50.0 : (p.osc3FineCents > 50.0 ? 50.0 : p.osc3FineCents);
    mOsc3DetuneCents = p.osc3DetuneCents < -2400.0 ? -2400.0 : (p.osc3DetuneCents > 2400.0 ? 2400.0 : p.osc3DetuneCents);
    mOsc3Ratio = std::pow(2.0, (double)mOsc3Oct + mOsc3Semi / 12.0 + mOsc3FineCents / 1200.0 + mOsc3DetuneCents / 1200.0);
    mTabOsc3 = mOsc3Run ? bank.For(p.osc3Wave, HzOf(mKbd3) * mOsc3Ratio, sr) : nullptr;
    mWtLvl1 = WtBank::LevelFor(HzOf(mKbd1) * mOsc1Ratio, sr); mWtLvl2 = WtBank::LevelFor(HzOf(mKbd2) * mOsc2Ratio, sr);
    mWtLvl3 = mOsc3Run ? WtBank::LevelFor(HzOf(mKbd3) * mOsc3Ratio, sr) : 0;

    mOsc1Inc = std::min(0.49, mFreq * mOsc1Ratio / sr);
    mOsc1RefInc = std::min(0.49, mFreq * mOsc1RingRatio / sr);   // ring follow carrier: octave + fine only (arch. 5.1)
    mOsc2Inc = std::min(kStep2Max, (mFreq * mOsc2Ratio) / sr);
    mOsc3Inc = mOsc3Run ? std::min(0.49, (mFreq * mOsc3Ratio) / sr) : 0.0;
    SetupP2(p, midi, velocity01, sr, glideFromMidi, slide, keepFilter);
    BuildIntervalTables(p.osc1Wave, p.osc2Wave, p.osc3Wave);
    if (!sounding) RestartPhases(Clamp01(p.oscPhase), Clamp01(p.unisonPhase), p.osc3Octave < 0 ? 0.5 : 1.0);
    if (!sounding && mFilterMode >= 9) { RestartStacks(); if (mSync) mNz2.Restart(); mNz3.Restart(); }
    if (!sounding) StartTextures(midi);
    SetupDrift(p.drift, pause, sr);

    mLfoInc = p.lfoOn ? std::min(0.49, p.lfoRateHz / sr) : 0.0;
    UpdateDecayScales();   // decay time dilation of this note from the LFO targets - after the free LFO rate is in place
    // LFO phase keeps running across triggers so pads do not reset their drift.

    mOsc1Lvl = Clamp01(p.osc1Level);
    mOsc2Lvl = Clamp01(p.osc2Level);
    mOsc3Lvl = Clamp01(p.osc3Level);
    mRect1 = Clamp01(p.osc1Rectify);
    mRect2 = Clamp01(p.osc2Rectify);
    mRect3 = Clamp01(p.osc3Rectify);
    mRampAmp1 = RampAmp(p.osc1Wave); mRampAmp2 = RampAmp(p.osc2Wave); mRampAmp3 = RampAmp(p.osc3Wave);
    mSine = Clamp01(p.shape); mSinePhase = Clamp01(p.shapePhase);
    mShapeCurve = p.shapeCurve; mShapeMs = p.shapeMs; SetShapeCurve(p.shapeDraw);
    mOscPan[0] = ClampPan(p.osc1Pan); mOscPan[1] = ClampPan(p.osc2Pan); mOscPan[2] = ClampPan(p.osc3Pan);
    mApMix = Clamp01(p.apMix); mApHz = ApHzOf(p.apHz); mApFb = ApFbOf(p.apFb); mApTrack = Clamp01(p.apTrack);
    mOscLp[0] = Clamp01(p.osc1Lp); mOscLp[1] = Clamp01(p.osc2Lp); mOscLp[2] = Clamp01(p.osc3Lp);
    mDbl[0] = Clamp01(p.osc1Dbl); mDblRatio[0] = DblRatioOf(p.osc1DblSemi); mDblPos[0] = Clamp01(p.osc1DblPos);
    mDbl[1] = Clamp01(p.osc2Dbl); mDblRatio[1] = DblRatioOf(p.osc2DblSemi); mDblPos[1] = Clamp01(p.osc2DblPos);
    mDbl[2] = Clamp01(p.osc3Dbl); mDblRatio[2] = DblRatioOf(p.osc3DblSemi); mDblPos[2] = Clamp01(p.osc3DblPos);
    mSat1 = Clamp01(p.osc1Sat);   // saturation per oscillator, 0 = linear
    mSat2 = Clamp01(p.osc2Sat);
    mSat3 = Clamp01(p.osc3Sat);
    // Osc 3 as modulation source: latched per note like the other osc 3 switches; the modulator voice starts at phase 0.
    mOsc3LowMode = p.osc3LowMode;
    mOsc3ModTrack = p.osc3ModTrack;
    mOsc3ModCents = Clamp01(p.osc3ModFilter) * kOsc3ModMaxCents;
    mOsc1LowMode = p.osc1LowMode; mOsc2LowMode = p.osc2LowMode;
    mOsc1ModTrack = p.osc1ModTrack; mOsc2ModTrack = p.osc2ModTrack;
    mOsc1ModCents = Clamp01(p.osc1ModFilter) * kOsc3ModMaxCents;
    mOsc2ModCents = Clamp01(p.osc2ModFilter) * kOsc3ModMaxCents;
    mModPhase = mModPhase1 = mModPhase2 = 0.0;
    mPm1 = PitchModCents(p.osc1ModPitch); mPm2 = PitchModCents(p.osc2ModPitch); mPm3 = PitchModCents(p.osc3ModPitch);
    mWheelDepth = p.wheelDepth < 0.0 ? 0.0 : (p.wheelDepth > 1.0 ? 1.0 : p.wheelDepth); mFm1 = mFm2 = mFm3 = 1.0;
    mWheelVib = p.wheelVib; mCtlWideRate = p.ctlWideRate;
    mPwCur = mPulseW3; mPwCur1 = mPulseW1; mPwCur2 = mPulseW2;   // a modulator reads the width of its own oscillator
    UpdateModInc();
    mDrive   = p.drive > 0.5 ? p.drive : 0.5;
    mTrimAmt = Clamp01(p.resTrimAmt);   // scale of the ladder input trim; 1 = full
    mClipGain = ClipGainOf(p); mClipHigh = ClipHighOf(p); mClipLow = ClipLowOf(p);
    if (!keepFilter) mClipX1L = mClipX1R = 0.0;
    mResonance = p.resonance < 0.0 ? 0.0 : (p.resonance > 1.6 ? 1.6 : p.resonance);   // ~0..1 sings; >~1.2 self-osc
    mCutoff  = p.cutoffHz < kMinCutoffHz ? kMinCutoffHz : (p.cutoffHz > sr * 0.45 ? sr * 0.45 : p.cutoffHz);
    mFEnvVel = VelEnvMul(p.velToFEnv, velocity01);
    mFEnvAmtSemi = p.fEnvAmtSemi * mFEnvVel;
    mLfoCents    = p.lfoOn ? p.lfoCents : 0.0;

    const double vel = velocity01 < 0.0 ? 0.0 : (velocity01 > 1.0 ? 1.0 : velocity01);
    const double vol = masterVol < 0.0 ? 0.0 : (masterVol > 1.0 ? 1.0 : masterVol);
    mPeak = 0.25 * VelAmp(vel, p.velAmpCurve) * VelDb(vel, p.velAmpDb) * vol;   // headroom for the polyphonic mix
    mClipRef = 0.208 * vol;     // one oscillator at full level and full envelope, the unit of the output limits

    // --- Envelope breakpoints (sample indices). The note EVENT lasts mDurSamples; the release
    // tail (mRelTailN) plays BEYOND it, so a held pad keeps sounding after note-off. ---
    const int D = static_cast<int>(std::llround(std::max(durSec, 0.03) * sr));
    mDurSamples = D < 4 ? 4 : D;

    mAttN = MsToSamples(p.aAttackMs, sr);
    if (ampNow > 0.0) mAttN = std::max(mAttN, MsToSamples(1.0, sr));   // from a sounding level: never a step
    mAttExp = std::pow(4.0, p.aAttackCurve < -1.0 ? -1.0 : (p.aAttackCurve > 1.0 ? 1.0 : p.aAttackCurve));
    mEnvCurve = Clamp01(p.envCurve); mEnvExp = p.envExp;
    mSign1 = p.osc1Invert ? -1.0 : 1.0; mSign2 = p.osc2Invert ? -1.0 : 1.0; mSign3 = p.osc3Invert ? -1.0 : 1.0;
    mCutLimit = MeasuredType(p.filterMode);
    mAttStart = ampNow;
    mFStart = fenvNow;
    mE3Start = e3Now;
    mRelTailN = MsToSamples(p.aReleaseMs, sr);
    if (mRelTailN < 1) mRelTailN = 1;   // always a tiny fade-out, never a hard click
    mTotalSamples = mDurSamples + mRelTailN;
    mDecN = MsToSamples(p.aDecayMs, sr);
    mAmpSustain = Clamp01(p.aSustain);
    SetupGate(p, ampNow);
    // Attack and decay keep their set times. A note that ends earlier releases from the level reached by then.
    mRelStartLevel = AmpHold(mDurSamples);

    mFAttN = MsToSamples(p.fEnvAttackMs, sr);
    mFDecN = MsToSamples(p.fEnvDecayMs, sr);
    mFSustain = Clamp01(p.fEnvSustain);
    // Env 3: the same breakpoints on its own times, latched per note like the filter envelope.
    mE3AttN = MsToSamples(p.env3AttackMs, sr);
    mE3DecN = MsToSamples(p.env3DecayMs, sr);
    mE3Sustain = Clamp01(p.env3Sustain);
    mE3Lin = Clamp01(p.env3Linear);
    mE3RelN = p.env3ReleaseMs > 0.0 ? MsToSamples(p.env3ReleaseMs, sr) : 0;
    mE3RunsOn = p.env3ReleaseMs > kEnv3RunOnMs;
    mEnv3Invert = p.env3Invert;

    mFilterR.SetSampleRate(sr);
    mFilter.SetSampleRate(sr);
    if (!keepFilter) { mSineLastL = mSineLastR = mSineDcL = mSineDcR = 0.0; mSineOsL.Reset(); mSineOsR.Reset(); mOwnOsL.Reset(); mOwnOsR.Reset(); mApL = ApState(); mApR = ApState(); mApCoefHz = -1.0; for (auto& a : mLpState) for (auto& b : a) b = LpState(); mPhDbl[0] = mPhDbl[1] = mPhDbl[2] = 0.0; mFilter.Reset(); mFilterR.Reset(); mDiodeL.Reset(); mDiodeR.Reset(); mOrigL.Reset(); mOrigR.Reset(); }
    // own start phases of an oscillator and its Double; they replace the common ones for that oscillator
    if (!sounding)
    {
      StartAt(p.osc1Phase, p.osc1DblPhase, mOsc1Phase, mPhDbl[0], mPh1);
      StartAt(p.osc2Phase, p.osc2DblPhase, mOsc2Phase, mPhDbl[1], mPh2);
      StartAt(p.osc3Phase, p.osc3DblPhase, mOsc3Phase, mPhDbl[2], mPh3);
    }
    mFilter.SetCutoffHz(mCutoff);
    mFilter.SetResonance(mResonance);
    mFilterR.SetCutoffHz(mCutoff);
    mFilterR.SetResonance(mResonance);
    mCutNow = mLiveCutoff.load(std::memory_order_relaxed);
    mResNow = mLiveResonance.load(std::memory_order_relaxed);
    mDriveNow = mLiveDrive.load(std::memory_order_relaxed);
    // oscillator level envelopes: a sounding voice moves on from the level it has, a silent one starts at zero
    mOscEnvAny = false;
    const bool envOn[3] = { p.osc1EnvOn, p.osc2EnvOn, p.osc3EnvOn };
    const double envT[3][5] = { { p.osc1EnvDelayMs, p.osc1EnvAttackMs, p.osc1EnvDecayMs, p.osc1EnvSustain, p.osc1EnvReleaseMs },
                                { p.osc2EnvDelayMs, p.osc2EnvAttackMs, p.osc2EnvDecayMs, p.osc2EnvSustain, p.osc2EnvReleaseMs },
                                { p.osc3EnvDelayMs, p.osc3EnvAttackMs, p.osc3EnvDecayMs, p.osc3EnvSustain, p.osc3EnvReleaseMs } };
    for (int i = 0; i < 3; ++i)
    {
      OscEnv& e = mOscEnv[i];
      e.start = !envOn[i] ? 1.0 : (sounding ? OscEnvAt(i, mSamplesSinceTrigger) : 0.0);
      e.on = envOn[i];
      e.dly = envT[i][0] > 0.0 ? MsToSamples(envT[i][0], sr) : 0;
      e.att = std::max(1, MsToSamples(envT[i][1], sr));
      e.dec = std::max(1, MsToSamples(envT[i][2], sr));
      e.sus = Clamp01(envT[i][3]);
      e.rel = envT[i][4] > 0.0 ? std::max(1, MsToSamples(envT[i][4], sr)) : 0;
      const double bend = i == 0 ? p.osc1EnvCurve : (i == 1 ? p.osc2EnvCurve : p.osc3EnvCurve);
      e.curve = bend < 0.1 ? 0.1 : (bend > 4.0 ? 4.0 : bend);
      mOscEnvAny = mOscEnvAny || e.on;
    }
    mSamplesSinceTrigger = 0;
    mCtlTick = 0;
    mChokeLeft = -1;
    mPrimed = true;
    mLfoRunsIdle = p.mono;
    mDetuneCents = p.osc2DetuneCents;
    mKeyTrackNow = ClampTrack(p.keyTrack); mVelCutNow = p.velToCutoffSemi; mVelAnchor = Clamp01(p.velCutAnchor);
    mPressOct = p.aftertouchOct < 0.0 ? 0.0 : (p.aftertouchOct > 4.0 ? 4.0 : p.aftertouchOct);
    mBendRange = p.bendRangeSemi < 0 ? 0 : (p.bendRangeSemi > 24 ? 24 : p.bendRangeSemi);   // the bend range is taken over per note like the other selectors
    mBendTarget = mBendWheel * mBendRange;   // a wheel that is already held counts with the range of this note
    mUniDetNow = p.unisonDetuneCents < 0.0 ? 0.0 : p.unisonDetuneCents; mUniSpreadNow = ClampPan(p.unisonSpread);
    mPan = ClampPan(p.pan);
    mFmAmt = ClampFm(p.fm); mFm2Amt = Clamp01(p.fm2); mFm3Amt = Clamp01(p.fm3); mFmTrack = Clamp01(p.fmTrack);
    mSatK = SatK(p.sat); mSatPost = p.satPost; mSatOpen = p.cutoffHz >= kSatPerCopyHz;
    mOrigL.poles = mOrigR.poles = p.filterSlope / 6.0;
    mFmDcK = 2.0 * kPi * 5.0 / mSampleRate;
    mShape = ShapeOf(p);
  }
  // Keyboard (held) note: sounds until Release() is called. Delegates to Trigger() with a
  // very long event, so attack/decay/sustain run naturally and the voice simply keeps its
  // sustain level indefinitely instead of dying at the end of a sequencer event.
  void TriggerHeld(int midi, double velocity01, double masterVol, int glideFromMidi = -1)
  {
    Trigger(midi, velocity01, kHeldNoteDurSec, masterVol, glideFromMidi);
  }

  // Legato: the sounding note moves to another key. Envelopes, phases, filter and velocity carry on; with a glide time
  // the pitch slides there.
  void MoveTo(int midi, int glideFromMidi)
  {
    if (!IsActive()) return;
    midi = midi < 0 ? 0 : (midi > 131 ? 131 : midi);
    const SynthParams& p = TakeParams();
    const double sr = mSampleRate;
    const double fromLog = mGliding ? mLogCur : std::log2(mFreq);
    if (p.keyTrack > 0.0) mKeyVelMul *= Pow2(ClampTrack(p.keyTrack) * (midi - mBaseMidi) / 12.0);
    mBaseMidi = mNoteMidi = midi;
    mFreq = 440.0 * std::pow(2.0, (midi - 69 + mPitchSemi) / 12.0);
    const WavetableBank& bank = WavetableBank::Get();
    mTab1 = bank.For(p.osc1Wave, HzOf(mKbd1) * mOsc1Ratio, sr);
    mTab2 = bank.For(p.osc2Wave, HzOf(mKbd2) * mOsc2Ratio, sr);
    if (mOsc3Run) { mTabOsc3 = bank.For(p.osc3Wave, HzOf(mKbd3) * mOsc3Ratio, sr); mWtLvl3 = WtBank::LevelFor(HzOf(mKbd3) * mOsc3Ratio, sr); }
    mWtLvl1 = WtBank::LevelFor(HzOf(mKbd1) * mOsc1Ratio, sr); mWtLvl2 = WtBank::LevelFor(HzOf(mKbd2) * mOsc2Ratio, sr);
    BuildIntervalTables(p.osc1Wave, p.osc2Wave, p.osc3Wave);
    mLogTgt = std::log2(mFreq);
    mGlideLin = false;
    mGlideCurve = Clamp01(p.glideCurve);
    mGliding = p.glideMs > 0.0 && glideFromMidi >= 0;
    if (mGliding)
    {
      mGlideK = 1.0 - std::exp(-1.0 / std::max(1.0, p.glideMs * 0.001 * sr / 3.0));
      if (mGlideCurve > 0.0) StartLinearGlide(fromLog, p.glideMs, sr);   // curve > 0: the constant step takes part
    }
    if (mGliding && !mGlideLin)
    {
      mLogCur = fromLog;
      mGlideK = 1.0 - std::exp(-1.0 / std::max(1.0, p.glideMs * 0.001 * sr / 3.0));
    }
    else
    {
      mOsc1Inc = std::min(0.49, mFreq * mOsc1Ratio / sr);
      mOsc1RefInc = std::min(0.49, mFreq * mOsc1RingRatio / sr);   // ring follow carrier: octave + fine only (arch. 5.1)
      mOsc2Inc = std::min(kStep2Max, (mFreq * mOsc2Ratio) / sr);
      mOsc3Inc = mOsc3Run ? std::min(0.49, (mFreq * mOsc3Ratio) / sr) : 0.0;
    }
  }

  // Performance controllers (audio thread): pitch bend wheel position -1..1 (the range parameter scales it into
  // semitones), modulation wheel and channel pressure 0..1. The wheel adds vibrato, pressure opens the filter.
  // They are approached smoothly.
  void SetBend(double wheel) { mBendWheel = wheel < -1.0 ? -1.0 : (wheel > 1.0 ? 1.0 : wheel); mBendTarget = mBendWheel * mBendRange; }
  void SetCtl(int c, double v) { mCtlExt[c & 1] = v < -1.0 ? -1.0 : (v > 1.0 ? 1.0 : v); }   // value of an assigned pitch bend or CC
  void SetModWheel(double v) { mWheelTarget = Clamp01(v); }
  void SetPressure(double v) { mPressTarget = Clamp01(v); }

  // Ends a held note now: the voice stays alive for mRelTailN more samples and fades from
  // its current level (attack/decay/sustain, whichever it was in) down to zero.
  void Release()
  {
    if (mSamplesSinceTrigger < 0 || mSamplesSinceTrigger >= mTotalSamples) return;   // idle or already done
    if (mVersion.load(std::memory_order_acquire) != mSeenVersion) TakeLive();   // a release time set just before
    const int now = mSamplesSinceTrigger;
    mRelStartLevel = AmpAt(now);   // level at the moment of release, pre-tail formula
    mDurSamples = now < 1 ? 1 : now;
    mTotalSamples = mDurSamples + mRelTailN;
  }

  // Mono mode: cuts the voice with a short fade (kChokeMs) on top of whatever its envelopes are doing, so no click.
  // A voice that has not rendered a sample yet (second note at the same sample) is silenced at once.
  void Choke()
  {
    if (!IsActive() || mChokeLeft >= 0) return;
    if (mSamplesSinceTrigger == 0) { mTotalSamples = 0; return; }
    mChokeLen = std::max(1, MsToSamples(kChokeMs, mSampleRate));
    mChokeLeft = mChokeLen;
  }

  bool IsActive() const { return mSamplesSinceTrigger >= 0 && mSamplesSinceTrigger < mTotalSamples; }
  // The note itself still sounds: not released, not ended, not cut off.
  bool IsHeld() const { return mSamplesSinceTrigger >= 0 && mSamplesSinceTrigger < mDurSamples && mChokeLeft < 0; }

  // Fraction of the note already played (0..1). Voice stealing uses this to cut the note that is
  // closest to its natural end, so a young drone never gets killed by a new short pluck.
  double ProgressFrac() const
  {
    if (mTotalSamples <= 0) return 1.0;
    const double p = (double)mSamplesSinceTrigger / (double)mTotalSamples;
    return p < 0.0 ? 0.0 : (p > 1.0 ? 1.0 : p);
  }

  // Test support: the next Trigger() starts without carried-over phases, filter state and level. LFOs and noise generator
  // keep running.
  void ForgetCarriedState()
  {
    mOsc1Phase = mOsc2Phase = mOsc3Phase = 0.0;
    mUniSeeded = 0; mIdleSamples = 0; mPrimed = false; mSamplesSinceTrigger = -1; mChokeLeft = -1;
  }

  // Oscillator phase 0..1 (test harness). osc: 0 = osc1, 1 = osc2, 2 = osc3; unisonVoice >= 0 picks a unison copy.
  double OscPhase(int osc, int unisonVoice = -1) const
  {
    if (osc == 2) return unisonVoice >= 0 ? mPh3[unisonVoice] : mOsc3Phase;
    if (unisonVoice >= 0) return osc == 0 ? mPh1[unisonVoice] : mPh2[unisonVoice];
    return osc == 0 ? mOsc1Phase : mOsc2Phase;
  }

  // LFO phase 0..1 (test harness). lfo: 1, 2, 3 or 4.
  double LfoPhase(int lfo) const { return lfo == 2 ? mLfo2Phase : (lfo == 3 ? mLfo3Phase : (lfo == 4 ? mLfo4Phase : mLfoPhase)); }

  // Adds this voice's next nFrames samples into out[] (mono). Non-const: oscillator phases,
  // the ladder states, the LFO phase and the note position all advance per rendered sample.
  void Process(double* out, int nFrames) { Render(out, nullptr, nFrames); }

  // Stereo render (unison voices spread over L/R when unisonVoices > 1; otherwise L == R). Adds into both buffers.
  void ProcessStereo(double* outL, double* outR, int nFrames) { Render(outL, outR, nFrames); }

private:
  static double Pow2(double x) { return std::exp2(x); }
  static double ClampPan(double v) { return v < -1.0 ? -1.0 : (v > 1.0 ? 1.0 : v); }

  // Fixed pulses: two saws apart by 1 - duty, without renormalising. 0 = not a fixed pulse.
  static double FixedPulse(Wave w) { return w == kPulse35 ? 0.65 : (w == kPulse15 ? 0.85 : (w == kPulse25 ? 0.75 : 0.0)); }
  // The original types keep the harmonics at one height (WaveTab::level) and read like the original with two points, the
  // other types keep the peak at 1.
  double OscRead(const WaveTab& tab, double ph, bool pulse, double w, double fixed) const
  {
    const bool original = mFilterMode >= 9;
    const double g = original ? tab.level : 1.0;
    const auto read = [&](double at) { return original ? TabReadLinear(tab, at) : TabRead(tab, at); };
    if (fixed > 0.0)
    {
      double q = ph + fixed; if (q >= 1.0) q -= 1.0;
      return g * (read(ph) - read(q));
    }
    if (!pulse) return g * read(ph);
    double p2 = ph + w; if (p2 >= 1.0) p2 -= 1.0;
    const double a = std::max(2.0 * w, 2.0 * (1.0 - w));
    return g * (read(ph) - read(p2)) / a;
  }

  // The original types: a tone exactly on a switch note (24, 27 .. 87, within 2e-5 semitones) reads the table below that
  // note or the one from it, depending on the pitch knob offset of its oscillator in semitones. Measured on Synth1
  // (tools/messwerkzeuge/synth1/abnahme/C1tie.txt), no formula found: bit j of kDown[offset + 60] set = note 24 + 3 j
  // reads below. hz is the pitch before the step cut. The sub counts as offset 0.
  static double TieHz(double hz, int semi)
  {
    static constexpr unsigned kDown[128] = {
      32767u, 32767u, 45055u, 65535u, 65535u, 131071u, 68369u, 131071u, 241663u, 512u,
      262143u, 524287u, 264704u, 524287u, 1028095u, 1048575u, 995191u, 1048575u, 1032191u, 1027003u,
      3125247u, 3145727u, 888797u, 3145727u, 3141631u, 3124155u, 3125247u, 3145727u, 3092343u, 3145727u,
      3129343u, 3124155u, 3125247u, 786944u, 888797u, 3145727u, 788992u, 3124155u, 3124155u, 888797u,
      3092343u, 855893u, 3124155u, 3124155u, 3124155u, 3092343u, 888797u, 888797u, 788992u, 887705u,
      3124155u, 887705u, 854801u, 855893u, 592657u, 788992u, 821896u, 786944u, 854801u, 854801u,
      788992u, 526848u, 592657u, 788480u, 854801u, 854801u, 592657u, 526848u, 821896u, 524800u,
      788480u, 854801u, 788992u, 526848u, 526848u, 524288u, 786944u, 786944u, 524288u, 526848u,
      526848u, 0u, 788480u, 786432u, 788992u, 524288u, 526848u, 788480u, 0u, 786944u,
      0u, 524288u, 526848u, 0u, 0u, 786432u, 0u, 524288u, 526848u, 0u,
      0u, 786944u, 0u, 524288u, 526848u, 0u, 0u, 0u, 788992u, 524288u,
      0u, 788480u, 0u, 0u, 591872u, 524288u, 0u, 0u, 0u, 0u,
      0u, 0u, 0u, 0u, 0u, 0u, 0u, 0u };
    const double p = 69.0 + 12.0 * std::log2(hz / 440.0);
    const int n = static_cast<int>(std::floor(p + 0.5));
    if (n < 24 || n > 87 || n % 3 != 0 || semi < -60 || semi > 67 || std::fabs(p - n) > 2e-5) return hz;
    const double at = 440.0 * std::pow(2.0, (n - 69) / 12.0);
    return (kDown[semi + 60] >> ((n - 24) / 3)) & 1u ? at * (1.0 - 1e-6) : at * (1.0 + 1e-6);
  }

  // The original types follow the momentary pitch of each oscillator (bend, vibrato, glide included) with their tables.
  // step1..3 are cycles per sample. The copies transposed by the unison interval have tables of their own.
  void FollowPitchTables(double step1, double step2, double step3)
  {
    const WavetableBank& bank = WavetableBank::Get();
    const double sr = mSampleRate;
    const double c1 = Inc1(), c2 = Inc2();
    mTab1 = bank.Original(*mTab1, TieHz(c1 > 0.0 ? step1 * sr * ((mKbd1 ? mOsc1Inc : mFixedInc1) / c1) : step1 * sr, 0));
    mTab2 = bank.Original(*mTab2, TieHz(c2 > 0.0 ? step2 * sr * ((mKbd2 ? mOsc2Inc : mFixedInc2) / c2) : step2 * sr, 12 * static_cast<int>(mOsc2Oct) + mOsc2Semi));
    const double c3 = Inc3(), i3 = mKbd3 ? mOsc3Inc : mFixedInc3;
    if (mTabOsc3 != nullptr) mTabOsc3 = bank.Original(*mTabOsc3, TieHz(c3 > 0.0 ? step3 * sr * (i3 / c3) : step3 * sr, 0));
    if (mUniIv == 0 || mUni <= 1) return;
    const double r = std::exp2(mUniIv / 12.0) * sr;
    if (mTab1i == nullptr || mTab2i == nullptr) return;
    mTab1i = bank.Original(*mTab1i, step1 * r);
    mTab2i = bank.Original(*mTab2i, step2 * r);
    if (mTab3i != nullptr) mTab3i = bank.Original(*mTab3i, step3 * r);
  }

  // Rectify ("osc offset"): an equal power blend of the wave with its own clipped copy, theta = r * 90 degrees,
  // r = 0..1 = offset +5..-5. The clip levels are in units of the wave's ramp amplitude a: the saw and square tables are
  // normalised to their overshoot peak, so their ramp is (pi / 2) / Si(pi) of it.
  static double RampAmp(Wave w) { return (w == kSine || w == kTriangle) ? 1.0 : 0.5 * kPi / 1.851937; }
  static double MoogOffsetShape(double x, double r, double a)
  {
    const double th = r * 0.5 * kPi;
    return std::cos(th) * x + std::sin(th) * std::min(0.4 * a, std::max(-0.8 * a, x));
  }
  double Rectified(double x, double r, double a) const { return MoogOffsetShape(x, r, a); }

  // Saturation stage after the level multiplication. At s = 0 the curve is the exact identity,
  // so the pass-through stays bit-identical; above it the normalized tanh adds harmonics and warmth.
  static double SatShape(double x, double s)
  {
    if (s <= 0.0) return x;
    const double k = kSatKMax * s;
    return std::tanh(k * x) / std::tanh(k);
  }

  // Oscillator reads: wavetable oscillators morph with the PWM modulation (pw - centre width); the WtPos slot target
  // adds its offset to the same read position, before the 0..1 clamp in Read. Oscillators with another wave ignore it.
  // Rectify shapes the raw oscillator output before the level multiplication; the saturation is applied after the level at
  // the mix sites below. Every oscillator reads its own table and moves around its own pulse width.
  static int ClampWtSet(int own) { return own < 0 ? 0 : (own >= kWtSets ? kWtSets - 1 : own); }

  static double DblRatioOf(double semi) { return std::exp2((semi < -48.0 ? -48.0 : (semi > 48.0 ? 48.0 : semi)) / 12.0); }

  double Osc1Raw(double ph, double pw) const
  {
    if (mNz1.on) return mNz1.now;   // noise waves: the value of this sample, shared by the audio path and the modulator
    return mW1Wt ? WtBank::Get().Read(mWtSet1, mWtLvl1, mWt1Pos + (pw - mPulseW1) * 2.0 + kSlotWtPos * mMod[kDestWtPos], ph)
                           : OscRead(*mTab1, ph, mW1Pulse, pw, mFix1);
  }
  double Osc1(double ph, double pw) const
  {
    const double v = Osc1Raw(ph, pw);
    return mRect1 > 0.0 ? Rectified(mSign1 * v, mRect1, mRampAmp1) : mSign1 * v;
  }
  double Osc2Raw(double ph, double pw) const
  {
    if (mNz2.on) return mNz2.now;
    return mW2Wt ? WtBank::Get().Read(mWtSet2, mWtLvl2, mWt2Pos + (pw - mPulseW2) * 2.0 + kSlotWtPos * mMod[kDestWtPos], ph)
                           : OscRead(*mTab2, ph, mW2Pulse, pw, mFix2);
  }
  double Osc2(double ph, double pw) const
  {
    const double v = Osc2Raw(ph, pw);
    return mRect2 > 0.0 ? Rectified(mSign2 * v, mRect2, mRampAmp2) : mSign2 * v;
  }
  // Osc 2 as the FM modulator of osc 1. Under hard sync our own types read saw and pulse without band limiting: right
  // after the reset the modulator already has its full value, which the ringing of the tables would take away. The
  // original types (imported sounds) modulate from the tables with sync on and off (measured to the sample).
  static constexpr double kRegisterNoiseFm = 0.97076;
  double FmWave2(double ph, double pw) const
  {
    // The register noise of the original is weaker as a modulator than it is heard (measured to the sample: 0.97076, with sync on and off).
    if (mFilterMode >= 9 && mNz2.FromRegister()) return Osc2(ph, pw) * kRegisterNoiseFm;
    if (mFilterMode >= 9 || !mSync || mRect2 > 0.0 || !(mW2Saw || mW2Pulse)) return Osc2(ph, pw);
    if (mW2Saw) return mSign2 * (1.0 - 2.0 * ph);
    return mSign2 * (ph < 1.0 - pw ? 2.0 * pw : 2.0 * pw - 2.0) / std::max(2.0 * pw, 2.0 * (1.0 - pw));
  }
  double Osc3Raw(double ph, double pw) const
  {
    if (mNz3.on) return mNz3.now;   // noise waves: the value of this sample, shared by the audio path and the modulator
    return mW3Wt ? WtBank::Get().Read(mWtSet3, mWtLvl3, mWt3Pos + (pw - mPulseW3) * 2.0 + kSlotWtPos * mMod[kDestWtPos], ph) : OscRead(*mTabOsc3, ph, mW3Pulse, pw, mFix3);
  }
  double Osc3(double ph, double pw) const
  {
    const double v = Osc3Raw(ph, pw);
    return mRect3 > 0.0 ? Rectified(mSign3 * v, mRect3, mRampAmp3) : mSign3 * v;
  }
  double mKeyVelMulTmp(int midi, double velocity01, const SynthParams& p) const
  {
    double m = 1.0;
    m *= KeyMul(p.keyTrack, midi, MeasuredType(p.filterMode), p.filterMode >= 9 ? 48 : 60);
    if (p.velToCutoffSemi != 0.0) m *= VelMul(p.velToCutoffSemi, velocity01, Clamp01(p.velCutAnchor));
    return m;
  }

  static double Frac(double x) { return x - std::floor(x); }
  // Osc 3 is needed as the FM source of osc 2: the knob is up, or something modulates it.
  static bool UsesFm2(const SynthParams& p)
  {
    for (int d : { p.lfo1DestA, p.lfo1DestB, p.lfo2DestA, p.lfo2DestB, p.lfo3DestA, p.lfo3DestB, p.lfo4DestA, p.lfo4DestB, p.env3DestA, p.env3DestB, p.ctl1Dest, p.ctl2Dest })
      if (d == kDestFm2) return true;
    return p.fm2 > 0.0;
  }
  // A modulator that is frequency modulated itself has a mean value, which would detune the oscillator it drives. That
  // mean is taken out: the running average from the first sample on, later a 5 Hz follower. A plain modulator passes
  // unchanged. One state per modulated oscillator and unison copy (the last one is the single voice).
  // The sub of the original (oscillator 3 of an imported sound) hangs on oscillator 1: what FM does to that
  // oscillator's step, it does to the sub's too.
  double SubFm(double step, double d) const { return mFilterMode >= 9 && d > 0.0 ? step / d : 1.0; }
  double FmSource(bool modulated, int target, int copy, double x)
  {
    if (!modulated) return x;
    DcState& d = mFmDc[target][copy];
    if (d.k > mFmDcK) { d.mean += (x - d.mean) * d.k; d.k = 1.0 / (1.0 / d.k + 1.0); }
    else d.mean += (x - d.mean) * mFmDcK;
    return x - d.mean;
  }
  // The step of osc 1 under FM: x is index times modulator. The original types (imported sounds) carry one unit of
  // 2^-27 of a cycle more on every sample when osc 2 is synced (measured).
  double FmStep(double d, double x) const
  {
    return mSync && mFilterMode >= 9 ? d + d * x + 1.0 / 134217728.0 : d * (1.0 + x);
  }
  // Osc 2 restarts with every new cycle of osc 1 and also while FM runs osc 1 backwards. The original types (imported
  // sounds) only while the phase falls: not on the sample on which it passes below 0 and comes back at the top (measured).
  bool SyncBack(double phase, double step) const { return step < 0.0 && (mFilterMode < 9 || phase - step < 1.0); }
  // Same result as Frac, without the floor call for the usual case of a phase less than one cycle past the end.
  static double Wrap(double x)
  {
    if (x >= 1.0) { x -= 1.0; return x < 1.0 ? x : Frac(x); }
    return x >= 0.0 ? x : Frac(x);
  }

  // The frequency of an oscillator: with Kbd on the note, else fixed at middle C (global transpose included).
  double FixedHz() const { return 440.0 * std::pow(2.0, (60 - 69 + mPitchSemi) / 12.0); }
  double HzOf(bool kbd) const { return kbd ? mFreq : FixedHz(); }
  // The original types (imported sounds) take the step of a phase with limited precision (measured): the pitch of the
  // note as a float; times the interval (a float itself) and the fine tuning of the oscillator, as a float again; for
  // osc 2 then times the fine tuning it shares with osc 1 (the detune of osc 1), as a float once more. The step in
  // 2^-27 of a cycle is rounded to a float before it is cut. Low notes run a few ppm flat by that, which decides where
  // a synced follower starts. Their osc 2 ends at 22000 Hz at every sample rate, the sub takes its step from osc 1.
  static constexpr double kStep2Max = 0.4999;   // the steps of osc 2 are kept up to here, Inc2 applies the ceiling
  double OriginalStep(float hz) const
  {
    return std::floor(static_cast<float>(static_cast<double>(hz) / mSampleRate * 134217728.0)) / 134217728.0;
  }
  // The factors of the above; osc2DetuneCents is passed in as it is not yet ramped when a note starts.
  void SetOriginalFactors(double osc2DetuneCents)
  {
    mInterval1 = static_cast<float>(std::pow(2.0, (double)mOsc1Oct + mOsc1Semi / 12.0));
    mInterval2 = static_cast<float>(std::pow(2.0, (double)mOsc2Oct + mOsc2Semi / 12.0));
    mFine1 = std::pow(2.0, (mOsc1FineCents + mOsc1DetuneCents) / 1200.0);
    mFine2 = std::pow(2.0, (mOsc2FineCents + osc2DetuneCents - mOsc1DetuneCents) / 1200.0);
    mFineBoth = std::pow(2.0, mOsc1DetuneCents / 1200.0);
  }
  double Inc1() const
  {
    const double i = mKbd1 ? mOsc1Inc : mFixedInc1;
    if (mFilterMode < 9) return i;
    const float note = static_cast<float>(i * mSampleRate / mOsc1Ratio);
    return OriginalStep(static_cast<float>(static_cast<double>(note) * mInterval1 * mFine1));
  }
  double Inc2() const
  {
    const double i = mKbd2 ? mOsc2Inc : mFixedInc2;
    if (mFilterMode < 9) return std::min(i, 0.49);
    const float note = static_cast<float>(i * mSampleRate / mOsc2Ratio);
    const float own = static_cast<float>(static_cast<double>(note) * mInterval2 * mFine2);
    return OriginalStep(std::min(static_cast<float>(own * mFineBoth), 22000.0f));
  }
  double Inc3() const
  {
    if (!mOsc3Run) return 0.0;
    const double i = mKbd3 ? mOsc3Inc : mFixedInc3, i1 = mKbd1 ? mOsc1Inc : mFixedInc1;
    return mFilterMode < 9 || i1 <= 0.0 ? i : Inc1() * (i / i1);
  }

  // Depth law of the pitch modulation: 6000 cents times the curve of its level knobs.
  static double PitchModCurve(double v) { return (std::exp(3.0 * Clamp01(v)) - 1.0) / (std::exp(3.0) - 1.0); }
  static double PitchModCents(double amount) { return 6000.0 * PitchModCurve(amount); }
  // The depth with the Pitch Mod target added to the knob behind it; an oscillator whose knob is at 0 stays out.
  static double ShiftPitchMod(double cents, double add)
  {
    if (cents <= 0.0) return cents;
    return PitchModCents(std::log(1.0 + cents / 6000.0 * (std::exp(3.0) - 1.0)) / 3.0 + add);
  }
  // Peak frequency deviation of the linear FM in multiples of the carrier frequency.
  // Square law up to half way (index 2), above that four doublings up to 32: deep FM in the upper half of the knob.
  static double FmIndex(double amount) { return amount <= 0.5 ? 8.0 * amount * amount : 2.0 * std::exp2(8.0 * amount - 4.0); }
  // the FM amount of osc 1 reaches a quarter further than the other two
  static double ClampFm(double a) { return a < 0.0 ? 0.0 : (a > 1.25 ? 1.25 : a); }
  // LFO and Env 3 move the three FM amounts along a curved scale of 127 positions (measured): the knob's position is where
  // they start. An LFO swings around it, its amount being that part of the scale to either side. Env 3 moves by its amount
  // as a part of the way: upwards to the top, downwards to zero, both seen from the lowest point of the LFOs' swing (the
  // knob itself without an LFO). So LFO and Env 3 together add up as measured, and each alone stays as one expects. This
  // is the index per position with a saw as modulator, exponential between two positions, linear below position 1.
  static constexpr double kOriginalFm[128] = {
  0, 0.00550411381, 0.0113441314, 0.0175123505, 0.0240256796, 0.0309012698, 0.0381628343, 0.0458295413,
  0.0539259292, 0.0624735665, 0.071501807, 0.0810307787, 0.091094916, 0.101720723, 0.112940924, 0.124787089,
  0.137297585, 0.150504183, 0.164450508, 0.179176356, 0.194724129, 0.211143599, 0.228478345, 0.246783273,
  0.266110902, 0.286518726, 0.308072016, 0.330815895, 0.3548437, 0.380211678, 0.406994963, 0.435277036,
  0.465140505, 0.496672117, 0.529966172, 0.565122119, 0.60224242, 0.641437594, 0.682825029, 0.726526046,
  0.772669011, 0.821391063, 0.87283597, 0.927156613, 0.984516032, 1.04508012, 1.10902671, 1.17654941,
  1.24785027, 1.32313076, 1.40262382, 1.48655693, 1.5751828, 1.66876504, 1.76757964, 1.87191535,
  1.9820841, 2.09841372, 2.22123829, 2.35093132, 2.48788132, 2.63247389, 2.78515519, 2.94637312,
  3.11660811, 3.29635201, 3.4861437, 3.68654259, 3.89814745, 4.12157484, 4.35749576, 4.60660653,
  4.86963891, 5.14737359, 5.44063772, 5.75028908, 6.0772535, 6.42249063, 6.78702816, 7.17194695,
  7.5783713, 8.00751982, 8.46065474, 8.93912186, 9.44433487, 9.9777918, 10.5410612, 11.1358158,
  11.7638249, 12.4269347, 13.1271084, 13.8664249, 14.6470647, 15.471337, 16.3416894, 17.2606898,
  18.2310605, 19.2556783, 20.3375663, 21.4799292, 22.6861501, 23.9597943, 25.3046365, 26.7246464,
  28.2240385, 29.8072556, 31.4789579, 33.2441077, 35.10792, 37.0759224, 39.1539289, 41.3480929,
  43.6649111, 46.1112312, 48.6942946, 51.4217495, 54.3016641, 57.3425583, 60.5534311, 63.9437863,
  67.5236909, 71.3036752, 75.2949473, 79.5093313, 83.9592825, 88.6579849, 93.619338, 98.8580222,
  };
  static double OriginalFm(double k)
  {
    if (k <= 0.0) return 0.0;
    if (k >= 127.0) return kOriginalFm[127] * std::pow(kOriginalFm[127] / kOriginalFm[126], k - 127.0);   // a knob above the scale
    const int i = (int)k;
    return i > 0 ? kOriginalFm[i] * std::pow(kOriginalFm[i + 1] / kOriginalFm[i], k - i) : k * kOriginalFm[1];
  }
  static double OriginalFmKnob(double index)
  {
    if (index <= 0.0) return 0.0;
    if (index >= kOriginalFm[127]) return 127.0 + std::log(index / kOriginalFm[127]) / std::log(kOriginalFm[127] / kOriginalFm[126]);
    const int i = (int)(std::upper_bound(kOriginalFm, kOriginalFm + 128, index) - kOriginalFm) - 1;
    return i > 0 ? i + std::log(index / kOriginalFm[i]) / std::log(kOriginalFm[i + 1] / kOriginalFm[i]) : index / kOriginalFm[1];
  }
  // how strong a modulator its waves are against the saw
  static double OriginalFmWave(Wave w, double pw)
  {
    if (w == kPulse) { const double p = Clamp01(pw); return 1.0 - std::min(p, 1.0 - p); }
    if (w == kTriangle) return 0.8504868;
    if (w == kSine) return 0.853;
    return w == kNoiseWhite ? 1.0 / 0.854 : 1.0;
  }
  // The modulation of one FM amount: where its knob stands, what the LFOs add (in parts of the scale), how far they can
  // reach down, Env 3's amount, and the FM index all of it comes to.
  struct FmMod
  {
    bool on = false;
    double knob = 0.0, wave = 1.0, lfo = 0.0, swing = 0.0, env = 0.0, index = 0.0;
    double envAmt[2] = { 0.0, 0.0 };                     // the two Env 3 slots apart, for their curves
    const LfoCurve* envCurve[2] = { nullptr, nullptr };
  };
  // Env 3 moves fast (its attack can be a few samples): its part is taken every sample, the LFOs' at control rate.
  static void FmModIndex(FmMod& f, double e3)
  {
    const double top = std::max(127.0, f.knob), part = f.envCurve[0] || f.envCurve[1]
      ? f.envAmt[0] * (f.envCurve[0] ? CurveAt(*f.envCurve[0], e3) : e3) + f.envAmt[1] * (f.envCurve[1] ? CurveAt(*f.envCurve[1], e3) : e3)
      : f.env * e3;
    double pos = f.knob + 127.0 * f.lfo;
    if (part != 0.0)
    {
      const double low = std::min(top, std::max(0.0, f.knob - 127.0 * f.swing));
      const double x = (pos - low) / std::max(1e-9, top - low) + part;
      pos = low + x * (x > 0.0 ? top - low : low);
    }
    // a sum that comes down to nothing is exactly nothing: FM off is a case of its own (see FmStep)
    f.index = pos < 1e-6 ? 0.0 : f.wave * OriginalFm(std::min(top, pos));
  }
  void FmModStart(FmMod& f, double amount, double wave, double e3) const
  {
    f.wave = wave; f.knob = OriginalFmKnob(FmIndex(amount) / wave);
    FmModIndex(f, e3);
  }
  // FM Track below 1: the index follows the carrier frequency, the given amount holds at middle C.
  double FmKeyMul(double inc) const { return inc > 0.0 ? std::pow(261.625565 / (inc * mSampleRate), 1.0 - mFmTrack) : 1.0; }
  // Factor on an increment, held below half the sample rate.
  static double FmFactor(double cents, double inc)
  {
    const double f = std::exp2(cents / 1200.0);
    const double top = std::max(0.49, inc);   // a step already above 0.49 stays
    return inc > 0.0 && inc * f > top ? top / inc : f;
  }

  // Hard sync. A follower restarts at the very moment osc 1 wraps, between two samples: m is the phase of osc 1 after
  // that step, dm and ds are the steps of osc 1 and of the follower. SyncStep rounds the jump of the follower's wave on
  // the sample before and after the restart (two-point polynomial), which keeps its aliasing down. m and d are the phase
  // and step of osc 1 at this sample, ph is the follower's phase, r = follower step / step of osc 1, wave reads the follower.
  // The original types (imported sounds) restart the follower on the whole sample and leave the step unsmoothed. The
  // start is not quite phase 0: counted in cells of a 2048-cell table it is frac(follower step * p) / base, with p = the
  // phase of osc 1 one sample before the restart and base = the step of osc 1 without FM, also while FM runs osc 1
  // backwards. That puts quiet partials beside and below the note (measured).
  double SyncPhase(double m, double dm, double ds, double base) const
  {
    if (mFilterMode < 9) return dm > 0.0 ? Frac(m / dm * ds) : 0.0;
    if (base <= 0.0) return 0.0;
    return Frac((m - dm + (dm > 0.0 ? 1.0 : 0.0)) * 2048.0 * ds * 2048.0) / (base * 2048.0) / 2048.0;
  }
  template <class Wave_>
  double SyncStep(double m, double d, double ph, double r, Wave_ wave) const
  {
    if (d <= 0.0 || d >= 0.5 || mFilterMode >= 9) return 0.0;
    if (m >= 1.0 - d)
    {
      const double t = (1.0 - m) / d;   // samples until the restart
      return 0.5 * (wave(0.0) - wave(Frac(ph + t * d * r))) * (1.0 - t) * (1.0 - t);
    }
    if (m < d)
    {
      const double t = m / d;   // samples since the restart
      return -0.5 * (wave(0.0) - wave(Frac(r))) * (1.0 - t) * (1.0 - t);
    }
    return 0.0;
  }
  double Synced2(double ph, double pw, double m, double d, double ds) const
  {
    const double v = Osc2Stack(ph, pw);
    return mSync && d > 0.0 ? v + SyncStep(m, d, ph, ds / d, [this, pw](double p) { return Osc2Stack(p, pw); }) : v;
  }
  double Synced3(double ph, double pw, double m, double d, double ds) const
  {
    const double v = Osc3Stack(ph, pw);
    return mSync3 && d > 0.0 ? v + SyncStep(m, d, ph, ds / d, [this, pw](double p) { return Osc3Stack(p, pw); }) : v;
  }

  // Moves a follower of osc 1 n samples ahead. end1 is where osc 1 gets to (unwrapped): with sync and a wrap on the way the
  // follower restarted at the last one and ran on since then.
  void AdvanceSlave(double& ph, double inc, double end1, double inc1, bool sync, double n) const
  {
    if (sync && end1 >= 1.0 && inc1 > 0.0)
      ph = SyncPhase(Frac(end1), inc1, inc, inc1);
    else
      ph = Frac(ph + n * inc);
  }

  // Osc 1 and osc 2 of one voice n samples ahead, with the same hard-sync rule as the render loop.
  void AdvancePair(double& ph1, double& ph2, double inc1, double inc2, double n) const
  {
    const double end1 = ph1 + n * inc1;
    AdvanceSlave(ph2, inc2, end1, inc1, mSync, n);
    ph1 = Frac(end1);
  }

  // In unison the single phase of osc 1 has to run when osc 1 is not in unison itself, or when a follower that is synced
  // to it has no copy of osc 1 to follow (the follower or the modulator clone is a single voice).
  bool Osc2CloneSynced() const { return mSync && mOsc2ModCents != 0.0 && (mOsc2ModTrack || !mKbd2) && !mOsc2LowMode && mOsc2Uni; }
  bool Osc3CloneSynced() const { return mSync3 && mOsc3ModCents != 0.0 && (mOsc3ModTrack || !mKbd3) && !mOsc3LowMode && mOsc3Uni; }
  bool SingleMasterRuns() const
  {
    return !mOsc1Uni || (mSync && !mOsc2Uni) || (mSync3 && !mOsc3Uni) || Osc2CloneSynced() || Osc3CloneSynced();
  }

  // Free running: all oscillators of the last note n samples ahead (each unison copy at its own detuned increment).
  void AdvancePhases(long long samples)
  {
    const double n = static_cast<double>(samples);
    const bool run3 = mOsc3On || ((mSync3 || mFm2Src) && mOsc3Run);
    const double i1 = Inc1(), i2 = Inc2(), i3 = Inc3();
    if (mUni <= 1)
    {
      const double end1 = mOsc1Phase + n * i1;
      AdvancePair(mOsc1Phase, mOsc2Phase, i1, i2, n);
      if (run3) AdvanceSlave(mOsc3Phase, i3, end1, i1, mSync3, n);
      return;
    }
    const double one = mOsc1Phase + n * i1;   // the single voice of osc 1
    for (int u = 0; u < mUni; ++u)
    {
      const double inc1 = i1 * mUniRatio[u], own = mPh1[u] + n * inc1;
      // a copy follows the copy of osc 1 beside it, or the single voice when osc 1 is not in unison
      const double end1 = mOsc1Uni ? own : one, incM = mOsc1Uni ? inc1 : i1;
      if (mOsc2Uni) AdvanceSlave(mPh2[u], i2 * mUniRatio[u], end1, incM, mSync, n);
      if (run3 && mOsc3Uni) AdvanceSlave(mPh3[u], i3 * mUniRatio[u], end1, incM, mSync3, n);
      mPh1[u] = Frac(own);
    }
    if (!mOsc2Uni) AdvanceSlave(mOsc2Phase, i2, one, i1, mSync, n);
    if (run3 && !mOsc3Uni) AdvanceSlave(mOsc3Phase, i3, one, i1, mSync3, n);
    if (SingleMasterRuns()) mOsc1Phase = Frac(one);
  }

  // One sample of the glide: exponential approach in the log-frequency domain.
  void StartLinearGlide(double fromLog, double ms, double sr)
  {
    if (std::fabs(mLogTgt - fromLog) < 1e-9) return;
    mLogCur = fromLog;
    mGlideStep = (mLogTgt - fromLog) / std::max(1.0, ms * 0.001 * sr);
    mGlideLin = mGliding = true;
  }
  void StepGlide()
  {
    if (mGlideLin)
    {
      // glide curve: 0 = exponential approach, 1 = constant step in pitch, in between the sum of both parts
      mLogCur += mGlideCurve >= 1.0 ? mGlideStep : (1.0 - mGlideCurve) * (mLogTgt - mLogCur) * mGlideK + mGlideCurve * mGlideStep;
      if (mGlideStep > 0.0 ? mLogCur >= mLogTgt : mLogCur <= mLogTgt) { mLogCur = mLogTgt; mGliding = false; }
      else if (mGlideCurve < 1.0 && std::fabs(mLogTgt - mLogCur) < 1e-5) { mLogCur = mLogTgt; mGliding = false; }
    }
    else
    {
      mLogCur += (mLogTgt - mLogCur) * mGlideK;
      if (std::fabs(mLogTgt - mLogCur) < 1e-5) { mLogCur = mLogTgt; mGliding = false; }
    }
    const double f = std::exp2(mLogCur);
    mOsc1Inc = std::min(0.49, f * mOsc1Ratio / mSampleRate);
    mOsc1RefInc = std::min(0.49, f * mOsc1RingRatio / mSampleRate);   // the ring follow carrier glides with octave + fine only (arch. 5.1)
    mOsc2Inc = std::min(kStep2Max, (f * mOsc2Ratio) / mSampleRate);
    mOsc3Inc = mOsc3Run ? std::min(0.49, (f * mOsc3Ratio) / mSampleRate) : 0.0;
  }

  // Moves one LFO n samples ahead while the voice is silent (same rate rule as in Render).
  void AdvanceLfo(double& phase, double& sh, bool on, double beats, double freeInc, int n)
  {
    const double bpm = mLiveBpm.load(std::memory_order_relaxed);
    const double inc = beats > 0.0 ? std::min(0.49, (bpm / 60.0) / (beats * mSampleRate)) : freeInc;
    if (!on || inc <= 0.0) return;
    const double end = phase + inc * n;
    if (end >= 1.0) sh = NextNoise();   // sample & hold: a new cycle has started
    phase = end - std::floor(end);
  }

  // The voice is silent for n samples. Nothing is rendered: the time is only counted and applied at the next note start.
  // An unfinished glide changes the pitch on the way, so it is followed sample by sample until it has arrived.
  // In mono mode the LFOs keep running through the silence (mLfoRunsIdle), so a slow sweep continues across the whole sequence.
  void RunIdle(int n)
  {
    if (!mPrimed) return;
    if (mLfoRunsIdle)   // mono: a slow sweep continues across the whole sequence
    {
      AdvanceLfo(mLfoPhase, mLfo1Sh, mLfoOn && mMod1.trig == kLfoFree, mLfo1Beats, mLfoInc, n);
      AdvanceLfo(mLfo2Phase, mLfo2Sh, mLfo2On && mMod2.trig == kLfoFree, mLfo2Beats, mLfo2Inc, n);
      AdvanceLfo(mLfo3Phase, mLfo3Sh, mLfo3On && mMod3.trig == kLfoFree, mLfo3Beats, mLfo3Inc, n);
      AdvanceLfo(mLfo4Phase, mLfo4Sh, mLfo4On && mMod4.trig == kLfoFree, mLfo4Beats, mLfo4Inc, n);
    }
    // the Moog glide stands still while nothing sounds and goes on from there with the next key; it runs on for
    // kMoogGlideTailSec after the last sample (independent of the release time)
    for (long long k = std::min<long long>(n, (long long)(kMoogGlideTailSec * mSampleRate) - (long long)mIdleSamples); k > 0 && mGliding && mGlideLin; --k) StepGlide();
    while (n > 0 && mGliding && !mGlideLin) { StepGlide(); AdvancePhases(1); --n; }
    mIdleSamples += n;
  }

  static int ClampInterval(int v) { return v < -24 ? -24 : (v > 24 ? 24 : v); }
  // Which unison copies are transposed: all but the first. Imported sounds (original filter types): every second one.
  bool Transposed(int u) const { return mUniIv != 0 && u > 0 && (!mUniAlt || (u & 1)); }
  double IntervalRatio(int u) const { return Transposed(u) ? std::exp2(mUniIv / 12.0) : 1.0; }
  // Band-limited tables for the transposed unison copies: their pitch needs its own harmonic limit.
  void BuildIntervalTables(Wave w1, Wave w2, Wave w3)
  {
    if (mUniIv == 0 || mUni <= 1) return;
    const double sr = mSampleRate, r = std::exp2(mUniIv / 12.0);
    const double h1 = HzOf(mKbd1) * mOsc1Ratio * r, h2 = HzOf(mKbd2) * mOsc2Ratio * r, h3 = HzOf(mKbd3) * mOsc3Ratio * r;
    const WavetableBank& bank = WavetableBank::Get();
    mTab1i = bank.For(w1, h1, sr); mTab2i = bank.For(w2, h2, sr); mTab3i = mOsc3Run ? bank.For(w3, h3, sr) : mTabOsc3;
    mWtLvl1i = WtBank::LevelFor(h1, sr); mWtLvl2i = WtBank::LevelFor(h2, sr); mWtLvl3i = mOsc3Run ? WtBank::LevelFor(h3, sr) : mWtLvl3;
  }
  void SwapIntervalTables()
  {
    std::swap(mTab1, mTab1i); std::swap(mTab2, mTab2i); std::swap(mTabOsc3, mTab3i);
    std::swap(mWtLvl1, mWtLvl1i); std::swap(mWtLvl2, mWtLvl2i); std::swap(mWtLvl3, mWtLvl3i);
  }

  void TakeTextures(const SynthParams& p)
  {
    mTexPar[0][0] = p.osc1TexDensity; mTexPar[0][1] = p.osc1TexRange; mTexPar[0][2] = p.osc1TexGlide; mTexPar[0][3] = p.osc1TexSpeed; mTexPar[0][4] = p.osc1TexShape; mTexPar[0][5] = p.osc1TexPulse; mTexSeed[0] = p.osc1TexSeed;
    mTexPar[1][0] = p.osc2TexDensity; mTexPar[1][1] = p.osc2TexRange; mTexPar[1][2] = p.osc2TexGlide; mTexPar[1][3] = p.osc2TexSpeed; mTexPar[1][4] = p.osc2TexShape; mTexPar[1][5] = p.osc2TexPulse; mTexSeed[1] = p.osc2TexSeed;
    mTexPar[2][0] = p.osc3TexDensity; mTexPar[2][1] = p.osc3TexRange; mTexPar[2][2] = p.osc3TexGlide; mTexPar[2][3] = p.osc3TexSpeed; mTexPar[2][4] = p.osc3TexShape; mTexPar[2][5] = p.osc3TexPulse; mTexSeed[2] = p.osc3TexSeed;
  }

  void StartTextures(int midi)
  {
    OscNoise* const osc[3] = { &mNz1, &mNz2, &mNz3 };
    for (int i = 0; i < 3; ++i)
    {
      OscTexture& c = osc[i]->cloud;
      c.par = mTexPar[i]; c.mod = &mMod[kDestTexDensity]; c.seed = &mTexSeed[i]; c.sr = mSampleRate; c.osc = static_cast<unsigned>(i);
      c.Reset(midi);
    }
  }

  // Start phases of one oscillator and its Double. Both values 0: the phases stay as they are.
  void StartAt(double osc, double dbl, double& phase, double& phaseDbl, double* copies)
  {
    if (osc <= 0.0 && dbl <= 0.0) return;
    phase = Frac(Clamp01(osc)); phaseDbl = Frac(Clamp01(dbl));
    for (int u = 0; u < kMaxUnison; ++u) copies[u] = phase;
  }

  // Start phases of a note that begins from silence. Both values 0: nothing happens, the oscillators run free.
  void RestartPhases(double osc, double uni, double sub = 1.0)
  {
    if (osc <= 0.0 && uni <= 0.0) return;
    // The original (imported sounds) does not start its two oscillators at the very beginning of their cycle. Under FM
    // this decides on which sample the modulator jumps (measured on its raw output). Its master
    // starts 2.5625 cells of its 2048-cell table into the cycle (41/32768) plus 5 units of 2^-27, the later value measured
    // on restarts of a synced follower that lie at the rounding edge.
    const double at0 = mFilterMode >= 9 ? (41.0 * 4096.0 + 5.0) / 134217728.0 : 0.0;
    mOsc1Phase = at0;
    mOsc3Phase = at0 * sub;   // its sub starts with osc 1, an octave down at half of that place
    mOsc2Phase = Frac(osc + at0);
    for (int u = 0; u < kMaxUnison; ++u)
    {
      const double at = mUni > 1 ? uni * u / mUni : 0.0;
      mPh1[u] = mPh3[u] = Frac(at);
      mPh2[u] = Frac(osc + at);
    }
    // The original's unison voices (imported sounds) start at fixed places, their own for each oscillator, scaled by
    // the unison phase (read back from its partials). Its sub an octave down starts each voice at half of that place.
    if (mFilterMode >= 9 && mUni > 1)
    {
      static constexpr double kOne[8] = { 0.0, 0.173, 0.988, 0.166, 0.875, 0.780, 0.376, 0.838 };
      static constexpr double kTwo[8] = { 0.562, 0.857, 0.445, 0.662, 0.726, 0.844, 0.092, 0.727 };
      for (int u = 0; u < kMaxUnison; ++u) { mPh1[u] = Frac(uni * kOne[u]); mPh3[u] = Frac(uni * kOne[u] * sub); mPh2[u] = Frac(uni * kTwo[u]); }
    }
  }

  // Per-note setup: unison layout, pulse/PWM, noise, glide, filter mode, key tracking, velocity.
  // keepFilter: the filters run on (see Trigger).
  void SetupP2(const SynthParams& p, int midi, double velocity01, double sr, int glideFromMidi, bool slide, bool keepFilter)
  {
    mOsc1Uni = p.osc1Uni; mOsc2Uni = p.osc2Uni; mOsc3Uni = p.osc3Uni;   // latched per note like mUni: the unison layout does not change mid-note
    mUni = p.unisonVoices < 1 ? 1 : (p.unisonVoices > kMaxUnison ? kMaxUnison : p.unisonVoices);
    mUniIv = ClampInterval(p.unisonInterval); mUniAlt = p.filterMode >= 9;
    const double det = p.unisonDetuneCents < 0.0 ? 0.0 : p.unisonDetuneCents;
    const double spread = ClampPan(p.unisonSpread);
    for (int u = 0; u < kMaxUnison; ++u) { mUniRatio[u] = 1.0; mUniGL[u] = mUniGR[u] = 1.0; }
    for (int u = 0; u < mUni && mUni > 1; ++u)
    {
      const double pos = 2.0 * u / (mUni - 1) - 1.0;                  // -1 .. +1
      mUniRatio[u] = std::pow(2.0, pos * det / 1200.0) * IntervalRatio(u);
      UniPan(pos * spread, p.filterMode >= 9, mUniGL[u], mUniGR[u]);
    }
    mUniNorm = mUni > 1 ? 1.0 / std::sqrt((double)mUni) : 1.0;
    // A unison copy starts at a random phase the first time it is used, then runs free: coherent starts add up to a click-like
    // onset peak (+6..10 dB) that then collapses within ~30 ms as the detuned voices drift apart.
    if (mUni > 1) for (; mUniSeeded < mUni; ++mUniSeeded) { mPh1[mUniSeeded] = 0.5 + 0.5 * NextNoise(); mPh2[mUniSeeded] = 0.5 + 0.5 * NextNoise(); if ((mOsc3On || UsesFm2(p)) && mOsc3Uni) mPh3[mUniSeeded] = 0.5 + 0.5 * NextNoise(); }
    mW2Saw = (p.osc2Wave == kSaw); mW1Pulse = (p.osc1Wave == kPulse); mW2Pulse = (p.osc2Wave == kPulse); mW3Pulse = (p.osc3Wave == kPulse);
    mFmWave = OriginalFmWave(p.osc2Wave, p.osc2PulseWidth); mFm2Wave = OriginalFmWave(p.osc3Wave, p.osc3PulseWidth); mFm3Wave = OriginalFmWave(p.osc1Wave, p.osc1PulseWidth);
    mFix1 = FixedPulse(p.osc1Wave); mFix2 = FixedPulse(p.osc2Wave); mFix3 = FixedPulse(p.osc3Wave);
    mW1Wt = (p.osc1Wave == kWavetable); mW2Wt = (p.osc2Wave == kWavetable); mW3Wt = (p.osc3Wave == kWavetable);
    mNz1.Set(p.osc1Wave); mNz2.Set(p.osc2Wave); mNz3.Set(p.osc3Wave);
    TakeTextures(p);
    mGateOn = p.gateOn; mGateSteps = p.GateMask(); mGateRate = p.gateRate < 0 ? 0 : (p.gateRate > 3 ? 3 : p.gateRate); mGateLen = ClampGateLen(p.gateLength);
    mWtSet1 = ClampWtSet(p.osc1WtSet); mWtSet2 = ClampWtSet(p.osc2WtSet); mWtSet3 = ClampWtSet(p.osc3WtSet);   // each oscillator reads its own table
    mWt1Pos = Clamp01(p.osc1WtPos); mWt2Pos = Clamp01(p.osc2WtPos); mWt3Pos = Clamp01(p.osc3WtPos);
    mF2Mode = (p.filter2Mode >= 1 && p.filter2Mode <= 4) ? p.filter2Mode : 0;
    mF2Parallel = p.filter2Parallel;
    mF2MorphOn = p.filter2MorphOn; mF2Morph = Clamp01(p.filter2Morph);
    mF2Hz = p.filter2Hz < 30.0 ? 30.0 : (p.filter2Hz > 20000.0 ? 20000.0 : p.filter2Hz);
    mF2Reso = Clamp01(p.filter2Reso); mF2Follow = Clamp01(p.filter2Follow);
    mSvfL.SetSampleRate(sr); mSvfR.SetSampleRate(sr); if (!keepFilter) { mSvfL.Reset(); mSvfR.Reset(); }
    mMoog12L.SetSampleRate(sr); mMoog12R.SetSampleRate(sr); if (!keepFilter) { mMoog12L.Reset(); mMoog12R.Reset(); }
    mDiodeL.SetSampleRate(sr); mDiodeR.SetSampleRate(sr); mMoog24L.SetSampleRate(sr); mMoog24R.SetSampleRate(sr); if (!keepFilter) { mMoog24L.Reset(); mMoog24R.Reset(); }
    mSvfL.Set(mF2Hz * mKeyVelMulTmp(midi, velocity01, p), mF2Reso); mSvfR.Set(mF2Hz * mKeyVelMulTmp(midi, velocity01, p), mF2Reso);
    // Width, PWM depth and rate of each oscillator (each runs on its own PWM clock).
    mPulseW1 = p.osc1PulseWidth < kMinPulseWidth ? kMinPulseWidth : (p.osc1PulseWidth > 0.995 ? 0.995 : p.osc1PulseWidth);
    mPwmDepth1 = p.osc1PwmDepth < 0.0 ? 0.0 : (p.osc1PwmDepth > 0.45 ? 0.45 : p.osc1PwmDepth);
    mPwmInc1 = std::min(0.49, std::max(0.0, p.osc1PwmRateHz) / sr);
    mPulseW2 = p.osc2PulseWidth < kMinPulseWidth ? kMinPulseWidth : (p.osc2PulseWidth > 0.995 ? 0.995 : p.osc2PulseWidth);
    mPwmDepth2 = p.osc2PwmDepth < 0.0 ? 0.0 : (p.osc2PwmDepth > 0.45 ? 0.45 : p.osc2PwmDepth);
    mPwmInc2 = std::min(0.49, std::max(0.0, p.osc2PwmRateHz) / sr);
    mPulseW3 = p.osc3PulseWidth < kMinPulseWidth ? kMinPulseWidth : (p.osc3PulseWidth > 0.995 ? 0.995 : p.osc3PulseWidth);
    mPwmDepth3 = p.osc3PwmDepth < 0.0 ? 0.0 : (p.osc3PwmDepth > 0.45 ? 0.45 : p.osc3PwmDepth);
    mPwmInc3 = std::min(0.49, std::max(0.0, p.osc3PwmRateHz) / sr);
    mNoiseLvl = Clamp01(p.noiseLevel) * 0.5;
    mNoiseType = (p.noiseType >= 0 && p.noiseType <= 3) ? p.noiseType : 0;
    // The noise sources (generator and colour filters) run on from note to note.
    if (mNoiseState == 0) mNoiseState = 0x9E3779B9u;
    mSync = p.oscSync; mSync3 = p.osc3Sync;
    { const int fm = p.filterMode < 0 ? 0 : (p.filterMode > 12 ? 12 : p.filterMode); mFilterMode = BaseType(fm); mCutLimit = MeasuredType(fm); }
    mFilter.SetWideMode(mFilterMode == 4);
    mFilterR.SetWideMode(mFilterMode == 4);
    mKeyVelMul = 1.0;
    mKeyVelMul *= KeyMul(p.keyTrack, midi, MeasuredType(p.filterMode), p.filterMode >= 9 ? 48 : 60);
    if (p.velToCutoffSemi != 0.0) mKeyVelMul *= VelMul(p.velToCutoffSemi, velocity01, Clamp01(p.velCutAnchor));
    // glide
    mGliding = false;
    mGlideLin = false;
    mLogTgt = std::log2(mFreq);
    const double glideTime = slide ? p.slideMs : p.glideMs;   // a note marked "slide" always glides, whatever the global glide is
    mGlideCurve = Clamp01(p.glideCurve);
    // imported sounds: a voice of Synth1 that has not sounded yet glides up from MIDI note 0 (measured), Auto Glide apart
    if (!mSounded && p.filterMode >= 9 && !p.glideAuto) glideFromMidi = 0;
    mSounded = true;
    if (glideTime > 0.0 && glideFromMidi >= 0 && glideFromMidi != midi)
    {
      mLogCur = std::log2(440.0 * std::pow(2.0, (glideFromMidi - 69 + p.pitchSemi) / 12.0));
      const double tau = std::max(1.0, glideTime * 0.001 * sr / 3.0);
      mGlideK = 1.0 - std::exp(-1.0 / tau);
      mGliding = true;
      if (mGlideCurve > 0.0) StartLinearGlide(mLogCur, glideTime, sr);
    }
    // --- Modulation ---
    mLfoOn = p.lfoOn;
    mLfo1Shape = p.lfo1Shape < 0 ? 0 : (p.lfo1Shape > 6 ? 6 : p.lfo1Shape);
    mLfo1Beats = LfoBeatsOf(p.lfo1SyncDiv, p.lfo1BeatsExt);   // B2: the extended division wins when it is on
    mLfo1FadeN = MsToSamples(p.lfo1FadeInMs, sr);
    mLfo1Pitch = p.lfo1PitchCents; mLfo1Amp = Clamp01(p.lfo1AmpDepth); mLfo1Pwm = p.lfo1PwmDepth;
    mLfo2On = p.lfo2On;
    mLfo2Inc = std::min(0.49, std::max(0.0, p.lfo2RateHz) / sr);
    mLfo2Shape = p.lfo2Shape < 0 ? 0 : (p.lfo2Shape > 6 ? 6 : p.lfo2Shape);
    mLfo2Beats = LfoBeatsOf(p.lfo2SyncDiv, p.lfo2BeatsExt);   // B2: the extended division wins when it is on
    mLfo2FadeN = MsToSamples(p.lfo2FadeInMs, sr);
    mLfo2Cut = p.lfo2CutoffCents; mLfo2Pitch = p.lfo2PitchCents; mLfo2Amp = Clamp01(p.lfo2AmpDepth); mLfo2Pwm = p.lfo2PwmDepth;
    mLfo3On = p.lfo3On;
    mLfo3Inc = std::min(0.49, std::max(0.0, p.lfo3RateHz) / sr);
    mLfo3Shape = p.lfo3Shape < 0 ? 0 : (p.lfo3Shape > 6 ? 6 : p.lfo3Shape);
    mLfo3Beats = LfoBeatsOf(p.lfo3SyncDiv, p.lfo3BeatsExt);   // the extended division wins when it is on
    mLfo3FadeN = MsToSamples(p.lfo3FadeInMs, sr);
    mLfo4On = p.lfo4On;
    mLfo4Inc = std::min(0.49, std::max(0.0, p.lfo4RateHz) / sr);
    mLfo4Shape = p.lfo4Shape < 0 ? 0 : (p.lfo4Shape > 6 ? 6 : p.lfo4Shape);
    mLfo4Beats = LfoBeatsOf(p.lfo4SyncDiv, p.lfo4BeatsExt);   // the extended division wins when it is on
    mLfo4FadeN = MsToSamples(p.lfo4FadeInMs, sr);
    mFRelN = p.fEnvReleaseMs > 0.0 ? MsToSamples(p.fEnvReleaseMs, sr) : 0;
    // --- Ring modulator ---
    mRingMix = Clamp01(p.ringMix);
    mRingHz = (p.ringHz < 1.0 ? 1.0 : (p.ringHz > 5000.0 ? 5000.0 : p.ringHz)) * std::exp2(p.ringFineCents / 1200.0);
    mRingFollow = p.ringFollow;
    mRingOsc = p.ringOsc;
    // Quantized S&H: the per-LFO switches and the global scale grid; the grid is anchored to this note's pitch class.
    mLfo1Quantize = p.lfo1Quantize; mLfo2Quantize = p.lfo2Quantize;
    mScaleRoot = p.scaleRoot < 0 ? 0 : (p.scaleRoot > 11 ? 11 : p.scaleRoot);
    mScaleType = p.scaleType < 0 ? 0 : (p.scaleType > 4 ? 4 : p.scaleType);
    mScaleAnchorPc = ((midi + p.pitchSemi) % 12 + 12) % 12;
    // --- LFO free targets ---
    mHasDest = false;
    SetCurves(p);
    SetControllers(p);
    SetSuper(p);
    mPitchModScale = p.pitchModRange < 0.0 ? 0.0 : (p.pitchModRange > 8.0 ? 8.0 : p.pitchModRange);   // C2: range of the pitch targets (factor 5 when the switch is on)
    SetSlot(0, p.lfo1DestA, p.lfo1AmtA); SetSlot(1, p.lfo1DestB, p.lfo1AmtB);
    SetSlot(2, p.lfo2DestA, p.lfo2AmtA); SetSlot(3, p.lfo2DestB, p.lfo2AmtB);
    SetSlot(4, p.lfo3DestA, p.lfo3AmtA); SetSlot(5, p.lfo3DestB, p.lfo3AmtB);
    SetSlot(6, p.lfo4DestA, p.lfo4AmtA); SetSlot(7, p.lfo4DestB, p.lfo4AmtB);
    SetSlot(8, p.env3DestA, p.env3AmtA); SetSlot(9, p.env3DestB, p.env3AmtB);
    for (double& m : mMod) m = 0.0;
    mPitch1Mul = mPitch2Mul = mPitch3Mul = 1.0;
    mAmpSlotMul = 1.0;
    // --- LFO editor ---
    SetupLfoMod(mMod1, p.lfo1Trig, p.lfo1DelayMs, p.lfo1Smooth, p.lfo1Phase, p.lfo1Curve, sr, keepFilter, mLfoPhase, mLfo1Sh);
    SetupLfoMod(mMod2, p.lfo2Trig, p.lfo2DelayMs, p.lfo2Smooth, p.lfo2Phase, p.lfo2Curve, sr, keepFilter, mLfo2Phase, mLfo2Sh);
    SetupLfoMod(mMod3, p.lfo3Trig, p.lfo3DelayMs, p.lfo3Smooth, p.lfo3Phase, p.lfo3Curve, sr, keepFilter, mLfo3Phase, mLfo3Sh);
    SetupLfoMod(mMod4, p.lfo4Trig, p.lfo4DelayMs, p.lfo4Smooth, p.lfo4Phase, p.lfo4Curve, sr, keepFilter, mLfo4Phase, mLfo4Sh);
    // a step of the arpeggiator in an imported sound: the key synced LFOs run on from the press of the key (as in Synth1)
    if (mKeyElapsed > 0 && p.filterMode >= 9)
    {
      AdvanceLfo(mLfoPhase, mLfo1Sh, mLfoOn && mMod1.trig == kLfoRetrig, mLfo1Beats, mLfoInc, mKeyElapsed);
      AdvanceLfo(mLfo2Phase, mLfo2Sh, mLfo2On && mMod2.trig == kLfoRetrig, mLfo2Beats, mLfo2Inc, mKeyElapsed);
    }
  }

  // The filter-2 output of one channel: the LP/HP crossfade while the morph switch is on, else the mode selected in
  // filter2Mode. Either way exactly one state step per sample - the morph never steps the filter twice.
  double F2Out(Svf& f, double x) { return mF2MorphOn ? f.ProcessMorph(x, mF2Morph) : f.Process(x, mF2Mode); }

  // LFO 1 rate under a controller: full amount = 4 octaves. Wide: the whole way of the rate knob of Synth1 (127 steps of
  // 1/12.03 octaves), ending where its knob ends - 0.083 Hz and 125 Hz, in tempo at the shortest division of 1/24 beat.
  double CtlRate(double inc)
  {
    const double sum = CtlSum(kCtlLfo1Rate);
    double v = inc * std::exp2((mCtlWideRate ? 127.0 / 12.03 : 4.0) * sum);
    if (mCtlWideRate && sum != 0.0)
    {
      const double top = mLfo1Beats > 0.0 ? mLiveBpm.load(std::memory_order_relaxed) / 60.0 * 24.0 : 125.0;
      v = std::max(std::min(inc, 0.083 / mSampleRate), std::min(v, std::max(inc, top / mSampleRate)));
    }
    return std::min(0.49, v);
  }

  void Render(double* L, double* R, int nFrames)
  {
    if (!IsActive()) { RunIdle(nFrames); return; }
    ApplyPendingRetune();   // live pitch: the audio thread applies any pending retune (no race with UI writes)
    if (mVersion.load(std::memory_order_acquire) != mSeenVersion) TakeLive();
    UpdateDecayScales();   // once per block - covers tempo changes and parameter edits of a sounding note
    // a panned oscillator makes the voice stereo, like unison does
    const bool stereo = mUni > 1 || mOscPan[0] != 0.0 || mOscPan[1] != 0.0 || mOscPan[2] != 0.0;
    while (nFrames > 0 && mSamplesSinceTrigger < mTotalSamples)
    {
      --nFrames;
      // --- LFO 1 (original LFO, cutoff drift), LFO 2, LFO 3 and LFO 4: shapes, tempo sync, fade-in, several targets ---
      const double bpmNow = mLiveBpm.load(std::memory_order_relaxed);
      double lfoVal = 0.0, l2 = 0.0, l3 = 0.0, l4 = 0.0;
      {
        double inc1 = mLfo1Beats > 0.0 ? std::min(0.49, (bpmNow / 60.0) / (mLfo1Beats * mSampleRate)) : mLfoInc;
        if (mCtlRate) inc1 = CtlRate(inc1);
        if (mLfoOn && inc1 > 0.0)
        {
          lfoVal = StepLfo(mMod1, mLfo1Shape, mLfo1FadeN, inc1, mLfoPhase, mLfo1Sh);
        }
        const double inc2 = mLfo2Beats > 0.0 ? std::min(0.49, (bpmNow / 60.0) / (mLfo2Beats * mSampleRate)) : mLfo2Inc;
        if (mLfo2On && inc2 > 0.0)
        {
          l2 = StepLfo(mMod2, mLfo2Shape, mLfo2FadeN, inc2, mLfo2Phase, mLfo2Sh);
        }
        const double inc3 = mLfo3Beats > 0.0 ? std::min(0.49, (bpmNow / 60.0) / (mLfo3Beats * mSampleRate)) : mLfo3Inc;
        if (mLfo3On && inc3 > 0.0)
        {
          l3 = StepLfo(mMod3, mLfo3Shape, mLfo3FadeN, inc3, mLfo3Phase, mLfo3Sh);
        }
        const double inc4 = mLfo4Beats > 0.0 ? std::min(0.49, (bpmNow / 60.0) / (mLfo4Beats * mSampleRate)) : mLfo4Inc;
        if (mLfo4On && inc4 > 0.0)
        {
          l4 = StepLfo(mMod4, mLfo4Shape, mLfo4FadeN, inc4, mLfo4Phase, mLfo4Sh);
        }
      }
      // pitch factor (1.0 when no pitch modulation), tremolo factor (1.0 when none). The Vibrato slot target adds raw
      // cents in the same exponent as the fixed depths - one global pitch for every oscillator, never scaled by the
      // pitch x5 switch that only scales the per-oscillator Pitch 1/2/3 targets.
      double pf = 1.0;
      if (mLfo1Pitch != 0.0 || mLfo2Pitch != 0.0 || mMod[kDestVibrato] != 0.0) pf = std::exp2((mLfo1Pitch * lfoVal + mLfo2Pitch * l2 + kSlotVibratoCents * mMod[kDestVibrato]) / 1200.0);
      if (mBend != 0.0 || mBendTarget != 0.0 || mWheel > 0.0 || mWheelTarget > 0.0) pf *= ControllerPitch();   // an assigned wheel has no built-in vibrato
      mPitchFactor = pf;
      mAmpFactor = (1.0 - mLfo1Amp * (0.5 + 0.5 * lfoVal) - mLfo2Amp * (0.5 + 0.5 * l2)) * mAmpSlotMul;

      // --- Effective cutoff: base (LIVE) * key/velocity * env boost * LFO drift. Control rate: recomputed every 8th sample
      // (5.5 kHz) — envelopes and LFOs are far slower, and the exp2 + envelope evaluation was a top cost per voice and sample. ---
      if ((mCtlTick++ & 7) == 0)
      {
        if (mRampCount > 0) Derive();
        if (mDrift > 0.0) StepDrift();
        if (mPress != mPressTarget) Approach(mPress, mPressTarget, kControlSmooth8);
        if (mHasDest)
        {
          for (double& m : mMod) m = 0.0;
          const double e3 = E3FixAt(mSamplesSinceTrigger);
          const double depthAdd = mCtlDepth ? CtlSum(kCtlLfo1Depth) : 0.0;
          for (FmMod& f : mFmMod) { f.on = false; f.lfo = f.swing = f.env = 0.0; f.envAmt[0] = f.envAmt[1] = 0.0; f.envCurve[0] = f.envCurve[1] = nullptr; }   // see FmMod
          for (int s = 0; s < 10; ++s)
          {
            const int d = mSlotDest[s];
            const double amt = s < 2 && mCtlDepth ? Clamp01(mSlotAmt[s] + depthAdd) : mSlotAmt[s];
            double v = s < 2 ? lfoVal : (s < 4 ? l2 : (s < 6 ? l3 : (s < 8 ? l4 : e3)));
            const bool curved = d > kDestOff && mModCurve[s].on;
            if (curved)
            {
              if (s >= 8) v = CurveAt(mModCurve[s], e3);
              else   // delay and fade-in scale what the curve gives
              {
                const LfoMod& m = s < 2 ? mMod1 : (s < 4 ? mMod2 : (s < 6 ? mMod3 : mMod4));
                const int riseN = s < 2 ? mLfo1FadeN : (s < 4 ? mLfo2FadeN : (s < 6 ? mLfo3FadeN : mLfo4FadeN));
                v = CurveAt(mModCurve[s], 0.5 * (m.raw + 1.0)) * LfoRise(m, riseN);
              }
            }
            if (d == kDestFm || d == kDestFm2 || d == kDestFm3)   // along the FM scale, see FmMod
            {
              FmMod& f = mFmMod[d == kDestFm ? 0 : (d == kDestFm2 ? 1 : 2)];
              f.on = true;
              if (s >= 8) { f.env += amt; f.envAmt[s - 8] = amt; f.envCurve[s - 8] = curved ? &mModCurve[s] : nullptr; }
              else
              {
                f.lfo += amt * v;
                f.swing += amt * SlotLow(s) * (s < 2 ? LfoRise(mMod1, mLfo1FadeN) : (s < 4 ? LfoRise(mMod2, mLfo2FadeN) : (s < 6 ? LfoRise(mMod3, mLfo3FadeN) : LfoRise(mMod4, mLfo4FadeN))));
              }
              continue;
            }
            // A quantized S&H slot snaps its contribution to the scale grid on the pitch targets only - every other
            // target, source and shape keeps the plain sum, so switch off is the exact former arithmetic.
            if (s < 4 && (d == kDestPitch1 || d == kDestPitch2 || d == kDestPitch3 || d == kDestVibrato)
                && (s < 2 ? mLfo1Shape : mLfo2Shape) == 4 && (s < 2 ? mLfo1Quantize : mLfo2Quantize))
              mMod[d] += SnapSlotSemi(d, amt * v);
            else
              mMod[d] += amt * v;
          }
          for (int c = 0; c < 2; ++c) if (mCtlDest[c] > kDestOff && mCtlDest[c] < kDestCount) mMod[mCtlDest[c]] += CtlValue(c);
          // LFO and Env 3 move on from where the knob and a controller have put it
          if (mFmMod[0].on) FmModStart(mFmMod[0], ClampFm(mFmAmt + mMod[kDestFm]), mFmWave, e3);
          if (mFmMod[1].on) FmModStart(mFmMod[1], Clamp01(mFm2Amt + mMod[kDestFm2]), mFm2Wave, e3);
          if (mFmMod[2].on) FmModStart(mFmMod[2], Clamp01(mFm3Amt + mMod[kDestFm3]), mFm3Wave, e3);
          // mPitchModScale = pitchModRange (5 = ±5 octaves) and 1.0 otherwise - ×1.0 is exact, so a sound without it renders
          // bit-identically.
          mPitch1Mul = mMod[kDestPitch1] != 0.0 ? std::exp2(mPitchModScale * mMod[kDestPitch1]) : 1.0;
          mPitch2Mul = mMod[kDestPitch2] != 0.0 ? std::exp2(mPitchModScale * mMod[kDestPitch2]) : 1.0;
          mPitch3Mul = mMod[kDestPitch3] != 0.0 ? std::exp2(mPitchModScale * mMod[kDestPitch3]) : 1.0;
          // the band limit of a wavetable follows the pitch modulation: a wide sweep would otherwise lose its top
          // (downwards) or fold back (upwards); 1.0 keeps the level of the note
          mWtLvl1 = WtBank::LevelFor(HzOf(mKbd1) * mOsc1Ratio * mPitch1Mul, mSampleRate);
          mWtLvl2 = WtBank::LevelFor(HzOf(mKbd2) * mOsc2Ratio * mPitch2Mul, mSampleRate);
          if (mOsc3Run) mWtLvl3 = WtBank::LevelFor(HzOf(mKbd3) * mOsc3Ratio * mPitch3Mul, mSampleRate);
          // Slot target Amp: unipolar tremolo factor like the fixed amp depth - it only ever attenuates. The slot loop
          // summed amount * lfo value into mMod[kDestAmp]; half of the summed amounts completes the law
          // 1 - d*(0.5 + 0.5*v) per slot: amount 1.0 = silence at the LFO peak, no slot on Amp = exact 1.0.
          double ampD = 0.0;
          for (int s = 0; s < 10; ++s) if (mSlotDest[s] == kDestAmp) ampD += s < 2 && mCtlDepth ? Clamp01(mSlotAmt[s] + depthAdd) : mSlotAmt[s];
          ampD += CtlSum(kDestAmp);
          mAmpSlotMul = 1.0 - 0.5 * (ampD + mMod[kDestAmp]);
        }
        double fenv = FEnvAt(mSamplesSinceTrigger);
        if (mEnvFixLeft > 0) fenv += mFEnvFix * mEnvFixLeft / mEnvFixLen;
        double baseCut = mCutNow * mKeyVelMul;
        const double envSemi = EnvSemi(baseCut) * fenv;
        double cutoff = baseCut * std::exp2(envSemi / 12.0 + (mLfoCents * lfoVal + mLfo2Cut * l2 + SlotCutoffCents(envSemi)) / 1200.0);
        if (mPress > 0.0 && mPressOct != 0.0) cutoff *= std::exp2(mPressOct * mPress);   // the depth comes from the parameter; 0 is an exact no-op
        if (cutoff < kMinCutoffHz) cutoff = kMinCutoffHz;
        const double maxCutoff = MaxCutoff();
        if (cutoff > maxCutoff) cutoff = maxCutoff;
        mCtlCutoff = cutoff;
        if (mCutLimit && mFilterMode == 1) { mMoog12L.SetDamping(Moog12Hz(cutoff), Moog12Damping(mResNow)); if (stereo) mMoog12R.SetDamping(Moog12Hz(cutoff), Moog12Damping(mResNow)); mMoog12Out = Moog12Gain(mResNow, cutoff, mMoogVol); }
        if (mCutLimit && mFilterMode == 0) { mMoog24L.Set(cutoff * kMoog24Tune, Moog24Feedback(mResNow)); if (stereo) mMoog24R.Set(cutoff * kMoog24Tune, Moog24Feedback(mResNow)); mMoog24Out = Moog24Gain(mResNow, mMoogVol); }
        if (mFilterMode == 7) { mDiodeL.Set(cutoff, mResNow); if (stereo) mDiodeR.Set(cutoff, mResNow); }
        if (mFilterMode >= 9) { mOrigL.Set(cutoff, mResNow, mSampleRate, mFilterMode); if (stereo) mOrigR.Set(cutoff, mResNow, mSampleRate, mFilterMode); }
        mFilter.SetCutoffHz(cutoff);
        if (stereo) mFilterR.SetCutoffHz(cutoff);
        if (mF2Mode != 0)
        {
          double f2 = mF2Hz * mKeyVelMul;
          if (mHasDest && mMod[kDestF2Cut] != 0.0) f2 *= std::exp2(4.0 * mMod[kDestF2Cut]);
          if (mF2Follow > 0.0 && baseCut > 0.0) f2 *= std::pow(cutoff / baseCut, mF2Follow);
          const double q2 = mHasDest ? Clamp01(mF2Reso + mMod[kDestF2Reso]) : mF2Reso;
          mSvfL.Set(f2, q2); if (stereo) mSvfR.Set(f2, q2);
        }
      }

      // Oscillators as modulation sources: the raw signal of each moves the cutoff every sample (audio rate), independent of
      // its level and of its on switch; the three deflections add up in cents. Low mode: a slow oscillator that does not
      // follow the keyboard. Otherwise tracking on (and Kbd on): a clone of the single-voice oscillator; tracking off: fixed
      // pitch.
      if (mNz1.on) mNz1.Step(Inc1());
      if (mNz2.on) { mNz2.synced = mSync; mNz2.UseRegister(mFilterMode >= 9); mNz2.Step(Inc2()); }
      if (mNz3.on) { mNz3.synced = mSync3; mNz3.Step(Inc3()); }
      const bool nzCopies2 = mUni > 1 && mNz2.Tone() && mOsc1Uni && mOsc2Uni, nzCopies3 = mUni > 1 && mNz3.Tone() && mOsc1Uni && mOsc3Uni;
      for (int u = 0; u < mUni && nzCopies2; ++u) mNzU2[u].Step();
      for (int u = 0; u < mUni && nzCopies3; ++u) mNzU3[u].Step();
      const bool mod1 = mOsc1ModCents != 0.0 || mPm1 != 0.0, mod2 = mOsc2ModCents != 0.0 || mPm2 != 0.0;
      const bool mod3 = (mOsc3ModCents != 0.0 || mPm3 != 0.0) && mTabOsc3 != nullptr;
      double m1 = 0.0, m2 = 0.0, m3 = 0.0;   // the raw modulator signals of this sample
      if (mod1 || mod2 || mod3)
      {
        double cents = 0.0;
        if (mod1)
        {
          // the modulator IS the oscillator: while that runs as one voice, its phase is used, so tone and modulation stay locked
          const bool locked = !mOsc1LowMode && (mOsc1ModTrack || !mKbd1) && !(mUni > 1 && mOsc1Uni);
          // taken in front of the rectify shaping: the wave itself with its polarity
          const double m = m1 = mSign1 * Osc1Raw(locked ? mOsc1Phase : mModPhase1, mPwCur1);
          const double inc = mOsc1LowMode ? mOsc1Ratio * kOsc3LowHz / mSampleRate
                           : !mKbd1 ? mFixedInc1 * mDriftMul1 * mPitch1Mul * mFm1
                           : mOsc1ModTrack ? mOsc1Inc * mPitchFactor * mDriftMul1 * mPitch1Mul * mFm1 : mFixedInc1;
          mModPhase1 = Frac(mModPhase1 + inc);
          cents += m * mOsc1ModCents;
        }
        if (mod2)
        {
          // the modulator IS the oscillator: while that runs as one voice, its phase is used, so tone and modulation stay locked
          const bool locked = !mOsc2LowMode && (mOsc2ModTrack || !mKbd2) && !(mUni > 1 && mOsc2Uni);
          // taken in front of the rectify shaping: the wave itself with its polarity
          const double m = m2 = mSign2 * Osc2Raw(locked ? mOsc2Phase : mModPhase2, mPwCur2);
          const double inc = mOsc2LowMode ? mOsc2Ratio * kOsc3LowHz / mSampleRate
                           : !mKbd2 ? mFixedInc2 * mDriftMul2 * mPitch2Mul * mFm2
                           : mOsc2ModTrack ? mOsc2Inc * mPitchFactor * mDriftMul2 * mPitch2Mul * mFm2 : mFixedInc2;
          mModPhase2 = Frac(mModPhase2 + inc);
          cents += m * mOsc2ModCents;
        }
        if (mod3)
        {
          // the modulator IS the oscillator: while that runs as one voice, its phase is used, so tone and modulation stay locked
          const bool locked = (mOsc3On || mSync3 || mFm2Src) && !mOsc3LowMode && (mOsc3ModTrack || !mKbd3) && !(mUni > 1 && mOsc3Uni);
          // taken in front of the rectify shaping: the wave itself with its polarity
          const double m = m3 = mSign3 * Osc3Raw(locked ? mOsc3Phase : mModPhase, mPwCur);
          const double inc = mOsc3LowMode ? mOsc3Ratio * kOsc3LowHz / mSampleRate
                           : !mKbd3 ? mFixedInc3 * mDriftMul3 * mPitch3Mul * mFm3
                           : mOsc3ModTrack ? mOsc3Inc * mPitchFactor * mDriftMul3 * mPitch3Mul * mFm3 : mFixedInc3;
          mModPhase = Frac(mModPhase + inc);
          cents += m * mOsc3ModCents;
        }
        if (mOsc1ModCents != 0.0 || mOsc2ModCents != 0.0 || mOsc3ModCents != 0.0)
        {
        double c = mCtlCutoff * std::exp2(cents / 1200.0);
        const double maxC = MaxCutoff();
        c = c < kMinCutoffHz ? kMinCutoffHz : (c > maxC ? maxC : c);
        if (mFilterMode == 7) { mDiodeL.Set(c, mResNow); if (stereo) mDiodeR.Set(c, mResNow); }
        if (mFilterMode >= 9) { mOrigL.Set(c, mResNow, mSampleRate, mFilterMode); if (stereo) mOrigR.Set(c, mResNow, mSampleRate, mFilterMode); }
        mFilter.SetCutoffHz(c);
        if (stereo) mFilterR.SetCutoffHz(c);
        if (mCutLimit && mFilterMode == 1) { mMoog12L.SetDamping(Moog12Hz(c), Moog12Damping(mResNow)); if (stereo) mMoog12R.SetDamping(Moog12Hz(c), Moog12Damping(mResNow)); mMoog12Out = Moog12Gain(mResNow, c, mMoogVol); }
        if (mCutLimit && mFilterMode == 0) { mMoog24L.Set(c * kMoog24Tune, Moog24Feedback(mResNow)); if (stereo) mMoog24R.Set(c * kMoog24Tune, Moog24Feedback(mResNow)); mMoog24Out = Moog24Gain(mResNow, mMoogVol); }
        }
      }

      // Pitch modulation: each oscillator's signal bends the OTHER two, never itself; level and On of the source do not
      // matter. With "via wheel" the depth follows the mod wheel by the same curve.
      if (mPm1 != 0.0 || mPm2 != 0.0 || mPm3 != 0.0)
      {
        const double w = mWheelDepth > 0.0 ? (1.0 - mWheelDepth) + mWheelDepth * PitchModCurve(mWheel) : 1.0;
        double d1 = mPm1, d2 = mPm2, d3 = mPm3;
        if (mHasDest && mMod[kDestPitchMod] != 0.0) { const double m = mMod[kDestPitchMod]; d1 = ShiftPitchMod(d1, m); d2 = ShiftPitchMod(d2, m); d3 = ShiftPitchMod(d3, m); }
        const double c1 = m1 * d1 * w, c2 = m2 * d2 * w, c3 = m3 * d3 * w;
        mFm1 = FmFactor(c2 + c3, Inc1()); mFm2 = FmFactor(c1 + c3, Inc2()); mFm3 = FmFactor(c1 + c2, Inc3());
      }
      else mFm1 = mFm2 = mFm3 = 1.0;

      if (mGliding) StepGlide();
      if (mRampCount > 0) StepRamps();

      // --- PWM --- Width of each oscillator = its centre width + its own PWM sine + the fixed LFO PWM depths + the PW slot
      // target, clamped to 0.05..0.95; each oscillator runs on its own PWM clock, and a PWM clock only runs while its
      // oscillator reads a pulse or wavetable wave and something modulates the width.
      double pw1 = mPulseW1, pw2 = mPulseW2, pw3 = mPulseW3;
      if ((mW1Pulse || mW1Wt) && (mPwmDepth1 > 0.0 || mLfo1Pwm != 0.0 || mLfo2Pwm != 0.0 || mMod[kDestPw] != 0.0))
      {
        mPwmPhase1 += mPwmInc1; if (mPwmPhase1 >= 1.0) mPwmPhase1 -= 1.0;
        pw1 = mPulseW1 + mPwmDepth1 * std::sin(2.0 * kPi * mPwmPhase1) + mLfo1Pwm * lfoVal + mLfo2Pwm * l2 + kSlotPwWidth * mMod[kDestPw];
        pw1 = WidthOf(pw1, mPulseW1);
      }
      if ((mW2Pulse || mW2Wt) && (mPwmDepth2 > 0.0 || mLfo1Pwm != 0.0 || mLfo2Pwm != 0.0 || mMod[kDestPw] != 0.0))
      {
        mPwmPhase2 += mPwmInc2; if (mPwmPhase2 >= 1.0) mPwmPhase2 -= 1.0;
        pw2 = mPulseW2 + mPwmDepth2 * std::sin(2.0 * kPi * mPwmPhase2) + mLfo1Pwm * lfoVal + mLfo2Pwm * l2 + kSlotPwWidth * mMod[kDestPw];
        pw2 = WidthOf(pw2, mPulseW2);
      }
      if ((mW3Pulse || mW3Wt) && (mPwmDepth3 > 0.0 || mLfo1Pwm != 0.0 || mLfo2Pwm != 0.0 || mMod[kDestPw] != 0.0))
      {
        mPwmPhase3 += mPwmInc3; if (mPwmPhase3 >= 1.0) mPwmPhase3 -= 1.0;
        pw3 = mPulseW3 + mPwmDepth3 * std::sin(2.0 * kPi * mPwmPhase3) + mLfo1Pwm * lfoVal + mLfo2Pwm * l2 + kSlotPwWidth * mMod[kDestPw];
        pw3 = WidthOf(pw3, mPulseW3);
      }
      mPwCur = pw3; mPwCur1 = pw1; mPwCur2 = pw2;   // for the modulator reads

      // Levels with the free LFO targets added (unchanged values while no slot is in use). Each source is
      // saturated after its level multiplication; SatShape passes through at an amount of 0.
      double lv1 = mOsc1Lvl, lv2 = mOsc2Lvl, lvOsc3 = mOsc3Lvl, lvNoise = mNoiseLvl;
      // The original's pulse stays as loud while its width moves; ours grows with 1 - width (the narrow side). Imported
      // sounds set their level for the set width, so only the movement away from it is taken out.
      if (mFilterMode >= 9)
      {
        const auto loud = [](double w) { return 1.0 - (w < 0.5 ? w : 1.0 - w); };
        if (mW1Pulse && pw1 != mPulseW1) lv1 *= loud(pw1) / loud(mPulseW1);
        if (mW2Pulse && pw2 != mPulseW2) lv2 *= loud(pw2) / loud(mPulseW2);
      }
      if (mHasDest)
      {
        lv1 = Clamp01(lv1 + mMod[kDestOsc1]); lv2 = Clamp01(lv2 + mMod[kDestOsc2]); lvOsc3 = Clamp01(lvOsc3 + mMod[kDestOsc3]);
        lvNoise = 0.5 * Clamp01(2.0 * lvNoise + mMod[kDestNoise]);
      }
      if (mOscEnvAny)
      {
        lv1 *= OscEnvAt(0, mSamplesSinceTrigger); lv2 *= OscEnvAt(1, mSamplesSinceTrigger); lvOsc3 *= OscEnvAt(2, mSamplesSinceTrigger);
      }
      double xL, xR;
      const double i1 = Inc1(), i2 = Inc2(), i3 = Inc3();
      const double f1 = (mKbd1 ? pf : 1.0) * mFm1, f2 = (mKbd2 ? pf : 1.0) * mFm2, f3 = (mKbd3 ? pf : 1.0) * mFm3;   // Kbd off: no bend, no vibrato
      // Linear FM (osc 2 -> osc 1) and the oscillator ring modulation: amounts for this sample.
      double fmI = mFmAmt, oscRing = mRingOsc ? mRingMix : 0.0;
      if (mHasDest)
      {
        if (mMod[kDestFm] != 0.0) fmI = ClampFm(fmI + mMod[kDestFm]);
        if (mRingOsc) oscRing = Clamp01(oscRing + mMod[kDestRingMix]);
      }
      if (fmI > 0.0) fmI = FmIndex(fmI);
      if (mHasDest && (mFmMod[0].env != 0.0 || mFmMod[1].env != 0.0 || mFmMod[2].env != 0.0))
      {
        const double e3 = E3FixAt(mSamplesSinceTrigger);
        for (FmMod& f : mFmMod) if (f.env != 0.0) FmModIndex(f, e3);
      }
      if (mHasDest && mFmMod[0].on) fmI = mFmMod[0].index;
      // the ring of linear FM: osc 3 -> osc 2 -> osc 1 -> osc 3
      double fm2 = mFm2Amt, fm3 = mFm3Amt;
      if (mHasDest)
      {
        if (mMod[kDestFm2] != 0.0) fm2 = Clamp01(fm2 + mMod[kDestFm2]);
        if (mMod[kDestFm3] != 0.0) fm3 = Clamp01(fm3 + mMod[kDestFm3]);
      }
      fm2 = fm2 > 0.0 ? FmIndex(fm2) : 0.0; fm3 = fm3 > 0.0 ? FmIndex(fm3) : 0.0;
      if (mHasDest && mFmMod[1].on) fm2 = mFmMod[1].index;
      if (mHasDest && mFmMod[2].on) fm3 = mFmMod[2].index;
      if (mTabOsc3 == nullptr) fm2 = 0.0;
      AdvanceStack(0, mOsc1Inc * mPitch1Mul);
      AdvanceStack(1, mOsc2Inc * mPitch2Mul);
      AdvanceStack(2, mOsc3Inc * mPitch3Mul);
      UpdateOscLp();
      // steps of the three oscillators before linear FM, for hard sync
      const double d1 = i1 * f1 * mPitch1Mul * mDriftMul1, d2 = i2 * f2 * mPitch2Mul * mDriftMul2, d3 = i3 * f3 * mPitch3Mul * mDriftMul3;
      if (mFilterMode >= 9) FollowPitchTables(d1, d2, d3);
      if (mFmTrack < 1.0) { fmI *= FmKeyMul(d1); fm2 *= FmKeyMul(d2); fm3 *= FmKeyMul(d3); }   // by the pitch of the carrier
      // a unison copy transposed by the interval is a carrier of its own pitch: FM Track applies to it the same way
      const double fmIv = mFmTrack < 1.0 && mUniIv != 0 ? std::exp2(-mUniIv / 12.0 * (1.0 - mFmTrack)) : 1.0;
      double panL[3], panR[3];
      for (int k = 0; k < 3; ++k) { const double p = mOscPan[k]; panL[k] = p > 0.0 ? 1.0 - p : 1.0; panR[k] = p < 0.0 ? 1.0 + p : 1.0; }
      if (mUni <= 1)
      {
        // --- Oscillators (without unison) ---
        // An oscillator that is switched off leaves the mix; its phase keeps running so that osc sync still
        // restarts osc 2 at every wrap of osc 1.
        const double v1 = mOsc1On && !mOsc1LowMode ? OscLp(0, 0, SatShape(Osc1Stack(mOsc1Phase, pw1) * lv1, mSat1)) : 0.0;
        const double v2 = mOsc2On && !mOsc2LowMode ? OscLp(1, 0, SatShape(Synced2(mOsc2Phase, pw2, mOsc1Phase, d1, d2) * lv2, mSat2)) : 0.0;
        const double prod = oscRing > 0.0 ? oscRing * Osc1(mOsc1Phase, pw1) * Osc2(mOsc2Phase, pw2) * lv1 : 0.0;
        double x = v1 + v2;
        if (oscRing > 0.0) x = (1.0 - oscRing) * x + prod;
        double v3 = 0.0;
        if (mOsc3On && mTabOsc3 != nullptr && !mOsc3LowMode)   // low mode: osc 3 leaves the audio path, it keeps running as modulation source
        {
          v3 = OscLp(2, 0, SatShape(Synced3(mOsc3Phase, pw3, mOsc1Phase, d1, d3) * lvOsc3, mSat3));
          x += v3;
        }
        if (lvNoise > 0.0) x += NoiseSample(0) * lvNoise;

        const double src1 = fm3 > 0.0 ? Osc1(mOsc1Phase, pw1) : 0.0;   // read before osc 1 moves on
        const double step1 = fmI > 0.0 ? FmStep(d1, fmI * FmSource(fm2 > 0.0, 0, kMaxUnison, FmWave2(mOsc2Phase, pw2))) : d1;
        mOsc1Phase += step1;
        bool restart = false;
        if (mOsc1Phase >= 1.0) { mOsc1Phase = Frac(mOsc1Phase); restart = true; }
        else if (mOsc1Phase < 0.0) mOsc1Phase = Frac(mOsc1Phase);   // FM through zero runs backwards
        mOsc2Phase += i2 * f2 * mPitch2Mul * mDriftMul2 * (fm2 > 0.0 ? 1.0 + fm2 * FmSource(fm3 > 0.0, 1, kMaxUnison, Osc3(mOsc3Phase, pw3)) : 1.0); mOsc2Phase = Wrap(mOsc2Phase);
        if (fm2 > 0.0) mOsc2Phase = Wrap(mOsc2Phase);
        // osc 2 restarts with every new cycle of osc 1, and also while FM runs osc 1 backwards (our own types then at phase 0)
        if ((restart || SyncBack(mOsc1Phase, step1)) && mSync) { mOsc2Phase = SyncPhase(mOsc1Phase, step1, d2, d1); mNz2.Restart(); }
        if (restart && mSync3) { mOsc3Phase = SyncPhase(mOsc1Phase, step1, d3, d1); mNz3.Restart(); }
        if ((mOsc3On || mSync3 || mFm2Src) && mTabOsc3 != nullptr && !(restart && mSync3))
        {
          mOsc3Phase += i3 * f3 * mPitch3Mul * mDriftMul3 * SubFm(step1, d1) * (fm3 > 0.0 ? 1.0 + fm3 * FmSource(fmI > 0.0, 2, kMaxUnison, src1) : 1.0); mOsc3Phase = Wrap(mOsc3Phase);
          if (fm3 > 0.0) mOsc3Phase = Wrap(mOsc3Phase);
        }
        xL = xR = x;
        if (stereo)   // panned oscillators: take the far side down (the noise stays in the middle)
        {
          const double w1 = (1.0 - oscRing) * v1 + prod, w2 = (1.0 - oscRing) * v2;
          xL += (panL[0] - 1.0) * w1 + (panL[1] - 1.0) * w2 + (panL[2] - 1.0) * v3;
          xR += (panR[0] - 1.0) * w1 + (panR[1] - 1.0) * w2 + (panR[2] - 1.0) * v3;
        }
      }
      else
      {
        double sumL = 0.0, sumR = 0.0;
        // Each oscillator is either in unison (detuned copies inside the loop) or one single voice outside it (no detune,
        // no pan, no mUniNorm). Sync runs copy by copy when osc 1 and the follower are both in unison, else from the
        // single phase of osc 1.
        const bool o3loop = (mOsc3On || mFm2Src) && mTabOsc3 != nullptr && mOsc3Uni;
        const bool o3one = mTabOsc3 != nullptr && !mOsc3Uni && (mOsc3On || mSync3 || mFm2Src);
        const double single1 = fm3 > 0.0 && !mOsc3Uni ? Osc1(mOsc1Uni ? mPh1[mUni / 2] : mOsc1Phase, pw1) : 0.0;   // source of a single osc 3
        const double s1 = (mOsc1On && !mOsc1Uni && !mOsc1LowMode) ? OscLp(0, 0, SatShape(Osc1Stack(mOsc1Phase, pw1) * lv1, mSat1)) : 0.0;
        const double s2 = (mOsc2On && !mOsc2Uni && !mOsc2LowMode) ? OscLp(1, 0, SatShape(Synced2(mOsc2Phase, pw2, mOsc1Phase, d1, d2) * lv2, mSat2)) : 0.0;
        const double s3 = (o3one && mOsc3On && !mOsc3LowMode) ? OscLp(2, 0, SatShape(Synced3(mOsc3Phase, pw3, mOsc1Phase, d1, d3) * lvOsc3, mSat3)) : 0.0;
        // unison copies of a filtered oscillator are summed per oscillator and filtered once per side (not with ring)
        const bool panned = mOscPan[0] != 0.0 || mOscPan[1] != 0.0 || mOscPan[2] != 0.0;
        const bool lpCopies = (mLpAny || panned) && !(oscRing > 0.0);   // panned copies need the sum per oscillator too
        double bL[3] = {}, bR[3] = {};
        bool wrap = false;   // the single voice of osc 1 has just started a new cycle
        const double m0 = mOsc1Phase;   // the single voice of osc 1 at this sample
        double step1 = d1;
        if (SingleMasterRuns())
        {
          step1 = fmI > 0.0 ? FmStep(d1, fmI * FmSource(fm2 > 0.0, 0, kMaxUnison, FmWave2(mOsc2Uni ? mPh2[mUni / 2] : mOsc2Phase, pw2))) : d1;
          mOsc1Phase += step1;
          if (mOsc1Phase >= 1.0) { mOsc1Phase = Frac(mOsc1Phase); wrap = true; }
          else if (mOsc1Phase < 0.0) mOsc1Phase = Frac(mOsc1Phase);
        }
        const bool one2 = (wrap || SyncBack(mOsc1Phase, step1)) && mSync && !(mOsc1Uni && mOsc2Uni);   // backwards counts for osc 2
        const bool one3 = wrap && mSync3 && !(mOsc1Uni && mOsc3Uni);
        for (int u = 0; u < mUni; ++u)
        {
          const bool transposed = Transposed(u);
          if (transposed) SwapIntervalTables();
          const double kU = u > 0 ? fmIv : 1.0, fmIU = fmI * kU, fm2U = fm2 * kU, fm3U = fm3 * kU;
          if (nzCopies2) mNz2.now = mNzU2[u].now;   // this copy's own noise tone, for the audio path, ring and FM
          if (nzCopies3) mNz3.now = mNzU3[u].now;
          const double t1 = mOsc1On && mOsc1Uni && !mOsc1LowMode ? SatShape(Osc1Stack(mPh1[u], pw1) * lv1, mSat1) : 0.0;   // off leaves the mix
          const double t2 = mOsc2On && mOsc2Uni && !mOsc2LowMode ? SatShape(Synced2(mPh2[u], pw2, mOsc1Uni ? mPh1[u] : m0, mOsc1Uni ? d1 * mUniRatio[u] : d1, d2 * mUniRatio[u]) * lv2, mSat2) : 0.0;
          const double t3 = o3loop && mOsc3On && !mOsc3LowMode ? SatShape(Synced3(mPh3[u], pw3, mOsc1Uni ? mPh1[u] : m0, mOsc1Uni ? d1 * mUniRatio[u] : d1, d3 * mUniRatio[u]) * lvOsc3, mSat3) : 0.0;
          double o = t1 + t2;
          if (oscRing > 0.0)
          {
            // the product belongs to the unison copies as soon as one of the two oscillators has copies
            if (mOsc1Uni || mOsc2Uni) o = (1.0 - oscRing) * o + oscRing * Osc1(mOsc1Uni ? mPh1[u] : mOsc1Phase, pw1) * Osc2(mOsc2Uni ? mPh2[u] : mOsc2Phase, pw2) * lv1;
          }
          if (o3loop && mOsc3On && !mOsc3LowMode) o += t3;
          if (SatPerCopy()) o *= (1.0 + mSatK) / (1.0 + mSatK * std::fabs(o / kOrigSatRef));
          if (lpCopies) { bL[0] += t1 * mUniGL[u]; bR[0] += t1 * mUniGR[u]; bL[1] += t2 * mUniGL[u]; bR[1] += t2 * mUniGR[u]; bL[2] += t3 * mUniGL[u]; bR[2] += t3 * mUniGR[u]; }
          else { sumL += o * mUniGL[u]; sumR += o * mUniGR[u]; }
          const double src1 = fm3 > 0.0 && mOsc3Uni ? Osc1(mOsc1Uni ? mPh1[u] : mOsc1Phase, pw1) : 0.0;   // read before the copy of osc 1 moves on
          const double stepU = fmI > 0.0 ? FmStep(d1 * mUniRatio[u], fmIU * FmSource(fm2 > 0.0, 0, u, FmWave2(mOsc2Uni ? mPh2[u] : mOsc2Phase, pw2))) : d1 * mUniRatio[u];
          mPh1[u] += stepU;
          bool restartU = false;
          if (mPh1[u] < 0.0) mPh1[u] = Frac(mPh1[u]);
          else if (mPh1[u] >= 1.0)
          {
            mPh1[u] = Frac(mPh1[u]);
            restartU = true;
          }
          mPh2[u] += i2 * mUniRatio[u] * f2 * mPitch2Mul * mDriftMul2 * (fm2 > 0.0 ? 1.0 + fm2U * FmSource(fm3 > 0.0, 1, u, Osc3(mOsc3Uni ? mPh3[u] : mOsc3Phase, pw3)) : 1.0); mPh2[u] = Wrap(mPh2[u]);
          if (fm2 > 0.0) mPh2[u] = Wrap(mPh2[u]);
          // a copy restarts with the copy of osc 1 beside it, or with the single voice when osc 1 is not in unison
          if (mOsc2Uni && mSync && mOsc1Uni && (restartU || SyncBack(mPh1[u], stepU))) mPh2[u] = SyncPhase(mPh1[u], stepU, d2 * mUniRatio[u], d1 * mUniRatio[u]);
          if (mOsc2Uni && one2 && !mOsc1Uni) mPh2[u] = SyncPhase(mOsc1Phase, step1, d2 * mUniRatio[u], d1);
          // the shared noise restarts with the single osc 1 or with the middle copy; a synced noise tone has one per copy
          if (nzCopies2 && mSync && (restartU || SyncBack(mPh1[u], stepU))) mNzU2[u].Restart();
          if (mOsc2Uni && u == mUni / 2 && ((one2 && !mOsc1Uni) || (mSync && mOsc1Uni && (restartU || SyncBack(mPh1[u], stepU))))) mNz2.Restart();
          if (o3loop)
          {
            mPh3[u] += i3 * mUniRatio[u] * f3 * mPitch3Mul * mDriftMul3 * SubFm(stepU, d1 * mUniRatio[u]) * (fm3 > 0.0 ? 1.0 + fm3U * FmSource(fmI > 0.0, 2, u, src1) : 1.0); mPh3[u] = Wrap(mPh3[u]);
            if (fm3 > 0.0) mPh3[u] = Wrap(mPh3[u]);
          }
          if (mOsc3Uni && mSync3 && mOsc1Uni && restartU) mPh3[u] = SyncPhase(mPh1[u], stepU, d3 * mUniRatio[u], d1 * mUniRatio[u]);
          if (mOsc3Uni && one3 && !mOsc1Uni) mPh3[u] = SyncPhase(mOsc1Phase, step1, d3 * mUniRatio[u], d1);
          if (nzCopies3 && restartU) mNzU3[u].Restart();
          if (mOsc3Uni && u == mUni / 2 && ((one3 && !mOsc1Uni) || (mSync3 && mOsc1Uni && restartU))) mNz3.Restart();
          if (transposed) SwapIntervalTables();
        }
        if (lpCopies)
        {
          if (mOsc1Uni) { sumL += OscLp(0, 0, bL[0]) * panL[0]; sumR += OscLp(0, 1, bR[0]) * panR[0]; }
          if (mOsc2Uni) { sumL += OscLp(1, 0, bL[1]) * panL[1]; sumR += OscLp(1, 1, bR[1]) * panR[1]; }
          if (mOsc3Uni) { sumL += OscLp(2, 0, bL[2]) * panL[2]; sumR += OscLp(2, 1, bR[2]) * panR[2]; }
        }
        const double norm = mFilterMode >= 9 ? 1.0 : mUniNorm;   // the original adds its copies up without normalising
        xL = sumL * norm; xR = sumR * norm;
        double ringS1 = s1, ringS2 = s2;
        if (oscRing > 0.0)
        {
          // the single voices leave the dry mix by the same share; without any copies the product is formed here
          ringS1 *= 1.0 - oscRing; ringS2 *= 1.0 - oscRing;
          if (!mOsc1Uni && !mOsc2Uni) { const double prod = oscRing * Osc1(mOsc1Phase, pw1) * Osc2(mOsc2Phase, pw2) * lv1; xL += prod * panL[0]; xR += prod * panR[0]; }
        }
        if (!mOsc1Uni) { xL += ringS1 * panL[0]; xR += ringS1 * panR[0]; }
        if (!mOsc2Uni)
        {
          xL += ringS2 * panL[1]; xR += ringS2 * panR[1];
          mOsc2Phase += i2 * f2 * mPitch2Mul * mDriftMul2 * (fm2 > 0.0 ? 1.0 + fm2 * FmSource(fm3 > 0.0, 1, kMaxUnison, Osc3(mOsc3Uni ? mPh3[mUni / 2] : mOsc3Phase, pw3)) : 1.0); mOsc2Phase = Wrap(mOsc2Phase);
          if (fm2 > 0.0) mOsc2Phase = Wrap(mOsc2Phase);
          if (one2) { mOsc2Phase = SyncPhase(mOsc1Phase, step1, d2, d1); mNz2.Restart(); }
        }
        if (o3one)
        {
          xL += s3 * panL[2]; xR += s3 * panR[2];
          mOsc3Phase += i3 * f3 * mPitch3Mul * mDriftMul3 * SubFm(step1, d1) * (fm3 > 0.0 ? 1.0 + fm3 * FmSource(fmI > 0.0, 2, kMaxUnison, single1) : 1.0); mOsc3Phase = Wrap(mOsc3Phase);
          if (fm3 > 0.0) mOsc3Phase = Wrap(mOsc3Phase);
          if (one3) { mOsc3Phase = SyncPhase(mOsc1Phase, step1, d3, d1); mNz3.Restart(); }
        }
        // the modulator clone of a unison note restarts with the single voice of osc 1 as well
        if (wrap && Osc3CloneSynced()) mModPhase = Frac(i3 * f3 * mPitch3Mul * mDriftMul3);
        if (lvNoise > 0.0) { xL += NoiseSample(0) * lvNoise; xR += NoiseSample(1) * lvNoise; }
      }

      // --- Double: the second wave of an oscillator, at its own pitch, with the level and pitch modulation of that oscillator ---
      if (mDbl[0] > 0.0 && mOsc1On && mW1Wt) AddDouble(0, mWtSet1, i1 * mPitch1Mul, i1 * f1 * mPitch1Mul * mDriftMul1, lv1, panL[0], panR[0], xL, xR);
      if (mDbl[1] > 0.0 && mOsc2On && mW2Wt) AddDouble(1, mWtSet2, i2 * mPitch2Mul, i2 * f2 * mPitch2Mul * mDriftMul2, lv2, panL[1], panR[1], xL, xR);
      if (mDbl[2] > 0.0 && mOsc3On && mW3Wt && mTabOsc3 != nullptr) AddDouble(2, mWtSet3, i3 * mPitch3Mul, i3 * f3 * mPitch3Mul * mDriftMul3, lvOsc3, panL[2], panR[2], xL, xR);

      // --- Ring modulator (before the filters). Follow: mRingHz is the carrier at middle C and tracks the note, glide included -
      // and octave + fine of osc 1 only: its pitch and detune do not move the carrier (arch. 5.1). ---
      double ringMix = mRingMix;
      if (mHasDest) ringMix = Clamp01(ringMix + mMod[kDestRingMix]);
      if (ringMix > 0.0 && !mRingOsc)
      {
        double inc = mRingFollow ? mOsc1RefInc * (mRingHz / 261.6255653) : mRingHz / mSampleRate;
        if (mHasDest && mMod[kDestRingHz] != 0.0) inc *= std::exp2(4.0 * mMod[kDestRingHz]);
        mRingPhase += std::min(0.49, inc * pf);
        if (mRingPhase >= 1.0) mRingPhase -= 1.0;
        const double g = 1.0 - ringMix + ringMix * std::sin(2.0 * kPi * mRingPhase);
        xL *= g; xR *= g;
      }

      // --- Shaper (see SynthParams::shape): sine or own curve, on the oscillator mix of this voice ---
      {
        double amt = mSine, ph = mSinePhase;
        if (mHasDest) { if (mMod[kDestShape] != 0.0) amt = Clamp01(amt + mMod[kDestShape]); ph += mMod[kDestShapePhase]; }
        if (amt > 0.0)
        {
          const double a = 25.0 * amt * amt, phi = 2.0 * kPi * ph, off = std::sin(phi), off0 = off;
          // fixed level from a = 1 on; below it blends to unity gain for small signals, so that a low amount stays audible
          const double g = a < 1.0 ? (1.0 - a) / a + 0.5138 * a : 0.5138;
          // the two signals the curve bends: left and right, or mid and side of a stereo signal
          const bool ms = stereo && mShapeMs;
          const double mid = ms ? 0.5 * (xL + xR) : xL, side = ms ? 0.5 * (xR - xL) : xR;
          double yM = 0.0, yS = 0.0;
          if (mShapeCurve == 1)
          {
            // Own curve: the amount is the input gain (1/8 .. 8, unity at 50 %), the phase moves the working point. The whole
            // curve is half of full scale (one oscillator), as loud as the sine shaper at most. Below unity the output is
            // scaled back up, so a straight line is neutral there.
            const double d = std::exp2(6.0 * amt - 3.0), o = 0.5 * off0, back = 0.5 / std::min(d, 1.0), rest = OwnShape(o), in = 2.0 * d;
            yM = back * (mOwnOsL.Process(mid, [&](double v) { return ShapeOwn(v * in + o, mSineLastL); }) - rest);
            if (stereo) yS = back * (mOwnOsR.Process(side, [&](double v) { return ShapeOwn(v * in + o, mSineLastR); }) - rest);
          }
          else
          {
            yM = g * (mSineOsL.Process(mid, a, phi) - off);
            if (stereo) yS = g * (mSineOsR.Process(side, a, phi) - off);
          }
          if (ms) { xL = yM - yS; xR = yM + yS; }
          else { xL = yM; xR = stereo ? yS : yM; }
          // the even harmonics come with an offset that follows the level: take it out before drive and filter
          const double k = 2.0 * kPi * (mShapeCurve == 1 ? 8.0 : 4.4) / mSampleRate;
          mSineDcL += k * (xL - mSineDcL); xL -= mSineDcL;
          mSineDcR += k * (xR - mSineDcR); xR -= mSineDcR;
        }
      }

      // --- Allpass with feedback (see SynthParams::apMix). Off = untouched, the state is cleared for the next start. ---
      if (mApMix > 0.0)
      {
        double oct = mApTrack > 0.0 ? mApTrack * std::log2(mFreq / 261.6255653) : 0.0;
        if (mHasDest) oct += 4.0 * (mMod[kDestApFreq] + mMod[kDestFilters]);
        const double hz = oct != 0.0 ? mApHz * std::exp2(oct) : mApHz;
        if (hz != mApCoefHz)
        {
          mApCoefHz = hz;
          const double t = std::tan(kPi * std::min(0.45 * mSampleRate, std::max(2.0, hz)) / mSampleRate);
          mApCoef = (t - 1.0) / (t + 1.0);
        }
        xL = Allpass(xL, mApL, mApCoef, mApFb, mApMix);
        xR = stereo ? Allpass(xR, mApR, mApCoef, mApFb, mApMix) : xL;
      }

      // --- Drive + ladder filter (mode taps for LP12 / BP / HP; wide mode reads the normal output like LP24) ---
      const double cutTarget = mLiveCutoff.load(std::memory_order_relaxed);
      if (mCutNow != cutTarget) { mCutNow += (cutTarget - mCutNow) * kCutK; if (std::fabs(cutTarget - mCutNow) < 0.5) mCutNow = cutTarget; }
      const double resTarget = mLiveResonance.load(std::memory_order_relaxed);
      if (mResNow != resTarget) Approach(mResNow, resTarget, kRampK);
      const double driveTarget = mLiveDrive.load(std::memory_order_relaxed);
      if (mDriveNow != driveTarget) Approach(mDriveNow, driveTarget, kRampK);
      double resLive = mResNow;
      if (mHasDest && mMod[kDestReso] != 0.0) { resLive += 0.8 * mMod[kDestReso]; resLive = resLive < 0.0 ? 0.0 : (resLive > 1.2 ? 1.2 : resLive); }
      mFilter.SetResonance(resLive);
      double drive = mDriveNow;
      if (mHasDest && mMod[kDestDrive] != 0.0) drive = std::max(0.5, drive * std::exp2(2.0 * mMod[kDestDrive]));
      // The ladder's tanh stages flatten the resonance peak when the input is hot. So the input is trimmed with rising
      // resonance and the output restored by the inverse. Curve: trim = 1 - amt * 0.85 * res^0.6 (res clamped to 0..1;
      // amt = mTrimAmt, default 1 = today's curve: 1.0 at res 0, 0.15 at res 1). This curve keeps the resonance
      // overshoot close to the small-signal response; the price is less saturation under resonance.
      // The power is recomputed only when the resonance or the amount changes.
      if (resLive != mTrimRes || mTrimAmt != mTrimAmtCache)
      {
        mTrimRes = resLive;
        mTrimAmtCache = mTrimAmt;
        const double rr = resLive < 0.0 ? 0.0 : (resLive > 1.0 ? 1.0 : resLive);
        mTrimVal = 1.0 - mTrimAmt * 0.85 * std::pow(rr, 0.6);   // at amt = 1 the product is bit-identical to before
        // Above 1.0 the ladder self-oscillates inside the filter, so the output compensation would only make it much louder.
        // The trim therefore returns to 1.0 between resonance 1.0 and 1.1 (smoothstep), where the oscillation starts.
        if (resLive > 1.0)
        {
          const double u = resLive >= 1.1 ? 1.0 : (resLive - 1.0) / 0.1;
          mTrimVal += (1.0 - mTrimVal) * u * u * (3.0 - 2.0 * u);
        }
      }
      const double rTrim = mTrimVal;
      const double rInv = 1.0 / rTrim;
      const bool moog24 = mCutLimit && mFilterMode == 0;
      const bool moog12 = mCutLimit && mFilterMode == 1;   // Moog filter, 12 dB position: a state variable filter (resonance rises evenly at every cutoff)
      const bool diode = mFilterMode == 7;
      const bool vcfOff = mFilterMode == 8;   // no VCF: Drive is a plain gain, the ladder's saturation is not there either
      const bool tap = mFilterMode == 1 || mFilterMode == 2 || mFilterMode == 3;
      // The ladder is by far the most expensive filter, so it only runs when its output is used. After a pause its state
      // is out of date and it starts from rest.
      const bool orig = mFilterMode >= 9;
      const bool ladder = !(moog24 || moog12 || diode || vcfOff || orig);
      if (ladder && mLadderPaused) { mFilter.Reset(); mFilterR.Reset(); }
      mLadderPaused = !ladder;
      if (mSatK > 0.0 && !mSatPost) { xL *= (1.0 + mSatK) / (1.0 + mSatK * std::fabs(xL)); xR *= (1.0 + mSatK) / (1.0 + mSatK * std::fabs(xR)); }
      double yL = 0.0;
      if (ladder) { yL = mFilter.ProcessSample(rTrim * drive * xL) * rInv; if (tap) yL = mFilter.Tap(mFilterMode, drive * xL) * rInv; }
      if (moog24) yL = mMoog24Out * mMoog24L.Process(Moog24Input(drive * xL));
      if (moog12) yL = mMoog12Out * mMoog12L.Process(drive * xL, 1);
      if (diode) yL = mDiodeL.Process(drive * xL);
      if (vcfOff) yL = drive * xL;
      if (orig) yL = mOrigL.Process(drive * xL, mFilterMode);
      double yR = yL;
      if (stereo)
      {
        mFilterR.SetResonance(resLive);
        if (ladder) { yR = mFilterR.ProcessSample(rTrim * drive * xR) * rInv; if (tap) yR = mFilterR.Tap(mFilterMode, drive * xR) * rInv; }
        if (moog24) yR = mMoog24Out * mMoog24R.Process(Moog24Input(drive * xR));
        if (moog12) yR = mMoog12Out * mMoog12R.Process(drive * xR, 1);
        if (diode) yR = mDiodeR.Process(drive * xR);
        if (vcfOff) yR = drive * xR;
        if (orig) yR = mOrigR.Process(drive * xR, mFilterMode);
      }
      if (mF2Mode != 0)
      {
        if (mF2Parallel)
        {
          // The decimated ladder output is delayed by MoogLadder::kAADelayOut samples; delay the parallel branch by
          // the same amount so the mix stays coherent. Only needed while that delayed output is actually used - the
          // tap modes and the measured types take their signal from elsewhere.
          const double f2L = F2Out(mSvfL, drive * xL);
          const double f2R = stereo ? F2Out(mSvfR, drive * xR) : 0.0;
          mF2CompL[mF2CompPos] = f2L; mF2CompR[mF2CompPos] = f2R;
          const int oldSlot = (mF2CompPos + 16 - MoogLadder::kAADelayOut) & 15;
          mF2CompPos = (mF2CompPos + 1) & 15;
          const bool decimOut = ladder && !tap;
          yL = 0.5 * (yL + (decimOut ? mF2CompL[oldSlot] : f2L));
          yR = stereo ? 0.5 * (yR + (decimOut ? mF2CompR[oldSlot] : f2R)) : yL;
        }
        else { yL = F2Out(mSvfL, yL); yR = stereo ? F2Out(mSvfR, yR) : yL; }
      }

      // saturation behind the filter; full scale is that of the oscillator mix, so the filter input gain is taken out
      if (mSatK > 0.0 && mSatPost && drive > 0.0 && !SatPerCopy())
      {
        // unison below that cutoff: the copies add up, so full scale grows with the root of their number
        const double ref = mFilterMode >= 9 ? kOrigSatRef * drive * (mUni > 1 ? std::sqrt((double)mUni) : 1.0) : drive;
        yL *= (1.0 + mSatK) / (1.0 + mSatK * std::fabs(yL / ref));
        yR *= (1.0 + mSatK) / (1.0 + mSatK * std::fabs(yR / ref));
      }
      if (mFilterMode >= 9) { yL = mOrigL.Tone(yL); yR = stereo ? mOrigR.Tone(yR) : yL; }

      // --- Amp envelope ---
      double a = mGateOn ? GateAmp() : AmpAt(mSamplesSinceTrigger);
      if (mEnvFixLeft > 0) a += mAmpFix * (double)mEnvFixLeft-- / mEnvFixLen;
      a *= mAmpFactor;
      if (mSwapLeft > 0) a *= StepSwap();
      if (mChokeLeft > 0) a *= (double)--mChokeLeft / (double)mChokeLen;
      double oL = yL * a, oR = yR * a;
      // --- Output stage (switchable): behind filter and amplifier, gain and a hard clip ---
      if (mClipGain != 1.0 || mClipHigh > 0.0 || mClipLow > 0.0)
      {
        const double hi = mClipHigh > 0.0 ? mClipHigh * mClipRef : 1.0e9, lo = mClipLow > 0.0 ? -mClipLow * mClipRef : -1.0e9;
        oL = ClipADAA(oL * mClipGain, mClipX1L, hi, lo);
        oR = stereo ? ClipADAA(oR * mClipGain, mClipX1R, hi, lo) : oL;
      }
      // --- Pan: equal power, centre = unity per channel. At the centre the signal is left untouched. ---
      double pan = mPan;
      if (mHasDest && mMod[kDestPan] != 0.0) pan = ClampPan(pan + mMod[kDestPan]);
      if (pan != 0.0)
      {
        if (pan != mPanAt)
        {
          mPanAt = pan;
          const double th = (pan + 1.0) * kPi / 4.0;
          // Synth1 (original filter types) pans as a balance: the near side stays, the far one fades linearly
          const bool bal = mFilterMode >= 9;
          mPanL = bal ? (pan > 0.0 ? 1.0 - pan : 1.0) : std::cos(th) * 1.41421356237;
          mPanR = bal ? (pan < 0.0 ? 1.0 + pan : 1.0) : std::sin(th) * 1.41421356237;
        }
        oL *= mPanL; oR *= mPanR;
      }
      if (R) { *L++ += oL; *R++ += oR; }
      else   { *L++ += stereo || pan != 0.0 ? 0.5 * (oL + oR) : oL; }
      ++mSamplesSinceTrigger;
      if (mChokeLeft == 0) mTotalSamples = mSamplesSinceTrigger;   // faded out: the voice is free
    }
    if (nFrames > 0) RunIdle(nFrames);   // the note ended inside this block
  }

  // Editor settings of one LFO, taken over at each note start.
  struct LfoMod
  {
    int trig = kLfoFree, delayN = 0;
    double offset = 0.0, smoothK = 0.0, smoothed = 0.0;
    double from = 0.0, to = 0.0;   // smooth random: the two values in between
    bool primed = false;          // the smoother has a value to start from
    double raw = 0.0;             // the value before delay and fade-in: what the curve of an assignment reads
    LfoCurve curve;
  };

  void SetupLfoMod(LfoMod& m, int trig, double delayMs, double smooth, double phaseOffset, const LfoCurve& curve,
                   double sr, bool running, double& phase, double& sh)
  {
    m.trig = (trig == kLfoRetrig || trig == kLfoEnvelope) ? trig : kLfoFree;
    m.delayN = MsToSamples(delayMs, sr);
    const double s = Clamp01(smooth);
    m.smoothK = s > 0.0 ? 1.0 - std::exp(-1.0 / (0.5 * s * s * sr)) : 0.0;
    m.offset = Clamp01(phaseOffset);
    if (m.offset >= 1.0) m.offset = 0.0;
    m.curve = curve;
    if (!running) m.primed = false;
    if (m.trig != kLfoFree) { phase = 0.0; sh = NextNoise(); }
  }

  // how far below rest an assignment reaches: 1 without a curve (the source swings to -1), else down to the lowest point
  // of the curve, 0 if the curve never goes below rest
  double SlotLow(int s) const
  {
    if (!mModCurve[s].on) return 1.0;
    float low = 0.0f;
    for (float v : mModCurve[s].tab) low = std::min(low, v);
    return -low;
  }
  // how far the delay and fade-in of an LFO have let it in, 0 to 1
  double LfoRise(const LfoMod& m, int riseN) const
  {
    const int since = mSamplesSinceTrigger - m.delayN;
    return since < 0 ? 0.0 : (riseN > 0 && since < riseN ? (double)since / (double)riseN : 1.0);
  }

  // One sample of an LFO: advance, read the shape or the drawn curve, smooth, then delay and rise.
  double StepLfo(LfoMod& m, int shape, int riseN, double inc, double& phase, double& sh)
  {
    // A restarted LFO waits through the delay; a free one keeps running and is only muted.
    if (m.trig == kLfoFree || mSamplesSinceTrigger >= m.delayN)
    {
      phase += inc;
      if (phase >= 1.0)
      {
        if (m.trig == kLfoEnvelope) phase = 1.0;
        else { phase -= 1.0; sh = NextNoise(); }
      }
    }
    double pos = phase + m.offset;
    if (m.trig == kLfoEnvelope) { if (pos > 1.0) pos = 1.0; }
    else if (pos >= 1.0) pos -= 1.0;
    double v;
    if (m.curve.on && shape != 4 && shape != 6)
    {
      const double f = pos * kLfoTabN;
      int i = static_cast<int>(f);
      if (i >= kLfoTabN) i = kLfoTabN - 1;
      v = m.curve.tab[i] + (m.curve.tab[i + 1] - m.curve.tab[i]) * (f - i);
    }
    else if (shape == 6)   // smooth random: a cosine path from the last random value to the current one
    {
      if (sh != m.to) { m.from = m.to; m.to = sh; }
      v = m.from + (m.to - m.from) * (0.5 - 0.5 * std::cos(kPi * phase));
    }
    else v = LfoShape(shape, pos, sh);
    if (m.smoothK > 0.0)
    {
      if (!m.primed) { m.smoothed = v; m.primed = true; }
      else m.smoothed += (v - m.smoothed) * m.smoothK;
      v = m.smoothed;
    }
    m.raw = v;
    const int since = mSamplesSinceTrigger - m.delayN;
    if (since < 0) return 0.0;
    if (riseN > 0 && since < riseN) v *= (double)since / (double)riseN;
    return v;
  }

  // Response curves of the assignments; a straight one costs nothing.
  void SetCurves(const SynthParams& p)
  {
    for (int i = 0; i < kModCurves; ++i)
    {
      if (p.modCurve[i].on) mModCurve[i] = p.modCurve[i];
      else mModCurve[i].on = false;
    }
  }

  // Controller assignments; to be set before the slots, a depth assignment keeps LFO 1 slots at amount 0 alive.
  void SetControllers(const SynthParams& p)
  {
    const int src[2] = { p.ctl1Src, p.ctl2Src }, dest[2] = { p.ctl1Dest, p.ctl2Dest };
    const double amt[2] = { p.ctl1Amt, p.ctl2Amt };
    mWheelAssigned = mCtlDepth = mCtlRate = false;
    for (int c = 0; c < 2; ++c)
    {
      const bool used = src[c] >= 1 && src[c] <= 4 && dest[c] > kDestOff && (dest[c] <= kCtlLfo1Rate || (dest[c] >= kDestFm2 && dest[c] < kDestCount)) && dest[c] != kDestAmpDecay && dest[c] != kDestFltDecay && amt[c] != 0.0;
      mCtlSrc[c] = used ? src[c] : 0;
      mCtlDest[c] = used ? dest[c] : kDestOff;
      mCtlAmt[c] = !used ? 0.0 : (amt[c] < -1.0 ? -1.0 : (amt[c] > 1.0 ? 1.0 : amt[c]));
      if (!used) continue;
      if (src[c] == 1) mWheelAssigned = true;
      if (dest[c] == kCtlLfo1Depth) mCtlDepth = true;
      else if (dest[c] == kCtlLfo1Rate) mCtlRate = true;
      else mHasDest = true;
    }
  }
  // Oscillator stack: eight copies beside an oscillator, at +-1/7, 3/7, 5/7 and 1 of its spread. Each is the oscillator's
  // phase plus an offset that drifts with the frequency difference, so it follows every pitch change and unison copy.
  void SetSuper(const SynthParams& p)
  {
    SetStack(0, p.osc1SuperCents); SetStack(1, p.osc2SuperCents); SetStack(2, p.osc3SuperCents);
  }
  void SetStack(int osc, double cents)
  {
    const double c = cents < 0.0 ? 0.0 : (cents > 140.0 ? 140.0 : cents);
    const bool on = c > 0.0;
    if (on && !mSuper[osc]) for (double& o : mSupOff[osc]) o = 0.5 + 0.5 * NextNoise();
    mSuper[osc] = on;
    static constexpr double kPos[8] = { -1.0, -5.0 / 7.0, -3.0 / 7.0, -1.0 / 7.0, 1.0 / 7.0, 3.0 / 7.0, 5.0 / 7.0, 1.0 };
    for (int k = 0; k < 8; ++k) mSupDrift[osc][k] = on ? std::pow(2.0, kPos[k] * c / 1200.0) - 1.0 : 0.0;
  }
  // The original's copies (imported sounds) start every note at the same places beside the oscillator (read back from
  // its partials), so its beating is the same on each note; ours otherwise start anywhere.
  void RestartStacks()
  {
    static constexpr double kAt[8] = { 0.746, 0.896, 0.479, 0.808, 0.192, 0.584, 0.349, 0.822 };
    for (auto& osc : mSupOff) for (int k = 0; k < 8; ++k) osc[k] = kAt[k];
  }
  void AdvanceStack(int osc, double inc)
  {
    if (mSuper[osc]) for (int k = 0; k < 8; ++k) mSupOff[osc][k] = Wrap(mSupOff[osc][k] + inc * mSupDrift[osc][k]);
  }
  double Osc1Stack(double ph, double pw) const
  {
    double sum = Osc1(ph, pw);
    if (!mSuper[0]) return sum;
    for (int k = 0; k < 8; ++k) sum += Osc1(Wrap(ph + mSupOff[0][k]), pw);
    return 0.3 * sum;   // nine copies sound about as loud as one
  }
  double Osc2Stack(double ph, double pw) const
  {
    double sum = Osc2(ph, pw);
    if (!mSuper[1]) return sum;
    for (int k = 0; k < 8; ++k) sum += Osc2(Wrap(ph + mSupOff[1][k]), pw);
    return 0.3 * sum;
  }
  double Osc3Stack(double ph, double pw) const
  {
    double sum = Osc3(ph, pw);
    if (!mSuper[2]) return sum;
    for (int k = 0; k < 8; ++k) sum += Osc3(Wrap(ph + mSupOff[2][k]), pw);
    return 0.3 * sum;
  }
  double CtlValue(int c) const
  {
    if (mCtlSrc[c] == 0) return 0.0;
    return mCtlAmt[c] * CtlShaped(mModCurve[10 + c], mCtlSrc[c], mCtlSrc[c] == 1 ? mWheel : (mCtlSrc[c] == 2 ? mPress : mCtlExt[c]));
  }
  double CtlSum(int dest) const { return (mCtlDest[0] == dest ? CtlValue(0) : 0.0) + (mCtlDest[1] == dest ? CtlValue(1) : 0.0); }

  void SetSlot(int s, int dest, double amt)
  {
    // Env 3 (slots 8/9) has no rate and no shape, so the LFO -> decay time law does not apply to it:
    // those two targets stay with the LFOs.
    const bool noDecay = s < 8 || (dest != kDestAmpDecay && dest != kDestFltDecay);
    const bool used = noDecay && dest > kDestOff && dest < kDestCount && (s < 8 ? amt > 0.0 || (s < 2 && mCtlDepth) : amt != 0.0) && (s < 2 ? mLfoOn : (s < 4 ? mLfo2On : (s < 6 ? mLfo3On : (s < 8 ? mLfo4On : true))));
    mSlotDest[s] = used ? dest : kDestOff;
    mSlotAmt[s] = !used ? 0.0 : (s < 8 ? Clamp01(amt) : (amt < -1.0 ? -1.0 : (amt > 1.0 ? 1.0 : amt)));   // the Env 3 amounts carry a sign
    mHasDest = mHasDest || used;
  }

  // --- LFO -> decay time (kDestAmpDecay / kDestFltDecay) ---
  // Waveform terms per LFO shape: shapeF multiplies the frequency term K_g*f*v, w is the rate-independent waveform term
  // (ln units per vca(1) = 1). Sine and triangle carry the frequency term only (triangle = max-slope ratio 4/(2*pi) of
  // sine), saw and square carry the waveform term only. Shapes: 0 sine, 1 triangle, 2 saw (rising), 3 square, 4 S&H.
  // S&H has no effect on the decay time.
  static void DecayWaveTerms(int shape, double& shapeF, double& w)
  {
    switch (shape)
    {
      case 1: shapeF = 4.0 / (2.0 * kPi); w = 0.0; break;        // triangle
      case 2: shapeF = 0.0; w = -4.52; break;                    // saw rising ("Saege auf"): the fall speeds up
      case 3: shapeF = 0.0; w = 4.63; break;                     // square ("Rechteck"): the fall stalls
      case 5: shapeF = 0.0; w = 4.52; break;                     // saw falling
      default: shapeF = shape == 0 ? 1.0 : 0.0; w = 0.0; break;  // sine; S&H and anything else: no effect
    }
  }

  // ln of the time dilation one slot contributes. f from the tempo-sync division or the free rate;
  // v = vca(amount): the law is linear in vca(L) with L = amount.
  double SlotDecayLnS(int s)
  {
    const int shape = s < 2 ? mLfo1Shape : (s < 4 ? mLfo2Shape : (s < 6 ? mLfo3Shape : mLfo4Shape));
    const double beats = s < 2 ? mLfo1Beats : (s < 4 ? mLfo2Beats : (s < 6 ? mLfo3Beats : mLfo4Beats));
    const double rateHz = (s < 2 ? mLfoInc : (s < 4 ? mLfo2Inc : (s < 6 ? mLfo3Inc : mLfo4Inc))) * mSampleRate;   // the free-running LFO frequency
    const double f = beats > 0.0 ? mLiveBpm.load(std::memory_order_relaxed) / (60.0 * beats) : rateHz;
    double shapeF, w;
    DecayWaveTerms(shape, shapeF, w);
    // K_g group: original rate index >= 5 (cycles <= 4 beats, Pin 4 = gate -> phase reset at note start) -> fast group.
    const double kg = (beats > 0.0 && beats <= 4.0) ? kDecayKgFast : kDecayKgSlow;
    const double v = (std::exp(kVcaK * mSlotAmt[s]) - 1.0) / (std::exp(kVcaK) - 1.0);   // vca(amount), exact
    return kg * f * v * shapeF + w * v;
  }

  // Recomputes the decay time dilations from the slots that target kDestAmpDecay / kDestFltDecay. S is constant over
  // a fall, so it is taken from the settings, not from the instantaneous LFO value; several slots on the
  // same target add up in ln S. Called once per block (Render) and at every Trigger; while no slot uses a decay
  // target both factors stay exactly 1.0 and every envelope keeps its plain arithmetic.
  void UpdateDecayScales()
  {
    mDecAct = false; mFDecAct = false;
    double lnA = 0.0, lnF = 0.0;
    for (int s = 0; s < 8; ++s)
    {
      if (mSlotDest[s] == kDestAmpDecay) { mDecAct = true; lnA += SlotDecayLnS(s); }
      else if (mSlotDest[s] == kDestFltDecay) { mFDecAct = true; lnF += SlotDecayLnS(s); }
    }
    mDecS = mDecAct ? std::exp(lnA) : 1.0;
    mFDecS = mFDecAct ? std::exp(lnF) : 1.0;
  }

  static double LfoShape(int shape, double ph, double sh)
  {
    switch (shape)
    {
      case 1: return 4.0 * std::fabs(ph - 0.5) - 1.0;   // triangle
      case 2: return 2.0 * ph - 1.0;                    // saw (rising)
      case 3: return ph < 0.5 ? 1.0 : -1.0;             // square
      case 4: return sh;                                // sample & hold
      case 5: return 1.0 - 2.0 * ph;                    // saw (falling)
      default: return std::sin(2.0 * kPi * ph);         // sine
    }
  }

  // --- Quantized S&H: the scale grid in semitones above the root, repeated every 12 semitones - the same degree sets as
  // the note editor's scales (scales.js): chromatic, major, natural minor and major pentatonic. -1 = unused padding. ---
  static constexpr int kScaleSteps[5][12] = {
    {0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11},        // chromatic
    {0, 2, 4, 5, 7, 9, 11, -1, -1, -1, -1, -1},    // major (Dur)
    {0, 2, 3, 5, 7, 8, 10, -1, -1, -1, -1, -1},    // natural minor (Moll)
    {0, 2, 4, 7, 9, -1, -1, -1, -1, -1, -1, -1},   // major pentatonic
    {0, 3, 5, 7, 10, -1, -1, -1, -1, -1, -1, -1}   // minor pentatonic
  };
  static constexpr int kScaleLen[5] = {12, 7, 7, 5, 5};

  // Nearest scale degree to `semi` semitones; the degrees are t0 + steps[i] + 12n. Ties go to the lower degree.
  static double SnapSemi(double semi, int t0, const int* steps, int n)
  {
    double r = std::fmod(semi - (double)t0, 12.0);
    if (r < 0.0) r += 12.0;                          // position inside the octave window [0,12)
    double dLo = 1e30, dHi = 1e30;                   // distance to the nearest degree below / above
    for (int i = 0; i < n; ++i)
    {
      const double d = (double)steps[i];
      if (d <= r) { dLo = std::min(dLo, r - d); dHi = std::min(dHi, d + 12.0 - r); }
      else        { dLo = std::min(dLo, r + 12.0 - d); dHi = std::min(dHi, d - r); }
    }
    return semi - r + (dLo <= dHi ? r - dLo : r + dHi);
  }

  // A quantized S&H slot contribution snapped to the grid, back in the target's units. The grid is the selected scale
  // above the root pitch class, anchored to this note's pitch class (latched at the note start), repeated every 12
  // semitones; Pitch 1/2/3 spend 12 * mPitchModScale semitones per unit (their exp2 law), Vibrato kSlotVibratoCents / 100 -
  // the pitch x5 switch never touches Vibrato, so its grid stays at 12 semitones per unit.
  double SnapSlotSemi(int dest, double amtTimesValue) const
  {
    const double semiPerUnit = dest == kDestVibrato ? kSlotVibratoCents / 100.0 : 12.0 * mPitchModScale;
    const int type = mScaleType < 0 ? 0 : (mScaleType > 4 ? 4 : mScaleType);
    const int t0 = ((mScaleRoot - mScaleAnchorPc) % 12 + 12) % 12;
    return SnapSemi(semiPerUnit * amtTimesValue, t0, kScaleSteps[type], kScaleLen[type]) / semiPerUnit;
  }

  // Noise for the oscillator mix. Type 0 is white noise, the others are derived from it: pink = Paul Kellet's 7-pole filter
  // (-3 dB/oct), brown = leaky integrator (-6 dB/oct), crackle = sparse decaying clicks. Their levels roughly match white.
  double NoiseSample(int ch)
  {
    const double w = NextNoise();
    switch (mNoiseType)
    {
      case 1:
      {
        double* b = mPink[ch];
        b[0] = 0.99886 * b[0] + w * 0.0555179; b[1] = 0.99332 * b[1] + w * 0.0750759; b[2] = 0.96900 * b[2] + w * 0.1538520;
        b[3] = 0.86650 * b[3] + w * 0.3104856; b[4] = 0.55000 * b[4] + w * 0.5329522; b[5] = -0.7616 * b[5] - w * 0.0168980;
        const double out = (b[0] + b[1] + b[2] + b[3] + b[4] + b[5] + b[6] + w * 0.5362) * 0.22;
        b[6] = w * 0.115926;
        return out;
      }
      case 2:
      {
        mBrown[ch] = (mBrown[ch] + 0.02 * w) / 1.02;
        return mBrown[ch] * 7.0;
      }
      case 3:
      {
        mCrackle[ch] = (std::fabs(w) > 0.997) ? w * 1.4 : mCrackle[ch] * 0.82;
        return mCrackle[ch];
      }
      default: return w;
    }
  }

  double NextNoise()
  {
    mNoiseState ^= mNoiseState << 13; mNoiseState ^= mNoiseState >> 17; mNoiseState ^= mNoiseState << 5;
    return (static_cast<double>(mNoiseState) / 2147483648.0) - 1.0;
  }

public:

  // Live parameter values (test harness; Process() reads these lock-free per sample).
  double LiveCutoffHz() const { return mLiveCutoff.load(std::memory_order_relaxed); }
  double LiveResonance() const { return mLiveResonance.load(std::memory_order_relaxed); }
  double LiveDrive() const { return mLiveDrive.load(std::memory_order_relaxed); }

  // Ramp diagnostics for tests: slots still in use and how many targets the last ApplyLive needed a slot for versus how
  // many it got one - kMaxRamps must hold all of them at once.
  int RampSlotsInUse() const { return mRampCount; }
  int RampsNeededLast() const { return mRampNeeded; }
  int RampsAcceptedLast() const { return mRampAccepted; }

  // Test support: current time dilation of the amp / filter decay stage from the LFO targets
  // kDestAmpDecay / kDestFltDecay. 1.0 = inactive.
  double AmpDecayScale() const { return mDecS; }
  double FltDecayScale() const { return mFDecS; }

  // Effective cutoff in Hz at note sample n (test support).
  double CutoffAt(int n) const
  {
    const double fenv = FEnvAt(n);
    double c = mCutoff * std::pow(2.0, (mFEnvAmtSemi * fenv) / 12.0);
    if (c < kMinCutoffHz) c = kMinCutoffHz;
    return c;
  }

  // Control-rate main filter cutoff in Hz (test support): base, key/velocity, envelope, fixed LFO depths and slot targets included.
  double CtlCutoff() const { return mCtlCutoff; }

  // Tremolo factor applied to the envelope this sample (test support): fixed LFO depths times the unipolar slot target
  // Amp factor; 1.0 when no tremolo is active.
  double AmpFactor() const { return mAmpFactor; }

  // Pitch factor applied to every oscillator this sample (test support): the fixed LFO pitch depths and the Vibrato
  // slot target in one exp2; 1.0 when no pitch modulation is active. Cents = 1200 * log2(factor).
  double PitchFactor() const { return mPitchFactor; }

  // Effective shared pulse width this sample (test support): centre width plus the internal PWM sine, the fixed LFO PWM
  // depths and the PW slot target, clamped to 0.05..0.95 like before. Own-PW oscillators run their own copy of the law.
  double PwCur1() const { return mPwCur1; }   // effective width of oscillator 1 at the last sample (test support)

  // Wavetable position offset of the slot target this sample (test support): amount times the LFO value, added to the
  // morph position of every oscillator reading a wavetable before the 0..1 clamp in Read, beside the PWM side effect.
  // 0.0 when no slot selects WtPos.
  double WtPosOffset() const { return kSlotWtPos * mMod[kDestWtPos]; }

  // Semitone offset the slot targets currently apply to a pitch target (test support): what the exp2 laws exponentiate -
  // 12 * mPitchModScale * mMod for Pitch 1/2/3, kSlotVibratoCents / 100 * mMod for Vibrato.
  double SlotSemitones(int dest) const { return (dest == kDestVibrato ? kSlotVibratoCents / 100.0 : 12.0 * mPitchModScale) * mMod[dest]; }

  // Test support: the scale grid law itself - nearest degree to `semi` semitones; the degrees are root - anchorPc
  // + steps[type] + 12n, ties go to the lower degree. Same clamping as SnapSlotSemi.
  static double SnapLaw(double semi, int root, int type, int anchorPc)
  {
    const int t = type < 0 ? 0 : (type > 4 ? 4 : type);
    return SnapSemi(semi, ((root - anchorPc) % 12 + 12) % 12, kScaleSteps[t], kScaleLen[t]);
  }

  // Env 3 level at note sample n (test support): unipolar 0..1, mirrored when its switch is on.
  double Env3Level(int n) const { return E3At(n); }

  // Pure helpers, also used by the tests.
  static double Clamp01(double v) { return v < 0.0 ? 0.0 : (v > 1.0 ? 1.0 : v); }
  static int MsToSamples(double ms, double sr)
  {
    const long s = static_cast<long>(std::llround(ms * sr / 1000.0));
    return s < 0 ? 0 : (s > 100000000 ? 100000000 : static_cast<int>(s));
  }

  // --- Wavetables (see Wavetable.h) ---
  static constexpr int kTabN = bssgroover::kTabN;
  static void BuildTable(Wave w, double freq, double sr, std::vector<double>& tab) { BuildWaveTable(w, freq, sr, tab); }
  static double TabRead(const std::vector<double>& tab, double phase) { return bssgroover::TabRead(tab, phase); }

  // x^1.25 for x in 0..1 (envelope curve), from a 1024-point table with linear interpolation (error below -96 dB).

  // --- Amp envelope over the voice lifetime (event + release tail): the Env Curve shape (rise, fall to the sustain, fall
  // to zero over the tail) through the VCA law. aAttackCurve warps the attack time (0 = linear).
  // Peak-scaled by velocity/master. n is 0..mTotalSamples-1. ---
  double AmpHold(int n) const { return AmpHoldFrom(n, mAttStart); }
  // Env Curve: 0 = the classic shapes, 1 = the exponential shapes through the VCA law, in between the mix of both results.
  template <class F> double EnvMix(F f) const
  {
    if (mEnvExp || mEnvCurve <= 0.0) return f(false);
    if (mEnvCurve >= 1.0) return f(true);
    return (1.0 - mEnvCurve) * f(false) + mEnvCurve * f(true);
  }
  double AmpHoldFrom(int n, double attStart) const { return EnvMix([&](bool moog) { return AmpHoldShape(n, attStart, moog); }); }
  double AmpHoldShape(int n, double attStart, bool moog) const
  {
    if (!moog)
    {
      if (n < mAttN)
      {
        const double x = (double)n / (double)std::max(1, mAttN);
        return attStart + (mPeak - attStart) * (mAttExp == 1.0 ? x : std::pow(x, mAttExp));   // from silence unless taken over
      }
      // The decay stage runs on a time axis stretched by mDecS (progress variable): t is the base-curve position,
      // it advances with 1 / (mDecS * mDecN) per sample. mDecS == 1 leaves the arithmetic exact.
      const double t = (mDecN > 0) ? ((double)(n - mAttN) / ((double)mDecN * mDecS)) : 1.0;
      // Curved decay: level = sustain + (1 - sustain) * (1 - t)^1.25.
      const double r = t < 1.0 ? (1.0 - t) : 0.0;
      return mPeak * (mAmpSustain + (1.0 - mAmpSustain) * Fall(r));
    }
    if (mPeak <= 0.0) return 0.0;
    if (n < mAttN)
    {
      const double x = (double)n / (double)std::max(1, mAttN);
      const double from = VcaCv(attStart / mPeak);   // from silence unless taken over
      return mPeak * VcaGain(from + (1.0 - from) * EnvRise(mAttExp == 1.0 ? x : std::pow(x, mAttExp)));
    }
    const double sus = VcaCv(mAmpSustain);           // the sustain setting stays the amplitude reached
    const double span = mDecN * (1.0 - sus) * mDecS;   // a segment lasts in proportion to the way it goes; * mDecS stretches the decay stage
    const double t = (span > 0.0) ? (n - mAttN) / span : 1.0;
    return mPeak * VcaGain(sus + (1.0 - sus) * EnvFall(t));
  }

  double AmpAt(int n) const
  {
    if (n < 0 || n >= mTotalSamples) return 0.0;
    if (n < mDurSamples) return AmpHold(n);
    return EnvMix([&](bool moog) { return AmpTailAt(n, moog); });
  }
  double AmpTailAt(int n, bool moog) const
  {
    if (!moog)
    {
      // Release tail beyond the note event: curved fade, level = start level * frac^1.25 (CurvePow).
      const double frac = ((double)(mTotalSamples - 1 - n) / (double)std::max(1, mRelTailN));
      const double fr = frac > 0.0 ? (frac > 1.0 ? 1.0 : frac) : 0.0;
      return mRelStartLevel * Fall(fr);
    }
    // Moog envelopes: the tail falls from the level reached, through the VCA law.
    if (mPeak <= 0.0) return 0.0;
    const double from = VcaCv(mRelStartLevel / mPeak);
    if (from <= 0.0) return 0.0;
    const double x = (double)(n - mDurSamples + 1) / (std::max(1, mRelTailN) * from);
    return mPeak * VcaGain(from * EnvFall(x));
  }

  // Release tail from a given level, k samples after the gate closed (same laws as the tail of AmpAt).
  double AmpTailFrom(double relStart, int k) const { return EnvMix([&](bool moog) { return AmpTailFromShape(relStart, k, moog); }); }
  double AmpTailFromShape(double relStart, int k, bool moog) const
  {
    if (!moog)
    {
      const double frac = (double)(mRelTailN - 1 - k) / (double)std::max(1, mRelTailN);
      const double fr = frac > 0.0 ? (frac > 1.0 ? 1.0 : frac) : 0.0;
      return relStart * Fall(fr);
    }
    if (mPeak <= 0.0) return 0.0;
    const double from = VcaCv(relStart / mPeak);
    if (from <= 0.0) return 0.0;
    const double x = (double)(k + 1) / (std::max(1, mRelTailN) * from);
    return mPeak * VcaGain(from * EnvFall(x));
  }

  void SetupGate(const SynthParams& p, double ampNow)
  {
    mGateOn = p.gateOn; mGateSteps = p.GateMask(); mGateRate = p.gateRate < 0 ? 0 : (p.gateRate > 3 ? 3 : p.gateRate); mGateLen = ClampGateLen(p.gateLength);
    mGOpen = false; mGN = 0; mGRelN = 0; mGLevel = ampNow; mGAttStart = ampNow; mGRelStart = ampNow;
  }

  // the pattern length clamps into 1..32 like the rate; a value outside keeps the nearest end.
  static int ClampGateLen(int L) { return L < 1 ? 1 : (L > 32 ? 32 : L); }

  // Amp envelope of the gate mode, one sample. The gate is open while the note is held and the current step of the pattern is
  // active - its position is the grid step mod mGateLen, so the pattern runs over the first mGateLen steps and starts
  // again there - for min(S, S / 2 + 39.4 ms) after the step starts (S = step length). Every opening restarts attack/decay
  // from the level the envelope has (soft retrigger); closing starts the release from there.
  double GateAmp()
  {
    const double bpm = mLiveBpm.load(std::memory_order_relaxed);
    const double stepBeats = mGateRate == 0 ? 0.5 : (mGateRate == 1 ? 2.0 / 3.0 : (mGateRate == 2 ? 0.25 : 0.125));
    const double beat = mGateBeat; mGateBeat += bpm / (60.0 * mSampleRate);
    bool open = false;
    if (mSamplesSinceTrigger < mDurSamples && beat >= 0.0)
    {
      const double st = std::floor(beat / stepBeats);
      const double origin = mGateNoteBeat >= 0.0 ? std::floor(mGateNoteBeat / stepBeats) : 0.0;
      const long long rel = static_cast<long long>(st - origin);
      int pos;
      if (mGateLen >= 32) pos = static_cast<int>(rel & 31u);                                // the full pattern
      else { pos = static_cast<int>(rel % mGateLen); if (pos < 0) pos += mGateLen; }         // position = grid step mod length
      if ((mGateSteps >> pos) & 1u)
      {
        const double sSec = stepBeats * 60.0 / bpm;
        const double tIn = (beat - st * stepBeats) * 60.0 / bpm;
        open = tIn < std::min(sSec - kGateGapSec, 0.5 * sSec + kGateHoldSec);
      }
    }
    if (open && !mGOpen) { mGAttStart = mGLevel; mGN = 0; }
    if (!open && mGOpen) { mGRelStart = mGLevel; mGRelN = 0; }
    mGOpen = open;
    mGLevel = open ? AmpHoldFrom(mGN++, mGAttStart) : AmpTailFrom(mGRelStart, mGRelN++);
    return mGLevel;
  }

  // Decay and release of the plain envelopes by the share still to go.
  double Fall(double remain) const { return mEnvExp ? (remain > 0.0 ? ExpFall(1.0 - remain) : 0.0) : CurvePow(remain); }
  static double CurvePow(double x)
  {
    static const std::vector<double> tab = [] { std::vector<double> t(1025); for (int i = 0; i <= 1024; ++i) t[i] = std::pow(i / 1024.0, 1.25); return t; }();
    if (x <= 0.0) return 0.0;
    if (x >= 1.0) return 1.0;
    const double p = x * 1024.0; const int i = static_cast<int>(p); const double f = p - i;
    return tab[i] + (tab[i + 1] - tab[i]) * f;
  }
  // Velocity on the cutoff: semi semitones down at velocity 0 around the anchor velocity.
  static double VelMul(double semi, double vel01, double anchor)
  {
    return Pow2(semi * (vel01 - anchor) / 12.0);
  }
  // loudness in dB from velocity: rangeDb between the softest and the hardest key, full velocity unchanged
  static double VelDb(double vel, double rangeDb)
  {
    return rangeDb > 0.0 ? std::pow(10.0, rangeDb * (Clamp01(vel) - 1.0) / 20.0) : 1.0;
  }
  // velocity on the depth of the filter envelope. The curve at 100 % is the measured one of Synth1: soft keys shallow,
  // the hardest key 91 % of the depth.
  static double VelEnvMul(double amount, double vel)
  {
    const double k = Clamp01(amount), v = Clamp01(vel);
    return 1.0 - k + k * v * (1.34 - 0.433 * v);
  }
  // loudness from velocity: vel^curve (curve 1 = linear and exact, curve 0 = fixed loudness)
  static double VelAmp(double vel, double curve)
  {
    const double c = Clamp01(curve);
    return c >= 1.0 ? vel : std::pow(std::max(0.0, vel), c);
  }
  // pivot: the note the tracking turns around; the original filter types turn around the C below middle C (measured)
  // Imported sounds in unison: a copy of Synth1 is a voice of its own and saturates on its own (measured: every
  // doubling of identical copies adds 6 dB). The saturation then acts on each copy in front of the shared filter,
  // the same as behind it while the filter is open. With a low cutoff (below kSatPerCopyHz) that no longer holds
  // and the sum is saturated behind the filter instead (both measured over the cutoff).
  // Not with a pulse in the mix: narrow pulses then come out up to 10 dB too quiet, the sum saturation matches (measured).
  bool SatPerCopy() const { return mFilterMode >= 9 && !(mOsc1On && mW1Pulse && mOsc1Lvl > 0.0) && !(mOsc2On && mW2Pulse && mOsc2Lvl > 0.0) && mSatPost && mSatOpen && mSatK > 0.0 && mUni > 1 && !mLpAny && mOscPan[0] == 0.0 && mOscPan[1] == 0.0 && mOscPan[2] == 0.0; }
  static double KeyMul(double track, int midi, bool moog, int pivot = 60)
  {
    const double t = ClampTrack(track);
    if (moog) return Pow2((t * (midi - kMoogTrackPivot) - 1.0) / 12.0);   // the Moog law, with its constant offset of one semitone
    return t > 0.0 ? Pow2(t * (midi - pivot) / 12.0) : 1.0;
  }
  // The depth of the filter envelope. The original types aim it at a position of the cutoff knob and stop at the ends of
  // the knob, seen from where this note's cutoff stands (key tracking included). The velocity scales the depth, the stop at the
  // end of the knob comes after that, downwards as upwards (measured).
  double EnvSemi(double base) const
  {
    if (mFilterMode < 9 || !(base > 0.0)) return mFEnvAmtSemi;
    // an imported LFO on the cutoff swings around a raised base: the knob itself stands at the bottom of that swing
    double swing = 0.0;
    for (int s = 0; s < 4; ++s) if (mSlotDest[s] == kDestCutoff) swing += mSlotAmt[s] * SlotLow(s) * kSlotCutoffCents;
    if (swing > 0.0) base *= std::exp2(-swing / 1200.0);
    const double lo = std::min(0.0, 12.0 * std::log2((mFilterMode == 12 ? 17.0 : 16.0) / base));
    const double hi = std::max(0.0, 12.0 * std::log2((mFilterMode == 12 ? 20000.0 : 15938.0) / base));
    return mFEnvAmtSemi < lo ? lo : (mFEnvAmtSemi > hi ? hi : mFEnvAmtSemi);
  }
  // The cutoff slots in cents. The filter LFO of the original types moves the cutoff from where the envelope has put it
  // towards the knob's end, by its depth (measured): the further the envelope has opened, the less is left.
  // The import sets the swing for the knob itself; here it is scaled to the distance left now.
  double SlotCutoffCents(double envSemi) const
  {
    const double cents = kSlotCutoffCents * mMod[kDestCutoff];
    if (mFilterMode < 9) return cents;
    double swing = 0.0, amp = 0.0;
    for (int s = 0; s < 4; ++s) if (mSlotDest[s] == kDestCutoff) { swing += mSlotAmt[s] * SlotLow(s) * kSlotCutoffCents; amp += mSlotAmt[s] * kSlotCutoffCents; }
    if (!(amp > 0.0) || !(mCutNow > 0.0)) return cents;
    const double knob = mCutNow * std::exp2(-swing / 1200.0), top = std::log2((mFilterMode == 12 ? kLfoTopLp24Hz : kLfoTopHz) / knob);
    if (!(top > 0.01)) return cents;
    return (cents + swing) * std::max(0.0, (top - envSemi / 12.0) / top) - swing;
  }
  static constexpr double kLfoTopLp24Hz = 20000.0, kLfoTopHz = 15938.0;   // the knob's end, as in synth1-import.js
  // Moog filter: its upper end; otherwise the limit of the model itself.
  static constexpr double kMinCutoffHz = 10.0;   // lowest cutoff of every filter type
  // The filter types 5 and 6 (LP24 / LP12 Moog) have their own motor, slope and key tracking law; they play inside the
  // one VCF like the other types and switch nothing else.
  static bool MeasuredType(int filterMode) { return filterMode == 5 || filterMode == 6; }
  static int  BaseType(int filterMode) { return filterMode == 5 ? 0 : (filterMode == 6 ? 1 : filterMode); }
  double MaxCutoff() const
  {
    if (mCutLimit && mFilterMode == 1) return mSampleRate * 0.499;   // the Moog 12 dB filter opens up to the top
    if (mFilterMode >= 9) return std::min(20000.0, mSampleRate * 0.46);   // the original types use the whole knob
    const double m = mSampleRate * 0.45;
    return mCutLimit && mFilterMode == 0 && kMoogCutoffMaxHz < m ? kMoogCutoffMaxHz : m;
  }
  static double ClampTrack(double v) { return v < 0.0 ? 0.0 : (v > 2.0 ? 2.0 : v); }
  // limits only with the dist switch on; off means no stage at all.
  static double ClipLimitOf(double v) { return v <= 0.0 ? 0.0 : (v > 2.0 ? 2.0 : v); }
  static double ClipGainOf(const SynthParams& p) { return !p.clipDist ? 1.0 : (p.clipGain < 0.0 ? 0.0 : (p.clipGain > 5.0 ? 5.0 : p.clipGain)); }
  static double ClipHighOf(const SynthParams& p) { return p.clipDist ? ClipLimitOf(p.clipHigh) : 0.0; }
  static double ClipLowOf(const SynthParams& p) { return p.clipDist ? ClipLimitOf(p.clipLow) : 0.0; }

  // Hard clip with first-order antiderivative antialiasing of the part that is cut off.
  static double ClipADAA(double x, double& x1, double hi, double lo)
  {
    const auto clip = [hi, lo](double v) { return v > hi ? hi : (v < lo ? lo : v); };
    const auto area = [hi, lo](double v) { return v > hi ? hi * v - 0.5 * hi * hi : (v < lo ? lo * v - 0.5 * lo * lo : 0.5 * v * v); };
    const double d = x - x1;
    // Only the clipped part is smoothed: below the limits the signal passes unchanged (no low-pass, no delay).
    const double y = std::fabs(d) > 1.0e-6 ? x + (area(x) - area(x1)) / d - 0.5 * (x + x1) : clip(x);
    x1 = x;
    return y;
  }

  // Attack/decay/sustain part of the filter envelope (held level beyond the decay).
  double FEnvHold(int n) const { return EnvMix([&](bool moog) { return FEnvHoldShape(n, moog); }); }
  double FEnvHoldShape(int n, bool moog) const
  {
    if (n < mFAttN)
    {
      const double x = (double)n / (double)std::max(1, mFAttN);
      return mFStart + (1.0 - mFStart) * (moog ? EnvRise(x) : x);
    }
    // as in the amp envelope, the decay stage runs on a time axis stretched by mFDecS (progress variable).
    const double t = (mFDecN > 0) ? ((double)(n - mFAttN) / ((double)mFDecN * mFDecS)) : 1.0;
    const double r = t < 1.0 ? (1.0 - t) : 0.0;   // classic: curved decay, exponent 1.25 (CurvePow)
    const double span = mFDecN * (1.0 - mFSustain) * mFDecS;
    double v = mFSustain + (1.0 - mFSustain) * (moog ? EnvFall(span > 0.0 ? (n - mFAttN) / span : 1.0) : Fall(r));
    return v < 0.0 ? 0.0 : (v > 1.0 ? 1.0 : v);
  }

  // --- Filter envelope: ramps to the full boost during attack, decays to the sustain fraction,
  // holds that level until the note event ends. Without a filter release the level reached then stays through the
  // tail. Value in 0..1 (fraction of fEnvAmtSemi). ---
  double FEnvAt(int n) const
  {
    if (n < 0 || n >= mTotalSamples) return 0.0;
    if (mFEnvAmtSemi == 0.0) return 0.0;
    if (mFRelN > 0 && n >= mDurSamples)
    {
      // release: fall from the level at note end to zero over mFRelN samples
      const double endLevel = FEnvHold(mDurSamples - 1);
      const double x = (double)(n - mDurSamples) / (double)mFRelN;
      const double lin = x < 1.0 ? endLevel * (1.0 - x) : 0.0, mg = endLevel > 0.0 ? endLevel * EnvFall(x / endLevel) : 0.0;
      if (mEnvExp) return x < 1.0 ? endLevel * ExpFall(x) : 0.0;
      return mEnvCurve <= 0.0 ? lin : (mEnvCurve >= 1.0 ? mg : (1.0 - mEnvCurve) * lin + mEnvCurve * mg);
    }
    return FEnvHold(std::min(n, mDurSamples - 1));
  }

  // --- Env 3: a free ADSR that is not tied to the filter. Same curve and same exponent as the filter envelope, on its
  // own times, retriggered per note and released at the end of the note like it. Unipolar 0..1; "inverted" mirrors the
  // whole curve (1 - v), release included. Its decay stage is not stretched by the LFO decay targets: those two belong
  // to the LFOs alone (see SetSlot). ---
  double E3Hold(int n) const { return EnvMix([&](bool moog) { return E3HoldShape(n, moog); }); }
  double E3HoldShape(int n, bool moog) const
  {
    if (n < mE3AttN)
    {
      const double x = (double)n / (double)std::max(1, mE3AttN);
      return mE3Start + (1.0 - mE3Start) * (moog ? EnvRise(x) : x);
    }
    const double t = (mE3DecN > 0) ? ((double)(n - mE3AttN) / (double)mE3DecN) : 1.0;
    const double r = t < 1.0 ? (1.0 - t) : 0.0;
    const double span = mE3DecN * (1.0 - mE3Sustain);
    const double curve = moog ? EnvFall(span > 0.0 ? (double)(n - mE3AttN) / span : 1.0) : Fall(r);
    // env3Linear blends the decay toward a straight line over the decay time
    double v = mE3Sustain + (1.0 - mE3Sustain) * ((1.0 - mE3Lin) * curve + mE3Lin * r);
    return v < 0.0 ? 0.0 : (v > 1.0 ? 1.0 : v);
  }

  // Level envelope of oscillator i at sample n of the note: delay, straight attack, curved decay to the sustain level, and
  // with a release time a fall to zero after the note end.
  struct OscEnv { bool on = false; int dly = 0, att = 1, dec = 1, rel = 0; double sus = 1.0, start = 0.0, curve = 1.0; };
  double OscEnvHold(const OscEnv& e, int n) const
  {
    if (n < e.dly) return e.start;
    const int a = n - e.dly;
    if (a < e.att)
    {
      const double x = (double)a / (double)e.att;
      return e.start + (1.0 - e.start) * (e.curve == 1.0 ? x : std::pow(x, e.curve));
    }
    const double t = (double)(a - e.att) / (double)e.dec;
    return t < 1.0 ? e.sus + (1.0 - e.sus) * (1.0 - t) * (1.0 - t) : e.sus;
  }
  double OscEnvAt(int i, int n) const
  {
    const OscEnv& e = mOscEnv[i];
    if (!e.on) return 1.0;
    if (e.rel > 0 && n >= mDurSamples)
    {
      const double x = (double)(n - mDurSamples) / (double)e.rel;
      return x < 1.0 ? OscEnvHold(e, mDurSamples - 1) * (1.0 - x) : 0.0;
    }
    return OscEnvHold(e, std::min(n, mDurSamples - 1));
  }
  OscEnv mOscEnv[3];
  bool mOscEnvAny = false;

  // Env 3 without the invert switch and without the fade of a live change (see E3FixAt).
  double E3Raw(int n) const
  {
    if (n < 0 || n >= mTotalSamples) return 0.0;
    if (mE3RelN > 0 && n >= mDurSamples && !mE3RunsOn)
    {
      const double endLevel = E3Hold(mDurSamples - 1);
      const double x = (double)(n - mDurSamples) / (double)mE3RelN;
      const double lin = x < 1.0 ? endLevel * (1.0 - x) : 0.0, mg = endLevel > 0.0 ? endLevel * EnvFall(x / endLevel) : 0.0;
      const double curve = mEnvExp ? (x < 1.0 ? endLevel * ExpFall(x) : 0.0)
                                   : (mEnvCurve <= 0.0 ? lin : (mEnvCurve >= 1.0 ? mg : (1.0 - mEnvCurve) * lin + mEnvCurve * mg));
      return mE3Lin > 0.0 ? (1.0 - mE3Lin) * curve + mE3Lin * lin : curve;
    }
    return E3Hold(mE3RunsOn ? n : std::min(n, mDurSamples - 1));
  }

  double E3At(int n) const { const double v = E3Raw(n); return mEnv3Invert ? 1.0 - v : v; }

  // Env 3 as the slots read it: the level of this sample plus the fade of a live change of its times, inverted last.
  double E3FixAt(int n) const
  {
    double v = E3Raw(n);
    if (mEnvFixLeft > 0) v += mE3Fix * mEnvFixLeft / mEnvFixLen;
    return mEnv3Invert ? 1.0 - v : v;
  }

private:

  // --- Analog drift. It has its own random generator, so the noise source and the LFOs are unaffected. ---
  static constexpr double kDriftCents = 12.0;        // largest pitch offset of an oscillator at full drift
  static constexpr double kDriftCutCents = 300.0;    // largest cutoff offset of a note at full drift

  void SeedDrift()
  {
    static std::atomic<unsigned> count{0};
    mDriftState = 0x2545F491u + 0x9E3779B9u * count.fetch_add(1);
    if (mDriftState == 0) mDriftState = 1;
    static std::atomic<unsigned> count3{0};   // own stream for the osc 3 walk: keeps the walks of osc 1/2 bit-identical to before
    mDriftState3 = 0x6C078965u + 0xBB67AE85u * count3.fetch_add(1);
    if (mDriftState3 == 0) mDriftState3 = 1;
  }
  double DriftRandom()
  {
    mDriftState ^= mDriftState << 13; mDriftState ^= mDriftState >> 17; mDriftState ^= mDriftState << 5;
    return (static_cast<double>(mDriftState) / 2147483648.0) - 1.0;
  }
  double DriftRandom3()
  {
    mDriftState3 ^= mDriftState3 << 13; mDriftState3 ^= mDriftState3 >> 17; mDriftState3 ^= mDriftState3 << 5;
    return (static_cast<double>(mDriftState3) / 2147483648.0) - 1.0;
  }
  // Per note: takes over the amount, scatters the cutoff. The oscillators have wandered on during the pause before it.
  void SetupDrift(double amount, long long pause, double sr)
  {
    const bool wasOff = mDrift <= 0.0;
    mDrift = Clamp01(amount);
    mDriftScatter = 1.0;
    if (mDrift <= 0.0) { mDriftMul1 = mDriftMul2 = mDriftMul3 = 1.0; return; }
    if (wasOff) for (int i = 0; i < 3; ++i) { mDriftNow[i] = mDriftAim[i] = i == 2 ? DriftRandom3() : DriftRandom(); mDriftHold[i] = 0; }
    mDriftK = 1.0 - std::exp(-8.0 / (0.6 * sr));     // stepped every 8th sample, time constant 0.6 s
    mDriftScatter = Pow2(mDrift * kDriftCutCents * DriftRandom() / 1200.0);
    mKeyVelMul *= mDriftScatter;
    // A few seconds of walking are enough to forget where it stood; longer pauses need not be replayed.
    for (long long n = std::min(pause, static_cast<long long>(3.0 * sr)) / 8; n > 0; --n) StepDrift();
    StepDrift();
  }
  // Slow random walk of the oscillators: a new aim every 0.7..1.2 s, approached smoothly. Walks 0/1 keep their exact
  // random sequence (bit-identical to before osc 3 existed); walk 2 drives osc 3 on its own stream (OQ9 "eigener Drift").
  void StepDrift()
  {
    for (int i = 0; i < 3; ++i)
    {
      if ((mDriftHold[i] -= 8) <= 0)
      {
        mDriftAim[i] = i == 2 ? DriftRandom3() : DriftRandom();
        mDriftHold[i] = static_cast<int>(mSampleRate * (0.7 + 0.5 * (i == 2 ? DriftRandom3() : DriftRandom())));
      }
      mDriftNow[i] += (mDriftAim[i] - mDriftNow[i]) * mDriftK;
    }
    mDriftMul1 = Pow2(mDrift * kDriftCents * mDriftNow[0] / 1200.0);
    mDriftMul2 = Pow2(mDrift * kDriftCents * mDriftNow[1] / 1200.0);
    mDriftMul3 = Pow2(mDrift * kDriftCents * mDriftNow[2] / 1200.0);
  }

  static void Approach(double& value, double target, double k)
  {
    value += (target - value) * k;
    if (std::fabs(target - value) < 1e-5) value = target;
  }
  // Pitch factor of bend and vibrato for the next sample.
  double ControllerPitch()
  {
    const double k = 1.0 / (0.005 * mSampleRate);   // about 5 ms: no steps from the 7-bit controllers
    Approach(mBend, mBendTarget, k);
    Approach(mWheel, mWheelTarget, k);
    double semi = mBend;
    if (mWheel > 0.0 && !mWheelAssigned && mWheelVib)
    {
      mVibPhase += kVibratoHz / mSampleRate; if (mVibPhase >= 1.0) mVibPhase -= 1.0;
      semi += kVibratoSemi * mWheel * std::sin(2.0 * kPi * mVibPhase);
    }
    return Pow2(semi / 12.0);
  }

  // --- Live changes of a sounding note. Continuous values glide to their new setting, envelope jumps are faded out over
  // kEnvFixMs, and a change of a switch or selector dips the voice for 2 x kSwapMs. ---
  struct Shape   // the switches and selectors that cannot change without a jump
  {
    int v[50] = {};
    bool operator!=(const Shape& o) const { for (int i = 0; i < 50; ++i) if (v[i] != o.v[i]) return true; return false; }
  };
  static Shape ShapeOf(const SynthParams& p)
  {
    return { { p.osc1Wave, p.osc2Wave, p.noiseType, p.oscSync, p.filterMode,
               p.filter2Mode, p.filter2Parallel, p.lfoOn, p.lfo2On, p.lfo3On, p.lfo1Shape, p.lfo2Shape, p.lfo3Shape,
               p.lfo1DestA * 32 + p.lfo1DestB, p.lfo2DestA * 32 + p.lfo2DestB, p.lfo3DestA * 32 + p.lfo3DestB, p.ringFollow,   // base above the largest target value, so the pair stays unique
               static_cast<int>(p.lfo4On), p.lfo4Shape, p.lfo4DestA * 32 + p.lfo4DestB,
               static_cast<int>(p.osc3On), static_cast<int>(p.osc3Wave), p.osc3Octave,
               p.osc1Octave, p.osc2Octave, static_cast<int>(p.osc3LowMode), static_cast<int>(p.osc3ModTrack),
               static_cast<int>(p.osc1On), static_cast<int>(p.osc2On),
               p.osc1Semi, p.osc2Semi, p.osc3Semi,   // the pitch of each oscillator is a selector like its octave
               p.osc1WtSet, p.osc2WtSet, p.osc3WtSet,   // the table selection of each oscillator is a selector
               static_cast<int>(p.osc3Sync),
               static_cast<int>(p.osc1LowMode), static_cast<int>(p.osc2LowMode), static_cast<int>(p.osc1ModTrack), static_cast<int>(p.osc2ModTrack),
               static_cast<int>(p.osc1Kbd), static_cast<int>(p.osc2Kbd), static_cast<int>(p.osc3Kbd),
               static_cast<int>(p.osc3ModPitch > 0.0),
               static_cast<int>(p.env3Invert), p.env3DestA * 32 + p.env3DestB,   // Env 3: its switch and its two targets
               static_cast<int>(p.filter2MorphOn), static_cast<int>(p.ringOsc), p.unisonInterval,
               static_cast<int>(UsesFm2(p)) } };   // osc 3 starts to run when it becomes an FM source   // the filter-2 morph switch dips like the other selectors
  }

  void TakeLive()
  {
    const SynthParams& p = TakeParams();
    if (mTakenVersion == mSeenVersion) return;   // the UI thread is writing: next block
    mSeenVersion = mTakenVersion;
    if (ShapeOf(p) != mShape)
    {
      if (mSwapLeft <= 0 || !mSwapDown)
      {
        mSwapLen = std::max(1, MsToSamples(kSwapMs, mSampleRate));
        mSwapLeft = mSwapLeft > 0 ? mSwapLen - mSwapLeft + 1 : mSwapLen;
        mSwapDown = true;
      }
    }
    ApplyLive(p);
  }

  // Gain of the dip for the next sample; at its bottom the new switches are taken over.
  double StepSwap()
  {
    --mSwapLeft;
    const double t = (double)mSwapLeft / mSwapLen, x = t * t * (3.0 - 2.0 * t);
    if (!mSwapDown) return 1.0 - x;
    if (mSwapLeft == 0)
    {
      ApplyShape(mAudioParams);
      mSwapDown = false;
      mSwapLeft = mSwapLen;
    }
    return x;
  }

  void ApplyShape(const SynthParams& p)
  {
    mShape = ShapeOf(p);
    mOsc1Oct = p.osc1Octave < -4 ? -4 : (p.osc1Octave > 4 ? 4 : p.osc1Octave);
    mOsc1Semi = p.osc1Semi < -12 ? -12 : (p.osc1Semi > 12 ? 12 : p.osc1Semi);   // at the bottom of the dip like the octave
    mOsc1Ratio = std::pow(2.0, (double)mOsc1Oct + mOsc1Semi / 12.0 + mOsc1FineCents / 1200.0 + mOsc1DetuneCents / 1200.0);
    mOsc2Oct = p.osc2Octave < -4 ? -4 : (p.osc2Octave > 4 ? 4 : p.osc2Octave);
    mOsc2Semi = p.osc2Semi < -12 ? -12 : (p.osc2Semi > 12 ? 12 : p.osc2Semi);
    mOsc2Ratio = std::pow(2.0, (double)mOsc2Oct + mOsc2Semi / 12.0 + mOsc2FineCents / 1200.0 + mDetuneCents / 1200.0);
    SetOriginalFactors(mDetuneCents);
    mOsc3On = p.osc3On;
    mOsc3Run = p.osc3On || p.osc3ModFilter > 0.0 || p.osc3ModPitch > 0.0 || UsesFm2(p);   // a modulator runs even with the oscillator switched off
    mFm2Src = UsesFm2(p);
    mOsc3Oct = p.osc3Octave < -4 ? -4 : (p.osc3Octave > 4 ? 4 : p.osc3Octave);
    mOsc3Semi = p.osc3Semi < -12 ? -12 : (p.osc3Semi > 12 ? 12 : p.osc3Semi);
    mOsc3Ratio = std::pow(2.0, (double)mOsc3Oct + mOsc3Semi / 12.0 + mOsc3FineCents / 1200.0 + mOsc3DetuneCents / 1200.0);   // fine and detune are the ramped members, as for osc 2
    mOsc1On = p.osc1On; mOsc2On = p.osc2On;   // at the bottom of the swap dip like the other switches
    mOsc3LowMode = p.osc3LowMode;   // applied at the bottom of the swap dip like the other routing switches
    mOsc3ModTrack = p.osc3ModTrack;
    mOsc1LowMode = p.osc1LowMode; mOsc2LowMode = p.osc2LowMode; mOsc1ModTrack = p.osc1ModTrack; mOsc2ModTrack = p.osc2ModTrack;
    mKbd1 = p.osc1Kbd; mKbd2 = p.osc2Kbd; mKbd3 = p.osc3Kbd;   // the tables follow in RebuildOscillators
    mWheelDepth = p.wheelDepth < 0.0 ? 0.0 : (p.wheelDepth > 1.0 ? 1.0 : p.wheelDepth);
    mRampAmp1 = RampAmp(p.osc1Wave); mRampAmp2 = RampAmp(p.osc2Wave); mRampAmp3 = RampAmp(p.osc3Wave);
    mW2Saw = (p.osc2Wave == kSaw); mW1Pulse = (p.osc1Wave == kPulse); mW2Pulse = (p.osc2Wave == kPulse); mW3Pulse = (p.osc3Wave == kPulse);
    mFmWave = OriginalFmWave(p.osc2Wave, p.osc2PulseWidth); mFm2Wave = OriginalFmWave(p.osc3Wave, p.osc3PulseWidth); mFm3Wave = OriginalFmWave(p.osc1Wave, p.osc1PulseWidth);
    mFix1 = FixedPulse(p.osc1Wave); mFix2 = FixedPulse(p.osc2Wave); mFix3 = FixedPulse(p.osc3Wave);
    mW1Wt = (p.osc1Wave == kWavetable); mW2Wt = (p.osc2Wave == kWavetable); mW3Wt = (p.osc3Wave == kWavetable);
    mNz1.Set(p.osc1Wave); mNz2.Set(p.osc2Wave); mNz3.Set(p.osc3Wave);
    TakeTextures(p);
    mGateOn = p.gateOn; mGateSteps = p.GateMask(); mGateRate = p.gateRate < 0 ? 0 : (p.gateRate > 3 ? 3 : p.gateRate); mGateLen = ClampGateLen(p.gateLength);
    mWtSet1 = ClampWtSet(p.osc1WtSet); mWtSet2 = ClampWtSet(p.osc2WtSet); mWtSet3 = ClampWtSet(p.osc3WtSet);   // each oscillator reads its own table
    mNoiseType = (p.noiseType >= 0 && p.noiseType <= 3) ? p.noiseType : 0;
    if (p.oscSync && !mSync) AlignForSync();
    mSync = p.oscSync;
    if (p.osc3Sync && !mSync3) AlignForSync3();
    mSync3 = p.osc3Sync;
    { const int fm = p.filterMode < 0 ? 0 : (p.filterMode > 12 ? 12 : p.filterMode); mFilterMode = BaseType(fm); mCutLimit = MeasuredType(fm); }
    mFilter.SetWideMode(mFilterMode == 4);
    mFilterR.SetWideMode(mFilterMode == 4);
    const int f2 = (p.filter2Mode >= 1 && p.filter2Mode <= 4) ? p.filter2Mode : 0;
    if (mF2Mode == 0 && f2 != 0) { mSvfL.Reset(); mSvfR.Reset(); }
    mF2Mode = f2;
    mF2Parallel = p.filter2Parallel;
    mF2MorphOn = p.filter2MorphOn;   // taken over at the bottom of the swap dip like the other switches
    mRingFollow = p.ringFollow;
    mRingOsc = p.ringOsc;
    mUniIv = ClampInterval(p.unisonInterval); mUniAlt = p.filterMode >= 9;
    for (int u = 0; u < mUni && mUni > 1; ++u) mUniRatio[u] = std::pow(2.0, (2.0 * u / (mUni - 1) - 1.0) * mUniDetNow / 1200.0) * IntervalRatio(u);
    mEnv3Invert = p.env3Invert;
    mLfoOn = p.lfoOn; mLfo2On = p.lfo2On; mLfo3On = p.lfo3On; mLfo4On = p.lfo4On;
    mLfo1Shape = p.lfo1Shape < 0 ? 0 : (p.lfo1Shape > 6 ? 6 : p.lfo1Shape);
    mLfo2Shape = p.lfo2Shape < 0 ? 0 : (p.lfo2Shape > 6 ? 6 : p.lfo2Shape);
    mLfo3Shape = p.lfo3Shape < 0 ? 0 : (p.lfo3Shape > 6 ? 6 : p.lfo3Shape);
    mLfo4Shape = p.lfo4Shape < 0 ? 0 : (p.lfo4Shape > 6 ? 6 : p.lfo4Shape);
    SetupSlots(p);
    RebuildOscillators();
    mCtlTick = 0;   // cutoff and targets are set before the next sample
  }

  // Puts a follower where it would be had it been synced since osc 1 last wrapped, so switching sync on brings no extra step.
  void AlignForSync() { AlignFollower(Inc2(), mOsc2Uni, mOsc2Phase, mPh2); }
  void AlignForSync3() { AlignFollower(Inc3(), mOsc3Uni, mOsc3Phase, mPh3); }
  void AlignFollower(double inc, bool uni, double& single, double* copies)
  {
    const double r = Inc1() > 0.0 ? inc / Inc1() : 1.0;
    single = Frac(mOsc1Phase * r);
    const bool fromSingle = mUni > 1 && uni && !mOsc1Uni;
    for (int u = 0; u < kMaxUnison; ++u) copies[u] = Frac(fromSingle ? mOsc1Phase * r * mUniRatio[u] : mPh1[u] * r);
  }

  void SetupSlots(const SynthParams& p)
  {
    mHasDest = false;
    SetCurves(p);
    SetControllers(p);
    SetSuper(p);
    mPitchModScale = p.pitchModRange < 0.0 ? 0.0 : (p.pitchModRange > 8.0 ? 8.0 : p.pitchModRange);   // C2: live path (ApplyLive), same as SetupP2
    SetSlot(0, p.lfo1DestA, p.lfo1AmtA); SetSlot(1, p.lfo1DestB, p.lfo1AmtB);
    SetSlot(2, p.lfo2DestA, p.lfo2AmtA); SetSlot(3, p.lfo2DestB, p.lfo2AmtB);
    SetSlot(4, p.lfo3DestA, p.lfo3AmtA); SetSlot(5, p.lfo3DestB, p.lfo3AmtB);
    SetSlot(6, p.lfo4DestA, p.lfo4AmtA); SetSlot(7, p.lfo4DestB, p.lfo4AmtB);
    SetSlot(8, p.env3DestA, p.env3AmtA); SetSlot(9, p.env3DestB, p.env3AmtB);
    if (!mHasDest) { for (double& m : mMod) m = 0.0; mPitch1Mul = mPitch2Mul = mPitch3Mul = 1.0; mAmpSlotMul = 1.0; }
  }

  // Increments at the fixed pitch (middle C, global transpose included, times the ratio of the oscillator): for an
  // oscillator with Kbd off and for a modulator with its tracking off.
  void UpdateModInc()
  {
    const double f = FixedHz();
    mFixedInc1 = std::min(0.49, f * mOsc1Ratio / mSampleRate);
    mFixedInc2 = std::min(kStep2Max, f * mOsc2Ratio / mSampleRate);
    mFixedInc3 = std::min(0.49, f * mOsc3Ratio / mSampleRate);
  }

  // Tables and increments of the sounding pitch (phases are kept).
  void RebuildOscillators()
  {
    const double sr = mSampleRate;
    mOsc1RingRatio = std::pow(2.0, (double)mOsc1Oct + mOsc1FineCents / 1200.0);   // ring follow carrier: octave + fine only (arch. 5.1)
    const WavetableBank& bank = WavetableBank::Get();
    mTab1 = bank.For(static_cast<Wave>(mShape.v[0]), HzOf(mKbd1) * mOsc1Ratio, sr);
    mTab2 = bank.For(static_cast<Wave>(mShape.v[1]), HzOf(mKbd2) * mOsc2Ratio, sr);
    mTabOsc3 = mOsc3Run ? bank.For(static_cast<Wave>(mShape.v[16]), HzOf(mKbd3) * mOsc3Ratio, sr) : nullptr;
    mWtLvl1 = WtBank::LevelFor(HzOf(mKbd1) * mOsc1Ratio, sr); mWtLvl2 = WtBank::LevelFor(HzOf(mKbd2) * mOsc2Ratio, sr);
    mWtLvl3 = mOsc3Run ? WtBank::LevelFor(HzOf(mKbd3) * mOsc3Ratio, sr) : 0;
    if (!mGliding)
    {
      mOsc1Inc = std::min(0.49, mFreq * mOsc1Ratio / sr);
      mOsc1RefInc = std::min(0.49, mFreq * mOsc1RingRatio / sr);   // ring follow carrier: octave + fine only (arch. 5.1)
      mOsc2Inc = std::min(kStep2Max, (mFreq * mOsc2Ratio) / sr);
      mOsc3Inc = mOsc3Run ? std::min(0.49, (mFreq * mOsc3Ratio) / sr) : 0.0;
    }
    BuildIntervalTables(static_cast<Wave>(mShape.v[0]), static_cast<Wave>(mShape.v[1]), static_cast<Wave>(mShape.v[16]));
    UpdateModInc();   // the osc 3 ratio may have changed (fine ramp, live switches)
  }

  static double ApHzOf(double hz) { return hz < 5.0 ? 5.0 : (hz > 12000.0 ? 12000.0 : hz); }
  static double ApFbOf(double fb) { return fb < -0.9 ? -0.9 : (fb > 0.9 ? 0.9 : fb); }

  // Low pass per oscillator: two biquads (Q 0.707) in series, 24 dB per octave, fixed in Hz. Knob 0..1 is 20 Hz..22 kHz
  // on a log scale, 1 = off. Slots 3..5 are the Doubles of osc 1..3 (same coefficients, own state - the filter is linear).
  struct LpState { double s[4] = {}; };
  void UpdateOscLp()
  {
    mLpAny = false;
    // the "Filters" modulation target moves every low-pass that is on, by the same octaves as the allpass
    const double sweep = mHasDest ? 4.0 * mMod[kDestFilters] / std::log2(1100.0) : 0.0;
    for (int k = 0; k < 3; ++k)
    {
      const bool on = mOscLp[k] < 0.999;
      mLpAny = mLpAny || on;
      const double v = mOscLp[k] + sweep;
      if (!on || (v == mLpSeen[k] && mSampleRate == mLpSr)) continue;
      mLpSeen[k] = v;
      // "LPF -24 dB" shape: two biquads, Q 0.855 at the knob frequency and Q 0.221 at 3.276 times that
      const double base = 20.0 * std::pow(1100.0, v);
      for (int n = 0; n < 2; ++n)
      {
        const double hz = std::min(base * (n ? 3.276 : 1.0), 0.45 * mSampleRate);
        const double w = 2.0 * kPi * hz / mSampleRate, c = std::cos(w), al = std::sin(w) / (2.0 * (n ? 0.221 : 0.855)), a0 = 1.0 + al;
        mLpB[k][n] = 0.5 * (1.0 - c) / a0; mLpA1[k][n] = -2.0 * c / a0; mLpA2[k][n] = (1.0 - al) / a0;
      }
    }
    mLpSr = mSampleRate;
  }
  double OscLp(int slot, int ch, double x)
  {
    const int k = slot >= 3 ? slot - 3 : slot;
    if (mOscLp[k] >= 0.999) return x;
    double* s = mLpState[slot][ch].s;
    for (int i = 0; i < 4; i += 2)
    {
      const int n = i / 2;
      const double y = mLpB[k][n] * x + s[i];
      s[i] = 2.0 * mLpB[k][n] * x - mLpA1[k][n] * y + s[i + 1];
      s[i + 1] = mLpB[k][n] * x - mLpA2[k][n] * y;
      x = y;
    }
    return x;
  }
  // adds the Double of oscillator k: read at its own pitch, filtered like the oscillator, then its phase moves on
  void AddDouble(int k, int set, double inc, double step, double lv, double panL, double panR, double& xL, double& xR)
  {
    const int level = WtBank::LevelFor(inc * mDblRatio[k] * mSampleRate, mSampleRate);
    const double d = OscLp(3 + k, 0, WtBank::Get().Read(set, level, mDblPos[k], mPhDbl[k]) * mDbl[k] * lv);
    xL += d * panL; xR += d * panR;
    mPhDbl[k] = Frac(mPhDbl[k] + step * mDblRatio[k]);
  }
  struct ApState { double in[4] = {}, out[4] = {}, loop = 0.0; };
  // y = A(x + fb * y[n-1]) with four first order sections H = (c + z^-1) / (1 + c z^-1); returns x and y mixed
  static double Allpass(double x, ApState& s, double c, double fb, double mix)
  {
    double v = x + fb * s.loop;
    for (int i = 0; i < 4; ++i)
    {
      const double y = c * (v - s.out[i]) + s.in[i];
      s.in[i] = v; s.out[i] = y; v = y;
    }
    if (std::fabs(v) < 1e-18) v = 0.0;   // no denormals in a silent tail
    s.loop = v;
    return x + mix * (v - x);
  }

  // Own shaper curve over the input -1..1; without points a straight line. The shaper reads it oversampled and through its
  // antiderivative (mean of the curve between two samples), which keeps the aliasing of hard edges down.
  void SetShapeCurve(const LfoCurve& c)
  {
    constexpr double h = 2.0 / kLfoTabN;
    for (int i = 0; i <= kLfoTabN; ++i) mShapeTab[i] = c.on ? c.tab[i] : static_cast<float>(-1.0 + i * h);
    mShapeInt[0] = 0.0;
    for (int i = 0; i < kLfoTabN; ++i) mShapeInt[i + 1] = mShapeInt[i] + 0.5 * h * (mShapeTab[i] + mShapeTab[i + 1]);
  }
  double OwnShape(double u) const
  {
    const double f = (Clamp01(0.5 * (u + 1.0))) * kLfoTabN;
    const int i = std::min(static_cast<int>(f), kLfoTabN - 1);
    return mShapeTab[i] + (mShapeTab[i + 1] - mShapeTab[i]) * (f - i);
  }

  double OwnIntegral(double u) const
  {
    if (u <= -1.0) return (u + 1.0) * mShapeTab[0];
    if (u >= 1.0) return mShapeInt[kLfoTabN] + (u - 1.0) * mShapeTab[kLfoTabN];
    constexpr double h = 2.0 / kLfoTabN;
    const double f = 0.5 * (u + 1.0) * kLfoTabN;
    const int i = std::min(static_cast<int>(f), kLfoTabN - 1);
    const double t = f - i;
    return mShapeInt[i] + h * t * (mShapeTab[i] + 0.5 * t * (mShapeTab[i + 1] - mShapeTab[i]));
  }
  double ShapeOwn(double u, double& last) const
  {
    const double du = u - last;
    // only what differs from a straight line is averaged: the line itself passes unchanged, without a high cut
    const double y = std::fabs(du) < 1e-5 ? OwnShape(0.5 * (u + last)) : (OwnIntegral(u) - OwnIntegral(last)) / du + 0.5 * du;
    last = u;
    return y;
  }
  void Ramp(double& value, double target)
  {
    int i = 0;
    while (i < mRampCount && mRamps[i].value != &value) ++i;
    if (i == mRampCount)
    {
      if (value == target) return;   // already there: no slot needed
      ++mRampNeeded;
      if (mRampCount >= kMaxRamps) return;   // dropped for lack of a slot: the test in new_dsp_test.cpp checks this never happens
      ++mRampCount; ++mRampAccepted;
    }
    mRamps[i] = { &value, target };
  }

  void StepRamps()
  {
    int n = 0;
    for (int i = 0; i < mRampCount; ++i)
    {
      Ramp1 r = mRamps[i];
      Approach(*r.value, r.target, kRampK);
      if (*r.value != r.target) mRamps[n++] = r;
    }
    mRampCount = n;
    if (n == 0) Derive();   // the last step: the derived values reach their targets too
  }

  // Values computed from the ramped ones.
  void Derive()
  {
    mKeyVelMul = mDriftScatter;
    mKeyVelMul *= KeyMul(mKeyTrackNow, mNoteMidi, mCutLimit);
    if (mVelCutNow != 0.0) mKeyVelMul *= VelMul(mVelCutNow, mVelocity, mVelAnchor);
    SetOriginalFactors(mDetuneCents);   // before any rebuild
    const double ratio = std::pow(2.0, (double)mOsc2Oct + mOsc2Semi / 12.0 + mOsc2FineCents / 1200.0 + mDetuneCents / 1200.0);
    if (ratio != mOsc2Ratio)
    {
      mOsc2Ratio = ratio;
      RebuildOscillators();
    }
    const double r1 = std::pow(2.0, (double)mOsc1Oct + mOsc1Semi / 12.0 + mOsc1FineCents / 1200.0 + mOsc1DetuneCents / 1200.0);   // osc 1 fine tuning and detune ramp live
    if (r1 != mOsc1Ratio) { mOsc1Ratio = r1; RebuildOscillators(); }
    const double r3 = std::pow(2.0, (double)mOsc3Oct + mOsc3Semi / 12.0 + mOsc3FineCents / 1200.0 + mOsc3DetuneCents / 1200.0);   // osc 3 fine tuning and detune ramp live
    if (mOsc3Run && r3 != mOsc3Ratio) { mOsc3Ratio = r3; RebuildOscillators(); }
    if (mUni > 1)
    {
      for (int u = 0; u < mUni; ++u)
      {
        const double pos = 2.0 * u / (mUni - 1) - 1.0;
        mUniRatio[u] = std::pow(2.0, pos * mUniDetNow / 1200.0) * IntervalRatio(u);
        UniPan(pos * mUniSpreadNow, mFilterMode >= 9, mUniGL[u], mUniGR[u]);
      }
    }
    if (mDrift <= 0.0) mDriftMul1 = mDriftMul2 = mDriftMul3 = 1.0;
  }

  void ApplyLive(const SynthParams& p)
  {
    const double sr = mSampleRate;
    mRampNeeded = 0; mRampAccepted = 0;   // what this call needed versus what it got
    // levels and tone
    Ramp(mOsc1Lvl, Clamp01(p.osc1Level)); Ramp(mOsc2Lvl, Clamp01(p.osc2Level));
    Ramp(mOsc3Lvl, Clamp01(p.osc3Level));
    Ramp(mRect1, Clamp01(p.osc1Rectify)); Ramp(mRect2, Clamp01(p.osc2Rectify)); Ramp(mRect3, Clamp01(p.osc3Rectify));
    Ramp(mSine, Clamp01(p.shape)); Ramp(mSinePhase, Clamp01(p.shapePhase));
    mShapeCurve = p.shapeCurve; mShapeMs = p.shapeMs; SetShapeCurve(p.shapeDraw);
    Ramp(mOscPan[0], ClampPan(p.osc1Pan)); Ramp(mOscPan[1], ClampPan(p.osc2Pan)); Ramp(mOscPan[2], ClampPan(p.osc3Pan));
    Ramp(mApMix, Clamp01(p.apMix)); Ramp(mApHz, ApHzOf(p.apHz)); Ramp(mApFb, ApFbOf(p.apFb)); Ramp(mApTrack, Clamp01(p.apTrack));
    Ramp(mOscLp[0], Clamp01(p.osc1Lp)); Ramp(mOscLp[1], Clamp01(p.osc2Lp)); Ramp(mOscLp[2], Clamp01(p.osc3Lp));
    Ramp(mDbl[0], Clamp01(p.osc1Dbl)); mDblRatio[0] = DblRatioOf(p.osc1DblSemi); Ramp(mDblPos[0], Clamp01(p.osc1DblPos));
    Ramp(mDbl[1], Clamp01(p.osc2Dbl)); mDblRatio[1] = DblRatioOf(p.osc2DblSemi); Ramp(mDblPos[1], Clamp01(p.osc2DblPos));
    Ramp(mDbl[2], Clamp01(p.osc3Dbl)); mDblRatio[2] = DblRatioOf(p.osc3DblSemi); Ramp(mDblPos[2], Clamp01(p.osc3DblPos));
    Ramp(mSat1, Clamp01(p.osc1Sat)); Ramp(mSat2, Clamp01(p.osc2Sat)); Ramp(mSat3, Clamp01(p.osc3Sat));   // D5
    Ramp(mOsc3ModCents, Clamp01(p.osc3ModFilter) * kOsc3ModMaxCents);   // ramps like the LFO depths
    Ramp(mPm1, PitchModCents(p.osc1ModPitch)); Ramp(mPm2, PitchModCents(p.osc2ModPitch)); Ramp(mPm3, PitchModCents(p.osc3ModPitch));
    Ramp(mOsc1ModCents, Clamp01(p.osc1ModFilter) * kOsc3ModMaxCents); Ramp(mOsc2ModCents, Clamp01(p.osc2ModFilter) * kOsc3ModMaxCents);
    Ramp(mNoiseLvl, Clamp01(p.noiseLevel) * 0.5);
    // The width and depth of each oscillator ramp live; the rate is taken over directly.
    Ramp(mPulseW1, p.osc1PulseWidth < kMinPulseWidth ? kMinPulseWidth : (p.osc1PulseWidth > 0.995 ? 0.995 : p.osc1PulseWidth));
    Ramp(mPwmDepth1, p.osc1PwmDepth < 0.0 ? 0.0 : (p.osc1PwmDepth > 0.45 ? 0.45 : p.osc1PwmDepth));
    mPwmInc1 = std::min(0.49, std::max(0.0, p.osc1PwmRateHz) / sr);
    Ramp(mPulseW2, p.osc2PulseWidth < kMinPulseWidth ? kMinPulseWidth : (p.osc2PulseWidth > 0.995 ? 0.995 : p.osc2PulseWidth));
    Ramp(mPwmDepth2, p.osc2PwmDepth < 0.0 ? 0.0 : (p.osc2PwmDepth > 0.45 ? 0.45 : p.osc2PwmDepth));
    mPwmInc2 = std::min(0.49, std::max(0.0, p.osc2PwmRateHz) / sr);
    Ramp(mPulseW3, p.osc3PulseWidth < kMinPulseWidth ? kMinPulseWidth : (p.osc3PulseWidth > 0.995 ? 0.995 : p.osc3PulseWidth));
    Ramp(mPwmDepth3, p.osc3PwmDepth < 0.0 ? 0.0 : (p.osc3PwmDepth > 0.45 ? 0.45 : p.osc3PwmDepth));
    mPwmInc3 = std::min(0.49, std::max(0.0, p.osc3PwmRateHz) / sr);
    Ramp(mWt1Pos, Clamp01(p.osc1WtPos)); Ramp(mWt2Pos, Clamp01(p.osc2WtPos)); Ramp(mWt3Pos, Clamp01(p.osc3WtPos));
    Ramp(mDetuneCents, p.osc2DetuneCents);
    Ramp(mOsc1DetuneCents, p.osc1DetuneCents < -2400.0 ? -2400.0 : (p.osc1DetuneCents > 2400.0 ? 2400.0 : p.osc1DetuneCents));   // ramps live like the one of osc 2
    Ramp(mOsc1FineCents, p.osc1FineCents < -50.0 ? -50.0 : (p.osc1FineCents > 50.0 ? 50.0 : p.osc1FineCents));
    Ramp(mOsc2FineCents, p.osc2FineCents < -50.0 ? -50.0 : (p.osc2FineCents > 50.0 ? 50.0 : p.osc2FineCents));
    Ramp(mOsc3FineCents, p.osc3FineCents < -50.0 ? -50.0 : (p.osc3FineCents > 50.0 ? 50.0 : p.osc3FineCents));
    Ramp(mOsc3DetuneCents, p.osc3DetuneCents < -2400.0 ? -2400.0 : (p.osc3DetuneCents > 2400.0 ? 2400.0 : p.osc3DetuneCents));   // D3.3
    Ramp(mUniDetNow, p.unisonDetuneCents < 0.0 ? 0.0 : p.unisonDetuneCents);
    Ramp(mUniSpreadNow, ClampPan(p.unisonSpread));
    Ramp(mPan, ClampPan(p.pan));
    Ramp(mFmAmt, ClampFm(p.fm)); Ramp(mFm2Amt, Clamp01(p.fm2)); Ramp(mFm3Amt, Clamp01(p.fm3)); Ramp(mFmTrack, Clamp01(p.fmTrack));
    mSatK = SatK(p.sat); mSatPost = p.satPost; mSatOpen = p.cutoffHz >= kSatPerCopyHz;
    mOrigL.poles = mOrigR.poles = p.filterSlope / 6.0;
    mWheelVib = p.wheelVib; mCtlWideRate = p.ctlWideRate;
    // filters, ring modulator, drift
    mFEnvVel = VelEnvMul(p.velToFEnv, mVelocity);
    Ramp(mFEnvAmtSemi, p.fEnvAmtSemi * mFEnvVel);
    mVelAnchor = Clamp01(p.velCutAnchor);
    Ramp(mKeyTrackNow, ClampTrack(p.keyTrack)); Ramp(mVelCutNow, p.velToCutoffSemi);
    Ramp(mPressOct, p.aftertouchOct < 0.0 ? 0.0 : (p.aftertouchOct > 4.0 ? 4.0 : p.aftertouchOct));   // the aftertouch depth glides live like the other filter values
    mBendRange = p.bendRangeSemi < 0 ? 0 : (p.bendRangeSemi > 24 ? 24 : p.bendRangeSemi);   // whole semitones, taken over at once like the other selectors - no ramp slot
    mBendTarget = mBendWheel * mBendRange;
    Ramp(mF2Hz, p.filter2Hz < 30.0 ? 30.0 : (p.filter2Hz > 20000.0 ? 20000.0 : p.filter2Hz));
    Ramp(mF2Reso, Clamp01(p.filter2Reso)); Ramp(mF2Follow, Clamp01(p.filter2Follow));
    Ramp(mF2Morph, Clamp01(p.filter2Morph));   // the morph knob glides live like the resonance
    Ramp(mTrimAmt, Clamp01(p.resTrimAmt));   // the trim amount ramps like the other filter values
    // mixer clipper and dist are switches: taken over at once, not ramped
    mClipGain = ClipGainOf(p); mClipHigh = ClipHighOf(p); mClipLow = ClipLowOf(p);
    Ramp(mRingMix, Clamp01(p.ringMix));
    Ramp(mRingHz, (p.ringHz < 1.0 ? 1.0 : (p.ringHz > 5000.0 ? 5000.0 : p.ringHz)) * std::exp2(p.ringFineCents / 1200.0));
    if (mDrift <= 0.0 && p.drift > 0.0)
    {
      for (int i = 0; i < 3; ++i) { mDriftNow[i] = mDriftAim[i] = 0.0; mDriftHold[i] = 0; }
      mDriftK = 1.0 - std::exp(-8.0 / (0.6 * sr));
    }
    Ramp(mDrift, Clamp01(p.drift));
    // LFOs: the phases run on
    mLfoInc = p.lfoOn ? std::min(0.49, p.lfoRateHz / sr) : 0.0;
    mLfo2Inc = std::min(0.49, std::max(0.0, p.lfo2RateHz) / sr);
    mLfo3Inc = std::min(0.49, std::max(0.0, p.lfo3RateHz) / sr);
    mLfo4Inc = std::min(0.49, std::max(0.0, p.lfo4RateHz) / sr);
    mLfo1Beats = LfoBeatsOf(p.lfo1SyncDiv, p.lfo1BeatsExt); mLfo2Beats = LfoBeatsOf(p.lfo2SyncDiv, p.lfo2BeatsExt);   // B2
    mLfo3Beats = LfoBeatsOf(p.lfo3SyncDiv, p.lfo3BeatsExt);
    mLfo4Beats = LfoBeatsOf(p.lfo4SyncDiv, p.lfo4BeatsExt);
    mLfo1FadeN = MsToSamples(p.lfo1FadeInMs, sr); mLfo2FadeN = MsToSamples(p.lfo2FadeInMs, sr); mLfo3FadeN = MsToSamples(p.lfo3FadeInMs, sr); mLfo4FadeN = MsToSamples(p.lfo4FadeInMs, sr);
    // Quantized S&H: live like the other editor settings - no dip needed, the snap acts at the next control tick.
    mLfo1Quantize = p.lfo1Quantize; mLfo2Quantize = p.lfo2Quantize;
    mScaleRoot = p.scaleRoot < 0 ? 0 : (p.scaleRoot > 11 ? 11 : p.scaleRoot);
    mScaleType = p.scaleType < 0 ? 0 : (p.scaleType > 4 ? 4 : p.scaleType);
    Ramp(mLfoCents, p.lfoOn ? p.lfoCents : 0.0);
    Ramp(mLfo1Pitch, p.lfo1PitchCents); Ramp(mLfo1Amp, Clamp01(p.lfo1AmpDepth)); Ramp(mLfo1Pwm, p.lfo1PwmDepth);
    Ramp(mLfo2Cut, p.lfo2CutoffCents); Ramp(mLfo2Pitch, p.lfo2PitchCents); Ramp(mLfo2Amp, Clamp01(p.lfo2AmpDepth)); Ramp(mLfo2Pwm, p.lfo2PwmDepth);
    LiveLfoMod(mMod1, p.lfo1Trig, p.lfo1DelayMs, p.lfo1Smooth, p.lfo1Phase, p.lfo1Curve);
    LiveLfoMod(mMod2, p.lfo2Trig, p.lfo2DelayMs, p.lfo2Smooth, p.lfo2Phase, p.lfo2Curve);
    LiveLfoMod(mMod3, p.lfo3Trig, p.lfo3DelayMs, p.lfo3Smooth, p.lfo3Phase, p.lfo3Curve);
    LiveLfoMod(mMod4, p.lfo4Trig, p.lfo4DelayMs, p.lfo4Smooth, p.lfo4Phase, p.lfo4Curve);
    if (!(ShapeOf(p) != mShape)) SetupSlots(p);   // amounts; new targets come with the dip
    LiveEnvelopes(p);
  }

  void LiveLfoMod(LfoMod& m, int trig, double delayMs, double smooth, double phaseOffset, const LfoCurve& curve)
  {
    m.trig = (trig == kLfoRetrig || trig == kLfoEnvelope) ? trig : kLfoFree;
    m.delayN = MsToSamples(delayMs, mSampleRate);
    const double s = Clamp01(smooth);
    m.smoothK = s > 0.0 ? 1.0 - std::exp(-1.0 / (0.5 * s * s * mSampleRate)) : 0.0;
    m.offset = Clamp01(phaseOffset);
    if (m.offset >= 1.0) m.offset = 0.0;
    m.curve = curve;
  }

  // Decay, sustain and release of a note that has not been released yet.
  void LiveEnvelopes(const SynthParams& p)
  {
    const int n = mSamplesSinceTrigger;
    if (n >= mDurSamples) return;
    const double sr = mSampleRate;
    const int dec = MsToSamples(p.aDecayMs, sr), fdec = MsToSamples(p.fEnvDecayMs, sr), e3dec = MsToSamples(p.env3DecayMs, sr);
    const int rel = std::max(1, MsToSamples(p.aReleaseMs, sr));
    const int frel = p.fEnvReleaseMs > 0.0 ? MsToSamples(p.fEnvReleaseMs, sr) : 0;
    const int e3rel = p.env3ReleaseMs > 0.0 ? MsToSamples(p.env3ReleaseMs, sr) : 0;
    const double sus = Clamp01(p.aSustain), fsus = Clamp01(p.fEnvSustain), e3sus = Clamp01(p.env3Sustain), e3lin = Clamp01(p.env3Linear);
    if (dec == mDecN && fdec == mFDecN && rel == mRelTailN && frel == mFRelN && sus == mAmpSustain && fsus == mFSustain
        && e3dec == mE3DecN && e3rel == mE3RelN && e3sus == mE3Sustain && e3lin == mE3Lin && (p.env3ReleaseMs > kEnv3RunOnMs) == mE3RunsOn) return;
    const double left = mEnvFixLeft > 0 ? (double)mEnvFixLeft / mEnvFixLen : 0.0;
    const double amp = AmpAt(n) + mAmpFix * left, fenv = FEnvAt(n) + mFEnvFix * left, e3 = E3Raw(n) + mE3Fix * left;
    mDecN = dec; mFDecN = fdec; mAmpSustain = sus; mFSustain = fsus; mFRelN = frel;
    mE3DecN = e3dec; mE3Sustain = e3sus; mE3RelN = e3rel; mE3Lin = e3lin; mE3RunsOn = p.env3ReleaseMs > kEnv3RunOnMs;
    mRelTailN = rel;
    mTotalSamples = mDurSamples + mRelTailN;
    mRelStartLevel = AmpHold(mDurSamples);
    mAmpFix = amp - AmpAt(n); mFEnvFix = fenv - FEnvAt(n); mE3Fix = e3 - E3Raw(n);
    mEnvFixLen = mEnvFixLeft = std::max(1, MsToSamples(kEnvFixMs, sr));
  }

  // Audio thread: the newest parameters if the UI thread is not writing them right now, else those of the last note.
  const SynthParams& TakeParams()
  {
    if (mParamMutex.try_lock())
    {
      mAudioParams = mParams;
      mTakenVersion = mVersion.load(std::memory_order_acquire);
      mParamMutex.unlock();
    }
    return mAudioParams;
  }

  // --- State ---
  mutable std::mutex mParamMutex;
  SynthParams mParams = DefaultSynthParams();        // written by SetParams()
  SynthParams mAudioParams = DefaultSynthParams();   // audio thread's own copy

  double mSampleRate = 44100.0;
  double mFreq = 440.0;
  int    mBaseMidi = 69;                 // base note of the current voice (Trigger sets it); pitch offset applied on top
  int    mPitchSemi = 0;                 // last-applied transpose (audio-thread owned)
  std::atomic<int> mDesiredPitchSemi{0}; // UI thread publishes via SetParams(); audio thread applies in Process()
  double mOsc1Ratio = 1.0;   // octave + pitch + fine + detune of osc 1 as one multiplicative factor on the note frequency
  int    mOsc1Oct = 0;
  int    mOsc1Semi = 0;      // pitch of osc 1 in whole semitones (-12..+12); a selector like its octave (swap dip)
  double mOsc1FineCents = 0.0;
  double mOsc1DetuneCents = 0.0;   // wide detuning of osc 1 in cents, ramps live like the one of osc 2
  double mOsc1RingRatio = 1.0;     // octave + fine of osc 1 only: the ring follow carrier ignores pitch and detune (arch. 5.1)
  double mOsc1RefInc = 0.0;        // increment of mOsc1RingRatio on mFreq, kept beside mOsc1Inc wherever it is computed
  double mOsc2Ratio = 1.0;   // octave + pitch + fine + detune of osc 2 as one multiplicative factor
  int    mOsc2Oct = 0;
  int    mOsc2Semi = 0;      // pitch of osc 2 in whole semitones (-12..+12)
  float  mInterval1 = 1.0f, mInterval2 = 1.0f;          // octave + pitch of the two, for the original types (SetOriginalFactors)
  double mFine1 = 1.0, mFine2 = 1.0, mFineBoth = 1.0;   // their fine tuning factors
  double mOsc2FineCents = 0.0;
  double mOsc1Inc = 0.0, mOsc2Inc = 0.0, mOsc3Inc = 0.0;
  double mOsc1Phase = 0.0, mOsc2Phase = 0.0, mOsc3Phase = 0.0;
  bool   mOsc1Uni = true, mOsc2Uni = true, mSync3 = false;   // unison participation of osc 1/2, sync of osc 3
  bool   mOsc3On = false, mOsc3Uni = true;   // osc 3: on/off and unison participation (latched per note like mUni)
  int    mOsc3Oct = 0;
  int    mOsc3Semi = 0;      // pitch of osc 3 in whole semitones (-12..+12); it moves the modulation source too
  double mOsc3FineCents = 0.0, mOsc3Ratio = 1.0;
  double mOsc3DetuneCents = 0.0;        // wide detune of osc 3 in cents (+/- two octaves), ramps live like the
                                        // detune of osc 2; it is part of mOsc3Ratio, so the modulation source moves too
  bool   mOsc1On = true, mOsc2On = true;   // osc 1 / osc 2 leave the mix when off; their phases keep running so
                                        // that osc sync still restarts osc 2 at every wrap of osc 1
  double mOsc1Lvl = 1.0, mOsc2Lvl = 1.0, mOsc3Lvl = 0.0;
  double mMoogVol = 5.0;
  double mRampAmp1 = 1.0, mRampAmp2 = 1.0, mRampAmp3 = 1.0;
  double mRect1 = 0.0, mRect2 = 0.0, mRect3 = 0.0;   // rectify amount per oscillator, 0 = clean
  SineShaper mSineOsL, mSineOsR;
  Oversampler4 mOwnOsL, mOwnOsR;
  double mSine = 0.0, mSinePhase = 0.0, mSineLastL = 0.0, mSineLastR = 0.0, mSineDcL = 0.0, mSineDcR = 0.0;   // sine shaper
  double mApMix = 0.0, mApHz = 100.0, mApFb = 0.5, mApTrack = 0.0, mApCoef = 0.0, mApCoefHz = -1.0;   // allpass
  double mDbl[3] = {}, mDblRatio[3] = { 1.0, 1.0, 1.0 }, mDblPos[3] = {}, mPhDbl[3] = {};   // the Double of each oscillator
  int mShapeCurve = 0;
  bool mShapeMs = false;
  double mShapeInt[kLfoTabN + 1] = {};
  float mShapeTab[kLfoTabN + 1] = {};   // the drawn shaper curve and its antiderivative
  double mOscPan[3] = {};
  ApState mApL, mApR;
  double mOscLp[3] = { 1.0, 1.0, 1.0 }, mLpSeen[3] = { -1.0, -1.0, -1.0 }, mLpSr = 0.0, mLpB[3][2] = {}, mLpA1[3][2] = {}, mLpA2[3][2] = {};
  bool mLpAny = false;
  LpState mLpState[6][2];
  double mSat1 = 0.0, mSat2 = 0.0, mSat3 = 0.0;      // saturation per oscillator, 0 = linear
  // Osc 3 as modulation source: low mode gates the audio mix only - the modulator keeps running. The modulator is
  // a dedicated voice read at control rate: tracking on clones the single-voice osc 3 (note, glide, pitch factors,
  // drift), off runs at a fixed pitch referenced to middle C plus the osc 3 octave/fine. Injection is level-independent;
  // an amount of 0 leaves every path untouched.
  bool   mOsc3LowMode = false, mOsc3ModTrack = true;
  double mOsc3ModCents = 0.0;              // modulation depth in cents (osc3ModFilter * kOsc3ModMaxCents)
  double mModPhase = 0.0;                  // own phase of the osc 3 modulator
  // the same for osc 1 and 2, the Kbd switches and the increments at the fixed pitch
  bool   mOsc1LowMode = false, mOsc2LowMode = false, mOsc1ModTrack = true, mOsc2ModTrack = true;
  bool   mKbd1 = true, mKbd2 = true, mKbd3 = true;
  double mOsc1ModCents = 0.0, mOsc2ModCents = 0.0, mModPhase1 = 0.0, mModPhase2 = 0.0, mPwCur1 = 0.5, mPwCur2 = 0.5;
  double mFixedInc1 = 0.0, mFixedInc2 = 0.0, mFixedInc3 = 0.0;
  // pitch modulation: depth per source in cents, factor on the increment of each oscillator
  double mPm1 = 0.0, mPm2 = 0.0, mPm3 = 0.0, mFm1 = 1.0, mFm2 = 1.0, mFm3 = 1.0;
  double mWheelDepth = 0.0;
  double mPwCur = 0.5;                     // pulse width of the last sample, for the control-rate modulator read
  static constexpr double kOsc3ModMaxCents = 2400.0;   // full amount = +/- two octaves of cutoff deflection (like LFO 1 depth)

  double mDrive = 1.8;
  double mResonance = 0.6;   // Moog ladder resonance (sings 0..1; >~1.2 self-osc)
  double mCutoff = 700.0;

  // Live-tunable parameters: UI thread writes in SetParams() (under mParamMutex), audio thread
  // reads lock-free in Process(). Turning Cutoff/Resonance/Drive changes running notes at once.
  std::atomic<double> mLiveCutoff{950.0};
  std::atomic<double> mLiveResonance{0.6};
  std::atomic<double> mLiveDrive{1.8};
  double mTrimRes = -1.0, mTrimVal = 1.0;   // cache of the resonance input trim (see ProcessStereo / Process)
  bool mOsc3Run = false;
  bool mEnvExp = false;
  double mEnvCurve = 0.0;   // 0 = classic envelope shapes, 1 = exponential shapes + VCA law
  bool mCutLimit = false;
  double mSign1 = 1.0, mSign2 = 1.0, mSign3 = 1.0;   // waveform polarity per oscillator
  double mClipRef = 0.208;
  double mCtlCutoff = 950.0, mPitchFactor = 1.0, mAmpFactor = 1.0;
  double mClipGain = 1.0, mClipHigh = 0.0, mClipLow = 0.0, mClipX1L = 0.0, mClipX1R = 0.0;   // mixer clipper
  double mTrimAmt = 1.0, mTrimAmtCache = -1.0;   // scale of that trim; both are the cache key
  MoogLadder mFilter{48000.0};   // real transistor-ladder VCF (Microtracker, Unlicense)

  double mFEnvAmtSemi = 10.0, mFEnvVel = 1.0;
  double mLfoCents = 55.0;
  double mLfoInc = 0.0;
  int mKeyElapsed = 0;
  double mLfoPhase = 0.0;

  double mPeak = 0.0;
  double mRelStartLevel = 0.0;   // level the release tail starts from (sustain for scheduled, current level for held)
  int mDurSamples = 0, mAttN = 0, mDecN = 0;
  int mRelTailN = 0;      // release tail BEYOND the note's event length (amp fades over this)
  int mTotalSamples = 0;  // voice lifetime = mDurSamples + mRelTailN
  static constexpr double kVibratoHz = 5.5, kVibratoSemi = 0.5;   // modulation wheel fully up: +/-50 cents
  static constexpr double kSlotCutoffCents = 6000.0;              // slot target Cutoff: amount 1.0 = +/-5 octaves; two slots span the whole knob
  static constexpr double kSlotVibratoCents = 1200.0;             // slot target Vibrato: amount 1.0 = +/-1 octave of raw cents, no pitch x5 factor
  // The width under modulation. The original types (imported sounds) swing as the original does: the modulation
  // counts in shares of the room left, up to 100 % above the set width and down to 0 below it (measured: the narrow
  // side runs from w (1 - k) to w + k (100 - w)). All others add it and stop at 5 and 95 %.
  double WidthOf(double pw, double set) const
  {
    if (mFilterMode >= 9 && mPwmDepth1 == 0.0 && mPwmDepth2 == 0.0 && mPwmDepth3 == 0.0)
    {
      const double m = (pw - set) / kSlotPwWidth;
      pw = set + m * (m > 0.0 ? 1.0 - set : set);
      return pw < kMinPulseWidth ? kMinPulseWidth : (pw > 0.995 ? 0.995 : pw);
    }
    return pw < 0.05 ? 0.05 : (pw > 0.95 ? 0.95 : pw);
  }
  static constexpr double kSlotPwWidth = 0.45;                    // slot target PW: amount 1.0 = +/-0.45 width, like the maximum of the fixed PWM depth
  static constexpr double kSlotWtPos = 1.0;                       // slot target WtPos: amount 1.0 = +/-1.0 of the morph position range, clamped to 0..1 in the read
  static constexpr double kControlSmooth8 = 0.036;                // per control step (8 samples), about 5 ms
  double mBendWheel = 0.0, mBend = 0.0, mBendTarget = 0.0, mWheel = 0.0, mWheelTarget = 0.0, mPress = 0.0, mPressTarget = 0.0, mVibPhase = 0.0;
  double mPressOct = 2.0;   // aftertouch depth in octaves (parameter aftertouchOct); ramps live, 0 switches the effect off
  int mBendRange = 2;       // pitch bend range in semitones (parameter bendRangeSemi); taken over per note and on live changes, 0 switches the bend off
  static constexpr double kSwapMs = 5.0, kEnvFixMs = 15.0;
  static constexpr double kRampK = 0.0045;   // per sample, about 5 ms
  static constexpr double kCutK = 0.03;     // cutoff: under 1 ms, so a filter sweep follows closely
  double mCutNow = 950.0, mResNow = 0.6, mDriveNow = 1.8;   // the live values, approached smoothly
  // Must hold every ramp target of ApplyLive at once (50), so that changing all parameters together on a
  // sounding note never drops a target.
  static constexpr int kMaxRamps = 68;
  struct Ramp1 { double* value = nullptr; double target = 0.0; };
  Ramp1 mRamps[kMaxRamps];
  int mRampCount = 0;
  int mRampNeeded = 0, mRampAccepted = 0;   // diagnostics of the last ApplyLive (see RampsNeededLast/RampsAcceptedLast)
  std::atomic<unsigned> mVersion{0};               // counts SetParams() calls
  unsigned mTakenVersion = 0, mSeenVersion = 0;    // audio thread: of mAudioParams / of the sounding note
  Shape mShape;
  int mSwapLeft = 0, mSwapLen = 1, mEnvFixLeft = 0, mEnvFixLen = 1;
  bool mSwapDown = false;
  double mAmpFix = 0.0, mFEnvFix = 0.0, mE3Fix = 0.0;
  double mE3Lin = 0.0;
  double mVelAnchor = 0.79;
  double mVelocity = 0.79, mDriftScatter = 1.0, mDetuneCents = 0.0, mKeyTrackNow = 0.0, mVelCutNow = 0.0, mUniDetNow = 0.0, mUniSpreadNow = 0.0;
  double mFmAmt = 0.0;   // linear FM amount of the knob
  LfoCurve mModCurve[kModCurves];
  FmMod mFmMod[3];   // FM, FM 2, FM 3 under LFO and Env 3
  double mFmWave = 1.0, mFm2Wave = 1.0, mFm3Wave = 1.0;   // strength of their modulator waves
  double mFmTrack = 1.0;
  bool mSatPost = false, mSatOpen = false;
  double mSatK = 0.0;
  double mFm2Amt = 0.0, mFm3Amt = 0.0;   // linear FM of osc 2 (from osc 3) and of osc 3 (from osc 1)
  struct DcState { double mean = 0.0, k = 1.0; };
  DcState mFmDc[3][kMaxUnison + 1];
  double mFmDcK = 0.0;
  bool mFm2Src = false;
  bool mRingOsc = false;
  double mPan = 0.0, mPanAt = 2.0, mPanL = 1.0, mPanR = 1.0;   // pan position and the gains computed for it
  int mNoteMidi = 60;
  static constexpr double kChokeMs = 3.0;
  int mChokeLeft = -1, mChokeLen = 1;   // Choke(): samples left of the fade (-1 = not choked)
  double mAttExp = 1.0;
  double mDrift = 0.0, mDriftK = 0.0, mDriftMul1 = 1.0, mDriftMul2 = 1.0, mDriftMul3 = 1.0;
  double mDriftNow[3] = {}, mDriftAim[3] = {};
  int mDriftHold[3] = {};
  unsigned mDriftState = 1, mDriftState3 = 1;   // walk 2 (osc 3) runs on its own stream
  double mAttStart = 0.0, mFStart = 0.0;   // amp / filter envelope level the attack starts from
  bool mPrimed = false;                    // the voice has played a note (before that there is nothing to carry on)
  bool mLfoRunsIdle = false;               // set by Trigger() from SynthParams::mono
  long long mIdleSamples = 0;              // silent samples not yet applied to the oscillator phases
  int mUniSeeded = 0;                      // unison copies that already have their start phase
  double mAmpSustain = 0.82;
  int mFAttN = 0, mFDecN = 0;
  double mFSustain = 0.0;

  const WaveTab* mTab1 = nullptr;   // wavetables from WavetableBank (no per-note building)
  const WaveTab* mTab2 = nullptr;
  const WaveTab* mTabOsc3 = nullptr;
  const WaveTab* mTab1i = nullptr; const WaveTab* mTab2i = nullptr; const WaveTab* mTab3i = nullptr;   // tables of the transposed unison copies
  int mWtLvl1i = 0, mWtLvl2i = 0, mWtLvl3i = 0, mUniIv = 0;
  bool mUniAlt = false;

  // --- Unison, pulse, noise, second filter, glide ---
  int    mUni = 1;
  double mPh1[kMaxUnison] = {}, mPh2[kMaxUnison] = {}, mPh3[kMaxUnison] = {};
  // Pan of a unison copy, x = -1..1. Our own filters keep the power constant; the original (imported sounds) only fades the
  // far side and leaves the near one as it is.
  static void UniPan(double x, bool orig, double& l, double& r)
  {
    if (orig) { l = x > 0.0 ? 1.0 - x : 1.0; r = x < 0.0 ? 1.0 + x : 1.0; return; }
    const double th = (x + 1.0) * kPi / 4.0;
    l = std::cos(th) * 1.41421356237;
    r = std::sin(th) * 1.41421356237;
  }
  double mUniRatio[kMaxUnison] = {1,1,1,1,1,1,1,1}, mUniGL[kMaxUnison] = {1,1,1,1,1,1,1,1}, mUniGR[kMaxUnison] = {1,1,1,1,1,1,1,1};
  double mUniNorm = 1.0;
  double mFix1 = 0.0, mFix2 = 0.0, mFix3 = 0.0;
  bool   mW2Saw = false;
  bool   mW1Pulse = false, mW2Pulse = false, mW3Pulse = false, mSync = false, mGliding = false;
  bool   mW1Wt = false, mW2Wt = false, mW3Wt = false, mF2Parallel = false, mF2MorphOn = false;
  int    mWtLvl1 = 0, mWtLvl2 = 0, mWtLvl3 = 0, mF2Mode = 0;
  double mWt1Pos = 0.0, mWt2Pos = 0.0, mWt3Pos = 0.0, mF2Hz = 1200.0, mF2Reso = 0.3, mF2Follow = 0.0, mF2Morph = 0.5;
  Svf    mSvfL, mSvfR, mMoog12L, mMoog12R;
  // Delay line matching the ladder's anti-alias filter delay for the parallel filter-2 branch (see render loop).
  double mF2CompL[16] = {}, mF2CompR[16] = {};
  int    mF2CompPos = 0;
  LinearLadder mMoog24L, mMoog24R;
  DiodeLadder mDiodeL, mDiodeR;
  OrigSvf mOrigL, mOrigR;
  double mMoog12Out = kMoog12Gain, mMoog24Out = kMoog12Gain;
  // Per-oscillator table selection (clamped to a valid set) and width, depth, rate and PWM clock.
  int    mWtSet1 = 0, mWtSet2 = 0, mWtSet3 = 0;
  double mPulseW1 = 0.5, mPulseW2 = 0.5, mPulseW3 = 0.5;
  double mPwmDepth1 = 0.0, mPwmDepth2 = 0.0, mPwmDepth3 = 0.0;
  double mPwmInc1 = 0.0, mPwmInc2 = 0.0, mPwmInc3 = 0.0;
  double mPwmPhase1 = 0.0, mPwmPhase2 = 0.0, mPwmPhase3 = 0.0;
  double mNoiseLvl = 0.0; unsigned mNoiseState = 0x9E3779B9u;
  double mTexPar[3][OscTexture::kPars] = {}; int mTexSeed[3] = {};   // wave "Texture"
  OscNoise::SyncReg mNzU2[kMaxUnison], mNzU3[kMaxUnison];
  OscNoise mNz1{0x2C1B3C6Du}, mNz2{0x297A2D39u}, mNz3{0x1B873593u};   // noise waves (white, pink) of each oscillator; its own generator state per oscillator
  int mNoiseType = 0; double mPink[2][7] = {}, mBrown[2] = {}, mCrackle[2] = {};
  int    mFilterMode = 0;
  double mKeyVelMul = 1.0;
  double mLogCur = 0.0, mLogTgt = 0.0, mGlideK = 0.0, mGlideStep = 0.0;
  double mGlideCurve = 0.0;   // 0 = exponential glide, 1 = linear in pitch
  bool   mSounded = false;    // the voice has been triggered before
  bool   mGlideLin = false;   // the constant-step part of the glide is on (glide curve > 0)
  unsigned mCtlTick = 0;   // control-rate counter (cutoff update every 8th sample)
  bool mLadderPaused = false;   // the ladders did not run for the last sample
  MoogLadder mFilterR{48000.0};   // right-channel filter (only used when unison is active)

  // --- Modulation ---
  LfoMod mMod1, mMod2, mMod3, mMod4;
  double mRingMix = 0.0, mRingHz = 220.0, mRingPhase = 0.0;
  bool   mRingFollow = true;
  bool   mHasDest = false;
  int    mCtlSrc[2] = { 0, 0 }, mCtlDest[2] = { 0, 0 };
  double mCtlAmt[2] = { 0.0, 0.0 };
  double mCtlExt[2] = { 0.0, 0.0 };
  bool   mSuper[3] = {};
  double mSupOff[3][8] = {}, mSupDrift[3][8] = {};
  bool   mCtlWideRate = false, mWheelVib = true, mWheelAssigned = false, mCtlDepth = false, mCtlRate = false;
  int    mSlotDest[10] = {};
  double mSlotAmt[10] = {}, mMod[kDestCount] = {}, mAmpSlotMul = 1.0, mPitch1Mul = 1.0, mPitch2Mul = 1.0, mPitch3Mul = 1.0;
  double mPitchModScale = 1.0;        // C2: factor for the three pitch targets - the octaves per unit amount, pitchModRange (default 1.0)
  std::atomic<double> mLiveBpm{120.0};
  // Gate steps (see SynthParams): clock position in beats, pattern, rate, length and the state of the gate envelope
  bool mGateOn = false, mGOpen = false; unsigned mGateSteps = 0xFFFFFFFFu, mGateRate = 2, mGN = 0, mGRelN = 0;
  int mGateLen = 32;   // pattern length in steps (1..32); the step position is the grid step mod this length
  double mGateBeat = 0.0, mGateNoteBeat = -1.0, mGLevel = 0.0, mGAttStart = 0.0, mGRelStart = 0.0;
  static constexpr double kGateGapSec = 0.0, kGateHoldSec = 0.0394;   // 50 % width about S/2 + 34 ms; the edges of the voice's envelope take ~5.5 ms off the width, so the gate itself is that much longer
  bool   mLfoOn = true, mLfo2On = false, mLfo3On = false, mLfo4On = false;
  int    mLfo1Shape = 0, mLfo2Shape = 0, mLfo3Shape = 0, mLfo4Shape = 0, mLfo1FadeN = 0, mLfo2FadeN = 0, mLfo3FadeN = 0, mLfo4FadeN = 0, mFRelN = 0;
  bool   mLfo1Quantize = false, mLfo2Quantize = false;      // snap the held S&H value to the scale on the pitch targets
  int    mScaleRoot = 0, mScaleType = 0, mScaleAnchorPc = 0;   // tonic pitch class, scale type and this note's pitch class (the grid anchor)
  // Env 3: its own ADSR breakpoints and switch, latched per note (see E3Hold/E3Raw).
  int    mE3AttN = 0, mE3DecN = 0, mE3RelN = 0;
  bool   mE3RunsOn = false;
  double mE3Sustain = 0.5, mE3Start = 0.0;
  bool   mEnv3Invert = false;
  // Time dilation of the decay stages from the LFO targets kDestAmpDecay / kDestFltDecay.
  // Recomputed once per block in Render() and at every Trigger(); 1.0 while no slot uses a decay target.
  double mDecS = 1.0, mFDecS = 1.0;
  bool   mDecAct = false, mFDecAct = false;
  double mLfo1Beats = 0.0, mLfo2Beats = 0.0, mLfo3Beats = 0.0, mLfo4Beats = 0.0, mLfo2Inc = 0.0, mLfo3Inc = 0.0, mLfo4Inc = 0.0, mLfo2Phase = 0.0, mLfo3Phase = 0.0, mLfo4Phase = 0.0, mLfo1Sh = 0.0, mLfo2Sh = 0.0, mLfo3Sh = 0.0, mLfo4Sh = 0.0;
  double mLfo1Pitch = 0.0, mLfo1Amp = 0.0, mLfo1Pwm = 0.0, mLfo2Cut = 0.0, mLfo2Pitch = 0.0, mLfo2Amp = 0.0, mLfo2Pwm = 0.0;

  int mSamplesSinceTrigger = -1;   // -1: idle
};

} // namespace bssgroover
