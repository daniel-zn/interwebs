// The Companion's drawing hand: glowing lines on a dark tube, each able to draw itself in. Everything's measured from
// the middle of the picture: 472 across to either side, 215 up and down.
export const INK = { a: '#ffb24a', c: '#ffe9bd', t: '#6fd8c2', r: '#ff6a42', d: '#8a5a24' };
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const ease = (k) => (k = clamp(k)) * k * (3 - 2 * k);
export const mix = (a, b, k) => a + (b - a) * k;
export const TAU = Math.PI * 2;
/** The same scatter every time. */
export const some = (n, seed = 1) => {
  let s = seed * 7919;
  const r = () => ((s = (s * 16807) % 2147483647) & 0xffffff) / 0x1000000;
  return Array.from({ length: n }, () => [r(), r(), r()]);
};

export class Pen {
  constructor(g) {
    this.g = g;
  }

  /** Whatever `f` draws, moved, sized and turned. */
  at(x, y, f, size = 1, turn = 0) {
    const { g } = this, was = this.fat ?? 1;
    g.save();
    g.translate(x, y);
    g.rotate(turn);
    g.scale(size, size);
    this.fat = was / Math.max(size, 1e-6);
    f(this);
    this.fat = was;
    g.restore();
    return this;
  }

  /** Faded. */
  dim(a, f) {
    const { g } = this, was = g.globalAlpha;
    g.globalAlpha = was * clamp(a);
    if (g.globalAlpha > 0.004) f(this);
    g.globalAlpha = was;
    return this;
  }

  stroke(ink, w) {
    const { g } = this, a = g.globalAlpha, f = this.fat ?? 1;
    g.strokeStyle = INK[ink] ?? ink;
    g.lineCap = g.lineJoin = 'round';
    g.globalAlpha = a * 0.16;
    g.lineWidth = (w + Math.min(w * 2.6, 14)) * f;
    g.stroke();
    g.globalAlpha = a;
    g.lineWidth = w * f;
    g.stroke();
  }

  fill(ink, a = 1) {
    const { g } = this, was = g.globalAlpha;
    g.fillStyle = INK[ink] ?? ink;
    g.globalAlpha = was * a;
    g.fill();
    g.globalAlpha = was;
  }

  /** Through some points, as far along as `k`. `shut` joins it up, `full` colours it in. */
  line(pts, { ink = 'a', w = 4, k = 1, shut = false, full = 0, by = ink } = {}) {
    if (k <= 0 || pts.length < 2) return this;
    const { g } = this, p = shut ? [...pts, pts[0]] : pts;
    if (full) {
      g.beginPath();
      p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      this.fill(by, full * clamp(k * 2 - 1));
    }
    g.beginPath();
    g.moveTo(...p[0]);
    if (k >= 1) for (let i = 1; i < p.length; i++) g.lineTo(...p[i]);
    else {
      const l = p.slice(1).map((q, i) => Math.hypot(q[0] - p[i][0], q[1] - p[i][1]));
      let left = l.reduce((a, b) => a + b, 0) * k;
      for (let i = 0; i < l.length && left > 0; i++) {
        const f = Math.min(1, left / (l[i] || 1));
        g.lineTo(mix(p[i][0], p[i + 1][0], f), mix(p[i][1], p[i + 1][1], f));
        left -= l[i];
      }
    }
    this.stroke(ink, w);
    return this;
  }

  /** A curve worked out as it goes: f(0..1) gives a point. */
  curve(f, o = {}) {
    const n = o.n ?? 48;
    return this.line(Array.from({ length: n + 1 }, (_, i) => f(i / n)), o);
  }

  /** A circle, or part of one, or a squashed one. */
  ring(x, y, r, { ink = 'a', w = 4, k = 1, from = -Math.PI / 2, turn = TAU, ry = r, full = 0, by = ink, tilt = 0 } = {}) {
    if (k <= 0 || r <= 0) return this;
    const { g } = this;
    if (full) {
      g.beginPath();
      g.ellipse(x, y, r, Math.abs(ry), tilt, 0, TAU);
      this.fill(by, full * clamp(k * 2 - 1));
    }
    if (!w) return this;
    g.beginPath();
    g.ellipse(x, y, r, Math.abs(ry), tilt, from, from + turn * clamp(k), false);
    this.stroke(ink, w);
    return this;
  }

  dot(x, y, r = 4, ink = 'c', a = 1) {
    const { g } = this;
    g.beginPath();
    g.arc(x, y, Math.max(0, r), 0, TAU);
    this.fill(ink, a);
    return this;
  }

  box(x, y, w, h, o = {}) {
    return this.line([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], { ...o, shut: true });
  }

  /** Words. `k` types them. */
  text(s, x, y, { ink = 'c', px = 30, mid = true, k = 1, typed = false, turn = 0 } = {}) {
    if (k <= 0) return this;
    const { g } = this;
    g.save();
    g.translate(x, y);
    g.rotate(turn);
    g.fillStyle = INK[ink] ?? ink;
    g.font = typed ? `bold ${px}px "Courier Prime", "Courier New", monospace` : `${px}px "Hammersmith One", "Gill Sans", sans-serif`;
    g.textBaseline = 'middle';
    g.textAlign = 'left';
    g.fillText(s.slice(0, Math.ceil(s.length * clamp(k))), mid ? -g.measureText(s).width / 2 : 0, 0);
    g.restore();
    return this;
  }

  /** A word on the end of a line, pointing at something. */
  tag(s, x, y, tx, ty, k = 1, ink = 'c') {
    if (k <= 0) return this;
    const { g } = this, right = x >= tx;
    g.font = '27px "Hammersmith One", "Gill Sans", sans-serif';
    const long = g.measureText(s).width;
    this.line([[tx, ty], [x, y], [x + (right ? 22 : -22), y]], { ink, w: 2.5, k: k * 2 });
    this.dot(tx, ty, 5 * clamp(k * 3), ink);
    return this.text(s, right ? x + 32 : x - 32 - long, y + 1, { ink, px: 27, mid: false, k: k * 2 - 1 });
  }

  arrow(a, b, o = {}) {
    const { ink = 'c', w = 4, k = 1, head = 16 } = o;
    if (k <= 0) return this;
    const d = Math.atan2(b[1] - a[1], b[0] - a[0]), e = [mix(a[0], b[0], clamp(k)), mix(a[1], b[1], clamp(k))];
    this.line([a, e], { ink, w });
    return this.line([-1, 1].map((s) => [e[0] - Math.cos(d + s * 0.5) * head, e[1] - Math.sin(d + s * 0.5) * head]).toSpliced(1, 0, e), { ink, w });
  }

  /** A world: a circle with its lines on, turning. */
  globe(x, y, r, { ink = 'a', w = 4, k = 1, t = 0, full = 0.08, lines = 5, by = ink } = {}) {
    if (k <= 0 || r <= 0) return this;
    this.ring(x, y, r, { ink, w, k, full, by });
    this.dim(0.45 * ease(k * 2 - 1), () => {
      for (let i = 1; i < 4; i++) {
        const h = -r + (r * i) / 2, q = Math.sqrt(r * r - h * h);
        this.ring(x, y + h, q, { ink, w: w * 0.45, ry: q * 0.16, from: 0, turn: Math.PI });
      }
      for (let i = 0; i < lines; i++) {
        const a = ((t * 0.25 + i / lines) % 1) * Math.PI, c = Math.cos(a);
        this.ring(x, y, Math.abs(c) * r, { ink, w: w * 0.45, ry: r, from: c > 0 ? -Math.PI / 2 : Math.PI / 2, turn: Math.PI });
      }
    });
    return this;
  }

  /** Somebody, standing on (x, y), `h` tall. `arm` up is 1; `walk` is a phase. */
  man(x, y, h = 90, { ink = 'c', w = 4, arm = 0, arm2 = 0, walk = null, hat = 1, face = 1, k = 1, lean = 0, lift = 0 } = {}) {
    if (k <= 0) return this;
    return this.at(x, y, () => this.dim(k * 2, () => {
      const s = walk === null ? 0.16 : Math.sin(walk) * 0.34, u = h / 100, z = (px, py) => [(px + lean * (100 + py) * 0) * u * face, py * u];
      this.line([z(-20 * (walk === null ? 0.6 : s * 3), 0), z(0, -44), z(20 * (walk === null ? 0.6 : s * 3), 0)], { ink, w });
      this.line([z(0, -44), z(0, -76)], { ink, w: w * 1.5 });
      const hand = (a, q) => z(q * (8 + 22 * Math.sin(Math.min(a, 1) * 2.3 + 0.35)), -72 + 26 * Math.cos(Math.min(a, 1) * 2.3 + 0.35));
      this.line([hand(arm, 1), z(0, -72), hand(arm2, -1)], { ink, w });
      this.ring(...z(0, -87), 9.5 * u, { ink, w, full: 0.25 });
      if (hat) this.at(...z(0, -94 - lift * 26), () => this.line([[-15 * u, 0], [15 * u, 0], [9 * u, 0], [7 * u, -9 * u], [-7 * u, -9 * u], [-9 * u, 0]], { ink, w, full: 0.6 }));
    }), 1, lean);
  }

  /** A cloud about `s` wide. */
  cloud(x, y, s = 100, { ink = 'c', w = 4, k = 1, full = 0.14, t = 0 } = {}) {
    if (k <= 0) return this;
    const b = [[-0.36, 0.02, 0.17], [-0.14, -0.13, 0.22], [0.14, -0.10, 0.20], [0.35, 0.03, 0.15]].map(([a, c, r], i) => [x + a * s, y + (c + Math.sin(t * 1.3 + i) * 0.008) * s, r * s]);
    const pts = [];
    b.forEach(([cx, cy, r], i) => {
      for (let j = 0; j <= 14; j++) {
        const a = Math.PI + (j / 14) * Math.PI, p = [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
        if (b.every(([ox, oy, or], q) => q === i || Math.hypot(p[0] - ox, p[1] - oy) >= or - 0.5)) pts.push(p);
      }
    });
    pts.push([x + 0.5 * s, y + 0.10 * s], [x + 0.42 * s, y + 0.17 * s], [x - 0.42 * s, y + 0.17 * s], [x - 0.53 * s, y + 0.10 * s]);
    return this.line(pts, { ink, w, k, shut: true, full });
  }

  /** A tree that's got this far. */
  tree(x, y, h, { ink = 'a', leaf = 't', k = 1, seed = 3, w = 4 } = {}) {
    const r = some(200, seed);
    let i = 0;
    const go = (px, py, a, l, d) => {
      const q = clamp(k * 5 - d), e = [px + Math.sin(a) * l * q, py - Math.cos(a) * l * q];
      if (q <= 0) return;
      this.line([[px, py], e], { ink, w: Math.max(1.4, w * (1 - d * 0.17)) });
      if (d >= 3) this.dot(...e, h * 0.055 * q, leaf, 0.75);
      if (d < 4) for (const s of [-1, 1]) go(...e, a + s * (0.32 + r[i++ % 200][0] * 0.3), l * (0.62 + r[i % 200][1] * 0.2), d + 1);
    };
    go(x, y, 0, h * 0.34, 0);
    return this;
  }
}
