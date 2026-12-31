// What there is once the lantern is out. Every place on the bridge has something in it that only shows then.
import { add, angleDiff, clamp, damp, dist, lerp, mad, rng, smooth, sub } from './math.js';
import { BAY, COLOSSUS, LAMPS, PATH_END, PATH_START, PIER, ROOMS, SPOTS, onPath, pathAt } from './world.js';
import { BRIM } from './people.js';

/** The same as CURIOS: what it is called, and what is said about it. */
export const UNSEEN = {
  steps: ['The footprints', 'Somebody has walked this before you.'],
  moon: ['The moon', 'It isn’t quite shut.'],
  house: ['The house', 'It was here all along.'],
  doors: ['The other doors', 'Everybody gets one.'],
  bones: ['The whale, later on', 'It doesn’t mind.'],
  choir: ['The singing', 'They weren’t waiting. They were singing.'],
  beside: ['The one behind you', 'They only wanted to walk with you.'],
  windows: ['The lit windows', 'Somebody lives in it.'],
  owners: ['Whose hats they are', 'Everyone who ever carried the light.'],
  eyes: ['Whose moon it is', null],
};

const STEP = 0.72, EVERY = 3; // length of a step; how often the way you walked is written down
export const TRACK = Math.floor((PATH_END - PATH_START) / EVERY) + 1;

export class Dark {
  constructor(game) {
    this.game = game;
    const rand = rng(41);
    // Doors, standing in nothing on both sides, all the way along the other side.
    this.doors = Array.from({ length: 120 }, (_, i) => {
      const side = i % 2 ? 1 : -1, far = rand() ** 1.8, s = 286 + ((i + rand()) / 120) * 125, t = side * (5.2 + 46 * far);
      const p = onPath(s, t, -0.4 + (rand() - 0.42) * (3 + 26 * far));
      return { p, s, yaw: pathAt(s).yaw - side * Math.PI / 2 + (rand() - 0.5) * 0.7, ajar: rand() < 0.45 ? -1.9 : 0.35 + 0.9 * rand(), r: rand() };
    });
    // A congregation, shoulder to shoulder along the nave.
    this.choir = [];
    for (let s = 603; s < 692; s += 1.22) {
      for (const side of [-1, 1]) {
        if (LAMPS.some((l) => Math.abs(l.s - s) < 2) || rand() < 0.1) continue;
        this.choir.push({ s, p: onPath(s + rand() * 0.4, side * (2.35 + 0.75 * rand()), -0.06), r: rand() });
      }
    }
    this.reset();
  }

  reset() {
    this.age = 0;
    this.time = 0; // spent in the dark, this time
    this.quiet = 0; // until something else may be said
    this.here = {};
    this.ghost = { s: 0, phase: 0, yaw: 0, speed: 0 };
    this.beside = { k: 0, side: 1, phase: 0 };
    this.choirAt = 0;
  }

  /** Where the feet before yours went, across the path. */
  track(s) {
    const g = this.game, x = (s - PATH_START) / EVERY, i = clamp(Math.floor(x), 0, TRACK - 2);
    if (g.last) return lerp(g.last[i] ?? 0, g.last[i + 1] ?? 0, clamp(x - i));
    return 1.1 * Math.sin(s * 0.05) + 0.8 * Math.sin(s * 0.021 + 1) * smooth(0, 40, s);
  }

  /** Is there something here that has not been seen yet, for want of darkness? */
  calls() {
    const g = this.game, { s } = g, seen = g.curios.seen;
    const here = s < 40 ? null : g.count === 7 && s > 1078 ? 'eyes' : s < 150 ? 'moon' : s < ROOMS[ROOMS.length - 1] ? 'house' : s < 394 ? 'doors' : g.curios.under > 0.9 ? 'bones' : s > 598 && s < 700 ? 'choir'
      : g.follower.on && s > 716 ? 'beside' : s > SPOTS.stakes.from && s < SPOTS.stakes.to ? 'owners' : null;
    return !!here && !seen.has(here);
  }

  update(dt) {
    const g = this.game, { s } = g, deep = g.dark > 0.75 && g.out && g.phase === 'walk';
    this.age += dt;
    this.quiet -= dt;
    this.time = deep ? this.time + dt : 0;
    const inside = (id, yes, wait = 1.4) => {
      const t = this.here[id] = yes && deep ? (this.here[id] ?? 0) + dt : 0;
      if (t > wait && this.quiet <= 0 && g.curios.notice(id)) this.quiet = 6;
    };
    const looking = (p, spread) => g.curios.looking(p, spread);

    // Whoever went this way before you, a little ahead.
    const w = this.ghost;
    if (!deep && g.dark < 0.2) Object.assign(w, { s: s + 7, speed: 0 });
    else {
      const goal = clamp((s + 11.5 - w.s) * 1.5, 0, 6);
      w.speed += (goal - w.speed) * damp(2.5, dt);
      if (w.speed < 0.08) w.speed = 0;
      w.s = Math.min(w.s + w.speed * dt, PIER.end - 1.5);
      w.phase += w.speed * dt * 4.2;
      const p = onPath(w.s, this.track(w.s)), q = onPath(w.s + 0.8, this.track(w.s + 0.8));
      // Standing still, they look back.
      const facing = w.speed > 0.3 ? Math.atan2(q[0] - p[0], q[2] - p[2]) : Math.atan2(g.pos[0] - p[0], g.pos[2] - p[2]);
      w.yaw += angleDiff(facing, w.yaw) * damp(1.8, dt);
      w.p = p;
    }

    inside('steps', true, 2.6);
    const m = g.moon(g.pos).moon;
    inside('moon', looking(mad(add(g.pos, [0, 1.66, 0]), m, 100), 0.93) && s > -40, 3);
    inside('house', s > ROOMS[0] - 2 && s < ROOMS[ROOMS.length - 1]);
    inside('doors', s > SPOTS.door.s + 2 && s < 394);

    // The bones go round and round, where it was.
    const under = g.curios.under > 0.5;
    if (under && g.dark > 0.3) {
      this.round = (this.round ?? 2.2) + dt * 0.115;
      const c = pathAt(clamp((this.middle ??= s + 14), 430, 560)), at = (a) => add(mad(mad(c.p, c.right, Math.cos(a) * 27), c.forward, Math.sin(a) * 21), [0, 8.6 + 2.6 * Math.sin(a * 2 + 1), 0]);
      const p = at(this.round), v = sub(at(this.round + 0.02), p);
      this.bones = { p, yaw: Math.atan2(v[0], v[2]), pitch: Math.atan2(v[1], Math.hypot(v[0], v[2])), phase: this.age * 1.1 };
      this.middle += (s + 14 - this.middle) * damp(0.12, dt);
      inside('bones', looking(p, 0.72), 0.8);
    } else {
      this.bones = null;
      if (!under) this.middle = undefined;
    }

    const near = smooth(560, 604, s) * (1 - smooth(692, 716, s));
    this.choirAt += ((deep ? near : 0) - this.choirAt) * damp(deep ? 0.6 : 2.5, dt);
    inside('choir', s > 598 && s < 700, 2.2);

    // The one who follows you: only ever wanted company.
    const f = g.follower, b = this.beside, wanted = f.on && deep && g.count === 5;
    if (b.k < 0.02) b.side = g.t < -1 ? 1 : -1; // not where your own arm is in the way
    b.k += ((wanted ? 1 : 0) - b.k) * damp(wanted ? 0.7 : 3, dt);
    b.phase = Math.hypot(g.vel[0], g.vel[2]) > 0.3 ? g.stride * Math.PI + 1.2 : 0;
    // Their feet, half a step behind yours.
    const foot = Math.floor(g.stride + 0.42);
    if (foot !== b.foot && b.k > 0.5 && b.phase) g.sound.step(0.4, b.side > 0 ? 1 : 0);
    b.foot = foot;
    inside('beside', wanted && b.k > 0.8, 0.6);
    if (g.curios.seen.has('beside')) f.friend = true;
    if (b.k > 0.5) f.s = s - 9;

    const col = g.colossus, high = col.active && col.bays.length && mad(col.bays[1].data.slice(4, 7), [0, 1, 0], -20);
    inside('windows', high && dist(high, g.pos) < 260 && looking(high, 0.7), 1.2);
    inside('owners', s > SPOTS.stakes.from - 4 && s < SPOTS.stakes.to + 6);
  }

  /** Adds what shows in the dark to the frame. k is how dark it is, from half way up. */
  draw(cam, objects, glows, k, carry) {
    if (k <= 0) return;
    const g = this.game, { s } = g, eye = cam.pos, time = this.age;
    const put = (name, p, yaw = 0, a = 0, b = 0, c = 0, size = 1, who = 0, look = 1) => (objects[name] ??= []).push([...p, yaw, a, b, c, size, who, look]);
    const within = (p, r) => dist(p, eye) < r;

    if (g.phase !== 'cross') {
      // Footprints with a little light left in them, and more just behind whoever is making them.
      const lead = this.ghost.s, first = Math.ceil((s - 9) / STEP), last = Math.floor(Math.min(s + 46, PIER.end - 1) / STEP);
      for (let i = first; i <= last; i++) {
        const at = i * STEP, side = i % 2 ? 0.13 : -0.13, fresh = Math.exp(-Math.max(0, lead - at) * 0.16) * (at < lead ? 1 : 0.0);
        const fade = smooth(-9, -5, at - s) * smooth(46, 20, at - s);
        glows.push([...onPath(at, this.track(at) + side, 0.07), 0.24, k * fade * (0.10 + 0.55 * fresh) * (0.8 + 0.2 * Math.sin(time * 1.3 + i)), 5, 0, 0]);
      }
      if (this.ghost.p) {
        const near = smooth(1.5, 5, dist(this.ghost.p, eye));
        put('watcher', this.ghost.p, this.ghost.yaw, 0, this.ghost.speed ? this.ghost.phase + 0.001 : 0, 0.62 * k * near, 1, 3, 0.5);
      }
    }

    if (s > 40 && s < 420) put('house', [0, 0, 0], 0, 0, 0, k * smooth(60, 130, s) * (1 - smooth(300, 372, s)));

    if (s > 268 && s < 430) {
      const all = k * smooth(270, 293, s) * (1 - smooth(396, 420, s));
      for (const d of this.doors) {
        const come = smooth(0, 0.6, all * 1.6 - d.r);
        if (come <= 0.01 || !within(d.p, 150)) continue;
        put('frame', d.p, d.yaw);
        const cos = Math.cos(d.yaw), sin = Math.sin(d.yaw), open = d.ajar * (0.85 + 0.15 * Math.sin(time * 0.5 + d.r * 30));
        put('leaf', add(d.p, [-0.52 * cos, 0, 0.52 * sin]), d.yaw + open);
        put('beyond', add(d.p, [0.05 * sin, 0, 0.05 * cos]), d.yaw, 0, 0, come * 1.1);
        glows.push([...add(d.p, [0.25 * cos - 0.3 * sin, 1.0, -0.25 * sin - 0.3 * cos]), 2.4, come * 0.4, 3, 0, 0]);
      }
    }

    if (this.bones) put('bones', this.bones.p, this.bones.yaw, 0, this.bones.phase, this.bones.pitch);

    if (s > 540 && s < 760) {
      for (const [i, c] of this.choir.entries()) {
        const far = dist(c.p, eye);
        if (far > 95) continue;
        const face = Math.atan2(g.pos[0] - c.p[0], g.pos[2] - c.p[2]), breath = Math.sin(time * 1.15 + c.s * 0.13 + c.r);
        put('watcher', add(c.p, [0, 0.012 * breath, 0]), face + 0.1 * Math.sin(time * 0.5 + c.r * 9), 0, 0, k * (0.40 + 0.16 * breath) * smooth(0.5, 1.6, far), 0.94 + 0.1 * c.r, i * 5 + Math.floor(i / 6));
        // Each of them with a small light held where a heart would be.
        glows.push([...add(c.p, [0.2 * Math.sin(face), 1.12, 0.2 * Math.cos(face)]), 0.5, k * (0.20 + 0.12 * breath), 5, 0, 0]);
      }
    }

    const b = this.beside;
    if (b.k > 0.02) {
      const at = s + lerp(-9, 0.6, smooth(0, 1, b.k)), t = clamp(g.t + b.side * lerp(0.2, 1.2, b.k), -3, 3);
      carry(onPath(at, t), pathAt(at).yaw, b.phase, 0, 0, true, objects, glows, smooth(0.05, 0.6, b.k), 2, 1);
    }

    // Lit windows, in rows, all along the thing that walks and some way down its legs.
    const col = g.colossus;
    if (col.active) {
      for (const [j, bay] of col.bays.entries()) {
        const d = bay.data, a = [d[0], d[1], d[2]], c = [d[4], d[5], d[6]], n = [-col.dir[2], 0, col.dir[0]], half = (BAY.width / 2) * COLOSSUS.scale + 0.15;
        const row = (u, down, i) => {
          const r = Math.abs(Math.sin(i * 91.7 + j * 47.3 + down * 13.1) * 43758.5) % 1;
          if (r < 0.3) return;
          const p = add([0, 1, 2].map((q) => lerp(a[q], c[q], u)), [0, -down * COLOSSUS.scale, 0]);
          const side = (eye[0] - p[0]) * n[0] + (eye[2] - p[2]) * n[2] > 0 ? 1 : -1;
          // Now and then somebody crosses the room.
          const shut = Math.sin(time * (0.2 + r) + r * 60) > 0.93 ? 0.25 : 1;
          glows.push([...mad(p, n, side * half), 0.62, k * (0.5 + 0.5 * r) * shut, r > 0.86 ? 3 : 0, 0, 0]);
        };
        for (let i = 0; i < 15; i++) {
          row((i + 0.5) / 15, 1.15, i);
          row((i + 0.5) / 15, 2.65, i + 20);
        }
        for (let i = 0; i < 4; i++) for (const u of [0.05, 0.95]) row(u, 4.6 + i * 1.5, i * 3 + u * 7);
      }
    }

    if (s > 900) {
      for (const [i, h] of g.curios.stakes.entries()) {
        if (h.last || !within(h.p, 90)) continue;
        const face = Math.atan2(g.pos[0] - h.p[0], g.pos[2] - h.p[2]);
        // As high as the hat it is wearing.
        put('watcher', add(h.p, [0, 1.38 - BRIM[i % 6], 0]), face + 0.15 * Math.sin(time * 0.4 + h.s), 0, 0, 0.62 * k * smooth(0.4, 1.4, dist(h.p, eye)), 1, i);
      }
    }
  }

  /** Beyond the end there is only somewhere to put your feet. */
  cross(glows, from, forward, right, gone, k) {
    for (let i = 0; i * STEP < gone + 9; i++) {
      const at = i * STEP, side = i % 2 ? 0.14 : -0.14, near = Math.abs(at - gone);
      glows.push([...mad(mad(from, forward, at), right, side), 0.3 + 0.25 * Math.exp(-near * 1.5), k * (0.10 + 0.9 * Math.exp(-near * 0.7)) * smooth(9, 2, at - gone), 5, 0, 0]);
    }
  }
}

