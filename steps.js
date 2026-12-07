// 7.1 — "make a beat from scratch" (official guide order)
import { countSamples } from './logic.js';

// all twelve pad ids, for steps that accept any pad
const PADS = Array.from({ length: 12 }, (_, i) => `pad-${i + 1}`);

export function recordBeatCue(state) {
  if (state.mode !== 'main') return { hint: 'Press MAIN to return to the pattern.', controls: ['main'] };
  if (state.currentGroup !== 'A') return { hint: 'Press A to select the drum group.', controls: ['group-a'] };
  if (state.countingIn) return { hint: 'Wait for four clicks.', controls: [] };
  if (state.playing) {
    if (!state.armed) return { hint: 'Press PLAY to stop playback.', controls: ['play'] };
    const pads = state.groups.A.flatMap((pad, i) => pad ? [`pad-${i + 1}`] : []);
    return { hint: 'Play drum pads. Press PLAY when done.', controls: [...pads, 'play'] };
  }
  if (state.armed) return { hint: 'Press PLAY.', controls: ['play'] };
  if (state.scene.length) {
    return state.shiftLatched
      ? { hint: 'Press MAIN to save. Press SHIFT to cancel.', controls: ['main', 'shift'] }
      : { hint: 'Press SHIFT to prepare to save.', controls: ['shift'] };
  }
  return { hint: 'Press RECORD.', controls: ['record'] };
}

export const STEPS_71 = [
  { id: 'new-project', title: 'New project', controls: ['main', 'pad-6', 'pad-7', 'pad-8', 'pad-9'],
    hint: 'Press MAIN, then pad 6–9 within 3 seconds.',
    official: 'Hold (main) and one of the pads (1-9) to select an empty project. (On a single pointer: press MAIN, then press pad 6–9 within 3 seconds.)',
    check: (s) => s.projectSelected },
  { id: 'load-sounds', title: 'Load some sounds', controls: ['sound', 'group-a', 'minus', 'plus', ...PADS],
    hint: 'Press SOUND, then A. Press a pad, then − or + to load a drum sound.',
    official: 'Press (sound) to go to sound mode, then select group A and one of the pads. Use (minus) and (plus) to scroll through the available sounds.',
    check: (s) => countSamples(s.groups, 'A', 'drums') >= 1 },
  { id: 'groups', title: 'Organize groups', controls: ['sound', 'group-a', 'group-b', 'group-c', 'plus', ...PADS],
    hint: 'Press SOUND. For each sound, press a pad, then +. Load three A pads (drums), one B pad (bass), one C pad (melody). Keep D empty.',
    official: 'Group A for drums. Group B for bass. Group C for melodies. Group D for loops and samples.',
    check: (s) => countSamples(s.groups, 'A', 'drums') >= 3 && countSamples(s.groups, 'B', 'bass') >= 1 && countSamples(s.groups, 'C', 'melody') >= 1 && s.groups.D.every((p) => !p) },
  { id: 'main', title: 'Main mode', controls: ['main'],
    hint: 'Press MAIN to return to the pattern.',
    official: 'Press (MAIN) to go to the main mode.',
    check: (s) => s.mode === 'main' },
  { id: 'record-beat', title: 'Record a beat', controls: ['record', 'play', 'shift', 'main', ...PADS],
    hint: 'Press RECORD, then PLAY. After four clicks, play drum pads. Press PLAY to stop. Hold SHIFT and press MAIN to save.',
    official: 'Press (record) then (play) to start recording. Once you are done press (play) to stop the beat. Once you have finished recording drums press (shift) and (main) to commit it.',
    check: (s) => s.scenes.length >= 1 },
  { id: 'pattern-length', title: 'Pattern length', controls: ['record', 'plus'],
    hint: 'Press RECORD, then + to double the pattern length. You can also hold RECORD while you press +.',
    official: 'By default new patterns on K.O.II will be set to 1 bar (ln.1). If you want a longer pattern just hold (record) then press (plus).',
    check: (s) => !!s.flags.patternIncreased },
  { id: 'add-bassline', title: 'Add a bassline', controls: ['sound', 'group-b', 'keys', 'minus', 'plus', ...PADS],
    hint: 'Press SOUND, then B. Press a pad, then − or + to choose bass. Press KEYS to play notes.',
    official: 'Press group B to play some bass sounds. Select one that you like then press (keys) to play that sound across the pads like a keyboard!',
    check: (s) => s.mode === 'keys' && s.currentGroup === 'B' && countSamples(s.groups, 'B', 'bass') >= 1 },
  { id: 'record-bassline', title: 'Record the bassline', controls: ['play', 'record', 'shift', 'main', ...PADS],
    hint: 'Press RECORD, then PLAY. After four clicks, play bass pads. Press PLAY to stop. Hold SHIFT and press MAIN to save.',
    official: 'Press (play) to hear your beat and practice over it with your bassline. Press (record) and (play) to record it in. Once you have finished recording a bassline press (shift) and (main) to commit it.',
    check: (s) => s.scenes.length >= 2 },
  { id: 'add-melody', title: 'Add a melody', controls: ['sound', 'group-c', 'keys', 'minus', 'plus', ...PADS],
    hint: 'Press SOUND, then C. Press a pad, then − or + to choose a melody sound. Press KEYS to play notes.',
    official: 'Press group C to play some melodic sounds. Select one that you like then press (keys) to play that sound across the pads like a keyboard!',
    check: (s) => s.mode === 'keys' && s.currentGroup === 'C' && countSamples(s.groups, 'C', 'melody') >= 1 },
  { id: 'record-melody', title: 'Record the melody', controls: ['play', 'record', 'shift', 'main', ...PADS],
    hint: 'Press RECORD, then PLAY. After four clicks, play melody pads. Press PLAY to stop. Hold SHIFT and press MAIN to save.',
    official: 'Press (play) to hear your beat and practice over it with your melody. Press (record) and (play) to record it in. Once you have finished recording a melody press (shift) and (main) to commit it.',
    check: (s) => s.scenes.length >= 3 },
  { id: 'sample-mode', title: 'Sample mode', controls: ['group-d', 'sample'],
    hint: 'Press D, then SAMPLE.',
    official: 'Press group D then hit (SAMPLE) to enter sample mode!',
    check: (s) => s.mode === 'sample' && s.currentGroup === 'D' },
  { id: 'record-sample', title: 'Record a sample', controls: [...PADS],
    hint: 'Hold an empty pad for half a second to record a generated sample. Release to stop.',
    official: 'The pads will flash to let you know that they can be sampled to. Press one and sing, shout or rock out into the mic or line in! As soon as you let go it will stop sampling.',
    check: (s) => s.groups.D.some((p) => p && p.cat === 'sample') },
  { id: 'add-to-beat', title: 'Add the sample to the beat', controls: ['main', ...PADS],
    hint: 'Press MAIN, then press the pad you sampled to hear it.',
    official: 'Press (main) to go back to main mode and add the sample into your beat.',
    check: (s) => s.mode === 'main' && !!s.flags.playedSample },
  { id: 'fx', title: 'Add FX', controls: ['fx', 'fader', 'minus', 'plus'],
    hint: 'Press FX. Move the fader up to add an effect. Use − or + to change the effect.',
    official: 'Press (fx) to open the fx menu. Here you can send each group to one master fx. Turn the fader up and use (minus) and (plus) to switch between the available fx.',
    check: (s) => s.mode === 'fx' && Object.values(s.fx).some((f) => f.amt > 0) },
  { id: 'punch-in', title: 'Punch-in FX', controls: ['play', 'fx', ...PADS],
    hint: 'Press PLAY. Hold FX and press a pad to apply a punch-in effect. Release FX to stop the effect.',
    official: 'Now press (play), hold down (FX) and press the pads.',
    check: (s) => !!s.flags.punchIn },
  { id: 'commit', title: 'Commit your beat', controls: ['shift', 'main'],
    hint: 'Hold SHIFT and press MAIN to save the beat as a new scene.',
    official: 'Press (shift) and (main) to commit your beat. This will save the current patterns as a scene and create a new scene!',
    check: (s) => s.scenes.length >= 4 },
];

// 7.2 — "sequencing a beat from scratch" (official guide order)
export const STEPS_72 = [
  { id: 'new-project', title: 'New project', controls: ['main', 'pad-6', 'pad-7', 'pad-8', 'pad-9'],
    hint: 'Press MAIN, then pad 6–9 within 3 seconds.',
    check: (s) => s.projectSelected },
  { id: 'load-sounds', title: 'Load some sounds', controls: ['sound', 'group-a', 'minus', 'plus', ...PADS],
    hint: 'Press SOUND, then A. Press a pad, then − or + to load a drum sound.',
    check: (s) => countSamples(s.groups, 'A', 'drums') >= 1 },
  { id: 'main', title: 'Main mode', controls: ['main'],
    hint: 'Press MAIN to return to the pattern.',
    check: (s) => s.mode === 'main' },
  { id: 'step-one', title: 'Go to step 1', controls: ['shift', 'minus'],
    hint: 'Hold SHIFT and press − to return to step 1.',
    check: (s) => !!s.flags.stepOne },
  { id: 'record-to-step', title: 'Record to a step', controls: ['record', ...PADS],
    hint: 'Hold RECORD and press a loaded drum pad to add its sound to this step. Release RECORD.',
    check: (s) => !!s.flags.stepSequenced },
  { id: 'navigate', title: 'Navigate the pattern', controls: ['minus', 'plus'],
    hint: 'Press − to move back one step. Press + to move forward.',
    check: (s) => !!s.flags.navigated },
  { id: 'drums', title: 'Add some drums', controls: ['record', 'plus', ...PADS],
    hint: 'Use + to move. Hold RECORD and press a drum pad. Add kick on 1.1.1, 1.2.1, 1.3.1, 1.4.1; snare on 1.2.1 and 1.4.1.',
    check: (s) => [...s.scenes, s.scene].flat().length >= 5 },
  { id: 'interval', title: 'Change the note interval', controls: ['timing', 'x-knob'],
    hint: 'Press TIMING. Turn X to change the note interval.',
    check: (s) => !!s.flags.intervalChanged },
];
