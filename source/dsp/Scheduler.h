// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
#pragma once

#include <atomic>
#include <memory>
#include <mutex>
#include <vector>

namespace bssgroover {

// One generated note, in quarter-note units (beats), as sent by the web UI.
struct Event
{
  int    midi = 0;
  int    vel = 100;      // MIDI velocity 1..127
  bool   slide = false;  // legato slide: pitch glides in from the previous note
  double beatStart = 0.0;
  double beatLen = 0.25; // note length in beats (envelope duration)
};

// A compiled sequence: events sorted ascending by beatStart, plus its total length.
struct Sequence
{
  std::vector<Event> events;
  double totalBeats = 0.0;
};

// One event due for triggering inside the current ProcessBlock call.
struct DueEvent
{
  int    midi = 0;
  int    vel = 100;
  bool   slide = false;
  int    sampleOffset = 0; // offset within this block (0..nFrames-1)
  double durSec = 0.25;    // envelope length in seconds
};

// Of all due events with the same sample offset keeps only the lowest note (mono mode: chords).
// Expects due sorted by sampleOffset.
void KeepLowestPerOffset(std::vector<DueEvent>& due);

// HostScheduler — real-time, host-transport-synced playback of a Sequence.
//
// Stateless: Advance() derives the current position from the host's PPQ
// position on every call.
// Host rewind / reposition is handled implicitly — there is no internal
// cursor. The sequence loops over [0, totalBeats]; while the host transport
// is stopped nothing is due.

class HostScheduler
{
public:
  // Replaces the sequence to play (UI thread). Only copies a shared_ptr under the lock.
  void SetSequence(Sequence seq);

  // Once per ProcessBlock, before any voice triggers: returns all events due at their
  // sample offsets within this block, sorted ascending. Empty when the transport is stopped.
  std::vector<DueEvent> Advance(double hostPpqPos, double bpm, bool transportIsPlaying,
                                int nFrames, double sampleRate);
  // Same for the audio thread: appends to due, never waits and allocates nothing within due's capacity.
  void Advance(double hostPpqPos, double bpm, bool transportIsPlaying, int nFrames, double sampleRate,
               std::vector<DueEvent>& due);

  // Audio thread: the sequence used by its last Advance() (may be null).
  const Sequence* AudioSequence() const { return mAudioSeq.get(); }

  // Current sequence (thread-safe snapshot) — used by the playhead reporter to know totalBeats.
  std::shared_ptr<const Sequence> Snapshot() const;

private:
  std::shared_ptr<const Sequence> mSeq;
  std::shared_ptr<const Sequence> mAudioSeq;                  // audio thread only
  std::vector<std::shared_ptr<const Sequence>> mRetired;      // replaced sequences, freed by the UI thread
  mutable std::mutex              mSeqMutex;
};

// FreeScheduler — free-running preview playback on the plugin's own clock
// (the UI's BPM knob), independent of the host transport. The cursor is a
// plain sample counter advanced by Advance(); Start() resets it to zero.

class FreeScheduler
{
public:
  void SetSequence(Sequence seq);
  void Start(double bpm);
  void Stop();
  bool IsPlaying() const;

  // Changes the tempo while the playback keeps its position.
  void SetBpm(double bpm);

  // Current loop position for the UI playhead: beat within [0, totalBeats) and the sequence
  // length (-1 / 0 when not playing or without a sequence). Never waits: returns false and leaves
  // the outputs alone while the UI thread holds the lock.
  bool CurrentBeatPosition(double sampleRate, double& beatOut, double& totalBeatsOut) const;

  // Once per ProcessBlock: returns the events due within this block (sorted ascending) and
  // advances the internal cursor by nFrames. Empty when not playing.
  std::vector<DueEvent> Advance(int nFrames, double sampleRate);
  // Same for the audio thread: appends to due and never waits. If the UI thread holds the lock, the block is
  // remembered and its events come out at the start of the next one.
  void Advance(int nFrames, double sampleRate, std::vector<DueEvent>& due);

private:
  int mMissedFrames = 0;   // audio thread only
  Sequence mSeq;
  mutable std::mutex mSeqMutex;
  double mBpm = 120.0;
  double mSamplePos = 0.0;   // position since Start() in samples of the current tempo
  double mSamplesPerBeat = 0.0;   // tempo mSamplePos counts in (0 = not advanced yet)
  std::atomic<bool> mPlaying{false};
};

} // namespace bssgroover
