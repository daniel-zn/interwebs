// The shift, start to finish: where you are, what your hand can do, who's talking, and what each job
// does to the world on the slip.
//
// Three things are drawn one over another. The yard, in units of twenty-one kilometres. The planet, measured
// from your eye. And whatever's near you, in metres, from a spot nearby (see frame.js).
import * as T from '../vendor/three.js';
import { Arm } from './arm.js';
import { Cloud } from './cloud.js';
import { Gallery } from './gallery.js';
import { AIR } from './glsl.js';
import { DOWN, END, HANG, LANDING, POST, PULPIT, PY, RI, RO, U, Ground, PLACES, into, out, place, polar, toPolar } from './layout.js';
import { CEILING, Car, FLOOR, far, fast } from './car.js';
import { Down } from './down.js';
import { Frame } from './frame.js';
import { Hand, TOOLS } from './hand.js';
import { Odds } from './odds.js';
import { Line } from './line.js';
import { Beast, FEATURES, Herds, anyBeast } from './beasts.js';
import { Birds } from './birds.js';
import { Extras } from './extras.js';
import { LEVER } from './aftercare.js';
import { Outing } from './outing.js';
import { Meadow } from './meadow.js';
import { Companion } from './companion.js';
import { CREW, Person } from './people.js';
import { KEY, KEYRGB, LIGHT, Planet, SUN, makeMoon } from './planet.js';
import { PX, motes } from './points.js';
import { Anchor, RAD, add as plus, angle, dot, findSeed, len, mul, seaMetres, unit } from './sphere.js';
import { rng } from './gfx.js';
import { EARLY, LATE, NOTES, NO_PORTRAITS, SNAG_NOTES, STAFF, TALK, TANNOY } from './script.js';
import { CURIOS, DYES, HEIGHTS, JOBS, MOONS, SHELLS, SHOTS, SNAGS, Shift, settle } from './state.js';
import { Surround } from './surround.js';
import { CROWN, Top, topY } from './top.js';
import { Yard } from './yard.js';

const EYE = 1.62;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const near = (a, b, dt, k) => a + (b - a) * (1 - Math.exp(-dt * k));
const swing = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const V3 = (x, y, z) => new T.Vector3(x, y, z);
const dockTh = place('dock').th;
const DOCK = polar(dockTh, RI - 2.2, 0.32); // where the car's floor sits when it's in
const STEP_OFF = out(dockTh, 0, -11.2);
/** The gallery's own directions are the yard's. It hangs a thousand kilometres over the landing place. */
const HOME = new Frame(plus(mul(DOWN, RAD + HANG), [0, 0, 470], -1));
// Where the moon's hung to begin with, and where it's got to by the time you're down there looking up.
const MOON = { at: [-309, 418, -105], later: [-223, 499, 100], size: 60 }; // in yard units, from the middle of the world

export class Game {
  constructor({ renderer, scene, camera, yard, tier, sheet, sound, ui, calm, worlds }) {
    Object.assign(this, { renderer, scene, camera, yard, tier, sheet, sound, ui, calm, worlds });
    this.phase = 'title';
    this.time = 0;
    this.fade = 0;
    this.fadeTo = 1;
    this.ground = new Ground();
    this.shift = new Shift();
    // Everything on the gallery, so that it can be left behind.
    this.hall = new T.Group();
    scene.add(this.hall);
    this.frame = HOME;
    this.away_ = [0, 0, 0]; // how far the world has gone, in metres
    this.planet = new Planet(renderer, tier, new Anchor(DOWN));
    this.far = { scene: new T.Scene(), camera: new T.PerspectiveCamera(68, 1, 1000, 3e7) };
    this.far.scene.add(this.planet.sky);
    this.yardCam = new T.PerspectiveCamera(68, 1, 0.5, 14000);
    this.hand = new Hand(this.planet);
    this.arm = new Arm(yard.scene.environment, yard.key, yard.fillIn);
    this.meadow = new Meadow(renderer, this.planet, tier);
    scene.add(this.meadow.g);
    this.top = new Top(scene, this.planet, this.meadow, sheet);
    this.gallery = new Gallery(this.hall, this.ground, sheet);
    this.gallery.onThump = (k) => {
      sound.thump(k);
      this.shake = Math.max(this.shake, k * 0.5);
    };
    this.motes = motes(tier.dust, rng(8));
    this.hall.add(this.motes);
    this.car = new Car(scene);
    this.wire = new Line(scene);
    this.cloud = new Cloud(scene);
    sheet.finish();

    this.crew = {};
    for (const id of CREW) {
      const p = (this.crew[id] = new Person(id));
      this.hall.add(p.g);
    }
    this.lights = Array.from({ length: tier.lights }, () => {
      const l = new T.PointLight(0xffd0a0, 0, 17, 1.7);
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
    // The nearest lamp of all throws shadows.
    this.bulb = tier.name === 'low' ? null : new T.SpotLight(0xffd9ae, 0, 15, 1.22, 0.85, 1.7);
    if (this.bulb) {
      this.bulb.castShadow = true;
      this.bulb.shadow.mapSize.setScalar(1024);
      this.bulb.shadow.camera.near = 0.3;
      this.bulb.shadow.bias = -0.0012;
      this.bulb.shadow.normalBias = 0.03;
      this.bulb.shadow.radius = 3;
      this.hall.add(this.bulb, this.bulb.target);
      this.spotK = 0;
    }
    this.surround = new Surround(renderer, tier);
    this.sky = new T.HemisphereLight(0x8fb6c8, 0x6a4a30, 0.55);
    scene.add(this.sky);

    this.shell = new T.Mesh(new T.SphereGeometry(1, 16, 12), new T.MeshBasicMaterial({ color: 0xffd890 }));
    this.shell.visible = false;
    scene.add(this.shell);
    this.odds = new Odds(this);
    this.things = this.hands();
    this.out = new Outing(this);
    // What gets let out on it: one to look at, and then all of them.
    this.beast = new Beast(anyBeast(), tier);
    this.gallery.table.g.add(this.beast.g);
    this.herds = new Herds(this.planet, tier);
    this.birds = new Birds(this.planet, tier);
    scene.add(this.herds.g, this.birds.g);
    this.extras = new Extras(this.hall, this.ground, tier.name ?? 'medium');
    this.way = new Down(this);
    this.companion = new Companion(this);
    this.reset();
  }

  /** Back to the start of a shift, on a new world. */
  reset(world = null) {
    this.out.end();
    this.way.end();
    this.odds.reset();
    this.companion.reset();
    const s = (this.shift = new Shift());
    if (world) s.world = world;
    else s.world.seed = findSeed(DOWN);
    const p = this.planet, u = p.u;
    p.setSeed(s.world.seed);
    p.setStyle(s.world.heights);
    this.hand.clear();
    p.remark([]);
    if (!world) s.world.hand = this.hand.strokes;
    p.brush(null);
    p.struck = null;
    this.arm.on = false;
    this.arm.out = 0;
    this.handy = false;
    this.wheel = 0;
    this.herds.set(null);
    this.birds.clear();
    this.ui.maker(null);
    this.ui.tools(null);
    this.busy = null; // the job somebody's just started off, until it's finished
    this.gallery.machines.moving.drop = -1;
    p.from = [...DOWN];
    this.away_ = [0, 0, 0];
    this.planetOut = 0;
    for (const [k, v] of Object.entries({ uPlates: 0.7, uHeat: 0, uRaise: 0, uRock: 0, uSea: 0, uWet: 0, uAirAmt: 0, uCloud: 0, uSnow: 0 })) u[k].value = v;
    for (const v of p.sown) v.r = 0;
    this.want = { heat: 0, plates: 0.7, rock: 0, raise: 0, sea: 0, air: 0, cloud: 0, snow: 0, lever: {} };
    this.growing = [];
    this.shots = [];
    if (this.moon) this.yard.group.remove(this.moon);
    if (this.chain) this.yard.group.remove(this.chain);
    this.moon = this.chain = null;
    this.moonK = this.moonGo = this.moonAng = 0;
    this.sowing = false;
    this.flash = 0;
    this.falling = 0;
    this.blend = undefined;
    this.done = {};
    const S = this.sound;
    for (const n of [S.motor, S.quake?.g, S.water?.g, S.deep?.g]) S.level(n, 0, 0.2);
    this.hall.visible = true;
    LIGHT.uSun.value.setRGB(0, 0, 0);
    LIGHT.uKey.value.setRGB(...KEYRGB);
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
    this.top.clear(this);
    this.frame = HOME;
    this.car.put(HOME.out(V3(...DOCK)));
    this.docked = true;
    this.flying = false;
    this.driving = null;
    this.trips = 0;
    this.beenThere = this.warned = false;
    this.haze = 0.00092;
    this.fresh = true;
    this.hall.matrixAutoUpdate = true;
    this.ui.set('dial', '');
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
    this.stand();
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
    if (this.crew.wheatear) at('wheatear', 'moving', -3.6, 3.4, 0, -0.5);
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
    this.lines.push(...list.map(([who, text, name, b]) => ({ who, text: text.replace('{name}', this.shift.world.name), name, b })));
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
      this.sound.quiet();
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
    if (who.tannoy) who.ding ? this.sound.ding() : this.sound.chime();
    this.ui.caption(next.name ?? who.name, next.text);
    if (next.b) next.b.talk = dur;
    if (who.bell) this.sound.ping();
    else if (who.cry) this.sound.cry(next.text.endsWith('!') ? 'happy' : 'call', { ...this.herds.recipe, small: (next.b?.size ?? 1) < 0.7 }, 1.1);
    else this.sound.speak(who, Math.min(dur - 0.9, next.text.length * 0.042), next.text);
    this.crew[next.who]?.says?.(next.text, Math.min(dur - 0.9, next.text.length * 0.042));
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
      // Next door is so far off that where you're standing makes no odds.
      this.yaw = 0.07 - Math.atan2(1250, HOME.o[2] / U);
      this.pitch = -Math.atan2(HOME.o[1], Math.hypot(1250 * U, HOME.o[2]));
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
      if (['buns', 'accounts', 'odds'].includes(id)) continue;
      add(sp[id], id === 'airnotice' || id === 'incident' ? 3.6 : 2.9, walk, () => (id === 'telescope' ? 'Look through it' : `Look: ${NOTES[id][0].toLowerCase()}`), () => this.read(id), { low: true });
    }
    add(sp.odds, 2.7, walk, () => (this.odds.busy ? 'Look: a brass plate' : 'Pull the lever'), () => this.odds.pull());
    add(sp.oddscard, 2.9, walk, () => `Look: ${NOTES.odds[0].toLowerCase()}`, () => this.read('odds'), { low: true });
    add(sp.oddsticket, 2.9, () => walk() && !!this.odds.ticket, () => 'Take the ticket', () => this.odds.take());
    // Whatever it's fitted to the world, down at the landing place. Doors come in twos.
    for (const i of [0, 1]) {
      const p = new T.Vector3();
      add(p, 0, () => {
        const o = this.top.odd, h = o?.hands[i];
        if (this.phase !== 'top' || !this.atSite || !h) return false;
        p.copy(h);
        e.r = o.reach;
        return true;
      }, () => this.top.odd.say, () => this.top.odd.act(this, i), { low: true });
      const e = list.at(-1);
    }
    // The staff.
    const person = (id, act, on = () => true) => add(null, 3.4, () => walk() && this.crew[id]?.g.visible && on(), () => (this.met.has(id) || ['dunnock'].includes(id) ? `Talk to ${STAFF[id].name}` : 'Say hello'), act, { who: id });
    person('dunnock', () => this.chat('dunnock'));
    person('twite', () => this.meet('twite', 'heights'));
    person('smew', () => this.meet('smew', 'seas'));
    person('knot', () => this.meet('knot', 'air'));
    person('ruff', () => this.meet('knot', 'air'));
    person('wheatear', () => this.meet('wheatear', 'moving'));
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
    add(sp.moving0, 2.9, () => walk() && S().is('moving'), () => (S().picked.moving ? 'Change your mind' : 'Make an animal'), () => this.hold('making'));
    choice('moons', MOONS, (i) => {
      this.sound.ring(i);
      this.shift.world.moon = i;
      S().picked.moons = true;
      this.gallery.moonStock[i].visible = false;
      this.hangMoon(i);
      this.say([['whinchat', 'Ooh. That one. Hoist’s on the pulpit. Gently.']]);
    });

    // The machines.
    const machine = (job, say, ready, act) => add(sp[job], 2.7, () => walk() && this.busy !== job, () => (S().done(job) ? 'Look: a stamped machine' : S().is(job) && ready() ? say : 'Look: the chalk on it'), () => {
      if (S().done(job)) this.show('Passed', LATE);
      else if (!S().is(job)) this.show('Chalked on the side', EARLY);
      else if (!ready()) this.show('A label, tied on', { heights: 'CHOOSE A PATTERN FIRST. They’re on the bench.', seas: 'NO DYE, NO SEA. Tanks are in the shop.', growing: 'NOT LOADED. Shells are on Pipit’s bench.', moving: 'EMPTY. See the turntable. (Somebody’s added: PLEASE.)', moons: 'NOTHING ON THE HOOK. Choose one in the cellar.', launch: 'NOT UNTIL IT HAS A NAME. See the Niece.' }[job] ?? EARLY);
      else act();
    });
    machine('middles', 'Pull the lever', () => true, () => this.lightMiddle());
    machine('heights', 'Take the crank', () => S().picked.heights, () => this.hold('heights'));
    machine('seas', 'Take the wheel', () => S().picked.seas, () => this.hold('seas'));
    add(sp.shaping, 2.7, () => walk() && (S().is('shaping') || S().done('shaping')), () => 'Take hold of the long arm', () => this.hold('shape'));
    add(sp.shaping, 2.7, () => walk() && !S().is('shaping') && !S().done('shaping'), () => 'Look: the chalk on it', () => this.show('Chalked on the side', EARLY));
    machine('air', 'Take hold', () => true, () => this.hold(this.want.air < 1 ? 'pump' : 'air'));
    machine('growing', 'Take the seed gun', () => S().picked.growing, () => this.hold('gun'));
    machine('moving', 'Let one out', () => S().picked.moving, () => this.letOut());
    machine('moons', 'Hoist it', () => S().picked.moons, () => this.hoist());
    machine('gravity', 'Switch it on', () => true, () => this.gravity());
    machine('launch', 'Knock out the chocks', () => S().world.name, () => this.away());
    const bobAt = new T.Vector3(...polar(place('gravity').th, RI - PULPIT.d + 1.2, 1.3));
    add(bobAt, 2.6, walk, () => 'Look: a plumb line', () => this.show('A plumb line', this.gallery.gravityOn ? 'It’s pointing at the world. So are you, slightly.' : 'It’s pointing wherever it likes. Nobody’s told it yet.'), { low: true });

    // The car, both ways, and what's at the top.
    add(sp.dock, 3, () => walk() && this.docked, () => (S().is('snags') || S().is('byhand') || (S().done('byhand') && this.launchT < 0) ? 'Step in' : 'Look: the car over the side'), () => {
      if (S().is('snags') || S().is('byhand')) this.ascend();
      else if (S().done('byhand') && this.launchT < 0) this.ascend();
      else this.show('The surface car', S().done('byhand') ? 'It’s ticking as it cools. You can smell grass on it.' : 'CLOSED UNTIL THERE’S GRAVITY. (There was an incident. They came down eventually.)');
    });
    for (const id of SNAGS) {
      add(null, 3, () => this.phase === 'top' && this.atSite && S().is('snags') && !S().snags.has(id), () => ({ ticket: 'Take the ticket', ladder: 'Fold the ladder', level: 'Take the spirit level' }[id]), () => {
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
    add(CROWN.clone().setY(CROWN.y + 1.9), 5.5, () => this.phase === 'top' && this.atSite && S().is('byhand') && this.cloud.mode === 'follow' && !this.lines.length, () => 'Let it go', () => this.letGo());
    // Going later, and whoever's there when you do.
    const later = () => (this.phase === 'top' && this.atSite && this.out.on && !this.out.later.busy ? this.out.later : null);
    add(null, 3.0, () => !!later(), () => (later().last ? 'Look: a brass plate' : LEVER.say), () => this.out.later.pull(), { lever: true });
    add(null, 3.4, () => later()?.era === 4 && !!later().desk, () => (later().signed ? 'Look: the form' : 'Sign the form'), () => this.out.later.sign(), { form: true });
    add(null, 4.4, () => !!later()?.era, () => `Talk to: ${this.met_2?.b.folk.name.toLowerCase()}`, () => this.met_2 && this.out.later.talk(this.met_2), { local: true });
    add(null, 3.2, () => this.phase === 'top' && !!this.herds.recipe, () => 'Say hello', () => this.pat(), { herd: true, low: true });
    add(null, 4.2, () => this.phase === 'top', () => 'Get in', () => this.getIn(), { car: true, low: true });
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
      else if (h.lever) p = this.out.later.handAt;
      else if (h.form) p = this.out.later.at(this.out.later.desk, 0, 1.0, 0);
      else if (h.local) p = (this.met_2 = this.out.later.folk.near(eye, 3.4))?.p;
      else if (h.herd) p = (this.met_ = this.herds.near(eye, 3))?.p;
      else if (h.car) p = this.frame.in(this.car.p).add(V3(0, 1.4, 0));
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
    if (this.phase === 'down') return this.way.use();
    if (this.companion.up) {
      this.companion.go();
      return;
    }
    if (this.grip) {
      this.grip.use?.();
      return;
    }
    if (this.phase === 'ride') {
      if (!this.handy) this.bell();
      return;
    }
    if (this.zoomed) {
      this.zoomed = false;
      this.closeNote();
      return;
    }
    const h = this.reach();
    // A line of talk comes first, unless your hand is on something that isn't talk.
    if (this.line && (!h || h.who || h.local)) {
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
    if (first && !this.shift.done(job)) this.say({ twite: 'twite_hello', smew: 'smew_hello', knot: 'air_hello', pipit: 'pipit_hello', wheatear: 'wheatear_hello', whinchat: 'whinchat_hello', stint: 'stint_hello' }[id]);
    else this.chat(id);
  }

  passed(job) {
    this.sound.stamp();
    this.wait(0.25, () => this.sound.tune('done'));
    this.ui.jobs(this.shift, job);
    this.companion.stamped(job);
  }

  finish(job) {
    if (this.shift.stamp(job)) this.passed(job);
  }

  wait(seconds, fn) {
    this.waits.push({ t: seconds, fn });
  }

  // ------------------------------------------------------------ the jobs

  /** Off to work: by the lift, the first time, or straight there. */
  begin(there = true) {
    if (this.phase !== 'title') return false;
    this.phase = 'entering';
    this.fadeTo = 0;
    this.wait(1, () => (there || this.way.been ? this.clockRoom() : this.way.go()));
    return true;
  }

  /** Where every shift starts, however you got there. */
  clockRoom() {
    this.phase = 'shift';
    this.fadeTo = 1;
    this.stand();
    this.ui.jobs(this.shift);
  }

  stand() {
    const c = place('clock');
    [this.x, this.z] = out(c.th, 0.9, 9.6);
    this.y = 0;
    this.yaw = c.th - 0.12;
    this.pitch = 0;
    this.vx = this.vz = 0;
    this.idle = 9;
    this.bob = 0;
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
    this.wait(1.5, () => {
      if (this.way.sung) this.sound.horn(38); // you've just had the tune, in the lift
      else this.sound.tune('reveal');
      this.way.sung = false;
    });
    this.wait(4.6, () => this.ui.title('Slip 42', 'Worlds made here. Mind your head.'));
    this.wait(9.5, () => this.say('hello', () => {
      this.stroll('dunnock', 'middles', 3.5, -11.7);
      this.companion.nudge = 14;
    }));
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
      this.busy = null;
      this.finish('middles');
      this.say('middles_done');
    });
  }

  /** Take hold of a machine. It keeps you there until you let go. */
  hold(kind) {
    const W = this.want, w = this.shift.world, G = this.gallery.machines, S = this.sound;
    const job = { heights: 'heights', seas: 'seas', pump: 'air', air: 'air', gun: 'growing', shape: 'shaping', making: 'moving' }[kind], m = G[job], th = place(job).th;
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
        use: () => (g.v < 0.04 ? this.show('Stencilled on the wheel', 'THIS IS THE SEA WHEEL. IT IS FOR SEA.') : (done(), this.say('seas_done', () => this.stroll('dunnock', 'shaping', 3.4, -11.6)))),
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
    if (kind === 'making') {
      [g.x, g.z] = out(th, 0, 1.75);
      S.lever();
      Object.assign(g, {
        help: '', say: 'That’s the one', free: true, use: () => this.make('done'),
        turn: (d, dt) => {
          // Look at it, and stand it clear of the wheels.
          const tall = this.touch && innerWidth < 640, h = this.beast.height, y = this.beast.g.position.y + h * 0.52, far = 4.85;
          g.fov = near(g.fov ?? 68, clamp(2 * Math.atan(Math.max(h * 0.68, this.beast.length * (tall ? 1.15 : 0.62)) / far) * 180 / Math.PI, 26, 72), dt, 4);
          this.yaw = this.yaw + swing(th + Math.PI + (tall ? 0 : g.fov * 0.0042) - this.yaw) * (1 - Math.exp(-dt * 6));
          this.pitch = near(this.pitch, Math.atan((y - 1.68) / far) - (tall ? g.fov * 0.005 : 0), dt, 6);
        },
      });
      this.ui.maker({ at: this.wheel, recipe: this.beast.recipe });
    }
    if (kind === 'shape') {
      this.handy = this.arm.on = true;
      S.lever();
      Object.assign(g, {
        help: '', say: 'Hold on', hold: 'Hold on', free: true, off: () => this.letDown(),
        turn: (d, dt, hold) => {
          this.reach_(dt, hold);
          m.aim(swing(this.yaw - th), clamp(this.pitch, -0.7, 0.6), this.hand.pull);
          if (this.move[0] < -0.5) this.stopShaping();
        },
      });
    }
    this.grip = g;
    this.closeNote();
  }

  // ------------------------------------------------------------ shaping it by hand

  /** Where a ray comes down on the world as it is now: a direction and how far off, or nothing. */
  strike(eye, ray) {
    let hit = null, r = RAD;
    for (let i = 0; i < 5; i++) {
      const b = dot(eye, ray), disc = b * b - (dot(eye, eye) - r * r);
      if (disc < 0 || b > 0) break;
      const away = -b - Math.sqrt(disc);
      if (away < 0) break;
      const d = unit(plus(eye, ray, away));
      hit = { d, away };
      r = RAD + this.land(d);
    }
    return hit;
  }

  /** One frame of holding the long arm, or the short one off the car. */
  reach_(dt, hold) {
    const h = this.hand, P = this.planet, S = this.sound, eye = this.frame.out(this.camera.position), hit = this.strike(eye, this.frame.turn(new T.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion)));
    if (hit) this.span_ = hit.away;
    const said = h.update(dt, hit?.d ?? null, hold && this.phase !== 'title', this.span_ ?? 1e6);
    if (said === 'start') S.clang(90, 0.10, 0, 1);
    if (said === 'drop') S.tone({ f: 1500, to: 160, type: 'triangle', a: 0.05, d: 1.45, g: 0.05, wet: 0.9 });
    if (said === 'land') {
      const near_ = Math.min(1, 3e5 / (this.span_ ?? 1e6));
      P.struck = { d: h.hit.d, t: 0.001 };
      this.flash = 1.4;
      this.wait(0.25, () => {
        S.thump(1);
        S.cannon();
        this.shake = Math.max(this.shake, 0.5 + near_ * 0.6);
      });
    }
    P.brush(h.spot, h.size(this.span_ ?? 1e6), [[1.6, 0.85, 0.25], [0.2, 0.9, 1.7], [0.55, 1.5, 0.35], [1.9, 0.4, 0.12]][h.tool], h.pull);
    if (S.quake) S.level(S.quake.g, h.pull * 0.8, 0.25);
    this.shake = Math.max(this.shake, h.pull * (this.calm ? 0 : 0.10));
    this.palette();
  }

  /** Everything the arm does whether or not anybody's holding it. */
  shaping(dt) {
    const P = this.planet, h = this.hand;
    if (P.struck && (P.struck.t += dt) > 5) P.struck = null;
    if (!this.handy && (h.stroke || h.falling.length)) h.update(dt, null, false, 1e6);
    if (this.arm.visible || h.falling.length) this.arm.update(dt, h.spot ?? null, h.stroke?.r ?? h.size(1e6), h.pull, TOOLS[h.tool].kind, h.falling);
  }

  letDown() {
    this.handy = this.arm.on = false;
    this.hand.update(0, null, false, 1e6);
    this.hand.pull = 0;
    this.planet.brush(null);
    this.sound.level(this.sound.quake?.g, 0, 0.4);
    this.ui.tools(null);
  }

  /** Step back from it. The first time, that counts as having done it. */
  /** At the wheels: which one, which way, any old how, or done. False if your hands are somewhere else. */
  make(what, by = 0, there = false) {
    if (this.grip?.kind !== 'making') return false;
    const r = this.beast.recipe, f = FEATURES[this.wheel], n = FEATURES.length;
    if (what === 'wheel') {
      this.wheel = there ? by : (this.wheel + by + n) % n;
      this.sound.tick(0.7);
    } else if (what === 'turn') {
      this.beast.set({ ...r, [f.id]: (r[f.id] + by + f.options.length) % f.options.length });
      this.sound.tick(1.1);
    } else if (what === 'any') {
      this.beast.set(anyBeast());
      this.sound.lever();
    } else {
      this.grip = null;
      this.ui.maker(null);
      this.beastMood = 3;
      if (what === 'done') {
        this.shift.world.beast = { ...this.beast.recipe };
        this.sound.cry('call', this.beast.recipe, 1.2);
        if (!this.shift.picked.moving) this.say('wheatear_picked');
        this.shift.picked.moving = true;
        this.met.add('wheatear');
      }
      return true;
    }
    this.ui.maker({ at: this.wheel, recipe: this.beast.recipe });
    return true;
  }

  /** The crate goes over the side. They'll see to the rest. */
  letOut() {
    const m = this.gallery.machines.moving;
    if (m.drop >= 0) return;
    m.drop = 0;
    this.want.lever.moving = 1;
    this.sound.lever();
    this.sound.cry('alarm', this.shift.world.beast, 0.8);
    this.wait(1.1, () => this.sound.puff({ f: 300, to: 900, a: 0.02, d: 0.5, g: 0.4, wet: 0.3 }));
    this.wait(5, () => {
      this.herds.set(this.shift.world.beast);
      this.finish('moving');
      this.say('moving_done');
    });
  }

  pat() {
    const q = this.met_;
    if (!q) return;
    q.pet();
    this.sound.cry('happy', { ...q.recipe, small: q.height < 0.6 }, 1);
    if (!this.met.has('herd')) {
      this.met.add('herd');
      this.show('One of yours', 'It’s warm. Nobody told it how to be warm. It seems to have looked it up.');
    }
  }

  /** Noises off: how loud, and which ear. */
  heard(p) {
    const e = this.camera.position, x = p.x - e.x, z = p.z - e.z, d = Math.hypot(x, p.y - e.y, z);
    return [1.3 / (1 + (d / 13) ** 1.5), clamp((x * Math.cos(this.yaw) - z * Math.sin(this.yaw)) / Math.max(d, 1), -1, 1) * 0.8];
  }

  /** Everything that moves by itself, wherever it's allowed to. */
  creatures(dt) {
    const eye = this.camera.position, home = this.frame === HOME, t = this.gallery.table, b = this.beast;
    const near_ = home && Math.hypot(t.world.x - eye.x, t.world.z - eye.z) < 60;
    b.g.visible = near_;
    if (near_) {
      this.beastMood = Math.max(0, (this.beastMood ?? 0) - dt);
      const small = clamp(1 - b.height / 1.1) * 0.62;
      this.gallery.table.stool.scale.y = Math.max(0.001, near(this.gallery.table.stool.scale.y, small, dt, 5));
      b.g.position.y = 0.3 + this.gallery.table.stool.scale.y;
      b.g.position.z = -(b.p.front + b.p.back) / 2 * b.p.H;
      b.update(dt, { mood: this.beastMood > 0 ? 'happy' : this.grip?.kind === 'making' ? 'curious' : 'idle' });
    }
    this.extras.visible = home;
    if (home) this.extras.update(dt, eye, this.yaw);
    const out = this.phase === 'top' || this.phase === 'ride', car = this.phase === 'ride' ? { p: this.frame.in(this.car.p), speed: this.car.speed ?? 0 } : null;
    this.herds.g.visible = this.birds.g.visible = out;
    if (!out || this.frame === HOME) return;
    const night = this.out.on ? this.out.mu < -0.12 : false;
    this.herds.update(dt, this.frame, eye, { car, hits: this.solid, onCall: (k, p, info) => night && k === 'call' ? 0 : this.sound.cry(k, { ...info.recipe, small: info.small }, ...this.heard(p)) });
    if (this.out.on) this.out.later.folk.update(); // once they've moved, so that their hats go with them
    if (!night) this.birds.update(dt, this.frame, eye, { car, onCall: (k, p) => this.sound.bird(k, ...this.heard(p)) });
    else this.birds.g.visible = false;
  }

  stopShaping() {
    this.letDown();
    this.grip = null;
    if (!this.shift.is('shaping')) return;
    if (this.hand.strokes.length) {
      this.finish('shaping');
      this.say('shaping_done');
    } else this.show('Pencilled on the rail', 'YOU DON’T HAVE TO TOUCH IT. (It’s been crossed out, and under that: YOU DO.)');
  }

  palette() {
    const h = this.hand;
    this.ui.tools(this.handy ? { tool: h.tool, wide: h.wide, size: far(h.size(this.span_ ?? 1e6) * 2), full: h.full, some: h.strokes.length > 0, car: this.phase === 'ride' } : null);
  }

  /** Keys and buttons that only mean something with your hands full. True if it was one. */
  tool(what, by = 0) {
    if (what === 'hand') {
      // The car has a short arm of its own, once the long one's been explained.
      if (this.phase !== 'ride' || !this.shift.done('shaping') || !this.flying) return false;
      if (this.handy) this.letDown();
      else {
        this.handy = true;
        this.sound.lever();
      }
      return true;
    }
    if (!this.handy) return false;
    const h = this.hand;
    if (what === 'pick') h.tool = by;
    else if (what === 'next') h.tool = (h.tool + by + TOOLS.length) % TOOLS.length;
    else if (what === 'wide') h.wide = clamp(h.wide + by);
    else if (what === 'undo') {
      if (h.undo()) this.sound.pick();
      return true;
    } else if (what === 'done') {
      if (this.grip?.kind === 'shape') this.stopShaping();
      else this.letDown();
      return true;
    }
    if (what !== 'wide') this.sound.tick(0.8);
    return true;
  }

  fire(m) {
    const last = this.shots.at(-1);
    if (this.shotsLeft <= 0 || (last && last.t * last.long < 0.55)) return;
    const from = new T.Vector3(...polar(place('growing').th, RI - PULPIT.d - 0.4, 1.5)), dir = new T.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
    const eye = this.frame.out(this.camera.position), ray = this.frame.turn(dir), b = dot(eye, ray), disc = b * b - (dot(eye, eye) - RAD * RAD);
    m.kick = 1;
    this.sound.cannon();
    this.shake = 0.35;
    const hit = disc > 0 && b < 0, dist = hit ? -b - Math.sqrt(disc) : 9e6, to = hit ? unit(plus(eye, ray, dist)) : null;
    this.shots.push({ from, dir, dist, to, hit, t: 0, shell: this.shell_, long: hit ? 2.4 : 3 });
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
        const i = this.shift.world.sown.length;
        this.shift.sow(q.to, q.shell);
        this.planet.sow(i, q.to, q.shell, 0.001);
        this.growing.push({ i, r: 0.001, to: 0.25 });
        this.sound.land();
      }
    }
    this.shots = this.shots.filter((q) => q.t < 1);
    if (s && this.shots.length) {
      // Straight there, a thousand kilometres and more, and it never quite stops being visible.
      const q = this.shots[0], d = Math.exp(Math.log(1.5) + (Math.log(q.dist) - Math.log(1.5)) * q.t), k = Math.min(1, 24000 / d);
      this.shell.position.copy(q.from).addScaledVector(q.dir, d * k);
      this.shell.scale.setScalar((0.12 + d * 0.0032 * (1 - 0.3 * q.t)) * k);
      this.shell.material.color.set(SHELLS[q.shell].b[0] * 6, SHELLS[q.shell].b[1] * 6, SHELLS[q.shell].b[2] * 6);
    }
    for (const g of this.growing) {
      g.r = near(g.r, g.to, dt, 0.34);
      this.planet.sown[g.i].r = g.r;
    }
    if (this.shift.is('growing') && this.shotsLeft === 0 && !this.shots.length && !this.sowing) {
      this.sowing = true;
      this.wait(2.2, () => {
        this.sowing = false;
        this.grip = null;
        settle(this.shift.world.sown).forEach((q, i) => {
          this.planet.sow(SHOTS + i, q.dir, q.shell, 0.01);
          this.growing.push({ i: SHOTS + i, r: 0.01, to: q.r });
        });
        this.finish('growing');
        this.say('growing_done');
      });
    }
  }

  hangMoon(i) {
    const g = this.yard.group;
    if (this.moon) g.remove(this.moon);
    if (this.chain) g.remove(this.chain);
    this.moon = makeMoon(i, MOON.size);
    const k = new T.Mesh(new T.CylinderGeometry(0.16, 0.16, 1, 6), new T.MeshBasicMaterial({ color: 0x0c1012 }));
    k.position.y = 0.5;
    this.chain = new T.Group();
    this.chain.add(k);
    g.add(this.chain, this.moon);
    this.moonK = 0;
    this.moonGo = 0;
    this.setMoon(0);
  }

  /** The moon's way up: out of the cellars under the gallery on a chain, then round to its place. */
  setMoon(dt) {
    if (!this.moon) return;
    this.moonK = clamp(this.moonK + dt * this.moonGo / 15);
    const k = this.moonK, a = smooth(0, 0.62, k), b = smooth(0.40, 1, k), w = this.worldAt(), m = this.moon.position;
    this.moonAng += this.shift.done('gravity') ? dt * 0.004 : 0;
    // From off to the side and well below, up past the edge of the world, and in beside the top of it.
    const s = smooth(0, 0.24, this.moonAng), at = MOON.at.map((v, i) => v + (MOON.later[i] - v) * s), from = [-400, 20 + a * 440, 40];
    m.set(w.x + from[0] + (at[0] - from[0]) * b, w.y - PY + from[1] + (at[1] + PY - from[1]) * b, w.z + from[2] + (at[2] - from[2]) * b);
    this.moon.scale.setScalar(1);
    this.moon.rotation.y += dt * 0.02;
    const c = this.chain;
    c.position.copy(m);
    c.scale.set(1, Math.max(1, 640 - m.y), 1);
    c.visible = this.launchT < 0 && k > 0;
  }

  /** Where the middle of the world is, in the yard. */
  worldAt() {
    return V3(-this.away_[0] / U, PY - this.away_[1] / U, -this.away_[2] / U);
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
      this.busy = null;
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
      this.busy = null;
      this.finish('gravity');
      this.say('gravity_done', () => {
        const [x, z] = out(place('dock').th, 4.6, -11.3);
        this.crew.dunnock.stand(x, 0, z, place('dock').th - 0.3);
      });
      const [x, z] = out(place('dock').th, 4.6, -11.3);
      this.crew.dunnock.walk = null;
      this.crew.dunnock.stand(x, 0, z, place('dock').th - 0.3);
    });
  }

  // ------------------------------------------------------------ the car

  /** Measure everything near from a different spot, without anything seeming to move. */
  reframe(f) {
    const a = this.frame;
    if (a === f) return;
    const go = (p) => p && p.copy(f.in(a.out(p)));
    const c = Math.cos(this.pitch), l = f.unturn(a.turn(V3(-Math.sin(this.yaw) * c, Math.sin(this.pitch), -Math.cos(this.yaw) * c))), p = go(V3(this.x, this.y, this.z));
    [this.x, this.y, this.z] = [p.x, p.y, p.z];
    this.yaw = Math.atan2(-l.x, -l.z);
    this.pitch = Math.asin(clamp(l.y, -1, 1));
    go(this.from);
    go(this.cloud.g.position);
    this.camera.position.copy(go(this.camera.position.clone()));
    this.cloud.v.copy(f.unturn(a.turn(this.cloud.v)));
    this.frame = f;
  }

  /** The landing place, as a spot to measure from. */
  get site() {
    const P = this.planet, up = P.siteH * P.u.uRaise.value;
    if (!this.site_ || this.site_.up !== up || this.site_.seed !== P.shape) this.site_ = Object.assign(Frame.on(P.site, RAD + up), { up, seed: P.shape });
    return this.site_;
  }

  get atSite() {
    return this.frame === this.site_;
  }

  /** Height of the ground in the present frame. */
  groundY(x, z) {
    const p = this.frame.out(V3(x, 0, z)), r = len(p);
    return RAD + this.planet.height(mul(p, 1 / r)) - r;
  }

  land = (d) => Math.max(this.planet.height(d), this.planet.sea);
  solid = (d) => this.meadow.solid(d);

  /** Feet on the new world: not through trees, not up cliffs, and only a little way into the sea. */
  tread = {
    free: (x, z) => {
      if (this.atSite && Math.hypot(x, z) < 90 && !this.top.free(x, z)) return false;
      const car = this.frame.in(this.car.p);
      if ((x - car.x) ** 2 + (z - car.z) ** 2 < 1.95 ** 2) return false;
      const p = this.frame.out(V3(x, 0, z)), d = unit(p), [cx, cy] = this.planet.toChart(d);
      if (this.meadow.hits(cx, cy)) return false;
      const h = this.planet.height(d);
      if (h < this.planet.sea - 0.45) return false;
      const was = this.stood ?? h, step = Math.hypot(x - this.x, z - this.z);
      if (step > 1e-4 && step < 1 && h - was > 0.03 + step * 1.5) return false;
      this.next = h;
      return true;
    },
    move: (x, z, dx, dz) => {
      for (const [a, b] of [[dx, dz], [dx, 0], [0, dz]]) {
        if ((a || b) && this.tread.free(x + a, z + b)) {
          this.stood = this.next;
          return [x + a, z + b];
        }
      }
      return [x, z];
    },
  };

  /** Walking far enough moves the spot that everything's measured from. */
  follow_() {
    const near_ = len(plus(this.frame.out(V3(this.x, this.y, this.z)), this.site.o, -1)) < 300;
    if (near_ !== this.atSite) {
      this.reframe(near_ ? this.site : this.patch());
      if (near_) this.frame.hold(this.top.g, this.site);
    } else if (!this.atSite && Math.hypot(this.x, this.z) > 350) this.reframe(this.patch());
    this.top.g.visible = this.atSite;
  }

  /** A spot to measure from, under your feet. */
  patch() {
    const p = this.frame.out(V3(this.x, this.y, this.z)), d = unit(p);
    return Frame.on(new Anchor(d, this.planet.site.n), RAD + this.planet.height(d));
  }

  /** How far the car is from the nearest bit of gallery. */
  roomBy(P) {
    if (this.out.on) return Infinity;
    const p = HOME.in(P), [th, r] = toPolar(p.x, p.z), a = clamp(th, -END, END), b = clamp(r, RI - PULPIT.d, RO + 14), [x, , z] = polar(a, b);
    return Math.hypot(p.x - x, p.y - clamp(p.y, -3, 9), p.z - z);
  }

  /** Get in at the gallery. */
  ascend() {
    const first = !this.trips;
    if (first) this.say('dock_hello');
    this.top.build(this.shift.world);
    this.getIn(first ? 2.2 : 0.9);
    this.driving = first ? 'site' : null;
    this.wait(first ? 2.2 : 0.9, () => {
      this.docked = false;
      if (!first) return;
      this.wait(9, () => this.sound.tune('top'));
    });
  }

  getIn(after = 0.8) {
    this.phase = 'ride';
    this.flying = false;
    this.car.stop();
    this.car.wound = 0;
    this.from = this.camera.position.clone();
    this.blend = 0;
    this.off = new T.Vector2();
    this.trips++;
    this.gotIn = [...this.car.p];
    this.left = unit(this.car.p);
    const f = this.frame.copy();
    f.o = this.car.p;
    this.reframe(f);
    this.stepped = null;
    this.driving = null;
    this.idle = 0;
    this.sound.clang(180, 0.12, 0, 1);
    this.wait(after, () => (this.flying = true));
  }

  /** Where it would take you if you asked it. */
  get errand() {
    return this.shift.done('byhand') ? 'dock' : 'site';
  }

  target(what) {
    return what === 'dock' ? HOME.out(V3(...DOCK)) : this.site.out(V3(LANDING.x, topY(LANDING.x, LANDING.z) + FLOOR, LANDING.z));
  }

  /** What E does in here: [what it says, what happens]. */
  bellFor() {
    const c = this.car, dock = this.roomBy(c.p);
    if (this.driving) return ['Take the controls', () => this.take()];
    if (dock < 60 && len(plus(c.p, this.target('dock'), -1)) < 45) return ['Dock', () => (this.driving = 'dock')];
    const errand = [this.errand === 'dock' ? 'Take me back up' : 'Take me to the landing', () => this.send(this.errand)], wanted = this.shift.is('snags') || this.shift.is('byhand') || this.shift.is('launch');
    // Having only just got in, you'll be wanting to go somewhere.
    if (wanted && len(plus(c.p, this.gotIn, -1)) < 12 && len(plus(c.p, this.target(this.errand), -1)) > 60) return errand;
    if (c.high < 16 && dock > 400) {
      const d = unit(c.p), h = this.planet.height(d);
      if (h < this.planet.sea + 0.2) return ['', () => {}];
      return c.speed < 40 ? ['Get out here', () => this.setDown()] : ['', () => {}];
    }
    return wanted ? errand : ['', () => {}];
  }

  bell() {
    if (this.flying) this.bellFor()[1]();
  }

  send(what) {
    this.driving = what;
    this.car.wound = 0.2;
    this.sound.lever();
  }

  take() {
    this.driving = null;
    this.sound.tick(0.9);
  }

  /** Put it down where it is. */
  setDown() {
    const d = unit(this.car.p);
    this.spot_ = mul(d, RAD + this.planet.height(d) + FLOOR);
    this.driving = 'spot';
    this.car.wound = 1;
  }

  flight(dt, input) {
    const c = this.car, S = this.sound, [f, r] = input.move, push = Math.hypot(f, r);
    this.off.multiplyScalar(Math.exp(-dt * 2));
    if (this.flying) {
      const dock = this.roomBy(c.p), room = Math.max(0, dock - 2.2) * 2.2;
      if (this.driving && this.driving !== 'spot' && push > 0.35 && this.trips && c.wound > 0.3) this.take();
      let there = false;
      if (this.driving) {
        const to = this.driving === 'spot' ? this.spot_ : this.target(this.driving);
        c.rate = this.driving === 'site' && this.trips === 1 && c.alt < 700e3 ? 0.8 : 1;
        there = c.drive(dt, to, this.land, this.driving === 'dock' ? Infinity : Math.max(1, room));
      } else {
        const p = this.pitch, dir = V3(-Math.sin(this.yaw) * Math.cos(p) * f + Math.cos(this.yaw) * r, Math.sin(p) * f, -Math.cos(this.yaw) * Math.cos(p) * f - Math.sin(this.yaw) * r);
        const was = [...c.p];
        c.fly(dt, mul(this.frame.turn(dir), input.run ? 2.5 : 1), this.land, room);
        if (this.roomBy(c.p) < 2 && this.roomBy(c.p) < dock) {
          c.p = was;
          c.n = [0, 0, 0];
        }
      }
      // Up is up, near the gallery. Everywhere else it's away from the ground.
      const w = smooth(20e3, 420e3, dock), up = unit(plus(mul(unit(c.p), w), [0, 1, 0], 1 - w));
      this.frame.tip(up, dt * (0.12 + 0.35 * Math.min(1, dock / 40e3)));
      this.frame.o = c.p;
      if (this.driving && this.idle > 1.6 && !this.calm) this.glance(dt);
      if (there) {
        this.arrive(this.driving);
        return;
      }
    }
    if (this.handy) this.reach_(dt, input.hold);
    const air = clamp(1 - c.alt / 60e3) * this.planet.u.uAirAmt.value, quick = Math.log10(1 + c.speed);
    this.rattle = this.calm ? 0 : air * smooth(300, 6000, c.speed) * 0.10;
    if (S.wind) {
      S.level(S.wind.g, this.flying ? 0.04 + air * quick * 0.20 : 0.05, 0.4);
      S.level(S.motor, this.flying ? 0.025 + Math.min(0.06, quick * 0.012) : 0, 0.5);
      S.pitch?.(quick);
    }
    this.hall.visible = this.roomBy(c.p) < 90e3;
    if (this.hall.visible) this.frame.hold(this.hall, HOME);
    if (c.high < 60e3 && this.trips === 1 && !this.warned && this.driving) {
      this.warned = true;
      this.say('ride_down');
    }
    const site = len(plus(c.p, this.site.o, -1));
    this.top.g.visible = this.top.built && site < 25e3;
    if (this.top.g.visible) this.frame.hold(this.top.g, this.site);
    c.show(dt, this.frame, this.flying ? 0.35 + Math.min(0.65, len(c.n)) : 0);
  }

  /** While it drives itself, look where it's going, unless you'd rather not. */
  glance(dt) {
    const c = this.car, to = this.frame.in(this.driving === 'spot' ? this.spot_ : this.target(this.driving)), d = Math.hypot(to.x, to.z), k = 1 - Math.exp(-dt * 0.7 * Math.min(1, (this.idle - 1.6) * 0.5));
    if (d > 3000 && d > Math.abs(to.y) * 0.4) this.yaw += swing(Math.atan2(-to.x, -to.z) - this.yaw) * k;
    const down = this.driving === 'dock' ? (c.alt > 60e3 ? 0.35 : 0.12) : c.alt > 250e3 ? -0.62 : c.alt > 12e3 ? -0.42 : -0.16;
    this.pitch += (down - this.pitch) * k;
  }

  arrive(where) {
    const S = this.sound, c = this.car;
    if (this.handy) this.letDown();
    this.driving = null;
    this.flying = false;
    this.rattle = 0;
    S.level(S.motor, 0, 0.8);
    S.clang(180, 0.12, 0, 1);
    this.from = this.camera.position.clone();
    if (where === 'dock') {
      this.reframe(HOME);
      this.hall.matrixAutoUpdate = true;
      this.hall.matrix.identity();
      this.hall.visible = true;
      this.phase = 'shift';
      this.docked = true;
      this.top.g.visible = false;
      [this.x, this.z] = STEP_OFF;
      this.y = 0;
      if (this.shift.is('launch')) this.gather();
    } else {
      const d = unit(c.p), site = angle(d, this.planet.site.d) * RAD < 260, yaw = this.yaw;
      this.phase = 'top';
      this.hall.visible = false;
      this.reframe(site ? this.site : Frame.on(new Anchor(d, this.planet.site.n), RAD + this.planet.height(d)));
      const p = this.frame.in(c.p);
      this.stood = undefined;
      // Out of whichever side you were facing, or the next one round that isn't a tree.
      const face = where === 'site' ? 0 : this.yaw;
      for (let i = 0; i < 12; i++) {
        const a = face + (i % 2 ? -1 : 1) * Math.ceil(i / 2) * 0.5;
        [this.x, this.z] = [p.x - Math.sin(a) * 2.7, p.z - Math.cos(a) * 2.7];
        if (this.tread.free(this.x, this.z)) break;
      }
      void yaw;
      this.y = this.groundY(this.x, this.z);
      this.top.g.visible = this.atSite;
      if (this.atSite) {
        this.frame.hold(this.top.g, this.site);
        if (!this.beenThere) this.say('landed');
        this.beenThere = true;
      } else {
        const m = angle(d, this.left) * RAD, days = m / 1000 / 4 / 24;
        if (m > 400) this.ui.title(`${far(m)} from where you got in`, days < 0.05 ? 'You could have walked it.' : `On foot: ${days < 1 ? `${Math.max(2, Math.round(days * 24))} hours` : `${Math.round(days)} day${Math.round(days) === 1 ? '' : 's'}`}, without stopping.`);
      }
    }
    this.blend = 0;
    c.show(1, this.frame, 0);
  }

  reading() {
    const c = this.car, up = Math.max(0, c.high ?? 0);
    return `${far(up)} up  ·  ${fast(this.driving && c.speed < 1 ? 0 : c.speed)}`;
  }

  hint(touch) {
    if (this.driving || this.line || this.trips > 5) return '';
    return touch ? 'Left side to fly the way you’re looking. Lower is slower' : 'W flies the way you’re looking. Lower is slower. Shift hurries';
  }

  /** Which way, and how far, to wherever the job is. */
  wayTo(j) {
    const to = this.phase === 'top' ? this.car.p : this.target(this.shift.done('byhand') ? 'dock' : 'site'), p = this.frame.in(to), here = this.phase === 'top' ? V3(this.x, this.y, this.z) : V3(0, 0, 0);
    void j;
    const a = swing(Math.atan2(-(p.x - here.x), -(p.z - here.z)) - this.yaw), m = p.distanceTo(here), flat = Math.hypot(p.x - here.x, p.z - here.z), k = Math.round(a / (Math.PI / 4));
    const sign = flat < Math.abs(p.y - here.y) * 0.25 ? (p.y > here.y ? '▲' : '▼') : { 0: '↑', 1: '↖', 2: '←', 3: '↙', 4: '↓', '-1': '↗', '-2': '→', '-3': '↘', '-4': '↓' }[k];
    return `${sign} ${far(m)}`;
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

  /** Go and stand on a finished one. */
  visit(world) {
    if (!['title', 'end'].includes(this.phase)) return false;
    this.phase = 'entering';
    this.fadeTo = 0;
    this.wait(1, () => {
      this.out.begin(world);
      this.fadeTo = 1;
    });
    return true;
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
    const S = this.sound, y = this.yard;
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
    // Down the slip, over the sill, and out. It takes its time until you remember how big it is.
    const z = go < 20 ? 2.9 * go * go : 1160 + 116 * 12 * (1 - Math.exp(-(go - 20) / 12)), gone = smooth(700, 2400, z);
    this.away_ = [-gone * 40 * U, -gone * 170 * U, z * U];
    y.bogie.position.z = -Math.min(560, z);
    const lit = smooth(250, 1100, z);
    LIGHT.uSun.value.setRGB(4.2 * lit + 1.6 * y.open, 3.9 * lit + 1.4 * y.open, 3.5 * lit + 1.25 * y.open);
    LIGHT.uKey.value.setRGB(...KEYRGB).multiplyScalar(1 - lit);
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

  /** Come back later. It works from anywhere on the place, not only from the lever. */
  later() {
    return this.out.on && ['top', 'ride'].includes(this.phase) && !this.grip && !this.handy && this.out.later.pull();
  }

  end() {
    if (this.phase === 'end') return;
    this.phase = 'end';
    this.onEnd?.();
  }

  // ------------------------------------------------------------ every frame

  light(dt, snap) {
    const eye = this.camera.position, day = this.yard.open, home = this.frame === HOME;
    // The nearest few lamps are real. They fade as they hand over.
    const lamps = home ? this.gallery.lamps : this.out.on && this.atSite ? this.out.later.lamps : [], lampy = home || (lamps.length > 0 && this.out.later.era > 0);
    for (const s of this.lights) s.l.visible = home ? this.hall.visible : lampy;
    const near_ = lamps.map((q) => ({ q, d: q.p.distanceTo(eye) - q.w * 1.5 })).filter((q) => q.d < 34).sort((a, b) => a.d - b.d).slice(0, this.lights.length).map((q) => q.q);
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
      s.l.intensity = s.lamp ? s.lamp.w * 15 * s.k * AIR.uLamps.value * (this.bulb && s.lamp === this.spotOn ? 1 - 0.72 * this.spotK : 1) : 0;
    }
    if (this.bulb) {
      const top_ = home ? near_.find((q) => q.p.y > 2.4) ?? null : null, keep = top_ === this.spotOn;
      this.spotK = snap ? (keep ? 1 : 0) : clamp(this.spotK + (keep ? 1 : -1) * dt * 2.6);
      if (!keep && this.spotK <= 0) {
        this.spotOn = top_;
        if (top_) {
          this.bulb.position.copy(top_.p).setY(top_.p.y - 0.1);
          this.bulb.target.position.copy(top_.p).setY(0);
          this.bulb.color.copy(top_.c);
          if (snap) this.spotK = 1;
        }
      }
      this.bulb.intensity = this.spotOn ? this.spotOn.w * 26 * this.spotK * AIR.uLamps.value : 0;
    }
    // One light from the hall, which swings round to the doors when they open. Away from the gallery it's
    // the big lamp itself, through however much air there is.
    const out_ = home ? 0 : this.phase === 'top' ? 1 : smooth(200, 40e3, this.roomBy(this.car.p)), P = this.planet, high = Math.max(0, home ? HANG : P.eye.alt) / 1000, thick = P.u.uAirAmt.value;
    const seen = this.roofed && this.surround.texture;
    const here = home ? DOWN : P.eye.c, mu = dot(here, KEY.toArray()), [kr, kg, kb] = P.through(high, mu, thick), day2 = smooth(-0.12, 0.45, mu);
    this.sunlight ??= { key: V3(0, 0, 0), sky: V3(0, 0, 0), mist: V3(0, 0, 0) };
    const L = this.sunlight, [a, b, d] = KEYRGB, open = thick * Math.exp(-high / 9);
    L.key.set(a * kr, b * kg, d * kb).multiplyScalar(0.318);
    L.sky.set(a * 0.045, b * 0.078, d * 0.135).multiplyScalar(day2 * open).add(V3(0.010, 0.014, 0.020));
    L.mist.set(a * 0.13, b * 0.17, d * 0.22).multiplyScalar(day2);
    const from = V3(0.24, 0.84, -0.48).lerp(V3(0.05, 0.40, -0.92), smooth(0.05, 0.7, day)).normalize().lerp(this.frame.unturn(KEY.toArray()), out_).normalize();
    this.sun.color.setRGB(1, 0.86 + day * 0.06, 0.70 + day * 0.18).lerp(new T.Color(1, kg / Math.max(kr, 0.02) * 0.94, kb / Math.max(kr, 0.02) * 0.84), out_);
    this.sun.intensity = (1.9 + day * 2.0) * (1 - out_) + a * kr * out_;
    this.sky.intensity = (0.22 - day * 0.06) * (1 - out_) + out_ * (seen ? 0.22 : 0.25 + open * day2 * 1.1);
    this.sky.color.set(0xa4b6c0).lerp(new T.Color(0.45, 0.72, 1.0), out_);
    this.sky.groundColor.set(0x5a4a3c).lerp(new T.Color(0.16, 0.17, 0.10), out_);
    this.scene.environment = seen ? seen : out_ > 0.5 && this.outdoors ? this.outdoors : this.surround.texture ?? this.indoors ?? this.scene.environment;
    this.scene.environmentIntensity = seen ? 1 : (this.surround.texture ? 1 : 0.62) * (1 - out_) + out_ * (0.12 + 0.55 * open * day2);
    if (this.out.on) this.moonlit(L, mu, open, day2, high);
    this.nearHaze = home ? 1 : 1 - smooth(300, 9000, this.roomBy(this.car.p));
    const c = eye.clone().addScaledVector(V3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)), home ? 13 : 11);
    const snapTo = home ? 1 : 0.25;
    c.set(Math.round(c.x / snapTo) * snapTo, home ? 0 : Math.round(eye.y), Math.round(c.z / snapTo) * snapTo);
    if (this.out.on && mu < -0.075) {
      // The other light in the sky, once the first has quite gone.
      from.copy(this.frame.unturn(SUN.toArray())).normalize();
      this.sun.color.setRGB(0.62, 0.76, 1);
      this.sun.intensity = 0.20 * (this.moonUp ?? 0);
    }
    this.sun.target.position.copy(c);
    this.sun.position.copy(c).addScaledVector(from, 70);
    // Once it's out, the glare goes and it's just the dark, and the stars, and one more thing in it.
    const clear = this.launchT > 0 ? smooth(25, 39, this.launchT) : 0;
    this.haze = 0.00092 * (1 - 0.55 * clear);
    AIR.uHzGlow.value.setRGB(0.95, 0.80, 0.62).multiplyScalar(day * 0.62 * (1 - 0.86 * clear));
    AIR.uHzLow.value.set(0x332a22).multiplyScalar(1 - day * 0.45);
    AIR.uHzHigh.value.set(0x35454e).multiplyScalar(1 - day * 0.35);
  }

  /** How wide your eyes are: wider on the ground than looking down at all those clouds. */
  get eyes() {
    return this.out.on ? this.out.eyes : this.home ? 1 : 1 + 0.55 * this.planet.u.uAirAmt.value * smooth(300e3, 30e3, this.planet.eye.alt);
  }

  /** Once it's out there's a night, and only the moon to see by. */
  moonlit(L, mu, open, day2, high) {
    const dark = 1 - smooth(-0.16, -0.05, mu), up = clamp(dot(this.planet.eye.c, SUN.toArray()) * 3 + 0.1), m = (this.out.sky.moonlight ?? 0) * up * dark;
    L.sky.copy(V3(0.010, 0.0135, 0.020)).add(V3(0.040, 0.052, 0.078).multiplyScalar(m)).add(V3(0.14, 0.23, 0.35).multiplyScalar(day2 * open));
    this.scene.environmentIntensity = 0.02 + 0.03 * m + 0.6 * open * day2 + 0.08 * smooth(20, 80, high);
    this.sky.intensity = 0.05 + 0.10 * m + open * day2 * 1.25;
    this.moonUp = m;
    this.cloud.all.copy(L.key).multiplyScalar(0.62).addScaledVector(L.sky, 1.5 - 0.9 * dark).addScalar(0.004);
  }

  world(dt) {
    const u = this.planet.u, W = this.want, S = this.sound;
    u.uHeat.value = near(u.uHeat.value, W.heat * (0.9 + 0.1 * Math.sin(this.time * 2.1)), dt, 0.8);
    u.uPlates.value += clamp(W.plates - u.uPlates.value, -dt * 0.13, dt * 0.13);
        u.uRock.value = clamp(u.uRock.value + W.rock * dt / 11);
    u.uRaise.value = near(u.uRaise.value, W.raise * smooth(0, 0.3, u.uRock.value), dt, 1.1);
    if (W.sea > 0 || u.uWet.value) {
      const lvl = W.sea > 0 ? seaMetres(W.sea) : -4300; // turned right back off, it drains
      if (!u.uWet.value) u.uSea.value = -4300;
      u.uWet.value = 1;
      u.uSea.value += clamp(lvl - u.uSea.value, -dt * 420, dt * 640);
      const flow = clamp((lvl - u.uSea.value) / 160);
      this.yard.fill = flow;
      if (S.water) {
        S.level(S.water.g, flow * 0.045, 0.5);
        S.level(S.deep.g, flow * 0.6, 0.6);
      }
    }
    u.uAirAmt.value = near(u.uAirAmt.value, W.air, dt, 1.4);
    u.uCloud.value = near(u.uCloud.value, W.cloud, dt, 0.7);
    u.uSnow.value = near(u.uSnow.value, W.snow, dt, 0.4);
    for (const [id, v] of Object.entries(W.lever)) {
      const m = this.gallery.machines[id];
      m.at = near(m.at ?? 0, v, dt, 9);
      m.set(m.at);
    }
  }

  people(dt) {
    if (this.frame !== HOME) return;
    const eye = this.camera.position;
    this.gazeAt = HOME.in(mul(this.away_, -1)).setLength(4000);
    for (const p of Object.values(this.crew)) {
      if (!p.g.visible) continue;
      const far = p.g.position.distanceTo(eye);
      p.hatUp = near(p.hatUp, p.hatWant ?? 0, dt, 2.2);
      p.wave = near(p.wave, p.waveWant ?? 0, dt, 2.5);
      if (this.launchT > 4 && this.phase !== 'end') p.gaze = p.id === 'niece' && this.line?.who === 'niece' ? null : this.gazeAt;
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
          p.g.position.set(x, 0, z);
          p.striding = true;
        }
      }
      if (far < 40 || this.launchT >= 0) p.update(dt, eye);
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
    let [f, r] = this.out.on && this.out.later.busy ? [0, 0] : input.move;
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
      for (let i = 0; i < n; i++) [this.x, this.z] = (top ? this.tread : this.ground).move(this.x, this.z, this.vx * dt / n, this.vz * dt / n);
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
    this.y = top ? near(this.y, this.groundY(this.x, this.z), dt, 14) : 0;
    if (top) this.follow_();
    else if (this.shift.is('shaping') && !this.met.has('shaping') && !this.line && Math.hypot(this.x - this.gallery.spots.shaping.x, this.z - this.gallery.spots.shaping.z) < 13) {
      this.met.add('shaping');
      this.say('shaping_hello');
    }
  }

  update(dt, input) {
    this.time += dt;
    AIR.uTime.value = this.time;
    this.fade = near(this.fade, this.fadeTo, dt, 3.2);
    for (const w of this.waits) w.t -= dt;
    const due = this.waits.filter((w) => w.t <= 0);
    if (due.length) this.waits = this.waits.filter((w) => w.t > 0);
    for (const w of due) w.fn();
    if (this.phase === 'down') return this.way.update(dt, input);

    this.move = input.move;
    const playing = ['shift', 'top', 'ride'].includes(this.phase);
    if (playing) {
      const slow = this.zoomed ? 0.22 : 1;
      this.idle = Math.abs(input.look[0]) + Math.abs(input.look[1]) > 1e-4 ? 0 : this.idle + dt;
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
    this.shaping(dt);
    if (this.phase === 'ride') this.flight(dt, input);
    else {
      this.car.show(dt, this.frame, 0);
      if (this.sound.wind) this.sound.level(this.sound.wind.g, this.phase === 'top' ? 0.16 : this.yard.open * 0.2, 1.5);
    }

    this.world(dt);
    if (this.growing.length || this.shots.length || this.shift.is('growing')) this.fly(dt);
    this.setMoon(dt);
    this.gallery.update(dt, this.time);
    this.see(dt);
    this.top.odd?.update(dt, this);
    this.companion.update(dt);
    if (this.out.on) this.out.update(dt, input.hurry && !this.handy);
    this.look();
    this.string(dt);
    this.yard.update(dt, this.yardCam);
    this.people(dt * (this.odds.haste ?? 1));
    this.creatures(dt);
    this.follow(dt);
    this.light(dt);
    this.odds.update(dt);
    if (playing) this.words(dt);
    this.ui.update(dt);
    if (playing && (this.clankIn -= dt) < 0) {
      this.clankIn = 3 + Math.random() * 8;
      if (this.phase === 'shift' && this.launchT < 0) this.sound.elsewhere();
    }
  }

  /** The stray cloud, and where it wants to be. */
  follow(dt) {
    const c = this.cloud;
    if (c.mode === 'hidden') return;
    let goal = null;
    const moving = (this.pace ?? 0) > 0.4 || this.phase === 'ride' || this.grip || this.line;
    if (this.phase === 'top' && this.atSite && this.shift.is('byhand') && !this.out.on) goal = CROWN.clone().add(new T.Vector3(0, 1.9 + Math.sin(this.time * 1.1) * 0.1, 0));
    if (this.phase === 'ride') goal = this.camera.position.clone().add(new T.Vector3(-Math.sin(this.yaw) * 0.9 + Math.cos(this.yaw) * 0.55, 0.12, -Math.cos(this.yaw) * 0.9 - Math.sin(this.yaw) * 0.55));
    const was = c.raining;
    c.update(dt, this.camera.position, this.yaw, moving, goal);
    if (c.raining && !was && c.mode === 'follow') this.sound.coo('sad');
  }

  /** Work out what the other two pictures are taken from, now that it's known where your eyes are. */
  look(budget = 2) {
    const cam = this.camera, f = this.frame, P = f.out(cam.position), y = this.yardCam, far_ = this.far.camera, pl = this.planet;
    if (this.fresh) budget = 99;
    this.fresh = false;
    if (this.hand.stroke || this.hand.falling.length) budget = Math.max(budget, this.tier.name === 'low' ? 3 : 5);
    pl.look(plus(P, this.away_), f.b, budget);
    y.position.set(P[0] / U, PY + P[1] / U, P[2] / U);
    y.quaternion.setFromRotationMatrix(f.matrix(this.m4 ??= new T.Matrix4())).multiply(cam.quaternion);
    far_.quaternion.copy(cam.quaternion);
    far_.near = pl.above > 6000 ? Math.max(500, pl.above * 0.3) : 2500;
    far_.far = Math.max(2.4e7, pl.eye.alt + RAD * 1.3);
    for (const c of [y, far_]) {
      c.fov = cam.fov;
      c.aspect = cam.aspect;
      c.updateProjectionMatrix();
      c.updateMatrixWorld();
    }
    this.meadow.update(plus(P, this.away_), f.turn(V3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw))), this.sunlight ?? { key: V3(0, 0, 0), sky: V3(0, 0, 0), mist: V3(0, 0, 0) });
  }

  /** The line down to the ground, once there's gravity for it to hang by. */
  string(dt) {
    const eye = this.frame.out(this.camera.position);
    if (this.wired !== this.site) {
      this.wired = this.site;
      this.wire.span(HOME.out(V3(...polar(dockTh, RI - 9, -2))), this.site.out(V3(POST.x, topY(POST.x, POST.z) + POST.h, POST.z)));
    }
    const c = this.phase === 'ride' ? this.car.speed : 0, high = Math.max(0, len(eye) - RAD) / 1000;
    this.wire.update(dt, this.frame, eye, this.shift.done('gravity') && this.launchT < 0 && this.phase !== 'title' && !this.out.on, c, Math.exp(-high / 9) * this.planet.u.uAirAmt.value);
  }

  /** What to draw, furthest first. */
  /** Whoever shouldn't be in the picture when the place is having its portrait taken: people move. */
  shy() {
    return [...Object.values(this.crew).map((c) => c.g), this.shell, this.companion.g, this.home ? null : this.car.g];
  }

  /** Whether what shines in things is a picture of the place, or just a sky. */
  get roofed() {
    return !this.out.on && this.phase !== 'top' && this.phase !== 'down';
  }

  get home() {
    return this.frame === HOME;
  }

  layers() {
    return this.phase === 'down' && this.way.on ? this.way.layers() : this.behind();
  }

  behind() {
    const u = this.planet.u, map = this.sun.shadow.map, on = this.phase === 'top' || (this.phase === 'ride' && (this.car.high ?? 1e9) < 80);
    return [
      this.out.on ? this.out.layer(this.yardCam) : { scene: this.yard.scene, camera: this.yardCam, before: () => (AIR.uHzD.value = this.haze) },
      { scene: this.far.scene, camera: this.far.camera, before: () => {
        u.uShadowOn.value = 0;
        this.far.scene.add(this.planet.ground);
        this.planet.show('far', this.far.camera);
        this.planet.aim(this.far.camera, this.far.camera.matrixWorld);
      } },
      ...(this.arm.visible ? [{ scene: this.arm.scene, camera: this.yardCam, before: () => (AIR.uHzD.value = this.haze * 0.5) }] : []),
      ...this.odds.layers(this.yardCam, this.haze * 0.5),
      { scene: this.scene, camera: this.camera, before: () => {
        AIR.uHzD.value = this.haze * (this.nearHaze ?? 1);
        u.uShadow.value = map?.depthTexture ?? null;
        u.uShadowM.value = this.sun.shadow.matrix;
        u.uShadowOn.value = on && map?.depthTexture ? 1 : 0;
        u.uEye.value.copy(this.camera.position);
        this.scene.add(this.planet.ground);
        this.planet.show('near', this.camera);
      } },
    ];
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
      cam.lookAt(60, 40 + Math.sin(t) * 4, 214);
      fov = 62;
    } else {
      if (this.phase === 'ride') {
        e.set(this.off.x, EYE, this.off.y);
        roll = Math.sin(this.time * 0.9) * 0.006 - (this.car.lean?.x ?? 0) * 0.012;
      } else e.set(this.x, this.y + EYE + Math.abs(Math.sin(this.bob)) * 0.045 * (this.calm ? 0 : 1), this.z);
      if (this.blend !== undefined && this.blend < 1) {
        this.blend = Math.min(1, this.blend + dt / 1.6);
        e.lerpVectors(this.from, e, smooth(0, 1, this.blend));
        if (this.phase === 'top') this.y = this.groundY(this.x, this.z);
      }
      if (!this.calm) roll += Math.sin(this.bob) * 0.0022;
      const q = this.calm ? 0 : this.shake * 0.05 + (this.launchT > 3.5 && this.launchT < 26 ? 0.012 : 0);
      if (this.phase === 'ride') this.shake = Math.max(this.shake, this.rattle ?? 0);
      cam.position.copy(e).add(new T.Vector3(Math.sin(this.time * 41) * q, Math.sin(this.time * 47) * q, Math.sin(this.time * 37) * q));
      cam.rotation.set(this.pitch, this.yaw, roll, 'YXZ');
    }
    this.zoom = near(this.zoom, this.zoomed ? 1 : 0, dt, 7);
    fov += ((this.zoom > 0.5 ? 27 : 9) - fov) * this.zoom;
    if (this.grip?.fov) fov = this.grip.fov;
    // Through the glass, and out from among the shops, which would only be in the way.
    if (this.zoom > 0.5) cam.position.set(330, -60, 60);
    document.body.classList.toggle('scope', this.zoom > 0.5);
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
    const book = this.companion;
    document.body.classList.toggle('reading', book.up);
    if (!(this.out.on && this.out.later.busy)) this.ui.set('dial', this.phase === 'ride' && this.flying ? this.reading() : '');
    if (book.up) this.ui.prompt('E', book.prompt());
    else if (this.phase === 'ride') {
      this.ui.prompt('E', !this.flying ? '' : this.handy ? 'Hold on' : this.bellFor()[0]);
      aim = this.handy;
    } else if (g) {
      this.ui.prompt(g.holds ? 'E' : 'E', touch ? g.say : g.holds ? 'Hold to pump' : g.say);
      aim = g.kind === 'gun' || g.kind === 'shape';
    } else if (this.zoomed) this.ui.prompt('E', 'Stop looking');
    else {
      const h = this.reach();
      this.aimed = h;
      const skip = this.line && (!h || h.who || h.local);
      this.ui.prompt('E', h && !skip ? h.say() : skip && this.line.t > 0.6 ? 'Go on' : '');
      aim = !!h && !skip;
      if (h?.tell && !this.line) this.tell(h);
      else if (this.told) this.untell();
    }
    document.body.classList.toggle('aim', aim);
    this.ui.set('help', book.hint(touch) || (g ? (touch && !g.holds && g.kind !== 'gun' ? g.help.replace('A and D', 'drag on the left') : g.help) : this.phase === 'ride' && this.flying ? this.hint(touch) : this.out.on ? this.out.help : ''));
    // Which way to the next job.
    const j = this.shift.now;
    let text = '', way = '';
    if (j) {
      text = j.name;
      if (j.id === 'snags' && this.phase === 'top') text = `Clear three snags (${this.shift.snags.size} of 3)`;
      if (this.phase === 'shift') {
        const [th] = toPolar(this.x, this.z), d = (place(j.at).th - th) * RO;
        way = j.id === 'clock' || Math.abs(d) < 9 ? '' : `${d > 0 ? '→' : '←'} ${Math.round(Math.abs(d) / 5) * 5} m`;
      } else if (this.phase === 'ride' || !this.atSite) way = this.wayTo(j);
      else if (this.phase === 'top' && j.id !== 'launch') {
        const p = j.id === 'byhand' ? CROWN : SNAGS.filter((s) => !this.shift.snags.has(s)).map((s) => this.top.snags[s].p).sort((a, b) => Math.hypot(a.x - this.x, a.z - this.z) - Math.hypot(b.x - this.x, b.z - this.z))[0];
        if (p) way = this.bearing(p);
      } else if (this.phase === 'top') way = this.bearing(this.frame.in(this.car.p));
      if (j.id === 'launch' && this.phase !== 'shift') text = 'Back to the gallery';
      if (this.phase === 'top' && !this.atSite) text = 'Back to the car';
    }
    if (this.out.on) {
      text = this.shift.world.name;
      way = this.out.hour();
    }
    this.ui.next(this.launchT >= 0 ? '' : text, way);
    // The tannoy, when nobody else is talking.
    if (this.phase === 'shift' && this.shift.job > 0 && !this.line && !this.lines.length && !g && !book.up && this.launchT < 0 && (this.tannoyIn -= dt) < 0) {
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
    const n = JOBS.findIndex((j) => j.id === id);
    if (n < 0) return;
    if (this.frame !== HOME || this.launchT >= 0 || this.out.on || this.grip) this.reset(); // which starts a new shift, so it's before anybody looks at it
    const s = this.shift, W = this.want, w = s.world;
    this.busy = null;
    this.odds.quit();
    this.phase = 'shift';
    this.fade = this.fadeTo = 1;
    this.lines = [];
    this.waits = [];
    const did = (j) => JOBS.findIndex((q) => q.id === j) < n, u = this.planet.u;
    s.job = n;
    this.gallery.shutter.up = this.gallery.shutter.target = n ? 1 : 0;
    if (n) {
      const at = did('seas') ? 'shaping' : 'middles', [x, z] = out(place(at).th, 3.5, -11.7);
      this.crew.dunnock.stand(x, 0, z, place(at).th + 1);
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
    }
    if (did('seas')) {
      w.sea = W.sea = 0.55;
      u.uSea.value = seaMetres(0.55);
      u.uWet.value = 1;
      this.planet.setDye(w.dye);
    }
    if (did('air')) {
      W.air = u.uAirAmt.value = W.snow = u.uSnow.value = 1;
      W.cloud = u.uCloud.value = 0.56;
      this.cloud.comeOut(this.gallery.spots.bench);
    }
    if (did('growing')) {
      const a = new Anchor(DOWN);
      [[0, 0], [1500e3, 400e3], [-1700e3, 700e3], [600e3, -1300e3], [-900e3, -900e3], [300e3, 1900e3]].forEach(([x, y], i) => {
        const v = a.at(x, y), k = i % 3 === 2 ? 1 : 0;
        s.sow(v, k);
        this.planet.sow(i, v, k, 0.25);
      });
      this.planet.sow(SHOTS, DOWN, 0, 0.20);
      this.planet.sow(SHOTS + 1, [-0.3, -0.35, -0.9], 1, 1.7);
      this.shotsLeft = 0;
    }
    if (did('moving')) {
      w.beast = { ...this.beast.recipe };
      s.picked.moving = true;
      this.herds.set(w.beast);
    }
    if (did('moons')) {
      w.moon = 1;
      this.hangMoon(1);
      this.moonK = 1;
      if (did('gravity')) this.moonAng = 0.24;
    }
    if (did('gravity')) {
      this.gallery.gravityOn = true;
      this.falling = 5;
      W.lever.gravity = 1;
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
    this.fresh = true;
    this.see(0);
    this.light(0, true);
  }
}
