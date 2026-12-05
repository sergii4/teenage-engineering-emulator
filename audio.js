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
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.85;
      this.master.connect(this.ctx.destination);
      const len = this.ctx.sampleRate;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noise = buf;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  now() { return this.ctx.currentTime; }

  // ---- drums ----
  kick() {
    this.ensure();
    const t = this.now();
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(150, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    g.gain.setValueAtTime(1.0, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    osc.connect(g).connect(this.master);
    osc.start(t); osc.stop(t + 0.18);
  }

  snare() {
    this.ensure();
    const t = this.now();
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noise;
    const bp = this.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1800; bp.Q.value = 0.8;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.9, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    noise.connect(bp).connect(g).connect(this.master);
    noise.start(t); noise.stop(t + 0.16);
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle'; osc.frequency.value = 190;
    const g2 = this.ctx.createGain();
    g2.gain.setValueAtTime(0.6, t);
    g2.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    osc.connect(g2).connect(this.master);
    osc.start(t); osc.stop(t + 0.12);
  }

  hat() {
    this.ensure();
    const t = this.now();
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noise;
    const hp = this.ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 7000;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.5, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    noise.connect(hp).connect(g).connect(this.master);
    noise.start(t); noise.stop(t + 0.06);
  }

  clap() {
    this.ensure();
    const t = this.now();
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noise;
    const bp = this.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1100; bp.Q.value = 1.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.8, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    noise.connect(bp).connect(g).connect(this.master);
    noise.start(t); noise.stop(t + 0.2);
  }

  tom() {
    this.ensure();
    const t = this.now();
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, t);
    osc.frequency.exponentialRampToValueAtTime(58, t + 0.2);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.9, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    osc.connect(g).connect(this.master);
    osc.start(t); osc.stop(t + 0.26);
  }

  rim() {
    this.ensure();
    const t = this.now();
    const osc = this.ctx.createOscillator();
    osc.type = 'square'; osc.frequency.value = 840;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.35, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
    osc.connect(g).connect(this.master);
    osc.start(t); osc.stop(t + 0.05);
  }

  perc() {
    this.ensure();
    const t = this.now();
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, t);
    osc.frequency.exponentialRampToValueAtTime(280, t + 0.08);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.5, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    osc.connect(g).connect(this.master);
    osc.start(t); osc.stop(t + 0.12);
  }

  shaker() {
    this.ensure();
    const t = this.now();
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noise;
    const bp = this.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 4500; bp.Q.value = 0.7;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.4, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    noise.connect(bp).connect(g).connect(this.master);
    noise.start(t); noise.stop(t + 0.1);
  }

  playDrum(sample) {
    this.ensure();
    const map = { kick: 'kick', snare: 'snare', hat: 'hat', clap: 'clap', tom: 'tom', rim: 'rim', perc: 'perc', shaker: 'shaker' };
    const fn = map[sample];
    if (fn) this[fn]();
  }

  // ---- notes (bass / melody) ----
  playNote(sample, midi, cat, opts = {}) {
    this.ensure();
    const t = this.now();
    const f = 440 * Math.pow(2, (midi - 69) / 12);
    const osc = this.ctx.createOscillator();
    let type = 'sawtooth', cutoff = 900, vol = 0.5, dur = 0.32;
    if (cat === 'bass') {
      type = sample === '808' ? 'sine' : 'sawtooth';
      cutoff = 480; vol = 0.55; dur = 0.34;
    } else if (cat === 'melody') {
      if (sample === 'bell') { type = 'sine'; cutoff = 6000; vol = 0.4; dur = 0.5; }
      else if (sample === 'pad') { type = 'triangle'; cutoff = 2200; vol = 0.3; dur = 0.55; }
      else if (sample === 'flute') { type = 'sine'; cutoff = 3500; vol = 0.42; dur = 0.4; }
      else { type = 'square'; cutoff = 2800; vol = 0.35; dur = 0.3; }
    }
    osc.type = type;
    osc.frequency.setValueAtTime(f, t);
    if (opts.punchIn) osc.frequency.exponentialRampToValueAtTime(f * 0.6, t + 0.12);
    const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = cutoff;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(lp).connect(g);
    const node = this.applyFx(g, opts.fx, t);
    node.connect(this.master);
    osc.start(t); osc.stop(t + dur + 0.05);
  }

  // generated sample ("recorded")
  playSampleBlip(opts = {}) {
    this.ensure();
    const t = this.now();
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(196, t);
    const lfo = this.ctx.createOscillator();
    lfo.type = 'sine'; lfo.frequency.value = 6;
    const lfoGain = this.ctx.createGain(); lfoGain.gain.value = 8;
    lfo.connect(lfoGain).connect(osc.frequency);
    const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.45, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
    osc.connect(lp).connect(g);
    const node = this.applyFx(g, opts.fx, t);
    node.connect(this.master);
    osc.start(t); lfo.start(t);
    osc.stop(t + 0.6); lfo.stop(t + 0.6);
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
