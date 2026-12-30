// The shift, start to finish: where you are, what your hand can do, who's talking, and what each job
// does to the world on the slip.
import * as T from '../vendor/three.js';
import { Cloud } from './cloud.js';
import { Gallery } from './gallery.js';
import { AIR } from './glsl.js';
import { LANDING, PULPIT, R, RI, RO, Ground, PLACES, into, out, place, polar, toPolar } from './layout.js';
import { CREW, Person } from './people.js';
import { LIGHT, MIDDLE, Planet, makeMoon, seaLevel } from './planet.js';
import { Ride, STEP_OFF } from './ride.js';
import { EARLY, LATE, NOTES, NO_PORTRAITS, SNAG_NOTES, STAFF, TALK, TANNOY } from './script.js';
import { CURIOS, DYES, HEIGHTS, JOBS, MOONS, SHELLS, SHOTS, SNAGS, Shift } from './state.js';
import { CROWN, Top, topY } from './top.js';
import { Yard } from './yard.js';

const EYE = 1.62;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const near = (a, b, dt, k) => a + (b - a) * (1 - Math.exp(-dt * k));

export class Game {
  constructor({ scene, camera, baker, tier, sheet, sound, ui, calm, worlds }) {
    Object.assign(this, { scene, camera, baker, tier, sheet, sound, ui, calm, worlds });
    this.phase = 'title';
    this.time = 0;
    this.fade = 0;
    this.fadeTo = 1;
    this.ground = new Ground();
    this.shift = new Shift();
    this.yard = new Yard(scene, baker, tier);
    this.top = new Top(scene, tier, sheet);
    this.gallery = new Gallery(scene, this.ground, sheet);
    this.gallery.onThump = (k) => {
      sound.thump(k);
      this.shake = Math.max(this.shake, k * 0.5);
    };
    this.ride = new Ride(scene);
    this.cloud = new Cloud(scene);
    this.planet = new Planet(baker, { seed: this.shift.world.seed, face: tier.face });
    this.planet.group.position.copy(MIDDLE);
    scene.add(this.planet.group);
    sheet.finish();

    this.crew = {};
    for (const id of CREW) {
      const p = (this.crew[id] = new Person(id));
      scene.add(p.g);
    }
    this.lights = Array.from({ length: tier.lights }, () => {
      const l = new T.PointLight(0xffb060, 0, 17, 1.7);
      scene.add(l);
      return { l, lamp: null, k: 0 };
    });
    this.sun = new T.DirectionalLight(0xffe2ba, 2.2);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.setScalar(tier.shadow);
    Object.assign(this.sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 130 });
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.05;
    scene.add(this.sun, this.sun.target);
    this.sky = new T.HemisphereLight(0x8fb6c8, 0x6a4a30, 0.55);
    scene.add(this.sky);

    this.shell = new T.Mesh(new T.SphereGeometry(1, 12, 8), new T.MeshBasicMaterial({ color: 0xffd890 }));
    this.shell.visible = false;
    scene.add(this.shell);
    this.things = this.hands();
    this.reset();
  }

  /** Back to the start of a shift, on a new world. */
  reset() {
    const s = (this.shift = new Shift());
    const p = this.planet, u = p.u;
    p.seed = s.world.seed;
    this.baker.bake(p.landMap, 'land', p.seed, 1, 1);
    this.baker.bake(p.skinMap, 'skin', p.seed, 1, 1);
    Object.assign(p, { turn: 0, drift: 0 });
    p.group.position.copy(MIDDLE);
    p.group.scale.setScalar(1);
    p.group.visible = true;
    for (const [k, v] of Object.entries({ uPlates: 0.7, uHeat: 0, uRaise: 0, uRock: 0, uSea: 0, uWet: 0, uAirAmt: 0, uCloud: 0, uSnow: 0 })) u[k].value = v;
    for (const v of u.uSown.value) v.w = 0;
    this.want = { heat: 0, plates: 0.7, rock: 0, raise: 0, sea: 0, air: 0, cloud: 0, snow: 0, spin: 0.006, lever: {} };
    this.spin = 0.006;
    this.growing = [];
    this.shots = [];
    if (this.moon) this.scene.remove(this.moon);
    if (this.chain) this.scene.remove(this.chain);
    this.moon = this.chain = null;
    this.moonK = this.moonGo = this.moonAng = 0;
    this.still = this.sowing = false;
    this.flash = 0;
    this.falling = 0;
    this.blend = undefined;
    this.done = {};
    const S = this.sound;
    for (const n of [S.motor, S.quake?.g, S.water?.g, S.deep?.g]) S.level(n, 0, 0.2);
    LIGHT.uSun.value.setRGB(0, 0, 0);
    LIGHT.uKey.value.setRGB(3.1, 2.75, 2.25);
    LIGHT.uFill.value.setRGB(0.16, 0.24, 0.33);
    AIR.uLamps.value = 1;
    const g = this.gallery;
    g.shutter.up = g.shutter.target = 0;
    if (g.gravityOn) {
      g.gravityOn = false;
      for (const f of g.floaters) Object.assign(f, { down: 0, v: 0 });
    }
    for (const m of Object.values(g.machines)) {
      m.at = 0;
      m.set(0);
      m.show?.(0);
    }
    for (const m of g.moonStock) m.visible = true;
    for (const m of g.models) m.scale.setScalar(1);
    this.top.clear();
    this.ride.place(0);
    this.ride.dir = 0;
    this.cloud.mode = 'hidden';
    this.cloud.g.visible = false;
    this.cloud.rise = 0;
    this.cloud.mat.uniforms.uShow.value = 1;
    this.yard.open = 0;
    this.yard.fill = 0;
    this.yard.bogie.position.z = 0;
    this.lines = [];
    this.line = null;
    this.after = null;
    this.grip = null;
    this.note = null;
    this.noteFor = 0;
    this.shake = 0;
    this.launchT = -1;
    this.shell_ = 0;
    this.shotsLeft = SHOTS;
    this.zoom = 0;
    this.zoomed = false;
    this.met = new Set();
    this.talked = {};
    this.tannoyIn = 26;
    this.tannoyN = Math.floor(Math.random() * 3) + 1;
    this.clankIn = 4;
    this.walked = 0;
    this.photo = null;
    this.waits = [];
    const c = place('clock');
    [this.x, this.z] = out(c.th, 0.9, 9.6);
    this.y = 0;
    this.yaw = c.th - 0.12;
    this.pitch = 0;
    this.vx = this.vz = 0;
    this.bob = 0;
    this.spot = null;
    this.places();
    this.light(0, true);
    this.hang();
  }

  /** Everyone at their stations. */
  places() {
    const at = (id, where, u, v, y = 0, turn = 0) => {
      const p = place(where), [x, z] = out(p.th, u, v);
      Object.assign(this.crew[id], { free: false, turns: true, hatUp: 0, hatWant: 0, wave: 0, waveWant: 0, gaze: null, talk: 0, walk: null });
      this.crew[id].g.visible = true;
      this.crew[id].stand(x, y, z, p.th + Math.PI + turn);
      this.crew[id].g.scale.setScalar(1);
    };
    at('dunnock', 'clock', 3.1, -7.4, 0, 1.9);
    at('twite', 'heights', 4.9, 2.6, 0.42, 0.4);
    at('smew', 'seas', -4.9, 3.2, 0, -0.4);
    at('knot', 'air', -1.7, 3.1, 0, 0.1);
    at('ruff', 'air', 3.3, 3.2, 0, 0.3);
    at('pipit', 'growing', 5.4, 3.2, 0, 0.5);
    at('whinchat', 'moons', -4.9, 3.3, 0, -0.4);
    at('dotterel', 'accounts', 0, -0.18, 0.3);
    at('siskin', 'buns', 2.6, -1.4, 0, 0.3);
    at('stint', 'gravity', 0.6, 2.7, 4.55);
    this.crew.stint.g.rotation.z = Math.PI;
    this.crew.stint.free = true;
    this.crew.dotterel.turns = this.crew.twite.turns = false;
    Object.assign(this.crew.niece, { hatUp: 0, hatWant: 0, wave: 0, waveWant: 0, gaze: null, talk: 0, walk: null });
    this.crew.niece.g.visible = false;
  }

  // ------------------------------------------------------------ talking

  say(key, then) {
    const list = typeof key === 'string' ? TALK[key] : key;
    this.lines.push(...list.map(([who, text]) => ({ who, text: text.replace('{name}', this.shift.world.name) })));
    if (then) this.lines.push({ then });
  }

  speak(dt) {
    if (this.line) {
      this.line.t += dt;
      const L = this.line, c = this.crew[L.who];
      if (c) c.talk = L.t < L.dur - 0.7 ? 1 : 0;
      if (L.t < L.dur) return;
      if (c) c.talk = 0;
      this.line = null;
      this.ui.caption('', '');
    }
    const next = this.lines.shift();
    if (!next) return;
    if (next.then) {
      next.then();
      return;
    }
    const who = STAFF[next.who], dur = Math.max(1.9, 1.15 + next.text.length * 0.056);
    this.line = { ...next, t: 0, dur };
    if (who.tannoy) this.sound.chime();
    this.ui.caption(who.name, next.text);
    this.sound.speak(who, Math.min(dur - 0.9, next.text.length * 0.042), next.text);
  }

  /** A little of whatever's on their mind, in turn. */
  chat(id, key = id) {
    const n = (this.talked[key] = (this.talked[key] ?? -1) + 1);
    this.say(TALK[key][n % TALK[key].length]);
    void id;
  }

  read(id) {
    let [title, text] = NOTES[id];
    if (id === 'telescope') {
      this.zoomed = true;
      const [x, z] = [this.x, this.z];
      this.yaw = Math.atan2(-(1250 - x), z);
      this.pitch = 0.02;
      text = 'Slip 43. They’ve run out of plates and are too proud to say so.';
    }
    if (id === 'portraits') text = this.worlds.length ? `${this.worlds.slice(-6).map((w) => w.name).join(', ')}. Somebody up there is having a Wednesday, thanks to you.` : NO_PORTRAITS;
    if (this.shift.notice(id)) this.sound.pick();
    this.show(title, text);
  }

  show(title, text) {
    this.note = { x: this.x, z: this.z };
    this.noteFor = 2.6 + text.length * 0.055;
    this.ui.note(title, text);
  }

  // ------------------------------------------------------------ hands

  /** Everything you can put a hand to. `on` says whether it's there; `say` is what it's called. */
  hands() {
    const S = () => this.shift, sp = this.gallery.spots, list = [];
    const add = (p, r, on, say, act, extra = {}) => list.push({ p, r, on, say, act, ...extra });
    const walk = () => this.phase === 'shift';
    add(sp.clock, 2.6, () => walk() && S().is('clock'), () => 'Clock on', () => this.clockOn());
    for (const id of CURIOS) {
      if (['buns', 'accounts'].includes(id)) continue;
      add(sp[id], id === 'airnotice' || id === 'incident' ? 3.6 : 2.9, walk, () => (id === 'telescope' ? (this.zoomed ? 'Stop looking' : 'Look through it') : `Look: ${NOTES[id][0].toLowerCase()}`), () => (id === 'telescope' && this.zoomed ? (this.zoomed = false, this.closeNote()) : this.read(id)), { low: true });
    }
    // The staff.
    const person = (id, act, on = () => true) => add(null, 3.4, () => walk() && this.crew[id].g.visible && on(), () => (this.met.has(id) || ['dunnock'].includes(id) ? `Talk to ${STAFF[id].name}` : 'Say hello'), act, { who: id });
    person('dunnock', () => this.chat('dunnock'));
    person('twite', () => this.meet('twite', 'heights'));
    person('smew', () => this.meet('smew', 'seas'));
    person('knot', () => this.meet('knot', 'air'));
    person('ruff', () => this.meet('knot', 'air'));
    person('pipit', () => this.meet('pipit', 'growing'));
    person('whinchat', () => this.meet('whinchat', 'moons'));
    person('stint', () => this.meet('stint', 'gravity'));
    person('siskin', () => {
      this.met.add('siskin');
      this.shift.notice('buns');
      this.chat('siskin');
    });
    person('dotterel', () => {
      this.met.add('dotterel');
      this.shift.notice('accounts');
      this.chat('dotterel');
    });
    person('niece', () => (S().world.name ? this.say([['niece', 'It’s your lever, Inspector.']]) : this.niece()));

    // Things to choose.
    const choice = (job, items, act) => items.forEach((it, i) => add(sp[`${job}${i}`], 2.5, () => walk() && S().is(job) && !(job === 'moons' && S().picked.moons), () => `Choose: ${it.name}`, () => act(i), { tell: () => it.note }));
    choice('heights', HEIGHTS, (i) => {
      this.shift.world.heights = i;
      this.planet.setStyle(i);
      this.gallery.models.forEach((g, j) => g.scale.setScalar(j === i ? 1.14 : 0.92));
      this.sound.pick();
      if (!S().picked.heights) this.say('twite_picked');
      S().picked.heights = true;
    });
    choice('seas', DYES, (i) => {
      this.shift.world.dye = i;
      this.planet.setDye(i);
      this.yard.jetMat.uniforms.uDye.value.set(...DYES[i].shallow);
      this.sound.pick();
      if (!S().picked.seas) this.say('smew_picked');
      S().picked.seas = true;
    });
    choice('growing', SHELLS, (i) => {
      this.shell_ = i;
      this.sound.pick();
      if (!S().picked.growing) this.say('pipit_picked');
      S().picked.growing = 1;
    });
    choice('moons', MOONS, (i) => {
      this.sound.ring(i);
      this.shift.world.moon = i;
      S().picked.moons = true;
      this.gallery.moonStock[i].visible = false;
      this.hangMoon(i);
      this.say([['whinchat', 'Ooh. That one. Hoist’s on the pulpit. Gently.']]);
    });

    // The machines.
    const machine = (job, say, ready, act) => add(sp[job], 2.7, walk, () => (S().done(job) ? 'Look: a stamped machine' : S().is(job) && ready() ? say : 'Look: the chalk on it'), () => {
      if (S().done(job)) this.show('Passed', LATE);
      else if (!S().is(job)) this.show('Chalked on the side', EARLY);
      else if (!ready()) this.show('A label, tied on', { heights: 'CHOOSE A PATTERN FIRST. They’re on the bench.', seas: 'NO DYE, NO SEA. Tanks are in the shop.', growing: 'NOT LOADED. Shells are on Pipit’s bench.', moons: 'NOTHING ON THE HOOK. Choose one in the cellar.', launch: 'NOT UNTIL IT HAS A NAME. See the Niece.' }[job] ?? EARLY);
      else act();
    });
    machine('middles', 'Pull the lever', () => true, () => this.lightMiddle());
    machine('heights', 'Take the crank', () => S().picked.heights, () => this.hold('heights'));
    machine('seas', 'Take the wheel', () => S().picked.seas, () => this.hold('seas'));
    machine('air', 'Take hold', () => true, () => this.hold(this.want.air < 1 ? 'pump' : 'air'));
    machine('growing', 'Take the seed gun', () => S().picked.growing, () => this.hold('gun'));
    machine('moons', 'Hoist it', () => S().picked.moons, () => this.hoist());
    machine('gravity', 'Switch it on', () => true, () => this.gravity());
    machine('launch', 'Knock out the chocks', () => S().world.name, () => this.away());
    const bobAt = new T.Vector3(...polar(place('gravity').th, RI - PULPIT.d + 1.2, 1.3));
    add(bobAt, 2.6, walk, () => 'Look: a plumb line', () => this.show('A plumb line', this.gallery.gravityOn ? 'It’s pointing at the world. So are you, slightly.' : 'It’s pointing wherever it likes. Nobody’s told it yet.'), { low: true });

    // The car, both ways, and what's at the top.
    add(sp.dock, 3, () => walk() && this.ride.t === 0, () => (S().is('snags') || S().is('byhand') ? 'Step in' : 'Look: the car over the top'), () => {
      if (S().is('snags')) this.ascend();
      else this.show('Topside car', S().done('byhand') ? 'It’s ticking as it cools. You can smell grass on it.' : 'CLOSED UNTIL THERE’S GRAVITY. (There was an incident. They came down eventually.)');
    });
    for (const id of SNAGS) {
      add(null, 3, () => this.phase === 'top' && S().is('snags') && !S().snags.has(id), () => ({ ticket: 'Take the ticket', ladder: 'Fold the ladder', level: 'Take the spirit level' }[id]), () => {
        this.top.take(id);
        this.sound.pick();
        this.show(...SNAG_NOTES[id]);
        S().clearSnag(id);
        if (S().is('byhand')) {
          this.passed('snags');
          this.say('snags_done');
        }
      }, { snag: id });
    }
    add(CROWN.clone().setY(CROWN.y + 1.9), 5.5, () => this.phase === 'top' && S().is('byhand') && this.cloud.mode === 'follow' && !this.lines.length, () => 'Let it go', () => this.letGo());
    add(new T.Vector3(LANDING.x, topY(LANDING.x, LANDING.z) + 1.4, LANDING.z), 3.6, () => this.phase === 'top' && this.ride.dir === 0, () => (S().done('byhand') ? 'Ride down' : 'Look: the car'), () => {
      if (S().done('byhand')) this.descend();
      else this.show('The car', 'It’ll wait. There’s still something up here to do.');
    });
    return list;
  }

  /** What your hand is nearest, in the direction you're looking. */
  reach() {
    if (this.grip || !['shift', 'top'].includes(this.phase) || this.launchT >= 0) return null;
    const eye = this.camera.position, f = new T.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion), d = new T.Vector3();
    let best = null, score = 0;
    for (const h of this.things) {
      if (!h.on()) continue;
      let p = h.p;
      if (h.who) {
        const g = this.crew[h.who];
        p = g.g.position.clone();
        p.y += g.free ? -0.9 : g.headY * 0.92;
      } else if (h.snag) p = this.top.snags?.[h.snag]?.p;
      if (!p) continue;
      d.copy(p).sub(eye);
      const l = d.length();
      if (l > h.r + 0.9) continue;
      const c = d.dot(f) / l, s = (c - 0.72) * (1.6 - l / (h.r + 0.9)) * (h.low ? 0.8 : 1);
      if (c > 0.72 && s > score) {
        score = s;
        best = h;
      }
    }
    return best;
  }

  use() {
    if (this.phase === 'title' || this.phase === 'end') return;
    if (this.grip) {
      this.grip.use?.();
      return;
    }
    const h = this.reach();
    // A line of talk comes first, unless your hand is on something that isn't talk.
    if (this.line && (!h || h.who)) {
      this.line.t = this.line.dur;
      return;
    }
    if (h) h.act();
    else if (this.note) this.closeNote();
  }

  closeNote() {
    this.note = null;
    this.ui.note('', '');
  }

  meet(id, job) {
    const first = !this.met.has(id);
    this.met.add(id);
    if (id === 'knot') this.met.add('ruff');
    if (first && !this.shift.done(job)) this.say({ twite: 'twite_hello', smew: 'smew_hello', knot: 'air_hello', pipit: 'pipit_hello', whinchat: 'whinchat_hello', stint: 'stint_hello' }[id]);
    else this.chat(id);
  }

  passed(job) {
    this.sound.stamp();
    this.wait(0.25, () => this.sound.tune('done'));
    this.ui.jobs(this.shift, job);
  }

  finish(job) {
    if (this.shift.stamp(job)) this.passed(job);
  }

  wait(seconds, fn) {
    this.waits.push({ t: seconds, fn });
  }

  // ------------------------------------------------------------ the jobs

  begin() {
    if (this.phase !== 'title') return false;
    this.phase = 'entering';
    this.fadeTo = 0;
    this.wait(1, () => {
      this.phase = 'shift';
      this.fadeTo = 1;
      this.ui.jobs(this.shift);
    });
    return true;
  }

  clockOn() {
    this.sound.lever();
    this.finish('clock');
    this.ui.peek = 0;
    this.ui.showCard();
    this.wait(0.7, () => {
      this.gallery.shutter.target = 1;
      this.sound.level(this.sound.motor, 0.10, 0.5);
      this.wait(5.3, () => this.sound.level(this.sound.motor, 0, 0.3));
    });
    this.wait(1.5, () => this.sound.tune('reveal'));
    this.wait(4.6, () => this.ui.title('Slip 42', 'Worlds made here. Mind your head.'));
    this.wait(9.5, () => this.say('hello', () => this.stroll('dunnock', 'middles', 3.5, -11.7)));
  }

  /** Walk somebody along the deck. */
  stroll(id, where, u, v) {
    const p = this.crew[id], [x, z] = out(place(where).th, u, v), [th, r] = toPolar(x, z);
    p.walk = { th, r };
  }

  lightMiddle() {
    this.want.lever.middles = 1;
    this.sound.lever();
    this.busy = 'middles';
    this.wait(0.8, () => {
      this.sound.ignite();
      this.want.heat = 1;
      this.shake = 0.6;
    });
    this.wait(3.2, () => (this.want.plates = 1.08));
    this.wait(6.5, () => {
      this.finish('middles');
      this.say('middles_done');
    });
  }

  /** Take hold of a machine. It keeps you there until you let go. */
  hold(kind) {
    const W = this.want, w = this.shift.world, G = this.gallery.machines, S = this.sound;
    const job = { heights: 'heights', seas: 'seas', pump: 'air', air: 'air', gun: 'growing' }[kind], m = G[job], th = place(job).th;
    const [x, z] = out(th, 0, RI - RO - PULPIT.d + 2.05);
    const done = () => {
      this.grip = null;
      this.finish(job);
    };
    const g = { kind, x, z, th, v: 0, tick: 0 };
    if (kind === 'heights') {
      Object.assign(g, {
        help: 'Turn: A and D', say: 'That’ll do', v: w.lift,
        turn: (d, dt) => {
          g.v = clamp(g.v + d * dt * 0.17);
          w.lift = g.v;
          if (g.v > 0.01) W.rock = 1;
          W.raise = 0.12 + g.v * 0.88;
          m.set(g.v);
          m.show(g.v);
          return 0.018;
        },
        use: () => (g.v < 0.06 ? this.show('Chalked on the crank', 'IT’S A HILL OR IT’S A FLOOR. Wind it a bit more.') : (done(), this.say('heights_done'))),
      });
    } else if (kind === 'seas') {
      Object.assign(g, {
        help: 'Turn: A and D', say: 'Put the plug in', v: w.sea,
        turn: (d, dt) => {
          g.v = clamp(g.v + d * dt * 0.15);
          w.sea = W.sea = g.v;
          m.set(g.v);
          m.show(g.v);
          return 0.022;
        },
        use: () => (g.v < 0.04 ? this.show('Stencilled on the wheel', 'THIS IS THE SEA WHEEL. IT IS FOR SEA.') : (done(), this.say('seas_done'))),
      });
    } else if (kind === 'pump') {
      Object.assign(g, {
        help: 'Hold to pump', say: 'Pump', holds: true, v: W.air,
        turn: (d, dt, hold) => {
          this.gallery.bellows.v = near(this.gallery.bellows.v, hold ? 1 : 0, dt, 4);
          g.beat = (g.beat ?? 0) + dt;
          if (hold) {
            if (g.beat > 0.75) {
              g.beat = 0;
              S.pump();
            }
            W.air = clamp(W.air + dt * 0.17);
            m.set(0.5 + 0.35 * Math.sin(g.beat * 8.4));
          }
          W.snow = W.air;
          if (W.air >= 1) {
            this.gallery.bellows.v = 0;
            this.say('air_pumped');
            this.grip = null;
            this.hold('air');
          }
        },
      });
    } else if (kind === 'air') {
      Object.assign(g, {
        help: 'Lean: A and D', say: 'Leave it there', v: w.cloud,
        turn: (d, dt) => {
          g.v = clamp(g.v + d * dt * 0.3);
          w.cloud = g.v;
          W.cloud = 0.30 + g.v * 0.52;
          m.set(g.v);
          m.show(g.v);
          return 0.05;
        },
        use: () => {
          done();
          this.say('air_done');
          this.wait(9, () => {
            this.cloud.comeOut(this.gallery.spots.bench);
            S.coo('ask');
          });
        },
      });
      m.show(g.v);
    } else if (kind === 'gun') {
      Object.assign(g, {
        help: `${SHELLS[this.shell_].name}: ${this.shotsLeft} left`, say: 'Fire', free: true,
        turn: () => {
          m.aim(this.yaw - th, clamp(this.pitch, -0.6, 0.8));
          g.help = `${SHELLS[this.shell_].name}: ${this.shotsLeft} left. Walk back to swap`;
          const [f] = this.move;
          if (f < -0.5) this.grip = null;
        },
        use: () => this.fire(m),
      });
    }
    this.grip = g;
    this.closeNote();
  }

  fire(m) {
    if (this.shotsLeft <= 0 || (this.shots.length && this.shots.at(-1).t < 0.45)) return;
    const from = new T.Vector3(...polar(place('growing').th, RI - PULPIT.d - 0.4, 1.5)), dir = new T.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
    const eye = this.camera.position, oc = eye.clone().sub(MIDDLE), b = oc.dot(dir), disc = b * b - oc.lengthSq() + (R + 2) ** 2;
    m.kick = 1;
    this.sound.cannon();
    this.shake = 0.35;
    const hit = disc > 0;
    const to = hit ? eye.clone().addScaledVector(dir, -b - Math.sqrt(disc)) : eye.clone().addScaledVector(dir, 900);
    this.shots.push({ from, to, hit, t: 0, shell: this.shell_, long: hit ? 1.6 : 3 });
    if (hit) this.shotsLeft--;
    else this.say([['pipit', 'That’s gone into Slip 43. They’ll think it’s theirs.']]);
  }

  fly(dt) {
    const s = this.shots[0];
    this.shell.visible = !!s;
    for (const q of this.shots) {
      q.t += dt / q.long;
      if (q.t < 1) continue;
      if (q.hit) {
        const own = this.planet.own(q.to.clone().sub(MIDDLE).normalize()), i = this.shift.world.sown.length;
        this.shift.sow([own.x, own.y, own.z], q.shell);
        this.planet.sow(i, own, q.shell, 0.001);
        this.growing.push({ i, r: 0.001, to: 0.60 });
        this.sound.land();
      }
    }
    this.shots = this.shots.filter((q) => q.t < 1);
    if (s && this.shots.length) {
      const q = this.shots[0], p = this.shell.position.lerpVectors(q.from, q.to, q.t);
      p.y += Math.sin(q.t * Math.PI) * 34;
      this.shell.scale.setScalar(0.35 + q.t * 2.4);
      this.shell.material.color.set(SHELLS[q.shell].b[0] * 6, SHELLS[q.shell].b[1] * 6, SHELLS[q.shell].b[2] * 6);
    }
    for (const g of this.growing) {
      g.r = near(g.r, g.to, dt, 0.34);
      this.planet.u.uSown.value[g.i].w = g.r;
    }
    if (this.shift.is('growing') && this.shotsLeft === 0 && !this.shots.length && !this.sowing) {
      this.sowing = true;
      this.wait(2.2, () => {
        this.sowing = false;
        this.grip = null;
        const n = [0, 1, 2].map((k) => this.shift.world.sown.filter((q) => q.shell === k).length), main = n.indexOf(Math.max(...n));
        this.planet.sow(SHOTS, new T.Vector3(0, 1, 0), main, 0.01);
        this.planet.sow(SHOTS + 1, new T.Vector3(-0.3, -0.35, -0.9).normalize(), (main + (n.filter(Boolean).length > 1 ? 1 : 0)) % 3, 0.01);
        this.growing.push({ i: SHOTS, r: 0.01, to: 0.85 }, { i: SHOTS + 1, r: 0.01, to: 0.95 });
        this.finish('growing');
        this.say('growing_done');
      });
    }
  }

  hangMoon(i) {
    if (this.moon) this.scene.remove(this.moon);
    this.moon = makeMoon(i, 27);
    const k = new T.Mesh(new T.CylinderGeometry(0.25, 0.25, 1, 6), new T.MeshBasicMaterial({ color: 0x0c1012 }));
    k.position.y = 0.5;
    this.chain = new T.Group();
    this.chain.add(k);
    this.scene.add(this.chain);
    this.moonK = 0;
    this.moonGo = 0;
    this.scene.add(this.moon);
    this.setMoon(0);
  }

  /** The moon's way up: out of the cellar on a chain, then round to its place. */
  setMoon(dt) {
    if (!this.moon) return;
    this.moonK = clamp(this.moonK + dt * this.moonGo / 15);
    const th = place('moons').th, k = this.moonK, a = smooth(0, 0.55, k), b = smooth(0.42, 1, k);
    const [x0, , z0] = polar(th, RI - 78), up = -62 + a * 128;
    const pc = this.planet.group.position, s = this.planet.group.scale.x;
    this.moonAng = (this.moonAng ?? 0) + (this.shift.done('gravity') && !this.still ? dt * 0.011 : 0);
    const ang = -0.62 + Math.sin(this.moonAng) * 0.5, orb = [Math.cos(ang) * 452 * s, (205 + 50 * Math.sin(this.moonAng * 0.7)) * s, Math.sin(ang) * 452 * s];
    const m = this.moon.position;
    m.set(x0 + (pc.x + orb[0] - x0) * b, up + (pc.y + orb[1] - up) * b + Math.sin(b * Math.PI) * 60, z0 + (pc.z + orb[2] - z0) * b);
    this.moon.scale.setScalar((0.55 + 0.45 * smooth(0, 0.7, k)) * s);
    this.moon.rotation.y += dt * 0.05;
    const c = this.chain;
    c.position.copy(m);
    c.scale.set(1, Math.max(1, 560 - m.y), 1);
    c.visible = this.launchT < 0 && k > 0;
  }

  hoist() {
    this.want.lever.moons = 1;
    this.sound.lever();
    this.moonGo = 1;
    this.busy = 'moons';
    this.sound.level(this.sound.motor, 0.09, 0.6);
    this.wait(12, () => {
      this.sound.level(this.sound.motor, 0, 1);
      this.sound.ring(this.shift.world.moon);
      this.finish('moons');
      this.say('moons_done');
    });
  }

  gravity() {
    this.want.lever.gravity = 1;
    this.sound.lever();
    this.busy = 'gravity';
    this.wait(0.55, () => {
      this.gallery.gravityOn = true;
      this.shift.world.gravity = true;
      this.falling = 0;
      this.sound.tone({ f: 60, to: 24, a: 0.05, d: 1.8, g: 0.6, wet: 0.9 });
    });
    this.wait(3, () => {
      this.finish('gravity');
      this.want.spin = 0.016;
      this.say('gravity_done', () => {
        const [x, z] = out(place('dock').th, 4.6, -11.3);
        this.crew.dunnock.stand(x, 0, z, place('dock').th - 0.3);
      });
      const [x, z] = out(place('dock').th, 4.6, -11.3);
      this.crew.dunnock.walk = null;
      this.crew.dunnock.stand(x, 0, z, place('dock').th - 0.3);
    });
  }

  ascend() {
    this.say('dock_hello');
    this.top.build(this.shift.world);
    this.top.g.visible = true;
    this.phase = 'ride';
    this.still = true;
    this.want.spin = 0;
    this.from = this.camera.position.clone();
    this.blend = 0;
    this.off = new T.Vector2();
    this.wait(2.2, () => {
      this.ride.start(1);
      this.sound.level(this.sound.motor, 0.07, 1);
      this.wait(4, () => this.say('ride_up'));
      this.wait(13, () => this.sound.tune('top'));
    });
  }

  descend() {
    this.phase = 'ride';
    this.from = this.camera.position.clone();
    this.blend = 0;
    this.off = new T.Vector2();
    this.gather();
    this.wait(1.2, () => {
      this.ride.start(-1);
      this.still = false;
      this.want.spin = 0.016;
      this.sound.level(this.sound.motor, 0.07, 1);
    });
  }

  arrive() {
    this.sound.level(this.sound.motor, 0, 0.8);
    this.sound.clang(180, 0.12, 0, 1);
    this.from = this.camera.position.clone();
    this.blend = 0;
    if (this.ride.t === 1) {
      this.phase = 'top';
      this.x = LANDING.x;
      this.z = LANDING.z - 2.6;
      this.say('landed');
    } else {
      this.phase = 'shift';
      this.top.g.visible = false;
      [this.x, this.z] = STEP_OFF;
      this.y = 0;
    }
  }

  letGo() {
    const c = this.cloud;
    c.mode = 'goodbye';
    this.sound.coo('sad');
    this.wait(2.4, () => this.sound.coo('ask'));
    this.wait(5.2, () => {
      c.mode = 'away';
      this.sound.coo('glad');
      this.sound.tune('letgo');
      this.shift.world.byhand = true;
    });
    this.wait(9.5, () => {
      c.zap(1.6);
      this.sound.crackle();
    });
    this.wait(15, () => {
      this.finish('byhand');
      this.say('byhand_done');
    });
  }

  /** Everyone along the rail for the launch. */
  gather() {
    const spots = [['twite', 32.2], ['smew', 32.75], ['knot', 33.3], ['ruff', 33.8], ['pipit', 34.35], ['whinchat', 34.9], ['stint', 37.05], ['siskin', 37.5], ['dotterel', 37.95], ['dunnock', 31.7]];
    for (const [id, deg] of spots) {
      const th = deg * Math.PI / 180, p = this.crew[id], [x, , z] = polar(th, RI + 1.05);
      p.free = false;
      p.turns = true;
      p.walk = null;
      p.stand(x, 0, z, th + 0.4);
    }
    const n = place('launch'), [x, z] = out(n.th, 2.2, -10.6);
    this.crew.niece.g.visible = true;
    this.crew.niece.stand(x, 0, z, n.th - 0.5);
  }

  niece() {
    this.say(this.met.has('niece') ? [['niece', 'It wants a name.']] : 'niece_hello', () => !this.shift.world.name && this.onName?.());
    this.met.add('niece');
  }

  named(name) {
    this.shift.world.name = name;
    this.sound.stamp();
    this.say('niece_named');
  }

  away() {
    if (this.launchT >= 0) return;
    this.want.lever.launch = 1;
    this.sound.lever();
    this.launchT = 0;
    this.done = {};
    this.lines = [];
    this.say('away');
    this.closeNote();
  }

  /** The launch, by the clock. */
  launch(dt) {
    if (this.launchT < 0) return;
    const t = (this.launchT += dt), once = (k, at, fn) => {
      if (t >= at && !this.done[k]) {
        this.done[k] = true;
        fn();
      }
    };
    const S = this.sound, y = this.yard, p = this.planet;
    this.zoomed = false;
    y.open = smooth(3.5, 17, t);
    AIR.uLamps.value = 1 - 0.62 * smooth(1.5, 7, t) + 0.62 * smooth(64, 74, t);
    once('klaxon', 1.2, () => [0, 1.3, 2.6].forEach((a) => S.horn(50, a, 0, 0.05)));
    once('quake', 3.5, () => S.level(S.quake?.g ?? S.hum, 1.6, 2));
    once('tune', 9.5, () => S.tune('away'));
    once('chocks', 13.5, () => {
      S.clang(150, 0.2, 0, 1.4);
      S.thump(1);
      this.shake = 0.8;
    });
    once('hats', 15, () => {
      for (const c of Object.values(this.crew)) c.hatWant = c.id === 'niece' ? 0 : 1;
    });
    const go = Math.max(0, t - 13.5);
    // Down the slip, over the sill, and out; then it's let out to its proper size.
    const z = -(go < 26 ? 1.42 * go * go : 1.42 * 26 * 26 + (go - 26) * 73.8 * Math.max(0.4, 1 - (go - 26) * 0.012));
    const out_ = smooth(-820, -2700, z), s = 1 + out_ * 1.15;
    p.group.position.set(MIDDLE.x + out_ * 60, MIDDLE.y + out_ * 200, Math.max(z, -4300));
    p.group.scale.setScalar(s);
    y.bogie.position.z = Math.max(-520, z);
    const lit = smooth(-250, -1100, z);
    LIGHT.uSun.value.setRGB(4.2 * lit + 1.6 * y.open, 3.9 * lit + 1.4 * y.open, 3.5 * lit + 1.25 * y.open);
    LIGHT.uKey.value.setRGB(3.1, 2.75, 2.25).multiplyScalar(1 - lit);
    LIGHT.uFill.value.setRGB(0.16, 0.24, 0.33).multiplyScalar(1 - lit * 0.86);
    once('quiet', 24, () => S.level(S.quake?.g ?? S.hum, 0, 5));
    once('horns', 27.5, () => [[45, 0, -0.8], [43, 0.9, 0.7], [47, 1.5, -0.3], [40, 2.4, 0.9], [38, 3.3, 0], [45, 4.2, 0.5]].forEach(([n, a, q]) => S.horn(n, a, q, 0.10)));
    once('talk', 33, () => this.say('watching'));
    once('wave', 41, () => this.twinkle());
    once('waves', 45, () => {
      for (const c of Object.values(this.crew)) c.waveWant = 1;
    });
    once('photo', 52, () => (this.wantPhoto = true));
    once('after', 57, () => {
      for (const c of Object.values(this.crew)) c.hatWant = c.waveWant = 0;
      this.finish('launch');
      this.say('after', () => this.wait(1.5, () => this.end()));
    });
  }

  /** A very small flash of lightning, from a very small cloud, a long way off. */
  twinkle() {
    for (const [a, k] of [[0, 1], [0.35, 0.7], [1.5, 1]]) this.wait(a, () => (this.flash = k));
  }

  end() {
    if (this.phase === 'end') return;
    this.phase = 'end';
    this.onEnd?.();
  }

  // ------------------------------------------------------------ every frame

  light(dt, snap) {
    const eye = this.camera.position, day = this.yard.open;
    // The nearest few lamps are real. They fade as they hand over.
    const near_ = this.gallery.lamps.map((q) => ({ q, d: q.p.distanceTo(eye) - q.w * 1.5 })).filter((q) => q.d < 34).sort((a, b) => a.d - b.d).slice(0, this.lights.length).map((q) => q.q);
    for (const s of this.lights) {
      const keep = near_.includes(s.lamp);
      s.k = snap ? 1 : clamp(s.k + (keep ? 1 : -1) * dt * 3.2);
      if (!keep && (s.k <= 0 || snap)) {
        s.lamp = near_.find((q) => !this.lights.some((o) => o.lamp === q)) ?? null;
        if (s.lamp) {
          s.l.position.copy(s.lamp.p);
          s.l.color.copy(s.lamp.c);
        }
      }
      s.l.intensity = s.lamp ? s.lamp.w * 15 * s.k * AIR.uLamps.value : 0;
    }
    // One light from the hall, which swings round to the doors when they open.
    const top = this.phase === 'top' || (this.phase === 'ride' && this.ride.t > 0.5);
    const from = top ? LIGHT.uKeyDir.value.clone() : new T.Vector3(0.24, 0.84, -0.48).lerp(new T.Vector3(0.05, 0.40, -0.92), smooth(0.05, 0.7, day)).normalize();
    this.sun.color.setRGB(1, 0.86 + day * 0.06, 0.70 + day * 0.18);
    this.sun.intensity = top ? 3.4 : 1.9 + day * 2.0;
    this.sky.intensity = 0.55 - day * 0.12;
    const c = eye.clone().addScaledVector(new T.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)), 13);
    c.set(Math.round(c.x), top ? Math.round(eye.y) : 0, Math.round(c.z));
    this.sun.target.position.copy(c);
    this.sun.position.copy(c).addScaledVector(from, 70);
    // Once it's out, the glare goes and it's just the dark, and the stars, and one more thing in it.
    const clear = this.launchT > 0 ? smooth(25, 39, this.launchT) : 0;
    AIR.uHzD.value = 0.00062 * (1 - 0.55 * clear);
    AIR.uHzGlow.value.setRGB(0.95, 0.80, 0.62).multiplyScalar(day * 0.62 * (1 - 0.86 * clear));
    AIR.uHzLow.value.set(0x3a2a1c).multiplyScalar(1 - day * 0.45);
    AIR.uHzHigh.value.set(0x24506b).multiplyScalar(1 - day * 0.35);
  }

  world(dt) {
    const u = this.planet.u, W = this.want, S = this.sound;
    u.uHeat.value = near(u.uHeat.value, W.heat * (0.9 + 0.1 * Math.sin(this.time * 2.1)), dt, 0.8);
    u.uPlates.value += clamp(W.plates - u.uPlates.value, -dt * 0.13, dt * 0.13);
    if (W.rock && u.uRock.value === 0) u.uFrom.value.copy(this.planet.own(new T.Vector3(...polar(place('heights').th, 1))));
    u.uRock.value = clamp(u.uRock.value + W.rock * dt / 11);
    u.uRaise.value = near(u.uRaise.value, W.raise * smooth(0, 0.3, u.uRock.value), dt, 1.1);
    const lvl = seaLevel(W.sea), was = u.uSea.value;
    if (W.sea > 0) {
      u.uWet.value = 1;
      const v = clamp(lvl - (was || 0.1), -dt * 0.055, dt * 0.055);
      u.uSea.value = (was || 0.1) + v;
      const flow = clamp((lvl - u.uSea.value) * 22);
      this.yard.fill = flow;
      if (S.water) {
        S.level(S.water.g, flow * 0.045, 0.5);
        S.level(S.deep.g, flow * 0.6, 0.6);
      }
    }
    u.uAirAmt.value = near(u.uAirAmt.value, W.air, dt, 1.4);
    u.uCloud.value = near(u.uCloud.value, W.cloud, dt, 0.7);
    u.uSnow.value = near(u.uSnow.value, W.snow, dt, 0.4);
    this.spin = near(this.spin, W.spin, dt, 0.6);
    this.planet.update(dt, this.spin);
    for (const [id, v] of Object.entries(W.lever)) {
      const m = this.gallery.machines[id];
      m.at = near(m.at ?? 0, v, dt, 9);
      m.set(m.at);
    }
  }

  people(dt) {
    const eye = this.camera.position;
    for (const p of Object.values(this.crew)) {
      if (!p.g.visible) continue;
      const far = p.g.position.distanceTo(eye);
      p.hatUp = near(p.hatUp, p.hatWant ?? 0, dt, 2.2);
      p.wave = near(p.wave, p.waveWant ?? 0, dt, 2.5);
      if (this.launchT > 4 && this.phase !== 'end') p.gaze = p.id === 'niece' && this.line?.who === 'niece' ? null : this.planet.group.position;
      if (p.walk) {
        const [th, r] = toPolar(p.g.position.x, p.g.position.z), d = p.walk.th - th, l = Math.hypot(d * r, p.walk.r - r);
        if (l < 0.15) {
          p.walk = null;
          p.turns = true;
        } else {
          const s = Math.min(1, dt * 2.7 / l), [x, , z] = polar(th + d * s, r + (p.walk.r - r) * Math.min(1, s * 4));
          const face = Math.atan2(x - p.g.position.x, z - p.g.position.z);
          p.turns = false;
          p.yaw += Math.atan2(Math.sin(face - p.yaw), Math.cos(face - p.yaw)) * Math.min(1, dt * 6);
          p.g.position.set(x, Math.abs(Math.sin(this.time * 7)) * 0.045, z);
          p.g.rotation.z = Math.sin(this.time * 7) * 0.075;
          p.striding = true;
        }
      }
      if (far < 40 || this.launchT >= 0) p.update(dt, eye);
      if (p.walk) p.g.rotation.z = Math.sin(this.time * 7) * 0.075;
    }
    // Stint, on the ceiling and then not.
    const s = this.crew.stint;
    if (s.free) {
      const floor = 0;
      if (this.gallery.gravityOn) {
        this.falling += dt;
        const y = 4.55 - 4.9 * this.falling ** 2, k = smooth(0, 0.7, this.falling);
        s.g.position.y = Math.max(floor, y - Math.sin(k * Math.PI) * 0);
        s.g.rotation.z = Math.PI * (1 - k);
        if (this.falling > 0.98) {
          s.free = false;
          s.g.position.y = floor;
          this.sound.thump(0.7);
        }
      } else {
        s.g.position.y = 4.55 + Math.sin(this.time * 0.6) * 0.08;
        s.g.rotation.z = Math.PI + Math.sin(this.time * 0.35) * 0.12;
        s.blob.visible = false;
      }
    } else s.blob.visible = true;
  }

  walk(dt, input) {
    const top = this.phase === 'top';
    let [f, r] = input.move;
    this.move = input.move;
    const g = this.grip;
    if (g) {
      f = r = 0;
      this.x = near(this.x, g.x, dt, 7);
      this.z = near(this.z, g.z, dt, 7);
    }
    if (this.zoomed && (f || r)) {
      this.zoomed = false;
      this.closeNote();
    }
    const sp = (input.run ? 7.4 : 4.1) * (top ? 0.86 : 1), s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    this.vx = near(this.vx, (-s * f + c * r) * sp, dt, 11);
    this.vz = near(this.vz, (-c * f - s * r) * sp, dt, 11);
    const before = [this.x, this.z];
    if (Math.hypot(this.vx, this.vz) > 0.02) {
      // Small steps, so that running can't take you through a crate.
      const n = Math.ceil(Math.hypot(this.vx, this.vz) * dt / 0.12);
      for (let i = 0; i < n; i++) [this.x, this.z] = (top ? this.top : this.ground).move(this.x, this.z, this.vx * dt / n, this.vz * dt / n);
    }
    const d = Math.hypot(this.x - before[0], this.z - before[1]);
    this.pace = g ? 0 : d / Math.max(dt, 1e-3);
    this.walked += g ? 0 : d;
    const was = this.bob;
    this.bob += g ? 0 : d * (input.run ? 1.9 : 2.25);
    if (Math.floor(this.bob / Math.PI) !== Math.floor(was / Math.PI)) {
      const [th, q] = toPolar(this.x, this.z), inside = PLACES.some((p) => (p.kind === 'shop' || p.kind === 'room') && Math.abs(into(p.th, this.x, this.z)[0]) < 8 && q > RO);
      this.sound.step(top ? 'grass' : inside ? 'tile' : 'deck', input.run ? 1.25 : 1);
      void th;
    }
    this.y = top ? near(this.y, topY(this.x, this.z), dt, 14) : 0;
  }

  update(dt, input) {
    this.time += dt;
    AIR.uTime.value = this.time;
    this.fade = near(this.fade, this.fadeTo, dt, 3.2);
    for (const w of this.waits) w.t -= dt;
    const due = this.waits.filter((w) => w.t <= 0);
    if (due.length) this.waits = this.waits.filter((w) => w.t > 0);
    for (const w of due) w.fn();

    this.move = input.move;
    const playing = ['shift', 'top', 'ride'].includes(this.phase);
    if (playing) {
      const slow = this.zoomed ? 0.22 : 1;
      this.yaw -= input.look[0] * slow;
      this.pitch = clamp(this.pitch - input.look[1] * slow, -1.45, 1.45);
      this.speak(dt);
      if (this.phase !== 'ride') this.walk(dt, input);
      const g = this.grip;
      if (g) {
        const before = g.v, step = g.turn(input.turn, dt, input.hold);
        if (step && Math.floor(before / step) !== Math.floor(g.v / step)) this.sound.tick(0.7);
      }
      this.launch(dt);
    }
    if (this.phase === 'ride') {
      const [f, r] = input.move, s = Math.sin(this.yaw), c = Math.cos(this.yaw);
      this.off.x = clamp(this.off.x + (-s * f + c * r) * dt * 1.4, -0.7, 0.7);
      this.off.y = clamp(this.off.y + (-c * f - s * r) * dt * 1.4, -0.7, 0.7);
      if (this.ride.update(dt, this.ride.dir > 0 ? 40 : 30)) this.arrive();
      if (this.sound.wind) this.sound.level(this.sound.wind.g, this.ride.dir ? 0.35 : 0.05, 1.5);
    } else if (this.sound.wind) this.sound.level(this.sound.wind.g, this.phase === 'top' ? 0.16 : this.yard.open * 0.2, 1.5);

    this.world(dt);
    if (this.growing.length || this.shots.length || this.shift.is('growing')) this.fly(dt);
    this.setMoon(dt);
    this.yard.update(dt, this.camera, this.px ?? 900);
    this.gallery.update(dt, this.time);
    this.see(dt);
    this.people(dt);
    this.follow(dt);
    this.light(dt);
    this.top.update(this.camera.position, this.yaw);
    if (playing) this.words(dt);
    this.ui.update(dt);
    if (playing && (this.clankIn -= dt) < 0) {
      this.clankIn = 3 + Math.random() * 8;
      if (this.launchT < 0) this.sound.elsewhere();
    }
  }

  /** The stray cloud, and where it wants to be. */
  follow(dt) {
    const c = this.cloud;
    if (c.mode === 'hidden') return;
    let goal = null;
    const moving = (this.pace ?? 0) > 0.4 || this.phase === 'ride' || this.grip || this.line;
    if (this.phase === 'top' && this.shift.is('byhand')) goal = CROWN.clone().add(new T.Vector3(0, 1.9 + Math.sin(this.time * 1.1) * 0.1, 0));
    if (this.phase === 'ride') goal = this.camera.position.clone().add(new T.Vector3(-Math.sin(this.yaw) * 0.9 + Math.cos(this.yaw) * 0.55, 0.12, -Math.cos(this.yaw) * 0.9 - Math.sin(this.yaw) * 0.55));
    const was = c.raining;
    c.update(dt, this.camera.position, this.yaw, moving, goal);
    if (c.raining && !was && c.mode === 'follow') this.sound.coo('sad');
  }

  /** Put the camera where your eyes are. */
  see(dt) {
    const cam = this.camera, e = new T.Vector3();
    this.shake = near(this.shake, 0, dt, 2.2);
    let roll = 0, fov = 68;
    if (this.phase === 'title' || this.phase === 'entering') {
      // Out over the drop, looking along the whole curve of the gallery.
      const t = this.time * 0.05, a = -0.60 + Math.sin(t) * 0.012;
      cam.position.set(...polar(a, RI + 4.5 + Math.sin(t * 0.7) * 1.5, 8.4 + Math.sin(t * 1.3) * 0.8));
      cam.lookAt(50, 72 + Math.sin(t) * 4, 214);
      fov = 62;
    } else {
      if (this.phase === 'ride') {
        e.copy(this.ride.cab.position).add(new T.Vector3(this.off.x, EYE, this.off.y));
        roll = Math.sin(this.time * 0.9) * 0.006;
      } else e.set(this.x, this.y + EYE + Math.abs(Math.sin(this.bob)) * 0.045 * (this.calm ? 0 : 1), this.z);
      if (this.blend !== undefined && this.blend < 1) {
        this.blend = Math.min(1, this.blend + dt / 1.6);
        e.lerpVectors(this.from, e, smooth(0, 1, this.blend));
        if (this.phase === 'top') this.y = topY(this.x, this.z);
      }
      if (!this.calm) roll += Math.sin(this.bob) * 0.0022;
      const q = this.calm ? 0 : this.shake * 0.05 + (this.launchT > 3.5 && this.launchT < 26 ? 0.012 : 0);
      cam.position.copy(e).add(new T.Vector3(Math.sin(this.time * 41) * q, Math.sin(this.time * 47) * q, Math.sin(this.time * 37) * q));
      cam.rotation.set(this.pitch, this.yaw, roll, 'YXZ');
    }
    this.zoom = near(this.zoom, this.zoomed ? 1 : 0, dt, 7);
    fov += (9 - fov) * this.zoom;
    // Tall screens see as far to the sides as they reasonably can.
    if (cam.aspect < 1.1) fov = 2 * Math.atan(Math.tan(fov * Math.PI / 360) * Math.min(1.42, 1.1 / cam.aspect)) * 180 / Math.PI;
    if (Math.abs(cam.fov - fov) > 0.01) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
    cam.updateMatrixWorld();
    this.flash = near(this.flash ?? 0, 0, dt, 7);
  }

  /** What's on screen to read. */
  words(dt) {
    const g = this.grip, touch = this.touch;
    if (this.note) {
      this.noteFor -= dt;
      if (this.noteFor <= 0 || Math.hypot(this.x - this.note.x, this.z - this.note.z) > 1.6) {
        this.closeNote();
        if (this.zoomed && this.noteFor <= -99) this.zoomed = false;
      }
    }
    let aim = false;
    if (g) {
      this.ui.prompt(g.holds ? 'E' : 'E', touch ? g.say : g.holds ? 'Hold to pump' : g.say);
      aim = g.kind === 'gun';
    } else {
      const h = this.reach();
      this.aimed = h;
      const skip = this.line && (!h || h.who);
      this.ui.prompt('E', h && !skip ? h.say() : skip && this.line.t > 0.6 ? 'Go on' : '');
      aim = !!h && !skip;
      if (h?.tell && !this.line) this.tell(h);
      else if (this.told) this.untell();
    }
    document.body.classList.toggle('aim', aim);
    this.ui.set('help', g ? (touch && !g.holds && g.kind !== 'gun' ? g.help.replace('A and D', 'drag on the left') : g.help) : '');
    // Which way to the next job.
    const j = this.shift.now;
    let text = '', way = '';
    if (j) {
      text = j.name;
      if (j.id === 'snags' && this.phase === 'top') text = `Clear three snags (${this.shift.snags.size} of 3)`;
      if (this.phase === 'shift') {
        const [th] = toPolar(this.x, this.z), d = (place(j.at).th - th) * RO;
        way = j.id === 'clock' || Math.abs(d) < 9 ? '' : `${d > 0 ? '→' : '←'} ${Math.round(Math.abs(d) / 5) * 5} m`;
      } else if (this.phase === 'top' && j.id !== 'launch') {
        const p = j.id === 'byhand' ? CROWN : SNAGS.filter((s) => !this.shift.snags.has(s)).map((s) => this.top.snags[s].p).sort((a, b) => Math.hypot(a.x - this.x, a.z - this.z) - Math.hypot(b.x - this.x, b.z - this.z))[0];
        if (p) way = this.bearing(p);
      } else if (this.phase === 'top') way = this.bearing(new T.Vector3(LANDING.x, 0, LANDING.z));
      if (j.id === 'launch' && this.phase === 'top') text = 'Back to the car';
    }
    this.ui.next(this.launchT >= 0 ? '' : text, way);
    // The tannoy, when nobody else is talking.
    if (this.phase === 'shift' && this.shift.job > 0 && !this.line && !this.lines.length && !g && this.launchT < 0 && (this.tannoyIn -= dt) < 0) {
      this.tannoyIn = 55 + Math.random() * 40;
      this.say([['tannoy', TANNOY[this.tannoyN++ % TANNOY.length]]]);
    }
  }

  bearing(p) {
    const a = Math.atan2(-(p.x - this.x), -(p.z - this.z)) - this.yaw, d = Math.hypot(p.x - this.x, p.z - this.z);
    const k = Math.round(Math.atan2(Math.sin(a), Math.cos(a)) / (Math.PI / 4));
    return `${{ 0: '↑', 1: '↖', 2: '←', 3: '↙', 4: '↓', '-1': '↗', '-2': '→', '-3': '↘', '-4': '↓' }[k]} ${Math.round(d)} m`;
  }

  /** The small print under something you might choose. */
  tell(h) {
    if (this.told === h) return;
    this.told = h;
    this.ui.caption(h.say().replace('Choose: ', ''), h.tell());
  }

  untell() {
    this.told = null;
    if (!this.line) this.ui.caption('', '');
  }

  /** Hang the worlds you've already sent off. */
  hang() {
    const last = this.worlds.slice(-6);
    this.gallery.frames.forEach((m, i) => {
      const w = last[i];
      m.material.uniforms.uOn.value = 0;
      if (!w?.img) return;
      const im = new Image();
      im.onload = () => {
        const t = new T.Texture(im);
        t.needsUpdate = true;
        m.material.uniforms.uMap.value = t;
        m.material.uniforms.uOn.value = 1;
      };
      im.src = w.img;
    });
  }

  /** Jump to the start of a job, with everything before it done. For tests and for looking around. */
  skipTo(id) {
    const s = this.shift, W = this.want, w = s.world, n = JOBS.findIndex((j) => j.id === id);
    if (n < 0) return;
    this.phase = 'shift';
    this.fade = this.fadeTo = 1;
    this.lines = [];
    this.waits = [];
    const did = (j) => JOBS.findIndex((q) => q.id === j) < n, u = this.planet.u;
    s.job = n;
    this.gallery.shutter.up = this.gallery.shutter.target = n ? 1 : 0;
    if (n) {
      const [x, z] = out(place('middles').th, 3.5, -11.7);
      this.crew.dunnock.stand(x, 0, z, place('middles').th + 1);
    }
    if (did('middles')) {
      W.heat = u.uHeat.value = 1;
      W.plates = u.uPlates.value = 1.08;
    }
    if (did('heights')) {
      w.lift = 0.75;
      this.planet.setStyle(w.heights);
      W.rock = u.uRock.value = 1;
      W.raise = u.uRaise.value = 0.8;
      u.uFrom.value.set(0, 0, 1);
    }
    if (did('seas')) {
      w.sea = W.sea = 0.55;
      u.uSea.value = seaLevel(0.55);
      u.uWet.value = 1;
      this.planet.setDye(w.dye);
    }
    if (did('air')) {
      W.air = u.uAirAmt.value = W.snow = u.uSnow.value = 1;
      W.cloud = u.uCloud.value = 0.56;
      this.cloud.comeOut(this.gallery.spots.bench);
    }
    if (did('growing')) {
      const dirs = [[0.1, 0.25, 0.95], [-0.7, 0.1, 0.7], [0.8, 0.3, 0.5], [0.3, -0.5, 0.8], [-0.4, 0.7, 0.6], [0.6, -0.1, -0.8]];
      dirs.forEach((d, i) => {
        const v = new T.Vector3(...d).normalize();
        s.sow([v.x, v.y, v.z], i % 3 === 2 ? 1 : 0);
        this.planet.sow(i, v, i % 3 === 2 ? 1 : 0, 0.6);
      });
      this.planet.sow(SHOTS, new T.Vector3(0, 1, 0), 0, 0.85);
      this.planet.sow(SHOTS + 1, new T.Vector3(-0.3, -0.35, -0.9).normalize(), 1, 0.95);
      this.shotsLeft = 0;
    }
    if (did('moons')) {
      w.moon = 1;
      this.hangMoon(1);
      this.moonK = 1;
    }
    if (did('gravity')) {
      this.gallery.gravityOn = true;
      this.falling = 5;
      W.lever.gravity = 1;
      W.spin = 0.016;
    }
    if (did('snags')) SNAGS.forEach((q) => s.snags.add(q));
    if (did('byhand')) {
      w.byhand = true;
      this.cloud.mode = 'gone';
      this.cloud.g.visible = false;
      this.gather();
    }
    const p = place(s.now.at);
    [this.x, this.z] = out(p.th, id === 'clock' ? 0.9 : -3, id === 'clock' ? 9 : -7);
    this.yaw = p.th;
    this.ui.jobs(s);
  }
}
