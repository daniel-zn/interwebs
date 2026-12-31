// The small one that got out. It follows a little behind your shoulder, drizzles when it's ignored,
// and doesn't like being left in lifts.
import * as T from '../vendor/three.js';
import { NOISE } from './glsl.js';
import { lit, rng } from './gfx.js';

export class Cloud {
  constructor(scene) {
    this.g = new T.Group();
    this.g.visible = false;
    const r = rng(6);
    // Marched through rather than modelled: a few soft lumps with their edges worried by noise.
    this.eye = new T.Vector3();
    this.mat = lit({
      transparent: true, depthWrite: false, side: T.BackSide,
      uniforms: { uSad: { value: 0 }, uFlash: { value: 0 }, uShow: { value: 1 }, uEye: { value: this.eye }, uTurn: { value: new T.Matrix3() }, uLit: { value: new T.Vector3(1, 0.88, 0.74) }, uAll: { value: (this.all = new T.Vector3(1, 1, 1)) } },
      fragment: `${NOISE}
      uniform float uSad, uFlash, uShow; uniform vec3 uEye, uLit, uAll; uniform mat3 uTurn;
      float lump(vec3 p, vec3 c, float r) { p -= c; p.y *= 1.12; return length(p) - r; }
      float sm(float a, float b) { float h = max(.10 - abs(a - b), 0.) / .10; return min(a, b) - h * h * .025; }
      float shape(vec3 p) {
        float w = sin(uTime * 1.3) * .012;
        float d = lump(p, vec3(0., .05 + w, 0.), .19);
        d = sm(d, lump(p, vec3(.21, -.01, .02), .135 + w));
        d = sm(d, lump(p, vec3(-.22, -.02, .0), .125 - w));
        d = sm(d, lump(p, vec3(.09, .02, .13), .12));
        d = sm(d, lump(p, vec3(-.10, .0, -.13), .125));
        d = sm(d, lump(p, vec3(-.07, .13 + w, .05), .11));
        d = sm(d, lump(p, vec3(.345, -.045, -.02), .07));
        d = sm(d, lump(p, vec3(-.34, -.05, .03), .065));
        return max(d, -.10 - p.y);
      }
      float dens(vec3 p) {
        float d = shape(p);
        if (d > .07) return 0.;
        vec3 q = p * 11. + vec3(uTime * .10, -uTime * .14, 0.);
        d += gn(q) * .052 + gn(q * 2.3 + 3.) * .024;
        return clamp(-d * 17., 0., 1.);
      }
      void main() {
        vec3 ro = uEye, rd = normalize(vOwn - uEye);
        // In and out of an ellipsoid that holds it all.
        vec3 k = vec3(1. / .47, 1. / .30, 1. / .33), o = ro * k, d = rd * k;
        float A = dot(d, d), B = dot(o, d), D = B * B - A * (dot(o, o) - 1.);
        if (D < 0.) discard;
        D = sqrt(D);
        float t0 = max((-B - D) / A, .02), t1 = (-B + D) / A, st = (t1 - t0) / 20.;
        if (st <= 0.) discard;
        float t = t0 + st * hash33(ivec3(gl_FragCoord.xy, 7)).x, T_ = 1.;
        vec3 sum = vec3(0.), up = uTurn * vec3(.25, .90, .35);
        for (int i = 0; i < 20 && T_ > .02; i++, t += st) {
          vec3 p = ro + rd * t; float a = dens(p);
          if (a <= 0.) continue;
          float s = dens(p + up * .06) * .55 + dens(p + up * .14) * .7, sun = exp(-s * 1.7);
          vec3 c = mix(vec3(.13, .17, .26), vec3(.30, .36, .45), smoothstep(-.12, .2, p.y)) + uLit * .50 * sun;
          c *= uAll;
          c = mix(c, c * vec3(.40, .45, .56), uSad) + vec3(1.6, 1.8, 2.4) * uFlash * (1. - sun * .6);
          float q = 1. - exp(-a * st * 46.);
          sum += c * q * T_; T_ *= 1. - q;
        }
        float al = 1. - T_;
        if (al < .004) discard;
        col = vec4(applyHaze(sum / al, vWorld), al * uShow); }`,
    });
    this.body = new T.Mesh(new T.IcosahedronGeometry(1, 2), this.mat);
    this.body.geometry.scale(0.5, 0.33, 0.36);
    this.body.renderOrder = 7;
    this.g.add(this.body);
    // Something solid to cast its shadow.
    const shade = new T.Mesh(new T.IcosahedronGeometry(0.2, 1), new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
    shade.scale.set(1.7, 0.8, 1.1);
    shade.castShadow = true;
    this.g.add(shade);
    this.m4 = new T.Matrix4();
    // Its drizzle.
    const n = 70, pos = [];
    for (let i = 0; i < n; i++) {
      const x = (r() - 0.5) * 0.56, z = (r() - 0.5) * 0.36, y = r();
      pos.push(x, y, z, x, y + 0.05, z);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    this.rain = new T.LineSegments(g, new T.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, a: { value: 0 }, h: { value: 1.4 } },
      vertexShader: 'uniform float t, h; varying float k; void main() { vec3 p = position; float e = step(.5, fract(float(gl_VertexID) * .5)); float y = fract(p.y - e * .05 - t * 1.35 + p.x * 9.); k = y; p.y = (y - 1.) * h + e * .045; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }',
      fragmentShader: 'uniform float a; varying float k; void main() { gl_FragColor = vec4(.62, .78, .95, a * .55 * smoothstep(0., .1, k) * smoothstep(1., .92, k)); }',
    }));
    this.rain.frustumCulled = false;
    this.rain.renderOrder = 8;
    this.g.add(this.rain);
    scene.add(this.g);
    this.v = new T.Vector3();
    this.mode = 'hidden';
    this.still = 0;
    this.sad = 0;
    this.t = 0;
    this.flash = 0;
    this.rise = 0;
  }

  get raining() {
    return this.rain.material.uniforms.a.value > 0.2;
  }

  comeOut(p) {
    this.g.position.copy(p);
    this.g.scale.setScalar(0.4);
    this.g.visible = true;
    this.mode = 'follow';
    this.v.set(0, 0.4, 0);
  }

  zap(k = 1) {
    this.flash = k;
  }

  /** `eye` is where you are, `yaw` which way you face, `goal` where it would rather be, if anywhere. */
  update(dt, eye, yaw, moving, goal) {
    if (this.mode === 'hidden') return;
    this.t += dt;
    const p = this.g.position, to = new T.Vector3();
    this.still = moving ? 0 : this.still + dt;
    let wantRain = 0;
    if (this.mode === 'follow') {
      // Just ahead of one shoulder, where you'll keep nearly noticing it.
      const side = 0.95, ahead = 1.35;
      to.set(eye.x - Math.sin(yaw) * ahead + Math.cos(yaw) * side, eye.y + 0.02 + Math.sin(this.t * 1.3) * 0.07, eye.z - Math.cos(yaw) * ahead - Math.sin(yaw) * side);
      if (goal) to.copy(goal);
      if (this.still > 9 && !goal) wantRain = 1;
      if (this.still > 16) this.still = 5;
      this.v.addScaledVector(to.sub(p), dt * 5.5).multiplyScalar(Math.exp(-dt * 2.9));
    } else if (this.mode === 'away') {
      // Up, slowly, then faster, growing into it.
      this.rise += dt;
      const k = Math.min(1, this.rise / 9);
      this.v.lerp(to.set(Math.sin(this.t * 0.5) * 0.3, 0.35 + k * 5.5, -0.5 - k * 1.2), Math.min(1, dt * 1.5));
      this.g.scale.setScalar(1 + k * k * 9);
      this.mat.uniforms.uShow.value = Math.max(0, 1 - Math.max(0, (this.rise - 7) / 3.5));
      if (this.rise > 11) {
        this.mode = 'gone';
        this.g.visible = false;
      }
    } else if (this.mode === 'goodbye') {
      // Over your head, for one last soak.
      to.set(eye.x - Math.sin(yaw) * 1.5, eye.y + 0.42, eye.z - Math.cos(yaw) * 1.5);
      this.v.addScaledVector(to.sub(p), dt * 7).multiplyScalar(Math.exp(-dt * 3.4));
      wantRain = 1;
    }
    p.addScaledVector(this.v, dt);
    if (this.mode === 'follow' || this.mode === 'goodbye') this.g.scale.lerp(to.set(1, 1, 1), Math.min(1, dt * 1.3));
    this.sad += (wantRain - this.sad) * Math.min(1, dt * 1.2);
    this.flash *= Math.exp(-dt * 6);
    this.mat.uniforms.uSad.value = this.sad * 0.8;
    this.mat.uniforms.uFlash.value = this.flash;
    const u = this.rain.material.uniforms;
    u.t.value = this.t;
    u.a.value += (wantRain - u.a.value) * Math.min(1, dt * 2);
    this.body.rotation.y = yaw + Math.sin(this.t * 0.6) * 0.4;
    this.body.rotation.z = -this.v.x * 0.05;
    this.body.scale.set(1 + Math.min(0.2, this.v.length() * 0.05), 1 - Math.min(0.12, this.v.length() * 0.03), 1);
    this.body.updateWorldMatrix(true, false);
    this.eye.copy(eye).applyMatrix4(this.m4.copy(this.body.matrixWorld).invert());
    this.mat.uniforms.uTurn.value.setFromMatrix4(this.m4.extractRotation(this.m4));
  }
}
