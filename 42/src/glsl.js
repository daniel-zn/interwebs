// Shared GLSL: the haze that everything sits in, and the noise that everything is made of.
import * as T from '../vendor/three.js';
import { DOOR } from './layout.js';

// One set of uniform objects used by every material, so changing one changes the air everywhere.
export const AIR = {
  uHzLow: { value: new T.Color(0x332a22) },
  uHzHigh: { value: new T.Color(0x35454e) },
  uHzGlow: { value: new T.Color(0, 0, 0) },
  uHzDir: { value: new T.Vector3(0, 0.05, -1).normalize() },
  uHzD: { value: 0.00092 },
  uOpen: { value: 0 }, // how far the doors are open, 0..1
  uTime: { value: 0 },
  uLamps: { value: 1 }, // brightness of everything that glows
  uSnowed: { value: 0 }, // how much has settled on the gallery, which ought to be none
};

export const HAZE = /* glsl */`
uniform vec3 uHzLow, uHzHigh, uHzGlow, uHzDir;
uniform float uHzD, uOpen, uTime, uLamps;
vec3 hazeColor(vec3 d) {
  float t = smoothstep(-.55, .6, d.y);
  vec3 c = mix(uHzLow, uHzHigh, t);
  c += vec3(.30, .16, .06) * exp(-abs(d.y + .08) * 9.) * .22;
  float s = max(dot(d, uHzDir), 0.);
  return c + uHzGlow * (pow(s, 5.) * .35 + pow(s, 26.) * .8);
}
// Only the part of the way that is indoors is hazy.
vec3 applyHaze(vec3 col, vec3 p) {
  vec3 v = p - cameraPosition;
  float l = length(v);
  vec3 d = v / max(l, 1e-4);
  if (p.z < ${DOOR.z.toFixed(1)} && v.z < -1e-3) l *= clamp((${DOOR.z.toFixed(1)} - cameraPosition.z) / v.z, 0., 1.);
  float f = 1. - exp(-l * uHzD);
  return mix(col, hazeColor(d), f);
}
`;

export const NOISE = /* glsl */`
uvec3 pcg3(uvec3 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return v;
}
vec3 hash33(ivec3 p) { return vec3(pcg3(uvec3(p + 40000))) / 4294967295.; }
float gn(vec3 p) {
  ivec3 i = ivec3(floor(p));
  vec3 f = fract(p), u = f * f * f * (f * (f * 6. - 15.) + 10.);
  #define G(a) dot(hash33(i + a) * 2. - 1., f - vec3(a))
  return mix(
    mix(mix(G(ivec3(0,0,0)), G(ivec3(1,0,0)), u.x), mix(G(ivec3(0,1,0)), G(ivec3(1,1,0)), u.x), u.y),
    mix(mix(G(ivec3(0,0,1)), G(ivec3(1,0,1)), u.x), mix(G(ivec3(0,1,1)), G(ivec3(1,1,1)), u.x), u.y), u.z);
  #undef G
}
float fbm(vec3 p, int n) {
  float a = .5, s = 0.;
  for (int i = 0; i < n; i++) { s += a * gn(p); p = p * 2.03 + 11.7; a *= .5; }
  return s;
}
float ridge(vec3 p, int n) {
  float a = .55, s = 0., w = 1.;
  for (int i = 0; i < n; i++) {
    float r = 1. - abs(gn(p)) * 1.9;
    r *= r * w;
    w = clamp(r * 1.6, 0., 1.);
    s += a * r; p = p * 2.07 + 5.3; a *= .5;
  }
  return s;
}
// Nearest and second-nearest cell: x = distance to the border, y = the cell's own number.
vec2 plates(vec3 p) {
  ivec3 b = ivec3(floor(p));
  vec3 f = fract(p);
  float d1 = 9., d2 = 9., id = 0.;
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    ivec3 o = ivec3(x, y, z);
    vec3 h = hash33(b + o);
    float d = length(vec3(o) + h - f);
    if (d < d1) { d2 = d1; d1 = d; id = fract(h.x * 7.13 + h.y * 3.7); } else if (d < d2) d2 = d;
  }
  return vec2(d2 - d1, id);
}
`;

// Lights too far off to have a shape: whole towns of them, never smaller than a dot, only dimmer. Needs hash33 and gn.
export const LAMPS = /* glsl */`
float dots(vec2 p, float cell, float some, float foot) {
  vec2 i = floor(p / cell), f = p - i * cell; vec3 h = hash33(ivec3(ivec2(i), int(cell * 16.) + 3));
  float r = max(cell * .03, foot * .8), d = length(f - (h.xy * .7 + .15) * cell);
  return smoothstep(r, r * .3, d) * step(1. - some, h.z) * clamp(cell * .10 / foot, .05, 1.);
}
vec3 towns(vec2 q, float busy) {
  float foot = max(length(dFdx(q)), length(dFdy(q))), n = smoothstep(.0, .42, gn(vec3(q * .021, 3.)) + gn(vec3(q * .09, 5.)) * .55), k = (.10 + .9 * n) * busy;
  float a = dots(q, 6.1, .30 * k, foot) * 1.5 + dots(q + 1.7, 2.3, .42 * k, foot) + dots(q + .4, .9, .5 * k, foot) * .8 + dots(q, .37, .5 * k, foot) * .6;
  float cold = step(.86, hash33(ivec3(ivec2(floor(q / 2.3)), 9)).x);
  return mix(vec3(1., .60, .25), vec3(.62, .86, 1.), cold) * a * 1.25;
}`;
