// The layout of the bridges. Everything is a run of identical arched bays, each one a Hermite segment
// (two points and two tangents), so the shaders bend one bay mesh along any curve.
//
// Path coordinates: s runs along the bridge you walk on (metres), t across it (positive to the right).
import { add, clamp, lerp, mad, rng, smooth } from './math.js';

/** One bay in its own units: deck width, bay length, and the shape of the arch opening. */
export const BAY = { width: 7, length: 18, crown: 4.1, spring: 13.6, opening: 6.45, power: 2.35, depth: 170 };

export const PATH_START = -72;
export const PATH_BAYS = 45;
export const PATH_END = PATH_START + PATH_BAYS * BAY.length; // 738
export const HALF_WIDTH = BAY.width / 2;

// ---------------------------------------------------------------- the path
const heading = (s) => 0.37 * smooth(56, 110, s) * Math.sin((s - 56) / 70);
const height = (s) => 0.015 * s + 5.5 * smooth(30, 170, s) * (1 - Math.cos((s - 30) / 115));

// Integrate the heading finely, then keep one point and tangent per bay end.
const pathNodes = (() => {
  const nodes = [];
  const step = 0.25;
  let x = 0, z = 0;
  const at = new Map();
  for (let s = 0; s <= PATH_END + 1e-6; s += step) {
    at.set(Math.round(s * 4), [x, z]);
    const h = heading(s + step / 2);
    x += Math.sin(h) * step;
    z += Math.cos(h) * step;
  }
  for (let i = 0; i <= PATH_BAYS; i++) {
    const s = PATH_START + i * BAY.length;
    const [px, pz] = s <= 0 ? [0, s] : at.get(Math.round(s * 4));
    const h = heading(s), dy = (height(s + 0.5) - height(s - 0.5)) * BAY.length;
    nodes.push({ p: [px, height(s), pz], m: [Math.sin(h) * BAY.length, dy, Math.cos(h) * BAY.length] });
  }
  return nodes;
})();

const hermite = (a, b, u) => {
  const u2 = u * u, u3 = u2 * u;
  const h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
  const d00 = 6 * u2 - 6 * u, d10 = 3 * u2 - 4 * u + 1, d01 = -d00, d11 = 3 * u2 - 2 * u;
  const p = [0, 0, 0], d = [0, 0, 0];
  for (let k = 0; k < 3; k++) {
    p[k] = h00 * a.p[k] + h10 * a.m[k] + h01 * b.p[k] + h11 * b.m[k];
    d[k] = d00 * a.p[k] + d10 * a.m[k] + d01 * b.p[k] + d11 * b.m[k];
  }
  return { p, d };
};

/** Point on a run of nodes at s, with the horizontal unit tangent, right vector and heading. */
export function curveAt(nodes, s0, bayLength, s) {
  const x = (s - s0) / bayLength;
  const i = clamp(Math.floor(x), 0, nodes.length - 2);
  const { p, d } = hermite(nodes[i], nodes[i + 1], x - i);
  const l = Math.hypot(d[0], d[2]);
  const f = [d[0] / l, 0, d[2] / l];
  return { p, forward: f, right: [-f[2], 0, f[0]], slope: d[1] / l, yaw: Math.atan2(f[0], f[2]), speed: l / bayLength };
}
export const pathAt = (s) => curveAt(pathNodes, PATH_START, BAY.length, s);

/** World position on the walking surface. */
export function onPath(s, t = 0, up = 0) {
  const c = pathAt(s);
  return add(mad(c.p, c.right, t), [0, up, 0]);
}

/** Path coordinates of a world point, starting the search near a known s. */
export function project(p, s) {
  let c = pathAt(s);
  for (let i = 0; i < 4; i++) {
    const dx = p[0] - c.p[0], dz = p[2] - c.p[2];
    s += (dx * c.forward[0] + dz * c.forward[2]) / c.speed;
    c = pathAt(s);
  }
  return { s, t: (p[0] - c.p[0]) * c.right[0] + (p[2] - c.p[2]) * c.right[2], c };
}

// Sideways drift of the path at a given z, so the neighbouring bridges can keep it company.
const drift = (() => {
  const samples = [];
  for (let s = PATH_START; s <= PATH_END; s += 6) {
    const { p } = pathAt(s);
    samples.push([p[2], p[0]]);
  }
  return (z) => {
    if (z <= samples[0][0]) return samples[0][1];
    for (let i = 1; i < samples.length; i++) {
      if (z < samples[i][0]) {
        const [z0, x0] = samples[i - 1], [z1, x1] = samples[i];
        return lerp(x0, x1, (z - z0) / (z1 - z0));
      }
    }
    return samples[samples.length - 1][1];
  };
})();

// ---------------------------------------------------------------- bays
// A bay instance is 16 floats: p0, scale | p1, seed | m0, sBase | m1, kind.
export const BAY_FLOATS = 16;

function pushRun(bays, nodes, scale, seed, kind = 0) {
  for (let i = 0; i < nodes.length - 1; i++) {
    const a = nodes[i], b = nodes[i + 1];
    bays.push({
      center: [(a.p[0] + b.p[0]) / 2, (a.p[1] + b.p[1]) / 2, (a.p[2] + b.p[2]) / 2],
      scale, kind,
      data: [...a.p, scale, ...b.p, seed, ...a.m, i * BAY.length, ...b.m, kind],
    });
  }
}

/** Turns any curve fn(u) => [x, y, z] into evenly spaced nodes with matching tangents. */
function sampleRun(fn, u0, u1, spacing) {
  const nodes = [];
  const e = 0.05;
  const node = (u) => {
    const a = fn(u - e), b = fn(u + e);
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const k = spacing / Math.hypot(d[0], d[2]);
    return { p: fn(u), m: [d[0] * k, d[1] * k, d[2] * k] };
  };
  let u = u0, prev = fn(u), acc = 0;
  nodes.push(node(u));
  while (u < u1) {
    u += 0.5;
    const p = fn(u);
    acc += Math.hypot(p[0] - prev[0], p[2] - prev[2]);
    prev = p;
    if (acc >= spacing) {
      acc -= spacing;
      nodes.push(node(u));
    }
  }
  return nodes;
}

export const PIER = { hat: -66, end: PATH_END - 3.2 };

export const LAMPS = [46, 140, 232, 330, 446, 560, 684].map((s, i) => {
  const side = i % 2 ? -1 : 1;
  const t = 2.35 * side;
  const c = pathAt(s);
  const base = onPath(s, t, -0.05);
  // The crook leans in over the path; its lantern hangs from the tip.
  const inward = [-c.right[0] * side, 0, -c.right[2] * side];
  return { s, t, base, yaw: Math.atan2(inward[0], inward[2]), light: add(mad(base, inward, 0.62), [0, 2.34, 0]) };
});

/** Where the great walking thing passes over the path, and how it is built. */
export const COLOSSUS = { s: 636, bays: 4, scale: 2, stride: 46, speed: 5.2, hip: 47, rest: -74, lift: 86 };

/** The bridge of the other walker, alongside to the left. */
export const TWIN = { from: 86, to: 346, offset: -46, drop: -2.2 };

export function buildWorld() {
  const bays = [];
  pushRun(bays, pathNodes, 1, 0.13);

  // The other walker's bridge keeps a constant distance from yours.
  const twinNodes = sampleRun((s) => {
    const c = pathAt(s);
    return add(mad(c.p, c.right, TWIN.offset + 5 * Math.sin((s - 86) / 60)), [0, TWIN.drop + 1.4 * Math.sin(s / 37), 0]);
  }, TWIN.from, TWIN.to, BAY.length);
  pushRun(bays, twinNodes, 1, 0.37);

  // Neighbours climbing away on both sides. Right of the path, around z = 0, these are the layers of the
  // painting on the title screen: their heights and slopes there are measured from it.
  const lanes = [];
  const lane = (x0, y0, slope, wave, scale, z0, z1, phase = 0) => {
    const nodes = sampleRun((z) => [
      x0 + drift(z) * 0.8 + 6 * Math.sin(z / 170 + phase),
      y0 + slope * wave * Math.sin(z / wave) + drift(z) * 0.05,
      z,
    ], z0, z1, BAY.length * scale);
    lanes.push({ nodes, scale });
    pushRun(bays, nodes, scale, (Math.abs(x0) * 0.0137) % 1);
  };
  //    x0    y0    slope   wave scale  from   to
  lane(-95, 9.2, -0.03, 120, 1, -330, 1320);
  lane(-170, 31, 0.115, 190, 1, -380, 1380);
  lane(-245, 60, -0.08, 230, 1, -420, 1420);
  lane(-327, 91, 0.085, 260, 1, -460, 1480);
  lane(-430, 134, -0.06, 300, 1.4, -480, 1520);
  lane(-560, 182, 0.05, 330, 1.8, -500, 1570);
  lane(132, 15, 0.06, 140, 1.15, -300, 1320, 1);
  lane(212, 44, -0.1, 200, 1, -360, 1380, 2);
  lane(300, 78, 0.085, 240, 1.3, -400, 1420, 3);
  lane(405, 118, -0.06, 280, 1.5, -440, 1500, 4);
  lane(540, 170, 0.05, 320, 1.8, -480, 1540, 5);

  // Bridges that cross yours. Each is lined up so that your path runs through the middle of an opening.
  const crossing = (s, angle, up, scale, before, after, sag, seed) => {
    const c = pathAt(s);
    const a = c.yaw + Math.PI / 2 + angle;
    const dir = [Math.sin(a), 0, Math.cos(a)];
    const step = BAY.length * scale;
    const nodes = [];
    for (let i = -before; i <= after + 1; i++) {
      const d = (i - 0.5) * step;
      nodes.push({
        p: [c.p[0] + dir[0] * d, c.p[1] + up + sag * Math.sin(d / 90), c.p[2] + dir[2] * d],
        m: [dir[0] * step, (sag / 90) * Math.cos(d / 90) * step, dir[2] * step],
      });
    }
    pushRun(bays, nodes, scale, seed);
    return nodes;
  };
  crossing(188, 0.16, 27, 2.2, 7, 7, 9, 0.61);
  crossing(292, -0.24, 34, 2.6, 1, 6, -10, 0.72);
  crossing(506, 0.2, 29, 2.3, 7, 7, 8, 0.83);
  // One of them is on another scale altogether.
  crossing(436, 0.09, 148, 5, 4, 4, 6, 0.94);
  // Below you: only there when you look down.
  crossing(28, 0.5, -44, 1, 9, 9, 4, 0.21);
  crossing(112, -0.35, -36, 1, 10, 8, -5, 0.33);
  crossing(262, 0.3, -52, 1.2, 9, 9, 6, 0.44);
  crossing(470, -0.42, -40, 1, 10, 10, 5, 0.55);
  crossing(648, 0.38, -48, 1.1, 10, 9, -6, 0.66);
  // The nave: a row of close-set arches straddling the path.
  const nave = [];
  const rand = rng(77);
  for (let i = 0; i < 8; i++) {
    const s = 366 + i * 9.2;
    crossing(s, (rand() - 0.5) * 0.05, 10.4 + 0.4 * Math.sin(i * 1.7), 0.8, 3 + Math.floor(rand() * 6), 3 + Math.floor(rand() * 6), 2.5, 0.1 + i * 0.09);
    nave.push(s);
  }

  // Sheets of mist hang between the bridges, following their line: centre, half length, half height, strength, lean.
  const mist = [];
  const between = [[-52, -4, 24, 0.34], [-132, 14, 40, 0.42], [-207, 38, 54, 0.46], [-286, 68, 70, 0.5], [92, 4, 40, 0.36], [172, 24, 46, 0.42], [256, 56, 60, 0.46]];
  for (const [x, y, h, k] of between) {
    for (let z = -170 + (Math.abs(x) % 70); z < 1240; z += 215) {
      const half = 135, a = drift(z - half) * 0.8, b = drift(z + half) * 0.8;
      mist.push([x + (a + b) / 2, y + drift(z) * 0.2, z, half, h, k, (z * 0.0131 + x * 0.077) % 1, (b - a) / 2]);
    }
  }

  // Lamps on every other bridge, dark until the end.
  const distant = [];
  for (const { nodes, scale } of lanes) {
    nodes.forEach((n, i) => {
      if (i % 2 || i === 0 || i === nodes.length - 1) return;
      const l = Math.hypot(n.m[0], n.m[2]);
      const side = i % 4 ? 2.6 : -2.6;
      distant.push({ p: [n.p[0] - (n.m[2] / l) * side * scale, n.p[1] + 2.6, n.p[2] + (n.m[0] / l) * side * scale], scale });
    });
  }

  // People. They stand on the neighbouring bridges, and in the nave, one between each pair of arches.
  const watchers = [];
  const stand = (nodes, i, t, scale, group) => {
    const n = nodes[i];
    if (!n) return;
    const l = Math.hypot(n.m[0], n.m[2]);
    watchers.push({ p: [n.p[0] - (n.m[2] / l) * t * scale, n.p[1] - 0.06, n.p[2] + (n.m[0] / l) * t * scale], group });
  };
  const near = (nodes, z) => nodes.reduce((best, n, i) => (Math.abs(n.p[2] - z) < Math.abs(nodes[best].p[2] - z) ? i : best), 0);
  for (const z of [258, 276, 312, 330, 348, 402, 430]) stand(lanes[0].nodes, near(lanes[0].nodes, z), -2.6, 1, 'far');
  for (const z of [268, 290, 322, 352]) stand(lanes[6].nodes, near(lanes[6].nodes, z), 2.6, 1.15, 'far');
  for (let i = 0; i < nave.length - 1; i++) {
    for (const side of [-1, 1]) {
      watchers.push({ p: onPath(nave[i] + 4.6, side * 2.95, -0.06), group: 'nave', outward: side, s: nave[i] + 4.6 });
    }
  }

  return { bays, lanes, mist, distant, watchers, nave, twinNodes, pathNodes };
}

/** Is a point in one bay's own units (x across, y up from the deck, z along) inside the stone? */
export function insideBay(x, y, z) {
  if (Math.abs(x) > BAY.width / 2 || y > 0 || z < 0 || z > BAY.length) return false;
  if (y > -BAY.crown) return true;
  const w = y < -BAY.spring
    ? BAY.opening
    : BAY.opening * (1 - ((y + BAY.spring) / (BAY.spring - BAY.crown)) ** BAY.power) ** (1 / BAY.power);
  return Math.abs(z - BAY.length / 2) > w;
}

/** World point to one bay's own units (approximate for curved bays, exact for straight ones). */
export function toBay(bay, p) {
  const d = bay.data, scale = d[3];
  const a = { p: d.slice(0, 3), m: d.slice(8, 11) }, b = { p: d.slice(4, 7), m: d.slice(12, 15) };
  let u = 0.5;
  for (let i = 0; i < 5; i++) {
    const c = hermite(a, b, u);
    const l2 = c.d[0] ** 2 + c.d[2] ** 2;
    u += ((p[0] - c.p[0]) * c.d[0] + (p[2] - c.p[2]) * c.d[2]) / l2;
  }
  const c = hermite(a, b, u), l = Math.hypot(c.d[0], c.d[2]);
  const x = ((p[0] - c.p[0]) * -c.d[2] + (p[2] - c.p[2]) * c.d[0]) / l;
  return [x / scale, (p[1] - c.p[1]) / scale, u * BAY.length];
}
