// The 7.1 and 7.2 tours — clicks, assertions, step-by-step.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { readFileSync } from 'node:fs';

function setup() {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const dom = new JSDOM(html, { url: 'http://localhost/', pretendToBeVisual: true });

  const param = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {} });
  const node = () => ({
    gain: param(), frequency: param(), delayTime: param(), threshold: param(), ratio: param(), Q: param(),
    type: '', buffer: null,
    connect() { return this; }, disconnect() {}, start() {}, stop() {},
  });
  class AudioContextStub {
    constructor() { this.currentTime = 0; this.sampleRate = 44100; this.state = 'running'; this.destination = node(); }
    resume() {}
    createGain() { return node(); }
    createOscillator() { return node(); }
    createBuffer(ch, len) { return { getChannelData: () => new Float32Array(len) }; }
    createBufferSource() { return node(); }
    createBiquadFilter() { return node(); }
    createDelay() { return node(); }
    createConvolver() { return node(); }
    createWaveShaper() { return node(); }
    createDynamicsCompressor() { return node(); }
  }
  dom.window.AudioContext = AudioContextStub;
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  globalThis.AudioContext = AudioContextStub;
  return dom;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function clickSetup(dom) {
  const win = dom.window;
  const down = (el) => el.dispatchEvent(new win.MouseEvent('pointerdown', { bubbles: true, cancelable: true }));
  const up = (el) => el.dispatchEvent(new win.MouseEvent('pointerup', { bubbles: true, cancelable: true }));
  const click = (el) => { down(el); up(el); };
  const pad = (i) => document.querySelector(`.hotspot[data-ctl="pad-${i + 1}"]`);
  return { down, up, click, pad };
}

async function importApp() {
  // fresh module each time — fresh state
  const url = new URL('../app.js', import.meta.url);
  url.search = `?t=${Date.now()}`;
  return import(url.href);
}

test('7.1 — make a beat from scratch — every step advances in order', async () => {
  const dom = setup();
  const { state } = await importApp();
  const { down, up, click, pad } = clickSetup(dom);
  const sleepMs = 100;

  // Step 1 — new project (MAIN + pad 6)
  down(document.getElementById('btn-main'));
  down(pad(5)); up(pad(5)); up(document.getElementById('btn-main'));
  await sleep(sleepMs);
  assert.equal(state.projectSelected, true, 'MAIN + pad 6 selected empty project');
  assert.equal(state.stepIdx, 1, 'step 1 advanced after project selected');

  // Step 2 — load sounds in group A
  click(document.getElementById('btn-sound'));
  assert.equal(state.mode, 'sound');
  for (let i = 0; i < 4; i++) { down(pad(i)); up(pad(i)); click(document.getElementById('btn-plus')); }
  assert.equal(state.groups.A.filter((p) => p && p.cat === 'drums').length, 4);
  assert.ok(state.stepIdx >= 2);

  // Step 3 — group B bass, group C melody, group D empty
  document.querySelector('[data-group="B"]').dispatchEvent(new dom.window.MouseEvent('pointerdown', { bubbles: true }));
  down(pad(0)); up(pad(0)); click(document.getElementById('btn-plus'));
  document.querySelector('[data-group="C"]').dispatchEvent(new dom.window.MouseEvent('pointerdown', { bubbles: true }));
  down(pad(0)); up(pad(0)); click(document.getElementById('btn-plus'));
  assert.ok(state.groups.B[0]?.cat === 'bass');
  assert.ok(state.groups.C[0]?.cat === 'melody');
  assert.ok(state.groups.D.every((p) => !p));
  assert.ok(state.stepIdx >= 3);

  // Step 4 — main mode
  click(document.getElementById('btn-main'));
  assert.equal(state.mode, 'main');
  assert.ok(state.stepIdx >= 4);

  // Step 5 — record beat
  click(document.getElementById('btn-record'));
  click(document.getElementById('btn-play'));
  await sleep(2300);
  down(pad(0)); up(pad(0));
  click(document.getElementById('btn-play'));
  down(document.getElementById('btn-shift')); down(document.getElementById('btn-main'));
  up(document.getElementById('btn-main')); up(document.getElementById('btn-shift'));
  assert.ok(state.scenes.length >= 1, 'beat committed');
  assert.ok(state.stepIdx >= 5);

  // Step 6 — pattern length
  down(document.getElementById('btn-record'));
  click(document.getElementById('btn-plus'));
  up(document.getElementById('btn-record'));
  assert.ok(state.patternSteps > 16);
  assert.ok(state.stepIdx >= 6);

  // Step 7 — bassline
  document.querySelector('[data-group="B"]').dispatchEvent(new dom.window.MouseEvent('pointerdown', { bubbles: true }));
  down(pad(0)); up(pad(0));
  click(document.getElementById('btn-keys'));
  assert.equal(state.mode, 'keys');
  assert.ok(state.stepIdx >= 7);

  // Step 8 — record bassline
  click(document.getElementById('btn-play')); await sleep(100); click(document.getElementById('btn-play'));
  click(document.getElementById('btn-record'));
  click(document.getElementById('btn-play'));
  await sleep(2300);
  down(pad(0)); up(pad(0));
  click(document.getElementById('btn-play'));
  down(document.getElementById('btn-shift')); down(document.getElementById('btn-main'));
  up(document.getElementById('btn-main')); up(document.getElementById('btn-shift'));
  assert.ok(state.scenes.length >= 2, 'bassline committed');
  assert.ok(state.stepIdx >= 8);

  // Step 9 — melody
  document.querySelector('[data-group="C"]').dispatchEvent(new dom.window.MouseEvent('pointerdown', { bubbles: true }));
  down(pad(0)); up(pad(0));
  click(document.getElementById('btn-keys'));
  assert.equal(state.mode, 'keys');
  assert.ok(state.stepIdx >= 9);

  // Step 10 — record melody
  click(document.getElementById('btn-play')); await sleep(100); click(document.getElementById('btn-play'));
  click(document.getElementById('btn-record'));
  click(document.getElementById('btn-play'));
  await sleep(2300);
  down(pad(0)); up(pad(0));
  click(document.getElementById('btn-play'));
  down(document.getElementById('btn-shift')); down(document.getElementById('btn-main'));
  up(document.getElementById('btn-main')); up(document.getElementById('btn-shift'));
  assert.ok(state.scenes.length >= 3, 'melody committed');
  assert.ok(state.stepIdx >= 10);

  // Step 11 — sample mode
  document.querySelector('[data-group="D"]').dispatchEvent(new dom.window.MouseEvent('pointerdown', { bubbles: true }));
  click(document.getElementById('btn-sample'));
  assert.equal(state.mode, 'sample');
  assert.equal(state.currentGroup, 'D');
  assert.ok(state.stepIdx >= 11);

  // Step 12 — record sample
  down(pad(0)); await sleep(500); up(pad(0));
  assert.ok(state.groups.D.some((p) => p && p.cat === 'sample'));
  assert.ok(state.stepIdx >= 12);

  // Step 13 — add to beat
  click(document.getElementById('btn-main'));
  assert.equal(state.mode, 'main');
  assert.ok(state.stepIdx >= 13);

  // Step 14 — FX
  click(document.getElementById('btn-fx'));
  assert.equal(state.mode, 'fx');
  const fader = document.getElementById('fader');
  assert.ok(fader, 'fader exists');
  fader.value = '60';
  fader.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  click(document.getElementById('btn-plus'));
  assert.ok(Object.values(state.fx).some((f) => f.amt > 0));
  assert.ok(state.stepIdx >= 14);

  // Step 15 — punch-in
  click(document.getElementById('btn-play')); await sleep(300);
  down(document.getElementById('btn-fx')); down(pad(0)); up(pad(0)); up(document.getElementById('btn-fx'));
  click(document.getElementById('btn-play'));
  assert.equal(state.flags.punchIn, true);
  assert.ok(state.stepIdx >= 15);

  // Step 16 — commit beat
  down(document.getElementById('btn-shift')); down(document.getElementById('btn-main'));
  up(document.getElementById('btn-main')); up(document.getElementById('btn-shift'));
  assert.ok(state.scenes.length >= 4, 'beat committed');
  assert.equal(state.stepIdx, 16, 'tutorial complete');
});

test('step 5 guides each action and saves with separate SHIFT and MAIN presses', async () => {
  const dom = setup();
  const { state } = await importApp();
  const { click, pad } = clickSetup(dom);
  state.stepIdx = 4;
  state.groups.A[0] = { cat: 'drums', sample: 'kick' };
  click(document.querySelector('[data-group="A"]'));
  const cue = (hint, controls) => {
    assert.equal(document.getElementById('tut-hint').textContent, hint);
    assert.deepEqual([...document.querySelectorAll('.hl')].map(el => el.dataset.ctl).sort(), [...controls].sort());
  };
  cue('Press RECORD.', ['record']);
  click(document.getElementById('btn-record'));
  cue('Press PLAY.', ['play']);
  click(document.getElementById('btn-play'));
  cue('Wait for four clicks.', []);
  click(pad(0));
  assert.equal(state.scene.length, 0, 'Count-in taps must not record');
  await sleep(1700);
  cue('Play drum pads. Press PLAY when done.', ['pad-1', 'play']);
  click(pad(0));
  assert.equal(state.scene.length, 1);
  click(document.getElementById('btn-play'));
  cue('Press SHIFT to prepare to save.', ['shift']);
  click(document.getElementById('btn-main'));
  assert.equal(state.scenes.length, 0, 'MAIN without SHIFT must not save');
  click(document.getElementById('btn-shift'));
  cue('Press MAIN to save. Press SHIFT to cancel.', ['main', 'shift']);
  assert.equal(state.shift, false, 'SHIFT is no longer held');
  assert.equal(state.scenes.length, 0, 'Selecting SHIFT must not save');
  click(document.getElementById('btn-shift'));
  cue('Press SHIFT to prepare to save.', ['shift']);
  click(document.getElementById('btn-shift'));
  click(document.getElementById('btn-main'));
  assert.equal(state.scenes.length, 1);
  assert.equal(state.shiftLatched, false);
  assert.equal(state.stepIdx, 5);
});

test('step 5 save selection clears on reset and path change', async () => {
  const dom = setup();
  const { state } = await importApp();
  const { click } = clickSetup(dom);
  for (const target of ['#reset-btn', '[data-path="free"]']) {
    state.path = '7.1';
    state.stepIdx = 4;
    state.scene = [{ group: 'A', pad: 0 }];
    click(document.getElementById('btn-shift'));
    assert.equal(state.shiftLatched, true);
    document.querySelector(target).click();
    assert.equal(state.shiftLatched, false);
    assert.equal(state.shift, false);
  }
  state.path = '7.1';
  state.stepIdx = 4;
  state.scene = [{ group: 'A', pad: 0 }];
  click(document.getElementById('btn-shift'));
  assert.equal(state.shiftLatched, true);
  click(document.getElementById('btn-sound'));
  assert.equal(state.shiftLatched, false, 'Changing mode must cancel a pending save');
  click(document.getElementById('btn-main'));
  assert.equal(state.scenes.length, 0, 'Returning from SOUND must not save');
});

test('7.2 — sequencing a beat from scratch — step navigation works', async () => {
  const dom = setup();
  const { state } = await importApp();
  const { down, up, click, pad } = clickSetup(dom);
  const tabs = document.querySelector('[data-path="7.2"]');
  tabs.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  assert.equal(state.path, '7.2');

  // Step 1 — new project (MAIN + pad 6)
  down(document.getElementById('btn-main'));
  down(pad(5)); up(pad(5)); up(document.getElementById('btn-main'));
  await sleep(100);
  assert.equal(state.stepIdx, 1);

  // Step 2 — load sounds
  click(document.getElementById('btn-sound'));
  for (let i = 0; i < 4; i++) { down(pad(i)); up(pad(i)); click(document.getElementById('btn-plus')); }
  assert.equal(state.groups.A.filter((p) => p && p.cat === 'drums').length, 4);
  assert.ok(state.stepIdx >= 2);

  // Step 3 — main mode
  click(document.getElementById('btn-main'));
  assert.equal(state.mode, 'main');
  assert.ok(state.stepIdx >= 3);

  // Step 4 — step 1 via SHIFT + minus
  down(document.getElementById('btn-shift'));
  click(document.getElementById('btn-minus'));
  up(document.getElementById('btn-shift'));
  assert.equal(state.currentStep, 0);
  assert.ok(state.stepIdx >= 4);

  // Step 5 — record to a step
  down(document.getElementById('btn-record'));
  down(pad(0)); up(pad(0));
  up(document.getElementById('btn-record'));
  assert.equal(state.flags.stepSequenced, true);
  assert.ok(state.stepIdx >= 5);

  // Step 6 — navigate
  click(document.getElementById('btn-plus'));
  assert.equal(state.currentStep, 1);
  assert.equal(state.flags.navigated, true);
  assert.ok(state.stepIdx >= 6);

  // Step 7 — add drums
  down(document.getElementById('btn-record'));
  for (let i = 0; i < 5; i++) { down(pad(i % 4)); up(pad(i % 4)); }
  up(document.getElementById('btn-record'));
  assert.ok(state.scene.length >= 5);
  assert.ok(state.stepIdx >= 7);

  // Step 8 — timing / interval
  click(document.getElementById('btn-timing'));
  const knob = document.getElementById('knob-x');
  knob.value = '0';
  knob.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  assert.equal(state.flags.intervalChanged, true);
  assert.equal(state.stepIdx, 8, '7.2 complete');
});
