// The Inspector's Companion: a book that talks. It's held in your left hand, it looks up whatever you're looking at, and
// it goes on a bit. What it says is in entries.js and what it draws is in drawings.js; this is the thing itself.
import * as T from '../vendor/three.js';
import { DRAW } from './drawings.js';
import { AFTER, ASIDES, ENTRIES, VOICE, words, LATER } from './entries.js';
import { PLACES, PY, R, SLIP, U, into, toPolar } from './layout.js';
import { INK, Pen, clamp, ease } from './pen.js';
import { scan, shapes } from './scans.js';
import { RAD, len, mul } from './sphere.js';
import { CROWN } from './top.js';

const W = 0.196, H = 0.152, D = 0.021; // the case, in metres
const GLASS = { x: 0.009, y: 0.0125, w: 0.156, h: 0.107 };
const TW = 1024, TH = 704, KEEP = 'slip42.companion';
/** Which entry goes with a thing you can put a hand to. */
const ABOUT = { heights: 'mountains', dock: 'dock' };

const near = (a, b, dt, k) => a + (b - a) * (1 - Math.exp(-dt * k));

// ---------------------------------------------------------------- what it's made of

const paper = (w, h, draw) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.anisotropy = 8;
  return t;
};

/** Leather, from the side the cow didn't mind: little cushions with creases between them. */
function hide(n = 384) {
  const cell = 9, m = Math.floor(n / cell), pts = Array.from({ length: m * m }, (_, i) => [(i % m + Math.random()) * n / m, (Math.floor(i / m) + Math.random()) * n / m]);
  const bump = new Uint8ClampedArray(n * n * 4), tint = new Uint8ClampedArray(n * n * 4);
  const wear = Array.from({ length: 17 * 17 }, Math.random), soft = (x, y) => {
    const i = Math.floor(x), j = Math.floor(y), u = ease(x - i), v = ease(y - j), at = (a, b) => wear[(b & 15) * 17 + (a & 15)];
    return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
  };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let a = 1e9, b = 1e9;
    const ci = Math.floor(x * m / n), cj = Math.floor(y * m / n);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const p = pts[((cj + j + m) % m) * m + ((ci + i + m) % m)];
      let dx = Math.abs(p[0] - x), dy = Math.abs(p[1] - y);
      if (dx > n / 2) dx = n - dx;
      if (dy > n / 2) dy = n - dy;
      const d = dx * dx + dy * dy;
      if (d < a) b = a, a = d;
      else if (d < b) b = d;
    }
    const q = (y * n + x) * 4, e = clamp((Math.sqrt(b) - Math.sqrt(a)) / 4.2), w = soft(x / n * 16, y / n * 16) * 0.6 + soft(x / n * 48 + 3, y / n * 48) * 0.4;
    bump[q] = bump[q + 1] = bump[q + 2] = 60 + 150 * Math.sqrt(e) + 30 * w;
    const v = 150 + 70 * e * 0.6 + 60 * (w - 0.5);
    tint[q] = v * 1.04;
    tint[q + 1] = v;
    tint[q + 2] = v * 0.93;
    bump[q + 3] = tint[q + 3] = 255;
  }
  const make = (d) => paper(n, n, (g) => g.putImageData(new ImageData(d, n, n), 0, 0));
  const c = make(tint);
  c.colorSpace = T.SRGBColorSpace;
  return { bump: make(bump), tint: c };
}

/** Brass that's been in a pocket with some keys. */
const scuffs = () => paper(512, 512, (g, w, h) => {
  g.fillStyle = 'rgb(118,118,118)';
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 60; i++) {
    const x = Math.random() * w, y = Math.random() * h, r = 20 + Math.random() * 80, v = Math.random() < 0.5 ? 60 : 200, q = g.createRadialGradient(x, y, 0, x, y, r);
    q.addColorStop(0, `rgba(${v},${v},${v},.22)`);
    q.addColorStop(1, `rgba(${v},${v},${v},0)`);
    g.fillStyle = q;
    g.fillRect(0, 0, w, h);
  }
  for (let i = 0; i < 420; i++) {
    const x = Math.random() * w, y = Math.random() * h, a = Math.random() * 7, l = 6 + Math.random() ** 3 * 120;
    g.strokeStyle = `rgba(${Math.random() < 0.6 ? '220,220,220' : '50,50,50'},${0.1 + Math.random() * 0.35})`;
    g.lineWidth = 0.5 + Math.random() * 0.9;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + Math.random() * 6, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l);
    g.stroke();
  }
});

/** What's collected in the corners of the brass since anybody last did it. */
const tarnish = () => paper(256, 256, (g, w, h) => {
  g.fillStyle = '#e6dfd0';
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 260; i++) {
    const x = Math.random() * w, y = Math.random() * h, r = 4 + Math.random() ** 2 * 46, a = 0.05 + Math.random() * 0.22, q = g.createRadialGradient(x, y, 0, x, y, r);
    q.addColorStop(0, `rgba(${Math.random() < 0.8 ? '74,52,28' : '70,84,66'},${a})`);
    q.addColorStop(1, 'rgba(74,52,28,0)');
    for (const [u, v] of [[0, 0], [w, 0], [-w, 0], [0, h], [0, -h]]) {
      g.setTransform(1, 0, 0, 1, u, v);
      g.fillStyle = q;
      g.fillRect(-w, -h, w * 3, h * 3);
    }
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
});

/** Herringbone, for a sleeve: the colour of it and the height of it. */
const tweed = (rise) => paper(256, 256, (g, w) => {
  const S = 8;
  g.fillStyle = rise ? '#555' : '#3b3a33';
  g.fillRect(0, 0, w, w);
  for (let y = -S; y < w + S; y += 4) for (let x = 0; x < w; x += 2) {
    const col = Math.floor(x / 32), up = col % 2 ? x % 32 : 32 - (x % 32), on = Math.floor((y + up) / S) % 2 === 0;
    const v = Math.random();
    g.fillStyle = rise ? `rgb(${on ? 190 + v * 50 : 90 + v * 50},0,0)`.replace(/rgb\((\d+\.?\d*),0,0\)/, (_, q) => `rgb(${q | 0},${q | 0},${q | 0})`) : on ? `rgb(${112 + v * 34 | 0},${104 + v * 30 | 0},${84 + v * 26 | 0})` : `rgb(${54 + v * 22 | 0},${56 + v * 20 | 0},${50 + v * 18 | 0})`;
    g.fillRect(x, y, 2.4, 3.2);
    if (!rise && v > 0.988) {
      g.fillStyle = ['#8a4a2c', '#5f7a5c', '#b08a44'][Math.floor(Math.random() * 3)];
      g.fillRect(x, y, 3, 3);
    }
  }
});

const round = (w, h, r, x = 0, y = 0, into_ = new T.Shape()) => {
  const a = x - w / 2, b = y - h / 2;
  into_.moveTo(a + r, b);
  into_.lineTo(a + w - r, b);
  into_.absarc(a + w - r, b + r, r, -Math.PI / 2, 0, false);
  into_.lineTo(a + w, b + h - r);
  into_.absarc(a + w - r, b + h - r, r, 0, Math.PI / 2, false);
  into_.lineTo(a + r, b + h);
  into_.absarc(a + r, b + h - r, r, Math.PI / 2, Math.PI, false);
  into_.lineTo(a, b + r);
  into_.absarc(a + r, b + r, r, Math.PI, Math.PI * 1.5, false);
  return into_;
};
/** A shape with some thickness and its edges rubbed off, standing on z. */
const slab = (shape, depth, bevel, z = 0, segs = 3) => new T.ExtrudeGeometry(shape, { depth: Math.max(1e-5, depth - bevel * 2), bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: segs, curveSegments: 10 }).translate(0, 0, z + bevel);

export class Companion {
  constructor(game) {
    this.game = game;
    this.g = new T.Group();
    this.g.visible = false;
    game.scene.add(this.g);
    this.up = false;
    this.k = 0;
    this.id = null;
    this.step = 0;
    this.t = 0;
    this.began = [];
    this.sway = [0, 0];
    this.last = [];
    this.drawn = -1;
    this.offer = null;
    this.aloud = false;
    this.opened = 0;
    this.read = new Set();
    try {
      for (const k of JSON.parse(localStorage.getItem(KEEP) ?? '[]')) if (ENTRIES[k]) this.read.add(k);
    } catch { /* it'll have to read them again */ }
    this.build();
  }

  get count() {
    return [this.read.size, Object.keys(ENTRIES).length];
  }

  build() {
    const skin = hide(), rub = scuffs(), add = (geo, mat, x = 0, y = 0, z = 0) => {
      const m = new T.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.receiveShadow = true;
      this.g.add(m);
      return m;
    };
    for (const t of [skin.bump, skin.tint]) t.repeat.set(9, 9);
    rub.repeat.set(5, 5);
    const grime = tarnish();
    grime.repeat.set(5, 5);
    grime.colorSpace = T.SRGBColorSpace;
    const leather = new T.MeshStandardMaterial({ color: 0x35524a, map: skin.tint, bumpMap: skin.bump, bumpScale: 0.9, roughness: 0.58 });
    const brass = new T.MeshStandardMaterial({ color: 0xb6a273, map: grime, metalness: 1, roughness: 0.80, roughnessMap: rub, bumpMap: rub, bumpScale: 0.10 });
    const dark = new T.MeshStandardMaterial({ color: 0x0d0c0b, roughness: 0.5 });
    const ivory = new T.MeshStandardMaterial({ color: 0xd9cba6, roughness: 0.34, bumpMap: rub, bumpScale: 0.03 });
    this.mats = [leather, brass, dark, ivory];
    // The case, with a hole in the front for the glass.
    const front = D / 2, hole = (shape, w, h, r) => {
      shape.holes.push(round(w, h, r, GLASS.x, GLASS.y, new T.Path()));
      return shape;
    };
    add(slab(round(W, H, 0.013), D - 0.004, 0.0022, -D / 2), leather);
    add(slab(hole(round(W, H, 0.013), GLASS.w + 0.006, GLASS.h + 0.006, 0.009), 0.005, 0.0016, front - 0.005), leather);
    // A brass lip round the glass.
    const lip = round(GLASS.w + 0.0085, GLASS.h + 0.0085, 0.010, GLASS.x, GLASS.y);
    lip.holes.push(round(GLASS.w - 0.0015, GLASS.h - 0.0015, 0.0068, GLASS.x, GLASS.y, new T.Path()));
    add(slab(lip, 0.0058, 0.0012, front - 0.0042, 4), brass);
    // Corners.
    for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const c = new T.Shape(), a = 0.021, r = 0.0136, x = sx * (W / 2 + 0.0005), y = sy * (H / 2 + 0.0005);
      const pts = [];
      for (let i = 0; i <= 8; i++) {
        const q = (i / 8) * Math.PI / 2;
        pts.push([x - sx * r + sx * r * Math.sin(q), y - sy * r + sy * r * Math.cos(q)]);
      }
      const all = [[x - sx * a, y], ...pts, [x, y - sy * a], [x - sx * a * 0.46, y - sy * a * 0.46]];
      if (sx * sy < 0) all.reverse();
      all.forEach(([p, q], i) => (i ? c.lineTo(p, q) : c.moveTo(p, q)));
      add(slab(c, D + 0.0012, 0.0008, -D / 2 - 0.0006, 2), brass);
    }
    // Stitching, a little uneven.
    const n = 128, stitch = new T.InstancedMesh(new T.CapsuleGeometry(0.00032, 0.0021, 3, 6), new T.MeshStandardMaterial({ color: 0xb9a578, roughness: 0.9 }), n), M = new T.Matrix4(), Q = new T.Quaternion(), Z = new T.Vector3(0, 0, 1);
    const edge = round(W - 0.0095, H - 0.0095, 0.0095).getSpacedPoints(n * 2);
    for (let i = 0; i < n; i++) {
      const [a, b] = [edge[i * 2], edge[(i * 2 + 1) % edge.length]], far = Math.abs(a.x) > W / 2 - 0.021 && Math.abs(a.y) > H / 2 - 0.021;
      Q.setFromAxisAngle(Z, Math.atan2(b.y - a.y, b.x - a.x) - Math.PI / 2 + (Math.random() - 0.5) * 0.12);
      stitch.setMatrixAt(i, M.compose(new T.Vector3((a.x + b.x) / 2, (a.y + b.y) / 2, front + 0.0001), Q, new T.Vector3(1, 1, 1).multiplyScalar(far ? 0.001 : 1)));
    }
    stitch.receiveShadow = true;
    this.g.add(stitch);
    // Under the glass, along the bottom: what it says on the front, a lamp, a wheel and two keys.
    const low = -H / 2 + 0.0142;
    const gilt = paper(1024, 128, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      g.fillStyle = '#fff';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = '96px "Hammersmith One", "Gill Sans", sans-serif';
      g.fillText('IT’S PROBABLY FINE', w / 2, h / 2 + 6, w - 20);
      g.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 900; i++) g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 1 + Math.random() * 2);
    });
    gilt.wrapS = gilt.wrapT = T.ClampToEdgeWrapping;
    add(new T.PlaneGeometry(0.098, 0.01225), new T.MeshStandardMaterial({ color: 0xdcb878, metalness: 0.55, roughness: 0.42, map: gilt, transparent: true, polygonOffset: true, polygonOffsetFactor: -2 }), 0.005, low, front + 0.0003);
    this.lamp = new T.MeshStandardMaterial({ color: 0x40100a, emissive: 0xff4a1c, emissiveIntensity: 0, roughness: 0.15 });
    add(new T.SphereGeometry(0.0026, 14, 10), this.lamp, -0.0555, low, front);
    add(new T.TorusGeometry(0.0031, 0.0007, 8, 24), brass, -0.0555, low, front + 0.0004);
    const wheel = new T.Group(), knurl = new T.CylinderGeometry(0.0078, 0.0078, 0.0072, 56, 1);
    {
      const p = knurl.attributes.position;
      for (let i = 0; i < p.count; i++) if (i % 2) p.setXYZ(i, p.getX(i) * 0.945, p.getY(i), p.getZ(i) * 0.945);
      knurl.computeVertexNormals();
    }
    const w1 = new T.Mesh(knurl, brass);
    w1.rotation.z = Math.PI / 2;
    wheel.add(w1);
    wheel.position.set(0.0815, low, front - 0.0036);
    this.g.add(wheel);
    this.wheel = wheel;
    add(slab(round(0.0125, 0.0205, 0.003), 0.0012, 0.0004, front - 0.0009), brass, 0.0815, low);
    this.keys = [0.0605, 0.0705].map((x) => add(slab(round(0.0078, 0.0098, 0.0022), 0.0034, 0.0011, front - 0.0012), ivory, x, low));
    // Somewhere for the voice to come out.
    const slot = slab(round(0.0085, 0.0011, 0.0005), 0.0006, 0, front - 0.0002);
    for (let i = 0; i < 6; i++) add(slot, dark, -0.0705, low - 0.0062 + i * 0.0025);
    // The glass, which bulges.
    this.c = document.createElement('canvas');
    this.c.width = TW;
    this.c.height = TH;
    this.pen = new Pen(this.c.getContext('2d'));
    this.tex = new T.CanvasTexture(this.c);
    this.tex.colorSpace = T.SRGBColorSpace;
    this.tex.anisotropy = 4;
    this.tex.generateMipmaps = true;
    const tube = new T.PlaneGeometry(GLASS.w, GLASS.h, 24, 16), P = tube.attributes.position;
    for (let i = 0; i < P.count; i++) {
      const u = P.getX(i) / GLASS.w * 2, v = P.getY(i) / GLASS.h * 2;
      P.setZ(i, 0.0016 * (1 - u * u) * (1 - v * v) + 0.0009 * (1 - (u * u + v * v) / 2));
    }
    tube.computeVertexNormals();
    this.glass = new T.MeshStandardMaterial({ color: 0x070605, roughness: 0.07, emissive: 0xffffff, emissiveMap: this.tex, emissiveIntensity: 1, envMapIntensity: 0.55 });
    const g = add(tube, this.glass, GLASS.x, GLASS.y, front - 0.0012);
    g.receiveShadow = false;
    this.hand();
    this.blank();
  }

  /** The hand it's in, and the sleeve that's in. */
  hand() {
    const map = scan('hand-c', { flat: [150, 108, 84], srgb: true, wrap: false });
    const flesh = new T.MeshStandardMaterial({ map, bumpMap: map, bumpScale: 1.1, roughness: 0.55 });
    this.mats.push(flesh);
    shapes('hand.bin').then(({ hand }) => {
      const g = new T.BufferGeometry();
      for (const [name, n] of [['position', 3], ['normal', 3], ['uv', 2]]) g.setAttribute(name, new T.BufferAttribute(hand[name], n));
      g.setIndex(new T.BufferAttribute(hand.index, 1));
      const m = new T.Mesh(g, flesh);
      m.receiveShadow = true;
      this.g.add(m);
    }).catch((e) => console.warn(`no hand: ${e.message}`));
    // Round the arm from just above the wrist, off out of sight.
    const wrist = new T.Vector3(-0.082, -0.119, -0.027), dir = new T.Vector3(-0.30, -0.86, 0.30).normalize(), side = new T.Vector3(0.86, -0.5, 0).addScaledVector(dir, -new T.Vector3(0.86, -0.5, 0).dot(dir)).normalize(), out = dir.clone().cross(side);
    const cuff = (rings, wide, deep, rough) => {
      const n = 72, pos = [], uv = [], idx = [];
      rings.forEach(([s, r, fold], j) => {
        for (let i = 0; i <= n; i++) {
          const a = (i / n) * Math.PI * 2, f = 1 + fold * (Math.sin(a * 3 + s * 60) * 0.5 + Math.sin(a * 5 - s * 95 + 1) * 0.35 + Math.sin(a * 2 + s * 140) * 0.4);
          const p = wrist.clone().addScaledVector(dir, s).addScaledVector(side, Math.cos(a) * wide * r * f).addScaledVector(out, Math.sin(a) * deep * r * f);
          pos.push(p.x, p.y, p.z);
          uv.push(i / n * rough, j / rings.length * 0.001 + s * rough / (wide * 6.6));
        }
        if (j) for (let i = 0; i < n; i++) {
          const a = (j - 1) * (n + 1) + i, b = j * (n + 1) + i;
          idx.push(a, a + 1, b, a + 1, b + 1, b);
        }
      });
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      return g;
    };
    const cloth = tweed(false), rise = tweed(true);
    cloth.colorSpace = T.SRGBColorSpace;
    const wool = new T.MeshStandardMaterial({ map: cloth, bumpMap: rise, bumpScale: 1.6, roughness: 0.95, side: T.DoubleSide }), cotton = new T.MeshStandardMaterial({ color: 0xcfc6b2, roughness: 0.85, side: T.DoubleSide });
    this.mats.push(wool, cotton);
    const at = 0.018, sleeve = [[at + 0.007, 0.90, 0], [at + 0.0015, 0.955, 0], [at, 1.0, 0.004], [at + 0.002, 1.045, 0.006], [at + 0.008, 1.05, 0.010]];
    for (let s = at + 0.013; s < 0.34; s += 0.0055) sleeve.push([s, 1.05 + (s - at) * 1.0, 0.012 + Math.min(1, (s - at) * 9) * 0.035]);
    const shirt = [[at + 0.005, 0.84, 0], [at - 0.0125, 0.86, 0], [at - 0.014, 0.885, 0.004], [at - 0.012, 0.915, 0.006], [at + 0.015, 0.93, 0.01]];
    for (const [g, m] of [[cuff(sleeve, 0.0375, 0.031, 6), wool], [cuff(shirt, 0.0375, 0.031, 1), cotton]]) {
      const q = new T.Mesh(g, m);
      q.receiveShadow = true;
      this.g.add(q);
    }
  }

  // ---------------------------------------------------------------- opening and shutting

  /** Whether there's a hand free to hold it. */
  get can() {
    const g = this.game;
    return ['shift', 'top', 'ride'].includes(g.phase) && g.launchT < 0 && !g.grip && !g.handy && !g.zoomed && !(g.phase === 'shift' && g.shift.is('clock'));
  }

  /** A new shift, or a new place: put it away, and forget what it was going on about. */
  reset() {
    this.shut();
    this.k = 0;
    this.g.visible = false;
    this.offer = null;
    this.nudge = 0;
  }

  toggle() {
    if (this.up) this.shut();
    else this.open();
  }

  open(id = null) {
    if (!this.can) return false;
    const g = this.game;
    this.up = true;
    this.warm = this.k > 0.05 ? this.warm : 0;
    g.closeNote();
    g.sound.book?.(1);
    if (!id) {
      const s = this.subject();
      if (!this.opened) id = 'companion';
      else if (this.offer && (!s || this.read.has(s) || s === 'gallery' || s === 'yard')) id = this.offer;
      else id = s ?? this.aside();
    }
    this.opened++;
    this.turn(id);
    return true;
  }

  shut() {
    if (!this.up) return;
    this.up = false;
    this.hush();
    this.game.sound.book?.(0);
    if (!this.game.line) this.game.ui.caption('', '');
  }

  hush() {
    if (this.saying != null && !this.game.line) this.game.sound.quiet();
    this.saying = this.utter = null;
    try {
      if (this.aloud) speechSynthesis.cancel();
    } catch { /* it never could talk */ }
  }

  /** Go to an entry. */
  turn(id) {
    if (!ENTRIES[id]) return;
    this.hush();
    this.id = id;
    this.whim = null;
    this.text = words(id, this.game);
    this.t = 0;
    this.step = 0;
    this.began = [0];
    this.over = false;
    this.last = [...this.last, id].slice(-9);
    if (id === this.offer) this.offer = null;
    if (this.opened > 1 || this.k > 0.5) this.game.sound.leaf?.();
    if (!this.read.has(id)) {
      this.read.add(id);
      try {
        localStorage.setItem(KEEP, JSON.stringify([...this.read]));
      } catch { /* a private window */ }
    }
  }

  /** On to the next sentence, or the next thing. */
  go() {
    if (!this.up) return;
    this.game.sound.tick(0.6);
    if (this.game.line) {
      this.game.line.t = this.game.line.dur;
      return;
    }
    if (this.step < this.text.lines.length - 1) this.on();
    else this.turn(this.next());
    this.press = 1;
  }

  /** The little wheel on the front, by whatever you've got that turns. */
  wheel_(by) {
    if (!this.up || !by || this.t_ > this.game.time - 0.22) return this.up;
    this.t_ = this.game.time;
    if (by > 0) this.go();
    else {
      this.game.sound.tick(0.6);
      if (this.step) {
        this.hush();
        this.over = false;
        this.began.length = this.step--;
        this.began[this.step] = this.t;
      } else if (this.last.length > 1) {
        this.last.pop();
        this.turn(this.last.pop());
      }
    }
    return true;
  }

  on() {
    this.hush();
    this.step++;
    this.began[this.step] = this.t;
  }

  next() {
    if (this.offer && this.offer !== this.id && this.allowed(this.offer)) return this.offer;
    const s = this.subject();
    if (s && s !== this.id && !this.last.includes(s)) return s;
    const e = ENTRIES[this.id], see = e.see.filter((k) => !this.last.includes(k) && this.allowed(k)), fresh = see.filter((k) => !this.read.has(k));
    return fresh[0] ?? see[0] ?? this.aside();
  }

  allowed(k) {
    return k !== 'crown' && (k !== 'beast' || !!this.game.herds.recipe) && (LATER[k] ?? 0) <= (this.game.out.on ? this.game.out.later.era : 0);
  }

  aside() {
    const l = ASIDES.filter((k) => !this.last.includes(k)), fresh = l.filter((k) => !this.read.has(k)), from = fresh.length ? fresh : l;
    return (this.whim ??= from[Math.floor(Math.random() * from.length)]);
  }

  /** What it'd do if you pressed the button. */
  prompt() {
    if (this.game.line) return 'Go on';
    if (this.step < this.text.lines.length - 1) return 'Go on';
    const n = this.next_ ??= this.next(), s = this.subject();
    return n === s ? `Look up: ${words(n, this.game).name}` : `And another thing: ${words(n, this.game).name}`;
  }

  /** Somebody's just had a job stamped, and it's got something to say about it. */
  stamped(job) {
    const id = AFTER[job];
    if (!id) return;
    this.offer = id;
    this.ring = 2.2;
  }

  /** The small print about how to work it, until you've got the idea. */
  hint(touch) {
    if (this.up) return this.opened < 4 ? (touch ? 'The book button puts it away' : 'G puts it away') : '';
    if (!this.can || this.game.line || this.nudge <= 0 || this.read.size > 24) return '';
    if (this.offer && this.opened) return touch ? 'The Companion’s got something to say' : 'G: the Companion’s got something to say';
    return touch ? 'The book button: ask the Companion about whatever you’re looking at' : 'G: ask the Companion about whatever you’re looking at';
  }

  // ---------------------------------------------------------------- what you're pointing it at

  /** The entry for whatever's in front of you, or nothing. */
  subject() {
    const g = this.game, eye = g.camera.position, f = new T.Vector3(0, 0, -1).applyQuaternion(g.camera.quaternion), known = (k) => (ENTRIES[k] ? k : null);
    if (g.phase === 'top' || (g.phase === 'ride' && g.out.on)) return this.outside(eye, f);
    if (g.phase === 'ride') {
      if (g.docked || !g.flying) return 'dock';
      return f.y < -0.93 ? 'wire' : this.beyond(eye, f) ?? 'dock';
    }
    const h = g.reach();
    if (h) {
      const k = h.about ?? h.who;
      if (known(ABOUT[k] ?? k)) return ABOUT[k] ?? k;
    }
    // Somebody across the way.
    let best = null, most = 0.9986;
    for (const [id, p] of Object.entries(g.crew)) {
      if (!p.g.visible) continue;
      const d = p.g.position.clone();
      d.y += p.free ? -0.9 : 1.35;
      d.sub(eye);
      const l = d.length(), c = d.dot(f) / l + Math.min(0.02, 0.05 / l);
      if (l < 32 && c > most) best = id, most = c;
    }
    if (best) return known(best);
    if (g.cloud.mode !== 'hidden' && g.cloud.g.visible) {
      const d = g.cloud.g.position.clone().sub(eye), l = d.length();
      if (l < 12 && d.dot(f) / l > 0.96) return 'cloud';
    }
    // Along the deck, until it meets the front of somewhere.
    const flat = Math.hypot(f.x, f.z);
    for (let s = 1; s < 60 && flat > 0.3; s += 0.5) {
      const x = eye.x + f.x * s, y = eye.y + f.y * s, z = eye.z + f.z * s;
      if (y < 0) {
        const [, r] = toPolar(x, z);
        if (r < 471.2) return f.y < -0.4 ? 'falling' : this.beyond(eye, f) ?? 'falling';
        return r > 479.4 && r < 481.6 ? 'line' : 'gallery';
      }
      for (const p of this.crowd()) if (Math.hypot(p.x - x, p.z - z) < 0.55 && y < 1.9) return 'hands';
      for (const p of PLACES) {
        const [u, v] = into(p.th, x, z);
        if (v > 0 && v < 14 && Math.abs(u) < 8 && y < 7) return known(ABOUT[p.id] ?? p.id);
      }
    }
    return this.beyond(eye, f) ?? 'yard';
  }

  crowd() {
    return (this.game.extras.people ?? []).map((p) => p.g?.position).filter(Boolean);
  }

  /** Over the rail: worlds, mostly. */
  beyond(eye, f) {
    const g = this.game, P = g.frame.out(eye), d = g.frame.turn(f), o = new T.Vector3(P[0] / U, PY + P[1] / U, P[2] / U), v = new T.Vector3(...d);
    const hit = (x, y, z, r) => {
      const q = new T.Vector3(x, y, z).sub(o), b = q.dot(v);
      return b > 0 && q.lengthSq() - b * b < r * r ? b : 0;
    };
    const w = g.worldAt(), all = [['world', hit(w.x, w.y, w.z, R)], ['next41', hit(-SLIP, PY, 0, 250)], ['next43', hit(SLIP, PY, 0, R)], ['next44', hit(SLIP * 2, PY, 0, 262)], ['next40', hit(-SLIP * 2, PY, 0, 270)]];
    if (g.moon) all.push(['moon', hit(g.moon.position.x, g.moon.position.y, g.moon.position.z, 66)]);
    const first = all.filter((q) => q[1]).sort((a, b) => a[1] - b[1])[0];
    if (first) return first[0];
    return d[1] > 0.1 && d[1] < 0.42 ? 'cranes' : null;
  }

  /** Out of doors. */
  outside(eye, f) {
    const g = this.game, along = (p, wide) => {
      const d = p.clone().sub(eye), l = d.length();
      return d.dot(f) / l > Math.cos(Math.min(1.2, Math.atan2(wide, l) + 0.03)) ? l : 0;
    };
    const late = g.out.on && g.out.later.about(eye, f);
    if (late) return late;
    if (g.herds.recipe) for (let s = 1.5; s < 160; s *= 1.14) if (g.herds.near(eye.clone().addScaledVector(f, s), 1.2 + s * 0.045)) return 'beast';
    if (g.cloud.g.visible && along(g.cloud.g.position, 0.5)) return 'cloud';
    if (g.atSite && !g.out.on && g.shift.is('snags')) for (const [k, q] of Object.entries(g.top.snags ?? {})) if (!g.shift.snags.has(k) && q?.p && along(q.p, 0.8)) return 'snag';
    if (g.atSite && g.shift.is('byhand') && along(CROWN.clone().setY(CROWN.y + 1), 1.4)) return 'crown';
    if (g.phase === 'top' && along(g.frame.in(g.car.p).add(new T.Vector3(0, 1.3, 0)), 1.6)) return 'dock';
    if (g.atSite && g.top.odd?.seen(eye, f)) return 'oddity';
    // Down to whatever ground it is.
    const from = g.frame.out(eye), way = g.frame.turn(f), P = g.planet;
    for (let s = 1.2; s < 60e3; s *= 1.06) {
      const p = from.map((q, i) => q + way[i] * s), r = len(p), d = mul(p, 1 / r), h = P.height(d);
      if (s < 90 && g.meadow.solid(d, 0.35 + s * 0.012) && r - RAD - h < 14) return 'tree';
      if (r - RAD < Math.max(h, P.sea)) {
        if (h < P.sea) return 'waves';
        if (s > 1500 && h - g.planet.siteH > 500) return 'mountains';
        const u = P.u, cold = u.uSnow.value > 0.5 && h > 2600;
        return cold ? 'snow' : s > 700 ? 'horizon' : s < 3 ? 'ground' : 'moss';
      }
    }
    if (!g.out.on) return this.beyond(eye, f) ?? 'yard';
    const sky = g.out.sky.u, v = new T.Vector3(...way), up = sky.uUpAt.value, mu = g.out.mu ?? 0;
    if (v.dot(sky.uSunAt.value) > 0.985) return mu < 0.12 ? 'morning' : 'sun';
    if (g.out.sky.moon && v.dot(sky.uMoonAt.value) > 0.994) return 'moon';
    if (v.dot(up) < 0.05) return mu > 0 && mu < 0.12 && v.dot(sky.uSunAt.value) > 0.8 ? 'morning' : 'horizon';
    return mu < -0.1 ? 'stars' : v.dot(up) > 0.75 ? 'sky' : 'yourworld';
  }

  // ---------------------------------------------------------------- every frame

  update(dt) {
    const g = this.game;
    if (this.up && !this.can) this.shut();
    if (!g.line && !g.lines.length && this.can) {
      this.nudge -= dt;
      if (this.ring > 0 && (this.ring -= dt) <= 0) {
        g.sound.ting?.();
        this.nudge = 9;
      }
    }
    this.k = near(this.k, this.up ? 1 : 0, dt, this.up ? 8 : 10);
    if (!this.up && this.k < 0.004) this.k = 0;
    this.g.visible = this.k > 0;
    if (!this.k) return;
    const held = !!g.line;
    this.warm = Math.min(1, (this.warm ?? 0) + (this.up ? dt / 0.75 : 0));
    if (this.up && !held && this.warm > 0.55) {
      this.t += dt;
      const L = this.text.lines[this.step], dur = Math.max(2.6, 1.5 + L.length * 0.057);
      if (!this.over && this.saying !== this.step) this.speak(L, dur);
      const done = this.aloud ? this.spoken : this.t - this.began[this.step] > dur;
      if (done && this.step < this.text.lines.length - 1) this.on();
      else if (done && !this.over) {
        this.over = true;
        g.ui.caption('', '');
      }
    } else if (held && this.saying != null) this.hush();
    this.next_ = null;
    this.place(dt);
    this.lamp.emissiveIntensity = this.up ? (this.over ? 0.8 : 2.4 + 1.2 * Math.sin(this.t * 11)) / Math.max(0.3, g.eyes) : 0;
    this.press = near(this.press ?? 0, 0, dt, 9);
    this.keys[1].position.z = -0.0012 * this.press;
    this.wheel.rotation.x = -this.t * (this.over ? 0 : 0.25) - this.step * 0.6;
    this.glass.emissiveIntensity = 1.55 * ease(this.warm) / Math.max(0.25, g.eyes);
    if (Math.abs(this.t - this.drawn) > 1 / 32 || this.warm < 1) this.draw();
  }

  speak(text, dur) {
    const g = this.game;
    this.saying = this.step;
    this.spoken = false;
    g.ui.caption(VOICE.name, text);
    if (!this.aloud) {
      g.sound.speak(VOICE, Math.min(dur - 0.9, text.length * 0.043), text);
      return;
    }
    const u = (this.utter = new SpeechSynthesisUtterance(text));
    u.lang = 'en-GB';
    u.rate = 1.02;
    u.voice = speechSynthesis.getVoices().find((v) => v.lang === 'en-GB') ?? null;
    u.onend = u.onerror = () => {
      if (this.utter === u) this.spoken = true;
    };
    speechSynthesis.speak(u);
  }

  /** Whether this browser can read it out at all. */
  get voices() {
    return typeof speechSynthesis !== 'undefined' && typeof SpeechSynthesisUtterance !== 'undefined';
  }

  /** In front of you, a bit to one side, and never quite still. */
  place(dt) {
    const g = this.game, cam = g.camera, tan = Math.tan(cam.fov * Math.PI / 360), tall = cam.aspect < 1;
    // Far enough off to fit, on any shape of screen.
    const d = tall ? Math.max(0.17, (W * 1.12) / (2 * tan * cam.aspect)) : Math.max(0.165, H / (2 * tan * 0.56)), hh = d * tan, hw = hh * cam.aspect;
    this.x = tall ? 0.004 : Math.min(hw - W * 0.60, hw * 0.42);
    const y = tall ? hh * 0.02 : hh * 0.03, k = ease(this.k), turn = [g.yaw, g.pitch];
    this.was ??= turn;
    for (const i of [0, 1]) {
      const v = clamp(Math.atan2(Math.sin(turn[i] - this.was[i]), Math.cos(turn[i] - this.was[i])) / Math.max(dt, 1e-3), -3, 3);
      this.sway[i] = near(this.sway[i], v, dt, 7);
    }
    this.was = turn;
    const calm = g.calm ? 0 : 1, b = g.bob ?? 0, time = g.time;
    const off = new T.Vector3(this.x + this.sway[0] * 0.010 + calm * (Math.sin(b) * 0.0035 + Math.sin(time * 0.9) * 0.0008), y - (1 - k) * (hh + H * 0.7) - this.sway[1] * 0.008 + calm * (Math.abs(Math.cos(b)) * 0.003 + Math.sin(time * 1.3) * 0.0010), -d);
    const e = new T.Euler(-0.10 - (1 - k) * 0.9 + this.sway[1] * 0.04, (tall ? 0 : -0.16) + this.sway[0] * 0.05, 0.035 + (1 - k) * 0.25 + calm * Math.sin(b) * 0.008);
    this.g.position.copy(cam.position).add(off.applyQuaternion(cam.quaternion));
    this.g.quaternion.copy(cam.quaternion).multiply(new T.Quaternion().setFromEuler(e));
    this.g.updateMatrixWorld(true);
  }

  blank() {
    const g = this.pen.g;
    g.fillStyle = '#060504';
    g.fillRect(0, 0, TW, TH);
    this.tex.needsUpdate = true;
  }

  /** One picture on the glass. */
  draw() {
    this.drawn = this.t;
    const p = this.pen, { g } = p, w = this.warm;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    const back = g.createRadialGradient(TW / 2, TH / 2, 60, TW / 2, TH / 2, TW * 0.64);
    back.addColorStop(0, '#17110a');
    back.addColorStop(1, '#060504');
    g.fillStyle = back;
    g.fillRect(0, 0, TW, TH);
    if (w < 0.55) {
      // Warming up: a line, and then the line has a picture in it.
      const k = clamp(w / 0.5), h = Math.max(3, TH * ease((w - 0.3) * 4));
      g.fillStyle = INK.c;
      g.globalAlpha = 0.9 * (1 - ease((w - 0.36) * 5));
      g.fillRect(TW / 2 - TW * 0.48 * ease(k * 1.6), TH / 2 - h / 2, TW * 0.96 * ease(k * 1.6), h);
      this.tex.needsUpdate = true;
      return;
    }
    const s = {
      t: this.t, step: this.step, id: this.id, game: this.game, talk: !this.over,
      u: (n) => (this.began[n] === undefined ? 0 : this.t - this.began[n]),
      k: (n, d = 0.8, wait = 0) => (this.began[n] === undefined ? 0 : clamp((this.t - this.began[n] - wait) / d)),
    };
    g.save();
    g.beginPath();
    g.rect(0, 78, TW, 452);
    g.clip();
    g.translate(TW / 2, 306);
    g.scale(0.98, 0.98);
    p.fat = 1;
    DRAW[ENTRIES[this.id].art](p, s);
    g.restore();
    // The heading, which entry it is, and the words, typed as they're said.
    p.text(this.text.name.toUpperCase(), 44, 50, { px: 42, ink: 'a', mid: false });
    const no = `§${Object.keys(ENTRIES).indexOf(this.id) * 7 + 3}`;
    p.text(no, TW - 44 - no.length * 15, 52, { px: 28, ink: 'd', mid: false, typed: true });
    p.line([[44, 80], [TW - 44, 80]], { ink: 'd', w: 2 });
    const L = this.text.lines[this.step], shown = Math.floor((this.t - this.began[this.step]) * 34) + 1, rows = [''];
    for (const word of L.split(' ')) {
      if ((rows.at(-1) + word).length > 50) rows.push('');
      rows[rows.length - 1] += `${word} `;
    }
    let left = shown;
    rows.forEach((q, i) => {
      if (left > 0) p.text(q.slice(0, left), 44, 562 + i * 37, { px: 30, mid: false, typed: true, ink: 'c' });
      left -= q.length;
    });
    if (this.over && this.t % 1 < 0.55) p.text('▸', TW - 60, TH - 34, { px: 30, ink: 'a', mid: false });
    // Lines across it, one brighter than the rest and going somewhere.
    g.globalAlpha = 0.13;
    g.fillStyle = '#000';
    for (let y = 0; y < TH; y += 4) g.fillRect(0, y, TW, 1.6);
    g.globalAlpha = 0.035;
    g.fillStyle = '#ffd9a0';
    g.fillRect(0, ((this.t * 90) % (TH + 160)) - 120, TW, 110);
    g.globalAlpha = 1;
    this.tex.needsUpdate = true;
  }
}
