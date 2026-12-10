// Pure logic — no DOM, no audio. Testable in node.

export const DRUM_SAMPLES = ['kick', 'snare', 'hat', 'clap', 'tom', 'rim', 'perc', 'shaker'];
export const BASS_SAMPLES = ['sub', 'pluck', 'growl', 'pulse', '808', 'reese', 'acid'];
export const MELODY_SAMPLES = ['piano', 'marimba', 'bell', 'flute', 'guitar', 'strings'];
export const SCALE = [60, 62, 64, 65, 67, 69, 71, 72, 74, 76, 77, 79]; // C4..G5
export const padMidi = (index, category) => SCALE[index] - (category === 'bass' ? 24 : 0);
export const INTERVALS = ['1/8', '1/8T', '1/16', '1/16T', '1/32'];
export const FX_TYPES = ['delay', 'reverb', 'distortion', 'chorus', 'filter', 'compressor'];
export const CAT_BY_GROUP = { A: 'drums', B: 'bass', C: 'melody', D: 'sample' };
export const CATALOG = { drums: DRUM_SAMPLES, bass: BASS_SAMPLES, melody: MELODY_SAMPLES, sample: ['voice'] };
export const BPM = 120;

export function createState() {
  return {
    mode: 'main',
    project: 6,
    projectSelected: false,
    projectSelectArmed: false,
    padSelected: false,
    selectedGroups: {},
    keySample: null,
    lastNote: null,
    samplingPad: null,
    sampleStatus: 'idle',
    sampleError: '',
    exportStatus: 'idle',
    fxLatched: false,
    faderActive: false,
    groups: { A: Array(12).fill(null), B: Array(12).fill(null), C: Array(12).fill(null), D: Array(12).fill(null) },
    currentGroup: 'A',
    currentPad: 0,
    patternSteps: 16,
    currentStep: 0,
    playing: false,
    countingIn: false,
    armed: false,
    shiftLatched: false,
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

export function starterDrum(state) {
  return ['kick', 'snare', 'hat'].find(sample => !state.groups.A.some(pad => pad?.sample === sample)) || 'kick';
}

export function scrollSample(state, delta) {
  const group = state.currentGroup;
  const cat = CAT_BY_GROUP[group];
  if (cat === 'sample') return false;
  const catalog = CATALOG[cat];
  const pad = state.groups[group][state.currentPad];
  const cur = pad ? catalog.indexOf(pad.sample) : -1;
  let next = (cur + delta + catalog.length) % catalog.length;
  if (!pad && group === 'A' && state.path === '7.1' && [1, 2].includes(state.stepIdx) && delta === 1) {
    next = catalog.indexOf(starterDrum(state));
  }
  state.groups[group][state.currentPad] = { cat, sample: catalog[next] };
  return true;
}

export function changeInterval(state, delta) {
  const max = INTERVALS.length;
  state.intervalIdx = (state.intervalIdx + delta + max) % max;
  state.flags.intervalChanged = true;
}

export function recordSample(state, padIdx, buffer) {
  if (!buffer || !Number.isFinite(buffer.duration) || buffer.duration <= 0 || !Number.isInteger(buffer.length) || buffer.length <= 0 || !Number.isInteger(buffer.numberOfChannels) || buffer.numberOfChannels <= 0 || typeof buffer.getChannelData !== 'function') return false;
  state.groups[state.currentGroup][padIdx] = { cat: 'sample', sample: 'voice', buffer };
  state.flags.sampleRecorded = true;
  state.flags.playedSample = false;
  return true;
}

export function stepOne(state) {
  state.currentStep = 0;
  state.flags.stepOne = true;
}


