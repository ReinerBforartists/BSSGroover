// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
// =========================================
// HOST BRIDGE: messages between the page and the plugin (iPlug2 WebView)
// =========================================
// The plugin calls global functions by name (SCVFD, SCMFD, SPVFD, SAMFD, SMMFD). The page posts objects with a "msg"
// field; its own messages (previewPlay, exportMidi, ...) travel as "SAMFUI".
// 
// msgTag -1 means: the base64 data is a UTF-8 JSON string. hostBridge uses that in both directions.
// 
// In a plain browser every send() does nothing and the app plays with Web Audio.
// =========================================

const hostBridge = (() => {
  const embedded = !!(window.chrome && window.chrome.webview)
    || !!(window.webkit && window.webkit.messageHandlers);

  const JSON_ENVELOPE_MSGTAG = -1; // per SendJSONFromDelegate's convention: msgTag -1 = UTF8 JSON payload
  const K_NO_TAG = -1;             // assumed value of IPlug's kNoTag sentinel

  const listeners = new Map(); // type -> Set<fn>

  // --- UTF8-safe base64 helpers: plain btoa/atob mangle non-Latin1 characters,
  // which would break our UTF8 JSON payloads. ---
  function utf8ToBase64(str) {
    const bytes = new TextEncoder().encode(str);
    let binary = '';
    const CHUNK = 0x8000;
    for (let i = 0; i < bytes.length; i += CHUNK) binary += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK));
    return btoa(binary);
  }
  function base64ToUtf8(b64) {
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  // JS -> C++, via the SAMFUI channel + the JSON-envelope convention.
  //
  // Post the envelope OBJECT directly, never a string: the C++ side reads it with
  // get_WebMessageAsJson(), which re-encodes a posted string as a JSON string literal
  // ("{\"msg\":...}", quoted+escaped) and fails to parse it as an object.
  function send(type, payload) {
    if (!embedded) return false;
    const envelope = { msg: 'SAMFUI', msgTag: JSON_ENVELOPE_MSGTAG, ctrlTag: K_NO_TAG, data: utf8ToBase64(JSON.stringify({ type, payload })) };
    if (window.chrome && window.chrome.webview) {
      window.chrome.webview.postMessage(envelope);
    } else if (window.webkit && window.webkit.messageHandlers) {
      const handler = window.webkit.messageHandlers.iplug || Object.values(window.webkit.messageHandlers)[0];
      if (handler) handler.postMessage(envelope);
      else return false;
    } else {
      return false;
    }
    return true;
  }

  function on(type, fn) {
    if (!listeners.has(type)) listeners.set(type, new Set());
    listeners.get(type).add(fn);
    return () => listeners.get(type).delete(fn);
  }

  function dispatch(type, payload) {
    const set = listeners.get(type);
    if (set) set.forEach(fn => { try { fn(payload); } catch (err) { console.error('hostBridge listener for', type, 'threw:', err); } });
  }

  // --- The five global entry points iPlug2's EvaluateJavaScript calls by name.
  // Only SAMFD carries our own bridge traffic; the rest are stubs so a C++ call
  // doesn't fail with "not a function". ---

  window.SAMFD = function (msgTag, dataSize, base64Data) {
    if (msgTag !== JSON_ENVELOPE_MSGTAG) return; // not our envelope convention — ignore
    let msg;
    try { msg = JSON.parse(base64ToUtf8(base64Data)); } catch (err) { console.error('hostBridge: malformed SAMFD JSON payload', err); return; }
    if (!msg || typeof msg.type !== 'string') return;
    dispatch(msg.type, msg.payload);
  };

  window.SPVFD = function (/* paramIdx, normalizedValue */) {
    // Intentionally empty: parameter values travel as 'hostParams' messages (params.js).
  };
  window.SCVFD = function (/* ctrlTag, normalizedValue */) {};
  window.SCMFD = function (/* ctrlTag, msgTag, dataSize, base64Data */) {};
  window.SMMFD = function (/* statusByte, data1, data2 */) {
    // Intentionally empty: BSSGroover does not take physical MIDI input.
  };

  return { isEmbedded: embedded, send, on };
})();

// Suppress WebView2/Chromium page zoom (Ctrl+wheel, pinch): the app has its own layout,
// and there's no scrollbar fallback if the whole page zooms instead. preventDefault()
// on the ctrlKey 'wheel' event stops the browser zoom before it applies.
window.addEventListener('wheel', (e) => {
  if (e.ctrlKey) e.preventDefault();
}, { passive: false });
