// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
#pragma once

// Included by bare name: the include path points into the nlohmann folder.
#include "json.hpp"

#include <cmath>

#include "CtlMap.h"
#include "SynthParams.h"

namespace bss {

// Editor points [[x, y, m], ...] -> table. x 0..1 ascending, y -1..1, m = progress at the middle of the segment that starts
// at this point (0.5 = straight). An empty or invalid list switches the curve off.
inline void LfoCurveFromJson(const nlohmann::json& j, LfoCurve& c)
{
  c.on = false;
  if (!j.is_array() || j.size() < 2 || j.size() > 256) return;
  double x[256], y[256], e[256];
  const int n = static_cast<int>(j.size());
  for (int i = 0; i < n; ++i)
  {
    const auto& p = j[i];
    if (!p.is_array() || p.size() < 3 || !p[0].is_number() || !p[1].is_number() || !p[2].is_number()) return;
    x[i] = p[0].get<double>(); y[i] = p[1].get<double>();
    double m = p[2].get<double>();
    m = m < 0.01 ? 0.01 : (m > 0.99 ? 0.99 : m);
    e[i] = std::log(m) / std::log(0.5);
    y[i] = y[i] < -1.0 ? -1.0 : (y[i] > 1.0 ? 1.0 : y[i]);
    if (i > 0 && x[i] < x[i - 1]) return;
  }
  int s = 0;
  for (int k = 0; k <= kLfoTabN; ++k)
  {
    const double ph = static_cast<double>(k) / kLfoTabN;
    while (s < n - 2 && ph >= x[s + 1]) ++s;
    const double w = x[s + 1] - x[s];
    double t = w > 0.0 ? (ph - x[s]) / w : 1.0;
    t = t < 0.0 ? 0.0 : (t > 1.0 ? 1.0 : t);
    c.tab[k] = static_cast<float>(y[s] + (y[s + 1] - y[s]) * std::pow(t, e[s]));
  }
  c.on = true;
}

// Maps a JSON object from the web UI onto SynthParams.
//
// Key names are the SynthParams field names. Missing keys or non-numeric values
// keep the current value of p — so callers initialize with DefaultSynthParams() and can
// send partial updates. Returns false if j is not a JSON object (p left untouched).
inline bool SynthParamsFromJson(const nlohmann::json& j, SynthParams& p)
{
  if (!j.is_object()) return false;

  auto num = [&j](const char* key, double fallback) -> double {
    if (j.contains(key) && j[key].is_number()) return j[key].get<double>();
    return fallback;
  };

  // Waveforms: bss::Wave as integer, osc 1/2/3 0..10; out-of-range keeps current.
  auto wave = [&j](const char* key, int fallback) -> int {
    if (j.contains(key) && j[key].is_number_integer()) return j[key].get<int>();
    return fallback;
  };
  { int w = wave("osc1Wave", static_cast<int>(p.osc1Wave)); if (w >= 0 && w <= 12) p.osc1Wave = static_cast<Wave>(w); }
  { int w = wave("osc2Wave", static_cast<int>(p.osc2Wave)); if (w >= 0 && w <= 12) p.osc2Wave = static_cast<Wave>(w); }
  { int w = wave("osc3Wave", static_cast<int>(p.osc3Wave)); if (w >= 0 && w <= 12) p.osc3Wave = static_cast<Wave>(w); }
  if (j.contains("osc3On") && j["osc3On"].is_boolean()) p.osc3On = j["osc3On"].get<bool>();
  if (j.contains("osc1Uni") && j["osc1Uni"].is_boolean()) p.osc1Uni = j["osc1Uni"].get<bool>();
  if (j.contains("osc2Uni") && j["osc2Uni"].is_boolean()) p.osc2Uni = j["osc2Uni"].get<bool>();
  if (j.contains("osc3Uni") && j["osc3Uni"].is_boolean()) p.osc3Uni = j["osc3Uni"].get<bool>();
  if (j.contains("osc3Sync") && j["osc3Sync"].is_boolean()) p.osc3Sync = j["osc3Sync"].get<bool>();
  if (j.contains("osc1ModPitch") && j["osc1ModPitch"].is_number()) p.osc1ModPitch = j["osc1ModPitch"].get<double>();
  if (j.contains("osc2ModPitch") && j["osc2ModPitch"].is_number()) p.osc2ModPitch = j["osc2ModPitch"].get<double>();
  if (j.contains("osc3ModPitch") && j["osc3ModPitch"].is_number()) p.osc3ModPitch = j["osc3ModPitch"].get<double>();
  if (j.contains("wheelDepth") && j["wheelDepth"].is_number()) p.wheelDepth = j["wheelDepth"].get<double>();
  if (j.contains("osc1LowMode") && j["osc1LowMode"].is_boolean()) p.osc1LowMode = j["osc1LowMode"].get<bool>();
  if (j.contains("osc2LowMode") && j["osc2LowMode"].is_boolean()) p.osc2LowMode = j["osc2LowMode"].get<bool>();
  if (j.contains("osc1ModTrack") && j["osc1ModTrack"].is_boolean()) p.osc1ModTrack = j["osc1ModTrack"].get<bool>();
  if (j.contains("osc2ModTrack") && j["osc2ModTrack"].is_boolean()) p.osc2ModTrack = j["osc2ModTrack"].get<bool>();
  if (j.contains("osc1Kbd") && j["osc1Kbd"].is_boolean()) p.osc1Kbd = j["osc1Kbd"].get<bool>();
  if (j.contains("osc2Kbd") && j["osc2Kbd"].is_boolean()) p.osc2Kbd = j["osc2Kbd"].get<bool>();
  if (j.contains("osc3Kbd") && j["osc3Kbd"].is_boolean()) p.osc3Kbd = j["osc3Kbd"].get<bool>();
  if (j.contains("osc1ModFilter") && j["osc1ModFilter"].is_number()) p.osc1ModFilter = j["osc1ModFilter"].get<double>();   // Clamp01 at the point of use
  if (j.contains("osc2ModFilter") && j["osc2ModFilter"].is_number()) p.osc2ModFilter = j["osc2ModFilter"].get<double>();

  // D3.3: osc 1 / osc 2 on-off switches. A sound saved before they existed has no key and keeps the default (on).
  if (j.contains("osc1On") && j["osc1On"].is_boolean()) p.osc1On = j["osc1On"].get<bool>();
  if (j.contains("osc2On") && j["osc2On"].is_boolean()) p.osc2On = j["osc2On"].get<bool>();

  p.cutoffHz        = num("cutoffHz", p.cutoffHz);
  p.resonance       = num("resonance", p.resonance);
  p.drive           = num("drive", p.drive);
  if (j.contains("clipDist") && j["clipDist"].is_boolean()) p.clipDist = j["clipDist"].get<bool>();
  if (j.contains("velAmpCurve") && j["velAmpCurve"].is_number()) p.velAmpCurve = j["velAmpCurve"].get<double>();
  if (j.contains("velCutAnchor") && j["velCutAnchor"].is_number()) p.velCutAnchor = j["velCutAnchor"].get<double>();
  if (j.contains("glideCurve") && j["glideCurve"].is_number()) p.glideCurve = j["glideCurve"].get<double>();
  if (j.contains("osc1Invert") && j["osc1Invert"].is_boolean()) p.osc1Invert = j["osc1Invert"].get<bool>();
  if (j.contains("osc2Invert") && j["osc2Invert"].is_boolean()) p.osc2Invert = j["osc2Invert"].get<bool>();
  if (j.contains("osc3Invert") && j["osc3Invert"].is_boolean()) p.osc3Invert = j["osc3Invert"].get<bool>();
  if (j.contains("envCurve") && j["envCurve"].is_number()) p.envCurve = j["envCurve"].get<double>();
  p.clipGain        = num("clipGain", p.clipGain);
  p.clipHigh        = num("clipHigh", p.clipHigh);
  p.clipLow         = num("clipLow", p.clipLow);
  p.resTrimAmt      = num("resTrimAmt", p.resTrimAmt);   // D5/OQ7, Clamp01 at the point of use
  p.fEnvAmtSemi     = num("fEnvAmtSemi", p.fEnvAmtSemi);
  p.fEnvAttackMs    = num("fEnvAttackMs", p.fEnvAttackMs);
  p.fEnvDecayMs     = num("fEnvDecayMs", p.fEnvDecayMs);
  p.fEnvSustain     = num("fEnvSustain", p.fEnvSustain);
  p.aAttackMs       = num("aAttackMs", p.aAttackMs);
  p.aAttackCurve    = num("aAttackCurve", p.aAttackCurve);
  p.drift           = num("drift", p.drift);
  p.aDecayMs        = num("aDecayMs", p.aDecayMs);
  p.aSustain        = num("aSustain", p.aSustain);
  p.aReleaseMs      = num("aReleaseMs", p.aReleaseMs);
  p.lfoRateHz       = num("lfoRateHz", p.lfoRateHz);
  p.lfoCents        = num("lfoCents", p.lfoCents);
  p.osc3Level       = num("osc3Level", p.osc3Level);   // Clamp01 at the point of use
  // Osc 1/2 octave and fine: integer / cents with a range check; out-of-range keeps current, like pitchSemi.
  if (j.contains("osc1Octave") && j["osc1Octave"].is_number_integer())
  { int o = j["osc1Octave"].get<int>(); if (o >= -2 && o <= 2) p.osc1Octave = o; }
  if (j.contains("osc1FineCents") && j["osc1FineCents"].is_number())
  { double f = j["osc1FineCents"].get<double>(); if (f >= -50.0 && f <= 50.0) p.osc1FineCents = f; }
  if (j.contains("osc2Octave") && j["osc2Octave"].is_number_integer())
  { int o = j["osc2Octave"].get<int>(); if (o >= -2 && o <= 2) p.osc2Octave = o; }
  if (j.contains("osc2FineCents") && j["osc2FineCents"].is_number())
  { double f = j["osc2FineCents"].get<double>(); if (f >= -50.0 && f <= 50.0) p.osc2FineCents = f; }
  // Osc 3 octave and fine: integer / cents with a range check; out-of-range keeps current, like pitchSemi.
  if (j.contains("osc3Octave") && j["osc3Octave"].is_number_integer())
  { int o = j["osc3Octave"].get<int>(); if (o >= -2 && o <= 2) p.osc3Octave = o; }
  if (j.contains("osc3FineCents") && j["osc3FineCents"].is_number())
  { double f = j["osc3FineCents"].get<double>(); if (f >= -50.0 && f <= 50.0) p.osc3FineCents = f; }
  // D3.3: wide detune of osc 3 (+/- two octaves, like the detune of osc 2); out-of-range keeps the current value.
  if (j.contains("osc3DetuneCents") && j["osc3DetuneCents"].is_number())
  { double d = j["osc3DetuneCents"].get<double>(); if (d >= -2400.0 && d <= 2400.0) p.osc3DetuneCents = d; }
  // Tuning step 1: pitch in whole semitones per oscillator (-12..+12, like the octaves) and the detune of osc 1
  // (+/- two octaves, like the one of osc 2); out-of-range keeps the current value.
  if (j.contains("osc1Semi") && j["osc1Semi"].is_number_integer())
  { int s = j["osc1Semi"].get<int>(); if (s >= -12 && s <= 12) p.osc1Semi = s; }
  if (j.contains("osc2Semi") && j["osc2Semi"].is_number_integer())
  { int s = j["osc2Semi"].get<int>(); if (s >= -12 && s <= 12) p.osc2Semi = s; }
  if (j.contains("osc3Semi") && j["osc3Semi"].is_number_integer())
  { int s = j["osc3Semi"].get<int>(); if (s >= -12 && s <= 12) p.osc3Semi = s; }
  if (j.contains("osc1DetuneCents") && j["osc1DetuneCents"].is_number())
  { double d = j["osc1DetuneCents"].get<double>(); if (d >= -2400.0 && d <= 2400.0) p.osc1DetuneCents = d; }
  p.osc1WtPos       = num("osc1WtPos", p.osc1WtPos);
  p.osc2WtPos       = num("osc2WtPos", p.osc2WtPos);
  p.osc3WtPos       = num("osc3WtPos", p.osc3WtPos);
  p.osc1Rectify     = num("osc1Rectify", p.osc1Rectify);   // Clamp01 at the point of use
  p.osc2Rectify     = num("osc2Rectify", p.osc2Rectify);
  p.osc3Rectify     = num("osc3Rectify", p.osc3Rectify);
  p.shape           = num("shape", p.shape);
  p.shapePhase      = num("shapePhase", p.shapePhase);
  p.apMix           = num("apMix", p.apMix);       // ranges are clamped at the point of use
  p.apHz            = num("apHz", p.apHz);
  p.apFb            = num("apFb", p.apFb);
  p.apTrack         = num("apTrack", p.apTrack);
  p.osc1Dbl         = num("osc1Dbl", p.osc1Dbl);
  p.osc1DblSemi     = num("osc1DblSemi", p.osc1DblSemi);
  p.osc1DblPos      = num("osc1DblPos", p.osc1DblPos);
  p.osc2Dbl         = num("osc2Dbl", p.osc2Dbl);
  p.osc2DblSemi     = num("osc2DblSemi", p.osc2DblSemi);
  p.osc2DblPos      = num("osc2DblPos", p.osc2DblPos);
  p.osc3Dbl         = num("osc3Dbl", p.osc3Dbl);
  p.osc3DblSemi     = num("osc3DblSemi", p.osc3DblSemi);
  p.osc3DblPos      = num("osc3DblPos", p.osc3DblPos);
  p.osc1Lp          = num("osc1Lp", p.osc1Lp);
  p.osc2Lp          = num("osc2Lp", p.osc2Lp);
  p.osc3Lp          = num("osc3Lp", p.osc3Lp);
  p.shapeCurve      = static_cast<int>(num("shapeCurve", p.shapeCurve));
  p.osc1Pan         = num("osc1Pan", p.osc1Pan);
  p.osc2Pan         = num("osc2Pan", p.osc2Pan);
  p.osc3Pan         = num("osc3Pan", p.osc3Pan);
  p.osc1Phase       = num("osc1Phase", p.osc1Phase);
  p.osc1DblPhase    = num("osc1DblPhase", p.osc1DblPhase);
  p.osc2Phase       = num("osc2Phase", p.osc2Phase);
  p.osc2DblPhase    = num("osc2DblPhase", p.osc2DblPhase);
  p.osc3Phase       = num("osc3Phase", p.osc3Phase);
  p.osc3DblPhase    = num("osc3DblPhase", p.osc3DblPhase);
  p.osc1Sat         = num("osc1Sat", p.osc1Sat);   // D5 saturation, Clamp01 at the point of use
  p.osc2Sat         = num("osc2Sat", p.osc2Sat);
  p.osc3Sat         = num("osc3Sat", p.osc3Sat);
  if (j.contains("osc3LowMode") && j["osc3LowMode"].is_boolean()) p.osc3LowMode = j["osc3LowMode"].get<bool>();
  p.osc3ModFilter     = num("osc3ModFilter", p.osc3ModFilter);   // Clamp01 at the point of use
  if (j.contains("osc3ModTrack") && j["osc3ModTrack"].is_boolean()) p.osc3ModTrack = j["osc3ModTrack"].get<bool>();
  p.filter2Mode     = static_cast<int>(num("filter2Mode", p.filter2Mode));
  p.filter2Hz       = num("filter2Hz", p.filter2Hz);
  p.filter2Reso     = num("filter2Reso", p.filter2Reso);
  p.filter2Follow   = num("filter2Follow", p.filter2Follow);
  if (j.contains("filter2Parallel") && j["filter2Parallel"].is_boolean()) p.filter2Parallel = j["filter2Parallel"].get<bool>();
  if (j.contains("filter2MorphOn") && j["filter2MorphOn"].is_boolean()) p.filter2MorphOn = j["filter2MorphOn"].get<bool>();
  p.filter2Morph     = num("filter2Morph", p.filter2Morph);   // Clamp01 at the point of use
  p.osc2DetuneCents = num("osc2DetuneCents", p.osc2DetuneCents);
  // --- Pulse width, noise, unison, filter settings ---
  p.osc1Level         = num("osc1Level", p.osc1Level);
  p.osc2Level         = num("osc2Level", p.osc2Level);
  // Step 2 (ARCHITEKTUR_OSZILLATOREN 5.2): table selection per oscillator (0..5), the "Own PW" switches and their own
  // width/PWM/rate; out of range or wrong type keeps the current value, like the octaves. Sounds saved while the table
  // was shared carry "wtSet" and -1 ("Shared") for the oscillators: those take the old shared value.
  const int legacyWt = (j.contains("wtSet") && j["wtSet"].is_number_integer()) ? j["wtSet"].get<int>() : -1;
  if (j.contains("osc1WtSet") && j["osc1WtSet"].is_number_integer())
  { int s = j["osc1WtSet"].get<int>(); if (s >= 0 && s < kWtSets) p.osc1WtSet = s; else if (s < 0 && legacyWt >= 0 && legacyWt <= 5) p.osc1WtSet = legacyWt; }
  else if (legacyWt >= 0 && legacyWt <= 5) p.osc1WtSet = legacyWt;
  if (j.contains("osc2WtSet") && j["osc2WtSet"].is_number_integer())
  { int s = j["osc2WtSet"].get<int>(); if (s >= 0 && s < kWtSets) p.osc2WtSet = s; else if (s < 0 && legacyWt >= 0 && legacyWt <= 5) p.osc2WtSet = legacyWt; }
  else if (legacyWt >= 0 && legacyWt <= 5) p.osc2WtSet = legacyWt;
  if (j.contains("osc3WtSet") && j["osc3WtSet"].is_number_integer())
  { int s = j["osc3WtSet"].get<int>(); if (s >= 0 && s < kWtSets) p.osc3WtSet = s; else if (s < 0 && legacyWt >= 0 && legacyWt <= 5) p.osc3WtSet = legacyWt; }
  else if (legacyWt >= 0 && legacyWt <= 5) p.osc3WtSet = legacyWt;
  // Pulse per oscillator. Sounds saved while shared values and "Own PW" existed carry "pulseWidth"/"pwmDepth"/"pwmRateHz"
  // and the switches: an oscillator whose switch was off (or missing) takes the old shared values, one with the switch
  // on keeps its own. Data without any of the old keys passes through unchanged.
  const bool legacyPulse = j.contains("pulseWidth") || j.contains("pwmDepth") || j.contains("pwmRateHz")
                        || j.contains("osc1OwnPw") || j.contains("osc2OwnPw") || j.contains("osc3OwnPw");
  const double shW = num("pulseWidth", 0.5), shD = num("pwmDepth", 0.0), shR = num("pwmRateHz", 0.3);
  const auto ownOn = [&](const char* k) { return j.contains(k) && j[k].is_boolean() && j[k].get<bool>(); };
  const bool own1 = ownOn("osc1OwnPw"), own2 = ownOn("osc2OwnPw"), own3 = ownOn("osc3OwnPw");
  if (legacyPulse && !own1) { p.osc1PulseWidth = shW; p.osc1PwmDepth = shD; p.osc1PwmRateHz = shR; }
  if (legacyPulse && !own2) { p.osc2PulseWidth = shW; p.osc2PwmDepth = shD; p.osc2PwmRateHz = shR; }
  if (legacyPulse && !own3) { p.osc3PulseWidth = shW; p.osc3PwmDepth = shD; p.osc3PwmRateHz = shR; }
  if (!legacyPulse || own1) { p.osc1PulseWidth = num("osc1PulseWidth", p.osc1PulseWidth); p.osc1PwmDepth = num("osc1PwmDepth", p.osc1PwmDepth); p.osc1PwmRateHz = num("osc1PwmRateHz", p.osc1PwmRateHz); }   // clamped at the point of use
  if (!legacyPulse || own2) { p.osc2PulseWidth = num("osc2PulseWidth", p.osc2PulseWidth); p.osc2PwmDepth = num("osc2PwmDepth", p.osc2PwmDepth); p.osc2PwmRateHz = num("osc2PwmRateHz", p.osc2PwmRateHz); }
  if (!legacyPulse || own3) { p.osc3PulseWidth = num("osc3PulseWidth", p.osc3PulseWidth); p.osc3PwmDepth = num("osc3PwmDepth", p.osc3PwmDepth); p.osc3PwmRateHz = num("osc3PwmRateHz", p.osc3PwmRateHz); }
  p.noiseLevel        = num("noiseLevel", p.noiseLevel);
  p.noiseType         = static_cast<int>(num("noiseType", p.noiseType));
  p.osc1TexDensity = num("osc1TexDensity", p.osc1TexDensity);
  p.osc1TexRange = num("osc1TexRange", p.osc1TexRange);
  p.osc1TexGlide = num("osc1TexGlide", p.osc1TexGlide);
  p.osc1TexSpeed = num("osc1TexSpeed", p.osc1TexSpeed);
  p.osc1TexShape = num("osc1TexShape", p.osc1TexShape);
  p.osc1TexPulse = num("osc1TexPulse", p.osc1TexPulse);
  p.osc1TexSeed = static_cast<int>(num("osc1TexSeed", p.osc1TexSeed));
  p.osc2TexDensity = num("osc2TexDensity", p.osc2TexDensity);
  p.osc2TexRange = num("osc2TexRange", p.osc2TexRange);
  p.osc2TexGlide = num("osc2TexGlide", p.osc2TexGlide);
  p.osc2TexSpeed = num("osc2TexSpeed", p.osc2TexSpeed);
  p.osc2TexShape = num("osc2TexShape", p.osc2TexShape);
  p.osc2TexPulse = num("osc2TexPulse", p.osc2TexPulse);
  p.osc2TexSeed = static_cast<int>(num("osc2TexSeed", p.osc2TexSeed));
  p.osc3TexDensity = num("osc3TexDensity", p.osc3TexDensity);
  p.osc3TexRange = num("osc3TexRange", p.osc3TexRange);
  p.osc3TexGlide = num("osc3TexGlide", p.osc3TexGlide);
  p.osc3TexSpeed = num("osc3TexSpeed", p.osc3TexSpeed);
  p.osc3TexShape = num("osc3TexShape", p.osc3TexShape);
  p.osc3TexPulse = num("osc3TexPulse", p.osc3TexPulse);
  p.osc3TexSeed = static_cast<int>(num("osc3TexSeed", p.osc3TexSeed));
  p.unisonVoices      = static_cast<int>(num("unisonVoices", p.unisonVoices));
  p.unisonDetuneCents = num("unisonDetuneCents", p.unisonDetuneCents);
  p.unisonSpread      = num("unisonSpread", p.unisonSpread);
  p.pan               = num("pan", p.pan);
  p.oscPhase          = num("oscPhase", p.oscPhase);
  p.unisonPhase       = num("unisonPhase", p.unisonPhase);
  p.ctl1Src           = static_cast<int>(num("ctl1Src", p.ctl1Src));
  p.ctl1Dest          = static_cast<int>(num("ctl1Dest", p.ctl1Dest));
  p.ctl1Amt           = num("ctl1Amt", p.ctl1Amt);
  p.ctl2Src           = static_cast<int>(num("ctl2Src", p.ctl2Src));
  p.ctl2Dest          = static_cast<int>(num("ctl2Dest", p.ctl2Dest));
  p.ctl2Amt           = num("ctl2Amt", p.ctl2Amt);
  p.osc1SuperCents    = num("osc1SuperCents", p.osc1SuperCents);
  p.osc2SuperCents    = num("osc2SuperCents", p.osc2SuperCents);
  p.osc3SuperCents    = num("osc3SuperCents", p.osc3SuperCents);
  p.ctl1Cc            = static_cast<int>(num("ctl1Cc", p.ctl1Cc));
  p.ctl2Cc            = static_cast<int>(num("ctl2Cc", p.ctl2Cc));
  if (j.contains("ctl1Par") && j["ctl1Par"].is_string()) p.ctl1Par = CtlParamIndex(j["ctl1Par"].get<std::string>().c_str());
  if (j.contains("ctl2Par") && j["ctl2Par"].is_string()) p.ctl2Par = CtlParamIndex(j["ctl2Par"].get<std::string>().c_str());
  p.polyphony         = static_cast<int>(num("polyphony", p.polyphony));
  p.unisonInterval    = static_cast<int>(num("unisonInterval", p.unisonInterval));
  if (j.contains("glideAuto") && j["glideAuto"].is_boolean()) p.glideAuto = j["glideAuto"].get<bool>();
  p.fm                = num("fm", p.fm);
  p.fm2               = num("fm2", p.fm2);
  p.fm3               = num("fm3", p.fm3);
  if (j.contains("ringOsc") && j["ringOsc"].is_boolean()) p.ringOsc = j["ringOsc"].get<bool>();
  if (j.contains("oscSync") && j["oscSync"].is_boolean()) p.oscSync = j["oscSync"].get<bool>();
  // Key osc3Special (1 = 25 % pulse, 2 = white noise, 3 = pink noise) is read as the wave of oscillator 3 and replaces osc3Wave
  if (j.contains("osc3Special") && j["osc3Special"].is_number_integer()) { const int w = j["osc3Special"].get<int>(); if (w == 1) p.osc3Wave = kPulse25; else if (w == 2) p.osc3Wave = kNoiseWhite; else if (w == 3) p.osc3Wave = kNoisePink; }
  if (j.contains("gateOn") && j["gateOn"].is_boolean()) p.gateOn = j["gateOn"].get<bool>();
  if (j.contains("gateStep1") && j["gateStep1"].is_boolean()) p.gateStep1 = j["gateStep1"].get<bool>();
  if (j.contains("gateStep2") && j["gateStep2"].is_boolean()) p.gateStep2 = j["gateStep2"].get<bool>();
  if (j.contains("gateStep3") && j["gateStep3"].is_boolean()) p.gateStep3 = j["gateStep3"].get<bool>();
  if (j.contains("gateStep4") && j["gateStep4"].is_boolean()) p.gateStep4 = j["gateStep4"].get<bool>();
  if (j.contains("gateStep5") && j["gateStep5"].is_boolean()) p.gateStep5 = j["gateStep5"].get<bool>();
  if (j.contains("gateStep6") && j["gateStep6"].is_boolean()) p.gateStep6 = j["gateStep6"].get<bool>();
  if (j.contains("gateStep7") && j["gateStep7"].is_boolean()) p.gateStep7 = j["gateStep7"].get<bool>();
  if (j.contains("gateStep8") && j["gateStep8"].is_boolean()) p.gateStep8 = j["gateStep8"].get<bool>();
  if (j.contains("gateStep9") && j["gateStep9"].is_boolean()) p.gateStep9 = j["gateStep9"].get<bool>();
  if (j.contains("gateStep10") && j["gateStep10"].is_boolean()) p.gateStep10 = j["gateStep10"].get<bool>();
  if (j.contains("gateStep11") && j["gateStep11"].is_boolean()) p.gateStep11 = j["gateStep11"].get<bool>();
  if (j.contains("gateStep12") && j["gateStep12"].is_boolean()) p.gateStep12 = j["gateStep12"].get<bool>();
  if (j.contains("gateStep13") && j["gateStep13"].is_boolean()) p.gateStep13 = j["gateStep13"].get<bool>();
  if (j.contains("gateStep14") && j["gateStep14"].is_boolean()) p.gateStep14 = j["gateStep14"].get<bool>();
  if (j.contains("gateStep15") && j["gateStep15"].is_boolean()) p.gateStep15 = j["gateStep15"].get<bool>();
  if (j.contains("gateStep16") && j["gateStep16"].is_boolean()) p.gateStep16 = j["gateStep16"].get<bool>();
  if (j.contains("gateStep17") && j["gateStep17"].is_boolean()) p.gateStep17 = j["gateStep17"].get<bool>();
  if (j.contains("gateStep18") && j["gateStep18"].is_boolean()) p.gateStep18 = j["gateStep18"].get<bool>();
  if (j.contains("gateStep19") && j["gateStep19"].is_boolean()) p.gateStep19 = j["gateStep19"].get<bool>();
  if (j.contains("gateStep20") && j["gateStep20"].is_boolean()) p.gateStep20 = j["gateStep20"].get<bool>();
  if (j.contains("gateStep21") && j["gateStep21"].is_boolean()) p.gateStep21 = j["gateStep21"].get<bool>();
  if (j.contains("gateStep22") && j["gateStep22"].is_boolean()) p.gateStep22 = j["gateStep22"].get<bool>();
  if (j.contains("gateStep23") && j["gateStep23"].is_boolean()) p.gateStep23 = j["gateStep23"].get<bool>();
  if (j.contains("gateStep24") && j["gateStep24"].is_boolean()) p.gateStep24 = j["gateStep24"].get<bool>();
  if (j.contains("gateStep25") && j["gateStep25"].is_boolean()) p.gateStep25 = j["gateStep25"].get<bool>();
  if (j.contains("gateStep26") && j["gateStep26"].is_boolean()) p.gateStep26 = j["gateStep26"].get<bool>();
  if (j.contains("gateStep27") && j["gateStep27"].is_boolean()) p.gateStep27 = j["gateStep27"].get<bool>();
  if (j.contains("gateStep28") && j["gateStep28"].is_boolean()) p.gateStep28 = j["gateStep28"].get<bool>();
  if (j.contains("gateStep29") && j["gateStep29"].is_boolean()) p.gateStep29 = j["gateStep29"].get<bool>();
  if (j.contains("gateStep30") && j["gateStep30"].is_boolean()) p.gateStep30 = j["gateStep30"].get<bool>();
  if (j.contains("gateStep31") && j["gateStep31"].is_boolean()) p.gateStep31 = j["gateStep31"].get<bool>();
  if (j.contains("gateStep32") && j["gateStep32"].is_boolean()) p.gateStep32 = j["gateStep32"].get<bool>();
  if (j.contains("gateRate") && j["gateRate"].is_number_integer()) { int g = j["gateRate"].get<int>(); if (g >= 0 && g <= 3) p.gateRate = g; }
  // Pattern length in steps (G1, 2026-12-21): clamped to 1..32 like the bend range, fractions truncate toward zero.
  if (j.contains("gateLength") && j["gateLength"].is_number()) { double L = j["gateLength"].get<double>(); p.gateLength = L < 1.0 ? 1 : (L > 32.0 ? 32 : static_cast<int>(L)); }
  // Gate steps 17..32 were appended on 2026-12-21 (the pattern is 32 steps long now). A state that only knows the first
  // sixteen keeps its old pattern by repeating it in the second half: the gate then opens exactly where it opened before,
  // so those sounds stay bit-identical. Steps that are present are never overwritten.
  {
    bool upperSeen = false;
    for (int i = 17; i <= 32 && !upperSeen; ++i) if (j.contains(std::string("gateStep") + std::to_string(i))) upperSeen = true;
    // G1: data without the length key gets it from the steps it carries - upper half present -> 32, only the first
    // sixteen -> 16 (the old pattern). A present value is never overwritten.
    if (!j.contains("gateLength")) p.gateLength = upperSeen ? 32 : 16;
    if (!upperSeen)
    {
      bool* st[32] = { &p.gateStep1, &p.gateStep2, &p.gateStep3, &p.gateStep4, &p.gateStep5, &p.gateStep6, &p.gateStep7, &p.gateStep8,
                       &p.gateStep9, &p.gateStep10, &p.gateStep11, &p.gateStep12, &p.gateStep13, &p.gateStep14, &p.gateStep15, &p.gateStep16,
                       &p.gateStep17, &p.gateStep18, &p.gateStep19, &p.gateStep20, &p.gateStep21, &p.gateStep22, &p.gateStep23, &p.gateStep24,
                       &p.gateStep25, &p.gateStep26, &p.gateStep27, &p.gateStep28, &p.gateStep29, &p.gateStep30, &p.gateStep31, &p.gateStep32 };
      for (int i = 0; i < 16; ++i) *st[i + 16] = *st[i];
    }
  }
  if (j.contains("mono") && j["mono"].is_boolean()) p.mono = j["mono"].get<bool>();
  if (j.contains("legato") && j["legato"].is_boolean()) p.legato = j["legato"].get<bool>();
  p.glideMs           = num("glideMs", p.glideMs);
  p.slideMs           = num("slideMs", p.slideMs);
  p.filterMode        = static_cast<int>(num("filterMode", p.filterMode));
  p.keyTrack          = num("keyTrack", p.keyTrack);
  p.velToCutoffSemi   = num("velToCutoffSemi", p.velToCutoffSemi);
  // Aftertouch depth in octaves (0..4): values beyond the range clamp into it, like the scale grid; a non-number keeps the current value.
  if (j.contains("aftertouchOct") && j["aftertouchOct"].is_number()) { double a = j["aftertouchOct"].get<double>(); p.aftertouchOct = a < 0.0 ? 0.0 : (a > 4.0 ? 4.0 : a); }
  // Pitch bend range in whole semitones (0..24): clamped like the scale grid, fractions truncate; a non-number keeps the current value.
  if (j.contains("bendRangeSemi") && j["bendRangeSemi"].is_number()) { double b = j["bendRangeSemi"].get<double>(); p.bendRangeSemi = b < 0.0 ? 0 : (b > 24.0 ? 24 : static_cast<int>(b)); }
  // --- Modulation ---
  p.lfo1Shape         = static_cast<int>(num("lfo1Shape", p.lfo1Shape));
  p.lfo1SyncDiv       = static_cast<int>(num("lfo1SyncDiv", p.lfo1SyncDiv));
  // B2: extended division - beats per cycle; <= 0 or NaN switches it off, values above kLfoBeatsExtMax are clamped.
  if (j.contains("lfo1BeatsExt") && j["lfo1BeatsExt"].is_number()) { double e = j["lfo1BeatsExt"].get<double>(); p.lfo1BeatsExt = e > kLfoBeatsExtMax ? kLfoBeatsExtMax : (e > 0.0 ? e : 0.0); }
  p.lfo1FadeInMs      = num("lfo1FadeInMs", p.lfo1FadeInMs);
  p.lfo1PitchCents    = num("lfo1PitchCents", p.lfo1PitchCents);
  p.lfo1AmpDepth      = num("lfo1AmpDepth", p.lfo1AmpDepth);
  p.lfo1PwmDepth      = num("lfo1PwmDepth", p.lfo1PwmDepth);
  if (j.contains("lfoOn") && j["lfoOn"].is_boolean()) p.lfoOn = j["lfoOn"].get<bool>();
  if (j.contains("lfo2On") && j["lfo2On"].is_boolean()) p.lfo2On = j["lfo2On"].get<bool>();
  p.lfo2RateHz        = num("lfo2RateHz", p.lfo2RateHz);
  p.lfo2Shape         = static_cast<int>(num("lfo2Shape", p.lfo2Shape));
  p.lfo2SyncDiv       = static_cast<int>(num("lfo2SyncDiv", p.lfo2SyncDiv));
  if (j.contains("lfo2BeatsExt") && j["lfo2BeatsExt"].is_number()) { double e = j["lfo2BeatsExt"].get<double>(); p.lfo2BeatsExt = e > kLfoBeatsExtMax ? kLfoBeatsExtMax : (e > 0.0 ? e : 0.0); }
  p.lfo2FadeInMs      = num("lfo2FadeInMs", p.lfo2FadeInMs);
  p.lfo2CutoffCents   = num("lfo2CutoffCents", p.lfo2CutoffCents);
  p.lfo2PitchCents    = num("lfo2PitchCents", p.lfo2PitchCents);
  p.lfo2AmpDepth      = num("lfo2AmpDepth", p.lfo2AmpDepth);
  p.lfo2PwmDepth      = num("lfo2PwmDepth", p.lfo2PwmDepth);
  p.fEnvReleaseMs     = num("fEnvReleaseMs", p.fEnvReleaseMs);
  p.lfo1Trig          = static_cast<int>(num("lfo1Trig", p.lfo1Trig));
  p.lfo2Trig          = static_cast<int>(num("lfo2Trig", p.lfo2Trig));
  p.lfo1DelayMs       = num("lfo1DelayMs", p.lfo1DelayMs);
  p.lfo2DelayMs       = num("lfo2DelayMs", p.lfo2DelayMs);
  p.lfo1Smooth        = num("lfo1Smooth", p.lfo1Smooth);
  p.lfo2Smooth        = num("lfo2Smooth", p.lfo2Smooth);
  p.lfo1Phase         = num("lfo1Phase", p.lfo1Phase);
  p.lfo2Phase         = num("lfo2Phase", p.lfo2Phase);
  // LFO targets: integer with a range check (0..kDestCount-1);
  // out-of-range keeps the current value, like the octaves. Old values keep their meaning.
  if (j.contains("lfo1DestA") && j["lfo1DestA"].is_number_integer()) { int d = j["lfo1DestA"].get<int>(); if (d >= kDestOff && d < kDestCount) p.lfo1DestA = d; }
  p.lfo1AmtA          = num("lfo1AmtA", p.lfo1AmtA);
  if (j.contains("lfo1DestB") && j["lfo1DestB"].is_number_integer()) { int d = j["lfo1DestB"].get<int>(); if (d >= kDestOff && d < kDestCount) p.lfo1DestB = d; }
  p.lfo1AmtB          = num("lfo1AmtB", p.lfo1AmtB);
  if (j.contains("lfo2DestA") && j["lfo2DestA"].is_number_integer()) { int d = j["lfo2DestA"].get<int>(); if (d >= kDestOff && d < kDestCount) p.lfo2DestA = d; }
  p.lfo2AmtA          = num("lfo2AmtA", p.lfo2AmtA);
  if (j.contains("lfo2DestB") && j["lfo2DestB"].is_number_integer()) { int d = j["lfo2DestB"].get<int>(); if (d >= kDestOff && d < kDestCount) p.lfo2DestB = d; }
  p.lfo2AmtB          = num("lfo2AmtB", p.lfo2AmtB);
  // Quantized S&H: the per-LFO switches and the global scale grid; a root or type beyond its range clamps into it.
  if (j.contains("lfo1Quantize") && j["lfo1Quantize"].is_boolean()) p.lfo1Quantize = j["lfo1Quantize"].get<bool>();
  if (j.contains("lfo2Quantize") && j["lfo2Quantize"].is_boolean()) p.lfo2Quantize = j["lfo2Quantize"].get<bool>();
  if (j.contains("scaleRoot") && j["scaleRoot"].is_number_integer()) { int r = j["scaleRoot"].get<int>(); p.scaleRoot = r < 0 ? 0 : (r > 11 ? 11 : r); }
  if (j.contains("scaleType") && j["scaleType"].is_number_integer()) { int t = j["scaleType"].get<int>(); p.scaleType = t < 0 ? 0 : (t > 4 ? 4 : t); }
  // LFO 3: the same keys and rules as LFO 2, without the fixed depths.
  if (j.contains("lfo3On") && j["lfo3On"].is_boolean()) p.lfo3On = j["lfo3On"].get<bool>();
  p.lfo3RateHz        = num("lfo3RateHz", p.lfo3RateHz);
  p.lfo3Shape         = static_cast<int>(num("lfo3Shape", p.lfo3Shape));
  p.lfo3SyncDiv       = static_cast<int>(num("lfo3SyncDiv", p.lfo3SyncDiv));
  if (j.contains("lfo3BeatsExt") && j["lfo3BeatsExt"].is_number()) { double e = j["lfo3BeatsExt"].get<double>(); p.lfo3BeatsExt = e > kLfoBeatsExtMax ? kLfoBeatsExtMax : (e > 0.0 ? e : 0.0); }
  p.lfo3FadeInMs      = num("lfo3FadeInMs", p.lfo3FadeInMs);
  p.lfo3Trig          = static_cast<int>(num("lfo3Trig", p.lfo3Trig));
  p.lfo3DelayMs       = num("lfo3DelayMs", p.lfo3DelayMs);
  p.lfo3Smooth        = num("lfo3Smooth", p.lfo3Smooth);
  p.lfo3Phase         = num("lfo3Phase", p.lfo3Phase);
  if (j.contains("lfo3DestA") && j["lfo3DestA"].is_number_integer()) { int d = j["lfo3DestA"].get<int>(); if (d >= kDestOff && d < kDestCount) p.lfo3DestA = d; }
  p.lfo3AmtA          = num("lfo3AmtA", p.lfo3AmtA);
  if (j.contains("lfo3DestB") && j["lfo3DestB"].is_number_integer()) { int d = j["lfo3DestB"].get<int>(); if (d >= kDestOff && d < kDestCount) p.lfo3DestB = d; }
  p.lfo3AmtB          = num("lfo3AmtB", p.lfo3AmtB);
  // LFO 4: the same keys and rules as LFO 3, its own state.
  if (j.contains("lfo4On") && j["lfo4On"].is_boolean()) p.lfo4On = j["lfo4On"].get<bool>();
  p.lfo4RateHz        = num("lfo4RateHz", p.lfo4RateHz);
  p.lfo4Shape         = static_cast<int>(num("lfo4Shape", p.lfo4Shape));
  p.lfo4SyncDiv       = static_cast<int>(num("lfo4SyncDiv", p.lfo4SyncDiv));
  if (j.contains("lfo4BeatsExt") && j["lfo4BeatsExt"].is_number()) { double e = j["lfo4BeatsExt"].get<double>(); p.lfo4BeatsExt = e > kLfoBeatsExtMax ? kLfoBeatsExtMax : (e > 0.0 ? e : 0.0); }
  p.lfo4FadeInMs      = num("lfo4FadeInMs", p.lfo4FadeInMs);
  p.lfo4Trig          = static_cast<int>(num("lfo4Trig", p.lfo4Trig));
  p.lfo4DelayMs       = num("lfo4DelayMs", p.lfo4DelayMs);
  p.lfo4Smooth        = num("lfo4Smooth", p.lfo4Smooth);
  p.lfo4Phase         = num("lfo4Phase", p.lfo4Phase);
  if (j.contains("lfo4DestA") && j["lfo4DestA"].is_number_integer()) { int d = j["lfo4DestA"].get<int>(); if (d >= kDestOff && d < kDestCount) p.lfo4DestA = d; }
  p.lfo4AmtA          = num("lfo4AmtA", p.lfo4AmtA);
  if (j.contains("lfo4DestB") && j["lfo4DestB"].is_number_integer()) { int d = j["lfo4DestB"].get<int>(); if (d >= kDestOff && d < kDestCount) p.lfo4DestB = d; }
  p.lfo4AmtB          = num("lfo4AmtB", p.lfo4AmtB);
  // Env 3: a free ADSR with two slots. The times are taken as they come (the voice clamps them to samples), the
  // sustain is clamped where it is used, the targets follow the rules of the LFO targets.
  if (j.contains("env3Invert") && j["env3Invert"].is_boolean()) p.env3Invert = j["env3Invert"].get<bool>();
  if (j.contains("osc1EnvOn") && j["osc1EnvOn"].is_boolean()) p.osc1EnvOn = j["osc1EnvOn"].get<bool>();
  p.osc1EnvDelayMs = num("osc1EnvDelayMs", p.osc1EnvDelayMs);
  p.osc1EnvCurve = num("osc1EnvCurve", p.osc1EnvCurve);
  p.osc2EnvCurve = num("osc2EnvCurve", p.osc2EnvCurve);
  p.osc3EnvCurve = num("osc3EnvCurve", p.osc3EnvCurve);
  p.osc1EnvAttackMs = num("osc1EnvAttackMs", p.osc1EnvAttackMs);
  p.osc1EnvDecayMs = num("osc1EnvDecayMs", p.osc1EnvDecayMs);
  p.osc1EnvSustain = num("osc1EnvSustain", p.osc1EnvSustain);
  p.osc1EnvReleaseMs = num("osc1EnvReleaseMs", p.osc1EnvReleaseMs);
  if (j.contains("osc2EnvOn") && j["osc2EnvOn"].is_boolean()) p.osc2EnvOn = j["osc2EnvOn"].get<bool>();
  p.osc2EnvDelayMs = num("osc2EnvDelayMs", p.osc2EnvDelayMs);
  p.osc2EnvAttackMs = num("osc2EnvAttackMs", p.osc2EnvAttackMs);
  p.osc2EnvDecayMs = num("osc2EnvDecayMs", p.osc2EnvDecayMs);
  p.osc2EnvSustain = num("osc2EnvSustain", p.osc2EnvSustain);
  p.osc2EnvReleaseMs = num("osc2EnvReleaseMs", p.osc2EnvReleaseMs);
  if (j.contains("osc3EnvOn") && j["osc3EnvOn"].is_boolean()) p.osc3EnvOn = j["osc3EnvOn"].get<bool>();
  p.osc3EnvDelayMs = num("osc3EnvDelayMs", p.osc3EnvDelayMs);
  p.osc3EnvAttackMs = num("osc3EnvAttackMs", p.osc3EnvAttackMs);
  p.osc3EnvDecayMs = num("osc3EnvDecayMs", p.osc3EnvDecayMs);
  p.osc3EnvSustain = num("osc3EnvSustain", p.osc3EnvSustain);
  p.osc3EnvReleaseMs = num("osc3EnvReleaseMs", p.osc3EnvReleaseMs);
  p.env3AttackMs      = num("env3AttackMs", p.env3AttackMs);
  p.env3DecayMs       = num("env3DecayMs", p.env3DecayMs);
  p.env3Sustain       = num("env3Sustain", p.env3Sustain);
  p.env3ReleaseMs     = num("env3ReleaseMs", p.env3ReleaseMs);
  if (j.contains("env3DestA") && j["env3DestA"].is_number_integer()) { int d = j["env3DestA"].get<int>(); if (d >= kDestOff && d < kDestCount) p.env3DestA = d; }
  p.env3AmtA          = num("env3AmtA", p.env3AmtA);
  if (j.contains("env3DestB") && j["env3DestB"].is_number_integer()) { int d = j["env3DestB"].get<int>(); if (d >= kDestOff && d < kDestCount) p.env3DestB = d; }
  p.env3AmtB          = num("env3AmtB", p.env3AmtB);
  // C2: range of the pitch targets - a boolean like the other switches; non-boolean values keep the current value
  if (j.contains("pitchModRange") && j["pitchModRange"].is_number()) p.pitchModRange = j["pitchModRange"].get<double>();
  p.ringMix           = num("ringMix", p.ringMix);
  p.ringHz            = num("ringHz", p.ringHz);
  p.ringFineCents     = num("ringFineCents", p.ringFineCents);
  if (j.contains("ringFollow") && j["ringFollow"].is_boolean()) p.ringFollow = j["ringFollow"].get<bool>();
  if (j.contains("lfo1Curve")) LfoCurveFromJson(j["lfo1Curve"], p.lfo1Curve);
  if (j.contains("lfo2Curve")) LfoCurveFromJson(j["lfo2Curve"], p.lfo2Curve);
  if (j.contains("lfo3Curve")) LfoCurveFromJson(j["lfo3Curve"], p.lfo3Curve);
  if (j.contains("lfo4Curve")) LfoCurveFromJson(j["lfo4Curve"], p.lfo4Curve);
  if (j.contains("shapeDraw")) LfoCurveFromJson(j["shapeDraw"], p.shapeDraw);

  // Pitch transpose: integer semitones, -12..+12; out-of-range or non-integer keeps the current value.
  if (j.contains("pitchSemi") && j["pitchSemi"].is_number_integer())
  {
    int s = j["pitchSemi"].get<int>();
    if (s >= -24 && s <= 24) p.pitchSemi = s;
  }

  // Legacy tolerance (D3.0 5.2c): data saved before osc 3 replaced the sub oscillator still carries the sub keys.
  // Map them onto the osc 3 fields so old sessions and projects sound as before, also when the editor is never
  // opened; explicit osc3* keys win. Missing keys take the values the old defaults had (sub on, sine, octave -1).
  const bool legacySub = j.contains("subOn") || j.contains("subWave") || j.contains("subOctave") || j.contains("subLevel");
  if (legacySub)
  {
    bool mappedOn = false;
    if (!j.contains("osc3On"))
    {
      p.osc3On = j.contains("subOn") && j["subOn"].is_boolean() ? j["subOn"].get<bool>() : true;   // old default: on
      mappedOn = true;
    }
    if (!j.contains("osc3Wave") && j.contains("subWave") && j["subWave"].is_number_integer())
    { int w = j["subWave"].get<int>(); if (w >= 0 && w <= 3) p.osc3Wave = static_cast<Wave>(w); }   // old range was 0..3
    if (!j.contains("osc3Octave") && j.contains("subOctave") && j["subOctave"].is_number_integer())
    { int o = j["subOctave"].get<int>(); if (o >= -2 && o <= 2) p.osc3Octave = o; }                 // old data only holds -2..+1
    if (!j.contains("osc3Level") && j.contains("subLevel") && j["subLevel"].is_number())
      p.osc3Level = j["subLevel"].get<double>();
    // A sub that was on with unison ran as one single voice (no detuned copies): keep exactly that behaviour.
    if (!j.contains("osc3Uni") && mappedOn && p.osc3On && p.unisonVoices >= 2) p.osc3Uni = false;
  }
  return true;
}

} // namespace bss
