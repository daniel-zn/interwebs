// The sound of the web: every spoke is a string, tuned to one scale, and rings when something crosses it.
const SCALE = [0, 2, 4, 7, 9]; // major pentatonic: nothing plucked together clashes

export class Strings {
  constructor() {
    this.on = false;
    this.last = 0;
  }

  /** Call from a finished tap or a key press: phones only let sound start there. */
  async toggle() {
    this.on = !this.on;
    if (this.on && !this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return (this.on = false);
      try {
        navigator.audioSession.type = 'playback'; // iPhones: ring even with the silent switch on
      } catch {}
      const ctx = (this.ctx = new AC());
      this.out = ctx.createGain();
      this.out.gain.value = 0.5;
      const echo = ctx.createDelay(1), back = ctx.createGain(), soft = ctx.createBiquadFilter();
      echo.delayTime.value = 0.31;
      back.gain.value = 0.34;
      soft.type = 'lowpass';
      soft.frequency.value = 1500;
      this.out.connect(ctx.destination);
      this.out.connect(echo).connect(soft).connect(back).connect(echo);
      back.connect(ctx.destination);
    }
    if (this.ctx) await (this.on ? this.ctx.resume() : this.ctx.suspend()).catch?.(() => {});
    return this.on;
  }

  /** Ring string `i`; `force` 0 to 1. */
  pluck(i, force = 0.5) {
    if (!this.on || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (now - this.last < 0.045) return;
    this.last = now;
    const note = 55 + SCALE[i % 5] + 12 * (Math.floor(i / 5) % 3);
    const hz = 440 * 2 ** ((note - 69) / 12);
    for (const [times, level, ring] of [[1, 0.20, 1.9], [2.003, 0.07, 0.9], [3.01, 0.03, 0.4]]) {
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = times === 1 ? 'triangle' : 'sine';
      o.frequency.value = hz * times;
      g.gain.setValueAtTime(0, now);
      g.gain.linearRampToValueAtTime(level * (0.3 + 0.7 * force), now + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, now + ring);
      o.connect(g).connect(this.out);
      o.start(now);
      o.stop(now + ring);
    }
  }
}
