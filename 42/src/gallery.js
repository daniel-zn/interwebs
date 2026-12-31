// The gallery: a curve of deck with a drop on one side and shops on the other. Each shop is built in
// its own frame (+x along the deck, +z into the shop), and each pulpit carries the machine for a job.
import * as T from '../vendor/three.js';
import { NOISE } from './glsl.js';
import { MATS, lit, rng } from './gfx.js';
import { C, Kit } from './kit.js';
import { END, HALL, PLACES, PULPIT, RI, RO, SHOP, noise, out, place, polar } from './layout.js';
import { makeMoon } from './planet.js';
import { scan, shapes } from './scans.js';
import { SIGNS } from './script.js';
import { oddsShop } from './odds.js';
import { SKIN } from './skins.js';
import { DYES, HEIGHTS, MOONS, SHELLS } from './state.js';
import { THINGS, things } from './things.js';

const MID = (RI + RO) / 2;
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** The strip between two radii and two angles, lying flat, with its texture following the curve. */
function strip(r0, r1, a, b, y, { step = 0.012, uv = 0.25, color = 0xffffff, down = false } = {}) {
  const n = Math.max(1, Math.ceil((b - a) / step)), pos = [], nor = [], uvs = [], idx = [], col = [], am = [], c = new T.Color(color);
  for (let i = 0; i <= n; i++) {
    const t = a + (b - a) * i / n;
    for (const r of [r0, r1]) {
      pos.push(...polar(t, r, y));
      nor.push(0, down ? -1 : 1, 0);
      uvs.push(r * uv, t * MID * uv);
      col.push(c.r, c.g, c.b);
      am.push(0.62, 0, 0);
    }
    if (i < n) {
      const k = i * 2;
      idx.push(...(down ? [k, k + 2, k + 1, k + 1, k + 2, k + 3] : [k, k + 1, k + 2, k + 1, k + 3, k + 2]));
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  g.setAttribute('aMat', new T.Float32BufferAttribute(am, 3));
  g.setIndex(idx);
  return g;
}

// ---------------------------------------------------------------- furniture

const lampOver = (k, x, y, z, drop = 1.2) => {
  k.cyl(0.015, drop, x, y, z, C.black, { seg: 5 });
  k.turn([[0.03, 0.34], [0.05, 0.3], [0.08, 0.22], [0.34, 0.02], [0.36, 0]], x, y - 0.28, z, C.dkmint, { rough: 0.3, seg: 28 });
  k.turn([[0.36, 0], [0.33, 0.02], [0.06, 0.2], [0.02, 0.21]], x, y - 0.28, z, C.white, { rough: 0.4, seg: 28, dark: 0.35, skin: 1 });
  k.ball(0.055, x, y - 0.21, z, 0xffdcb0, { glow: 26, seg: 14, socket: true });
};
const crate = (k, x, z, w = 0.9, h = 0.7, turn = 0, color = C.wood) => k.at(x, 0, z, turn, () => {
  k.box(w - 0.06, h - 0.04, w * 0.8 - 0.06, 0, 0.02, 0, color, { rough: 0.85, shade: 0.3 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(0.09, h, 0.09, sx * (w / 2 - 0.05), 0, sz * (w * 0.4 - 0.05), color, { rough: 0.8, dark: 0.75 });
  for (const y of [0.06, h - 0.14]) k.box(w, 0.1, w * 0.8, 0, y, 0, color, { rough: 0.8, dark: 0.85, bevel: 0.015 });
});
const barrel = (k, x, z, r = 0.34, h = 0.95, color = C.red) => {
  k.turn([[0, 0], [r * 0.86, 0], [r * 0.9, 0.03], [r, h * 0.3], [r, h * 0.7], [r * 0.9, h - 0.03], [r * 0.86, h], [0, h]], x, 0, z, color, { rough: 0.45, metal: 0.3, shade: 0.35 });
  for (const y of [0.3, 0.7]) k.ring(r * 1.005, 0.018, x, h * y, z, C.iron, { rx: Math.PI / 2, metal: 0.7, rough: 0.4, seg: 24, sides: 6 });
};
const bench = (k, x, z, w, d, turn = 0, h = 0.92, top = C.wood) => k.at(x, 0, z, turn, () => {
  k.box(w, 0.09, d, 0, h - 0.09, 0, top, { rough: 0.55 });
  k.box(w - 0.2, 0.14, d - 0.16, 0, h - 0.23, 0, C.dkwood, { rough: 0.7 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(0.11, h - 0.09, 0.11, sx * (w / 2 - 0.12), 0, sz * (d / 2 - 0.12), C.dkwood, { rough: 0.7, shade: 0.4 });
  k.box(w - 0.24, 0.04, d - 0.2, 0, 0.22, 0, C.dkwood, { rough: 0.8 });
});
const shelves = (k, x, z, w, h, n, turn = 0, d = 0.45) => k.at(x, 0, z, turn, () => {
  for (const s of [-1, 1]) k.box(0.07, h, d, s * w / 2, 0, 0, C.dkwood, { rough: 0.7, shade: 0.3 });
  for (let i = 0; i <= n; i++) k.box(w, 0.05, d, 0, 0.12 + (h - 0.2) * i / n, 0, C.wood, { rough: 0.65 });
  k.box(w, h, 0.03, 0, 0, d / 2, C.dkwood, { rough: 0.9, dark: 0.7 });
});
const jar = (k, x, y, z, color, s = 1, glow = 0) => {
  k.cyl(0.075 * s, 0.17 * s, x, y, z, color, { seg: 12, rough: 0.12, glow });
  k.cyl(0.085 * s, 0.03 * s, x, y + 0.17 * s, z, C.brass, { seg: 12, rough: 0.3, metal: 0.9 });
};
const gauge = (k, x, y, z, r, o = {}) => {
  k.at(x, y, z, o.turn ?? 0, () => {
    k.cyl(r, 0.07, 0, 0, 0, C.brass, { lie: 'z', rough: 0.3, metal: 0.95, seg: 28 });
    k.cyl(r * 0.86, 0.075, 0, 0, 0.004, C.white, { lie: 'z', rough: 0.4, glow: 0.12, seg: 28 });
    for (let i = 0; i < 9; i++) {
      const a = -2.2 + i * 0.55;
      k.box(0.008, r * 0.16, 0.006, Math.sin(a) * r * 0.7, Math.cos(a) * r * 0.7 - r * 0.08, 0.043, C.black, { bevel: 0 });
    }
    if (o.needle !== false) k.box(0.012, r * 0.62, 0.008, 0, 0, 0.046, C.red, { rz: 0, bevel: 0 });
  });
};
const bucket = (k, x, z, color = C.steel) => k.turn([[0, 0.01], [0.13, 0.01], [0.17, 0.3], [0.18, 0.3], [0.14, 0], [0, 0]], x, 0, z, color, { rough: 0.35, metal: 0.7, seg: 18 });
/** A pot with some earth in it. What's in the earth is scanned, and turns up when the scans do. */
const plant = (k, list, x, y, z, s, hue, seed = 1) => {
  k.turn([[0, 0], [0.13, 0], [0.18, 0.26], [0.2, 0.26], [0.2, 0.3], [0.17, 0.3], [0.16, 0.25]].map(([a, b]) => [a * s, b * s]), x, y, z, 0x84604a, { rough: 0.9, seg: 28, skin: SKIN.concrete });
  k.cyl(0.165 * s, 0.01, x, y + 0.25 * s, z, 0x1d150f, { rough: 1, seg: 20, skin: SKIN.concrete });
  list.push({ x, y: y + 0.25 * s, z, s, hue, seed });
};
/** Every plant in `list`, as one lot of each sort. `hue` is what it's been talked into being, or nothing if it's happy green. */
function greenery(root, list) {
  const m = new T.MeshStandardMaterial({ map: scan('land-herbs-c', { flat: [60, 70, 40, 0], srgb: true, wrap: false }), roughness: 0.62, metalness: 0, alphaTest: 0.42, side: T.DoubleSide });
  m.onBeforeCompile = (q) => (q.fragmentShader = q.fragmentShader.replace('#include <color_fragment>', `
    #ifdef USE_COLOR
      if (vColor.r >= 0.) diffuseColor.rgb = vColor.rgb * pow(dot(diffuseColor.rgb, vec3(.3, .6, .1)), .82) * .85;
    #endif`));
  shapes('land-herbs.bin').then((all) => {
    const lots = {};
    for (const q of list) {
      const r = rng(q.seed * 77), tall = q.s > 1.3 || q.seed % 3 === 0;
      for (const [sort, n, size] of tall ? [['fern', 2, 0.92], ['fern2', 2, 1.2]] : q.seed % 3 === 1 ? [['fern2', 3, 1.25], ['rosette', 1, 1.2]] : [['celandine', 3, 1.7], ['rosette', 2, 1.3], ['flower', 2, 1.5]]) {
        for (let i = 0; i < n; i++) {
          const a = r() * 6.283, far = (i ? 0.07 : 0.01) * q.s;
          (lots[sort] ??= []).push({ p: new T.Vector3(q.x + Math.cos(a) * far, q.y, q.z + Math.sin(a) * far), a: r() * 6.283, tip: (r() - 0.5) * 0.4, s: q.s * size * (0.72 + r() * 0.4), hue: q.hue && q.hue[Math.floor(r() * q.hue.length)] });
        }
      }
    }
    const M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), S = new T.Vector3(), c = new T.Color();
    for (const [sort, at] of Object.entries(lots)) {
      const s = all[sort], g = new T.BufferGeometry();
      for (const [k, n] of [['position', 3], ['normal', 3], ['uv', 2]]) g.setAttribute(k, new T.BufferAttribute(s[k], n));
      g.setIndex(new T.BufferAttribute(s.index, 1));
      const mesh = new T.InstancedMesh(g, m, at.length);
      at.forEach((q, i) => {
        mesh.setMatrixAt(i, M.compose(q.p, Q.setFromEuler(E.set(q.tip, q.a, q.tip * 0.6)), S.setScalar(q.s)));
        if (q.hue) c.set(q.hue).multiplyScalar(1 / (c.r * 0.3 + c.g * 0.6 + c.b * 0.1));
        else c.setRGB(-1, -1, -1);
        mesh.setColorAt(i, c);
      });
      mesh.castShadow = mesh.receiveShadow = true;
      root.add(mesh);
    }
  }).catch((e) => console.warn(`no plants today: ${e.message}`));
}

/** A model landscape on a round base, in one of the three patterns. */
function maquette(style) {
  const n = 56, pos = [], col = [], idx = [], c = new T.Color(), h = (x, y) => {
    const r = Math.hypot(x, y), edge = Math.max(0, 1 - r ** 3);
    if (style === 0) return (noise(x * 2.2 + 5, y * 2.2) * 0.30 + noise(x * 5 + 9, y * 5) * 0.06) * edge;
    const f = style === 1 ? 2.3 : 3.9;
    let s = 0, a = 0.6, w = 1, q = f;
    for (let i = 0; i < 5; i++) {
      let v = 1 - Math.abs(noise(x * q + 20 + i * 7, y * q + 3) * 2 - 1);
      v = v * v * w;
      w = Math.min(1, v * 1.7);
      s += v * a;
      a *= 0.5;
      q *= 2.1;
    }
    if (style === 2) s = (Math.floor(s * 7) + Math.min(1, ((s * 7) % 1) * 3)) / 7 * 1.15;
    return s * 0.62 * edge;
  };
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    let x = i / n * 2 - 1, y = j / n * 2 - 1;
    const m = Math.max(Math.abs(x), Math.abs(y)), l = Math.hypot(x, y) || 1;
    x *= m / l;
    y *= m / l;
    const v = h(x, y), e = 0.02, st = Math.hypot(h(x + e, y) - v, h(x, y + e) - v) / e;
    c.set(v > 0.44 && style ? 0xe8edf0 : st > 0.9 ? 0x75685c : v > 0.2 ? 0x8d7f66 : 0x7c8a58);
    pos.push(x, v, y);
    col.push(c.r, c.g, c.b);
    if (i < n && j < n) {
      const p = j * (n + 1) + i;
      idx.push(p, p + n + 1, p + 1, p + 1, p + n + 1, p + n + 2);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
  g.setAttribute('aMat', new T.Float32BufferAttribute(Array.from({ length: pos.length }, (_, i) => (i % 3 ? 0 : 0.9)), 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return new T.Mesh(g, MATS.plain);
}

/** Things to read on the shop fronts: [degrees, words, width, height, colour]. */
const WALL_SIGNS = [
  [29.2, 'DAYS SINCE LAST\nINCIDENT:  3', 2.3, 0.9, '#24502c'],
  [-23.8, 'DANGER: UNFINISHED HORIZON', 2.8, 0.5, '#7d2b1c'],
  [-12.1, 'IF YOU CAN READ THIS\nYOU ARE INDOORS', 2.4, 0.8, '#1c4a66'],
  [-4.5, 'RUNNING IS PERMITTED\nBUT WHERE', 2.4, 0.8, '#22333a'],
  [7.2, 'BEWARE OF THE\nWET CEMENT AGE', 2.2, 0.8, '#7d2b1c'],
  [18.7, 'SHHH', 1.2, 0.5, '#1a2340'],
  [22.5, 'MIND THE GAP\n(ALL OF IT)', 2, 0.8, '#7d2b1c'],
];

/** A works drawing for each shop, pinned up where the staff can ignore it. `g` is 300 by 210. */
const PLANS = {
  shaping: ['HANDS, CORRECT USE OF', (g, L) => {
    for (const [x, d, t] of [[70, -1, 'UP'], [170, 1, 'DOWN']]) {
      L.oval(x, 96, 20, 26);
      for (let i = 0; i < 4; i++) L.line([[x - 15 + i * 10, 96 - d * 22], [x - 17 + i * 11, 96 - d * 50]]);
      L.line([[x + 20, 92], [x + 34, 76]]);
      L.line([[x, 150], [x, 150 + d * 18]]);
      g.fillText(t, x - 12, 190);
    }
    g.fillText('NOT', 236, 92);
    g.fillText('SIDEWAYS', 222, 108);
  }],
  moving: ['ANIMAL, PARTS OF', (g, L) => {
    L.oval(140, 104, 52, 26);
    for (const x of [104, 122, 160, 178]) L.line([[x, 124], [x - 3, 168]]);
    L.line([[184, 90], [212, 62], [232, 66], [226, 78], [206, 82], [190, 108]]);
    L.line([[90, 98], [70, 86], [62, 96]]);
    L.call(214, 62, 226, 44, 'FRONT');
    L.call(66, 90, 20, 62, 'NOT FRONT');
    L.call(104, 150, 24, 186, 'LEGS (SEE LEGS)');
  }],
  middles: ['MIDDLES, SECTION OF', (g, L) => {
    for (const [r, a] of [[78, 1], [70, 1], [46, 1], [20, 1]]) L.arc(112, 118, r, a);
    for (const [x, y, t] of [[118, 48, 'OUTSIDE (OUTSIDE)'], [150, 88, 'SOFT BIT'], [128, 118, 'MIDDLE']]) L.call(x, y, 205, y, t);
    g.fillText('SERVE HOT', 205, 178);
  }],
  heights: ['A HILL, HOW TO', (g, L) => {
    L.line([[20, 172], [60, 160], [92, 96], [112, 118], [146, 52], [176, 128], [204, 112], [236, 164], [284, 172]]);
    L.call(146, 52, 190, 52, 'TOP (GOES ON LAST)');
    L.call(60, 160, 70, 190, 'START HERE');
    L.line([[14, 52], [14, 172]]);
    L.line([[8, 52], [20, 52]]);
    L.line([[8, 172], [20, 172]]);
  }],
  seas: ['SEA, GENERAL ARRANGEMENT', (g, L) => {
    L.line([[14, 84], [40, 92], [70, 160], [190, 176], [250, 104], [286, 90]]);
    for (const y of [96, 112, 128]) L.wave(50 + (y - 96) * 0.4, 244 - (y - 96) * 0.7, y);
    L.call(140, 96, 150, 62, 'WET SIDE UP');
    L.call(130, 168, 120, 194, 'PLUG (DO NOT)');
  }],
  air: ['WIND, WHERE IT GOES', (g, L) => {
    for (const [y, d] of [[70, 1], [100, -1], [130, 1], [160, -1]]) {
      L.wave(40, 220, y);
      const x = d > 0 ? 224 : 36;
      L.line([[x - d * 9, y - 7], [x, y], [x - d * 9, y + 7]]);
    }
    g.fillText('IT', 236, 74);
    g.fillText('ALSO IT', 236, 104);
    g.fillText('CLOUD GOES HERE', 60, 192);
  }],
  growing: ['SEED, INSTRUCTIONS TO', (g, L) => {
    L.line([[20, 130], [280, 130]]);
    L.oval(104, 154, 13, 18);
    L.line([[104, 136], [100, 110], [106, 84], [102, 60]]);
    for (const [y, d] of [[104, 1], [88, -1], [70, 1]]) L.oval(103 + d * 15, y, 14, 6);
    L.line([[104, 172], [96, 186]]);
    L.line([[104, 172], [114, 188]]);
    L.call(103, 62, 160, 62, 'THIS WAY');
    L.call(112, 180, 160, 180, 'ALSO THIS WAY');
  }],
  moons: ['MOON, HANGING OF', (g, L) => {
    for (let i = 0; i < 5; i++) {
      const x = 42 + i * 50;
      L.arc(x, 100, 18, 1);
      g.save();
      g.beginPath();
      g.arc(x, 100, 18, 0, 7);
      g.clip();
      g.globalAlpha = 0.7;
      g.fillRect(x - 18 + i * 9, 80, 40, 40);
      g.restore();
    }
    g.fillText('SAME MOON THROUGHOUT.', 30, 150);
    g.fillText('STAFF KEEP ASKING.', 30, 172);
  }],
  gravity: ['DOWN, PROPOSED DIRECTION OF', (g, L) => {
    L.arc(150, 260, 96, 1);
    L.line([[60, 60], [104, 60], [104, 86], [60, 86], [60, 60]]);
    for (const x of [82, 150, 218]) {
      L.line([[x, 96], [x, 142]]);
      L.line([[x - 7, 133], [x, 142], [x + 7, 133]]);
    }
    g.fillText('PIANO', 63, 77);
    g.fillText('US, IF CARELESS', 172, 84);
    L.oval(150, 76, 8, 12);
  }],
};

export class Gallery {
  constructor(scene, ground, sheet) {
    this.scene = scene;
    this.ground = ground;
    this.sheet = sheet;
    this.root = new T.Group();
    scene.add(this.root);
    this.lamps = []; // where light comes from: { p, c, w }
    this.movers = []; // things with a mind of their own: (dt, t) => {}
    this.spots = {}; // places things happen: id -> world position
    this.machines = {};
    this.deck();
    this.facade();
    things(this.root, this.ground);
    for (const p of PLACES) {
      const k = new Kit();
      k.at(...polar(p.th, RO, 0), p.th, () => this[p.kind](k, p));
      const g = k.build();
      this.root.add(g);
      p.group = g;
    }
    this.furniture();
  }

  /** A group standing in a place's own frame. */
  frame(p, u = 0, y = 0, v = 0) {
    const g = new T.Group();
    const [x, z] = out(p.th, u, v);
    g.position.set(x, y, z);
    g.rotation.y = p.th;
    this.root.add(g);
    return g;
  }

  spot(id, p, u, y, v) {
    const [x, z] = out(p.th, u, v);
    this.spots[id] = new T.Vector3(x, y, z);
  }

  lamp(p, u, y, v, w = 1, c = 0xffd0a0) {
    const [x, z] = out(p.th, u, v);
    this.lamps.push({ p: new T.Vector3(x, y, z), w, c: new T.Color(c) });
  }

  deck() {
    const add = (g, mat, cast = false) => {
      const m = new T.Mesh(g, MATS[mat]);
      m.receiveShadow = true;
      m.castShadow = cast;
      this.root.add(m);
    };
    add(strip(RI, RO + 0.3, -END, END, 0, { uv: 0.25 }), 'planks', true);
    add(strip(RI - 0.35, RI + 0.55, -END, END, 0.015, { uv: 0.4, color: 0x8a9096 }), 'plates');
    // The yellow line.
    add(strip(RO - 5.3, RO - 5.12, -END, END, 0.012, { color: C.yellow }), 'plain');
    add(strip(RI - 0.35, RO + 14, -END - 0.01, END + 0.01, -0.5, { uv: 0.1, color: 0x59635f, down: true }), 'plates');
    const k = new Kit();
    const arc = (r, y, t, color, o = {}, from = -END, to = END) => k.pipe(Array.from({ length: Math.max(2, Math.ceil((to - from) / 0.02)) + 1 }, (_, i, a) => polar(from + (to - from) * i / Math.max(2, Math.ceil((to - from) / 0.02)), r, y)), t, color, { along: Math.max(6, Math.ceil((to - from) / 0.008)), seg: 6, ...o });
    for (const [r, y] of [[RI - 0.3, -0.35], [RI - 0.3, -3.2], [RO + 6, -3.2]]) arc(r, y, 0.34, C.mint, { rough: 0.5, metal: 0.3, dark: 0.75 });
    for (let t = -END; t <= END; t += 0.012) {
      k.bar(polar(t, RI - 0.3, -0.5), polar(t + 0.006, RI - 0.3, -3.1), 0.16, C.mint, { square: true, dark: 0.7 });
      k.bar(polar(t + 0.012, RI - 0.3, -0.5), polar(t + 0.006, RI - 0.3, -3.1), 0.16, C.mint, { square: true, dark: 0.7 });
    }
    for (let t = -END; t <= END; t += 0.0436) {
      k.bar(polar(t, RI, -3), polar(t, HALL.back - 40, -70), 1.1, C.mint, { square: true, dark: 0.55, metal: 0.3 });
      k.bar(polar(t, RI, -0.6), polar(t, RO + 14, -0.6), 0.5, C.mint, { square: true, dark: 0.6 });
    }
    // The rail, with a gap for each pulpit.
    const gaps = PLACES.filter((p) => ['shop', 'launch', 'dock'].includes(p.kind)).map((p) => [p.th - PULPIT.w / 2 / RI, p.th + PULPIT.w / 2 / RI]);
    let from = -END;
    for (const [a, b] of [...gaps, [END, END]]) {
      if (a > from) {
        for (const [y, t, c] of [[1.1, 0.045, C.brass], [0.75, 0.022, C.mint], [0.42, 0.022, C.mint]]) arc(RI + 0.12, y, t, c, { metal: c === C.brass ? 0.95 : 0.3, rough: 0.35 }, from, a);
        const n = Math.max(1, Math.round((a - from) * RI / 2.1));
        for (let i = 0; i <= n; i++) {
          const t = from + (a - from) * i / n, [x, , z] = polar(t, RI + 0.12);
          k.cyl(0.04, 1.08, x, 0, z, C.dkmint, { seg: 8, rough: 0.4, metal: 0.3 });
          k.cyl(0.085, 0.05, x, 0, z, C.dkmint, { seg: 8, rough: 0.4, metal: 0.3 });
          k.ball(0.055, x, 1.12, z, C.brass, { seg: 8, metal: 0.95, rough: 0.3 });
        }
      }
      from = b;
    }
    // Lamp standards along the rail.
    for (let i = 0; i < 51; i++) {
      const t = (-37.6 + i * 1.5) * Math.PI / 180;
      if (gaps.some(([a, b]) => t > a - 0.004 && t < b + 0.004) || t > END) continue;
      const [x, , z] = polar(t, RI + 0.55);
      k.at(x, 0, z, t, () => {
        k.turn([[0, 0], [0.2, 0], [0.2, 0.1], [0.12, 0.2], [0.09, 0.8], [0.055, 1], [0.045, 3.5], [0.07, 3.55], [0, 3.6]], 0, 0, 0, C.dkmint, { rough: 0.4, metal: 0.35, seg: 14 });
        k.bar([0, 3.45, 0], [0, 3.75, 0.9], 0.03, C.dkmint, { metal: 0.4 });
        k.turn([[0.03, 0.26], [0.1, 0.2], [0.34, 0.03], [0.36, 0]], 0, 3.48, 0.95, C.dkmint, { rough: 0.35, seg: 22 });
        k.turn([[0.36, 0], [0.32, 0.03], [0.05, 0.18], [0.02, 0.19]], 0, 3.48, 0.95, C.white, { rough: 0.4, seg: 22, dark: 0.35, skin: 1 });
        k.ball(0.06, 0, 3.54, 0.95, 0xffdcb0, { glow: 24, seg: 12, socket: true });
      });
      const [lx, , lz] = polar(t, RI + 1.5);
      this.lamps.push({ p: new T.Vector3(lx, 3.2, lz), w: 0.8, c: new T.Color(0xffd0a0) });
      this.ground.block(t, 0, RI + 0.55 - RO, 0.14);
    }
    this.root.add(k.build());
  }

  facade() {
    const shut = PLACES.filter((p) => p.kind === 'shop' || p.kind === 'room').map((p) => [p.th - SHOP.w / 2 / RO, p.th + SHOP.w / 2 / RO]);
    const r = rng(12);
    // Where something is up against the wall already, so nothing else should be.
    const busy = [];
    const keep = (th, lo, hi) => busy.push([th + lo / RO, th + hi / RO]);
    for (const [id, lo, hi] of [['returns', -2.7, 2.7], ['buns', -2, 2.4], ['museum', -1.6, 1.6], ['accounts', -3.6, 2], ['portraits', -4.7, 4.7], ['lost', -2.4, 2.4]]) keep(place(id).th, lo, hi);
    for (const [deg, , w] of WALL_SIGNS) keep(deg * Math.PI / 180, -w / 2 - 0.2, w / 2 + 0.2);
    for (const [th] of THINGS.box) keep(th, -0.6, 0.6);
    for (const [th] of THINGS.alarm) keep(th, -0.2, 0.2);
    const free = (a, b) => !busy.some(([lo, hi]) => b > lo && a < hi);
    let k = new Kit(), from = -END;
    const wall = (a, b) => {
      const n = Math.max(1, Math.round((b - a) * RO / 5.5)), w = (b - a) * RO / n;
      for (let i = 0; i < n; i++) {
        const t = a + (b - a) * (i + 0.5) / n;
        k.at(...polar(t, RO), t, () => {
          k.box(w + 0.02, 0.32, 0.5, 0, 0, 0.18, C.dkmint, { mat: 'tiles', uv: 0.6, rough: 0.3 });
          k.box(w + 0.02, 1.15, 0.4, 0, 0.3, 0.2, 0x2c5546, { mat: 'tiles', uv: 0.6, rough: 0.22, bevel: 0 });
          k.box(w + 0.02, 0.1, 0.46, 0, 1.45, 0.18, C.brass, { rough: 0.3, metal: 0.9 });
          k.box(w + 0.02, 3.05, 0.4, 0, 1.55, 0.2, C.cream, { mat: 'tiles', uv: 0.6, rough: 0.25, bevel: 0 });
          k.box(w + 0.02, 0.5, 0.7, 0, 4.6, 0.1, C.dkmint, { rough: 0.45 });
          const e = t - w / 2 / RO;
          if (free(e - 0.2 / RO, e + 0.2 / RO)) k.box(0.34, 4.6, 0.62, -w / 2, 0, 0.12, C.dkmint, { rough: 0.42, metal: 0.2 });
          if (r() < 0.5 && free(t - (w / 2 + 0.2) / RO, t + (w / 2 + 0.2) / RO)) {
            const x = r() * 2 - 1;
            k.pipe([[x, 4.6, -0.18], [x, 1.9, -0.18], [x + 0.3, 1.7, -0.18], [w / 2 - 0.3, 1.7, -0.18]], 0.05, C.copper, { metal: 0.85, rough: 0.35 });
          }
        });
      }
    };
    const above = (a, b) => {
      const n = Math.max(1, Math.round((b - a) * RO / 8)), w = (b - a) * RO / n;
      for (let i = 0; i < n; i++) {
        const t = a + (b - a) * (i + 0.5) / n;
        k.at(...polar(t, RO), t, () => {
          k.box(w + 0.05, 14, 0.5, 0, 5.1, 0.35, 0xb9ad90, { mat: 'plates', uv: 0.16, rough: 0.5, metal: 0.25, bevel: 0 });
          // The canopy: iron and glass, tipped to drip on nobody.
          k.bar([-w / 2, 6.9, -0.1], [-w / 2, 5.75, -4.6], 0.09, C.dkmint, { square: true, metal: 0.3 });
          k.bar([-w / 2, 5.1, 0], [-w / 2, 6.0, -3.6], 0.05, C.dkmint, { metal: 0.3 });
          k.bar([-w / 2, 5.75, -4.6], [w / 2, 5.75, -4.6], 0.12, C.dkmint, { square: true, metal: 0.3 });
          k.box(w, 0.02, 4.62, 0, 6.3, -2.35, 0xa8d6cc, { mat: 'glass', rx: -0.25, rough: 0.1, bevel: 0 });
          // Upper windows, somebody's still in.
          for (const x of [-w * 0.27, w * 0.27]) for (const y of [8.6, 13]) {
            const on = r() < 0.55;
            k.box(1.9, 2.7, 0.2, x, y, 0.06, C.dkmint, { rough: 0.5 });
            k.box(1.6, 2.4, 0.22, x, y + 0.15, 0.045, on ? 0xffc27a : 0x24343a, { rough: 0.15, metal: on ? 0 : 0.6, glow: on ? 0.9 : 0 });
            for (const q of [-0.4, 0.4]) k.box(0.05, 2.4, 0.06, x + q, y + 0.15, -0.08, C.dkmint);
            for (const q of [0.6, 1.4]) k.box(1.6, 0.05, 0.06, x, y + 0.15 + q, -0.08, C.dkmint);
          }
          k.box(w + 0.1, 0.5, 1.3, 0, 19, 0.1, C.dkmint, { rough: 0.5 });
        });
      }
    };
    [...shut, [END, END]].forEach(([a, b], i) => {
      wall(from, a);
      above(from, i < shut.length ? b : END);
      from = b;
      this.root.add(k.build());
      k = new Kit();
    });
    // Both ends of the deck.
    for (const s of [-1, 1]) {
      k.at(...polar(s * END, MID), s * END, () => {
        k.box(0.5, 5.2, RO - RI + 0.6, s * 0.3, 0, 0, C.cream, { mat: 'tiles', uv: 0.6, rough: 0.25 });
        k.box(0.7, 0.3, RO - RI + 0.8, s * 0.3, 5.2, 0, C.dkmint);
        k.box(0.1, 2.3, 1.3, s * 0.02, 0, 2, C.dkmint, { rough: 0.35 });
        k.ball(0.05, s * -0.07, 1.1, 1.5, C.brass, { metal: 0.9, rough: 0.3 });
      });
    }
    const never = this.sheet.enamel('NO WAY OUT\nTHIS WAY', 300, 130, { bg: '#7d2b1c' });
    const more = this.sheet.enamel('WORKS EXIT\n(LONG)', 300, 130, { bg: '#7d2b1c' });
    for (const [s, uvs] of [[-1, never], [1, more]]) k.at(...polar(s * END, MID), s * END, () => k.panel(1.7, 0.74, s * 0.03, 2.75, 2, 0xffffff, { mat: 'sign', uvs, ry: s * -Math.PI / 2, rough: 0.3 }));
    this.root.add(k.build());
  }

  // ------------------------------------------------------------ shops

  /** Walls, floor, ceiling and the sign. `dim` turns the lamps down. */
  box(k, p, { dim = 1, lampColor = 0xffd0a0, shut = false, wall = C.cream, glowSign = 1 } = {}) {
    const { w, d, h } = SHOP;
    k.box(w + 0.6, 0.12, d + 0.3, 0, -0.11, d / 2, 0xffffff, { mat: 'floor', uv: 0.35, rough: 0.4, bevel: 0 });
    const T1 = { mat: 'tiles', uv: 0.6, rough: 0.25, bevel: 0 };
    for (const s of [-1, 1]) {
      k.box(0.3, h, d, s * (w / 2 + 0.05), 0, d / 2 + 0.1, wall, T1);
      k.box(0.32, 1.2, d, s * (w / 2 + 0.04), 0, d / 2 + 0.1, 0x2c5546, T1);
      k.box(0.34, 0.08, d, s * (w / 2 + 0.03), 1.2, d / 2 + 0.1, C.brass, { metal: 0.9, rough: 0.3 });
      k.box(0.7, 5.1, 0.8, s * (w / 2 - 0.1), 0, 0, C.dkmint, { rough: 0.4, metal: 0.2 });
    }
    k.box(w, h, 0.3, 0, 0, d + 0.1, wall, T1);
    k.box(w, 1.2, 0.32, 0, 0, d + 0.09, 0x2c5546, T1);
    k.box(w, 0.08, 0.34, 0, 1.2, d + 0.08, C.brass, { metal: 0.9, rough: 0.3 });
    k.box(w + 0.6, 0.2, d + 0.4, 0, h, d / 2, 0xa59c86, { rough: 0.9 });
    for (let z = 2; z < d; z += 3.3) k.box(w, 0.34, 0.24, 0, h - 0.34, z, C.dkmint, { rough: 0.5, metal: 0.2 });
    // The lintel, and the name over the door.
    k.box(w + 0.6, 1.5, 0.7, 0, 4.9, 0.05, C.dkmint, { rough: 0.45 });
    const name = SIGNS[p.id];
    const uvs = this.sheet.enamel(name, 760, 118, { bg: '#143b34', fg: '#ffe9bd', scale: 0.7 });
    k.panel(8.4, 1.3, 0, 5.65, -0.33, 0xffffff, { mat: 'sign', uvs, ry: Math.PI, rough: 0.3, glow: 0.45 * glowSign });
    for (const x of [-3, 0, 3]) {
      k.bar([x, 6.5, -0.3], [x, 6.75, -1], 0.025, C.black);
      k.turn([[0.02, 0.16], [0.17, 0], [0.15, 0.01], [0.02, 0.12]], x, 6.62, -1, C.dkmint, { rx: 0.7, seg: 12 });
    }
    for (const x of [-4.6, 0, 4.6]) lampOver(k, x, 4.4, 4.6, 2);
    this.lamp(p, -4.2, 3.9, 4.4, 1.5 * dim, lampColor);
    this.lamp(p, 4.2, 3.9, 4.4, 1.5 * dim, lampColor);
    if (!shut) this.lamp(p, 0, 3.6, 8.5, 1.1 * dim, lampColor);
  }

  /** The platform over the drop. */
  pulpit(k, p) {
    const { w, d } = PULPIT, z0 = RI - RO;
    k.box(w, 0.12, d + 0.4, 0, -0.115, z0 - d / 2 + 0.2, 0x6f7c80, { mat: 'plates', uv: 0.5, rough: 0.62, metal: 0.25, bevel: 0.01 });
    k.bar([0, -0.3, z0 - d], [0, -7, z0 + 1], 0.22, C.mint, { square: true, dark: 0.8 });
    for (const s of [-1, 1]) k.bar([s * w * 0.45, -0.3, z0 - d], [s * w * 0.45, -5, z0], 0.14, C.mint, { square: true, dark: 0.8 });
    const post = (x, z) => {
      k.cyl(0.04, 1.08, x, 0, z, C.dkmint, { seg: 8, rough: 0.4 });
      k.ball(0.055, x, 1.12, z, C.brass, { seg: 8, metal: 0.95, rough: 0.3 });
    };
    const h = w / 2 - 0.1;
    for (const [y, t, c] of [[1.1, 0.045, C.brass], [0.75, 0.022, C.mint], [0.42, 0.022, C.mint]]) {
      const o = { metal: c === C.brass ? 0.95 : 0.3, rough: 0.35 };
      k.bar([-h, y, z0], [-h, y, z0 - d], t, c, o).bar([h, y, z0], [h, y, z0 - d], t, c, o).bar([-h, y, z0 - d], [h, y, z0 - d], t, c, o);
    }
    for (const x of [-h, h]) for (const z of [0, 2, 4, 6]) post(x, z0 - z);
    post(0, z0 - d);
    // Hazard stripes where it leaves the deck.
    for (let i = 0; i < 12; i++) k.box(w / 12, 0.006, 0.28, -w / 2 + (i + 0.5) * w / 12, 0.02, z0 + 0.35, i % 2 ? C.black : C.yellow, { bevel: 0, rough: 0.7 });
    this.lamps.push({ p: new T.Vector3(...polar(p.th, RI - 4.5, 3)), w: 0.7, c: new T.Color(0xffc080) });
    this.ground.block(p.th, 0, z0 - d + 0.85, 1.5, 1.2);
    this.spot(p.id, p, 0, 1.15, z0 - d + 1.15);
  }

  shop(k, p) {
    this.box(k, p, p.id === 'moons' ? { dim: 0.5, lampColor: 0x7fa6ff, wall: 0x5c6a86 } : {});
    this.pulpit(k, p);
    this.fittings(k, p);
    this[p.id](k, p);
  }

  /** What every shop has just inside the door: a works drawing, the tools, and somewhere to wipe your feet. */
  fittings(k, p) {
    const w = SHOP.w / 2 - 0.12, [title, draw] = PLANS[p.id];
    const plan = this.sheet.put(300, 210, (g) => {
      g.fillStyle = '#1d4766';
      g.fillRect(0, 0, 300, 210);
      g.strokeStyle = 'rgba(215,235,240,.13)';
      g.lineWidth = 1;
      for (let i = 1; i < 20; i++) {
        g.beginPath();
        g.moveTo(i * 15, 0);
        g.lineTo(i * 15, 210);
        g.moveTo(0, i * 15);
        g.lineTo(300, i * 15);
        g.stroke();
      }
      g.strokeStyle = g.fillStyle = '#dcebea';
      g.lineWidth = 1.8;
      g.lineJoin = 'round';
      g.strokeRect(5, 5, 290, 200);
      g.font = '17px "Hammersmith One"';
      g.fillText(title, 16, 28, 268);
      g.font = '12px "Hammersmith One"';
      const line = (pts) => {
        g.beginPath();
        pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
        g.stroke();
      };
      draw(g, {
        line,
        arc: (x, y, r) => (g.beginPath(), g.arc(x, y, r, 0, 7), g.stroke()),
        oval: (x, y, a, b) => (g.beginPath(), g.ellipse(x, y, a, b, 0, 0, 7), g.stroke()),
        wave: (a, b, y) => line(Array.from({ length: 41 }, (_, i) => [a + (b - a) * i / 40, y + Math.sin(i * 0.9) * 3.5])),
        call: (x, y, x2, y2, t) => (line([[x, y], [x2 - 3, y2]]), g.fillText(t, x2, y2 + 4, 288 - x2)),
      });
    });
    for (const [x, z, y, tw] of [[w, 2.5, 2.35, 0.02]]) {
      k.box(0.05, 1.66, 2.3, x + 0.03, y - 0.83, z, C.dkwood, { rough: 0.5 });
      k.panel(2.16, 1.51, x - 0.02, y, z, 0xffffff, { mat: 'sign', uvs: plan, ry: -Math.PI / 2, rough: 0.8, rx: 0, rz: tw * 0 });
    }
    // The tool board, with one outline and nothing hanging on it.
    k.box(0.05, 1.5, 2.4, -w - 0.02, 1.6, 2.5, 0x7a5a38, { rough: 0.85 });
    const x = -w + 0.04;
    for (let i = 0; i < 6; i++) {
      const z = 1.6 + i * 0.37, l = 0.42 + ((i * 7) % 5) * 0.09, c = [C.red, C.dkmint, C.wood][i % 3];
      k.ball(0.02, x, 2.86, z, C.brass, { seg: 8, metal: 0.9 });
      if (i === 4) {
        k.box(0.006, l, 0.05, x - 0.03, 2.8 - l, z, 0xe8dcbd, { bevel: 0 }).box(0.006, 0.09, 0.24, x - 0.03, 2.78 - l, z, 0xe8dcbd, { bevel: 0 });
      } else if (i % 3 === 0) k.cyl(0.022, l, x, 2.84 - l, z, c, { rough: 0.5 }).box(0.09, 0.11, 0.27, x, 2.76 - l, z, C.steel, { metal: 0.8, rough: 0.35 });
      else if (i % 3 === 1) k.box(0.03, l, 0.055, x, 2.84 - l, z, C.steel, { metal: 0.85, rough: 0.3 }).ring(0.07, 0.022, x, 2.80 - l, z, C.steel, { ry: Math.PI / 2, metal: 0.85, rough: 0.3, seg: 18 });
      else k.cyl(0.03, 0.2, x, 2.64, z, c, { rough: 0.4 }).cyl(0.012, l, x, 2.64 - l, z, C.steel, { metal: 0.9, rough: 0.25 });
    }
    // Doormat.
    k.box(2.6, 0.03, 1.2, 0, 0.012, 1.35, 0x5a4631, { rough: 1 });
    k.panel(2.1, 0.5, 0, 0.046, 1.35, 0xffffff, { mat: 'sign', uvs: this.sheet.enamel('WIPE BOTH FEET', 260, 62, { bg: '#5a4631', fg: '#cdb98f', border: '#5a4631', scale: 0.6 }), rx: -Math.PI / 2, rz: Math.PI, rough: 1 });
  }

  room(k, p) {
    if (p.id === 'odds') return oddsShop(this, k, p);
    this.box(k, p, { shut: true });
    this.clock(k, p);
  }

  /** The way in: pegs, lockers, a clock, and a shutter with something behind it. */
  clock(k, p) {
    const { w, d } = SHOP, S = this.sheet;
    k.box(3.3, 5, 0.3, -w / 2 + 1.9, 0, 0.3, C.cream, { mat: 'tiles', uv: 0.6, rough: 0.25, bevel: 0 });
    k.box(3.3, 5, 0.3, w / 2 - 1.9, 0, 0.3, C.cream, { mat: 'tiles', uv: 0.6, rough: 0.25, bevel: 0 });
    // Lockers down the left, pegs down the right.
    for (let i = 0; i < 9; i++) {
      const z = 2.2 + i * 1.02;
      k.box(0.62, 2.2, 0.98, -w / 2 + 0.5, 0, z, [0x5d8b78, 0x64927e, 0x567f6f][i % 3], { rough: 0.4, metal: 0.35, shade: 0.2 });
      for (let j = 0; j < 4; j++) k.box(0.02, 0.025, 0.5, -w / 2 + 0.82, 1.75 + j * 0.07, z, C.black, { bevel: 0 });
      k.ball(0.03, -w / 2 + 0.84, 1.1, z + 0.36, C.brass, { metal: 0.9, rough: 0.3 });
    }
    k.box(0.1, 0.2, 8.6, w / 2 - 0.2, 1.75, 6, C.dkwood, { rough: 0.6 });
    const coats = [0x5a3a2c, 0x2f4a52, 0x6b5b34, 0x3d3a4c, 0x7a3b2a];
    for (let i = 0; i < 10; i++) {
      const z = 2.2 + i * 0.85;
      k.bar([w / 2 - 0.24, 1.86, z], [w / 2 - 0.44, 1.92, z], 0.02, C.brass, { metal: 0.9, rough: 0.3 });
      if ([1, 2, 4, 7, 8].includes(i)) {
        k.turn([[0.05, 1.12], [0.17, 1.02], [0.2, 0.5], [0.26, 0], [0.22, 0.02], [0.02, 0.9]], w / 2 - 0.42, 0.72, z, coats[i % 5], { s: [0.75, 1, 1.05], rough: 0.95, seg: 12, shade: 0.3 });
      }
    }
    const hz = 2.2 + 5 * 0.85;
    k.turn([[0, 0.17], [0.1, 0.16], [0.13, 0.05], [0.13, 0.02], [0.23, 0.0], [0.23, 0.015], [0.12, 0.035]], w / 2 - 0.46, 1.86, hz, 0x3b2f2a, { rough: 0.9, seg: 24, rz: 0.22 });
    k.panel(0.36, 0.13, w / 2 - 0.255, 1.72, hz, 0xffffff, { mat: 'sign', uvs: S.enamel('OKE', 130, 46, { bg: '#c0913f', fg: '#22180c', scale: 0.8 }), ry: -Math.PI / 2, rough: 0.3 });
    this.spot('peg', p, w / 2 - 0.5, 1.85, hz);
    // A bench down the middle.
    k.at(0.4, 0, 6.8, 0, () => {
      k.box(0.7, 0.07, 3.6, 0, 0.45, 0, C.wood, { rough: 0.5 });
      for (const z of [-1.5, 1.5]) k.box(0.55, 0.45, 0.1, 0, 0, z, C.dkmint);
    });
    for (const z of [5.6, 5.9]) k.box(0.13, 0.12, 0.3, 0.25, 0.52, z, 0x3a2a1f, { rough: 0.6 });
    this.ground.block(p.th, 0.4, 6.8, 0.8, 3.7);
    this.ground.block(p.th, -w / 2 + 0.5, 6.2, 0.8, 9.6);
    // Noticeboard on the back wall.
    k.box(4.4, 2, 0.08, -2.4, 1.3, d - 0.1, C.dkwood);
    k.box(4.2, 1.8, 0.08, -2.4, 1.4, d - 0.12, 0xa87b4d, { rough: 1 });
    const notes = [
      [['# FOUND', 'One Tuesday,', 'slightly used.', 'Ask for Whinchat.'], 170, 150, -3.9, 2.4, 0.05],
      [['# WORKS CHOIR', 'Basses wanted.', 'Also trebles.', 'Also a choir.'], 190, 160, -2.7, 2.3, -0.06],
      [['# STOP', 'Whoever is feeding', 'the volcano: STOP.', '', '   Mgmt.'], 200, 170, -1.4, 2.42, 0.03],
      [['# ROTA', 'Mon  Siskin', 'Tue  (lost)', 'Wed  Siskin', 'Thu  Siskin', 'Fri  not Siskin'], 170, 200, -3.6, 1.72, -0.04],
      [['# LIFT WITH', '# THE KNEES', 'Plates tectonic', 'weigh the same as', 'a continent. There', 'is a reason.'], 210, 210, -2.2, 1.72, 0.04],
      [['SWAP: 1 desert', 'for anything.'], 170, 90, -0.95, 1.7, -0.05],
    ];
    for (const [lines, pw, ph, x, y, tilt] of notes) {
      const uvs = S.paper(lines, pw, ph, { bg: ['#e8dcbd', '#dfe3d2', '#efe3b0'][Math.round(pw) % 3] });
      k.panel(pw / 230, ph / 230, x, y, d - 0.175, 0xffffff, { mat: 'sign', uvs, ry: Math.PI, rz: tilt, rough: 0.9 });
      k.ball(0.018, x, y + ph / 500, d - 0.19, C.red, { rough: 0.3, seg: 8 });
    }
    this.spot('board', p, -2.4, 1.7, d - 0.3);
    // The lift you came down in, folded shut and gone back up for somebody else.
    k.at(1.2, 0, d - 0.06, Math.PI, () => {
      k.box(2.36, 2.62, 0.06, 0, 0, 0.0, 0x11100f, { mat: 'tiles', uv: 0.9, rough: 0.9, bevel: 0 });
      k.box(0.5, 0.02, 0.05, 0.2, 2.42, 0.05, C.cream, { glow: 1.4, bevel: 0 });
      for (const s of [-1, 1]) k.box(0.2, 2.8, 0.2, s * 1.26, 0, 0.08, C.dkmint, { rough: 0.45, metal: 0.3 });
      k.box(2.76, 0.24, 0.24, 0, 2.6, 0.09, C.dkmint, { rough: 0.45, metal: 0.3 });
      k.box(2.32, 0.05, 0.2, 0, 0, 0.1, C.brass, { metal: 0.9, rough: 0.35 });
      const n = 12, w1 = 2.28 / n;
      for (let i = 0; i <= n; i++) k.bar([-1.14 + i * w1, 0.06, 0.1], [-1.14 + i * w1, 2.58, 0.1], 0.014, C.brass, { metal: 0.55, rough: 0.4 });
      for (let i = 0; i < n; i++) for (let j = 0; j < 6; j++) {
        const x = -1.14 + i * w1, y = 0.08 + j * 0.415, up = (i + j) % 2;
        k.bar([x, y + (up ? 0 : 0.415), 0.125], [x + w1, y + (up ? 0.415 : 0), 0.125], 0.011, C.brass, { metal: 0.55, rough: 0.4 });
      }
      k.box(0.05, 0.34, 0.07, -0.98, 1.0, 0.16, C.brass, { metal: 0.95, rough: 0.2 });
      k.panel(1.9, 0.5, 0, 3.16, 0.08, 0xffffff, { mat: 'sign', uvs: S.enamel('LIFT', 380, 100, { sub: 'TO THE SKY. ALLOW A MINUTE' }), rough: 0.3 });
      k.box(0.16, 0.3, 0.05, -1.62, 1.05, 0.06, C.brass, { metal: 0.95, rough: 0.3 });
      k.ball(0.036, -1.62, 1.2, 0.09, C.cream, { rough: 0.25, seg: 12, glow: 0.5 });
    });
    // The time clock, by the shutter.
    k.box(0.75, 1.3, 0.3, w / 2 - 1.5, 0.95, 0.6, C.dkwood, { rough: 0.45 });
    k.cyl(0.29, 0.06, w / 2 - 1.5, 1.9, 0.77, C.brass, { lie: 'z', metal: 0.95, rough: 0.25, seg: 32 });
    k.cyl(0.26, 0.065, w / 2 - 1.5, 1.9, 0.775, C.white, { lie: 'z', rough: 0.4, glow: 0.35, seg: 32 });
    for (let i = 0; i < 13; i++) {
      const a = i / 13 * 6.283;
      k.box(0.014, 0.045, 0.01, w / 2 - 1.5 + Math.sin(a) * 0.21, 1.9 + Math.cos(a) * 0.21 - 0.022, 0.81, C.black, { bevel: 0 });
    }
    k.box(0.34, 0.09, 0.12, w / 2 - 1.5, 1.22, 0.78, C.brass, { metal: 0.9, rough: 0.3 });
    k.box(0.2, 0.02, 0.14, w / 2 - 1.5, 1.26, 0.8, C.black, { bevel: 0 });
    k.panel(0.9, 0.28, w / 2 - 1.5, 2.5, 0.47, 0xffffff, { mat: 'sign', uvs: S.enamel('YOU ARE LATE', 300, 94, { bg: '#7d2b1c' }), rough: 0.3 });
    this.spot('clock', p, w / 2 - 1.5, 1.6, 0.85);
    const hands = this.frame(p, w / 2 - 1.5, 1.9, 0.812);
    const hk = new Kit();
    hk.box(0.02, 0.13, 0.008, 0, 0, 0, C.black, { bevel: 0 });
    const h1 = hk.build(), h2 = (hk.box(0.012, 0.2, 0.008, 0, 0, 0.004, C.black, { bevel: 0 }), hk.build());
    hands.add(h1, h2);
    this.movers.push((dt, t) => {
      h2.rotation.z = -t * 0.7;
      h1.rotation.z = -t * 0.7 / 13;
    });
    k.panel(3.4, 1.06, -w / 2 + 2, 3.6, 0.47, 0xffffff, { mat: 'sign', uvs: S.enamel('OKE & NIECE\nWORLDWRIGHTS', 420, 132, { bg: '#143b34', fg: '#ffe9bd' }), rough: 0.3 });
    // The shutter.
    const g = this.frame(p, 0, 0, 0.1), sk = new Kit();
    for (let i = 0; i < 25; i++) sk.box(9.7, 0.2, 0.06, 0, i * 0.2, 0, C.mint, { rough: 0.4, metal: 0.45, bevel: 0.03, dark: i % 2 ? 0.8 : 0.9 });
    for (let i = 0; i < 24; i++) sk.box(9.7 / 24, 0.4, 0.08, -4.85 + (i + 0.5) * 9.7 / 24, 0, 0, i % 2 ? C.black : C.yellow, { bevel: 0 });
    const shutter = sk.build();
    g.add(shutter);
    this.shutter = { mesh: shutter, up: 0, target: 0 };
    this.ground.block(p.th, 0, 0.1, 9.8, 0.5, 0, () => this.shutter.up < 0.55);
    this.ground.block(p.th, -w / 2 + 1.9, 0.3, 3.4, 0.5);
    this.ground.block(p.th, w / 2 - 1.9, 0.4, 3.4, 0.7);
    this.movers.push((dt) => {
      const s = this.shutter;
      s.up += Math.sign(s.target - s.up) * Math.min(Math.abs(s.target - s.up), dt / 5.5);
      shutter.position.y = s.up * 5.1;
      shutter.visible = s.up < 0.99;
    });
  }

  middles(k, p) {
    const d = SHOP.d;
    // Spare middles in a rack, one still warm.
    for (let i = 0; i < 4; i++) {
      const x = -5.6 + i * 1.75;
      k.box(1.3, 0.5, 1.3, x, 0, d - 1.3, C.iron, { metal: 0.6, rough: 0.5 });
      k.ball(0.55, x, 0.98, d - 1.3, [0x54585c, 0x6a4a3a, 0xff7a24, 0x45484e][i], { metal: i === 2 ? 0 : 0.8, rough: 0.55, glow: i === 2 ? 2.6 : 0, seg: 24 });
      k.ring(0.6, 0.05, x, 0.9, d - 1.3, C.brass, { rx: Math.PI / 2, metal: 0.9, rough: 0.35 });
    }
    this.lamp(p, -2.1, 1.7, d - 2.4, 1, 0xff6a20);
    k.panel(3.2, 0.7, -3, 3.4, d - 0.07, 0xffffff, { mat: 'sign', uvs: this.sheet.enamel('MIDDLES: SOFT · MEDIUM · WELL DONE', 560, 122, { bg: '#7d2b1c' }), ry: Math.PI, rough: 0.3 });
    // A furnace.
    k.at(5, 0, d - 1.9, 0, () => {
      k.box(3.4, 2.9, 2.4, 0, 0, 0, C.iron, { mat: 'plates', uv: 0.4, metal: 0.6, rough: 0.6 });
      k.cyl(0.75, 0.24, 0, 1.35, -1.2, C.brass, { lie: 'z', metal: 0.8, rough: 0.4, seg: 24 });
      k.cyl(0.55, 0.26, 0, 1.35, -1.21, 0xff8a2c, { lie: 'z', glow: 4, seg: 24 });
      for (let i = -2; i <= 2; i++) k.box(0.06, 1.1, 0.05, i * 0.2, 0.8, -1.37, C.black);
      k.cyl(0.42, 3.6, 0.6, 2.9, 0.2, C.iron, { metal: 0.6, rough: 0.6 });
      gauge(k, -1.1, 2.2, -1.24, 0.24, { turn: Math.PI });
    });
    this.lamp(p, 5, 1.5, d - 4, 1.3, 0xff7a28);
    this.ground.block(p.th, 5, d - 1.9, 3.6, 2.8);
    this.ground.block(p.th, -3, d - 1.3, 7, 1.6);
    bench(k, -6.6, 5, 3.4, 1, Math.PI / 2);
    this.ground.block(p.th, -6.6, 5, 1.2, 3.5);
    k.box(0.5, 0.06, 0.35, -6.6, 0.92, 4.4, C.paper).box(0.2, 0.25, 0.2, -6.5, 0.92, 5.8, C.copper, { metal: 0.8, rough: 0.3 });
    barrel(k, 6.7, 1.7);
    barrel(k, 7, 2.6, 0.34, 0.95, C.dkmint);
    this.ground.block(p.th, 6.9, 2.1, 1, 1.8);
    this.machine(p, 'middles', (m) => {
      m.kit((q) => {
        q.box(1.1, 0.9, 0.7, 0, 0, 0, C.dkmint, { rough: 0.4, metal: 0.4 });
        q.box(1.2, 0.08, 0.8, 0, 0.9, 0, C.brass, { rough: 0.3, metal: 0.9 });
        q.ring(0.36, 0.05, 0, 0.98, 0, C.brass, { ry: Math.PI / 2, arc: Math.PI, metal: 0.9, rough: 0.3 });
        gauge(q, -0.36, 0.55, 0.36, 0.13);
        gauge(q, 0.36, 0.55, 0.36, 0.13);
      });
      const lever = m.part((q) => {
        q.cyl(0.045, 1.05, 0, 0, 0, C.steel, { metal: 0.9, rough: 0.3 });
        q.cyl(0.075, 0.34, 0, 0.95, 0, C.red, { rough: 0.35 });
        q.ball(0.09, 0, 1.31, 0, C.brass, { metal: 0.9, rough: 0.25 });
      }, 0, 0.95, 0);
      m.set = (x) => (lever.rotation.x = 0.75 - x * 1.5);
    });
  }

  heights(k, p) {
    const d = SHOP.d;
    bench(k, 0, 5.4, 8.6, 1.7, 0, 0.8);
    this.ground.block(p.th, 0, 5.4, 8.6, 1.8);
    this.models = HEIGHTS.map((h, i) => {
      const x = (i - 1) * 2.8;
      k.cyl(1.0, 0.08, x, 0.8, 5.4, C.dkwood, { seg: 36, rough: 0.4 });
      k.panel(1.5, 0.3, x, 0.62, 4.53, 0xffffff, { mat: 'sign', uvs: this.sheet.enamel(h.name.toUpperCase(), 300, 60, { bg: '#22333a', scale: 0.7 }), ry: Math.PI, rough: 0.3 });
      const g = this.frame(p, x, 0.9, 5.4), m = maquette(i);
      m.scale.set(0.95, [0.85, 1.25, 1.35][i], 0.95);
      m.castShadow = m.receiveShadow = true;
      g.add(m);
      this.movers.push((dt) => (m.rotation.y += dt * 0.14));
      this.spot(`heights${i}`, p, x, 1.15, 5.1);
      return g;
    });
    // The press.
    k.at(-5.6, 0, d - 2, 0, () => {
      k.box(3, 0.7, 2.2, 0, 0, 0, C.dkmint, { metal: 0.4, rough: 0.5 });
      for (const x of [-1.2, 1.2]) k.cyl(0.16, 3.6, x, 0.7, 0, C.steel, { metal: 0.9, rough: 0.25 });
      k.box(3.2, 0.8, 2, 0, 4.2, 0, C.dkmint, { metal: 0.4, rough: 0.5 });
      k.box(2.2, 0.35, 1.6, 0, 1.9, 0, C.steel, { metal: 0.8, rough: 0.4 });
      k.cyl(0.35, 2, 0, 2.2, 0, C.steel, { metal: 0.9, rough: 0.2 });
      k.box(2.1, 0.3, 1.5, 0, 0.7, 0, 0x7d7060, { rough: 1 });
    });
    this.ground.block(p.th, -5.6, d - 2, 3.3, 2.5);
    shelves(k, 3.6, d - 0.5, 6.6, 4.2, 4);
    this.ground.block(p.th, 3.6, d - 0.5, 6.8, 0.8);
    const r = rng(41), rock = new T.IcosahedronGeometry(1, 1);
    for (let i = 0; i < 26; i++) k.add(rock, 0.7 + r() * 5.8, 0.36 + Math.floor(r() * 4) * 1, d - 0.55, [0x75685c, 0x8d7f66, 0x5f5a58, 0x9c8a72][i % 4], { s: [0.12 + r() * 0.17, 0.12 + r() * 0.26, 0.15], ry: r() * 6, rough: 0.95 });
    k.panel(3.2, 0.72, -1.2, 3.3, d - 0.07, 0xffffff, { mat: 'sign', uvs: this.sheet.enamel('PEAKS ARE SHARP.\nTHAT IS WHAT MAKES THEM PEAKS.', 500, 112, { bg: '#22333a', scale: 0.66 }), ry: Math.PI, rough: 0.3 });
    crate(k, 6.6, 2.4, 1.1, 0.9, 0.2);
    crate(k, 6.5, 2.4, 0.7, 0.5, -0.3);
    this.ground.block(p.th, 6.6, 2.4, 1.3, 1.2);
    // Twite's box.
    crate(k, 4.9, 2.6, 0.8, 0.42, 0.1, 0x9a7448);
    this.machine(p, 'heights', (m) => {
      m.kit((q) => {
        for (const x of [-0.55, 0.55]) q.box(0.14, 1.25, 0.5, x, 0, 0, C.dkmint, { rough: 0.4, metal: 0.4 });
        q.box(1.3, 0.12, 0.7, 0, 0, 0, C.dkmint);
        q.cyl(0.05, 1.5, 0, 1.1, 0, C.steel, { lie: 'x', metal: 0.9, rough: 0.25 });
        q.cyl(0.3, 0.7, 0, 1.1, 0, C.iron, { lie: 'x', metal: 0.6, rough: 0.5, seg: 20 });
      });
      const w = m.part((q) => {
        q.ring(0.46, 0.035, 0, 0, 0, C.red, { ry: Math.PI / 2, rough: 0.35, metal: 0.4 });
        for (let i = 0; i < 6; i++) q.bar([0, 0, 0], [0, Math.sin(i * 1.047) * 0.46, Math.cos(i * 1.047) * 0.46], 0.02, C.red, { metal: 0.4 });
        q.cyl(0.03, 0.26, 0.13, 0, 0.42, C.wood, { lie: 'x' });
      }, 0.82, 1.1, 0);
      m.set = (x) => (w.rotation.x = -x * 40);
      m.dial(-0.95, 1.05, 0, 'FLAT', 'VIEW');
    });
  }

  seas(k, p) {
    const d = SHOP.d;
    this.tanks = DYES.map((dye, i) => {
      const x = (i - 1) * 2.9;
      k.box(2, 0.7, 1.4, x, 0, 6, C.dkmint, { rough: 0.4, metal: 0.4 });
      k.box(2.06, 0.08, 1.46, x, 0.7, 6, C.brass, { metal: 0.9, rough: 0.3 });
      k.box(2.06, 0.08, 1.46, x, 2.3, 6, C.brass, { metal: 0.9, rough: 0.3 });
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(0.07, 1.6, 0.07, x + sx * 0.98, 0.75, 6 + sz * 0.68, C.brass, { metal: 0.9, rough: 0.3 });
      k.box(1.94, 1.52, 1.34, x, 0.78, 6, 0xffffff, { mat: 'glass', rough: 0.05, bevel: 0 });
      k.panel(1.5, 0.3, x, 0.42, 5.29, 0xffffff, { mat: 'sign', uvs: this.sheet.enamel(dye.name.toUpperCase(), 300, 60, { bg: '#22333a', scale: 0.7 }), ry: Math.PI, rough: 0.3 });
      const m = new T.Mesh(new T.BoxGeometry(1.86, 1.2, 1.26, 24, 1, 12), lit({
        uniforms: { uA: { value: new T.Vector3(...dye.shallow) }, uB: { value: new T.Vector3(...dye.deep) } },
        vertex: 'if (uv.y > .5 || normal.y > .5) p.y += (sin(p.x * 5. + uTime * 1.9) + sin(p.z * 7. - uTime * 1.3)) * .022 * step(0., position.y);',
        // Follow the light in through the glass: what's in the water, what the lamp puts there, and the tiles behind it all.
        fragment: `uniform vec3 uA, uB; uniform mat4 modelMatrix; ${NOISE}
          float net(vec2 p) { float a = gn(vec3(p * 2.6, uTime * .35)), b = gn(vec3(p * 4.7 + 7., uTime * .5)); return exp(-abs(a) * 11.) * .7 + exp(-abs(b) * 9.) * .45; }
          void main() {
            vec3 n = normalize(vN), d = normalize(vWorld - cameraPosition), h = vec3(.93, .6, .63), at = vOwn;
            if (n.y > .5) n = normalize(n + vec3(gn(vec3(at.xz * 7., uTime * .9)), 0., gn(vec3(at.zx * 7. + 3., uTime * .8))) * .22);
            vec3 r = reflect(d, n), g = refract(d, n, .75) * mat3(modelMatrix); g += vec3(1e-4);
            vec3 q = (sign(g) * h - at) / g; float far = max(min(q.x, min(q.y, q.z)), 0.);
            vec3 tint = uA / max(uA.r, max(uA.g, uA.b)), soak = -log(clamp(tint, .04, .97)) * .62 + .05, sum = vec3(0.), left = vec3(1.);
            float step_ = far / 7., j = fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584))));
            for (int i = 0; i < 7; i++) {
              vec3 p = at + g * step_ * (float(i) + j); float down = max(.6 - p.y, 0.);
              vec3 lamp = exp(-soak * down * 1.1) * (.55 + .75 * net(p.xz + p.y * .16));
              float mote = smoothstep(.40, .62, gn(p * 23. + vec3(0., uTime * .12, 0.)));
              sum += left * lamp * (uB * .30 + uA * .07) * step_ * (1. + mote * 2.6); left *= exp(-soak * step_);
            }
            vec3 e = at + g * far; float under = max(.6 - e.y, 0.);
            vec3 behind = (e.y < -.595 ? vec3(.34, .32, .27) * (.35 + 1.5 * net(e.xz)) : vec3(.40, .37, .31) * .55) * exp(-soak * under * .8);
            vec3 c = sum + left * behind;
            float f = .02 + .98 * pow(1. - abs(dot(n, d)), 5.); vec3 sky = mix(vec3(.10, .09, .075), vec3(2.6, 2.2, 1.7), smoothstep(.86, .99, r.y));
            if (vN.y > .5) c = mix(c, sky, f); else c += vec3(.5, .55, .5) * smoothstep(.012, .0, abs(at.y - .598)) * .5;
            col = vec4(applyHaze(c * uLamps, vWorld), 1.); }`,
      }));
      const g = this.frame(p, x, 1.4, 6);
      g.add(m);
      this.spot(`seas${i}`, p, x, 1.5, 5.4);
      k.pipe([[x, 2.3, 6], [x, 3.6, 6], [x, 4.4, 7.2], [x, 4.4, d - 0.4]], 0.11, C.copper, { metal: 0.85, rough: 0.35, seg: 10 });
      return m;
    });
    this.ground.block(p.th, 0, 6, 8, 1.7);
    k.pipe([[-7.4, 4.4, d - 0.5], [7.4, 4.4, d - 0.5]], 0.24, C.copper, { metal: 0.85, rough: 0.35, seg: 12 });
    for (const x of [-6, -2, 2, 6]) k.pipe([[x, 4.4, d - 0.5], [x, 0, d - 0.5]], 0.14, C.copper, { metal: 0.85, rough: 0.4 });
    for (const x of [-6, 2]) k.ring(0.24, 0.03, x, 1.5, d - 0.75, C.red, { rough: 0.4 });
    k.panel(3, 0.8, -4, 2.9, d - 0.07, 0xffffff, { mat: 'sign', uvs: this.sheet.enamel('WET FLOOR\nWET CEILING ALSO', 420, 112, { bg: '#1c4a66', scale: 0.7 }), ry: Math.PI, rough: 0.3 });
    // Puddles, buckets, and a boat nobody will explain.
    for (const [x, z, s] of [[-3, 3, 1], [2.2, 2.2, 0.8], [5.6, 4.6, 1.1], [-6, 8.4, 1.2], [0.6, 9.4, 0.9]]) k.cyl(s, 0.004, x, 0.02, z, 0x2a3234, { seg: 40, rough: 0.02, metal: 0.05, s: undefined, skin: 0, mat: 'glass', bevel: 0 });
    for (const [x, z] of [[-6.5, 2], [-5.9, 2.4], [4.2, 9.6], [-1.4, 9.2]]) bucket(k, x, z);
    k.at(5.4, 0.34, 9.2, 0.35, () => {
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) k.pipe([[0, 0.05 + i * 0.16, -1.7], [s * (0.3 + i * 0.13), i * 0.16, -0.6], [s * (0.32 + i * 0.13), i * 0.16, 0.6], [s * 0.18, 0.05 + i * 0.16, 1.5]], 0.075, [0x9a3a26, 0xe6dcc0, 0xe6dcc0][i], { rough: 0.5 });
      k.box(0.8, 0.05, 0.3, 0, 0.26, 0, C.wood);
      for (const z of [-0.9, 0.9]) k.box(0.9, 0.34, 0.12, 0, -0.34, z, C.dkwood);
    });
    this.ground.block(p.th, 5.4, 9.2, 1.6, 3.4, 0.35);
    this.machine(p, 'seas', (m) => {
      m.kit((q) => {
        q.turn([[0, 0], [0.42, 0], [0.42, 0.08], [0.2, 0.2], [0.14, 0.9], [0.18, 1], [0, 1]], 0, 0, 0, C.dkmint, { rough: 0.4, metal: 0.4 });
        q.pipe([[-1.2, 0.3, 0.1], [-0.2, 0.3, 0], [0.2, 0.3, 0], [1.2, 0.3, 0.1]], 0.16, C.copper, { metal: 0.85, rough: 0.35, seg: 12 });
      });
      const w = m.part((q) => {
        q.ring(0.62, 0.05, 0, 0, 0, C.red, { rx: Math.PI / 2, rough: 0.35, metal: 0.3 });
        for (let i = 0; i < 5; i++) q.bar([0, 0, 0], [Math.sin(i * 1.2566) * 0.62, 0, Math.cos(i * 1.2566) * 0.62], 0.028, C.red, { metal: 0.3 });
        q.ball(0.1, 0, 0.02, 0, C.brass, { metal: 0.9, rough: 0.3 });
      }, 0, 1.06, 0);
      m.set = (x) => (w.rotation.y = -x * 22);
      m.dial(-0.95, 1.05, 0, 'DAMP', 'DROWNED');
    });
  }

  air(k, p) {
    const d = SHOP.d;
    // The bellows.
    const g = this.frame(p, -4.6, 0, 8.4), bk = new Kit();
    k.box(3.8, 0.4, 3.2, -4.6, 0, 8.4, C.dkmint, { metal: 0.4, rough: 0.5 });
    for (let i = 0; i < 9; i++) bk.turn([[0.9, 0], [1.45, 0.14], [0.9, 0.28]], 0, 0.42 + i * 0.28, 0, i % 2 ? 0x7a4530 : 0x8c5238, { rough: 0.75, seg: 28 });
    bk.cyl(1.5, 0.16, 0, 2.95, 0, C.wood, { seg: 28, rough: 0.5 });
    const bellows = bk.build();
    g.add(bellows);
    this.bellows = { v: 0 };
    this.movers.push((dt, t) => {
      const v = 0.62 + 0.32 * Math.sin(t * (0.9 + this.bellows.v * 5));
      bellows.scale.y = v;
    });
    this.ground.block(p.th, -4.6, 8.4, 3.9, 3.4);
    // Two fans in the back wall.
    for (const x of [1.4, 5.2]) {
      k.cyl(1.35, 0.5, x, 3.1, d - 0.2, C.dkmint, { lie: 'z', seg: 32, rough: 0.45, metal: 0.4 });
      k.cyl(1.2, 0.52, x, 3.1, d - 0.21, C.black, { lie: 'z', seg: 32 });
      const f = this.frame(p, x, 3.1, d - 0.55), fk = new Kit();
      for (let i = 0; i < 5; i++) fk.box(0.42, 1.05, 0.04, 0, 0.1, 0, C.brass, { metal: 0.85, rough: 0.35 }), fk.stack.push(fk.stack.pop().clone().multiply(new T.Matrix4().makeRotationZ(1.2566)));
      fk.stack = [new T.Matrix4()];
      fk.ball(0.16, 0, 0, 0, C.brass, { metal: 0.9, rough: 0.3 });
      const fan = fk.build();
      f.add(fan);
      this.movers.push((dt) => (fan.rotation.z += dt * (1.2 + this.bellows.v * 14)));
    }
    // Weather, bottled.
    shelves(k, 6.9, 5.4, 5, 2.4, 3, Math.PI / 2, 0.4);
    const w = [0xd8e6ea, 0x7d93a6, 0xf2d488, 0x54697d, 0xb9ccd6, 0xe7b0a0];
    for (let j = 0; j < 3; j++) for (let i = 0; i < 9; i++) jar(k, 6.86, 0.2 + j * 0.735, 3.3 + i * 0.52, w[(i * 5 + j) % 6], 1.5, (i * 5 + j) % 6 === 2 ? 0.7 : 0.1);
    k.panel(2.6, 0.6, 7.12, 2.9, 5.4, 0xffffff, { mat: 'sign', uvs: this.sheet.enamel('OPEN ONE AT A TIME', 380, 88, { bg: '#1c4a66' }), ry: -Math.PI / 2, rough: 0.3 });
    this.ground.block(p.th, 6.9, 5.4, 0.8, 5.2);
    bench(k, 0.6, 5, 3, 1.1);
    this.ground.block(p.th, 0.6, 5, 3.1, 1.2);
    k.box(0.6, 0.02, 0.45, 0, 0.92, 4.95, C.paper, { ry: 0.3 }).cyl(0.05, 0.6, 1.3, 0.92, 5.1, C.brass, { metal: 0.9, rough: 0.3 });
    gauge(k, 1.3, 1.62, 5.05, 0.2, { turn: Math.PI });
    this.spot('bench', p, 0.6, 0.45, 5);
    k.panel(3, 0.72, -4.4, 4.2, d - 0.07, 0xffffff, { mat: 'sign', uvs: this.sheet.enamel('NO WHISTLING.\nIT GETS INTO THE WIND.', 460, 112, { bg: '#1c4a66', scale: 0.68 }), ry: Math.PI, rough: 0.3 });
    this.machine(p, 'air', (m) => {
      m.kit((q) => {
        q.box(0.9, 0.75, 0.6, 0, 0, 0, C.dkmint, { rough: 0.4, metal: 0.4 });
        q.cyl(0.3, 0.5, -0.75, 0, 0, C.brass, { metal: 0.9, rough: 0.3, seg: 20 });
        q.cyl(0.3, 0.5, 0.75, 0, 0, C.brass, { metal: 0.9, rough: 0.3, seg: 20 });
        q.bar([0, 0.7, 0], [0, 1.3, 0], 0.05, C.steel, { metal: 0.9, rough: 0.3 });
      });
      const beam = m.part((q) => {
        q.box(2.1, 0.08, 0.1, 0, -0.04, 0, C.wood, { rough: 0.45 });
        for (const s of [-1, 1]) {
          q.cyl(0.02, 0.4, s * 0.98, -0.42, 0, C.steel, { metal: 0.9 });
          q.cyl(0.17, 0.05, s * 0.98, -0.44, 0, s < 0 ? C.yellow : C.blue, { rough: 0.4 });
          q.ball(0.13, s * 0.98, -0.3, 0, s < 0 ? 0xf6c84a : 0x5a7288, { rough: 0.5 });
          q.cyl(0.035, 0.2, s * 0.55, 0.02, 0, C.red, { rough: 0.4 });
        }
        q.ball(0.07, 0, 0, 0, C.brass, { metal: 0.9, rough: 0.3 });
      }, 0, 1.3, 0);
      m.set = (x) => (beam.rotation.z = (0.5 - x) * 0.6);
      m.dial(-1.25, 1.35, 0, 'SETTLED', 'UNSETTLED');
    });
  }

  /** Nobody's at the counter. There's clay, there are gloves, and there's a very long arm. */
  shaping(k, p) {
    const d = SHOP.d, clay = 0xa86a48;
    // The practice table: a world's worth of clay, with thumbprints.
    k.box(6.4, 0.14, 3.2, 0, 0.86, 5.6, C.wood, { rough: 0.5 });
    for (const x of [-2.9, 2.9]) for (const z of [4.3, 6.9]) k.box(0.16, 0.86, 0.16, x, 0, z, C.dkwood);
    k.box(6.1, 0.3, 2.9, 0, 0.98, 5.6, clay, { rough: 0.85, bevel: 0.12 });
    const lump = new T.PlaneGeometry(5.9, 2.7, 90, 44).rotateX(-Math.PI / 2), P = lump.attributes.position;
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), z = P.getZ(i), e = Math.min(1, (2.95 - Math.abs(x)) * 3, (1.35 - Math.abs(z)) * 3);
      const ridge = Math.max(0, 1 - Math.abs(z + 0.3 - Math.sin(x * 1.4) * 0.35) * 2.4), n = noise(x * 3 + 9, z * 3 + 4);
      let h = ridge ** 1.5 * (0.35 + 0.5 * n) * Math.min(1, Math.max(0, 1.2 - Math.abs(x + 0.8) * 0.6)) + n * 0.07;
      for (const [a, b, r] of [[1.6, 0.35, 0.34], [2.2, -0.3, 0.24], [1.1, 0.8, 0.2]]) h -= 0.2 * Math.exp(-((((x - a) ** 2 + (z - b) ** 2) / r / r) ** 2));
      P.setY(i, h * Math.max(0, e));
    }
    lump.computeVertexNormals();
    k.add(lump, 0, 1.26, 5.6, clay, { rough: 0.8 });
    this.ground.block(p.th, 0, 5.6, 6.5, 3.3);
    // Gloves, in every size there is.
    k.box(7.6, 0.1, 0.12, -3.2, 3.5, d - 0.2, C.dkwood);
    for (let i = 0; i < 7; i++) {
      const s = 0.35 + i * 0.13, x = -6.4 + i * i * 0.075 + i * 0.6;
      k.at(x, 3.46 - s * 1.5, d - 0.26, 0, () => {
        const c = [C.red, C.yellow, 0x8a5a34][i % 3], o = { rough: 0.8 };
        k.cyl(0.24 * s, 0.6 * s, 0, 0.95 * s, 0, 0x4a3a2c, { ...o, top: 0.3 * s });
        k.ball(0.32 * s, 0, 0.62 * s, 0, c, { ...o, s: [1, 1.15, 0.5] });
        for (let f = 0; f < 4; f++) k.ball(0.095 * s, (f - 1.5) * 0.155 * s, (0.22 - (f === 1 || f === 2 ? 0.05 : 0)) * s, 0, c, { ...o, s: [0.85, 2.3, 0.85], rz: (f - 1.5) * 0.1 });
        k.ball(0.1 * s, 0.36 * s, 0.6 * s, 0, c, { ...o, s: [0.9, 1.9, 0.9], rz: -0.6 });
      });
    }
    // Rubber stamps, for when there isn't time.
    shelves(k, 5, d - 0.4, 4.4, 3.2, 4);
    ['FJORD', 'BAY', 'BIT OF A BAY', 'ISTHMUS', 'SPIT', 'DELTA', 'HEADLAND', 'OXBOW', 'ANOTHER BAY'].forEach((t, i) => {
      const x = 3.4 + (i % 3) * 1.55, y = 0.95 + Math.floor(i / 3) * 0.8;
      k.box(0.9, 0.16, 0.34, x, y, d - 0.55, C.dkwood, { rough: 0.5 }).cyl(0.07, 0.24, x, y + 0.16, d - 0.55, C.wood).ball(0.1, x, y + 0.46, d - 0.55, C.wood, { seg: 12 });
      k.panel(0.82, 0.13, x, y + 0.08, d - 0.73, 0xffffff, { mat: 'sign', uvs: this.sheet.enamel(t, 180, 30, { bg: '#ecdfbf', fg: '#22180c', border: '#ecdfbf', scale: 0.75 }), ry: Math.PI, rough: 0.6 });
    });
    for (const [x, z, l, t] of [[-5.9, 3, 2.6, 0.3], [-5.6, 3.7, 2.2, 0.5]]) {
      k.at(x, 0.24, z, t, () => k.cyl(0.24, l * 0.7, 0, 0, 0, C.wood, { lie: 'z', rough: 0.45, seg: 24 }).cyl(0.07, l, 0, 0, 0, C.red, { lie: 'z', rough: 0.4 }));
      this.ground.block(p.th, x, z, 0.7, l, t);
    }
    for (const [x, z] of [[5.6, 3], [6.2, 3.5], [4.9, 3.6]]) bucket(k, x, z);
    k.panel(2.7, 0.95, 0, 2.7, d - 0.07, 0xffffff, { mat: 'sign', uvs: this.sheet.enamel('BACK IN AN ERA', 400, 140, { bg: '#7d2b1c', sub: 'help yourself. mind the coast', scale: 0.7 }), ry: Math.PI, rough: 0.3 });
    this.machine(p, 'shaping', (m) => {
      m.kit((q) => {
        q.turn([[0, 0], [0.55, 0], [0.55, 0.1], [0.26, 0.2], [0.18, 0.62], [0.24, 0.7], [0, 0.72]], 0, 0, 0, C.dkmint, { rough: 0.4, metal: 0.4 });
        q.pipe([[0.4, 0.1, -0.2], [0.8, 0.05, -0.6], [1.5, 0.05, -0.5], [2, -0.4, -0.7]], 0.05, C.black, { rough: 0.5 });
      });
      // A small brass arm that does what the big one does, and two gloves to do it with.
      const yoke = m.part((q) => {
        q.box(0.62, 0.09, 0.34, 0, 0, 0, C.brass, { metal: 0.9, rough: 0.3 });
        for (const s of [-1, 1]) {
          q.bar([s * 0.28, 0.05, 0.1], [s * 0.42, 0.16, 0.42], 0.03, C.steel, { metal: 0.9, rough: 0.3 });
          q.ball(0.1, s * 0.43, 0.17, 0.46, C.red, { rough: 0.75, s: [0.9, 0.8, 1.2] });
        }
      }, 0, 0.72, 0);
      const arm = new T.Group(), q = new Kit();
      arm.position.y = 0.1;
      q.bar([0, 0, 0], [0, 0.26, -0.3], 0.03, C.red, { metal: 0.3 }).ball(0.05, 0, 0.26, -0.3, C.brass, { metal: 0.9, rough: 0.3 }).bar([0, 0.26, -0.3], [0, 0.18, -0.72], 0.022, C.red, { metal: 0.3 });
      q.ring(0.12, 0.013, 0, 0.04, -0.78, C.brass, { rx: Math.PI / 2, metal: 0.9, rough: 0.3 });
      for (let i = 0; i < 3; i++) q.bar([Math.cos(i * 2.094) * 0.12, 0.04, -0.78 + Math.sin(i * 2.094) * 0.12], [0, 0.18, -0.72], 0.009, C.brass, { metal: 0.9, rough: 0.3 });
      arm.add(q.build());
      yoke.add(arm);
      m.aim = (yaw, pitch, work) => {
        yoke.rotation.y = yaw;
        arm.rotation.x = pitch * 0.4 - work * 0.12;
      };
      m.set = () => {};
    });
  }

  /** Straw, a turntable, and whatever's standing on it. */
  moving(k, p) {
    const d = SHOP.d;
    k.cyl(2.7, 0.16, 0, 0, 6.6, C.dkmint, { rough: 0.4, metal: 0.4, seg: 48 });
    const table = new T.Group(), q = new Kit();
    q.cyl(2.5, 0.14, 0, 0.16, 0, C.wood, { rough: 0.6, seg: 48 });
    for (let i = 0; i < 12; i++) q.box(0.03, 0.012, 2.4, Math.sin(i * 0.5236) * 1.25, 0.295, Math.cos(i * 0.5236) * 1.25, C.dkwood, { ry: i * 0.5236, bevel: 0 });
    q.ring(2.5, 0.05, 0, 0.27, 0, C.brass, { rx: Math.PI / 2, seg: 64, metal: 0.9, rough: 0.3 });
    table.add(q.build());
    const holder = this.frame(p, 0, 0, 6.6);
    holder.add(table);
    const stool = new Kit().cyl(0.42, 1, 0, 0, 0, C.dkwood, { rough: 0.6, seg: 24 }).cyl(0.5, 0.06, 0, 0.94, 0, C.wood, { rough: 0.5, seg: 24 }).build();
    stool.position.y = 0.3;
    stool.scale.y = 0.001;
    table.add(stool);
    this.table = { g: table, stool, turn: 0.22, world: new T.Vector3(...polar(p.th, RO + 6.6, 0.3)) };
    this.pen = holder;
    this.movers.push((dt) => (table.rotation.y += dt * this.table.turn));
    this.ground.block(p.th, 0, 6.6, 2.75);
    // The counter with the wheels on it: seven, one for each question.
    k.box(3.2, 0.9, 0.66, 0, 0, 2.9, C.dkmint, { rough: 0.45, metal: 0.3 });
    k.box(3.3, 0.07, 0.76, 0, 0.9, 2.9, C.wood, { rough: 0.4 });
    for (let i = 0; i < 7; i++) k.ring(0.15, 0.022, -1.32 + i * 0.44, 1.12, 2.86, [C.red, C.brass][i % 2], { rough: 0.35, metal: 0.5, rx: 0.5 }).cyl(0.02, 0.16, -1.32 + i * 0.44, 0.96, 2.9, C.steel, { metal: 0.9 });
    this.ground.block(p.th, 0, 2.9, 3.3, 0.8);
    this.spot('moving0', p, 0, 1.15, 2.7);
    // Pens at either side, and what's in them.
    const straw = (x, z, w, l) => {
      const r = rng(Math.round(x * 31 + z * 7 + 400));
      for (let i = 0; i < 46; i++) k.box(0.014, 0.012, 0.34 + r() * 0.3, x + (r() - 0.5) * w, 0.012 + r() * 0.05, z + (r() - 0.5) * l, [0xcaa64c, 0xb48e38, 0xdcbf6a][i % 3], { ry: r() * 3.1, rx: (r() - 0.5) * 0.3, bevel: 0, rough: 0.9 });
    };
    for (const s of [-1, 1]) {
      for (const y of [0.45, 0.85, 1.25]) k.bar([s * 4.3, y, 5.2], [s * 4.3, y, d - 0.4], 0.035, C.wood, { square: true });
      for (const y of [0.45, 0.85, 1.25]) k.bar([s * 4.3, y, 5.2], [s * 7.7, y, 5.2], 0.035, C.wood, { square: true });
      for (const z of [5.2, 7.4, 9.5, d - 0.4]) k.box(0.12, 1.42, 0.12, s * 4.3, 0, z, C.dkwood);
      straw(s * 6, 8.2, 2.9, 5.6);
      this.ground.block(p.th, s * 6, 8.5, 3.6, 6.7);
      for (let i = 0; i < 3; i++) {
        const x = s * (6.9 - (i === 2 ? 0.5 : 0)), z = 9.6 + (i % 2) * 1.05, y = i === 2 ? 0.55 : 0;
        k.box(1, 0.55, 0.95, x, y, z, 0xc09a45, { rough: 0.95, bevel: 0.05, ry: i * 0.1 }).box(1.02, 0.57, 0.04, x, y - 0.01, z - 0.2, 0x7a5a30, { ry: i * 0.1, bevel: 0 });
      }
    }
    straw(0, 9.9, 7, 2.6);
    straw(-1.6, 1.5, 3, 2);
    shelves(k, 0, d - 0.4, 6, 3, 4);
    ['LEGS', 'MORE LEGS', 'SPOTS', 'TAILS (L)', 'TAILS (R)', 'EYES, ASSTD', 'PURR', 'MANES', 'KNEES'].forEach((t, i) => {
      const x = -2.1 + (i % 3) * 2.1, y = 0.9 + Math.floor(i / 3) * 0.75;
      k.box(1.5, 0.42, 0.4, x, y, d - 0.5, [C.wood, 0x9a7448, C.dkmint][i % 3], { rough: 0.6 }).ball(0.035, x, y + 0.1, d - 0.72, C.brass, { seg: 8, metal: 0.9 });
      k.panel(0.9, 0.16, x, y + 0.28, d - 0.71, 0xffffff, { mat: 'sign', uvs: this.sheet.enamel(t, 190, 34, { bg: '#ecdfbf', fg: '#22180c', border: '#ecdfbf', scale: 0.75 }), ry: Math.PI, rough: 0.6 });
    });
    k.panel(3.4, 0.8, 0, 4.3, d - 0.07, 0xffffff, { mat: 'sign', uvs: this.sheet.enamel('DO NOT NAME THEM\nYOU’LL ONLY GET ATTACHED', 480, 112, { bg: '#24502c', scale: 0.68 }), ry: Math.PI, rough: 0.3 });
    this.lamp(p, 0, 3.6, 5.2, 1.3, 0xffd9a0);
    this.machine(p, 'moving', (m) => {
      m.kit((q2) => {
        q2.box(0.5, 0.9, 0.4, -0.75, 0, 0.1, C.dkmint, { rough: 0.4, metal: 0.4 });
        q2.bar([0.55, 0, 0], [0.55, 2.5, 0], 0.09, C.yellow, { square: true, metal: 0.3 }).bar([0.55, 2.5, 0], [0.3, 2.65, -1.7], 0.07, C.yellow, { square: true, metal: 0.3 }).bar([0.55, 1.6, 0], [0.42, 2.58, -0.9], 0.04, C.yellow, { square: true, metal: 0.3 });
      });
      const l = m.part((q2) => q2.bar([0, 0, 0], [0, 0.5, 0], 0.028, C.steel, { metal: 0.9, rough: 0.3 }).ball(0.07, 0, 0.53, 0, C.red, { rough: 0.35 }), -0.75, 0.88, 0.1);
      m.set = (x) => (l.rotation.x = 0.6 - x * 1.2);
      // The crate, on its hook until it isn't, and the parachute somebody did remember.
      const crate_ = m.part((q2) => {
        for (const s of [-1, 1]) for (const z of [-1, 1]) q2.box(0.08, 1.1, 0.08, s * 0.5, 0, z * 0.5, C.dkwood);
        for (let i = 0; i < 5; i++) for (const s of [-1, 1]) q2.box(1.06, 0.15, 0.04, 0, 0.04 + i * 0.22, s * 0.52, C.wood, { rough: 0.7 }).box(0.04, 0.15, 1.06, s * 0.52, 0.04 + i * 0.22, 0, C.wood, { rough: 0.7 });
        q2.box(1.1, 0.06, 1.1, 0, 0, 0, C.dkwood).box(1.1, 0.06, 1.1, 0, 1.1, 0, C.dkwood);
        q2.panel(0.7, 0.24, 0, 0.6, 0.545, 0xffffff, { mat: 'sign', uvs: this.sheet.enamel('THIS WAY OUT', 200, 60, { bg: '#ecdfbf', fg: '#7d2b1c', scale: 0.7 }), rough: 0.6 });
        for (const a of [-1, 1]) for (const b of [-1, 1]) q2.bar([a * 0.45, 1.14, b * 0.45], [0, 1.75, 0], 0.012, C.black, { seg: 5 });
      }, 0.3, 0.55, -1.7);
      const silk = new T.Mesh(new T.SphereGeometry(1.7, 32, 10, 0, 6.2832, 0, 1.25), new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, side: T.DoubleSide, vertexColors: true })), sp = silk.geometry.attributes.position, col = [];
      for (let i = 0; i < sp.count; i++) col.push(...(Math.floor((Math.atan2(sp.getX(i), sp.getZ(i)) / 6.2832 + 1) * 12) % 2 ? [0.72, 0.16, 0.09] : [0.9, 0.82, 0.66]));
      silk.geometry.setAttribute('color', new T.Float32BufferAttribute(col, 3));
      silk.position.y = 1.9;
      silk.visible = false;
      crate_.add(silk);
      const home = crate_.position.clone();
      m.drop = -1;
      this.movers.push((dt, t) => {
        if (m.drop < 0) {
          crate_.visible = true;
          crate_.position.copy(home);
          crate_.rotation.set(Math.sin(t * 1.1) * 0.03, 0.15, Math.cos(t * 0.9) * 0.03);
          silk.visible = false;
          return;
        }
        m.drop += dt;
        const s = m.drop, open = smooth(0.9, 1.7, s), fall = s < 1 ? 4.9 * s * s : 4.9 + (s - 1) * 9.8 * Math.exp(-(s - 1) * 1.2) + (s - 1) * 3.2 * open;
        silk.visible = s > 0.9;
        silk.scale.set(0.2 + 0.8 * open, 0.5 + 0.5 * open, 0.2 + 0.8 * open);
        crate_.position.set(home.x + Math.sin(s * 0.8) * open * 0.8, home.y - fall, home.z - s * (0.5 + s * 0.35));
        crate_.rotation.set(Math.sin(s * 1.7) * 0.16 * open, 0.15 + s * 0.2, Math.cos(s * 1.4) * 0.13 * open);
        crate_.visible = s < 60;
      });
    });
  }

  growing(k, p) {
    const d = SHOP.d, green = [0x3f7a35, 0x5d9440, 0x2f6034, 0x86a83e], ember = [0xa8472c, 0xc87a34, 0x86342a], blue = [0x4a7f92, 0x639c9c, 0x3b627e], pots = [], put = (x, y, z, s, c, seed) => plant(k, pots, x, y, z, s, c === green ? null : c, seed);
    bench(k, 0, 5.4, 8.6, 1.3, 0, 0.9);
    this.ground.block(p.th, 0, 5.4, 8.7, 1.4);
    SHELLS.forEach((s, i) => {
      const x = (i - 1) * 2.8, c = [green, ember, blue][i];
      k.box(1.7, 0.18, 0.7, x, 0.9, 5.2, C.dkwood, { rough: 0.6 });
      for (let j = 0; j < 4; j++) {
        k.cyl(0.13, 0.42, x - 0.6 + j * 0.4, 1.05, 5.2, C.brass, { metal: 0.9, rough: 0.3 });
        k.turn([[0.13, 0], [0.12, 0.12], [0.06, 0.24], [0, 0.28]], x - 0.6 + j * 0.4, 1.47, 5.2, c[j % c.length], { rough: 0.28, seg: 28, glow: 0 });
      }
      k.panel(1.6, 0.3, x, 0.70, 4.73, 0xffffff, { mat: 'sign', uvs: this.sheet.enamel(s.name.toUpperCase(), 300, 56, { bg: '#22333a', scale: 0.7 }), ry: Math.PI, rough: 0.3 });
      this.spot(`growing${i}`, p, x, 1.35, 4.95);
      put(x + 1.35, 0.9, 5.65, 0.8, c, i + 2);
    });
    for (let i = 0; i < 9; i++) put(-7 + i * 1.75, 0, d - 0.9 - (i % 2) * 0.5, 1.5 + (i % 3) * 0.6, [green, blue, green, ember][i % 4], i + 9);
    this.ground.block(p.th, 0, d - 1, 15, 1.6);
    for (let i = 0; i < 6; i++) {
      const x = -6.2 + i * 2.5;
      k.cyl(0.012, 1.3, x, 5, 2.9 + (i % 2) * 5.4, C.black, { seg: 4 });
      put(x, 4.65, 2.9 + (i % 2) * 5.4, 1.1, [green, ember, blue][i % 3], i + 30);
    }
    for (const [x, z, t] of [[-6.6, 3, 0.2], [-6.4, 4.2, -0.1], [6.8, 3.4, 0.4]]) {
      crate(k, x, z, 0.9, 0.5, t);
      put(x, 0.45, z, 1, green, Math.round(x * 3) + 50);
      this.ground.block(p.th, x, z, 1.1, 0.9);
    }
    greenery(this.frame(p), pots);
    k.panel(3.2, 0.72, 4.6, 3.6, d - 0.07, 0xffffff, { mat: 'sign', uvs: this.sheet.enamel('PLEASE DO NOT ENCOURAGE\nTHE IVY', 480, 112, { bg: '#24502c', scale: 0.68 }), ry: Math.PI, rough: 0.3 });
    this.machine(p, 'growing', (m) => {
      m.kit((q) => {
        q.turn([[0, 0], [0.5, 0], [0.5, 0.1], [0.22, 0.25], [0.16, 0.95], [0, 0.95]], 0, 0, 0, C.dkmint, { rough: 0.4, metal: 0.4 });
      });
      const yoke = m.part((q) => {
        q.box(0.7, 0.1, 0.3, 0, 0, 0, C.brass, { metal: 0.9, rough: 0.3 });
        for (const s of [-1, 1]) q.box(0.06, 0.4, 0.2, s * 0.3, 0.05, 0, C.brass, { metal: 0.9, rough: 0.3 });
      }, 0, 0.95, 0);
      const gun = new T.Group();
      gun.position.y = 0.32;
      const gk = new Kit();
      gk.turn([[0, -0.5], [0.12, -0.5], [0.2, -0.35], [0.2, 0.15], [0.14, 0.3], [0.12, 1.15], [0.2, 1.4], [0.17, 1.4], [0.1, 1.15], [0, 1.1]], 0, 0, 0, C.copper, { rx: -Math.PI / 2, metal: 0.85, rough: 0.35, seg: 20 });
      for (const z of [0.1, -0.5, -0.9]) gk.ring(0.17, 0.02, 0, 0, z, C.brass, { metal: 0.9, rough: 0.3 });
      for (const s of [-1, 1]) gk.bar([s * 0.12, 0, 0.35], [s * 0.3, -0.1, 0.75], 0.025, C.steel, { metal: 0.9 }).cyl(0.035, 0.2, s * 0.3, -0.2, 0.75, C.wood);
      const shell = gk.build();
      gun.add(shell);
      yoke.add(gun);
      m.aim = (yaw, pitch) => {
        yoke.rotation.y = yaw;
        gun.rotation.x = pitch;
      };
      m.kick = 0;
      this.movers.push((dt) => {
        m.kick = Math.max(0, m.kick - dt * 3);
        shell.position.z = m.kick * m.kick * 0.35;
      });
      m.set = () => {};
    });
  }

  moons(k, p) {
    const d = SHOP.d;
    // Moons, turned weekly.
    for (const [x, turn] of [[-6.9, -Math.PI / 2]]) {
      shelves(k, x, 6, 8, 3.6, 3, turn, 0.9);
      this.ground.block(p.th, x, 6, 1.2, 8.2);
    }
    const r = rng(70);
    for (let j = 0; j < 3; j++) for (let i = 0; i < 7; i++) {
      if (r() < 0.12) continue;
      k.ball(0.26 + r() * 0.1, -6.8, 0.48 + j * 1.13, 2.7 + i * 1.1, [0x8a8a86, 0x9d958a, 0xa9824e, 0x7e848c][Math.floor(r() * 4)], { rough: 0.95, seg: 16, s: [1, 0.94, 1], glow: 0.05 });
    }
    this.moonStock = MOONS.map((m, i) => {
      const x = -3.6 + i * 1.95, z = 6.4;
      k.cyl(0.42, 0.95, x, 0, z, C.dkwood, { seg: 20, rough: 0.6, top: 0.36 });
      k.cyl(0.46, 0.06, x, 0.95, z, C.wood, { seg: 24, rough: 0.5 });
      k.panel(1.4, 0.26, x, 0.70, z - 0.47, 0xffffff, { mat: 'sign', uvs: this.sheet.enamel(m.name.toUpperCase(), 280, 52, { bg: '#1a2340', scale: 0.7 }), ry: Math.PI, rough: 0.3, glow: 0.3 });
      this.ground.block(p.th, x, z, 0.45);
      const g = this.frame(p, x, 1.5, z), o = makeMoon(i, 0.42);
      o.userData.mat.uniforms.uIndoor.value = 1;
      g.add(o);
      this.movers.push((dt) => (o.rotation.y += dt * 0.12));
      this.spot(`moons${i}`, p, x, 1.4, z - 0.2);
      return o;
    });
    // Tonight, hung up to dry.
    const night = lit({
      side: T.DoubleSide,
      vertex: 'p.z += sin(p.x * 1.1 + uTime * .6) * .10 * (1. - uv.y) + sin(p.x * 3.1 - uTime * .4) * .04; p.y += sin(p.x * 1.6) * .03;',
      fragment: `${NOISE} void main() {
        vec2 q = vOwn.xy; vec3 c = mix(vec3(.010, .014, .040), vec3(.030, .030, .085), gn(vec3(q * .7, 2.)) * .5 + .5);
        for (int k = 0; k < 3; k++) { vec2 g = q * (5. + 5. * float(k)); ivec3 i = ivec3(ivec2(floor(g)), k); vec3 h = hash33(i); float r = length(fract(g) - .25 - .5 * h.xy);
          c += step(.55, h.z) * smoothstep(.10, .0, r) * vec3(.9, .95, 1.) * (.6 + 2.2 * fract(h.z * 7.)) * (.7 + .3 * sin(uTime * 2. + h.x * 40.)); }
        c += vec3(.12, .10, .22) * pow(max(gn(vec3(q * .9, 6.)) + .35, 0.), 3.);
        c += .02 * smoothstep(.02, .0, vUv.y);
        col = vec4(applyHaze(c * 1.5, vWorld), 1.); }`,
    });
    for (const [z, x, w] of [[9.2, -1.5, 6.4], [10.4, 3.4, 6.8]]) {
      const g = this.frame(p, x, 2.75, z), m = new T.Mesh(new T.PlaneGeometry(w, 3, 40, 4), night);
      g.add(m);
      k.bar([-7.6, 4.32, z], [7.6, 4.32, z], 0.02, C.paper, { seg: 5 });
      for (let i = 0; i <= 5; i++) k.box(0.05, 0.16, 0.05, x - w / 2 + i * w / 5, 4.2, z, C.wood);
    }
    for (const [x, z] of [[-3, 9], [0, 9.3], [2, 10.3], [5.4, 10.2]]) k.cyl(0.35, 0.008, x, 0.014, z, 0x05060f, { seg: 20, rough: 0.05 });
    k.panel(2.8, 0.76, 7.78, 3, 5, 0xffffff, { mat: 'sign', uvs: this.sheet.enamel('WET NIGHT\nDO NOT TOUCH', 380, 104, { bg: '#1a2340', scale: 0.68 }), ry: -Math.PI / 2, rough: 0.3, glow: 0.3 });
    this.machine(p, 'moons', (m) => {
      m.kit((q) => {
        q.box(0.9, 1, 0.6, 0, 0, 0, C.dkmint, { rough: 0.4, metal: 0.4 });
        q.cyl(0.28, 1.1, 0, 1.2, -0.1, C.iron, { lie: 'x', metal: 0.6, rough: 0.5 });
        for (let i = 0; i < 6; i++) q.ring(0.29, 0.03, -0.42 + i * 0.17, 1.2, -0.1, C.steel, { ry: Math.PI / 2, metal: 0.9, rough: 0.3 });
      });
      const l = m.part((q) => {
        q.cyl(0.035, 0.8, 0, 0, 0, C.steel, { metal: 0.9, rough: 0.3 });
        q.ball(0.08, 0, 0.84, 0, C.red, { rough: 0.3 });
      }, 0.7, 0.9, 0);
      m.set = (x) => (l.rotation.x = 0.6 - x * 1.2);
    });
  }

  gravity(k, p) {
    const d = SHOP.d;
    // The switch, on a post you can't miss.
    k.at(5, 0, 4.2, 0, () => {
      k.box(1.3, 2.3, 0.5, 0, 0, 0, C.dkmint, { rough: 0.4, metal: 0.4 });
      k.box(1.1, 1.5, 0.06, 0, 0.6, -0.27, C.cream, { rough: 0.35 });
      k.panel(1.1, 0.32, 0, 2.52, -0.2, 0xffffff, { mat: 'sign', uvs: this.sheet.enamel('GRAVITY', 260, 76, { bg: '#7d2b1c' }), ry: Math.PI, rough: 0.3, glow: 0.4 });
      k.panel(0.36, 0.16, -0.3, 1.94, -0.31, 0xffffff, { mat: 'sign', uvs: this.sheet.enamel('OFF', 90, 40, { bg: '#22333a', scale: 0.8 }), ry: Math.PI });
      k.panel(0.36, 0.16, -0.3, 0.78, -0.31, 0xffffff, { mat: 'sign', uvs: this.sheet.enamel('ON', 90, 40, { bg: '#22333a', scale: 0.8 }), ry: Math.PI });
      for (const y of [0.95, 1.75]) for (const x of [-0.18, 0.18]) k.box(0.08, 0.16, 0.12, x + 0.1, y - 0.08, -0.34, C.copper, { metal: 0.9, rough: 0.3 });
    });
    this.ground.block(p.th, 5, 4.2, 1.4, 0.7);
    this.spot('gravity', p, 5.1, 1.4, 3.85);
    const sw = this.frame(p, 5.1, 1.35, 3.82), sk = new Kit();
    for (const x of [-0.18, 0.18]) sk.box(0.05, 0.62, 0.04, x, 0, 0, C.copper, { metal: 0.9, rough: 0.25 });
    sk.box(0.56, 0.09, 0.07, 0, 0.6, 0, C.black, { rough: 0.4 });
    sk.cyl(0.05, 0.3, 0, 0.64, -0.14, C.red, { lie: 'z', rough: 0.35 });
    const blade = sk.build();
    sw.add(blade);
    this.machines.gravity = { set: (x) => (blade.rotation.x = -x * (Math.PI + 0.02) + 0.0) };
    // Everything that isn't fastened down, off the floor.
    this.floaters = [];
    const loose = (u, v, y, rest, build, spin = 1) => {
      const g = this.frame(p, u, y, v), kk = new Kit(), inner = new T.Group();
      build(kk);
      inner.add(kk.build());
      g.add(inner);
      this.floaters.push({ g, inner, y, rest, v: 0, spin, ph: this.floaters.length * 1.7, tilt: [0.5 - (this.floaters.length * 0.37) % 1, (this.floaters.length * 0.61) % 1 - 0.5], down: 0 });
    };
    loose(-4.6, 6, 2.4, 0, (q) => bench(q, 0, 0, 2.4, 1));
    loose(-1.2, 8.4, 3.2, 0, (q) => {
      q.box(1.3, 1.9, 0.6, 0, 0, 0, C.dkmint, { rough: 0.45, metal: 0.4 });
      for (let i = 0; i < 4; i++) q.box(1.16, 0.4, 0.04, 0, 0.1 + i * 0.45, -0.31, C.mint, { rough: 0.45, metal: 0.4 }).box(0.3, 0.05, 0.05, 0, 0.3 + i * 0.45, -0.35, C.brass, { metal: 0.9 });
    });
    loose(2, 7.4, 1.6, 0, (q) => crate(q, 0, 0, 0.9, 0.7));
    loose(-6.4, 9.6, 1.9, 0, (q) => barrel(q, 0, 0));
    loose(1.6, 3, 2.9, 0, (q) => {
      q.box(0.5, 0.06, 0.5, 0, 0.45, 0, C.wood).box(0.5, 0.6, 0.05, 0, 0.5, 0.24, C.wood);
      for (const x of [-0.2, 0.2]) for (const z of [-0.2, 0.2]) q.box(0.05, 0.45, 0.05, x, 0, z, C.dkwood);
    });
    loose(-2.6, 3.4, 1.7, 0, (q) => bucket(q, 0, 0));
    loose(6.4, 8.6, 2.6, 0, (q) => q.ball(0.5, 0, 0.5, 0, C.iron, { metal: 0.7, rough: 0.4, seg: 24 }));
    loose(3.7, 9.6, 3.4, 0, (q) => crate(q, 0, 0, 1.2, 0.9, 0, 0x9a7448));
    loose(-5, 3, 3.4, 0, (q) => q.cyl(0.05, 0.1, 0, 0, 0, C.white, { rough: 0.3 }).ring(0.035, 0.01, 0.06, 0.05, 0, C.white));
    for (const f of this.floaters) this.ground.block(p.th, ...this.back(p, f.g.position), 0.55, undefined, 0, () => f.down > 0.5 && f.g.position.y < 0.2);
    k.panel(3.4, 0.8, -2, 3.3, d - 0.07, 0xffffff, { mat: 'sign', uvs: this.sheet.enamel('WHAT GOES UP\nIS NOT OUR DEPARTMENT', 480, 114, { bg: '#7d2b1c', scale: 0.68 }), ry: Math.PI, rough: 0.3 });
    this.gravityOn = false;
    this.movers.push((dt, t) => {
      for (const f of this.floaters) {
        if (!this.gravityOn) {
          f.g.position.y = f.y + Math.sin(t * 0.5 + f.ph) * 0.18;
          f.inner.rotation.set(f.tilt[0] + Math.sin(t * 0.21 + f.ph) * 0.35, t * 0.09 * f.spin + f.ph, f.tilt[1] + Math.cos(t * 0.17 + f.ph) * 0.35);
        } else if (f.down < 1) {
          f.v -= 9.8 * dt;
          f.g.position.y += f.v * dt;
          for (const a of ['x', 'z']) f.inner.rotation[a] *= Math.exp(-dt * 9);
          if (f.g.position.y <= f.rest) {
            f.g.position.y = f.rest;
            if (f.v < -1.2) {
              this.onThump?.(Math.min(1, -f.v / 8));
              f.v *= -0.24;
            } else {
              f.v = 0;
              f.down = 1;
              f.inner.rotation.x = f.inner.rotation.z = 0;
            }
          }
          if (f.g.position.y < 0.3) f.down = Math.max(f.down, 0.6);
        }
      }
    });
    // A plumb line on the pulpit, so you can see it work.
    this.machine(p, 'bob', (m) => {
      m.kit((q) => {
        q.box(0.7, 0.12, 0.7, 0, 0, 0, C.dkmint);
        q.cyl(0.05, 2.1, 0, 0.1, 0, C.dkmint, { metal: 0.4 });
        q.bar([0, 2.1, 0], [0.5, 2.1, 0], 0.035, C.dkmint, { metal: 0.4 });
      });
      const b = m.part((q) => q.cyl(0.008, 1.1, 0, -1.1, 0, C.paper, { seg: 5 }).turn([[0, -0.28], [0.09, -0.06], [0.09, 0], [0, 0.03]], 0, -1.1, 0, C.brass, { metal: 0.9, rough: 0.25 }), 0.5, 2.1, 0);
      let a = 0;
      this.movers.push((dt, t) => {
        a += ((this.gravityOn ? 1 : 0) - a) * Math.min(1, dt * 1.4);
        b.rotation.z = (1 - a) * (2.4 + Math.sin(t * 0.4) * 0.5) + Math.sin(t * 2.2) * 0.02;
        b.rotation.x = a * 0.9 + (1 - a) * Math.sin(t * 0.3) * 0.6 + Math.cos(t * 1.9) * 0.03 * a;
      });
      m.set = () => {};
    });
  }

  back(p, v) {
    const s = Math.sin(p.th), c = Math.cos(p.th);
    return [c * v.x - s * v.z, s * v.x + c * v.z - RO];
  }

  // ------------------------------------------------------------ the rest of the gallery

  /** The platform for the car that goes down to the ground. The car itself is in car.js. */
  dock(k, p) {
    const z0 = RI - RO;
    k.box(6.4, 0.3, 1.2, 0, 0, z0 + 0.9, 0x6f7c80, { mat: 'plates', uv: 0.5, metal: 0.25, rough: 0.6 });
    for (const x of [-3.2, 3.2]) {
      k.box(0.5, 6.2, 0.5, x, 0, z0 + 0.7, C.red, { rough: 0.45, metal: 0.3 });
      k.box(0.7, 0.4, 0.7, x, 0, z0 + 0.7, C.red, { rough: 0.45, metal: 0.3, dark: 0.7 });
      this.ground.block(p.th, x, z0 + 0.7, 0.5, 0.5);
    }
    k.box(7.6, 0.7, 0.7, 0, 6.1, z0 + 0.7, C.red, { rough: 0.45, metal: 0.3 });
    k.panel(5.2, 1.1, 0, 5.2, z0 + 1.1, 0xffffff, { mat: 'sign', uvs: this.sheet.enamel(SIGNS.dock, 480, 102, { bg: '#143b34', fg: '#ffe9bd', scale: 0.7 }), rough: 0.3, glow: 0.45 });
    k.panel(2, 0.8, 4.9, 1.5, z0 + 0.35, 0xffffff, { mat: 'sign', uvs: this.sheet.enamel('PASSENGERS MUST\nCOME BACK UP', 300, 120, { bg: '#7d2b1c' }), rough: 0.3 });
    this.ground.block(p.th, 0, z0 + 0.7, 6, 0.4, 0, () => true);
    this.spot('dock', p, 0, 1.3, z0 + 0.4);
    this.lamp(p, 0, 4.6, z0 + 2.4, 1.3);
    crate(k, -5.6, z0 + 2, 1, 0.8, 0.2);
    crate(k, -5.2, z0 + 3.1, 0.8, 0.6, -0.3);
    this.ground.block(p.th, -5.4, z0 + 2.4, 1.6, 2);
  }

  launch(k, p) {
    const z0 = RI - RO;
    this.pulpit(k, p);
    // A stage for the occasion: bunting, and a carpet that has seen others off.
    k.box(3.2, 0.02, 11, 0, 0.012, z0 + 5.6, 0x8c2b22, { bevel: 0, rough: 1 });
    for (const s of [-1, 1]) k.box(0.12, 0.022, 11, s * 1.45, 0.012, z0 + 5.6, C.brass, { bevel: 0, rough: 0.8 });
    for (const x of [-7, 7]) {
      k.cyl(0.09, 6.2, x, 0, z0 + 1, C.cream, { rough: 0.4 });
      k.ball(0.16, x, 6.3, z0 + 1, C.brass, { metal: 0.9, rough: 0.3 });
      this.ground.block(p.th, x, z0 + 1, 0.12);
    }
    const tri = new T.BufferGeometry();
    tri.setAttribute('position', new T.Float32BufferAttribute([-0.22, 0, 0, 0.22, 0, 0, 0, -0.5, 0.04], 3));
    tri.setAttribute('normal', new T.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
    tri.setIndex([0, 1, 2, 0, 2, 1]);
    const pts = [];
    for (let i = 0; i <= 26; i++) {
      const x = -7 + i * 14 / 26, y = 6.1 - 1.1 * (1 - ((x / 7) ** 2));
      pts.push([x, y, z0 + 1]);
      if (i && i < 26) k.add(tri, x, y, z0 + 1, [C.red, C.cream, C.yellow, C.dkmint][i % 4], { rough: 0.9, ry: 0.1 * Math.sin(i * 3) });
    }
    k.pipe(pts, 0.015, C.paper, { seg: 4, along: 40 });
    k.panel(5, 1, 0, 3.6, -0.02, 0xffffff, { mat: 'sign', uvs: this.sheet.enamel('AWAY', 420, 86, { bg: '#143b34', fg: '#ffe9bd', scale: 0.75 }), ry: Math.PI, rough: 0.3, glow: 0.4 });
    k.panel(2.4, 1.1, 5.4, 2.2, -0.02, 0xffffff, { mat: 'sign', uvs: this.sheet.enamel('AIR: PLEASE REMAIN\nIN THE YARD WHEN\nTHE DOORS ARE OPEN', 380, 174, { bg: '#1c4a66', scale: 0.72 }), ry: Math.PI, rough: 0.3 });
    this.spot('airnotice', p, 5.4, 2.0, -0.1);
    this.lamp(p, 0, 4.4, -2.5, 1.3);
    this.machine(p, 'launch', (m) => {
      m.kit((q) => {
        q.box(1.5, 0.5, 0.9, 0, 0, 0, C.cream, { rough: 0.4 });
        q.box(1.3, 0.5, 0.7, 0, 0.5, 0, C.dkmint, { rough: 0.4, metal: 0.4 });
        q.box(1.4, 0.07, 0.8, 0, 1, 0, C.brass, { metal: 0.9, rough: 0.3 });
        q.panel(1.1, 0.3, 0, 0.74, 0.36, 0xffffff, { mat: 'sign', uvs: this.sheet.enamel('CHOCKS', 260, 70, { bg: '#7d2b1c' }), glow: 0.4 });
      });
      const l = m.part((q) => {
        for (let i = 0; i < 7; i++) q.cyl(0.05, 0.16, 0, i * 0.16, 0, i % 2 ? C.white : C.red, { rough: 0.35 });
        q.cyl(0.05, 0.6, 0, 1.18, 0, C.brass, { lie: 'x', metal: 0.9, rough: 0.25 });
      }, 0, 1, 0);
      m.set = (x) => (l.rotation.x = 0.7 - x * 1.45);
    });
  }

  curio(k, p) {
    const S = this.sheet;
    const title = (y = 4.05, w = 3) => k.panel(w, w * 0.2, 0, y, -0.04, 0xffffff, { mat: 'sign', uvs: S.enamel(SIGNS[p.id], 320, 64, { bg: '#143b34', fg: '#ffe9bd', scale: 0.7 }), ry: Math.PI, rough: 0.3, glow: 0.35 });
    title();
    k.bar([0, 5, -0.2], [0, 5.2, -1.1], 0.03, C.dkmint);
    k.turn([[0.02, 0.24], [0.28, 0], [0.26, 0.01], [0.03, 0.2]], 0, 4.95, -1.15, C.dkmint, { rough: 0.35, seg: 16 });
    k.ball(0.09, 0, 5, -1.15, 0xffc070, { glow: 6, seg: 10, socket: true });
    this.lamp(p, 0, 4.2, -1.7, 1.1);
    this.spot(p.id, p, 0, 1.5, -0.6);
    if (p.id === 'returns') {
      shelves(k, 0, -0.38, 4.6, 3.1, 3, 0, 0.7);
      this.ground.block(p.th, 0, -0.4, 4.8, 1);
      const tags = ['TOO LOUD', 'WANTED FLATTER', 'SMELLS OF GOATS', 'INHABITED', 'INHABITED', 'WRONG SKY', 'INHABITED', 'TOO MANY MONDAYS', 'SHRANK IN WASH'];
      const cols = [0x6b7f4a, 0x9c8a6c, 0x54789a, 0x7c5a44, 0x3f6d62, 0xa8553a, 0x8a96a0, 0x5b5478, 0xb59a5a];
      tags.forEach((t, i) => {
        const x = (i % 3 - 1) * 1.45, y = 0.17 + Math.floor(i / 3) * 0.967, r = t.startsWith('SHRANK') ? 0.09 : 0.29;
        if (t.includes('FLATTER')) k.cyl(0.34, 0.07, x, y + 0.02, -0.46, cols[i], { seg: 28, rough: 0.8 });
        else k.ball(r, x, y + r, -0.46, cols[i], { rough: 0.75, seg: 22 });
        if (!t.includes('FLATTER')) k.ring(r * 1.02, 0.012, x, y + r, -0.46, C.cream, { rx: 0.3 + i, rough: 0.6 });
        k.panel(1.04, 0.2, x + 0.08, y + 0.07, -0.76, 0xffffff, { mat: 'sign', uvs: S.enamel(t, 210, 40, { bg: '#e8dcbd', fg: '#2a2520', border: '#e8dcbd', scale: 0.66 }), ry: Math.PI, rz: (i % 3 - 1) * 0.05, rough: 0.9 });
      });
    } else if (p.id === 'buns') {
      // Built by the trolley in people.js's Siskin; here's the trolley.
      k.at(1.2, 0, -2.4, 0.2, () => {
        k.box(1.9, 0.07, 0.8, 0, 0.88, 0, C.steel, { metal: 0.8, rough: 0.3 });
        k.box(1.9, 0.05, 0.8, 0, 0.4, 0, C.steel, { metal: 0.8, rough: 0.3 });
        for (const x of [-0.88, 0.88]) for (const z of [-0.33, 0.33]) {
          k.cyl(0.03, 1.1, x, 0.1, z, C.steel, { metal: 0.8, rough: 0.3 });
          k.cyl(0.09, 0.05, x, 0.09, z, C.black, { lie: 'x' });
        }
        k.turn([[0, 0], [0.22, 0], [0.24, 0.05], [0.24, 0.5], [0.2, 0.58], [0.06, 0.62], [0.05, 0.7], [0, 0.72]], -0.55, 0.95, 0, C.copper, { metal: 0.9, rough: 0.25 });
        const r = rng(3);
        for (let i = 0; i < 14; i++) k.ball(0.09, 0 + (i % 5) * 0.19, 1.0 + (i > 9 ? 0.11 : 0), -0.2 + Math.floor((i % 10) / 5) * 0.24, [0xb8773a, 0xc58645, 0xa9662e][i % 3], { s: [1, 0.72, 1], rough: 0.5, seg: 14, ry: r() });
        for (let i = 0; i < 5; i++) k.cyl(0.05, 0.1, -0.7 + i * 0.16, 0.45, 0.1, C.white, { rough: 0.3 });
      });
      this.ground.block(p.th, 1.2, -2.4, 2.1, 1, 0.2);
      this.spot('buns', p, 0.6, 1.1, -2.4);
    } else if (p.id === 'museum') {
      k.box(1.2, 1, 1, 0, 0, -0.75, C.dkwood, { rough: 0.4 });
      k.box(1.3, 0.08, 1.1, 0, 1, -0.75, C.brass, { metal: 0.9, rough: 0.3 });
      k.box(1.1, 0.03, 0.9, 0, 1.08, -0.75, 0x5c1f2a, { rough: 1 });
      k.box(1.12, 0.9, 0.92, 0, 1.08, -0.75, 0xffffff, { mat: 'glass', rough: 0.04, bevel: 0 });
      for (const x of [-0.56, 0.56]) for (const z of [-1.21, -0.29]) k.box(0.035, 0.9, 0.035, x, 1.08, z, C.brass, { metal: 0.9, rough: 0.3 });
      k.box(1.18, 0.05, 0.98, 0, 1.98, -0.75, C.brass, { metal: 0.9, rough: 0.3 });
      k.cyl(0.12, 0.05, 0, 1.11, -0.75, 0x7a2c38, { rough: 1, top: 0.1 });
      k.ball(0.055, 0, 1.2, -0.75, 0x4f7f8c, { rough: 0.35, seg: 20, s: [1, 0.93, 1.04] });
      k.ball(0.03, 0.02, 1.222, -0.775, 0x7a8a4a, { rough: 0.8, seg: 12 });
      this.lamp(p, 0, 2.6, -1.2, 0.5, 0xffe0b0);
      k.panel(0.9, 0.3, 0, 0.62, -1.26, 0xffffff, { mat: 'sign', uvs: S.enamel('WORLD Nº 1\nPROTOTYPE. SLEEPS ONE NEWT.', 330, 110, { bg: '#c0913f', fg: '#22180c', scale: 0.6 }), ry: Math.PI, rough: 0.3 });
      this.ground.block(p.th, 0, -0.75, 1.4, 1.2);
      this.spot('museum', p, 0, 1.25, -0.9);
      for (const x of [-1.15, 1.15]) {
        k.cyl(0.04, 0.95, x, 0, -1.7, C.brass, { metal: 0.9, rough: 0.3 });
        k.ball(0.07, x, 0.98, -1.7, C.brass, { metal: 0.9, rough: 0.3 });
      }
      k.pipe([[-1.15, 0.9, -1.7], [0, 0.62, -1.8], [1.15, 0.9, -1.7]], 0.025, 0x8c2b22, { rough: 0.9 });
    } else if (p.id === 'accounts') {
      k.box(2.6, 2.2, 0.3, 0, 1.05, 0.06, C.dkwood, { rough: 0.45 });
      k.box(2.2, 1.75, 0.32, 0, 1.25, 0.055, 0x2c2015, { rough: 1, glow: 0.12 });
      k.box(2.9, 0.09, 0.7, 0, 1.02, -0.3, C.wood, { rough: 0.35 }).box(2.6, 1.02, 0.6, 0, 0, -0.3, C.dkwood, { rough: 0.5 });
      for (const x of [-0.85, 0, 0.85]) k.box(0.7, 0.75, 0.03, x, 0.14, -0.61, C.dkwood, { rough: 0.45, dark: 1.3 });
      for (let i = -4; i <= 4; i++) if (Math.abs(i) > 1) k.cyl(0.018, 1.75, i * 0.25, 1.2, -0.13, C.brass, { metal: 0.9, rough: 0.3 });
      const r = rng(19);
      for (const x of [-1.15, 1.18, 1.0]) for (let i = 0; i < 12; i++) k.box(0.3, 0.02, 0.4, x + r() * 0.04, 1.11 + i * 0.022, -0.32 + r() * 0.03, C.paper, { ry: r() * 0.2, bevel: 0, rough: 0.9 });
      k.turn([[0.09, 0], [0.09, 0.02], [0.05, 0.07], [0.012, 0.09], [0, 0.1]], 0.55, 1.11, -0.42, C.brass, { metal: 0.9, rough: 0.25 });
      this.ground.block(p.th, 0, -0.3, 3, 0.8);
      k.panel(1.4, 0.36, -2.6, 2.2, -0.04, 0xffffff, { mat: 'sign', uvs: S.enamel('INFINITY IS NOT A TOTAL', 330, 84, { bg: '#7d2b1c' }), ry: Math.PI, rough: 0.3 });
    } else if (p.id === 'portraits') {
      this.frames = [];
      for (let i = 0; i < 6; i++) {
        const x = (i - 2.5) * 1.5, y = 2.1 + (i % 2) * 0.24;
        k.box(1.26, 1.26, 0.07, x, y - 0.63, -0.03, C.brass, { metal: 0.85, rough: 0.35 });
        k.box(1.08, 1.08, 0.08, x, y - 0.54, -0.035, C.black, { rough: 0.6 });
        const g = this.frame(p, x, y, -0.085), m = new T.Mesh(new T.PlaneGeometry(1.04, 1.04), lit({ uniforms: { uMap: { value: null }, uOn: { value: 0 } }, fragment: 'uniform sampler2D uMap; uniform float uOn; void main() { vec3 c = mix(vec3(.018, .022, .026), pow(texture(uMap, vUv).rgb, vec3(2.2)) * .9, uOn); col = vec4(applyHaze(c, vWorld), 1.); }' }));
        m.rotation.y = Math.PI;
        g.add(m);
        this.frames.push(m);
      }
    } else if (p.id === 'lost') {
      shelves(k, 0, -0.32, 4, 2.6, 2, 0, 0.6);
      this.ground.block(p.th, 0, -0.35, 4.2, 0.9);
      const y0 = 0.17, y1 = 1.37;
      jar(k, -1.5, y1, -0.4, 0xcfe4ea, 2.2, 0.2);
      k.box(0.9, 0.5, 0.4, -0.3, y1, -0.4, 0x6c8f5a, { rough: 0.95 }).box(0.94, 0.18, 0.44, -0.3, y1, -0.4, 0xc9b487, { rough: 0.95 });
      for (let i = 0; i < 6; i++) k.box(0.9 - i * 0.02, 0.028, 0.42, 1.1, y1 + i * 0.03, -0.4, i % 2 ? 0x9cc4d8 : 0xf0c79a, { bevel: 0.01, rough: 0.8, glow: 0.12 });
      for (let i = 0; i < 11; i++) k.box(0.1, 0.05, 0.17, -1.5 + (i % 6) * 0.2, y0 + Math.floor(i / 6) * 0.06, -0.38, [C.red, C.dkmint, C.wood, C.blue][i % 4], { ry: i, rough: 0.95 });
      k.turn([[0, 0], [0.05, 0], [0.045, 0.7], [0.02, 0.78], [0, 0.78]], 0.7, y0, -0.35, C.black, { rz: 0.14, rough: 0.6 });
      k.ball(0.22, 1.4, y0 + 0.22, -0.4, 0xc7a24a, { seg: 18, rough: 0.5 });
      k.box(0.5, 0.36, 0.34, 0.15, y0, -0.4, C.dkwood, { rough: 0.6 });
    }
  }

  /** Bits and pieces along the deck. */
  furniture() {
    const k = new Kit(), S = this.sheet, r = rng(99);
    const at = (deg, rad, fn) => {
      const t = deg * Math.PI / 180;
      k.at(...polar(t, rad), t, () => fn(k, t));
    };
    // Works telescope, pointed at next door.
    at(3.3, RI + 0.95, (q, t) => {
      q.turn([[0, 0], [0.24, 0], [0.24, 0.06], [0.07, 0.16], [0.055, 1.2], [0, 1.22]], 0, 0, 0, C.dkmint, { rough: 0.4, metal: 0.4 });
      q.at(0, 1.38, 0, [0.1, 0.75, 0], () => {
        q.cyl(0.1, 0.8, 0, 0, -0.2, C.brass, { lie: 'z', metal: 0.95, rough: 0.22, seg: 20 });
        q.cyl(0.075, 0.5, 0, 0, 0.35, C.brass, { lie: 'z', metal: 0.95, rough: 0.22, seg: 20 });
        q.cyl(0.05, 0.12, 0, 0, 0.62, C.black, { lie: 'z', seg: 16 });
      });
      this.ground.block(t, 0, RI + 0.95 - RO, 0.25);
      this.spots.telescope = new T.Vector3(...polar(t, RI + 0.95, 1.4));
    });
    at(-32.2, RI + 0.24, (q, t) => {
      q.panel(1, 0.46, 0, 0.86, 0.06, 0xffffff, { mat: 'sign', uvs: S.enamel('THIS GALLERY WAS\nOPENED BY O. OKE', 260, 120, { bg: '#c0913f', fg: '#22180c', sub: 'who then went back for the instructions', scale: 0.5 }), rough: 0.3 });
      this.spots.plate = new T.Vector3(...polar(t, RI + 0.3, 0.9));
    });
    const sign = (deg, text, w, h, bg, y = 2.3) => at(deg, RO, (q) => q.panel(w, h, 0, y, -0.05, 0xffffff, { mat: 'sign', uvs: S.enamel(text, w * 150, h * 150, { bg, scale: 0.7 }), ry: Math.PI, rough: 0.3 }));
    for (const [deg, text, w, h, bg] of WALL_SIGNS) sign(deg, text, w, h, bg, deg === 18.7 ? 2.5 : 2.4);
    this.spots.incident = new T.Vector3(...polar(29.2 * Math.PI / 180, RO - 0.2, 2));
    // Clutter by the wall and the rail: crates, barrels, benches.
    for (const [deg, side] of [[-33.2, 0], [-27, 1], [-23.3, 0], [-18.4, 1], [-15.7, 0], [-8.8, 1], [-4.8, 0], [-0.6, 1], [3.4, 0], [7.8, 1], [11, 0], [15, 1], [18.9, 0], [22.4, 1], [28.2, 1], [33.4, 0]]) {
      const rad = side ? RI + 1.3 : RO - 1;
      at(deg, rad, (q, t) => {
        const kind = Math.floor(r() * 4);
        if (kind === 0) {
          crate(q, 0, 0, 1.1, 0.85, r() - 0.5);
          crate(q, 0.15, 0, 0.7, 0.5, r());
          crate(q, -1.1, 0.1, 0.8, 0.6, r() - 0.5, 0x9a7448);
        } else if (kind === 1) {
          barrel(q, 0, 0, 0.34, 0.95, C.red);
          barrel(q, -0.8, 0.12, 0.34, 0.95, C.dkmint);
          barrel(q, -0.35, side ? 0.7 : -0.7, 0.34, 0.95, C.blue);
        } else if (kind === 2) {
          q.box(2, 0.08, 0.5, 0, 0.46, 0, C.wood, { rough: 0.45 });
          for (const x of [-0.8, 0.8]) q.box(0.08, 0.46, 0.42, x, 0, 0, C.dkmint, { rough: 0.4, metal: 0.4 });
        } else {
          // Coiled hose.
          for (let i = 0; i < 4; i++) q.ring(0.5 - i * 0.03, 0.055, 0, 0.06 + i * 0.1, 0, C.red, { rx: Math.PI / 2, rough: 0.7, seg: 28 });
          barrel(q, 1, 0, 0.34, 0.95, C.yellow);
        }
        this.ground.block(t, -0.2, rad - RO, 2.1, 1.1);
      });
    }
    // Arrows on the yellow line.
    for (const p of PLACES) {
      const t = p.th - 0.006;
      k.at(...polar(t, RO - 5.21, 0.016), t, () => {
        const tri = new T.BufferGeometry();
        tri.setAttribute('position', new T.Float32BufferAttribute([0, 0, -0.32, 0, 0, 0.32, 0.6, 0, 0], 3));
        tri.setAttribute('normal', new T.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
        tri.setIndex([0, 1, 2]);
        k.add(tri, 0, 0, 0, C.yellow, { rough: 0.6 });
      });
    }
    this.root.add(k.build());
  }

  /** The working part of a pulpit, standing at its far end and facing back at you. */
  machine(p, id, build) {
    const g = this.frame(p, 0, 0, RI - RO - PULPIT.d + 0.85), gallery = this;
    const m = {
      g,
      kit(fn) {
        const k = new Kit();
        fn(k);
        g.add(k.build());
      },
      part(fn, x, y, z) {
        const k = new Kit(), h = new T.Group();
        fn(k);
        h.add(k.build());
        h.position.set(x, y, z);
        g.add(h);
        return h;
      },
      dial(x, y, z, lo, hi) {
        const k = new Kit();
        k.bar([x, 0, z], [x, y, z], 0.03, C.dkmint, { metal: 0.4 });
        k.cyl(0.24, 0.07, x, y, z, C.brass, { lie: 'z', metal: 0.95, rough: 0.3, seg: 30 });
        k.panel(0.42, 0.42, x, y, z + 0.037, 0xffffff, {
          mat: 'sign', glow: 0.35, rough: 0.4, uvs: gallery.sheet.put(150, 150, (c) => {
            c.fillStyle = '#2a2218';
            c.fillRect(0, 0, 150, 150);
            c.fillStyle = '#efe4c8';
            c.beginPath();
            c.arc(75, 75, 72, 0, 7);
            c.fill();
            c.strokeStyle = c.fillStyle = '#2a2218';
            c.lineWidth = 3;
            for (let i = 0; i <= 10; i++) {
              const a = (-0.75 + i * 0.15) * Math.PI - Math.PI / 2 + Math.PI * 0;
              c.beginPath();
              c.moveTo(75 + Math.cos(a) * 64, 78 + Math.sin(a) * 64);
              c.lineTo(75 + Math.cos(a) * 54, 78 + Math.sin(a) * 54);
              c.stroke();
            }
            c.textAlign = 'center';
            c.font = '13px "Hammersmith One"';
            c.fillText(lo, 40, 134, 56);
            c.fillText(hi, 110, 134, 56);
          }),
        });
        g.add(k.build());
        const n = m.part((q) => q.box(0.014, 0.17, 0.008, 0, 0, 0, C.red, { bevel: 0, glow: 0.3 }).ball(0.02, 0, 0, 0, C.black, { seg: 8 }), x, y - 0.008, z + 0.05);
        m.show = (v) => (n.rotation.z = (0.75 - v * 1.5) * Math.PI);
        m.show(0);
      },
      set() {}, show() {},
    };
    build(m);
    m.set(0);
    this.machines[id] = m;
    return m;
  }

  update(dt, t) {
    for (const f of this.movers) f(dt, t);
  }
}

export { place };
