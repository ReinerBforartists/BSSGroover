// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
// Sound presets of the Engine tab in a Berlin School and ambient palette. A preset holds values of Engine controls;
// everything it leaves out comes from SYNTH_BASE.

// Defaults of all Engine controls; they have to match index.html.
const SYNTH_BASE = {
  synOsc3Special: 0, synGateOn: 0, synGateRate: 2, synGate1: 1, synGate2: 1, synGate3: 1, synGate4: 1, synGate5: 1, synGate6: 1, synGate7: 1, synGate8: 1, synGate9: 1, synGate10: 1, synGate11: 1, synGate12: 1, synGate13: 1, synGate14: 1, synGate15: 1, synGate16: 1,
  synRingMix: 0, synRingHz: 220, synRingFine: 0, synRingFollow: 1,
  synL1DestA: 0, synL1AmtA: 0, synL1DestB: 0, synL1AmtB: 0, synL2DestA: 0, synL2AmtA: 0, synL2DestB: 0, synL2AmtB: 0,
  synL1Trig: 0, synL1Delay: 0, synL1Smooth: 0, synL1Phase: 0, synL1Curve: '', synL2Trig: 0, synL2Delay: 0, synL2Smooth: 0, synL2Phase: 0, synL2Curve: '',
  synOsc1: 1, synOsc2: 1, synCutoff: 950, synReso: 60, synDrive: 180, synResTrim: 100, synOsc1Inv: 0, synOsc2Inv: 0, synOsc3Inv: 0, synClipDist: 0, synEnvMoog: 0, synCutLimit: 0, synMoogVol: 5, synGlideMoog: 0, synVelMoog: 0, synRectMoog: 0, synClipGain: 100, synClipHigh: 116, synClipLow: 116, synFAmt: 12, synFAtt: 350,
  // Osc 3: off by default. The uni flag (switch in the row since D3.2) decides whether osc 3 joins the unison voices;
  // it persists through project files and user sounds like every other value.
  synOsc3On: 0, synOsc3Wave: 1, synOsc3Oct: 0, synOsc3Level: 0, synOsc3Fine: 0, synOsc3Wt: 0, synOsc3Uni: 1,
  // Osc 3 as modulation source (D4): off / 0 = feature silent. Key track defaults on - the measured MMVA source
  // follows the note exactly (D4.1); off = fixed pitch at middle C plus the osc 3 octave/fine.
  synOsc3LowMode: 0, synOsc3ModFilter: 0, synOsc3ModTrack: 1,
  synOsc1LowMode: 0, synOsc1ModFilter: 0, synOsc1ModTrack: 1, synOsc2LowMode: 0, synOsc2ModFilter: 0, synOsc2ModTrack: 1,
  synOsc1Kbd: 1, synOsc2Kbd: 1, synOsc3Kbd: 1, synOsc1ModPitch: 0, synOsc2ModPitch: 0, synOsc3ModPitch: 0, synModPitchWheel: 0,
  // Osc 1/2 octave and fine tuning (D1): 0 = as before; they persist through project files and user sounds like every other value.
  synOsc1Fine: 0, synOsc1Oct: 0, synOsc2Fine: 0, synOsc2Oct: 0,
  // Osc 1/2 on-off switches (D3.3): on by default, so a sound saved before they existed keeps sounding; off takes the
  // oscillator out of the mix while its phase runs on (osc sync).
  synOsc1On: 1, synOsc2On: 1,
  // Osc 3 detune (D3.3): cents like the detune of osc 2; 0 = as before.
  synOsc3Detune: 0,
  // Tuning step 1 (ARCHITEKTUR_OSZILLATOREN): pitch in whole semitones per oscillator and the detune of osc 1;
  // 0 = as before. They persist through project files and user sounds like every other value.
  synOsc1Pitch: 0, synOsc2Pitch: 0, synOsc3Pitch: 0, synOsc1Detune: 0,
  // Step 2 (ARCHITEKTUR_OSZILLATOREN 5.2): table selection per oscillator (-1 = Shared) and "Own PW" with its own
  // width/PWM/rate; the defaults are as before (shared values, Own PW off). They persist like every other value.
  synOsc1WtSet: -1, synOsc2WtSet: -1, synOsc3WtSet: -1,
  synOsc1OwnPw: 0, synOsc2OwnPw: 0, synOsc3OwnPw: 0,
  synOsc1Width: 50, synOsc1PwmDepth: 0, synOsc1PwmRate: 30,
  synOsc2Width: 50, synOsc2PwmDepth: 0, synOsc2PwmRate: 30,
  synOsc3Width: 50, synOsc3PwmDepth: 0, synOsc3PwmRate: 30,
  // Rectify per oscillator (D2): 0 = clean = today's behaviour; all three have a knob in their oscillator row.
  synOsc1Rect: 0, synOsc2Rect: 0, synOsc3Rectify: 0,
  // Saturation per oscillator (D5): 0 = linear = today's behaviour; all three have a knob in their oscillator row.
  synOsc1Sat: 0, synOsc2Sat: 0, synOsc3Sat: 0,
  synFDec: 2500, synFSus: 30, synAAtt: 250, synACurve: 0, synDrift: 0, synADec: 2000, synASus: 70, synRel: 400, synLfoRate: 70, synLfoDepth: 300,
  synDetune: 7, synPitch: 0, synOsc1Lvl: 100, synOsc2Lvl: 100, synUniVoices: 1, synUniDetune: 12, synUniSpread: 80, synPulseW: 50, synPwmDepth: 0, synPwmRate: 30,
  synNoise: 0, synFiltMode: 0, synKeyTrack: 0, synVelCut: 0, synAftertouch: 2, synBendRange: 2, synGlide: 0, synSlide: 70, synSync: 0, synOsc3Sync: 0, synOsc1Uni: 1, synOsc2Uni: 1, synL1Shape: 0, synL1Sync: 0, synL1Fade: 0,
  synL1Pitch: 0, synL1Amp: 0, synL1Pwm: 0, synL2On: 0, synL2Rate: 20, synL2Shape: 0, synL2Sync: 0, synL2Fade: 0, synL2Cut: 0,
  synL2Pitch: 0, synL2Amp: 0, synL2Pwm: 0, synFRel: 0, synL1On: 1, synNoiseType: 0, synWtSet: 0, synOsc1Wt: 0, synOsc2Wt: 0, synF2Mode: 0, synF2Hz: 1200, synF2Reso: 30, synF2Follow: 0, synF2Par: 0, synF2MorphOn: 0, synF2Morph: 50, synMono: 1, synLegato: 0, synGate: 90,
  // B2 (ARBEITSAUFTRAG Teil B): extended LFO division - beats per cycle as a number; raw value = beats x 3,
  // 0 = Off (the Sync list decides). Old sounds carry no key: they keep this default and sound as before.
  synL1BeatsExt: 0, synL2BeatsExt: 0,
  // LFO 3: a third slot source next to LFO 1/2 - off by default; the raw rate value is Hz x 100, like the one of LFO 2.
  synL3On: 0, synL3Rate: 20, synL3Shape: 0, synL3Sync: 0, synL3BeatsExt: 0, synL3Trig: 0, synL3Delay: 0, synL3Fade: 0,
  synL3Smooth: 0, synL3Phase: 0, synL3Curve: '', synL3DestA: 0, synL3AmtA: 0, synL3DestB: 0, synL3AmtB: 0,
  // LFO 4: a fourth slot source with its own state - off by default; the raw rate value is Hz x 100, like the one of LFO 2.
  synL4On: 0, synL4Rate: 20, synL4Shape: 0, synL4Sync: 0, synL4BeatsExt: 0, synL4Trig: 0, synL4Delay: 0, synL4Fade: 0,
  synL4Smooth: 0, synL4Phase: 0, synL4Curve: '', synL4DestA: 0, synL4AmtA: 0, synL4DestB: 0, synL4AmtB: 0,
  // Env 3: a free ADSR with two slots - no switch of its own, both amounts 0 keep the former sound. The raw values are
  // milliseconds (attack/decay/release), sustain in percent and the target lists as everywhere else.
  synE3Att: 100, synE3Dec: 1000, synE3Sus: 50, synE3Rel: 300, synE3Inv: 0,
  synE3DestA: 0, synE3AmtA: 0, synE3DestB: 0, synE3AmtB: 0,
  // C2 (ARBEITSAUFTRAG Teil C): range of the pitch targets - off = amount 1.0 is +-1 octave (old behaviour),
  // on = a fixed factor 5, amount 1.0 is +-5 octaves (the original's depth at knob 10). Old sounds carry no key.
  synPitchRange5: 0,
  // Z2.4 quantized S&H: the switch per LFO (off = former sound) and the global scale grid - root pitch class (C = 0)
  // and scale type (0 chromatic, 1 major, 2 minor, 3 pentatonic). Old sounds carry no key: they keep these defaults.
  synL1Quant: 0, synL2Quant: 0, synScaleRoot: 0, synScaleType: 0,
  fxDist: 0, fxDelayTime: 350, fxDelayFb: 45, fxDelayMix: 25, fxRevSize: 60, fxRevDamp: 50, fxRevMix: 20, fxChorusMix: 0,
  fxChorusRate: 60, fxChorusDepth: 30, fxDelaySync: 0, fxDelayPP: 0, fxDelayDamp: 30, fxRevPre: 0, fxRevWidth: 100,
  // Tape echo wow & flutter: depth in ms of the delay-time deviation, rate in Hz; depth 0 = off, old sounds keep this default.
  fxDelayWowDepth: 0, fxDelayWowRate: 50, fxDelayFlutterDepth: 0, fxDelayFlutterRate: 700,
  // Tape echo saturation: soft tanh on every pass through the echo loop; 0 = off, old sounds keep this default.
  fxDelaySat: 0,
  fxDistType: 0, fxPhMix: 0, fxPhRate: 30, fxPhDepth: 60, fxPhFb: 40, fxFlMix: 0, fxFlRate: 20, fxFlDepth: 20, fxFlFb: 50,
  fxDistOn: 1, fxChorusOn: 1, fxChorusMoog: 0, fxDelayMoog: 0, fxDelayDouble: 0, fxDelayTone: 20000, fxPhOn: 1, fxFlOn: 1, fxDelayOn: 1, fxRevOn: 1, fxLevel: 0
};

// Waves: 0 sine, 1 saw, 2 square, 3 triangle, 4 pulse. Filter mode: 0 LP24, 1 LP12, 2 BP, 3 HP. LFO shape: 0 sine, 1 tri, 2 saw,
// 3 square, 4 S&H. Sync: 0 free, 1..7 = 4 bars, 2 bars, 1 bar, 1/2, 1/4, 1/8, 1/16 (LFO) | echo: 1/2, 1/4, dotted 1/8, 1/8, 1/8T, 1/16, dotted 1/4.
const SYNTH_PRESETS = {
  // Sequencer voice: even notes, one cutoff swell per two bars (tempo-synced LFO), little echo and hall.
  'Schulze Sequenz (70 to 07)': {
    synOsc1: 1, synOsc2: 1, synOsc2Lvl: 80, synDetune: 3, synOsc3On: 1, synOsc3Wave: 0, synOsc3Oct: -1, synOsc3Level: 25, synCutoff: 2200, synReso: 30, synDrive: 160,
    synFAmt: 3, synFAtt: 2, synFDec: 200, synFSus: 10, synAAtt: 60, synADec: 300, synASus: 55, synRel: 90,
    synLfoRate: 4, synLfoDepth: 1600, synL1Sync: 2, synKeyTrack: 40, synVelCut: 8,
    fxDelaySync: 3, fxDelayMix: 25, fxDelayFb: 40, fxDelayPP: 60, fxDelayDamp: 25,
    fxRevSize: 55, fxRevMix: 12, fxRevDamp: 35, fxLevel: 9 },
  'Pulsing Gate': {
    synOsc1: 2, synOsc2: 1, synDetune: 6, synOsc3On: 1, synOsc3Wave: 0, synOsc3Oct: -1, synOsc3Level: 30, synCutoff: 1260, synReso: 20, synDrive: 160,
    synFAmt: 10, synFAtt: 20, synFDec: 400, synFSus: 40, synAAtt: 10, synADec: 100, synASus: 100, synRel: 150,
    synLfoDepth: 0, synL1Shape: 3, synL1Smooth: 8, synL1Sync: 6, synL1Amp: 80,
    fxDelaySync: 3, fxDelayMix: 30, fxDelayFb: 45, fxDelayPP: 70, fxRevSize: 55, fxRevMix: 18, fxChorusMix: 20, fxLevel: -1 },
  // Demo preset P1 (Berliner-Schule series "BS"): Env 3 as a pitch zap and a slow filter journey - one ADSR curve drives
  // two slots. The fast attack is the short pitch accent on Vibrato (amount 0.15 = +180 cents at full envelope, law of
  // Z1.1d), the multi-second decay is the slow cutoff movement (amount 0.30 = +1.2 octaves at full envelope, law of
  // Z1.1b); sustain 0 so both settle back to the base. Filter envelope and LFO 1 are off, so Env 3 is the only movement.
  // Calibration values used (EICHWERTE_BERLINER_SCHULE.md): Teil A EMS VCS3 envelope times - attack 2 ms - 1 s and
  // decay 3 ms - 15 s (30 ms / 2600 ms inside), Minimoog contour width 0-4 octaves (bloom of 1.2 inside); Teil B
  // profile - note attack 25-125 ms (amp attack 60 ms) and slow brightness travel 0.13-2.54 octaves (bloom+settle
  // stays inside). It demonstrates the mechanism; it does not claim to "sound like Berlin School".
  'BS Zap & Swell': {
    synCutoff: 750, synFAmt: 0, synAAtt: 60, synRel: 1200, synL1On: 0,
    synE3Att: 30, synE3Dec: 2600, synE3Sus: 0, synE3Rel: 700,
    synE3DestA: 16, synE3AmtA: 30,   // Cutoff: amount 0.30 = +4 octaves x 0.30 at full envelope
    synE3DestB: 18, synE3AmtB: 15,   // Vibrato: amount 0.15 = +1 octave of raw cents x 0.15 at full envelope
    fxLevel: 6 },                     // loudness matched like the other presets (level_presets.js procedure, target -10 LUFS short-term)
};

// Sets the Engine controls to a preset (all other controls back to SYNTH_BASE), refreshes knobs/graphs, sends to the engine.
function applySynthPreset(name) {
  const p = SYNTH_PRESETS[name];
  if (!p) return false;
  applySynthValues(Object.assign({}, SYNTH_BASE, p));
  return true;
}

/** Writes a complete set of Engine values into the controls and sends the sound to the engine. */
function applySynthValues(vals) {
  Object.keys(vals).forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    if (el.type === 'checkbox') el.checked = !!vals[id];
    else el.value = String(vals[id]);
    if (window.knobRefresh && window.knobRefresh[id]) { try { window.knobRefresh[id](); } catch (e) {} }
    if (typeof _updateSynthVal === 'function') _updateSynthVal(id);
    if (typeof _updateFxVal === 'function') _updateFxVal(id);
  });
  if (typeof syncHiddenOptions === 'function') syncHiddenOptions();   // a sound may set a type that is not offered
  // A new sound starts from silence: the engine fades out, drops all notes and tails, then takes the new values.
  if (typeof pushSoundChange === 'function') pushSoundChange();
  if (typeof pushSynthParams === 'function') pushSynthParams();
  if (typeof pushFxParams === 'function') pushFxParams();
  if (typeof resendSequence === 'function') resendSequence();   // the preset may change the gate
  if (typeof window.engineViewRedraw === 'function') window.engineViewRedraw();
  if (typeof scheduleCacheState === 'function') scheduleCacheState();
}

// ── Randomize ──
// A random sound is bred from two sounds of the same category. Oscillators, filter and level always come from the same
// parent (together they decide how loud a sound is); envelope, modulation and effects may come from the other one.
const RANDOM_TONE = /^(syn(Osc|Detune|Pitch|PulseW|Pwm|Uni|WtSet|Noise|Ring|Sync|Cutoff|Reso|Drive|FiltMode|KeyTrack|F2)|fxLevel|fxDist)/;
const RANDOM_SECTIONS = [/^syn(AAtt|ADec|ASus|ACurve|Rel|FAmt|FAtt|FDec|FSus|FRel|VelCut)/, /^syn(Lfo|L1|L2|Drift)/, /^fx(?!Level|Dist)/];

/** Values of a new sound of the category; rnd() gives 0..1. */
function randomSoundValues(category, rnd) {
  const names = Object.keys(SYNTH_PRESETS).filter((n) => SYNTH_PRESET_CAT[n] === category
    && !(typeof USER_SOUNDS !== 'undefined' && USER_SOUNDS.has(n)));
  const pick = () => Object.assign({}, SYNTH_BASE, SYNTH_PRESETS[names[Math.floor(rnd() * names.length)]]);
  const tone = pick(), other = pick();
  const out = Object.assign({}, tone);
  RANDOM_SECTIONS.forEach((re) => {
    if (rnd() < 0.5) Object.keys(out).forEach((id) => { if (re.test(id) && !RANDOM_TONE.test(id)) out[id] = other[id]; });
  });
  const scale = (id, lo, hi) => { out[id] = Math.round(out[id] * (lo + rnd() * (hi - lo))); };
  scale('synCutoff', 0.8, 1.25);
  scale('synFDec', 0.7, 1.5);
  scale('synADec', 0.8, 1.3);
  scale('synRel', 0.8, 1.3);
  out.synReso = Math.max(0, Math.round(out.synReso - rnd() * 12));
  out.fxLevel = Math.max(-12, tone.fxLevel - 6);
  return out;
}

const _randomHistory = [];
function randomSoundButtons() {
  const back = document.getElementById('soundBackBtn');
  if (back && back.style) back.style.visibility = _randomHistory.length ? '' : 'hidden';
  if (typeof userSoundMarkDirty === 'function') userSoundMarkDirty();
}
function randomSound() {
  const sel = document.getElementById('synthPresetSelect');
  const category = (sel && SYNTH_PRESET_CAT[sel.value]) || 'Sequence';
  _randomHistory.push(userSoundValues());
  if (_randomHistory.length > 30) _randomHistory.shift();
  applySynthValues(randomSoundValues(category, Math.random));
  randomSoundButtons();
}
function randomSoundBack() {
  const before = _randomHistory.pop();
  if (before) applySynthValues(before);
  randomSoundButtons();
}
(function initRandomSound() {
  if (typeof document === 'undefined' || !document.getElementById) return;
  document.getElementById('soundRandomBtn')?.addEventListener?.('click', randomSound);
  document.getElementById('soundBackBtn')?.addEventListener?.('click', randomSoundBack);
  document.getElementById('synthPresetSelect')?.addEventListener?.('change', () => { _randomHistory.length = 0; randomSoundButtons(); });
})();

// Sound of a fresh instance and of File > New. Saved projects and host recalls bring their own values.
const SYNTH_DEFAULT_PRESET = 'Schulze Sequenz (70 to 07)';

// Selects it through the quick-pick list, so the list and the Sounds tab show it as the current sound.
function loadDefaultSound() {
  const sel = document.getElementById('synthPresetSelect');
  if (!sel || typeof sel.dispatchEvent !== 'function') return;
  sel.value = SYNTH_DEFAULT_PRESET;
  sel.dispatchEvent(new Event('change'));
}

// Before a restore the controls go back to SYNTH_BASE, so a state without some of them does not inherit them from the
// active sound.
function resetSynthControls() {
  const sel = document.getElementById('synthPresetSelect');
  if (sel) sel.value = '';
  Object.keys(SYNTH_BASE).forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    if (el.type === 'checkbox') el.checked = !!SYNTH_BASE[id];
    else el.value = String(SYNTH_BASE[id]);
    if (window.knobRefresh && window.knobRefresh[id]) { try { window.knobRefresh[id](); } catch (e) {} }
  });
}

(function initSynthPresets() {
  if (typeof document === 'undefined' || !document.getElementById) return;
  const sel = document.getElementById('synthPresetSelect');
  if (!sel) return;
  Object.keys(SYNTH_PRESETS).forEach((n) => {
    const o = document.createElement('option'); o.value = n; o.textContent = n; sel.appendChild(o);
  });
  sel.addEventListener('change', () => { if (sel.value) applySynthPreset(sel.value); });
})();
