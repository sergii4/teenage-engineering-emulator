// EP–133 K.O.II emulator — state, sequencer, tutorial engine.
import { AudioEngine } from './audio.js';

import {
  SCALE, BPM,
  createState, stepNotes,
  commitScene, navigateStep, increasePattern, cycleFx, scrollSample, changeInterval, recordSample, stepOne,
} from './logic.js';
import { render as renderView, TUTORIALS, hotspot } from './render.js';

const audio = new AudioEngine();
export const state = createState();

let playTimer = null;
let countTimer = null;
let sampleRecording = null;
let recordUsed = false;

// ---------- helpers ----------
const $ = (id) => document.getElementById(id);
function setFlag(name) { state.flags[name] = true; }

function render() { renderView(state); checkTutorial(); }

// ---------- tutorial advance ----------
function checkTutorial() {
  const steps = state.path === 'free' ? [] : TUTORIALS[state.path];
  let advanced = false;
  while (state.stepIdx < steps.length) {
    const step = steps[state.stepIdx];
    if (step.check(state)) { state.stepIdx++; advanced = true; }
    else break;
  }
  if (advanced) renderView(state);
}

// ---------- pads ----------
function flashPad(i) {
  const el = hotspot(`pad-${i + 1}`);
  if (!el) return;
  el.classList.add('flash');
  setTimeout(() => el.classList.remove('flash'), 160);
}

function audition(pad, _padIdx) {
  const group = state.currentGroup;
  if (pad.cat === 'drums') audio.playDrum(pad.sample);
  else if (pad.cat === 'sample') audio.playSampleBlip({ fx: state.fx[group] });
  else audio.playNote(pad.sample, SCALE[0], pad.cat, { fx: state.fx[group] });
}

function onPadDown(i) {
  audio.ensure();
  const s = state;
  if (s.recordHeld && s.mode === 'main') {
    recordUsed = true;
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
      if (s.playing && s.armed && !s.countingIn && !punch) {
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
    if (s.playing && s.armed && !s.countingIn) {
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
  state.shiftLatched = false;
  state.playing = true;
  state.countingIn = state.armed;
  if (state.armed) {
    const beatMs = (60 / BPM) * 1000;
    let beat = 0;
    const tick = () => {
      if (!state.playing) return;
      audio.countIn();
      beat++;
      if (beat < 4) { countTimer = setTimeout(tick, beatMs); return; }
      state.countingIn = false;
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
  state.countingIn = false;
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
  let pressed = false;
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    audio.ensure();
    if (id !== 'btn-main' && id !== 'btn-shift') state.shiftLatched = false;
    pressed = true;
    down(e);
  });
  if (up) {
    const release = (e) => {
      if (!pressed) return;
      pressed = false;
      e.preventDefault();
      up(e);
    };
    el.addEventListener('pointerup', release);
    el.addEventListener('pointerleave', release);
    el.addEventListener('pointercancel', release);
  }
  el.addEventListener('contextmenu', (e) => e.preventDefault());
}

function init() {
  // pads — hotzones from the artwork
  for (let i = 0; i < 12; i++) {
    const el = hotspot(`pad-${i + 1}`);
    if (!el) continue;
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); onPadDown(i); });
    el.addEventListener('pointerup', (e) => { e.preventDefault(); if (state.mode === 'sample') samplePadUp(); });
    el.addEventListener('pointerleave', () => { if (state.mode === 'sample') samplePadUp(); });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  // groups
  document.querySelectorAll('.hotspot[data-group]').forEach((g) => {
    g.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      state.shiftLatched = false;
      state.currentGroup = g.dataset.group;
      render();
    });
  });

  // mode buttons
  bindButton('btn-main', () => {
    if (state.shift || state.shiftLatched) {
      if (state.path === '7.1' && state.stepIdx === 4 && state.playing) return;
      if (commitScene(state)) {
        state.shiftLatched = false;
        render();
      }
      return;
    }
    state.mode = 'main';
    render();
  });
  bindButton('btn-sound', () => { state.mode = 'sound'; render(); });
  bindButton('btn-keys', () => { state.mode = 'keys'; render(); });
  bindButton('btn-timing', () => { state.mode = 'timing'; render(); });
  bindButton('btn-sample', () => { state.mode = 'sample'; render(); });

  // fx — hold for punch-in, tap for fx menu
  let fxStart = 0;
  bindButton('btn-fx', () => {
    fxStart = Date.now();
    state.fxHeld = true;
  }, () => {
    state.fxHeld = false;
    if (Date.now() - fxStart < 250 && !state.playing) state.mode = 'fx';
    render();
  });

  // record — tap to arm, hold for step-sequence / pattern grow
  let recStart = 0;
  bindButton('btn-record', () => {
    recStart = Date.now();
    recordUsed = false;
    state.recordHeld = true;
  }, () => {
    state.recordHeld = false;
    if (!recordUsed && Date.now() - recStart < 250) {
      state.armed = !state.armed;
      $('btn-record').classList.toggle('rec-on', state.armed);
      render();
    }
  });

  // play
  bindButton('btn-play', () => { togglePlay(); });

  // shift
  bindButton('btn-shift', () => {
    state.shift = true;
    if (state.path === '7.1' && state.stepIdx === 4 && !state.playing && state.scene.length) {
      state.shiftLatched = !state.shiftLatched;
    }
    render();
  }, () => { state.shift = false; render(); });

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
    if (state.recordHeld || (state.armed && !state.playing && state.mode === 'main')) {
      recordUsed = true;
      increasePattern(state);
      if (!state.recordHeld) {
        state.armed = false;
        $('btn-record').classList.remove('rec-on');
      }
      render();
      return;
    }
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
  const setPathClass = () => {
    document.body.classList.toggle('free-play', state.path === 'free');
  };
  document.querySelectorAll('.tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      state.shiftLatched = false;
      state.shift = false;
      state.path = tab.dataset.path;
      state.stepIdx = 0;
      state.flags = {};
      setPathClass();
      document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t === tab));
      render();
    });
  });
  setPathClass();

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
  state.projectSelected = false;
  state.groups = { A: Array(12).fill(null), B: Array(12).fill(null), C: Array(12).fill(null), D: Array(12).fill(null) };
  state.currentGroup = 'A';
  state.currentPad = 0;
  state.patternSteps = 16;
  state.currentStep = 0;
  state.playing = false;
  state.countingIn = false;
  state.shiftLatched = false;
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
  let mainArmDeadline = 0;
  mainBtn.addEventListener('pointerdown', () => { mainHeld = true; });
  mainBtn.addEventListener('pointerup', () => { mainHeld = false; mainArmDeadline = Date.now() + 3000; });
  mainBtn.addEventListener('pointercancel', () => { mainHeld = false; });
  for (let i = 5; i < 12; i++) {
    const padEl = hotspot(`pad-${i + 1}`);
    if (!padEl) continue;
    padEl.addEventListener('pointerdown', () => {
      const armed = mainHeld || Date.now() <= mainArmDeadline;
      if (armed && state.mode === 'main') {
        state.project = 6 + (i - 5);
        state.projectSelected = true;
        mainArmDeadline = 0;
        render();
      }
    });
  }
}

init();
initProjectSelect();
checkTutorial();
