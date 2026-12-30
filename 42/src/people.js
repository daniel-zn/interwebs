// The staff. Each is a few turned shapes with a large nose, and a head, brows, lids, jaw and arms that move.
import * as T from '../vendor/three.js';
import { rng } from './gfx.js';
import { C, Kit } from './kit.js';

// height and width in metres; everything else is a colour or a habit.
const LOOKS = {
  dunnock: { h: 1.72, w: 0.36, skin: 0xb98a6a, coat: 0x4d3b2c, trim: C.yellow, legs: 0x2f3438, nose: [0.075, 0.06, 0.1], hat: 'cap', hatc: 0x6a5a3a, hair: 0x8d8478, tash: true, prop: 'clip' },
  twite: { h: 1.02, w: 0.3, skin: 0xd98f66, coat: 0x9a3a26, trim: C.cream, legs: 0x4a4038, nose: [0.05, 0.05, 0.075], hat: 'peak', hatc: 0xe6dcc0, hair: 0x5a2a1a, loud: true },
  smew: { h: 2.05, w: 0.27, skin: 0x8fa9b0, coat: 0xe2a624, trim: 0xc88a18, legs: 0x26343a, nose: [0.045, 0.05, 0.16], hat: 'sou', hatc: 0xe2a624, hair: 0x5d7480 },
  knot: { h: 1.5, w: 0.4, skin: 0xf0c08a, coat: 0xf0cf6a, trim: 0xffffff, legs: 0x7a6a4a, nose: [0.075, 0.07, 0.07], hat: 'sun', hatc: 0xf3d98a, hair: 0xd8a040, brow: 0.35 },
  ruff: { h: 1.62, w: 0.34, skin: 0x9a96a8, coat: 0x4b5a6e, trim: 0x2c3646, legs: 0x23282f, nose: [0.06, 0.075, 0.1], hat: 'none', hatc: 0, hair: 0x3a4250, brow: -0.4, brolly: true },
  pipit: { h: 1.56, w: 0.33, skin: 0x8aa06a, coat: 0x5a7a46, trim: 0xc9b487, legs: 0x5a4a34, nose: [0.06, 0.055, 0.09], hat: 'pot', hatc: 0xa4532f, hair: 0x3f7a35 },
  whinchat: { h: 1.78, w: 0.25, skin: 0x6a6f9a, coat: 0x1d2140, trim: 0x9fb0e0, legs: 0x14162a, nose: [0.04, 0.05, 0.12], hat: 'night', hatc: 0x2b3060, hair: 0xcfd6ee, dim: true },
  stint: { h: 1.6, w: 0.32, skin: 0xc78a72, coat: 0x7d2b1c, trim: C.brass, legs: 0x3a3a3e, nose: [0.065, 0.06, 0.08], hat: 'none', hatc: 0, hair: 0xc9c0b0, wild: true },
  dotterel: { h: 1.66, w: 0.29, skin: 0xa8a27a, coat: 0x2c4a44, trim: C.cream, legs: 0x20262a, nose: [0.045, 0.045, 0.13], hat: 'visor', hatc: 0x3f8a5a, hair: 0x6a6048 },
  siskin: { h: 1.2, w: 0.25, skin: 0xd8b08a, coat: 0xe6dcc0, trim: C.red, legs: 0x4a5a66, nose: [0.045, 0.045, 0.06], hat: 'bun', hatc: 0xb8773a, hair: 0xa8552a },
  niece: { h: 1.66, w: 0.33, skin: 0xb5764e, coat: 0x2a5a50, trim: C.brass, legs: 0x1c2a28, nose: [0.05, 0.055, 0.09], hat: 'top', hatc: 0x1b2f2b, hair: 0xe8e2d4, medal: true },
};

const part = (parent, x, y, z, fn) => {
  const g = new T.Group(), k = new Kit();
  g.position.set(x, y, z);
  if (fn) {
    fn(k);
    g.add(k.build());
  }
  parent.add(g);
  return g;
};

export class Person {
  constructor(id) {
    const L = LOOKS[id], s = L.h / 1.7, w = L.w;
    this.id = id;
    this.g = new T.Group();
    this.t = Math.random() * 10;
    this.talk = 0;
    this.mouth = 0;
    this.hatUp = 0;
    this.wave = 0;
    this.look = null; // world point to look at
    this.turnTo = null; // yaw to stand at
    this.yaw = 0;
    const r = rng(id.length * 31 + id.charCodeAt(0));
    const legH = 0.62 * s, bodyH = 0.62 * s, headY = legH + bodyH + 0.16 * s, hr = 0.165 * (0.75 + s * 0.25);
    this.headY = headY;
    const cloth = { rough: 0.92 };

    this.body = part(this.g, 0, 0, 0, (k) => {
      for (const sx of [-1, 1]) {
        k.cyl(0.085 * s, legH, sx * w * 0.36, 0.05, 0, L.legs, { ...cloth, top: 0.1 * s, seg: 12, shade: 0.4 });
        k.ball(0.11, sx * w * 0.36, 0.06, 0.06, 0x2a201a, { s: [0.85, 0.62, 1.45], rough: 0.45, seg: 14 });
      }
      // The coat, in one turn of the lathe, with a hem, a belt and a collar.
      const y = legH * 0.72, H = bodyH + legH * 0.28;
      k.turn([[0, H * 0.02], [w * 1.02, 0], [w * 1.05, 0.03], [w * 0.98, H * 0.2], [w * 0.92, H * 0.42], [w * 0.98, H * 0.6], [w * 0.95, H * 0.78], [w * 0.66, H * 0.94], [w * 0.36, H * 1.02], [0, H * 1.03]], 0, y, 0, L.coat, { ...cloth, seg: 26, s: [1, 1, 0.80], shade: 0.35 });
      k.ring(w * 0.945, 0.028, 0, y + H * 0.42, 0, L.trim === C.brass ? C.dkwood : L.trim, { rx: Math.PI / 2, s: [1, 0.80, 1.6], rough: 0.6, seg: 28 });
      k.box(0.075, 0.06, 0.03, 0, y + H * 0.42 - 0.03, w * 0.77, C.brass, { metal: 0.9, rough: 0.3 });
      k.box(0.016, H * 0.86, 0.012, 0.0, y + H * 0.05, w * 0.795, L.coat, { dark: 0.45, rx: 0, bevel: 0 });
      for (let i = 0; i < 3; i++) k.ball(0.019, 0.045, y + H * (0.55 + i * 0.12), w * (0.785 - i * 0.05), C.brass, { metal: 0.9, rough: 0.3, seg: 8 });
      k.ring(w * 0.4, 0.045, 0, y + H * 1.0, 0, L.trim, { rx: Math.PI / 2, s: [1, 0.85, 0.9], ...cloth, seg: 24 });
      k.cyl(hr * 0.5, 0.14 * s, 0, y + H * 0.98, 0, L.skin, { rough: 0.7, seg: 12 });
      if (L.medal) {
        k.box(0.05, 0.09, 0.012, -w * 0.45, y + H * 0.66, w * 0.70, C.red, { bevel: 0 });
        k.cyl(0.035, 0.014, -w * 0.45, y + H * 0.63, w * 0.72, C.brass, { lie: 'z', metal: 0.95, rough: 0.2 });
      }
      k.box(0.1, 0.11, 0.02, w * 0.5, y + H * 0.2, w * 0.70, L.coat, { dark: 0.75, ...cloth });
    });

    this.neck = part(this.g, 0, headY, 0);
    this.head = part(this.neck, 0, 0, 0, (k) => {
      k.ball(hr, 0, hr * 0.85, 0, L.skin, { s: [0.95, 1.08, 0.94], rough: 0.68, seg: 28 });
      k.ball(hr * 0.72, 0, hr * 0.38, hr * 0.16, L.skin, { s: [1.05, 0.75, 1], rough: 0.68, seg: 22 });
      for (const sx of [-1, 1]) {
        k.ball(hr * 0.22, sx * hr * 0.98, hr * 0.82, -hr * 0.05, L.skin, { s: [0.45, 1, 0.8], rough: 0.7, seg: 12, dark: 0.92 });
        k.ball(hr * 0.24, sx * hr * 0.5, hr * 0.60, hr * 0.68, L.skin, { s: [1, 0.8, 0.6], rough: 0.7, seg: 12, dark: 1.04 });
      }
      k.ball(1, 0, hr * 0.78, hr * 0.95, L.skin, { s: L.nose, rough: 0.55, seg: 18, dark: 0.90 });
      // Hair.
      if (L.wild) for (let i = 0; i < 22; i++) {
        const a = r() * 6.28, e = 0.35 + r() * 1.1;
        k.add(new T.ConeGeometry(0.035, 0.2 + r() * 0.12, 6), Math.cos(a) * Math.cos(e) * hr * 1.05, hr * 0.95 + Math.sin(e) * hr * 1.05, Math.sin(a) * Math.cos(e) * hr * 1.05 - 0.02, L.hair, { rx: Math.sin(a) * (1.57 - e), rz: -Math.cos(a) * (1.57 - e), rough: 1 });
      }
      else if (L.hat !== 'pot') {
        k.ball(hr * 1.05, 0, hr * 0.92, -hr * 0.13, L.hair, { s: [0.98, 1.04, 0.94], rough: 1, seg: 20 });
        for (const sx of [-1, 1]) k.ball(hr * 0.34, sx * hr * 0.86, hr * 0.66, -hr * 0.2, L.hair, { rough: 1, seg: 12 });
      }
      if (id === 'niece') for (let i = 0; i < 5; i++) k.ball(hr * (0.42 - i * 0.03), Math.sin(i * 2.1) * 0.02, hr * (0.9 - i * 0.36), -hr * 0.95 - i * 0.012, L.hair, { rough: 1, seg: 14 });
      if (L.tash) for (const sx of [-1, 1]) k.ball(0.06, sx * 0.05, hr * 0.42, hr * 0.98, L.hair, { s: [1.25, 0.55, 0.6], rz: sx * -0.35, rough: 1, seg: 12 });
      if (id === 'dotterel') for (const sx of [-1, 1]) k.ring(0.045, 0.006, sx * hr * 0.40, hr * 0.98, hr * 0.99, C.brass, { metal: 0.9, rough: 0.3, seg: 20, sides: 6 });
    });
    // Eyes, lids, brows.
    this.eyes = [-1, 1].map((sx) => {
      const e = part(this.head, sx * hr * 0.40, hr * 0.98, hr * 0.76, (k) => k.ball(hr * 0.215, 0, 0, 0, 0xf4efe2, { rough: 0.12, seg: 16 }));
      const p = part(e, 0, 0, 0, (k) => k.ball(hr * 0.12, 0, 0, hr * 0.135, 0x120d0b, { rough: 0.05, seg: 12 }).ball(hr * 0.028, hr * 0.05, hr * 0.05, hr * 0.245, 0xffffff, { glow: 0.8, seg: 6 }));
      const lid = part(e, 0, 0, 0, (k) => k.add(new T.SphereGeometry(hr * 0.24, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), 0, 0, 0, L.skin, { rough: 0.7, dark: 0.85 }));
      const brow = part(this.head, sx * hr * 0.42, hr * 1.30, hr * 0.90, (k) => k.ball(hr * 0.21, 0, 0, 0, L.wild || L.tash ? L.hair : L.hair, { s: [1.15, 0.3, 0.4], rough: 1, seg: 10 }));
      brow.rotation.z = sx * (L.brow ?? 0.05);
      return { e, p, lid, brow, sx };
    });
    this.restBrow = L.brow ?? 0.05;
    this.jaw = part(this.head, 0, hr * 0.28, hr * 0.80, (k) => k.ball(hr * 0.3, 0, 0, 0, 0x3a1512, { s: [1.05, 0.32, 0.45], rough: 0.4, seg: 14 }));

    // Whatever's on top comes off for occasions.
    this.hat = part(this.head, 0, hr * 1.35, 0, (k) => {
      const c = L.hatc;
      if (L.hat === 'cap') k.ball(hr * 1.16, 0, hr * 0.12, -hr * 0.05, c, { s: [1, 0.48, 1.08], rough: 1 }).ball(hr * 0.8, 0, -hr * 0.02, hr * 0.85, c, { s: [0.95, 0.14, 0.75], rough: 1, dark: 0.8 });
      if (L.hat === 'peak') k.turn([[0, 0.24], [0.05, 0.2], [hr * 0.9, 0.02], [hr * 1.08, -0.02], [hr * 0.95, -0.01]], 0, 0, 0, c, { rough: 0.9 }).ball(0.05, 0, 0.25, 0, 0xffffff, { rough: 1 });
      if (L.hat === 'sou') k.turn([[0, 0.12], [hr * 0.7, 0.09], [hr * 1.0, -0.01], [hr * 1.75, -0.1], [hr * 1.72, -0.11], [hr, -0.03]], 0, 0.02, -0.02, c, { rough: 0.3, rx: -0.14 });
      if (L.hat === 'sun') k.turn([[0, 0.13], [hr * 0.75, 0.11], [hr * 0.98, 0], [hr * 2.1, -0.035], [hr * 2.1, -0.045], [hr * 0.9, -0.02]], 0, 0, 0, c, { rough: 1, seg: 32 }).ring(hr * 0.98, 0.018, 0, 0.015, 0, C.red, { rx: Math.PI / 2 });
      if (L.hat === 'pot') {
        k.turn([[0, -0.03], [hr * 1.05, -0.03], [hr * 1.18, 0.16], [hr * 1.28, 0.16], [hr * 1.28, 0.21], [hr * 1.1, 0.21], [hr * 1.05, 0.17], [0, 0.17]], 0, 0, 0, c, { rough: 0.9 });
        for (let i = 0; i < 12; i++) k.add(new T.ConeGeometry(0.032, 0.26 + r() * 0.16, 5), (r() - 0.5) * 0.2, 0.3, (r() - 0.5) * 0.2, i % 3 ? L.hair : 0x86a83e, { rx: (r() - 0.5) * 1.1, rz: (r() - 0.5) * 1.1, rough: 0.8 });
        k.ball(0.04, 0.07, 0.42, 0.06, 0xe8c04a, { rough: 0.7 });
      }
      if (L.hat === 'night') k.turn([[hr * 1.1, -0.03], [hr * 1.12, 0.03], [hr * 0.8, 0.16], [hr * 0.35, 0.32], [0, 0.4]], 0, 0, 0, c, { rough: 1 }).ball(0.045, 0, 0.4, 0, L.trim, { rough: 1, glow: 0.4 }).ring(hr * 1.1, 0.025, 0, 0, 0, L.trim, { rx: Math.PI / 2 });
      if (L.hat === 'visor') k.ring(hr * 1.03, 0.02, 0, -0.03, 0, c, { rx: Math.PI / 2 }).ball(hr * 0.95, 0, -0.03, hr * 0.8, c, { s: [1, 0.08, 0.8], rough: 0.25 });
      if (L.hat === 'bun') k.ball(hr * 0.62, 0, 0.09, -0.02, L.hair, { rough: 1 }).ring(hr * 0.5, 0.02, 0, 0.02, -0.02, C.red, { rx: Math.PI / 2 });
      if (L.hat === 'top') k.turn([[0, 0.29], [hr * 1.02, 0.29], [hr * 0.93, 0.02], [hr * 1.6, 0], [hr * 1.62, 0.015], [hr * 1.55, -0.01], [hr * 0.9, -0.01]], 0, 0, 0, c, { rough: 0.5, seg: 30 }).ring(hr * 0.945, 0.022, 0, 0.045, 0, L.trim, { rx: Math.PI / 2, metal: 0.8, rough: 0.35 });
    });
    this.hatRest = this.hat.position.clone();
    this.hasHat = !['none', 'bun'].includes(L.hat);

    // Arms: a shoulder, an elbow and a mitt.
    const armL = 0.27 * s;
    this.arms = [-1, 1].map((sx) => {
      const sh = part(this.g, sx * w * 0.86, legH + bodyH * 0.90, 0, (k) => k.ball(0.082 * s, 0, 0, 0, L.coat, { ...cloth, seg: 14 }).cyl(0.062 * s, armL, 0, -armL, 0, L.coat, { ...cloth, top: 0.076 * s, seg: 12 }));
      const el = part(sh, 0, -armL, 0, (k) => {
        k.ball(0.064 * s, 0, 0, 0, L.coat, { ...cloth, seg: 12 }).cyl(0.056 * s, armL * 0.85, 0, -armL * 0.85, 0, L.coat, { ...cloth, seg: 12 });
        k.cyl(0.066 * s, 0.05, 0, -armL * 0.9, 0, L.trim, { ...cloth, seg: 12 });
        k.ball(0.066 * s, 0, -armL * 1.06, 0.012, L.skin, { s: [0.8, 1.1, 1], rough: 0.7, seg: 14 }).ball(0.028 * s, sx * -0.045 * s, -armL * 1.0, 0.035, L.skin, { s: [0.9, 1.5, 0.9], rough: 0.7, seg: 10 });
        if (L.prop === 'clip' && sx > 0) k.box(0.24, 0.02, 0.32, -0.06, -armL * 1.14, 0.1, C.dkwood, { bevel: 0.005 }).box(0.21, 0.012, 0.28, -0.06, -armL * 1.14 + 0.02, 0.09, C.paper, { bevel: 0 });
        if (L.brolly && sx < 0) k.cyl(0.016, 0.95, 0.02, -armL * 1.1 - 0.85, 0.05, C.dkwood).turn([[0, 0.7], [0.05, 0.5], [0.035, 0], [0, -0.02]], 0.02, -armL * 1.1 - 0.75, 0.05, 0x14161c, { rough: 0.8, seg: 10 });
      });
      return { sh, el, sx };
    });
    const blob = new T.Mesh(new T.CircleGeometry(w * 1.9, 24), Person.shade ??= new T.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
      vertexShader: 'varying vec2 u; void main() { u = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'varying vec2 u; void main() { float r = length(u); gl_FragColor = vec4(0., 0., 0., .62 * smoothstep(1., .15, r)); }',
    }));
    blob.rotation.x = -Math.PI / 2;
    blob.position.y = 0.02;
    this.blob = blob;
    this.g.add(blob);
    this.loud = !!L.loud;
  }

  /** Put them somewhere, facing a way. */
  stand(x, y, z, yaw) {
    this.g.position.set(x, y, z);
    this.yaw = this.turnTo = yaw;
    this.g.rotation.set(0, yaw, 0);
    return this;
  }

  update(dt, eye) {
    this.t += dt;
    const t = this.t, on = Math.min(1, this.talk);
    this.mouth += ((on ? 0.25 + 0.75 * Math.abs(Math.sin(t * 11.3) * Math.sin(t * 7.1 + 1)) : 0) - this.mouth) * Math.min(1, dt * 22);
    this.jaw.scale.set(1 - this.mouth * 0.18, 0.28 + this.mouth * (this.loud ? 3.4 : 2.3), 1);
    // Breathing, shifting from foot to foot.
    this.body.scale.y = 1 + Math.sin(t * 1.7) * 0.006;
    this.neck.position.y = this.headY + Math.sin(t * 1.7) * 0.006 + on * Math.abs(Math.sin(t * 5.2)) * 0.012;
    if (this.free !== true) this.g.rotation.z = Math.sin(t * 0.6) * 0.012;
    // Look at whoever's nearest, with the eyes first, then the head, then everything.
    const p = this.g.position, ex = eye.x - p.x, ez = eye.z - p.z, d = Math.hypot(ex, ez);
    let want = 0, tip = 0;
    if (d < 9 && !this.gaze) {
      want = Math.atan2(ex, ez) - this.yaw;
      tip = Math.atan2(eye.y - (p.y + this.headY + 0.15), d);
    } else if (this.gaze) {
      want = Math.atan2(this.gaze.x - p.x, this.gaze.z - p.z) - this.yaw;
      tip = Math.atan2(this.gaze.y - p.y - this.headY, Math.hypot(this.gaze.x - p.x, this.gaze.z - p.z));
    } else {
      want = Math.sin(t * 0.23) * 0.7;
      tip = Math.sin(t * 0.31) * 0.12;
    }
    want = Math.atan2(Math.sin(want), Math.cos(want));
    if (this.turns !== false && Math.abs(want) > 0.85 && (d < 5 || this.gaze)) this.yaw += Math.sign(want) * dt * 1.8;
    this.g.rotation.y = this.yaw;
    const k = Math.min(1, dt * 5), cl = (v, m) => Math.max(-m, Math.min(m, v));
    this.neck.rotation.y += (cl(want, 0.95) - this.neck.rotation.y) * k;
    this.neck.rotation.x += (cl(-tip, 0.55) - this.neck.rotation.x) * k;
    this.neck.rotation.z = Math.sin(t * 0.9) * 0.03 + on * Math.sin(t * 3.1) * 0.05;
    const blink = (t * 0.31) % 1 < 0.035 || (t * 0.173) % 1 < 0.015 ? 1 : 0;
    for (const e of this.eyes) {
      e.p.rotation.y = cl(want - this.neck.rotation.y, 0.45) + e.sx * -0.04;
      e.p.rotation.x = cl(-tip - this.neck.rotation.x, 0.4);
      e.lid.rotation.x += ((blink ? 1.25 : -0.42) - e.lid.rotation.x) * Math.min(1, dt * 26);
      e.brow.rotation.z = e.sx * (this.restBrow + on * Math.sin(t * 2.3) * 0.12);
      e.brow.position.y += ((e.y0 ??= e.brow.position.y) + on * 0.012 * (1 + Math.sin(t * 2.9)) - e.brow.position.y) * k;
    }
    // Hands: at rest, talking, holding a hat up, or waving.
    for (const a of this.arms) {
      let rx = -0.08 + Math.sin(t * 0.8 + a.sx) * 0.03, rz = a.sx * 0.16, ex2 = -0.35;
      if (on) {
        rx = -0.45 - 0.25 * Math.sin(t * 2.4 + a.sx * 1.2);
        ex2 = -1.0 - 0.4 * Math.sin(t * 3.3 + a.sx);
        rz = a.sx * (0.22 + 0.1 * Math.sin(t * 1.9));
      }
      if (a.sx > 0 && this.hatUp > 0) {
        rx += (-2.75 - rx) * this.hatUp;
        ex2 += (-0.25 - ex2) * this.hatUp;
      }
      if (a.sx < 0 && this.wave > 0) {
        rx += (-2.7 - rx) * this.wave;
        rz += (-0.5 + Math.sin(t * 7) * 0.35 - rz) * this.wave;
        ex2 += (-0.35 - ex2) * this.wave;
      }
      a.sh.rotation.x += (rx - a.sh.rotation.x) * Math.min(1, dt * 7);
      a.sh.rotation.z += (rz - a.sh.rotation.z) * Math.min(1, dt * 7);
      a.el.rotation.x += (ex2 - a.el.rotation.x) * Math.min(1, dt * 7);
    }
    if (this.hasHat) {
      const u = this.hatUp;
      this.hat.position.set(this.hatRest.x + u * 0.30, this.hatRest.y + u * 0.42, this.hatRest.z + u * 0.1);
      this.hat.rotation.z = -u * 0.35;
    }
  }
}
export const CREW = Object.keys(LOOKS);
