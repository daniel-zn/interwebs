// All sound is made here, live: the hall, the machines, the staff (who speak in vowels) and a small
// works band for the occasions. Phones only let audio start inside a finished tap or a key press.

const hz = (n) => 440 * 2 ** ((n - 69) / 12), clampTo = (x, a, b) => Math.max(a, Math.min(b, x));
const VOWELS = [[730, 1090], [530, 1840], [390, 1990], [570, 840], [440, 1020], [660, 1720], [300, 870]];

// The band's pieces: [beat, length, notes, level]. Tunes written for this yard.
const TUNES = {
  // The shutter goes up.
  reveal: { bpm: 50, voice: 'brass', notes: [
    [0, 5, [38, 50, 57]], [1, 5, [62, 66]], [2.5, 5, [69]], [4, 5, [43, 55, 59, 62]], [5, 4, [67, 74]], [7, 6, [38, 50, 57, 62, 66, 73]], [8, 5, [78], 0.6],
  ] },
  // A stamp on the card.
  done: { bpm: 96, voice: 'brass', notes: [[0, 1, [62, 66], 0.6], [1, 1, [64, 67], 0.6], [2, 3, [57, 66, 69, 74], 0.7]] },
  // Standing on it.
  top: { bpm: 54, voice: 'reed', notes: [
    [0, 4, [50, 57]], [1, 1.5, [78]], [2.5, 1.5, [76]], [4, 4, [47, 54]], [4.5, 1.5, [74]], [6, 2, [69]], [8, 4, [43, 55]], [9, 1.5, [71]], [10.5, 1.5, [74]], [12, 5, [45, 52]], [12.5, 4, [73]],
    [17, 4, [50, 57]], [18, 1.5, [78]], [19.5, 1.5, [81]], [21, 4, [47, 54]], [21.5, 3, [79]], [25, 4, [43, 50]], [25.5, 1.5, [76]], [27, 2, [74]], [29, 6, [38, 50, 57]], [29.5, 5, [74, 78]],
  ] },
  // The first morning it ever has. It takes its time, and then there's the sun.
  dawn: { bpm: 52, voice: 'brass', notes: [
    [0, 8, [38, 45], 0.7], [3, 3, [57], 0.5], [5, 3, [62], 0.5], [8, 6, [43, 50, 59], 0.7], [8.5, 2.5, [66], 0.6], [11, 3, [64], 0.6],
    [14, 5, [40, 47, 55, 59], 0.8], [14, 2, [67], 0.7], [16, 1.5, [69], 0.7], [17.5, 1.5, [71], 0.8], [19, 4, [45, 52, 57, 61], 0.9], [19, 1.5, [73], 0.9], [20.5, 1.5, [76], 0.9],
    [22, 7, [38, 50, 57, 62, 66], 1.3], [22, 4, [78], 1.2], [26, 1.5, [76]], [27.5, 1.5, [74]], [29, 5, [43, 55, 59, 62], 1.1], [29, 3, [83], 1.1], [32, 2, [81], 0.9],
    [34, 4, [40, 52, 55, 59], 0.9], [34, 4, [79], 0.8], [38, 9, [38, 50, 57, 62, 66], 0.8], [38, 8, [78], 0.6],
  ] },
  // Letting the cloud go.
  letgo: { bpm: 46, voice: 'reed', notes: [
    [0, 4, [43, 59]], [0.5, 2, [74]], [2.5, 1.5, [78]], [4, 4, [42, 57]], [4, 3, [81]], [8, 4, [40, 55]], [8, 2, [79]], [10, 2, [76]], [12, 6, [38, 54, 57]], [12, 5, [74]],
  ] },
  // Away.
  away: { bpm: 56, voice: 'brass', notes: [
    [0, 4, [38, 50, 57, 62]], [0, 2, [66]], [2, 1, [69]], [3, 1, [71]],
    [4, 4, [43, 50, 59]], [4, 3, [74]], [7, 1, [73]],
    [8, 4, [47, 54, 62]], [8, 2, [71]], [10, 2, [66]],
    [12, 4, [45, 52, 57, 61]], [12, 3, [69]], [15, 1, [71]],
    [16, 4, [43, 55, 59]], [16, 2, [74]], [18, 1, [76]], [19, 1, [78]],
    [20, 4, [42, 54, 57]], [20, 3, [81]], [23, 1, [78]],
    [24, 4, [40, 52, 55, 59]], [24, 2, [79]], [26, 2, [76]],
    [28, 4, [45, 57, 61, 64]], [28, 4, [76]],
    [32, 4, [38, 50, 57, 62, 66], 1.2], [32, 3, [78], 1.2], [35, 1, [81]],
    [36, 4, [43, 55, 62, 67], 1.2], [36, 4, [83], 1.2],
    [40, 4, [45, 57, 64, 67]], [40, 2, [81]], [42, 2, [79]],
    [44, 8, [38, 50, 57, 62, 66], 1.1], [44, 8, [78, 86], 0.9],
  ] },
};

export class Sound {
  constructor() {
    this.ctx = null;
    this.muted = this.hushed = false;
    this.pending = null;
    const unlock = () => this.unlock();
    for (const type of ['pointerup', 'touchend', 'click', 'keydown']) addEventListener(type, unlock, { capture: true, passive: true });
  }

  unlock() {
    if (!this.ctx) {
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) return;
      try {
        if (navigator.audioSession) navigator.audioSession.type = 'playback';
      } catch { /* not supported */ }
      this.ctx = new Context({ latencyHint: 'balanced' });
      this.build();
      if (this.hushed) this.ctx.suspend().catch(() => {});
    }
    if (this.ctx.state !== 'running' && !this.hushed) this.ctx.resume().catch(() => {});
  }

  build() {
    const c = this.ctx, t = c.currentTime;
    this.master = c.createGain();
    this.master.gain.value = this.muted ? 0 : 0.85;
    const limit = c.createDynamicsCompressor();
    limit.threshold.value = -13;
    limit.ratio.value = 7;
    limit.attack.value = 0.004;
    limit.release.value = 0.22;
    this.master.connect(limit).connect(c.destination);
    const n = c.sampleRate * 3;
    this.white = c.createBuffer(1, n, c.sampleRate);
    this.brown = c.createBuffer(1, n, c.sampleRate);
    const w = this.white.getChannelData(0), b = this.brown.getChannelData(0);
    let acc = 0;
    for (let i = 0; i < n; i++) {
      w[i] = Math.random() * 2 - 1;
      acc = (acc + 0.02 * w[i]) / 1.02;
      b[i] = acc * 3.2;
    }
    for (let i = 0; i < 4000; i++) b[n - 1 - i] = b[n - 1 - i] * (i / 4000) + b[0] * (1 - i / 4000);
    // The hall: seven seconds to the far wall and back.
    const len = Math.floor(c.sampleRate * 6.5), ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      let low = 0;
      for (let i = 0; i < len; i++) {
        const k = i / len;
        low += ((Math.random() * 2 - 1) - low) * (0.5 * (1 - k) ** 2 + 0.02);
        d[i] = low * (1 - k) ** 2.8 * (i < 1600 ? i / 1600 : 1);
      }
      for (const [s, g] of [[0.31, 0.5], [0.74, 0.35], [1.38, 0.24]]) {
        const o = Math.floor((s + ch * 0.021) * c.sampleRate);
        for (let i = 0; i < 500; i++) d[o + i] += (Math.random() * 2 - 1) * g * (1 - i / 500) * 0.3;
      }
    }
    this.space = c.createConvolver();
    this.space.buffer = ir;
    this.wet = c.createGain();
    this.wet.gain.value = 1.25;
    this.space.connect(this.wet).connect(this.master);
    this.dry = c.createGain();
    this.dry.connect(this.master);
    this.band = c.createGain();
    this.band.gain.value = 0.55;
    this.band.connect(this.dry);
    const bs = c.createGain();
    bs.gain.value = 0.6;
    this.band.connect(bs).connect(this.space);

    // The hum of the place, and air moving through it.
    this.hum = c.createGain();
    this.hum.gain.value = 0;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 220;
    for (const [f, g] of [[55, 0.3], [55.4, 0.3], [82.5, 0.12], [110.2, 0.1], [164.8, 0.035], [220.7, 0.02]]) {
      const o = c.createOscillator(), a = c.createGain();
      o.type = f < 100 ? 'triangle' : 'sine';
      o.frequency.value = f;
      a.gain.value = g;
      o.connect(a).connect(lp);
      o.start(t);
    }
    lp.connect(this.hum).connect(this.dry);
    this.air = this.loop(this.brown, 'lowpass', 420, 0.5);
    this.water = this.loop(this.white, 'bandpass', 900, 0.6);
    this.deep = this.loop(this.brown, 'lowpass', 160, 0.7);
    this.wind = this.loop(this.brown, 'bandpass', 480, 1.1);
    this.quake = this.loop(this.brown, 'lowpass', 70, 0.8);
    this.motor = c.createGain();
    this.motor.gain.value = 0;
    this.motorOsc = c.createOscillator();
    this.motorOsc.type = 'sawtooth';
    this.motorOsc.frequency.value = 48;
    const mf = c.createBiquadFilter();
    mf.type = 'lowpass';
    mf.frequency.value = 340;
    this.motorOsc.connect(mf).connect(this.motor).connect(this.dry);
    this.motorOsc.start(t);
    this.level(this.hum, 0.16, 3);
    this.level(this.air.g, 0.16, 3);
    if (this.pending) this.tune(this.pending);
    this.pending = null;
  }

  /** The car's note, and the wind's, by how many noughts there are in its speed. */
  pitch(k) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.motorOsc.frequency.setTargetAtTime(44 + k * 13, t, 0.12);
    this.wind.f?.frequency.setTargetAtTime(360 + k * 190, t, 0.15);
  }

  loop(buffer, type, freq, q) {
    const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = buffer;
    s.loop = true;
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    g.gain.value = 0;
    s.connect(f).connect(g).connect(this.dry);
    const send = c.createGain();
    send.gain.value = 0.25;
    g.connect(send).connect(this.space);
    s.start(c.currentTime, Math.random() * 2);
    return { g, f, s };
  }

  level(node, v, time = 0.4) {
    if (this.ctx && node) node.gain.setTargetAtTime(v, this.ctx.currentTime, time / 3);
  }

  /** A burst of filtered noise. */
  puff({ from = this.white, type = 'bandpass', f = 800, to = f, q = 1, a = 0.004, d = 0.15, g = 0.3, wet = 0.3, at = 0, pan = 0 }) {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime + at, s = c.createBufferSource(), b = c.createBiquadFilter(), e = c.createGain();
    s.buffer = from;
    s.loop = true; // some of these go on longer than the noise does
    b.type = type;
    b.Q.value = q;
    b.frequency.setValueAtTime(f, t);
    b.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + d);
    e.gain.setValueAtTime(0, t);
    e.gain.linearRampToValueAtTime(g, t + a);
    e.gain.exponentialRampToValueAtTime(0.0004, t + a + d);
    s.connect(b).connect(e);
    this.out(e, wet, pan);
    s.start(t, Math.random() * 2, a + d + 0.05);
  }

  /** A struck or blown note. */
  tone({ f = 440, to = f, type = 'sine', a = 0.003, d = 0.4, g = 0.2, wet = 0.4, at = 0, pan = 0, cut = 0 }) {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime + at, o = c.createOscillator(), e = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (to !== f) o.frequency.exponentialRampToValueAtTime(to, t + d);
    e.gain.setValueAtTime(0, t);
    e.gain.linearRampToValueAtTime(g, t + a);
    e.gain.exponentialRampToValueAtTime(0.0004, t + a + d);
    let last = o;
    if (cut) {
      const l = c.createBiquadFilter();
      l.type = 'lowpass';
      l.frequency.value = cut;
      last = o.connect(l);
    }
    last.connect(e);
    this.out(e, wet, pan);
    o.start(t);
    o.stop(t + a + d + 0.05);
  }

  out(node, wet, pan) {
    const c = this.ctx;
    let n = node;
    if (pan && c.createStereoPanner) {
      const p = c.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      n = node.connect(p);
    }
    n.connect(this.dry);
    if (wet) {
      const s = c.createGain();
      s.gain.value = wet;
      n.connect(s).connect(this.space);
    }
  }

  step(ground, k = 1) {
    if (ground === 'grass') this.puff({ from: this.white, f: 1500, to: 700, q: 0.6, a: 0.02, d: 0.09, g: 0.035 * k, wet: 0.02 });
    else if (ground === 'tile') {
      this.puff({ f: 2100, to: 1200, q: 1.4, d: 0.035, g: 0.09 * k, wet: 0.1 });
      this.tone({ f: 140, to: 80, d: 0.05, g: 0.1 * k, wet: 0.05 });
    } else {
      this.tone({ f: 118 + Math.random() * 18, to: 62, d: 0.09, g: 0.17 * k, wet: 0.12 });
      this.puff({ f: 700 + Math.random() * 300, to: 300, q: 1.2, d: 0.05, g: 0.09 * k, wet: 0.1 });
    }
  }

  clang(f = 420, g = 0.12, at = 0, wet = 1, pan = 0) {
    for (const [m, l, d] of [[1, 1, 1.3], [2.76, 0.55, 0.9], [5.4, 0.3, 0.5], [8.9, 0.14, 0.28]]) this.tone({ f: f * m, d, g: g * l, wet, at, pan });
  }

  lever() {
    this.puff({ f: 500, to: 1400, q: 3, d: 0.18, g: 0.12 });
    this.clang(210, 0.10, 0.17, 0.6);
    this.tone({ f: 90, to: 40, d: 0.25, g: 0.4, at: 0.18 });
  }

  /** Nine thousand years, going by: everything the place has ever said, all at once and a long way off. */
  later(seconds) {
    const c = this.ctx;
    if (!c) return;
    this.puff({ f: 180, to: 1500, q: 0.7, a: seconds * 0.45, d: seconds * 0.6, g: 0.20, wet: 0.6, at: 0.3 });
    this.puff({ f: 2600, to: 900, q: 0.5, a: seconds * 0.5, d: seconds * 0.45, g: 0.05, wet: 0.7, at: 0.5 });
    // One long chord, that can't quite settle on which.
    for (const [f, to, at] of [[73.4, 98, 0.2], [110, 146.8, 0.6], [164.8, 220, 1.2], [246.9, 293.7, 2.0], [329.6, 440, 3.0]]) for (const d of [0.997, 1.003]) this.tone({ f: f * d, to: to * d, type: 'triangle', cut: 900, a: seconds * 0.3, d: seconds * 0.62, g: 0.035, wet: 0.8, at });
  }

  /** Something going up, somewhere over there. */
  knock(k = 0.5, pan = 0) {
    this.tone({ f: 210 - k * 120, to: 70 - k * 25, d: 0.10 + k * 0.10, g: 0.10 + 0.12 * k, wet: 0.35, pan });
    this.puff({ f: 1500 - k * 700, to: 420, q: 1.4, d: 0.05, g: 0.07 + 0.04 * k, wet: 0.3, pan });
  }

  /** And here it is. The first lot have got a horn, the second lot have got a bell. */
  arrive(era) {
    if (era === 1) for (const [f, at] of [[98, 0], [98, 0.9], [130.8, 1.5]]) this.tone({ f, to: f * 1.02, type: 'sawtooth', cut: 520, a: 0.12, d: 1.1, g: 0.09, at, wet: 0.7 });
    else for (let i = 0; i < (era === 3 ? 2 : 4); i++) this.clang([0, 0, 392, 262, 523][era] * [1, 0.84, 0.94, 0.63][i], 0.05, i * 0.62, 0.9, 0.3);
  }

  tick(k = 1) {
    this.puff({ f: 2600, to: 1500, q: 4, d: 0.018, g: 0.10 * k, wet: 0.12 });
    this.tone({ f: 320, to: 200, d: 0.03, g: 0.05 * k, wet: 0.1 });
  }

  stamp() {
    this.tone({ f: 150, to: 46, d: 0.16, g: 0.6, wet: 0.3 });
    this.puff({ f: 1000, to: 260, q: 0.8, d: 0.07, g: 0.35, wet: 0.2 });
    this.puff({ f: 3000, to: 1800, q: 2, d: 0.03, g: 0.08, at: 0.16, wet: 0.05 });
  }

  pick() {
    this.tone({ f: 620, d: 0.12, g: 0.07, type: 'triangle' });
    this.tone({ f: 930, d: 0.2, g: 0.06, type: 'triangle', at: 0.07 });
  }

  /** The Companion being opened, or put away. */
  book(on) {
    this.puff({ f: on ? 700 : 500, to: on ? 1500 : 240, q: 0.7, a: 0.03, d: 0.13, g: 0.12, wet: 0.1 });
    this.tone({ f: on ? 210 : 150, to: 90, d: 0.07, g: 0.14, wet: 0.1, at: on ? 0.12 : 0.05 });
    if (on) this.tone({ f: 5200, to: 7400, a: 0.2, d: 0.6, g: 0.006, wet: 0, at: 0.3 });
  }

  /** One entry giving way to another. */
  leaf() {
    this.puff({ f: 2200, to: 5200, q: 0.9, a: 0.02, d: 0.09, g: 0.07, wet: 0.1 });
    this.tick(0.5);
  }

  /** It's thought of something. */
  ting() {
    for (const [m, l] of [[1, 1], [2.76, 0.4], [5.4, 0.15]]) this.tone({ f: 1480 * m, d: 1.1 / m + 0.2, g: 0.05 * l, wet: 0.5 });
  }

  ring(kind) {
    const f = [520, 610, 410, 700, 330][kind] ?? 500;
    for (const [m, l, d] of [[1, 1, 3.4], [2.02, 0.5, 2.6], [3.01, 0.25, 1.8], [4.2, 0.1, 1.1]]) this.tone({ f: f * m, d, g: 0.10 * l, wet: 0.9 });
  }

  pump() {
    this.puff({ from: this.brown, type: 'lowpass', f: 300, to: 1500, a: 0.25, d: 0.45, g: 0.7, wet: 0.3 });
  }

  cannon() {
    this.tone({ f: 130, to: 30, d: 0.5, g: 0.75, wet: 0.7 });
    this.puff({ from: this.brown, type: 'lowpass', f: 1400, to: 120, d: 0.5, g: 1.1, wet: 0.8 });
    this.puff({ f: 2400, to: 500, q: 0.7, d: 0.09, g: 0.25, wet: 0.5 });
  }

  land() {
    this.puff({ from: this.brown, type: 'lowpass', f: 500, to: 90, a: 0.02, d: 0.7, g: 0.6, wet: 1 });
    for (let i = 0; i < 5; i++) this.tone({ f: hz(74 + [0, 4, 7, 9, 12][i]), d: 0.9, g: 0.022, at: 0.15 + i * 0.09, wet: 1, type: 'triangle' });
  }

  thump(k) {
    this.tone({ f: 95, to: 32, d: 0.3, g: 0.7 * k, wet: 0.5 });
    this.puff({ from: this.brown, type: 'lowpass', f: 700, to: 120, d: 0.22, g: 0.8 * k, wet: 0.4 });
    if (Math.random() < 0.5) this.clang(260 + Math.random() * 300, 0.05 * k, 0.03, 0.5);
  }

  ignite() {
    this.tone({ f: 34, to: 62, a: 1.2, d: 3.8, g: 0.6, wet: 0.7, type: 'triangle' });
    this.puff({ from: this.brown, type: 'lowpass', f: 90, to: 900, a: 1.6, d: 3.5, g: 1.4, wet: 0.7 });
  }

  chime() {
    [67, 74, 71, 62].forEach((n, i) => {
      this.tone({ f: hz(n), d: 0.9, g: 0.05, at: i * 0.26, wet: 1.2, type: 'triangle' });
      this.tone({ f: hz(n + 12), d: 0.5, g: 0.02, at: i * 0.26, wet: 1.2 });
    });
  }

  /** A lift, saying where it is. */
  ding() {
    for (const [n, at] of [[79, 0], [75, 0.42]]) {
      this.tone({ f: hz(n), d: 1.5, g: 0.075, at, wet: 0.5, type: 'triangle' });
      this.tone({ f: hz(n) * 2.76, d: 0.5, g: 0.02, at, wet: 0.5 });
    }
  }

  /** A small thing that isn't a voice. */
  coo(mood = 'fine') {
    const up = { fine: [520, 700], glad: [620, 1040], sad: [480, 300], ask: [440, 760] }[mood];
    for (let i = 0; i < (mood === 'glad' ? 3 : 2); i++) {
      this.tone({ f: up[0] * (1 + i * 0.12), to: up[1] * (1 + i * 0.12), a: 0.05, d: 0.24, g: 0.045, at: i * 0.2, wet: 0.35, type: 'sine' });
      this.puff({ f: up[0] * 2.4, to: up[1] * 2.4, q: 5, a: 0.05, d: 0.22, g: 0.05, at: i * 0.2, wet: 0.2 });
    }
  }

  /** Whatever one of these says: a low one for a big one, and the head it's got decides the rest. */
  cry(kind, { size = 1, small = false, head = 0 } = {}, g = 1, pan = 0) {
    if (!this.ctx || g < 0.01) return;
    const f = [760, 300, 165, 66][size] * (small ? 1.7 : 1) * (0.94 + Math.random() * 0.12), v = 0.14 * g, wet = 0.25;
    if (kind === 'huff') this.puff({ f: 300 + f * 2, to: 160 + f, q: 0.8, a: 0.03, d: 0.35, g: v * 1.6, wet, pan });
    else if (kind === 'alarm') {
      for (const at of [0, 0.24]) {
        this.tone({ f: f * 1.5, to: f * 0.9, type: 'sawtooth', cut: f * 6, a: 0.01, d: 0.15, g: v, at, wet, pan });
        this.puff({ f: f * 5, to: f * 2.5, q: 1, a: 0.005, d: 0.14, g: v, at, wet, pan });
      }
    } else if (kind === 'happy') {
      for (let i = 0; i < 9; i++) this.tone({ f: Math.max(48, f * 0.42) * (1 + 0.05 * Math.sin(i)), type: 'triangle', cut: 420, a: 0.03, d: 0.11, g: v * 0.9, at: i * 0.085, wet: 0.1, pan });
    } else if (head === 0) {
      // A bleat is one note that can't make its mind up.
      for (let i = 0; i < 8; i++) this.tone({ f: f * (1.15 - i * 0.02), to: f * (1.02 - i * 0.02), type: 'sawtooth', cut: f * 5, a: 0.012, d: 0.085, g: v * (0.6 + 0.4 * Math.sin((i + 1) / 9 * Math.PI)), at: i * 0.08, wet, pan });
    } else if (head === 1) {
      this.tone({ f: f * 0.8, to: f * 1.25, type: 'sawtooth', cut: f * 3.2, a: 0.12, d: 0.5, g: v, wet, pan });
      this.tone({ f: f * 1.25, to: f * 0.7, type: 'sawtooth', cut: f * 2.8, a: 0.08, d: 0.8, g: v * 0.9, at: 0.42, wet, pan });
    } else if (head === 2) {
      for (const d of [1, 1.503]) this.tone({ f: f * 2.2 * d, to: f * 4.1 * d, type: 'sawtooth', cut: f * 16, a: 0.05, d: 0.75, g: v * 0.6 / d, wet: 0.5, pan });
      this.puff({ f: f * 8, to: f * 14, q: 2, a: 0.05, d: 0.6, g: v * 0.5, wet: 0.4, pan });
    } else for (let i = 0; i < 3; i++) this.tone({ f: f * (2 - i * 0.28), to: f * (1.5 - i * 0.24), type: 'square', cut: f * 7, a: 0.015, d: 0.2 + i * 0.09, g: v * 0.5, at: i * 0.27, wet, pan });
  }

  /** Birds, which start before it's light and don't stop to ask. */
  bird(kind, g = 1, pan = 0) {
    if (!this.ctx || g < 0.01) return;
    const r = Math.random, v = 0.05 * g;
    if (kind === 'twitter') {
      const f = 2600 + r() * 1500;
      for (let i = 0, at = 0; i < 4 + r() * 6; i++, at += 0.06 + r() * 0.09) this.tone({ f: f * (0.85 + r() * 0.4), to: f * (0.8 + r() * 0.55), a: 0.008, d: 0.05 + r() * 0.05, g: v, at, wet: 0.3, pan });
    } else if (kind === 'mew') for (let i = 0; i < 3; i++) this.tone({ f: 1250 - i * 60, to: 820 - i * 50, type: 'sawtooth', cut: 3200, a: 0.04, d: 0.3, g: v * 0.7, at: i * 0.38, wet: 0.4, pan });
    else if (kind === 'honk') for (let i = 0; i < 2; i++) this.tone({ f: 330 + i * 110, to: 300 + i * 110, type: 'sawtooth', cut: 1500, a: 0.02, d: 0.2, g: v, at: i * 0.2, wet: 0.45, pan });
    else if (kind === 'chack') this.puff({ f: 2100, to: 1300, q: 3, a: 0.004, d: 0.09, g: v * 2.4, wet: 0.3, pan });
    else if (kind === 'flush') for (let i = 0; i < 14; i++) this.puff({ f: 900 + r() * 900, to: 500, q: 0.8, a: 0.008, d: 0.05, g: v * (1.6 - i * 0.1), at: i * 0.045 + r() * 0.02, wet: 0.2, pan });
  }

  crackle() {
    this.puff({ f: 3800, to: 900, q: 0.7, d: 0.06, g: 0.16, wet: 0.5 });
    this.puff({ from: this.brown, type: 'lowpass', f: 420, to: 80, a: 0.05, d: 0.9, g: 0.4, wet: 0.8, at: 0.06 });
  }

  horn(n = 45, at = 0, pan = 0, g = 0.12) {
    for (const [m, l] of [[1, 1], [1.004, 0.8], [1.5, 0.5]]) this.tone({ f: hz(n) * m, a: 0.35, d: 3.4, g: g * l, type: 'sawtooth', cut: 420, wet: 1.4, at, pan });
  }

  /** A piano: a hammer, and then a string that isn't quite in tune with itself. `honky` is one that's spent its life in a picture house. */
  key(n, g = 0.06, wet = 0.4, at = 0, honky = false) {
    if (!this.ctx) return;
    const f = hz(n), long = clampTo(5.2 - (n - 30) * 0.075, 0.7, 6) * (honky ? 0.42 : 1);
    this.puff({ f: 900 + n * 22, to: 400, q: 0.8, a: 0.001, d: 0.028, g: g * 1.1, wet: wet * 0.5, at });
    for (const [m, l, d] of n < 74 ? [[1, 1, 1], [2.002, 0.55, 0.75], [3.006, 0.32, 0.55], [4.014, 0.17, 0.4], [5.03, 0.09, 0.3]] : [[1, 1, 1], [2.002, 0.35, 0.6], [3.01, 0.1, 0.35]]) this.tone({ f: f * m * (honky && m > 2 ? 1.007 : 1), d: long * d, g: g * l, wet, at, type: m === 1 ? 'triangle' : 'sine' });
    if (honky) this.tone({ f: f * 1.0085, d: long * 0.9, g: g * 0.7, wet, at, type: 'triangle' });
  }

  /** A bar of something, on the one that's up the hill. There are three, and it goes round. */
  hammer(i = 0) {
    const beat = 0.52, bars = [
      [[0, 50], [0, 57], [0.5, 66], [1, 69], [1.5, 74], [2, 73, 1.2], [3, 69], [3.5, 71], [4, 43], [4, 59, 0.8], [4, 74, 1.2]],
      [[0, 47], [0, 54], [0.5, 62], [1, 66], [1.5, 71], [2, 78, 1.2], [2.75, 76], [3, 74], [3.5, 73], [4, 40], [4, 55, 0.8], [4, 71, 1.1]],
      [[0, 45], [0, 52], [0.5, 61], [1, 64], [1.5, 67], [2, 73], [2.5, 76], [3, 79, 1.2], [3.6, 78], [4, 38], [4, 57, 0.8], [4, 66, 0.8], [4, 74, 1.1]],
    ];
    for (const [b, n, v = 1] of bars[i % 3]) this.key(n, 0.055 * v, 0.35, 0.1 + b * beat * (1 + b * 0.02));
  }

  /** One tooth of the comb in a music box. */
  comb(n, g = 0.05) {
    const f = hz(n);
    for (const [m, l, d] of [[1, 1, 1.5], [2.0, 0.22, 0.8], [5.4, 0.16, 0.18]]) this.tone({ f: f * m, a: 0.002, d, g: g * l, wet: 0.7 });
    this.puff({ f: 5200, to: 3800, q: 3, a: 0.001, d: 0.012, g: g * 0.3, wet: 0.1 });
  }

  /** Something hollow, made of rubber, being told something it doesn't want to hear. */
  squeak(k = 1, g = 0.05, d = 0.1, pan = 0) {
    this.tone({ f: 620 / k, to: 1180 / k, type: 'triangle', a: 0.012, d: d * 0.6, g, wet: 0.25, pan });
    this.tone({ f: 1240 / k, to: 760 / k, type: 'sawtooth', cut: 2600 / k, a: 0.01, d, g: g * 0.35, at: d * 0.45, wet: 0.25, pan });
  }

  /** A cup, put down on a saucer by somebody who's trying to be quiet. */
  clink(g = 0.05, pan = 0) {
    const f = 2300 + Math.random() * 900;
    for (const [m, l, d] of [[1, 1, 0.16], [1.83, 0.6, 0.1], [2.7, 0.3, 0.06]]) this.tone({ f: f * m, a: 0.001, d, g: g * l, wet: 0.35, pan });
    this.tone({ f: 210, to: 120, d: 0.04, g: g * 1.4, wet: 0.1, pan });
  }

  /** A card falling over on a departures board. */
  flap(g = 1) {
    if (g > 0.02) this.puff({ f: 2300 + Math.random() * 900, to: 1100, q: 1.6, a: 0.001, d: 0.022, g: 0.13 * g, wet: 0.1 });
  }

  /** A bell on a counter. */
  ping() {
    for (const [m, l, d] of [[1, 1, 2.2], [2.71, 0.4, 1.1], [5.1, 0.16, 0.5]]) this.tone({ f: 1720 * m, a: 0.001, d, g: 0.05 * l, wet: 0.6 });
  }

  /** A great deal of brass getting up to speed, or thinking better of it. */
  wheeze(secs, down = false) {
    if (!this.ctx) return;
    const n = Math.round(secs * 7);
    for (let i = 0, at = 0; i < n * 2 && at < secs; i++) {
      const k = down ? 1 - at / secs : at / secs;
      this.puff({ from: this.brown, type: 'lowpass', f: 240 + 500 * k, to: 120, a: 0.02, d: 0.10, g: 0.5 + 0.4 * k, wet: 0.2, at });
      this.puff({ f: 3000 + 1200 * k, to: 1800, q: 1.2, a: 0.01, d: 0.07, g: 0.04 + 0.05 * k, wet: 0.2, at: at + 0.05 });
      at += 0.30 - 0.21 * k;
    }
    this.tone({ f: down ? 420 : 70, to: down ? 60 : 420, type: 'sawtooth', cut: 900, a: secs * 0.5, d: secs * 0.6, g: 0.035, wet: 0.4 });
  }

  /** Everybody, on one vowel, in tune. */
  choir(notes, secs, g = 0.12) {
    const c = this.ctx;
    if (!c) return null;
    const t = c.currentTime + 0.02, all = c.createGain(), stop = [];
    all.gain.setValueAtTime(0, t);
    all.gain.linearRampToValueAtTime(g * 0.45, t + 0.35);
    all.gain.linearRampToValueAtTime(g, t + secs * 0.65);
    all.gain.setTargetAtTime(0, t + secs - 0.08, 0.05);
    for (const [f, q, l] of [[720, 5, 1.5], [1120, 7, 1.0], [2600, 8, 0.32], [3300, 9, 0.14], [260, 1, 0.9]]) {
      const b = c.createBiquadFilter(), a = c.createGain();
      b.type = 'bandpass';
      b.frequency.value = f;
      b.Q.value = q;
      a.gain.value = l;
      all.connect(b).connect(a);
      this.out(a, 1.1, 0);
    }
    for (const n of notes) for (const d of [-7, 1, 8]) {
      const o = c.createOscillator(), v = c.createOscillator(), w = c.createGain(), e = c.createGain();
      o.type = 'sawtooth';
      o.frequency.value = hz(n);
      o.detune.value = d + (Math.random() - 0.5) * 5;
      v.frequency.value = 4.8 + Math.random() * 0.9;
      w.gain.setValueAtTime(0, t);
      w.gain.linearRampToValueAtTime(11, t + 1.6);
      v.connect(w).connect(o.detune);
      e.gain.value = (n < 45 ? 1.5 : n > 70 ? 0.55 : 0.9) / 3;
      o.connect(e).connect(all);
      for (const s of [o, v]) {
        s.start(t + Math.random() * 0.06);
        s.stop(t + secs + 0.6);
        stop.push(s);
      }
    }
    return { stop: () => {
      const now = c.currentTime, v = all.gain.value;
      all.gain.cancelScheduledValues(now);
      all.gain.setValueAtTime(v, now);
      all.gain.setTargetAtTime(0, now, 0.06);
    } };
  }

  /** Whoever's talking stops. */
  quiet() {
    this.mouth?.gain.setTargetAtTime(0, this.ctx.currentTime, 0.03);
    this.mouth = null;
  }

  /** Somebody talking: a run of vowels at their own pitch. */
  speak(who, seconds, text = '') {
    const c = this.ctx;
    if (!c) return;
    this.quiet();
    const n = Math.max(1, Math.round(seconds * 5.6)), mouth = (this.mouth = c.createGain());
    if (who.tannoy) {
      const h = c.createBiquadFilter();
      h.type = 'highpass';
      h.frequency.value = 700;
      this.out(mouth.connect(h), 1.6, 0);
    } else this.out(mouth, 0.12, 0);
    for (let i = 0; i < n; i++) {
      const code = text.charCodeAt((i * 7 + 3) % Math.max(1, text.length)) || 97;
      if (code === 32 && i % 3 === 0) continue;
      const at = i / 5.6 + Math.random() * 0.03, t = c.currentTime + at, d = 0.09 + (code % 5) * 0.018;
      const [f1, f2] = VOWELS[code % VOWELS.length], e = c.createGain();
      const lilt = 1 + 0.16 * Math.sin(i * 1.7 + code) - 0.14 * (i / n) + (text.endsWith('?') && i > n - 3 ? 0.35 : 0);
      let src;
      if (who.whisper) {
        src = c.createBufferSource();
        src.buffer = this.white;
      } else {
        src = c.createOscillator();
        src.type = who.pitch > 200 ? 'triangle' : 'sawtooth';
        src.frequency.setValueAtTime(who.pitch * lilt, t);
        src.frequency.linearRampToValueAtTime(who.pitch * lilt * 0.93, t + d);
      }
      const g = who.whisper ? 0.09 : who.tannoy ? 0.05 : who.pitch > 230 ? 0.10 : 0.075;
      e.gain.setValueAtTime(0, t);
      e.gain.linearRampToValueAtTime(g, t + 0.02);
      e.gain.setTargetAtTime(0, t + d, 0.025);
      const size = who.pitch > 200 ? 1.2 : who.pitch < 100 ? 0.86 : 1;
      for (const [f, q, l] of [[f1 * size, 6, 1.5], [f2 * size, 9, 0.9], [2700 * size, 8, 0.25]]) {
        const b = c.createBiquadFilter(), a = c.createGain();
        b.type = 'bandpass';
        b.frequency.value = f;
        b.Q.value = q;
        a.gain.value = l;
        src.connect(b).connect(a).connect(e);
      }
      e.connect(mouth);
      src.start(t);
      src.stop(t + d + 0.2);
    }
  }

  /** Far-off work: a hammer somewhere, a girder being put down. */
  elsewhere() {
    if (!this.ctx) return;
    const pan = Math.random() * 1.6 - 0.8, r = Math.random();
    if (r < 0.45) for (let i = 0, n = 3 + Math.random() * 5; i < n; i++) this.clang(300 + (pan + 1) * 160, 0.011, i * 0.46, 2.4, pan);
    else if (r < 0.7) this.clang(120 + Math.random() * 60, 0.03, 0, 2.6, pan);
    else if (r < 0.88) this.tone({ f: 70 + Math.random() * 30, to: 58, a: 0.7, d: 2.6, g: 0.05, type: 'sawtooth', cut: 260, wet: 2, pan });
    else this.horn(40 + Math.floor(Math.random() * 4) * 2, 0, pan, 0.018);
  }

  tune(name) {
    const c = this.ctx, T = TUNES[name];
    if (!c) {
      this.pending = name;
      return;
    }
    const beat = 60 / T.bpm, t0 = c.currentTime + 0.06;
    for (const [b, l, notes, v = 1] of T.notes) {
      for (const n of notes) {
        const t = t0 + b * beat, d = l * beat, e = c.createGain(), f = c.createBiquadFilter(), g = (T.voice === 'brass' ? 0.055 : 0.075) * v * (n > 76 ? 0.7 : 1);
        f.type = 'lowpass';
        f.Q.value = 0.7;
        if (T.voice === 'brass') {
          f.frequency.setValueAtTime(260 + hz(n) * 0.6, t);
          f.frequency.linearRampToValueAtTime(500 + hz(n) * 2.6, t + Math.min(0.5, d * 0.5));
          f.frequency.linearRampToValueAtTime(320 + hz(n) * 1.1, t + d);
        } else f.frequency.value = 900 + hz(n) * 1.6;
        const a = T.voice === 'brass' ? Math.min(0.32, d * 0.3) : 0.12;
        e.gain.setValueAtTime(0, t);
        e.gain.linearRampToValueAtTime(g, t + a);
        e.gain.setTargetAtTime(g * 0.72, t + a, d * 0.4);
        e.gain.setTargetAtTime(0, t + d, 0.28);
        for (const det of T.voice === 'brass' ? [-5, 4] : [-3, 0, 3]) {
          const o = c.createOscillator();
          o.type = T.voice === 'brass' ? 'sawtooth' : 'triangle';
          o.frequency.value = hz(n);
          o.detune.value = det;
          o.connect(f);
          o.start(t);
          o.stop(t + d + 1.6);
        }
        f.connect(e).connect(this.band);
      }
    }
  }

  mute(on) {
    this.muted = on;
    if (this.ctx) this.level(this.master, on ? 0 : 0.85, 0.1);
  }

  hush(on) {
    this.hushed = on;
    if (!this.ctx) return;
    if (on) this.ctx.suspend().catch(() => {});
    else this.ctx.resume().catch(() => {});
  }
}
