// Everybody else. The gallery employs a great many people whose names never come up, and this is some of them getting on
// with it: walking, carrying, sweeping, looking over the rail, being late. There are only ever a dozen or so, and they
// keep to whichever stretch of the deck you're on, so it always seems to be busy where you are. It isn't. It's you.
import * as T from '../vendor/three.js';
import { rng } from './gfx.js';
import { C, Kit } from './kit.js';
import { PLACES, PULPIT, RI, RO, place, polar, toPolar } from './layout.js';
import { body } from './bodies.js';
import { Person } from './people.js';

const MID = (RI + RO) / 2; // distances along the deck are measured down the middle of it
const LINE = RO - 5.21; // the yellow line, which is for things on wheels
const SIDES = [[RI + 1.35, LINE - 1.5], [LINE + 1.5, RO - 1.75]]; // where people walk: either side of it
const FAR = 102, BEHIND = 58; // further off than this and they aren't
const RAIL = RI + 0.55;
const FROM = () => place('clock').th * MID + 10, TO = () => place('dock').th * MID - 10;

// There's no rail across the front of a pulpit, and it's as well to know that before leaning on it.
const railed = (s) => !PLACES.some((p) => ['shop', 'launch', 'dock'].includes(p.kind) && Math.abs(p.th * MID - s) < PULPIT.w / 2 + 0.75);

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const near = (v, to, k) => v + (to - v) * Math.min(1, k);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const Y = new T.Vector3(0, 1, 0), v1 = new T.Vector3(), v2 = new T.Vector3(), v3 = new T.Vector3();

// Four bodies between them, so what they've got on has to do the rest. `suit` is jumper and jeans, or shirt and
// dungarees, or coat, shirt and trousers, or shirt and trousers; `face` is how much of each of the body's other faces.
const LOOKS = {
  chat1: { body: 'hand-c', h: 1.01, face: [0, 0], suit: [0x4a5a44, 0xb8a98a, 0x3a342c], shoes: 0x4a2c1a, skin: [1, 1, 1], hair: [0.34, 0.31, 0.27], hat: 'cap', hatc: 0xb0a48a, rest: { smileL: 0.4, smileR: 0.2, upR: 0.3, inL: 0.3, inR: 0.3 } },
  chat2: { body: 'hand-d', h: 0.99, face: [0, 0.9], suit: [0xc98a2e, 0x35424e], shoes: 0x5a3320, skin: [1.15, 1.1, 1.05], hair: [0.05, 0.03, 0.018], rest: { smileL: 0.35, smileR: 0.45, upL: 0.2, upR: 0.2, inL: 0.4, inR: 0.4 } },
  late: { body: 'hand-a', h: 1, face: [0, 0.9], suit: [0x2f5d50, 0x3b3f46], shoes: 0x20140c, skin: [1.45, 1.35, 1.25], hair: [0.09, 0.05, 0.025], hat: 'cap', hatc: 0x6d7f8c, rest: { inL: 0.9, inR: 0.8, open: 0.15 } },
  sweep: { body: 'hand-b', h: 0.98, face: [0, 0.8], suit: [0xc9b98f, 0x44637a], shoes: 0x3a2416, skin: [1, 1, 1], hair: [0.32, 0.30, 0.27], hat: 'bucket', hatc: 0xc46a3a, rest: { press: 0.3, inL: 0.3, inR: 0.3, smileR: 0.2 } },
  doze: { body: 'hand-c', h: 0.98, face: [0, 0.9], suit: [0x6b4a30, 0x6f8a94, 0x32383c], shoes: 0x2b1a10, skin: [0.92, 0.86, 0.82], hair: [0.22, 0.2, 0.18], hat: 'cap', hatc: 0x8a9a6a, rest: { smileL: 0.3, smileR: 0.3 } },
  walk1: { body: 'hand-b', h: 1.01, face: [0.9, 0], suit: [0x6f2f26, 0x55603a], shoes: 0x4a2c1a, skin: [0.62, 0.50, 0.44], hair: [0.02, 0.014, 0.01], hat: 'hard', hatc: 0xf2c14a, rest: { smileL: 0.3, smileR: 0.3, inL: 0.4, inR: 0.4 } },
  pipe1: { body: 'hand-a', h: 1.02, face: [0.9, 0], suit: [0xb5532e, 0x43566b], shoes: 0x3a2416, skin: [0.62, 0.56, 0.54], hair: [0.012, 0.01, 0.01], hat: 'hard', hatc: 0xffffff, rest: { press: 0.3, inL: 0.3, inR: 0.3 } },
  pipe2: { body: 'hand-b', h: 1.03, face: [0, 0], suit: [0x8a9a8c, 0x9a4a2c], shoes: 0x2b1a10, skin: [1.02, 0.98, 0.95], hair: [0.3, 0.14, 0.05], hat: 'hard', hatc: 0xf2c14a, rest: { smileL: 0.2, smileR: 0.4, inL: 0.4, inR: 0.4 } },
  barrow: { body: 'hand-a', h: 0.98, face: [0.4, 0.5], suit: [0x5d6d3e, 0x5a4632], shoes: 0x4a2c1a, skin: [1.1, 1.02, 0.95], hair: [0.06, 0.035, 0.02], hat: 'beanie', hatc: 0xc8503a, rest: { press: 0.35, smileL: 0.25, inL: 0.3, inR: 0.3 } },
  lean: { body: 'hand-d', h: 1.02, face: [0.9, 0], suit: [0x5a7f8f, 0x6a4f35], shoes: 0x3a2416, skin: [0.72, 0.64, 0.60], hair: [0.016, 0.011, 0.009], rest: { inL: 0.5, inR: 0.5, smileL: 0.25, smileR: 0.2 } },
  talk1: { body: 'hand-c', h: 1.03, face: [0.9, 0], suit: [0x2d4a5e, 0xc9b98f, 0x4a4038], shoes: 0x20140c, skin: [0.55, 0.46, 0.42], hair: [0.10, 0.09, 0.085], hat: 'beanie', hatc: 0xe0b24a, rest: { smileL: 0.25, smileR: 0.35, inL: 0.3, inR: 0.3 } },
  talk2: { body: 'hand-a', h: 0.97, face: [0, 0], suit: [0xc9b48a, 0x5b3a34], shoes: 0x2b1a10, skin: [1.3, 1.22, 1.15], hair: [0.22, 0.11, 0.04], hat: 'cap', hatc: 0x9a4a34, rest: { upL: 0.4, upR: 0.2, inL: 0.4, inR: 0.4, smileL: 0.3 } },
  walk2: { body: 'hand-d', h: 0.97, face: [0.3, 0.3], suit: [0x8c3b4a, 0x4a4a3a], shoes: 0x5a3320, skin: [1.4, 1.35, 1.3], hair: [0.28, 0.13, 0.05], rest: { smileL: 0.2, smileR: 0.2, inL: 0.4, inR: 0.4 } },
  walk3: { body: 'hand-c', h: 0.99, face: [0.4, 0.5], suit: [0xc4a04a, 0x55606a, 0x3f4a3a], shoes: 0x3a2416, skin: [1.02, 0.98, 0.96], hair: [0.42, 0.4, 0.37], hat: 'hard', hatc: 0x7fb0c4, rest: { inL: 0.5, inR: 0.5, press: 0.3 } },
};
// Who's on, in the order they're let go when there isn't the machinery for all of them.
const SHIFT = [
  ['pair', 'chat1', 'chat2'], ['sweep', 'sweep'], ['late', 'late'], ['doze', 'doze'],
  ['walk', 'walk1'], ['lean', 'lean'], ['pipe', 'pipe1', 'pipe2'], ['barrow', 'barrow'],
  ['pair', 'talk1', 'talk2'], ['walk', 'walk2'], ['walk', 'walk3'],
];
const HOW_MANY = { low: 6, medium: 11, high: 14 };

// What their arms are up to, in terms people.js understands.
const LEANING = [
  { arms: ['rail', 'rail'], bow: 0.36, feet: [[0, 0, -0.10, 0], [0.02, 0.055, -0.36, 0.75]] },
  { arms: ['elbow', 'hip'], bow: 0.26, feet: [[0, 0, -0.06, 0], [0, 0, -0.10, 0]] },
  { arms: ['rail', 'rail'], bow: 0.42, feet: [[0, 0, -0.16, 0], [0, 0, -0.22, 0]] },
];
const CARRYING = { arms: [null, 'shoulder'] }, LADDER = { arms: [null, 'carry'] }, PUSHING = { arms: ['shafts', 'shafts'], bow: 0.10 }, HAT = { arms: [null, 'hat'] }, WATCH = { arms: ['time', null] };
const ASLEEP = { arms: ['belly', 'belly'], feet: [[0.02, -0.02, 0.02, 0.25], [0, 0.35, 0.02, 1.35]], hat: [0, 0.004, 0.012, 0.62] };

/** Somebody who's just passing. Everything about them that isn't in LOOKS is in people.js. */
function hire(name) {
  const L = LOOKS[name], hot = Object.fromEntries((L.face ?? []).map((k, i) => [`who${i}`, k]));
  const who = { h: 1.72 * L.h, rest: L.rest, lid: 0.06, quiet: true, stance: ['rest', 'hip', 'folded'], tics: ['neck', 'sky', 'bounce'] };
  const p = new Person(name, who, () => Person.ready.then(() => body(L.body, Person.tier, { ...L, hatc: L.hatc ?? 0xffffff })));
  Object.assign(p.face, hot);
  p.g.scale.setScalar(L.h);
  p.g.visible = false;
  p.turns = false;
  return p;
}

// ---------------------------------------------------------------- what they've got with them

const THINGS = {
  /** Four metres of something for somewhere, with a rag on the end so that nobody loses an eye. */
  pipe() {
    const k = new Kit();
    k.cyl(0.05, 4.3, 0, 0, 0, C.copper, { lie: 'z', metal: 0.9, rough: 0.32, seg: 14 });
    for (const z of [-2.12, 2.12]) k.cyl(0.068, 0.1, 0, 0, z, C.brass, { lie: 'z', metal: 0.9, rough: 0.3, seg: 14 });
    k.cyl(0.062, 0.05, 0, 0, 0.4, C.brass, { lie: 'z', metal: 0.9, rough: 0.3, seg: 14 });
    k.box(0.15, 0.2, 0.012, 0.01, -0.27, -2.17, C.red, { rough: 0.95, rz: 0.1, bevel: 0.004 });
    return k;
  },
  ladder() {
    const k = new Kit();
    for (const y of [-0.21, 0.21]) k.box(0.032, 0.07, 3.9, 0, y - 0.035, 0, 0xb98a4a, { rough: 0.6, bevel: 0.008 });
    for (let i = 0; i < 12; i++) k.cyl(0.017, 0.42, 0, -0.21, -1.76 + i * 0.32, 0xa8783c, { rough: 0.6, seg: 8 });
    for (const y of [-0.21, 0.21]) for (const z of [-1.95, 1.95]) k.box(0.044, 0.085, 0.09, 0, y - 0.0425, z, C.red, { rough: 0.6, bevel: 0.008 });
    return k;
  },
  /** One small mountain, for delivery. The snow's already on. */
  barrow() {
    const k = new Kit(), g = new T.ConeGeometry(1, 1, 11, 5), p = g.attributes.position, r = rng(5);
    for (const s of [-1, 1]) {
      k.bar([s * 0.29, 0.80, 0.02], [s * 0.095, 0.19, 1.43], 0.022, 0x9a7448, { rough: 0.55 });
      k.cyl(0.03, 0.17, s * 0.283, 0.777, 0.06, C.black, { lie: 'z', rough: 0.7, seg: 10 });
      k.bar([s * 0.20, 0.52, 0.72], [s * 0.27, 0.03, 0.55], 0.02, C.dkmint, { metal: 0.4, rough: 0.4 });
      k.bar([s * 0.27, 0.03, 0.47], [s * 0.27, 0.03, 0.65], 0.02, C.dkmint, { metal: 0.4, rough: 0.4 });
    }
    k.at(0, -0.15, 0.02, 0, () => {
      // A tin tray, wider at the top, with a rolled edge.
      const [w, l] = [0.27, 0.40], lip = [[-w, 0.87, 0.95 - l], [w, 0.87, 0.95 - l], [w, 0.87, 0.95 + l], [-w, 0.87, 0.95 + l]];
      k.add(new T.CylinderGeometry(Math.SQRT2, Math.SQRT2 * 0.7, 1, 4, 1, true).rotateY(Math.PI / 4), 0, 0.735, 0.95, C.red, { rough: 0.45, metal: 0.25, s: [w, 0.27, l] });
      k.box(w * 1.4, 0.02, l * 1.4, 0, 0.59, 0.95, C.red, { rough: 0.5, dark: 0.7 });
      lip.forEach((a, i) => k.bar(a, lip[(i + 1) % 4], 0.012, C.red, { rough: 0.4, metal: 0.3 }));
      k.box(w * 1.94, 0.02, l * 1.94, 0, 0.835, 0.95, 0x5a4632, { rough: 1 });
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i), j = Math.abs(p.getX(i)) + Math.abs(p.getZ(i)) < 1e-6 ? 0 : 0.78 + 0.4 * Math.abs(Math.sin(p.getX(i) * 7.3 + p.getZ(i) * 5.1 + y * 9));
        p.setXYZ(i, p.getX(i) * j, y, p.getZ(i) * j);
      }
      g.computeVertexNormals();
      k.add(g, 0, 1.055, 0.95, 0x7c7466, { rough: 0.95, s: [0.22, 0.42, 0.29], shade: 0.25 });
      k.add(new T.ConeGeometry(1, 1, 9, 2), 0, 1.205, 0.95, 0xf2f5f5, { rough: 0.7, s: [0.074, 0.138, 0.096] });
      k.add(g, 0.09, 0.93, 1.12, 0x6d7458, { rough: 0.95, s: [0.12, 0.20, 0.13], ry: 1.3 });
      for (let i = 0; i < 15; i++) {
        const a = r() * 6.3, d = 0.21 + r() * 0.03;
        k.add(new T.ConeGeometry(1, 1, 5), Math.sin(a) * d, 0.885, 0.95 + Math.cos(a) * d * 1.45, i % 3 ? 0x3f5b34 : 0x55703c, { rough: 1, s: [0.018, 0.07 + r() * 0.03, 0.018] });
      }
    });
    return k;
  },
  wheel() {
    const k = new Kit();
    k.ring(0.155, 0.036, 0, 0, 0, C.black, { ry: Math.PI / 2, rough: 0.85, seg: 22, sides: 8 });
    k.cyl(0.12, 0.03, -0.0, 0, 0, C.dkmint, { lie: 'x', metal: 0.4, rough: 0.4, seg: 16 });
    k.cyl(0.018, 0.42, 0, 0, 0, C.iron, { lie: 'x', metal: 0.7, rough: 0.4, seg: 8 });
    k.box(0.036, 0.05, 0.05, 0, 0.05, 0, C.brass, { metal: 0.8, rough: 0.3 });
    return k;
  },
  /** Its foot is at the origin and the rest of it goes up. */
  broom() {
    const k = new Kit();
    k.cyl(0.0145, 1.46, 0, 0.12, 0, 0xc29a5c, { rough: 0.5, seg: 9 });
    k.box(0.44, 0.045, 0.06, 0, 0.10, 0, 0x8f3a28, { rough: 0.5, bevel: 0.012 });
    for (let i = 0; i < 22; i++) k.box(0.017, 0.11, 0.045 + (i % 3) * 0.006, -0.208 + i * 0.0198, 0, 0, i % 2 ? 0xb8934e : 0x9c783c, { rough: 1, bevel: 0.002 });
    return k;
  },
  bench() {
    const k = new Kit();
    for (let i = 0; i < 4; i++) k.box(2.1, 0.045, 0.125, 0, 0.43, -0.215 + i * 0.143, C.wood, { rough: 0.5 });
    for (const x of [-0.85, 0.85]) {
      for (const z of [-0.2, 0.2]) k.box(0.06, 0.43, 0.06, x, 0, z, C.dkmint, { rough: 0.4, metal: 0.4 });
      k.box(0.06, 0.05, 0.5, x, 0.38, 0, C.dkmint, { rough: 0.4, metal: 0.4 });
    }
    // Boots under the end of it would be going too far. A mug isn't.
    k.cyl(0.04, 0.09, 0.62, 0, 0.42, C.white, { rough: 0.3, seg: 14 });
    k.cyl(0.034, 0.002, 0.62, 0.0885, 0.42, 0x3a2416, { rough: 0.2, seg: 14 });
    k.ring(0.024, 0.006, 0.668, 0.048, 0.42, C.white, { rough: 0.3, seg: 14, sides: 6 });
    return k;
  },
  /** Whatever it is they're late with. */
  papers() {
    const k = new Kit();
    k.at(0, -0.09, 0.03, [0.15, 0, 0.12], () => {
      k.box(0.024, 0.32, 0.24, 0, -0.24, 0, 0xb98a4a, { rough: 0.7, bevel: 0.004 });
      for (let i = 0; i < 4; i++) k.box(0.003, 0.30, 0.215, -0.008 + i * 0.005, -0.205 + i * 0.008, 0.008 * (i - 1), C.paper, { rough: 0.9, bevel: 0, rx: 0.05 * (i - 1.5) });
    });
    return k;
  },
};

// ---------------------------------------------------------------- the deck

export class Extras {
  /** `ground` is the gallery's own (it's asked what's in the way) and `tier` is 'low', 'medium' or 'high'. */
  constructor(scene, ground, tier = 'high') {
    this.scene = scene;
    this.ground = ground;
    this.root = new T.Group();
    this.r = rng(42);
    this.map = new Map();
    this.avoid = []; // anything else that moves about on the deck, as { x, z, r }
    this.on = true;
    this.t = 0;
    this.look = 0;
    this.lots = [];
    this.people = [];
    this.others = [];
    this.cast = tier !== 'low';
    let room = HOW_MANY[tier] ?? HOW_MANY.high;
    for (const [kind, ...names] of SHIFT) {
      if (names.length > room) continue;
      room -= names.length;
      this.lots.push(this.lot(kind, names));
    }
    scene.add(this.root);
    this.ready = Promise.all(this.people.map((p) => p.ready)).then(() => this);
  }

  get visible() {
    return this.on;
  }

  set visible(v) {
    this.on = !!v;
    this.root.visible = this.on;
  }

  /** Everybody home. There's no getting them back; make another lot. */
  clear() {
    this.scene.remove(this.root);
    this.root.traverse((m) => {
      if (!m.isMesh) return;
      // The bodies are kept for next time, and so are the teeth and the shadows, which are everybody's.
      if (m.isSkinnedMesh) m.skeleton.dispose();
      else if (m.geometry !== Person.disc) m.geometry.dispose();
      if (m.isSkinnedMesh && !/teeth|tongue/.test(m.name)) m.material.dispose();
    });
    const i = this.ground.things.indexOf(this.seat);
    if (i >= 0) this.ground.things.splice(i, 1);
    this.people = [];
    this.lots = [];
    this.on = false;
  }

  thing(name, to = this.root) {
    const g = THINGS[name]().build({ cast: this.cast });
    to.add(g);
    return g;
  }

  /** One, or two who are together, and what they've got with them. */
  lot(kind, names) {
    const r = this.r, people = names.map((n) => {
      const p = hire(n);
      this.root.add(p.g);
      this.people.push(p);
      return p;
    });
    const L = {
      kind, people, s: 0, r: 0, v: 0, dir: r() < 0.5 ? 1 : -1, side: r() < 0.5 ? 0 : 1, lane: 0, wide: 0, nose: 0, state: 'go', next: 8 + r() * 30, away: r() * 6, abreast: 0,
      pace: { pair: 1.05, walk: 1.32, lean: 1.2, pipe: 0.98, barrow: 0.95, sweep: 0.2, late: 3.9 }[kind] ?? 0, talker: 0, turn: 2, stuck: 0, k: 0,
    };
    if (kind === 'pair') {
      L.wide = 0.4;
      L.pace += r() * 0.12;
    }
    if (kind === 'walk') L.pace *= 0.92 + r() * 0.2;
    if (kind === 'pipe') {
      L.gap = 1.45;
      L.nose = 2.2;
      L.loads = [[this.thing('pipe'), CARRYING], [this.thing('ladder'), LADDER]];
      this.pack(L);
    }
    if (kind === 'barrow') {
      L.nose = 1.5;
      L.wide = 0.15;
      this.thing('barrow', people[0].g);
      L.wheel = this.thing('wheel', people[0].g);
      L.wheel.position.set(0, 0.19, 1.42);
      people[0].doing = PUSHING;
    }
    if (kind === 'sweep') {
      L.broom = this.thing('broom', people[0].g);
      const grip = (dir, palm, pole) => ({ at: new T.Vector3(0, 1, 0.3), dir: new T.Vector3(...dir), palm: new T.Vector3(...palm), pole: new T.Vector3(...pole), curl: -1.05, still: true, front: 0, round: 0 });
      L.grips = [grip([-0.75, -0.25, 0.6], [-0.5, 0.35, -0.8], [0.8, -0.8, -0.3]), grip([0.8, 0.1, 0.55], [0.5, 0.3, -0.85], [-0.9, -0.55, -0.35])];
      people[0].doing = { arms: L.grips, bow: 0.12 };
    }
    if (kind === 'late') people[0].ready.then((p) => p.bones && this.thing('papers', p.bones.handL));
    if (kind === 'doze') this.bed(L);
    return L;
  }

  /** A bench against the wall in a gap between shops, for whoever's on nights. */
  bed(L) {
    const p = L.people[0];
    for (let k = 0; k < PLACES.length - 3 && !L.at; k++) {
      // Starting in the middle and working outwards, find somewhere with room for it.
      const i = clamp((PLACES.length >> 1) + (k % 2 ? -1 : 1) * ((k + 1) >> 1), 1, PLACES.length - 3);
      for (const f of [0.5, 0.4, 0.6, 0.3, 0.7]) {
        const th = PLACES[i].th + (PLACES[i + 1].th - PLACES[i].th) * f, r = RO - 0.62;
        if ([-1.3, -0.65, 0, 0.65, 1.3].every((u) => [0, 0.7].every((v) => this.ground.free(...this.xz(th * MID + u, r - v))))) {
          L.at = [th, r];
          break;
        }
      }
    }
    if (!L.at) return;
    const [th, r] = L.at, bench = this.thing('bench'), [x, , z] = polar(th, r);
    bench.position.set(x, 0, z);
    bench.rotation.y = th + Math.PI;
    this.seat = this.ground.block(th, 0, r - RO, 2.1, 0.55);
    L.bench = bench;
    L.s = th * MID;
    L.r = r;
    p.asleep = true;
    p.doing = ASLEEP;
    p.busy = 1;
    p.blob.visible = false;
    p.stand(x, 0, z, th + Math.PI / 2);
    p.ready.then(() => {
      if (!p.frame) return;
      p.frame.rotation.x = -Math.PI / 2;
      p.frame.position.set(0, 0.475 + 0.105, p.head.tall * 0.5);
    });
  }

  xz(s, r) {
    const [x, , z] = polar(s / MID, r);
    return [x, z];
  }

  /** Is there anything standing there? Asked once for each half metre, since most of it isn't going anywhere. */
  open(s, r) {
    const i = Math.round(s * 2), j = Math.round((r - RI) * 2.5), key = (i + 4096) * 64 + j;
    let v = this.map.get(key);
    if (v === undefined) this.map.set(key, v = this.ground.free(...this.xz(i / 2, RI + j / 2.5)));
    return v;
  }

  roomy(s, r, wide) {
    return this.open(s, r) && (wide < 0.1 || (this.open(s, r - wide) && this.open(s, r + wide)));
  }

  /** What is it this time? */
  pack(L) {
    const [load, how] = L.loads[this.r() < 0.55 ? 0 : 1];
    for (const [g] of L.loads) g.visible = g === load;
    L.load = load;
    L.how = how;
    for (const p of L.people) p.doing = how;
  }

  /** Put a lot somewhere just out of sight, usually on their way towards you. */
  arrive(L, at, first) {
    const r = this.r, a = FROM(), b = TO(), spots = [];
    for (let i = 0; i < 12; i++) {
      const side = r() < 0.5 ? -1 : 1, s = at + side * (first ? 6 + r() * 74 : this.behind(side) ? 26 + r() * 26 : FAR - 14 + r() * 12);
      if (s > a && s < b) spots.push(s);
    }
    L.s = spots[0] ?? (Math.abs(at - a) > Math.abs(at - b) ? a + 1 : b - 1);
    L.dir = (at > L.s ? 1 : -1) * (r() < (first ? 0.5 : 0.85) ? 1 : -1);
    L.side = L.kind === 'barrow' || L.kind === 'pipe' || L.kind === 'lean' ? 0 : r() < 0.62 ? 0 : 1;
    this.pick(L);
    L.r = L.lane;
    L.state = 'go';
    L.k = L.abreast = 0;
    L.v = L.pace;
    L.next = L.kind === 'lean' ? 1 + r() * 5 : 10 + r() * 40;
    for (let i = 0; i < 60 && !this.roomy(L.s, L.r, L.wide); i++) L.s += L.dir * 0.5;
    if (L.loads) this.pack(L);
    for (const p of L.people) {
      p.with = null;
      p.talk = 0;
      if (L.kind === 'pair' || L.kind === 'walk' || L.kind === 'lean') p.doing = null;
    }
    L.here = false;
  }

  /** Are you facing the other way? People can come and go as they like, there. */
  behind(side) {
    return Math.abs(this.look) > 0.5 && side * this.look < 0;
  }

  /** People keep left, more or less, and to their own bit of it. */
  pick(L) {
    const [lo, hi] = SIDES[L.side], u = L.dir > 0 ? 0.35 - this.r() * 0.3 : 0.65 + this.r() * 0.3;
    L.lane = lo + L.wide + (hi - lo - 2 * L.wide) * u;
  }

  /** Which way round whatever's coming, and whether to stop for it. */
  steer(L, dt, you) {
    const [lo, hi] = SIDES[L.side], ahead = 1.6 + L.v * 1.9 + L.nose;
    let best = L.r, least = 1e9, halt = false;
    for (let r = lo + L.wide; r <= hi - L.wide + 0.01; r += 0.4) {
      let cost = Math.abs(r - L.lane) * 0.4 + Math.abs(r - L.r);
      for (let d = 0.5; d <= ahead; d += 0.5) if (!this.roomy(L.s + L.dir * d, r, L.wide)) {
        cost += 14 + 30 / d;
        break;
      }
      for (const o of this.others) {
        if (o.lot === L) continue;
        const ds = (o.s - L.s) * L.dir, close = L.wide + o.wide + 0.42 - Math.abs(o.r - r), far = ahead + 2.5 + (o.v ?? 0);
        if (ds > -0.4 && ds < far && close > 0) cost += (2 + close * 5) * (1.4 - ds / far) * (o.you ? 1.8 : 1);
      }
      if (cost < least) [least, best] = [cost, r];
    }
    // Shops and stalls stay put; people might not, so let them go first.
    for (const o of this.others) {
      if (o.lot === L) continue;
      const ds = (o.s - L.s) * L.dir - L.nose;
      if (ds > -0.2 - (o.you ? L.nose : 0) && ds < 0.75 + L.v * 0.45 && Math.abs(o.r - L.r) < L.wide + o.wide + 0.24) {
        halt = true;
        if (o.you) L.after = 1.2;
      }
    }
    if (!this.roomy(L.s + L.dir * (0.5 + L.nose), L.r, 0) && Math.abs(best - L.r) > 0.3) halt = true;
    L.stuck = halt ? L.stuck + dt : 0;
    if (L.stuck > 5) {
      // It isn't going to happen. Go back and have been going that way all along.
      L.dir *= -1;
      L.stuck = 0;
      this.pick(L);
    }
    let side = clamp(best - L.r, -1, 1) * Math.min(1, dt * (0.7 + L.v * 0.55));
    // Nobody pulls across in front of somebody they're level with.
    for (const o of this.others) if (o.lot !== L && Math.abs(o.s - L.s) < 0.7 + L.nose && Math.abs(o.r - L.r) < L.wide + o.wide + 0.4 && (o.r - L.r) * side > 0) side = 0;
    L.r += halt && !L.after ? side * 0.6 : side;
    L.v = near(L.v, halt ? 0 : L.want ?? L.pace, dt * (halt ? 5 : 1.8));
    L.after = Math.max(0, (L.after ?? 0) - dt);
    L.s += L.dir * L.v * dt;
  }

  /** `eye` is where you are, in the gallery's coordinates. With `yaw`, the way you're facing, they can be cleverer about when to turn up. */
  update(dt, eye, yaw) {
    if (!this.on || !this.people.length) return;
    dt = Math.min(dt, 0.1);
    this.t += dt;
    const [th, rad] = toPolar(eye.x, eye.z), at = th * MID, here = Math.abs(rad - MID) < 16 && Math.abs(eye.y) < 6;
    this.look = yaw === undefined ? 0 : Math.sin(th - yaw); // which way along the deck, and how much
    const O = this.others;
    O.length = 0;
    if (here) O.push({ s: at, r: rad, wide: 0.42, you: true });
    for (const p of Person.staff) if (p.g.visible && p.g.position.y < 1 && p.g.position.y > -1) {
      const [a, q] = toPolar(p.g.position.x, p.g.position.z);
      if (q > RI && q < RO) O.push({ s: a * MID, r: q, wide: 0.3 });
    }
    for (const o of this.avoid) {
      const [a, q] = toPolar(o.x, o.z);
      O.push({ s: a * MID, r: q, wide: o.r ?? 0.8 });
    }
    for (const L of this.lots) if (L.people[0].g.visible) for (const p of L.people) {
      const [a, q] = toPolar(p.g.position.x, p.g.position.z);
      O.push({ s: a * MID, r: q, wide: 0.26, v: L.v, lot: L });
    }
    for (const L of this.lots) this.go(L, dt, at, eye);
    for (const L of this.lots) if (L.broom && L.people[0].g.visible) this.sweep(L, dt);
    for (const p of this.people) if (p.g.visible) p.update(dt, eye);
    for (const L of this.lots) this.follow(L, dt);
  }

  go(L, dt, at, eye) {
    const r = this.r, away = Math.abs(L.s - at), lead = L.people[0];
    const show = (v) => {
      for (const p of L.people) p.g.visible = v && !!p.bones;
      if (L.load) L.load.visible = v && !!lead.bones && !!L.people[1].bones;
    };
    if (L.kind === 'doze') {
      show(!!L.at && away < FAR);
      if (L.bench) L.bench.visible = away < FAR;
      return;
    }
    if (!L.placed) {
      this.arrive(L, clamp(at, FROM(), TO()), true);
      L.placed = true;
    } else if (away > (this.behind(L.s - at) ? BEHIND : FAR)) {
      // Gone. Somebody else can come along presently, and it might as well be them.
      show(false);
      L.away -= dt;
      if (L.away < 0) {
        L.away = L.kind === 'late' ? 8 + r() * 22 : r() * 5;
        this.arrive(L, clamp(at, FROM(), TO()), false);
        if (Math.abs(L.s - at) > FAR) return;
        L.puff = false;
      } else return;
    }
    show(true);
    if (!lead.bones) return;
    L.next -= dt;

    if (L.state === 'go') {
      if (L.kind === 'late') {
        // As fast as possible, with a pause now and then to see how late that makes it.
        if (L.next < 0) {
          L.puff = !L.puff;
          L.next = L.puff ? 3.4 : 9 + r() * 9;
        }
        L.want = L.puff ? 1.25 : L.pace;
        lead.doing = L.puff ? WATCH : lead.bones.hat && LOOKS[lead.id].hat ? HAT : null;
      } else if (L.kind === 'sweep') {
        if (L.next < 0) {
          L.rest = !L.rest;
          L.next = L.rest ? 6 + r() * 9 : 14 + r() * 20;
          if (!L.rest && r() < 0.4) L.dir *= -1;
          this.pick(L);
        }
        L.want = L.rest ? 0 : L.pace;
      } else if (L.next < 0 && (L.kind === 'pair' || L.kind === 'walk' || L.kind === 'lean')) {
        // It's a very good view. Is there a bit of rail going?
        const s = L.s + L.dir * (1.5 + r() * 3), w = L.kind === 'pair' ? 0.55 : 0;
        let ok = L.side === 0 && s > FROM() && s < TO() && railed(s - w) && railed(s + w);
        for (const d of [-w, 0, w]) ok &&= this.ground.free(...this.xz(s + d, RAIL));
        for (let q = RI + 0.8; ok && q < L.r + 0.4; q += 0.4) ok = [-w, 0, w, -L.dir * (w + 0.9)].every((d) => this.open(s + d, q));
        ok &&= !this.others.some((o) => o.lot !== L && Math.abs(o.s - s) < 1.1 + w && o.r < RI + 2);
        if (ok) {
          L.state = 'over';
          L.spot = s;
        }
        L.next = ok ? 0 : 1;
      }
      if (L.s < FROM() && L.dir < 0 || L.s > TO() && L.dir > 0) {
        L.dir *= -1;
        this.pick(L);
      }
      this.steer(L, dt);
    } else if (L.state === 'over') {
      const ds = L.spot - L.s;
      L.v = near(L.v, 0.95, dt * 3);
      if (Math.abs(ds) > 0.15) L.s += Math.sign(ds) * Math.min(Math.abs(ds), L.v * dt);
      if (Math.abs(ds) < 0.9) {
        L.r += Math.sign(RAIL - L.r) * Math.min(Math.abs(RAIL - L.r), L.v * dt);
        L.abreast = near(L.abreast, 1, dt * 2);
      }
      if (Math.abs(ds) < 0.2 && Math.abs(L.r - RAIL) < 0.02) {
        L.state = 'lean';
        L.next = (L.kind === 'lean' ? 45 : 16) + r() * 35;
        L.people.forEach((p, i) => (p.pose_ = LEANING[Math.floor(r() * LEANING.length)]));
      }
    } else if (L.state === 'lean') {
      L.v = 0;
      if (L.next < 0) {
        L.state = 'back';
        this.pick(L);
        L.next = 1;
        if (r() < 0.3) L.dir *= -1;
      }
    } else if (L.state === 'back') {
      if (L.next < 0) {
        L.v = near(L.v, 0.9, dt * 3);
        L.r += Math.min(L.v * dt, Math.max(0, L.lane - L.r));
        if (L.r > RI + 2) L.s += L.dir * L.v * dt * 0.7;
        L.abreast = near(L.abreast, 0, dt * 2);
        if (L.lane - L.r < 0.2) {
          L.state = 'go';
          L.next = (L.kind === 'lean' ? 6 : 25) + r() * 40;
        }
      }
    }
    const leaning = L.state === 'lean';
    L.people.forEach((p, i) => {
      const sg = i ? -1 : 1;
      let s = L.s, q = L.r;
      if (L.kind === 'pair') {
        // Side by side going along, and side by side at the rail, which is the other way about.
        s += sg * L.abreast * 0.5 + (i ? -0.14 * L.dir * (1 - L.abreast) : 0);
        q += sg * (1 - L.abreast) * 0.4;
      }
      if (L.kind === 'pipe') {
        s += sg * L.dir * L.gap;
        if (i) q = L.r2 = L.r2 === undefined || Math.abs(L.r2 - L.r) > 2 ? L.r : L.r2 + (L.r - L.r2) * Math.min(1, L.v * dt / L.gap);
      }
      const [x, z] = this.xz(s, q), g = p.g.position, dx = x - g.x, dz = z - g.z, d = Math.hypot(dx, dz);
      if (d > 3) {
        p.stand(x, 0, z, s / MID + L.dir * Math.PI / 2);
        p.skip = 1;
      } else g.set(x, 0, z);
      // Facing where they're going, if they're going anywhere.
      let to = s / MID + L.dir * Math.PI / 2;
      if (L.kind === 'sweep' && L.rest) to += -L.dir * 0.9;
      if (leaning || (L.state === 'back' && L.next > 0)) to = s / MID + Math.PI;
      else if (d < 3 && d / dt > 0.25) to = L.state === 'go' ? to + clamp(wrap(Math.atan2(dx, dz) - to), -0.5, 0.5) : Math.atan2(dx, dz);
      p.yaw += clamp(wrap(to - p.yaw), -dt * 3.2, dt * 3.2);
      if (leaning && Math.abs(wrap(to - p.yaw)) < 0.25) p.doing = p.pose_;
      else if (L.kind === 'pair' || L.kind === 'walk' || L.kind === 'lean') p.doing = null;
    });

    if (L.kind === 'pair') {
      // Taking it in turns, which is more than some do.
      L.turn -= dt;
      if (L.turn < 0) {
        L.quiet = !L.quiet && r() < 0.35;
        L.talker = 1 - L.talker;
        L.turn = L.quiet ? 1.5 + r() * 3 : 2.5 + r() * 5;
      }
      L.people.forEach((p, i) => {
        const o = L.people[1 - i];
        p.talk = !L.quiet && L.talker === i && away < 30 ? 1 : 0;
        const look = L.quiet ? 0 : L.talker === i ? Math.sin(this.t * 0.9 + i * 2) > 0.1 : Math.sin(this.t * 0.6 + i) > -0.55;
        p.with = look ? (p.with_ ??= new T.Vector3()).set(o.g.position.x, o.eyeY, o.g.position.z) : null;
        if (!L.quiet && L.talker !== i && r() < dt * 0.25) p.say.nod = 1;
      });
    } else if (leaning) {
      // Straight out over the rail, at whatever's being built.
      for (const p of L.people) p.with = Math.sin(this.t * 0.21 + p.t * 0.01) > -0.5 ? (p.with_ ??= new T.Vector3()).set(p.g.position.x * 0.35, 30 * Math.sin(this.t * 0.13), p.g.position.z * 0.35) : null;
    } else for (const p of L.people) p.with = null;
    // After you.
    if (L.after > 0) for (const p of L.people) if (!p.with || L.after > 0.2) {
      p.with = (p.with_ ??= new T.Vector3()).copy(eye);
      if (!L.nodded) p.greet();
      L.nodded = true;
    }
    if (away > 8) L.nodded = false;
  }

  /** To and fro. The hands are told where the broom is, so it has to go first. */
  sweep(L, dt) {
    const p = L.people[0], k = L.k = near(L.k, L.rest ? 1 : 0, dt * 2.2), t = this.t * 3.1, w = Math.sin(t) * (1 - k);
    // The top of it stays about where it is and the bottom goes to and fro.
    const top = v1.set(-0.10 + 0.06 * k + w * 0.05, 1.27 + 0.03 * k, 0.24 + 0.09 * k), foot = v2.set(0.14 * (1 - k) + w * 0.32, 0.012 + Math.max(0, Math.cos(t)) * 0.05 * (1 - k), 0.70 - 0.26 * k - w * w * 0.08);
    L.broom.position.copy(foot);
    v3.subVectors(top, foot).normalize();
    L.broom.quaternion.setFromUnitVectors(Y, v3);
    // A hand goes round it, so the wrist's a palm's length short.
    [1.09 + 0.17 * k, 1.36].forEach((far, i) => {
      const g = L.grips[i];
      g.at.copy(foot).addScaledVector(v3, far).addScaledVector(g.dir, -0.078).addScaledVector(g.palm, -0.030);
    });
    p.doing.bow = 0.14 - 0.12 * k;
  }

  /** Things that go where people's hands have got to. */
  follow(L, dt) {
    const lead = L.people[0];
    if (!lead.g.visible) return;
    if (L.wheel) L.wheel.rotation.x += L.v * dt / 0.19;
    if (L.load && L.people[1].g.visible) {
      const ladder = L.how === LADDER, end = (p, out) => {
        const A = p.at, h = ladder ? out.set(A.handR.x - 0.035, A.hips.y - 0.10, 0.03) : out.set(A.shoulderR.x - 0.035, A.shoulderR.y + 0.115, 0.02);
        h.y += p.bones.hips.position.y - p.bones.hips.userData.rest.y;
        return p.g.localToWorld(h);
      };
      for (const p of L.people) p.g.updateMatrixWorld();
      const a = end(lead, v1), b = end(L.people[1], v2);
      L.load.parent.worldToLocal(a);
      L.load.parent.worldToLocal(b);
      L.load.position.copy(a).add(b).multiplyScalar(0.5);
      L.load.quaternion.setFromUnitVectors(v3.set(0, 0, 1), a.sub(b).normalize());
    }
  }
}
