// DOM rendering — reads state, writes DOM. Nothing else writes DOM.
import { INTERVALS } from './logic.js';
import { STEPS_71, STEPS_72, tutorialCue } from './steps.js';

export const TUTORIALS = {
  '7.1': STEPS_71,
  '7.2': STEPS_72,
};

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const $ = (id) => document.getElementById(id);
const screenEl = () => $('screen');
const tutProgress = () => $('tut-progress');
const tutHint = () => $('tut-hint');
const tutSteps = () => $('tut-steps');
export const hotspot = (id) => document.querySelector(`[data-ctl="${id}"]`);
const padHotspots = () => document.querySelectorAll('.hotspot[data-ctl^="pad-"]');

export function currentStep(state) {
  const steps = state.path === 'free' ? [] : TUTORIALS[state.path];
  return steps[state.stepIdx] || null;
}

export function applyHighlight(ids) {
  document.querySelectorAll('.hl').forEach((el) => el.classList.remove('hl'));
  if (!ids) return;
  ids.forEach((id) => {
    const el = hotspot(id);
    if (el) el.classList.add('hl');
  });
}

export function renderPads(state) {
  const group = state.currentGroup;
  padHotspots().forEach((el) => {
    const i = parseInt(el.dataset.ctl.slice(4), 10) - 1;
    el.classList.toggle('recorded', !!state.groups[group][i]);
  });
}

export function renderGroups(state) {
  document.querySelectorAll('.hotspot[data-group]').forEach((g) => {
    g.classList.toggle('active', g.dataset.group === state.currentGroup);
  });
}

function renderScreenLines(state) {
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
    l1 = s.padSelected ? `${s.currentGroup}${s.currentPad + 1}` : s.currentGroup;
    l2 = s.padSelected ? (p ? `#${p.sample}` : 'empty') : 'choose pad';
  } else if (s.mode === 'fx') {
    const fx = s.fx[s.currentGroup];
    l1 = `${s.currentGroup} ${fx.type}`;
    l2 = `${Math.round(fx.amt * 100)}%`;
  } else if (s.mode === 'sample') {
    const p = s.groups[s.currentGroup][s.currentPad];
    l1 = s.sampleStatus === 'recording' ? 'REC' : 'sample';
    l2 = s.sampleStatus === 'recording' ? 'tap to stop' : s.sampleStatus === 'requesting' ? 'allow mic' : s.sampleStatus === 'stopping' ? 'preparing' : s.sampleStatus === 'error' ? 'mic error' : p ? 'recorded' : 'tap to record';
  } else if (s.mode === 'keys') {
    const p = s.groups[s.currentGroup][s.currentPad];
    l1 = s.lastNote == null ? 'keys' : `${NOTE_NAMES[s.lastNote % 12]}${Math.floor(s.lastNote / 12) - 1}`;
    l2 = `${s.currentGroup} ${s.keySample ? s.keySample.sample : (p ? p.sample : 'empty')}`;
  } else if (s.mode === 'timing') {
    l1 = INTERVALS[s.intervalIdx];
    l2 = 'timing';
  }
  screenEl().innerHTML = `<div class="line1">${l1}</div><div class="line2">${l2}</div>`;
  screenEl().classList.toggle('rec', (s.playing && s.armed) || s.sampleStatus === 'recording');
}

export function renderScreen(state) { renderScreenLines(state); }

export function renderSteps(state) {
  const steps = state.path === 'free' ? [] : TUTORIALS[state.path];
  const current = steps[state.stepIdx] || null;
  const cue = tutorialCue(state);
  tutProgress().textContent = steps.length
    ? (current ? `Step ${state.stepIdx + 1} of ${steps.length}` : 'Complete')
    : 'Free play';
  const hint = state.path === 'free'
    ? 'Free play — experiment with the controls. No validation.'
    : (cue ? cue.hint : 'Beat complete — try free play or reset.');
  const complete = steps.length > 0 && !current;
  const downloadAt = complete ? hint.indexOf('download') : -1;
  $('tut-message').textContent = downloadAt < 0 ? hint : hint.slice(0, downloadAt);
  $('download-beat').hidden = downloadAt < 0;
  $('download-beat').textContent = downloadAt < 0 ? '' : 'download';
  $('tut-download-suffix').textContent = downloadAt < 0 ? '' : hint.slice(downloadAt + 'download'.length);
  tutHint().setAttribute('aria-busy', String(state.exportStatus === 'preparing'));
  $('download-beat').setAttribute('aria-disabled', String(state.exportStatus === 'preparing'));
  tutSteps().innerHTML = steps.map((s, i) => {
    const cls = i < state.stepIdx ? 'done' : (i === state.stepIdx ? 'current' : '');
    return `<li class="${cls}"><span class="n">${i + 1}</span><span>${s.title}</span></li>`;
  }).join('');
  applyHighlight(cue ? cue.controls : null);
  if (complete && $('beat-export-status').textContent !== hint) $('beat-export-status').textContent = hint;
}

export function renderFader(state) {
  const input = $('fader');
  const display = $('fader-display');
  const amount = state.fx[state.currentGroup].amt;
  const target = document.body.classList.contains('tutorial-open') && input.classList.contains('hl');
  input.value = Math.round(amount * 100);
  display.hidden = !(state.faderActive || target);
  display.classList.toggle('is-target', target);
  $('fader-handle').style.top = `${10 + (1 - amount) * 80}%`;
}

export function render(state) {
  renderPads(state);
  renderGroups(state);
  renderScreen(state);
  renderSteps(state);
  renderFader(state);
}
