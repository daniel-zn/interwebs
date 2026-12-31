// The things you come across: what each of them does, and what it does about you.
import { add, angleDiff, cameraBasis, clamp, damp, dist, dot, ease, lerp, mad, norm, smooth, sub } from './math.js';
import { Dark, UNSEEN } from './dark.js';
import { CANDLES, CLOCK, HANG, PICTURE } from './props.js';
import { BAY, LAMPS, PATH_END, PIER, SPOTS, curveAt, onPath, pathAt, tideAt } from './world.js';

/** Everything that can be noticed, in walking order, and what is said when it is. */
export const CURIOS = {
  hat: ['The hat', 'It is your size.'],
  crows: ['The crows', 'They were here first.'],
  below: ['The ones below', 'Nobody down there ever looks up.'],
  cat: ['The cat', 'It has blue eyes. Nothing else here does.'],
  easel: ['The painter', 'Somebody is painting you.'],
  peg: ['The empty peg', 'One peg is empty.'],
  mirror: ['The company you keep', 'They are only in there.'],
  clock: ['The right time', 'It keeps the right time. Check.'],
  rower: ['The rower', 'They row as if there were water.'],
  phone: ['The call', '“You’re early,” it says, in your voice.'],
  table: ['The dinner', 'Everyone has been waiting.'],
  bed: ['The sleeper', 'Now look. They were asleep.'],
  door: ['The door', null],
  balloon: ['The balloon', 'It was only waiting for someone to see it go.'],
  shoal: ['The shoal', 'They like the light.'],
  whale: ['The whale', 'It has come a long way to look at you.'],
  second: ['The other call', '“Behind you,” it says.'],
  stake: ['The last stake', 'One of these is for you.'],
};

/** The tune: a music box has it, then the hanging lanterns, then everything. Half beats, in semitones above D4. */
export const TUNE = [12, null, 15, 19, null, null, 17, 15, 14, 15, null, 12, 10, null, 14, 12, null, null, 7, null, 12, 15, null, 14, 12, 10, 8, 7, null, null, 5, 7, 8, 10, null, 14, 12, null, null, null, null, null];

const TURN = Math.PI * 2;
/** How high the seat of a chair is. */
const CHAIR = 0.44;
// Where the cat waits: s, t, height, and in the dark they are close enough together to follow.
const PERCHES = [
  [72, 2.75, 0.76], [127, -2.8, 0], [174, 0.9, 0], [243.6, 1.45, 0.78], [268.2, -2.1, 0.8], [299, 1.6, 0], [368, -1.7, 0], [548, 1.9, 0], [609, -1.4, 0], [694, 1.2, 0],
  [726, 0.6, 0], [744, -1.1, 0], [762, 0.9, 0], [777, -1.2, 0], [796, 0.7, 0], [813, -0.8, 0], [830, 0.8, 0], [847, -0.5, 0], [952, -2.2, 0], [1046.7, -1.15, 0], [PIER.end - 0.4, 0.95, 0],
];
const DARK = [712, LAMPS[5].s];

const place = ({ s, t }, up = 0) => onPath(s, t, up);
const SOLID = [
  [SPOTS.stone, 0.42], [SPOTS.easel, 0.62], ...[-1, -0.33, 0.33, 1].map((k) => [{ s: SPOTS.coats.s + k, t: SPOTS.coats.t }, 0.4]), [SPOTS.mirror, 0.5], [SPOTS.clock, 0.45], [SPOTS.phone, 0.46], [SPOTS.secondPhone, 0.46],
  ...[-2, -1, 0, 1, 2].map((k) => [{ s: SPOTS.table.s + k * 1.05, t: SPOTS.table.t }, 1.05]),
  ...[-0.8, 0, 0.8].map((k) => [{ s: SPOTS.bed.s + k, t: SPOTS.bed.t }, 0.78]),
  [{ s: SPOTS.door.s, t: -0.62 }, 0.16], [{ s: SPOTS.door.s, t: 0.62 }, 0.16],
].map(([at, r]) => ({ p: place(at), r }));

export class Curios {
  constructor(game) {
    this.game = game;
    this.solid = SOLID;
    let k = 7;
    const rand = () => (k = (k * 16807) % 2147483647) / 2147483647;
    this.hangers = Array.from({ length: SPOTS.hanging.count }, (_, i) => {
      const s = lerp(SPOTS.hanging.from, SPOTS.hanging.to, (i + rand() * 0.8) / SPOTS.hanging.count), edge = rand() * 2 - 1;
      const t = edge * 4.6, up = lerp(2.45, 2.9 + Math.abs(edge) * 1.6, rand()) + (rand() < 0.45 ? rand() * 4 : 0);
      return { s, t, p: onPath(s, t, up), yaw: rand() * TURN, r: rand(), lit: 0, on: false };
    });
    const { from, to, count } = SPOTS.stakes;
    this.last = PERCHES.length - 1; // the cat's last place
    this.stakes = Array.from({ length: count }, (_, i) => {
      const side = i % 2 ? 1 : -1, last = i === count - 1;
      return { p: onPath(lerp(from, to, i / (count - 1)), side * (last ? 1.75 : 2.6 + rand() * 0.6)), yaw: rand() * TURN, last, crow: !last && rand() < 0.35, s: lerp(from, to, i / (count - 1)) };
    });
    this.shoal = Array.from({ length: 120 }, () => ({ a: rand() * TURN, w: (0.35 + rand() * 0.5) * (rand() < 0.86 ? 1 : -1), r: rand() ** 0.6, y: rand() * 2 - 1, k: rand(), size: 0.7 + rand() * 0.9 }));
    // The guests, and the chair nobody has taken.
    const T = SPOTS.table, yaw = pathAt(T.s).yaw;
    const seat = (ds, dt, turn) => ({ p: onPath(T.s + ds, T.t + dt), yaw: yaw + turn });
    this.chairs = [];
    for (const z of [-1.95, -0.65, 0.65, 1.95]) this.chairs.push(seat(z, 0.86, Math.PI / 2), seat(z, -0.86, -Math.PI / 2));
    this.empty = seat(-3.35, -0.25, 0.35);
    this.dark = new Dark(game);
    this.reset();
  }

  reset() {
    this.seen = new Set();
    this.dark.reset();
    for (const k of ['alarm', 'unfinished', 'laid', 'around', 'warned', 'drowned', 'follow', 'left', 'lastS']) this[k] = undefined;
    this.age = 0;
    this.beyond = false; // on the other side of the door
    this.crows = SPOTS.crows.map(([s, t], i) => ({ p: onPath(s, t), s, yaw: i * 2.4, away: 0, vel: [0, 0, 0], phase: i, wait: i * 0.09 }));
    this.cat = { at: 0, p: onPath(...PERCHES[0]), yaw: Math.PI, eyes: 1, ash: 0, blink: 3, moving: false, purr: 0 };
    this.mirrorTime = 0;
    this.easelTime = 0;
    this.clock = { spin: 0, fast: 0, tick: 0 };
    this.phones = [{ at: SPOTS.phone, from: 184, id: 'phone' }, { at: SPOTS.secondPhone, from: 752, id: 'second' }].map((x) => ({ ...x, p: place(x.at), ring: 1.5, up: 0, answered: false, over: 0 }));
    this.guests = 0;
    this.candles = 0;
    this.bed = { breath: 0, held: 0, note: 0, wait: 0 };
    this.leaf = 0;
    this.balloon = { free: false, up: 0, v: 0 };
    this.boat = { mode: 'none', s: 0, t: 0, stroke: 0 };
    this.level = -70;
    this.drain = -1;
    this.under = 0;
    this.school = { p: null, pull: 0 };
    this.whale = { u: -1, phase: 0 };
    this.parade = 0;
    this.belowStill = 0;
    this.chimes = 0;
    this.nextChime = 0;
    this.hangers.forEach((h) => Object.assign(h, { on: false, lit: 0 }));
  }

  /** The first time you really see something. */
  notice(id, delay = 0) {
    if (this.seen.has(id)) return false;
    this.seen.add(id);
    const [, line] = CURIOS[id] ?? UNSEEN[id];
    if (line) this.game.ui.line(id === 'steps' && this.game.last ? 'They are yours, from last time.' : line, 5, delay);
    this.game.ui.noticed?.(this.list());
    return true;
  }

  list() {
    const all = (table, dark) => Object.entries(table).map(([id, [name]]) => ({ id, name, dark, seen: this.seen.has(id) }));
    return [...all(CURIOS, false), ...all(UNSEEN, true)];
  }

  gap(p) {
    return dist(p, this.game.pos);
  }

  /** Looking at p from the eye, counting up and down as well. */
  looking(p, spread = 0.9) {
    const g = this.game;
    return dot(norm(sub(p, add(g.pos, [0, 1.66, 0]))), cameraBasis(g.yaw, g.pitch).forward) > spread;
  }

  /** Starting further along (tests, skipping): nothing you have passed is still to come. */
  skip(s) {
    if (s > LAMPS[3].s + 4) this.drain = 60;
    this.level = this.drain < 0 ? tideAt(s) : -70;
    this.cat.at = Math.max(0, PERCHES.findIndex((p) => p[0] > s - 2));
    this.moveCat(this.cat.at);
    for (const p of this.phones) if (s > p.at.s + 5) p.answered = true;
    this.beyond = s > SPOTS.door.s && s < LAMPS[2].s;
  }

  // ---------------------------------------------------------------- what everything does
  update(dt) {
    const g = this.game, { s } = g;
    this.age += dt;
    const near = (at, r = 60) => Math.abs(s - at) < r;
    if (near(28, 70)) this.grass(dt);
    this.catches(dt);
    if (s > 90 && s < 380) this.house(dt);
    this.rowing(dt);
    this.tide(dt);
    if (near(580, 60) || this.chimes) this.hanging(dt);
    for (const p of this.phones) if (near(p.at.s, 70)) this.ringing(p, dt);
    const last = this.stakes[this.stakes.length - 1];
    if (g.phase === 'walk' && this.gap(last.p) < 3.6 && g.sees(last.p)) this.notice('stake');
    if (g.phase === 'walk' && s < PIER.hat + 3.4) this.notice('hat');
    this.dark.update(dt);
  }

  grass(dt) {
    const g = this.game;
    for (const c of this.crows) {
      if (!c.away) {
        c.yaw += Math.sin(this.age * 0.7 + c.phase * 3) > 0.93 ? dt * 3 : 0;
        // One goes, they all go.
        if (g.phase === 'walk' && (this.gap(c.p) < 6.2 || this.alarm > c.wait)) {
          c.away = 1e-3;
          const out = norm(sub(c.p, g.pos)), a = Math.atan2(out[0], out[2]) + (c.phase % 3 - 1) * 0.5;
          c.vel = [Math.sin(a) * 3.4, 3.1 + (c.phase % 4) * 0.4, Math.cos(a) * 3.4];
          if (!this.alarm) {
            this.alarm = 1e-3;
            g.sound.crows(g.panOf(c.p));
            this.notice('crows', 0.8);
          }
          g.sound.flap(g.panOf(c.p), this.gap(c.p));
        }
        continue;
      }
      c.away += dt;
      const turn = 0.5 + (c.phase % 3) * 0.2, [x, y, z] = c.vel, k = dt * turn * (c.phase % 2 ? 1 : -1);
      c.vel = [(x + z * k) * (1 + dt * 0.18), Math.max(0.5, y - dt * 0.32), (z - x * k) * (1 + dt * 0.18)];
      c.p = mad(c.p, c.vel, dt);
      c.yaw = Math.atan2(c.vel[0], c.vel[2]);
    }
    if (this.alarm) this.alarm += dt;

    // The other procession, on a bridge a long way down.
    const lit = g.phase === 'walk' && g.raise > 0.6 && g.pitch < -0.3 && Math.abs(g.s - SPOTS.below) < 26;
    this.belowStill += ((lit ? 1 : 0) - this.belowStill) * damp(2, dt);
    this.parade += dt * 1.15 * (1 - this.belowStill);
    if (g.phase === 'walk' && g.pitch < -0.32 && Math.abs(g.s - SPOTS.below) < 24 && this.walkers().some((w) => this.looking(w.p, 0.86))) this.notice('below');
  }

  walkers() {
    const nodes = this.game.world.below, long = (nodes.length - 1) * BAY.length;
    return Array.from({ length: 16 }, (_, i) => {
      const u = (((i * 11.5 + (i % 3) * 2.2 - this.parade) % 184) + 184) % 184 + (long - 184) / 2;
      const c = curveAt(nodes, 0, BAY.length, u);
      return { p: mad(c.p, c.right, Math.sin(i * 5) * 0.8), yaw: c.yaw + Math.PI, phase: this.parade * 4.2 + i };
    });
  }

  // The cat is always a little ahead of you.
  moveCat(i) {
    const c = this.cat, at = PERCHES[Math.min(i, PERCHES.length - 1)];
    c.at = Math.min(i, PERCHES.length - 1);
    c.p = onPath(...at);
    c.yaw = Math.atan2(this.game.pos[0] - c.p[0], this.game.pos[2] - c.p[2]);
  }

  catches(dt) {
    const g = this.game, c = this.cat, [cs] = PERCHES[c.at], d = this.gap(c.p), dark = g.s > DARK[0] - 6 && g.s < DARK[1], seen = this.looking(c.p, 0.6) && d < 60;
    c.yaw += angleDiff(Math.atan2(g.pos[0] - c.p[0], g.pos[2] - c.p[2]), c.yaw) * damp(1.1, dt);
    c.blink -= dt;
    if (c.blink < -0.16) c.blink = 2 + 5 * Math.random();
    const petted = d < 3 && g.raise > 0.5;
    const open = c.moving ? 0 : c.blink < 0 ? 0 : petted ? 0.35 : 1;
    c.eyes += (open - c.eyes) * damp(c.moving ? 6 : 14, dt);
    if (g.phase !== 'walk') return;
    if (seen && d < 7.5 && g.s > 40) this.notice('cat');
    c.purr = petted ? c.purr + dt : 0;
    if (c.purr > 0.5) {
      g.sound.purr();
      c.purr = -1.9;
    }
    if (c.moving) {
      c.ash = Math.min(1, c.ash + dt * 2.2);
      if (c.ash >= 1) {
        this.moveCat(c.at + 1);
        c.moving = false;
        if (dark) g.sound.meow(g.panOf(c.p), this.gap(c.p));
      }
      return;
    }
    c.ash = Math.max(0, c.ash - dt * 2.5);
    if (c.at >= PERCHES.length - 1) return;
    // It never lets you see it leave, except in the dark, where it wants to be followed.
    if (dark && d < 7.5) {
      c.moving = true;
      if (!this.follow) {
        this.follow = true;
        g.ui.line('Follow it.', 4, 1);
      }
    } else if (g.s > cs + 1.5 && !seen) this.moveCat(c.at + 1);
  }

  // Somebody's rooms, with the house taken away.
  house(dt) {
    const g = this.game, { s } = g, walking = g.phase === 'walk';
    const easel = place(SPOTS.easel, 1.3);
    if (walking && this.gap(easel) < 6.5 && this.looking(easel, 0.8)) {
      this.easelTime += dt;
      if (this.easelTime > 0.5) this.notice('easel');
      if (this.easelTime > 7.5 && !this.unfinished) {
        this.unfinished = true;
        g.ui.line('They are not finished.', 5);
      }
    }
    const coats = place(SPOTS.coats, 1.7);
    if (walking && this.gap(coats) < 4 && this.looking(coats, 0.8)) this.notice('peg');

    // In the mirror there are people behind you, and more of them the longer you look.
    const glass = place(SPOTS.mirror, 1.2), facing = this.gap(glass) < 8 && s < SPOTS.mirror.s + 0.6 && this.looking(glass, 0.86);
    this.mirrorTime = clamp(this.mirrorTime + (facing && walking ? dt : -dt * 3), 0, 12);
    if (this.mirrorTime > 2.4 && this.notice('mirror', 0.6)) g.sound.breath(0);

    // The clock is right, unless you interfere.
    const clock = place(SPOTS.clock, 1.7), cd = this.gap(clock), c = this.clock;
    const meddling = cd < 3.4 && g.raise > 0.6 && walking;
    c.fast += ((meddling ? 1 : 0) - c.fast) * damp(meddling ? 0.9 : 2.5, dt);
    c.spin = meddling || c.fast > 0.05 ? c.spin - dt * 5200 * c.fast ** 2 : c.spin * (1 - damp(3, dt));
    c.tick += dt * (1 + 7 * c.fast);
    if (Math.floor(c.tick) !== Math.floor(c.tick - dt * (1 + 7 * c.fast)) && cd < 55) g.sound.tick(Math.floor(c.tick) % 2, cd, g.panOf(clock));
    if (walking && cd < 4 && this.looking(clock, 0.85)) this.notice('clock');

    // The guests are only there by lantern light.
    const T = SPOTS.table, table = place(T, 1), td = this.gap(table);
    this.candles += ((td < 11 ? 1 : 0) - this.candles) * damp(0.8, dt);
    const wake = td < 9 && g.raise > 0.5 && walking && !g.out ? 1 : 0;
    this.guests += (wake - this.guests) * damp(wake ? 1.5 : 1, dt);
    if (wake && this.guests > 0.5 && this.notice('table')) g.sound.murmur(g.panOf(table));
    if (!wake && td < 6 && walking && !this.laid) {
      this.laid = true;
      g.ui.line('A place is laid for you.', 5);
    }

    // The sleeper, and what plays to them.
    const bed = place(SPOTS.bed, 0.7), bd = this.gap(bed), b = this.bed;
    const woken = bd < 4.2 && g.raise > 0.6 && walking;
    if (woken && b.held === 0 && this.looking(bed, 0.6)) {
      this.notice('bed');
      g.sound.breath(g.panOf(bed));
    }
    b.held = woken ? 1 : Math.max(0, b.held - dt / 5);
    if (b.held < 1e-3) b.breath += dt * 1.35;
    b.wait -= dt;
    if (bd < 46 && b.held === 0 && b.wait <= 0) {
      const n = TUNE[b.note % TUNE.length];
      if (n !== null) g.sound.box(n, bd, g.panOf(bed));
      b.note++;
      b.wait = 0.36 + 0.10 * clamp(1 - bd / 7);
    }

    // The door.
    const D = SPOTS.door, frame = place(D), dd = this.gap(frame), open = dd < 4.6 && Math.abs(g.t) < 2 ? 1 : 0;
    if (open && this.leaf < 0.02) g.sound.door();
    this.leaf += (open - this.leaf) * damp(open ? 1.7 : 1.1, dt);
    if (s < D.s - 3) this.beyond = false;
    const was = this.lastS ?? s;
    this.lastS = s;
    if (walking && was < D.s !== s < D.s && Math.abs(s - was) < 2) {
      if (Math.abs(g.t) < D.half + 0.1) {
        this.beyond = s > D.s && g.count < 3;
        g.flash = 1;
        g.sound.through(this.beyond);
        this.notice('door');
        if (this.beyond) g.ui.line('It is very quiet here.', 5, 3.2);
      } else if (s > D.s && !this.seen.has('door') && !this.around) {
        this.around = true;
        g.ui.line('You went round it. That works too.', 5);
      }
    }

    const B = this.balloon, string = place(SPOTS.balloon);
    if (!B.free && walking && this.gap(string) < 3.1) {
      B.free = true;
      g.sound.balloon(g.panOf(string));
      this.notice('balloon', 0.7);
    }
    if (B.free) {
      B.v += (1.5 - B.v) * damp(0.7, dt);
      B.up += B.v * dt;
    }
  }

  ringing(p, dt) {
    const g = this.game, d = this.gap(p.p);
    p.up += ((p.answered && p.over < 6.5 ? 1 : 0) - p.up) * damp(3, dt);
    if (p.answered) {
      p.over += dt;
      return;
    }
    if (g.phase !== 'walk' || g.s < p.from) return;
    p.ring -= dt;
    if (p.ring < 0) {
      p.ring = 3.4;
      g.sound.ring(d, g.panOf(p.p));
    }
    p.shake = p.ring > 1.6 ? 1 : 0;
    if (d < 2.1) {
      p.answered = true;
      p.shake = 0;
      g.sound.answer(p.id === 'second');
      this.notice(p.id, 1.5);
    }
  }

  // Someone in a boat: past you through the air, then over your head, then waiting at the end.
  rowing(dt) {
    const g = this.game, b = this.boat;
    if (b.mode === 'none' && g.s > 192 && g.s < 262) Object.assign(b, { mode: 'air', s: g.s - 34, t: 15 });
    if (b.mode === 'air') {
      const ahead = b.s - g.s;
      b.s += dt * 4.4;
      if (ahead > 14) b.t += dt * smooth(14, 60, ahead) * 4;
      b.p = onPath(Math.min(b.s, PATH_END), b.t, 0.4 + 0.22 * Math.sin(this.age * 0.9) + smooth(20, 110, ahead) * 8);
      if (g.phase === 'walk' && this.gap(b.p) < 26 && this.looking(b.p, 0.86)) this.notice('rower');
      if (ahead > 170) b.mode = 'gone';
    } else if ((b.mode === 'none' || b.mode === 'gone') && g.count === 3 && this.level > 9 && g.s > 478) Object.assign(b, { mode: 'over', s: g.s - 24, t: -1.6 });
    else if (b.mode === 'over') {
      b.s += dt * 4.6;
      b.p = onPath(b.s, b.t + 1.5 * Math.sin(b.s * 0.03));
      b.p[1] = this.level + g.base() - 0.28 + 0.05 * Math.sin(this.age * 1.4);
      if (b.s > g.s + 90 || this.drain >= 0) b.mode = 'past';
    } else if (g.count === 7 && b.mode !== 'end') Object.assign(b, { mode: 'end', s: 1086, t: 7.5 });
    if (b.mode === 'end') b.p = onPath(b.s, b.t, 0.2 + 0.2 * Math.sin(this.age * 0.8));
    if (['air', 'over', 'end'].includes(b.mode)) {
      b.yaw = pathAt(Math.min(b.s, PATH_END)).yaw + (b.mode === 'end' ? -0.5 : 0);
      const before = b.stroke;
      if (b.mode !== 'end') b.stroke += dt * 2.1;
      if (Math.floor(b.stroke / TURN) !== Math.floor(before / TURN)) g.sound.oar(this.gap(b.p), g.panOf(b.p), this.under);
    }
  }

  // The water comes up as you walk on, and only goes when the lamp down there is lit.
  tide(dt) {
    const g = this.game;
    if (g.count >= 4 && this.drain < 0) this.drain = 0;
    const before = this.level;
    if (this.drain >= 0) {
      this.drain += dt;
      if (this.drain > 1.4 && this.level > -70) this.level -= dt * Math.min(11, 2 + (this.drain - 1.4) * 3.2);
    } else this.level += (tideAt(g.s) - this.level) * damp(1.6, dt);
    const eye = 1.66 + g.pos[1] - g.base(); // which may be on its way down
    if (before < eye !== this.level < eye && g.phase === 'walk') g.sound.surface(this.level > eye);
    if (before > 0.3 && this.level <= 0.3 && this.drain >= 0) g.sound.surface(false);
    this.under = smooth(eye - 0.12, eye + 0.12, this.level);
    if (g.phase === 'walk' && this.drain < 0) {
      if (this.level > -26 && !this.warned) {
        this.warned = true;
        g.ui.line('The tide comes in at night.', 5, 1.5);
      }
      if (this.level > 2.6 && !this.drowned) {
        this.drowned = true;
        g.ui.line('You can breathe. Don’t ask why.', 5);
      }
    }

    // Small silver fish, which would rather be near the lantern.
    const f = this.school;
    if (this.under > 0.5 && g.s > 452) {
      const ahead = cameraBasis(g.yaw, 0).forward;
      const home = onPath(Math.min(g.s + 11, 552), 3.4 * Math.sin(this.age * 0.21), 2.7 + 0.8 * Math.sin(this.age * 0.33)), lure = add(mad(g.pos, ahead, 2.9), [0, 1.75, 0]);
      f.pull += ((g.raise > 0.5 ? 1 : 0) - f.pull) * damp(0.9, dt);
      const goal = [0, 1, 2].map((k) => lerp(home[k], lure[k], f.pull));
      f.p = f.p ? mad(f.p, sub(goal, f.p), damp(1.1, dt)) : goal;
      if (f.pull > 0.75 && !g.reaching && this.drain < 0) this.notice('shoal');
    } else if (this.under < 0.1) f.p = null;

    // And something that isn't small.
    const w = this.whale;
    if (w.u < 0 && this.under > 0.5 && g.s > 492) {
      Object.assign(w, { u: 0, s: g.s + 15 });
      g.sound.whale(-0.7);
    }
    if (w.u >= 0 && w.u < 1) {
      const was = w.u;
      w.u += dt / 30;
      w.phase += dt * 1.25;
      const at = (u) => {
        const c = pathAt(Math.min(w.s + 16 * (u - 0.5), PATH_END));
        return add(mad(c.p, c.right, lerp(-105, 105, u)), [0, 7.4 + 20 * (u - 0.46) ** 2 - Math.sin(u * 9), 0]);
      };
      const p = at(w.u), v = sub(at(w.u + 0.01), p);
      Object.assign(w, { p, yaw: Math.atan2(v[0], v[2]), pitch: Math.atan2(v[1], Math.hypot(v[0], v[2])) });
      if (was < 0.44 && w.u >= 0.44) {
        g.sound.whale(0.3);
        this.notice('whale', 1);
      }
      g.shake = Math.max(g.shake, 0.32 * clamp(1 - this.gap(p) / 26));
    }
    // It comes back to see the lights.
    if (g.count === 7) {
      w.phase += dt * 0.9;
      w.far = (w.far ?? 0) + dt;
    } else w.far = undefined;
  }

  // Lanterns on long cords. Each wakes as you come under it, and has one note of the tune.
  hanging(dt) {
    const g = this.game;
    for (const h of this.hangers) {
      const out = g.count >= 5;
      if (!h.on && !out && g.count === 4 && this.level < 0 && g.phase === 'walk' && g.s > h.s - 3 - 9 * h.r && g.s < h.s + 20) {
        h.on = true;
        if (this.age > this.nextChime) {
          this.nextChime = this.age + 0.3;
          let n = null;
          while (n === null) n = TUNE[this.chimes++ % TUNE.length];
          g.sound.chime(n, g.panOf(h.p));
        }
        if (g.s > 562 && !this.left) {
          this.left = true;
          g.ui.line('Everyone who turned back left theirs here.', 5, 0.8);
        }
      } else if (h.on && out) h.on = false;
      h.lit += ((h.on ? 1 : 0) - h.lit) * damp(h.on ? 1.8 : 3, dt);
    }
  }

  // ---------------------------------------------------------------- what there is to draw
  draw(cam, objects, glows, lights, shadows, carry) {
    const g = this.game, put = (name, p, yaw = 0, a = 0, b = 0, c = 0, size = 1) => (objects[name] ??= []).push([...p, yaw, a, b, c, size]);
    const eye = cam.pos, within = (p, r) => dist(p, eye) < r, wide = cam.fov < 0.6 ? 2 : 1, time = this.age;
    const flame = (p, k, glow = 0.5) => {
      glows.push([...p, 0.05, k * 1.5, 1, (p[0] * 7) % 1, 0]);
      glows.push([...p, 0.9, k * glow, 0, 0, 0]);
    };
    if (g.phase === 'title') return;
    const ghost = clamp(g.dark * 2 - 1), burning = 1 - g.dark; // people show up in the dark, and flames don't

    for (const c of this.crows) {
      if (c.away > 16 || !within(c.p, 200)) continue;
      if (c.away) put('crowFlying', c.p, c.yaw, 0, c.away * (13 - Math.min(5, c.away)) + c.phase, 0.25, 1);
      else put('crow', c.p, c.yaw, 0, 0, 0, 1);
    }
    if (within(onPath(SPOTS.below), 120)) {
      for (const [i, w] of this.walkers().entries()) {
        const up = Math.atan2(eye[0] - w.p[0], eye[2] - w.p[2]);
        glows.push([...carry(w.p, w.yaw + angleDiff(up, w.yaw) * this.belowStill, w.phase, 0.8, 0, false, objects, glows, 1, i + 1, this.belowStill), 3.2, 0.5, 0, 0, 0]);
      }
    }

    const c = this.cat;
    if (c.ash < 1 && within(c.p, 90)) {
      const dark = clamp((0.95 - g.mood.bright) * 2);
      put('cat', c.p, c.yaw, c.ash, c.eyes > 0.5 ? 1 : 0.6, c.eyes * (0.3 + 0.7 * dark), 1.12);
      const side = [Math.cos(c.yaw), 0, -Math.sin(c.yaw)], ahead = [Math.sin(c.yaw), 0, Math.cos(c.yaw)];
      if (c.eyes > 0.1) for (const k of [-1, 1]) glows.push([...add(mad(mad(c.p, side, 0.031 * k), ahead, 0.17), [0, 0.441, 0]), 0.06 + 0.16 * dark, c.eyes * (0.08 + 1.5 * dark), 4, 0, 0]);
      if (dark > 0.5 && c.eyes > 0.1) glows.push([...add(mad(c.p, ahead, 0.2), [0, 0.44, 0]), 1.1, c.eyes * dark * 0.22, 4, 0, 0]);
      if (within(c.p, 9)) shadows.push([...c.p, 0.52, 0.1]);
    }

    const at = (spot, turn, name, r = 130) => {
      const p = place(spot), yaw = pathAt(spot.s).yaw + turn;
      if (within(p, r * wide)) put(name, p, yaw);
      return { p, yaw, near: within(p, r * wide), out: (x, y, z) => add(p, [x * Math.cos(yaw) + z * Math.sin(yaw), y, -x * Math.sin(yaw) + z * Math.cos(yaw)]) };
    };
    at(SPOTS.stone, Math.PI - 0.5, 'stone');
    const easel = at(SPOTS.easel, Math.PI - 0.5, 'easel');
    if (easel.near) {
      // A brush, held by nobody.
      const x = Math.sin(time * 0.31) * 0.42 + Math.sin(time * 5.3) * 0.02, y = PICTURE[1] + PICTURE[3] * (0.5 + 0.34 * Math.sin(time * 0.23 + 1)) + Math.sin(time * 7.1) * 0.025;
      put('brush', easel.out(x, y, 0.058 + 0.02 * Math.max(0, Math.sin(time * 1.9))), easel.yaw + 0.3);
      if (within(easel.p, 12)) shadows.push([...easel.out(0, 0.9, 0), 0.9, 0.3]);
    }
    const coats = at(SPOTS.coats, -Math.PI / 2 - 0.25, 'coats');
    if (within(coats.p, 12)) shadows.push([...coats.p, 1.6, 0.2]);
    const mirror = at(SPOTS.mirror, Math.PI - 0.34, 'mirror');

    const clock = at(SPOTS.clock, -Math.PI / 2 - 0.75, 'clock');
    if (clock.near) {
      const now = new Date(), sec = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds() + this.clock.spin;
      const face = clock.out(...CLOCK.face), front = clock.out(0, CLOCK.face[1], CLOCK.face[2] + 0.004);
      put('clockHand', face, clock.yaw, 0, -(sec / 43200) * TURN, 0, 0.66);
      put('clockHand', front, clock.yaw, 0, -(sec / 3600) * TURN, 0, 1.05);
      put('pendulum', clock.out(...CLOCK.pivot), clock.yaw, 0, 0.13 * Math.sin(this.clock.tick * Math.PI), 0, 1);
      if (within(clock.p, 12)) shadows.push([...clock.p, 2.2, 0.27]);
    }
    for (const [i, p] of this.phones.entries()) {
      const o = at(p.at, i ? -Math.PI / 2 - 0.5 : Math.PI / 2 + 0.5, 'phone');
      if (!o.near) continue;
      const jig = p.shake ? Math.sin(time * 90) * 0.05 : 0;
      put('receiver', o.out(0.078 + 0.1 * p.up, 0.965 + 0.44 * p.up, 0.02 + 0.2 * p.up), o.yaw, 0, jig + p.up * (1.25 + 0.03 * Math.sin(time * 3)), 0, 1);
    }

    const table = at(SPOTS.table, 0, 'table');
    if (table.near) {
      for (const [i, seat] of this.chairs.entries()) {
        put('chair', seat.p, seat.yaw);
        if (this.guests > 0.02) {
          const turn = angleDiff(Math.atan2(g.pos[0] - seat.p[0], g.pos[2] - seat.p[2]), seat.yaw);
          (objects.seated ??= []).push([...add(seat.p, [0, CHAIR, 0]), seat.yaw + clamp(turn, -0.35, 0.35) * smooth(0.4, 1, this.guests), clamp(1.02 - this.guests - 0.12 * (i % 3) * (1 - this.guests)), 0, 0, 1, i, this.guests]);
        } else if (ghost > 0) (objects.seated ??= []).push([...add(seat.p, [0, CHAIR, 0]), seat.yaw + 0.1 * Math.sin(time * 0.4 + i * 2), 0, 0, ghost * 0.62, 1, i, 1]);
      }
      put('chair', this.empty.p, this.empty.yaw);
      for (const z of CANDLES) if (this.candles > 0.02) flame(table.out(0, 1.285, z), this.candles * (0.9 + 0.1 * Math.sin(time * 9 + z)), 0.35);
      if (this.candles > 0.05) lights.push({ d: dist(table.p, eye) - 1.5, light: [...table.out(0, 1.45, 0), 1.7 * this.candles * (1 + 0.05 * Math.sin(time * 11))] });
    }
    const bed = at(SPOTS.bed, Math.PI, 'bed');
    if (bed.near) put('sleeper', bed.p, bed.yaw, 0, this.bed.held > 0 ? 0.0001 : Math.sin(this.bed.breath) * 1.2, 0, 1);

    const door = at(SPOTS.door, 0, 'frame', 170);
    if (door.near) {
      const swing = 1.95 * ease(clamp(this.leaf));
      put('leaf', door.out(-0.52, 0, 0), door.yaw - swing);
      if (this.leaf > 0.01) {
        put('beyond', door.p, door.yaw, 0, 0, clamp(this.leaf * 3));
        const from = add(door.p, [0, 1.3, 0]);
        if (!this.beyond) {
          glows.push([...from, 3.2, 0.45 * this.leaf, 0, 0, 0]);
          lights.push({ d: dist(from, eye), light: [...from, 2.6 * this.leaf] });
        }
      }
    }
    const B = this.balloon;
    if (B.up < 90) {
      const p = add(place(SPOTS.balloon), [Math.sin(time * 0.5) * B.up * 0.09, B.up, B.up * 0.12]);
      if (within(p, 190)) put('balloon', p, time * 0.1, 0, 0.07 * Math.sin(time * 1.1) + 0.05 * Math.sin(time * 1.7), 0, 1.15);
    }

    const b = this.boat;
    if (b.p && ['air', 'over', 'end'].includes(b.mode) && within(b.p, 260)) this.drawBoat(put, carry, glows, b.p, b.yaw, b.stroke, b.mode === 'over' ? 1.6 * smooth(58, 30, dist(b.p, eye)) : 1.2);

    if (this.school.p && this.under > 0.3) {
      const { p, pull } = this.school, tight = lerp(1, 0.42, pull);
      for (const f of this.shoal) {
        const a = f.a + time * f.w * (1 + 0.8 * pull), r = (0.9 + 5.2 * f.r) * tight, bob = f.y * 1.7 * tight + 0.3 * Math.sin(time * 0.8 + f.k * 20);
        const q = [p[0] + Math.cos(a) * r, Math.max(p[1] + bob, g.base() + 0.35), p[2] + Math.sin(a) * r];
        const way = Math.sign(f.w);
        if (ghost > 0) glows.push([...q, 0.3, ghost * (0.25 + 0.3 * f.k), 5, 0, 0]);
        put('fish', q, Math.atan2(-Math.sin(a) * way, Math.cos(a) * way) + 0.2 * Math.sin(time * 2 + f.k * 9), 0, time * (9 + 5 * f.k) + f.k * 30, 0.15 * Math.sin(time * 0.8 + f.k * 20), f.size);
      }
    }
    const w = this.whale;
    if (w.u >= 0 && w.u < 1 && w.p && this.level > 3 && !this.dark.bones) put('whale', w.p, w.yaw, 0, w.phase, w.pitch, 1);
    if (w.far !== undefined) {
      // Two of them, a long way out, going the way you came.
      const end = pathAt(PIER.end);
      for (const [k, off, up, size] of [[0, 74, 20, 1.25], [17, 100, 31, 0.8]]) {
        const p = add(mad(mad(end.p, end.right, off), end.forward, 62 - (w.far + k) * 2.3), [0, up + 2.5 * Math.sin(w.far * 0.21 + k), 0]);
        if (w.far < 80) put('whale', p, end.yaw + Math.PI + 0.12, smooth(2.5, 0, w.far), w.phase * 0.8 + k, 0.06 * Math.cos(w.far * 0.21 + k), size);
      }
      for (const [k, off, up] of [[5, 34, 3], [21, 52, 9], [38, 43, -4]]) {
        const p = add(mad(mad(end.p, end.right, off), end.forward, 34 - k * 1.7 - w.far * 0.7), [0, up + 0.4 * Math.sin(time + k), 0]);
        if (within(p, 300)) this.drawBoat(put, carry, glows, p, end.yaw + Math.PI, time * 1.6 + k, 1.4 * smooth(1, 4, w.far));
      }
    }

    if (Math.abs(g.s - 580) < 170) {
      let best = null;
      for (const h of this.hangers) {
        const tilt = 0.012 * Math.sin(time * 0.6 + h.r * 20), hook = add(h.p, [0, HANG, 0]);
        put('hanging', hook, h.yaw, 0, tilt, h.lit * 2.2 * burning, 1);
        if (h.lit < 0.02) continue;
        const x = Math.sin(tilt) * HANG, light = [h.p[0] + x * Math.cos(h.yaw), h.p[1] - 0.31, h.p[2] - x * Math.sin(h.yaw)];
        glows.push([...light, 0.075, h.lit * 1.4, 1, h.r, 0], [...light, 1.5, h.lit * 0.55, 0, 0, 0]);
        const d = dist(light, eye) + light[1] - g.pos[1];
        if (!best || d < best.d) best = { d, light: [...light, 1.5 * h.lit] };
      }
      if (best) lights.push(best);
    }
    for (const k of this.stakes) {
      if (!within(k.p, 150)) continue;
      put(k.last || ghost > 0.4 ? 'stake' : 'hatted', k.p, k.yaw);
      if (k.crow) put('crow', add(k.p, [0, 1.52, 0]), Math.atan2(eye[0] - k.p[0], eye[2] - k.p[2]) + 0.3 * Math.sin(time * 0.9 + k.s), 0, 0, 0, 1);
    }
    return { easel, mirror };
  }

  drawBoat(put, carry, glows, p, yaw, stroke, light) {
    const cos = Math.cos(yaw), sin = Math.sin(yaw), out = (x, y, z) => add(p, [x * cos + z * sin, y, -x * sin + z * cos]);
    put('boat', p, yaw);
    // Rowers face the way they've been.
    const ghost = clamp(this.game.dark * 2 - 1);
    light *= 1 - this.game.dark;
    put('rower', out(0, 0.38, -0.05 + 0.07 * Math.sin(stroke)), yaw + Math.PI, 0, 0, ghost * 0.7);
    const sweep = 0.5 * Math.sin(stroke), dip = -0.2 + 0.2 * Math.cos(stroke);
    put('oar', out(0.72, 0.62, 0.25), yaw - sweep, 0, dip);
    put('oar', out(-0.72, 0.62, 0.25), yaw + Math.PI + sweep, 0, dip);
    const lamp = out(0, 1.4, 2.42);
    put('lantern', lamp, yaw, 0, 0, light * 2.4, 1.6);
    const f = add(lamp, [0, -0.3, 0]);
    glows.push([...f, 0.1, light * 1.6, 1, 0.6, 0], [...f, 3.4, light * 0.7, 0, 0, 0]);
  }

  /** What the painter sees, or the mirror, when you are close enough to look. */
  inset(cam, spots, view) {
    const g = this.game;
    if (!spots || g.phase !== 'walk') return null;
    const { easel, mirror } = spots, ahead = cameraBasis(cam.yaw, 0).forward;
    const faces = (o, r) => {
      const d = sub(cam.pos, o.p), l = Math.hypot(d[0], d[2]);
      return l < r && d[0] * Math.sin(o.yaw) + d[2] * Math.cos(o.yaw) > 0 && (l < 2 || dot(d, ahead) < 0);
    };
    const { objects, glows, lights, shadows, carry } = view;
    const you = (yaw, walking, look) => {
      // You, as you look from outside.
      const o = { ...objects, walker: [...objects.walker], lantern: [...objects.lantern], watcher: [...objects.watcher] }, gl = [...glows];
      const flame = carry(g.pos, yaw, walking, 1, 0, false, o, gl, 1, 0, look);
      return { objects: o, glows: gl, lights: [[...flame, 5 * g.flicker], ...lights.slice(1)], shadows: [[...g.pos, 1.45, 0.17], ...shadows.slice(4)] };
    };
    const step = Math.hypot(g.vel[0], g.vel[2]) > 0.3 ? g.stride * Math.PI + 0.001 : 0;
    if (faces(easel, 17)) {
      // The picture on the easel is the one this all began with, and you are in it.
      const c = pathAt(g.s);
      const own = you(g.yaw, step, 0), pos = add(mad(c.p, c.right, 80), [0, 7.3 + Math.sin(this.age * 0.17) * 0.3, 0]);
      own.glows.push([...own.lights[0].slice(0, 3), 3, 0.5, 0, 0, 0]);
      return {
        kind: 'paint', grass: false, ...own, cam: { pos, yaw: c.yaw + Math.PI / 2, pitch: 0, roll: 0, fov: 29 * Math.PI / 180 },
        fog: { ...view.fog, dist: 530, power: 3 }, sky: { ...view.sky, from: -0.235, to: 0.075, beacon: 0, bright: 1 }, halo: [1.5, 1, 1],
        dust: [[150, 1.2, 0.8, 0.05, 1]],
      };
    }
    if (faces(mirror, 15)) {
      const own = you(g.yaw, step, 1), n = [Math.sin(mirror.yaw), 0, Math.cos(mirror.yaw)];
      // Not on this side of the glass.
      const crowd = Math.max(0, this.mirrorTime - 0.7), c = pathAt(g.s);
      for (let i = 0; i < 14; i++) {
        const here = clamp(crowd * 1.5 - i * 0.8);
        if (here <= 0) break;
        const s = g.s - 2.1 - Math.floor(i / 3) * 1.5 - (i % 3) * 0.35, t = clamp(g.t + ((i % 3) - 1) * 1.25 + 0.3 * Math.sin(i * 5), -3.1, 3.1), p = onPath(s, t);
        own.objects.watcher.push([...p, Math.atan2(g.pos[0] - p[0], g.pos[2] - p[2]), 1 - here, 0, 0, 1, i + 1, 1]);
      }
      return { kind: 'mirror', water: false, ...own, mirror: { p: mirror.p, n }, halo: [0.5, 0.3, 0.3], yaw: c.yaw };
    }
    if (view.water && this.level > -48 && this.under === 0) {
      // Still water: everything again, upside down. You leave no reflection of your own.
      return { kind: 'water', water: false, grass: false, mirror: { p: [cam.pos[0], view.sea[0], cam.pos[2]], n: [0, 1, 0] }, dust: [], halo: [0.6, 1, 1] };
    }
    return null;
  }
}
