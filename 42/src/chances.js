// The very unlikely things themselves. Each is made on the spot when the machine calls for it, and thrown away after.
//
// A chance is what one of these functions gives back: `secs` is how long it goes on, `each(dt, t, k, back)` runs it, with `k`
// how far it's taken hold (0 to 1) and `back` how long it's been going back to normal, and `end()` leaves nothing behind.
import * as T from '../vendor/three.js';
import { AIR, HAZE, NOISE } from './glsl.js';
import { FAR, FILM, TEX, lit, outfit, rng } from './gfx.js';
import { C, Kit, bulbs } from './kit.js';
import { DEG, PY, R, RI, RO, U, out, place, polar, toPolar } from './layout.js';
import { piano, stool } from './oddities.js';
import { cup, steam } from './odds.js';
import { KEY, KEYRGB, LIGHT } from './planet.js';
import { CHANCES } from './script.js';
import { outline, skinOf, slab } from './shapes.js';
import { SKIN } from './skins.js';

const TAU = Math.PI * 2;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const near = (a, b, dt, k) => a + (b - a) * (1 - Math.exp(-dt * k));
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const M = new T.Matrix4(), Q = new T.Quaternion(), Q2 = new T.Quaternion(), S = new T.Vector3(), P = new T.Vector3(), E = new T.Euler(), UP = V(0, 1, 0);
const GONE = new T.Matrix4().makeScale(0, 0, 0).setPosition(0, -4000, 0);
const few = (o, low, medium, high) => ({ low, high }[o.tier] ?? medium);

/** What things that move are made of: rough, metal and lit up wherever it says so, and nothing else that would slide about on them. */
function plain(extra = {}, { head = '', body = '', vertex = '', normal = '', uniforms = {} } = {}) {
  const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, ...extra });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uLamps: AIR.uLamps }, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aMat; varying vec4 vMat; varying vec3 vAt; ${head}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${normal}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvMat = aMat; vAt = position; ${vertex}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec4 vMat; varying vec3 vAt; uniform float uLamps; ${head.replace(/attribute[^;]*;/g, '')}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${body}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vMat.x, .045, 1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vMat.y;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * vMat.z * uLamps;');
  };
  m.customProgramCacheKey = () => `chance${head}${body}${vertex}${normal}`;
  return m;
}

const many = (g, m, n, cast = true) => {
  const t = new T.InstancedMesh(g, m, n);
  t.instanceMatrix.setUsage(T.DynamicDrawUsage);
  t.frustumCulled = false;
  t.castShadow = t.receiveShadow = cast;
  for (let i = 0; i < n; i++) t.setMatrixAt(i, GONE);
  return t;
};

const drop = (g) => {
  g.removeFromParent();
  g.traverse((m) => {
    m.geometry?.dispose();
    if (m.material && !m.material.keep) m.material.dispose();
    m.dispose?.();
  });
};
/** Kits come out in the gallery's own materials, which aren't ours to throw away. */
const dropKit = (g) => {
  g.removeFromParent();
  g.traverse((m) => m.geometry?.dispose());
};

// ---------------------------------------------------------------- a duck

const ell = (x, y, z, cx, cy, cz, a, b, c) => {
  const X = (x - cx) / a, Y = (y - cy) / b, Z = (z - cz) / c, k = Math.sqrt(X * X + Y * Y + Z * Z), q = Math.sqrt((X / a) ** 2 + (Y / b) ** 2 + (Z / c) ** 2); // (hypot's four times as long about it)
  return q < 1e-6 ? -Math.min(a, b, c) : k * (k - 1) / q;
};
const melt = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
const HEAD = [0.50, 0.92, 0, 0.455];
const DUCK = {
  body(x, y, z0) {
    const z = Math.abs(z0);
    let d = ell(x, y, z, -0.06, 0, 0, 0.96, 0.56, 0.70);
    d = melt(d, ell(x, y, z, 0.42, 0.10, 0, 0.55, 0.52, 0.58), 0.16);
    d = melt(d, ell(x, y, z, -0.80, 0.24, 0, 0.32, 0.27, 0.40), 0.22);
    d = melt(d, ell(x, y, z, -1.04, 0.47, 0, 0.17, 0.10, 0.20), 0.20);
    const wing = (() => {
      // Tucked in, a bit up at the back.
      const c = Math.cos(0.30), s = Math.sin(0.30), a = x + 0.16, b = y - 0.13, X = a * c - b * s, Y = a * s + b * c;
      return melt(ell(X, Y, z, 0.02, 0, 0.60, 0.50, 0.25, 0.155), ell(X, Y, z, -0.42, 0.03, 0.60, 0.25, 0.13, 0.10), 0.10);
    })();
    d = melt(d, wing, 0.045);
    d = melt(d, Math.sqrt((x - HEAD[0]) ** 2 + ((y - HEAD[1]) * 1.03) ** 2 + z * z) - HEAD[3], 0.17);
    d = melt(d, ell(x, y, z, 0.66, 0.80, 0.20, 0.24, 0.20, 0.20), 0.12); // cheeks
    const cut = -(y + 0.47);
    const h = Math.max(0.10 - Math.abs(d - cut), 0) / 0.10;
    return Math.max(d, cut) + h * h * 0.10 * 0.25;
  },
  bill(x, y, z) {
    const lift = (x - 0.95) * (x - 0.95) * 0.55, w = Math.abs(z);
    const top = ell(x, y - lift, w, 1.00, 0.875, 0, 0.29, 0.078, 0.235), low = ell(x, y - lift * 0.4, w, 0.96, 0.765, 0, 0.25, 0.062, 0.20);
    return melt(top, low, 0.018);
  },
  white: (x, y, z) => ell(x, y, Math.abs(z), 0.805, 1.045, 0.245, 0.092, 0.128, 0.105),
  black: (x, y, z) => ell(x, y, Math.abs(z), 0.853, 1.050, 0.272, 0.058, 0.080, 0.066),
};
const BOX = { body: [[-1.35, -0.6, -0.9], [1.15, 1.45, 0.9]], bill: [[0.6, 0.62, -0.30], [1.36, 1.10, 0.30]], white: [[0.68, 0.88, -0.39], [0.93, 1.2, 0.39]], black: [[0.77, 0.94, -0.37], [0.94, 1.16, 0.37]] };
const HUE = { body: 0xf5b800, bill: 0xe0540c, white: 0xf2efe6, black: 0x0b0a0a };

function duckKit(n, dark = true) {
  const k = new Kit();
  for (const [id, f] of Object.entries(DUCK)) {
    const g = skinOf(f, ...BOX[id], id === 'body' ? n : Math.max(9, Math.round(n * { bill: 0.45, white: 0.5, black: 0.42 }[id])));
    k.add(g, 0, 0, 0, HUE[id], { rough: id === 'black' ? 0.06 : id === 'body' ? 0.27 : 0.2, skin: SKIN.smooth });
  }
  const g = k.geometry('plain');
  if (dark) {
    // Where the light can't get to, worked out from the shape: under the chin, behind the wings.
    const p = g.attributes.position, q = g.attributes.normal, c = g.attributes.color, all = (x, y, z) => Math.min(DUCK.body(x, y, z), DUCK.bill(x, y, z));
    for (let i = 0; i < p.count; i++) {
      let a = 0;
      for (const h of [0.05, 0.12, 0.24, 0.42]) a += Math.max(0, h - all(p.getX(i) + q.getX(i) * h, p.getY(i) + q.getY(i) * h, p.getZ(i) + q.getZ(i) * h)) / h * 0.25;
      const s = 1 - 0.75 * a, w = 0.35;
      // It gets redder as it gets darker: the light's been round inside it.
      c.setXYZ(i, c.getX(i) * (s * (1 - w) + w), c.getY(i) * s, c.getZ(i) * s * s);
    }
  }
  return g;
}

/** Nine hundred kilometres of it, going by between you and the world. */
function duck(o) {
  const G = o.game, scene = o.scene, g = new T.Group(), SIZE = 17.2, key = { value: V() };
  scene.environment = G.surround.texture ?? G.yard.scene.environment;
  scene.environmentIntensity = 0.85;
  const m = outfit(new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 }), {
    size: 0.03, grime: 0.12, uniforms: { uKeyIn: key, uKeyC: LIGHT.uKey },
    head: `uniform vec3 uKeyIn, uKeyC; varying vec3 vSpot;
      float behind(vec3 p, vec3 c, float r) { vec3 q = c - p; float b = dot(q, uKeyIn), d = length(q - uKeyIn * b); return smoothstep(.0, .12, b) * smoothstep(r * 1.18, r * .80, d); }`,
    body: `float shut_ = 0.; {
      vec3 p = vOwn; bool vinyl = diffuseColor.r > .55 && diffuseColor.g > .30 && diffuseColor.b < .2;
      // The join, where the two halves of the mould met, and a bit of flash nobody trimmed.
      float w = max(fwidth(p.z), .0008), line = smoothstep(.0055 + w, .0025, abs(p.z)); if (vinyl) diffuseColor.rgb *= 1. - .34 * line * (.6 + .8 * grime_.g);
      if (vinyl) { float worn = smoothstep(.60, .84, grime_.b * .6 + grime_.r * .5); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.93, .90, 1.2) + .02, worn * .5); rough_ += worn * .16 + (grime_.a - .5) * .06; }
      shut_ = max(behind(p, vec3(.50, .92, 0.), .455) * step(p.y, .80), behind(p, vec3(-.06, 0., 0.), .62) * step(p.y, -.05) * .0); }`,
    shine: `{ float wrap = max(dot(normalize(vOwnN), uKeyIn) * .5 + .5, 0.); totalEmissiveRadiance += diffuseColor.rgb * diffuseColor.rgb * uKeyC * vec3(1., .62, .35) * wrap * wrap * .040 * step(.3, diffuseColor.r + diffuseColor.g); }`,
  });
  const was = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    was(s, r);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSpot;');
    s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse *= 1. - .85 * shut_; reflectedLight.directSpecular *= 1. - shut_;')
      // It's up to its waterline in what air there is.
      .replace('gl_FragColor.rgb = applyHaze(gl_FragColor.rgb, vWorld);', `{ float up_ = length(vWorld - vec3(0., ${PY.toFixed(1)}, 0.)) - ${R.toFixed(1)}; gl_FragColor.rgb = mix(applyHaze(gl_FragColor.rgb, vWorld), uKeyC * vec3(.105, .150, .200), .62 * exp(-max(up_ - 1., 0.) * .16)); }`);
  };
  const body = new T.Mesh(duckKit(few(o, 44, 84, 120)), m);
  body.scale.setScalar(SIZE);
  g.add(body);
  // What it does to the light on the way down to the ground.
  const at = { value: V() }, face = { value: new T.Matrix3() }, on = { value: 0 };
  const shade = new T.Mesh(new T.SphereGeometry(R + 0.55, 160, 100), new T.ShaderMaterial({
    glslVersion: T.GLSL3, transparent: true, depthWrite: false, uniforms: { ...LIGHT, uAt: at, uTurn: face, uOn: on },
    vertexShader: 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `precision highp float; out vec4 col; varying vec3 vW; uniform vec3 uKeyDir, uAt; uniform mat3 uTurn; uniform float uOn;
      float blob(vec3 p, vec3 l, vec3 c, vec3 r, float soft) { vec3 q = (c - p) / r, d = l / r; float b = dot(q, d) / dot(d, d); vec3 e = q - d * b; return smoothstep(1. + soft, 1. - soft, length(e)) * step(0., b); }
      void main() { vec3 p = uTurn * (vW - uAt) / ${SIZE.toFixed(2)}, l = uTurn * uKeyDir, n = normalize(vW - vec3(0., ${PY.toFixed(1)}, 0.)); float far = length(p) , soft = .16 + far * .05;
        float a = blob(p, l, vec3(-.08, .02, 0.), vec3(1.0, .56, .70), soft); a = max(a, blob(p, l, vec3(.50, .92, 0.), vec3(.47), soft)); a = max(a, blob(p, l, vec3(1.02, .84, 0.), vec3(.27, .13, .23), soft * 1.6)); a = max(a, blob(p, l, vec3(-.98, .42, 0.), vec3(.24, .17, .25), soft * 1.5));
        col = vec4(vec3(.010, .016, .030), a * .74 * uOn * smoothstep(.02, .25, dot(n, uKeyDir))); }`,
  }));
  shade.position.set(0, PY, 0);
  shade.renderOrder = -1;
  scene.add(shade, g);
  const TH = 17 * DEG, dir = -1, line = (s) => {
    // Along in front of the shop, a little above the top of the air, nodding.
    const a = V(-Math.sin(TH), 0, -Math.cos(TH)), b = V(Math.cos(TH), 0, -Math.sin(TH)), eye = V(0, 293.1, 265.9);
    return eye.addScaledVector(a, 50).addScaledVector(b, s).add(V(0, 4.0 - s * s * 0.0012, 0));
  };
  return {
    secs: 30, back: 4, scene, compile: [[scene, scene, G.yardCam]],
    each(dt, t, k, back) {
      const T0 = 34, u = clamp(t / T0) * 2 - 1, s = 118 * (0.45 * u + 0.55 * u * u * u) * dir, p = line(s);
      g.position.copy(p);
      const nod = Math.sin(t * 0.55) * 0.045, roll = Math.sin(t * 0.41 + 1) * 0.05;
      // It goes from right to left, bill first, turned a little towards you, the way they do.
      g.quaternion.setFromEuler(E.set(0, TH + Math.PI + 0.42 - u * 0.25, 0, 'YXZ')).multiply(Q.setFromEuler(E.set(roll, 0, nod, 'YXZ')));
      g.updateMatrixWorld();
      at.value.copy(g.position);
      M.makeRotationFromQuaternion(g.quaternion).invert();
      face.value.setFromMatrix4(M);
      key.value.copy(LIGHT.uKeyDir.value).applyMatrix4(M);
      on.value = 1;
      if (G.surround.texture) scene.environment = G.surround.texture;
      this.said ??= 0;
      if (t > 13 && !this.said && back === undefined) {
        this.said = 1;
        o.sound.squeak?.(0.9, 0.05, 1.8);
      }
      void back;
      void k;
    },
    end() {
      drop(g);
      drop(shade);
    },
  };
}

// ---------------------------------------------------------------- Slip 41, being something else

const LOOK = {
  orange: `
    // Pores: a little pit in every cell, with its lip catching the light.
    vec3 pit(vec3 p) { ivec3 b = ivec3(floor(p)); vec3 f = fract(p), at = vec3(0.); float m = 9.; for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { ivec3 o = ivec3(x, y, z); vec3 q = vec3(o) + hash33(b + o) - f; float d = dot(q, q); if (d < m) { m = d; at = q; } } return at; }
    vec3 look(vec3 d, vec3 n, vec3 v, mat3 turn, float px) {
      float big = fbm(d * 2.3 + 3., 4), fade = smoothstep(.55, .12, px * 30.); vec3 q = pit(d * 30.); float r = length(q); vec3 nn = normalize(n - turn * q * (1. - smoothstep(.0, .62, r)) * .75 * fade + turn * vec3(gn(d * 7.), gn(d * 7. + 5.), gn(d * 7. + 9.)) * .10);
      float top = acos(clamp(d.y, -1., 1.)); vec3 c = mix(vec3(.78, .215, .008), vec3(.90, .33, .015), clamp(big * 1.3 + .5, 0., 1.)); c = mix(c, vec3(.42, .36, .03), smoothstep(.55, .06, top + gn(d * 5.) * .15) * .55); c *= 1. - .22 * (1. - smoothstep(.05, .5, r)) * fade;
      // The button on top, where it was joined on.
      float a = atan(d.x, d.z), star = .085 + .030 * cos(a * 5.) + gn(d * 30.) * .02; float btn = smoothstep(star + .012, star - .012, top); c = mix(c, vec3(.13, .15, .035) * (.7 + .8 * gn(d * 60.) + .4), btn); nn = normalize(mix(nn, n, btn * .6));
      vec3 h = d * mat3(vec3(uSpot.x, 0., 0.), vec3(0.), vec3(0.)); vec3 e = normalize(cross(vec3(0., 1., 0.), uSpot)), w = cross(uSpot, e); vec2 s = vec2(dot(d, e), dot(d, w)) / vec2(.30, .22); float lab = smoothstep(1.02, .99, length(s)) * step(0., dot(d, uSpot)); vec3 tag = texture(uLabel, s * .5 + .5).rgb; c = mix(c, tag, lab); nn = normalize(mix(nn, n, lab * .8));
      float mu = max(dot(nn, uKeyDir), 0.), wrap = smoothstep(-.35, .8, dot(n, uKeyDir)); vec3 hv = normalize(uKeyDir + v), rr = reflect(-v, nn); float fr = .04 + .96 * pow(1. - max(dot(nn, v), 0.), 5.);
      return c * (uKey * .318 * (mu * .85 + wrap * vec3(.20, .11, .04)) + amb(nn)) + uKey * (pow(max(dot(nn, hv), 0.), 90.) * .42 + pow(max(dot(nn, hv), 0.), 14.) * .035) + sky(rr, 3.) * fr * .55;
    }`,
  wool: `
    vec3 way(int i) { return normalize(hash33(ivec3(i * 7 + 3, i * 3 + 1, 11)) * 2. - 1.); }
    vec3 look(vec3 d, vec3 n, vec3 v, mat3 turn, float px) {
      vec3 c = vec3(.012, .022, .032), nn = n; float dark = 1., N = 13.; vec3 dye = vec3(.105, .235, .335);
      for (int i = 0; i < 9; i++) {
        vec3 a = way(i); float w = i < 5 ? .95 : .52 - float(i - 5) * .09, s = asin(clamp(dot(d, a), -1., 1.)) + gn(d * 1.6 + float(i) * 3.) * .10, j = floor(s * N), x = (fract(s * N) - .5) * 2.; float e = (abs(j + .5) / N) / w;
        if (e > 1. + (hash33(ivec3(int(j), i, 5)).x - .5) * .12) { dark *= mix(.50, 1., smoothstep(1., 1.16, e)); continue; }
        vec3 b = normalize(a - d * dot(a, d)), t = cross(d, b); vec3 u0 = normalize(cross(a, vec3(.31, .77, .55))), u1 = cross(a, u0); float phi = atan(dot(d, u0), dot(d, u1)) * sqrt(max(1. - dot(d, a) * dot(d, a), .02));
        float bulge = sqrt(max(1. - x * x * .96, 0.)), ply = phi * N * 1.55 + x * .95, f = abs(fract(ply) - .5) * 2., cord = smoothstep(0., .35, f), tint = hash33(ivec3(int(j), i, 9)).x;
        nn = normalize(n * (.35 + bulge) + turn * (b * x * 1.05 + t * (fract(ply) - .5) * .9));
        float hair = gn(vec3(phi * 60. + x * 9., x * 14. + phi * 21., float(i) * 3. + j)); c = dye * (.74 + .34 * tint) * (.45 + .55 * bulge) * (.55 + .45 * cord) * (1. + .55 * hair); c = mix(c, c * vec3(1.7, 1.45, 1.2), smoothstep(.25, .6, hair) * .5);
        dark = mix(.42, 1., smoothstep(1.02, .82, abs(x)));
      }
      float mu = dot(nn, uKeyDir), rim = pow(1. - max(dot(n, v), 0.), 2.6);
      return c * dark * (uKey * .318 * (max(mu, 0.) * .85 + smoothstep(-.4, .9, mu) * .22) + amb(nn)) + dye * uKey * rim * .055 * smoothstep(-.4, .5, dot(n, uKeyDir));
    }`,
  snooker: `
    vec3 look(vec3 d, vec3 n, vec3 v, mat3 turn, float px) {
      float smear = smoothstep(.30, .62, fbm(d * 3.1 + 8., 5) + .32), chalk = smoothstep(.10, .0, length(d - uSpot) + gn(d * 24.) * .06) * (.35 + .8 * gn(d * 60.) + .3);
      vec3 c = mix(vec3(.42, .004, .008), vec3(.06, .22, .42), clamp(chalk, 0., 1.) * .8), rr = reflect(-v, n); float fr = .045 + .955 * pow(1. - max(dot(n, v), 0.), 5.), mu = max(dot(n, uKeyDir), 0.), s = max(dot(rr, uKeyDir), 0.);
      vec3 shine = uKey * (smoothstep(.9945, .9965, s) * 3.2 + pow(s, 420.) * .5 + pow(s, 40.) * .05 * smear);
      return c * (uKey * .318 * mu + amb(n)) + (sky(rr, .4) * 1.15 + shine) * mix(fr, fr * .75, smear);
    }`,
};

function globe(kind) {
  return (o) => {
    const G = o.game, others = G.yard.others[0].m.parent, was = others.children.map((c) => [c, c.visible]), [ball, halo, ring] = others.children, SIZE = 235, g = new T.Group();
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 188;
    const q = c.getContext('2d');
    q.fillStyle = '#1c4a86';
    q.fillRect(0, 0, 256, 188);
    q.strokeStyle = '#f3e7c4';
    q.lineWidth = 7;
    q.beginPath();
    q.ellipse(128, 94, 112, 80, 0, 0, 7);
    q.stroke();
    q.fillStyle = '#f3e7c4';
    q.textAlign = 'center';
    q.font = '62px "Hammersmith One", sans-serif';
    q.fillText('SLIP 41', 128, 104, 190);
    q.font = '24px "Hammersmith One", sans-serif';
    q.fillText('SWEET · SEEDLESS', 128, 138, 170);
    q.fillText('CLASS 1', 128, 48, 120);
    const label = new T.CanvasTexture(c);
    label.colorSpace = T.SRGBColorSpace;
    const u = { ...AIR, ...LIGHT, uKey: { value: new T.Color(...KEYRGB) }, uK: { value: 0 }, uEnv: { value: G.surround.texture }, uEnvOn: { value: 0 }, uLabel: { value: label }, uSpot: { value: V(0.72, 0.10, 0.68).normalize() } };
    const m = new T.Mesh(new T.SphereGeometry(1, 160, 110), new T.ShaderMaterial({
      glslVersion: T.GLSL3, uniforms: u,
      vertexShader: 'varying vec3 vD; varying vec3 vN; varying vec3 vWorld; varying mat3 vM; void main() { vD = position; vM = mat3(modelMatrix); vN = normalize(vM * normal); vec4 w = modelMatrix * vec4(position, 1.); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `precision highp float; precision highp int; out vec4 col; varying vec3 vD; varying vec3 vN; varying vec3 vWorld; varying mat3 vM; uniform vec3 uKeyDir, uKey, uFill, uSpot; uniform float uK, uEnvOn; uniform samplerCube uEnv; uniform sampler2D uLabel; ${NOISE} ${HAZE}
        vec3 sky(vec3 r, float blur) { vec3 c = mix(vec3(.030, .026, .022), vec3(.085, .10, .115), smoothstep(-.5, .7, r.y)); return uEnvOn > .5 ? min(textureLod(uEnv, r, blur).rgb, 3.) : c; }
        vec3 amb(vec3 n) { return uFill * .30 * (.55 + .45 * n.y) + vec3(.050, .036, .022) * (.6 - .4 * n.y); }
        ${LOOK[kind]}
        void main() { vec3 d = normalize(vD), n = normalize(vN), v = normalize(cameraPosition - vWorld); float cut = d.y * .5 + .5 + gn(d * 9.) * .04; if (1. - cut > uK * 1.12) discard; float edge = smoothstep(.03, 0., uK * 1.12 - (1. - cut)) * step(uK, .999);
          vec3 c = look(d, n, v, vM / length(vM[0]), length(fwidth(d))); c += vec3(1.4, .9, .4) * edge * .5; vec3 p = cameraPosition + (vWorld - cameraPosition) * .55; col = vec4(applyHaze(c, p), 1.); }`,
    }));
    m.scale.setScalar(SIZE * 1.004);
    g.add(m);
    g.visible = false; // until it's kept up to date with what there is to reflect
    others.add(g);
    const extra = new T.Group();
    let cue = null;
    if (kind === 'wool') {
      const k = new Kit(), o2 = { rough: 0.3, metal: 0.75, seg: 24 };
      for (const [a, b] of [[[-330, 330, 150], [250, -215, -20]], [[320, 345, 40], [-265, -200, 120]]]) {
        const A = V(...a), B = V(...b), dir = B.clone().sub(A).normalize(), tip = B.clone().addScaledVector(dir, 46);
        k.bar(a, b, 9.5, 0xb9c0c6, o2);
        k.add(new T.CylinderGeometry(1.4, 9.5, 46, 20), ...B.clone().lerp(tip, 0.5).toArray(), 0xb9c0c6, { ...o2, ...((e) => ({ rx: e.x, ry: e.y, rz: e.z }))(new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(UP, dir))) });
        k.ball(25, ...a, 0x7a2a22, { rough: 0.25, seg: 28 });
      }
      const pts = [[150, -175, 60], [190, -215, 110], [215, -300, 170], [200, -372, 260], [90, -392, 380], [-120, -392, 420], [-330, -392, 330], [-520, -392, 420], [-800, -392, 300]];
      k.pipe(pts, 8.5, 0x5f86a0, { rough: 0.95, along: 160, seg: 10 });
      extra.add(k.build({ cast: false, receive: false, mats: FAR }));
    } else if (kind === 'snooker') {
      const k = new Kit(), wood = { rough: 0.22, skin: SKIN.smooth, seg: 40 };
      k.cyl(37, 9, 0, 4.5, 0, 0x2a5f96, { rough: 0.95, seg: 40, lie: '' }).cyl(38, 20, 0, 13, 0, 0x8a6a4a, { rough: 0.8, seg: 40 }).cyl(40, 60, 0, 33, 0, 0xd8cda8, { rough: 0.25, seg: 40 });
      k.cyl(41, 1500, 0, 93, 0, 0xc79a5a, { ...wood, top: 62 });
      cue = new T.Group();
      cue.add(k.build({ cast: false, receive: false, mats: FAR }));
      cue.dir = V(-0.42, 0.16, -0.89).normalize(); // which way the thick end is
      cue.quaternion.setFromUnitVectors(UP, cue.dir);
      extra.add(cue);
    }
    others.add(extra);
    extra.visible = false;
    let turn = 0, hit = false;
    const off = V(), axis = V();
    return {
      secs: kind === 'snooker' ? 22 : 24, back: 2.4, compile: [[g, G.yard.scene, G.yardCam], [extra, G.yard.scene, G.yardCam]],
      each(dt, t, k, back) {
        g.visible = true;
        u.uK.value = k;
        u.uEnv.value = G.surround.texture;
        u.uEnvOn.value = G.surround.texture ? 1 : 0;
        ball.visible = k < 0.999;
        if (halo) halo.visible = k < 0.4;
        if (ring) ring.visible = kind !== 'snooker' || k < 0.5;
        extra.visible = k > 0.6;
        extra.scale.setScalar(kind === 'wool' ? 0.001 + smooth(0.6, 1, k) * 0.999 : 1);
        if (kind !== 'snooker') {
          turn += dt * 0.035;
          m.rotation.set(kind === 'orange' ? 0.42 : 0.2, 0.9 + turn, kind === 'orange' ? -0.16 : 0);
          if (kind === 'orange') u.uSpot.value.set(0.36, 0.05, 0.93).normalize();
          return;
        }
        // Two practice strokes, and then not a practice one.
        const s = back !== undefined ? 1 : 0, T1 = 7.4, f = t < 3 ? 300 : t < T1 - 0.5 ? 60 + 38 * Math.sin((t - 3) * 2.6) + 40 * (1 - smooth(3, 4, t)) * 5 : t < T1 ? 90 - 90 * smooth(T1 - 0.28, T1, t) : -34 * smooth(T1, T1 + 0.25, t) + 420 * smooth(T1 + 1.2, T1 + 4, t);
        cue.position.copy(cue.dir).multiplyScalar(SIZE + f + s * 0).add(off);
        if (t >= T1 && !hit && back === undefined) {
          hit = true;
          o.sound.thump(0.8);
          o.sound.clang(900, 0.05, 0, 2.2, -0.5);
        }
        const go = Math.max(0, t - T1), far = 150 * (1 - Math.exp(-go * 0.55)) * (back === undefined ? 1 : 1 - smooth(0, 1.6, back));
        off.copy(cue.dir).multiplyScalar(-far).setY(0);
        g.position.copy(off);
        cue.position.sub(off);
        if (go) cue.position.addScaledVector(cue.dir, 0);
        axis.set(-cue.dir.z, 0, cue.dir.x).normalize();
        m.quaternion.setFromAxisAngle(axis, far / SIZE);
        u.uSpot.value.copy(cue.dir);
      },
      end() {
        drop(g);
        dropKit(extra);
        label.dispose();
        for (const [e, v] of was) e.visible = v;
      },
    };
  };
}

// ---------------------------------------------------------------- things that come down

/** Where you're standing along the gallery, in radians, kept off the ends. */
const along = (o) => clamp(toPolar(o.game.x, o.game.z)[0], -33 * DEG, 33 * DEG);

/** Hundreds of them, off the glass, off each other, and off the edge. */
function ducks(o) {
  const n = few(o, 190, 460, 700), G = o.game, r = rng(o.n * 7 + 3), g = duckKit(few(o, 15, 21, 24), true), SIZE = 0.118, REST = 0.047 * SIZE / 0.1, m = many(g, plain(), n);
  g.scale(SIZE, SIZE, SIZE);
  o.hall.add(m);
  const p = new Float32Array(n * 3), v = new Float32Array(n * 3), q = new Float32Array(n * 4), w = new Float32Array(n * 3), t0 = new Float32Array(n), yaw = new Float32Array(n), side = new Int8Array(n), on = new Int8Array(n), still = new Float32Array(n);
  const HALF = 16, cell = 0.27, head = new Int32Array(4096), next = new Int32Array(n);
  let th = along(o);
  const place_ = (i) => {
    const a = th + (r() - 0.5) * 2 * HALF / RI, d = RI - 3.5 + r() ** 0.85 * (RO - RI + 2.7);
    [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]] = polar(a, d, 15 + r() * 9);
    v.set([(r() - 0.5) * 1.2, -4, (r() - 0.5) * 1.2], i * 3);
    w.set([(r() - 0.5) * 9, (r() - 0.5) * 9, (r() - 0.5) * 9], i * 3);
    Q.set(r() - 0.5, r() - 0.5, r() - 0.5, r() - 0.5).normalize().toArray(q, i * 4);
    yaw[i] = r() * TAU;
    side[i] = r() < 0.72 ? 0 : r() < 0.5 ? 1 : -1;
    on[i] = 1;
    still[i] = 0;
  };
  for (let i = 0; i < n; i++) t0[i] = 0.4 + 9 * Math.sqrt(i / n) * (0.7 + 0.3 * r());
  let heard = 0;
  const squeak = (i, hard) => {
    if (heard > 0 || hard < 1.4) return;
    const e = G.camera.position, d = Math.hypot(p[i * 3] - e.x, p[i * 3 + 1] - e.y, p[i * 3 + 2] - e.z), c = Math.cos(G.yaw), s = Math.sin(G.yaw), pan = ((p[i * 3] - e.x) * c - (p[i * 3 + 2] - e.z) * s) / Math.max(d, 2);
    if (d > 26) return;
    heard = 0.035 + r() * 0.05;
    o.sound.squeak?.(1 + r() * 0.5, clamp(hard / 9) * 0.075 / (1 + d * 0.13), 0.09 + r() * 0.05, pan * 0.7);
    if (r() < 0.4) o.sound.puff({ f: 420 + r() * 200, to: 180, q: 1.2, d: 0.05, g: 0.10 / (1 + d * 0.2), wet: 0.15, pan: pan * 0.7 });
  };
  return {
    secs: 24, back: 3.2, compile: [[m, G.scene, G.camera]],
    each(dt, t, k, back) {
      heard -= dt;
      const e = G.camera.position, up = back !== undefined;
      head.fill(-1);
      for (let i = 0; i < n; i++) {
        const a = i * 3, b = i * 4;
        if (on[i] <= 0) {
          if (up || t < t0[i] || on[i] < 0) continue;
          place_(i);
        }
        const g0 = up ? (back > (i % 37) / 37 * 0.9 ? 15 : 0) : -9.8, was = p[a + 1];
        if (g0) v[a + 1] += (g0 - v[a + 1] * Math.abs(v[a + 1]) * 0.055) * dt;
        for (let s = 0; s < 3; s++) p[a + s] += v[a + s] * dt;
        const x = p[a], z = p[a + 2], d = Math.hypot(x, z), nx = x / d, nz = z / d;
        let floor = d > RI + 0.10 && d < RO + 0.2 ? REST + (side[i] ? 0.028 : 0) : -1e4, ground = false;
        if (!up) {
          const roof = 5.86 + (d - RO + 4.6) / 4.5 * 1.15;
          if (d > RO - 4.62 && d < RO && was >= roof && p[a + 1] < roof) {
            squeak(i, -v[a + 1]);
            p[a + 1] = roof;
            const hit = -v[a + 1];
            v[a + 1] = hit > 1 ? hit * (0.30 + 0.2 * r()) : 0;
            v[a] -= nx * (0.8 + hit * 0.10);
            v[a + 2] -= nz * (0.8 + hit * 0.10);
          } else if (was >= floor - 0.02 && p[a + 1] < floor) {
            const hit = -v[a + 1];
            p[a + 1] = floor;
            ground = true;
            squeak(i, hit);
            v[a + 1] = hit > 1.1 ? hit * (0.34 + 0.22 * r()) : 0;
            const f = hit > 1.1 ? 0.62 : Math.exp(-dt * 5);
            v[a] *= f;
            v[a + 2] *= f;
            if (hit > 1.1) {
              v[a] += (r() - 0.5) * hit * 0.28;
              v[a + 2] += (r() - 0.5) * hit * 0.28;
              w.set([(r() - 0.5) * hit * 2, (r() - 0.5) * hit * 2, (r() - 0.5) * hit * 2], a);
              still[i] = 0;
            }
          }
          // The shop fronts, and the rail, which has gaps at the bottom and isn't much help.
          if (d > RO - 0.2 && p[a + 1] < 4) {
            const out_ = v[a] * nx + v[a + 2] * nz;
            if (out_ > 0) v[a] -= nx * out_ * 1.5, v[a + 2] -= nz * out_ * 1.5;
            p[a] -= nx * (d - RO + 0.2);
            p[a + 2] -= nz * (d - RO + 0.2);
          }
          if (p[a + 1] < -70) {
            if (t < 12) place_(i);
            else on[i] = -1, m.setMatrixAt(i, GONE);
            continue;
          }
          // Feet.
          const fx = p[a] - e.x, fz = p[a + 2] - e.z, fd = Math.hypot(fx, fz);
          if (p[a + 1] < 0.7 && fd < 0.42) {
            const push = (0.42 - fd) * 14 + (G.pace ?? 0) * 0.5;
            v[a] += fx / (fd + 0.01) * push * dt * 12;
            v[a + 2] += fz / (fd + 0.01) * push * dt * 12;
            if ((G.pace ?? 0) > 0.5 && r() < dt * 6) heard = 0, squeak(i, 6);
            still[i] = 0;
          }
        } else if (p[a + 1] > 40) {
          on[i] = -1;
          m.setMatrixAt(i, GONE);
          continue;
        }
        Q.fromArray(q, b);
        if (ground && !up) {
          still[i] = Math.min(1, still[i] + dt * 1.6);
          Q2.setFromEuler(E.set(side[i] * 1.62, yaw[i], side[i] ? 0.12 : 0, 'YXZ'));
          Q.slerp(Q2, 1 - Math.exp(-dt * (2 + 9 * still[i])));
          const h = p[a] / cell, j = p[a + 2] / cell, slot = ((Math.floor(h) * 73856093) ^ (Math.floor(j) * 19349663)) & 4095;
          next[i] = head[slot];
          head[slot] = i;
        } else {
          const l = Math.hypot(w[a], w[a + 1], w[a + 2]);
          if (l > 0.01) Q.premultiply(Q2.setFromAxisAngle(P.set(w[a] / l, w[a + 1] / l, w[a + 2] / l), l * dt));
        }
        Q.toArray(q, b);
        m.setMatrixAt(i, M.compose(P.set(p[a], p[a + 1], p[a + 2]), Q, S.setScalar(1)));
      }
      if (!up) {
        // No two in the same place.
        for (let i = 0; i < n; i++) {
          const a = i * 3;
          if (on[i] < 1 || p[a + 1] > 0.4 || p[a + 1] < 0) continue;
          const h = Math.floor(p[a] / cell), j = Math.floor(p[a + 2] / cell);
          for (let u = -1; u <= 1; u++) for (let w2 = -1; w2 <= 1; w2++) for (let c = head[(((h + u) * 73856093) ^ ((j + w2) * 19349663)) & 4095]; c >= 0; c = next[c]) {
            if (c <= i) continue;
            const b = c * 3, dx = p[b] - p[a], dz = p[b + 2] - p[a + 2], d = Math.hypot(dx, dz);
            if (d > 0.225 || d < 1e-4) continue;
            const s = (0.225 - d) * 0.5 / d * Math.min(1, dt * 14);
            p[a] -= dx * s;
            p[a + 2] -= dz * s;
            p[b] += dx * s;
            p[b + 2] += dz * s;
          }
        }
      }
      m.instanceMatrix.needsUpdate = true;
      void k;
    },
    end: () => drop(m),
  };
}

/** Tea, in cups, on saucers, the right way up. */
function cups(o) {
  const n = few(o, 110, 240, 320), G = o.game, r = rng(o.n * 5 + 1), k = new Kit(), SIZE = 1.35;
  cup(k, 0, 0, 0, SIZE);
  const g = k.geometry('plain'), m = many(g, plain(), n), th = along(o), list = [], air = Array.from({ length: n }, () => [0, -900, 0]);
  const cols = 44, step = 0.74;
  for (let i = 0; i < 4000 && list.length < n; i++) {
    const a = th + (r() - 0.5) * cols * step / RI, d = RI + 0.75 + r() * 8.2, [x, , z] = polar(a, d);
    if (list.some((c) => Math.hypot(c.x - x, c.z - z) < 0.34) || G.ground.things.some((q) => Math.hypot(q.x - x, q.z - z) < (q.r ?? Math.hypot(q.hw, q.hd)) - 0.1)) continue;
    list.push({ x, z, y: -900, t: 0.6 + r() ** 0.8 * 10, turn: r() * TAU, rock: 0, w: r() * 6, down: false, ax: r() * TAU });
  }
  const s = steam(air, 0.9);
  o.hall.add(m, s);
  const buf = s.geometry.attributes.aAt;
  let heard = 0;
  const clink = (c, k2) => {
    const e = G.camera.position, dx = c.x - e.x, dz = c.z - e.z, d = Math.hypot(dx, dz);
    if (heard > 0 || d > 28) return;
    heard = 0.03 + r() * 0.05;
    o.sound.clink?.(k2 * 0.10 / (1 + d * 0.13), (dx * Math.cos(G.yaw) - dz * Math.sin(G.yaw)) / Math.max(2, d) * 0.7);
  };
  return {
    secs: 25, back: 3, compile: [[m, G.scene, G.camera], [s, G.scene, G.camera]],
    each(dt, t, k2, back) {
      heard -= dt;
      const e = G.camera.position;
      s.material.uniforms.uK.value = back === undefined ? 1 : 1 - smooth(0, 0.6, back);
      list.forEach((c, i) => {
        const fall = (t - c.t) * 7;
        if (back !== undefined) {
          const b = Math.max(0, back - (i % 23) / 23 * 0.8);
          c.y = c.down ? 6.5 * b * b : -900;
        } else if (fall < 0) return;
        else if (!c.down) {
          c.y = 17 - fall;
          if (c.y < 0.7) c.y = 0.7 * Math.exp(-(fall - 16.3) * 1.5);
          if (c.y < 0.012) {
            c.y = 0;
            c.down = true;
            c.rock = 1;
            buf.setXYZ(i, c.x, 0.068 * SIZE, c.z);
            buf.needsUpdate = true;
            clink(c, 1);
          }
        } else {
          // They get out of your way, and rattle about it.
          const dx = c.x - e.x, dz = c.z - e.z, d = Math.hypot(dx, dz);
          if (d < 0.46) {
            const p = (0.46 - d) * Math.min(1, dt * 12) / (d + 0.01);
            c.x += dx * p;
            c.z += dz * p;
            c.rock = Math.max(c.rock, 0.8);
            buf.setXYZ(i, c.x, 0.068 * SIZE, c.z);
            buf.needsUpdate = true;
            if (r() < dt * 14) clink(c, 0.7);
          }
        }
        c.rock = Math.max(0, c.rock - dt * 1.4);
        const l = c.rock * c.rock * 0.09 * Math.sin(t * 31 + c.w);
        m.setMatrixAt(i, M.compose(P.set(c.x, c.y + Math.abs(l) * 0.06, c.z), Q.setFromAxisAngle(P.clone().set(Math.cos(c.ax), 0, Math.sin(c.ax)), l).multiply(Q2.setFromAxisAngle(UP, c.turn + (c.down ? 0 : fall * 0.12))), S.setScalar(1)));
      });
      m.instanceMatrix.needsUpdate = true;
      void k2;
    },
    end() {
      drop(m);
      drop(s);
    },
  };
}

/** From upstairs. Then what goes with it, in the order that it was let go of. */
function falling(o) {
  const G = o.game, all = new T.Group(), mat = plain({ envMap: o.game.surround.texture, envMapIntensity: 2.6 }), r = rng(4), part = (fn) => {
    const k = new Kit(), g = new T.Group();
    fn(k);
    g.add(k.build({ mats: { plain: mat } }));
    g.visible = false;
    all.add(g);
    return g;
  };
  const grand = part((k) => k.at(0, -0.8, 0, 0, () => piano(k))), seat = part((k) => k.at(0, -0.3, 0, 0, () => stool(k)));
  const hat = part((k) => {
    k.turn([[0, 0.135], [0.05, 0.133], [0.088, 0.115], [0.105, 0.08], [0.108, 0.03], [0.112, 0.004], [0.15, 0.002], [0.172, 0.014], [0.176, 0.026], [0.170, 0.024], [0.148, 0.010], [0.108, 0.012], [0.10, 0.07], [0, 0.12]], 0, -0.05, 0, 0x0d0c0c, { rough: 0.85, seg: 44, skin: SKIN.smooth });
    k.cyl(0.1105, 0.028, 0, -0.044, 0, 0x050505, { rough: 0.35, open: true, seg: 44 });
  });
  // The music.
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 360;
  const q = c.getContext('2d');
  q.fillStyle = '#f1ead8';
  q.fillRect(0, 0, 256, 360);
  q.strokeStyle = q.fillStyle = '#26221d';
  for (let i = 0; i < 8; i++) {
    const y0 = 34 + i * 41;
    q.lineWidth = 0.9;
    for (let j = 0; j < 5; j++) q.strokeRect(18, y0 + j * 4.6, 220, 0.1);
    for (let j = 0; j < 15; j++) {
      const x = 34 + j * 13.6 + r() * 4, y = y0 + r() * 19;
      q.beginPath();
      q.ellipse(x, y, 3.1, 2.3, -0.4, 0, 7);
      q.fill();
      q.lineWidth = 1.1;
      q.strokeRect(x + 2.7, y - 14, 0.1, 14);
    }
  }
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  const N = few(o, 22, 44, 60), page = new T.PlaneGeometry(0.25, 0.35, 4, 6), at = page.attributes.position;
  for (let i = 0; i < at.count; i++) at.setZ(i, 0.045 * Math.sin(at.getY(i) * 11 + 0.4) + at.getX(i) ** 2 * 0.8);
  page.computeVertexNormals();
  const sheets = many(page, new T.MeshStandardMaterial({ map: tex, side: T.DoubleSide, roughness: 0.9 }), N), fly = Array.from({ length: N }, (_, i) => ({ t: 6.0 + i * 0.075 + r() * 0.8, x: (r() - 0.5) * 5, z: (r() - 0.5) * 4.4, w: 0.7 + r() * 0.9, a: r() * TAU, b: r() * TAU, v: 0.75 + r() * 0.5 }));
  all.add(sheets);
  G.hall.add(all);
  all.visible = false;
  let th = null, done = 0;
  /** Quick to begin with and quick at the end, and in no hurry at all going past you. */
  const down = (t, slow = 4.2, k = 0.42, top = 44) => {
    const h = slow / k, t1 = Math.log((top + h) / h) / k;
    return 1.2 + (t < t1 ? (top + h) * Math.exp(-k * t) - h : -h * (Math.exp(k * (t - t1)) - 1));
  };
  return {
    secs: 25, back: 1.6, compile: [[all, G.scene, G.camera]],
    each(dt, t, k, back) {
      if (th === null && t > 1.2) {
        const dock = place('dock').th;
        th = along(o);
        if (Math.abs(th - dock) * RI < 9) th = dock - 9 / RI;
        all.visible = true;
        const [x, , z] = polar(th, RI - 5.6);
        all.position.set(x, 0, z);
        all.rotation.y = th;
      }
      if (th === null) return;
      // There's nothing to black lacquer but what's in it.
      if (mat.envMap !== G.surround.texture) {
        mat.needsUpdate ||= !mat.envMap;
        mat.envMap = G.surround.texture;
      }
      const a = t - 1.4, b = t - 4.4, h = t - 8.0;
      const put = (g, tau, y, x, z) => {
        g.visible = tau > 0 && y > -420;
        g.position.set(x, y, z);
      };
      put(grand, a, down(a), 0, 0);
      grand.rotation.set(0.10 + a * 0.075, -1.45 + a * 0.13, 0.26 - a * 0.10);
      put(seat, b, down(b), 1.5, 0.8);
      seat.rotation.set(b * 0.8, b * 0.35, 0.5 + b * 0.5);
      put(hat, h, down(h, 1.9, 0.36, 20), -0.7 + Math.sin(h * 1.5) * 0.55, 2.0 + Math.cos(h * 1.1) * 0.3);
      hat.rotation.set(Math.sin(h * 1.5 + 0.6) * 0.45, h * 0.7, Math.cos(h * 1.5) * 0.5);
      fly.forEach((f, i) => {
        const tau = t - f.t;
        if (tau < 0) return;
        const y = down(tau, 1.7 * f.v, 0.36, 22), s = Math.sin(tau * f.w * 2.6 + f.a);
        sheets.setMatrixAt(i, M.compose(P.set(f.x + s * 0.75, y + Math.abs(s) * 0.22, f.z + Math.cos(tau * f.w * 1.9 + f.b) * 0.5), Q.setFromEuler(E.set(-1.45 + Math.cos(tau * f.w * 2.6 + f.a) * 0.75, f.b + tau * 0.6, s * 0.5, 'YXZ')), S.setScalar(1)));
      });
      sheets.instanceMatrix.needsUpdate = true;
      const once = (i, when, fn) => {
        if (done >= i || t < when || back !== undefined) return;
        done = i;
        fn();
      };
      once(1, 1.6, () => o.sound.tone({ f: 1150, to: 240, type: 'sine', a: 1.6, d: 3.6, g: 0.035, wet: 1 }));
      once(2, 5.1, () => {
        o.sound.puff({ from: o.sound.brown, type: 'lowpass', f: 300, to: 900, a: 0.5, d: 1.1, g: 0.6, wet: 0.4 });
        for (const [n, w] of [[41, 0], [48, 0.1], [54, 0.16], [61, 0.3], [66, 0.35]]) o.sound.key?.(n, 0.05, 1, w + 0.2);
      });
      once(3, 20.5, () => {
        for (const n of [24, 36, 43, 48, 52, 55, 60, 64, 72]) o.sound.key?.(n, 0.045, 3, 0.02 * (n % 5));
        o.sound.thump(0.18);
      });
      if (back !== undefined) all.visible = back < 0.1 && all.visible;
      void k;
    },
    end() {
      drop(all);
      tex.dispose();
    },
  };
}

/** They come up over the edge shut, and open one after another, and go off along the wind the way seeds do. */
function umbrellas(o) {
  const n = few(o, 130, 330, 480), G = o.game, r = rng(o.n * 3 + 2), GORES = 8, A = few(o, 3, 5, 6), B = few(o, 4, 6, 8), LONG = 0.56;
  const cloth = { pos: [], nor: [], shut: [], shutN: [], idx: [], col: [], am: [] };
  const open_ = (a, u) => {
    const w = a / TAU * GORES, f = Math.abs(w - Math.floor(w) - 0.5) * 2, rim = LONG * (1 - 0.075 * (1 - f * f) * u), sag = 0.020 * (1 - f * f) * Math.sin(u * Math.PI * 0.8);
    return V(Math.cos(a) * rim * Math.sin(u * 1.18) / Math.sin(1.18), 0.40 - 0.23 * (1 - Math.cos(u * 1.35)) / (1 - Math.cos(1.35)) - sag, Math.sin(a) * rim * Math.sin(u * 1.18) / Math.sin(1.18));
  };
  const shut_ = (a, u) => {
    const w = a / TAU * GORES, f = Math.abs(w - Math.floor(w) - 0.5) * 2, q = 0.010 + 0.040 * Math.sin(Math.min(1, u * 1.05) * Math.PI * 0.86) * (0.62 + 0.38 * f) + 0.012 * u;
    return V(Math.cos(a + (1 - f) * 0.5) * q, 0.40 - u * 0.60, Math.sin(a + (1 - f) * 0.5) * q);
  };
  const lean = (fn, a, u) => {
    const e = 1e-3, p = fn(a, u), x = fn(a + e, u).sub(p), y = fn(a, Math.min(1, u + e)).sub(fn(a, Math.min(1, u + e) - e)), q = y.cross(x).normalize();
    return Number.isFinite(q.x) && q.lengthSq() > 0.5 ? q : V(0, 1, 0);
  };
  for (let s = 0; s < GORES; s++) {
    const base = cloth.pos.length / 3;
    for (let j = 0; j <= B; j++) for (let i = 0; i <= A; i++) {
      const a = (s + clamp(i / A, 0.004, 0.996)) / GORES * TAU, u = Math.max(0.015, j / B);
      cloth.pos.push(...open_(a, u).toArray());
      cloth.shut.push(...shut_(a, u).toArray());
      const N1 = lean(open_, a, u), N2 = lean(shut_, a, u);
      if (N1.y < 0) N1.negate();
      cloth.nor.push(...N1.toArray());
      if (N2.x * Math.cos(a) + N2.z * Math.sin(a) < 0) N2.negate();
      cloth.shutN.push(...N2.toArray());
      cloth.col.push(1, 1, 1);
      cloth.am.push(0.62, 0, 0, 0);
    }
    for (let j = 0; j < B; j++) for (let i = 0; i < A; i++) {
      const a = base + j * (A + 1) + i;
      cloth.idx.push(a, a + 1, a + A + 2, a, a + A + 2, a + A + 1);
    }
  }
  const made = (b) => {
    const g = new T.BufferGeometry();
    for (const [name, a, w] of [['position', b.pos, 3], ['normal', b.nor, 3], ['aShut', b.shut, 3], ['aShutN', b.shutN, 3], ['color', b.col, 3], ['aMat', b.am, 4]]) g.setAttribute(name, new T.Float32BufferAttribute(a, w));
    g.setIndex(b.idx);
    return g;
  };
  // The stick, the hook, and the ribs, which fold up with the cloth.
  const k = new Kit();
  k.cyl(0.0055, 0.80, 0, -0.38, 0, 0x9aa0a4, { metal: 0.9, rough: 0.25, seg: 8 }).cyl(0.006, 0.05, 0, 0.405, 0, 0x9aa0a4, { metal: 0.9, rough: 0.25, seg: 8, top: 0.0025 });
  k.pipe([[0, -0.30, 0], [0, -0.40, 0], [0, -0.445, 0.006], [0, -0.475, 0.035], [0, -0.470, 0.068], [0, -0.435, 0.080]], 0.0115, 0x4a2a16, { rough: 0.3, along: 20, seg: 8 });
  const stick = k.geometry('plain'), ribs = { pos: [], nor: [], shut: [], shutN: [], idx: [], col: [], am: [] };
  const thin = (f1, f2) => {
    for (let i = 0; i < 6; i++) {
      const base = ribs.pos.length / 3;
      for (const [e, w] of [[i / 6, -1], [i / 6, 1], [(i + 1) / 6, -1], [(i + 1) / 6, 1]]) for (const [f, a, b] of [[f1, ribs.pos, ribs.nor], [f2, ribs.shut, ribs.shutN]]) {
        const p = f(e), d = f(e + 0.01).sub(p).normalize(), s = V(0, 1, 0).cross(d).normalize();
        if (!Number.isFinite(s.x) || s.lengthSq() < 0.5) s.set(1, 0, 0);
        a.push(...p.addScaledVector(s, w * 0.0017).toArray());
        b.push(0, -1, 0);
      }
      for (let j = 0; j < 4; j++) ribs.col.push(0.5, 0.51, 0.53), ribs.am.push(0.3, 0.85, 0, 0);
      ribs.idx.push(base, base + 1, base + 3, base, base + 3, base + 2);
    }
  };
  for (let s = 0; s < GORES; s++) {
    const a = s / GORES * TAU;
    thin((e) => open_(a, e).add(V(0, -0.006, 0)), (e) => shut_(a, e).multiplyScalar(0.9));
    thin((e) => V(0, 0.10, 0).lerp(open_(a, 0.52).add(V(0, -0.006, 0)), e), (e) => V(0, -0.08, 0).lerp(shut_(a, 0.52).multiplyScalar(0.9), e));
  }
  const open = new Float32Array(n), hue = new T.Color(), how = { head: 'attribute vec3 aShut, aShutN; attribute float aOpen;', vertex: 'transformed = mix(aShut, position, aOpen);', normal: 'objectNormal = normalize(mix(aShutN, normal, clamp(aOpen, 0., 1.)));' };
  const G1 = made(cloth), G2 = made(ribs), aOpen = new T.InstancedBufferAttribute(open, 1);
  aOpen.setUsage(T.DynamicDrawUsage);
  for (const g of [G1, G2]) g.setAttribute('aOpen', aOpen);
  const skin = many(G1, plain({ side: T.DoubleSide }, { ...how, body: 'diffuseColor.rgb *= gl_FrontFacing ? 1. : .55;' }), n), bones = many(G2, plain({ side: T.DoubleSide }, how), n), sticks = many(stick, plain(), n), all = [skin, bones, sticks], g = new T.Group();
  bones.castShadow = false;
  const dyes = [0x0d0e11, 0x0d0e11, 0x101216, 0x18233f, 0x18233f, 0x2b1d16, 0x274034, 0x7a141c, 0xa32219, 0xc08a12, 0x2a6a86, 0x4a5058, 0x8a7c68, 0xcabd9e, 0xb5552a, 0x5e3a6b];
  const list = Array.from({ length: n }, (_, i) => {
    skin.setColorAt(i, hue.set(dyes[Math.floor(r() * dyes.length)]).multiplyScalar(0.9 + r() * 0.5));
    const deck = i < n * 0.12, close = i < n * 0.42, far = close ? r() * 0.10 : r() ** 1.4;
    return { deck, out: deck ? -(5.2 + r() * 7) : 2.5 + far * 95, x: (r() - 0.5) * (60 + far * 130) - 14, y: deck ? 2.0 + r() * 3.4 : -5 + r() * (15 + far * 40), t: 0.4 + r() ** 0.9 * 13, a: r() * TAU, b: r() * TAU, w: 0.6 + r() * 0.7, v: 1.9 + r() * 1.5, spin: (r() - 0.5) * 0.9, size: 1.0 + r() * 0.35, tip: (r() - 0.35) * 1.1 };
  });
  g.add(...all);
  g.visible = false;
  G.hall.add(g);
  let th = null, heard = 0;
  return {
    secs: 27, back: 3, compile: [[g, G.scene, G.camera]],
    each(dt, t, k2, back) {
      heard -= dt;
      if (th === null) {
        if (t < 0.3) return;
        th = along(o);
        g.rotation.y = th;
        g.visible = true;
      }
      list.forEach((u, i) => {
        const tau = t - u.t;
        if (tau < 0) return;
        const pop = 0.75 + (i % 7) * 0.09, was = open[i], shutting = back !== undefined ? smooth(0, 0.35, back - (i % 19) * 0.03) : 0;
        const go = tau - pop;
        open[i] = (go < 0 ? 0 : 1 + Math.exp(-go * 7) * (Math.sin(go * 26 + 1.57) * -1) * 1) * (1 - shutting);
        if (was < 0.3 && open[i] >= 0.3 && !back && heard < 0 && u.out < 22) {
          heard = 0.09;
          o.sound.puff({ f: 500 + r() * 300, to: 170, q: 0.8, a: 0.008, d: 0.10, g: 0.20 / (1 + Math.max(0, u.out) * 0.12), wet: 0.3, pan: (r() - 0.5) * 1.2 });
        }
        // Up like a dart, and then it's caught.
        const rise = Math.exp(-Math.max(0, go) * 1.5), up = u.y - (go < 0 ? 5 - go * 16 : 5 * rise), gust = Math.sin(t * 0.7 + u.a) + 0.5 * Math.sin(t * 1.3 + u.b), drift = u.x + (go < 0 ? 0 : (go - (1 - rise) / 1.5) * u.v);
        let y = up + gust * 0.35 + Math.max(0, go) * 0.10, d = u.out + Math.sin(t * 0.31 + u.b) * 0.9;
        if (back !== undefined) {
          const b = Math.max(0, back - 0.35 - (i % 19) * 0.03);
          y += (u.deck ? 7 : -7) * b * b;
        }
        const lean_ = go < 0 ? 0 : 0.28 + 0.16 * gust;
        Q.setFromEuler(E.set((u.tip + Math.sin(t * u.w + u.a) * 0.24) * Math.min(1, Math.max(0, open[i])), 0, -lean_ * (1 - shutting) + Math.sin(t * u.w * 1.3 + u.b) * 0.12, 'YXZ')).multiply(Q2.setFromAxisAngle(UP, u.a + t * u.spin));
        M.compose(P.set(drift, y, RI - d), Q, S.setScalar(u.size));
        for (const m of all) m.setMatrixAt(i, M);
      });
      aOpen.needsUpdate = true;
      for (const m of all) m.instanceMatrix.needsUpdate = true;
      void k2;
    },
    end: () => drop(g),
  };
}

// ---------------------------------------------------------------- things that happen to everything

const CARD = [1024, 576];
/** It's an old one. There's no colour in it, or sound, except whoever's at the piano. */
function film(o) {
  const c = document.createElement('canvas');
  [c.width, c.height] = CARD;
  const q = c.getContext('2d'), tex = new T.CanvasTexture(c), cards = CHANCES.film.cards;
  const write = ([title, text]) => {
    const [w, h] = CARD;
    q.fillStyle = '#0a0a0a';
    q.fillRect(0, 0, w, h);
    q.strokeStyle = q.fillStyle = '#dedede';
    for (const [d, l] of [[34, 5], [46, 1.5]]) {
      q.lineWidth = l;
      q.strokeRect(d, d, w - d * 2, h - d * 2);
    }
    for (const [x, y, a, b] of [[40, 40, 1, 1], [w - 40, 40, -1, 1], [40, h - 40, 1, -1], [w - 40, h - 40, -1, -1]]) {
      q.save();
      q.translate(x, y);
      q.scale(a, b);
      q.lineWidth = 2.5;
      for (const s of [26, 40, 54]) {
        q.beginPath();
        q.arc(0, 0, s, 0, Math.PI / 2);
        q.stroke();
      }
      q.beginPath();
      q.arc(64, 64, 6, 0, 7);
      q.fill();
      q.restore();
    }
    q.textAlign = 'center';
    q.textBaseline = 'middle';
    if (title) {
      q.font = '92px "Hammersmith One", Georgia, serif';
      q.fillText(title, w / 2, h * 0.42, w * 0.8);
      q.fillRect(w / 2 - 70, h * 0.54, 140, 3);
      q.font = 'italic 44px Georgia, "Times New Roman", serif';
      q.fillText(text, w / 2, h * 0.65, w * 0.8);
    } else {
      q.font = '54px Georgia, "Times New Roman", serif';
      q.fillText(text, w / 2, h * 0.5, w * 0.8);
    }
    tex.needsUpdate = true;
  };
  const AT = [[0.0, 2.6], [6.4, 2.2], [12.6, 2.5], [16.3, 2.8], [23.2, 3.2]];
  FILM.card.value = tex;
  write(cards[0]);
  let last = 0;
  // Something for the left hand to do while the right hand thinks of something.
  const left = [[43, 55], [50, 55], [48, 52], [43, 55], [45, 52], [50, 54], [43, 55], [50, 54]], tune = [[67, 71], [74], [72, 76], [71], [69, 72], [66], [67, 71, 74], [], [79], [78], [76, 72], [74, 71], [72], [69, 66], [67], [59, 62, 67]], notes = [];
  for (let b = 0; b < 44; b++) {
    const [a, d] = left[Math.floor(b / 2) % 8];
    notes.push([b, [b % 2 ? [d + 7, d + 12] : [a - (b % 4 ? 12 : 0)]].flat(), 0.5]);
    const m = tune[b % 16];
    m.forEach((n, i) => notes.push([b + (i ? 0.5 + (i - 1) * 0.25 : 0), [n + 12], 0.9]));
    if (b % 8 === 7) notes.push([b + 0.66, [81], 0.5], [b + 0.83, [80], 0.5]);
  }
  const play = o.player(notes, 148, (n, v) => o.sound.key?.(n, 0.06 * v, 0.25, 0, true));
  return {
    secs: 27, back: 1.2, both: true, haste: 1.55, compile: [],
    each(dt, t, k, back) {
      FILM.old.value = back === undefined ? smooth(0, 0.12, t) : 1 - smooth(0.2, 1.1, back);
      let up = 0;
      AT.forEach(([a, l], i) => {
        if (t < a || t > a + l) return;
        up = 1;
        if (last !== i) write(cards[(last = i)]);
      });
      FILM.carded.value = back === undefined ? up : 0;
      if (back === undefined) play(t);
      void k;
      void dt;
    },
    end() {
      FILM.old.value = FILM.carded.value = 0;
      FILM.card.value = null;
      tex.dispose();
    },
  };
}

/** Big slow ones. It settles on whatever's facing up. */
function snow(o) {
  const n = few(o, 1200, 4200, 7000), G = o.game, r = rng(21), g = new T.InstancedBufferGeometry(), b = new T.PlaneGeometry(1, 1), at = new Float32Array(n * 4);
  g.index = b.index;
  g.attributes.position = b.attributes.position;
  g.attributes.uv = b.attributes.uv;
  for (let i = 0; i < n; i++) at.set([r(), r(), r(), r()], i * 4);
  g.setAttribute('aAt', new T.InstancedBufferAttribute(at, 4));
  g.instanceCount = n;
  const u = { uTime: AIR.uTime, uLamps: AIR.uLamps, uK: { value: 0 }, uGrunge: { value: TEX.grunge }, uFall: { value: 0 } };
  const m = new T.Mesh(g, new T.ShaderMaterial({
    glslVersion: T.GLSL3, transparent: true, depthWrite: false, uniforms: u,
    vertexShader: `attribute vec4 aAt; varying vec2 vUv; varying vec4 vHow; varying vec3 vP; uniform float uTime, uK, uFall;
      void main() { vUv = uv; vHow = aAt; vec3 box = vec3(22., 12., 22.); float big = .5 + aAt.w * .9; vec3 p = aAt.xyz * box; p.y -= uFall * (.55 + .5 * aAt.w); p += vec3(sin(uTime * (.5 + aAt.x) + aAt.z * 40.), 0., cos(uTime * (.4 + aAt.z) + aAt.x * 40.)) * .45;
        vec3 c = cameraPosition + vec3(0., 2.4, 0.); p = mod(p - c, box) - box * .5 + c; vP = p; float d = distance(p, cameraPosition), born = step(aAt.y * .7 + aAt.x * .3, uK * 1.02), size = .064 * big * born * (1. - smoothstep(8., 11., d)) * smoothstep(.35, .9, d);
        float a = uTime * (aAt.x - .5) * 1.6 + aAt.y * 6.28; mat2 t = mat2(cos(a), sin(a), -sin(a), cos(a)); vec2 q = t * (position.xy * vec2(1., .55 + .45 * abs(sin(uTime * .8 * (1. + aAt.z) + aAt.w * 9.)))) * size;
        vec4 w = viewMatrix * vec4(p, 1.); w.xy += q; gl_Position = projectionMatrix * w; }`,
    fragmentShader: `precision highp float; out vec4 col; varying vec2 vUv; varying vec4 vHow; varying vec3 vP; uniform sampler2D uGrunge; uniform float uLamps;
      void main() { vec2 p = vUv * 2. - 1.; float r = length(p), a0 = atan(p.y, p.x), n = texture(uGrunge, vUv * .09 + vHow.xy).b, m = texture(uGrunge, vUv * .23 + vHow.zw).a, arm = .5 + .5 * cos(a0 * 6.);
        float a = smoothstep(.98, .35, r * (1.10 + .38 * (1. - arm) * smoothstep(.1, .7, r)) + (n - .5) * 1.1 + (m - .5) * .6), px = fwidth(vUv.x); a = mix(a, smoothstep(1., .3, r) * .62, smoothstep(.10, .35, px)); if (a < .02) discard;
        float th = atan(vP.x, vP.z), warm = exp(-max(vP.y - 2., 0.) * .12); vec3 light = vec3(.50, .55, .63) + vec3(.80, .56, .34) * uLamps * warm; col = vec4(light * (.8 + .4 * m), a * .92); }`,
  }));
  m.frustumCulled = false;
  m.renderOrder = 9;
  o.hall.add(m);
  // Something with a key in the back of it.
  const tune = [[0, 81], [1, 78], [2, 74], [3, 79], [4.5, 78], [5, 76], [6, 78], [7, 74], [8, 69], [9, 71], [11, 73], [12, 74], [13, 78], [14, 81], [15, 83], [16.5, 81], [17, 79], [18, 78], [19, 76], [20, 73], [21, 74], [24, 86], [25, 83], [26, 81], [27, 79], [28.5, 78], [29, 76], [30, 78], [31, 81], [32, 74], [33, 76], [35, 73], [36, 74]].map(([a, b2]) => [a, [b2 + 12], 1]);
  const low = [50, 47, 43, 45, 50, 55, 57, 50, 50, 47, 45, 45, 38].flatMap((b2, i) => [[i * 3, [b2 + 12], 0.6], [i * 3 + 1, [b2 + 19], 0.35], [i * 3 + 2, [b2 + 24], 0.35]]);
  let settled = 0;
  const play = o.player([...tune, ...low], 104, (n2, v, slow) => o.sound.comb?.(n2, 0.055 * v * slow));
  return {
    secs: 28, back: 3, both: true, compile: [[m, G.scene, G.camera]],
    each(dt, t, k, back) {
      u.uFall.value += dt * (back === undefined ? 1.15 : -3.4);
      u.uK.value = back === undefined ? smooth(0, 5, t) : 1 - smooth(0.4, 2.8, back);
      if (back === undefined) settled = smooth(3, 25, t);
      AIR.uSnowed.value = settled * (back === undefined ? 1 : 1 - smooth(0, 2.6, back));
      if (back === undefined) play(t * (1 - 0.10 * smooth(18, 26, t)));
      void k;
    },
    end() {
      AIR.uSnowed.value = 0;
      drop(m);
    },
  };
}

/** One each. It's only the one chord, but it's a very good one. */
function chord(o) {
  const G = o.game, th = place('odds').th, who = ['dotterel', 'smew', 'wheatear', 'dunnock', 'ruff', 'whinchat', 'twite', 'knot', 'pipit', 'siskin'].filter((id) => G.crew[id]?.g.visible && !G.crew[id].free), kept = who.map((id) => {
    const p = G.crew[id];
    return { p, at: p.g.position.clone(), yaw: p.yaw, turns: p.turns, gaze: p.gaze, walk: p.walk, blob: p.blob?.visible, hat: p.hatWant };
  });
  const spots = who.map((_, i) => {
    // Two rows, tall at the back, facing in.
    const back = i % 2, n = Math.ceil(who.length / 2), a = ((Math.floor(i / 2) + (back ? 0.5 : 0)) / Math.max(1, n - 0.5) - 0.5) * 7.4;
    return [a - 1.3, -6.6 - back * 1.05 + a * a * 0.045];
  });
  let stage = 0, voice = null;
  const lead = V(...((q) => [q[0], 2.3, q[1]])(out(th, 0, 1)));
  const put = () => who.forEach((id, i) => {
    const p = G.crew[id], [x, z] = out(th, ...spots[i]), eye = G.camera.position;
    p.walk = null;
    p.turns = false;
    p.stand(x, 0, z, th + Math.atan2(-spots[i][0] * 0.5, 7));
    kept[i].put = p.g.position.clone();
    p.gaze = null;
    p.with = lead;
    void eye;
  });
  return {
    secs: 15, back: 0.6, compile: [], dim: true,
    each(dt, t, k, back) {
      const once = (i, when, fn) => {
        if (stage >= i || t < when || back !== undefined) return;
        stage = i;
        fn();
      };
      once(1, 0, put);
      once(2, 1.4, () => o.sound.tone({ f: 587.33, d: 0.9, g: 0.05, type: 'triangle', wet: 0.6 })); // somebody gives them the note
      once(3, 3.0, () => {
        voice = o.sound.choir?.([38, 50, 57, 62, 66, 69, 74, 76], 5.6, 0.13);
        who.forEach((id) => G.crew[id].says('aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', 5.6));
      });
      const sing = t > 3 && t < 8.6;
      for (const id of who) {
        const p = G.crew[id];
        p.talk = sing ? 1 : 0;
        if (t < 9.6) p.with = lead;
      }
      AIR.uLamps.value = 1 + 0.55 * smooth(3, 6.5, t) * (1 - smooth(8.4, 8.9, t));
      // And then nobody knows where to look.
      once(4, 9.9, () => who.forEach((id, i) => {
        const p = G.crew[id], a = p.yaw + [1.0, -1.1, 0.5, -0.4, 1.2][i % 5];
        p.with = p.g.position.clone().add(V(Math.sin(a) * 2, i % 3 === 1 ? 3.6 : 0.1, Math.cos(a) * 2));
      }));
      once(5, 10.6, () => {
        o.sound.puff({ f: 520, to: 260, q: 1.4, a: 0.01, d: 0.13, g: 0.12, wet: 0.5, pan: 0.3 });
        o.sound.puff({ f: 480, to: 240, q: 1.4, a: 0.01, d: 0.16, g: 0.10, wet: 0.5, pan: 0.3, at: 0.26 });
      });
      once(6, 11.6, () => o.remark('dunnock', 'Right. Well. Those plates won’t shift themselves.'));
      void k;
      void back;
      void dt;
    },
    end() {
      voice?.stop();
      AIR.uLamps.value = 1;
      for (const q of kept) {
        q.p.talk = 0;
        q.p.with = null;
        // Unless they've been called away since, in which case that's where they are. They can still look round.
        if (q.put && !q.p.walk) q.p.turns = q.turns;
        if (!q.put || q.p.free || q.p.walk || q.p.g.position.distanceTo(q.put) > 0.3) continue;
        q.p.stand(q.at.x, q.at.y, q.at.z, q.yaw);
        Object.assign(q.p, { turns: q.turns, gaze: q.gaze, walk: q.walk, hatWant: q.hat });
      }
    },
  };
}

/** One in every socket. */
function moons(o) {
  const G = o.game, n = bulbs.length, r = rng(6), g = new T.SphereGeometry(1, 26, 18), how = new Float32Array(n * 2), u = { uTime: AIR.uTime, uDim: { value: 1 } };
  const list = bulbs.map((p, i) => {
    how.set([r() * 90, 0.8 + r() * 0.5], i * 2);
    return { p, size: 0.23 + r() * 0.10, a: r() * TAU, w: (r() - 0.5) * 0.35, th: toPolar(p.x, p.z)[0], up: r() * TAU };
  });
  g.setAttribute('aHow', new T.InstancedBufferAttribute(how, 2));
  const m = many(g, new T.ShaderMaterial({
    glslVersion: T.GLSL3, uniforms: u,
    vertexShader: 'attribute vec2 aHow; varying vec3 vD; varying vec3 vN; varying vec3 vV; varying vec2 vHow; void main() { vD = position; vHow = aHow; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.); vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `precision highp float; precision highp int; out vec4 col; varying vec3 vD; varying vec3 vN; varying vec3 vV; varying vec2 vHow; uniform float uDim; ${NOISE}
      vec2 dish(vec3 p) { ivec3 b = ivec3(floor(p)); vec3 f = fract(p); vec2 best = vec2(9., 0.); for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { ivec3 o = ivec3(x, y, z); vec3 h = hash33(b + o); float d = length(vec3(o) + h - f) / (.18 + .30 * h.x * h.x); if (d < best.x) best = vec2(d, h.y); } return best; }
      void main() { vec3 d = normalize(vD), s = d + vHow.x; float px = length(fwidth(d)), seas = smoothstep(.02, .30, fbm(s * 1.7, 4)), fine = fbm(s * 9., 3); vec2 a = dish(s * 3.1), b = dish(s * 8.3); float keep = smoothstep(.25, .05, px);
        float c = mix(.86, .42, seas) + fine * .22 + ((smoothstep(.75, 1., a.x) - smoothstep(1., 1.35, a.x)) * .30 - (1. - smoothstep(.55, .95, a.x)) * .10) + ((smoothstep(.7, 1., b.x) - smoothstep(1., 1.4, b.x)) * .22 - (1. - smoothstep(.5, .95, b.x)) * .10) * keep; c += smoothstep(1.2, .0, a.x) * step(.86, a.y) * .35;
        float f = max(dot(normalize(vN), normalize(vV)), 0.); col = vec4(vec3(1., .97, .90) * max(c, .05) * mix(.72, 1.06, pow(f, .5)) * 1.12 * uDim, 1.); }`,
  }), n, false);
  o.hall.add(m);
  let th = along(o);
  const cold = new T.Color(0.70, 0.82, 1.0), keep = G.lights.map(() => null);
  void keep;
  return {
    secs: 25, back: 2.2, both: true, compile: [[m, G.scene, G.camera]],
    each(dt, t, k, back) {
      const wave = back === undefined ? t * 26 : 200 - back * 130;
      list.forEach((b, i) => {
        const s = smooth(0, 6, wave - Math.abs(b.th - th) * RI), pop = s < 1 && back === undefined ? s * (1 + 0.5 * Math.sin(s * Math.PI)) : s;
        m.setMatrixAt(i, pop < 0.01 ? GONE : M.compose(P.copy(b.p).setY(b.p.y + Math.sin(t * 0.8 + b.up) * 0.035 * s), Q.setFromEuler(E.set(0.3, b.a + t * b.w, 0.2)), S.setScalar(b.size * pop)));
      });
      m.instanceMatrix.needsUpdate = true;
      const all = smooth(0, 1, back === undefined ? t / 3 : 1 - back / 1.6);
      AIR.uLamps.value = 1 - 0.62 * all;
      // The real lamps go the colour that moonlight is.
      for (const s of G.lights) if (s.lamp) {
        s.l.color.copy(s.lamp.c).lerp(cold, all);
        s.l.intensity *= 1 + 0.9 * all;
      }
      if (G.bulb && G.spotOn) {
        G.bulb.color.copy(G.spotOn.c).lerp(cold, all);
        G.bulb.intensity *= 1 + 0.9 * all;
      }
      void k;
      void dt;
    },
    end() {
      drop(m);
      AIR.uLamps.value = 1;
      for (const s of G.lights) if (s.lamp) s.l.color.copy(s.lamp.c);
      if (G.bulb && G.spotOn) G.bulb.color.copy(G.spotOn.c);
    },
  };
}

// ---------------------------------------------------------------- buses

function busKit(o) {
  const k = new Kit(), RED = 0x8c1410, W = 1.24, L = 4.55, red = { rough: 0.16, skin: SKIN.smooth }, cream = 0xe3d8ba, round = (w, l, c = 0.32) => outline([[-w + c, -l, 0], [w - c, -l, 0], [w, -l + c, 0], [w, l - c * 1.2, 0], [w - c * 1.2, l, 0], [-w + c * 1.2, l, 0], [-w, l - c * 1.2, 0], [-w, -l + c, 0]], 4);
  const plan = round(W, L), tight = round(W - 0.03, L - 0.03);
  const shell = (y, h, hue, extra = {}) => k.add(slab(plan, h, { wall: 0.05, bevel: 0.012 }), 0, y, 0, hue, { ...red, ...extra });
  k.add(slab(plan, 0.12, { bevel: 0.03 }), 0, 0.34, 0, 0x151515, { rough: 0.6 });
  shell(0.44, 0.86, RED);
  shell(1.92, 0.10, RED);
  shell(2.02, 0.42, cream);
  shell(2.44, 0.34, RED);
  shell(3.46, 0.18, RED);
  k.add(slab(tight, 0.05, { bevel: 0.01 }), 0, 0.72, 0, 0x4a3a2a, { rough: 0.8 }).add(slab(tight, 0.06, { bevel: 0.01 }), 0, 2.30, 0, 0xcfc6ae, { rough: 0.7 });
  // The roof goes in a bit as it goes up.
  for (let i = 0; i < 5; i++) k.add(slab(round(W - 0.02 - i * i * 0.026, L - 0.02 - i * i * 0.030, 0.34), 0.065, { bevel: 0.030 }), 0, 3.63 + i * 0.052, 0, RED, red);
  // Windows: seven a side, both floors, with the pillars between.
  for (const [y, h] of [[1.30, 0.62], [2.78, 0.68]]) {
    for (const s of [-1, 1]) for (let i = 0; i <= 7; i++) k.box(0.05, h, 0.085, s * (W - 0.028), y, -3.75 + i * 1.07, RED, { ...red, bevel: 0.01 });
    for (const s of [-1, 1]) for (const z of [-1, 1]) k.box(0.09, h, 0.09, s * (W - 0.24), y, z * (L - 0.075), RED, { ...red, bevel: 0.02 });
    k.box(0.07, h, 0.06, 0, y, L - 0.03, RED, { ...red, bevel: 0.01 });
    k.add(slab(tight, h, { wall: 0.006, bevel: 0.001 }), 0, y, 0, 0xcfe0dc, { mat: 'glass', rough: 0.03 });
    // Seats, poles, and lamps down the ceiling.
    const f = y < 2 ? 0.77 : 2.36;
    for (let i = 0; i < 7; i++) for (const s of [-1, 1]) {
      const z = -3.1 + i * 0.98;
      k.box(0.86, 0.13, 0.40, s * 0.70, f + 0.36, z, 0x5a1a1a, { rough: 0.9, bevel: 0.04 }).box(0.86, 0.52, 0.10, s * 0.70, f + 0.44, z - 0.20, 0x24443a, { rough: 0.9, bevel: 0.04 }).cyl(0.014, 0.9, s * 0.70, f + 0.95, z - 0.20, 0xb9b9b0, { lie: 'x', metal: 0.9, rough: 0.2, seg: 8 });
      k.ball(0.055, s * 0.36, y + h + 0.05, z + 0.4, 0xffd9a0, { glow: 3.6, seg: 10, s: [1, 0.6, 1] });
    }
    k.cyl(0.018, 1.5, 0.26, f, -3.9, 0xd8b04a, { metal: 0.9, rough: 0.2, seg: 8 });
  }
  // The face of it.
  k.box(1.5, 0.36, 0.03, 0, 2.07, L + 0.005, 0x101010, { rough: 0.3, bevel: 0.006 }).panel(1.42, 0.30, 0, 2.25, L + 0.024, 0xffffff, { mat: 'blind', glow: 0.9, rough: 0.4 });
  k.box(0.72, 0.62, 0.05, 0, 0.62, L + 0.005, 0x202020, { metal: 0.7, rough: 0.3, bevel: 0.03 });
  for (let i = 0; i < 9; i++) k.box(0.014, 0.52, 0.02, -0.28 + i * 0.07, 0.67, L + 0.035, 0xc9c9c4, { metal: 0.95, rough: 0.15, bevel: 0.003 });
  for (const s of [-1, 1]) {
    k.cyl(0.155, 0.08, s * 0.82, 0.86, L - 0.01, 0xc9c9c4, { lie: 'z', metal: 0.95, rough: 0.12, seg: 24 }).cyl(0.13, 0.02, s * 0.82, 0.86, L + 0.035, 0xfff0d0, { lie: 'z', glow: 9, seg: 24 });
    k.cyl(0.05, 0.04, s * 1.0, 1.12, L - 0.09, 0xff9a30, { lie: 'z', glow: 1.2, seg: 14 });
    k.box(0.18, 0.10, 0.03, s * 0.92, 0.80, -L - 0.005, 0xb01008, { glow: 1.8, bevel: 0.01 });
    for (const z of [-2.75, 2.75]) {
      k.cyl(0.50, 0.28, s * 1.04, 0.50, z, 0x0e0e0f, { lie: 'x', rough: 0.85, seg: 36, skin: SKIN.rubber }).cyl(0.29, 0.30, s * 1.05, 0.50, z, RED, { lie: 'x', rough: 0.3, seg: 28 }).cyl(0.10, 0.34, s * 1.06, 0.50, z, 0xc9c9c4, { lie: 'x', metal: 0.9, rough: 0.2, seg: 18 });
      k.ring(0.56, 0.05, s * (W - 0.012), 0.52, z, 0x0b0b0b, { ry: Math.PI / 2, arc: Math.PI, rough: 0.6, seg: 28 }).cyl(0.555, 0.014, s * (W + 0.001), 0.52, z, 0x0b0b0b, { lie: 'x', rough: 0.9, seg: 36 });
    }
    k.panel(5.2, 0.38, s * (W + 0.006), 2.23, 0.3, 0xffffff, { mat: 'blind', ry: s * Math.PI / 2, rough: 0.4 });
    k.box(0.012, 0.035, 8.3, s * (W + 0.006), 0.98, 0, 0xc9a24a, { metal: 0.6, rough: 0.3, bevel: 0.004 });
  }
  k.box(2.2, 0.14, 0.10, 0, 0.42, L + 0.03, 0xc9c9c4, { metal: 0.9, rough: 0.2, bevel: 0.03 });
  void o;
  return k;
}

/** Nothing for ages. */
function buses(o) {
  const G = o.game, k = busKit(o), c = document.createElement('canvas');
  c.width = 512;
  c.height = 160;
  const q = c.getContext('2d');
  q.fillStyle = '#0c0c0c';
  q.fillRect(0, 0, 512, 108);
  q.fillStyle = '#f4ecd2';
  q.textBaseline = 'middle';
  q.font = '88px "Hammersmith One", sans-serif';
  q.fillText('42', 14, 58);
  q.font = '46px "Hammersmith One", sans-serif';
  q.fillText('NOT THIS ONE', 142, 58, 356);
  // And along the side.
  q.fillStyle = '#14463a';
  q.fillRect(0, 108, 512, 52);
  q.fillStyle = '#e8d9a8';
  q.font = '30px "Hammersmith One", sans-serif';
  q.fillText('HAVE YOU TRIED WAITING?', 16, 136, 480);
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  const mats = { plain: plain(), glass: plain({ transparent: true, opacity: 0.22, depthWrite: false }), blind: new T.MeshStandardMaterial({ map: tex, emissive: 0xffe2b0, emissiveMap: tex, emissiveIntensity: 0.55, roughness: 0.4 }) };
  // Three panels and one picture: where it's going along the top of it, and the advertisement underneath.
  const blind = k.geometry('blind');
  blind.setAttribute('uv', new T.Float32BufferAttribute([[1, 0.325], [0.322, 0.003], [0.322, 0.003]].flatMap(([a, b]) => [0, a, 1, a, 0, b, 1, b]), 2));
  const all = [], g = new T.Group();
  for (const id of ['plain', 'glass', 'blind']) {
    const m = many(id === 'blind' ? blind : k.geometry(id), mats[id], 3, id !== 'glass');
    if (id === 'glass') m.renderOrder = 5;
    all.push(m);
    g.add(m);
  }
  G.hall.add(g);
  const lamp = new T.PointLight(0xffc98c, 0, 16, 1.8);
  void lamp;
  let th = null, rung = 0;
  return {
    secs: 25, back: 1.5, compile: [[g, G.scene, G.camera]],
    each(dt, t, k2, back) {
      if (th === null) {
        if (t < 0.2) return;
        th = clamp(along(o), -33 * DEG, 24.5 * DEG);
      }
      for (let i = 0; i < 3; i++) {
        // Nose to tail, and none of them's stopping.
        const s = -92 + t * 8.2 - i * 11.4 - Math.sin(t * 0.5 + i) * 0.5, a = th + s / (RI - 7.2), sink = s > 70 ? (s - 70) ** 2 * 0.03 : 0, [x, , z] = polar(a, RI - 7.2), y = -1.75 + Math.sin(t * 0.8 + i * 1.7) * 0.10 - sink;
        M.compose(P.set(x, y, z), Q.setFromEuler(E.set(Math.sin(t * 0.9 + i) * 0.008, a + Math.PI / 2, Math.sin(t * 1.1 + i * 2) * 0.012, 'YXZ')), S.setScalar(1));
        for (const m of all) m.setMatrixAt(i, M);
        if (rung === i && s > -9 && back === undefined) {
          rung++;
          for (const w of [0, 0.22]) o.sound.tone({ f: 1480 + i * 60, d: 0.5, g: 0.05, at: w, wet: 0.5 });
          o.sound.puff({ from: o.sound.brown, type: 'lowpass', f: 160, to: 420, a: 0.9, d: 2.0, g: 0.9, wet: 0.4, pan: 0 });
        }
      }
      for (const m of all) m.instanceMatrix.needsUpdate = true;
      if (back !== undefined) g.visible = back < 0.05;
      void k2;
      void dt;
    },
    end() {
      drop(g);
      tex.dispose();
    },
  };
}

export const MAKE = { duck, orange: globe('orange'), wool: globe('wool'), snooker: globe('snooker'), ducks, cups, piano: falling, umbrellas, film, snow, chord, moons, buses };
void KEY;
void U;
void C;
void lit;
void near;
