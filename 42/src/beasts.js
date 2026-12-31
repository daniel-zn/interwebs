// Moving things. An animal is seven small numbers. From those: a skeleton, one continuous skin poured over
// it, a coat, and a way of walking. One of them can stand on a turntable; herds of them can be let out.
//
// The skin is a distance field, so a leg runs into a shoulder the way a leg does, and is then cut into
// triangles once per level of detail. Every joint is worked out here and handed to the card in a small
// picture, one row per animal, so a whole herd is one drawing.
import * as T from '../vendor/three.js';
import { AIR, HAZE, NOISE } from './glsl.js';
import { LANDING, TARN } from './layout.js';
import { hash3 } from './meadow.js';
import { Anchor, RAD, add, dot, len, mul, unit } from './sphere.js';

// ---------------------------------------------------------------- the order form

export const FEATURES = [
  { id: 'size', name: 'Size', options: ['Hare', 'Sheep', 'Horse', 'Elephant'] },
  { id: 'legs', name: 'Legs', options: ['Two', 'Four', 'Six', 'Four, short'] },
  { id: 'neck', name: 'Neck', options: ['Hardly any', 'Sensible', 'Long', 'Unreasonable'] },
  { id: 'head', name: 'Head', options: ['Horns', 'Big ears', 'Trunk', 'Crest'] },
  { id: 'coat', name: 'Coat', options: ['Short fur', 'Shaggy', 'Scales', 'Feathers'] },
  { id: 'mark', name: 'Markings', options: ['None', 'Spots', 'Stripes', 'Patches'] },
  { id: 'hue', name: 'Colour', options: ['Sand', 'Rust', 'Peat', 'Slate', 'Cream', 'Moss', 'Heather', 'Duck egg'] },
];

const FIRST = { size: 1, legs: 1, neck: 1, head: 1, coat: 0, mark: 0, hue: 0 };

/** Any animal at all. */
export function anyBeast(rng = Math.random) {
  return Object.fromEntries(FEATURES.map((f) => [f.id, Math.min(f.options.length - 1, Math.floor(rng() * f.options.length))]));
}

/** Turn anything whatever into a recipe that works. */
export function cleanBeast(x) {
  const from = x && typeof x === 'object' ? x : {};
  return Object.fromEntries(FEATURES.map((f) => {
    let v;
    try {
      v = Math.round(Number(from[f.id]));
    } catch {
      v = NaN; // there's always somebody
    }
    return [f.id, Number.isFinite(v) ? Math.min(f.options.length - 1, Math.max(0, v)) : FIRST[f.id]];
  }));
}

const same = (a, b) => !!a && !!b && FEATURES.every((f) => a[f.id] === b[f.id]);

// base, markings, underneath, horn and hoof, eye
const COLOURS = [
  [0xa98a62, 0x46301f, 0xe4d8c0, 0x4d4338, 0x3a2210],
  [0x8f4f30, 0x33190f, 0xe6d0b2, 0x3c342e, 0x3c200e],
  [0x53402f, 0x19120e, 0x9c8871, 0x2c2622, 0x2a180e],
  [0x727b84, 0x262b32, 0xc6cac8, 0x33363a, 0x4a3818],
  [0xdccba6, 0x7a4a2a, 0xf4ecd8, 0x6a5c4a, 0x43281a],
  [0x76794a, 0x272f1c, 0xcbc596, 0x3e3c30, 0x4a3814],
  [0x86687c, 0x33233a, 0xd8c2c8, 0x443a44, 0x40242c],
  [0x5f9192, 0x18343f, 0xcfe0d2, 0x34424a, 0x4c4018],
];
const linear = (h) => {
  const c = [h >> 16, (h >> 8) & 255, h & 255].map((v) => (v / 255) ** 2.2), g = c[0] * 0.3 + c[1] * 0.6 + c[2] * 0.1;
  return c.map((v) => (g + (v - g) * 0.80) * 0.86); // Nothing alive is as bright as a paint chart.
};

// ---------------------------------------------------------------- anatomy

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const V = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

/** H: shoulder height in metres. Everything else is in shoulder heights, or in lengths of head. */
const BUILD = [
  { H: 0.36, D: 0.58, chest: 0.270, rump: 0.295, wide: 0.86, limb: 0.84, head: 0.56, skull: 1.12, face: 0.70, eye: 0.104, foot: 'paw', lash: 0 },
  { H: 0.92, D: 0.70, chest: 0.206, rump: 0.180, wide: 0.78, limb: 0.74, head: 0.42, skull: 1.06, face: 0.90, eye: 0.080, foot: 'hoof', lash: 1 },
  { H: 1.55, D: 0.76, chest: 0.207, rump: 0.194, wide: 0.82, limb: 0.90, head: 0.385, skull: 0.98, face: 1.04, eye: 0.062, foot: 'hoof', lash: 1 },
  { H: 2.85, D: 0.74, chest: 0.300, rump: 0.275, wide: 0.88, limb: 1.95, head: 0.375, skull: 1.18, face: 0.86, eye: 0.044, foot: 'pad', lash: 1 },
];

/** Where everything is, in shoulder heights, facing +z and standing on y = 0. Only the left half is described. */
export function plan(recipe) {
  const { size, legs, neck, head, coat } = recipe, B = BUILD[size], two = legs === 0, six = legs === 2, stub = legs === 3;
  const bones = [], prims = [], cuts = [], feet = [], at = {};
  const bone = (name, parent, p) => {
    at[name] = bones.length;
    bones.push({ name, parent: parent === null ? -1 : at[parent], p });
    return p;
  };
  const cap = (group, b, p, q, rp, rq, o = {}) => prims.push({ group, bone: b, a: p, b: q, ra: rp, rb: rq, sx: 1, k: 0.03, s0: 0, s1: 0, fur: 1, flow: null, up: null, soft: 0.35, horn: 0, bare: 0, dark: 0, ...o });
  /** A bendy one: through some points, thickening as told, with a joint at each of the first few. */
  const tube = (group, names, pts, radii, n, o) => {
    const c = new T.CatmullRomCurve3(pts.map((q) => new T.Vector3(...q))), m = names.length, at_ = (t) => c.getPoint(t).toArray(), r = (t) => { const x = t * (radii.length - 1), i = Math.min(radii.length - 2, Math.floor(x)); return mix(radii[i], radii[i + 1], x - i); };
    for (let i = 0; i < n; i++) {
      const a = i / n, b = (i + 1) / n, e = o(a, b, Math.min(m - 1, Math.floor((a + b) / 2 * m)));
      cap(group, names[e.i ?? Math.min(m - 1, Math.floor((a + b) / 2 * m))], at_(a), at_(b), r(a), r(b), e);
    }
  };
  const cut = (p, q, r, k = 0.01, lip = 0) => cuts.push({ a: p, b: q, ra: r, rb: r, sx: 1, k, lip });
  const shag = coat === 1, bird = coat === 3, lizard = coat === 2;

  // The trunk of it, and how much daylight there is underneath.
  const rc = B.chest * (two ? 0.92 : 1), rr = B.rump * (two ? 0.95 : 1), free = (two ? 0.60 - (size === 3 ? 0.08 : 0) : 1 - 1.97 * rc) * (stub ? 0.44 : 1), xw = rc * B.wide;
  const D = two ? 0.40 : B.D * (six ? 1.38 : stub ? 1.16 : 1), zF = two ? 0.20 : D / 2, zR = two ? -0.02 : -D / 2, yS = free + rc * 0.95, yR = free + rr * (size === 0 ? 0.92 : 1.05);
  const body = { sx: B.wide, k: 0.11, flow: [0, -0.35, -1], up: [0, 1, 0], soft: 0.5 }, sOf = (z) => zF - z;
  if (two) {
    bone('pelvis', null, [0, yS, 0]);
    bone('loin', 'pelvis', [0, yS + 0.02, 0.05]);
    bone('chest', 'loin', [0, yS + 0.04, 0.12]);
    cap('body', 'pelvis', [0, yS + 0.02, -0.30], [0, yS, -0.04], rc * 0.42, rc * 0.96, { ...body, s0: 0.5, s1: 0.24 });
    cap('body', 'loin', [0, yS, -0.05], [0, yS + 0.02, 0.10], rc * 0.98, rc * 0.93, { ...body, s0: 0.25, s1: 0.1 });
    cap('body', 'chest', [0, yS + 0.02, 0.10], [0, yS + 0.09, 0.22], rc * 0.92, rc * 0.66, { ...body, s0: 0.1, s1: -0.02 });
  } else {
    bone('pelvis', null, [0, yR, zR + 0.06]);
    bone('loin', 'pelvis', [0, mix(yR, yS, 0.35), mix(zR, zF, 0.36)]);
    bone('chest', 'loin', [0, mix(yR, yS, 0.7), mix(zR, zF, 0.68)]);
    const sag = size === 3 ? 0.02 : size === 0 ? 0.035 : -0.004, m = [0, mix(yR, yS, 0.5) + sag, mix(zR, zF, 0.48)];
    cap('body', 'pelvis', [0, yR + (size === 3 ? -0.03 : 0), zR - 0.035], [0, yR, zR + 0.16], rr * 0.80, rr, { ...body, s0: sOf(zR - 0.035), s1: sOf(zR + 0.16) });
    cap('body', 'loin', [0, yR - 0.003, zR + 0.15], m, rr * 0.99, mix(rr, rc, 0.55), { ...body, s0: sOf(zR + 0.15), s1: sOf(m[2]) });
    cap('body', 'loin', m, [0, yS - 0.004, zF - 0.20], mix(rr, rc, 0.55), rc * 0.99, { ...body, s0: sOf(m[2]), s1: sOf(zF - 0.2) });
    cap('body', 'chest', [0, yS - 0.004, zF - 0.21], [0, yS + 0.01, zF - 0.01], rc, rc * 0.82, { ...body, s0: 0.21, s1: 0.01 });
    cap('body', 'chest', [0, yS - rc * 0.28, zF - 0.02], [0, yS - rc * 0.10, zF + 0.05], rc * 0.52, rc * 0.42, { ...body, k: 0.10, fur: shag ? 1.25 : 1.1, flow: [0, -1, -0.1] });
    cap('body', 'chest', [0, yS + rc * 0.62, zF - 0.15], [0, yS + rc * 0.58, zF - 0.05], rc * 0.34, rc * 0.34, { ...body, k: 0.12 });
  }

  // Legs. Each is three bones and a foot, the first of them mostly inside.
  const w = B.limb * (stub ? 1.22 : 1) * (two ? 1.12 : 1), kind = two ? 'claw' : B.foot, pad = kind === 'pad', scaly = bird || (lizard && kind !== 'pad');
  const leg = (id, parent, fore, z, y) => {
    const f = free, c = (x, yy, zz) => [x * xw, yy, z + zz];
    let J;
    if (two) J = [c(0.52, y - 0.02, 0), c(0.78, f * 1.06, 0.13), c(0.66, f * 0.56, -0.075), c(0.60, f * 0.085, -0.005), c(0.60, 0, 0.055)];
    else if (fore) J = pad ? [c(0.60, y - 0.05, -0.02), c(0.74, f * 1.08, -0.055), c(0.72, f * 0.58, -0.02), c(0.72, f * 0.16, -0.025), c(0.72, 0, 0.0)] : size === 0 ? [c(0.55, y - 0.06, -0.02), c(0.62, f * 0.98, -0.085), c(0.56, f * 0.46, -0.02), c(0.54, f * 0.12, -0.012), c(0.54, 0, 0.03)] : [c(0.60, y - 0.06, 0.0), c(0.70, f * 1.05, -0.095), c(0.66, f * 0.60, -0.052), c(0.65, f * 0.165, -0.058), c(0.65, 0, -0.012)];
    else J = pad ? [c(0.55, y - 0.02, 0), c(0.76, f * 1.12, 0.045), c(0.72, f * 0.50, -0.045), c(0.72, f * 0.16, -0.035), c(0.72, 0, -0.005)] : size === 0 ? [c(0.55, y - 0.04, 0.02), c(0.86, f * 0.90, 0.17), c(0.72, f * 0.36, -0.10), c(0.70, f * 0.115, 0.065), c(0.70, 0, 0.13)] : [c(0.52, y - 0.01, 0.0), c(0.74, f * 1.08, 0.115), c(0.68, f * 0.66, -0.105), c(0.66, f * 0.17, -0.078), c(0.66, 0, -0.03)];
    const [S, E, K, F, G] = J, n = ['a', 'b', 'c', 'd'].map((q) => id + q);
    [S, E, K, F].forEach((p, i) => bone(`${n[i]}L`, i ? `${n[i - 1]}L` : parent, p));
    const g = `leg${id}`, o = { flow: [0, -1, -0.12], up: [1, 0, 0], soft: 0.30, k: 0.035 }, long = -f * 1.05, sk = (p) => 0.12 + (y - p[1]);
    const thin = pad ? 0.72 : 1, sz = size === 0 ? 0.86 : 1;
    // Muscle at the top, tendon at the bottom.
    if (fore && !pad) cap(g, parent, [xw * 0.50, y + rc * 0.42, z - 0.105], S, 0.052, 0.082 * mix(1, w, 0.4), { ...o, up: [0, 1, 0], s0: 0.12, s1: 0.12, soft: 0.6, sx: 0.8, k: 0.06, flow: body.flow });
    if (fore) cap(g, n[0], S, E, 0.092 * mix(1, w, 0.5) * sz, 0.070 * mix(1, w, 0.6) * sz, { ...o, s0: sk(S), s1: sk(E), soft: 0.6 });
    else {
      cap(g, n[0], S, V(S, E, 0.96), (size === 0 ? 0.165 : 0.125) * mix(1, w, 0.35), 0.082 * mix(1, w, 0.55) * (size === 0 ? 1.25 : 1), { ...o, s0: sk(S), s1: sk(E), soft: 0.6, sx: 0.8 });
      cap(g, n[0], [S[0], S[1] - 0.01, S[2] - 0.05], V(E, K, 0.35), 0.085 * mix(1, w, 0.4), 0.058 * mix(1, w, 0.6), { ...o, s0: sk(S), s1: sk(E), soft: 0.6, k: 0.06, sx: 0.8 });
    }
    cap(g, n[1], E, V(E, K, 0.42), 0.066 * w * thin * sz, (fore ? 0.050 : 0.060) * w * thin * sz, { ...o, s0: sk(E), s1: sk(V(E, K, 0.42)), k: 0.05 });
    cap(g, n[1], V(E, K, 0.4), K, (fore ? 0.050 : 0.056) * w * thin * sz, (fore ? 0.036 : 0.034) * w * sz, { ...o, s0: sk(V(E, K, 0.4)), s1: sk(K), fur: scaly ? 0 : 0.8, bare: scaly ? 1 : 0 });
    cap(g, n[2], K, F, (fore ? 0.034 : 0.036) * w * sz, 0.0265 * w * sz * (pad ? 1.25 : 1), { ...o, s0: sk(K), s1: sk(F), fur: scaly ? 0 : 0.45, dark: 0.55, bare: scaly ? 1 : 0 });
    if (!pad && !two && size) cap(g, n[2], [K[0], K[1] + 0.004, K[2] + (fore ? 0.007 : -0.012)], [K[0], K[1] - 0.02, K[2] + (fore ? 0.006 : -0.010)], 0.034 * w, 0.030 * w, { ...o, s0: sk(K), s1: sk(K), fur: scaly ? 0 : 0.45, dark: 0.45, bare: scaly ? 1 : 0, k: 0.02 });
    // Feet.
    const t = { ...o, s0: sk(F), s1: sk(G), fur: scaly ? 0 : 0.35, dark: 0.8, bare: scaly ? 1 : 0, k: 0.012, soft: 0.25 };
    if (kind === 'hoof') {
      const h = 0.036 * w, top = [G[0], h * 1.45, G[2] - h * 0.42];
      cap(g, n[3], F, [F[0], F[1] - 0.004, F[2] - 0.004], 0.0335 * w, 0.031 * w, { ...t, k: 0.018 });
      cap(g, n[3], F, top, 0.027 * w, 0.030 * w, { ...t, k: 0.018 });
      for (const side of [-1, 1]) cap(g, n[3], [G[0] + side * h * 0.40, h * 0.90, G[2] - h * 0.32], [G[0] + side * h * 0.46, h * 0.12, G[2] + h * 0.22], h * 0.66, h * 0.72, { ...t, horn: 1, fur: 0, bare: 0, k: 0.004, top: h * 1.36 });
      if (shag) cap(g, n[3], [F[0], F[1] + 0.02, F[2]], F, 0.034 * w, 0.036 * w, { ...t, fur: 1.8, k: 0.02 });
    } else if (kind === 'pad') {
      const h = 0.040 * w;
      cap(g, n[3], [F[0], F[1], F[2] + 0.004], [G[0], h * 0.55, G[2]], 0.034 * w, h * 1.02, { ...t, k: 0.03 });
      for (const q of [-0.75, 0, 0.75]) cap(g, n[3], [G[0] + Math.sin(q) * h * 0.86, h * 0.36, G[2] + Math.cos(q) * h * 0.80], [G[0] + Math.sin(q) * h * 0.92, h * 0.12, G[2] + Math.cos(q) * h * 0.88], h * 0.25, h * 0.27, { ...t, horn: 1, fur: 0, k: 0.006, top: 9 });
    } else if (kind === 'paw') {
      const back = !fore, r = 0.030 * w;
      cap(g, n[3], [F[0], Math.max(F[1], r * 1.1), F[2]], [G[0], r * 0.92, G[2] - 0.02], r * 1.12, r * 1.16, { ...t, fur: 0.55, k: 0.02 });
      for (const q of [-1.1, -0.36, 0.36, 1.1]) cap(g, n[3], [G[0] + q * r * 0.62, r * 0.62, G[2] - 0.004], [G[0] + q * r * 0.80, r * 0.46, G[2] + r * (back ? 0.95 : 0.7) * (1 - 0.18 * q * q)], r * 0.50, r * 0.46, { ...t, fur: 0.45, k: 0.008 });
    } else {
      const r = 0.021 * w * (size === 3 ? 0.85 : 1);
      cap(g, n[3], F, [G[0], r * 1.1, F[2] + 0.012], 0.027 * w * sz, r * 1.35, { ...t, bare: 1, fur: 0, k: 0.02 });
      for (const [q, l] of [[-0.55, 0.105], [0, 0.135], [0.55, 0.105]]) {
        const m = l * mix(1, w, 0.4), u = [G[0] + Math.sin(q) * m * 0.55, r * 1.25, F[2] + Math.cos(q) * m * 0.55], v = [G[0] + Math.sin(q) * m, r * 0.78, F[2] + Math.cos(q) * m];
        cap(g, n[3], [G[0], r * 1.2, F[2] + 0.004], u, r * 1.12, r * 0.95, { ...t, bare: 1, fur: 0 });
        cap(g, n[3], u, v, r * 0.95, r * 0.80, { ...t, bare: 1, fur: 0 });
        cap(g, n[3], v, [v[0] + Math.sin(q) * r * 1.6, r * 0.30, v[2] + Math.cos(q) * r * 1.6], r * 0.62, r * 0.16, { ...t, horn: 1, bare: 0, fur: 0, k: 0.004, top: 9 });
      }
      cap(g, n[3], [G[0], r * 1.2, F[2]], [G[0], r * 0.7, F[2] - 0.045], r * 0.9, r * 0.45, { ...t, bare: 1, fur: 0 });
    }
    feet.push({ id, fore, J, long, pad, kind });
  };
  if (two) leg('h', 'pelvis', false, 0.0, yS);
  else {
    leg('h', 'pelvis', false, zR + 0.02, yR);
    if (six) leg('m', 'loin', true, mix(zR, zF, 0.5), mix(yR, yS, 0.5));
    leg('f', 'chest', true, zF - 0.02, yS);
  }

  // Neck.
  const steep = [18, 44, 58, 68][neck] * (two && neck ? 1.12 : 1) + (size === 3 && neck < 2 ? -8 : 0), long = [[0.15, 0.17, 0.22, 0.38][size], 0.38, 0.78, 1.42][neck] * [0.72, 1, 1.02, 0.86][size] * (two ? 1.05 : 1);
  const hl = B.head * [1.06, 1, 0.92, 0.84][neck] * (two ? 0.86 : 1), N = [two ? [0, yS + 0.10, 0.19] : [0, yS + rc * 0.30, zF - 0.015]];
  for (const [i, a] of [[0, -7], [1, two ? 14 : 2], [2, two ? -8 : 7]]) {
    const t = (steep + a * (neck ? 1 : 0.4)) * Math.PI / 180;
    N.push([0, N[i][1] + Math.sin(t) * long / 3, N[i][2] + Math.cos(t) * long / 3]);
  }
  bone('neck1', 'chest', N[0]);
  bone('neck2', 'neck1', N[1]);
  bone('neck3', 'neck2', N[2]);
  bone('head', 'neck3', N[3]);
  const r0 = rc * (two ? 0.50 : [size === 3 ? 0.70 : 0.80, 0.66, 0.60, 0.56][neck]), r3 = hl * (two ? 0.20 : 0.27) * (size === 3 ? 1.15 : 1), nk = { sx: two ? 0.95 : 0.74, k: 0.085, flow: [0, -1, -0.45], up: [0, 0.55, -0.85], soft: 0.6, fur: shag ? 1.12 : 1 };
  cap('body', 'neck1', V(N[0], [0, yS, zF - 0.12], 0.6), N[0], r0 * 1.05, r0, { ...nk });
  tube('body', ['neck1', 'neck2', 'neck3'], N, [r0, mix(r0, r3, 0.50), mix(r0, r3, 0.82), r3 * 1.02], neck > 1 ? 9 : 6, (a, b) => ({ ...nk, s0: -long * a, s1: -long * b, sx: mix(nk.sx, 0.9, b) }));

  // Head: x to its left, y up, z towards the nose, in lengths of itself.
  const down = (size === 0 ? 14 : two ? 12 : [20, 27, 24, 16][neck]) * Math.PI / 180, cp = Math.cos(down), sp = Math.sin(down), O = N[3];
  const h = (x, y, z) => [x * hl, O[1] + (y * cp - z * sp) * hl, O[2] + (y * sp + z * cp) * hl];
  const sk = B.skull * (two ? 0.94 : 1), fc = B.face, beak = bird && head !== 2, nose = head === 2, hd = { k: 0.09 * hl, soft: 0.25, flow: [0, sp - 0.1, -cp], up: [0, 1, 0], s0: -long - 0.1 * hl, s1: -long - 0.4 * hl, fur: 0.45 };
  const zN = 0.34 + 0.54 * fc * (nose ? 0.62 : 1), mr = size === 3 ? 1.2 : size === 0 ? 0.86 : 1;
  cap('body', 'head', h(0, 0.07, 0.10), h(0, 0.112, 0.27), 0.185 * sk * hl, 0.194 * sk * hl, { ...hd, sx: 0.90, k: 0.12 * hl, fur: 0.6 });
  if (beak) {
    cap('body', 'head', h(0, 0.045, 0.30), h(0, 0.02, 0.42), 0.15 * sk * hl, 0.105 * hl, { ...hd, sx: 0.95 });
    cap('body', 'head', h(0, 0.02, 0.44), h(0, -0.025, zN - 0.10), 0.088 * hl, 0.052 * hl, { ...hd, sx: 1.12, horn: 1, fur: 0, k: 0.025 * hl, front: 1 });
    cap('body', 'head', h(0, -0.022, zN - 0.10), h(0, -0.075, zN + 0.02), 0.052 * hl, 0.022 * hl, { ...hd, horn: 1, fur: 0, k: 0.02 * hl, front: 1 });
    bone('jaw', 'head', h(0, -0.04, 0.22));
    cap('body', 'jaw', h(0, -0.075, 0.24), h(0, -0.075, 0.42), 0.085 * hl, 0.055 * hl, { ...hd, k: 0.05 * hl });
    cap('body', 'jaw', h(0, -0.082, 0.42), h(0, -0.092, zN - 0.07), 0.044 * hl, 0.022 * hl, { ...hd, horn: 1, fur: 0, k: 0.006 * hl, front: 1 });
    cut(h(0.10, -0.066, zN - 0.02), h(0.105, -0.052, 0.40), 0.010 * hl, 0.010 * hl);
    cut(h(0.055, 0.045, 0.55), h(0.058, 0.035, 0.585), 0.014 * hl, 0.012 * hl);
  } else {
    const mz = 0.128 * mr;
    cap('body', 'head', h(0, 0.085, 0.30), h(0, 0.030, zN * 0.84), 0.150 * sk * hl, 0.092 * mr * hl, { ...hd, sx: 0.92, dark: 0.1 });
    cap('body', 'head', h(0, -0.025, 0.32), h(0, -0.035, zN * 0.93), 0.155 * hl, mz * hl, { ...hd, sx: 0.90, dark: 0.25, fur: 0.3 });
    cap('body', 'head', h(0.055, -0.055, 0.16), h(0.05, -0.075, 0.40), 0.105 * sk * hl, 0.075 * hl, { ...hd });
    bone('jaw', 'head', h(0, -0.04, 0.16));
    cap('body', 'jaw', h(0, -0.135, 0.24), h(0, -0.135, zN * 0.88), 0.080 * hl, 0.066 * mr * hl, { ...hd, sx: 1.05, k: 0.035 * hl, fur: shag ? 1.5 : 0.35, dark: 0.15, flow: [0, -1, -0.3] });
    if (!nose) {
      const n = [0, 0.002, zN];
      cap('body', 'head', h(-0.0, n[1] - 0.012, n[2] - 0.02), h(0.040 * mr, n[1] - 0.004, n[2] + 0.020), 0.070 * mr * hl, 0.056 * mr * hl, { ...hd, sx: 1.1, k: 0.04 * hl, bare: 1, fur: 0, dark: 0.6 });
      cut(h(0.046 * mr, 0.012, zN + 0.075), h(0.066 * mr, 0.018, zN + 0.045), 0.0135 * hl, 0.018 * hl);
      cut(h(0.0, -0.040, zN + 0.09), h(0.0, -0.095, zN + 0.065), 0.006 * hl, 0.012 * hl);
    }
    // The corner of the mouth goes up a little. It costs nothing.
    cut(h(0.0, -0.100, zN + 0.10), h(0.125 * mr, -0.098, zN - 0.07), 0.011 * hl, 0.016 * hl, 1);
    cut(h(0.125 * mr, -0.098, zN - 0.07), h(0.136, -0.070, zN - 0.24 * fc), 0.011 * hl, 0.016 * hl, 1);
  }
  let tusk = null;
  if (nose) {
    const l = (size === 3 ? 1.75 : size === 2 ? 1.05 : 0.80) * hl, q = [h(0, 0.0, zN - 0.10)];
    const a = [28, 62, 80, 66].map((v) => v * Math.PI / 180), rr_ = [0.150, 0.118, 0.094, 0.076, 0.064];
    a.forEach((v, i) => q.push([0, q[i][1] - Math.sin(v) * l / 4, q[i][2] + Math.cos(v) * l / 4]));
    for (let i = 0; i < 4; i++) bone(`trunk${i + 1}`, i ? `trunk${i}` : 'head', q[i]);
    tube('trunk', [1, 2, 3, 4].map((i) => `trunk${i}`), q, rr_.map((v) => v * hl), 10, (a, b) => ({ k: a ? 0.05 * hl : 0.09 * hl, soft: 1.1, flow: [0, 0.2, -1], up: [0, 0.6, 0.8], s0: -long - 0.6 * hl - a * l, s1: -long - 0.6 * hl - b * l, fur: 0.18, bare: 0.2 + 0.3 * b * b, dark: 0.1 + b * 0.4, crease: 1 }));
    cut(V(q[4], q[3], -0.30), V(q[4], q[3], -0.10), 0.026 * hl, 0.02 * hl);
    if (size > 1) tusk = { a: h(0.085, -0.085, zN - 0.10), b: h(0.13, -0.17, zN + 0.10), c: h(0.125, -0.13, zN + 0.26), r: 0.026 * hl };
  }

  // Eyes. Big, dark, wet, and a bit to the side.
  const re = B.eye * (two ? 1.12 : 1), ex = 0.148 * sk * 0.90 + 0.012, eye = h(ex, 0.088, size === 0 ? 0.335 : 0.375), out = unit([0.90, 0.16 * cp - 0.36 * sp, 0.16 * sp + 0.36 * cp]);
  cap('body', 'head', eye, eye, re * 1.21 * hl, re * 1.21 * hl, { ...hd, k: 0.11 * hl, dark: 0.2, fur: 0.25 });
  cuts.push({ a: add(eye, out, re * hl * 0.74), b: add(eye, out, re * hl * 0.74), ra: re * hl * 0.84, rb: re * hl * 0.84, sx: 1, k: 0.02 * hl, eye: 1 });
  for (const s of ['L', 'R']) {
    const p = s === 'L' ? eye : [-eye[0], eye[1], eye[2]];
    bone(`eye${s}`, 'head', p);
    bone(`lid${s}`, 'head', p);
  }
  // Corner to corner of the eye, along the face, and tipped down at the front.
  let along = unit(add([0, -sp * 0.65, cp], out, -dot([0, -sp * 0.65, cp], out)));
  if (cross(out, along)[1] < 0) along = mul(along, -1);
  const eyes = { p: eye, r: re * hl, out, along, up: cross(out, along), lash: B.lash };

  // Ears.
  const big = head === 1, tall = size === 0, el = (big ? (size === 3 ? 1.04 : tall ? 1.28 : 0.92) : [0.52, 0.46, 0.42, 0.80][size] * (shag ? 1.3 : 1)) * hl * (beak && !big ? 0 : 1), eb = size === 3 ? h(0.20 * sk, 0.06 * sk, 0.06) : h(0.115 * sk, 0.165 * sk, 0.09);
  const flap = size === 3, ed = unit(flap ? [0.80, 0.02, -1] : big ? (tall ? [0.26, 1, -0.25] : [0.62, 1, -0.18]) : [1, 0.42, -0.30]);
  const ears = el > 0 ? { p: eb, dir: ed, face: unit(flap ? [1, 0.12, 0.80] : big ? [0.42, 0.0, 1] : [0.45, 0.05, 1]), l: el, w: el * (flap ? 0.56 : big ? (tall ? 0.20 : 0.34) : 0.25), flap, droop: flap ? 0.75 : big ? 0.05 : 0.30 } : null;
  if (ears) for (const s of ['L', 'R']) {
    const m = (p) => (s === 'L' ? p : [-p[0], p[1], p[2]]);
    bone(`ear${s}`, 'head', m(eb));
    bone(`tip${s}`, `ear${s}`, m(add(eb, ed, el * 0.5)));
  }

  // Tail.
  const tl = two ? (bird ? 0.10 : 0.55) : bird ? 0.12 : lizard ? 0.85 : [0.10, 0.20, 0.46, 0.42][size], ty = two ? yS + 0.03 : yR + rr * (size === 0 ? 0.35 : 0.52), tz = two ? -0.31 : zR - rr * 0.62;
  const ta = bird ? [10, 10, 10, 10] : lizard || two ? [-20, -26, -18, -4] : size === 0 ? [35, 40, 40, 40] : [-35, -66, -80, -84], tr = lizard || two ? [0.46, 0.33, 0.22, 0.13, 0.05].map((v) => v * rc * (two ? 0.72 : 1)) : size === 0 ? [0.045, 0.055, 0.055, 0.045, 0.03] : size === 3 ? [0.05, 0.036, 0.027, 0.020, 0.014] : [0.036, 0.026, 0.020, 0.016, 0.012];
  const tuft = !lizard && !bird && size > 1, tp = [[0, ty, tz + 0.03]];
  ta.forEach((v, i) => tp.push([0, tp[i][1] + Math.sin(v * Math.PI / 180) * tl / 4, tp[i][2] - Math.cos(v * Math.PI / 180) * tl / 4]));
  for (let i = 0; i < 4; i++) {
    bone(`tail${i + 1}`, i ? `tail${i}` : 'pelvis', tp[i]);
    const fluff = tuft ? [0.6, 0.6, 1.4, 3.2][i] : size === 0 ? 1.7 : lizard ? 1 : 1.5;
    cap('tail', `tail${i + 1}`, tp[i], tp[i + 1], tr[i], tr[i + 1], { k: i ? 0.03 : lizard || two ? 0.10 : 0.05, soft: 0.8, flow: [0, tp[i + 1][1] - tp[i][1], tp[i + 1][2] - tp[i][2]], up: [0, 0.8, -0.6], s0: sOf(tp[i][2]) + i * 0.02, s1: sOf(tp[i][2]) + tl / 4, fur: fluff, dark: tuft ? [0, 0.1, 0.5, 1][i] : size === 0 && !lizard ? -1 : i * 0.12 });
  }

  // Extras that are their own piece: horns, a crest, a fan of tail feathers.
  const horns = head === 0 ? { p: h(0.072 * sk, 0.185 * sk, 0.215), style: size, up: h(0, 1, 0).map((v, i) => (v - O[i]) / hl), fwd: h(0, 0, 1).map((v, i) => (v - O[i]) / hl), l: [0.30, 0.95, 0.86, 0.62][size] * hl, r: [0.030, 0.060, 0.056, 0.062][size] * hl } : null;
  const crest = head === 3 ? { p: h(0, 0.23 * sk, 0.20), up: h(0, 1, 0).map((v, i) => (v - O[i]) / hl), fwd: h(0, 0, 1).map((v, i) => (v - O[i]) / hl), l: hl * (bird ? 1.0 : 0.78), hl, r: 0.18 * sk * hl } : null;
  if (crest) bone('crest', 'head', crest.p);
  if (horns) bone('horn', 'head', horns.p);
  const fan = bird ? { p: tp[1], l: two ? 0.42 : 0.40, n: 9 } : null;

  // The other half.
  for (const b of bones.slice()) {
    if (!/^[hmf][abcd]L$/.test(b.name)) continue;
    const name = b.name.slice(0, -1) + 'R', par = bones[b.parent].name;
    bone(name, /^[hmf][abcd]L$/.test(par) ? par.slice(0, -1) + 'R' : par, [-b.p[0], b.p[1], b.p[2]]);
  }
  for (const p of prims) p.bone = at[p.bone] ?? at[`${p.bone}L`];
  const other = bones.map((b) => at[b.name.replace(/L$/, 'R')]);
  const top = Math.max(1, O[1] + hl * 0.3, ears ? eb[1] + Math.max(0, ed[1]) * el : 0), front = h(0, 0, 1)[2] + (nose ? 0.1 : 0), backEnd = tp[4][2] - (fan ? fan.l * 0.8 : 0);
  return {
    recipe, H: B.H, bones, at, prims, cuts, feet, other, eyes, ears, horns, crest, fan, tusk, headAt: O, headDir: [0, -sp, cp], hl, neckAt: N, down, free, rc, rr, zF, zR, yS, yR, long, two, six, small: size === 0, wide: B.wide,
    fur: coat === 0 ? [0.040, 0.020, 0.0125, 0.006][size] : coat === 1 ? [0.130, 0.105, 0.092, 0.080][size] : coat === 3 ? 0.030 : 0,
    skull: sk, neckR: [r0, r3], neckX: nk.sx,
    top, front, back: backEnd, muzzle: beak ? h(0, -0.075, zN + 0.02) : h(0, -0.06, zN + 0.04), tail: tl,
  };
}

// ---------------------------------------------------------------- skin

const STRIDE = 15, GROUPS = { body: 0.075, legh: 0.055, legm: 0.050, legf: 0.050, trunk: 0.05, tail: 0.05 };

/** The distance to the outside of an animal, and a few things about whichever bit is nearest. */
export class Flesh {
  constructor(p, thick = 0) {
    this.p = p;
    const order = Object.keys(GROUPS), prims = (this.prims = p.prims.slice().sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group)));
    const pack = (list) => {
      const A = new Float64Array(list.length * STRIDE);
      list.forEach((c, i) => {
        const o = i * STRIDE, u = [(c.b[0] - c.a[0]) / c.sx, c.b[1] - c.a[1], c.b[2] - c.a[2]];
        A.set([c.a[0], c.a[1], c.a[2], ...u, Math.max(c.ra, thick), Math.max(c.rb, thick), 1 / c.sx, Math.min(1, c.sx), c.k, 1 / Math.max(1e-9, dot(u, u)), order.indexOf(c.group), GROUPS[c.group] ?? 0, c.soft * (c.ra + c.rb) * 0.5], o);
      });
      return A;
    };
    this.A = pack(prims);
    this.C = pack(thick ? [] : p.cuts);
    this.all = prims.map((_, i) => i);
    this.D = new Float64Array(prims.length);
    this.Tt = new Float64Array(prims.length);
  }

  one(A, i, x, y, z) {
    const o = i * STRIDE, px = (x - A[o]) * A[o + 8], py = y - A[o + 1], pz = z - A[o + 2], ux = A[o + 3], uy = A[o + 4], uz = A[o + 5];
    let t = (px * ux + py * uy + pz * uz) * A[o + 11];
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    this.t = t;
    const a = px - ux * t, b = py - uy * t, c = pz - uz * t;
    return (Math.sqrt(a * a + b * b + c * c) - A[o + 6] - (A[o + 7] - A[o + 6]) * t) * A[o + 9];
  }

  at(x, y, z, list = this.all) {
    x = Math.sqrt(x * x + 1.4e-4);
    const A = this.A, C = this.C;
    let all = 9, g = -1, d = 9, gk = 0;
    for (let n = 0; n < list.length; n++) {
      const i = list[n], o = i * STRIDE, e = this.one(A, i, x, y, z);
      this.D[i] = e;
      this.Tt[i] = this.t;
      if (A[o + 12] !== g) {
        if (g >= 0) all = blend(all, d, gk);
        g = A[o + 12];
        gk = A[o + 13];
        d = e;
      } else d = blend(d, e, A[o + 10]);
    }
    if (g >= 0) all = blend(all, d, gk);
    for (let i = 0; i < C.length / STRIDE; i++) {
      const e = this.one(C, i, x, y, z);
      if (e < 0.1) all = -blend(-all, e, C[i * STRIDE + 10]);
    }
    return -blend(-all, y - 0.001, 0.006); // Flat underneath.
  }

  /** Which of them could possibly matter within `r` of here. */
  near(x, y, z, r) {
    const list = [];
    x = Math.abs(x);
    for (let i = 0; i < this.prims.length; i++) if (this.one(this.A, i, x, y, z) < r / Math.max(0.5, 1) + 0.13) list.push(i);
    return list;
  }

  normal(x, y, z, list, e, to) {
    const a = this.at(x + e, y - e, z - e, list), b = this.at(x - e, y - e, z + e, list), c = this.at(x - e, y + e, z - e, list), d = this.at(x + e, y + e, z + e, list);
    const X = a - b - c + d, Y = -a - b + c + d, Z = -a + b - c + d, l = Math.hypot(X, Y, Z) || 1;
    to[0] = X / l;
    to[1] = Y / l;
    to[2] = Z / l;
  }
}

function blend(a, b, k) {
  const h = k - Math.abs(a - b);
  return (a < b ? a : b) - (h > 0 ? h * h * 0.25 / k : 0);
}

/** Somewhere to put corners and triangles as they're worked out. */
class Pile {
  constructor() {
    this.position = [];
    this.normal = [];
    this.bone = [];
    this.weight = [];
    this.flow = []; // which way the coat lies, and how long it is
    this.what = []; // how far along, how far round, how shaded, and what it's made of
    this.more = []; // hoof, bare, dark, and one to spare
    this.index = [];
  }

  get n() {
    return this.position.length / 3;
  }

  put(p, n, bone, weight, flow, what, more) {
    this.position.push(p[0], p[1], p[2]);
    this.normal.push(n[0], n[1], n[2]);
    this.bone.push(...bone);
    this.weight.push(...weight);
    this.flow.push(...flow);
    this.what.push(...what);
    this.more.push(...more);
    return this.n - 1;
  }

  /** Numbers in shoulder heights become metres here. */
  geometry(H, instanced) {
    const g = instanced ? new T.InstancedBufferGeometry() : new T.BufferGeometry(), f = (k, a, n) => g.setAttribute(k, new T.Float32BufferAttribute(a, n));
    f('position', this.position.map((v) => v * H), 3);
    f('normal', this.normal, 3);
    f('aFlow', this.flow, 4);
    f('aWhat', this.what, 4);
    f('aMore', this.more, 4);
    g.setAttribute('aBone', new T.BufferAttribute(new Uint8Array(this.bone), 4));
    g.setAttribute('aWeight', new T.BufferAttribute(new Uint8Array(this.weight.map((v) => Math.round(v * 255))), 4, true));
    g.setIndex(this.n > 65535 ? new T.BufferAttribute(new Uint32Array(this.index), 1) : new T.BufferAttribute(new Uint16Array(this.index), 1));
    return g;
  }
}

const N6 = [0, 0, 0];
/** Everything about a spot on the skin: added to `pile` on both sides. */
function spot(F, pile, p, list, e, furless) {
  const { prims, A, D, Tt } = F;
  F.normal(p[0], p[1], p[2], list, e, N6);
  const n = [N6[0], N6[1], N6[2]], x = p[0] + n[0] * 0.05, ao = clamp(0.35 + 0.65 * F.at(x, p[1] + n[1] * 0.05, p[2] + n[2] * 0.05, list) / 0.05) * clamp(0.3 + 0.7 * F.at(p[0] + n[0] * 0.015, p[1] + n[1] * 0.015, p[2] + n[2] * 0.015, list) / 0.015);
  F.at(p[0], p[1], p[2], list);
  let least = 9;
  for (const i of list) least = Math.min(least, D[i]);
  const got = new Map(), flow = [0, 0, 0];
  let W = 0, s = 0, up = 0, fur = 0, bare = 0, dark = 0, crease = 0, horn = -1, flesh = 9, top = 9;
  for (const i of list) {
    const c = prims[i], t = Tt[i], w = Math.exp(-(D[i] - least) / A[i * STRIDE + 14]);
    if (c.horn) {
      if (D[i] < horn || horn === -1) top = c.top ?? 9;
      horn = horn === -1 ? D[i] : Math.min(horn, D[i]);
    } else flesh = Math.min(flesh, D[i]);
    if (w < 0.004) continue;
    W += w;
    got.set(c.bone, (got.get(c.bone) ?? 0) + w);
    s += w * mix(c.s0, c.s1, t);
    fur += w * c.fur;
    bare += w * c.bare;
    dark += w * c.dark;
    crease += w * (c.crease ?? 0);
    const u = c.flow ?? [0, -1, 0], a = V(c.a, c.b, t), r = mix(c.ra, c.rb, t), v = c.up ?? [0, 1, 0];
    for (let j = 0; j < 3; j++) {
      flow[j] += w * u[j];
      up += w * v[j] * (p[j] - a[j]) / r;
    }
  }
  // Nothing grows along the mouth, or in the corner of an eye.
  let lip = 9;
  for (const [i, c] of F.p.cuts.entries()) if (F.C.length) lip = Math.min(lip, F.one(F.C, i, p[0], p[1], p[2]) / F.p.hl + (c.lip || c.eye ? 0 : 0.02));
  const seam = smooth(0.035, -0.002, lip);
  fur *= 1 - smooth(0.05, 0.005, lip) * 0.95;
  dark += seam * W * 0.9;
  const four = [...got].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = four.reduce((q, b) => q + b[1], 0);
  while (four.length < 4) four.push([0, 0]);
  // Hair lies along the skin, not into it.
  const k = dot(flow, n), f = add(flow, n, -k), l = len(f) || 1;
  const h = horn === -1 ? -0.05 : Math.max(-0.05, Math.min(flesh - horn, (top - p[1]) * 1.2));
  if (h > -0.004) fur = 0;
  const long = furless ? 0 : fur / W, bones = four.map((b) => b[0]), weights = four.map((b) => b[1] / sum), what = [s / W, up / W, ao, crease / W * 0.2], more = [h, bare / W, dark / W, 0];
  const a = pile.put(p, n, bones, weights, [f[0] / l, f[1] / l, f[2] / l, long], what, more);
  const b = pile.put([-p[0], p[1], p[2]], [-n[0], n[1], n[2]], bones.map((q) => F.p.other[q]), weights, [-f[0] / l, f[1] / l, f[2] / l, long], what, more);
  return [a, b];
}

// Somewhere to work, kept for next time. Two of these can be half done at once, so each has its own.
const benches = [];

/** Cut the field into triangles, `cell` at a time. Hands back control now and then: it can take a while. */
function* pour(...all) {
  const bench = benches.pop() ?? { G: new Float32Array(0), S: null, I: null, stamp: 0 };
  try {
    yield* carve(bench, ...all);
  } finally {
    benches.push(bench);
  }
}

function* carve(bench, F, pile, cell, box, keep) {
  const B = 6, half_ = Math.ceil(box[1][0] / cell / B) * B, nx = half_ * 2, ny = Math.ceil((box[1][1] - box[0][1]) / cell / B) * B, nz = Math.ceil((box[1][2] - box[0][2]) / cell / B) * B;
  const X = nx + 1, Y = ny + 1, size = X * Y * (nz + 1), ox = -half_ * cell, oy = box[0][1], oz = box[0][2];
  if (bench.G.length < size) Object.assign(bench, { G: new Float32Array(size), S: new Int32Array(size), I: new Int32Array(size), stamp: 0 });
  const now_ = ++bench.stamp, r = B * cell * 0.87, blocks = [], { G, S, I } = bench;
  for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = half_; i < nx; i += B) {
    const x = ox + (i + B / 2) * cell, y = oy + (j + B / 2) * cell, z = oz + (k + B / 2) * cell, list = F.near(x, y, z, r);
    if (!list.length || Math.abs(F.at(x, y, z, list)) > r * 1.6) continue;
    blocks.push([i, j, k, list]);
    for (let c = k; c <= k + B; c++) for (let b = j; b <= j + B; b++) for (let a = i; a <= i + B; a++) {
      const q = a + X * (b + Y * c);
      if (S[q] === now_) continue;
      const v = F.at(ox + a * cell, oy + b * cell, oz + c * cell, list), m = nx - a + X * (b + Y * c);
      G[q] = G[m] = v;
      S[q] = S[m] = now_;
      I[q] = I[m] = -1;
    }
    if (blocks.length % 40 === 0) yield;
  }
  const P = [0, 0, 0], M = [0, 0, 0];
  for (const [n, [i, j, k, list]] of blocks.entries()) {
    for (let c = k; c < k + B; c++) for (let b = j; b < j + B; b++) for (let a = i; a < i + B; a++) {
      let sx = 0, sy = 0, sz = 0, m = 0;
      const at = (u, v, w) => G[a + u + X * (b + v + Y * (c + w))];
      const edge = (u, v, w, axis) => {
        const p = at(u, v, w), q = at(u + (axis === 0), v + (axis === 1), w + (axis === 2));
        if ((p < 0) === (q < 0)) return;
        const t = p / (p - q);
        sx += u + (axis === 0 ? t : 0);
        sy += v + (axis === 1 ? t : 0);
        sz += w + (axis === 2 ? t : 0);
        m++;
      };
      for (let u = 0; u < 2; u++) for (let v = 0; v < 2; v++) {
        edge(0, u, v, 0);
        edge(u, 0, v, 1);
        edge(u, v, 0, 2);
      }
      if (!m) continue;
      P[0] = ox + (a + sx / m) * cell;
      P[1] = oy + (b + sy / m) * cell;
      P[2] = oz + (c + sz / m) * cell;
      if (keep && !keep(P, cell)) continue;
      // Pull it in until it's really on the surface.
      for (let t = 0; t < 2; t++) {
        const d = F.at(P[0], P[1], P[2], list);
        F.normal(P[0], P[1], P[2], list, cell * 0.25, M);
        const s = clamp(d, -cell, cell) * 0.9;
        P[0] = Math.max(0, P[0] - M[0] * s);
        P[1] -= M[1] * s;
        P[2] -= M[2] * s;
      }
      const [l, o] = spot(F, pile, [...P], list, Math.min(0.006, cell * 0.4));
      I[a + X * (b + Y * c)] = l;
      I[nx - 1 - a + X * (b + Y * c)] = o;
    }
    if (n % 12 === 0) yield;
  }
  // One square for every edge the skin crosses, both sides.
  const id = (a, b, c) => (a < 0 || b < 0 || c < 0 || S[a + X * (b + Y * c)] !== now_ ? -1 : I[a + X * (b + Y * c)]);
  const face = (a, b, c, d, flip) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) pile.index.push(a, c, b, a, d, c);
    else pile.index.push(a, b, c, a, c, d);
  };
  for (const [i, j, k] of blocks) for (const side of [0, 1]) for (let c = k; c < k + B; c++) for (let b = j; b < j + B; b++) for (let e = i; e < i + B; e++) {
    const a = side ? nx - 1 - e : e, q = a + X * (b + Y * c), v = G[q] < 0;
    if (a > 0 || !side) {
      if ((G[q + 1] < 0) !== v) face(id(a, b - 1, c - 1), id(a, b, c - 1), id(a, b, c), id(a, b - 1, c), !v);
      if ((G[q + X] < 0) !== v) face(id(a - 1, b, c - 1), id(a - 1, b, c), id(a, b, c), id(a, b, c - 1), !v);
      if ((G[q + X * Y] < 0) !== v) face(id(a - 1, b - 1, c), id(a, b - 1, c), id(a, b, c), id(a - 1, b, c), !v);
    }
  }
}

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const flipX = (v) => [-v[0], v[1], v[2]];

/** A net of points, `f(u, v)`, with its normals taken from its neighbours. `done(p, n, u, v)` gives the rest. */
function net(pile, nu, nv, f, done, { wrap = false, both = true } = {}) {
  const P = [], w = nu + 1;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P.push(f(i / nu, j / nv));
  const ids_ = [[], []];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const l = P[j * w + (i ? i - 1 : wrap ? nu - 1 : 0)], r = P[j * w + (i < nu ? i + 1 : wrap ? 1 : nu)], d = P[Math.max(0, j - 1) * w + i], u = P[Math.min(nv, j + 1) * w + i], p = P[j * w + i];
    let n = cross(add(r, l, -1), add(u, d, -1));
    if (len(n) < 1e-12) n = add(p, P[Math.floor(j ? nv / 2 : 0) * w + i], -1);
    n = mul(n, 1 / (len(n) || 1));
    const a = done(p, n, i / nu, j / nv);
    ids_[0].push(pile.put(p, a.n ?? n, [a.bone, a.next ?? a.bone, 0, 0], [1 - (a.k ?? 0), a.k ?? 0, 0, 0], a.flow, a.what, a.more));
    if (both) ids_[1].push(pile.put(flipX(p), flipX(a.n ?? n), [a.other, a.nextOther ?? a.other, 0, 0], [1 - (a.k ?? 0), a.k ?? 0, 0, 0], [-a.flow[0], a.flow[1], a.flow[2], a.flow[3]], a.what, a.more));
  }
  for (const [s, I] of ids_.entries()) {
    if (!I.length) continue;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = I[j * w + i], b = I[j * w + i + 1], c = I[j * w + w + i + 1], d = I[j * w + w + i];
      if (s) pile.index.push(a, c, b, a, d, c);
      else pile.index.push(a, b, c, a, c, d);
    }
  }
}

/** Turn v about axis k. */
const turned = (v, k, a) => {
  const c = Math.cos(a), s = Math.sin(a), x = cross(k, v), d = dot(k, v) * (1 - c);
  return [v[0] * c + x[0] * s + k[0] * d, v[1] * c + x[1] * s + k[1] * d, v[2] * c + x[2] * s + k[2] * d];
};

/** What the numbers in `what.w` mean. */
const SKIN = 0, EYE = 1, HORN = 2, PLUME = 3, LID = 4, EAR = 5;

function eyes(F, pile, fine) {
  const { eyes: E, at } = F.p, { out, along, up } = E, r = E.r * (fine ? 1 : 1.25), p = add(E.p, out, fine ? 0 : E.r * 0.55 + 0.012), on = (a, b, c) => add(add(mul(out, c), along, a), up, b);
  // The ball: mostly the part you can see.
  const nu = fine > 1 ? 18 : fine ? 10 : 6, nv = fine > 1 ? 10 : fine ? 6 : 3;
  net(pile, nu, nv, (u, v) => {
    const a = -u * Math.PI * 2, t = v * Math.PI * (fine ? 0.62 : 0.5), s = Math.sin(t) * r;
    return add(p, on(Math.cos(a) * s, Math.sin(a) * s, Math.cos(t) * r));
  }, (q) => {
    const n = unit(add(q, p, -1));
    return { n, bone: at.eyeL, other: at.eyeR, flow: [0, 0, 1, 0], what: [0, 0, 1, EYE], more: [dot(n, along), dot(n, up), dot(n, out), 0] };
  }, { wrap: true });
  if (!fine) return;
  // Two lids, each a slice of a slightly bigger ball, hinged at the corners.
  const mu = fine > 1 ? 14 : 8, mv = fine > 1 ? 7 : 4;
  for (const top of [1, 0]) {
    const from = top ? 1.95 : -1.9, to = top ? 0.62 : -0.60, th = r * 0.13;
    net(pile, mu, mv, (u, v) => {
      const a = (u - 0.5) * Math.PI * 0.99, e = v < 0.86 ? mix(from, to, v / 0.86) : to + (top ? -0.02 : 0.02) * (v - 0.86) / 0.14, k = r * (v > 0.99 ? 1.005 : 1.005 + th / r * Math.min(1, 0.55 + 0.45 * Math.cos(a)) * (v < 0.86 ? 1 : 0.8));
      const c = Math.cos(a) * k;
      return add(p, on((top ? -1 : 1) * Math.sin(a) * k * 1.04, Math.sin(e) * c, Math.cos(e) * c));
    }, (q, n, u, v) => {
      const n1 = unit(add(q, p, -1)), rim = v > 0.8 ? (v - 0.8) / 0.2 : 0;
      return { n: unit(add(n1, up, (top ? -0.5 : 0.5) * rim)), bone: top ? at.lidL : at.head, other: top ? at.lidR : at.head, flow: [0, 0, -1, 0], what: [-F.p.long - 0.3 * F.p.hl, 0.4, 1 - rim * 0.25, LID], more: [0, 0, 0.08 + rim * 0.92, 0] };
    });
  }
  if (fine < 2 || !E.lash) return;
  for (let i = 0; i < 9; i++) {
    const a = (i / 8 - 0.42) * 2.1, e = 0.60, c = Math.cos(a) * r * 1.09, root = add(p, on(Math.sin(a) * r * 1.13, Math.sin(e) * c, Math.cos(e) * c)), d = unit(on(Math.sin(a) * 0.8, 0.25, Math.cos(a) + 0.2)), l = r * (0.55 + 0.35 * Math.cos(a * 1.1 + 0.3));
    net(pile, 3, 4, (u, v) => {
      const b = -u * Math.PI * 2, w = r * 0.035 * (1 - v * 0.9), q = add(add(root, d, l * v), up, l * 0.38 * v * v);
      return add(add(q, along, Math.cos(b) * w), up, Math.sin(b) * w);
    }, () => ({ bone: at.lidL, other: at.lidR, flow: [0, 0, -1, 0], what: [0, 0, 1, LID], more: [0, 0, 2, 0] }), { wrap: true });
  }
}

function ears(F, pile, fine) {
  const { ears: E, at, hl } = F.p;
  if (!E) return;
  const { p, dir, l } = E, face = unit(add(E.face, dir, -dot(E.face, dir))), side = cross(dir, face), nu = fine > 1 ? 14 : fine ? 8 : 4, nv = fine > 1 ? 12 : fine ? 7 : 4;
  // The middle of it, bending as it goes, and how wide it is there.
  const mid = (v) => add(add(add(p, dir, (v - 0.10) * l), face, -Math.sin(v * 1.9) * l * 0.05), E.flap ? [0, -1, 0] : side, E.flap ? v * v * l * E.droop : -v * v * l * E.droop * 0.4);
  const wide = (v) => E.w * (E.flap ? 0.45 + 0.75 * Math.sin(Math.min(1, v * 1.02) * 2.75) : Math.sin(Math.PI * Math.min(1, 0.15 + v * 0.85) ** 0.95) ** 0.72 * (1 - 0.12 * v)) * (v > 0.999 ? 0.05 : 1);
  for (const back of [0, 1]) {
    net(pile, nu, nv, (u, v) => {
      const x = (back ? 1 - u : u) * 2 - 1, open = E.flap ? mix(0.9, 0.35, v) : mix(2.4, 0.80, Math.min(1, v * 1.7) ** 0.7), R = wide(v) / open, a = x * open, th = (back ? 1 : -1) * hl * 0.011 * (1 - x * x) ** 0.5 * (1.4 - v);
      const c = mid(v);
      if (E.flap) return add(add(c, side, x * wide(v) + 0.12 * l * v), face, 0.10 * l * (1 - x * x) * (1 - v * 0.6) - 0.05 * l * Math.sin(v * 7 + x * 2) * v + th * -1);
      return add(add(c, side, Math.sin(a) * (R + th)), face, (1 - Math.cos(a)) * R * (E.flap ? 0.5 : 1) - Math.cos(a) * th - R * 0.3);
    }, (q, n, u, v) => {
      const x = (back ? 1 - u : u) * 2 - 1, k = smooth(0.25, 0.75, v);
      return { bone: at.earL, other: at.earR, next: at.tipL, nextOther: at.tipR, k, flow: [...dir, (back ? 0.45 : 0.30 * Math.abs(x) ** 3) * smooth(1, 0.8, v)], what: [-F.p.long - 0.2 * hl, back ? 0.6 : 0, back ? mix(0.7, 1, smooth(0, 0.2, v)) : mix(0.35, 1, smooth(0, 0.7, v)) * mix(0.75, 1, Math.abs(x)), EAR], more: [0, back ? 0 : (E.flap ? 0.12 : 0.85) * (1 - Math.abs(x) ** 3), back ? smooth(0.55, 1, v) * 0.7 : 0.1, 0] };
    });
  }
}

/** A long thin thing, along a line, on both sides of the head or just the once. */
function rod(pile, line, radius, bone, other, give, nu, nv, both = true, flat = null) {
  const at = (v) => line(clamp(v));
  let last = null;
  const frames = [];
  for (let j = 0; j <= nv; j++) {
    const v = j / nv, t = unit(add(at(v + 0.01), at(v - 0.01), -1));
    last = unit(last ? add(last, t, -dot(last, t)) : flat ? add(flat, t, -dot(flat, t)) : cross(t, Math.abs(t[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
    frames.push([at(v), last, cross(t, last)]);
  }
  net(pile, nu, nv, (u, v) => {
    const [c, a, b] = frames[Math.round(v * nv)], q = u * Math.PI * 2, r = radius(v), rx = Array.isArray(r) ? r[0] : r, ry = Array.isArray(r) ? r[1] : r;
    return add(add(c, a, Math.cos(q) * rx), b, Math.sin(q) * ry);
  }, (p, n, u, v) => ({ bone, other, flow: [0, -1, 0, 0], ...give(u, v) }), { wrap: true, both });
}

function extras(F, pile, fine) {
  const { horns: Q, crest: K, fan, tusk, at, hl } = F.p, nu = fine > 1 ? 12 : fine ? 7 : 4, nv = fine > 1 ? 34 : fine ? 14 : 6;
  if (Q) {
    const { p, up, fwd, l, r, style } = Q, back = mul(fwd, -1), x = [1, 0, 0];
    // Little spikes; a curl; a sweep; a pair of handlebars.
    const line = (v) => {
      if (style === 1) {
        const a = v * 4.4 - 0.2, R = l * 0.30 * (1 - v * 0.30);
        return add(add(add(p, up, Math.sin(a) * R + l * 0.02), back, (1 - Math.cos(a)) * R * 0.92 - l * 0.02), x, l * (0.05 * v + 0.30 * v * v));
      }
      if (style === 2) return add(add(add(p, up, l * (0.95 * v - 0.12 * v * v)), back, l * (0.62 * Math.sin(v * 2.0) - 0.30 * v * v * v)), x, l * (0.42 * Math.sin(v * 2.3)));
      if (style === 3) return add(add(add(p, x, l * 1.0 * Math.sin(v * 1.75)), up, l * (0.75 * v * v + 0.02 * v)), fwd, l * 0.55 * v * v);
      return add(add(add(p, up, l * v), back, l * 0.25 * v * v), x, l * 0.22 * v);
    };
    rod(pile, line, (v) => r * (1 - v) ** 0.72 * (1 + (style ? 0.07 : 0) * Math.cos(v * 74) * (1 - v)) * (v < 0.03 ? 1.12 : 1) + 0.0004, at.horn, at.horn, (u, v) => ({ what: [0, 0, mix(0.55, 1, smooth(0, 0.07, v)), HORN], more: [v, 0, smooth(0.5, 1, v) * 0.6, 0] }), nu, nv);
  }
  if (tusk) {
    const line = (v) => add(add(mul(tusk.a, (1 - v) ** 2), tusk.b, 2 * v * (1 - v)), tusk.c, v * v);
    rod(pile, line, (v) => tusk.r * (1 - v ** 2.2) ** 0.7 + 0.0004, at.head, at.head, (u, v) => ({ what: [0, 0, mix(0.6, 1, smooth(0, 0.2, v)), HORN], more: [v, 0, -1, 0] }), Math.max(4, nu - 2), Math.max(4, nv >> 2));
  }
  const plume = (root, d, side, l, w, bend, bone, both, tone) => {
    const n = fine > 1 ? 9 : fine ? 5 : 3;
    const line = (v) => add(add(root, d, l * v), bend, l * v * v);
    rod(pile, line, (v) => [w * Math.max(0.10, Math.sin(Math.PI * Math.min(1, 0.05 + v * 0.95) ** 1.5)) * (v > 0.99 ? 0.1 : 1), w * 0.10 * (1 - v * 0.7)], bone, bone, (u, v) => ({ what: [v, Math.cos(u * Math.PI * 2), mix(0.5, 1, smooth(0, 0.3, v)), PLUME], more: [0, 0, tone, 0] }), fine > 1 ? 8 : 4, n, both, side);
  };
  if (K) {
    const { p, up, fwd, l } = K, n = fine > 1 ? 9 : fine ? 6 : 4;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), a = mix(0.45, -1.15, t), d = unit(add(mul(up, Math.cos(a)), fwd, Math.sin(a))), x = 0.10 * Math.sin(i * 2.4) * hl * 0.25;
      const root = add(add(add(p, fwd, mix(0.10, -0.20, t) * hl), up, (-0.02 - 0.13 * t * t - 0.05 * (1 - t) ** 3) * hl), [1, 0, 0], x);
      plume(root, unit(add(d, [1, 0, 0], x * 3 / hl)), fwd, l * mix(0.62, 0.95, Math.sin(t * 2.6)), l * 0.085, mul(add(up, fwd, 0.9), -0.20), at.crest, false, 0.25);
    }
  }
  if (fan && F.p.two) {
    // Folded wings: they're not for anything. Three rows, longest underneath, lying back along its sides.
    const { rc, yS } = F.p;
    for (let j = 2; j >= 0; j--) for (let i = 0; i < 5; i++) {
      const y = yS + rc * (0.50 - i * 0.23 - j * 0.05), z = 0.165 - j * 0.085 - i * 0.014, up = (y - yS) / rc, x = rc * F.p.wide * Math.sqrt(Math.max(0.05, 1 - up * up)) * [1.03, 1.05, 1.03][j], n = unit([1, up * 0.9, 0]), d = unit([-0.02 - j * 0.06, 0.03 - i * 0.05, -1]);
      plume([x, y, z], unit(add(d, n, -dot(d, n) * 0.9)), unit(cross(n, d)), (0.21 + j * 0.035) * (1 - i * 0.05), 0.050, [-0.035 - 0.02 * j, -0.02, 0], at.loin, true, j === 2 ? 0.30 : j * 0.08);
    }
  }
  if (fan) {
    for (let i = 0; i < fan.n; i++) {
      const t = i / (fan.n - 1) - 0.5, a = t * 1.7, d = unit([Math.sin(a), 0.30 - Math.abs(t) * 0.5, -Math.cos(a)]);
      plume(add(fan.p, [t * 0.05, -Math.abs(t) * 0.03, 0.03]), d, [Math.cos(a), 0, Math.sin(a)], fan.l * (1 - Math.abs(t) * 0.35), 0.050, [0, -0.22, 0], at.tail2, false, 0.05);
    }
  }
}

/** Where to look for it. */
function bounds(p) {
  const lo = [0, -0.02, 9], hi = [0.05, 0, -9];
  for (const c of p.prims) for (const [q, r] of [[c.a, c.ra], [c.b, c.rb]]) {
    hi[0] = Math.max(hi[0], q[0] + r * c.sx + 0.05);
    hi[1] = Math.max(hi[1], q[1] + r + 0.05);
    hi[2] = Math.max(hi[2], q[2] + r + 0.05);
    lo[2] = Math.min(lo[2], q[2] - r - 0.05);
  }
  return [lo, hi];
}

/**
 * The whole animal, to a level of detail: 3 is for a turntable, 2 for standing next to, 1 for across a
 * field, 0 for across a valley. `coat` leaves out whatever hair doesn't grow on.
 */
export function* model(p, detail, coat = false) {
  const cell = [0.086, 0.052, 0.029, 0.0165][detail] * (p.small && detail ? 1.12 : 1), F = new Flesh(p, detail < 2 ? cell * 0.62 : 0), pile = new Pile(), box = bounds(p);
  if (detail < 2) yield* pour(F, pile, cell, box);
  else {
    // The head is cut finer than the rest, and the join is hidden in the neck, where both halves agree.
    const small = cell * p.hl * (detail === 3 ? 1.02 : 1.35) , n = unit(add(p.headAt, p.neckAt[2], -1)), c = dot(n, p.headAt) - 0.30 * p.hl, r = 1.9 * p.hl;
    const side = (P) => dot(n, P) - c, near_ = (P) => P[2] > p.headAt[2] - 0.45 * p.hl && len(add(P, p.headAt, -1)) < r * 1.4;
    yield* pour(F, pile, cell, box, (P, e) => !near_(P) || side(P) < e * 1.2);
    const hb = [[0, Math.max(-0.02, p.headAt[1] - r), p.headAt[2] - 0.45 * p.hl], [0.42 * p.hl, p.headAt[1] + 0.5 * p.hl, box[1][2]]];
    yield* pour(F, pile, small, hb, (P, e) => near_(P) && side(P) > -e * 1.2);
  }
  const fine = Math.max(0, detail - 1);
  if (!coat) {
    if (detail) eyes(F, pile, fine);
    extras(F, pile, fine);
    yield;
  }
  ears(F, pile, fine);
  if (coat) shave(pile);
  return pile;
}

/** Leave only what has hair on it. */
function shave(pile) {
  const out = [], f = pile.flow;
  for (let i = 0; i < pile.index.length; i += 3) {
    const [a, b, c] = [pile.index[i], pile.index[i + 1], pile.index[i + 2]];
    if (f[a * 4 + 3] + f[b * 4 + 3] + f[c * 4 + 3] > 0.12) out.push(a, b, c);
  }
  pile.index = out;
}

/** Do it all now. */
export const finish = (g) => {
  for (;;) {
    const r = g.next();
    if (r.done) return r.value;
  }
};

// ---------------------------------------------------------------- coat

let hair_ = null;
/** A square of hair seen end on: how high each one stands, its shade, and the tufts it falls into. */
function hair() {
  if (hair_) return hair_;
  const S = 256, C = 52, d = new Uint8Array(S * S * 4), at = (i, j, k) => hash3((i + C) % C, (j + C) % C, 900 + k);
  const pts = Array.from({ length: C * C }, (_, q) => at(q % C, Math.floor(q / C), 0)), tuft = (x, y, n, k) => {
    const i = Math.floor(x * n), j = Math.floor(y * n), f = x * n - i, g = y * n - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), h = (a, b) => hash3((a + n) % n, (b + n) % n, 950 + k)[0];
    return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v;
  };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const X = x / S * C, Y = y / S * C, i = Math.floor(X), j = Math.floor(Y), o = (y * S + x) * 4;
    let best = 0, shade = 0.5;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const h = pts[((j + b + C) % C) * C + ((i + a + C) % C)], r = Math.hypot(i + a + h[0] - X, j + b + h[1] - Y), v = (1 - r / 0.92) * (0.45 + 0.55 * h[2]) * 1.5;
      if (v > best) {
        best = v;
        shade = (h[2] * 7.31) % 1;
      }
    }
    d[o] = clamp(best) * 255;
    d[o + 1] = shade * 255;
    d[o + 2] = (tuft(x / S, y / S, 13, 0) * 0.65 + tuft(x / S, y / S, 5, 1) * 0.35) * 255;
    d[o + 3] = (tuft(x / S, y / S, 6, 2) * 0.6 + tuft(x / S, y / S, 23, 3) * 0.4) * 255;
  }
  hair_ = new T.DataTexture(d, S, S, T.RGBAFormat);
  hair_.wrapS = hair_.wrapT = T.RepeatWrapping;
  hair_.magFilter = T.LinearFilter;
  hair_.minFilter = T.LinearMipmapLinearFilter;
  hair_.generateMipmaps = true;
  hair_.anisotropy = 4;
  hair_.needsUpdate = true;
  return hair_;
}

const SAID = /* glsl */`
attribute vec4 aFlow, aWhat, aMore, aBone, aWeight, iA, iB, iC, iP; attribute float iL;
uniform highp sampler2D uPose; uniform vec3 uFur; uniform float uH;`;
/** Where a corner is, and which way it faces, once every joint's had its say. */
const STAND = /* glsl */`
  ivec4 b_ = ivec4(aBone + .5) * 3; int row_ = int(iP.x + .5); vec4 r0_ = vec4(0.), r1_ = vec4(0.), r2_ = vec4(0.);
  #define JOINT(c) if (aWeight.c > .003) { r0_ += texelFetch(uPose, ivec2(b_.c, row_), 0) * aWeight.c; r1_ += texelFetch(uPose, ivec2(b_.c + 1, row_), 0) * aWeight.c; r2_ += texelFetch(uPose, ivec2(b_.c + 2, row_), 0) * aWeight.c; }
  JOINT(x) JOINT(y) JOINT(z) JOINT(w)
  float all_ = aWeight.x + aWeight.y + aWeight.z + aWeight.w; r0_ /= all_; r1_ /= all_; r2_ /= all_;
  vec4 q_ = vec4(position, 1.); vec3 p_ = vec3(dot(r0_, q_), dot(r1_, q_), dot(r2_, q_));
  vec3 n_ = normalize(vec3(dot(r0_.xyz, normal), dot(r1_.xyz, normal), dot(r2_.xyz, normal))), f_ = normalize(vec3(dot(r0_.xyz, aFlow.xyz), dot(r1_.xyz, aFlow.xyz), dot(r2_.xyz, aFlow.xyz)) + 1e-5);
  float long_ = aFlow.w * uFur.x;
  #ifdef HAIR
    // Out, then over, then down: more of each the longer it is.
    p_ += (n_ * (1. - .45 * iL * uFur.y) + (f_ * .85 * uFur.y + vec3(0., -.55, 0.) * uFur.y) * iL) * long_ * iL;
  #else
    p_ += n_ * long_ * uFur.z * iL;
  #endif
  p_.y = max(p_.y, 0.);
  mat3 m_ = mat3(iA.x, iB.x, iC.x, iA.y, iB.y, iC.y, iA.z, iB.z, iC.z);
  p_ = m_ * p_ + vec3(iA.w, iB.w, iC.w); n_ = m_ * n_; f_ = m_ * f_;`;

const PAINT = /* glsl */`
uniform vec3 uC[5]; uniform float uH, uCell; uniform ivec2 uKind; uniform sampler2D uHair; uniform vec3 uFur;
varying vec3 vRest, vRestN, vWorld, vFlow; varying vec4 vLie, vWhat, vMore, vP; varying float vL;
vec4 hairs(vec3 p) {
  vec3 w = pow(abs(normalize(vRestN)), vec3(5.)); w /= w.x + w.y + w.z; p /= uCell;
  return texture2D(uHair, p.zy) * w.x + texture2D(uHair, p.xz) * w.y + texture2D(uHair, p.xy) * w.z;
}
vec3 spots(vec3 p) {
  ivec3 i = ivec3(floor(p)); vec3 f = fract(p); float a = 9., b = 9., id = 0.;
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    ivec3 o = ivec3(x, y, z); vec3 h = hash33(i + o); float d = length(vec3(o) + .15 + .7 * h - f);
    if (d < a) { b = a; a = d; id = fract(h.x * 7.13 + h.y * 3.7); } else if (d < b) b = d;
  }
  return vec3(a, b - a, id);
}
/** How much of the marking there is just here, 0 to 1. */
float marking(vec3 p, float up, float seed) {
  vec3 q = p + vec3(0., 0., seed * 17.);
  if (uKind.y == 1) {
    vec3 s = spots(q * 8.5 + gn(q * 14.) * .35);
    return smoothstep(.02, -.03, s.x - mix(.20, .46, s.z) * smoothstep(-.75, .1, up));
  }
  if (uKind.y == 2) {
    float a = vWhat.x * 9.5 + gn(q * 3.1) * .75 + gn(q * 8.) * .16, w = mix(-.55, .18, smoothstep(-.95, .5, up)) + gn(q * 5.) * .5;
    return smoothstep(-.10, .10, w - cos(a * 6.283));
  }
  if (uKind.y == 3) return smoothstep(-.012, .012, gn(q * 2.1 + 3.) + .35 * gn(q * 5.3) + .09 * gn(q * 19.) - .02);
  return 0.;
}
/** Overlapping leaves of something, each tucked under the one in front: scales, or feathers. */
vec4 tiles(vec3 p, vec3 n, vec3 f, float wide, float reach, out vec2 at) {
  vec3 b = normalize(cross(n, f)); ivec3 i = ivec3(floor(p)); float best = -9., id = 0.; at = vec2(0., -1.);
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    ivec3 c = i + ivec3(x, y, z); vec3 h = hash33(c), q = p - (vec3(c) + .1 + .8 * h);
    float d = dot(q, n); if (abs(d) > .72) continue;
    float u = dot(q, b) / wide, v = dot(q, f) / reach, r = u * u + (v > 0. ? v * v : v * v * .5);
    if (r < 1. && v - d * .02 > best) { best = v; at = vec2(u, v); id = h.x; }
  }
  return vec4(best > -9. ? 1. : 0., id, dot(at, at), 0.);
}`;

const COLOUR = /* glsl */`
{
  float what = floor(vWhat.w + .5), up = vWhat.y, ao = vWhat.z, bare = vMore.y, dark = clamp(vMore.z, 0., 1.), hoof = smoothstep(-.0035, .0035, vMore.x); vec3 p = vRest / uH, c;
  float vCrease = max(0., vWhat.w - floor(vWhat.w + .5)) * 5.; vec4 hr = hairs(vRest); shade_ = ao; rough_ = .92; float tip = 1.; bump_ = vec2(0.); gloss_ = 0.;
  float soft = gn(p * 4. + vP.y * 9.) * .5 + gn(p * 13.) * .25;
  if (what == 1.) { // An eye.
    vec3 e = normalize(vMore.xyz); float r = length(e.xy), a = atan(e.y, e.x);
    float pupil = length(e.xy * vec2(1.0, 1.32 - .30 * step(uH, .5))), iris = smoothstep(.80, .72, r);
    vec3 ir = uC[4] * (1.1 + .9 * gn(vec3(a * 5., r * 3., 1.)) + .8 * smoothstep(.35, .0, abs(r - .56)) * smoothstep(.3, -.6, e.y)) * 1.35;
    c = mix(vec3(.055, .036, .028), ir, iris); c *= mix(.25, 1., smoothstep(.79, .66, r) + (1. - iris)); c = mix(c, vec3(.004, .0035, .004), smoothstep(.72, .56, pupil));
    rough_ = .06; gloss_ = 1.; shade_ = 1.;
  } else if (what == 2.) { // A horn.
    float v = vMore.x; c = mix(uC[3], uC[2] * .75, smoothstep(.9, .1, v) * .6) * (.75 + .5 * gn(vec3(p.xz * 60., p.y * 9.)) + .25 * sin(v * 74.)); if (vMore.z < 0.) c = vec3(.80, .74, .60) * (.9 + .2 * hr.a); c *= mix(1., .35, max(vMore.z, 0.)); rough_ = .42;
  } else if (what == 3.) { // A feather all on its own.
    float v = vWhat.x, u = vWhat.y, m = marking(p, 0., vP.y); c = mix(uC[0], uC[1], max(smoothstep(.55, .8, v) * .85, vMore.z)); c = mix(c, uC[2], uKind.y == 2 ? step(.5, fract(v * 4.)) * .5 : uKind.y == 1 ? smoothstep(.12, .08, abs(length(vec2(u * .16, v - .82)) - .02)) : 0.);
    c *= .80 + .35 * sin((v * 60. - abs(u) * 9.)) * .5 + .1; c = mix(c, c * .5 + .1, smoothstep(.10, .04, abs(u))); rough_ = .6;
  } else {
    // Dark on top, pale underneath, dark at the ends: most things are.
    float under = smoothstep(-.10, -.80, up + soft * .5), back = smoothstep(.55, 1.05, up + soft * .5);
    c = uC[0] * (1. + soft * .35); float m = marking(p, up, vP.y);
    c = mix(c, uC[2], under * mix(.85, .45, smoothstep(.05, .15, vWhat.x) * smoothstep(.35, .7, abs(vFlow.y)))); c = mix(c, uC[1] * 1.25, back * (uKind.y == 3 ? 0. : .38));
    if (uKind.y == 3 && uC[0].g > .42) c = mix(c, uC[1] * 1.3, .85); c = mix(c, uKind.y == 3 ? uC[2] : uC[1], m * (1. - under * (uKind.y == 3 ? 0. : .85)) * .95);
    c = mix(c, uC[1], smoothstep(.15, 1., dark + soft * .2) * .72); if (vMore.z < -.1) c = mix(c, uC[2], .8);
    if (vWhat.w > 3.5 && vMore.z > 1.5) c = uC[1] * .25;
    if (what == 5.) c = mix(c * (.72 + .55 * hr.a), mix(uC[2], vec3(.62, .30, .24), .55), smoothstep(.1, .8, bare));
    else {
      vec3 skin = mix(uC[3], uC[1], .35) * (.8 + .5 * hr.a); float s = smoothstep(.25, .75, bare);
      c = mix(c, skin, s * (what == 4. ? 0. : 1.)); rough_ = mix(rough_, uKind.x > 1 ? .55 : .38, s); if (what == 4.) { c *= mix(.62, 1.10, hr.r) * mix(.8, 1.15, hr.g) * (.86 + .14 * sin(vMore.z * 60.)); c = mix(c, uC[1] * .3, smoothstep(.35, .9, vMore.z)); }
      bool plates_ = uKind.x > 1 && hoof < .5;
      if (plates_) {
        // Scales, all over; or feathers, except on the legs, which are scales again.
        float leg = smoothstep(.4, .6, bare), big = uKind.x == 3 ? mix(1., .42, leg) : mix(.62, .5, leg); vec2 at; vec3 n = normalize(vRestN), f = normalize(vFlow - n * dot(vFlow, n) + 1e-4);
        float size = .052 * big * vLie.x;
        vec4 t = tiles(p / size, n, f, uKind.x == 3 && leg < .5 ? .62 : .74, uKind.x == 3 && leg < .5 ? 1.25 : .95, at);
        float edge = smoothstep(1., .72, t.z), feather = (uKind.x == 3 && leg < .5) ? 1. : 0.;
        c *= mix(.78, 1., t.x) * mix(.86, 1.16, t.y) * mix(.52, 1., edge);
        float pale = smoothstep(.55, .95, at.y) * edge; c = mix(c, mix(c, uC[2], .35), pale * mix(.35, .55, feather));
        c *= 1. - feather * (.16 * (.5 + .5 * sin(at.y * 26. - abs(at.x) * 13.)) + .22 * smoothstep(.10, .03, abs(at.x)));
        bump_ = vec2(at.x * mix(.55, .30, feather), -.30 + at.y * mix(.25, .1, feather)) * t.x * vLie.y; rough_ = mix(mix(.46, .74, feather), .5, leg);
      }
    }
    c = mix(c, uC[3] * (.7 + .6 * gn(vec3(p.xz * 40., p.y * 160.)) + .25 * hr.a), hoof); rough_ = mix(rough_, .45, hoof);
    // The hair itself.
    float hairy = uKind.x < 2 ? smoothstep(0., .25, vLie.w) * (1. - hoof) : 0.;
    if ((uH > 2.2 && uKind.x == 0) || vCrease > .05) {
      vec3 w = vRest * 3.2; float a = abs(gn(w * vec3(1., 2.6, 1.))) + .6 * abs(gn(w * vec3(2.4, 6., 2.4) + 4.)), b = abs(gn((w + vec3(0., .05, 0.)) * vec3(1., 2.6, 1.))) + .6 * abs(gn((w + vec3(0., .05, 0.)) * vec3(2.4, 6., 2.4) + 4.));
      float ring = vCrease * sin(vWhat.x * uH * 95.); bump_ += vec2(0., (b - a) * (what == 5. ? 2.6 : 1.25) * vLie.z) + vec2(0., ring * .34); c *= mix(.80, 1.05, smoothstep(.0, .20, a)); rough_ = .8;
    }
    #ifdef HAIR
      if (uFur.y > .5) { // Longer than it's wide, so it needs to be seen as more than dots.
        vec3 lay = normalize(vFlow - vRestN * dot(vFlow, vRestN) + 1e-4) * uCell * .019; hr.r = max(hr.r, max(hairs(vRest - lay).r, hairs(vRest + lay).r)); }
      float stand = hr.r * mix(1., .35 + 1.1 * hr.b, uFur.y), a = clamp((stand - vL) / max(fwidth(stand) * .8, .02) + .5, 0., 1.);
      if (a < CUT || vLie.w < .06) discard; diffuseColor.a = a;
      c *= mix(1., mix(.72, 1.28, hr.g), .75) * mix(.42, 1.14, pow(vL, .7)); c = mix(c, c * 1.15 + .012, smoothstep(.6, 1., vL)); shade_ = mix(ao * .75, 1., vL * .7);
    #else
      c *= mix(1., mix(.62, 1.22, hr.r) * mix(.85, 1.12, hr.g), hairy * vLie.z);
      if (uFur.y > .5 && hairy > .1) { vec3 lay = normalize(vFlow - vRestN * dot(vFlow, vRestN) + 1e-4) * uCell * .10; float lock_ = 0.; for (int i = -2; i < 3; i++) lock_ += hairs((vRest + lay * float(i)) * .8).b; c *= mix(1., .28 + 1.25 * smoothstep(.25, .75, lock_ * .2), hairy); }
      if (what == 0.) c *= mix(1., .82 + .3 * hr.a, .6);
    #endif
  }
  diffuseColor.rgb = max(c, 0.) * vP.w;
}`;

/** One material for the skin and one for the hair standing on it. Both take every recipe there is. */
function coatOf(tier, hairy) {
  const u = {
    uPose: { value: null }, uC: { value: Array.from({ length: 5 }, () => new T.Vector3()) }, uH: { value: 1 }, uCell: { value: 0.2 }, uKind: { value: [0, 0] }, uHair: { value: hair() }, uFur: { value: new T.Vector3() },
  };
  const m = new T.MeshStandardMaterial({ roughness: 1, metalness: 0, alphaToCoverage: hairy && tier.msaa > 0 });
  m.defines = { ...m.defines, ...(hairy ? { HAIR: 1, CUT: tier.msaa > 0 ? '.12' : '.5' } : {}) };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, AIR, u);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${SAID} varying vec3 vRest, vRestN, vWorld, vFlow, vLieV; varying vec4 vLie, vWhat, vMore, vP; varying float vL;`)
      .replace('#include <beginnormal_vertex>', `${STAND}\nvec3 objectNormal = n_;`)
      .replace('#include <begin_vertex>', 'vec3 transformed = p_;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vWorld = (modelMatrix * vec4(transformed, 1.)).xyz; vRest = position; vRestN = normal; vFlow = aFlow.xyz; vWhat = aWhat; vMore = aMore; vP = iP; vL = iL; vLieV = normalMatrix * f_;
        float far_ = length(mvPosition.xyz) / uH; vLie = vec4(1., smoothstep(14., 5., far_), smoothstep(16., 4., far_), aFlow.w);`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${HAZE}\n${NOISE}\n${PAINT}\nvarying vec3 vLieV; float shade_, rough_, gloss_; vec2 bump_;`)
      .replace('#include <color_fragment>', `
        if (vP.z < 1. && hash33(ivec3(gl_FragCoord.xy, 7)).x > vP.z) discard;
        ${COLOUR}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rough_;')
      .replace('#include <normal_fragment_maps>', 'if (bump_ != vec2(0.)) { vec3 f1 = normalize(vLieV - normal * dot(vLieV, normal) + 1e-5), b1 = cross(normal, f1); normal = normalize(normal + b1 * bump_.x + f1 * bump_.y); }')
      .replace('#include <aomap_fragment>', `
        reflectedLight.indirectDiffuse *= shade_; reflectedLight.indirectSpecular *= shade_ * shade_; reflectedLight.directDiffuse *= mix(.55, 1., shade_);
        #if NUM_HEMI_LIGHTS > 0
          { vec3 to_ = normalize(geometryViewDir + .4 * (viewMatrix * vec4(0., 1., 0., 0.)).xyz); reflectedLight.indirectDiffuse += getHemisphereLightIrradiance(hemisphereLights[0], to_) * .55 * saturate(dot(normal, to_)) * shade_ * BRDF_Lambert(material.diffuseContribution); }
          if (gloss_ > .5) { // The bit of an eye that says somebody's in.
            vec3 r_ = reflect(-geometryViewDir, normal); vec3 sky_ = getHemisphereLightIrradiance(hemisphereLights[0], (viewMatrix * vec4(0., 1., 0., 0.)).xyz) * RECIPROCAL_PI;
            #if NUM_DIR_LIGHTS > 0
              sky_ += directionalLights[0].color * .05;
            #endif
            reflectedLight.indirectSpecular += sky_ * (smoothstep(.90, .95, dot(r_, normalize(vec3(-.42, .72, .55)))) * 1.6 + smoothstep(.96, .985, dot(r_, normalize(vec3(.45, -.30, .84)))) * .06);
          }
        #endif`)
      .replace('#include <fog_fragment>', 'gl_FragColor.rgb = applyHaze(gl_FragColor.rgb, vWorld);');
  };
  m.customProgramCacheKey = () => `beast-${hairy}`;
  m.userData.u = u;
  return m;
}

/** What casts its shadow. */
function shadowOf(u) {
  return new T.ShaderMaterial({
    glslVersion: T.GLSL3, uniforms: u, side: T.DoubleSide,
    vertexShader: `precision highp float; precision highp int; ${SAID} void main() { ${STAND} gl_Position = projectionMatrix * modelViewMatrix * vec4(p_, 1.); }`,
    fragmentShader: 'precision highp float; out vec4 col; void main() { col = vec4(1.); }',
  });
}

function dress(u, p, tint = null) {
  const r = p.recipe, cs = tint ?? COLOURS[r.hue].map(linear);
  cs.forEach((c, i) => u.uC.value[i].set(...c));
  u.uH.value = p.H;
  u.uCell.value = [0.105, 0.17, 0.24, 0.36][r.size] * (r.coat === 1 ? 2.2 : 1);
  u.uKind.value = [r.coat, r.mark];
  u.uFur.value.set(p.fur * p.H, r.coat === 1 ? 1 : 0.30, r.coat === 1 ? 0.55 : 0.30);
}

// ---------------------------------------------------------------- how it moves

const MOST = 64; // joints
const near = (x, to, dt, rate) => to + (x - to) * Math.exp(-dt * rate);
const wrap = (x) => x - Math.floor(x);

/** m = Ry(y) Rx(x) Rz(z), nine numbers. */
function turn3(m, x, y, z) {
  const a = Math.cos(x), b = Math.sin(x), c = Math.cos(y), d = Math.sin(y), e = Math.cos(z), f = Math.sin(z);
  m[0] = c * e + d * b * f; m[1] = d * b * e - c * f; m[2] = d * a;
  m[3] = a * f; m[4] = a * e; m[5] = -b;
  m[6] = c * b * f - d * e; m[7] = d * f + c * b * e; m[8] = c * a;
  return m;
}
function times(m, a, b) {
  for (let i = 0; i < 9; i += 3) for (let j = 0; j < 3; j++) m[i + j] = a[i] * b[j] + a[i + 1] * b[3 + j] + a[i + 2] * b[6 + j];
  return m;
}
function about(m, k, a) {
  const c = Math.cos(a), s = Math.sin(a), t = 1 - c, [x, y, z] = k;
  m[0] = c + x * x * t; m[1] = x * y * t - z * s; m[2] = x * z * t + y * s;
  m[3] = x * y * t + z * s; m[4] = c + y * y * t; m[5] = y * z * t - x * s;
  m[6] = x * z * t - y * s; m[7] = y * z * t + x * s; m[8] = c + z * z * t;
  return m;
}
const M1 = new Float64Array(9), M2 = new Float64Array(9), M3 = new Float64Array(9), TAU = Math.PI * 2;

/** When each leg goes, as a part of the whole stride. */
const GAITS = {
  walk: { h: [0, 0.5], m: [0.12, 0.62], f: [0.25, 0.75] }, trot: { h: [0, 0.5], m: [0.5, 0], f: [0.5, 0] }, run: { h: [0, 0.12], m: [0.30, 0.38], f: [0.52, 0.62] }, two: { h: [0, 0.5] }, six: { h: [0, 0.5], m: [0.5, 0], f: [0, 0.5] },
};

/**
 * One animal's joints. Feet are put down and left where they were put, in its own coordinates, until
 * it's their turn again; everything above has to make do.
 */
class Rig {
  constructor(p, seed = 0.5) {
    this.seed = seed;
    this.t = seed * 100;
    this.phase = seed;
    this.v = this.w = 0;
    this.f = { graze: 0, alert: 0, curious: 0, happy: 0, fright: 0, run: 0, trot: 0, go: 0 };
    this.look = { yaw: 0, pitch: 0, on: 0, ty: 0, tp: 0, vy: 0, vp: 0 };
    this.blink = 1 + seed * 3;
    this.shut = 0;
    this.flick = [2 * seed, 3 * seed + 1];
    this.ear = [0, 0];
    this.bounce = { y: 0, v: 0 };
    this.jump = 0;
    this.lean = 0;
    this.sink = 0;
    this.load(p);
  }

  load(p) {
    const n = p.bones.length, H = p.H, was = this.p;
    this.p = p;
    this.n = n;
    this.rest = new Float64Array(n * 3);
    p.bones.forEach((b, i) => this.rest.set(b.p.map((v) => v * H), i * 3));
    this.P = new Float64Array(n * 3);
    this.R = Array.from({ length: n }, () => new Float64Array([1, 0, 0, 0, 1, 0, 0, 0, 1]));
    this.S = new Float64Array(n).fill(1);
    this.par = p.bones.map((b) => b.parent);
    this.leg = p.yS * H;
    const A = p.at;
    this.legs = [];
    for (const f of p.feet) for (const s of [0, 1]) {
      const J = f.J.map((q) => [(s ? -1 : 1) * q[0] * H, q[1] * H, q[2] * H]), ids_ = ['a', 'b', 'c', 'd'].map((q) => A[`${f.id}${q}${s ? 'R' : 'L'}`]);
      const seg = [0, 1, 2, 3].map((i) => { const y = J[i + 1][1] - J[i][1], z = J[i + 1][2] - J[i][2]; return { y, z, l: Math.hypot(y, z), a: Math.atan2(-y, z) }; });
      const sf = [J[3][1] - J[0][1], J[3][2] - J[0][2]], ek = Math.atan2(-(J[3][1] - J[1][1]), J[3][2] - J[1][2]);
      const old = was && this.old?.find((q) => q.id === f.id && q.s === s);
      this.legs.push({
        id: f.id, s, fore: f.fore, pad: f.pad, kind: f.kind, J, ids: ids_, par: this.par[ids_[0]], seg, d0: Math.hypot(...sf), a0: Math.atan2(-sf[0], sf[1]), side: Math.sign(wrapA(seg[1].a - ek)) || 1, lean0: Math.atan2(J[4][0] - J[0][0], J[0][1] - J[4][1]),
        x: J[4][0], y: 0, z: J[4][2], from: [J[4][0], J[4][2]], air: old?.air ?? false, u: old?.u ?? 1, off: old?.off ?? 0, heel: 0,
      });
    }
    this.old = this.legs;
    // How long a leg is when it's as straight as it goes.
    this.span = Math.min(...this.legs.map((l) => (l.seg[0].l + l.seg[1].l + l.seg[2].l) * 0.975 + l.seg[3].l * 0.92 - (l.J[0][1] - this.leg)));
    this.reach();
  }

  /** How far it has to bend to get its nose on the floor. Worked out once, by trying. */
  reach() {
    const { p } = this, H = p.H, tip = p.at.trunk1 !== undefined ? p.tail && p.bones[p.at.trunk4].p : null, N = p.neckAt, e = [0, 1, 2].map((i) => Math.atan2(N[i + 1][1] - N[i][1], N[i + 1][2] - N[i][2])), l = [0, 1, 2].map((i) => Math.hypot(N[i + 1][1] - N[i][1], N[i + 1][2] - N[i][2]));
    this.rise = e;
    const mz = add(p.muzzle, p.headAt, -1), ml = Math.hypot(mz[1], mz[2]), ma = Math.atan2(mz[1], mz[2]), hang = tip ? p.headAt[1] - tip[1] - 0.02 : 0;
    const low = (k) => {
      const chest = (p.two ? -1.05 * k : -0.42 * smooth(0.55, 1, k)), piv = p.bones[p.at.pelvis].p;
      let y = piv[1] + (N[0][1] - piv[1]) * Math.cos(chest) + (N[0][2] - piv[2]) * Math.sin(chest);
      const th = [0, 1, 2].map((i) => mix(e[i], [-0.85, -1.15, -1.25][i], Math.min(1, k * 1.25)));
      th.forEach((a, i) => { y += Math.sin(a) * l[i]; });
      const head = mix(ma, tip ? -0.6 : -1.15, Math.min(1, k * 1.3));
      return { y: tip ? y - hang * 0.95 : y + Math.sin(head) * ml, th, head: head - ma, chest };
    };
    let a = 0, b = 1;
    for (let i = 0; i < 18; i++) {
      const m = (a + b) / 2;
      if (low(m).y > 0.02) a = m;
      else b = m;
    }
    const got = low(b);
    this.bow = { neck: got.th.map((v, i) => e[i] - v), head: -got.head, chest: -got.chest, short: got.y > 0.08 };
  }

  /** `want`: { speed, turn, look: [x, y, z] in its own coordinates, or null, mood }. */
  step(dt, { speed = 0, turn = 0, look = null, mood = 'idle' }) {
    dt = Math.min(dt, 0.12);
    const { p, f, leg: L } = this, t = (this.t += dt), H = p.H, root = Math.sqrt(9.81 * L), quick = 1 / Math.sqrt(H / 0.9);
    this.v = near(this.v, speed, dt, 9);
    this.w = near(this.w, turn, dt, 8);
    if (mood === 'startled' && this.mood !== 'startled') {
      this.jump = 1;
      this.ear[0] = this.ear[1] = 1;
    }
    if (mood === 'happy' && this.mood !== 'happy') this.jump = 0.8;
    this.mood = mood;
    this.jump = Math.max(0, this.jump - dt * 2.6 * Math.min(1.6, quick));
    for (const [k, on, r] of [['graze', mood === 'graze' && speed < 0.45 * root, 2.6], ['curious', mood === 'curious', 3], ['happy', mood === 'happy', 4], ['fright', mood === 'startled', 9], ['alert', look && mood !== 'graze', 4]]) f[k] = near(f[k], on ? 1 : 0, dt, r * Math.min(1.3, quick ** 0.5));
    const v = Math.abs(this.v), Fr = v * v / (9.81 * L), hop = p.small && !p.two;
    f.trot = near(f.trot, Fr > 0.30 ? 1 : 0, dt, 5);
    f.run = near(f.run, (hop ? Fr > 0.05 : Fr > (p.two ? 9 : 2.0)) ? 1 : 0, dt, 5);
    f.go = near(f.go, v > 0.03 * root || Math.abs(this.w) > 0.15 ? 1 : 0, dt, 7);

    // The stride.
    const stride = L * (hop ? 1.5 : 2.15) * Math.max(0.05, Fr) ** 0.30, duty = mix(mix(p.two ? 0.60 : 0.63, p.two ? 0.42 : 0.46, f.trot), hop ? 0.36 : 0.27, f.run), turning = Math.abs(this.w) * p.zF * H * 0.8, freq = Math.max(v, turning) / stride;
    this.phase = wrap(this.phase + freq * dt * Math.sign(this.v || 1));
    this.freq = freq;
    const A = p.two ? GAITS.two : p.six ? GAITS.six : GAITS.walk, B = p.two ? GAITS.two : p.six ? GAITS.six : GAITS.trot, C = p.two ? GAITS.two : GAITS.run;
    // Long steps need bent knees.
    this.sink = near(this.sink, clamp(Math.hypot(L, v * duty / Math.max(freq, 0.25) * 0.5) - this.span, 0, L * 0.09) * f.go, dt, 8);
    const hold = duty / Math.max(freq, 0.25), moving = f.go > 0.25 && freq > 0.05, lift = L * mix(mix(0.085, 0.16, f.trot), 0.24, f.run) * (this.legs[0].pad ? 0.8 : 1);
    let up = 0;
    for (const l of this.legs) if (l.air) up++;
    for (const [i, l] of this.legs.entries()) {
      const o = mix(A[l.id][l.s] + 0, A[l.id][l.s] + short_(B[l.id][l.s] - A[l.id][l.s]), f.trot), off = o + short_(C[l.id]?.[l.s] - o) * f.run, ph = wrap(this.phase + off);
      const hx = l.J[4][0] * mix(1, 0.55, Math.max(f.trot * 0.6, f.run) * (p.two ? 1.4 : 1) * f.go), hz = l.J[4][2];
      // The ground goes by underneath.
      if (!l.air) {
        const c = this.w * dt;
        l.x -= l.z * c;
        l.z += l.x * c - this.v * dt;
      }
      const reach = clamp(hold / 2, 0, 1.2), limit = L * 0.72, tz = hz + clamp(this.v * reach, -limit, limit), tx = hx - this.w * reach * tz * -1 * 0.9;
      const lost = Math.hypot(l.x - hx, l.z - hz);
      if (!l.air) {
        const due = moving ? ph >= duty && (l.u !== -1 || lost > L * 0.8) : lost > L * 0.07 && up < 1 && !this.legs.some((q) => q.air);
        if (due || (moving && lost > L * 0.95)) {
          l.air = true;
          l.u = 0;
          l.from = [l.x, l.z];
          up++;
        } else if (moving && ph < duty) l.u = 1;
        l.y = 0;
        // Up on its toes at the end of the step.
        const late = clamp((hz - l.z) / Math.max(L * 0.32, 0.01));
        l.heel = near(l.heel, late * late * mix(0.35, 0.75, f.trot) * f.go, dt, 18);
      }
      if (l.air) {
        const q = moving ? (ph >= duty ? (ph - duty) / (1 - duty) : 1) : 0, least = dt / clamp(0.42 / quick, 0.18, 0.7);
        l.u = Math.max(l.u + (moving ? dt * 0.8 : least), Math.min(q, l.u + dt * 14));
        if (l.u >= 1) {
          l.u = moving ? -1 : 1;
          l.air = false;
          l.x = moving ? tx : hx;
          l.z = moving ? tz : hz;
          l.y = 0;
        } else {
          const e = l.u * l.u * (3 - 2 * l.u), g = moving ? 1 : 0.45;
          l.x = mix(l.from[0], moving ? tx : hx, e);
          l.z = mix(l.from[1], moving ? tz : hz, e);
          l.y = lift * g * Math.sin(Math.PI * Math.min(1, l.u * 1.12) ** 0.85) * (l.fore ? 1 : 0.85);
          l.y = Math.max(0, l.y);
          l.heel = near(l.heel, Math.sin(Math.PI * Math.min(1, l.u * 1.25)) * mix(0.7, 1.25, Math.max(f.trot, f.run)) * (l.pad ? 0.5 : 1) * g, dt, 26);
        }
      }
    }

    // What it's looking at.
    const K = this.look;
    let ty = 0, tp = 0, on = 0;
    if (look) {
      const h = p.headAt, dx = look[0], dy = look[1] - h[1] * H, dz = look[2] - h[2] * H, far = Math.hypot(dx, dz), a = Math.atan2(dx, dz), most = [1.25, 1.7, 2.1, 2.3][p.recipe.neck];
      ty = Math.abs(a) > 2.85 ? K.ty : clamp(a, -most, most);
      tp = clamp(Math.atan2(-dy, far), -0.75, 0.95);
      on = 1;
    } else if (f.go > 0.5) ty = clamp(this.w * 0.7, -0.8, 0.8);
    else {
      // Nothing in particular.
      const s = Math.floor(t * 0.21 + this.seed * 7), r = hash3(s, Math.floor(this.seed * 9999), 31);
      ty = (r[0] - 0.5) * 1.5 * (r[2] > 0.35 ? 1 : 0.1);
      tp = (r[1] - 0.45) * 0.35;
      on = 0.4;
    }
    const sp = 5.5 * Math.min(1.4, quick ** 0.6) * (f.fright > 0.3 ? 2 : 1);
    K.ty = ty;
    // A head doesn't start or stop all at once.
    K.vy = near(K.vy, clamp((ty - K.yaw) * sp, -6, 6), dt, 12);
    K.vp = near(K.vp, clamp((tp - K.pitch) * sp, -5, 5), dt, 12);
    K.yaw += K.vy * dt;
    K.pitch += K.vp * dt;
    K.on = near(K.on, on, dt, 4);

    // Ears, eyelids.
    for (const s of [0, 1]) {
      this.flick[s] -= dt;
      if (this.flick[s] < 0) {
        this.flick[s] = 1.5 + hash3(Math.floor(t * 10), s, 5)[0] * 5;
        this.ear[s] = 1;
      }
      this.ear[s] = Math.max(0, this.ear[s] - dt * 3.2);
    }
    this.blink -= dt * (1 + f.happy);
    if (this.blink < 0) this.blink = 1.2 + hash3(Math.floor(t * 10), Math.floor(this.seed * 999), 6)[0] * 4.6;
    this.shut = this.blink < 0.20 ? Math.sin(this.blink / 0.20 * Math.PI) ** 0.7 : 0;
  }

  /** Work out where every joint is. */
  pose() {
    const { p, P, R, S, rest, f, leg: L, look: K } = this, H = p.H, A = p.at, t = this.t, a = this.phase * TAU, go = f.go, s2 = Math.sin(a * 2), quick = 1 / Math.sqrt(H / 0.9), run = f.run * go, trot = f.trot * go * (1 - f.run), walk = go * (1 - f.trot) * (1 - f.run);
    const D = (p.zF - p.zR) * H, breath = Math.sin(t * 1.7 * quick), J = this.jump, hop = Math.sin(Math.min(1, (1 - J) * 1.7) * Math.PI) * (J > 0 ? 1 : 0);
    const scared = f.fright, joy = f.happy, bow = f.graze;
    let y = L * (0.012 * s2 * walk + 0.030 * Math.sin(a * 2 + 0.6) * trot + 0.055 * Math.sin(a + 1.0) * run) + breath * 0.0015 * H - L * 0.035 * scared * (1 - go) - this.sink;
    y += hop * L * (scared > 0.3 ? 0.10 : 0.14 * joy) * (p.recipe.size === 3 ? 0.35 : 1);
    this.lift = hop * L * (scared > 0.3 ? 0.10 : 0.14 * joy) * 0.8 * (p.recipe.size === 3 ? 0 : 1);
    const pitch = p.two ? 0.05 * go + 0.06 * scared + 0.18 * bow * 0 : 0.012 * Math.sin(a * 2) * walk + 0.10 * Math.sin(a - 0.3) * run - 0.04 * scared, roll = (p.two ? 0.055 : 0.028) * Math.sin(a + 0.6) * (walk + trot * 0.4) + 0.016 * Math.sin(t * 0.5 + this.seed * 9) * (1 - go), sway = (p.two ? 0.05 : 0.022) * L * Math.sin(a + 0.6) * walk + Math.sin(t * 0.43 + this.seed * 5) * 0.012 * L * (1 - go);
    const bend = clamp(this.w * 0.22, -0.3, 0.3) + 0.045 * Math.sin(a) * walk, flex = 0.17 * Math.sin(a + 0.5) * run, bowed = this.bow.chest * bow;
    const put = (i, x, yy, z) => { P[i * 3] = x; P[i * 3 + 1] = yy; P[i * 3 + 2] = z; };
    /** A joint hung on another. */
    const hang = (i, from = this.par[i]) => {
      const m = R[from], x = rest[i * 3] - rest[from * 3], b = rest[i * 3 + 1] - rest[from * 3 + 1], c = rest[i * 3 + 2] - rest[from * 3 + 2];
      put(i, P[from * 3] + m[0] * x + m[1] * b + m[2] * c, P[from * 3 + 1] + m[3] * x + m[4] * b + m[5] * c, P[from * 3 + 2] + m[6] * x + m[7] * b + m[8] * c);
    };
    // Back.
    put(A.pelvis, sway, rest[A.pelvis * 3 + 1] + y + Math.sin(pitch) * D * 0.5 + (p.two ? 0 : Math.sin(bowed) * D * 0.10), rest[A.pelvis * 3 + 2]);
    turn3(R[A.pelvis], pitch + flex + bowed * (p.two ? 1 : 0.85), -bend, roll);
    hang(A.loin);
    turn3(R[A.loin], pitch + bowed, 0, roll * 0.3);
    hang(A.chest);
    turn3(R[A.chest], pitch - flex * 0.8 + bowed * 0.95, bend, -roll * 0.7);
    S[A.loin] = 1 + breath * 0.007 * (1 + run);

    // Neck and head: said in the world's terms, so the head stays level when the body doesn't.
    const G = this.bow, tall = p.recipe.neck, nod = walk * 0.05 * Math.sin(a * 2 + 1.2) + run * 0.10 * Math.sin(a + 0.9) + trot * 0.02 * Math.sin(a * 2);
    const lookP = K.pitch * K.on, lookY = K.yaw * mix(1, 0.35, bow), wake = Math.max(f.alert * 0.6, scared) * (1 - bow), nosy = f.curious * (1 - bow), sniff = bow * 0.05 * Math.sin(t * 1.3 * quick + this.seed * 8), forth = go * (tall < 3 ? 0.10 : 0.16) + run * 0.22;
    let yaw = 0, prev = 0;
    for (let i = 0; i < 3; i++) {
      const n = A[`neck${i + 1}`], share = [0.18, 0.24, 0.26][i];
      yaw += lookY * share + Math.sin(t * 0.37 + this.seed * 20 + i) * 0.02;
      const th = G.neck[i] * bow + (nod + forth) * [1, 0.9, 0.7][i] - wake * [0.24, 0.16, 0.05][i] * (tall ? 1 : 0.4) + nosy * ([0.50, 0.42, 0.25][i] * (tall ? 1 : 0.5) + lookP * 0.35) + lookP * [0.05, 0.18, 0.28][i] + sniff - hop * joy * 0.10;
      turn3(M1, th, yaw + bend, Math.sin(t * 0.31 + i) * 0.012);
      R[n].set(M1);
      hang(n, i ? A[`neck${i}`] : A.chest);
      prev = th;
    }
    const tilt = f.curious * 0.30 * Math.sin(Math.floor(t * 0.5 + this.seed * 3) * 2.4) + joy * 0.16 * Math.sin(t * 3.1 * quick);
    this.tilt = near(this.tilt ?? 0, tilt, 1 / 60, 5);
    const hp = G.head * bow + lookP * 0.95 * (1 - bow) + nod * 0.4 - wake * 0.05 + sniff + (go * 0.04 - run * 0.10) + joy * 0.07 * Math.sin(t * 5 * quick) - nosy * 0.12;
    hang(A.head, A.neck3);
    turn3(R[A.head], hp, yaw + lookY * 0.32 + bend, this.tilt);
    const Rh = R[A.head], from = (i, rx, ry, rz, base = Rh) => { hang(i); times(R[i], base, turn3(M1, rx, ry, rz)); };
    const chew = (bow > 0.6 || (this.mood === 'idle' && hash3(Math.floor(t * 0.13), Math.floor(this.seed * 99), 8)[0] > 0.55 && go < 0.3 && !p.two)) ? 1 : 0;
    this.chew = near(this.chew ?? 0, chew, 1 / 60, 3);
    from(A.jaw, this.chew * (0.05 + 0.05 * Math.sin(t * 6.5 * quick ** 0.6)) + scared * 0.05 + joy * 0.10, this.chew * 0.07 * Math.sin(t * 6.5 * quick ** 0.6 + 1), 0);

    // Trunk.
    if (A.trunk1 !== undefined) {
      const reach = nosy + joy * 0.8, lazy = 1 - reach;
      let x = 0, z = 0;
      for (let i = 0; i < 4; i++) {
        const n = A[`trunk${i + 1}`];
        x += lazy * (0.06 * Math.sin(t * 1.1 * quick - i * 0.8 + this.seed * 9)) - reach * [0.55, 0.62, 0.45, -0.15][i] + bow * [0.05, 0.08, 0.35 + 0.25 * Math.sin(t * 1.9 * quick), 0.65 + 0.3 * Math.sin(t * 1.9 * quick - 0.6)][i];
        z += (0.05 + 0.05 * bow) * Math.sin(t * 0.8 * quick - i * 0.7 + this.seed * 4) * (i + 1) * 0.7;
        hang(n);
        times(R[n], turn3(M2, hp * (0.35 * (3 - i) / 3) + x, yaw + lookY * 0.32 + bend, 0), turn3(M1, 0, 0, z));
      }
    }

    // Eyes, lids, ears.
    const E = p.eyes, wide = scared * 0.22 + f.curious * 0.10, droop = clamp(0.10 * (1 - f.alert) + bow * 0.22 + joy * 0.30 * (0.6 + 0.4 * Math.sin(t * 2)) - wide, -0.2, 0.6), shut = Math.max(droop * (1 - this.shut), this.shut * 1.12);
    for (const [s, k] of [['L', 1], ['R', -1]]) {
      const e = A[`eye${s}`], l = A[`lid${s}`];
      hang(e);
      times(R[e], Rh, turn3(M1, clamp(K.vp * 0.03 + lookP * 0.12, -0.2, 0.2), clamp(K.vy * 0.05, -0.25, 0.25), 0));
      hang(l);
      this.hinge ??= Math.sign(dot(cross(E.along, E.out), E.up)) || 1;
      times(R[l], Rh, about(M1, k > 0 ? E.along : [E.along[0], -E.along[1], -E.along[2]], -this.hinge * shut * 1.02));
    }
    if (p.ears) {
      const pin = Math.max(run * 0.75, scared * 0.35 * (this.jump > 0 ? 1 : 0)) - f.curious * 0.25 - f.alert * 0.22, big = p.recipe.head === 1;
      for (const [s, k, j] of [['L', 1, 0], ['R', -1, 1]]) {
        const e = A[`ear${s}`], n = A[`tip${s}`], q = Math.sin(this.ear[j] * Math.PI * 3) * this.ear[j], lag = (0.10 * Math.sin(a * 2 - 0.9) * (walk + trot * 1.8) + 0.22 * Math.sin(a - 0.6) * run) * (big ? 1 : 0.5);
        if (p.ears.flap) {
          const fan = -(0.16 + 0.20 * Math.sin(t * 1.6 + this.seed * 5) * (big ? 1 : 0.6) + q * 0.4 + (f.alert + scared) * 0.40);
          from(e, 0, k * fan, k * lag);
          from(n, 0, k * (fan * 0.8 + lag), 0, R[e]);
        } else {
          from(e, -pin * 0.9 + q * 0.25, k * (pin * 0.7 - q * 0.5 + Math.sin(t * 0.6 + j * 2 + this.seed * 7) * 0.12), k * (-lag - pin * 0.2));
          from(n, -pin * 0.3 - lag * 1.4, k * q * 0.3, k * -lag * 1.5, R[e]);
        }
      }
    }
    if (A.crest !== undefined) from(A.crest, -0.35 * Math.max(scared, joy, f.curious * 0.7) + 0.16 + 0.05 * Math.sin(t * 1.4) + 0.05 * s2 * go, 0, 0);
    if (A.horn !== undefined) from(A.horn, 0, 0, 0);

    // Tail.
    const wag = joy * 0.55 * Math.sin(t * 11 * quick ** 0.7) + 0.05 * Math.sin(a) * go, swish = Math.max(0, Math.sin(t * 0.7 + this.seed * 11)) ** 3 * (1 - go), raise = (scared * 0.55 + run * 0.45 + joy * 0.35) * (p.recipe.coat === 2 || p.two ? 0.4 : 1);
    let tx = 0;
    for (let i = 0; i < 4; i++) {
      const n = A[`tail${i + 1}`];
      tx += raise * [1, 0.35, 0.1, 0][i] + (p.recipe.coat === 2 || p.two ? 0.04 * Math.sin(t * 0.8 - i * 0.7) : 0.02 * s2 * go);
      hang(n);
      turn3(M1, tx + pitch, wag * (1 + i * 0.35) + swish * 0.45 * Math.sin(t * 3.4 * quick ** 0.5 - i * 0.8) * (0.5 + i * 0.4) + 0.05 * (i + 1) * Math.sin(a - i * 0.6) * go - bend, swish * 0.2 * Math.sin(t * 3.4 - i));
      R[n].set(M1);
    }
    for (const l of this.legs) this.stand(l);
  }

  /** Get a leg from the hip to wherever its foot is. */
  stand(l) {
    const { P, R, rest } = this, [a, b, c, d] = l.ids, m = R[l.par], q = l.par * 3, x = rest[a * 3] - rest[q], y = rest[a * 3 + 1] - rest[q + 1], z = rest[a * 3 + 2] - rest[q + 2];
    const Sx = P[q] + m[0] * x + m[1] * y + m[2] * z, Sy = P[q + 1] + m[3] * x + m[4] * y + m[5] * z, Sz = P[q + 2] + m[6] * x + m[7] * y + m[8] * z;
    const down = Sy - l.y - (this.lift ?? 0), out = l.x - Sx, roll = Math.atan2(out, down) - l.lean0, deep = Math.hypot(out, down), [s1, s2, s3, s4] = l.seg;
    let heel = l.heel, fy, fz, dist, ang, th = 0, ey, ez, D;
    const over = s2.l + s3.l;
    for (let go = 0; go < 3; go++) {
      // From the toe up to the fetlock, and then see what's left.
      const ch = Math.cos(heel), sh = Math.sin(heel);
      fy = -deep - (s4.y * ch - s4.z * sh);
      fz = l.z - Sz - (s4.y * sh + s4.z * ch);
      dist = Math.hypot(fy, fz);
      ang = Math.atan2(-fy, fz);
      if (dist < (s1.l + over) * 0.985) break;
      heel += 0.35;
    }
    const swing = wrapA(ang - l.a0), short = clamp(1 - dist / l.d0, -0.2, 0.6);
    th = l.fore ? swing * 0.62 + short * 1.5 : swing * 0.72 - short * 1.5;
    for (let go = 0; go < 6; go++) {
      const e = s1.a + th;
      ez = Math.cos(e) * s1.l;
      ey = -Math.sin(e) * s1.l;
      D = Math.hypot(fz - ez, fy - ey);
      if (D < over * 0.995) break;
      th += Math.sign(wrapA(ang - e)) * Math.min(0.22, Math.abs(wrapA(ang - e)) * 0.5);
    }
    D = clamp(D, Math.abs(s2.l - s3.l) * 1.02 + 1e-4, over * 0.9995);
    const line = Math.atan2(-(fy - ey), fz - ez), bendy = Math.acos(clamp((s2.l * s2.l + D * D - s3.l * s3.l) / (2 * s2.l * D), -1, 1)), k = line + l.side * bendy, ky = ey - Math.sin(k) * s2.l, kz = ez + Math.cos(k) * s2.l, g = Math.atan2(-(fy - ky), fz - kz);
    const c1 = Math.cos(roll), s_ = Math.sin(roll), spin_ = (i, th_) => {
      const co = Math.cos(th_), si = Math.sin(th_), r = R[i];
      // Lean out from the hip, after swinging.
      r[0] = c1; r[1] = -s_ * co; r[2] = s_ * si;
      r[3] = s_; r[4] = c1 * co; r[5] = -c1 * si;
      r[6] = 0; r[7] = si; r[8] = co;
    };
    spin_(a, th);
    spin_(b, wrapA(k - s2.a));
    spin_(c, wrapA(g - s3.a));
    spin_(d, heel);
    P[a * 3] = Sx;
    P[a * 3 + 1] = Sy;
    P[a * 3 + 2] = Sz;
    for (const [i, from] of [[b, a], [c, b], [d, c]]) {
      const r = R[from], u = rest[i * 3] - rest[from * 3], v = rest[i * 3 + 1] - rest[from * 3 + 1], w = rest[i * 3 + 2] - rest[from * 3 + 2];
      P[i * 3] = P[from * 3] + r[0] * u + r[1] * v + r[2] * w;
      P[i * 3 + 1] = P[from * 3 + 1] + r[3] * u + r[4] * v + r[5] * w;
      P[i * 3 + 2] = P[from * 3 + 2] + r[6] * u + r[7] * v + r[8] * w;
    }
  }

  /** Three rows of numbers for every joint. */
  write(to, row, from = null, k = 0) {
    const { P, R, S, rest, n, p } = this;
    for (let i = 0; i < n; i++) {
      const o = (row * MOST + i) * 12, r = R[i];
      let s = S[i], x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
      if (from) {
        const w = from.get(p.bones[i].name);
        x = mix(x, w.x, k);
        y = mix(y, w.y, k);
        z = mix(z, w.z, k);
        s *= Math.max(0.01, mix(1, w.s, k));
      }
      for (let j = 0; j < 3; j++) {
        const a = r[j * 3] * s, b = r[j * 3 + 1] * s, c = r[j * 3 + 2] * s;
        to[o + j * 4] = a;
        to[o + j * 4 + 1] = b;
        to[o + j * 4 + 2] = c;
        to[o + j * 4 + 3] = (j === 0 ? x : j === 1 ? y : z) - a * rest[i * 3] - b * rest[i * 3 + 1] - c * rest[i * 3 + 2];
      }
    }
  }
}
const wrapA = (x) => x - Math.round(x / TAU) * TAU, short_ = (x) => x - Math.round(x);

function poses(rows) {
  const t = new T.DataTexture(new Float32Array(MOST * 3 * rows * 4), MOST * 3, rows, T.RGBAFormat, T.FloatType);
  t.minFilter = t.magFilter = T.NearestFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
}

/** Somewhere for `most` of them to stand. */
function crowd(g, most, layers = 1) {
  const n = most * layers, a = (k, size) => {
    const v = new T.InstancedBufferAttribute(new Float32Array(n * size), size);
    v.setUsage(T.DynamicDrawUsage);
    g.setAttribute(k, v);
    return v;
  };
  const at = { iA: a('iA', 4), iB: a('iB', 4), iC: a('iC', 4), iP: a('iP', 4), iL: a('iL', 1) };
  g.instanceCount = 0;
  return at;
}

const levelOf = (tier) => (typeof tier === 'string' ? { low: { name: 'low', msaa: 0 }, medium: { name: 'medium', msaa: 4 }, high: { name: 'high', msaa: 4 } }[tier] : tier) ?? { name: 'medium', msaa: 4 };

// ---------------------------------------------------------------- one of them

export class Beast {
  constructor(recipe, tier) {
    this.tier = levelOf(tier);
    this.g = new T.Group();
    this.tex = poses(1);
    const low = this.tier.name === 'low';
    this.skin = coatOf(this.tier, false);
    this.fluff = coatOf(this.tier, true);
    for (const m of [this.skin, this.fluff]) m.userData.u.uPose.value = this.tex;
    this.layers = { low: 5, medium: 10, high: 16 }[this.tier.name] ?? 10;
    this.detail = low ? 2 : 3;
    this.body = new T.Mesh(new T.BufferGeometry(), this.skin);
    this.hair = new T.Mesh(new T.BufferGeometry(), this.fluff);
    this.body.customDepthMaterial = shadowOf(this.skin.userData.u);
    this.body.castShadow = this.body.receiveShadow = this.hair.receiveShadow = true;
    this.g.add(this.body, this.hair);
    this.k = 0;
    this.shrink = 1;
    this.recipe = cleanBeast(recipe);
    const p = plan(this.recipe);
    this.wear(p, finish(model(p, this.detail)), finish(model(p, 2, true)));
    this.update(0, {});
  }

  get height() {
    return this.p.top * this.p.H;
  }

  get length() {
    return (this.p.front - this.p.back) * this.p.H;
  }

  /** Metres per second: an amble, and as fast as it goes. */
  get paces() {
    const r = Math.sqrt(9.81 * this.rig.leg);
    return { walk: r * 0.38, trot: r * 0.85, run: r * (this.p.two ? 1.9 : 2.0) };
  }

  /** Change one into another. It takes about half a second, and longer to work out than to do. */
  set(recipe) {
    const r = cleanBeast(recipe);
    if (same(r, this.recipe)) return;
    this.recipe = r;
    this.making = null;
    if (['size', 'legs', 'neck', 'head', 'coat'].every((k) => r[k] === this.p.recipe[k])) {
      this.p = { ...this.p, recipe: r };
      this.paint();
      this.k = Math.max(this.k, 0.35);
      this.from ??= this.where();
      return;
    }
    const p = plan(r), self = this;
    this.making = (function* () {
      const a = yield* model(p, self.detail), b = r.coat < 2 ? yield* model(p, 2, true) : null;
      return [p, a, b];
    })();
  }

  /** Where every joint is now, by name. */
  where() {
    const m = new Map(), { P } = this.rig;
    this.p.bones.forEach((b, i) => m.set(b.name, { x: P[i * 3], y: P[i * 3 + 1], z: P[i * 3 + 2], s: 1 }));
    return m;
  }

  paint() {
    for (const m of [this.skin, this.fluff]) dress(m.userData.u, this.p, null);
  }

  wear(p, body, hair) {
    const old = this.rig ? this.where() : null, H0 = this.p?.H;
    this.p = p;
    if (this.rig) this.rig.load(p);
    else this.rig = new Rig(p, 0.37);
    if (old) {
      // Whatever there wasn't before grows out of whatever it's attached to.
      this.from = new Map();
      p.bones.forEach((b) => {
        const w = old.get(b.name), up = this.from.get(p.bones[b.parent]?.name) ?? { x: 0, y: p.H * 0.6, z: 0 };
        this.from.set(b.name, w ? { ...w, s: H0 / p.H } : { ...up, s: 0.05 });
      });
      this.k = 1;
      this.shrink = Math.max(1, H0 / p.H * 2);
    }
    for (const [m, pile, n] of [[this.body, body, 1], [this.hair, hair && p.recipe.coat < 2 ? hair : null, Math.round(this.layers * (p.recipe.coat ? 1.35 : 1))]]) {
      m.visible = !!pile;
      if (!pile) continue;
      const g = pile.geometry(p.H, true), at = crowd(g, 1, n);
      for (let i = 0; i < n; i++) {
        at.iA.setXYZW(i, 1, 0, 0, 0);
        at.iB.setXYZW(i, 0, 1, 0, 0);
        at.iC.setXYZW(i, 0, 0, 1, 0);
        at.iP.setXYZW(i, 0, 0.37, 1, 1);
        at.iL.setX(i, (i + 1) / n);
      }
      g.instanceCount = n;
      g.boundingSphere = new T.Sphere(new T.Vector3(0, p.H * p.top / 2, 0), p.H * (p.top + p.front - p.back) * 0.75);
      m.geometry.dispose();
      m.geometry = g;
    }
    this.skin.userData.u.uFur.value.z = 0;
    this.paint();
    this.tris = [this.body, this.hair].reduce((n, m) => n + (m.visible ? m.geometry.index.count / 3 * m.geometry.instanceCount : 0), 0);
  }

  update(dt, { speed = 0, turn = 0, look = null, mood = 'idle' } = {}) {
    if (this.making) {
      // A bit at a time, so nothing else has to wait for it.
      const until = performance.now() + 9;
      do {
        const r = this.making.next();
        if (r.done) {
          this.making = null;
          this.wear(...r.value);
        }
      } while (this.making && performance.now() < until);
    }
    let l = null;
    if (look) {
      EYE_.copy(look).sub(this.g.position).applyQuaternion(TURN_.copy(this.g.quaternion).invert());
      l = [EYE_.x, EYE_.y, EYE_.z];
    }
    this.rig.step(dt, { speed, turn, look: l, mood });
    this.rig.pose();
    this.k = Math.max(0, this.k - dt / 0.5);
    // It goes a little too far, and comes back.
    const u = 1 - this.k, wave = this.k > 0 ? (1 - u) ** 2 * Math.cos(u * 5.2) : 0, k = wave < 0 ? wave * Math.min(1, 1.2 / this.shrink) : wave;
    if (this.k <= 0) this.from = null;
    this.rig.write(this.tex.image.data, 0, this.from, k);
    this.tex.needsUpdate = true;
    this.skin.userData.u.uFur.value.z = this.hair.visible ? 0 : this.fluff.userData.u.uFur.value.z;
  }

  dispose() {
    for (const m of [this.body, this.hair]) {
      m.geometry.dispose();
      m.material.dispose();
      m.customDepthMaterial?.dispose();
    }
    this.tex.dispose();
    this.g.removeFromParent();
  }
}
const EYE_ = new T.Vector3(), TURN_ = new T.Quaternion();

// ---------------------------------------------------------------- all of them

const CELL = 420, SIDE = Math.round(RAD * Math.PI / 2 / CELL);

/** Which square of the world somewhere is in, the same whichever way you came. */
export function cellOf(d) {
  const a = d.map(Math.abs), k = a[0] > a[1] ? (a[0] > a[2] ? 0 : 2) : a[1] > a[2] ? 1 : 2, w = (v) => (Math.atan(v / a[k]) * 4 / Math.PI + 1) / 2 * SIDE;
  return [k * 2 + (d[k] < 0 ? 1 : 0), w(d[(k + 1) % 3]), w(d[(k + 2) % 3])];
}
function placeOf(face, i, j) {
  const k = face >> 1, d = [0, 0, 0], w = (v) => Math.tan((v / SIDE * 2 - 1) * Math.PI / 4);
  d[k] = face & 1 ? -1 : 1;
  d[(k + 1) % 3] = w(i);
  d[(k + 2) % 3] = w(j);
  return unit(d);
}

/** Dry, green and flat enough to stand about on. */
export function pleasant(planet, d, wide = 9) {
  const h = planet.height(d);
  if (!(h > planet.sea + 2.5)) return false;
  const a = new Anchor(d);
  let low = h, high = h;
  for (const [x, y] of [[wide, 0], [-wide, 0], [0, wide], [0, -wide]]) {
    const q = planet.height(a.at(x, y));
    low = Math.min(low, q);
    high = Math.max(high, q);
  }
  if (high - low > wide * 0.75 || low < planet.sea + 1.2) return false;
  const [x, y] = planet.toChart(d);
  return planet.growth(d, planet.wet(d), x, y).gr > 0.22;
}

/** The herd that lives in one square of the world, if there is one: where, and how many. */
export function herdAt(planet, face, i, j) {
  const h = hash3(i, j, 81 + face * 7);
  if (h[0] > 0.58) return null;
  for (let go = 0; go < 4; go++) {
    const q = hash3(i, j, 82 + face * 7 + go * 131), d = placeOf(face, i + 0.12 + 0.76 * q[0], j + 0.12 + 0.76 * q[1]);
    if (planet.site && Math.hypot(...planet.site.to(d)) < 95) continue;
    if (pleasant(planet, d)) return { d, n: h[1], seed: q[2] };
  }
  return null;
}

/** And the one that's always near the landing place, because somebody ought to be there to meet you. */
export function firstHerd(planet) {
  if (!planet.site) return null;
  const eye = planet.height(planet.site.at(LANDING.x, -LANDING.z)) + 1.6;
  for (let k = 0; k < 60; k++) {
    const h = hash3(k, 5, 97), a = 0.5 + k * 2.4, r = 62 + (k % 10) * 6 + h[0] * 4, x = LANDING.x + Math.sin(a) * r, y = Math.cos(a) * r - LANDING.z, d = planet.site.at(x, y), to = planet.height(d) + 0.5;
    // Somewhere you'd see them from, if there is one.
    if (k < 40 && [0.3, 0.45, 0.6, 0.75, 0.9].some((t) => planet.height(planet.site.at(mix(LANDING.x, x, t), mix(-LANDING.z, y, t))) > mix(eye, to, t))) continue;
    if (Math.hypot(x - TARN.x, y + TARN.z) > TARN.r + 9 && pleasant(planet, d)) return { d, n: 0.5, seed: h[1] };
  }
  return null;
}

/** most: triangles, all told. Levels and hair are what there'd be if they were all small and plain. */
export const LIMITS = {
  low: { most: 46e3, rows: 14, reach: 420, levels: [12, 3, 1], hair: [0, 0], layers: 0, each: 7 },
  medium: { most: 92e3, rows: 26, reach: 700, levels: [22, 7, 2], hair: [1, 3], layers: 5, each: 11 },
  high: { most: 138e3, rows: 38, reach: 950, levels: [30, 9, 2], hair: [1, 5], layers: 6, each: 14 },
};
const A_ = new T.Vector3(), B_ = new T.Vector3(), C_ = new T.Vector3(), O_ = new T.Vector3(), Q_ = new T.Vector3();

/** How many can be had at each level, if they cost `t` triangles each: [far, middling, close, hairy, layers of hair]. Six woolly legs don't come free. */
export function ration({ most, rows, levels, hair, layers }, t, coat) {
  const n = [rows, levels[1], levels[2], t[3] ? hair[coat] : 0, layers], cost = () => n[2] * t[2] + n[1] * t[1] + (rows - n[1] - n[2]) * t[0] + n[3] * n[4] * (t[3] ?? 0);
  for (const [k, least] of [[3, 2], [1, 5], [2, 1], [4, 4], [3, 1], [1, 2], [3, 0], [2, 0]]) while (n[k] > least && cost() > most) n[k]--;
  return n;
}

export class Herds {
  constructor(planet, tier) {
    this.planet = planet;
    this.tier = levelOf(tier);
    this.max = LIMITS[this.tier.name] ?? LIMITS.medium;
    this.g = new T.Group();
    this.g.visible = false;
    this.recipe = null;
    this.herds = new Map();
    this.known = new Map();
    this.tex = poses(this.max.rows);
    this.rows = Array.from({ length: this.max.rows }, (_, i) => i);
    this.skin = coatOf(this.tier, false);
    this.fluff = coatOf(this.tier, true);
    for (const m of [this.skin, this.fluff]) m.userData.u.uPose.value = this.tex;
    this.shade = shadowOf(this.skin.userData.u);
    this.meshes = [0, 1, 2, 3].map((k) => {
      const m = new T.Mesh(new T.BufferGeometry(), k === 3 ? this.fluff : this.skin);
      m.frustumCulled = false;
      m.receiveShadow = true;
      if (k && k < 3 && this.tier.name !== 'low') {
        m.castShadow = true;
        m.customDepthMaterial = this.shade;
      }
      m.visible = false;
      this.g.add(m);
      return m;
    });
    this.tick = 0;
    this.stats = { herds: 0, animals: 0, triangles: 0, ms: 0 };
  }

  /** Let these out. Or none of them. */
  set(recipe) {
    if (!recipe) {
      this.recipe = this.making = this.p = this.paces = null;
      this.clear();
      for (const m of this.meshes) m.visible = false;
      return;
    }
    const r = cleanBeast(recipe), self = this;
    if (same(r, this.recipe)) return;
    this.recipe = r;
    this.making = (function* () {
      const p = plan(r), out = [];
      for (const k of [0, 1, 2]) out.push(yield* model(p, k));
      // Long hair can stand on the rougher skin; short hair would show it up.
      if (self.max.hair[r.coat]) out.push(yield* model(p, r.coat ? 1 : 2, true));
      return [p, out];
    })();
  }

  /** Never mind a bit at a time: finish making it now. */
  hurry() {
    while (this.making) {
      const r = this.making.next();
      if (!r.done) continue;
      this.making = null;
      this.wear(...r.value);
    }
    return !!this.p;
  }

  wear(p, piles) {
    this.p = p;
    this.paces = (() => { const r = Math.sqrt(9.81 * p.yS * p.H); return { walk: r * 0.36, trot: r * 0.85, run: r * 1.9 }; })();
    const most = (this.each = ration(this.max, piles.map((q) => q.index.length / 3), p.recipe.coat));
    this.meshes.forEach((m, k) => {
      m.geometry.dispose();
      m.userData.at = null;
      if (!piles[k]) return;
      const n = Math.max(1, most[k]), layers = k === 3 ? most[4] : 1, g = (m.geometry = piles[k].geometry(p.H, true));
      m.userData = { at: crowd(g, n, layers), most: n, layers, tris: g.index.count / 3, n: 0 };
    });
    for (const m of [this.skin, this.fluff]) dress(m.userData.u, p);
    for (const h of this.herds.values()) for (const a of h.list) {
      this.fit(a);
      if (a.row < 0) continue;
      // The far ones aren't due a step yet, and the old bones won't fit.
      a.rig.pose();
      a.rig.write(this.tex.image.data, a.row);
      this.tex.needsUpdate = true;
    }
  }

  fit(a) {
    if (a.rig) a.rig.load(this.p);
    else a.rig = new Rig(this.p, a.seed);
  }

  clear() {
    for (const k of [...this.herds.keys()]) this.drop(k);
    this.known.clear();
    this.fresh = true;
    this.g.visible = false;
  }

  dispose() {
    this.clear();
    for (const m of this.meshes) m.geometry.dispose();
    for (const m of [this.skin, this.fluff, this.shade, this.tex]) m.dispose();
    this.g.removeFromParent();
  }

  drop(key) {
    for (const a of this.herds.get(key)?.list ?? []) if (a.row >= 0) this.rows.push(a.row);
    this.herds.delete(key);
  }

  /** Anything that would move the shore, or the grass, means asking again who lives where. */
  sign() {
    const P = this.planet;
    return `${Math.round(P.sea / 5)},${P.shape?.seed ?? 0},${P.shape?.style ?? 0},${(P.sown ?? []).map((s) => Math.round((s?.r ?? 0) * 40)).join()}`;
  }

  make(key, at) {
    const P = this.planet, size = this.recipe.size, a = new Anchor(at.d), n = Math.min(this.max.each, Math.round([6, 6, 5, 5][size] + at.n * [8, 8, 7, 3][size])), h0 = P.height(at.d), list = [], r = [1.5, 2.9, 4.4, 6.6][size];
    const herd = { key, a, h0, seed: at.seed, list, gx: 0, gz: 0, next: 6 + at.seed * 10, call: 3 + at.seed * 14, fade: this.fresh ? 1 : 0, shown: true, visit: 0 };
    for (let i = 0; i < n; i++) {
      const q = hash3(Math.floor(at.seed * 1e6), i, 61), w = hash3(Math.floor(at.seed * 1e6), i, 62), ang = i * 2.4 + q[0], rad = r * Math.sqrt(i + 0.4) * (0.85 + 0.3 * q[1]);
      const b = { herd, i, seed: q[2], x: Math.sin(ang) * rad, z: Math.cos(ang) * rad, yaw: w[0] * TAU, size: i && i % 5 === 0 ? 0.56 + 0.1 * w[1] : 0.90 + 0.2 * w[1], tone: 0.90 + 0.2 * w[2], mode: 'graze', until: 2 + q[1] * 14, mood: q[0] < 0.8 ? 'graze' : 'idle', y: 0, sx: 0, sz: 0, fix: 0, ax: 1e9, az: 1e9, acc: 0, row: -1, far: 1e9, wait: q[2], brave: i === 1 };
      if (this.p) this.fit(b);
      this.ground(b, true);
      if (b.bad) continue;
      b.rig?.step(0.05, { mood: b.mood });
      if (b.rig) b.rig.f.graze = b.mood === 'graze' ? 1 : 0;
      list.push(b);
    }
    this.herds.set(key, herd);
    return herd;
  }

  /** People who live here, rather than graze here: a herd of its own at the landing place, that does as `live` says. */
  hire(list, live) {
    this.drop('folk');
    const a = new Anchor(this.planet.site.d, this.planet.site.n), herd = { key: 'folk', folk: live, a, h0: this.planet.siteH * this.planet.u.uRaise.value, seed: 0.42, list: [], gx: 0, gz: 0, next: 1e9, call: 1e9, fade: 1, shown: true, visit: 0 };
    list.forEach((q, i) => {
      const w = hash3(i, 7, 91), b = { herd, i, seed: w[0], x: q.x, z: q.z, yaw: q.yaw ?? w[1] * TAU, size: q.small ? 0.58 : 0.94 + 0.12 * w[1], tone: 0.92 + 0.16 * w[2], mode: 'folk', until: 0, mood: 'idle', y: 0, sx: 0, sz: 0, fix: 0, ax: 1e9, az: 1e9, acc: 0, row: -1, wait: 0, seen: 0, folk: q };
      if (this.p) this.fit(b);
      this.ground(b, true);
      b.rig?.step(0.05, { mood: 'idle' });
      herd.list.push(b);
    });
    this.herds.set('folk', herd);
    return herd;
  }

  /** The lie of the land under one of them. If it's gone somewhere it shouldn't, it's put back. */
  ground(b, first = false) {
    const { herd: h } = b, P = this.planet, e = 1.2 + this.p_size, at = (x, z) => P.height(h.a.at(x, -z)) - h.h0, y = at(b.x, b.z), sx = (at(b.x + e, b.z) - y) / e, sz = (at(b.x, b.z + e) - y) / e, bad = h.folk ? false : y + h.h0 < P.sea + 0.4 || Math.hypot(sx, sz) > 0.85 || (P.site && this.tooNear(h, b)) || !!this.hits?.(h.a.at(b.x, -b.z));
    b.bad = bad;
    if (bad && !first) {
      b.x = b.ax;
      b.z = b.az;
      b.turnBack = 2.5;
      return;
    }
    const was = first ? y : b.y + b.sx * (b.x - b.ax) + b.sz * (b.z - b.az) + b.fix;
    b.fix = was - y;
    [b.y, b.sx, b.sz, b.ax, b.az] = [y, clamp(sx, -0.7, 0.7), clamp(sz, -0.7, 0.7), b.x, b.z];
  }

  get p_size() {
    return [0.1, 0.5, 0.9, 1.6][this.recipe?.size ?? 1];
  }

  /** Not on the grass by the front door, and not in the pond. */
  tooNear(h, b) {
    h.site ??= this.planet.site.to(h.a.d);
    const x = h.site[0] + b.x, y = h.site[1] - b.z;
    return Math.abs(x) < 400 && (Math.hypot(x, y) < (this.town ?? 0) || Math.hypot(x - LANDING.x, y + LANDING.z) < 41 || Math.hypot(x - TARN.x, y + TARN.z) < TARN.r + 0.8);
  }

  update(dt, frame, eye, opts = {}) {
    const t0 = performance.now(), P = this.planet;
    if (this.making) {
      do {
        const r = this.making.next();
        if (r.done) {
          this.making = null;
          this.wear(...r.value);
        }
      } while (this.making && performance.now() - t0 < 3);
    }
    if (!this.recipe || !this.p) return;
    this.hits = opts.hits;
    const E = Array.isArray(eye) ? eye : frame.out(eye), up = unit(E), was = this.was ?? E, speed = len(add(E, was, -1)) / Math.max(dt, 1e-3), high = len(E) - RAD - Math.max(P.height(up), P.sea);
    this.was = E;
    const jump = speed > (high > 300 ? 2e4 : 1500), reach = Math.min(this.max.reach, 260 + 520 * Math.sqrt(this.p.H));
    this.pace = jump ? 0 : near(this.pace ?? 0, speed, dt, 6);
    // Nobody gets out of bed for something going past at a kilometre a second.
    if (high > 1500 || (this.pace > 400 && high > 60)) {
      this.g.visible = false;
      if (this.herds.size && high > 4000) this.clear();
      return;
    }
    if (jump) this.fresh = true;
    this.tick++;
    if (this.tick % 90 === 0) {
      const s = this.sign();
      if (s !== this.sig) {
        if (this.sig) this.clear();
        this.sig = s;
      }
    }
    this.sig ??= this.sign();
    this.find(up, reach, high);
    this.g.visible = true;
    const busy = [];
    for (const h of this.herds.values()) this.lead(h, dt, frame, E, high, reach, opts, busy);
    this.draw(busy);
    this.stats.ms = near(this.stats.ms, performance.now() - t0, 1, 0.05);
  }

  /** Look in the squares round about, one or two at a time. */
  find(up, reach, high) {
    const [f, u, v] = cellOf(up), n = Math.ceil(reach / CELL), left = this.fresh ? 99 : 1;
    let asked = 0;
    if (!this.known.has('first')) {
      const at = firstHerd(this.planet);
      this.known.set('first', at);
      asked++;
    }
    for (let ring = 0; ring <= n && asked < left; ring++) for (let a = -ring; a <= ring && asked < left; a++) for (let b = -ring; b <= ring && asked < left; b++) {
      if (Math.max(Math.abs(a), Math.abs(b)) !== ring) continue;
      const i = Math.floor(u) + a, j = Math.floor(v) + b, key = `${f},${i},${j}`;
      if (i < 0 || j < 0 || i >= SIDE || j >= SIDE || this.known.has(key)) continue;
      this.known.set(key, herdAt(this.planet, f, i, j));
      asked++;
    }
    if (this.known.size > 900) for (const k of [...this.known.keys()].slice(1, 500)) if (!this.herds.has(k)) this.known.delete(k);
    for (const [key, at] of this.known) {
      if (!at || this.herds.has(key)) continue;
      const away = len(add(at.d, up, -1)) * RAD;
      if (Math.hypot(away, high) < reach && this.herds.size < 7 && !(this.town && len(add(at.d, this.planet.site.d, -1)) * RAD < this.town + 30)) {
        this.make(key, at);
        if (!this.fresh) break;
      }
    }
    if (!asked) this.fresh = false;
  }

  /** What a whole herd is up to, and then each of them. */
  lead(h, dt, frame, E, high, reach, opts, busy) {
    frame.in(mul(h.a.d, RAD + h.h0), O_);
    frame.unturn(h.a.e, A_);
    frame.unturn(h.a.d, B_);
    frame.unturn(h.a.n, C_).negate();
    const m = (h.m ??= new Float64Array(12));
    m.set([A_.x, B_.x, C_.x, O_.x, A_.y, B_.y, C_.y, O_.y, A_.z, B_.z, C_.z, O_.z]);
    // Where you are, in the herd's own terms.
    const D = add(E, mul(h.a.d, RAD + h.h0), -1), ex = dot(D, h.a.e), ey = dot(D, h.a.d), ez = -dot(D, h.a.n), far = Math.hypot(ex, ey, ez);
    h.fade = clamp(h.fade + (far > reach * 1.12 ? -dt : dt) / 0.7);
    if (far > reach * 1.12 && h.fade <= 0) {
      if (!h.folk) this.drop(h.key);
      else for (const b of h.list) if (b.row >= 0) {
        this.rows.push(b.row);
        b.row = -1;
      }
      return;
    }
    let cx = 1e9, cy = 0, cz = 0, cv = 0;
    if (opts.car) {
      const c = frame.out(opts.car.p), q = add(c, mul(h.a.d, RAD + h.h0), -1);
      [cx, cy, cz, cv] = [dot(q, h.a.e), dot(q, h.a.d), -dot(q, h.a.n), opts.car.speed ?? 0];
    } else if (this.pace > 13 || high > 12) [cx, cy, cz, cv] = [ex, ey, ez, this.pace];
    h.next -= dt;
    if (h.next < 0) {
      // Time everybody was over there.
      h.next = 25 + hash3(this.tick, 1, 3)[0] * 50;
      const a = hash3(this.tick, 2, 3)[0] * TAU, r = hash3(this.tick, 3, 3)[0] * 32;
      h.gx = Math.sin(a) * r;
      h.gz = Math.cos(a) * r;
    }
    h.call -= dt;
    if (h.call < 0) {
      h.call = 7 + hash3(this.tick, 4, 3)[0] * 22;
      const b = h.list[this.tick % Math.max(1, h.list.length)];
      if (b && far < 180 && opts.onCall) opts.onCall('call', this.spot(b, 0.9), { size: this.recipe.size, small: b.size < 0.7, recipe: this.recipe });
    }
    h.visit = Math.max(0, h.visit - dt);
    const slow = far > 240 ? 6 : far > 110 ? 3 : far > 45 ? 2 : 1;
    for (const b of h.list) {
      b.acc += dt;
      if (!b.rig) continue;
      if (slow > 1 && (this.tick + b.i) % slow) {
        busy.push(b);
        b.due = false;
        continue;
      }
      const step = Math.min(b.acc, 0.12);
      b.acc = 0;
      b.due = true;
      if (h.folk) h.folk(b, step, ex, ey, ez, high);
      else this.live(b, step, h, ex, ey, ez, cx, cy, cz, cv, high, opts);
      busy.push(b);
    }
  }

  live(b, dt, h, ex, ey, ez, cx, cy, cz, cv, high, opts) {
    const { rig, size } = b, long = this.p.H * size, dx = ex - b.x, dz = ez - b.z, away = Math.hypot(dx, dz), afoot = high < 6 && this.pace < 9, W = this.paces, P = this.planet;
    const car = Math.hypot(cx - b.x, cz - b.z), over = cy - b.y;
    const run = (fx, fz, how, t) => {
      const l = Math.hypot(fx, fz) || 1, a = (b.seed - 0.5) * 0.7, c = Math.cos(a), s = Math.sin(a), r = how === 'flee' ? 40 + 30 * b.seed : 10 + 8 * b.seed;
      if (b.mode !== how && opts.onCall && b.i % 3 === 0) opts.onCall(how === 'flee' ? 'alarm' : 'huff', this.spot(b, 0.9), { size: this.recipe.size, recipe: this.recipe });
      if (b.mode !== how) b.wait = b.seed * 0.35;
      [b.mode, b.until, b.tx, b.tz] = [how, t, b.x + (fx * c - fz * s) / l * r, b.z + (fx * s + fz * c) / l * r];
    };
    b.until -= dt;
    b.turnBack = Math.max(0, (b.turnBack ?? 0) - dt);
    if (car < 42 + long * 4 && over < 45 && cv > 4) run(b.x - cx, b.z - cz, 'flee', 4 + b.seed * 3);
    else if (afoot && away < 3.5 + long * 2 && this.pace > 3.6 && b.mode !== 'flee' && b.mode !== 'pet') run(-dx, -dz, 'aside', 3);
    else if (afoot && away < 1.0 + long * 1.1 && !['aside', 'flee', 'pet', 'visit', 'come'].includes(b.mode) && (this.pace > 0.4 || !b.brave)) run(-dx, -dz, 'aside', 2.5);
    let speed = 0, turn = 0, mood = 'idle', look = null, tx = null, tz = 0;
    const see = away < 9 + 22 * Math.sqrt(long) && afoot, there = () => [dx * Math.cos(b.yaw) - dz * Math.sin(b.yaw), (ey - b.y) / size, dx * Math.sin(b.yaw) + dz * Math.cos(b.yaw)].map((v, i) => (i === 1 ? v : v / size));
    switch (b.mode) {
      case 'flee':
      case 'aside':
        b.wait -= dt;
        if (b.wait > 0) {
          mood = 'startled';
          look = there();
        } else {
          [tx, tz] = [b.tx, b.tz];
          speed = b.mode === 'flee' ? W.run * (0.85 + 0.25 * b.seed) : away < 3 + long ? W.trot : W.walk * 1.2;
        }
        if (b.until < 0 || (tx !== null && Math.hypot(tx - b.x, tz - b.z) < 2)) [b.mode, b.until] = ['look', 2 + b.seed * 4];
        break;
      case 'look':
        look = there();
        mood = b.brave ? 'curious' : 'idle';
        if (b.until < 0) {
          b.seen = 9 + b.seed * 14;
          if (b.brave && see && h.visit <= 0 && this.pace < 1.2 && high < 6) [b.mode, b.until] = ['come', 22];
          else [b.mode, b.until] = ['graze', 4 + b.seed * 10];
        }
        break;
      case 'come': {
        // The one who has to know.
        const keep = 1.15 + long * (this.p.front + 0.1);
        look = there();
        mood = 'curious';
        if (away > keep + 0.25) {
          [tx, tz] = [ex - dx / away * keep, ez - dz / away * keep];
          speed = W.walk * (away > keep + 4 ? 1 : 0.6);
        }
        if (away < keep + 0.6 && this.pace < 1) [b.mode, b.until] = ['visit', 9 + b.seed * 8];
        if (b.until < 0 || !see) [b.mode, b.until] = ['graze', 6];
        h.visit = 45;
        break;
      }
      case 'visit':
        look = there();
        mood = 'curious';
        tx = ex;
        tz = ez;
        if (b.until < 0 || away > 9 + long * 2) [b.mode, b.until] = ['walk', 14, (b.tx = h.gx), (b.tz = h.gz)];
        break;
      case 'pet':
        look = there();
        mood = 'happy';
        if (b.until < 0) [b.mode, b.until] = ['visit', 5];
        break;
      case 'walk':
        [tx, tz] = [b.tx, b.tz];
        speed = W.walk * (0.8 + 0.4 * b.seed);
        if (b.until < 0 || Math.hypot(tx - b.x, tz - b.z) < 0.6 + long * 0.5) [b.mode, b.until] = ['graze', 6 + hash3(this.tick, b.i, 9)[0] * 22];
        break;
      default: {
        const nibble = Math.sin(rig.t * 0.31 + b.seed * 20);
        mood = b.mood;
        speed = nibble > 0.82 ? W.walk * 0.30 : 0;
        if (b.until < 0) {
          const q = hash3(this.tick, b.i, 10);
          b.mood = q[0] < 0.78 ? 'graze' : 'idle';
          if (q[1] < 0.55 || Math.hypot(h.gx - b.x, h.gz - b.z) > 34) {
            const a = b.i * 2.4 + q[2], r = [1.7, 3.2, 4.8, 7.2][this.recipe.size] * Math.sqrt(b.i + 0.4);
            [b.mode, b.until, b.tx, b.tz] = ['walk', 30, h.gx + Math.sin(a) * r, h.gz + Math.cos(a) * r];
          } else b.until = 5 + q[2] * 16;
        }
      }
    }
    b.seen = Math.max(0, (b.seen ?? 0) - dt);
    if (see && ['graze', 'walk'].includes(b.mode) && b.seen <= 0) {
      b.wait -= dt;
      if (b.wait < 0) [b.mode, b.until, b.wait] = ['look', 3 + b.seed * 5, 0.2 + b.seed * 1.6];
    }
    if (b.turnBack > 0) {
      [tx, tz] = [0, 0];
      speed = Math.max(speed, W.walk);
    }
    if (tx !== null) {
      let gx = tx - b.x, gz = tz - b.z;
      const l = Math.hypot(gx, gz) || 1;
      gx /= l;
      gz /= l;
      // Not through each other.
      if (speed > 0) for (const o of h.list) {
        if (o === b) continue;
        const ox = b.x - o.x, oz = b.z - o.z, d = Math.hypot(ox, oz), room = long * 1.25 + 0.3;
        if (d < room && d > 1e-3) {
          gx += ox / d * (1 - d / room) * 1.6;
          gz += oz / d * (1 - d / room) * 1.6;
        }
      }
      const e = wrapA(Math.atan2(gx, gz) - b.yaw), most = clamp(1.7 / Math.sqrt(long), 0.6, 2.8);
      turn = clamp(e * 2.4, -most, most);
      if (b.mode === 'visit' && Math.abs(e) < 0.5) turn = 0;
      speed *= clamp(1.25 - Math.abs(e) * 0.75, 0.12, 1);
    }
    rig.step(dt, { speed: speed / size, turn, look, mood });
    b.yaw += rig.w * dt;
    const v = rig.v * size * dt;
    b.x += Math.sin(b.yaw) * v;
    b.z += Math.cos(b.yaw) * v;
    b.fix *= Math.exp(-dt * 6);
    if ((b.x - b.ax) ** 2 + (b.z - b.az) ** 2 > (0.35 + long * 0.35) ** 2) this.ground(b);
  }

  /** Where one of them is, in the frame's own metres; `k` is how far up it. */
  spot(b, k = 0.6, to = new T.Vector3()) {
    const m = b.herd.m, x = b.x, z = b.z, y = b.y + b.sx * (x - b.ax) + b.sz * (z - b.az) + b.fix + this.p.H * b.size * k;
    return to.set(m[0] * x + m[1] * y + m[2] * z + m[3], m[4] * x + m[5] * y + m[6] * z + m[7], m[8] * x + m[9] * y + m[10] * z + m[11]);
  }

  /** Sort out who gets how much detail, and tell the card. */
  draw(list) {
    const E = this.was, L = this.each, hairy = this.meshes[3].userData.at ? L[3] : 0, shag = this.recipe.coat === 1;
    for (const b of list) {
      const a = b.herd.a, D = (b.herd.D ??= [0, 0, 0]);
      if (b.herd.told !== this.tick) {
        const q = add(E, mul(a.d, RAD + b.herd.h0), -1);
        D[0] = dot(q, a.e);
        D[1] = dot(q, a.d);
        D[2] = -dot(q, a.n);
        b.herd.told = this.tick;
      }
      b.far = Math.hypot(D[0] - b.x, D[1] - b.y, D[2] - b.z) / Math.sqrt(this.p.H);
    }
    list.sort((a, b) => a.far - b.far);
    const used = [0, 0, 0, 0], data = this.tex.image.data;
    let animals = 0;
    // The far ones give up their places first.
    for (let i = this.max.rows; i < list.length; i++) if (list[i].row >= 0) {
      this.rows.push(list[i].row);
      list[i].row = -1;
    }
    for (let i = 0; i < Math.min(list.length, this.max.rows); i++) {
      const b = list[i];
      let isNew = false;
      if (b.row < 0) {
        b.row = this.rows.pop() ?? -1;
        isNew = true;
      }
      if (b.row < 0) continue;
      if (b.due || isNew) {
        b.rig.pose();
        b.rig.write(data, b.row);
      }
      let k = b.far < 9 ? 2 : b.far < 48 ? 1 : 0;
      while (k > 0 && used[k] >= L[k]) k--;
      if (used[k] >= L[k]) continue;
      const fur = used[3] < hairy && (shag ? b.far < 20 : k === 2 && b.far < 7);
      animals++;
      this.place(this.meshes[k], used[k]++, b, fur ? 0 : 1);
      if (fur) for (let q = 0, n = this.meshes[3].userData.layers; q < n; q++) this.place(this.meshes[3], used[3] * n + q, b, (q + 1) / n);
      if (fur) used[3]++;
    }
    let tris = 0;
    this.meshes.forEach((m, k) => {
      const u = m.userData;
      m.visible = !!u.at && used[k] > 0;
      if (!m.visible) return;
      m.geometry.instanceCount = used[k] * u.layers;
      tris += u.tris * used[k] * u.layers;
      for (const a of Object.values(u.at)) {
        a.clearUpdateRanges();
        a.addUpdateRange(0, used[k] * u.layers * a.itemSize);
        a.needsUpdate = true;
      }
    });
    this.tex.needsUpdate = true;
    Object.assign(this.stats, { herds: this.herds.size, animals, triangles: tris });
  }

  place(mesh, i, b, layer) {
    const { iA, iB, iC, iP, iL } = mesh.userData.at, m = b.herd.m, s = b.size, c = Math.cos(b.yaw) * s, n = Math.sin(b.yaw) * s, x = b.x, z = b.z, y = b.y + b.sx * (x - b.ax) + b.sz * (z - b.az) + b.fix;
    // Turned, and then pushed up the hill rather than tipped over: legs stay under it, feet stay on the ground.
    const xx = c, xz = -n, xy = b.sx * c - b.sz * n, zx = n, zz = c, zy = b.sx * n + b.sz * c;
    for (const [a, o] of [[iA, 0], [iB, 4], [iC, 8]]) {
      a.array[i * 4] = m[o] * xx + m[o + 1] * xy + m[o + 2] * xz;
      a.array[i * 4 + 1] = m[o + 1] * s;
      a.array[i * 4 + 2] = m[o] * zx + m[o + 1] * zy + m[o + 2] * zz;
      a.array[i * 4 + 3] = m[o] * x + m[o + 1] * y + m[o + 2] * z + m[o + 3];
    }
    iP.array[i * 4] = b.row;
    iP.array[i * 4 + 1] = b.seed;
    iP.array[i * 4 + 2] = b.herd.fade;
    iP.array[i * 4 + 3] = b.tone;
    iL.array[i] = layer;
  }

  /** Whichever animal's within reach: where to put your hand, and what happens if you do. The locals would rather be asked. */
  near(p, r = 3) {
    let best = null, d = r;
    if (!this.p || !this.g.visible) return null;
    for (const h of this.herds.values()) if (!h.folk) for (const b of h.list) {
      if (b.row < 0 || !h.m) continue;
      const q = this.spot(b, 0.75, Q_).distanceTo(p) - this.p.H * b.size * 0.5;
      if (q < d) [d, best] = [q, b];
    }
    if (!best) return null;
    return {
      p: this.spot(best, 0.85), beast: best, recipe: this.recipe, height: this.p.top * this.p.H * best.size,
      pet: () => {
        [best.mode, best.until] = ['pet', 2.8];
        return 'happy';
      },
    };
  }
}
