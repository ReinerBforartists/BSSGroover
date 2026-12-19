// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
#pragma once

// Included by bare name: the include path points into the nlohmann folder.
#include "json.hpp"

#include "FxChain.h"

namespace bss {

// Maps a JSON object from the web UI onto FxParams. Key names are the FxParams field
// names (distAmount, delayTimeMs, delayFeedback, delayMix, revSize, revDamp, revMix).
// Missing keys or non-numeric values keep the current value of p — callers initialize
// with DefaultFxParams() and can send partial updates. Returns false if j is not a JSON
// object (p left untouched). Out-of-range values are clamped by FxChain::SetParams().
inline bool FxParamsFromJson(const nlohmann::json& j, FxParams& p)
{
  if (!j.is_object()) return false;

  auto num = [&j](const char* key, double fallback) -> double {
    if (j.contains(key) && j[key].is_number()) return j[key].get<double>();
    return fallback;
  };

  p.distAmount    = num("distAmount", p.distAmount);
  p.delayTimeMs   = num("delayTimeMs", p.delayTimeMs);
  p.delayFeedback = num("delayFeedback", p.delayFeedback);
  p.delayMix      = num("delayMix", p.delayMix);
  p.revSize       = num("revSize", p.revSize);
  p.revDamp       = num("revDamp", p.revDamp);
  p.revMix        = num("revMix", p.revMix);
  p.chorusMix     = num("chorusMix", p.chorusMix);
  p.chorusRateHz  = num("chorusRateHz", p.chorusRateHz);
  p.chorusDepthMs = num("chorusDepthMs", p.chorusDepthMs);
  p.delaySyncDiv  = static_cast<int>(num("delaySyncDiv", p.delaySyncDiv));
  p.delayPingPong = num("delayPingPong", p.delayPingPong);
  p.delayDamp     = num("delayDamp", p.delayDamp);
  p.revPreDelayMs = num("revPreDelayMs", p.revPreDelayMs);
  p.revWidth      = num("revWidth", p.revWidth);
  p.outGainDb     = num("outGainDb", p.outGainDb);
  p.distType        = static_cast<int>(num("distType", p.distType));
  p.phaserMix       = num("phaserMix", p.phaserMix);
  p.phaserRateHz    = num("phaserRateHz", p.phaserRateHz);
  p.phaserDepth     = num("phaserDepth", p.phaserDepth);
  p.phaserFeedback  = num("phaserFeedback", p.phaserFeedback);
  p.flangerMix      = num("flangerMix", p.flangerMix);
  p.flangerRateHz   = num("flangerRateHz", p.flangerRateHz);
  p.flangerDepthMs  = num("flangerDepthMs", p.flangerDepthMs);
  p.flangerFeedback = num("flangerFeedback", p.flangerFeedback);
  p.delayWowDepthMs    = num("delayWowDepthMs", p.delayWowDepthMs);
  p.delayWowRateHz     = num("delayWowRateHz", p.delayWowRateHz);
  p.delayFlutterDepthMs= num("delayFlutterDepthMs", p.delayFlutterDepthMs);
  p.delayFlutterRateHz = num("delayFlutterRateHz", p.delayFlutterRateHz);
  p.delaySaturate      = num("delaySaturate", p.delaySaturate);
  auto flag = [&j](const char* key, bool fallback) -> bool {
    if (j.contains(key) && j[key].is_boolean()) return j[key].get<bool>();
    return fallback;
  };
  p.distOn    = flag("distOn", p.distOn);
  p.delayFeed   = num("delayFeed", p.delayFeed);
  p.delayDouble = flag("delayDouble", p.delayDouble);
  p.delayToneHz = num("delayToneHz", p.delayToneHz);
  p.chorusFeedback = num("chorusFeedback", p.chorusFeedback);
  p.chorusOn  = flag("chorusOn", p.chorusOn);
  p.phaserOn  = flag("phaserOn", p.phaserOn);
  p.flangerOn = flag("flangerOn", p.flangerOn);
  p.delayOn   = flag("delayOn", p.delayOn);
  p.revOn     = flag("revOn", p.revOn);
  return true;
}

} // namespace bss