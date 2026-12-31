// Shapes that aren't boxes or anything off a lathe: flat things with a curved edge, and things that are all curve.
import * as T from '../vendor/three.js';

const shape = (pos, nor, idx, uv) => {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv ?? new Float32Array(pos.length / 3 * 2), 2));
  g.setIndex(idx);
  return g;
};

/** Points round a closed curve through `through`; anywhere marked with a third number is a corner. */
export function outline(through, step = 8) {
  const n = through.length, all = [];
  for (let i = 0; i < n; i++) {
    const p1 = through[i], p2 = through[(i + 1) % n], p0 = p1[2] ? p1 : through[(i + n - 1) % n], p3 = p2[2] ? p2 : through[(i + 2) % n];
    const steps = p1[2] && p2[2] ? 1 : step;
    for (let k = 0; k < steps; k++) {
      const t = k / steps, t2 = t * t, t3 = t2 * t;
      all.push([0, 1].map((a) => 0.5 * (2 * p1[a] + (p2[a] - p0[a]) * t + (2 * p0[a] - 5 * p1[a] + 4 * p2[a] - p3[a]) * t2 + (3 * p1[a] - p0[a] - 3 * p2[a] + p3[a]) * t3)));
    }
  }
  return all;
}

const faces = (pts) => {
  const n = pts.length;
  let area = 0;
  pts.forEach(([x, z], i) => (area += x * pts[(i + 1) % n][1] - pts[(i + 1) % n][0] * z));
  const way = Math.sign(area), out = pts.map(([x, z], i) => {
    const [a, b] = pts[(i + 1) % n], l = Math.hypot(a - x, b - z) || 1;
    return [way * (b - z) / l, -way * (a - x) / l];
  });
  return { way, out };
};

/** The same curve, `d` further in. */
export function inset(pts, d) {
  const n = pts.length, { out } = faces(pts);
  return pts.map(([x, z], i) => {
    const a = out[(i + n - 1) % n], b = out[i], q = [a[0] + b[0], a[1] + b[1]], l = Math.hypot(...q) || 1, k = d / Math.max(0.35, (q[0] * b[0] + q[1] * b[1]) / l);
    return [x - q[0] / l * k, z - q[1] / l * k];
  });
}

/** A slab with that outline (x, z), standing on y = 0. With `wall` it's only the rim, that thick. */
export function slab(pts, h, { bevel = 0.004, wall = 0, mid = null } = {}) {
  const n = pts.length, pos = [], nor = [], idx = [];
  const at = (p, q) => (pos.push(...p), nor.push(...q), pos.length / 3 - 1);
  const quad = (a, b, c, d, flip) => (flip ? idx.push(a, c, b, a, d, c) : idx.push(a, b, c, a, c, d));
  const side = (line, sign) => {
    const { way, out } = faces(line), tight = inset(line, bevel * sign), f = (way > 0) !== (sign > 0);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, N = out[i], A = out[(i + n - 1) % n], B = out[j];
      const soft = (q) => (N[0] * q[0] + N[1] * q[1] > 0.8 ? ((s) => [sign * (N[0] + q[0]) / s, 0, sign * (N[1] + q[1]) / s])(Math.hypot(N[0] + q[0], N[1] + q[1])) : [sign * N[0], 0, sign * N[1]]);
      const na = soft(A), nb = soft(B), up = [0, 1, 0], dn = [0, -1, 0];
      const row = (y, l, q) => [at([l[i][0], y, l[i][1]], q ?? na), at([l[j][0], y, l[j][1]], q ?? nb)];
      const r = [row(0, tight, dn), row(bevel, line), row(h - bevel, line), row(h, tight, up)];
      for (let k = 0; k < 3; k++) quad(r[k][0], r[k][1], r[k + 1][1], r[k + 1][0], !f);
    }
    return tight;
  };
  const a = side(pts, 1), w = faces(pts).way > 0;
  if (wall) {
    const b = side(inset(pts, wall), -1);
    for (const [y, q, s] of [[h, [0, 1, 0], w], [0, [0, -1, 0], !w]]) for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      quad(at([a[i][0], y, a[i][1]], q), at([a[j][0], y, a[j][1]], q), at([b[j][0], y, b[j][1]], q), at([b[i][0], y, b[i][1]], q), s);
    }
  } else {
    const c = mid ?? [0, 1].map((k) => a.reduce((s, p) => s + p[k], 0) / n);
    for (const [y, q, s] of [[h, [0, 1, 0], w], [0, [0, -1, 0], !w]]) {
      const m = at([c[0], y, c[1]], q), ring = a.map((p) => at([p[0], y, p[1]], q));
      for (let i = 0; i < n; i++) s ? idx.push(m, ring[(i + 1) % n], ring[i]) : idx.push(m, ring[i], ring[(i + 1) % n]);
    }
  }
  return shape(pos, nor, idx);
}

/** The skin of something given only how far you are from it: `f(x, y, z)`, less than nothing inside. One point to every cell the skin goes
 * through, pulled down onto it. `n` is how many cells along the longest side. */
export function skinOf(f, lo, hi, n = 48) {
  const size = [0, 1, 2].map((i) => hi[i] - lo[i]), s = Math.max(...size) / n, N = size.map((v) => Math.ceil(v / s) + 1), [X, Y, Z] = N, v = new Float32Array(X * Y * Z), id = new Int32Array(X * Y * Z).fill(-1), at = (i, j, k) => (k * Y + j) * X + i;
  // Most of the room hasn't got any skin in it, so ask in the middle of every block first, and only go through the ones it could be in.
  const B = 6, reach = B * s * 0.5 * Math.sqrt(3) * 1.7;
  for (let k = 0; k < Z; k += B) for (let j = 0; j < Y; j += B) for (let i = 0; i < X; i += B) {
    const mid = f(lo[0] + (i + B / 2 - 0.5) * s, lo[1] + (j + B / 2 - 0.5) * s, lo[2] + (k + B / 2 - 0.5) * s), far = Math.abs(mid) > reach;
    for (let c = k; c < Math.min(Z, k + B); c++) for (let b = j; b < Math.min(Y, j + B); b++) for (let a = i; a < Math.min(X, i + B); a++) v[at(a, b, c)] = far ? mid : f(lo[0] + a * s, lo[1] + b * s, lo[2] + c * s);
  }
  const pos = [], nor = [], idx = [], e = s * 0.05;
  const lean = (p) => {
    // Four asks, at the corners of a pyramid, are as good as six.
    const [x, y, z] = p, a = f(x + e, y - e, z - e), b = f(x - e, y - e, z + e), c = f(x - e, y + e, z - e), d = f(x + e, y + e, z + e), g = [a - b - c + d, c + d - a - b, b + d - a - c], l = Math.hypot(...g) || 1;
    return [g.map((q) => q / l), l / (4 * e)];
  };
  for (let k = 0; k < Z - 1; k++) for (let j = 0; j < Y - 1; j++) for (let i = 0; i < X - 1; i++) {
    if (Math.abs(v[at(i, j, k)]) > s * 3.5) continue;
    let c = 0, p = [0, 0, 0];
    const q = [];
    for (let b = 0; b < 8; b++) q.push(v[at(i + (b & 1), j + ((b >> 1) & 1), k + (b >> 2))]);
    for (let a = 0; a < 8; a++) for (const d of [1, 2, 4]) {
      if (a & d || (q[a] < 0) === (q[a | d] < 0)) continue;
      const t = q[a] / (q[a] - q[a | d]);
      p = [p[0] + (a & 1) + (d === 1 ? t : 0), p[1] + ((a >> 1) & 1) + (d === 2 ? t : 0), p[2] + (a >> 2) + (d === 4 ? t : 0)];
      c++;
    }
    if (!c) continue;
    p = [lo[0] + (i + p[0] / c) * s, lo[1] + (j + p[1] / c) * s, lo[2] + (k + p[2] / c) * s];
    const [w, l] = lean(p), d = Math.max(-s, Math.min(s, f(...p) / Math.max(l, 0.2)));
    p = p.map((x, a) => x - w[a] * d);
    id[at(i, j, k)] = pos.length / 3;
    pos.push(...p);
    nor.push(...lean(p)[0]);
  }
  const put = (a, b, c, d, flip) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    flip ? idx.push(a, c, b, a, d, c) : idx.push(a, b, c, a, c, d);
  };
  for (let k = 1; k < Z - 1; k++) for (let j = 1; j < Y - 1; j++) for (let i = 1; i < X - 1; i++) {
    const o = v[at(i, j, k)] < 0;
    if (o !== v[at(i + 1, j, k)] < 0) put(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !o);
    if (o !== v[at(i, j + 1, k)] < 0) put(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !o);
    if (o !== v[at(i, j, k + 1)] < 0) put(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !o);
  }
  return shape(pos, nor, idx);
}
