// The things left standing on the bridge, and the animals. Same materials as in meshes.js.
import { Model, arc, cone, figureModel, hatModel, lanternModel, smin, surfaceNets } from './meshes.js';
import { clamp, lerp, rng } from './math.js';
import { ROOMS, onPath } from './world.js';

const IRON = 0, GLASS = 1, CLOTH = 2, LINEN = 4, WOOD = 5, CANVAS = 6, HIDE = 7, EYE = 8, MIRROR = 9, BEYOND = 10, RED = 11, FUR = 12, FEATHER = 13, STONE = 14, SCALE = 15, LIGHT = 16, BONE = 17;
const ball = (r, n = 6) => arc(n, (t) => [Math.sin(Math.PI * t) * r, Math.cos(Math.PI * t) * r]);

// ---------------------------------------------------------------- furniture
/** Where the picture is on the easel, in its own space: left, bottom, width, height. */
export const PICTURE = [-0.64, 0.98, 1.28, 0.72];
export function easelModel() {
  const m = new Model(), [x, y, w, h] = PICTURE;
  m.tube([[-0.42, -0.05, 0.16], [-0.06, 2.0, -0.07]], 0.02, 6, WOOD).tube([[0.42, -0.05, 0.16], [0.06, 2.0, -0.07]], 0.02, 6, WOOD);
  m.tube([[0, -0.05, -0.75], [0, 1.9, -0.07]], 0.018, 6, WOOD);
  m.box([0, y - 0.035, 0.06], [1.05, 0.04, 0.12], WOOD).box([0, 0.55, 0.06], [0.66, 0.035, 0.025], WOOD);
  m.box([0, y + h / 2, 0.02], [w + 0.03, h + 0.03, 0.036], LINEN);
  m.sheet(1, 1, (u, v) => [x + w * u, y + h * v, 0.042], CANVAS);
  // The painter's stool, with the palette left on it.
  m.lathe([[0, 0.5], [0.17, 0.5], [0.18, 0.485], [0.17, 0.46], [0, 0.46]], 14, WOOD, [-0.95, 0, 0.75]);
  for (let k = 0; k < 3; k++) {
    const a = k * 2.1 + 0.4;
    m.tube([[-0.95 + Math.cos(a) * 0.1, 0.47, 0.75 + Math.sin(a) * 0.1], [-0.95 + Math.cos(a) * 0.2, -0.05, 0.75 + Math.sin(a) * 0.2]], 0.014, 5, WOOD);
  }
  m.lathe([[0, 0.525], [0.13, 0.523], [0.13, 0.512], [0, 0.512]], 14, WOOD, [-0.93, 0, 0.77]);
  for (let k = 0; k < 6; k++) m.lathe([[0, 0.537], [0.017, 0.531], [0.022, 0.522]], 6, k === 2 ? LINEN : RED, [-0.93 + Math.cos(k) * 0.08, 0, 0.77 + Math.sin(k) * 0.08]);
  return m;
}
export const brushModel = () => new Model().tube([[0, 0, 0], [0.02, 0.05, 0.22]], (t) => 0.004 + 0.003 * t, 6, WOOD).lathe([[0, 0.012], [0.009, 0.004], [0.004, -0.012], [0, -0.016]], 6, RED);

/** A rail with seven pegs, facing +Z. Six hats, six coats. */
export const EMPTY_PEG = [0.38, 1.66, 0.08];
export function coatStandModel() {
  const m = new Model(), hat = hatModel(0.022);
  for (const s of [-1, 1]) {
    m.lathe([[0, 1.98], [0.03, 1.95], [0.045, 1.9], [0.028, 1.85], [0.034, 1.5], [0.028, 0.3], [0.045, 0.22], [0.03, 0.1], [0.034, -0.05]], 10, WOOD, [s * 1.42, 0, 0]);
    m.tube([[s * 1.42, 0.16, 0], [s * 1.42, 0.1, 0.2], [s * 1.42, -0.05, 0.3]], 0.02, 6, WOOD).tube([[s * 1.42, 0.16, 0], [s * 1.42, 0.1, -0.2], [s * 1.42, -0.05, -0.3]], 0.02, 6, WOOD);
  }
  m.box([0, 1.74, 0], [2.84, 0.15, 0.035], WOOD).box([0, 1.83, 0.01], [2.9, 0.03, 0.09], WOOD);
  for (let k = 0; k < 7; k++) {
    const x = (k - 3) * 0.38;
    m.tube([[x, 1.73, 0.01], [x, 1.74, 0.09], [x, 1.8, 0.12]], 0.01, 6, IRON);
    m.lathe(ball(0.017), 8, IRON, [x, 1.805, 0.122]);
    if (k === 4) continue;
    m.add(hat, 1, [x, 1.79, 0.12]);
    // The coat under it: shoulders, sleeves, and folds down to the knee.
    m.sheet(20, 12, (u, v) => {
      const a = u * Math.PI * 2, w = lerp(0.05, 0.165, clamp(v * 7) ** 0.6) * (1 + 0.12 * v), d = lerp(0.03, 0.075, clamp(v * 5)) * (1 + 0.7 * v);
      const fold = 1 + 0.13 * Math.sin(a * 6 + k * 2) * v;
      return [x + Math.cos(a) * w * fold, 1.7 - 0.05 * clamp(v * 7) - v * (1.12 + 0.05 * Math.sin(k * 3)), 0.11 + Math.sin(a) * d * fold];
    }, LINEN);
    for (const s of [-1, 1]) m.tube([[x + s * 0.12, 1.58, 0.11], [x + s * 0.17, 1.32, 0.12], [x + s * 0.155, 0.98, 0.14]], (t) => 0.045 - 0.008 * t, 8, LINEN);
  }
  return m;
}

/** The glass faces +Z at z = 0. */
export const GLASS_HALF = [0.4, 0.86, 1.02]; // half width, half height, height of its middle
export function mirrorModel() {
  const m = new Model(), [w, h, y] = GLASS_HALF;
  m.sheet(1, 1, (u, v) => [w * (u * 2 - 1), y + h * (v * 2 - 1), 0], MIRROR);
  m.box([0, y, -0.03], [w * 2 + 0.06, h * 2 + 0.06, 0.03], WOOD);
  for (const s of [-1, 1]) {
    m.box([s * (w + 0.04), y, 0.005], [0.08, h * 2 + 0.16, 0.06], WOOD);
    m.box([0, y + s * (h + 0.04), 0.005], [w * 2 + 0.16, 0.08, 0.06], WOOD);
    m.lathe([[0, 1.62], [0.02, 1.6], [0.035, 1.55], [0.02, 1.5], [0.026, 0.3], [0.036, 0.2], [0.026, 0.05], [0.03, -0.05]], 8, WOOD, [s * (w + 0.13), 0, -0.01]);
    m.tube([[s * (w + 0.13), 0.12, -0.32], [s * (w + 0.13), 0.2, 0], [s * (w + 0.13), -0.03, 0.34]], 0.022, 6, WOOD);
    m.lathe(ball(0.028), 8, IRON, [s * (w + 0.1), y, 0]);
  }
  m.lathe(ball(0.05), 10, WOOD, [0, y + h + 0.12, 0]);
  return m;
}

/** Middle of the clock's face, and where its pendulum hangs from. */
export const CLOCK = { face: [0, 1.80, 0.175], radius: 0.17, pivot: [0, 1.46, 0.11] };
export function clockModel() {
  const m = new Model(), [, fy, fz] = CLOCK.face;
  m.box([0, 0.2, 0], [0.52, 0.5, 0.32], WOOD).box([0, 0.47, 0], [0.56, 0.05, 0.36], WOOD);
  // Trunk, open at the front.
  m.box([0, 1.0, -0.09], [0.38, 1.02, 0.06], WOOD);
  for (const s of [-1, 1]) {
    m.box([s * 0.175, 1.0, 0.02], [0.05, 1.02, 0.26], WOOD);
    m.lathe([[0.02, 2.0], [0.028, 1.97], [0.016, 1.94], [0.016, 1.62], [0.028, 1.59], [0.02, 1.56]], 8, WOOD, [s * 0.23, 0, 0.16]);
  }
  m.box([0, 1.53, 0], [0.56, 0.06, 0.36], WOOD).box([0, 1.8, -0.01], [0.46, 0.5, 0.3], WOOD).box([0, 2.05, 0], [0.56, 0.05, 0.38], WOOD);
  // Swan-neck top.
  m.sheet(18, 1, (u, v) => [lerp(-0.27, 0.27, u), 2.07 + v * (0.03 + 0.15 * Math.sin(Math.PI * u) ** 2), 0.15], WOOD);
  m.lathe(ball(0.035), 8, IRON, [0, 2.29, 0.14]);
  // Face and hour marks.
  m.sheet(28, 1, (u, v) => [Math.cos(u * 6.2832) * 0.2 * v, fy + Math.sin(u * 6.2832) * 0.2 * v, fz - 0.012], LINEN);
  m.tube(arc(28, (t) => [Math.cos(t * 6.2832) * 0.2, fy + Math.sin(t * 6.2832) * 0.2, fz - 0.01]), 0.011, 6, IRON);
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2, long = k % 3 ? 0.022 : 0.042, r = 0.182 - long / 2;
    m.sheet(1, 1, (u, v) => {
      const x = (u - 0.5) * (k % 3 ? 0.007 : 0.012), y = r + (v - 0.5) * long;
      return [x * Math.cos(a) + y * Math.sin(a), fy - x * Math.sin(a) + y * Math.cos(a), fz - 0.009];
    }, FEATHER);
  }
  return m;
}
/** Points up; turn it about Z. Scale it for the hour. */
export const clockHandModel = () => new Model().sheet(1, 6, (u, v) => [(u - 0.5) * (0.016 * (1 - v) + 0.012 * Math.sin(v * Math.PI) ** 6), lerp(-0.03, 0.155, v), 0], FEATHER).lathe([[0, 0.012], [0.012, 0], [0, -0.012]], 8, FEATHER);
export const pendulumModel = () => new Model().tube([[0, 0, 0], [0, -0.72, 0]], 0.005, 5, IRON).sheet(18, 1, (u, v) => [Math.cos(u * 6.2832) * 0.07 * v, -0.74 + Math.sin(u * 6.2832) * 0.07 * v, 0.012 * (1 - v * v)], LINEN);

const TURNED = [[0.03, 0.70], [0.034, 0.66], [0.02, 0.62], [0.032, 0.5], [0.022, 0.4], [0.026, 0.2], [0.016, 0.12], [0.024, 0.06], [0.018, -0.05]];
export function phoneModel() {
  const m = new Model();
  m.lathe([[0, 0.74], [0.28, 0.74], [0.3, 0.725], [0.28, 0.705], [0.05, 0.7], [0.03, 0.6], [0.05, 0.46], [0.028, 0.36], [0.04, 0.16], [0, 0.14]], 22, WOOD);
  for (let k = 0; k < 3; k++) {
    const a = k * 2.094;
    m.tube([[Math.cos(a) * 0.03, 0.2, Math.sin(a) * 0.03], [Math.cos(a) * 0.16, 0.13, Math.sin(a) * 0.16], [Math.cos(a) * 0.27, -0.05, Math.sin(a) * 0.27]], 0.018, 6, WOOD);
  }
  // A candlestick telephone.
  m.lathe([[0.012, 0.99], [0.014, 0.82], [0.03, 0.79], [0.066, 0.775], [0.075, 0.76], [0.075, 0.74]], 16, IRON);
  m.lathe(ball(0.026), 10, IRON, [0, 1.0, 0]);
  m.tube([[0, 1.0, 0], [0, 1.012, 0.05]], 0.012, 8, IRON).tube([[0, 1.012, 0.05], [0, 1.018, 0.075], [0, 1.026, 0.105]], (t) => 0.014 + 0.024 * t * t, 12, IRON);
  m.tube([[0, 0.95, 0], [0.05, 0.95, 0], [0.072, 0.965, 0]], 0.005, 5, IRON);
  return m;
}
/** The earpiece; its hook is at the origin. */
export const receiverModel = () => new Model().lathe([[0, 0.045], [0.011, 0.04], [0.013, 0.0], [0.013, -0.075], [0.02, -0.095], [0.031, -0.105], [0.031, -0.113], [0, -0.115]], 12, IRON);

/** Long side along Z, 5.2 m, under a cloth, laid for eight. */
export function tableModel() {
  const m = new Model(), W = 0.56, L = 2.6;
  m.sheet(2, 10, (u, v) => [lerp(-W, W, u), 0.78, lerp(-L, L, v)], LINEN);
  const fall = (len, at) => m.sheet(Math.round(len * 16), 4, (u, v) => {
    const f = Math.sin(u * len * 9 + Math.sin(u * len * 2.3) * 2) * 0.035 * v;
    return at(u, 0.78 - v * (0.38 + 0.03 * Math.sin(u * len * 3)), 0.02 * v + f);
  }, LINEN);
  for (const s of [-1, 1]) {
    fall(L * 2, (u, y, out) => [s * (W + out), y, lerp(-L, L, u)]);
    fall(W * 2, (u, y, out) => [lerp(-W, W, u), y, s * (L + out)]);
    for (const z of [-2.3, 0, 2.3]) m.lathe(TURNED, 8, WOOD, [s * 0.44, 0, z]);
  }
  const plate = [[0, 0.79], [0.07, 0.79], [0.115, 0.803], [0.12, 0.8], [0.07, 0.782]], glass = [[0.032, 0.95], [0.034, 0.9], [0.02, 0.865], [0.004, 0.855], [0.004, 0.8], [0.03, 0.785]];
  for (const z of [-1.95, -0.65, 0.65, 1.95]) for (const s of [-1, 1]) m.lathe(plate, 16, LINEN, [s * 0.36, 0, z]).lathe(glass, 10, MIRROR, [s * 0.24, 0, z + 0.2]);
  m.lathe(plate, 16, LINEN, [0, 0, -2.38]);
  for (const z of CANDLES) {
    m.lathe([[0.012, 1.13], [0.012, 1.0], [0.035, 0.99], [0.02, 0.97], [0.012, 0.93], [0.016, 0.85], [0.06, 0.8], [0.065, 0.785]], 10, IRON, [0, 0, z]);
    m.lathe([[0.001, 1.235], [0.011, 1.23], [0.012, 1.0]], 8, LINEN, [0, 0, z]);
  }
  return m;
}
export const CANDLES = [-1.4, 0, 1.4];

/** Its back is at -Z, so whoever sits in it looks along +Z. */
export function chairModel() {
  const m = new Model();
  m.box([0, 0.46, 0], [0.44, 0.045, 0.42], WOOD);
  for (const s of [-1, 1]) {
    m.tube([[s * 0.19, 0.45, 0.18], [s * 0.2, -0.05, 0.19]], 0.018, 6, WOOD);
    m.tube([[s * 0.19, -0.05, -0.24], [s * 0.19, 0.46, -0.19], [s * 0.18, 1.12, -0.27]], 0.02, 6, WOOD);
    m.lathe(ball(0.028), 8, WOOD, [s * 0.18, 1.14, -0.272]);
  }
  for (const [y, h] of [[1.05, 0.1], [0.86, 0.05], [0.7, 0.05]]) m.box([0, y, -0.19 - (y - 0.46) * 0.12], [0.36, h, 0.02], WOOD);
  return m;
}

/** One of them, sitting: the skirts of the coat folded into a lap. Sits on something 0.63 high. */
export function seatedModel() {
  const m = figureModel(false, 0.032);
  for (let i = 0; i < m.v.length; i += 7) {
    const y = m.v[i + 1], down = Math.max(0, 0.92 - y);
    if (!down) continue;
    m.v[i + 1] = 0.92 - down * 0.32;
    m.v[i + 2] += 0.42 * smoothstep(0, 0.5, down) * (m.v[i + 2] > -0.02 ? 1 : 0.15);
  }
  return m;
}

/** Head at -Z. The sleeper is separate, so that they can breathe. */
export function bedModel() {
  const m = new Model(), W = 0.56;
  for (const [z, h] of [[-1.05, 1.28], [1.05, 0.92]]) {
    m.tube([[-W, -0.05, z], [-W, h - 0.2, z], ...arc(12, (t) => [-W * Math.cos(t * Math.PI), h - 0.2 + 0.2 * Math.sin(t * Math.PI), z]), [W, h - 0.2, z], [W, -0.05, z]], 0.02, 8, IRON);
    for (let k = -3; k <= 3; k++) m.tube([[k * 0.14, 0.4, z], [k * 0.14, h - 0.2 + 0.2 * Math.sqrt(1 - ((k * 0.14) / W) ** 2), z]], 0.008, 5, IRON);
    m.tube([[-W, 0.4, z], [W, 0.4, z]], 0.012, 6, IRON);
    for (const s of [-1, 1]) m.lathe(ball(0.035), 8, IRON, [s * W, h - 0.18, z]);
  }
  m.box([0, 0.44, 0], [1.08, 0.22, 2.04], LINEN).box([0, 0.33, 0], [1.1, 0.05, 2.08], IRON);
  m.loft([[-0.98, 0.6, 0.02, 0.01], [-0.95, 0.61, 0.3, 0.06], [-0.8, 0.62, 0.36, 0.085], [-0.66, 0.61, 0.3, 0.06], [-0.62, 0.6, 0.02, 0.01]], 16, 10, LINEN);
  // A stool beside it, with a music box, lid open.
  m.lathe([[0, 0.5], [0.16, 0.5], [0.17, 0.485], [0.16, 0.465], [0.03, 0.46], [0.022, 0.2], [0.16, 0.0], [0.17, -0.05]], 14, WOOD, [0.86, 0, -0.72]);
  m.box([0.86, 0.54, -0.72], [0.17, 0.075, 0.12], WOOD, 0.3).box([0.845, 0.625, -0.785], [0.17, 0.012, 0.12], WOOD, 0.3, 1.25);
  m.tube([[0.8, 0.585, -0.7], [0.92, 0.585, -0.735]], 0.017, 8, IRON);
  return m;
}
export function sleeperModel() {
  // Someone lying on their side, knees drawn up, covers right over the head.
  const lump = (x, z, cx, cz, rx, rz, h) => h * Math.max(0, 1 - ((x - cx) / rx) ** 2 - ((z - cz) / rz) ** 2) ** 0.7;
  return new Model().sheet(26, 40, (u, v) => {
    const x = lerp(-0.6, 0.6, u), z = lerp(-0.86, 1.02, v), edge = smoothstep(0.5, 0.6, Math.abs(x));
    const body = Math.max(lump(x, z, 0, -0.62, 0.17, 0.2, 0.2), lump(x, z, 0.03, -0.22, 0.27, 0.46, 0.29), lump(x, z, 0.02, 0.18, 0.24, 0.3, 0.27), lump(x, z, 0.17, 0.42, 0.22, 0.24, 0.23), lump(x, z, 0.02, 0.68, 0.17, 0.3, 0.14));
    const fold = 0.012 * Math.sin(x * 17 + z * 7) * Math.sin(z * 13 + 1) + 0.008 * Math.sin(z * 31 + x * 9);
    return [x * (1 - 0.02 * edge), 0.575 + body + fold - edge * 0.36, z];
  }, LINEN);
}
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/** A door frame, opening 1.04 by 2.2, facing along Z. */
export function doorFrameModel() {
  const m = new Model();
  for (const s of [-1, 1]) m.box([s * 0.6, 1.08, 0], [0.14, 2.3, 0.2], WOOD).box([s * 0.6, 0.1, 0], [0.18, 0.36, 0.24], WOOD);
  m.box([0, 2.28, 0], [1.34, 0.15, 0.2], WOOD).box([0, 2.38, 0], [1.46, 0.06, 0.28], WOOD).box([0, 0.0, 0], [1.1, 0.05, 0.22], WOOD);
  return m;
}
/** Hinged at the origin, reaching towards +X. */
export function doorLeafModel() {
  const m = new Model();
  m.box([0.52, 1.11, 0], [1.02, 2.16, 0.045], WOOD);
  for (const z of [-1, 1]) {
    for (const [y, h] of [[1.62, 0.86], [0.56, 0.72]]) for (const x of [0.29, 0.75]) m.box([x, y, z * 0.027], [0.33, h, 0.012], WOOD).box([x, y, z * 0.034], [0.25, h - 0.09, 0.01], WOOD);
    m.lathe(ball(0.034), 10, IRON, [0.95, 1.06, z * 0.075]).tube([[0.95, 1.06, 0], [0.95, 1.06, z * 0.07]], 0.01, 6, IRON);
  }
  return m;
}
export const beyondModel = () => new Model().sheet(1, 1, (u, v) => [lerp(-0.53, 0.53, u), 0.02 + 2.19 * v, 0], BEYOND);

export function stoneModel() {
  return surfaceNets((x, y, z) => {
    const round = 0.05, top = Math.max(0, y - 0.55), wide = 0.19 - top * top * 0.9;
    const q = [Math.abs(x) - wide + round, Math.abs(y - 0.3) - 0.45 + round, Math.abs(z) - 0.1 + round];
    return Math.min(Math.max(...q), 0) + Math.hypot(...q.map((v) => Math.max(v, 0))) - round + 0.006 * Math.sin(x * 31 + y * 17) * Math.sin(z * 23 + y * 29);
  }, [-0.26, -0.2, -0.18], [0.26, 0.82, 0.18], 0.032, () => STONE);
}
export function stakeModel(hatted) {
  const m = new Model().tube([[0, -0.1, 0], [0.012, 0.7, 0.006], [0, 1.42, 0]], (t) => 0.026 - 0.008 * t, 6, WOOD);
  return hatted ? m.add(hatModel(0.024), 1, [0, 1.36, 0]) : m;
}

/** How far below its pivot a hanging lantern is. */
export const HANG = 14;
export function hangingModel() {
  const m = new Model().tube([[0, 4, 0], [0, -HANG * 0.5, 0], [0, -HANG, 0]], 0.006, 4, IRON);
  return m.add(lanternModel(false), 1.7, [0, -HANG, 0]);
}

/** Held at the origin by its string. */
export function balloonModel() {
  const m = new Model();
  m.lathe(arc(16, (t) => {
    const a = Math.PI * t;
    return [Math.sin(a) * 0.2 * (1 - 0.22 * t * t), 2.02 + Math.cos(a) * 0.25 - 0.05 * t ** 4];
  }), 24, RED);
  m.lathe([[0.004, 1.735], [0.02, 1.705], [0, 1.71]], 8, RED);
  return m.tube(arc(24, (t) => [Math.sin(t * 7) * 0.03 * t * (1 - t) * 4, 1.71 * (1 - t), Math.cos(t * 5) * 0.02 * (1 - t) * t * 4]), 0.0022, 3, LINEN);
}

// ---------------------------------------------------------------- the boat
export function boatModel() {
  const m = new Model(), L = 2.35;
  const wide = (u) => 0.72 * (1 - Math.abs(u * 2 - 1) ** 2.6) ** 0.8 + 0.015, rim = (u) => 0.5 + 0.3 * Math.abs(u * 2 - 1) ** 2.4;
  const hull = (grow) => (u, v) => {
    const a = (v * 2 - 1) * Math.PI / 2, w = wide(u) + grow, y0 = rim(u), d = 0.52 * (1 - 0.35 * Math.abs(u * 2 - 1) ** 3) + grow;
    return [Math.sin(a) * w, y0 - Math.cos(a) ** 0.75 * d, lerp(-L, L, u)];
  };
  m.sheet(26, 14, hull(0), WOOD).sheet(26, 14, hull(0.025), WOOD);
  for (const s of [-1, 1]) m.tube(arc(20, (t) => [s * (wide(t) + 0.012), rim(t), lerp(-L, L, t)]), 0.022, 6, WOOD);
  for (const z of [-1.1, 0.1, 1.2]) m.box([0, 0.36, z], [1.2, 0.035, 0.22], WOOD);
  return m.tube([[0, 0.6, 2.1], [0, 1.15, 2.2], [0, 1.4, 2.42]], 0.018, 6, IRON);
}
export const oarModel = () => new Model().tube([[-0.55, 0, 0], [1.7, 0, 0]], 0.02, 6, WOOD).sheet(1, 4, (u, v) => [1.65 + 0.6 * v, (u - 0.5) * 0.16 * Math.sin(0.5 + v * 2.2), 0], WOOD);

// ---------------------------------------------------------------- animals
/** A long-haired cat, sitting up straight, facing +Z. Dark face, ears, feet and tail; blue eyes. */
export function catModel() {
  const tail = [[0.02, 0.05, -0.17], [0.13, 0.04, -0.13], [0.175, 0.036, -0.01], [0.14, 0.034, 0.1], [0.05, 0.034, 0.145]];
  const tailAt = (x, y, z) => {
    let d = 9;
    for (let i = 0; i < tail.length - 1; i++) d = smin(d, cone(x, y, z, tail[i], tail[i + 1], 0.034 + i * 0.002, 0.036 + i * 0.002 - (i === 3 ? 0.014 : 0)), 0.01);
    return d;
  };
  const field = (x, y, z) => {
    const ax = Math.abs(x);
    let d = cone(x, y, z, [0, 0.13, -0.06], [0, 0.285, 0.022], 0.122, 0.082);
    d = smin(d, cone(ax, y, z, [0.075, 0.085, -0.02], [0.07, 0.05, 0.06], 0.075, 0.04), 0.03); // haunches
    d = smin(d, cone(x, y, z, [0, 0.25, 0.06], [0, 0.2, 0.075], 0.062, 0.055), 0.03); // ruff
    d = smin(d, cone(ax, y, z, [0.038, 0.2, 0.068], [0.036, 0.03, 0.09], 0.034, 0.026), 0.02);
    d = smin(d, cone(ax, y, z, [0.036, 0.022, 0.09], [0.036, 0.02, 0.118], 0.027, 0.024), 0.01);
    d = smin(d, cone(x, y, z, [0, 0.33, 0.04], [0, 0.385, 0.062], 0.066, 0.068), 0.03);
    d = smin(d, cone(ax, y, z, [0.034, 0.37, 0.075], [0.03, 0.365, 0.085], 0.036, 0.034), 0.02); // cheeks
    d = smin(d, cone(x, y, z, [0, 0.366, 0.115], [0, 0.364, 0.132], 0.027, 0.02), 0.018);
    d = smin(d, cone(ax, y, z, [0.04, 0.43, 0.052], [0.056, 0.492, 0.046], 0.03, 0.006), 0.012);
    return smin(d, tailAt(x, y, z), 0.012);
  };
  const m = surfaceNets(field, [-0.2, -0.03, -0.24], [0.24, 0.53, 0.2], 0.0135, ([x, y, z]) => {
    // The dark mask goes up between the eyes to a point.
    const face = Math.hypot(x * (y > 0.385 ? 1 + (y - 0.385) * 14 : 1), (y - 0.378) * 0.88, (z - 0.13) * 0.8) < 0.047;
    return face || y > 0.442 || (y < 0.062 && z > 0.05) || tailAt(x, y, z) < 0.012 ? FEATHER : FUR;
  });
  m.tufts(2600, 0.0035, rng(4), (p, n, mat) => {
    if (p[1] > 0.34 && p[2] > 0.08) return 0; // not in the eyes
    const ruff = p[1] > 0.17 && p[1] < 0.33 ? 0.038 : 0.022;
    return mat === FEATHER ? (p[1] < 0.12 && p[2] < 0.05 ? 0.034 : 0.01) : ruff;
  }, [0, -0.7, 0]);
  for (const s of [-1, 1]) {
    // Almond eyes, with a slit.
    const at = (r, fn) => m.sheet(14, 1, (u, v) => {
      const a = u * 6.2832, x = s * 0.0285 + Math.cos(a) * r[0] * v, y = 0.394 + Math.sin(a) * r[1] * v * (1 - 0.25 * Math.cos(a) ** 2) + (Math.cos(a) * r[0] * v) * s * 0.3;
      let z = 0.17;
      while (field(x, y, z) > 0 && z > 0.08) z -= 0.001;
      return [x, y, z + 0.0022 + fn];
    }, fn > 0.002 ? FEATHER : EYE);
    at([0.0155, 0.0135], 0);
    at([0.0036, 0.0112], 0.0022);
  }
  return m;
}

const crowBody = (flying) => {
  const m = new Model(), up = flying ? 0 : 0.16;
  const rings = flying
    ? [[-0.3, 0, 0.012, 0.004], [-0.24, 0.0, 0.05, 0.01], [-0.12, 0.0, 0.05, 0.035], [0, 0, 0.066, 0.058], [0.1, 0.012, 0.05, 0.05], [0.165, 0.028, 0.036, 0.038], [0.2, 0.028, 0.026, 0.026], [0.22, 0.022, 0.013, 0.014], [0.28, 0.01, 0.001, 0.002]]
    : [[-0.27, -0.06, 0.012, 0.004], [-0.2, -0.04, 0.036, 0.012], [-0.1, -0.005, 0.055, 0.04], [0, 0.03, 0.074, 0.074], [0.075, 0.075, 0.055, 0.062], [0.12, 0.125, 0.037, 0.043], [0.155, 0.13, 0.026, 0.028], [0.175, 0.122, 0.013, 0.014], [0.235, 0.1, 0.001, 0.002]];
  m.loft(rings.map(([z, y, a, b]) => [z, y + up, a, b]), 12, 26, FEATHER);
  return m;
};
export function crowModel() {
  const m = crowBody(false);
  for (const s of [-1, 1]) {
    m.tube([[s * 0.03, 0.13, 0.0], [s * 0.034, 0.0, 0.02]], 0.006, 5, FEATHER);
    for (const a of [-0.5, 0, 0.5]) m.tube([[s * 0.034, 0.004, 0.02], [s * 0.034 + Math.sin(a) * 0.04, 0, 0.02 + Math.cos(a) * 0.045]], 0.004, 4, FEATHER);
    m.sheet(8, 3, (u, v) => [s * (0.05 + 0.03 * Math.sin(u * Math.PI)), 0.16 + 0.06 * (1 - v) - 0.09 * u - 0.035 * v, lerp(0.07, -0.24, u)], FEATHER);
  }
  return m;
}
export function crowFlyingModel() {
  const m = crowBody(true);
  for (const s of [-1, 1]) {
    m.sheet(18, 3, (u, v) => {
      const front = 0.11 + 0.05 * Math.sin(u * 2.2) - 0.14 * u * u, chord = (0.2 - 0.06 * u) * (1 - u ** 5) * (u > 0.55 ? 0.74 + 0.26 * Math.abs(Math.sin(u * 34)) : 1);
      return [s * (0.03 + 0.5 * u), 0.02, front - chord * v];
    }, FEATHER);
  }
  return m;
}

export function fishModel() {
  const m = new Model();
  m.loft([[-0.13, 0, 0.002, 0.014], [-0.09, 0, 0.008, 0.022], [0, 0, 0.022, 0.052], [0.07, 0, 0.022, 0.048], [0.115, -0.003, 0.012, 0.025], [0.14, -0.004, 0.002, 0.005]], 8, 12, SCALE);
  m.sheet(2, 3, (u, v) => [0, (v - 0.5) * lerp(0.02, 0.11, u), -0.125 - 0.065 * u * (0.55 + 0.9 * Math.abs(v - 0.5))], SCALE);
  m.sheet(4, 1, (u, v) => [0, 0.045 + 0.03 * v * Math.sin(Math.PI * u), lerp(0.05, -0.06, u) - 0.02 * v], SCALE);
  for (const s of [-1, 1]) m.lathe(ball(0.006, 4), 6, FEATHER, [s * 0.016, 0.008, 0.095]);
  return m;
}

/** Thirty-two metres, swimming towards +Z, with grass on its back like everything else here. */
export function whaleModel() {
  const m = new Model(), rand = rng(21);
  m.loft([[-16.5, 0.5, 0.12, 0.16], [-14, 0.45, 0.32, 0.6], [-10, 0.2, 0.95, 1.25], [-5, 0.05, 1.95, 2.15], [0, 0, 2.65, 2.7], [5, -0.1, 2.95, 2.8], [9, -0.25, 2.75, 2.45], [12.5, -0.35, 2.0, 1.75], [14.8, -0.35, 1.0, 0.95], [15.7, -0.3, 0.05, 0.05]], 26, 60, HIDE);
  for (const s of [-1, 1]) {
    // Flukes and flippers.
    m.sheet(12, 4, (u, v) => {
      const front = -14.8 - 1.9 * u ** 1.6, chord = 2.3 * (1 - u) ** 0.8 * (0.75 + 0.25 * u) + 0.05;
      return [s * (0.1 + 4.3 * u), 0.5 + 0.12 * u, front - chord * v];
    }, HIDE);
    m.sheet(14, 4, (u, v) => {
      const chord = 1.7 * Math.sin(0.7 + u * 2.3) * (1 - 0.35 * u) + 0.05;
      return [s * (2.3 + 4.3 * u), -1.3 - 1.7 * u - 0.25 * u * u, 7.6 - 3.6 * u ** 1.3 - chord * v];
    }, HIDE);
    m.lathe(ball(0.15, 8), 12, GLASS, [s * 2.42, -0.55, 11.2]);
    m.tube(arc(16, (t) => [s * lerp(2.62, 0.4, t ** 2), lerp(-0.95, -0.72, t), lerp(9.6, 15.35, t ** 0.8)]), 0.05, 5, FEATHER);
  }
  m.sheet(6, 3, (u, v) => [0, 1.9 + 0.95 * v * Math.sin(Math.PI * u ** 0.7), lerp(-4.2, -7.4, u) - 0.9 * v], HIDE);
  return m.tufts(9000, 0.035, rand, (p, n) => (n[1] > 0.35 && p[2] > -13 && p[2] < 13.5 && Math.abs(p[0]) < 2.7 ? 0.5 * n[1] : 0), [0, 0.6, -0.5]);
}

/** What is left of the whale, the same size and shape. */
export function bonesModel() {
  const m = new Model(), spine = (z) => 0.75 + 0.55 * Math.exp(-(((z - 1) / 8) ** 2)) - 0.012 * Math.max(0, -z - 8);
  const back = arc(60, (t) => {
    const z = lerp(9.4, -16.6, t);
    return [0, spine(z), z];
  });
  m.tube(back, (t) => 0.2 * (1 - 0.8 * t), 8, BONE);
  for (let k = 0; k < 46; k++) {
    // Vertebrae, each with a spine standing up and one out to each side.
    const t = k / 45, z = lerp(9.0, -16.2, t), y = spine(z), r = lerp(0.36, 0.09, t), up = 1.05 * Math.sin(Math.PI * Math.min(1, 0.22 + t * 0.85)) ** 1.3;
    m.lathe([[0, r * 0.55], [r * 0.8, r * 0.5], [r, 0], [r * 0.8, -r * 0.5], [0, -r * 0.55]], 8, BONE, [0, y, z]);
    m.tube([[0, y, z], [0, y + up * 0.6, z - 0.1], [0, y + up, z - 0.34]], (q) => 0.09 * (1 - 0.7 * q) * (1.1 - t), 5, BONE);
    if (t < 0.85) for (const s of [-1, 1]) m.tube([[0, y, z], [s * up * 0.75, y - 0.05, z - 0.1]], (q) => 0.075 * (1 - 0.6 * q), 5, BONE);
  }
  for (let k = 0; k < 14; k++) {
    const z = 8.4 - k * 0.92, big = Math.sin(Math.PI * (0.16 + 0.76 * (k / 13))) ** 0.7;
    for (const s of [-1, 1]) {
      m.tube(arc(18, (t) => {
        const a = lerp(-0.42, 2.55, t);
        return [s * (0.15 + 2.5 * big * Math.sin(Math.max(0, a + 0.42) * 0.86) ** 0.8), spine(z) - (1 - Math.cos((a + 0.42) * 0.9)) * 1.95 * big, z - 1.5 * t * t];
      }), (t) => 0.115 * (1 - 0.6 * t), 6, BONE);
    }
  }
  // The skull: a long beak, a broad brow with holes for eyes, and two great bowed jaws.
  m.loft([[8.9, 0.75, 0.3, 0.3], [9.6, 0.8, 1.15, 0.62], [10.6, 0.72, 1.42, 0.6], [11.6, 0.5, 0.86, 0.36], [13.2, 0.18, 0.5, 0.2], [15.0, -0.16, 0.22, 0.1], [15.7, -0.3, 0.03, 0.03]], 18, 30, BONE);
  for (const s of [-1, 1]) {
    m.tube(arc(26, (t) => [s * (0.2 + 2.0 * Math.sin(Math.PI * (0.5 + 0.5 * t)) ** 0.7 * (1 - 0.1 * t)), -0.55 - 0.65 * Math.sin(Math.PI * t) - 0.15 * t, lerp(9.7, 15.9, t)]), (t) => 0.2 * (1 - 0.55 * t), 8, BONE);
    m.lathe(ball(0.34, 8), 12, FEATHER, [s * 1.22, 0.68, 10.7]);
    // An arm, folded into a fin: it had fingers.
    const at = (u, v) => [s * (2.0 + 4.4 * u), -0.7 - 1.75 * u - 0.25 * u * u, 7.2 - 3.4 * u ** 1.3 - v];
    m.tube([[s * 1.1, 0.5, 7.6], [s * 1.9, -0.2, 7.5], at(0, 0.2)], 0.17, 6, BONE).tube([at(0, 0.2), at(0.2, 0.25)], 0.16, 6, BONE);
    for (const v of [0.15, 0.55]) m.tube([at(0.22, v), at(0.48, v * 1.1)], 0.1, 6, BONE);
    for (let f = 0; f < 5; f++) {
      const long = 1 - Math.abs(f - 1.4) * 0.13;
      for (let j = 0; j < 4; j++) {
        const u0 = 0.52 + (long - 0.52) * (j / 4), u1 = 0.52 + (long - 0.52) * ((j + 0.82) / 4);
        m.tube([at(u0, 0.05 + f * 0.24 * (1 + u0 * 0.6)), at(u1, 0.05 + f * 0.24 * (1 + u1 * 0.6))], (q) => 0.06 * (1.15 - 0.35 * Math.sin(Math.PI * q)) * (1 - j * 0.12), 5, BONE);
      }
    }
  }
  return m;
}

/** The house the furniture came from, drawn in light where it used to stand. In the world's own space. */
export function houseModel() {
  const m = new Model(), W = 4.7, H = 4.15, R = 0.012;
  const line = (points, r = R) => m.tube(points, r, 4, LIGHT);
  const along = (a, b, t, up) => line(arc(Math.max(1, Math.ceil((b - a) / 2)), (k) => onPath(lerp(a, b, k), t, up)));
  const rect = (s, t, up, w, h) => line([[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]].map(([x, y]) => onPath(s + (x * w) / 2, t, up + ((y + 1) * h) / 2)));
  const across = (s, t0, t1, up) => line([onPath(s, t0, up), onPath(s, t1, up)]);
  const upright = (s, t, a, b) => line([onPath(s, t, a), onPath(s, t, b)]);
  for (let k = 0; k < ROOMS.length; k++) {
    // A wall with a doorway in it.
    const s = ROOMS[k];
    for (const d of [-1, 1]) {
      upright(s, d * W, 0, H);
      for (const x of [0.92, 1.1]) upright(s, d * x, 0, 2.62 + (x - 0.92));
      for (const up of [0.02, 0.24, 1.02, 3.1]) across(s, d * 1.1, d * W, up);
      line([onPath(s, d * W, H), onPath(s, 0, 7.4)]);
    }
    for (const [x, up] of [[0.92, 2.62], [1.1, 2.8]]) across(s, -x, x, up);
    across(s, -W, W, H);
    if (k === ROOMS.length - 1) break;
    const a = s, b = ROOMS[k + 1], n = Math.round((b - a) / 7);
    along(a, b, 0, 7.4);
    for (const d of [-1, 1]) {
      for (const up of [0.02, 0.24, 1.02, 3.1, H - 0.16, H]) along(a, b, d * W, up);
      for (let i = 0; i < n; i++) {
        const c = a + ((i + 0.5) * (b - a)) / n;
        if (k === 0 && d < 0 && i > 0) continue; // the stairs are there
        if (k === 2 && d > 0 && i === 1) continue; // and there the chimney
        // A window, with its bars, and curtains nobody has drawn.
        rect(c, d * W, 0.98, 1.72, 2.0);
        rect(c, d * W, 1.06, 1.56, 1.84);
        upright(c, d * W, 1.06, 2.9);
        for (const up of [1.67, 2.28]) line([onPath(c - 0.78, d * W, up), onPath(c + 0.78, d * W, up)]);
        for (const e of [-1, 1]) for (const x of [0.92, 1.02, 1.14]) line(arc(8, (t) => onPath(c + e * (x + 0.05 * Math.sin(t * 9 + x * 20) - 0.16 * Math.sin(Math.PI * t) ** 2 * (x < 1 ? 1 : 0.4)), d * (W - 0.05), lerp(3.06, 0.5, t))));
        // A picture on the wall beside it, hanging from the rail.
        const q = c + (b - a) / n / 2 - 0.2, w = 0.5 + 0.25 * ((i * 7 + k * 3) % 3), h = 0.7 - 0.12 * ((i + k) % 2);
        if (q < b - 1) {
          rect(q, d * (W - 0.03), 1.62, w, h);
          rect(q, d * (W - 0.03), 1.69, w - 0.14, h - 0.14);
          line([onPath(q - w / 2 + 0.06, d * W, 1.62 + h), onPath(q, d * W, 3.1), onPath(q + w / 2 - 0.06, d * W, 1.62 + h)], R * 0.6);
        }
      }
    }
    // Rafters, and a lamp from the middle of the ceiling.
    for (let c = a + 3.5; c < b - 1; c += 3.5) for (const d of [-1, 1]) line([onPath(c, d * W, H), onPath(c, 0, 7.4)], R * 0.7);
    const mid = (a + b) / 2;
    upright(mid, 0, 3.35, H);
    for (const [r, up] of [[0.05, 3.35], [0.24, 3.12], [0.3, 3.02], [0.42, H - 0.01]]) line(arc(18, (t) => onPath(mid + r * Math.sin(t * 6.2832), r * Math.cos(t * 6.2832), up)));
    for (let i = 0; i < 6; i++) line([onPath(mid + 0.05 * Math.sin(i * 1.047), 0.05 * Math.cos(i * 1.047), 3.35), onPath(mid + 0.24 * Math.sin(i * 1.047), 0.24 * Math.cos(i * 1.047), 3.12), onPath(mid + 0.3 * Math.sin(i * 1.047), 0.3 * Math.cos(i * 1.047), 3.02)]);
  }
  // Stairs up out of the hall, to a floor that isn't there.
  const top = [], S0 = ROOMS[0] + 13, N = 18;
  for (let i = 0; i <= N; i++) {
    const s = S0 + i * 0.36, up = i * (H + 0.6) / N;
    for (const t of [-W, -W + 1.15]) {
      if (i < N) line([onPath(s, t, up), onPath(s, t, up + (H + 0.6) / N), onPath(s + 0.36, t, up + (H + 0.6) / N)]);
    }
    if (i < N) across(s, -W, -W + 1.15, up + (H + 0.6) / N);
    upright(s + 0.18, -W + 1.15, up + 0.2, up + 1.1);
    top.push(onPath(s + 0.18, -W + 1.15, up + 1.1));
  }
  line(top, R * 2);
  // A fireplace.
  const F = ROOMS[2] + ((1 + 0.5) * (ROOMS[3] - ROOMS[2])) / Math.round((ROOMS[3] - ROOMS[2]) / 7);
  for (const [w, h] of [[2.2, 1.36], [2.5, 1.5], [1.2, 0.95]]) rect(F, W - 0.1, 0, w, h);
  line(arc(16, (t) => onPath(F - 0.6 * Math.cos(Math.PI * t), W - 0.1, 0.62 + 0.33 * Math.sin(Math.PI * t))));
  rect(F, W - 0.05, 1.8, 1.3, 1.2);
  for (const d of [-1, 1]) upright(F + d * 1.1, W, 1.5, H);
  return m;
}
