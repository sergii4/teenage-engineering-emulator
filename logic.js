// Pure logic — no DOM, no audio. Testable in node.

export const DRUM_SAMPLES = ['kick', 'snare', 'hat', 'clap', 'tom', 'rim', 'perc', 'shaker'];
export const BASS_SAMPLES = ['sub', 'pluck', 'growl', 'pulse', '808'];
export const MELODY_SAMPLES = ['lead', 'pluck', 'pad', 'bell', 'arp', 'flute'];
export const SCALE = [60, 62, 64, 65, 67, 69, 71, 72, 74, 76, 77, 79]; // C4..G5
export const INTERVALS = ['1/8', '1/8T', '1/16', '1/16T', '1/32'];
export const FX_TYPES = ['delay', 'reverb', 'distortion', 'chorus', 'filter', 'compressor'];
export const CAT_BY_GROUP = { A: 'drums', B: 'bass', C: 'melody', D: 'sample' };
export const CATALOG = { drums: DRUM_SAMPLES, bass: BASS_SAMPLES, melody: MELODY_SAMPLES, sample: ['voice'] };
export const BPM = 120;

export function createState() {
  return {
    mode: 'main',
    project: 6,
    groups: { A: Array(12).fill(null), B: Array(12).fill(null), C: Array(12).fill(null), D: Array(12).fill(null) },
    currentGroup: 'A',
    currentPad: 0,
    patternSteps: 16,
    currentStep: 0,
    playing: false,
    armed: false,
    scene: [],
    scenes: [],
    intervalIdx: 2,
    fx: { A: { type: 'delay', amt: 0 }, B: { type: 'delay', amt: 0 }, C: { type: 'delay', amt: 0 }, D: { type: 'delay', amt: 0 } },
    punchIn: false,
    shift: false,
    recordHeld: false,
    fxHeld: false,
    flags: {},
    path: '7.1',
    stepIdx: 0,
  };
}

export function countSamples(groups, group, cat) {
  return groups[group].filter((p) => p && p.cat === cat).length;
}

export function stepNotes(scenes, scene, step) {
  const out = [];
  for (const s of [...scenes, scene]) for (const n of s) if (n.step === step) out.push(n);
  return out;
}

export function commitScene(state) {
  if (state.scene.length === 0) return false;
  state.scenes.push([...state.scene]);
  state.scene = [];
  state.flags.committed = true;
  return true;
}

export function navigateStep(state, delta) {
  const max = state.patternSteps;
  state.currentStep = (state.currentStep + delta + max) % max;
  state.flags.navigated = true;
}

export function increasePattern(state) {
  state.patternSteps = state.patternSteps >= 64 ? 16 : state.patternSteps * 2;
  state.flags.patternIncreased = true;
}

export function cycleFx(state, delta) {
  const fx = state.fx[state.currentGroup];
  const i = FX_TYPES.indexOf(fx.type);
  fx.type = FX_TYPES[(i + delta + FX_TYPES.length) % FX_TYPES.length];
}

export function scrollSample(state, delta) {
  const group = state.currentGroup;
  const cat = CAT_BY_GROUP[group];
  if (cat === 'sample') return false;
  const catalog = CATALOG[cat];
  const pad = state.groups[group][state.currentPad];
  const cur = pad ? catalog.indexOf(pad.sample) : -1;
  const next = (cur + delta + catalog.length) % catalog.length;
  state.groups[group][state.currentPad] = { cat, sample: catalog[next] };
  return true;
}

export function changeInterval(state, delta) {
  const max = INTERVALS.length;
  state.intervalIdx = (state.intervalIdx + delta + max) % max;
  state.flags.intervalChanged = true;
}

export function recordSample(state, padIdx, duration) {
  if (duration < 400) return false;
  state.groups[state.currentGroup][padIdx] = { cat: 'sample', sample: 'voice' };
  state.flags.sampleRecorded = true;
  state.flags.playedSample = true;
  return true;
}

export function stepOne(state) {
  state.currentStep = 0;
  state.flags.stepOne = true;
}

export const TUTORIALS = {
  '7.1': [
    { id: 'new-project', title: 'New project', controls: ['main', 'pad-6', 'pad-7', 'pad-8', 'pad-9', 'pad-10', 'pad-11', 'pad-12'],
      hint: 'Hold MAIN and press a pad (6–9) to select an empty project.',
      check: (s) => s.project >= 6 },
    { id: 'load-sounds', title: 'Load some sounds', controls: ['sound', 'group-a', 'minus', 'plus'],
      hint: 'Press SOUND, select group A, then use − and + to fill pads 1–4 with drum sounds.',
      check: (s) => countSamples(s.groups, 'A', 'drums') >= 4 },
    { id: 'groups', title: 'Organize groups', controls: ['group-a', 'group-b', 'group-c', 'group-d'],
      hint: 'Keep A = drums, B = bass, C = melody, D = empty.',
      check: (s) => countSamples(s.groups, 'A', 'drums') >= 3 && countSamples(s.groups, 'B', 'bass') >= 1 && countSamples(s.groups, 'C', 'melody') >= 1 && s.groups.D.every((p) => !p) },
    { id: 'main', title: 'Main mode', controls: ['main'],
      hint: 'Press MAIN to go to main mode.',
      check: (s) => s.mode === 'main' },
    { id: 'record-beat', title: 'Record a beat', controls: ['record', 'play', 'shift', 'main'],
      hint: 'Tap RECORD, then PLAY. Hear the count-in and hit the drum pads. Press PLAY to stop, then SHIFT + MAIN to commit.',
      check: (s) => s.scenes.length >= 1 },
    { id: 'pattern-length', title: 'Pattern length', controls: ['record', 'plus'],
      hint: 'Hold RECORD and press + to lengthen the pattern.',
      check: (s) => !!s.flags.patternIncreased },
    { id: 'add-bassline', title: 'Add a bassline', controls: ['group-b', 'keys'],
      hint: 'Press group B, select a bass sound, then press KEYS.',
      check: (s) => s.mode === 'keys' && s.currentGroup === 'B' && countSamples(s.groups, 'B', 'bass') >= 1 },
    { id: 'record-bassline', title: 'Record the bassline', controls: ['play', 'record', 'shift', 'main'],
      hint: 'Press PLAY to hear the beat. Pause, then RECORD + PLAY to record the bassline. SHIFT + MAIN to commit.',
      check: (s) => s.scenes.length >= 2 },
    { id: 'add-melody', title: 'Add a melody', controls: ['group-c', 'keys'],
      hint: 'Press group C, select a melody sound, then press KEYS.',
      check: (s) => s.mode === 'keys' && s.currentGroup === 'C' && countSamples(s.groups, 'C', 'melody') >= 1 },
    { id: 'record-melody', title: 'Record the melody', controls: ['play', 'record', 'shift', 'main'],
      hint: 'Press PLAY, pause, then RECORD + PLAY to record the melody. SHIFT + MAIN to commit.',
      check: (s) => s.scenes.length >= 3 },
    { id: 'sample-mode', title: 'Sample mode', controls: ['group-d', 'sample'],
      hint: 'Press group D, then press SAMPLE.',
      check: (s) => s.mode === 'sample' && s.currentGroup === 'D' },
    { id: 'record-sample', title: 'Record a sample', controls: ['pad-1', 'pad-2', 'pad-3', 'pad-4', 'pad-5', 'pad-6', 'pad-7', 'pad-8', 'pad-9', 'pad-10', 'pad-11', 'pad-12'],
      hint: 'Press and hold a pad in SAMPLE mode, then release. Press the pad again to hear it.',
      check: (s) => s.groups.D.some((p) => p && p.cat === 'sample') },
    { id: 'add-to-beat', title: 'Add the sample to the beat', controls: ['main'],
      hint: 'Press MAIN, then play the sample over the beat.',
      check: (s) => s.mode === 'main' && !!s.flags.playedSample },
    { id: 'fx', title: 'Add FX', controls: ['fx', 'fader', 'minus', 'plus'],
      hint: 'Press FX. Turn the fader up and use − and + to switch the FX type.',
      check: (s) => s.mode === 'fx' && Object.values(s.fx).some((f) => f.amt > 0) },
    { id: 'punch-in', title: 'Punch-in FX', controls: ['play', 'fx', 'pad-1'],
      hint: 'Press PLAY, hold FX, and press the pads.',
      check: (s) => !!s.flags.punchIn },
    { id: 'commit', title: 'Commit your beat', controls: ['shift', 'main'],
      hint: 'Press SHIFT + MAIN to commit your beat.',
      check: (s) => s.scenes.length >= 4 },
  ],
  '7.2': [
    { id: 'new-project', title: 'New project', controls: ['main', 'pad-6', 'pad-7', 'pad-8', 'pad-9', 'pad-10', 'pad-11', 'pad-12'],
      hint: 'Hold MAIN and press a pad (6–9).',
      check: (s) => s.project >= 6 },
    { id: 'load-sounds', title: 'Load some sounds', controls: ['sound', 'group-a', 'minus', 'plus'],
      hint: 'Press SOUND, select group A, use − and + to fill pads 1–4.',
      check: (s) => countSamples(s.groups, 'A', 'drums') >= 4 },
    { id: 'main', title: 'Main mode', controls: ['main'],
      hint: 'Press MAIN.',
      check: (s) => s.mode === 'main' },
    { id: 'step-one', title: 'Go to step 1', controls: ['shift', 'minus'],
      hint: 'Hold SHIFT and press − until the screen shows 1.1.1.',
      check: (s) => !!s.flags.stepOne },
    { id: 'record-to-step', title: 'Record to a step', controls: ['record', 'pad-1', 'pad-2', 'pad-3', 'pad-4'],
      hint: 'Hold RECORD and press a drum pad to record it to the current step.',
      check: (s) => !!s.flags.stepSequenced },
    { id: 'navigate', title: 'Navigate the pattern', controls: ['minus', 'plus'],
      hint: 'Press − and + to move through the pattern.',
      check: (s) => !!s.flags.navigated },
    { id: 'drums', title: 'Add some drums', controls: ['record', 'pad-1', 'pad-2', 'pad-3', 'pad-4'],
      hint: 'Add a kick on 1.1.1, 1.2.1, 1.3.1 and 1.4.1, then a snare on 1.2.1 and 1.4.1.',
      check: (s) => [...s.scenes, s.scene].flat().length >= 5 },
    { id: 'interval', title: 'Change the note interval', controls: ['timing', 'knob-x'],
      hint: 'Press TIMING and turn the X knob to change the note interval.',
      check: (s) => !!s.flags.intervalChanged },
  ],
};
