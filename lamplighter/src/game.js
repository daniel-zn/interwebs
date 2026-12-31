// The walk itself: where you are, what the bridges do about it, and a description of each frame to draw.
import { Colossus } from './colossus.js';
import { Curios, TUNE } from './curios.js';
import { TRACK } from './dark.js';
import {
  add, angleDiff, basis as basisMatrix, cameraBasis, clamp, cross, damp, dist, dot, ease, lerp, mad, mix3, norm, smooth, sub,
} from './math.js';
import { GRIP, dip } from './people.js';
import { BAY, COLOSSUS, HALF_WIDTH, LAMPS, PATH_END, PATH_START, PIER, PLACES, TWIN, curveAt, onPath, pathAt, project } from './world.js';

const EYE = 1.66;
const WALK = 3.0, RUN = 5.9;
const TITLE_FOV = 24.8 * Math.PI / 180, WALK_FOV = 62 * Math.PI / 180;
const DIVE = 7.5;

const LINES = {
  begin: 'Seven lamps to the end of the bridge.',
  lamps: [
    'Someone else is walking tonight.',
    'They stop when you stop.',
    'Not every bridge is a bridge.',
    'They have come to see the light.',
    'Don’t look back.',
    'Stand still. Let it pass.',
    'There. Look.',
  ],
  falls: ['You fall for a long time.', 'Down is only more bridge.', 'The bridge has you.', 'You could stop doing that.'],
  end: 'Your turn to wait.',
  more: 'You would see more with the light out.',
  leave: 'They only wanted somebody to put it out.',
};
const LOGGED = 3; // metres between notes of where you walked
const MELODY = TUNE.filter((n) => n !== null);

export class Game {
  constructor(world, sound, ui, { calm = false } = {}) {
    this.world = world;
    this.sound = sound;
    this.ui = ui;
    this.calm = calm; // no bobbing or shaking
    this.time = 0;
    this.colossus = new Colossus();
    this.falls = 0;
    this.last = ui.recall?.() ?? null; // the way you went last time
    this.log = [];
    this.pos = onPath(0, 0);
    this.curios = new Curios(this);
    this.reset();
  }

  reset() {
    this.phase = 'title';
    this.clock = 0;
    this.s = 0;
    this.t = 0;
    this.pos = onPath(0, 0);
    this.vel = [0, 0, 0];
    this.yaw = 0;
    this.pitch = 0;
    this.look = [0, 0];
    this.stride = 0;
    this.bob = 0;
    this.dip = 0;
    this.shake = 0;
    this.raise = 0;
    this.swing = { x: 0, z: 0, vx: 0, vz: 0 };
    this.lag = [0, 0];
    this.sure = { s: 0, t: 0, yaw: 0, pitch: 0, flame: 1, dark: 0 };
    this.checkpoint = 0;
    this.lamps = LAMPS.map((l) => ({ ...l, lit: 0, heat: 0, on: false }));
    this.count = 0;
    this.pulse = { p: [0, 0, 0], r: 0, k: 0 };
    this.wave = [0, 0, 0, -1];
    this.fade = [0, 0, 0, 1];
    this.mood = {};
    this.other = { u: 14, speed: 0, phase: 0, light: 0, yaw: 0 };
    this.watchers = this.world.watchers.map((w) => ({
      ...w, yaw: w.group === 'nave' ? pathAt(w.s).yaw - w.outward * Math.PI / 2 : 0, ash: 0, shown: 0,
    }));
    this.follower = { s: 0, on: false, ash: 0, wait: 0, friend: false };
    this.keeper = { yaw: pathAt(PIER.end).yaw, lit: 0 };
    this.snuff = null;
    this.colossus.stop();
    this.passage = 'idle';
    this.placed = -1;
    this.flash = 0;
    this.pale = 0;
    this.wasPale = false;
    this.ui?.pale?.(false);
    this.toll = 9;
    this.flicker = 1;
    this.out = false; // the lantern, put out
    this.flame = 1;
    this.dark = 0; // how far your eyes have got used to it
    this.crossed = 0;
    this.gone = 0;
    this.away = false; // left the other way
    this.gutter = 0; // the flame ducking, as if at a draught
    this.lure = 9;
    this.lesson = 0;
    this.nudged = false;
    this.told = 0;
    this.tried = false;
    if (this.log.filter((t) => t !== undefined).length > 60) this.last = this.track();
    this.log = [];
    this.striking = 0;
    this.lanternAt = null;
    this.timers = [];
    this.closing = false;
    this.curios.reset();
    this.ui.reset?.();
  }

  /** Dev and tests: start walking at s with the lamps before it lit. */
  skipTo(s) {
    this.phase = 'walk';
    this.clock = 0;
    this.fade = [0, 0, 0, 0];
    this.s = s;
    this.pos = onPath(s, 0);
    this.yaw = pathAt(s).yaw;
    for (const [i, l] of this.lamps.entries()) {
      if (l.s < s - 4) {
        Object.assign(l, { lit: 1, heat: 1, on: true });
        this.count = i + 1;
        this.checkpoint = l.s;
      }
    }
    if (this.count >= 5) this.lamps.forEach((l, i) => i < 5 && Object.assign(l, { lit: 0, on: false }));
    this.curios.skip(s);
    this.placed = PLACES.findLastIndex((p) => p.s <= s);
  }

  begin() {
    if (this.phase !== 'title') return false;
    this.phase = 'dive';
    this.clock = 0;
    this.fade[3] = 0;
    this.sound.begin();
    this.ui.begin();
    return true;
  }

  // ---------------------------------------------------------------- update
  update(dt, input) {
    this.steady();
    this.time += dt;
    this.clock += dt;
    this[this.phase](dt, input);
    this.weather(dt);
    this.lights(dt);
    if (this.phase !== 'title') {
      this.company(dt);
      this.curios.update(dt);
    }
    if (this.flash > 0) this.flash = Math.max(0, this.flash - dt / 1.6);
    this.lantern(dt, input);
    this.sound.frame?.({
      time: this.time, dt, phase: this.phase, mood: this.mood.bright, speed: Math.hypot(this.vel[0], this.vel[2]),
      fall: this.phase === 'fall' ? clamp(-this.vel[1] / 40) : 0, nave: this.inNave(), over: this.colossus.over(this.pos), raise: this.raise,
      follow: this.followNear(), pale: this.pale, under: this.curios.under, water: this.phase === 'walk' ? this.curios.level : -70,
      dark: this.dark, choir: this.curios.dark.choirAt, great: this.phase === 'cross' ? 1 : smooth(780, 1080, this.s), ending: this.fade[3],
    });
  }

  /** Should a number ever get lost on the way, you are put back where you last stood instead of nowhere for good. */
  steady() {
    const all = [this.s, this.t, this.yaw, this.pitch, this.raise, this.stride, this.bob, this.dip, this.shake, this.flame, this.dark, ...this.pos, ...this.vel, ...this.lag, ...Object.values(this.swing)];
    if (all.every(Number.isFinite)) {
      if (this.phase === 'walk') Object.assign(this.sure, { s: this.s, t: this.t, yaw: this.yaw, pitch: this.pitch, flame: this.flame, dark: this.dark });
      return;
    }
    Object.assign(this, { ...this.sure, vel: [0, 0, 0], lag: [0, 0], raise: 0, stride: 0, bob: 0, dip: 0, shake: 0 });
    this.pos = onPath(this.s, this.t);
    this.swing = { x: 0, z: 0, vx: 0, vz: 0 };
  }

  /** Height of the bridge where you are. */
  base() {
    return pathAt(this.s).p[1];
  }

  /** Says where you are, the first time you get there. */
  arrive() {
    const at = PLACES.findLastIndex((p) => p.s <= this.s), next = this.placed + 1;
    if (at <= this.placed) return;
    // The other side only has a name if you went through the door. Some places have to wait for their lamp.
    if (at === 2 && !this.curios.beyond) return;
    if ((at === 4 && this.count < 4) || (at === 5 && this.count < 5) || (at === 6 && this.count < 6)) return;
    this.placed = Math.max(at, next);
    this.ui.place?.(PLACES[at].name);
  }

  inNave() {
    const n = this.world.nave;
    return smooth(n[0] - 12, n[0] + 4, this.s) * (1 - smooth(n[n.length - 1], n[n.length - 1] + 14, this.s));
  }

  title(dt) {
    this.fade[3] = Math.max(0, this.fade[3] - dt / 2.4);
  }

  dive() {
    if (this.clock < DIVE) return;
    this.phase = 'walk';
    this.clock = 0;
    this.yaw = 0;
    this.pitch = -0.03;
    this.ui.line(LINES.begin, 6, 3.5);
    this.ui.walking();
  }

  walk(dt, input) {
    this.steer(dt, input);
    const { forward, right } = cameraBasis(this.yaw, 0);
    const { under } = this.curios;
    const slow = this.passage === 'near' && this.colossus.over(this.pos) > 0.5 ? 0.8 : 1 - 0.2 * under;
    const top = (input.run ? RUN : WALK) * slow;
    const want = add([forward[0] * input.move[0] * top, 0, forward[2] * input.move[0] * top], [right[0] * input.move[1] * top * 0.85, 0, right[2] * input.move[1] * top * 0.85]);
    const k = damp((input.move[0] || input.move[1] ? 7 : 9) * (1 - 0.65 * under), dt);
    this.vel[0] += (want[0] - this.vel[0]) * k;
    this.vel[2] += (want[2] - this.vel[2]) * k;
    // Hesitate at the edge, so nobody falls by accident.
    const c = pathAt(this.s);
    const out = (this.vel[0] * c.right[0] + this.vel[2] * c.right[2]) * Math.sign(this.t);
    if (out > 0) {
      const hold = -Math.sign(this.t) * out * 0.62 * smooth(2.5, 3.2, Math.abs(this.t));
      this.vel[0] += c.right[0] * hold;
      this.vel[2] += c.right[2] * hold;
    }
    const next = [this.pos[0] + this.vel[0] * dt, 0, this.pos[2] + this.vel[2] * dt];
    // Lamp posts are solid.
    for (const l of this.lamps) {
      const dx = next[0] - l.base[0], dz = next[2] - l.base[2], d = Math.hypot(dx, dz);
      if (d < 0.38 && d > 1e-4) {
        next[0] = l.base[0] + (dx / d) * 0.38;
        next[2] = l.base[2] + (dz / d) * 0.38;
      }
    }
    for (const o of this.curios.solid) {
      const dx = next[0] - o.p[0], dz = next[2] - o.p[2], d = Math.hypot(dx, dz);
      if (d < o.r && d > 1e-4) {
        next[0] = o.p[0] + (dx / d) * o.r;
        next[2] = o.p[2] + (dz / d) * o.r;
      }
    }
    let r = project(next, this.s);
    if (under > 0.2 && Math.abs(r.t) > HALF_WIDTH) {
      // The water holds you up.
      r = { ...r, t: Math.sign(r.t) * HALF_WIDTH };
      const q = mad(r.c.p, r.c.right, r.t);
      next[0] = q[0];
      next[2] = q[2];
    }
    this.s = r.s;
    this.t = r.t;
    this.pos = [next[0], r.c.p[1], next[2]];
    if (Math.abs(this.t) > HALF_WIDTH + 0.2 || this.s > PATH_END + 0.25 || this.s < PATH_START - 0.25) {
      this.phase = 'fall';
      this.clock = 0;
      this.drop = 1;
      this.sunk = 0;
      this.vel[1] = -0.5;
      this.falls++;
      this.sound.slip();
      return;
    }

    // Steps: two to a stride.
    const speed = Math.hypot(this.vel[0], this.vel[2]);
    const pace = 0.68 + 0.075 * speed;
    const before = Math.floor(this.stride);
    this.stride += (speed * dt) / pace;
    if (Math.floor(this.stride) !== before && speed > 0.4) this.sound.step(speed / WALK, Math.floor(this.stride) % 2);
    this.bob += (clamp(speed / WALK, 0, 1.5) - this.bob) * damp(6, dt);
    this.dip *= 1 - damp(4, dt);

    this.log[Math.round((this.s - PATH_START) / LOGGED)] = this.t;
    this.arrive();
    this.tryLamps(dt);
    this.events(dt);
    if (this.count === 7 && this.s > PIER.end - 3.1) {
      if (this.out && !this.striking) this.leave();
      else this.finish();
    }
  }

  /** The way you walked, with the gaps filled in. */
  track() {
    let t = 0;
    return Array.from({ length: TRACK }, (_, i) => (t = this.log[i] ?? t));
  }

  steer(dt, input) {
    this.yaw -= input.look[0];
    this.pitch = clamp(this.pitch - input.look[1], -1.45, 1.45);
    this.lag[0] = clamp(this.lag[0] + input.look[0] * 0.55, -0.16, 0.16) * (1 - damp(7, dt));
    this.lag[1] = clamp(this.lag[1] + input.look[1] * 0.5, -0.12, 0.12) * (1 - damp(7, dt));
    this.swing.vz -= input.look[0] * 3.2;
    this.shake *= 1 - damp(1.6, dt);
  }

  // ---------------------------------------------------------------- lamps and what follows from them
  tryLamps(dt) {
    this.reaching = 0;
    for (const [i, l] of this.lamps.entries()) {
      if (l.on || i !== this.count) continue;
      const d = Math.hypot(this.pos[0] - l.base[0], this.pos[2] - l.base[2]);
      if (d < 3.7 && this.out) {
        if (!this.striking && !(this.told > this.time)) {
          this.told = this.time + 14;
          this.ui.teach?.('flame');
        }
        continue;
      }
      if (d > 3.7) {
        l.heat = Math.max(0, l.heat - dt);
        continue;
      }
      if (l.heat === 0) this.sound.reach();
      this.reaching = 1;
      l.heat += dt / 1.5;
      if (l.heat >= 1) this.lightLamp(i);
    }
  }

  lightLamp(i) {
    const l = this.lamps[i];
    l.on = true;
    this.count = i + 1;
    this.checkpoint = l.s;
    if (i) this.ui.keep?.(this.track());
    this.pulse = { p: [...l.light], r: 0, k: 1.5 };
    this.sound.lamp(i);
    this.ui.lamps(this.lamps.map((x) => x.on));
    this.ui.line(LINES.lamps[i], 6, 1.6);
    if (i === 2) {
      // The red comes back.
      if (this.curios.beyond) this.sound.through(false);
      this.curios.beyond = false;
      this.after(2.6, () => {
        this.passage = 'far';
        this.sound.groan();
      });
    }
    if (i === 3) this.sound.drain();
    if (i === 4) this.after(3.5, () => { this.snuff = { next: 0, wait: 0 }; });
    if (i === 4) Object.assign(this.follower, { on: true, s: l.s - 26, ash: 0, wait: 0 });
    if (i === 5) {
      this.follower.on = false;
      this.after(2.2, () => {
        if (this.passage === 'waiting') this.passage = 'near';
        this.sound.groan();
      });
    }
    if (i === 6) {
      this.snuff = null;
      this.after(1.4, () => {
        this.wave = [...l.light, 0];
        this.sound.finale();
        this.lamps.forEach((x, k) => this.after((6 - k) * 0.35, () => {
          x.on = true;
          this.ui.lamps(this.lamps.map((y) => y.on));
        }));
      });
    }
  }

  after(seconds, fn) {
    (this.timers ??= []).push({ at: this.time + seconds, fn });
  }

  events(dt) {
    // The lamps behind you go out, oldest first; the last one only once you've left it.
    if (this.snuff) {
      this.snuff.wait -= dt;
      const l = this.lamps[this.snuff.next];
      if (this.snuff.wait <= 0 && (this.snuff.next < 4 || this.s > l.s + 16)) {
        l.on = false;
        this.sound.snuff(this.snuff.next, (this.s - l.s) / 100);
        this.ui.lamps(this.lamps.map((x) => x.on));
        this.snuff.wait = 2.1;
        if (++this.snuff.next > 4) this.snuff = null;
      }
    }
    // Nobody is told twice how to put the lantern out.
    if (!this.tried && !this.out && this.count > 0 && !this.reaching) {
      this.lesson += dt;
      if (this.lesson > 9.5 && this.lesson - dt <= 9.5) this.ui.teach?.('douse');
      if (this.lesson > 60 && this.s > 171 && this.s < 270 && !this.nudged) {
        this.nudged = true;
        this.ui.line(LINES.more, 6);
        this.ui.teach?.('douse');
      }
    }
    // Where there is something to see in the dark, the flame ducks now and then, as if somebody had breathed on it.
    this.lure -= dt * (this.curios.dark.calls() && !this.out ? 1 : 0);
    if (this.lure < 0) {
      this.lure = 15 + 6 * Math.random();
      this.gutter = 1;
      this.sound.beckon();
    }
    // Far bell, for as long as there is someone to ring it.
    this.toll -= dt;
    if (this.toll < 0 && this.count < 5 && this.pale < 0.5 && this.curios.under < 0.5 && !this.out) {
      this.toll = 26 + 14 * Math.random();
      this.sound.bell();
    }
  }

  /** Can you see this point? A little generous. */
  sees(p, spread = 0.55) {
    const d = norm(sub(p, this.pos));
    return dot(d, cameraBasis(this.yaw, 0).forward) > spread;
  }

  followNear() {
    if (!this.follower.on || this.follower.ash > 0 || this.follower.friend) return 0;
    return clamp(1 - (this.s - this.follower.s - 6) / 22);
  }

  // Everyone and everything else on the bridges.
  company(dt) {
    if (this.timers) {
      const due = this.timers.filter((x) => x.at <= this.time);
      this.timers = this.timers.filter((x) => x.at > this.time);
      due.forEach((x) => x.fn());
    }

    // The other walker keeps pace, one bridge over.
    const o = this.other, last = TWIN.to - TWIN.from - 6;
    o.light += ((this.count >= 1 && this.s < TWIN.to + 6 ? 1 : 0) - o.light) * damp(0.9, dt);
    const lead = lerp(58, 7, smooth(46, 215, this.s));
    const goal = clamp(this.s + lead - TWIN.from, 10, last);
    const pace = clamp((goal - o.u) * 1.6, -5, 6.5);
    o.speed += (pace - o.speed) * damp(3, dt);
    if (Math.abs(o.speed) < 0.06) o.speed = 0;
    o.u = clamp(o.u + o.speed * dt, 2, last);
    o.phase += Math.abs(o.speed) * dt * 4.2;
    const c = curveAt(this.world.twinNodes, 0, BAY.length, o.u);
    o.p = c.p;
    // Standing still, they turn to look at you.
    const facing = Math.abs(o.speed) > 0.3 ? c.yaw + (o.speed < 0 ? Math.PI : 0) : Math.atan2(this.pos[0] - c.p[0], this.pos[2] - c.p[2]);
    o.yaw += angleDiff(facing, o.yaw) * damp(1.4, dt);

    for (const w of this.watchers) {
      const want = w.group === 'pale' ? this.curios.beyond : w.group === 'end' ? this.count === 7 : this.count >= 4 && this.count < 7;
      w.shown += ((want ? 1 : 0) - w.shown) * damp(1.2, dt);
      if (w.group !== 'end' && w.ash < 1 && this.count >= 7) w.ash = Math.min(1, w.ash + dt * 0.5);
      if (w.shown < 0.01) continue;
      const toYou = Math.atan2(this.pos[0] - w.p[0], this.pos[2] - w.p[2]);
      if (w.group !== 'nave') w.yaw += angleDiff(toYou, w.yaw) * damp(0.8, dt);
      else {
        // In the nave they face the drop, and turn only once you've gone by and aren't looking.
        if (this.s > w.s + 1.5 && !this.sees(w.p, 0.3)) w.yaw += angleDiff(toYou, w.yaw) * damp(2.5, dt);
        const d = dist(w.p, this.pos);
        if (this.raise > 0.6 && !this.reaching && d < 6 && this.sees(w.p, 0.6)) {
          if (w.ash === 0) this.sound.whisper(this.panOf(w.p));
          w.ash = Math.max(w.ash, 0.02);
        }
      }
      if (w.ash > 0) w.ash = Math.min(1, w.ash + dt * 0.42);
    }

    // Somebody behind you, who only comes closer while you aren't looking.
    const f = this.follower;
    if (f.on && this.phase === 'walk') {
      const p = onPath(f.s, 0);
      const seen = this.sees(p, 0.35) && this.s - f.s < 45;
      f.seen = seen;
      if (f.ash > 0) {
        f.ash += dt * 0.6;
        if (f.ash >= 1) {
          f.wait += dt;
          if (f.wait > 9 && !this.sees(p, -0.2)) Object.assign(f, { ash: 0, wait: 0, s: this.s - 30 });
        }
      } else if (!seen) {
        const gap = this.s - f.s;
        if (gap > 7) f.s += Math.min(gap - 7, dt * (gap > 24 ? 8 : 4.1));
      } else if (this.raise > 0.6 && dist(p, this.pos) < 12) {
        f.ash = 0.02;
        this.sound.whisper(this.panOf(p));
      }
    }

    // The bridge that walks.
    const col = this.colossus;
    if (!col.active) {
      if (this.count < 3 && this.s > 262 && this.s < 440) {
        // Until the third lamp it only stands there among the others.
        col.start(this.world.standing.origin, this.world.standing.dir, 0);
        this.passage = 'standing';
      } else if (this.count === 5 && this.s > LAMPS[4].s + 44 && this.passage !== 'near' && this.phase === 'walk') {
        const at = pathAt(COLOSSUS.s);
        col.start(at.p, at.right, -COLOSSUS.bays * BAY.length * COLOSSUS.scale - 68);
        this.passage = 'waiting';
      }
    }
    const landed = col.update(dt, this.passage === 'far' || this.passage === 'near', this.time);
    if (col.active && this.passage === 'far' && col.x > 330) {
      col.stop();
      this.passage = 'idle';
    }
    if (col.active && this.passage === 'near' && col.x > 250) {
      col.stop();
      this.passage = 'gone';
    }
    for (const { p } of landed) {
      const d = Math.hypot(p[0] - this.pos[0], p[2] - this.pos[2]);
      this.shake = Math.min(1, this.shake + 1.1 / (1 + (d / 42) ** 2));
      this.sound.boom(d, this.panOf(p));
    }
  }

  panOf(p) {
    const d = norm(sub(p, this.pos));
    return clamp(dot(d, cameraBasis(this.yaw, 0).right), -1, 1);
  }

  // ---------------------------------------------------------------- falling
  fall(dt, input) {
    this.steer(dt, input);
    const y0 = pathAt(this.checkpoint).p[1];
    if (this.drop === 1) {
      this.vel[1] = Math.max(-46, this.vel[1] - 13 * dt);
      this.pos = mad(this.pos, this.vel, dt);
      const deep = y0 - this.pos[1], sea = this.base() + this.curios.level;
      this.fade = [0.004, 0, 0, smooth(70, 150, deep)];
      if (this.curios.level > -66 && this.pos[1] < sea) {
        // Into the water, where falling turns to sinking.
        if (!this.sunk) this.sound.surface(true);
        this.sunk += dt;
        this.vel = this.vel.map((v, k) => lerp(v, k === 1 ? -3 : 0, damp(3, dt)));
        this.fade[3] = smooth(0.8, 2.6, this.sunk);
      }
      if (deep > 150 || this.sunk > 2.7) {
        this.drop = 2;
        this.clock = 0;
        this.ui.line(LINES.falls[Math.min(this.falls - 1, LINES.falls.length - 1)], 4.5);
        const c = pathAt(this.checkpoint + 1.5);
        this.s = this.checkpoint + 1.5;
        this.t = 0;
        this.pos = add(c.p, [0, 118, 0]);
        this.yaw += angleDiff(c.yaw, this.yaw) * 0.6;
        this.vel = [0, -34, 0];
      }
      return;
    }
    if (this.drop === 2) {
      this.pos[1] = pathAt(this.s).p[1] + 118;
      if (this.clock > 2.2) this.drop = 3;
      return;
    }
    // Out of the red, back onto the same bridge.
    this.fade[3] = Math.max(0, this.fade[3] - dt * 0.9);
    const c = pathAt(this.s), up = this.pos[1] - c.p[1];
    this.vel[1] = -Math.min(34, 2.2 + up * 0.8);
    this.pos[1] += this.vel[1] * dt;
    this.pitch += (-0.9 * smooth(4, 40, up) - this.pitch) * damp(0.8, dt);
    if (this.pos[1] <= c.p[1]) {
      this.pos = [...c.p];
      this.vel = [0, 0, 0];
      this.dip = 0.75;
      this.phase = 'walk';
      this.fade[3] = 0;
      this.sound.land();
    }
  }

  // ---------------------------------------------------------------- the end
  finish() {
    this.phase = 'end';
    this.clock = 0;
    this.vel = [0, 0, 0];
    this.sound.keeper();
    this.from = { yaw: this.yaw, pitch: this.pitch, pos: [...this.pos] };
    this.curios.moveCat(this.curios.last);
    this.curios.cat.ash = 0;
    const c = pathAt(PIER.end);
    this.from.turn = angleDiff(Math.atan2(c.p[0] - this.pos[0], c.p[2] - this.pos[2]), this.yaw);
  }

  end(dt) {
    // The one at the end turns round, and takes the light from you.
    const c = pathAt(PIER.end), t = this.clock;
    const face = Math.atan2(this.pos[0] - c.p[0], this.pos[2] - c.p[2]);
    this.keeper.yaw += angleDiff(face, this.keeper.yaw) * damp(1.3 * smooth(0.6, 2.5, t), dt);
    const k = ease(clamp(t / 2.4));
    this.yaw = this.from.yaw + this.from.turn * k;
    this.pitch = lerp(this.from.pitch, -0.02, k);
    this.bob *= 1 - damp(4, dt);
    this.reaching = t > 1.6 && t < 6 ? 1 : 0;
    if (t > 4.2 && !this.keeper.on) {
      this.keeper.on = true;
      this.pulse = { p: add(c.p, [0, 1.2, 0]), r: 0, k: 1.8 };
      this.sound.lamp(6);
      this.ui.line(LINES.end, 5);
    }
    this.keeper.lit += ((this.keeper.on ? 1 : 0) - this.keeper.lit) * damp(1.8, dt);
    this.fade = [1, 0.93, 0.9, smooth(5.4, 7.2, t)];
    if (t > 7.4) {
      this.phase = 'outro';
      this.clock = 0;
    }
  }

  // Or, with the lantern out, there is nothing to take, and nobody has to stay.
  leave() {
    this.phase = 'cross';
    this.clock = 0;
    this.vel = [0, 0, 0];
    this.out = true;
    this.curios.notice('eyes');
    this.ui.line(LINES.leave, 6, 1.4);
    this.sound.leave();
    const { moon } = this.moon(this.pos), turn = Math.atan2(moon[0], moon[2]);
    this.from = { yaw: this.yaw, pitch: this.pitch, pos: [...this.pos], heading: turn, turn: angleDiff(turn, this.yaw), forward: [Math.sin(turn), 0, Math.cos(turn)] };
    this.gone = 0;
  }

  cross(dt) {
    const t = this.clock, f = this.from, k = ease(clamp(t / 3.2)), c = pathAt(Math.min(PATH_END, this.s)), { moon } = this.moon(this.pos);
    this.yaw = f.yaw + f.turn * k;
    this.pitch = lerp(f.pitch, Math.asin(moon[1]) * 0.72, k);
    this.keeper.yaw += angleDiff(f.heading, this.keeper.yaw) * damp(1.2, dt);
    this.crossed = smooth(5, 25, t);
    const speed = 1.9 * smooth(2.4, 4.2, t);
    this.gone += speed * dt;
    this.vel = f.forward.map((v) => v * speed);
    // Along what is left of the bridge, and then on.
    this.s = Math.min(PATH_END, this.s + speed * dt);
    this.t *= 1 - damp(0.8 * smooth(2.4, 4, t), dt);
    const p = this.s < PATH_END ? add(mad(c.p, c.right, this.t), [0, 0, 0]) : mad(this.pos, this.vel, dt);
    this.pos = [p[0], pathAt(this.s).p[1], p[2]];
    const before = Math.floor(this.stride);
    this.stride += (speed * dt) / 0.72;
    if (Math.floor(this.stride) !== before) {
      if (this.s < PATH_END) this.sound.step(speed / WALK, before % 2);
      else this.sound.chime(MELODY[(this.feet = (this.feet ?? -1) + 1) % MELODY.length], before % 2 ? 0.2 : -0.2);
    }
    this.bob += (clamp(speed / WALK) - this.bob) * damp(3, dt);
    this.fade = [0, 0, 0, smooth(23, 27, t)];
    if (t < 27.4) return;
    this.phase = 'outro';
    this.clock = 0;
    this.away = true;
    this.feet = undefined;
    Object.assign(this, { out: false, flame: 1, dark: 0, crossed: 0, s: PIER.end, t: 0, vel: [0, 0, 0], pos: pathAt(PIER.end).p });
    this.sound.home();
  }

  outro() {
    this.fade = [...(this.away ? [0, 0, 0] : [1, 0.93, 0.9]), 1 - smooth(0, this.away ? 5 : 2.6, this.clock)];
    this.keeper.lit = this.away ? 0 : 1;
    if (this.clock > (this.away ? 11 : 9) && !this.closing) {
      this.closing = true;
      this.ui.keep?.(this.track());
      this.ui.ending(this.curios.list(), this.away);
    }
  }

  again() {
    if (this.phase !== 'outro') return;
    this.reset();
    this.sound.reset();
  }

  // ---------------------------------------------------------------- light and weather
  weather(dt) {
    const m = this.mood;
    let bright = 1, far = 325, power = 2.1, to = 0.09, from = -0.62;
    const { beyond, under, level, drain } = this.curios;
    if (this.phase === 'title') [far, power, from, to] = [530, 3, -0.235, 0.075];
    else if (beyond) [bright, far] = [0.95, 135];
    else if (under > 0.5) [bright, far, power, from, to] = [0.62, 74, 1.35, -0.95, 0.75];
    else if (this.count === 3 && drain < 0 && level > -40) [bright, far] = [0.82, 240];
    else if (this.count === 5) [bright, far] = [0.36, 165];
    else if (this.count === 6) [bright, far] = [0.8, 270];
    else if (this.count === 7) [bright, far] = [1.1, 360];
    else if (this.count === 4) [bright, far] = [0.86, 255];
    bright *= 1 - 0.35 * this.inNave();
    if (this.out) [far, power] = under > 0.5 ? [120, 1.3] : [620, 1.7];
    const target = { bright, dist: far, power, from, to, glow: this.phase === 'title' ? 0.34 : 0.42 };
    const rate = this.phase === 'title' ? 1 : this.phase === 'dive' ? damp(0.75 * smooth(0.5, 3, this.clock), dt) : damp(this.count === 7 ? 0.25 : 0.4, dt);
    const quick = under > 0.5 || beyond || this.dark > 0 ? damp(1.5, dt) : 0;
    this.pale += ((beyond ? 1 : 0) - this.pale) * damp(beyond ? 5 : 0.8, dt);
    if (this.pale < 0.002) this.pale = 0;
    if ((this.pale > 0.5 && this.dark < 0.4) !== this.wasPale) this.ui.pale?.(this.wasPale = !this.wasPale);
    for (const k in target) m[k] = m[k] === undefined ? target[k] : lerp(m[k], target[k], Math.max(rate, quick));
  }

  lights(dt) {
    for (const l of this.lamps) l.lit += ((l.on ? 1 : 0) - l.lit) * damp(l.on ? 3 : 5, dt);
    this.pulse.r += dt * (9 + this.pulse.r * 0.95);
    this.pulse.k *= 1 - damp(0.62, dt);
    if (this.pulse.k < 0.004) this.pulse.k = 0;
    if (this.wave[3] >= 0) this.wave[3] += dt * (28 + this.wave[3] * 0.22);
    const n = Math.sin(this.time * 9.1) * 0.5 + Math.sin(this.time * 14.7 + 2) * 0.3 + Math.sin(this.time * 23.9) * 0.2;
    // With someone right behind you, the flame struggles.
    const scare = this.followNear();
    this.flicker = (1 + n * (0.045 + 0.2 * scare) - scare * 0.25) * this.flame * (1 - 0.72 * Math.sin(Math.PI * Math.min(1, this.gutter)) ** 2);
    this.gutter = Math.max(0, this.gutter - dt / 1.5);

    if (this.striking > 0 && (this.striking -= dt) <= 0) {
      this.striking = 0;
      this.out = false;
    }
    this.flame += ((this.out ? 0 : 1) - this.flame) * damp(this.out ? 9 : 2.6, dt);
    if (this.out && this.flame < 0.01) this.flame = 0;
    this.dark += ((this.out ? 1 : 0) - this.dark) * damp(this.out ? 1.1 * (1.2 - this.flame) : 2.4, dt);
    if (this.out && this.dark > 0.99) this.dark = 1;
    if (!this.out && this.dark < 0.005) this.dark = 0;
  }

  /** Blow the lantern out, or strike a match and light it again. */
  douse() {
    if (this.phase !== 'walk' || this.striking > 0 || this.reaching) return false;
    if (this.out) {
      this.striking = 0.75;
      this.sound.match();
    } else {
      this.out = true;
      this.sound.douse();
      if (!this.tried) {
        this.tried = true;
        this.after(6.5, () => this.out && this.ui.teach?.('light'));
      }
    }
    this.lure = 14;
    return true;
  }

  /** What there is to see by in the dark: where it is, how big, and its eyes. */
  moon(here) {
    const last = pathAt(PATH_END), end = mad(last.p, last.forward, 420), k = clamp(this.s / PATH_END), c = this.crossed;
    const to = norm([end[0] - here[0], 0, end[2] - here[2]]);
    const blink = this.curios.cat.blink < 0 ? 0.06 : 1;
    const open = (0.02 + 0.26 * smooth(120, 420, this.s) + 0.34 * smooth(420, 860, this.s) + 0.36 * smooth(860, 1090, this.s)) * blink;
    return {
      moon: [...norm([to[0], (0.27 + 0.07 * k) * (1 - 0.3 * c), to[2]]), 0.105 + 0.10 * k + 0.62 * c * c],
      lids: [open, 0.1 + 0.9 * smooth(0.25, 1, c), smooth(870, 1075, this.s) * blink, smooth(230, 640, this.s)],
    };
  }

  /** The lantern hangs from your hand and swings when you do. */
  lantern(dt, input) {
    const raised = this.reaching || (this.phase === 'walk' && input.raise) ? 1 : 0;
    // Brought up into view as the walk begins.
    this.drawn = this.phase === 'title' || this.phase === 'dive' ? 0 : this.phase === 'cross' ? this.drawn : Math.min(1, (this.drawn ?? 1) + (1.02 - (this.drawn ?? 1)) * damp(2.6, dt));
    if (this.phase === 'cross' && this.clock > 1.8) this.drawn = Math.max(0, this.drawn - this.drawn * damp(3.6, dt) - dt * 0.03); // set down, and left
    this.raise += (raised - this.raise) * damp(raised ? 4.5 : 3, dt);
    const w = this.swing, h = Math.min(dt, 0.033);
    const drive = this.bob * (this.calm ? 0.4 : 1);
    const up = this.phase === 'fall' ? clamp(-this.vel[1] / 34) : 0;
    const ax = -34 * (1 - 1.2 * up) * Math.sin(w.x) - 1.9 * w.vx + Math.cos(this.stride * Math.PI * 2) * drive * 3 + up * (30 * (2.1 - w.x) * 0.3 + Math.sin(this.time * 19) * 14);
    const az = -34 * Math.sin(w.z) - 1.9 * w.vz + Math.cos(this.stride * Math.PI) * drive * 3.6 + up * Math.sin(this.time * 13) * 12 + Math.sin(this.time * 0.9) * 0.5;
    w.vx += ax * h;
    w.vz += az * h;
    const before = w.z;
    w.x = clamp(w.x + w.vx * h, -0.7, 2.3);
    w.z = clamp(w.z + w.vz * h, -0.9, 0.9);
    if (Math.abs(before) > 0.05 && Math.sign(w.vz) !== Math.sign(this.lastVz ?? 0)) this.sound.creak(Math.abs(w.z));
    this.lastVz = w.vz;
  }

  // ---------------------------------------------------------------- the camera
  camera(aspect, pointer) {
    const eye = add(this.pos, [0, EYE, 0]);
    if (this.phase === 'title' || this.phase === 'dive') {
      const sway = this.calm ? 0 : 1;
      const wide = clamp((aspect - 0.8) / 1.2);
      const home = [95 + Math.sin(this.time * 0.11) * 0.7 * sway, 7.3 + Math.sin(this.time * 0.17) * 0.35 * sway + pointer[1] * 0.9, 3.2 - 6 * wide + Math.sin(this.time * 0.09) * 1.1 * sway + pointer[0] * -1.6];
      const cam = { pos: home, yaw: -Math.PI / 2, pitch: 0, roll: 0, fov: TITLE_FOV };
      if (this.phase === 'title') return cam;
      // Down out of the painting and in behind the eyes.
      const t = ease(clamp(this.clock / DIVE));
      const a = home, b = [38, 6.4, -3], c = [5.5, 3.3, -11], d = eye, m = 1 - t;
      const p = [0, 1, 2].map((k) => m ** 3 * a[k] + 3 * m * m * t * b[k] + 3 * m * t * t * c[k] + t ** 3 * d[k]);
      const at = sub(add(this.pos, [0, 1.35, 0]), p), l = Math.hypot(at[0], at[2]);
      const w = smooth(0.62, 0.97, t), v = smooth(0, 0.3, t);
      const yawAt = l > 0.02 ? Math.atan2(at[0], at[2]) : 0;
      const yaw = lerp(lerp(-Math.PI / 2, yawAt, v), 0, w);
      return { pos: p, yaw, pitch: lerp(lerp(0, Math.atan2(at[1], l), v), -0.03, w), roll: 0, fov: lerp(TITLE_FOV, WALK_FOV, smooth(0.1, 0.95, t)) };
    }
    if (this.phase === 'outro') {
      // Back out into the painting.
      const c = pathAt(PIER.end), t = this.calm ? 1 : 1 - (1 - clamp(this.clock / 26)) ** 2.6;
      const left = [-c.right[0], 0, -c.right[2]];
      const look = add(c.p, [0, 1.2, 0]);
      const p = add(mad(mad(c.p, left, lerp(9, 88, t)), c.forward, lerp(-7, -4, t)), [0, lerp(2, 9 + 7 * t, t), 0]);
      const at = sub(mix3(look, add(look, [0, 12, 0]), t), p);
      return { pos: p, yaw: Math.atan2(at[0], at[2]), pitch: Math.atan2(at[1], Math.hypot(at[0], at[2])), roll: 0, fov: lerp(50, 32, t) * Math.PI / 180 };
    }
    const calm = this.calm ? 0 : 1;
    const step = this.stride * Math.PI;
    const b = this.bob * calm;
    const lift = Math.abs(Math.sin(step)) * 0.052 * b - 0.03 * b + Math.sin(this.time * 1.3) * 0.006 * calm;
    const side = cameraBasis(this.yaw, 0).right;
    let pos = add(mad(eye, side, Math.sin(step) * 0.028 * b), [0, lift - this.dip * 0.9, 0]);
    const sh = this.shake * this.shake * calm;
    const wob = (f, o) => Math.sin(this.time * f + o) * 0.6 + Math.sin(this.time * f * 1.73 + o * 2) * 0.4;
    pos = add(pos, [wob(31, 0) * 0.05 * sh, wob(37, 1) * 0.09 * sh, wob(33, 2) * 0.05 * sh]);
    const speed = clamp(Math.hypot(this.vel[0], this.vel[2]) / RUN);
    const plunge = this.phase === 'fall' ? clamp(-this.vel[1] / 46) : 0;
    return {
      pos, yaw: this.yaw + wob(2.1, 4) * 0.003 * calm, pitch: this.pitch + wob(29, 3) * 0.012 * sh + this.dip * 0.3,
      roll: Math.sin(step) * 0.0045 * b + wob(27, 5) * 0.012 * sh + plunge * Math.sin(this.time * 1.1) * 0.05 * calm,
      fov: WALK_FOV * (1 + 0.05 * speed + 0.16 * plunge),
    };
  }

  // ---------------------------------------------------------------- the frame
  frame(aspect, pointer = [0, 0]) {
    const cam = this.camera(aspect, pointer);
    const first = this.phase === 'walk' || this.phase === 'fall' || this.phase === 'end' || this.phase === 'cross';
    const objects = { lamp: [], walker: [], watcher: [], hat: [], lantern: [] };
    const glows = [], lights = [], shadows = [];
    let held = null, cage = null, body = null;
    const light = 1 - this.dark; // every other light goes with yours

    const ghost = clamp(this.dark * 2 - 1);
    const carry = (p, yaw, phase, strength, ash = 0, unlit = false, into = objects, lit = glows, shown = 1, who = 0, look = 0) => {
      into.walker.push([...p, yaw, ash, phase, ghost * 0.62 * shown, 1, who, look]);
      strength *= light;
      const c = Math.cos(yaw), s = Math.sin(yaw);
      const [hx, hy, hz] = GRIP;
      const hand = [p[0] + c * hx + s * hz, p[1] + hy - dip(phase), p[2] - s * hx + c * hz];
      if (ash < 0.4) into.lantern.push([...hand, yaw, 0, 0, unlit ? 0 : strength * 3, 1]);
      const flame = add(hand, [0, -0.185, 0]);
      if (!unlit && strength > 0.01) {
        lit.push([...flame, 1.5, strength * 0.75, 0, 0, 0]);
        lit.push([...flame, 0.09, strength * 2, 1, 0.3, 0]);
      }
      return flame;
    };

    // You.
    let flame;
    if (first) {
      const flat = cameraBasis(cam.yaw, 0), b = cameraBasis(cam.yaw + this.lag[0] * 0.6, cam.pitch * 0.82 + this.lag[1] * 0.5);
      const half = Math.tan(cam.fov / 2) * aspect;
      const bobX = Math.sin(this.stride * Math.PI) * 0.012 * this.bob, bobY = -Math.abs(Math.cos(this.stride * Math.PI)) * 0.012 * this.bob;
      const r = this.raise;
      const small = lerp(1.45, 1, smooth(0.55, 1.1, aspect)); // further from the eye on a tall screen
      const depth = lerp(0.50, 0.58, r) * small;
      const x = Math.min(0.31, half * depth * 0.56) * lerp(1, 0.72, r) + bobX - this.lag[0] * 0.25;
      const y = lerp(-0.075, 0.085, r) * small + bobY + this.lag[1] * 0.2 + Math.sin(this.time * 1.3) * 0.003 - 0.55 * (1 - this.drawn);
      const hand = mad(mad(mad(cam.pos, b.right, x), b.up, y), b.forward, depth);
      // The hand turns in a little, elbow low.
      const tilt = cameraBasis(cam.yaw + 0.10 + this.lag[0] * 0.4, cam.pitch * 0.55 + 0.14 + 0.1 * r, this.swing.z * 0.12);
      const { x: sx, z: sz } = this.swing;
      const down = norm(add(add(mad([0, -1, 0].map((v) => v * Math.cos(sx)), flat.right, Math.sin(sz)), [0, 0, 0]), flat.forward.map((v) => v * Math.sin(sx))));
      const Y = down.map((v) => -v);
      const X = norm(sub(tilt.right, Y.map((v) => v * dot(tilt.right, Y))));
      const Z = cross(X, Y);
      const pivot = mad(hand, tilt.up, -0.004);
      flame = mad(pivot, down, 0.188);
      // Where the lantern is on screen (0..1), so that a finger can take hold of it.
      this.lanternAt = [0.5 + (0.5 * x) / (half * depth), 0.5 - (0.5 * (y - 0.17)) / (Math.tan(cam.fov / 2) * depth)];
      const k = this.flicker * lerp(1, 1.5, r);
      held = {
        hand: basisMatrix(tilt.right, tilt.up, tilt.back, hand),
        lantern: basisMatrix(X, Y, Z, pivot),
        glow: 1.15 * k + 0.001,
        glows: [[...mad(pivot, down, 0.180), 0.058, 1.5 * k, 1, 0, 0], [...flame, 0.42, 0.09 * k, 0, 0, 0]].map((g) => (g.length > 8 ? g.slice(0, 8) : g)),
      };
      lights.push([...flame, 3.0 * k]);
      cage = new Float32Array([X[0], Y[0], Z[0], X[1], Y[1], Z[1], X[2], Y[2], Z[2]]);
      body = [...mad(this.pos, flat.forward, -0.06), cam.yaw, 0, 0, 0, 1, 0, 0];
      const feet = this.pos;
      const back = mad(feet, flat.forward, -0.1);
      shadows.push([back[0], feet[1], back[2], 1.42, 0.2], [back[0], feet[1] + 1.45, back[2], 0.26, 0.1], [back[0], feet[1] + 1.71, back[2], 0.03, 0.17], [back[0], feet[1] + 1.72, back[2], 0.17, 0.1]);
    } else {
      const ash = this.phase === 'dive' ? smooth(3.4, 1.1, dist(cam.pos, add(this.pos, [0, 1.6, 0]))) : 0;
      const strength = this.flicker * (this.phase === 'title' ? 1.15 : 1);
      if (this.away) {
        // Hung on the last stake, for whoever comes next.
        const hook = add(this.pos, [0, 1.4, 0]);
        (objects.stake ??= []).push([...this.pos, 0, 0, 0, 0, 1]);
        objects.lantern.push([...hook, 0.4, 0, 0, 3 * strength, 1]);
        flame = add(hook, [0, -0.185, 0]);
        glows.push([...flame, 1.5, strength * 0.75, 0, 0, 0], [...flame, 0.09, strength * 2, 1, 0.3, 0]);
      } else if (ash < 0.99) flame = carry(this.pos, this.phase === 'outro' ? pathAt(this.s).yaw : 0, 0, strength, ash);
      else flame = add(this.pos, [-0.2, 1.05, 0.5]);
      const y = this.phase === 'outro' ? pathAt(this.s).yaw : 0;
      cage = new Float32Array([Math.cos(y), 0, Math.sin(y), 0, 1, 0, -Math.sin(y), 0, Math.cos(y)]);
      lights.push([...flame, (this.phase === 'dive' ? lerp(5, 3.0, smooth(3, DIVE, this.clock)) : 5) * strength]);
      shadows.push([this.pos[0], this.pos[1], this.pos[2], 1.45, 0.17], [this.pos[0], this.pos[1] + 1.45, this.pos[2], 0.42, 0.1]);
    }

    // Lamps. The nearest lit two really light the bridge.
    const lampLights = [];
    for (const [i, l] of this.lamps.entries()) {
      const d = dist(l.base, cam.pos);
      const ember = l.on ? 0 : (0.5 + 0.5 * Math.sin(this.time * 1.7 + i)) * (i === this.count ? 1 : 0.25) + l.heat * 1.6;
      const f = 1 + 0.05 * Math.sin(this.time * 8.3 + i * 2) + 0.03 * Math.sin(this.time * 13 + i);
      const lit = l.lit * light;
      if (d < 260) objects.lamp.push([...l.base, l.yaw, 0, 0, lit * 2.4 * f + ember * 0.1, 1]);
      if (lit > 0.01) {
        glows.push([...l.light, 2.4, lit * 1.15 * f, 0, 0, 0]);
        glows.push([...add(l.light, [0, -0.06, 0]), 0.1, lit * 1.6, 1, i * 0.37, 0]);
        lampLights.push({ d, light: [...l.light, 5 * lit * f * (1 + this.pulse.k * (this.pulse.p[0] === l.light[0] ? 0.7 : 0))] });
      } else if (!l.on && this.phase !== 'title') glows.push([...l.light, 0.35, 0.14 * ember, 3, 0, 0]);
      if (d < 30) shadows.push([...l.base, 2.9, 0.042]);
    }
    // The one at the end.
    if ((this.count >= 6 || this.phase === 'outro') && !this.away) {
      const c = pathAt(PIER.end);
      if (this.phase === 'cross') c.p = mad(mad(c.p, c.right, -1.35 * smooth(0.4, 3.4, this.clock)), c.forward, 0.3); // out of your way
      const fl = carry(c.p, this.keeper.yaw, 0, this.keeper.lit * 1.2, 0, this.keeper.lit < 0.02, objects, glows, 1, 2, 1);
      if (this.keeper.lit > 0.02) lampLights.unshift({ d: 0, light: [...fl, 5 * this.keeper.lit] });
      if (dist(c.p, cam.pos) < 25) shadows.push([...c.p, 1.5, 0.17]);
    }

    // The other walker.
    const o = this.other;
    if (o.p && o.light > 0.02) {
      const k = o.light * (1.1 + 1.6 * this.raise) * this.flicker;
      glows.push([...carry(o.p, o.yaw, o.phase + 0.001, k, 0, false, objects, glows, 1, 1, this.raise), 7, 0.75 * k * light, 0, 0, 0]);
    }

    for (const [i, w] of this.watchers.entries()) {
      if (w.shown < 0.02 || w.ash >= 1) continue;
      const d = dist(w.p, cam.pos);
      if (d > 300) continue;
      // Those in the nave look at the drop, until they have turned.
      const look = w.group === 'nave' ? 1 - smooth(0.6, 1.5, Math.abs(angleDiff(Math.atan2(cam.pos[0] - w.p[0], cam.pos[2] - w.p[2]), w.yaw))) : 1;
      objects.watcher.push([...w.p, w.yaw, Math.max(w.ash, w.shown < 0.98 ? 1 - w.shown : 0), 0, ghost * 0.55, 1, i * 5 + 1, look]);
      if (d < 7) shadows.push([...w.p, 1.5, 0.16]);
    }
    const f = this.follower;
    if (f.on && f.ash < 1 && this.curios.dark.beside.k < 0.05) {
      const c = pathAt(f.s);
      objects.watcher.push([...c.p, c.yaw, f.ash, 0, ghost * 0.55, 1, 4, 1]);
      if (this.s - f.s < 14) shadows.push([...c.p, 1.5, 0.16]);
    }
    if (dist(cam.pos, onPath(PIER.hat, 0.7)) < 60) objects.hat.push([...onPath(PIER.hat, 0.7, 0.2), 0.7, 0, 0, 0, 1]);

    const spots = this.curios.draw(cam, objects, glows, lampLights, shadows, carry);
    if (this.dark > 0) {
      // It was all one flame. Only the cat's eyes are their own.
      for (const x of glows) if (x[5] < 3.5) x[4] *= light;
      for (const l of lampLights) l.light[3] *= light;
      this.curios.dark.draw(cam, objects, glows, ghost, carry);
      if (this.phase === 'cross') this.curios.dark.cross(glows, mad(this.pos, this.from.forward, -this.gone), this.from.forward, cameraBasis(this.from.heading, 0).right, this.gone, ghost);
    }
    lampLights.sort((a, b) => a.d - b.d);
    // Only a few shadows are drawn: yours, then the nearest.
    const own = first ? 4 : 2, near = (o) => Math.hypot(o[0] - cam.pos[0], o[2] - cam.pos[2]);
    shadows.push(...shadows.splice(own).sort((a, b) => near(a) - near(b)));

    // Far lights: only sent once the last lamp is burning.
    if (this.wave[3] >= 0) {
      for (const [i, d] of this.world.distant.entries()) glows.push([...d.p, 2.4 * d.scale, 1.1, 2, (i * 0.618) % 1, 0]);
    }

    const nearEye = this.phase === 'title' || this.phase === 'outro';
    const m = this.mood, { under, level } = this.curios;
    const end = pathAt(PATH_END).p, here = first ? this.pos : cam.pos, base = this.base();
    const far = cam.fov < 0.6 ? 150 : 210;
    const view = {
      cam, time: this.time, objects, glows, held, shadows, cage, body,
      dark: this.dark, ...this.moon(here), beam: 0.42 * lerp(1, 0.3, this.pale) * (1 + 1.6 * under),
      lights: [...lights, ...lampLights.slice(0, 2).map((l) => l.light)],
      fog: { dist: m.dist, power: m.power, y: base, low: 0.96 * (1 - under) },
      sky: { bright: m.bright, from: m.from, to: m.to, beacon: nearEye ? 0 : 0.7 * (1 - this.pale) * (1 - under), dir: norm(add(sub(end, here), [0, 14, 0])) },
      pale: this.pale, sea: [base + level, under], water: level > -66 && !nearEye,
      pulse: this.pulse, wave: this.wave,
      foot: [this.pos[0], this.pos[1], this.pos[2], this.phase === 'fall' ? 0 : 1],
      eyeS: this.s,
      grass: true,
      colossus: this.colossus.active ? this.colossus.bays : [],
      legsA: this.colossus.legsA, legsB: this.colossus.legsB,
      // Motes; bubbles, going up; or ash, going up.
      dust: under > 0.5 && this.dark > 0.5 ? [[13, 2.6, 0.9 * ghost, 0.10, 0.5], [46, 2.4, 1.1 * ghost, 0.06, 0.6]]
        : under > 0.5 ? [[22, 2.6, 0.3, 0.55, 0.35], [80, 2.2, 0.55, 0.8, 0.4]]
        : this.pale > 0.5 ? [[24, 2.5, 0.55, 0.7, 0.45], [90, 2.2, 0.9, 1.1, 0.6]]
          : [[26, 2.2, 0.2 - 0.1 * this.dark, -0.05, 0.3], [far, 2.0, 0.8 * (1 - 0.75 * this.dark), 0.05, far === 150 ? 1 : 0.5]],
      grain: 0.034, glow: m.glow,
      halo: first ? [0.1, 0.30, 0.30] : this.phase === 'dive' ? [lerp(1.4, 0.1, smooth(0.45, 0.9, this.clock / DIVE)), 0.3, 0.3] : [this.phase === 'title' ? 1.5 : 1, 1, 1], vignette: nearEye ? 0.32 : 0.55,
      fade: this.flash > 0 && this.fade[3] < this.flash ? [1, 0.97, 0.95, ease(Math.min(1, this.flash))] : this.fade,
    };
    view.inset = this.curios.inset(cam, spots, { ...view, carry });
    return view;
  }
}
