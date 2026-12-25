// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
#pragma once

// The MIDI messages of one audio block, in the order of their sample positions. Audio thread only; no allocations.
// Msg needs a member mOffset (iPlug2: IMidiMsg).

#include <array>

namespace bssgroover {

template <class Msg, int N = 1024>
class MidiQueue
{
public:
  // Keeps messages of the same position in the order they came. Returns false when the queue is full.
  bool Add(const Msg& msg)
  {
    if (mCount >= N) return false;
    int i = mCount++;
    for (; i > 0 && mMsg[i - 1].mOffset > msg.mOffset; --i) mMsg[i] = mMsg[i - 1];
    mMsg[i] = msg;
    return true;
  }

  // Passes every message due at or before pos to handle().
  template <class Handle>
  void TakeUntil(int pos, Handle&& handle)
  {
    while (mNext < mCount && mMsg[mNext].mOffset <= pos) handle(mMsg[mNext++]);
  }

  // Position of the next message, or end if none comes before it.
  int NextOffset(int end) const { return mNext < mCount && mMsg[mNext].mOffset < end ? mMsg[mNext].mOffset : end; }

  // End of the block: messages positioned beyond it are handled now.
  template <class Handle>
  void Finish(Handle&& handle)
  {
    while (mNext < mCount) handle(mMsg[mNext++]);
    mNext = mCount = 0;
  }

private:
  std::array<Msg, N> mMsg{};
  int mCount = 0, mNext = 0;
};

} // namespace bssgroover
