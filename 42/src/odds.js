// ODDS: the department that fits coincidences. There's nobody behind the counter, and the machine works by itself.
//
// Pull the lever and something very unlikely happens to the yard for a while; then it's put back, and there's a
// ticket. Nothing here is made until it's wanted, and nothing's left lying about afterwards.
import * as T from '../vendor/three.js';
import { MAKE } from './chances.js';
import { AIR } from './glsl.js';
import { FILM, MATS, TEX, rng } from './gfx.js';
import { C, Kit } from './kit.js';
import { RI, out, place, polar } from './layout.js';
import { CHANCES, ODDITIES, ODD_NOTES } from './script.js';
import { SKIN } from './skins.js';

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const near = (a, b, dt, k) => a + (b - a) * (1 - Math.exp(-dt * k));
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const M = new T.Matrix4(), Q = new T.Quaternion(), S = new T.Vector3(), P = new T.Vector3(), E = new T.Euler();
const TH = place('odds').th;

// ---------------------------------------------------------------- the machine

const LETTERS = ' ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789,.?', ACROSS = 18, CELL = [0.232, 0.38], BACK = 9.75;
const BRASS = { metal: 0.95, rough: 0.24 }, IRON = { metal: 0.5, rough: 0.42 }, COPPER = { metal: 0.9, rough: 0.3 };

/** The letters, two halves to a card, as they'd be printed on the flaps. */
function letters() {
  const c = document.createElement('canvas'), w = 96, h = 152;
  c.width = w * 8;
  c.height = h * 5;
  const g = c.getContext('2d');
  [...LETTERS].forEach((ch, i) => {
    const x = (i % 8) * w, y = Math.floor(i / 8) * h, shade = g.createLinearGradient(0, y, 0, y + h);
    shade.addColorStop(0, '#1d1c1a');
    shade.addColorStop(0.49, '#151413');
    shade.addColorStop(0.5, '#232120');
    shade.addColorStop(1, '#181716');
    g.fillStyle = shade;
    g.fillRect(x, y, w, h);
    g.fillStyle = '#f4e8c6';
    g.font = `${h * 0.86}px "Hammersmith One", "Gill Sans", sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    g.save();
    g.translate(x + w / 2, y + h * 0.80);
    g.scale(Math.min(1, w * 0.8 / Math.max(1, g.measureText(ch).width)), 1);
    g.fillText(ch, 0, 0);
    g.restore();
  });
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Rows of split flaps. Each letter is four half cards: what's behind the top, what's still at the bottom, and both sides of the one falling. */
class Flaps {
  constructor(rows) {
    this.n = rows * ACROSS;
    this.g = new T.Group();
    this.at = Array.from({ length: this.n }, (_, i) => ({ x: (i % ACROSS - (ACROSS - 1) / 2) * (CELL[0] + 0.012), y: -Math.floor(i / ACROSS) * (CELL[1] + 0.07), now: 0, next: 0, to: 0, k: 0, rate: 1, wait: 0 }));
    const m = new T.MeshStandardMaterial({ map: letters(), roughness: 0.62, metalness: 0, side: T.DoubleSide });
    m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aCell;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = aCell.xy + uv * aCell.zw;');
    };
    this.half = [1, -1].map((s) => {
      const p = new T.PlaneGeometry(CELL[0], CELL[1] / 2 - 0.003);
      p.translate(0, s * CELL[1] / 4, 0);
      const mesh = new T.InstancedMesh(p, m, this.n * 2);
      this.cells = new T.InstancedBufferAttribute(new Float32Array(this.n * 8), 4);
      p.setAttribute('aCell', this.cells);
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.receiveShadow = true;
      this.g.add(mesh);
      return { mesh, cells: this.cells };
    });
    this.busy = 0;
    for (let i = 0; i < this.n; i++) this.lay(i);
    this.sent();
  }

  /** Where a letter's top or bottom half is on the sheet. */
  put(cells, i, ch, top) {
    const u = (ch % 8) / 8, v = 1 - (Math.floor(ch / 8) + (top ? 0.5 : 1)) / 5;
    cells.setXYZW(i, u + 0.0015, v, 1 / 8 - 0.003, 0.1);
  }

  lay(i) {
    const c = this.at[i], [top, low] = this.half, a = c.k * Math.PI;
    const at = (mesh, j, turn, z) => mesh.setMatrixAt(j, M.compose(P.set(c.x, c.y, z), Q.setFromEuler(E.set(turn, 0, 0)), S.set(1, 1, 1)));
    this.put(top.cells, i * 2, c.next, true);
    this.put(low.cells, i * 2, c.now, false);
    this.put(top.cells, i * 2 + 1, c.now, true);
    this.put(low.cells, i * 2 + 1, c.next, false);
    at(top.mesh, i * 2, 0, 0);
    at(low.mesh, i * 2, 0, 0);
    // The falling one: its front as far as flat out, and after that its back.
    at(top.mesh, i * 2 + 1, a < Math.PI / 2 ? a : 0, a < Math.PI / 2 ? 0.004 : -0.002);
    at(low.mesh, i * 2 + 1, a >= Math.PI / 2 ? a - Math.PI : 0, a >= Math.PI / 2 ? 0.004 : -0.002);
  }

  sent() {
    for (const h of this.half) h.mesh.instanceMatrix.needsUpdate = h.cells.needsUpdate = true;
  }

  /** Set it going towards some words. It goes through the alphabet to get there, like everybody else. */
  show(lines, quick = false, rnd = Math.random) {
    lines.forEach((line, r) => {
      const pad = Math.floor((ACROSS - line.length) / 2);
      for (let j = 0; j < ACROSS; j++) {
        const c = this.at[r * ACROSS + j];
        c.to = Math.max(0, LETTERS.indexOf(line[j - pad] ?? ' '));
        c.rate = 17 + rnd() * 5;
        c.wait = quick ? 0 : j * 0.045 + r * 0.28 + rnd() * 0.12;
        // No more than it takes to look busy.
        const far = (c.to - c.now + LETTERS.length) % LETTERS.length;
        if (far > 22) c.now = c.next = (c.to - 14 - Math.floor(rnd() * 8) + LETTERS.length * 2) % LETTERS.length;
        if (quick) Object.assign(c, { now: c.to, next: c.to, k: 0 });
        this.lay(r * ACROSS + j);
      }
    });
    this.sent();
    this.busy = quick ? 0 : 1;
  }

  /** How many have landed since last time. */
  update(dt) {
    if (!this.busy) return 0;
    let going = 0, fell = 0;
    this.at.forEach((c, i) => {
      if (c.now === c.to && !c.k) return;
      going++;
      if ((c.wait -= dt) > 0) return;
      if (!c.k) c.next = (c.now + 1) % LETTERS.length;
      c.k += dt * c.rate;
      if (c.k >= 1) {
        c.now = c.next;
        c.k = 0;
        fell++;
      }
      this.lay(i);
    });
    this.sent();
    this.busy = going;
    return fell;
  }
}

const gauge = (k, x, y, z, r, face) => {
  k.cyl(r, 0.09, x, y, z, C.brass, { lie: 'z', ...BRASS, seg: 32 });
  k.ring(r * 0.96, r * 0.07, x, y, z + 0.045, C.brass, { ...BRASS, seg: 32 });
  k.panel(r * 1.78, r * 1.78, x, y, z + 0.05, 0xffffff, { mat: 'sign', uvs: face, rough: 0.5, glow: 0.10 });
};

/** Everything in the shop that stays put, and the parts that don't. `G` is the gallery. */
export function oddsShop(G, k, p) {
  const sheet = G.sheet, W = 7.75;
  G.box(k, p, { dim: 0.8, lampColor: 0xffc890, wall: 0xc9bfa6 });
  const m = (G.odds = { parts: {}, spin: 0, speed: 0.25, want: 0.25, glow: 0.3, wantGlow: 0.3, needle: [0.1, 0.1, 0.1], wantNeedle: [0.12, 0.08, 0.1], lamp: [0, 0], lever: 0, wantLever: 0, ticket: 0 });
  // Facing you as you come in: +x to your right, +z towards you.
  const face = (g) => {
    const at = G.frame(p, 0, 0, BACK);
    at.rotation.y = p.th + Math.PI;
    at.add(g);
    return at;
  };
  const part = (id, x, y, z, fn, turn = 0) => {
    const q = new Kit(), g = new T.Group();
    fn(q);
    g.add(q.build());
    g.position.set(x, y, z);
    g.rotation.y = turn;
    m.parts[id] = g;
    return g;
  };
  const moving = new T.Group();
  k.at(0, 0, BACK, Math.PI, () => {
    // What it stands on.
    k.box(9.6, 0.16, 3.1, 0, 0, 0.12, C.iron, { ...IRON, bevel: 0.04 });
    k.box(9.3, 0.42, 2.7, 0, 0.16, 0, C.dkmint, { ...IRON, metal: 0.35, bevel: 0.05 });
    k.box(9.4, 0.06, 2.8, 0, 0.58, 0, C.brass, { ...BRASS, bevel: 0.02 });
    for (let i = 0; i < 24; i++) k.ball(0.028, -4.45 + i * 0.387, 0.37, 1.355, C.brass, { ...BRASS, seg: 10 });
    for (const x of [-3.1, 0, 3.1]) k.panel(1.9, 0.2, x, 0.37, 1.357, C.brass, { ...BRASS, dark: 0.7 });
    // Four columns, and what they hold up.
    for (const x of [-4.4, -1.72, 1.72, 4.4]) {
      k.turn([[0.30, 0], [0.30, 0.10], [0.24, 0.14], [0.26, 0.22], [0.19, 0.30], [0.17, 0.5], [0.145, 2.55], [0.17, 2.62], [0.15, 2.68], [0.25, 2.86], [0.27, 2.96], [0, 2.96]], x, 0.62, 0.55, C.dkmint, { ...IRON, seg: 28 });
      k.ring(0.185, 0.03, x, 1.1, 0.55, C.brass, { rx: Math.PI / 2, ...BRASS, seg: 24 }).ring(0.18, 0.028, x, 3.16, 0.55, C.brass, { rx: Math.PI / 2, ...BRASS, seg: 24 });
      for (let i = 0; i < 9; i++) k.bar([x + Math.cos(i * 0.698) * 0.172, 1.2, 0.55 + Math.sin(i * 0.698) * 0.172], [x + Math.cos(i * 0.698) * 0.152, 3.1, 0.55 + Math.sin(i * 0.698) * 0.152], 0.012, C.brass, BRASS);
    }
    k.box(9.5, 0.26, 1.0, 0, 3.58, 0.5, C.dkmint, { ...IRON, bevel: 0.05 });
    k.box(9.7, 0.07, 1.16, 0, 3.84, 0.5, C.brass, { ...BRASS, bevel: 0.02 });
    // The cabinet with the odds in it.
    k.box(5.0, 1.14, 0.5, 0, 3.92, 0.55, C.dkwood, { rough: 0.3, bevel: 0.05 });
    k.box(4.62, 0.98, 0.02, 0, 4.0, 0.80, 0x0b0b0c, { rough: 0.7, bevel: 0 });
    for (const [x, y, w, h] of [[0, 3.945, 4.86, 0.07], [0, 4.955, 4.86, 0.07], [-2.39, 3.945, 0.07, 1.08], [2.39, 3.945, 0.07, 1.08]]) k.box(w, h, 0.12, x, y, 0.83, C.brass, { ...BRASS, bevel: 0.02 });
    k.at(0, 5.06, 0.55, 0, () => {
      k.box(5.2, 0.09, 0.62, 0, 0, 0, C.brass, { ...BRASS, bevel: 0.03 });
      k.cyl(0.62, 0.42, 0, 0.02, 0, C.dkwood, { lie: 'z', rough: 0.3, seg: 40 });
      k.ring(0.6, 0.035, 0, 0.04, 0.22, C.brass, { ...BRASS, seg: 40 });
      for (const s of [-1, 1]) k.turn([[0, 0], [0.11, 0], [0.12, 0.05], [0.06, 0.1], [0.11, 0.2], [0.07, 0.31], [0, 0.36]], s * 2.4, 0.09, 0, C.brass, { ...BRASS, seg: 20 });
    });
    k.panel(0.84, 0.25, 0, 5.345, 0.768, 0xffffff, { mat: 'sign', uvs: sheet.enamel('OKE’S PATENT', 168, 50, { bg: '#c0913f', fg: '#22180c', scale: 0.7 }), rough: 0.3 });
    // Two lamps, to say where to look.
    for (const [i, s, text] of [[0, -1, 'BEHIND YOU'], [1, 1, 'IN HERE']]) {
      k.box(1.5, 0.44, 0.24, s * 3.5, 4.2, 0.55, C.black, { rough: 0.4, bevel: 0.03 });
      k.box(1.6, 0.05, 0.36, s * 3.5, 4.64, 0.58, C.brass, BRASS);
      const uvs = sheet.enamel(text, 260, 72, { bg: '#5d2113', fg: '#ffdf9c', border: '#5d2113', scale: 0.6 });
      m.parts[`say${i}`] = new T.Mesh(new T.PlaneGeometry(1.4, 0.36), new T.MeshStandardMaterial({ map: sheet.tex, roughness: 0.35, emissive: 0xffb060, emissiveMap: sheet.tex, emissiveIntensity: 0 }));
      const g = m.parts[`say${i}`].geometry, uv = g.attributes.uv;
      for (let j = 0; j < 4; j++) uv.setXY(j, uvs[0] + uv.getX(j) * (uvs[2] - uvs[0]), uvs[1] + uv.getY(j) * (uvs[3] - uvs[1]));
      m.parts[`say${i}`].position.set(s * 3.5, 4.42, 0.675);
      moving.add(m.parts[`say${i}`]);
    }
    // Pipes up the back, longest in the middle, like something in a church.
    for (let i = 0; i < 15; i++) {
      const x = -4.2 + i * 0.6, h = 3.3 + 1.6 * Math.cos((i - 7) / 7 * 1.35) + (i % 2) * 0.16, r = 0.13 + 0.05 * Math.cos((i - 7) / 5);
      k.cyl(r, h, x, 0.62, -0.95, i % 3 === 1 ? C.copper : C.brass, { ...(i % 3 === 1 ? COPPER : BRASS), seg: 20 });
      k.ring(r, 0.02, x, 0.62 + h, -0.95, C.brass, { rx: Math.PI / 2, ...BRASS, seg: 20 });
      k.cyl(r * 0.8, 0.02, x, 0.61 + h, -0.95, C.black, { seg: 16 });
      k.box(r * 0.9, 0.09, 0.03, x, 1.25, -0.95 + r, C.black, { bevel: 0.01 });
    }
    k.box(9, 0.14, 0.1, 0, 2.3, -0.75, C.dkwood, { rough: 0.35 });
    // An engine, on the left, with nothing driving it.
    k.box(1.7, 0.34, 0.6, -3.05, 0.62, 0.95, C.iron, IRON);
    k.cyl(0.25, 0.78, -2.15, 1.17, 0.95, C.dkmint, { lie: 'x', ...IRON, seg: 30 });
    for (const x of [-2.55, -1.76]) k.cyl(0.29, 0.07, x, 1.17, 0.95, C.brass, { lie: 'x', ...BRASS, seg: 30 });
    for (let i = 0; i < 8; i++) k.ball(0.022, -2.6, 1.17 + Math.cos(i * 0.785) * 0.25, 0.95 + Math.sin(i * 0.785) * 0.25, C.steel, { metal: 0.9, rough: 0.3, seg: 8 });
    for (const y of [0.06, -0.06]) k.bar([-3.15, 1.17 + y * 1.6, 0.95], [-2.55, 1.17 + y * 1.6, 0.95], 0.018, C.steel, { metal: 0.95, rough: 0.2 });
    k.box(0.16, 1.3, 0.34, -3.62, 0.6, 0.28, C.dkmint, IRON);
    k.cyl(0.13, 0.4, -3.62, 1.92, 0.28, C.brass, { lie: 'z', ...BRASS, seg: 24 });
    k.pipe([[-2.0, 1.42, 0.95], [-2.0, 1.75, 0.95], [-1.95, 1.95, 0.6], [-1.2, 2.05, -0.2], [-0.9, 2.6, -0.7]], 0.055, C.copper, COPPER);
    k.pipe([[-2.35, 1.4, 1.0], [-2.35, 1.62, 1.1], [-2.7, 1.7, 1.1], [-2.8, 0.9, 1.2], [-2.8, 0.6, 1.25]], 0.035, C.copper, COPPER);
    // The drum in the middle, and the stand it turns in.
    for (const s of [-1, 1]) {
      k.bar([s * 1.12, 0.62, 1.0], [s * 1.12, 1.95, 0.72], 0.055, C.dkmint, { ...IRON, seg: 12 }).bar([s * 1.12, 0.62, 0.35], [s * 1.12, 1.95, 0.72], 0.055, C.dkmint, { ...IRON, seg: 12 });
      k.cyl(0.15, 0.14, s * 1.12, 1.98, 0.72, C.brass, { lie: 'x', ...BRASS, seg: 28 });
      k.ball(0.075, s * 1.22, 1.98, 0.72, C.brass, { ...BRASS, seg: 16 });
    }
    k.box(1.9, 0.12, 0.7, 0, 0.62, 0.72, C.dkwood, { rough: 0.35 });
    // Valves, on a shelf on the right, warm.
    k.box(2.3, 0.09, 0.5, 3.06, 2.02, 0.72, C.black, { rough: 0.25, bevel: 0.02 });
    k.box(2.36, 0.05, 0.56, 3.06, 1.98, 0.72, C.brass, BRASS);
    for (let i = 0; i < 6; i++) {
      const x = 2.12 + i * 0.376;
      k.cyl(0.10, 0.10, x, 2.11, 0.72, C.black, { rough: 0.3, seg: 20 }).ring(0.105, 0.014, x, 2.21, 0.72, C.brass, { rx: Math.PI / 2, ...BRASS, seg: 20 });
      k.cyl(0.045, 0.3, x, 2.27, 0.72, 0x55585c, { metal: 0.7, rough: 0.5, seg: 12 }).cyl(0.075, 0.015, x, 2.57, 0.72, 0x8c8f93, { metal: 0.8, rough: 0.3, seg: 16 }).cyl(0.075, 0.015, x, 2.25, 0.72, 0x8c8f93, { metal: 0.8, rough: 0.3, seg: 16 });
      for (let j = 0; j < 4; j++) k.bar([x + Math.cos(j * 1.57 + 0.4) * 0.07, 2.24, 0.72 + Math.sin(j * 1.57 + 0.4) * 0.07], [x + Math.cos(j * 1.57 + 0.4) * 0.07, 2.58, 0.72 + Math.sin(j * 1.57 + 0.4) * 0.07], 0.004, C.steel, { metal: 0.9, seg: 5 });
      k.pipe([[x, 2.0, 0.72], [x, 1.86, 0.8], [x + (i - 2.5) * -0.03, 1.72, 0.86]], 0.014, i % 2 ? C.red : C.black, { rough: 0.5, seg: 6 });
    }
    // Three dials that don't go up to likely.
    const dial = (lo, hi, name) => sheet.put(150, 150, (c) => {
      c.fillStyle = '#efe4c8';
      c.fillRect(0, 0, 150, 150);
      c.strokeStyle = c.fillStyle = '#2a2218';
      c.textAlign = 'center';
      for (let i = 0; i <= 20; i++) {
        const a = (-0.75 + i * 0.075) * Math.PI - Math.PI / 2, r = i % 5 ? 58 : 52;
        c.lineWidth = i % 5 ? 1.4 : 3;
        c.beginPath();
        c.moveTo(75 + Math.cos(a) * 66, 75 + Math.sin(a) * 66);
        c.lineTo(75 + Math.cos(a) * r, 75 + Math.sin(a) * r);
        c.stroke();
      }
      c.fillStyle = 'rgba(160,40,30,.8)';
      c.beginPath();
      c.arc(75, 75, 66, 0.02 * Math.PI, 0.25 * Math.PI);
      c.arc(75, 75, 60, 0.25 * Math.PI, 0.02 * Math.PI, true);
      c.fill();
      c.fillStyle = '#2a2218';
      c.font = '13px "Hammersmith One"';
      c.fillText(name, 75, 50, 80);
      c.font = '11px "Hammersmith One"';
      c.fillText(lo, 42, 132, 60);
      c.fillText(hi, 108, 132, 60);
    });
    k.box(2.3, 0.66, 0.1, 3.06, 1.16, 1.02, C.dkwood, { rough: 0.35, bevel: 0.03 });
    [['NO', 'OH', 'CHANCE'], ['FAT', 'SLIM', 'SIZE'], ['YOU’RE', 'JOKING', 'NERVE']].forEach(([a, b, c], i) => gauge(k, 2.36 + i * 0.7, 1.49, 1.09, 0.29, dial(a, b, c)));
    for (const s of [-1, 1]) k.bar([3.06 + s, 0.62, 1.0], [3.06 + s, 1.2, 1.0], 0.04, C.dkmint, IRON);
    k.pipe([[2.36, 1.2, 1.0], [2.36, 0.9, 0.9], [2.1, 0.75, 0.6], [1.4, 0.75, 0.2]], 0.022, C.copper, COPPER).pipe([[3.76, 1.2, 1.0], [3.76, 0.95, 0.9], [4.0, 0.8, 0.4], [4.1, 1.5, -0.4], [4.1, 2.4, -0.7]], 0.022, C.copper, COPPER);
    // Governors stand on top, one each side, and look after themselves.
    for (const x of [-3.62, 2.55]) k.turn([[0.16, 0], [0.16, 0.05], [0.07, 0.1], [0.05, 0.24], [0.022, 0.26], [0.022, 0.95], [0, 0.97]], x === 2.55 ? 3.62 : x, 4.68, 0.62, C.brass, { ...BRASS, seg: 18 });
    // The shaft along the top, with its hangers.
    k.cyl(0.035, 8.6, 0, 3.36, -0.1, C.steel, { lie: 'x', metal: 0.95, rough: 0.2, seg: 14 });
    for (const x of [-4.1, -1.4, 1.4, 4.1]) k.box(0.08, 0.34, 0.12, x, 3.28, -0.1, C.dkmint, IRON);
    // Where tickets come out, and a tray for them.
    k.box(0.62, 0.56, 0.3, -0.02, 0.62, 1.30, C.dkmint, { ...IRON, bevel: 0.04 });
    k.box(0.46, 0.1, 0.05, -0.02, 0.98, 1.455, C.brass, { ...BRASS, bevel: 0.015 });
    k.box(0.36, 0.022, 0.06, -0.02, 1.02, 1.46, C.black, { bevel: 0 });
    k.box(0.5, 0.03, 0.26, -0.02, 0.80, 1.56, C.brass, { ...BRASS, bevel: 0.01 }).box(0.5, 0.08, 0.02, -0.02, 0.80, 1.69, C.brass, { ...BRASS, bevel: 0.008 });
    k.panel(0.44, 0.12, -0.02, 1.12, 1.4535, 0xffffff, { mat: 'sign', uvs: sheet.enamel('TICKETS', 160, 44, { bg: '#143b34', fg: '#ffe9bd', scale: 0.7 }), rough: 0.3 });
  });
  // The lever's on its own, out in front, where you can get at it.
  const L = { x: -1.9, z: 6.1 };
  k.at(L.x, 0, L.z, Math.PI, () => {
    k.box(0.72, 0.10, 1.1, 0, 0, 0, C.iron, IRON).box(0.5, 0.62, 0.8, 0, 0.1, 0, C.dkmint, { ...IRON, bevel: 0.05 });
    k.box(0.54, 0.05, 0.84, 0, 0.72, 0, C.brass, { ...BRASS, bevel: 0.02 });
    for (const s of [-0.13, 0.13]) {
      k.ring(0.46, 0.03, s, 0.72, 0, C.brass, { ry: Math.PI / 2, arc: Math.PI, ...BRASS, seg: 36 });
      for (let i = 1; i < 12; i++) k.box(0.05, 0.03, 0.03, s, 0.72 + Math.sin(i * 0.2618) * 0.49 - 0.015, Math.cos(i * 0.2618) * 0.49, C.brass, { ...BRASS, bevel: 0.005 });
    }
    k.panel(0.44, 0.2, 0, 0.42, 0.402, 0xffffff, { mat: 'sign', uvs: sheet.enamel('PULL\nIF UNSURE', 190, 88, { bg: '#7d2b1c', scale: 0.72 }), rough: 0.3 });
    // A shaft under a brass tread plate, to take the news to the rest of it.
    k.box(0.42, 0.03, 2.4, 0, 0.0, -1.9, C.brass, { ...BRASS, rough: 0.45, dark: 0.7 });
  });
  const lever = new T.Group();
  lever.position.set(...((q) => [q[0], 0.74, q[1]])(out(p.th, L.x, L.z)));
  lever.rotation.y = p.th + Math.PI;
  G.root.add(lever);
  const arm = part('lever', 0, 0, 0, (q) => {
    q.box(0.07, 1.02, 0.075, 0, 0, 0, C.steel, { metal: 0.95, rough: 0.2, bevel: 0.015 });
    q.cyl(0.1, 0.32, 0, 0, 0, C.brass, { lie: 'x', ...BRASS, seg: 24 });
    q.turn([[0, 0], [0.028, 0], [0.034, 0.05], [0.045, 0.16], [0.036, 0.28], [0.05, 0.32], [0, 0.35]], 0, 1.0, 0, C.red, { rough: 0.22, seg: 20 });
    q.ring(0.036, 0.012, 0, 1.0, 0, C.brass, { rx: Math.PI / 2, ...BRASS, seg: 18 });
    q.bar([0, 0.5, 0.05], [0, 1.02, 0.075], 0.008, C.brass, BRASS);
  });
  lever.add(arm);
  G.ground.block(p.th, L.x, L.z, 0.8, 1.2);
  G.ground.block(p.th, 0, BACK - 0.1, 9.7, 3.3);
  G.spot('odds', p, L.x, 1.45, L.z);
  G.spot('oddsticket', p, 0.02, 1.0, BACK - 1.5);

  // The parts that go round.
  part('wheel', -3.62, 1.92, 0.02, (q) => {
    q.ring(1.16, 0.085, 0, 0, 0, C.dkmint, { ...IRON, seg: 72, sides: 12 }).ring(1.16, 0.03, 0, 0, 0.085, C.brass, { ...BRASS, seg: 72 });
    q.cyl(0.2, 0.26, 0, 0, 0, C.dkmint, { lie: 'z', ...IRON, seg: 28 }).cyl(0.08, 0.6, 0, 0, 0.05, C.steel, { lie: 'z', metal: 0.95, rough: 0.2, seg: 20 });
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      q.bar([Math.cos(a) * 0.17, Math.sin(a) * 0.17, 0], [Math.cos(a + 0.12) * 1.1, Math.sin(a + 0.12) * 1.1, 0], 0.042, C.dkmint, { ...IRON, seg: 10 });
    }
    q.cyl(0.055, 0.28, 0.3, 0, 0.44, C.brass, { lie: 'z', ...BRASS, seg: 18 }).box(0.42, 0.13, 0.06, 0.15, -0.065, 0.36, C.steel, { metal: 0.9, rough: 0.3 });
  });
  part('rod', -3.62, 1.92, 0.5, (q) => {
    q.box(1, 0.085, 0.045, 0.5, -0.0425, 0, C.steel, { metal: 0.95, rough: 0.22, bevel: 0.012 });
    for (const x of [0, 1]) q.cyl(0.085, 0.075, x, 0, 0, C.brass, { lie: 'z', ...BRASS, seg: 22 });
  });
  part('cross', -3, 1.17, 0.95, (q) => {
    q.box(0.16, 0.24, 0.2, 0, -0.12, 0, C.brass, { ...BRASS, bevel: 0.02 }).cyl(0.03, 0.7, 0.4, 0, 0, C.steel, { lie: 'x', metal: 0.95, rough: 0.15, seg: 14 });
  });
  part('small', -3.62, 3.36, -0.1, (q) => q.cyl(0.3, 0.16, 0, 0, 0, C.dkwood, { lie: 'x', rough: 0.4, seg: 32 }).ring(0.3, 0.02, 0.08, 0, 0, C.brass, { ry: Math.PI / 2, ...BRASS, seg: 32 }).ring(0.3, 0.02, -0.08, 0, 0, C.brass, { ry: Math.PI / 2, ...BRASS, seg: 32 }).box(0.17, 0.5, 0.06, 0, -0.25, 0, C.brass, { ...BRASS }));
  for (const i of [0, 1]) {
    const g = part(`gov${i}`, i ? 3.62 : -3.62, 5.62, 0.62, (q) => q.ball(0.05, 0, 0.03, 0, C.brass, { ...BRASS, seg: 14 }));
    g.arms = [0, Math.PI].map((a) => {
      const q = new Kit(), h = new T.Group(), t = new T.Group();
      q.bar([0, 0, 0], [0, -0.56, 0], 0.014, C.steel, { metal: 0.9, rough: 0.25 }).ball(0.105, 0, -0.6, 0, C.brass, { ...BRASS, rough: 0.14, seg: 24 });
      h.add(q.build());
      t.rotation.y = a;
      t.add(h);
      g.add(t);
      return h;
    });
    const c = new Kit();
    c.cyl(0.055, 0.12, 0, -0.06, 0, C.brass, { ...BRASS, seg: 20 });
    g.collar = c.build();
    g.add(g.collar);
  }
  // Glass, with every kind of dice in it.
  part('drum', 0, 1.98, 0.72, (q) => {
    for (const s of [-1, 1]) {
      q.ring(0.74, 0.035, s * 0.86, 0, 0, C.brass, { ry: Math.PI / 2, ...BRASS, seg: 48 });
      for (let i = 0; i < 6; i++) q.bar([s * 0.88, 0, 0], [s * 0.86, Math.cos(i * 1.0472) * 0.74, Math.sin(i * 1.0472) * 0.74], 0.018, C.brass, BRASS);
      q.cyl(0.11, 0.08, s * 0.9, 0, 0, C.brass, { lie: 'x', ...BRASS, seg: 24 });
    }
    for (let i = 0; i < 6; i++) q.bar([-0.86, Math.cos(i * 1.0472) * 0.76, Math.sin(i * 1.0472) * 0.76], [0.86, Math.cos(i * 1.0472) * 0.76, Math.sin(i * 1.0472) * 0.76], 0.014, C.brass, BRASS);
    q.cyl(0.735, 1.7, 0, 0, 0, 0xcfe4de, { lie: 'x', mat: 'glass', rough: 0.04, open: true, seg: 48 });
  });
  m.dice = dice(26);
  m.dice.position.set(0, 1.98, 0.72);
  // The valves' glass, and what's glowing in it.
  const glass = new Kit();
  for (let i = 0; i < 6; i++) glass.turn([[0.1, 0], [0.115, 0.08], [0.115, 0.34], [0.085, 0.44], [0.03, 0.49], [0, 0.52]], 2.12 + i * 0.376, 2.2, 0.72, 0xd7e6e4, { mat: 'glass', rough: 0.04, seg: 24 });
  const hot = new Kit();
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) hot.bar([2.12 + i * 0.376 + s * 0.052, 2.3, 0.72], [2.12 + i * 0.376 + s * 0.052, 2.54, 0.72], 0.0065, 0xffffff, { seg: 6 });
  m.hot = new T.MeshBasicMaterial({ color: 0xff8a30 });
  m.parts.hot = new T.Mesh(hot.geometry('plain'), m.hot);
  const hands = [0, 1, 2].map((i) => part(`hand${i}`, 2.36 + i * 0.7, 1.49, 1.152, (q) => q.box(0.012, 0.22, 0.006, 0, 0, 0, C.black, { bevel: 0 }).ball(0.022, 0, 0, 0, C.brass, { ...BRASS, seg: 10 })));
  m.flaps = new Flaps(2);
  m.flaps.g.position.set(0, 4.69, 0.835);
  m.flaps.show(['ANYTHING ELSE', 'PULL IF UNSURE'], true);
  // One ticket, that's a different one every time.
  m.parts.ticket = new T.Mesh(new T.PlaneGeometry(0.3, 0.15), new T.MeshStandardMaterial({ color: 0xe9dcb4, roughness: 0.85, side: T.DoubleSide }));
  m.parts.ticket.position.set(-0.02, 1.0, 1.5);
  m.parts.ticket.visible = false;
  m.parts.ticket.castShadow = true;
  // The belt from the big wheel up to the shaft.
  const belt = new Kit();
  for (const s of [-1, 1]) belt.bar([-3.62 + s * 1.2, 2.1, -0.09], [-3.62 + s * 0.28, 3.3, -0.09], 0.075, 0x3a2a1c, { square: true, rough: 0.8, dark: 0.9 });
  moving.add(...['wheel', 'rod', 'cross', 'small', 'gov0', 'gov1', 'drum', 'hot', 'ticket'].map((id) => m.parts[id]), ...hands, m.flaps.g, m.dice, glass.build({ cast: false }), belt.build());
  face(moving);

  // The counter, and whoever isn't behind it.
  k.at(4.6, 0, 2.5, 0, () => {
    k.box(3.4, 0.96, 0.62, 0, 0, 0, C.dkwood, { rough: 0.5, shade: 0.25 });
    k.box(3.6, 0.07, 0.84, 0, 0.96, 0, C.wood, { rough: 0.3 });
    for (let i = 0; i < 5; i++) k.box(0.56, 0.7, 0.03, -1.32 + i * 0.66, 0.13, -0.32, C.wood, { rough: 0.45, bevel: 0.03 });
    k.box(3.5, 0.03, 0.03, 0, 0.93, -0.42, C.brass, BRASS);
    // The card, the bell, the tea, and the crossword.
    k.at(-0.5, 1.03, -0.16, [-0.24, 0.12, 0], () => {
      k.panel(0.86, 0.5, 0, 0.25, 0, 0xffffff, { mat: 'sign', uvs: sheet.paper(['# BACK IN', '# FIVE MINUTES', '', 'or possibly before'], 250, 146, { px: 21, bg: '#efe6cc' }), ry: Math.PI, rough: 0.9 });
      k.bar([0.2, 0.02, 0.02], [0.2, 0.3, 0.14], 0.006, C.wood);
    });
    k.turn([[0, 0], [0.085, 0], [0.085, 0.015], [0.03, 0.02]], 0.35, 1.03, -0.2, C.dkwood, { seg: 24 }).turn([[0.078, 0.02], [0.074, 0.05], [0.05, 0.075], [0, 0.085]], 0.35, 1.03, -0.2, C.brass, { ...BRASS, rough: 0.12, seg: 28 }).ball(0.012, 0.35, 1.122, -0.2, C.brass, { ...BRASS, seg: 8 });
    cup(k, 0.85, 1.03, 0.02, 1);
    k.box(0.42, 0.012, 0.3, 1.32, 1.03, 0.05, C.paper, { ry: 0.3, rough: 0.9, bevel: 0 }).box(0.42, 0.012, 0.3, 1.33, 1.042, 0.06, 0xd9cfba, { ry: 0.26, rough: 0.9, bevel: 0 }).cyl(0.006, 0.17, 1.3, 1.062, 0.02, C.yellow, { lie: 'x', ry: 0.5, seg: 6 });
    // A chair, pushed back.
    k.at(0.5, 0, 1.05, 2.7, () => {
      k.box(0.46, 0.05, 0.44, 0, 0.45, 0, C.wood, { rough: 0.4 });
      for (const x of [-0.19, 0.19]) for (const z of [-0.18, 0.18]) k.bar([x, 0.45, z], [x * 1.12, 0, z * 1.15], 0.022, C.wood);
      for (const x of [-0.19, -0.065, 0.065, 0.19]) k.bar([x, 0.48, 0.2], [x * 1.06, 0.95, 0.3], 0.014, C.wood);
      k.box(0.46, 0.11, 0.03, 0, 0.92, 0.3, C.wood, { rough: 0.4 });
      k.ball(0.2, 0, 0.49, 0, C.red, { s: [1, 0.16, 1], rough: 0.95, skin: SKIN.rubber });
    });
  });
  G.ground.block(p.th, 4.6, 2.5, 3.6, 0.84);
  G.ground.block(p.th, 5.1, 3.55, 0.3);
  G.spot('oddscard', p, 4.1, 1.25, 2.3);
  G.steam = steam([[...((q) => [q[0], 1.13, q[1]])(out(p.th, 5.45, 2.52))]]);
  G.root.add(G.steam);

  // Chances, in jars, by size.
  const side = W - 0.02, jars = [['SLIM', 0x9fb8a4, 0.5], ['FAT', 0xc29a4e, 1.5], ['NO', 0x20242a, 1], ['HALF A', 0x8c5a3c, 1], ['LAST', 0xb7c3cc, 1], ['SPORTING', 0x4f7a5a, 1.1], ['OFF', 0x7b6a9a, 1], ['SECOND', 0xa8553a, 1]];
  k.at(side, 0, 7.4, -Math.PI / 2, () => {
    for (const y of [1.55, 2.35]) k.box(2.9, 0.05, 0.3, 0, y, 0.12, C.wood, { rough: 0.5 }).box(0.05, 0.2, 0.24, -1.2, y - 0.2, 0.12, C.dkwood).box(0.05, 0.2, 0.24, 1.2, y - 0.2, 0.12, C.dkwood);
    jars.forEach(([name, hue, w], i) => {
      const x = -1.14 + (i % 4) * 0.76, y = i < 4 ? 2.4 : 1.6;
      k.turn([[0, 0], [0.12 * w, 0], [0.13 * w, 0.03], [0.13 * w, 0.3], [0.09 * w, 0.37], [0.09 * w, 0.4]], x, y, 0.12, 0xcfdcd6, { mat: 'glass', rough: 0.05, seg: 24 });
      k.cyl(0.112 * w, name === 'NO' ? 0.002 : 0.22, x, y + 0.015, 0.12, hue, { rough: 0.35, seg: 24 }).cyl(0.098 * w, 0.05, x, y + 0.39, 0.12, C.brass, { ...BRASS, seg: 24 });
      k.panel(0.26, 0.09, x, y + 0.2, 0.12 + 0.14 * Math.max(w, 0.95), 0xffffff, { mat: 'sign', uvs: sheet.enamel(name, 120, 42, { bg: '#e8dcbd', fg: '#2a2520', border: '#8a7a5a', scale: 0.62 }), rough: 0.9 });
    });
    k.panel(1.5, 0.34, 0, 3.1, 0.03, 0xffffff, { mat: 'sign', uvs: sheet.enamel('CHANCES', 260, 60, { bg: '#143b34', fg: '#ffe9bd', scale: 0.7 }), rough: 0.3 });
  });
  k.at(-side, 0, 4.6, Math.PI / 2, () => {
    k.panel(2.2, 0.95, 0, 2.6, 0.03, 0xffffff, { mat: 'sign', uvs: sheet.enamel('IT COULD\nHAPPEN TO YOU', 330, 142, { bg: '#7d2b1c', sub: 'and has', scale: 0.52 }), rough: 0.3 });
    // Pigeonholes, for tickets that haven't happened yet.
    k.box(3.2, 1.3, 0.03, 0, 0.7, 0.02, C.dkwood, { rough: 0.7 });
    for (let i = 0; i <= 8; i++) k.box(0.03, 1.3, 0.26, -1.6 + i * 0.4, 0.7, 0.14, C.wood, { rough: 0.5, bevel: 0.005 });
    for (let i = 0; i <= 5; i++) k.box(3.23, 0.03, 0.26, 0, 0.69 + i * 0.26, 0.14, C.wood, { rough: 0.5, bevel: 0.005 });
    const r = rng(41);
    for (let i = 0; i < 40; i++) if (r() < 0.62) k.box(0.22 + r() * 0.1, 0.02 + r() * 0.15, 0.2, -1.4 + (i % 8) * 0.4 + (r() - 0.5) * 0.05, 0.722 + Math.floor(i / 8) * 0.26, 0.15 + r() * 0.03, [C.paper, 0xd8c9a4, 0xe6cfc4][i % 3], { rough: 0.95, bevel: 0.002 });
  });
  G.ground.block(p.th, -side + 0.15, 4.6, 0.4, 3.3);
  G.movers.push((dt) => turn(m, dt));
  turn(m, 0);
}

/** Dice of all sorts, going over and over in the drum without ever hitting each other. */
function dice(n) {
  const r = rng(5), k = new Kit(), g = new T.Group();
  k.box(0.13, 0.13, 0.13, 0, -0.065, 0, 0xffffff, { rough: 0.22, bevel: 0.02 });
  const pip = (x, y, z, rx, ry) => k.cyl(0.013, 0.004, x, y, z, 0x101010, { rx, ry, seg: 10, rough: 0.5 });
  pip(0, 0.063, 0, 0, 0);
  for (const s of [-1, 1]) pip(s * 0.03, -0.0665, s * 0.03, 0, 0);
  for (const s of [-1, 0, 1]) k.add(new T.CylinderGeometry(0.013, 0.013, 0.004, 10), 0.0655, s * 0.033, s * 0.033, 0x101010, { rz: Math.PI / 2 });
  for (const s of [-1, 1]) for (const t of [-1, 1]) k.add(new T.CylinderGeometry(0.013, 0.013, 0.004, 10), s * 0.032, t * 0.032, 0.0655, 0x101010, { rx: Math.PI / 2 }).add(new T.CylinderGeometry(0.013, 0.013, 0.004, 10), -0.0655, s * 0.032, t * 0.032, 0x101010, { rz: Math.PI / 2 });
  const m = new T.InstancedMesh(k.geometry('plain'), MATS.plain, n), c = new T.Color();
  g.at = Array.from({ length: n }, (_, i) => {
    m.setColorAt(i, c.set([0xe9e0cb, 0xe9e0cb, 0xa3281c, 0xe9e0cb, 0x1f4a43, 0xd6b25a][i % 6]));
    return { x: (r() - 0.5) * 1.35, a: r() * 6.28, d: 0.42 + r() * 0.2, s: 0.8 + r() * 0.5, v: 0, up: 0, spin: V(r() - 0.5, r() - 0.5, r() - 0.5).normalize(), t: r() * 6 };
  });
  m.frustumCulled = false;
  g.mesh = m;
  g.add(m);
  return g;
}

/** Everything that moves, whichever way it's moving. */
function turn(m, dt) {
  const q = m.parts;
  m.speed = near(m.speed, m.want, dt, m.want > m.speed ? 1.1 : m.brake ?? 1.6);
  m.spin += dt * m.speed * 5;
  const a = m.spin, v = m.speed;
  q.wheel.rotation.z = a;
  q.small.rotation.x = a * 3.7;
  // Crank, rod and crosshead, properly worked out, because somebody will check.
  const r = 0.3, l = 1.0, px = Math.cos(a) * r, py = Math.sin(a) * r, dy = 1.17 - 1.92 - py, x = px + Math.sqrt(Math.max(0.01, l * l - dy * dy));
  q.rod.position.set(-3.62 + px, 1.92 + py, 0.5);
  q.rod.rotation.z = Math.atan2(dy, x - px);
  q.cross.position.x = -3.62 + x;
  for (const i of [0, 1]) {
    const g = q[`gov${i}`], w = clamp(0.22 + v * 0.62, 0, 1.25);
    g.rotation.y = a * (i ? -2.4 : 2.4);
    for (const h of g.arms) h.rotation.z = w;
    g.collar.position.y = -0.62 * Math.cos(w) * 0.9 + 0.02;
  }
  const d = m.dice, turnD = a * 0.8;
  q.drum.rotation.x = turnD;
  // Up the side with the drum, over, and down through the middle.
  d.at.forEach((o, i) => {
    o.t += dt * (0.12 + v * 1.35) * (0.8 + 0.4 * (i % 5) / 4);
    const u = (o.t * 0.5) % 1, lift = smooth(0, 0.62, u), fall = clamp((u - 0.62) / 0.38), top = clamp(v * 1.1, 0.12, 1);
    const A = -Math.PI / 2 - 0.5 + lift * (0.4 + 2.0 * top), z0 = Math.cos(A) * o.d, y0 = Math.sin(A) * o.d, z = z0 + (Math.cos(-Math.PI / 2 - 0.5) * o.d - z0) * fall, y = y0 + (Math.sin(-Math.PI / 2 - 0.5) * o.d - y0) * fall * fall;
    Q.setFromAxisAngle(o.spin, o.t * 5 + o.a);
    d.mesh.setMatrixAt(i, M.compose(P.set(o.x, y, z), Q, S.setScalar(o.s)));
  });
  d.mesh.instanceMatrix.needsUpdate = true;
  m.glow = near(m.glow, m.wantGlow, dt, 2.2);
  m.hot.color.setRGB(5.5 * m.glow, 1.7 * m.glow * (0.4 + 0.6 * m.glow), 0.35 * m.glow * m.glow);
  for (let i = 0; i < 3; i++) {
    m.needle[i] = near(m.needle[i], clamp(m.wantNeedle[i] + Math.sin(a * (0.7 + i * 0.31)) * 0.04 * (0.3 + v)), dt, 3.2);
    q[`hand${i}`].rotation.z = (0.75 - m.needle[i] * 1.5) * Math.PI;
    q[`say${Math.min(i, 1)}`].material.emissiveIntensity = m.lamp[Math.min(i, 1)] * 2.6 * AIR.uLamps.value;
  }
  m.lever = near(m.lever, m.wantLever, dt, m.wantLever ? 9 : 2.6);
  q.lever.rotation.x = -0.62 + m.lever * 1.35;
  const t = q.ticket;
  t.visible = m.ticket > 0.01;
  t.position.set(-0.02, 1.02 - 0.10 * smooth(0.6, 1, m.ticket), 1.40 + 0.17 * smooth(0, 0.7, m.ticket));
  t.rotation.x = -0.15 - 0.95 * smooth(0.4, 1, m.ticket);
}

/** A cup of tea, on its saucer. */
export function cup(k, x, y, z, s = 1, turnY = 0.6) {
  const o = { rough: 0.09, seg: 32, skin: SKIN.smooth }, W = 0xe9e4d6;
  k.at(x, y, z, turnY, () => {
    const at = (l) => l.map(([a, b]) => [a * s, b * s]);
    k.turn(at([[0, 0.004], [0.04, 0.004], [0.044, 0], [0.05, 0.004], [0.078, 0.016], [0.082, 0.021], [0.079, 0.022], [0.05, 0.011], [0, 0.009]]), 0, 0, 0, W, o);
    k.turn(at([[0, 0.012], [0.024, 0.012], [0.027, 0.016], [0.024, 0.021], [0.036, 0.032], [0.046, 0.054], [0.0495, 0.078], [0.0482, 0.0785], [0.044, 0.055], [0.034, 0.034], [0, 0.03]]), 0, 0, 0, W, o);
    k.turn(at([[0.0495, 0.071], [0.0503, 0.0712], [0.0506, 0.0745], [0.0499, 0.0748]]), 0, 0, 0, 0x2b4f86, o);
    k.ring(0.017 * s, 0.0042 * s, 0.056 * s, 0.05 * s, 0, W, { ...o, seg: 20, sides: 8, s: [1, 1.15, 1] });
    k.cyl(0.046 * s, 0.0006, 0, 0.067 * s, 0, 0x5a2a0c, { rough: 0.05, seg: 28, skin: SKIN.smooth, dark: 0.7 });
  });
}

/** Steam, off however many things are hot. */
export function steam(at, size = 1) {
  const g = new T.InstancedBufferGeometry(), q = new T.PlaneGeometry(1, 1, 1, 6);
  g.index = q.index;
  g.attributes.position = q.attributes.position;
  g.attributes.uv = q.attributes.uv;
  g.setAttribute('aAt', new T.InstancedBufferAttribute(new Float32Array(at.flat()), 3));
  g.instanceCount = at.length;
  const m = new T.Mesh(g, new T.ShaderMaterial({
    glslVersion: T.GLSL3, transparent: true, depthWrite: false, uniforms: { uTime: AIR.uTime, uK: { value: 1 }, uSize: { value: size }, uGrunge: { value: TEX.grunge } },
    vertexShader: `attribute vec3 aAt; varying vec2 vUv; varying float vS; varying float vD; uniform float uTime, uSize;
      void main() { vUv = uv; vS = fract(sin(dot(aAt.xz, vec2(12.9, 78.2))) * 437.5); vec3 c = (modelMatrix * vec4(aAt, 1.)).xyz, v = normalize(cameraPosition - c), r = normalize(cross(vec3(0., 1., 0.), v));
        float h = uv.y; vec3 p = c + vec3(0., h * .34 * uSize, 0.) + r * (position.x * (.07 + .11 * h) * uSize + sin(h * 5. - uTime * 1.3 + vS * 20.) * .018 * h * uSize);
        vD = distance(cameraPosition, c); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
    fragmentShader: `precision highp float; out vec4 col; varying vec2 vUv; varying float vS; varying float vD; uniform float uTime, uK; uniform sampler2D uGrunge;
      void main() { float n = texture(uGrunge, vec2(vUv.x * .13 + vS, vUv.y * .20 - uTime * .035 + vS * 3.)).r, w = texture(uGrunge, vec2(vUv.x * .31 - vS, vUv.y * .33 - uTime * .06)).g;
        float a = smoothstep(.40, .72, n * .7 + w * .3) * smoothstep(0., .25, vUv.x) * smoothstep(1., .75, vUv.x) * smoothstep(0., .12, vUv.y) * pow(max(1. - vUv.y, 0.), 1.3);
        col = vec4(vec3(.62, .60, .56), a * .5 * uK * smoothstep(22., 8., vD)); }`,
  }));
  m.frustumCulled = false;
  m.renderOrder = 8;
  return m;
}

// ---------------------------------------------------------------- and what it does

const RUN = { wind: 3.1, hold: 1.1, back: 2 };
const IDLE = ['ANYTHING ELSE', 'PULL IF UNSURE'];

/** Deals from the bottom of a shuffled pack, and never what it's just dealt. */
export class Deck {
  constructor(cards, rnd = Math.random) {
    Object.assign(this, { cards, rnd, left: [], last: null });
  }

  deal() {
    if (!this.left.length) {
      this.left = [...this.cards];
      for (let i = this.left.length - 1; i > 0; i--) {
        const j = Math.floor(this.rnd() * (i + 1));
        [this.left[i], this.left[j]] = [this.left[j], this.left[i]];
      }
      if (this.left.at(-1) === this.last && this.left.length > 1) this.left.unshift(this.left.pop());
    }
    return (this.last = this.left.pop());
  }
}

/** The department. Making one costs nothing: it doesn't make anything itself until somebody pulls the lever. */
export class Odds {
  constructor(game) {
    this.game = game;
    this.sound = game.sound;
    this.tier = game.tier.name ?? 'medium';
    this.m = game.gallery.odds;
    this.hall = game.hall;
    this.deck = new Deck(Object.keys(CHANCES));
    this.n = 0; // how many times it's been pulled
    this.stage = 'idle';
    this.t = 0;
    this.ticket = null;
    this.queue = []; // tests put a name in here
  }

  /** How many different things it can fit to a world. */
  get kinds() {
    return ODDITIES.length - 1;
  }

  get busy() {
    return this.stage !== 'idle';
  }

  /** Something for between the gallery and the world. It's lit like the yard is, and drawn after the world is. */
  get scene() {
    if (!this.own) {
      const y = this.game.yard;
      this.own = new T.Scene();
      this.own.add(y.key.clone(), y.fillIn.clone());
    }
    return this.own;
  }

  layers(camera, haze) {
    return this.now?.scene && this.stage !== 'wind' && this.stage !== 'hold' ? [{ scene: this.now.scene, camera, before: () => (AIR.uHzD.value = haze) }] : [];
  }

  pull() {
    const G = this.game, m = this.m;
    if (this.busy) {
      G.show(...ODD_NOTES.busy);
      return;
    }
    if (G.shift.notice('odds')) this.sound.pick();
    G.closeNote();
    this.id = this.queue.shift() ?? this.deck.deal();
    this.n++;
    this.what = CHANCES[this.id];
    this.to('wind');
    this.ticket = null;
    m.ticket = 0;
    m.wantLever = 1;
    this.sound.lever();
    this.sound.wheeze?.(RUN.wind);
    m.flaps.show([this.what.odds, this.what.name]);
  }

  to(stage) {
    this.stage = stage;
    this.t = 0;
    if (stage !== 'back') return;
    Object.assign(this.m, { want: -1.1, lamp: [0, 0], wantGlow: 0.7 });
    this.m.flaps.show(['AS YOU WERE', '']);
    this.sound.wheeze?.(this.now.back ?? RUN.back, true);
  }

  /** A list of notes, as [beat, [midi], loudness], played as the time goes by, so that they stop when it does. */
  player(notes, bpm, strike) {
    const list = [...notes].sort((a, b) => a[0] - b[0]);
    let i = 0;
    return (t) => {
      const b = t * bpm / 60;
      for (; i < list.length && list[i][0] <= b; i++) for (const n of list[i][1]) strike(n, list[i][2], 1);
    };
  }

  /** Somebody near enough to say something about it, says it. */
  remark(id, text) {
    const G = this.game, c = G.crew[id];
    if (text && !G.line && !G.lines.length && c?.g.visible && c.g.position.distanceTo(G.camera.position) < 60) G.say([[id, text]]);
  }

  /** Nobody would thank you for a duck in the middle of a launch. */
  get wanted() {
    const G = this.game, p = place('odds');
    return G.phase === 'shift' && G.launchT < 0 && G.home && Math.hypot(G.x - polar(p.th, RI)[0], G.z - polar(p.th, RI)[2]) < 95;
  }

  make() {
    this.now = MAKE[this.id](this);
    const G = this.game;
    this.ready = false;
    const done = () => (this.ready = true), now = this.now;
    Promise.all((now.compile ?? []).map(([what, scene, camera]) => {
      const was = what.visible;
      what.visible = true;
      // Where it can't be asked whether it's finished, it's finished when it says so.
      const how = G.renderer.extensions.has('KHR_parallel_shader_compile') ? 'compileAsync' : 'compile', p = G.renderer[how](what, camera, scene === what ? null : scene);
      what.visible = was;
      return p;
    })).then(done, done);
  }

  /** Put it all back, now. */
  quit() {
    const m = this.m;
    if (this.now) this.now.end();
    if (this.stage === 'hold') this.sound.level(this.sound.hum, 0.16, 0.6);
    this.now = null;
    this.haste = 1;
    this.stage = 'idle';
    this.t = 0;
    AIR.uSnowed.value = FILM.old.value = FILM.carded.value = 0;
    if (this.dimmed) AIR.uLamps.value = 1;
    this.dimmed = false;
    Object.assign(m, { want: 0.25, wantGlow: 0.3, wantLever: 0, lamp: [0, 0], wantNeedle: [0.12, 0.08, 0.10], brake: 1.6 });
  }

  /** A new shift: nothing's ever happened. */
  reset() {
    this.quit();
    this.ticket = null;
    this.m.ticket = 0;
    this.m.flaps.show(IDLE, true);
  }

  update(dt) {
    const m = this.m, G = this.game, S = this.sound;
    const fell = m.flaps.update(dt);
    if (fell && G.home) S.flap?.(Math.min(1, fell / 5) * this.near(5, 26));
    if (this.stage === 'idle') {
      if (this.rest > 0 && (this.rest -= dt) <= 0) m.flaps.show(IDLE);
      return;
    }
    this.t += dt;
    const { t } = this;
    if (!this.wanted && !['back', 'stamp'].includes(this.stage)) {
      // Gone off and left it. It tidies up after itself, quicker than it would have.
      if (this.stage !== 'on') return this.quit();
      return this.to('back');
    }
    if (!G.home && this.stage === 'back') return this.quit();
    if (this.stage === 'wind') {
      Object.assign(m, { want: 0.3 + 1.6 * smooth(0, 2.4, t), wantGlow: 0.3 + 0.8 * smooth(0.2, 2.6, t), wantNeedle: [0.12 + 0.80 * smooth(0.4, 3, t), 0.08 + 0.86 * smooth(0.8, 3, t), 0.1 + 0.86 * smooth(0, 2.8, t)] });
      if (t > 0.35) m.wantLever = 0.98;
      if (t > 0.25 && !this.now) this.make();
      G.shake = Math.max(G.shake, 0.10 * smooth(1.2, 3, t) * this.near(6, 20));
      if (t > RUN.wind && !m.flaps.busy) this.to('hold');
      else if (t > RUN.wind + 2.5) this.to('hold');
      if (this.stage === 'hold') {
        // And then not a sound.
        Object.assign(m, { want: 0, brake: 9 });
        S.level(S.hum, 0.02, 0.15);
        this.dimmed = true;
      }
    } else if (this.stage === 'hold') {
      AIR.uLamps.value = 1 - 0.86 * smooth(0, 0.18, t) * (1 - smooth(RUN.hold - 0.12, RUN.hold, t));
      if (t < RUN.hold || (!this.ready && t < 4)) return;
      AIR.uLamps.value = 1;
      this.to('on');
      Object.assign(m, { want: 0.5, brake: 1.6, wantLever: 0, lamp: this.now.both ? [1, 1] : [1, 0] });
      this.haste = this.now.haste ?? 1;
      S.level(S.hum, 0.16, 1.2);
      S.ping?.();
      if (this.what.says) this.says(this.what.says);
      this.told = false;
    } else if (this.stage === 'on') {
      const { now } = this;
      now.each(dt, t, smooth(0, 2.2, t));
      if (Math.floor(t * 2) % 2 === 0) m.lamp = now.both ? [1, 1] : [1, 0];
      else m.lamp = now.both ? [0.35, 0.35] : [0.35, 0];
      if (!this.told && t > (this.what.after ? 22 : now.secs * 0.55)) {
        this.told = true;
        if (this.what.after) this.says(this.what.after);
        else this.remark('stint', this.what.stint);
      }
      if (t > now.secs) this.to('back');
    } else if (this.stage === 'back') {
      const { now } = this, long = now.back ?? RUN.back;
      this.age = (this.age ?? 0) + dt;
      now.each(dt, now.secs + t, 1 - smooth(0, long, t), t);
      if (t < long) return;
      now.end();
      this.now = null;
      this.haste = 1;
      this.dimmed = false;
      Object.assign(m, { want: 0.25, wantGlow: 0.3, wantNeedle: [0.12, 0.08, 0.10] });
      if (!this.wanted) return this.quit();
      this.to('stamp');
      if (G.home) S.stamp();
      this.rest = 9;
      this.ticket = this.what.ticket;
    } else if (this.stage === 'stamp') {
      if (this.ticket) m.ticket = Math.min(1, t / 0.7);
      if (t < 1.1) return;
      this.stage = 'idle';
      this.fit();
    }
  }

  /** The first time, it does one for you to keep. */
  fit() {
    const G = this.game, w = G.shift.world;
    if (w.odd) return;
    w.odd = 1 + Math.floor(Math.random() * (ODDITIES.length - 1));
    if (G.top.built) G.top.fit(w.odd);
    this.says(ODD_NOTES.fitted);
  }

  says(text) {
    this.game.say([['odds', text]]);
  }

  /** How near you are to it, 1 to 0. */
  near(a, b) {
    const G = this.game, [x, z] = out(TH, 0, BACK - 2);
    return 1 - smooth(a, b, Math.hypot(G.x - x, G.z - z));
  }

  take() {
    this.game.show('One ticket', this.ticket);
    this.sound.pick();
    this.ticket = null;
    this.m.ticket = 0;
  }
}
