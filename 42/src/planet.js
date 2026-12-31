// The world on the slip, full size, at every stage of being built.
//
// The ground is kept as a stack of square maps centred on whoever's looking, each twice as wide as the
// last: from a hundred metres of it, a hand's breadth to the dot, out to the whole globe. As you move, the
// maps are drawn again further along. Nothing is ever swapped for a model of itself, so you can start
// a thousand kilometres up and end with your boots in it. Everything else is a dial: plates on, middle
// lit, mountains wound up, sea let in, air pumped, green spreading from wherever the shells landed.
import * as T from '../vendor/three.js';
import { AIRGL, CLOUD } from './air.js';
import { AIR, HAZE, NOISE } from './glsl.js';
import { TEX } from './gfx.js';
import { PY, U } from './layout.js';
import { scanStack } from './scans.js';
import { SKINS } from './skins.js';
import { Anchor, MARKS, OCT, OCTAVES, RAD, SHAPE, STYLES, Shape, add, angle, dot, len, mul, seaMetres, unit } from './sphere.js';
import { DYES, SHELLS, SHOTS } from './state.js';

export const KEYRGB = [3.15, 2.95, 2.62];
export const LIGHT = {
  uKeyDir: { value: new T.Vector3(0.70, 0.66, 0.27).normalize() }, // the big lamp, in the yard's own directions
  uKey: { value: new T.Color(...KEYRGB) },
  uFill: { value: new T.Color(0.16, 0.24, 0.33) },
  uSunDir: { value: new T.Vector3(0.86, 0.30, 0.18).normalize() },
  uSun: { value: new T.Color(0, 0, 0) },
};
export const KEY = LIGHT.uKeyDir.value.clone();
export const SUN = LIGHT.uSunDir.value.clone();

/** What comes up, seen from standing height. From orbit it's the colour on the shell; close to, it's only grass. */
const NEARBY = [
  { a: [0.036, 0.062, 0.015], b: [0.100, 0.130, 0.036] },
  { a: [0.112, 0.053, 0.024], b: [0.262, 0.168, 0.072] },
  { a: [0.040, 0.070, 0.074], b: [0.120, 0.168, 0.150] },
];
export const GLOWS = 10;
const LEVELS = 19, TILES = 4, HALF = 64; // level k reaches 64 * 2^k metres either way
const DOTS = SHOTS + 2;
const half = (k) => HALF * 2 ** k;
const sm = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Find a place in the maps. `D` is always a step from the point under your feet, on a ball of radius one. */
export const MAPS = /* glsl */`
uniform vec3 uLE[${LEVELS}], uLN[${LEVELS}], uLC[${LEVELS}]; uniform vec2 uRange; uniform float uRes;
vec2 inLevel(int k, vec3 D) {
  vec3 q = D + uLC[k]; vec2 p = vec2(dot(q, uLE[k]), dot(q, uLN[k])); float s = length(p);
  float a = s < .02 ? 1. + s * s / 6. : atan(s, 1. - dot(q, q) * .5) / s;
  return p * a * ${RAD.toFixed(1)};
}
float halfOf(int k) { return ${HALF.toFixed(1)} * exp2(float(k)); }
vec2 tileUv(int k, vec2 q) {
  vec2 u = clamp(q / halfOf(k) * .5 + .5, .5 / uRes, 1. - .5 / uRes);
  return (u + vec2(float(k % ${TILES}), float((k / ${TILES}) % ${TILES}))) / ${TILES.toFixed(1)};
}
int levelFor(float away, float foot) {
  float k = max(log2(max(away, 1.) / ${(HALF * 0.74).toFixed(2)}), log2(max(foot, .01) * uRes / ${(HALF * 2).toFixed(1)}));
  return int(clamp(ceil(k), uRange.x, uRange.y));
}`;

export const BITS = /* glsl */`
uniform float uPlates, uHeat, uRaise, uRock, uSea, uWet, uCloud, uSnow, uTime, uLamps, uFar;
uniform vec3 uFrom, uFront, uDeep, uShallow, uFill, uPole, uSeedO;
uniform vec3 uSiteE, uSiteN, uSiteC; uniform float uSiteH; uniform sampler2D uSiteMap, uSiteTone;
uniform sampler2D uMap, uGrunge; uniform highp sampler2D uRaw;
uniform vec4 uGlows[${GLOWS}]; uniform vec3 uGlowC, uFolk;
vec2 inSite(vec3 D) { vec3 q = D + uSiteC; return vec2(dot(q, uSiteE), dot(q, uSiteN)) * ${RAD.toFixed(1)}; }
/** What the lamps at the landing place throw on the ground. Each is where, how wide, and how hard. */
vec3 glowAt(vec2 st) {
  float s = 0.; if (uGlowC.r <= 0. || dot(st, st) > 4e4) return vec3(0.);
  for (int i = 0; i < ${GLOWS}; i++) { vec2 q = st - uGlows[i].xy; float f = 1. + dot(q, q) / (uGlows[i].z * uGlows[i].z + 1e-4); s += uGlows[i].w / (f * f); }
  return uGlowC * s;
}
`;

/** How high the ground is, for a vertex shader. */
export const LIE = /* glsl */`
vec3 rawAt(int k, vec2 q) {
  vec2 p = clamp((q / halfOf(k) * .5 + .5) * uRes - .5, vec2(0.), vec2(uRes - 1.001)), f = fract(p);
  ivec2 i = ivec2(p) + ivec2(k % ${TILES}, (k / ${TILES}) % ${TILES}) * int(uRes);
  vec4 a = texelFetch(uRaw, i, 0), b = texelFetch(uRaw, i + ivec2(1, 0), 0), c = texelFetch(uRaw, i + ivec2(0, 1), 0), d = texelFetch(uRaw, i + ivec2(1, 1), 0);
  vec4 m = mix(mix(a, b, f.x), mix(c, d, f.x), f.y); return vec3(m.x + m.y, m.z, m.w);
}
float siteAt(vec2 s) {
  vec2 p = clamp((s / 192. + .5) * 255., 0., 253.99), f = fract(p); ivec2 i = ivec2(p);
  return mix(mix(texelFetch(uSiteMap, i, 0).r, texelFetch(uSiteMap, i + ivec2(1, 0), 0).r, f.x), mix(texelFetch(uSiteMap, i + ivec2(0, 1), 0).r, texelFetch(uSiteMap, i + ivec2(1, 1), 0).r, f.x), f.y);
}
// It's always damp enough for grass round the landing place. Pipit saw to that.
float watered(float wet, float away) { return mix(wet, max(wet, .70), smoothstep(16e3, 900., away)); }
// Height, moisture, and the height with everything counted, at a step \`D\` from under the eye.
vec3 groundAt(vec3 D) {
  int k = int(uRange.x); vec2 q = inLevel(k, D); float m = 0.;
  for (int i = 0; i < 6; i++) { m = max(abs(q.x), abs(q.y)) / halfOf(k); if (m < .90 || k >= int(uRange.y)) break; k++; q = inLevel(k, D); }
  vec3 h = rawAt(k, q); float edge = smoothstep(.74, .92, m);
  if (edge > 0. && k < int(uRange.y)) h = mix(h, rawAt(k + 1, inLevel(k + 1, D)), edge);
  float up = h.x * uRaise; vec2 st = inSite(D); float near = length(st);
  if (near < 420.) up = mix(up, uSiteH * uRaise + siteAt(st), smoothstep(420., 90., near));
  return vec3(h.x, watered(h.y, near), up);
}
vec2 slopeAt(vec3 D) {
  int k = int(uRange.x); vec2 q = inLevel(k, D);
  for (int i = 0; i < 6; i++) { if (max(abs(q.x), abs(q.y)) < halfOf(k) * .9 || k >= int(uRange.y)) break; k++; q = inLevel(k, D); }
  return texture(uMap, tileUv(k, q)).xy * uRaise; }
`;

/** What's been sown and has taken: its colour, how thick it is, and which shell it came out of. */
export const SOWING = /* glsl */`
uniform vec3 uSown[${DOTS}], uSownA[${DOTS}], uSownB[${DOTS}]; uniform float uSownR[${DOTS}], uSownK[${DOTS}];
// g: three roughnesses, 0..1. How damp, how high, how steep, and how far above the sea.
vec4 sowing(vec3 d, float wet, float h, float steep, float dh, vec3 g, vec2 f, float rel, out float kind) {
  float gr = 0.; vec3 gc = vec3(0.); kind = 0.;
  float fits = smoothstep(1.05, .42, steep + (f.x - .5) * .3) * smoothstep(3600., 1900., h + (g.r - .5) * 900.) * smoothstep(1., 9., dh);
  float lush = smoothstep(.16, .58, wet + (g.g - .5) * .22 - rel * .16);
  for (int i = 0; i < ${DOTS}; i++) {
    float r = uSownR[i]; if (r <= 0.) continue;
    vec3 c = d - uSown[i]; float t = length(c) + ((wet - .5) * .20 + (g.g - .5) * .05 + (f.y - .5) * .010) * smoothstep(0., .12, r), k = smoothstep(r, r * .80, t) * fits * mix(.22, 1., lush);
    vec3 cc = mix(uSownA[i], uSownB[i], clamp((1. - lush) * .55 + g.b * .40 + (f.x - .5) * .55, 0., 1.));
    if (k > gr) kind = uSownK[i];
    gc = mix(gc, cc, k > gr ? k / (k + gr * .5 + 1e-4) : .3 * k); gr = max(gr, k);
  }
  return vec4(gc, gr);
}
uniform mat3 uOwn;
#ifdef CORNERS
vec4 scuff(vec2 p, vec2 x, vec2 y) { return textureLod(uGrunge, p, 0.); }
#else
vec4 scuff(vec2 p, vec2 x, vec2 y) { return textureGrad(uGrunge, p, x, y); }
#endif
// The scuffed picture wrapped round the whole world, from three sides, so that it's always the same wherever you came from.
vec4 around(vec3 o, vec3 x, vec3 y, float tile) {
  vec3 w = o * o; w *= w; w *= w; w = max(w / (w.x + w.y + w.z) - .03, 0.); w /= w.x + w.y + w.z; float k = ${RAD.toFixed(1)} / tile; o *= k; x *= k; y *= k; vec4 s = vec4(0.);
  if (w.x > 0.) s += w.x * scuff(o.yz, x.yz, y.yz);
  if (w.y > 0.) s += w.y * scuff(o.zx, x.zx, y.zx);
  if (w.z > 0.) s += w.z * scuff(o.xy, x.xy, y.xy);
  return s;
}
/** Patchiness, at every size from a flower bed to a continent. */
vec4 mottle(vec2 p, vec2 px, vec2 py, vec3 o, vec3 x, vec3 y) {
  return .5 + .4 * (scuff(p / 61., px / 61., py / 61.) + scuff(p.yx / 930. + .3, px.yx / 930., py.yx / 930.) + around(o, x, y, 9100.) + around(o, x, y, 87e3) + around(o, x, y, 9e5) - 2.5);
}
/** Where there are woods: patches a mile across with frayed edges, wherever it's damp enough. */
float woods(vec3 o, vec3 x, vec3 y, float wet) { return smoothstep(.47, .57, around(o, x, y, 5300.).g * .42 + around(o.yzx, x.yzx, y.yzx, 1270.).r * .30 + wet * .30); }
`;

export const CLOUDS = /* glsl */`
float cover(vec3 D, float away, float foot) {
  int k = levelFor(away, foot); float c = texture(uMap, tileUv(k, inLevel(k, D))).a;
  // Somebody has had a word about the weather over the landing place.
  return c - .09 * smoothstep(420e3, 60e3, length(inSite(D)));
}
float thick(float c) { return smoothstep(.98 - uCloud * .72, 1.28 - uCloud * .72, c); }
float shadeOf(vec3 D, float away, float foot) {
  // The shadow falls away from the light by as much as the cloud is high.
  vec3 l = uKeyDir - uUp * dot(uKeyDir, uUp); float up = max(dot(uKeyDir, uUp), .12);
  return thick(cover(D + l / up * ${(2.6 / (RAD / 1000)).toExponential(4)}, away + 4000., max(foot, 180.))) * min(uAirAmt * 2., 1.);
}
`;

// ---------------------------------------------------------------- what the ground looks like

const SKYCLOUD = /* glsl */`
uniform vec3 uChartE, uChartN, uChartC; uniform float uPx; uniform int uSteps;
vec3 stepTo(vec3 rd, float t, float h) { return (uUp * (uAlt - h) + rd * t) / (RK + h); }
float puff(vec2 p, float x) {
  return textureLod(uGrunge, p + x * vec2(.31, .17), 0.).r * .45 + textureLod(uGrunge, vec2(p.y - p.x * .43, p.x + p.y * .43) * 2.37 - x * vec2(.53, .41), 0.).g * .35 + textureLod(uGrunge, vec2(p.x + p.y * .7, p.y - p.x * .7) * .39, 0.).b * .35 - .075;
}
/** Lumps, at least \`s\` metres to the tile, and otherwise as big as suits the distance. */
float fluff(vec3 D, float x, float s, float foot) {
  vec3 c = D + uChartC; vec2 p = vec2(dot(c, uChartE), dot(c, uChartN)) * ${RAD.toFixed(1)} / s;
  float l = max(log2(foot * 150. / s), 0.), i = floor(l), k = exp2(-i);
  return mix(puff(p * k + i * .377, x), puff(p * k * .5 + i * .377 + .377, x), l - i);
}
vec3 cloudLight(vec3 d, float h) {
  float m = dot(d, uKeyDir); vec3 c = uKey * through(h, m);
  if (uSun.r > .01) c += uSun * through(h, dot(d, uSunDir));
  return c * vec3(.262, .290, .322);
}
/** Colour and cover of the clouds along a ray, before any air is put in front; \`tc\` is how far off they are. */
vec4 skyCloud(vec3 rd, float t1, out float tc) {
  tc = 0.; float on = uCloud * min(uAirAmt * 2., 1.);
  if (on < .01) return vec4(0.);
  const float lo = ${CLOUD.lo.toFixed(2)}, hi = ${CLOUD.hi.toFixed(2)};
  float m = dot(rd, uUp), a, b; vec2 o = shellAt(uAlt, m, hi), i = shellAt(uAlt, m, lo);
  if (uAlt >= hi) { if (o.x < 0. || o.x > o.y) return vec4(0.); a = o.x; b = i.x > 0. && i.x < i.y ? i.x : o.y; }
  else if (uAlt <= lo) { a = i.y; b = o.y; }
  else { a = 0.; b = i.x > 0. && i.x < i.y ? i.x : o.y; }
  b = min(b, t1);
  if (b <= a) return vec4(0.);
  vec4 far = vec4(0.), near = vec4(0.); float k = smoothstep(9., 22., uAlt);
  vec3 amb = (uKey + uSun) * vec3(.050, .068, .095);
  if (k > 0.) {
    tc = min(a + (b - a) * .35, a + 40.); vec3 D = stepTo(rd, tc, mix(lo, hi, .6)), d = normalize(uUp + D);
    float away = length(D) * ${RAD.toFixed(1)}, foot = tc * 1000. * uPx, c = cover(D, away, foot);
    float th = thick(c + (fluff(D, 0., 9000., foot * 4.) - .5) * .42 + (fluff(D, .7, 2100., foot) - .5) * .22);
    vec3 l = normalize(uKeyDir - d * dot(uKeyDir, d) + 1e-5); float s = max(foot * 2.4, 5000.) / ${RAD.toFixed(1)};
    float rise = th - thick(cover(D + l * s, away + s * ${RAD.toFixed(1)}, foot)), deep = th - thick(cover(D + l * s * 5., away + s * 5. * ${RAD.toFixed(1)}, foot * 3.));
    float path = clamp((b - a) / (hi - lo) * .4, 1., 5.);
    vec3 lit = cloudLight(d, 5.) * (.80 + .20 * th) * clamp(1. + rise * 1.1 + deep * .45, .35, 1.5) + amb * smoothstep(-.15, .3, dot(d, uKeyDir));
    far = vec4(lit, 1. - pow(1. - th * .97, path)) * vec4(vec3(1.), min(on * 3., 1.));
  }
  if (k < 1.) {
    b = min(b, a + (uAlt < lo ? 70. : 34.));
    float keep = 1., sum = 0., ds = (b - a) / float(uSteps), j = .3 + .4 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); vec3 acc = vec3(0.);
    float at0 = 0.;
    for (int n = 0; n < uSteps; n++) {
      float t = a + ds * (float(n) + j), h = heightAt(uAlt, m, t), x = clamp((h - lo) / (hi - lo), 0., 1.);
      vec3 D = stepTo(rd, t, h), d = normalize(uUp + D); float away = length(D) * ${RAD.toFixed(1)}, foot = max(t * 1000. * uPx, 12.);
      float th = thick(cover(D, away, foot)) * 1.05;
      if (th < .02) continue;
      float f = fluff(D, x * .6, 5300., foot) - .5, fine = fluff(D, x * 3., 760., foot) - .5, e = f * 1.0 + fine * .42;
      float dens = clamp((th + e * smoothstep(0., .25, th) - x) * 3.4, 0., 1.) * smoothstep(0., .08, x + e * .10);
      if (dens < .01) continue;
      vec3 l = uKeyDir - d * dot(uKeyDir, d); float over = thick(cover(D + l * 1.3 / RK, away + 1500., foot)) + e * .5;
      float shade = exp(-2.1 * max(over - x, 0.) - 1.1 * max(th - x, 0.));
      vec3 lit = cloudLight(d, h) * (.22 + 1.05 * shade) + amb * (.7 + 1.1 * x) * smoothstep(-.15, .3, dot(d, uKeyDir));
      float al = 1. - exp(-dens * ds * 3.);
      acc += keep * al * lit; at0 += keep * al * t; sum += keep * al; keep *= 1. - al;
      if (keep < .02) break;
    }
    if (sum > 0.) near = vec4(acc / sum, min(sum, 1.) * min(on * 3., 1.) * smoothstep(400., 150., a));
    float tn = sum > 0. ? at0 / sum : a; tc = mix(tn, tc, k);
  }
  return mix(near, far, k);
}`;

const GROUND = /* glsl */`
${SOWING}
uniform vec4 uBrush; uniform vec4 uBrushC; uniform vec4 uHit;
uniform highp sampler2DArray uSkinA; uniform sampler2D uChalk, uGrain; uniform mediump sampler2DArray uLandC, uLandN; uniform sampler2DShadow uShadow; uniform mat4 uShadowM; uniform float uShadowOn;
${SKYCLOUD}
// What the ground's made of, close to: crumbly soil, small leaves, stones, dry sand, wet sand, straw. Each is a
// photograph divided by its own average, so that it changes how things look near you and nothing further off.
const vec3 LAND[6] = vec3[6](vec3(.194, .121, .058), vec3(.138, .099, .038), vec3(.103, .079, .049), vec3(.227, .174, .110), vec3(.152, .119, .075), vec3(.169, .118, .072));
void strew(int s, float w, vec3 base, vec2 p, vec2 q, vec4 dp, vec4 dq, float pick, float near, inout vec4 sum, inout vec3 lean) {
  w -= .06; if (w <= 0.) return; // (they come to one between them, so there's always something left)
  vec3 c = vec3(1.); vec3 n = vec3(0., 0., .5); float h = .5;
  if (near > 0.) {
    // Two sizes of the same thing, in patches, and mostly only one of them has to be looked up.
    float z = float(s), pk = (pick - .5) * 2.6 + .5; bool A = pk < .84, B = pk > .16; vec4 a = vec4(0.), b = a; vec3 na = vec3(.5), nb = na;
    if (A) { a = textureGrad(uLandC, vec3(p, z), dp.xy, dp.zw); na = textureGrad(uLandN, vec3(p, z), dp.xy, dp.zw).xyz; }
    if (B) { b = textureGrad(uLandC, vec3(q, z), dq.xy, dq.zw); nb = textureGrad(uLandN, vec3(q, z), dq.xy, dq.zw).xyz; }
    float k = A && B ? smoothstep(.34, .66, pk + (nb.z - na.z) * .35) : A ? 0. : 1.; vec2 la = na.xy * 2. - 1., lb = nb.xy * 2. - 1.; lb = vec2(lb.x * .8 + lb.y * .6, lb.y * .8 - lb.x * .6);
    c = mix(vec3(1.), mix(a.rgb, b.rgb, k) / LAND[s], near); n = vec3(mix(la, lb, k) * near, mix(na.z, nb.z, k)); h = mix(.5, n.z, near);
  }
  w *= exp2((h - .5) * 5.); sum += vec4(base * c, 1.) * w; lean += vec3(n.xy, h) * w;
}
// The same roughness at any distance: whichever size of it suits how far off you are.
vec4 detail(vec2 p, float foot, float wide) {
  float l = log2(max(foot, 2e-4) * wide), i = floor(l), f = l - i, s = exp2(-i); vec2 x = dFdx(p) * s, y = dFdy(p) * s;
  vec4 a = textureGrad(uGrain, p * s + i * .377, x, y), b = textureGrad(uGrain, p * s * .5 + (i + 1.) * .377, x * .5, y * .5);
  return mix(a, b, f);
}
float line(float x, float every, float w, float foot) { float f = abs(fract(x / every - .5) - .5) * every; return smoothstep(w + foot, w - foot * .5, f) * min(1., w * 2. / foot); }
// Somebody working late, every so often. Never smaller than a dot, only dimmer.
float lamps(vec2 p, float cell, float some, float foot) {
  vec2 i = floor(p / cell), f = p - i * cell; vec3 h = hash33(ivec3(ivec2(i), int(cell)));
  float r = max(cell * .035, foot * .8), d = length(f - (h.xy * .7 + .15) * cell);
  return smoothstep(r, r * .3, d) * step(1. - some, h.z) * clamp(cell * .10 / foot, .0, 1.);
}
void main() {
  float H = halfOf(uK); vec2 q = inLevel(uK, vD);
  if (uK > int(uRange.x)) { vec2 p = abs(inLevel(uK - 1, vD)); if (max(p.x, p.y) < halfOf(uK - 1) * .90) discard; }
  float dist = length(vV); vec3 v = -vV / dist, rd = -v, d = normalize(uUp + vD);
  float foot = sqrt(max(length(dFdx(vChart)) * length(dFdy(vChart)), 1e-8));
  float edge = uK < int(uRange.y) ? smoothstep(.70, .90, max(abs(q.x), abs(q.y)) / H) : 0.;
  vec4 M = texture(uMap, tileUv(uK, q));
  float own_ = M.z;
  if (edge > 0.) M = mix(M, texture(uMap, tileUv(uK + 1, inLevel(uK + 1, vD))), edge);
  float sharp = max(min(length(dFdx(vChart)), length(dFdy(vChart))) * 1.3, foot * .55);
  vec3 own = uOwn * d, ox = dFdx(own), oy = dFdy(own); vec2 cx = dFdx(vChart), cy = dFdy(vChart);
  vec4 g1 = detail(vChart, sharp, 190.), g2 = detail(vChart.yx + 917., foot, 110.), g3 = mottle(vChart, cx, cy, own, ox, oy);
  // And up close, what it's actually made of.
  float fine = smoothstep(.55, .12, sharp); vec2 fx = dFdx(vFine), fy = dFdy(vFine);
  vec2 fp = vFine / 2.3, fq = vec2(vFine.x * .8 - vFine.y * .6, vFine.x * .6 + vFine.y * .8) / 7.36; vec4 dp = vec4(fx, fy) / 2.3, dq = vec4(fx.x * .8 - fx.y * .6, fx.x * .6 + fx.y * .8, fy.x * .8 - fy.y * .6, fy.x * .6 + fy.y * .8) / 7.36;
  float h = uK < 8 ? vH.x : M.z, S = uSea * uRaise, wet = vH.y, up = uK < 8 ? vH.z : M.z * uRaise;
  vec3 E = uLE[uK], N = uLN[uK]; vec2 sl = M.xy * uRaise; float grassy = 1., sandy = 0.;
  vec2 st = inSite(vD); float site = smoothstep(420., 90., length(st));
  if (site > 0.) {
    vec4 t = texture(uSiteTone, clamp(st / 192. + .5, .002, .998)); float in_ = step(max(abs(st.x), abs(st.y)), 95.);
    sl = mix(sl, t.xy * in_, site); grassy = mix(1., mix(1., t.z, in_), site); sandy = t.w * in_ * site;
  }
  // Whether this is a hollow or a brow, going by the same ground seen more broadly.
  float rel = 0.;
  if (uK < 8) rel = (uK < 7 ? M.z : own_) * uRaise * (1. - site);
  else if (uRock > 0. && uK + 2 <= int(uRange.y)) {
    float z1 = texture(uMap, tileUv(uK + 1, inLevel(uK + 1, vD))).z, z2 = texture(uMap, tileUv(uK + 2, inLevel(uK + 2, vD))).z, t = halfOf(uK) * 2. / uRes;
    rel = clamp((M.z - z2) * uRaise / (t * .55 + 1.) + (M.z - z1) * uRaise / (t * .30 + 1.), -1., 1.) * (1. - site);
  }
  float steep = length(sl), high = smoothstep(25., 500., uAlt);
  vec3 tilt = E * sl.x + N * sl.y, bump = E * ((g1.r - .5) + (g2.g - .5) * .6) + N * ((g1.g - .5) + (g2.r - .5) * .6);
  vec3 pits = vec3(0.); float hollow = 1.;

  // --- the plates, bolted on over the works
  float front = 9., a = 0.;
  if (uRock <= 0.) front = -1.;
  else if (uRock < 1.) { a = acos(clamp(dot(d, uFrom), -1., 1.)); front = uRock * uRock * 3.7 - a + ((g3.r - .5) * .05 + (wet - .5) * .05) * smoothstep(0., .05, uRock); }
  float home_ = 0., rock = smoothstep(0., .02, front); vec3 base = vec3(0.), glow = vec3(0.), nrm = d; float rgh = .92, met = 0.;
  if (rock < 1.) {
    vec2 big = plates(d * 4.6 + uSeedO), mid = plates(d * 31. + uSeedO.yzx);
    float seam = big.x, on = step(big.y, uPlates), missing = step(mid.y, .10 + .5 * smoothstep(.10, .03, seam)) * step(big.y, .92); on *= 1. - missing;
    float tone = fract(big.y * 13.7), tone2 = fract(mid.y * 7.7), join = smoothstep(.020, .010, seam), flange = smoothstep(.075, .060, seam);
    vec2 p = vChart; float grid = max(line(p.x, 96e3, 700., foot), line(p.y, 96e3, 700., foot)), small = max(line(p.x, 12e3, 160., foot), line(p.y, 12e3, 160., foot));
    vec3 cell = hash33(ivec3(ivec2(floor(p / 12e3)), 5)), cell2 = hash33(ivec3(ivec2(floor(p / 96e3)), 9));
    vec3 primer = mix(vec3(.175, .054, .034), vec3(.225, .088, .050), g3.r) * (.72 + .5 * tone);
    // Old paint looks like old paint however near you get to it, so the same scan does for a mile of it or a yard.
    float sl = log2(max(sharp, 2.5e-3) * 700.), si = floor(sl), sf = smoothstep(0., 1., sl - si); vec2 sq = p + (cell2.xy - .5) * 7e4, sx = dFdx(p), sy = dFdy(p); float sa = exp2(-si), sb = sa * .5;
    vec3 wear = mix(textureGrad(uSkinA, vec3(sq * sa, 0.), sx * sa, sy * sa).rgb, textureGrad(uSkinA, vec3(sq.yx * sb + .37, 0.), sx.yx * sb, sy.yx * sb).rgb, sf);
    primer = mix(primer, vec3(.15, .17, .18), step(.74, tone)); primer = mix(primer, vec3(.27, .20, .10), step(.95, tone) + step(.90, tone2) * .7);
    primer *= (.78 + .34 * tone2) * (.86 + .28 * cell2.y) * mix(1., .72 + .5 * cell.x, .6 * smoothstep(9e3, 2e3, foot)) * (.62 + .7 * g2.g) * mix(1., .55, flange) * (1. - .5 * grid) * (1. - .4 * small * smoothstep(3e3, 300., foot)) * mix(.5, 1., smoothstep(.0, .02, mid.x));
    float bare = smoothstep(.40, .85, wear.g * .55 + g2.b * .30 + g3.g * .35); primer *= .66 + .68 * wear.r;
    // Sheets, welded edge to edge by somebody with a great deal of time.
    vec3 sheet = hash33(ivec3(ivec2(floor(p / vec2(48., 24.))), 21)); float weld = max(line(p.x, 48., .09, foot), line(p.y, 24., .09, foot)) * smoothstep(6., 1.5, foot), near_ = smoothstep(24., 6., foot);
    primer *= mix(1., (.72 + .5 * sheet.x) * (1. - .6 * weld), near_); primer = mix(primer, mix(vec3(.105, .052, .028), vec3(.092, .088, .082), smoothstep(.45, .7, cell2.z)) * (.5 + .9 * wear.r), bare * .7);
    vec2 e = vec2(atan(d.x, d.z) / 6.2831853 + .5, asin(clamp(d.y, -1., 1.)) / 3.1415927 + .5); float fy = fwidth(e.y);
    primer = mix(primer, vec3(.66, .64, .58), textureGrad(uChalk, e, vec2(fy * .5, 0.), vec2(0., fy)).r * smoothstep(.95, .8, abs(d.y)) * (.5 + .4 * g2.r));
    float vein = smoothstep(.35, .75, g3.g) * .6 + g1.b * .5 + g2.b * .3; vec3 fire = vec3(0.);
    // Before the middle's lit you can see right in: frames, and whatever's holding up the frames.
    float ribs = max(line(p.x, 190e3, 5200., foot), line(p.y, 190e3, 5200., foot)), struts = max(line(p.x + p.y, 95e3, 1300., foot), line(p.x - p.y, 95e3, 1300., foot));
    vec3 hull = mix(vec3(.0075, .0072, .0074) * (.5 + wear.r + g3.g), vec3(.036, .034, .031) * (.25 + 1.5 * wear.r) * (.6 + .8 * cell2.x), max(ribs, struts * .45) * (1. - uHeat)); hull *= smoothstep(.0, .05, seam) * .7 + .3;
    if (uHeat > 0. && on < .5) {
      // Once it is, it gets a skin on it: nearly black, cracked, and still going underneath.
      vec3 wa = vec3(g3.rgb - .5) * .035 + (g2.rgb - .5) * .012; vec2 raft = plates((d + wa) * 21. + uSeedO), chip = plates((d + wa) * 74. + uSeedO); float fine = exp(-abs(g1.g - .5) * 26.) * smoothstep(9e3, 900., foot);
      float warm = smoothstep(.50, 1.05, vein) * (.45 + .55 * raft.y), split = exp(-raft.x * mix(34., 9., warm)) + .45 * warm * exp(-chip.x * 18.) + fine * .5 * warm, heat = clamp(split * (.35 + 1.1 * warm) + warm * warm * .30, 0., 1.3);
      fire = vec3(.020, .012, .010) + vec3(4.4, .50, .036) * heat * heat + vec3(6., 3.3, .95) * pow(heat, 5.);
    }
    glow = fire * uHeat * (1. - on) + vec3(3.2, .62, .08) * uHeat * join * on * .35;
    base = mix(hull, primer, on); nrm = normalize(d + bump * .10 * on); rgh = mix(.93, .42 + .5 * wear.b, on); met = (.12 + .4 * bare) * on;
    // Camps, cranes and whole towns of riveters: this is what a world looks like with the night shift on it.
    float busy = smoothstep(.42, .70, g3.b) * (.25 + 1.2 * flange) + .18, crew = lamps(p, 26e3, .55 * busy, foot) * 1.3 + lamps(p + 7e3, 9e3, .6 * busy, foot) + lamps(p, 2600., .5 * busy, foot) * .8 + lamps(p, 400., .4 * busy, foot) * .6;
    float road = max(line(p.x + p.y * .13, 210e3, 260., foot), line(p.y - p.x * .09, 260e3, 260., foot));
    glow += vec3(1., .56, .22) * (crew * 2.6 + road * .55) * on * uLamps;
  }

  // --- bare rock
  if (rock > 0.) {
    float calmer = mix(1., .42, smoothstep(60., 900., foot)); g1 = mix(vec4(.5), g1, calmer); g2 = mix(vec4(.5), g2, calmer);
    vec3 stone = mix(vec3(.155, .112, .080), vec3(.31, .245, .180), g3.r * .5 + wet * .5);
    stone = mix(stone, vec3(.36, .255, .155), smoothstep(.55, .25, wet) * .55); // the dry parts
    stone = mix(stone, vec3(.125, .108, .100), smoothstep(.22, .75, steep) * .85);
    stone = mix(stone, vec3(.27, .255, .24), smoothstep(2200., 5200., h) * .6);
    float band = smoothstep(.35, .65, fract(up / 74. + g1.r * .8)) * smoothstep(.45, .95, steep) * smoothstep(60., 6., foot);
    stone *= (.62 + .76 * g1.g) * (.80 + .40 * g3.b) * (1. - .28 * band) * (1. + .42 * rel);
    glow = mix(glow, vec3(0.), rock) + vec3(3.4, .8, .13) * uHeat * exp(-abs(front - .01) * 55.) * step(.001, uRock) * step(uRock, .999) * (.5 + g2.r);

    // --- sea level, and what's just above it
    float dh = up - S, wetOn = step(.5, uWet), beach = wetOn * smoothstep(26. + foot * .02, 2., dh) * smoothstep(.35, .08, steep) * step(site, .5);
    float shore = max(beach * .8, sandy), damp = max(smoothstep(.62, .95, wet) * .5, shore * smoothstep(1.6, .3, dh)) * (1. - high); vec3 sand = vec3(.42, .345, .235) * (.8 + .4 * g1.r) * mix(1., .72, smoothstep(30., 6., uAlt));

    // --- whatever's been sown
    float kind; vec4 sw = sowing(d, wet, h, steep, dh, g3.rgb, vec2(g1.b, g2.b), rel, kind); vec3 gc = sw.rgb; float gr = sw.a * grassy;
    // Woods, from far enough off that they're only a darkness on the hills.
    float wood = woods(own, ox, oy, wet) * smoothstep(.25, 1.4, foot * .5 + dist * .0012) * (1. - site);
    // Tufts and stones too small to be anything but grain, however far off that starts.
    float speck = .5; vec2 tilted = vec2(0.);
    if (sharp < 9.) {
      float l = log2(max(sharp, 2.5e-3) * 190.), i = floor(l), s = exp2(-i) / 1.9, z = gr > .5 ? 5. : 2.; vec2 p = vChart * s + i * .377, x = dFdx(vChart) * s, y = dFdy(vChart) * s;
      vec3 a = mix(textureGrad(uLandN, vec3(p, z), x, y).xyz, textureGrad(uLandN, vec3(p * .5 + .19, z), x * .5, y * .5).xyz, l - i); float k = smoothstep(9., 2., sharp) * smoothstep(.003, .02, sharp);
      speck = mix(.5, a.z, k); tilted = (a.xy * 2. - 1.) * k;
    }
    stone *= .74 + .52 * speck; gc *= .30 + 1.40 * speck; tilted *= gr > .5 ? .7 : .38;
    gc *= (.60 + .66 * g1.g) * (1. + .40 * rel) * mix(1., .50 + .35 * g2.g, wood);
    // Laid down in heaps rather than blended: whichever stands proudest shows.
    float pebbly = clamp(smoothstep(.50, .78, g3.b * .6 + g2.b * .4) * .8 + smoothstep(.35, .8, steep) * .6, 0., 1.), old = smoothstep(.35, .75, g3.r * .5 + g1.b * .5), pick = g2.r * .75 + g1.r * .25;
    float bare = (1. - shore) * (1. - gr * .93), wetter = shore * smoothstep(1.3, .5, dh); vec4 sum = vec4(0.); vec3 lean = vec3(0.);
    strew(0, bare * (1. - pebbly), stone, fp, fq, dp, dq, pick, fine, sum, lean);
    strew(2, bare * pebbly, stone * vec3(.90, .93, .97), fp, fq, dp, dq, pick, fine, sum, lean);
    strew(3, (shore - wetter) * (1. - gr * .93), sand, fp, fq, dp, dq, pick, fine, sum, lean);
    strew(4, wetter * (1. - gr * .93), sand * .55, fp, fq, dp, dq, pick, fine, sum, lean);
    strew(1, gr * .93 * (1. - old * .6), gc, fp, fq, dp, dq, pick, fine, sum, lean);
    strew(5, gr * .93 * old * .6, mix(gc, dot(gc, vec3(.4, .5, .1)) * vec3(1.45, 1.08, .62), .55 * smoothstep(30., 6., uAlt)), fp, fq, dp, dq, pick, fine, sum, lean);
    sum.a = max(sum.a, 1e-4); stone = sum.rgb / sum.a; lean /= sum.a; hollow = mix(1., .45 + .85 * lean.z, fine); stone *= mix(1., .62, damp);
    pits = (uChartE * lean.x + uChartN * lean.y) * 1.1; rgh = mix(rgh, .46, damp * (1.2 - lean.z * .5));
    nrm = normalize(d - tilt * mix(1., 5., high) + bump * (.22 + .35 * min(steep, 1.)) * mix(1., .45, fine) + pits + uChartE * tilted.x + uChartN * tilted.y);

    // --- and once there's somebody to do it, somebody's divided it up and argued about the edges
    if (uFolk.z > 0.) {
      home_ = smoothstep(1400., 200., h) * smoothstep(3., 16., dh) * smoothstep(.42, .14, steep) * smoothstep(.88, .78, abs(dot(d, uPole))) * smoothstep(.40, .56, g3.b * .45 + g3.g * .25 + wet * .35 + .10 * exp(-max(dh, 0.) / 90.));
      home_ = max(home_, smoothstep(9e3, 2e3, length(st)) * smoothstep(2., 9., dh) * smoothstep(.5, .2, steep));
      float tilled = home_ * uFolk.z * smoothstep(150., 260., length(st)) * (1. - wood * .8);
      if (tilled > .01) {
        vec2 fp2 = vec2(vChart.x * .92 - vChart.y * .39, vChart.x * .39 + vChart.y * .92) + (g2.rg - .5) * 14.; float fine2 = smoothstep(420., 60., foot);
        vec2 cell_ = plates(vec3(fp2 / vec2(210., 150.), 3.)); float hedge = smoothstep(.035 + foot * .004, .012, cell_.x) * fine2, rows_ = .5 + .5 * sin(fp2.x * (cell_.y > .5 ? 1.9 : .4) + fp2.y * (cell_.y > .5 ? .3 : 1.7)); rows_ = mix(.5, rows_, smoothstep(.9, .2, foot));
        vec3 crop = cell_.y < .22 ? vec3(.235, .175, .062) : cell_.y < .40 ? vec3(.115, .070, .040) : cell_.y < .55 ? gc * vec3(1.5, 1.3, .8) + vec3(.03, .03, .0) : cell_.y < .66 ? vec3(.30, .25, .03) : gc * (.75 + .7 * fract(cell_.y * 7.3)) + .012;
        crop = mix(mix(gc, vec3(.17, .14, .055), .45), crop, fine2) * (.72 + .56 * rows_) * (.75 + .5 * g1.g);
        stone = mix(stone, mix(crop, gc * .28, hedge), tilled * (hedge > .1 ? 1. : .82));
      }
    }

    // --- snow, on whatever is high enough or far enough round the top
    float cold = smoothstep(3300., 4700., h + (g3.r - .5) * 1700. + (g1.r - .5) * 300.) + smoothstep(.86, .95, abs(dot(d, uPole)) + (wet - .5) * .10 + (g3.g - .5) * .05);
    stone = mix(stone, vec3(.76, .81, .88), clamp(cold, 0., 1.) * uSnow * smoothstep(1.15, .55, steep));

    // --- water
    float water = wetOn * smoothstep(foot * .02 + .06, -foot * .02 - .06, dh) * step(site, .5), deep = 1. - exp(min(dh, 0.) / 210.);
    if (water > 0.) {
      vec3 sea = mix(uShallow * .80, uDeep, deep); sea = mix(sea, vec3(.42, .345, .235) * uShallow * 2.4, exp(min(dh, 0.) / 9.) * .7);
      sea = mix(sea, sea * vec3(.72, .92, .90), (g3.r - .3) * .8);
      vec2 w = vChart; vec4 w1 = detail(w + uTime * vec2(1.7, .9), sharp, 170.), w2 = detail(w.yx - uTime * vec2(.9, 1.3), sharp, 110.);
      vec4 s1 = scuff(w / 53. + uTime * vec2(.021, .013), cx / 53., cy / 53.), s2 = scuff(w.yx / 11. - uTime * vec2(.05, .07), cx.yx / 11., cy.yx / 11.), s3 = scuff(w / 610. + uTime * .004, cx / 610., cy / 610.);
      float calm = smoothstep(4000., 20., foot * 900.), ice = smoothstep(.90, .955, abs(dot(d, uPole)) + (wet - .5) * .10 + (g3.g - .5) * .05) * uSnow;
      float foam = smoothstep(.62, .80, g1.r + .35 * sin(dh * 1.9 + uTime * .7)) * smoothstep(-3.5, -.2, dh) * smoothstep(20., 1., foot);
      sea = mix(mix(sea, vec3(.80, .85, .85), foam * .7), vec3(.70, .78, .86), ice);
      stone = mix(stone, sea, water); nrm = normalize(mix(nrm, d + (E * (w1.r + w2.g - 1. + (s1.r + s2.g + s3.b - 1.5) * .9) + N * (w1.g + w2.r - 1. + (s1.g + s2.r + s3.r - 1.5) * .9)) * mix(mix(.05, .012, smoothstep(60., 900., foot)), .22, calm), water)); rgh = mix(rgh, mix(mix(.30, .44, smoothstep(60., 900., foot)), .16, calm) + ice * .6, water);
    }
    base = mix(base, stone, rock); met *= 1. - rock;
  }

  // --- light
  float mk = dot(d, uKeyDir), hk = max(up, 0.) / 1000., cl = 0.;
  if (uAirAmt * uCloud > .01) cl = shadeOf(vD, length(vD) * ${RAD.toFixed(1)}, foot);
  float lit = 1.;
  if (uShadowOn > .5 && dist < 60.) {
    vec4 s = uShadowM * vec4(uEye + vV + nrm * .05, 1.); vec3 c = s.xyz / s.w; float far = smoothstep(26., 20., dist);
    if (all(greaterThan(c, vec3(.002))) && all(lessThan(c, vec3(.998)))) { float t = 0.; for (int i = 0; i < 4; i++) t += texture(uShadow, vec3(c.xy + vec2(float(i % 2) - .5, float(i / 2) - .5) * .0011, c.z - .0009)); lit = mix(1., t * .25, far); }
  }
  vec3 light = uKey * through(hk, mk) * max(dot(nrm, uKeyDir), 0.) * smoothstep(-.02, .10, mk + .02) * (1. - .80 * cl) * lit * mix(1., hollow, .35), spec = vec3(0.);
  float shin = exp2(10.5 - 9.5 * rgh); vec3 hv = normalize(uKeyDir + v);
  spec += uKey * through(hk, mk) * pow(max(dot(nrm, hv), 0.), shin) * (shin + 8.) * .035 * smoothstep(0., .1, mk) * (1. - cl) * lit;
  if (uSun.r > .01) {
    float ms = dot(d, uSunDir); vec3 T = uSun * through(hk, ms) * (1. - .7 * cl);
    light += T * max(dot(nrm, uSunDir), 0.) * smoothstep(-.02, .10, ms + .02); spec += T * pow(max(dot(nrm, normalize(uSunDir + v)), 0.), shin) * (shin + 8.) * .035 * smoothstep(0., .1, ms);
  }
  float day = smoothstep(-.12, .45, mk), fr = pow(1. - max(dot(nrm, v), 0.), 5.) * (1. - rgh * .7), skyv = .55 + .45 * dot(nrm, d);
  vec3 sky = uKey * vec3(.045, .078, .135) * day * uAirAmt * (1. + .5 * cl) * (1. + .9 * smoothstep(.5, .06, mk) * smoothstep(60., 4., uAlt)), fill = (mix(uFill * .30, uFill * .06, uAirAmt) + sky * skyv) * hollow;
  vec3 f0 = mix(vec3(.03), base, met), c = base * (light * .318 + fill * mix(.6, 1., g1.b) * (1. + .35 * min(rel, 0.))) * (1. - met * .5) + spec * mix(f0, vec3(1.), fr) * (1. - rgh) * 1.2 + sky * 2.6 * fr * (1. - rgh);
  c += glow * uLamps;
  c += base * glowAt(st) * (.55 + .45 * hollow);
  // Towns, and the roads between them. You can't see who's in, only that somebody is.
  float dark_ = smoothstep(.04, -.10, mk) * uFolk.x;
  if (dark_ > 0. && rock > 0.) {
    float land_ = smoothstep(.5, 6., up - S), live = home_ > 0. || uFolk.z > 0. ? home_ : 0.; vec3 wob = own + (g3.rgb - .5) * .012; float near2 = smoothstep(330., 700., length(st));
    vec2 net = plates(wob * 17. + 3.1), small2 = foot < 9e3 ? plates(wob * 88. + 1.7) : vec2(1.);
    float road2 = exp(-net.x * 85.) + .55 * exp(-small2.x * 60.) * smoothstep(9e3, 3e3, foot), town2 = smoothstep(.50, .80, g3.b * .55 + g3.r * .45 + .22 * exp(-max(up - S, 0.) / 70.)), busy2 = land_ * live * (.05 + town2 * town2 * 1.25 + road2 * .55) * uFolk.x;
    vec2 lp = vChart; float l1 = lamps(lp, 21e3, .62 * busy2, foot) * 1.6 + lamps(lp + 7e3, 7600., .62 * busy2, foot) * 1.2 + lamps(lp, 2300., .55 * busy2, foot) + lamps(lp + 90., 610., .5 * busy2, foot) * .8 + (foot < 30. ? lamps(lp, 140., .24 * busy2, foot) * .7 : 0.);
    float haze_ = busy2 * smoothstep(900., 9e3, foot) * (.05 + .30 * town2 * town2), cold2 = step(.80, fract(small2.y * 9.1 + net.y * 3.3));
    c += mix(vec3(1., .57, .20), vec3(.66, .86, 1.), cold2 * .8) * (l1 * 1.15 + haze_) * dark_ * near2 * mix(.55, 1., smoothstep(200., 4e3, foot));
  }
  // Where the long arm is pointing, chalked on in light.
  if (uBrush.w > 0.) {
    vec3 q = vD - uBrush.xyz; float r = length(q) / uBrush.w, w = max(fwidth(r) * 1.4, .006), a = atan(dot(q, uChartE), dot(q, uChartN)) / 6.2831853;
    float ring = smoothstep(w * 2., w * .5, abs(r - 1.)), dash = smoothstep(w * 2., w * .6, abs(r - 1.09)) * step(.5, fract(a * 24. + uTime * .06)), mid = smoothstep(w * 2.5, w, r) , in_ = smoothstep(1., .0, r) * (r < 1. ? 1. : 0.);
    c += uBrushC.rgb * (ring * 1.5 + dash * .9 + mid * 1.2 + in_ * (.04 + uBrushC.a * (.10 + .30 * pow(.5 + .5 * cos((r * 4. - uTime * 1.6) * 6.2831853), 6.))));
  }
  // Something has just landed.
  if (uHit.w > 0.) {
    float r = length(vD - uHit.xyz) * ${(RAD / 1000).toFixed(1)}, t = uHit.w;
    c += vec3(9., 4.2, 1.2) * exp(-r * r / (40. + t * 90.) / 60.) * exp(-t * 1.6) + vec3(1.6, 1.1, .7) * (1. - smoothstep(0., 60. + t * 60., abs(r - t * 420.))) * exp(-t * 1.5);
  }

  // --- and all the air between
  vec3 add, keep; float km = dist / 1000.; airAlong(rd, km, add, keep); c = c * keep + add;
  if (uAlt * 1000. > up) {
    float tc; vec4 cc = skyCloud(rd, km, tc);
    if (cc.a > .003) { if (uAlt < 70.) airAlong(rd, tc, add, keep); c = mix(c, cc.rgb * keep + add, cc.a); }
  }
  col = vec4(c, 1.);
}`;

const quadVS = 'void main() { gl_Position = vec4(position.xy, 0., 1.); }';

export class Planet {
  constructor(renderer, tier, site) {
    this.renderer = renderer;
    this.res = tier.map;
    this.cells = tier.cells;
    this.site = site; // an Anchor: the one place that has been levelled off
    this.shape = new Shape(1, 1, site.d);
    this.drawn = 0; // goes up whenever a mark changes, so that the maps know they're out of date
    this.levels = Array.from({ length: LEVELS }, () => ({ a: null }));
    this.range = [0, 0];
    this.eye = { c: [...site.d], alt: 1e6 };

    const size = this.res * TILES, rt = (filter) => new T.WebGLRenderTarget(size, size, { type: T.HalfFloatType, format: T.RGBAFormat, depthBuffer: false, minFilter: filter, magFilter: filter, generateMipmaps: false });
    this.raw = rt(T.NearestFilter);
    this.map = rt(T.LinearFilter);
    this.scene = new T.Scene();
    this.cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new T.Mesh(new T.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
    this.marks = new T.DataTexture(new Float32Array(MARKS * 16), 4, MARKS, T.RGBAFormat, T.FloatType);
    this.shaper = new T.ShaderMaterial({
      glslVersion: T.GLSL3, depthTest: false, depthWrite: false,
      uniforms: {
        uOI: { value: new Int32Array(OCTAVES * 3) }, uOF: { value: new Float32Array(OCTAVES * 3) }, uOK: { value: new Array(OCTAVES).fill(1) }, uSeedO: { value: new T.Vector3() }, uStyle: { value: new T.Vector4() },
        uW0: { value: new T.Vector3() }, uWJ: { value: new T.Matrix3() }, uWH: { value: [new T.Matrix3(), new T.Matrix3(), new T.Matrix3()] }, uBent: { value: 0 },
        uD: { value: new T.Vector3() }, uE: { value: new T.Vector3() }, uN: { value: new T.Vector3() }, uHalf: { value: 1 }, uOrigin: { value: new T.Vector2() }, uRes: { value: this.res },
        uMarks: { value: this.marks }, uMarkN: { value: 0 }, uSpare: { value: new T.Vector3() },
      },
      vertexShader: quadVS,
      fragmentShader: `precision highp float; precision highp int; out vec4 col; uniform vec3 uD, uE, uN; uniform float uHalf, uRes; uniform vec2 uOrigin; ${NOISE} ${SHAPE.replace('uniform ivec3 uOI', 'uniform highp ivec3 uOI')}
        void main() {
          vec2 q = ((gl_FragCoord.xy - uOrigin) / uRes * 2. - 1.) * uHalf; float l = length(q), t = min(l / ${RAD.toFixed(1)}, 3.1);
          vec3 a = l > 0. ? (uE * q.x + uN * q.y) / l : vec3(0.); float s = sin(t * .5);
          vec3 D = a * sin(t) - uD * 2. * s * s, d = normalize(uD + D);
          float h = height(D, d), hi = floor(h / 8.) * 8.;
          float wet = fbm(d * 3.4 + uSeedO.yxz, 6) * 1.25 + .5;
          col = vec4(hi, h - hi, wet, cloud(D, d));
        }`,
    });
    this.sloper = new T.ShaderMaterial({
      glslVersion: T.GLSL3, depthTest: false, depthWrite: false,
      uniforms: { uRaw: { value: this.raw.texture }, uOrigin: { value: new T.Vector2() }, uRes: { value: this.res }, uHalf: { value: 1 } },
      vertexShader: quadVS,
      fragmentShader: `precision highp float; precision highp int; out vec4 col; uniform highp sampler2D uRaw; uniform vec2 uOrigin; uniform float uRes, uHalf;
        float H(ivec2 p) { vec4 v = texelFetch(uRaw, ivec2(uOrigin) + clamp(p, ivec2(0), ivec2(int(uRes) - 1)), 0); return v.x + v.y; }
        // Up on a brow or down in a hollow, for the near ones. (Metres won't fit in here finely enough.)
        float brow(ivec2 p, int s) { return H(p) - (H(p + ivec2(s, 0)) + H(p - ivec2(s, 0)) + H(p + ivec2(0, s)) + H(p - ivec2(0, s))) * .25; }
        void main() {
          ivec2 p = ivec2(gl_FragCoord.xy - uOrigin); float k = uRes / (uHalf * 4.), t = uHalf * 2. / uRes; vec4 v = texelFetch(uRaw, ivec2(uOrigin) + p, 0);
          col = vec4((H(p + ivec2(1, 0)) - H(p - ivec2(1, 0))) * k, (H(p + ivec2(0, 1)) - H(p - ivec2(0, 1))) * k, uHalf < ${half(7.5).toFixed(1)} ? clamp(brow(p, 3) / (t * .9 + .04) + brow(p, 9) / (t * 3. + .12), -1., 1.) : v.x + v.y, v.w);
        }`,
    });

    const V = (n) => Array.from({ length: n }, () => new T.Vector3());
    this.sown = Array.from({ length: DOTS }, () => ({ d: [0, 1, 0], r: 0 }));
    this.siteMap = blank(T.FloatType, T.NearestFilter);
    this.siteTone = blank(T.HalfFloatType, T.LinearFilter);
    this.from = [...site.d];
    this.u = {
      uPlates: { value: 0.72 }, uHeat: { value: 0 }, uRaise: { value: 0 }, uRock: { value: 0 }, uSea: { value: 0 }, uWet: { value: 0 }, uAirAmt: { value: 0 }, uHazy: { value: 1 },
      uCloud: { value: 0 }, uSnow: { value: 0 }, uFrom: { value: new T.Vector3() }, uFront: { value: new T.Vector3() }, uPole: { value: new T.Vector3(0, 1, 0) }, uSeedO: { value: new T.Vector3() },
      uDeep: { value: new T.Vector3(...DYES[0].deep) }, uShallow: { value: new T.Vector3(...DYES[0].shallow) },
      uSown: { value: V(DOTS) }, uSownA: { value: V(DOTS) }, uSownB: { value: V(DOTS) }, uSownR: { value: new Array(DOTS).fill(0) }, uSownK: { value: new Array(DOTS).fill(0) },
      uLE: { value: V(LEVELS) }, uLN: { value: V(LEVELS) }, uLC: { value: V(LEVELS) }, uRange: { value: new T.Vector2() }, uRes: { value: this.res },
      uMap: { value: this.map.texture }, uRaw: { value: this.raw.texture }, uGrunge: { value: TEX.grunge }, uSkinA: SKINS.uSkinA, uLandC: { value: scanStack('land-ground-c', 6, { flat: [118, 97, 70], srgb: true }) }, uLandN: { value: scanStack('land-ground-n', 6, { flat: [128, 128, 128] }) }, uGrain: { value: TEX.grain }, uChalk: { value: (TEX.chalk ??= chalk()) },
      uSiteE: { value: new T.Vector3() }, uSiteN: { value: new T.Vector3() }, uSiteC: { value: new T.Vector3(9, 9, 9) }, uSiteH: { value: 0 }, uSiteMap: { value: this.siteMap }, uSiteTone: { value: this.siteTone },
      uChartE: { value: new T.Vector3() }, uChartN: { value: new T.Vector3() }, uChartC: { value: new T.Vector3() }, uChartF: { value: new T.Vector2() }, uOwn: { value: new T.Matrix3() }, uUp: { value: new T.Vector3(0, 1, 0) }, uAlt: { value: 1000 }, uFar: { value: 0 },
      uKeyDir: { value: new T.Vector3() }, uSunDir: { value: new T.Vector3() }, uKey: LIGHT.uKey, uSun: LIGHT.uSun, uFill: LIGHT.uFill, uTime: AIR.uTime, uLamps: AIR.uLamps,
      uShadow: { value: null }, uShadowM: { value: new T.Matrix4() }, uShadowOn: { value: 0 }, uEye: { value: new T.Vector3() }, uPx: { value: 0.001 }, uSteps: { value: tier.steps },
      uGlows: { value: Array.from({ length: GLOWS }, () => new T.Vector4()) }, uGlowC: { value: new T.Vector3() }, uFolk: { value: new T.Vector3() },
      uBrush: { value: new T.Vector4() }, uBrushC: { value: new T.Vector4(1, 0.7, 0.3, 0) }, uHit: { value: new T.Vector4() },
    };
    this.chart = new Anchor(site.d);
    this.build();
  }

  build() {
    const n = this.cells, pos = [], idx = [];
    for (let j = 0; j <= n / 2; j++) for (let i = 0; i <= n / 2; i++) pos.push(i / n * 2, j / n * 2, 0);
    for (let j = 0; j < n / 2; j++) for (let i = 0; i < n / 2; i++) {
      const p = j * (n / 2 + 1) + i, q = p + n / 2 + 1;
      idx.push(p, p + 1, q + 1, p, q + 1, q);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.boundingSphere = new T.Sphere(new T.Vector3(), 1);
    const vertexShader = `precision highp float; precision highp int; ${MAPS} ${BITS}
      uniform int uK; uniform vec2 uQuad; uniform float uAlt; uniform vec3 uUp, uChartE, uChartN, uChartC;
      varying vec3 vV; varying vec3 vD; varying vec3 vH; varying vec2 vChart; varying vec2 vFine; uniform vec2 uChartF;
${LIE}
      void main() {
        float H = halfOf(uK); vec2 e = uQuad * position.xy, q = e * H; float l = length(q), t = min(l / ${RAD.toFixed(1)}, 3.05), s = sin(t * .5);
        vec3 A = cross(uLE[uK], uLN[uK]), a = l > 0. ? (uLE[uK] * q.x + uLN[uK] * q.y) / l : vec3(0.);
        vec3 dA = a * sin(t) - A * 2. * s * s, D = dA - uLC[uK];
        vec3 h = rawAt(uK, q); float edge = smoothstep(.74, .92, max(abs(e.x), abs(e.y)));
        if (edge > 0. && uK < int(uRange.y)) h = mix(h, rawAt(uK + 1, inLevel(uK + 1, D)), edge);
        float up = h.x * uRaise; vec2 st = inSite(D); float near = length(st);
        if (near < 420.) up = mix(up, uSiteH * uRaise + siteAt(st), smoothstep(420., 90., near));
        vH = vec3(h.x, watered(h.y, near), up);
        float lift = max(up, uWet > 0. ? uSea * uRaise : -1e6);
        // A little lower where a finer map lies over it.
        vD = D; vec3 d = uUp + D; vV = D * ${RAD.toFixed(1)} + d * lift - uUp * uAlt * 1000.;
        vec3 c = D + uChartC; vFine = vec2(dot(D, uChartE), dot(D, uChartN)) * ${RAD.toFixed(1)} + uChartF; vChart = vec2(dot(c, uChartE), dot(c, uChartN)) * ${RAD.toFixed(1)};
        gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * vV, 1.);
      }`;
    this.ground = new T.Group();
    this.rings = [];
    this.uGround = this.u;
    const fragmentShader = `precision highp float; precision highp int; precision highp sampler2DShadow; out vec4 col;
      varying vec3 vV; varying vec3 vD; varying vec3 vH; varying vec2 vChart; varying vec2 vFine; uniform int uK; uniform vec3 uEye;
      ${NOISE} ${AIRGL} ${MAPS} ${BITS} ${CLOUDS} ${GROUND}`;
    for (let k = 0; k < LEVELS; k++) {
      const ring = [];
      for (const [x, y] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) {
        const m = new T.Mesh(g, new T.ShaderMaterial({ glslVersion: T.GLSL3, side: x * y > 0 ? T.FrontSide : T.BackSide, uniforms: { ...this.u, uK: { value: k }, uQuad: { value: new T.Vector2(x, y) } }, vertexShader, fragmentShader }));
        m.userData = { k, x, y };
        m.renderOrder = -50 + k;
        m.matrixAutoUpdate = m.frustumCulled = false;
        ring.push(m);
        this.ground.add(m);
      }
      this.rings.push(ring);
    }
    this.sky = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
      glslVersion: T.GLSL3, transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.SrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor,
      uniforms: { ...this.u, uInv: (this.uInv = { value: new T.Matrix4() }), uTurn: (this.uTurn = { value: new T.Matrix3() }) },
      vertexShader: 'varying vec3 vR; uniform mat4 uInv; uniform mat3 uTurn; void main() { vec4 p = uInv * vec4(position.xy, 1., 1.); vR = uTurn * (p.xyz / p.w); gl_Position = vec4(position.xy, 1., 1.); }',
      fragmentShader: `precision highp float; precision highp int; out vec4 col; varying vec3 vR; ${NOISE} ${AIRGL} ${MAPS} ${BITS} ${CLOUDS}
        ${SKYCLOUD}
        void main() {
          vec3 rd = normalize(vR), add, keep; airAlong(rd, 1e8, add, keep);
          float k = dot(keep, vec3(.3333));
          float tc; vec4 c = skyCloud(rd, 1e8, tc);
          if (c.a > .003) { vec3 a2, k2; airAlong(rd, tc, a2, k2); c.rgb = c.rgb * k2 + a2; }
          // The lamp itself, small and very bright, through whatever's in the way.
          vec3 disc = uKey * keep * (smoothstep(.99994, .99997, dot(rd, uKeyDir)) * 90. + pow(max(dot(rd, uKeyDir), 0.), 1800.) * .8) * uAirAmt * step(uAlt, 60.);
          col = vec4(mix(add + disc, c.rgb, c.a), k * (1. - c.a));
        }`,
    }));
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -1;
  }

  setSeed(seed) {
    this.shape.seed = seed;
    this.shape = new Shape(seed, this.shape.style, this.site.d);
    this.stale();
  }

  setStyle(i) {
    if (this.shape.style === i) return;
    this.shape.style = i;
    this.stale();
  }

  /** Chalk a ring on the ground: a direction, metres across half of it, a colour, and how hard it's working. */
  brush(d, r = 0, color = null, k = 0) {
    this.ring = d ? { d, r } : null;
    if (color) this.u.uBrushC.value.set(...color, k);
  }

  /** Take these marks as they are now, and see to it that the maps catch up. The ones nobody can see can wait. */
  remark(marks) {
    this.shape.marks = marks;
    this.drawn++;
    this.siteH = this.shape.height(this.site.d);
    this.u.uSiteH.value = this.siteH;
  }

  setDye(i) {
    this.u.uDeep.value.set(...DYES[i].deep);
    this.u.uShallow.value.set(...DYES[i].shallow);
  }

  stale() {
    for (const l of this.levels) l.a = null;
    this.siteH = this.shape.height(this.site.d);
    this.u.uSiteH.value = this.siteH;
    this.u.uSeedO.value.set(...this.shape.o);
  }

  /** `dir` is a direction from the middle, `r` how many radians it has spread. */
  sow(i, dir, shell, r) {
    this.sown[i] = { d: unit(dir), r };
    this.u.uSownK.value[i] = shell;
    this.tone(i);
  }

  /** The colour of what's been sown, from here. */
  tone(i) {
    const k = sm(45000, 5000, this.eye.alt), { a, b } = SHELLS[this.u.uSownK.value[i]], n = NEARBY[this.u.uSownK.value[i]];
    this.u.uSownA.value[i].set(...a.map((v, j) => v + (n.a[j] - v) * k));
    this.u.uSownB.value[i].set(...b.map((v, j) => v + (n.b[j] - v) * k));
  }

  /** Metres above the datum of the ground in some direction, as it is now. */
  height(d) {
    const raise = this.u.uRaise.value;
    let h = this.shape.height(d) * raise;
    const [x, y] = this.site.to(d), near = Math.hypot(x, y);
    if (near < 420) {
      const t = Math.min(1, Math.max(0, (420 - near) / 330)), w = t * t * (3 - 2 * t);
      h += (this.siteH * raise + (this.bump?.(x, y) ?? 0) - h) * w;
    }
    return h;
  }

  /** How far the edge of map `k` is from its middle. */
  halfOf(k) {
    return half(k);
  }

  /** Metres east and north on the flat sheet that patterns are printed on, and back again. */
  toChart(c) {
    const q = add(c, this.chart.d, -1);
    return [dot(q, this.chart.e) * RAD, dot(q, this.chart.n) * RAD];
  }

  fromChart(x, y) {
    const { d, e, n } = this.chart, a = x / RAD, b = y / RAD;
    return unit(add(add(mul(d, Math.sqrt(1 - a * a - b * b)), e, a), n, b));
  }

  /** How damp it is, watering included. */
  wet(d) {
    const w = this.shape.wet(d), away = angle(d, this.site.d) * RAD;
    return away > 16e3 ? w : w + (Math.max(w, 0.70) - w) * sm(16e3, 900, away);
  }

  /** One channel of the rough picture everything's scuffed with, as the graphics card would read it. */
  scuff(u, v, ch) {
    const { data, width: w } = TEX.grunge.image, x = (u - Math.floor(u)) * w - 0.5, y = (v - Math.floor(v)) * w - 0.5, i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j;
    const at = (a, b) => data[(((b + w) % w) * w + ((a + w) % w)) * 4 + ch] / 255;
    return (at(i, j) * (1 - f) + at(i + 1, j) * f) * (1 - g) + (at(i, j + 1) * (1 - f) + at(i + 1, j + 1) * f) * g;
  }

  /** The same sums as `woods` and `sowing`, for things you can walk into. */
  around(d, tile, ch) {
    const k = RAD / tile, p = d.map((v) => v ** 8), t = p[0] + p[1] + p[2], w = p.map((v) => Math.max(0, v / t - 0.03)), q = w[0] + w[1] + w[2], [x, y, z] = d.map((v) => v * k);
    return ((w[0] && w[0] * this.scuff(y, z, ch)) + (w[1] && w[1] * this.scuff(z, x, ch)) + (w[2] && w[2] * this.scuff(x, y, ch))) / q;
  }

  mottle(x, y, d) {
    return [0, 1, 2, 3].map((c) => 0.5 + 0.4 * (this.scuff(x / 61, y / 61, c) + this.scuff(y / 930 + 0.3, x / 930 + 0.3, c) + this.around(d, 9100, c) + this.around(d, 87e3, c) + this.around(d, 9e5, c) - 2.5));
  }

  woods(d, wet) {
    return sm(0.47, 0.57, this.around(d, 5300, 1) * 0.42 + this.around([d[1], d[2], d[0]], 1270, 0) * 0.30 + wet * 0.30);
  }

  growth(d, wet, x, y) {
    const raise = this.u.uRaise.value, up = this.height(d), e = 2 / RAD, sl = Math.hypot(this.height(unit(add(d, this.chart.e, e))) - up, this.height(unit(add(d, this.chart.n, e))) - up) / 2, h = up / Math.max(raise, 0.01), dh = up - this.sea;
    const [r, g, b, a] = this.mottle(x, y, d);
    const fits = sm(1.05, 0.42, sl + (a - 0.5) * 0.3) * sm(3600, 1900, h + (r - 0.5) * 900) * sm(1, 9, dh), lush = sm(0.16, 0.58, wet + (g - 0.5) * 0.22);
    let gr = 0, c = [0, 0, 0], kind = 0;
    this.sown.forEach((s, i) => {
      if (s.r <= 0) return;
      const t = len(add(d, s.d, -1)) + ((wet - 0.5) * 0.20 + (g - 0.5) * 0.05 + (a - 0.5) * 0.01) * sm(0, 0.12, s.r), k = sm(s.r, s.r * 0.8, t) * fits * (0.22 + 0.78 * lush);
      const m = Math.min(1, Math.max(0, (1 - lush) * 0.55 + b * 0.4 + (a - 0.5) * 0.55)), A = this.u.uSownA.value[i].toArray(), B = this.u.uSownB.value[i].toArray();
      if (k > gr) kind = this.u.uSownK.value[i];
      const w = k > gr ? k / (k + gr * 0.5 + 1e-4) : 0.3 * k;
      c = c.map((v, j) => v + (A[j] + (B[j] - A[j]) * m - v) * w);
      gr = Math.max(gr, k);
    });
    return { c, gr, kind, up };
  }

  /** The level of the sea, or a long way down if there isn't one. */
  get sea() {
    return this.u.uWet.value > 0 ? this.u.uSea.value * this.u.uRaise.value : -1e5;
  }

  /** What's left of the light, by the time it's come down to `h` kilometres: the same as in air.js. */
  through(h, mu, amt) {
    const dip = -Math.sqrt(Math.max(2 * h / (RAD / 1000), 0)), lit = sm(dip - 0.055, dip + 0.035, mu), m = Math.min(1, Math.abs(mu));
    const c = 1 / (m + 0.15 * (93.885 - Math.acos(m) * 180 / Math.PI) ** -1.253), low = Math.max(h - RAD / 1000 * m * m / 2, 0);
    const thick = (H) => (mu < 0 ? 73 * Math.exp(-low / H) - c * Math.exp(-h / H) : c * Math.exp(-h / H));
    const z = RAD / (RAD + Math.max(25 - h, 0) * 1000), o = (h < 25 || mu < 0 ? 15 : 0) / Math.sqrt(Math.max(1 - z * z * (1 - m * m), 0.0078)) * (mu < 0 ? 1.6 : 1), O3 = [0.65e-3, 1.881e-3, 0.085e-3];
    return [5.8e-3, 13.5e-3, 33.1e-3].map((b, i) => lit * Math.exp(-amt * (b * 8 * thick(8) + 3.6e-3 * 1.3 * thick(1.3) + O3[i] * o)));
  }

  /** Draw one of the maps again, around `a`. */
  draw(k, a) {
    const { renderer: r, res } = this, x = (k % TILES) * res, y = (Math.floor(k / TILES) % TILES) * res, U1 = this.shaper.uniforms, U2 = this.sloper.uniforms;
    const { I, F } = this.shape.lattice(a.d), dotSize = half(k) * 2 / res;
    U1.uOI.value = I;
    U1.uOF.value = F;
    for (let i = 0; i < OCTAVES; i++) {
      // Octaves too fine for this map fade out of it.
      U1.uOK.value[i] = Math.min(1, Math.max(0, Math.log2(RAD / this.shape.freq[i] / dotSize) - 0.9));
    }
    const st = STYLES[this.shape.style];
    U1.uStyle.value.set(st.peak, st.hill, st.step, st.sharp);
    U1.uSeedO.value.set(...this.shape.o);
    const near = half(k) < 3500, bent = near ? this.shape.bend(a.d) : null;
    U1.uW0.value.set(...(bent?.w ?? this.shape.warp(a.d)));
    U1.uBent.value = near ? 1 : 0;
    if (near) {
      U1.uWJ.value.fromArray(bent.J);
      bent.H.forEach((m, i) => U1.uWH.value[i].fromArray(m));
    }
    U1.uMarkN.value = this.shape.pack(a.d, half(k), this.marks.image.data);
    if (U1.uMarkN.value) this.marks.needsUpdate = true;
    U1.uSpare.value.set(...add(this.site.d, a.d, -1));
    U1.uD.value.set(...a.d);
    U1.uE.value.set(...a.e);
    U1.uN.value.set(...a.n);
    U1.uHalf.value = U2.uHalf.value = half(k);
    U1.uOrigin.value.set(x, y);
    U2.uOrigin.value.set(x, y);
    const was = r.getRenderTarget(), auto = r.autoClear;
    r.autoClear = false;
    for (const [t, m] of [[this.raw, this.shaper], [this.map, this.sloper]]) {
      t.viewport.set(x, y, res, res);
      t.scissor.set(x, y, res, res);
      t.scissorTest = true;
      m.uniformsNeedUpdate = true;
      this.quad.material = m;
      r.setRenderTarget(t);
      r.render(this.scene, this.cam);
    }
    r.setRenderTarget(was);
    r.autoClear = auto;
  }

  /**
   * Say where the eye is: `p` in metres from the middle of the world, and `b`, the three directions of
   * the frame that everything nearby is placed in. `budget` is how many maps may be drawn this frame.
   */
  look(p, b, budget = 2) {
    const u = this.u, r = len(p), c = mul(p, 1 / r), alt = r - RAD, near = (v, t) => t.set(dot(v, b[0]), dot(v, b[1]), dot(v, b[2]));
    this.eye = { c, alt };
    const floor = Math.max(this.sea, alt < 60000 ? this.height(c) : 0), above = Math.max(0, alt - floor);
    const arc = RAD * Math.acos(Math.min(1, RAD / (RAD + Math.max(alt, 0)))) + 360000;
    const lo = Math.min(16, Math.max(0, Math.floor(Math.log2(Math.max(1, above * 0.42 / HALF))))), hi = Math.min(LEVELS - 1, Math.max(lo + 1, Math.ceil(Math.log2(arc / HALF * 1.2))));
    // The middle of each map follows along in whole steps, so that the dots stay where they were.
    const due = [];
    for (let k = hi; k >= lo; k--) {
      const l = this.levels[k], tile = this.levels.findIndex((o, j) => j !== k && j % (TILES * TILES) === k % (TILES * TILES) && o.a);
      if (tile >= 0) this.levels[tile].a = null;
      if (!l.a) {
        const a = new Anchor(c, this.site.n), up = this.levels[k + 1]?.a;
        if (up) {
          a.copy(up);
          const [x, y] = a.to(c), s = half(k) / 8;
          a.move(Math.round(x / s) * s, Math.round(y / s) * s);
        }
        due.push([k, a, 9 + k]);
      } else {
        const [x, y] = l.a.to(c), s = half(k) / 8;
        if (Math.max(Math.abs(x), Math.abs(y)) > half(k) * 0.16) due.push([k, new Anchor([0, 1, 0]).copy(l.a).move(Math.round(x / s) * s, Math.round(y / s) * s), Math.max(Math.abs(x), Math.abs(y)) / half(k)]);
        // Out of date: whichever has been waiting longest.
        else if (l.v !== this.drawn) due.push([k, l.a, 0.2 + (this.drawn - l.v) * 0.05 + k * 0.001]);
      }
    }
    due.sort((x, y) => y[2] - x[2]);
    for (const [k, a] of due.slice(0, budget)) {
      this.draw(k, a);
      this.levels[k].a = a;
      this.levels[k].v = this.drawn;
    }
    // Only as fine as there are maps for.
    let low = hi;
    while (low > lo && this.levels[low - 1].a) low--;
    this.range = [low, hi];
    this.pending = due.length > budget;
    u.uRange.value.set(low, hi);
    for (let k = low; k <= hi; k++) {
      const a = this.levels[k].a;
      if (!a) continue;
      near(a.e, u.uLE.value[k]);
      near(a.n, u.uLN.value[k]);
      near(add(c, a.d, -1), u.uLC.value[k]);
    }
    if (Math.hypot(...this.chart.to(c)) > Math.max(60000, above * 2)) this.chart = new Anchor(c, this.site.n);
    near(this.chart.e, u.uChartE.value);
    near(this.chart.n, u.uChartN.value);
    near(add(c, this.chart.d, -1), u.uChartC.value);
    // Never a big number: it's for things a few millimetres across. (36.8 is a whole number of both sizes of ground, whichever way they're turned.)
    u.uChartF.value.set(...this.toChart(c).map((v) => v - Math.floor(v / 36.8) * 36.8));
    near(this.site.e, u.uSiteE.value);
    near(this.site.n, u.uSiteN.value);
    near(add(c, this.site.d, -1), u.uSiteC.value);
    near(c, u.uUp.value);
    u.uOwn.value.fromArray(b.flat());
    near([0, 1, 0], u.uPole.value);
    near(KEY.toArray(), u.uKeyDir.value);
    near(SUN.toArray(), u.uSunDir.value);
    near(this.from, u.uFrom.value);
    this.sown.forEach((s, i) => {
      near(s.d, u.uSown.value[i]);
      u.uSownR.value[i] = s.r;
      if (s.r > 0) this.tone(i);
    });
    for (const [v, at, w] of [[u.uBrush.value, this.ring, (this.ring?.r ?? 0) / RAD], [u.uHit.value, this.struck, this.struck?.t ?? 0]]) {
      if (at) near(add(at.d, c, -1), v);
      v.w = w;
    }
    u.uAlt.value = alt / 1000;
    this.above = above;
  }

  /** Which rings to draw: the ones nearby, that share a picture with your boots, or the rest. */
  show(which, camera) {
    const [lo, hi] = this.range, split = this.above < 6000 ? 8 : -1, f = new T.Vector3();
    camera.getWorldDirection(f);
    const wide = Math.sin(Math.min(1.5, Math.atan(Math.tan(camera.fov * Math.PI / 360) * Math.hypot(1, camera.aspect)) + 0.12)), v = new T.Vector3(), u = this.u;
    for (const ring of this.rings) for (const m of ring) {
      const { k, x, y } = m.userData;
      m.visible = k >= lo && k <= hi && (which === 'near' ? k <= split : k > split);
      if (!m.visible || k > 13 || this.above > 3e5) continue;
      // Leave out the quarters that are all behind you.
      const E = u.uLE.value[k], N = u.uLN.value[k], C = u.uLC.value[k], h = half(k);
      let best = -9;
      for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1], [0.5, 0.5]]) {
        v.copy(E).multiplyScalar(i * x * h).addScaledVector(N, j * y * h).addScaledVector(C, -RAD).addScaledVector(u.uUp.value, -this.above - (h > 20000 ? h * h / RAD / 4 : 0));
        best = Math.max(best, v.length() < h * 0.45 ? 9 : v.normalize().dot(f));
      }
      m.visible = best > -wide;
    }
    return split;
  }

  /** The cameras used for the far half of the picture sit at the origin; everything is measured from the eye. */
  aim(camera, turn) {
    this.uInv.value.copy(camera.projectionMatrixInverse);
    this.uTurn.value.setFromMatrix4(turn);
    this.u.uPx.value = 2 * Math.tan(camera.fov * Math.PI / 360) / (this.renderer.getRenderTarget()?.height ?? 720);
  }
}

const f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer);
/** A number as sixteen bits, for textures that have to blend between their dots. */
export function halfFloat(v) {
  f32[0] = v;
  const x = u32[0], sign = (x >>> 16) & 0x8000, e = ((x >>> 23) & 255) - 112;
  return e <= 0 ? sign : e > 30 ? sign | 0x7bff : sign | (e << 10) | ((x >>> 13) & 0x3ff);
}
function blank(type, filter) {
  const n = 256, t = new T.DataTexture(type === T.FloatType ? new Float32Array(n * n * 4) : new Uint16Array(n * n * 4), n, n, T.RGBAFormat, type);
  t.minFilter = t.magFilter = filter;
  t.needsUpdate = true;
  return t;
}

/** Chalk marks on the bare plates, as the fitters left them. */
function chalk() {
  const W = 2048, H = 1024, c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, W, H);
  g.strokeStyle = g.fillStyle = 'rgba(255,255,255,.8)';
  g.textAlign = 'center';
  g.lineWidth = 1.4;
  for (let i = 1; i < 12; i++) {
    g.globalAlpha = i === 6 ? 0.8 : 0.28;
    g.beginPath();
    g.moveTo(0, i * H / 12);
    g.lineTo(W, i * H / 12);
    g.stroke();
  }
  g.globalAlpha = 0.28;
  for (let i = 0; i < 24; i++) {
    g.beginPath();
    g.moveTo(i * W / 24, 0);
    g.lineTo(i * W / 24, H);
    g.stroke();
  }
  g.globalAlpha = 0.95;
  const words = [
    ['UP', 58, 0.36], ['THIS SIDE OUT', 34, 0.55], ['SEA (ROUGHLY)', 38, 0.62], ['MIND THE JOIN', 28, 0.44], ['NOT HERE', 34, 0.31], ['42', 76, 0.48],
    ['ASK TWITE', 30, 0.40], ['HILLS?', 40, 0.52], ['NO, HERE', 34, 0.34], ['WHO MEASURED THIS', 26, 0.58], ['ME', 30, 0.61], ['FRONT', 48, 0.46],
  ];
  words.forEach(([t, s, y], i) => {
    const x = (i + 0.5) * W / words.length;
    g.save();
    g.translate(x, y * H);
    g.rotate((i % 3 - 1) * 0.06);
    g.font = `${s}px "Hammersmith One", sans-serif`;
    g.fillText(t, 0, 0);
    if (t === 'UP') {
      g.lineWidth = 6;
      g.beginPath();
      g.moveTo(0, -120);
      g.lineTo(0, -58);
      g.moveTo(-18, -98);
      g.lineTo(0, -122);
      g.lineTo(18, -98);
      g.stroke();
    }
    if (i % 4 === 1) {
      g.lineWidth = 3;
      g.beginPath();
      g.ellipse(0, -s * 0.3, s * t.length * 0.36, s * 0.9, 0, 0.3, 6.5);
      g.stroke();
    }
    g.restore();
  });
  const t = new T.CanvasTexture(c);
  t.wrapS = T.RepeatWrapping;
  t.anisotropy = 8;
  t.generateMipmaps = true;
  return t;
}



// ---------------------------------------------------------------- moons

const MOON = /* glsl */`
uniform float uKind, uSeed; uniform vec3 uTone;
uniform vec3 uKeyDir, uKey, uFill, uSunDir, uSun;
${NOISE}
float pits(vec3 p) {
  float h = 0.;
  float s = 1.;
  for (int o = 0; o < 4; o++) {
    vec3 q = p * s; ivec3 b = ivec3(floor(q)); vec3 f = fract(q);
    for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      ivec3 c = ivec3(x, y, z); vec3 r = hash33(b + c + o * 31);
      float d = length(vec3(c) + r - f) / (.16 + .34 * r.x);
      if (d < 1.35) h += (d < 1. ? (d * d - 1.) * .8 + .25 : .25 * (1.35 - d) / .35) * (.35 + .3 * r.y) / s;
    }
    s *= 2.1;
  }
  return h;
}`;

export function moonMaterial(kind, seed) {
  const tone = [[0.40, 0.39, 0.37], [0.36, 0.37, 0.40], [0.52, 0.29, 0.10], [0.44, 0.36, 0.34], [0.38, 0.40, 0.39]][kind];
  return new T.ShaderMaterial({
    glslVersion: T.GLSL3,
    uniforms: { ...AIR, ...LIGHT, uKind: { value: kind }, uSeed: { value: seed }, uTone: { value: new T.Vector3(...tone) }, uIndoor: { value: 0 } },
    vertexShader: 'varying vec3 vD; varying vec3 vWorld; varying vec3 vN; varying vec3 vM0; varying vec3 vM1; varying vec3 vM2; void main() { vD = position; vec4 w = modelMatrix * vec4(position, 1.); vWorld = w.xyz; mat3 m = mat3(modelMatrix); vM0 = normalize(m[0]); vM1 = normalize(m[1]); vM2 = normalize(m[2]); vN = normalize(m * normal); gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `precision highp float; precision highp int; out vec4 col; varying vec3 vD; varying vec3 vWorld; varying vec3 vN; varying vec3 vM0; varying vec3 vM1; varying vec3 vM2;
      ${MOON} ${HAZE} uniform float uIndoor;
      void main() {
        vec3 p = vD * 2.3 + uSeed; mat3 m = mat3(normalize(vM0), normalize(vM1), normalize(vM2));
        float e = .012, h = pits(p) + fbm(p * 3., 4) * .3;
        vec3 g = vec3(pits(p + vec3(e, 0., 0.)) + fbm((p + vec3(e, 0., 0.)) * 3., 4) * .3, pits(p + vec3(0., e, 0.)) + fbm((p + vec3(0., e, 0.)) * 3., 4) * .3, pits(p + vec3(0., 0., e)) + fbm((p + vec3(0., 0., e)) * 3., 4) * .3) - h;
        g = m * (g / e);
        vec3 n = normalize(vN); g -= n * dot(g, n); n = normalize(n - g * .42);
        float seas = smoothstep(.02, .22, fbm(vD * 1.5 + uSeed, 4));
        vec3 base = uTone * (.75 + .5 * h) * mix(1., .55, seas);
        vec3 light = mix(uKey * max(dot(n, uKeyDir), 0.) + uSun * max(dot(n, uSunDir), 0.), vec3(1.5, 1.05, .62) * max(dot(n, normalize(vec3(.25, .9, -.35) )), 0.) * 1.6 + vec3(.25), uIndoor);
        col = vec4(applyHaze(base * (light * .318 + uFill * .8), vWorld), 1.);
      }`,
    side: T.DoubleSide,
  });
}

/** One of the five moons, `size` across from the middle. */
export function makeMoon(kind, size) {
  const g = new T.Group(), mat = moonMaterial(kind, kind * 3.7 + 1.3);
  const ball = (r, x, y, z, squash = 1) => {
    const m = new T.Mesh(new T.SphereGeometry(1, 40, 28), mat);
    m.scale.set(r, r * squash, r);
    m.position.set(x, y, z);
    g.add(m);
    return m;
  };
  if (kind === 1) {
    // A bite out of the side, with two bits that never quite left.
    const s = new T.SphereGeometry(1, 72, 48), p = s.attributes.position, v = new T.Vector3(), c = new T.Vector3(0.85, 0.6, 0.62);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const d = v.distanceTo(c);
      if (d < 0.62) v.sub(c).setLength(0.62).add(c).setLength(Math.max(0.55, Math.min(1, v.length())) * 0.86);
      p.setXYZ(i, v.x, v.y, v.z);
    }
    s.computeVertexNormals();
    const m = new T.Mesh(s, mat);
    m.scale.setScalar(size);
    g.add(m);
    ball(size * 0.12, size * 0.92, size * 0.66, size * 0.66, 0.8);
    ball(size * 0.07, size * 1.06, size * 0.44, size * 0.80, 0.7);
  } else if (kind === 3) {
    ball(size * 0.74, -size * 0.52, 0, 0);
    ball(size * 0.46, size * 0.78, size * 0.22, size * 0.1);
  } else if (kind === 4) {
    const m = new T.Mesh(new T.SphereGeometry(1, 48, 32, 0, Math.PI), mat), f = new T.Mesh(new T.CircleGeometry(1, 48), mat);
    m.scale.setScalar(size);
    f.scale.setScalar(size);
    f.rotation.y = Math.PI;
    g.add(m, f);
    m.rotation.y = f.rotation.y - Math.PI;
    const spin = new T.Group();
    spin.add(m, f);
    spin.rotation.y = 0.7;
    g.add(spin);
  } else ball(size, 0, 0, 0);
  g.userData.mat = mat;
  return g;
}

