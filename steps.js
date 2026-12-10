// 7.1 — "make a beat from scratch" (official guide order)
import { countSamples, starterDrum } from './logic.js';

// all twelve pad ids, for steps that accept any pad
const PADS = Array.from({ length: 12 }, (_, i) => `pad-${i + 1}`);
const isPartNote = (note, group) => note.group === group && (group === 'A' || Number.isInteger(note.midi));
const hasCommittedPart = (state, group, category) => state.scenes.some(scene =>
  scene.some(note => isPartNote(note, group) && note.cat === category));

export function recordBeatCue(state, group = 'A', label = 'drum') {
  if (state.currentGroup !== group) return { hint: `Press ${group} to select the ${label} group.`, controls: [`group-${group.toLowerCase()}`] };
  const mode = group === 'A' ? 'main' : 'keys';
  if (state.mode !== mode) return { hint: mode === 'main' ? 'Press MAIN to return to the pattern.' : `Play this ${label} sound as notes across the pads: select KEYS.`, controls: [mode === 'main' ? 'main' : 'keys'] };
  if (state.countingIn) return { hint: 'Wait for four clicks.', controls: [] };
  if (state.playing) {
    if (!state.armed) return { hint: 'Press PLAY to stop playback.', controls: ['play'] };
    const pads = group === 'A' ? state.groups.A.flatMap((pad, i) => pad ? [`pad-${i + 1}`] : []) : PADS;
    const kit = group === 'A' && ['kick', 'snare', 'hat'].every(sample => state.groups.A.some(pad => pad?.sample === sample));
    return { hint: kit ? 'Play kick, snare and hi-hat pads for your rhythm. Press PLAY when done.' : `Play ${label} pads. Press PLAY when done.`, controls: [...pads, 'play'] };
  }
  if (state.armed) return { hint: 'Press PLAY.', controls: ['play'] };
  if (state.scene.some(note => isPartNote(note, group))) {
    return state.shiftLatched
      ? { hint: 'Keep this recording in the beat: select MAIN (COMMIT).', controls: ['main'] }
      : { hint: 'Keep this recording in the beat: select SHIFT, then MAIN (COMMIT).', controls: ['shift'] };
  }
  if (group !== 'A') return { hint: `Try ${label} notes on the pads. Select RECORD when ready.`, controls: [...PADS, 'record'] };
  return { hint: 'Press RECORD.', controls: ['record'] };
}

const PAD_ORDER = {
  A: [6, 7, 8, 3, 4, 5, 0, 1, 2, 9, 10, 11],
  B: [3, 4, 5, 6, 7, 8, 0, 1, 2, 9, 10, 11],
  C: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
  D: [9, 10, 11, 6, 7, 8, 3, 4, 5, 0, 1, 2],
};
const GROUP_LABEL = { A: 'drum', B: 'bass', C: 'melody', D: 'sample' };
const padName = index => index < 9 ? `pad ${index + 1}` : `the ${['.', '0', 'ENTER'][index - 9]} pad`;
const findPad = (state, group, predicate) => PAD_ORDER[group].find(index => predicate(state.groups[group][index], index)) ?? -1;
const selectGroupCue = group => ({ hint: `Press ${group} to select the ${GROUP_LABEL[group]} group.`, controls: [`group-${group.toLowerCase()}`] });

function loadSoundCue(state, group, needed, category) {
  if (!state.selectedGroups?.[group]) return selectGroupCue(group);
  if (countSamples(state.groups, group, category) >= needed) return null;
  if (state.currentGroup !== group) return selectGroupCue(group);
  if (state.mode !== 'sound') return { hint: `Group ${group}: press SOUND to load a sound.`, controls: ['sound'] };
  const sound = group === 'A' && state.path === '7.1' ? starterDrum(state) : GROUP_LABEL[group];
  const name = sound === 'hat' ? 'hi-hat' : sound;
  if (state.padSelected && !state.groups[group][state.currentPad]) {
    return { hint: `Group ${group}, ${padName(state.currentPad)}: choose a ${name} sound with +. You will hear it.`, controls: ['plus'] };
  }
  const pad = findPad(state, group, value => !value);
  return { hint: `Group ${group}: choose ${padName(pad)} for a ${name} sound. Tap a loaded pad to hear it.`, controls: [`pad-${pad + 1}`] };
}

const DRUM_PATTERN = [['kick', 0], ['kick', 4], ['kick', 8], ['kick', 12], ['snare', 4], ['snare', 12]];
const hasHit = (state, sample, step) => [...state.scenes.flat(), ...state.scene].some(note => note.group === 'A' && note.sample === sample && note.step === step);

function saveCue(state) {
  if (state.playing) return { hint: 'Press PLAY to stop playback.', controls: ['play'] };
  return state.shiftLatched
    ? { hint: 'Keep this scene in the beat: select MAIN (COMMIT).', controls: ['main'] }
    : { hint: 'Keep this scene in the beat: select SHIFT, then MAIN (COMMIT).', controls: ['shift'] };
}

function keysCue(state, group, category) {
  if (state.currentGroup !== group || !state.selectedGroups?.[group]) return selectGroupCue(group);
  const load = loadSoundCue(state, group, 1, category);
  if (load) return load;
  if (!state.padSelected || !state.groups[group][state.currentPad]) {
    const pad = findPad(state, group, value => value);
    return { hint: `Group ${group}: press ${padName(pad)} to select its sound.`, controls: [`pad-${pad + 1}`] };
  }
  return { hint: `Group ${group}: play this sound as notes across the pads. Select KEYS.`, controls: ['keys'] };
}

function drumSampleCue(state, sample) {
  if (state.currentGroup !== 'A' || !state.selectedGroups?.A) return selectGroupCue('A');
  if (state.groups.A.some(pad => pad?.sample === sample)) return null;
  if (state.mode !== 'sound') return { hint: `Group A: press SOUND to load a ${sample}.`, controls: ['sound'] };
  const other = sample === 'kick' ? 'snare' : 'kick';
  const protectedPad = state.groups.A.findIndex(pad => pad?.sample === other);
  if (state.padSelected && state.currentPad !== protectedPad) {
    return { hint: `Group A, ${padName(state.currentPad)}: press + until the screen shows #${sample}.`, controls: ['plus'] };
  }
  const empty = findPad(state, 'A', value => !value);
  const pad = empty >= 0 ? empty : findPad(state, 'A', (_, index) => index !== protectedPad);
  return { hint: `Group A: press ${padName(pad)} for the ${sample}.`, controls: [`pad-${pad + 1}`] };
}

function sequenceCue(state) {
  const setup = drumSampleCue(state, 'kick') || drumSampleCue(state, 'snare');
  if (setup) return setup;
  if (state.mode !== 'main') return { hint: 'Press MAIN to return to the pattern.', controls: ['main'] };
  if (state.currentGroup !== 'A') return { hint: 'Press A to select drums.', controls: ['group-a'] };
  const target = DRUM_PATTERN.find(([sample, step]) => !hasHit(state, sample, step));
  if (!target) return { hint: 'Drum pattern complete.', controls: [] };
  const [sample, step] = target;
  if (state.currentStep !== step) {
    if (state.armed) return { hint: 'Press RECORD to release it before moving.', controls: ['record'] };
    return { hint: `Press + until the screen shows 1.${Math.floor(step / 4) + 1}.1.`, controls: ['plus'] };
  }
  if (!state.armed && !state.recordHeld) return { hint: `Press RECORD to add the ${sample}.`, controls: ['record'] };
  const pad = findPad(state, 'A', value => value?.sample === sample);
  return { hint: `Group A: press ${padName(pad)} to add the ${sample}.`, controls: [`pad-${pad + 1}`] };
}

export function tutorialCue(state) {
  const steps = state.path === '7.1' ? STEPS_71 : state.path === '7.2' ? STEPS_72 : [];
  const step = steps[state.stepIdx];
  if (!step) return steps.length ? {
    hint: (state.playing ? 'Enjoy your beat! Select PLAY to stop, or download it.' : 'Congratulations! You can now play and download your beat.')
      + (state.exportStatus === 'error' ? ' Download failed. Please try again.' : ''),
    controls: ['play'],
  } : null;
  if (step.id === 'new-project') {
    return state.projectSelectArmed
      ? { hint: 'Press pad 6 to select project 6.', controls: ['pad-6'] }
      : { hint: 'Press MAIN to select a project.', controls: ['main'] };
  }
  if (step.id === 'load-sounds') return loadSoundCue(state, 'A', 1, 'drums')
    || { hint: 'Press MAIN to continue.', controls: ['main'] };
  if (step.id === 'groups') {
    const goals = { A: [3, 'drums'], B: [1, 'bass'], C: [1, 'melody'] };
    const goal = goals[state.currentGroup];
    if (goal && state.selectedGroups?.[state.currentGroup]
      && countSamples(state.groups, state.currentGroup, goal[1]) < goal[0]) {
      return loadSoundCue(state, state.currentGroup, goal[0], goal[1]);
    }
    const order = state.currentGroup === 'B' ? ['B', 'C', 'A']
      : state.currentGroup === 'C' ? ['C', 'A', 'B'] : ['A', 'B', 'C'];
    const next = order.map(group => loadSoundCue(state, group, ...goals[group])).find(Boolean)
      || { hint: 'Press MAIN to return to the pattern.', controls: ['main'] };
    return goal && state.selectedGroups?.[state.currentGroup]
      ? { ...next, hint: `Group ${state.currentGroup} is ready. ${next.hint}` } : next;
  }
  if (step.id === 'record-beat') return recordBeatCue(state);
  if (step.id === 'record-bassline') return recordBeatCue(state, 'B', 'bass');
  if (step.id === 'record-melody') return recordBeatCue(state, 'C', 'melody');
  if (step.id === 'pattern-length') return state.armed || state.recordHeld
    ? { hint: 'Press + to double the pattern length.', controls: ['plus'] }
    : { hint: 'Press RECORD to select pattern length.', controls: ['record'] };
  if (step.id === 'add-bassline') return keysCue(state, 'B', 'bass');
  if (step.id === 'add-melody') return keysCue(state, 'C', 'melody');
  if (step.id === 'sample-mode') return state.currentGroup !== 'D' || !state.selectedGroups?.D
    ? selectGroupCue('D')
    : { hint: 'Group D: select SAMPLE to record your own sound.', controls: ['sample'] };
  if (step.id === 'record-sample') {
    const pad = state.samplingPad ?? findPad(state, 'D', value => !value);
    if (state.sampleStatus === 'requesting') return { hint: 'Allow microphone access. Audio stays in this browser.', controls: [] };
    if (state.sampleStatus === 'stopping') return { hint: 'Preparing your recording. Please wait.', controls: [] };
    if (state.sampleStatus === 'error') return { hint: `${state.sampleError} Tap ${padName(pad)} to retry.`, controls: [`pad-${pad + 1}`] };
    return { hint: state.sampleStatus === 'recording' ? `Recording your microphone. Tap ${padName(pad)} to stop.` : `Group D: tap ${padName(pad)} to record your own sound.`, controls: [`pad-${pad + 1}`] };
  }
  if (step.id === 'add-to-beat') {
    if (state.currentGroup !== 'D') return { hint: 'Press D to select the sample group.', controls: ['group-d'] };
    if (!state.flags.playedSample) {
      const pad = findPad(state, 'D', value => value?.cat === 'sample');
      return { hint: `Your recording is ready. Tap ${padName(pad)} to hear it.`, controls: [`pad-${pad + 1}`] };
    }
    return { hint: 'Return to your beat: select MAIN.', controls: ['main'] };
  }
  if (step.id === 'fx') {
    if (state.currentGroup !== 'A') return { hint: 'Select A to add an effect to your drums.', controls: ['group-a'] };
    if (state.mode !== 'fx') return { hint: 'Press FX to select an effect.', controls: ['fx'] };
    if (!state.playing) return { hint: 'Press PLAY to hear the beat while you adjust the effect.', controls: ['play'] };
    const sound = { delay: 'echoes', reverb: 'space', distortion: 'grit', chorus: 'a wider sound', filter: 'tone changes', compressor: 'a more even level' }[state.fx.A.type];
    return state.flags.fxAuditioned
      ? { hint: `Listen for ${sound} on the drums. Move the fader to compare. Try +/− for other FX. Select MAIN when ready.`, controls: ['fader', 'minus', 'plus', 'main'] }
      : { hint: `Move the fader up to hear ${sound} on the drums.`, controls: ['fader'] };
  }
  if (step.id === 'punch-in') {
    if (state.currentGroup !== 'D') return { hint: 'Select D to add your recorded voice to the beat.', controls: ['group-d'] };
    if (!state.playing) return { hint: 'Press PLAY to hear the beat.', controls: ['play'] };
    if (!state.fxLatched && !state.fxHeld) return { hint: 'Press FX to select a punch-in effect.', controls: ['fx'] };
    const group = state.currentGroup;
    const pad = findPad(state, group, value => value);
    return { hint: `Group ${group}: press ${padName(pad)} for one effect hit.`, controls: [`pad-${pad + 1}`] };
  }
  if (step.id === 'commit') return saveCue(state);
  if (step.id === 'step-one') return state.shiftLatched || state.shift
    ? { hint: 'Press − to return to step 1.', controls: ['minus'] }
    : { hint: 'Press SHIFT to select step navigation.', controls: ['shift'] };
  if (step.id === 'record-to-step') {
    if (!state.armed && !state.recordHeld) return { hint: 'Press RECORD to select step recording.', controls: ['record'] };
    const pad = findPad(state, 'A', value => value);
    return { hint: `Group A: press ${padName(pad)} to add a drum hit.`, controls: [`pad-${pad + 1}`] };
  }
  if (step.id === 'navigate') return { hint: 'Press + to move forward one step.', controls: ['plus'] };
  if (step.id === 'drums') return sequenceCue(state);
  if (step.id === 'interval') return state.mode !== 'timing'
    ? { hint: 'Press TIMING to select the note interval.', controls: ['timing'] }
    : { hint: 'Turn X to change the note interval.', controls: ['x-knob'] };
  return step;
}

export const STEPS_71 = [
  { id: 'new-project', title: 'New project', controls: ['main', 'pad-6', 'pad-7', 'pad-8', 'pad-9'],
    hint: 'Press MAIN to select a project.',
    official: 'Hold (main) and one of the pads (1-9) to select an empty project.',
    check: (s) => s.projectSelected },
  { id: 'load-sounds', title: 'Load some sounds', controls: ['sound', 'group-a', 'minus', 'plus', ...PADS],
    hint: 'Press SOUND, then A. Press a pad, then − or + to load a drum sound.',
    official: 'Press (sound) to go to sound mode, then select group A and one of the pads. Use (minus) and (plus) to scroll through the available sounds.',
    check: (s) => !!s.selectedGroups?.A && countSamples(s.groups, 'A', 'drums') >= 1 },
  { id: 'groups', title: 'Organize groups', controls: ['sound', 'group-a', 'group-b', 'group-c', 'plus', ...PADS],
    hint: 'Press SOUND. For each sound, press a pad, then +. Load three A pads (drums), one B pad (bass), one C pad (melody). Keep D empty.',
    official: 'Group A for drums. Group B for bass. Group C for melodies. Group D for loops and samples.',
    check: (s) => ['A', 'B', 'C'].every(group => s.selectedGroups?.[group]) && countSamples(s.groups, 'A', 'drums') >= 3 && countSamples(s.groups, 'B', 'bass') >= 1 && countSamples(s.groups, 'C', 'melody') >= 1 },
  { id: 'main', title: 'Main mode', controls: ['main'],
    hint: 'Press MAIN to return to the pattern.',
    official: 'Press (MAIN) to go to the main mode.',
    check: (s) => s.mode === 'main' },
  { id: 'record-beat', title: 'Record a beat', controls: ['record', 'play', 'shift', 'main', ...PADS],
    hint: 'Press RECORD, then PLAY. After four clicks, play drum pads. Press PLAY to stop. Hold SHIFT and press MAIN to save.',
    official: 'Press (record) then (play) to start recording. Once you are done press (play) to stop the beat. Once you have finished recording drums press (shift) and (main) to commit it.',
    check: (s) => hasCommittedPart(s, 'A', 'drums') },
  { id: 'pattern-length', title: 'Pattern length', controls: ['record', 'plus'],
    hint: 'Press RECORD, then + to double the pattern length. You can also hold RECORD while you press +.',
    official: 'By default new patterns on K.O.II will be set to 1 bar (ln.1). If you want a longer pattern just hold (record) then press (plus).',
    check: (s) => !!s.flags.patternIncreased },
  { id: 'add-bassline', title: 'Add a bassline', controls: ['sound', 'group-b', 'keys', 'minus', 'plus', ...PADS],
    hint: 'Press SOUND, then B. Press a pad, then − or + to choose bass. Press KEYS to play notes.',
    official: 'Press group B to play some bass sounds. Select one that you like then press (keys) to play that sound across the pads like a keyboard!',
    check: (s) => s.mode === 'keys' && s.currentGroup === 'B' && s.keySample?.cat === 'bass' && countSamples(s.groups, 'B', 'bass') >= 1 },
  { id: 'record-bassline', title: 'Record the bassline', controls: ['play', 'record', 'shift', 'main', ...PADS],
    hint: 'Press RECORD, then PLAY. After four clicks, play bass pads. Press PLAY to stop. Hold SHIFT and press MAIN to save.',
    official: 'Press (play) to hear your beat and practice over it with your bassline. Press (record) and (play) to record it in. Once you have finished recording a bassline press (shift) and (main) to commit it.',
    check: (s) => hasCommittedPart(s, 'B', 'bass') },
  { id: 'add-melody', title: 'Add a melody', controls: ['sound', 'group-c', 'keys', 'minus', 'plus', ...PADS],
    hint: 'Press SOUND, then C. Press a pad, then − or + to choose a melody sound. Press KEYS to play notes.',
    official: 'Press group C to play some melodic sounds. Select one that you like then press (keys) to play that sound across the pads like a keyboard!',
    check: (s) => s.mode === 'keys' && s.currentGroup === 'C' && s.keySample?.cat === 'melody' && countSamples(s.groups, 'C', 'melody') >= 1 },
  { id: 'record-melody', title: 'Record the melody', controls: ['play', 'record', 'shift', 'main', ...PADS],
    hint: 'Press RECORD, then PLAY. After four clicks, play melody pads. Press PLAY to stop. Hold SHIFT and press MAIN to save.',
    official: 'Press (play) to hear your beat and practice over it with your melody. Press (record) and (play) to record it in. Once you have finished recording a melody press (shift) and (main) to commit it.',
    check: (s) => hasCommittedPart(s, 'C', 'melody') },
  { id: 'sample-mode', title: 'Sample mode', controls: ['group-d', 'sample'],
    hint: 'Press D, then SAMPLE.',
    official: 'Press group D then hit (SAMPLE) to enter sample mode!',
    check: (s) => s.mode === 'sample' && s.currentGroup === 'D' && !!s.selectedGroups?.D },
  { id: 'record-sample', title: 'Record a sample', controls: [...PADS],
    hint: 'Tap an empty pad to record your microphone. Tap again to stop.',
    official: 'The pads will flash to let you know that they can be sampled to. Press one and sing, shout or rock out into the mic or line in! As soon as you let go it will stop sampling.',
    check: (s) => s.groups.D.some((p) => p && p.cat === 'sample') },
  { id: 'add-to-beat', title: 'Add the sample to the beat', controls: ['main', ...PADS],
    hint: 'Press MAIN, then press the pad you sampled to hear it.',
    official: 'Press (main) to go back to main mode and add the sample into your beat.',
    check: (s) => s.mode === 'main' && !!s.flags.playedSample },
  { id: 'fx', title: 'Add FX', controls: ['group-a', 'fx', 'play', 'fader', 'minus', 'plus', 'main'],
    hint: 'Select A, then FX and PLAY. Listen while you move the fader. Select MAIN when ready.',
    official: 'Press (fx) to open the fx menu. Here you can send each group to one master fx. Turn the fader up and use (minus) and (plus) to switch between the available fx.',
    check: (s) => !!s.flags.fxAuditioned && s.mode === 'main' },
  { id: 'punch-in', title: 'Punch-in FX', controls: ['group-d', 'play', 'fx', ...PADS],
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
    hint: 'Press MAIN to select a project.',
    check: (s) => s.projectSelected },
  { id: 'load-sounds', title: 'Load some sounds', controls: ['sound', 'group-a', 'minus', 'plus', ...PADS],
    hint: 'Press SOUND, then A. Press a pad, then − or + to load a drum sound.',
    check: (s) => !!s.selectedGroups?.A && countSamples(s.groups, 'A', 'drums') >= 1 },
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
    check: (s) => DRUM_PATTERN.every(([sample, step]) => hasHit(s, sample, step)) },
  { id: 'interval', title: 'Change the note interval', controls: ['timing', 'x-knob'],
    hint: 'Press TIMING. Turn X to change the note interval.',
    check: (s) => !!s.flags.intervalChanged },
];
