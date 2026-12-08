// Tests for the pure logic — derived from the guide's described behavior.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createState, countSamples, stepNotes, commitScene, navigateStep, increasePattern,
  cycleFx, scrollSample, changeInterval, recordSample, stepOne,
  DRUM_SAMPLES, BASS_SAMPLES, MELODY_SAMPLES, INTERVALS, FX_TYPES,
} from '../logic.js';
import { TUTORIALS } from '../render.js';

// ---- helpers ----
function stateWith(overrides = {}) {
  const s = createState();
  Object.assign(s, overrides);
  return s;
}
function padsWith(group, cat, count, sample) {
  return Array.from({ length: 12 }, (_, i) => (i < count ? { cat, sample: sample || (cat === 'drums' ? DRUM_SAMPLES[i % DRUM_SAMPLES.length] : cat === 'bass' ? BASS_SAMPLES[i % BASS_SAMPLES.length] : MELODY_SAMPLES[i % MELODY_SAMPLES.length]) } : null));
}

// ---- createState ----
test('createState starts fresh: empty groups, project 6, main mode', () => {
  const s = createState();
  assert.equal(s.mode, 'main');
  assert.equal(s.project, 6);
  assert.deepEqual(s.groups.A, Array(12).fill(null));
  assert.deepEqual(s.scenes, []);
  assert.equal(s.scene.length, 0);
  assert.equal(s.patternSteps, 16);
  assert.equal(s.currentStep, 0);
});

// ---- countSamples ----
test('countSamples counts pads of a given category in a group', () => {
  const s = stateWith();
  s.groups.A = padsWith('A', 'drums', 4);
  assert.equal(countSamples(s.groups, 'A', 'drums'), 4);
  assert.equal(countSamples(s.groups, 'A', 'bass'), 0);
});

// ---- stepNotes ----
test('stepNotes finds notes at a step across scenes and current scene', () => {
  const s = stateWith();
  s.scenes = [[{ step: 3, group: 'A', pad: 0, sample: 'kick', cat: 'drums' }]];
  s.scene = [{ step: 3, group: 'A', pad: 1, sample: 'snare', cat: 'drums' }, { step: 4, group: 'A', pad: 2, sample: 'hat', cat: 'drums' }];
  assert.equal(stepNotes(s.scenes, s.scene, 3).length, 2);
  assert.equal(stepNotes(s.scenes, s.scene, 4).length, 1);
  assert.equal(stepNotes(s.scenes, s.scene, 5).length, 0);
});

// ---- commitScene ----
test('commitScene saves the current scene and clears it', () => {
  const s = stateWith();
  s.scene = [{ step: 0, group: 'A', pad: 0, sample: 'kick', cat: 'drums' }];
  assert.equal(commitScene(s), true);
  assert.equal(s.scenes.length, 1);
  assert.equal(s.scene.length, 0);
  assert.equal(s.flags.committed, true);
});

test('commitScene with an empty scene does nothing', () => {
  const s = stateWith();
  assert.equal(commitScene(s), false);
  assert.equal(s.scenes.length, 0);
});

// ---- navigateStep ----
test('navigateStep moves the step and wraps around', () => {
  const s = stateWith();
  navigateStep(s, 1);
  assert.equal(s.currentStep, 1);
  assert.equal(s.flags.navigated, true);
  s.currentStep = 0;
  navigateStep(s, -1);
  assert.equal(s.currentStep, 15); // wraps to last step
  s.currentStep = 15;
  navigateStep(s, 1);
  assert.equal(s.currentStep, 0); // wraps to first step
});

// ---- increasePattern ----
test('increasePattern grows 16 -> 32 -> 64 -> 16 and sets the flag', () => {
  const s = stateWith();
  increasePattern(s);
  assert.equal(s.patternSteps, 32);
  assert.equal(s.flags.patternIncreased, true);
  increasePattern(s);
  assert.equal(s.patternSteps, 64);
  increasePattern(s);
  assert.equal(s.patternSteps, 16);
});

// ---- cycleFx ----
test('cycleFx moves through fx types and wraps', () => {
  const s = stateWith();
  const start = s.fx.A.type;
  cycleFx(s, 1);
  assert.equal(s.fx.A.type, FX_TYPES[(FX_TYPES.indexOf(start) + 1) % FX_TYPES.length]);
  cycleFx(s, -1);
  assert.equal(s.fx.A.type, start);
});

// ---- scrollSample ----
test('scrollSample cycles the catalog on the current pad and sets the pad', () => {
  const s = stateWith();
  s.currentGroup = 'A';
  s.currentPad = 0;
  assert.equal(scrollSample(s, 1), true);
  assert.equal(s.groups.A[0].cat, 'drums');
  assert.equal(s.groups.A[0].sample, DRUM_SAMPLES[0]);
  scrollSample(s, 1);
  assert.equal(s.groups.A[0].sample, DRUM_SAMPLES[1]);
});

test('guided A setup starts with kick, snare, and hi-hat on pads 7, 8, and 9', () => {
  const state = stateWith({ path: '7.1', stepIdx: 2 });
  for (const index of [6, 7, 8]) {
    state.currentPad = index;
    scrollSample(state, 1);
  }
  assert.deepEqual(state.groups.A.slice(6, 9).map(pad => pad.sample), ['kick', 'snare', 'hat']);
  state.currentPad = 7;
  scrollSample(state, 1);
  assert.equal(state.groups.A[7].sample, 'hat', 'The user can still choose another sound');
  scrollSample(state, -1);
  assert.equal(state.groups.A[7].sample, 'snare');
});

test('free play keeps the normal drum catalog order', () => {
  const state = stateWith({ path: 'free', currentPad: 7 });
  scrollSample(state, 1);
  assert.equal(state.groups.A[7].sample, 'kick');
});

test('scrollSample in group D (samples) does nothing', () => {
  const s = stateWith();
  s.currentGroup = 'D';
  assert.equal(scrollSample(s, 1), false);
  assert.equal(s.groups.D[0], null);
});

// ---- changeInterval ----
test('changeInterval moves through intervals and wraps', () => {
  const s = stateWith();
  const start = s.intervalIdx;
  changeInterval(s, 1);
  assert.equal(s.intervalIdx, (start + 1) % INTERVALS.length);
  assert.equal(s.flags.intervalChanged, true);
  changeInterval(s, -1);
  assert.equal(s.intervalIdx, start);
});

// ---- recordSample ----
test('recordSample stores decoded microphone audio and sets flags', () => {
  const s = stateWith();
  s.currentGroup = 'D';
  const buffer = { duration: 0.5, length: 22050, numberOfChannels: 1, getChannelData: () => new Float32Array(22050) };
  assert.equal(recordSample(s, 0, buffer), true);
  assert.equal(s.groups.D[0].buffer, buffer);
  assert.equal(s.groups.D[0].cat, 'sample');
  assert.equal(s.flags.sampleRecorded, true);
  assert.equal(s.flags.playedSample, false);
});

test('recordSample rejects missing audio', () => {
  const s = stateWith();
  s.currentGroup = 'D';
  assert.equal(recordSample(s, 0, null), false);
  assert.equal(s.groups.D[0], null);
});

// ---- stepOne ----
test('stepOne returns the pattern to step 1 and sets the flag', () => {
  const s = stateWith();
  s.currentStep = 7;
  stepOne(s);
  assert.equal(s.currentStep, 0);
  assert.equal(s.flags.stepOne, true);
});

// ---- tutorial checks ----
test('7.1 step 1 requires the MAIN+pad empty-project gesture', () => {
  const step = TUTORIALS['7.1'][0];
  assert.equal(step.check(stateWith({ projectSelected: false })), false);
  assert.equal(step.check(stateWith({ projectSelected: true })), true);
});

test('7.1 step 2 requires at least 1 drum in group A', () => {
  const step = TUTORIALS['7.1'][1];
  const s = stateWith();
  s.groups.A = padsWith('A', 'drums', 0);
  assert.equal(step.check(s), false);
  s.groups.A = padsWith('A', 'drums', 1);
  assert.equal(step.check(s), false, 'A must be selected explicitly');
  s.selectedGroups.A = true;
  assert.equal(step.check(s), true);
});

test('7.1 step 3 requires the three sound groups without blocking existing samples', () => {
  const step = TUTORIALS['7.1'][2];
  const s = stateWith();
  s.groups.A = padsWith('A', 'drums', 3);
  s.groups.B = padsWith('B', 'bass', 1);
  s.groups.C = padsWith('C', 'melody', 1);
  assert.equal(step.check(s), false, 'Each group must be selected explicitly');
  s.selectedGroups = { A: true, B: true, C: true };
  assert.equal(step.check(s), true);
  s.groups.D[0] = { cat: 'sample', sample: 'voice' };
  assert.equal(step.check(s), true, 'An existing sample must not block group setup');
});

test('7.1 step 5 requires committed drum notes', () => {
  const step = TUTORIALS['7.1'][4];
  assert.equal(step.check(stateWith({ scenes: [] })), false);
  assert.equal(step.check(stateWith({ scenes: [[]] })), false);
  assert.equal(step.check(stateWith({ scenes: [[{ step: 0 }]] })), false);
  assert.equal(step.check(stateWith({ scenes: [[{ step: 0, group: 'A', cat: 'drums', sample: 'kick' }]] })), true);
});

test('7.1 step 6 requires the pattern to have grown', () => {
  const step = TUTORIALS['7.1'][5];
  assert.equal(step.check(stateWith({ flags: {} })), false);
  assert.equal(step.check(stateWith({ flags: { patternIncreased: true } })), true);
});

test('7.1 step 7 requires keys mode with group B bass selected', () => {
  const step = TUTORIALS['7.1'][6];
  const s = stateWith({ mode: 'keys', currentGroup: 'B' });
  s.groups.B = padsWith('B', 'bass', 1);
  assert.equal(step.check(s), false, 'A loaded bank must not skip sound selection');
  s.keySample = s.groups.B[0];
  assert.equal(step.check(s), true);
  s.mode = 'main';
  assert.equal(step.check(s), false);
});

test('7.1 step 12 requires a recorded sample in group D', () => {
  const step = TUTORIALS['7.1'][11];
  assert.equal(step.check(stateWith()), false);
  const s = stateWith();
  s.groups.D[0] = { cat: 'sample', sample: 'voice' };
  assert.equal(step.check(s), true);
});

test('7.1 step 14 requires FX listening and an explicit return to MAIN', () => {
  const step = TUTORIALS['7.1'][13];
  const s = stateWith({ mode: 'fx' });
  s.fx.A.amt = 0.5;
  assert.equal(step.check(s), false);
  s.flags.fxAuditioned = true;
  assert.equal(step.check(s), false);
  s.mode = 'main';
  assert.equal(step.check(s), true);
});

test('7.1 step 15 requires a punch-in flag', () => {
  const step = TUTORIALS['7.1'][14];
  assert.equal(step.check(stateWith({ flags: {} })), false);
  assert.equal(step.check(stateWith({ flags: { punchIn: true } })), true);
});

test('7.1 step 16 requires 4 committed scenes', () => {
  const step = TUTORIALS['7.1'][15];
  assert.equal(step.check(stateWith({ scenes: [[], [], []] })), false);
  assert.equal(step.check(stateWith({ scenes: [[], [], [], []] })), true);
});

test('7.2 step 4 requires the step-one flag', () => {
  const step = TUTORIALS['7.2'][3];
  assert.equal(step.check(stateWith({ flags: {} })), false);
  assert.equal(step.check(stateWith({ flags: { stepOne: true } })), true);
});

test('7.2 step 7 requires the instructed kick and snare positions', () => {
  const step = TUTORIALS['7.2'][6];
  const s = stateWith();
  s.scene = Array.from({ length: 6 }, () => ({ group: 'A', sample: 'kick', step: 0 }));
  assert.equal(step.check(s), false, 'Arbitrary notes must not complete the pattern');
  s.scene = [['kick', 0], ['kick', 4], ['kick', 8], ['kick', 12], ['snare', 4]]
    .map(([sample, step]) => ({ group: 'A', sample, step }));
  assert.equal(step.check(s), false, 'The last snare is still missing');
  s.scene.push({ group: 'A', sample: 'snare', step: 12 });
  assert.equal(step.check(s), true);
});

test('7.2 step 8 requires the interval-changed flag', () => {
  const step = TUTORIALS['7.2'][7];
  assert.equal(step.check(stateWith({ flags: {} })), false);
  assert.equal(step.check(stateWith({ flags: { intervalChanged: true } })), true);
});
