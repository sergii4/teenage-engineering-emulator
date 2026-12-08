// Step 5 offers only the next valid actions.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createState, commitScene } from '../logic.js';
import { recordBeatCue, STEPS_71 } from '../steps.js';

function ready() {
  const state = createState();
  state.stepIdx = 4;
  state.groups.A[0] = { cat: 'drums', sample: 'kick' };
  state.groups.A[2] = { cat: 'drums', sample: 'hat' };
  return state;
}

for (const [group, label, step] of [['B', 'bass', 7], ['C', 'melody', 9]]) {
  test(`${label}: other pending parts must not replace pad practice with commit`, () => {
    const state = Object.assign(createState(), { currentGroup: group, mode: 'keys' });
    const other = { group: 'A', cat: 'drums', sample: 'kick' };
    state.scene = [other];
    assert.deepEqual(recordBeatCue(state, group, label).controls, [...Array.from({ length: 12 }, (_, i) => `pad-${i + 1}`), 'record']);
    assert.deepEqual(state.scene, [other]);
    state.scene.push({ group, cat: label, midi: 60 });
    assert.deepEqual(recordBeatCue(state, group, label).controls, ['shift']);
  });

  test(`${label}: root-sound recordings cannot replace keyboard practice`, () => {
    const state = Object.assign(createState(), { currentGroup: group, mode: 'keys' });
    state.scene = [{ group, cat: label, sample: 'pluck' }];
    assert.ok(recordBeatCue(state, group, label).controls.includes('record'));
    commitScene(state);
    assert.equal(STEPS_71[step].check(state), false);
  });

  test(`${label}: saved scene counts cannot complete an unrecorded part`, () => {
    const state = createState();
    state.scenes = Array.from({ length: 3 }, () => [{ group: 'A', cat: 'drums', sample: 'kick' }]);
    assert.equal(STEPS_71[step].check(state), false);
    state.scene = [{ group, cat: label, midi: 60 }];
    assert.equal(STEPS_71[step].check(state), false, 'The part must be committed');
    commitScene(state);
    assert.equal(STEPS_71[step].check(state), true);
  });
}

test('saving another group cannot complete the drum recording', () => {
  const state = createState();
  state.scenes = [[{ group: 'C', cat: 'melody', sample: 'lead' }]];
  assert.equal(STEPS_71[4].check(state), false);
  state.scene = [{ group: 'A', cat: 'drums', sample: 'kick' }];
  commitScene(state);
  assert.equal(STEPS_71[4].check(state), true);
});

const cases = [
  ['select drums', { currentGroup: 'C' }, 'Press A to select the drum group.', ['group-a']],
  ['ready', {}, 'Press RECORD.', ['record']],
  ['armed', { armed: true }, 'Press PLAY.', ['play']],
  ['count-in', { playing: true, armed: true, countingIn: true }, 'Wait for four clicks.', []],
  ['recording', { playing: true, armed: true }, 'Play drum pads. Press PLAY when done.', ['pad-1', 'pad-3', 'play']],
  ['playback', { playing: true }, 'Press PLAY to stop playback.', ['play']],
  ['stopped', { scene: [{ group: 'A', pad: 0 }] }, 'Keep this recording in the beat: select SHIFT, then MAIN (COMMIT).', ['shift']],
  ['save selected', { scene: [{ group: 'A', pad: 0 }], shiftLatched: true }, 'Keep this recording in the beat: select MAIN (COMMIT).', ['main']],
];
for (const [name, changes, hint, controls] of cases) {
  test(`step 5: ${name}`, () => {
    const cue = recordBeatCue(Object.assign(ready(), changes));
    assert.equal(cue.hint, hint);
    assert.deepEqual(cue.controls, controls);
  });
}
