// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
#include "BSSGroover.h"
#include "IPlug_include_in_plug_src.h"
#ifdef VST3_API
#include "pluginterfaces/vst/ivstcontextmenu.h"
#endif

#include <algorithm>
#include <cctype>
#include <cmath>
#include <filesystem>
#include <fstream>
#include <set>
#include <string>

#ifdef OS_WIN
#include <windows.h>
#include <commdlg.h>
#include <shlobj.h>
#include "../iPlug2/IGraphics/Platforms/IGraphicsWin_dnd.h"

// Web interface compiled into the plugin; when this hook is set, the WebView serves it from memory.
bool BSSGrooverEmbeddedWebResource(const char* path, const unsigned char** data, size_t* size, const char** mime);
extern bool (*gIPlugEmbeddedWebResource)(const char* path, const unsigned char** data, size_t* size, const char** mime);
#ifdef OS_WIN
void BSSGrooverWebViewLog(const char* fmt, ...);
void BSSGrooverSetWebViewDevTools(iplug::IWebView* owner, bool enable);
#endif
#endif

#ifdef OS_MAC
#include "PlatformFileDialog.h"
#endif

namespace {

// Minimal base64 decoder for the binary MIDI data the page sends.
bool Base64Decode(const std::string& in, std::string& out)
{
  static const char kTable[] = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

  int vals[4] = {};
  int nvals = 0;
  out.clear();

  for (unsigned char c : in)
  {
    if (c == '=' || c == '\n' || c == '\r' || c == ' ') continue;
    const char* found = std::strchr(kTable, static_cast<char>(c));
    if (!found) return false;
    vals[nvals++] = static_cast<int>(found - kTable);
    if (nvals == 4)
    {
      out.push_back(static_cast<char>((vals[0] << 2) | (vals[1] >> 4)));
      out.push_back(static_cast<char>(((vals[1] & 15) << 4) | (vals[2] >> 2)));
      out.push_back(static_cast<char>(((vals[2] & 3) << 6) | vals[3]));
      nvals = 0;
    }
  }

  // Trailing partial group: only the first byte is valid.
  if (nvals == 1) return false;   // invalid base64 length
  if (nvals >= 2) { out.push_back(static_cast<char>((vals[0] << 2) | (vals[1] >> 4))); out.pop_back(); }
  if (nvals == 3) { out.push_back(static_cast<char>(((vals[1] & 15) << 4) | (vals[2] >> 2))); out.pop_back(); }
  return true;
}

#ifdef OS_WIN
// UTF-8 <-> UTF-16. The web UI and the JSON bridge speak UTF-8, the file dialogs UTF-16.
std::wstring Utf8ToWide(const std::string& s)
{
  const int n = MultiByteToWideChar(CP_UTF8, 0, s.data(), static_cast<int>(s.size()), nullptr, 0);
  std::wstring w(static_cast<size_t>(n), L'\0');
  if (n > 0) MultiByteToWideChar(CP_UTF8, 0, s.data(), static_cast<int>(s.size()), &w[0], n);
  return w;
}

std::string WideToUtf8(const wchar_t* w)
{
  const int n = WideCharToMultiByte(CP_UTF8, 0, w, -1, nullptr, 0, nullptr, nullptr);   // includes the terminator
  if (n <= 1) return "";
  std::string s(static_cast<size_t>(n), '\0');
  WideCharToMultiByte(CP_UTF8, 0, w, -1, &s[0], n, nullptr, nullptr);
  s.pop_back();
  return s;
}

// Native save dialog for file exports (MIDI, project JSON). Returns the chosen path (UTF-8), or empty on cancel/error.
// `filter` is the OPENFILENAME filter string ("Type (*.ext)\0*.ext\0..."), `defExt` the default extension without dot.
std::string WinSaveFileDialog(const char* suggestedFilename, const wchar_t* filter, const wchar_t* defExt)
{
  wchar_t filePath[MAX_PATH * 4] = {};
  const std::wstring suggested = Utf8ToWide((suggestedFilename && *suggestedFilename) ? suggestedFilename : "berliner-schule.mid");
  wcsncpy_s(filePath, suggested.c_str(), _TRUNCATE);

  OPENFILENAMEW ofn = {};
  ofn.lStructSize = sizeof(ofn);
  ofn.hwndOwner = nullptr;
  ofn.lpstrFilter = filter;
  ofn.lpstrFile = filePath;
  ofn.nMaxFile = static_cast<DWORD>(MAX_PATH * 4);
  ofn.lpstrDefExt = defExt;
  ofn.Flags = OFN_OVERWRITEPROMPT | OFN_PATHMUSTEXIST;

  if (GetSaveFileNameW(&ofn))
    return WideToUtf8(filePath);

  return "";
}

// Native open dialog for file loads (project JSON). Returns the chosen path (UTF-8), or empty on cancel/error.
std::string Win32OpenFileDialog(const wchar_t* filter, const wchar_t* defExt)
{
  wchar_t filePath[MAX_PATH * 4] = {};

  OPENFILENAMEW ofn = {};
  ofn.lStructSize = sizeof(ofn);
  ofn.hwndOwner = nullptr;
  ofn.lpstrFilter = filter;
  ofn.lpstrFile = filePath;
  ofn.nMaxFile = static_cast<DWORD>(MAX_PATH * 4);
  ofn.lpstrDefExt = defExt;
  ofn.Flags = OFN_FILEMUSTEXIST | OFN_PATHMUSTEXIST;

  if (GetOpenFileNameW(&ofn))
    return WideToUtf8(filePath);

  return "";
}
#endif // OS_WIN

// The MIDI file the page sends as base64; false when it is not at least a complete header.
bool DecodeMidi(const nlohmann::json& payload, std::string& smf)
{
  return Base64Decode(payload.value("data", ""), smf) && smf.size() >= 14;
}

enum class EFileWrite { Ok, CannotOpen, Failed };

EFileWrite WriteFileBytes(const std::filesystem::path& path, const std::string& data)
{
  std::ofstream f(path, std::ios::binary | std::ios::trunc);
  if (!f) return EFileWrite::CannotOpen;
  f.write(data.data(), static_cast<std::streamsize>(data.size()));
  f.close();
  return f.good() ? EFileWrite::Ok : EFileWrite::Failed;
}

// Save dialogs of the two file types; `view` is the plugin window (used on macOS). Empty path = cancelled.
std::string AskMidiSavePath(void* view, const std::string& suggested)
{
#ifdef OS_WIN
  return WinSaveFileDialog(suggested.c_str(), L"MIDI Files (*.mid)\0*.mid\0All files (*.*)\0*.*\0", L"mid");
#else
  return MacSaveFileDialog(view, "mid", "MIDI File", suggested);
#endif
}

std::string AskProjectSavePath(void* view, const std::string& suggested)
{
#ifdef OS_WIN
  return WinSaveFileDialog(suggested.c_str(), L"BSSGroover Project (*.json)\0*.json\0All files (*.*)\0*.*\0", L"json");
#else
  return MacSaveFileDialog(view, "json", "BSSGroover Project", suggested);
#endif
}

} // namespace

BSSGroover::BSSGroover(const InstanceInfo& info)
: Plugin(info, MakeConfig(bssgroover::kNumHostParams, 1))
{
  InitHostParams();
  bssgroover::WtBank::Get().Prepare(0);   // the table every oscillator starts with
#if IPLUG_DSP
  const double sr = GetSampleRate();
  for (auto& v : mVoices) v.SetSampleRate(sr);
  mFx.SetSampleRate(sr);
  mKeyboard.Init(mVoices.data(), kNumVoices);
  mPendingPreviews.reserve(64);
  mTakenPreviews.reserve(64);
  mDue.reserve(1024);
  ApplyEngineState(std::string("{\"engine\":") + bssgroover::DefaultSoundJson() + "}");
  ParamsFromSound();
#endif

#if IPLUG_EDITOR
  SetMaxJSStringLength(static_cast<int>(mMaxJSBufferSize));

  // Developer tools (right-click > Inspect) are off; the Options menu switches them.
  SetEnableDevTools(false);

#ifdef OS_WIN
  BSSGrooverWebViewLog("=== BSSGroover plugin constructed (this DLL is loaded) ===");
  BSSGrooverWebViewLog("editor size %dx%d, HasUI=%d", GetEditorWidth(), GetEditorHeight(), HasUI() ? 1 : 0);
  // The web interface is part of the plugin. With the environment variable BSSGROOVER_WEB_ROOT set to a folder containing
  // index.html it is loaded from there, so the page can be edited without rebuilding.
  char devWebRoot[MAX_PATH] = {};
  const bool useDevWebRoot = GetEnvironmentVariableA("BSSGROOVER_WEB_ROOT", devWebRoot, MAX_PATH) > 0;
  if (!useDevWebRoot) gIPlugEmbeddedWebResource = &BSSGrooverEmbeddedWebResource;
  BSSGrooverWebViewLog("embedded resource hook %s", useDevWebRoot ? "OFF (BSSGROOVER_WEB_ROOT set)" : "set");
#endif

  mEditorInitFunc = [this]()
  {
    DBGMSG("BSSGroover: mEditorInitFunc / OnWebViewReady fired\n");
#ifdef OS_WIN
    BSSGrooverWebViewLog("mEditorInitFunc fired (webview ready)");
#endif
#ifdef OS_WIN
    char root[MAX_PATH] = {};
    if (GetEnvironmentVariableA("BSSGROOVER_WEB_ROOT", root, MAX_PATH) > 0)
    {
      const std::string indexPath = (std::filesystem::path(root) / "index.html").string();
      DBGMSG("BSSGroover: loading web UI from BSSGROOVER_WEB_ROOT: %s\n", indexPath.c_str());
      LoadFile(indexPath.c_str());
    }
    else
    {
      // The interface is served from the compiled-in files.
      DBGMSG("BSSGroover: loading embedded web UI\n");
      LoadURL("https://iplug.example/index.html");
    }
#else
#if defined(DEBUG) || defined(_DEBUG)
    LoadFile((std::string(BSSGROOVER_WEB_DIR) + "/index.html").c_str());
#else
    LoadFile("index.html", GetBundleID());
#endif
#endif
    EnableScroll(false);

    // Fit the WebView to the host window's client area: without this it can stay at 0x0 (black window) in hosts that
    // send no resize event after attaching.
    UpdateWebViewBoundsForHostWindow();
  };
#endif
}

#if IPLUG_EDITOR
#ifdef OS_WIN
namespace {
  const UINT kDragResizeMsg = WM_APP + 1;
  const UINT kParamMenuMsg = WM_APP + 2;

  LRESULT CALLBACK BSSGROOVER_ResizeTimerWndProc(HWND hwnd, UINT msg, WPARAM wParam, LPARAM lParam)
  {
    if (msg == kDragResizeMsg)
    {
      BSSGroover* self = reinterpret_cast<BSSGroover*>(GetWindowLongPtrW(hwnd, GWLP_USERDATA));
      if (self) self->OnDragResizeTimerFired();
      return 0;
    }
    if (msg == kParamMenuMsg)
    {
      BSSGroover* self = reinterpret_cast<BSSGroover*>(GetWindowLongPtrW(hwnd, GWLP_USERDATA));
      if (self) self->ShowParamMenu();
      return 0;
    }
    return DefWindowProcW(hwnd, msg, wParam, lParam);
  }
}

void BSSGroover::EnsureResizeTimerWindow()
{
  if (mResizeTimerWnd) return;
  HWND hwnd = CreateWindowExW(0, L"STATIC", L"", 0, 0, 0, 0, 0, HWND_MESSAGE, nullptr, nullptr, nullptr);
  if (!hwnd)
  {
    BSSGrooverWebViewLog("EnsureResizeTimerWindow: CreateWindowExW failed, GetLastError=%lu", (unsigned)GetLastError());
    return;
  }
  SetWindowLongPtrW(hwnd, GWLP_USERDATA, reinterpret_cast<LONG_PTR>(this));
  SetWindowLongPtrW(hwnd, GWLP_WNDPROC, reinterpret_cast<LONG_PTR>(BSSGROOVER_ResizeTimerWndProc));
  mResizeTimerWnd = hwnd;
}

void BSSGroover::OnDragResizeTimerFired()
{
  mDragResizePosted = false;
  mAwaitingSelfInitiatedResize = true;
  // Only ask the host for the new frame. Resize() would also set the WebView bounds and treat the pixel size as a
  // logical one, which makes the interface jump on scaled displays.
  EditorResizeFromUI(mPendingDragW, mPendingDragH, true);
}
#endif // OS_WIN

void BSSGroover::CloseWindow()
{
  HandlePreviewStop();
#ifdef OS_WIN
  if (mResizeTimerWnd)
  {
    DestroyWindow(static_cast<HWND>(mResizeTimerWnd));
    mResizeTimerWnd = nullptr;
  }
  mDragResizePosted = false;
  mAwaitingSelfInitiatedResize = false;
#endif
  WebViewEditorDelegate::CloseWindow();
}

void BSSGroover::UpdateWebViewBoundsForHostWindow()
{
#ifdef OS_WIN
  HWND hwnd = static_cast<HWND>(WebViewEditorDelegate::mView);
  RECT clientRect{};
  GetClientRect(hwnd, &clientRect);
  UINT dpi = GetDpiForWindow(hwnd);
  const float hostScale = dpi / 96.0f;
  const float logicalW = (clientRect.right - clientRect.left) / hostScale;
  const float logicalH = (clientRect.bottom - clientRect.top) / hostScale;
  SetWebViewBounds(0.f, 0.f, logicalW, logicalH, 1.0f);
#else
  SetWebViewBounds(0.f, 0.f, static_cast<float>(PLUG_WIDTH), static_cast<float>(PLUG_HEIGHT), 1.0f);
#endif
}

bool BSSGroover::ConstrainEditorResize(int& w, int& h) const
{
  const int origW = w, origH = h;
  const double scale = (static_cast<double>(w) / PLUG_WIDTH + static_cast<double>(h) / PLUG_HEIGHT) / 2.0;
  w = static_cast<int>(std::lround(PLUG_WIDTH * scale));
  h = static_cast<int>(std::lround(PLUG_HEIGHT * scale));
  w = Clip(w, GetMinWidth(), GetMaxWidth());
  h = Clip(h, GetMinHeight(), GetMaxHeight());
  if (w != static_cast<int>(std::lround(PLUG_WIDTH * scale)))
    h = Clip(static_cast<int>(std::lround(PLUG_HEIGHT * (static_cast<double>(w) / PLUG_WIDTH))), GetMinHeight(), GetMaxHeight());
  return (w == origW && h == origH);
}

void BSSGroover::OnParentWindowResize(int width, int height)
{

  if (mAwaitingSelfInitiatedResize)
  {
    mAwaitingSelfInitiatedResize = false;
    UpdateWebViewBoundsForHostWindow();
    EditorResizeFromUI(width, height, false);
    return;
  }

  // Host-initiated resize: apply bounds and schedule a plugin-initiated resize for proper frame update.
  float hostScale = 1.0f;
#ifdef OS_WIN
  HWND hwnd = static_cast<HWND>(WebViewEditorDelegate::mView);
  UINT dpi = GetDpiForWindow(hwnd);
  hostScale = dpi / 96.0f;
#endif
  const float logicalW = width / hostScale;
  const float logicalH = height / hostScale;

  SetWebViewBounds(0.f, 0.f, logicalW, logicalH, 1.0f);
  EditorResizeFromUI(width, height, false);

#ifdef OS_WIN
  mPendingDragW = width;
  mPendingDragH = height;
  EnsureResizeTimerWindow();
  if (mResizeTimerWnd && !mDragResizePosted)
  {
    mDragResizePosted = true;
    PostMessage(static_cast<HWND>(mResizeTimerWnd), kDragResizeMsg, 0, 0);
  }
#endif
}

// Right click on an Engine control. The menu runs its own message loop, so it is opened after the web view's message
// handler has returned.
void BSSGroover::HandleParamMenu(const nlohmann::json& payload)
{
#ifdef OS_WIN
  const std::string id = payload.value("id", "");
  for (int i = 0; i < bssgroover::kNumHostParams; ++i)
    if (id == bssgroover::kHostParams[i].id)
    {
      mMenuParam = i;
      EnsureResizeTimerWindow();
      if (mResizeTimerWnd) PostMessage(static_cast<HWND>(mResizeTimerWnd), kParamMenuMsg, 0, 0);
      return;
    }
#else
  (void)payload;
#endif
}

#ifdef OS_WIN
// The host's own menu for a parameter (automation clip, MIDI link, ...), at the mouse position. Hosts without such a
// menu show nothing.
void BSSGroover::ShowParamMenu()
{
  const int param = mMenuParam;
  mMenuParam = -1;
#ifdef VST3_API
  HWND parent = static_cast<HWND>(WebViewEditorDelegate::mView);
  if (param < 0 || !parent || !GetView()) return;
  Steinberg::FUnknownPtr<Steinberg::Vst::IComponentHandler3> handler(getComponentHandler());
  if (!handler) return;
  const Steinberg::Vst::ParamID id = static_cast<Steinberg::Vst::ParamID>(param);
  Steinberg::Vst::IContextMenu* menu = handler->createContextMenu(GetView(), &id);
  if (!menu) return;
  POINT at{};
  GetCursorPos(&at);
  ScreenToClient(parent, &at);
  menu->popup(static_cast<Steinberg::UCoord>(at.x), static_cast<Steinberg::UCoord>(at.y));
  menu->release();
#else
  (void)param;
#endif
}
#endif

void BSSGroover::HandleSetUIScale(const nlohmann::json& payload)
{
  float scale = payload.value("scale", 1.0);
  scale = std::max(0.5f, std::min(3.0f, scale));

  const int w = static_cast<int>(PLUG_WIDTH * scale);
  const int h = static_cast<int>(PLUG_HEIGHT * scale);

  // Only request the window resize. When the host keeps the size, no OnParentWindowResize() follows, so the flag is set
  // only for a real change; the WebView bounds are synced from the actual client rect in OnParentWindowResize().
  if (w != GetEditorWidth() || h != GetEditorHeight())
    mAwaitingSelfInitiatedResize = true;

  EditorResizeFromUI(w, h, true);
}

void BSSGroover::HandleSetDevTools(const nlohmann::json& payload)
{
  const bool enabled = payload.value("enabled", false);
#ifdef OS_WIN
  BSSGrooverSetWebViewDevTools(this, enabled);
#else
  SetEnableDevTools(enabled);
#endif
}
#endif // IPLUG_EDITOR

#if IPLUG_DSP
// The host reports its sample rate after construction (and again when it changes).
void BSSGroover::OnReset()
{
  const double sr = GetSampleRate();
  for (auto& v : mVoices) v.SetSampleRate(sr);
  mFx.SetSampleRate(sr);
  mLimLatency.store(mFx.LatencySamples(), std::memory_order_relaxed);
  SetLatency(mFx.LatencySamples());
  const size_t block = static_cast<size_t>(std::max(GetBlockSize(), 4096));
  if (mMonoBuf.size() < block) mMonoBuf.resize(block);
  if (mVoiceR.size() < block) mVoiceR.resize(block);
  if (mFxL.size() < block) { mFxL.resize(block); mFxR.resize(block); }
}

// MIDI keyboard input, on the audio thread right before ProcessBlock(), so voices need no locking. Held notes sound
// until note-off (or CC 120 / 123) and then release. Stopping the playback does not end them.

// Called before ProcessBlock: the message waits for its position inside the block (RenderVoices).
void BSSGroover::ProcessMidiMsg(const IMidiMsg& msg)
{
  if (!mMidiQueue.Add(msg)) HandleMidi(msg);   // queue full: at once rather than never
}

void BSSGroover::PlayKey(int midi, double vel)
{
  mGateNoteBeat = mGateBeatPos;
  mKeyboard.SetLimit(mPoly.load(std::memory_order_relaxed));
  mKeyboard.NoteOn(midi, vel, mMono.load(std::memory_order_relaxed), mLegato.load(std::memory_order_relaxed), mLastMidi,
                   mGlideAuto.load(std::memory_order_relaxed));
}

void BSSGroover::LiftKey(int midi)
{
  mKeyboard.NoteOff(midi, mMono.load(std::memory_order_relaxed), mLegato.load(std::memory_order_relaxed), mLastMidi);
}

void BSSGroover::SyncArp()
{
  const bool on = mArpOn.load(std::memory_order_relaxed);
  if (on != mArpActive)
  {
    mKeyboard.AllOff();   // keys held over the switch have to be pressed again
    mArp.Reset();
    mArpActive = on;
    if (on) mArp.Pedal(mPedalDown);
    else mKeyboard.Sustain(mPedalDown);
  }
  mArp.SetParams(mArpMode.load(std::memory_order_relaxed), mArpOct.load(std::memory_order_relaxed), mArpBeat.load(std::memory_order_relaxed),
                 mArpGate.load(std::memory_order_relaxed), mArpHold.load(std::memory_order_relaxed));
}

void BSSGroover::HandleMidi(const IMidiMsg& msg)
{
  const bool mono = mMono.load(std::memory_order_relaxed);
  const bool legato = mLegato.load(std::memory_order_relaxed);

  switch (msg.mStatus >> 4)
  {
    case IMidiMsg::kNoteOn:
      if (msg.mData2 == 0)   // note-on with velocity 0 is a note-off by MIDI convention
      {
        if (mArpActive) mArp.Release(msg.mData1);
        else mKeyboard.NoteOff(msg.mData1, mono, legato, mLastMidi);
      }
      else if (mArpActive) mArp.Press(msg.mData1, msg.mData2 / 127.0);
      else PlayKey(msg.mData1, msg.mData2 / 127.0);   // master volume is applied behind the effects, not per voice
      break;

    case IMidiMsg::kNoteOff:
      if (mArpActive) mArp.Release(msg.mData1);
      else mKeyboard.NoteOff(msg.mData1, mono, legato, mLastMidi);
      break;

    case IMidiMsg::kPitchWheel:
      for (auto& v : mVoices) v.SetBend(msg.PitchWheel());   // the bend range parameter scales it in the voice
      mCtlIn.bend = msg.PitchWheel(); mCtlDirty = true;
      break;

    case IMidiMsg::kChannelAftertouch:
      for (auto& v : mVoices) v.SetPressure(msg.mData1 / 127.0);
      mCtlIn.touch = msg.mData1 / 127.0; mCtlDirty = true;
      break;

    case IMidiMsg::kControlChange:
      mCtlIn.cc[msg.mData1 & 127] = msg.mData2 / 127.0; mCtlDirty = true;
      if (msg.mData1 == 1) mCtlIn.wheel = msg.mData2 / 127.0;
      if (msg.mData1 == 121) mCtlIn = bssgroover::CtlInput();
      switch (msg.mData1)
      {
        case 1:  for (auto& v : mVoices) v.SetModWheel(msg.mData2 / 127.0); break;
        case 64:
          mPedalDown = msg.mData2 >= 64;
          if (mArpActive) mArp.Pedal(mPedalDown);
          else mKeyboard.Sustain(mPedalDown);
          break;
        case 121:   // Reset All Controllers
          mPedalDown = false;
          mArp.Pedal(false);
          mKeyboard.Sustain(false);
          for (auto& v : mVoices) { v.SetBend(0.0); v.SetModWheel(0.0); v.SetPressure(0.0); }
          break;
        case 120:   // All Sound Off
        case 123:   // All Notes Off
          mPedalDown = false;
          mArp.Stop();
          mKeyboard.AllOff();
          break;
        default: break;
      }
      break;

    default:
      break;
  }
}

bool BSSGroover::ChokeForMono()
{
  if (!mMono.load(std::memory_order_relaxed)) return false;
  for (int i = 0; i < kNumVoices; ++i)
    if (i != kMonoVoice) mVoices[i].Choke();
  mKeyboard.Forget();   // keys replaced by the new note must not release it
  return true;
}

// A free voice, or -1.
int BSSGroover::IdleVoice() const
{
  const int poly = mPoly.load(std::memory_order_relaxed);
  for (int i = 0; i < poly; ++i)
    if (!mVoices[i].IsActive()) return i;
  return -1;
}

// One-shot notes queued by the note editor. They only take free voices: a preview never cuts a sounding note.
void BSSGroover::TriggerPreviews()
{
  if (mPreviewMutex.try_lock())   // never wait for the UI thread: the note then starts one block later
  {
    mTakenPreviews.swap(mPendingPreviews);
    mPreviewMutex.unlock();
  }
  for (const auto& pv : mTakenPreviews)
  {
    if (pv.hold != 0)
    {
      IMidiMsg msg;
      if (pv.hold > 0) msg.MakeNoteOnMsg(pv.midi, std::max(1, static_cast<int>(pv.vel01 * 127.0 + 0.5)), 0);
      else msg.MakeNoteOffMsg(pv.midi, 0);
      HandleMidi(msg);
      continue;
    }
    if (mArpActive)
    {
      mArp.Play(pv.midi, pv.vel01, pv.durSec * std::max(1.0, mFxBpm.load(std::memory_order_relaxed)) / 60.0, 0.0);
      continue;
    }
    const int idx = ChokeForMono() ? kMonoVoice : IdleVoice();
    if (idx < 0) continue;
    mVoices[idx].Trigger(pv.midi, pv.vel01, pv.durSec, 1.0, mLastMidi);
    mLastMidi = pv.midi;
  }
  mTakenPreviews.clear();
}

// Fills mDue with the sequencer notes of this block. Only one source plays: a running DAW transport stops the internal
// playback.
void BSSGroover::CollectDueNotes(int nFrames)
{
  mDue.clear();
  // With no notes armed (empty song) the DAW transport does not take over from the preview.
  const bssgroover::Sequence* armedSeq = mHostScheduler.AudioSequence();
  if (mFreeScheduler.IsPlaying() && mHostArmed.load(std::memory_order_relaxed) && GetTransportIsRunning()
      && !(armedSeq && armedSeq->events.empty()))
  {
    mFreeScheduler.Stop();
    mPreviewStoppedByHost.store(true, std::memory_order_release);   // OnIdle tells the page
  }
  if (mHostArmed.load(std::memory_order_relaxed))
    mHostScheduler.Advance(GetPPQPos(), GetTempo(), GetTransportIsRunning(), nFrames, GetSampleRate(), mDue);
  mFreeScheduler.Advance(nFrames, GetSampleRate(), mDue);

  std::sort(mDue.begin(), mDue.end(),
            [](const bssgroover::DueEvent& a, const bssgroover::DueEvent& b) { return a.sampleOffset < b.sampleOffset; });

  // Mono: of the notes that start together (a chord), only the lowest one sounds.
  if (mMono.load(std::memory_order_relaxed) && !mArpActive) bssgroover::KeepLowestPerOffset(mDue);   // the arpeggiator plays the chord
}

// Voice for a sequencer note: the mono voice, else a free one, else the one closest to its natural end (a young drone
// is never cut by a short note).
int BSSGroover::SequencerVoice()
{
  if (ChokeForMono()) return kMonoVoice;
  int idx = IdleVoice();
  if (idx >= 0) return idx;
  double bestProgress = -1.0;
  const int poly = mPoly.load(std::memory_order_relaxed);
  for (int i = 0; i < poly; ++i)
  {
    const double p = mVoices[i].ProgressFrac();
    if (p > bestProgress) { bestProgress = p; idx = i; }
  }
  mKeyboard.Unhold(idx);   // a stolen keyboard note is no longer held by its key
  return idx;
}

// Renders the voices into mMonoBuf / mVoiceR, starting each note of mDue at its sample offset.
void BSSGroover::RenderVoices(int nFrames)
{
  if (static_cast<int>(mMonoBuf.size()) < nFrames) mMonoBuf.resize(nFrames);
  std::fill(mMonoBuf.begin(), mMonoBuf.begin() + nFrames, 0.0);
  if (static_cast<int>(mVoiceR.size()) < nFrames) mVoiceR.resize(nFrames);
  std::fill(mVoiceR.begin(), mVoiceR.begin() + nFrames, 0.0);

  // Gate clock (gate steps of the synth voice): the host's PPQ position while the DAW transport runs, else a counter that restarts with the
  // internal playback and otherwise just runs, so the gate also works for notes played live. Every voice is set to the exact position of the
  // segment it renders next (sample accurate, also for notes that start inside the block).
  // While the DAW transport runs, the same position also anchors the tempo-synced LFO phases: every voice receives it at each
  // segment start, so restarts and position jumps are reproducible. Free-rate LFOs and retrig/envelope triggers keep their
  // own phase; without a running transport nothing is injected.
  const bool gateHost = mHostArmed.load(std::memory_order_relaxed) && GetTransportIsRunning();
  double gateBpm = gateHost ? GetTempo() : mFreeBpm.load(std::memory_order_relaxed);
  if (!(gateBpm > 0.0)) gateBpm = 120.0;
  const double gateBps = gateBpm / (60.0 * GetSampleRate());
  double gateBeat0;
  if (gateHost) gateBeat0 = GetPPQPos();
  else
  {
    const bool playing = mFreeScheduler.IsPlaying();
    if (playing && !mGatePrevPlaying) { mGateFreeBeat = 0.0; mGateNoteBeat = -1.0; }
    mGatePrevPlaying = playing;
    gateBeat0 = mGateFreeBeat;
    mGateFreeBeat += nFrames * gateBps;
  }

  // a stopped playback takes its notes out of the arpeggio
  const bool seqPlaying = mFreeScheduler.IsPlaying() || gateHost;
  if (mArpWasPlaying && !seqPlaying) mArp.DropTimed();
  mArpWasPlaying = seqPlaying;

  int pos = 0;
  size_t evIdx = 0;
  const auto midi = [this](const IMidiMsg& msg) { HandleMidi(msg); };
  const auto arpOn = [this, gateBps](int note, double vel)
  {
    const int since = static_cast<int>(mArp.SinceStart() / gateBps);
    for (int i = 0; i < kNumVoices; ++i) mVoices[i].SetKeyElapsed(since);
    PlayKey(note, vel);
    for (int i = 0; i < kNumVoices; ++i) mVoices[i].SetKeyElapsed(0);
  };
  const auto arpOff = [this](int note) { LiftKey(note); };
  while (pos < nFrames)
  {
    mGateBeatPos = gateBeat0 + pos * gateBps;
    mMidiQueue.TakeUntil(pos, midi);
    if (mArpActive) mArp.Run(gateBps, arpOn, arpOff);
    for (; evIdx < mDue.size() && mDue[evIdx].sampleOffset == pos; ++evIdx)
    {
      const bssgroover::DueEvent& ev = mDue[evIdx];
      mGateNoteBeat = mGateBeatPos;
      const double gate = mGate.load(std::memory_order_relaxed) / std::max(1.0, mSeqGate.load(std::memory_order_relaxed));
      if (mArpActive)   // the note goes into the arpeggio for its length
      {
        mArp.Play(ev.midi, ev.vel / 127.0, ev.durSec * gate * gateBpm / 60.0, bssgroover::Arpeggiator::kLag * gateBps);
        continue;
      }
      // Auto portamento: without a note still held there is nothing to glide from; a slide note always glides.
      bool held = false;
      for (int i = 0; i < kNumVoices; ++i) held = held || mVoices[i].IsHeld();
      const int from = mGlideAuto.load(std::memory_order_relaxed) && !held && !ev.slide ? -1 : mLastMidi;
      mVoices[SequencerVoice()].Trigger(ev.midi, ev.vel / 127.0, ev.durSec * gate, 1.0, from, ev.slide);
      mLastMidi = ev.midi;
    }

    int nextOffset = mMidiQueue.NextOffset(nFrames);
    if (evIdx < mDue.size()) nextOffset = std::min(nextOffset, mDue[evIdx].sampleOffset);

    if (mArpActive)
    {
      const int n = mArp.SamplesToNext(gateBps);
      if (n > 0 && n < nextOffset - pos) nextOffset = pos + n;
      mArp.Advance(nextOffset - pos, gateBps);
    }

    if (nextOffset > pos)
      for (auto& v : mVoices)
      {
        v.SetGateBeat(gateBeat0 + pos * gateBps);
        v.SetGateNoteBeat(mGateNoteBeat);
        if (gateHost) v.SetLfoBeat(gateBeat0 + pos * gateBps);   // B3: the synced LFO phase follows the transport position
        v.ProcessStereo(mMonoBuf.data() + pos, mVoiceR.data() + pos, nextOffset - pos);
      }

    pos = nextOffset;
  }
  mMidiQueue.Finish(midi);
}

// Loop position for the UI cursor (OnIdle forwards it). The DAW-synced sequence wins, because that is what sounds;
// otherwise the internal preview. A negative beat clears the cursor.
void BSSGroover::PublishPlayPosition()
{
  double beat = -1.0;
  double total = 0.0;

  if (mHostArmed.load(std::memory_order_relaxed) && GetTransportIsRunning())
  {
    const bssgroover::Sequence* seq = mHostScheduler.AudioSequence();
    if (seq && seq->totalBeats > 1e-9)
    {
      const double r = std::fmod(GetPPQPos(), seq->totalBeats);
      beat = r < 0.0 ? r + seq->totalBeats : r;
      total = seq->totalBeats;
    }
  }
  else if (mFreeScheduler.IsPlaying() && !mFreeScheduler.CurrentBeatPosition(GetSampleRate(), beat, total))
  {
    beat = mPlayPosBeat.load(std::memory_order_relaxed);   // UI thread busy: keep the last position
    total = mPlayPosTotal.load(std::memory_order_relaxed);
  }

  mPlayPosBeat.store(beat, std::memory_order_relaxed);
  mPlayPosTotal.store(total, std::memory_order_relaxed);
}

// Effect chain behind the voices (mMonoBuf / mVoiceR -> mFxL / mFxR), plus the tempo for effects and LFOs.
void BSSGroover::ApplyEffects(int nFrames)
{
  const bool synced = mHostArmed.load(std::memory_order_relaxed) && GetTransportIsRunning();
  const double bpm = synced ? GetTempo() : mFreeBpm.load(std::memory_order_relaxed);
  mFxBpm.store(bpm, std::memory_order_relaxed);
  // New parameters from the UI; if it is writing them right now, they are taken with the next block.
  if (!mCutPending.load(std::memory_order_acquire) && mFxDirty.load(std::memory_order_acquire) && mFxMutex.try_lock())
  {
    mFxDirty.store(false, std::memory_order_relaxed);
    mCtlFx = mFxParams;
    if (mSynthMutex.try_lock())   // the assignments belong to the sound
    {
      mCtlSynth = mSynthParams;
      bssgroover::CtlApply(mSynthParams, mCtlIn, mCtlSynth, mCtlFx);
      mSynthMutex.unlock();
    }
    mFx.SetParams(mCtlFx, bpm);
    mFxMutex.unlock();
  }
  mFx.SetTempo(bpm);
  if (mFxMutex.try_lock())   // the host asks how long the sound rings on, e.g. before it renders
  {
    const double tail = bssgroover::TailSeconds(mReleaseMs.load(std::memory_order_relaxed), mFxParams, bpm);
    mFxMutex.unlock();
    SetTailSize(static_cast<int>(tail * GetSampleRate()));
  }
  for (auto& v : mVoices) v.SetTempo(bpm);

  if (static_cast<int>(mFxL.size()) < nFrames) { mFxL.resize(nFrames); mFxR.resize(nFrames); }
  const bool dcBleed = mDcSilenceBleed.load(std::memory_order_relaxed);   // Moog mode only: no DC ring-out after silence
  for (int s = 0; s < nFrames; s++)
  {
    mFx.Process(mMonoBuf[s], mVoiceR[s], mFxL[s], mFxR[s],
                [&](double& l, double& r) { l = mDcL.Process(l, dcBleed); r = mDcR.Process(r, dcBleed); });
  }
  const bssgroover::LimiterMeter m = mFx.TakeMeter();
  if (m.in > mLimIn.load(std::memory_order_relaxed)) mLimIn.store(m.in, std::memory_order_relaxed);
  if (m.out > mLimOut.load(std::memory_order_relaxed)) mLimOut.store(m.out, std::memory_order_relaxed);
  if (m.gain < mLimGain.load(std::memory_order_relaxed)) mLimGain.store(m.gain, std::memory_order_relaxed);
  for (int b = 0; b < 3; b++)
  {
    if (m.compDb[b] > mCompDb[b].load(std::memory_order_relaxed)) mCompDb[b].store(m.compDb[b], std::memory_order_relaxed);
    if (m.compUp[b] > mCompUp[b].load(std::memory_order_relaxed)) mCompUp[b].store(m.compUp[b], std::memory_order_relaxed);
  }
  mLimLatency.store(mFx.LatencySamples(), std::memory_order_relaxed);
}

// Master volume as the final gain; a mono bus gets the centre mix.
void BSSGroover::WriteOutput(sample** outputs, int nFrames, int nChans)
{
  const double volume = mMasterVol.load(std::memory_order_relaxed);
  const int nOut = std::max(1, nChans);
  for (int s = 0; s < nFrames; s++)
  {
    const double l = mFxL[s], r = mFxR[s];
    if (nOut > 1)
    {
      outputs[0][s] = static_cast<sample>(l * volume);
      for (int c = 1; c < nOut; c++) outputs[c][s] = static_cast<sample>(r * volume);
    }
    else
      outputs[0][s] = static_cast<sample>((l + r) * 0.5 * volume);
  }
}

void BSSGroover::ProcessBlock(sample** inputs, sample** outputs, int nFrames)
{
  (void)inputs;   // instrument: no audio input

  const int nChans = NOutChansConnected();
  for (int s = 0; s < nFrames; s++)
    for (int c = 0; c < nChans; c++)
      outputs[c][s] = 0.0f;

  if (nFrames <= 0) return;

  mHostTempo.store(GetTempo(), std::memory_order_relaxed);   // shown by the UI's "Sync" switch
  ApplyHostChanges();
  ApplyControllers();
  SyncArp();   // before the first key of the block
  if (!mCutPending.load(std::memory_order_acquire)) TriggerPreviews();   // else they would be cut with the old sound
  CollectDueNotes(nFrames);
  RenderVoices(nFrames);
  PublishPlayPosition();

  // Mute silences the voices before the effects, so echo and reverb tails ring out.
  if (mVoiceMute.load(std::memory_order_relaxed))
  {
    std::fill(mMonoBuf.begin(), mMonoBuf.begin() + nFrames, 0.0);
    std::fill(mVoiceR.begin(), mVoiceR.begin() + nFrames, 0.0);
  }

  ApplyEffects(nFrames);
  if (mCutPending.load(std::memory_order_acquire)) CutSound(nFrames);
  WriteOutput(outputs, nFrames, nChans);
}

void BSSGroover::CutSound(int nFrames)
{
  const double step = 1.0 / (0.008 * std::max(1.0, GetSampleRate()));   // 8 ms, no click
  for (int s = 0; s < nFrames; s++)
  {
    mCutGain = std::max(0.0, mCutGain - step);
    mFxL[s] *= mCutGain; mFxR[s] *= mCutGain;
  }
  if (mCutGain > 0.0) return;
  // Never wait for the UI thread: stay silent and try again with the next block.
  if (!mSynthMutex.try_lock()) return;
  if (!mFxMutex.try_lock()) { mSynthMutex.unlock(); return; }
  mCutPending.store(false, std::memory_order_release);
  for (auto& v : mVoices) v.ForgetCarriedState();
  mKeyboard.Forget();
  mArp.Reset();
  mArp.Pedal(mPedalDown);
  SetVoiceParams();
  mFx.Reset();
  mFx.SetParams(mFxParams, mFxBpm.load(std::memory_order_relaxed));
  mFxDirty.store(false, std::memory_order_relaxed);
  mDcL.Reset(); mDcR.Reset();
  mFxMutex.unlock();
  mSynthMutex.unlock();
  mCutGain = 1.0;
}

bool BSSGroover::SerializeState(IByteChunk& chunk) const
{
  nlohmann::json state;
  state["formatVersion"] = 1;
  {
    std::lock_guard<std::mutex> lock(mStateMutex);
    state["projectJson"] = mCachedProjectJson;
  }
  state["params"] = HostValues();

  const std::string dump = state.dump();
  chunk.PutStr(dump.c_str());
  return true;
}

int BSSGroover::UnserializeState(const IByteChunk& chunk, int startPos)
{
  WDL_String str;
  const int nextPos = chunk.GetStr(str, startPos);
  if (nextPos < 0) return startPos;   // empty chunk: keep the defaults

  auto state = nlohmann::json::parse(str.Get(), nullptr, false);
  if (state.is_discarded() || !state.is_object()) return nextPos;

  if (state.contains("projectJson") && state["projectJson"].is_string())
  {
    std::string projectJson = state["projectJson"].get<std::string>();
    ApplyEngineState(projectJson);   // audible right away, also if the editor is never opened
    std::lock_guard<std::mutex> lock(mStateMutex);
    mPendingRestoreText = projectJson;
    mCachedProjectJson = std::move(projectJson);
  }

  // The parameter values are the newest: automation may have changed them after the page saved its state.
  if (state.contains("params") && state["params"].is_object())
  {
    for (int i = 0; i < bssgroover::kNumHostParams; ++i)
    {
      const auto it = state["params"].find(bssgroover::kHostParams[i].id);
      if (it != state["params"].end() && it->is_number()) GetParam(i)->Set(it->get<double>());
    }
    ApplyAllHostParams();
  }
  else
  {
    // A state without parameter values: from the sound, then the exact control values the page saved (Gate among them).
    ParamsFromSound();
    std::string text;
    {
      std::lock_guard<std::mutex> lock(mStateMutex);
      text = mCachedProjectJson;
    }
    const auto ui = nlohmann::json::parse(text, nullptr, false);
    for (int i = 0; ui.is_object() && i < bssgroover::kNumHostParams; ++i)
    {
      const auto it = ui.find(bssgroover::kHostParams[i].id);
      if (it == ui.end()) continue;
      if (it->is_boolean()) GetParam(i)->Set(it->get<bool>() ? 1.0 : 0.0);
      else if (it->is_string()) GetParam(i)->Set(std::atof(it->get<std::string>().c_str()));
    }
    mGate.store(GetParam(bssgroover::kHostGate)->Value());
  }
  mHostValuesOwned.store(true, std::memory_order_relaxed);

  // OnIdle sends it to the page.
  mPendingStateRefresh.store(true, std::memory_order_relaxed);

  return nextPos;
}
#endif // IPLUG_DSP

#if IPLUG_EDITOR
void BSSGroover::OnWebContentLoaded()
{
  WebViewEditorDelegate::OnWebContentLoaded();
  mHostTempoSent = 0.0;   // a fresh page needs the host tempo again
  SendBridgeMessage("pluginInfo", { {"version", PLUG_VERSION_STR} });   // shown in the How To head

  // Host recall before the editor opened: hand the cached UI state to the fresh page.
  {
    std::lock_guard<std::mutex> lock(mStateMutex);
    if (!mCachedProjectJson.empty())
      SendBridgeMessage("restoreState", { {"text", PatchStateText(mCachedProjectJson)} });
  }
  if (mHostValuesOwned.load(std::memory_order_relaxed)) SendHostParams(false);
}

void BSSGroover::OnIdle()
{
  Plugin::OnIdle();

#if IPLUG_DSP
  for (auto& wanted : mWtWanted)
  {
    const int set = wanted.exchange(-1, std::memory_order_acq_rel);
    if (set < 0) continue;
    bssgroover::WtBank::Get().Prepare(set);
    mWtBuilt.store(true, std::memory_order_release);
  }
#endif

  // State was restored after the editor opened (host recall while running): refresh the UI now.
  if (mPendingStateRefresh.exchange(false, std::memory_order_relaxed))
  {
    std::string text;
    {
      std::lock_guard<std::mutex> lock(mStateMutex);
      text = mPendingRestoreText;
    }
    if (!text.empty())
      SendBridgeMessage("restoreState", { {"text", PatchStateText(text)} });
    SendHostParams(false);
  }
  if (mAnyUiDirty.exchange(false, std::memory_order_acquire)) SendHostParams(true);

#if IPLUG_DSP
  const double tempo = mHostTempo.load(std::memory_order_relaxed);
  if (tempo > 0.0 && std::fabs(tempo - mHostTempoSent) > 0.001)
  {
    mHostTempoSent = tempo;
    SendBridgeMessage("hostTempo", { {"bpm", tempo} });
  }

  const int latency = mLimLatency.load(std::memory_order_relaxed);   // the limiter's look-ahead, for the host
  if (latency != mLimLatencySent) { mLimLatencySent = latency; SetLatency(latency); }
  const double limIn = mLimIn.exchange(0.0), limOut = mLimOut.exchange(0.0), limGain = mLimGain.exchange(1.0);
  double comp[3];   // per band: the reduction as a positive number, or the lift of Up as a negative one
  for (int b = 0; b < 3; b++)
  {
    const double down = mCompDb[b].exchange(0.0), up = mCompUp[b].exchange(0.0);
    comp[b] = down > 0.05 ? down : -up;
  }
  if (limIn > 1e-5 || !mLimMeterQuiet)
  {
    mLimMeterQuiet = limIn <= 1e-5;
    SendBridgeMessage("limMeter", { {"in", limIn}, {"out", limOut}, {"gain", limGain}, {"comp", { comp[0], comp[1], comp[2] }} });
  }

  if (mPreviewStoppedByHost.exchange(false, std::memory_order_acquire))
    SendBridgeMessage("previewStopped", nlohmann::json::object());

  // Playhead -> JS, throttled to ~10 Hz while playback is active. On stop, exactly one
  // "clear" (beat < 0) goes out immediately so the cursor line disappears without a timeout.
  const double beat = mPlayPosBeat.load(std::memory_order_relaxed);
  const bool active = beat >= 0.0;

  if (active != mLastPlayheadActive)
  {
    mLastPlayheadActive = active;
    mPlayheadDirty = true;   // transition: send immediately on this pass, then clear the flag
  }

  const auto now = std::chrono::steady_clock::now();
  const bool periodicDue = (now - mLastPlayheadSent) >= std::chrono::milliseconds(100);
  if ((active && periodicDue) || mPlayheadDirty)
  {
    mPlayheadDirty = false;
    mLastPlayheadSent = now;
    SendBridgeMessage("playPos",
                      { {"beat", beat}, {"totalBeats", mPlayPosTotal.load(std::memory_order_relaxed)} });
  }
#endif
}

void BSSGroover::SendBridgeMessage(const char* type, const nlohmann::json& payload)
{
  nlohmann::json msg;
  msg["type"] = type;
  msg["payload"] = payload;

  const size_t rawLen = msg.dump().size();
  const size_t base64Len = ((rawLen + 2) / 3) * 4;
  const size_t needed = base64Len + 64;

  if (needed > mMaxJSBufferSize)
  {
    constexpr size_t kMB = 1024 * 1024;
    size_t newLimit = ((needed / kMB) + 1) * kMB;
    constexpr size_t kAbsoluteCeiling = 256 * kMB;
    if (newLimit < kAbsoluteCeiling)
    {
      SetMaxJSStringLength(static_cast<int>(newLimit));
      mMaxJSBufferSize = newLimit;
    }
  }

  SendJSONFromDelegate(msg);
}

bssgroover::Sequence BSSGroover::SequenceFromPayload(const nlohmann::json& payload)
{
  bssgroover::Sequence seq;
  mSeqGate.store(payload.value("gate", mGate.load()), std::memory_order_relaxed);

  if (payload.contains("events") && payload["events"].is_array())
  {
    for (const auto& e : payload["events"])
    {
      if (!e.is_object()) continue;
      bssgroover::Event ev;
      ev.midi = std::clamp(e.value("midi", 0), 0, 127);
      ev.vel = std::clamp(e.value("vel", 100), 1, 127);
      ev.slide = e.value("slide", false);
      ev.beatStart = e.value("start", 0.0);
      ev.beatLen = std::max(0.02, e.value("len", 0.25));
      seq.events.push_back(ev);
    }
    std::sort(seq.events.begin(), seq.events.end(),
              [](const bssgroover::Event& a, const bssgroover::Event& b) { return a.beatStart < b.beatStart; });
  }

  seq.totalBeats = payload.value("totalBeats", 0.0);
  if (seq.totalBeats <= 0.0 && !seq.events.empty())
    seq.totalBeats = seq.events.back().beatStart + seq.events.back().beatLen;

  return seq;
}

void BSSGroover::HandlePreviewPlay(const nlohmann::json& payload)
{
#if IPLUG_DSP
  mMasterVol.store(payload.value("masterVol", mMasterVol.load()), std::memory_order_relaxed);
  bssgroover::Sequence seq = SequenceFromPayload(payload);
  mFreeScheduler.SetSequence(std::move(seq));
  mFreeBpm.store(payload.value("bpm", 120.0), std::memory_order_relaxed);
  mFreeScheduler.Start(payload.value("bpm", 120.0));
#endif
}

void BSSGroover::HandleFxParams(const nlohmann::json& payload)
{
#if IPLUG_DSP
  bssgroover::FxParams p = bssgroover::DefaultFxParams();
  if (!bssgroover::FxParamsFromJson(payload, p)) return;
  {
    std::lock_guard<std::mutex> lock(mFxMutex);
    mFxParams = p;
  }
  mFxDirty.store(true, std::memory_order_release);   // applied by the audio thread at its next block
#endif
}

void BSSGroover::HandleMixParams(const nlohmann::json& payload)
{
#if IPLUG_DSP
  const bool mute = payload.is_object() && payload.contains("mute") && payload["mute"].is_boolean()
                      ? payload["mute"].get<bool>() : mVoiceMute.load(std::memory_order_relaxed);
  mVoiceMute.store(mute, std::memory_order_relaxed);
  // The volume knob sends its value here too, so it acts at once (playing, stopped or MIDI keyboard).
  if (payload.is_object() && payload.contains("masterVol") && payload["masterVol"].is_number())
    mMasterVol.store(payload["masterVol"].get<double>(), std::memory_order_relaxed);
#endif
}

void BSSGroover::HandlePreviewSwap(const nlohmann::json& payload)
{
#if IPLUG_DSP
  // Swaps sequence and tempo of the running playback; its position keeps running.
  mMasterVol.store(payload.value("masterVol", mMasterVol.load()), std::memory_order_relaxed);
  if (payload.contains("bpm"))
  {
    mFreeBpm.store(payload.value("bpm", 120.0), std::memory_order_relaxed);
    mFreeScheduler.SetBpm(payload.value("bpm", 120.0));
  }
  bssgroover::Sequence seq = SequenceFromPayload(payload);
  mFreeScheduler.SetSequence(std::move(seq));
#endif
}

void BSSGroover::HandlePreviewStop()
{
#if IPLUG_DSP
  mFreeScheduler.Stop();
#endif
}

void BSSGroover::HandleNotePreview(const nlohmann::json& payload)
{
#if IPLUG_DSP
  const int midi = payload.value("midi", -1);
  if (midi < 0 || midi > 131) return;   // 128..131: top of the Engine keyboard
  double vel01 = payload.value("vel", 100.0) / 127.0;
  if (vel01 < 0.0) vel01 = 0.0;
  if (vel01 > 1.0) vel01 = 1.0;
  double durSec = payload.value("durSec", 0.15);
  if (durSec < 0.03) durSec = 0.03;

  // Only queue the note: voice state belongs to the audio thread.
  {
    std::lock_guard<std::mutex> lock(mPreviewMutex);
    mPendingPreviews.push_back(PreviewNote{ midi, vel01, durSec });
    while (mPendingPreviews.size() > 32) mPendingPreviews.erase(mPendingPreviews.begin());   // limit for rapid pointer input
  }
#endif
}

void BSSGroover::HandleNoteHold(const nlohmann::json& payload)
{
#if IPLUG_DSP
  const int midi = payload.value("midi", -1);
  if (midi < 0 || midi >= bssgroover::Keyboard::kKeys) return;
  double vel01 = payload.value("vel", 100.0) / 127.0;
  if (vel01 < 0.0) vel01 = 0.0;
  if (vel01 > 1.0) vel01 = 1.0;
  const int hold = payload.value("on", false) ? 1 : -1;

  {
    std::lock_guard<std::mutex> lock(mPreviewMutex);
    mPendingPreviews.push_back(PreviewNote{ midi, vel01, 0.0, hold });
  }
#endif
}

void BSSGroover::HandleSyncArm(const nlohmann::json& payload)
{
#if IPLUG_DSP
  const bool armed = payload.value("armed", false);
  if (armed)
  {
    mMasterVol.store(payload.value("masterVol", mMasterVol.load()), std::memory_order_relaxed);
    mHostScheduler.SetSequence(SequenceFromPayload(payload));
  }
  mHostArmed.store(armed, std::memory_order_relaxed);
#endif
}

void BSSGroover::HandleCacheState(const nlohmann::json& payload)
{
  const std::string text = payload.value("text", "");
  if (text.empty()) return;
  std::lock_guard<std::mutex> lock(mStateMutex);
  mCachedProjectJson = text;
}

void BSSGroover::ApplyEngineState(const std::string& stateJson)
{
  const auto state = nlohmann::json::parse(stateJson, nullptr, false);
  if (!state.is_object() || !state.contains("engine") || !state["engine"].is_object()) return;   // state without sound settings
  const auto& engine = state["engine"];
  try
  {
    if (engine.contains("synth")) HandleSynthParams(engine["synth"]);
    if (engine.contains("fx")) HandleFxParams(engine["fx"]);
    if (engine.contains("mix")) HandleMixParams(engine["mix"]);
    if (engine.contains("sync")) HandleSyncArm(engine["sync"]);
  }
  catch (const std::exception& ex)
  {
    DBGMSG("BSSGroover: engine state not applied: %s\n", ex.what());
  }
}

void BSSGroover::HandleSoundChange(const nlohmann::json& payload)
{
#if IPLUG_DSP
  bssgroover::SynthParams synth = bssgroover::DefaultSynthParams();
  bssgroover::FxParams fx = bssgroover::DefaultFxParams();
  if (!payload.contains("synth") || !payload.contains("fx")) return;
  if (!bssgroover::SynthParamsFromJson(payload["synth"], synth) || !bssgroover::FxParamsFromJson(payload["fx"], fx)) return;

  PrepareWavetables(synth);
  std::lock_guard<std::mutex> lock(mSynthMutex);
  std::lock_guard<std::mutex> fxLock(mFxMutex);
  mSynthParams = synth;
  mFxParams = fx;
  mCtlDirty.store(true, std::memory_order_release);
  mCutPending.store(true, std::memory_order_release);
#endif // IPLUG_DSP
}

void BSSGroover::HandleSynthParams(const nlohmann::json& payload)
{
#if IPLUG_DSP
  bssgroover::SynthParams p = bssgroover::DefaultSynthParams();
  if (!bssgroover::SynthParamsFromJson(payload, p)) return;

  PrepareWavetables(p);
  std::lock_guard<std::mutex> lock(mSynthMutex);
  mSynthParams = p;
  SetVoiceParams();
  mCtlDirty.store(true, std::memory_order_release);
  mFxDirty.store(true, std::memory_order_release);   // the assignments also reach into the effects
#endif // IPLUG_DSP
}

#if IPLUG_DSP
// Hands the controller values to the voices and recomputes what the parameter assignments move.
void BSSGroover::ApplyControllers()
{
  if (!mCtlDirty.load(std::memory_order_acquire) || !mSynthMutex.try_lock()) return;   // never wait for the UI thread
  mCtlDirty.store(false, std::memory_order_relaxed);
  const int src[2] = { mSynthParams.ctl1Src, mSynthParams.ctl2Src }, cc[2] = { mSynthParams.ctl1Cc, mSynthParams.ctl2Cc };
  const int dest[2] = { mSynthParams.ctl1Dest, mSynthParams.ctl2Dest };
  bool param = false;
  for (int c = 0; c < 2; ++c)
  {
    for (auto& v : mVoices) v.SetCtl(c, bssgroover::CtlSourceValue(src[c], cc[c], mCtlIn));
    param = param || (src[c] > 0 && dest[c] == bssgroover::kCtlParameter);
  }
  if (param)
  {
    SetVoiceParams();
    mFxDirty.store(true, std::memory_order_release);
  }
  mSynthMutex.unlock();
}

void BSSGroover::SetVoiceParams()
{
  if (mCutPending.load(std::memory_order_acquire)) return;   // CutSound() applies them
  mCtlSynth = mSynthParams;
  bssgroover::FxParams unused;
  bssgroover::CtlApply(mSynthParams, mCtlIn, mCtlSynth, unused);
  HoldUnbuiltWavetables();
  for (auto& v : mVoices) v.SetParams(mCtlSynth);
  mFx.SetOriginal(mCtlSynth.filterMode >= 9);
  mMono.store(mCtlSynth.mono, std::memory_order_relaxed);
  mLegato.store(mCtlSynth.legato, std::memory_order_relaxed);
  mArpOn.store(mCtlSynth.arpOn, std::memory_order_relaxed);
  mArpMode.store(mCtlSynth.arpMode, std::memory_order_relaxed);
  mArpOct.store(mCtlSynth.arpOct, std::memory_order_relaxed);
  mArpBeat.store(mCtlSynth.arpBeat, std::memory_order_relaxed);
  mArpGate.store(mCtlSynth.arpGate, std::memory_order_relaxed);
  mArpHold.store(mCtlSynth.arpHold, std::memory_order_relaxed);
  mGlideAuto.store(mCtlSynth.glideAuto, std::memory_order_relaxed);
  mPoly.store(std::max(1, std::min(kNumVoices, mCtlSynth.polyphony)), std::memory_order_relaxed);
  mReleaseMs.store(mCtlSynth.aReleaseMs, std::memory_order_relaxed);
  // Moog mode: the DC blocker may bleed its stored charge during exact silence; classic sounds keep ringing.
  mDcSilenceBleed.store(mCtlSynth.envCurve > 0.0 || mCtlSynth.filterMode == 5 || mCtlSynth.filterMode == 6, std::memory_order_relaxed);
}

void BSSGroover::PrepareWavetables(const bssgroover::SynthParams& p)
{
  const bssgroover::WtBank& bank = bssgroover::WtBank::Get();
  if (p.osc1Wave == bssgroover::kWavetable) bank.Prepare(p.osc1WtSet);
  if (p.osc2Wave == bssgroover::kWavetable) bank.Prepare(p.osc2WtSet);
  if (p.osc3Wave == bssgroover::kWavetable) bank.Prepare(p.osc3WtSet);
}

void BSSGroover::HoldUnbuiltWavetables()
{
  const bssgroover::WtBank& bank = bssgroover::WtBank::Get();
  const bool wavetable[3] = { mCtlSynth.osc1Wave == bssgroover::kWavetable, mCtlSynth.osc2Wave == bssgroover::kWavetable, mCtlSynth.osc3Wave == bssgroover::kWavetable };
  int* set[3] = { &mCtlSynth.osc1WtSet, &mCtlSynth.osc2WtSet, &mCtlSynth.osc3WtSet };
  for (int i = 0; i < 3; ++i)
  {
    if (!wavetable[i]) continue;   // not read, nothing to build
    const int want = std::max(0, std::min(bssgroover::kWtSets - 1, *set[i]));
    if (!bank.Ready(want) && GetRenderingOffline()) bank.Prepare(want);   // a render may wait, and must be exact
    if (bank.Ready(want)) mWtInUse[i] = want;
    else
    {
      mWtWanted[i].store(want, std::memory_order_release);
      *set[i] = mWtInUse[i];
    }
  }
}

void BSSGroover::InitHostParams()
{
  for (int i = 0; i < bssgroover::kNumHostParams; ++i)
  {
    const bssgroover::HostParam& h = bssgroover::kHostParams[i];
    switch (h.kind)
    {
      case bssgroover::HostKind::Switch:
        GetParam(i)->InitBool(h.name, h.def > 0.5);
        break;
      case bssgroover::HostKind::Choice:
        GetParam(i)->InitInt(h.name, static_cast<int>(h.def), static_cast<int>(h.min), static_cast<int>(h.max));
        for (const bssgroover::HostChoice& c : bssgroover::kHostChoices)
          if (c.param == i) GetParam(i)->SetDisplayText(c.value, c.text);
        break;
      default:
        if (h.wide)
          GetParam(i)->InitDouble(h.name, h.def, h.min, h.max, h.step, "", 0, "", IParam::ShapePowCurve(3.0));
        else
          GetParam(i)->InitDouble(h.name, h.def, h.min, h.max, h.step);
        break;
    }
  }
}

void BSSGroover::ParamsFromSound()
{
  std::lock_guard<std::mutex> synthLock(mSynthMutex);
  std::lock_guard<std::mutex> fxLock(mFxMutex);
  for (int i = 0; i < bssgroover::kNumHostParams; ++i)
    GetParam(i)->Set(i == bssgroover::kHostGate ? mSeqGate.load() : bssgroover::HostParamFrom(i, mSynthParams, mFxParams));
  mGate.store(GetParam(bssgroover::kHostGate)->Value());
}

// Returns true for an effect parameter.
bool BSSGroover::ApplyOneHostParam(int idx)
{
  const double v = GetParam(idx)->Value();
  if (idx == bssgroover::kHostGate) mGate.store(v, std::memory_order_relaxed);
  else bssgroover::ApplyHostParam(idx, v, mSynthParams, mFxParams);
  return bssgroover::IsFxHostParam(idx);
}

void BSSGroover::ApplyAllHostParams()
{
  std::lock_guard<std::mutex> synthLock(mSynthMutex);
  {
    std::lock_guard<std::mutex> fxLock(mFxMutex);
    for (int i = 0; i < bssgroover::kNumHostParams; ++i) ApplyOneHostParam(i);
  }
  PrepareWavetables(mSynthParams);
  SetVoiceParams();
  mFxDirty.store(true, std::memory_order_release);
}

// Called by the host, usually on the audio thread: only note what changed.
void BSSGroover::OnParamChange(int paramIdx, EParamSource source, int sampleOffset)
{
  (void)sampleOffset;
  if (source != kHost || paramIdx < 0 || paramIdx >= bssgroover::kNumHostParams) return;
  mHostDirty[paramIdx].store(true, std::memory_order_relaxed);
  mUiDirty[paramIdx].store(true, std::memory_order_relaxed);
  mAnyHostDirty.store(true, std::memory_order_release);
  mAnyUiDirty.store(true, std::memory_order_release);
  mHostValuesOwned.store(true, std::memory_order_relaxed);
}

void BSSGroover::ApplyHostChanges()
{
  if (mWtBuilt.load(std::memory_order_acquire) && mSynthMutex.try_lock())
  {
    mWtBuilt.store(false, std::memory_order_relaxed);
    SetVoiceParams();
    mSynthMutex.unlock();
  }
  if (!mAnyHostDirty.exchange(false, std::memory_order_acquire)) return;
  // Never wait for the UI thread: what cannot be applied now follows with the next block.
  if (!mSynthMutex.try_lock()) { mAnyHostDirty.store(true, std::memory_order_release); return; }
  if (!mFxMutex.try_lock()) { mSynthMutex.unlock(); mAnyHostDirty.store(true, std::memory_order_release); return; }
  bool synth = false, fx = false;
  for (int i = 0; i < bssgroover::kNumHostParams; ++i)
    if (mHostDirty[i].exchange(false, std::memory_order_relaxed))
    {
      if (ApplyOneHostParam(i)) fx = true;
      else if (i != bssgroover::kHostGate) synth = true;
    }
  if (fx) mFxDirty.store(true, std::memory_order_release);
  mFxMutex.unlock();
  if (synth) SetVoiceParams();
  mSynthMutex.unlock();
}
#endif // IPLUG_DSP

nlohmann::json BSSGroover::HostValues() const
{
  nlohmann::json values = nlohmann::json::object();
  for (int i = 0; i < bssgroover::kNumHostParams; ++i) values[bssgroover::kHostParams[i].id] = GetParam(i)->Value();
  return values;
}

// The page keeps its controls as texts, switches as booleans.
std::string BSSGroover::PatchStateText(const std::string& text) const
{
  if (!mHostValuesOwned.load(std::memory_order_relaxed)) return text;
  auto state = nlohmann::json::parse(text, nullptr, false);
  if (!state.is_object()) return text;
  for (int i = 0; i < bssgroover::kNumHostParams; ++i)
  {
    const bssgroover::HostParam& h = bssgroover::kHostParams[i];
    if (!state.contains(h.id)) continue;
    const double v = GetParam(i)->Value();
    if (h.kind == bssgroover::HostKind::Switch) state[h.id] = v > 0.5;
    else state[h.id] = std::to_string(static_cast<long long>(std::llround(v)));
  }
  return state.dump();
}

// A control was set in the page (knob, preset, project file): tell the host, so it can record and automate it.
void BSSGroover::HandleParamEdit(const nlohmann::json& payload)
{
  if (!payload.is_object() || !payload.contains("values") || !payload["values"].is_object()) return;
  const bool notify = payload.value("notify", false);
  // The first values of a fresh page count only while nothing else has set the parameters.
  if (!notify && mHostValuesOwned.load(std::memory_order_relaxed)) return;
  const auto& values = payload["values"];
  for (int i = 0; i < bssgroover::kNumHostParams; ++i)
  {
    const auto it = values.find(bssgroover::kHostParams[i].id);
    if (it == values.end() || !it->is_number()) continue;
    const double v = it->get<double>();
    if (std::fabs(GetParam(i)->Value() - v) < 1e-9) continue;
    if (notify)
    {
      BeginInformHostOfParamChangeFromUI(i);
      SendParameterValueFromUI(i, GetParam(i)->ToNormalized(v));
      EndInformHostOfParamChangeFromUI(i);
    }
    else
      GetParam(i)->Set(v);
    if (i == bssgroover::kHostGate) mGate.store(v, std::memory_order_relaxed);
  }
  if (notify) mHostValuesOwned.store(true, std::memory_order_relaxed);
}

void BSSGroover::SendHostParams(bool onlyChanged)
{
  nlohmann::json values = nlohmann::json::object();
  for (int i = 0; i < bssgroover::kNumHostParams; ++i)
  {
    const bool changed = mUiDirty[i].exchange(false, std::memory_order_relaxed);
    if (!onlyChanged || changed) values[bssgroover::kHostParams[i].id] = GetParam(i)->Value();
  }
  if (!values.empty()) SendBridgeMessage("hostParams", { {"values", values} });
}

void BSSGroover::HandleExportMidi(const nlohmann::json& payload)
{
  std::string smf;
  if (!DecodeMidi(payload, smf))
  {
    SendBridgeMessage("exportResult", { {"ok", false}, {"error", "invalid MIDI data"} });
    return;
  }

  const std::string path = AskMidiSavePath(WebViewEditorDelegate::mView, payload.value("suggestedFilename", "berliner-schule.mid"));
  if (path.empty())
  {
    SendBridgeMessage("exportResult", { {"ok", false}, {"cancelled", true} });
    return;
  }

  const EFileWrite written = WriteFileBytes(std::filesystem::u8path(path), smf);
  if (written != EFileWrite::Ok)
  {
    const char* error = written == EFileWrite::CannotOpen ? "could not open file for writing" : "write failed";
    SendBridgeMessage("exportResult", { {"ok", false}, {"error", error} });
    return;
  }

  DBGMSG("BSSGroover: exported MIDI to %s (%zu bytes)\n", path.c_str(), smf.size());
  SendBridgeMessage("exportResult", { {"ok", true}, {"path", path} });
}

// Writes the project file chosen in a save dialog; the page has already serialized it.
void BSSGroover::HandleSaveProject(const nlohmann::json& payload)
{
  const std::string json = payload.value("json", "");
  if (json.empty())
  {
    SendBridgeMessage("projectIoDone", {});
    return;
  }

  const std::string path = AskProjectSavePath(WebViewEditorDelegate::mView, payload.value("suggestedFilename", "bssgroover-project.json"));

  // cancelled or not written: the page's state stays as it is
  if (path.empty() || WriteFileBytes(std::filesystem::u8path(path), json) != EFileWrite::Ok)
  {
    SendBridgeMessage("projectIoDone", {});
    return;
  }

  DBGMSG("BSSGroover: saved project to %s (%zu bytes)\n", path.c_str(), json.size());
  SendBridgeMessage("projectSaved", {});
}

// User sounds: one JSON file per sound in the application data folder. The own effect presets lie beside them.
static std::filesystem::path UserDataDir()
{
  std::filesystem::path base;
#ifdef OS_WIN
  PWSTR appData = nullptr;
  if (SUCCEEDED(SHGetKnownFolderPath(FOLDERID_RoamingAppData, 0, nullptr, &appData))) base = appData;
  CoTaskMemFree(appData);
#else
  if (const char* home = std::getenv("HOME")) base = std::filesystem::path(home) / "Library" / "Application Support";
#endif
  return base.empty() ? base : base / "BSSGroover";
}

static std::filesystem::path UserPresetDir()
{
  const std::filesystem::path base = UserDataDir();
  return base.empty() ? base : base / "Presets";
}

// The name becomes the file name: no path characters, nothing Windows rejects.
static std::filesystem::path PresetFileIn(const std::filesystem::path& dir, const std::string& name)
{
  if (dir.empty() || name.empty() || name.size() > 200 || name.front() == '.' || name.back() == '.' || name.back() == ' ') return {};
  for (unsigned char c : name)
    if (c < 32 || std::strchr("\\/:*?\"<>|", c)) return {};
  return dir / std::filesystem::u8path(name + ".json");
}

static std::filesystem::path UserPresetFile(const std::string& name) { return PresetFileIn(UserPresetDir(), name); }

// The Preset boxes with own presets (effects, VCF, envelopes, LFO curve); the group is a folder name, so nothing else is
// accepted. The folder is still called FxPresets: presets saved there stay.
static constexpr const char* kFxPresetGroups[] = { "dist", "comp", "chorus", "phaser", "flanger", "echo", "reverb",
                                                   "vcf", "envAmp", "envMod", "lfoCurve" };

static std::filesystem::path FxPresetDir(const std::string& group)
{
  const std::filesystem::path base = UserDataDir();
  for (const char* g : kFxPresetGroups)
    if (!base.empty() && group == g) return base / "FxPresets" / g;
  return {};
}

void BSSGroover::SendFxPresets(const std::string& error)
{
  nlohmann::json list = nlohmann::json::array();
  for (const char* group : kFxPresetGroups)
  {
    std::error_code ec;
    const std::filesystem::path dir = FxPresetDir(group);
    if (dir.empty()) continue;
    for (std::filesystem::directory_iterator it(dir, ec), end; !ec && it != end; it.increment(ec))
    {
      if (it->path().extension() != ".json") continue;
      std::ifstream in(it->path(), std::ios::binary);
      auto p = nlohmann::json::parse(in, nullptr, false);
      if (p.is_discarded() || !p.is_object() || !p.contains("values") || !p["values"].is_object()) continue;
      p["group"] = group;                          // folder and file name count, like for the sounds
      p["name"] = it->path().stem().u8string();
      list.push_back(p);
    }
  }
  nlohmann::json payload = { {"presets", list} };
  if (!error.empty()) payload["error"] = error;
  SendBridgeMessage("fxPresets", payload);
}

void BSSGroover::HandleFxPresetSave(const nlohmann::json& payload)
{
  const std::filesystem::path file = PresetFileIn(FxPresetDir(payload.value("group", "")), payload.value("name", ""));
  if (file.empty() || !payload.contains("values")) { SendFxPresets("Invalid preset name."); return; }
  std::error_code ec;
  std::filesystem::create_directories(file.parent_path(), ec);
  const bool written = WriteFileBytes(file, payload.dump(2)) == EFileWrite::Ok;
  SendFxPresets(written ? "" : "The preset file could not be written.");
}

void BSSGroover::HandleFxPresetDelete(const nlohmann::json& payload)
{
  const std::filesystem::path file = PresetFileIn(FxPresetDir(payload.value("group", "")), payload.value("name", ""));
  std::error_code ec;
  const bool removed = !file.empty() && std::filesystem::remove(file, ec);
  SendFxPresets(removed ? "" : "The preset file could not be deleted.");
}

void BSSGroover::SendUserPresets(const std::string& error)
{
  nlohmann::json list = nlohmann::json::array();
  std::error_code ec;
  const std::filesystem::path dir = UserPresetDir();
  if (!dir.empty())
    for (std::filesystem::directory_iterator it(dir, ec), end; !ec && it != end; it.increment(ec))
    {
      if (it->path().extension() != ".json") continue;
      std::ifstream in(it->path(), std::ios::binary);
      auto p = nlohmann::json::parse(in, nullptr, false);
      if (p.is_discarded() || !p.is_object() || !p.contains("values") || !p["values"].is_object()) continue;
      p["name"] = it->path().stem().u8string();   // the file name counts, so renamed or copied files work
      list.push_back(p);
    }
  nlohmann::json payload = { {"presets", list} };
  if (!error.empty()) payload["error"] = error;
  SendBridgeMessage("userPresets", payload);
}

void BSSGroover::HandleUserPresetSave(const nlohmann::json& payload)
{
  const std::filesystem::path file = UserPresetFile(payload.value("name", ""));
  if (file.empty() || !payload.contains("values")) { SendUserPresets("Invalid sound name."); return; }
  std::error_code ec;
  std::filesystem::create_directories(file.parent_path(), ec);
  const bool written = WriteFileBytes(file, payload.dump(2)) == EFileWrite::Ok;
  SendUserPresets(written ? "" : "The sound file could not be written.");
}

void BSSGroover::HandleUserPresetDelete(const nlohmann::json& payload)
{
  const std::filesystem::path file = UserPresetFile(payload.value("name", ""));
  std::error_code ec;
  const bool removed = !file.empty() && std::filesystem::remove(file, ec);
  SendUserPresets(removed ? "" : "The sound file could not be deleted.");
}

// Imported sound banks: one file per bank, {"patches":[text, ...]}; the page reads the patch texts.
static std::filesystem::path SoundBankDir()
{
  const std::filesystem::path base = UserDataDir();
  return base.empty() ? base : base / "Banks";
}

void BSSGroover::SendSoundBanks(const std::string& error)
{
  nlohmann::json list = nlohmann::json::array();
  std::error_code ec;
  const std::filesystem::path dir = SoundBankDir();
  if (!dir.empty())
    for (std::filesystem::directory_iterator it(dir, ec), end; !ec && it != end; it.increment(ec))
    {
      if (it->path().extension() != ".json") continue;
      std::ifstream in(it->path(), std::ios::binary);
      auto b = nlohmann::json::parse(in, nullptr, false);
      if (b.is_discarded() || !b.is_object() || !b.contains("patches") || !b["patches"].is_array()) continue;
      b["name"] = it->path().stem().u8string();   // the file name counts, like for the sounds
      list.push_back(b);
    }
  nlohmann::json payload = { {"banks", list} };
  if (!error.empty()) payload["error"] = error;
  SendBridgeMessage("soundBanks", payload);
}

void BSSGroover::HandleSoundBankSave(const nlohmann::json& payload)
{
  const std::filesystem::path file = PresetFileIn(SoundBankDir(), payload.value("name", ""));
  if (file.empty() || !payload.contains("patches")) { SendSoundBanks("Invalid bank name."); return; }
  std::error_code ec;
  std::filesystem::create_directories(file.parent_path(), ec);
  // patch texts can carry any byte: replace what is not UTF-8 instead of throwing
  const bool written = WriteFileBytes(file, payload.dump(1, ' ', false, nlohmann::json::error_handler_t::replace)) == EFileWrite::Ok;
  SendSoundBanks(written ? "" : "The bank file could not be written.");
}

void BSSGroover::HandleSoundBankDelete(const nlohmann::json& payload)
{
  const std::filesystem::path file = PresetFileIn(SoundBankDir(), payload.value("name", ""));
  std::error_code ec;
  const bool removed = !file.empty() && std::filesystem::remove(file, ec);
  SendSoundBanks(removed ? "" : "The bank file could not be deleted.");
}

// Reads the chosen project file and hands its text to the page, which checks and applies it.
void BSSGroover::HandleRequestLoadProject()
{
#ifdef OS_WIN
  const std::string path = Win32OpenFileDialog(L"BSSGroover Project (*.json)\0*.json\0All files (*.*)\0*.*\0", L"json");
#else
  const std::string path = MacOpenFileDialog(WebViewEditorDelegate::mView, "json", "BSSGroover Project");
#endif

  if (path.empty())
  {
    SendBridgeMessage("projectIoDone", {});   // dialog cancelled — JS state unchanged
    return;
  }

  std::ifstream in(std::filesystem::u8path(path), std::ios::binary);
  if (!in)
  {
    DBGMSG("BSSGroover: could not open project file: %s\n", path.c_str());
    SendBridgeMessage("projectIoDone", {});
    return;
  }

  std::string text((std::istreambuf_iterator<char>(in)), std::istreambuf_iterator<char>());
  DBGMSG("BSSGroover: read project from %s (%zu bytes)\n", path.c_str(), text.size());
  SendBridgeMessage("projectLoaded", { {"text", text} });
}

// One save dialog for the whole batch; each block becomes <name>-<block>.mid, with -2, -3, ... for equal block names.
void BSSGroover::HandleExportBlocks(const nlohmann::json& payload)
{
  const nlohmann::json files = payload.value("files", nlohmann::json::array());
  if (!files.is_array() || files.empty())
  {
    SendBridgeMessage("exportResult", { {"ok", false}, {"error", "no block files"} });
    return;
  }

  const std::string chosen = AskMidiSavePath(WebViewEditorDelegate::mView, payload.value("suggestedFilename", "bssgroover-blocks.mid"));
  if (chosen.empty())
  {
    SendBridgeMessage("exportResult", { {"ok", false}, {"cancelled", true} });
    return;
  }

  // Split the UTF-8 path as text (dir incl. trailing separator, name stem without ".mid").
  const size_t sep = chosen.find_last_of("\\/");
  const std::string dir  = (sep == std::string::npos) ? std::string() : chosen.substr(0, sep + 1);
  std::string  stem      = (sep == std::string::npos) ? chosen : chosen.substr(sep + 1);
  if (stem.size() > 4)
  {
    std::string ext = stem.substr(stem.size() - 4);
    for (char& c : ext) c = (char)std::tolower((unsigned char)c);
    if (ext == ".mid") stem.resize(stem.size() - 4);
  }

  // file-system safe name: letters, digits and '-'
  auto sanitize = [](const std::string& s) {
    std::string out;
    for (char c : s) out += (std::isalnum((unsigned char)c) ? c : '-');
    while (!out.empty() && out.front() == '-') out.erase(out.begin());
    while (!out.empty() && out.back()  == '-') out.pop_back();
    return out.empty() ? std::string("block") : out;
  };

  std::set<std::string> used;
  int written = 0, failed = 0;
  for (const auto& fj : files)
  {
    std::string smf;
    if (!DecodeMidi(fj, smf)) { ++failed; continue; }

    std::string name   = sanitize(fj.value("name", "block"));
    std::string unique = name;
    for (int n = 2; !used.insert(unique).second; ++n) unique = name + "-" + std::to_string(n);
    const std::string path = dir + stem + "-" + unique + ".mid";

    if (WriteFileBytes(std::filesystem::u8path(path), smf) == EFileWrite::Ok) ++written;
    else ++failed;
  }

  DBGMSG("BSSGroover: exported %d block file(s) to %s (%d failed)\n", written, dir.c_str(), failed);
  if (failed == 0) SendBridgeMessage("exportResult", { {"ok", true}, {"path", dir}, {"count", written} });
  else             SendBridgeMessage("exportResult", { {"ok", false}, {"error", "MIDI export failed for " + std::to_string(failed) + " block(s)"}, {"count", written} });
}

#ifdef OS_WIN
// Runs the blocking system drag of a finished file on the UI thread and reports whether it was dropped. The final
// ReleaseCapture lets the DAW window take over.
bool BSSGroover::RunNativeFileExportDrag(const std::string& path)
{
  using namespace igraphics::DragAndDropHelpers;

  OleInitialize(nullptr);

  FORMATETC format = { CF_HDROP, nullptr, DVASPECT_CONTENT, -1, TYMED_HGLOBAL };
  DataObject* dataObj = new DataObject(&format, path.c_str());
  DropSource* dropSource = new DropSource();

  DBGMSG("BSSGroover: drag export: calling DoDragDrop for %s\n", path.c_str());
  DWORD dropEffect = 0;
  HRESULT hr = DoDragDrop(dataObj, dropSource, DROPEFFECT_COPY, &dropEffect);
  char hrText[16] = {};
  sprintf_s(hrText, sizeof(hrText), "%08lX", static_cast<unsigned long>(hr));
  DBGMSG("BSSGroover: drag export: DoDragDrop returned hr=0x%s (%s) dropEffect=%lu\n",
         hrText, (hr == DRAGDROP_S_DROP ? "DRAGDROP_S_DROP" : hr == DRAGDROP_S_CANCEL ? "DRAGDROP_S_CANCEL" : "other"),
         static_cast<unsigned long>(dropEffect));

  dataObj->Release();
  dropSource->Release();
  OleUninitialize();
  ReleaseCapture();

  return hr == DRAGDROP_S_DROP;
}
#endif

// The page supplies the MIDI data. It is written to a temporary folder and dragged from there; the file stays only if
// the drop is accepted.
void BSSGroover::HandleStartNativeDragExport(const nlohmann::json& payload)
{
  std::string smf;
  if (!DecodeMidi(payload, smf))
  {
    SendBridgeMessage("dragExportFailed", { {"error", "invalid MIDI data"} });
    return;
  }

#ifdef OS_WIN
  // Safe file name: path parts removed, unsupported characters become '-'; an empty result gets a default name.
  auto sanitize = [](const std::string& s) {
    std::string out;
    for (char c : s)
    {
      if (c == '/' || c == '\\') continue;
      if (std::isalnum((unsigned char)c) || c == '.' || c == '-' || c == '_') out += c;
      else if (!std::isspace((unsigned char)c)) out += '-';
    }
    while (!out.empty() && (out.front() == '-' || out.front() == '.')) out.erase(out.begin());
    while (!out.empty() && (out.back()  == '-' || out.back()  == '.')) out.pop_back();
    return out;
  };

  std::string name = sanitize(payload.value("name", ""));
  if (name.empty()) name = "bssgroover-drag.mid";

  std::error_code ec;
  const std::filesystem::path exportsDir = std::filesystem::temp_directory_path(ec) / "BSSGrooverExports";
  if (!ec) std::filesystem::create_directories(exportsDir, ec);
  const std::string path = (exportsDir / name).string();

  const EFileWrite written = WriteFileBytes(path, smf);
  if (written != EFileWrite::Ok)
  {
    if (written == EFileWrite::Failed) std::filesystem::remove(path, ec);
    const char* error = written == EFileWrite::CannotOpen ? "could not open file for writing" : "write failed";
    SendBridgeMessage("dragExportFailed", { {"error", error} });
    return;
  }

  DBGMSG("BSSGroover: drag export: wrote %s (%zu bytes)\n", path.c_str(), smf.size());

  if (RunNativeFileExportDrag(path))
  {
    SendBridgeMessage("dragExportReady", { {"filename", name} });
  }
  else
  {
    std::error_code ec2;
    std::filesystem::remove(path, ec2);
    DBGMSG("BSSGroover: drag export: drop not accepted, removed %s\n", path.c_str());
    SendBridgeMessage("dragExportFailed", { {"error", "drag cancelled or rejected"} });
  }
#else
  DBGMSG("BSSGroover: startNativeDragExport: unsupported on this platform\n");
  SendBridgeMessage("dragExportFailed", { {"error", "unsupported"} });
#endif
}

bool BSSGroover::OnKeyDown(const IKeyPress& key)
{
#ifdef OS_WIN
  if (key.VK == kVK_SPACE)
  {
    if (!mInWebViewMessage)
      EvaluateJavaScript("(function(){var t=document.activeElement||document;t.dispatchEvent(new KeyboardEvent('keydown',{code:'Space',key:' ',keyCode:32,bubbles:true,cancelable:true}));})();");
    return true;
  }
#endif
  return WebViewEditorDelegate::OnKeyDown(key);
}

void BSSGroover::OnMessageFromWebView(const char* jsonStr)
{
  mInWebViewMessage = true;
  WebViewEditorDelegate::OnMessageFromWebView(jsonStr);
  mInWebViewMessage = false;
}

bool BSSGroover::OnMessage(int msgTag, int ctrlTag, int dataSize, const void* pData)
{
  (void)ctrlTag;

  // Messages of the page: msgTag -1, the data is a UTF-8 JSON string.
  if (msgTag != -1) return false;

  std::string jsonStr(static_cast<const char*>(pData), static_cast<size_t>(dataSize));
  auto json = nlohmann::json::parse(jsonStr, nullptr, false);
  if (json.is_discarded())
  {
    DBGMSG("BSSGroover OnMessage: JSON parse failed\n");
    return false;
  }

  const std::string type = json.value("type", "");
  const nlohmann::json payload = json.contains("payload") ? json["payload"] : nlohmann::json::object();

  try
  {
    if (type == "previewPlay")  HandlePreviewPlay(payload);
    else if (type == "previewSwap") HandlePreviewSwap(payload);
    else if (type == "previewStop") HandlePreviewStop();
    else if (type == "notePreview") HandleNotePreview(payload);
    else if (type == "noteHold") HandleNoteHold(payload);
    else if (type == "syncArm")  HandleSyncArm(payload);
    else if (type == "exportMidi") HandleExportMidi(payload);
    else if (type == "exportBlocks") HandleExportBlocks(payload);
    else if (type == "startNativeDragExport") HandleStartNativeDragExport(payload);
    else if (type == "saveProject") HandleSaveProject(payload);
    else if (type == "requestLoadProject") HandleRequestLoadProject();
    else if (type == "userPresetList") SendUserPresets();
    else if (type == "userPresetSave") HandleUserPresetSave(payload);
    else if (type == "userPresetDelete") HandleUserPresetDelete(payload);
    else if (type == "soundBankList") SendSoundBanks();
    else if (type == "soundBankSave") HandleSoundBankSave(payload);
    else if (type == "soundBankDelete") HandleSoundBankDelete(payload);
    else if (type == "fxPresetList") SendFxPresets();
    else if (type == "fxPresetSave") HandleFxPresetSave(payload);
    else if (type == "fxPresetDelete") HandleFxPresetDelete(payload);
    else if (type == "cacheState") HandleCacheState(payload);
    else if (type == "soundChange") HandleSoundChange(payload);
    else if (type == "synthParams") HandleSynthParams(payload);
    else if (type == "fxParams") HandleFxParams(payload);
    else if (type == "mixParams") HandleMixParams(payload);
    else if (type == "paramEdit") HandleParamEdit(payload);
    else if (type == "paramMenu") HandleParamMenu(payload);
    else if (type == "setUIScale") HandleSetUIScale(payload);
    else if (type == "setDevTools") HandleSetDevTools(payload);
    else
    {
      DBGMSG("BSSGroover OnMessage: unrecognized type='%s'\n", type.c_str());
      return false;
    }
  }
  catch (const std::exception& ex)
  {
    DBGMSG("BSSGroover OnMessage: handler for '%s' threw: %s\n", type.c_str(), ex.what());
    return false;
  }
  catch (...)
  {
    DBGMSG("BSSGroover OnMessage: handler for '%s' threw a non-std exception value\n", type.c_str());
    return false;
  }

  return true;
}
#endif // IPLUG_EDITOR
