// Procedural WebAudio synth for Alley Sling — zero external audio files.
// Unlocks on finished phone gestures (pointerup, touchend, click, keydown)
// and requests iOS 'playback' audio session so the silent switch doesn't mute it.

const GESTURES = ['pointerup', 'touchend', 'click', 'keydown'];

function listenForGestures(engine) {
  const wake = () => engine.unlock();
  for (const type of GESTURES) window.addEventListener(type, wake, { capture: true, passive: true });
  try {
    if (navigator.audioSession) navigator.audioSession.type = 'playback';
  } catch {
    // Unsupported browser.
  }
}

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.held = false;
    this.muted = false;
    this.rainBed = null;
    listenForGestures(this);
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        this.ctx = new AC();
      } catch {
        return;
      }
      const c = this.ctx;
      this.master = c.createGain();
      this.master.gain.value = this.muted ? 0 : 0.65;
      const comp = c.createDynamicsCompressor();
      this.master.connect(comp).connect(c.destination);
      const len = c.sampleRate * 2;
      this.noiseBuf = c.createBuffer(1, len, c.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.startRainBed();
    }
    this.wake();
  }

  wake() {
    const c = this.ctx;
    if (!c || this.held) return;
    if (c.state !== 'running') c.resume().catch(() => {});
    try {
      const s = c.createBufferSource();
      s.buffer = c.createBuffer(1, 1, 22050);
      s.connect(c.destination);
      s.start(0);
    } catch {
      // Ignore closing context.
    }
  }

  setMuted(m) {
    this.muted = !!m;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.65, this.ctx.currentTime, 0.05);
    }
  }

  suspend() {
    this.held = true;
    if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {});
  }

  resume() {
    this.held = false;
    this.wake();
  }

  get live() {
    return !!(this.ctx && this.ctx.state === 'running' && !this.muted);
  }

  startRainBed() {
    const c = this.ctx;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 1350;
    f.Q.value = 0.65;
    const g = c.createGain();
    g.gain.value = 0.028;
    src.connect(f).connect(g).connect(this.master);
    src.start();
    this.rainBed = { f, g };
  }

  env(g, t, vol, attack, dur) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }

  tone(freq, { type = 'sine', dur = 0.2, vol = 0.1, attack = 0.006, delay = 0, slideTo = null, lp = null } = {}) {
    if (!this.live) return;
    const c = this.ctx;
    const t = c.currentTime + delay;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    this.env(g, t, vol, attack, dur);
    let node = o;
    if (lp) {
      const f = c.createBiquadFilter();
      f.frequency.value = lp;
      node = node.connect(f);
    }
    node.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  noise({ dur = 0.25, vol = 0.12, type = 'lowpass', freq = 1200, sweepTo = null, q = 0.8, delay = 0, attack = 0.008 } = {}) {
    if (!this.live) return;
    const c = this.ctx;
    const t = c.currentTime + delay;
    const s = c.createBufferSource();
    s.buffer = this.noiseBuf;
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
    f.Q.value = q;
    const g = c.createGain();
    this.env(g, t, vol, attack, dur);
    s.connect(f).connect(g).connect(this.master);
    s.start(t, Math.random() * 1.4);
    s.stop(t + dur + 0.05);
  }

  // --- Cat & Companion SFX ---------------------------------------------------
  meow(variant = 'classic', pitch = 1) {
    if (!this.canPlay()) return;
    // Expressive Balinese/Siamese-inspired chiptune cat vocalizations with
    // dual-formant timbre (nasal fundamental + vowel harmonic) and gentle vibrato.
    const jitter = 0.96 + Math.random() * 0.1;
    const p = pitch * jitter;

    if (variant === 'chirp') {
      // Inquisitive upward "mrrrow?"
      this.tone(490 * p, { type: 'sawtooth', vol: 0.08, dur: 0.09, attack: 0.012, slideTo: 780 * p, lp: 1900 });
      this.tone(760 * p, { type: 'triangle', vol: 0.11, dur: 0.15, attack: 0.01, delay: 0.07, slideTo: 1020 * p, lp: 2600 });
      this.tone(1420 * p, { type: 'sine', vol: 0.04, dur: 0.16, delay: 0.05, slideTo: 1840 * p });
    } else if (variant === 'trill') {
      // Bubbly "prrrt!" purr-trill with rapid stepped pulses
      for (let i = 0; i < 4; i++) {
        this.tone((420 + i * 75) * p, {
          type: 'triangle', vol: 0.095, dur: 0.055, attack: 0.008, delay: i * 0.042, slideTo: (510 + i * 85) * p, lp: 2000,
        });
      }
      this.tone(760 * p, { type: 'sine', vol: 0.06, dur: 0.11, delay: 0.15, slideTo: 940 * p });
    } else if (variant === 'yowl') {
      // Dramatic high-energy "MEEEOW!!" for launches & pounce dashes
      this.tone(560 * p, { type: 'sawtooth', vol: 0.09, dur: 0.12, attack: 0.01, slideTo: 980 * p, lp: 2400 });
      this.tone(980 * p, { type: 'triangle', vol: 0.13, dur: 0.24, attack: 0.01, delay: 0.1, slideTo: 520 * p, lp: 2500 });
      this.tone(1520 * p, { type: 'sine', vol: 0.05, dur: 0.22, delay: 0.06, slideTo: 860 * p });
    } else if (variant === 'happy') {
      // Double celebratory "mew-mrow!"
      this.tone(620 * p, { type: 'triangle', vol: 0.11, dur: 0.11, attack: 0.01, slideTo: 890 * p, lp: 2400 });
      this.tone(680 * p, { type: 'sawtooth', vol: 0.07, dur: 0.11, attack: 0.01, delay: 0.14, slideTo: 1040 * p, lp: 2200 });
      this.tone(1040 * p, { type: 'triangle', vol: 0.11, dur: 0.19, attack: 0.01, delay: 0.23, slideTo: 660 * p, lp: 2400 });
    } else {
      // Classic chatty Siamese "meee-ow"
      this.tone(520 * p, { type: 'sawtooth', vol: 0.075, dur: 0.13, attack: 0.015, slideTo: 860 * p, lp: 2100 });
      this.tone(540 * p, { type: 'triangle', vol: 0.11, dur: 0.13, attack: 0.015, slideTo: 880 * p, lp: 2400 });
      this.tone(860 * p, { type: 'triangle', vol: 0.11, dur: 0.21, attack: 0.01, delay: 0.11, slideTo: 460 * p, lp: 2100 });
      this.tone(1320 * p, { type: 'sine', vol: 0.045, dur: 0.24, delay: 0.05, slideTo: 740 * p });
    }
  }

  b12Chirp() {
    this.tone(1320, { type: 'square', vol: 0.045, dur: 0.06, delay: 0.22, slideTo: 1760, lp: 3400 });
    this.tone(1980, { type: 'square', vol: 0.04, dur: 0.08, delay: 0.3, slideTo: 1540, lp: 3400 });
  }

  stretch(tension = 0.5) {
    this.tone(160 + tension * 120, { type: 'triangle', vol: 0.035, dur: 0.06, slideTo: 190 + tension * 140 });
  }

  launch() {
    this.tone(190, { type: 'sawtooth', vol: 0.09, dur: 0.16, slideTo: 520, lp: 1500 });
    this.noise({ dur: 0.18, vol: 0.1, type: 'bandpass', freq: 500, sweepTo: 1800, q: 1.4 });
  }

  // --- Abilities -------------------------------------------------------------
  dash() {
    this.tone(360, { type: 'sawtooth', vol: 0.11, dur: 0.2, slideTo: 1080, lp: 2800 });
    this.noise({ dur: 0.24, vol: 0.16, type: 'bandpass', freq: 800, sweepTo: 2900, q: 1.6 });
  }

  emp() {
    this.tone(920, { type: 'sine', vol: 0.14, dur: 0.35, slideTo: 140 });
    this.tone(1480, { type: 'square', vol: 0.06, dur: 0.22, slideTo: 280, lp: 2600 });
    this.noise({ dur: 0.3, vol: 0.14, type: 'highpass', freq: 1800, sweepTo: 420 });
  }

  slam() {
    this.tone(420, { type: 'sawtooth', vol: 0.12, dur: 0.22, slideTo: 78, lp: 900 });
    this.noise({ dur: 0.22, vol: 0.14, type: 'lowpass', freq: 900, sweepTo: 180 });
  }

  split() {
    [660, 880, 1175].forEach((f, i) => {
      this.tone(f, { type: 'triangle', vol: 0.08, dur: 0.14, delay: i * 0.035, slideTo: f * 1.25 });
    });
  }

  // --- Material & Target Impacts --------------------------------------------
  hitMaterial(material, intensity = 0.6) {
    const v = Math.min(1, Math.max(0.2, intensity));
    if (material === 'glass') {
      this.noise({ dur: 0.16, vol: 0.14 * v, type: 'highpass', freq: 2600, sweepTo: 1200 });
      this.tone(1680 + Math.random() * 400, { type: 'triangle', vol: 0.07 * v, dur: 0.12, slideTo: 920 });
    } else if (material === 'metal') {
      this.tone(540 + Math.random() * 140, { type: 'square', vol: 0.07 * v, dur: 0.15, slideTo: 320, lp: 2000 });
      this.noise({ dur: 0.12, vol: 0.1 * v, type: 'bandpass', freq: 1800, q: 2.2 });
    } else if (material === 'concrete') {
      this.noise({ dur: 0.2, vol: 0.18 * v, type: 'lowpass', freq: 520, sweepTo: 110 });
      this.tone(110, { type: 'triangle', vol: 0.1 * v, dur: 0.14, slideTo: 55 });
    } else {
      // Wood
      this.noise({ dur: 0.14, vol: 0.14 * v, type: 'bandpass', freq: 680, sweepTo: 240, q: 1.1 });
      this.tone(240 + Math.random() * 60, { type: 'square', vol: 0.06 * v, dur: 0.09, slideTo: 120, lp: 1000 });
    }
  }

  blast() {
    this.noise({ dur: 0.55, vol: 0.34, type: 'lowpass', freq: 1400, sweepTo: 90 });
    this.tone(130, { type: 'sawtooth', vol: 0.18, dur: 0.42, slideTo: 36, lp: 500 });
  }

  targetPop(kind = 'zurk') {
    if (kind === 'sentinel') {
      this.tone(720, { type: 'sawtooth', vol: 0.1, dur: 0.24, slideTo: 160, lp: 1800 });
      this.noise({ dur: 0.22, vol: 0.14, type: 'bandpass', freq: 1400, sweepTo: 300 });
    } else if (kind === 'relay') {
      this.tone(1180, { type: 'square', vol: 0.08, dur: 0.18, slideTo: 260, lp: 2400 });
      this.tone(880, { type: 'triangle', vol: 0.07, dur: 0.16, delay: 0.06, slideTo: 440 });
    } else {
      // Zurk squish-pop
      this.tone(320, { type: 'triangle', vol: 0.11, dur: 0.1, slideTo: 780 });
      this.noise({ dur: 0.1, vol: 0.1, type: 'bandpass', freq: 1200, sweepTo: 500, delay: 0.04 });
    }
  }

  click() {
    this.tone(760, { type: 'square', vol: 0.03, dur: 0.045, lp: 2400 });
  }

  win() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this.tone(f, { type: 'triangle', vol: 0.09, dur: 0.34, delay: i * 0.085 });
    });
    this.b12Chirp();
  }

  fail() {
    [392, 349.23, 293.66, 220].forEach((f, i) => {
      this.tone(f, { type: 'triangle', vol: 0.08, dur: 0.26, delay: i * 0.1 });
    });
  }
}
