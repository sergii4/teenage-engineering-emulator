// Verify the rotary knobs respond to pointer drags.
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

const safeLog = (...a) => console.log.apply(console, a);
const dial = document.querySelector('.knob-dial[data-dial="knob-x"]');
const input = document.getElementById('knob-x');

const before = input.value;
safeLog('knob-x value before:', before, 'intervalIdx:', state.intervalIdx);

const ev = (type, y) => dial.dispatchEvent(new win.PointerEvent(type, { clientY: y, bubbles: true, pointerId: 1 }));
ev('pointerdown', 100);
ev('pointermove', 30);   // drag upward -> increase
dial.dispatchEvent(new win.PointerEvent('pointerup', { bubbles: true, pointerId: 1 }));
const after = input.value;
safeLog('knob-x value after upward drag:', after, 'intervalIdx:', state.intervalIdx);

// pointermove on dial without capture: we used setPointerCapture — jsdom disallows; check basic path via dispatch
const yDial = document.querySelector('.knob-dial[data-dial="knob-y"]');
const yInput = document.getElementById('knob-y');
const yBefore = yInput.value;
const yev = (type, y) => yDial.dispatchEvent(new win.PointerEvent(type, { clientY: y, bubbles: true, pointerId: 2 }));
yev('pointerdown', 200);
yev('pointermove', 260); // drag downward -> decrease
yDial.dispatchEvent(new win.PointerEvent('pointerup', { bubbles: true, pointerId: 2 }));
safeLog('knob-y value before/after downward drag:', yBefore, '/', yInput.value);

if (after !== before) { console.log('ok: rotary knobs respond to drags'); process.exit(0); }
else { console.error('FAIL: knob-x did not change on drag'); process.exit(1); }
