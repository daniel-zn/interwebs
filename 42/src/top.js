// The landing place: a patch of the new world, levelled off a little, with whatever Pipit put in and three
// things the fitters put down. The ground itself belongs to the planet; this says what shape it is here.
import * as T from '../vendor/three.js';
import { AIRGL } from './air.js';
import { AIR } from './glsl.js';
import { MATS, TEX, rng } from './gfx.js';
import { C, Kit } from './kit.js';
import { HILL, LANDING, POST, TARN, TARN_LEVEL, bumps, noise, topFree } from './layout.js';
import { Oddity, oddWords } from './oddities.js';
import { halfFloat } from './planet.js';
import { DYES } from './state.js';
import { leafTint } from './trees.js';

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
    this.uvLater = sheet.enamel('AFTERCARE\nPULL FOR LATER', 300, 150, { bg: '#1f4a43', scale: 0.62 });
    this.oddWords = oddWords(sheet);
    this.odd = null;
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

  /** Nothing grows there: something's standing on it. Without a place, everything grows back. */
  bare(x, z, r) {
    const N = 256, W = 192, t = this.planet.siteTone.image.data, kept = (this.kept ??= t.slice());
    if (x === undefined) t.set(kept);
    else for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x2 = ((i + 0.5) / N - 0.5) * W, z2 = -((j + 0.5) / N - 0.5) * W;
      if (Math.hypot(x2 - x, z2 - z) < r) t[(j * N + i) * 4 + 2] = 0;
    }
    this.planet.siteTone.needsUpdate = true;
  }

  /** The one odd thing, if it's got one. It can turn up after everything else has. */
  fit(kind) {
    if (this.odd || !kind) return;
    this.odd = new Oddity(kind, this);
    if (!this.planted) return;
    const gone = this.planted.filter((t) => t.x !== undefined && this.odd.crowds(t.x, t.z));
    this.planted = this.planted.filter((t) => !gone.includes(t));
    this.things = this.things.filter((t) => !gone.some((q) => q.x === t.x && q.z === t.z));
    this.meadow.plant(this.planted);
  }

  free(x, z) {
    return topFree(x, z, this.things);
  }

  /** Take it all up again. */
  clear(game) {
    this.odd?.clear(game);
    if (this.odd) this.bare();
    this.odd = this.planted = null;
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
    const pool = new T.RingGeometry(0.01, TARN.r + 8, 56, 26), at = pool.attributes.position, deep = new Float32Array(at.count);
    for (let i = 0; i < at.count; i++) deep[i] = TARN_LEVEL - Y(TARN.x + at.getX(i), TARN.z - at.getY(i));
    pool.setAttribute('deep', new T.BufferAttribute(deep, 1));
    const pu = this.planet.u, air = Object.fromEntries(['uAirAmt', 'uAlt', 'uHazy', 'uKeyDir', 'uKey', 'uSunDir', 'uSun', 'uUp', 'uCloud'].map((k) => [k, pu[k]]));
    const water = new T.Mesh(pool, new T.ShaderMaterial({
      glslVersion: T.GLSL3, transparent: true, uniforms: { ...air, uTime: AIR.uTime, uA: { value: new T.Vector3(...dye.shallow) }, uB: { value: new T.Vector3(...dye.deep) }, uGrunge: { value: TEX.grunge }, uSkyHere: this.meadow.u.uSkyHere, uSunHere: this.meadow.u.uSunHere },
      // What's reflected is the sky itself, worked out at each corner for a few heights above the far side.
      vertexShader: `precision highp float; precision highp int; ${AIRGL} attribute float deep; varying vec3 vWorld; varying vec3 vQ; varying vec3 vE; varying vec3 vN; varying vec3 vS0; varying vec3 vS1; varying vec3 vS2; varying vec3 vS3;
        vec3 skyAt(vec3 flat_, float y) { vec3 add, keep; airAlong(flat_ * sqrt(1. - y * y) + uUp * y, 1e8, add, keep); return add; }
        void main() {
          vQ = vec3(position.xy, deep); vec4 w = modelMatrix * vec4(position, 1.); vWorld = w.xyz; vE = mat3(modelMatrix) * vec3(1., 0., 0.); vN = mat3(modelMatrix) * vec3(0., 1., 0.);
          vec3 f = w.xyz - cameraPosition; f = normalize(f - uUp * dot(f, uUp) + vE * 1e-4); vS0 = skyAt(f, .02); vS1 = skyAt(f, .14); vS2 = skyAt(f, .38); vS3 = skyAt(f, .85);
          gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `precision highp float; out vec4 col; varying vec3 vWorld; varying vec3 vQ; varying vec3 vE; varying vec3 vN; varying vec3 vS0; varying vec3 vS1; varying vec3 vS2; varying vec3 vS3;
        uniform vec3 uA, uB, uKeyDir, uSkyHere, uSunHere; uniform float uTime, uCloud; uniform sampler2D uGrunge;
        void main() {
          // Two dozen small waves, each with a sharper top than bottom, and patches where there's a breeze and patches where there isn't.
          vec2 q = vQ.xy, w = q + (texture(uGrunge, q * .055).rg - .5) * .5, g = vec2(0.); float px = max(length(dFdx(q)), length(dFdy(q))), gust = .16 + 1.05 * smoothstep(.40, .68, texture(uGrunge, q * .031 + uTime * vec2(.006, .004)).r), lost = 0.;
          for (int i = 0; i < 22; i++) {
            float f = float(i), L = 1.25 * pow(.85, f), k = 6.2832 / L, a = .7 + sin(f * 12.9898) * 1.2, kept = smoothstep(.5, .14, px / L); vec2 d = vec2(cos(a), sin(a)); float p = dot(d, w) * k - sqrt(9.8 * k) * uTime * .7 + f * 1.7;
            g += d * cos(p) * exp(sin(p) - 1.) * .034 * kept; lost += (1. - kept) * .00016;
          }
          g *= gust * smoothstep(-.02, .4, vQ.z); vec3 up = normalize(cross(vE, vN)), n = normalize(up + vE * g.x + vN * g.y), v = normalize(cameraPosition - vWorld), r = reflect(-v, n);
          float y = abs(dot(r, up)), rough = sqrt(lost) * gust, fr = .02 + .98 * pow(1. - max(dot(n, v), .02 + rough), 5.) / (1. + 8. * rough);
          vec3 sky = mix(mix(vS0, vS1, smoothstep(.02, .14, y)), mix(vS2, vS3, smoothstep(.38, .85, y)), smoothstep(.12, .40, y)), lit = uSunHere * max(dot(up, uKeyDir), 0.) + uSkyHere;
          sky = mix(sky, vec3(dot(lit, vec3(.3, .5, .2))) * vec3(.98, 1., 1.03) * .55, smoothstep(.45, .95, uCloud));
          // The far bank, and whatever's standing on it, upside down.
          float turn = atan(dot(r, vE), dot(r, vN)), tall = .05 + .05 * texture(uGrunge, vec2(turn * 2.1, .3)).r + .03 * texture(uGrunge, vec2(turn * 9.7, .7)).g;
          sky = mix(sky, lit * vec3(.045, .046, .024), smoothstep(tall + .015 + rough, tall - .015 - rough, y) * .9);
          // Near the edge you see the bottom through it, and what's been stirred up; further out only the dye.
          float path = max(vQ.z, 0.) * (1. + .6 / max(dot(n, v), .25)), thick = 1. - exp(-path * 1.15); vec3 body = mix(vec3(.070, .050, .026), uB * .44 + uA * .03, smoothstep(.12, 1.1, vQ.z)) * lit;
          vec3 c = body * thick * (1. - fr) + sky * fr + uSunHere * pow(max(dot(r, uKeyDir), 0.), mix(1400., 160., smoothstep(0., .08, rough))) * mix(26., 3., smoothstep(0., .08, rough)) * fr * 4.;
          float a = 1. - (1. - thick) * (1. - fr), edge = smoothstep(-.01, .03, vQ.z); col = vec4(c / max(a, .02), a * edge); }`,
    }));
    water.rotation.x = -Math.PI / 2;
    water.position.set(TARN.x, TARN_LEVEL, TARN.z);
    water.renderOrder = 1;
    this.g.add(water);
    this.fit(world.odd);
    this.trees(first);
    this.left();
  }

  /** The planted ones. They're stood in the same way as all the others. */
  trees(first) {
    const r = rng(23), P = this.planet, up = P.siteH * P.u.uRaise.value, list = [], earth = [0.10, 0.10, 0.055];
    const add = (x, z, kind, size, tint) => list.push({ x, z, d: P.site.at(x, -z), h: up + Y(x, z), kind, size, turn: r() * 6.283, tint });
    add(-9, 13, first, 0.52, leafTint(first, 0.6)); // the one with the ticket on it
    let n = 0;
    for (let i = 0; i < 1400 && n < 70; i++) {
      const a = r() * 6.283, d = 6 + Math.sqrt(r()) * 84, x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (bumps(x, z) < TARN_LEVEL + 0.5 || noise(x * 0.05 + 9, z * 0.05 + 2) < 0.42) continue;
      if (Math.hypot(x - LANDING.x, z - LANDING.z) < 9 || Math.hypot(x - HILL.x, z - HILL.z) < 10) continue;
      if (this.things.some((t) => Math.hypot(x - t.x, z - t.z) < 4.6) || this.odd?.crowds(x, z)) continue;
      const s = 0.42 + r() ** 1.6 * 0.75, k = 0.2 + r() * 0.8;
      n++;
      this.things.push({ x, z, r: 0.32 * s });
      add(x, z, first, s, leafTint(first, k));
    }
    for (let i = 0; i < 90; i++) {
      const a = r() * 6.283, d = 5 + Math.sqrt(r()) * 84, x = Math.cos(a) * d, z = Math.sin(a) * d, s = 0.10 + r() ** 3 * 0.85;
      if (Math.hypot(x - LANDING.x, z - LANDING.z) < 5 || this.odd?.crowds(x, z)) continue;
      add(x, z, 3, s, earth);
      if (s > 0.45) this.things.push({ x, z, r: s * 0.85 });
    }
    list.push({ d: P.site.at(6, 30), h: up + Y(6, -30), kind: 3, size: 0.68, turn: 0.02, tint: earth }); // the one the level's been left on
    this.planted = list;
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
      k.at(0, 0.53, 0, [0, 1.9, 0.04], () => {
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
    else this.snags.level.g.children[0].visible = false;
  }
}

export const topY = Y;
export const CROWN = new T.Vector3(HILL.x, Y(HILL.x, HILL.z), HILL.z);
