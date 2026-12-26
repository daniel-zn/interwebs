// All geometry, made at load time: the arched bay and its overgrowth, lamps and lanterns,
// and the people and the hand (sculpted as distance fields, then meshed).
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

// ---------------------------------------------------------------- lathes and tubes
// Object meshes carry position, normal, material: 0 iron, 1 glowing glass, 2 cloth, 3 glove, 4 linen and
// china, 5 wood, 6 the painter's canvas, 7 hide, 8 blue eyes, 9 mirror, 10 what is behind the door,
// 11 red, 12 pale fur, 13 feathers, 14 stone, 15 scales.
export class Model {
  constructor() {
    this.v = [];
    this.i = [];
  }

  /** Surface of revolution around Y from [radius, y] pairs. */
  lathe(profile, segments, mat, at = [0, 0, 0], phase = 0) {
    for (let k = 0; k < profile.length - 1; k++) {
      const [r0, y0] = profile[k], [r1, y1] = profile[k + 1];
      const l = Math.hypot(r1 - r0, y1 - y0) || 1;
      const nr = (y0 - y1) / l, ny = (r1 - r0) / l;
      const base = this.v.length / 7;
      for (let s = 0; s <= segments; s++) {
        const a = (s / segments) * Math.PI * 2 + phase, c = Math.cos(a), n = Math.sin(a);
        this.v.push(at[0] + c * r0, at[1] + y0, at[2] + n * r0, c * nr, ny, n * nr, mat);
        this.v.push(at[0] + c * r1, at[1] + y1, at[2] + n * r1, c * nr, ny, n * nr, mat);
      }
      for (let s = 0; s < segments; s++) {
        const a = base + s * 2;
        this.i.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    return this;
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

  /** A box by its centre and size, optionally turned (about Y, then tipped about its own X). */
  box(at, size, mat, yaw = 0, tip = 0) {
    const [cy, sy, ct, st] = [Math.cos(yaw), Math.sin(yaw), Math.cos(tip), Math.sin(tip)];
    const turn = ([x, y, z]) => {
      const y1 = y * ct - z * st, z1 = y * st + z * ct;
      return [x * cy + z1 * sy, y1, -x * sy + z1 * cy];
    };
    for (let k = 0; k < 3; k++) {
      for (const d of [-1, 1]) {
        const base = this.v.length / 7, n = [0, 0, 0];
        n[k] = d;
        const N = turn(n);
        for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
          const q = [0, 0, 0];
          q[k] = (d * size[k]) / 2;
          q[(k + 1) % 3] = (a * size[(k + 1) % 3]) / 2;
          q[(k + 2) % 3] = (b * size[(k + 2) % 3]) / 2;
          const p = turn(q);
          this.v.push(at[0] + p[0], at[1] + p[1], at[2] + p[2], ...N, mat);
        }
        this.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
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

  /** A body along Z from rings [z, y, rx, ry], smoothly joined. */
  loft(rings, segments, rows, mat) {
    const at = (t) => {
      const x = clamp(t) * (rings.length - 1), i = Math.min(rings.length - 2, Math.floor(x)), k = x - i;
      const [a, b, c, d] = [rings[Math.max(0, i - 1)], rings[i], rings[i + 1], rings[Math.min(rings.length - 1, i + 2)]];
      return b.map((_, q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * k + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * k * k + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * k ** 3));
    };
    return this.sheet(segments, rows, (u, v) => {
      const [z, y, rx, ry] = at(v), a = -u * Math.PI * 2;
      return [Math.cos(a) * Math.max(rx, 1e-3), y + Math.sin(a) * Math.max(ry, 1e-3), z];
    }, mat);
  }

  /** Little spikes standing out of what is already there: fur, feathers, grass. pick(p, n, mat) => length, or 0 for none. */
  tufts(count, width, rand, pick, lean = [0, -0.4, 0]) {
    const n = this.v.length / 7;
    for (let k = 0; k < count; k++) {
      const o = Math.floor(rand() * n) * 7, p = this.v.slice(o, o + 3), d = this.v.slice(o + 3, o + 6), mat = this.v[o + 6];
      const l = pick(p, d, mat, rand);
      if (!l) continue;
      const dir = norm([d[0] + lean[0] + (rand() - 0.5) * 0.7, d[1] + lean[1] + (rand() - 0.5) * 0.7, d[2] + lean[2] + (rand() - 0.5) * 0.7]);
      const side = norm(cross(dir, [rand() - 0.5, rand() - 0.5, rand() - 0.5]));
      const base = this.v.length / 7, w = width * (0.6 + rand() * 0.8), h = l * (0.5 + rand());
      for (const [a, b] of [[-w, 0], [w, 0], [0, h]]) {
        this.v.push(p[0] + side[0] * a + dir[0] * b, p[1] + side[1] * a + dir[1] * b, p[2] + side[2] * a + dir[2] * b, ...d, mat);
      }
      this.i.push(base, base + 1, base + 2);
    }
    return this;
  }

  add(mesh, scale = 1, at = [0, 0, 0]) {
    const base = this.v.length / 7;
    for (let k = 0; k < mesh.v.length; k += 7) {
      this.v.push(mesh.v[k] * scale + at[0], mesh.v[k + 1] * scale + at[1], mesh.v[k + 2] * scale + at[2], ...mesh.v.slice(k + 3, k + 7));
    }
    for (const i of mesh.i) this.i.push(i + base);
    return this;
  }

  done() {
    return { vertices: new Float32Array(this.v), indices: new Uint32Array(this.i) };
  }
}

export const arc = (n, fn) => Array.from({ length: n + 1 }, (_, i) => fn(i / n));

/** A storm lantern hanging from its handle at the origin. Flame at y = -0.185. */
export function lanternModel(fine = true) {
  const m = new Model(), seg = fine ? 28 : 10;
  // The handle: a hoop whose ends run down to the shoulders of the cap.
  const hoop = arc(fine ? 22 : 8, (t) => {
    const a = Math.PI * t;
    return [Math.cos(a) * 0.056, -0.085 + Math.sin(a) * 0.085, 0];
  });
  m.tube([[0.051, -0.114, 0], [0.0545, -0.1, 0], ...hoop, [-0.0545, -0.1, 0], [-0.051, -0.114, 0]], 0.0032, fine ? 8 : 4, 0);
  // Cap, vent and collar.
  m.lathe([[0.0, -0.076], [0.016, -0.077], [0.02, -0.083], [0.013, -0.09], [0.017, -0.095], [0.046, -0.11], [0.061, -0.121], [0.062, -0.127], [0.048, -0.128]], seg, 0);
  // Glass, slightly bellied.
  m.lathe([[0.04, -0.128], [0.047, -0.15], [0.0495, -0.18], [0.047, -0.212], [0.041, -0.232]], seg, 1);
  m.lathe([[0.041, -0.23], [0.052, -0.232], [0.06, -0.24], [0.06, -0.262], [0.066, -0.268], [0.066, -0.276], [0.0, -0.277]], seg, 0);
  // Cage.
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + 0.6, c = Math.cos(a), s = Math.sin(a);
    m.tube(arc(6, (t) => {
      const r = 0.05 + 0.007 * Math.sin(t * Math.PI);
      return [c * r, -0.122 - t * 0.118, s * r];
    }), 0.0026, fine ? 6 : 3, 0);
  }
  if (fine) {
    m.tube(arc(28, (t) => [Math.cos(t * 6.2832) * 0.0565, -0.18, Math.sin(t * 6.2832) * 0.0565]), 0.0022, 6, 0);
    // Knobs where the handle meets the cap.
    for (const s of [-1, 1]) m.lathe([[0, 0.007], [0.006, 0.004], [0.0075, 0], [0.006, -0.004], [0, -0.007]], 10, 0, [s * 0.051, -0.113, 0]);
  }
  return m;
}

/** A shepherd's crook with a lantern on it, 2.9 m tall, leaning along +Z. */
export function lampModel() {
  const m = new Model();
  m.lathe([[0, 0.34], [0.05, 0.34], [0.062, 0.3], [0.05, 0.27], [0.075, 0.2], [0.11, 0.1], [0.13, 0.08], [0.13, -0.3]], 10, 0);
  const pts = [[0, 0.3, 0], [0, 1.2, 0], [0, 2.1, 0], [0, 2.5, 0.005]];
  for (let i = 1; i <= 18; i++) {
    const a = Math.PI - (i / 18) * Math.PI * 1.02;
    pts.push([0, 2.55 + Math.sin(a) * 0.36, 0.31 + Math.cos(a) * 0.31]);
  }
  m.tube(pts, (t) => 0.034 - 0.018 * t, 8, 0);
  m.lathe([[0.034, 1.32], [0.056, 1.3], [0.056, 1.24], [0.034, 1.22]], 10, 0);
  return m;
}
/** Where the lantern hangs from the crook. */
export const LAMP_HOOK = [0, 2.56, 0.62];

// ---------------------------------------------------------------- sculpting
/** Naive surface nets over a distance function. */
export function surfaceNets(sdf, lo, hi, cell, matOf) {
  const n = [0, 1, 2].map((k) => Math.ceil((hi[k] - lo[k]) / cell) + 1);
  const [nx, ny, nz] = n;
  const field = new Float32Array(nx * ny * nz);
  let q = 0;
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) field[q++] = sdf(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell);
  const at = (i, j, k) => i + nx * (j + ny * k);
  const ids = new Int32Array(field.length).fill(-1);
  const m = new Model();
  const e = cell * 0.5;
  for (let k = 0; k < nz - 1; k++) {
    for (let j = 0; j < ny - 1; j++) {
      for (let i = 0; i < nx - 1; i++) {
        let cx = 0, cy = 0, cz = 0, count = 0, mask = 0;
        for (let c = 0; c < 8; c++) if (field[at(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))] < 0) mask |= 1 << c;
        if (mask === 0 || mask === 255) continue;
        for (let a = 0; a < 8; a++) {
          for (const bit of [1, 2, 4]) {
            const b = a | bit;
            if (b === a || ((mask >> a) & 1) === ((mask >> b) & 1)) continue;
            const fa = field[at(i + (a & 1), j + ((a >> 1) & 1), k + (a >> 2))];
            const fb = field[at(i + (b & 1), j + ((b >> 1) & 1), k + (b >> 2))];
            const t = fa / (fa - fb);
            cx += (a & 1) + (bit === 1 ? t : 0);
            cy += ((a >> 1) & 1) + (bit === 2 ? t : 0);
            cz += (a >> 2) + (bit === 4 ? t : 0);
            count++;
          }
        }
        const p = [lo[0] + (i + cx / count) * cell, lo[1] + (j + cy / count) * cell, lo[2] + (k + cz / count) * cell];
        const g = norm([
          sdf(p[0] + e, p[1], p[2]) - sdf(p[0] - e, p[1], p[2]),
          sdf(p[0], p[1] + e, p[2]) - sdf(p[0], p[1] - e, p[2]),
          sdf(p[0], p[1], p[2] + e) - sdf(p[0], p[1], p[2] - e),
        ]);
        ids[at(i, j, k)] = m.v.length / 7;
        m.v.push(...p, ...g, matOf(p));
      }
    }
  }
  const step = [1, nx, nx * ny];
  for (let k = 1; k < nz - 1; k++) {
    for (let j = 1; j < ny - 1; j++) {
      for (let i = 1; i < nx - 1; i++) {
        const o = at(i, j, k);
        for (let a = 0; a < 3; a++) {
          const s0 = field[o] < 0, s1 = field[o + step[a]] < 0;
          if (s0 === s1) continue;
          const u = step[(a + 1) % 3], v = step[(a + 2) % 3];
          const c = [ids[o], ids[o - u], ids[o - u - v], ids[o - v]];
          if (s0) m.i.push(c[0], c[1], c[2], c[0], c[2], c[3]);
          else m.i.push(c[0], c[2], c[1], c[0], c[3], c[2]);
        }
      }
    }
  }
  return m;
}

export const smin = (a, b, k) => {
  const h = clamp(0.5 + (0.5 * (b - a)) / k);
  return b + (a - b) * h - k * h * (1 - h);
};
/** Capsule with a different radius at each end. */
export const cone = (x, y, z, a, b, ra, rb) => {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2];
  const px = x - a[0], py = y - a[1], pz = z - a[2];
  const h = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz));
  return Math.hypot(px - bx * h, py - by * h, pz - bz * h) - (ra + (rb - ra) * h);
};
const disc = (x, y, z, cy, r, h, round = 0.008) => {
  const dr = Math.hypot(x, z) - r + round, dy = Math.abs(y - cy) - h + round;
  return Math.min(Math.max(dr, dy), 0) + Math.hypot(Math.max(dr, 0), Math.max(dy, 0)) - round;
};

function hatField(x, y, z) {
  // Brim dips front and back and curls up at the sides.
  const brim = disc(x * 1.08, y - x * x * 0.9 + z * z * 0.35, z * 0.92, 0, 0.168, 0.012, 0.01);
  const k = clamp(y / 0.17);
  const crown = disc(x, y, z, 0.085, 0.098 + 0.012 * k * k, 0.088, 0.012);
  return smin(brim, crown, 0.02);
}

/** A person in a long coat and a top hat, facing +Z, feet at the origin. */
export function figureModel(carrying, cell) {
  const field = (x, y, z) => {
    const ax = Math.abs(x);
    // Coat: narrow at the shoulders, flared at the hem.
    const t = clamp((y - 0.34) / 1.06);
    const rx = lerp(0.235, 0.165, t ** 0.7), rz = lerp(0.205, 0.105, t ** 0.6);
    const folds = 0.012 * (1 - t) * Math.sin(Math.atan2(z, x) * 9);
    let d = Math.max((Math.hypot(x / rx, (z + 0.02 * (1 - t)) / rz) - 1) * Math.min(rx, rz) + folds, 0.34 - y, y - 1.4);
    d = smin(d, cone(ax, y, z, [0.04, 1.405, -0.01], [0.178, 1.37, -0.01], 0.078, 0.07), 0.05);
    // Legs and boots.
    d = Math.min(d, cone(ax, y, z, [0.085, 0.55, 0], [0.085, 0.07, -0.01], 0.075, 0.05));
    d = Math.min(d, cone(ax, y, z, [0.085, 0.05, -0.02], [0.1, 0.04, 0.12], 0.05, 0.04));
    // Collar, head, hat.
    d = smin(d, cone(x, y, z, [0, 1.42, 0], [0, 1.54, 0.01], 0.075, 0.052), 0.04);
    const ruff = Math.max(Math.abs(Math.hypot(x, z * 1.05 - 0.004) - 0.088 - (y - 1.44) * 0.22) - 0.009, 1.42 - y, y - 1.545 + Math.max(0, z) * 0.75);
    d = smin(d, ruff, 0.012);
    d = smin(d, cone(x, y, z, [0, 1.572, 0.026], [0, 1.655, 0.004], 0.066, 0.09), 0.015);
    d = Math.min(d, hatField(x, y - 1.7, z - 0.004));
    // Arms. The right one (at -x) holds the lantern out.
    const hang = (px) => Math.min(
      cone(px, y, z, [0.2, 1.35, -0.01], [0.245, 1.08, -0.03], 0.06, 0.05),
      cone(px, y, z, [0.245, 1.08, -0.03], [0.235, 0.82, 0.03], 0.05, 0.04),
    );
    let arms = hang(x);
    if (carrying) {
      arms = Math.min(arms, cone(x, y, z, [-0.19, 1.36, 0], [-0.225, 1.25, 0.24], 0.062, 0.052), cone(x, y, z, [-0.225, 1.25, 0.24], [-0.19, 1.34, 0.55], 0.052, 0.036));
    } else arms = Math.min(arms, hang(-x));
    return smin(d, arms, 0.03);
  };
  return surfaceNets(field, [-0.36, -0.05, -0.36], [0.36, 1.95, carrying ? 0.66 : 0.36], cell, () => 2);
}
/** Where the carried lantern hangs, in the figure's own space. */
export const FIGURE_HAND = [-0.19, 1.32, 0.58];

export function hatModel(cell) {
  return surfaceNets(hatField, [-0.24, -0.06, -0.24], [0.24, 0.22, 0.24], cell, () => 2);
}

/** Your right hand, closed round the lantern's handle at the origin, looking along -Z, with a coat sleeve. */
export function handModel(cell) {
  const fingers = [-0.031, -0.0105, 0.0105, 0.031];
  const skin = (x, y, z) => {
    // Back of the hand.
    const bx = Math.max(Math.abs(x - 0.001) - 0.03, 0), by = Math.max(Math.abs(y - 0.021 + (z - 0.03) * 0.08) - 0.004, 0), bz = Math.max(Math.abs(z - 0.032) - 0.036, 0);
    let d = Math.hypot(bx, by, bz) - 0.0135;
    for (let i = 0; i < 4; i++) {
      const fx = fingers[i], k = i === 0 || i === 3 ? 0.9 : 1, r = 0.0104 * (i === 3 ? 0.9 : 1);
      let f = cone(x, y, z, [fx, 0.022, -0.008], [fx * 1.02, 0.004, -0.0235 * k], r * 1.12, r * 1.02);
      f = smin(f, cone(x, y, z, [fx * 1.02, 0.004, -0.0235 * k], [fx, -0.0165, -0.011], r * 1.02, r), 0.004);
      f = smin(f, cone(x, y, z, [fx, -0.0165, -0.011], [fx * 0.98, -0.0155, 0.011], r, r * 0.92), 0.004);
      d = smin(d, f, 0.005);
    }
    let thumb = cone(x, y, z, [-0.026, 0.012, 0.06], [-0.045, -0.002, 0.03], 0.017, 0.0135);
    thumb = smin(thumb, cone(x, y, z, [-0.045, -0.002, 0.03], [-0.033, -0.017, -0.002], 0.0135, 0.0115), 0.006);
    thumb = smin(thumb, cone(x, y, z, [-0.033, -0.017, -0.002], [-0.012, -0.0285, -0.006], 0.0115, 0.0095), 0.005);
    d = smin(d, thumb, 0.008);
    return smin(d, cone(x, y, z, [0, 0.014, 0.075], [0.004, 0.006, 0.15], 0.024, 0.027), 0.018);
  };
  const sleeve = (x, y, z) => {
    const h = clamp((z - 0.118) / 0.42);
    const cx = 0.004 + 0.05 * h, cy = 0.006 - 0.05 * h;
    const a = Math.atan2(y - cy, x - cx);
    const r = 0.037 + 0.021 * h + 0.0028 * Math.sin(z * 95 + Math.sin(a * 2) * 2) * h ** 0.5 + 0.0015 * Math.sin(a * 5 + z * 40);
    let d = Math.max(Math.abs(Math.hypot(x - cx, (y - cy) * 1.06) - r) - 0.004, 0.118 - z);
    d = Math.min(d, Math.max(Math.abs(Math.hypot(x - cx, (y - cy) * 1.06) - 0.0425) - 0.0045, 0.116 - z, z - 0.165));
    return d;
  };
  return surfaceNets((x, y, z) => Math.min(skin(x, y, z), sleeve(x, y, z)), [-0.085, -0.14, -0.045], [0.14, 0.08, 0.56], cell, (p) => (sleeve(...p) < skin(...p) ? 2 : 3));
}

// ---------------------------------------------------------------- flowers
/** A red spider lily: bare stem, a ring of curled petals and long whiskers. Position, normal, (petal 0..1, kind). */
export function flowerMesh() {
  const v = [];
  const tri = (a, b, c, n, ka, kb, kc, kind) => v.push(...a, ...n, ka, kind, ...b, ...n, kb, kind, ...c, ...n, kc, kind);
  const ribbon = (fn, width, steps, kind) => {
    let prev = null;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, { p, side, n } = fn(t), w = width(t);
      const l = [p[0] - side[0] * w, p[1] - side[1] * w, p[2] - side[2] * w], r = [p[0] + side[0] * w, p[1] + side[1] * w, p[2] + side[2] * w];
      if (prev) {
        tri(prev.l, prev.r, r, n, prev.t, prev.t, t, kind);
        tri(prev.l, r, l, n, prev.t, t, t, kind);
      }
      prev = { l, r, t };
    }
  };
  for (const a of [0, Math.PI / 2]) {
    ribbon((t) => ({ p: [0, t, 0], side: [Math.cos(a), 0, Math.sin(a)], n: [-Math.sin(a), 0, Math.cos(a)] }), () => 0.006, 2, 0);
  }
  // Follows a direction that turns steadily from upright (0) through level (pi/2) to straight down (pi).
  const curl = (from, turn, power, length, n = 24) => {
    const pts = [[0, 0, from]];
    for (let i = 1; i <= n; i++) {
      const th = from + turn * ((i - 0.5) / n) ** power, [r, y] = pts[i - 1];
      pts.push([r + (Math.sin(th) * length) / n, y + (Math.cos(th) * length) / n, th]);
    }
    return (t) => {
      const x = t * n, i = Math.min(n - 1, Math.floor(x)), k = x - i, p = pts[i], q = pts[i + 1];
      return [lerp(p[0], q[0], k), lerp(p[1], q[1], k), lerp(p[2], q[2], k)];
    };
  };
  const petals = 18;
  for (let k = 0; k < petals; k++) {
    const a = (k / petals) * Math.PI * 2 + (k % 3) * 0.11, c = Math.cos(a), s = Math.sin(a);
    const f = curl(0.55 + (k % 4) * 0.16, 3.5 + (k % 5) * 0.25, 1.35, 0.17 + (k % 3) * 0.02);
    ribbon((t) => {
      const [r, y, th] = f(t), w = Math.sin(t * 15 + k) * 0.003 * t;
      return { p: [c * r - s * w, 1 + y, s * r + c * w], side: [-s, 0, c], n: norm([-c * Math.cos(th), Math.sin(th), -s * Math.cos(th)]) };
    }, (t) => 0.0088 * Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.14)) + 0.0008, 9, 1);
  }
  for (let k = 0; k < 22; k++) {
    const a = (k / 22) * Math.PI * 2 + 0.2, c = Math.cos(a), s = Math.sin(a);
    const f = curl(1.45 + (k % 3) * 0.1, -1.15, 1.2, 0.24 + (k % 4) * 0.018);
    ribbon((t) => {
      const [r, y] = f(t);
      return { p: [c * r, 1 + y, s * r], side: [-s, 0, c], n: [0, 1, 0] };
    }, (t) => (t > 0.96 ? 0.0034 : 0.0009), 7, 2);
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
