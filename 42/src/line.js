// The line the car was meant to follow: a wire from the dock to the ground, a thousand kilometres of it, with
// lamps on and a hoop twelve kilometres across at every hundred. It's mostly there so you can tell how fast
// you're going.
import * as T from '../vendor/three.js';
import { PX } from './points.js';
import { RAD, add, dot, len, mul, unit } from './sphere.js';

export const HOOP = { every: 1e5, r: 6000, lamps: 36 };
/** Lamps: how far apart, how big, and how bright. */
const LAMPS = [[100, 0.22, 2.2], [2000, 2.6, 2.4], [25000, 26, 2.8]];
const EACH = 70, BITS = 72;

// Drawn before anything nearby and after everything far away, at whatever distance it happens to be.
const FLAT = 'vec4 flat_(vec3 v) { vec4 p = projectionMatrix * vec4(v, 1.); p.z = 0.; return p; }';

export class Line {
  constructor(scene) {
    this.g = new T.Group();
    this.g.visible = false;
    scene.add(this.g);
    this.k = 0;
    this.u = { uA: { value: new T.Vector3() }, uB: { value: new T.Vector3() }, uUp: { value: new T.Vector3() }, uPx: PX, uPale: { value: 0 }, uGrow: { value: 0 }, uLast: { value: 0 } };
    const add_ = (g, m, order) => {
      // Not marked transparent, or it'd be drawn last, over the top of the gallery.
      Object.assign(m, { depthTest: false, depthWrite: false, glslVersion: T.GLSL3 });
      if (m.blending !== T.AdditiveBlending) Object.assign(m, { blending: T.CustomBlending, blendSrc: T.SrcAlphaFactor, blendDst: T.OneMinusSrcAlphaFactor });
      const o = g.attributes.spot ? new T.Points(g, m) : new T.Mesh(g, m);
      o.frustumCulled = false;
      o.renderOrder = order;
      this.g.add(o);
      return o;
    };
    const colour = 'vec3 through(vec3 c) { return mix(c, vec3(.42, .60, .80), uPale * .62); }';

    // The wire: strips that get longer the further off they are.
    const p = [], idx = [];
    for (let i = 0; i <= BITS; i++) for (const s of [-1, 1]) p.push(i - BITS / 2, s, 0);
    for (let i = 0; i < BITS; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2);
    const wire = new T.BufferGeometry();
    wire.setIndex(idx);
    wire.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    this.wire = add_(wire, new T.ShaderMaterial({
      side: T.DoubleSide, uniforms: { ...this.u, uMid: { value: new T.Vector3() }, uWay: { value: new T.Vector3() }, uEnds: { value: new T.Vector2() } },
      vertexShader: `uniform vec3 uMid, uWay; uniform vec2 uEnds; uniform float uPx; varying float vA; ${FLAT}
        void main() {
          float k = position.x, t = clamp(sign(k) * (exp(abs(k) * .46) - 1.) * 2., uEnds.x, uEnds.y);
          vec3 v = (viewMatrix * vec4(uMid + uWay * t, 1.)).xyz, w = mat3(viewMatrix) * uWay; float d = max(-v.z, .1), r = max(.035, d / uPx * .55);
          vec2 side = normalize(vec2(-(w.y * v.z - w.z * v.y), w.x * v.z - w.z * v.x) + 1e-9); vA = clamp(.035 / r, .22, 1.) * smoothstep(9e5, 2e5, abs(t));
          v.xy += side * position.y * r; gl_Position = flat_(v);
        }`,
      fragmentShader: `precision highp float; out vec4 col; varying float vA; uniform float uPale; ${colour} void main() { col = vec4(through(vec3(.50, .47, .40)), vA * .8); }`,
    }), -9);

    // Hoops: a flat ribbon each, never thinner than a line.
    const N = 96, hp = [], hi = [];
    for (let i = 0; i <= N; i++) for (const s of [-1, 1]) hp.push(Math.cos(i / N * 6.28319), Math.sin(i / N * 6.28319), s);
    for (let i = 0; i < N; i++) hi.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2);
    const hoop = new T.InstancedBufferGeometry();
    hoop.setIndex(hi);
    hoop.setAttribute('position', new T.Float32BufferAttribute(hp, 3));
    this.at = new T.InstancedBufferAttribute(new Float32Array(16 * 4), 4);
    this.at.setUsage(T.DynamicDrawUsage);
    hoop.setAttribute('at', this.at);
    this.hoops = add_(hoop, new T.ShaderMaterial({
      side: T.DoubleSide, uniforms: { ...this.u, uE: { value: new T.Vector3() }, uN: { value: new T.Vector3() } },
      vertexShader: `attribute vec4 at; uniform vec3 uE, uN; uniform float uPx; varying float vA; varying float vS; varying float vT; ${FLAT}
        void main() {
          vec3 o = uE * position.x + uN * position.y; vec3 c = at.xyz + o * ${HOOP.r.toFixed(1)}; vec3 v = (viewMatrix * vec4(c, 1.)).xyz; float d = max(length(v), 1.), r = max(150., d / uPx * .8);
          vA = at.w * mix(.35, 1., clamp(150. / r * 1.6, 0., 1.)); vS = position.z; vT = atan(position.y, position.x);
          gl_Position = flat_((viewMatrix * vec4(c + o * position.z * r, 1.)).xyz);
        }`,
      fragmentShader: `precision highp float; out vec4 col; varying float vA; varying float vS; varying float vT; uniform float uPale; ${colour}
        void main() { float bar = step(.86, fract(vT * 28.65)); vec3 c = mix(vec3(.34, .075, .045), vec3(.62, .40, .16), smoothstep(.55, .8, abs(vS))); c = mix(c, vec3(.10, .03, .02), bar * step(abs(vS), .55)); col = vec4(through(c * 1.5), vA * (1. - .35 * uPale)); }`,
    }), -10);

    const n = LAMPS.length * EACH + 16 * HOOP.lamps, lamps = new T.BufferGeometry();
    this.spot = new T.BufferAttribute(new Float32Array(n * 3), 3);
    this.lit = new T.BufferAttribute(new Float32Array(n * 2), 2);
    for (const a of [this.spot, this.lit]) a.setUsage(T.DynamicDrawUsage);
    lamps.setAttribute('position', this.spot);
    lamps.setAttribute('spot', this.lit);
    this.lamps = add_(lamps, new T.ShaderMaterial({
      blending: T.AdditiveBlending, uniforms: this.u,
      vertexShader: `attribute vec2 spot; uniform float uPx; varying float vB; ${FLAT}
        void main() { vec3 v = (viewMatrix * vec4(position, 1.)).xyz; float d = max(-v.z, .1), s = spot.x * uPx / d * 2.; gl_PointSize = clamp(s * 2.4, 2.2, 60.); vB = spot.y * clamp(s * 1.6, .16, 1.); gl_Position = flat_(v); if (spot.y <= 0.) gl_Position = vec4(2., 2., 0., 1.); }`,
      fragmentShader: 'precision highp float; out vec4 col; varying float vB; uniform float uPale; void main() { float r = length(gl_PointCoord - .5) * 2.; col = vec4(vec3(1., .66, .30) * vB * (1. - .5 * uPale) * (smoothstep(1., .0, r) * .5 + smoothstep(.5, .2, r)), 1.); }',
    }), -8);
  }

  /** From here to there, in metres from the middle of the world. */
  span(A, B) {
    this.A = A;
    this.B = B;
    this.long = len(add(A, B, -1));
    this.way = unit(add(A, B, -1)); // up it
  }

  /** `eye` is where you are, `air` how much of it you're standing in, `speed` how fast things go by. */
  update(dt, frame, eye, on, speed, air) {
    this.k = on ? Math.min(1, this.k + dt / 7) : 0;
    this.g.visible = this.k > 0;
    if (!this.k) return;
    const { B, way } = this, s = dot(add(eye, B, -1), way), mid = Math.min(this.long, Math.max(0, s)), M = add(B, way, mid), off = len(add(eye, M, -1)), from = this.long * (1 - this.k);
    // Round the back of the world you can't see it.
    const seen = (P, r = 0) => {
      const v = add(P, eye, -1), l = len(v), d = mul(v, 1 / l), b = dot(eye, d);
      return b >= 0 || -b > l || len(add(eye, d, -b)) > RAD - r;
    };
    this.u.uPale.value = air;
    const w = this.wire.material.uniforms;
    this.wire.visible = off < 3e5 && seen(M);
    w.uMid.value.copy(frame.in(M));
    w.uWay.value.copy(frame.unturn(way));
    w.uEnds.value.set(from - mid, this.long - mid);
    const e = unit(add([1, 0, 0], way, -way[0])), n = [way[1] * e[2] - way[2] * e[1], way[2] * e[0] - way[0] * e[2], way[0] * e[1] - way[1] * e[0]];
    this.hoops.material.uniforms.uE.value.copy(frame.unturn(e));
    this.hoops.material.uniforms.uN.value.copy(frame.unturn(n));
    let k = 0, q = 0;
    const put = (P, size, bright) => {
      const p = frame.in(P);
      this.spot.setXYZ(q, p.x, p.y, p.z);
      this.lit.setXY(q++, size, bright);
    };
    for (const [gap, size, bright] of LAMPS) {
      // Going by too fast to see one at a time, they turn into a glow, and the next size up takes over.
      const b = bright * Math.min(1, gap / Math.max(1, speed * 0.05)) * (off < gap * 60 ? 1 : 0), first = Math.round(mid / gap) - EACH / 2;
      for (let i = 0; i < EACH; i++) {
        const t = (first + i) * gap, inside = t > Math.max(40, from) && t < this.long - 30;
        if (!inside || b <= 0.01) continue;
        const P = add(B, way, t);
        if (seen(P)) put(P, size, b * Math.min(1, (EACH / 2 - Math.abs(i - EACH / 2)) / 12));
      }
    }
    for (let i = 1; i * HOOP.every < this.long - 2e4 && k < 16; i++) {
      const t = i * HOOP.every, P = add(B, way, t), show = Math.min(1, Math.max(0, (t - from) / 5e4));
      if (!show || !seen(P, 2e4)) continue;
      const p = frame.in(P);
      this.at.setXYZW(k++, p.x, p.y, p.z, show * 0.95);
      for (let j = 0; j < HOOP.lamps; j++) {
        const a = j / HOOP.lamps * 6.28319;
        put(add(add(P, e, Math.cos(a) * HOOP.r), n, Math.sin(a) * HOOP.r), 60, 1.6 * show);
      }
    }
    this.hoops.geometry.instanceCount = k;
    this.lamps.geometry.setDrawRange(0, q);
    this.at.needsUpdate = this.spot.needsUpdate = this.lit.needsUpdate = true;
  }
}
