// A box of parts. Shapes are added one after another and come out as one mesh per material, so a
// whole workshop costs a handful of draw calls. Colour, roughness, metal and glow are per vertex.
import * as T from '../vendor/three.js';
import { MATS } from './gfx.js';
import { SKIN } from './skins.js';

export const C = {
  cream: 0xddd5c2, mint: 0x7f9488, dkmint: 0x33473d, red: 0x7a3426, yellow: 0xc49329, ink: 0x1b2328, steel: 0x8b9196,
  iron: 0x3c4146, wood: 0x8a6b4b, dkwood: 0x4e3a2a, brass: 0xbb9860, copper: 0xb98063, black: 0x17181a, white: 0xeeebe2,
  rubber: 0x1f2022, blue: 0x35596c, lamp: 0xffc98c, cold: 0xd3e6f5, green: 0x5a8a5c, paper: 0xe4dcc8, rust: 0x6b4029,
};

/** Where every lamp on the gallery has its bulb (`socket` says it's one of those), in case anybody ever wants them all at once. */
export const bulbs = [];

const cache = new Map();
const once = (key, make) => cache.get(key) ?? (cache.set(key, make()), cache.get(key));

/** A box with its edges taken off. The flats keep flat normals and the bevels blend between them. */
function bevelBox(w, h, d, b) {
  const pos = [], nor = [], idx = [], id = {};
  const H = [w / 2, h / 2, d / 2];
  for (let a = 0; a < 3; a++) {
    for (const s of [-1, 1]) {
      for (const u of [-1, 1]) {
        for (const v of [-1, 1]) {
          const p = [0, 0, 0], n = [0, 0, 0], a1 = (a + 1) % 3, a2 = (a + 2) % 3;
          p[a] = s * H[a];
          p[a1] = u * (H[a1] - b);
          p[a2] = v * (H[a2] - b);
          n[a] = s;
          const c = [0, 0, 0];
          c[a] = s;
          c[a1] = u;
          c[a2] = v;
          id[`${a}:${c}`] = pos.length / 3;
          pos.push(...p);
          nor.push(...n);
        }
      }
    }
  }
  const at = (i) => new T.Vector3(...pos.slice(i * 3, i * 3 + 3));
  const tri = (i, j, k) => {
    const p = at(i), n = at(j).sub(p).cross(at(k).sub(p));
    const o = at(i).add(at(j)).add(at(k));
    idx.push(...(n.dot(o) >= 0 ? [i, j, k] : [i, k, j]));
  };
  for (let a = 0; a < 3; a++) {
    const a1 = (a + 1) % 3, a2 = (a + 2) % 3;
    const v = (face, s, u, w2) => {
      const c = [0, 0, 0];
      c[a] = s;
      c[a1] = u;
      c[a2] = w2;
      return id[`${face}:${c}`];
    };
    for (const s of [-1, 1]) {
      const q = [v(a, s, -1, -1), v(a, s, 1, -1), v(a, s, 1, 1), v(a, s, -1, 1)];
      tri(q[0], q[1], q[2]);
      tri(q[0], q[2], q[3]);
      // The edge between this face and the next axis's face.
      for (const u of [-1, 1]) {
        const e = [v(a, s, u, -1), v(a, s, u, 1), v(a1, s, u, 1), v(a1, s, u, -1)];
        tri(e[0], e[1], e[2]);
        tri(e[0], e[2], e[3]);
      }
    }
  }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) tri(id[`0:${[x, y, z]}`], id[`1:${[x, y, z]}`], id[`2:${[x, y, z]}`]);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

const _v = new T.Vector3(), _n = new T.Vector3(), _c = new T.Color(), _m = new T.Matrix4(), _e = new T.Euler(), _q = new T.Quaternion(), _s = new T.Vector3(), _p = new T.Vector3(), _nm = new T.Matrix3();

/** Which way the grain runs: along the longest side, wherever that's ended up pointing. */
function grain(box, sc, full) {
  const d = [0, 1, 2].map((i) => (box.max.getComponent(i) - box.min.getComponent(i)) * sc[i]), a = d.indexOf(Math.max(...d)), e = full.elements;
  const v = [0, 1, 2].map((i) => Math.abs(e[a * 4 + i]));
  return SKIN.woodX + v.indexOf(Math.max(...v));
}

export class Kit {
  constructor() {
    this.parts = {};
    this.stack = [new T.Matrix4()];
  }

  get top() {
    return this.stack[this.stack.length - 1];
  }

  /** Everything added inside `fn` is placed relative to this spot. */
  at(x, y, z, turn, fn) {
    _m.compose(_p.set(x, y, z), _q.setFromEuler(Array.isArray(turn) ? _e.set(...turn) : _e.set(0, turn, 0)), _s.set(1, 1, 1));
    this.stack.push(this.top.clone().multiply(_m));
    fn(this);
    this.stack.pop();
    return this;
  }

  add(geo, x, y, z, color, o = {}) {
    const { rx = 0, ry = 0, rz = 0, s = 1, rough = 0.62, metal = 0, glow = 0, mat = 'plain', uv = 0.25, shade = 0, uvs = null, dark = 1 } = o;
    let { skin } = o;
    const b = (this.parts[mat] ??= { pos: [], nor: [], col: [], am: [], uv: [], idx: [] });
    const sc = Array.isArray(s) ? s : [s, s, s];
    _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(...sc));
    const full = this.top.clone().multiply(_m);
    _nm.getNormalMatrix(full);
    const P = geo.attributes.position, N = geo.attributes.normal, U = geo.attributes.uv, base = b.pos.length / 3;
    _c.set(color).multiplyScalar(dark);
    geo.boundingBox ?? geo.computeBoundingBox();
    if (skin === undefined) {
      if (glow > 0.3 || color === C.paper || (rough < 0.3 && metal < 0.5)) skin = SKIN.smooth;
      else if (metal >= 0.5) skin = SKIN.steel;
      else if (color === C.wood || color === C.dkwood) skin = grain(geo.boundingBox, sc, full);
      else skin = color === C.rubber || color === C.black ? SKIN.rubber : SKIN.paint;
    } else if (skin === 'wood') skin = grain(geo.boundingBox, sc, full);
    const y0 = geo.boundingBox.min.y, y1 = geo.boundingBox.max.y - y0 || 1;
    for (let i = 0; i < P.count; i++) {
      _v.fromBufferAttribute(P, i);
      const k = 1 - shade * (1 - (_v.y - y0) / y1);
      _v.applyMatrix4(full);
      _n.fromBufferAttribute(N, i).applyMatrix3(_nm).normalize();
      b.pos.push(_v.x, _v.y, _v.z);
      b.nor.push(_n.x, _n.y, _n.z);
      b.col.push(_c.r * k, _c.g * k, _c.b * k);
      b.am.push(rough, metal, glow, skin);
      if (uvs) b.uv.push(uvs[0] + U.getX(i) * (uvs[2] - uvs[0]), uvs[1] + U.getY(i) * (uvs[3] - uvs[1]));
      else {
        const ax = Math.abs(_n.x), ay = Math.abs(_n.y), az = Math.abs(_n.z);
        if (ay > ax && ay > az) b.uv.push(_v.x * uv, _v.z * uv);
        else if (ax > az) b.uv.push(_v.z * uv, _v.y * uv);
        else b.uv.push(_v.x * uv, _v.y * uv);
      }
    }
    // Mirrored parts need their triangles turned round.
    const flip = full.determinant() < 0;
    const I = geo.index;
    const n = I ? I.count : P.count;
    for (let i = 0; i < n; i += 3) {
      const [p, q, r] = I ? [I.getX(i), I.getX(i + 1), I.getX(i + 2)] : [i, i + 1, i + 2];
      if (flip) b.idx.push(base + p, base + r, base + q);
      else b.idx.push(base + p, base + q, base + r);
    }
    return this;
  }

  /** A box standing on y. */
  box(w, h, d, x, y, z, color, o = {}) {
    const b = Math.min(o.bevel ?? 0.025, w * 0.3, h * 0.3, d * 0.3);
    return this.add(bevelBox(w, h, d, b), x, y + h / 2, z, color, o);
  }

  /** A cylinder standing on y (or lying along x or z with `lie`). */
  cyl(r, h, x, y, z, color, o = {}) {
    const seg = o.seg ?? 16, r2 = o.top ?? r;
    const g = once(`cyl${seg}:${(r2 / r).toFixed(3)}:${!!o.open}`, () => new T.CylinderGeometry(r2 / r, 1, 1, seg, 1, !!o.open));
    if (o.lie === 'x') return this.add(g, x, y, z, color, { ...o, s: [r, h, r], rz: Math.PI / 2 });
    if (o.lie === 'z') return this.add(g, x, y, z, color, { ...o, s: [r, h, r], rx: Math.PI / 2 });
    return this.add(g, x, y + h / 2, z, color, { ...o, s: [r, h, r] });
  }

  ball(r, x, y, z, color, o = {}) {
    const seg = o.seg ?? 18, s = o.s ?? [1, 1, 1];
    if (o.socket) bulbs.push(new T.Vector3(x, y, z).applyMatrix4(this.top));
    return this.add(once(`ball${seg}`, () => new T.SphereGeometry(1, seg, Math.ceil(seg * 0.65))), x, y, z, color, { ...o, s: [r * s[0], r * s[1], r * s[2]] });
  }

  ring(r, t, x, y, z, color, o = {}) {
    const g = new T.TorusGeometry(r, t, o.sides ?? 8, o.seg ?? 32, o.arc ?? Math.PI * 2);
    return this.add(g, x, y, z, color, o);
  }

  /** A shape turned on a lathe, from [radius, height] points. */
  turn(points, x, y, z, color, o = {}) {
    return this.add(new T.LatheGeometry(points.map(([a, b]) => new T.Vector2(a, b)), o.seg ?? 24), x, y, z, color, o);
  }

  /** A pipe through a list of points. */
  pipe(points, r, color, o = {}) {
    const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)), false, 'catmullrom', o.bend ?? 0.12);
    return this.add(new T.TubeGeometry(curve, o.along ?? points.length * 8, r, o.seg ?? 8), 0, 0, 0, color, o);
  }

  /** A straight bar between two points. */
  bar(a, b, r, color, o = {}) {
    const A = new T.Vector3(...a), B = new T.Vector3(...b), d = B.clone().sub(A), l = d.length();
    const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()), e = new T.Euler().setFromQuaternion(q);
    const m = A.add(B).multiplyScalar(0.5);
    const seg = o.seg ?? 8;
    const g = o.square ? once('unitbox', () => new T.BoxGeometry(1, 1, 1)) : once(`cyl${seg}:1.000:false`, () => new T.CylinderGeometry(1, 1, 1, seg, 1, false));
    return this.add(g, m.x, m.y, m.z, color, { ...o, rx: e.x, ry: e.y, rz: e.z, s: [r, l, r] });
  }

  /** A flat panel facing +z, for signs: `uvs` picks its part of the sheet. */
  panel(w, h, x, y, z, color, o = {}) {
    return this.add(once('panel', () => new T.PlaneGeometry(1, 1)), x, y, z, color, { ...o, s: [w, h, 1] });
  }

  geometry(mat) {
    const b = this.parts[mat], g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(b.pos, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(b.nor, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(b.col, 3));
    g.setAttribute('aMat', new T.Float32BufferAttribute(b.am, 4));
    g.setAttribute('uv', new T.Float32BufferAttribute(b.uv, 2));
    g.setIndex(b.idx);
    return g;
  }

  /** Everything so far, as a group with one mesh per material. */
  build({ cast = true, receive = true, mats = MATS } = {}) {
    const group = new T.Group();
    for (const mat of Object.keys(this.parts)) {
      const m = new T.Mesh(this.geometry(mat), mats[mat]);
      m.castShadow = cast && mat !== 'glass';
      m.receiveShadow = receive;
      if (mat === 'glass') m.renderOrder = 5;
      group.add(m);
    }
    this.parts = {};
    return group;
  }
}
