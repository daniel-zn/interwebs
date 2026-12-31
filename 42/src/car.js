// The car. It hangs on nothing in particular, and it's geared to the view: the further off everything is,
// the faster it goes. That's what lets you cross a world in a minute and still land on a particular daisy.
import * as T from '../vendor/three.js';
import { C, Kit } from './kit.js';
import { Anchor, RAD, add, dot, len, mul, unit } from './sphere.js';

export const GEAR = 0.45; // of the distance to the nearest thing, every second
export const CRAWL = 9; // metres a second, when that's no distance at all
export const FLOOR = 0.34; // how high the cab's floor sits when it's parked
export const CEILING = 2400e3;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

/** How fast it goes with this much room around it. */
export const pace = (room) => CRAWL + GEAR * Math.max(0, room);

export class Car {
  constructor(scene) {
    this.p = [0, RAD, 0]; // where its floor is, in metres from the middle of the world
    this.n = [0, 0, 0]; // which way it's going, and how hard, as a share of its pace
    this.v = [0, 0, 0];
    this.speed = 0;
    this.high = 0;
    this.g = new T.Group();
    this.g.add(this.model());
    // One lamp, in the roof. It's there so you can find the rail.
    this.lamp = new T.PointLight(0xffd2a4, 1.7, 6, 1.7);
    this.lamp.position.set(0, 2.1, 0);
    this.g.add(this.lamp);
    scene.add(this.g);
  }

  /** A brass birdcage with a wooden floor, a rail to hold, and two dials nobody has calibrated. */
  model() {
    const c = new Kit(), rad = 1.45, all = new T.Group();
    // The middle of the floor is glass. It was cheaper than a brochure.
    c.add(new T.RingGeometry(0.88, rad + 0.1, 48, 1), 0, 0, 0, 0xffffff, { rx: -Math.PI / 2, mat: 'planks', uv: 1.4, rough: 0.55 });
    c.add(new T.RingGeometry(0.88, rad + 0.16, 48, 1), 0, -0.2, 0, C.dkmint, { rx: Math.PI / 2, metal: 0.4 });
    c.turn([[rad + 0.1, -0.1], [rad + 0.1, 0]], 0, 0, 0, C.wood, { seg: 48, rough: 0.55 });
    c.turn([[rad + 0.16, -0.2], [rad + 0.16, -0.1]], 0, 0, 0, C.dkmint, { seg: 48, metal: 0.4 });
    c.add(new T.RingGeometry(rad + 0.1, rad + 0.16, 48, 1), 0, -0.1, 0, C.dkmint, { rx: -Math.PI / 2, metal: 0.4 });
    c.ring(0.88, 0.026, 0, 0, 0, C.brass, { rx: Math.PI / 2, metal: 0.85, rough: 0.3, seg: 48 });
    for (let i = 0; i < 3; i++) c.bar([Math.cos(i * 1.047) * 0.9, -0.08, Math.sin(i * 1.047) * 0.9], [-Math.cos(i * 1.047) * 0.9, -0.08, -Math.sin(i * 1.047) * 0.9], 0.012, C.brass, { metal: 0.9, rough: 0.3 });
    for (const [y, t, m] of [[1.02, 0.045, C.brass], [0.5, 0.02, C.brass], [2.42, 0.06, C.dkmint]]) c.ring(rad, t, 0, y, 0, m, { rx: Math.PI / 2, metal: 0.8, rough: 0.3, seg: 48 });
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2;
      c.bar([Math.cos(a) * rad, 0, Math.sin(a) * rad], [Math.cos(a) * rad, 2.42, Math.sin(a) * rad], 0.022, C.brass, { metal: 0.9, rough: 0.3 });
    }
    for (let i = 0; i < 24; i++) {
      const a = i / 24 * Math.PI * 2;
      c.bar([Math.cos(a) * rad, 0, Math.sin(a) * rad], [Math.cos(a) * rad, 0.5, Math.sin(a) * rad], 0.010, C.brass, { metal: 0.9, rough: 0.3, seg: 5 });
    }
    c.turn([[0.1, 0.3], [rad * 0.75, 0.08], [rad + 0.1, -0.02], [rad + 0.14, 0], [rad * 0.8, 0.12], [0.3, 0.34], [0.1, 0.42]], 0, 2.42, 0, C.dkmint, { rough: 0.35, metal: 0.4, seg: 32 });
    c.cyl(0.13, 0.05, 0, 2.63, 0, C.brass, { metal: 0.9, rough: 0.3, seg: 24 });
    c.ball(0.085, 0, 2.60, 0, 0xffc070, { glow: 5 });
    // What it stands on when it isn't going anywhere, and the pots that hold it up when it is.
    for (let i = 0; i < 3; i++) {
      const a = i / 3 * Math.PI * 2 + 0.52, x = Math.cos(a), z = Math.sin(a);
      c.bar([x * 1.2, -0.16, z * 1.2], [x * 1.75, -FLOOR + 0.03, z * 1.75], 0.035, C.iron, { metal: 0.6 });
      c.cyl(0.13, 0.05, x * 1.75, -FLOOR, z * 1.75, C.iron, { metal: 0.6 });
      c.cyl(0.17, 0.26, x * 1.64, -0.12, z * 1.64, C.brass, { top: 0.10, metal: 0.8, rough: 0.35, seg: 18 });
    }
    all.add(c.build());
    const pane = new T.Mesh(new T.CircleGeometry(0.88, 40), new T.MeshStandardMaterial({ color: 0xbfe0d6, transparent: true, opacity: 0.10, roughness: 0.06, metalness: 0 }));
    pane.rotation.x = -Math.PI / 2;
    pane.position.y = -0.01;
    pane.renderOrder = 5;
    all.add(pane);
    const glow = new T.Mesh(new T.CylinderGeometry(0.10, 0.02, 0.5, 14, 1, true), new T.MeshBasicMaterial({ color: new T.Color(0.7, 1.7, 2.6), transparent: true, opacity: 0.5, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }));
    this.jets = [];
    for (let i = 0; i < 3; i++) {
      const a = i / 3 * Math.PI * 2 + 0.52, m = glow.clone();
      m.position.set(Math.cos(a) * 1.64, -0.36, Math.sin(a) * 1.64);
      m.renderOrder = 6;
      this.jets.push(m);
      all.add(m);
    }
    return all;
  }

  /** Metres above the datum. */
  get alt() {
    return len(this.p) - RAD;
  }

  /** Put it down somewhere, stopped. `land(d)` if there's any ground nearby. */
  put(p, land = null) {
    this.p = [...p];
    this.stop();
    this.high = this.over(land && this.alt < 60000 ? land(unit(this.p)) : 0);
    this.work = 0;
    this.lean?.set(0, 0, 0);
  }

  /** How high it is above ground that's `floor` high. From far enough up, that stops mattering. */
  over(floor) {
    return Math.max(0, this.alt - floor * clamp((60000 - this.alt) / 30000, 0, 1) - FLOOR);
  }

  stop() {
    this.n = [0, 0, 0];
    this.v = [0, 0, 0];
    this.speed = 0;
  }

  /**
   * One step. `wish` is where you're pushing, in the yard's directions; `land(d)` is how high the ground or
   * sea is that way; `room` is how far to the nearest thing that isn't the ground.
   */
  fly(dt, wish, land, room = Infinity) {
    const alt = this.alt, d = unit(this.p), floor = alt < 60000 ? land(d) : 0;
    let clear = alt - floor;
    // Mind what's coming up as well as what's underneath.
    if (alt < 30000 && this.speed > 5) {
      const ahead = add(this.p, this.v, 0.7);
      clear = Math.min(clear, Math.max(clear * 0.12, len(ahead) - RAD - land(unit(ahead))));
    }
    const k = 1 - Math.exp(-dt * 2.4), s = pace(Math.min(clear, room));
    this.n = add(this.n, add(wish, this.n, -1), k);
    this.v = mul(this.n, s);
    this.move(dt, land);
  }

  /** `rough`: never mind the ground, because whoever's driving already has. */
  move(dt, land, rough = false) {
    const was = this.p;
    let p = add(this.p, this.v, dt);
    const r = len(p), d = mul(p, 1 / r), lo = (r - RAD < 60000 && !rough ? land(d) : -1e5) + FLOOR, hi = CEILING;
    const alt = clamp(r - RAD, lo, hi);
    if (alt !== r - RAD) {
      p = mul(d, RAD + alt);
      // Lose whatever part of it was into the ground.
      const up = dot(this.n, d);
      if ((up < 0 && alt === lo) || (up > 0 && alt === hi)) this.n = add(this.n, d, -up);
    }
    this.p = p;
    this.speed = len(add(p, was, -1)) / Math.max(dt, 1e-4);
    this.high = this.over(alt < 60000 ? (rough ? land(d) : lo - FLOOR) : 0);
  }

  /**
   * Drive itself to `to` (metres from the middle of the world). `near` is how far off the last thing it might
   * bump into is. Returns true once it's there.
   */
  drive(dt, to, land, near = Infinity) {
    const d = unit(this.p), t = unit(to), here = this.alt, goal = len(to) - RAD, a = new Anchor(d, Math.abs(d[2]) > 0.98 ? [0, 1, 0] : [0, 0, -1]);
    // From the exact far side every way is the right way, so go east.
    const [x, y] = dot(d, t) < -0.9999999 ? [Math.PI * RAD, 0] : a.to(t), across = Math.hypot(x, y), clear = Math.max(0, here - (here < 60000 ? land(d) : 0));
    const left = Math.hypot(across, goal - here), room = Math.min(clear, near);
    if (left < 0.04) {
      this.p = [...to];
      this.stop();
      return true;
    }
    this.wound = Math.min(1, (this.wound ?? 0) + dt / 3);
    // Up out of the way first if it's far; then along; then down a slope that gets gentler as it gets nearer.
    let want = goal + Math.min(1.8e6, across * 0.42);
    if (here < 20000 && across > 12) {
      // Over the hills, not through them.
      const near_ = Math.min(across, 40 + this.speed * 1.5), over_ = Math.min(45, across * 0.2);
      for (const m of [0, near_ * 0.4, near_]) want = Math.max(want, land(a.at(x / across * m, y / across * m)) + over_);
    }
    const rate = 0.72 * this.wound * (this.rate ?? 1);
    const gate = Math.min(room, left) * rate + Math.min(2.2, 0.15 + left * 0.9) * this.wound;
    const up = clamp((want - here) * 1.1, -gate, gate), over = Math.min(across * 1.1, gate * (here < goal + across * 0.05 ? 0.25 : 1.25));
    const v = across > 1e-6 ? add(add(mul(d, up), a.e, x / across * over), a.n, y / across * over) : mul(d, up);
    const s = pace(room);
    this.n = add(this.n, add(mul(v, 1 / s), this.n, -1), 1 - Math.exp(-dt * 5));
    this.v = mul(this.n, s);
    // The last arm's length goes exactly.
    if (left < 2) this.v = add(mul(this.v, left / 2), mul(add(to, this.p, -1), 1.4), 1 - left / 2);
    this.move(dt, land, true);
    return false;
  }

  /** The bits that show it's trying. */
  show(dt, frame, work) {
    this.g.position.copy(frame.in(this.p));
    const w = frame.unturn(this.n);
    this.lean ??= new T.Vector3();
    this.lean.lerp(w, Math.min(1, dt * 3));
    this.g.rotation.set(-this.lean.z * -0.05, 0, -this.lean.x * 0.05);
    this.work = (this.work ?? 0) + (work - (this.work ?? 0)) * Math.min(1, dt * 3);
    this.jets.forEach((m, i) => {
      m.visible = this.work > 0.02;
      m.scale.set(1, (0.6 + 0.8 * this.work) * (1 + 0.12 * Math.sin(performance.now() * 0.05 + i * 2)), 1);
    });
  }
}

/** Metres, said the way you'd say them. */
export function far(m) {
  const a = Math.abs(m);
  if (a < 950) return `${Math.round(a < 20 ? a : a / 5) * (a < 20 ? 1 : 5)} m`;
  if (a < 9950) return `${(a / 1000).toFixed(1)} km`;
  const k = Math.round(a / 1000);
  return `${k.toLocaleString('en-GB')} km`;
}
export function fast(v) {
  if (v < 280) return `${Math.round(v * 3.6)} km/h`;
  if (v < 9950) return `${(v / 1000).toFixed(1)} km/s`;
  return `${Math.round(v / 1000).toLocaleString('en-GB')} km/s`;
}
