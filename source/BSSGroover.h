// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
#pragma once

#include "IPlug_include_in_plug_hdr.h"

#include <array>
#include <atomic>
#include <chrono>
#include <mutex>
#include <string>
#include <vector>

#include "dsp/BSSGrooverVoice.h"
#include "dsp/CtlMap.h"
#include "dsp/Arpeggiator.h"
#include "dsp/Keyboard.h"
#include "dsp/MidiQueue.h"
#include "dsp/Tail.h"
#include "dsp/HostParams.h"
#include "dsp/DefaultSound.h"
#include "dsp/SynthParamsJson.h"
#include "dsp/FxChain.h"
#include "dsp/StereoFx.h"
#include "dsp/FxParamsJson.h"
#include "dsp/Scheduler.h"

using namespace iplug;

// BSSGroover: instrument plugin with a sequence generator and a WebView user interface.
// 
// * The interface is a web page compiled into the plugin. All generation logic (random numbers, phrases,
//   evolution) lives there.
// * Page and C++ exchange JSON messages {type, payload}: playback (previewPlay, previewSwap, previewStop,
//   syncArm), sound (synthParams, fxParams, mixParams), files (export, drag-out, project and sound files) and
//   the UI state for the DAW project (cacheState).
// * Audio: a pool of synth voices and a stereo effect chain, driven on the audio thread by the schedulers.
class BSSGroover final : public Plugin
{
public:
  BSSGroover(const InstanceInfo& info);

#if IPLUG_DSP
  void ProcessBlock(sample** inputs, sample** outputs, int nFrames) override;
  void OnReset() override;

  // MIDI keyboard input (audio thread): note on/off from the DAW's virtual keyboard or a
  // hardware controller. Held notes sustain until released, then fade over aReleaseMs.
  void ProcessMidiMsg(const IMidiMsg& msg) override;

  // Full plugin state (beyond IParams — there are none) via host project save/recall:
  // the cached UI state JSON from the web UI.
  bool SerializeState(IByteChunk& chunk) const override;
  void OnParamChange(int paramIdx, EParamSource source, int sampleOffset) override;   // host automation
  int UnserializeState(const IByteChunk& chunk, int startPos) override;
#endif

#if IPLUG_EDITOR
  // Dispatches bridge messages from the WebView UI (JSON {type, payload}).
  bool OnMessage(int msgTag, int ctrlTag, int dataSize, const void* pData) override;

  // Pushes cached state to the freshly loaded page so a host recall survives editor restarts.
  void OnWebContentLoaded() override;

  // SPACE is never forwarded to the base delegate: it would post it into the WebView again, the page sends it back
  // and OnKeyDown runs in an endless loop that freezes the host's UI thread. A SPACE coming from the host is replayed
  // as a keydown event in the page; one that came from the page is left alone.
  bool OnKeyDown(const IKeyPress& key) override;
  // Marks key events that originate from the WebView's DOM so OnKeyDown can tell them from host-routed ones.
  void OnMessageFromWebView(const char* jsonStr) override;

  // Sends a recalled state to the page and reports tempo and play position.
  void OnIdle() override;

  // Resize handling: syncs the WebView2 bounds with the host window's actual client rect (DPI-aware).
  // Without it the webview can be left at 0x0 / wrong size and renders as a black empty window.
  void OnParentWindowResize(int width, int height) override;

  // Locks the editor resize to 16:9 (PLUG_WIDTH/PLUG_HEIGHT) so the scaled web canvas always fills the window.
  bool ConstrainEditorResize(int& w, int& h) const override;

  // UI scale from the Options menu: requests a host window of PLUG_WIDTH/PLUG_HEIGHT times scale.
  void HandleSetUIScale(const nlohmann::json& payload);

  // Developer tools and the right-click inspect menu of the running WebView on or off.
  void HandleSetDevTools(const nlohmann::json& payload);

  // Destroys the hidden resize-timer window before the editor closes.
  void CloseWindow() override;

public:
  // Called by the hidden message-window proc to re-request a pending drag resize (UI thread).
  void OnDragResizeTimerFired();
  void ShowParamMenu();   // opens the host's context menu for mMenuParam
private:
  // Handlers for bridge messages; payload is parsed JSON.
  void HandlePreviewPlay(const nlohmann::json& payload);

  // Swaps the sequence (and optionally the tempo) of the running internal playback without restarting it, so a
  // changed pattern is heard within the running loop.
  void HandlePreviewSwap(const nlohmann::json& payload);

  void HandlePreviewStop();

  // One-shot note from the note editor {midi, vel, durSec}. Voices belong to the audio thread, so the note is only
  // queued here; ProcessBlock starts it on a free voice. Without a free voice it is skipped, so a preview never cuts
  // a sounding note.
  void HandleNotePreview(const nlohmann::json& payload);

  // Key or note held in the note editor {midi, vel, on}. Queued like a preview and played like a MIDI key, so it
  // sounds until the matching {on: false}.
  void HandleNoteHold(const nlohmann::json& payload);

  void HandleSyncArm(const nlohmann::json& payload);
  void HandleExportMidi(const nlohmann::json& payload);

  // Project files: native dialogs. Replies projectSaved, projectLoaded or projectIoDone (cancelled or failed).
  void HandleSaveProject(const nlohmann::json& payload);
  // User sounds, one file per sound in the user's application data folder. Every call replies with
  // 'userPresets' {presets:[{name,cat,values}], error?}.
  void HandleUserPresetSave(const nlohmann::json& payload);
  void HandleUserPresetDelete(const nlohmann::json& payload);
  // Imported sound banks: 'soundBanks' {banks:[{name,patches}], error?}.
  void SendSoundBanks(const std::string& error = std::string());
  void HandleSoundBankSave(const nlohmann::json& payload);
  void HandleSoundBankDelete(const nlohmann::json& payload);
  void SendUserPresets(const std::string& error = std::string());
  // Own effect presets, one file per preset in a folder per effect. Every call replies with
  // 'fxPresets' {presets:[{group,name,values}], error?}.
  void HandleFxPresetSave(const nlohmann::json& payload);
  void HandleFxPresetDelete(const nlohmann::json& payload);
  void SendFxPresets(const std::string& error = std::string());
  void HandleRequestLoadProject();

  // Exports all blocks: one save dialog, the chosen name is the prefix of one MIDI file per block. Replies exportResult.
  void HandleExportBlocks(const nlohmann::json& payload);

  // Drags a MIDI file out of the window into the DAW (Windows). The page supplies the file content; it is written to a
  // temporary folder and handed to the system's drag and drop. Replies dragExportReady {filename} or
  // dragExportFailed {error}.
  void HandleStartNativeDragExport(const nlohmann::json& payload);

#ifdef OS_WIN
  // Runs the blocking OLE drag of a finished file (DoDragDrop) and reports whether the drop
  // was accepted; COM objects are released afterwards.
  bool RunNativeFileExportDrag(const std::string& path);
#endif

  void HandleCacheState(const nlohmann::json& payload);

  // Sound parameters from the interface (JSON keys = SynthParams field names), applied to every voice. Sounding notes
  // keep their settings until the next note.
  void HandleSynthParams(const nlohmann::json& payload);
  // Sets synth, FX and mix from the "engine" entry of a saved UI state, without the editor.
  void ApplyEngineState(const std::string& stateJson);

  // Effect parameters from the interface (JSON keys = FxParams field names). Handed to the audio thread.
  void HandleFxParams(const nlohmann::json& payload);

  // Mute button of the menu row: payload {mute: bool}. Stored atomically, applied live in ProcessBlock.
  void HandleMixParams(const nlohmann::json& payload);

  // Sends a bridge message to JS via SendJSONFromDelegate (envelope: {type, payload}).
  void SendBridgeMessage(const char* type, const nlohmann::json& payload);

  // Builds a bssgroover::Sequence from the JS payload {events:[{midi,vel,start,len}], totalBeats}.
  bssgroover::Sequence SequenceFromPayload(const nlohmann::json& payload);   // also remembers its gate

  // Cached UI state JSON from JS; survives editor WebView recreation and is written into
  // the host project by SerializeState().
  std::string mCachedProjectJson;
  mutable std::mutex mStateMutex;

  // Set by UnserializeState to request a UI state refresh on the UI thread (via OnIdle).
  std::atomic<bool> mPendingStateRefresh{false};
  std::string mPendingRestoreText;   // recalled state still to be sent to the page (guarded by mStateMutex)

  // Tracks max JS string length; grows as needed.
  size_t mMaxJSBufferSize = 8 * 1024 * 1024;

  // --- WebView resize handling ---
  // Flag to distinguish plugin-initiated resize from host drag resize.
  bool mAwaitingSelfInitiatedResize = false;

  // Hidden message window for deferred resize requests (avoids recursion during a host drag).
  void* mResizeTimerWnd = nullptr;
  int mMenuParam = -1;   // parameter whose host menu is about to open
  bool mInWebViewMessage = false;
  bool mDragResizePosted = false;
  int mPendingDragW = 0, mPendingDragH = 0;

  void EnsureResizeTimerWindow();

  // Sets the WebView bounds from the host window's actual client rect (DPI-aware).
  void UpdateWebViewBoundsForHostWindow();
#endif

#if IPLUG_DSP
  // Voice pool. Sequences overlap heavily (held notes and new entries), so it covers a wide polyphony; when all
  // voices sound, the one closest to its end is taken.
  static constexpr int kNumVoices = 32;
  std::array<bssgroover::BSSGrooverVoice, kNumVoices> mVoices;

  // Notes from the note editor, queued by the UI thread and started by the audio thread.
  // hold: 0 = one-shot of durSec, 1 = key down, -1 = key up.
  struct PreviewNote { int midi = -1; double vel01 = 0.78; double durSec = 0.15; int hold = 0; };
  mutable std::mutex mPreviewMutex;
  std::vector<PreviewNote> mPendingPreviews;   // vectors keep their capacity: no allocation on the audio thread
  std::vector<PreviewNote> mTakenPreviews;     // audio thread only
  std::vector<bssgroover::DueEvent> mDue;             // audio thread only: events of the current block

  // MIDI keyboard on mVoices (audio thread only).
  bssgroover::Keyboard mKeyboard;
  bssgroover::MidiQueue<IMidiMsg> mMidiQueue;   // messages of the coming block, played at their sample positions
  void HandleMidi(const IMidiMsg& msg);
  bssgroover::Arpeggiator mArp;   // between the keys and mKeyboard while the sound has it on
  bool mArpActive = false, mPedalDown = false;   // audio thread
  bool mArpWasPlaying = false;                   // the playback ran in the previous block
  void SyncArp();                       // the sound's arpeggiator settings -> mArp; audio thread
  void PlayKey(int midi, double vel);   // a note on mKeyboard: a played key, or one of the arpeggio
  void LiftKey(int midi);
  void ApplyControllers();
  // A wavetable chosen by automation or a controller is built in OnIdle; until then the oscillator keeps its table.
  std::array<std::atomic<int>, 3> mWtWanted{ -1, -1, -1 };
  std::atomic<bool> mWtBuilt{false};
  int mWtInUse[3] = { 0, 0, 0 };                // last built table of each oscillator (mSynthMutex)
  std::atomic<bool> mCtlDirty{false};           // a controller has moved or the assignments have changed
  bssgroover::CtlInput mCtlIn;                         // audio thread writes; read with mSynthMutex held
  bssgroover::SynthParams mCtlSynth;                   // the set values with the assignments applied, mSynthMutex held
  bssgroover::FxParams mCtlFx;                         // the same for the effects, mFxMutex held

  // Mono (SynthParams::mono): called before every new note, from all three note sources (keyboard, preview,
  // sequencer). The note then plays on kMonoVoice, which carries on (oscillators, filter, level); voices still
  // sounding from poly mode are faded out. Returns false (and does nothing) in poly mode.
  static constexpr int kMonoVoice = bssgroover::Keyboard::kMonoVoice;
  bool ChokeForMono();

  // Steps of ProcessBlock, all on the audio thread.
  int IdleVoice() const;
  int SequencerVoice();
  void TriggerPreviews();
  void CollectDueNotes(int nFrames);
  void RenderVoices(int nFrames);
  double mGateBeatPos = 0.0;        // gate clock position (beats) of the audio segment being set up (audio thread only)
  double mGateNoteBeat = -1.0;      // clock position of the latest note-on, -1 = none (audio thread only)
  double mGateFreeBeat = 0.0;       // gate clock without a running DAW transport (audio thread only)
  bool   mGatePrevPlaying = false;  // internal playback was running in the previous block
  void PublishPlayPosition();
  void ApplyEffects(int nFrames);
  void WriteOutput(sample** outputs, int nFrames, int nChans);
  std::atomic<bool> mMono{true};   // UI thread writes in HandleSynthParams, audio thread reads
  std::atomic<bool> mLegato{false};
  std::atomic<bool> mArpOn{false}, mArpHold{false};
  std::atomic<int> mArpMode{0}, mArpOct{1}, mArpBeat{14};
  std::atomic<double> mArpGate{0.5};
  std::atomic<bool> mGlideAuto{false};
  std::atomic<int> mPoly{kNumVoices};
  std::atomic<double> mReleaseMs{400.0};   // amp release, part of the tail told to the host
  std::atomic<bool> mDcSilenceBleed{false};   // envCurve > 0 or filterMode >= 5: the DC blocker bleeds its charge during exact silence

  // --- Host parameters (dsp/HostParams.h): one per Engine control, so the host can automate every one. ---
  void InitHostParams();
  void ParamsFromSound();                 // parameter values := current sound
  void ApplyHostChanges();                // audio thread: automated values -> voices and effects
  void ApplyAllHostParams();              // all parameter values -> sound (state load)
  bool ApplyOneHostParam(int idx);        // one value into mSynthParams / mFxParams; mSynthMutex and mFxMutex held
  void SetVoiceParams();                  // mSynthParams -> voices; mSynthMutex held
  static void PrepareWavetables(const bssgroover::SynthParams& p);   // builds the tables a sound reads; not for the audio thread
  void HoldUnbuiltWavetables();           // keeps the voices off tables that are not built yet; mSynthMutex held
  // Another sound was chosen: until the old one has faded out and been cleared, new values are only stored.
  void HandleSoundChange(const nlohmann::json& payload);
  void CutSound(int nFrames);             // audio thread: fade out, then clear and take the new sound
  std::atomic<bool> mCutPending{false};
  double mCutGain = 1.0;                  // audio thread only
  void HandleParamEdit(const nlohmann::json& payload);
  void HandleParamMenu(const nlohmann::json& payload);
  void SendHostParams(bool onlyChanged);  // UI thread
  nlohmann::json HostValues() const;      // control id -> value
  std::string PatchStateText(const std::string& text) const;   // UI state with the current parameter values
  std::mutex mSynthMutex;                 // guards mSynthParams
  bssgroover::SynthParams mSynthParams;          // the sound: from the page, changed by automation
  std::array<std::atomic<bool>, bssgroover::kNumHostParams> mHostDirty{};   // automated, not yet applied
  std::array<std::atomic<bool>, bssgroover::kNumHostParams> mUiDirty{};     // automated, not yet shown
  std::atomic<bool> mAnyHostDirty{false}, mAnyUiDirty{false};
  std::atomic<bool> mHostValuesOwned{false};   // the parameters hold the project's values: a fresh page must not reset them
  std::atomic<double> mGate{90.0}, mSeqGate{90.0};   // Gate now, and as the playing sequences were built with

  // Mono mix buffer, reused across ProcessBlock calls (grown when a larger block arrives).
  // Audio thread only.
  std::vector<double> mMonoBuf;           // voice mix, left (mono voices: both channels)
  std::vector<double> mVoiceR;            // voice mix, right (stereo through unison)
  int mLastMidi = -1;                     // previous played note (audio thread) for portamento

  // Effect chain behind the voices. Only the audio thread (and OnReset) touches it; the UI thread hands new
  // parameters over through mFxParams / mFxDirty.
  bssgroover::StereoFxChain mFx;                 // chorus, phaser, flanger, tempo-synced echo, reverb; audio thread only
  std::mutex mFxMutex;                    // guards mFxParams (UI thread writes, audio thread takes over)
  bssgroover::FxParams mFxParams;                // last params from the UI
  std::atomic<bool> mFxDirty{false};      // new params waiting for the audio thread
  std::atomic<double> mFxBpm{120.0};      // tempo the synced echo follows (host tempo when armed+running, else the preview BPM)
  std::atomic<double> mHostTempo{0.0};    // DAW tempo (audio thread writes, OnIdle sends it to the UI)
  double mHostTempoSent = 0.0;            // UI thread: last value sent (0 = send again)
  // Limiter: what it did since OnIdle last looked (audio thread raises, OnIdle takes), and the delay it adds.
  std::atomic<double> mLimIn{0.0}, mLimOut{0.0}, mLimGain{1.0}, mCompDb[3]{}, mCompUp[3]{};   // compressor: taken away / added per band
  std::atomic<int> mLimLatency{0};
  int mLimLatencySent = -1;               // UI thread
  bool mLimMeterQuiet = true;             // UI thread: the last values sent were silence
  std::atomic<double> mFreeBpm{120.0};    // BPM of the internal preview (previewPlay/previewSwap)
  std::vector<double> mFxL, mFxR;
  bssgroover::DcBlocker mDcL, mDcR;              // removes the DC offset left by saturating filters and long drones

  // Mute button (HandleMixParams): the audio thread silences the voices before the FX chain.
  std::atomic<bool> mVoiceMute{false};

  // Host-transport-synced playback and free-running preview.
  bssgroover::HostScheduler mHostScheduler;
  std::atomic<bool> mPreviewStoppedByHost{false};
  bssgroover::FreeScheduler mFreeScheduler;

  // Armed flag for host-synced playback: audio only flows while the DAW transport runs.
  std::atomic<bool> mHostArmed{false};

  // Master volume (0..4 = 0..400 %): final gain behind the effects.
  std::atomic<double> mMasterVol{1.0};

  // --- Playhead for the UI: ProcessBlock (audio thread) publishes the current beat position;
  // OnIdle (UI thread) forwards it to JS throttled to ~10 Hz while playback is active.
  // beat < 0 means "not playing" (JS clears the cursor line).
  std::atomic<double> mPlayPosBeat{-1.0};
  std::atomic<double> mPlayPosTotal{0.0};

  // UI-thread-only throttle state for the playhead bridge messages.
  std::chrono::steady_clock::time_point mLastPlayheadSent{};
  bool mLastPlayheadActive = false;   // last active state sent to JS
  bool mPlayheadDirty = false;        // state changed: send immediately
#endif
};
