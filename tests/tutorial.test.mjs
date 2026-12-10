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
    gain: param(), frequency: param(), delayTime: param(), threshold: param(), ratio: param(), knee: param(), attack: param(), release: param(), Q: param(),
    type: '', buffer: null,
    connect() { return this; }, disconnect() {}, start() {}, stop() {},
  });
  class AudioContextStub {
    constructor() { this.currentTime = 0; this.sampleRate = 44100; this.state = 'running'; this.destination = node(); }
    resume() {}
    createGain() { return node(); }
    createOscillator() { return node(); }
    createBuffer(ch, len) {
      const channels = Array.from({ length: ch }, () => new Float32Array(len));
      return { duration: len / this.sampleRate, length: len, sampleRate: this.sampleRate, numberOfChannels: ch, getChannelData: i => channels[i] };
    }
    async decodeAudioData() { return this.createBuffer(1, 44100); }
    createBufferSource() { return node(); }
    createBiquadFilter() { return node(); }
    createDelay() { return node(); }
    createConvolver() { return node(); }
    createWaveShaper() { return node(); }
    createDynamicsCompressor() { return node(); }
  }
  dom.window.Blob = globalThis.Blob;
  Object.defineProperty(dom.window.navigator, 'mediaDevices', { configurable: true, value: {
    getUserMedia: async () => ({ getTracks: () => [{ stop() {} }] }),
  } });
  dom.window.MediaRecorder = class {
    state = 'inactive';
    mimeType = 'audio/webm';
    static isTypeSupported() { return true; }
    start() { this.state = 'recording'; Promise.resolve().then(() => this.onstart?.()); }
    stop() {
      this.state = 'inactive';
      Promise.resolve().then(() => {
        this.ondataavailable?.({ data: new dom.window.Blob([new Uint8Array([1, 2, 3])], { type: this.mimeType }) });
        this.onstop?.();
      });
    }
  };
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

function installOfflineExport(dom, renderBuffer) {
  dom.window.File = globalThis.File;
  dom.window.OfflineAudioContext = class extends dom.window.AudioContext {
    constructor(channels, length, rate) {
      super();
      this.sampleRate = rate;
      this.buffer = this.createBuffer(channels, length);
    }
    startRendering() { return renderBuffer ? renderBuffer(this.buffer) : Promise.resolve(this.buffer); }
  };
}

function finishedBeat(state, click) {
  state.stepIdx = 16;
  state.scenes = [[{ group: 'A', cat: 'drums', sample: 'kick', pad: 6, step: 0 }]];
  click(document.getElementById('btn-main'));
}

function browserDownloads(dom) {
  const result = { files: [], downloads: [], revoked: [], cleanups: [] };
  dom.window.URL.createObjectURL = blob => { result.files.push(blob); return 'blob:finished-beat'; };
  dom.window.URL.revokeObjectURL = url => result.revoked.push(url);
  const click = dom.window.HTMLAnchorElement.prototype.click;
  dom.window.HTMLAnchorElement.prototype.click = function () {
    if (this.download) result.downloads.push({ name: this.download, url: this.href });
    else click.call(this);
  };
  const timeout = dom.window.setTimeout.bind(dom.window);
  dom.window.setTimeout = (fn, delay) => {
    if (delay === 30000) { result.cleanups.push(fn); return 0; }
    return timeout(fn, delay);
  };
  return result;
}

test('one download tap saves a WAV without changing Congratulations or opening app sharing', async () => {
  const dom = setup();
  installOfflineExport(dom);
  const downloads = browserDownloads(dom);
  let shares = 0;
  dom.window.navigator.canShare = () => true;
  dom.window.navigator.share = async () => { shares++; };
  const { state } = await importApp();
  finishedBeat(state, clickSetup(dom).click);
  const link = document.getElementById('download-beat');
  const hint = document.querySelector('.tut-hint').textContent;
  link.click();
  assert.equal(state.exportStatus, 'preparing');
  assert.equal(link.hidden, false);
  assert.equal(document.querySelector('.tut-hint').textContent, hint);
  await sleep(0);
  assert.equal(downloads.downloads.length, 1);
  assert.deepEqual(downloads.downloads[0], { name: 'ep133-beat.wav', url: 'blob:finished-beat' });
  assert.equal(downloads.files[0].type, 'audio/wav');
  const header = new DataView(await downloads.files[0].arrayBuffer());
  assert.equal(header.getUint32(24, true), 44100);
  assert.equal(header.getUint16(22, true), 2);
  assert.equal(state.exportStatus, 'idle');
  assert.equal(document.querySelector('.tut-hint').textContent, hint);
  assert.equal(shares, 0);
  downloads.cleanups.forEach(cleanup => cleanup());
  assert.deepEqual(downloads.revoked, ['blob:finished-beat']);
});

test('repeat taps during WAV preparation do not start another render or download', async () => {
  const dom = setup();
  let finish, rendered, renders = 0;
  installOfflineExport(dom, buffer => {
    rendered = buffer; renders++;
    return new Promise(resolve => { finish = resolve; });
  });
  const downloads = browserDownloads(dom);
  const { state } = await importApp();
  finishedBeat(state, clickSetup(dom).click);
  const link = document.getElementById('download-beat');
  link.click();
  link.click();
  assert.equal(renders, 1);
  assert.equal(downloads.downloads.length, 0);
  assert.match(document.querySelector('.tut-hint').textContent, /^Congratulations!/);
  finish(rendered);
  await sleep(0);
  assert.equal(downloads.downloads.length, 1);
  assert.equal(state.exportStatus, 'idle');
});

test('reset ignores a WAV preparation result that arrives later', async () => {
  const dom = setup();
  let finish, rendered;
  installOfflineExport(dom, buffer => { rendered = buffer; return new Promise(resolve => { finish = resolve; }); });
  const downloads = browserDownloads(dom);
  const { state } = await importApp();
  finishedBeat(state, clickSetup(dom).click);
  document.getElementById('download-beat').click();
  assert.equal(state.exportStatus, 'preparing');
  document.getElementById('reset-btn').click();
  finish(rendered);
  await sleep(0);
  assert.equal(state.exportStatus, 'idle');
  assert.equal(document.getElementById('download-beat').hidden, true);
  assert.equal(downloads.downloads.length, 0);
});

test('failed download keeps Congratulations and permits a one-tap retry', async () => {
  const dom = setup();
  const downloads = browserDownloads(dom);
  const { state } = await importApp();
  finishedBeat(state, clickSetup(dom).click);
  document.getElementById('download-beat').click();
  await sleep(0);
  assert.equal(state.exportStatus, 'error');
  assert.match(document.querySelector('.tut-hint').textContent, /^Congratulations!.*Download failed/);
  installOfflineExport(dom);
  document.getElementById('download-beat').click();
  await sleep(0);
  assert.equal(state.exportStatus, 'idle');
  assert.equal(downloads.downloads.length, 1);
});

test('a fresh project keeps the guide closed until Learn is selected', async () => {
  const dom = setup();
  await importApp();
  const { click, pad } = clickSetup(dom);
  const toggle = document.getElementById('tut-toggle');
  assert.equal(document.body.classList.contains('tutorial-open'), false);
  assert.equal(toggle.textContent, 'Learn');
  assert.equal(toggle.getAttribute('aria-expanded'), 'false');
  click(pad(0));
  assert.equal(document.body.classList.contains('tutorial-open'), false);
  toggle.click();
  assert.equal(document.body.classList.contains('tutorial-open'), true);
  assert.equal(toggle.textContent, '×');
  toggle.click();
  assert.equal(toggle.textContent, 'Learn');
  assert.equal(document.body.classList.contains('tutorial-open'), false);
});

test('Free Play closes the guide without removing sounds or notes', async () => {
  setup();
  const { state } = await importApp();
  state.groups.A[6] = { cat: 'drums', sample: 'kick' };
  const pending = { group: 'A', cat: 'drums', sample: 'kick', step: 0, pad: 6 };
  state.scene = [pending];
  document.getElementById('tut-toggle').click();
  document.querySelector('[data-path="free"]').click();
  assert.equal(state.path, 'free');
  assert.equal(document.body.classList.contains('tutorial-open'), false);
  assert.equal(document.getElementById('tut-toggle').textContent, 'Learn');
  assert.equal(state.groups.A[6].sample, 'kick');
  assert.deepEqual(state.scene, [pending]);
  document.getElementById('tut-toggle').click();
  document.querySelector('[data-path="7.2"]').click();
  assert.equal(document.body.classList.contains('tutorial-open'), true);
  assert.equal(state.path, '7.2');
});

test('reset does not automatically open the guide', async () => {
  setup();
  const { state } = await importApp();
  document.getElementById('reset-btn').click();
  assert.equal(state.stepIdx, 0);
  assert.equal(document.body.classList.contains('tutorial-open'), false);
  assert.equal(document.getElementById('tut-toggle').textContent, 'Learn');
});

test('selecting a project does not automatically open the guide', async () => {
  const dom = setup();
  const { state } = await importApp();
  const { click, pad } = clickSetup(dom);
  click(document.getElementById('btn-main'));
  click(pad(5));
  assert.equal(state.projectSelected, true);
  assert.equal(document.body.classList.contains('tutorial-open'), false);
});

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
  click(document.querySelector('[data-group="A"]'));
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

  // Step 5 — select drums before recording the beat.
  click(document.querySelector('[data-group="A"]'));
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
  await sleep(0);
  assert.ok(state.groups.D.some((p) => p && p.cat === 'sample'));
  assert.ok(state.stepIdx >= 12);

  // Step 13 — add to beat
  click(document.getElementById('btn-main'));
  assert.equal(state.mode, 'main');
  assert.equal(state.stepIdx, 12, 'Returning to MAIN must not skip hearing the sample');
  click(pad(0));
  assert.equal(state.stepIdx, 13);

  // Step 14 — listen to drum FX before choosing to continue.
  click(document.querySelector('[data-group="A"]'));
  click(document.getElementById('btn-fx'));
  assert.equal(state.mode, 'fx');
  click(document.getElementById('btn-play'));
  const fader = document.getElementById('fader');
  assert.ok(fader, 'fader exists');
  fader.value = '60';
  fader.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  click(document.getElementById('btn-plus'));
  assert.ok(Object.values(state.fx).some((f) => f.amt > 0));
  assert.equal(state.stepIdx, 13, 'FX must remain open for comparison');
  assert.match(document.getElementById('tut-hint').textContent, /Listen for space/);
  click(document.getElementById('btn-main'));
  assert.equal(state.stepIdx, 14);

  // Step 15 — return to the voice while the beat continues.
  click(document.querySelector('[data-group="D"]'));
  await sleep(300);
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
  cue('Keep this recording in the beat: select SHIFT, then MAIN (COMMIT).', ['shift']);
  click(document.getElementById('btn-main'));
  assert.equal(state.scenes.length, 0, 'MAIN without SHIFT must not save');
  click(document.getElementById('btn-shift'));
  cue('Keep this recording in the beat: select MAIN (COMMIT).', ['main']);
  assert.equal(state.shift, false, 'SHIFT is no longer held');
  assert.equal(state.scenes.length, 0, 'Selecting SHIFT must not save');
  click(document.getElementById('btn-shift'));
  cue('Keep this recording in the beat: select SHIFT, then MAIN (COMMIT).', ['shift']);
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

test('later tutorial steps accept sequential SHIFT and RECORD combinations', async () => {
  const dom = setup();
  const { state } = await importApp();
  const { click, pad } = clickSetup(dom);
  state.stepIdx = 7;
  state.currentGroup = 'B';
  state.mode = 'keys';
  state.scenes = [[{ group: 'A', pad: 0 }]];
  state.scene = [{ group: 'B', pad: 0, cat: 'bass', sample: 'sub', midi: 36 }];
  click(document.getElementById('btn-shift'));
  assert.equal(state.shiftLatched, true);
  click(document.getElementById('btn-main'));
  assert.equal(state.scenes.length, 2);
  assert.equal(state.stepIdx, 8);
  state.path = '7.2';
  state.stepIdx = 3;
  state.mode = 'main';
  state.currentGroup = 'A';
  state.flags = {};
  state.groups.A[0] = { cat: 'drums', sample: 'kick' };
  click(document.getElementById('btn-shift'));
  click(document.getElementById('btn-minus'));
  assert.equal(state.stepIdx, 4);
  assert.equal(state.shiftLatched, false);
  click(document.getElementById('btn-record'));
  click(pad(0));
  assert.equal(state.stepIdx, 5);
  assert.equal(state.armed, false);
});

test('choosing a sound previews it immediately', async () => {
  const dom = setup();
  const { click, pad } = clickSetup(dom);
  const { AudioEngine } = await import('../audio.js');
  const original = AudioEngine.prototype.playDrum;
  const heard = [];
  AudioEngine.prototype.playDrum = function (sample) { heard.push(sample); };
  try {
    await importApp();
    document.querySelector('[data-path="free"]').click();
    click(document.getElementById('btn-sound'));
    click(document.querySelector('[data-group="A"]'));
    click(pad(6));
    click(document.getElementById('btn-plus'));
    click(document.getElementById('btn-plus'));
    click(document.getElementById('btn-minus'));
    assert.deepEqual(heard, ['kick', 'snare', 'kick']);
  } finally {
    AudioEngine.prototype.playDrum = original;
  }
});

test('sampling supports two taps without holding the dot pad', async () => {
  const dom = setup();
  const { state } = await importApp();
  const { click, pad } = clickSetup(dom);
  state.stepIdx = 11;
  state.mode = 'sample';
  click(document.querySelector('[data-group="D"]'));
  click(pad(9));
  await sleep(0);
  assert.equal(state.sampleStatus, 'recording');
  assert.equal(state.samplingPad, 9, 'The first tap starts recording');
  assert.equal(state.groups.D[9], null);
  click(pad(9));
  await sleep(0);
  assert.equal(state.samplingPad, null);
  assert.equal(state.groups.D[9]?.cat, 'sample', 'The second tap finishes the microphone sample');
  assert.ok(state.groups.D[9].buffer.duration > 0);
  assert.equal(state.stepIdx, 12);
  click(document.getElementById('btn-main'));
  assert.equal(state.stepIdx, 12, 'The sample must still be auditioned');
  click(pad(9));
  assert.equal(state.stepIdx, 13);
});

test('changing modes cancels a tap-started sample', async () => {
  const dom = setup();
  const { state } = await importApp();
  const { click, pad } = clickSetup(dom);
  state.stepIdx = 11;
  state.mode = 'sample';
  click(document.querySelector('[data-group="D"]'));
  click(pad(9));
  assert.equal(state.samplingPad, 9);
  click(document.getElementById('btn-sound'));
  assert.equal(state.samplingPad, null);
  assert.equal(state.groups.D[9], null, 'Cancelling must not create a sample');
});

test('microphone denial shows an error without creating a substitute sample', async () => {
  const dom = setup();
  const { state } = await importApp();
  const { click, pad } = clickSetup(dom);
  const devices = dom.window.navigator.mediaDevices;
  const original = devices.getUserMedia;
  devices.getUserMedia = async () => { throw new dom.window.DOMException('Denied', 'NotAllowedError'); };
  state.stepIdx = 11;
  state.mode = 'sample';
  click(document.querySelector('[data-group="D"]'));
  click(pad(9));
  await sleep(0);
  assert.equal(state.sampleStatus, 'error');
  assert.match(document.getElementById('tut-hint').textContent, /Microphone access blocked/);
  assert.equal(state.groups.D[9], null);
  assert.equal(state.stepIdx, 11);
  devices.getUserMedia = original;
  click(pad(9));
  await sleep(0);
  assert.equal(state.sampleStatus, 'recording', 'Retry must start a new recording');
  click(document.getElementById('btn-main'));
  assert.equal(state.sampleStatus, 'idle');
});

test('early group switches clear old pad feedback and show the new group', async () => {
  const dom = setup();
  const { state } = await importApp();
  const { click, pad } = clickSetup(dom);
  state.stepIdx = 2;
  state.mode = 'sound';
  state.groups.A[6] = { cat: 'drums', sample: 'kick' };
  state.selectedGroups.A = true;
  pad(6).classList.add('flash');
  const check = (group, target, loaded = []) => {
    assert.equal(state.currentGroup, group);
    assert.equal(document.querySelector('#screen .line1').textContent, group);
    assert.deepEqual([...document.querySelectorAll('.hl')].map(el => el.dataset.ctl), [target]);
    assert.deepEqual([...document.querySelectorAll('.recorded')].map(el => el.dataset.ctl), loaded);
    assert.equal(document.querySelectorAll('.flash').length, 0, 'Old bank flashes must clear');
  };
  click(document.querySelector('[data-group="B"]'));
  check('B', 'pad-4');
  click(pad(3)); click(document.getElementById('btn-plus'));
  click(document.querySelector('[data-group="C"]'));
  check('C', 'pad-1');
  click(pad(0)); click(document.getElementById('btn-plus'));
  click(document.querySelector('[data-group="A"]'));
  check('A', 'pad-8', ['pad-7']);
});

for (const [group, setupStep, recordStep, category, sample, index] of [
  ['B', 6, 7, 'bass', 'sub', 3], ['C', 8, 9, 'melody', 'lead', 0],
]) {
  test(`${category} KEYS leads into playable practice without recording or advancing`, async () => {
    const dom = setup();
    const { state } = await importApp();
    const { click, pad } = clickSetup(dom);
    state.stepIdx = setupStep;
    state.mode = 'sound';
    state.groups[group][index] = { cat: category, sample };
    click(document.querySelector(`[data-group="${group}"]`));
    click(pad(index));
    click(document.getElementById('btn-keys'));
    assert.equal(state.stepIdx, recordStep);
    assert.equal(document.getElementById('tut-hint').textContent, `Try ${category} notes on the pads. Select RECORD when ready.`);
    assert.equal(document.querySelectorAll('.hotspot[data-ctl^="pad-"].hl').length, 12);
    assert.equal(document.getElementById('btn-record').classList.contains('hl'), true);
    assert.equal(state.lastNote, null);
    click(pad(0));
    assert.equal(document.querySelector('#screen .line1').textContent, group === 'B' ? 'C2' : 'C4');
    click(pad(1));
    assert.equal(document.querySelector('#screen .line1').textContent, group === 'B' ? 'D2' : 'D4');
    assert.equal(state.scene.length, 0, 'Practice must not record notes');
    assert.equal(state.stepIdx, recordStep, 'Practice must not advance the tutorial');
    assert.equal(state.armed, false);
    click(document.getElementById('btn-record'));
    assert.equal(state.armed, true);
    assert.equal(document.getElementById('tut-hint').textContent, 'Press PLAY.');
  });
}

for (const [group, setupStep, recordStep, category, sample, index] of [
  ['B', 6, 7, 'bass', 'sub', 3], ['C', 8, 9, 'melody', 'lead', 0],
]) {
  test(`${category}: other recordings cannot skip KEYS practice or offer an empty take for commit`, async () => {
    const dom = setup();
    const { state } = await importApp();
    const { click, pad } = clickSetup(dom);
    state.stepIdx = setupStep;
    state.mode = 'sound';
    state.scenes = Array.from({ length: 3 }, () => [{ group: 'A', cat: 'drums', sample: 'kick', step: 0 }]);
    const pending = { group: 'A', cat: 'drums', sample: 'snare', step: 4 };
    state.scene = [pending];
    state.groups[group][index] = { cat: category, sample };
    click(document.querySelector(`[data-group="${group}"]`));
    click(pad(index));
    click(document.getElementById('btn-keys'));
    assert.equal(state.stepIdx, recordStep);
    const practice = `Try ${category} notes on the pads. Select RECORD when ready.`;
    assert.equal(document.getElementById('tut-hint').textContent, practice);
    click(pad(1));
    assert.deepEqual(state.scene, [pending], 'Practice must preserve other notes without adding to them');
    click(document.getElementById('btn-record'));
    click(document.getElementById('btn-play'));
    assert.equal(state.countingIn, true);
    click(document.getElementById('btn-play'));
    assert.equal(state.stepIdx, recordStep);
    assert.equal(document.getElementById('tut-hint').textContent, practice);
    assert.deepEqual(state.scene, [pending]);
  });
}

test('practice has no required note count before recording', async () => {
  const dom = setup();
  const { state } = await importApp();
  const { click, pad } = clickSetup(dom);
  state.stepIdx = 6;
  state.mode = 'sound';
  state.groups.B[3] = { cat: 'bass', sample: 'sub' };
  click(document.querySelector('[data-group="B"]'));
  click(pad(3));
  click(document.getElementById('btn-keys'));
  click(document.getElementById('btn-record'));
  assert.equal(state.lastNote, null);
  assert.equal(state.armed, true);
  assert.equal(document.getElementById('tut-hint').textContent, 'Press PLAY.');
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
  click(document.querySelector('[data-group="A"]'));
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

  // Step 7 — add kick and snare hits at the named positions.
  click(document.getElementById('btn-sound'));
  click(pad(1)); click(document.getElementById('btn-plus'));
  click(document.getElementById('btn-main'));
  for (const [step, padIndex] of [[0, 0], [4, 0], [8, 0], [12, 0], [4, 1], [12, 1]]) {
    while (state.currentStep !== step) click(document.getElementById('btn-plus'));
    click(document.getElementById('btn-record'));
    click(pad(padIndex));
  }
  assert.equal(state.stepIdx, 7);

  // Step 8 — timing / interval
  click(document.getElementById('btn-timing'));
  const knob = document.getElementById('knob-x');
  knob.value = '0';
  knob.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  assert.equal(state.flags.intervalChanged, true);
  assert.equal(state.stepIdx, 8, '7.2 complete');
});
