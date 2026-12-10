// Web Audio engine — synthesized samples, no audio files.
export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noise = null;
    this._impulse = null;
    this._curves = new Map();
  }

  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      this.initOutput();
      this.initNoise();
    }
    if (this.ctx.state === 'suspended' && typeof this.ctx.startRendering !== 'function') this.ctx.resume();
  }

  initNoise() {
    const len = this.ctx.sampleRate;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noise = buf;
  }

  // Keep the level control before protection so all sources and effects are covered.
  initOutput() {
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.85;
    this.protection = this.ctx.createDynamicsCompressor();
    this.protection.threshold.value = -3;
    this.protection.knee.value = 6;
    this.protection.ratio.value = 3;
    this.protection.attack.value = 0.006;
    this.protection.release.value = 0.12;
    this.outputGain = this.ctx.createGain();
    this.outputGain.gain.value = 2.1;
    // Extend the curve input range to eight times full scale.
    this.peakInput = this.ctx.createGain();
    this.peakInput.gain.value = 1 / 8;
    this.peakProtection = this.ctx.createWaveShaper();
    const curve = new Float32Array(65537);
    for (let i = 0; i < curve.length; i++) {
      const x = (i / (curve.length - 1) * 2 - 1) * 8;
      const magnitude = Math.abs(x);
      // Keep small signals linear and approach the peak bound without a hard corner.
      curve[i] = magnitude <= 0.65 ? x : Math.sign(x) * (0.65 + 0.3 * (1 - Math.exp(-(magnitude - 0.65) / 0.3)));
    }
    this.peakProtection.curve = curve;
    this.peakProtection.oversample = 'none';
    this.master.connect(this.protection).connect(this.outputGain).connect(this.peakInput).connect(this.peakProtection).connect(this.ctx.destination);
  }

  now() { return this.ctx.currentTime; }

  // ---- drums ----
  kick(output) {
    this.ensure();
    output ??= this.master;
    const t = this.now();
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(150, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    g.gain.setValueAtTime(1.0, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    osc.connect(g).connect(output);
    osc.start(t); osc.stop(t + 0.18);
  }

  snare(output) {
    this.ensure();
    output ??= this.master;
    const t = this.now();
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noise;
    const bp = this.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1800; bp.Q.value = 0.8;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.9, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    noise.connect(bp).connect(g).connect(output);
    noise.start(t); noise.stop(t + 0.16);
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle'; osc.frequency.value = 190;
    const g2 = this.ctx.createGain();
    g2.gain.setValueAtTime(0.6, t);
    g2.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    osc.connect(g2).connect(output);
    osc.start(t); osc.stop(t + 0.12);
  }

  hat(output) {
    this.ensure();
    output ??= this.master;
    const t = this.now();
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noise;
    const hp = this.ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 7000;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.5, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    noise.connect(hp).connect(g).connect(output);
    noise.start(t); noise.stop(t + 0.06);
  }

  clap(output) {
    this.ensure();
    output ??= this.master;
    const t = this.now();
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noise;
    const bp = this.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1100; bp.Q.value = 1.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.8, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    noise.connect(bp).connect(g).connect(output);
    noise.start(t); noise.stop(t + 0.2);
  }

  tom(output) {
    this.ensure();
    output ??= this.master;
    const t = this.now();
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, t);
    osc.frequency.exponentialRampToValueAtTime(58, t + 0.2);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.9, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    osc.connect(g).connect(output);
    osc.start(t); osc.stop(t + 0.26);
  }

  rim(output) {
    this.ensure();
    output ??= this.master;
    const t = this.now();
    const osc = this.ctx.createOscillator();
    osc.type = 'square'; osc.frequency.value = 840;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.35, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
    osc.connect(g).connect(output);
    osc.start(t); osc.stop(t + 0.05);
  }

  perc(output) {
    this.ensure();
    output ??= this.master;
    const t = this.now();
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, t);
    osc.frequency.exponentialRampToValueAtTime(280, t + 0.08);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.5, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    osc.connect(g).connect(output);
    osc.start(t); osc.stop(t + 0.12);
  }

  shaker(output) {
    this.ensure();
    output ??= this.master;
    const t = this.now();
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noise;
    const bp = this.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 4500; bp.Q.value = 0.7;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.4, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    noise.connect(bp).connect(g).connect(output);
    noise.start(t); noise.stop(t + 0.1);
  }

  playDrum(sample, opts = {}) {
    this.ensure();
    const map = { kick: 'kick', snare: 'snare', hat: 'hat', clap: 'clap', tom: 'tom', rim: 'rim', perc: 'perc', shaker: 'shaker' };
    const fn = map[sample];
    if (fn) {
      const input = this.ctx.createGain();
      this.applyFx(input, opts.fx, this.now()).connect(this.master);
      this[fn](input);
    }
  }

  // ---- notes (bass / melody) ----
  playNote(sample, midi, cat, opts = {}) {
    this.ensure();
    const t = this.now();
    const f = 440 * Math.pow(2, (midi - 69) / 12);
    // Partial tuples contain ratio, level, decay time, and optional waveform.
    const bass = {
      sub: { cutoff: 1100, end: 650, q: 0.5, vol: 0.82, attack: 0.012, decay: 0.13, sustain: 0.8, dur: 0.65, partials: [[1, 0.7, 0.65, 'triangle'], [2, 0.18, 0.5], [3, 0.12, 0.4]] },
      pluck: { cutoff: 3200, end: 240, sweep: 0.18, q: 1.8, vol: 0.85, attack: 0.003, decay: 0.12, sustain: 0.45, dur: 0.42, partials: [[1, 1, 0.42, 'sawtooth']] },
      growl: { cutoff: 1800, end: 380, sweep: 0.32, q: 3, vol: 0.67, attack: 0.02, decay: 0.2, sustain: 0.8, dur: 0.62, partials: [[1, 0.65, 0.62, 'sawtooth'], [0.5, 0.35, 0.6, 'square']] },
      pulse: { cutoff: 2400, end: 1300, q: 0.6, vol: 0.58, attack: 0.005, decay: 0.1, sustain: 0.8, dur: 0.4, partials: [[1, 1, 0.4, 'square']] },
      '808': { cutoff: 1800, end: 850, q: 0.5, vol: 0.88, attack: 0.003, decay: 0.24, sustain: 0.85, dur: 1.2, pitch: 1.8, partials: [[1, 0.62, 1.2], [2, 0.23, 0.9], [3, 0.15, 0.65]] },
      reese: { cutoff: 2100, end: 950, sweep: 0.45, q: 0.8, vol: 0.75, attack: 0.035, decay: 0.22, sustain: 0.9, dur: 0.8, partials: [[1, 0.5, 0.8, 'sawtooth'], [1.008, 0.5, 0.8, 'sawtooth']] },
      acid: { cutoff: 4200, end: 190, sweep: 0.28, q: 7, vol: 0.53, attack: 0.002, decay: 0.17, sustain: 0.7, dur: 0.5, partials: [[1, 1, 0.5, 'sawtooth']] },
    };
    const melody = {
      piano: { cutoff: 10000, end: 3500, q: 0.5, vol: 0.88, attack: 0.003, decay: 0.16, sustain: 0.9, dur: 1.1, partials: [[1, 0.53, 1.05], [2, 0.26, 0.65], [3, 0.12, 0.38], [4, 0.06, 0.2], [7, 0.03, 0.055]] },
      marimba: { cutoff: 8000, end: 2800, q: 0.4, vol: 0.9, attack: 0.002, decay: 0.08, sustain: 0.85, dur: 0.55, partials: [[1, 0.84, 0.53], [4, 0.16, 0.075]] },
      bell: { cutoff: 12000, end: 6500, q: 0.5, vol: 0.83, attack: 0.002, decay: 0.18, sustain: 0.95, dur: 1.5, partials: [[1, 0.52, 1.45], [2.76, 0.24, 0.95], [5.4, 0.15, 0.6], [8.93, 0.09, 0.3]] },
      flute: { cutoff: 4800, end: 3700, q: 0.6, vol: 0.24, attack: 0.055, decay: 0.16, sustain: 0.95, dur: 0.75, held: true, partials: [[1, 0.82, 0.75], [2, 0.14, 0.75], [3, 0.04, 0.75]] },
      guitar: { cutoff: 9500, end: 1700, sweep: 0.3, q: 0.7, vol: 0.9, attack: 0.004, decay: 0.12, sustain: 0.88, dur: 0.85, partials: [[1, 0.48, 0.82], [2, 0.25, 0.5], [3, 0.14, 0.3], [4, 0.08, 0.18], [5, 0.05, 0.1]] },
      strings: { cutoff: 3200, end: 4600, sweep: 0.4, q: 0.5, vol: 0.4, attack: 0.16, decay: 0.3, sustain: 0.9, dur: 1.05, held: true, partials: [[1, 0.5, 1.05, 'sawtooth'], [1.004, 0.25, 1.05, 'sawtooth'], [0.996, 0.25, 1.05, 'sawtooth']] },
    };
    const aliases = { lead: 'piano', pluck: 'guitar', pad: 'strings', arp: 'marimba' };
    if (cat !== 'bass') sample = aliases[sample] ?? sample;
    const presets = cat === 'bass' ? bass : melody;
    const voice = Object.hasOwn(presets, sample) ? presets[sample] : (cat === 'bass' ? bass.sub : melody.piano);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = voice.q;
    lp.frequency.setValueAtTime(voice.cutoff, t);
    lp.frequency.exponentialRampToValueAtTime(voice.end, t + (voice.sweep ?? voice.decay));
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(voice.vol, t + voice.attack);
    g.gain.exponentialRampToValueAtTime(voice.vol * voice.sustain, t + voice.decay);
    g.gain.exponentialRampToValueAtTime(voice.vol * voice.sustain * 0.85, t + voice.dur - 0.07);
    g.gain.exponentialRampToValueAtTime(0.0001, t + voice.dur);
    lp.connect(g);
    this.applyFx(g, opts.fx, t).connect(this.master);
    for (const [ratio, level, duration, type = 'sine'] of voice.partials) {
      const osc = this.ctx.createOscillator();
      const mix = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(f * ratio * (voice.pitch ?? 1), t);
      if (voice.pitch) osc.frequency.exponentialRampToValueAtTime(f * ratio, t + 0.07);
      if (opts.punchIn) osc.frequency.exponentialRampToValueAtTime(f * ratio * 0.6, t + 0.12);
      mix.gain.setValueAtTime(level, t);
      if (voice.held) {
        mix.gain.exponentialRampToValueAtTime(level * 0.95, t + duration - 0.08);
      } else {
        mix.gain.exponentialRampToValueAtTime(level * 0.02, t + duration - 0.015);
      }
      mix.gain.exponentialRampToValueAtTime(0.0001, t + duration);
      osc.connect(mix).connect(lp);
      osc.start(t); osc.stop(t + voice.dur + 0.05);
    }
  }

  // Play the microphone buffer through the selected effect.
  playSample(buffer, opts = {}) {
    if (!buffer) return;
    this.ensure();
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    if (opts.midi != null) source.playbackRate.value = 2 ** ((opts.midi - 60) / 12);
    const output = this.applyFx(source, opts.fx, this.now());
    output.connect(this.master);
    source.start(this.now());
  }

  countIn() {
    this.ensure();
    const t = this.now();
    const osc = this.ctx.createOscillator();
    osc.type = 'square'; osc.frequency.value = 1050;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.3, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    osc.connect(g).connect(this.master);
    osc.start(t); osc.stop(t + 0.07);
  }

  // ---- FX chain ----
  applyFx(node, fx, t) {
    if (!fx || !fx.type || fx.amt <= 0.01) return node;
    const ctx = this.ctx;
    switch (fx.type) {
      case 'delay': {
        const d = ctx.createDelay(1); d.delayTime.value = 0.26;
        const fb = ctx.createGain(); fb.gain.value = 0.32;
        const wet = ctx.createGain(); wet.gain.value = fx.amt;
        const out = ctx.createGain();
        node.connect(out);
        node.connect(d); d.connect(fb); fb.connect(d); d.connect(wet); wet.connect(out);
        return out;
      }
      case 'reverb': {
        const conv = ctx.createConvolver();
        conv.buffer = this.impulse();
        const wet = ctx.createGain(); wet.gain.value = fx.amt;
        const out = ctx.createGain();
        node.connect(out);
        node.connect(conv); conv.connect(wet); wet.connect(out);
        return out;
      }
      case 'distortion': {
        const ws = ctx.createWaveShaper();
        ws.curve = this.distCurve(fx.amt);
        const wet = ctx.createGain(); wet.gain.value = fx.amt;
        const out = ctx.createGain();
        node.connect(out);
        node.connect(ws); ws.connect(wet); wet.connect(out);
        return out;
      }
      case 'chorus': {
        const d = ctx.createDelay(0.05); d.delayTime.value = 0.018;
        const lfo = ctx.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 1.4;
        const lg = ctx.createGain(); lg.gain.value = 0.008;
        lfo.connect(lg).connect(d.delayTime);
        const wet = ctx.createGain(); wet.gain.value = fx.amt * 0.8;
        const out = ctx.createGain();
        node.connect(out);
        node.connect(d); d.connect(wet); wet.connect(out);
        lfo.start(t); lfo.stop(t + 0.8);
        return out;
      }
      case 'filter': {
        const f = ctx.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.value = 300 + fx.amt * 9000;
        const out = ctx.createGain();
        node.connect(f); f.connect(out);
        return out;
      }
      case 'compressor': {
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -28 + fx.amt * 22;
        comp.ratio.value = 2 + fx.amt * 10;
        const out = ctx.createGain();
        node.connect(comp); comp.connect(out);
        return out;
      }
    }
    return node;
  }

  impulse() {
    if (this._impulse) return this._impulse;
    const ctx = this.ctx;
    const seconds = 1.1, rate = ctx.sampleRate, len = Math.floor(rate * seconds);
    const buf = ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.8);
    }
    this._impulse = buf;
    return buf;
  }

  distCurve(amount) {
    const key = Math.round(amount * 10);
    if (this._curves.has(key)) return this._curves.get(key);
    const n = 256, curve = new Float32Array(n), k = amount * 6;
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / n - 1;
      curve[i] = Math.tanh(k * x);
    }
    this._curves.set(key, curve);
    return curve;
  }
}
