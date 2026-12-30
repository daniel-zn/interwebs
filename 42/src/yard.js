// The hall. It's 1.3 km across and nobody has reported back on the length. Ribs, roof, doors, cranes,
// the slips on either side with other people's worlds on them, and what's outside.
import * as T from '../vendor/three.js';
import { AIR, NOISE } from './glsl.js';
import { MATS, lit, rng } from './gfx.js';
import { DOOR, HALL, PY, R, SLIP } from './layout.js';
import { C, Kit } from './kit.js';
import { LIGHT, Planet, makeMoon } from './planet.js';

const SPACE = /* glsl */`
vec3 stars(vec3 d) {
  vec3 c = vec3(0.);
  for (int k = 0; k < 3; k++) {
    float s = 38. + 46. * float(k);
    vec3 p = d * s; ivec3 i = ivec3(floor(p)); vec3 h = hash33(i + k * 77);
    float r = length(fract(p) - .25 - h * .5);
    float b = step(.80, hash33(i + 500 + k).x);
    c += b * mix(vec3(1., .72, .48), vec3(.62, .80, 1.), h.y) * smoothstep(.10 + .05 * h.z, .0, r) * (1.2 + 8. * h.z * h.z * h.z);
  }
  float band = exp(-pow(dot(d, normalize(vec3(.38, .84, .30))) * 3.4 + gn(d * 3.) * .5, 2.));
  float n = fbm(d * 4.6 + 3., 6), m = fbm(d * 9. - 4., 5);
  c += band * (vec3(.10, .12, .19) + max(n + .1, 0.) * vec3(.50, .30, .34) * 1.2 + max(m, 0.) * vec3(.16, .26, .46)) * (1. - .8 * smoothstep(.0, .26, m + n * .5));
  c += exp(-14. * length(d - normalize(vec3(-.30, .15, -1.)))) * vec3(.9, .55, .34) * .9;
  return c;
}`;

const numeral = (text) => {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, 512, 512);
  g.fillStyle = '#fff';
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  g.font = '600px "Hammersmith One", "Gill Sans", sans-serif';
  const m = g.measureText(text);
  const k = Math.min(1, 440 / m.width);
  g.translate(256, 256 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) * k / 2);
  g.scale(k, k);
  g.fillText(text, 0, 0);
  const t = new T.CanvasTexture(c);
  t.anisotropy = 8;
  return t;
};

export class Yard {
  constructor(scene, baker, tier) {
    this.scene = scene;
    this.group = new T.Group();
    scene.add(this.group);
    this.open = 0;
    this.time = 0;
    this.fill = 0;
    this.sky();
    this.shell();
    this.doors();
    this.ribs();
    this.piers();
    this.arch();
    this.cradle();
    this.cranes();
    this.traffic(tier);
    this.beams();
    this.neighbours(baker, tier);
    this.dust(tier.dust);
  }

  sky() {
    this.dome = new T.Mesh(new T.SphereGeometry(6500, 32, 20), lit({
      side: T.BackSide, depthWrite: false,
      fragment: `${NOISE} ${SPACE}
        void main() {
          vec3 d = normalize(vWorld - cameraPosition);
          vec3 c = hazeColor(d);
          if (d.z < -1e-3) {
            float k = (${DOOR.z.toFixed(1)} - cameraPosition.z) / d.z;
            if (k < 0.) k = 0.;
            vec3 s = stars(d) * 1.15 + uHzGlow * .06;
            c = mix(s, c, 1. - exp(-k * uHzD));
          }
          col = vec4(c, 1.);
        }`,
    }));
    this.dome.renderOrder = -10;
    this.dome.frustumCulled = false;
    this.group.add(this.dome);
  }

  /** Roof, floor and the two long walls: big plain shapes with everything on them drawn by the shader. */
  shell() {
    const wall = (fragment) => lit({
      side: T.DoubleSide, uniforms: { ...LIGHT },
      fragment: `${NOISE}
        uniform vec3 uKeyDir, uKey, uFill, uSunDir, uSun;
        float line(float x, float every, float w) { float f = abs(fract(x / every - .5) - .5) * every; float a = fwidth(x); return smoothstep(w + a, w - a * .5, f) * min(1., w * 2. / max(a, 1e-3)); }
        // Lit windows: one cell in so many, some of them flickering out for the night.
        vec3 windows(vec2 q, vec2 cell, float few, float far) {
          vec2 i = floor(q / cell), f = fract(q / cell);
          vec3 h = hash33(ivec3(ivec2(i), 7));
          float on = step(few, h.x) * step(.03, fract(h.y * 9.7 + uTime * .0021));
          vec2 e = smoothstep(vec2(.16, .22), vec2(.24, .32), f) * smoothstep(vec2(.84, .78), vec2(.76, .68), f);
          vec3 c = mix(vec3(1., .56, .22), vec3(.62, .86, 1.), step(.86, h.z));
          return c * on * mix(e.x * e.y, .26, far) * (.5 + 1.3 * h.y);
        }
        void main() {
          float dist = length(vWorld - cameraPosition), far = smoothstep(350., 1300., dist);
          vec3 v = normalize(cameraPosition - vWorld);
          ${fragment}
          col = vec4(applyHaze(c, vWorld), 1.);
        }`,
    });
    const L = 9000;
    const back = new T.Mesh(new T.PlaneGeometry(L, 620), wall(`
      vec2 q = vWorld.xy;
      float t = gn(vec3(q * .02, 1.)) * .5 + .5;
      vec3 c = mix(vec3(.050, .068, .066), vec3(.085, .080, .064), t);
      c *= 1. - .5 * line(q.x, 25., .5) - .4 * line(q.y, 25., .5);
      c += vec3(.03, .034, .03) * line(q.x, 125., 5.);
      float deck = step(.5, fract(q.y / 75. + .1));
      c += windows(q, vec2(7., 5.), .78 + .16 * deck, far) * 1.05 * uLamps;
      c += vec3(1., .5, .16) * line(q.y - 6., 75., .5) * .8 * uLamps;`));
    back.position.set(0, -20, HALL.back);
    back.rotation.y = Math.PI;
    const front = [];
    const mat = wall(`
      vec2 q = vWorld.xy;
      float t = gn(vec3(q * .015, 4.)) * .5 + .5;
      vec3 c = mix(vec3(.055, .064, .070), vec3(.085, .074, .060), t);
      c *= 1. - .45 * line(q.x, 31.25, .7) - .45 * line(q.y, 40., .7);
      c += vec3(.05, .036, .012) * line(q.x - 125., 250., 10.) * step(.5, fract((q.x + q.y) / 26.));
      c += windows(q, vec2(11., 8.), .82, far) * 1.1 * uLamps;`);
    for (let k = -3; k <= 2; k++) {
      const m = new T.Mesh(new T.PlaneGeometry(SLIP - DOOR.w, HALL.roof - HALL.floor + 40), mat);
      m.position.set((k + 0.5) * SLIP, (HALL.roof + HALL.floor) / 2, DOOR.z);
      front.push(m);
    }
    const lintel = new T.Mesh(new T.PlaneGeometry(L, 120), mat), sill = new T.Mesh(new T.PlaneGeometry(L, DOOR.lo - HALL.floor), mat);
    lintel.position.set(0, DOOR.hi + 60, DOOR.z + 1);
    sill.position.set(0, (DOOR.lo + HALL.floor) / 2, DOOR.z + 1);
    const floor = new T.Mesh(new T.PlaneGeometry(L, HALL.back - DOOR.z), wall(`
      vec2 q = vWorld.xz;
      float t = gn(vec3(q * .012, 2.)) * .5 + .5, w = gn(vec3(q * .05, 8.)) * .5 + .5;
      vec3 c = mix(vec3(.045, .045, .046), vec3(.080, .070, .056), t) * (.7 + .5 * w);
      float slip = abs(mod(q.x + 625., 1250.) - 625.);
      float pit = smoothstep(238., 232., slip);
      c = mix(c, vec3(.018, .020, .024), pit * .8);
      c += vec3(.55, .32, .06) * smoothstep(3., 1.5, abs(slip - 242.)) * step(.5, fract((q.x + q.y) / 18.)) * .55;
      c += vec3(.16) * smoothstep(2.4, 1.2, abs(slip - 150.));
      c *= 1. - .35 * line(q.x, 50., .4) - .35 * line(q.y, 50., .4);
      c += windows(q + 3., vec2(23., 31.), .86, far) * (1. - pit) * .8 * uLamps;
      c += vec3(1., .52, .18) * line(q.y, 62.5, .9) * line(q.x, 25., 1.6) * 2.2 * uLamps * (1. - pit * .4);
      c += vec3(.5, .9, 1.) * smoothstep(1.6, .6, abs(slip - 226.)) * line(q.y + uTime * 26., 40., 5.) * 1.3 * uLamps;
      c += hazeColor(reflect(-v, vec3(0., 1., 0.))) * .22 * smoothstep(.45, .7, w);`));
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, HALL.floor, (HALL.back + DOOR.z) / 2);
    // The roof follows the ribs.
    const N = 26, pos = [], idx = [];
    for (let i = 0; i <= N; i++) {
      const [z, y] = Yard.curve(i / N);
      pos.push(-L / 2, y + 30, z, L / 2, y + 30, z);
      if (i < N) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const roof = new T.Mesh(g, wall(`
      vec2 q = vWorld.xz;
      float t = gn(vec3(q * .01, 6.)) * .5 + .5;
      vec3 c = mix(vec3(.030, .042, .050), vec3(.055, .056, .052), t);
      c *= 1. - .5 * line(q.x, 31.25, .8) - .4 * line(q.y, 31.25, .8);
      // Glazing, some of it clean.
      float bay = step(.60, fract(q.y / 210. + .22)) * step(.12, fract(q.x / 125.)) * step(fract(q.x / 125.), .88);
      vec3 h = hash33(ivec3(ivec2(floor(q / vec2(15.625, 14.))), 3));
      c += bay * mix(vec3(.10, .25, .32), vec3(.22, .40, .44), h.x) * (.35 + .75 * h.y) * (1. - .7 * line(q.x, 15.625, .5)) * (1. - .7 * line(q.y, 14., .5)) * 1.25;`));
    this.group.add(back, ...front, lintel, sill, floor, roof);
  }

  /** The line of the roof, from the back wall over to the doors: [z, y] at 0..1. */
  static curve(t) {
    const a = Math.PI * (0.06 + t * 0.80), mid = -80;
    const z = t < 0.0001 ? HALL.back : t > 0.9999 ? DOOR.z : mid + Math.cos(a) * 655;
    return [Math.max(DOOR.z, Math.min(HALL.back, z)), 215 + Math.sin(a) * 440];
  }

  ribs() {
    const k = new Kit(), N = 22, at = (i, d) => {
      const [z, y] = Yard.curve(i / N);
      return [0, y - d, z];
    };
    for (let i = 0; i < N; i++) {
      const a = at(i, 0), b = at(i + 1, 0), c = at(i, 30), d = at(i + 1, 30);
      for (const x of [-7, 7]) {
        const o = { square: true, rough: 0.7, metal: 0.4 };
        const s = (p) => [x, p[1], p[2]];
        k.bar(s(a), s(b), 5, C.dkmint, o);
        k.bar(s(c), s(d), 6, C.mint, { ...o, dark: 0.6 });
        k.bar(s(a), s(d), 2.4, C.dkmint, o);
        k.bar(s(c), s(b), 2.4, C.dkmint, o);
        k.bar(s(a), s(c), 3, C.dkmint, o);
      }
      k.bar([-7, c[1], c[2]], [7, d[1], d[2]], 2, C.dkmint, { square: true, rough: 0.7, metal: 0.4 });
    }
    const rib = k.geometry('plain'), n = 49;
    const m = new T.InstancedMesh(rib, MATS.plain, n), M = new T.Matrix4();
    for (let i = 0; i < n; i++) m.setMatrixAt(i, M.makeTranslation((i - (n - 1) / 2) * 125, 0, 0));
    m.frustumCulled = false;
    this.group.add(m);

    // Lamps under every rib.
    const lamps = [];
    for (let i = 0; i < n; i++) for (let j = 1; j < 22; j += 2) {
      const p = at(j, 36);
      lamps.push([(i - (n - 1) / 2) * 125, p[1], p[2], 13, 1, 0.62, 0.28]);
    }
    for (let k2 = -2; k2 <= 2; k2++) {
      for (let j = 0; j <= 10; j++) for (const s of [-1, 1]) lamps.push([k2 * SLIP + s * (DOOR.w / 2 + 12), DOOR.lo + j * 86, DOOR.z + 12, 11, 1, 0.18, 0.08]);
    }
    this.group.add(this.points(lamps));
  }

  /** Lamps too far away to be anything but a light. Each is [x, y, z, size, r, g, b]. */
  points(list, more = '') {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(list.flatMap((l) => l.slice(0, 3)), 3));
    g.setAttribute('size', new T.Float32BufferAttribute(list.map((l) => l[3]), 1));
    g.setAttribute('tone', new T.Float32BufferAttribute(list.flatMap((l) => l.slice(4, 7)), 3));
    const p = new T.Points(g, new T.ShaderMaterial({
      glslVersion: T.GLSL3, uniforms: { ...AIR, uPx: { value: 900 } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      vertexShader: `attribute float size; attribute vec3 tone; varying vec3 vC; uniform float uPx, uHzD, uLamps, uTime;
        void main() {
          vec3 p = position; ${more}
          vec4 m = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * m;
          float d = -m.z, s = size * uPx / max(d, 1.);
          gl_PointSize = clamp(s, 2., 90.);
          vC = tone * uLamps * exp(-d * uHzD * .8) * min(1., s * s / 4. + .15) * 2.6;
        }`,
      fragmentShader: 'precision highp float; out vec4 col; varying vec3 vC; void main() { float r = length(gl_PointCoord - .5) * 2.; col = vec4(vC * (smoothstep(.34, .1, r) * 2. + pow(max(1. - r, 0.), 3.) * .5), 1.); }',
    }));
    p.frustumCulled = false;
    p.renderOrder = 3;
    (this.sprites ??= []).push(p);
    return p;
  }

  doors() {
    this.leaves = [];
    for (let k = -2; k <= 2; k++) {
      const text = String(42 + k), w = DOOR.w / 2, h = DOOR.hi - DOOR.lo;
      [0, 1].forEach((side) => {
        const m = new T.Mesh(new T.BoxGeometry(w, h, 16), lit({
          uniforms: { ...LIGHT, uNum: { value: numeral(text[side]) } },
          fragment: `${NOISE} uniform sampler2D uNum; uniform vec3 uKeyDir, uKey;
            float line(float x, float every, float w) { float f = abs(fract(x / every - .5) - .5) * every; float a = fwidth(x); return smoothstep(w + a, w - a * .5, f) * min(1., w * 2. / max(a, 1e-3)); }
            void main() {
              vec2 q = vOwn.xy;
              float t = gn(vec3(q * .02, ${k}.)) * .5 + .5, s = gn(vec3(q * vec2(.09, .012), 3.)) * .5 + .5;
              vec3 c = mix(vec3(.11, .165, .145), vec3(.145, .195, .165), t) * (.65 + .5 * s);
              vec2 u = vec2(q.x / ${w}. + .5, q.y / ${w}. + .5 );
              float n = texture(uNum, clamp(u, 0., 1.)).r;
              c = mix(c, vec3(.62, .57, .44) * (.6 + .5 * s), smoothstep(.35, .6, n) * (.72 + .28 * smoothstep(.3, .5, gn(vec3(q * .05, 9.)) * .5 + .5)));
              c *= 1. - .5 * line(q.x, 62.5, 1.2) - .4 * line(q.y, 61.4, 1.2);
              float hz = smoothstep(-${(h / 2 - 46).toFixed(1)}, -${(h / 2 - 44).toFixed(1)}, -q.y * -1.);
              c = mix(mix(vec3(.45, .28, .03), vec3(.02), step(.5, fract((q.x + q.y) / 44.))) * (.6 + .5 * s), c, hz);
              float light = .42 + .30 * smoothstep(-300., 400., vWorld.y);
              if (abs(vN.x) > .5) { c = vec3(.5, .55, .6) * uOpen; light = 1.; }
              col = vec4(applyHaze(c * light, vWorld), 1.);
            }`,
        }));
        m.position.set(k * SLIP + (side ? w / 2 : -w / 2), (DOOR.hi + DOOR.lo) / 2, DOOR.z + (k ? 6 : 24));
        this.group.add(m);
        if (!k) this.leaves.push(m);
      });
    }
  }

  piers() {
    const k = new Kit();
    const H = HALL.roof - HALL.floor, o = { rough: 0.7, metal: 0.35, bevel: 0.6 };
    for (const [x, z] of [[-24, -24], [24, -24], [-24, 24], [24, 24]]) k.box(9, H, 9, x, HALL.floor, z, C.mint, { ...o, dark: 0.5 });
    for (let y = HALL.floor + 10; y < HALL.roof - 60; y += 48) {
      for (const [a, b] of [[[-24, -24], [24, -24]], [[24, -24], [24, 24]], [[24, 24], [-24, 24]], [[-24, 24], [-24, -24]]]) {
        k.bar([a[0], y, a[1]], [b[0], y + 48, b[1]], 3, C.dkmint, { square: true, ...o });
        k.bar([b[0], y, b[1]], [a[0], y + 48, a[1]], 3, C.dkmint, { square: true, ...o });
        k.bar([a[0], y, a[1]], [b[0], y, b[1]], 4, C.dkmint, { square: true, ...o });
      }
      k.box(40, 1.2, 40, 0, y, 0, C.iron, o);
      k.box(12, 9, 0.6, 6, y + 2, 21, C.lamp, { glow: 1.2 });
      k.box(12, 9, 0.6, -10, y + 2, -21, C.lamp, { glow: 1.2 });
    }
    const g = k.geometry('plain'), spots = [];
    for (const i of [-2.5, -1.5, -0.5, 0.5, 1.5, 2.5]) for (const z of [330, -330]) spots.push([i * SLIP, z]);
    const m = new T.InstancedMesh(g, MATS.plain, spots.length), M = new T.Matrix4();
    spots.forEach(([x, z], i) => m.setMatrixAt(i, M.makeTranslation(x, 0, z)));
    m.frustumCulled = false;
    this.group.add(m);

    // The slip's number, on a lit board at each side of it.
    const board = (n, x, y, z, turn, size) => {
      const b = new T.Mesh(new T.PlaneGeometry(size, size * 0.86), lit({
        side: T.DoubleSide, uniforms: { uNum: { value: numeral(n) } },
        fragment: `uniform sampler2D uNum; void main() {
          vec2 e = abs(vUv - .5); float edge = step(.475, max(e.x, e.y)) + step(.455, max(e.x, e.y)) * step(max(e.x, e.y), .462);
          float n = texture(uNum, (vUv - .5) * vec2(1.12, .98) + .5).r;
          vec3 c = mix(vec3(.012, .060, .050), vec3(2.6, 2.1, 1.35) * uLamps, smoothstep(.3, .7, n));
          c = mix(c, vec3(1.3, .9, .4) * uLamps, min(edge, 1.) * .7);
          col = vec4(applyHaze(c, vWorld), 1.); }`,
      }));
      b.position.set(x, y, z);
      b.rotation.y = turn;
      this.group.add(b);
    };
    board('42', -SLIP / 2 + 36, 210, 250, 0.75, 120);
    board('42', SLIP / 2 - 36, 210, 250, -0.75, 120);
    board('41', -SLIP * 1.5 + 60, 190, 330, 0.9, 130);
    board('43', SLIP * 1.5 - 60, 190, 330, -0.9, 130);
  }

  /** The great arch the world turns under, with the pipes that fill it. */
  arch() {
    const k = new Kit(), rad = 352, o = { rough: 0.6, metal: 0.4 };
    const P = (a, r, z = 0) => [Math.cos(a) * r, PY + Math.sin(a) * r, z];
    const from = -0.62, to = Math.PI + 0.62, N = 60, lamps = [];
    for (let i = 0; i < N; i++) {
      const a = from + (to - from) * i / N, b = from + (to - from) * (i + 1) / N;
      for (const z of [-11, 11]) {
        k.bar(P(a, rad, z), P(b, rad, z), 3.2, C.red, { square: true, ...o });
        k.bar(P(a, rad + 20, z), P(b, rad + 20, z), 3.2, C.red, { square: true, ...o, dark: 0.8 });
        k.bar(P(a, rad, z), P(b, rad + 20, z), 1.5, C.red, { square: true, ...o, dark: 0.8 });
        k.bar(P(a, rad, z), P(a, rad + 20, z), 1.8, C.red, { square: true, ...o });
      }
      k.bar(P(a, rad, -11), P(a, rad, 11), 1.6, C.red, { square: true, ...o });
      k.bar(P(a, rad + 20, -11), P(b, rad + 20, 11), 1.6, C.red, { square: true, ...o, dark: 0.8 });
      if (i % 2 === 0) lamps.push([...P(a, rad - 4, 12), 6, 1, 0.66, 0.3], [...P(a, rad + 24, 12), 5, 1, 0.8, 0.5]);
      if (i % 9 === 4) k.box(16, 8, 18, ...P(a, rad + 10), C.cream, { rz: a - Math.PI / 2, ...o, dark: 0.7 });
    }
    for (const s of [-1, 1]) {
      const [x, y] = P(s < 0 ? from : to, rad + 10);
      k.box(40, y - HALL.floor, 40, x, HALL.floor, 0, C.iron, { mat: 'plates', uv: 0.02, ...o });
    }
    this.jets = [];
    const jet = lit({
      transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { uFlow: { value: 0 }, uDye: { value: new T.Vector3(0.05, 0.34, 0.42) } },
      vertex: 'p.xz *= mix(1., 2.3, pow(1. - uv.y, 2.));',
      fragment: `uniform float uFlow; uniform vec3 uDye; ${NOISE}
        void main() { float n = gn(vec3(vUv.x * 26., vUv.y * 5. + uTime * 7., 1.)) * .5 + .5; float m = gn(vec3(vUv.x * 9., vUv.y * 2. + uTime * 4., 5.)) * .5 + .5;
          vec3 v = normalize(cameraPosition - vWorld); float f = abs(dot(vN, v));
          vec3 c = mix(uDye * 1.6, vec3(.9, .97, 1.), n * .75 + .25 * (1. - vUv.y));
          col = vec4(applyHaze(c, vWorld), uFlow * smoothstep(.05, .5, f) * (.35 + .65 * m) * smoothstep(0., .12, vUv.y)); }`,
    });
    this.jetMat = jet;
    for (let i = 0; i < 9; i++) {
      const a = 0.12 + (Math.PI - 0.24) * i / 8;
      const p = P(a, rad + 6), q = P(a, rad - 22);
      k.bar(p, q, 7, C.copper, { seg: 14, rough: 0.4, metal: 0.8 });
      k.bar(P(a, rad - 18), P(a, rad - 23), 9.5, C.brass, { seg: 14, rough: 0.35, metal: 0.9 });
      const j = new T.Mesh(new T.CylinderGeometry(5.6, 5.6, 36, 20, 6, true), jet);
      j.position.set(...P(a, rad - 38));
      j.rotation.z = a - Math.PI / 2;
      j.visible = false;
      j.renderOrder = 4;
      this.jets.push(j);
      this.group.add(j);
    }
    k.pipe(Array.from({ length: 24 }, (_, i) => P(from + (to - from) * i / 23, rad + 30)), 6, C.copper, { along: 120, seg: 10, rough: 0.45, metal: 0.8 });
    const g = k.build({ cast: false, receive: false });
    this.group.add(g, this.points(lamps));
  }

  cradle() {
    const k = new Kit(), o = { rough: 0.6, metal: 0.45 }, base = HALL.floor;
    for (const z of [-130, 0, 130]) {
      const r = Math.sqrt(R * R - z * z) + 14, N = 14;
      for (let i = 0; i < N; i++) {
        const a = -Math.PI / 2 + (i / N - 0.5) * 1.9, b = -Math.PI / 2 + ((i + 1) / N - 0.5) * 1.9;
        const p = [Math.cos(a) * r, PY + Math.sin(a) * r, z], q = [Math.cos(b) * r, PY + Math.sin(b) * r, z];
        k.bar(p, q, 12, C.yellow, { square: true, ...o, dark: 0.75 });
        k.bar([p[0], p[1], z - 9], [p[0], p[1], z + 9], 6, C.black, { seg: 12, rough: 0.5, metal: 0.6 });
        if (i % 2) k.bar(p, [p[0] * 0.94, base + 16, z], 5, C.iron, { square: true, ...o });
      }
    }
    for (const x of [-150, 150]) {
      k.box(22, 14, 420, x, base + 3, 0, C.iron, { ...o, bevel: 1.2 });
      for (let z = -190; z <= 190; z += 38) k.cyl(7, 26, x, base + 7, z, C.steel, { lie: 'x', rough: 0.4, metal: 0.7 });
    }
    this.bogie = k.build({ cast: false, receive: false });
    this.group.add(this.bogie);
  }

  cranes() {
    this.lifts = [];
    const rock = new T.IcosahedronGeometry(1, 3), p = rock.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), h = Math.max(0, y), n = Math.sin(x * 9.1 + z * 3.7) * Math.cos(z * 8.3 - x * 2.2) * 0.14;
      const s = 1 - h * 0.78;
      p.setXYZ(i, x * s * (1 + n), y < 0 ? y * 0.34 : y * 1.35 + n * h * 1.6, z * s * (1 - n));
    }
    const faceted = rock.index ? rock.toNonIndexed() : rock;
    faceted.computeVertexNormals();
    const make = (x0, x1, z, drop, speed, kind) => {
      const k = new Kit(), o = { rough: 0.6, metal: 0.4 };
      for (const s of [-9, 9]) k.box(6, 14, 1240, s, 545, -110, C.yellow, { ...o, bevel: 0.6, dark: 0.7 });
      k.box(34, 16, 34, 0, 532, z, C.cream, { ...o, dark: 0.7 });
      k.box(12, 7, 1, 0, 536, z + 17.3, C.lamp, { glow: 1.6 });
      for (const s of [-7, 7]) k.bar([s, 540, z], [s, drop + 40, z], 0.5, C.black, { seg: 5 });
      k.box(20, 5, 5, 0, drop + 36, z, C.yellow, o);
      for (const s of [-1, 1]) k.bar([s * 8, drop + 36, z], [s * 26, drop + 6, z], 0.4, C.black, { seg: 5 });
      if (kind === 'hill') {
        k.add(faceted, 0, drop, z, 0x6d6054, { s: [38, 34, 34], rough: 0.95 });
        k.add(faceted, 14, drop, z + 6, 0xd9e0e2, { s: [15, 22, 13], y: 10, rough: 0.8 });
        k.box(74, 2, 60, 0, drop - 13, z, C.wood, { ...o, metal: 0 });
      } else if (kind === 'ring') {
        for (let i = 0; i < 3; i++) k.ring(20 + i * 6, 1.6, 0, drop - 8, z, [0xcdb68a, 0x9a7e58, 0xe2d3b0][i], { rx: Math.PI / 2, s: [1, 1, 0.3], seg: 48, rough: 0.8 });
      } else {
        k.box(58, 44, 16, 0, drop - 40, z, 0x8a5a3c, { bevel: 2, rough: 0.95 });
        for (let i = 0; i < 5; i++) k.box(59, 4, 17, 0, drop - 36 + i * 8.4, z, [0xb98a5a, 0x5c3b2a, 0xcaa77a, 0x7a4a34, 0xa06c48][i], { rough: 0.95 });
        k.box(60, 3, 18, 0, drop + 4, z, 0x4e7a3c, { rough: 0.95 });
      }
      const g = k.build({ cast: false, receive: false });
      this.group.add(g);
      this.lifts.push({ g, x0, x1, speed, t: Math.abs(x0 % 7) / 7 });
    };
    make(-1180, -430, 330, 175, 0.011, 'hill');
    make(430, 1150, 300, 205, 0.013, 'cliff');
    make(1500, 2300, 200, 190, 0.010, 'ring');
    make(-2300, -1500, 260, 150, 0.009, 'cliff');
  }

  /** Trams on the viaducts, and the odd lamp going home. */
  traffic(tier) {
    const k = new Kit();
    for (const [y, z] of [[-150, -560], [-90, 505], [120, -690], [250, 520]]) {
      k.box(8000, 3, 10, 0, y - 4, z, C.iron, { bevel: 0.2, metal: 0.4 });
      for (let x = -3900; x < 3900; x += 78) k.box(3, 14, 6, x, y - 18, z, C.iron, { bevel: 0.2, metal: 0.4 });
    }
    this.group.add(k.build({ cast: false, receive: false }));
    const cars = [], r = rng(4);
    for (const [y, z] of [[-150, -560], [-90, 505], [120, -690], [250, 520]]) {
      for (let t = 0; t < 9; t++) {
        const x = r() * 7000 - 3500, dir = r() < 0.5 ? -1 : 1, v = dir * (16 + r() * 14), n = 3 + Math.floor(r() * 5);
        for (let i = 0; i < n; i++) cars.push([x + i * 15, y, z, v]);
      }
    }
    const kk = new Kit();
    kk.box(13.5, 5, 5, 0, 0, 0, C.cream, { bevel: 0.8 }).box(12, 2, 5.2, 0, 2.2, 0, C.lamp, { glow: 1.7 });
    this.cars = { list: cars, mesh: new T.InstancedMesh(kk.geometry('plain'), MATS.plain, cars.length) };
    this.cars.mesh.frustumCulled = false;
    this.group.add(this.cars.mesh);
    // Lanterns on the far gantries, walking.
    const men = [];
    for (let i = 0; i < 260 * tier.far; i++) {
      const lvl = [-150, -90, 120, 250, 20, 320][Math.floor(r() * 6)];
      men.push([r() * 5200 - 2600, lvl + 3, r() < 0.5 ? 530 - r() * 30 : -740 + r() * 120, 3.2, 1, 0.78, 0.45]);
    }
    this.group.add(this.points(men, 'p.x += sin(uTime * .05 + position.x) * 40.;'));
  }

  beams() {
    const m = lit({
      transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { uTone: { value: new T.Color(1, 0.86, 0.62) } },
      fragment: `uniform vec3 uTone; void main() {
        vec3 v = normalize(cameraPosition - vWorld); float f = abs(dot(vN, v));
        float a = pow(f, 2.4) * pow(vUv.y, 1.5) * smoothstep(60., 320., length(vWorld - cameraPosition));
        col = vec4(uTone * a * .17 * uLamps * exp(-length(vWorld - cameraPosition) * uHzD * .6), 1.); }`,
    });
    this.beamMat = m;
    const lamps = [];
    for (const [x, y, z, tx, ty, tz] of [[-430, 560, 330, -90, 220, 60], [-150, 600, 420, -40, 250, 90], [160, 600, 420, 60, 240, 100], [440, 560, 330, 110, 200, 50], [-520, 380, 430, -170, 60, 120], [540, 380, 420, 180, 60, 110]]) {
      const a = new T.Vector3(x, y, z), b = new T.Vector3(tx, ty, tz), d = b.clone().sub(a), l = d.length();
      const c = new T.Mesh(new T.CylinderGeometry(7, 78, l, 40, 1, true), m);
      c.position.copy(a).add(b).multiplyScalar(0.5);
      c.quaternion.setFromUnitVectors(new T.Vector3(0, -1, 0), d.normalize());
      c.renderOrder = 6;
      this.group.add(c);
      lamps.push([x, y, z, 60, 1.6, 1.3, 0.9]);
    }
    this.group.add(this.points(lamps));
  }

  neighbours(baker, tier) {
    this.others = [];
    const face = tier.face > 100 ? 56 : tier.face > 80 ? 40 : 28, bake = 256;
    const add = (k, opts, set, radius = R) => {
      const p = new Planet(baker, { face, bake, radius, pole: 0, ...opts });
      p.group.position.set(k * SLIP, PY, 0);
      set(p.u, p);
      this.group.add(p.group);
      this.others.push(p);
      return p;
    };
    const live = (u, sea, raise = 1) => {
      u.uPlates.value = 1.1;
      u.uRock.value = 1;
      u.uRaise.value = raise;
      u.uSea.value = sea;
      u.uWet.value = 1;
      u.uSnow.value = 1;
    };
    // 41: finished, ringed, waiting for its paperwork.
    const a = add(-1, { seed: 311, style: 0 }, (u, p) => {
      live(u, 0.46);
      u.uAirAmt.value = 1;
      u.uCloud.value = 0.55;
      p.setDye(1);
      [[0.4, 0.2, 0.9, 1.2], [-0.8, -0.3, 0.4, 1.1], [0.9, 0.4, 0.1, 0.9]].forEach(([x, y, z, r], i) => p.sow(i, new T.Vector3(x, y, z).normalize(), 1, r));
    }, 235);
    const ring = new T.Mesh(new T.RingGeometry(290, 445, 128, 1), lit({
      side: T.DoubleSide, transparent: true, depthWrite: false,
      fragment: `${NOISE} void main() { float r = length(vOwn.xy); float b = gn(vec3(r * .09, 1., 1.)) * .5 + .5, f = gn(vec3(r * .6, 2., 5.)) * .5 + .5;
        float a = smoothstep(290., 300., r) * smoothstep(445., 432., r) * smoothstep(.22, .5, b) * (.6 + .4 * f);
        col = vec4(applyHaze(mix(vec3(.62, .48, .32), vec3(.80, .74, .62), f) * .85, vWorld), a * .9); }`,
    }));
    ring.rotation.set(-1.22, 0.24, 0);
    a.group.add(ring);
    // 43: mostly frame. They've been on it since before there was a Tuesday.
    const b = add(1, { seed: 77 }, (u) => {
      u.uPlates.value = 0.42;
      u.uHeat.value = 1.1;
    });
    const wire = new T.LineSegments(new T.BufferGeometry(), new T.ShaderMaterial({
      glslVersion: T.GLSL3, uniforms: { ...AIR }, vertexShader: 'varying vec3 vWorld; void main() { vec4 w = modelMatrix * vec4(position, 1.); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `precision highp float; out vec4 col; varying vec3 vWorld; uniform vec3 uHzLow; void main() { col = vec4(vec3(.42, .20, .10) * .8, 1.); }`,
    }));
    const ico = new T.IcosahedronGeometry(R + 9, 9), ip = ico.attributes.position, seg = [];
    for (let i = 0; i < ip.count; i += 3) for (const [m, n] of [[0, 1], [1, 2]]) seg.push(ip.getX(i + m), ip.getY(i + m), ip.getZ(i + m), ip.getX(i + n), ip.getY(i + n), ip.getZ(i + n));
    wire.geometry.setAttribute('position', new T.Float32BufferAttribute(seg, 3));
    b.group.add(wire);
    // 44: the client was very clear about the shape.
    add(2, { seed: 905, style: 0 }, (u, p) => {
      live(u, 0.42);
      u.uSquare.value = 1;
      u.uAirAmt.value = 0.8;
      p.sow(0, new T.Vector3(-0.5, 0.3, 0.8).normalize(), 0, 1.6);
      p.sow(1, new T.Vector3(-0.9, -0.3, -0.2).normalize(), 0, 1.3);
    }, 250);
    // 40: inhabited again.
    add(-2, { seed: 620, style: 2 }, (u, p) => {
      live(u, 0.38);
      u.uAirAmt.value = 1;
      u.uCloud.value = 0.35;
      p.setDye(2);
      p.sow(0, new T.Vector3(0.7, 0.1, 0.7).normalize(), 2, 1.5);
    }, 270);
    const m = makeMoon(1, 44);
    m.position.set(-SLIP + 330, PY + 260, 120);
    this.group.add(m);
  }

  /** Motes near your eyes, so that there's air between you and it. */
  dust(n) {
    const r = rng(8), list = Array.from({ length: n }, () => [r() * 40, r() * 40, r() * 40, 0.018 + r() * 0.03, 1, 0.82, 0.6]);
    this.motes = this.points(list, `
      vec3 c = cameraPosition; p += vec3(sin(uTime * .11 + position.y), -uTime * .16 + sin(uTime * .2 + position.x) * .6, cos(uTime * .09 + position.z) * 1.4);
      p = mod(p - c, 40.) - 20. + c;`);
    this.motes.material.vertexShader = this.motes.material.vertexShader.replace('gl_PointSize = clamp(s, 2., 90.);', 'gl_PointSize = clamp(s, 1., 7.); if (d < .5) gl_PointSize = 0.;').replace('* 2.6;', '* .16 * smoothstep(20., 6., d);');
    this.group.add(this.motes);
  }

  /** `open` is how far the doors are; `slide` how far the cradle has gone down the slip. */
  update(dt, camera, px) {
    this.time += dt;
    this.dome.position.copy(camera.position);
    for (const s of this.sprites) s.material.uniforms.uPx.value = px;
    const w = DOOR.w / 2;
    this.leaves[0].position.x = -w / 2 - this.open * w * 0.99;
    this.leaves[1].position.x = w / 2 + this.open * w * 0.99;
    AIR.uOpen.value = this.open;
    for (const l of this.lifts) {
      l.t += dt * l.speed;
      const s = 0.5 - 0.5 * Math.cos(l.t * Math.PI * 2);
      l.g.position.x = l.x0 + (l.x1 - l.x0) * s;
    }
    const M = new T.Matrix4();
    this.cars.list.forEach(([x, y, z, v], i) => {
      const X = ((x + v * this.time + 3900) % 7800 + 7800) % 7800 - 3900;
      this.cars.mesh.setMatrixAt(i, M.makeTranslation(X, y, z));
    });
    this.cars.mesh.instanceMatrix.needsUpdate = true;
    for (const p of this.others) p.update(dt, 0.008);
    this.jetMat.uniforms.uFlow.value += (this.fill - this.jetMat.uniforms.uFlow.value) * Math.min(1, dt * 3);
    const on = this.jetMat.uniforms.uFlow.value > 0.01;
    for (const j of this.jets) j.visible = on;
  }
}
