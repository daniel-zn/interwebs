// Going out with one: the world you built, after it's been let go, with a sun of its own and nobody on it but you.
import * as T from '../vendor/three.js';
import { FLOOR } from './car.js';
import { AIR } from './glsl.js';
import { Heavens } from './heavens.js';
import { Later } from './later.js';
import { LANDING } from './layout.js';
import { JOBS, SHOTS, SNAGS, settle } from './state.js';
import { RAD, len, seaMetres } from './sphere.js';
import { CROWN, topY } from './top.js';

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

export class Outing {
  constructor(game) {
    this.game = game;
    this.sky = new Heavens();
    this.on = false;
    this.eyes = 1;
    this.later = new Later(this);
  }

  /** Stand on a finished world, just before the sun comes up. */
  begin(world) {
    const g = this.game, P = g.planet, u = P.u;
    g.reset(world);
    const W = g.want;
    this.on = true;
    const s = g.shift;
    s.job = JOBS.length;
    SNAGS.forEach((q) => s.snags.add(q));
    P.setStyle(world.heights);
    P.setDye(world.dye);
    g.hand.load(world.hand);
    world.hand = g.hand.strokes;
    g.herds.set(world.beast);
    Object.assign(W, { heat: 0, plates: 1.08, rock: 1, raise: 0.12 + world.lift * 0.88, sea: world.sea, air: 1, cloud: 0.30 + world.cloud * 0.52, snow: 1, lever: {} });
    for (const [k, v] of Object.entries({ uPlates: 1.08, uHeat: 0, uRock: 1, uRaise: W.raise, uSea: seaMetres(world.sea), uWet: 1, uAirAmt: 1, uCloud: W.cloud, uSnow: 1 })) u[k].value = v;
    world.sown.forEach((q, i) => P.sow(i, q.dir, q.shell, 0.25));
    settle(world.sown).forEach((q, i) => P.sow(SHOTS + i, q.dir, q.shell, q.r));
    AIR.uLamps.value = 0;
    g.hall.visible = false;
    g.top.build(world);
    for (const q of SNAGS) g.top.take(q);
    g.reframe(g.site);
    g.car.put(g.site.out(new T.Vector3(LANDING.x, topY(LANDING.x, LANDING.z) + FLOOR, LANDING.z)), g.land);
    g.docked = false;
    g.beenThere = true;
    g.trips = 6;
    g.phase = 'top';
    // On top of the little hill, facing where it's going to happen.
    [g.x, g.z] = [CROWN.x + 1.6, CROWN.z + 0.6];
    g.y = topY(g.x, g.z);
    g.stood = undefined;
    g.yaw = -Math.PI / 2 + 0.12;
    g.pitch = 0.06;
    g.blend = undefined;
    g.top.g.visible = true;
    g.frame.hold(g.top.g, g.site);
    g.cloud.comeOut(new T.Vector3(g.x + 3, g.y + 2.4, g.z - 1.4));
    this.sky.begin(world.moon, 0.1815);
    this.later.begin(world);
    this.eyes = 2.8;
    this.said = new Set();
    this.age = 0;
    this.help = '';
    this.hurry = 0;
    g.fresh = true;
    g.see(0);
    g.look(99);
    g.light(0, true);
  }

  end() {
    if (!this.on) return;
    this.on = false;
    this.eyes = 1;
    this.later.end();
    this.sky.end();
    this.game.cloud.all.set(1, 1, 1);
  }

  /** Where the eye is, the way up from there, and how high. */
  get at() {
    const p = this.game.frame.out(this.game.camera.position), r = len(p);
    return { d: p.map((v) => v / r), alt: r - RAD };
  }

  update(dt, hurry) {
    const g = this.game, { d, alt } = this.at, S = g.sound;
    this.age += dt;
    this.hurry = (this.hurry ?? 0) + ((hurry ? 1 : 0) - (this.hurry ?? 0)) * Math.min(1, dt * 4);
    this.later.update(dt);
    const L = this.later, day = L.busy ? 0 : dt * (1 + 90 * this.hurry);
    this.sky.update(day, d, alt, g.camera);
    this.sky.soften(L.dim ?? 0);
    // Eyes get used to the dark, and take a moment about it.
    const mu = this.sky.u.uUpAt.value.dot(this.sky.u.uSunAt.value), want = 1 - 0.22 * smooth(40e3, 300e3, alt) + (0.75 + 1.15 * (1 - smooth(-0.16, 0.06, mu))) * smooth(300e3, 30e3, alt);
    this.eyes += (want - this.eyes) * (1 - Math.exp(-dt * (0.8 + (L.busy ? 1.2 : this.hurry * 4))));
    this.mu = mu;
    const once = (k, on, fn) => {
      if (!on || this.said.has(k)) return;
      this.said.add(k);
      fn();
    };
    once('name', this.age > 3, () => g.ui.title(g.shift.world.name, 'Day one'));
    // Say how to hurry it, until it's been hurried.
    if (this.hurry > 0.5) this.said.add('t');
    this.help = L.busy || L.era ? '' : this.age > 14 && this.age < 44 && !this.said.has('t') ? (g.touch ? '' : 'Hold T to hurry the sun') : this.age > 52 && this.age < 100 ? (g.touch ? 'The Later button goes on to the next age' : 'Press L to come back later') : '';
    once('dawn', mu > -0.075 && this.age > 6 && !L.busy && !L.era, () => S.tune('dawn'));
    once('tube', this.age > 34 && mu > 0.02 && !L.busy && !L.era, () => g.say('out_morning'));
    once('later', this.age > 50 && !L.era && !L.busy, () => g.say('out_later'));
    const first = !L.era && !L.busy;
    once('car', this.age > 95 && g.phase === 'top' && first, () => g.say('out_car'));
    once('night', mu < -0.2 && this.age > 60 && alt < 20e3 && first, () => g.say('out_night'));
    once('space', alt > 400e3, () => g.say('out_space'));
    once('cold', Math.abs(d[1]) > 0.86 && mu < -0.15 && alt < 60e3, () => g.say('out_lights'));
  }

  /** The time of day where you are, in words: how high the sun is, and which way it's going. */
  hour() {
    const { d } = this.at, t = this.sky.clock(d), am = t < 0.5, h = this.mu;
    // Near the top and the bottom it can be any of them for months.
    if (Math.abs(d[1]) > 0.96) return h > 0 ? 'Day, on the whole' : 'Night, on the whole';
    if (h < -0.20) return t > 0.75 ? 'Night' : t < 0.10 ? 'Middle of the night' : 'Small hours';
    if (h < -0.03) return am ? 'Before dawn' : 'Dusk';
    if (h < 0.05) return am ? 'Sunrise' : 'Sunset';
    if (Math.abs(t - 0.5) < 0.05) return 'Midday';
    if (h < 0.30) return am ? 'Early morning' : 'Evening';
    return am ? 'Morning' : 'Afternoon';
  }

  /** The first picture drawn: everything that isn't the world. */
  layer(camera) {
    return { scene: this.sky.scene, camera, before: () => (AIR.uHzD.value = 0) };
  }
}
