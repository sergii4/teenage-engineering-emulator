// Bank selection is explicit; suggested pads follow the artwork rows.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createState, scrollSample } from '../logic.js';
import { tutorialCue, STEPS_71 } from '../steps.js';

function setup(stepIdx = 1, group = 'A') {
  return Object.assign(createState(), { stepIdx, currentGroup: group, mode: 'sound', selectedGroups: {} });
}
const drum = { cat: 'drums', sample: 'kick' };

test('default A does not count as an explicit group selection', () => {
  const state = setup();
  assert.deepEqual(tutorialCue(state).controls, ['group-a']);
  state.groups.A[6] = drum;
  assert.equal(STEPS_71[1].check(state), false, 'Preloaded sounds must not skip selecting A');
  state.selectedGroups.A = true;
  assert.equal(STEPS_71[1].check(state), true);
});

test('A recommends 7, then 8, then 9 with group context', () => {
  const state = setup(2);
  state.selectedGroups.A = true;
  for (const index of [6, 7, 8]) {
    const cue = tutorialCue(state);
    assert.deepEqual(cue.controls, [`pad-${index + 1}`]);
    assert.match(cue.hint, new RegExp(`Group A:.*pad ${index + 1}`));
    state.currentPad = index;
    state.padSelected = true;
    assert.deepEqual(tutorialCue(state).controls, ['plus']);
    assert.match(tutorialCue(state).hint, new RegExp(`Group A, pad ${index + 1}:.*\\+`));
    state.groups.A[index] = drum;
    state.padSelected = false;
  }
  assert.deepEqual(tutorialCue(state).controls, ['group-b']);
});

test('B recommends pad 4, C recommends pad 1', () => {
  const state = setup(2, 'B');
  state.groups.A[6] = state.groups.A[7] = state.groups.A[8] = drum;
  state.selectedGroups = { A: true, B: true };
  assert.deepEqual(tutorialCue(state).controls, ['pad-4']);
  assert.match(tutorialCue(state).hint, /Group B:.*pad 4/);
  state.groups.B[3] = { cat: 'bass', sample: 'sub' };
  assert.deepEqual(tutorialCue(state).controls, ['group-c']);
  state.currentGroup = 'C';
  state.selectedGroups.C = true;
  assert.deepEqual(tutorialCue(state).controls, ['pad-1']);
  assert.match(tutorialCue(state).hint, /Group C:.*pad 1/);
});

test('preloaded banks still require B and C to be selected', () => {
  const state = setup(2);
  state.groups.A[6] = state.groups.A[7] = state.groups.A[8] = drum;
  state.groups.B[3] = { cat: 'bass', sample: 'sub' };
  state.groups.C[0] = { cat: 'melody', sample: 'lead' };
  state.selectedGroups.A = true;
  assert.deepEqual(tutorialCue(state).controls, ['group-b']);
  assert.equal(STEPS_71[2].check(state), false);
  state.selectedGroups.B = true;
  assert.deepEqual(tutorialCue(state).controls, ['group-c']);
  state.selectedGroups.C = true;
  assert.equal(STEPS_71[2].check(state), true);
});

test('sampling recommends the printed dot pad, not an invisible pad 10 label', () => {
  const state = setup(11, 'D');
  state.mode = 'sample';
  state.selectedGroups.D = true;
  const cue = tutorialCue(state);
  assert.deepEqual(cue.controls, ['pad-10']);
  assert.match(cue.hint, /Group D:.*\. pad/);
  assert.doesNotMatch(cue.hint, /pad 10/);
});

test('an early switch to B guides B instead of sending the user back to A', () => {
  const state = setup(2, 'B');
  state.selectedGroups = { A: true, B: true };
  state.groups.A[6] = drum;
  assert.deepEqual(tutorialCue(state).controls, ['pad-4']);
  assert.match(tutorialCue(state).hint, /Group B/);
});

test('finishing B and browsing its sounds guides C before unfinished A', () => {
  const state = setup(2, 'B');
  state.selectedGroups = { A: true, B: true };
  state.groups.A[6] = drum;
  state.currentPad = 3;
  state.padSelected = true;
  for (const delta of [1, -1, 1, 1]) {
    assert.equal(scrollSample(state, delta), true);
    assert.deepEqual(tutorialCue(state).controls, ['group-c']);
    assert.match(tutorialCue(state).hint, /Group B is ready.*Press C/);
  }
  state.currentGroup = 'C';
  state.selectedGroups.C = true;
  state.padSelected = false;
  assert.deepEqual(tutorialCue(state).controls, ['pad-1']);
  state.groups.C[0] = { cat: 'melody', sample: 'lead' };
  assert.deepEqual(tutorialCue(state).controls, ['group-a']);
  state.currentGroup = 'A';
  assert.deepEqual(tutorialCue(state).controls, ['pad-8']);
});

test('an early switch to C guides C, then A resumes at its next empty pad', () => {
  const state = setup(2, 'C');
  state.selectedGroups = { A: true, B: true, C: true };
  state.groups.A[6] = drum;
  assert.deepEqual(tutorialCue(state).controls, ['pad-1']);
  assert.match(tutorialCue(state).hint, /Group C/);
  state.currentGroup = 'A';
  assert.deepEqual(tutorialCue(state).controls, ['pad-8']);
  assert.match(tutorialCue(state).hint, /Group A/);
});

test('a different empty pad remains usable', () => {
  const state = setup();
  state.selectedGroups.A = true;
  state.currentPad = 1;
  state.padSelected = true;
  assert.deepEqual(tutorialCue(state).controls, ['plus']);
  assert.match(tutorialCue(state).hint, /Group A, pad 2/);
});
