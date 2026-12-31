// The one odd thing that a world can have. The machine in ODDS fits it, and nobody's ever asked it to; it goes a hundred
// metres or so from the landing place, where you'll see it, and it stays there for good. `world.odd` says which.
import * as T from '../vendor/three.js';
import { AIR, NOISE } from './glsl.js';
import { MATS, TEX, outfit, rng } from './gfx.js';
import { C, Kit } from './kit.js';
import { TARN, TARN_LEVEL, bumps } from './layout.js';
import { scan, shapes } from './scans.js';
import { ODD_NOTES } from './script.js';
import { outline, slab } from './shapes.js';
import { SKIN } from './skins.js';

const TAU = Math.PI * 2;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const near = (a, b, dt, k) => a + (b - a) * (1 - Math.exp(-dt * k));
const BRASS = { metal: 0.95, rough: 0.22 }, LACQUER = { rough: 0.05, skin: SKIN.smooth };

// ---------------------------------------------------------------- a grand piano

const CASE = outline([[-0.76, 1.2, 1], [0.76, 1.2, 1], [0.76, 0.34], [0.66, -0.06], [0.42, -0.40], [0.24, -0.74], [0.06, -1.10], [-0.26, -1.24], [-0.60, -1.17], [-0.76, -0.94, 1]], 9);
const BLACK = 0x060607, IVORY = 0xe6dfcc;

/** A full-size one, open, facing +z: that's where you'd sit. It's here because one's on a hill and another's on its way past. */
export function piano(k, { up = true, words = null } = {}) {
  const x0 = -0.735, z0 = 1.17, black = { ...LACQUER };
  k.add(slab(CASE, 0.355, { wall: 0.036, bevel: 0.005 }), 0, 0.665, 0, BLACK, black);
  k.add(slab(CASE, 0.03, { bevel: 0.004, mid: [-0.2, 0.3] }), 0, 0.655, 0, 0x1a1410, { rough: 0.5 });
  const inner = outline([[-0.72, 0.56, 1], [0.72, 0.56, 1], [0.72, 0.34], [0.62, -0.05], [0.38, -0.39], [0.20, -0.72], [0.03, -1.06], [-0.26, -1.20], [-0.57, -1.13], [-0.72, -0.92, 1]], 7);
  k.add(slab(inner, 0.02, { bevel: 0.002, mid: [-0.2, 0.1] }), 0, 0.875, 0, 0xb98a50, { rough: 0.35, skin: SKIN.woodZ });
  // The iron frame, which is gold, because of course it is.
  const gold = { metal: 0.75, rough: 0.34, skin: SKIN.smooth }, G = 0xb5873c;
  k.add(slab(inner, 0.018, { wall: 0.075, bevel: 0.006 }), 0, 0.918, 0, G, gold);
  k.box(1.42, 0.022, 0.17, 0, 0.916, 0.47, G, gold);
  const ends = [[-0.60, -1.05], [-0.30, -1.13], [0.10, -0.86], [0.36, -0.36], [0.62, 0.02]];
  ends.forEach(([x, z], i) => k.bar([-0.62 + i * 0.31, 0.945, 0.42], [x, 0.945, z], 0.013, G, { ...gold, seg: 8 }));
  for (let i = 0; i < 9; i++) k.cyl(0.02, 0.006, -0.6 + i * 0.15, 0.936, 0.52, BLACK, { seg: 14 });
  for (let i = 0; i < 74; i++) k.cyl(0.0042, 0.034, -0.66 + (i % 37) * 0.0365, 0.935, 0.435 + Math.floor(i / 37) * 0.03, C.steel, { metal: 0.95, rough: 0.2, seg: 6 });
  // Strings, long ones on the left. The low ones cross over the others, on their way to being important.
  const reach = (x) => (x < -0.4 ? -1.08 : x < 0.0 ? -1.08 + (x + 0.4) * 0.35 : -0.94 + smooth(0, 0.7, x) * 1.18);
  for (let i = 0; i < 62; i++) {
    const x = -0.40 + i * 0.0178;
    k.bar([x, 0.925, 0.40], [x + 0.02, 0.925, Math.min(0.30, reach(x) + 0.05)], 0.0011, 0xd8d8d2, { metal: 0.95, rough: 0.16, seg: 4 });
  }
  for (let i = 0; i < 22; i++) k.bar([-0.67 + i * 0.0165, 0.94, 0.40], [-0.52 + i * 0.026, 0.94, -1.03 + i * 0.006], 0.0030 - i * 0.00006, C.copper, { metal: 0.9, rough: 0.3, seg: 5 });
  k.box(1.36, 0.03, 0.02, 0, 0.935, 0.335, BLACK, black);
  for (let i = 0; i < 60; i++) k.box(0.0155, 0.03, 0.05, -0.655 + i * 0.0222, 0.945, 0.30, BLACK, { ...black, bevel: 0.003 });
  k.bar([-0.55, 0.905, -0.86], [0.52, 0.905, 0.02], 0.014, 0xa77a45, { square: true, rough: 0.4, skin: SKIN.woodX });
  // The keys, fifty-two and thirty-six.
  k.box(1.44, 0.03, 0.42, 0, 0.665, 0.96, 0x1a1410, { bevel: 0.002 });
  for (let i = 0; i < 52; i++) {
    const x = -0.6011 + (i + 0.5) * 0.02312;
    k.box(0.0222, 0.024, 0.15, x, 0.715, 1.075, IVORY, { rough: 0.16, bevel: 0.0022, skin: SKIN.smooth });
    if (i < 51 && [0, 2, 3, 5, 6].includes(i % 7)) k.box(0.0112, 0.013, 0.095, x + 0.0116, 0.738, 1.044, BLACK, { rough: 0.2, bevel: 0.003, skin: SKIN.smooth });
  }
  for (const s of [-1, 1]) k.box(0.105, 0.075, 0.22, s * 0.655, 0.69, 1.09, BLACK, { ...black, bevel: 0.014 });
  k.box(1.44, 0.045, 0.028, 0, 0.675, 1.182, BLACK, { ...black, bevel: 0.006 });
  k.box(1.21, 0.006, 0.012, 0, 0.74, 0.993, C.red, { rough: 0.95, bevel: 0.001 });
  k.at(0, 0.745, 0.975, [-0.10, 0, 0], () => {
    k.box(1.31, 0.17, 0.018, 0, 0, 0, BLACK, { ...black, bevel: 0.006 });
    if (words) k.panel(0.22, 0.055, 0, 0.085, 0.0095, 0xffffff, { mat: 'sign', uvs: words, rough: 0.2 });
  });
  // Where the music goes.
  k.at(0, 1.02, 0.60, [-0.30, 0, 0], () => {
    k.box(0.72, 0.23, 0.014, 0, 0.0, 0, BLACK, { ...black, bevel: 0.005 }).box(0.74, 0.012, 0.045, 0, -0.005, 0.02, BLACK, { ...black, bevel: 0.004 });
  });
  k.box(1.40, 0.014, 0.10, 0, 1.0, 0.60, BLACK, { ...black, bevel: 0.004 });
  // The lid, folded back on itself at the front, on its stick.
  if (up) {
    const a = 0.60;
    k.at(-0.775, 1.022, 0, [0, 0, a], () => {
      const lid = CASE.filter(([, z]) => z < 0.56).map(([x, z]) => [x + 0.775 + (x > 0 ? 0.014 : 0), z]);
      lid.push([0, 0.56], [1.549, 0.56]);
      lid.sort((p, q) => Math.atan2(p[1] + 0.2, p[0] - 0.6) - Math.atan2(q[1] + 0.2, q[0] - 0.6));
      k.add(slab(lid, 0.021, { bevel: 0.006, mid: [0.6, -0.1] }), 0, 0, 0, BLACK, black);
      k.box(1.545, 0.019, 0.64, 0.775, 0.0225, 0.235, BLACK, { ...black, bevel: 0.006 });
      for (const z of [-0.7, 0.0, 0.45]) k.cyl(0.007, 0.09, 0.004, 0.005, z, C.brass, { lie: 'z', ...BRASS, seg: 8 });
    });
    k.bar([0.70, 1.02, 0.10], [-0.775 + Math.cos(a) * 1.30, 1.02 + Math.sin(a) * 1.30, 0.06], 0.011, BLACK, { ...black, seg: 10 });
  } else k.add(slab(CASE, 0.024, { bevel: 0.006, mid: [-0.2, 0.3] }), 0, 1.022, 0, BLACK, black);
  // Three legs, on wheels, and the pedals.
  for (const [x, z] of [[-0.61, 0.95], [0.61, 0.95], [-0.30, -0.86]]) {
    k.box(0.15, 0.10, 0.15, x, 0.56, z, BLACK, { ...black, bevel: 0.012 });
    k.add(new T.CylinderGeometry(0.095, 0.056, 0.46, 4, 1), x, 0.33, z, BLACK, { ...black, ry: Math.PI / 4 });
    k.cyl(0.05, 0.022, x, 0.085, z, C.brass, { ...BRASS, seg: 18 }).cyl(0.036, 0.028, x, 0.036, z, C.brass, { lie: 'x', ...BRASS, seg: 20 }).box(0.036, 0.06, 0.05, x, 0.045, z, C.brass, { ...BRASS, bevel: 0.006 });
  }
  for (const s of [-1, 1]) k.box(0.034, 0.44, 0.034, s * 0.085, 0.215, 0.62, BLACK, { ...black, bevel: 0.008 });
  k.box(0.27, 0.075, 0.12, 0, 0.145, 0.62, BLACK, { ...black, bevel: 0.01 });
  for (const s of [-1, 0, 1]) k.box(0.034, 0.011, 0.19, s * 0.068, 0.155, 0.735, C.brass, { ...BRASS, bevel: 0.005 }).bar([s * 0.068, 0.21, 0.62], [s * 0.068, 0.66, 0.60], 0.004, C.brass, { ...BRASS, seg: 6 });
  k.bar([-0.05, 0.60, 0.5], [-0.03, 0.17, 0.60], 0.008, C.brass, BRASS).bar([0.05, 0.60, 0.5], [0.03, 0.17, 0.60], 0.008, C.brass, BRASS);
  void x0;
  void z0;
}

/** What you'd sit on to play it. */
export function stool(k) {
  k.box(0.62, 0.055, 0.36, 0, 0.405, 0, BLACK, { ...LACQUER, bevel: 0.008 });
  k.box(0.60, 0.075, 0.34, 0, 0.455, 0, 0x120f0e, { rough: 0.5, bevel: 0.03, skin: SKIN.rubber });
  for (let i = 0; i < 6; i++) k.ball(0.009, -0.22 + (i % 3) * 0.22, 0.531, i < 3 ? -0.075 : 0.075, 0x0b0909, { rough: 0.5, seg: 10, s: [1, 0.35, 1] });
  for (const x of [-0.265, 0.265]) for (const z of [-0.14, 0.14]) k.add(new T.CylinderGeometry(0.032, 0.021, 0.41, 4, 1), x, 0.205, z, BLACK, { ...LACQUER, ry: Math.PI / 4 });
  for (const s of [-1, 1]) k.cyl(0.026, 0.03, s * 0.33, 0.43, 0, C.brass, { lie: 'x', ...BRASS, seg: 18 });
}

// ---------------------------------------------------------------- where they go

const AT = [64, -44], FACE = (x, z, tx, tz) => Math.atan2(tx - x, tz - z);
/** Where each kind stands, how much room it wants, and how far off you can still put a hand to it. */
export const SPOTS = [
  null,
  { at: AT, room: 13, bare: [], hand: 6 },
  { at: [TARN.x, TARN.z], room: 0, bare: [], hand: 15 },
  { at: AT, room: 9, bare: [[0, 0, 4.0]], hand: 4.6 },
  { at: [24, -44], also: [-56, -44], room: 4.5, bare: [[0, 0.1, 1.2]], hand: 2.6 },
  { at: [28, -60], room: 7, bare: [[-2.6, 1.7, 2.6], [0, 1.7, 2.6], [2.6, 1.7, 2.6], [0, -0.4, 2]], hand: 3.6 },
  { at: [24, -44], room: 6, bare: [[0, 0, 1.5], [0, 1.9, 0.6]], hand: 3.4 },
  { at: [62, -42], room: 13, bare: [], hand: 7 },
];
export const KINDS = SPOTS.length - 1;

/** Any words they need. They have to be on the sheet before it goes to the card. */
export function oddWords(sheet) {
  const blue = { bg: '#1d3f66', fg: '#f4f1e6' };
  return {
    stop: sheet.enamel('BUS STOP', 200, 64, { ...blue, scale: 0.7 }),
    no: sheet.enamel('42', 200, 150, { bg: '#efe6cf', fg: '#9b2a1c', border: '#1d3f66', scale: 0.86 }),
    ask: sheet.enamel('BY REQUEST', 200, 40, { bg: '#9b2a1c', scale: 0.66 }),
    times: sheet.paper(['# SERVICE 42', 'First bus   see last bus', 'Last bus    see first bus', 'Then every  so often', '', 'Sundays: the stop does', 'not stop here.'], 230, 210, { px: 15, bg: '#efe8d2' }),
    card: sheet.paper(['To whom it', 'may concern'], 110, 60, { px: 14, bg: '#efe8d2' }),
    maker: sheet.put(180, 46, (g) => {
      g.fillStyle = '#060607';
      g.fillRect(0, 0, 180, 46);
      g.fillStyle = '#c9a45a';
      g.font = 'italic 27px "Hammersmith One", serif';
      g.textAlign = 'center';
      g.fillText('Farthing & Oke', 90, 32, 168);
    }),
    size: sheet.enamel('ONE SIZE', 160, 60, { bg: '#efe6cf', fg: '#33302a', border: '#9b2a1c', scale: 0.6 }),
    seven: sheet.enamel('7½', 60, 48, { bg: '#c8a253', fg: '#241a0c', border: '#8d6d2c', scale: 0.8 }),
  };
}

// ---------------------------------------------------------------- the things themselves

const mesh = (g, m, cast = true) => Object.assign(new T.Mesh(g, m), { castShadow: cast, receiveShadow: cast });

/** Stones out of the same quarry as the ones lying about, but lit like a thing and not like the ground. */
/** They were photographed sitting on something, so nobody's got the undersides. This pulls the skin down round the bottom of one and joins it up. */
function whole(q) {
  q.computeBoundingBox();
  const p = q.attributes.position, b = q.boundingBox, c = b.getCenter(new T.Vector3()), n = p.count, BINS = 48, far = new Float32Array(BINS), way = new Float32Array(n), v = new T.Vector3(), FROM = 1.0;
  c.y = b.min.y + (b.max.y - b.min.y) * 0.34;
  let mean = 0;
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(p, i).sub(c);
    const a = Math.floor(((Math.atan2(v.z, v.x) / TAU + 1) % 1) * BINS), l = v.length();
    way[i] = Math.acos(clamp(v.y / l, -1, 1));
    far[a] = Math.max(far[a], way[i]);
    mean += l / n;
  }
  const edge = (a) => {
    const x = ((a / TAU + 1) % 1) * BINS - 0.5, i = Math.floor(x), k = x - i, at = (j) => Math.max(1.5, far[(j + BINS) % BINS]);
    return at(i) * (1 - k) + at(i + 1) * k;
  };
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(p, i).sub(c);
    const a = Math.atan2(v.z, v.x), l = v.length(), t = way[i], k = clamp((t - FROM) / (edge(a) - FROM)), to = t < FROM ? t : FROM + (Math.PI - FROM) * k, d = l + (mean * 0.80 - l) * k * k * (3 - 2 * k);
    p.setXYZ(i, Math.sin(to) * Math.cos(a) * d, Math.cos(to) * d, Math.sin(to) * Math.sin(a) * d);
  }
  // Which way it faces now, all round, with no line where the picture's been cut.
  const N = new Map(), x = q.index.array, A = new T.Vector3(), B = new T.Vector3(), C = new T.Vector3(), key = (i) => `${Math.round(p.getX(i) * 2e3)},${Math.round(p.getY(i) * 2e3)},${Math.round(p.getZ(i) * 2e3)}`, keys = Array.from({ length: n }, (_, i) => key(i));
  for (let i = 0; i < x.length; i += 3) {
    A.fromBufferAttribute(p, x[i]);
    B.fromBufferAttribute(p, x[i + 1]).sub(A);
    C.fromBufferAttribute(p, x[i + 2]).sub(A);
    B.cross(C);
    for (let j = 0; j < 3; j++) {
      const k = keys[x[i + j]], w = N.get(k);
      w ? w.add(B) : N.set(k, B.clone());
    }
  }
  const nor = q.attributes.normal;
  for (let i = 0; i < n; i++) {
    const w = N.get(keys[i]);
    if (w && w.lengthSq() > 0) nor.setXYZ(i, ...v.copy(w).normalize().toArray());
  }
}

function boulders(list, then) {
  const g = new T.Group();
  g.kinds = [];
  shapes('land-rocks.bin').then((all) => ['a', 'b'].forEach((id, i) => {
    const s = all[id], q = new T.BufferGeometry(), mine = list.filter((o) => o.kind === i);
    if (!mine.length || g.gone) return;
    for (const [n, w] of [['position', 3], ['normal', 3], ['uv', 2]]) q.setAttribute(n, new T.BufferAttribute(s[n], w));
    q.setIndex(new T.BufferAttribute(s.index, 1));
    whole(q);
    const m = new T.MeshStandardMaterial({ map: scan(`land-rock-${id}-c`, { flat: [96, 84, 66], srgb: true }), normalMap: scan(`land-rock-${id}-n`), roughness: 1, metalness: 0 });
    m.onBeforeCompile = (h) => {
      h.fragmentShader = h.fragmentShader
        .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(.35, .5, .15))), .40) * 1.75;')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(texture2D(normalMap, vNormalMapUv).b, .4, 1.);')
        .replace('#include <normal_fragment_maps>', T.ShaderChunk.normal_fragment_maps.replaceAll('texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0', 'vec3(texture2D( normalMap, vNormalMapUv ).xy * 2. - 1., 0.); mapN.z = sqrt(max(1. - dot(mapN.xy, mapN.xy), .05))'));
    };
    m.customProgramCacheKey = () => 'boulder';
    const t = new T.InstancedMesh(q, m, mine.length);
    t.castShadow = t.receiveShadow = true;
    t.frustumCulled = false;
    t.list = mine;
    g.kinds.push(t);
    g.add(t);
    then?.(t);
  })).catch((e) => console.warn(`no boulders: ${e.message}`));
  return g;
}

const M = new T.Matrix4(), Q = new T.Quaternion(), Q2 = new T.Quaternion(), S = new T.Vector3(), P = new T.Vector3(), UP = new T.Vector3(0, 1, 0);

const MAKE = [null, stones, rain, lighthouse, doors, busStop, onAHill, deckchair];

/** Boulders, in a ring, not on anything. */
function stones(o) {
  const r = rng(77), list = [], tilt = new T.Quaternion().setFromAxisAngle(new T.Vector3(0.4, 0, 1).normalize(), 0.16);
  const add = (a, rad, y, size) => list.push({ kind: r() < 0.5 ? 0 : 1, a, rad, y, size, ax: new T.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize(), turn: r() * 6, w: (0.04 + r() * 0.09) / size, bob: r() * 6, s: [0.85 + r() * 0.3, 0.8 + r() * 0.45, 0.85 + r() * 0.3] });
  for (let i = 0; i < 15; i++) add((i + r() * 0.35) / 15 * TAU, 8.4 + (r() - 0.5) * 1.3, (r() - 0.5) * 1.2, 0.75 + r() ** 1.7 * 1.25);
  for (let i = 0; i < 90; i++) add(r() * TAU, 8.4 + (r() - 0.5) * 3.6, (r() - 0.5) * 2.4, 0.05 + r() ** 3 * 0.34);
  const g = boulders(list), y = o.y + 6.6;
  o.g.add(g);
  o.p.set(o.x, o.y + 2.2, o.z);
  o.each = (dt, t) => {
    for (const m of g.kinds) {
      m.list.forEach((q, i) => {
        const a = q.a + t * 0.055 * (8.4 / q.rad) ** 1.5;
        P.set(Math.cos(a) * q.rad, q.y + Math.sin(t * 0.35 + q.bob) * 0.12, Math.sin(a) * q.rad).applyQuaternion(tilt);
        m.setMatrixAt(i, M.compose(P.add(S.set(o.x, y, o.z)), Q.setFromAxisAngle(q.ax, q.turn + t * q.w * 2.4), S.set(...q.s).multiplyScalar(q.size)));
      });
      m.instanceMatrix.needsUpdate = true;
    }
  };
  o.gone = () => (g.gone = true);
}

/** It falls out of the water and goes home. */
function rain(o) {
  const n = { low: 1700, high: 6400 }[o.tier] ?? 3800, r = rng(12), q = new T.InstancedBufferGeometry(), b = new T.PlaneGeometry(1, 1);
  q.index = b.index;
  q.attributes.position = b.attributes.position;
  q.attributes.uv = b.attributes.uv;
  const at = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const a = r() * TAU, d = Math.sqrt(r()) * (TARN.r - 2.6);
    at.set([Math.cos(a) * d, Math.sin(a) * d, r(), 0.7 + r() * 0.6], i * 4);
  }
  q.setAttribute('aAt', new T.InstancedBufferAttribute(at, 4));
  q.instanceCount = n;
  const u = { uTime: AIR.uTime, uSkyHere: o.light.uSkyHere, uSunHere: o.light.uSunHere, uKeyDir: o.light.uKeyDir, uPx: { value: 1 / 700 }, uMid: { value: new T.Vector3(o.x, TARN_LEVEL, o.z) }, uGrunge: { value: TEX.grunge } };
  const LIT = 'uniform vec3 uSkyHere, uSunHere, uKeyDir; uniform mat3 uTurn;';
  const drops = new T.Mesh(q, new T.ShaderMaterial({
    glslVersion: T.GLSL3, transparent: true, depthWrite: false, uniforms: u, side: T.DoubleSide,
    vertexShader: `attribute vec4 aAt; uniform float uTime, uPx; uniform vec3 uMid; varying vec2 vUv; varying float vA; varying vec3 vD;
      void main() { vUv = uv; float tall = 46., speed = 7.6 * aAt.w, k = fract(aAt.z + uTime * speed / tall), y = k * tall, fast = min(1., .25 + y * .5);
        vec3 c = (modelMatrix * vec4(uMid + vec3(aAt.x + sin(aAt.z * 40. + y * .2) * .15, y, aAt.y), 1.)).xyz, up = normalize(mat3(modelMatrix) * vec3(0., 1., 0.)), v = c - cameraPosition; float d = length(v); v /= d; vec3 s = normalize(cross(v, up));
        float w = .0085, wide = max(w, d * uPx * 1.25); vec3 p = c + s * position.x * wide + up * position.y * .46 * fast * aAt.w; vD = v;
        vA = min(1., 1.5 * w / wide) * smoothstep(1., .55, k) * smoothstep(.3, 1.2, d); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
    fragmentShader: `precision highp float; out vec4 col; varying vec2 vUv; varying float vA; varying vec3 vD; uniform vec3 uSkyHere, uSunHere, uKeyDir;
      void main() { float a = smoothstep(0., .3, vUv.x) * smoothstep(1., .7, vUv.x) * smoothstep(0., .2, vUv.y) * smoothstep(1., .7, vUv.y); float glow = pow(max(dot(normalize(vD), uKeyDir), 0.), 7.);
        col = vec4((uSkyHere * 2.1 + uSunHere * (.10 + 2.2 * glow)), a * vA); }`,
  }));
  // From across the grass it's a grey smear, standing up.
  const veil = new T.Mesh(new T.PlaneGeometry(1, 1, 1, 12), new T.ShaderMaterial({
    glslVersion: T.GLSL3, transparent: true, depthWrite: false, uniforms: u, side: T.DoubleSide,
    vertexShader: `uniform vec3 uMid; varying vec2 vUv; varying vec3 vD; varying float vF;
      void main() { vUv = uv; vec3 up = normalize(mat3(modelMatrix) * vec3(0., 1., 0.)), c = (modelMatrix * vec4(uMid, 1.)).xyz, v = c - cameraPosition; v -= up * dot(v, up); float d = length(v); vF = smoothstep(7., 22., d); vec3 s = normalize(cross(v / max(d, .01), up)), p = c + s * position.x * ${(TARN.r * 2 - 4).toFixed(1)} * (1. + uv.y * .12) + up * uv.y * 170.; vD = p - cameraPosition; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
    fragmentShader: `precision highp float; out vec4 col; varying vec2 vUv; varying vec3 vD; varying float vF; uniform vec3 uSkyHere, uSunHere, uKeyDir; uniform float uTime; uniform sampler2D uGrunge;
      void main() { float x = vUv.x * 2. - 1., n = texture(uGrunge, vec2(vUv.x * 1.7, vUv.y * .9 - uTime * .055)).r, m = texture(uGrunge, vec2(vUv.x * 4.3 + .3, vUv.y * 1.5 - uTime * .085)).g;
        float a = sqrt(max(1. - x * x, 0.)) * smoothstep(1., .82, abs(x)) * mix(.4, 1., smoothstep(.25, .75, n * .6 + m * .4)) * smoothstep(1., .15, vUv.y) * smoothstep(0., .008, vUv.y), glow = pow(max(dot(normalize(vD), uKeyDir), 0.), 6.);
        col = vec4(uSkyHere * mix(1.0, .72, vUv.y) + uSunHere * (.05 + 1.3 * glow), a * .74 * vF); }`,
  }));
  // Rings, closing up.
  const N = Math.floor(n / 11), rq = new T.InstancedBufferGeometry(), rat = new Float32Array(N * 4);
  rq.index = b.index;
  rq.attributes.position = b.attributes.position;
  rq.attributes.uv = b.attributes.uv;
  for (let i = 0; i < N; i++) {
    const a = r() * TAU, d = Math.sqrt(r()) * (TARN.r - 2.8);
    rat.set([Math.cos(a) * d, Math.sin(a) * d, r(), 0.5 + r() * 0.7], i * 4);
  }
  rq.setAttribute('aAt', new T.InstancedBufferAttribute(rat, 4));
  rq.instanceCount = N;
  const rings = new T.Mesh(rq, new T.ShaderMaterial({
    glslVersion: T.GLSL3, transparent: true, depthWrite: false, uniforms: u, side: T.DoubleSide,
    vertexShader: `attribute vec4 aAt; uniform float uTime; uniform vec3 uMid; varying vec2 vUv; varying float vK;
      void main() { vUv = uv * 2. - 1.; float t = uTime * .9 * aAt.w + aAt.z; vK = 1. - fract(t); vec2 j = fract(sin(floor(t) * vec2(12.9, 78.2) + aAt.zw * 91.) * 437.5) - .5; vec3 p = uMid + vec3(aAt.x + j.x, .012, aAt.y + j.y) + vec3(position.x, 0., position.y) * .62 * aAt.w; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(p, 1.); }`,
    fragmentShader: `precision highp float; out vec4 col; varying vec2 vUv; varying float vK; uniform vec3 uSkyHere, uSunHere;
      void main() { float r = length(vUv), w = max(fwidth(r) * 1.2, .05), a = smoothstep(w, 0., abs(r - vK * .92)) * (1. - vK) + smoothstep(w, 0., abs(r - vK * .55)) * (1. - vK) * .5; col = vec4(uSkyHere * 2.2 + uSunHere * .3, a * .55 * smoothstep(.12, .05, w)); }`,
  }));
  for (const [m, z] of [[veil, 4], [drops, 5], [rings, 3]]) {
    m.frustumCulled = false;
    m.renderOrder = z;
    o.g.add(m);
  }
  o.p.set(o.x, TARN_LEVEL + 1.6, o.z);
  o.each = (dt, t, game) => {
    u.uPx.value = 2 * Math.tan(game.camera.fov * Math.PI / 360) / (game.renderer?.domElement.height || 700);
    o.wet = near(o.wet ?? 0, smooth(38, 9, o.away), dt, 2);
    if (game.sound.ctx) {
      o.noise ??= game.sound.loop(game.sound.white, 'bandpass', 2600, 0.5);
      game.sound.level(o.noise.g, o.wet * 0.05, 0.4);
    }
  };
  o.gone = (game) => o.noise && game?.sound.level(o.noise.g, 0, 0.2);
}

/** It's lit, and there's a rowing boat. There isn't any sea. */
function lighthouse(o) {
  const k = new Kit(), WHITE = 0xe4e0d4, RED = 0x8e2a1e, H = 21, R0 = 3.0, R1 = 1.85, rad = (y) => R1 + (R0 - R1) * (1 - y / H) ** 1.7, wall = { rough: 0.55, skin: SKIN.paint, seg: 56 };
  k.turn([[0, -1.6], [3.9, -1.6], [3.8, 0.25], [3.55, 0.45], [3.3, 0.5], [0, 0.5]], 0, 0, 0, 0x8d8a80, { rough: 0.9, skin: SKIN.concrete, seg: 40 });
  for (let i = 0; i < 6; i++) {
    const a = 0.45 + i / 6 * (H - 0.45), b = 0.45 + (i + 1) / 6 * (H - 0.45);
    k.turn(Array.from({ length: 9 }, (_, j) => a + (b - a) * j / 8).map((y) => [rad(y), y]), 0, 0, 0, i % 2 ? RED : WHITE, wall);
  }
  // The gallery, a bit of rail round it, and the brackets underneath.
  k.turn([[1.8, H - 0.6], [2.0, H - 0.42], [2.55, H - 0.12], [2.75, H - 0.08], [2.75, H + 0.1], [0, H + 0.1]], 0, 0, 0, WHITE, wall);
  for (let i = 0; i < 28; i++) {
    const a = i / 28 * TAU, x = Math.cos(a) * 2.62, z = Math.sin(a) * 2.62;
    k.bar([x, H + 0.1, z], [x, H + 1.15, z], i % 4 ? 0.012 : 0.024, 0x26282a, { metal: 0.4, rough: 0.5 });
  }
  for (const y of [0.45, 0.8, 1.15]) k.ring(2.62, y > 1 ? 0.028 : 0.014, 0, H + y, 0, 0x26282a, { rx: Math.PI / 2, seg: 56, metal: 0.4, rough: 0.5 });
  // The lamp room.
  k.turn([[1.42, H + 0.1], [1.42, H + 0.85], [1.5, H + 0.9], [1.5, H + 0.98], [0, H + 0.98]], 0, 0, 0, WHITE, wall);
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * TAU, b = (i + 1) / 12 * TAU, q = (w, y) => [Math.cos(w) * 1.38, H + y, Math.sin(w) * 1.38];
    k.bar(q(a, 0.98), q(b, 2.0), 0.018, 0x24262a, { metal: 0.5, rough: 0.4 }).bar(q(b, 0.98), q(a, 2.0), 0.018, 0x24262a, { metal: 0.5, rough: 0.4 }).bar(q(a, 2.0), q(b, 3.0), 0.018, 0x24262a, { metal: 0.5, rough: 0.4 }).bar(q(b, 2.0), q(a, 3.0), 0.018, 0x24262a, { metal: 0.5, rough: 0.4 });
  }
  k.cyl(1.36, 2.02, 0, H + 0.98, 0, 0xdfeeee, { mat: 'glass', rough: 0.03, open: true, seg: 24 });
  k.turn([[1.62, H + 2.98], [1.66, H + 3.06], [1.5, H + 3.16], [1.2, H + 3.6], [0.7, H + 3.98], [0.24, H + 4.14], [0.2, H + 4.3], [0, H + 4.3]], 0, 0, 0, RED, { rough: 0.4, seg: 40, skin: SKIN.paint });
  k.ball(0.26, 0, H + 4.44, 0, C.brass, { ...BRASS, rough: 0.4 }).cyl(0.022, 1.1, 0, H + 4.6, 0, 0x2a2c2e, { metal: 0.6 }).bar([-0.42, H + 5.3, 0], [0.5, H + 5.3, 0], 0.014, C.brass, BRASS).add(new T.ConeGeometry(0.08, 0.22, 4), 0.58, H + 5.3, 0, C.brass, { ...BRASS, rz: -Math.PI / 2 });
  // A front door, three windows on the way up, and somebody's put the light on in one.
  const on = (a, y, fn) => {
    const r2 = rad(y + 0.6), lean = Math.atan2(rad(y) - rad(y + 1.2), 1.2);
    k.at(Math.sin(a) * r2, y, Math.cos(a) * r2, [0, a, 0], () => k.at(0, 0.6, 0, [-lean, 0, 0], () => k.at(0, -0.6, 0, 0, fn)));
  };
  const face = o.turn;
  k.at(0, 0, 0, face, () => {
    on(0, 0.5, () => {
      k.box(1.35, 2.35, 0.30, 0, 0, -0.02, 0xcfcabb, { rough: 0.8, skin: SKIN.concrete }).box(0.95, 2.0, 0.07, 0, 0.02, 0.13, 0x23485a, { rough: 0.4, bevel: 0.02 });
      for (const [x, y, w, h] of [[-0.2, 0.2, 0.3, 0.6], [0.2, 0.2, 0.3, 0.6], [-0.2, 1.0, 0.3, 0.8], [0.2, 1.0, 0.3, 0.8]]) k.box(w, h, 0.02, x, y, 0.165, 0x1f4152, { rough: 0.4, bevel: 0.012 });
      k.ball(0.035, 0.36, 0.98, 0.2, C.brass, { ...BRASS, seg: 14 });
      k.box(1.7, 0.2, 0.9, 0, -0.18, 0.45, 0x8d8a80, { rough: 0.9, skin: SKIN.concrete }).box(1.9, 0.22, 1.5, 0, -0.40, 0.6, 0x86837a, { rough: 0.9, skin: SKIN.concrete }).box(2.1, 0.8, 2.1, 0, -1.2, 0.75, 0x807d75, { rough: 0.9, skin: SKIN.concrete });
    });
    for (const [a, y, lit] of [[0.32, 5.6, 0], [-0.45, 9.8, 1], [0.38, 14.2, 0]]) on(a, y, () => {
      k.box(0.86, 1.25, 0.22, 0, 0, -0.02, 0xcfcabb, { rough: 0.8, skin: SKIN.concrete }).box(0.6, 0.95, 0.04, 0, 0.15, 0.10, lit ? 0xffb45e : 0x0d1418, lit ? { glow: 0.9, rough: 0.3 } : { rough: 0.06, skin: SKIN.smooth });
      k.box(0.6, 0.03, 0.05, 0, 0.6, 0.115, WHITE).box(0.03, 0.95, 0.05, 0, 0.15, 0.115, WHITE).box(1.0, 0.08, 0.3, 0, -0.05, 0.02, 0xcfcabb, { rough: 0.8, skin: SKIN.concrete });
    });
    on(0.62, 1.5, () => {
      k.ring(0.32, 0.075, 0, 0.3, 0.1, 0xe8e2d2, { rough: 0.6, seg: 40, sides: 14 });
      for (let i = 0; i < 4; i++) k.ring(0.32, 0.078, 0, 0.3, 0.1, RED, { rough: 0.6, seg: 10, sides: 14, arc: 0.5, rz: i * Math.PI / 2 + 0.5 });
      k.ring(0.41, 0.010, 0, 0.3, 0.12, 0xb7a98a, { rough: 0.95, seg: 40 });
    });
    on(-0.36, 1.1, () => k.ring(0.13, 0.022, 0, 0, 0.12, 0x5a4a3c, { metal: 0.7, rough: 0.6 }).box(0.09, 0.09, 0.14, 0, 0.09, 0.04, 0x5a4a3c, { metal: 0.7, rough: 0.6 }));
    on(-0.20, 1.35, () => k.panel(0.30, 0.17, 0, 0.35, 0.02, 0xffffff, { mat: 'sign', uvs: o.words.card, rough: 0.9 }));
  });
  const all = k.build();
  all.position.set(o.x, o.y, o.z);
  o.g.add(all);
  // The lamp: rings of glass round a light, and it goes round.
  const q = new Kit(), lens = { rough: 0.05, metal: 0.1, glow: 0.55, skin: SKIN.smooth };
  for (let i = 0; i < 11; i++) q.ring(0.52 * Math.cos((i - 5) * 0.19), 0.045, 0, (i - 5) * 0.135, 0, 0xfff0c8, { rx: Math.PI / 2, ...lens, seg: 40, sides: 5 });
  for (const s of [-1, 1]) q.ball(0.30, 0, 0, s * 0.42, 0xfff2d0, { ...lens, glow: 1.6, s: [1, 1, 0.45], seg: 24 });
  for (const x of [-0.5, 0.5]) q.bar([x, -0.8, 0], [x, 0.8, 0], 0.03, C.brass, BRASS);
  q.cyl(0.6, 0.08, 0, -0.86, 0, C.brass, { ...BRASS, seg: 32 }).cyl(0.56, 0.05, 0, 0.8, 0, C.brass, { ...BRASS, seg: 32 }).cyl(0.2, 0.3, 0, -1.1, 0, C.brass, { ...BRASS, seg: 24 });
  const lamp = new T.Group();
  lamp.add(q.build({ cast: false }));
  lamp.position.set(o.x, o.y + H + 2.0, o.z);
  const u = { uK: { value: 0 }, uFacing: { value: 0 } };
  const bm = new T.ShaderMaterial({
    glslVersion: T.GLSL3, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { ...u, uTime: AIR.uTime, uGrunge: { value: TEX.grunge } },
    vertexShader: 'varying vec3 vP; varying vec3 vV; varying vec3 vN2; void main() { vP = position; vec4 w = modelMatrix * vec4(position, 1.); vV = w.xyz - cameraPosition; vN2 = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `precision highp float; out vec4 col; varying vec3 vP; varying vec3 vV; varying vec3 vN2; uniform float uK, uTime; uniform sampler2D uGrunge;
      void main() { float z = abs(vP.z), f = pow(abs(dot(normalize(vV), normalize(vN2))), 2.2), n = texture(uGrunge, vec2(z * .008 - uTime * .004, vP.y * .02 + uTime * .002)).r;
        col = vec4(vec3(1., .86, .58) * f * uK * exp(-z * .012) * smoothstep(0., 3., z) * (.6 + .8 * n) * smoothstep(1.5, 8., length(vV)), 1.); }`,
  });
  for (const s of [0, Math.PI]) {
    const g = new T.CylinderGeometry(6.5, 0.36, 170, 28, 10, true);
    g.rotateX(Math.PI / 2);
    g.translate(0, 0, 85);
    g.rotateY(s);
    const m = new T.Mesh(g, bm);
    m.frustumCulled = false;
    m.renderOrder = 6;
    lamp.add(m);
  }
  const flare = new T.Mesh(new T.PlaneGeometry(1, 1), new T.ShaderMaterial({
    glslVersion: T.GLSL3, transparent: true, depthWrite: false, depthTest: true, blending: T.AdditiveBlending, uniforms: u,
    vertexShader: 'varying vec2 vUv; uniform float uFacing; void main() { vUv = uv * 2. - 1.; vec4 c = viewMatrix * modelMatrix * vec4(0., 0., 0., 1.); c.xyz *= 1. - 1.6 / length(c.xyz); c.xy += position.xy * (2.4 + 9. * uFacing) * (.4 + length(c.xyz) * .012); gl_Position = projectionMatrix * c; }',
    fragmentShader: 'precision highp float; out vec4 col; varying vec2 vUv; uniform float uK, uFacing; void main() { float r = length(vUv), a = pow(max(1. - r, 0.), 3.); col = vec4(vec3(1., .84, .55) * (a * a * 7. * uFacing + a * .5) * (.25 + uK * 2.2), 1.); }',
  }));
  flare.frustumCulled = false;
  flare.renderOrder = 7;
  lamp.add(flare);
  o.g.add(lamp);
  // Rocks round the bottom, for the ships to have been kept off.
  const r = rng(9), list = [];
  for (let i = 0; i < 17; i++) {
    const a = face + 0.75 + i / 17 * (TAU - 1.5), d = 3.9 + r() * 1.9, x = Math.sin(a) * d, z = Math.cos(a) * d, size = 0.45 + r() * 0.95;
    list.push({ kind: i % 2, x: o.x + x, z: o.z + z, y: bumps(o.x + x, o.z + z) + size * 0.12, size, turn: r() * 6 });
    o.solid(x, z, size * 0.7);
  }
  o.g.add(boulders(list, (m) => m.list.forEach((s, i) => m.setMatrixAt(i, M.compose(P.set(s.x, s.y, s.z), Q.setFromAxisAngle(UP, s.turn), S.setScalar(s.size))))));
  o.solid(0, 0, 3.7);
  // And a boat, tied up, in case.
  const b = new Kit();
  boat(b);
  const bx = Math.sin(face - 0.62) * 8.2, bz = Math.cos(face - 0.62) * 8.2, bg = b.build(), by = bumps(o.x + bx, o.z + bz);
  bg.position.set(o.x + bx, by + 0.10, o.z + bz);
  bg.rotation.set(0, face + 0.95, 0.24, 'YXZ');
  o.g.add(bg);
  for (const s of [-1.1, 0, 1.1]) o.solid(bx + Math.sin(face + 0.95) * s, bz + Math.cos(face + 0.95) * s, 0.7);
  const rope = new Kit(), top = new T.Vector3(0, 0.50, 1.72).applyEuler(bg.rotation).add(bg.position), a = face - 0.36, rw = rad(1.2) + 0.14, end = new T.Vector3(o.x + Math.sin(a) * rw, o.y + 1.02, o.z + Math.cos(a) * rw);
  rope.pipe(Array.from({ length: 9 }, (_, i) => {
    const t = i / 8, p = top.clone().lerp(end, t), ground = bumps(p.x, p.z) + 0.05;
    return [p.x + Math.sin(t * 7) * 0.12 * Math.sin(t * Math.PI), Math.max(ground, p.y - 1.5 * Math.sin(Math.PI * t)), p.z + Math.cos(t * 5) * 0.1 * Math.sin(t * Math.PI)];
  }), 0.017, 0xb09c74, { rough: 0.95, along: 60 });
  o.g.add(rope.build());
  o.p.set(o.x + Math.sin(face) * 3.6, o.y + 1.7, o.z + Math.cos(face) * 3.6);
  o.each = (dt, t, game) => {
    const day = clamp(Math.max(o.light.uSunHere.value.y, o.light.uSkyHere.value.y * 1.6) * 1.6), a2 = -t * 0.52;
    lamp.rotation.y = a2;
    u.uK.value = 0.05 + 0.42 * (1 - day) ** 2;
    const c = game.camera.position, w = Math.atan2(c.x - lamp.position.x, c.z - lamp.position.z), d = Math.abs(Math.sin(w - a2));
    u.uFacing.value = smooth(0.30, 0, d) ** 2;
  };
}

/** Clinker built, three metres and a bit, two thwarts and the oars shipped. */
function boat(k) {
  const L = 1.7, n = 28, V = 6, wood = { rough: 0.42 }, half = (t) => 0.66 * Math.pow(Math.max(0, 1 - Math.abs(t) ** 2.6), 0.8) * (t < 0 ? 1 - 0.20 * t * t : 1), sheer = (t) => 0.50 + 0.17 * t * t, keel = (t) => 0.02 + 0.30 * Math.max(0, Math.abs(t) - 0.55) ** 1.6 * 1.9;
  const at = (t, v, d) => {
    const a = v * Math.PI / 2, w = half(t), y0 = keel(t), y1 = sheer(t);
    return [Math.sin(a) ** 0.8 * (w + d), y0 + (y1 - y0) * (1 - Math.max(0, Math.cos(a)) ** 0.9), t * L];
  };
  for (const s of [-1, 1]) for (let j = 0; j < V; j++) for (const inside of [0, 1]) {
    const pos = [], idx = [];
    for (let i = 0; i <= n; i++) for (const e of [0, 1]) {
      const t = -1 + 2 * i / n, p = at(t, (j + e * 1.02) / V, (inside ? -0.014 : 0) + (e ? 0 : 0.013));
      pos.push(p[0] * s, p[1], p[2]);
    }
    for (let i = 0; i < n; i++) {
      const a = i * 2;
      (s > 0) !== !!inside ? idx.push(a, a + 1, a + 3, a, a + 3, a + 2) : idx.push(a, a + 3, a + 1, a, a + 2, a + 3);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    k.add(g, 0, 0, 0, inside ? 0x9a7648 : j === V - 1 ? 0x23485a : 0xd9d4c4, inside ? { ...wood, skin: SKIN.woodZ } : { rough: 0.5, skin: SKIN.paint });
  }
  for (const s of [-1, 1]) k.pipe(Array.from({ length: 13 }, (_, i) => at(-1 + i / 6, 1, 0.004)).map(([x, y, z]) => [x * s, y + 0.004, z]), 0.020, C.dkwood, { along: 40, rough: 0.4 });
  k.pipe([[0, keel(-1) - 0.03, -L * 0.98], [0, -0.03, -L * 0.6], [0, -0.03, L * 0.6], [0, keel(1) - 0.02, L * 0.985], [0, 0.72, L * 1.02]], 0.026, C.dkwood, { along: 40 });
  k.box(0.66, 0.42, 0.03, 0, 0.26, -L * 0.955, 0x23485a, { rough: 0.5 });
  for (const z of [-0.85, 0.1, 0.95]) k.box(half(z / L) * 1.9, 0.028, 0.24, 0, 0.36, z, C.wood, { ...wood, bevel: 0.006 });
  for (let i = -2; i <= 2; i++) k.box(0.10, 0.015, 2.1, i * 0.115, 0.105, 0, C.wood, { rough: 0.6, bevel: 0.003 });
  for (const s of [-1, 1]) {
    k.bar([s * 0.22, 0.40, -1.25], [s * 0.30, 0.44, 1.15], 0.019, 0xb58f5a, wood).box(0.13, 0.014, 0.55, s * 0.31, 0.44, 1.35, 0xb58f5a, { ...wood, bevel: 0.005 });
    k.ring(0.035, 0.008, s * 0.655, 0.57, -0.12, C.iron, { metal: 0.7 });
  }
  k.ring(0.04, 0.009, 0, 0.60, L * 1.03, C.iron, { metal: 0.7, ry: Math.PI / 2 });
}

/** Two of them. What's behind either is the hall, and what's at the other end of the hall is the other. */
function doors(o) {
  const spot = SPOTS[4], paint = [0x2f5d50, 0x8a3324];
  const inside = new T.ShaderMaterial({
    glslVersion: T.GLSL3, side: T.DoubleSide, uniforms: { uSkyHere: o.light.uSkyHere, uSunHere: o.light.uSunHere, uEyeIn: { value: new T.Vector3() } },
    vertexShader: 'varying vec3 vP; varying vec3 vE; uniform vec3 uEyeIn; void main() { vP = position; vE = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.); }',
    fragmentShader: `precision highp float; precision highp int; out vec4 col; varying vec3 vP; varying vec3 vE; uniform vec3 uSkyHere, uSunHere; ${NOISE}
      // A back hall, worked out from where you're looking: tiles, a dado, and a door at the far end with a light behind it.
      void main() { vec3 p = vP, d = normalize(vP - vE); if (d.z > 0.) { d.z = -d.z; d.x = -d.x; p.x = -p.x; } p.z = 0.;
        const float W = .62, H = 2.36, L = 4.4; vec3 t = vec3(((d.x > 0. ? W : -W) - p.x) / d.x, ((d.y > 0. ? H : 0.) - p.y) / d.y, -L / d.z); float k = min(t.x, min(t.y, t.z)); vec3 q = p + d * k; float deep = -q.z; vec3 c;
        if (k == t.z) { vec2 a = abs(vec2(q.x, q.y - 1.02)); float in_ = step(a.x, .40) * step(a.y, 1.02), slit = smoothstep(.018, .0, abs(a.x - .405)) * step(a.y, 1.02) + smoothstep(.02, 0., abs(q.y - .008)) * step(a.x, .40); c = mix(vec3(.30, .26, .18), vec3(.16, .11, .07), in_); vec2 b = abs(vec2(abs(q.x) - .19, abs(q.y - 1.05) - .48)) - vec2(.13, .36); float g = max(b.x, b.y); c *= 1. - .4 * in_ * smoothstep(.012, 0., abs(g)); col = vec4(c * (uSkyHere * .9 + .004) * .12 + vec3(1., .62, .26) * slit * .9, 1.); return; }
        if (k == t.y) { if (d.y < 0.) { vec2 f = q.xz / .155, i = floor(f); float g = min(min(fract(f.x), 1. - fract(f.x)), min(fract(f.y), 1. - fract(f.y))); vec3 h = hash33(ivec3(ivec2(i), 4)); c = mix(vec3(.055, .040, .035), vec3(.40, .34, .25), mod(i.x + i.y, 2.)) * (.75 + .4 * h.x); c *= smoothstep(.0, .03, g) * .6 + .4; } else c = vec3(.34, .32, .28); }
        else { float y = q.y; c = y < .95 ? vec3(.12, .17, .13) : vec3(.42, .37, .25); float s = fract(q.z / .11); if (y >= .95) c *= .90 + .10 * smoothstep(.45, .5, abs(s - .5) * 2.); c *= 1. - .5 * smoothstep(.02, 0., abs(y - .95)); c *= 1. - .4 * smoothstep(.13, .12, y); c *= .9 + .2 * fbm(q * 4., 3); }
        float fall = 1. / (1. + deep * deep * .85); vec3 n = k == t.y ? vec3(0., -sign(d.y), 0.) : vec3(-sign(d.x), 0., 0.); float open = (.35 + .65 * max(n.y, 0.)) * fall, corner = smoothstep(0., .22, min(W - abs(q.x) + (k == t.x ? 1. : 0.), min(q.y, H - q.y) + (k == t.y ? 1. : 0.))) * .5 + .5;
        col = vec4(c * ((uSkyHere * 1.1 + uSunHere * .16) * open + vec3(1., .60, .26) * .02 / (.3 + (L - deep) * (L - deep))) * corner * .55, 1.); }`,
  });
  o.doors = [spot.at, spot.also].map(([x, z], i) => {
    const y = bumps(x, z), turn = FACE(x, z, ...(i ? [-17, -25] : [7, 33])), g = new T.Group(), k = new Kit(), frame = 0xd8d1bd;
    g.position.set(x, y - 0.02, z);
    g.rotation.y = turn;
    for (const s of [-1, 1]) k.box(0.115, 2.13, 0.16, s * 0.475, 0, 0, frame, { rough: 0.5, bevel: 0.012, skin: SKIN.paint }).box(0.15, 2.20, 0.024, s * 0.52, 0, 0.088, frame, { rough: 0.5, bevel: 0.008 }).box(0.15, 2.20, 0.024, s * 0.52, 0, -0.088, frame, { rough: 0.5, bevel: 0.008 });
    k.box(1.07, 0.12, 0.16, 0, 2.10, 0, frame, { rough: 0.5, bevel: 0.012 });
    for (const s of [-1, 1]) k.box(1.26, 0.16, 0.026, 0, 2.14, s * 0.088, frame, { rough: 0.5, bevel: 0.008 });
    k.box(1.30, 0.035, 0.25, 0, 2.30, 0, frame, { rough: 0.5, bevel: 0.01 });
    k.box(1.15, 0.09, 0.42, 0, -0.045, 0, 0x8f8a7f, { rough: 0.85, skin: SKIN.concrete }).box(0.70, 0.022, 0.42, 0, 0.0, 0.55, 0x5d4426, { rough: 1, bevel: 0.006, skin: SKIN.rubber });
    for (const s of [-1, 1]) k.box(0.022, 0.30, 0.16, s * 0.425, 0.9, 0, 0x14110e, { bevel: 0 });
    // A milk bottle, waiting.
    if (!i) k.turn([[0, 0], [0.036, 0], [0.038, 0.01], [0.038, 0.13], [0.02, 0.18], [0.018, 0.21], [0.022, 0.215], [0, 0.215]], 0.62, 0.0, 0.34, 0xe8e6dc, { rough: 0.08, seg: 20, skin: SKIN.smooth }).turn([[0, 0], [0.036, 0], [0.038, 0.01], [0.038, 0.13], [0.02, 0.18], [0.018, 0.21], [0.022, 0.215], [0, 0.215]], 0.74, 0.0, 0.40, 0xdfe6e4, { rough: 0.05, seg: 20, mat: 'glass' });
    g.add(k.build());
    const leaf = new T.Group(), q = new Kit(), c = paint[i], back = paint[1 - i], w = 0.835, h = 2.055;
    q.at(w / 2, 0, 0, 0, () => {
      q.box(w, h, 0.030, 0, 0.025, 0, c, { rough: 0.38, bevel: 0.003, skin: SKIN.paint });
      for (const [s, hue] of [[1, c], [-1, back]]) {
        const z2 = s * 0.0195;
        for (const [x2, y2, w2, h2] of [[-w / 2 + 0.055, 0.025, 0.11, h], [w / 2 - 0.055, 0.025, 0.11, h], [0, 0.025, w, 0.22], [0, h - 0.10, w, 0.125], [0, 0.95, w, 0.20], [0, 0.025, 0.09, h]]) q.box(w2, h2, 0.013, x2, y2, z2, hue, { rough: 0.38, bevel: 0.004, skin: SKIN.paint });
        for (const x2 of [-1, 1]) for (const [y2, h2] of [[0.30, 0.59], [1.21, 0.68]]) q.box(0.20, h2, 0.010, x2 * 0.175, y2, s * 0.0165, hue, { rough: 0.38, bevel: 0.006, skin: SKIN.paint });
        q.cyl(0.028, 0.012, w / 2 - 0.055, 1.04, s * 0.031, C.brass, { lie: 'z', ...BRASS, seg: 20 }).cyl(0.010, 0.05, w / 2 - 0.055, 1.04, s * 0.050, C.brass, { lie: 'z', ...BRASS, seg: 12 }).ball(0.029, w / 2 - 0.055, 1.04, s * 0.082, C.brass, { ...BRASS, seg: 20, s: [1, 1, 0.8] });
        q.box(0.24, 0.052, 0.008, 0, 1.03, s * 0.029, C.brass, { ...BRASS, bevel: 0.003 }).box(0.20, 0.016, 0.010, 0, 1.048, s * 0.0305, 0x1a1408, { bevel: 0 });
        q.panel(0.10, 0.08, 0, 1.66, s * 0.0275, 0xffffff, { mat: 'sign', uvs: o.words.seven, rough: 0.3, ry: s > 0 ? 0 : Math.PI });
      }
    });
    leaf.add(q.build());
    leaf.position.set(-w / 2, 0, 0);
    g.add(leaf);
    const hall = new T.Mesh(new T.PlaneGeometry(0.85, 2.08), inside);
    hall.position.y = 1.065;
    hall.geometry.translate(0, 1.065, 0);
    hall.position.y = 0;
    hall.visible = false;
    g.add(hall);
    o.g.add(g);
    const c2 = Math.cos(turn), s2 = Math.sin(turn);
    for (const u of [-0.54, 0.54]) o.solid(x - o.x + c2 * u, z - o.z - s2 * u, 0.02);
    o.shut = (o.shut ?? []);
    o.shut.push({ x, z, r: 0.12 });
    o.top.things.push(o.shut[i]);
    for (const u of [-0.25, 0.25]) o.top.things.push({ x: x + c2 * u, z: z - s2 * u, r: 0.10 });
    return { x, y, z, turn, leaf, hall, open: 0, want: 0, side: 1, p: new T.Vector3(x, y + 1.15, z) };
  });
  o.p = o.doors[0].p;
  o.hands = o.doors.map((d) => d.p);
  o.each = (dt, t, game) => {
    for (const d of o.doors) {
      d.open = near(d.open, d.want, dt, d.want ? 3.4 : 4.5);
      if (d.open < 0.004 && !d.want) d.open = 0;
      d.leaf.rotation.y = -d.side * d.open * 1.75;
      d.leaf.position.z = d.side * 0.055 * smooth(0, 0.1, d.open);
      d.hall.visible = d.open > 0;
    }
    if (!o.going) return;
    const q = o.going, was = q.t;
    q.t += dt;
    if (was < 0.75 && q.t >= 0.75) game.fadeTo = 0;
    if (was < 1.5 && q.t >= 1.5) {
      if (game.phase === 'top' && game.atSite) o.through(game, q.to);
      game.fadeTo = 1;
      q.from.want = 0;
    }
    if (q.t > 2.6) {
      q.to.want = 0;
      game.sound.thump(0.16);
      o.going = null;
    }
  };
  /** Out of the other one, on the same side as you went in; and if there's a day to be had, it's the other end of it. */
  o.through = (game, d) => {
    d.side = 1;
    d.open = d.want = 1;
    const s = Math.sin(d.turn), c = Math.cos(d.turn);
    [game.x, game.z] = [d.x + s * 1.35, d.z + c * 1.35];
    game.y = game.groundY(game.x, game.z);
    game.stood = undefined;
    game.vx = game.vz = 0;
    game.yaw = d.turn + Math.PI;
    if (!game.out.on) return;
    const sky = game.out.sky, up = sky.u.uUpAt.value, lit = () => up.dot(sky.u.uSunAt.value), wasUp = lit() > 0.05;
    for (let i = 0; i < 400; i++) {
      const a = lit();
      sky.t = (sky.t + 1 / 400) % 1;
      sky.turn(0);
      const b = lit();
      if (wasUp ? b < 0.05 && b < a : b > -0.035 && b < 0.08 && b > a) break;
    }
    game.surround?.stale?.();
  };
  o.act = (game, i) => {
    if (o.going) return;
    const from = o.doors[i], to = o.doors[1 - i], a = Math.sin(from.turn) * (game.x - from.x) + Math.cos(from.turn) * (game.z - from.z);
    from.side = a < 0 ? -1 : 1;
    from.want = 1;
    game.sound.tick(0.8);
    game.sound.tone({ f: 410, to: 640, type: 'sawtooth', cut: 1500, a: 0.2, d: 0.6, g: 0.02, at: 0.1, wet: 0.1 });
    o.going = { t: 0, from, to };
  };
  o.say = 'Go through';
}

/** Nobody's ever seen the bus, but the timetable's very clear. */
function busStop(o) {
  const k = new Kit(), GREEN = 0x23443a, iron = { metal: 0.35, rough: 0.42 };
  // Seven metres of road, with a kerb. It doesn't go anywhere. It hasn't been told.
  const road = { rough: 0.95, skin: SKIN.concrete };
  k.box(8.6, 0.7, 3.2, 0, -0.66, 3.1, 0x2b2b2c, { ...road, bevel: 0.03 });
  for (let i = 0; i < 5; i++) if (i % 2 === 0) k.box(1.5, 0.006, 0.11, -3.4 + i * 1.7, 0.038, 4.35, 0xcfcabd, { rough: 0.8, bevel: 0.001 });
  for (const z of [1.72, 1.92]) k.box(8.4, 0.006, 0.07, 0, 0.038, z, 0xb28a1e, { rough: 0.8, bevel: 0.001 });
  for (let i = 0; i < 9; i++) k.box(0.93, 0.42, 0.15, -3.8 + i * 0.95, -0.24, 1.42, 0xa09c92, { rough: 0.85, skin: SKIN.concrete, bevel: 0.022 });
  for (let i = 0; i < 9; i++) for (let j = 0; j < 4; j++) k.box(0.935, 0.30, 0.705, -3.8 + i * 0.95, -0.15 + ((i * 7 + j * 3) % 5) * 0.003, 0.98 - j * 0.72, [0x8d8a82, 0x969288, 0x85827a][(i * 5 + j) % 3], { rough: 0.9, skin: SKIN.concrete, bevel: 0.012 });
  // The shelter.
  for (const x of [-1.75, 0, 1.75]) {
    k.box(0.07, 2.25, 0.07, x, 0.15, -0.95, GREEN, { ...iron, bevel: 0.008 });
    if (x) k.box(0.07, 2.25, 0.07, x, 0.15, 0.25, GREEN, { ...iron, bevel: 0.008 });
    k.pipe([[x, 2.38, -1.02], [x, 2.52, -0.5], [x, 2.50, 0.1], [x, 2.36, 0.62]], 0.028, GREEN, { ...iron, along: 16 });
  }
  for (const y of [0.42, 1.36, 2.34]) k.box(3.5, 0.05, 0.045, 0, y, -0.95, GREEN, { ...iron, bevel: 0.006 });
  for (const s of [-1.75, 1.75]) for (const y of [0.42, 1.36, 2.34]) k.box(0.045, 0.05, 1.2, s, y, -0.35, GREEN, { ...iron, bevel: 0.006 });
  k.box(3.5, 0.06, 0.05, 0, 2.33, 0.25, GREEN, { ...iron, bevel: 0.008 });
  const pane = (w, h, x, y, z, ry = 0) => k.box(w, h, 0.008, x, y, z, 0xd5e4e0, { mat: 'glass', rough: 0.05, bevel: 0, ry });
  for (const x of [-0.875, 0.875]) for (const [y, h] of [[0.48, 0.87], [1.42, 0.91]]) pane(1.66, h, x, y, -0.95);
  for (const s of [-1.75, 1.75]) for (const [y, h] of [[0.48, 0.87], [1.42, 0.91]]) pane(1.10, h, s, y, -0.35, Math.PI / 2);
  // A curved roof, that somebody's been throwing things onto.
  const roof = outline([[-1.98, -1.05, 1], [1.98, -1.05, 1], [1.98, 0.68, 1], [-1.98, 0.68, 1]]), rp = [], ri = [], rc = 10;
  void roof;
  for (let i = 0; i <= rc; i++) for (const x of [-1.98, 1.98]) for (const y of [0, 0.03]) {
    const t = i / rc;
    rp.push(x, 2.395 + Math.sin(t * Math.PI * 0.94 + 0.12) * 0.155 + y, -1.08 + t * 1.78);
  }
  for (let i = 0; i < rc; i++) {
    const a = i * 4;
    ri.push(a + 1, a + 5, a + 7, a + 1, a + 7, a + 3, a, a + 6, a + 4, a, a + 2, a + 6, a, a + 5, a + 1, a, a + 4, a + 5, a + 2, a + 3, a + 7, a + 2, a + 7, a + 6);
  }
  ri.push(0, 1, 3, 0, 3, 2, rc * 4, rc * 4 + 3, rc * 4 + 1, rc * 4, rc * 4 + 2, rc * 4 + 3);
  const rg = new T.BufferGeometry();
  rg.setAttribute('position', new T.Float32BufferAttribute(rp, 3));
  rg.setIndex(ri);
  const flat = rg.toNonIndexed();
  flat.computeVertexNormals();
  flat.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(flat.attributes.position.count * 2), 2));
  k.add(flat, 0, 0, 0, 0xcac6b8, { rough: 0.6, skin: SKIN.paint });
  // Something to sit on, slightly sloped so that you don't.
  for (let i = 0; i < 4; i++) k.at(0, 0.60, -0.74 + i * 0.095, [0.09, 0, 0], () => k.box(3.1, 0.028, 0.08, 0, 0, 0, C.wood, { rough: 0.55, bevel: 0.008 }));
  for (const x of [-1.2, 0, 1.2]) k.box(0.05, 0.47, 0.05, x, 0.13, -0.6, GREEN, iron).box(0.05, 0.05, 0.42, x, 0.55, -0.6, GREEN, iron);
  // The timetable in its case.
  k.box(0.62, 0.60, 0.05, 0.875, 1.40, -0.90, GREEN, { ...iron, bevel: 0.01 }).panel(0.55, 0.52, 0.875, 1.70, -0.872, 0xffffff, { mat: 'sign', uvs: o.words.times, rough: 0.9 }).box(0.56, 0.53, 0.006, 0.875, 1.435, -0.866, 0xe4efec, { mat: 'glass', rough: 0.04, bevel: 0 });
  // The stop.
  k.cyl(0.10, 0.05, 2.75, 0.14, 1.05, C.iron, { metal: 0.5, seg: 20 }).cyl(0.038, 2.95, 2.75, 0.15, 1.05, GREEN, { ...iron, seg: 18 }).ball(0.05, 2.75, 3.13, 1.05, GREEN, iron);
  k.box(0.034, 0.80, 0.56, 2.75, 2.24, 1.36, 0x1d3f66, { rough: 0.35, bevel: 0.006 });
  for (const s of [-1, 1]) k.panel(0.52, 0.166, 2.75 + s * 0.0185, 2.93, 1.36, 0xffffff, { mat: 'sign', uvs: o.words.stop, ry: s * Math.PI / 2, rough: 0.3 }).panel(0.52, 0.39, 2.75 + s * 0.0185, 2.64, 1.36, 0xffffff, { mat: 'sign', uvs: o.words.no, ry: s * Math.PI / 2, rough: 0.3 }).panel(0.52, 0.104, 2.75 + s * 0.0185, 2.32, 1.36, 0xffffff, { mat: 'sign', uvs: o.words.ask, ry: s * Math.PI / 2, rough: 0.3 });
  // A bin.
  k.turn([[0.17, 0], [0.18, 0.02], [0.22, 0.60], [0.235, 0.62], [0.235, 0.66], [0.21, 0.66], [0.19, 0.1], [0, 0.08]], -2.35, 0.15, -0.45, GREEN, { ...iron, seg: 28 }).box(0.36, 0.05, 0.3, -2.35, 0.70, -0.45, C.paper, { rough: 1, ry: 0.5, bevel: 0.02 });
  const g = k.build(), at = (x, z) => [Math.cos(o.turn) * x + Math.sin(o.turn) * z, -Math.sin(o.turn) * x + Math.cos(o.turn) * z];
  g.position.set(o.x, o.y + 0.05, o.z);
  g.rotation.y = o.turn;
  o.g.add(g);
  for (const x of [-1.75, -1.3, -0.85, -0.4, 0, 0.4, 0.85, 1.3, 1.75]) o.solid(...at(x, -0.72), 0.16);
  for (const s of [-1.75, 1.75]) o.solid(...at(s, -0.3), 0.08), o.solid(...at(s, 0.15), 0.08);
  o.solid(...at(2.75, 1.05), 0.10);
  o.solid(...at(-2.35, -0.45), 0.22);
  const [px, pz] = at(0.875, -0.85);
  o.p.set(o.x + px, o.y + 1.72, o.z + pz);
}

/** In tune. It says so inside the lid. */
function onAHill(o) {
  const k = new Kit(), g = new T.Group(), y = Math.min(...[[-0.6, 0.95], [0.6, 0.95], [-0.3, -0.86]].map(([a, b]) => bumps(o.x + Math.cos(o.turn) * a + Math.sin(o.turn) * b, o.z - Math.sin(o.turn) * a + Math.cos(o.turn) * b)));
  piano(k, { words: o.words.maker });
  k.at(0.04, 0, 1.72, 0.10, () => stool(k));
  // Two sheets of something, with a stone on.
  k.at(-0.05, 1.045, 0.625, [-0.30, 0, 0], () => k.box(0.21, 0.28, 0.002, -0.11, 0, 0.012, 0xefe9d8, { rough: 0.95, bevel: 0 }).box(0.21, 0.28, 0.002, 0.11, 0.004, 0.013, 0xeae3d0, { rough: 0.95, bevel: 0 }));
  g.add(k.build());
  g.position.set(o.x, y - 0.015, o.z);
  g.rotation.y = o.turn;
  o.g.add(g);
  const at = (a, b) => [Math.cos(o.turn) * a + Math.sin(o.turn) * b, -Math.sin(o.turn) * a + Math.cos(o.turn) * b];
  for (const [a, b, r] of [[-0.35, 0.8, 0.45], [0.35, 0.8, 0.45], [-0.35, 0.1, 0.45], [0.3, 0.1, 0.45], [-0.35, -0.7, 0.45], [0.04, 1.72, 0.28]]) o.solid(...at(a, b), r);
  o.p.set(o.x, y + 1.0, o.z);
  o.each = (dt, t, game) => {
    // It plays you a bar when you come near, and then it waits till you've been away.
    if (o.away < 13 && !o.played) {
      o.played = true;
      game.sound.hammer?.(o.bar);
      o.bar = ((o.bar ?? 0) + 1) % 3;
    } else if (o.away > 24) o.played = false;
  };
  o.bar = 0;
}

/** For somebody about a dozen times your size, who wanted to see the sun come up. */
function deckchair(o) {
  const Z = 11.5, k = new Kit(), wood = { rough: 0.5 }, W = 0.31, W2 = 0.27, g = new T.Group();
  // Side on, in chair-sizes: [towards the front, up].
  const head = [-0.62, 0.93], foot = [0.46, 0.0], knee = [0.47, 0.42], heel = [-0.50, 0.0], pin = [-0.36, 0.70], prop = [-0.60, 0.075];
  const rail = (a, b, x, w = 0.045, t = 0.024) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), an = Math.atan2(b[0] - a[0], b[1] - a[1]);
    k.at(x * Z, a[1] * Z, a[0] * Z, [an, 0, 0], () => k.box(t * Z, (l + 0.03) * Z, w * Z, 0, -0.015 * Z, 0, 0xb98a55, { ...wood, bevel: 0.004 * Z, skin: SKIN.woodY }));
  };
  for (const s of [-1, 1]) {
    rail(foot, head, s * W);
    rail(heel, knee, s * W2);
    rail(prop, pin, s * (W2 - 0.026), 0.034, 0.02);
    for (let i = 0; i < 4; i++) k.box(0.03 * Z, 0.026 * Z, 0.014 * Z, s * W2 * Z, (0.062 + i * 0.024) * Z, (-0.445 + i * 0.056) * Z, 0xa67a48, { ...wood, bevel: 0.002 * Z });
    const cross = [-0.045, 0.43];
    k.cyl(0.013 * Z, 0.075 * Z, s * 0.29 * Z, cross[1] * Z, 0.0 * Z, C.brass, { lie: 'x', ...BRASS, rough: 0.35, seg: 20 }).cyl(0.012 * Z, 0.07 * Z, s * 0.285 * Z, pin[1] * Z, pin[0] * Z, C.brass, { lie: 'x', ...BRASS, rough: 0.35, seg: 20 });
  }
  const bar = (p, w, r) => k.cyl(r * Z, w * 2 * Z, 0, p[1] * Z, p[0] * Z, 0xb98a55, { lie: 'x', ...wood, seg: 24, skin: SKIN.woodX });
  bar(head, W + 0.01, 0.019);
  bar(knee, W2 + 0.01, 0.019);
  bar(foot, W, 0.016);
  bar([heel[0] + 0.02, 0.018], W2, 0.016);
  bar(prop, W2 - 0.02, 0.014);
  // Canvas: down from the head, under where you'd be, and up to the knees.
  const curve = new T.CatmullRomCurve3([[head[0], head[1] + 0.02], [head[0] + 0.045, head[1] - 0.075], [-0.36, 0.56], [-0.14, 0.31], [0.10, 0.215], [0.31, 0.285], [0.45, 0.405], [knee[0] + 0.012, knee[1] + 0.02]].map(([z, y]) => new T.Vector3(0, y * Z, z * Z)));
  const n = 60, wide = 0.475, stripes = 11, hue = (i) => (i % 2 ? 0xd9d2bf : [0x2c5a6b, 0x2c5a6b, 0xa8442c][i % 3 === 0 && i % 2 === 0 && i > 2 && i < 8 ? 2 : 0]);
  for (let s = 0; s < stripes; s++) for (const side of [1, -1]) {
    const pos = [], nor = [], idx = [], a = new T.Vector3(), t = new T.Vector3();
    for (let i = 0; i <= n; i++) for (let j = 0; j <= 2; j++) {
      const u = i / n, x = ((s + j / 2) / stripes - 0.5) * wide * (1 - 0.055 * Math.sin(u * Math.PI)), sag = (1 - (x / wide * 2) ** 2) * 0.030 * Math.sin(u * Math.PI);
      curve.getPoint(u, a);
      curve.getTangent(u, t);
      const N = [0, t.z, -t.y].map((q) => q * -1);
      const up = N[1] < 0 ? -1 : 1, rip = Math.sin(u * 47 + s) * 0.0012 * Z * Math.sin(u * Math.PI);
      pos.push(x * Z, a.y - sag * Z * Math.abs(N[1]) + rip + side * 0.012, a.z + sag * Z * 0.5 * (N[2] * up < 0 ? 1 : -1) * Math.abs(N[2]));
      nor.push(x * 0.12 * side * -1, N[1] * up * side, N[2] * up * side);
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) {
      const q = i * 3 + j;
      side < 0 ? idx.push(q, q + 1, q + 4, q, q + 4, q + 3) : idx.push(q, q + 4, q + 1, q, q + 3, q + 4);
    }
    const m = new T.BufferGeometry();
    m.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    m.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    m.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
    m.setIndex(idx);
    k.add(m, 0, 0, 0, hue(s), { mat: 'canvas', rough: 0.95, skin: SKIN.smooth });
  }
  k.at(0.17 * Z, (head[1] - 0.105) * Z, (head[0] + 0.045) * Z - 0.03, [0.35, Math.PI, 0], () => k.panel(0.95, 0.36, 0, 0, 0.09, 0xffffff, { mat: 'sign', uvs: o.words.size, rough: 0.95 }));
  // Light comes through it, and there's a weave you could lose a boot in.
  const cloth = outfit(new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 }), {
    grime: 0.7, uniforms: { uKeyIn: { value: new T.Vector3(0, 1, 0) }, uSunHere: o.light.uSunHere },
    head: 'uniform vec3 uKeyIn, uSunHere;',
    body: `{ vec2 w_ = vec2(vOwn.x, length(vOwn.yz - vec2(4., 0.))) * 62.; float f_ = max(length(fwidth(w_)), .001), k_ = smoothstep(3., .8, f_); vec2 q_ = sin(w_); diffuseColor.rgb *= 1. - k_ * .30 * (1. - max(abs(q_.x), abs(q_.y))); }`,
    shine: 'totalEmissiveRadiance += diffuseColor.rgb * uSunHere * max(-dot(normalize(vOwnN), uKeyIn), 0.) * .42;',
  });
  g.add(k.build({ mats: { ...MATS, canvas: cloth } }));
  g.position.set(o.x, o.y - 0.12, o.z);
  g.rotation.y = o.turn;
  o.g.add(g);
  const at = (a, b) => [Math.cos(o.turn) * a + Math.sin(o.turn) * b, -Math.sin(o.turn) * a + Math.cos(o.turn) * b];
  for (const s of [-1, 1]) for (const [x, p] of [[W, foot], [W2, heel], [W2 - 0.03, prop]]) o.solid(...at(s * x * Z, p[0] * Z), 0.32);
  for (let i = -4; i <= 4; i++) o.solid(...at(i * 0.75, foot[0] * Z), 0.18), o.solid(...at(i * 0.68, heel[0] * Z), 0.18);
  const [px, pz] = at(0, 0.02 * Z);
  o.p.set(o.x + px, o.y + 1.7, o.z + pz);
  const inv = new T.Quaternion();
  o.each = () => {
    o.top.g.getWorldQuaternion(inv);
    cloth.userData.key ??= null;
    KEYIN.copy(o.light.uKeyDir.value).applyQuaternion(inv.multiply(g.quaternion).invert());
  };
  const KEYIN = cloth.userData.k = new T.Vector3();
  const was = cloth.onBeforeCompile;
  cloth.onBeforeCompile = (s, r) => {
    was(s, r);
    s.uniforms.uKeyIn.value = KEYIN;
  };
}

/** Fitted to the landing place, for good. */
export class Oddity {
  /** `top` is the landing place it's going on. */
  constructor(kind, top) {
    const s = SPOTS[kind];
    this.kind = kind;
    this.top = top;
    this.words = top.oddWords;
    this.tier = top.meadow.tier.name;
    [this.x, this.z] = s.at;
    this.y = bumps(this.x, this.z);
    this.room = s.room;
    this.spots = [s.at, ...(s.also ? [s.also] : [])];
    this.turn = { 3: FACE(...s.at, 7, 20), 5: FACE(...s.at, 14, 10), 6: FACE(...s.at, 60, -10), 7: 1.95 }[kind] ?? 0;
    this.g = new T.Group();
    this.p = new T.Vector3(this.x, this.y + 1.5, this.z);
    this.reach = s.hand;
    this.away = 1e9;
    const u = top.planet.u, m = top.meadow.u;
    this.light = { uSkyHere: m.uSkyHere, uSunHere: m.uSunHere, uKeyDir: u.uKeyDir };
    this.say = 'Look at that';
    MAKE[kind](this);
    this.hands ??= [this.p];
    top.g.add(this.g);
    for (const [x, z] of this.spots) for (const [a, b, r] of s.bare) top.bare(x + Math.cos(this.turn) * a + Math.sin(this.turn) * b, z - Math.sin(this.turn) * a + Math.cos(this.turn) * b, r);
  }

  /** Something here you'd walk into, from the middle of it. */
  solid(x, z, r) {
    this.top.things.push({ x: this.x + x, z: this.z + z, r });
  }

  /** Whether a tree there would be in the way of it. */
  crowds(x, z) {
    return this.spots.some(([a, b]) => {
      if (Math.hypot(x - a, z - b) < this.room) return true;
      // Or of the view of it from where you step out.
      const dx = a - 7, dz = b - 33, t = clamp(((x - 7) * dx + (z - 33) * dz) / (dx * dx + dz * dz));
      return this.room && t > 0.3 && Math.hypot(x - 7 - dx * t, z - 33 - dz * t) < 3.2;
    });
  }

  update(dt, game) {
    // The camera's only measured from here when you're here.
    const e = game.camera.position, here = game.phase === 'top' && game.atSite;
    this.away = here ? Math.min(...this.hands.map((p) => Math.hypot(p.x - e.x, p.z - e.z))) : 1e9;
    this.each?.(dt, game.time, game);
  }

  /** Whether that's what's being looked at: is it inside a drum about the size of the thing? */
  seen(eye, f) {
    const [r, h] = [null, [9, 11], [9.5, 60], [3.4, 25], [0.9, 2.5], [3.8, 3.1], [1.7, 2.2], [5, 9]][this.kind], flat = Math.hypot(f.x, f.z);
    return flat > 0.05 && this.spots.some(([x, z]) => {
      const a = x - eye.x, b = z - eye.z, s = (a * f.x + b * f.z) / flat, off = Math.abs(a * f.z - b * f.x) / flat, y = eye.y + f.y / flat * s - bumps(x, z);
      return s > 0 && s < 130 && off < r + s * 0.012 && y > -0.6 && y < h;
    });
  }

  act(game) {
    game.show(...ODD_NOTES[[, 'stones', 'rain', 'lighthouse', 'door', 'timetable', 'piano', 'deckchair'][this.kind]]);
  }

  clear(game) {
    this.gone?.(game);
    this.g.removeFromParent();
    this.g.traverse((m) => m.geometry?.dispose());
  }
}
