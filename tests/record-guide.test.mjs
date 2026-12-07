// Step 5 offers only the next valid actions.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createState } from '../logic.js';
import { recordBeatCue } from '../steps.js';

function ready() {
  const state = createState();
  state.stepIdx = 4;
  state.groups.A[0] = { cat: 'drums', sample: 'kick' };
  state.groups.A[2] = { cat: 'drums', sample: 'hat' };
  return state;
}

const cases = [
  ['select drums', { currentGroup: 'C' }, 'Press A to select the drum group.', ['group-a']],
  ['ready', {}, 'Press RECORD.', ['record']],
  ['armed', { armed: true }, 'Press PLAY.', ['play']],
  ['count-in', { playing: true, armed: true, countingIn: true }, 'Wait for four clicks.', []],
  ['recording', { playing: true, armed: true }, 'Play drum pads. Press PLAY when done.', ['pad-1', 'pad-3', 'play']],
  ['playback', { playing: true }, 'Press PLAY to stop playback.', ['play']],
  ['stopped', { scene: [{ group: 'A', pad: 0 }] }, 'Press SHIFT to prepare to save.', ['shift']],
  ['save selected', { scene: [{ group: 'A', pad: 0 }], shiftLatched: true }, 'Press MAIN to save. Press SHIFT to cancel.', ['main', 'shift']],
];
for (const [name, changes, hint, controls] of cases) {
  test(`step 5: ${name}`, () => {
    const cue = recordBeatCue(Object.assign(ready(), changes));
    assert.equal(cue.hint, hint);
    assert.deepEqual(cue.controls, controls);
  });
}
