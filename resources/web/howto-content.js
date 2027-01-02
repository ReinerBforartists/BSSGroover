// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
// =========================================
// HOW TO — accordion of the How To tab (markup: index.html, #howtoContent). One section is open at a time
// (<details name="howto">). The shortcut section is filled by hotkeys.js from the same lists as the "?" panel.
// =========================================

function howtoSet(id, html) {
  const el = document.getElementById(id);
  if (el) el.innerHTML = html;
}

(function buildHowto() {
const S = [];
const section = (title, body, open) => S.push(
  `<details class="howto-section" name="howto"${open ? ' open' : ''}><summary>${title}</summary><div class="howto-body">${body}</div></details>`);

section('What BSSGroover is', `
<p>BSSGroover is a sequencer and a synthesizer in one instrument, made for the repeating, slowly changing lines of the Berlin School: Tangerine Dream, Klaus Schulze, Ash Ra Tempel. It writes the sequences for you, plays them with its own virtual-analog synth and hands them to your DAW as MIDI.</p>
<p>The idea in one sentence: you do not type in every note. You describe what kind of line you want (scale, density, how much it may change), listen, roll again until you like it, and only then shape single notes by hand.</p>
<p><b>The tabs.</b> <b>Note Editor</b> makes the patterns, <b>Song</b> puts them in order, <b>Engine</b> shapes the sound, <b>Sounds</b> holds the finished patches, <b>How To</b> is this page.</p>
<p><b>The one term you need: the block.</b> A block is one pattern with its own notes, settings and seed. The coloured chips in the top row are your blocks. A song is a row of blocks.</p>`, true);

section('Your first sequence', `
<ol>
<li><b>Start with the block.</b> A new project contains one block; it is already open. <b>Generate Song</b> adds the others later.</li>
<li><b>Press Play</b> (or the Space bar). The open block loops, so you hear every change you make.</li>
<li><b>Pick the tonality.</b> In the <b>Scale</b> panel choose a scale (Dorian and Phrygian are good Berlin School starting points), a root note and an octave.</li>
<li><b>Roll until it grabs you.</b> The 🎲 next to <b>Seed</b> writes a new line with the same settings. A seed you like can be noted down and typed in again.</li>
<li><b>Shape it.</b> Fewer pitches (<b>Palette</b>) make it hypnotic, more make it melodic. <b>Density</b> decides how busy it is, <b>Variation</b> how much it changes from repeat to repeat. <b>Course</b> lets the line build up or wind down over the block. The <b>Phrase Length</b> row sets how long the repeated figure is.</li>
<li><b>Choose a sound</b> in the <b>Sounds</b> tab. Click a card: it loads and plays once.</li>
<li><b>Make a song.</b> In the <b>Song</b> tab use <b>Generate Song ▾</b> and pick a structure or one of the Long Takes.</li>
<li><b>Take it home.</b> <b>File ▾ → Export Song</b> writes a MIDI file; you can also drag clips straight into your DAW.</li>
</ol>`);

section('Playing &amp; DAW sync', `
<p><b>The Play button</b> uses the plugin's own clock and the <b>BPM</b> knob, independent of your DAW's transport; starting the transport stops it, so only one of the two plays. What you hear depends on the tab: in the Note Editor the open block loops, in the Song tab the arrangement plays.</p>
<p><b>Your DAW's transport.</b> When the DAW runs, the plugin plays in sync with it at the DAW's tempo — again the open block or the song, whichever tab was active last.</p>
<p><b>Playing by hand.</b> MIDI notes sent to the plugin play the synth, so you can try a sound with your keyboard. The keys at the bottom of the Engine tab do the same.</p>
<p><b>MIDI controllers.</b> Sustain pedal holds the notes. Pitch wheel bends up and down by 2 semitones. Modulation wheel adds vibrato. Aftertouch opens the filter.</p>
<p><b>Automation.</b> Every control of the Engine tab is a parameter of the plugin, so your DAW can record and automate it. A <b>right click</b> on a control opens your DAW’s menu for it, if the DAW offers one. In FL Studio: move the control, then choose <b>Tools → Last tweaked → Create automation clip</b>, or open the plugin’s wrapper menu → <b>Browse parameters</b>, right click the parameter in the Browser and choose <b>Create automation clip</b>. Not parameters: the drawn LFO curves.</p>
<p><b>Volume and Mute.</b> The volume knob sits next to Play; 100 % is the normal level, double-click returns to it, up to 400 % is possible. <b>Mute</b> silences the voices; delay and reverb tails ring out.</p>`);

section('Blocks', `
<p>Everything you hear lives in a block. Click a chip to open it; the panels, the grid and the sidebar always show the open block, and every block remembers its own settings.</p>
<p><b>Block types.</b> The type is chosen when the block is created (<b>Add Block ▾</b>), can be changed with <b>Type</b> in the sidebar (new notes from the same seed), and decides how notes are invented:</p>
<ul>
<li><b>Classic</b> — a walk through the scale. The all-round sequencer line.</li>
<li><b>Klaus Schulze</b> — one to three long notes. Drones and slow foundations.</li>
<li><b>Offbeat Anchor</b> — a fixed pedal note in a regular pattern, the melody fills the gaps above, below or around it.</li>
<li><b>Arpeggiator</b> — the notes of a chord, up, down, up and down or random, over one to three octaves.</li>
<li><b>Motivic</b> — a short motif that returns inverted, backwards or transposed.</li>
</ul>
<p><b>Managing blocks.</b> <b>Add Block ▾ → Duplicate Current</b> copies the open block. Double-click a chip in the Song tab to rename it. Right-click deletes it; holding the right button and dragging over several deletes them all at once. One block always remains.</p>
<p><b>Derived blocks (↳).</b> <b>Derive: Transpose…, Intro, Outro</b> and <b>Break</b> in the <b>Add Block</b> menu create a child of the open block. A child is not a copy: change the parent and the child follows. Intro keeps only every n-th note, Outro lets the velocity die away, Break keeps only the lowest note (a pedal tone between sections), Transpose moves the line by semitones. The parameter and <b>Unlink</b> are in the sidebar box <b>Main</b>. Editing a child by hand also frees it from its parent.</p>
<p><b>The lock 🔒.</b> As soon as you change notes by hand, the block is protected: knobs and dice no longer overwrite your work. Click the lock (or <b>Edit ▾ → Discard (Block)</b>) to throw your edits away and go back to the generator.</p>`);

section('Generating patterns', `
<p>The panels above the grid are the generator. Turn something and the open block is rewritten immediately; the seed stays, so going back gives the old line again.</p>
<p><b>Tempo.</b> <b>BPM</b> in the row with Play is the tempo of the Play button and of the MIDI export, 10 to 500. With <b>Sync</b> switched on it follows your DAW's tempo and the field is locked. The grid is set in the sidebar box <b>Grid</b>: <b>Pattern per Steps</b> is the number of cells in one beat, <b>Steps per Beat</b> how many of these a bar has.</p>
<p><b>Length.</b> How long a block is and how long the generated phrase is, are two separate settings: see <b>Block length &amp; Phrase Length</b> below.</p>
<p><b>Scale.</b> Scale, root note and octave (0–10). A new octave moves the same pattern up or down.</p>
<p><b>Notes.</b> <b>Palette</b>: how many different pitches are used. <b>Range</b>: how far they may lie apart. <b>Min Len / Max Len</b>: shortest and longest note in steps.</p>
<p><b>Generator.</b> <b>Density</b>: share of the phrase that gets notes. <b>Interval</b>: largest jump from note to note. <b>Variation</b>: how much each repeat differs from the one before — low is meditative, high wanders. <b>Chaos</b>: lets foreign notes and wider jumps in. <b>Course</b> and <b>Amount</b>: see <b>Course: build up and wind down</b> below.</p>
<p><b>Slide.</b> <b>Amount</b> makes a share of the notes glide in from the previous pitch, the 303-like articulation. The 🎲 in the panel title picks other notes without changing the melody. Slides are played by the built-in synth; exported MIDI has none.</p>
<p><b>Only what applies is shown.</b> Klaus Schulze has <b>Notes</b> (1–3) instead of note lengths and density. The Arpeggiator has chord, pattern and octaves instead of scale and palette. Offbeat Anchor adds melody range, pattern and onbeat.</p>
<p><b>Presets.</b> The <b>Select Pattern</b> box in the row with Play fills the open block with a ready-made setting including BPM, Steps/Beat and Swing. It does not touch the block type or the sound.</p>`);

section('Block length &amp; Phrase Length', `
<p>A block has two lengths. The <b>block length</b> says how long it plays. The <b>phrase length</b> says how much of it is actually generated; that phrase is then repeated to the end of the block, and <b>Variation</b> changes each repeat a little.</p>
<ul>
<li><b>Number of Beats</b> in the sidebar box <b>Grid</b>: 1 to 500 beats.</li>
<li><b>Phrase Length</b> below the piano roll: from 4 steps up to the whole block.</li>
<li>The <b>Phrase Length</b> row between the piano roll and the velocity lane shows it as a bar. The first, highlighted part is the generated phrase, the parts with an arrow are its repeats.</li>
</ul>
<p><b>Setting it with the mouse.</b> Drag the right edge of the first part. The row counts in steps; hold <b>Ctrl</b> to jump in whole bars. The block is generated anew when you release the button.</p>
<p><b>What the values do.</b></p>
<ul>
<li><b>Short phrase, long block</b> (for example 16 steps in 64 bars): the typical hypnotic sequence that changes slowly. Low <b>Variation</b> keeps it steady, 0 repeats it exactly.</li>
<li><b>Odd phrase lengths</b> such as 12 or 14 steps against a 4/4 beat: the phrase drifts against the bar.</li>
<li><b>Several bars</b> (for example 48 steps = 3 bars): the figure comes round more rarely.</li>
<li><b>Phrase as long as the block</b>: nothing repeats, everything is random.</li>
</ul>
<p><b>Good to know.</b></p>
<ul>
<li>Each repeat is derived from the one before. <b>Variation</b> changes the notes, not how many there are; that is what <b>Course</b> is for.</li>
<li>A <b>Klaus Schulze</b> block places only its few long notes per phrase. A very long phrase gives little more than a drone; use a shorter one to get more notes.</li>
<li>A hand-edited or derived block has a fixed phrase length (the row is dimmed). Making a hand-edited block longer continues its existing bars.</li>
<li>A preset sets phrase length and block length together.</li>
<li>For long blocks, zoom in with <b>Ctrl + mouse wheel</b> (up to 1600 %).</li>
<li>In the song, the clips behind a block move along when you change its length.</li>
</ul>`);

section('Course: build up and wind down', `
<p>A Berlin School piece grows slowly. <b>Course</b>, in the card of the same name, decides how the number of notes develops over the repeats of a block; every block has its own setting.</p>
<ul>
<li><b>Hold &amp; Vary</b>: every repeat has the notes of the phrase; <b>Variation</b> changes them from repeat to repeat.</li>
<li><b>Build Up</b>: the block starts thin and the notes arrive one after the other. The last repeat is complete.</li>
<li><b>Wind Down</b>: the block starts complete and the notes drop away.</li>
<li><b>Up &amp; Down</b>: builds up to the middle of the block and winds down from there.</li>
</ul>
<p><b>Amount</b> says how many notes are missing at the thinnest point. With 12 notes in the phrase, 25 % starts with 9, 50 % with 6, and 100 % with a single note. It has no effect with <b>Hold &amp; Vary</b>.</p>
<p><b>Good to know.</b></p>
<ul>
<li>A note that has arrived stays while the block builds up. Which notes come first depends on the seed.</li>
<li>The steps are spread over the repeats: a short phrase in a long block gives a slow, fine development, two or three repeats only a few jumps. Set <b>Number of Beats</b> and <b>Phrase Length</b> accordingly.</li>
<li><b>Variation</b> works independently: 0 gives a pure build-up of an unchanging figure.</li>
<li><b>Offbeat Anchor</b> keeps its anchor notes longest, so the pulse stays.</li>
<li>A <b>Klaus Schulze</b> block has only one to three notes per phrase, so the steps are coarse.</li>
<li>The course starts again every time the block loops. In the song, a single long block builds up once; a looped clip does it on every pass.</li>
</ul>`);

section('Editing by hand', `
<p><b>Draw and erase.</b> Click empty grid to add a note. <b>Ctrl+drag</b> paints a run of notes; starting on a note it erases instead. <b>Right-drag</b> erases everything you sweep over.</p>
<p><b>Move and stretch.</b> Drag a note to another time or pitch; drag its right edge to make it longer or shorter. Notes snap to the cells of the grid.</p>
<p><b>Work on many notes.</b> Drag a rectangle on empty space (<b>Shift</b> toggles) or press <b>Ctrl+A</b>. Then move with the arrow keys, copy, cut and paste (<b>Ctrl+C / X / V</b>) or delete. <b>Ctrl+Z / Ctrl+Y</b> undo and redo. Undo works on the whole program: one history for sound, curves, notes and song, also in the Edit menu.</p>
<p><b>Finding your way.</b> Wheel scrolls the pitches, <b>Ctrl+wheel</b> zooms in time, <b>Alt+wheel</b> zooms in pitch, middle-drag pans, <b>F</b> fits everything. <b>⛶</b> hides the parameter rows and the sidebar, <b>Tab</b> shows or hides the sidebar.</p>
<p><b>Length.</b> <b>Number of Beats</b> in the sidebar box <b>Grid</b> sets the number of beats, see <b>Block length &amp; Phrase Length</b>.</p>`);

section('Velocity, slides &amp; feel', `
<p><b>Velocity lane.</b> Under the grid, one stem per note. Drag a head for a single note, <b>Ctrl+drag</b> to paint across several. Velocity changes loudness and, if the sound uses <b>Vel &gt; Cut</b>, brightness.</p>
<p><b>Velocity box, selected notes.</b> <b>Vel</b> raises or lowers them together, <b>Dyn</b> widens or narrows the differences, <b>Rnd</b> adds random spread for a less mechanical line.</p>
<p><b>Ramp.</b> Switch on <b>Ramp</b> and set <b>Start</b> and <b>End</b>: a crescendo or fade over the whole block. The stored velocities stay untouched (marked in the lane); playback and MIDI export follow the ramp.</p>
<p><b>Single slides.</b> Select notes and press <b>Slide</b> in the sidebar to set or remove the glide by hand.</p>
<p><b>Feel.</b> Per block: follow the Swing knob, Straight, fixed Swing, or Half-Time. <b>Genre</b> only sets the time signature and the feel of new blocks.</p>
<p><b>Time signature.</b> The upper number is the beats per bar and applies to all blocks, the lower one is the note value of a beat.</p>`);

section('Building a song', `
<p><b>Let it be built.</b> <b>Generate Song ▾</b> offers classic forms (12 Bar Basic, AABA, ABAB, ABCABC, Chorus First, Standard and Extended Pop). The letters are your blocks A, B and C; Intro and Outro frame the song and each run of a letter ends with its Break.</p>
<p><b>Long Takes.</b> <b>One Sequence, Slow Burn, Two Movements, Arch</b>: few sections, each a single clip that loops many times (<b>×16</b>). This is how a Berlin School piece breathes — minutes of one sequence, changes only at the borders. Play it and move the filter.</p>
<p><b>Build by hand.</b> Drag a chip onto the timeline. Drag clips to move them, <b>Shift+drag</b> duplicates, right-click deletes, double-click opens the block. Select with click, <b>Shift</b>, <b>Ctrl</b> or a rectangle.</p>
<p><b>Tidy up.</b> <b>Consolidate</b> closes the gaps, <b>Clear All</b> empties the timeline and keeps the blocks.</p>
<p><b>Loop.</b> Drag in the loop row of the ruler, adjust the edges, right-click to remove it.</p>
<p><b>View.</b> Zoom slider or <b>Ctrl+wheel</b>, <b>⤢</b> shows the whole song, the grip below the clips changes their height.</p>`);

section('Evolution', `
<p>Evolution answers the question "how does this line develop over ten minutes?". It takes one block and creates a chain in which each link is a small step away from the one before.</p>
<ol>
<li>In the Song tab open <b>Evolution ▸</b>.</li>
<li>Click the block to start from in the block line. It appears as <b>Startblock</b> and stays selected.</li>
<li>Set the controls and watch the preview; 🎲 rolls another development.</li>
<li>Press <b>Generate Evolved Song</b>. The arrangement becomes your start block followed by Evo 1, Evo 2 …</li>
</ol>
<p><b>Iterations</b> number of links. <b>Mutation</b> how much changes per step. <b>Drift</b> slow movement of the pitches through the scale. <b>Oct Drift</b> jumps by octaves. <b>Grip</b> holds on to the start block: high values stay recognisable, 100 % repeats it unchanged. <b>Chaos</b> foreign notes.</p>
<p><b>Evolution Curve</b> says when the changes happen: evenly (Linear), growing (Ramp Up), calming down (Ramp Down), strongest in the middle (Arch) or at the ends (Valley), or eased. <b>Mutation Style</b> walks through the palette, picks at random or mixes both. <b>Root</b> moves the key along the chain, for instance in fourths and fifths or along a known progression.</p>
<p><b>Preview.</b> Select clips in the timeline and their part is shaded in the preview.</p>
<p><b>Keeping results.</b> The next run replaces the Evo blocks. An Evo block you have changed, or used as a new start, becomes a normal block and survives.</p>`);

section('Synthesizer: how it works', `
<p>The Engine tab is a subtractive synthesizer: oscillators make a bright raw tone, filters take away, envelopes and LFOs make it move. One sound plays the whole project.</p>
<p><b>The path of a note:</b><br>Oscillator 1 + Oscillator 2 + Oscillator 3 + Noise → Ring Modulator → Drive → VCF → Filter 2 → amplitude envelope<br>then for all voices together: Distortion → Ring FX → Compressor → Chorus → Phaser → Flanger → Delay → Reverb → EQ → Level → Volume. The effects up to the EQ can be put in another order, see <i>Synthesizer: effects</i>.</p>
<p><b>When do you hear a change?</b> Transpose, Cutoff, Reso, Drive and the effects act at once. Everything else is taken over by the next note — keep the sequence running while you turn.</p>
<p><b>Use the pictures.</b> Drag the filter curves to set cutoff and resonance, drag the points of the envelope, draw the LFO curves.</p>
<p><b>While it sounds.</b> The controls act on notes that are already sounding. From the next note on: both Attack times and the attack Curve, Gate, Unison Voices, Glide, Slide and Mono.</p>`);

section('Synthesizer: oscillators, voice, noise', `
<p><b>Waveforms</b> per oscillator: <b>Saw</b> is bright and full, the classic sequencer wave. <b>Square</b> is hollow and woody. <b>Triangle</b> and <b>Sine</b> are soft, for flutes and sub tones. <b>Pulse</b> has a variable width. <b>Wavetable</b> reads from a <b>Table</b> - each oscillator picks its own in the Wavetable tab, from the categories Basics, Harmonics, Pulse, Organ, Formant, Strings, Bell / Metal, FM, Motion and Noise; <b>Morph</b> moves through the table.</p>
<p><b>Transpose</b> transposes the whole voice in semitones; every oscillator adds its own <b>Pitch</b> in semitones on top of its <b>Octave</b>. <b>Detune</b> sets an oscillator against the note in cents: 5–10 ct give a slow, wide beating, 700 a fifth, 1200 an octave. <b>Level</b> balances the two.</p>
<p><b>Sync</b> restarts oscillator 2 with every cycle of oscillator 1. Set Detune high and move it: the tearing sync sound.</p>
<p><b>Width, PWM, Rate</b> shape the pulse wave. Moving the width gives a rich, string-like shimmer; on wavetables the same movement travels through the frames. Every oscillator has its own Width, PWM and Rate on the <b>Pulse</b> tab of its row.</p>
<p><b>Unison.</b> <b>Voices</b> stacks up to eight detuned copies, <b>Detune</b> sets their spread in pitch, <b>Spread</b> in stereo. Wide pads and big leads. <b>Pan</b> (in Play) places the whole voice left or right.</p>
<p><b>Drift</b> adds the unsteadiness of analog hardware: the two oscillators wander slowly and independently in pitch, and every note differs a little in brightness. Low values are enough for life, high values sound like an old machine that is still warming up.</p>
<p><b>Arpeggiator</b> (Engine tab): held keys play one after the other, by pitch, over 1 to 4 octaves, in steps of the chosen note value. The first note comes with the key press. <b>Hold</b> or the sustain pedal keeps them going. It acts on MIDI, on the on-screen keyboard and on the notes of the blocks and the song while they play.</p>
<p><b>Mono</b> on: one voice, each note ends the one before, filter and LFOs run on — the tight sequencer character. Off: notes overlap, for pads and chords. Playing mono over MIDI, releasing a key returns to the one still held; with <b>Legato</b> on, tied keys change the pitch without restarting the envelopes.</p>
<p><b>Glide</b> lets every note slide from the previous pitch. <b>Slide</b> is the glide time only for notes marked as slide in the sequence.</p>
<p><b>Noise</b>: White (hiss), Pink (wind, sea), Brown (rumble). With a moving filter this makes wind and surf. A sound that was made with the Crackle type still plays it, but it is not offered in the list.</p>`);

section('Synthesizer: filters &amp; ring modulator', `
<p><b>VCF.</b> <b>LP24</b> is the thick ladder lowpass, <b>LP12</b> is more open, <b>BP</b> thin and vocal, <b>HP</b> removes the body, <b>Wide</b> stretches the transition band for a broader, softer shoulder. <b>Lowpass 24 dB measured</b> and <b>Lowpass 12 dB measured</b> are the filter of a measured vintage synthesizer: own slope, own resonance law and own key tracking (anchored at MIDI note 9), selected like any other type. <b>Off</b> takes the VCF out of the path: the raw oscillators, with <b>Drive</b> as a plain level. Filter 2 still works.</p>
<p><b>Cutoff</b> is the most expressive knob of the instrument: low is dark, high is bright. <b>Reso</b> emphasises the cutoff frequency; the line starts to "talk", and from about 1.00 the filter whistles by itself. <b>Drive</b> pushes the signal into the filter for warmth and grit.</p>
<p><b>Key Track</b> opens the filter for higher notes so they do not become dull. <b>Vel &gt; Cut</b> makes loud notes brighter — program accents in the velocity lane and hear them.</p>
<p><b>Filter 2</b> is a second filter after the VCF, or beside it with <b>Parallel</b> (two resonant peaks, vowel-like sounds). <b>Follow</b> lets it move together with the VCF.</p>
<p><b>Filter 2 Morph.</b> With the <b>Morph</b> switch on, a slider moves Filter 2 continuously: lowpass at one end, a notch in the middle (50 %), highpass at the other end, and the notch moves with the slider. The level is balanced along the way. The path between the three anchors is defined by the instrument, it is not copied from a source. The curve display shows the morph. The mode must not be Off (Lowpass is enough).</p>
<p><b>Ring Modulator</b> multiplies the oscillators with a sine: bells, gongs, metal. <b>Mix</b> brings it in, <b>Freq</b> and <b>Fine</b> tune it; with <b>Follow</b> it tracks the keyboard and stays musical. <b>OSC 1×2</b> multiplies oscillator 1 with oscillator 2 instead. <b>FM</b> (in Osc Modulation, oscillator 1) lets oscillator 2 modulate oscillator 1 linearly. <b>Phase</b> (in Play and Unison) makes notes start from fixed oscillator phases. <b>Interval</b> (Unison) transposes every second copy; <b>AUTO</b> (Play) lets Glide act only between held notes. The wave <b>Pitch Noise</b> follows the note. Chorus has <b>Time</b> and <b>Voices</b>, the delay a <b>Spread</b> between left and right. The <b>Compressor</b> in Effects evens out the level.</p>`);

section('Synthesizer: envelopes', `
<p>An envelope is the life of one note. Switch between <b>Amp</b> and <b>Filter</b>; the other one stays visible as a dashed line.</p>
<p><b>Attack</b> time to full level. <b>Decay</b> time down to the sustain level. <b>Sustain</b> level while the note is held. <b>Release</b> tail after the note.</p>
<p>The times are always the ones you set. A note that ends during Attack or Decay goes into Release from the level reached, so short notes with a long Attack stay quiet: give slow sounds long notes.</p>
<p><b>Curve</b> (amp only) shapes the attack: <b>linear</b> in the middle, <b>soft</b> starts quietly and swells late, <b>fast</b> jumps up early and then settles.</p>
<p><b>Amp.</b> Pluck: attack near zero, short decay, little sustain. Organ: no decay, full sustain. Pad: long attack and long release.</p>
<p><b>Gate</b> is how long a sequencer note is held compared with its length: low values are staccato and let the rhythm breathe.</p>
<p><b>Filter envelope.</b> <b>Amount</b> says how far the cutoff is moved, in semitones; a negative value closes the filter instead, so set Cutoff higher then. Short decay and high amount give the typical "wow" of each sequencer step; a slow attack makes a note bloom. With Release at 0 the filter stays where it is when the note ends.</p>`);

section('Synthesizer: LFOs', `
<p>Four slow oscillators (LFO 1 to 4) turn knobs for you; LFO 3 and 4 work like LFO 1 and 2 and have two free targets each. A sounding note keeps its settings; changes apply from the next note.</p>
<p><b>Shape</b>: Sine, Triangle, Saw, Square, Sample &amp; Hold — or your own curve. Drag points, double-click to add or remove, bend with the small rings, <b>Shift+drag</b> draws steps (a little step sequencer for the filter). <b>Grid</b> and <b>Snap</b> help, <b>Ctrl</b> inverts snapping, <b>Ctrl+Z</b> undoes.</p>
<p><b>Speed.</b> <b>Rate</b> in Hz, or <b>Sync</b> to 4 bars … 1/16 of the tempo.</p>
<p><b>Trigger.</b> <b>Free</b> runs on (slow sweeps across the whole sequence), <b>Retrig</b> starts again with each note, <b>Envelope</b> runs once and holds. <b>Delay</b>, <b>Rise</b>, <b>Smooth</b> and <b>Phase</b> decide when and how it comes in.</p>
<p><b>Targets.</b> Fixed: Cutoff (sweep), Pitch (vibrato), Amp (tremolo, gating), PWM. Two free targets per LFO: resonance, Filter 2, drive, oscillator and noise levels, pitch of oscillator 2, ring modulator.</p>
<p><b>New targets</b> (free target lists of the LFOs and of Env 3; amount 0 to 1): <b>Pan</b> (1.0 = from hard left to hard right), <b>Pitch Mod</b> (adds to the Pitch Mod knobs that are above 0), <b>FM 1/2/3</b> (adds to the FM knob of that oscillator), <b>Cutoff</b> (1.0 = four octaves up or down), <b>Amp</b> (only downward, 1.0 = silence at the peak), <b>Vibrato</b> (all oscillators together, 1.0 = one octave in cents), <b>PW</b> (pulse width, 1.0 = 45 %), <b>WtPos</b> (wavetable position, 1.0 = the whole table). <b>Pitch 1/2/3</b> act on one oscillator each; their range is set by <b>Pitch Range</b> (octaves at amount 1.0).</p>
<p><b>Quantized Sample &amp; Hold.</b> With the Sample &amp; Hold shape, <b>Quantize</b> snaps the random steps of the Pitch targets to a scale: pick <b>Root</b> and <b>Scale</b>. Only pitch targets are quantized; the fixed offsets of the oscillators come on top afterwards.</p>
<p><b>Env 3</b> is a free envelope (Attack, Decay, Sustain, Release, <b>Invert</b>) with two targets, started with every note. With Sustain at 1 it runs once per note up to a plateau: a trapezoid. The same shape can be drawn as an LFO curve with <b>Retrig</b> or <b>Envelope</b> trigger. (The curve editor was not checked for steep flanks in this pass.)</p>
<p><b>Response curves.</b> Every target of LFO 1 to 4 and Env 3 and both controller assignments can have a curve of its own for how the source acts on it. Point at the assignment and click the small curve symbol in its corner. Across is the source, up is what arrives; Linear is the straight line. Draw it like an LFO curve or start from <b>Exp</b>, <b>Log</b>, <b>S</b> or, for an LFO, <b>One-way</b> (only upwards from the set value). The window moves by its title line. A dot on a tab shows that something behind it has a curve; a grey symbol marks a curve without effect, for instance on the decay targets. The curve stays with the assignment when you change its target.</p>
<p><b>Gating.</b> A square or stepped LFO on Amp switches the level at once, which clicks. <b>Smooth</b> therefore goes to 8 % when you choose such a shape or draw steps; you can turn it down again if you want the click.</p>`);

section('Synthesizer: effects', `
<p>Each effect has its own switch; switched off it keeps its settings.</p>
<p><b>Order.</b> Drag the dotted grip behind a switch up or down: the panels stand in the order the sound passes them, and the order belongs to the sound. The Limiter stays last. Try the Distortion behind the Reverb (a dense wall), or the Phaser behind the Reverb (the whole tail moves). With the delay in front of the chorus, <b>Feed</b> has no part and is not shown.</p>
<p><b>Sync.</b> Chorus, Phaser and Flanger can take one sweep per note length, from 1/4 to 16 bars; it follows the tempo, not the start of the bar.</p>
<p><b>Compressor</b>: <b>Amount</b>, <b>Attack</b>, <b>Release</b>, <b>Level</b> and <b>Mix</b> (below 100 % the untouched signal stays underneath). The <b>Reduction</b> bar shows how far it turns the sound down; if it stays empty, raise Amount or the level going in. <b>Multi</b> splits the sound at 200 Hz and 2.5 kHz and compresses every band on its own, so a loud bass no longer pushes the highs down. <b>Low</b>, <b>Mid</b> and <b>High</b> set the level of the bands, and <b>Up</b> lifts what is quiet (green bar): the dense sound, at the price of flatter swells and louder tails.</p>
<p><b>Distortion</b>: Soft (warm), Tube (adds even harmonics). A sound that was made with Fold (metallic) or Crush (digital grain) still plays it, but these two are not offered in the list.</p>
<p><b>Chorus</b> thickens and widens — the string machine; <b>Feedback</b> sends part of the chorus back into its delay lines for a stronger sweep. Mix is equal-power, so the level stays steady. <b>Phaser</b> and <b>Flanger</b> sweep notches through the sound; Feedback makes them sharper.</p>
<p><b>Delay</b> is half of the Berlin School sound. Sync it to a <b>dotted eighth</b> and the repeats fall between the notes of a sixteenth sequence, so one line sounds like two. <b>Feedback</b> number of repeats, <b>Ping</b> lets them jump between left and right, <b>Damp</b> darker repeats, <b>Tone</b> a low-pass on the echoes (20000 Hz = off), <b>Right</b> gives the right side its own time: the same as the left, twice as long, or a note value of its own. Tab <b>1</b> is this echo; tabs <b>2</b> and <b>3</b> add two single echoes at a share of its time, each with level and pan. A lit dot marks a tab whose echo can be heard. <b>Feed</b> chooses where the delay takes its signal: 0 % after chorus, phaser and flanger, 100 % before the chorus. The direct sound always stays; <b>Mix</b> is the level of the first echo, and Feedback may go up to 100 %.</p>
<p><b>Effect presets.</b> Distortion, Compressor, Chorus, Phaser, Flanger, Delay and Reverb have a <b>Preset</b> box in the head line of their group; the group does not have to be open. <b>Save…</b> at the end of the box keeps the settings of that effect under your own name, for every project; choose an own preset and <b>Delete…</b> removes it. The Preset boxes of the <b>VCF</b>, the <b>envelopes</b> and the <b>LFO curve</b> work the same way. A preset sets all controls of the effect except <b>Mix</b> and switches it on; a Mix of 0 is raised so that the effect can be heard. Turn any of those controls and the box reads Preset again.</p>
<p><b>Tape delay.</b> <b>Wow</b> and <b>Flutter</b> wobble the read position of the delay like a tape transport, <b>Saturation</b> runs every repeat through a soft tape stage. All of them act only while the delay is on and its Mix is above 0; at 0 the delay is unchanged.</p>
<p><b>Reverb</b>: <b>Mix</b> and <b>Size</b> on top, next to <b>Freeze</b>, which holds what is in the hall as a standing pad while you play over it. <b>Tone</b>: <b>Low Cut</b> keeps bass and drones out of the hall, <b>High Cut</b> takes the highs out before they get in, <b>Damp</b> makes the tail darker as it dies away. <b>Space</b>: <b>Pre-Delay</b> (keeps the attack clear), <b>Width</b>, and <b>Mod</b>, which lets the reflections sway, soft and alive; <b>Rate</b> appears once Mod is up. The picture above shows the tail: the area is all of it, the line its highs.</p>
<p><b>EQ</b> shapes the finished sound: The curve shows what it does: drag its point across for <b>Freq</b> and up or down for <b>Boost</b>, turn the mouse wheel on it for <b>Q</b>. <b>Boost</b> raises or cuts a band at <b>Freq</b>, <b>Q</b> sets how wide it is. <b>Tone</b> is off in the middle; to the left it takes the highs away, to the right the lows. With Level at 0 dB and Tone off the sound is untouched.</p>`);

section('Make your own sounds', `
<p>Load any patch that is close, change it step by step and listen with the sequence running. <b>Random</b> on the Engine tab rolls a new sound in the category of the selected one, <b>&#8630;</b> goes back. Save the result with <b>Save Sound</b> next to the sound list at the top right.</p>
<p><b>A sequencer voice</b></p>
<ol>
<li>Two Saws, Detune about 7 ct, Mono on.</li>
<li>VCF LP24, Cutoff low (around 600–1000 Hz), some Reso, Drive above 1.</li>
<li>Filter envelope: short Attack, Decay of a few hundred ms, low Sustain, Amount around +12.</li>
<li>Amp envelope: quick Attack, medium Decay, Release short.</li>
<li>Delay on the dotted eighth, a little Reverb.</li>
<li>While it plays, move Cutoff slowly. That is the performance.</li>
</ol>
<p><b>A floating pad</b></p>
<ol>
<li>Mono off, two Saws or Wavetable, Unison 3–5 with Spread high.</li>
<li>Amp envelope: Attack and Release of one second or more.</li>
<li>Soft lowpass; LFO very slow, Free, on Cutoff.</li>
<li>Chorus, large Reverb.</li>
</ol>
<p><b>A bass</b>: one Saw or Square, Mono, low Cutoff, short filter Decay, hardly any Reverb.</p>
<p><b>Wind and surf</b>: oscillator levels down, Pink noise, resonant filter, slow Sample &amp; Hold or drawn LFO on Cutoff.</p>`);

section('Sound library', `
<p>The <b>Sounds</b> tab holds the factory patches and your own. Search by name, filter by category, <b>Mono</b> or <b>Poly</b>, sort by brightness, attack or release. A click loads and plays the sound; your sequence is not changed.</p>
<p>The star adds a sound to <b>★ Favourites</b>. Your own sounds appear under <b>User</b>; right-click one to rename or delete it.</p>`);

section('Export, drag to DAW &amp; projects', `
<p><b>File ▾</b> exports MIDI: <b>Export Block</b> (the open block), <b>Export Song</b> (the arrangement), <b>Export All Blocks</b> (one file each, your name as prefix), <b>Export Evolution</b> (the chain). Slides are not part of MIDI; velocity ramps are.</p>
<p><b>Drag and drop.</b> Drag a block from the block line, or clips from the timeline, out of the plugin window into your DAW. Keep the button held until you are over the target.</p>
<p><b>Projects.</b> <b>Save Project</b> and <b>Load Project</b> store blocks, arrangement and settings in a .json file; <b>New Project</b> starts fresh.</p>
<p><b>Synth1 banks.</b> <b>Sounds ▸ Import Bank…</b> reads a zip (one bank) or .sy1 files. They appear under <b>User</b>, one chip per bank, next to the sounds you saved yourself. They come close to the originals, not exactly; arpeggios are missing. <b>Save…</b> keeps one as your own sound. A <b>*</b> in the menu bar means unsaved changes. Your DAW project also keeps the plugin state.</p>`);

section('Options', `
<p><b>UI Scale</b> 75–200 %; you can also drag the window, it keeps 16:9.</p>
<p><b>Confirmations</b>: one switch per question (green = ask). <b>Don't show again</b> in a dialog switches it off once you confirm.</p>
<p><b>Developer tools</b>: right-click Inspect in the web view, for debugging.</p>`);

section('Shortcuts &amp; controls', `
<p><b>?</b> or <b>F1</b> shows the keys of the current tab. Keys do nothing while a field or slider has the focus — click into the grid first.</p>
<p><b>Knobs</b>: drag up or right (<b>Shift</b> fine), wheel one step (<b>Shift</b> ten), <b>Ctrl</b> or <b>Shift+click</b> default, double-click to type a value.</p>
<div id="howtoKeys"></div>`);

section('Troubleshooting', `
<p><b>No sound.</b> Is <b>Mute</b> on? Is the volume up? Is the plugin loaded as an instrument and routed to a mixer track? In the Song tab: are there clips on the timeline?</p>
<p><b>Knobs change nothing.</b> The block is locked after a hand edit — click the 🔒.</p>
<p><b>A block follows another one.</b> It is derived (↳). Press <b>Unlink</b>.</p>
<p><b>A sound change is not heard.</b> Many settings wait for the next note.</p>
<p><b>The DAW plays something else than expected.</b> It plays the block or the song depending on the tab you used last.</p>
<p><b>Empty window.</b> The interface needs the Microsoft Edge WebView2 Runtime.</p>`);

howtoSet('howtoContent',
  `<div class="howto-head"><img class="howto-logo" src="logo.png" alt="BSSGroover"><div id="howtoVersion"></div><div>Copyright &copy; 2026 by Reiner Prokein · MIT License</div></div>` + S.join(''));

// The plugin reports its version; a plain browser shows none. Versions before 1.0 are betas.
if (typeof hostBridge !== 'undefined' && typeof hostBridge.on === 'function') {
  hostBridge.on('pluginInfo', (p) => {
    const el = document.getElementById('howtoVersion');
    if (el && p && p.version) el.textContent = 'Version ' + p.version + (String(p.version).startsWith('0.') ? ' beta' : '');
  });
}
})();
