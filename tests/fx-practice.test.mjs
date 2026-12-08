// FX practice must be audible and must finish only when the user selects MAIN.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createState } from '../logic.js';
import { tutorialCue, STEPS_71 } from '../steps.js';

const ready = changes => Object.assign(createState(), { stepIdx: 13, currentGroup: 'A', mode: 'fx' }, changes);

test('FX starts with recorded drums and playback before the fader', () => {
  assert.deepEqual(tutorialCue(ready({ currentGroup: 'D' })).controls, ['group-a']);
  assert.deepEqual(tutorialCue(ready({ mode: 'main' })).controls, ['fx']);
  assert.deepEqual(tutorialCue(ready()).controls, ['play']);
  const cue = tutorialCue(ready({ playing: true }));
  assert.deepEqual(cue.controls, ['fader']);
  assert.match(cue.hint, /hear echoes on the drums/);
});

test('moving the fader does not complete FX practice', () => {
  const state = ready({ playing: true, flags: { fxAuditioned: true } });
  state.fx.A.amt = 0.7;
  assert.equal(STEPS_71[13].check(state), false);
  assert.deepEqual(tutorialCue(state).controls, ['fader', 'minus', 'plus', 'main']);
  assert.match(tutorialCue(state).hint, /Listen for echoes.*Select MAIN when ready/);
  state.fx.A.type = 'filter';
  state.fx.A.amt = 0;
  assert.match(tutorialCue(state).hint, /tone changes/);
  assert.equal(STEPS_71[13].check(state), false, 'Dry comparison must remain available');
  state.mode = 'main';
  assert.equal(STEPS_71[13].check(state), true);
});

test('MAIN cannot complete FX without listening and adjusting', () => {
  assert.equal(STEPS_71[13].check(ready({ mode: 'main' })), false);
});

test('punch-in returns to the recorded voice after the drum FX demonstration', () => {
  assert.deepEqual(tutorialCue(ready({ stepIdx: 14, playing: true, mode: 'main' })).controls, ['group-d']);
});
