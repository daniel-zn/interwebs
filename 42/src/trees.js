// Three sorts of tree, grown here from nothing: a trunk, some branches, and leaves on cards. Each comes as
// one shape for close up and one picture of itself for further off.
import * as T from '../vendor/three.js';
import { rng } from './gfx.js';

const TAU = Math.PI * 2;

/** The leaf sheet: a fern frond, a spray of broad leaves, a bough of needles, and bark. All in one picture. */
export function leaves(size = 1024) {
  const c = document.createElement('canvas'), h = size / 2;
  c.width = c.height = size;
  const g = c.getContext('2d'), r = rng(31);
  // Somewhere to bleed from, so that edges don't go dark further off.
  for (const [x, y, col] of [[0, 0, '110,118,70'], [1, 0, '130,120,100'], [0, 1, '112,122,120']]) {
    g.fillStyle = `rgba(${col},0.004)`;
    g.fillRect(x * h, y * h, h, h);
  }
  const tone = (l, warm = 0) => `rgb(${l + warm | 0},${l | 0},${l * 0.72 - warm * 0.4 | 0})`;
  const leaf = (x, y, a, l, w, col, vein = 0.35) => {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    const f = g.createLinearGradient(0, -w, 0, w);
    f.addColorStop(0, col[0]);
    f.addColorStop(0.49, col[0]);
    f.addColorStop(0.51, col[1]);
    f.addColorStop(1, col[1]);
    g.fillStyle = f;
    g.beginPath();
    g.moveTo(0, 0);
    g.bezierCurveTo(l * 0.25, -w * 1.25, l * 0.7, -w, l, 0);
    g.bezierCurveTo(l * 0.7, w, l * 0.25, w * 1.25, 0, 0);
    g.fill();
    g.strokeStyle = `rgba(235,235,190,${vein})`;
    g.lineWidth = Math.max(0.6, w * 0.10);
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(l * 0.94, 0);
    g.stroke();
    g.restore();
  };
  // 1: a frond, growing from the bottom edge to the top.
  const mid = h / 2;
  g.lineCap = 'round';
  for (let i = 0; i < 58; i++) {
    const t = i / 58, y = h * (0.985 - t * 0.95), len = h * 0.44 * Math.sin(Math.min(1, t * 3.2 + 0.22) * Math.PI / 2) * (1 - t ** 2.4);
    for (const s of [-1, 1]) {
      const l = 118 + r() * 60 + t * 34, a = s > 0 ? -0.42 - t * 0.35 : Math.PI + 0.42 + t * 0.35;
      leaf(mid, y + r() * 2, a + (r() - 0.5) * 0.09, len * (0.93 + r() * 0.1), h * 0.0088, [tone(l), tone(l * 0.78)], 0.16);
    }
  }
  g.strokeStyle = 'rgb(118,96,52)';
  g.lineWidth = h * 0.010;
  g.beginPath();
  g.moveTo(mid, h * 0.995);
  g.lineTo(mid, h * 0.05);
  g.stroke();
  // 2: a spray of broad leaves on twigs.
  const twig = (x, y, a, l, w, deep) => {
    const x1 = x + Math.cos(a) * l, y1 = y + Math.sin(a) * l;
    g.strokeStyle = 'rgb(92,74,56)';
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x1, y1);
    g.stroke();
    if (deep) for (let i = 0; i < 4; i++) {
      const t = 0.35 + i * 0.21;
      twig(x + (x1 - x) * t, y + (y1 - y) * t, a + (i % 2 ? 1 : -1) * (0.55 + r() * 0.45), l * (0.62 - i * 0.06), w * 0.6, deep - 1);
    }
    for (let i = 0; i < 7; i++) {
      const t = (i + 1) / 7, k = 112 + r() * 96, s = i % 2 ? 1 : -1;
      leaf(x + (x1 - x) * t, y + (y1 - y) * t, a + s * (0.5 + r() * 0.7), h * (0.050 + r() * 0.030), h * (0.015 + r() * 0.006), [tone(k, 12), tone(k * 0.80, 12)]);
    }
  };
  g.save();
  g.beginPath();
  g.rect(h + 3, 3, h - 6, h - 6);
  g.clip();
  twig(h * 1.5, h * 0.99, -Math.PI / 2, h * 0.62, h * 0.012, 2);
  g.restore();
  // 3: a bough of needles, tip at the top.
  g.save();
  g.beginPath();
  g.rect(3, h + 3, h - 6, h - 6);
  g.clip();
  const bough = (x, y, a, l, w, deep) => {
    const x1 = x + Math.cos(a) * l, y1 = y + Math.sin(a) * l, n = Math.ceil(l / (h * 0.0062));
    for (let i = 0; i < n; i++) {
      const t = i / n, k = 104 + r() * 92, q = h * (0.050 - t * 0.014) * (deep ? 1 : 0.86);
      for (const s of [-1, 1]) {
        g.strokeStyle = `rgb(${k * 0.92 | 0},${k | 0},${k * 0.94 | 0})`;
        g.lineWidth = h * 0.0036;
        const b = a + s * (0.55 + r() * 0.4);
        g.beginPath();
        g.moveTo(x + (x1 - x) * t, y + (y1 - y) * t);
        g.lineTo(x + (x1 - x) * t + Math.cos(b) * q, y + (y1 - y) * t + Math.sin(b) * q);
        g.stroke();
      }
    }
    g.strokeStyle = 'rgb(96,78,62)';
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + (x1 - x) * 0.93, y + (y1 - y) * 0.93);
    g.stroke();
    if (deep) for (let i = 0; i < 9; i++) {
      const t = 0.12 + i * 0.095;
      for (const s of [-1, 1]) bough(x + (x1 - x) * t, y + (y1 - y) * t, a + s * (0.86 - t * 0.25), l * 0.50 * (1 - t * 0.82), w * 0.5, 0);
    }
  };
  bough(h * 0.5, h * 1.985, -Math.PI / 2, h * 0.93, h * 0.011, 1);
  g.restore();
  // 4: bark.
  for (let y = 0; y < h; y += 2) for (let x = 0; x < h; x += 2) {
    const k = 0.5 + 0.5 * Math.sin(x * TAU / h * 14 + Math.sin(y * TAU / h * 3) * 2.4 + Math.sin(y * TAU / h * 11 + x * 0.02) * 0.9), v = 62 + k ** 2 * 86 + (r() - 0.5) * 46;
    g.fillStyle = `rgb(${v | 0},${v * 0.88 | 0},${v * 0.76 | 0})`;
    g.fillRect(h + x, h + y, 2, 2);
  }
  const t = new T.CanvasTexture(c);
  t.generateMipmaps = true;
  t.minFilter = T.LinearMipmapLinearFilter;
  t.anisotropy = 4;
  return t;
}

/** A tree under construction: positions, normals, uv, and [how leafy, how far it sways, shade]. */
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
  limb(pts, seg = 7, sway = 0) {
    const base = this.p.length / 3, V = (q) => new T.Vector3(q[0], q[1], q[2]);
    let x = new T.Vector3(1, 0, 0), run = 0;
    pts.forEach((q, j) => {
      const d = V(pts[Math.min(pts.length - 1, j + 1)]).sub(V(pts[Math.max(0, j - 1)])).normalize();
      x.addScaledVector(d, -x.dot(d)).normalize();
      const y = new T.Vector3().crossVectors(d, x);
      if (j) run += V(q).distanceTo(V(pts[j - 1]));
      for (let s = 0; s <= seg; s++) {
        const a = s / seg * TAU, n = x.clone().multiplyScalar(Math.cos(a)).addScaledVector(y, Math.sin(a));
        this.p.push(q[0] + n.x * q[3], q[1] + n.y * q[3], q[2] + n.z * q[3]);
        this.n.push(n.x, n.y, n.z);
        this.u.push(0.505 + 0.49 * (s / seg), 0.005 + 0.49 * ((run * 0.4) % 1));
        this.m.push(0, sway * q[1] * 0.1, 0.35 + 0.65 * Math.min(1, j / 2));
        if (j && s) {
          const k = base + j * (seg + 1) + s;
          this.i.push(k, k - 1, k - seg - 2, k, k - seg - 2, k - seg - 1);
        }
      }
    });
  }

  /** A leaf card (or a bent strip of them) from `a`, along `pts`, `w` wide, using one square of the sheet. */
  card(pts, w, side, cell, { mid = null, shade = 1, fold = 0, sway = 1 } = {}) {
    const base = this.p.length / 3, n = pts.length - 1, [cx, cy] = cell;
    pts.forEach((q, j) => {
      const t = j / n, d = new T.Vector3(...pts[Math.min(n, j + 1)]).sub(new T.Vector3(...pts[Math.max(0, j - 1)])).normalize();
      const s = side.clone().addScaledVector(d, -side.dot(d)).normalize(), up = new T.Vector3().crossVectors(s, d);
      const cols = fold ? [-1, 0, 1] : [-1, 1];
      for (const c of cols) {
        const e = [q[0] + s.x * c * w / 2 - up.x * Math.abs(c) * fold, q[1] + s.y * c * w / 2 - up.y * Math.abs(c) * fold, q[2] + s.z * c * w / 2 - up.z * Math.abs(c) * fold];
        this.p.push(...e);
        // Leaves are lit as if they were the outside of the crown, or they look like cards.
        const m = mid ? new T.Vector3(e[0] - mid[0], e[1] - mid[1], e[2] - mid[2]).normalize().lerp(up, 0.25).normalize() : up;
        this.n.push(m.x, m.y, m.z);
        this.u.push((cx + 0.004 + 0.992 * (c + 1) / 2) / 2, (cy + 0.004 + 0.992 * t) / 2);
        this.m.push(1, sway * (0.2 + t), shade * (0.72 + 0.28 * t));
      }
      if (j) for (let c = 1; c < cols.length; c++) {
        const k = base + j * cols.length + c, o = cols.length;
        this.i.push(k, k - 1, k - o - 1, k, k - o - 1, k - o);
      }
    });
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
const FROND = [0, 1], BROAD = [1, 1], NEEDLE = [0, 0];

/** Tree fern: a hairy post and a fountain. */
function fern(seed) {
  const w = new Wood(seed), r = w.r, H = 4.6, lean = 0.5;
  const top = [lean, H, 0.15];
  w.limb([[0, -0.4, 0, 0.30], [0.03, 0.4, 0, 0.21], [lean * 0.25, H * 0.35, 0.02, 0.16], [lean * 0.65, H * 0.72, 0.1, 0.15], [...top, 0.17]], 9);
  for (let i = 0; i < 26; i++) {
    const a = i * 2.39996, ring = i / 26, up = 1.25 - ring * 1.7, L = 2.2 + r() * 0.7 - ring * 0.3, pts = [];
    let x = top[0], y = top[1], z = top[2], e = up;
    for (let j = 0; j <= 5; j++) {
      pts.push([x, y, z]);
      x += Math.cos(a) * Math.cos(e) * L / 5;
      z += Math.sin(a) * Math.cos(e) * L / 5;
      y += Math.sin(e) * L / 5;
      e -= 0.30 + ring * 0.06;
    }
    w.card(pts, 1.15, new T.Vector3(-Math.sin(a), 0, Math.cos(a)), FROND, { fold: 0.14, shade: 1 - ring * 0.45 });
  }
  return w.build();
}

/** Emberwood: a broad old thing with a round head. */
function broad(seed) {
  const w = new Wood(seed), r = w.r, mid = [0, 5.4, 0], tips = [];
  w.limb([[0, -0.4, 0, 0.44], [0.02, 0.35, 0, 0.27], [0.06, 1.5, 0.03, 0.22], [0.02, 2.5, 0.06, 0.19]], 10);
  const grow = (p, d, l, t, deep) => {
    const q = [p[0] + d.x * l * 0.5, p[1] + d.y * l * 0.5 + l * 0.04, p[2] + d.z * l * 0.5], e = [p[0] + d.x * l, p[1] + d.y * l + l * 0.10, p[2] + d.z * l];
    w.limb([[...p, t], [...q, t * 0.8], [...e, t * 0.55]], deep > 1 ? 7 : 4, 0.4);
    if (!deep) {
      tips.push([e, d]);
      return;
    }
    tips.push([q, d]);
    const n = deep > 1 ? 4 : 3, o = r() * TAU;
    for (let i = 0; i < n; i++) {
      const a = o + i / n * TAU, s = new T.Vector3(Math.cos(a), 0.35 + r() * 0.35, Math.sin(a)).multiplyScalar(0.85).add(d).normalize();
      grow(e, s, l * (0.66 + r() * 0.14), t * 0.5, deep - 1);
    }
  };
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * TAU + r() * 0.5;
    grow([0.03, 1.9 + i * 0.16, 0.05], new T.Vector3(Math.cos(a) * 0.9, 0.75 + r() * 0.5, Math.sin(a) * 0.9).normalize(), 1.55 + r() * 0.35, 0.12, 2);
  }
  grow([0.02, 2.5, 0.06], new T.Vector3(0.1, 1, 0.05).normalize(), 1.7, 0.15, 2);
  for (const [e, d] of tips) for (let i = 0; i < 2; i++) {
    const a = r() * TAU, s = new T.Vector3(Math.cos(a), (r() - 0.5) * 1.4, Math.sin(a)).normalize(), v = d.clone().multiplyScalar(0.7).add(new T.Vector3(r() - 0.5, r() * 0.5 - 0.3, r() - 0.5)).normalize(), L = 1.30 + r() * 0.5;
    const from = [e[0] - v.x * L * 0.35, e[1] - v.y * L * 0.35, e[2] - v.z * L * 0.35], depth = Math.min(1, Math.hypot(e[0], e[1] - mid[1], e[2]) / 2.6);
    w.card([from, [from[0] + v.x * L, from[1] + v.y * L, from[2] + v.z * L]], L * 1.05, s, BROAD, { mid, shade: 0.42 + 0.58 * depth });
  }
  return w.build();
}

/** Blue sort: a spire of drooping boughs. */
function spire(seed) {
  const w = new Wood(seed), r = w.r, H = 8.6;
  w.limb([[0, -0.4, 0, 0.30], [0, 0.5, 0, 0.20], [0.03, H * 0.5, 0, 0.11], [0, H, 0, 0.015]], 8);
  for (let y = 0.75, i = 0; y < H * 0.97; i++) {
    const t = y / H, L = (1 - t) ** 0.85 * 2.5 + 0.22, n = Math.max(3, Math.round(8 - t * 4)), o = i * 1.1;
    for (let j = 0; j < n; j++) {
      const a = o + j / n * TAU + (r() - 0.5) * 0.3, l = L * (0.82 + r() * 0.3), dy = 0.10 - (1 - t) * 0.38, x = Math.cos(a), z = Math.sin(a);
      w.card([[x * 0.05, y, z * 0.05], [x * l * 0.55, y + dy * l * 0.55, z * l * 0.55], [x * l, y + dy * l * 0.8, z * l]], l * 0.82, new T.Vector3(-z, (r() - 0.5) * 0.35, x), NEEDLE, { mid: [0, y - 1.3, 0], shade: 0.62 + 0.38 * t, fold: 0.05, sway: 0.5 });
    }
    y += 0.30 + (1 - t) * 0.20;
  }
  w.card([[0, H * 0.93, 0], [0, H * 1.04, 0]], 0.35, new T.Vector3(1, 0, 0), NEEDLE, { mid: [0, H * 0.8, 0] });
  return w.build();
}

export const SORTS = [
  { make: fern, tall: 6.4, wide: 5.4, bark: [0.30, 0.22, 0.15] },
  { make: broad, tall: 8.4, wide: 8.0, bark: [0.30, 0.25, 0.22] },
  { make: spire, tall: 9.4, wide: 5.6, bark: [0.30, 0.24, 0.22] },
];

/** All three, once. `shots` is a strip of their pictures, side on, for the ones far away. */
let kept = null;
export function grove(renderer, size = 256) {
  if (kept) return kept;
  const sheet = leaves(1024), shapes = SORTS.map((s, i) => s.make(5 + i * 7));
  const rt = new T.WebGLRenderTarget(size * 3, size, { depthBuffer: true, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter });
  const scene = new T.Scene(), cam = new T.OrthographicCamera(-0.5, 0.5, 1, 0, -20, 20), was = renderer.getRenderTarget(), auto = renderer.autoClear, col = renderer.getClearColor(new T.Color()).clone(), al = renderer.getClearAlpha();
  const mat = (i) => new T.ShaderMaterial({
    glslVersion: T.GLSL3, side: T.DoubleSide, uniforms: { uSheet: { value: sheet }, uBark: { value: new T.Vector3(...SORTS[i].bark) } },
    vertexShader: 'attribute vec3 leaf; varying vec2 vUv; varying vec3 vL; varying vec3 vN; void main() { vUv = uv; vL = leaf; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
    // Red is how light the leaf is, green how much it faces up, blue whether it's leaf or bark.
    fragmentShader: `precision highp float; out vec4 col; varying vec2 vUv; varying vec3 vL; varying vec3 vN; uniform sampler2D uSheet;
      void main() { vec4 t = texture(uSheet, vUv); if (vL.x > .5 && t.a < .42) discard; col = vec4(dot(t.rgb, vec3(.35, .5, .15)) * vL.z, normalize(vN).y * .5 + .5, vL.x, 1.); }`,
  });
  renderer.autoClear = false;
  renderer.setRenderTarget(rt);
  renderer.setClearColor(0x000000, 0);
  renderer.clear();
  shapes.forEach((g, i) => {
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
  kept = { sheet, shapes, shots: rt.texture };
  return kept;
}
