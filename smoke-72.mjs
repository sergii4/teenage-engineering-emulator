// Smoke test — 7.2 sequencing path.
import { JSDOM } from 'jsdom';
import { readFileSync } from 'node:fs';

const html = readFileSync('index.html', 'utf8');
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

const { state } = await import('./app.js');
const win = dom.window;
const down = (el) => el.dispatchEvent(new win.MouseEvent('pointerdown', { bubbles: true, cancelable: true }));
const up = (el) => el.dispatchEvent(new win.MouseEvent('pointerup', { bubbles: true, cancelable: true }));
const click = (el) => { down(el); up(el); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pad = (i) => document.querySelector(`.hotspot[data-ctl="pad-${i + 1}"]`);
const assert = (cond, msg) => { if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; } else { console.log('ok:', msg); } };

console.log('--- 7.2 smoke test ---');

// switch to 7.2 path
document.querySelector('[data-path="7.2"]').dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
assert(state.path === '7.2', '7.2 path selected');

// step 1: empty project (already 6)
await sleep(100);
assert(state.stepIdx >= 1, 'step 1 auto-advances');

// step 2: sound mode, fill group A with 4 drums
click(document.getElementById('btn-sound'));
for (let i = 0; i < 4; i++) {
  down(pad(i)); up(pad(i));
  click(document.getElementById('btn-plus'));
}
assert(state.groups.A.filter(p => p && p.cat === 'drums').length >= 4, '4 drums in group A');

// step 3: main mode
click(document.getElementById('btn-main'));
assert(state.mode === 'main', 'MAIN sets main mode');

// step 4: hold SHIFT + minus -> step 1
down(document.getElementById('btn-shift'));
click(document.getElementById('btn-minus'));
up(document.getElementById('btn-shift'));
assert(state.currentStep === 0 && state.flags.stepOne, 'SHIFT+minus -> step 1');

// step 5: hold RECORD + pad -> record to step
down(document.getElementById('btn-record'));
down(pad(0)); up(pad(0));
up(document.getElementById('btn-record'));
assert(state.flags.stepSequenced === true && state.scene.length >= 1, 'note recorded to step');

// step 6: navigate with + and -
click(document.getElementById('btn-plus'));
assert(state.currentStep === 1 && state.flags.navigated, 'navigated forward');
click(document.getElementById('btn-minus'));
assert(state.currentStep === 0, 'navigated back');

// step 7: add 5+ notes
down(document.getElementById('btn-record'));
for (let i = 0; i < 5; i++) { down(pad(i % 4)); up(pad(i % 4)); }
up(document.getElementById('btn-record'));
assert(state.scene.length >= 5, '5+ notes in scene');

// step 8: TIMING + X knob
click(document.getElementById('btn-timing'));
assert(state.mode === 'timing', 'TIMING mode');
const knob = document.getElementById('knob-x');
knob.value = '0';
knob.dispatchEvent(new win.Event('input', { bubbles: true }));
assert(state.flags.intervalChanged === true && state.intervalIdx === 0, 'interval changed via X knob');

assert(state.stepIdx >= 7, `tutorial advanced (stepIdx=${state.stepIdx})`);
console.log('--- 7.2 smoke test done ---');
process.exit(process.exitCode || 0);
