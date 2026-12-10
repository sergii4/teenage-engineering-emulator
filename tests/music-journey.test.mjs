// Musical ranges and completion cues must match what the user can hear and do.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createState, padMidi } from '../logic.js';
import { tutorialCue } from '../steps.js';

test('bass pads use a lower register than melody pads', () => {
  assert.equal(padMidi(0, 'bass'), 36);
  assert.equal(padMidi(1, 'bass'), 38);
  assert.equal(padMidi(0, 'melody'), 60);
  for (let i = 0; i < 12; i++) assert.equal(padMidi(i, 'melody') - padMidi(i, 'bass'), 24);
});

for (const [path, stepIdx] of [['7.1', 16], ['7.2', 8]]) {
  test(`${path}: completion celebrates and offers playback`, () => {
    const state = Object.assign(createState(), { path, stepIdx });
    assert.deepEqual(tutorialCue(state), { hint: 'Congratulations! You can now play and download your beat.', controls: ['play'] });
    state.playing = true;
    assert.deepEqual(tutorialCue(state), { hint: 'Enjoy your beat! Select PLAY to stop, or download it.', controls: ['play'] });
  });
}
