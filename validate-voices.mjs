// Render native Web Audio to check signal levels, voice differences, and output protection.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const url = process.argv[2] || 'http://127.0.0.1:8173/';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage();
  await page.goto(url, { waitUntil: 'networkidle' });
  const results = await page.evaluate(async () => {
    const { AudioEngine } = await import('./audio.js');
    const { BASS_SAMPLES, MELODY_SAMPLES, padMidi } = await import('./logic.js');
    function setup(protectedOutput = true, seconds = 2) {
      const context = new window.OfflineAudioContext(1, seconds * 22050, 22050);
      const engine = new AudioEngine();
      engine.ctx = context;
      engine.initOutput();
      engine.noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
      const noise = engine.noise.getChannelData(0);
      let seed = 123456789;
      for (let i = 0; i < noise.length; i++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        noise[i] = seed / 2147483648 - 1;
      }
      if (protectedOutput === 'old') {
        engine.master.disconnect();
        const compressor = context.createDynamicsCompressor();
        for (const [key, value] of Object.entries({ threshold: -12, knee: 6, ratio: 20, attack: 0.002, release: 0.16 })) compressor[key].value = value;
        engine.master.connect(compressor).connect(context.destination);
      } else if (!protectedOutput) {
        engine.master.disconnect();
        engine.master.connect(context.destination);
      }
      return { engine, context };
    }
    function measure(data) {
      let energy = 0, peak = 0, activeEnergy = 0;
      for (let i = 0; i < data.length; i++) {
        const value = data[i];
        energy += value * value;
        peak = Math.max(peak, Math.abs(value));
        if (i < 11025) activeEnergy += value * value;
      }
      return { rms: Math.sqrt(energy / data.length), activeRms: Math.sqrt(activeEnergy / 11025), peak };
    }
    function difference(a, b, normalize = true) {
      const ar = normalize ? measure(a).rms : 1, br = normalize ? measure(b).rms : 1;
      let energy = 0;
      for (let i = 0; i < a.length; i++) energy += (a[i] / ar - b[i] / br) ** 2;
      return Math.sqrt(energy / a.length);
    }
    const voices = [], pairs = [];
    for (const [category, samples] of [['bass', BASS_SAMPLES], ['melody', MELODY_SAMPLES]]) {
      for (const sample of samples) {
        const { engine, context } = setup();
        engine.playNote(sample, padMidi(0, category), category);
        const data = (await context.startRendering()).getChannelData(0);
        voices.push({ category, sample, data, ...measure(data) });
      }
    }
    for (let a = 0; a < voices.length; a++) {
      for (let b = a + 1; b < voices.length; b++) {
        pairs.push({ pair: `${voices[a].category}/${voices[a].sample}:${voices[b].category}/${voices[b].sample}`, difference: difference(voices[a].data, voices[b].data) });
      }
    }
    const comparisons = [];
    for (const pattern of ['single kick', 'repeated kick', 'sparse', 'dense']) {
      const levels = [];
      for (const chain of ['old', true]) {
        const { engine, context } = setup(chain, 6);
        for (let step = 0; step < 32; step++) {
          engine.now = () => step * 0.125;
          if (step % 8 === 0 || (pattern === 'dense' && step % 8 === 6)) engine.playDrum('kick');
          if (pattern === 'single kick') break;
          if (pattern === 'repeated kick') continue;
          if (step % 8 === 4) engine.playDrum('snare');
          if (step % (pattern === 'dense' ? 2 : 4) === (pattern === 'dense' ? 0 : 2)) engine.playDrum('hat');
          if (step % (pattern === 'dense' ? 4 : 8) === 0) engine.playNote('sub', step % 16 < 8 ? 36 : 43, 'bass');
          if (step % (pattern === 'dense' ? 2 : 8) === (pattern === 'dense' ? 0 : 2)) engine.playNote('piano', 60 + [0, 4, 7, 4][Math.floor(step / 2) % 4], 'melody');
        }
        levels.push(measure((await context.startRendering()).getChannelData(0)));
      }
      comparisons.push({ pattern, oldRms: levels[0].rms, newRms: levels[1].rms, rmsRatio: levels[1].rms / levels[0].rms, oldPeak: levels[0].peak, newPeak: levels[1].peak });
    }
    const silence = setup();
    silence.engine.master.gain.value = 0;
    silence.engine.playDrum('kick');
    silence.engine.playDrum('snare');
    silence.engine.playNote('sub', 36, 'bass');
    const silentPeak = measure((await silence.context.startRendering()).getChannelData(0)).peak;
    const mixes = [];
    for (const protectedOutput of [false, true]) {
      const { engine, context } = setup(protectedOutput);
      for (let repeat = 0; repeat < 3; repeat++) {
        for (const sample of BASS_SAMPLES) engine.playNote(sample, 36, 'bass', { fx: { type: 'distortion', amt: 0.8 } });
        for (const sample of MELODY_SAMPLES) engine.playNote(sample, 60, 'melody');
        engine.kick();
      }
      mixes.push({ protectedOutput, ...measure((await context.startRendering()).getChannelData(0)) });
    }
    const drumLevels = [];
    for (const sample of ['kick', 'snare', 'hat', 'clap', 'tom', 'rim', 'perc', 'shaker']) {
      const { engine, context } = setup();
      engine.playDrum(sample);
      drumLevels.push({ sample, ...measure((await context.startRendering()).getChannelData(0)) });
    }
    const drums = [];
    for (const fx of [null, { type: 'filter', amt: 0.02 }]) {
      const { engine, context } = setup();
      engine.playDrum('rim', { fx });
      drums.push((await context.startRendering()).getChannelData(0));
    }
    return { comparisons, silentPeak, drumLevels, voices: voices.map(({ data, ...voice }) => { void data; return voice; }), pairs, mixes, drumDifference: difference(drums[0], drums[1], false), drumDryRms: measure(drums[0]).rms };
  });
  assert.equal(results.voices.length, 13);
  console.table(results.voices);
  for (const result of results.voices) {
    assert.ok(Number.isFinite(result.rms) && result.rms > 0.025, `${result.category}/${result.sample}: level too low`);
    assert.ok(result.peak < 0.98, `${result.category}/${result.sample}: insufficient headroom`);
  }
  const levels = results.voices.map(voice => voice.activeRms);
  assert.ok(Math.max(...levels) / Math.min(...levels) < 4, 'Active voice RMS spread exceeds 12 dB');
  for (const pair of results.pairs) assert.ok(pair.difference > 0.1, `${pair.pair}: duplicate voices`);
  console.table(results.comparisons);
  for (const result of results.comparisons) {
    assert.ok(result.rmsRatio >= 1.5, `${result.pattern}: normal RMS must rise by at least 1.5x`);
    assert.ok(result.newPeak < 0.98, `${result.pattern}: insufficient peak headroom`);
  }
  assert.ok(results.silentPeak < 1e-7, 'Volume zero must remain silent');
  console.table(results.drumLevels);
  for (const result of results.drumLevels) {
    assert.ok(Number.isFinite(result.rms) && result.rms > 0.001, `${result.sample}: missing drum signal`);
    assert.ok(result.peak < 0.98, `${result.sample}: insufficient headroom`);
  }
  console.table(results.mixes);
  const [unprotectedMix, protectedMix] = results.mixes;
  assert.ok(unprotectedMix.peak > 1, 'Stress signal must exceed full scale without protection');
  assert.ok(protectedMix.peak < 0.98, 'Protected mix exceeds headroom target');
  assert.ok(protectedMix.peak < unprotectedMix.peak * 0.5, 'Protection must reduce the mixed peak');
  console.log('Drum FX:', { difference: results.drumDifference, dryRms: results.drumDryRms });
  assert.ok(results.drumDryRms > 0.001, 'Dry drum must be audible');
  assert.ok(results.drumDifference > results.drumDryRms * 0.25, 'Drum FX difference must exceed 25% of dry RMS');
  console.log(`PASS: 13 voices; 78 distinct pairs; protected stress mix; drum FX difference ${results.drumDifference.toFixed(4)}`);
  console.log('Measured digital loudness only; physical phone audio is not verified.');
} finally {
  await browser.close();
}
