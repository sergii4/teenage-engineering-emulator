import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeWav, playRecordedNote, renderBeat } from '../beat-export.js';
import { createState } from '../logic.js';

const buffer = (channels = [[0]], sampleRate = 44100) => ({
  length: channels[0].length, numberOfChannels: channels.length, sampleRate,
  duration: channels[0].length / sampleRate, getChannelData: ch => Float32Array.from(channels[ch]),
});
const note = (step = 0, extra = {}) => ({ step, cat: 'drums', group: 'A', sample: 'kick', pad: 0, ...extra });
function harness() {
  const calls = [];
  let config, engine;
  const context = { startRendering: async () => buffer([[0], [0]]) };
  const options = {
    contextFactory: settings => { config = settings; return context; },
    engineFactory: ctx => {
      assert.equal(ctx, context);
      engine = { master: { gain: {} }, initOutput() {}, initNoise() {}, impulse: () => ({ duration: 1.7 }) };
      for (const method of ['playDrum', 'playNote', 'playSample']) engine[method] = (...args) => calls.push({ method, args, time: engine.now() });
      return engine;
    },
  };
  return { calls, options, context, get config() { return config; }, get engine() { return engine; } };
}

test('PCM16 headers, interleaving, arbitrary format, clipping and non-finite values', () => {
  const wav = encodeWav(buffer([[-2, 0.5, NaN, Infinity], [2, -0.5, -Infinity, 0]], 22050));
  const view = new DataView(wav);
  const text = (start, size) => String.fromCharCode(...new Uint8Array(wav, start, size));
  assert.equal(text(0, 4), 'RIFF'); assert.equal(text(8, 8), 'WAVEfmt '); assert.equal(text(36, 4), 'data');
  assert.equal(view.getUint32(4, true), 52); assert.equal(view.getUint32(16, true), 16);
  assert.equal(view.getUint16(20, true), 1); assert.equal(view.getUint16(22, true), 2);
  assert.equal(view.getUint32(24, true), 22050); assert.equal(view.getUint32(28, true), 88200);
  assert.equal(view.getUint16(32, true), 4); assert.equal(view.getUint16(34, true), 16);
  assert.equal(view.getUint32(40, true), 16);
  assert.deepEqual(Array.from({ length: 8 }, (_, i) => view.getInt16(44 + i * 2, true)), [-32768, 32767, 16384, -16384, 0, -32768, 32767, 0]);
  assert.equal(new DataView(encodeWav(buffer([[0], [0], [0]], 48000))).getUint16(22, true), 3);
});

test('shared helper preserves drums, current sample buffer, MIDI and defaults', () => {
  const calls = [], audio = Object.fromEntries(['playDrum', 'playSample', 'playNote'].map(key => [key, (...args) => calls.push([key, ...args])]));
  const mic = buffer(), groups = { D: [{ buffer: mic }] }, fx = { A: { type: 'delay', amt: 0.5 } };
  playRecordedNote(audio, note(), groups, fx);
  playRecordedNote(audio, note(0, { cat: 'sample', group: 'D', midi: 72 }), groups, fx);
  for (const [cat, midi] of [['bass', 47], ['melody', 72], ['bass', undefined], ['melody', undefined]]) playRecordedNote(audio, note(0, { cat, midi }), groups, fx);
  assert.deepEqual(calls, [
    ['playDrum', 'kick', { fx: fx.A }], ['playSample', mic, { fx: undefined }],
    ['playNote', 'kick', 47, 'bass', { fx: fx.A }], ['playNote', 'kick', 72, 'melody', { fx: fx.A }],
    ['playNote', 'kick', 36, 'bass', { fx: fx.A }], ['playNote', 'kick', 60, 'melody', { fx: fx.A }],
  ]);
});

test('renders saved and pending layers once at sixteenth-note times, not practice state', async () => {
  const state = createState(), h = harness();
  state.scenes = [[note(0)], [note(8, { cat: 'bass', group: 'B', midi: 47 })]];
  state.scene = [note(15, { cat: 'melody', group: 'C', midi: 72 })];
  state.lastNote = note(1); state.countingIn = true; state.playing = true;
  const blob = await renderBeat(state, h.options);
  assert.equal(blob.type, 'audio/wav');
  assert.deepEqual(h.calls.map(c => c.time), [0, 1, 1.875]);
  assert.equal(h.config.numberOfChannels, 2); assert.equal(h.config.sampleRate, 44100);
  assert.ok(h.config.length >= 2 * 44100); assert.equal(h.engine.master.gain.value, 0.85);
  assert.equal(state.playing, true);
});

test('excludes invalid steps, categories, MIDI, drums and missing sample buffers', async () => {
  const state = createState(), h = harness();
  state.scene = [-1, 16, 0.5, NaN, '1'].map(step => note(step));
  state.scene.push(note(0, { sample: 'missing' }), note(0, { cat: 'sample', group: 'D' }), note(0, { cat: 'bad' }), note(0, { cat: 'bass', midi: NaN }), note(3));
  await renderBeat(state, h.options);
  assert.deepEqual(h.calls.map(c => c.time), [0.375]);
});

test('takes copies before rendering can yield and retains read-only sample references', async () => {
  const state = createState(), h = harness(), mic = buffer([[1, 0]], 1);
  state.groups.D[0] = { cat: 'sample', buffer: mic };
  state.scene = [note(15, { cat: 'sample', group: 'D' })];
  state.fx.D = { type: 'delay', amt: 0.7 };
  let finish;
  h.context.startRendering = () => new Promise(resolve => { finish = resolve; });
  const rendering = renderBeat(state, { ...h.options, masterGain: 0 });
  state.scene[0].step = 0; state.scene.push(note()); state.fx.D.amt = 0; state.groups.D[0].buffer = null; state.patternSteps = 64;
  finish(buffer([[0], [0]]));
  await rendering;
  assert.equal(h.calls.length, 1); assert.equal(h.calls[0].time, 1.875);
  assert.equal(h.calls[0].args[0], mic); assert.equal(h.calls[0].args[1].fx.amt, 0.7);
  assert.equal(h.engine.master.gain.value, 0);
  assert.ok(h.config.length / 44100 > 1.875 + mic.duration + 2.5);
});

test('duration covers the full pattern, longest instrument and actual reverb impulse', async () => {
  const state = createState(), h = harness();
  state.scene = [note(15, { cat: 'melody', group: 'C', sample: 'bell' })];
  state.fx.C = { type: 'reverb', amt: 1 };
  await renderBeat(state, h.options);
  assert.ok(h.config.length / 44100 >= 1.875 + 1.55 + 1.7);
  const short = harness(); state.scene = [note()];
  await renderBeat(state, short.options);
  assert.ok(short.config.length >= 88200);
});

test('empty, unsupported and allocation/render failures are useful and propagate', async () => {
  const state = createState();
  await assert.rejects(renderBeat(state), /recorded|notes/i);
  state.scene = [note(16), note(0, { cat: 'sample', group: 'D' })];
  await assert.rejects(renderBeat(state), /recorded|notes/i);
  state.scene = [note()];
  await assert.rejects(renderBeat(state), /offline|supported/i);
  const error = new Error('allocation failed');
  await assert.rejects(renderBeat(state, { contextFactory: () => { throw error; } }), e => e === error);
  const h = harness(); h.context.startRendering = async () => { throw error; };
  await assert.rejects(renderBeat(state, h.options), e => e === error);
});
