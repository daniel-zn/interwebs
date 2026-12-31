// Reads the packs of models that tools/models makes, and lays every model out the way the shaders want it.
// A corner is 24 bytes: place and material (4 shorts), normal or the way a hair runs (10 bits each), colour and how open
// the spot is (4 bytes), four weights for moving it (4 signed bytes), and its place on the cloth or skin (2 shorts).

import { gunzipSlowly } from './inflate.js';

export const CORNER = 24;
/** Materials. The first eighteen are as old as the bridge; see `material` in shaders.js. */
export const HAIR = 22, FUR = 23;
const HAIR_GRID = 16; // as in pack.py

/** What the old materials look like where a model doesn't say: linear red, green, blue. */
const COLOURS = {
  0: [0.055, 0.055, 0.055], 2: [0.030, 0.026, 0.027], 3: [0.115, 0.098, 0.092], 4: [0.46, 0.425, 0.395], 5: [0.085, 0.050, 0.040],
  7: [0.085, 0.076, 0.078], 11: [0.36, 0.003, 0.009], 12: [0.33, 0.285, 0.24], 13: [0.015, 0.013, 0.0135], 14: [0.20, 0.185, 0.175], 15: [0.50, 0.47, 0.45],
};

const snorm10 = (x) => Math.round(Math.max(-1, Math.min(1, x)) * 511) & 1023;

/** Undoes `planes` in tools/models/pack.py: differences, split into their low and high bytes, column by column. */
function columns(bytes, at, rows, cols, planes, put) {
  for (let c = 0; c < cols; c++) {
    const from = at + c * rows, step = rows * cols;
    let v = 0;
    if (planes === 1) {
      for (let r = 0; r < rows; r++) put(r, c, (v = (v + bytes[from + r]) & 255));
    } else {
      for (let r = 0; r < rows; r++) {
        let z = 0;
        for (let p = 0, k = 1; p < planes; p++, k *= 256) z += bytes[from + r + p * step] * k;
        v += z % 2 ? -(z + 1) / 2 : z / 2;
        if (planes === 3) v = (v << 16) >> 16; // the differences go round the ends of a short
        put(r, c, v);
      }
    }
  }
}

/** Unpacks one level of detail: { data, index, corners, triangles }. */
function level(bytes, l) {
  const n = l.corners, data = new ArrayBuffer(n * CORNER);
  const i16 = new Int16Array(data), i32 = new Int32Array(data), u8 = new Uint8Array(data);
  const index = n > 65535 ? new Uint32Array(l.triangles * 3) : new Uint16Array(l.triangles * 3);
  const [near, turn, flat] = l.steps, top = (v, k) => Math.max(-k, Math.min(k, v));
  columns(bytes, l.place, n, 3, 3, (r, c, v) => { i16[r * 12 + c] = top(v * near, 32767); });
  columns(bytes, l.material, n, 1, 1, (r, c, v) => { i16[r * 12 + 3] = v; });
  columns(bytes, l.normal, n, 3, 3, (r, c, v) => { i32[r * 6 + 2] |= (top(v * turn, 511) & 1023) << (10 * c); });
  columns(bytes, l.colour, n, 4, 1, (r, c, v) => { u8[r * 24 + 12 + c] = v; });
  columns(bytes, l.weight, n, 4, 1, (r, c, v) => { u8[r * 24 + 16 + c] = v; });
  columns(bytes, l.uv, n, 2, 3, (r, c, v) => { i16[r * 12 + 10 + c] = top(v * flat, 32767); });
  columns(bytes, l.index, l.triangles * 3, 1, 4, (r, c, v) => { index[r] = v; });
  return { data, index, corners: n, triangles: l.triangles };
}

/** Hairs: each a few points long, drawn as a ribbon that turns to face you and narrows to nothing. */
function strands(bytes, h, half) {
  const { strands: n, points: k } = h, per = k * 2 - 1, out = [];
  const place = new Int16Array(n * k * 3), look = new Uint8Array(n * 5), weight = new Uint8Array(n * 4);
  // (The roughest step can come out one past the end.)
  const spot = (at) => Math.max(-32767, Math.min(32767, at * HAIR_GRID));
  columns(bytes, h.place, n, k * 3, 3, (r, c, v) => { place[r * k * 3 + c] = v; });
  for (let s = 0; s < n; s++) for (let c = 0; c < 3; c++) {
    // Each is stored as where it starts, which way it sets off, and how that bends; a good deal more roughly than corners.
    const o = s * k * 3 + c;
    let at = place[o], step = 0;
    place[o] = spot(at);
    for (let j = 1; j < k; j++) {
      step += place[o + j * 3];
      at += step;
      place[o + j * 3] = spot(at);
    }
  }
  columns(bytes, h.look, n, 5, 1, (r, c, v) => { look[r * 5 + c] = v; });
  columns(bytes, h.weight, n, 4, 1, (r, c, v) => { weight[r * 4 + c] = v; });
  // Fewer of them, and broader, for further away.
  for (const [skip, wider] of [[1, 1], [3, 1.9], [9, 3.4]]) {
    const m = Math.ceil(n / skip), data = new ArrayBuffer(m * per * CORNER);
    const i16 = new Int16Array(data), i32 = new Int32Array(data), u8 = new Uint8Array(data);
    const index = m * per > 65535 ? new Uint32Array(m * (per - 2) * 3) : new Uint16Array(m * (per - 2) * 3);
    let a = 0, f = 0;
    for (let s = 0; s < n; s += skip) {
      const first = a, p = s * k * 3;
      for (let j = 0; j < k; j++) {
        const from = p + Math.max(0, j - 1) * 3, to = p + Math.min(k - 1, j + 1) * 3;
        const dx = place[to] - place[from], dy = place[to + 1] - place[from + 1], dz = place[to + 2] - place[from + 2], len = Math.hypot(dx, dy, dz) || 1;
        const way = snorm10(dx / len) | (snorm10(dy / len) << 10) | (snorm10(dz / len) << 20);
        const t = j / (k - 1), wide = (look[s * 5 + 4] / 255) * h.widest * wider * (1 - 0.55 * t * t) * 100;
        for (const side of j === k - 1 ? [0] : [-1, 1]) {
          for (let c = 0; c < 3; c++) i16[a * 12 + c] = place[p + j * 3 + c];
          i16[a * 12 + 3] = h.material;
          i32[a * 6 + 2] = way;
          for (let c = 0; c < 4; c++) {
            u8[a * 24 + 12 + c] = look[s * 5 + c];
            u8[a * 24 + 16 + c] = weight[s * 4 + c];
          }
          i16[a * 12 + 10] = Math.round((side * wide / 4) * 32767);
          i16[a * 12 + 11] = Math.round((t / 4) * 32767);
          a++;
        }
      }
      for (let j = 0; j < k - 1; j++) {
        const q = first + j * 2;
        index[f++] = q; index[f++] = q + 1; index[f++] = q + 2;
        if (j < k - 2) { index[f++] = q + 1; index[f++] = q + 3; index[f++] = q + 2; }
      }
    }
    out.push({ data, index, corners: a, triangles: f / 3 });
  }
  return out;
}

/** One buffer of corners and one of triangles from several. `solid` is how much of it is the first of them. */
function together(parts) {
  const corners = parts.reduce((n, p) => n + p.corners, 0), data = new Uint8Array(corners * CORNER);
  const total = parts.reduce((n, p) => n + p.index.length, 0), index = corners > 65535 ? new Uint32Array(total) : new Uint16Array(total);
  let a = 0, f = 0;
  for (const p of parts) {
    data.set(new Uint8Array(p.data.buffer ?? p.data), a * CORNER);
    for (let i = 0; i < p.index.length; i++) index[f + i] = p.index[i] + a;
    a += p.corners;
    f += p.index.length;
  }
  return { data, index, corners, triangles: total / 3, solid: parts[0].index.length };
}

async function gunzip(response) {
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return bytes; // the server or browser has done it already
  if (typeof DecompressionStream === 'undefined') return gunzipSlowly(bytes);
  const out = new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')));
  return new Uint8Array(await out.arrayBuffer());
}

/** Tries something again when it goes wrong, after longer and longer waits: phones lose their connection for a moment. */
export async function stubborn(task, waits = [400, 1500, 4000]) {
  for (let i = 0; ; i++) {
    try {
      return await task(i);
    } catch (e) {
      if (i >= waits.length) throw e;
      await new Promise((ok) => setTimeout(ok, waits[i]));
    }
  }
}

/** Takes a pack apart: name -> { mid, half, levels, hairs, ... }. */
export function unpack(bytes) {
  if (String.fromCharCode(...bytes.subarray(0, 4)) !== 'LMP1') throw new Error('That is not a pack of models.');
  const size = new DataView(bytes.buffer, bytes.byteOffset).getUint32(4, true);
  const head = JSON.parse(new TextDecoder().decode(bytes.subarray(8, 8 + size)));
  const body = bytes.subarray(8 + size), out = {};
  for (const [name, m] of Object.entries(head)) {
    const { levels, hair, ...rest } = m;
    out[name] = { ...rest, levels: levels.map((l) => level(body, l)), hairs: hair ? strands(body, hair, m.half) : [] };
  }
  return out;
}

/** The finest detail and the hair, which come later, put together with what there was to begin with. */
export const finer = (model, fine) => ({ ...model, levels: [...fine.levels, ...model.levels], hairs: fine.hairs });

/** A model's levels of detail, each with its share of the hair. */
export const layers = ({ levels, hairs = [] }) => levels.map((l, i) => (hairs[i] ? together([l, hairs[i]]) : l));

export const loadPack = (url) => stubborn(async (again) => {
  // A download that broke off may have been kept that way.
  const r = await fetch(url, again ? { cache: 'reload' } : {});
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return unpack(await gunzip(r));
});

/** A model made in code (place, normal, material: seven floats a corner) in the same form. */
export function fromFloats({ vertices, indices }) {
  const n = vertices.length / 7, data = new ArrayBuffer(n * CORNER), i16 = new Int16Array(data), i32 = new Int32Array(data), u8 = new Uint8Array(data);
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (let i = 0; i < vertices.length; i += 7) for (let c = 0; c < 3; c++) {
    lo[c] = Math.min(lo[c], vertices[i + c]);
    hi[c] = Math.max(hi[c], vertices[i + c]);
  }
  const mid = lo.map((v, c) => (v + hi[c]) / 2), half = Math.max(...hi.map((v, c) => v - lo[c])) * 0.50005 || 1;
  for (let i = 0; i < n; i++) {
    const v = i * 7, m = Math.round(vertices[v + 6]);
    for (let c = 0; c < 3; c++) i16[i * 12 + c] = Math.round(((vertices[v + c] - mid[c]) / half) * 32767);
    i16[i * 12 + 3] = m;
    i32[i * 6 + 2] = snorm10(vertices[v + 3]) | (snorm10(vertices[v + 4]) << 10) | (snorm10(vertices[v + 5]) << 20);
    (COLOURS[m] ?? [0.5, 0.5, 0.5]).forEach((k, c) => { u8[i * 24 + 12 + c] = Math.round(Math.sqrt(k) * 255); });
    u8[i * 24 + 15] = 255;
  }
  return { mid, half, levels: [{ data: new Uint8Array(data), index: indices, corners: n, triangles: indices.length / 3 }] };
}

/** What cloth, leather and paper look like close to, as a picture of heights that repeats: twill, grain, linen, fibres. */
export function stuffPixels(size, noise) {
  const out = new Uint8Array(size * size * 4), at = (x, y, c) => noise[(((y % 256) + 256) % 256 * 256 + (((x % 256) + 256) % 256)) * 4 + c] / 255;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = (y * size + x) * 4, u = (x / size) * 256, v = (y / size) * 256;
    const rough = at(Math.floor(u * 2), Math.floor(v * 2), 1), soft = at(Math.floor(u), Math.floor(v), 0);
    // Twill: each thread goes over two and under two, one step along from its neighbour. Forty-eight threads across.
    const n = 48, a = (x / size) * n, b = (y / size) * n, ia = Math.floor(a), ib = Math.floor(b), fa = a - ia - 0.5, fb = b - ib - 0.5;
    const over = (((ia + ib) % 4) + 4) % 4 < 2, k = over ? Math.sqrt(Math.max(0, 1 - 3.4 * fa * fa)) : Math.sqrt(Math.max(0, 1 - 3.4 * fb * fb));
    out[i] = 255 * Math.min(1, k * (over ? 0.62 : 0.45) + 0.38 * rough);
    // Plain linen, uneven.
    const L = 64, p = (x / size) * L + soft * 0.5, q = (y / size) * L + rough * 0.4, ip = Math.floor(p), iq = Math.floor(q);
    const up = (ip + iq) % 2 === 0, w = up ? p - ip - 0.5 : q - iq - 0.5;
    out[i + 2] = 255 * Math.min(1, Math.sqrt(Math.max(0, 1 - 3.6 * w * w)) * (up ? 0.75 : 0.6) + 0.2 * rough);
    out[i + 3] = 255 * rough;
  }
  // Grain: the lines between scattered points.
  const cells = 40, pts = [];
  for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) {
    const h = Math.sin(i * 127.1 + j * 311.7) * 43758.5453, g = Math.sin(i * 269.5 + j * 183.3) * 43758.5453;
    pts.push([h - Math.floor(h), g - Math.floor(g)]);
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const a = (x / size) * cells, b = (y / size) * cells, ia = Math.floor(a), ib = Math.floor(b);
    let d1 = 9, d2 = 9;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const q = pts[((ib + j + cells) % cells) * cells + ((ia + i + cells) % cells)];
      const d = Math.hypot(ia + i + q[0] - a, ib + j + q[1] - b);
      if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
    }
    out[(y * size + x) * 4 + 1] = 255 * Math.min(1, (d2 - d1) * 2.4) ** 0.6;
  }
  return out;
}
