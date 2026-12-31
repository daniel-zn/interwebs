// The webmaster: a private eye in red lacquer and brass, with a hat and a torch. She walks the wires on eight legs
// that each hold on to the web, step in turn and bend at the knee, and lets herself down the page on a line.

// Where each foot likes to be, in body lengths: ahead and to the side. Pairs run front to back.
const STANCE = [[1.30, 0.50], [0.74, 1.02], [-0.18, 0.98], [-1.10, 0.66]];
const HIPS = [[0.40, 0.13], [0.33, 0.17], [0.24, 0.17], [0.17, 0.13]];
const REACH = [1.62, 1.42, 1.12, 1.52]; // a leg's whole length, a little more than it ever needs
const turnTo = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

export class Spider {
  constructor(size) {
    this.size = size;
    this.x = this.y = this.vx = this.vy = 0;
    this.face = Math.PI / 2;
    this.goal = [0, 0, null];
    this.speed = 0;
    this.away = 1; // 1 is gone, 0 is here
    this.legs = [];
    for (const side of [-1, 1]) {
      STANCE.forEach((_, pair) => this.legs.push({ side, pair, crew: (pair + (side > 0 ? 1 : 0)) % 2, x: 0, y: 0, fx: 0, fy: 0, tx: 0, ty: 0, t: 1 }));
    }
  }

  put(x, y, face = this.face) {
    Object.assign(this, { x, y, face, vx: 0, vy: 0 });
    for (const leg of this.legs) {
      const [tx, ty] = this.foot(leg, null);
      Object.assign(leg, { x: tx, y: ty, t: 1 });
    }
  }

  /** Walk to a point, then turn to face `face`. */
  go(x, y, face = null) { this.goal = [x, y, face]; }

  foot({ side, pair }, line, lead = 0) {
    const [ahead, out] = STANCE[pair], s = this.size, c = Math.cos(this.face), n = Math.sin(this.face);
    const f = ahead * s + lead, o = side * out * s * (line === null ? 1 : 0.42);
    let x = this.x + c * f - n * o;
    const y = this.y + n * f + c * o;
    // On a single line the front and back feet hold the line itself.
    if (line !== null) x += (line - x) * (pair === 1 || pair === 2 ? 0.45 : 0.9);
    return [x, y];
  }

  /** `line` is the x of the rope she's on, or null on the web. `route` turns a goal into the next point to head for. */
  step(dt, line, route, time) {
    const [gx, gy] = route(this.goal[0], this.goal[1]);
    const dx = gx - this.x, dy = gy - this.y, d = Math.hypot(dx, dy);
    const top = 620 + Math.min(1500, Math.max(0, d - 420) * 3.2);
    const want = Math.min(top, d * 5.5);
    const ease = 1 - Math.exp(-dt * 9);
    const ux = d > 1 ? dx / d : 0, uy = d > 1 ? dy / d : 0;
    this.vx += (ux * want - this.vx) * ease;
    this.vy += (uy * want - this.vy) * ease;
    this.speed = Math.hypot(this.vx, this.vy);
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    const arrived = Math.hypot(this.goal[0] - this.x, this.goal[1] - this.y) < this.size * 0.8;
    const face = arrived ? this.goal[2] ?? this.face : this.speed > 25 ? Math.atan2(this.vy, this.vx) : this.face;
    const swing = turnTo(this.face, face);
    this.face += Math.sign(swing) * Math.min(Math.abs(swing) * (1 - Math.exp(-dt * 11)), 9 * dt);

    const stepping = [0, 0];
    for (const leg of this.legs) if (leg.t < 1) stepping[leg.crew]++;
    const pace = Math.max(0.055, 0.15 - this.speed / 7000);
    for (const leg of this.legs) {
      const lead = Math.min(this.size * 0.55, this.speed * pace * 0.9);
      const [tx, ty] = this.foot(leg, line, lead);
      const off = Math.hypot(tx - leg.x, ty - leg.y);
      if (leg.t >= 1) {
        const loose = this.size * (this.speed > 25 ? 0.42 : 0.16);
        if (off > this.size * 3) Object.assign(leg, { x: tx, y: ty });
        else if (off > loose && !stepping[1 - leg.crew]) Object.assign(leg, { fx: leg.x, fy: leg.y, t: 0 });
      }
      if (leg.t < 1) {
        leg.t = Math.min(1, leg.t + dt / pace);
        const e = leg.t * leg.t * (3 - 2 * leg.t);
        leg.x = leg.fx + (tx - leg.fx) * e;
        leg.y = leg.fy + (ty - leg.fy) * e;
      }
    }
    // Now and then, when she has nothing to do, she tests a thread.
    this.tap = this.speed < 4 ? Math.max(0, Math.sin(time * 1.1) - 0.86) * Math.sin(time * 26) : 0;
  }

  /** Her body as limbs for the painter, `move(x, y)` giving how far the web has carried a point. */
  limbs(move, scroll) {
    if (this.away >= 1) return [];
    const s = this.size * (1 - this.away * 0.15), out = [];
    const c = Math.cos(this.face), n = Math.sin(this.face);
    const [bx, by] = move(this.x, this.y);
    const x0 = this.x + bx, y0 = this.y + by - scroll - this.away * 900;
    const at = (f, o) => [x0 + (c * f - n * o) * s, y0 + (n * f + c * o) * s];
    const limb = (a, b, r0, r1, mat) => out.push(a[0], a[1], b[0], b[1], r0 * s, r1 * s, mat, 0);
    for (const leg of this.legs) {
      const hip = at(HIPS[leg.pair][0], HIPS[leg.pair][1] * leg.side);
      const [mx, my] = move(leg.x, leg.y);
      let fx = leg.x + mx, fy = leg.y + my - scroll - this.away * 900;
      if (leg.pair === 0 && leg.side > 0) fy -= this.tap * s * 1.4;
      const len = REACH[leg.pair] * s, a = len * 0.46, b = len * 0.60;
      let dx = fx - hip[0], dy = fy - hip[1], d = Math.hypot(dx, dy) || 1;
      if (d > (a + b) * 0.985) {
        const k = ((a + b) * 0.985) / d;
        [dx, dy, d] = [dx * k, dy * k, d * k];
        [fx, fy] = [hip[0] + dx, hip[1] + dy];
      }
      // Knees bend outwards: forward on the front pairs, back on the hind ones.
      const cos = Math.max(-1, Math.min(1, (a * a + d * d - b * b) / (2 * a * d)));
      const way = leg.side * (leg.pair < 2 ? -1 : 1);
      const bend = Math.atan2(dy, dx) + way * Math.acos(cos) * 0.8;
      const knee = [hip[0] + Math.cos(bend) * a, hip[1] + Math.sin(bend) * a];
      limb(hip, knee, 0.052, 0.042, 0);
      limb(knee, [fx, fy], 0.042, 0.017, 1);
    }
    for (const side of [-1, 1]) limb(at(0.50, 0.07 * side), at(0.68, 0.10 * side), 0.036, 0.024, 0);
    limb(at(0.10, 0), at(0.62, 0), 0.185, 0, 3);
    limb(at(-0.92, 0), at(0.16, 0), 0.300, 0, 2);
    // The hat, from above: brim, then crown.
    limb(at(-0.02, 0), at(0.70, 0), 0.325, 0, 5);
    limb(at(0.08, 0), at(0.58, 0), 0.195, 0, 6);
    this.eye = [...at(0.62, 0), Math.atan2(n, c), s];
    return out;
  }

  /** The beam of her torch, as glows for the painter. */
  torch() {
    if (this.away >= 0.5 || !this.eye) return [];
    const [x, y, turn, s] = this.eye;
    return [x, y, s * 3.6, s * 1.05, 1, 0.88, 0.58, 0.62, turn, 2, 0, 0, x, y, s * 0.42, s * 0.42, 1, 0.9, 0.66, 0.9, 0, 0, 0, 0];
  }
}
