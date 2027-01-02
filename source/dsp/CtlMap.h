// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
#pragma once
// Controller assignments beyond the voice's own targets: a MIDI controller moves a sound parameter. The sound keeps
// its set values; the moved ones are computed on a copy. No allocation.
#include "HostParams.h"
#include <cstring>

namespace bssgroover {

struct CtlInput
{
  double wheel = 0.0, touch = 0.0, bend = 0.0;   // 0..1, bend -1..1
  double cc[128] = {};
};

inline double CtlSourceValue(int src, int cc, const CtlInput& in)
{
  switch (src)
  {
    case 1: return in.wheel;
    case 2: return in.touch;
    case 3: return in.bend;
    case 4: return in.cc[cc & 127];
    default: return 0.0;
  }
}

// Index of a parameter by its control id; -1 = none.
inline int CtlParamIndex(const char* id)
{
  if (std::strncmp(id, "synC1", 5) == 0 || std::strncmp(id, "synC2", 5) == 0) return -1;   // an assignment cannot move itself
  for (int i = 0; i < kNumHostParams; ++i)
    if (i != kHostGate && std::strcmp(kHostParams[i].id, id) == 0) return i;
  return -1;
}

// Applies the parameter assignments of cfg to s / f (copies of the set values). amount 1 at the full controller moves
// a parameter across its whole range. A controller at 0 changes nothing.
inline void CtlApply(const SynthParams& cfg, const CtlInput& in, SynthParams& s, FxParams& f)
{
  const int src[2] = { cfg.ctl1Src, cfg.ctl2Src }, cc[2] = { cfg.ctl1Cc, cfg.ctl2Cc }, dest[2] = { cfg.ctl1Dest, cfg.ctl2Dest }, par[2] = { cfg.ctl1Par, cfg.ctl2Par };
  const double amt[2] = { cfg.ctl1Amt, cfg.ctl2Amt };
  for (int c = 0; c < 2; ++c)
  {
    if (dest[c] != kCtlParameter || par[c] < 0 || par[c] >= kNumHostParams) continue;
    const double move = src[c] > 0 ? amt[c] * CtlShaped(cfg.modCurve[10 + c], src[c], CtlSourceValue(src[c], cc[c], in)) : 0.0;
    if (move == 0.0) continue;
    const HostParam& h = kHostParams[par[c]];
    double v = HostParamFrom(par[c], s, f) + move * (h.max - h.min);
    v = v < h.min ? h.min : (v > h.max ? h.max : v);
    if (h.kind != HostKind::Knob) v = static_cast<double>(static_cast<int>(v + (v < 0.0 ? -0.5 : 0.5)));
    ApplyHostParam(par[c], v, s, f);
  }
}

} // namespace bssgroover
