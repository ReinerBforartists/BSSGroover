// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
// Engine controls: ids, display formats and the payloads for the plugin. The events are bound in transport.js
// after initKnobs().

// =========================================
// VOICE PARAMETERS: the Engine tab controls of the synth voice (audible in the plugin only).

const SYNTH_KNOBS = ['synO1EnvCurve','synO2EnvCurve','synO3EnvCurve','synOsc1Phase','synOsc1DblPhase','synOsc2Phase','synOsc2DblPhase','synOsc3Phase','synOsc3DblPhase','synGateOn','synGate1','synGate2','synGate3','synGate4','synGate5','synGate6','synGate7','synGate8','synGate9','synGate10','synGate11','synGate12','synGate13','synGate14','synGate15','synGate16','synGate17','synGate18','synGate19','synGate20','synGate21','synGate22','synGate23','synGate24','synGate25','synGate26','synGate27','synGate28','synGate29','synGate30','synGate31','synGate32','synGateLen','synClipGain','synClipHigh','synClipLow','synClipDist','synEnvCurve','synGlideCurve','synVelAmpCurve','synVelCutAnchor','synCutoff','synReso','synDrive','synResTrim','synFAmt','synFAtt','synFDec','synFSus','synAAtt','synACurve','synDrift','synADec','synASus','synRel','synLfoRate','synLfoDepth','synOsc3Level','synDetune','synPitch',
  'synUniVoices','synUniDetune','synUniSpread','synUniPhase','synUniInt','synPoly','synOsc1Super','synOsc2Super','synOsc3Super','synC1Src','synC1Cc','synC1Par','synC1Dest','synC1Amt','synC2Src','synC2Cc','synC2Par','synC2Dest','synC2Amt','synGlideAuto','synPan','synPhase','synFm','synFm2','synFm3','synRingOsc','synNoise','synOsc1Lvl','synOsc2Lvl','synFiltMode','synKeyTrack','synVelCut','synGlide','synSlide','synSync','synOsc3Sync','synOsc1ModPitch','synOsc2ModPitch','synOsc3ModPitch','synWheelDepth','synOsc1ModFilter','synOsc1ModTrack','synOsc1LowMode','synOsc2ModFilter','synOsc2ModTrack','synOsc2LowMode','synOsc1Kbd','synOsc2Kbd','synOsc3Kbd','synOsc1Uni','synOsc2Uni',
  'synL1Shape','synL1Sync','synL1BeatsExt','synL1Fade','synL1Pitch','synL1Amp','synL1Pwm','synL2On','synL2Rate','synL2Shape','synL2Sync','synL2BeatsExt','synL2Fade','synL2Cut','synL2Pitch','synL2Amp','synL2Pwm','synFRel','synNoiseType','synOsc3Oct','synOsc1Wt','synOsc2Wt','synF2Mode','synF2Hz','synF2Reso','synF2Follow','synF2Par','synF2MorphOn','synF2Morph','synL1On','synMono','synLegato','synGate',
  'synL1Trig','synL1Delay','synL1Smooth','synL1Phase','synL1Curve','synL2Trig','synL2Delay','synL2Smooth','synL2Phase','synL2Curve',
  'synL1DestA','synL1AmtA','synL1DestB','synL1AmtB','synL2DestA','synL2AmtA','synL2DestB','synL2AmtB','synPitchRange',   // C2: range of the pitch targets
  'synL3On','synL3Rate','synL3Shape','synL3Sync','synL3BeatsExt','synL3Trig','synL3Delay','synL3Fade','synL3Smooth','synL3Phase','synL3Curve',
  'synL3DestA','synL3AmtA','synL3DestB','synL3AmtB',   // LFO 3: a third slot source next to LFO 1/2, no fixed depths
  'synL4On','synL4Rate','synL4Shape','synL4Sync','synL4BeatsExt','synL4Trig','synL4Delay','synL4Fade','synL4Smooth','synL4Phase','synL4Curve',
  'synL4DestA','synL4AmtA','synL4DestB','synL4AmtB',   // LFO 4: a fourth slot source with its own state, no fixed depths
  'synO1EnvOn','synO1EnvDly','synO1EnvAtt','synO1EnvDec','synO1EnvSus','synO1EnvRel','synO2EnvOn','synO2EnvDly','synO2EnvAtt','synO2EnvDec','synO2EnvSus','synO2EnvRel','synO3EnvOn','synO3EnvDly','synO3EnvAtt','synO3EnvDec','synO3EnvSus','synO3EnvRel','synE3Att','synE3Dec','synE3Sus','synE3Rel','synE3Inv','synE3DestA','synE3AmtA','synE3DestB','synE3AmtB',   // Env 3: a free ADSR with two slots; no switch of its own, an amount above 0 is what turns it on
  'synL1Quant','synL2Quant','synScaleRoot','synScaleType',   // Z2.4 quantized S&H: the switch per LFO and the global scale grid
  'synAftertouch',                                            // channel pressure depth in octaves; 0 switches the effect off
  'synBendRange',                                             // pitch bend range in semitones; 0 switches the bend off
  'synRingMix','synRingHz','synRingFine','synRingFollow',
  'synOsc3Fine','synOsc3Wt',   // osc 3 fine tuning and wavetable morph (visible row since D3.2)
  'synOsc3Detune',             // osc 3 detune in cents, like the detune of osc 2 (D3.3)
  'synOsc1Fine','synOsc1Oct','synOsc2Fine','synOsc2Oct',   // osc 1/2 fine tuning and octave range (D1)
  'synOsc1Rect','synOsc2Rect','synOsc3Rectify','synOsc1Inv','synOsc2Inv','synOsc3Inv',            // rectify per oscillator (D2)
  'synShape','synShapePhase','synApMix','synApHz','synApFb','synApTrack','synOsc1Dbl','synOsc1DblSemi','synOsc1DblPos','synOsc2Dbl','synOsc2DblSemi','synOsc2DblPos','synOsc3Dbl','synOsc3DblSemi','synOsc3DblPos','synOsc1Sat','synOsc2Sat','synOsc3Sat','synOsc1Lp','synOsc2Lp','synOsc3Lp',                  // saturation per oscillator (D5)
  'synOsc3ModFilter',                                      // osc 3 audio-rate filter modulation amount (D4)
  'synOsc1Pitch','synOsc2Pitch','synOsc3Pitch',            // tuning step 1: pitch in whole semitones per oscillator, live like the octave
  'synOsc1Detune',                                         // tuning step 1: detuning of osc 1 in cents, like the one of osc 2
  'synShapeCurve','synShapeDraw','synOsc1Pan','synOsc2Pan','synOsc3Pan','synOsc1WtSet','synOsc2WtSet','synOsc3WtSet',            // step 2 (ARCHITEKTUR_OSZILLATOREN 5.2): table selection per oscillator
  'synOsc1Width','synOsc1PwmDepth','synOsc1PwmRate',       // step 2: own width/PWM/rate, only while Own PW is on
  'synOsc2Width','synOsc2PwmDepth','synOsc2PwmRate',
  'synOsc3Width','synOsc3PwmDepth','synOsc3PwmRate',
  'synOsc1TexDensity','synOsc1TexRange','synOsc1TexGlide','synOsc1TexSpeed','synOsc1TexShape','synOsc1TexPulse','synOsc1TexSeed','synOsc2TexDensity','synOsc2TexRange','synOsc2TexGlide','synOsc2TexSpeed','synOsc2TexShape','synOsc2TexPulse','synOsc2TexSeed','synOsc3TexDensity','synOsc3TexRange','synOsc3TexGlide','synOsc3TexSpeed','synOsc3TexShape','synOsc3TexPulse','synOsc3TexSeed'];

function _fmtMs(v) { v = +v; return v >= 1000 ? String(+((v / 1000).toFixed(3))) + ' s' : v + ' ms'; }
// L1: the extended-division stores (raw value = beats x 3, step 0.25 = 1/12 beat) show their cycle length in beats:
// whole beats as "6 beats", thirds as "20/3 beats", anything else rounded to two decimals; 0 = off.
function _fmtBeats(v) { v = +v || 0; if (v === 0) return 'off'; if (v % 3 === 0) return (v / 3) + ' beats'; if (Number.isInteger(v)) return v + '/3 beats'; return Math.round((v / 3) * 100) / 100 + ' beats'; }

/** Frequency of a knob value; from 10 kHz on in kHz, so that it fits under the knob. */
function hzText(v) { return Math.round(v) >= 10000 ? Math.round(v / 100) / 10 + ' kHz' : Math.round(v) + ' Hz'; }

// LFO rate (knob value = Hz x 100): more decimals for slow rates, where a cycle of many seconds needs them.
const lfoHzText = (v) => (+v / 100).toFixed(+v < 10 ? 4 : (+v < 100 ? 3 : 2)) + ' Hz';
const SYNTH_FMT = {
  synCutoff:   v => (v < 100 ? Math.round(v * 10) / 10 + ' Hz' : hzText(v)),
  synReso:     v => (+v / 100).toFixed(2),
  synDrive:    v => (+v / 100).toFixed(2),
  synResTrim:  v => v + '%',
  synClipGain: v => v + '%',
  synClipHigh: v => +v === 0 ? 'off' : v + '%',
  synClipLow:  v => +v === 0 ? 'off' : v + '%',
  synFAmt:     v => (v > 0 ? '+' : '') + v + ' ST',
  synFAtt:     _fmtMs,
  synFDec:     _fmtMs,
  synFSus:     v => v + '%',
  synAAtt:     _fmtMs,
  synDrift:    v => +v === 0 ? 'off' : v + '%',
  synACurve:   v => +v === 0 ? 'linear' : (+v > 0 ? 'soft ' : 'fast ') + Math.abs(+v),
  synADec:     _fmtMs,
  synASus:     v => v + '%',
  synRel:      _fmtMs,
  synGate:     v => v + '%',
  synLfoRate:  v => lfoHzText(v),
  synLfoDepth: v => v + ' ct',
  synL1BeatsExt: _fmtBeats, synL2BeatsExt: _fmtBeats,   // L1: extended divisions read out as beats ("6 beats", "20/3 beats", "off")
  synL3BeatsExt: _fmtBeats, synL4BeatsExt: _fmtBeats,
  synOsc3Level: v => v + '%',
  synDetune:   v => (v > 0 ? '+' : '') + v + ' ct',
  synPitch:    v => (v > 0 ? '+' : '') + v + ' ST',
  synOsc1Fine: v => (v > 0 ? '+' : '') + v + ' ct',
  synOsc2Fine: v => (v > 0 ? '+' : '') + v + ' ct',
  synOsc3Fine: v => (v > 0 ? '+' : '') + v + ' ct',
  synOsc3Detune: v => (v > 0 ? '+' : '') + v + ' ct',
  synOsc1Pitch: v => (v > 0 ? '+' : '') + v + ' ST',   // tuning step 1: like the global Transpose
  synOsc2Pitch: v => (v > 0 ? '+' : '') + v + ' ST',
  synOsc3Pitch: v => (v > 0 ? '+' : '') + v + ' ST',
  synOsc1Detune: v => (v > 0 ? '+' : '') + v + ' ct',   // tuning step 1: like the detune of osc 2 / osc 3
  synOsc1Width: v => v + '%',   // step 2: own width/PWM/rate, formatted like the shared ones in the Pulse Shared row
  synOsc1PwmDepth: v => v + '%',
  synOsc1PwmRate: v => (+v / 100).toFixed(2) + ' Hz',
  synOsc2Width: v => v + '%',
  synOsc2PwmDepth: v => v + '%',
  synOsc2PwmRate: v => (+v / 100).toFixed(2) + ' Hz',
  synOsc3Width: v => v + '%',
  synOsc3PwmDepth: v => v + '%',
  synOsc3PwmRate: v => (+v / 100).toFixed(2) + ' Hz',
  synOsc1Oct:  v => (v > 0 ? '+' : '') + v,
  synOsc2Oct:  v => (v > 0 ? '+' : '') + v,
  synOsc3Oct:  v => (v > 0 ? '+' : '') + v,   // D3.4: the octave of osc 3 is a knob like the one of osc 1 / osc 2
  synOsc1Rect: v => v + '%',
  synEnvCurve: v => v + '%',
  synVelAmpCurve: v => v + '%',
  synVelCutAnchor: v => v + '%',
  synGlideCurve: v => v + '%',
  synWheelDepth: v => v + '%',
  synPitchRange: v => v + ' oct',
  synOsc2Rect: v => v + '%',
  synOsc3Rectify: v => v + '%',
  synShape: v => (+v) + '%',
  synShapePhase: v => v + '°',
  synApMix: v => (+v) + '%',
  synApHz: v => (v < 100 ? Math.round(v * 10) / 10 + ' Hz' : hzText(v)),
  synApFb: v => v + '%',
  synApTrack: v => v + '%',
  synOsc1Pan: v => +v === 0 ? 'C' : Math.abs(Math.round(v)) + (v < 0 ? ' L' : ' R'),
  synOsc2Pan: v => +v === 0 ? 'C' : Math.abs(Math.round(v)) + (v < 0 ? ' L' : ' R'),
  synOsc3Pan: v => +v === 0 ? 'C' : Math.abs(Math.round(v)) + (v < 0 ? ' L' : ' R'),
  synOsc1Dbl: v => v + '%',
  synOsc1DblSemi: v => (v > 0 ? '+' : '') + Number(v).toFixed(2) + ' st',
  synOsc1DblPos: v => v + '%',
  synOsc2Dbl: v => v + '%',
  synOsc2DblSemi: v => (v > 0 ? '+' : '') + Number(v).toFixed(2) + ' st',
  synOsc2DblPos: v => v + '%',
  synOsc3Dbl: v => v + '%',
  synOsc3DblSemi: v => (v > 0 ? '+' : '') + Number(v).toFixed(2) + ' st',
  synOsc3DblPos: v => v + '%',
  synOsc1Sat: v => v + '%',
  synOsc1Lp: v => v >= 100 ? 'Off' : Math.round(20 * Math.pow(1100, v / 100)) + ' Hz',
  synOsc2Lp: v => v >= 100 ? 'Off' : Math.round(20 * Math.pow(1100, v / 100)) + ' Hz',
  synOsc3Lp: v => v >= 100 ? 'Off' : Math.round(20 * Math.pow(1100, v / 100)) + ' Hz',
  synOsc2Sat: v => v + '%',
  synOsc3Sat: v => v + '%',
  synOsc1ModFilter: v => v + '%',
  synOsc1ModPitch: v => v + '%',
  synOsc2ModPitch: v => v + '%',
  synOsc3ModPitch: v => v + '%',
  synOsc2ModFilter: v => v + '%',
  synOsc3ModFilter: v => v + '%',
  synOsc1Lvl:  v => v + '%',
  synOsc2Lvl:  v => v + '%',
  synUniVoices: v => String(v),
  synUniDetune: v => v + ' ct',
  synUniSpread: v => v + '%',
  synPan: v => (v == 0 ? 'C' : (v < 0 ? 'L ' : 'R ') + Math.abs(v)),
  synNoise:    v => v + '%',
  synOsc1TexDensity: v => v + '%',
  synOsc1TexRange: v => v + '%',
  synOsc1TexGlide: v => v + '%',
  synOsc1TexSpeed: v => v + '%',
  synOsc1TexShape: v => v + '%',
  synOsc1TexPulse: v => v + '%',
  synOsc1TexSeed: v => String(v),
  synOsc2TexDensity: v => v + '%',
  synOsc2TexRange: v => v + '%',
  synOsc2TexGlide: v => v + '%',
  synOsc2TexSpeed: v => v + '%',
  synOsc2TexShape: v => v + '%',
  synOsc2TexPulse: v => v + '%',
  synOsc2TexSeed: v => String(v),
  synOsc3TexDensity: v => v + '%',
  synOsc3TexRange: v => v + '%',
  synOsc3TexGlide: v => v + '%',
  synOsc3TexSpeed: v => v + '%',
  synOsc3TexShape: v => v + '%',
  synOsc3TexPulse: v => v + '%',
  synOsc3TexSeed: v => String(v),
  synKeyTrack: v => v + '%',
  synVelCut:   v => '+' + v + ' ST',
  synAftertouch: v => (+v === 0 ? 'off' : Number(v).toFixed(2) + ' oct'),
  synBendRange: v => (+v === 0 ? 'off' : Math.round(v) + ' st'),
  synGateLen:  v => Math.round(+v || 1) + ' steps',   // G1: the pattern length, shown in steps
  synGlide:    v => (+v === 0 ? 'off' : _fmtMs(v)),
  synSlide:    _fmtMs,
  synL1Fade:   v => (+v === 0 ? 'off' : _fmtMs(v)),
  synL1Pitch:  v => v + ' ct',
  synL1Amp:    v => v + '%',
  synL1Pwm:    v => v + '%',
  synL2Rate:   v => lfoHzText(v),
  synL2Fade:   v => (+v === 0 ? 'off' : _fmtMs(v)),
  synL2Cut:    v => v + ' ct',
  synL2Pitch:  v => v + ' ct',
  synL2Amp:    v => v + '%',
  synL2Pwm:    v => v + '%',
  synFRel:     v => (+v === 0 ? 'hold' : _fmtMs(v)),
  synL1AmtA:   v => v + '%',
  synL1AmtB:   v => v + '%',
  synL2AmtA:   v => v + '%',
  synL2AmtB:   v => v + '%',
  synL3Rate:   v => lfoHzText(v),
  synL3Fade:   v => (+v === 0 ? 'off' : _fmtMs(v)),
  synL3Delay:  v => (+v === 0 ? 'off' : _fmtMs(v)),
  synL3Smooth: v => v + '%',
  synL3Phase:  v => v + '\u00b0',
  synL3AmtA:   v => v + '%',
  synL3AmtB:   v => v + '%',
  synL4Rate:   v => lfoHzText(v),
  synL4Fade:   v => (+v === 0 ? 'off' : _fmtMs(v)),
  synL4Delay:  v => (+v === 0 ? 'off' : _fmtMs(v)),
  synL4Smooth: v => v + '%',
  synL4Phase:  v => v + '\u00b0',
  synL4AmtA:   v => v + '%',
  synL4AmtB:   v => v + '%',
  synO1EnvDly: _fmtMs, synO1EnvAtt: _fmtMs, synO1EnvDec: _fmtMs, synO1EnvSus: v => v + '%', synO1EnvRel: v => (+v === 0 ? 'hold' : _fmtMs(v)),
  synO2EnvDly: _fmtMs, synO2EnvAtt: _fmtMs, synO2EnvDec: _fmtMs, synO2EnvSus: v => v + '%', synO2EnvRel: v => (+v === 0 ? 'hold' : _fmtMs(v)),
  synO3EnvDly: _fmtMs, synO3EnvAtt: _fmtMs, synO3EnvDec: _fmtMs, synO3EnvSus: v => v + '%', synO3EnvRel: v => (+v === 0 ? 'hold' : _fmtMs(v)),
  synE3Att:    _fmtMs,
  synE3Dec:    _fmtMs,
  synE3Sus:    v => v + '%',
  synE3Rel:    v => (+v === 0 ? 'hold' : _fmtMs(v)),   // release 0 holds the level, like the filter envelope
  synE3AmtA:   v => v + '%',
  synC1Amt:    v => v + '%',
  synOsc1Super: v => +v === 0 ? 'off' : v + ' ct',
  synOsc2Super: v => +v === 0 ? 'off' : v + ' ct',
  synOsc3Super: v => +v === 0 ? 'off' : v + ' ct',
  synC2Amt:    v => v + '%',
  synE3AmtB:   v => v + '%',
  synRingMix:  v => (+v === 0 ? 'off' : v + '%'),
  synRingHz:   v => v + ' Hz',
  synRingFine: v => (v > 0 ? '+' : '') + v + ' ct',
  synL1Delay:  v => (+v === 0 ? 'off' : _fmtMs(v)),
  synL2Delay:  v => (+v === 0 ? 'off' : _fmtMs(v)),
  synL1Smooth: v => v + '%',
  synL2Smooth: v => v + '%',
  synL1Phase:  v => v + '\u00b0',
  synL2Phase:  v => v + '\u00b0',
  synOsc1Wt:   v => v + '%',
  synOsc2Wt:   v => v + '%',
  synOsc3Wt:   v => v + '%',
  synF2Hz:     v => hzText(v),
  synF2Reso:   v => (+v / 100).toFixed(2),
  synF2Follow: v => v + '%',
  synF2Morph:  v => v + '%'
};

function _updateSynthVal(id) {
  const el = document.getElementById(id);
  if (!el) return;
  const span = el.closest('.ctrl')?.querySelector('.val');
  if (span && SYNTH_FMT[id]) span.textContent = SYNTH_FMT[id](el.value);
}

// Noise and distortion types that the interface does not offer: the entries stay in the page and in the parameters,
// they only become visible again while a sound sets one of them (so its value stays recognisable); picking another
// type hides it again.
const HIDDEN_TYPE_OPTIONS = { synNoiseType: ['3'], fxDistType: ['2', '3'] };

function syncHiddenOptions() {
  Object.keys(HIDDEN_TYPE_OPTIONS).forEach((id) => {
    const el = document.getElementById(id);
    if (!el || !el.options) return;
    Array.from(el.options).forEach((opt) => {
      opt.hidden = HIDDEN_TYPE_OPTIONS[id].indexOf(opt.value) >= 0 && opt.value !== el.value;
    });
  });
}

// G1 (2026-12-21, user rule "wir grauen nicht aus, wir hiden"): the pattern length hides the step buttons beyond it -
// hidden, not dimmed, and they keep their place (ev-ghost = visibility:hidden), so the card geometry stays rigid when
// the length changes. The hidden steps keep their value in the DOM and in the payload.
function syncGateLengthVisibility() {
  const el = document.getElementById('synGateLen');
  if (!el) return;
  let n = Math.round(+el.value);
  if (!isFinite(n)) n = 32;
  n = n < 1 ? 1 : (n > 32 ? 32 : n);
  for (let i = 1; i <= 32; ++i) {
    const box = document.getElementById('synGate' + i);
    const label = box && box.closest ? box.closest('.ev-gstep') : null;
    if (label) label.classList.toggle('ev-ghost', i > n);
  }
}

// Drawn LFO curve (lfo-editor.js): JSON points, [] = use the built-in shape.
function _lfoCurve(id) {
  try { const a = JSON.parse(document.getElementById(id).value || '[]'); return Array.isArray(a) ? a : []; } catch (_) { return []; }
}

// Physical values for the C++ engine — key names match bss::SynthParams fields.
function synthPayloadFromUI() {
  const g = id => +document.getElementById(id).value || 0;
  const sel = id => +document.getElementById(id).value;
  return {
    osc1Wave: sel('synOsc1'),
    osc2Wave: sel('synOsc2'),
    osc1On: document.getElementById('synOsc1On').checked,   // D3.3: an oscillator that is off leaves the mix
    osc2On: document.getElementById('synOsc2On').checked,
    osc3On: document.getElementById('synOsc3On').checked,
    osc3Wave: sel('synOsc3Wave'),
    osc3Octave: sel('synOsc3Oct'),
    osc3FineCents: g('synOsc3Fine'),
    osc3DetuneCents: g('synOsc3Detune'),   // D3.3: wide detune of osc 3, like the one of osc 2
    osc3Level: g('synOsc3Level') / 100,
    osc3WtPos: g('synOsc3Wt') / 100,
    osc1Uni: document.getElementById('synOsc1Uni').checked,
    osc2Uni: document.getElementById('synOsc2Uni').checked,
    osc3Uni: document.getElementById('synOsc3Uni').checked,
    osc3LowMode: document.getElementById('synOsc3LowMode').checked,
    osc3ModFilter: g('synOsc3ModFilter') / 100,
    osc3ModTrack: document.getElementById('synOsc3ModTrack').checked,
    osc1LowMode: document.getElementById('synOsc1LowMode').checked,
    osc1ModFilter: g('synOsc1ModFilter') / 100,
    osc1ModTrack: document.getElementById('synOsc1ModTrack').checked,
    osc2LowMode: document.getElementById('synOsc2LowMode').checked,
    osc2ModFilter: g('synOsc2ModFilter') / 100,
    osc2ModTrack: document.getElementById('synOsc2ModTrack').checked,
    osc1Kbd: document.getElementById('synOsc1Kbd').checked,
    osc2Kbd: document.getElementById('synOsc2Kbd').checked,
    osc3Kbd: document.getElementById('synOsc3Kbd').checked,
    cutoffHz: g('synCutoff'),
    resonance: g('synReso') / 100,
    drive: g('synDrive') / 100,
    clipDist: document.getElementById('synClipDist').checked,
    envCurve: g('synEnvCurve') / 100,
    glideCurve: g('synGlideCurve') / 100,
    velAmpCurve: g('synVelAmpCurve') / 100,
    velCutAnchor: g('synVelCutAnchor') / 100,
    clipGain: g('synClipGain') / 100,
    clipHigh: g('synClipHigh') / 100,
    clipLow: g('synClipLow') / 100,
    resTrimAmt: g('synResTrim') / 100,
    fEnvAmtSemi: g('synFAmt'),
    fEnvAttackMs: g('synFAtt'),
    fEnvDecayMs: g('synFDec'),
    fEnvSustain: g('synFSus') / 100,
    aAttackMs: g('synAAtt'),
    aAttackCurve: g('synACurve') / 100,
    drift: g('synDrift') / 100,
    aDecayMs: g('synADec'),
    aSustain: g('synASus') / 100,
    aReleaseMs: g('synRel'),
    lfoRateHz: g('synLfoRate') / 100,
    lfoCents: g('synLfoDepth'),
    osc2DetuneCents: g('synDetune'),
    osc1FineCents: g('synOsc1Fine'),
    osc1Octave: g('synOsc1Oct'),
    osc2FineCents: g('synOsc2Fine'),
    osc2Octave: g('synOsc2Oct'),
    osc1Semi: g('synOsc1Pitch'),      // tuning step 1: pitch in whole semitones per oscillator (-12..+12)
    osc2Semi: g('synOsc2Pitch'),
    osc3Semi: g('synOsc3Pitch'),
    osc1DetuneCents: g('synOsc1Detune'),   // tuning step 1: detuning of osc 1 in cents, like the one of osc 2
    osc1Invert: document.getElementById('synOsc1Inv').checked,
    osc2Invert: document.getElementById('synOsc2Inv').checked,
    osc3Invert: document.getElementById('synOsc3Inv').checked,
    osc1Rectify: g('synOsc1Rect') / 100,
    osc2Rectify: g('synOsc2Rect') / 100,
    osc3Rectify: g('synOsc3Rectify') / 100,
    shape: g('synShape') / 100,
    shapePhase: g('synShapePhase') / 360,
    apMix: g('synApMix') / 100,
    apHz: g('synApHz'),
    apFb: g('synApFb') / 100,
    apTrack: g('synApTrack') / 100,
    osc1Dbl: g('synOsc1Dbl') / 100,
    osc1DblSemi: g('synOsc1DblSemi'),
    osc1DblPos: g('synOsc1DblPos') / 100,
    osc2Dbl: g('synOsc2Dbl') / 100,
    osc2DblSemi: g('synOsc2DblSemi'),
    osc2DblPos: g('synOsc2DblPos') / 100,
    osc3Dbl: g('synOsc3Dbl') / 100,
    osc3DblSemi: g('synOsc3DblSemi'),
    osc3DblPos: g('synOsc3DblPos') / 100,
    osc1Lp: g('synOsc1Lp') / 100,
    osc2Lp: g('synOsc2Lp') / 100,
    osc3Lp: g('synOsc3Lp') / 100,
    shapeCurve: sel('synShapeCurve'),
    shapeDraw: _lfoCurve('synShapeDraw'),
    osc1Pan: g('synOsc1Pan') / 100,
    osc2Pan: g('synOsc2Pan') / 100,
    osc3Pan: g('synOsc3Pan') / 100,
    osc1Phase: g('synOsc1Phase') / 100,
    osc1DblPhase: g('synOsc1DblPhase') / 100,
    osc2Phase: g('synOsc2Phase') / 100,
    osc2DblPhase: g('synOsc2DblPhase') / 100,
    osc3Phase: g('synOsc3Phase') / 100,
    osc3DblPhase: g('synOsc3DblPhase') / 100,
    osc1Sat: g('synOsc1Sat') / 100,
    osc2Sat: g('synOsc2Sat') / 100,
    osc3Sat: g('synOsc3Sat') / 100,
    pitchSemi: g('synPitch'),
    osc1Level: g('synOsc1Lvl') / 100,
    osc2Level: g('synOsc2Lvl') / 100,
    unisonVoices: g('synUniVoices') || 1,
    unisonDetuneCents: g('synUniDetune'),
    unisonSpread: g('synUniSpread') / 100,
    pan: g('synPan') / 100,
    oscPhase: g('synPhase') / 100,
    unisonPhase: g('synUniPhase') / 100,
    unisonInterval: g('synUniInt'),
    polyphony: g('synPoly'),
    osc1SuperCents: g('synOsc1Super'),
    osc2SuperCents: g('synOsc2Super'),
    osc3SuperCents: g('synOsc3Super'),
    ctl1Src: sel('synC1Src'),
    ctl1Cc: g('synC1Cc'),
    ctl1Par: document.getElementById('synC1Par').value || undefined,
    ctl1Dest: sel('synC1Dest'),
    ctl1Amt: g('synC1Amt') / 100,
    ctl2Src: sel('synC2Src'),
    ctl2Cc: g('synC2Cc'),
    ctl2Par: document.getElementById('synC2Par').value || undefined,
    ctl2Dest: sel('synC2Dest'),
    ctl2Amt: g('synC2Amt') / 100,
    glideAuto: document.getElementById('synGlideAuto').checked,
    fm: g('synFm') / 100,
    fm2: g('synFm2') / 100,
    fm3: g('synFm3') / 100,
    ringOsc: document.getElementById('synRingOsc').checked,
    osc1WtSet: sel('synOsc1WtSet'),   // step 2 (ARCHITEKTUR_OSZILLATOREN 5.2): table selection per oscillator
    osc2WtSet: sel('synOsc2WtSet'),
    osc3WtSet: sel('synOsc3WtSet'),
    osc1PulseWidth: g('synOsc1Width') / 100,
    osc1PwmDepth: g('synOsc1PwmDepth') / 100,
    osc1PwmRateHz: g('synOsc1PwmRate') / 100,
    osc2PulseWidth: g('synOsc2Width') / 100,
    osc2PwmDepth: g('synOsc2PwmDepth') / 100,
    osc2PwmRateHz: g('synOsc2PwmRate') / 100,
    osc3PulseWidth: g('synOsc3Width') / 100,
    osc3PwmDepth: g('synOsc3PwmDepth') / 100,
    osc3PwmRateHz: g('synOsc3PwmRate') / 100,
    noiseLevel: g('synNoise') / 100,
    noiseType: sel('synNoiseType'),
    osc1TexDensity: g('synOsc1TexDensity') / 100,
    osc1TexRange: g('synOsc1TexRange') / 100,
    osc1TexGlide: g('synOsc1TexGlide') / 100,
    osc1TexSpeed: g('synOsc1TexSpeed') / 100,
    osc1TexShape: g('synOsc1TexShape') / 100,
    osc1TexPulse: g('synOsc1TexPulse') / 100,
    osc1TexSeed: g('synOsc1TexSeed'),
    osc2TexDensity: g('synOsc2TexDensity') / 100,
    osc2TexRange: g('synOsc2TexRange') / 100,
    osc2TexGlide: g('synOsc2TexGlide') / 100,
    osc2TexSpeed: g('synOsc2TexSpeed') / 100,
    osc2TexShape: g('synOsc2TexShape') / 100,
    osc2TexPulse: g('synOsc2TexPulse') / 100,
    osc2TexSeed: g('synOsc2TexSeed'),
    osc3TexDensity: g('synOsc3TexDensity') / 100,
    osc3TexRange: g('synOsc3TexRange') / 100,
    osc3TexGlide: g('synOsc3TexGlide') / 100,
    osc3TexSpeed: g('synOsc3TexSpeed') / 100,
    osc3TexShape: g('synOsc3TexShape') / 100,
    osc3TexPulse: g('synOsc3TexPulse') / 100,
    osc3TexSeed: g('synOsc3TexSeed'),
    osc1WtPos: g('synOsc1Wt') / 100,
    osc2WtPos: g('synOsc2Wt') / 100,
    filter2Mode: sel('synF2Mode'),
    filter2Hz: g('synF2Hz'),
    filter2Reso: g('synF2Reso') / 100,
    filter2Follow: g('synF2Follow') / 100,
    filter2Parallel: document.getElementById('synF2Par').checked,
    filter2MorphOn: document.getElementById('synF2MorphOn').checked,
    filter2Morph: g('synF2Morph') / 100,
    filterMode: sel('synFiltMode'),
    keyTrack: g('synKeyTrack') / 100,
    velToCutoffSemi: g('synVelCut'),
    aftertouchOct: g('synAftertouch'),   // channel pressure opens the filter by this many octaves at full deflection
    bendRangeSemi: g('synBendRange'),    // pitch bend moves by this many semitones at full wheel deflection
    glideMs: g('synGlide'),
    slideMs: g('synSlide') || 70,
    oscSync: document.getElementById('synSync').checked,
    gateOn: document.getElementById('synGateOn').checked,   // step gate (see SynthParams): rate and the 32 steps
    gateRate: sel('synGateRate'),
    gateStep1: document.getElementById('synGate1').checked,
    gateStep2: document.getElementById('synGate2').checked,
    gateStep3: document.getElementById('synGate3').checked,
    gateStep4: document.getElementById('synGate4').checked,
    gateStep5: document.getElementById('synGate5').checked,
    gateStep6: document.getElementById('synGate6').checked,
    gateStep7: document.getElementById('synGate7').checked,
    gateStep8: document.getElementById('synGate8').checked,
    gateStep9: document.getElementById('synGate9').checked,
    gateStep10: document.getElementById('synGate10').checked,
    gateStep11: document.getElementById('synGate11').checked,
    gateStep12: document.getElementById('synGate12').checked,
    gateStep13: document.getElementById('synGate13').checked,
    gateStep14: document.getElementById('synGate14').checked,
    gateStep15: document.getElementById('synGate15').checked,
    gateStep16: document.getElementById('synGate16').checked,
    gateStep17: document.getElementById('synGate17').checked,
    gateStep18: document.getElementById('synGate18').checked,
    gateStep19: document.getElementById('synGate19').checked,
    gateStep20: document.getElementById('synGate20').checked,
    gateStep21: document.getElementById('synGate21').checked,
    gateStep22: document.getElementById('synGate22').checked,
    gateStep23: document.getElementById('synGate23').checked,
    gateStep24: document.getElementById('synGate24').checked,
    gateStep25: document.getElementById('synGate25').checked,
    gateStep26: document.getElementById('synGate26').checked,
    gateStep27: document.getElementById('synGate27').checked,
    gateStep28: document.getElementById('synGate28').checked,
    gateStep29: document.getElementById('synGate29').checked,
    gateStep30: document.getElementById('synGate30').checked,
    gateStep31: document.getElementById('synGate31').checked,
    gateStep32: document.getElementById('synGate32').checked,
    gateLength: g('synGateLen'),            // G1 (2026-12-21): pattern length in steps (1..32); the pattern runs over the first gateLength steps and starts again
    osc1ModPitch: g('synOsc1ModPitch') / 100,
    osc2ModPitch: g('synOsc2ModPitch') / 100,
    osc3ModPitch: g('synOsc3ModPitch') / 100,
    wheelDepth: g('synWheelDepth') / 100,
    osc3Sync: document.getElementById('synOsc3Sync').checked,
    mono: document.getElementById('synMono').checked,
    legato: document.getElementById('synLegato').checked,
    lfo1Shape: sel('synL1Shape'),
    lfo1SyncDiv: sel('synL1Sync'),
    lfo1BeatsExt: g('synL1BeatsExt') / 3,   // B2: extended division in beats per cycle (raw value = beats x 3); 0 = the Sync list decides
    lfo1FadeInMs: g('synL1Fade'),
    lfo1PitchCents: g('synL1Pitch'),
    lfo1AmpDepth: g('synL1Amp') / 100,
    lfo1PwmDepth: g('synL1Pwm') / 100,
    lfoOn: document.getElementById('synL1On').checked,
    lfo2On: document.getElementById('synL2On').checked,
    lfo2RateHz: g('synL2Rate') / 100,
    lfo2Shape: sel('synL2Shape'),
    lfo2SyncDiv: sel('synL2Sync'),
    lfo2BeatsExt: g('synL2BeatsExt') / 3,   // B2, like lfo1BeatsExt
    lfo2FadeInMs: g('synL2Fade'),
    lfo2CutoffCents: g('synL2Cut'),
    lfo2PitchCents: g('synL2Pitch'),
    lfo2AmpDepth: g('synL2Amp') / 100,
    lfo2PwmDepth: g('synL2Pwm') / 100,
    fEnvReleaseMs: g('synFRel'),
    lfo1Trig: sel('synL1Trig'),
    lfo1DelayMs: g('synL1Delay'),
    lfo1Smooth: g('synL1Smooth') / 100,
    lfo1Phase: g('synL1Phase') / 360,
    lfo1Curve: _lfoCurve('synL1Curve'),
    lfo2Trig: sel('synL2Trig'),
    lfo2DelayMs: g('synL2Delay'),
    lfo2Smooth: g('synL2Smooth') / 100,
    lfo2Phase: g('synL2Phase') / 360,
    lfo2Curve: _lfoCurve('synL2Curve'),
    ringMix: g('synRingMix') / 100,
    ringHz: g('synRingHz'),
    ringFineCents: g('synRingFine'),
    ringFollow: document.getElementById('synRingFollow').checked,
    lfo1DestA: sel('synL1DestA'),
    lfo1AmtA: g('synL1AmtA') / 100,
    lfo1DestB: sel('synL1DestB'),
    lfo1AmtB: g('synL1AmtB') / 100,
    lfo2DestA: sel('synL2DestA'),
    lfo2AmtA: g('synL2AmtA') / 100,
    lfo2DestB: sel('synL2DestB'),
    lfo2AmtB: g('synL2AmtB') / 100,
    lfo3On: document.getElementById('synL3On').checked,
    lfo3RateHz: g('synL3Rate') / 100,
    lfo3Shape: sel('synL3Shape'),
    lfo3SyncDiv: sel('synL3Sync'),
    lfo3BeatsExt: g('synL3BeatsExt') / 3,   // like lfo1BeatsExt
    lfo3FadeInMs: g('synL3Fade'),
    lfo3Trig: sel('synL3Trig'),
    lfo3DelayMs: g('synL3Delay'),
    lfo3Smooth: g('synL3Smooth') / 100,
    lfo3Phase: g('synL3Phase') / 360,
    lfo3Curve: _lfoCurve('synL3Curve'),
    lfo3DestA: sel('synL3DestA'),
    lfo3AmtA: g('synL3AmtA') / 100,
    lfo3DestB: sel('synL3DestB'),
    lfo3AmtB: g('synL3AmtB') / 100,
    lfo4On: document.getElementById('synL4On').checked,
    lfo4RateHz: g('synL4Rate') / 100,
    lfo4Shape: sel('synL4Shape'),
    lfo4SyncDiv: sel('synL4Sync'),
    lfo4BeatsExt: g('synL4BeatsExt') / 3,   // like lfo1BeatsExt
    lfo4FadeInMs: g('synL4Fade'),
    lfo4Trig: sel('synL4Trig'),
    lfo4DelayMs: g('synL4Delay'),
    lfo4Smooth: g('synL4Smooth') / 100,
    lfo4Phase: g('synL4Phase') / 360,
    lfo4Curve: _lfoCurve('synL4Curve'),
    lfo4DestA: sel('synL4DestA'),
    lfo4AmtA: g('synL4AmtA') / 100,
    lfo4DestB: sel('synL4DestB'),
    lfo4AmtB: g('synL4AmtB') / 100,
    env3Invert: document.getElementById('synE3Inv').checked,
    osc1EnvOn: document.getElementById('synO1EnvOn').checked,
    osc1EnvDelayMs: g('synO1EnvDly'),
    osc1EnvAttackMs: g('synO1EnvAtt'),
    osc1EnvDecayMs: g('synO1EnvDec'),
    osc1EnvSustain: g('synO1EnvSus') / 100,
    osc1EnvReleaseMs: g('synO1EnvRel'),
    osc1EnvCurve: g('synO1EnvCurve'),
    osc2EnvOn: document.getElementById('synO2EnvOn').checked,
    osc2EnvDelayMs: g('synO2EnvDly'),
    osc2EnvAttackMs: g('synO2EnvAtt'),
    osc2EnvDecayMs: g('synO2EnvDec'),
    osc2EnvSustain: g('synO2EnvSus') / 100,
    osc2EnvReleaseMs: g('synO2EnvRel'),
    osc2EnvCurve: g('synO2EnvCurve'),
    osc3EnvOn: document.getElementById('synO3EnvOn').checked,
    osc3EnvDelayMs: g('synO3EnvDly'),
    osc3EnvAttackMs: g('synO3EnvAtt'),
    osc3EnvDecayMs: g('synO3EnvDec'),
    osc3EnvSustain: g('synO3EnvSus') / 100,
    osc3EnvReleaseMs: g('synO3EnvRel'),
    osc3EnvCurve: g('synO3EnvCurve'),
    env3AttackMs: g('synE3Att'),
    env3DecayMs: g('synE3Dec'),
    env3Sustain: g('synE3Sus') / 100,
    env3ReleaseMs: g('synE3Rel'),
    env3DestA: sel('synE3DestA'),
    env3AmtA: g('synE3AmtA') / 100,
    env3DestB: sel('synE3DestB'),
    env3AmtB: g('synE3AmtB') / 100,
    pitchModRange: g('synPitchRange'),   // octaves the pitch targets span at amount 1.0
    lfo1Quantize: document.getElementById('synL1Quant').checked,   // Z2.4: snap the held S&H value to the scale on the pitch targets only
    lfo2Quantize: document.getElementById('synL2Quant').checked,
    scaleRoot: sel('synScaleRoot'),
    scaleType: sel('synScaleType')   // Z2.4: the grid - root pitch class (C = 0) and scale type (chromatic, major, minor, pentatonic)
  };
}

// Migration of sounds saved before osc 3 replaced the sub oscillator: map the old synSub* keys onto the new synOsc3*
// keys so old projects and user sounds keep their sound. Explicit synOsc3* keys win; a missing key takes the value the
// old SYNTH_BASE had (sub on, sine, octave -1, level 45 %). A sub that was on with unisonVoices >= 2 ran as one single
// voice: the migrated osc 3 keeps exactly that with synOsc3Uni = false. Idempotent — data without sub keys passes through.
function migrateLegacySubKeys(vals) {
  if (!vals || typeof vals !== 'object') return vals;
  const OLD = { synSubOn: 1, synSubWave: 0, synSubOct: -1, synSub: 45 };   // the SYNTH_BASE of before the migration
  const MAP = { synSubOn: 'synOsc3On', synSubWave: 'synOsc3Wave', synSubOct: 'synOsc3Oct', synSub: 'synOsc3Level' };
  if (!Object.keys(MAP).some((old) => old in vals)) return vals;
  for (const old of Object.keys(MAP))
  {
    const neu = MAP[old];
    if (!(neu in vals)) vals[neu] = old in vals ? vals[old] : OLD[old];
    delete vals[old];
  }
  // The unison rule of the migration: single voice outside the loop, like the sub was.
  if (!('synOsc3Uni' in vals) && Number(vals.synOsc3On) > 0
      && Number('synUniVoices' in vals ? vals.synUniVoices : 1) >= 2) vals.synOsc3Uni = 0;
  return vals;
}

// Migration of sounds saved while the wavetable table was still shared: the old shared key held one table for every
// oscillator whose own selection was "Shared" (-1). Each oscillator now carries its own table (0..5), so a missing or
// -1 selection takes the old shared value; an explicit own table wins. Idempotent — data without the old key passes through.
function migrateSharedTable(vals) {
  if (!vals || typeof vals !== 'object') return vals;
  const SHARED = { synWtSet: ['synOsc1WtSet', 'synOsc2WtSet', 'synOsc3WtSet'] };   // old shared key -> per-oscillator keys
  for (const old of Object.keys(SHARED))
  {
    if (!(old in vals)) continue;
    const shared = Number(vals[old]);
    for (const id of SHARED[old])
      if (!(id in vals) || Number(vals[id]) < 0) vals[id] = shared;
    delete vals[old];
  }
  return vals;
}

// Migration of sounds saved while pulse width / PWM depth / PWM rate were shared and an "Own PW" switch chose per
// oscillator: an oscillator whose switch was off (or missing) takes the old shared values, one with the switch on keeps
// its own. Every oscillator carries its own three values now. Idempotent — data without the old keys passes through.
function migrateSharedPulse(vals) {
  if (!vals || typeof vals !== 'object') return vals;
  // old key -> field of the per-oscillator keys (synOsc<n><field>); built from parts so no engine control id appears here
  const SHARED = { ['syn' + 'PulseW']: ['Width', 50], ['syn' + 'PwmDepth']: ['PwmDepth', 0], ['syn' + 'PwmRate']: ['PwmRate', 30] };
  const ownKey = (n) => 'syn' + 'Osc' + n + 'OwnPw';
  const old = Object.keys(SHARED).concat([1, 2, 3].map(ownKey));
  if (!old.some((k) => k in vals)) return vals;
  for (let n = 1; n <= 3; n++)
  {
    if (Number(vals[ownKey(n)]) > 0) continue;
    for (const k of Object.keys(SHARED)) vals['syn' + 'Osc' + n + SHARED[k][0]] = k in vals ? vals[k] : SHARED[k][1];
  }
  for (const k of old) delete vals[k];
  return vals;
}

// Migration of data that selects the special wave of oscillator 3 in its own key (synOsc3Special: 1 = 25 % pulse,
// 2 = white noise, 3 = pink noise): that value is the wave of oscillator 3 (10 / 8 / 9) and replaces its wave
// selection; 0 means the wave selection stands. Idempotent - data without the key passes through.
function migrateOsc3Special(vals) {
  if (!vals || typeof vals !== 'object') return vals;
  const key = 'syn' + 'Osc3Special';   // built from parts so no engine control id appears here
  if (!(key in vals)) return vals;
  const wave = { 1: 10, 2: 8, 3: 9 }[Number(vals[key])];
  if (wave !== undefined) vals.synOsc3Wave = wave;
  delete vals[key];
  return vals;
}

// Sent before the two pushes above and below when another sound is chosen (not for knob moves).
function pushSoundChange() {
  if (_pageBooting) return;
  if (typeof hostBridge === 'undefined' || !hostBridge.isEmbedded) return;
  try { hostBridge.send('soundChange', { synth: synthPayloadFromUI(), fx: fxPayloadFromUI() }); } catch (e) { console.error(e); }
}

function pushSynthParams() {
  if (typeof hostBridge === 'undefined' || !hostBridge.isEmbedded) return;
  try { hostBridge.send('synthParams', synthPayloadFromUI()); syncHostParams(); } catch (e) { console.error(e); }
}

// =========================================
// HOST PARAMETERS: every Engine control is a parameter of the plugin (dsp/HostParams.h), so the host can automate it.
let _hostSeen = null;      // control values the plugin knows
const _hostEdited = {};    // id -> time of the last change made here

function hostParamIds() {
  return SYNTH_KNOBS.concat(FX_KNOBS, ['synOsc1', 'synOsc2', 'synOsc1On', 'synOsc2On', 'synOsc3On', 'synOsc3Wave', 'synOsc3LowMode', 'synOsc3ModTrack', 'synGateRate'])
    .filter((id) => id !== 'synC1Par' && id !== 'synC2Par' && id !== 'synL1Curve' && id !== 'synL2Curve' && id !== 'synL3Curve' && id !== 'synL4Curve' && id !== 'synShapeDraw');   // the drawn curves are no single value
}
function _hostValue(el) { return el.type === 'checkbox' ? (el.checked ? 1 : 0) : +el.value; }

/** Sends the controls that changed since the last call. */
// While the page starts, its controls hold start values, not choices of the user: they must neither replace the sound
// the DAW already has nor cut what is playing. app.js ends this phase.
let _pageBooting = false;
function setPageBooting(on) { _pageBooting = !!on; }

function syncHostParams() {
  if (typeof hostBridge === 'undefined' || !hostBridge.isEmbedded) return;
  const first = !_hostSeen;
  if (first) _hostSeen = {};
  const values = {};
  for (const id of hostParamIds()) {
    const el = document.getElementById(id);
    if (!el) continue;
    const v = _hostValue(el);
    if (_hostSeen[id] === v) continue;
    values[id] = _hostSeen[id] = v;
    if (!first && !_pageBooting) _hostEdited[id] = Date.now();
  }
  if (Object.keys(values).length) hostBridge.send('paramEdit', { values, notify: !first && !_pageBooting });
}

/** Values set by the host (automation, state load): shows them. The plugin's synth has them already. */
function applyHostParams(values) {
  if (!values) return;
  let changed = false;
  for (const id of Object.keys(values)) {
    const el = document.getElementById(id);
    if (!el || Date.now() - (_hostEdited[id] || 0) < 500) continue;   // a knob being turned is not pulled back
    const v = Math.round(+values[id]);
    if (_hostValue(el) !== v) {
      if (el.type === 'checkbox') el.checked = v > 0; else el.value = String(v);
      changed = true;
      if (window.knobRefresh && window.knobRefresh[id]) window.knobRefresh[id]();
      _updateSynthVal(id);
      _updateFxVal(id);
    }
    if (_hostSeen) _hostSeen[id] = _hostValue(el);
  }
  if (!changed) return;
  syncHiddenOptions();
  syncFxPresets();
  if (typeof syncGateLengthVisibility === 'function') syncGateLengthVisibility();   // G1: an automated length hides the step buttons beyond it
  if (typeof window.engineViewRedraw === 'function') window.engineViewRedraw();
  if (typeof scheduleCacheState === 'function') scheduleCacheState();
}
if (typeof hostBridge !== 'undefined' && hostBridge.on) hostBridge.on('hostParams', (p) => applyHostParams(p && p.values));

/** Id of the parameter control at this element: the control itself, or the one of its knob or switch box. */
function hostParamIdAt(target) {
  if (!target || !target.closest) return null;
  const box = target.closest('select, input, label.ev-switch, .ctrl');
  if (!box) return null;
  const ids = hostParamIds();
  const el = box.matches('select, input') ? box : (box.querySelector('input[type=range]') || box.querySelector('input, select'));
  return el && ids.includes(el.id) ? el.id : null;
}

// Right click on an Engine control: the host's menu for that parameter (create automation clip, link a controller).
if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener('contextmenu', (e) => {
    if (typeof hostBridge === 'undefined' || !hostBridge.isEmbedded) return;
    const id = hostParamIdAt(e.target);
    if (!id) return;
    e.preventDefault();
    hostBridge.send('paramMenu', { id });
  });
}

// =========================================
// EFFECT PARAMETERS: the Engine tab controls of the effect chain (StereoFx.h), sent as 'fxParams'.

const FX_KNOBS = ['fxDelayTap2','fxDelayTap2Lvl','fxDelayTap2Pan','fxDelayTap3','fxDelayTap3Lvl','fxDelayTap3Pan','fxDist','fxDelayTime','fxDelayFb','fxDelayMix','fxRevSize','fxRevDamp','fxRevMix',
  'fxChorusMix','fxChorusRate','fxChorusDepth','fxDelaySync','fxDelayPP','fxDelayDamp','fxRevPre','fxRevWidth',
  'fxDelayWowDepth','fxDelayWowRate','fxDelayFlutterDepth','fxDelayFlutterRate','fxDelaySat',
  'fxDistType','fxPhStages','fxPhCenter','fxPhSpread','fxPhMix','fxPhRate','fxPhDepth','fxPhFb','fxFlMix','fxFlRate','fxFlDepth','fxFlFb',
  'fxDistOn','fxChorusOn','fxChorusFb','fxDelayFeed','fxDelayDouble','fxDelayTone','fxPhOn','fxPhTri','fxFlOn','fxDelayOn','fxRevOn','fxLevel',
  'fxDistBoost','fxDistPeak','fxDistLowCut','fxEqOn','fxEqLevel','fxEqFreq','fxEqQ','fxEqTone','fxWidthOn','fxWidth','fxLimOn','fxLimCeiling','fxLimAttack','fxLimRelease','fxCompOn','fxComp','fxCompAtt','fxCompLevel','fxDelaySpread','fxDelayCross','fxDelayStereo','fxDelayLowCut','fxDistTone','fxDistLevel','fxDistMix','fxDistBits','fxDistHold','fxRingOn','fxRing','fxRingHz','fxChorusTime','fxChorusVoices','fxOrder','fxCompRel','fxCompMix','fxRevMod','fxRevModRate','fxRevLowCut','fxRevFreeze','fxChorusSync','fxPhSync','fxFlSync','fxCompMulti','fxCompLow','fxCompMid','fxCompHigh','fxCompUp'];

const FX_FMT = {
  fxDist:      v => v + '%',
  fxDelayTime: _fmtMs,
  fxDelayFb:   v => v + '%',
  fxDelayMix:  v => v + '%',
  fxRevSize:   v => v + '%',
  fxRevDamp:   v => v + '%',
  fxRevMix:    v => v + '%',
  fxLevel:     v => (v > 0 ? '+' : '') + v + ' dB',
  fxChorusMix: v => v + '%',
  fxChorusRate:  v => (v / 100).toFixed(2) + ' Hz',
  fxChorusDepth: v => (v / 10).toFixed(1) + ' ms',
  fxDelayPP:   v => v + '%',
  fxDelayDamp: v => v + '%',
  fxDelayWowDepth:     v => (v / 100).toFixed(2) + ' ms',
  fxDelayWowRate:      v => (v / 100).toFixed(2) + ' Hz',
  fxDelayFlutterDepth: v => (v / 100).toFixed(2) + ' ms',
  fxDelayFlutterRate:  v => (v / 100).toFixed(2) + ' Hz',
  fxDelaySat:      v => v + '%',
  fxDelayTone: v => hzText(v),
  fxChorusFb: v => v + '%',
  fxDelayFeed: v => v + '%',
  fxRevPre:    v => v + ' ms',
  fxRevWidth:  v => v + '%',
  fxPhMix:     v => v + '%',
  fxPhRate:    v => (v / 100).toFixed(2) + ' Hz',
  fxPhDepth:   v => v + '%',
  fxPhFb:      v => v + '%',
  fxPhCenter:  v => v + ' Hz',
  fxPhSpread:  v => v + '%',
  fxFlMix:     v => v + '%',
  fxFlRate:    v => (v / 100).toFixed(2) + ' Hz',
  fxFlDepth:   v => (v / 10).toFixed(1) + ' ms',
  fxFlFb:      v => v + '%',
  fxDelaySpread: v => +v === 0 ? 'off' : (v > 0 ? 'R +' : 'L +') + Math.abs(v) + ' ms',
  fxDelayLowCut: v => +v <= 20 ? 'off' : v + ' Hz',
  fxDelayTap2: v => v + '%', fxDelayTap2Lvl: v => v + '%', fxDelayTap2Pan: v => +v === 0 ? 'C' : (+v < 0 ? 'L ' + -v : 'R ' + +v),
  fxWidth: v => v + '%', fxDelayTap3: v => v + '%', fxDelayTap3Lvl: v => v + '%', fxDelayTap3Pan: v => +v === 0 ? 'C' : (+v < 0 ? 'L ' + -v : 'R ' + +v),
  fxChorusTime: v => (v / 10).toFixed(1) + ' ms',
  fxChorusVoices: v => v,
  fxDistTone:  v => +v >= 20000 ? 'off' : hzText(v),
  fxDistBoost: v => +v === 0 ? 'off' : '+' + v + ' dB',
  fxDistPeak:  v => +v === 0 ? 'off' : v + '%',
  fxDistLowCut: v => +v <= 20 ? 'off' : v + ' Hz',
  fxDistLevel: v => (v > 0 ? '+' : '') + v + ' dB',
  fxDistMix:   v => v + '%',
  fxDistBits:  v => +v === 0 ? 'auto' : v,
  fxDistHold:  v => +v === 0 ? 'auto' : v,
  fxRing:      v => v + '%',
  fxRingHz:    v => v + ' Hz',
  fxComp:      v => v + '%',
  fxCompAtt:   v => (v / 10).toFixed(1) + ' ms',
  fxCompRel:   v => v + ' ms',
  fxCompMix:   v => v + '%',
  fxCompLow:   v => (v > 0 ? '+' : '') + (+v).toFixed(1) + ' dB',
  fxCompMid:   v => (v > 0 ? '+' : '') + (+v).toFixed(1) + ' dB',
  fxCompHigh:  v => (v > 0 ? '+' : '') + (+v).toFixed(1) + ' dB',
  fxCompUp:    v => v + '%',
  fxRevMod:    v => +v === 0 ? 'off' : v + '%',
  fxRevModRate: v => (v / 100).toFixed(2) + ' Hz',
  fxRevLowCut: v => +v <= 20 ? 'off' : v + ' Hz',
  fxCompLevel: v => (v > 0 ? '+' : '') + (+v).toFixed(1) + ' dB',
  synFm:       v => v + '%',
  synFm2:      v => v + '%',
  synFm3:      v => v + '%',
  synUniInt:   v => (v > 0 ? '+' : '') + v + ' ST',
  synPhase:    v => +v === 0 ? 'free' : Math.round(v * 3.6) + '°',
  synUniPhase: v => +v === 0 ? 'free' : v + '%',
  fxEqLevel:   v => (v > 0 ? '+' : '') + (+v).toFixed(1) + ' dB',
  fxEqFreq:    v => hzText(v),
  fxLimCeiling: v => (+v).toFixed(1) + ' dB',
  fxLimAttack:  v => (+v).toFixed(1) + ' ms',
  fxLimRelease: v => Math.round(v) + ' ms',
  fxEqQ:       v => (v / 10).toFixed(1),
  // the corner of the tone filter, the same law as StereoEq::ToneHz
  fxEqTone:    v => +v === 0 ? 'off' : (v < 0 ? 'LP ' + Math.round(20000 * Math.pow(0.01, -v / 100)) : 'HP ' + Math.round(20 * Math.pow(200, v / 100)))
};

// The movable effects by their data-fx name, in the default order (bss::FxSlot). fxOrder is the number of the
// permutation in lexicographic order, 0 = this list (bss::FxOrderDecode).
const FX_SLOTS = ['dist', 'ring', 'comp', 'chorus', 'phaser', 'flanger', 'echo', 'reverb', 'eq'];

function fxOrderNames(code) {
  const left = FX_SLOTS.slice(), out = [];
  let f = 362880;   // 9!
  code = code >= 0 && code < f ? Math.floor(code) : 0;
  while (left.length) {
    f /= left.length;
    out.push(left.splice(Math.floor(code / f), 1)[0]);
    code %= f;
  }
  return out;
}

function fxOrderCode(names) {
  const left = FX_SLOTS.slice();
  let code = 0, f = 362880;
  for (const n of names) {
    const i = left.indexOf(n);
    if (i < 0) continue;
    f /= left.length;
    code += i * f;
    left.splice(i, 1);
  }
  return code;
}

// =========================================
// EFFECT PRESETS: the "Preset" box of an effect group. A preset only moves the controls of its group; it is not a
// parameter and nothing of it is stored. The box shows the preset whose values the controls hold, else "Preset".

// Control units. Every preset sets all controls of its group; Mix is left to the player.
// Echo: saturation raises the loop gain of a quiet repeat by k/tanh(k), k = 1 + 2*Sat/100: with Sat on, Feedback stays low.
const ECHO_PRESET_BASE = {
  fxDelaySync: 2, fxDelayTime: 350, fxDelayFb: 45, fxDelayPP: 0, fxDelayDouble: 0, fxDelayCross: 0, fxDelayStereo: 0,
  fxWidth: 100, fxDelayTap2: 50, fxDelayTap2Lvl: 0, fxDelayTap2Pan: 0, fxDelayTap3: 75, fxDelayTap3Lvl: 0, fxDelayTap3Pan: 0,
  fxDelaySpread: 0, fxDelayLowCut: 20, fxDelayFeed: 0, fxDelayTone: 20000, fxDelayDamp: 30, fxDelaySat: 0,
  fxDelayWowDepth: 0, fxDelayWowRate: 50, fxDelayFlutterDepth: 0, fxDelayFlutterRate: 700
};
const ECHO_PRESETS = {
  'Quarter':       {},
  'Dotted Eighth': { fxDelaySync: 3, fxDelayFb: 50 },
  'Ping-Pong':     { fxDelaySync: 4, fxDelayFb: 55, fxDelayPP: 100 },
  'Cross Dotted':  { fxDelaySync: 3, fxDelayFb: 55, fxDelayCross: 1, fxDelayStereo: 1, fxDelaySpread: 20 },
  'Double Time':   { fxDelaySync: 4, fxDelayFb: 45, fxDelayDouble: 1 },
  'Wide':          { fxDelayFb: 40, fxDelaySpread: 30, fxDelayDamp: 25 },
  'Tape Warm':     { fxDelaySync: 3, fxDelayFb: 32, fxDelaySat: 20, fxDelayDamp: 45, fxDelayTone: 6000,
                     fxDelayWowDepth: 40 },
  'Worn Tape':     { fxDelayFb: 30, fxDelaySat: 35, fxDelayDamp: 60, fxDelayTone: 3500, fxDelayLowCut: 120,
                     fxDelayWowDepth: 150, fxDelayWowRate: 80, fxDelayFlutterDepth: 30 },
  'Slapback':      { fxDelaySync: 0, fxDelayTime: 110, fxDelayFb: 5, fxDelaySat: 15, fxDelayTone: 7000 },
  'Berlin Drone':  { fxDelaySync: 7, fxDelayFb: 50, fxDelaySat: 30, fxDelayDamp: 55, fxDelayTone: 5000, fxDelayLowCut: 100,
                     fxDelayWowDepth: 45, fxDelayFlutterDepth: 10 },
  'Dub':           { fxDelayFb: 42, fxDelaySat: 25, fxDelayDamp: 50, fxDelayTone: 2200, fxDelayLowCut: 400 },
  'Endless':       { fxDelaySync: 1, fxDelayFb: 96, fxDelayDamp: 15, fxDelayLowCut: 80 },
  'Multitap':      { fxDelaySync: 0, fxDelayTime: 1000, fxDelayFb: 50, fxDelayTone: 8000, fxDelayPP: 0, fxDelayTap2: 48, fxDelayTap2Lvl: 100,
                     fxDelayTap2Pan: 80, fxDelayTap3: 73, fxDelayTap3Lvl: 100, fxDelayTap3Pan: -80 }
};

// Rate in 1/100 Hz, Depth and Time in 1/10 ms.
const CHORUS_PRESET_BASE = { fxChorusSync: 0, fxChorusRate: 60, fxChorusDepth: 30, fxChorusFb: 0, fxChorusTime: 140, fxChorusVoices: 3 };
const CHORUS_PRESETS = {
  'Classic':         {},
  'Strings':         { fxChorusRate: 65, fxChorusDepth: 40, fxChorusTime: 110 },
  'Wide':            { fxChorusRate: 30, fxChorusDepth: 50, fxChorusTime: 220, fxChorusVoices: 2 },
  'Slow Drift':      { fxChorusRate: 12, fxChorusDepth: 80, fxChorusTime: 180, fxChorusVoices: 4 },
  'Fast Wobble':     { fxChorusRate: 480, fxChorusDepth: 15, fxChorusTime: 80, fxChorusVoices: 1 },
  'Doubling':        { fxChorusRate: 20, fxChorusDepth: 15, fxChorusTime: 280, fxChorusVoices: 1 },
  'Metallic':        { fxChorusRate: 25, fxChorusDepth: 25, fxChorusTime: 60, fxChorusFb: 70, fxChorusVoices: 2 }
};
const PHASER_PRESET_BASE = { fxPhSync: 0, fxPhStages: 6, fxPhCenter: 600, fxPhSpread: 100, fxPhTri: 0, fxPhRate: 30, fxPhDepth: 60, fxPhFb: 40 };
const PHASER_PRESETS = {
  'Classic':      {},
  'Slow Sweep':   { fxPhCenter: 700, fxPhRate: 6, fxPhDepth: 85 },
  'Deep Jet':     { fxPhStages: 12, fxPhRate: 15, fxPhDepth: 90, fxPhFb: 75 },
  'Stereo Swirl': { fxPhStages: 4, fxPhRate: 80, fxPhDepth: 70 },
  'Vintage':      { fxPhStages: 4, fxPhSpread: 0, fxPhTri: 1, fxPhRate: 45, fxPhFb: 10 },
  'Resonant':     { fxPhStages: 8, fxPhCenter: 900, fxPhRate: 10, fxPhFb: 90 }
};
const FLANGER_PRESET_BASE = { fxFlSync: 0, fxFlRate: 20, fxFlDepth: 20, fxFlFb: 50 };
const FLANGER_PRESETS = {
  'Classic':   {},
  'Slow Comb': { fxFlRate: 6, fxFlDepth: 35, fxFlFb: 60 },
  'Jet':       { fxFlRate: 15, fxFlDepth: 45, fxFlFb: 85 },
  'Metallic':  { fxFlRate: 4, fxFlDepth: 5, fxFlFb: 90 },
  'Vibe':      { fxFlRate: 180, fxFlDepth: 10, fxFlFb: 15 }
};
const REVERB_PRESET_BASE = { fxRevSize: 60, fxRevDamp: 50, fxRevPre: 0, fxRevWidth: 100, fxRevMod: 0, fxRevModRate: 50, fxRevLowCut: 20, fxRevFreeze: 0 };
const REVERB_PRESETS = {
  'Room':          { fxRevSize: 20, fxRevDamp: 60, fxRevWidth: 70 },
  'Plate':         { fxRevSize: 50, fxRevDamp: 15, fxRevPre: 10 },
  'Hall':          { fxRevSize: 70, fxRevDamp: 45, fxRevPre: 25 },
  'Cathedral':     { fxRevSize: 85, fxRevPre: 45 },
  'Swaying Space': { fxRevSize: 90, fxRevDamp: 25, fxRevPre: 30, fxRevMod: 70, fxRevModRate: 80, fxRevLowCut: 250 },
  'Bright Air':    { fxRevSize: 75, fxRevDamp: 5, fxRevPre: 20 },
  'Ambient Wash':  { fxRevSize: 92, fxRevDamp: 35, fxRevPre: 30, fxRevMod: 40, fxRevModRate: 40, fxRevLowCut: 150 },
  'Dark Cave':     { fxRevSize: 88, fxRevDamp: 90, fxRevPre: 60 },
  'Endless Space': { fxRevSize: 100, fxRevDamp: 30 }
};
// Attack in 1/10 ms, Level in dB.
const COMP_PRESET_BASE = { fxComp: 25, fxCompAtt: 200, fxCompRel: 150, fxCompLevel: 1, fxCompMix: 100, fxCompMulti: 0, fxCompLow: 0, fxCompMid: 0, fxCompHigh: 0, fxCompUp: 0 };
const COMP_PRESETS = {
  'Gentle': {},
  'Glue':   { fxComp: 40, fxCompAtt: 300, fxCompLevel: 3 },
  'Punch':  { fxComp: 55, fxCompAtt: 600, fxCompLevel: 5 },
  'Squash': { fxComp: 90, fxCompAtt: 20, fxCompLevel: 15 },
  'Dense':  { fxComp: 45, fxCompAtt: 100, fxCompLevel: 3, fxCompMulti: 1, fxCompUp: 50 }
};

// sel: the box; on: the switch of the group; mix: raised to mixDefault when it is 0
const FX_PRESET_GROUPS = {
  comp:    { sel: 'compPreset',    on: 'fxCompOn',   base: COMP_PRESET_BASE,    presets: COMP_PRESETS },
  chorus:  { sel: 'chorusPreset',  on: 'fxChorusOn', base: CHORUS_PRESET_BASE,  presets: CHORUS_PRESETS,  mix: 'fxChorusMix', mixDefault: 50 },
  phaser:  { sel: 'phaserPreset',  on: 'fxPhOn',     base: PHASER_PRESET_BASE,  presets: PHASER_PRESETS,  mix: 'fxPhMix',     mixDefault: 50 },
  flanger: { sel: 'flangerPreset', on: 'fxFlOn',     base: FLANGER_PRESET_BASE, presets: FLANGER_PRESETS, mix: 'fxFlMix',     mixDefault: 50 },
  echo:    { sel: 'echoPreset',    on: 'fxDelayOn',  base: ECHO_PRESET_BASE,    presets: ECHO_PRESETS,    mix: 'fxDelayMix',  mixDefault: 25 },
  reverb:  { sel: 'revPreset',     on: 'fxRevOn',    base: REVERB_PRESET_BASE,  presets: REVERB_PRESETS,  mix: 'fxRevMix',    mixDefault: 25 }
};

function fxPresetValues(group, name) { const g = FX_PRESET_GROUPS[group]; return Object.assign({}, g.base, g.presets[name]); }

/** Name of the preset the controls of the group stand on, '' when none. With Echo Sync on, the Time knob has no effect. */
function fxPresetMatch(group) {
  const read = id => { const el = document.getElementById(id); return !el ? NaN : el.type === 'checkbox' ? (el.checked ? 1 : 0) : +el.value; };
  return Object.keys(FX_PRESET_GROUPS[group].presets).find(name => {
    const v = fxPresetValues(group, name);
    return Object.keys(v).every(id => (id === 'fxDelayTime' && v.fxDelaySync > 0) || read(id) === v[id]);
  }) || '';
}

function syncFxPreset(group) {
  const sel = document.getElementById(FX_PRESET_GROUPS[group].sel);
  if (sel) sel.value = fxPresetMatch(group);
}
function syncFxPresets() { Object.keys(FX_PRESET_GROUPS).forEach(syncFxPreset); }

/** Sets the controls of a group to a preset and switches the effect on. A Mix of 0 is raised so that it can be heard. */
function applyFxPreset(group, name) {
  const g = FX_PRESET_GROUPS[group];
  if (!g || !g.presets[name]) return;
  const vals = Object.assign({ [g.on]: 1 }, fxPresetValues(group, name));
  if (g.mix && +document.getElementById(g.mix).value === 0) vals[g.mix] = g.mixDefault;
  for (const id of Object.keys(vals)) {
    const el = document.getElementById(id);
    if (!el) continue;
    if (el.type === 'checkbox') el.checked = !!vals[id]; else el.value = String(vals[id]);
    if (window.knobRefresh && window.knobRefresh[id]) window.knobRefresh[id]();
    _updateFxVal(id);
  }
  syncFxPreset(group);
  pushFxParams();
  if (typeof scheduleCacheState === 'function') scheduleCacheState();
  if (typeof window.engineViewRedraw === 'function') window.engineViewRedraw();
}

function initFxPresets() {
  Object.keys(FX_PRESET_GROUPS).forEach(group => {
    const g = FX_PRESET_GROUPS[group], sel = document.getElementById(g.sel);
    if (!sel || !sel.addEventListener) return;
    sel.addEventListener('change', () => applyFxPreset(group, sel.value));
    Object.keys(g.base).forEach(id => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('input', () => syncFxPreset(group));
      el.addEventListener('change', () => syncFxPreset(group));
    });
    syncFxPreset(group);
  });
}

function _updateFxVal(id) {
  const el = document.getElementById(id);
  if (!el) return;
  const span = el.closest('.ctrl')?.querySelector('.val');
  if (span && FX_FMT[id]) span.textContent = FX_FMT[id](el.value);
}


// Physical values for the C++ engine — key names match bss::FxParams fields.
function fxPayloadFromUI() {
  const g = id => +document.getElementById(id).value || 0;
  const on = id => document.getElementById(id).checked;
  return {
    distAmount:    g('fxDist') / 100,
    delayTimeMs:   g('fxDelayTime'),
    delayFeedback: g('fxDelayFb') / 100,
    delayMix:      g('fxDelayMix') / 100,
    revSize:       g('fxRevSize') / 100,
    revDamp:       g('fxRevDamp') / 100,
    revMix:        g('fxRevMix') / 100,
    chorusMix:     g('fxChorusMix') / 100,
    chorusRateHz:  g('fxChorusRate') / 100,
    chorusDepthMs: g('fxChorusDepth') / 10,
    delaySyncDiv:  g('fxDelaySync'),
    delayPingPong: g('fxDelayPP') / 100,
    delayDamp:     g('fxDelayDamp') / 100,
    delayWowDepthMs:     g('fxDelayWowDepth') / 100,
    delayWowRateHz:      g('fxDelayWowRate') / 100,
    delayFlutterDepthMs: g('fxDelayFlutterDepth') / 100,
    delayFlutterRateHz:  g('fxDelayFlutterRate') / 100,
    delaySaturate:      g('fxDelaySat') / 100,
    revPreDelayMs: g('fxRevPre'),
    revWidth:      g('fxRevWidth') / 100,
    distType:      g('fxDistType'),
    phaserStages:  g('fxPhStages'),
    phaserCenterHz: g('fxPhCenter'),
    phaserSpread:  g('fxPhSpread') / 100,
    phaserTri:     on('fxPhTri'),
    phaserMix:     g('fxPhMix') / 100,
    phaserRateHz:  g('fxPhRate') / 100,
    phaserDepth:   g('fxPhDepth') / 100,
    phaserFeedback: g('fxPhFb') / 100,
    flangerMix:    g('fxFlMix') / 100,
    flangerRateHz: g('fxFlRate') / 100,
    flangerDepthMs: g('fxFlDepth') / 10,
    flangerFeedback: g('fxFlFb') / 100,
    outGainDb:     g('fxLevel'),
    distOn:        on('fxDistOn'),
    chorusOn:      on('fxChorusOn'),
    chorusFeedback: g('fxChorusFb') / 100,
    delayFeed:     g('fxDelayFeed') / 100,
    delayDouble:   on('fxDelayDouble'),
    delayToneHz:   g('fxDelayTone'),
    phaserOn:      on('fxPhOn'),
    flangerOn:     on('fxFlOn'),
    delayOn:       on('fxDelayOn'),
    revOn:         on('fxRevOn'),
    delaySpreadMs: g('fxDelaySpread'),
    delayCross:    on('fxDelayCross'),
    delayStereo:   on('fxDelayStereo'),
    delayLowCutHz: g('fxDelayLowCut'),
    delayTap2Time: g('fxDelayTap2') / 100,
    delayTap2Level: g('fxDelayTap2Lvl') / 100,
    delayTap2Pan: g('fxDelayTap2Pan') / 100,
    delayTap3Time: g('fxDelayTap3') / 100,
    delayTap3Level: g('fxDelayTap3Lvl') / 100,
    delayTap3Pan: g('fxDelayTap3Pan') / 100,
    chorusDelayMs: g('fxChorusTime') / 10,
    chorusVoices:  g('fxChorusVoices'),
    distBoostDb:   g('fxDistBoost'),
    distPeak:      g('fxDistPeak') / 100,
    distLowCutHz:  g('fxDistLowCut'),
    distToneHz:    g('fxDistTone'),
    distLevelDb:   g('fxDistLevel'),
    distMix:       g('fxDistMix') / 100,
    distBits:      g('fxDistBits'),
    distHold:      g('fxDistHold'),
    ringOn:        on('fxRingOn'),
    ringMix:       g('fxRing') / 100,
    ringHz:        g('fxRingHz'),
    compOn:        on('fxCompOn'),
    compAmount:    g('fxComp') / 100,
    compAttackMs:  g('fxCompAtt') / 10,
    compLevelDb:   g('fxCompLevel'),
    eqOn:          on('fxEqOn'),
    eqLevelDb:     g('fxEqLevel'),
    eqFreqHz:      g('fxEqFreq'),
    eqQ:           g('fxEqQ') / 10,
    eqTone:        g('fxEqTone') / 100,
    widthOn:       on('fxWidthOn'),
    width:         g('fxWidth') / 100,
    limOn:         on('fxLimOn'),
    limCeilingDb:  g('fxLimCeiling'),
    limAttackMs:   g('fxLimAttack'),
    limReleaseMs:  g('fxLimRelease'),
    fxOrder:       g('fxOrder'),
    compReleaseMs: g('fxCompRel'),
    compMix:       g('fxCompMix') / 100,
    compMulti:     on('fxCompMulti'),
    compLowDb:     g('fxCompLow'),
    compMidDb:     g('fxCompMid'),
    compHighDb:    g('fxCompHigh'),
    compUp:        g('fxCompUp') / 100,
    revModDepth:   g('fxRevMod') / 100,
    revModRateHz:  g('fxRevModRate') / 100,
    revLowCutHz:   g('fxRevLowCut'),
    revFreeze:     on('fxRevFreeze'),
    chorusSync:    g('fxChorusSync'),
    phaserSync:    g('fxPhSync'),
    flangerSync:   g('fxFlSync')
  };
}

function pushFxParams() {
  if (typeof hostBridge === 'undefined' || !hostBridge.isEmbedded) return;
  try { hostBridge.send('fxParams', fxPayloadFromUI()); syncHostParams(); } catch (e) { console.error(e); }
}

