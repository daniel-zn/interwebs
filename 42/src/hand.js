// Shaping a world by hand: strokes that rise while you hold them down, and where they're kept.
import { LEVEL, MARKS, PULL, PUSH, RAD, ROCK, add, angle, len, mark, unit } from './sphere.js';

export const TOOLS = [
  { kind: PULL, name: 'Pull', note: 'Mountains. Hold on until it’s enough.', least: 45e3, most: 520e3 },
  { kind: PUSH, name: 'Push', note: 'Seas, bays, lakes. It fills itself.', least: 30e3, most: 620e3 },
  { kind: LEVEL, name: 'Smooth', note: 'Low, flat, dry land. Good for picnics.', least: 40e3, most: 520e3 },
  { kind: ROCK, name: 'Rock', note: 'One rock, from a height. No refunds.', least: 25e3, most: 260e3 },
];
/** Seconds of holding on for the whole effect, and for a rock to land. */
const FULL = 2.4, FALL = 1.5;

/** Give a list of strokes back as pieces the planet understands. */
export const pieces = (strokes) => strokes.flatMap((s) => {
  const n = Math.max(1, s.pts.length - 1);
  return Array.from({ length: n }, (_, i) => mark(s.kind, s.pts[i], s.pts[Math.min(i + 1, s.pts.length - 1)], s.r, { to: s.to, am: s.am[i], end: i === n - 1 }));
});

export class Hand {
  constructor(planet) {
    this.planet = planet;
    this.clear();
  }

  clear() {
    this.strokes = [];
    this.stroke = null;
    this.tool = 0;
    this.wide = 0.66; // 0..1, between the least and the most the tool can do
    this.spot = null; // where the ring is, as a direction
    this.falling = [];
    this.pull = 0; // how hard it's working, for the noise it makes
  }

  /** Put back a world's strokes. */
  load(strokes) {
    this.clear();
    this.strokes = strokes;
    this.planet.remark(pieces(strokes));
  }

  /** Metres across half the brush. Closer to the ground, everything's finer work. */
  size(alt = 1e6) {
    const t = TOOLS[this.tool], k = Math.min(1, Math.max(0.004, alt / 5e5));
    return t.least * (t.most / t.least) ** this.wide * k;
  }

  /** How many marks that comes to, with any rock that's still on its way down. */
  get count() {
    return this.strokes.reduce((n, s) => n + Math.max(1, s.pts.length - 1), 0) + this.falling.filter((f) => !f.stroke).length;
  }

  get full() {
    return this.count >= MARKS;
  }

  /** What to push down or smooth over to: a proper depth for its size, or just clear of the water. */
  aim(kind, r) {
    const sea = this.planet.sea > -9e4 ? this.planet.sea / Math.max(this.planet.u.uRaise.value, 0.01) : 0;
    return Math.round(kind === PUSH ? sea - Math.min(3200, Math.max(8, r * 0.013)) : sea + Math.min(160, Math.max(6, r * 0.0009)));
  }

  /**
   * One frame of it. `at` is the direction pointed at (or null), `held` whether you're holding on, and
   * `alt` how far off you are. Returns what happened, if it made a noise: 'start', 'drop', 'land'.
   */
  update(dt, at, held, alt) {
    let said = null, moved = false;
    const T = TOOLS[this.tool], r = this.stroke?.r ?? this.size(alt);
    if (at) {
      // The arm is long and heavy: it follows, but it doesn't jump.
      const d = this.spot ? add(at, this.spot, -1) : null, l = d ? len(d) * RAD : 0, step = this.stroke ? r * 1.5 * dt : Infinity;
      this.spot = !d || l < 1e-3 ? at : unit(add(this.spot, d, Math.min(1, dt * 7, step / Math.max(l, 1e-3))));
    } else if (!this.stroke) this.spot = null;
    const press = held && !this.was && at;
    this.was = held;
    if (press && !this.full) {
      if (T.kind === ROCK) {
        this.falling.push({ d: [...this.spot], r, t: 0 });
        said = 'drop';
      } else {
        this.stroke = { kind: T.kind, r, to: this.aim(T.kind, r), pts: [this.spot, this.spot], am: [0] };
        this.strokes.push(this.stroke);
        said = 'start';
      }
    }
    const s = this.stroke;
    if (s && held && at) {
      const n = s.pts.length;
      s.pts[n - 1] = this.spot;
      if (angle(s.pts[n - 2], this.spot) * RAD > r * 0.55 && !this.full) {
        s.pts.push(this.spot);
        s.am.push(0);
      }
      // Wherever the brush still reaches goes on rising.
      const last = s.am.length - 1;
      s.am = s.am.map((v, i) => Math.min(1, v + dt / FULL * Math.max(0, 1 - (last - i) * 0.4)));
      moved = true;
    } else if (s) {
      // A tap is enough to leave something behind.
      s.am = s.am.map((v) => Math.max(v, 0.12));
      if (s.pts.length > 2 && s.am.at(-1) <= 0.12 && angle(s.pts.at(-1), s.pts.at(-2)) * RAD < r * 0.1) {
        s.pts.pop();
        s.am.pop();
      }
      this.stroke = null;
      moved = true;
    }
    for (const f of this.falling) {
      const before = f.t;
      f.t += dt / FALL;
      if (f.t < 1) continue;
      if (before < 1) {
        f.stroke = { kind: ROCK, r: f.r, to: 0, pts: [f.d, f.d], am: [0] };
        this.strokes.push(f.stroke);
        said = 'land';
        this.hit = f;
      }
      f.stroke.am[0] = Math.min(1, f.stroke.am[0] + dt / 0.45);
      moved = true;
    }
    this.falling = this.falling.filter((f) => !f.stroke || f.stroke.am[0] < 1);
    this.pull += ((this.stroke ? 1 : 0) - this.pull) * Math.min(1, dt * 5);
    if (moved) this.planet.remark(pieces(this.strokes));
    return said;
  }

  /** Rub out the last thing you did. */
  undo() {
    if (this.stroke || this.falling.length || !this.strokes.length) return false;
    this.strokes.pop();
    this.planet.remark(pieces(this.strokes));
    return true;
  }

  /** In a few words, for the certificate. */
  static describe(strokes) {
    const n = [0, 0, 0, 0];
    for (const s of strokes) n[s.kind]++;
    const many = (k, one, more) => (k ? `${['', 'one', 'two', 'three', 'four', 'five', 'six'][k] ?? 'several'} ${k > 1 ? more : one}` : '');
    const list = [many(n[PULL], 'range', 'ranges'), many(n[PUSH], 'sea', 'seas'), many(n[LEVEL], 'plain', 'plains'), many(n[ROCK], 'rock', 'rocks')].filter(Boolean);
    if (!list.length) return 'Left as it came';
    const s = list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list.at(-1)}` : list[0];
    return s[0].toUpperCase() + s.slice(1);
  }
}
