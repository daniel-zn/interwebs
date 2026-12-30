// The top of the world: sixty metres of it that you can walk on. It's a patch of finer ground laid over
// the pole of the big one, in the same colours, with whatever Pipit put in.
import * as T from '../vendor/three.js';
import { AIR, HAZE } from './glsl.js';
import { MATS, TEX, rng } from './gfx.js';
import { C, Kit } from './kit.js';
import { AMP, FLAT, HILL, LANDING, PY, R, TARN, TARN_LEVEL, TOP, bumps, noise, topFree, topHeight } from './layout.js';
import { LIGHT } from './planet.js';
import { DYES, SHELLS } from './state.js';

const Y = (x, z) => PY + topHeight(x, z);

export class Top {
  constructor(scene, tier, sheet) {
    this.g = new T.Group();
    this.g.visible = false;
    scene.add(this.g);
    this.tier = tier;
    this.things = [];
    this.built = false;
    this.sheet = sheet;
    // The words have to be on the sheet before it's sent to the card.
    this.uvTicket = sheet.paper(['# DISPLAY MODEL', 'Tree not included', 'with hill.'], 220, 110, { px: 18, bg: '#f0e2a8' });
    this.uvChalk = sheet.enamel('WORLD Nº 42\nKEEP OFF THE GRASS\nUNTIL IT KNOWS YOU', 300, 150, { bg: '#24502c', scale: 0.7 });
  }

  free(x, z) {
    return topFree(x, z, this.things);
  }

  move(x, z, dx, dz) {
    if (this.free(x + dx, z + dz)) return [x + dx, z + dz];
    if (this.free(x + dx, z)) return [x + dx, z];
    if (this.free(x, z + dz)) return [x, z + dz];
    return [x, z];
  }

  /** Take it all up again. */
  clear() {
    this.g.traverse((m) => m.geometry?.dispose());
    this.lie?.dispose();
    this.g.clear();
    this.g.visible = this.built = false;
    this.things = [];
  }

  /** Lay the ground, once it's known what colour everything is. */
  build(world) {
    if (this.built) return;
    this.built = true;
    const main = world.sown.length ? [0, 1, 2].map((i) => world.sown.filter((s) => s.shell === i).length) : [1, 0, 0];
    const first = main.indexOf(Math.max(...main)), shell = SHELLS[first], dye = DYES[world.dye];
    this.first = first;
    const A = new T.Color(...shell.a), B = new T.Color(...shell.b), c = new T.Color();
    // Rings of ground, finer towards the middle.
    const pos = [], col = [], am = [], idx = [], rings = 96, seg = 144;
    for (let i = 0; i <= rings; i++) {
      const r = TOP.out * (i / rings) ** 1.25;
      for (let j = 0; j < seg; j++) {
        const a = j / seg * Math.PI * 2, x = Math.cos(a) * r, z = Math.sin(a) * r;
        pos.push(x, Y(x, z) + 0.12 - Math.max(0, r - 84) * 0.12, z);
        const h = bumps(x, z), n = noise(x * 0.3, z * 0.3), m = noise(x * 0.08 + 40, z * 0.08);
        c.copy(A).lerp(B, Math.min(1, Math.max(0, n * 0.7 + m * 0.6 - 0.25)));
        const sand = Math.min(1, Math.max(0, 1 - (h - TARN_LEVEL) / 0.45));
        c.lerp(new T.Color(0.40, 0.32, 0.20), sand);
        const e = 0.4, slope = Math.hypot(bumps(x + e, z) - h, bumps(x, z + e) - h) / e;
        c.lerp(new T.Color(0.20, 0.17, 0.14), Math.min(1, Math.max(0, slope * 1.7 - 0.75)));
        col.push(c.r * 1.1, c.g * 1.1, c.b * 1.1);
        am.push(0.97, 0, 0);
        if (i < rings) {
          const p = i * seg + j, q = i * seg + (j + 1) % seg;
          idx.push(p, q, p + seg, q, q + seg, p + seg);
        }
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    g.setAttribute('aMat', new T.Float32BufferAttribute(am, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const ground = new T.Mesh(g, MATS.turf);
    ground.receiveShadow = true;
    this.g.add(ground);

    // The tarn.
    const water = new T.Mesh(new T.CircleGeometry(TARN.r + 8, 48), new T.ShaderMaterial({
      glslVersion: T.GLSL3, transparent: true, uniforms: { ...AIR, ...LIGHT, uA: { value: new T.Vector3(...dye.shallow) }, uB: { value: new T.Vector3(...dye.deep) }, uGrunge: { value: TEX.grunge } },
      vertexShader: 'varying vec3 vWorld; void main() { vec4 w = modelMatrix * vec4(position, 1.); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `precision highp float; out vec4 col; varying vec3 vWorld; uniform vec3 uA, uB, uKeyDir, uKey; uniform sampler2D uGrunge; ${HAZE}
        void main() { vec2 q = vWorld.xz; vec3 a = texture(uGrunge, q * .11 + uTime * .012).rgb + texture(uGrunge, q * .27 - uTime * .017).gbr - 1.;
          vec3 n = normalize(vec3(a.x * .16, 1., a.y * .16)), v = normalize(cameraPosition - vWorld), r = reflect(-v, n);
          float f = .04 + .96 * pow(1. - max(dot(n, v), 0.), 5.);
          vec3 c = mix(uB * 2.2 + uA * .30, hazeColor(r) * 1.5, clamp(f + .10, 0., 1.)) + uKey * pow(max(dot(r, uKeyDir), 0.), 220.) * 2.;
          col = vec4(applyHaze(c, vWorld), mix(.78, .98, f)); }`,
    }));
    water.rotation.x = -Math.PI / 2;
    const flat = Math.sqrt(300 * 300 - TARN.x ** 2 - TARN.z ** 2);
    water.position.set(TARN.x, PY + topHeight(TARN.x, TARN.z) - bumps(TARN.x, TARN.z) + TARN_LEVEL + 0.12, TARN.z);
    water.rotation.order = 'YXZ';
    // Tip it to lie flat on a very round world.
    water.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), new T.Vector3(TARN.x, flat, TARN.z).normalize());
    water.renderOrder = 1;
    this.g.add(water);
    this.grass(A, B);
    this.trees(first);
    this.left();
  }

  /** A lawn that goes with you: the same tufts, over and over, wherever you happen to be looking. */
  grass(A, B) {
    const n = this.tier.grass, L = this.tier.lawn, r = rng(17), p = [], u = [], idx = [];
    // A tuft: three blades leaning away from each other.
    for (let b = 0; b < 3; b++) {
      const base = p.length / 3, a = b * 2.1 + 0.4;
      for (const [w, h] of [[-1, 0], [1, 0], [-0.8, 0.4], [0.8, 0.4], [-0.45, 0.75], [0.45, 0.75], [0, 1]]) {
        p.push(w, h, b);
        u.push(Math.cos(a), Math.sin(a));
      }
      idx.push(...[0, 1, 3, 0, 3, 2, 2, 3, 5, 2, 5, 4, 4, 5, 6].map((i) => i + base));
    }
    const seed = [], shape = [];
    for (let i = 0; i < n; i++) {
      seed.push(r() * L, r() * L);
      shape.push(r() * 6.283, 0.55 + r() * 0.9, r() * 6.283, r());
    }
    // How high the ground is, and how much wants to grow there.
    const N = 256, W = 2 * TOP.out, map = new Float32Array(N * N * 4);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = (i / (N - 1) - 0.5) * W, z = (j / (N - 1) - 0.5) * W, h = bumps(x, z), q = (j * N + i) * 4;
      const off = Math.min(1, Math.max(0, (Math.hypot(x - LANDING.x, z - LANDING.z) - 2.6) / 2));
      map[q] = h;
      map[q + 1] = Math.min(1, Math.max(0, (h - TARN_LEVEL - 0.2) / 0.5)) * off * Math.min(1, 0.25 + noise(x * 0.13 + 3, z * 0.13) * 1.1);
      map[q + 2] = Math.min(1, Math.max(0, noise(x * 0.3, z * 0.3) * 0.7 + noise(x * 0.08 + 40, z * 0.08) * 0.6 - 0.25));
    }
    const lie = (this.lie = new T.DataTexture(map, N, N, T.RGBAFormat, T.FloatType));
    lie.minFilter = lie.magFilter = T.NearestFilter;
    lie.needsUpdate = true;
    const g = new T.InstancedBufferGeometry();
    g.setIndex(idx);
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(u, 2));
    g.setAttribute('seed', new T.InstancedBufferAttribute(new Float32Array(seed), 2));
    g.setAttribute('shape', new T.InstancedBufferAttribute(new Float32Array(shape), 4));
    g.instanceCount = n;
    const f = (x) => x.toFixed(4);
    const m = new T.Mesh(g, new T.ShaderMaterial({
      glslVersion: T.GLSL3, side: T.DoubleSide,
      uniforms: { ...AIR, ...LIGHT, uYou: (this.you = { value: new T.Vector3() }), uMid: (this.mid = { value: new T.Vector2() }), uLie: { value: lie }, uA: { value: A.clone() }, uB: { value: B.clone() } },
      vertexShader: `precision highp float; precision highp sampler2D;
        attribute vec2 seed; attribute vec4 shape; varying vec3 vC; varying vec3 vWorld;
        uniform float uTime; uniform vec3 uKeyDir, uKey, uFill, uSunDir, uSun, uYou, uA, uB; uniform vec2 uMid; uniform sampler2D uLie;
        vec3 lie(vec2 p) {
          vec2 q = clamp((p / ${f(W)} + .5) * ${f(N - 1)}, 0., ${f(N - 2)}); ivec2 i = ivec2(floor(q)); vec2 f = q - vec2(i);
          return mix(mix(texelFetch(uLie, i, 0), texelFetch(uLie, i + ivec2(1, 0), 0), f.x), mix(texelFetch(uLie, i + ivec2(0, 1), 0), texelFetch(uLie, i + ivec2(1, 1), 0), f.x), f.y).xyz;
        }
        void main() {
          vec2 rel = mod(seed - uMid, ${f(L)}) - ${f(L / 2)}, at = uMid + rel;
          float edge = smoothstep(1., .72, max(abs(rel.x), abs(rel.y)) / ${f(L / 2)});
          vec3 G = lie(at);
          float grow = step(shape.w * .9 + .05, G.y) * edge, away = length(at - uYou.xz);
          float k = position.y, b = position.z, h = (.09 + .22 * G.y) * shape.y * (1. - b * .16) * grow;
          float t = shape.x + b * 2.1, c = cos(t), s = sin(t);
          float wind = sin(uTime * 1.3 + at.x * .35 + at.y * .22) * .5 + sin(uTime * 2.9 + at.y * .8 + shape.z) * .18;
          float bend = (.36 + .26 * sin(shape.z + b * 2.) + wind * .42) * k * k * h;
          float w = position.x * (.011 + .0011 * away) * step(.001, h);
          vec3 p = vec3(w * c + bend * s, k * h, -w * s + bend * c);
          p.xz += vec2(s, c) * .05;
          vec2 d = at - uYou.xz; float push = smoothstep(.75, .1, away) * k; p.xz += d / max(away, .05) * push * .3; p.y *= 1. - push * .6;
          float ground = ${f(PY + (FLAT - 0.5) * 2 * AMP + 0.09)} + sqrt(${f(R * R)} - dot(at, at)) + G.x;
          vWorld = vec3(at.x, ground, at.y) + p;
          vec3 n = normalize(vec3(at.x / 300. + s * .5, 1., at.y / 300. + c * .5));
          vec3 tint = mix(uA, uB, clamp(G.z * .7 + shape.w * .45, 0., 1.)) * (.8 + .5 * fract(shape.w * 7.3));
          float bloom = step(.988, fract(shape.w * 91.7)) * step(b, .5) * step(.6, k);
          tint = mix(tint, mix(vec3(.90, .82, .50), vec3(.86, .42, .46), step(.5, fract(shape.w * 53.))), bloom);
          vC = tint * mix(.34, 1.15, k) * (uKey * (.35 + .65 * max(dot(n, uKeyDir), 0.)) * .36 + uFill * 1.1 + uSun * max(dot(n, uSunDir), 0.) * .3);
          gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.);
        }`,
      fragmentShader: `precision highp float; out vec4 col; varying vec3 vC; varying vec3 vWorld; ${HAZE} void main() { col = vec4(applyHaze(vC, vWorld), 1.); }`,
    }));
    m.frustumCulled = false;
    this.g.add(m);
  }

  trees(first) {
    const r = rng(23), k = new Kit();
    const leaves = [[0x3c6b2a, 0x557f2e, 0x2d5526], [0xa8401f, 0xd07a26, 0x8a2a1c], [0x2f6f88, 0x4c98a0, 0x28507c]][first];
    let n = 0;
    for (let i = 0; i < 900 && n < 64; i++) {
      const a = r() * 6.283, d = 6 + Math.sqrt(r()) * 72, x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (bumps(x, z) < TARN_LEVEL + 0.5 || noise(x * 0.05 + 9, z * 0.05 + 2) < 0.40) continue;
      if (Math.hypot(x - LANDING.x, z - LANDING.z) < 7 || Math.hypot(x - HILL.x, z - HILL.z) < 9) continue;
      if (this.things.some((t) => Math.hypot(x - t.x, z - t.z) < 3.4)) continue;
      const s = 0.8 + r() * 1.0, y = Y(x, z) - 0.1;
      n++;
      this.things.push({ x, z, r: 0.3 * s });
      const tilt = [z / 300, r() * 6, -x / 300];
      k.at(x, y, z, tilt, () => {
        if (first === 0) {
          // Fern trees: a scaly trunk and a crown of fronds.
          k.cyl(0.16 * s, 2.7 * s, 0, 0, 0, 0x4a3826, { top: 0.10 * s, seg: 9, rough: 1, shade: 0.4 });
          for (let j = 0; j < 15; j++) {
            const b = j / 15 * 6.283 * 2.02, up = j < 8 ? 0.55 : 1.0;
            const pts = [0, 0.35, 0.7, 1].map((t) => [Math.cos(b) * t * 1.7 * s, (2.65 + up * Math.sin(t * 2.4) * 0.85 - t * t * 0.7) * s, Math.sin(b) * t * 1.7 * s]);
            for (let q = 0; q < 3; q++) {
              const w = [0.34, 0.42, 0.24][q] * s, m = pts[q].map((v, h) => (v + pts[q + 1][h]) / 2), L = Math.hypot(...pts[q].map((v, h) => v - pts[q + 1][h]));
              k.add(frond(), m[0], m[1], m[2], leaves[(j + q) % 3], { s: [w, 1, L * 1.1], ry: -b + Math.PI / 2, rx: 0, rz: 0, rough: 0.75, ...{ rx: -Math.atan2(pts[q + 1][1] - pts[q][1], Math.hypot(pts[q + 1][0] - pts[q][0], pts[q + 1][2] - pts[q][2])) * 1 } });
            }
          }
        } else if (first === 1) {
          // Emberwood: flat layers, like something left to burn low.
          k.cyl(0.13 * s, 3.4 * s, 0, 0, 0, 0x2c1a14, { top: 0.05 * s, seg: 9, rough: 1, rz: 0.06 });
          for (let j = 0; j < 6; j++) k.add(blob(j), (r() - 0.5) * 0.9 * s, (1.6 + j * 0.42) * s, (r() - 0.5) * 0.9 * s, leaves[j % 3], { s: [(1.25 - j * 0.15) * s, 0.24 * s, (1.15 - j * 0.14) * s], rough: 0.9, shade: 0.45, ry: r() * 6 });
        } else {
          // Blue sorts: nobody ordered them, and they came up like this.
          let px = 0, pz = 0;
          for (let j = 0; j < 5; j++) {
            const nx = px + (r() - 0.5) * 0.4 * s, nz = pz + (r() - 0.5) * 0.4 * s;
            k.bar([px, j * 0.6 * s, pz], [nx, (j + 1) * 0.6 * s, nz], 0.08 * s, 0x3a3444, { rough: 0.8 });
            k.ball((0.42 - j * 0.03 + r() * 0.14) * s, nx + (r() - 0.5) * 0.7 * s, (j + 1.1) * 0.6 * s, nz + (r() - 0.5) * 0.7 * s, leaves[j % 3], { rough: 0.55, seg: 14, shade: 0.5 });
            px = nx;
            pz = nz;
          }
          k.ball(0.5 * s, px, 3.3 * s, pz, leaves[1], { rough: 0.55, seg: 16, shade: 0.5 });
        }
      });
    }
    // Stones.
    for (let i = 0; i < 90; i++) {
      const a = r() * 6.283, d = 5 + Math.sqrt(r()) * 70, x = Math.cos(a) * d, z = Math.sin(a) * d, s = 0.12 + r() ** 3 * 0.9;
      if (Math.hypot(x - LANDING.x, z - LANDING.z) < 5) continue;
      k.add(blob(i % 6), x, Y(x, z) + s * 0.12, z, [0x6f675c, 0x5a554e, 0x837868][i % 3], { s: [s, s * 0.7, s * 0.9], ry: r() * 6, rough: 0.95, shade: 0.3 });
      if (s > 0.55) this.things.push({ x, z, r: s * 0.8 });
    }
    this.g.add(k.build());
  }

  /** What the fitters left behind, and the sign. */
  left() {
    this.snags = {};
    const add = (id, x, z, fn, lift = 1) => {
      const k = new Kit(), g = new T.Group(), y = Y(x, z) + 0.08;
      fn(k);
      g.add(k.build());
      g.position.set(x, y, z);
      this.g.add(g);
      this.snags[id] = { g, p: new T.Vector3(x, y + lift, z) };
    };
    const first = { x: -9, z: 13 };
    add('ticket', first.x, first.z, (k) => {
      k.cyl(0.14, 2.3, 0, 0, 0, 0x4a3826, { top: 0.09, seg: 10, rough: 1 });
      for (let i = 0; i < 5; i++) k.add(blob(i), Math.sin(i * 2.2) * 0.4, 2.1 + i * 0.28, Math.cos(i * 2.2) * 0.4, [0x557f2e, 0xd07a26, 0x4c98a0][this.first], { s: [0.8 - i * 0.09, 0.42, 0.8 - i * 0.09], rough: 0.9, shade: 0.4 });
    }, 1.45);
    const tk = new Kit();
    tk.panel(0.42, 0.21, 0, 1.45, 0.2, 0xffffff, { mat: 'sign', uvs: this.uvTicket, rough: 0.9, rz: 0.12 }).bar([0, 1.56, 0.19], [0, 1.72, 0.12], 0.004, C.paper);
    this.ticket = tk.build();
    this.ticket.rotation.y = 0.9;
    this.snags.ticket.g.add(this.ticket);
    this.things.push({ ...first, r: 0.25 });
    add('ladder', 22, 7, (k) => {
      k.at(0, 0, 0, [0.16, 0.7, 0], () => {
        for (const s of [-0.24, 0.24]) k.box(0.05, 4.4, 0.07, s, 0, 0, C.wood, { rough: 0.6 });
        for (let i = 0; i < 12; i++) k.bar([-0.24, 0.3 + i * 0.35, 0], [0.24, 0.3 + i * 0.35, 0], 0.022, C.wood);
      });
    }, 1.3);
    add('level', 6, -30, (k) => {
      k.add(blob(2), 0, 0.1, 0, 0x6f675c, { s: [0.8, 0.42, 0.6], rough: 0.95, shade: 0.3 });
      k.at(0, 0.51, 0, [0, 0.5, 0.0], () => {
        k.box(0.95, 0.09, 0.05, 0, 0, 0, C.yellow, { rough: 0.35, bevel: 0.01 });
        k.cyl(0.022, 0.14, 0, 0.055, 0.01, 0x9fe05a, { lie: 'x', glow: 0.8, rough: 0.1 });
        for (const s of [-0.36, 0.36]) k.cyl(0.028, 0.055, s, 0.045, 0, C.black, { lie: 'z' });
      });
    }, 0.55);
    this.things.push({ x: 6, z: -30, r: 0.55 });
    const k = new Kit(), sx = LANDING.x - 3.4, sz = LANDING.z - 5;
    k.at(sx, Y(sx, sz), sz, 0.45, () => {
      k.cyl(0.035, 1.3, 0, 0, 0, C.dkmint);
      k.panel(1.1, 0.55, 0, 1.35, 0.04, 0xffffff, { mat: 'sign', uvs: this.uvChalk, rough: 0.35 });
    });
    this.g.add(k.build());
  }

  take(id) {
    if (id === 'ticket') this.ticket.visible = false;
    else if (id === 'ladder') this.snags.ladder.g.visible = false;
    else this.snags.level.g.children[0].children.forEach((m) => (m.visible = false)), this.stoneOnly();
  }

  stoneOnly() {
    const k = new Kit();
    k.add(blob(2), 0, 0.1, 0, 0x6f675c, { s: [0.8, 0.42, 0.6], rough: 0.95, shade: 0.3 });
    this.snags.level.g.add(k.build());
  }

  update(eye, yaw = 0) {
    if (!this.you) return;
    const L = this.tier.lawn * 0.3;
    this.you.value.copy(eye);
    this.mid.value.set(eye.x - Math.sin(yaw) * L, eye.z - Math.cos(yaw) * L);
  }
}

export const topY = (x, z) => Y(x, z) + 0.12;
export const CROWN = new T.Vector3(HILL.x, Y(HILL.x, HILL.z) + 0.12, HILL.z);

const blobs = [];
/** Lumpy balls, for leaves and stones. */
function blob(i) {
  if (blobs[i]) return blobs[i];
  const g = new T.IcosahedronGeometry(1, 2), p = g.attributes.position;
  for (let j = 0; j < p.count; j++) {
    const x = p.getX(j), y = p.getY(j), z = p.getZ(j), n = 1 + 0.2 * Math.sin(x * 4.1 + i * 2) * Math.cos(z * 3.7 - i) + 0.1 * Math.sin(y * 7 + i * 5 + x * 5);
    p.setXYZ(j, x * n, y * n, z * n);
  }
  g.computeVertexNormals();
  return (blobs[i] = g);
}
let _frond;
function frond() {
  if (_frond) return _frond;
  const pos = [], idx = [];
  for (let i = 0; i <= 6; i++) {
    const z = i / 6 - 0.5, w = i % 2 ? 1 : 0.62;
    pos.push(-w, -0.06, z, 0, 0, z, w, -0.06, z);
    if (i < 6) for (const o of [0, 1]) {
      const a = i * 3 + o;
      idx.push(a, a + 3, a + 1, a + 1, a + 3, a + 4, a, a + 1, a + 3, a + 1, a + 4, a + 3);
    }
  }
  _frond = new T.BufferGeometry();
  _frond.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  _frond.setAttribute('normal', new T.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  _frond.setIndex(idx);
  return _frond;
}
