// All sound is made here, live. A low drone and wind run underneath; every lamp you light adds a voice
// to a choir. Phones only let audio start inside a finished tap or a key press, so `unlock` listens for those.

const NOTES = [146.83, 220.0, 174.61, 329.63, 261.63, 110.0, 440.0]; // D minor, opening out to a ninth
const VOWEL = [[500, 9, 1], [920, 10, 0.55], [2500, 12, 0.16]]; // formants: frequency, Q, level

export class Sound {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.hushed = false;
    this.wanted = false;
    this.queue = null;
    this.voices = [];
    const unlock = () => this.unlock();
    for (const type of ['pointerup', 'touchend', 'click', 'keydown']) addEventListener(type, unlock, { capture: true, passive: true });
  }

  unlock() {
    if (!this.ctx) {
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) return;
      // Ask iOS to play even with the silent switch on.
      try {
        if (navigator.audioSession) navigator.audioSession.type = 'playback';
      } catch { /* not supported */ }
      // Nothing here needs instant response, and a longer buffer rides out busy frames without crackling.
      this.ctx = new Context({ latencyHint: 'balanced' });
      this.build();
    }
    if (this.ctx.state !== 'running' && !this.hushed) this.ctx.resume().catch(() => {});
  }

  build() {
    const c = this.ctx, t = c.currentTime;
    this.master = c.createGain();
    this.master.gain.value = this.muted ? 0 : 0.9;
    const limit = c.createDynamicsCompressor();
    limit.threshold.value = -14;
    limit.ratio.value = 6;
    limit.attack.value = 0.004;
    limit.release.value = 0.25;
    this.master.connect(limit).connect(c.destination);

    // White noise, and a brown one for wind and thumps.
    const n = c.sampleRate * 4;
    this.white = c.createBuffer(1, n, c.sampleRate);
    this.brown = c.createBuffer(1, n, c.sampleRate);
    const w = this.white.getChannelData(0), b = this.brown.getChannelData(0);
    let acc = 0;
    for (let i = 0; i < n; i++) {
      w[i] = Math.random() * 2 - 1;
      acc = (acc + 0.02 * w[i]) / 1.02;
      b[i] = acc * 3.2;
    }
    // Fade the ends of the brown loop into each other so that it doesn't click.
    for (let i = 0; i < 4000; i++) b[n - 1 - i] = b[n - 1 - i] * (i / 4000) + b[0] * (1 - i / 4000);

    // A very large, dark space.
    const len = Math.floor(c.sampleRate * 5.5), ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      let low = 0;
      for (let i = 0; i < len; i++) {
        const k = i / len;
        const shut = 0.55 * (1 - k) ** 1.5 + 0.025;
        low += ((Math.random() * 2 - 1) - low) * shut;
        d[i] = low * (1 - k) ** 2.6 * (i < 900 ? i / 900 : 1);
      }
    }
    this.space = c.createConvolver();
    this.space.buffer = ir;
    this.wet = c.createGain();
    this.wet.gain.value = 1.5;
    this.space.connect(this.wet).connect(this.master);
    this.dry = c.createGain();
    this.dry.connect(this.master);

    // Drone: two slow-beating low strings and a sub.
    this.drone = c.createGain();
    this.drone.gain.value = 0;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 170;
    lp.Q.value = 2;
    this.droneFilter = lp;
    for (const [f, g, type] of [
      [36.71, 0.4, 'sawtooth'], [36.94, 0.4, 'sawtooth'], [55.1, 0.22, 'sawtooth'], [73.42, 0.3, 'sine'], [36.71, 0.3, 'sine'],
      // The same chord higher up, beating slowly, for speakers too small to play the rest.
      [110, 0.17], [110.31, 0.17], [146.83, 0.11], [147.24, 0.11], [220.2, 0.045], [219.7, 0.045],
    ]) {
      const o = c.createOscillator(), a = c.createGain();
      o.type = type ?? 'sine';
      o.frequency.value = f;
      a.gain.value = g;
      o.connect(a).connect(type ? lp : this.drone);
      o.start(t);
    }
    lp.connect(this.drone);
    this.drone.connect(this.dry);
    const send = c.createGain();
    send.gain.value = 0.12;
    this.drone.connect(send).connect(this.space);

    // Wind: bands that wander on their own. Noise turns to static if its top end gets through, so
    // each layer starts from the dark noise and is filtered twice.
    const air = (from, type, freq, q) => {
      const s = c.createBufferSource(), f = c.createBiquadFilter(), f2 = c.createBiquadFilter(), g = c.createGain();
      s.buffer = from;
      s.loop = true;
      for (const x of [f, f2]) {
        x.type = type;
        x.frequency.value = freq;
        x.Q.value = q;
      }
      g.gain.value = 0;
      s.connect(f).connect(f2).connect(g).connect(this.dry);
      s.start(t, Math.random() * 3);
      return { g, tune: [f.frequency, f2.frequency] };
    };
    this.wind = air(this.brown, 'bandpass', 260, 1.3);
    this.whistle = air(this.brown, 'bandpass', 520, 9);
    this.rush = air(this.brown, 'lowpass', 300, 0.6);
    this.rumble = air(this.brown, 'lowpass', 85, 0.6).g;

    this.voices = NOTES.map((f) => this.voice(f));
    this.queue?.();
    this.queue = null;
  }

  /** One singer: detuned saws through vowel-shaped filters, silent until asked. */
  voice(freq) {
    const c = this.ctx, out = c.createGain(), body = c.createGain();
    out.gain.value = 0;
    const lfo = c.createOscillator(), depth = c.createGain();
    lfo.frequency.value = 4.2 + Math.random() * 1.2;
    depth.gain.value = 5;
    lfo.connect(depth);
    lfo.start();
    for (const cents of [-9, 0, 8]) {
      const o = c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = freq;
      o.detune.value = cents + Math.random() * 4 - 2;
      depth.connect(o.detune);
      o.connect(body);
      o.start();
    }
    for (const [f, q, level] of VOWEL) {
      const b = c.createBiquadFilter(), g = c.createGain();
      b.type = 'bandpass';
      b.frequency.value = f * (0.94 + Math.random() * 0.12);
      b.Q.value = q * 0.55;
      g.gain.value = level;
      body.connect(b).connect(g).connect(out);
    }
    const pan = c.createStereoPanner();
    pan.pan.value = Math.random() * 1.4 - 0.7;
    out.connect(pan);
    pan.connect(this.space);
    const direct = c.createGain();
    direct.gain.value = 0.25;
    pan.connect(direct).connect(this.dry);
    return { out, freq };
  }

  sing(i, level, seconds) {
    const v = this.voices[i];
    if (!v) return;
    const t = this.ctx.currentTime;
    v.out.gain.cancelScheduledValues(t);
    v.out.gain.setTargetAtTime(level, t, seconds / 3);
  }

  // ---------------------------------------------------------------- small helpers
  /** A burst of filtered noise. */
  puff({ from = this.white, type = 'bandpass', f0, f1 = f0, q = 1, level, attack = 0.005, length, pan = 0, wet = 0, delay = 0 }) {
    const c = this.ctx, t = c.currentTime + delay;
    const s = c.createBufferSource(), f = c.createBiquadFilter(), f2 = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner();
    s.buffer = from;
    s.loop = true; // some puffs outlast it
    for (const x of [f, f2]) { // twice, for soft edges instead of hiss
      x.type = type;
      x.Q.value = q * 0.7;
      x.frequency.setValueAtTime(f0, t);
      x.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + length);
    }
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(level, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    p.pan.value = pan;
    s.connect(f).connect(f2).connect(g).connect(p);
    p.connect(this.dry);
    if (wet) this.send(p, wet);
    s.start(t, Math.random() * 3);
    s.stop(t + length + 0.05);
  }

  send(node, amount) {
    const g = this.ctx.createGain();
    g.gain.value = amount;
    node.connect(g).connect(this.space);
  }

  /** A decaying tone, optionally sliding. */
  tone({ f0, f1 = f0, type = 'sine', level, attack = 0.004, length, pan = 0, wet = 0, dry = 1, delay = 0 }) {
    const c = this.ctx, t = c.currentTime + delay;
    const o = c.createOscillator(), g = c.createGain(), p = c.createStereoPanner(), d = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + length);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(level, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    p.pan.value = pan;
    d.gain.value = dry;
    o.connect(g).connect(p);
    p.connect(d).connect(this.dry);
    if (wet) this.send(p, wet);
    o.start(t);
    o.stop(t + length + 0.05);
  }

  get ready() {
    return !!this.ctx && !this.hushed;
  }

  // ---------------------------------------------------------------- the bridge
  begin() {
    const go = () => {
      const t = this.ctx.currentTime;
      this.drone.gain.setTargetAtTime(0.17, t, 2.5);
      this.rumble.gain.setTargetAtTime(0.2, t, 2);
      this.puff({ from: this.brown, f0: 170, f1: 480, q: 1.2, level: 0.5, attack: 3.2, length: 6.5, wet: 0.3 });
      this.bell(0.8);
      this.started = true;
    };
    if (this.ctx) go();
    else this.queue = go;
  }

  reset() {
    this.queue = null;
    clearTimeout(this.keeperTimer);
    this.started = false;
    if (!this.ctx) return;
    this.voices.forEach((_, i) => this.sing(i, 0, 3));
    const t = this.ctx.currentTime;
    for (const [p, k] of [
      [this.drone.gain, 1],
      [this.rumble.gain, 1],
      [this.wind.g.gain, 0.5],
      [this.whistle.g.gain, 0.5],
      [this.rush.g.gain, 0.3],
    ]) {
      p.cancelScheduledValues(t);
      p.setTargetAtTime(0, t, k);
    }
  }

  frame({ time, dt, mood, fall, nave, over, follow, phase }) {
    if (!this.ready || !this.started) return;
    const t = this.ctx.currentTime, set = (p, v, k = 0.25) => p.setTargetAtTime(v, t, k);
    const gust = 0.5 + 0.5 * Math.sin(time * 0.23) * Math.sin(time * 0.091 + 1);
    const shelter = 1 - 0.75 * nave;
    const tune = (layer, f, k) => layer.tune.forEach((p) => set(p, f, k));
    set(this.wind.g.gain, 0.3 * (0.35 + 0.9 * gust) * shelter * (1 + 0.6 * (1 - Math.min(1, mood))));
    tune(this.wind, 190 + 200 * gust);
    set(this.whistle.g.gain, 0.85 * gust ** 2 * shelter);
    tune(this.whistle, 470 + 190 * Math.sin(time * 0.17) * gust);
    set(this.rush.g.gain, 0.8 * fall * fall, 0.12);
    tune(this.rush, 160 + 640 * fall, 0.12);
    set(this.droneFilter.frequency, 150 + 45 * Math.sin(time * 0.11) + 90 * over + 60 * nave);
    set(this.wet.gain, 1.5 + 0.9 * nave, 0.6);
    // A heart, only when it needs to be heard.
    this.beat = (this.beat ?? 0) - dt * (0.75 + 0.6 * follow);
    if (this.beat <= 0) {
      this.beat = 1;
      if (follow > 0.15 && phase === 'walk') {
        this.tone({ f0: 58, f1: 38, level: 0.36 * follow, attack: 0.02, length: 0.22 });
        this.tone({ f0: 52, f1: 34, level: 0.26 * follow, attack: 0.02, length: 0.24, delay: 0.24 });
      }
    }
  }

  step(speed, side) {
    if (!this.ready) return;
    const k = 0.7 + Math.random() * 0.5, pan = side ? 0.14 : -0.14;
    this.puff({ f0: 1500 * k, f1: 650, q: 0.9, level: 0.034 * (0.7 + 0.4 * speed), attack: 0.018, length: 0.16, pan });
    this.puff({ f0: 2700 * k, f1: 1600, q: 1.2, level: 0.009, attack: 0.03, length: 0.22, pan, delay: 0.05 });
    this.puff({ from: this.brown, type: 'lowpass', f0: 170, f1: 60, level: 0.30 * (0.6 + 0.4 * speed), length: 0.13, pan, wet: 0.05 });
  }

  creak(amount) {
    if (!this.ready || Math.random() > 0.45) return;
    const f = 1250 + Math.random() * 700;
    this.tone({ f0: f, f1: f * (0.86 + Math.random() * 0.25), type: 'triangle', level: 0.006 + 0.02 * amount, attack: 0.03, length: 0.13, pan: 0.3, wet: 0.15 });
  }

  /** The lantern leans towards a lamp. */
  reach() {
    if (!this.ready) return;
    this.puff({ f0: 300, f1: 1300, q: 1.8, level: 0.05, attack: 1.3, length: 1.7, wet: 0.4 });
  }

  lamp(i) {
    if (!this.ready) return;
    const f = NOTES[i] * (NOTES[i] < 200 ? 4 : 2);
    this.puff({ f0: 1500, f1: 240, q: 0.9, level: 0.2, attack: 0.03, length: 0.8, wet: 0.3 });
    this.puff({ from: this.brown, type: 'lowpass', f0: 260, f1: 40, level: 0.7, length: 1.0, wet: 0.4 });
    for (const [k, a, l] of [[1, 0.10, 5], [2.76, 0.045, 3.2], [5.4, 0.022, 1.8], [0.5, 0.05, 6]]) this.tone({ f0: f * k, level: a, length: l, wet: 0.7, dry: 0.5 });
    this.sing(i, 0.085, 7);
  }

  snuff(i, far) {
    if (!this.ready) return;
    const near = 1 / (1 + far * 1.4);
    this.sing(i, 0, 2.2);
    this.puff({ f0: 1100, f1: 160, q: 0.9, level: 0.24 * near, attack: 0.02, length: 0.7, wet: 0.5 });
    this.tone({ f0: 41, f1: 27, level: 0.5 * near + 0.12, attack: 0.02, length: 2.4, wet: 0.5 });
  }

  bell(gain = 1) {
    if (!this.ready) return;
    const f = 73.42, pan = Math.random() * 1.2 - 0.6;
    for (const [k, a, l] of [[1, 0.5, 9], [2, 0.42, 7], [2.38, 0.36, 5.5], [3, 0.2, 4], [4.02, 0.22, 3.2], [5.35, 0.1, 2.2], [6.7, 0.06, 1.6]]) {
      this.tone({ f0: f * k, level: a * 0.085 * gain, attack: 0.012, length: l, pan, wet: 1.1, dry: 0.12 });
    }
  }

  /** A foot the size of a house. */
  boom(d, pan) {
    if (!this.ready) return;
    const k = 1 / (1 + (d / 70) ** 1.6);
    this.tone({ f0: 62, f1: 22, level: 0.95 * k, attack: 0.012, length: 1.9, pan: pan * 0.6, wet: 0.35 });
    this.puff({ from: this.brown, type: 'lowpass', f0: 420, f1: 45, level: 1.5 * k, attack: 0.01, length: 1.6, pan: pan * 0.6, wet: 0.6 });
    this.puff({ f0: 1400, f1: 300, q: 0.5, level: 0.05 * k, attack: 0.15, length: 2.4, pan, delay: 0.1, wet: 0.5 });
  }

  /** Stone moving on stone, or a voice. */
  groan() {
    if (!this.ready) return;
    const c = this.ctx, t = c.currentTime, g = c.createGain(), f = c.createBiquadFilter(), f2 = c.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 3.2;
    f.frequency.setValueAtTime(130, t);
    f.frequency.linearRampToValueAtTime(420, t + 2.2);
    f.frequency.linearRampToValueAtTime(110, t + 6.5);
    f2.type = 'lowpass';
    f2.frequency.value = 900;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.55, t + 1.6);
    g.gain.linearRampToValueAtTime(0.35, t + 4.2);
    g.gain.linearRampToValueAtTime(0, t + 7);
    for (const m of [1, 1.006, 1.503, 0.5]) {
      const o = c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(49 * m, t);
      o.frequency.linearRampToValueAtTime(61 * m, t + 2);
      o.frequency.linearRampToValueAtTime(38 * m, t + 6.8);
      o.connect(f);
      o.start(t);
      o.stop(t + 7.1);
    }
    f.connect(f2).connect(g);
    const d = c.createGain();
    d.gain.value = 0.35;
    g.connect(d).connect(this.dry);
    this.send(g, 0.9);
  }

  /** Someone coming apart. */
  whisper(pan) {
    if (!this.ready) return;
    for (let i = 0; i < 7; i++) {
      this.puff({ f0: 1700 + Math.random() * 2600, f1: 1200 + Math.random() * 2600, q: 5, level: 0.07 - i * 0.007, attack: 0.05, length: 0.16 + Math.random() * 0.16, delay: i * 0.13 + Math.random() * 0.05, pan, wet: 0.7 });
    }
    this.puff({ f0: 700, f1: 2400, q: 1, level: 0.045, attack: 0.5, length: 2.4, pan, wet: 0.7 });
  }

  slip() {
    if (!this.ready) return;
    this.puff({ f0: 1800, f1: 400, q: 0.7, level: 0.16, attack: 0.02, length: 0.5 });
    this.tone({ f0: 70, f1: 24, level: 0.4, attack: 0.4, length: 5, wet: 0.5 });
  }

  land() {
    if (!this.ready) return;
    this.puff({ from: this.brown, type: 'lowpass', f0: 300, f1: 50, level: 1.2, length: 0.5, wet: 0.3 });
    this.puff({ f0: 1700, f1: 450, q: 0.8, level: 0.16, attack: 0.01, length: 0.6, wet: 0.2 });
  }

  /** Every lamp there is. */
  finale() {
    if (!this.ready) return;
    NOTES.forEach((_, i) => this.sing(i, 0.12, 5 + i));
    const t = this.ctx.currentTime;
    this.drone.gain.setTargetAtTime(0.26, t, 3);
    for (let i = 0; i < 34; i++) {
      const f = NOTES[Math.floor(Math.random() * NOTES.length)] * (Math.random() < 0.5 ? 4 : 8);
      this.tone({ f0: f, level: 0.02 * (1 - i / 50), length: 2.8, attack: 0.01, delay: 0.3 + i * 0.27 + Math.random() * 0.25, pan: Math.random() * 1.8 - 0.9, wet: 0.9, dry: 0.3 });
    }
  }

  keeper() {
    if (!this.ready) return;
    this.bell(1.2);
    NOTES.forEach((_, i) => this.sing(i, i === 0 || i === 5 ? 0.12 : 0.03, 3));
    clearTimeout(this.keeperTimer);
    this.keeperTimer = setTimeout(() => {
      if (this.ctx && this.started) this.voices.forEach((_, i) => this.sing(i, 0.1, 4));
    }, 4200);
  }

  // ---------------------------------------------------------------- switches
  mute(on) {
    this.muted = on;
    if (this.ctx) this.master.gain.setTargetAtTime(on ? 0 : 0.9, this.ctx.currentTime, 0.05);
  }

  hush(on) {
    this.hushed = on;
    if (!this.ctx) return;
    if (on) this.ctx.suspend().catch(() => {});
    else this.ctx.resume().catch(() => {});
  }
}
