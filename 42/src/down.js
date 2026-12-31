// The way down. Officially there's nothing here: a wet moor, a bus that's just gone, and a brick hut with a lift in it.
// The lift goes down through everything the world on top is made of, and out through the roof of the yard.
//
// None of it's needed twice. It's put up while the title's on, and taken away again as soon as you've got out.
import * as T from '../vendor/three.js';
import { far } from './car.js';
import { Frame } from './frame.js';
import { AIR, HAZE } from './glsl.js';
import { MATS, TEX, outfit, rng } from './gfx.js';
import { C, Kit } from './kit.js';
import { PY, U, noise, out, place } from './layout.js';
import { points } from './points.js';
import { scan, scanStack, scansIn, shapes } from './scans.js';
import { LIFT, LIFT_LAST, NOTES } from './script.js';
import { Sheet } from './signs.js';

const TAU = Math.PI * 2, EYE = 1.62;
const V = (x, y, z) => new T.Vector3(x, y, z);
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const mix = (a, b, k) => a + (b - a) * k;
const near = (a, b, dt, k) => a + (b - a) * (1 - Math.exp(-dt * k));
const breath = () => new Promise((ok) => setTimeout(ok, 0));
const v3 = (a) => new T.Vector3(...a);

// ---------------------------------------------------------------- the moor: where things are
//
// In metres, from the middle of the lift. You start in the bus shelter, looking north; the hut's across the road.

const SUNNY = { az: -0.50, el: 0.088, wide: 0.105 }; // which way, how high, and how big: it's a very old sun, and it's not going anywhere
const SUN = V(Math.sin(SUNNY.az) * Math.cos(SUNNY.el), Math.sin(SUNNY.el), -Math.cos(SUNNY.az) * Math.cos(SUNNY.el));
const WATER = -0.36; // the lift's floor is nought, and so's the hut's
const HUT = { x: 1.75, z0: -1.75, z1: 2.6, h: 2.72, wall: 0.22, door: 0.5 };
const SHELTER = { x: 1.1, z: 25.6, w: 3.3, d: 2.0, h: 2.35 };
const START = { x: 0.95, z: 25.75, yaw: 0.10 };
const LAMP = V(0, 2.52, 3.12);
const GLIM = V(SHELTER.x - 0.5, 2.18, SHELTER.z + 0.1);
/** The road, west to north-east, and the bus somewhere along it. */
const ROAD = [[-400, 180], [-120, 62], [-46, 31], [-16, 22.8], [0, 21.2], [10, 18.4], [18, 11], [25, -3], [32, -24], [42, -62], [60, -130], [110, -290], [260, -700]];
/** The boards, from the road to the door. */
const BOARDS = [[-1.5, 18.9], [-1.9, 16.2], [-1.2, 13.2], [0.5, 10.4], [0.9, 7.6], [0.15, 5.2], [0, 3.1]];

const line = (pts, n) => {
  const c = new T.CatmullRomCurve3(pts.map(([x, z]) => V(x, 0, z)), false, 'centripetal'), l = c.getSpacedPoints(n);
  return l.map((p) => [p.x, p.z]);
};
/** How far (x, z) is from a line, and on which side. */
const off = (l, x, z) => {
  let best = 1e18, side = 1;
  for (let i = 0; i < l.length - 1; i++) {
    const [ax, az] = l[i], bx = l[i + 1][0] - ax, bz = l[i + 1][1] - az, t = clamp(((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz)), dx = x - ax - bx * t, dz = z - az - bz * t, d = dx * dx + dz * dz;
    if (d < best) {
      best = d;
      side = bx * dz - bz * dx > 0 ? 1 : -1;
    }
  }
  return Math.sqrt(best) * side;
};
const road = line(ROAD, 260), boards = line(BOARDS, 40);
const box = (x, z, x0, x1, z0, z1) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1));

/** How high the ground is, how far that is from the middle of the road, and how trodden. */
function lay(x, z) {
  const r = off(road, x, z), a = Math.abs(r), b = Math.abs(off(boards, x, z)), hut = box(x, z, -HUT.x, HUT.x, HUT.z0, HUT.z1), bus = box(x, z, SHELTER.x - 1.7, SHELTER.x + 1.7, SHELTER.z - 1.4, SHELTER.z + 0.9), d = Math.hypot(x, z - 12);
  let h = -0.135 + (noise(x * 0.105 + 9, z * 0.105 + 4) - 0.52) * 0.92 + (noise(x * 0.33, z * 0.33 + 7) - 0.5) * 0.30 + (noise(x * 1.1 + 3, z * 1.1) - 0.5) * 0.09;
  // Far off it rolls a little, so that there's an edge to it, and another edge behind that.
  h += (noise(x * 0.0085 + 5.3, z * 0.0085 + 2.1) - 0.42) * 7 * smooth(70, 420, d);
  // Two pools where they catch the sun.
  for (const [px, pz, pr, k] of [[-8.5, 9.5, 5.5, 0.55], [-17, -4, 9, 0.6], [6.4, 11.5, 2.6, 0.45], [-34, -34, 17, 0.7]]) h -= k * (1 - smooth(0.35, 1, Math.hypot((x - px) * 0.8, z - pz) / pr));
  h = mix(h, -0.44, (1 - smooth(0.2, 0.9, Math.abs(a - 2.75))) * 0.7);
  h = mix(h, -0.12 - a * a * 0.016, 1 - smooth(1.75, 2.7, a));
  h = mix(h, -0.20, (1 - smooth(0.35, 1.5, b)) * 0.8);
  h = mix(h, -0.10, 1 - smooth(0.3, 1.8, hut));
  h = mix(h, -0.08, 1 - smooth(0.1, 0.9, bus));
  return { h, r, worn: Math.max(1 - smooth(0.3, 1.1, b), 1 - smooth(0.2, 1.4, hut), 1 - smooth(0.2, 1.1, bus)) };
}

// ---------------------------------------------------------------- what the shaders share

/** The sky over it: rain most of the way up, and an old sun that can't be bothered to set. */
const SKY = /* glsl */`
uniform vec3 uSunAt; uniform sampler2D uGrunge;
vec3 heavens(vec3 d, float fine) {
  float y = max(d.y, 0.), s = max(dot(d, uSunAt), 0.), round_ = atan(d.x, -d.z);
  vec3 c = mix(hazeColor(d), vec3(.074, .088, .116) + uHzGlow * pow(s, 4.) * .16, 1. - exp(-y * 2.7));
  vec2 q = d.xz / (y + .11);
  float n = texture(uGrunge, q * vec2(.041, .083) + uTime * .0007).r * .52 + texture(uGrunge, q * vec2(.13, .21) + .3 + uTime * .0011).g * .32 + texture(uGrunge, q * .47 + .7).b * .16 * fine + .08 * (1. - fine);
  float k = smoothstep(.015, .20, y);
  c *= mix(1., .50 + 1.02 * n, k);
  c += uHzGlow * pow(s, 3.) * smoothstep(.46, .70, n) * .20 * k;
  // Rain coming down somewhere else as well.
  float veil = textureLod(uGrunge, vec2(round_ * .24 + y * .10, .4 + y * .02), 3.).g * .75 + textureLod(uGrunge, vec2(round_ * .7 + y * .22, y * .03), 3.).r * .25;
  c *= 1. - .30 * smoothstep(.42, .60, veil) * smoothstep(.40, .04, y);
  float r = acos(clamp(dot(d, uSunAt), -1., 1.)) / ${SUNNY.wide.toFixed(4)};
  float bar = texture(uGrunge, vec2(round_ * .30 + .13, d.y * 1.9 + .06)).r * .62 + texture(uGrunge, vec2(round_ * .9, d.y * 5.6)).g * .38;
  float thin = mix(1., .30, smoothstep(.47, .60, bar)) * mix(.42, 1., smoothstep(-.01, .17, d.y));
  c = mix(c, vec3(1.55, .245, .040) * (.40 + .60 * sqrt(max(1. - r * r, 0.))) * thin + c * .35, smoothstep(1.012, .985, r) * smoothstep(-.004, .004, d.y));
  c += vec3(.36, .085, .020) * exp(-max(r - 1., 0.) * 1.9) * thin * smoothstep(.98, 1.02, r) * .75;
  return c;
}`;

/** Lamps you can see from the moor: over the door, in the shelter, and on the back of the bus. */
const GLOWS = /* glsl */`
uniform vec4 uGlow[3]; uniform vec3 uGlowC[3];`;

const BRICK = /* glsl */`
{
  vec3 n_ = abs(vOwnN);
  if (n_.y < .6) {
    float u_ = (n_.x > n_.z ? vOwn.z : vOwn.x) + 40., v_ = vOwn.y + 60., row_ = floor(v_ / .075), run_ = u_ / .225 + mod(row_, 2.) * .5, one_ = floor(run_);
    vec2 f_ = vec2(fract(run_), fract(v_ / .075)), e_ = min(f_, 1. - f_) * vec2(.225, .075) + (grime_.xz - .5) * .0035;
    float d_ = min(e_.x, e_.y), px_ = length(fwidth(vec2(u_, v_))), joint_ = 1. - smoothstep(.0035 - px_ * .5, .0065 + px_ * .5, d_), a_ = fract(sin(dot(vec2(one_, row_), vec2(12.99, 78.23))) * 43758.5), b_ = fract(a_ * 91.7);
    vec3 clay_ = mix(vec3(.112, .054, .038), vec3(.172, .084, .058), a_); clay_ = mix(clay_, vec3(.082, .052, .044), step(.88, b_)); clay_ = mix(clay_, vec3(.205, .120, .080), step(b_, .07));
    clay_ *= (.72 + .5 * grime_.r) * mix(1., skin_.tone, .7);
    diffuseColor.rgb = mix(clay_, vec3(.120, .112, .098) * mix(1., skin_.tone, .6), joint_) * mix(1., .55, smoothstep(.45, .75, grime_.g)) * mix(.55, 1., smoothstep(-.1, 1.1, vOwn.y + grime_.r * .7));
    skin_.lean = vec3(0.); vec2 way_ = e_.x < e_.y ? vec2(sign(f_.x - .5), 0.) : vec2(0., sign(f_.y - .5)); way_ *= smoothstep(.013, .005, d_) * .55 * smoothstep(.006, .0015, px_);
    skin_.lean += (n_.x > n_.z ? vec3(0., way_.y, way_.x) : vec3(way_.x, way_.y, 0.)) + (vec3(a_, b_, a_ * b_ * 2.) - .5) * .05; skin_.hollow *= mix(1., .55, joint_);
    rough_ = mix(.70, .92, joint_); metal_ = 0.;
  }
}`;
/** It's been raining since before there was anybody to complain. */
const WET = /* glsl */`
{ float up_ = smoothstep(.2, .9, vOwnN.y), w_ = clamp(up_ * .75 + .55 * smoothstep(.40, .70, grime_.b * .6 + grime_.r * .5), 0., 1.) * (1. - min(vMat.z, 1.));
  diffuseColor.rgb *= mix(1., .62, w_); rough_ = mix(rough_, .16 + .16 * grime_.g, w_ * .85); metal_ *= 1. - w_ * .3; }`;

// ---------------------------------------------------------------- the moor itself

/** Peat, water, and a road, all one sheet. The holes fill themselves. */
function earth(W) {
  const n = { low: 150, medium: 250, high: 320 }[W.tier.name] ?? 250, inner = 0.68, core = 34, cell = core / (n / 2 * inner), outer = Math.round(n / 2 * (1 - inner)), grow = 1.0 + 0.19 * (250 / n) ** 0.9;
  const along = Array.from({ length: n + 1 }, (_, i) => {
    const k = i - n / 2, a = Math.abs(k), m = a - (n / 2 - outer);
    return Math.sign(k) * (m <= 0 ? a * cell : (n / 2 - outer) * cell + cell * grow * (grow ** m - 1) / (grow - 1));
  });
  const pos = new Float32Array((n + 1) ** 2 * 3), how = new Float32Array((n + 1) ** 2 * 3), nor = new Float32Array((n + 1) ** 2 * 3), idx = [];
  return {
    rows: n + 1,
    row(j) {
      for (let i = 0; i <= n; i++) {
        const x = along[i], z = along[j] + 12, q = lay(x, z), k = (j * (n + 1) + i) * 3;
        pos.set([x, Math.max(q.h, WATER), z], k);
        how.set([q.h, q.r, q.worn], k);
      }
    },
    done() {
      const at = (i, j) => how[(clamp(j, 0, n) * (n + 1) + clamp(i, 0, n)) * 3];
      for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
        const k = (j * (n + 1) + i) * 3, x = (at(i + 1, j) - at(i - 1, j)) / (along[Math.min(n, i + 1)] - along[Math.max(0, i - 1)]), z = (at(i, j + 1) - at(i, j - 1)) / (along[Math.min(n, j + 1)] - along[Math.max(0, j - 1)]), l = Math.hypot(x, z, 1);
        nor.set([-x / l, 1 / l, -z / l], k);
        if (i < n && j < n) {
          const p = j * (n + 1) + i;
          idx.push(p, p + n + 1, p + 1, p + 1, p + n + 1, p + n + 2);
        }
      }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.BufferAttribute(pos, 3));
      g.setAttribute('normal', new T.BufferAttribute(nor, 3));
      g.setAttribute('how', new T.BufferAttribute(how, 3));
      g.setIndex(idx);
      const m = new T.Mesh(g, new T.ShaderMaterial({
        glslVersion: T.GLSL3,
        uniforms: { ...AIR, ...W.u, uGc: { value: scanStack('land-ground-c', 6) }, uGn: { value: scanStack('land-ground-n', 6) } },
        vertexShader: 'attribute vec3 how; varying vec3 vWorld; varying vec3 vN; varying vec3 vHow; void main() { vHow = how; vN = normal; vec4 w = modelMatrix * vec4(position, 1.); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: `precision highp float; precision highp sampler2DArray; out vec4 col; varying vec3 vWorld; varying vec3 vN; varying vec3 vHow;
          uniform sampler2DArray uGc, uGn; uniform vec3 uDusk, uLow;
          ${HAZE} ${SKY} ${GLOWS}
          float into(vec3 p, vec3 r, vec3 a, vec3 b) { vec3 i = 1. / r, t0 = (a - p) * i, t1 = (b - p) * i, lo = min(t0, t1), hi = max(t0, t1); float n = max(max(lo.x, lo.y), lo.z), f = min(min(hi.x, hi.y), hi.z); return n < f && f > 0. ? max(n, 0.) : -1.; }
          /** What's in a puddle when you look at it: sky, mostly, and whatever's standing in the way of it. */
          vec3 mirror(vec3 p, vec3 r, float rough) {
            r.y = abs(r.y) + .002; r = normalize(r); vec3 c = heavens(r, 0.);
            float t = into(p, r, vec3(${-HUT.x}, 0., ${HUT.z0}), vec3(${HUT.x}, ${HUT.h}, ${HUT.z1}));
            if (t > 0.) { vec3 q = p + r * t, l = uGlow[0].xyz - q; c = vec3(.030, .021, .018) + (q.z > ${(HUT.z1 - 0.02).toFixed(2)} ? vec3(.17, .075, .048) * uGlowC[0] * max(l.z, 0.) / pow(dot(l, l) + .05, 1.5) * .5 : vec3(0.)); }
            t = into(p, r, vec3(${(SHELTER.x - SHELTER.w / 2).toFixed(2)}, 0., ${(SHELTER.z - SHELTER.d / 2).toFixed(2)}), vec3(${(SHELTER.x + SHELTER.w / 2).toFixed(2)}, ${SHELTER.h}, ${(SHELTER.z + SHELTER.d / 2).toFixed(2)}));
            if (t > 0.) c = vec3(.045, .042, .038);
            for (int i = 0; i < 3; i++) { vec3 l = uGlow[i].xyz - p; float a = max(dot(l, r), 0.), m = length(l - r * a), w = uGlow[i].w + a * rough; c += uGlowC[i] * smoothstep(w, w * .2, m) * uGlow[i].w * uGlow[i].w / (w * w) * 2.6; }
            return c;
          }
          /** Rings, where drops have landed. */
          vec2 rings(vec2 p, float px) {
            vec2 s = vec2(0.);
            for (int k = 0; k < 3; k++) {
              vec2 q = p * (2.3 + float(k) * .9) + float(k) * 7.3, i = floor(q); vec2 f = q - i;
              float h = fract(sin(dot(i, vec2(12.99, 78.23)) + float(k)) * 43758.5), t = uTime * (1.1 + .5 * h) + h * 17., g = floor(t), a = t - g; vec2 c = vec2(fract(h * 91.7 + g * .37), fract(h * 53.3 + g * .73)) * .5 + .25;
              vec2 d = f - c; float r = length(d), w = r - a * .42; s += d / max(r, .02) * cos(w * 74.) * exp(-w * w * 420.) * (1. - a) * (1. - a) * smoothstep(.42, .36, r);
            }
            return s * smoothstep(.030, .004, px);
          }
          void main() {
            if (abs(vWorld.x) < 1.5 && abs(vWorld.z - .42) < 2.) discard;
            vec3 away = cameraPosition - vWorld; float dist = length(away); vec3 v = away / dist; vec2 p = vWorld.xz; float px = length(fwidth(p));
            vec4 g0 = texture(uGrunge, p / 61.), g1 = texture(uGrunge, p / 17.3), g2 = texture(uGrunge, p / 4.1), g3 = texture(uGrunge, p / .83);
            float lane = abs(vHow.y), edge = lane + (g2.r - .5) * .42 + (g3.g - .5) * .16, made = smoothstep(1.92, 1.80, edge), worn = clamp(vHow.z * 1.2 - g2.g * .5, 0., 1.) * (1. - made);
            // Three scans of real ground, and which of them it is here.
            vec3 qs = vec3(p * .43, 5.), qm = vec3(p * .31 + .4, 0.), qr = vec3(p * .72, 2.);
            vec3 straw = texture(uGc, qs).rgb, mud = texture(uGc, qm).rgb, grit = texture(uGc, qr).rgb, ns = texture(uGn, qs).rgb, nm = texture(uGn, qm).rgb, nr = texture(uGn, qr).rgb;
            float turf = smoothstep(.30, .56, g2.r * .55 + g1.g * .5 + (ns.b - .5) * .35) * (1. - worn);
            vec3 base = mix(mud * vec3(.36, .33, .33), straw * mix(vec3(.80, .70, .56), vec3(.62, .68, .44), smoothstep(.45, .65, g1.r)), turf); vec3 t = mix(nm, ns, turf);
            base = mix(base, grit * vec3(.40, .37, .35), worn * .85); t = mix(t, nr, worn * .85);
            // Where you can't see it's grass any more, it still is.
            float far = smoothstep(9., 34., dist), tuft = g3.r * .45 + g2.b * .35 + g1.b * .35;
            vec3 field = mix(vec3(.070, .052, .030), mix(vec3(.235, .172, .098), vec3(.128, .118, .056), smoothstep(.38, .62, g1.r * .6 + g0.g * .4)), smoothstep(.34, .72, tuft)) * mix(.72, 1.12, g0.r);
            field = mix(field, vec3(.066, .046, .040), smoothstep(.52, .62, g0.b * .6 + g1.a * .4) * .75);
            base = mix(base, field, far * (1. - made) * (1. - worn));
            // The road's mostly patches.
            float patch_ = step(.56, texture(uGrunge, floor(vec2(p.x + p.y * .3, p.y - p.x * .3) / 2.7) * .137).g);
            vec3 tar = mix(vec3(.030, .031, .033), vec3(.019, .020, .022), patch_) * (.55 + 5. * dot(grit, vec3(.33))) ; tar = mix(tar, mud * .30, smoothstep(1.25, 1.9, edge) * .8);
            base = mix(base, tar, made); t = mix(t, mix(vec3(.5, .5, .5), nr, .45), made);
            float h = vHow.x + (t.b - .5) * .075 + (g3.b - .5) * .03 * (1. - made), rut = smoothstep(.42, .10, abs(lane - .82)) * made;
            float level = mix(${WATER.toFixed(3)}, vWorld.y, made), deep = mix(level - h, (rut * .75 + g2.r * 1.1 + g1.b * .5 - 1.30) * .16 - (t.b - .5) * .03, made);
            float aa = max(fwidth(deep), .003), wet = smoothstep(-aa, aa, deep), damp = max(smoothstep(-.16, 0., deep) * .85, .35 + .3 * g2.b + made * .35);
            vec3 up = normalize(vN), n = normalize(up + vec3(t.x - .5, 0., .5 - t.y) * 2. * vec3(.9, 1., .9) * (1. - .6 * far) * (1. - .35 * made));
            float sun = max(dot(n, uSunAt) * .8 + .06, 0.), nv = max(dot(n, v), .02);
            float shade = 1. - .75 * smoothstep(1.5, 0., length(max(abs(p - vec2(0., ${((HUT.z0 + HUT.z1) / 2).toFixed(2)})) - vec2(${HUT.x}, ${((HUT.z1 - HUT.z0) / 2).toFixed(2)}), 0.))) * .55 - .55 * smoothstep(.7, 0., length(max(abs(p - vec2(${SHELTER.x}, ${SHELTER.z})) - vec2(${SHELTER.w / 2}, ${SHELTER.d / 2}), 0.)));
            base *= mix(1., .58, damp);
            vec3 c = base * (uDusk * (.55 + .45 * n.y) * shade * mix(.45, 1., smoothstep(.1, .55, t.b)) + uLow * sun);
            vec3 r = reflect(-v, n);
            // Wet earth shines like anything else, only in bits.
            vec3 rs = normalize(mix(r, reflect(-v, up), .55)); rs.y = abs(rs.y) + .04;
            float gloss = damp * mix(.55, 1., smoothstep(.62, .25, t.b)) * mix(1., .40, far * (1. - made));
            c += heavens(normalize(rs), 0.) * (.02 + .62 * pow(1. - nv, 5.)) * gloss * shade;
            for (int i = 0; i < 3; i++) { vec3 l = uGlow[i].xyz - vWorld; float d2 = dot(l, l); l *= inversesqrt(d2); vec3 e = uGlowC[i] / (d2 + .02); if (i < 2) c += e * (base * max(dot(n, l), 0.) * .32 + gloss * .035 * pow(max(dot(r, l), 0.), 26.)); }
            if (wet > .001) {
              float close = smoothstep(26., 6., dist); vec2 q = rings(p, px) * .20 * close + (texture(uGrunge, p * .9 + uTime * .02).rg - .5) * .028 + (texture(uGrunge, p * 3.1 - uTime * .031).rg - .5) * .030 * close;
              vec3 wn = normalize(vec3(q.x, 1., q.y)); float f = .02 + .98 * pow(1. - max(dot(wn, v), 0.), 5.); f *= mix(1., .72, smoothstep(4., 60., dist));
              vec3 under = base * .22 * uDusk * exp(-max(deep, 0.) * 9.) + vec3(.0035, .0026, .0018);
              c = mix(c, under + mirror(vWorld, reflect(-v, wn), .035 + .05 * (1. - close)) * f, wet);
            }
            float mist = 1. - exp(-pow(dist * uHzD, 1.12));
            vec3 d = -v; col = vec4(mix(c, hazeColor(vec3(d.x, 0., d.z)), mist), 1.);
          }`,
      }));
      m.frustumCulled = false;
      return m;
    },
  };
}

/** Purple moor grass, which isn't purple: one tussock, bent by hand, for standing about in hundreds. */
function tussock(seed, blades, joints) {
  const r = rng(seed), mid = [], side = [], way = [], tone = [], idx = [];
  for (let b = 0; b < blades; b++) {
    const a = r() * TAU, from = 0.13 * Math.sqrt(r()), l = 0.36 + 0.42 * r() ** 0.7, lean = 0.10 + 1.0 * r() ** 1.3 + from * 2.2, droop = 1.1 + 1.7 * r(), wide = 0.0017 + 0.0019 * r(), turn = a + (r() - 0.5) * 1.5, dry = r(), base = mid.length / 3;
    let x = Math.sin(a) * from, z = Math.cos(a) * from, y = -0.02, up = lean * 0.35;
    const c = Math.cos(turn), s = Math.sin(turn);
    for (let j = 0; j <= joints; j++) {
      const k = j / joints, w = wide * (1 - k ** 2.6), d = [Math.sin(up) * Math.sin(a), Math.cos(up), Math.sin(up) * Math.cos(a)];
      for (const q of j === joints ? [0] : [-1, 1]) {
        mid.push(x, y, z);
        side.push(c * w * q, 0, -s * w * q);
        way.push(...d);
        tone.push(k, dry, w ? q : 0);
      }
      const step = l / joints;
      x += d[0] * step;
      y += d[1] * step;
      z += d[2] * step;
      up += droop * lean * step / l * (0.6 + 1.3 * k) + 0.12 * k;
      if (j < joints - 1) idx.push(base + j * 2, base + j * 2 + 1, base + j * 2 + 3, base + j * 2, base + j * 2 + 3, base + j * 2 + 2);
      else if (j === joints - 1) idx.push(base + j * 2, base + j * 2 + 1, base + j * 2 + 2);
    }
  }
  const g = new T.InstancedBufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(mid, 3));
  g.setAttribute('across', new T.Float32BufferAttribute(side, 3));
  g.setAttribute('along', new T.Float32BufferAttribute(way, 3));
  g.setAttribute('tone', new T.Float32BufferAttribute(tone, 3));
  g.setIndex(idx);
  return g;
}

const BLADES = /* glsl */`
uniform vec3 uDusk, uLow, uSunAt; uniform vec4 uGlow[3]; uniform vec3 uGlowC[3];
vec3 lampOn(vec3 p, vec3 n) { vec3 c = vec3(0.); for (int i = 0; i < 2; i++) { vec3 l = uGlow[i].xyz - p; float d = dot(l, l); c += uGlowC[i] / (d + .05) * (abs(dot(n, l)) * inversesqrt(d) * .7 + .3) * .32; } return c; }`;

function grass(W, spots) {
  const [sorts, blades, joints] = { low: [2, 60, 3], medium: [3, 120, 4], high: [4, 190, 5] }[W.tier.name] ?? [3, 120, 4], all = new T.Group();
  const m = new T.ShaderMaterial({
    glslVersion: T.GLSL3, side: T.DoubleSide, uniforms: { ...AIR, ...W.u },
    vertexShader: `attribute vec3 across, along, tone; attribute vec4 at, how; varying vec3 vC; varying vec3 vWorld; ${HAZE} ${BLADES}
      void main() {
        float c = cos(how.x), s = sin(how.x), k = tone.x, r1 = fract(tone.y * 7.31 + how.x), size = at.w; vec3 p = position * size; p.y *= how.y;
        p = vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c); vec3 w = vec3(across.x * c + across.z * s, 0., -across.x * s + across.z * c), d = normalize(vec3(along.x * c + along.z * s, along.y * how.y, -along.x * s + along.z * c));
        vec3 g = (modelMatrix * vec4(at.xyz, 1.)).xyz; float away = distance(cameraPosition, g);
        float gust = sin(uTime * 1.15 + g.x * .23 + g.z * .17) * .5 + sin(uTime * 2.7 + g.x * .9 + tone.y * 5.) * .16 + sin(uTime * .53 - g.z * .07) * .5 + .55;
        p.xz += vec2(.86, .28) * gust * k * k * .055 * size;
        float len = max(length(w), 1e-5); w *= (len * size + .00062 * away * (1. - k * .7)) / len * abs(tone.z);
        vec3 q = g + p, v = normalize(cameraPosition - q), n = normalize(cross(w + 1e-6, d)); if (dot(n, v) < 0.) n = -n;
        vec3 straw = mix(vec3(.330, .238, .128), vec3(.215, .140, .072), r1), olive = mix(vec3(.105, .105, .046), vec3(.160, .138, .060), r1);
        vec3 t = mix(straw, olive, step(tone.y, how.z)) * mix(.80, 1.15, how.w); t = mix(t, vec3(.135, .066, .036), smoothstep(.55, 1., k) * step(.6, r1) * .7);
        float deep = mix(.10, 1., smoothstep(0., .55, k)), mu = dot(n, uSunAt), toward = pow(max(dot(-v, uSunAt), 0.), 6.);
        vec3 h = normalize(v + uSunAt); float th = dot(d, h);
        vec3 lamp = lampOn(q, n);
        vec3 l = uDusk * (.42 + .58 * deep) * deep + uLow * deep * (max(mu, 0.) * .7 + max(-mu, 0.) * .55 + toward * .9) + lamp * mix(.4, 1., deep);
        // Every one of them's got a drop on it.
        vC = t * l * .92 + hazeColor(reflect(-v, n)) * .050 * k * (.35 + pow(1. - max(dot(n, v), 0.), 4.)) + uLow * pow(max(1. - th * th, 0.), 60.) * .06 * k;
        vC = mix(vC, hazeColor(vec3(-v.x, 0., -v.z)), 1. - exp(-pow(away * uHzD, 1.12))); vWorld = vec3(tone.z, k, 0.);
        gl_Position = projectionMatrix * viewMatrix * vec4(q + w, 1.);
      }`,
    fragmentShader: 'precision highp float; out vec4 col; varying vec3 vC; varying vec3 vWorld; void main() { col = vec4(vC * (.86 + .20 * abs(vWorld.x)), 1.); }',
  });
  for (let k = 0; k < sorts; k++) {
    const mine = spots.filter((_, i) => i % sorts === k), g = tussock(31 + k * 7, blades, joints);
    g.setAttribute('at', new T.InstancedBufferAttribute(new Float32Array(mine.flatMap((s) => s.slice(0, 4))), 4));
    g.setAttribute('how', new T.InstancedBufferAttribute(new Float32Array(mine.flatMap((s) => s.slice(4))), 4));
    g.instanceCount = mine.length;
    const q = new T.Mesh(g, m);
    q.frustumCulled = false;
    all.add(q);
  }
  return all;
}

/** The same again, further off, a patch at a time, on cards. The portraits are the meadow's. */
function patches(W, spots, sheet) {
  const g = new T.InstancedBufferGeometry();
  g.setIndex([0, 1, 3, 0, 3, 2]);
  g.setAttribute('position', new T.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, -0.5, 1, 0, 0.5, 1, 0], 3));
  g.setAttribute('at', new T.InstancedBufferAttribute(new Float32Array(spots.flatMap((s) => s.slice(0, 4))), 4));
  g.setAttribute('how', new T.InstancedBufferAttribute(new Float32Array(spots.flatMap((s) => s.slice(4))), 4));
  g.instanceCount = spots.length;
  const hard = W.tier.msaa > 0;
  const m = new T.Mesh(g, new T.ShaderMaterial({
    glslVersion: T.GLSL3, side: T.DoubleSide, alphaToCoverage: hard, uniforms: { ...AIR, ...W.u, uPatch: { value: sheet } },
    vertexShader: `attribute vec4 at, how; varying vec2 vUv; varying vec3 vC; varying vec3 vL; varying vec3 vM; ${HAZE} ${BLADES}
      void main() {
        vec3 g = (modelMatrix * vec4(at.xyz, 1.)).xyz, to = g - cameraPosition; float away = length(to.xz), up = smoothstep(7., 12., away); vec3 v = normalize(vec3(to.x, 0., to.z)), s = vec3(-v.z, 0., v.x);
        float gust = sin(uTime * 1.15 + g.x * .23 + g.z * .17) * .5 + sin(uTime * .53 - g.z * .07) * .5;
        vec3 q = g + s * (position.x * at.w * 1.5 + gust * .03 * position.y) + vec3(0., position.y * at.w * .82 * how.y * up - .03, 0.);
        float r1 = fract(how.x * 3.7); vec3 t = mix(mix(vec3(.330, .238, .128), vec3(.215, .140, .072), r1), vec3(.128, .118, .054), step(r1, how.z * .8)) * mix(.75, 1.15, how.w);
        vC = t; vL = uDusk * .95 + uLow * (.22 + pow(max(dot(v, uSunAt), 0.), 6.) * .8) + lampOn(q, vec3(0., 1., 0.)); vM = vec3(hazeColor(v)); vUv = vec2((floor(r1 * 3.999) + (fract(how.x * 9.1) > .5 ? .5 + position.x : .5 - position.x)) / 4., position.y);
        vC *= mix(1., .85, how.w); vWorldMist = 1. - exp(-pow(away * uHzD, 1.12));
        gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.); if (up < .02) gl_Position = vec4(2., 2., 2., 1.);
      }`.replace('varying vec3 vM;', 'varying vec3 vM; varying float vWorldMist;'),
    fragmentShader: `precision highp float; out vec4 col; varying vec2 vUv; varying vec3 vC; varying vec3 vL; varying vec3 vM; varying float vWorldMist; uniform sampler2D uPatch;
      void main() {
        vec4 t = texture(uPatch, vUv); vec2 px = fwidth(vUv) * vec2(2048., 256.); float l = max(0., log2(max(px.x, px.y))), a = clamp((t.a * (1. + l * .22) - .40) / max(fwidth(t.a), .10) + .5, 0., 1.); if (a < ${hard ? '.06' : '.5'}) discard;
        t.rgb /= max(t.a, .05); vec3 c = vC * mix(1., 1.25, t.g) * t.r / .7 * vL * mix(.30, 1., t.b); col = vec4(mix(c, vM, vWorldMist), a);
      }`,
  }));
  m.frustumCulled = false;
  return m;
}

/** Scanned stones, and what's left of the bracken. */
function scanned(name, { tint = 1, wet = 0.6, leafy = false } = {}) {
  const m = new T.MeshStandardMaterial(leafy ? { map: scan('land-herbs-c', { srgb: true, wrap: false }), roughness: 0.55, metalness: 0, alphaTest: 0.42, side: T.DoubleSide } : { map: scan(`${name}-c`, { srgb: true, wrap: false }), normalMap: scan(`${name}-n`, { wrap: false }), roughness: 1, metalness: 0 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, AIR);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <project_vertex>', '#include <project_vertex>\nvec4 at_ = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\nat_ = instanceMatrix * at_;\n#endif\nvAt = (modelMatrix * at_).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${HAZE}\nvarying vec3 vAt;`)
      .replace('#include <color_fragment>', leafy ? `#include <color_fragment>
        { float l_ = dot(diffuseColor.rgb, vec3(.3, .6, .1)); diffuseColor.rgb = mix(vec3(.30, .125, .050), vec3(.22, .165, .070), smoothstep(.02, .12, l_)) * pow(l_, .75) * 2.6; }` : `#include <color_fragment>
        { float l_ = dot(diffuseColor.rgb, vec3(.3, .6, .1)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(l_), .45) * ${(1.35 * tint * (1 - wet * 0.45)).toFixed(3)}; }`)
      .replace('#include <roughnessmap_fragment>', leafy ? 'float roughnessFactor = .5;' : `float roughnessFactor = clamp(texture2D(normalMap, vNormalMapUv).b * ${(1 - wet * 0.55).toFixed(3)}, .10, 1.);`)
      .replace('#include <normal_fragment_maps>', leafy ? '' : T.ShaderChunk.normal_fragment_maps.replaceAll('texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0', 'vec3(texture2D( normalMap, vNormalMapUv ).xy * 2. - 1., 0.); mapN.z = sqrt(max(1. - dot(mapN.xy, mapN.xy), .05))'))
      .replace('#include <fog_fragment>', 'gl_FragColor.rgb = applyHaze(gl_FragColor.rgb, vAt);');
  };
  m.customProgramCacheKey = () => `down${name}${leafy}${tint}${wet}`;
  return m;
}
const shaped = (s) => {
  const g = new T.BufferGeometry();
  for (const [k, n] of [['position', 3], ['normal', 3], ['uv', 2]]) g.setAttribute(k, new T.BufferAttribute(s[k], n));
  g.setIndex(new T.BufferAttribute(s.index, 1));
  return g;
};
/** A lot of one thing: `list` of [x, y, z, turn, size, tip, squash]. */
const many = (g, m, list) => {
  const M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), P = V(), S = V(), mesh = new T.InstancedMesh(g, m, list.length);
  list.forEach(([x, y, z, turn, size, tip = 0, squash = 1], i) => mesh.setMatrixAt(i, M.compose(P.set(x, y, z), Q.setFromEuler(E.set(tip, turn, tip * 0.7)), S.set(size, size * squash, size))));
  mesh.computeBoundingSphere();
  return mesh;
};

/** Rain, near enough to see each drop of. */
function rain(W) {
  const n = { low: 700, medium: 1700, high: 2600 }[W.tier.name] ?? 1700, r = rng(5), g = new T.InstancedBufferGeometry();
  g.setIndex([0, 1, 3, 0, 3, 2]);
  g.setAttribute('position', new T.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0], 3));
  // The last few dozen drip off the front of the shelter instead.
  const drips = 34;
  g.setAttribute('at', new T.InstancedBufferAttribute(new Float32Array(Array.from({ length: n * 4 }, (_, i) => (i >= (n - drips) * 4 ? [SHELTER.x - SHELTER.w / 2 - 0.1 + r() * (SHELTER.w + 0.2), r(), SHELTER.z - SHELTER.d / 2 - 0.27, 2 + r()][i % 4] : r()))), 4));
  g.instanceCount = n;
  const m = new T.Mesh(g, new T.ShaderMaterial({
    glslVersion: T.GLSL3, transparent: true, depthWrite: false, uniforms: { ...AIR, ...W.u, uSlow: { value: W.calm ? 0.6 : 1 } },
    vertexShader: `attribute vec4 at; varying vec4 vC; varying vec2 vB; uniform float uSlow; ${HAZE} ${BLADES}
      bool under(vec3 p, vec4 b, float h) { return p.y < h && p.x > b.x && p.x < b.y && p.z > b.z && p.z < b.w; }
      void main() {
        const vec3 B = vec3(17., 9., 17.); vec3 p, fall = vec3(.9, -7.6, .35) * uSlow; float l = .30, w = .0009, a = .20;
        if (at.w > 1.5) { float t = fract(uTime * (.55 + .5 * fract(at.w * 7.)) * uSlow + at.y) ; float d = 4.9 * t * t; p = vec3(at.x, ${(SHELTER.h - 0.05).toFixed(2)} - d, at.z); fall = vec3(0., -1., 0.); l = .012 + t * .10; w = .0022; a = p.y > -.1 ? .55 : 0.; }
        else {
          p = at.xyz * B + fall * uTime; p = mod(p - cameraPosition + B * .5, B) - B * .5 + cameraPosition;
          if (under(p, vec4(${(SHELTER.x - SHELTER.w / 2 - 0.1).toFixed(2)}, ${(SHELTER.x + SHELTER.w / 2 + 0.1).toFixed(2)}, ${(SHELTER.z - SHELTER.d / 2 - 0.3).toFixed(2)}, ${(SHELTER.z + SHELTER.d / 2 + 0.1).toFixed(2)}), ${SHELTER.h}) || under(p, vec4(${-HUT.x}, ${HUT.x}, ${HUT.z0}, ${HUT.z1}), 3.)) a = 0.;
        }
        vec3 to = p - cameraPosition; float d = length(to); vec3 f = normalize(fall), s = normalize(cross(f, to)); float px = d * .0011, wide = max(w, px); a *= w / wide * smoothstep(8.5, 6., d) * smoothstep(.35, .9, d);
        vec3 e = vec3(0.); for (int i = 0; i < 2; i++) { vec3 q = uGlow[i].xyz - p; e += uGlowC[i] / (dot(q, q) + .10) * .55 * (.4 + 2.6 * pow(max(dot(normalize(to), normalize(q)), 0.), 6.)); }
        vC = vec4(hazeColor(normalize(vec3(to.x, .12, to.z))) * 1.5 + e, a); vB = position.xy; p += s * position.x * wide - f * position.y * l;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); if (a < .004) gl_Position = vec4(2., 2., 2., 1.);
      }`,
    fragmentShader: 'precision highp float; out vec4 col; varying vec4 vC; varying vec2 vB; void main() { col = vec4(vC.rgb, vC.a * (1. - vB.x * vB.x) * smoothstep(0., .3, vB.y) * smoothstep(1., .5, vB.y)); }',
  }));
  m.frustumCulled = false;
  m.renderOrder = 9;
  return m;
}

/** A soft light round a lamp, because there's water in the air. */
const halo = (at, size, color) => {
  const m = new T.Mesh(new T.PlaneGeometry(1, 1), new T.ShaderMaterial({
    glslVersion: T.GLSL3, transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { uC: { value: new T.Color(...color) }, uSize: { value: size } },
    vertexShader: 'varying vec2 vP; uniform float uSize; void main() { vP = position.xy * 2.; vec4 p = modelViewMatrix * vec4(0., 0., 0., 1.); p.xy += position.xy * uSize; p.z += .12; gl_Position = projectionMatrix * p; }',
    fragmentShader: 'precision highp float; out vec4 col; varying vec2 vP; uniform vec3 uC; void main() { float r = length(vP); col = vec4(uC * (pow(max(1. - r, 0.), 3.) + .8 * exp(-r * r * 90.)), 1.); }',
  }));
  m.position.copy(at);
  m.renderOrder = 8;
  m.frustumCulled = false;
  return m;
};

// ---------------------------------------------------------------- what's been put on the moor

/** Everything with writing on it that's down here or up there. Its own sheet, so that it can go when the rest does. */
function lettering() {
  const was = MATS.sign, s = new Sheet(1024, 2048), out = {};
  out.nothing = s.enamel('OFFICIALLY THERE IS\nNOTHING HERE', 460, 200, { bg: '#e9e2cd', fg: '#20302c', scale: 0.5, sub: 'PLEASE DO NOT ASK AT THE HUT' });
  out.staff = s.enamel('STAFF', 260, 96, { bg: '#143b34', scale: 0.66 });
  out.shed = s.enamel('THIS IS A SHED', 260, 60, { bg: '#e9e2cd', fg: '#20302c', scale: 0.6 });
  out.stop = s.enamel('NOTHING', 250, 230, { bg: '#7d2b1c', scale: 0.3, sub: 'BUSES STOP HERE, BRIEFLY' });
  out.plate = s.enamel('8 PERSONS\nOR 1 FOOTHILL', 220, 90, { bg: '#b08d4f', fg: '#1d1509', scale: 0.62 });
  out.down = s.enamel('DOWN', 130, 52, { bg: '#b08d4f', fg: '#1d1509', scale: 0.74 });
  out.coal = s.enamel('LEVEL 9\nCOAL, CANDLES, DARK', 420, 130, { bg: '#143b34', scale: 0.62 });
  out.station = s.enamel('LOWER NOTHING', 860, 130, { bg: '#1c4a66', scale: 0.66 });
  out.gap = s.enamel('CHANGE HERE\nIF YOU WANT TO', 330, 120, { bg: '#e9e2cd', fg: '#20302c', scale: 0.62 });
  ['SOLD AS SEEN', 'EX-DISPLAY', 'LEFT-HANDED', 'ONE CAREFUL OWNER', 'NO COAST'].forEach((t, i) => (out[`tag${i}`] = s.enamel(t, 300, 120, { bg: i % 2 ? '#7d2b1c' : '#e9e2cd', fg: i % 2 ? '#f3ead0' : '#20302c', scale: 0.62 })));
  out.clock = s.enamel('CLOCK ROOM', 420, 96, { bg: '#143b34', fg: '#ffe9bd', scale: 0.66 });
  out.times = s.put(300, 420, (g, w, h) => {
    g.fillStyle = '#ded3b4';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#7d2b1c';
    g.fillRect(0, 0, w, 58);
    g.fillStyle = '#efe5c8';
    g.font = '33px "Hammersmith One"';
    g.fillText('ROUTE 9', 16, 41);
    g.fillStyle = '#25211c';
    const rows = [['Town', '0610'], ['Lesser Town', '0655'], ['The End', '0740'], ['Beyond The End', '0815'], ['Quarry (closed)', '0831'], ['Quarry (shut)', '0833'], ['Mud', '0904'], ['More Mud', '0917'], ['NOTHING', '1652']];
    rows.forEach(([a, b], i) => {
      g.font = `${i === 8 ? 'bold ' : ''}18px "Courier Prime"`;
      g.fillText(a, 18, 92 + i * 27);
      g.fillText(b, 226, 92 + i * 27);
      g.globalAlpha = 0.25;
      g.fillRect(16, 99 + i * 27, w - 32, 1);
      g.globalAlpha = 1;
    });
    g.font = '15px "Courier Prime"';
    ['Return service: see over.', '(There’s nothing over.)'].forEach((l, i) => g.fillText(l, 18, 366 + i * 21));
  });
  out.dial = s.put(420, 250, (g, w, h) => {
    g.fillStyle = '#e6dcc0';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = g.fillStyle = '#231d15';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(w / 2, h - 26, 170, Math.PI, TAU);
    g.stroke();
    DIAL.forEach((t, i) => {
      const a = Math.PI * (1 - i / (DIAL.length - 1));
      g.save();
      g.translate(w / 2 + Math.cos(a) * 170, h - 26 - Math.sin(a) * 170);
      g.rotate(Math.PI / 2 - a);
      g.fillRect(-1.5, 0, 3, 14);
      g.font = '17px "Hammersmith One"';
      g.textAlign = 'center';
      g.fillText(t, 0, -9);
      g.restore();
    });
  });
  s.finish();
  const m = MATS.sign;
  MATS.sign = was;
  return { at: out, m, tex: s.tex };
}
/** What the pointer over the gate can point at. */
const DIAL = ['SKY', 'MUD', 'ROCK', 'OLD', 'V. OLD', 'SPARES', '42'];

/** A wedge for under a roof: `w` wide, `h` high, `d` deep. */
const gable = (w, h, d) => {
  const g = new T.BufferGeometry(), p = [[-w / 2, 0], [w / 2, 0], [0, h]], P = [], N = [];
  const tri = (a, b, c, n) => (P.push(...a, ...b, ...c), N.push(...n, ...n, ...n));
  for (const s of [1, -1]) {
    const q = p.map(([x, y]) => [x, y, s * d / 2]);
    s > 0 ? tri(q[0], q[1], q[2], [0, 0, 1]) : tri(q[1], q[0], q[2], [0, 0, -1]);
  }
  g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(N, 3));
  return g;
};

function hut(k, S) {
  const { x, z0, z1, h, wall: t, door: d } = HUT, b = { mat: 'brick', bevel: 0.006, rough: 0.8 }, w = { mat: 'wet', rough: 0.6 };
  k.box(t, h + 0.3, z1 - z0, -x + t / 2, -0.3, (z0 + z1) / 2, 0xffffff, b).box(t, h + 0.3, z1 - z0, x - t / 2, -0.3, (z0 + z1) / 2, 0xffffff, b);
  for (const s of [-1, 1]) k.box(x - d, h + 0.3, t, s * (x + d) / 2, -0.3, z1 - t / 2, 0xffffff, b);
  k.box(x * 2 - t * 2, h + 0.3, t, 0, -0.3, z0 + t / 2, 0xffffff, b);
  k.box(d * 2 + 0.02, h - 2.24, t - 0.004, 0, 2.24, z1 - t / 2, 0xffffff, b).box(d * 2 + 0.44, 0.17, t + 0.03, 0, 2.07, z1 - t / 2, 0x77736a, { mat: 'wet', skin: 3, rough: 0.9, bevel: 0.008 });
  k.box(d * 2 + 0.3, 0.09, 0.62, 0, -0.08, z1 + 0.22, 0x6d6a62, { mat: 'wet', skin: 3, rough: 0.9 });
  k.box(x * 2 + 0.16, 0.16, z1 - z0 + 0.16, 0, -0.27, (z0 + z1) / 2, 0x5d5a53, { mat: 'wet', skin: 3, rough: 0.9 });
  // Frame, and the lobby floor.
  for (const s of [-1, 1]) k.box(0.07, 2.08, 0.13, s * (d - 0.035), 0, z1 - 0.10, C.dkmint, w);
  k.box(d * 2, 0.07, 0.13, 0, 2.02, z1 - 0.10, C.dkmint, w);
  k.box(x * 2 - 0.4, 0.05, 1.28, 0, -0.05, 1.79, 0x5a564e, { skin: 3, rough: 0.9 });
  // The roof: corrugated iron, on the whole.
  const rise = 0.92, over = 0.24, L = z1 - z0 + 0.5, run = Math.hypot(x + over, rise), a = Math.atan2(rise, x + over);
  k.add(gable(x * 2, rise * x / (x + over), 0.2), 0, h, z1 - 0.11, 0xffffff, b).add(gable(x * 2, rise * x / (x + over), 0.2), 0, h, z0 + 0.11, 0xffffff, b);
  for (const s of [-1, 1]) {
    k.at(s * (x + over) / 2, h + rise / 2 - 0.02, (z0 + z1) / 2, [0, 0, -s * a], () => {
      const n = 34;
      for (let i = 0; i < n; i++) k.cyl(0.042, run + 0.02, 0, 0.015 + (i % 2) * 0.012, -L / 2 + (i + 0.5) * L / n, i % 9 === 4 ? 0x5b3626 : 0x4c4f4d, { lie: 'x', seg: 8, mat: 'wet', rough: 0.55, metal: 0.55, skin: 2 });
      k.box(run, 0.03, L - 0.05, 0, -0.03, 0, 0x3a3228, { rough: 0.9 });
    });
  }
  k.cyl(0.09, L, 0, h + rise + 0.02, (z0 + z1) / 2, 0x4a4d4b, { lie: 'z', seg: 12, mat: 'wet', rough: 0.5, metal: 0.5 });
  // What a shed needs with a winding wheel is nobody's business.
  const top = h + rise, o = { mat: 'wet', rough: 0.55, metal: 0.5 };
  k.at(0, 0, 0.1, 1.2, () => {
  for (const s of [-1, 1]) for (const z of [-0.75, 0.55]) k.bar([s * 0.62, top - 0.42, z], [s * 0.24, top + 1.62, z * 0.35], 0.055, C.iron, { square: true, ...o });
  for (const s of [-1, 1]) k.bar([s * 0.24, top + 1.62, -0.36], [s * 0.24, top + 1.62, 0.36], 0.07, C.iron, { square: true, ...o }).bar([s * 0.5, top + 0.35, -0.6], [s * 0.36, top + 1.0, 0.36], 0.03, C.iron, { square: true, ...o });
  k.ring(0.50, 0.035, 0, top + 1.62, 0, 0x3a2e28, { ...o, ry: Math.PI / 2, seg: 40, sides: 8 }).cyl(0.045, 0.6, 0, top + 1.62, 0, C.iron, { ...o, lie: 'x' });
  for (let i = 0; i < 8; i++) k.bar([0, top + 1.62, 0], [0, top + 1.62 + Math.cos(i * TAU / 8) * 0.49, Math.sin(i * TAU / 8) * 0.49], 0.014, C.iron, o);
  for (const z of [-0.5, 0.5]) k.bar([0, top + 1.62, z], [0, top - 0.3, z * 0.98], 0.014, C.black, { rough: 0.5, seg: 6 });
  });
  // Lamp on a swan's neck; window; a pipe, for the kettle.
  k.pipe([[0, 2.72, z1], [0, 2.84, z1 + 0.22], [0, 2.80, z1 + 0.46], [0, 2.66, z1 + 0.52]], 0.016, C.black, { rough: 0.5, seg: 8 });
  k.turn([[0.03, 0.20], [0.07, 0.17], [0.20, 0.03], [0.215, 0]], 0, 2.50, z1 + 0.52, C.dkmint, { rough: 0.3, seg: 24 }).turn([[0.212, 0], [0.19, 0.03], [0.05, 0.15], [0.01, 0.16]], 0, 2.50, z1 + 0.52, C.white, { rough: 0.4, seg: 24, glow: 0.5, skin: 1 });
  k.ball(0.045, 0, 2.535, z1 + 0.52, 0xffcf96, { glow: 26, seg: 12 });
  k.box(0.60, 0.66, 0.05, -1.13, 1.22, z1 - 0.03, C.dkmint, w).box(0.50, 0.56, 0.06, -1.13, 1.27, z1 - 0.028, 0xffb868, { glow: 0.85, rough: 0.2, bevel: 0.004 });
  for (const [a0, b0, a1, b1] of [[-1.13, 1.27, -1.13, 1.83], [-1.38, 1.55, -0.88, 1.55]]) k.bar([a0, b0, z1 + 0.012], [a1, b1, z1 + 0.012], 0.022, C.dkmint, { square: true, ...w });
  k.box(0.72, 0.05, 0.12, -1.13, 1.17, z1 + 0.03, 0x77736a, { ...w, skin: 3 });
  k.cyl(0.055, 1.0, 1.15, top - 0.75, -0.9, C.iron, o).cyl(0.085, 0.10, 1.15, top + 0.24, -0.9, C.iron, { ...o, top: 0.05 });
  k.cyl(0.035, 2.6, x + 0.05, 0.02, z1 - 0.2, C.iron, o).ball(0.05, x + 0.05, 0.03, z1 - 0.12, C.iron, o);
  k.panel(0.62, 0.143, 1.12, 1.62, z1 + 0.012, 0xffffff, { mat: 'sign', uvs: S.shed, rough: 0.3 });
  for (const s of [-1, 1]) k.ball(0.008, 1.12 + s * 0.29, 1.62, z1 + 0.014, C.brass, { metal: 0.9, seg: 6 });
}

/** The door's hung from its left side, and opens in. */
function door(k, S) {
  const w = HUT.door * 2 - 0.15;
  for (let i = 0; i < 7; i++) k.box(w / 7 - 0.004, 1.98, 0.035, (i + 0.5) * w / 7, 0.02, 0, 0x2c4a40, { mat: 'wet', rough: 0.45, bevel: 0.006 });
  for (const y of [0.22, 0.98, 1.72]) k.box(w - 0.06, 0.13, 0.03, w / 2, y, -0.032, 0x274238, { rough: 0.5 });
  k.panel(0.52, 0.192, w / 2, 1.62, 0.020, 0xffffff, { mat: 'sign', uvs: S.staff, rough: 0.28 });
  k.ball(0.032, w - 0.09, 1.0, 0.055, C.brass, { metal: 0.9, rough: 0.25 }).cyl(0.04, 0.008, w - 0.09, 1.0, 0.022, C.brass, { lie: 'z', metal: 0.9, rough: 0.3 });
  for (const y of [0.3, 1.78]) k.box(0.36, 0.045, 0.008, 0.18, y, 0.022, C.iron, { mat: 'wet', metal: 0.6, rough: 0.5, bevel: 0.002 });
}

function shelter(k) {
  const { x, z, w, d, h } = SHELTER, o = { mat: 'wet', rough: 0.55 }, m = 0x47574c, cream = 0xb9b096;
  k.box(w + 0.1, 0.12, d + 0.35, x, -0.13, z - 0.1, 0x6b6861, { mat: 'wet', skin: 3, rough: 0.9 });
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 1]]) k.box(0.075, h - 0.05, 0.075, x + a * (w / 2 - 0.04), -0.02, z + b * (d / 2 - 0.04), m, o);
  // Boards to the waist, and glass above that's been scratched at by people with time.
  for (const s of [-1, 1]) {
    for (let i = 0; i < 10; i++) k.box(0.022, 0.98, d / 10 - 0.012, x + s * (w / 2 - 0.05), 0.02, z - d / 2 + 0.08 + (i + 0.5) * (d - 0.16) / 10, m, { ...o, dark: 0.85 + (i * 7 % 5) * 0.05 });
    k.box(0.05, 0.05, d, x + s * (w / 2 - 0.045), 1.0, z, m, o).box(0.05, 0.05, d, x + s * (w / 2 - 0.045), 1.98, z, m, o);
    k.box(0.008, 0.94, d - 0.14, x + s * (w / 2 - 0.045), 1.05, z, 0x5d6a64, { mat: 'glass', rough: 0.12, bevel: 0 });
  }
  for (let i = 0; i < 24; i++) k.box(w / 24 - 0.012, i % 24 < 24 ? 2.14 : 0, 0.022, x - w / 2 + (i + 0.5) * w / 24, 0.02, z + d / 2 - 0.05, i % 24 > 0 ? cream : m, { ...o, dark: 0.72 + (i * 11 % 7) * 0.04 });
  for (const y of [0.98, 1.98]) k.box(w, 0.06, 0.05, x, y, z + d / 2 - 0.08, m, o);
  // The roof tips forward, onto whoever's just stepped out.
  k.at(x, h - 0.06, z - 0.06, [0.05, 0, 0], () => {
    k.box(w + 0.24, 0.05, d + 0.42, 0, 0.06, 0, 0x4a4742, { mat: 'wet', skin: 3, rough: 0.9 }).box(w + 0.2, 0.035, d + 0.36, 0, 0.025, 0, 0x6f6a5a, { rough: 0.8 });
    k.box(w + 0.26, 0.15, 0.03, 0, -0.05, -d / 2 - 0.2, m, o);
    for (let i = 0; i < 5; i++) k.box(0.05, 0.09, d + 0.2, -w / 2 + 0.05 + i * (w - 0.1) / 4, -0.06, 0, m, o);
  });
  // A bench, polished by not being wanted.
  for (let i = 0; i < 3; i++) k.box(w - 0.5, 0.03, 0.105, x, 0.44, z + d / 2 - 0.42 + i * 0.12, C.wood, { rough: 0.45 });
  for (const s of [-1, 0, 1]) k.box(0.05, 0.44, 0.32, x + s * (w / 2 - 0.45), 0, z + d / 2 - 0.30, C.iron, { metal: 0.5, rough: 0.6 });
  k.box(0.34, 0.05, 0.10, GLIM.x, h - 0.17, GLIM.z, C.iron, { rough: 0.5 }).box(0.28, 0.022, 0.06, GLIM.x, h - 0.19, GLIM.z, 0xe9f0d8, { glow: 5, bevel: 0.004 });
}

/** Posts, signs, boards, poles: whatever stands about. `on` gives the height of the ground. */
function bits(k, S, on) {
  const o = { mat: 'wet', rough: 0.55 };
  // The notice.
  const [nx, nz, turn] = SIGN;
  k.at(nx, on(nx, nz), nz, turn, () => {
    for (const s of [-1, 1]) k.box(0.05, 1.30, 0.05, s * 0.36, -0.2, -0.03, 0x3c4a44, { ...o, metal: 0.3 });
    k.box(0.98, 0.44, 0.012, 0, 0.72, -0.002, 0x2b2a26, { ...o, metal: 0.4, bevel: 0.003 }).panel(0.96, 0.417, 0, 0.94, 0.007, 0xffffff, { mat: 'sign', uvs: S.nothing, rough: 0.22 });
  });
  // The stop, and what it has to say for itself.
  const [px, pz] = STOP;
  k.at(px, on(px, pz), pz, STOP[2], () => {
    k.cyl(0.032, 2.75, 0, -0.1, 0, 0x4c6a5c, { ...o, metal: 0.4 }).ball(0.045, 0, 2.68, 0, 0x4c6a5c, o);
    for (const s of [0, 1]) k.panel(0.44, 0.405, 0.27, 2.36, s ? -0.004 : 0.004, 0xffffff, { mat: 'sign', uvs: S.stop, ry: s * Math.PI, rough: 0.25 });
    k.box(0.47, 0.64, 0.035, 0, 1.12, 0.045, 0x33473d, o).panel(0.40, 0.56, 0, 1.44, 0.064, 0xffffff, { mat: 'sign', uvs: S.times, rough: 0.35 });
  });
  // A gauge, for measuring how much rain there is.
  const [gx, gz] = GAUGE;
  k.at(gx, on(gx, gz), gz, 0.4, () => {
    k.box(0.09, 1.0, 0.09, 0, -0.2, 0, C.dkwood, o).cyl(0.062, 0.34, 0, 0.66, 0.085, C.brass, { ...o, metal: 0.85, rough: 0.3, seg: 20 }).ring(0.064, 0.007, 0, 1.0, 0.085, C.brass, { ...o, rx: Math.PI / 2, metal: 0.85, rough: 0.25 });
    k.cyl(0.058, 0.004, 0, 0.995, 0.085, 0x27302e, { rough: 0.05, seg: 20 }).box(0.10, 0.075, 0.003, 0, 0.42, 0.048, C.paper, { bevel: 0, rough: 0.8 });
  });
  // The boards: two runners and whatever wood there was.
  const r = rng(77), n = 112, c = new T.CatmullRomCurve3(BOARDS.map(([x, z]) => V(x, 0, z)), false, 'centripetal');
  let last = null;
  for (let i = 0; i <= n; i++) {
    const p = c.getPointAt(i / n), d = c.getTangentAt(i / n), a = Math.atan2(d.x, d.z);
    if (i % 4 === 0) {
      if (last) for (const s of [-0.29, 0.29]) k.bar([last.p.x + Math.cos(last.a) * s, -0.105, last.p.z - Math.sin(last.a) * s], [p.x + Math.cos(a) * s, -0.105, p.z - Math.sin(a) * s], 0.07, C.dkwood, { ...o, square: true, dark: 0.7 });
      last = { p, a };
    }
    if (r() < 0.02) continue;
    k.box(0.78 + r() * 0.10, 0.03, 0.105 + r() * 0.022, p.x + (r() - 0.5) * 0.04, -0.066 + r() * 0.008, p.z, [0x6d5b45, 0x5b4c3b, 0x746751][Math.floor(r() * 3)], { mat: 'wet', skin: 'wood', ry: a + (r() - 0.5) * 0.05, rz: (r() - 0.5) * 0.02, rough: 0.6, bevel: 0.004, dark: 0.75 + r() * 0.4 });
  }
}
const SIGN = [-3.05, 15.4, 0.22], STOP = [3.35, 23.35, 0.12], GAUGE = [1.95, 9.2];

/** Poles and wire, going wherever the road does. */
function poles(on) {
  const k = new Kit(), at = [], wires = [], c = new T.CatmullRomCurve3(ROAD.map(([x, z]) => V(x, 0, z)), false, 'centripetal'), l = c.getLength(), o = { mat: 'wet', rough: 0.75 };
  for (let s = 285; s < l - 40; s += 34) {
    const p = c.getPointAt(s / l), d = c.getTangentAt(s / l), side = 4.6, x = p.x - d.z * side, z = p.z + d.x * side;
    if (Math.hypot(x, z) > 700) break;
    const y = on(x, z), a = Math.atan2(d.x, d.z), tip = ((at.length * 37) % 7 - 3) * 0.012;
    k.at(x, y, z, [tip, a, -tip * 0.8], () => {
      k.cyl(0.13, 7.4, 0, -0.4, 0, 0x3b322a, { ...o, top: 0.085, seg: 9, skin: 'wood' });
      for (const h of [6.2, 6.6]) {
        k.box(1.5, 0.09, 0.07, 0, h, 0.09, 0x3b322a, { ...o, skin: 'wood' });
        for (const q of [-0.65, -0.3, 0.3, 0.65]) k.cyl(0.028, 0.10, q, h + 0.09, 0.09, 0xb9c4b8, { rough: 0.2, seg: 8 });
      }
    });
    at.push([x, y, z, a]);
  }
  at.forEach(([x, y, z, a], i) => {
    if (!i) return;
    const [x0, y0, z0, a0] = at[i - 1];
    for (const h of [6.38, 6.78]) for (const q of [-0.65, -0.3, 0.3, 0.65]) for (let j = 0; j < 8; j++) for (const t of [j / 8, (j + 1) / 8]) wires.push(mix(x0 + Math.cos(a0) * q, x + Math.cos(a) * q, t), mix(y0, y, t) + h - 2.2 * t * (1 - t) * (1 + 0.1 * q), mix(z0 - Math.sin(a0) * q, z - Math.sin(a) * q, t));
  });
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(wires, 3));
  const w = new T.LineSegments(g, new T.ShaderMaterial({
    glslVersion: T.GLSL3, transparent: true, depthWrite: false, uniforms: { ...AIR }, vertexShader: 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `precision highp float; out vec4 col; varying vec3 vW; ${HAZE} void main() { float d = distance(vW, cameraPosition); col = vec4(vec3(.02), min(1., 9. / d) * exp(-d * uHzD) * .9); }`,
  }));
  w.frustumCulled = false;
  return [k, w];
}

/** The 1652. It doesn't do anything but leave. */
function bus(k) {
  const o = { mat: 'wet', rough: 0.35 }, L = 7.9, w = 2.3, dark = 0x1a1d1f;
  k.box(w, 1.12, L, 0, 0.55, 0, 0x3f5c50, { ...o, bevel: 0.16 }).box(w - 0.06, 1.12, L - 0.25, 0, 1.50, 0, 0xb7ab8c, { ...o, bevel: 0.22 }).box(w - 0.18, 0.16, L - 0.5, 0, 2.56, 0, 0xa79c80, { ...o, bevel: 0.07 });
  k.box(w + 0.02, 0.05, L + 0.02, 0, 1.60, 0, 0x8d835f, { ...o, bevel: 0.02 }).box(w - 0.2, 0.4, L - 0.6, 0, 0.32, 0, dark, { rough: 0.8 });
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) k.box(0.02, 0.62, 0.98, s * (w / 2 - 0.028), 1.72, -L / 2 + 1.05 + i * 1.12, 0xffc988, { glow: 0.85, rough: 0.2, bevel: 0.01 });
    k.box(0.54, 0.60, 0.02, s * 0.40, 1.72, L / 2 - 0.118, 0xffc988, { glow: 0.95, rough: 0.2, bevel: 0.01 });
    k.cyl(0.075, 0.03, s * 0.90, 0.92, L / 2 + 0.005, 0xff2a12, { lie: 'z', glow: 9, seg: 14 }).cyl(0.055, 0.03, s * 0.90, 1.16, L / 2 + 0.005, 0x7a3a12, { lie: 'z', seg: 12, rough: 0.2 });
    for (const z of [-2.5, 2.4]) k.cyl(0.46, 0.28, s * (w / 2 - 0.16), 0.46, z, C.rubber, { lie: 'x', seg: 20, rough: 0.9 }).cyl(0.2, 0.30, s * (w / 2 - 0.16), 0.46, z, 0x9b917a, { lie: 'x', seg: 14, rough: 0.5 });
  }
  k.box(0.5, 0.12, 0.02, 0, 0.70, L / 2 + 0.004, 0xd9cfa8, { glow: 0.3 }).box(w - 0.1, 0.14, 0.14, 0, 0.44, L / 2, 0x7d7f7f, { ...o, metal: 0.7 });
}

// ---------------------------------------------------------------- the lift

const CAGE = 1.05, TOP = 2.46, BULB = V(0, 2.16, 0);

/** Lazy tongs, `w` wide and `h` high, drawn right out. Scale it across to fold it up. */
function tongs(k, w, h, cells, color = C.brass, o = {}) {
  const n = Math.round(w / cells[0]), m = Math.round(h / cells[1]), a = w / n, b = h / m, q = { metal: 0.85, rough: 0.32, square: true, ...o };
  for (let i = 0; i <= n; i++) k.box(0.014, h, 0.014, -w / 2 + i * a, 0, 0, color, { ...q, bevel: 0.002 });
  // Each strip runs until it meets the edge of the frame.
  for (const s of [1, -1]) for (let i = -m; i < n; i++) {
    const x0 = Math.max(0, i) * a, y0 = (Math.max(0, i) - i) * b, steps = Math.min(n - Math.max(0, i), m - (Math.max(0, i) - i));
    if (steps < 1) continue;
    const p = [x0 - w / 2, s > 0 ? y0 : h - y0, s * 0.011], e = [x0 + steps * a - w / 2, s > 0 ? y0 + steps * b : h - y0 - steps * b, s * 0.011], l = Math.hypot(e[0] - p[0], e[1] - p[1]);
    k.box(0.017, l, 0.0045, (p[0] + e[0]) / 2, (p[1] + e[1]) / 2 - l / 2, p[2], color, { ...q, bevel: 0.001, rz: -Math.atan2(e[0] - p[0], e[1] - p[1]) });
  }
  for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) if ((i + j) % 1 === 0) k.cyl(0.009, 0.03, -w / 2 + i * a, j * b, 0, color, { metal: 0.9, rough: 0.25, lie: 'z', seg: 6 });
}

function cage(k, S) {
  const H = CAGE, iron = { rough: 0.5, metal: 0.55 }, brass = { metal: 0.9, rough: 0.24 };
  // Boards underfoot, worn down the middle, and iron round the edge of them.
  for (let i = 0; i < 15; i++) k.box(H * 2 / 15 - 0.004, 0.04, H * 2 - 0.10, -H + (i + 0.5) * H * 2 / 15, -0.04, 0, C.wood, { rough: 0.55, bevel: 0.004, dark: 0.62 + (i * 7 % 5) * 0.06 });
  for (const s of [-1, 1]) {
    k.box(0.07, 0.14, H * 2 + 0.07, s * H, -0.13, 0, C.dkmint, iron).box(H * 2, 0.14, 0.07, 0, -0.13, s * H, C.dkmint, iron);
    k.box(H * 2 - 0.1, 0.012, 0.09, 0, 0, s * (H - 0.045), C.brass, { ...brass, rough: 0.4, bevel: 0.003 });
    for (const t of [-1, 1]) k.box(0.075, TOP + 0.1, 0.075, s * H, -0.06, t * H, C.dkmint, iron).ball(0.05, s * H, TOP + 0.07, t * H, C.brass, brass);
    // Two sides of open iron to the waist, and nothing much from there up.
    k.at(s * H, 0.05, 0, Math.PI / 2, () => tongs(k, H * 2 - 0.09, 0.94, [0.168, 0.235], C.iron, { metal: 0.6, rough: 0.42 }));
    k.cyl(0.024, H * 2 - 0.07, s * H, 1.03, 0, C.brass, { ...brass, lie: 'z' });
    for (const z of [-0.36, 0.36]) k.cyl(0.0075, TOP - 1.08, s * H, 1.04, z, C.brass, { ...brass, seg: 6 });
    k.box(0.05, 0.16, H * 2, s * H, TOP - 0.16, 0, C.dkmint, iron).box(H * 2, 0.16, 0.05, 0, TOP - 0.16, s * H, C.dkmint, iron);
    k.box(0.012, 0.012, H * 2, s * (H - 0.03), TOP - 0.17, 0, C.brass, brass).box(H * 2, 0.012, 0.012, 0, TOP - 0.17, s * (H - 0.03), C.brass, brass);
    // Shoes, that run on the guides.
    for (const y of [0.02, TOP - 0.1]) k.box(0.14, 0.12, 0.10, s * (H + 0.09), y, 0, C.iron, iron);
  }
  // The ceiling's pressed tin, from when somebody cared.
  k.box(H * 2, 0.03, H * 2, 0, TOP, 0, C.cream, { rough: 0.5, dark: 0.55 }).box(H * 2 + 0.1, 0.05, H * 2 + 0.1, 0, TOP + 0.03, 0, C.iron, iron);
  for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) k.add(new T.SphereGeometry(0.075, 16, 5, 0, TAU, 0, Math.PI / 2), -H + (i + 0.5) * H / 3, TOP + 0.002, -H + (j + 0.5) * H / 3, C.cream, { rx: Math.PI, s: [1, 0.3, 1], rough: 0.36, metal: 0.3, skin: 2, dark: 0.5 });
  for (let i = 0; i <= 6; i++) k.box(0.02, 0.012, H * 2 - 0.05, -H + i * H / 3, TOP - 0.012, 0, C.cream, { rough: 0.45, dark: 0.62, bevel: 0.004 }).box(H * 2 - 0.05, 0.012, 0.02, 0, TOP - 0.012, -H + i * H / 3, C.cream, { rough: 0.45, dark: 0.62, bevel: 0.004 });
  // The lamp.
  k.cyl(0.10, 0.02, 0, TOP - 0.025, 0, C.brass, brass).cyl(0.012, 0.12, 0, TOP - 0.14, 0, C.brass, brass).turn([[0.03, 0.12], [0.075, 0.10], [0.11, 0.045], [0.115, 0.03]], 0, TOP - 0.26, 0, C.brass, { ...brass, seg: 28 });
  k.ball(0.095, 0, BULB.y, 0, 0xffd9a0, { glow: 7, seg: 20, s: [1, 0.92, 1] });
  for (let i = 0; i < 4; i++) k.ring(0.104, 0.004, 0, BULB.y, 0, C.brass, { ...brass, ry: i * Math.PI / 4, seg: 28, sides: 5 });
  k.ring(0.104, 0.005, 0, BULB.y, 0, C.brass, { ...brass, rx: Math.PI / 2, seg: 28, sides: 5 });
  // The dial over the way out, with a hand (which is put on after).
  k.box(0.47, 0.29, 0.03, 0, TOP - 0.345, -H + 0.045, C.dkwood, { rough: 0.35, bevel: 0.012 }).panel(0.40, 0.238, 0, TOP - 0.20, -H + 0.063, 0x7d7668, { mat: 'sign', uvs: S.dial, rough: 0.25 });
  for (const [x, y] of [[-0.217, -0.128], [0.217, -0.128], [-0.217, 0.128], [0.217, 0.128]]) k.ball(0.007, x, TOP - 0.20 + y, -H + 0.064, C.brass, { ...brass, seg: 8 });
  // Something to press, and something to be told things by.
  k.at(H - 0.14, 1.06, -H + 0.20, -Math.PI * 0.30, () => {
    k.box(0.20, 0.52, 0.035, 0, 0, 0, C.brass, { ...brass, rough: 0.34, bevel: 0.008 }).cyl(0.02, 1.08, 0, -1.06, -0.01, C.brass, brass);
    k.panel(0.13, 0.052, 0, 0.45, 0.019, 0xffffff, { mat: 'sign', uvs: S.down, rough: 0.3 }).cyl(0.038, 0.018, 0, 0.345, 0.022, C.iron, { lie: 'z', metal: 0.8, rough: 0.3, seg: 20 });
    // The rest of the floors, which don't do anything, and never have.
    for (let i = 0; i < 8; i++) k.cyl(0.015, 0.014, i % 2 ? 0.045 : -0.045, 0.24 - Math.floor(i / 2) * 0.055, 0.022, i === 5 ? C.brass : 0xd9cfb4, { lie: 'z', rough: 0.35, seg: 12 });
  });
  k.at(-H + 0.10, 1.34, -H + 0.22, Math.PI * 0.32, () => {
    k.cyl(0.13, 0.05, 0, 0, 0, C.brass, { ...brass, lie: 'z', seg: 28 }).cyl(0.105, 0.052, 0, 0, 0.002, C.black, { lie: 'z', seg: 28, rough: 0.8 }).ring(0.115, 0.010, 0, 0, 0.026, C.brass, { ...brass, seg: 32 });
    for (let i = -4; i <= 4; i++) k.box(0.009, 2 * Math.sqrt(0.0112 - (i * 0.022) ** 2), 0.006, i * 0.022, -Math.sqrt(0.0112 - (i * 0.022) ** 2), 0.030, C.brass, { ...brass, bevel: 0.002 });
  });
  k.panel(0.30, 0.123, -H + 0.055, 1.62, 0.62, 0xffffff, { mat: 'sign', uvs: S.plate, ry: Math.PI / 2, rough: 0.3 }).box(0.012, 0.15, 0.33, -H + 0.045, 1.545, 0.62, C.dkwood, { rough: 0.4, bevel: 0.004 }).box(0.03, 0.05, 0.05, -H + 0.02, 1.60, 0.62, C.iron, iron).box(0.012, 0.012, 1.0, -H + 0.02, 1.62, 0.55, C.iron, iron);
}

// ---------------------------------------------------------------- what it goes down through

/** A wall of rock to go past: the boulders off the moor, squashed flat and photographed from the front, so that it repeats every four metres. */
function face(renderer, tier, rocks) {
  const size = { low: 1024, medium: 1536, high: 2048 }[tier.name] ?? 1536, r = rng(9), L = 4, sorts = [['a', 'land-rock-a', 1.5], ['b', 'land-rock-b', 3.4], ['a1', 'land-rock-a', 1.5], ['b1', 'land-rock-b', 3.4]], lists = sorts.map(() => []);
  const M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), scene = new T.Scene(), cam = new T.OrthographicCamera(0, L, L, 0, 0, 20);
  cam.position.set(0, 0, 10);
  cam.updateMatrixWorld();
  for (let i = 0; i < 170; i++) {
    const base = i < 54, k = base ? i % 2 : 2 + (i % 2), w = base ? 1.9 + r() * 1.3 : 0.35 + r() * 1.1, x = base ? ((i * 0.7549) % 1) * L : r() * L, y = base ? ((i * 0.5698) % 1) * L : r() * L, z = base ? -0.5 - r() * 0.5 : -0.35 + r() * 0.45, s = w / sorts[k][2];
    const m = new T.Matrix4().makeScale(1, 0.40 + r() * 0.22, 0.55).multiply(M.compose(V(0, 0, 0), Q.setFromEuler(E.set(r() * TAU, r() * TAU, r() * TAU)), V(s, s, s)));
    for (const dx of [-L, 0, L]) for (const dy of [-L, 0, L]) if (x + dx > -2.4 && x + dx < L + 2.4 && y + dy > -1.6 && y + dy < L + 1.6) lists[k].push(new T.Matrix4().makeTranslation(x + dx, y + dy, z).multiply(new T.Matrix4().makeRotationZ(-0.10)).multiply(m));
  }
  const mats = [], shoot = (what) => sorts.map(([, name]) => {
    const m = new T.ShaderMaterial({
      glslVersion: T.GLSL3, side: T.DoubleSide, uniforms: { uC: { value: scan(`${name}-c`, { srgb: true, wrap: false }) }, uN: { value: scan(`${name}-n`, { wrap: false }) } },
      vertexShader: 'varying vec2 vUv; varying vec3 vP; varying vec3 vN; void main() { vec4 p = instanceMatrix * vec4(position, 1.); mat3 m = mat3(instanceMatrix); vN = m * (normal / vec3(dot(m[0], m[0]), dot(m[1], m[1]), dot(m[2], m[2]))); vP = p.xyz; vUv = uv; gl_Position = projectionMatrix * viewMatrix * p; }',
      fragmentShader: `precision highp float; out vec4 col; varying vec2 vUv; varying vec3 vP; varying vec3 vN; uniform sampler2D uC, uN;
        void main() {
          vec3 n = normalize(vN), t = texture(uN, vUv).xyz, q0 = dFdx(vP), q1 = dFdy(vP), a0 = cross(q1, n), a1 = cross(n, q0); if (n.z < 0.) n = -n; vec2 s0 = dFdx(vUv), s1 = dFdy(vUv); vec3 tx = a0 * s0.x + a1 * s1.x, ty = a0 * s0.y + a1 * s1.y;
          float d = max(dot(tx, tx), dot(ty, ty)), k = d > 0. ? inversesqrt(d) : 0.; n = normalize(n + (tx * (t.x * 2. - 1.) + ty * (t.y * 2. - 1.)) * k * 1.2);
          ${what ? 'col = vec4(n.xy * .5 + .5, t.z, 1.);' : 'vec3 c = texture(uC, vUv).rgb; col = vec4(sqrt(mix(c, vec3(dot(c, vec3(.3, .6, .1))), .35)), clamp((vP.z + 1.1) / 1.6, 0., 1.));'}
        }`,
    });
    mats.push(m);
    return m;
  });
  const rt = () => {
    const t = new T.WebGLRenderTarget(size, size, { generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping });
    t.texture.anisotropy = 8;
    return t;
  };
  const out = [rt(), rt()], was = renderer.getRenderTarget(), color = renderer.getClearColor(new T.Color()).clone(), alpha = renderer.getClearAlpha(), meshes = sorts.map(([n], i) => {
    const m = new T.InstancedMesh(shaped(rocks[n]), undefined, lists[i].length);
    lists[i].forEach((q, j) => m.setMatrixAt(j, q));
    m.frustumCulled = false;
    scene.add(m);
    return m;
  });
  out.forEach((t, i) => {
    const set = shoot(i);
    meshes.forEach((m, j) => (m.material = set[j]));
    renderer.setRenderTarget(t);
    renderer.setClearColor(i ? 0x8080c0 : 0x202020, i ? 1 : 0);
    renderer.clear();
    renderer.render(scene, cam);
  });
  renderer.setRenderTarget(was);
  renderer.setClearColor(color, alpha);
  for (const m of meshes) {
    m.geometry.dispose();
    m.dispose();
  }
  mats.forEach((m) => m.dispose());
  return out;
}

/** That, on anything: `uSize` is how many metres it is to the four-metre tile. */
const ROCKY = /* glsl */`
{
  vec3 w_ = pow(abs(vOwnN), vec3(5.)); w_ /= w_.x + w_.y + w_.z + 1e-4; vec3 p_ = vOwn / uSize;
  vec4 rx_ = texture(uRockC, p_.zy), ry_ = texture(uRockC, p_.xz), rz_ = texture(uRockC, p_.xy), r_ = rx_ * w_.x + ry_ * w_.y + rz_ * w_.z, f_ = texture(uRockC, p_.xy * 5.3 + p_.zz * 3.1);
  vec3 nx_ = texture(uRockN, p_.zy).xyz, ny_ = texture(uRockN, p_.xz).xyz, nz_ = texture(uRockN, p_.xy).xyz; float l_ = dot(r_.rgb * r_.rgb, vec3(.3, .6, .1));
  diffuseColor.rgb = vColor.rgb * mix(vec3(l_), r_.rgb * r_.rgb, .6) * 4.2 * mix(.75, 1.2, grime_.r) * mix(1., .55 + f_.g, .55);
  vec2 a_ = nx_.xy * 2. - 1., b_ = ny_.xy * 2. - 1., c_ = nz_.xy * 2. - 1.;
  skin_.lean = (vec3(0., a_.y, a_.x) * w_.x + vec3(b_.x, 0., b_.y) * w_.y + vec3(c_.xy, 0.) * w_.z) * 1.15; skin_.hollow = mix(.35, 1., smoothstep(.1, .7, r_.a));
  rough_ = clamp(.45 + .5 * (nx_.z * w_.x + ny_.z * w_.y + nz_.z * w_.z) - .25 * smoothstep(.45, .7, grime_.g), .2, 1.); metal_ = 0.;
}`;

/** And the top of a continent, from high enough up to see where the weather goes. */
const LANDY = ROCKY.replace(/\}$/, `
  vec2 q_ = vOwn.xz / 34.; float up_ = vLaid.x, top_ = smoothstep(.9, 1., vLaid.y);
  if (top_ > 0.) {
    vec4 far_ = texture(uGrunge, q_ * .23, 3.), mid_ = texture(uGrunge, q_ * .9 + far_.rg * .15, 2.5) * .9 + texture(uGrunge, q_ * 3.7) * .1, near_ = texture(uGrunge, q_ * 5.1);
    float wet_ = smoothstep(.40, .62, far_.g * .7 + mid_.r * .3), peak_ = up_ + (near_.r - .5) * .9 + (rx_.g + ry_.g - .5) * .5;
    vec3 c_ = mix(vec3(.34, .260, .160), vec3(.115, .132, .056), wet_); c_ = mix(c_, vec3(.030, .052, .022), wet_ * smoothstep(.46, .60, near_.g * .6 + mid_.b * .4));
    c_ = mix(vec3(.42, .36, .23), c_, smoothstep(.12, .42, up_ + near_.b * .2)); c_ = mix(c_, vec3(.135, .105, .080) * (.6 + r_.g * 2.4), smoothstep(.95, 1.5, peak_)); float ice_ = smoothstep(1.75, 2.0, peak_); c_ = mix(c_, vec3(.72, .75, .80), ice_);
    float run_ = abs(mid_.g - .5) + smoothstep(.9, 1.3, up_), lake_ = 1. - smoothstep(.004, .012, run_); lake_ = max(lake_, smoothstep(.69, .715, mid_.r * .8 + far_.b * .2) * smoothstep(1., .8, up_));
    c_ = mix(c_, vec3(.016, .030, .040), lake_); diffuseColor.rgb = mix(diffuseColor.rgb, c_ * mix(.62, .92, near_.a), top_);
    skin_.lean *= mix(1., .55 * smoothstep(.5, 1.4, up_) + .10, top_) * (1. - lake_); rough_ = mix(rough_, mix(mix(.95, .6, ice_), .12, lake_), top_); skin_.hollow = mix(skin_.hollow, 1., top_ * .7);
  }
}`);

/** Whether you're properly in the lift, as opposed to on your way in. */
const inCar = (x, z) => Math.abs(x) < 0.74 && z > -0.76 && z < 0.80;

const RING = 1.58, SPACE = 8; // half the width of the hole, and how far apart the lamps are

/** The hole itself. It stays where it is and what's on it goes past. */
function shaft(W, U) {
  const around = { low: 72, medium: 112, high: 144 }[W.tier.name] ?? 112, tall = { low: 90, medium: 150, high: 200 }[W.tier.name] ?? 150, H = 20, cell = H * 2 / tall, pos = [], nor = [], idx = [];
  // A square with its corners knocked off, one way round.
  const ring = Array.from({ length: around + 1 }, (_, i) => {
    const a = i / around * TAU, c = Math.cos(a), s = Math.sin(a), n = 6, q = (Math.abs(c) ** n + Math.abs(s) ** n) ** (-1 / n);
    return [c * q, s * q];
  });
  for (let j = 0; j <= tall; j++) for (let i = 0; i <= around; i++) {
    const [x, z] = ring[i], [ax, az] = ring[(i + around - 1) % around], [bx, bz] = ring[(i + 1) % around], tx = bx - ax, tz = bz - az, l = Math.hypot(tx, tz);
    pos.push(x * RING, -H + j * cell, z * RING);
    nor.push(tz / l, i / around, -tx / l);
    if (j < tall && i < around) {
      const p = j * (around + 1) + i;
      idx.push(p, p + around + 1, p + 1, p + 1, p + around + 1, p + around + 2);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); // outwards, with how far round it is in the middle
  g.setIndex(idx);
  const m = new T.Mesh(g, new T.ShaderMaterial({
    glslVersion: T.GLSL3, side: T.DoubleSide, uniforms: { ...AIR, ...W.u, ...U, uGc: { value: scanStack('land-ground-c', 6) }, uGn: { value: scanStack('land-ground-n', 6) } },
    vertexShader: `varying vec3 vP; varying vec3 vO; varying vec3 vS; uniform float uRoll; uniform sampler2D uRockC, uGrunge;
      void main() {
        float y = position.y + fract(uRoll / ${cell.toFixed(5)}) * ${cell.toFixed(5)}, s = uRoll - y; vec3 o = vec3(normal.x, 0., normal.z); vec2 q = vec2(normal.y * 3., s / 4.);
        float h = textureLod(uRockC, q, 3.).a * .7 + textureLod(uRockC, q, 5.).a * .3, big = textureLod(uGrunge, vec2(normal.y * 2., s * .045), 2.).r;
        vec3 p = vec3(position.x, y, position.z) + o * (.03 + (1. - h) * .0 + (.52 - h * .52) + (big - .35) * .42 * smoothstep(5., 9., s));
        vP = p; vO = o; vS = vec3(normal.y, s, h); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: `precision highp float; precision highp sampler2DArray; out vec4 col; varying vec3 vP; varying vec3 vO; varying vec3 vS;
      uniform sampler2D uRockC, uRockN; uniform sampler2DArray uGc, uGn; uniform float uRoll, uBlur; uniform vec3 uBulb, uSide, uSideAt; uniform vec4 uGap[7], uGapHow[7]; uniform sampler2D uGrunge;
      ${HAZE}
      /** The shadow of the cage on the rock. */
      float bars(vec3 p, vec3 l) {
        vec3 d = p - l; float far = max(abs(d.x), abs(d.z)), t = ${CAGE.toFixed(2)} / max(far, .01); if (t > 1.) return 1.; vec3 q = l + d * t; float a = abs(d.x) > abs(d.z) ? q.z : q.x, s = 1.;
        s *= smoothstep(-.06, .10, q.y) * smoothstep(${(TOP - 0.10).toFixed(2)}, ${(TOP - 0.24).toFixed(2)}, q.y);
        float in_ = smoothstep(1.03, .97, q.y); vec2 u = vec2(a / .168, (q.y - .05) / .235); float x = abs(fract(u.x + u.y) - .5), y = abs(fract(u.x - u.y) - .5), z = abs(fract(u.x) - .5);
        s *= 1. - in_ * (.55 * smoothstep(.30, .5, x) + .55 * smoothstep(.30, .5, y) + .25 * smoothstep(.34, .5, z)) * .8;
        s *= 1. - .75 * smoothstep(.055, .0, abs(q.y - 1.03)); s *= mix(1., .15, smoothstep(.93, 1.0, abs(a))); return s;
      }
      void main() {
        float s = vS.y, tilt = s + vS.x * 2.2 + sin(vS.x * 6.283) * .5;
        if (s < 1.9) discard;
        for (int i = 0; i < 7; i++) { vec4 g = uGap[i], k = uGapHow[i]; float e = (vS.z - .5) * k.w; if (s > g.x + e && s < g.y - e && (k.y > .5 || (dot(vO, k.xyz) > .75 && abs(dot(vP, vec3(-k.z, 0., k.x))) < g.z))) discard; }
        vec2 q = vec2(vS.x * 3., s / 4.); vec2 dx = dFdx(q), dy = dFdy(q); float run = uBlur / 4.; dy.y += sign(dy.y) * run * .22; dx.y += sign(dx.y) * run * .05;
        vec4 a = vec4(0.); vec3 n = vec3(0.); float w = 0., j = fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584))));
        int taps = run > .004 ? 9 : 1; for (int i = 0; i < taps; i++) { float o = taps == 1 ? 0. : ((float(i) + j) / 9. - .5) * run; a += textureGrad(uRockC, q + vec2(0., o), dx, dy); n += textureGrad(uRockN, q + vec2(0., o), dx, dy).xyz; w += 1.; } a /= w; n /= w;
        vec4 g1 = texture(uGrunge, vec2(vS.x * 2., tilt * .021)), g2 = texture(uGrunge, vec2(vS.x * 5., s * .19)), drip = texture(uGrunge, vec2(vS.x * 9., s * .035 + .3));
        // What sort of rock it is, by how far down.
        float band = texture(uGrunge, vec2(.37 + vS.x * .02, tilt * .047)).r, thin = texture(uGrunge, vec2(.71, tilt * .31)).g, k = dot(a.rgb * a.rgb, vec3(.3, .6, .1));
        vec3 t = mix(vec3(.86, .71, .54), vec3(.62, .59, .57), smoothstep(.38, .54, band)); t = mix(t, vec3(.76, .50, .38), smoothstep(.56, .62, band)); t = mix(t, vec3(.50, .54, .56), smoothstep(60., 110., s) * .6);
        vec3 c = mix(vec3(k), a.rgb * a.rgb, .55) * t * 2.5 * mix(.72, 1.12, smoothstep(.36, .5, thin)); float rough = clamp(.35 + n.z * .55, .2, 1.), hollow = smoothstep(.05, .62, a.a);
        // Coal, and then what looks like a quartz vein and probably is.
        float coal = smoothstep(.645, .67, texture(uGrunge, vec2(.13 + vS.x * .015, tilt * .083)).b) * smoothstep(14., 18., s); c = mix(c, vec3(.030, .029, .031) * (.5 + 5. * k), coal * .9); rough = mix(rough, .42, coal);
        float vein = smoothstep(.030, .0, abs(texture(uGrunge, vec2(vS.x * 1.3, s * .06 + .2)).a - .5)) * smoothstep(.5, .62, g1.b) * smoothstep(8., 12., s); c = mix(c, vec3(.36, .33, .30) * (.3 + 2.4 * k), vein * .30);
        // On top of all that: turf, peat, then clay with stones in it.
        vec2 e = vec2(vS.x * 12.7, s); float soil = smoothstep(6.4, 5.2, s + g2.r * 1.8 - .9);
        if (soil > 0.) {
          float peat = smoothstep(3.7, 2.9, s + g2.g * 1.1 - .5); vec3 clay = texture(uGc, vec3(e * .42, 2.)).rgb * vec3(1.05, .74, .46), turf = texture(uGc, vec3(e * .5, 0.)).rgb * vec3(.34, .26, .21), m = mix(clay, turf, peat), nn = mix(texture(uGn, vec3(e * .42, 2.)).rgb, texture(uGn, vec3(e * .5, 0.)).rgb, peat);
          c = mix(c, m, soil); n = mix(n, vec3(nn.xy, .8), soil); hollow = mix(hollow, smoothstep(.1, .6, nn.z), soil); rough = mix(rough, .75, soil); coal *= 1. - soil;
        }
        float wet = smoothstep(.52, .66, drip.r * .75 + g2.b * .3); c *= mix(1., .60, wet); rough = mix(rough, .30, wet * .7);
        vec3 o = normalize(vO), side = vec3(-o.z, 0., o.x), N = normalize(-o * .9 + side * (n.x * 2. - 1.) * .85 + vec3(0., 1., 0.) * (n.y * 2. - 1.) * .85), v = normalize(cameraPosition - vP), lit = vec3(0.); float rr = rough * rough; c = clamp(c, 0., .6);
        #define LAMP_(at, power, sh) { vec3 l = (at) - vP; float d2 = dot(l, l); l *= inversesqrt(d2); vec3 h = normalize(l + v); float nl = max(dot(N, l), 0.), nh = max(dot(N, h), 0.), a2 = rr * rr + .002, dd = nh * nh * (a2 - 1.) + 1.; lit += (power) / (d2 + .03) * nl * (sh) * (c / 3.14159 + (.035 + .6 * pow(1. - max(dot(v, h), 0.), 5.)) * min(a2 / (3.14159 * dd * dd), 4.) * .25 / max(rough, .3) * hollow); }
        LAMP_(uBulb, uBulbC, bars(vP, uBulb));
        float k0 = max(floor((s - 4.) / ${SPACE.toFixed(1)}), 0.);
        for (int i = 0; i < 2; i++) { float kk = k0 + float(i), at = kk * ${SPACE.toFixed(1)} + 4., sd = mod(kk, 2.) < .5 ? -1. : 1.; LAMP_(vec3(sd * 1.36, uRoll - at - .13, -.72), uWallC, 1.) }
        LAMP_(uSideAt, uSide, 1.);
        vec3 r = lit * mix(.35, 1., hollow) + c * vec3(.0045, .0042, .0045) * hollow;
        col = vec4(mix(r, uFogC, 1. - exp(-pow(distance(vP, cameraPosition) * .035, 2.))), 1.);
      }`.replace('uniform sampler2D uGrunge;\n', 'uniform sampler2D uGrunge; uniform vec3 uBulbC, uWallC, uFogC;\n'),
  }));
  m.frustumCulled = false;
  return m;
}

/** What's bolted to the hole every eight metres. */
function fitting(k, side) {
  const o = { rough: 0.6, metal: 0.45 }, h = 1.40;
  for (const s of [-1, 1]) k.box(0.10, 0.16, h * 2 + 0.6, s * h, -0.08, 0, C.dkmint, o).box(0.16, 0.02, h * 2 + 0.6, s * h, -0.09, 0, C.dkmint, o).box(0.16, 0.02, h * 2 + 0.6, s * h, 0.08, 0, C.dkmint, o).box(h * 2 + 0.6, 0.16, 0.10, 0, -0.08, s * h, C.dkmint, o).box(h * 2 + 0.6, 0.02, 0.16, 0, 0.08, s * h, C.dkmint, o);
  for (const s of [-1, 1]) k.box(0.16, 0.24, 0.16, s * 1.30, -0.12, 0, C.iron, o);
  k.box(0.05, 0.16, 0.24, side * 1.345, -0.21, -0.72, C.iron, { ...o, bevel: 0.02 }).ball(0.075, side * 1.31, -0.13, -0.72, 0xffc98c, { glow: 9, seg: 14, s: [0.7, 0.8, 1.2] });
  for (const z of [-0.80, -0.72, -0.64]) k.ring(0.075, 0.005, side * 1.31, -0.13, z, C.iron, { ...o, seg: 16, sides: 5 });
  for (const y of [-0.13]) k.box(0.02, 0.012, 0.20, side * 1.245, y, -0.82 + 0.10, C.iron, o);
}

/** What runs the whole way down: two guides, a pipe, and some wires that might be live. */
function runs(k) {
  const o = { rough: 0.42, metal: 0.7 };
  for (const s of [-1, 1]) k.box(0.05, 44, 0.035, s * 1.235, -22, 0, C.steel, { ...o, bevel: 0.004 }).box(0.02, 44, 0.12, s * 1.27, -22, 0, C.iron, { ...o, bevel: 0.004 });
  k.cyl(0.055, 44, -1.36, -22, 1.18, C.rust, { ...o, seg: 12 }).cyl(0.035, 44, -1.38, -22, 1.02, C.dkmint, { ...o, metal: 0.3, seg: 10 });
  for (let i = 0; i < 4; i++) k.cyl(0.013, 44, 1.38, -22, 0.85 + i * 0.05, C.black, { rough: 0.6, seg: 7 });
}

/** A tube that gets thinner, and isn't very straight: roots, of one thing or another. */
function root(pts, r0, r1, { seg = 9, along = 26, lump = 0.12, seed = 1, flare = 0 } = {}) {
  const c = new T.CatmullRomCurve3(pts.map(v3)), f = c.computeFrenetFrames(along), P = [], N = [], I = [], C3 = [];
  for (let i = 0; i <= along; i++) {
    const t = i / along, p = c.getPointAt(t), r = mix(r0, r1, t ** 0.8) * (1 + flare * Math.exp(-t * 14)) * (1 - 0.75 * smooth(0.86, 1, t) * (flare ? 1 : 0));
    for (let j = 0; j <= seg; j++) {
      const a = j / seg * TAU, n = f.normals[i].clone().multiplyScalar(Math.cos(a)).addScaledVector(f.binormals[i], Math.sin(a)), q = r * (1 + lump * (noise(Math.cos(a) * 1.6 + seed * 9, Math.sin(a) * 1.6 + t * 7 + seed) - 0.5) * 3);
      P.push(p.x + n.x * q, p.y + n.y * q, p.z + n.z * q);
      N.push(n.x, n.y, n.z);
      C3.push(t);
      if (i < along && j < seg) {
        const b = i * (seg + 1) + j;
        I.push(b, b + seg + 1, b + 1, b + 1, b + seg + 1, b + seg + 2);
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
  g.setIndex(I);
  g.computeVertexNormals();
  void N;
  return g;
}

const GLAZE = /* glsl */`
{
  vec3 n_ = abs(vOwnN);
  if (n_.y < .6) {
    float u_ = (n_.x > n_.z ? vOwn.z : vOwn.x) + 60., v_ = vOwn.y + 900., row_ = floor(v_ / .10), run_ = u_ / .20 + mod(row_, 2.) * .5, one_ = floor(run_); vec2 f_ = vec2(fract(run_), fract(v_ / .10)), e_ = min(f_, 1. - f_) * vec2(.20, .10);
    float px_ = length(fwidth(vec2(u_, v_))), j_ = 1. - smoothstep(.002 - px_ * .5, .0045 + px_ * .5, min(e_.x, e_.y)), a_ = fract(sin(dot(vec2(one_, mod(row_, 97.)), vec2(12.99, 78.23))) * 43758.5), b_ = fract(a_ * 91.7);
    diffuseColor.rgb = mix(vColor.rgb * mix(.86, 1.06, a_), vec3(.10, .088, .070), j_ * .85) * mix(1., .50, smoothstep(.46, .74, grime_.g)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.16, .115, .070), step(b_, .012));
    skin_.lean = (n_.x > n_.z ? vec3(0., a_ - .5, b_ - .5) : vec3(a_ - .5, b_ - .5, 0.)) * .05; skin_.hollow = mix(1., .5, j_); rough_ = mix(.14 + .25 * smoothstep(.4, .7, grime_.r), .9, j_); metal_ = 0.;
  }
}`;

/** A sheet of rough ground or wall, facing +z, `w` by `h`. */
function crag(w, h, nx, ny, amp, seed, size = 1) {
  const P = [], I = [];
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const x = (i / nx - 0.5) * w, y = (j / ny - 0.5) * h, f = 1 / size, a = noise(x * f * 0.021 + seed, y * f * 0.021 + 3) - 0.5, b = noise(x * f * 0.07 + seed * 3, y * f * 0.11) - 0.5, c = noise(x * f * 0.23, y * f * 0.33 + seed) - 0.5;
    P.push(x, y, amp * (a * 1.5 + b * 0.7 + c * 0.28));
    if (i < nx && j < ny) {
      const p = j * (nx + 1) + i;
      I.push(p, p + 1, p + nx + 2, p, p + nx + 2, p + nx + 1);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
  g.setIndex(I);
  g.computeVertexNormals();
  return g;
}

/** A side gallery, going away from the hole towards -z. Nobody's in. */
function gallery(k, z0, deep_, seed) {
  const wood = { skin: 'wood', rough: 0.8 }, r = rng(seed), w = 1.12, h = 2.25, wall = (rot, x, y, a, b) => k.add(crag(a, b, 26, 6, 0.42, seed + x, 0.08), x, y, z0 - deep_ / 2, 0xa89a86, { mat: 'rock', ...rot });
  wall({ ry: Math.PI / 2 }, -w - 0.12, h / 2, deep_, h + 0.9);
  wall({ ry: -Math.PI / 2 }, w + 0.12, h / 2, deep_, h + 0.9);
  wall({ rx: Math.PI / 2, rz: Math.PI / 2 }, 0, h + 0.18, deep_, w * 2 + 0.9);
  wall({ rx: -Math.PI / 2, rz: Math.PI / 2 }, 0, -0.10, deep_, w * 2 + 0.9);
  k.add(crag(3, 3, 6, 6, 0.4, seed + 3, 0.1), 0, 1.2, z0 - deep_ + 0.2, 0x6a6058, { mat: 'rock' });
  for (let z = z0 - 0.25; z > z0 - deep_; z -= 1.55) {
    const a = (r() - 0.5) * 0.06;
    for (const s of [-1, 1]) k.bar([s * (w - 0.02) + a, -0.05, z], [s * (w - 0.14) + a, h - 0.14, z + (r() - 0.5) * 0.08], 0.085, 0x7a6148, { ...wood, seg: 10 });
    k.bar([-w - 0.05, h - 0.08 + (r() - 0.5) * 0.05, z], [w + 0.05, h - 0.08 + (r() - 0.5) * 0.05, z], 0.095, 0x7a6148, { ...wood, seg: 10 });
    for (let i = 0; i < 5; i++) if (r() < 0.8) k.box(0.17, 0.03, 1.6, -0.86 + i * 0.43, h + 0.02, z - 0.75, 0x6a543e, { ...wood, ry: (r() - 0.5) * 0.06 });
    for (const q of [0, 0.5]) k.box(0.95, 0.07, 0.13, 0, -0.03, z - q * 1.5, 0x4e3c2c, wood);
  }
  for (const s of [-1, 1]) k.box(0.045, 0.07, deep_, s * 0.30, 0.03, z0 - deep_ / 2, C.steel, { metal: 0.8, rough: 0.35 });
  // A lantern, left on.
  k.bar([0.35, h - 0.12, z0 - 3.4], [0.35, h - 0.42, z0 - 3.4], 0.006, C.iron).cyl(0.055, 0.03, 0.35, h - 0.46, z0 - 3.4, C.brass, { metal: 0.8, rough: 0.35 }).cyl(0.042, 0.14, 0.35, h - 0.60, z0 - 3.4, 0xffb464, { glow: 9, rough: 0.2 }).cyl(0.06, 0.04, 0.35, h - 0.64, z0 - 3.4, C.brass, { metal: 0.8, rough: 0.35 });
  for (let i = 0; i < 4; i++) k.bar([0.35 + Math.cos(i * 1.57) * 0.05, h - 0.62, z0 - 3.4 + Math.sin(i * 1.57) * 0.05], [0.35 + Math.cos(i * 1.57) * 0.05, h - 0.44, z0 - 3.4 + Math.sin(i * 1.57) * 0.05], 0.004, C.brass);
  // A tub, half full of the dark.
  k.at(0, 0.10, z0 - 6.2, 0.03, () => {
    k.box(0.92, 0.06, 1.3, 0, 0.28, 0, 0x5a4630, wood);
    for (const s of [-1, 1]) k.box(0.05, 0.62, 1.3, s * 0.44, 0.30, 0, 0x6b5238, wood).box(0.92, 0.62, 0.05, 0, 0.30, s * 0.63, 0x6b5238, wood).cyl(0.15, 0.06, s * 0.30, 0.14, 0.38, C.iron, { lie: 'x', metal: 0.7, rough: 0.5 }).cyl(0.15, 0.06, s * 0.30, 0.14, -0.38, C.iron, { lie: 'x', metal: 0.7, rough: 0.5 });
    k.add(crag(0.9, 1.25, 10, 12, 0.35, 5, 0.03), 0, 0.88, 0, 0x2a2826, { mat: 'rock', rx: -Math.PI / 2 });
  });
}

/** A railway platform with nobody on it. You go past on the wrong side of the track. */
function station(k, S) {
  const o = { rough: 0.6 }, L = 26, zb = -9.6, ze = -5.3;
  k.box(L, 0.3, 4.4, 0, -0.45, -3.4, 0x3c3630, { mat: 'rock' });
  for (let x = -L / 2; x < L / 2; x += 0.65) k.box(0.24, 0.13, 2.3, x, -0.17, -3.55, 0x4a392a, { skin: 'wood', rough: 0.9 });
  for (const z of [-2.83, -4.27]) k.box(L, 0.13, 0.07, 0, -0.03, z, C.steel, { metal: 0.85, rough: 0.28 });
  // The platform.
  k.box(L, 0.95, 4.4, 0, 0, ze - 2.2, 0x7d766a, { skin: 3, rough: 0.8 }).box(L, 0.05, 0.36, 0, 0.945, ze + 0.02 - 0.16, 0xb9b3a4, { skin: 3, rough: 0.7 }).box(L, 0.006, 0.10, 0, 0.995, ze - 0.55, C.cream, { rough: 0.6 });
  // Tiles: green to the shoulder, cream after that, and a vault.
  k.box(L, 1.45, 0.2, 0, 0.95, zb, 0x24463c, { mat: 'glaze' }).box(L, 0.10, 0.23, 0, 2.40, zb, 0x8a5a2c, { mat: 'glaze' }).box(L, 1.7, 0.2, 0, 2.50, zb, 0xb9ae92, { mat: 'glaze' });
  k.add(new T.CylinderGeometry(3.95, 3.95, L, 40, 1, true, 0.9, Math.PI - 0.9), 0, 3.4, -5.7, 0xa89f88, { mat: 'glaze', rz: Math.PI / 2, s: [0.46, 1, 1], uv: 1 }).box(L, 0.1, 1.7, 0, 4.82, -2.45, 0xa89f88, { skin: 3, rough: 0.8 });
  k.at(0, 0.98, 0, 0, () => {
    k.panel(4.6, 0.695, 0, 1.95, zb + 0.125, 0xffffff, { mat: 'sign', uvs: S.station, rough: 0.85 }).box(4.75, 0.83, 0.04, 0, 1.535, zb + 0.10, C.dkwood, o);
    for (const x of [-9.4, 9.4]) k.panel(3.4, 0.514, x, 1.95, zb + 0.125, 0xffffff, { mat: 'sign', uvs: S.station, rough: 0.2 }).box(3.52, 0.62, 0.04, x, 1.64, zb + 0.10, C.dkwood, o);
    k.panel(1.0, 0.364, 3.7, 1.35, zb + 0.125, 0xffffff, { mat: 'sign', uvs: S.gap, rough: 0.2 });
    // Benches, worn by waiting.
    for (const x of [-4.9, 5.6]) {
      for (let i = 0; i < 4; i++) k.box(2.2, 0.03, 0.09, x, 0.44, zb + 0.35 + i * 0.105, C.wood, { rough: 0.4 }).box(2.2, 0.09, 0.03, x, 0.56 + i * 0.105, zb + 0.24 - i * 0.012, C.wood, { rough: 0.4 });
      for (const s of [-0.95, 0, 0.95]) k.box(0.05, 0.98, 0.06, x + s, 0, zb + 0.22, C.iron, { metal: 0.6, rough: 0.5 }).box(0.05, 0.44, 0.05, x + s, 0, zb + 0.66, C.iron, { metal: 0.6, rough: 0.5 });
    }
    // A clock, which is right, wherever it's right about.
    k.cyl(0.42, 0.16, -1.2, 2.55, ze - 1.5, C.dkmint, { lie: 'z', rough: 0.4, seg: 36 }).cyl(0.37, 0.17, -1.2, 2.55, ze - 1.5, 0xf3e6c4, { lie: 'z', glow: 0.75, rough: 0.3, seg: 36 }).bar([-1.2, 2.95, ze - 1.5], [-1.2, 3.35, ze - 1.5], 0.03, C.iron, o);
    k.bar([-1.2, 2.55, ze - 1.405], [-1.06, 2.70, ze - 1.405], 0.011, C.black).bar([-1.2, 2.55, ze - 1.402], [-1.36, 2.30, ze - 1.402], 0.008, C.black);
    for (let i = 0; i < 12; i++) k.box(0.014, 0.05, 0.004, -1.2 + Math.sin(i * TAU / 12) * 0.32, 2.525 + Math.cos(i * TAU / 12) * 0.32, ze - 1.412, C.black, { bevel: 0, rz: 0 });
    // One suitcase.
    k.box(0.62, 0.42, 0.2, 1.35, 0, ze - 1.75, 0x6a3f24, { rough: 0.45, skin: 7, ry: 0.35 }).box(0.16, 0.03, 0.03, 1.35, 0.44, ze - 1.75, 0x3a2416, { ry: 0.35 });
    for (const s of [-0.16, 0.16]) k.box(0.035, 0.425, 0.208, 1.35 + s * 0.94, 0.0, ze - 1.75 - s * 0.34, 0x3a2416, { ry: 0.35, rough: 0.5 });
    for (let x = -10.5; x <= 10.5; x += 4.2) {
      k.bar([x, 3.4, ze - 1.9], [x, 2.75, ze - 1.9], 0.012, C.iron).turn([[0.03, 0.18], [0.08, 0.15], [0.21, 0.02], [0.22, 0]], x, 2.58, ze - 1.9, C.dkmint, { rough: 0.35 }).ball(0.075, x, 2.60, ze - 1.9, 0xffd7a0, { glow: 8, seg: 12 });
    }
    for (const x of [-6.3, 6.3]) k.cyl(0.11, 2.9, x, 0, ze - 1.0, C.dkmint, { rough: 0.4, seg: 14 }).cyl(0.17, 0.25, x, 0, ze - 1.0, C.dkmint, { rough: 0.4, seg: 14 }).cyl(0.13, 0.18, x, 2.72, ze - 1.0, C.dkmint, { rough: 0.4, seg: 14, top: 0.24 });
  });
}

/** Something that used to live here, coiled up. `R` is how big it got. */
function ammonite(R, turns = 5, ribs = 36, W = 1.66) {
  const b = Math.log(W) / TAU, kp = (W - 1) / (W + 1) * 1.08, total = turns * TAU, n = Math.round(turns * ribs * 5), m = 20, P = [], K = [], I = [];
  for (let i = 0; i <= n; i++) {
    const a = i / n * total, q = R * Math.exp(b * (a - total)), c = Math.cos(a), s = Math.sin(a);
    for (let j = 0; j <= m; j++) {
      const f = j / m * TAU, x = Math.cos(f), y = Math.sin(f), rib = (0.5 + 0.5 * Math.cos(ribs * (a - 0.10 * x - 0.05 * y * y))) ** 1.4, w = q * kp * (0.93 + 0.115 * rib * smooth(-0.9, -0.2, x)) * (1 + (noise(a * 2.2, f * 1.3 + 4) - 0.5) * 0.07), d = q + x * w, z = y * w * 0.74;
      P.push(c * d, s * d, z);
      const v = 0.62 + 0.42 * rib - 0.25 * smooth(-0.4, -1, x);
      K.push(v, v, v);
      if (i < n && j < m) {
        const p = i * (m + 1) + j;
        I.push(p, p + m + 1, p + 1, p + 1, p + m + 1, p + m + 2);
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
  g.setIndex(I);
  g.computeVertexNormals();
  g.userData.shade = K;
  return g;
}

/** A spare continent, lying flat: `R` across the middle and `D` thick. */
function slab(seed, R, D, rough) {
  const n = rough ? 80 : 132, m = rough ? 11 : 20, P = [], K = [], I = [], reach = Array.from({ length: n }, (_, i) => {
    const a = i / n * TAU, c = Math.cos(a), s = Math.sin(a);
    return R * (0.50 + 0.75 * noise(c * 1.25 + seed * 7.1, s * 1.25 + 9) + 0.30 * (noise(c * 4.1 + seed, s * 4.1 + 3) - 0.5) + 0.12 * (noise(c * 13 + seed, s * 13) - 0.5));
  });
  const high = (x, z, k) => {
    const u = x / R, v = z / R, rid = 1 - Math.abs(noise(u * 2.1 + seed * 3, v * 2.1 + 5) * 2 - 1), fine = 1 - Math.abs(noise(u * 7 + seed, v * 7) * 2 - 1);
    return smooth(1, 0.86, k) * (0.35 + 2.0 * rid ** 5 * (0.5 + 0.8 * fine) + 0.35 * fine * rid + 0.3 * noise(u * 19, v * 19 + seed)) * R * 0.028;
  };
  const land = (h, x, z) => {
    const t = h / (R * 0.028), w = noise(x / R * 2.4 + 20, z / R * 2.4 + seed), c = t < 0.12 ? [0.52, 0.45, 0.30] : t < 1.15 ? [mix(0.150, 0.40, smooth(0.42, 0.60, w)), mix(0.185, 0.32, smooth(0.42, 0.60, w)), mix(0.080, 0.18, smooth(0.42, 0.60, w))] : t < 1.75 ? [0.27, 0.22, 0.17] : [0.70, 0.71, 0.72];
    return c;
  };
  const tri = (a, b, c) => I.push(a, b, c);
  for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) {
    const k = (j / m) ** 0.75, a = i % n / n * TAU, q = reach[i % n] * k, x = Math.cos(a) * q, z = Math.sin(a) * q, h = high(x, z, k);
    P.push(x, D / 2 + h, z);
    K.push(...land(h, x, z));
    if (j < m && i < n) {
      const p = j * (n + 1) + i;
      tri(p, p + 1, p + n + 1);
      tri(p + 1, p + n + 2, p + n + 1);
    }
  }
  // The edges, where you can see what they're made of.
  const rows = 7, base = P.length / 3;
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= n; i++) {
    const a = i % n / n * TAU, q = reach[i % n] * (1 - 0.02 * j - 0.035 * noise(j * 3.1, i * 0.35)), y = D / 2 - j / rows * D, c = [[0.30, 0.20, 0.11], [0.42, 0.33, 0.22], [0.36, 0.17, 0.10], [0.33, 0.31, 0.29], [0.17, 0.16, 0.16], [0.40, 0.36, 0.30], [0.20, 0.17, 0.15], [0.15, 0.13, 0.12]][j];
    P.push(Math.cos(a) * q, y, Math.sin(a) * q);
    K.push(...c);
    if (j < rows && i < n) {
      const p = base + j * (n + 1) + i;
      tri(p, p + 1, p + n + 1);
      tri(p + 1, p + n + 2, p + n + 1);
    }
  }
  const under = P.length / 3;
  P.push(0, -D / 2, 0);
  K.push(0.15, 0.13, 0.12);
  for (let i = 0; i < n; i++) tri(under, base + rows * (n + 1) + i, base + rows * (n + 1) + i + 1);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
  g.setIndex(I);
  g.computeVertexNormals();
  g.setAttribute('color', new T.Float32BufferAttribute(K, 3));
  g.setAttribute('aMat', new T.Float32BufferAttribute(P.flatMap((_, i) => (i % 3 ? [] : [0.8, 0, 0, 3])), 4));
  g.setAttribute('uv', new T.Float32BufferAttribute(P.flatMap((y, i) => (i % 3 !== 1 ? [] : i < base * 3 ? [y - D / 2, 1] : [0, 0])), 2)); // how high the land is, where there's any
  return g;
}

/** Room for something very big: its own lights, its own air, and its own idea of how far down you are. */
class Sight {
  constructor(W, { from, to, air, low, high }) {
    this.scene = new T.Scene();
    this.cam = new T.PerspectiveCamera(68, 1, 0.5, 1600);
    Object.assign(this, { W, from, to, air, low, high });
    this.scene.add(new T.HemisphereLight(0x8a94a4, 0x7a5a3c, 0.12));
    // Past the end of it there's more air.
    const m = new T.Mesh(new T.SphereGeometry(900, 24, 16), new T.ShaderMaterial({
      glslVersion: T.GLSL3, side: T.BackSide, depthWrite: false, uniforms: { ...AIR }, vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.); }',
      fragmentShader: `precision highp float; out vec4 col; varying vec3 vD; ${HAZE} void main() { col = vec4(hazeColor(normalize(vD)) * (1. - exp(-420. * uHzD)), 1.); }`,
    }));
    m.renderOrder = -9;
    m.frustumCulled = false;
    this.scene.add(m);
  }

  /** A floodlight that throws shadows, once. */
  flood(at, to, color, power, wide = 0.7) {
    const l = new T.SpotLight(new T.Color(...color), power, 0, wide, 0.7, 2);
    l.position.set(...at);
    l.target.position.set(...to);
    l.castShadow = true;
    l.shadow.mapSize.setScalar({ low: 1024, medium: 1536, high: 2048 }[this.W.tier.name] ?? 1536);
    Object.assign(l.shadow.camera, { near: 8, far: 520 });
    l.shadow.bias = -0.0008;
    l.shadow.normalBias = 0.35;
    l.shadow.autoUpdate = false;
    l.shadow.needsUpdate = true;
    this.scene.add(l, l.target);
    return l;
  }

  lamp(at, color, power) {
    const l = new T.PointLight(new T.Color(...color), power, 0, 2);
    l.position.set(...at);
    this.scene.add(l);
  }

  layer(k, eye) {
    const c = this.cam;
    c.position.set(eye.position.x, mix(this.from, this.to, k) + eye.position.y, eye.position.z);
    c.quaternion.copy(eye.quaternion);
    Object.assign(c, { fov: eye.fov, aspect: eye.aspect });
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
    return { scene: this.scene, camera: c, before: () => {
      AIR.uHzD.value = this.air;
      AIR.uHzLow.value.setRGB(...this.low);
      AIR.uHzHigh.value.setRGB(...this.high);
      AIR.uHzGlow.value.setRGB(0, 0, 0);
    } };
  }
}

function fossil(W, mats, rock) {
  const s = new Sight(W, { from: 66, to: -62, air: 0.0034, low: [0.026, 0.019, 0.013], high: [0.016, 0.014, 0.014] }), k = new Kit(), stone = rock(13), shell = rock(8), add = (g, m, x, y, z, ry = 0, rz = 0, color = [0.30, 0.25, 0.20]) => {
    const n = g.attributes.position.count, sh = g.userData.shade;
    g.setAttribute('color', new T.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => color[i % 3] * (sh ? sh[i] : 1)), 3));
    g.setAttribute('aMat', new T.Float32BufferAttribute(Array.from({ length: n * 4 }, (_, i) => [0.8, 0, 0, 3][i % 4]), 4));
    g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(n * 2), 2));
    const q = new T.Mesh(g, m);
    q.position.set(x, y, z);
    q.rotation.set(0, ry, rz);
    q.castShadow = q.receiveShadow = true;
    s.scene.add(q);
    return q;
  };
  add(crag(520, 460, 130, 116, 34, 4), stone, 0, 0, -152);
  add(crag(400, 460, 60, 70, 40, 7), stone, -205, 0, -20, Math.PI / 2);
  add(crag(400, 460, 60, 70, 40, 9), stone, 215, 0, -20, -Math.PI / 2);
  add(ammonite(56, 5.2, 34), shell, 8, 2, -132, 0, 2.2, [0.42, 0.31, 0.20]);
  for (const [x, y, z, R, t] of [[-88, 34, -136, 15, 1], [-70, -46, -134, 9, 3], [92, -30, -136, 19, 4.4], [84, 48, -140, 8, 0.4], [-108, -14, -138, 6, 2]]) add(ammonite(R, 4.4, 26, 1.8), shell, x, y, z, 0, t, [0.36, 0.29, 0.21]);
  // Somebody's been dusting it. They've had to put up a certain amount of scaffolding.
  const o = { square: true, rough: 0.5, metal: 0.5 }, x0 = -58, bays = 26, tall = 19, bw = 4.4, bh = 3.1, z = -101, lamps = [];
  const top = (i) => Math.round(tall * (0.35 + 0.65 * Math.abs(Math.sin(i * 0.21 + 0.5))));
  for (let i = 0; i <= bays; i++) for (const d of [0, -3]) k.bar([x0 + i * bw, -86, z + d], [x0 + i * bw, -86 + top(i) * bh + 1.2, z + d], 0.16, 0x6a6258, o);
  for (let i = 0; i < bays; i++) for (let j = 1; j <= Math.min(top(i), top(i + 1)); j++) {
    const x = x0 + i * bw, y = -86 + j * bh;
    k.box(bw, 0.12, 2.8, x + bw / 2, y, z - 1.5, 0x8a6b4b, { rough: 0.8, skin: 3, bevel: 0 }).bar([x, y + 1.1, z], [x + bw, y + 1.1, z], 0.10, 0x6a6258, o);
    if ((i * 5 + j * 3) % 7 === 0) k.bar([x, y - bh, z], [x + bw, y, z], 0.09, 0x6a6258, o);
    if ((i * 3 + j * 7) % 11 === 0) lamps.push([x + bw / 2, y + 2.1, z + 0.2, 0.55, 1, 0.66, 0.32]);
    if ((i + j * 4) % 13 === 0) for (const q of [0, 0.5]) k.bar([x + 1 + q, y - bh, z + 0.3], [x + 1 + q, y + 0.9, z - 0.4], 0.05, 0xb09a72, o);
  }
  const g = k.build({ mats });
  s.scene.add(g, points(lamps, '', { gain: '2.2' }));
  s.flood([-96, -78, -62], [6, 4, -132], [1, 0.70, 0.42], 125000, 0.72);
  s.lamp([44, -70, -88], [1, 0.62, 0.32], 9000);
  s.lamp([70, 60, -70], [0.62, 0.78, 1], 6500);
  s.scene.add(halo(V(-96, -78, -62), 34, [0.9, 0.6, 0.34]), halo(V(44, -70, -88), 20, [0.6, 0.36, 0.17]));
  return s;
}

function undersides(W, mats, rock) {
  const s = new Sight(W, { from: 58, to: -52, air: 0.0030, low: [0.046, 0.028, 0.015], high: [0.012, 0.012, 0.014] }), stone = rock(16), k = new Kit(), r = rng(12), parts = [], tips = [];
  const grow = (from, dir, len, r0, n) => {
    const pts = [from], d = v3(dir).normalize();
    let p = v3(from);
    for (let i = 1; i <= 5; i++) {
      d.add(V((r() - 0.5) * 0.55, -0.10, (r() - 0.5) * 0.55)).normalize();
      p = p.clone().addScaledVector(d, len / 5);
      pts.push([p.x, p.y, p.z]);
    }
    const r1 = Math.max(0.5, r0 * 0.30);
    parts.push(root(pts, r0, r1, { seg: n > 1 ? 30 : 14, along: n > 1 ? 60 : 30, lump: 0.24, seed: r() * 9, flare: n > 1 ? 1.1 : 0.25 }));
    if (n > 0) for (let i = 0; i < (n > 1 ? 5 : 3); i++) {
      const j = 1 + Math.floor(r() * 4), a = r() * TAU;
      grow(pts[j], [Math.cos(a) * 1.0 + d.x * 0.4, -0.75 - r() * 0.5, Math.sin(a) * 1.0 + d.z * 0.4], len * (0.42 + r() * 0.25), mix(r0, r1, j / 5) * 0.52, n - 1);
    } else tips.push([p.x, p.y, p.z, r1]);
  };
  for (const [x, z, R, l] of [[-58, -96, 19, 150], [34, -128, 24, 165], [96, -78, 15, 130], [-128, -160, 26, 150], [-4, -210, 26, 160], [132, -190, 28, 160], [-30, 90, 18, 140]]) grow([x, 124, z], [(r() - 0.5) * 0.3, -1, (r() - 0.5) * 0.3], l + 26, R, 2);
  const roof = crag(640, 640, 70, 70, 46, 21), floor = crag(640, 640, 60, 60, 16, 33);
  parts.push(roof.rotateX(Math.PI / 2).translate(0, 92, -90), floor.rotateX(-Math.PI / 2).translate(0, -92, -90));
  for (const g of parts) {
    k.add(g, 0, 0, 0, 0x9a8c7c, { mat: 'big', skin: 3 });
    g.dispose();
  }
  // Every so often one's been propped.
  const lamps = [];
  for (const [x, y, z, q] of tips) {
    if (y > 40 || y < -84 || Math.hypot(x, z) < 26) continue;
    const h = y + 92, o = { rough: 0.45, metal: 0.55 };
    if (h > 46) continue;
    k.cyl(1.5, h * 0.55, x, -92, z, 0x7a2f22, { ...o, seg: 14 }).cyl(0.8, h * 0.5, x, -92 + h * 0.5, z, C.steel, { ...o, seg: 12 }).cyl(q * 1.5 + 0.5, 1, x, y - 1.2, z, 0xc49329, { ...o, seg: 16 }).cyl(3, 1.2, x, -92, z, 0x7a2f22, { ...o, seg: 16 });
    lamps.push([x + 2.4, -88, z + 2.4, 0.9, 1, 0.62, 0.28], [x, y - 2.4, z + 1.4, 0.5, 1, 0.3, 0.15]);
  }
  s.scene.add(k.build({ mats: { ...mats, big: stone } }), points(lamps, '', { gain: '2.0' }));
  s.flood([-26, -84, -26], [24, 40, -130], [1, 0.60, 0.30], 120000, 1.0);
  s.lamp([70, -74, -150], [1, 0.52, 0.22], 42000);
  s.lamp([-96, -60, -96], [1, 0.62, 0.34], 16000);
  s.lamp([60, 60, 20], [0.55, 0.72, 1], 7000);
  s.scene.add(halo(V(-26, -84, -26), 26, [0.8, 0.46, 0.2]), halo(V(70, -74, -150), 90, [0.34, 0.17, 0.07]), halo(V(-96, -60, -96), 40, [0.3, 0.17, 0.08]));
  return s;
}

function merchant(W, mats, rock, S) {
  const s = new Sight(W, { from: 78, to: -48, air: 0.0030, low: [0.030, 0.026, 0.022], high: [0.016, 0.018, 0.022] }), stone = rock(9), land = rock(9, LANDY), k = new Kit(), r = rng(4), kinds = Array.from({ length: { low: 4, medium: 6, high: 7 }[W.tier.name] ?? 6 }, (_, i) => slab(i * 1.7 + 2, 34, 3.4, W.tier.name === 'low')), lists = kinds.map(() => []), iron = { rough: 0.55, metal: 0.45 }, lamps = [];
  const E = new T.Euler(), put = (x, y, z, rx, ry, rz, size) => lists[Math.floor(r() * kinds.length)].push(new T.Matrix4().compose(V(x, y, z), new T.Quaternion().setFromEuler(E.set(rx, ry, rz, 'YXZ')), V(size, 1, size)));
  // In the flat, with sticks between, like planks...
  for (const [x, z, n, R] of [[-46, -74, 8, 1.0], [40, -86, 12, 1.12], [118, -66, 6, 1.0], [-128, -96, 13, 1.1], [-8, -168, 15, 1.2], [96, -178, 11, 1.25]]) {
    for (let i = 0; i < n; i++) put(x + (r() - 0.5) * 5, -70 + 5 + i * 6.0, z + (r() - 0.5) * 5, 0, r() * TAU, 0, R * (0.92 + r() * 0.16));
    for (let i = 0; i < n; i++) for (const q of [-13, 0, 13]) k.box(1.4, 2.4, 44 * R, x + q * R, -70 + 1 + i * 6.0, z, 0x7a5d40, { skin: 3, rough: 0.85, bevel: 0.1 });
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.box(1.8, n * 6 + 8, 1.8, x + a * 27 * R, -72, z + b * 27 * R, 0x4a5a50, { ...iron, bevel: 0.2 });
    k.box(54 * R, 1.6, 1.8, x, -66 + n * 6, z + 27 * R, 0x4a5a50, { ...iron, bevel: 0.2 }).panel(17, 6.8, x - 8 * R, -60.5 + n * 6, z + 27 * R + 1.2, 0xffffff, { mat: 'sign', uvs: S[`tag${Math.floor(r() * 5)}`], rough: 0.4 }).box(18, 7.8, 0.6, x - 8 * R, -64.4 + n * 6, z + 27 * R + 0.7, 0x2a2a26, { ...iron, bevel: 0.1 });
    lamps.push([x + 27 * R, -63 + n * 6, z + 27 * R, 1.1, 1, 0.68, 0.36], [x - 27 * R, -63 + n * 6, z + 27 * R, 1.1, 1, 0.68, 0.36]);
  }
  // ...and on edge, like slates.
  for (const [x, z, n, dir] of [[-178, -176, 12, 1], [30, -246, 16, 1], [190, -250, 12, -1]]) for (let i = 0; i < n; i++) put(x + i * 8.6 * dir, -70 + 34, z + (r() - 0.5) * 6, 0, 0.12 * (r() - 0.5), dir * (Math.PI / 2 - 0.20), 1.0 + r() * 0.12);
  const floor = crag(900, 700, 60, 50, 3, 3).rotateX(-Math.PI / 2);
  k.add(floor, 0, -71, -120, 0x5b5750, { mat: 'big', skin: 3 });
  k.add(crag(900, 420, 70, 40, 40, 14), 0, 60, -330, 0x8a8074, { mat: 'wall', skin: 3 });
  s.scene.add(k.build({ mats: { ...mats, big: stone, wall: rock(42) } }), points(lamps, '', { gain: '2.6' }));
  kinds.forEach((g, i) => {
    const m = new T.InstancedMesh(g, land, lists[i].length);
    lists[i].forEach((q, j) => m.setMatrixAt(j, q));
    m.castShadow = m.receiveShadow = true;
    m.frustumCulled = false;
    s.scene.add(m);
  });
  s.flood([-150, 118, 30], [10, -50, -120], [1, 0.80, 0.58], 360000, 0.80);
  s.lamp([150, 70, -110], [1, 0.66, 0.38], 26000);
  s.lamp([0, 24, -30], [0.66, 0.80, 1], 3000);
  return s;
}

// When everything is, in seconds from the button. The hole goes past at `SPEED`, whatever it says on the dial.
const RIDE = {
  galleries: [13.2, 16.6], platform: [20.2, 25.2], fossil: [33.2, 38.6], roots: [42, 47.4], spares: [51, 57.4], dark: 62.2, roof: 64.6,
};
const SPEED = [[0, 0], [1.7, 0], [3.2, 0.7], [7, 1.5], [10, 2.8], [13, 3.6], [17.4, 3.9], [19.6, 2.1], [24.6, 1.9], [27.4, 12], [29.5, 18], [32.4, 18], [33.8, 9], [38.4, 9], [40, 16], [41.2, 16], [42.6, 9], [47.4, 9], [49, 16], [50, 16], [51.6, 8], [57, 8], [59.4, 18], [63.5, 18], [65, 18]];
const STEP = 1 / 60;
/** How far down the hole you are at each sixtieth of a second. */
function plan(calm) {
  const at = [0];
  for (let i = 0, d = 0; i < 66 / STEP; i++) {
    const t = i * STEP, j = Math.max(0, SPEED.findIndex((q) => q[0] > t) - 1), [t0, v0] = SPEED[j], [t1, v1] = SPEED[j + 1] ?? [t0 + 1, v0], v = mix(v0, v1, smooth(0, 1, (t - t0) / (t1 - t0)));
    at.push((d += (calm ? Math.min(v, 5 + v * 0.12) : v) * STEP));
  }
  return (t) => {
    const i = clamp(t / STEP, 0, at.length - 1.001);
    return mix(at[Math.floor(i)], at[Math.floor(i) + 1], i % 1);
  };
}
/** How far it says you've come. It's a long way down, and most of it's in the middle. */
const DEPTH = [[0, 0], [1.7, 0], [7, 6], [13, 60], [18, 240], [20.2, 900], [25.2, 1000], [29, 42e3], [33.2, 310e3], [38.6, 312e3], [42, 980e3], [47.4, 981e3], [51, 2400e3], [57.4, 2401e3], [62.2, 5100e3], [64.6, 6000e3]];
const deep = (t) => {
  const j = Math.max(0, DEPTH.findIndex((q) => q[0] > t) - 1), [t0, a] = DEPTH[j], [t1, b] = DEPTH[j + 1] ?? [t0 + 1, a], k = clamp((t - t0) / (t1 - t0));
  return a < 5 ? mix(a, b, k) : a * (b / a) ** k;
};

// ---------------------------------------------------------------- the way down

export class Down {
  constructor(game) {
    this.game = game;
    this.on = false;
    this.stage = '';
    this.sung = false;
  }

  /** Put it all up, a bit at a time, while somebody's reading the title. */
  make() {
    const job = (this.job = this.ready ? this.job : {});
    // (If somebody's changed their mind halfway, that's not worth mentioning.)
    return (this.ready ??= this.build(job).catch((e) => this.job === job && console.warn(e)));
  }

  async build(job) {
    const g = this.game, { renderer, tier } = g, rest = async () => {
      await breath();
      if (this.job !== job) throw new Error('Never mind the lift');
    };
    const W = (this.W = { tier, calm: g.calm, u: {
      uGrunge: { value: TEX.grunge }, uSunAt: { value: SUN.clone() }, uDusk: { value: new T.Color(0.165, 0.153, 0.156) }, uLow: { value: new T.Color(0.185, 0.062, 0.022) },
      uGlow: { value: [new T.Vector4(LAMP.x, LAMP.y, LAMP.z, 0.05), new T.Vector4(GLIM.x, GLIM.y, GLIM.z, 0.10), new T.Vector4(0, -50, 0, 0.10)] }, uGlowC: { value: [new T.Color(15, 8.2, 3.6), new T.Color(3.6, 4.0, 2.9), new T.Color(5, 0.5, 0.16)] },
    } });
    const scene = (this.scene = new T.Scene());
    this.cam = new T.PerspectiveCamera(68, 1, 0.05, 6000);
    this.moor = new T.Group();
    this.car = new T.Group();
    scene.add(this.moor, this.car);
    const [rocks, herbs, S] = await Promise.all([shapes('land-rocks.bin'), shapes('land-herbs.bin'), lettering()]);
    await rest();
    this.letters = S;
    const make = (extra, opts) => outfit(new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, ...extra }), opts);
    const dim = `{ float in_ = step(max(max(abs(vOwn.x) - ${HUT.x - 0.1}, abs(vOwn.z - ${((HUT.z0 + HUT.z1) / 2).toFixed(3)}) - ${((HUT.z1 - HUT.z0) / 2 - 0.1).toFixed(3)}), vOwn.y - ${HUT.h}), 0.); skin_.hollow *= mix(1., .10, in_); }`;
    this.mats = {
      plain: make({}, { grime: 1 }), wet: make({}, { body: WET + dim }), brick: make({}, { body: BRICK + WET + dim }), sign: S.m,
      glass: make({ transparent: true, opacity: 0.12, depthWrite: false, side: T.DoubleSide }, { grime: 0.6 }),
    };
    // For anything that's drawn from its own middle, and so can't tell whether it's in the hut.
    const loose = { mats: { ...this.mats, wet: make({}, { body: WET }), brick: make({}, { body: BRICK + WET }) } };
    const put = (k, to, o = {}) => {
      const q = k.build({ cast: false, receive: false, mats: this.mats, ...o });
      to.add(q);
      return q;
    };

    // The sky, which is also what shines in everything.
    const dome = () => {
      const m = new T.Mesh(new T.SphereGeometry(4000, 32, 20), new T.ShaderMaterial({
        glslVersion: T.GLSL3, side: T.BackSide, depthWrite: false, depthTest: false, uniforms: { ...AIR, ...W.u },
        vertexShader: 'varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.); gl_Position = p; }',
        fragmentShader: `precision highp float; out vec4 col; varying vec3 vD; ${HAZE} ${SKY} void main() { vec3 d = normalize(vD); col = vec4(mix(heavens(d, 1.), vec3(.045, .034, .024), smoothstep(-.02, -.30, d.y)), 1.); }`,
      }));
      m.frustumCulled = false;
      m.renderOrder = -10;
      return m;
    };
    this.sky = dome();
    this.moor.add(this.sky);

    // The ground, a few rows at a time.
    const e = earth(W);
    for (let j = 0; j < e.rows; j++) {
      e.row(j);
      if (j % 6 === 5) await rest();
    }
    this.moor.add(e.done());
    await rest();

    // What grows on it.
    const r = rng(42), close = [], wide = [], ferns = [], on = (x, z) => lay(x, z).h, clear = (x, z) => Math.abs(off(road, x, z)) > 2.5 && box(x, z, -HUT.x, HUT.x, HUT.z0, HUT.z1) > 0.55 && box(x, z, SHELTER.x - 1.9, SHELTER.x + 1.9, SHELTER.z - 1.5, SHELTER.z + 1) > 0.25 && Math.hypot(x - SIGN[0], z - SIGN[1]) > 0.45 && Math.hypot(x - STOP[0], z - STOP[1]) > 0.4;
    const more = { low: 0.55, medium: 1, high: 1.35 }[tier.name] ?? 1;
    for (let i = 0; i < 3400 * more; i++) {
      const x = -11 + r() * 23, z = -5 + r() * 36, b = Math.abs(off(boards, x, z)), h = on(x, z);
      if (b < 0.85 + r() * 0.35 || b > 10.5 || !clear(x, z) || h < WATER + 0.02 - r() * 0.05 || noise(x * 0.35 + 3, z * 0.35) < 0.30 + r() * 0.18) continue;
      close.push([x, h - 0.02, z, (0.62 + r() * 0.75) * smooth(0.6, 2.2, b + 0.4), r() * TAU, 0.75 + r() * 0.45, 0.22 + 0.4 * noise(x * 0.2, z * 0.2 + 9), r()]);
      if (i % 90 === 89) await rest();
    }
    for (let i = 0; i < 5200 * more; i++) {
      const a = r() * TAU, d = 7 + 78 * r() ** 1.5, x = Math.sin(a) * d, z = 14 + Math.cos(a) * d, h = on(x, z);
      if (!clear(x, z) || Math.abs(off(boards, x, z)) < 1.3 || h < WATER + 0.02 || noise(x * 0.19 + 3, z * 0.19) < 0.34 + r() * 0.2) continue;
      wide.push([x, h - 0.03, z, 0.55 + r() * 0.75, r() * TAU, 0.75 + r() * 0.5, 0.3 + 0.4 * noise(x * 0.2, z * 0.2 + 9), r()]);
      if (i % 120 === 119) await rest();
    }
    this.moor.add(grass(W, close), patches(W, wide, g.meadow.clumps.material.uniforms.uPatch.value));
    await rest();
    for (let i = 0; i < 260 * more; i++) {
      const x = -26 + r() * 52, z = -22 + r() * 56, h = on(x, z), b = Math.abs(off(boards, x, z));
      if (!clear(x, z) || b < 1.6 || h < WATER + 0.08 || noise(x * 0.09 + 40, z * 0.09) < 0.52) continue;
      ferns.push([x, h - 0.03, z, r() * TAU, 0.42 + r() * 0.5, (r() - 0.5) * 0.5, 0.8 + r() * 0.4]);
    }
    if (ferns.length) this.moor.add(many(shaped(herbs.fern), scanned('fern', { leafy: true }), ferns));
    // Stones: a few you'd remember, and a lot you wouldn't.
    const big = [[-4.6, on(-4.6, 11.8) - 0.12, 11.8, 0.6, 0.62], [4.2, on(4.2, 6.6) - 0.10, 6.6, 2.2, 0.55, 0.1], [-6.8, on(-6.8, 18.4) - 0.16, 18.4, 3.9, 0.7], [-12, on(-12, 2) - 0.2, 2, 1.1, 1.0], [8.6, on(8.6, 12) - 0.2, 12, 5, 0.9]], small = [[], []];
    for (let i = 0; i < 420; i++) {
      const x = -30 + r() * 60, z = -30 + r() * 66, b = Math.abs(off(boards, x, z)), by = Math.abs(off(road, x, z));
      if (b < 0.7 || !clear(x, z) || by > 5 && r() < 0.72) continue;
      small[i % 2].push([x, on(x, z) - 0.03 - r() * 0.05, z, r() * TAU, 0.07 + 0.30 * r() ** 4 + (by < 3.6 ? 0.02 : 0), (r() - 0.5) * 0.8, 0.6 + r() * 0.5]);
    }
    const ra = scanned('land-rock-a'), rb = scanned('land-rock-b');
    this.moor.add(many(shaped(rocks.a), ra, big.slice(0, 3)), many(shaped(rocks.b), rb, big.slice(3)), many(shaped(rocks.a1), ra, small[0]), many(shaped(rocks.b1), rb, small[1].map((q) => [...q.slice(0, 4), q[4] * 0.45, ...q.slice(5)])));
    this.stones = big.map(([x, , z, , s], i) => ({ x, z, r: s * (i < 3 ? 0.62 : 1.3) }));
    await rest();

    const k = new Kit();
    hut(k, S.at);
    await rest();
    shelter(k);
    bits(k, S.at, on);
    this.moor.add(put(k, this.moor));
    await rest();
    const [kp, wires] = poles(on);
    put(kp, this.moor);
    this.moor.add(wires);
    const kd = new Kit();
    door(kd, S.at);
    this.door = put(kd, this.moor, loose);
    this.door.position.set(-(HUT.door - 0.075), 0, HUT.z1 - 0.13);
    const kb = new Kit();
    bus(kb);
    this.bus = put(kb, this.moor, loose);
    this.glare = [-1, 1].map((s) => halo(V(s * 0.9, 0.92, 4.02), 2.6, [2.2, 0.20, 0.06]));
    this.bus.add(...this.glare);
    this.busLine = new T.CatmullRomCurve3([...ROAD].slice(5).map(([x, z]) => V(x, 0, z)), false, 'centripetal');
    this.busLong = this.busLine.getLength();
    this.moor.add(halo(LAMP, 1.9, [0.62, 0.33, 0.14]), halo(GLIM, 0.9, [0.16, 0.18, 0.13]), rain(W));
    await rest();

    // The lift, and what of it moves.
    const kc = new Kit();
    cage(kc, S.at);
    put(kc, this.car);
    const part = (make_, to = this.car) => {
      const k = new Kit();
      make_(k);
      return put(k, to);
    };
    this.back = part((k) => tongs(k, 1.9, 2.05, [0.19, 0.27]));
    this.back.position.set(0, 0.02, CAGE - 0.02);
    this.front = part((k) => tongs(k, 1.9, 0.94, [0.158, 0.235]));
    this.front.position.set(0, 0.03, 0.02 - CAGE);
    this.rail = part((k) => k.cyl(0.024, 1.94, 0, 1.0, 0, C.brass, { lie: 'x', metal: 0.9, rough: 0.24 }).ball(0.034, -0.97, 1.0, 0, C.brass, { metal: 0.9, rough: 0.24 }).ball(0.034, 0.97, 1.0, 0, C.brass, { metal: 0.9, rough: 0.24 }));
    this.rail.position.z = 0.02 - CAGE;
    this.hand = part((k) => k.box(0.009, 0.138, 0.003, 0, 0, 0, 0x4a120a, { bevel: 0.001, rough: 0.3 }).box(0.005, 0.04, 0.003, 0, -0.04, 0, C.red, { bevel: 0.001 }).cyl(0.014, 0.008, 0, 0, 0, C.brass, { lie: 'z', metal: 0.9, rough: 0.25 }));
    this.hand.position.set(0, TOP - 0.294, 0.068 - CAGE);
    this.knob = part((k) => k.at(CAGE - 0.14, 1.06, 0.20 - CAGE, -Math.PI * 0.30, () => k.cyl(0.026, 0.022, 0, 0.345, 0.030, 0xffb04a, { lie: 'z', glow: 2.6, rough: 0.3, seg: 20 })));
    await rest();

    // The hole, once the scans have turned up to have their picture taken.
    await scansIn(9);
    await rest();
    this.tiles = face(renderer, tier, rocks);
    await rest();
    const at = (this.at = plan(g.calm)), U = (this.U = {
      uRoll: { value: 0 }, uBlur: { value: 0 }, uRockC: { value: this.tiles[0].texture }, uRockN: { value: this.tiles[1].texture }, uBulb: { value: BULB }, uBulbC: { value: new T.Color() }, uWallC: { value: new T.Color(1, 0.58, 0.28).multiplyScalar(5) },
      uSide: { value: new T.Color(0, 0, 0) }, uSideAt: { value: V(0, 0, -6) }, uFogC: { value: new T.Color(0.006, 0.005, 0.004) },
      uGap: { value: Array.from({ length: 7 }, () => new T.Vector4(-9, -9, 1, 0)) }, uGapHow: { value: Array.from({ length: 7 }, () => new T.Vector4(0, 0, -1, 0)) },
    });
    this.shaft = shaft(W, U);
    this.pit = new T.Group();
    this.pit.add(this.shaft);
    part(runs, this.pit);
    this.fit = [-1, 1].map((q) => {
      const k = new Kit();
      fitting(k, q);
      return put(k, this.pit);
    });
    for (let i = 0; i < 4; i++) this.fit.push(this.fit[i % 2].clone());
    this.pit.add(...this.fit);
    scene.add(this.pit);
    await rest();

    // What's in the sides of it.
    const rock = (size, body = ROCKY) => outfit(new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 }), { body, head: 'uniform sampler2D uRockC, uRockN; uniform float uSize;', uniforms: { uRockC: U.uRockC, uRockN: U.uRockN, uSize: { value: size } } });
    this.mats.rock = loose.mats.rock = rock(3.2);
    this.mats.glaze = loose.mats.glaze = make({ side: T.DoubleSide }, { body: GLAZE });
    this.rig = new T.Group();
    this.pit.add(this.rig);
    const gap = (i, s0, s1, [x, z], wide, rough = 0.5) => (U.uGap.value[i].set(s0, s1, wide, 1), U.uGapHow.value[i].set(x, 0, z, rough)), hole = (i, a, b) => (U.uGap.value[i].set(at(a) + 2.4, at(b) + 2.4, 9, 1), U.uGapHow.value[i].set(0, 1, 0, 1.6));
    this.side = [];
    const drift = (i, t, way, turn, seed, sign) => {
      const s = at(t);
      gap(i, s - 0.1, s + 2.25, way, 1.05, 0.12);
      const k = new Kit();
      k.at(0, -s - 2.25, 0, turn, () => {
        gallery(k, -1.62, 13, seed);
        for (const q of [-1, 1]) k.box(0.24, 2.5, 0.30, q * 1.12, -0.1, -1.70, 0x7a6148, { skin: 'wood', rough: 0.8 });
        k.box(2.7, 0.26, 0.30, 0, 2.20, -1.70, 0x7a6148, { skin: 'wood', rough: 0.8 }).box(2.6, 0.16, 0.5, 0, -0.18, -1.74, 0x5a4630, { skin: 'wood', rough: 0.85 });
        if (sign) k.panel(1.15, 0.356, 0, 2.33, -1.545, 0xffffff, { mat: 'sign', uvs: S.at.coal, rough: 0.3 });
      });
      put(k, this.rig);
      const p = V(0.35, 1.65, -5.02).applyAxisAngle(V(0, 1, 0), turn);
      this.side.push({ s: s + 2.25, p, c: new T.Color(1, 0.60, 0.28), w: 9 });
    };
    drift(0, 12.6, [0, -1], 0, 3, true);
    await rest();
    drift(1, 14.2, [1, 0], -Math.PI / 2, 8);
    drift(2, 15.8, [0, -1], 0, 14);
    await rest();
    const low = at(20.2) + 4.55, ks = new Kit();
    gap(3, low - 4.5, low + 0.25, [0, -1], 1.42, 0.05);
    ks.at(0, -low, 0, 0, () => {
      station(ks, S.at);
      for (const q of [-1, 1]) ks.box(0.3, 5.2, 0.34, q * 1.52, -0.45, -1.72, 0x6f6a60, { skin: 3, rough: 0.8 });
      ks.box(3.4, 0.4, 0.36, 0, 4.42, -1.72, 0x6f6a60, { skin: 3, rough: 0.8 }).box(3.4, 0.3, 0.36, 0, -0.55, -1.72, 0x6f6a60, { skin: 3, rough: 0.8 });
    });
    put(ks, this.rig);
    this.side.push({ s: low, p: V(0, 3.9, -6.1), c: new T.Color(1, 0.80, 0.55), w: 34 });
    await rest();
    // Other people's roots, and a wheel off something.
    const kr = new Kit(), r2 = rng(6);
    for (let i = 0; i < 34; i++) {
      const a = r2() * TAU, y = -2.0 - r2() * 2.6, x = Math.cos(a), z = Math.sin(a), q = 1.95, tw = (r2() - 0.5) * 1.6, l = 0.5 + r2() * 0.9;
      kr.add(root([[x * q, y + 0.2, z * q], [x * 1.62, y, z * 1.62], [x * 1.5 - z * tw * 0.3, y - l * 0.4, z * 1.5 + x * tw * 0.3], [x * 1.56 - z * tw * 0.6, y - l * 0.8, z * 1.56 + x * tw * 0.6], [x * 1.9 - z * tw, y - l, z * 1.9 + x * tw]], 0.012 + 0.06 * r2() ** 2, 0.003, { seg: 7, along: 16, seed: i }), 0, 0, 0, 0x5a4636, { skin: 'wood', rough: 0.75 });
    }
    kr.at(0.55, -4.1, -1.60, [0.2, 0.25, 0], () => {
      kr.ring(0.33, 0.016, 0, 0, 0, C.rubber, { seg: 40 }).ring(0.31, 0.009, 0, 0, 0, C.rust, { seg: 40, metal: 0.6 });
      for (let i = 0; i < 18; i++) kr.bar([0, 0, 0.02 * (i % 2 ? 1 : -1)], [Math.cos(i * TAU / 18) * 0.31, Math.sin(i * TAU / 18) * 0.31, 0], 0.0016, C.rust, { metal: 0.6, rough: 0.6, seg: 4 });
    });
    // The brick the hut stands on goes down a little way, and then gives up.
    for (const [w, d, x, z] of [[3.5, 0.22, 0, -1.64], [0.22, 3.1, -1.64, 0], [0.22, 3.1, 1.64, 0], [3.5, 0.22, 0, 1.36]]) kr.box(w, 2.2, d, x, -2.25, z, 0xffffff, { mat: 'brick', bevel: 0.006 });
    put(kr, this.rig);
    await rest();
    hole(4, ...RIDE.fossil);
    hole(5, ...RIDE.roots);
    hole(6, ...RIDE.spares);
    this.sights = [];
    for (const [make_, when] of [[fossil, RIDE.fossil], [undersides, RIDE.roots], [merchant, RIDE.spares]]) {
      this.sights.push(Object.assign(make_(W, loose.mats, rock, S.at), { when }));
      await rest();
    }

    // The bottom of it: brick, a door, and the clock room.
    const kw = new Kit(), bk = { mat: 'brick', bevel: 0.006 };
    for (const [w, d, x, z] of [[0.24, 3.4, -1.62, 0], [0.24, 3.4, 1.62, 0], [3.0, 0.24, 0, 1.55]]) kw.box(w, 9.6, d, x, -0.4, z, 0xffffff, bk);
    kw.box(0.78, 9.6, 0.34, -1.14, -0.4, -1.60, 0xffffff, bk).box(0.78, 9.6, 0.34, 1.14, -0.4, -1.60, 0xffffff, bk).box(1.5, 6.95, 0.34, 0, 2.25, -1.60, 0xffffff, bk).box(1.9, 0.18, 0.40, 0, 2.18, -1.60, 0x77736a, { skin: 3, rough: 0.9 }).box(3, 0.4, 0.5, 0, -0.42, -1.45, 0x5a564e, { skin: 3, rough: 0.9 });
    kw.panel(1.05, 0.24, 0, 2.52, -1.42, 0xffffff, { mat: 'sign', uvs: S.at.clock, rough: 0.3 });
    kw.ball(0.07, 1.36, 2.5, -0.9, 0xffc98c, { glow: 6, seg: 12 }).box(0.07, 0.2, 0.2, 1.46, 2.4, -0.9, C.iron, { metal: 0.5 });
    this.well = put(kw, scene, loose);
    this.well.visible = false;
    await rest();

    // Lights, of which there are always as many.
    this.dome_ = new T.HemisphereLight(0x9aa4b4, 0x4a3828, 0.22);
    this.sun = new T.DirectionalLight(new T.Color(1, 0.36, 0.13), 0.75);
    this.sun.position.copy(SUN).multiplyScalar(50);
    this.lamps = [new T.PointLight(new T.Color(1, 0.56, 0.25), 15, 16, 2), new T.PointLight(new T.Color(0.88, 1, 0.72), 4, 9, 2), new T.PointLight(new T.Color(1, 0.66, 0.36), 9, 14, 2)];
    this.lamps[0].position.copy(LAMP);
    this.lamps[1].position.copy(GLIM).add(V(0, -0.06, 0));
    this.lamps[2].position.copy(BULB);
    scene.add(this.dome_, this.sun, ...this.lamps);

    // A picture of the sky, to shine in things.
    this.air();
    const s = new T.Scene(), d = dome();
    s.add(d);
    const cube = new T.WebGLCubeRenderTarget(g.surround.size, { type: T.HalfFloatType }), gen = new T.PMREMGenerator(renderer);
    new T.CubeCamera(0.1, 9000, cube).update(renderer, s);
    this.shine = gen.fromCubemap(cube.texture); // (left to itself, the renderer makes one of these and never lets go of it)
    for (const o of [cube, gen, d.geometry, d.material]) o.dispose();
    scene.environment = this.shine.texture;
    this.calmly();
    await rest();
    await this.warm(rest);
    this.built = true;
  }

  /** The haze belongs to whoever's drawing, so it's put back after. */
  air() {
    AIR.uHzLow.value.setRGB(0.088, 0.070, 0.058);
    AIR.uHzHigh.value.setRGB(0.118, 0.104, 0.102);
    AIR.uHzGlow.value.setRGB(0.34, 0.115, 0.040);
    AIR.uHzDir.value.copy(SUN);
  }

  calmly() {
    AIR.uHzDir.value.set(0, 0.05, -1).normalize();
  }

  /** Have every shader ready, and every texture up, before anybody sees any of it. */
  async warm(rest) {
    const g = this.game, r = g.renderer, rt = new T.WebGLRenderTarget(64, 36, { type: T.HalfFloatType }), show = [this.moor, this.pit, this.well], look = this.cam.clone();
    look.aspect = 16 / 9;
    look.position.set(0, EYE, 0);
    look.updateProjectionMatrix();
    look.updateMatrixWorld();
    const sets = [[this.scene, look], ...this.sights.map((s) => [s.scene, s.layer(0.5, look).camera])], quick = r.extensions.has('KHR_parallel_shader_compile');
    const all = (fn) => {
      const on = show.map((o) => o.visible);
      show.forEach((o) => (o.visible = true));
      const v = fn();
      show.forEach((o, i) => (o.visible = on[i]));
      return v;
    };
    try {
      for (const [scene, cam] of sets) {
        const p = all(() => (quick ? r.compileAsync(scene, cam) : r.compile(scene, cam)));
        if (quick) await p;
        await rest();
      }
      // Once round for real, very small, so that everything's been handed over.
      for (const [scene, cam] of sets) {
        const loose = [], was = r.getRenderTarget();
        scene.traverse((o) => {
          if (o.frustumCulled) loose.push(o);
          o.frustumCulled = false;
        });
        r.setRenderTarget(rt);
        all(() => r.render(scene, cam));
        r.setRenderTarget(was);
        for (const o of loose) o.frustumCulled = true;
        await rest();
      }
    } finally {
      rt.dispose(); // `rest` throws if nobody wants it any more
    }
  }

  // ------------------------------------------------------------ going

  /** Through the title and out into the weather. If it isn't up yet, wait a bit; if it won't be, never mind. */
  go(patience = 8) {
    const g = this.game;
    if (this.built) this.start();
    else if (patience > 0) {
      this.make();
      g.wait(0.25, () => g.phase === 'entering' && this.go(patience - 0.25));
    } else {
      this.end();
      g.clockRoom();
    }
  }

  start() {
    const g = this.game, old = g.worlds.length > 0;
    Object.assign(this, { on: true, been: true, t: 0, stage: 'moor', open: 0, opened: 0, shut: 0, unfold: 0, bump: 0, passed: -1, home: g.frame, turn: 0, sung: false, leaving: false, v: 0, foot: V(0, 0, 0) });
    g.phase = 'down';
    g.fadeTo = 1;
    [g.x, g.y, g.z] = [START.x, 0, START.z];
    [g.yaw, g.pitch, g.bob, g.vx, g.vz] = [START.yaw, -0.02, 0, 0, 0];
    this.moor.visible = true;
    this.pit.visible = this.well.visible = false;
    this.pose(0);
    // There's one way out of all this, and it's always there.
    const b = (this.button = document.createElement('button'));
    b.id = 'stairs';
    b.type = 'button';
    b.innerHTML = '<kbd>X</kbd><span>Take the stairs</span>';
    b.classList.toggle('on', old);
    b.addEventListener('click', () => this.stairs());
    document.querySelector('.app').append(b);
    document.body.classList.add('arriving');
    g.ui.title('Nowhere much', old ? 'You know the way. Or there’s the stairs.' : 'You’ve been told to ask at the hut.');
    this.help = 10;
    this.noise();
  }

  /** Rain, wind, and a bus. */
  noise() {
    const S = this.game.sound;
    if (!S.ctx) return;
    this.rain ??= S.loop(S.white, 'bandpass', 3100, 0.35);
    S.level(this.rain.g, 0.050, 1);
    S.level(S.hum, 0, 1);
    S.level(S.air.g, 0.03, 1);
    S.level(S.wind.g, 0.10, 1.5);
  }

  things() {
    const g = this.game;
    if (this.stage !== 'moor') return [];
    const list = [
      { p: V(STOP[0], 1.42, STOP[1]), r: 2.3, say: 'Look: the timetable', act: () => g.show(...NOTES.timetable) },
      { p: V(SIGN[0], 0.95, SIGN[1]), r: 2.6, say: 'Look: the sign', act: () => g.show(...NOTES.nothing) },
      { p: V(GAUGE[0], 0.85, GAUGE[1]), r: 2.2, say: 'Look: the rain gauge', act: () => g.show(...NOTES.gauge) },
    ];
    if (!this.opened) list.push({ p: V(0, 1.2, HUT.z1), r: 2.5, say: 'Open the staff door', act: () => {
      this.opened = 1;
      g.sound.clang(300, 0.05, 0, 0.3);
      g.sound.puff({ f: 420, to: 260, q: 5, a: 0.2, d: 0.5, g: 0.09 });
    } });
    if (this.inside) list.push({ p: V(0.84, 1.40, -0.80), r: 2.2, say: 'Press the button', act: () => this.press() });
    return list;
  }

  /** Whatever's in front of you. */
  reach() {
    const e = this.cam.position, f = V(0, 0, -1).applyQuaternion(this.cam.quaternion);
    let best = null, score = 0;
    for (const h of this.things()) {
      const d = h.p.clone().sub(e), l = d.length(), c = d.dot(f) / l, s = (c - 0.72) * (1.6 - l / (h.r + 0.9));
      if (l <= h.r + 0.4 && c > 0.72 && s > score) [score, best] = [s, h];
    }
    return best;
  }

  use() {
    if (this.leaving) return;
    const g = this.game, h = this.reach();
    if (h) h.act();
    else if (g.note) g.closeNote();
  }

  press() {
    const g = this.game, S = g.sound;
    this.stage = 'lift';
    this.t = 0;
    g.closeNote();
    S.tick(1.4);
    S.ding();
    S.clang(240, 0.05, 0.5, 0.4);
    this.lines = [...LIFT];
  }

  /** The other way down. */
  stairs() {
    const g = this.game;
    if (this.leaving || !this.on) return;
    this.leaving = true;
    g.fadeTo = 0;
    g.lines = [];
    g.sound.step('tile');
    g.wait(0.8, () => {
      if (!this.on) return;
      this.end();
      g.fade = 0;
      g.clockRoom();
      g.wait(0.7, () => g.phase === 'shift' && g.shift.is('clock') && g.show(...NOTES.stairs));
    });
  }

  // ------------------------------------------------------------ every frame

  update(dt, input) {
    const g = this.game;
    this.t += dt;
    g.idle = Math.abs(input.look[0]) + Math.abs(input.look[1]) > 1e-4 ? 0 : g.idle + dt;
    g.yaw -= input.look[0];
    g.pitch = clamp(g.pitch - input.look[1], -1.45, 1.45);
    g.speak(dt);
    if (!this.leaving) this.walk(dt, input);
    if (this.stage === 'moor') this.outside(dt);
    else if (this.stage === 'lift') this.ride(dt);
    else if (this.stage === 'roof') this.drop(dt);
    else this.arrive(dt);
    if (this.on) this.words(dt);
    g.ui.update(dt);
  }

  /** How everything that moves is standing. */
  pose(dt) {
    const w = 0.95;
    this.open = near(this.open, this.opened, dt, 2.4);
    this.door.rotation.y = this.open * 1.72;
    this.shut = clamp(this.shut + (this.stage === 'moor' ? -1 : 1) * dt / 1.1);
    const a = 0.13 + 0.87 * smooth(0, 1, this.shut), b = 1 - 0.87 * smooth(0, 1, this.unfold);
    this.back.scale.x = a;
    this.back.position.x = -w * (1 - a);
    this.front.scale.x = this.rail.scale.x = b;
    this.front.position.x = this.rail.position.x = -w * (1 - b);
    this.knob.visible = this.stage === 'moor' || this.t % 1.2 < 0.7;
  }

  outside(dt) {
    const g = this.game, S = g.sound, go = 14 + this.t * 5 + Math.min(this.t, 9) ** 2 * 0.55, at = Math.min(this.busLong - 5, go), p = this.busLine.getPointAt(at / this.busLong), d = this.busLine.getTangentAt(at / this.busLong);
    this.bus.position.set(p.x, lay(p.x, p.z).h, p.z);
    this.bus.rotation.y = Math.atan2(-d.x, -d.z);
    this.bus.visible = go < this.busLong - 5;
    this.bus.updateMatrixWorld();
    const tail = V(0, 0.92, 4.05).applyMatrix4(this.bus.matrixWorld);
    this.W.u.uGlow.value[2].set(tail.x, this.bus.visible ? tail.y : -50, tail.z, 0.35);
    this.inside = inCar(g.x, g.z);
    if (S.ctx) {
      if (!this.rain) this.noise();
      S.pitch(1.6 + Math.min(1.2, this.t * 0.1));
      S.level(S.motor, 0.05 * Math.exp(-this.t * 0.16), 0.3);
      S.level(this.rain.g, this.inside ? 0.016 : Math.abs(g.x - SHELTER.x) < 1.7 && g.z > 24.5 ? 0.065 : 0.045, 0.5);
      if (Math.random() < dt * 1.6) S.tone({ f: 900 + Math.random() * 1500, to: 500, d: 0.04, g: 0.010, wet: 0.05 });
    }
    this.lights(0);
    this.pose(dt);
    this.see();
  }

  /** The three lamps there are ever any of, and where they are just now. */
  lights(roll) {
    const [a, b, c] = this.lamps, u = this.U, t = this.t, riding = this.stage === 'lift', last = riding ? 1 - smooth(RIDE.dark - 1.4, RIDE.dark + 0.2, t) : 1;
    if (roll < 5) {
      a.color.setRGB(1, 0.56, 0.25);
      a.intensity = 15;
      a.position.set(LAMP.x, LAMP.y + roll, LAMP.z);
      b.color.setRGB(0.88, 1, 0.72);
      b.intensity = 4;
      b.position.set(GLIM.x, GLIM.y - 0.06 + roll, GLIM.z);
      u.uSide.value.setRGB(0, 0, 0);
    } else {
      const k = Math.max(0, Math.round((roll - 1.2 - 4) / SPACE)), by = (q) => Math.abs(roll - q.s), best = this.side.reduce((m, q) => (by(q) < by(m) ? q : m)), f = smooth(7, 4.5, by(best));
      a.color.setRGB(1, 0.58, 0.28);
      a.intensity = 5 * last;
      a.position.set((k % 2 ? 1 : -1) * 1.2, roll - (k * SPACE + 4) - 0.13, -0.72);
      b.position.set(best.p.x, best.p.y + roll - best.s, best.p.z);
      b.color.copy(best.c);
      b.intensity = best.w * f;
      u.uSideAt.value.copy(b.position);
      u.uSide.value.copy(best.c).multiplyScalar(best.w * f * 0.4);
    }
    // The bulb's as old as the lift is.
    c.intensity = 9 * (riding ? t < RIDE.dark - 2.6 ? 1 - 0.10 * smooth(0.90, 1, Math.sin(t * 1.9) * Math.sin(t * 5.3)) : 1 - smooth(RIDE.dark - 2.6, RIDE.dark + 0.3, t) : 1);
    u.uBulbC.value.copy(c.color).multiplyScalar(c.intensity);
    u.uWallC.value.setRGB(1, 0.58, 0.28).multiplyScalar(5 * last);
    this.glow(c.intensity / 9);
  }

  /** What glows in the lift goes down with the light that comes from it. */
  glow(k) {
    AIR.uLamps.value = k;
  }

  ride(dt) {
    const g = this.game, S = g.sound, t = this.t, roll = this.at(t), v = (this.at(t + 0.05) - roll) / 0.05, u = this.U, quiet = smooth(RIDE.dark - 0.8, RIDE.dark, t);
    this.v = v;
    u.uRoll.value = roll;
    u.uBlur.value = Math.max(0, v - 4) * 0.016;
    this.moor.position.y = roll;
    this.moor.visible = roll < 6;
    this.pit.visible = true;
    this.rig.position.y = roll;
    this.rig.visible = t < RIDE.platform[1] + 3;
    const k0 = Math.floor((roll - 4) / SPACE);
    this.fit.forEach((f, i) => {
      // The odd ones have their lamp on the other side, so they take turns.
      const odd = i % 2, k = (Math.floor((k0 - 1 - odd) / 2) + (i >> 1)) * 2 + odd;
      f.visible = k >= 0;
      f.position.y = roll - (k * SPACE + 4);
      f.scale.y = 1 + v * 0.035;
    });
    if (k0 !== this.passed) {
      this.passed = k0;
      if (t > 3) {
        this.bump = Math.min(1, v / 12);
        S.tone({ f: 74, to: 48, d: 0.10, g: 0.10 * (1 - quiet) + 0.001, wet: 0.3 });
        S.puff({ f: 480, to: 220, q: 1.2, d: 0.09, g: 0.05 * (0.4 + v / 18) * (1 - quiet) + 0.001, wet: 0.3 });
      }
    }
    if (S.ctx) {
      if (this.rain) S.level(this.rain.g, 0.016 * (1 - smooth(0.5, 5, roll)), 0.4);
      S.pitch(0.4 + v * 0.10);
      S.level(S.motor, t < 1.6 ? 0.02 : (0.045 + v * 0.0022) * (1 - quiet), 0.3);
      S.level(S.wind.g, (0.03 + v * 0.013) * (1 - quiet), 0.3);
      S.level(S.air.g, 0.05 * (1 - quiet), 0.4);
      S.level(S.quake.g, 0.22 * smooth(6, 18, v) * (1 - quiet), 0.4);
    }
    while (this.lines.length && this.lines[0][0] <= t) g.lines = [{ who: 'lift', text: this.lines.shift()[1] }];
    const n = Math.max(0, FLOORS.findIndex((q) => q[0] > t) - 1), [t0, a] = FLOORS[n], [t1, b] = FLOORS[n + 1];
    this.hand.rotation.z = Math.PI / 2 - mix(a, b, smooth(t0, t1, t)) * Math.PI / 6 + (g.calm ? 0 : Math.sin(t * 31) * 0.003 * v);
    // Out of doors stays out of doors.
    const under = smooth(0.5, 6, roll);
    this.scene.environmentIntensity = mix(1, 0.10, under) * (1 - quiet * 0.9);
    this.dome_.intensity = mix(0.22, 0.03, under) * (1 - quiet);
    this.sun.intensity = 0.75 * (1 - smooth(0.3, 2.2, roll));
    this.lights(roll);
    this.pose(dt);
    // You were looking at the button. There's more to see out of the front.
    if (t > 2 && g.idle > 1.5 && !g.calm) {
      const q = 1 - Math.exp(-dt * 1.1);
      g.yaw -= Math.atan2(Math.sin(g.yaw), Math.cos(g.yaw)) * q;
      g.pitch -= g.pitch * q;
    }
    this.see();
    // Have the yard ready on the other side of the ceiling.
    if (t > RIDE.dark + 0.2) {
      this.hang(this.height());
      if (!this.early) g.fresh = this.early = true;
      g.look(3);
    }
    if (t >= RIDE.roof) this.reveal();
  }

  // ------------------------------------------------------------ the roof

  /** From the roof to the gallery, in metres. */
  height() {
    return (612 - PY - this.home.o[1] / U) * U;
  }

  /** The lift's this far above the clock room. */
  hang(h) {
    const g = this.game, [x, z] = out(place('clock').th, WELL.u, WELL.v);
    this.high = h;
    if (h < 3000) {
      g.frame = this.home;
      this.foot.set(x, h, z);
      g.hall.matrixAutoUpdate = true;
      g.hall.matrix.identity();
      g.hall.matrixWorldNeedsUpdate = g.hall.visible = true;
    } else {
      g.frame = new Frame(this.home.out(V(x, h, z)));
      this.foot.set(0, 0, 0);
      g.hall.visible = h < 90e3;
      if (g.hall.visible) g.frame.hold(g.hall, this.home);
    }
    this.eye();
  }

  /** The game's own eyes go where yours are. */
  eye() {
    const c = this.game.camera, m = this.cam, s = Math.sin(this.turn), k = Math.cos(this.turn), p = m.position;
    c.position.set(this.foot.x + p.x * k + p.z * s, this.foot.y + p.y, this.foot.z - p.x * s + p.z * k);
    c.rotation.set(m.rotation.x, m.rotation.y + this.turn, m.rotation.z, 'YXZ');
    c.fov = m.fov;
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
  }

  reveal() {
    const g = this.game, S = g.sound;
    this.stage = 'roof';
    this.t = 0;
    this.sung = true;
    this.high = this.height();
    this.moor.visible = this.pit.visible = false;
    AIR.uLamps.value = 1;
    this.calmly();
    this.yard(0);
    S.tune('reveal');
    S.level(S.hum, 0.20, 1.5);
    if (!S.ctx) return;
    S.level(S.air.g, 0.20, 1.5);
    S.level(S.quake.g, 0, 1);
    S.puff({ from: S.brown, type: 'lowpass', f: 90, to: 1100, a: 0.5, d: 3.5, g: 0.9, wet: 1.2 });
  }

  /** Everything the yard needs doing to it while you're not in it yet. */
  yard(dt) {
    const g = this.game;
    g.world(dt);
    g.gallery.update(dt, g.time);
    g.look();
    g.yard.update(dt, g.yardCam);
    g.people(dt);
    g.creatures(dt);
    g.light(dt);
  }

  drop(dt) {
    const g = this.game, S = g.sound, t = this.t, h = this.high, k = mix(0.62, 1.12, smooth(3e3, 3e4, h)) * smooth(-0.6, 3.2, t), v = Math.min(Math.max(k * (h + 3), 3.4), 0.12 + 2.1 * Math.sqrt(h) + (h > 9 ? 1e9 : 0));
    this.v = 0;
    // It comes round to face the clock room as it gets there, and you get the whole gallery on the way.
    const l = Math.log(1 + h);
    this.turn = place('clock').th * smooth(9.5, 6.2, l) - (g.calm ? 0 : 0.75 * smooth(8, 6.6, l) * smooth(2.5, 4.6, l));
    this.see();
    this.hang(Math.max(0, h - v * dt));
    const d = this.high, dark = smooth(10.5, 7, d), lit = (1 - dark) * smooth(0, 2, t);
    this.well.visible = d < 4000;
    this.well.position.y = -d;
    this.yard(dt);
    g.nearHaze = 1 - smooth(300, 9000, d);
    // What light there is comes in at the sides, off the whole of it.
    this.scene.environment = g.scene.environment;
    this.scene.environmentIntensity = 0.75 * lit + 0.05;
    this.dome_.color.set(0xa4b6c0);
    this.dome_.groundColor.setRGB(0.50, 0.32, 0.20);
    this.dome_.intensity = 0.30 * lit;
    this.sun.color.setRGB(1, 0.78, 0.55);
    this.sun.position.set(0.35, 0.35, -0.86);
    this.sun.intensity = 0.55 * lit;
    const [a, b, c] = this.lamps;
    a.color.setRGB(1, 0.60, 0.30);
    a.intensity = 7 * dark;
    a.position.set(1.22, 2.5 - d, -0.9);
    b.intensity = 0;
    c.intensity = 7 * smooth(1.2, 4, t);
    this.hand.rotation.z = -Math.PI / 2;
    if (S.ctx) {
      const quick = Math.log10(1 + v);
      S.pitch(quick);
      S.level(S.motor, 0.022, 0.5);
      S.level(S.wind.g, 0.03 + quick * 0.018, 0.5);
    }
    if (t > 5.2 && !this.named) {
      this.named = true;
      g.ui.title('The yard', 'Everything’s full size.');
    }
    if (d < 1500 && !this.told) {
      this.told = true;
      g.lines = [{ who: 'lift', text: LIFT_LAST }];
    }
    this.pose(dt);
    // If you've nothing better to look at, look at that.
    if (g.idle > 1.2 && !g.calm && d > 40) {
      const q = 1 - Math.exp(-dt * 0.8);
      const to = d < 900 ? (this.cam.aspect < 1 ? -0.42 : -0.05) : 0.02;
      g.yaw += Math.atan2(Math.sin(to - g.yaw), Math.cos(to - g.yaw)) * q;
      g.pitch += ((d > 2e5 ? -0.34 : d > 1500 ? -0.30 : -0.20) - g.pitch) * q;
    }
    if (d > 0.004) return;
    this.stage = 'door';
    this.t = 0;
    this.from = { x: g.x, z: g.z, yaw: g.yaw, pitch: g.pitch };
    this.bump = 1;
    S.ding();
    S.clang(190, 0.10, 0.05, 0.6);
    if (S.ctx) {
      S.level(S.motor, 0, 0.4);
      S.level(S.wind.g, 0.02, 0.6);
    }
  }

  /** The gate folds up, and you're where you'd have been all along. */
  arrive(dt) {
    const g = this.game, t = this.t, a = this.from, turn = Math.atan2(Math.sin(-0.12 - a.yaw), Math.cos(-0.12 - a.yaw)), e = smooth(0.1, 2.2, t);
    this.unfold = clamp((t - 0.35) / 1.1);
    if (t > 0.35 && !this.rattled) {
      this.rattled = true;
      for (let i = 0; i < 3; i++) g.sound.tick(0.7);
      g.sound.clang(420, 0.05, 1.0, 0.4);
    }
    // Face the way out before walking into it.
    g.x = mix(mix(a.x, 0, smooth(0.8, 2.2, t)), 0.9 - WELL.u, smooth(2.7, 4.3, t));
    g.z = mix(a.z, 9.6 - WELL.v, smooth(1.4, 4.3, t));
    g.yaw = a.yaw + turn * e;
    g.pitch = mix(a.pitch, 0, e);
    g.bob += dt * 6.2 * smooth(1.4, 1.9, t) * smooth(4.4, 3.9, t);
    this.pose(dt);
    this.see();
    this.hang(0);
    this.yard(dt);
    this.lamps[0].position.set(1.22, 2.5, -0.9);
    if (t < 4.35) return;
    this.end();
    g.clockRoom();
  }

  /** The back wall of the clock room's in the way, so it starts being drawn just past it. */
  cut(c) {
    const th = place('clock').th, [x, z] = out(th, 0, 11.9), n = V(-Math.sin(th), 0, -Math.cos(th)), p = V(x, 0, z);
    c.updateProjectionMatrix();
    if (c.position.clone().sub(p).dot(n) > -0.02) return;
    const q = n.transformDirection(c.matrixWorldInverse), w = new T.Vector4(q.x, q.y, q.z, -q.dot(p.applyMatrix4(c.matrixWorldInverse))), m = c.projectionMatrix.elements;
    w.multiplyScalar(2 / w.dot(new T.Vector4((Math.sign(w.x) + m[8]) / m[0], (Math.sign(w.y) + m[9]) / m[5], -1, (1 + m[10]) / m[14])));
    [m[2], m[6], m[10], m[14]] = [w.x, w.y, w.z + 1, w.w];
  }

  // ------------------------------------------------------------ on foot

  free(x, z) {
    const car = inCar(x, z);
    if (this.stage !== 'moor') return car;
    if (car || (Math.abs(x) < 0.60 && z >= 0.78 && z < 1.4) || (Math.abs(x) < 1.22 && z > 1.36 && z < 2.14)) return true;
    if (Math.abs(x) < 0.26 && z > 2.1 && z < 3.0) return this.open > 0.55;
    if (box(x, z, -HUT.x, HUT.x, HUT.z0, HUT.z1) < 0.26) return false;
    const { x: sx, z: sz, w, d } = SHELTER, l = Math.abs(x - sx), f = z - sz;
    if (Math.abs(l - w / 2) < 0.22 && f > -d / 2 - 0.1 && f < d / 2 + 0.2) return false;
    if (l < w / 2 + 0.2 && f > d / 2 - 0.66 && f < d / 2 + 0.25) return false;
    if (Math.hypot(x - SIGN[0], (z - SIGN[1]) * 1.6) < 0.62 || Math.hypot(x - STOP[0], z - STOP[1]) < 0.32 || Math.hypot(x - GAUGE[0], z - GAUGE[1]) < 0.34) return false;
    return !this.stones.some((s) => Math.hypot(x - s.x, z - s.z) < s.r + 0.25) && Math.hypot(x, z - 13) < 30;
  }

  walk(dt, input) {
    const g = this.game, [f, r] = this.stage === 'door' ? [0, 0] : input.move, sp = (input.run ? 5.8 : 3.6) * (this.stage === 'moor' && !this.inside ? 1 : 0.55), s = Math.sin(g.yaw), c = Math.cos(g.yaw);
    g.vx = near(g.vx, (-s * f + c * r) * sp, dt, 10);
    g.vz = near(g.vz, (-c * f - s * r) * sp, dt, 10);
    const was = [g.x, g.z], n = Math.max(1, Math.ceil(Math.hypot(g.vx, g.vz) * dt / 0.08));
    for (let i = 0; i < n; i++) {
      const x = g.x + g.vx * dt / n, z = g.z + g.vz * dt / n;
      if (this.free(x, z)) [g.x, g.z] = [x, z];
      else if (this.free(x, g.z)) g.x = x;
      else if (this.free(g.x, z)) g.z = z;
    }
    const d = Math.hypot(g.x - was[0], g.z - was[1]), old = g.bob, dry = this.stage !== 'moor' || box(g.x, g.z, -HUT.x, HUT.x, HUT.z0, HUT.z1 + 0.5) < 0.01, wood = dry || Math.abs(off(boards, g.x, g.z)) < 0.55;
    g.bob += d * (input.run ? 2.0 : 2.4);
    if (Math.floor(g.bob / Math.PI) !== Math.floor(old / Math.PI)) {
      if (wood) g.sound.step('deck', 0.7);
      else {
        g.sound.puff({ f: 900, to: 380, q: 0.7, a: 0.02, d: 0.13, g: 0.07, wet: 0.04 });
        g.sound.step('grass', 1.4);
      }
    }
    g.y = near(g.y, dry ? 0 : wood ? -0.03 : Math.max(lay(g.x, g.z).h, WATER - 0.12), dt, 11);
    if (this.stage === 'moor' && Math.hypot(g.x, g.z - 13) > 29 && !g.note) g.show(...NOTES.moor);
  }

  see() {
    const g = this.game, c = this.cam, t = g.time, v = this.stage === 'lift' ? this.v : 0;
    let fov = 68;
    c.aspect = g.camera.aspect;
    if (c.aspect < 1.1) fov = 2 * Math.atan(Math.tan(fov * Math.PI / 360) * Math.min(1.42, 1.1 / c.aspect)) * 180 / Math.PI;
    c.fov = fov;
    this.bump = near(this.bump, 0, 1 / 60, 6);
    const q = g.calm ? 0 : v * 0.00016 + this.bump * 0.0035;
    c.position.set(g.x + Math.sin(t * 43) * q, g.y + EYE + Math.abs(Math.sin(g.bob)) * 0.04 * (g.calm ? 0 : 1) + Math.sin(t * 51) * q, g.z + Math.sin(t * 39) * q);
    c.rotation.set(g.pitch, g.yaw, g.calm ? 0 : Math.sin(t * 1.3) * 0.0016 * Math.min(1, v), 'YXZ');
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
  }

  words(dt) {
    const g = this.game, ui = g.ui, moor = this.stage === 'moor', h = this.leaving ? null : this.reach();
    if (g.note) {
      g.noteFor -= dt;
      if (g.noteFor <= 0 || Math.hypot(g.x - g.note.x, g.z - g.note.z) > 1.6) g.closeNote();
    }
    ui.prompt('E', h ? h.say : '');
    document.body.classList.toggle('aim', !!h);
    this.help -= dt;
    ui.set('help', moor && this.help > 0 && this.t > 1 && !h ? (g.touch ? 'Drag on the left to walk, on the right to look' : 'W A S D to walk, the mouse to look') : '');
    ui.next(moor ? 'Get to work' : this.stage === 'door' ? 'Clock on' : 'Going down', moor && !this.inside ? g.bearing(V(0, 0, 0)) : '');
    ui.set('dial', this.stage === 'lift' && this.t > 1.8 ? `${far(deep(this.t))} down` : this.stage === 'roof' ? `${far(this.high)} to go` : '');
    if (!moor || this.t > 7) this.button.classList.add('on');
  }

  // ------------------------------------------------------------ what it looks like

  layers() {
    const g = this.game, lift = this.stage === 'lift', open = this.stage === 'moor' || (lift && this.moor.visible), own = { scene: this.scene, camera: this.cam, before: () => {
      if (open) this.air();
      else if (lift) {
        AIR.uHzLow.value.setRGB(0.004, 0.0035, 0.003);
        AIR.uHzHigh.value.setRGB(0.004, 0.0035, 0.003);
        AIR.uHzGlow.value.setRGB(0, 0, 0);
      }
      AIR.uHzD.value = open ? 0.0042 : 0;
    } };
    if (this.stage === 'moor') return [own];
    if (lift) {
      const s = this.sights.find(({ when: [a, b] }) => this.t > a - 0.7 && this.t < b + 1.4);
      return s ? [s.layer((this.t - s.when[0] + 0.7) / (s.when[1] - s.when[0] + 2.1), this.cam), own] : [own];
    }
    if (this.stage === 'door') this.cut(g.camera);
    const tint = ['uHzLow', 'uHzHigh', 'uHzGlow'].map((k) => [k, AIR[k].value.clone()]), all = g.behind();
    const first = all[0].before;
    all[0].before = () => {
      for (const [k, v] of tint) AIR[k].value.copy(v);
      first();
    };
    return [...(this.high < 90e3 ? all : all.slice(0, -1)), own];
  }

  /** How far your eyes adjust to it. */
  get used() {
    return this.stage === 'moor' ? 0.35 : this.stage === 'lift' ? mix(0.35, 0.42, smooth(0, 8, this.t)) * (1 - smooth(RIDE.dark - 2, RIDE.dark, this.t)) : 0.5 * smooth(1, 9, this.t);
  }

  // ------------------------------------------------------------ and then there isn't one

  /** Over. Put everything back, and get rid of the evidence when nobody's looking. */
  end() {
    if (this.on) {
      const g = this.game, S = g.sound;
      this.on = false;
      g.frame = this.home;
      g.hall.matrixAutoUpdate = true;
      g.hall.matrix.identity();
      g.hall.matrixWorldNeedsUpdate = g.hall.visible = true;
      g.camera.updateProjectionMatrix();
      g.surround.stale();
      g.lines = [];
      g.line = null;
      if (S.ctx) S.quiet();
      g.closeNote();
      for (const id of ['dial', 'help']) g.ui.set(id, '');
      g.ui.caption('', '');
      g.ui.prompt('', '');
      this.button.remove();
      document.body.classList.remove('arriving');
      this.calmly();
      AIR.uLamps.value = 1;
      if (S.ctx) for (const [n, v, s] of [[S.hum, 0.16, 2], [S.air.g, 0.16, 2], [S.motor, 0, 0.4], [S.wind.g, 0, 0.6], [S.quake.g, 0, 0.4]]) S.level(n, v, s);
    }
    this.clear();
  }

  clear() {
    const { scene, sights = [], tiles = [], shine, letters, rain: wet, game: g } = this;
    if (!this.job) return;
    this.job = this.ready = this.rain = null;
    this.built = false;
    if (wet) {
      g.sound.level(wet.g, 0, 0.3);
      setTimeout(() => wet.s?.stop(), 900);
    }
    setTimeout(() => {
      const gone = new Set([...tiles, shine, letters?.tex, letters?.m]);
      for (const s of [scene, ...sights.map((q) => q.scene)]) {
        s?.traverse((o) => {
          for (const q of [o.geometry, o.material, o.isInstancedMesh || o.isLight ? o : null]) gone.add(q);
        });
        s?.clear();
      }
      for (const o of gone) o?.dispose?.();
    }, 1200);
    for (const k of OWN) this[k] = undefined;
  }
}

const OWN = ['scene', 'sights', 'tiles', 'shine', 'letters', 'moor', 'car', 'pit', 'rig', 'well', 'shaft', 'fit', 'mats', 'sky', 'bus', 'busLine', 'door', 'glare', 'back', 'front', 'rail', 'hand', 'knob', 'U', 'W', 'side', 'stones', 'dome_', 'sun', 'lamps', 'early', 'named', 'told', 'rattled'];
/** Where the bottom of the hole is, from the clock room. */
const WELL = { u: 1.2, v: 13.85 };
/** When the hand on the dial gets to each of its words. */
const FLOORS = [[0, 0], [3, 0.5], [7, 1], [13, 2], [20, 3], [33, 3.6], [42, 4], [51, 5], [58, 5.2], [64.5, 6], [99, 6]];
