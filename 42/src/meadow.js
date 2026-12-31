// Whatever is growing where you are, wherever that happens to be: grass that goes with you, trees that stay
// put, and pictures of trees beyond those. None of it is stored. Each square of the world always grows the
// same thing, so you can walk away from a tree and come back to it.
import * as T from '../vendor/three.js';
import { AIRGL } from './air.js';
import { NOISE } from './glsl.js';
import { rng } from './gfx.js';
import { BITS, CLOUDS, LIE, MAPS, SOWING } from './planet.js';
import { RAD, dot, unit } from './sphere.js';
import { scan, shapes } from './scans.js';
import { SORTS, grove, leafTint } from './trees.js';

const R1 = RAD.toFixed(1), CELL = 7;

/** Everything a vertex shader needs to put something on the ground. `rel` is metres from under the eye. */
const SAID = /* glsl */`
uniform vec3 uUp, uChartE, uChartN, uEye, uSunHere, uSkyHere, uKeyDir; uniform vec2 uTreeO; uniform float uAlt, uAirAmt, uShadowOn;
uniform mat4 uShadowM; uniform highp sampler2DShadow uShadow;`;
const PLACE = /* glsl */`
vec3 spot(vec2 rel) { vec3 D = (uChartE * rel.x + uChartN * rel.y) / ${R1}; D -= uUp * dot(D, uUp); return D - uUp * dot(D, D) * .5; }
vec3 stand(vec3 D, float h) { return D * ${R1} + (uUp + D) * h - uUp * uAlt * 1000.; }
float shaded(vec3 V) {
  if (uShadowOn < .5) return 1.;
  vec4 s = uShadowM * vec4(uEye + V, 1.); vec3 c = s.xyz / s.w;
  if (any(lessThan(c, vec3(.004))) || any(greaterThan(c, vec3(.996)))) return 1.;
  return mix(1., texture(uShadow, vec3(c.xy, c.z - .002)), smoothstep(27., 19., length(V)));
}
float cloudy(vec3 D) { return uAirAmt * uCloud > .01 ? shadeOf(D, 4000., 200.) : 0.; }`;
const HEAD = `#define CORNERS\nprecision highp float; precision highp int; precision highp sampler2D; ${NOISE} ${MAPS} ${BITS} ${LIE} ${SOWING}`;
/** The part of the air you're looking through, for things too near to need all of it. */
const MIST = /* glsl */`uniform vec3 uMist; vec3 misty(vec3 c, float d) { return mix(c, uMist, 1. - exp(-d * uAirAmt * 2.4e-5)); }`;

export class Meadow {
  constructor(renderer, planet, tier) {
    this.planet = planet;
    this.tier = tier;
    this.g = new T.Group();
    this.g.visible = false;
    this.kept = new Map();
    this.fixed = [];
    const u = planet.u;
    this.u = {
      ...u, uSunHere: { value: new T.Vector3() }, uSkyHere: { value: new T.Vector3() }, uMist: { value: new T.Vector3() },
      uChartAt: { value: new T.Vector2() }, uSeedAt: { value: new T.Vector2() }, uAhead: { value: new T.Vector2() },
      uTreeO: { value: new T.Vector2() },
    };
    this.grow = grove(renderer);
    this.grass();
    this.tufts(renderer);
    this.herbs();
    this.trees();
    this.distant();
  }

  /** The same tufts, over and over, wherever you happen to be looking. */
  grass() {
    const n = this.tier.grass, L = (this.L = this.tier.lawn), r = rng(17), p = [], idx = [], low = this.tier.name === 'low', blades = 4;
    // The last of the four has sometimes been allowed to go to seed.
    const rows = low ? [0, 0.55] : [0, 0.34, 0.68, 0.88];
    for (let b = 0; b < blades; b++) {
      const base = p.length / 3, m = rows.length;
      for (const h of rows) p.push(-1, h, b, 1, h, b);
      p.push(0, 1, b);
      for (let i = 0; i < m - 1; i++) idx.push(...[0, 1, 3, 0, 3, 2].map((v) => base + i * 2 + v));
      idx.push(base + m * 2 - 2, base + m * 2 - 1, base + m * 2);
    }
    const seed = [], shape = [];
    for (let i = 0; i < n; i++) {
      // Most of them stay close, where you can see them properly.
      const l = L * [1, 0.45, 0.2][i % 3];
      seed.push(r() * l, r() * l, l);
      shape.push(r() * 6.283, 0.5 + r() ** 1.5 * 1.1, r() * 6.283, r());
    }
    const g = new T.InstancedBufferGeometry(), f = (x) => x.toFixed(4);
    g.setIndex(idx);
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    g.setAttribute('seed', new T.InstancedBufferAttribute(new Float32Array(seed), 3));
    g.setAttribute('shape', new T.InstancedBufferAttribute(new Float32Array(shape), 4));
    g.instanceCount = n;
    this.lawn = new T.Mesh(g, new T.ShaderMaterial({
      glslVersion: T.GLSL3, side: T.DoubleSide, uniforms: this.u,
      vertexShader: `${HEAD} attribute vec3 seed; attribute vec4 shape; centroid varying vec3 vC; centroid varying float vDist; centroid varying vec2 vB; uniform vec2 uChartAt, uSeedAt, uAhead; ${SAID} ${CLOUDS} ${PLACE}
        void main() {
          float L = seed.z; vec2 ahead = uAhead * L / ${f(L)}, off = mod(seed.xy - uSeedAt - ahead, L) - L * .5, rel = off + ahead, at = rel + uChartAt;
          float away = length(rel), edge = smoothstep(1., .72, max(abs(off.x), abs(off.y)) / L * 2.);
          vec3 D = spot(rel), G = groundAt(D); vec2 sl = slopeAt(D); vec2 st = inSite(D); float mown = 1.;
          if (length(st) < 95.) { vec4 t = textureLod(uSiteTone, st / 192. + .5, 0.); mown = t.z; sl = t.xy; }
          vec4 q1 = textureLod(uGrunge, at / 6.3, 0.), q3 = mottle(at, vec2(0.), vec2(0.), uOwn * normalize(uUp + D), vec3(0.), vec3(0.));
          float kind; vec4 S = sowing(normalize(uUp + D), G.y, G.x, length(sl), G.z - uSea * uRaise, q3.rgb, q1.bb, 0., kind);
          float thick = S.a * mown * mix(.55, 1.2, q3.r) * smoothstep(.10, .42, q1.r + S.a * .22), grow = step(shape.w * .92 + .04, thick) * edge;
          float k = position.y, b = position.z, r1 = fract(shape.w * 91.7 + b * .379), r2 = fract(shape.w * 53.3 + b * .713), seedy = step(2.5, b) * step(.72, fract(shape.w * 17.9 + q1.g));
          float h = (.09 + .25 * S.a * mix(.40, 1.25, q3.g)) * shape.y * (.55 + .6 * r1) * mix(1., 1.75, seedy) * grow * mix(1., .46, smoothstep(.50, .62, textureLod(uGrunge, at / 23. + .37, 0.).r)); // (shorter where the flowers are)
          float t = shape.x + b * 2.4 + r2, c = cos(t), s = sin(t);
          float wind = sin(uTime * 1.3 + at.x * .35 + at.y * .22) * .5 + sin(uTime * 2.9 + at.y * .8 + shape.z) * .18 + sin(uTime * .7 - at.x * .06) * .4;
          float droop = mix(.18, 1.05, r2 * r2) * mix(1., .45, seedy), bend = (droop + wind * .26) * k * k * h;
          float wide = seedy > .5 ? mix(.0011, .0042, smoothstep(.70, .80, k) * smoothstep(1.02, .92, k)) : (1. - pow(k, 2.2)) * mix(.0024, .0052, r1);
          float w = position.x * (wide + .00085 * away * (1. - k * .6)) * step(.001, h);
          vec3 p = vec3(w * c + bend * s, k * h * (1. - .32 * droop * k * k), -w * s + bend * c); p.xz += vec2(s, c) * (.02 + .05 * r1);
          float push = smoothstep(.75, .1, away) * k; p.xz += rel / max(away, .05) * push * .3; p.y *= 1. - push * .6;
          vec3 V = stand(D, G.z) - uUp * .02; float sun = (1. - .8 * cloudy(D)) * shaded(V + uUp * .12);
          vec3 up = normalize(uUp - uChartE * sl.x - uChartN * sl.y);
          V += uChartE * p.x + uUp * p.y + uChartN * p.z; vDist = length(V);
          // Which way the blade runs, and which way its flat side faces.
          vec3 run = normalize(uUp * h + (uChartE * s + uChartN * c) * 2. * droop * k * h + 1e-5), across = uChartE * c - uChartN * s, flat_ = normalize(cross(across, run)), v = -V / vDist;
          float dryish = step(1. - mix(.04, .26, q3.a * q3.a * 1.4), r1), tip = smoothstep(.6, 1., k) * step(.62, r2);
          vec3 straw = vec3(.235, .182, .092), tint = S.rgb * mix(vec3(.62, .70, .60), vec3(1.30, 1.18, 1.15), r2);
          tint = mix(tint, straw * (.7 + .6 * r2), max(dryish * .85, max(tip * .55, seedy * (.35 + .55 * k))));
          float deep = mix(1., .22, thick * (1. - smoothstep(0., .62, k))); // it's dark down there
          float mu = dot(flat_, uKeyDir), toward = max(dot(-v, uKeyDir), 0.), thru = max(mu * dot(flat_, v) < 0. ? abs(mu) : 0., pow(toward, 5.) * .8);
          vec3 hv = normalize(v + uKeyDir); float th = dot(run, hv), shine = pow(max(1. - th * th, 0.), 48.) * smoothstep(.1, .6, k);
          vec3 light = uSunHere * sun * (mix(abs(mu), max(dot(up, uKeyDir), 0.), .55) * (thru > 0. ? .8 : 1.) + thru * vec3(.75, .72, .30));
          vC = deep * (tint * (light + uSkyHere * (.50 + .60 * k) + uSunHere * vec3(.026, .026, .014)) + uSunHere * sun * shine * .035 + uSkyHere * .012 * k + tint * glowAt(st) * (.35 + .75 * k)); vB = vec2(position.x, k);
          gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * V, 1.);
        }`,
      fragmentShader: `precision highp float; out vec4 col; centroid varying vec3 vC; centroid varying float vDist; centroid varying vec2 vB; uniform float uAirAmt; ${MIST} void main() { col = vec4(misty(vC * (.84 + .22 * abs(vB.x)), vDist), 1.); }`,
    }));
    this.lawn.frustumCulled = false;
    this.g.add(this.lawn);
  }

  /** Further off than single blades are worth it: a patch of them at a time, on a card. The cards are portraits of the same sort of grass, taken when we start up. */
  tufts(renderer) {
    const r = rng(29), p = [], c = [], wide = 4;
    for (let v = 0; v < wide; v++) for (let i = 0; i < 130; i++) {
      // Thick in the middle and thin at the ends, and leaning out from where it grows.
      const back = r(), x0 = 0.5 + (r() + r() + r() - 1.5) * 0.30, off = (x0 - 0.5) * 2, h = (0.22 + 0.72 * r() ** 1.3) * (1 - 0.62 * off * off) * (r() < 0.06 ? 1.3 : 1), lean = off * 0.13 + (r() - 0.5) * 0.14 + (r() - 0.5) ** 3 * 0.9, w = 0.0035 + r() * 0.0035, tone = 0.55 + 0.35 * r() + 0.35 * back, dry = r() < 0.16 ? 0.85 : r() * 0.2;
      let last = null;
      for (let k = 0; k <= 5; k++) {
        const t = k / 5, x = Math.max(0.01, Math.min(0.99, x0 + lean * t * t * h * 1.6)), y = Math.min(0.99, h * (t - 0.16 * Math.abs(lean) * 4 * t * t)), ww = w * (1 - t ** 2.4), q = [x - ww, x + ww, y, t];
        if (last) for (const [a, m] of [[last, 0], [last, 1], [q, 0], [last, 1], [q, 1], [q, 0]]) {
          p.push((v + a[m]) / wide * 2 - 1, a[2] * 2 - 1, back * 0.9);
          c.push(tone * (0.16 + 0.84 * Math.min(1, a[3] * 1.5)) * (m ? 1.1 : 0.9), Math.min(1, dry + (a[3] > 0.7 && dry > 0.12 ? (a[3] - 0.7) * 1.6 : 0)), a[3]);
        }
        last = q;
      }
    }
    const S = 256, rt = new T.WebGLRenderTarget(S * 2 * wide, S, { depthBuffer: true, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter }), g0 = new T.BufferGeometry(), scene = new T.Scene(), was = renderer.getRenderTarget(), col = renderer.getClearColor(new T.Color()).clone(), al = renderer.getClearAlpha();
    g0.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    g0.setAttribute('tone', new T.Float32BufferAttribute(c, 3));
    const m0 = new T.Mesh(g0, new T.ShaderMaterial({ glslVersion: T.GLSL3, side: T.DoubleSide, vertexShader: 'attribute vec3 tone; varying vec3 vT; void main() { vT = tone; gl_Position = vec4(position.xy, -position.z, 1.); }', fragmentShader: 'precision highp float; out vec4 col; varying vec3 vT; void main() { col = vec4(vT * vec3(.7, 1., 1.), 1.); }' }));
    m0.frustumCulled = false;
    scene.add(m0);
    renderer.setRenderTarget(rt);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(scene, new T.OrthographicCamera());
    renderer.setRenderTarget(was);
    renderer.setClearColor(col, al);
    m0.material.dispose();
    g0.dispose();
    const n = { low: 2200, medium: 9000, high: 16000 }[this.tier.name] ?? 9000, l = { low: 90, medium: 150, high: 190 }[this.tier.name] ?? 150, at = [], how = [], g = new T.InstancedBufferGeometry();
    for (let i = 0; i < n; i++) {
      const L = i % 9 < 5 ? l * 0.36 : l;
      at.push(r() * L, r() * L, L);
      how.push(r(), r(), r(), r());
    }
    g.setIndex([0, 1, 3, 0, 3, 2]);
    g.setAttribute('position', new T.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, -0.5, 1, 0, 0.5, 1, 0], 3));
    g.setAttribute('seed', new T.InstancedBufferAttribute(new Float32Array(at), 3));
    g.setAttribute('shape', new T.InstancedBufferAttribute(new Float32Array(how), 4));
    g.instanceCount = n;
    const near = this.L * 0.17, uniforms = { ...this.u, uSeedAt: { value: new T.Vector2() }, uPatch: { value: rt.texture } };
    this.clumps = new T.Mesh(g, new T.ShaderMaterial({
      glslVersion: T.GLSL3, side: T.DoubleSide, uniforms, alphaToCoverage: this.tier.msaa > 0,
      vertexShader: `${HEAD} attribute vec3 seed; attribute vec4 shape; varying vec2 vUv; varying vec3 vC; varying vec3 vS; varying float vDist; uniform vec2 uChartAt, uSeedAt; ${SAID} ${CLOUDS} ${PLACE}
        void main() {
          float L = seed.z; vec2 rel = mod(seed.xy - uSeedAt, L) - L * .5, at = rel + uChartAt; float away = length(rel), rise = smoothstep(${near.toFixed(2)}, ${(near * 2.4).toFixed(2)}, away) * smoothstep(.5, .40, away / L); gl_Position = vec4(2., 2., 2., 1.); vUv = vec2(0.); vC = vS = vec3(0.); vDist = 1.;
          if (rise < .03) return;
          vec3 D = spot(rel), G = groundAt(D); vec2 sl = slopeAt(D), st = inSite(D); float mown = 1.;
          if (length(st) < 95.) { vec4 t = textureLod(uSiteTone, st / 192. + .5, 0.); mown = t.z; sl = t.xy; }
          vec4 q1 = textureLod(uGrunge, at / 6.3, 0.), q3 = mottle(at, vec2(0.), vec2(0.), uOwn * normalize(uUp + D), vec3(0.), vec3(0.));
          float kind; vec4 S = sowing(normalize(uUp + D), G.y, G.x, length(sl), G.z - uSea * uRaise, q3.rgb, q1.bb, 0., kind);
          float thick = S.a * mown * mix(.55, 1.2, q3.r) * smoothstep(.10, .42, q1.r + S.a * .22); if (shape.w * .8 + .06 > thick) return;
          vec3 V = stand(D, G.z), v = normalize(V), side = normalize(cross(v, uUp)); float h = (.13 + .34 * S.a * mix(.40, 1.25, q3.g)) * mix(.6, 1.55, shape.x * shape.x) * rise * mix(1.1, .75, smoothstep(20., 60., away)) * mix(1., .46, smoothstep(.50, .62, textureLod(uGrunge, at / 23. + .37, 0.).r)), w = mix(.42, 1.0, shape.y);
          float wind = sin(uTime * 1.3 + at.x * .35 + at.y * .22) * .5 + sin(uTime * .7 - at.x * .06) * .4;
          vec3 up = normalize(uUp - uChartE * sl.x - uChartN * sl.y); float sun = (1. - .8 * cloudy(D)) * shaded(V + uUp * .15), toward = pow(max(dot(v, uKeyDir), 0.), 4.);
          V += side * (position.x * w + wind * .10 * position.y * h) + uUp * (position.y * h - .025);
          V += uUp * dot(vec2(dot(side, uChartE), dot(side, uChartN)), sl) * position.x * w;
          vC = S.rgb * mix(vec3(.70, .76, .66), vec3(1.22, 1.14, 1.10), shape.z); vS = uSunHere * sun * (.36 + .42 * max(dot(up, uKeyDir), 0.) + toward * vec3(.6, .58, .25)) + glowAt(st) * .8; vDist = length(V);
          vUv = vec2((floor(shape.z * 3.999) + (shape.w * 37. - floor(shape.w * 37.) > .5 ? .5 + position.x : .5 - position.x)) / 4., position.y);
          gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * V, 1.);
        }`,
      fragmentShader: `precision highp float; out vec4 col; varying vec2 vUv; varying vec3 vC; varying vec3 vS; varying float vDist; uniform sampler2D uPatch; uniform vec3 uSkyHere; uniform float uAirAmt; ${MIST}
        void main() {
          vec4 t = texture(uPatch, vUv); vec2 px = fwidth(vUv) * vec2(${S * 2 * wide}., ${S}.); float l = max(0., log2(max(px.x, px.y))), a = clamp((t.a * (1. + l * .22) - .40) / max(fwidth(t.a), .10) + .5, 0., 1.); if (a < ${this.tier.msaa > 0 ? '.06' : '.5'}) discard;
          t.rgb /= max(t.a, .05); vec3 base = mix(vC, vec3(.235, .182, .092), t.g * .8) * t.r / .7;
          col = vec4(misty(base * (vS + uSkyHere * (.35 + .6 * t.b)), vDist), a);
        }`,
    }));
    this.clumps.frustumCulled = false;
    this.clumps.userData = { l };
    this.g.add(this.clumps);
  }

  /** What comes up between the grass: scanned, all of it, and sown the same way, so it goes where you go. */
  herbs() {
    this.weeds = [];
    const some = { low: 0.3, medium: 1, high: 1.6 }[this.tier.name] ?? 1, far = { low: 0.7, medium: 1, high: 1.25 }[this.tier.name] ?? 1, r = rng(41);
    // Which, how many, how far out they go, how big, and how fussy: how thick the grass, and how much they like company.
    const sorts = [
      ['rosette', 90, 13, 0.75, 1.35, 0.25, 1], ['flower', 60, 13, 0.8, 1.3, 0.25, 1], ['celandine', 80, 11, 0.8, 1.4, 0.35, 2], ['celandine2', 80, 11, 0.8, 1.4, 0.35, 2],
      ['fern', 34, 34, 0.7, 1.7, 0.4, 3], ['fern2', 60, 26, 0.7, 1.7, 0.4, 3], ['stick1', 16, 24, 0.6, 1.5, 0.1, 0], ['stick2', 16, 24, 0.5, 1.3, 0.1, 0],
    ];
    const sheet = { value: scan('land-herbs-c', { flat: [60, 70, 40, 0], srgb: true, wrap: false }) };
    shapes('land-herbs.bin').then((all) => {
      for (const [name, n0, l0, small, big, need, club] of sorts) {
        const m = all[name], n = Math.round(n0 * some), l = l0 * far * 2, g = new T.InstancedBufferGeometry(), at = [], how = [];
        if (!m) continue;
        for (let i = 0; i < n; i++) {
          at.push(r() * l, r() * l, l);
          how.push(r() * 6.283, small + (big - small) * r() ** 1.6, r(), r());
        }
        g.setIndex(new T.BufferAttribute(m.index, 1));
        g.setAttribute('position', new T.BufferAttribute(m.position, 3));
        g.setAttribute('normal', new T.BufferAttribute(m.normal, 3));
        g.setAttribute('uv', new T.BufferAttribute(m.uv, 2));
        g.setAttribute('seed', new T.InstancedBufferAttribute(new Float32Array(at), 3));
        g.setAttribute('shape', new T.InstancedBufferAttribute(new Float32Array(how), 4));
        g.instanceCount = n;
        const uniforms = { ...this.u, uSheet: sheet, uFuss: { value: new T.Vector3(need, club, club === 0 ? 1 : 0) }, uSeedAt: { value: new T.Vector2() }, uTallest: { value: Math.max(...m.position.filter((_, i) => i % 3 === 1)) } };
        const mesh = new T.Mesh(g, new T.ShaderMaterial({
          glslVersion: T.GLSL3, side: T.DoubleSide, uniforms, alphaToCoverage: this.tier.msaa > 0,
          vertexShader: `${HEAD} attribute vec3 seed; attribute vec4 shape; varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying vec3 vT; varying vec3 vK; uniform vec2 uChartAt, uSeedAt; uniform vec3 uFuss; uniform float uTallest; ${SAID} ${CLOUDS} ${PLACE}
            void main() {
              float L = seed.z; vec2 rel = mod(seed.xy - uSeedAt, L) - L * .5, at = rel + uChartAt; gl_Position = vec4(2., 2., 2., 1.); vUv = uv; vN = vV = vT = vK = vec3(0.);
              float away = length(rel), edge = smoothstep(.5, .38, away / L); if (edge < .02) return;
              vec4 c1 = textureLod(uGrunge, at / 23. + uFuss.y * .37, 0.); if (uFuss.y > .5 && c1.r < mix(.50, .66, shape.z)) return;
              vec3 D = spot(rel), G = groundAt(D); vec2 sl = slopeAt(D), st = inSite(D); float mown = 1.;
              if (length(st) < 95.) { vec4 t = textureLod(uSiteTone, st / 192. + .5, 0.); mown = smoothstep(.55, .9, t.z); sl = t.xy; }
              vec4 q1 = textureLod(uGrunge, at / 6.3, 0.), q3 = mottle(at, vec2(0.), vec2(0.), uOwn * normalize(uUp + D), vec3(0.), vec3(0.));
              float kind; vec4 S = sowing(normalize(uUp + D), G.y, G.x, length(sl), G.z - uSea * uRaise, q3.rgb, q1.bb, 0., kind);
              if (S.a * mown < uFuss.x + shape.w * .35 || length(sl) > .8) return;
              float c = cos(shape.x), s = sin(shape.x), k = clamp(position.y / uTallest, 0., 1.), size = shape.y * edge; vec3 q = position * size; q = vec3(q.x * c + q.z * s, q.y, -q.x * s + q.z * c);
              vec3 n = vec3(normal.x * c + normal.z * s, normal.y, -normal.x * s + normal.z * c), up = normalize(uUp - uChartE * sl.x - uChartN * sl.y);
              q.xz += vec2(sin(uTime * 1.7 + at.x), cos(uTime * 1.4 + at.y)) * .05 * k * k * uTallest * (1. - uFuss.z);
              float push = smoothstep(.6, .1, away) * k * (1. - uFuss.z); q.xz += rel / max(away, .05) * push * .15; q.y *= 1. - push * .7;
              vec3 V = stand(D, G.z) + uChartE * q.x + (up * .8 + uUp * .2) * (q.y - .01) + uChartN * q.z - uUp * dot(q.xz, sl) * -1.;
              vN = normalize(uChartE * n.x + up * n.y + uChartN * n.z); vV = V;
              vT = kind < .5 || uFuss.z > .5 ? vec3(-1.) : S.rgb; vK = vec3((1. - .8 * cloudy(D)) * shaded(V + uUp * .06), k, uFuss.z);
              gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * V, 1.);
            }`,
          fragmentShader: `precision highp float; out vec4 col; varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying vec3 vT; varying vec3 vK; uniform sampler2D uSheet; uniform vec3 uSunHere, uSkyHere, uKeyDir, uUp; uniform float uAirAmt; ${MIST}
            void main() {
              vec4 t = texture(uSheet, vUv); vec2 px = fwidth(vUv) * 1536.; float l = max(0., log2(max(px.x, px.y))), a = clamp((t.a * (1. + l * .25) - .45) / max(fwidth(t.a), .08) + .5, 0., 1.); if (a < ${this.tier.msaa > 0 ? '.06' : '.5'}) discard;
              vec3 v = -normalize(vV), n = normalize(vN); n = dot(n, v) < 0. ? -n : n;
              vec3 base = t.rgb; float green = smoothstep(.95, 1.25, t.g / max(t.r, .004)); if (vT.x >= 0.) base = mix(base, vT * clamp(dot(t.rgb, vec3(.3, .55, .15)) / .16, .25, 1.5), .75 * green);
              float mu = dot(n, uKeyDir), thru = max(-mu, 0.) * .6 * (1. - vK.z) + pow(max(dot(-v, uKeyDir), 0.), 4.) * .4 * (1. - vK.z), deep = mix(.30, 1., smoothstep(0., .55, vK.y + vK.z * .5));
              float shine = pow(max(dot(n, normalize(v + uKeyDir)), 0.), 38.) * .05 * (1. - vK.z * .6);
              vec3 c = deep * (base * (uSunHere * vK.x * (max(mu, 0.) + thru * vec3(1., 1.05, .5)) + uSkyHere * (.62 + .38 * dot(n, uUp)) + uSunHere * vec3(.040, .038, .020) * (.8 - .5 * dot(n, uUp))) + uSunHere * vK.x * shine + uSkyHere * .018);
              col = vec4(misty(c, length(vV)), a);
            }`,
        }));
        mesh.frustumCulled = false;
        mesh.userData = { l };
        this.weeds.push(mesh);
        this.g.add(mesh);
      }
    }).catch((e) => console.warn(`the weeds haven't turned up: ${e.message}`));
  }

  /** The ones near enough to walk round. */
  trees() {
    const reach = { low: 6, medium: 9, high: 12 }[this.tier.name] ?? 9, most = (this.most = (reach * 2 + 1) ** 2 + 90), G = this.grow, hard = this.tier.msaa > 0 ? '.06' : '.5';
    this.reach = reach;
    this.fine = { low: 12, medium: 27, high: 40 }[this.tier.name] ?? 27;
    const vary = 'varying vec2 vUv; varying vec3 vL; varying vec3 vN; varying vec3 vV; varying vec3 vT; varying vec2 vSun;';
    const where = `
      // No two the same height, nor quite upright. (East, up, north is a mirror image, which is why stones are drawn inside out.)
      float own = fract(how.y * 5.31); vec3 q = position; if (uRocky < .5) { q.y *= mix(.80, 1.16, own); q.x += (own - .5) * .11 * q.y; } else q *= vec3(mix(.78, 1.15, own), mix(.72, 1.12, fract(own * 7.7)), 1.); q *= how.x; float c = cos(how.y), s = sin(how.y); q = vec3(q.x * c + q.z * s, q.y, -q.x * s + q.z * c);
      vec3 nn = vec3(normal.x * c + normal.z * s, normal.y, -normal.x * s + normal.z * c);
      vec2 rel = place.xy + uTreeO; vec3 D = spot(rel); float leafy = min(leaf.x, 1.);
      float w = sin(uTime * .9 + place.x * .13) * .5 + sin(uTime * 2.3 + place.y * .3 + position.y) * .22; q.xz += vec2(w, w * .6) * (leaf.y * .05 + position.y * position.y * .0011) * how.x * (1. - uRocky); q.y += leafy * leaf.y * sin(uTime * 1.9 + position.x * 1.7 + position.z * 2.3 + place.x) * .022 * how.x;
      vec3 V = stand(D, place.z) + uChartE * q.x + uUp * q.y + uChartN * q.z;`;
    const make = (shape, kind, more = {}) => {
      const g = new T.InstancedBufferGeometry(), sort = SORTS[kind], rocky = !sort;
      g.setIndex(shape.index);
      for (const k of ['position', 'normal', 'uv', 'leaf']) g.setAttribute(k, shape.attributes[k]);
      const place = new T.InstancedBufferAttribute(new Float32Array(most * 3), 3), how = new T.InstancedBufferAttribute(new Float32Array(most * 2), 2), tint = new T.InstancedBufferAttribute(new Float32Array(most * 3), 3);
      for (const a of [place, how, tint]) a.setUsage(T.DynamicDrawUsage);
      g.setAttribute('place', place);
      g.setAttribute('how', how);
      g.setAttribute('tint', tint);
      g.instanceCount = 0;
      const uniforms = { ...this.u, uSheet: { value: G.sheet }, uLie: { value: G.lie }, uBarkC: { value: G.bark }, uBarkN: { value: G.barkLie }, uSort: { value: new T.Vector2(sort?.soft ?? 0, sort?.bark ?? 0) }, uMean: { value: new T.Vector3(...(sort?.mean ?? [1, 1, 1])) }, uRocky: { value: rocky ? 1 : 0 }, ...more };
      const lit = `
            vec3 v = -normalize(vV), p1 = dFdx(vV), p2 = dFdy(vV); vec2 w1 = dFdx(vUv), w2 = dFdy(vUv); float det = w1.x * w2.y - w1.y * w2.x;
            vec3 tx = (p1 * w2.y - p2 * w1.y) * sign(det), ty = (p2 * w1.x - p1 * w2.x) * sign(det); tx /= max(length(tx), 1e-9); ty /= max(length(ty), 1e-9);`;
      const shade = `
            float sh = 1., d = length(vV);
            if (uShadowOn > .5 && d < 27.) {
              vec4 s = uShadowM * vec4(uEye + vV + n * (dot(n, uKeyDir) < 0. ? -.06 : .06) + uKeyDir * .07, 1.); vec3 c = s.xyz / s.w;
              if (all(greaterThan(c, vec3(.004))) && all(lessThan(c, vec3(.996)))) { sh = 0.; for (int i = 0; i < 4; i++) sh += texture(uShadow, vec3(c.xy + vec2(float(i % 2) - .5, float(i / 2) - .5) * .0009, c.z - .0016)) * .25; sh = mix(1., sh, smoothstep(27., 19., d)); }
            }
            vec3 hv = normalize(v + uKeyDir), sun = uSunHere * vSun.x * sh, under = uSunHere * vSun.x * max(dot(uKeyDir, uUp), 0.) * vec3(.115, .105, .058) * (.5 - .5 * dot(n, uUp)); // (what comes back up off the ground)`;
      const m = new T.Mesh(g, new T.ShaderMaterial({
        glslVersion: T.GLSL3, side: rocky ? T.BackSide : T.DoubleSide, uniforms, alphaToCoverage: !rocky && this.tier.msaa > 0,
        vertexShader: `${HEAD} attribute vec3 leaf, place, tint; attribute vec2 how; ${vary} uniform float uRocky; ${SAID} ${CLOUDS} ${PLACE}
          void main() { ${where}
            vUv = uv; vL = leaf; vN = normalize(uChartE * nn.x + uUp * nn.y + uChartN * nn.z); vV = V; vT = tint; vSun = vec2(1. - .8 * cloudy(D), q.y);
            gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * V, 1.); }`,
        fragmentShader: `precision highp float; precision highp int; precision highp sampler2DShadow; precision mediump sampler2DArray; out vec4 col; ${vary} uniform sampler2D uSheet, uLie, uGrunge; uniform sampler2DArray uBarkC, uBarkN; uniform sampler2DShadow uShadow; uniform mat4 uShadowM; uniform vec2 uSort; uniform float uShadowOn, uAirAmt; uniform vec3 uEye, uMean, uSunHere, uSkyHere, uKeyDir, uUp, uChartE, uChartN; ${MIST}
          void main() { ${lit}
          ${rocky ? `
            // A stone: its own picture, moss or dust on top of it, and dirt where it goes into the ground.
            vec4 t = texture(uSheet, vUv), m = texture(uLie, vUv); vec2 b = m.xy * 2. - 1.; vec3 n0 = normalize(vN), n = normalize(n0 + (tx * b.x + ty * b.y) * 1.15);
            float a = 1., up = dot(n, uUp), g = texture(uGrunge, vUv * 2.3).g, sunk = smoothstep(.30, 0., vSun.y), top = smoothstep(.55, .9, up * .75 + g * .45) * .55;
            vec3 base = mix(t.rgb, vec3(dot(t.rgb, vec3(.35, .5, .15))), .45) * mix(2.1, 1.5, g); base = mix(base, vT * dot(t.rgb, vec3(.33)) / .09, top * .5); base = mix(base, base * vec3(.62, .54, .46), sunk * .8); ${shade}
            float mu = max(dot(n, uKeyDir), 0.), dark = mix(1., .42, sunk) * (.5 + .5 * smoothstep(-.6, .5, up)), rough = clamp(m.z, .35, 1.);
            vec3 c = base * (sun * mu + uSkyHere * (.55 + .45 * up) * dark * 1.1 + under * dark) + sun * mu * pow(max(dot(n, hv), 0.), mix(60., 10., rough)) * mix(.22, .03, rough) + uSkyHere * pow(1. - max(dot(n, v), 0.), 5.) * .10 * dark;`
          : `
            vec4 t; vec3 m, n, base; float a = 1., green = 0., thru = 0., dull = 1.;
            if (vL.x > .5) {
              t = texture(uSheet, vUv); m = texture(uLie, vUv).xyz; vec2 px = fwidth(vUv) * 2048.; float l = max(0., log2(max(px.x, px.y)));
              a = clamp((t.a * (1. + l * (uSort.x < .3 ? .09 : .24)) - .42) / max(fwidth(t.a), .08) + .5, 0., 1.); if (a < ${hard}) discard;
              vec3 f = normalize(cross(tx, ty)); float front = dot(f, v) < 0. ? -1. : 1.; vec2 b = m.xy * 2. - 1.;
              n = normalize(tx * b.x + ty * b.y + f * front * sqrt(max(1. - dot(b, b), .05))); n = normalize(mix(n, normalize(vN) * (uSort.x < .3 && dot(vN, v) < 0. ? -1. : 1.), uSort.x));
              green = m.z; float lum = dot(t.rgb, vec3(.3, .55, .15)) / dot(uMean, vec3(.3, .55, .15));
              if (vL.x > 1.5) { base = vec3(.100, .070, .044) * lum; green = .25; } else base = mix(t.rgb, vT * mix(vec3(lum), t.rgb / uMean, .6), green);
              thru = max(-dot(n, uKeyDir), 0.) * .55 + pow(max(dot(-v, uKeyDir), 0.), 4.) * .55;
            } else {
              vec3 k = vec3(vUv, uSort.y); t = texture(uBarkC, k); m = texture(uBarkN, k).xyz * 2. - 1.; n = normalize(vN); if (dot(n, v) < 0.) n = -n;
              n = normalize(n + (tx * m.x + ty * m.y) * 1.2); base = t.rgb * mix(1.5, 1.15, uSort.y); dull = smoothstep(-.2, .7, vSun.y) * .6 + .4;
              base = mix(base, base * vec3(.75, 1.05, .55) * 1.3, smoothstep(.55, .8, texture(uGrunge, vUv * vec2(.5, .21)).r + .25 - vSun.y * .10) * .6); // moss, low down
            } ${shade}
            float mu = max(dot(n, uKeyDir), 0.), face = mix(mu, smoothstep(-.5, 1., dot(n, uKeyDir)) * .8, uSort.x * green), gloss = pow(max(dot(n, hv), 0.), 26.) * .05 * green;
            vec3 c = base * (sun * (face + thru * green * vec3(1.05, 1., .45)) * mix(1., vL.z, .6) + (uSkyHere * (.58 + .42 * dot(n, uUp)) * 1.2 + under * 1.3) * mix(vL.z, 1., .25) * dull) + sun * gloss * vL.z + uSkyHere * .02 * vL.z * green;`}
            col = vec4(misty(c, d), a);
          }`,
      }));
      m.customDepthMaterial = new T.ShaderMaterial({
        glslVersion: T.GLSL3, side: T.DoubleSide, uniforms,
        vertexShader: `${HEAD} attribute vec3 leaf, place; attribute vec2 how; varying vec2 vUv; varying float vLeaf; uniform float uRocky; ${SAID.replace('uniform mat4 uShadowM; uniform highp sampler2DShadow uShadow;', '')} ${CLOUDS} ${PLACE.replace(/float shaded[\s\S]*?\n}\n/, '')}
          void main() { ${where} vUv = uv; vLeaf = leaf.x; gl_Position = projectionMatrix * viewMatrix * vec4(uEye + V, 1.); }`,
        fragmentShader: 'precision highp float; out vec4 col; varying vec2 vUv; varying float vLeaf; uniform sampler2D uSheet; void main() { if (vLeaf > .5 && texture(uSheet, vUv).a < .4) discard; col = vec4(1.); }',
      });
      m.castShadow = true;
      m.frustumCulled = false;
      this.g.add(m);
      const s = { m, g, place, how, tint, n: 0 };
      this.stands.push(s);
      return s;
    };
    this.stands = [];
    // Each sort of tree near and far, then two sorts of stone the same way.
    this.near = G.shapes.map(([a], k) => make(a, k));
    this.far = G.shapes.map(([, b], k) => make(b, k));
    this.rocks = ['a', 'b'].map((k) => {
      const more = { uSheet: { value: scan(`land-rock-${k}-c`, { flat: [96, 84, 66], srgb: true }) }, uLie: { value: scan(`land-rock-${k}-n`) } };
      return [make(stone(), 3, more), make(stone(1), 3, more)];
    });
    shapes('land-rocks.bin').then((all) => ['a', 'b'].forEach((k, i) => [all[k], all[`${k}1`]].forEach((m, j) => {
      const g = this.rocks[i][j].g, n = m.position.length / 3, leaf = new Float32Array(n * 3), big = Math.max(...m.position.filter((_, q) => q % 3 !== 1).map(Math.abs));
      for (let q = 0; q < n; q++) leaf[q * 3 + 2] = 1;
      g.setIndex(new T.BufferAttribute(m.index, 1));
      g.setAttribute('position', new T.BufferAttribute(m.position.map((v, q) => v / big - (q % 3 === 1 ? [0.13, 0.27][i] : 0)), 3));
      g.setAttribute('normal', new T.BufferAttribute(m.normal, 3));
      g.setAttribute('uv', new T.BufferAttribute(m.uv, 2));
      g.setAttribute('leaf', new T.BufferAttribute(leaf, 3));
    }))).catch((e) => console.warn(`the stones haven't turned up: ${e.message}`));
  }

  /** The ones that are only pictures. */
  distant() {
    const set = (wide, cell, from, to) => {
      const half = Math.round(wide / cell), n = half * 2, cells = []; // whole squares, or the pictures and the trees disagree
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) cells.push(i - half, j - half);
      const g = new T.InstancedBufferGeometry();
      g.setIndex([0, 1, 3, 0, 3, 2]);
      g.setAttribute('position', new T.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, -0.5, 1, 0, 0.5, 1, 0], 3));
      g.setAttribute('cell', new T.InstancedBufferAttribute(new Float32Array(cells), 2));
      g.instanceCount = cells.length / 2;
      const uniforms = { ...this.u, uShots: { value: this.grow.shots }, uBase: { value: new T.Vector2() }, uFrac: { value: new T.Vector2() }, uSpan: { value: new T.Vector4(cell, from, to, cell / CELL) }, uLeafA: { value: SORTS.map((q) => new T.Vector3(...q.leaf[0])) }, uLeafB: { value: SORTS.map((q) => new T.Vector3(...q.leaf[1])) } };
      const m = new T.Mesh(g, new T.ShaderMaterial({
        glslVersion: T.GLSL3, side: T.DoubleSide, uniforms, alphaToCoverage: this.tier.msaa > 0,
        vertexShader: `${HEAD} attribute vec2 cell; varying vec2 vUv; varying vec3 vT; varying vec3 vLight; varying vec3 vV; uniform vec2 uBase, uFrac, uChartAt; uniform vec4 uSpan; uniform vec3 uLeafA[3], uLeafB[3]; ${SAID} ${CLOUDS} ${PLACE}
          void main() {
            ivec2 id = ivec2(uBase + cell); vec3 a = hash33(ivec3(id, 71)), b = hash33(ivec3(id, 72)); gl_Position = vec4(2., 2., 2., 1.); vUv = vec2(0.); vT = vLight = vV = vec3(0.);
            vec2 rel = (cell + .15 + .7 * a.xy - uFrac) * uSpan.x, at = rel + uChartAt; float far = length(rel);
            if (far < uSpan.y * (.94 + .1 * b.z) || far > uSpan.z * (.9 + .1 * b.z)) return;
            vec3 D = spot(rel), G = groundAt(D); if (length(inSite(D)) < 92.) return;
            vec3 own = uOwn * normalize(uUp + D); vec4 q3 = mottle(at, vec2(0.), vec2(0.), own, vec3(0.), vec3(0.)); float kind; vec4 S = sowing(normalize(uUp + D), G.y, G.x, length(slopeAt(D)), G.z - uSea * uRaise, q3.rgb, q3.aa, 0., kind);
            float w = woods(own, vec3(0.), vec3(0.), G.y) * S.a; if (a.z > w * .92 + .012 * step(.3, S.a)) return;
            float size = (.62 + .75 * b.x) * mix(1., 1.25, step(1.5, uSpan.w)); vec3 dims = kind < .5 ? vec3(${SORTS[0].wide}, ${SORTS[0].tall}, 0.) : kind < 1.5 ? vec3(${SORTS[1].wide}, ${SORTS[1].tall}, 1.) : vec3(${SORTS[2].wide}, ${SORTS[2].tall}, 2.);
            vec3 V = stand(D, G.z), v = normalize(V), side = normalize(cross(v, uUp)), up = normalize(mix(uUp, cross(side, v), smoothstep(.45, .9, -dot(v, uUp)) * .8));
            V += side * position.x * dims.x * size * (b.y > .5 ? 1. : -1.) + up * position.y * dims.y * size - uUp * .3;
            vUv = vec2((position.x + .5 + dims.z) / 3., position.y); vV = V; int sort = int(dims.z + .5); vT = mix(uLeafA[sort], uLeafB[sort], b.z);
            vec3 l = vec3(dot(uKeyDir, side) * (b.y > .5 ? 1. : -1.), dot(uKeyDir, uUp), -dot(uKeyDir, v)); vLight = l * (1. - .8 * cloudy(D));
            gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * V, 1.);
          }`,
        fragmentShader: `precision highp float; out vec4 col; varying vec2 vUv; varying vec3 vT; varying vec3 vLight; varying vec3 vV; uniform sampler2D uShots; uniform vec3 uSunHere, uSkyHere; uniform float uAirAmt; ${MIST}
          void main() {
            vec4 t = texture(uShots, vUv); float a = clamp((t.a - .45) / max(fwidth(t.a), .1) + .5, 0., 1.); if (a < ${this.tier.msaa > 0 ? '.06' : '.5'}) discard;
            t.rgb /= max(t.a, .05); float x = (fract(vUv.x * 3.) - .5) * 1.7; vec3 n = normalize(vec3(x, (t.g * 2. - 1.) * .9 + vUv.y * .5, .75));
            float mu = smoothstep(-.35, 1.1, dot(n, normalize(vLight + 1e-4))) * length(vLight);
            vec3 base = mix(vec3(.17, .13, .10) * t.r, vT * t.r * 3., t.b);
            col = vec4(misty(base * (uSunHere * mu * .62 + uSkyHere * (.25 + .55 * vUv.y)), length(vV)), a);
          }`,
      }));
      m.frustumCulled = false;
      m.userData = { cell, uniforms };
      this.g.add(m);
      return m;
    };
    const edge = this.reach * CELL, w = { low: 210, medium: 340, high: 480 }[this.tier.name] ?? 340;
    this.shots = [set(w, CELL, edge, w), set(w * 3.4, CELL * 3, w, w * 3.4)];
  }

  /** What grows in one square, if anything: the same sums as the pictures use. */
  at(i, j) {
    const key = `${i},${j}`, got = this.kept.get(key);
    if (got !== undefined) return got;
    const P = this.planet, a = hash3(i, j, 71), b = hash3(i, j, 72), x = (i + 0.15 + 0.7 * a[0]) * CELL, y = (j + 0.15 + 0.7 * a[1]) * CELL;
    let t = null;
    const d = P.fromChart(x, y), [sx, sy] = P.site.to(d);
    if (Math.hypot(sx, sy) > 92) {
      const wet = P.wet(d), w = P.woods(d, wet), rock = b[1] > 0.985;
      if (a[2] < w * 0.92 + 0.012 || rock) {
        const S = P.growth(d, wet, x, y);
        if (a[2] < w * S.gr * 0.92 + (S.gr > 0.3 ? 0.012 : 0)) t = { kind: S.kind, x, y, h: S.up, size: 0.62 + 0.75 * b[0], turn: b[1] * 6.283, tint: leafTint(S.kind, b[2]) };
        else if (rock && S.up > P.sea + 0.3) t = { kind: 3, x, y, h: S.up, size: 0.25 + b[0] ** 3 * 1.6, turn: b[2] * 6.283, tint: S.c.map((v) => v * S.gr + 0.10 * (1 - S.gr)) };
      }
      if (t) t.r = t.kind === 3 ? t.size * 0.8 : 0.30 * t.size;
    }
    this.kept.set(key, t);
    return t;
  }

  /** Trees somebody planted: [{ d, h, kind, size, turn, tint }]. */
  plant(list) {
    this.fixed = list;
    this.mid = null;
  }

  clear() {
    this.kept.clear();
    this.fixed = [];
    this.mid = null;
  }

  /** The same for a direction from the middle of the world, planted ones and stones counted too. For animals, say. */
  solid(d, r = 0.35) {
    const P = this.planet, [x, y] = P.toChart(d);
    if (this.hits(x, y, r)) return true;
    return this.fixed.some((f) => {
      const k = f.kind === 3 ? f.size * 0.8 : 0.30 * f.size;
      return Math.hypot(f.d[0] - d[0], f.d[1] - d[1], f.d[2] - d[2]) * RAD < k + r;
    });
  }

  /** Anything solid within reach of a place in chart metres. */
  hits(x, y, r = 0.35) {
    if (this.chart !== this.planet.chart) return false; // those were somewhere else's
    const i = Math.floor(x / CELL), j = Math.floor(y / CELL);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const t = this.kept.get(`${i + a},${j + b}`);
      if (t && (x - t.x) ** 2 + (y - t.y) ** 2 < (t.r + r) ** 2) return true;
    }
    return false;
  }

  /** `eye` is where you are, from the middle of the world; `yaw` a direction in the near frame. */
  update(eye, forward, sun) {
    const P = this.planet, above = P.above;
    this.g.visible = above < 2600 && P.u.uRock.value >= 1 && P.u.uAirAmt.value > 0.01;
    if (!this.g.visible) return;
    const c = unit(eye), [x, y] = P.toChart(c), u = this.u, L = this.L;
    this.grow.again();
    for (const w of this.weeds) {
      const l = w.userData.l;
      w.visible = above < 30;
      w.material.uniforms.uSeedAt.value.set(((x % l) + l) % l, ((y % l) + l) % l);
    }
    u.uSunHere.value.copy(sun.key);
    // When the sun's low there's a good deal more sky than sun.
    const low = Math.max(0, Math.min(1, (0.5 - u.uKeyDir.value.dot(u.uUp.value)) / 0.44));
    u.uSkyHere.value.copy(sun.sky).multiplyScalar(1 + 0.9 * low * low * (3 - 2 * low));
    u.uMist.value.copy(sun.mist);
    u.uChartAt.value.set(x, y);
    this.lawn.visible = this.clumps.visible = above < 40;
    // Some of the clumps go round in 0.36 of the rest's time, and nine of one is twenty-five of the other.
    const K = this.clumps.userData.l * 9;
    this.clumps.material.uniforms.uSeedAt.value.set(((x % K) + K) % K, ((y % K) + K) % K);
    const fx = dot(forward, P.chart.e), fy = dot(forward, P.chart.n), fl = Math.hypot(fx, fy) || 1;
    u.uAhead.value.set(fx / fl * L * 0.3, fy / fl * L * 0.3);
    // The middle patches go into nine of the big ones twenty times and the small ones forty-five, so this can start again without anybody noticing.
    const M = L * 9;
    u.uSeedAt.value.set(((x % M) + M) % M, ((y % M) + M) % M);
    for (const m of this.shots) {
      const s = m.userData.cell, i = Math.floor(x / s), j = Math.floor(y / s);
      m.userData.uniforms.uBase.value.set(i, j);
      m.userData.uniforms.uFrac.value.set(x / s - i, y / s - j);
    }
    for (const s of this.stands) s.m.visible = above < 420;
    if (above < 420) this.settle(x, y);
    if (this.mid) u.uTreeO.value.set(this.mid[0] - x, this.mid[1] - y);
  }

  /** Work out which trees are near, a few squares at a time. */
  settle(x, y) {
    const i = Math.floor(x / CELL), j = Math.floor(y / CELL), n = this.reach;
    if (this.chart !== this.planet.chart) {
      this.chart = this.planet.chart;
      this.kept.clear();
      this.mid = null;
    }
    let left = this.planet.above < 60 ? 70 : 40, short = false;
    const list = [];
    for (let ring = 0; ring <= n; ring++) for (let a = -ring; a <= ring; a++) for (let b = -ring; b <= ring; b++) {
      if (Math.max(Math.abs(a), Math.abs(b)) !== ring) continue;
      if (!this.kept.has(`${i + a},${j + b}`) && left-- <= 0) {
        short = true;
        continue;
      }
      const t = this.at(i + a, j + b);
      if (t) list.push(t);
    }
    if (this.mid && this.mid[2] === i && this.mid[3] === j && !this.short) return;
    this.short = short;
    this.mid = [i * CELL, j * CELL, i, j];
    for (const f of this.fixed) {
      const [fx, fy] = this.planet.toChart(f.d);
      if (Math.hypot(fx - x, fy - y) < 260) list.push({ ...f, x: fx, y: fy });
    }
    for (const s of this.stands) s.n = 0;
    for (const t of list) {
      const away = Math.hypot(t.x - x, t.y - y), s = t.kind === 3 ? this.rocks[Math.floor(t.turn * 7.3) % 2][away > 9 + t.size * 14 ? 1 : 0] : (away > this.fine ? this.far : this.near)[t.kind], k = s.n;
      if (k >= this.most) continue;
      s.n++;
      s.place.setXYZ(k, t.x - this.mid[0], t.y - this.mid[1], t.kind === 3 ? t.h - 0.02 : t.h);
      s.how.setXY(k, t.size, t.turn);
      s.tint.setXYZ(k, ...t.tint);
    }
    for (const s of this.stands) {
      s.g.instanceCount = s.n;
      for (const a of [s.place, s.how, s.tint]) a.needsUpdate = true;
    }
    if (this.kept.size > 6000) for (const k of [...this.kept.keys()].slice(0, 3000)) this.kept.delete(k);
  }
}

/** The same scramble as hash33 on the graphics card. */
export function hash3(x, y, z) {
  const M = 1664525, A = 1013904223;
  let a = (Math.imul((x + 40000) | 0, M) + A) >>> 0, b = (Math.imul((y + 40000) | 0, M) + A) >>> 0, c = (Math.imul((z + 40000) | 0, M) + A) >>> 0;
  a = (a + Math.imul(b, c)) >>> 0;
  b = (b + Math.imul(c, a)) >>> 0;
  c = (c + Math.imul(a, b)) >>> 0;
  a ^= a >>> 16;
  b ^= b >>> 16;
  c ^= c >>> 16;
  a = (a + Math.imul(b, c)) >>> 0;
  b = (b + Math.imul(c, a)) >>> 0;
  c = (c + Math.imul(a, b)) >>> 0;
  return [a / 4294967295, b / 4294967295, c / 4294967295];
}

/** Something to stand in for a boulder until the real ones come. */
function stone(fine = 2) {
  const g = new T.IcosahedronGeometry(1, fine), p = g.attributes.position, leaf = [], uv = [], dirs = Array.from({ length: 9 }, (_, i) => new T.Vector3(Math.sin(i * 2.4), Math.cos(i * 1.7) * 0.8, Math.cos(i * 2.4)).normalize()), v = new T.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    let r = 1.05;
    for (const [j, d] of dirs.entries()) r = Math.min(r, (0.74 + (j % 4) * 0.07) / Math.max(0.05, v.dot(d)));
    r *= 1 + 0.05 * Math.sin(v.x * 9 + v.y * 7) * Math.cos(v.z * 8);
    p.setXYZ(i, v.x * r * 1.15, v.y * r * 0.72 + 0.12, v.z * r);
    leaf.push(0, 0, 1);
    uv.push(v.x * 0.4 + v.y * 0.21, v.z * 0.4 - v.y * 0.33);
  }
  g.computeVertexNormals();
  g.setAttribute('leaf', new T.Float32BufferAttribute(leaf, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  if (!g.index) g.setIndex(Array.from({ length: p.count }, (_, i) => i));
  return g;
}
