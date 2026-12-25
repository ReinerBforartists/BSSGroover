# BSSGroover

<p align="center">
  <img src="img/bssgroover_logo.jpg" alt="BSSGroover logo" width="480">
</p>

A sequencer and synthesizer in one VST3 instrument, made for the repeating, slowly changing lines of the Berlin School (Tangerine Dream, Klaus Schulze, Ash Ra Tempel). It generates the sequences, plays them with its own virtual-analog synth and hands them to your DAW as MIDI.

You do not type in every note. You describe the line you want (scale, density, how much it may change), listen, roll again until you like it, and then shape single notes by hand.

Built with [iPlug2](https://github.com/iPlug2/iPlug2). Version 0.9 beta, expect rough edges.

## 📸 Preview

| Note Editor | Song |
| :---: | :---: |
| ![Note Editor](img/bssgroover.jpg) | ![Song tab](img/bssgrooversong.jpg) |
| **Engine** | **Sounds** |
| ![Synthesizer](img/bssgrooverengine.jpg) | ![Sound library](img/bssgrooverpresets.jpg) |

## Features

### Generator
- Every pattern is a **block** with its own notes, settings and seed. The same seed with the same settings gives the same line.
- Five block types:
  - **Classic**: a walk through the scale.
  - **Klaus Schulze**: one to three long notes, drones.
  - **Offbeat Anchor**: a fixed pedal note in a regular pattern, the melody fills the gaps.
  - **Arpeggiator**: the notes of a chord in several directions over one to three octaves.
  - **Motivic**: a short motif that returns inverted, backwards or transposed.
- Scales: Dorian, Phrygian, Aeolian, Mixolydian, Minor and Major Pentatonic, Locrian, Whole Tone, Half-Whole Diminished, Chromatic.
- Phrase length independent of block length, with variation from repeat to repeat.
- **Course**: a block can build up, wind down or both.
- Swing, half-time feel, time signatures, 303-like slides, presets for quick starting points.

### Note editor
- Piano roll: draw, erase, move, resize, multi-selection, copy and paste, undo per block.
- Velocity lane with velocity tools and a ramp over the whole block.
- Hand-edited blocks are locked, so the generator does not overwrite them.

### Song and evolution
- Timeline with loop range. Song forms can be generated, from 12 Bar Basic to long takes that loop one sequence for minutes.
- Derived blocks (Transpose, Thin Out, Fade Out, Break) follow their parent block.
- **Evolution** turns one block into a chain of small steps, with control over mutation, drift, the shape of the development and root progressions.

### Synthesizer
- Two oscillators (including wavetables), sub oscillator, noise, unison, sync, ring modulator.
- Lowpass, bandpass and highpass VCF plus a second filter, serial or parallel.
- Amp and filter envelopes, two LFOs with drawable shapes and tempo sync.
- Distortion, chorus, phaser, flanger, echo, reverb.
- Sound library with factory patches, favourites and your own sounds.

### DAW and files
- Own play button, or in sync with the DAW's transport and tempo.
- MIDI input plays the synth.
- MIDI export of a block, the song, all blocks or the evolution chain, and drag and drop into the DAW. Slides are not part of the MIDI file.
- Projects are saved as `.json` files and are also stored with the DAW project.

The **How To** tab in the plugin explains every part; `?` or `F1` shows the shortcuts of the current tab.

## Requirements

- Windows, 64 bit, and a VST3 host.
- The Microsoft Edge WebView2 Runtime (included with Windows 11; on Windows 10 it is not part of the system, although most machines have it through Edge or other software). If it is missing, the plugin says so and offers the download page. The user interface is a web page shown in a WebView2 control; it is compiled into the plugin, so no files besides the `.vst3` are needed.
- macOS: parts of the code are prepared, but it has not been built or tested.

## Building from source

BSSGroover is a VST3 plugin built with [iPlug2](https://github.com/iPlug2/iPlug2), which CMake downloads on the first configure (unmodified, pinned to the revision BSSGroover is built against, kept out of this repository). Everything that differs from stock iPlug2 lives in this repository (`source/platform/WebView_win.cpp`, replacing iPlug2's Windows WebView backend via `CMakeLists.txt`).

Clone this repository. git must be installed; the first `cmake` run needs a network connection to fetch iPlug2 into `iPlug2/`, as well as the WebView2 SDK and WIL (header only).

Get the VST3 SDK for iPlug2 as described in iPlug2's documentation (`iPlug2/Dependencies/IPlug/download-iplug-sdks.sh`, or place the SDK in `iPlug2/Dependencies/IPlug/VST3_SDK`). `iPlug2/` appears with the first `cmake` run, so on a fresh clone run the configure step once before adding the SDK, then run it again.

With Visual Studio 2022 and CMake 3.16 or newer:

```bash
mkdir build
cd build
cmake -G "Visual Studio 17 2022" -A x64 ..
cmake --build . --config Release
```

On Windows the web interface is compiled into the plugin DLL. During development you can point the plugin to the web files on disk instead: set the environment variable `BSSGROOVER_WEB_ROOT` to the `resources/web` folder.

## Repository layout

| Path | Content |
| --- | --- |
| `source/` | Plugin class (`BSSGroover.cpp/.h`), file dialogs |
| `source/dsp/` | Scheduler and DSP code |
| `source/platform/` | Windows WebView2 backend |
| `resources/web/` | The user interface (HTML, CSS, JavaScript) |
| `cmake/` | Build helper that embeds the web files into the DLL |
| `iPlug2/` | iPlug2 framework (fetched by CMake, not part of the repository) |

## License

BSSGroover is free and open source.
MIT License © 2026 Reiner Prokein, see [LICENSE.md](LICENSE.md).

## Third-party code and licenses

All third-party components keep their own licenses.

Included in this repository:

| Component | Used in | License |
| --- | --- | --- |
| [MicrotrackerMoog](https://github.com/magnusjonsson/microtracker) by Magnus Jonsson | `source/dsp/MoogLadder.h` (ladder filter) | Unlicense (public domain) |
| iPlug2 WebView Library, © 2024 Oliver Larkin | `source/platform/WebView_win.cpp` (modified copy) | MIT |

Designs the DSP code follows:

- FreeVerb by Jezar at Dreampoint (public domain): topology and comb filter tunings of the reverb.
- The topology-preserving state-variable filter described by Vadim Zavalishin and Andrew Simper (Cytomic): the second filter.

Needed to build, not part of this repository:

| Component | License |
| --- | --- |
| [iPlug2](https://github.com/iPlug2/iPlug2) by the iPlug2 developers, including Cockos WDL | zlib-like, see its `LICENSE.txt` |
| [nlohmann/json](https://github.com/nlohmann/json) (comes with iPlug2) | MIT |
| Steinberg VST3 SDK | MIT |
| Microsoft Edge WebView2 SDK | BSD-style, © Microsoft Corporation |
| Windows Implementation Libraries (WIL) | MIT |

VST is a trademark of Steinberg Media Technologies GmbH.
