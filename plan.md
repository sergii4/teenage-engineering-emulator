# EP–133 K.O.II emulator — MVP plan

Scope: tutorial-first MVP. No full-surface emulator yet.

## Deliverable
Single-page static site (plain HTML/CSS/JS, ES modules, zero dependencies, no build step).
Dark aesthetic like RoverKit. Mirrors RoverKit's shape: tutorial panel left, simulator right.
Deployable to Vercel as a static site (free Hobby plan, no purchase needed).
Better simpler than clever: no bundler, no framework, no node_modules, nothing to break.

## Emulator (simulator)
- Stylized K.O.II face: pads (9), knobs (X/Y), fader, screen, buttons (MAIN, SOUND, KEYS, FX, SAMPLE, TIMING, RECORD, PLAY, SHIFT, +/-, GROUPS A/B/C/D)
- Real step sequencer: pattern length (1 bar default, record+plus grows it), step position, note interval (1/16 default)
- Web Audio playback: synthesized drums/bass/melody samples (no real audio files)
- Record/play with count-in; live-record and step-sequence modes (tutorial 7.1 and 7.2 paths)
- Sound mode: load sample onto pad (scroll with +/-), groups A/B/C/D
- FX: master FX per group (delay/reverb/distortion/chorus/filter/compressor) with fader + +/- to switch
- Punch-in FX: PLAY + hold FX + pads
- Commit: SHIFT + MAIN saves scene
- Keys mode: play sound across pads like a keyboard
- Simulated sampling: SAMPLE mode, pad flashes, generated sample recorded, playable again
- Free play mode: same controls, no tutorial validation

## Tutorial (interactive, not passive)
- The 7.1 "make a beat from scratch" flow as 16 steps (new project → load sounds → groups → main → record drums → pattern length → bassline → melody → sample → FX → punch-in → commit)
- Each step validates the actual action on the emulator (pad press, record, commit) before advancing
- 7.2 "sequencing a beat from scratch" as a second guided path (step sequence instead of live record)
- Step checklist panel mirrors the tutorial; current step highlights the relevant control(s) on the face (like RoverKit's program-flow panel)
- RoverKit-style: Live/Auto mode, Back/Next/Steps, reset

## Not in MVP (deferred)
Trim/envelope/time/midi/mute group, chop, note repeat, timing correct, loop, sidechain,
song mode, song scene chaining, MIDI I/O, real mic recording, real USB audio, song mode scenes,
full FX list (only master FX basics), metronome, velocity, scale change.

## Calls I'm making (veto if wrong)
1. Audio: synthesized Web Audio, no real files, no mic.
2. Stack: plain static site, zero dependencies, no build step.
3. Tutorial: 7.1 as the primary guided path, 7.2 as a second path; both live in the same app.
4. "Mirrors tutorial schematically": a step checklist + highlighted controls per step.
5. No real mic/MIDI/USB for MVP.
6. Not a git repo yet — will `git init` and make an initial commit once approved.

## Verify
- Tutorial steps validate and advance only on the correct action
- Playback is audible and follows the sequencer
- Commit creates a new scene; punch-in works; free play works without validation
- Open in browser; `npx serve` or any static server locally; deploy to Vercel (free Hobby plan)
