// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
#pragma once

// Included by bare name: the include path points into the nlohmann folder.
#include "json.hpp"

#include "FxChain.h"

namespace bssgroover {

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
  p.phaserStages    = static_cast<int>(num("phaserStages", p.phaserStages));
  p.phaserCenterHz  = num("phaserCenterHz", p.phaserCenterHz);
  p.phaserSpread    = num("phaserSpread", p.phaserSpread);
  if (j.contains("phaserTri") && j["phaserTri"].is_boolean()) p.phaserTri = j["phaserTri"].get<bool>();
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
  p.delayRight  = std::min(22, std::max(0, static_cast<int>(num("delayRight", p.delayRight))));
  p.delayToneHz = num("delayToneHz", p.delayToneHz);
  p.chorusFeedback = num("chorusFeedback", p.chorusFeedback);
  p.chorusOn  = flag("chorusOn", p.chorusOn);
  p.phaserOn  = flag("phaserOn", p.phaserOn);
  p.flangerOn = flag("flangerOn", p.flangerOn);
  p.delayOn   = flag("delayOn", p.delayOn);
  p.revOn     = flag("revOn", p.revOn);
  p.distToneHz    = num("distToneHz", p.distToneHz);
  p.distLevelDb   = num("distLevelDb", p.distLevelDb);
  p.distMix       = num("distMix", p.distMix);
  p.distBits      = static_cast<int>(num("distBits", p.distBits));
  p.distHold      = static_cast<int>(num("distHold", p.distHold));
  p.ringOn        = flag("ringOn", p.ringOn);
  p.ringMix       = num("ringMix", p.ringMix);
  p.ringHz        = num("ringHz", p.ringHz);
  p.compOn       = flag("compOn", p.compOn);
  p.delaySpreadMs = num("delaySpreadMs", p.delaySpreadMs);
  p.delayLowCutHz = num("delayLowCutHz", p.delayLowCutHz);
  p.delayTap2Time = num("delayTap2Time", p.delayTap2Time);
  p.delayTap2Level = num("delayTap2Level", p.delayTap2Level);
  p.delayTap2Pan = num("delayTap2Pan", p.delayTap2Pan);
  p.delayTap3Time = num("delayTap3Time", p.delayTap3Time);
  p.delayTap3Level = num("delayTap3Level", p.delayTap3Level);
  p.delayTap3Pan = num("delayTap3Pan", p.delayTap3Pan);
  if (j.contains("delayStereo") && j["delayStereo"].is_boolean()) p.delayStereo = j["delayStereo"].get<bool>();
  if (j.contains("delayCross") && j["delayCross"].is_boolean()) p.delayCross = j["delayCross"].get<bool>();
  p.chorusDelayMs = num("chorusDelayMs", p.chorusDelayMs);
  p.chorusVoices  = static_cast<int>(num("chorusVoices", p.chorusVoices));
  p.distBoostDb  = num("distBoostDb", p.distBoostDb);
  p.distPeak     = num("distPeak", p.distPeak);
  p.distRefDb    = num("distRefDb", p.distRefDb);
  p.distLowCutHz = num("distLowCutHz", p.distLowCutHz);
  p.compAmount   = num("compAmount", p.compAmount);
  p.compAttackMs = num("compAttackMs", p.compAttackMs);
  p.compLevelDb  = num("compLevelDb", p.compLevelDb);
  p.eqOn      = flag("eqOn", p.eqOn);
  p.eqLevelDb = num("eqLevelDb", p.eqLevelDb);
  p.eqFreqHz  = num("eqFreqHz", p.eqFreqHz);
  p.eqQ       = num("eqQ", p.eqQ);
  p.eqTone    = num("eqTone", p.eqTone);
  p.fxOrder       = static_cast<int>(num("fxOrder", p.fxOrder));
  p.compReleaseMs = num("compReleaseMs", p.compReleaseMs);
  p.compMix       = num("compMix", p.compMix);
  p.compMulti     = flag("compMulti", p.compMulti);
  p.compLowDb     = num("compLowDb", p.compLowDb);
  p.compMidDb     = num("compMidDb", p.compMidDb);
  p.compHighDb    = num("compHighDb", p.compHighDb);
  p.compUp        = num("compUp", p.compUp);
  p.revModDepth   = num("revModDepth", p.revModDepth);
  p.revModRateHz  = num("revModRateHz", p.revModRateHz);
  p.revLowCutHz   = num("revLowCutHz", p.revLowCutHz);
  p.revHighCutHz  = num("revHighCutHz", p.revHighCutHz);
  p.revFreeze     = flag("revFreeze", p.revFreeze);
  p.chorusSync    = static_cast<int>(num("chorusSync", p.chorusSync));
  p.phaserSync    = static_cast<int>(num("phaserSync", p.phaserSync));
  p.flangerSync   = static_cast<int>(num("flangerSync", p.flangerSync));
  p.widthOn      = flag("widthOn", p.widthOn);
  p.width        = num("width", p.width);
  p.limOn        = flag("limOn", p.limOn);
  p.limCeilingDb = num("limCeilingDb", p.limCeilingDb);
  p.limAttackMs  = num("limAttackMs", p.limAttackMs);
  p.limReleaseMs = num("limReleaseMs", p.limReleaseMs);
  return true;
}

} // namespace bssgroover