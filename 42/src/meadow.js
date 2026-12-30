// Whatever is growing where you are, wherever that happens to be: grass that goes with you, trees that stay
// put, and pictures of trees beyond those. None of it is stored. Each square of the world always grows the
// same thing, so you can walk away from a tree and come back to it.
import * as T from '../vendor/three.js';
import { AIRGL } from './air.js';
import { NOISE } from './glsl.js';
import { rng } from './gfx.js';
import { BITS, CLOUDS, LIE, MAPS, SOWING } from './planet.js';
import { RAD, dot, unit } from './sphere.js';
import { SORTS, grove } from './trees.js';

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
    this.trees();
    this.distant();
  }

  /** The same tufts, over and over, wherever you happen to be looking. */
  grass() {
    const n = this.tier.grass, L = (this.L = this.tier.lawn), r = rng(17), p = [], idx = [];
    for (let b = 0; b < 4; b++) {
      const base = p.length / 3;
      for (const [w, h] of [[-1, 0], [1, 0], [-0.85, 0.4], [0.85, 0.4], [-0.5, 0.75], [0.5, 0.75], [0, 1]]) p.push(w, h, b);
      idx.push(...[0, 1, 3, 0, 3, 2, 2, 3, 5, 2, 5, 4, 4, 5, 6].map((i) => i + base));
    }
    const seed = [], shape = [];
    for (let i = 0; i < n; i++) {
      // Half of them stay close, where you can see them properly.
      const l = i % 2 ? L : L * 0.4;
      seed.push(r() * l, r() * l, l);
      shape.push(r() * 6.283, 0.55 + r() * 0.9, r() * 6.283, r());
    }
    const g = new T.InstancedBufferGeometry(), f = (x) => x.toFixed(4);
    g.setIndex(idx);
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    g.setAttribute('seed', new T.InstancedBufferAttribute(new Float32Array(seed), 3));
    g.setAttribute('shape', new T.InstancedBufferAttribute(new Float32Array(shape), 4));
    g.instanceCount = n;
    this.lawn = new T.Mesh(g, new T.ShaderMaterial({
      glslVersion: T.GLSL3, side: T.DoubleSide, uniforms: this.u,
      vertexShader: `${HEAD} attribute vec3 seed; attribute vec4 shape; varying vec3 vC; varying float vDist; uniform vec2 uChartAt, uSeedAt, uAhead; ${SAID} ${CLOUDS} ${PLACE}
        void main() {
          float L = seed.z; vec2 ahead = uAhead * L / ${f(L)}, off = mod(seed.xy - uSeedAt - ahead, L) - L * .5, rel = off + ahead, at = rel + uChartAt;
          float away = length(rel), edge = smoothstep(1., .72, max(abs(off.x), abs(off.y)) / L * 2.);
          vec3 D = spot(rel), G = groundAt(D); vec2 sl = slopeAt(D); vec2 st = inSite(D); float mown = 1.;
          if (length(st) < 95.) { vec4 t = textureLod(uSiteTone, st / 192. + .5, 0.); mown = t.z; sl = t.xy; }
          vec4 q1 = textureLod(uGrunge, at / 6.3, 0.), q3 = mottle(at, vec2(0.), vec2(0.), uOwn * normalize(uUp + D), vec3(0.), vec3(0.));
          float kind; vec4 S = sowing(normalize(uUp + D), G.y, G.x, length(sl), G.z - uSea * uRaise, q3.rgb, q1.bb, 0., kind);
          float thick = S.a * mown * mix(.55, 1.2, q3.r) * smoothstep(.10, .42, q1.r + S.a * .22), grow = step(shape.w * .92 + .04, thick) * edge;
          float k = position.y, b = position.z, h = (.10 + .26 * S.a * mix(.45, 1.2, q3.g)) * shape.y * (1. - b * .13) * grow;
          float t = shape.x + b * 1.7, c = cos(t), s = sin(t);
          float wind = sin(uTime * 1.3 + at.x * .35 + at.y * .22) * .5 + sin(uTime * 2.9 + at.y * .8 + shape.z) * .18 + sin(uTime * .7 - at.x * .06) * .4;
          float bend = (.36 + .26 * sin(shape.z + b * 2.) + wind * .34) * k * k * h, w = position.x * (.0075 + .0011 * away) * step(.001, h);
          vec3 p = vec3(w * c + bend * s, k * h, -w * s + bend * c); p.xz += vec2(s, c) * .045;
          float push = smoothstep(.75, .1, away) * k; p.xz += rel / max(away, .05) * push * .3; p.y *= 1. - push * .6;
          vec3 V = stand(D, G.z) - uUp * .02; float sun = (1. - .8 * cloudy(D)) * shaded(V + uUp * .12);
          vec3 up = normalize(uUp - uChartE * sl.x - uChartN * sl.y);
          V += uChartE * p.x + uUp * p.y + uChartN * p.z; vDist = length(V);
          vec3 n = normalize(up + (uChartE * s + uChartN * c) * .45), v = -V / vDist;
          vec3 tint = S.rgb * (.72 + .75 * fract(shape.w * 7.3));
          tint = mix(tint, vec3(.46, .38, .20), step(.90, fract(shape.w * 31.7)) * .6); // last year's
          float bloom = step(.990, fract(shape.w * 91.7)) * step(b, .5) * step(.6, k) * step(.45, q3.b);
          tint = mix(tint, mix(vec3(.90, .82, .50), vec3(.86, .42, .46), step(.5, fract(shape.w * 53.))), bloom);
          float thru = pow(max(dot(-v, uKeyDir), 0.), 3.) * k; // light coming through the blades
          vC = tint * mix(.30, 1.12, k) * (uSunHere * sun * (.30 + .60 * max(dot(n, uKeyDir), 0.) + .9 * thru) + uSkyHere * (.55 + .5 * k));
          gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * V, 1.);
        }`,
      fragmentShader: `precision highp float; out vec4 col; varying vec3 vC; varying float vDist; uniform float uAirAmt; ${MIST} void main() { col = vec4(misty(vC, vDist), 1.); }`,
    }));
    this.lawn.frustumCulled = false;
    this.g.add(this.lawn);
  }

  /** The ones near enough to walk round. */
  trees() {
    const reach = { low: 6, medium: 9, high: 12 }[this.tier.name] ?? 9, most = (this.most = (reach * 2 + 1) ** 2 + 90);
    this.reach = reach;
    const vary = 'varying vec2 vUv; varying vec3 vL; varying vec3 vN; varying vec3 vV; varying vec3 vT; varying float vSun;';
    const where = `
      vec3 q = position * how.x; float c = cos(how.y), s = sin(how.y); q = vec3(q.x * c + q.z * s, q.y, -q.x * s + q.z * c);
      vec3 nn = vec3(normal.x * c + normal.z * s, normal.y, -normal.x * s + normal.z * c);
      vec2 rel = place.xy + uTreeO; vec3 D = spot(rel);
      float w = sin(uTime * .9 + place.x * .13) * .5 + sin(uTime * 2.3 + place.y * .3 + position.y) * .22; q.xz += vec2(w, w * .6) * leaf.y * .035 * how.x + leaf.x * vec2(sin(uTime * 4.1 + position.x * 5.), cos(uTime * 3.7 + position.z * 5.)) * .012;
      vec3 V = stand(D, place.z) + uChartE * q.x + uUp * q.y + uChartN * q.z;`;
    this.stands = [...this.grow.shapes, stone()].map((shape, kind) => {
      const g = new T.InstancedBufferGeometry();
      g.setIndex(shape.index);
      for (const k of ['position', 'normal', 'uv', 'leaf']) g.setAttribute(k, shape.attributes[k]);
      const place = new T.InstancedBufferAttribute(new Float32Array(most * 3), 3), how = new T.InstancedBufferAttribute(new Float32Array(most * 2), 2), tint = new T.InstancedBufferAttribute(new Float32Array(most * 3), 3);
      for (const a of [place, how, tint]) a.setUsage(T.DynamicDrawUsage);
      g.setAttribute('place', place);
      g.setAttribute('how', how);
      g.setAttribute('tint', tint);
      g.instanceCount = 0;
      const uniforms = { ...this.u, uSheet: { value: this.grow.sheet }, uBark: { value: new T.Vector3(...(SORTS[kind]?.bark ?? [0.30, 0.27, 0.235])) }, uRocky: { value: kind === 3 ? 1 : 0 } };
      const m = new T.Mesh(g, new T.ShaderMaterial({
        glslVersion: T.GLSL3, side: T.DoubleSide, uniforms, alphaToCoverage: this.tier.msaa > 0,
        vertexShader: `${HEAD} attribute vec3 leaf, place, tint; attribute vec2 how; ${vary} ${SAID} ${CLOUDS} ${PLACE}
          void main() { ${where}
            vUv = uv; vL = leaf; vN = normalize(uChartE * nn.x + uUp * nn.y + uChartN * nn.z); vV = V; vT = tint; vSun = 1. - .8 * cloudy(D);
            gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * V, 1.); }`,
        fragmentShader: `precision highp float; precision highp int; precision highp sampler2DShadow; out vec4 col; ${vary} uniform sampler2D uSheet, uGrunge; uniform sampler2DShadow uShadow; uniform mat4 uShadowM; uniform float uShadowOn, uAirAmt, uRocky; uniform vec3 uEye, uBark, uSunHere, uSkyHere, uKeyDir, uUp, uChartE, uChartN; ${MIST}
          void main() {
            vec4 t = texture(uSheet, vUv); float a = 1.;
            if (vL.x > .5) { vec2 px = fwidth(vUv) * 1024.; float l = max(0., log2(max(px.x, px.y))); a = clamp((t.a * (1. + l * .22) - .42) / max(fwidth(t.a), .08) + .5, 0., 1.); if (a < ${this.tier.msaa > 0 ? '.06' : '.5'}) discard; }
            vec3 v = -normalize(vV), n = normalize(vN); if (vL.x < .5 && dot(n, v) < 0.) n = -n;
            vec3 base; float lum = dot(t.rgb, vec3(.35, .5, .15));
            if (uRocky > .5) {
              vec4 g = texture(uGrunge, vUv * 3.1), k = texture(uGrunge, vUv * 13.7);
              n = normalize(n + (uChartE * (g.r - .5) + uChartN * (g.g - .5)) * .9 + (uChartE * (k.g - .5) + uUp * (k.r - .5)) * .5);
              base = uBark * (.45 + .8 * g.b) * (.7 + .6 * k.r); base = mix(base, vT * .9, smoothstep(.45, .8, dot(n, uUp) * .7 + g.g * .5) * .65);
            } else base = vL.x > .5 ? vT * lum * 3.3 : uBark * lum * 2.3 * (.55 + .45 * vL.z);
            float sh = 1., d = length(vV);
            if (uShadowOn > .5 && d < 27.) {
              vec4 s = uShadowM * vec4(uEye + vV + n * .10, 1.); vec3 c = s.xyz / s.w;
              if (all(greaterThan(c, vec3(.004))) && all(lessThan(c, vec3(.996)))) sh = mix(1., texture(uShadow, vec3(c.xy, c.z - .0022)), smoothstep(27., 19., d));
            }
            sh = mix(sh, 1., vL.x * .35);
            float mu = dot(n, uKeyDir), face = vL.x > .5 ? smoothstep(-.55, 1., mu) * .85 : max(mu, 0.);
            float thru = vL.x * pow(max(dot(-v, uKeyDir), 0.), 4.) * 1.3 * smoothstep(.5, 1., vL.z);
            vec3 c = base * (uSunHere * vSun * sh * (face + thru) * mix(1., vL.z, .55) + uSkyHere * (.55 + .45 * dot(n, uUp)) * mix(1., vL.z, .8) * 1.15);
            col = vec4(misty(c, d), a);
          }`,
      }));
      m.customDepthMaterial = new T.ShaderMaterial({
        glslVersion: T.GLSL3, side: T.DoubleSide, uniforms,
        vertexShader: `${HEAD} attribute vec3 leaf, place; attribute vec2 how; varying vec2 vUv; varying float vLeaf; ${SAID.replace('uniform mat4 uShadowM; uniform highp sampler2DShadow uShadow;', '')} ${CLOUDS} ${PLACE.replace(/float shaded[\s\S]*?\n}\n/, '')}
          void main() { ${where} vUv = uv; vLeaf = leaf.x; gl_Position = projectionMatrix * viewMatrix * vec4(uEye + V, 1.); }`,
        fragmentShader: 'precision highp float; out vec4 col; varying vec2 vUv; varying float vLeaf; uniform sampler2D uSheet; void main() { if (vLeaf > .5 && texture(uSheet, vUv).a < .4) discard; col = vec4(1.); }',
      });
      m.castShadow = true;
      m.frustumCulled = false;
      this.g.add(m);
      return { m, g, place, how, tint, n: 0 };
    });
  }

  /** The ones that are only pictures. */
  distant() {
    const set = (wide, cell, from, to) => {
      const n = Math.round(wide * 2 / cell), cells = [];
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) cells.push(i - n / 2, j - n / 2);
      const g = new T.InstancedBufferGeometry();
      g.setIndex([0, 1, 3, 0, 3, 2]);
      g.setAttribute('position', new T.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, -0.5, 1, 0, 0.5, 1, 0], 3));
      g.setAttribute('cell', new T.InstancedBufferAttribute(new Float32Array(cells), 2));
      g.instanceCount = cells.length / 2;
      const uniforms = { ...this.u, uShots: { value: this.grow.shots }, uBase: { value: new T.Vector2() }, uFrac: { value: new T.Vector2() }, uSpan: { value: new T.Vector4(cell, from, to, cell / CELL) } };
      const m = new T.Mesh(g, new T.ShaderMaterial({
        glslVersion: T.GLSL3, side: T.DoubleSide, uniforms, alphaToCoverage: this.tier.msaa > 0,
        vertexShader: `${HEAD} attribute vec2 cell; varying vec2 vUv; varying vec3 vT; varying vec3 vLight; varying vec3 vV; uniform vec2 uBase, uFrac, uChartAt; uniform vec4 uSpan; ${SAID} ${CLOUDS} ${PLACE}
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
            vUv = vec2((position.x + .5 + dims.z) / 3., position.y); vV = V; vT = S.rgb * (.75 + .5 * b.z);
            vec3 l = vec3(dot(uKeyDir, side) * (b.y > .5 ? 1. : -1.), dot(uKeyDir, uUp), -dot(uKeyDir, v)); vLight = l * (1. - .8 * cloudy(D));
            gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * V, 1.);
          }`,
        fragmentShader: `precision highp float; out vec4 col; varying vec2 vUv; varying vec3 vT; varying vec3 vLight; varying vec3 vV; uniform sampler2D uShots; uniform vec3 uSunHere, uSkyHere; uniform float uAirAmt; ${MIST}
          void main() {
            vec4 t = texture(uShots, vUv); float a = clamp((t.a - .45) / max(fwidth(t.a), .1) + .5, 0., 1.); if (a < ${this.tier.msaa > 0 ? '.06' : '.5'}) discard;
            t.rgb /= max(t.a, .05); float x = (fract(vUv.x * 3.) - .5) * 1.7; vec3 n = normalize(vec3(x, (t.g * 2. - 1.) * .9 + vUv.y * .5, .75));
            float mu = smoothstep(-.45, 1., dot(n, normalize(vLight + 1e-4))) * length(vLight);
            vec3 base = mix(vec3(.25, .2, .16) * t.r, vT * t.r * 3.3, t.b);
            col = vec4(misty(base * (uSunHere * mu * .85 + uSkyHere * (.35 + .6 * vUv.y)), length(vV)), a);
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
        if (a[2] < w * S.gr * 0.92 + (S.gr > 0.3 ? 0.012 : 0)) t = { kind: S.kind, x, y, h: S.up, size: 0.62 + 0.75 * b[0], turn: b[1] * 6.283, tint: S.c.map((v) => v * (0.75 + 0.5 * b[2])) };
        else if (rock && S.up > P.sea + 0.3) t = { kind: 3, x, y, h: S.up - 0.05, size: 0.25 + b[0] ** 3 * 1.6, turn: b[2] * 6.283, tint: S.c.map((v) => v * S.gr + 0.10 * (1 - S.gr)) };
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

  /** Anything solid within reach of a place in chart metres. */
  hits(x, y, r = 0.35) {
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
    u.uSunHere.value.copy(sun.key);
    u.uSkyHere.value.copy(sun.sky);
    u.uMist.value.copy(sun.mist);
    u.uChartAt.value.set(x, y);
    this.lawn.visible = above < 40;
    const fx = dot(forward, P.chart.e), fy = dot(forward, P.chart.n), fl = Math.hypot(fx, fy) || 1;
    u.uAhead.value.set(fx / fl * L * 0.3, fy / fl * L * 0.3);
    // Five of the small patches go into two of the big ones, so this can start again without anybody noticing.
    const M = L * 2;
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
      const s = this.stands[t.kind], k = s.n;
      if (k >= this.most) continue;
      s.n++;
      s.place.setXYZ(k, t.x - this.mid[0], t.y - this.mid[1], t.h);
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

/** A boulder. */
function stone() {
  const g = new T.IcosahedronGeometry(1, 3), p = g.attributes.position, leaf = [], uv = [], dirs = Array.from({ length: 9 }, (_, i) => new T.Vector3(Math.sin(i * 2.4), Math.cos(i * 1.7) * 0.8, Math.cos(i * 2.4)).normalize()), v = new T.Vector3();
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
