// Three sorts of tree. Every leaf on them is a photograph: whole fronds and whole boughs, scanned from real
// ones and laid out on a sheet by tools/land.py. What's grown here is the wood they hang on, and how they hang.
// Each comes as one shape for close up, a lighter one for further off, and a picture of itself beyond that.
import * as T from '../vendor/three.js';
import { rng } from './gfx.js';
import { scan, scanStack } from './scans.js';

const TAU = Math.PI * 2, SHEET = 2048, V = (x, y, z) => new T.Vector3(x, y, z);

/** Where things are on the sheet: left, bottom, right, top. */
const FROND = [0, 0, 640 / SHEET, 1];
const cell = (col, row) => [(641 + col * 469) / SHEET, (row * 682 + 1) / SHEET, (640 + (col + 1) * 469 - 1) / SHEET, ((row + 1) * 682 - 1) / SHEET];
/** Boughs from above and from the side, the big low ones first. */
const BOUGHS = [[cell(0, 0), cell(1, 0)], [cell(0, 1), cell(1, 1)], [cell(0, 2), cell(1, 2)], [cell(2, 0), cell(2, 1)]];
const REACH = 1.10, FOOT = 0.03, SPAN = REACH * 469 / 682; // a bough's card, for a bough one long

/** A tree under construction: positions, normals, uv, and [leaf or not (two is a dead one), how far it sways, how much light gets to it]. */
class Wood {
  constructor(seed) {
    this.p = [];
    this.n = [];
    this.u = [];
    this.m = [];
    this.i = [];
    this.r = rng(seed);
  }

  /** A tapering limb through points [x, y, z, radius]. */
  limb(pts, seg = 8, round = 2, tall = 1) {
    const base = this.p.length / 3, at = (q) => V(q[0], q[1], q[2]), x = V(1, 0, 0);
    let run = 0;
    pts.forEach((q, j) => {
      const d = at(pts[Math.min(pts.length - 1, j + 1)]).sub(at(pts[Math.max(0, j - 1)])).normalize();
      x.addScaledVector(d, -x.dot(d)).normalize();
      const y = V().crossVectors(d, x);
      if (j) run += at(q).distanceTo(at(pts[j - 1]));
      for (let s = 0; s <= seg; s++) {
        const a = s / seg * TAU, n = x.clone().multiplyScalar(Math.cos(a)).addScaledVector(y, Math.sin(a));
        this.p.push(q[0] + n.x * q[3], q[1] + n.y * q[3], q[2] + n.z * q[3]);
        this.n.push(n.x, n.y, n.z);
        this.u.push(s / seg * round, run / tall);
        this.m.push(0, 0, q[4] ?? 1);
        if (j && s) {
          const k = base + j * (seg + 1) + s;
          this.i.push(k, k - 1, k - seg - 2, k, k - seg - 2, k - seg - 1);
        }
      }
    });
  }

  /** A strip of the sheet laid along `pts`, `w` wide. */
  card(pts, w, side, [u0, v0, u1, v1], { mid = null, shade = [0.6, 1], fold = 0, sway = 1, leaf = 1 } = {}) {
    const base = this.p.length / 3, n = pts.length - 1, cols = fold ? [-1, 0, 1] : [-1, 1], o = cols.length;
    pts.forEach((q, j) => {
      const t = j / n, d = V(...pts[Math.min(n, j + 1)]).sub(V(...pts[Math.max(0, j - 1)])).normalize();
      const s = side.clone().addScaledVector(d, -side.dot(d)).normalize(), up = V().crossVectors(s, d);
      for (const c of cols) {
        const e = [0, 1, 2].map((k) => q[k] + s.getComponent(k) * c * w / 2 - up.getComponent(k) * Math.abs(c) * fold);
        this.p.push(...e);
        const m = mid ? V(e[0] - mid[0], e[1] - mid[1], e[2] - mid[2]).normalize() : up;
        this.n.push(m.x, m.y, m.z);
        this.u.push(u0 + (u1 - u0) * (c + 1) / 2, v0 + (v1 - v0) * t);
        this.m.push(leaf, sway * (0.15 + t * t), shade[0] + (shade[1] - shade[0]) * t);
      }
      if (j) for (let c = 1; c < o; c++) {
        const k = base + j * o + c;
        this.i.push(k, k - 1, k - o - 1, k, k - o - 1, k - o);
      }
    });
  }

  /** A frond, going out at `a` and starting up at `e`, bending over as it goes. */
  frond([x, y, z], a, e, L, bend, wide, segs, o) {
    const pts = [];
    for (let j = 0; j <= segs; j++) {
      const s = L / segs;
      pts.push([x, y, z]);
      x += Math.cos(a) * Math.cos(e) * s;
      z += Math.sin(a) * Math.cos(e) * s;
      y += Math.sin(e) * s;
      e -= bend * (0.45 + 1.1 * j / segs) / segs;
    }
    this.card(pts, L * wide, V(-Math.sin(a), 0, Math.cos(a)), FROND, o);
  }

  build() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(this.u, 2));
    g.setAttribute('leaf', new T.Float32BufferAttribute(this.m, 3));
    g.setIndex(this.i);
    return g;
  }
}

/** Fernlike: a tree fern. A post of matted root with a fountain on it, and last year's fountain hanging down underneath. */
function fern(seed, far) {
  const w = new Wood(seed), r = w.r, H = 3.15, lean = 0.30, segs = far ? 4 : 8;
  const top = [lean, H, 0.1];
  w.limb([[0, -0.4, 0, 0.40], [0.01, 0.10, 0, 0.33], [0.03, 0.5, 0, 0.225], [lean * 0.3, H * 0.4, 0.02, 0.175, 0.9], [lean * 0.7, H * 0.76, 0.07, 0.165, 0.55], [top[0], H, top[2], 0.20, 0.3]], far ? 6 : 12, 2, 1.15);
  // The new ones stand up in the middle and the old ones lie out flat, so from the side it's an umbrella.
  const n = far ? 22 : 38;
  for (let i = 0; i < n; i++) {
    const t = i / n, a = i * 2.39996 + r() * 0.35, e = 1.22 - t ** 0.62 * 1.18 + (r() - 0.5) * 0.18, L = (2.35 + r() * 0.75) * (t < 0.12 ? 0.62 + t * 3 : 1);
    w.frond([top[0] + Math.cos(a) * 0.13, top[1] - t * 0.20, top[2] + Math.sin(a) * 0.13], a, e, L, 1.15 + r() * 0.45, (far ? 0.42 : 0.37) + r() * 0.05, segs, { fold: far ? 0 : 0.05 * L * 0.5, shade: [0.30, 1 - t * 0.25], sway: 1 });
  }
  for (let i = 0; i < (far ? 9 : 20); i++) {
    const a = i * 2.39996 * 1.7 + r();
    w.frond([top[0] + Math.cos(a) * 0.17, top[1] - 0.16 - r() * 0.3, top[2] + Math.sin(a) * 0.17], a, -0.45 - r() * 0.65, 1.2 + r() * 0.9, 0.95, 0.22 + r() * 0.08, far ? 2 : 5, { shade: [0.35, 0.65], sway: 0.35, leaf: 2 });
  }
  return w.build();
}

/** A conifer: boughs in rounds, longest at the bottom, each one a card from above and a card from the side. */
function fir(seed, far, { H, long, taper, every, per, droop, lift, ragged, low, wide, dark }) {
  const w = new Wood(seed), r = w.r, bow = (y) => 0.05 * Math.sin(y * 0.9);
  w.limb([[0, -0.4, 0, 0.25], [0, 0.15, 0, 0.19], [bow(1), 1, 0, 0.145, 0.8], [bow(H * 0.35), H * 0.35, 0, 0.105, 0.55], [bow(H * 0.7), H * 0.7, 0, 0.05, 0.6], [bow(H), H * 0.985, 0, 0.012]], far ? 4 : 8, 2, 1.1);
  const step = far ? 1.75 : 1;
  for (let y = low, i = 0; y < H * 0.965; i++) {
    const t = y / H, L0 = long * (1 - t) ** taper + 0.26, n = Math.max(3, Math.round(per * (1 - t * 0.45)));
    for (let j = 0; j < n; j++) {
      const a = i * 2.1 + j / n * TAU + (r() - 0.5) * 0.7, L = L0 * (1 + (r() - 0.5) * ragged) * (far ? 1.08 : 1), yy = y + (r() - 0.5) * every * 0.9, out = V(Math.cos(a), 0, Math.sin(a));
      const e0 = -droop * (1 - t) + lift * t + (r() - 0.5) * 0.22, which = L > 1.55 ? 0 : L > 1.0 ? 1 + (j % 2) : 3, segs = far ? 1 : 3, line = (off) => {
        const pts = [];
        let x = bow(yy) + out.x * (0.02 - FOOT * L), z = out.z * (0.02 - FOOT * L), v = yy + off, e = e0;
        for (let k = 0; k <= segs; k++) {
          pts.push([x, v, z]);
          const s = REACH * L / segs;
          x += out.x * Math.cos(e) * s;
          z += out.z * Math.cos(e) * s;
          v += Math.sin(e) * s;
          e += 0.13 * (1 - t);
        }
        return pts;
      };
      const side = V().crossVectors(out, V(0, 1, 0)), mid = [0, yy - 0.5 - L * 0.35, 0], shade = [dark, 0.72 + 0.28 * Math.min(1, t * 1.4 + r() * 0.3)], roll = (r() - 0.5) * 0.7;
      w.card(line(0), SPAN * L * wide, side.clone().applyAxisAngle(out, roll), BOUGHS[which][0], { mid, shade, fold: far ? 0 : 0.045 * L, sway: 0.55 });
      if (!far || j % 2) w.card(line(-0.02), SPAN * L * (far ? 1.2 : 0.95), V(0, 1, 0).applyAxisAngle(out, roll * 0.6), BOUGHS[which][1], { mid, shade, sway: 0.55 });
    }
    y += every * step * (1 - t * 0.42);
  }
  // The leader, and what's round it.
  for (let j = 0; j < (far ? 2 : 4); j++) {
    const a = j * Math.PI / (far ? 2 : 4), y0 = H * 0.90;
    w.card([[bow(H), y0, 0], [bow(H), y0 + 0.5, 0], [bow(H), H * 1.03, 0]], 0.62, V(Math.cos(a), 0, Math.sin(a)), BOUGHS[3][0], { mid: [0, y0 - 0.6, 0], sway: 0.6 });
  }
  return w.build();
}
/** Emberwood is a larch in the one week of the year when people travel to look at larches. */
const larch = (seed, far) => fir(seed, far, { H: 8.8, long: 1.95, taper: 0.72, every: 0.40, per: 5.4, droop: 0.20, lift: 0.55, ragged: 0.62, low: 1.35, wide: 1.05, dark: 0.55 });
/** Blue Sorts: a blue spruce, and a good one. */
const spruce = (seed, far) => fir(seed, far, { H: 8.2, long: 2.15, taper: 0.88, every: 0.30, per: 6.6, droop: 0.24, lift: 0.75, ragged: 0.30, low: 0.42, wide: 1.12, dark: 0.36 });

/** `leaf` is the darkest and the lightest it comes; `mean` is what the sheet averages, to be divided out. */
export const SORTS = [
  { make: fern, tall: 5.0, wide: 5.8, leaf: [[0.036, 0.066, 0.012], [0.088, 0.120, 0.024]], mean: [0.0617, 0.0900, 0.0175], soft: 0.15, bark: 1 },
  { make: larch, tall: 9.3, wide: 5.0, leaf: [[0.260, 0.105, 0.018], [0.460, 0.250, 0.046]], mean: [0.0791, 0.1066, 0.0333], soft: 0.45, bark: 0 },
  { make: spruce, tall: 8.6, wide: 5.2, leaf: [[0.040, 0.070, 0.070], [0.100, 0.152, 0.158]], mean: [0.0791, 0.1066, 0.0333], soft: 0.45, bark: 0 },
];

/** The colour of one tree, for a number from nought to one. */
export const leafTint = (kind, k) => SORTS[kind].leaf[0].map((v, i) => v + (SORTS[kind].leaf[1][i] - v) * k);

/** All three, once. `shots` is a strip of their pictures, side on, for the ones far away. */
let kept = null;
export function grove(renderer, size = 320) {
  if (kept) return kept;
  const sheet = scan('land-leaf-c', { flat: [70, 80, 45, 0], srgb: true, wrap: false }), lie = scan('land-leaf-n', { flat: [128, 128, 200], wrap: false });
  const bark = scanStack('land-bark-c', 2, { flat: [66, 58, 48], srgb: true }), barkLie = scanStack('land-bark-n', 2);
  const shapes = SORTS.map((s, i) => [s.make(5 + i * 7, false), s.make(5 + i * 7, true)]);
  const rt = new T.WebGLRenderTarget(size * 3, size, { depthBuffer: true, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter });
  kept = { sheet, lie, bark, barkLie, shapes, shots: rt.texture, late: true };
  const shoot = () => {
    const scene = new T.Scene(), cam = new T.OrthographicCamera(-0.5, 0.5, 1, 0, -20, 20), was = renderer.getRenderTarget(), auto = renderer.autoClear, col = renderer.getClearColor(new T.Color()).clone(), al = renderer.getClearAlpha();
    const mat = (i) => new T.ShaderMaterial({
      glslVersion: T.GLSL3, side: T.DoubleSide, uniforms: { uSheet: { value: sheet }, uLie: { value: lie }, uMean: { value: SORTS[i].mean.reduce((s, v, k) => s + v * [0.3, 0.55, 0.15][k], 0) } },
      vertexShader: 'attribute vec3 leaf; varying vec2 vUv; varying vec3 vL; varying vec3 vN; void main() { vUv = uv; vL = leaf; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
      // Red is how light the leaf is (against a third of what's usual), green how much it faces up, blue whether it's leaf or bark.
      fragmentShader: `precision highp float; out vec4 col; varying vec2 vUv; varying vec3 vL; varying vec3 vN; uniform sampler2D uSheet, uLie; uniform float uMean;
        void main() { vec4 t = texture(uSheet, vUv), m = texture(uLie, vUv); if (vL.x > .5 && t.a < .38) discard;
          float live = vL.x > .5 ? (vL.x > 1.5 ? .25 : m.b) : 0., l = vL.x > .5 ? dot(t.rgb, vec3(.3, .55, .15)) / uMean : .8;
          col = vec4(clamp(l * vL.z * .33, 0., 1.), normalize(vN).y * .5 + .5, live, 1.); }`,
    });
    renderer.autoClear = false;
    renderer.setRenderTarget(rt);
    renderer.setClearColor(0x000000, 0);
    rt.scissorTest = false;
    rt.viewport.set(0, 0, size * 3, size);
    renderer.setRenderTarget(rt);
    renderer.clear();
    shapes.forEach(([g], i) => {
      const m = new T.Mesh(g, mat(i)), s = SORTS[i];
      m.frustumCulled = false;
      scene.add(m);
      Object.assign(cam, { left: -s.wide / 2, right: s.wide / 2, bottom: -0.1, top: s.tall });
      cam.updateProjectionMatrix();
      rt.viewport.set(i * size, 0, size, size);
      rt.scissor.set(i * size, 0, size, size);
      rt.scissorTest = true;
      renderer.setRenderTarget(rt);
      renderer.render(scene, cam);
      scene.remove(m);
      m.material.dispose();
    });
    renderer.setRenderTarget(was);
    renderer.setClearColor(col, al);
    renderer.autoClear = auto;
  };
  shoot();
  // Their pictures want taking again once the leaves have come.
  kept.again = () => {
    if (!kept.late || !(sheet.image?.width > 1) || !(lie.image?.width > 1)) return;
    kept.late = false;
    shoot();
  };
  return kept;
}
