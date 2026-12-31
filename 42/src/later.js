// Aftercare. There's a lever on the hill, and it only does later. Pull it and the days run together, and whatever's
// been let loose on the place gets on with it: rocks first, then roofs, then buttons, and then ideas.
import * as T from '../vendor/three.js';
import { ERAS, FOLK, COMPANION, LEVER, age, comma, form } from './aftercare.js';
import { Folk } from './folk.js';
import { MATS } from './gfx.js';
import { AIR } from './glsl.js';
import { Streak, fire, skyline, slipOne, smoke } from './glows.js';
import * as B from './homes.js';
import { C, Kit } from './kit.js';
import { LANDING, POST, PY, TARN, TARN_LEVEL, bumps } from './layout.js';
import { GLOWS, halfFloat } from './planet.js';
import { Sheet } from './signs.js';
import { CROWN } from './top.js';

const TAU = Math.PI * 2, clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), mix = (a, b, k) => a + (b - a) * k;
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const V3 = (x, y, z) => new T.Vector3(x, y, z);
/** How long it takes to go from one age to the next, in seconds, and when in that things start going up. */
export const LAPSE = 9.5, RISE = [1.7, 7.0];
/** Where the lever is: a step or two in front of you when you first arrive. */
export const LEVERAT = { x: CROWN.x + 3.5, z: CROWN.z - 1.5 };

export class Later {
  constructor(out) {
    this.out = out;
    this.game = out.game;
    this.folk = new Folk(this.game);
    this.streak = new Streak();
    this.game.far.scene.add(this.streak.g);
    this.g = new T.Group();
    this.lamps = [];
    this.pieces = [];
    this.era = 0;
    this.t = -1;
    this.signed = false;
    /** What happens once they've finished saying where to put it. */
    this.stamp = () => {
      const g = this.game;
      this.signed = true;
      g.sound.stamp();
      g.wait(1.1, () => g.onSigned?.(form(this.world, this.folk.met.size)));
    };
  }

  /** On the slope of the hill, or anywhere else round here: how high the ground is, by the landing place's reckoning. */
  y(x, z) {
    if (Math.max(Math.abs(x), Math.abs(z)) < 90) return bumps(x, z);
    const P = this.game.planet;
    return P.height(P.site.at(x, -z)) - P.siteH * P.u.uRaise.value - (x * x + z * z) / 2 / 6371000;
  }

  begin(world) {
    this.end();
    const g = this.game;
    this.world = world;
    this.era = 0;
    this.on = true;
    this.signed = false;
    this.S = 1;
    this.taken = this.now = this.leaving = this.wild = this.town = this.plume = this.flame = this.sails = this.fine = null;
    this.pools = [];
    this.glow = this.dim = this.sayIn = 0;
    g.top.g.add(this.g);
    this.kept = g.planet.siteTone.image.data.slice();
    // The lever itself.
    const k = new Kit(), { x, z } = LEVERAT, y = bumps(x, z);
    k.box(0.62, 0.12, 0.62, 0, -0.06, 0, C.iron, { metal: 0.5, bevel: 0.02 });
    k.box(0.30, 1.0, 0.26, 0, 0.05, 0, C.dkmint, { bevel: 0.04, rough: 0.45, metal: 0.3 });
    k.box(0.36, 0.06, 0.32, 0, 1.04, 0, C.brass, { metal: 0.85, rough: 0.28 });
    k.box(0.05, 0.03, 0.24, 0, 1.095, 0, C.black);
    for (const s of [-1, 1]) for (const q of [-1, 1]) k.cyl(0.022, 0.03, s * 0.24, 0.05, q * 0.24, C.brass, { metal: 0.8, rough: 0.3, seg: 6 });
    k.cyl(0.03, 0.9, 0, 1.0, -0.20, C.dkmint, { metal: 0.3 });
    k.panel(0.86, 0.43, 0, 2.0, -0.165, 0xffffff, { mat: 'sign', uvs: g.top.uvLater, rough: 0.35 });
    k.box(0.92, 0.49, 0.03, 0, 1.755, -0.19, C.dkmint, { rough: 0.4 });
    const post = k.build(), a = new Kit();
    a.cyl(0.018, 0.62, 0, 0, 0, C.steel, { metal: 0.9, rough: 0.2 });
    a.cyl(0.034, 0.16, 0, 0.58, 0, C.red, { rough: 0.3, seg: 12, top: 0.03 });
    a.ball(0.034, 0, 0.75, 0, C.red, { rough: 0.3 });
    this.arm = a.build();
    this.arm.position.y = 1.08;
    this.arm.rotation.x = -0.6;
    this.post = new T.Group();
    this.post.add(post, this.arm);
    this.post.position.set(x, y, z);
    this.post.rotation.y = Math.atan2(CROWN.x + 1.6 - x, CROWN.z + 0.6 - z);
    this.g.add(this.post);
    g.top.things.push({ x, z, r: 0.28 });
    this.handAt = V3(x, y + 1.35, z);
    this.pulled = 0;
  }

  end() {
    if (!this.on) return;
    const g = this.game, u = g.planet.u;
    this.on = false;
    this.t = -1;
    document.body.classList.remove('lapsing');
    this.folk.clear();
    this.streak.set(0, V3(0, 1, 0), V3(0, 1, 0), 0);
    for (const p of this.pieces) p.g?.traverse((m) => m.geometry?.dispose());
    for (const m of this.shared?.values() ?? []) m.traverse((q) => q.geometry?.dispose());
    this.shared = null;
    // The rest were one-offs. The ticket's been stuck to the car, so it's got to be peeled off it.
    this.fine?.removeFromParent();
    for (const m of [this.g, this.town, this.plume, this.yard, this.fine]) m?.traverse((q) => {
      q.geometry?.dispose();
      if (q.material?.isShaderMaterial) q.material.dispose();
    });
    this.sheet?.tex.dispose();
    this.sheet?.mat.dispose();
    this.sheet = null;
    this.pieces = [];
    this.lamps = [];
    this.g.removeFromParent();
    this.g.clear();
    if (this.yard) this.out.sky.scene.remove(this.yard);
    this.yard = this.yardAt = null;
    u.uGlowC.value.set(0, 0, 0);
    u.uFolk.value.set(0, 0, 0);
    if (this.kept) {
      g.planet.siteTone.image.data.set(this.kept);
      g.planet.siteTone.needsUpdate = true;
    }
    this.kept = null;
    g.ui.set('dial', '');
  }

  /** Whether the days are running together just now. */
  get busy() {
    return this.t >= 0;
  }
  get last() {
    return this.era >= ERAS.length - 1;
  }

  // ---------------------------------------------------------------- the plan of the place

  /** Decide where everything's ever going to be. It's the same town each time you go back to the same world. */
  survey() {
    if (this.taken) return;
    const g = this.game, p = g.herds.p, w = this.world, H = p ? p.H * Math.min(p.top, 1.9) : 1.2;
    const S = (this.S = clamp(H / 1.7, 0.42, 2.2));
    this.taken = [];
    this.pieces = [];
    this.shared = new Map();
    this.words();
    const uv = this.uv, few = { low: 0.65, medium: 0.9, high: 1 }[g.tier.name] ?? 1, top = g.top;
    const block = [[LANDING.x, LANDING.z, 5], [CROWN.x, CROWN.z, 5.5], [POST.x, POST.z, 1.6], [-9, 13, 1.4], [22, 7, 1.4], [6, -30, 1.6], [LEVERAT.x, LEVERAT.z, 2.5]];
    /** Room for something `r` across at a place: dry, level enough, and not on top of anything. */
    const ok = (x, z, r, clear = true) => {
      if (Math.hypot(x, z) + r > 88 || bumps(x, z) < TARN_LEVEL + 0.55) return false;
      for (let a = 0; a < 6; a++) {
        const u = x + Math.sin(a * 1.047) * r, v = z + Math.cos(a * 1.047) * r;
        if (bumps(u, v) < TARN_LEVEL + 0.4 || Math.abs(bumps(u, v) - bumps(x, z)) > 0.35 + r * 0.30 || (top.odd?.crowds(u, v))) return false;
      }
      if (top.odd?.crowds(x, z) || block.some(([a, b, q]) => Math.hypot(x - a, z - b) < q + r) || this.taken.some((t) => Math.hypot(x - t.x, z - t.z) < t.r + r)) return false;
      // Nobody's allowed to build in front of the view.
      const line = (a, b, wide) => {
        const dx = b.x - a.x, dz = b.z - a.z, t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz));
        return Math.hypot(x - a.x - dx * t, z - a.z - dz * t) < wide;
      };
      return !(clear && (line(CROWN, TARN, r * 0.8 + 1.5) || line(LANDING, TARN, r * 0.6 + 1.2)));
    };
    /** The nearest place that'll do, starting from where it'd be best. */
    const seat = (x, z, r, { clear = true, most = 40, keep = true } = {}) => {
      for (let d = 0; d < most; d += 1.2) for (let i = 0; i < Math.max(1, Math.round(d * 1.6)); i++) {
        const a = i / Math.max(1, Math.round(d * 1.6)) * TAU + d, u = x + Math.sin(a) * d, v = z + Math.cos(a) * d;
        if (!ok(u, v, r, clear)) continue;
        const s = { x: u, z: v, r };
        if (keep) this.taken.push(s);
        return s;
      }
      return null;
    };
    const toPond = (s) => Math.atan2(TARN.x - s.x, TARN.z - s.z);
    /** `solid` is what you'd walk into: circles, in its own terms. */
    const put = (id, s, make, o = {}) => {
      if (!s) return null;
      const p_ = { id, x: s.x, z: s.z, r: s.r, turn: o.turn ?? toPond(s), from: o.from ?? 2, to: o.to ?? 9, scale: o.scale ?? S, solid: o.solid ?? [[0, 0, (s.r / (o.scale ?? S)) * 0.8]], key: o.key ?? id, make, y: o.y, lit: o.lit, puffs: o.puffs, live: o.live, sink: o.sink ?? 0, door: o.door };
      this.pieces.push(p_);
      return p_;
    };
    const wall = (w_, d) => {
      const out = [], n = Math.max(2, Math.round(w_ / d * 1.6)), r = d * 0.56;
      for (let i = 0; i < n; i++) out.push([mix(-w_ / 2 + r * 0.8, w_ / 2 - r * 0.8, i / (n - 1)), 0, r]);
      return out;
    };

    // Stones, round the box that came down out of the sky. The sun comes up through the gap in them.
    const e = this.sunrise(), stones = clamp(S, 0.5, 1.25), R = 8.8;
    for (let i = 0; i < 9; i++) {
      const a = Math.atan2(e.x, e.z) + i / 9 * TAU, x = LANDING.x + Math.sin(a) * R, z = LANDING.z + Math.cos(a) * R;
      if (i && (Math.hypot(x - POST.x, z - POST.z) < 2 || Math.hypot(x - 3.6, z - 28) < 1.7)) continue;
      const odd = i === 5;
      this.taken.push({ x, z, r: 1.8 * stones });
      put(`stone${i}`, { x: x + (odd ? 0.9 : 0), z: z + (odd ? 1.1 : 0), r: 1.6 * stones }, (k) => (i ? B.stone(k, i * 3 + 2, 2.3 + (i * 7 % 5) * 0.18, 0.95 + (i % 3) * 0.12) : B.trilithon(k, 4)), { from: 1, scale: stones, turn: a + Math.PI + (odd ? 0.5 : 0), solid: i ? [[0, 0, 0.5]] : [[-1.55, 0, 0.6], [1.55, 0, 0.6]], sink: 0.1 });
    }
    // Where they first sat down.
    const f = seat(TARN.x - 13 - 2 * S, TARN.z + 10, 2.9 * S, { clear: false });
    this.hearth = f;
    put('hearth', f, B.hearth, { from: 1, to: 1, solid: [[0, 0, 1.0]], lit: [[0, 1.0, 0, 3.0, 1.5]], live: 'fire' });
    if (f) for (let i = 0; i < 4; i++) put(`hut${i}`, seat(f.x - 5 * S + i * 4.6 * S, f.z + 7.5 * S, 2.3 * S, { clear: false, keep: false }) && seat(f.x - 6 * S + i * 5 * S, f.z + 7 * S, 2.4 * S), (k) => B.hut(k, i + 3), { from: 1, to: 1, turn: 0, solid: [[0, 0, 1.9]], key: `hut${i % 2}` });
    const huts = this.pieces.filter((q) => q.id.startsWith('hut'));
    for (const h of huts) h.turn = Math.atan2(f.x - h.x, f.z - h.z);
    // The huts don't keep anybody off the land later on.
    this.taken = this.taken.filter((t) => !huts.some((h) => h.x === t.x && h.z === t.z) && t !== f);
    const s1 = seat(LANDING.x - 13, LANDING.z - 6, 1.6 * S, { clear: false });
    this.slab = put('slab', s1, (k) => B.slab(k, uv.painting), { from: 1, turn: s1 ? Math.atan2(LANDING.x - s1.x, LANDING.z - s1.z) : 0, solid: [[-0.7, 0, 0.6], [0.7, 0, 0.6]] });
    put('gifts', { x: LEVERAT.x + 0.2, z: LEVERAT.z - 0.2, r: 1 }, B.offerings, { from: 1, to: 1, solid: [], scale: clamp(S, 0.6, 1.3), turn: this.post.rotation.y });

    // Roofs, round the pond, and everything a village turns out to need.
    const ring = TARN.r + 3.6 + 1.1 * S, around = (deg, d) => [TARN.x + Math.cos(deg / 57.3) * d, TARN.z + Math.sin(deg / 57.3) * d];
    this.ring = ring;
    const hall = seat(...around(8, ring + 5.2 * S), 6.2 * S);
    this.hall = put('hall', hall, (k) => B.hall(k, uv.hall), { solid: [...wall(8.2, 6.2), [-5, 0.6, 1.8]], lit: [[0, 2.6, 4.2, 4.5, 0.8]], door: 5.2 });
    const well = seat(...around(68, ring + 1.6 * S), 1.3 * S);
    put('well', well, B.well, { solid: [[0, 0, 1.0]] });
    const stall = seat(...around(100, ring + 2.2 * S), 1.9 * S, { clear: false });
    this.stall = put('stall', stall, (k) => B.stall(k, uv.stall), { to: 2, solid: [[-0.9, 0.3, 0.6], [0, 0.3, 0.6], [0.9, 0.3, 0.6]], lit: [[0, 1.9, 0.9, 2, 0.3]] });
    const museum = seat(...around(62, ring + 9.5 * S), 7.4 * S);
    this.museum = put('museum', museum, (k) => B.museum(k, uv.museum, uv.poster), { from: 3, solid: [...wall(11, 8.4)], lit: [[-3.4, 2, 5.4, 3, 0.8], [3.4, 2, 5.4, 3, 0.8]], door: 6 });
    const mill = seat(TARN.x + 30, TARN.z - 34, 3.0 * S, { most: 60 });
    this.mill = put('mill', mill, B.mill, { solid: [[0, 0, 2.5]], live: 'sails', door: 3 });
    const statue = seat(LANDING.x - 5 - 2 * S, LANDING.z - 21, 1.6 * S, { clear: false });
    this.statue = put('statue', statue, (k) => B.statue(k, uv.statue), { from: 3, turn: statue ? Math.atan2(LANDING.x - statue.x, LANDING.z - statue.z) : 0, solid: [[0, 0, 1.45]] });
    const kiosk = seat(...around(118, ring + 6 * S), 1.5 * S, { clear: false });
    this.kiosk = put('kiosk', kiosk, (k) => B.kiosk(k, uv.kiosk), { from: 3, solid: [[0, 0, 1.2]], lit: [[0, 1.6, 1.5, 2.4, 0.7]] });
    const many = Math.round((S < 0.7 ? 17 : S < 1.3 ? 12 : 8) * few);
    for (let i = 0, a = -150; i < many; i++) {
      const row = i % 3 === 2 ? 1 : 0, s = seat(...around(a, ring + (3.0 + row * 8.5) * S), 4.0 * S, { most: 26 });
      a += (360 / many) * 1.0;
      if (!s) continue;
      const kind = (i * 3 + (i >> 1)) % 4, old = i % 3 === 0, [w_, d] = B.COTTAGES[kind], dx = [0.35, -1.0, 0.9, 0.4][kind], turn = toPond(s) + ((i * 53) % 9 - 4) * 0.035;
      put(`cottage${i}`, s, (k) => B.cottage(k, kind), { key: `cottage${kind}`, to: old ? 9 : 2, solid: wall(w_, d), turn, lit: [[dx + 0.7, 2.0, d / 2 + 0.5, 1.9, 0.42]], puffs: [kind === 2 ? w_ / 2 - 0.7 : -w_ / 2 + 0.75, [5.9, 5.9, 6.1, 6.0][kind]], door: d / 2 + 0.7 });
      if (!old) put(`house${i}`, s, (k) => B.house(k, i % 3), { from: 3, key: `house${i % 3}`, turn: toPond(s), solid: wall(...B.HOUSES[i % 3]), lit: [[-0.9, 1.6, 3.6, 3.0, 0.6]], door: 3.7 });
      if (i % 3 === 1) put(`wash${i}`, seat(s.x - Math.sin(turn) * 5 * S, s.z - Math.cos(turn) * 5 * S, 2.0 * S, { most: 9 }), (k) => B.washing(k, [2, 4, 6, 4][w.beast?.legs ?? 1]), { to: 2, key: 'washing', solid: [], turn: turn + 0.2 });
    }
    // Street lamps, along the way round the water and up to where you put the car down.
    const lampAt = [];
    for (let i = 0; i < 8; i++) lampAt.push([...around(i * 45 + 22, ring - 1.9 * S - 0.2)]);
    for (const [x, z] of [[LANDING.x - 5.6, LANDING.z - 10.5], [CROWN.x + 9, CROWN.z + 7.5 + 2 * S], [-2, -2]]) lampAt.push([x, z]);
    lampAt.forEach(([x, z], i) => {
      const s = seat(x, z, 0.4 * S, { most: 5 + 3 * S, clear: i >= 8 });
      if (!s) return;
      for (const [from, to, modern] of [[2, 2, false], [3, 9, true]]) put(`lamp${i}${from}`, s, (k) => B.lamp(k, modern), { from, to, key: `lamp${from}`, solid: [[0, 0, 0.12]], turn: toPond(s) + Math.PI / 2 + (i < 8 ? Math.PI : 0), lit: [modern ? [0.82, 4.5, 0, 3.6, 1.0] : [0.42, 2.0, 0, 2.3, 0.62]] });
    });
    // What they've done about the things you left.
    const T_ = clamp(S, 0.55, 1.2), park = (a, d) => ({ x: LANDING.x + Math.sin(a) * d, z: LANDING.z + Math.cos(a) * d, r: 0.5 });
    put('reserved', park(-2.35, 4.4), (k) => B.notice(k, uv.reserved, 1.15, 0.58, 1.35, 1, C.white), { to: 2, scale: T_, turn: -2.35 + Math.PI + 0.9, solid: [[0, 0, 0.12]] });
    put('meter', park(-2.35, 3.5), (k) => B.meter(k, uv.meter), { from: 3, scale: T_, turn: -2.35 + Math.PI, solid: [[0, 0, 0.16]], lit: [] });
    put('ticket', { x: LANDING.x, z: LANDING.z, r: 0.1 }, () => {}, { from: 3, solid: [] });
    const sx = LANDING.x - 3.4, sz = LANDING.z - 5;
    put('nogo', { x: sx - 1.2, z: sz + 0.7, r: 0.4 }, (k) => B.notice(k, uv.grass, 0.95, 0.48, 0.95, 1), { turn: 0.45, scale: T_, solid: [[0, 0, 0.1]] });
    // The lever gets a bench and a rail, and then a rope.
    const lv = V3(LEVERAT.x, 0, LEVERAT.z), rail = [];
    for (let i = 0; i <= 6; i++) {
      const a = this.post.rotation.y + 0.95 + i / 6 * (TAU - 1.9);
      rail.push([lv.x + Math.sin(a) * 1.75, lv.z + Math.cos(a) * 1.75]);
    }
    const y = (x, z) => bumps(x, z), here = { x: 0, z: 0, r: 0 }, posts = rail.map(([a, b]) => [a, b, 0.14]);
    put('rail', here, (k) => B.rails(k, rail, y, 'rail'), { to: 2, scale: 1, turn: 0, solid: posts, y: 0 });
    put('rope', here, (k) => B.rails(k, rail, y, 'rope'), { from: 3, scale: 1, turn: 0, solid: posts, y: 0 });
    const ba = this.post.rotation.y, bx = CROWN.x - 0.6, bz = CROWN.z + 3.4;
    put('bench', { x: bx, z: bz, r: 1 }, (k) => B.bench(k, uv.bench), { scale: clamp(S, 0.5, 1.3), turn: Math.atan2(TARN.x - bx, TARN.z - bz), solid: [[-0.5, -0.1, 0.4], [0.5, -0.1, 0.4]] });
    put('plaque', { x: lv.x + Math.sin(ba + 2.0) * 1.1, z: lv.z + Math.cos(ba + 2.0) * 1.1, r: 0.4 }, (k) => B.notice(k, uv.exhibit, 0.7, 0.42, 0.95, 1, C.brass), { from: 3, scale: 1, turn: ba, solid: [[0, 0, 0.1]] });
    // Flags, when there's somebody to be pleased.
    if (hall) {
      const flags = [];
      for (let i = 0; i < 5; i++) flags.push([...around(-22 + i * 24, ring - 1.5 * S)]);
      put('bunting', here, (k) => flags.slice(1).forEach((q, i) => B.bunting(k, [flags[i][0], bumps(...flags[i]) + 2.9 * S, flags[i][1]], [q[0], bumps(...q) + 2.9 * S, q[1]], 0.6 * S, i)), { to: 2, scale: 1, turn: 0, solid: [], y: 0 });
      put('poles', here, (k) => flags.forEach((q) => k.cyl(0.05 * S + 0.02, 3.1 * S, q[0], bumps(...q) - 0.1, q[1], C.wood, { seg: 8 })), { to: 2, scale: 1, turn: 0, solid: flags.map((q) => [q[0], q[1], 0.1]), y: 0 });
    }
    // And the day they get you to sign for it.
    const dx = CROWN.x + 1.2, dz = CROWN.z + 4.6;
    this.desk = put('desk', { x: dx + 1.8, z: dz - 0.6, r: 1.4 }, (k) => B.desk(k, uv.form), { from: 4, scale: clamp(S, 0.62, 1.15), turn: Math.atan2(CROWN.x + 1.6 - dx - 1.8, CROWN.z + 0.6 - dz + 0.6), solid: [[-0.7, 0, 0.45], [0, 0, 0.45], [0.7, 0, 0.45]] });
    put('banner', { x: dx + 2.8, z: dz + 1.6, r: 1 }, (k) => B.banner(k, uv.banner, 5.6, 0.85, 3.2), { from: 4, scale: 1, turn: Math.atan2(CROWN.x + 1.6 - dx - 2.8, CROWN.z + 0.6 - dz - 1.6), solid: [[-2.95, 0, 0.1], [2.95, 0, 0.1]] });
    this.far(few);
  }

  /** The rest of town, as far as it goes. */
  far(few) {
    const spots = [], P = this.game.planet, S = this.S, sea = P.sea, h = (n) => {
      const v = Math.sin(n * 127.1) * 43758.5453;
      return v - Math.floor(v);
    }, up = P.siteH * P.u.uRaise.value;
    const lumps = [0, 1, 2].map((i) => ({ a: [1.35, 0.35, 2.5][i], d: [420, 300, 380][i] * Math.sqrt(clamp(S, 0.6, 1.6)) }));
    for (let i = 0; i < 900 && spots.length < 260 * few; i++) {
      const a = h(i) * TAU, d = 104 + h(i + 0.5) ** 1.5 * 760, x = Math.sin(a) * d, z = Math.cos(a) * d;
      const height = P.height(P.site.at(x, -z));
      if (height < sea + 3) continue;
      const slope = Math.abs(P.height(P.site.at(x + 14, -z)) - height) / 14;
      if (slope > 0.4) continue;
      const near_ = Math.max(...lumps.map((l) => Math.exp(-(((x - Math.sin(l.a) * l.d) ** 2 + (z - Math.cos(l.a) * l.d) ** 2) / 150 ** 2))));
      if (h(i + 0.2) > 0.30 + near_) continue;
      const w = (9 + h(i + 0.7) * 9) * S, tall = (8 + h(i + 0.3) * 12 + near_ * (26 + 62 * h(i + 0.9) ** 2)) * S;
      if (spots.some((q) => Math.hypot(q.x - x, q.z - z) < (q.w + w) * 0.75)) continue;
      spots.push({ x, z, y: height - up - (x * x + z * z) / 2 / 6371000, w, d: w * (0.7 + h(i + 0.4) * 0.6), h: tall, turn: Math.round(h(i + 0.6) * 3) * 0.4 + a, kind: h(i + 0.8) });
    }
    this.spots = spots;
  }

  /** Which way the sun comes up, from the landing place. */
  sunrise() {
    const g = this.game, up = new T.Vector3(...g.planet.site.d), v = new T.Vector3();
    for (let t = 0.15; t < 0.45; t += 0.001) {
      const a = (0.5 - t) * TAU, tilt = 14 / 180 * Math.PI;
      v.set(Math.cos(tilt) * Math.sin(a), Math.sin(tilt), Math.cos(tilt) * Math.cos(a));
      if (v.dot(up) > 0.035) break;
    }
    const l = g.site.unturn(v.toArray());
    return l.setY(0).normalize();
  }

  /** Words of their own, with the name of the place in them. */
  words() {
    const keep = MATS.sign, s = (this.sheet = new Sheet(1024, 2048)), w = this.world, name = (w.name || 'Here').toUpperCase(), art = (fn, W, H) => s.put(W, H, fn);
    s.mat = MATS.sign;
    MATS.sign = keep;
    const brown = ['#5a2f1c', '#8a4a26', '#2b1c14', '#b0742e'], blob = (g, x, y, rx, ry, c, r = 0) => {
      g.fillStyle = c;
      g.beginPath();
      for (let i = 0; i <= 26; i++) {
        const a = i / 26 * TAU, q = 1 + 0.07 * Math.sin(i * 2.7 + x) + 0.05 * Math.sin(i * 5.1 + y), u = Math.cos(a) * rx * q, v = Math.sin(a) * ry * q;
        g.lineTo(x + u * Math.cos(r) - v * Math.sin(r), y + u * Math.sin(r) + v * Math.cos(r));
      }
      g.fill();
    };
    const crowd = Array.from({ length: 9 }, (_, i) => i), four = [2, 4, 6, 4][w.beast?.legs ?? 1], up = [0.16, 0.30, 0.52, 0.86][w.beast?.neck ?? 1];
    this.uv = {
      // Your box, you, and everybody else.
      painting: art((g, W, H) => {
        g.fillStyle = '#a59f92';
        g.fillRect(0, 0, W, H);
        for (let i = 0; i < 900; i++) {
          g.fillStyle = `rgba(${i % 2 ? '60,54,46' : '205,198,182'},.10)`;
          g.fillRect((i * 131.7) % W, (i * 71.3) % H, 2 + i % 7, 2 + i % 5);
        }
        for (let i = 0; i < 15; i++) {
          const a = -Math.PI / 2 + (i - 7) * 0.19;
          blob(g, W * 0.38 + Math.cos(a) * 118, H * 0.52 + Math.sin(a) * 118, 26, 3.4, brown[3], a);
        }
        blob(g, W * 0.38, H * 0.56, 66, 34, brown[1]);
        blob(g, W * 0.38, H * 0.46, 36, 22, brown[1]);
        blob(g, W * 0.38, H * 0.46, 23, 12, '#b5afa2');
        blob(g, W * 0.56, H * 0.52, 8, 25, brown[2]);
        blob(g, W * 0.56, H * 0.40, 8.5, 9, brown[2]);
        for (const [a, b] of [[-0.5, 24], [2.6, 22], [1.35, 27], [1.85, 27]]) blob(g, W * 0.56 + Math.cos(a) * b * 0.7, H * (a > 1 && a < 2 ? 0.60 : 0.49) + Math.sin(a) * b * 0.6, b * 0.55, 3.4, brown[2], a);
        blob(g, W * 0.67, H * 0.30, 21, 12, '#e4ddca');
        blob(g, W * 0.70, H * 0.27, 13, 10, '#e4ddca');
        for (let i = 0; i < 5; i++) blob(g, W * 0.64 + i * 9, H * 0.36, 1.8, 7, '#e4ddca', 0.2);
        for (const i of crowd) {
          const x = W * (0.09 + i * 0.105), y = H * (0.84 + 0.04 * Math.sin(i * 2.2)), c = brown[i % 3];
          blob(g, x, y, 15, 7.5, c);
          for (let j = 0; j < four; j++) blob(g, x - 11 + j * 22 / Math.max(1, four - 1), y + 12, 2, 9, c);
          blob(g, x + 13, y - 8 - up * 14, 3.2, 8 + up * 15, c, 0.35);
          blob(g, x + 18 + up * 8, y - 14 - up * 28, 7, 4.5, c);
        }
        for (const [x, y] of [[0.88, 0.22], [0.10, 0.20]]) for (let i = 0; i < 5; i++) blob(g, W * x + (i - 2) * 7, H * y - 10 + Math.abs(i - 2) * 3, 2.6, i ? 9 : 7, brown[0], (i - 2) * 0.2), blob(g, W * x, H * y + 8, 11, 10, brown[0]);
      }, 420, 360),
      hall: s.enamel(`${name} HALL`, 420, 104, { bg: '#6b2f24', scale: 0.62 }),
      stall: s.enamel('GENUINE LITTLE BOXES', 300, 84, { bg: '#efe6cf', fg: '#7a2a20', scale: 0.6 }),
      reserved: s.enamel('RESERVED\nTHEY’RE COMING BACK', 260, 130, { bg: '#1d3f66', scale: 0.62 }),
      grass: s.enamel('WE HAVE NOW BEEN\nINTRODUCED', 240, 120, { bg: '#efe6cf', fg: '#24502c', scale: 0.58 }),
      bench: s.enamel('IN MEMORY OF WAITING', 240, 58, { bg: '#b08d4a', fg: '#2a2014', scale: 0.62 }),
      museum: s.enamel('MUSEUM OF YOU', 640, 58, { bg: '#c0b7a2', fg: '#3c362c', border: '#c0b7a2', scale: 0.86 }),
      exhibit: s.enamel('EXHIBIT 1\nLEVER, NOT PULLED', 220, 132, { bg: '#efe6cf', fg: '#2a2520', scale: 0.56 }),
      statue: s.enamel('THE INSPECTOR\nAND THE SMALL CLOUD', 240, 150, { bg: '#2c3f38', scale: 0.5, sub: 'likeness: cloud, good' }),
      kiosk: s.enamel('LATE EDITION', 260, 58, { bg: '#7a2a20', scale: 0.72 }),
      meter: s.enamel('EXPIRED', 130, 62, { bg: '#e8dfc8', fg: '#a02818', scale: 0.62 }),
      banner: s.enamel(`${name} SAYS THANK YOU, ON THE WHOLE`, 980, 144, { bg: '#7a2430', scale: 0.62 }),
      fine: s.paper(['# PENALTY', 'Permitted: 1 hr', `Stayed: ${comma(age(3))} yrs`, '', 'If paid promptly:', 'half a bun.'], 190, 200, { px: 16, stamp: 'FINAL' }),
      form: s.paper(['# AFTERCARE', 'To be completed by', 'the inhabitants.', '', '1. Is it round?   yes', '2. Is it wet?  mostly', '3. Who was that? ...', '', 'Sign here:'], 240, 320, { px: 18, bg: '#efe8d2' }),
      poster: art((g, W, H) => {
        g.fillStyle = '#7a2430';
        g.fillRect(0, 0, W, H);
        g.fillStyle = '#e9dfc4';
        g.beginPath();
        g.arc(W / 2, H * 0.40, W * 0.34, 0, 7);
        g.fill();
        g.fillStyle = '#26221e';
        // Nobody's certain of the face.
        g.fillRect(W * 0.24, H * 0.27, W * 0.52, H * 0.022);
        g.beginPath();
        g.ellipse(W / 2, H * 0.245, W * 0.17, H * 0.055, 0, Math.PI, 0);
        g.fill();
        g.beginPath();
        g.ellipse(W / 2, H * 0.40, W * 0.13, H * 0.085, 0, 0, 7);
        g.fill();
        g.fillRect(W * 0.28, H * 0.49, W * 0.44, H * 0.07);
        g.fillStyle = '#e9dfc4';
        g.textAlign = 'center';
        g.font = '27px "Hammersmith One", sans-serif';
        g.fillText('?', W / 2, H * 0.425);
        g.font = '31px "Hammersmith One", sans-serif';
        for (const [i, t] of ['YOU:', 'THE', 'EXHIBITION'].entries()) g.fillText(t, W / 2, H * (0.70 + i * 0.085), W * 0.86);
      }, 180, 420),
    };
    s.finish();
    this.mats = { ...MATS, sign: s.mat };
  }

  /** Put one thing up. Things that look the same share the same shape. */
  raise(p) {
    if (p.g) return;
    let m = this.shared.get(p.key);
    if (!m) {
      const k = new Kit();
      p.make(k);
      this.shared.set(p.key, (m = k.build({ mats: this.mats })));
    }
    p.g = new T.Group();
    p.g.add(m.clone());
    if (p.live === 'fire') p.g.add((this.flame = fire()));
    if (p.live === 'sails') {
      const k = new Kit();
      B.sails(k);
      this.sails = k.build({ mats: this.mats });
      this.sails.position.set(0, 7.4, 2.55);
      p.g.add(this.sails);
    }
    if (p.id === 'ticket') {
      // Under the wiper, or where one would be.
      const k = new Kit();
      k.panel(0.19, 0.20, 0, 0, 0, 0xffffff, { mat: 'sign', uvs: this.uv.fine, rough: 0.9 });
      const t = k.build({ mats: this.mats });
      this.fine = t;
    }
    p.g.position.set(p.x, (p.y ?? this.y(p.x, p.z)) - p.sink, p.z);
    p.g.rotation.y = p.turn;
    p.g.visible = false;
    this.g.add(p.g);
  }

  at(p, x, y, z) {
    const s = Math.sin(p.turn), c = Math.cos(p.turn), k = p.scale;
    return V3(p.x + (c * x + s * z) * k, (p.y ?? this.y(p.x, p.z)) - p.sink + y * k, p.z + (-s * x + c * z) * k);
  }

  // ---------------------------------------------------------------- going later

  /** Pull it. */
  pull() {
    const g = this.game;
    if (!this.on || this.busy || g.fadeTo < 1) return false;
    if (this.last) {
      g.show(...LEVER.last);
      return false;
    }
    g.herds.hurry(); // whoever's going to live here might not quite have been finished
    this.next = this.era + 1;
    this.t = 0;
    document.body.classList.add('lapsing');
    this.pulled = 1;
    this.sky0 = this.out.sky.t;
    this.year0 = age(this.era);
    g.lines = [];
    if (g.line) g.line.t = g.line.dur;
    g.closeNote();
    g.sound.lever();
    g.sound.later?.(LAPSE);
    g.ui.title('');
    this.survey();
    this.leaving = this.pieces.filter((p) => p.g && p.to < this.next);
    this.coming = this.pieces.filter((p) => !p.g && p.from <= this.next && p.to >= this.next);
    // Nearest the water first, and one after another.
    this.coming.sort((a, b) => a.from - b.from || Math.hypot(a.x - TARN.x, a.z - TARN.z) - Math.hypot(b.x - TARN.x, b.z - TARN.z));
    this.coming.forEach((p, i) => (p.at = mix(...RISE, (i + 0.5) / this.coming.length)));
    this.folk.come([], () => ({}));
    return true;
  }

  /** The solid parts of whatever's standing, and what's been worn down to earth between them. */
  settle() {
    const g = this.game, top = g.top;
    this.wild ??= top.things.slice();
    const now = this.pieces.filter((p) => p.from <= this.next && p.to >= this.next);
    // Anything growing where something's been built has been sat on by it.
    const crowded = (t) => t.x !== undefined && now.some((p) => p.solid.length && Math.hypot(t.x - p.x, t.z - p.z) < p.r * 0.96 + 0.5);
    const gone = top.planted.filter(crowded);
    if (gone.length) {
      top.planted = top.planted.filter((t) => !gone.includes(t));
      this.wild = this.wild.filter((t) => !gone.some((q) => q.x === t.x && q.z === t.z));
      top.meadow.plant(top.planted);
    }
    top.things.length = 0;
    top.things.push(...this.wild);
    for (const p of now) for (const [x, z, r] of p.solid) {
      const q = this.at(p, x, 0, z);
      top.things.push({ x: q.x, z: q.z, r: r * p.scale });
    }
    this.now = now;
  }

  /** Ways between places, worn into the grass. */
  tread() {
    const P = this.game.planet, t = P.siteTone.image.data, n = this.next, S = this.S, wide = (n === 1 ? 0.55 : n === 2 ? 0.95 : 1.5) * Math.sqrt(S), ways = [], N = 256, W = 192;
    const ring = [];
    for (let i = 0; i <= 40; i++) ring.push([TARN.x + Math.cos(i / 40 * TAU) * this.ring, TARN.z + Math.sin(i / 40 * TAU) * this.ring * 0.96]);
    const onRing = (x, z) => ring.reduce((a, q) => (Math.hypot(q[0] - x, q[1] - z) < Math.hypot(a[0] - x, a[1] - z) ? q : a));
    const home = [LANDING.x - 1.5, LANDING.z - 4.5];
    if (n === 1) {
      const f = this.hearth;
      if (f) ways.push([home, [f.x + 1, f.z + 2]], [[f.x, f.z], [CROWN.x + 9, CROWN.z + 6], [CROWN.x + 2, CROWN.z + 0.5]], [[f.x, f.z], onRing(f.x, f.z)]);
      if (this.slab) ways.push([home, [this.slab.x, this.slab.z]]);
    } else {
      ways.push(ring, [home, onRing(...home)], [onRing(CROWN.x, CROWN.z), [CROWN.x + 8, CROWN.z + 4], [CROWN.x + 1.5, CROWN.z + 0.5]]);
      for (const p of this.now) if (p.door) {
        const d = this.at(p, 0, 0, p.door);
        ways.push([[d.x, d.z], onRing(d.x, d.z)]);
      }
      for (const p of [this.statue, this.kiosk, this.stall]) if (p && this.now.includes(p)) ways.push([[p.x, p.z], onRing(p.x, p.z)]);
    }
    const seg = [];
    for (const w of ways) for (let i = 1; i < w.length; i++) seg.push([...w[i - 1], ...w[i]]);
    const spots = this.now.filter((p) => p.solid.length && p.scale !== 1).map((p) => [p.x, p.z, p.id.startsWith('stone') ? 0.7 : p.r * 0.72]);
    if (n === 1 && this.hearth) spots.push([this.hearth.x, this.hearth.z, 2.6 * S]);
    t.set(this.kept);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = ((i + 0.5) / N - 0.5) * W, z = -((j + 0.5) / N - 0.5) * W, q = (j * N + i) * 4;
      if (bumps(x, z) < TARN_LEVEL + 0.12) continue;
      let k = 0;
      const wob = 0.35 * Math.sin(x * 0.9 + z * 0.3) + 0.25 * Math.sin(z * 1.3 - x * 0.5);
      for (const [a, b, c, d] of seg) {
        const dx = c - a, dz = d - b, u = clamp(((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz + 1e-6)), e = Math.hypot(x - a - dx * u, z - b - dz * u) + wob * 0.4;
        if (e < wide + 0.9) k = Math.max(k, 1 - smooth(wide * 0.55, wide + 0.75, e));
      }
      for (const [a, b, r] of spots) k = Math.max(k, 0.92 * (1 - smooth(r * 0.8, r + 0.8, Math.hypot(x - a, z - b) + wob * 0.3)));
      if (k <= 0) continue;
      const grass = half(this.kept[q + 2]), sand = half(this.kept[q + 3]);
      t[q + 2] = halfFloat(grass * (1 - k));
      t[q + 3] = halfFloat(Math.max(sand, k * 0.52));
    }
    P.siteTone.needsUpdate = true;
  }

  /** The sun, and everything that goes by it, while the days run together. */
  update(dt) {
    if (!this.on) return;
    const g = this.game, u = g.planet.u;
    this.pulled = Math.max(0, this.pulled - dt * (this.busy ? 0.12 : 1.2));
    this.arm.rotation.x += ((this.pulled > 0 ? 0.62 : -0.6) - this.arm.rotation.x) * (1 - Math.exp(-dt * 9));
    if (this.busy) this.lapse(dt);
    const mu = this.out.mu ?? 0, night = 1 - smooth(-0.07, 0.13, mu), n = this.era, lit = n >= 2 ? night : n === 1 ? 0.55 : 0;
    // Nobody's lamps are on in the middle of nine thousand years.
    this.glow = (this.glow ?? 0) + (lit * (this.busy ? 0 : 1) - (this.glow ?? 0)) * (1 - Math.exp(-dt * 2.2));
    AIR.uLamps.value = this.glow * (n === 1 ? 1 : 0.9);
    const E = ERAS[n], F = u.uFolk.value;
    F.x += (E.folk[0] - F.x) * (1 - Math.exp(-dt * 1.4));
    F.z += (E.folk[2] - F.z) * (1 - Math.exp(-dt * 1.4));
    if (n && !this.busy) this.shine(dt);
    else if (this.busy) u.uGlowC.value.multiplyScalar(Math.exp(-dt * 5));
    for (const p of this.now ?? []) if (p.g && p.grow < 1) {
      p.grow = Math.min(1, p.grow + dt / 0.85);
      this.size(p);
    }
    for (const p of this.leaving ?? []) if (p.g && p.grow > 0 && (!this.busy || this.t > 1.2)) {
      p.grow = Math.max(0, p.grow - dt / 0.6);
      this.size(p);
      if (!p.grow) {
        if (p.live === 'fire') {
          this.flame.traverse((m) => m.geometry?.dispose());
          this.flame = null;
        }
        this.g.remove(p.g);
        p.g = null;
      }
    }
    if (this.sails) this.sails.rotation.z -= dt * 0.5;
    if (this.town) {
      this.town.userData.u.uLit.value = this.glow * 0.62;
      this.town.userData.u.uGrow.value = Math.min(1, this.town.userData.u.uGrow.value + dt / 5);
    }
    if (this.plume) this.plume.material.uniforms.uK.value += ((this.busy ? 0 : 1) - this.plume.material.uniforms.uK.value) * (1 - Math.exp(-dt * 1.2));
    if (this.flame) this.flame.userData.u.uK.value = this.era === 1 && !this.busy ? Math.min(1, this.flame.userData.u.uK.value + dt) : 0;
    if (this.fine) this.pin();
    if (this.yard) {
      // It stays where it is over the hill, and it's a good deal further off than it looks.
      this.yard.userData.ball.rotation.y += dt * 0.012;
      this.yard.userData.u.uPx.value = AIR_PX();
      const air = Math.exp(-this.out.at.alt / 9000), day = smooth(-0.12, 0.35, mu);
      for (const s of this.yard.userData.shade) s.value = 1 - 0.55 * air * day;
    }
    this.herald(dt);
  }

  size(p) {
    const k = p.grow, s = p.scale, up = k < 1 ? k * k * (3 - 2 * k) * (1 + 0.09 * Math.sin(k * Math.PI)) : 1, w = p.scale === 1 && !p.x && !p.z ? 1 : 0.82 + 0.18 * up;
    p.g.visible = k > 0.001;
    p.g.scale.set(s * w, Math.max(0.001, s * up), s * w);
  }

  lapse(dt) {
    const g = this.game, sky = this.out.sky, E = ERAS[this.next], was = this.t, t = (this.t += dt), k = smooth(0.2, 1.9, t) * (1 - smooth(LAPSE - 2.2, LAPSE - 0.3, t));
    // The light goes round to the middle of the day and stays there, all the days at once, and then it goes on to when you've got to.
    const noon = this.sky0 < 0.5 ? 0.5 : 1.5, end = Math.floor(noon) + E.at + (E.at < 0.5 ? 1 : 0);
    sky.t = (mix(mix(this.sky0, noon, smooth(0, 2.1, t)), end, smooth(LAPSE - 2.6, LAPSE, t)) + 4) % 1;
    const axis = g.frame.unturn([0, 1, 0]), up = g.frame.unturn(this.out.at.d);
    this.streak.set(k * (0.62 - 0.12 * (g.calm ? 1 : 0)), axis, up, t * (g.calm ? 0.5 : 2.4));
    this.dim = k;
    const y = this.year0 + E.years * smooth(0.6, LAPSE - 1.1, t) ** 1.0;
    g.ui.set('dial', `Year ${comma(y)}`);
    if (!g.calm) g.shake = Math.max(g.shake, 0.05 * k);
    if (was < 1.4 && t >= 1.4) {
      this.settle();
      this.tread();
      for (const p of this.now) p.grow ??= 0;
      this.budge();
    }
    for (const p of this.coming) if (!p.g && t > p.at) {
      this.raise(p);
      p.grow = 0;
      g.sound.knock?.(clamp(p.r / 6, 0.15, 1), Math.random() * 1.2 - 0.6);
      break; // one a picture, so that nobody notices how long a hall takes
    }
    if (was < 4.5 && t >= 4.5) {
      if (this.next >= 3 && !this.town && this.spots.length) {
        const m = g.meadow.u;
        this.town = skyline(this.spots, { uSkyHere: m.uSkyHere, uSunHere: m.uSunHere, uMist: m.uMist, uKeyDir: g.planet.u.uKeyDir });
        this.town.userData.u.uGrow.value = 0;
        this.town.userData.u.uTall.value = this.S;
        this.g.add(this.town);
      }
      if (this.next === 4) {
        this.yard = slipOne();
        this.hang();
        this.out.sky.scene.add(this.yard);
      }
    }
    if (t < LAPSE) return;
    for (const p of this.coming) if (!p.g) {
      this.raise(p);
      p.grow = 0;
    }
    this.t = -1;
    this.dim = 0;
    this.era = this.next;
    this.streak.set(0, axis, up, 0);
    this.arrive();
  }

  /** Up there, a bit to the left of the sunrise: their own yard, in the sky's own measure. */
  hang() {
    const g = this.game, P = g.planet, d = P.site.d, e = P.site.e, n = P.site.n, el = 0.63, az = 0.12, far = 56, R = 300, v = [0, 1, 2].map((i) => d[i] * Math.sin(el) + (e[i] * Math.cos(az) + n[i] * Math.sin(az)) * Math.cos(el));
    const at = [0, 1, 2].map((i) => d[i] * R + v[i] * far);
    this.yard.position.set(at[0], at[1] + PY, at[2]);
    // Side on to the hill, and tipped, the way things are when there's no down to speak of.
    const side = new T.Vector3(...n).multiplyScalar(-1), out = new T.Vector3(...v).negate(), up = out.clone().cross(side).normalize();
    this.yard.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(up.clone().cross(out).normalize(), up, out));
    this.yard.rotateZ(0.20);
    this.yard.rotateY(-0.42);
    this.yardAt = at;
  }

  /** You were standing where the hall is. */
  budge() {
    const g = this.game;
    if (g.phase !== 'top' || !g.atSite || g.top.free(g.x, g.z)) return;
    for (let d = 0.5; d < 24; d += 0.5) for (let a = 0; a < 16; a++) {
      const x = g.x + Math.sin(a / 16 * TAU) * d, z = g.z + Math.cos(a / 16 * TAU) * d;
      if (!g.tread.free(x, z)) continue;
      [g.x, g.z] = [x, z];
      g.stood = undefined;
      return;
    }
  }

  /** Here, and it's later. */
  arrive() {
    const g = this.game, E = ERAS[this.era], S = this.S;
    document.body.classList.remove('lapsing');
    g.ui.set('dial', '');
    g.ui.title(g.shift.world.name, E.title);
    g.sound.arrive?.(this.era);
    this.now = this.pieces.filter((p) => p.from <= this.era && p.to >= this.era);
    this.lamps = [];
    this.pools = [];
    for (const p of this.now) for (const [x, y, z, wide, w] of p.lit ?? []) {
      const at = this.at(p, x, y, z);
      this.lamps.push({ p: at, c: new T.Color(p.live === 'fire' ? 0xff8a3a : 0xffb060), w: w * (p.live === 'fire' ? 1.5 : 0.9) * clamp(p.scale ** 2, 0.16, 2.4) });
      this.pools.push({ x: at.x, y: -at.z, r: wide * S, w: w * 1.15, fire: p.live === 'fire' });
    }
    if (this.plume) {
      this.g.remove(this.plume);
      this.plume.geometry.dispose();
    }
    const from = this.now.filter((p) => p.puffs || p.live === 'fire').map((p) => ({ ...xyz(p.puffs ? this.at(p, p.puffs[0], p.puffs[1], 0) : this.at(p, 0, 2.0, 0)), s: S * (p.puffs ? 1 : 1.3) })), m = g.meadow.u;
    this.plume = from.length ? smoke(from, { uSkyHere: m.uSkyHere, uSunHere: m.uSunHere }) : null;
    if (this.plume) {
      this.plume.material.uniforms.uK.value = 0;
      this.g.add(this.plume);
    }
    this.cast();
    this.sayIn = 2.6;
    this.greeted = false;
  }

  /** Who's about, and where they stand. */
  cast() {
    const S = this.S, walk = [], n = this.era, list = FOLK[n](this.world).slice(0, { low: 6, medium: 8, high: 8 }[this.game.tier.name] ?? 8);
    const r = this.ring + 0.2;
    if (n === 1 && this.hearth) for (const [a, d] of [[0.3, 4.5], [1.6, 5.5], [2.9, 4.2], [4.2, 5.8], [5.4, 4.4]]) walk.push([this.hearth.x + Math.sin(a) * d * S, this.hearth.z + Math.cos(a) * d * S]);
    else for (let i = 0; i < 14; i++) walk.push([TARN.x + Math.cos(i / 14 * TAU) * r, TARN.z + Math.sin(i / 14 * TAU) * r * 0.96]);
    const front = (p, d, off = 0) => {
      if (!p) return null;
      const q = this.at(p, off, 0, d), o = this.at(p, off, 0, d + 5);
      return { x: q.x, z: q.z, face: [o.x, o.z] };
    };
    const car = V3(LANDING.x, 0, LANDING.z), by = (a, d, o = car) => ({ x: o.x + Math.sin(a) * d, z: o.z + Math.cos(a) * d }), L = LEVERAT;
    const spot = {
      stones: () => ({ ...by(-1.0, 6.2), face: [LANDING.x, LANDING.z] }),
      fire: () => (this.hearth ? { x: this.hearth.x - 2.1 * S, z: this.hearth.z - 0.4 * S, face: [this.hearth.x, this.hearth.z] } : null),
      grass: () => ({ x: LANDING.x - 4.4, z: LANDING.z - 7.2, face: [LANDING.x - 9, LANDING.z - 12] }),
      slab: () => (this.slab ? { ...front(this.slab, 1.6, 1.2), face: [this.slab.x, this.slab.z] } : null),
      hall: () => front(this.hall, 5.6, 1.6),
      stall: () => front(this.stall, -0.9),
      mill: () => front(this.mill, 4.2, 1.2),
      museum: () => front(this.museum, 6.4, 1.8),
      kiosk: () => front(this.kiosk, 2.4, 1.5),
      statue: () => front(this.statue, 2.7, 0.8),
      crown: () => ({ x: L.x + 0.6, z: L.z + 2.6, face: [CROWN.x + 1.6, CROWN.z] }),
      car: () => ({ ...by(-2.0, 3.3 + S), face: [LANDING.x, LANDING.z] }),
      desk: () => front(this.desk, -1.3, 0),
      desk2: () => front(this.desk, -1.2, 1.7),
      desk3: () => front(this.desk, -0.6, -2.1),
    };
    const placed = list.map((q, i) => ({ q, at: q.spot === 'walk' ? null : spot[q.spot]?.() ?? null, i }));
    this.folk.come(placed.map((p) => p.q), (q, i) => {
      const p = placed[i];
      if (p.at) return p.at;
      const s = walk[(i * 5) % walk.length];
      return { x: s[0], z: s[1], path: walk };
    });
    // Whoever's walking about starts off where they're next going.
    this.folk.list.forEach((q, i) => q.path && (q.leg = i));
  }

  /** What the Companion's got to say, once you've had a look. */
  herald(dt) {
    const g = this.game;
    if (this.sayIn > 0 && !this.busy && (this.sayIn -= dt) <= 0) {
      const note = ERAS[this.era].note;
      if (note) g.say([['companion', `${ERAS[this.era].title}. ${note}`], ...COMPANION[this.era].map((t) => ['companion', t])]);
    }
  }

  /** What the Companion would call whatever you're looking at, if it's something that wasn't here before. */
  about(eye, f) {
    const g = this.game, d = new T.Vector3();
    if (!this.on || !g.atSite) return null;
    d.copy(this.handAt).sub(eye);
    if (d.length() < 7 && d.dot(f) / d.length() > Math.cos(Math.atan2(0.75, d.length()))) return 'aftercare';
    if (!this.era || this.busy) return null;
    for (let s = 1; s < 70; s *= 1.12) if (this.folk.near(d.copy(eye).addScaledVector(f, s), 0.5 + s * 0.03)) return 'folk';
    if (this.yardAt) {
      const o = this.out.at, r = 300 + o.alt / 21237;
      d.set(...[0, 1, 2].map((i) => this.yardAt[i] - o.d[i] * r)).normalize();
      if (d.dot(d.clone().set(...g.frame.turn(f))) > 0.975) return 'slipone';
    }
    const what = (id) => (id.startsWith('stone') || id === 'slab' ? 'stones' : id.startsWith('museum') || id === 'statue' || id === 'plaque' ? 'museum_you' : /^(cottage|hall|mill|hut|house|well|stall)/.test(id) ? 'roofs' : null);
    for (let s = 1.5; s < 900; s *= 1.05) {
      const x = eye.x + f.x * s, y = eye.y + f.y * s, z = eye.z + f.z * s;
      if (s < 100) {
        if (y < this.y(x, z)) return null;
        for (const p of this.now) if (Math.hypot(x - p.x, z - p.z) < p.r * 0.8 + 0.2 && y < this.y(p.x, p.z) + (p.id.startsWith('stone') ? 3 : 8) * p.scale && what(p.id)) return what(p.id);
      } else if (this.town) for (const q of this.spots) if (Math.hypot(x - q.x, z - q.z) < q.w * 0.7 && y < q.y + q.h && y > q.y - 4) return 'town';
    }
    return null;
  }

  talk(near_) {
    const g = this.game, { b } = near_, q = b.folk, sets = q.lines, i = Math.min(q.n ?? 0, sets.length - 1), lines = [];
    q.n = (q.n ?? 0) + 1;
    if (q.n >= sets.length) q.n = sets.length > 1 ? q.n % sets.length : 0;
    if (!this.greeted) {
      this.greeted = true;
      if (!this.said) lines.push(['companion', COMPANION.speaks]);
      this.said = true;
    }
    g.lines = [];
    for (const t of sets[i]) lines.push(['folk', t, q.name, b]);
    g.say(lines);
    this.folk.met.add(`${this.era}${q.id}`);
  }

  /** The form. */
  sign() {
    const g = this.game;
    if (this.signed) return g.show('Aftercare', 'Signed for. They’ve framed it already.');
    if (g.lines.some((l) => l.then === this.stamp)) {
      if (g.line) g.line.t = g.line.dur; // you're already signing it: get on with it
      return;
    }
    g.lines = [];
    g.say([['folk', 'Just there. Where it says “sign here”. Anything you like.', 'Aftercare clerk'], ['companion', 'You sign. It’s mostly a squiggle. They’ll be studying it for years.']], this.stamp);
  }

  /** Which lamps are near enough to matter, and what they do to the grass. */
  shine() {
    const g = this.game, u = g.planet.u, G = u.uGlows.value, e = g.atSite ? g.camera.position : null;
    if (!e || !this.pools?.length) {
      u.uGlowC.value.set(0, 0, 0);
      return;
    }
    const t = g.time, near_ = this.pools.map((p) => ({ p, d: Math.hypot(p.x - e.x, p.y + e.z) - p.r * 2 })).sort((a, b) => a.d - b.d).slice(0, GLOWS), last = this.pools.length > GLOWS ? near_.at(-1).d : 1e9;
    for (let i = 0; i < GLOWS; i++) {
      const q = near_[i];
      if (!q) {
        G[i].set(0, 0, 1, 0);
        continue;
      }
      // The furthest ones fade as they hand over, so that nothing blinks.
      const edge = clamp((last - q.d) / 6 + (last > 1e8 ? 1 : 0)), flick = q.p.fire ? 1 + 0.07 * Math.sin(t * 7.3) + 0.05 * Math.sin(t * 11.9 + 2) : 1;
      G[i].set(q.p.x, q.p.y, q.p.r, q.p.w * edge * flick);
    }
    u.uGlowC.value.set(1.0, 0.54, 0.22).multiplyScalar(this.glow * 0.85);
  }

  /** The parking ticket. It stays with the car, wherever it goes. */
  pin() {
    const car = this.game.car.g;
    if (this.era < 3) return;
    if (this.fine.parent !== car) car.add(this.fine);
    this.fine.position.set(0.36, 1.10, -1.36);
    this.fine.rotation.set(-0.5, Math.PI, 0.12);
  }
}

const xyz = (v) => ({ x: v.x, y: v.y, z: v.z });
const AIR_PX = () => (typeof innerHeight === 'number' ? innerHeight * Math.min(2, devicePixelRatio || 1) : 720) * 0.75;
/** Half floats, back the other way. */
function half(h) {
  const s = h >> 15 ? -1 : 1, e = (h >> 10) & 31, m = h & 1023;
  return s * (e ? 2 ** (e - 15) * (1 + m / 1024) : m * 2 ** -24);
}
