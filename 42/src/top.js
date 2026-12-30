// The landing place: a patch of the new world, levelled off a little, with whatever Pipit put in and three
// things the fitters put down. The ground itself belongs to the planet; this says what shape it is here.
import * as T from '../vendor/three.js';
import { AIR, HAZE } from './glsl.js';
import { MATS, TEX, rng } from './gfx.js';
import { C, Kit } from './kit.js';
import { HILL, LANDING, POST, TARN, TARN_LEVEL, bumps, noise, topFree } from './layout.js';
import { LIGHT, halfFloat } from './planet.js';
import { DYES, SHELLS } from './state.js';

const Y = bumps, clip = (x) => Math.min(1, Math.max(0, x));

export class Top {
  constructor(scene, planet, meadow, sheet) {
    this.g = new T.Group();
    this.g.visible = false;
    scene.add(this.g);
    this.planet = planet;
    this.meadow = meadow;
    this.things = [];
    this.built = false;
    this.sheet = sheet;
    // The words have to be on the sheet before it's sent to the card.
    this.uvTicket = sheet.paper(['# DISPLAY MODEL', 'Tree not included', 'with hill.'], 220, 110, { px: 18, bg: '#f0e2a8' });
    this.uvChalk = sheet.enamel('WORLD Nº 42\nKEEP OFF THE GRASS\nUNTIL IT KNOWS YOU', 300, 150, { bg: '#24502c', scale: 0.7 });
    this.level();
  }

  /** Tell the planet about the bumps: how high, which way they face, and what grows on them. */
  level() {
    const P = this.planet, N = 256, W = 192, h = P.siteMap.image.data, t = P.siteTone.image.data;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      // The planet counts north, and everything in here counts south.
      const x = (i / (N - 1) - 0.5) * W, z = -(j / (N - 1) - 0.5) * W, q = (j * N + i) * 4, e = 0.4, b = bumps(x, z);
      h[q] = b;
      const x2 = ((i + 0.5) / N - 0.5) * W, z2 = -((j + 0.5) / N - 0.5) * W, b2 = bumps(x2, z2);
      t[q] = halfFloat((bumps(x2 + e, z2) - bumps(x2 - e, z2)) / (2 * e));
      t[q + 1] = halfFloat((bumps(x2, z2 - e) - bumps(x2, z2 + e)) / (2 * e));
      const off = clip((Math.hypot(x2 - LANDING.x, z2 - LANDING.z) - 2.4) / 1.6);
      t[q + 2] = halfFloat(clip((b2 - TARN_LEVEL - 0.2) / 0.5) * (0.35 + 0.65 * off));
      t[q + 3] = halfFloat(clip(1 - (b2 - TARN_LEVEL) / 0.45));
    }
    P.siteMap.needsUpdate = P.siteTone.needsUpdate = true;
    P.bump = (x, y) => (Math.max(Math.abs(x), Math.abs(y)) < 96 ? bumps(x, -y) : 0);
  }

  free(x, z) {
    return topFree(x, z, this.things);
  }

  /** Take it all up again. */
  clear() {
    this.g.traverse((m) => m.geometry?.dispose());
    this.g.clear();
    this.g.visible = this.built = false;
    this.things = [];
    this.meadow.clear();
  }

  /** Put things on it, once it's known what colour everything is. */
  build(world) {
    if (this.built) return;
    this.built = true;
    const main = world.sown.length ? [0, 1, 2].map((i) => world.sown.filter((s) => s.shell === i).length) : [1, 0, 0];
    const first = main.indexOf(Math.max(...main)), dye = DYES[world.dye];
    this.first = first;
    const water = new T.Mesh(new T.CircleGeometry(TARN.r + 8, 48), new T.ShaderMaterial({
      glslVersion: T.GLSL3, transparent: true, uniforms: { ...AIR, uKeyDir: this.planet.u.uKeyDir, uKey: LIGHT.uKey, uA: { value: new T.Vector3(...dye.shallow) }, uB: { value: new T.Vector3(...dye.deep) }, uGrunge: { value: TEX.grunge }, uSkyHere: this.meadow.u.uSkyHere },
      vertexShader: 'varying vec3 vWorld; varying vec2 vQ; void main() { vQ = position.xy; vec4 w = modelMatrix * vec4(position, 1.); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `precision highp float; out vec4 col; varying vec3 vWorld; varying vec2 vQ; uniform vec3 uA, uB, uKeyDir, uKey, uSkyHere; uniform sampler2D uGrunge; ${HAZE}
        void main() { vec2 q = vQ; vec3 a = texture(uGrunge, q * .11 + uTime * .012).rgb + texture(uGrunge, q * .27 - uTime * .017).gbr - 1.;
          vec3 n = normalize(vec3(a.x * .10, 1., a.y * .10)), v = normalize(cameraPosition - vWorld), r = reflect(-v, n);
          float f = .02 + .98 * pow(1. - max(dot(n, v), 0.), 5.);
          vec3 sky = uSkyHere * mix(mix(vec3(2.2), vec3(7.5, 6.2, 4.6), smoothstep(.02, .20, uSkyHere.b)), vec3(2.4, 2.8, 3.3), smoothstep(.0, .6, r.y));
          vec3 c = mix((uB * 1.3 + uA * .18) * pow(min(dot(uSkyHere, vec3(1.4)), 1.), 1.4), sky, clamp(f + .02, 0., 1.)) + uKey * pow(max(dot(r, uKeyDir), 0.), 900.) * 9.;
          col = vec4(c, mix(.80, .99, f)); }`,
    }));
    water.rotation.x = -Math.PI / 2;
    water.position.set(TARN.x, TARN_LEVEL, TARN.z);
    water.renderOrder = 1;
    this.g.add(water);
    this.trees(first);
    this.left();
  }

  /** The planted ones. They're stood in the same way as all the others. */
  trees(first) {
    const r = rng(23), P = this.planet, up = P.siteH * P.u.uRaise.value, A = SHELLS[first].a, B = SHELLS[first].b, list = [];
    const add = (x, z, kind, size, tint) => list.push({ d: P.site.at(x, -z), h: up + Y(x, z), kind, size, turn: r() * 6.283, tint });
    add(-9, 13, first, 0.52, A.map((v, j) => (v + B[j]) * 0.5)); // the one with the ticket on it
    let n = 0;
    for (let i = 0; i < 1400 && n < 70; i++) {
      const a = r() * 6.283, d = 6 + Math.sqrt(r()) * 84, x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (bumps(x, z) < TARN_LEVEL + 0.5 || noise(x * 0.05 + 9, z * 0.05 + 2) < 0.42) continue;
      if (Math.hypot(x - LANDING.x, z - LANDING.z) < 9 || Math.hypot(x - HILL.x, z - HILL.z) < 10) continue;
      if (this.things.some((t) => Math.hypot(x - t.x, z - t.z) < 4.6)) continue;
      const s = 0.42 + r() ** 1.6 * 0.75, k = 0.2 + r() * 0.8;
      n++;
      this.things.push({ x, z, r: 0.32 * s });
      add(x, z, first, s, A.map((v, j) => v + (B[j] - v) * k));
    }
    for (let i = 0; i < 90; i++) {
      const a = r() * 6.283, d = 5 + Math.sqrt(r()) * 84, x = Math.cos(a) * d, z = Math.sin(a) * d, s = 0.10 + r() ** 3 * 0.85;
      if (Math.hypot(x - LANDING.x, z - LANDING.z) < 5) continue;
      add(x, z, 3, s, A.map((v, j) => (v + B[j]) * 0.5));
      if (s > 0.45) this.things.push({ x, z, r: s * 0.85 });
    }
    this.meadow.plant(list);
  }

  /** What the fitters left behind, and the sign. */
  left() {
    this.snags = {};
    const add = (id, x, z, fn, lift = 1) => {
      const k = new Kit(), g = new T.Group(), y = Y(x, z);
      fn(k);
      g.add(k.build());
      g.position.set(x, y, z);
      this.g.add(g);
      this.snags[id] = { g, p: new T.Vector3(x, y + lift, z) };
    };
    const first = { x: -9, z: 13 };
    add('ticket', first.x, first.z, (k) => {
      k.ring(0.15, 0.008, 0, 1.70, 0, C.paper, { rx: Math.PI / 2 - 0.2, seg: 16 });
    }, 1.45);
    const tk = new Kit();
    tk.panel(0.42, 0.21, 0, 1.45, 0.2, 0xffffff, { mat: 'sign', uvs: this.uvTicket, rough: 0.9, rz: 0.12 }).bar([0, 1.56, 0.19], [0, 1.72, 0.12], 0.004, C.paper);
    this.ticket = tk.build();
    this.ticket.rotation.y = Math.atan2(LANDING.x - first.x, LANDING.z - first.z);
    this.snags.ticket.g.add(this.ticket);
    this.things.push({ ...first, r: 0.25 });
    add('ladder', 22, 7, (k) => {
      k.at(0, 0, 0, [0.16, 0.7, 0], () => {
        for (const s of [-0.24, 0.24]) k.box(0.05, 4.4, 0.07, s, 0, 0, C.wood, { rough: 0.6 });
        for (let i = 0; i < 12; i++) k.bar([-0.24, 0.3 + i * 0.35, 0], [0.24, 0.3 + i * 0.35, 0], 0.022, C.wood);
      });
    }, 1.3);
    add('level', 6, -30, (k) => {
      k.add(blob(2), 0, 0.1, 0, 0x6f675c, { s: [0.8, 0.42, 0.6], rough: 0.95, shade: 0.3 });
      k.at(0, 0.51, 0, [0, 0.5, 0.0], () => {
        k.box(0.95, 0.09, 0.05, 0, 0, 0, C.yellow, { rough: 0.35, bevel: 0.01 });
        k.cyl(0.022, 0.14, 0, 0.055, 0.01, 0x9fe05a, { lie: 'x', glow: 0.8, rough: 0.1 });
        for (const s of [-0.36, 0.36]) k.cyl(0.028, 0.055, s, 0.045, 0, C.black, { lie: 'z' });
      });
    }, 0.55);
    this.things.push({ x: 6, z: -30, r: 0.55 });
    const k = new Kit(), sx = LANDING.x - 3.4, sz = LANDING.z - 5;
    // A step to get down onto.
    k.box(3.0, 0.16, 1.3, LANDING.x, Y(LANDING.x, LANDING.z) - 0.04, LANDING.z - 2.5, C.wood, { mat: 'planks', rough: 0.6 });
    k.at(sx, Y(sx, sz), sz, 0.45, () => {
      k.cyl(0.035, 1.3, 0, 0, 0, C.dkmint);
      k.panel(1.1, 0.55, 0, 1.35, 0.04, 0xffffff, { mat: 'sign', uvs: this.uvChalk, rough: 0.35 });
    });
    // The other end of the car's line.
    k.at(POST.x, Y(POST.x, POST.z), POST.z, 0.3, () => {
      k.cyl(0.42, 0.14, 0, -0.02, 0, C.iron, { top: 0.36, seg: 12, metal: 0.5 });
      k.cyl(0.10, POST.h, 0, 0, 0, C.red, { top: 0.07, seg: 12, rough: 0.45, metal: 0.3 });
      k.ring(0.16, 0.035, 0, POST.h, 0, C.brass, { rx: Math.PI / 2, metal: 0.8, rough: 0.3 });
      k.ball(0.09, 0, POST.h - 0.22, 0.14, 0xffc070, { glow: 2.4 });
    });
    this.things.push({ x: POST.x, z: POST.z, r: 0.4 });
    this.g.add(k.build());
  }

  take(id) {
    if (id === 'ticket') this.ticket.visible = false;
    else if (id === 'ladder') this.snags.ladder.g.visible = false;
    else this.snags.level.g.children[0].children.forEach((m) => (m.visible = false)), this.stoneOnly();
  }

  stoneOnly() {
    const k = new Kit();
    k.add(blob(2), 0, 0.1, 0, 0x6f675c, { s: [0.8, 0.42, 0.6], rough: 0.95, shade: 0.3 });
    this.snags.level.g.add(k.build());
  }
}

export const topY = Y;
export const CROWN = new T.Vector3(HILL.x, Y(HILL.x, HILL.z), HILL.z);

const blobs = [];
/** Lumpy balls, for leaves and stones. */
function blob(i) {
  if (blobs[i]) return blobs[i];
  const g = new T.IcosahedronGeometry(1, 2), p = g.attributes.position;
  for (let j = 0; j < p.count; j++) {
    const x = p.getX(j), y = p.getY(j), z = p.getZ(j), n = 1 + 0.2 * Math.sin(x * 4.1 + i * 2) * Math.cos(z * 3.7 - i) + 0.1 * Math.sin(y * 7 + i * 5 + x * 5);
    p.setXYZ(j, x * n, y * n, z * n);
  }
  g.computeVertexNormals();
  return (blobs[i] = g);
}
