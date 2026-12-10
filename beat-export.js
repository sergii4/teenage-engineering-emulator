import { AudioEngine } from './audio.js';
import { BPM, DRUM_SAMPLES, padMidi } from './logic.js';

export function playRecordedNote(audio, note, groups, fxByGroup) {
  const fx = fxByGroup[note.group];
  if (note.cat === 'drums') audio.playDrum(note.sample, { fx });
  else if (note.cat === 'sample') audio.playSample(groups[note.group][note.pad]?.buffer, { fx });
  else audio.playNote(note.sample, note.midi ?? padMidi(0, note.cat), note.cat, { fx });
}

export function encodeWav(buffer) {
  const channels = buffer.numberOfChannels, rate = buffer.sampleRate;
  const size = buffer.length * channels * 2;
  const bytes = new ArrayBuffer(44 + size), view = new DataView(bytes);
  const text = (offset, value) => { for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i)); };
  text(0, 'RIFF'); view.setUint32(4, 36 + size, true); text(8, 'WAVE');
  text(12, 'fmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true);
  view.setUint16(22, channels, true); view.setUint32(24, rate, true);
  view.setUint32(28, rate * channels * 2, true); view.setUint16(32, channels * 2, true);
  view.setUint16(34, 16, true); text(36, 'data'); view.setUint32(40, size, true);
  const data = Array.from({ length: channels }, (_, ch) => buffer.getChannelData(ch));
  let offset = 44;
  for (let i = 0; i < buffer.length; i++) {
    for (let ch = 0; ch < channels; ch++) {
      const raw = data[ch][i];
      const value = Number.isNaN(raw) ? 0 : Math.max(-1, Math.min(1, raw));
      view.setInt16(offset, Math.round(value * (value < 0 ? 32768 : 32767)), true);
      offset += 2;
    }
  }
  return bytes;
}

function validNote(note, groups, steps) {
  if (!note || !Number.isInteger(note.step) || note.step < 0 || note.step >= steps) return false;
  if (note.cat === 'drums') return DRUM_SAMPLES.includes(note.sample);
  if (note.cat === 'bass' || note.cat === 'melody') return note.midi == null || Number.isFinite(note.midi);
  if (note.cat !== 'sample') return false;
  const buffer = groups[note.group]?.[note.pad]?.buffer;
  return buffer && Number.isFinite(buffer.duration) && buffer.duration > 0 &&
    Number.isInteger(buffer.length) && buffer.length > 0 &&
    Number.isInteger(buffer.numberOfChannels) && buffer.numberOfChannels > 0 && typeof buffer.getChannelData === 'function';
}

function tail(fx, impulseDuration) {
  if (!fx?.type || fx.amt <= 0.01) return 0;
  if (fx.type === 'reverb') return impulseDuration;
  // Allow delay feedback to fall below -100 dB before the final output margin.
  if (fx.type === 'delay') return 0.26 * (1 + Math.ceil(Math.log(0.00001 / Math.max(1, fx.amt)) / Math.log(0.32)));
  if (fx.type === 'chorus') return 0.05;
  return 0;
}

function nativeContext(settings) {
  const Offline = typeof window !== 'undefined' && (window.OfflineAudioContext || window.webkitOfflineAudioContext);
  if (!Offline) throw new Error('Offline audio export is not supported in this browser.');
  return new Offline(settings.numberOfChannels, settings.length, settings.sampleRate);
}

// Factories are synchronous: contextFactory(settings) and engineFactory(context).
export async function renderBeat(state, { masterGain = 0.85, contextFactory = nativeContext, engineFactory = () => new AudioEngine() } = {}) {
  const steps = state.patternSteps;
  const groups = Object.fromEntries(Object.entries(state.groups).map(([key, pads]) => [key, pads.map(pad => pad ? { ...pad } : null)]));
  const fx = Object.fromEntries(Object.entries(state.fx).map(([key, effect]) => [key, { ...effect }]));
  const notes = [...state.scenes.flat(), ...state.scene].map(note => note ? { ...note } : null).filter(note => validNote(note, groups, steps));
  if (!Number.isInteger(steps) || steps <= 0 || !notes.length) throw new Error('No valid recorded notes to export. Record a pattern first.');
  if (!Number.isFinite(masterGain) || masterGain < 0) throw new Error('Export volume must be a non-negative finite number.');
  const stepSeconds = 60 / BPM / 4;
  const duration = impulseDuration => Math.max(steps * stepSeconds, ...notes.map(note => {
    const sourceLength = note.cat === 'sample' ? groups[note.group][note.pad].buffer.duration : 1.55;
    return note.step * stepSeconds + sourceLength + tail(fx[note.group], impulseDuration);
  })) + 0.15;
  const settings = { numberOfChannels: 2, sampleRate: 44100, length: Math.ceil(duration(1.1) * 44100) };
  let context = contextFactory(settings);
  const engine = engineFactory(context);
  engine.ctx = context;
  if (notes.some(note => fx[note.group]?.type === 'reverb' && fx[note.group].amt > 0.01)) {
    const length = Math.ceil(duration(engine.impulse().duration) * 44100);
    if (length > settings.length) {
      context = contextFactory({ ...settings, length });
      engine.ctx = context;
    }
  }
  engine.initOutput();
  engine.initNoise();
  engine.master.gain.value = masterGain;
  for (const note of notes) {
    engine.now = () => note.step * stepSeconds;
    playRecordedNote(engine, note, groups, fx);
  }
  const rendered = await context.startRendering();
  return new globalThis.Blob([encodeWav(rendered)], { type: 'audio/wav' });
}
