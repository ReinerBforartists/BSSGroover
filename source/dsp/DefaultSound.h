// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
#pragma once

// Sound settings of a fresh instance ("Schulze Sequenz (70 to 07)"), applied before the editor was ever opened.
// Same shape as the "engine" entry of the saved UI state; it has to match the preset of that name in the web interface.
namespace bss
{
inline const char* DefaultSoundJson()
{
  return R"json({"synth":{"osc1Wave":1,"osc2Wave":1,"osc3On":true,"osc3Wave":0,"osc3Octave":-1,"osc3FineCents":0,"osc3Level":0.25,"osc3WtPos":0,"osc3Uni":true,"cutoffHz":2200,"resonance":0.3,"drive":1.6,"fEnvAmtSemi":3,"fEnvAttackMs":2,"fEnvDecayMs":200,"fEnvSustain":0.1,"aAttackMs":60,"aAttackCurve":0,"drift":0,"aDecayMs":300,"aSustain":0.55,"aReleaseMs":90,"lfoRateHz":0.04,"lfoCents":1600,"osc2DetuneCents":3,"osc1FineCents":0,"osc1Octave":0,"osc2FineCents":0,"osc2Octave":0,"osc1Rectify":0,"osc2Rectify":0,"osc3Rectify":0,"pitchSemi":0,"osc1Level":1,"osc2Level":0.8,"unisonVoices":1,"unisonDetuneCents":12,"unisonSpread":0.8,"pulseWidth":0.5,"pwmDepth":0,"pwmRateHz":0.3,"noiseLevel":0,"noiseType":0,"wtSet":0,"osc1WtPos":0,"osc2WtPos":0,"filter2Mode":0,"filter2Hz":1200,"filter2Reso":0.3,"filter2Follow":0,"filter2Parallel":false,"filterMode":0,"keyTrack":0.4,"velToCutoffSemi":8,"glideMs":0,"slideMs":70,"oscSync":false,"mono":true,"legato":false,"lfo1Shape":0,"lfo1SyncDiv":2,"lfo1FadeInMs":0,"lfo1PitchCents":0,"lfo1AmpDepth":0,"lfo1PwmDepth":0,"lfoOn":true,"lfo2On":false,"lfo2RateHz":0.2,"lfo2Shape":0,"lfo2SyncDiv":0,"lfo2FadeInMs":0,"lfo2CutoffCents":0,"lfo2PitchCents":0,"lfo2AmpDepth":0,"lfo2PwmDepth":0,"fEnvReleaseMs":0,"lfo1Trig":0,"lfo1DelayMs":0,"lfo1Smooth":0,"lfo1Phase":0,"lfo1Curve":[],"lfo2Trig":0,"lfo2DelayMs":0,"lfo2Smooth":0,"lfo2Phase":0,"lfo2Curve":[],"ringMix":0,"ringHz":220,"ringFineCents":0,"ringFollow":true,"lfo1DestA":0,"lfo1AmtA":0,"lfo1DestB":0,"lfo1AmtB":0,"lfo2DestA":0,"lfo2AmtA":0,"lfo2DestB":0,"lfo2AmtB":0},"fx":{"distAmount":0,"delayTimeMs":350,"delayFeedback":0.4,"delayMix":0.25,"revSize":0.55,"revDamp":0.35,"revMix":0.12,"chorusMix":0,"chorusRateHz":0.6,"chorusDepthMs":3,"delaySyncDiv":3,"delayPingPong":0.6,"delayDamp":0.25,"revPreDelayMs":0,"revWidth":1,"distType":0,"phaserMix":0,"phaserRateHz":0.3,"phaserDepth":0.6,"phaserFeedback":0.4,"flangerMix":0,"flangerRateHz":0.2,"flangerDepthMs":2,"flangerFeedback":0.5,"outGainDb":9,"distOn":true,"chorusOn":true,"phaserOn":true,"flangerOn":true,"delayOn":true,"revOn":true},"mix":{"mute":false,"masterVol":1}})json";
}
} // namespace bss
