// One of the bridges is not a bridge. Four bays long, five legs, walking along its own length.
import { clamp, ease, mad } from './math.js';
import { BAY, COLOSSUS as C } from './world.js';

const SPAN = BAY.length * C.scale;
const SWING = 0.24; // share of a stride, either side of passing the hip, that a foot spends in the air
export const COLOSSUS_LENGTH = SPAN * C.bays;

/** Where the foot under a hip at distance h along the walk is: { z relative to the hip, lift 0..1, step }. */
export function gait(h) {
  const x = h / C.stride, n = Math.round(x), w = x - n;
  if (Math.abs(w) >= SWING) return { z: (n + (w < 0 ? -0.5 : 0.5)) * C.stride - h, lift: 0, step: w < 0 ? n - 1 : n };
  const k = (w + SWING) / (2 * SWING);
  return { z: (n - 0.5 + ease(k)) * C.stride - h, lift: Math.sin(Math.PI * k) ** 1.3, step: n - 0.5 };
}

export class Colossus {
  constructor() {
    this.active = false;
    this.legsA = new Float32Array(20);
    this.legsB = new Float32Array(20);
    this.bays = [];
    this.steps = [];
  }

  /** origin: a point the feet step around; dir: horizontal unit vector it walks along; x: where its rear hip is. */
  start(origin, dir, x) {
    Object.assign(this, { active: true, origin, dir, x, steps: [] });
    this.speed = 0;
  }

  stop() {
    this.active = false;
    this.bays = [];
  }

  /** Moves it on, returning the feet that landed: [{ p }]. */
  update(dt, moving, time) {
    const landed = [];
    if (!this.active) return landed;
    this.speed += ((moving ? C.speed : 0) - this.speed) * Math.min(1, dt * 0.7);
    this.x += this.speed * dt;
    const hips = [];
    for (let j = 0; j <= C.bays; j++) {
      const h = this.x + j * SPAN, g = gait(h);
      const y = this.origin[1] + C.hip + 9.5 * C.scale + Math.sin(time * 0.5 + j * 0.8) * 0.5 - g.lift * 1.6;
      const p = mad([this.origin[0], y, this.origin[2]], this.dir, h);
      hips.push(p);
      const down = C.rest - C.hip + g.lift * C.lift, reach = 38 * g.lift;
      this.legsA.set([reach * 0.5, down * 0.30, g.z * 0.8 + reach * 1.25, down * 0.62], j * 4);
      this.legsB.set([g.z, down, C.hip - C.rest, 0], j * 4);
      if (this.steps[j] !== undefined && g.lift === 0 && this.steps[j] !== g.step && this.steps[j] === g.step - 0.5) {
        landed.push({ p: mad([this.origin[0], this.origin[1], this.origin[2]], this.dir, h + g.z) });
      }
      this.steps[j] = g.step;
    }
    this.bays = [];
    for (let j = 0; j < C.bays; j++) {
      const a = hips[j], b = hips[j + 1];
      const m = [this.dir[0] * SPAN, b[1] - a[1], this.dir[2] * SPAN];
      this.bays.push({ data: [...a, C.scale, ...b, 0.9, ...m, j * BAY.length, ...m, j + 1] });
    }
    return landed;
  }

  /** How overhead it is at a point: 1 right under its body. */
  over(p) {
    if (!this.active) return 0;
    const d = (p[0] - this.origin[0]) * this.dir[0] + (p[2] - this.origin[2]) * this.dir[2] - this.x;
    const side = Math.abs((p[0] - this.origin[0]) * this.dir[2] - (p[2] - this.origin[2]) * this.dir[0]);
    return clamp(1 - Math.max(0, -d, d - COLOSSUS_LENGTH) / 40) * clamp(1 - side / 70);
  }
}
