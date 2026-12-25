// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
#pragma once

// MIDI keyboard on the voice pool: held keys, sustain pedal, and in mono mode last-note priority with optional legato.
// Audio thread only; no allocations.

#include "BSSGrooverVoice.h"

#include <array>

namespace bssgroover {

class Keyboard
{
public:
  static constexpr int kMonoVoice = 0;
  static constexpr int kKeys = 132;   // MIDI 0..127 and the four keys above on the on-screen keyboard

  // Voices a polyphonic note may use, from the first one on.
  void SetLimit(int n) { mLimit = n < 1 ? 1 : n; }
  void Init(BSSGrooverVoice* voices, int count) { mVoices = voices; mCount = count; Clear(); }

  // lastMidi: previous note of the playing line (portamento), updated here.
  // autoGlide: the portamento applies only while another key is still down.
  void NoteOn(int midi, double vel, bool mono, bool legato, int& lastMidi, bool autoGlide = false)
  {
    if (midi < 0 || midi >= kKeys) return;
    const int from = autoGlide && mDown == 0 ? -1 : lastMidi;
    const bool tied = mono && legato && mDown > 0 && mVoice[midi] != kMonoVoice && Holds(kMonoVoice);
    Push(midi, vel);
    mPedalOnly[midi] = false;
    if (mono)
    {
      for (int i = 0; i < mCount; ++i) if (i != kMonoVoice) mVoices[i].Choke();
      mVoice.fill(-1);
      mVoice[midi] = kMonoVoice;
      if (tied) mVoices[kMonoVoice].MoveTo(midi, lastMidi);
      else mVoices[kMonoVoice].TriggerHeld(midi, vel, 1.0, from);
    }
    else
    {
      const int idx = Alloc(midi);
      mVoices[idx].TriggerHeld(midi, vel, 1.0, from);
      mVoice[midi] = idx;
    }
    lastMidi = midi;
  }

  void NoteOff(int midi, bool mono, bool legato, int& lastMidi)
  {
    if (midi < 0 || midi >= kKeys) return;
    Remove(midi);
    const int idx = mVoice[midi];
    if (idx < 0) return;
    // Mono: back to the key pressed last among those still down.
    if (mono && mDown > 0)
    {
      const int back = mStack[mDown - 1];
      mVoice[midi] = -1;
      mVoice[back] = idx;
      if (legato && mVoices[idx].IsActive()) mVoices[idx].MoveTo(back, midi);
      else mVoices[idx].TriggerHeld(back, mVel[back], 1.0, midi);
      lastMidi = back;
      return;
    }
    if (mPedal) { mPedalOnly[midi] = true; return; }
    mVoice[midi] = -1;
    mVoices[idx].Release();
  }

  void Sustain(bool down)
  {
    mPedal = down;
    if (down) return;
    for (int k = 0; k < kKeys; ++k)
      if (mPedalOnly[k])
      {
        mPedalOnly[k] = false;
        if (mVoice[k] >= 0) { mVoices[mVoice[k]].Release(); mVoice[k] = -1; }
      }
  }

  // All Notes Off: releases everything, pedal included.
  void AllOff()
  {
    for (int idx : mVoice) if (idx >= 0) mVoices[idx].Release();
    Clear();
  }

  // Another source (sequencer, preview) took over the mono voice: no key may release it any more.
  void Forget() { mVoice.fill(-1); mPedalOnly.fill(false); mDown = 0; }

  // Another source took over this voice.
  void Unhold(int idx)
  {
    for (int k = 0; k < kKeys; ++k)
      if (mVoice[k] == idx) { mVoice[k] = -1; mPedalOnly[k] = false; Remove(k); }
  }

  bool Holds(int idx) const { for (int v : mVoice) if (v == idx) return true; return false; }
  int VoiceOf(int midi) const { return midi < 0 || midi >= kKeys ? -1 : mVoice[midi]; }

private:
  void Clear() { Forget(); mPedal = false; }

  void Push(int midi, double vel)
  {
    Remove(midi);
    mStack[mDown++] = midi;
    mVel[midi] = vel;
  }

  void Remove(int midi)
  {
    int n = 0;
    for (int i = 0; i < mDown; ++i) if (mStack[i] != midi) mStack[n++] = mStack[i];
    mDown = n;
  }

  // Poly: the voice already playing this key, else an idle one, else the non-held voice closest to its natural end;
  // only as a last resort another held key.
  int Alloc(int midi)
  {
    const int same = mVoice[midi];
    if (same >= 0 && mVoices[same].IsActive()) return same;
    const int count = mLimit < mCount ? mLimit : mCount;
    for (int i = 0; i < count; ++i) if (!mVoices[i].IsActive()) return i;
    int idx = -1;
    for (int pass = 0; pass < 2 && idx < 0; ++pass)
    {
      double best = -1.0;
      for (int i = 0; i < count; ++i)
      {
        if (pass == 0 && Holds(i)) continue;
        const double p = mVoices[i].ProgressFrac();
        if (p > best) { best = p; idx = i; }
      }
    }
    Unhold(idx);
    return idx;
  }

  BSSGrooverVoice* mVoices = nullptr;
  int mLimit = 32, mCount = 0;
  std::array<int, kKeys> mVoice{};        // voice sounding for this key, -1 = none
  std::array<bool, kKeys> mPedalOnly{};   // key is up, the pedal keeps the note
  std::array<int, kKeys> mStack{};        // keys that are down, oldest first
  std::array<double, kKeys> mVel{};
  int mDown = 0;
  bool mPedal = false;
};

} // namespace bssgroover
