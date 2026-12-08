import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AudioEngine } from '../audio.js';
import { BASS_SAMPLES, MELODY_SAMPLES } from '../logic.js';

function param(value = 0) {
  return {
    value, events: [],
    setValueAtTime(value, time) { this.events.push(['set', value, time]); },
    exponentialRampToValueAtTime(value, time) {
      assert.ok(value > 0, 'Exponential ramps need positive targets');
      this.events.push(['exp', value, time]);
    },
  };
}

class StubAudioContext {
  constructor() {
    this.state = 'running';
    this.currentTime = 3;
    this.oscillators = [];
    this.sources = [];
    this.filters = [];
    this.gains = [];
    this.compressors = [];
    this.destination = this.node();
    this.sampleRate = 22050;
  }
  node(extra = {}) {
    return { connections: [], connect(node) { this.connections.push(node); return node; }, ...extra };
  }
  createOscillator() {
    const node = this.node({
      frequency: param(440), type: 'sine', starts: [], stops: [],
      start(time) { this.starts.push(time); },
      stop(time) { this.stops.push(time); },
    });
    this.oscillators.push(node);
    return node;
  }
  createBufferSource() {
    const node = this.node({
      starts: [], stops: [],
      start(time) { this.starts.push(time); },
      stop(time) { this.stops.push(time); },
    });
    this.sources.push(node);
    return node;
  }
  createBiquadFilter() {
    const node = this.node({ type: 'lowpass', frequency: param(350), Q: param(1) });
    this.filters.push(node);
    return node;
  }
  createBuffer(channels, length) { return { getChannelData: () => new Float32Array(length) }; }
  createDynamicsCompressor() {
    const node = this.node(Object.fromEntries(['threshold', 'ratio', 'knee', 'attack', 'release'].map(key => [key, param()])));
    this.compressors.push(node);
    return node;
  }
  createWaveShaper() { return this.node({ curve: null, oversample: 'none' }); }
  createGain() {
    const node = this.node({ gain: param(1) });
    this.gains.push(node);
    return node;
  }
}

function voice(sample, cat, opts = {}, midi = 48) {
  const engine = new AudioEngine();
  const ctx = new StubAudioContext();
  engine.ctx = ctx;
  engine.master = ctx.node();
  const fxCalls = [];
  const applyFx = engine.applyFx.bind(engine);
  engine.applyFx = (node, fx, time) => {
    fxCalls.push({ node, fx, time });
    return applyFx(node, fx, time);
  };
  engine.playNote(sample, midi, cat, opts);
  return { ctx, engine, fxCalls, envelope: fxCalls[0].node.gain };
}

const catalogs = {
  bass: ['sub', 'pluck', 'growl', 'pulse', '808', 'reese', 'acid'],
  melody: ['piano', 'marimba', 'bell', 'flute', 'guitar', 'strings'],
};

test('catalogs contain all new voices', () => {
  assert.deepEqual(BASS_SAMPLES, catalogs.bass);
  assert.deepEqual(MELODY_SAMPLES, catalogs.melody);
});
const signature = value => JSON.stringify(value);

for (const [cat, samples] of Object.entries(catalogs)) {
  test(`${cat} presets have distinct timbre, filter, and envelope settings`, () => {
    const voices = samples.map(sample => voice(sample, cat));
    const timbres = voices.map(({ ctx }) => ctx.oscillators.map(osc => [osc.type, osc.frequency.events]));
    const filters = voices.map(({ ctx }) => ctx.filters.map(filter => [filter.type, filter.frequency.value, filter.frequency.events, filter.Q.value]));
    const envelopes = voices.map(({ envelope }) => envelope.events);
    for (const settings of [timbres.map((timbre, i) => [timbre, filters[i]]), filters, envelopes]) {
      assert.equal(new Set(settings.map(signature)).size, samples.length);
    }
  });
}

test('bass voices use the requested oscillator types and a decaying 808 pitch', () => {
  for (const [sample, type] of Object.entries({ sub: 'triangle', pluck: 'sawtooth', growl: 'sawtooth', pulse: 'square', '808': 'sine' })) {
    assert.equal(voice(sample, 'bass').ctx.oscillators[0].type, type, sample);
  }
  const { ctx } = voice('808', 'bass');
  const events = ctx.oscillators[0].frequency.events;
  assert.ok(events[0][1] > events[1][1]);
  assert.equal(events[1][1], 440 * 2 ** ((48 - 69) / 12));
  assert.ok(ctx.oscillators.length > 1, '808 needs a quiet upper harmonic');
  const sub = voice('sub', 'bass');
  assert.ok(ctx.oscillators[0].stops[0] > sub.ctx.oscillators[0].stops[0] + 0.3);
});

for (const [cat, samples] of Object.entries(catalogs)) {
  for (const sample of samples) {
    test(`${cat}/${sample}: stable pitch, valid envelopes, FX, punch-in, and source stops`, () => {
      const midi = cat === 'bass' ? 43 : 76;
      const f = 440 * 2 ** ((midi - 69) / 12);
      const dry = voice(sample, cat, {}, midi);
      const repeat = voice(sample, cat, {}, midi);
      assert.deepEqual(dry.envelope.events, repeat.envelope.events);
      assert.deepEqual(dry.ctx.oscillators.map(osc => [osc.type, osc.frequency.events]), repeat.ctx.oscillators.map(osc => [osc.type, osc.frequency.events]));
      const pitch = dry.ctx.oscillators[0].frequency.events;
      assert.equal(pitch.at(-1)[1], f, 'No register transposition');
      const fx = { type: 'filter', amt: 0.4 };
      const wet = voice(sample, cat, { fx, punchIn: true }, midi);
      assert.equal(wet.fxCalls.length, 1);
      assert.equal(wet.fxCalls[0].fx, fx);
      assert.equal(wet.fxCalls[0].time, wet.ctx.currentTime);
      assert.equal(wet.ctx.filters.at(-1).frequency.value, 3900);
      assert.ok(wet.ctx.filters.at(-1).connections[0].connections.includes(wet.engine.master));
      assert.deepEqual(wet.ctx.oscillators[0].frequency.events.at(-1), ['exp', f * 0.6, 3.12]);
      for (const rendered of [dry, wet]) {
        const events = rendered.envelope.events;
        assert.ok(events.length >= 3);
        assert.ok(events[1][1] <= 0.9, 'Bound each voice before master protection');
        assert.ok(events[0][1] <= 0.001);
        assert.ok(events.at(-1)[1] <= 0.001);
        for (const node of [...rendered.ctx.oscillators, ...rendered.ctx.filters, ...rendered.ctx.gains]) {
          for (const parameter of [node.frequency, node.gain]) {
            if (!parameter) continue;
            parameter.events.forEach((event, i, all) => {
              assert.ok(Number.isFinite(event[1]));
              assert.ok(event[2] >= rendered.ctx.currentTime);
              if (i) assert.ok(event[2] > all[i - 1][2], 'Automation times must increase');
            });
          }
        }
        assert.ok(rendered.ctx.oscillators.length <= 5);
        for (const osc of rendered.ctx.oscillators) {
          assert.deepEqual(osc.starts, [3]);
          assert.equal(osc.stops.length, 1);
          assert.ok(osc.stops[0] > events.at(-1)[2]);
          assert.ok(osc.stops[0] < 5);
          assert.ok(osc.connections.length);
        }
      }
    });
  }
}

test('saved melody aliases retain the exact new voice settings', () => {
  for (const [alias, sample] of Object.entries({ lead: 'piano', pluck: 'guitar', pad: 'strings', arp: 'marimba' })) {
    const old = voice(alias, 'melody'), current = voice(sample, 'melody');
    assert.equal(signature(old.ctx.oscillators), signature(current.ctx.oscillators));
    assert.equal(signature(old.ctx.gains), signature(current.ctx.gains));
  }
});

test('piano, marimba, bell, and guitar use distinct independently decaying partials', () => {
  for (const [sample, count] of [['piano', 5], ['marimba', 2], ['bell', 4], ['guitar', 5]]) {
    const { ctx } = voice(sample, 'melody');
    assert.equal(ctx.oscillators.length, count);
    const partials = ctx.gains.slice(1);
    const ends = partials.map(node => node.gain.events.at(-1)[2]);
    assert.equal(new Set(ends).size, count, 'Each partial has its own decay');
    assert.ok(ends[0] > ends.at(-1), 'High partials decay before the fundamental');
    if (sample === 'bell') {
      const fundamental = ctx.oscillators[0].frequency.events[0][1];
      assert.ok(ctx.oscillators.slice(1).every(osc => !Number.isInteger(osc.frequency.events[0][1] / fundamental)));
    }
  }
});

test('sub and 808 add phone-range upper harmonics without a register shift', () => {
  for (const sample of ['sub', '808']) {
    const { ctx } = voice(sample, 'bass', {}, 36);
    const pitch = ctx.oscillators.map(osc => osc.frequency.events.at(-1)[1]);
    assert.equal(pitch[1], pitch[0] * 2);
    assert.equal(pitch[2], pitch[0] * 3);
  }
});

test('master gain precedes gentle compression, clean gain, and bounded soft peaks', () => {
  const engine = new AudioEngine();
  engine.ctx = new StubAudioContext();
  engine.initOutput();
  assert.equal(engine.master.gain.value, 0.85);
  assert.deepEqual(engine.master.connections, [engine.protection]);
  assert.deepEqual(engine.protection.connections, [engine.outputGain]);
  assert.deepEqual(engine.outputGain.connections, [engine.peakInput]);
  assert.deepEqual(engine.peakInput.connections, [engine.peakProtection]);
  assert.deepEqual(engine.peakProtection.connections, [engine.ctx.destination]);
  assert.equal(engine.outputGain.gain.value, 2.1);
  assert.equal(engine.peakInput.gain.value, 1 / 8);
  assert.equal(engine.protection.threshold.value, -3);
  assert.equal(engine.protection.ratio.value, 3);
  assert.equal(engine.protection.knee.value, 6);
  assert.equal(engine.protection.attack.value, 0.006);
  assert.equal(engine.protection.release.value, 0.12);
  const curve = engine.peakProtection.curve;
  assert.equal(curve[(curve.length - 1) / 2], 0, 'Zero input must remain silent');
  for (let i = 0; i < curve.length; i++) {
    const x = (i / (curve.length - 1) * 2 - 1) * 8;
    assert.ok(Math.abs(curve[i]) <= 0.951);
    assert.ok(Math.abs(curve[i] + curve[curve.length - 1 - i]) < 1e-6);
    if (Math.abs(x) <= 0.65) assert.ok(Math.abs(curve[i] - x) < 1e-6, 'No change below the peak knee');
    if (i) assert.ok(curve[i] >= curve[i - 1], 'No folds in the transfer curve');
  }
  engine.master.gain.value = 0.3;
  engine.ensure();
  assert.equal(engine.master.gain.value, 0.3);
});

test('offline rendering never calls live resume', () => {
  const engine = new AudioEngine();
  engine.ctx = new StubAudioContext();
  engine.ctx.state = 'suspended';
  engine.ctx.startRendering = () => {};
  engine.ctx.resume = () => assert.fail('Offline contexts must not resume');
  engine.ensure();
});

function reaches(start, target, visited = new Set()) {
  if (start === target) return true;
  if (visited.has(start)) return false;
  visited.add(start);
  return (start.connections ?? []).some(node => reaches(node, target, visited));
}

for (const sample of ['kick', 'snare', 'hat', 'clap', 'tom', 'rim', 'perc', 'shaker']) {
  test(`drum/${sample}: isolated FX routing and scheduled stops`, () => {
    const engine = new AudioEngine();
    const ctx = new StubAudioContext();
    engine.ctx = ctx;
    engine.initOutput();
    const master = engine.master;
    const fx = { type: 'filter', amt: 0.02 };
    engine.playDrum(sample, { fx });
    const filter = ctx.filters[0];
    assert.equal(filter.frequency.value, 480);
    const sources = [...ctx.oscillators, ...ctx.sources];
    assert.ok(sources.length);
    for (const source of sources) {
      assert.ok(reaches(source, filter), 'Every drum source must pass through FX');
      assert.ok(reaches(source, master));
      assert.deepEqual(source.starts, [3]);
      assert.equal(source.stops.length, 1);
      assert.ok(source.stops[0] > 3 && source.stops[0] < 4);
    }
    assert.equal(engine.master, master);
    assert.deepEqual(master.connections, [engine.protection]);
    assert.deepEqual(fx, { type: 'filter', amt: 0.02 });
    const offset = ctx.oscillators.length;
    engine.playDrum('kick');
    const drySource = ctx.oscillators[offset];
    assert.ok(!reaches(drySource, filter), 'The next dry hit must not share wet routing');
    assert.ok(reaches(drySource, master));
  });
}

test('direct drum calls resolve their output after context initialization', () => {
  const engine = new AudioEngine();
  const ctx = new StubAudioContext();
  engine.ensure = () => { engine.ctx = ctx; engine.master ??= ctx.node(); };
  engine.kick();
  assert.ok(reaches(ctx.oscillators[0], engine.master));
});
