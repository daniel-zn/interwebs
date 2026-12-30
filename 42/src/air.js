// Air, the length of it that you're looking through, and the clouds in it. In kilometres.
import { RAD } from './sphere.js';

export const TOPKM = 90;
export const CLOUD = { lo: 3.1, hi: 6.2 }; // km above the datum

export const AIRGL = /* glsl */`
const float RK = ${(RAD / 1000).toFixed(1)};
const vec3 bR = vec3(5.8e-3, 13.5e-3, 33.1e-3); const vec3 bO = vec3(.65e-3, 1.881e-3, .085e-3); const float bM = 3.6e-3;
uniform float uAirAmt, uAlt, uHazy; uniform vec3 uKeyDir, uKey, uSunDir, uSun, uUp;
// Where a ray from height h, at cosine m to straight up, crosses the ball of height H: near and far.
vec2 shellAt(float h, float m, float H) {
  float b = (RK + h) * m, c = (h - H) * (2. * RK + h + H), q = b * b - c;
  if (q < 0.) return vec2(1e9, -1e9);
  q = sqrt(q); float t = b > 0. ? -b - q : -b + q;
  float o = c / t; return vec2(min(t, o), max(t, o));
}
float heightAt(float h, float m, float t) {
  float r = RK + h, q = (2. * t * m * r + t * t) / (r * r);
  return h + r * (q / (1. + sqrt(1. + q)));
}
vec3 upAt(vec3 rd, float t) { return normalize(uUp * (RK + uAlt) + rd * t); }
float chapman(float m) { float z = degrees(acos(clamp(m, -.02, 1.))); return 1. / (max(m, 0.) + .15 * pow(max(93.885 - z, .6), -1.253)); }
vec3 through(float h, float m) {
  // What's left of the light by the time it's come down to here, and nothing if the ground's in the way.
  float dip = -sqrt(max(2. * h / RK, 0.)), lit = smoothstep(dip - .055, dip + .035, m);
  vec2 a = exp(-h / vec2(8., 1.3)) * chapman(abs(m));
  // From below the level it dips down through thicker air first, and comes up again.
  if (m < 0.) a = 73. * exp(-max(h - RK * m * m * .5, 0.) / vec2(8., 1.3)) - a;
  // The ozone, 25 km up, which is what makes dusk blue and not green.
  float z = RK / (RK + max(25. - h, 0.)), o = (h < 25. || m < 0. ? 1. : 0.) * 15. / sqrt(max(1. - z * z * (1. - m * m), .0078)) * (m < 0. ? 1.6 : 1.);
  return lit * exp(-uAirAmt * (bR * 8. * a.x + bM * 1.3 * uHazy * a.y + bO * o));
}
float phaseR(float c) { return .0597 * (1. + c * c); }
float phaseM(float c) { const float g = .76; return .1194 * (1. - g * g) * (1. + c * c) / ((2. + g * g) * pow(1. + g * g - 2. * g * c, 1.5)); }
// The light added along a ray from the eye out to t1, and what survives of whatever was behind.
void airAlong(vec3 rd, float t1, out vec3 add, out vec3 keep) {
  add = vec3(0.); keep = vec3(1.);
  if (uAirAmt < .002) return;
  float m = dot(rd, uUp); vec2 s = shellAt(uAlt, m, ${TOPKM.toFixed(1)});
  float a = max(s.x, 0.), b = min(s.y, t1);
  if (b <= a) return;
  float mid = clamp(-(RK + uAlt) * m, a, b), od = 0., om = 0.;
  float cK = dot(rd, uKeyDir), cS = dot(rd, uSunDir); vec3 pK = bR * phaseR(cK), pS = bR * phaseR(cS); float mK = bM * phaseM(cK) * uHazy, mS = bM * phaseM(cS) * uHazy;
  bool sun = uSun.r > .01;
  const int N = 12; float u0 = -1., was = a;
  for (int i = 0; i < N; i++) {
    // Close steps where the air is thickest, long ones where it hardly matters.
    float u1 = float(i + 1) / float(N) * 2. - 1.;
    float t = u1 < 0. ? mid - (mid - a) * u1 * u1 : mid + (b - mid) * u1 * u1;
    float dt = t - was, at = was + dt * .5; was = t;
    if (dt <= 0.) continue;
    float h = max(heightAt(uAlt, m, at), 0.), dR = exp(-h / 8.) * dt * uAirAmt, dM = exp(-h / 1.3) * dt * uAirAmt;
    vec3 T = exp(-(bR * (od + dR * .5) + bM * uHazy * (om + dM * .5))), n = upAt(rd, at);
    float mk = dot(n, uKeyDir); vec3 L = uKey * through(h, mk);
    // Once around the houses: light that has already bounced off some other air.
    vec3 round_ = uKey * smoothstep(-.12, .5, mk) * .026 * (bR * dR * vec3(.9, 1.05, 1.2) + bM * uHazy * dM);
    add += T * (L * (pK * dR + mK * dM) + round_);
    if (sun) { float ms = dot(n, uSunDir); add += T * uSun * (through(h, ms) * (pS * dR + mS * dM) + smoothstep(-.12, .5, ms) * .020 * (bR * dR + bM * uHazy * dM)); }
    od += dR; om += dM;
  }
  add *= 1.75; keep = exp(-(bR * od + bM * uHazy * om));
}
`;
