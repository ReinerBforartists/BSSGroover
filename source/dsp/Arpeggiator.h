// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
#pragma once

// Live arpeggiator in front of the Keyboard: it takes the played keys and the notes of the sequencer (which have a
// length of their own) and says when which note starts and ends.
// Audio thread only; no allocations.
//
// Notes are played by pitch, octave after octave: all held keys, then the same an octave up. The next note is the one
// after the note played last, so a key added or lifted joins or leaves the running cycle. The first note comes with
// the key press, not on the host's beat grid. Every note has the velocity of the first key.

#include <array>
#include <climits>
#include <cmath>
#include <cstdint>

namespace bssgroover {

class Arpeggiator
{
public:
  static constexpr int kKeys = 132;   // as Keyboard
  static constexpr int kBeats = 19;
  static constexpr int kLag = 16;     // samples the grid lags behind the first note
  enum Mode { kUpDown = 0, kUp, kDown, kRandom };

  // Length of note value i in quarter notes: 1/1, 1/2.., 1/2., 1/2, 1/4.., 1/4., 1/2T, 1/4, 1/8.., 1/8., 1/4T, 1/8,
  // 1/16., 1/8T, 1/16, 1/16T, 1/32, 1/32T, 1/64T.
  static double BeatLength(int i)
  {
    static const double kLen[kBeats] = { 4.0, 3.5, 3.0, 2.0, 1.75, 1.5, 4.0 / 3.0, 1.0, 0.875, 0.75, 2.0 / 3.0, 0.5,
                                         0.375, 1.0 / 3.0, 0.25, 1.0 / 6.0, 0.125, 1.0 / 12.0, 1.0 / 24.0 };
    return kLen[i < 0 ? 0 : (i >= kBeats ? kBeats - 1 : i)];
  }

  // gate: sounding share of a step, 0..1. A new note value counts from the next step on.
  void SetParams(int mode, int octaves, int beat, double gate, bool hold)
  {
    mMode = mode; mOctaves = octaves < 1 ? 1 : (octaves > 4 ? 4 : octaves); mBeat = beat;
    mGate = gate < 0.0 ? 0.0 : (gate > 1.0 ? 1.0 : gate);
    if (mHold != hold) { mHold = hold; DropLifted(); }
  }

  void Press(int midi, double vel)
  {
    if (midi < 0 || midi >= kKeys) return;
    const bool empty = mCount == 0;
    const bool replace = Latched() && mFingers == 0;   // the first key after all were lifted
    if (!mDown[midi]) { mDown[midi] = true; ++mFingers; }
    Update(midi);
    if (replace) DropKept();
    if (empty || (replace && mFingers == 1)) mVel = vel;
    if (empty) Start();
  }

  void Release(int midi)
  {
    if (midi < 0 || midi >= kKeys || !mDown[midi]) return;
    mDown[midi] = false; --mFingers;
    if (Latched()) mKept[midi] = true;
    Update(midi);
  }

  // A note of the sequencer: it takes part for beats quarter notes, and neither Hold nor the pedal keeps it. Notes that
  // end within slack quarter notes end before it joins: of notes that follow each other without a gap the next one
  // starts the run again, as with keys.
  void Play(int midi, double vel, double beats, double slack)
  {
    if (midi < 0 || midi >= kKeys || beats <= 0.0) return;
    for (int k = 0; k < kKeys; ++k)
      if (mLeft[k] > 0.0 && mLeft[k] <= slack) { mLeft[k] = 0.0; Update(k); }
    const bool empty = mCount == 0;
    mLeft[midi] = beats;
    Update(midi);
    if (empty) { mVel = vel; Start(); }
  }

  // The playback stopped: its notes leave.
  void DropTimed() { for (int k = 0; k < kKeys; ++k) if (mLeft[k] > 0.0) { mLeft[k] = 0.0; Update(k); } }

  // The sustain pedal holds the keys like the Hold switch.
  void Pedal(bool down) { if (mPedal != down) { mPedal = down; DropLifted(); } }

  // All keys gone; the sounding note ends with the next Run().
  void Stop()
  {
    mDown.fill(false); mKept.fill(false); mLeft.fill(0.0); mIn.fill(false);
    mFingers = mCount = 0; mPedal = false; mRunning = false;
  }

  // Stop, and forget the sounding note: whoever plays it has ended it already.
  void Reset() { Stop(); mSounding = -1; }

  // Quarter notes since the run began with the press of the first key.
  double SinceStart() const { return mSince; }

  // Samples until the next note starts or ends; 0 if something is due now, INT_MAX if nothing is to come.
  int SamplesToNext(double beatsPerSample) const
  {
    if (!mRunning) return mSounding >= 0 ? 0 : INT_MAX;
    double target = mStep;
    if (mSounding >= 0 && mOff < target) target = mOff;
    double wait = target - mTime;
    for (int k = 0; k < kKeys; ++k)
      if (mLeft[k] > 0.0 && mLeft[k] < wait) wait = mLeft[k];
    const double n = wait / beatsPerSample;
    return n <= 1e-6 ? 0 : static_cast<int>(std::ceil(n - 1e-6));
  }

  // Plays what is due: off(midi) ends a note, on(midi, velocity) starts one.
  template <class On, class Off>
  void Run(double beatsPerSample, On&& on, Off&& off)
  {
    const double eps = 1e-6 * beatsPerSample;
    for (int k = 0; k < kKeys; ++k)
      if (mLeft[k] > 0.0 && mLeft[k] <= eps) { mLeft[k] = 0.0; Update(k); }
    if (!mRunning) { End(off); return; }
    if (mSounding >= 0 && mTime >= mOff - eps) End(off);
    if (mTime < mStep - eps) return;
    End(off);
    mTime -= mStep;
    // The first note comes at once, the steps after it a few samples late, so that notes ending on a step are gone
    // before it, give or take rounding. A note that starts on a step while others sound counts from the next one, as
    // in Synth1.
    const bool first = mFresh;
    if (first) mTime -= kLag * beatsPerSample;
    for (int k = 0; k < kKeys; ++k)
      mWaits[k] = !first && mIn[k] && mAge[k] < 2.0 * kLag * beatsPerSample;
    mStep = BeatLength(mBeat);
    mOff = mStep * mGate;
    const int midi = Next();
    if (midi >= 0 && mGate > 0.0) { mSounding = midi; on(midi, mVel); }
  }

  void Advance(int samples, double beatsPerSample)
  {
    if (!mRunning) return;
    const double beats = samples * beatsPerSample;
    mTime += beats;
    mSince += beats;
    // never to zero here: Run() takes an ended note out
    for (double& age : mAge) age += beats;
    for (double& left : mLeft)
      if (left > 0.0) left = left > beats ? left - beats : 1e-12;
  }

private:
  bool Latched() const { return mHold || mPedal; }
  // a key takes part while a finger is on it, Hold or the pedal keeps it, or a note of the sequencer lasts
  void Update(int midi)
  {
    const bool in = mDown[midi] || mKept[midi] || mLeft[midi] > 0.0;
    if (in == mIn[midi]) return;
    mIn[midi] = in;
    mWaits[midi] = false;
    mAge[midi] = 0.0;
    if (in) ++mCount;
    else if (--mCount == 0) mRunning = false;
  }
  void Start() { mRunning = true; mFresh = true; mSince = 0.0; mTime = 0.0; mStep = 0.0; mDirUp = true; }
  void DropKept() { for (int k = 0; k < kKeys; ++k) if (mKept[k]) { mKept[k] = false; Update(k); } }
  void DropLifted() { if (!Latched()) DropKept(); }
  template <class Off> void End(Off&& off) { if (mSounding >= 0) { const int m = mSounding; mSounding = -1; off(m); } }

  // Every note has its place octave * 256 + key; the cycle runs along these places.
  int Next()
  {
    int lowest = INT_MAX, highest = -1, first = -1, above = INT_MAX, below = -1, count = 0;
    for (int o = 0; o < mOctaves; ++o)
      for (int k = 0; k < kKeys; ++k)
      {
        if (!mIn[k] || mWaits[k] || k + 12 * o >= kKeys) continue;
        const int at = o * 256 + k;
        ++count;
        if (at < lowest) lowest = at;
        if (at > highest) highest = at;
        if (o == 0) first = at;   // the highest key itself, where a falling run begins
        if (at > mAt && at < above) above = at;
        if (at < mAt && at > below) below = at;
      }
    if (count == 0) return -1;
    int at = lowest;
    if (mMode == kRandom)
    {
      mRandom ^= mRandom << 13; mRandom ^= mRandom >> 17; mRandom ^= mRandom << 5;
      int pick = static_cast<int>(mRandom % static_cast<uint32_t>(count));
      for (int o = 0; o < mOctaves; ++o)
        for (int k = 0; k < kKeys; ++k)
          if (mIn[k] && !mWaits[k] && k + 12 * o < kKeys && pick-- == 0) at = o * 256 + k;
    }
    else if (mMode == kDown) at = mFresh ? first : (below < 0 ? highest : below);
    else if (mMode == kUp) at = mFresh || above == INT_MAX ? lowest : above;
    else if (!mFresh)   // up and down, without playing the turning notes twice
    {
      if (mDirUp && above == INT_MAX) mDirUp = false;
      else if (!mDirUp && below < 0) mDirUp = true;
      at = mDirUp ? (above == INT_MAX ? lowest : above) : (below < 0 ? highest : below);
    }
    mFresh = false;
    mAt = at;
    return (at & 255) + 12 * (at >> 8);
  }

  std::array<bool, kKeys> mDown{};   // finger on the key
  std::array<bool, kKeys> mKept{};   // lifted, held by Hold or the pedal
  std::array<bool, kKeys> mIn{};     // key takes part in the arpeggio
  std::array<double, kKeys> mLeft{};  // quarter notes left of a sequencer note
  std::array<double, kKeys> mAge{};   // quarter notes since the key joined
  std::array<bool, kKeys> mWaits{};   // joined on this very step: not in it yet
  int mFingers = 0, mCount = 0;
  bool mHold = false, mPedal = false, mRunning = false, mFresh = true, mDirUp = true;
  int mMode = kUpDown, mOctaves = 1, mBeat = 14, mAt = 0, mSounding = -1;
  double mGate = 0.5, mVel = 1.0, mTime = 0.0, mStep = 0.0, mOff = 0.0;   // times in quarter notes since the step began
  double mSince = 0.0;
  uint32_t mRandom = 2463534242u;
};

} // namespace bssgroover
