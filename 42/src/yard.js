// The hall. It has five full-size worlds in it that anybody has counted, and nobody has reported back on
// the length. Ribs, roof, doors, the slips on either side, and what's outside. All of it is measured in
// yard units, twenty-one kilometres each: a rib is as thick as a county, and every speck of light on the
// walls is somebody's whole town with the kettle on.
import * as T from '../vendor/three.js';
import { AIR, HAZE, LAMPS, NOISE } from './glsl.js';
import { FAR, lit, rng } from './gfx.js';
import { DOOR, HALL, PY, R, SLIP } from './layout.js';
import { C, Kit } from './kit.js';
import { KEY, KEYRGB, LIGHT, makeMoon } from './planet.js';
import { points } from './points.js';
import { DYES, SHELLS } from './state.js';

/** The lamps over the other slips stay on when ours goes off. */
const OTHERS = { value: new T.Color(...KEYRGB) };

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
  float off = dot(d, normalize(vec3(.38, .84, .30))) * 3.4 + gn(d * 3.) * .5, band = exp(-off * off);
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
  constructor(tier, environment) {
    this.scene = new T.Scene();
    this.scene.environment = environment;
    this.scene.environmentIntensity = 0.32;
    this.group = new T.Group();
    this.scene.add(this.group);
    this.open = 0;
    this.time = 0;
    this.fill = 0;
    this.key = new T.DirectionalLight(0xfff0dc, 2.6);
    this.key.position.copy(KEY).multiplyScalar(100);
    this.fillIn = new T.HemisphereLight(0xaebcc4, 0x3a3029, 0.34);
    this.scene.add(this.key, this.fillIn);
    this.sky();
    this.shell();
    this.doors();
    this.ribs();
    this.piers();
    this.arch();
    this.cradle();
    this.lifts_();
    this.traffic(tier);
    this.beams();
    this.neighbours();
  }

  sky() {
    this.dome = new T.Mesh(new T.SphereGeometry(9000, 32, 20), lit({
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
        ${LAMPS}
        void main() {
          float dist = length(vWorld - cameraPosition);
          vec3 v = normalize(cameraPosition - vWorld);
          ${fragment}
          col = vec4(applyHaze(c, vWorld), 1.);
        }`,
    });
    const L = 9000;
    const back = new T.Mesh(new T.PlaneGeometry(L, 720), wall(`
      vec2 q = vWorld.xy;
      float t = gn(vec3(q * .02, 1.)) * .5 + .5;
      vec3 h = hash33(ivec3(ivec2(floor(q / 25.)), 6));
      vec3 c = mix(vec3(.036, .042, .042), vec3(.070, .064, .054), t) * (.62 + .30 * h.x + .55 * smoothstep(-.45, .55, gn(vec3(q * vec2(.13, .016), 21.)) + .4 * gn(vec3(q * .035, 22.))));
      c *= 1. - .5 * line(q.x, 25., .5) - .4 * line(q.y, 25., .5);
      c *= 1. - .25 * line(q.x, 5., .12) - .25 * line(q.y, 5., .12);
      c += towns(q, .5 + .5 * line(q.y - 6., 75., 9.)) * uLamps;
      c += vec3(1., .5, .16) * line(q.y - 6., 75., .10) * 1.1 * uLamps;`));
    back.position.set(0, 30, HALL.back + 2);
    back.rotation.y = Math.PI;
    const front = [];
    const mat = wall(`
      vec2 q = vWorld.xy;
      float t = gn(vec3(q * .015, 4.)) * .5 + .5;
      vec3 h = hash33(ivec3(ivec2(floor(q / vec2(31.25, 40.))), 7));
      vec3 c = mix(vec3(.042, .046, .048), vec3(.074, .064, .053), t) * (.62 + .30 * h.x + .55 * smoothstep(-.45, .55, gn(vec3(q * vec2(.13, .016), 31.)) + .4 * gn(vec3(q * .035, 32.))));
      c *= 1. - .45 * line(q.x, 31.25, .7) - .45 * line(q.y, 40., .7);
      c += vec3(.034, .026, .010) * line(q.x - 125., 250., 10.) * step(.5, fract((q.x + q.y) / 26.)) * smoothstep(-.5, .3, gn(vec3(q * .06, 9.)));
      c *= 1. - .25 * line(q.x, 6.25, .15) - .25 * line(q.y, 8., .15);
      c += towns(q, .35 + .65 * line(q.x, 31.25, 3.)) * uLamps;`);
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
      vec3 h = hash33(ivec3(ivec2(floor(q / 50.)), 8));
      vec3 c = mix(vec3(.040, .040, .040), vec3(.076, .066, .054), t) * (.55 + .5 * w + .28 * h.x) * (1. - .5 * smoothstep(.25, .6, gn(vec3(q * .031, 41.)) + .3 * gn(vec3(q * .11, 42.))));
      float slip = abs(mod(q.x + 625., 1250.) - 625.);
      float pit = smoothstep(238., 232., slip);
      c = mix(c, vec3(.018, .020, .024), pit * .8);
      c += vec3(.55, .32, .06) * smoothstep(3., 1.5, abs(slip - 242.)) * step(.5, fract((q.x + q.y) / 18.)) * .55;
      c += vec3(.16) * smoothstep(2.4, 1.2, abs(slip - 150.));
      c *= 1. - .35 * line(q.x, 50., .4) - .35 * line(q.y, 50., .4);
      c *= 1. - .2 * line(q.x, 10., .15) - .2 * line(q.y, 10., .15);
      c += towns(q + 3., .3 + .7 * line(q.y, 62.5, 6.)) * (1. - pit * .7) * uLamps;
      c += vec3(1., .52, .18) * line(q.y, 62.5, .12) * 1.2 * uLamps * (1. - pit * .4);
      c += vec3(.5, .9, 1.) * smoothstep(1.6, .6, abs(slip - 226.)) * line(q.y + uTime * .8, 40., 1.5) * .8 * uLamps;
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
    // Measured along the curve, or the steep part by the back wall has the same z all the way up.
    const roof = new T.Mesh(g, wall(`
      vec2 q = vec2(vWorld.x, 655. * atan(vWorld.y - 245., vWorld.z + 80.));
      float t = gn(vec3(q * .01, 6.)) * .5 + .5;
      vec3 c = mix(vec3(.022, .026, .028), vec3(.044, .043, .040), t) * (.6 + .8 * smoothstep(-.5, .6, gn(vec3(q * vec2(.21, .03), 11.))));
      c *= 1. - .5 * line(q.x, 31.25, .8) - .4 * line(q.y, 31.25, .8);
      // Glazing, some of it clean.
      float bay = step(.60, fract(q.y / 210. + .22)) * step(.12, fract(q.x / 125.)) * step(fract(q.x / 125.), .88);
      vec3 h = hash33(ivec3(ivec2(floor(q / vec2(15.625, 14.))), 3));
      c *= 1. - .3 * line(q.x, 3.90625, .10) - .3 * line(q.y, 3.5, .10);
      c += towns(q, .12 + .5 * line(q.x, 125., 9.)) * .8 * uLamps;
      // Daylight of a sort comes down through it: old glass, a few panes newer than the rest, soot run down from the bars, and one or two gone.
      float soot = smoothstep(-.35, .55, gn(vec3(q * vec2(.34, .035), 5.)) + .5 * gn(vec3(q * .05, 15.))), pane = .80 + .28 * h.y * h.y;
      pane *= mix(1., .12, step(.965, h.z)) * (.72 + .28 * smoothstep(0., .35, fract(q.y / 14.)));
      c += bay * mix(vec3(.40, .52, .58), vec3(.55, .62, .60), h.x) * pane * mix(.42, 1.12, soot) * (1. - .88 * line(q.x, 15.625, .45)) * (1. - .88 * line(q.y, 14., .45)) * (1. - .35 * line(q.x, 5.2, .10)) * 1.55;`));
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
    // Down the back wall to the floor: lattice, like everything else here that was paid for by weight.
    const top = Yard.curve(0)[1], steps = 14, down = (i) => top + (HALL.floor - top) * i / steps, o = { square: true, rough: 0.7, metal: 0.4 };
    for (const x of [-7, 7]) for (const z of [HALL.back - 1, HALL.back - 21]) k.bar([x, top + 4, z], [x, HALL.floor, z], 5, C.dkmint, o);
    for (let i = 0; i < steps; i++) {
      for (const x of [-7, 7]) k.bar([x, down(i), HALL.back - (i % 2 ? 1 : 21)], [x, down(i + 1), HALL.back - (i % 2 ? 21 : 1)], 2.4, C.dkmint, o);
      k.bar([-7, down(i), HALL.back - 21], [7, down(i + 1), HALL.back - 21], 1.8, C.dkmint, o);
      k.bar([-7, down(i), HALL.back - 21], [7, down(i), HALL.back - 21], 2.4, C.dkmint, o);
    }
    const rib = k.geometry('plain'), n = 49;
    const m = new T.InstancedMesh(rib, FAR.plain, n), M = new T.Matrix4();
    for (let i = 0; i < n; i++) m.setMatrixAt(i, M.makeTranslation((i - (n - 1) / 2) * 125, 0, 0));
    m.frustumCulled = false;
    this.group.add(m);

    // Lamps under every rib.
    const lamps = [];
    for (let i = 0; i < n; i++) for (let j = 1; j < 22; j += 2) {
      const p = at(j, 36);
      for (let q = -3; q <= 3; q++) lamps.push([(i - (n - 1) / 2) * 125 + (q % 2) * 7, p[1] + (q * 7 % 5) * 0.8, p[2] + q * 5.6, q ? 1.1 : 3.4, 1, 0.62 + (q & 1) * 0.12, 0.28]);
    }
    for (let k2 = -2; k2 <= 2; k2++) {
      for (let j = 0; j <= 10; j++) for (const s of [-1, 1]) lamps.push([k2 * SLIP + s * (DOOR.w / 2 + 12), DOOR.lo + j * 86, DOOR.z + 12, 6, 1, 0.18, 0.08]);
    }
    this.group.add(points(lamps));
  }

  doors() {
    this.leaves = [];
    for (let k = -2; k <= 2; k++) {
      const text = String(42 + k), w = DOOR.w / 2, h = DOOR.hi - DOOR.lo;
      [0, 1].forEach((side) => {
        const m = new T.Mesh(new T.BoxGeometry(w, h, 16), lit({
          uniforms: { ...LIGHT, uNum: { value: numeral(text[side]) } },
          fragment: `${NOISE} ${LAMPS} uniform sampler2D uNum; uniform vec3 uKeyDir, uKey;
            float line(float x, float every, float w) { float f = abs(fract(x / every - .5) - .5) * every; float a = fwidth(x); return smoothstep(w + a, w - a * .5, f) * min(1., w * 2. / max(a, 1e-3)); }
            void main() {
              vec2 q = vOwn.xy;
              float t = gn(vec3(q * .02, ${k}.)) * .5 + .5, s = gn(vec3(q * vec2(.09, .012), 3.)) * .5 + .5;
              vec3 c = mix(vec3(.11, .165, .145), vec3(.145, .195, .165), t) * (.65 + .5 * s);
              vec2 u = vec2(q.x / ${w}. + .5, q.y / ${w}. + .5 );
              float n = texture(uNum, clamp(u, 0., 1.)).r;
              c = mix(c, vec3(.62, .57, .44) * (.6 + .5 * s), smoothstep(.35, .6, n) * (.72 + .28 * smoothstep(.3, .5, gn(vec3(q * .05, 9.)) * .5 + .5)));
              c *= (1. - .5 * line(q.x, 62.5, 1.2) - .4 * line(q.y, 61.4, 1.2)) * (1. - .22 * line(q.x, 7.8125, .15) - .22 * line(q.y, 7.675, .15));
              float hz = smoothstep(-${(h / 2 - 46).toFixed(1)}, -${(h / 2 - 44).toFixed(1)}, -q.y * -1.);
              c = mix(mix(vec3(.45, .28, .03), vec3(.02), step(.5, fract((q.x + q.y) / 44.))) * (.6 + .5 * s), c, hz);
              float light = .42 + .30 * smoothstep(-300., 400., vWorld.y);
              if (abs(vN.x) > .5) { c = vec3(.5, .55, .6) * uOpen; light = 1.; }
              c = c * light + towns(q, .25 + .5 * line(q.y, 61.4, 5.)) * .8 * uLamps * step(.5, abs(vN.z));
              col = vec4(applyHaze(c, vWorld), 1.);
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
    const m = new T.InstancedMesh(g, FAR.plain, spots.length), M = new T.Matrix4();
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
      for (let q = 0; q < 6; q++) {
        const c = a + (b - a) * q / 6;
        lamps.push([...P(c, rad - 2.4, 12), q ? 0.7 : 2, 1, 0.66, 0.3], [...P(c, rad + 22.4, 12), q ? 0.6 : 1.6, 1, 0.8, 0.5]);
      }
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
    const g = k.build({ cast: false, receive: false, mats: FAR });
    this.group.add(g, points(lamps));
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
    this.bogie = k.build({ cast: false, receive: false, mats: FAR });
    this.group.add(this.bogie);
  }

  /** The next bits of crust, coming along on chains: each about the size of Peru. */
  lifts_() {
    this.lifts = [];
    const slab = (seed) => {
      const g = new T.CylinderGeometry(1, 0.94, 1, 40, 5), p = g.attributes.position, q = rng(seed), lobes = Array.from({ length: 5 }, () => [q() * 6.28, q()]);
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), r = 1 + lobes.reduce((t, [o, k], j) => t + Math.sin(a * (j + 2) + o) * k * 0.09, 0), d = x * x + z * z;
        p.setXYZ(i, x * r, y - d * 1.1, z * r);
      }
      g.computeVertexNormals();
      return g;
    };
    const make = (x0, x1, z, drop, speed, size, seed) => {
      const k = new Kit(), o = { rough: 0.85, metal: 0.25 }, lamps = [], q = rng(seed + 50);
      k.add(slab(seed), 0, drop, z, 0x5a2c1e, { ...o, s: [size, 5, size * 0.72] });
      k.add(slab(seed), 0, drop + 2.6, z, 0x6e5a48, { ...o, s: [size * 0.97, 1.4, size * 0.70] });
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) k.bar([a * size * 0.62, drop - 1, z + b * size * 0.42], [a * 3, drop + 62, z + b * 3], 0.22, C.black, { seg: 5 });
      for (const c of [-3, 3]) k.bar([c, drop + 62, z], [c, 640, z], 0.35, C.black, { seg: 5 });
      k.box(12, 4, 12, 0, drop + 60, z, C.yellow, { ...o, dark: 0.7 });
      for (let i = 0; i < 70; i++) {
        const a = q() * 6.28, m = Math.sqrt(q()) * 0.9;
        lamps.push([Math.cos(a) * m * size, drop + 3.6 - m * m * 5, z + Math.sin(a) * m * size * 0.7, 0.5 + q() * 0.5, 1, 0.7, 0.36]);
      }
      const g = k.build({ cast: false, receive: false, mats: FAR });
      g.add(points(lamps));
      this.group.add(g);
      this.lifts.push({ g, x0, x1, speed, t: Math.abs(x0 % 7) / 7 });
    };
    make(-900, -420, 60, 452, 0.0021, 46, 3);
    make(330, 1000, -170, 470, 0.0017, 60, 8);
    make(1400, 2100, 100, 430, 0.0015, 52, 5);
    make(-2100, -1400, 40, 440, 0.0016, 58, 11);
  }

  /** Things going along the viaducts. From here it takes them all shift to get anywhere. */
  traffic(tier) {
    const k = new Kit(), lines = [[-150, -560], [-90, 505], [120, -690], [250, 520]];
    for (const [y, z] of lines) {
      k.box(8000, 1.2, 3, 0, y - 3, z, C.iron, { bevel: 0.2, metal: 0.4 });
      for (let x = -3900; x < 3900; x += 39) k.box(0.9, 9, 1.6, x, y - 12, z, C.iron, { bevel: 0.2, metal: 0.4 });
    }
    this.group.add(k.build({ cast: false, receive: false, mats: FAR }));
    const r = rng(4), n = tier.name === 'low' ? 200 : 700, cars = [];
    for (let i = 0; i < n; i++) {
      const [y, z] = lines[i % 4], back = r() < 0.5;
      cars.push([r() * 7000 - 3500, y + (back ? 0.4 : -0.4), z + (back ? 1 : -1), 0.5 + r() * 0.5, 1, back ? 0.80 : 0.34, back ? 0.52 : 0.14]);
    }
    this.group.add(points(cars, 'float s_ = position.z - floor(position.z / 5.) * 5. > 2. ? 1. : -1.; p.x = mod(p.x + 3900. + s_ * uTime * (1.2 + size), 7800.) - 3900.;'));
  }

  beams() {
    const m = lit({
      transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { uTone: { value: new T.Color(1, 0.86, 0.62) } },
      fragment: `uniform vec3 uTone; void main() {
        vec3 v = normalize(cameraPosition - vWorld); float f = abs(dot(vN, v));
        float a = pow(f, 2.4) * pow(max(vUv.y, 0.), 1.5) * smoothstep(60., 320., length(vWorld - cameraPosition));
        col = vec4(uTone * a * .17 * uLamps * exp(-length(vWorld - cameraPosition) * uHzD * .6), 1.); }`,
    });
    this.beamMat = m;
    const lamps = [];
    for (const [x, y, z, tx, ty, tz] of [[-430, 600, -120, -120, 300, -190], [-170, 640, -60, -30, 330, -140], [210, 640, -60, 70, 330, -130], [470, 600, -140, 130, 290, -200], [-860, 600, 60, -640, -120, 40], [880, 600, 40, 660, -120, 60]]) {
      const a = new T.Vector3(x, y, z), b = new T.Vector3(tx, ty, tz), d = b.clone().sub(a), l = d.length();
      const c = new T.Mesh(new T.CylinderGeometry(7, 78, l, 40, 1, true), m);
      c.position.copy(a).add(b).multiplyScalar(0.5);
      c.quaternion.setFromUnitVectors(new T.Vector3(0, -1, 0), d.normalize());
      c.renderOrder = 6;
      this.group.add(c);
      lamps.push([x, y, z, 26, 1.6, 1.3, 0.9]);
    }
    this.group.add(points(lamps));
  }

  /** Other people's worlds, seen from too far off to need more than one ball each. */
  neighbours() {
    const add = (k, radius, o) => {
      const g = new T.Group(), m = new T.Mesh(o.square ? new T.BoxGeometry(1.62, 1.62, 1.62, 24, 24, 24) : new T.SphereGeometry(1, 96, 64), new T.ShaderMaterial({
        glslVersion: T.GLSL3, uniforms: {
          ...AIR, ...LIGHT, uKey: OTHERS, uSeed: { value: o.seed }, uSea: { value: o.sea ?? 0 }, uAirAmt: { value: o.air ?? 0 }, uCloud: { value: o.cloud ?? 0 }, uFrame: { value: o.frame ?? 0 }, uTowns: { value: o.towns ?? 0 }, uSquare: { value: o.square ? 1 : 0 },
          uA: { value: new T.Vector3(...SHELLS[o.shell ?? 0].a) }, uB: { value: new T.Vector3(...SHELLS[o.shell ?? 0].b) }, uDeep: { value: new T.Vector3(...DYES[o.dye ?? 0].deep) }, uShallow: { value: new T.Vector3(...DYES[o.dye ?? 0].shallow) },
        },
        vertexShader: 'varying vec3 vD; varying vec3 vN; varying vec3 vWorld; varying mat3 vM; void main() { vD = position; vM = mat3(modelMatrix); vN = normalize(vM * normal); vec4 w = modelMatrix * vec4(position, 1.); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: `precision highp float; precision highp int; out vec4 col; varying vec3 vD; varying vec3 vN; varying vec3 vWorld; varying mat3 vM;
          uniform float uSeed, uSea, uAirAmt, uCloud, uFrame, uTowns, uSquare; uniform vec3 uA, uB, uDeep, uShallow, uKeyDir, uKey, uFill;
          ${NOISE} ${HAZE} ${LAMPS}
          float land(vec3 p) { vec3 w = vec3(gn(p * 1.7 + 4.), gn(p * 1.7 + 9.), gn(p * 1.7 + 14.)); return fbm(p * 1.5 + w * .5 + uSeed, 7) * 1.4 + .5; }
          void main() {
            vec3 d = normalize(vD), n = normalize(vN), v = normalize(cameraPosition - vWorld); float mu = max(dot(n, uKeyDir), 0.), day = smoothstep(-.1, .3, dot(n, uKeyDir));
            vec3 c;
            if (uFrame > .5) {
              // Mostly frame. They've been on it since before there was a Tuesday.
              vec2 big = plates(d * 3.7 + uSeed); float on = step(big.y, .40), bar = smoothstep(.055, .035, big.x);
              float vein = fbm(d * 7. + uSeed + uTime * .004, 5) + .5;
              // It's got a skin on it, like custard: nearly black, cracked, and still going underneath.
              vec3 wa = d * 9. + uSeed; wa = vec3(gn(wa), gn(wa + 5.), gn(wa + 11.)) * .10 + vec3(0., uTime * .0003, 0.);
              vec2 raft = plates((d + wa) * 15. + uSeed), chip = plates((d + wa * 1.6) * 47. + uSeed);
              float warm = smoothstep(.36, .78, vein) * (.45 + .55 * raft.y), split = exp(-raft.x * mix(34., 9., warm)) + .45 * warm * exp(-chip.x * 20.);
              float heat = clamp(split * (.35 + 1.1 * warm) + warm * warm * .30, 0., 1.3);
              vec3 fire = vec3(.020, .012, .010) + vec3(2.6, .30, .022) * heat * heat + vec3(3.4, 1.9, .55) * pow(heat, 5.); fire *= .42 + .58 * max(dot(n, v), 0.);
              vec3 skin = mix(vec3(.17, .055, .034), vec3(.13, .14, .145), step(.24, big.y)) * (.7 + .6 * vein);
              c = mix(fire * .85, skin * (uKey * mu * .318 + uFill * .3), max(on, bar));
              vec2 q = vec2(atan(d.x, d.z), asin(d.y)) * ${R.toFixed(1)}; c += towns(q, .55) * uLamps * max(on, bar);
            } else {
              float h = land(d), e = .012; vec3 g = vec3(land(d + vec3(e, 0., 0.)), land(d + vec3(0., e, 0.)), land(d + vec3(0., 0., e))) - h;
              g = vM * (g / e) / length(vM[0]); g -= n * dot(g, n);
              float dry = step(uSea, h), ice = smoothstep(.84, .93, abs(d.y) + (h - .5) * .2) * step(uSquare, .5);
              float lush = smoothstep(-.12, .22, gn(d * 3.1 + uSeed + 7.) + (1. - abs(d.y)) * .1);
              vec3 ground = mix(mix(vec3(.30, .22, .14), vec3(.21, .165, .13), smoothstep(.62, .8, h)), mix(uA, uB, clamp(fbm(d * 9. + uSeed, 4) + .5, 0., 1.)), lush * smoothstep(.82, .66, h));
              vec3 sea = mix(uDeep, uShallow, exp((h - uSea) * 15.) * .8);
              c = mix(mix(sea, ground, dry), vec3(.72, .78, .86), ice);
              vec3 nn = normalize(n - g * .055 * dry); float glint = pow(max(dot(reflect(-v, n), uKeyDir), 0.), 60.) * (1. - dry) * (1. - ice);
              c = c * (uKey * max(dot(nn, uKeyDir), 0.) * .318 + uFill * .10) + uKey * glint * .5;
              vec3 p = d * 2.6 + uSeed * 1.7; p += .55 * vec3(gn(p * 1.3), gn(p * 1.3 + 5.), gn(p * 1.3 + 11.));
              float cl = smoothstep(.62 - uCloud * .5, .98 - uCloud * .5, fbm(p * vec3(1., 1.7, 1.), 7) * 1.25 + .5);
              c = mix(c, uKey * .30 * max(dot(n, uKeyDir), 0.) + uFill * .05, cl * step(.001, uCloud) * .94);
              vec2 q = vec2(atan(d.x, d.z), asin(d.y)) * ${R.toFixed(1)}; c += towns(q, .9) * uTowns * (1. - day) * dry * (1. - cl) * 1.4;
              float rim = pow(1. - max(dot(n, v), 0.), 3.2) * step(uSquare, .5);
              c = mix(c, uKey * vec3(.09, .17, .30) * (.25 + day), (.10 + .75 * rim) * uAirAmt * (.15 + .85 * day));
            }
            col = vec4(applyHaze(c, vWorld), 1.);
          }`,
      }));
      m.scale.setScalar(radius);
      g.add(m);
      if (o.air && !o.square) {
        const halo = new T.Mesh(new T.SphereGeometry(1, 96, 48), new T.ShaderMaterial({
          glslVersion: T.GLSL3, transparent: true, depthWrite: false, side: T.BackSide, blending: T.AdditiveBlending, uniforms: { ...AIR, ...LIGHT, uKey: OTHERS },
          vertexShader: 'varying vec3 vN; varying vec3 vWorld; void main() { vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
          fragmentShader: `precision highp float; out vec4 col; varying vec3 vN; varying vec3 vWorld; uniform vec3 uKeyDir, uKey; ${HAZE} void main() { vec3 n = normalize(vN), v = normalize(cameraPosition - vWorld); float k = max(-dot(n, v), 0.); col = vec4(uKey * vec3(.10, .20, .38) * smoothstep(0., .20, k) * pow(k * 4.4, 3.) * smoothstep(-.2, .4, dot(n, uKeyDir)) * exp(-length(vWorld - cameraPosition) * uHzD), 1.); }`,
        }));
        halo.scale.setScalar(radius * 1.022);
        g.add(halo);
      }
      g.position.set(k * SLIP, PY, 0);
      this.group.add(g);
      this.others.push({ m, turn: o.turn ?? 0.0012 });
      return g;
    };
    this.others = [];
    // 41: finished, ringed, waiting for its paperwork.
    const a = add(-1, 235, { seed: 31.1, sea: 0.46, air: 1, cloud: 0.55, dye: 1, shell: 1 });
    const ring = new T.Mesh(new T.RingGeometry(290, 445, 192, 1), lit({
      side: T.DoubleSide, transparent: true, depthWrite: false, uniforms: { ...LIGHT, uMid: { value: new T.Vector3(-SLIP, PY, 0) } },
      fragment: `${NOISE} uniform vec3 uKeyDir, uMid; void main() { float r = length(vOwn.xy); float b = gn(vec3(r * .09, 1., 1.)) * .5 + .5, f = gn(vec3(r * .6, 2., 5.)) * .5 + .5, h = gn(vec3(r * 3.1, 8., 5.)) * .5 + .5;
        float a = smoothstep(290., 300., r) * smoothstep(445., 432., r) * smoothstep(.22, .5, b) * (.55 + .3 * f + .3 * h);
        vec3 o = vWorld - uMid; float t = dot(o, uKeyDir); float shade = t < 0. ? smoothstep(228., 242., length(o - uKeyDir * t)) : 1.;
        col = vec4(applyHaze(mix(vec3(.62, .48, .32), vec3(.80, .74, .62), f) * (.08 + .77 * shade), vWorld), a * .9); }`,
    }));
    ring.rotation.set(-1.22, 0.24, 0);
    a.add(ring);
    add(1, R, { seed: 7.7, frame: 1, turn: 0.0006 });
    // 44: the client was very clear about the shape.
    add(2, 262, { seed: 90.5, sea: 0.44, square: true, air: 0.4, cloud: 0.4 });
    // 40: inhabited again.
    add(-2, 270, { seed: 62, sea: 0.42, air: 1, cloud: 0.35, dye: 2, shell: 2, towns: 1 });
    const m = makeMoon(1, 44);
    m.position.set(-SLIP + 330, PY + 260, 120);
    this.group.add(m);
  }

  /** `open` is how far the doors are; `slide` how far the cradle has gone down the slip. */
  update(dt, camera) {
    this.time += dt;
    this.dome.position.copy(camera.position);
    const w = DOOR.w / 2;
    this.leaves[0].position.x = -w / 2 - this.open * w * 0.99;
    this.leaves[1].position.x = w / 2 + this.open * w * 0.99;
    AIR.uOpen.value = this.open;
    for (const l of this.lifts) {
      l.t += dt * l.speed;
      const s = 0.5 - 0.5 * Math.cos(l.t * Math.PI * 2);
      l.g.position.x = l.x0 + (l.x1 - l.x0) * s;
    }
    for (const o of this.others) o.m.rotation.y += dt * o.turn;
    this.jetMat.uniforms.uFlow.value += (this.fill - this.jetMat.uniforms.uFlow.value) * Math.min(1, dt * 3);
    const on = this.jetMat.uniforms.uFlow.value > 0.01;
    for (const j of this.jets) j.visible = on;
  }
}
