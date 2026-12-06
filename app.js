// EP–133 K.O.II emulator — state, sequencer, tutorial engine.
import { AudioEngine } from './audio.js';

import {
  SCALE, INTERVALS, BPM,
  createState, stepNotes, TUTORIALS,
  commitScene, navigateStep, increasePattern, cycleFx, scrollSample, changeInterval, recordSample, stepOne,
} from './logic.js';

const audio = new AudioEngine();
export const state = createState();

let playTimer = null;
let countTimer = null;
let sampleRecording = null;

// ---------- helpers ----------
const $ = (id) => document.getElementById(id);
const padsEl = $('pads');
const screenEl = $('screen');
const tutProgress = $('tut-progress');
const tutHint = $('tut-hint');
const tutSteps = $('tut-steps');

function setFlag(name) { state.flags[name] = true; }

// ---------- render ----------
function renderPads() {
  const group = state.currentGroup;
  padsEl.querySelectorAll('.pad').forEach((padEl, i) => {
    const p = state.groups[group][i];
    padEl.querySelector('.name').textContent = p ? p.sample : '';
    padEl.classList.toggle('recorded', !!p);
  });
}

function renderGroups() {
  document.querySelectorAll('.grp').forEach((g) => {
    g.classList.toggle('active', g.dataset.group === state.currentGroup);
  });
}

function renderScreen() {
  const s = state;
  const step = s.currentStep;
  const bar = Math.floor(step / 16) + 1;
  const beat = Math.floor((step % 16) / 4) + 1;
  const sub = (step % 4) + 1;
  const len = 'ln.' + Math.max(1, Math.round(s.patternSteps / 16));
  let l1 = '', l2 = '';
  if (s.mode === 'main') { l1 = `${bar}.${beat}.${sub}`; l2 = `${len}  ${INTERVALS[s.intervalIdx]}`; }
  else if (s.mode === 'sound') {
    const p = s.groups[s.currentGroup][s.currentPad];
    l1 = `${s.currentGroup}${s.currentPad + 1}`;
    l2 = p ? `#${p.sample}` : 'empty';
  } else if (s.mode === 'fx') {
    const fx = s.fx[s.currentGroup];
    l1 = `${s.currentGroup} ${fx.type}`;
    l2 = `${Math.round(fx.amt * 100)}%`;
  } else if (s.mode === 'sample') {
    const p = s.groups[s.currentGroup][s.currentPad];
    l1 = 'sample';
    l2 = p ? 'recorded' : 'ready';
  } else if (s.mode === 'keys') {
    const p = s.groups[s.currentGroup][s.currentPad];
    l1 = 'keys';
    l2 = p ? p.sample : 'empty';
  } else if (s.mode === 'timing') {
    l1 = INTERVALS[s.intervalIdx];
    l2 = 'timing';
  }
  const content = $('screen-content');
  if (content) content.innerHTML = `<div class="line1">${l1}</div><div class="line2">${l2}</div>`;
  screenEl.classList.toggle('rec', s.playing && s.armed);
}

function applyHighlight(ids) {
  document.querySelectorAll('.hl').forEach((el) => el.classList.remove('hl'));
  if (!ids) return;
  ids.forEach((id) => {
    const el = document.querySelector(`[data-ctl="${id}"]`);
    if (el) el.classList.add('hl');
  });
}

function renderTutorial() {
  const steps = state.path === 'free' ? [] : TUTORIALS[state.path];
  const current = steps[state.stepIdx];
  tutProgress.textContent = steps.length
    ? (current ? `Step ${state.stepIdx + 1} of ${steps.length}` : 'Complete')
    : 'Free play';
  tutHint.textContent = state.path === 'free'
    ? 'Free play — experiment with the controls. No validation.'
    : (current ? current.hint : 'Beat complete — try free play or reset.');
  tutSteps.innerHTML = steps.map((s, i) => {
    const cls = i < state.stepIdx ? 'done' : (i === state.stepIdx ? 'current' : '');
    return `<li class="${cls}"><span class="n">${i + 1}</span><span>${s.title}</span></li>`;
  }).join('');
  applyHighlight(current ? current.controls : null);
}

function render() {
  renderPads();
  renderGroups();
  renderScreen();
  renderTutorial();
  checkTutorial();
}

// ---------- tutorial advance ----------
function checkTutorial() {
  const steps = state.path === 'free' ? [] : TUTORIALS[state.path];
  let advanced = false;
  while (state.stepIdx < steps.length) {
    const step = steps[state.stepIdx];
    if (step.check(state)) { state.stepIdx++; advanced = true; }
    else break;
  }
  if (advanced) renderTutorial();
}

// ---------- pads ----------
function flashPad(i) {
  const el = padsEl.children[i];
  if (!el) return;
  el.classList.add('flash');
  setTimeout(() => el.classList.remove('flash'), 160);
}

function audition(pad, padIdx) {
  const group = state.currentGroup;
  if (pad.cat === 'drums') audio.playDrum(pad.sample);
  else if (pad.cat === 'sample') audio.playSampleBlip({ fx: state.fx[group] });
  else audio.playNote(pad.sample, SCALE[0], pad.cat, { fx: state.fx[group] });
}

function onPadDown(i) {
  audio.ensure();
  const s = state;
  if (s.recordHeld && s.mode === 'main') {
    const pad = s.groups[s.currentGroup][i];
    if (pad) {
      const note = { step: s.currentStep, group: s.currentGroup, pad: i, sample: pad.sample, cat: pad.cat };
      s.scene.push(note);
      setFlag('stepSequenced');
      flashPad(i);
      render();
    }
    return;
  }
  if (s.mode === 'sample') { samplePadDown(i); return; }
  if (s.mode === 'keys') {
    s.currentPad = i;
    const pad = s.groups[s.currentGroup][i];
    if (pad) {
      const midi = SCALE[i];
      const punch = s.fxHeld && s.playing;
      audio.playNote(pad.sample, midi, pad.cat, {
        fx: punch ? { type: 'distortion', amt: 0.9 } : s.fx[s.currentGroup],
        punchIn: punch,
      });
      if (punch) {
        setFlag('punchIn');
        const note = { step: s.currentStep, group: s.currentGroup, pad: i, sample: pad.sample, cat: pad.cat, midi };
        s.scene.push(note);
      }
      if (pad.cat === 'sample') setFlag('playedSample');
      if (s.playing && s.armed && !punch) {
        const note = { step: s.currentStep, group: s.currentGroup, pad: i, sample: pad.sample, cat: pad.cat, midi };
        s.scene.push(note);
      }
      flashPad(i);
    }
    render();
    return;
  }
  if (s.mode === 'sound') {
    s.currentPad = i;
    const pad = s.groups[s.currentGroup][i];
    if (pad) audition(pad, i);
    render();
    return;
  }
  // main / fx / timing mode — audition + record
  const pad = s.groups[s.currentGroup][i];
  if (pad) {
    const punch = s.fxHeld && s.playing;
    if (punch) {
      if (pad.cat === 'drums') audio.playDrum(pad.sample);
      else if (pad.cat === 'sample') audio.playSampleBlip({ fx: { type: 'distortion', amt: 0.9 } });
      else audio.playNote(pad.sample, SCALE[0], pad.cat, { fx: { type: 'distortion', amt: 0.9 }, punchIn: true });
      setFlag('punchIn');
      const note = { step: s.currentStep, group: s.currentGroup, pad: i, sample: pad.sample, cat: pad.cat };
      s.scene.push(note);
    } else {
      audition(pad, i);
    }
    if (pad.cat === 'sample') setFlag('playedSample');
    if (s.playing && s.armed) {
      const note = { step: s.currentStep, group: s.currentGroup, pad: i, sample: pad.sample, cat: pad.cat };
      s.scene.push(note);
    }
    flashPad(i);
  }
  render();
}

function samplePadDown(i) {
  const s = state;
  const pad = s.groups[s.currentGroup][i];
  if (pad) {
    audio.playSampleBlip({ fx: s.fx[s.currentGroup] });
    setFlag('playedSample');
    flashPad(i);
    render();
    return;
  }
  sampleRecording = { pad: i, start: Date.now() };
  flashPad(i);
}

function samplePadUp() {
  if (!sampleRecording) return;
  const dur = Date.now() - sampleRecording.start;
  const i = sampleRecording.pad;
  sampleRecording = null;
  if (recordSample(state, i, dur)) {
    audio.playSampleBlip({ fx: state.fx[state.currentGroup] });
  }
  render();
}

// ---------- sequencer ----------
function stepMs() { return (60 / BPM) * 1000 / 4; } // 1/16

function playStep(step) {
  for (const n of stepNotes(state.scenes, state.scene, step)) {
    const fx = state.fx[n.group];
    if (n.cat === 'drums') audio.playDrum(n.sample);
    else if (n.cat === 'sample') audio.playSampleBlip({ fx });
    else audio.playNote(n.sample, n.midi ?? SCALE[0], n.cat, { fx });
  }
}

function startLoop() {
  let step = 0;
  const tick = () => {
    if (!state.playing) return;
    const s = step % state.patternSteps;
    playStep(s);
    state.currentStep = s;
    render();
    step++;
    playTimer = setTimeout(tick, stepMs());
  };
  tick();
}

function startPlayback() {
  state.playing = true;
  if (state.armed) {
    const beatMs = (60 / BPM) * 1000;
    let beat = 0;
    const tick = () => {
      if (!state.playing) return;
      audio.countIn();
      beat++;
      if (beat < 4) { countTimer = setTimeout(tick, beatMs); return; }
      startLoop();
    };
    tick();
  } else {
    startLoop();
  }
  render();
}

function stopPlayback() {
  state.playing = false;
  state.armed = false;
  clearTimeout(playTimer);
  clearTimeout(countTimer);
  $('btn-record').classList.remove('rec-on');
  render();
}

function togglePlay() {
  audio.ensure();
  if (state.playing) stopPlayback();
  else startPlayback();
}

// ---------- events ----------
function bindButton(id, down, up) {
  const el = $(id);
  if (!el) return;
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); audio.ensure(); down(e); });
  if (up) {
    el.addEventListener('pointerup', (e) => { e.preventDefault(); up(e); });
    el.addEventListener('pointerleave', () => up && up());
  }
  el.addEventListener('contextmenu', (e) => e.preventDefault());
}

function initPads() {
  for (let i = 0; i < 12; i++) {
    const btn = document.createElement('button');
    btn.className = 'pad';
    btn.dataset.ctl = `pad-${i + 1}`;
    btn.dataset.pad = String(i);
    btn.innerHTML = `<span class="num">${i + 1}</span><span class="name"></span>`;
    btn.addEventListener('pointerdown', (e) => { e.preventDefault(); onPadDown(i); });
    btn.addEventListener('pointerup', (e) => { e.preventDefault(); if (state.mode === 'sample') samplePadUp(); });
    btn.addEventListener('pointerleave', () => { if (state.mode === 'sample') samplePadUp(); });
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
    padsEl.appendChild(btn);
  }
}

function init() {
  initPads();

  // groups
  document.querySelectorAll('.grp').forEach((g) => {
    g.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      state.currentGroup = g.dataset.group;
      render();
    });
  });

  // pads already wired in initPads

  // mode buttons
  bindButton('btn-main', () => {
    if (state.shift) { if (commitScene(state)) render(); return; }
    state.mode = 'main';
    render();
  });
  bindButton('btn-sound', () => { state.mode = 'sound'; render(); });
  bindButton('btn-keys', () => { state.mode = 'keys'; render(); });
  bindButton('btn-timing', () => { state.mode = 'timing'; render(); });
  bindButton('btn-sample', () => { state.mode = 'sample'; render(); });

  // fx — hold for punch-in, tap for fx menu
  let fxStart = 0;
  bindButton('btn-fx', (e) => {
    fxStart = Date.now();
    state.fxHeld = true;
  }, () => {
    state.fxHeld = false;
    if (Date.now() - fxStart < 250 && !state.playing) state.mode = 'fx';
    render();
  });

  // record — tap to arm, hold for step-sequence / pattern grow
  let recStart = 0;
  bindButton('btn-record', (e) => {
    recStart = Date.now();
    state.recordHeld = true;
  }, () => {
    state.recordHeld = false;
    if (Date.now() - recStart < 250) {
      state.armed = !state.armed;
      $('btn-record').classList.toggle('rec-on', state.armed);
      render();
    }
  });

  // play
  bindButton('btn-play', () => { togglePlay(); });

  // shift
  bindButton('btn-shift', () => { state.shift = true; }, () => { state.shift = false; });

  // minus / plus
  bindButton('btn-minus', () => {
    if (state.shift && state.mode === 'main') {
      stepOne(state);
      render();
      return;
    }
    if (state.mode === 'main') { navigateStep(state, -1); render(); return; }
    if (state.mode === 'fx') { cycleFx(state, -1); render(); return; }
    if (state.mode === 'sound') { if (scrollSample(state, -1)) render(); return; }
    if (state.mode === 'timing') { changeInterval(state, -1); render(); return; }
  });
  bindButton('btn-plus', () => {
    if (state.recordHeld) { increasePattern(state); render(); return; }
    if (state.shift && state.mode === 'main') { navigateStep(state, 4); render(); return; }
    if (state.mode === 'main') { navigateStep(state, 1); render(); return; }
    if (state.mode === 'fx') { cycleFx(state, 1); render(); return; }
    if (state.mode === 'sound') { if (scrollSample(state, 1)) render(); return; }
    if (state.mode === 'timing') { changeInterval(state, 1); render(); return; }
  });

  // fader — FX amount
  $('fader').addEventListener('input', (e) => {
    state.fx[state.currentGroup].amt = e.target.value / 100;
    render();
  });

  // rotary knobs — pointer drag rotates within ±135°, maps to input value
  function bindRotary(dial, input, max, step) {
    let dragging = false;
        let startAngle = -135 + (parseFloat(input.value) / max) * 270;
    let anchorY = 0;
    const apply = (angle) => {
      const val = Math.round(((angle + 135) / 270) * max / step) * step;
      input.value = String(val);
      dial.querySelector('.knob-pointer').style.transform = `translate(-50%, -100%) rotate(${angle}deg)`;
      input.dispatchEvent(new window.Event('input', { bubbles: true }));
    };
    dial.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      dragging = true;
      anchorY = e.clientY;
      try { dial.setPointerCapture(e.pointerId); } catch {}
    });
    dial.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const angle = Math.max(-135, Math.min(135, Math.round(startAngle - (e.clientY - anchorY) / 1.5)));
      apply(angle);
    });
    const end = (e) => {
      if (!dragging) return;
      dragging = false;
      startAngle = -135 + (parseFloat(input.value) / max) * 270;
      try { dial.releasePointerCapture(e.pointerId); } catch {}
    };
    dial.addEventListener('pointerup', end);
    dial.addEventListener('pointerleave', end);
    apply(-135 + (parseFloat(input.value) / max) * 270);
  }
  document.querySelectorAll('.knob-dial').forEach((dial) => {
    const input = dial.parentElement && dial.previousElementSibling && dial.previousElementSibling.tagName === 'INPUT'
      ? dial.previousElementSibling
      : document.getElementById(dial.dataset.dial);
    const max = parseFloat(input.max || '100');
    const step = parseFloat(input.step || '1');
    bindRotary(dial, input, max, step);
  });

  // volume knob — master gain
  $('knob-vol').addEventListener('input', (e) => {
    audio.ensure();
    if (audio.master) audio.master.gain.value = e.target.value / 100;
  });

  // knobs
  $('knob-x').addEventListener('input', (e) => {
    state.intervalIdx = parseInt(e.target.value, 10);
    setFlag('intervalChanged');
    render();
  });
  $('knob-y').addEventListener('input', (e) => {
    state.fx[state.currentGroup].amt = parseInt(e.target.value, 10) / 100;
    render();
  });

  // path tabs
  document.querySelectorAll('.tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      state.path = tab.dataset.path;
      state.stepIdx = 0;
      state.flags = {};
      document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t === tab));
      render();
    });
  });

  // reset
  $('reset-btn').addEventListener('click', () => {
    reset();
  });

  render();

  // tutorial toggle — hidden by default, opened on demand
  const toggle = $('tut-toggle');
  if (toggle) {
    toggle.addEventListener('click', () => {
      document.body.classList.toggle('tutorial-open');
    });
  }
}

function reset() {
  state.mode = 'main';
  state.project = 6;
  state.groups = { A: Array(12).fill(null), B: Array(12).fill(null), C: Array(12).fill(null), D: Array(12).fill(null) };
  state.currentGroup = 'A';
  state.currentPad = 0;
  state.patternSteps = 16;
  state.currentStep = 0;
  state.playing = false;
  state.armed = false;
  state.scene = [];
  state.scenes = [];
  state.intervalIdx = 2;
  state.fx = { A: { type: 'delay', amt: 0 }, B: { type: 'delay', amt: 0 }, C: { type: 'delay', amt: 0 }, D: { type: 'delay', amt: 0 } };
  state.punchIn = false;
  state.flags = {};
  state.stepIdx = 0;
  state.shift = false;
  state.recordHeld = false;
  state.fxHeld = false;
  clearTimeout(playTimer);
  clearTimeout(countTimer);
  $('btn-record').classList.remove('rec-on');
  $('btn-play').classList.remove('on');
  $('knob-y').value = 0;
  $('fader').value = 0;
  render();
}

// hook: MAIN + pad -> project select
function initProjectSelect() {
  const mainBtn = $('btn-main');
  let mainHeld = false;
  mainBtn.addEventListener('pointerdown', () => { mainHeld = true; });
  mainBtn.addEventListener('pointerup', () => { mainHeld = false; });
  mainBtn.addEventListener('pointerleave', () => { mainHeld = false; });
  document.querySelectorAll('.pad').forEach((padEl, i) => {
    padEl.addEventListener('pointerdown', () => {
      if (mainHeld && i >= 5) {
        state.project = 6 + (i - 5);
        render();
      }
    });
  });
}

init();
initProjectSelect();
checkTutorial();
