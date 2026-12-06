// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
'use strict';
// Mute button of the menu row: silences the voices in front of the effects. Sends 'mixParams' {mute} to the plugin.

/** Button label and the scrolling "MUTED" follow the button state. */
function applyMutedDisplay() {
  const b = document.getElementById('muteBtn');
  if (!b) return;
  const muted = b.getAttribute('aria-pressed') === 'true';
  b.textContent = muted ? 'Muted' : 'Mute';
  if (document.body && document.body.classList) document.body.classList.toggle('plugin-muted', muted);
}

function mixPayloadFromUI() {
  const b = document.getElementById('muteBtn');
  return { mute: !!b && b.getAttribute('aria-pressed') === 'true' };
}

function pushMixParams() {
  if (typeof hostBridge === 'undefined' || !hostBridge.isEmbedded) return;
  try { hostBridge.send('mixParams', mixPayloadFromUI()); } catch (e) { console.error(e); }
}

// Restores the mute state of a saved project (key "mixerParams").
function applyMixParams(p) {
  if (!p || typeof p !== 'object') return;
  const b = document.getElementById('muteBtn');
  if (b && typeof p.mute === 'boolean') b.setAttribute('aria-pressed', p.mute ? 'true' : 'false');
  applyMutedDisplay();
  pushMixParams();
}

(function initMute() {
  const b = document.getElementById('muteBtn');
  if (!b) return;
  const track = document.getElementById('muteMarqueeTrack');
  if (track) track.innerHTML = ('<span>' + 'MUTED · '.repeat(4) + '</span>').repeat(2);
  b.addEventListener('click', () => {
    b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') === 'true' ? 'false' : 'true');
    applyMutedDisplay();
    pushMixParams();
    if (typeof scheduleCacheState === 'function') scheduleCacheState();
  });
  pushMixParams();
})();
