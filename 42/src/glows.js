// Everything in the later years that shines or moves by itself: the sun when it's one long streak, the far side of
// town, fire, smoke, and the yard they build for themselves.
import * as T from '../vendor/three.js';
import { AIR, NOISE } from './glsl.js';
import { rng } from './gfx.js';
import { Kit } from './kit.js';
import { LIGHT } from './planet.js';

const TILT = 14 * Math.PI / 180;

/** The sun, seen all day at once, for as many days as it takes. Nothing in it flickers: that's the point of it. */
export class Streak {
  constructor() {
    this.u = { uAxis: { value: new T.Vector3(0, 1, 0) }, uUp: { value: new T.Vector3(0, 1, 0) }, uK: { value: 0 }, uSlide: { value: 0 } };
    this.g = new T.Mesh(new T.SphereGeometry(1, 48, 32), new T.ShaderMaterial({
      glslVersion: T.GLSL3, side: T.BackSide, transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: this.u,
      vertexShader: 'varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = vec4(p.xy, p.w * .99999, p.w); }',
      fragmentShader: `precision highp float; precision highp int; out vec4 col; varying vec3 vD; uniform vec3 uAxis, uUp; uniform float uK, uSlide; ${NOISE}
        void main() {
          vec3 d = normalize(vD); float s = dot(d, uAxis), off = asin(clamp(s, -1., 1.)) - ${TILT.toFixed(4)}, el = dot(d, uUp), low = smoothstep(-.03, .10, el);
          // Where along its path, so that the streaks can slide along it.
          vec3 a = normalize(cross(uAxis, vec3(.31, .2, .93))), b = cross(uAxis, a); float th = atan(dot(d, a), dot(d, b));
          float thin = .5 + .5 * gn(vec3(off * 60., th * .7 + uSlide * .4, 3.)), wide = .5 + .5 * gn(vec3(off * 16., th * .5 + uSlide * .25, 8.));
          vec3 c = vec3(1., .86, .62) * exp(-off * off * 1500.) * 5.5 + vec3(1., .72, .40) * exp(-abs(off) * 15.) * (.34 + .28 * thin) + vec3(.75, .62, .48) * exp(-off * off * 5.) * .16 * wide;
          // Every cloud there's been, combed out.
          float comb = smoothstep(.40, .80, .5 + .5 * gn(vec3(s * 23., th * .35 - uSlide * .5, 21.)) * (1. + .5 * gn(vec3(s * 71., th * .6 - uSlide * .8, 5.))));
          c += vec3(.62, .66, .70) * comb * .16 * smoothstep(.0, .3, el);
          col = vec4(mix(c, c * vec3(1.2, .72, .42), smoothstep(.35, .0, el)) * low * uK, 1.);
        }`,
    }));
    this.g.frustumCulled = false;
    this.g.renderOrder = 50;
    this.g.visible = false;
  }

  set(k, axis, up, slide) {
    this.g.visible = k > 0.002;
    this.u.uK.value = k;
    this.u.uSlide.value = slide;
    this.u.uAxis.value.copy(axis);
    this.u.uUp.value.copy(up);
  }
}

// ---------------------------------------------------------------- the rest of town

/** Blocks and blocks of it, each one box with its windows worked out as it's drawn. `spots`: x, y, z, w, h, d, turn, kind. */
export function skyline(spots, light) {
  const n = spots.length, g = new T.InstancedBufferGeometry(), box = new T.BoxGeometry(1, 1, 1);
  box.translate(0, 0.5, 0);
  g.setIndex(box.index);
  for (const k of ['position', 'normal']) g.setAttribute(k, box.attributes[k]);
  const a = new Float32Array(n * 4), b = new Float32Array(n * 4);
  spots.forEach((s, i) => {
    a.set([s.x, s.y, s.z, s.turn], i * 4);
    b.set([s.w, s.h, s.d, s.kind], i * 4);
  });
  g.setAttribute('iA', new T.InstancedBufferAttribute(a, 4));
  g.setAttribute('iB', new T.InstancedBufferAttribute(b, 4));
  g.instanceCount = n;
  const u = { ...light, uLit: { value: 0 }, uGrow: { value: 1 }, uTall: { value: 1 }, uTime: AIR.uTime };
  const m = new T.Mesh(g, new T.ShaderMaterial({
    glslVersion: T.GLSL3, uniforms: u,
    vertexShader: `precision highp float; attribute vec4 iA, iB; uniform float uGrow; varying vec3 vN, vTurned, vNear, vSize; varying vec4 vHow; varying float vAway;
      void main() {
        float s = sin(iA.w), c = cos(iA.w), k = smoothstep(0., 1., uGrow * 1.7 - fract(iB.w * 7.31) * .7); vec3 p = position * iB.xyz; p.y *= k; mat3 t = mat3(c, 0., -s, 0., 1., 0., s, 0., c);
        vNear = position * iB.xyz; vN = normal; vSize = iB.xyz; vHow = vec4(iB.w, iA.xz, k); vec3 w = t * p + iA.xyz; w.y -= 1.5;
        vTurned = mat3(modelMatrix) * (t * normal); vec4 q = modelMatrix * vec4(w, 1.); vAway = distance(q.xyz, cameraPosition); gl_Position = projectionMatrix * viewMatrix * q; }`,
    fragmentShader: `precision highp float; out vec4 col; varying vec3 vN, vTurned, vNear, vSize; varying vec4 vHow; varying float vAway; uniform vec3 uSunHere, uSkyHere, uKeyDir, uMist; uniform float uLit, uTall;
      float h1(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
      void main() {
        if (vHow.w < .02) discard;
        float id = vHow.x; vec3 n = vN; bool roof = n.y > .5;
        vec2 q = abs(n.x) > .5 ? vec2(vNear.z + vSize.z * .5, vNear.y) : vec2(vNear.x + vSize.x * .5, vNear.y); q /= uTall;
        float wide = 2.6 + 1.2 * fract(id * 3.7), high = 3.1; vec2 cell = floor(q / vec2(wide, high)), f = fract(q / vec2(wide, high)), px = fwidth(q / vec2(wide, high));
        vec3 wall = mix(vec3(.36, .33, .27), mix(vec3(.24, .13, .09), vec3(.22, .25, .25), step(.6, fract(id * 5.1))), step(.34, fract(id * 9.7)));
        wall *= .72 + .4 * h1(vec3(floor(id * 991.), 3., 7.));
        vec2 e = smoothstep(vec2(.20) - px, vec2(.20) + px, f) * smoothstep(vec2(.80) + px, vec2(.80) - px, f); float win = roof ? 0. : e.x * e.y * step(high, vSize.y / uTall - q.y + 1.) * step(1., cell.y + .01);
        float far = smoothstep(.35, 1.1, max(px.x, px.y)); win = mix(win, roof ? 0. : .36, far);
        float r = h1(vec3(cell, floor(id * 733.) + n.x * 3. + n.z * 7.)), r2 = h1(vec3(cell.yx + 19., floor(id * 377.))), up_ = .10 + .34 * fract(id * 17.3) * step(.12, h1(vec3(cell.y, floor(id * 119.), 5.))), on = step(r, up_);
        on = mix(on, up_, far);
        vec3 sun = uSunHere * max(dot(normalize(vTurned), uKeyDir), 0.);
        vec3 c = wall * (sun + uSkyHere * (roof ? 1. : .62)); c = mix(c, uSkyHere * vec3(.16, .20, .24), win);
        vec3 lamp = r2 < .07 ? vec3(.55, .80, 1.) : r2 < .16 ? vec3(1., .36, .14) : vec3(1., .58, .24);
        c += lamp * win * on * uLit * (.30 + .9 * r2);
        // Street light, coming up from between them.
        c += wall * vec3(1., .60, .28) * uLit * .40 * exp(-vNear.y / (4. * uTall));
        if (roof && vSize.y > 34. * uTall) { vec2 b = vNear.xz; c += vec3(1., .08, .04) * smoothstep(.55, .2, length(b) / uTall) * uLit * 2.5; }
        col = vec4(mix(c, uMist, 1. - exp(-vAway * .00016)), 1.);
      }`,
  }));
  m.frustumCulled = false;
  m.userData.u = u;
  return m;
}

// ---------------------------------------------------------------- fire and smoke

/** A fire about a metre across at the bottom, drawn on three cards that turn to face you. */
export function fire() {
  const g = new T.PlaneGeometry(1.7, 2.3, 1, 1), u = { uTime: AIR.uTime, uK: { value: 1 }, uGain: { value: 1 } };
  g.translate(0, 1.02, 0);
  const m = new T.Mesh(g, new T.ShaderMaterial({
    glslVersion: T.GLSL3, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, uniforms: u,
    vertexShader: `varying vec2 vQ; void main() { vQ = vec2(position.x / .85, position.y / 2.17); vec3 c = (modelMatrix * vec4(0., 0., 0., 1.)).xyz, up = normalize(mat3(modelMatrix) * vec3(0., 1., 0.)), f = normalize(cameraPosition - c), r = normalize(cross(up, f)); float s = length(mat3(modelMatrix) * vec3(1., 0., 0.));
      vec4 w = vec4(c + (r * position.x + up * position.y) * s, 1.); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `precision highp float; precision highp int; out vec4 col; varying vec2 vQ; uniform float uTime, uK, uGain; ${NOISE}
      void main() {
        float y = clamp(vQ.y, 0., 1.), t = uTime; vec3 p = vec3(vQ.x * 1.7, y * 2.1 - t * 1.45, t * .42); float w = gn(p * 1.3) * .5 + gn(p * 2.9 + 4.) * .28 + gn(p * 6.1 + 9.) * .13;
        float x = vQ.x + w * .55 * y, shape = (1. - y) * .74 + .05, body = smoothstep(shape, shape * .30, abs(x) + max(0., -w) * y * 1.2) * smoothstep(-.02, .10, vQ.y), lick = smoothstep(.12, .46, body * (1.12 - y * .92) + w * .38);
        vec3 hot = mix(vec3(1., .20, .03), vec3(1., .62, .18), smoothstep(.25, .85, lick * (1.15 - y))); hot = mix(hot, vec3(1., .88, .52), smoothstep(.75, 1.25, lick * (1.5 - y * 1.7)));
        float a = lick * uK * smoothstep(1., .72, y); vec3 c = hot * a * 1.15;
        // Sparks, going up to have a look.
        vec2 q = vec2(vQ.x * 7. + gn(vec3(y * 5., t * .7, 2.)) * .9, y * 9. - t * 2.3); vec2 i = floor(q), f = fract(q) - .5; float h = fract(sin(dot(i, vec2(12.99, 78.2))) * 43758.5); f -= (vec2(h, fract(h * 17.3)) - .5) * .6;
        c += vec3(1., .5, .14) * step(.86, h) * smoothstep(.09, .02, length(f * vec2(1., .8))) * smoothstep(1., .5, y) * smoothstep(1.1, .3, abs(vQ.x) + y * .4) * 1.6 * uK;
        col = vec4(c * uGain, a * .55); }`,
  }));
  m.frustumCulled = false;
  m.renderOrder = 6;
  m.userData.u = u;
  return m;
}

/** Smoke from however many chimneys: `at` is where they are, and how big. Four puffs in a row up each. */
export function smoke(at, light) {
  const each = 9, g = new T.InstancedBufferGeometry(), q = new T.PlaneGeometry(1, 1);
  g.setIndex(q.index);
  g.setAttribute('position', q.attributes.position);
  const a = new Float32Array(at.length * each * 4), b = new Float32Array(at.length * each * 2);
  at.forEach((p, i) => {
    for (let j = 0; j < each; j++) {
      a.set([p.x, p.y, p.z, p.s], (i * each + j) * 4);
      b.set([(j + 0.5) / each, (i * 0.618) % 1], (i * each + j) * 2);
    }
  });
  g.setAttribute('iA', new T.InstancedBufferAttribute(a, 4));
  g.setAttribute('iB', new T.InstancedBufferAttribute(b, 2));
  g.instanceCount = at.length * each;
  const m = new T.Mesh(g, new T.ShaderMaterial({
    glslVersion: T.GLSL3, transparent: true, depthWrite: false, uniforms: { ...light, uTime: AIR.uTime, uK: { value: 1 } },
    vertexShader: `attribute vec4 iA; attribute vec2 iB; uniform float uTime; varying vec2 vQ; varying float vA, vI; varying vec3 vUp;
      void main() {
        float t = fract(iB.x + uTime * .055 + iB.y), s = iA.w; vec3 p = iA.xyz + vec3(t * t * 2.6 + sin(uTime * .5 + iB.y * 40. + t * 4.) * .22 * t, t * 4.6, t * .7 + cos(uTime * .37 + iB.y * 20. + t * 5.) * .2 * t) * s;
        vec4 v = viewMatrix * modelMatrix * vec4(p, 1.); float a = iB.y * 40. + iB.x * 21. + t * 1.4, c = cos(a), n = sin(a); vec2 e = position.xy; vQ = e * 2.; vI = iB.x * 9. + iB.y * 31.; vA = smoothstep(0., .08, t) * pow(1. - t, 1.7); vUp = vec3(n, c, 0.);
        v.xy += vec2(e.x * c - e.y * n, e.x * n + e.y * c) * (.42 + t * 2.0) * s; gl_Position = projectionMatrix * v; }`,
    fragmentShader: `precision highp float; precision highp int; out vec4 col; varying vec2 vQ; varying float vA, vI; varying vec3 vUp; uniform vec3 uSunHere, uSkyHere; uniform float uK; ${NOISE}
      void main() { float r = length(vQ), n = gn(vec3(vQ * 1.7, vI)) * .5 + gn(vec3(vQ * 4.1, vI + 5.)) * .25, a = smoothstep(1., .15, r + n * .55) * vA * uK * .34; if (a < .003) discard;
        col = vec4((uSunHere * .30 + uSkyHere * .9) * vec3(.62, .61, .60), a); }`,
  }));
  m.frustumCulled = false;
  m.renderOrder = 7;
  return m;
}

// ---------------------------------------------------------------- the yard they build for themselves

/** An open frame, a good deal too big for what's in it, and what's in it. In the yard's measure: about five hundred kilometres. */
export function slipOne() {
  const g = new T.Group(), k = new Kit(), r = rng(77), w = 7, h = 7, L = 24, o = { metal: 0.3, seg: 4, square: true }, lamps = [];
  const steel = 0x9c9a90, red = 0x9a4a34;
  // Four long beams, hoops, and enough cross-bracing for somebody to have lost count.
  for (const y of [-h, h]) for (const z of [-w, w]) k.bar([-L / 2, y / 2, z / 2], [L / 2, y / 2, z / 2], 0.30, red, o);
  for (let i = 0; i <= 8; i++) {
    const x = -L / 2 + i * L / 8;
    for (const s of [-1, 1]) {
      k.bar([x, -h / 2, s * w / 2], [x, h / 2, s * w / 2], 0.20, steel, o);
      k.bar([x, s * h / 2, -w / 2], [x, s * h / 2, w / 2], 0.20, steel, o);
      if (i < 8) {
        k.bar([x, (i % 2 ? -h : h) / 2, s * w / 2], [x + L / 8, (i % 2 ? h : -h) / 2, s * w / 2], 0.11, steel, o);
        k.bar([x, s * h / 2, (i % 2 ? -w : w) / 2], [x + L / 8, s * h / 2, (i % 2 ? w : -w) / 2], 0.11, steel, o);
      }
      for (const y of [-h / 2, h / 2]) lamps.push([x, y, s * w / 2, r() < 0.2 ? 1 : 0]);
    }
  }
  // Workshops along the bottom, a crane, and one hut on the outside that wasn't on the plans.
  for (let i = 0; i < 12; i++) k.box(0.7 + r() * 0.9, 0.5 + r() * 0.9, 1 + r() * 1.6, -L / 2 + 1.2 + i * 1.95, -h / 2 + 0.1, (r() - 0.5) * 3.8, [0x7f9488, 0xb09a66, 0x8d8a7e][i % 3]);
  k.bar([4, h / 2 + 0.2, -w / 2], [4, h / 2 + 0.2, w / 2], 0.32, 0xc49329, o);
  k.bar([4, h / 2, 0.8], [4, 2.7, 0.8], 0.03, steel, o);
  k.box(0.9, 0.7, 0.8, 7, h / 2 + 0.1, 1.2, 0xc49329);
  const mat = (glow = 0) => new T.ShaderMaterial({
    glslVersion: T.GLSL3, uniforms: { uKeyDir: LIGHT.uKeyDir, uKey: LIGHT.uKey, uShade: { value: 1 }, uTime: AIR.uTime }, side: T.DoubleSide,
    vertexShader: 'attribute vec3 color; varying vec3 vC, vN, vP; void main() { vC = color; vP = position; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `precision highp float; precision highp int; out vec4 col; varying vec3 vC, vN, vP; uniform vec3 uKeyDir, uKey; uniform float uShade, uTime; ${NOISE}
      void main() { vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n; float sun = max(dot(n, uKeyDir), 0.); vec3 c;
        ${glow ? `// Half a world: ribs and heat where there isn't any yet, and a first go at a sea where there is.
        vec3 d = normalize(vP); float a = atan(d.z, d.x), have = smoothstep(-.35, -.30, d.y - .55 * sin(floor(a * 5.) * 12.9) * .5 - .25 * cos(a)), land = smoothstep(.02, .10, fbm(d * 2.4 + 3., 5)), rib = step(.90, abs(fract(a * 3.8197) * 2. - 1.)) + step(.90, abs(fract(d.y * 5.) * 2. - 1.));
        vec3 done = mix(vec3(.03, .10, .17), mix(vec3(.10, .15, .05), vec3(.30, .24, .15), smoothstep(-.1, .3, fbm(d * 7., 4))), land); done = mix(done, vec3(.8), smoothstep(.12, .30, fbm(d * 3.2 + vec3(uTime * .01, 0., 8.), 5)) * .8);
        c = done * uKey * sun * .30; vec3 bare = vec3(.28, .19, .13) * uKey * sun * .20 * step(.5, rib) + vec3(1., .30, .06) * (.30 + .45 * fbm(d * 5. + uTime * .06, 4)) * (1. - min(rib, 1.) * .8); c = mix(bare, c, have);
        c += vec3(1., .55, .2) * smoothstep(.04, .0, abs(have - .5)) * .6 * step(.01, have) * step(have, .99);` : 'c = vC * (uKey * sun * .30 + vec3(.030, .028, .026)); c += vC * vec3(1., .55, .22) * .05;'}
        col = vec4(c * uShade, 1.); }`,
  });
  const frame = new T.Mesh(k.geometry('plain'), mat());
  const ball = new T.Mesh(new T.SphereGeometry(2.55, 48, 32), mat(1));
  ball.geometry.setAttribute('color', new T.Float32BufferAttribute(new Float32Array(ball.geometry.attributes.position.count * 3).fill(1), 3));
  ball.position.set(-3.2, 0.2, 0);
  g.add(frame, ball);
  const pts = new T.BufferGeometry(), n = lamps.length + 90, at = new Float32Array(n * 3), tone = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const q = lamps[i] ?? [-L / 2 + r() * L, -h / 2 + r() * 1.1, (r() - 0.5) * 5, 0], c = q[3] ? [1, 0.12, 0.05] : r() < 0.2 ? [0.6, 0.85, 1] : [1, 0.62, 0.28];
    at.set(q.slice(0, 3), i * 3);
    tone.set(c.map((v) => v * (lamps[i] ? 1.3 : 0.6)), i * 3);
  }
  pts.setAttribute('position', new T.BufferAttribute(at, 3));
  pts.setAttribute('tone', new T.BufferAttribute(tone, 3));
  const u = { uPx: { value: 540 } };
  g.add(new T.Points(pts, new T.ShaderMaterial({
    glslVersion: T.GLSL3, transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: u,
    vertexShader: 'attribute vec3 tone; varying vec3 vC; uniform float uPx; void main() { vec4 v = modelViewMatrix * vec4(position, 1.); float s = .30 * uPx / -v.z; vC = tone * min(1., s * s / 9. + .25); gl_PointSize = clamp(s, 3., 26.); gl_Position = projectionMatrix * v; }',
    fragmentShader: 'precision highp float; out vec4 col; varying vec3 vC; void main() { float r = length(gl_PointCoord - .5) * 2.; col = vec4(vC * (exp(-r * r * 9.) * 2.6 + exp(-r * 4.) * .3) * smoothstep(1., .7, r), 1.); }',
  })));
  g.userData = { ball, u, shade: [frame.material.uniforms.uShade, ball.material.uniforms.uShade] };
  return g;
}
