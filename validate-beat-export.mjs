// Check native offline export and WAV decoding without microphone capture.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const url = process.argv[2] || 'https://teenage-engineering-emulator.vercel.app/';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage();
  await page.goto(url, { waitUntil: 'networkidle' });
  const results = await page.evaluate(async () => {
    const { renderBeat } = await import('./beat-export.js');
    const { createState, BASS_SAMPLES, MELODY_SAMPLES } = await import('./logic.js');
    const decoder = new window.OfflineAudioContext(2, 1, 44100);
    const note = (step, cat, group, sample, midi) => ({ step, cat, group, sample, midi, pad: 0 });
    const measure = (data, start = 0, end = data.length / 44100) => {
      let energy = 0, peak = 0, count = 0;
      for (let i = Math.floor(start * 44100); i < Math.min(data.length, Math.floor(end * 44100)); i++) {
        if (!Number.isFinite(data[i])) throw new Error('Non-finite audio sample');
        energy += data[i] ** 2; peak = Math.max(peak, Math.abs(data[i])); count++;
      }
      return { peak, rms: Math.sqrt(energy / Math.max(1, count)) };
    };
    async function render(state, masterGain = 0.85) {
      let raw;
      const blob = await renderBeat(state, {
        masterGain,
        contextFactory: settings => {
          const ctx = new window.OfflineAudioContext(settings.numberOfChannels, settings.length, settings.sampleRate);
          ctx.resume = () => { throw new Error('Offline context must not resume'); };
          const start = ctx.startRendering.bind(ctx);
          ctx.startRendering = async () => { raw = await start(); return raw; };
          return ctx;
        },
      });
      const wav = await blob.arrayBuffer();
      const decoded = await decoder.decodeAudioData(wav.slice(0));
      return { blob, decoded, raw, bytes: wav.byteLength };
    }
    const state = createState();
    state.scenes = [[note(0, 'drums', 'A', 'kick')], [note(4, 'bass', 'B', 'sub', 47)]];
    state.scene = [note(8, 'melody', 'C', 'piano', 72), note(15, 'drums', 'A', 'snare')];
    const pattern = await render(state);
    const patternMetrics = {
      channels: pattern.decoded.numberOfChannels, rate: pattern.decoded.sampleRate, duration: pattern.decoded.duration,
      early: measure(pattern.decoded.getChannelData(0), 0, 0.1).rms,
      late: measure(pattern.decoded.getChannelData(0), 1.875, 2).rms,
    };
    const drums = [];
    for (const sample of ['snare', 'hat', 'clap', 'shaker']) {
      const s = createState(); s.scene = [note(0, 'drums', 'A', sample)];
      const result = await render(s);
      drums.push({ sample, rms: measure(result.decoded.getChannelData(0)).rms });
    }
    const micState = createState();
    const mic = decoder.createBuffer(1, 6 * 44100, 44100);
    const data = mic.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      const edge = Math.min(1, i / 441, (data.length - 1 - i) / 441);
      data[i] = 0.2 * Math.sin(2 * Math.PI * 330 * i / 44100) * edge;
    }
    micState.groups.D[0] = { cat: 'sample', sample: 'voice', buffer: mic };
    micState.scene = [note(15, 'sample', 'D', 'voice', 84)];
    micState.fx.D = { type: 'delay', amt: 0.8 };
    const microphone = await render(micState);
    const end = 1.875 + mic.duration;
    const micMetrics = {
      duration: microphone.decoded.duration, type: microphone.blob.type,
      channels: [0, 1].map(ch => measure(microphone.decoded.getChannelData(ch)).rms),
      before: measure(microphone.decoded.getChannelData(0), 0, 1.8).peak,
      long: measure(microphone.decoded.getChannelData(0), 6, 7).rms,
      echo: measure(microphone.decoded.getChannelData(0), end + 0.08, end + 0.4).rms,
      final: measure(microphone.decoded.getChannelData(0), microphone.decoded.duration - 0.05).peak,
    };
    const effects = [];
    for (const type of ['reverb', 'distortion', 'chorus', 'filter', 'compressor']) {
      const s = createState(); s.scene = [note(15, 'melody', 'C', 'bell', 71)]; s.fx.C = { type, amt: 0.8 };
      const result = await render(s);
      effects.push({ type, duration: result.decoded.duration, rms: measure(result.decoded.getChannelData(0)).rms });
    }
    const stress = createState();
    for (let layer = 0; layer < 5; layer++) {
      stress.scenes.push([
        ...BASS_SAMPLES.map(sample => note(0, 'bass', 'B', sample, 36)),
        ...MELODY_SAMPLES.map(sample => note(0, 'melody', 'C', sample, 60)),
        note(0, 'drums', 'A', 'kick'), note(0, 'drums', 'A', 'snare'),
      ]);
    }
    stress.fx.B = { type: 'distortion', amt: 1 };
    const loud = await render(stress, 1), quiet = await render(stress, 0);
    return {
      pattern: patternMetrics, drums, microphone: micMetrics, effects,
      stressPeak: Math.max(...[0, 1].map(ch => measure(loud.raw.getChannelData(ch)).peak)),
      decodedStressPeak: measure(loud.decoded.getChannelData(0)).peak,
      zeroPeak: measure(quiet.decoded.getChannelData(0)).peak,
    };
  });
  assert.equal(results.pattern.channels, 2); assert.equal(results.pattern.rate, 44100);
  assert.ok(results.pattern.duration >= 2); assert.ok(results.pattern.early > 0.001); assert.ok(results.pattern.late > 0.001);
  for (const drum of results.drums) assert.ok(drum.rms > 0.0001, `${drum.sample}: noise signal`);
  const mic = results.microphone;
  assert.equal(mic.type, 'audio/wav'); assert.ok(mic.duration > 10);
  for (const rms of mic.channels) assert.ok(rms > 0.01);
  assert.equal(mic.before, 0); assert.ok(mic.long > 0.01); assert.ok(mic.echo > 0.001); assert.ok(mic.final < 0.0001);
  for (const fx of results.effects) assert.ok(fx.rms > 0.0001, `${fx.type}: signal`);
  assert.ok(results.effects.find(fx => fx.type === 'reverb').duration >= 1.875 + 1.55 + 1.1);
  assert.ok(results.stressPeak > 0.5 && results.stressPeak < 0.96);
  assert.ok(results.decodedStressPeak < 0.96); assert.equal(results.zeroPeak, 0);
  console.log(JSON.stringify(results, null, 2));
  console.log('Native offline export PASS: PCM stereo, layers, noise drums, microphone and FX tails, output protection, zero volume.');
  console.log('Waveform checks do not prove physical iPhone or Safari behavior.');
} finally {
  await browser.close();
}
