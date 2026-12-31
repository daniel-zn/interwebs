// The web itself: an orb web's geometry, the ropes the index hangs on, and the physics that carries a pluck
// across all of it. Every node has a resting place; what's simulated is how far it is from there (x, y and
// towards the viewer), as waves on the network of threads. That stays put, never tangles, and rings when touched.
import { random } from './silk.js';

export const MAX_NODES = 2800;
const STEP = 1 / 120;
const PULL = 3600; // how hard neighbours pull on each other: sets how fast a pluck travels

export class Rig {
  constructor() {
    this.n = 0;
    this.rest = new Float32Array(MAX_NODES * 2);
    this.off = new Float32Array(MAX_NODES * 3);
    this.vel = new Float32Array(MAX_NODES * 3);
    this.acc = new Float32Array(MAX_NODES * 3);
    this.home = new Float32Array(MAX_NODES); // pull towards the resting place; Infinity is pinned
    this.light = new Float32Array(MAX_NODES); // 1 / mass
    this.wet = new Float32Array(MAX_NODES).fill(1); // dew left on the threads here
    this.edges = [];
    this.threads = []; // [a, b, sagX, sagY, brightness, width, birth, kind]
    this.beads = []; // [a, b, along, size, seed, sagX, sagY, birth]
    this.radials = []; // angles of the web's spokes, for the sound
    this.time = 0;
    this.left = 0;
  }

  node(x, y, home = 15, mass = 1) {
    const i = this.n++;
    this.rest.set([x, y], i * 2);
    this.home[i] = home;
    this.light[i] = 1 / mass;
    return i;
  }

  x(i) { return this.rest[i * 2] + this.off[i * 3]; }
  y(i) { return this.rest[i * 2 + 1] + this.off[i * 3 + 1]; }

  nearest(x, y, ok = () => true, from = 0, to = this.n) {
    let best = -1, bestD = Infinity;
    for (let i = from; i < to; i++) {
      const d = (this.rest[i * 2] - x) ** 2 + (this.rest[i * 2 + 1] - y) ** 2;
      if (d < bestD && ok(i)) {
        bestD = d;
        best = i;
      }
    }
    return best;
  }

  /** A thread between two nodes. `sag` bows it by that many pixels. */
  tie(a, b, { sag = [0, 0], bright = 0.6, width = 0.9, pull = PULL } = {}) {
    this.edges.push(a, b, pull);
    this.threads.push([a, b, sag[0], sag[1], bright, width, 0, 0]);
  }

  /** Dew strung along the thread between two nodes. */
  dew(a, b, sag, rnd, { every = 8.5, min = 0.8, max = 2.1, keep = 1 }) {
    const len = Math.hypot(this.rest[a * 2] - this.rest[b * 2], this.rest[a * 2 + 1] - this.rest[b * 2 + 1]);
    for (let at = rnd() * every; at < len; at += every * (0.7 + rnd() * 0.6)) {
      if (rnd() > keep) continue;
      const big = rnd() < 0.045 ? 1.7 : 1;
      this.beads.push([a, b, at / len, (min + rnd() ** 2 * (max - min)) * big, rnd(), sag[0], sag[1], 0]);
    }
  }

  /**
   * An orb web around `hub`, reaching past the edges of a vw x vh view, bent so that a thread passes through
   * every one of `spots` ({ x, y, r }). Each spot is given the node it hangs from.
   */
  orb({ vw, vh, hub: [cx, cy], spots, quiet }) {
    const rnd = random(42);
    const rx = Math.max(vw * 0.6, vh * 0.52), ry = vh * 0.6;
    // The frame's corners: [angle, how far out]. Most of it is out of view, but it cuts across the corners.
    const corners = [[-160, 1.04], [-120, 1.02], [-64, 0.98], [-21, 1.06], [15, 1], [46, 1.07], [94, 0.99], [139, 1.08]];
    const corner = corners.map(([deg, m]) => [cx + Math.cos(deg * Math.PI / 180) * rx * m, cy + Math.sin(deg * Math.PI / 180) * ry * m]);
    const ends = [];
    corner.forEach(([x0, y0], c) => {
      const [x1, y1] = corner[(c + 1) % corner.length];
      for (let k = 0; k < 3; k++) {
        const t = k ? (k + (rnd() - 0.5) * 0.3) / 3 : 0;
        const bow = 1 - 0.16 * t * (1 - t); // the frame is pulled in between its corners
        ends.push([cx + (x0 + (x1 - x0) * t - cx) * bow, cy + (y0 + (y1 - y0) * t - cy) * bow]);
      }
    });
    const N = ends.length;
    const K = Math.max(15, Math.min(29, Math.round((rx + ry) / 2 / 23)));
    const first = this.n;
    const at = (i, k) => first + ((i + N) % N) * K + k;
    const wobble = ends.map(() => rnd() * 6);
    ends.forEach(([ex, ey], i) => {
      for (let k = 0; k < K; k++) {
        const turn = (k + i / N) / K;
        const f = k < 3 ? 0.028 + (k + i / N) * 0.017 : 0.115 + 0.84 * ((turn - 3 / K) / (1 - 3 / K)) ** 1.05 + (rnd() - 0.5) * 0.007;
        const bend = Math.sin(f * 5 + wobble[i]) * 0.006;
        this.node(cx + (ex - cx) * f - (ey - cy) * bend, cy + (ey - cy) * f + (ex - cx) * bend);
      }
    });
    const last = this.n;

    const taken = new Set();
    for (const s of spots) {
      s.node = this.nearest(s.x, s.y, (i) => !taken.has(i) && (i - first) % K > 3, first, last);
      const dx = s.x - this.rest[s.node * 2], dy = s.y - this.rest[s.node * 2 + 1];
      const spread = 2 * (30 + s.r * 0.45) ** 2;
      taken.add(s.node);
      for (let i = first; i < last; i++) {
        const w = Math.exp(-((this.rest[i * 2] - s.x + dx) ** 2 + (this.rest[i * 2 + 1] - s.y + dy) ** 2) / spread);
        if (taken.has(i) && i !== s.node) continue;
        this.rest[i * 2] += dx * w;
        this.rest[i * 2 + 1] += dy * w;
      }
      this.rest.set([s.x, s.y], s.node * 2);
      this.light[s.node] = 1 / (1 + s.r / 14);
    }

    const pinned = ends.map(([x, y]) => this.node(x, y, Infinity));
    const middle = this.node(cx, cy);
    const inWord = (a) => {
      const dx = Math.abs(this.rest[a * 2] - quiet[0]) / (quiet[2] + 20), dy = Math.abs(this.rest[a * 2 + 1] - quiet[1]) / (quiet[3] + 14);
      return Math.max(dx, dy) < 1;
    };
    for (let i = 0; i < N; i++) {
      const spoke = [middle, ...Array.from({ length: K }, (_, k) => at(i, k)), pinned[i]];
      for (let k = 1; k < spoke.length; k++) {
        this.tie(spoke[k - 1], spoke[k], { bright: 0.5, width: 0.95 });
        this.dew(spoke[k - 1], spoke[k], [0, 0], rnd, { every: 17, min: 0.6, max: 1.2, keep: inWord(spoke[k]) ? 0.2 : 0.8 });
      }
      for (let k = 0; k < K; k++) {
        const a = at(i, k), b = i < N - 1 ? at(i + 1, k) : k < K - 1 ? at(0, k + 1) : -1;
        if (b < 0 || (rnd() < 0.014 && !taken.has(a) && !taken.has(b))) continue;
        const mx = (this.rest[a * 2] + this.rest[b * 2]) / 2, my = (this.rest[a * 2 + 1] + this.rest[b * 2 + 1]) / 2;
        const len = Math.hypot(this.rest[a * 2] - this.rest[b * 2], this.rest[a * 2 + 1] - this.rest[b * 2 + 1]);
        const out = Math.hypot(cx - mx, cy - my) || 1;
        const sag = [((cx - mx) / out) * len * 0.07, ((cy - my) / out) * len * 0.07 + len * 0.035];
        this.tie(a, b, { sag, bright: 0.72, width: 0.75 });
        // Dew settles in patches.
        const patch = 0.55 + 0.45 * Math.sin(mx * 0.011 + 1.3) * Math.sin(my * 0.014 + mx * 0.004);
        this.dew(a, b, sag, rnd, { keep: (0.35 + patch * 0.65) * (inWord(a) ? 0.22 : 1), max: 1.7 + patch * 0.9 });
      }
      const j = (i + 1) % N;
      this.edges.push(pinned[i], pinned[j], 0);
      this.threads.push([pinned[i], pinned[j], 0, 0, 0.85, 1.7, 0, 0]);
      this.dew(pinned[i], pinned[j], [0, 0], rnd, { every: 12, min: 1, max: 2.6 });
    }
    // The lines that hold the frame up, off to things out of sight.
    corner.forEach(([x, y], c) => {
      if (y > cy && Math.abs(x - cx) < rx * 0.4) return; // straight down is the index: the ropes hang there
      const far = this.node(cx + (x - cx) * 1.7, cy + (y - cy) * 1.7, Infinity);
      this.threads.push([pinned[c * 3], far, 0, 0, 0.85, 1.7, 0, 0]);
      this.dew(pinned[c * 3], far, [0, 0], rnd, { every: 14, min: 1, max: 2.4 });
    });
    // The middle has every spoke pulling on it: heavy enough that the time step can keep up.
    this.light[middle] = 4 / N;
    this.radials = ends.map(([x, y]) => Math.atan2(y - cy, x - cx)).sort((a, b) => a - b);
    this.web = [first, this.n];
    this.pinned = pinned;
    this.hub = [cx, cy];
  }

  /** A line hanging down the page from the web's bottom edge, with `stops` ({ y, r }) threaded on it. */
  rope(x, bottom, stops, seed) {
    const rnd = random(seed);
    // Tie on where the frame passes over x.
    let top = this.pinned[0], y = -Infinity;
    this.pinned.forEach((a, i) => {
      const b = this.pinned[(i + 1) % this.pinned.length];
      const [ax, bx] = [this.rest[a * 2], this.rest[b * 2]];
      if (Math.min(ax, bx) > x || Math.max(ax, bx) < x || ax === bx) return;
      const at = this.rest[a * 2 + 1] + ((x - ax) / (bx - ax)) * (this.rest[b * 2 + 1] - this.rest[a * 2 + 1]);
      if (at > y) {
        y = at;
        top = this.node(x, at, Infinity);
      }
    });
    const start = this.rest[top * 2 + 1];
    let last = top;
    const marks = [...stops].sort((a, b) => a.y - b.y);
    const go = (to, stop) => {
      const from = this.rest[last * 2 + 1];
      const n = Math.max(1, Math.round((to - from) / 27));
      for (let k = 1; k <= n; k++) {
        const id = this.node(x + Math.sin((from + ((to - from) * k) / n) * 0.013 + seed) * 2.5, from + ((to - from) * k) / n, 7, k === n && stop ? 1 + stop.r / 14 : 1);
        this.tie(last, id, { bright: 0.95, width: 1.25 });
        this.dew(last, id, [0, 0], rnd, { every: 9, min: 0.9, max: 2.4, keep: 0.8 });
        last = id;
      }
      if (stop) stop.node = last;
    };
    for (const s of marks) go(s.y, s);
    go(bottom, null);
    this.home[last] = 3;
    return { x, top: start, bottom, end: last };
  }

  /** Push everything near a point: x and y in the plane of the web, z towards the viewer. */
  pluck(x, y, fx, fy, fz, reach = 60, shake = 0) {
    for (let i = 0; i < this.n; i++) {
      const dx = this.x(i) - x, dy = this.y(i) - y, d = dx * dx + dy * dy;
      if (d > reach * reach || this.home[i] === Infinity) continue;
      const w = (1 - Math.sqrt(d) / reach) ** 2;
      this.vel[i * 3] += fx * w;
      this.vel[i * 3 + 1] += fy * w;
      this.vel[i * 3 + 2] += fz * w;
      if (shake) this.wet[i] = Math.max(0.25, this.wet[i] - shake * w);
    }
  }

  step(dt, wind) {
    this.left = Math.min(this.left + dt, STEP * 4);
    while (this.left >= STEP) {
      this.left -= STEP;
      this.time += STEP;
      this.tick(wind);
    }
    for (let i = 0; i < this.n; i++) this.wet[i] = Math.min(1, this.wet[i] + dt / 24);
  }

  tick(wind) {
    const { off, vel, acc, home, light, rest, edges, n, time } = this;
    acc.fill(0, 0, n * 3);
    for (let e = 0; e < edges.length; e += 3) {
      const a = edges[e] * 3, b = edges[e + 1] * 3, k = edges[e + 2];
      for (let c = 0; c < 3; c++) {
        const f = (off[b + c] - off[a + c]) * k;
        acc[a + c] += f;
        acc[b + c] -= f;
      }
    }
    const drag = Math.exp(-STEP * 1.9);
    for (let i = 0; i < n; i++) {
      if (home[i] === Infinity) continue;
      const x = rest[i * 2], y = rest[i * 2 + 1], j = i * 3, m = light[i];
      // Gusts: slow swells of air that cross the web from left to right.
      const gust = wind * (Math.sin(x * 0.0042 - time * 0.9 + y * 0.0016) + 0.6 * Math.sin(x * 0.011 - time * 1.7 - y * 0.007));
      vel[j] = (vel[j] + STEP * (acc[j] * m - off[j] * home[i] + gust * 16)) * drag;
      vel[j + 1] = (vel[j + 1] + STEP * (acc[j + 1] * m - off[j + 1] * home[i] + gust * 7)) * drag;
      vel[j + 2] = (vel[j + 2] + STEP * (acc[j + 2] * m - off[j + 2] * home[i] + gust * 70)) * drag;
      for (let c = 0; c < 3; c++) off[j + c] += vel[j + c] * STEP;
    }
  }

  /** Where every node is now, for the painter: x, y, towards the viewer, dew. */
  write(out, eyeX, eyeY) {
    const { rest, off, wet, n } = this;
    for (let i = 0; i < n; i++) {
      const z = off[i * 3 + 2], near = z / 1100;
      const x = rest[i * 2] + off[i * 3], y = rest[i * 2 + 1] + off[i * 3 + 1];
      out[i * 4] = x + (x - eyeX) * near;
      out[i * 4 + 1] = y + Math.min(500, y - eyeY) * near;
      out[i * 4 + 2] = z;
      out[i * 4 + 3] = wet[i];
    }
  }
}

/** Points that ride on the web without being part of it (the letters of a word). */
export class Riders {
  constructor(rig, points) {
    this.n = points.length / 3;
    this.points = points;
    this.on = new Int32Array(this.n * 3);
    this.by = new Float32Array(this.n * 3);
    const [from, to] = rig.web;
    for (let i = 0; i < this.n; i++) {
      const x = points[i * 3], y = points[i * 3 + 1];
      const d = [Infinity, Infinity, Infinity], id = [from, from, from];
      for (let k = from; k < to; k++) {
        const q = (rig.rest[k * 2] - x) ** 2 + (rig.rest[k * 2 + 1] - y) ** 2;
        if (q >= d[2]) continue;
        const slot = q < d[0] ? 0 : q < d[1] ? 1 : 2;
        d.splice(slot, 0, q);
        id.splice(slot, 0, k);
        d.length = id.length = 3;
      }
      const w = d.map((q) => 1 / (q + 60)), sum = w[0] + w[1] + w[2];
      for (let c = 0; c < 3; c++) {
        this.on[i * 3 + c] = id[c];
        this.by[i * 3 + c] = w[c] / sum;
      }
    }
  }

  write(rig, out, base, eyeX, eyeY) {
    for (let i = 0; i < this.n; i++) {
      let dx = 0, dy = 0, dz = 0;
      for (let c = 0; c < 3; c++) {
        const j = this.on[i * 3 + c] * 3, w = this.by[i * 3 + c];
        dx += rig.off[j] * w;
        dy += rig.off[j + 1] * w;
        dz += rig.off[j + 2] * w;
      }
      const near = dz / 1100, o = (base + i) * 4;
      const x = this.points[i * 3] + dx, y = this.points[i * 3 + 1] + dy;
      out[o] = x + (x - eyeX) * near;
      out[o + 1] = y + (y - eyeY) * near;
      out[o + 2] = dz;
      out[o + 3] = 1;
    }
  }
}
