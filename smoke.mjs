// Smoke test — real end-to-end click-through of the 7.1 flow.
// Run: node smoke.mjs
import { JSDOM } from 'jsdom';
import { readFileSync } from 'node:fs';

const html = readFileSync('index.html', 'utf8');
const dom = new JSDOM(html, { url: 'http://localhost/', pretendToBeVisual: true });

// ---- AudioContext stub (jsdom has none) ----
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

// ---- load the app ----
const { state } = await import('./app.js');

// ---- helpers ----
const win = dom.window;
function down(el) { el.dispatchEvent(new win.MouseEvent('pointerdown', { bubbles: true, cancelable: true })); }
function up(el) { el.dispatchEvent(new win.MouseEvent('pointerup', { bubbles: true, cancelable: true })); }
function click(el) { down(el); up(el); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function pad(i) { return document.querySelector(`.hotspot[data-ctl="pad-${i + 1}"]`); }
function assert(cond, msg) { if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; } else { console.log('ok:', msg); } }

console.log('--- 7.1 smoke test ---');

// step 1: empty project (already 6 — check it passes)
await sleep(100);
assert(state.stepIdx >= 1, 'step 1 auto-advances (project 6)');

// step 2: sound mode, fill group A with 4 drums
click(document.getElementById('btn-sound'));
assert(state.mode === 'sound', 'SOUND sets sound mode');
for (let i = 0; i < 4; i++) {
  down(pad(i)); up(pad(i));          // select pad
  click(document.getElementById('btn-plus'));  // scroll to first drum
}
assert(state.groups.A.filter(p => p && p.cat === 'drums').length >= 4, '4 drums in group A');

// step 3: group B = bass, group C = melody, D empty
click(document.querySelector('[data-group="B"]'));
down(pad(0)); up(pad(0));
click(document.getElementById('btn-plus'));
click(document.querySelector('[data-group="C"]'));
down(pad(0)); up(pad(0));
click(document.getElementById('btn-plus'));
assert(state.groups.B[0] && state.groups.B[0].cat === 'bass', 'group B has bass');
assert(state.groups.C[0] && state.groups.C[0].cat === 'melody', 'group C has melody');
assert(state.groups.D.every(p => !p), 'group D empty');

// step 4: main mode
click(document.getElementById('btn-main'));
assert(state.mode === 'main', 'MAIN sets main mode');

// step 5: record a beat — tap RECORD, PLAY, hit pads, PLAY, SHIFT+MAIN
click(document.getElementById('btn-record'));  // arm
assert(state.armed === true, 'RECORD arms recording');
click(document.getElementById('btn-play'));    // play with count-in
assert(state.playing === true, 'PLAY starts playback');
await sleep(2400);                             // count-in (4 beats ~2s) + a step
down(pad(0)); up(pad(0));                       // hit kick during recording
assert(state.scene.length >= 1, 'note recorded during playback');
click(document.getElementById('btn-play'));     // stop
assert(state.playing === false, 'PLAY stops playback');
down(document.getElementById('btn-shift'));     // hold shift
down(document.getElementById('btn-main'));      // shift+main -> commit
up(document.getElementById('btn-main'));
up(document.getElementById('btn-shift'));
assert(state.scenes.length >= 1, 'beat committed (scenes >= 1)');

// step 6: pattern length — hold RECORD + +
down(document.getElementById('btn-record'));
click(document.getElementById('btn-plus'));
up(document.getElementById('btn-record'));
assert(state.patternSteps > 16, 'pattern length increased');

// step 7: bassline — group B, keys mode
click(document.querySelector('[data-group="B"]'));
down(pad(0)); up(pad(0));
click(document.getElementById('btn-keys'));
assert(state.mode === 'keys' && state.currentGroup === 'B', 'KEYS mode with group B');

// step 8: record bassline — play, pause, record, commit
click(document.getElementById('btn-play'));
await sleep(100);
click(document.getElementById('btn-play'));     // pause
click(document.getElementById('btn-record'));   // arm
click(document.getElementById('btn-play'));     // play with count-in
await sleep(2400);
down(pad(0)); up(pad(0));
click(document.getElementById('btn-play'));
down(document.getElementById('btn-shift'));
down(document.getElementById('btn-main'));
up(document.getElementById('btn-main'));
up(document.getElementById('btn-shift'));
assert(state.scenes.length >= 2, 'bassline committed (scenes >= 2)');

// step 9: melody — group C, keys mode
click(document.querySelector('[data-group="C"]'));
down(pad(0)); up(pad(0));
click(document.getElementById('btn-keys'));
assert(state.mode === 'keys' && state.currentGroup === 'C', 'KEYS mode with group C');

// step 10: record melody — play, pause, record, commit
click(document.getElementById('btn-play'));
await sleep(100);
click(document.getElementById('btn-play'));
click(document.getElementById('btn-record'));
click(document.getElementById('btn-play'));
await sleep(2400);
down(pad(0)); up(pad(0));
click(document.getElementById('btn-play'));
down(document.getElementById('btn-shift'));
down(document.getElementById('btn-main'));
up(document.getElementById('btn-main'));
up(document.getElementById('btn-shift'));
assert(state.scenes.length >= 3, 'melody committed (scenes >= 3)');

// step 11: sample mode — group D + SAMPLE
click(document.querySelector('[data-group="D"]'));
click(document.getElementById('btn-sample'));
assert(state.mode === 'sample' && state.currentGroup === 'D', 'SAMPLE mode with group D');

// step 12: record sample — hold pad, release
down(pad(0));
await sleep(500);
up(pad(0));
assert(state.groups.D.some(p => p && p.cat === 'sample'), 'sample recorded in group D');

// step 13: back to main — play the sample over the beat
click(document.getElementById('btn-main'));
assert(state.mode === 'main', 'back to main mode');

// step 14: FX — tap FX, fader up, + to switch type
click(document.getElementById('btn-fx'));
assert(state.mode === 'fx', 'FX menu opens');
const fader = document.getElementById('fader');
fader.value = '60';
fader.dispatchEvent(new win.Event('input', { bubbles: true }));
click(document.getElementById('btn-plus'));
assert(Object.values(state.fx).some(f => f.amt > 0), 'FX amount set');

// step 15: punch-in — PLAY, hold FX, press pad
click(document.getElementById('btn-play'));
await sleep(300);
down(document.getElementById('btn-fx'));
down(pad(0)); up(pad(0));
up(document.getElementById('btn-fx'));
click(document.getElementById('btn-play'));
assert(state.flags.punchIn === true, 'punch-in flag set');

// step 16: commit
down(document.getElementById('btn-shift'));
down(document.getElementById('btn-main'));
up(document.getElementById('btn-main'));
up(document.getElementById('btn-shift'));
assert(state.scenes.length >= 4, 'final beat committed (scenes >= 4)');

// tutorial advanced
assert(state.stepIdx >= 4, `tutorial advanced (stepIdx=${state.stepIdx})`);

console.log('--- smoke test done ---');
process.exit(process.exitCode || 0);
