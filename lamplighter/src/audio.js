// All sound is made here, live. A low drone and wind run underneath; every lamp you light adds a voice
// to a choir. Phones only let audio start inside a finished tap or a key press, so `unlock` listens for those.

import { TUNE } from './curios.js';

const NOTES = [146.83, 220.0, 174.61, 329.63, 261.63, 110.0, 440.0]; // D minor, opening out to a ninth
const VOWEL = [[500, 9, 1], [920, 10, 0.55], [2500, 12, 0.16]]; // formants: frequency, Q, level

const clampPan = (x) => Math.max(-1, Math.min(1, x));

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
    // Everything passes through a veil that closes under water, and a little on the other side of the door.
    this.veil = c.createBiquadFilter();
    this.veil.type = 'lowpass';
    this.veil.frequency.value = 18000;
    this.veil.Q.value = 0.4;
    this.veil.connect(this.master);
    this.space.connect(this.wet).connect(this.veil);
    this.dry = c.createGain();
    this.dry.connect(this.veil);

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
    // The drone, and the lamps' own voices, sink when the lantern is put out.
    this.droneDark = c.createGain();
    this.drone.connect(this.droneDark).connect(this.dry);
    const send = c.createGain();
    send.gain.value = 0.12;
    this.droneDark.connect(send).connect(this.space);
    this.lampVoices = [c.createGain(), c.createGain()];
    this.lampVoices[0].connect(this.space);
    this.lampVoices[1].connect(this.dry);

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
    this.water = air(this.brown, 'bandpass', 300, 0.5);

    // Something very large, breathing; nearer, it turns out to be purring.
    this.great = air(this.brown, 'bandpass', 170, 0.6);
    const deep = c.createBufferSource(), low = c.createBiquadFilter(), beat = c.createGain(), pulse = c.createOscillator(), depth = c.createGain();
    deep.buffer = this.brown;
    deep.loop = true;
    low.type = 'lowpass';
    low.frequency.value = 210;
    beat.gain.value = 0.5;
    pulse.frequency.value = 21;
    depth.gain.value = 0.5;
    pulse.connect(depth).connect(beat.gain);
    this.purring = c.createGain();
    this.purring.gain.value = 0;
    deep.connect(low).connect(beat).connect(this.purring).connect(this.dry);
    this.purrBeat = pulse.frequency;
    deep.start(t);
    pulse.start(t);

    this.voices = NOTES.map((f) => this.voice(f, this.lampVoices));
    this.choir = [146.83, 293.66, 110].map((f) => this.voice(f, [this.space, this.dry]));
    this.queue?.();
    this.queue = null;
  }

  /** One singer: detuned saws through vowel-shaped filters, silent until asked. */
  voice(freq, [wet, dry]) {
    const c = this.ctx, out = c.createGain(), body = c.createGain();
    out.gain.value = 0;
    const lfo = c.createOscillator(), depth = c.createGain();
    lfo.frequency.value = 4.2 + Math.random() * 1.2;
    depth.gain.value = 5;
    lfo.connect(depth);
    lfo.start();
    const pitch = [];
    for (const cents of [-9, 0, 8]) {
      const o = c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = freq;
      pitch.push(o.frequency);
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
    pan.connect(wet);
    const direct = c.createGain();
    direct.gain.value = 0.25;
    pan.connect(direct).connect(dry);
    return { out, freq, pitch };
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
      [this.water.g.gain, 0.5],
    ]) {
      p.cancelScheduledValues(t);
      p.setTargetAtTime(0, t, k);
    }
  }

  frame({ time, dt, mood, fall, nave, over, follow, phase, pale, under, water, dark = 0, choir = 0, great = 0, ending = 0 }) {
    if (!this.ready || !this.started) return;
    const t = this.ctx.currentTime, set = (p, v, k = 0.25) => p.setTargetAtTime(v, t, k);
    const tune = (layer, f, k) => layer.tune.forEach((p) => set(p, f, k));
    const gust = 0.5 + 0.5 * Math.sin(time * 0.23) * Math.sin(time * 0.091 + 1);
    const shelter = (1 - 0.75 * nave) * (1 - 0.7 * pale) * (1 - 0.85 * under) * (1 - 0.6 * dark);
    set(this.veil.frequency, 18000 * (620 / 18000) ** under * (3200 / 18000) ** (pale * (1 - under)), 0.12);
    // Water, lapping louder as it nears your feet.
    const lap = Math.exp(-(((water - 0.3) / (water > 0.3 ? 1.6 : 9)) ** 2));
    set(this.water.g.gain, lap * (0.5 + 0.35 * Math.sin(time * 1.7) * Math.sin(time * 0.61)) * 0.5 + 0.12 * under);
    tune(this.water, 300 + 140 * Math.sin(time * 1.3) - 170 * under);
    set(this.wind.g.gain, 0.3 * (0.35 + 0.9 * gust) * shelter * (1 + 0.6 * (1 - Math.min(1, mood))));
    tune(this.wind, 190 + 200 * gust);
    set(this.whistle.g.gain, 0.85 * gust ** 2 * shelter);
    tune(this.whistle, 470 + 190 * Math.sin(time * 0.17) * gust);
    set(this.rush.g.gain, 0.8 * fall * fall, 0.12);
    tune(this.rush, 160 + 640 * fall, 0.12);
    set(this.droneFilter.frequency, 150 + 45 * Math.sin(time * 0.11) + 90 * over + 60 * nave);
    set(this.wet.gain, 1.5 + 0.9 * nave, 0.6);
    this.night(set, { time, dt, dark, choir, great, ending, under });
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

  /** Everything that is only heard with the light out. */
  night(set, { time, dt, dark, choir, great, ending, under }) {
    set(this.droneDark.gain, 1 - 0.78 * dark);
    for (const g of this.lampVoices) set(g.gain, 1 - 0.85 * dark);
    // In for three seconds, out for four.
    const x = (Math.max(0, time) / 7.4) % 1, breath = x < 0.4 ? Math.sin((x / 0.4) * Math.PI) ** 1.5 : 0.8 * Math.sin(((x - 0.4) / 0.6) * Math.PI) ** 1.2, heard = dark * (1 - ending);
    set(this.great.g.gain, heard * (1 - 0.7 * under) * breath * (0.16 + 0.55 * great));
    this.great.tune.forEach((p) => set(p, (x < 0.4 ? 200 : 135) + 50 * breath));
    set(this.purring.gain, heard * great * great * (0.30 + 0.35 * breath));
    set(this.purrBeat, x < 0.4 ? 23.5 : 20);
    // The congregation has the tune, slowly, an octave apart, over one held note.
    this.hum = (this.hum ?? 0) - dt;
    if (choir > 0.02 && this.hum <= 0) {
      this.hum = 0.58;
      const i = (this.verse = ((this.verse ?? -1) + 1) % TUNE.length), n = TUNE[i], t = this.ctx.currentTime;
      const to = (v, f) => v.pitch.forEach((p) => p.setTargetAtTime(f, t, 0.05));
      if (n !== null) {
        to(this.choir[0], 146.83 * 2 ** (n / 12));
        to(this.choir[1], 293.66 * 2 ** (n / 12));
      }
      if (i % 14 === 0) to(this.choir[2], [110, 146.83, 98][(i / 14) % 3]);
    }
    if (choir <= 0.02) this.verse = undefined;
    [0.085, 0.040, 0.075].forEach((k, i) => set(this.choir[i].out.gain, choir * k * (1 - ending), 0.4));
    // And the stars, now and then.
    if (Math.random() < dt * 0.55 * heard * (1 - under)) {
      const f = 587.33 * 2 ** ([0, 3, 7, 10, 12, 15, 19][Math.floor(Math.random() * 7)] / 12) * 2;
      this.tone({ f0: f, level: 0.004 + 0.008 * Math.random(), attack: 0.02, length: 2.6, pan: Math.random() * 1.8 - 0.9, wet: 1.2, dry: 0.2 });
    }
  }

  /** One breath, and it is out. */
  douse() {
    if (!this.ready) return;
    this.puff({ f0: 620, f1: 1050, q: 0.9, level: 0.17, attack: 0.05, length: 0.32 });
    this.puff({ from: this.brown, type: 'lowpass', f0: 420, f1: 60, level: 0.9, attack: 0.02, length: 0.9, delay: 0.16, wet: 0.4 });
    this.tone({ f0: 74, f1: 31, level: 0.5, attack: 0.03, length: 3.2, delay: 0.16, wet: 0.6 });
    this.tone({ f0: 293.66, f1: 146.83, level: 0.03, attack: 0.9, length: 4.5, delay: 0.3, wet: 1.2, dry: 0.2 });
  }

  match() {
    if (!this.ready) return;
    this.puff({ f0: 1500, f1: 2300, q: 1.1, level: 0.10, attack: 0.03, length: 0.2 });
    this.puff({ f0: 2000, f1: 900, q: 0.8, level: 0.14, attack: 0.02, length: 0.5, delay: 0.26 });
    this.puff({ from: this.brown, f0: 260, f1: 620, q: 0.7, level: 0.9, attack: 0.25, length: 1.1, delay: 0.62, wet: 0.2 });
    this.tone({ f0: 146.83, f1: 293.66, level: 0.05, attack: 0.5, length: 2.2, delay: 0.7, wet: 0.9 });
  }

  /** Something that would rather you put the light out. */
  beckon() {
    if (!this.ready) return;
    this.puff({ f0: 480, f1: 820, q: 1.8, level: 0.05, attack: 0.7, length: 1.3, pan: Math.random() - 0.5, wet: 0.6 });
    for (const [f, d] of [[587.33, 0], [880, 0.18], [698.46, 0.4]]) this.tone({ f0: f, level: 0.013, attack: 0.9, length: 2.8, delay: d, pan: Math.random() * 1.4 - 0.7, wet: 1.3, dry: 0.1 });
  }

  leave() {
    if (!this.ready) return;
    this.bell(1.1);
    this.voices.forEach((_, i) => this.sing(i, 0, 3));
  }

  /** Back in the red, with nobody in it. */
  home() {
    if (!this.ready) return;
    [0, 1, 3, 5].forEach((i) => this.sing(i, 0.06, 9));
    this.drone.gain.setTargetAtTime(0.17, this.ctx.currentTime, 3);
    this.bell(0.9);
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

  // ---------------------------------------------------------------- what you come across
  /** Speech with the words taken out: a buzzing throat behind two moving formants. */
  say({ f, syllables, pace = 0.2, level, pan = 0, wet = 0.2, delay = 0, tinny = false }) {
    const c = this.ctx, t = c.currentTime + delay, long = syllables * pace + 0.3;
    const o = c.createOscillator(), a = c.createBiquadFilter(), b = c.createBiquadFilter(), g = c.createGain(), k = c.createGain(), p = c.createStereoPanner();
    o.type = 'sawtooth';
    a.type = b.type = 'bandpass';
    a.Q.value = 5;
    b.Q.value = 7;
    k.gain.value = 0.5;
    g.gain.setValueAtTime(0, t);
    for (let i = 0; i < syllables; i++) {
      const at = t + i * pace * (0.9 + Math.random() * 0.2), up = Math.sin((i / syllables) * Math.PI);
      o.frequency.setTargetAtTime(f * (0.92 + 0.16 * up + Math.random() * 0.1), at, 0.05);
      a.frequency.setTargetAtTime((tinny ? 520 : 320) + Math.random() * 420, at, 0.04);
      b.frequency.setTargetAtTime(1050 + Math.random() * 1000, at, 0.04);
      g.gain.setTargetAtTime(level * (0.6 + Math.random() * 0.5), at, 0.025);
      g.gain.setTargetAtTime(level * 0.08, at + pace * 0.62, 0.03);
    }
    g.gain.setTargetAtTime(0, t + syllables * pace, 0.05);
    p.pan.value = pan;
    o.connect(a).connect(g);
    o.connect(b).connect(k).connect(g);
    g.connect(p).connect(this.dry);
    if (wet) this.send(p, wet);
    o.start(t);
    o.stop(t + long);
  }

  crows(pan) {
    if (!this.ready) return;
    for (const [delay, f, l] of [[0, 520, 1], [0.34, 470, 0.8], [0.95, 560, 0.55], [1.3, 500, 0.5], [2.6, 480, 0.25]]) {
      const c = this.ctx, t = c.currentTime + delay;
      const o = c.createOscillator(), rough = c.createOscillator(), depth = c.createGain(), v = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(f * 1.12, t);
      o.frequency.exponentialRampToValueAtTime(f * 0.8, t + 0.26);
      rough.frequency.value = 68;
      depth.gain.value = 95;
      rough.connect(depth).connect(o.frequency);
      v.type = 'bandpass';
      v.frequency.value = 1350;
      v.Q.value = 2.2;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.2 * l, t + 0.03);
      g.gain.setTargetAtTime(0, t + 0.17, 0.035);
      p.pan.value = clampPan(pan + (Math.random() - 0.5));
      o.connect(v).connect(g).connect(p).connect(this.dry);
      this.send(p, 0.7);
      for (const x of [o, rough]) {
        x.start(t);
        x.stop(t + 0.5);
      }
    }
  }

  flap(pan, d) {
    if (!this.ready) return;
    for (let i = 0; i < 7; i++) this.puff({ from: this.brown, type: 'bandpass', f0: 420, f1: 210, q: 0.7, level: (1.1 * (1 - i / 8)) / (1 + d * 0.12), attack: 0.03, length: 0.1, delay: i * 0.085 + Math.random() * 0.02, pan });
  }

  purr() {
    if (!this.ready) return;
    const c = this.ctx, t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), beat = c.createGain(), o = c.createOscillator(), deep = c.createGain(), g = c.createGain();
    s.buffer = this.brown;
    s.loop = true;
    f.type = 'lowpass';
    f.frequency.value = 260;
    beat.gain.value = 0.5;
    o.frequency.value = 25;
    deep.gain.value = 0.5;
    o.connect(deep).connect(beat.gain);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.36, t + 0.5);
    g.gain.setValueAtTime(0.36, t + 1.0);
    g.gain.linearRampToValueAtTime(0.18, t + 1.25);
    g.gain.linearRampToValueAtTime(0.32, t + 1.6);
    g.gain.linearRampToValueAtTime(0, t + 2.6);
    s.connect(f).connect(beat).connect(g).connect(this.dry);
    for (const x of [s, o]) {
      x.start(t);
      x.stop(t + 2.7);
    }
  }

  meow(pan, d = 4) {
    if (!this.ready) return;
    const c = this.ctx, t = c.currentTime, o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner(), k = 0.95 + Math.random() * 0.12;
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(480 * k, t);
    o.frequency.linearRampToValueAtTime(690 * k, t + 0.16);
    o.frequency.linearRampToValueAtTime(610 * k, t + 0.34);
    o.frequency.linearRampToValueAtTime(400 * k, t + 0.62);
    f.type = 'bandpass';
    f.Q.value = 3;
    f.frequency.setValueAtTime(700, t);
    f.frequency.linearRampToValueAtTime(1700, t + 0.2);
    f.frequency.linearRampToValueAtTime(750, t + 0.6);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.18 / (1 + d * 0.06), t + 0.07);
    g.gain.setTargetAtTime(0, t + 0.42, 0.07);
    p.pan.value = pan;
    o.connect(f).connect(g).connect(p).connect(this.dry);
    this.send(p, 0.5);
    o.start(t);
    o.stop(t + 0.95);
  }

  breath(pan) {
    if (!this.ready) return;
    this.puff({ f0: 520, f1: 1150, q: 1.6, level: 0.11, attack: 0.55, length: 0.8, pan, wet: 0.25 });
  }

  tick(odd, d, pan) {
    if (!this.ready) return;
    const near = 1 / (1 + (d / 7) ** 1.7), f = odd ? 1150 : 900;
    this.tone({ f0: f, f1: f * 0.7, type: 'triangle', level: 0.11 * near, attack: 0.001, length: 0.035, pan, wet: 0.35 });
    this.tone({ f0: odd ? 210 : 170, f1: 120, level: 0.16 * near, attack: 0.002, length: 0.06, pan, wet: 0.2 });
  }

  /** Several people, quietly, all at once. */
  murmur(pan) {
    if (!this.ready) return;
    for (let i = 0; i < 6; i++) this.say({ f: 92 + i * 17, syllables: 8 + (i % 3) * 3, pace: 0.19 + 0.02 * i, level: 0.11, pan: clampPan(pan + (i - 2.5) * 0.25), wet: 0.6, delay: i * 0.23 });
  }

  /** One note of the music box: semitones above D. */
  box(n, d, pan) {
    if (!this.ready) return;
    const f = 587.33 * 2 ** (n / 12) * (1 + (Math.random() - 0.5) * 0.004), l = 0.085 / (1 + (d / 9) ** 1.4);
    this.tone({ f0: f, level: l, attack: 0.002, length: 1.5, pan, wet: 0.6 });
    this.tone({ f0: f * 3.01, level: l * 0.22, attack: 0.001, length: 0.35, pan, wet: 0.4 });
    this.tone({ f0: 2100, f1: 1500, type: 'triangle', level: l * 0.12, attack: 0.001, length: 0.02, pan });
  }

  chime(n, pan) {
    if (!this.ready) return;
    const f = 587.33 * 2 ** (n / 12);
    for (const [k, a, l] of [[1, 0.055, 3.4], [2.76, 0.014, 1.6], [5.4, 0.004, 0.7], [0.5, 0.03, 4]]) this.tone({ f0: f * k, level: a, attack: 0.004, length: l, pan, wet: 1, dry: 0.45 });
  }

  door() {
    if (!this.ready) return;
    this.tone({ f0: 160, f1: 90, type: 'triangle', level: 0.3, attack: 0.002, length: 0.07, wet: 0.3 });
    let at = 0.15, f = 300;
    for (let i = 0; i < 34; i++) {
      this.tone({ f0: f * (1 + Math.random() * 0.05), f1: f * 0.9, type: 'sawtooth', level: 0.02 + 0.018 * Math.sin((i / 34) * Math.PI), attack: 0.002, length: 0.03, delay: at, wet: 0.5, dry: 0.5 });
      at += 0.028 + 0.05 * Math.abs(Math.sin(i * 0.5)) * Math.random();
      f = 270 + 130 * Math.sin(i * 0.17) + i * 4;
    }
  }

  through(beyond) {
    if (!this.ready) return;
    this.tone({ f0: 90, f1: 27, level: 0.6, attack: 0.02, length: 2.6, wet: 0.7 });
    this.puff({ from: this.brown, f0: beyond ? 700 : 260, f1: beyond ? 220 : 620, q: 0.8, level: 0.9, attack: 0.25, length: 2.4, wet: 0.7 });
    for (const [f, l] of beyond ? [[587.33, 7], [880, 8], [1318.5, 9]] : [[146.83, 6], [220, 7], [293.66, 7]]) this.tone({ f0: f, level: 0.035, attack: 1.4, length: l, wet: 1.2, dry: 0.3 });
  }

  balloon(pan) {
    if (!this.ready) return;
    this.tone({ f0: 760, f1: 1080, type: 'triangle', level: 0.03, attack: 0.02, length: 0.12, pan });
    this.tone({ f0: 293.66, f1: 587.33, level: 0.05, attack: 0.5, length: 3.4, pan, wet: 1 });
  }

  ring(d, pan) {
    if (!this.ready) return;
    const c = this.ctx, t = c.currentTime, near = 0.16 / (1 + (d / 9) ** 1.35);
    const g = c.createGain(), hammer = c.createGain(), o = c.createOscillator(), deep = c.createGain(), p = c.createStereoPanner();
    hammer.gain.value = 0.55;
    o.type = 'triangle';
    o.frequency.value = 21;
    deep.gain.value = 0.45;
    o.connect(deep).connect(hammer.gain);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(near, t + 0.02);
    g.gain.setValueAtTime(near, t + 1.5);
    g.gain.exponentialRampToValueAtTime(near * 0.001, t + 2.6);
    const parts = [[1174, 0.5], [1480, 0.42], [2790, 0.12], [3520, 0.07]].map(([f, a]) => {
      const q = c.createOscillator(), k = c.createGain();
      q.frequency.value = f;
      k.gain.value = a;
      q.connect(k).connect(hammer);
      return q;
    });
    p.pan.value = pan;
    hammer.connect(g).connect(p).connect(this.dry);
    this.send(p, 0.55);
    for (const x of [o, ...parts]) {
      x.start(t);
      x.stop(t + 2.7);
    }
  }

  answer(second) {
    if (!this.ready) return;
    this.tone({ f0: 1500, f1: 700, type: 'triangle', level: 0.14, attack: 0.001, length: 0.03 });
    this.tone({ f0: 420, f1: 260, type: 'triangle', level: 0.16, attack: 0.001, length: 0.05, delay: 0.09 });
    if (second) {
      for (let i = 0; i < 3; i++) this.puff({ f0: i % 2 ? 900 : 620, f1: i % 2 ? 560 : 1050, q: 2, level: 0.10, attack: 0.5, length: 0.95, delay: 0.5 + i * 1.05, pan: -0.1 });
      this.say({ f: 78, syllables: 3, pace: 0.3, level: 0.34, wet: 0.1, delay: 1.5, tinny: true });
    } else this.say({ f: 118, syllables: 9, pace: 0.2, level: 0.3, wet: 0.08, delay: 0.7, tinny: true });
  }

  oar(d, pan, under) {
    if (!this.ready) return;
    const near = 1 / (1 + (d / 12) ** 1.5);
    this.tone({ f0: 230, f1: 130, type: 'triangle', level: 0.2 * near, attack: 0.002, length: 0.07, pan, wet: 0.5 });
    this.tone({ f0: 300, f1: 170, type: 'triangle', level: 0.12 * near, attack: 0.002, length: 0.06, pan, wet: 0.5, delay: 0.16 });
    if (under > 0.5) this.puff({ from: this.brown, f0: 500, f1: 170, q: 0.7, level: 1.4 * near, attack: 0.12, length: 0.7, pan, wet: 0.4, delay: 0.1 });
  }

  bubbles(count, over, level = 0.05) {
    for (let i = 0; i < count; i++) {
      const f = 170 + Math.random() * 420;
      this.tone({ f0: f, f1: f * (1.5 + Math.random()), level: level * (0.4 + Math.random()), attack: 0.008, length: 0.06 + Math.random() * 0.09, delay: Math.random() ** 1.6 * over, pan: Math.random() * 1.4 - 0.7, wet: 0.3 });
    }
  }

  /** Your ears going under, or coming out. */
  surface(under) {
    if (!this.ready) return;
    this.puff({ from: this.brown, type: 'lowpass', f0: under ? 900 : 400, f1: under ? 120 : 1000, level: 1.3, attack: 0.03, length: 0.9, wet: 0.3 });
    this.bubbles(under ? 26 : 9, under ? 3.2 : 0.8, under ? 0.09 : 0.05);
  }

  drain() {
    if (!this.ready) return;
    this.puff({ from: this.brown, f0: 190, f1: 480, q: 0.6, level: 1.1, attack: 2.6, length: 9, wet: 0.35, delay: 1.1 });
    this.puff({ from: this.brown, type: 'lowpass', f0: 90, f1: 150, level: 0.9, attack: 2, length: 8, wet: 0.2, delay: 1.1 });
    for (let i = 0; i < 26; i++) {
      const f = 760 + Math.random() * 900;
      this.tone({ f0: f, f1: f * 1.35, level: 0.022 * Math.random() + 0.006, attack: 0.002, length: 0.07, delay: 9 + Math.random() ** 1.4 * 13, pan: Math.random() * 1.6 - 0.8, wet: 0.9, dry: 0.5 });
    }
  }

  whale(pan) {
    if (!this.ready) return;
    const c = this.ctx, t = c.currentTime;
    const cry = (shape, type, level, delay) => {
      const o = c.createOscillator(), wob = c.createOscillator(), deep = c.createGain(), f = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner();
      const from = t + delay, long = shape[shape.length - 1][0];
      o.type = type;
      shape.forEach(([at, hz], i) => (i ? o.frequency.exponentialRampToValueAtTime(hz, from + at) : o.frequency.setValueAtTime(hz, from)));
      wob.frequency.value = 5.3;
      deep.gain.value = shape[0][1] * 0.012;
      wob.connect(deep).connect(o.frequency);
      f.type = 'lowpass';
      f.frequency.value = 900;
      g.gain.setValueAtTime(0, from);
      g.gain.linearRampToValueAtTime(level, from + long * 0.3);
      g.gain.linearRampToValueAtTime(level * 0.7, from + long * 0.7);
      g.gain.linearRampToValueAtTime(0, from + long);
      p.pan.value = pan;
      o.connect(f).connect(g).connect(p).connect(this.dry);
      this.send(p, 1.3);
      for (const x of [o, wob]) {
        x.start(from);
        x.stop(from + long + 0.05);
      }
    };
    cry([[0, 98], [1.6, 176], [3.2, 147], [4.6, 73]], 'triangle', 0.19, 0);
    cry([[0, 294], [1.2, 466], [2.0, 440], [3.4, 220]], 'sine', 0.08, 1.4);
    cry([[0, 55], [2.4, 41]], 'sine', 0.2, 3.4);
    cry([[0, 392], [0.8, 587], [2.4, 262]], 'sine', 0.06, 5.2);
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
    // The music box's tune, on all of them.
    TUNE.forEach((n, i) => {
      if (n === null) return;
      const f = 293.66 * 2 ** (n / 12);
      for (const [k, a, l] of [[1, 0.06, 3.4], [2, 0.035, 2.6], [2.76, 0.012, 1.4], [0.5, 0.05, 3.6]]) this.tone({ f0: f * k, level: a, length: l, attack: 0.008, delay: 2.4 + i * 0.44, pan: Math.sin(i) * 0.5, wet: 0.9, dry: 0.4 });
    });
    for (let i = 0; i < 22; i++) {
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
