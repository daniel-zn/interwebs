// What the locals put up, once there are locals: stones, then roofs, then rather a lot of windows. Everything's drawn
// for somebody 1.7 metres tall and then made to fit whoever it is, so a hare's town hall comes up to your belt.
import * as T from '../vendor/three.js';
import { rng } from './gfx.js';
import { C, Kit } from './kit.js';
import { SKIN } from './skins.js';

const STRAW = 0x8f7c55, WASH = [0xd8cdb4, 0xc9b79a, 0xb9c0b0, 0xc79f7c, 0xc8a9a0], PLASTER = [0xcfc3a6, 0xa9b3ae, 0xb98a6d, 0xc4b27a, 0x93a39b, 0xb3786a], OAK = 0x3f2f22, STONE = 0x8d8a7e, SLATE = 0x46505a, TILE = 0x8a4630;
/** What a lit window's made of: dark glass by day, and somebody's in by night. It takes a good deal of `glow` to get through it. */
export const PANE = 0x35210f, COLD = 0x1c2a34, IN = 3.3;
const mix = (a, b, k) => a + (b - a) * k;

/** A lump of something, with its corners knocked about. */
function lump(w, h, d, seed, rough = 0.09, taper = 0.72) {
  const g = new T.BoxGeometry(1, 1, 1, 5, 9, 4), p = g.attributes.position, r = rng(seed), wob = Array.from({ length: 5 }, () => [r() * 9 - 4.5, r() * 9 - 4.5, r() * 9 - 4.5, r() * 6.3]);
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i) * 2, y = p.getY(i) + 0.5, z = p.getZ(i) * 2;
    // Square corners to rounder ones, thinner at the top, and then lean on it.
    const k = 1 / Math.max(1, Math.hypot(x, z) ** 0.55), t = mix(1, taper, y ** 1.4) * (1 - 0.35 * Math.max(0, y - 0.86) / 0.14);
    x *= k * t;
    z *= k * t;
    let n = 0;
    for (const [a, b, c, q] of wob) n += Math.sin(x * a + y * b * 1.6 + z * c + q);
    const e = 1 + rough * n * 0.6;
    p.setXYZ(i, (x * e / 2 + 0.05 * y * Math.sin(seed)) * w, (y + rough * 0.25 * n * y) * h, z * e / 2 * d);
  }
  g.computeVertexNormals();
  return g;
}

/** A roof of straw: thick, soft at the edges, and combed downhill. */
function thatch(k, w, d, y, rise, over = 0.55) {
  const W = w + over * 2, D = d / 2 + over, slope = Math.hypot(rise, d / 2), long = slope * (D / (d / 2)), a = Math.atan2(rise, d / 2), r = rng(Math.round(w * 97));
  for (const s of [1, -1]) {
    const g = new T.BoxGeometry(W, 0.34, long, 16, 2, 9), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), yy = p.getY(i), z = p.getZ(i), end = Math.abs(x) / (W / 2), low = s * z / (long / 2), up = yy > 0 ? 1 : 0;
      p.setY(i, yy + (up ? 0.05 * Math.sin(x * 5.1 + z * 2) + 0.03 * Math.sin(x * 13 + z * 3.1) : 0) - (end > 0.93 && up ? 0.10 : 0) - (low > 0.9 && up ? 0.12 : 0));
      p.setZ(i, z + (low > 0.9 ? 0.05 * Math.sin(x * 9) + 0.03 * Math.sin(x * 23) : 0));
    }
    g.computeVertexNormals();
    // Its middle's halfway down from the ridge.
    k.add(g, 0, y + rise - Math.sin(a) * long / 2 + 0.17, s * Math.cos(a) * long / 2, STRAW, { rx: s * a, ry: 0, skin: s > 0 ? SKIN.woodZ : SKIN.woodZ, rough: 0.95, dark: 0.86 + r() * 0.16 });
  }
  k.cyl(0.21, W - 0.1, 0, y + rise + 0.18, 0, STRAW, { lie: 'x', dark: 0.74, seg: 10, rough: 0.95, skin: SKIN.woodX });
  for (let i = -3; i <= 3; i++) for (const s of [1, -1]) k.bar([i * W / 7.4, y + rise + 0.40, 0], [(i + 0.5) * W / 7.4, y + rise - 0.16, s * 0.62], 0.018, OAK, { seg: 5 });
}

/** A plain pitched roof of tiles, in rows. */
function tiled(k, w, d, y, rise, colour, over = 0.35) {
  const slope = Math.hypot(rise, d / 2), long = slope * (1 + over / (d / 2)), a = Math.atan2(rise, d / 2), n = Math.max(4, Math.round(long / 0.42));
  for (const s of [1, -1]) for (let i = 0; i < n; i++) {
    const q = (i + 0.5) / n * long;
    k.box(w + over * 2, 0.075, long / n * 1.18, 0, y + rise - Math.sin(a) * q + 0.02, s * Math.cos(a) * q, colour, { rx: s * (a - 0.05), rough: 0.72, bevel: 0.02, dark: 0.86 + 0.2 * ((i * 7) % 5) / 5, skin: SKIN.concrete });
  }
  k.cyl(0.10, w + over * 2, 0, y + rise + 0.07, 0, colour, { lie: 'x', seg: 8, dark: 0.8, rough: 0.8 });
}

/** The end wall under a roof. */
function gable(k, d, y, rise, x, colour, o = {}) {
  const s = new T.Shape();
  s.moveTo(-d / 2, 0);
  s.lineTo(d / 2, 0);
  s.lineTo(0, rise);
  s.lineTo(-d / 2, 0);
  k.add(new T.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: false }), x - Math.sign(x) * 0.1 - 0.1, y, 0, colour, { ry: Math.PI / 2, skin: SKIN.concrete, rough: 0.9, ...o });
}

/** One window, looking out along +z. `lit` is how brightly somebody's in. */
export function pane(k, x, y, z, w, h, { lit = 2.6, frame = 0xd9d0ba, bars = [2, 2], shutters = 0, box = 0, sill = true } = {}) {
  k.box(w + 0.16, h + 0.16, 0.07, x, y - 0.08, z, frame, { rough: 0.55, bevel: 0.015 });
  k.panel(w, h, x, y + h / 2, z + 0.040, lit ? PANE : 0x161b20, { glow: lit * IN, rough: 0.09, skin: SKIN.smooth });
  for (let i = 1; i < bars[0]; i++) k.box(0.03, h, 0.02, x - w / 2 + w * i / bars[0], y, z + 0.045, frame, { bevel: 0 });
  for (let i = 1; i < bars[1]; i++) k.box(w, 0.03, 0.02, x, y + h * i / bars[1], z + 0.045, frame, { bevel: 0 });
  if (sill) k.box(w + 0.3, 0.07, 0.18, x, y - 0.15, z + 0.07, STONE, { skin: SKIN.concrete, bevel: 0.02 });
  if (shutters) for (const s of [-1, 1]) {
    k.box(w * 0.5, h + 0.1, 0.045, x + s * (w * 0.78 + 0.08), y - 0.05, z + 0.03, shutters, { rough: 0.6, bevel: 0.012 });
    for (const q of [0.25, 0.72]) k.box(w * 0.42, 0.05, 0.02, x + s * (w * 0.78 + 0.08), y + h * q, z + 0.055, shutters, { dark: 0.7, bevel: 0 });
  }
  if (box) {
    k.box(w + 0.1, 0.16, 0.2, x, y - 0.30, z + 0.16, C.wood);
    for (let i = 0; i < 6; i++) {
      const q = x - w / 2 + (i + 0.5) * w / 6;
      k.ball(0.07, q, y - 0.12 + 0.03 * (i % 2), z + 0.16 + 0.03 * (i % 3), 0x3d5a2a, { seg: 7, rough: 0.9 });
      k.ball(0.042, q + 0.02, y - 0.05 + 0.04 * (i % 2), z + 0.20, [box, 0xe8dfc0][i % 2], { seg: 6, rough: 0.7 });
    }
  }
}

/** A door as tall as whoever it's for, and a step up to it. */
function door(k, x, z, colour, { h = 2.1, w = 0.95, lamp = true } = {}) {
  k.box(w + 0.26, h + 0.16, 0.10, x, 0, z, OAK, { rough: 0.7 });
  k.box(w, h, 0.07, x, 0.02, z + 0.045, colour, { rough: 0.45, bevel: 0.012 });
  for (const s of [-0.24, 0.24]) for (const [y, q] of [[0.25, 0.7], [1.15, 0.72]]) k.box(w * 0.36, h * q * 0.42, 0.02, x + s * w, y * h / 2.1, z + 0.082, colour, { dark: 0.82, bevel: 0.008 });
  k.ball(0.045, x + w * 0.38, h * 0.47, z + 0.12, C.brass, { metal: 0.85, rough: 0.25, seg: 10 });
  k.box(w + 0.5, 0.14, 0.55, x, -0.06, z + 0.32, STONE, { skin: SKIN.concrete, rough: 0.9 });
  if (lamp) {
    k.bar([x + w * 0.5 + 0.26, h + 0.02, z], [x + w * 0.5 + 0.26, h + 0.02, z + 0.28], 0.014, C.iron, { metal: 0.6 });
    k.cyl(0.07, 0.17, x + w * 0.5 + 0.26, h - 0.20, z + 0.28, 0xe8a050, { glow: 4.2, seg: 8 });
    k.cyl(0.11, 0.06, x + w * 0.5 + 0.26, h - 0.03, z + 0.28, C.iron, { top: 0.02, seg: 8, metal: 0.6 });
  }
}

function chimney(k, x, z, y0, y1, colour = STONE) {
  k.box(0.62, y1 - y0, 0.62, x, y0, z, colour, { skin: SKIN.concrete, rough: 0.92 });
  k.box(0.76, 0.12, 0.76, x, y1 - 0.1, z, colour, { skin: SKIN.concrete, dark: 0.8 });
  for (const s of [-0.13, 0.13]) k.cyl(0.10, 0.36, x + s, y1, z, TILE, { top: 0.08, seg: 10, skin: SKIN.concrete });
}

// ---------------------------------------------------------------- the first lot: rocks

/** A standing stone, on its own or holding another one up. */
export function stone(k, seed, h = 2.6, w = 1.0) {
  k.add(lump(w, h + 0.4, w * 0.55, seed), 0, -0.4, 0, 0x7d7a70, { skin: SKIN.concrete, rough: 0.96 });
  const r = rng(seed + 5);
  for (let i = 0; i < 3; i++) k.ball(0.10 + r() * 0.08, (r() - 0.5) * w * 0.5, h * (0.3 + r() * 0.5), w * 0.24, [0x9a8a3c, 0x6f7f5a][i % 2], { s: [1, 1.2, 0.25], seg: 7, rough: 1, skin: SKIN.concrete });
}
export function trilithon(k, seed, gap = 2.0, h = 3.1) {
  for (const s of [-1, 1]) k.at(s * (gap / 2 + 0.55), 0, 0, s * 0.08, () => stone(k, seed + s, h, 1.15));
  k.add(lump(1.0, gap + 2.7, 0.85, seed + 9, 0.07, 0.92), (gap + 2.7) / 2, h + 0.32, 0, 0x848177, { rz: Math.PI / 2, skin: SKIN.concrete, rough: 0.96 });
}

/** Sticks and straw, and a way in. */
export function hut(k, seed) {
  const r = rng(seed), n = 15, R = 1.75, H = 2.7;
  k.turn([[R + 0.12, 0], [R + 0.02, 0.5], [R * 0.72, 1.35], [R * 0.36, 2.15], [0.10, H]], 0, 0, 0, STRAW, { seg: 18, skin: SKIN.woodY, rough: 0.96, dark: 0.70 });
  for (let i = 0; i < 30; i++) {
    const a = i / 30 * 6.283 + r() * 0.1, y = 0.2 + r() * 1.7, q = 1 - y / H;
    k.bar([Math.sin(a) * (R * q ** 0.8 + 0.16), y, Math.cos(a) * (R * q ** 0.8 + 0.16)], [Math.sin(a + 0.1) * (R * (q + 0.24) ** 0.8 + 0.18), Math.max(0.02, y - 0.62), Math.cos(a + 0.1) * (R * (q + 0.24) ** 0.8 + 0.18)], 0.05, STRAW, { seg: 5, dark: 0.7 + r() * 0.35, skin: SKIN.woodY, rough: 1 });
  }
  for (let i = 0; i < n; i++) {
    const a = i / n * 6.283 + (r() - 0.5) * 0.2;
    if (Math.abs(((a + 3.1416) % 6.283) - 3.1416) < 0.42) continue;
    k.bar([Math.sin(a) * (R + 0.34), -0.05, Math.cos(a) * (R + 0.34)], [-Math.sin(a) * 0.28, H + 0.25 + r() * 0.5, -Math.cos(a) * 0.28], 0.042, C.dkwood, { seg: 6 });
  }
  // The way in, and what's hung over it.
  k.ball(0.62, 0, 0.55, R * 0.86, 0x0d0a08, { s: [0.95, 1.75, 0.6], seg: 14, rough: 1, skin: SKIN.rubber });
  for (const s of [-1, 1]) k.bar([s * 0.70, -0.05, R + 0.22], [s * 0.18, 1.85, R * 0.62], 0.06, C.wood, { seg: 7 });
  k.bar([-0.55, 1.45, R + 0.02], [0.55, 1.45, R + 0.02], 0.045, C.wood, { seg: 6 });
  for (let i = 0; i < 5; i++) k.cyl(0.035, 0.24 + 0.05 * (i % 2), -0.4 + i * 0.2, 1.16, R + 0.05, [0xc9bfa4, 0x9a4a30][i % 2], { seg: 6, rough: 0.8 });
}

/** A ring of stones with logs in it. The flames are put in by whoever's looking after the time. */
export function hearth(k) {
  for (let i = 0; i < 11; i++) {
    const a = i / 11 * 6.283;
    k.add(lump(0.42, 0.34, 0.36, i + 40, 0.12, 0.8), Math.sin(a) * 0.86, -0.06, Math.cos(a) * 0.86, 0x5d5a54, { ry: a, skin: SKIN.concrete, rough: 0.96 });
  }
  k.cyl(0.74, 0.05, 0, 0.0, 0, 0x14100d, { seg: 18, rough: 1, skin: SKIN.rubber });
  for (let i = 0; i < 6; i++) {
    const a = i * 1.047 + 0.3;
    k.bar([Math.sin(a) * 0.62, 0.05, Math.cos(a) * 0.62], [-Math.sin(a) * 0.10, 0.58, -Math.cos(a) * 0.10], 0.065, 0x2a1d14, { seg: 7 });
    k.ball(0.05, Math.sin(a) * 0.3, 0.07, Math.cos(a) * 0.3, 0xff5a18, { glow: 5, seg: 7 });
  }
  for (const a of [0.6, 2.7, 4.6]) k.at(Math.sin(a) * 2.5, 0, Math.cos(a) * 2.5, a + 1.5708, () => k.cyl(0.24, 1.9, 0, 0.18, 0, C.dkwood, { lie: 'z', seg: 10 }));
}

/** What you leave at the foot of something you don't understand. */
export function offerings(k) {
  const r = rng(12);
  for (let i = 0; i < 26; i++) {
    const a = r() * 6.283, d = 0.55 + r() * 0.75;
    k.ball(0.05 + r() * 0.07, Math.sin(a) * d, 0.03, Math.cos(a) * d, [0xb9b2a2, 0x8d8a80, 0xa05a34, 0x6b6e74][i % 4], { s: [1, 0.6, 1.2], seg: 8, rough: 0.6 });
  }
  for (const [x, z, c] of [[-0.8, 0.5, 0xa03a2a], [0.75, 0.62, 0xc08a2a], [0.1, 0.95, 0x7a8a3a]]) {
    k.turn([[0.02, 0.02], [0.20, 0.03], [0.27, 0.13], [0.29, 0.16], [0.25, 0.14], [0.02, 0.05]], x, 0, z, 0x7a4a34, { seg: 16, skin: SKIN.concrete, rough: 0.9 });
    for (let i = 0; i < 5; i++) k.ball(0.075, x + Math.sin(i * 1.3) * 0.12, 0.15 + (i % 2) * 0.04, z + Math.cos(i * 1.3) * 0.12, c, { seg: 9, rough: 0.35 });
  }
}

/** A slab with a picture on it. */
export function slab(k, uvs, seed = 3) {
  k.at(0, 0, 0, [-0.14, 0, 0], () => {
    k.add(lump(2.6, 2.5, 0.5, seed, 0.05, 0.86), 0, -0.25, -0.14, 0x9c968a, { skin: SKIN.concrete, rough: 0.96 });
    k.panel(1.75, 1.5, 0, 1.08, 0.175, 0xffffff, { mat: 'sign', uvs, rough: 0.96 });
  });
}

// ---------------------------------------------------------------- the second lot: roofs

/** Somewhere to live. There are four sorts, and everybody says theirs is the only sort. */
export function cottage(k, kind) {
  const r = rng(kind * 31 + 5), w = [5.6, 6.6, 5.0, 7.4][kind], d = [4.2, 4.4, 4.0, 4.6][kind], h = [2.45, 2.4, 2.9, 2.3][kind], wash = WASH[kind], paint = [0x35564c, 0x7a3426, 0x2f4f63, 0xa98134][kind], rise = [2.2, 2.3, 2.0, 2.4][kind];
  k.box(w + 0.16, 0.7, d + 0.16, 0, -0.3, 0, STONE, { skin: SKIN.concrete, rough: 0.95, bevel: 0.05 });
  k.box(w, h, d, 0, 0, 0, wash, { skin: SKIN.concrete, rough: 0.92, bevel: 0.05 });
  for (const s of [-1, 1]) gable(k, d, h - 0.02, rise, s * (w / 2 - 0.02), wash);
  if (kind === 1 || kind === 3) {
    // Timbers, mostly holding each other up.
    for (const s of [-1, 1]) for (let i = 0; i <= 5; i++) k.box(0.14, h, 0.08, -w / 2 + 0.07 + (w - 0.14) * i / 5, 0, s * (d / 2 + 0.01), OAK, { rough: 0.8, bevel: 0.01, skin: SKIN.woodY });
    for (const s of [-1, 1]) for (const y of [0.5, h - 0.14]) k.box(w, 0.13, 0.085, 0, y, s * (d / 2 + 0.01), OAK, { rough: 0.8, bevel: 0.01, skin: SKIN.woodX });
    for (const s of [-1, 1]) k.bar([-w / 2 + 0.15, 0.62, s * (d / 2 + 0.02)], [-w / 2 + 1.1, h - 0.1, s * (d / 2 + 0.02)], 0.055, OAK, { seg: 4 });
  }
  if (kind === 2) tiled(k, w, d, h, rise, TILE);
  else thatch(k, w, d, h, rise);
  const dx = [0.35, -1.0, 0.9, 0.4][kind];
  door(k, dx, d / 2 + 0.02, paint);
  const wins = [[-1.65, 1.95], [1.55, 2.4], [-0.95, null], [-1.9, 2.55]][kind];
  for (const x of wins) if (x !== null) pane(k, x, 0.95, d / 2 + 0.03, 0.82, 0.92, { shutters: kind === 1 ? 0 : paint, box: [0xb8462f, 0xc9962e, 0x7d5a9a, 0xb8462f][kind], lit: 2.2 + r() });
  pane(k, -0.6, 0.95, -d / 2 - 0.03 + 0.0, 0.01, 0.01, { lit: 0, sill: false });
  k.at(0, 0, 0, Math.PI, () => { for (const x of [-1.4, 1.3]) pane(k, x, 0.95, d / 2 + 0.03, 0.8, 0.86, { lit: 1.6 + r() }); });
  for (const s of [-1, 1]) k.at(0, 0, 0, s * Math.PI / 2, () => pane(k, 0, h + 0.30, w / 2 + 0.03, 0.66, 0.70, { lit: s > 0 ? 2.6 : 0, box: 0 }));
  chimney(k, kind === 2 ? w / 2 - 0.7 : -w / 2 + 0.75, 0, h, h + rise + 0.85);
  // Whatever's been left leaning on it.
  k.cyl(0.32, 0.72, w / 2 - 0.35, 0, d / 2 + 0.45, C.wood, { seg: 14, top: 0.29 });
  for (const y of [0.12, 0.55]) k.ring(0.315, 0.012, w / 2 - 0.35, y, d / 2 + 0.45, C.iron, { rx: Math.PI / 2, metal: 0.7, seg: 18, sides: 5 });
  k.bar([-w / 2 + 0.25, 0, d / 2 + 0.42], [-w / 2 + 0.42, 1.75, d / 2 + 0.10], 0.022, C.wood);
  k.box(0.34, 0.30, 0.03, -w / 2 + 0.24, 0, d / 2 + 0.44, C.iron, { rx: -0.2, metal: 0.6 });
}
export const COTTAGES = [[5.6, 4.2], [6.6, 4.4], [5.0, 4.0], [7.4, 4.6]];

/** Where they meet to decide when the next meeting is. */
export function hall(k, uvs) {
  const w = 8.2, d = 6.2, h = 3.9;
  k.box(w + 0.5, 0.75, d + 0.5, 0, -0.35, 0, STONE, { skin: SKIN.concrete, rough: 0.95, bevel: 0.06 });
  k.box(w, h, d, 0, 0.3, 0, 0xbdb39a, { skin: SKIN.concrete, rough: 0.94, bevel: 0.05 });
  for (const s of [-1, 1]) gable(k, d, h + 0.28, 2.9, s * (w / 2 - 0.02), 0xbdb39a);
  tiled(k, w, d, h + 0.3, 2.9, SLATE);
  for (const x of [-2.7, 2.7]) for (const s of [0, Math.PI]) k.at(0, 0.3, 0, s, () => pane(k, x, 0.9, d / 2 + 0.03, 1.0, 1.9, { bars: [2, 4], lit: 2.8 }));
  door(k, 0, d / 2 + 0.05, 0x6b2f24, { h: 2.7, w: 1.7 });
  k.panel(2.4, 0.62, 0, 3.42, d / 2 + 0.12, 0xffffff, { mat: 'sign', uvs, rough: 0.4 });
  // The tower, which leans a bit, because they started from the top.
  k.at(-w / 2 - 0.9, 0, 0.6, [0, 0, 0.018], () => {
    k.box(2.5, 7.4, 2.5, 0, -0.3, 0, 0xaea58d, { skin: SKIN.concrete, rough: 0.95, bevel: 0.05 });
    for (const y of [2.6, 5.0]) k.box(2.68, 0.14, 2.68, 0, y, 0, STONE, { skin: SKIN.concrete });
    for (const x of [-1, 1]) for (const z of [-1, 1]) k.box(0.32, 1.7, 0.32, x * 1.05, 7.1, z * 1.05, 0xaea58d, { skin: SKIN.concrete });
    k.box(2.7, 0.16, 2.7, 0, 7.02, 0, STONE, { skin: SKIN.concrete });
    k.cyl(1.98, 2.2, 0, 8.75, 0, SLATE, { top: 0.03, seg: 4, ry: Math.PI / 4, rough: 0.7, skin: SKIN.concrete });
    k.turn([[0.03, 0.62], [0.16, 0.58], [0.24, 0.40], [0.29, 0.14], [0.42, 0.02], [0.39, 0]], 0, 7.65, 0, C.brass, { metal: 0.85, rough: 0.35, seg: 20 });
    k.bar([-1, 8.3, 0], [1, 8.3, 0], 0.05, OAK);
    for (const a of [0, Math.PI / 2, -Math.PI / 2, Math.PI]) k.at(0, 0, 0, a, () => {
      k.cyl(0.78, 0.09, 0, 5.95, 1.27, 0xe9dfc4, { lie: 'z', seg: 28, glow: 0.35, rough: 0.5 });
      k.ring(0.80, 0.05, 0, 5.95, 1.31, C.iron, { metal: 0.6, seg: 32 });
      for (let i = 0; i < 12; i++) k.box(0.035, 0.12, 0.02, Math.sin(i * 0.5236) * 0.64, 5.89 + Math.cos(i * 0.5236) * 0.64, 1.33, C.ink, { rz: -i * 0.5236, bevel: 0 });
      // Every face says something different. They average it.
      k.bar([0, 5.95, 1.345], [Math.sin(a * 1.7 + 0.6) * 0.38, 5.95 + Math.cos(a * 1.7 + 0.6) * 0.38, 1.345], 0.028, C.ink, { seg: 4 });
      k.bar([0, 5.95, 1.35], [Math.sin(a * 2.9 + 4) * 0.60, 5.95 + Math.cos(a * 2.9 + 4) * 0.60, 1.35], 0.02, C.ink, { seg: 4 });
    });
    k.bar([0, 10.8, 0], [0, 12.0, 0], 0.03, C.iron, { metal: 0.6 });
    vane(k, 0, 12.05, 0, 0.55);
  });
  for (let i = 0; i < 3; i++) k.box(2.6 - i * 0.3, 0.16, 0.9 - i * 0.2, 0, i * 0.13 - 0.1, d / 2 + 1.05 - i * 0.12, STONE, { skin: SKIN.concrete });
}
/** Your cloud, in copper. It points wherever it's just been. */
export function vane(k, x, y, z, s = 1, colour = 0x5f9a86) {
  for (const [a, b, r] of [[0, 0.30, 0.42], [-0.44, 0.20, 0.30], [0.46, 0.22, 0.32], [-0.18, 0.46, 0.28], [0.22, 0.48, 0.25]]) k.ball(r * s, x + a * s, y + b * s, z, colour, { s: [1, 0.86, 0.42], seg: 14, rough: 0.55, metal: 0.45 });
  k.bar([x - 1.1 * s, y - 0.12 * s, z], [x + 1.1 * s, y - 0.12 * s, z], 0.025 * s, C.iron, { metal: 0.6 });
  k.cyl(0.13 * s, 0.3 * s, x + 1.1 * s, y - 0.12 * s, z, C.iron, { lie: 'x', top: 0.01, seg: 4, metal: 0.6 });
}

export function mill(k) {
  k.turn([[2.35, -0.4], [2.30, 0.4], [1.62, 6.6], [1.7, 6.7]], 0, 0, 0, 0xd2c8b0, { seg: 22, skin: SKIN.concrete, rough: 0.93 });
  k.turn([[1.86, 6.65], [1.78, 7.1], [1.25, 7.9], [0.45, 8.45], [0.02, 8.55]], 0, 0, 0, OAK, { seg: 20, rough: 0.8, skin: SKIN.woodY });
  k.at(0, 0, 0, 0, () => {
    door(k, 0, 2.28, 0x35564c);
    pane(k, 0, 3.3, 1.93, 0.7, 0.8, { lit: 2.6 });
  });
  k.cyl(0.13, 1.5, 0, 7.4, 1.8, C.iron, { lie: 'z', metal: 0.6 });
  k.ring(2.55, 0.05, 0, 2.5, 0, OAK, { rx: Math.PI / 2, seg: 30, sides: 5 });
}
/** The part of it that goes round, on its own so that it can. */
export function sails(k) {
  k.cyl(0.24, 0.5, 0, 0, 0, C.iron, { lie: 'z', metal: 0.6 });
  for (let a = 0; a < 4; a++) k.at(0, 0, 0.1, [0, 0, a * Math.PI / 2], () => {
    k.box(0.13, 4.7, 0.10, 0, 0.1, 0, OAK, { skin: SKIN.woodY });
    k.box(0.95, 3.7, 0.02, 0.50, 1.0, 0.02, 0xd9cfb4, { rough: 0.95, bevel: 0, ry: 0.16, skin: SKIN.rubber });
    for (let i = 0; i < 8; i++) k.box(1.0, 0.045, 0.045, 0.50, 1.0 + i * 0.52, 0.06, OAK, { bevel: 0 });
    k.box(0.05, 3.75, 0.05, 1.0, 1.0, 0.05, OAK, { bevel: 0 });
  });
}

/** A lamp on a post: with a candle in it, and then later without. */
export function lamp(k, modern = false) {
  if (modern) {
    k.cyl(0.16, 0.5, 0, -0.1, 0, C.dkmint, { seg: 10, top: 0.10, metal: 0.4 });
    k.cyl(0.055, 4.1, 0, 0.3, 0, C.dkmint, { seg: 10, metal: 0.4 });
    k.pipe([[0, 4.35, 0], [0.10, 4.75, 0], [0.45, 4.95, 0], [0.80, 4.80, 0]], 0.035, C.dkmint, { metal: 0.4 });
    k.cyl(0.30, 0.14, 0.82, 4.62, 0, C.dkmint, { top: 0.08, seg: 14, metal: 0.4 });
    k.ball(0.15, 0.82, 4.62, 0, 0xffc98c, { glow: 5, seg: 12 });
    return;
  }
  k.box(0.13, 2.5, 0.13, 0, -0.2, 0, OAK, { skin: SKIN.woodY });
  k.bar([0, 2.15, 0], [0.42, 2.38, 0], 0.03, OAK);
  k.cyl(0.10, 0.24, 0.42, 1.98, 0, 0xffa850, { glow: 4.4, seg: 6 });
  for (let i = 0; i < 4; i++) k.bar([0.42 + Math.sin(i * 1.571) * 0.12, 1.94, Math.cos(i * 1.571) * 0.12], [0.42 + Math.sin(i * 1.571) * 0.10, 2.26, Math.cos(i * 1.571) * 0.10], 0.010, C.iron, { seg: 4 });
  k.cyl(0.17, 0.12, 0.42, 2.25, 0, C.iron, { top: 0.02, seg: 6, metal: 0.6 });
}

/** Little flags on a string, from one place to another. */
export function bunting(k, a, b, sag = 0.7, seed = 1) {
  const at = (t) => [mix(a[0], b[0], t), mix(a[1], b[1], t) - Math.sin(t * Math.PI) * sag, mix(a[2], b[2], t)], l = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.round(l / 0.42), turn = Math.atan2(b[0] - a[0], b[2] - a[2]) + Math.PI / 2;
  k.pipe([0, 0.25, 0.5, 0.75, 1].map(at), 0.010, C.white, { seg: 4 });
  const flag = new T.ConeGeometry(0.16, 0.34, 3, 1, true);
  flag.scale(1, 1, 0.12);
  for (let i = 1; i < n; i++) {
    const p = at(i / n);
    k.add(flag, p[0], p[1] - 0.17, p[2], [0xa8392c, 0xd9b04a, 0x35596c, 0xe4dcc8, 0x5a8a5c][(i + seed) % 5], { rx: Math.PI, ry: turn, rough: 0.9, skin: SKIN.rubber });
  }
}

/** A line of washing, by which you can tell exactly what shape everybody is. */
export function washing(k, legs = 4, span = 4.2) {
  for (const s of [-1, 1]) k.bar([s * span / 2, -0.1, 0], [s * span / 2 * 1.02, 2.1, 0], 0.045, C.dkwood);
  k.pipe([[-span / 2, 2.05, 0], [0, 1.86, 0], [span / 2, 2.05, 0]], 0.010, C.white, { seg: 4 });
  let x = -span / 2 + 0.5;
  // Long johns, with the right number of legs.
  k.box(0.24 * legs + 0.1, 0.36, 0.03, x + 0.12 * legs, 1.53, 0, 0xe6dfcc, { rough: 0.95, bevel: 0.01, skin: SKIN.rubber });
  for (let i = 0; i < legs; i++) k.box(0.19, 0.55, 0.03, x + 0.12 + i * 0.24, 1.0, 0, 0xe6dfcc, { rough: 0.95, bevel: 0.01, skin: SKIN.rubber });
  x += 0.24 * legs + 0.5;
  for (const [w, h, c] of [[0.75, 0.95, 0xa8574a], [0.35, 0.5, 0x35596c], [0.35, 0.5, 0x35596c]]) {
    if (x + w > span / 2) break;
    k.box(w, h, 0.02, x + w / 2, 1.88 - h, 0, c, { rough: 0.95, bevel: 0.005, skin: SKIN.rubber });
    x += w + 0.14;
  }
}

export function stall(k, uvs) {
  for (const x of [-1.3, 1.3]) for (const z of [-0.8, 0.8]) k.box(0.09, z > 0 ? 2.15 : 2.5, 0.09, x, -0.1, z, C.wood);
  for (let i = 0; i < 9; i++) k.box(0.31, 0.03, 2.1, -1.24 + i * 0.31, 2.22, 0.05, i % 2 ? 0xe6dcc2 : 0xa8392c, { rx: 0.17, rough: 0.95, bevel: 0.005, skin: SKIN.rubber });
  k.box(2.7, 0.08, 0.95, 0, 0.92, 0.35, C.wood);
  k.box(2.6, 0.85, 0.05, 0, 0.06, 0.78, C.wood, { dark: 0.8 });
  k.panel(1.5, 0.42, 0, 0.55, 0.82, 0xffffff, { mat: 'sign', uvs, rough: 0.7 });
  // Models of your car, in three sizes, and postcards of the grass.
  for (let i = 0; i < 6; i++) k.at(-1.05 + i * 0.36, 1.0, 0.45 + (i % 2) * 0.14, i, () => {
    k.box(0.20, 0.10, 0.13, 0, 0.02, 0, [C.red, C.mint, C.yellow][i % 3], { bevel: 0.03, rough: 0.3 });
    k.box(0.12, 0.07, 0.11, 0, 0.12, 0, 0xbcc8cc, { bevel: 0.02, rough: 0.2 });
  });
  k.box(0.42, 0.36, 0.03, 1.02, 1.0, 0.25, C.paper, { rx: -0.3 });
}

export function well(k) {
  k.cyl(0.85, 0.85, 0, -0.1, 0, STONE, { seg: 18, skin: SKIN.concrete, open: true });
  k.ring(0.85, 0.12, 0, 0.78, 0, STONE, { rx: Math.PI / 2, seg: 22, skin: SKIN.concrete });
  k.cyl(0.78, 0.02, 0, 0.30, 0, 0x0a1418, { rough: 0.05, seg: 18 });
  for (const s of [-1, 1]) k.box(0.12, 2.2, 0.12, s * 0.92, 0, 0, OAK, { skin: SKIN.woodY });
  k.cyl(0.10, 1.9, 0, 1.55, 0, C.wood, { lie: 'x' });
  for (const s of [-1, 1]) k.box(2.4, 0.06, 0.85, 0, 2.28, s * 0.34, TILE, { rx: s * 0.6, skin: SKIN.concrete });
  k.bar([0, 1.5, 0], [0, 1.05, 0], 0.014, 0xb09a6a);
  k.cyl(0.16, 0.26, 0, 0.80, 0, C.wood, { top: 0.19, seg: 12 });
}

/** To sit on, facing whatever it's been decided is the view. */
export function bench(k, uvs = null) {
  for (const s of [-0.7, 0.7]) {
    k.box(0.08, 0.46, 0.5, s, -0.02, 0, C.iron, { metal: 0.5 });
    k.bar([s, 0.42, -0.22], [s, 0.98, -0.36], 0.03, C.iron, { metal: 0.5 });
  }
  for (let i = 0; i < 4; i++) k.box(1.7, 0.045, 0.10, 0, 0.44, -0.18 + i * 0.13, C.wood);
  for (let i = 0; i < 3; i++) k.box(1.7, 0.10, 0.04, 0, 0.58 + i * 0.14, -0.27 - i * 0.035, C.wood, { rx: -0.24 });
  if (uvs) k.panel(0.5, 0.12, 0, 0.78, -0.27, 0xffffff, { mat: 'sign', uvs, rx: -0.24, rough: 0.4 });
}

/** Posts and rails, or posts and velvet rope, through a list of points. */
export function rails(k, pts, y, kind = 'rail') {
  pts.forEach((p, i) => {
    const q = pts[i + 1], Y = (a) => y(a[0], a[1]);
    if (kind === 'rope') {
      k.cyl(0.16, 0.04, p[0], Y(p), p[1], C.brass, { metal: 0.85, rough: 0.3, seg: 14 });
      k.cyl(0.028, 0.95, p[0], Y(p), p[1], C.brass, { metal: 0.85, rough: 0.3, seg: 8 });
      k.ball(0.055, p[0], Y(p) + 0.97, p[1], C.brass, { metal: 0.85, rough: 0.25, seg: 10 });
    } else k.box(0.08, 1.05, 0.08, p[0], Y(p) - 0.1, p[1], kind === 'iron' ? C.dkmint : C.wood, { bevel: 0.01 });
    if (!q) return;
    if (kind === 'rope') k.pipe([0, 0.25, 0.5, 0.75, 1].map((t) => [mix(p[0], q[0], t), mix(Y(p), Y(q), t) + 0.86 - Math.sin(t * Math.PI) * 0.22, mix(p[1], q[1], t)]), 0.024, 0x7a1f28, { seg: 6, rough: 0.95, skin: SKIN.rubber });
    else for (const h of [0.45, 0.85]) k.bar([p[0], Y(p) + h, p[1]], [q[0], Y(q) + h, q[1]], 0.028, kind === 'iron' ? C.dkmint : C.wood, { seg: 6 });
  });
}

/** A board on two legs, or one. */
export function notice(k, uvs, w = 1.1, h = 0.55, y = 1.3, legs = 1, colour = C.wood) {
  for (const s of legs > 1 ? [-w * 0.4, w * 0.4] : [0]) k.box(0.07, y + h / 2, 0.07, s, -0.1, 0, colour, { bevel: 0.01 });
  k.box(w + 0.08, h + 0.08, 0.04, 0, y - h / 2 - 0.04, 0.045, colour, { bevel: 0.01 });
  k.panel(w, h, 0, y, 0.071, 0xffffff, { mat: 'sign', uvs, rough: 0.5 });
}

// ---------------------------------------------------------------- the third lot: buttons

/** Somewhere to live, on top of somewhere else to live. */
export function house(k, kind) {
  const r = rng(kind * 17 + 3), w = [5.4, 6.4, 5.8][kind], d = 6.0, floors = [4, 3, 5][kind], F = 3.0, wall = PLASTER[(kind * 2 + 1) % 6], h = floors * F + 0.4;
  k.box(w + 0.1, 0.7, d + 0.1, 0, -0.35, 0, STONE, { skin: SKIN.concrete });
  k.box(w, h, d, 0, 0, 0, wall, { skin: SKIN.concrete, rough: 0.9, bevel: 0.05 });
  k.box(w + 0.35, 0.28, d + 0.35, 0, h - 0.1, 0, 0xcfc6b0, { skin: SKIN.concrete });
  k.box(w + 0.2, 0.14, d + 0.2, 0, F + 0.02, 0, 0xcfc6b0, { skin: SKIN.concrete });
  if (kind === 1) {
    for (const s of [-1, 1]) gable(k, d, h + 0.08, 2.2, s * (w / 2 - 0.02), wall);
    tiled(k, w, d, h + 0.1, 2.2, SLATE);
  } else {
    k.box(w - 0.4, 0.05, d - 0.4, 0, h + 0.17, 0, 0x55524c, { skin: SKIN.concrete });
    k.cyl(0.85, 1.7, -w * 0.18, h + 1.0, -0.8, C.wood, { seg: 16 });
    k.cyl(1.0, 0.8, -w * 0.18, h + 2.7, -0.8, SLATE, { top: 0.05, seg: 16 });
    for (const a of [0.8, 2.4, 3.9, 5.5]) k.bar([-w * 0.18 + Math.sin(a) * 0.7, h, -0.8 + Math.cos(a) * 0.7], [-w * 0.18 + Math.sin(a) * 0.7, h + 1.05, -0.8 + Math.cos(a) * 0.7], 0.05, C.iron);
  }
  // A shop at the bottom with its awning out.
  const awn = [0x35564c, 0x7a3426, 0x35596c][kind];
  k.box(w - 0.7, 2.2, 0.08, -0.35, 0.35, d / 2 + 0.01, 0x2a3034, { rough: 0.4 });
  k.panel(w - 2.5, 1.65, -0.95, 1.45, d / 2 + 0.07, PANE, { glow: 1.5 * IN, rough: 0.1, skin: SKIN.smooth });
  // What's in the window: hats, loaves, or clocks, depending. And a rail to keep noses off the glass.
  const sw = w - 2.5, x0 = -0.95 - sw / 2, z0 = d / 2 + 0.10;
  for (const q of [0, 1, 2, 3]) k.box(0.05, 1.7, 0.05, x0 + q * sw / 3, 0.6, z0, 0x2a3034, { bevel: 0.005 });
  for (const y of [0.60, 1.35]) k.box(sw, 0.05, 0.10, -0.95, y, z0 + 0.01, 0x2a3034, { bevel: 0.005 });
  for (const [y, n] of [[0.65, 6], [1.40, 7]]) for (let i = 0; i < n; i++) {
    const x = x0 + (i + 0.5) * sw / n, s = 0.85 + 0.3 * r(), c = [0x7a3426, 0x35564c, 0xb08a4a, 0x35596c, 0xcfc3a6][Math.floor(r() * 5)];
    if (kind === 0) {
      k.cyl(0.13 * s, 0.13 * s, x, y + 0.12, z0 + 0.02, c, { seg: 12, top: 0.10 * s });
      k.cyl(0.21 * s, 0.02, x, y + 0.11, z0 + 0.02, c, { seg: 14 });
      k.cyl(0.015, 0.12, x, y, z0 + 0.02, C.iron, { seg: 5 });
    } else if (kind === 1) k.ball(0.15 * s, x, y + 0.09, z0 + 0.02, 0x9a6a34, { s: [1.2, 0.7, 0.6], seg: 10, rough: 0.8 });
    else {
      k.cyl(0.14 * s, 0.05, x, y + 0.17, z0 + 0.02, c, { lie: 'z', seg: 16 });
      k.cyl(0.11 * s, 0.055, x, y + 0.17, z0 + 0.025, 0xe9dfc4, { lie: 'z', seg: 16 });
    }
  }
  for (let i = 0; i < 9; i++) k.box((w - 0.9) / 9, 0.03, 1.25, -w / 2 + 0.55 + (i + 0.5) * (w - 0.9) / 9, 2.55, d / 2 + 0.62, i % 2 ? C.cream : awn, { rx: 0.35, bevel: 0.004, rough: 0.9, skin: SKIN.rubber });
  door(k, w / 2 - 0.95, d / 2 + 0.03, awn, { lamp: false });
  for (const [turn, wide, deep] of [[0, w, d], [Math.PI, w, d], [Math.PI / 2, d, w], [-Math.PI / 2, d, w]]) k.at(0, 0, 0, turn, () => {
    const n = 3;
    for (let f = turn ? 0 : 1; f < floors; f++) for (let i = 0; i < n; i++) {
      const x = (i - 1) * wide / 3.25, on = r() < 0.62;
      // Drawn flat and simple: there are a great many of them.
      k.box(1.14, 1.62, 0.07, x, f * F + 0.82, deep / 2, 0xd6ccb6, { bevel: 0, rough: 0.7 });
      k.panel(0.92, 1.4, x, f * F + 1.63, deep / 2 + 0.041, r() < 0.12 ? COLD : on ? PANE : 0x161b20, { glow: on ? (1.5 + r() * 2.4) * IN : 0, rough: 0.1, skin: SKIN.smooth });
      k.box(0.05, 1.4, 0.03, x, f * F + 0.93, deep / 2 + 0.045, 0xd6ccb6, { bevel: 0 });
      k.box(0.92, 0.05, 0.03, x, f * F + 1.62, deep / 2 + 0.045, 0xd6ccb6, { bevel: 0 });
    }
  });
}
export const HOUSES = [[5.4, 6], [6.4, 6], [5.8, 6]];

/** The Museum of You. */
export function museum(k, uvs, banner) {
  const w = 11, d = 7.5;
  for (let i = 0; i < 4; i++) k.box(w + 1.8 - i * 0.4, 0.24, d + 2.6 - i * 0.5, 0, -0.35 + i * 0.22, 0.4, 0xb8b0a0, { skin: SKIN.concrete, bevel: 0.03 });
  k.at(0, 0.5, 0, 0, () => {
    k.box(w, 5, d, 0, 0, 0, 0xc2b9a4, { skin: SKIN.concrete, bevel: 0.04 });
    for (let i = 0; i < 6; i++) {
      const x = -w / 2 + 0.7 + i * (w - 1.4) / 5;
      k.turn([[0.44, 0], [0.44, 0.14], [0.36, 0.22], [0.36, 0.3], [0.30, 4.35], [0.38, 4.5], [0.46, 4.62], [0.46, 4.8]], x, 0, d / 2 + 1.0, 0xcfc6b2, { seg: 18, skin: SKIN.concrete, rough: 0.85 });
    }
    k.box(w + 0.5, 0.75, d + 2.2, 0, 4.8, 0.55, 0xc9c0ac, { skin: SKIN.concrete });
    const s = new T.Shape();
    s.moveTo(-w / 2 - 0.4, 0);
    s.lineTo(w / 2 + 0.4, 0);
    s.lineTo(0, 1.9);
    s.lineTo(-w / 2 - 0.4, 0);
    k.add(new T.ExtrudeGeometry(s, { depth: d + 2.4, bevelEnabled: false }), 0, 5.55, -d / 2 - 0.6, 0xbfb6a2, { skin: SKIN.concrete });
    k.panel(8.4, 0.62, 0, 5.16, d / 2 + 1.67, 0xffffff, { mat: 'sign', uvs, rough: 0.8 });
    // Who it's about, going by the evidence.
    k.at(0, 5.75, d / 2 + 1.85, 0, () => {
      k.ball(0.38, 0, 0.62, 0, 0xd8d0bc, { seg: 16, skin: SKIN.concrete });
      k.ball(0.62, 0, 0.0, 0, 0xd8d0bc, { s: [1.1, 0.7, 0.4], skin: SKIN.concrete });
    });
    door(k, 0, d / 2 + 0.03, 0x4e3a2a, { h: 3.2, w: 1.9, lamp: false });
    for (const x of [-3.4, 3.4]) {
      k.panel(1.5, 3.6, x, 2.45, d / 2 + 0.55, 0xffffff, { mat: 'sign', uvs: banner, rough: 0.9 });
      k.bar([x - 0.85, 4.28, d / 2 + 0.55], [x + 0.85, 4.28, d / 2 + 0.55], 0.03, C.brass, { metal: 0.8 });
      k.cyl(0.07, 0.10, x, 0.1, d / 2 + 0.9, 0xffc98c, { glow: 6, seg: 8 });
    }
  });
}

/** A statue of the only one of you that kept still for it. */
export function statue(k, uvs) {
  for (let i = 0; i < 3; i++) k.box(2.6 - i * 0.45, 0.28, 2.6 - i * 0.45, 0, -0.15 + i * 0.26, 0, 0xa8a090, { skin: SKIN.concrete });
  k.box(1.3, 1.5, 1.3, 0, 0.62, 0, 0xb4ac9a, { skin: SKIN.concrete, bevel: 0.05 });
  k.panel(1.05, 0.7, 0, 1.38, 0.66, 0xffffff, { mat: 'sign', uvs, rough: 0.35 });
  k.box(1.5, 0.14, 1.5, 0, 2.1, 0, 0xa8a090, { skin: SKIN.concrete });
  // An inspector: coat, hat, clipboard, and a blank where nobody was certain.
  const B = 0x4f7a68, o = { metal: 0.5, rough: 0.5, seg: 14 };
  k.at(0, 2.24, 0, 0, () => {
    for (const s of [-0.16, 0.16]) k.cyl(0.13, 0.95, s, 0, 0, B, { ...o, top: 0.15 });
    k.turn([[0.40, 0.55], [0.36, 0.9], [0.30, 1.35], [0.36, 1.72], [0.30, 1.92], [0.12, 2.0]], 0, 0, 0, B, { ...o, s: [1, 1, 0.72] });
    k.bar([0.36, 1.78, 0], [0.66, 2.35, 0.24], 0.085, B, o);
    k.bar([0.66, 2.35, 0.24], [0.74, 2.95, 0.5], 0.07, B, o);
    k.bar([-0.36, 1.78, 0], [-0.52, 1.28, 0.1], 0.085, B, o);
    k.bar([-0.52, 1.28, 0.1], [-0.18, 1.18, 0.38], 0.07, B, o);
    k.box(0.30, 0.42, 0.03, -0.10, 1.05, 0.44, B, { ...o, rx: -0.5 });
    k.ball(0.23, 0, 2.26, 0.02, B, { ...o, s: [0.9, 1.1, 1] });
    k.cyl(0.36, 0.035, 0, 2.42, 0, B, o);
    k.cyl(0.21, 0.22, 0, 2.44, 0, B, { ...o, top: 0.18 });
  });
  k.at(0.76, 5.3, 0.55, 0.6, () => vane(k, 0, 0, 0, 0.5, B));
}

/** Tells you how long you've been. Ten thousand years, in your case. */
export function meter(k, uvs) {
  k.cyl(0.06, 1.05, 0, -0.1, 0, C.iron, { metal: 0.6, seg: 10 });
  k.box(0.30, 0.42, 0.20, 0, 0.93, 0, C.dkmint, { bevel: 0.05, rough: 0.35, metal: 0.4 });
  k.cyl(0.15, 0.20, 0, 1.35, 0, C.dkmint, { lie: 'z', rough: 0.35, metal: 0.4 });
  k.panel(0.24, 0.12, 0, 1.38, 0.105, 0xffffff, { mat: 'sign', uvs, rough: 0.3 });
  k.box(0.08, 0.012, 0.01, 0, 1.12, 0.102, C.black);
  k.ball(0.028, 0, 1.24, 0.10, 0xd03018, { glow: 5, seg: 8 });
}

export function kiosk(k, uvs) {
  k.cyl(1.15, 0.2, 0, -0.1, 0, STONE, { seg: 8, skin: SKIN.concrete });
  k.cyl(1.0, 2.3, 0, 0, 0, C.dkmint, { seg: 8, ry: Math.PI / 8, metal: 0.2, rough: 0.4 });
  k.box(1.1, 0.85, 0.1, 0, 1.05, 0.9, 0x171a1c);
  k.panel(1.0, 0.75, 0, 1.47, 0.96, PANE, { glow: 4.2 * IN, skin: SKIN.smooth, rough: 0.2 });
  k.box(1.35, 0.06, 0.5, 0, 1.0, 1.05, C.wood);
  k.cyl(1.35, 0.7, 0, 2.28, 0, 0x35596c, { seg: 8, ry: Math.PI / 8, top: 0.12, rough: 0.5, metal: 0.3 });
  k.ball(0.10, 0, 3.05, 0, C.brass, { metal: 0.85, rough: 0.3 });
  k.panel(1.35, 0.30, 0, 2.12, 0.99, 0xffffff, { mat: 'sign', uvs, rough: 0.4 });
  for (let i = 0; i < 5; i++) k.box(0.18, 0.25, 0.02, -0.42 + i * 0.21, 1.03, 1.18, [C.paper, C.red, C.paper, C.yellow, C.paper][i], { rx: -0.3 });
}

// ---------------------------------------------------------------- the fourth lot

/** A trestle table with a cloth on it, a form, and a pen on a chain. */
export function desk(k, uvs) {
  k.box(2.3, 0.06, 0.95, 0, 0.92, 0, 0xe6dfcc, { rough: 0.95, skin: SKIN.rubber });
  for (const z of [-0.47, 0.47]) for (let i = 0; i < 12; i++) k.box(0.196, 0.52 + 0.03 * (i % 2), 0.03, -1.05 + i * 0.192, 0.40, z, 0xe6dfcc, { bevel: 0.01, rx: z * 0.12 * (i % 2 ? 1 : -1), rough: 0.95, skin: SKIN.rubber });
  for (const x of [-0.9, 0.9]) for (const s of [-1, 1]) k.bar([x, -0.05, s * 0.36], [x, 0.9, s * 0.12], 0.035, C.wood);
  k.at(0, 0.985, 0.08, [-Math.PI / 2, 0, 0], () => k.panel(0.62, 0.82, 0, 0, 0.006, 0xffffff, { mat: 'sign', uvs, rough: 0.8 }));
  k.bar([0.46, 0.99, 0.30], [0.62, 1.09, 0.12], 0.012, C.ink);
  k.pipe([[0.62, 1.09, 0.12], [0.75, 0.99, 0.2], [0.88, 1.0, 0.05], [1.0, 1.02, -0.1]], 0.006, C.brass, { metal: 0.8, seg: 5 });
  k.cyl(0.09, 0.14, 0.95, 0.98, -0.2, C.ink, { top: 0.06, seg: 12, rough: 0.15 });
  k.cyl(0.10, 0.20, -0.85, 0.98, -0.15, 0x7a4a34, { top: 0.13, seg: 14 });
  for (let i = 0; i < 7; i++) {
    const a = i * 0.9, x = -0.85 + Math.sin(a) * 0.09, z = -0.15 + Math.cos(a) * 0.09;
    k.bar([-0.85, 1.12, -0.15], [x, 1.42 + 0.05 * (i % 3), z], 0.007, 0x4a6a34, { seg: 4 });
    k.ball(0.05, x, 1.44 + 0.05 * (i % 3), z, [0xd9b04a, 0xb8462f, 0xe8dfc0][i % 3], { seg: 8 });
  }
}

/** Two poles and something to be proud of between them. */
export function banner(k, uvs, w = 7.5, h = 0.95, y = 4.0) {
  for (const s of [-1, 1]) {
    k.cyl(0.07, y + 0.9, s * (w / 2 + 0.15), -0.2, 0, C.wood, { seg: 8, skin: SKIN.woodY });
    k.ball(0.12, s * (w / 2 + 0.15), y + 0.75, 0, C.brass, { metal: 0.8, rough: 0.3 });
  }
  k.panel(w, h, 0, y, 0, 0xffffff, { mat: 'sign', uvs, rough: 0.95 });
  for (const s of [-1, 1]) for (const t of [-1, 1]) k.bar([s * w / 2, y + t * h * 0.46, 0], [s * (w / 2 + 0.15), y + t * h * 0.5, 0], 0.012, C.white, { seg: 4 });
}
