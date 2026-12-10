// EP–133 K.O.II emulator — state, sequencer, tutorial engine.
import { AudioEngine } from './audio.js';
import { MicrophoneRecorder } from './microphone.js';
import { renderBeat, playRecordedNote } from './beat-export.js';

import {
  padMidi, BPM,
  createState, stepNotes,
  commitScene, navigateStep, increasePattern, cycleFx, scrollSample, changeInterval, recordSample, stepOne,
} from './logic.js';
import { render as renderView, TUTORIALS, hotspot } from './render.js';

const audio = new AudioEngine();
const microphone = new MicrophoneRecorder({ decode: data => audio.ctx.decodeAudioData(data) });
export const state = createState();

let playTimer = null;
let countTimer = null;
let sampleRequest = 0;
let sampleStartedAt = 0;
let recordUsed = false;
let beatExportRequest = 0;

// ---------- helpers ----------
const $ = (id) => document.getElementById(id);
function setFlag(name) { state.flags[name] = true; }
function isFxLesson() { return TUTORIALS[state.path]?.[state.stepIdx]?.id === 'fx'; }

function render() { renderView(state); checkTutorial(); }

function clearBeatExport() {
  beatExportRequest++;
  state.exportStatus = 'idle';
}

async function downloadBeat() {
  if (state.exportStatus === 'preparing') return;
  const request = ++beatExportRequest;
  state.exportStatus = 'preparing';
  render();
  try {
    const blob = await renderBeat(state, { masterGain: Number($('knob-vol').value) / 100 });
    if (request !== beatExportRequest) return;
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    try {
      link.href = url;
      link.download = 'ep133-beat.wav';
      document.body.append(link);
      link.click();
    } finally {
      link.remove();
      window.setTimeout(() => window.URL.revokeObjectURL(url), 30000);
    }
    state.exportStatus = 'idle';
  } catch {
    if (request !== beatExportRequest) return;
    state.exportStatus = 'error';
  }
  render();
}

// ---------- tutorial advance ----------
function checkTutorial() {
  const steps = state.path === 'free' ? [] : TUTORIALS[state.path];
  let advanced = false;
  while (state.stepIdx < steps.length) {
    const step = steps[state.stepIdx];
    if (step.check(state)) {
      state.stepIdx++;
      state.padSelected = false;
      state.projectSelectArmed = false;
      state.shiftLatched = false;
      state.fxLatched = false;
      if (steps[state.stepIdx]?.id === 'add-to-beat') state.flags.playedSample = false;
      advanced = true;
    }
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
  if (pad.cat === 'drums') audio.playDrum(pad.sample, { fx: state.fx[group] });
  else if (pad.cat === 'sample') audio.playSample(pad.buffer, { fx: state.fx[group] });
  else audio.playNote(pad.sample, padMidi(0, pad.cat), pad.cat, { fx: state.fx[group] });
}

function onPadDown(i) {
  audio.ensure();
  const s = state;
  s.currentPad = i;
  s.padSelected = true;
  if ((s.recordHeld || (s.path === '7.2' && s.armed && !s.playing)) && s.mode === 'main') {
    recordUsed = true;
    const pad = s.groups[s.currentGroup][i];
    if (pad) {
      const note = { step: s.currentStep, group: s.currentGroup, pad: i, sample: pad.sample, cat: pad.cat };
      s.scene.push(note);
      setFlag('stepSequenced');
      if (!s.recordHeld) {
        s.armed = false;
        $('btn-record').classList.remove('rec-on');
      }
      flashPad(i);
      render();
    }
    return;
  }
  if (s.mode === 'sample') { samplePadDown(i); return; }
  if (s.mode === 'keys') {
    s.currentPad = i;
    const pad = s.keySample || s.groups[s.currentGroup][i];
    if (pad) {
      const midi = padMidi(i, pad.cat);
      s.lastNote = midi;
      const punch = (s.fxHeld || s.fxLatched) && s.playing;
      if (punch) s.fxLatched = false;
      const options = { fx: punch ? { type: 'distortion', amt: 0.9 } : s.fx[s.currentGroup], punchIn: punch, midi };
      if (pad.cat === 'sample') audio.playSample(pad.buffer, options);
      else audio.playNote(pad.sample, midi, pad.cat, options);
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
    const punch = (s.fxHeld || s.fxLatched) && s.playing;
    if (punch) s.fxLatched = false;
    if (punch) {
      if (pad.cat === 'drums') audio.playDrum(pad.sample, { fx: { type: 'distortion', amt: 0.9 } });
      else if (pad.cat === 'sample') audio.playSample(pad.buffer, { fx: { type: 'distortion', amt: 0.9 } });
      else audio.playNote(pad.sample, padMidi(0, pad.cat), pad.cat, { fx: { type: 'distortion', amt: 0.9 }, punchIn: true });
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

function cancelSampling() {
  sampleRequest++;
  microphone.cancel();
  state.samplingPad = null;
  state.sampleStatus = 'idle';
  state.sampleError = '';
}

function sampleFailure(error) {
  state.samplingPad = null;
  state.sampleStatus = 'error';
  state.sampleError = !window.navigator.mediaDevices?.getUserMedia || !window.MediaRecorder
    ? 'Microphone recording is unavailable in this browser.'
    : error.name === 'NotAllowedError' || error.name === 'SecurityError'
      ? 'Microphone access blocked. Allow it in browser settings.'
    : error.name === 'NotFoundError'
      ? 'No microphone found. Connect one and try again.'
      : 'Could not record audio. Check your microphone and try again.';
  render();
}

async function finishSample() {
  if (state.sampleStatus !== 'recording') return;
  const request = sampleRequest;
  const pad = state.samplingPad;
  state.sampleStatus = 'stopping';
  render();
  try {
    const buffer = await microphone.stop();
    if (request !== sampleRequest) return;
    if (!recordSample(state, pad, buffer)) throw new Error('No usable audio');
    state.samplingPad = null;
    state.sampleStatus = 'ready';
    render();
  } catch (error) {
    if (request === sampleRequest) sampleFailure(error);
  }
}

async function samplePadDown(i) {
  if (state.sampleStatus === 'requesting' || state.sampleStatus === 'stopping') return;
  if (state.sampleStatus === 'recording') {
    if (state.samplingPad === i) await finishSample();
    return;
  }
  const pad = state.groups[state.currentGroup][i];
  if (pad) {
    audio.playSample(pad.buffer, { fx: state.fx[state.currentGroup] });
    setFlag('playedSample');
    flashPad(i);
    render();
    return;
  }
  const request = ++sampleRequest;
  state.samplingPad = i;
  state.sampleStatus = 'requesting';
  state.sampleError = '';
  render();
  try {
    await microphone.start();
    if (request !== sampleRequest) return;
    sampleStartedAt = Date.now();
    state.sampleStatus = 'recording';
    render();
  } catch (error) {
    if (request === sampleRequest) sampleFailure(error);
  }
}

function samplePadUp(i) {
  if (state.samplingPad === i && state.sampleStatus === 'recording' && Date.now() - sampleStartedAt >= 400) {
    void finishSample();
  }
}

// ---------- sequencer ----------
function stepMs() { return (60 / BPM) * 1000 / 4; } // 1/16

function playStep(step) {
  for (const note of stepNotes(state.scenes, state.scene, step)) playRecordedNote(audio, note, state.groups, state.fx);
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
function setTutorialOpen(open, focus = false) {
  const toggle = $('tut-toggle');
  document.body.classList.toggle('tutorial-open', open);
  if (open) document.querySelector('.tut-head').append(toggle);
  else document.body.prepend(toggle);
  toggle.textContent = open ? '×' : 'Learn';
  toggle.setAttribute('aria-expanded', String(open));
  toggle.setAttribute('aria-label', open ? 'Close tutorial' : 'Learn');
  if (focus) toggle.focus({ preventScroll: true });
}

function bindButton(id, down, up) {
  const el = $(id);
  if (!el) return;
  let pressed = false;
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    audio.ensure();
    if (state.samplingPad != null) cancelSampling();
    if (id !== 'btn-fx') state.fxLatched = false;
    if (id !== 'btn-main') state.projectSelectArmed = false;
    if (!['btn-main', 'btn-shift', 'btn-minus'].includes(id)) state.shiftLatched = false;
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
    el.addEventListener('pointerup', (e) => { e.preventDefault(); if (state.mode === 'sample') samplePadUp(i); });
    el.addEventListener('pointerleave', () => { if (state.mode === 'sample') samplePadUp(i); });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  // groups
  document.querySelectorAll('.hotspot[data-group]').forEach((g) => {
    g.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (state.samplingPad != null) cancelSampling();
      state.shiftLatched = false;
      state.projectSelectArmed = false;
      state.padSelected = false;
      state.keySample = null;
      state.lastNote = null;
      state.fxLatched = false;
      document.querySelectorAll('.hotspot.flash').forEach(el => el.classList.remove('flash'));
      state.currentGroup = g.dataset.group;
      state.selectedGroups[state.currentGroup] = true;
      render();
    });
  });

  // mode buttons
  bindButton('btn-main', () => {
    if (state.path !== 'free' && state.stepIdx === 0 && !state.projectSelected) {
      state.mode = 'main';
      state.projectSelectArmed = !state.projectSelectArmed;
      render();
      return;
    }
    if (state.shift || state.shiftLatched) {
      if (state.path !== 'free' && state.playing) return;
      if (commitScene(state)) {
        state.shiftLatched = false;
        render();
      }
      return;
    }
    state.mode = 'main';
    render();
  });
  bindButton('btn-sound', () => { state.mode = 'sound'; state.padSelected = false; render(); });
  bindButton('btn-keys', () => {
    state.keySample = state.groups[state.currentGroup][state.currentPad];
    state.lastNote = null;
    state.mode = 'keys';
    render();
  });
  bindButton('btn-timing', () => { state.mode = 'timing'; render(); });
  bindButton('btn-sample', () => { state.mode = 'sample'; render(); });

  // fx — hold for punch-in, tap for fx menu
  let fxStart = 0;
  bindButton('btn-fx', () => {
    fxStart = Date.now();
    if (isFxLesson()) {
      state.mode = 'fx';
      state.fxHeld = false;
      state.fxLatched = false;
      render();
      return;
    }
    state.fxHeld = true;
    if (state.path !== 'free' && state.playing) state.fxLatched = !state.fxLatched;
    render();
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
    if (state.path !== 'free' && !state.playing) {
      state.shiftLatched = !state.shiftLatched;
    }
    render();
  }, () => { state.shift = false; render(); });

  // minus / plus
  bindButton('btn-minus', () => {
    if ((state.shift || state.shiftLatched) && state.mode === 'main') {
      state.shiftLatched = false;
      stepOne(state);
      render();
      return;
    }
    if (state.mode === 'main') { navigateStep(state, -1); render(); return; }
    if (state.mode === 'fx') { cycleFx(state, -1); render(); return; }
    if (state.mode === 'sound') {
      if (scrollSample(state, -1)) {
        audition(state.groups[state.currentGroup][state.currentPad], state.currentPad);
        render();
      }
      return;
    }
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
    if (state.mode === 'sound') {
      if (scrollSample(state, 1)) {
        audition(state.groups[state.currentGroup][state.currentPad], state.currentPad);
        render();
      }
      return;
    }
    if (state.mode === 'timing') { changeInterval(state, 1); render(); return; }
  });

  // Fader position maps directly to FX amount, independent of native range orientation.
  const fader = $('fader');
  let faderPointer = null;
  const setFader = value => {
    fader.value = Math.round(Math.max(0, Math.min(100, value)));
    state.fx[state.currentGroup].amt = Number(fader.value) / 100;
    state.faderActive = true;
    state.shiftLatched = false;
    if (isFxLesson() && state.currentGroup === 'A' && state.playing && !state.armed && state.fx.A.amt > 0) setFlag('fxAuditioned');
    render();
  };
  const moveFader = event => {
    const box = fader.getBoundingClientRect();
    setFader((box.bottom - box.height * 0.1 - event.clientY) / (box.height * 0.8) * 100);
  };
  fader.addEventListener('input', event => setFader(Number(event.target.value)));
  fader.addEventListener('pointerdown', event => {
    event.preventDefault();
    faderPointer = event.pointerId;
    fader.setPointerCapture?.(event.pointerId);
    moveFader(event);
  });
  fader.addEventListener('pointermove', event => {
    if (faderPointer !== null && event.pointerId === faderPointer) {
      event.preventDefault();
      moveFader(event);
    }
  });
  fader.addEventListener('pointerup', event => {
    if (event.pointerId === faderPointer) { moveFader(event); faderPointer = null; }
  });
  fader.addEventListener('pointercancel', () => { faderPointer = null; });
  fader.addEventListener('lostpointercapture', () => { faderPointer = null; });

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

  $('download-beat').addEventListener('click', event => { event.preventDefault(); void downloadBeat(); });

  // path tabs
  const setPathClass = () => {
    document.body.classList.toggle('free-play', state.path === 'free');
  };
  document.querySelectorAll('.tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      cancelSampling();
      state.shiftLatched = false;
      state.shift = false;
      state.projectSelectArmed = false;
      state.padSelected = false;
      state.keySample = null;
      state.lastNote = null;
      state.fxLatched = false;
      state.selectedGroups = {};
      clearBeatExport();
      state.path = tab.dataset.path;
      state.stepIdx = 0;
      state.flags = {};
      setPathClass();
      document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t === tab));
      setTutorialOpen(state.path !== 'free', state.path === 'free');
      render();
    });
  });
  setPathClass();

  // reset
  $('reset-btn').addEventListener('click', () => {
    reset();
  });

  window.addEventListener('pagehide', cancelSampling);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { cancelSampling(); render(); }
  });
  render();

  // Learn opens the guide only when the user requests it.
  const toggle = $('tut-toggle');
  if (toggle) {
    toggle.addEventListener('click', () => {
      setTutorialOpen(!document.body.classList.contains('tutorial-open'), true);
      render();
    });
  }
}

function reset() {
  clearBeatExport();
  state.mode = 'main';
  state.project = 6;
  cancelSampling();
  state.keySample = null;
  state.lastNote = null;
  state.fxLatched = false;
  state.faderActive = false;
  state.projectSelected = false;
  state.selectedGroups = {};
  state.projectSelectArmed = false;
  state.padSelected = false;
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
  mainBtn.addEventListener('pointerdown', () => { mainHeld = true; });
  mainBtn.addEventListener('pointerup', () => { mainHeld = false; });
  mainBtn.addEventListener('pointercancel', () => { mainHeld = false; });
  for (let i = 5; i < 12; i++) {
    const padEl = hotspot(`pad-${i + 1}`);
    if (!padEl) continue;
    padEl.addEventListener('pointerdown', () => {
      const armed = mainHeld || state.projectSelectArmed;
      if (armed && state.mode === 'main') {
        clearBeatExport();
        state.project = 6 + (i - 5);
        state.projectSelected = true;
        state.selectedGroups = {};
        state.projectSelectArmed = false;
        mainHeld = false;
        render();
      }
    });
  }
}

init();
initProjectSelect();
checkTutorial();
