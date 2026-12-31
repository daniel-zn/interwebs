// Things overhead. Flocks that belong to a stretch of country and go round it: little dark ones that pour
// about like smoke, white ones that hang over the shore, big grey ones that go across in a line because
// they're going somewhere, and some that would rather walk, until you turn up.
//
// Where a bird is depends only on the time and which bird it is, so the card can work that out for itself,
// flapping included. All that's done here is deciding which flocks are about, and who's on the ground.
import * as T from '../vendor/three.js';
import { AIR, HAZE } from './glsl.js';
import { hash3 } from './meadow.js';
import { Anchor, RAD, add, dot, len, mul, unit } from './sphere.js';

const FLOCKS = 6, CELL = 780, SIDE = Math.round(RAD * Math.PI / 2 / CELL), TAU = Math.PI * 2;
/** n: how many. span: wingtip to wingtip, metres. fast: metres a second. wide: how big a circle. up: how high. loose: how far apart. beat: flaps a second. lazy: how much of the time it can't be bothered. */
export const KINDS = [
  { id: 'smoke', n: 170, span: 0.42, fast: 14, wide: 62, up: 40, loose: 17, beat: 7.5, lazy: 0.25, tone: [[0.030, 0.028, 0.035], [0.048, 0.042, 0.042], [0.022, 0.022, 0.028], [0.42, 0.30, 0.10]], call: 'twitter' },
  { id: 'shore', n: 13, span: 1.25, fast: 8.5, wide: 42, up: 19, loose: 17, beat: 2.3, lazy: 0.78, tone: [[0.33, 0.36, 0.40], [0.82, 0.82, 0.80], [0.035, 0.036, 0.042], [0.72, 0.42, 0.06]], call: 'mew' },
  { id: 'line', n: 15, span: 1.75, fast: 15, wide: 900, up: 95, loose: 2.0, beat: 3.1, lazy: 0.06, tone: [[0.155, 0.135, 0.115], [0.44, 0.41, 0.37], [0.030, 0.027, 0.026], [0.06, 0.05, 0.05]], call: 'honk' },
  { id: 'walk', n: 18, span: 0.82, fast: 10, wide: 34, up: 13, loose: 11, beat: 3.8, lazy: 0.35, tone: [[0.075, 0.082, 0.100], [0.27, 0.23, 0.21], [0.020, 0.021, 0.027], [0.30, 0.27, 0.22]], call: 'chack' },
];
/** near: how many of the good ones there are, for the flocks you could count the feathers of. */
const LIMITS = { low: { near: 20, birds: 80, flocks: 3, reach: 420 }, medium: { near: 50, birds: 190, flocks: 5, reach: 700 }, high: { near: 90, birds: 330, flocks: 6, reach: 950 } };

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const near = (x, to, dt, rate) => to + (x - to) * Math.exp(-dt * rate);

// ---------------------------------------------------------------- one bird, a metre from tip to tip

function shape(fine = true) {
  const pos = [], nor = [], fold = [], part = [], idx = [];
  const put = (p, n, f, q) => {
    pos.push(...p);
    nor.push(...n);
    fold.push(...f);
    part.push(...q);
    return pos.length / 3 - 1;
  };
  // Beak to tail, turned on a lathe that isn't quite round. [z, y, half width, half height]
  const rings = [[0.285, 0.022, 0.001, 0.001], [0.252, 0.027, 0.010, 0.010], [0.232, 0.031, 0.019, 0.020], [0.205, 0.036, 0.030, 0.031], [0.172, 0.034, 0.033, 0.034], [0.138, 0.022, 0.033, 0.035], [0.085, 0.008, 0.050, 0.052], [0.015, 0.000, 0.060, 0.060], [-0.070, 0.000, 0.052, 0.050], [-0.145, 0.006, 0.031, 0.028], [-0.200, 0.010, 0.012, 0.010]].filter((_, i) => fine || [0, 3, 7, 10].includes(i)), N = fine ? 9 : 4;
  rings.forEach(([z, y, w, h], j) => {
    for (let i = 0; i <= N; i++) {
      const a = i / N * TAU, [q, r] = [rings[Math.max(0, j - 1)], rings[Math.min(rings.length - 1, j + 1)]], lean = -(r[2] - q[2]) / (r[0] - q[0] || 1), n = unit([Math.sin(a) * h, -Math.cos(a) * w, lean * 0.05 + (j ? 0 : 0.05)]), p = [Math.sin(a) * w, y - Math.cos(a) * h, z];
      put(p, n, p, [j < 2 ? 3 : 0, Math.cos(a), 0, z]);
    }
  });
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < N; i++) {
    const a = j * (N + 1) + i, b = a + N + 1;
    idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  // Tail: opened out like a hand of cards to steer with.
  const root = put([0, 0.014, -0.150], [0, 1, 0], [0, 0.014, -0.150], [1, 0, 0, 0]);
  let last = -1;
  for (let i = 0; i <= 6; i += fine ? 1 : 3) {
    const a = (i / 6 - 0.5) * 1.05, k = put([Math.sin(a) * 0.150, 0.010, -0.150 - Math.cos(a) * 0.160], [0, 1, 0], [Math.sin(a) * 0.045, 0.006, -0.150 - Math.cos(a) * 0.165], [1, 1, 0, i]);
    if (last >= 0) idx.push(root, last, k);
    last = k;
  }
  // Wings. Eight ribs, three deep; and where each of those goes when they're put away.
  const S = fine ? 8 : 3, D = fine ? 2 : 1;
  for (const s of [1, -1]) {
    const from = pos.length / 3;
    for (let i = 0; i <= S; i++) {
      const t = i / S, x = 0.045 + t * 0.455, bow = Math.sin(t * Math.PI * 0.62), front = 0.095 + 0.050 * bow - 0.155 * Math.max(0, t - 0.45) ** 1.35 * 2.2, chord = 0.170 * (1 - 0.18 * t) * (t > 0.7 ? Math.sqrt(Math.max(0.03, 1 - ((t - 0.7) / 0.305) ** 2.4)) : 1);
      for (let j = 0; j <= D; j++) {
        const u = j / D, p = [s * x, 0.030 + (fine && j === 1 ? 0.014 * (1 - t * 0.7) : 0), front - chord * u];
        const back = 0.075 - 0.31 * t ** 0.8 - u * 0.055 * (1 - t), f = [s * (0.052 - 0.010 * u - 0.032 * t * t + 0.008 * Math.sin(t * 3)), 0.042 - u * 0.050 * (1 - 0.6 * t) - 0.012 * t, back];
        put(p, unit([0, 1, (0.5 - u) * 0.5]), f, [2, t, u, s]);
      }
    }
    for (let i = 0; i < S; i++) for (let j = 0; j < D; j++) {
      const a = from + i * (D + 1) + j, b = a + D + 1;
      if (s > 0) idx.push(a, a + 1, b, b, a + 1, b + 1);
      else idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  // Legs, for when it comes to that.
  if (fine) for (const s of [1, -1]) {
    const x = s * 0.024, k = pos.length / 3;
    for (const [a, b, c] of [[-0.004, -0.045, 0.0], [0.004, -0.045, 0.0], [-0.003, -0.128, 0.006], [0.003, -0.128, 0.006], [-0.016, -0.130, 0.045], [0.016, -0.130, 0.045]]) put([x + a * 0.5, -0.040 + (b + 0.045) * 0.15, -0.06 - (b + 0.045) * 0.9], [0, 0.3, 1], [x + a, b, c], [3, 0, 0, 0]);
    idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3, k + 2, k + 4, k + 3, k + 3, k + 4, k + 5);
  }
  const g = new T.InstancedBufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  g.setAttribute('aFold', new T.Float32BufferAttribute(fold, 3));
  g.setAttribute('aPart', new T.Float32BufferAttribute(part, 4));
  g.setIndex(idx);
  return g;
}

const FLY = /* glsl */`
attribute vec3 aFold; attribute vec4 aPart, iF, iG;
uniform mat4 uBase[${FLOCKS}]; uniform vec4 uWay[${FLOCKS}], uHow[${FLOCKS}], uBeat[${FLOCKS}]; // [round, up, loose, kind], [time, in the air, how fast that's changing, size], [flaps, laziness, speed, fade]
varying vec4 vPart; varying vec3 vWorld; varying vec4 vWho; varying float vPut;
/** The way the whole flock goes. */
vec3 way(int f, float t) {
  vec4 w = uWay[f];
  if (w.w > 1.5 && w.w < 2.5) return vec3(0., w.y + 6. * sin(t * .05), t * uBeat[f].z);
  float a = t * uBeat[f].z / (w.x * 1.25);
  return vec3(cos(a) + .34 * cos(a * 2.3 + 1.), 0., sin(a) + .34 * sin(a * 1.7 + 2.)) * w.x + vec3(0., w.y * (1. + .35 * sin(a * 1.37 + .6)), 0.);
}
/** Where bird iF is, t seconds in. */
vec3 bird(int f, float t, float air) {
  vec4 w = uWay[f]; vec3 r = iF.yzw * 2. - 1.; vec3 p;
  if (w.w > 1.5 && w.w < 2.5) {
    // Two lines that meet at whoever's turn it is.
    float k = floor(iF.y * 64. + .5), rank = ceil(k * .5), side = mod(k, 2.) < .5 ? 1. : -1.;
    p = way(f, t) + vec3(side * rank * w.z + .5 * sin(t * .31 + r.y * 9.), -.10 * rank + .6 * sin(t * .23 + r.z * 9.), -rank * w.z * 1.15 + .8 * sin(t * .19 + r.y * 5.));
  } else {
    float lag = r.x * w.z * 1.4 / uBeat[f].z; vec3 s = vec3(sin(t * .43 + r.y * 7.), sin(t * .37 + r.z * 8.), cos(t * .40 + r.x * 6.));
    float pour = w.w < .5 ? .55 + .45 * sin(t * .5 + r.x * 1.5) : 1.;
    p = way(f, t - lag) + (vec3(r.y, r.z * .55, r.x) * .75 + s * vec3(.45, .22, .45)) * w.z * pour;
  }
  float a = clamp(air * 1.45 - iF.z * .45, 0., 1.), e = a * a * (3. - 2. * a);
  vec3 g = iG.xyz; g.xz += vec2(sin(iG.w), cos(iG.w)) * .10 * sin(floor(t * .23 + iF.y * 5.) * 2.1); // It's been over there. Now it's over here.
  p.y = max(p.y, iG.y + 2.5);
  return mix(g, p, e) + vec3(0., sin(a * 3.1416) * 1.5, 0.);
}
void place(out vec3 q, out vec3 n) {
  int f = int(iF.x + .5); vec4 w = uWay[f], h = uHow[f], b = uBeat[f]; float t = h.x, d = .06, a = clamp(h.y * 1.45 - iF.z * .45, 0., 1.);
  float put = 1. - smoothstep(.0, .10, a), size = h.w * (.90 + .2 * iF.w) * b.w; // Put down, and put away.
  vec3 p0 = bird(f, t, h.y), p1 = bird(f, t + d, h.y + h.z * d), p2 = bird(f, t - d, h.y - h.z * d), v = (p1 - p2) / (2. * d), acc = (p1 + p2 - 2. * p0) / (d * d);
  float still = 1. - smoothstep(.2, 1.2, length(v)); vec3 stand = vec3(sin(iG.w), 0., cos(iG.w));
  vec3 z = normalize(mix(v + vec3(0., .001, 0.), stand, put)); z.y *= mix(.8, 0., put); z = normalize(z);
  vec3 up = normalize(vec3(0., 9.8, 0.) + acc * vec3(1., 0., 1.) * 1.1 * (1. - put)), x = normalize(cross(up, z)), y = cross(z, x);
  // Flap a bit, glide a bit; flap harder if it's uphill.
  float climb = clamp(v.y * .35, -.6, 1.), lazy = clamp(smoothstep(1. - b.y * 1.6 - .3, 1. - b.y * 1.6 + .3, sin(t * .7 + iF.y * 40.) * .5 + .5) - climb, 0., 1.) * smoothstep(.75, 1., a);
  float beat = t * b.x * 6.283 * (.92 + .16 * iF.w) + iF.y * 90., amp = mix(.62, .035, lazy) * (1. + .3 * climb), at = aPart.y;
  vec3 l = position; n = normal; vec3 rest = aFold;
  if (aPart.x > 1.5 && aPart.x < 2.5) {
    float s = sign(l.x), in_ = min(at, .42), out_ = max(at - .42, 0.), th = sin(beat) * amp + .10 + .06 * lazy, ph = sin(beat - .95) * amp * 1.25 - .02 - .10 * lazy;
    float cx = .045 + cos(th) * in_ * .455 + cos(th + ph) * out_ * .455, cy = sin(th) * in_ * .455 + sin(th + ph) * out_ * .455, tw = -cos(beat) * amp * .5 * at;
    float e = l.z - .04; l = vec3(s * cx, l.y + cy + e * tw, l.z - out_ * abs(sin(beat - .95)) * amp * .10);
    float g = at < .42 ? th : th + ph; n = normalize(vec3(-s * sin(g), cos(g), n.z - tw));
    n = mix(n, vec3(s, .35, -.1), put);
  } else if (aPart.x > .5 && aPart.x < 1.5) l.x *= mix(1.15, .55, lazy * .6);
  l = mix(l, rest, put);
  // On the ground: look down, look up, as if it were all one movement.
  float peck = put * smoothstep(.55, .75, sin(t * (1.1 + iF.w) + iF.y * 30.)), lean = put * (.28 - 1.05 * peck);
  if (put > .01 && aPart.x != 3. || l.z > .2) { float c = cos(lean), s = sin(lean); vec3 o = vec3(0., -.045, 0.); l -= o; l.yz = vec2(l.y * c + l.z * s, l.z * c - l.y * s); l += o; n.yz = vec2(n.y * c + n.z * s, n.z * c - n.y * s); }
  l.y += put * .130;
  mat3 m = mat3(uBase[f]); q = (uBase[f] * vec4(p0 + (x * l.x + y * l.y + z * l.z) * size, 1.)).xyz; n = m * (x * n.x + y * n.y + z * n.z); vPut = put;
}`;

function feathers() {
  const u = {
    uBase: { value: Array.from({ length: FLOCKS }, () => new T.Matrix4()) }, uWay: { value: Array.from({ length: FLOCKS }, () => new T.Vector4()) }, uHow: { value: Array.from({ length: FLOCKS }, () => new T.Vector4()) },
    uBeat: { value: Array.from({ length: FLOCKS }, () => new T.Vector4()) }, uTone: { value: Array.from({ length: KINDS.length * 4 }, (_, i) => new T.Vector3(...KINDS[i >> 2].tone[i & 3])) },
  };
  const m = new T.MeshStandardMaterial({ roughness: 0.7, metalness: 0, side: T.DoubleSide });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, AIR, u);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${FLY}`)
      .replace('#include <beginnormal_vertex>', 'vec3 q_, n_; place(q_, n_); vec3 objectNormal = n_;')
      .replace('#include <begin_vertex>', 'vec3 transformed = q_;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWorld = (modelMatrix * vec4(transformed, 1.)).xyz; vPart = aPart; vWho = vec4(uWay[int(iF.x + .5)].w, iF.yzw);');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${HAZE}\nuniform vec3 uTone[${KINDS.length * 4}]; varying vec4 vPart; varying vec3 vWorld; varying vec4 vWho; varying float vPut;`)
      .replace('#include <color_fragment>', `{
        int k = int(vWho.x + .5) * 4; vec3 back = uTone[k], front = uTone[k + 1], tip = uTone[k + 2], c;
        if (vPart.x > 2.5) c = uTone[k + 3];
        else if (vPart.x > 1.5) {
          float s = vPart.y, d = vPart.z, q = fract(s * 13.);
          if (vPut < .5 && s > .55 && d > .72 && abs(q - .5) > .5 - (d - .72) * .9) discard; // Fingers.
          c = mix(back, tip, max(smoothstep(.72, .86, s), smoothstep(.62, .9, d) * .6)); c *= .82 + .30 * smoothstep(.0, .5, abs(q - .5)) * smoothstep(.3, .8, d); c = mix(c, front, smoothstep(.30, .12, d) * .25);
        } else if (vPart.x > .5) c = mix(mix(back, front, k == 4 ? 1. : .2), tip, smoothstep(.75, .85, vPart.y));
        else {
          c = mix(back, front, smoothstep(-.1, .45, vPart.y)); float head = smoothstep(.125, .150, vPart.w);
          c = mix(c, k == 4 ? front : k == 8 ? tip : k == 12 ? tip * 1.4 : back, head); if (k == 8) c = mix(c, front, smoothstep(.30, .55, vPart.y) * smoothstep(.165, .18, vPart.w));
          float e = length(vec2((vPart.w - .213) * 1., (vPart.y + .12) * .034)); c = mix(c, vec3(.004), smoothstep(.0085, .0060, e)); if (e < .0026) c += .25;
        }
        diffuseColor.rgb = c * (.88 + .24 * vWho.y);
      }`)
      .replace('#include <aomap_fragment>', `
        reflectedLight.directSpecular *= .12; reflectedLight.indirectSpecular *= .3; // Against the sun they're dark. That's how you know they're birds.
        #if NUM_HEMI_LIGHTS > 0
          if (vPart.x > .5 && vPart.x < 2.5) { vec3 k_ = vec3(0.); // Some of the light comes through a wing.
            #if NUM_DIR_LIGHTS > 0
              k_ = directionalLights[0].color * saturate(-dot(normal, directionalLights[0].direction)) * .30;
            #endif
            reflectedLight.indirectDiffuse += k_ * BRDF_Lambert(material.diffuseContribution); }
        #endif`)
      .replace('#include <fog_fragment>', 'gl_FragColor.rgb = applyHaze(gl_FragColor.rgb, vWorld);');
  };
  m.customProgramCacheKey = () => 'birds';
  m.userData.u = u;
  return m;
}

// ---------------------------------------------------------------- all of them

function cellOf(d) {
  const a = d.map(Math.abs), k = a[0] > a[1] ? (a[0] > a[2] ? 0 : 2) : a[1] > a[2] ? 1 : 2, w = (v) => (Math.atan(v / a[k]) * 4 / Math.PI + 1) / 2 * SIDE;
  return [k * 2 + (d[k] < 0 ? 1 : 0), Math.floor(w(d[(k + 1) % 3])), Math.floor(w(d[(k + 2) % 3]))];
}
function placeOf(face, i, j) {
  const k = face >> 1, d = [0, 0, 0], w = (v) => Math.tan((v / SIDE * 2 - 1) * Math.PI / 4);
  d[k] = face & 1 ? -1 : 1;
  d[(k + 1) % 3] = w(i);
  d[(k + 2) % 3] = w(j);
  return unit(d);
}

/** Which flock, if any, belongs to a square of the world. What lives there depends on what's there. */
export function flockAt(planet, face, i, j) {
  const h = hash3(i, j, 181 + face * 7), q = hash3(i, j, 182 + face * 7);
  if (h[0] > 0.72) return null;
  const d = placeOf(face, i + 0.2 + 0.6 * q[0], j + 0.2 + 0.6 * q[1]), up = planet.height(d), over = up - planet.sea;
  if (h[0] < 0.17) return { d, kind: 2, seed: q[2], h: Math.max(up, planet.sea) };
  if (over < 6) return { d, kind: 1, seed: q[2], h: Math.max(up, planet.sea) };
  const [x, y] = planet.toChart(d), gr = up > 3200 ? 0 : planet.growth(d, planet.wet(d), x, y).gr;
  if (gr < 0.12) return null;
  return { d, kind: h[1] < 0.5 ? 0 : 3, seed: q[2], h: up };
}

const A_ = new T.Vector3(), B_ = new T.Vector3(), C_ = new T.Vector3(), O_ = new T.Vector3();

export class Birds {
  constructor(planet, tier) {
    this.planet = planet;
    this.name = typeof tier === 'string' ? tier : tier?.name ?? 'medium';
    this.max = LIMITS[this.name] ?? LIMITS.medium;
    this.g = new T.Group();
    this.g.visible = false;
    this.mat = feathers();
    const shade = new T.ShaderMaterial({ glslVersion: T.GLSL3, side: T.DoubleSide, uniforms: this.mat.userData.u, vertexShader: `precision highp float; precision highp int; ${FLY} void main() { vec3 q, n; place(q, n); vPart = vWho = vec4(0.); vWorld = q; gl_Position = projectionMatrix * modelViewMatrix * vec4(q, 1.); }`, fragmentShader: 'precision highp float; out vec4 col; void main() { col = vec4(1.); }' });
    this.meshes = [this.max.near, this.max.birds - this.max.near].map((most, i) => {
      const g = shape(!i), m = new T.Mesh(g, this.mat);
      for (const k of ['iF', 'iG']) g.setAttribute(k, new T.InstancedBufferAttribute(new Float32Array(most * 4), 4).setUsage(T.DynamicDrawUsage));
      g.instanceCount = 0;
      m.userData = { most, tris: g.index.count / 3 };
      m.frustumCulled = m.visible = false;
      m.customDepthMaterial = shade;
      this.g.add(m);
      return m;
    });
    this.slots = Array(this.max.flocks).fill(null);
    this.known = new Map();
    this.t = 0;
    this.stats = { flocks: 0, birds: 0, triangles: 0, ms: 0 };
  }

  clear() {
    this.slots.fill(null);
    this.known.clear();
    this.fresh = this.dirty = true;
    this.g.visible = false;
    for (const m of this.meshes) {
      m.geometry.instanceCount = 0;
      m.visible = false;
    }
    Object.assign(this.stats, { flocks: 0, birds: 0, triangles: 0 });
  }

  dispose() {
    for (const m of this.meshes) m.geometry.dispose();
    this.meshes[0].customDepthMaterial.dispose();
    this.mat.dispose();
    this.g.removeFromParent();
  }

  begin(key, at) {
    const K = KINDS[at.kind], a = new Anchor(at.d), turn = at.seed * TAU, n = Math.max(3, Math.round(K.n * (0.7 + 0.5 * at.seed) * { low: 0.5, medium: 0.8, high: 1 }[this.name] || 1)), spots = [];
    const f = { key, kind: at.kind, K, a, h0: at.h, n, t: at.seed * 400, down: at.kind === 3 && at.seed < 0.75, wait: 10 + at.seed * 30, fade: this.fresh ? 1 : 0, spots, call: at.seed * 6, size: K.span * (0.92 + 0.16 * at.seed), up: K.up * (0.8 + 0.5 * at.seed) * (at.kind === 2 ? 0.6 + 2.6 * ((at.seed * 7.3) % 1) : 1), turn };
    f.air = f.down ? 0 : 1;
    f.span = 2 * K.wide;
    if (at.kind === 2) f.t = (at.seed * f.span) / K.fast;
    for (let i = 0; i < n; i++) {
      const q = hash3(Math.floor(at.seed * 1e6), i, 191), r = 7.5 * Math.sqrt(q[0]), b = q[1] * TAU, x = Math.sin(b) * r, z = Math.cos(b) * r;
      // Only the ones that land need to know where the ground is.
      spots.push([x, at.kind === 3 ? Math.max(this.planet.height(a.at(x, -z)), this.planet.sea) - at.h : 0, z, q[2] * TAU]);
    }
    return f;
  }

  update(dt, frame, eye, opts = {}) {
    const t0 = performance.now(), P = this.planet, E = Array.isArray(eye) ? eye : frame.out(eye), up = unit(E), was = this.was ?? E, speed = len(add(E, was, -1)) / Math.max(dt, 1e-3), high = len(E) - RAD - Math.max(P.height(up), P.sea);
    this.was = E;
    this.t += dt;
    const jump = speed > 2e4 || (high < 300 && speed > 1500);
    this.pace = jump ? 0 : near(this.pace ?? 0, speed, dt, 6);
    if (high > 1900 || high < -50 || (this.pace > 700 && high > 100)) {
      this.g.visible = false;
      return;
    }
    if (jump) this.fresh = true;
    this.g.visible = true;
    this.find(up, high);
    const u = this.mat.userData.u;
    let close = false;
    for (const [i, f] of this.slots.entries()) {
      if (!f) {
        u.uBeat.value[i].w = 0;
        continue;
      }
      const c = mul(f.a.d, RAD + f.h0), D = add(E, c, -1), ex = dot(D, f.a.e), ey = dot(D, f.a.d), ez = -dot(D, f.a.n), away = Math.hypot(ex, ez);
      f.t += dt;
      const far = f.kind === 2 ? 1300 : this.max.reach * 1.15, gone = away > far;
      f.fade = clamp(f.fade + (gone ? -dt : dt) / 1.2);
      if (gone && f.fade <= 0) {
        this.slots[i] = null;
        this.dirty = true;
        continue;
      }
      let change = 0;
      if (f.kind === 3) {
        const bother = Math.hypot(away, ey) < (this.pace > 9 ? 70 : this.pace > 3.4 ? 17 : 10.5) || (opts.car && opts.car.speed > 4 && len(add(frame.out(opts.car.p), c, -1)) < 60);
        f.wait -= dt;
        if (f.down && bother) {
          f.down = false;
          f.wait = 22 + 20 * hash3(i, Math.floor(this.t), 3)[0];
          // Whatever they were going round, they start from here.
          opts.onCall?.('flush', frame.in(c, new T.Vector3()), { kind: f.K.id });
        } else if (!f.down && f.wait < 0 && away > 34) {
          f.down = true;
          f.wait = 50;
        } else if (f.down && f.wait < -90) {
          f.down = false;
          f.wait = 30;
        }
        const to = f.down ? 0 : 1, rate = f.down ? 1 / 7 : 1 / 2.6, was_ = f.air;
        f.air = clamp(f.air + clamp(to - f.air, -dt * rate, dt * rate));
        change = (f.air - was_) / Math.max(dt, 1e-3);
      }
      frame.in(c, O_);
      frame.unturn(f.a.e, A_);
      frame.unturn(f.a.d, B_);
      frame.unturn(f.a.n, C_).negate();
      let edge = 1, t = f.t;
      if (f.kind === 2) {
        // Across, and then across again a while later. Nobody will know it's the same ones.
        const l = f.span / f.K.fast, k = t % l, s = k / l;
        edge = clamp(Math.min(s, 1 - s) * 9);
        t = k - l / 2;
        const co = Math.cos(f.turn), si = Math.sin(f.turn);
        const X = A_.clone().multiplyScalar(co).addScaledVector(C_, -si), Z = C_.clone().multiplyScalar(co).addScaledVector(A_, si);
        A_.copy(X);
        C_.copy(Z);
      }
      u.uBase.value[i].makeBasis(A_, B_, C_).setPosition(O_);
      u.uWay.value[i].set(f.K.wide * (0.8 + 0.4 * ((f.a.d[1] * 91) % 1) ** 2), f.up, f.K.loose, f.kind);
      u.uHow.value[i].set(t, f.air, change, f.size * clamp((Math.hypot(away, ey - f.up) / (48 * f.size)) ** 0.85, 1, f.kind === 2 ? 2.2 : 7)); // A flock's still a flock when each of them is less than a dot.
      u.uBeat.value[i].set(f.K.beat, f.K.lazy, f.K.fast, f.fade * edge);
      close ||= away < 45 && f.air < 1;
      const fine = Math.hypot(away, ey - f.up * f.air) < (f.fine ? 150 : 120) * Math.sqrt(f.size);
      if (fine !== f.fine) this.dirty = true;
      f.fine = fine;
      f.call -= dt;
      if (f.call < 0) {
        f.call = 2.5 + hash3(Math.floor(this.t * 10), i, 7)[0] * (f.kind === 2 ? 5 : 11);
        if (away < 260 && opts.onCall) opts.onCall(f.K.call, this.middle(f, i), { kind: f.K.id });
      }
    }
    if (this.dirty) this.fill();
    this.meshes[0].castShadow = close && this.name !== 'low';
    let shown = 0, triangles = 0;
    for (const m of this.meshes) {
      const n = m.geometry.instanceCount;
      m.visible = n > 0;
      shown += n;
      triangles += n * m.userData.tris;
    }
    Object.assign(this.stats, { flocks: this.slots.filter(Boolean).length, birds: shown, triangles, ms: near(this.stats.ms, performance.now() - t0, 1, 0.05) });
  }

  /** Roughly where a flock is, for listening to. The same sum as `way`. */
  middle(f, i) {
    const u = this.mat.userData.u, w = u.uWay.value[i], h = u.uHow.value[i], b = u.uBeat.value[i], p = new T.Vector3();
    if (f.kind === 2) p.set(0, w.y, h.x * b.z);
    else {
      const a = h.x * b.z / (w.x * 1.25);
      p.set((Math.cos(a) + 0.34 * Math.cos(a * 2.3 + 1)) * w.x, w.y, (Math.sin(a) + 0.34 * Math.sin(a * 1.7 + 2)) * w.x).multiplyScalar(f.air);
    }
    return p.applyMatrix4(u.uBase.value[i]);
  }

  find(up, high) {
    const [f, u, v] = cellOf(up), reach = this.max.reach, n = Math.ceil(reach / CELL), left = this.fresh ? 99 : 1;
    let asked = 0;
    if (!this.known.has('first') && this.planet.site) {
      // Some are standing about where you'll get out.
      asked++;
      let at = null;
      for (let k = 0; k < 12 && !at; k++) {
        const a = 2.6 + k * 0.9, d = this.planet.site.at(Math.sin(a) * (44 + k), Math.cos(a) * (44 + k)), h = this.planet.height(d), [x, y] = this.planet.toChart(d);
        if (h > this.planet.sea + 1.5 && this.planet.growth(d, this.planet.wet(d), x, y).gr > 0.15) at = { d, kind: 3, seed: 0.31, h };
      }
      this.known.set('first', at);
    }
    for (let ring = 0; ring <= n && asked < left; ring++) for (let a = -ring; a <= ring && asked < left; a++) for (let b = -ring; b <= ring && asked < left; b++) {
      if (Math.max(Math.abs(a), Math.abs(b)) !== ring) continue;
      const i = u + a, j = v + b, key = `${f},${i},${j}`;
      if (i < 0 || j < 0 || i >= SIDE || j >= SIDE || this.known.has(key)) continue;
      this.known.set(key, flockAt(this.planet, f, i, j));
      asked++;
    }
    if (this.known.size > 600) for (const k of [...this.known.keys()].slice(1, 300)) if (!this.slots.some((s) => s?.key === k)) this.known.delete(k);
    for (const [key, at] of this.known) {
      if (!at || this.slots.some((s) => s?.key === key)) continue;
      const away = len(add(at.d, up, -1)) * RAD;
      if (away > (at.kind === 2 ? 1200 : reach) || (at.kind !== 2 && high > 1000)) continue;
      const i = this.slots.indexOf(null);
      if (i < 0) break;
      this.slots[i] = this.begin(key, at);
      this.dirty = true;
      if (!this.fresh) break;
    }
    if (!asked) this.fresh = false;
  }

  /** Tell the card who's in which flock. */
  fill() {
    this.dirty = false;
    const k = [0, 0];
    // The near ones first. If there isn't room for everybody it's the far ones who go short.
    for (const f of this.slots.filter(Boolean).sort((a, b) => (b.fine ? 1 : 0) - (a.fine ? 1 : 0))) {
      const i = this.slots.indexOf(f);
      for (let j = 0; j < f.n; j++) {
        const w = f.fine && k[0] < this.meshes[0].userData.most ? 0 : 1, { iF, iG } = this.meshes[w].geometry.attributes;
        if (k[w] >= this.meshes[w].userData.most) break;
        const q = hash3(j, Math.floor(f.n * 97 + f.turn * 1e4), 193);
        iF.setXYZW(k[w], i, f.kind === 2 ? j / 64 : q[0], q[1], q[2]);
        iG.setXYZW(k[w]++, ...f.spots[j]);
      }
    }
    this.meshes.forEach((m, w) => { m.geometry.instanceCount = k[w]; m.geometry.attributes.iF.needsUpdate = m.geometry.attributes.iG.needsUpdate = true; });
  }
}
