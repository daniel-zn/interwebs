// The web itself: its geometry (an orb web drawn with compasses), the lamps that hang from it, the lines the index is
// strung on, and the physics that carries a pluck across all of it. Every node has a resting place; what's simulated
// is how far it is from there (x, y and towards the viewer), as waves on the network of threads. That stays put,
// never tangles, and rings when touched.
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
    this.power = new Float32Array(MAX_NODES).fill(1); // how brightly the bulbs here burn: a knock dims them
    this.edges = [];
    this.threads = []; // [a, b, sagX, sagY, brightness, width, birth, kind]
    this.bulbs = []; // [node, size, seed, 0]
    this.panes = []; // [a, b, c, d, from, to, turn, 0]: a lit triangle, from part of the side c-d to a point on a-b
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

  bulb(i, size) { this.bulbs.push([i, size, (i * 0.618) % 1, 0]); }

  /**
   * An orb web, true and even as clockwork, around `hub`: `across` from the middle to its sides, `up` to its top and
   * `down` to its rim. Rings come in threes, two fine and one heavy, and the last two have a row of lit triangles
   * between them, like the crown of a tower.
   */
  orb({ hub: [cx, cy], across, up, down, spokes }) {
    const N = spokes, K = Math.max(11, Math.min(20, Math.round(down / 13)));
    const gaps = Array.from({ length: K - 1 }, (_, k) => (k === K - 2 ? 3.8 : (K - 3 - k) % 3 === 0 ? 1.9 : 1));
    const all = gaps.reduce((a, b) => a + b, 0);
    let at = 0;
    const rings = [0, ...gaps.map((g) => (at += g) / all)].map((t) => 0.07 + 0.93 * t);
    const first = this.n, id = (i, k) => first + ((i + N) % N) * K + k;
    for (let i = 0; i < N; i++) {
      const a = -Math.PI / 2 + ((i + 0.5) / N) * 2 * Math.PI, y = Math.sin(a);
      for (const f of rings) this.node(cx + Math.cos(a) * across * f, cy + y * (y > 0 ? down : up) * f, f === 1 ? 45 : 15);
    }
    const middle = this.node(cx, cy);
    this.light[middle] = 4 / N; // every spoke pulls on it: heavy enough that the time step can keep up
    for (let i = 0; i < N; i++) {
      this.tie(middle, id(i, 0), { bright: 0.5, width: 0.8 });
      for (let k = 0; k < K; k++) {
        const a = id(i, k), b = id(i + 1, k), rim = k === K - 1, heavy = rim || (K - 2 - k) % 3 === 0;
        if (k) this.tie(id(i, k - 1), a, { bright: 0.5, width: 0.9 });
        const mx = (this.rest[a * 2] + this.rest[b * 2]) / 2, my = (this.rest[a * 2 + 1] + this.rest[b * 2 + 1]) / 2;
        const len = Math.hypot(this.rest[a * 2] - this.rest[b * 2], this.rest[a * 2 + 1] - this.rest[b * 2 + 1]);
        const out = Math.hypot(cx - mx, cy - my) || 1, bow = rim ? 0 : len * 0.075;
        this.tie(a, b, { sag: [((cx - mx) / out) * bow, ((cy - my) / out) * bow], bright: rim ? 1 : heavy ? 0.85 : 0.5, width: rim ? 2.4 : heavy ? 1.5 : 0.8 });
        if (heavy && k > 2) this.bulb(a, rim ? 2.6 : 1.7);
      }
      for (const h of [0, 0.5]) this.panes.push([id(i, K - 2), id(i + 1, K - 2), id(i, K - 1), id(i + 1, K - 1), h, h + 0.5, (i + h) / N, 0]);
    }
    this.radials = Array.from({ length: N }, (_, i) => Math.atan2(this.rest[id(i, K - 1) * 2 + 1] - cy, this.rest[id(i, K - 1) * 2] - cx)).sort((a, b) => a - b);
    this.web = [first, this.n];
    this.hub = [cx, cy];
    this.ring = (k) => Array.from({ length: N }, (_, i) => [id(i, k), id(i + 1, k)]);
    this.rings = K;
  }

  /** The lowest point of the web over x that is above `y`: { y, a, b }, on the ring between nodes a and b. */
  above(x, y = Infinity) {
    for (let k = this.rings - 1; k >= 0; k--) {
      for (const [a, b] of this.ring(k)) {
        const [ax, bx] = [this.rest[a * 2], this.rest[b * 2]], [ay, by] = [this.rest[a * 2 + 1], this.rest[b * 2 + 1]];
        if ((ay + by) / 2 < this.hub[1] || Math.min(ax, bx) > x || Math.max(ax, bx) < x || ax === bx) continue;
        const at = ay + ((x - ax) / (bx - ax)) * (by - ay);
        if (at < y) return { y: at, a, b };
      }
    }
    return { y: this.hub[1], a: this.web[0], b: this.web[0] };
  }

  /** Hang a lamp of radius r with its top at x, y, on a cable from the web above it. */
  hang(x, y, r) {
    const from = this.above(x, y - 12);
    const hook = this.node(x, from.y, 45), lamp = this.node(x, y, 4, 1 + r / 14);
    this.edges.push(hook, from.a, PULL, hook, from.b, PULL);
    this.tie(hook, lamp, { bright: 1, width: 1.7, pull: PULL * 0.5 });
    this.bulb(hook, 2.8);
    return { node: lamp, cable: { x, top: from.y } };
  }

  /** A line down the page from the web's rim, with `stops` ({ y, r }) threaded on it. */
  rope(x, bottom, stops) {
    const start = this.above(x).y;
    let last = this.node(x, start, Infinity);
    const go = (to, stop) => {
      const from = this.rest[last * 2 + 1];
      const n = Math.max(1, Math.round((to - from) / 30));
      for (let k = 1; k <= n; k++) {
        const id = this.node(x, from + ((to - from) * k) / n, 7, k === n && stop ? 1 + stop.r / 14 : 1);
        this.tie(last, id, { bright: 1, width: 1.7 });
        last = id;
      }
      if (stop) stop.node = last;
    };
    for (const s of [...stops].sort((a, b) => a.y - b.y)) go(s.y, s);
    go(bottom, null);
    this.home[last] = 3;
    this.bulb(last, 4);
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
      if (shake) this.power[i] = Math.max(0, this.power[i] - shake * w);
    }
  }

  step(dt, wind) {
    this.left = Math.min(this.left + dt, STEP * 4);
    while (this.left >= STEP) {
      this.left -= STEP;
      this.time += STEP;
      this.tick(wind);
    }
    for (let i = 0; i < this.n; i++) this.power[i] = Math.min(1, this.power[i] + dt / 2.5);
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
      vel[j] = (vel[j] + STEP * (acc[j] * m - off[j] * home[i] + gust * 9)) * drag;
      vel[j + 1] = (vel[j + 1] + STEP * (acc[j + 1] * m - off[j + 1] * home[i] + gust * 4)) * drag;
      vel[j + 2] = (vel[j + 2] + STEP * (acc[j + 2] * m - off[j + 2] * home[i] + gust * 55)) * drag;
      for (let c = 0; c < 3; c++) off[j + c] += vel[j + c] * STEP;
    }
  }

  /** Where every node is now, for the painter: x, y, towards the viewer, power. */
  write(out, eyeX, eyeY) {
    const { rest, off, power, n } = this;
    for (let i = 0; i < n; i++) {
      const z = off[i * 3 + 2], near = z / 1100;
      const x = rest[i * 2] + off[i * 3], y = rest[i * 2 + 1] + off[i * 3 + 1];
      out[i * 4] = x + (x - eyeX) * near;
      out[i * 4 + 1] = y + Math.min(500, y - eyeY) * near;
      out[i * 4 + 2] = z;
      out[i * 4 + 3] = power[i];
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
