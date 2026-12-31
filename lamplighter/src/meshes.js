// What is made when the page loads: the arched bay and its overgrowth, the lilies, noise, and a few shapes of light.
// Everything else is a model, made by tools/models and read by models.js.
import { BAY } from './world.js';
import { clamp, cross, lerp, norm, rng, sub } from './math.js';

// ---------------------------------------------------------------- the bay
const halfOpening = (y) => {
  if (y >= -BAY.crown) return 0;
  if (y <= -BAY.spring) return BAY.opening;
  return BAY.opening * (1 - ((y + BAY.spring) / (BAY.spring - BAY.crown)) ** BAY.power) ** (1 / BAY.power);
};

/** Points down one side of the opening, from the crown to the foot: { y, w, slope normal }. */
function archProfile(curveRows, pierRows, depth = BAY.depth, even = false) {
  const rows = [];
  const rise = BAY.spring - BAY.crown;
  for (let i = 0; i <= curveRows; i++) {
    const a = (i / curveRows) * Math.PI * 0.5;
    const w = BAY.opening * Math.sin(a) ** (2 / BAY.power);
    const y = -BAY.spring + rise * Math.cos(a) ** (2 / BAY.power);
    rows.push({ y, w: i ? w : 0 });
  }
  for (let i = 1; i <= pierRows; i++) {
    const k = i / pierRows;
    rows.push({ y: -BAY.spring - (depth - BAY.spring) * (even ? k : 0.35 * k + 0.65 * k * k), w: BAY.opening });
  }
  rows.forEach((r, i) => {
    const a = rows[Math.max(0, i - 1)], b = rows[Math.min(rows.length - 1, i + 1)];
    // Tangent runs down the curve; the normal points into the opening.
    const tw = b.w - a.w, ty = b.y - a.y, l = Math.hypot(tw, ty) || 1;
    r.nz = i === 0 ? 0 : ty / l; // towards the middle of the opening
    r.ny = i === 0 ? -1 : -tw / l;
  });
  return rows;
}

/** Interleaved position + normal, with indices. */
export function bayMesh({ cols, curveRows, pierRows, topCols, topRows, depth = BAY.depth, even = false }) {
  const v = [], idx = [];
  const H = BAY.width / 2, L = BAY.length;
  const grid = (nu, nv, fn, flip) => {
    const base = v.length / 6;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) v.push(...fn(i / nu, j / nv, i, j));
    for (let j = 0; j < nv; j++) {
      for (let i = 0; i < nu; i++) {
        const a = base + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
        if (flip) idx.push(a, c, b, b, c, d);
        else idx.push(a, b, c, b, d, c);
      }
    }
  };
  const rows = archProfile(curveRows, pierRows, depth, even);
  for (const side of [1, -1]) {
    // Band above the arch.
    grid(cols * 2, 2, (u, t) => [side * H, -BAY.crown * t, u * L, side, 0, 0], side > 0);
    // Half a pier on each side of the opening.
    for (const half of [0, 1]) {
      grid(cols, rows.length - 1, (u, _, i, j) => {
        const edge = L / 2 - rows[j].w;
        const z = half ? L - (1 - i / cols) * edge : (i / cols) * edge;
        return [side * H, rows[j].y, z, side, 0, 0];
      }, side > 0);
    }
  }
  // Inside of the arch, down both legs.
  for (const half of [1, -1]) {
    grid(3, rows.length - 1, (u, _, i, j) => {
      const r = rows[j];
      return [(u * 2 - 1) * H, r.y, L / 2 + half * r.w, 0, r.ny, half * r.nz];
    }, half > 0);
  }
  // The deck.
  grid(topCols, topRows, (u, t) => [(u * 2 - 1) * H, 0, t * L, 0, 1, 0], true);
  // End faces, only seen where a bridge stops.
  for (const end of [0, 1]) {
    grid(3, pierRows + 2, (u, t) => [(u * 2 - 1) * H, -depth * (even ? t : t * t), end * L, 0, 0, end ? 1 : -1], end === 0);
  }
  return { vertices: new Float32Array(v), indices: new Uint16Array(idx) };
}

/**
 * Grass blades growing out of a bay: along the edges that make its outline, and over its faces.
 * Per vertex: root xyz, direction xyz, (side, height along blade, blade height, random).
 */
export function furMesh({ edge, face, top, height, width, seed, maxDepth, even = false }) {
  const rand = rng(seed);
  const H = BAY.width / 2, L = BAY.length;
  const out = [];
  const blade = (p, d, k = 1, wide = 1) => {
    const h = height * (0.45 + rand() * 0.9) * k, r = rand();
    const n = norm([d[0] + (rand() - 0.5) * 0.9, d[1] + (rand() - 0.5) * 0.7, d[2] + (rand() - 0.5) * 0.9]);
    const w = width * (0.7 + rand() * 0.6) * wide;
    for (const [s, t] of [[-w, 0], [w, 0], [0, 1]]) out.push(...p, ...n, s, t, h, r);
  };
  // Lengths of outline to spread edge blades over.
  const rows = archProfile(24, 0);
  const lens = [0];
  for (let i = 1; i < rows.length; i++) lens.push(lens[i - 1] + Math.hypot(rows[i].w - rows[i - 1].w, rows[i].y - rows[i - 1].y));
  const curveLen = lens[lens.length - 1], legLen = maxDepth - BAY.spring;
  const alongArch = (d) => {
    if (d >= curveLen) return { y: -BAY.spring - (d - curveLen), w: BAY.opening, ny: 0, nz: -1 };
    let i = 1;
    while (lens[i] < d) i++;
    const k = (d - lens[i - 1]) / (lens[i] - lens[i - 1]), a = rows[i - 1], b = rows[i];
    return { y: lerp(a.y, b.y, k), w: lerp(a.w, b.w, k), ny: lerp(a.ny, b.ny, k), nz: lerp(a.nz, b.nz, k) };
  };
  for (let i = 0; i < edge * L * 2; i++) {
    // Top edges, spilling out and up.
    const side = rand() < 0.5 ? -1 : 1;
    blade([side * (H - rand() * 0.35), 0, rand() * L], [side * 0.55, 0.75, 0], 0.85);
  }
  for (let i = 0; i < edge * (curveLen * 2 + legLen) * 2; i++) {
    // Arch edges. Growth thins out down the legs.
    const side = rand() < 0.5 ? -1 : 1, half = rand() < 0.5 ? -1 : 1;
    const d = rand() < (even ? 0.25 : 0.62) ? rand() * curveLen : curveLen + rand() ** (even ? 1 : 1.5) * legLen;
    const r = alongArch(d);
    blade([side * (rand() < 0.5 ? H - rand() ** 2 * 1.2 : rand() * H), r.y, L / 2 + half * r.w], [side * 0.3, r.ny * 0.8 - 0.25, half * r.nz * 0.8]);
  }
  for (let i = 0; i < face * 2; i++) {
    const side = rand() < 0.5 ? -1 : 1;
    const y = -(rand() ** (even ? 1 : 1.6)) * maxDepth;
    const free = L / 2 - halfOpening(y);
    let z = rand() * free;
    if (rand() < 0.5) z = L - z;
    blade([side * H, y, z], [side * 0.6, -0.75 + rand() * 0.5, 0], 0.55, 2.2);
  }
  for (let i = 0; i < top; i++) blade([(rand() * 2 - 1) * H, 0, rand() * L], [0, 1, 0], 0.95);
  return { vertices: new Float32Array(out), count: out.length / 10 };
}

// ---------------------------------------------------------------- tubes and sheets
/** Position, normal, material (see `material` in shaders.js), for things too plain to be worth a file. */
export class Model {
  constructor() {
    this.v = [];
    this.i = [];
  }

  /** Round tube through points. */
  tube(points, radius, segments, mat) {
    const base = this.v.length / 7;
    let side = null;
    points.forEach((p, i) => {
      const t = norm(sub(points[Math.min(i + 1, points.length - 1)], points[Math.max(i - 1, 0)]));
      side = norm(cross(t, side ? cross(side, t) : Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
      const up = cross(side, t);
      const r = typeof radius === 'function' ? radius(i / (points.length - 1)) : radius;
      for (let s = 0; s <= segments; s++) {
        const a = (s / segments) * Math.PI * 2, c = Math.cos(a), n = Math.sin(a);
        const d = [side[0] * c + up[0] * n, side[1] * c + up[1] * n, side[2] * c + up[2] * n];
        this.v.push(p[0] + d[0] * r, p[1] + d[1] * r, p[2] + d[2] * r, ...d, mat);
      }
    });
    const w = segments + 1;
    for (let i = 0; i < points.length - 1; i++) {
      for (let s = 0; s < segments; s++) {
        const a = base + i * w + s;
        this.i.push(a, a + 1, a + w, a + 1, a + w + 1, a + w);
      }
    }
    return this;
  }

  /** A sheet from fn(u, v) => point, with u and v from 0 to 1. Normals follow the shape. mat may be a function of (u, v). */
  sheet(nu, nv, fn, mat) {
    const base = this.v.length / 7, e = 1e-3;
    for (let j = 0; j <= nv; j++) {
      for (let i = 0; i <= nu; i++) {
        const u = i / nu, v = j / nv, p = fn(u, v);
        const du = sub(fn(Math.min(1, u + e), v), fn(Math.max(0, u - e), v)), dv = sub(fn(u, Math.min(1, v + e)), fn(u, Math.max(0, v - e)));
        let n = cross(du, dv);
        if (Math.hypot(...n) < 1e-12) n = [0, 1, 0];
        this.v.push(...p, ...norm(n), typeof mat === 'function' ? mat(u, v) : mat);
      }
    }
    for (let j = 0; j < nv; j++) {
      for (let i = 0; i < nu; i++) {
        const a = base + j * (nu + 1) + i;
        this.i.push(a, a + 1, a + nu + 2, a, a + nu + 2, a + nu + 1);
      }
    }
    return this;
  }

  done() {
    return { vertices: new Float32Array(this.v), indices: new Uint32Array(this.i) };
  }
}

export const arc = (n, fn) => Array.from({ length: n + 1 }, (_, i) => fn(i / n));

/**
 * A red spider lily, Lycoris radiata: a bare stem, six florets around its top, each with six narrow petals that curl right
 * back and crinkle at the edges, six long stamens and a style that sweep out and up. Position, normal, (along 0..1, kind).
 */
export function flowerMesh(fine = true) {
  const v = [], up = [0, 1, 0];
  const put = (p, n, along, kind) => v.push(...p, ...n, along, kind);
  /** Rows of points with normals, joined up. */
  const skin = (rows, kind, closed) => {
    for (let i = 1; i < rows.length; i++) {
      const a = rows[i - 1], b = rows[i], m = a.p.length;
      for (let k = 0; k < (closed ? m : m - 1); k++) {
        const l = (k + 1) % m;
        for (const [r, q] of [[a, k], [b, k], [b, l], [a, k], [b, l], [a, l]]) put(r.p[q], r.n[q], r.t, kind);
      }
    }
  };
  const add3 = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
  /** A round stalk along some points. */
  const stalk = (pts, radius, sides, kind) => skin(pts.map((p, i) => {
    const d = norm(sub(pts[Math.min(pts.length - 1, i + 1)], pts[Math.max(0, i - 1)]));
    const x = norm(cross(d, Math.abs(d[1]) > 0.8 ? [1, 0, 0] : up)), y = cross(d, x), t = i / (pts.length - 1);
    const n = Array.from({ length: sides }, (_, k) => {
      const a = (k / sides) * Math.PI * 2;
      return add3(x.map((q) => q * Math.cos(a)), y, Math.sin(a));
    });
    return { p: n.map((q) => add3(p, q, radius(t))), n, t };
  }), kind, true);
  const line = (n, fn) => Array.from({ length: n + 1 }, (_, i) => fn(i / n));
  stalk(line(fine ? 8 : 2, (t) => [0, t * 0.985, 0]), (t) => 0.0125 - 0.0035 * t, fine ? 9 : 3, 0);
  if (fine) stalk(line(3, (t) => [0, 0.968 + 0.03 * t, 0]), (t) => [0.009, 0.017, 0.016, 0.004][Math.round(t * 3)], 9, 0);
  const steps = fine ? 9 : 4, florets = 6;
  for (let f = 0; f < florets; f++) {
    const az = (f / florets) * Math.PI * 2 + 0.22 * Math.sin(f * 5.1), el = 0.28 + 0.16 * Math.sin(f * 2.7 + 1);
    const axis = [Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)];
    const x = norm(cross(axis, up)), y = cross(x, axis), from = add3([0, 0.985, 0], axis, 0.046);
    if (fine) stalk(line(4, (t) => add3([0, 0.985, 0], axis, 0.05 * t)), (t) => 0.0036 + 0.0035 * Math.max(0, 1 - Math.abs(t - 0.7) * 4), 7, 0);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + 0.3 * f + 0.1 * Math.sin(k * 7 + f * 3), outward = add3(x.map((q) => q * Math.cos(a)), y, Math.sin(a)), side = cross(axis, outward);
      const long = 0.150 + 0.018 * Math.sin(k * 3.3 + f), turn = 3.5 + 0.7 * Math.sin(k * 2.1 + f * 1.7), rows = [];
      let r = 0.004, h = 0;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps, th = 0.16 + turn * t ** 1.35;
        const d = add3(outward.map((q) => q * Math.sin(th)), axis, Math.cos(th)), n = add3(outward.map((q) => -q * Math.cos(th)), axis, Math.sin(th));
        const w = 0.0105 * Math.sin(Math.PI * (0.12 + 0.86 * t)) ** 0.75, mid = add3(add3(from, outward, r), axis, h);
        const across = fine ? [-1, -0.5, 0, 0.5, 1] : [-1, 1];
        // The edges ruffle; the middle is a shallow gutter.
        rows.push({
          t,
          p: across.map((u) => add3(add3(mid, side, u * w), n, u * u * (0.0035 + 0.0045 * Math.sin(t * 25 + k * 2 + (u > 0 ? 1.4 : 0)) * Math.min(1, t * 3)))),
          n: across.map((u) => norm(add3(n, side, -u * (0.55 + 0.5 * Math.sin(t * 25 + k * 2 + (u > 0 ? 1.4 : 0)))))),
        });
        r += (d[0] * outward[0] + d[1] * outward[1] + d[2] * outward[2]) * (long / steps);
        h += (d[0] * axis[0] + d[1] * axis[1] + d[2] * axis[2]) * (long / steps);
      }
      skin(rows, 1, false);
    }
    for (let k = 0; k < 7; k += fine ? 1 : 1.5) {
      const a = (k / 7) * Math.PI * 2 + f, splay = k === 6 ? 0.06 : 0.20, long = (k === 6 ? 0.29 : 0.23 + 0.02 * Math.sin(k * 4 + f)), n = fine ? 7 : 3;
      let d = norm(add3(add3(axis, x, splay * Math.cos(a)), y, splay * Math.sin(a) - 0.22)), p = from;
      const pts = [p];
      for (let i = 0; i < n; i++) {
        p = add3(p, d, long / n);
        pts.push(p);
        d = norm(add3(d, up, 1.15 / n * (0.4 + (1.2 * i) / n)));
      }
      stalk(pts, (t) => 0.00125 - 0.0005 * t, 3, 2);
      if (fine && k < 6) {
        // An anther, lying across the end.
        const lie = norm(cross(d, [Math.sin(a), 0.2, Math.cos(a)]));
        stalk(line(3, (t) => add3(p, lie, (t - 0.5) * 0.0155)), (t) => 0.0025 * Math.sin(Math.PI * (0.1 + 0.8 * t)), 4, 3);
      }
    }
  }
  return { vertices: new Float32Array(v), count: v.length / 8 };
}

// ---------------------------------------------------------------- noise
/** Tiling noise: r fbm, g finer fbm, b white, a ridged. */
export function noisePixels(size, seed) {
  const rand = rng(seed);
  const layer = (cells) => {
    const g = Float32Array.from({ length: cells * cells }, rand);
    return (x, y) => {
      const u = (x / size) * cells, v = (y / size) * cells;
      const i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j;
      const su = fu * fu * (3 - 2 * fu), sv = fv * fv * (3 - 2 * fv);
      const at = (a, b) => g[(a % cells) + (b % cells) * cells];
      return lerp(lerp(at(i, j), at(i + 1, j), su), lerp(at(i, j + 1), at(i + 1, j + 1), su), sv);
    };
  };
  const coarse = [4, 8, 16, 32, 64].map(layer), fine = [16, 32, 64, 128].map(layer), ridge = [6, 12, 24, 48].map(layer);
  const sum = (ls, x, y, f = (n) => n) => {
    let a = 0.5, t = 0, w = 0;
    for (const l of ls) {
      t += f(l(x, y)) * a;
      w += a;
      a *= 0.5;
    }
    return t / w;
  };
  const out = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const o = (x + y * size) * 4;
      out[o] = 255 * clamp((sum(coarse, x, y) - 0.5) * 1.7 + 0.5);
      out[o + 1] = 255 * clamp((sum(fine, x, y) - 0.5) * 1.7 + 0.5);
      out[o + 2] = 255 * rand();
      out[o + 3] = 255 * clamp(sum(ridge, x, y, (n) => 1 - Math.abs(n * 2 - 1)));
    }
  }
  return out;
}
