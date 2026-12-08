// Setup cues name one action and suggest one pad at a time.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createState } from '../logic.js';
import { tutorialCue } from '../steps.js';

function stateAt(stepIdx, changes = {}) {
  return Object.assign(createState(), { stepIdx, selectedGroups: { A: true, B: true, C: true, D: true } }, changes);
}

test('step 1 starts with MAIN only', () => {
  assert.deepEqual(tutorialCue(stateAt(0)).controls, ['main']);
});

test('step 1 suggests project pad 6 after MAIN', () => {
  const cue = tutorialCue(stateAt(0, { projectSelectArmed: true }));
  assert.deepEqual(cue.controls, ['pad-6'], 'MAIN must stop being highlighted after selection');
  assert.doesNotMatch(cue.hint, /seconds/);
});

test('step 2 requests SOUND after selecting A', () => {
  assert.deepEqual(tutorialCue(stateAt(1)).controls, ['sound']);
});

test('step 2 suggests one pad, then + after selection', () => {
  const state = stateAt(1, { mode: 'sound' });
  assert.deepEqual(tutorialCue(state).controls, ['pad-7']);
  state.currentPad = 6;
  state.padSelected = true;
  assert.deepEqual(tutorialCue(state).controls, ['plus']);
});

test('step 3 loads the next empty A pad before requesting B', () => {
  const state = stateAt(2, { mode: 'sound' });
  state.groups.A[6] = { cat: 'drums', sample: 'kick' };
  assert.deepEqual(tutorialCue(state).controls, ['pad-8']);
  state.currentPad = 7;
  state.padSelected = true;
  assert.deepEqual(tutorialCue(state).controls, ['plus']);
  state.groups.A[7] = { cat: 'drums', sample: 'snare' };
  state.groups.A[8] = { cat: 'drums', sample: 'hat' };
  assert.deepEqual(tutorialCue(state).controls, ['group-b']);
});

test('remaining setup steps expose only the current action', () => {
  assert.deepEqual(tutorialCue(stateAt(5)).controls, ['record']);
  assert.deepEqual(tutorialCue(stateAt(5, { armed: true })).controls, ['plus']);
  assert.deepEqual(tutorialCue(stateAt(6)).controls, ['group-b']);
  assert.deepEqual(tutorialCue(stateAt(8)).controls, ['group-c']);
  assert.deepEqual(tutorialCue(stateAt(10)).controls, ['group-d']);
  assert.deepEqual(tutorialCue(stateAt(10, { currentGroup: 'D' })).controls, ['sample']);
  assert.deepEqual(tutorialCue(stateAt(13)).controls, ['fx']);
  assert.deepEqual(tutorialCue(stateAt(13, { mode: 'fx' })).controls, ['play']);
  assert.deepEqual(tutorialCue(stateAt(13, { mode: 'fx', playing: true })).controls, ['fader']);
});

test('later recording steps offer sequential saving', () => {
  const state = stateAt(7, { currentGroup: 'B', mode: 'keys' });
  state.groups.B[0] = { cat: 'bass', sample: 'sub' };
  assert.deepEqual(tutorialCue(state).controls, [...Array.from({ length: 12 }, (_, i) => `pad-${i + 1}`), 'record']);
  state.scene = [{ group: 'B', pad: 0, cat: 'bass', sample: 'sub', midi: 36 }];
  assert.deepEqual(tutorialCue(state).controls, ['shift']);
  state.shiftLatched = true;
  assert.deepEqual(tutorialCue(state).controls, ['main']);
});

test('sequencing guides modifier selection before the pad', () => {
  const state = stateAt(3, { path: '7.2' });
  state.groups.A[0] = { cat: 'drums', sample: 'kick' };
  assert.deepEqual(tutorialCue(state).controls, ['shift']);
  state.shiftLatched = true;
  assert.deepEqual(tutorialCue(state).controls, ['minus']);
  state.stepIdx = 4;
  state.shiftLatched = false;
  assert.deepEqual(tutorialCue(state).controls, ['record']);
  state.armed = true;
  assert.deepEqual(tutorialCue(state).controls, ['pad-1']);
});

test('step 3 guides B and C separately', () => {
  const state = stateAt(2, { mode: 'sound', currentGroup: 'B' });
  state.groups.A[0] = state.groups.A[1] = state.groups.A[2] = { cat: 'drums', sample: 'kick' };
  assert.deepEqual(tutorialCue(state).controls, ['pad-4']);
  state.currentPad = 3;
  state.padSelected = true;
  assert.deepEqual(tutorialCue(state).controls, ['plus']);
  state.groups.B[3] = { cat: 'bass', sample: 'sub' };
  assert.deepEqual(tutorialCue(state).controls, ['group-c']);
});
