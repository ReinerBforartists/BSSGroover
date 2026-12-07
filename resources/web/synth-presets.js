// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
// Sound presets of the Engine tab in a Berlin School and ambient palette. A preset holds values of Engine controls;
// everything it leaves out comes from SYNTH_BASE.

// Defaults of all Engine controls; they have to match index.html.
const SYNTH_BASE = {
  synRingMix: 0, synRingHz: 220, synRingFine: 0, synRingFollow: 1,
  synL1DestA: 0, synL1AmtA: 0, synL1DestB: 0, synL1AmtB: 0, synL2DestA: 0, synL2AmtA: 0, synL2DestB: 0, synL2AmtB: 0,
  synL1Trig: 0, synL1Delay: 0, synL1Smooth: 0, synL1Phase: 0, synL1Curve: '', synL2Trig: 0, synL2Delay: 0, synL2Smooth: 0, synL2Phase: 0, synL2Curve: '',
  synOsc1: 1, synOsc2: 1, synSubOn: 1, synSubWave: 0, synCutoff: 950, synReso: 60, synDrive: 180, synFAmt: 12, synFAtt: 350,
  synFDec: 2500, synFSus: 30, synAAtt: 250, synACurve: 0, synDrift: 0, synADec: 2000, synASus: 70, synRel: 400, synLfoRate: 70, synLfoDepth: 300, synSub: 45,
  synDetune: 7, synPitch: 0, synOsc1Lvl: 100, synOsc2Lvl: 100, synUniVoices: 1, synUniDetune: 12, synUniSpread: 80, synPulseW: 50, synPwmDepth: 0, synPwmRate: 30,
  synNoise: 0, synFiltMode: 0, synKeyTrack: 0, synVelCut: 0, synGlide: 0, synSlide: 70, synSync: 0, synL1Shape: 0, synL1Sync: 0, synL1Fade: 0,
  synL1Pitch: 0, synL1Amp: 0, synL1Pwm: 0, synL2On: 0, synL2Rate: 20, synL2Shape: 0, synL2Sync: 0, synL2Fade: 0, synL2Cut: 0,
  synL2Pitch: 0, synL2Amp: 0, synL2Pwm: 0, synFRel: 0, synL1On: 1, synNoiseType: 0, synSubOct: -1, synWtSet: 0, synOsc1Wt: 0, synOsc2Wt: 0, synF2Mode: 0, synF2Hz: 1200, synF2Reso: 30, synF2Follow: 0, synF2Par: 0, synMono: 1, synLegato: 0, synGate: 90,
  fxDist: 0, fxDelayTime: 350, fxDelayFb: 45, fxDelayMix: 25, fxRevSize: 60, fxRevDamp: 50, fxRevMix: 20, fxChorusMix: 0,
  fxChorusRate: 60, fxChorusDepth: 30, fxDelaySync: 0, fxDelayPP: 0, fxDelayDamp: 30, fxRevPre: 0, fxRevWidth: 100,
  fxDistType: 0, fxPhMix: 0, fxPhRate: 30, fxPhDepth: 60, fxPhFb: 40, fxFlMix: 0, fxFlRate: 20, fxFlDepth: 20, fxFlFb: 50,
  fxDistOn: 1, fxChorusOn: 1, fxPhOn: 1, fxFlOn: 1, fxDelayOn: 1, fxRevOn: 1, fxLevel: 0
};

// Waves: 0 sine, 1 saw, 2 square, 3 triangle, 4 pulse. Filter mode: 0 LP24, 1 LP12, 2 BP, 3 HP. LFO shape: 0 sine, 1 tri, 2 saw,
// 3 square, 4 S&H. Sync: 0 free, 1..7 = 4 bars, 2 bars, 1 bar, 1/2, 1/4, 1/8, 1/16 (LFO) | echo: 1/2, 1/4, dotted 1/8, 1/8, 1/8T, 1/16, dotted 1/4.
const SYNTH_PRESETS = {
  // Sequencer voice: even notes, one cutoff swell per two bars (tempo-synced LFO), little echo and hall.
  'Schulze Sequenz (70 to 07)': {
    synOsc1: 1, synOsc2: 1, synOsc2Lvl: 80, synDetune: 3, synSub: 25, synCutoff: 2200, synReso: 30, synDrive: 160,
    synFAmt: 3, synFAtt: 2, synFDec: 200, synFSus: 10, synAAtt: 60, synADec: 300, synASus: 55, synRel: 90,
    synLfoRate: 4, synLfoDepth: 1600, synL1Sync: 2, synKeyTrack: 40, synVelCut: 8,
    fxDelaySync: 3, fxDelayMix: 25, fxDelayFb: 40, fxDelayPP: 60, fxDelayDamp: 25,
    fxRevSize: 55, fxRevMix: 12, fxRevDamp: 35, fxLevel: 9 },
  'Moog Sequence Bass': {
    synOsc1: 1, synOsc2: 1, synDetune: 5, synSub: 40, synCutoff: 900, synReso: 40, synDrive: 150,
    synFAmt: 18, synFAtt: 5, synFDec: 220, synFSus: 15, synAAtt: 4, synADec: 250, synASus: 65, synRel: 120,
    synLfoDepth: 0, synKeyTrack: 40, synVelCut: 12,
    fxDelaySync: 3, fxDelayMix: 22, fxDelayFb: 40, fxDelayPP: 60, fxDelayDamp: 50, fxRevSize: 40, fxRevMix: 12, fxLevel: 9 },
  'Mirage Sweep Pad': {
    synOsc1: 1, synOsc2: 1, synDetune: 12, synSub: 25, synUniVoices: 5, synUniDetune: 14, synUniSpread: 90,
    synCutoff: 756, synReso: 25, synDrive: 130, synFAmt: 14, synFAtt: 4000, synFDec: 6000, synFSus: 40,
    synAAtt: 2500, synADec: 3000, synASus: 85, synRel: 4000, synLfoRate: 7, synLfoDepth: 900,
    fxChorusMix: 55, fxChorusRate: 40, fxChorusDepth: 45, fxDelaySync: 3, fxDelayMix: 30, fxDelayFb: 55, fxDelayPP: 80,
    fxRevSize: 85, fxRevMix: 40, fxRevPre: 40, fxLevel: 4 },
  'Timewind Drone': {
    synOsc1: 1, synOsc2: 2, synOsc1Lvl: 42, synOsc2Lvl: 26, synDetune: 9, synSub: 30, synUniVoices: 7, synUniDetune: 8, synUniSpread: 100,
    synCutoff: 540, synReso: 25, synDrive: 110, synFAmt: 10, synFAtt: 6000, synFDec: 8000, synFSus: 50,
    synAAtt: 5000, synADec: 2000, synASus: 100, synRel: 6000, synLfoRate: 3, synLfoDepth: 600,
    synL2On: 1, synL2Rate: 3, synL2Cut: 1500, fxChorusMix: 40, fxChorusRate: 20, fxChorusDepth: 60,
    fxDelayTime: 1200, fxDelayMix: 16, fxDelayFb: 60, fxDelayPP: 70, fxRevSize: 100, fxRevMix: 36, fxRevPre: 60, fxLevel: 11 },
  'Pulsing Gate': {
    synOsc1: 2, synOsc2: 1, synDetune: 6, synSub: 30, synCutoff: 1260, synReso: 20, synDrive: 160,
    synFAmt: 10, synFAtt: 20, synFDec: 400, synFSus: 40, synAAtt: 10, synADec: 100, synASus: 100, synRel: 150,
    synLfoDepth: 0, synL1Shape: 3, synL1Smooth: 8, synL1Sync: 6, synL1Amp: 80,
    fxDelaySync: 3, fxDelayMix: 30, fxDelayFb: 45, fxDelayPP: 70, fxRevSize: 55, fxRevMix: 18, fxChorusMix: 20, fxLevel: -1 },
  'Sync Lead': {
    synOsc1: 1, synOsc2: 1, synDetune: 700, synSync: 1, synSubOn: 0, synCutoff: 3960, synReso: 25, synDrive: 170,
    synFAmt: 8, synFAtt: 10, synFDec: 600, synFSus: 50, synAAtt: 8, synADec: 300, synASus: 85, synRel: 250,
    synLfoRate: 550, synLfoDepth: 0, synGlide: 80, synKeyTrack: 70, synL1Pitch: 25, synL1Fade: 600,
    fxDelayTime: 380, fxDelayMix: 28, fxDelayFb: 40, fxRevSize: 50, fxRevMix: 15, fxLevel: 7 },
  // Fixed hard-sync ratio 3 (osc 2 +1902 ct) with a weak master: the third harmonic dominates.
  'Classic Sync (Moog)': {
    synOsc1: 1, synOsc1Lvl: 30, synOsc2: 1, synDetune: 1902, synSync: 1, synSubOn: 0, synCutoff: 3960, synReso: 20, synDrive: 130,
    synFAmt: 0, synAAtt: 10, synADec: 400, synASus: 100, synRel: 300, synLfoDepth: 0, synKeyTrack: 60,
    fxDelaySync: 3, fxDelayMix: 20, fxDelayFb: 35, fxRevSize: 40, fxRevMix: 12, fxLevel: 11 },
  'PWM Strings': {
    synOsc1: 4, synOsc2: 4, synDetune: 8, synSubOn: 0, synUniVoices: 3, synUniDetune: 10, synUniSpread: 85, synPulseW: 50,
    synPwmDepth: 30, synPwmRate: 40, synCutoff: 3240, synReso: 15, synDrive: 120, synFAmt: 6, synFAtt: 600, synFDec: 2000, synFSus: 60,
    synAAtt: 500, synADec: 1500, synASus: 90, synRel: 900, synLfoDepth: 0, synKeyTrack: 50,
    fxChorusMix: 70, fxChorusRate: 50, fxChorusDepth: 50, fxRevSize: 70, fxRevMix: 30, fxRevPre: 20, fxLevel: 2 },
  'Moog Lead (Mono)': {
    synOsc1: 1, synOsc2: 2, synDetune: 4, synSub: 30, synCutoff: 2700, synReso: 35, synDrive: 170,
    synFAmt: 14, synFAtt: 6, synFDec: 350, synFSus: 45, synAAtt: 6, synADec: 400, synASus: 80, synRel: 200,
    synLfoDepth: 0, synGlide: 60, synKeyTrack: 70, synVelCut: 10, synL1Pitch: 18, synL1Fade: 500, synLfoRate: 520,
    fxDelaySync: 3, fxDelayMix: 25, fxDelayFb: 40, fxDelayPP: 50, fxRevSize: 45, fxRevMix: 15, fxLevel: 6, synLegato: 1 },
  'Deep Drone Bass': {
    synOsc1: 3, synOsc1Lvl: 55, synOsc2: 1, synOsc2Lvl: 22, synDetune: 3, synSub: 60, synSubWave: 0, synCutoff: 396, synReso: 15, synDrive: 130,
    synFAmt: 6, synFAtt: 3000, synFDec: 6000, synFSus: 50, synAAtt: 3500, synADec: 2000, synASus: 100, synRel: 5000,
    synLfoRate: 4, synLfoDepth: 400, fxRevSize: 90, fxRevMix: 35, fxRevDamp: 70, fxLevel: 1 },
  'Strings Ensemble': {
    synOsc1: 1, synOsc2: 1, synDetune: 10, synSubOn: 0, synUniVoices: 5, synUniDetune: 12, synUniSpread: 95,
    synFiltMode: 1, synCutoff: 4500, synReso: 10, synDrive: 110, synFAmt: 4, synFAtt: 700, synFDec: 2500, synFSus: 70,
    synAAtt: 700, synADec: 2000, synASus: 90, synRel: 1200, synLfoDepth: 0, synKeyTrack: 60,
    fxChorusMix: 80, fxChorusRate: 45, fxChorusDepth: 70, fxRevSize: 75, fxRevMix: 30, fxRevPre: 25, fxLevel: 3 },
  'Wind Sweep': {
    synOsc1: 0, synOsc2: 0, synOsc1Lvl: 0, synOsc2Lvl: 0, synSubOn: 0, synNoise: 100, synFiltMode: 0, synCutoff: 900, synReso: 85, synDrive: 100,
    synFAmt: 0, synAAtt: 3000, synADec: 1000, synASus: 100, synRel: 4000, synLfoDepth: 0,
    synL2On: 1, synL2Rate: 10, synL2Shape: 0, synL2Cut: 2000, fxChorusMix: 35, fxRevSize: 90, fxRevMix: 33, fxRevWidth: 100, fxLevel: 12, fxDelayMix: 16 },
  'Sample & Hold Arp': {
    synOsc1: 2, synOsc2: 1, synDetune: 7, synSub: 35, synCutoff: 1620, synReso: 50, synDrive: 150,
    synFAmt: 12, synFAtt: 4, synFDec: 180, synFSus: 10, synAAtt: 3, synADec: 200, synASus: 50, synRel: 100,
    synLfoDepth: 0, synL2On: 1, synL2Shape: 4, synL2Sync: 6, synL2Cut: 1800,
    fxDelaySync: 3, fxDelayMix: 28, fxDelayFb: 50, fxDelayPP: 80, fxRevSize: 50, fxRevMix: 15, fxLevel: 9 }
};

// Sets the Engine controls to a preset (all other controls back to SYNTH_BASE), refreshes knobs/graphs, sends to the engine.
function applySynthPreset(name) {
  const p = SYNTH_PRESETS[name];
  if (!p) return false;
  const vals = Object.assign({}, SYNTH_BASE, p);
  Object.keys(vals).forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    if (el.type === 'checkbox') el.checked = !!vals[id];
    else el.value = String(vals[id]);
    if (window.knobRefresh && window.knobRefresh[id]) { try { window.knobRefresh[id](); } catch (e) {} }
    if (typeof _updateSynthVal === 'function') _updateSynthVal(id);
    if (typeof _updateFxVal === 'function') _updateFxVal(id);
  });
  // A new sound starts from silence: the engine fades out, drops all notes and tails, then takes the new values.
  if (typeof pushSoundChange === 'function') pushSoundChange();
  if (typeof pushSynthParams === 'function') pushSynthParams();
  if (typeof pushFxParams === 'function') pushFxParams();
  if (typeof resendSequence === 'function') resendSequence();   // the preset may change the gate
  if (typeof window.engineViewRedraw === 'function') window.engineViewRedraw();
  if (typeof scheduleCacheState === 'function') scheduleCacheState();
  return true;
}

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
