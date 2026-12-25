// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
#include "Scheduler.h"

#include <algorithm>
#include <cmath>

namespace bssgroover {

namespace {

// Modulo that is never negative.
double PositiveMod(double a, double n)
{
  double r = std::fmod(a, n);
  return r < 0.0 ? r + n : r;
}

// Appends all events of the looping sequence that fall into the block [blockStart, blockStart + nFrames) of samples, with
// their offsets. Every occurrence of an event has one integer sample position, so it belongs to exactly one block, also
// on a block boundary. secPerBeat = 60/bpm converts a note length into seconds.
void CollectDue(const Sequence& seq, long long blockStart, double samplesPerBeat, double secPerBeat, int nFrames,
                std::vector<DueEvent>& due)
{
  const double totalBeats = seq.totalBeats;
  if (totalBeats <= 1e-9 || nFrames <= 0 || samplesPerBeat <= 0.0) return;

  const long long blockEnd = blockStart + nFrames;
  const double loopSamples = totalBeats * samplesPerBeat;
  const long long first = static_cast<long long>(std::floor((blockStart - 1) / loopSamples));
  const long long last = static_cast<long long>(std::floor((blockEnd + 1) / loopSamples));

  for (long long loop = first; loop <= last; ++loop)
    for (const Event& ev : seq.events)   // sorted ascending by beatStart (contract of the UI payload)
    {
      if (ev.beatStart < 0.0 || ev.beatStart >= totalBeats) continue;
      const long long at = std::llround((loop * totalBeats + ev.beatStart) * samplesPerBeat);
      if (at >= blockEnd) break;
      if (at < blockStart) continue;

      DueEvent de;
      de.midi = ev.midi;
      de.vel = ev.vel;
      de.slide = ev.slide;
      de.sampleOffset = static_cast<int>(at - blockStart);
      de.durSec = std::max(0.02, ev.beatLen * secPerBeat);
      due.push_back(de);
    }
}

} // namespace

void KeepLowestPerOffset(std::vector<DueEvent>& due)
{
  size_t n = 0;
  for (size_t i = 0; i < due.size(); ++i)
  {
    if (n > 0 && due[n - 1].sampleOffset == due[i].sampleOffset)
    {
      if (due[i].midi < due[n - 1].midi) due[n - 1] = due[i];
    }
    else
      due[n++] = due[i];
  }
  due.resize(n);
}

// ---------------------------------------------------------------------------
// HostScheduler
// ---------------------------------------------------------------------------

void HostScheduler::SetSequence(Sequence seq)
{
  auto shared = std::make_shared<const Sequence>(std::move(seq));
  std::lock_guard<std::mutex> lock(mSeqMutex);
  // Keep a reference to the old one as long as the audio thread may still hold it, so it is never freed there.
  if (mSeq) mRetired.push_back(std::move(mSeq));
  mRetired.erase(std::remove_if(mRetired.begin(), mRetired.end(),
                                [](const std::shared_ptr<const Sequence>& p) { return p.use_count() == 1; }),
                 mRetired.end());
  mSeq = std::move(shared);
}

std::shared_ptr<const Sequence> HostScheduler::Snapshot() const
{
  std::lock_guard<std::mutex> lock(mSeqMutex);
  return mSeq;
}

std::vector<DueEvent> HostScheduler::Advance(double hostPpqPos, double bpm, bool transportIsPlaying,
                                             int nFrames, double sampleRate)
{
  std::vector<DueEvent> due;
  Advance(hostPpqPos, bpm, transportIsPlaying, nFrames, sampleRate, due);
  return due;
}

void HostScheduler::Advance(double hostPpqPos, double bpm, bool transportIsPlaying, int nFrames, double sampleRate,
                            std::vector<DueEvent>& due)
{
  if (mSeqMutex.try_lock())
  {
    mAudioSeq = mSeq;
    mSeqMutex.unlock();
  }

  // Stopped transport: nothing due (stateless design — no cursor to remember).
  if (!transportIsPlaying) return;
  if (bpm <= 0.0 || nFrames <= 0 || sampleRate <= 0.0) return;   // div-by-zero guards
  if (!mAudioSeq || mAudioSeq->events.empty() || mAudioSeq->totalBeats <= 1e-9) return;

  const double samplesPerBeat = sampleRate * 60.0 / bpm;

  CollectDue(*mAudioSeq, std::llround(hostPpqPos * samplesPerBeat), samplesPerBeat, 60.0 / bpm, nFrames, due);

  std::sort(due.begin(), due.end(),
            [](const DueEvent& a, const DueEvent& b) { return a.sampleOffset < b.sampleOffset; });
}

// ---------------------------------------------------------------------------
// FreeScheduler
// ---------------------------------------------------------------------------

void FreeScheduler::SetSequence(Sequence seq)
{
  {
    std::lock_guard<std::mutex> lock(mSeqMutex);
    std::swap(mSeq, seq);
  }
  // the old sequence is freed here, outside the lock the audio thread waits on
}

void FreeScheduler::Start(double bpm)
{
  std::lock_guard<std::mutex> lock(mSeqMutex);
  mBpm = bpm > 0.0 ? bpm : 120.0;
  mSamplePos = 0.0;
  mSamplesPerBeat = 0.0;
  mPlaying = true;
}

void FreeScheduler::SetBpm(double bpm)
{
  std::lock_guard<std::mutex> lock(mSeqMutex);
  mBpm = bpm > 0.0 ? bpm : 120.0;
}

bool FreeScheduler::CurrentBeatPosition(double sampleRate, double& beatOut, double& totalBeatsOut) const
{
  std::unique_lock<std::mutex> lock(mSeqMutex, std::try_to_lock);
  if (!lock.owns_lock()) return false;
  beatOut = -1.0;
  totalBeatsOut = 0.0;
  if (sampleRate <= 0.0 || !mPlaying || mSeq.totalBeats <= 1e-9) return true;

  const double bpm = mBpm > 0.0 ? mBpm : 120.0;
  // mSamplePos counts in the tempo of the last Advance()
  const double samplesPerBeat = mSamplesPerBeat > 0.0 ? mSamplesPerBeat : sampleRate * 60.0 / bpm;
  beatOut = PositiveMod(mSamplePos / samplesPerBeat, mSeq.totalBeats);
  totalBeatsOut = mSeq.totalBeats;
  return true;
}

void FreeScheduler::Stop()
{
  mPlaying = false;   // atomic, no lock: the audio thread calls this too
}

bool FreeScheduler::IsPlaying() const
{
  return mPlaying;
}

std::vector<DueEvent> FreeScheduler::Advance(int nFrames, double sampleRate)
{
  std::vector<DueEvent> due;
  Advance(nFrames, sampleRate, due);
  return due;
}

void FreeScheduler::Advance(int nFrames, double sampleRate, std::vector<DueEvent>& due)
{
  if (nFrames <= 0 || sampleRate <= 0.0) return;

  std::unique_lock<std::mutex> lock(mSeqMutex, std::try_to_lock);
  if (!lock.owns_lock())
  {
    if (mPlaying) mMissedFrames += nFrames;
    return;
  }
  const int missed = mMissedFrames;
  mMissedFrames = 0;
  if (!mPlaying) return;

  const double bpm = mBpm > 0.0 ? mBpm : 120.0;
  const double samplesPerBeat = sampleRate * 60.0 / bpm;
  // Tempo or sample rate changed: keep the musical position, not the sample count.
  if (mSamplesPerBeat > 0.0 && samplesPerBeat != mSamplesPerBeat) mSamplePos *= samplesPerBeat / mSamplesPerBeat;
  mSamplesPerBeat = samplesPerBeat;

  const size_t first = due.size();
  if (!mSeq.events.empty() && mSeq.totalBeats > 1e-9)
    CollectDue(mSeq, std::llround(mSamplePos), samplesPerBeat, 60.0 / bpm, missed + nFrames, due);
  for (size_t i = first; i < due.size(); ++i) due[i].sampleOffset = std::max(0, due[i].sampleOffset - missed);

  // Advance the cursor regardless (keeps time even with an empty sequence).
  mSamplePos += missed + nFrames;

  std::sort(due.begin(), due.end(),
            [](const DueEvent& a, const DueEvent& b) { return a.sampleOffset < b.sampleOffset; });
}

} // namespace bssgroover
