// Where everything is. The world on the slip is a ball at the origin; the gallery is an arc of deck
// around it, with workshops in its outer wall and a pulpit for each one sticking out over the drop.
//
// Every place on the gallery has a local frame: +x along the arc (towards the end of the shift),
// +z away from the world, with z = 0 at the outer wall. Turning it by its angle gives world space.

export const DEG = Math.PI / 180;
// The yard is drawn in its own measure, because metres run out: 1 unit is a three-hundredth of a world.
export const R = 300; // radius of the world, in yard units
export const U = 6371000 / R; // metres to the unit
export const PY = 70; // height of its middle, in yard units
/** Straight down from the gallery, seen from the middle of the world; and how far up the gallery hangs. */
export const DOWN = [0, Math.sin(40 * DEG), Math.cos(40 * DEG)];
export const HANG = 1000e3;
export const RI = 470; // the rail
export const RO = 484; // the shop fronts
export const END = 38.6 * DEG; // the deck runs from -END to END
export const SHOP = { w: 16, d: 12, h: 6.4 };
export const PULPIT = { w: 5, d: 6 };
export const SLIP = 1250; // from one slip to the next
export const DOOR = { z: -760, w: 1000, lo: -300, hi: 560 };
export const HALL = { floor: -330, roof: 640, back: 545 };

/** In walking order. `kind` decides what gets built there. */
export const PLACES = [
  { id: 'clock', at: -36, kind: 'room' },
  { id: 'middles', at: -29.5, kind: 'shop' },
  { id: 'returns', at: -25.6, kind: 'curio' },
  { id: 'heights', at: -21.8, kind: 'shop' },
  { id: 'buns', at: -17.9, kind: 'curio' },
  { id: 'seas', at: -14.1, kind: 'shop' },
  { id: 'museum', at: -10.2, kind: 'curio' },
  { id: 'shaping', at: -6.4, kind: 'shop' },
  { id: 'accounts', at: -2.5, kind: 'curio' },
  { id: 'air', at: 1.4, kind: 'shop' },
  { id: 'growing', at: 5.2, kind: 'shop' },
  { id: 'portraits', at: 9.1, kind: 'curio' },
  { id: 'moving', at: 12.9, kind: 'shop' },
  { id: 'moons', at: 16.8, kind: 'shop' },
  { id: 'lost', at: 20.6, kind: 'curio' },
  { id: 'gravity', at: 24.5, kind: 'shop' },
  { id: 'odds', at: 27.4, kind: 'room' },
  { id: 'dock', at: 30.5, kind: 'dock' },
  { id: 'launch', at: 36, kind: 'launch' },
].map((p) => ({ ...p, th: p.at * DEG }));

export const place = (id) => PLACES.find((p) => p.id === id);

export const polar = (th, r, y = 0) => [Math.sin(th) * r, y, Math.cos(th) * r];
export const toPolar = (x, z) => [Math.atan2(x, z), Math.hypot(x, z)];
/** Local (u, v) of a place to world (x, z). */
export const out = (th, u, v) => {
  const s = Math.sin(th), c = Math.cos(th);
  return [s * (RO + v) + c * u, c * (RO + v) - s * u];
};
/** World (x, z) to local (u, v) of a place. */
export const into = (th, x, z) => {
  const s = Math.sin(th), c = Math.cos(th);
  return [c * x - s * z, s * x + c * z - RO];
};

const BODY = 0.42; // how wide you are
/** Whether a spot's under one of the things standing about: a round one, or a box that's been turned. */
const inside = (t, x, z) => {
  const dx = x - t.x, dz = z - t.z;
  return t.r !== undefined ? dx * dx + dz * dz < t.r * t.r : Math.abs(t.c * dx - t.s * dz) < t.hw && Math.abs(t.s * dx + t.c * dz) < t.hd;
};

/** The walkable ground of the gallery, and the things standing on it. */
export class Ground {
  constructor() {
    this.areas = [];
    this.things = [];
    this.areas.push((x, z) => {
      const [t, r] = toPolar(x, z);
      return Math.abs(t) < END - 0.6 / RI && r > RI + BODY && r < RO - BODY;
    });
    for (const p of PLACES) {
      if (p.kind === 'shop' || p.kind === 'room') this.room(p.th, SHOP.w, SHOP.d);
      if (p.kind === 'shop' || p.kind === 'launch') this.pulpit(p.th);
    }
  }

  room(th, w, d) {
    this.areas.push((x, z) => {
      const [u, v] = into(th, x, z);
      return Math.abs(u) < w / 2 - BODY && v > -2 && v < d - BODY;
    });
  }

  pulpit(th) {
    this.areas.push((x, z) => {
      const [u, v] = into(th, x, z);
      return Math.abs(u) < PULPIT.w / 2 - BODY && v < -10 && v > RI - RO - PULPIT.d + BODY;
    });
  }

  /** Something to walk around, in a place's local frame. A box if it has two sizes, otherwise a post. */
  block(th, u, v, a, b, turn = 0, on = null) {
    const [x, z] = out(th, u, v);
    const t = { x, z, on };
    if (b === undefined) t.r = a + BODY;
    else Object.assign(t, { hw: a / 2 + BODY, hd: b / 2 + BODY, c: Math.cos(th + turn), s: Math.sin(th + turn) });
    this.things.push(t);
    return t;
  }

  /** Whether there's room to stand. `never` is anything that doesn't count. */
  free(x, z, never = null) {
    if (!this.areas.some((a) => a(x, z))) return false;
    for (const t of this.things) {
      if ((t.on && !t.on()) || never?.has(t)) continue;
      if (inside(t, x, z)) return false;
    }
    return true;
  }

  /** Try to go from (x, z) by (dx, dz); slide along whatever is in the way. */
  move(x, z, dx, dz) {
    if (this.free(x + dx, z + dz)) return [x + dx, z + dz];
    // If something's come down on top of you, you're allowed out from under it.
    const on = this.free(x, z) ? null : new Set(this.things.filter((t) => inside(t, x, z)));
    if (on && this.free(x + dx, z + dz, on)) return [x + dx, z + dz];
    const d = Math.hypot(dx, dz);
    if (d < 1e-6) return [x, z];
    // Fan out from the wanted direction and take the first that is open, going slower the more it turns.
    const a = Math.atan2(dz, dx);
    for (let k = 1; k <= 8; k++) {
      for (const s of [1, -1]) {
        const b = a + s * k * 0.19, m = d * Math.cos(k * 0.19);
        const nx = x + Math.cos(b) * m, nz = z + Math.sin(b) * m;
        if (this.free(nx, nz, on)) return [nx, nz];
      }
    }
    return [x, z];
  }
}

// ---------------------------------------------------------------- the landing place

export const TARN = { x: 21, z: -13, r: 11 };
export const HILL = { x: -17, z: -25, r: 19, h: 6.2 };
export const LANDING = { x: 7, z: 33 };
/** What the bottom of the car's line is tied to. */
export const POST = { x: 13, z: 29, h: 5.2 };

const hash = (x, y) => {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
export const noise = (x, y) => {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j;
  const u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v;
};
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export const TARN_LEVEL = -0.75;
/** Height of the ground at the landing place, relative to the flat it replaces: x east, z south. */
export function bumps(x, z) {
  const r = Math.hypot(x, z);
  const edge = 1 - smooth(60, 88, r);
  let h = (noise(x * 0.045 + 7, z * 0.045 + 3) - 0.45) * 3.4 + (noise(x * 0.16, z * 0.16) - 0.5) * 0.7;
  const k = Math.hypot(x - HILL.x, z - HILL.z);
  h += HILL.h * (1 - smooth(1.5, HILL.r, k));
  const l = Math.hypot(x - LANDING.x, z - LANDING.z);
  h *= smooth(3, 11, l);
  const t = Math.hypot(x - TARN.x, (z - TARN.z) * 1.25) + (noise(x * 0.2 + 20, z * 0.2) - 0.5) * 5;
  h = h * smooth(TARN.r - 2, TARN.r + 7, t) + (-2.4) * (1 - smooth(TARN.r - 6, TARN.r + 2.5, t));
  return h * edge;
}

export function topFree(x, z, things) {
  if (bumps(x, z) < TARN_LEVEL + 0.1) return false; // no paddling
  return !things.some((t) => (x - t.x) ** 2 + (z - t.z) ** 2 < (t.r + 0.35) ** 2);
}
