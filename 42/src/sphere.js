// A world at its proper size: 6,371 km from the middle to the ground, all in metres.
//
// The shape of the ground is one function of direction. It's written twice, once here (in doubles, for
// your feet) and once in GLSL (for your eyes), from the same whole-number hash, so the two agree to a
// few centimetres anywhere on the globe. Single precision can't count to forty million in centimetres,
// so the shader is only ever asked about small steps from a nearby anchor, whose place in every
// octave of noise has been worked out here first.
export const RAD = 6371000;

// ---------------------------------------------------------------- vectors, as plain arrays

export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a) => Math.hypot(a[0], a[1], a[2]);
export const unit = (a) => mul(a, 1 / len(a));
/** Turn v about a unit axis. */
export const spin = (v, k, a) => {
  const c = Math.cos(a), s = Math.sin(a), x = cross(k, v), d = dot(k, v) * (1 - c);
  return [v[0] * c + x[0] * s + k[0] * d, v[1] * c + x[1] * s + k[1] * d, v[2] * c + x[2] * s + k[2] * d];
};
/** The angle between two directions, good for very small ones. */
export const angle = (a, b) => 2 * Math.asin(Math.min(1, len(add(a, b, -1)) / 2));

/**
 * A place to measure from: `d` is up there, `e` and `n` lie along the ground.
 * It can be walked across the globe without ever losing its bearings, even over a pole.
 */
export class Anchor {
  constructor(d, n = [0, 0, -1]) {
    this.d = unit(d);
    const e = cross(n, this.d);
    this.e = len(e) > 1e-6 ? unit(e) : unit(cross([1, 0, 0], this.d));
    this.n = cross(this.d, this.e);
  }

  copy(o) {
    [this.d, this.e, this.n] = [[...o.d], [...o.e], [...o.n]];
    return this;
  }

  /** Metres along the ground to somewhere: [east, north]. */
  to(d) {
    const x = dot(d, this.e), y = dot(d, this.n), s = Math.hypot(x, y);
    if (s < 1e-15) return [0, 0];
    const t = Math.atan2(s, dot(d, this.d)) * RAD / s;
    return [x * t, y * t];
  }

  /** The direction of somewhere so many metres away. */
  at(x, y) {
    const l = Math.hypot(x, y);
    if (l < 1e-9) return [...this.d];
    const t = l / RAD, s = Math.sin(t) / l;
    return unit(add(add(mul(this.d, Math.cos(t)), this.e, x * s), this.n, y * s));
  }

  /** Go there, turning as the ground turns. */
  move(x, y) {
    const l = Math.hypot(x, y);
    if (l < 1e-9) return this;
    const axis = unit(cross(this.d, add(mul(this.e, x / l), this.n, y / l))), t = l / RAD;
    this.d = unit(spin(this.d, axis, t));
    this.e = spin(this.e, axis, t);
    this.e = unit(add(this.e, this.d, -dot(this.e, this.d)));
    this.n = cross(this.d, this.e);
    return this;
  }
}

// ---------------------------------------------------------------- noise

const S = new Uint32Array(3);
function hash(x, y, z) {
  let a = (Math.imul(x + 40000, 1664525) + 1013904223) | 0, b = (Math.imul(y + 40000, 1664525) + 1013904223) | 0, c = (Math.imul(z + 40000, 1664525) + 1013904223) | 0;
  a = (a + Math.imul(b, c)) | 0; b = (b + Math.imul(c, a)) | 0; c = (c + Math.imul(a, b)) | 0;
  a ^= a >>> 16; b ^= b >>> 16; c ^= c >>> 16;
  a = (a + Math.imul(b, c)) | 0; b = (b + Math.imul(c, a)) | 0; c = (c + Math.imul(a, b)) | 0;
  S[0] = a; S[1] = b; S[2] = c;
}
const corner = (i, j, k, x, y, z) => {
  hash(i, j, k);
  return ((S[0] * 2 - 4294967295) * x + (S[1] * 2 - 4294967295) * y + (S[2] * 2 - 4294967295) * z) / 4294967295;
};
/** Gradient noise, the same as `gn` in glsl.js. */
export function gn(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = x - i, g = y - j, h = z - k;
  const u = f * f * f * (f * (f * 6 - 15) + 10), v = g * g * g * (g * (g * 6 - 15) + 10), w = h * h * h * (h * (h * 6 - 15) + 10);
  const a = corner(i, j, k, f, g, h), b = corner(i + 1, j, k, f - 1, g, h), c = corner(i, j + 1, k, f, g - 1, h), d = corner(i + 1, j + 1, k, f - 1, g - 1, h);
  const e = corner(i, j, k + 1, f, g, h - 1), m = corner(i + 1, j, k + 1, f - 1, g, h - 1), n = corner(i, j + 1, k + 1, f, g - 1, h - 1), o = corner(i + 1, j + 1, k + 1, f - 1, g - 1, h - 1);
  const p = a + (b - a) * u, q = c + (d - c) * u, r = e + (m - e) * u, s = n + (o - n) * u;
  return (p + (q - p) * v) * (1 - w) + (r + (s - r) * v) * w;
}

// ---------------------------------------------------------------- the recipe

/** Families of octaves: how many, the first one's cells per radius, how fast they shrink, and how far the warp carries them. */
export const OCT = {
  land: { n: 16, f: 1.45, m: 2.03, warp: 0.62, warped: 15 },
  peak: { n: 15, f: 38, m: 2.07, warp: 0.55, warped: 9 },
  hill: { n: 14, f: 520, m: 2.11, warp: 0, warped: 0 },
  cloud: { n: 14, f: 2.6, m: 2.05, warp: 0, warped: 14 },
};
let first = 0;
for (const o of Object.values(OCT)) {
  o.at = first;
  first += o.n;
}
export const OCTAVES = first;

/** Metres of mountain, metres of hill, and how much of the ground goes up in steps. */
export const STYLES = [
  { peak: 3300, hill: 460, step: 0, sharp: 1.5 },
  { peak: 8000, hill: 420, step: 0, sharp: 1.3 },
  { peak: 11500, hill: 420, step: 0.8, sharp: 1.15 },
];
export const STEP = 620;
/** Metres above the datum that the sea comes to, from the 0..1 on the wheel. */
export const seaMetres = (wheel) => -1000 + wheel * 1500;

const sm = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export class Shape {
  constructor(seed = 1, style = 1) {
    this.seed = seed;
    this.style = style;
    this.o = [(seed * 0.731) % 47, (seed * 1.377) % 43, (seed * 2.113) % 41];
    // Where each octave's lattice starts.
    this.off = [];
    for (const [name, f] of Object.entries(OCT)) {
      const s = { land: 1, peak: 2.7, hill: 5.1, cloud: 3.9 }[name];
      for (let k = 0; k < f.n; k++) this.off.push([this.o[0] * s + k * 11.71 + 3, this.o[1] * s + k * 7.37 + 9, this.o[2] * s + k * 5.93 + 5]);
    }
    this.freq = Object.values(OCT).flatMap((f) => Array.from({ length: f.n }, (_, k) => f.f * f.m ** k));
  }

  warp(d) {
    const [a, b, c] = this.o, x = d[0] * 1.7, y = d[1] * 1.7, z = d[2] * 1.7;
    return [gn(x + a + 3.1, y + b, z + c), gn(x + a, y + b + 17.7, z + c), gn(x + a, y + b, z + c + 41.3)];
  }

  /** Metres above the datum, with nothing smoothed away. */
  height(d) {
    const st = STYLES[this.style], w = this.warp(d), [ox, oy, oz] = this.o;
    const oct = (F, k) => {
      const i = F.at + k, f = this.freq[i], o = this.off[i], q = k < F.warped ? F.warp : 0;
      return gn((d[0] + w[0] * q) * f + o[0], (d[1] + w[1] * q) * f + o[1], (d[2] + w[2] * q) * f + o[2]);
    };
    let c = -0.09;
    for (let k = 0, a = 0.5; k < OCT.land.n; k++, a *= 0.5) c += a * oct(OCT.land, k);
    let h = 4200 * c - 3000 * sm(-0.22, -0.44, c);
    const belt = 1 - Math.abs(gn(d[0] * 2.1 + w[0] * 0.8 + ox + 31, d[1] * 2.1 + w[1] * 0.8 + oy, d[2] * 2.1 + w[2] * 0.8 + oz)) * 2.4;
    const mask = sm(0.30, 0.92, belt) * sm(-0.10, 0.10, c);
    if (mask > 0) {
      let s = 0, g = 1;
      for (let k = 0, a = 0.46; k < OCT.peak.n; k++, a *= k < 7 ? 0.62 : 0.47) {
        let r = 1 - Math.abs(oct(OCT.peak, k)) * 2.1;
        r = Math.max(0, r) ** 2 * g;
        g = Math.min(1, r * 1.9);
        s += a * r;
      }
      let m = mask * st.peak * s ** st.sharp;
      if (st.step) {
        const q = m / STEP, t = (Math.floor(q) + sm(0.55, 1, q - Math.floor(q))) * STEP;
        m += (t - m) * st.step;
      }
      h += m;
    }
    const hm = 0.16 + 0.84 * sm(-0.12, 0.34, gn(d[0] * 9 + ox, d[1] * 9 + oy + 13, d[2] * 9 + oz));
    let s = 0;
    for (let k = 0, a = 0.5; k < OCT.hill.n; k++, a *= 0.46) s += a * oct(OCT.hill, k);
    return h + s * st.hill * hm * sm(-0.16, 0.02, c);
  }

  /** How damp it is, 0..1 or so. */
  wet(d) {
    let [x, y, z] = [d[0] * 3.4 + this.o[1], d[1] * 3.4 + this.o[0], d[2] * 3.4 + this.o[2]], s = 0;
    for (let k = 0, a = 0.5; k < 6; k++, a *= 0.5) {
      s += a * gn(x, y, z);
      [x, y, z] = [x * 2.03 + 11.7, y * 2.03 + 11.7, z * 2.03 + 11.7];
    }
    return s * 1.25 + 0.5;
  }

  /** The warp near a spot, as a value, a slope and a curve: the graphics card can't do it finely enough itself. */
  bend(d) {
    const at = (a, x, b = 0, y = 0) => {
      const p = [...d];
      p[a] += x;
      p[b] += y;
      return this.warp(p);
    };
    const w = this.warp(d), e = 1e-4, h = 8e-4, J = [], H = [[], [], []];
    for (let a = 0; a < 3; a++) {
      const p = at(a, e), m = at(a, -e);
      J.push(...p.map((v, i) => (v - m[i]) / (2 * e)));
      for (let b = 0; b < 3; b++) {
        const q = [at(a, h, b, h), at(a, h, b, -h), at(a, -h, b, h), at(a, -h, b, -h)];
        for (let i = 0; i < 3; i++) H[i].push((q[0][i] - q[1][i] - q[2][i] + q[3][i]) / (4 * h * h));
      }
    }
    return { w, J, H };
  }

  /** What the shader needs to know about an anchor: whole cells and the bit left over, per octave. */
  lattice(d) {
    const I = new Int32Array(OCTAVES * 3), F = new Float32Array(OCTAVES * 3), w0 = this.warp(d), pull = Object.values(OCT).flatMap((f) => Array.from({ length: f.n }, (_, k) => (k < f.warped ? f.warp : 0)));
    this.off.forEach((o, i) => {
      for (let a = 0; a < 3; a++) {
        const p = (d[a] + w0[a] * pull[i]) * this.freq[i] + o[a], w = Math.floor(p);
        I[i * 3 + a] = w;
        F[i * 3 + a] = p - w;
      }
    });
    return { I, F };
  }
}

/** A world with somewhere good to come down: dry, level, a coast within reach and mountains in sight. */
export function findSeed(site, rnd = Math.random, tries = 900) {
  const ring = (a, m, n) => Array.from({ length: n }, (_, i) => a.at(Math.cos(i * 6.283 / n) * m, Math.sin(i * 6.283 / n) * m));
  const a = new Anchor(site), close = ring(a, 700, 6), mid = [...ring(a, 13000, 9), ...ring(a, 24000, 12)], far = [...ring(a, 500000, 10), ...ring(a, 1100000, 12)];
  let best = null;
  for (let i = 0; i < tries; i++) {
    const seed = 1 + Math.floor(rnd() * 999983), s = new Shape(seed, 0), low = s.height(a.d);
    // Dry whichever pattern gets picked, and however far the sea wheel gets turned.
    if (low < 560 || low > 1300 || new Shape(seed, 2).height(a.d) > 3200) continue;
    s.style = 1;
    const h = s.height(a.d), near = close.map((d) => s.height(d)), rough = Math.max(...near) - Math.min(...near);
    if (rough > 220) continue;
    const up = Math.max(...mid.map((d) => s.height(d))) - h, wet = far.filter((d) => s.height(d) < -150).length / far.length;
    const score = Math.min(1, up / 2200) * 1.2 + 1 - Math.abs(wet - 0.5) * 2.4 - rough / 900;
    if (!best || score > best.score) best = { seed, score };
    if (score > 1.7) break;
  }
  return best?.seed ?? 1;
}

/** The recipe again, for the graphics card. Needs NOISE. `D` is a step from the anchor, `d` the direction itself. */
const f1 = (x) => (Number.isInteger(x) ? `${x}.` : String(x));
export const SHAPE = /* glsl */`
uniform ivec3 uOI[${OCTAVES}]; uniform vec3 uOF[${OCTAVES}]; uniform float uOK[${OCTAVES}];
uniform vec3 uSeedO, uW0; uniform vec4 uStyle; uniform mat3 uWJ, uWH[3]; uniform float uBent;
float gnAt(int i, vec3 q) {
  vec3 p = uOF[i] + q; ivec3 j = ivec3(floor(p)); vec3 f = p - vec3(j), u = f * f * f * (f * (f * 6. - 15.) + 10.);
  ivec3 b = uOI[i] + j;
  #define G(a) dot(hash33(b + a) * 2. - 1., f - vec3(a))
  return mix(
    mix(mix(G(ivec3(0,0,0)), G(ivec3(1,0,0)), u.x), mix(G(ivec3(0,1,0)), G(ivec3(1,1,0)), u.x), u.y),
    mix(mix(G(ivec3(0,0,1)), G(ivec3(1,0,1)), u.x), mix(G(ivec3(0,1,1)), G(ivec3(1,1,1)), u.x), u.y), u.z);
  #undef G
}
float height(vec3 D, vec3 d) {
  vec3 o = uSeedO, w;
  // How far the warp has moved since the anchor: the anchor's own share is in the lattice already.
  if (uBent > .5) w = uWJ * D + .5 * vec3(dot(D, uWH[0] * D), dot(D, uWH[1] * D), dot(D, uWH[2] * D));
  else w = vec3(gn(d * 1.7 + o + vec3(3.1, 0., 0.)), gn(d * 1.7 + o + vec3(0., 17.7, 0.)), gn(d * 1.7 + o + vec3(0., 0., 41.3))) - uW0;
  float c = -.09, a = .5, f = ${f1(OCT.land.f)};
  for (int k = 0; k < ${OCT.land.n}; k++) {
    if (uOK[k] > 0.) c += a * uOK[k] * gnAt(k, (D + (k < ${OCT.land.warped} ? w * ${f1(OCT.land.warp)} : vec3(0.))) * f);
    a *= .5; f *= ${f1(OCT.land.m)};
  }
  float h = 4200. * c - 3000. * smoothstep(-.22, -.44, c);
  float belt = 1. - abs(gn(d * 2.1 + (uW0 + w) * .8 + o + vec3(31., 0., 0.))) * 2.4, mask = smoothstep(.30, .92, belt) * smoothstep(-.10, .10, c);
  if (mask > 0.) {
    float s = 0., g = 1.; a = .46; f = ${f1(OCT.peak.f)};
    for (int k = 0; k < ${OCT.peak.n}; k++) {
      float on = uOK[${OCT.peak.at} + k]; if (on <= 0.) break;
      float r = max(1. - abs(gnAt(${OCT.peak.at} + k, (D + (k < ${OCT.peak.warped} ? w * ${f1(OCT.peak.warp)} : vec3(0.))) * f)) * 2.1, 0.);
      r = r * r * g; g = min(1., r * 1.9); s += a * mix(.30 * g, r, on); a *= k < 6 ? .62 : .47; f *= ${f1(OCT.peak.m)};
    }
    float m = mask * uStyle.x * pow(s, uStyle.w), q = m / ${f1(STEP)};
    m = mix(m, (floor(q) + smoothstep(.55, 1., fract(q))) * ${f1(STEP)}, uStyle.z);
    h += m;
  }
  float hm = .16 + .84 * smoothstep(-.12, .34, gn(d * 9. + o + vec3(0., 13., 0.))), s = 0.; a = .5; f = ${f1(OCT.hill.f)};
  for (int k = 0; k < ${OCT.hill.n}; k++) {
    float on = uOK[${OCT.hill.at} + k]; if (on <= 0.) break;
    s += a * on * gnAt(${OCT.hill.at} + k, D * f); a *= .46; f *= ${f1(OCT.hill.m)};
  }
  return h + s * uStyle.y * hm * smoothstep(-.16, .02, c);
}
// Weather: bands and fronts, wound up in three or four places by nobody in particular.
float cloud(vec3 D, vec3 d) {
  vec3 o = uSeedO.zxy, T = vec3(0.);
  for (int i = 0; i < 4; i++) {
    vec3 c = normalize(hash33(ivec3(i + 3, int(uSeedO.x * 97.), int(uSeedO.y * 89.))) * 2. - 1.);
    float r = length(d + T - c), k = exp(-r * r * 26.) * (i % 2 == 0 ? 5.2 : -4.4), s = sin(k), q = 1. - cos(k);
    vec3 v = d + T - c * dot(d + T, c); T += cross(c, v) * s - v * q;
  }
  vec3 e = d + T, p = e * vec3(2.1, 3.6, 2.1) + o;
  vec3 w = vec3(fbm(p + 2., 4), fbm(p + 8.3, 4), fbm(p + 13.9, 4));
  float a = .5, s = 0., f = ${f1(OCT.cloud.f)};
  for (int k = 0; k < ${OCT.cloud.n}; k++) {
    float on = uOK[${OCT.cloud.at} + k]; if (on <= 0.) break;
    float n = gnAt(${OCT.cloud.at} + k, (D + T + w * .85 / 2.6) * f);
    s += a * on * (k > 3 ? (.40 - abs(n) * 1.6) * .95 : n); a *= .60; f *= ${f1(OCT.cloud.m)};
  }
  return s * 1.15 + w.x * .75 + .5;
}
`;
