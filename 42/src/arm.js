// The long arm: two girders and a hoop, hung from the top of the arch, for when a world wants doing by hand.
// It's about two thousand kilometres to the elbow. It isn't quick, and it isn't meant to be.
import * as T from '../vendor/three.js';
import { FAR, lit } from './gfx.js';
import { C, Kit } from './kit.js';
import { PY, R, U } from './layout.js';
import { points } from './points.js';

const L = 200, UP = new T.Vector3(0, 1, 0), MID = new T.Vector3(0, PY, 0), SHOULDER = new T.Vector3(0, PY + 356, 0);
const TINTS = [0xffb040, 0x40b8ff, 0x8fe070, 0xff5a30];

/** A girder standing on the origin, `L` high, thinner at the far end. */
function boom(w0, w1, n, color) {
  const k = new Kit(), o = { square: true, rough: 0.55, metal: 0.4 }, lamps = [];
  const at = (i, a, b) => {
    const w = w0 + (w1 - w0) * i / n;
    return [a * w, L * i / n, b * w];
  };
  const C4 = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (let i = 0; i < n; i++) {
    C4.forEach(([a, b], j) => {
      const [c, d] = C4[(j + 1) % 4];
      k.bar(at(i, a, b), at(i + 1, a, b), w0 * 0.17, color, o);
      k.bar(at(i, a, b), at(i, c, d), w0 * 0.10, color, { ...o, dark: 0.8 });
      k.bar(at(i, a, b), at(i + 1, c, d), w0 * 0.08, color, { ...o, dark: 0.8 });
    });
    if (i % 2) lamps.push([...at(i, 1.1, 1.1), 0.8, 1, 0.72, 0.36], [...at(i, -1.1, 1.1), 0.8, 1, 0.72, 0.36]);
  }
  const g = k.build({ cast: false, receive: false, mats: FAR });
  g.add(points(lamps));
  return g;
}

export class Arm {
  constructor(environment, key, fill) {
    this.scene = new T.Scene();
    this.scene.environment = environment;
    this.scene.environmentIntensity = 0.5;
    this.scene.add(key.clone(), fill.clone());
    this.g = new T.Group();
    this.scene.add(this.g);
    this.a = boom(6.5, 4.4, 12, C.red);
    this.b = boom(4.4, 2, 14, C.red);
    const joint = (r, color) => {
      const k = new Kit();
      k.cyl(r, r * 2.6, 0, 0, -r * 1.3, C.dkmint, { lie: 'z', rough: 0.4, metal: 0.6, seg: 30 });
      k.cyl(r * 0.62, r * 3, 0, 0, -r * 1.5, color, { lie: 'z', rough: 0.3, metal: 0.9, seg: 24 });
      return k.build({ cast: false, receive: false, mats: FAR });
    };
    this.elbow = joint(8.5, C.brass);
    this.shoulder = joint(12, C.brass);
    this.shoulder.position.copy(SHOULDER);
    // The hoop, one unit across half of it, and three legs up to the wrist.
    const h = new Kit(), o = { metal: 0.85, rough: 0.35 }, lamps = [];
    h.ring(1, 0.034, 0, 0, 0, C.brass, { rx: Math.PI / 2, seg: 64, ...o });
    h.ring(1.09, 0.016, 0, 0.05, 0, C.dkmint, { rx: Math.PI / 2, seg: 64, ...o });
    for (let i = 0; i < 3; i++) {
      const a = i * 2.0944 + 0.5, x = Math.cos(a), z = Math.sin(a);
      h.bar([x, 0, z], [x * 0.72, 0.62, z * 0.72], 0.026, C.brass, o).bar([x * 0.72, 0.62, z * 0.72], [0, 1.06, 0], 0.026, C.brass, o);
      h.ball(0.06, x, 0, z, C.dkmint, { seg: 12, ...o });
    }
    h.ball(0.13, 0, 1.06, 0, C.brass, { seg: 18, ...o });
    this.hoop = h.build({ cast: false, receive: false, mats: FAR });
    for (let i = 0; i < 36; i++) lamps.push([Math.cos(i * Math.PI / 18) * 1.05, 0.02, Math.sin(i * Math.PI / 18) * 1.05, 0.3, 1, 0.8, 0.5]);
    this.bulbs = points(lamps);
    this.hoop.add(this.bulbs);
    // Whatever's on its way down.
    this.rock = new T.Group();
    const hot = lit({ uniforms: {}, fragment: 'void main() { vec3 v = normalize(cameraPosition - vWorld); float f = max(dot(vN, v), 0.); col = vec4(mix(vec3(6., 1.6, .3), vec3(14., 10., 6.), f * f), 1.); }' });
    const tail = lit({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, fragment: 'void main() { vec3 v = normalize(cameraPosition - vWorld); col = vec4(vec3(7., 2.6, .7) * pow(abs(dot(vN, v)), 1.6) * pow(1. - vUv.y, 2.2), 1.); }' });
    this.ball = new T.Mesh(new T.IcosahedronGeometry(1, 3), hot);
    this.tail = new T.Mesh(new T.CylinderGeometry(0.12, 1, 1, 24, 8, true), tail);
    this.tail.position.y = 0.5;
    const t = new T.Group();
    t.add(this.tail);
    this.streak = t;
    this.rock.add(this.ball, t);
    this.rock.visible = false;
    this.g.add(this.a, this.b, this.elbow, this.shoulder, this.hoop, this.rock);
    this.n = new T.Vector3(0, 0.9, 0.43).normalize();
    this.out = 0;
    this.lift = 10;
    this.w = 8;
    this.on = false;
  }

  get visible() {
    return this.on || this.out > 0.001 || this.rock.visible;
  }

  /** `spot` is the direction it's reaching for, `r` half the width of the brush in metres, `work` how hard, `kind` which tool. */
  update(dt, spot, r, work, kind, falling) {
    const go = (a, b, k) => a + (b - a) * (1 - Math.exp(-dt * k)), v = (this.v ??= { e: new T.Vector3(), w: new T.Vector3(), q: new T.Vector3(), d: new T.Vector3() });
    this.out = go(this.out, this.on ? 1 : 0, 1.6);
    if (!this.on && this.out < 0.002) this.out = 0;
    if (spot) this.n.lerp(v.q.set(...spot), 1 - Math.exp(-dt * 9)).normalize();
    this.w = go(this.w, Math.max(1.2, r / U), 7);
    const w = this.w, press = kind === 0 ? 1.5 + 5 * work : 5 - 4.4 * work;
    this.lift = go(this.lift, press + (1 - this.out) * 150, 5);
    // The hoop lies flat on the ground, which at this size means it lies on the ball a little inside its own rim.
    const flat = Math.sqrt(Math.max(R * R - w * w, 1));
    this.hoop.position.copy(MID).addScaledVector(this.n, flat + this.lift);
    this.hoop.quaternion.setFromUnitVectors(UP, this.n);
    this.hoop.scale.setScalar(w);
    v.w.copy(MID).addScaledVector(this.n, flat + this.lift + w * 1.06);
    // Folded up under the arch when it isn't wanted.
    v.e.copy(this.n).lerp(UP, 0.42).normalize().multiplyScalar(R + 128 + (1 - this.out) * 60).add(MID);
    this.span(this.a, SHOULDER, v.e);
    this.span(this.b, v.e, v.w);
    this.elbow.position.copy(v.e);
    this.hoop.visible = this.a.visible = this.b.visible = this.elbow.visible = this.shoulder.visible = this.out > 0;
    const f = falling?.find((q) => q.t < 1);
    this.rock.visible = !!f;
    if (f) {
      const n = v.q.set(...f.d), s = Math.max(0.9, f.r / U * 0.16), h = (1 - f.t) ** 1.15 * 190;
      this.rock.position.copy(MID).addScaledVector(n, R + h);
      this.rock.quaternion.setFromUnitVectors(UP, n);
      this.ball.scale.setScalar(s);
      this.streak.scale.set(s, 26 + 60 * f.t, s);
    }
    void TINTS;
  }

  span(m, a, b) {
    const d = this.v.d.subVectors(b, a), l = d.length();
    m.position.copy(a);
    m.quaternion.setFromUnitVectors(UP, d.multiplyScalar(1 / l));
    m.scale.set(1, l / L, 1);
  }
}
