// The city behind the web: 1939's idea of the future. Towers step back as they rise and stand in their own light;
// air cars run between them. Everything is in the hero's own coordinates: x 0..w, y 0 (top) down.
import { random } from './letters.js';

/**
 * The skyline as blocks, far to near: [x, top, half width, bottom, depth, seed, style, shoulder, ...]. `depth` is 0
 * at the horizon and 1 up against you. Styles: 0 ribbed stone, 1 streamlined (rounded, with bands of window), 2 a
 * spire, 3 an enamel sign. Returns { far, near }: the traffic flies between the two.
 */
export function skyline(w, h) {
  const rnd = random(1939), out = [];
  const unit = Math.min(w, h * 1.5), deep = h * 6;
  const block = (x, top, half, depth, style = 0, shoulder = 0, bottom = deep) => out.push([x, top, half, bottom, depth, rnd(), style, shoulder]);

  /** One tower: narrow tiers stand on wider ones, so they're laid down top first. */
  const tower = (x, top, half, depth, { tiers = 4, style = 0, spire = 0, rise = 0.5 } = {}) => {
    if (spire) block(x, top - spire, Math.max(1.2, half * 0.13), depth, 2, 0, top + 4);
    let y = top;
    for (let t = 0; t < tiers; t++) {
      const k = tiers === 1 ? 1 : t / (tiers - 1), next = y + half * rise * (0.7 + 1.7 * k + rnd() * 0.5);
      const round = style === 1 ? half * 0.24 : 0;
      block(x, y, half * (0.36 + 0.64 * k ** 0.85), depth, style, round, t < tiers - 1 ? next + round + 2 : deep);
      y = next;
    }
  };

  // Along the horizon, all haze.
  for (let i = 0; i < 46; i++) {
    const x = (i + rnd()) / 46, mid = Math.abs(x - 0.5) * 2;
    tower(x * w, h * (0.60 + rnd() * 0.13 - mid * 0.05), unit * (0.010 + rnd() * 0.013), 0.04 + rnd() * 0.14, { tiers: 3, spire: rnd() < 0.4 ? h * 0.04 * rnd() : 0 });
  }
  for (let i = 0; i < 22; i++) {
    const x = (i + 0.2 + rnd() * 0.6) / 22, mid = Math.abs(x - 0.5) * 2;
    if (mid < 0.12) continue;
    tower(x * w, h * (0.64 + rnd() * 0.12 - mid * 0.08), unit * (0.018 + rnd() * 0.018), 0.26 + rnd() * 0.12, { tiers: 3 + Math.floor(rnd() * 2), style: rnd() < 0.3 ? 1 : 0, spire: rnd() < 0.4 ? h * 0.05 : 0 });
  }
  // The two that make the skyline, either side of the sun.
  for (const side of [-1, 1]) {
    const x = w / 2 + side * Math.min(w * 0.235, unit * 0.31);
    for (const wing of [-1, 1]) tower(x + wing * unit * 0.052, h * 0.665, unit * 0.020, 0.44, { tiers: 3 });
    tower(x, h * (side < 0 ? 0.50 : 0.535), unit * 0.046, 0.46, { tiers: 6, spire: h * 0.085, rise: 0.42 });
  }
  for (let i = 0; i < 13; i++) {
    const x = (i + 0.5) / 13, mid = Math.abs(x - 0.5) * 2;
    if (mid < 0.16) continue;
    tower(x * w, h * (0.80 - mid * 0.10 + rnd() * 0.05), unit * (0.034 + rnd() * 0.02), 0.58 + rnd() * 0.1, { tiers: 3, style: rnd() < 0.45 ? 1 : 0, rise: 0.35 });
  }
  const far = out.splice(0).sort((a, b) => a[4] - b[4]);

  // Rooftops close by, low in the middle where the avenue is.
  const roofs = Math.max(5, Math.round(w / 150));
  for (let i = 0; i < roofs; i++) {
    const x = (i + 0.5) / roofs, mid = Math.abs(x - 0.5) * 2;
    tower(x * w, h * (0.955 - mid ** 1.4 * 0.13 + (i % 2) * 0.03), (w / roofs) * 0.62, 0.8, { tiers: 2, style: i % 3 === 1 ? 1 : 0, rise: 0.22 });
  }
  // The walls we're looking out between.
  for (const side of [-1, 1]) {
    const at = (d) => w / 2 + side * (w / 2 - d);
    const wall = Math.min(w * 0.115, 190);
    block(at(wall * 0.95), h * 0.44, wall * 0.42, 0.9, 0);
    block(at(wall * 0.52), h * 0.20, wall * 0.56, 0.93, 0);
    block(at(wall * 0.10), -h * 0.3, wall * 0.62, 0.96, 0);
    if (w > 1380) block(at(wall * 0.24), h * (side < 0 ? 1.02 : 1.2), wall * 0.13, 0.97, 3, 0, h * (side < 0 ? 1.52 : 1.66));
  }
  const near = out.sort((a, b) => a[4] - b[4]);
  return { far: new Float32Array(far.flat()), near: new Float32Array(near.flat()) };
}

/** Lanes of air traffic: curves through the sky, with how big a car is at each end. */
export function traffic(w, h) {
  const rnd = random(7);
  const lanes = [
    { p: [[-0.05, 0.60], [0.45, 0.70], [1.05, 0.52]], size: [1.1, 1.5], speed: 0.035, n: 9 },
    { p: [[1.05, 0.64], [0.5, 0.735], [-0.05, 0.66]], size: [1.5, 1.2], speed: 0.028, n: 9 },
    { p: [[0.5, 0.735], [0.42, 0.80], [0.16, 1.10]], size: [0.25, 3.2], speed: 0.06, n: 7 },
    { p: [[0.86, 1.10], [0.60, 0.80], [0.505, 0.735]], size: [3.2, 0.25], speed: 0.06, n: 7 },
  ];
  const cars = lanes.flatMap((lane) => Array.from({ length: lane.n }, (_, i) => ({ lane, at: (i + rnd() * 0.7) / lane.n, pace: 0.9 + rnd() * 0.2 })));
  const place = (p, t) => [0, 1].map((c) => (1 - t) ** 2 * p[0][c] + 2 * t * (1 - t) * p[1][c] + t * t * p[2][c]);
  /** Glows for the painter: a streak of light for each car, white coming and red going. */
  return (time, scroll, bright, out) => {
    const lift = scroll * 0.24;
    for (const { lane, at, pace } of cars) {
      const t = (at + time * lane.speed * pace) % 1, near = lane.size[0] + (lane.size[1] - lane.size[0]) * t;
      const [x, y] = place(lane.p, t), [x1, y1] = place(lane.p, Math.min(1, t + 0.01));
      const turn = Math.atan2((y1 - y) * h, (x1 - x) * w), fade = bright * Math.min(1, t * 8, (1 - t) * 8);
      const s = 7 * near;
      out.push(x * w, y * h - lift, s * 1.9, s * 0.17, 0.99, 0.35, 0.16, 0.85 * fade, turn, 1, 0, 0);
      out.push(x * w + Math.cos(turn) * s, y * h + Math.sin(turn) * s - lift, s * 0.55, s * 0.55, 1, 0.88, 0.62, 0.9 * fade, 0, 0, 0, 0);
    }
  };
}
