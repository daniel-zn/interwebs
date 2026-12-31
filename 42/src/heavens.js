// What a world hangs in once it's been let go: a sun that goes round, a moon with all its shapes, a great many
// stars, and, a long way off, a small oblong light that isn't one. It's us. We leave the doors open.
import * as T from '../vendor/three.js';
import { AIR, NOISE } from './glsl.js';
import { KEY, KEYRGB, LIGHT, SUN, makeMoon } from './planet.js';
import { RAD } from './sphere.js';

/** Minutes for a whole day, if nobody hurries it. */
const DAY = 26, TILT = 14 * Math.PI / 180, MOONTILT = 9 * Math.PI / 180, LAG = 166 * Math.PI / 180;
/** How far off the moon is, and how big, in radii of the world. */
const FAR = 9, BIG = 0.30, R = 300; // the yard's own measure, a three-hundredth of the world
const HALL = [KEY.clone(), SUN.clone()];
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const round = (a, tilt) => [Math.cos(tilt) * Math.sin(a), Math.sin(tilt), Math.cos(tilt) * Math.cos(a)];

const DOME = /* glsl */`
uniform mat3 uSpin; uniform vec3 uSunAt, uMoonAt, uUpAt, uStreakA, uStreakB; uniform float uStars, uSpace, uAurora, uStreak, uDay;
vec3 starfield(vec3 d) {
  vec3 c = vec3(0.);
  // The rest of the neighbourhood, edge on. There are more of everything towards it.
  vec3 n = normalize(vec3(.62, .55, -.56)); float b = dot(d, n), q = fbm(d * 3.1 + 7., 5), off = b * 3.6 + q * .5, band = exp(-off * off), core = exp(-3.2 * length(d - normalize(vec3(.10, .55, .66))));
  // A few bright ones, some middling, and a great many you're not sure about, each shimmering through whatever air there is.
  for (int k = 0; k < 4; k++) {
    float s = k == 0 ? 9. : k == 1 ? 22. : k == 2 ? 46. : 95.; vec3 p = d * s; ivec3 i = ivec3(floor(p)); vec3 h = hash33(i + k * 77), g = hash33(i + 500 + k * 31);
    vec3 at = normalize(vec3(i) + .3 + h * .4); float r = acos(min(dot(at, d), 1.)) * 900., keep = k == 0 ? .16 : k == 1 ? .13 : k == 2 ? .10 + .10 * band : .05 + .26 * band;
    if (g.x > keep || abs(length(vec3(i) + .3 + h * .4) - s) > .5) continue;
    float m = (k == 0 ? 2.2 : k == 1 ? .75 : k == 2 ? .20 : .06) * (.5 + 1.6 * g.z * g.z), tw = 1. - .4 * (1. - uSpace) * (.5 + .5 * sin(uTime * (3. + 5. * g.y) + g.z * 40.));
    vec3 tint = g.y < .22 ? vec3(1., .62, .38) : g.y < .55 ? vec3(1., .93, .82) : vec3(.68, .83, 1.);
    c += tint * m * tw * (exp(-r * r * .7) * 5. + exp(-r * 1.3) * .22 * step(.7, m));
  }
  // Seen all together they're a sort of spilt milk, with dust in front of it.
  float dust = smoothstep(-.05, .30, fbm(d * 5.2 + 2.3 * vec3(q), 6) + .12 - abs(b) * 1.5), fine = pow(max(fbm(d * 21., 5) + .55, 0.), 3.);
  c += .30 * band * (vec3(.040, .050, .078) + core * vec3(.20, .145, .10) + vec3(.10, .105, .13) * fine) * (1. - .86 * dust);
  c += band * smoothstep(.30, .62, fbm(d * 6.7 + 31., 5) + .28) * vec3(.13, .028, .05) * .07 * (1. - dust);
  // And two smudges that are somebody else's.
  for (int k = 0; k < 2; k++) { vec3 a = k == 0 ? normalize(vec3(-.7, .52, .28)) : normalize(vec3(.35, -.6, .7)), e = d - a; float r = length(e - dot(e, vec3(.6, .5, .62)) * vec3(.6, .5, .62) * .55); c += vec3(.14, .12, .15) * exp(-r * 62.) ; }
  return c;
}
// The lights round the top and the bottom. A hundred kilometres up, and hardly ever the same twice.
vec3 aurora(vec3 d) {
  float el = dot(d, uUpAt); if (el < -.02) return vec3(0.);
  vec3 sum = vec3(0.); float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
  for (int i = 0; i < 18; i++) {
    float h = 95. + (float(i) + j) * 11., r = ${(RAD / 1000).toFixed(1)}, b = el * r, t = -b + sqrt(b * b + 2. * r * h + h * h);
    vec3 p = uUpAt * r + d * t, n = p / (r + h); float lat = asin(clamp(abs(n.y), 0., 1.)) * 57.2958, lon = atan(n.x, n.z);
    float wob = gn(vec3(lon * 3., uTime * .02, 2.)) * 5. + gn(vec3(lon * 11., uTime * .05, 9.)) * 1.8, ring = 0.;
    for (int k = 0; k < 3; k++) { float a = lat - 64.5 - float(k) * 2.9 - wob * (1. + float(k) * .3); ring += exp(-a * a * (a < 0. ? 26. : 5.)) * (1. - float(k) * .25); }
    float ray = pow(abs(.5 + .5 * gn(vec3(lon * 170. + wob * 3., uTime * .22, 4.)) + .25 * gn(vec3(lon * 520., uTime * .5, 1.))), 2.), up = (h - 95.) / 198.;
    vec3 tint = mix(mix(vec3(.12, 1., .42), vec3(.10, .75, .62), smoothstep(.1, .4, up)), vec3(.62, .16, .78), smoothstep(.35, .95, up));
    sum += tint * ring * (.35 + 1.5 * ray) * exp(-up * 2.6) * smoothstep(0., .06, up);
  }
  return sum * .085 * smoothstep(-.02, .06, el);
}
vec3 heaven(vec3 d) {
  vec3 c = vec3(0.);
  if (uStars > .002) {
    vec3 s = uSpin * d; c = starfield(s) * uStars;
    // The yard. Oblong, and a bit too warm to be anybody's sun.
    vec3 y = normalize(vec3(.16, .97, .19)), e = normalize(cross(y, vec3(0., 0., 1.))), f = cross(y, e); vec2 q = vec2(dot(s, e), dot(s, f)) * 1000.;
    if (dot(s, y) > .9) c += vec3(1., .62, .26) * uStars * (smoothstep(1., .4, max(abs(q.x) / 2.3, abs(q.y) / 1.25)) * 5. + exp(-length(q) * .28) * .30);
    if (uStreak > 0. && uStreak < 1.) {
      vec3 ab = uStreakB - uStreakA, p = d - uStreakA; float t = dot(p, ab) / dot(ab, ab), head = uStreak * 1.25, w = length(p - ab * clamp(t, 0., 1.)) * 900.;
      c += vec3(.8, 1., .92) * exp(-w * w) * smoothstep(head - .55, head, t) * step(t, head) * step(t, 1.) * 5. * smoothstep(1., .7, uStreak) * uStars;
    }
    if (uAurora > .002) c += aurora(d) * uAurora * uStars;
  }
  float s = max(dot(d, uSunAt), 0.);
  c += uSpace * vec3(1., .93, .84) * (smoothstep(.99992, .99996, s) * 160. + pow(s, 9000.) * 5. + pow(s, 420.) * .30 + pow(s, 40.) * .015);
  return c;
}`;

export class Heavens {
  constructor() {
    this.scene = new T.Scene();
    this.u = {
      uTime: AIR.uTime, uSpin: { value: new T.Matrix3() }, uSunAt: { value: KEY }, uMoonAt: { value: SUN }, uUpAt: { value: new T.Vector3(0, 1, 0) },
      uStreakA: { value: new T.Vector3() }, uStreakB: { value: new T.Vector3() }, uStars: { value: 1 }, uSpace: { value: 0 }, uAurora: { value: 0 }, uStreak: { value: 0 }, uDay: { value: 0 },
    };
    this.dome = new T.Mesh(new T.SphereGeometry(9000, 32, 20), new T.ShaderMaterial({
      glslVersion: T.GLSL3, side: T.BackSide, depthWrite: false, uniforms: this.u,
      vertexShader: 'varying vec3 vR; void main() { vR = position; gl_Position = projectionMatrix * viewMatrix * vec4(cameraPosition + position, 1.); }',
      fragmentShader: `precision highp float; precision highp int; out vec4 col; varying vec3 vR; uniform float uTime; ${NOISE} ${DOME} void main() { col = vec4(heaven(normalize(vR)), 1.); }`,
    }));
    this.dome.frustumCulled = false;
    this.dome.renderOrder = -10;
    this.scene.add(this.dome);
    this.moon = null;
    this.t = 0.2;
    this.next = 6;
  }

  /** `kind` is which of Whinchat's moons it is; `t` the time at the landing place, midnight to midnight. */
  begin(kind, t = 0.2) {
    if (this.moon) {
      this.scene.remove(this.moon);
      this.moon.traverse((m) => m.geometry?.dispose());
    }
    this.moon = kind >= 0 ? makeMoon(kind, BIG * R) : null;
    if (this.moon) this.scene.add(this.moon);
    this.t = t;
    this.turn(0);
  }

  /** Put the hall's own lamp back. */
  end() {
    KEY.copy(HALL[0]);
    SUN.copy(HALL[1]);
    LIGHT.uKeyDir.value.copy(HALL[0]);
    LIGHT.uSunDir.value.copy(HALL[1]);
    LIGHT.uKey.value.setRGB(...KEYRGB);
    LIGHT.uSun.value.setRGB(0, 0, 0);
  }

  turn(dt) {
    this.t = (this.t + dt / 60 / DAY) % 1;
    const a = (0.5 - this.t) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    KEY.set(...round(a, TILT));
    SUN.set(...round(a - LAG, MOONTILT));
    LIGHT.uKeyDir.value.copy(KEY);
    LIGHT.uSunDir.value.copy(SUN);
    this.u.uSpin.value.set(c, 0, -s, 0, 1, 0, s, 0, c);
  }

  /** All day at once: the same light from everywhere the sun's been, `k` of the way. */
  soften(k) {
    if (k > 0.001) LIGHT.uKey.value.multiplyScalar(1 - 0.42 * k);
  }

  /** The time of day somewhere, 0..1, going by the sun. */
  clock(d) {
    return (this.t + Math.atan2(d[0], d[2]) / Math.PI / 2 + 1) % 1;
  }

  /** `d` is the way up from where you are, `alt` metres, `camera` where that is in the yard's measure. */
  update(dt, d, alt, camera, rnd = Math.random) {
    this.turn(dt);
    const u = this.u, up = u.uUpAt.value.set(...d), mu = up.dot(KEY), air = Math.exp(-alt / 22e3), night = 1 - smooth(-0.20, -0.02, mu);
    u.uStars.value = 1 - (1 - night) * smooth(0.02, 0.3, air);
    u.uSpace.value = smooth(52e3, 64e3, alt);
    u.uAurora.value = night * smooth(0.60, 0.80, Math.abs(d[1])) * (alt < 90e3 ? 1 : 0);
    // How much of it is lit, as seen from here, and how much of that gets down to you.
    const full = this.moon ? 0.5 - 0.5 * KEY.dot(SUN) : 0;
    this.moonlight = full * night;
    LIGHT.uSun.value.setRGB(0.050, 0.064, 0.098).multiplyScalar(this.moonlight * (this.moon ? 1 : 0));
    LIGHT.uKey.value.setRGB(...KEYRGB);
    LIGHT.uFill.value.setRGB(0.10, 0.14, 0.21).multiplyScalar(1 + night * air * (1.2 + 4.5 * this.moonlight * (this.moon ? 1 : 0.2)));
    if (this.moon) {
      this.moon.position.copy(SUN).multiplyScalar(FAR * R);
      this.moon.lookAt(0, 0, 0);
      this.moon.rotateY(0.6);
    }
    this.next -= dt;
    if (u.uStreak.value > 0) u.uStreak.value = u.uStreak.value + dt / 0.85 < 1 ? u.uStreak.value + dt / 0.85 : 0;
    else if (this.next < 0 && night > 0.8) {
      this.next = 5 + rnd() * 22;
      const a = u.uStreakA.value.randomDirection().addScaledVector(up, 1.3).normalize(), b = u.uStreakB.value.randomDirection();
      b.addScaledVector(up, -0.8).addScaledVector(a, -b.dot(a)).normalize().multiplyScalar(0.25 + rnd() * 0.3).add(a).normalize();
      u.uStreak.value = 0.001;
    }
  }
}
