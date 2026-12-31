// Where the moving parts belong on the things tools/models/things.py makes, and the two that are made here, out of light:
// what is behind the door, and the house. Measures are in metres, in each thing's own space.
import { Model, arc } from './meshes.js';
import { lerp } from './math.js';
import { ROOMS, onPath } from './world.js';

const BEYOND = 10, LIGHT = 16;

/** Where the picture is on the easel: left, bottom, width, height. */
export const PICTURE = [-0.64, 0.98, 1.28, 0.72];
export const CLOCK = { face: [0, 1.80, 0.175], radius: 0.17, pivot: [0, 1.46, 0.11] };
/** The candles along the table. */
export const CANDLES = [-1.4, 0, 1.4];
/** How far below what it hangs from a hanging lantern is. */
export const HANG = 14;

export const beyondModel = () => new Model().sheet(1, 1, (u, v) => [lerp(-0.53, 0.53, u), 0.02 + 2.19 * v, 0], BEYOND);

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
