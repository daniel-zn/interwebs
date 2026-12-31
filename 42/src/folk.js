// The locals. They're whatever animal you let out, nine thousand years on, with hats.
import * as T from '../vendor/three.js';
import { C, Kit } from './kit.js';
import { TARN } from './layout.js';
import { SKIN } from './skins.js';

const TAU = Math.PI * 2, clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), wrapA = (x) => x - Math.round(x / TAU) * TAU;
const WOOL = [0x9c3f32, 0x35596c, 0xb98a34, 0x4d7a5a, 0x7a5a8a, 0xd8ccb0], cloth = { rough: 0.95, skin: SKIN.rubber };

/** Hats, in lengths of head: the middle of the brim's at nothing, and it goes up from there. `r` is how wide the skull is. */
const HATS = {
  bowler(k, r, c = 0x1f1c1c) {
    k.turn([[0.02, r * 1.06], [r * 0.55, r * 1.0], [r * 0.9, r * 0.66], [r * 0.97, r * 0.2], [r * 0.98, 0.0]], 0, 0, 0, c, { seg: 26, ...cloth, rough: 0.8 });
    k.turn([[r * 0.95, 0.0], [r * 1.35, -0.006], [r * 1.48, 0.028], [r * 1.44, 0.040], [r * 1.0, 0.014]], 0, 0, 0, c, { seg: 26, ...cloth, rough: 0.8 });
    k.cyl(r * 1.0, r * 0.22, 0, 0.012, 0, 0x4a2a22, { seg: 26, open: true, rough: 0.5 });
  },
  straw(k, r) {
    k.cyl(r * 0.98, r * 0.62, 0, 0, 0, 0xd2b46a, { seg: 26, ...cloth });
    k.cyl(r * 1.62, 0.018, 0, -0.006, 0, 0xd2b46a, { seg: 30, ...cloth, dark: 0.92 });
    k.cyl(r * 1.0, r * 0.22, 0, 0.012, 0, 0x7a2a30, { seg: 26, open: true, ...cloth });
    for (let i = 1; i < 4; i++) k.ring(r * (0.98 + i * 0.19), 0.005, 0, 0.014, 0, 0xb09450, { rx: Math.PI / 2, seg: 30, sides: 4 });
  },
  bobble(k, r, c = WOOL[0]) {
    k.turn([[0.01, r * 1.12], [r * 0.5, r * 1.0], [r * 0.88, r * 0.62], [r * 1.02, r * 0.1], [r * 1.03, -0.02]], 0, 0, 0, c, { seg: 22, ...cloth });
    k.ring(r * 1.03, r * 0.16, 0, 0.0, 0, 0xd8ccb0, { rx: Math.PI / 2, seg: 26, ...cloth });
    k.ball(r * 0.30, 0, r * 1.30, 0, 0xd8ccb0, { seg: 12, ...cloth });
    k.cyl(r * 0.95, r * 0.16, 0, r * 0.34, 0, 0xd8ccb0, { seg: 22, top: r * 0.88, open: true, ...cloth });
  },
  tricorn(k, r) {
    k.turn([[0.01, r * 0.92], [r * 0.6, r * 0.86], [r * 0.95, r * 0.5], [r * 0.99, 0]], 0, 0, 0, 0x26282e, { seg: 24, ...cloth, rough: 0.8 });
    for (let i = 0; i < 3; i++) k.at(0, 0, 0, i * TAU / 3 + Math.PI / 3, () => {
      k.box(r * 2.7, r * 0.82, 0.02, 0, 0.0, r * 0.86, 0x26282e, { rx: 0.34, ...cloth, bevel: 0.006 });
      k.box(r * 2.72, 0.028, 0.026, 0, r * 0.76, r * 1.12, C.brass, { rx: 0.34, metal: 0.6, rough: 0.4, bevel: 0 });
    });
    k.ball(r * 0.17, r * 0.62, r * 0.5, r * 0.98, 0xb8462f, { s: [1, 1, 0.4], seg: 10 });
    k.ball(r * 0.08, r * 0.62, r * 0.5, r * 1.06, C.brass, { metal: 0.8, rough: 0.3, seg: 8 });
  },
  cap(k, r) {
    k.cyl(r * 1.0, r * 0.42, 0, 0, 0, 0x202a3a, { seg: 24, top: r * 1.06, ...cloth, rough: 0.7 });
    k.turn([[r * 1.06, r * 0.40], [r * 1.42, r * 0.62], [r * 1.36, r * 0.74], [0.01, r * 0.80]], 0, 0, 0, 0x202a3a, { seg: 26, ...cloth, rough: 0.7 });
    k.cyl(r * 1.02, r * 0.12, 0, r * 0.06, 0, 0xc49a3a, { seg: 24, open: true, rough: 0.5 });
    k.cyl(r * 0.86, 0.016, 0, -0.006, r * 0.62, 0x101114, { seg: 20, s: 1, rough: 0.12 });
    k.ball(r * 0.17, 0, r * 0.42, r * 1.12, C.brass, { s: [1, 1, 0.4], metal: 0.85, rough: 0.25, seg: 10 });
  },
  cloche(k, r) {
    k.turn([[0.01, r * 1.0], [r * 0.6, r * 0.92], [r * 0.97, r * 0.5], [r * 1.04, 0.02], [r * 1.3, -r * 0.30], [r * 1.26, -r * 0.32], [r * 1.0, 0]], 0, 0, 0, 0x5b6f8a, { seg: 24, ...cloth });
    k.cyl(r * 1.05, r * 0.24, 0, 0.0, 0, 0xd8ccb0, { seg: 24, open: true, ...cloth });
    for (let i = 0; i < 6; i++) k.ball(r * 0.17, r * 1.02 + Math.sin(i) * r * 0.10, r * 0.2 + Math.cos(i) * r * 0.18, Math.sin(i * 2) * r * 0.12, 0xc8506a, { seg: 8, ...cloth });
  },
  hard(k, r) {
    k.turn([[0.01, r * 1.02], [r * 0.6, r * 0.92], [r * 0.97, r * 0.46], [r * 1.03, 0.0]], 0, 0, 0, 0xd8a21c, { seg: 24, rough: 0.28, skin: SKIN.smooth });
    k.cyl(r * 1.24, 0.018, 0, -0.004, r * 0.10, 0xd8a21c, { seg: 24, rough: 0.28, skin: SKIN.smooth });
    k.box(r * 0.26, 0.03, r * 1.5, 0, r * 0.94, 0, 0xd8a21c, { rough: 0.28, bevel: 0.01, skin: SKIN.smooth });
    k.cyl(r * 0.20, 0.05, 0, r * 0.48, r * 0.92, 0xfff0d0, { lie: 'z', glow: 5, seg: 12 });
  },
  flowers(k, r) {
    k.ring(r * 0.98, r * 0.10, 0, 0.0, 0, 0x4a6a34, { rx: Math.PI / 2, seg: 24, rough: 0.9, skin: SKIN.rubber });
    for (let i = 0; i < 13; i++) {
      const a = i / 13 * TAU, c = [0xe8dfc0, 0xd9b04a, 0xb8462f, 0x8a78b8][(i * 3) % 4];
      for (let p = 0; p < 5; p++) k.ball(r * 0.10, Math.sin(a) * r * 1.04 + Math.cos(a) * Math.sin(p * 1.2566) * r * 0.11, r * 0.06 + Math.cos(p * 1.2566) * r * 0.11, Math.cos(a) * r * 1.04 - Math.sin(a) * Math.sin(p * 1.2566) * r * 0.11, c, { seg: 6, rough: 0.8, skin: SKIN.smooth });
      k.ball(r * 0.075, Math.sin(a) * r * 1.13, r * 0.06, Math.cos(a) * r * 1.13, 0xd9a02a, { seg: 6 });
    }
  },
  leaf(k, r) {
    for (let i = 0; i < 7; i++) k.at(0, 0, 0, i / 7 * TAU, () => k.ball(r * 0.72, 0, r * 0.16, r * 0.62, [0x4c6a2c, 0x64803a][i % 2], { s: [0.42, 0.06, 1], rx: 0.42, seg: 12, rough: 0.7, skin: SKIN.smooth }));
    k.ball(r * 0.13, 0, r * 0.42, 0, 0x6a4a2a, { seg: 8 });
  },
};

/** Things that go round a neck `a` by `b` across, in metres. */
const NECKS = {
  scarf(k, a, b, c) {
    const t = b * 0.20;
    for (let i = 0; i < 2; i++) k.ring(1, t / b, 0, (i - 0.5) * t * 1.3, 0, i ? c : 0xd8ccb0, { rx: Math.PI / 2, s: [a + t * 0.6, b + t * 0.6, b], seg: 30, sides: 9, ...cloth });
    for (const [x, l, q] of [[-0.25, 1.5, 0.10], [0.15, 1.15, -0.08]]) for (let i = 0; i < 6; i++) k.box(t * 2.1, l * b / 6, t * 0.5, (x + q * i * 0.2) * a, -t - (i + 1) * l * b / 6, b + t * (1.2 - i * 0.05), i % 2 ? 0xd8ccb0 : c, { rz: q, bevel: t * 0.1, ...cloth });
  },
  tie(k, a, b, c) {
    k.ring(1, 0.09, 0, 0, 0, 0xe6e0d0, { rx: Math.PI / 2, s: [a * 1.05, b * 1.05, b], seg: 28, ...cloth });
    k.box(b * 0.30, b * 0.26, b * 0.16, 0, -b * 0.16, b * 1.08, c, { bevel: 0.01, ...cloth });
    for (let i = 0; i < 6; i++) k.box(b * (0.22 + i * 0.045), b * 0.27, b * 0.05, 0, -b * (0.38 + i * 0.25), b * (1.10 + i * 0.02), i % 2 ? c : 0xd8ccb0, { bevel: 0.004, ...cloth });
  },
  chain(k, a, b) {
    for (let i = 0; i < 26; i++) {
      const q = i / 26 * TAU, drop = Math.max(0, Math.cos(q)) ** 2 * b * 0.55;
      k.box(b * 0.16, b * 0.11, b * 0.05, Math.sin(q) * a * 1.14, -drop, Math.cos(q) * b * 1.16, C.brass, { ry: q, metal: 0.9, rough: 0.25, bevel: b * 0.015 });
    }
    k.cyl(b * 0.30, b * 0.07, 0, -b * 0.86, b * 1.22, C.brass, { lie: 'z', metal: 0.9, rough: 0.22, seg: 24 });
    k.ball(b * 0.13, 0, -b * 0.86, b * 1.27, 0x2f6a5a, { s: [1, 1, 0.5], rough: 0.08, seg: 12, skin: SKIN.smooth });
  },
  beads(k, a, b) {
    for (let i = 0; i < 22; i++) {
      const q = i / 22 * TAU;
      k.ball(b * (0.085 + 0.03 * (i % 3 === 0)), Math.sin(q) * a * 1.10, -(Math.max(0, Math.cos(q)) ** 2) * b * 0.45, Math.cos(q) * b * 1.12, [0xc9bfa4, 0x9a4a30, 0x6b6e74, 0xb58a3a][(i * 5) % 4], { seg: 8, rough: 0.5 });
    }
  },
  apron(k, a, b, c) {
    k.ring(1, 0.05, 0, 0, 0, c, { rx: Math.PI / 2, s: [a * 1.08, b * 1.08, b], seg: 26, ...cloth });
    k.box(a * 1.5, b * 1.7, b * 0.05, 0, -b * 1.75, b * 1.20, c, { bevel: 0.01, rx: 0.12, ...cloth });
    k.box(a * 0.8, b * 0.42, b * 0.04, 0, -b * 1.35, b * 1.26, 0xd8ccb0, { bevel: 0.01, rx: 0.12, ...cloth });
  },
};

const M1 = new T.Matrix4(), M2 = new T.Matrix4(), M3 = new T.Matrix4(), Q = new T.Quaternion();

export class Folk {
  constructor(game) {
    this.game = game;
    this.g = new T.Group();
    game.scene.add(this.g);
    this.list = [];
    this.made = new Map();
    this.met = new Set();
  }

  clear() {
    this.game.herds.drop('folk');
    this.game.herds.town = 0;
    this.list = [];
    this.g.clear();
    for (const g of this.made.values()) g.traverse((m) => m.geometry?.dispose());
    this.made.clear();
    this.met.clear();
  }

  /** Everybody for this age. `at(who)` says where they stand, which way they look, and where they go. */
  come(cast, at) {
    this.game.herds.drop('folk');
    this.g.clear();
    this.list = cast.map((who, i) => ({ ...who, ...at(who, i), who, n: 0 }));
    this.game.herds.town = 78;
    this.hired = null;
  }

  /** What they've got on. It's all made to measure, once there's something to measure. */
  dress(b) {
    const p = this.game.herds.p, q = b.folk, H = p.H, hl = p.hl * H, r = 0.205 * p.skull, wear = [];
    const make = (key, fn) => {
      let m = this.made.get(key);
      if (!m) {
        const k = new Kit();
        fn(k);
        this.made.set(key, (m = k.build({ receive: true })));
      }
      const c = m.clone();
      this.g.add(c);
      return c;
    };
    if (q.hat) {
      const crest = p.recipe.head === 3, g = make(`${q.hat}${b.i % 4}`, (k) => HATS[q.hat](k, r, q.hat === 'bobble' ? WOOL[b.i % 5] : undefined)), up = [0, 0.112 + 0.185 * p.skull + p.fur * 0.5 / p.hl, crest ? 0.40 : p.ears?.flap ? 0.22 : 0.23];
      const down = p.down, cp = Math.cos(down), sp = Math.sin(down);
      wear.push({ g, bone: p.at.head, m: new T.Matrix4().compose(new T.Vector3(0, (up[1] * cp - up[2] * sp) * hl, (up[1] * sp + up[2] * cp) * hl), Q.setFromAxisAngle(new T.Vector3(1, 0, 0), down * 0.55 + (crest ? 0.5 : 0)), new T.Vector3(hl, hl, hl)) });
      wear[0].m.multiply(M1.makeRotationZ(((b.i * 37) % 7 - 3) * 0.028));
    }
    if (q.neck) {
      const N = p.neckAt, i = 1, a = N[i], c = N[i + 1], t = q.neck === 'chain' || q.neck === 'apron' ? 0.0 : 0.35, rad = (p.neckR[0] + (p.neckR[1] - p.neckR[0]) * (0.42 + 0.3 * t) + p.fur * 0.55) * H, dir = [c[1] - a[1], c[2] - a[2]], g = make(`${q.neck}${b.i % 6}`, (k) => NECKS[q.neck](k, rad * p.neckX * 1.08, rad, WOOL[(b.i * 2 + 1) % 5]));
      // Collars hang; scarves go round.
      const lean = Math.atan2(dir[1], dir[0]);
      wear.push({ g, bone: p.at[`neck${i + 1}`], m: new T.Matrix4().compose(new T.Vector3(0, dir[0] * t * H, dir[1] * t * H), Q.setFromAxisAngle(new T.Vector3(1, 0, 0), lean * 0.92), new T.Vector3(1, 1, 1)) });
    }
    b.wear = wear;
    for (const w of wear) w.g.matrixAutoUpdate = false;
  }

  /** What each of them does with itself. */
  live = (b, dt, ex, ey, ez, high) => {
    const { herds } = this.game, q = b.folk, W = herds.paces, long = herds.p.H * b.size, dx = ex - b.x, dz = ez - b.z, away = Math.hypot(dx, dz), near_ = high < 6 && away < 3.2 + long * 2.2;
    let tx = null, tz = 0, speed = 0, turn = 0, mood = 'idle', face = q.face ?? null, look = null;
    b.until -= dt;
    b.talk = Math.max(0, (b.talk ?? 0) - dt);
    const chat = b.talk > 0 || (near_ && this.game.pace < 5 && b.bored !== true);
    if (chat) {
      face = [ex, ez];
      const s = b.size, c = Math.cos(b.yaw), n = Math.sin(b.yaw);
      look = [(dx * c - dz * n) / s, (ey - b.y) / s, (dx * n + dz * c) / s];
      mood = b.talk > 0 ? (Math.sin(b.rig.t * 2.1 + b.i) > 0.55 ? 'happy' : 'curious') : 'curious';
      if (away < 0.75 + long * 0.75) {
        tx = b.x - dx;
        tz = b.z - dz;
        speed = W.walk * 0.6;
      }
    } else if (q.path) {
      const p = q.path[(b.leg ??= b.i % q.path.length)];
      if (b.until < 0) {
        [tx, tz] = p;
        speed = W.walk * (q.small ? 1.5 : 0.72 + 0.35 * b.seed);
        if (Math.hypot(tx - b.x, tz - b.z) < 0.7 + long * 0.5) {
          b.leg = (b.leg + (b.i % 2 ? 1 : q.path.length - 1)) % q.path.length;
          if ((b.leg + b.i) % 3 === 0) b.until = 3 + 7 * b.seed;
        }
      }
    } else if (Math.hypot(q.x - b.x, q.z - b.z) > 0.5) {
      [tx, tz] = [q.x, q.z];
      speed = W.walk * 0.7;
    }
    if (tx !== null) {
      let gx = tx - b.x, gz = tz - b.z;
      const l = Math.hypot(gx, gz) || 1;
      gx /= l;
      gz /= l;
      const shove = (x, z, r) => {
        const ox = b.x - x, oz = b.z - z, d = Math.hypot(ox, oz), room = r + long * 0.55 + 0.7;
        if (d > room || d < 1e-3) return;
        const k = (1 - d / room) * 2.6, side = Math.sign(ox * gz - oz * gx) || 1;
        gx += ox / d * k + (oz / d) * -side * k * 0.7;
        gz += oz / d * k + (-ox / d) * -side * k * 0.7;
      };
      for (const o of b.herd.list) if (o !== b) shove(o.x, o.z, long * 0.4);
      if (!chat) for (const t of this.game.top.things) if (Math.abs(t.x - b.x) < 9 && Math.abs(t.z - b.z) < 9) shove(t.x, t.z, t.r);
      shove(TARN.x, TARN.z, TARN.r - 0.5);
      if (!near_ || b.talk <= 0) shove(ex, ez, 0.3);
      face = [b.x + gx, b.z + gz];
    }
    if (face) {
      const e = wrapA(Math.atan2(face[0] - b.x, face[1] - b.z) - b.yaw), most = clamp(1.7 / Math.sqrt(long), 0.7, 3);
      if (tx !== null || Math.abs(e) > (b.turning ? 0.12 : 0.5)) {
        turn = clamp(e * 2.4, -most, most);
        b.turning = true;
      } else b.turning = false;
      speed *= clamp(1.25 - Math.abs(e) * 0.8, 0.1, 1);
      if (tx !== null && chat) speed = -speed * 0; // it's polite to stay put
    }
    b.rig.step(dt, { speed: speed / b.size, turn, look, mood });
    b.yaw += b.rig.w * dt;
    const v = b.rig.v * b.size * dt;
    b.x += Math.sin(b.yaw) * v;
    b.z += Math.cos(b.yaw) * v;
    b.fix *= Math.exp(-dt * 6);
    if ((b.x - b.ax) ** 2 + (b.z - b.az) ** 2 > (0.25 + long * 0.25) ** 2) herds.ground(b);
  };

  update() {
    const g = this.game, h = g.herds;
    this.g.visible = this.list.length > 0 && h.g.visible;
    if (!this.list.length || !h.p || h.making) return;
    let herd = h.herds.get('folk');
    if (!herd) {
      if (g.frame !== g.site) return;
      const was = this.hired;
      herd = h.hire(this.list.map((q, i) => (was?.[i] ? { ...q, x: was[i].x, z: was[i].z } : q)), this.live);
      this.g.clear();
      herd.list.forEach((b) => this.dress(b));
    }
    this.hired = herd.list;
    const p = h.p;
    for (const b of herd.list) {
      const on = b.row >= 0 && !!herd.m && b.rig;
      for (const w of b.wear ?? []) w.g.visible = !!on;
      if (!on) continue;
      const m = herd.m, s = b.size, c = Math.cos(b.yaw) * s, n = Math.sin(b.yaw) * s, y = b.y + b.sx * (b.x - b.ax) + b.sz * (b.z - b.az) + b.fix;
      M1.set(m[0], m[1], m[2], m[3], m[4], m[5], m[6], m[7], m[8], m[9], m[10], m[11], 0, 0, 0, 1);
      M2.set(c, 0, n, b.x, b.sx * c - b.sz * n, s, b.sx * n + b.sz * c, y, -n, 0, c, b.z, 0, 0, 0, 1);
      M1.multiply(M2);
      for (const w of b.wear) {
        const R = b.rig.R[w.bone], P = b.rig.P, i = w.bone * 3;
        M3.set(R[0], R[1], R[2], P[i], R[3], R[4], R[5], P[i + 1], R[6], R[7], R[8], P[i + 2], 0, 0, 0, 1);
        w.g.matrix.copy(M1).multiply(M3).multiply(w.m);
        w.g.matrixWorldNeedsUpdate = true;
      }
    }
    void p;
  }

  /** Whoever you'd be talking to. */
  near(p, r = 3.6) {
    const h = this.game.herds, herd = h.herds.get('folk');
    if (!herd?.m || !h.p || !this.g.visible) return null;
    let best = null, d = r;
    for (const b of herd.list) {
      if (b.row < 0) continue;
      const q = h.spot(b, h.p.top * 0.85, new T.Vector3()), l = q.distanceTo(p) - h.p.H * b.size * 0.5;
      if (l < d) [d, best] = [l, { b, p: q }];
    }
    return best;
  }
}
