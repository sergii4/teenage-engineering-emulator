// Recorded audio must be retained and played, not replaced with a generated tone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createState, recordSample } from '../logic.js';
import { AudioEngine } from '../audio.js';

const clip = () => ({ duration: 0.1, length: 4, numberOfChannels: 1, getChannelData: () => new Float32Array([0, 0.5, -0.5, 0]) });

test('a recorded clip is stored unchanged, including a short intentional recording', () => {
  const state = createState();
  state.currentGroup = 'D';
  const buffer = clip();
  assert.equal(recordSample(state, 9, buffer), true);
  assert.equal(state.groups.D[9].buffer, buffer);
  assert.equal(state.flags.playedSample, false, 'Recording is not auditioning');
});

test('missing and empty recorded audio cannot create a sample', () => {
  const state = createState();
  state.currentGroup = 'D';
  for (const buffer of [null, 500, { duration: 0, length: 0, numberOfChannels: 1 }]) {
    assert.equal(recordSample(state, 9, buffer), false);
    assert.equal(state.groups.D[9], null);
  }
});

test('sample playback uses the recorded buffer', () => {
  const engine = new AudioEngine();
  let started = false;
  const source = { playbackRate: { value: 1 }, connect() {}, start() { started = true; } };
  engine.ctx = { state: 'running', currentTime: 0, createBufferSource: () => source };
  engine.master = {};
  const buffer = clip();
  engine.playSample(buffer);
  assert.equal(source.buffer, buffer);
  assert.equal(started, true);
});
