// GLSL. Everything is lit by at most three white lights (your lantern and the two nearest lamps) and
// sinks into the red. The fog colour depends only on direction, so far things dissolve into the sky exactly.

const HEAD = `
precision highp float;
precision highp int;
precision highp sampler2D;
// GLSL leaves these three undefined, and phones differ: smoothstep() with its edges the other way round or in the same
// place, pow() of something negative, and normalize() of nothing.
float ramp(float a, float b, float x) {
  float t = clamp((x - a) / (abs(b - a) > 1e-7 ? b - a : 1e-7), 0., 1.);
  return t * t * (3. - 2. * t);
}
float sq(float x) { return x * x; }
vec3 way(vec3 v, vec3 other) {
  float d = dot(v, v);
  return d > 1e-30 ? v * inversesqrt(d) : other;
}
// Numbers that are none, or too big to be a colour, come out as black. Blurred, a single one of them would white out a
// quarter of the screen. Looks at the bits, because a compiler may decide that isnan() can't happen.
vec4 sound(vec4 c) {
  return mix(clamp(c, 0., 48.), vec4(0), equal(floatBitsToUint(c) & 0x7f800000u, uvec4(0x7f800000u)));
}
`;

const FRAME = `
uniform mat4 uVP;
uniform vec3 uCam;
uniform float uTime;
uniform vec4 uL[3];        // lights: position, strength
uniform vec4 uFog;         // distance, exponent, height of the path here, how dark it gets below
uniform vec4 uSky;         // brightness, where the red starts and ends (direction y), beacon
uniform vec3 uBeacon;      // direction of the journey's end
uniform vec4 uPulse;       // ring of light: centre, radius
uniform float uPulseK;
uniform vec3 uHalo;         // how much each light glows in the fog
uniform vec4 uOcc[5];      // upright shadow casters: base, height
uniform vec4 uOccR[2];     // their radii (x of the second is the fifth)
uniform float uPixel;      // size of a pixel at distance 1
uniform float uPale;       // 0 in the red, 1 on the other side of the door
uniform float uDark;       // 1 with the lantern out, when your eyes have got used to it
uniform vec4 uMoon;        // where the light comes from then, and how big it is
uniform vec4 uLids;        // its eyes: how open, how wide the pupil, how open the second one is, how blue
uniform vec2 uSea;         // height of the water, how far under it you are (0..1)
uniform sampler2D uNoise;
// What is red here is only pale there, and silver in the dark.
vec3 tone(vec3 c) {
  float k = dot(c, vec3(.8, .3, .3));
  return mix(mix(c, vec3(k), uPale), k * vec3(.15, .19, .25), uDark);
}
`;

const ATMOSPHERE = `
// The sky with the light out: ink, with a slow river of paler dust in it, and a shine about the moon.
vec3 night(vec3 d) {
  float h = d.y, az = atan(d.x, d.z);
  vec3 c = mix(vec3(.026, .031, .042), vec3(.0036, .0046, .0082), ramp(-.04, .55, h));
  c *= mix(.10, 1., ramp(-.42, .02, h));
  vec3 q = vec3(d.x * .8 + d.y * .6, d.y * .8 - d.x * .6, d.z);
  float n = texture(uNoise, vec2(atan(q.x, q.z) * .4775, q.y * .8)).r, band = exp(-sq((q.y - .16 - .22 * (n - .5)) * 4.2));
  c += vec3(.0125, .0145, .0205) * band * ramp(.3, .85, n) * 1.6;
  float m = max(dot(d, uMoon.xyz), 0.);
  c += mix(vec3(.030, .036, .046), vec3(.012, .036, .072), uLids.w) * (pow(m, 5.) * .55 + pow(m, 34.) * 1.1) * (.25 + uLids.x);
  return c * (.8 + .4 * texture(uNoise, vec2(az * .3183, h * .55 - uTime * .0006)).r);
}
vec3 sky(vec3 d) {
  if (uDark > .995) return night(d);
  float h = d.y;
  vec3 low = vec3(.044, .0080, .0088), mid = vec3(.40, .0062, .0080), high = vec3(.90, .0010, .0052);
  low = mix(low, vec3(.115, .110, .107), uPale);
  mid = mix(mid, vec3(.37, .356, .345), uPale);
  high = mix(high, vec3(.60, .580, .562), uPale);
  float a = ramp(uSky.y, uSky.z, h);
  vec3 c = mix(low, mid, ramp(0., .62, a));
  c = mix(c, high, ramp(.42, 1., a));
  // Red deepens again overhead.
  c *= 1. - .62 * ramp(.22, .95, h);
  // Slow curtains in the fog.
  float az = atan(d.x, d.z);
  float n = texture(uNoise, vec2(az * .3183, h * .55 - uTime * .0006)).r + texture(uNoise, vec2(az * .6366 + uTime * .0009, h * 1.3 + .37)).g * .5;
  c *= .68 + .36 * n;
  float b = max(dot(d, uBeacon), 0.);
  c += tone(uSky.w * a * vec3(.50, .006, .006) * (pow(b, 6.) * .45 + pow(b, 40.) * .5));
  if (uSea.y > 0.) {
    // Shafts of light coming down through the water.
    float s = texture(uNoise, vec2(az * .9549 + uTime * .004, uTime * .0031)).r * texture(uNoise, vec2(az * 1.9099 - uTime * .006, .6)).g;
    c *= 1. + uSea.y * ramp(-.25, .7, h) * (ramp(.16, .5, s) * 2.6 - .5);
  }
  c *= uSky.x;
  return uDark > 0. ? mix(c, night(d), uDark) : c;
}
float fogAmount(vec3 p, float d) {
  float f = 1. - exp(-pow(d / uFog.x, uFog.y));
  float k = ramp(uFog.z - 34., uFog.z - 112., p.y);
  return mix(f, 1., k * uFog.w);
}
// Light scattered towards the eye by fog around a lamp (exact for even fog).
float halo(vec3 o, vec3 d, float far, vec3 l) {
  vec3 q = o - l;
  float b = dot(d, q), s = inversesqrt(max(dot(q, q) - b * b, 0.) + .012);
  return s * (atan((far + b) * s) - atan(b * s));
}
vec3 halos(vec3 d, float far) {
  vec3 c = vec3(0);
  for (int i = 0; i < 3; i++) {
    if (uL[i].w <= 0.) continue;
    float h = halo(uCam, d, far, uL[i].xyz) * uL[i].w * uHalo[i];
    c += h * vec3(.0068, .0050, .0047);
  }
  return c;
}
vec3 inFog(vec3 c, vec3 p) {
  vec3 v = p - uCam;
  float d = length(v);
  v /= d;
  return mix(c, sky(v), fogAmount(p, d)) + halos(v, d);
}
`;

// What your own lantern does: its cage, base and cap stand in its light, and so does everything near it.
const LANTERN = `
uniform highp samplerCubeShadow uShade; // depths seen from the flame
uniform vec4 uShadeK;                   // on or not, nearest and farthest depth, size of a texel
uniform mat3 uCage;                     // turns directions into the lantern's own space
float grit(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
float cage(vec3 d) {
  vec3 q = uCage * d;
  float e = q.y / max(length(q.xz), 1e-4);
  float s = ramp(-1.45, -.80, e) * (1. - ramp(.95, 1.7, e));
  float a = abs(fract((atan(q.z, q.x) - .6) * .63662 + .5) - .5) * 1.5708;
  return s * mix(.24, 1., ramp(.035, .135, a));
}
// 1 where the flame can be seen from p.
float reached(vec3 p, float turn, int taps) {
  vec3 d = p - uL[0].xyz, m = abs(d);
  float far = max(m.x, max(m.y, m.z));
  if (far > uShadeK.z * .95) return 1.;
  float n = uShadeK.y, f = uShadeK.z, z = (f + n) / (f - n) - 2. * f * n / ((f - n) * (far - .012 - far * .006));
  z = z * .5 + .5;
  vec3 t = way(cross(d, vec3(.21, .94, .27)), vec3(1, 0, 0)), b = normalize(cross(d, t));
  float w = far * .011 + uShadeK.w * far * 1.2, s = 0.;
  for (int i = 0; i < taps; i++) {
    float a = (turn + float(i)) * 2.399963, r = sqrt((float(i) + .5) / float(taps)) * w;
    s += texture(uShade, vec4(d + (t * cos(a) + b * sin(a)) * r, z));
  }
  return s / float(taps);
}
`;

const LIGHT = `${LANTERN}
const vec3 WHITE = vec3(1., .955, .91);
float shadow(vec3 p, vec3 l) {
  float s = 1.;
  vec2 d = l.xz - p.xz;
  float dd = max(dot(d, d), 1e-4);
  for (int i = 0; i < 5; i++) {
    float r = i < 4 ? uOccR[0][i] : uOccR[1].x;
    if (r <= 0.) continue;
    vec4 o = uOcc[i];
    vec2 q = o.xz - p.xz;
    float t = clamp(dot(q, d) / dd, 0., 1.), h = mix(p.y, l.y, t), soft = .012 + .16 * (1. - t) * r + .02 * (1. - t);
    float hit = ramp(r + soft, r - soft, length(q - d * t));
    hit *= ramp(o.y - .05, o.y + .02, h) * ramp(o.y + o.w + soft, o.y + o.w - soft, h);
    hit *= ramp(r * 1.02, r * 1.4, length(q));
    s *= 1. - .96 * hit;
  }
  return s;
}
// Diffuse light arriving at p. wrap softens the terminator, through lets it shine through leaves.
float lit(vec3 p, vec3 n, float wrap, float through) {
  float s = 0.;
  for (int i = 0; i < 3; i++) {
    if (uL[i].w <= 0.) continue;
    vec3 d = uL[i].xyz - p;
    float r2 = dot(d, d);
    if (r2 > 2500.) continue;
    d *= inversesqrt(r2);
    float a = uL[i].w / (.32 + r2 * .46 + r2 * r2 * .0075) * (1. - r2 / 2500.);
    float k = dot(n, d);
    a *= max(0., (k + wrap) / (1. + wrap)) + through * max(0., -k);
    if (a > .002) {
      if (i == 0 && uShadeK.x > .5) a *= reached(p + n * .012, grit(gl_FragCoord.xy) * 6.2832, 4) * mix(.13, 1., cage(p - uL[0].xyz)) * 1.12;
      else a *= shadow(p, uL[i].xyz);
    }
    s += a;
  }
  float ring = (distance(p, uPulse.xyz) - uPulse.w) / (1.6 + uPulse.w * .07);
  s += uPulseK * exp(-ring * ring);
  return s;
}
vec3 ambient(vec3 n) {
  vec3 c = (vec3(.0125, .0088, .0090) + tone(vec3(.040, .002, .003)) * (n.y * .5 + .5)) * uSky.x;
  if (uDark <= 0.) return c;
  // Silver, from in front and above.
  float k = dot(n, normalize(uMoon.xyz + vec3(uMoon.z, 1.1, -uMoon.x) * .75)) * .5 + .5;
  vec3 m = vec3(.014, .016, .021) + mix(vec3(.43, .47, .55), vec3(.27, .43, .63), uLids.w) * k * k * k * (.62 + .38 * uLids.x);
  return mix(c, m * (1. - .5 * uSea.y), uDark);
}
`;

const WHOLE = `
// Some bridges stop short. How far inside the break a point is (negative: gone). z runs along the bay, y down.
float whole(vec3 q, float kind) {
  if (kind < .5) return 9.;
  float e = kind < 1.5 ? LEN - q.z : q.z;
  float cut = 7.4 + 5.5 * (texture(uNoise, vec2(q.x * .011 + kind * .3, q.y * .023)).r - .5) + 2.6 * (texture(uNoise, vec2(q.x * .09, q.y * .11 + kind)).g - .5)
    + 1.1 * sin(floor(q.y * 1.1) * 12.9) + min(-q.y, 9.) * .24;
  return e - cut;
}
`;

// Bends a bay (or anything in its units) along its curve. Legs of the walking thing bend too.
const BEND = `
layout(location = 4) in vec4 i0;
layout(location = 5) in vec4 i1;
layout(location = 6) in vec4 i2;
layout(location = 7) in vec4 i3;
uniform vec4 uLegA[5];
uniform vec4 uLegB[5];
const float LEN = 18.;
${WHOLE}vec3 lump(vec3 p) {
  float k = ramp(.2, 1.5, -p.y);
  return vec3(
    sin(p.y * 1.05 + p.z * .71 + 2. * sin(p.z * .21)) * .16 + sin(p.y * 2.9 - p.z * 2.3) * .06,
    (sin(p.x * 1.1 + p.z * .63 + 1.7 * sin(p.z * .13)) * .07 + sin(p.z * 1.9 + p.x * 2.1) * .03) * (1. + 2. * k),
    (sin(p.y * 1.3 + p.x * .8 + 1.) * .2 + sin(p.y * 3.1 + p.x) * .06) * k);
}
vec3 bend(vec3 q, out vec3 R, out vec3 F) {
  float u = q.z / LEN, u2 = u * u, u3 = u2 * u, s = i0.w;
  vec3 c = (2. * u3 - 3. * u2 + 1.) * i0.xyz + (u3 - 2. * u2 + u) * i2.xyz + (3. * u2 - 2. * u3) * i1.xyz + (u3 - u2) * i3.xyz;
  vec3 d = (6. * u2 - 6. * u) * (i0.xyz - i1.xyz) + (3. * u2 - 4. * u + 1.) * i2.xyz + (3. * u2 - 2. * u) * i3.xyz;
  F = normalize(vec3(d.x, 0., d.z));
  R = vec3(-F.z, 0., F.x);
  if (i3.w > .5 && q.y < -9.5) {
    bool far = q.z > LEN * .5;
    int j = int(i3.w - .5) + (far ? 1 : 0);
    vec4 A = uLegA[j], B = uLegB[j];
    float t = min((-9.5 - q.y) * s / B.z, 1.), m = 1. - t;
    vec2 p = 3. * m * m * t * A.xy + 3. * m * t * t * A.zw + t * t * t * B.xy;
    vec2 g = normalize(3. * m * m * A.xy + 6. * m * t * (A.zw - A.xy) + 3. * t * t * (B.xy - A.zw) + vec2(0., -1e-3));
    float w = mix(1., .52, ramp(0., .75, t)) + .22 * ramp(.86, .97, t);
    w *= sqrt(max(0., 1. - pow(ramp(.95, 1., t), 2.)));
    float off = (q.z - (far ? LEN : 0.)) * s * w;
    vec3 hip = far ? i1.xyz : i0.xyz;
    return hip + F * (p.x - g.y * off) + vec3(0., -9.5 * s + p.y + g.x * off, 0.) + R * q.x * s * w;
  }
  return c + R * q.x * s + vec3(0., q.y * s, 0.);
}
`;

const bayVS = `${HEAD}${FRAME}${BEND}
layout(location = 0) in vec3 aP;
layout(location = 1) in vec3 aN;
out vec3 vP, vN, vQ, vO, vL;
flat out float vEnd;
void main() {
  vec3 q = vec3(aP.xy, aP.z + i2.w), R, F;
  vL = aP;
  vEnd = floor(i1.w * .5);
  vO = aN;
  vec3 p = bend(aP + lump(q) * vec3(1., 1., i3.w > .5 ? 0. : 1.), R, F);
  vP = p;
  vN = R * aN.x + vec3(0., aN.y, 0.) + F * aN.z;
  vQ = q;
  gl_Position = uVP * vec4(p, 1.);
}`;

const bayFS = `${HEAD}${FRAME}${ATMOSPHERE}${LIGHT}
in vec3 vP, vN, vQ, vO, vL;
flat in float vEnd;
out vec4 oC;
const float LEN = 18.;
${WHOLE}
void main() {
  bool inner = false;
  if (vEnd > .5) {
    if (whole(vL, vEnd) < 0.) discard;
    inner = !gl_FrontFacing;
  }
  vec3 n = normalize(vN), a = abs(normalize(vO));
  vec2 uv = a.y > .7 ? vQ.zx : a.x > .6 ? vQ.zy : vQ.xy;
  vec4 big = texture(uNoise, uv * .021), mid = texture(uNoise, uv * .13 + .3), fine = texture(uNoise, uv * .61);
  float leaf = fine.g * .7 + texture(uNoise, uv * 1.7 + .6).g * .45 + mid.g * .25 - .2;
  n = normalize(n + (vec3(fine.r, mid.r, fine.g) - .5) * 1.5);
  float alb = mix(.05, .74, ramp(.38, .82, leaf)) * (.55 + .8 * big.r);
  if (vO.y > .7) alb *= .30; // bare earth under the grass
  if (inner) alb *= .16;     // the rubble inside, where it broke off
  vec3 c = WHITE * alb * .55 * lit(vP, n, .35, 0.) + ambient(n) * (.22 + .38 * alb);
  oC = vec4(inFog(c, vP), 1.);
}`;

const furVS = `${HEAD}${FRAME}${BEND}
layout(location = 0) in vec3 aP;
layout(location = 1) in vec3 aD;
layout(location = 2) in vec4 aB; // side, along, height, random
uniform vec4 uRange;             // fade in from, to, fade out from, to (distance)
out vec3 vP, vN;
out vec2 vB;
void main() {
  vec3 q = vec3(aP.xy, aP.z + i2.w), R, F;
  vec3 p = bend(aP + lump(q) * vec3(1., 1., i3.w > .5 ? 0. : 1.), R, F);
  vec3 dir = R * aD.x + vec3(0., aD.y, 0.) + F * aD.z;
  vec3 v = uCam - p;
  float d = length(v);
  v /= d;
  float size = sqrt(i0.w), e = d / size;
  float grow = ramp(uRange.x, uRange.y, e) * (1. - ramp(uRange.z, uRange.w, e)) * size * step(.1, whole(aP, floor(i1.w * .5)));
  float sway = sin(uTime * (1.1 + aB.w) + p.x * .31 + p.z * .27 + aB.w * 6.) * .10;
  p += (dir + vec3(sway, -.18 * aB.y, sway * .6)) * aB.z * aB.y * grow;
  vec3 side = normalize(cross(dir, v) + 1e-4);
  p += side * sign(aB.x) * max(abs(aB.x), step(1e-5, abs(aB.x)) * d * uPixel * .75) * min(grow * 3., 1.);
  vP = p;
  vN = normalize(dir + v * .5);
  vB = aB.yw;
  gl_Position = uVP * vec4(p, 1.);
}`;

const furFS = `${HEAD}${FRAME}${ATMOSPHERE}${LIGHT}
in vec3 vP, vN;
in vec2 vB;
out vec4 oC;
void main() {
  vec3 n = normalize(vN);
  float alb = (.12 + .8 * vB.x) * (.18 + .9 * vB.y * vB.y);
  vec3 c = WHITE * alb * .78 * lit(vP, n, .9, .8) + ambient(n) * (.10 + alb * .55);
  oC = vec4(inFog(c, vP), 1.);
}`;

// Position on the bridge you walk on, from path coordinates.
const PATH = `
uniform vec4 uBay[32]; // eight bays around you: p0, p1, m0, m1 each
uniform vec2 uBay0;    // s where the first one starts, s of the path's far end
const float LEN = 18.;
vec3 deck(float s, float x, out vec3 R, out vec3 F) {
  float k = clamp((s - uBay0.x) / LEN, 0., 7.999);
  int i = int(k) * 4;
  float u = k - floor(k), u2 = u * u, u3 = u2 * u;
  vec3 a = uBay[i].xyz, b = uBay[i + 1].xyz, m = uBay[i + 2].xyz, n = uBay[i + 3].xyz;
  vec3 c = (2. * u3 - 3. * u2 + 1.) * a + (u3 - 2. * u2 + u) * m + (3. * u2 - 2. * u3) * b + (u3 - u2) * n;
  vec3 d = (6. * u2 - 6. * u) * (a - b) + (3. * u2 - 4. * u + 1.) * m + (3. * u2 - 2. * u) * n;
  F = normalize(vec3(d.x, 0., d.z));
  R = vec3(-F.z, 0., F.x);
  float z = s + 72.;
  c.y += sin(x * 1.1 + z * .63 + 1.7 * sin(z * .13)) * .07 + sin(z * 1.9 + x * 2.1) * .03;
  return c + R * x;
}
`;

const grassVS = `${HEAD}${FRAME}${PATH}
layout(location = 0) in vec4 aR; // along, across, two randoms
uniform vec4 uRing;              // length, inner radius, blade scale, s of the eye
uniform vec4 uFoot;              // where you stand, how hard you press
out vec3 vP, vN;
out vec3 vB;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  int k = gl_VertexID >> 1;
  float side = float(gl_VertexID & 1) * 2. - 1., t = float(k) / 3.;
  if (k == 3) side = 0.;
  float ds = (fract(aR.x - uRing.w / uRing.x + .5) - .5) * uRing.x;
  float s = uRing.w + ds, x = aR.y * 7.3;
  vec3 R, F, p = deck(s, x, R, F);
  vec2 cell = vec2(s, x);
  float patch_ = texture(uNoise, cell * .043).r, tuft = texture(uNoise, cell * .21 + .5).g;
  float worn = abs(x - .45 * sin(s * .11) - .2 * sin(s * .37 + 1.));
  float h = mix(.16, .52, patch_) * (.45 + 1.1 * tuft) * (.6 + .6 * aR.z);
  h *= mix(.30, 1., ramp(.28, 1.15, worn));
  h *= ramp(.5, .40, abs(ds) / uRing.x) * ramp(uRing.y - 1.5, uRing.y + .5, abs(ds) + step(uRing.y, .01) * 9.);
  h *= (.8 + .2 * uRing.z) * step(-71.9, s) * step(s, uBay0.y - .05);
  float a = aR.w * 6.2832;
  vec3 lean = (R * cos(a) + F * sin(a)) * (.18 + .5 * aR.z * aR.z);
  // Blades spill over the edges.
  lean += R * sign(x) * ramp(2.7, 3.6, abs(x)) * .75;
  float gust = texture(uNoise, vec2(s * .012 - uTime * .035, x * .02 + uTime * .006)).r;
  lean += (R * .55 + F * .35) * (gust - .42) * 1.5 + R * .05 * sin(uTime * 2.6 + aR.w * 40. + s);
  if (uSea.y > 0.) lean += uSea.y * (R * sin(uTime * .8 + s * .33 + x * .4) + F * sin(uTime * .57 + s * .21)) * .55;
  // Pressed down where you stand.
  vec3 away = p - uFoot.xyz;
  float near = 1. - ramp(.06, .46, length(away.xz));
  lean += normalize(vec3(away.x, 0., away.z) + 1e-4) * near * 1.5 * uFoot.w;
  h *= 1. - .55 * near * uFoot.w;
  vec3 v = uCam - p;
  float d = length(v);
  vec3 tangent = normalize(vec3(0., 1., 0.) + lean * 2. * t);
  p += (vec3(0., 1., 0.) * (t - .18 * t * t * dot(lean, lean)) + lean * t * t) * h;
  vec3 w = normalize(cross(tangent, v) + 1e-4);
  bool seed = aR.z > .972 && k == 2;
  float width = max(mix(.0032, .0062, aR.w) * uRing.z * (1. - t * .8), d * uPixel * .55) * step(.004, h);
  p += w * side * width * (seed ? 2.1 : 1.);
  vP = p;
  vN = normalize(mix(vec3(0., 1., 0.), normalize(cross(w, tangent) + lean * .6), .7));
  vB = vec3(t, aR.w, aR.z > .972 ? 1. : 0.);
  gl_Position = uVP * vec4(p, 1.);
}`;

const grassFS = `${HEAD}${FRAME}${ATMOSPHERE}${LIGHT}
in vec3 vP, vN;
in vec3 vB;
out vec4 oC;
void main() {
  vec3 n = normalize(gl_FrontFacing ? vN : vN);
  float alb = mix(.02, 1., vB.x * vB.x * .6 + vB.x * .4) * (.30 + .80 * vB.y * vB.y) * (1. + vB.z * ramp(.45, .7, vB.x) * .5);
  vec3 c = WHITE * alb * .46 * lit(vP, n, .55, .45) + ambient(n) * (.08 + alb * .62);
  oC = vec4(inFog(c, vP), 1.);
}`;

const flowerVS = `${HEAD}${FRAME}${PATH}
layout(location = 0) in vec3 aP;
layout(location = 1) in vec3 aN;
layout(location = 2) in vec2 aK;  // along, kind
layout(location = 3) in vec4 aI;  // s, across, random, random
uniform float uBloom;
out vec3 vP, vN;
out vec3 vK;
void main() {
  vec3 R, F, root = deck(aI.x, aI.y, R, F);
  float a = aI.z * 6.2832, size = .42 + .30 * aI.w, d = distance(root, uCam);
  float open = ramp(16., 3., distance(root, uL[0].xyz)) * .55 + .45;
  float c = cos(a), s = sin(a);
  vec3 q = aP;
  float head = max(q.y - 1., 0.);
  float radius = length(q.xz);
  if (aK.y > .5) {
    q.xz *= open;
    q.y = 1. + (q.y - 1.) + (1. - open) * radius * .9;
  }
  q.xz = mat2(c, s, -s, c) * q.xz;
  float gust = texture(uNoise, vec2(aI.x * .012 - uTime * .035, aI.y * .02 + uTime * .006)).r;
  float t = min(q.y, 1.);
  vec3 lean = R * (gust - .4) * .35 + (R * c + F * s) * .12;
  vec3 stem = root + vec3(0., t * size - .04, 0.) + lean * t * t * size;
  vec3 p = stem + (aK.y > .5 ? vec3(q.x, q.y - 1., q.z) * .82 : vec3(q.x, 0., q.z) * .6);
  p = mix(root, p, ramp(34., 26., d) * uBloom);
  vP = p;
  vN = normalize(vec3(mat2(c, s, -s, c) * aN.xz, aN.y).xzy);
  vK = vec3(aK, aI.w);
  gl_Position = uVP * vec4(p, 1.);
}`;

const flowerFS = `${HEAD}${FRAME}${ATMOSPHERE}${LIGHT}
in vec3 vP, vN;
in vec3 vK;
out vec4 oC;
void main() {
  vec3 n = normalize(vN);
  float l = lit(vP, n, .7, .8);
  vec3 alb = vK.y < .5 ? vec3(.115, .10, .075) : vK.y < 1.5 ? mix(vec3(.20, .002, .004), vec3(.42, .008, .012), ramp(0., .7, vK.x)) * (.8 + .4 * vK.z) : vK.y < 2.5 ? vec3(.46, .02, .03) : vec3(.30, .11, .06);
  vec3 c = alb * (min(l, 2.2) + .07 * uSky.x * (1. - uDark));
  // With the light out they are white, and lit from inside.
  if (uDark > 0. && vK.y > .5) c += uDark * vec3(.105, .135, .19) * (.25 + vK.x * vK.x) * (.75 + .25 * sin(uTime * .8 + vP.x * .5 + vP.z * .4));
  oC = vec4(inFog(c, vP), 1.);
}`;

// Lamps, lanterns, people, animals, furniture, your hand. For how a corner is laid out see models.js.
const meshVS = `${HEAD}${FRAME}
layout(location = 0) in vec4 aP;  // place in the model's box, material
layout(location = 1) in vec4 aN;  // normal; for hairs, the way they run
layout(location = 2) in vec4 aK;  // colour (its square root), how open the spot is
layout(location = 3) in vec4 aI;  // position, yaw
layout(location = 4) in vec4 aJ;  // dissolve, phase, glow (or pitch, for animals), scale
layout(location = 5) in vec4 aR;  // how far it goes with what moves
layout(location = 6) in vec2 aU;  // place on the cloth or the skin
uniform mat4 uModel;
uniform mat4 uLook;               // uVP, for places measured from the eye
uniform int uMotion;              // 0 stands or walks, 1 flaps, 2 swims, 3 turns about its own Z, 4 swims slowly, 5 breathes, 6 turns its head to you
uniform vec4 uBox;                // middle and half size of the model
uniform vec4 uJoint;              // walking: heights of hip, knee, ankle and shoulder; a head: where it turns, and how far
out vec3 vP, vN, vO, vF, vE; // vE is vP, from the eye
out vec4 vM, vK, vR;
out vec2 vU;
void hinge(inout vec3 q, inout vec3 n, vec2 at, float a) {
  float c = cos(a), s = sin(a);
  vec2 d = q.yz - at;
  q.yz = at + vec2(d.x * c + d.y * s, d.y * c - d.x * s);
  n.yz = vec2(n.y * c + n.z * s, n.z * c - n.y * s);
}
void main() {
  vec3 q = aP.xyz * uBox.w + uBox.xyz, m = aN.xyz, o = q;
  float what = floor(aP.w * 32767. + .5);
  float c = cos(aI.w), s = sin(aI.w);
  mat3 rot = mat3(c, 0., -s, 0., 1., 0., s, 0., c);
  vec3 ahead = uMotion == 2 || uMotion == 4 ? normalize(vec3(sign(q.x), -.05, .3)) : vec3(0., 0., 1.);
  if (uMotion == 0) {
    if (aJ.y != 0. && uJoint.x > 0.) {
      // Hip, knee and ankle; the arms go the other way.
      float f = aJ.y + (aR.x < 0. ? 3.14159 : 0.), lift = max(0., cos(f + .2));
      hinge(q, m, vec2(uJoint.z, 0.), (.16 * sin(f - .4) - .10 * lift) * aR.z);
      hinge(q, m, vec2(uJoint.y, .01), -(.10 + .86 * lift * lift) * aR.y);
      hinge(q, m, vec2(uJoint.x, 0.), (.37 * sin(f) + .07) * abs(aR.x));
      hinge(q, m, vec2(uJoint.w, 0.), sin(aJ.y) * .26 * aR.w);
    }
  } else if (uMotion == 1) {
    float w = max(abs(q.x) - .05, 0.), a = sin(aJ.y) * .8 + .18 - cos(aJ.y) * w * 1.3;
    q.x = sign(q.x) * (min(abs(q.x), .05) + cos(a) * w);
    q.y += sin(a) * w - sin(aJ.y) * .035;
  } else if (uMotion == 2) {
    q.x += sin(q.z * 15. + aJ.y) * (.006 + .05 * ramp(.1, -.19, q.z));
  } else if (uMotion == 3) {
    float c = cos(aJ.y), s = sin(aJ.y);
    q.xy = mat2(c, s, -s, c) * q.xy;
    m.xy = mat2(c, s, -s, c) * m.xy;
  } else if (uMotion == 4) {
    float k = ramp(5., -16., q.z);
    q.y += sin(q.z * .13 + aJ.y) * (.2 + 2.7 * k * k);
    q.y += sin(aJ.y * .5 + .6) * 1.1 * ramp(2.6, 6.6, abs(q.x)) * step(0., q.z);
  } else if (uMotion == 5) {
    q.y += max(0., q.y - .59) * .13 * sin(aJ.y);
  } else if (uMotion == 6) {
    // Towards your eye, as far as a neck goes; and back to the front once you are behind.
    vec3 l = (uCam - aI.xyz) * rot - uJoint.xyz * aJ.w;
    float yaw = atan(l.x, l.z), up = atan(l.y, length(l.xz)), k = aJ.y * ramp(2.7, 1.9, abs(yaw)) * ramp(34., 22., length(l));
    yaw = clamp(yaw, -uJoint.w, uJoint.w) * k;
    up = clamp(up, -.5, .45) * k;
    vec3 e = m;
    hinge(q, m, uJoint.yz, up * aR.x);
    hinge(ahead, e, vec2(0.), up);
    float a = yaw * aR.x, cy = cos(a), sy = sin(a);
    q.x -= uJoint.x; q.z -= uJoint.z;
    q.xz = mat2(cy, -sy, sy, cy) * q.xz;
    q.x += uJoint.x; q.z += uJoint.z;
    m.xz = mat2(cy, -sy, sy, cy) * m.xz;
    ahead.xz = mat2(cos(yaw), -sin(yaw), sin(yaw), cos(yaw)) * ahead.xz;
  }
  if (uMotion == 1 || uMotion == 2 || uMotion == 4) {
    float c = cos(aJ.z), s = sin(aJ.z);
    q.yz = vec2(q.y * c + q.z * s, q.z * c - q.y * s);
    m.yz = vec2(m.y * c + m.z * s, m.z * c - m.y * s);
  }
  q += vec3(sin(q.y * 7. + uTime * 2.), 2.2 + sin(q.x * 9. + q.z * 5.) * .6, cos(q.y * 5. + uTime)) * aJ.x * aJ.x * .5 * ramp(-.2, 1.9, q.y + .4);
  q *= aJ.w;
  // From the eye, not from where the bridge begins: a kilometre along, there are only tenths of millimetres left between
  // one number and the next, and the hand would tremble.
  mat3 turn = mat3(uModel);
  vec3 p = turn * (rot * q) + (turn * aI.xyz + uModel[3].xyz - uCam);
  vN = turn * (rot * m);
  // Lines of light, and hairs, never get thinner than a pixel. Hairs lie flat to the eye.
  if (what == 16.) p += rot * m * max(0., length(p) * uPixel * .62 - .012);
  if (what == 22. || what == 23.) {
    float w = aU.x * .04 * aJ.w;
    // Finer than a pixel, some are left out instead, so that far hair is thin and not thick.
    float least = max(length(p) * uPixel * .40, 1e-6), seed = fract(dot(aK, vec4(12.9, 78.2, 37.7, 91.3)) * 7.31);
    if (w != 0.) p += way(cross(p, vN), vec3(0)) * sign(w) * max(abs(w), least * ramp(seed * .9, seed * .9 + .1, abs(w) / least));
  }
  vE = p;
  vP = p + uCam;
  vO = o;
  vF = turn * (rot * ahead);
  vK = vec4(aK.rgb * aK.rgb, aK.a);
  vR = aR;
  vU = aU * 4.;
  vM = vec4(what, aJ.x, uMotion == 4 ? .55 : uMotion == 1 || uMotion == 2 ? 0. : aJ.z, aJ.y);
  // A leg in mid-stride stays behind the skirts of the coat, however far it swings.
  if (uMotion == 0 && uJoint.x > 0. && aJ.y != 0.) p += normalize(p) * .15 * step(.008, aR.z) * ramp(.34, .44, o.y);
  gl_Position = uLook * vec4(p, 1.);
}`;

const meshFS = `${HEAD}${FRAME}${ATMOSPHERE}${LIGHT}
in vec3 vP, vN, vO, vF, vE;
in vec4 vM, vK, vR;
in vec2 vU;
uniform float uHeld; // 1 for the lantern and hand in front of the eye
uniform float uVeil; // 1 where how much there is of something can be told by its samples
uniform float uSoul; // 1 for people, who can be only half there
uniform sampler2D uView; // what the painter paints, or what the mirror sees
uniform sampler2D uSkin, uStuff; // heights: pores and folds; weaves and grains
uniform int uShown;      // 0 nothing, 1 the painting, 2 the mirror
uniform vec4 uPicture;   // where the picture is on the easel
uniform vec2 uSize;
out vec4 oC;
bool is(float k) { return abs(vM.x - k) < .5; }
// Tips a normal by how a height changes from one pixel to the next.
vec3 raise(vec3 n, float hx, float hy) {
  vec3 x = dFdx(vE), y = dFdy(vE), a = cross(y, n), b = cross(n, x);
  float d = dot(x, a);
  return way(abs(d) * n - sign(d) * (hx * a + hy * b), n);
}
vec3 stuff(vec3 n, vec2 u, vec4 which, float deep) {
  vec2 x = dFdx(u), y = dFdy(u);
  float h = dot(texture(uStuff, u), which);
  return raise(n, (dot(texture(uStuff, u + x), which) - h) * deep, (dot(texture(uStuff, u + y), which) - h) * deep);
}
vec3 grainy(vec3 n, vec3 q, float deep) {
  vec2 u = q.xy + q.z * .37;
  vec2 x = dFdx(u), y = dFdy(u);
  float h = texture(uNoise, u).g;
  return raise(n, (texture(uNoise, u + x).g - h) * deep, (texture(uNoise, u + y).g - h) * deep);
}
struct Look {
  vec3 alb;     // its colour
  vec3 wrap;    // how far light bleeds round into the dark side, for each colour
  float gloss, shine;  // how small its highlight is, and how strong
  float sheen;  // fuzz that catches light at the edges
  int kind;     // 0 a surface, 1 hair, 2 silk
};
// What the lights do to it: diffuse light in x, y, z and the highlight in w.
vec4 lights(Look k, vec3 n, vec3 v, vec3 t) {
  vec4 sum = vec4(0);
  for (int i = 0; i < 3; i++) {
    if (uL[i].w <= 0.) continue;
    vec3 d = uL[i].xyz - vP;
    float r2 = dot(d, d);
    if (r2 > 2500.) continue;
    d *= inversesqrt(r2);
    bool near = uHeld > .5 && i == 0;
    float a = near ? uL[i].w * .062 / (r2 + .014) * .88 : uL[i].w / (.32 + r2 * .46 + r2 * r2 * .0075) * (1. - r2 / 2500.);
    float f = dot(n, d);
    vec3 on = max(vec3(0), (f + k.wrap) / (1. + k.wrap));
    if (k.kind == 1) on *= sqrt(max(0., 1. - sq(dot(t, d))));
    if (a * on.x < .001) continue;
    if (near) a *= mix(.30, 1., cage(-d));
    else if (uHeld > .5) a *= .8;
    else if (i == 0 && uShadeK.x > .5) a *= mix(is(18.) || is(24.) ? .26 : .05, 1., reached(vP + n * .012, grit(gl_FragCoord.xy) * 6.2832, 4)) * mix(.13, 1., cage(vP - uL[0].xyz)) * 1.12;
    else a *= shadow(vP, uL[i].xyz);
    vec3 h = way(d + v, n); // nothing, when the light is exactly behind it
    float s = k.kind == 0 ? pow(max(0., dot(n, h)), k.gloss) : pow(max(0., 1. - sq(dot(t, h))), k.gloss * .5);
    sum += a * vec4(on, s * (k.gloss + 8.) * .04 * max(0., f) * (k.shine + (1. - k.shine) * pow(1. - clamp(dot(h, v), 0., 1.), 5.)));
  }
  float ring = (distance(vP, uPulse.xyz) - uPulse.w) / (1.6 + uPulse.w * .07);
  sum.xyz += uPulseK * exp(-ring * ring);
  return sum;
}
// An eye: white, iris, pupil. g is where it looks, n which way this bit of it faces.
Look eye(inout vec3 n, vec3 v, bool cat) {
  vec3 f = normalize(vF), g = v, e = n;
  float a = acos(clamp(dot(g, f), -1., 1.)), lim = cat ? .5 : .55;
  vec3 side = g - f * dot(g, f);
  if (a > 1e-3) g = f * cos(min(a, lim)) + way(side, f) * sin(min(a, lim));
  g = normalize(mix(f, g, clamp(vM.w, 0., 1.)));
  float r = acos(clamp(dot(e, g), -1., 1.)) / (cat ? 1.02 : .50);
  vec3 x = normalize(cross(vec3(0, 1, 0), g)), y = cross(g, x);
  vec2 q = vec2(dot(e, x), dot(e, y));
  float an = atan(q.y, q.x), rays = texture(uNoise, vec2(an * .637, r * .10)).g, veins = texture(uNoise, vec2(an * .95, r * .35)).b;
  float pupil = cat ? length(q * vec2(3.9 - 1.6 * uDark, 1.)) * 1.38 : r * (2.55 - 1.1 * uDark);
  vec3 iris = (cat ? vec3(.050, .235, .60) : vK.rgb) * (.35 + 1.25 * rays) * mix(1.35, .55, ramp(.35, .98, r));
  iris *= ramp(.93, 1.10, pupil);
  vec3 white = vec3(.46, .40, .37) * (1. - .28 * ramp(.45, .75, veins) * vec3(.1, 1., 1.)) * mix(1., .55, ramp(1.2, 2.6, r));
  return Look(mix(iris, white, ramp(.93, 1.07, r)) * mix(.45, 1., vK.a), vec3(.3, .2, .15), 420., .06, 0., 0);
}
void main() {
  vec3 v = normalize(-vE), n = way(vN, v), t = n, face = cross(dFdx(vE), dFdy(vE));
  if (is(22.) || is(23.)) n = normalize(v - t * dot(v, t) + 1e-4);
  else if (dot(face, n) * dot(face, v) < 0.) n = -n;
  float edge = 0., ao = vK.a;
  if (vM.y > 0.) {
    float k = texture(uNoise, vO.xy * vec2(1.6, .9) + vO.z * .8).g * .55 + texture(uNoise, vO.zy * 5.).b * .3 + .12;
    if (k < vM.y * 1.1) discard;
    edge = ramp(.10, .0, k - vM.y * 1.1);
  }
  vec3 c;
  if (is(1.)) {
    // Glass, lit from inside by the flame.
    float rim = 1. - abs(dot(n, v)), glow = exp(-sq((vO.y + .188) * 24.));
    c = WHITE * vM.z * (.035 + .26 * glow + rim * rim * .22) + mix(vec3(.012, .009, .009), vec3(.010, .013, .018), uDark) + tone(vec3(.10, .003, .004)) * rim * uSky.x;
    c += WHITE * edge * 1.6 * ramp(0., .1, vM.y);
    oC = vec4(inFog(c, vP), 1.);
    return;
  }
  if (is(16.)) {
    // Lines of light, where a house was.
    vec3 w = vP - uCam;
    float d = length(w), flow = texture(uNoise, vec2(vP.x + vP.z, vP.y * 2.) * .05 + uTime * .013).r;
    oC = vec4(mix(night(w / d) + vec3(.60, .70, .86) * vM.z * (.35 + 1.2 * flow * flow), sky(w / d), fogAmount(vP, d)), 1.);
    if (grit(gl_FragCoord.xy + fract(uTime) * 61.) > vM.z * 1.4) discard;
    return;
  }
  if (is(17.)) {
    // Bones, which have a light of their own by now.
    float rim = 1. - abs(dot(n, v));
    n = grainy(n, vO * 1.3, .05);
    c = vec3(.46, .56, .70) * (.10 + .55 * (n.y * .5 + .5) + .7 * rim * rim) * (.6 + .6 * texture(uNoise, vO.zy * .13).g) * ao * uDark;
    oC = vec4(inFog(c, vP), 1.);
    return;
  }
  if (is(10.)) {
    // Through the door: whichever world this is not.
    float k = texture(uNoise, vO.xy * .23 + vec2(uTime * .012, -uTime * .02)).r;
    oC = vec4(mix(vec3(1.18, 1.14, 1.10), vec3(.86, .0015, .006), uPale) * (.72 + .5 * k) * vM.z, 1.);
    return;
  }
  if (is(6.)) {
    vec2 u = (vO.xy - uPicture.xy) / uPicture.zw;
    vec4 dab = texture(uNoise, u * vec2(3.1, 1.7)), fine = texture(uNoise, u * vec2(23., 13.));
    vec3 pic = vec3(.30, .004, .006) * (.5 + u.y);
    if (uShown == 1) pic = texture(uView, u + (dab.rg - .5) * vec2(.010, .016) + (fine.rg - .5) * .006).rgb;
    // Thick paint at the edges, where it isn't finished.
    vec2 e = min(u, 1. - u);
    float bare = ramp(.035 + .05 * dab.g, .02 + .05 * dab.g, min(e.x * 1.78, e.y));
    pic = mix(pic * (.86 + .3 * fine.g), vec3(.42, .39, .36), bare);
    float l = lit(vP, normalize(n + (fine.rgb - .5) * .25), .3, 0.);
    oC = vec4(inFog(pic * (.22 + .75 * min(l, 1.3)), vP), 1.);
    return;
  }
  if (is(9.)) {
    vec3 r = reflect(-v, n);
    vec3 seen = uShown == 2 ? texture(uView, gl_FragCoord.xy / uSize).rgb : sky(r) * .5;
    float old = texture(uNoise, vO.xy * .9).r, spots = ramp(.70, .86, texture(uNoise, vO.xy * 2.7 + .2).g);
    seen = seen * vec3(.84, .79, .78) * (1. - .75 * spots * old) + vec3(.004, .003, .003);
    oC = vec4(inFog(seen, vP), 1.);
    return;
  }

  Look k = Look(vK.rgb, vec3(.12), 30., .04, 0., 0);
  float glows = 0.;
  if (is(18.)) {
    // Skin: folds and pores, light bleeding through the thin parts, a little oil on top. Nails are smooth.
    vec2 x = dFdx(vU), y = dFdy(vU);
    float h = texture(uSkin, vU, -.4).r, deep = .0015 * vR.x;
    n = raise(n, (texture(uSkin, vU + x, -.4).r - h) * deep, (texture(uSkin, vU + y, -.4).r - h) * deep);
    float hollow = clamp((.60 - h) * 3.2, 0., 1.);
    k.alb *= mix(vec3(1), vec3(.62, .46, .42), hollow * vR.x);
    k.alb = mix(k.alb, vec3(dot(k.alb, vec3(.5, .35, .15))), .18);
    k.wrap = vec3(.50, .24, .16);
    k.gloss = mix(mix(20., 9., hollow), 130., vR.y);
    k.shine = mix(.045, .07, vR.y);
    k.sheen = .25;
  } else if (is(24.) || is(8.)) {
    bool cat = is(8.);
    k = eye(n, v, cat);
    if (cat) glows = .9 * vM.z;
  } else if (is(27.)) { k.gloss = 160.; k.shine = .08; k.wrap = vec3(.5, .2, .15); } // wet
  else if (is(19.) || is(2.)) {
    // Wool: a twill under a fuzz, lighter fibres here and there.
    bool woven = is(19.);
    vec2 u = woven ? vU * 17. : (vO.xy + vO.z * .7) * 14.;
    vec4 w = texture(uStuff, u);
    float worn = texture(uNoise, vU * 3.1 + vO.xy * .7).g, fleck = ramp(.72, .95, texture(uStuff, u * .73 + .3).a);
    n = stuff(n, u, vec4(1, 0, 0, .45), .00030);
    k.alb *= (.55 + .60 * w.r) * (.86 + .28 * worn) * (1. + .35 * fleck) * (uHeld > .5 ? 1. : .58);
    k.wrap = vec3(.18); k.gloss = 7.; k.shine = .008; k.sheen = 1.3;
  } else if (is(4.)) {
    n = stuff(n, vU * 26. + vO.xz * step(dot(vU, vU), 0.) * 26., vec4(0, 0, 1, .2), .00016);
    k.alb *= .84 + .3 * texture(uNoise, vO.xz * .8 + vO.y).r;
    k.wrap = vec3(.38, .34, .32); k.gloss = 12.; k.shine = .02; k.sheen = .3;
  } else if (is(3.) || is(26.)) {
    float worn = texture(uNoise, vO.xy * 2.3 + vO.z).g;
    n = stuff(n, (dot(vU, vU) > 0. ? vU : vO.xy + vO.z) * 21., vec4(0, 1, 0, .1), .00030);
    k.alb *= .7 + .7 * worn; k.gloss = mix(16., 60., worn); k.shine = .05;
  } else if (is(5.)) {
    // Wood: long grain, pores, old varnish that has gone from the edges.
    vec2 u = dot(vU, vU) > 0. ? vU * vec2(6., .55) : vec2(vO.x + vO.z, vO.y * .22 + vO.z * .3) * 2.1;
    float g = texture(uNoise, u).g, f = texture(uNoise, u * vec2(9., 2.3)).b, r = texture(uNoise, u * .31 + .4).r;
    n = raise(n, dFdx(f) * .00035, dFdy(f) * .00035);
    k.alb *= (.42 + .85 * g) * (.72 + .5 * f) * (.7 + .6 * r);
    k.gloss = mix(18., 90., r); k.shine = .05;
  } else if (is(0.)) {
    // Blacked iron: worn bright on the edges, a bloom of rust in the corners.
    float r = texture(uNoise, vO.xy * 5.3 + vO.z * 3.7).g, f = texture(uNoise, vO.zy * 21. + vO.x * 9.).b, d = texture(uNoise, vO.xz * 34. + vO.y * 19.).g;
    float rust = ramp(.60, .92, r * .8 + .30 * d + .30 * (1. - ao)) * step(.02, k.alb.r);
    k.alb = mix(k.alb * (.45 + .6 * f), vec3(.060, .029, .019) * (.5 + d), rust * .75);
    n = grainy(n, vO * 22., .00016 + .0004 * rust);
    k.gloss = mix(mix(74., 50., d), 9., rust); k.shine = mix(.10, .03, rust);
  } else if (is(28.)) { k.gloss = 110. * (.4 + texture(uNoise, vO.xy * 4.1 + vO.z).g); k.shine = .75; }
  else if (is(25.)) { k.kind = 2; k.gloss = 26.; k.shine = .035; k.sheen = .3; k.alb *= .72 + .3 * texture(uNoise, vec2(atan(vO.x, vO.z) * 2.5, vO.y * 1.2)).g; }
  else if (is(22.) || is(23.)) { k.kind = 1; k.gloss = is(22.) ? 64. : 24.; k.shine = is(22.) ? .016 + .05 * vK.r : .012; k.wrap = vec3(.35); k.alb *= (.34 + .5 * vU.y) * (.55 + .45 * ao); }
  else if (is(7.)) {
    // Scratches, long and pale, from whatever else is down there.
    for (int i = 0; i < 3; i++) {
      float a = float(i) * 1.9 + .5;
      vec2 u = mat2(cos(a), sin(a), -sin(a), cos(a)) * (vO.zy + float(i) * 7.3 + vO.x * .3) * vec2(.09, 1.9);
      float w = texture(uNoise, u * .21).g + .10 * texture(uNoise, u.yx * .07 + .2).r, d = max(fwidth(w), .0016);
      k.alb = mix(k.alb, vec3(.26, .26, .27), .42 * (1. - ramp(d, d * 2.2, abs(w - .60))) * ramp(.52, .60, texture(uNoise, vO.zy * .05 + float(i) * .31).b));
    }
    float g = texture(uNoise, vO.zy * vec2(.05, .16) + vO.x * .02).g;
    n = grainy(n, vO * vec3(.9, .9, .4), .05);
    k.alb *= (.35 + 1.1 * g); k.gloss = 26.; k.shine = .06;
  } else if (is(11.)) { k.gloss = 90.; k.shine = .06; k.wrap = vec3(.5, .2, .2); }
  else if (is(12.)) { k.gloss = 14.; k.shine = .01; k.wrap = vec3(.4); k.sheen = .7; }
  else if (is(30.)) {
    // A feather: barbs slanting off the shaft, which part here and there at the edge.
    float far = max(vR.x, .01) * .32, s = vU.y * far / .0009 - abs(vU.x) * far * 110., w = fwidth(s);
    float edge = abs(vU.x) + ramp(.75, 1., vU.y) * .3, split = texture(uNoise, vec2(s * .021, far * 9.)).b;
    if (edge > .80 + .45 * split && w < 1.5) discard;
    float fine = 1. - ramp(.35, 1.1, w);
    k.alb *= 1. + .55 * sin(s * 6.283) * fine;
    n = normalize(n + (cross(n, way(dFdx(vE), n)) * .16 * cos(s * 6.283)) * fine);
    k.kind = 0; k.gloss = 30.; k.shine = .055; k.sheen = 1.2; k.wrap = vec3(.15);
    k.alb += vec3(.001, .0015, .0045) * (1. - abs(dot(n, v)));
  } else if (is(13.)) { k.gloss = 20.; k.shine = .016; k.sheen = .3; }
  else if (is(14.)) { float g = texture(uNoise, vO.xy * 1.3 + vO.z).g; n = grainy(n, vO * 3.1, .006); k.alb *= .45 + 1.0 * g; k.gloss = 10.; k.shine = .01; }
  else if (is(15.)) {
    // Scales, each lying over the next.
    k.gloss = 60.; k.shine = .30;
    if (dot(vU, vU) > 0.) {
      vec2 u = vU * vec2(135., 150.);
      u.x += .5 * mod(floor(u.y), 2.);
      vec2 f = fract(u) - vec2(0., .5);
      float w = fwidth(u.x), r = length(vec2(f.x, f.y * 1.1)), here = 1. - ramp(.25, .8, w);
      n = normalize(n + normalize(vF * .001 + vec3(1e-5) + dFdx(vE)) * .30 * (r - .55) * here);
      k.alb *= mix(1., (.62 + .5 * ramp(.95, .45, r)) * (.8 + .4 * texture(uNoise, floor(u) * .037).g), here);
      k.shine *= mix(1., .4 + 1.2 * texture(uNoise, floor(u) * .071).b, here);
    } else { k.shine = .05; k.wrap = vec3(.5, .2, .2); }
  }
  else if (is(20.)) { k.gloss = 120.; k.shine = .05; }

  if (uSoul > .5 && vM.z > 0. && uHeld < .5) {
    // Somebody who isn't quite there: bright at the edges, gone at the feet, thin all through. The face is clearest.
    float rim = 1. - abs(dot(n, v)), foot = ramp(.05, 1.15, vO.y);
    float drift = texture(uNoise, vec2(vO.x + vO.z, vO.y * .6 - uTime * .05) * .45).g, skin = is(18.) || is(24.) || is(22.) ? 1. : 0.;
    float there = (.24 + .8 * rim * rim + .3 * drift + .45 * skin) * mix(.12, 1., foot) * min(1., vM.z * 1.6);
    float grain = grit(gl_FragCoord.xy + fract(uTime * 7.) * 61.);
    if (uVeil > .5) there += (grain - .5) * .24;
    if ((uVeil > .5 ? .04 : grain) > there) discard;
    vec3 side = normalize(vec3(uMoon.x, .55, uMoon.z) + 1e-4);
    float shape = (.10 + .9 * pow(clamp(dot(n, side) * .5 + .5, 0., 1.), 2.)) * ao * ao;
    vec3 own = vec3(.52, .62, .78) * vM.z * (.10 + 1.05 * rim * rim + .2 * drift + shape * (.35 + 1.1 * skin * (.35 + 1.3 * dot(vK.rgb, vec3(.4)))));
    if (is(24.)) own = vec3(.62, .74, .92) * vM.z * (.12 + 1.5 * dot(k.alb, vec3(.6)) + pow(max(0., dot(n, normalize(v + side))), 200.) * 3.);
    oC = vec4(inFog(own, vP), uVeil > .5 ? there : 1.);
    return;
  }
  vec3 along = k.kind == 2 ? way(cross(n, vec3(.02, 1., .01)), t) : t;
  float nv = clamp(dot(n, v), 0., 1.), pale = clamp(dot(k.alb, vec3(.5, .35, .15)) * 3.2, 0., 1.);
  vec4 l = lights(k, n, v, along) * vec4(vec3(mix(.45, 1., ao)), mix(.2, 1., ao));
  // Close to a flame the eye takes in less: pale things don't burn out, and black feathers and silk stay black.
  l.xyz = l.xyz / (1. + l.xyz * mix(.72, 1.05, uHeld) * max(pale, k.kind > 0 || is(13.) || is(30.) ? .55 : .12));
  if (k.kind > 0) l.w = l.w / (1. + 3. * l.w);
  if (is(23.) || is(13.) || is(30.)) l.w *= mix(.10, 1., pale) / (1. + l.w);
  k.alb *= 1. + k.sheen * pow(1. - nv, 3.);
  c = WHITE * (k.alb * l.xyz * mix(1.7, 1.45, pale) + l.w * (is(28.) ? k.alb * 2. : vec3(1)));
  c += k.alb * ambient(n) * mix(uHeld > .5 ? mix(7., 3.4, uDark) : 5., uHeld > .5 ? mix(3.6, 1.6, uDark) : 3.4, pale) * ao * (.4 + .6 * ao);
  // What the sky does on smooth things, and round every edge.
  if (k.gloss > 40. && k.kind == 0) c += sky(reflect(-v, n)) * (k.shine + (1. - k.shine) * pow(1. - nv, 5.)) * (is(28.) ? k.alb * 2. : vec3(.7)) * ao * ao * ramp(40., 130., k.gloss);
  float rim = pow(1. - nv, uHeld > .5 ? 3. : 4.);
  c += rim * tone(uHeld > .5 ? vec3(.05, .002, .003) : vec3(.035, .001, .002)) * mix(uSky.x, uHeld > .5 ? 1.4 : 2.2, uDark) * (n.y * .4 + .6) * ao;
  c += k.alb * glows;
  c += WHITE * edge * 1.6 * ramp(0., .1, vM.y);
  oC = vec4(uHeld > .5 ? c : inFog(c, vP), 1.);
}`;

const skyVS = `${HEAD}
uniform vec3 uRayX, uRayY, uRayZ;
out vec3 vD;
void main() {
  vec2 p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.);
  vD = uRayX * p.x + uRayY * p.y + uRayZ;
  gl_Position = vec4(p, .99999, 1.);
}`;

const skyFS = `${HEAD}${FRAME}${ATMOSPHERE}
in vec3 vD;
out vec4 oC;
float hash(vec3 p) {
  p = fract(p * .1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}
float stars(vec3 d, float px) {
  vec3 a = abs(d);
  vec2 u;
  float side;
  if (a.x > a.y && a.x > a.z) { u = d.yz / a.x; side = d.x > 0. ? 1. : 2.; }
  else if (a.y > a.z) { u = d.xz / a.y; side = d.y > 0. ? 3. : 4.; }
  else { u = d.xy / a.z; side = d.z > 0. ? 5. : 6.; }
  // Thickest along the pale river, and never evenly spread.
  vec3 q = vec3(d.x * .8 + d.y * .6, d.y * .8 - d.x * .6, d.z);
  float drift = texture(uNoise, vec2(atan(q.x, q.z) * .4775, q.y * .8)).r, river = exp(-sq((q.y - .16 - .22 * (drift - .5)) * 4.2));
  float few = .945 - .17 * river * ramp(.3, .8, drift) - .05 * drift;
  float s = 0., n = 21.;
  for (int i = 0; i < 3; i++) {
    vec2 g = u * n, c = floor(g);
    vec3 k = vec3(c, side + float(i) * 7.);
    float h = hash(k);
    vec2 at = vec2(hash(k + 3.7), hash(k + 9.1)) * .7 + .15;
    float r = length(g - c - at) / n, big = pow(hash(k + 5.3), 9.);
    float w = px * (.62 + .95 * big);
    s += step(few, h) * exp(-r * r / (w * w)) * (.14 + 2.2 * big) * (.75 + .25 * sin(uTime * (1. + 3. * h) + h * 60.));
    n *= 2.1;
  }
  return s;
}
// One eye, in units of half its width. Nearly shut, it could be a moon. x: how much of it is there.
vec4 eye(vec2 p, vec2 up, float open, float wide, float px) {
  float bow = pow(max(0., 1. - p.x * p.x), .78);
  float low = -mix(.40, .52, open) * bow, top = mix(-.235, .60, open) * bow;
  float in_ = ramp(-px, px, p.y - low) * ramp(-px, px, top - p.y) * step(abs(p.x), 1.);
  vec2 q = up - vec2(0., .03);
  float r = length(q), a = atan(q.y, q.x);
  float fibre = texture(uNoise, vec2(a * .9549, r * .16 + .1)).g * .65 + texture(uNoise, vec2(a * 2.5465, r * .5)).g * .35;
  vec3 blue = mix(vec3(.30, .82, 1.25), vec3(.012, .10, .42), ramp(.16, .92, r)) * (.35 + 1.25 * fibre * fibre * 1.6);
  blue += vec3(.22, .60, .72) * exp(-sq((r - .30 - .35 * wide) * 7.)) * fibre;
  float w = mix(.050, .60, wide) * pow(max(0., 1. - pow(abs(q.y) / mix(.60, .66, wide), 2.)), .62);
  blue *= ramp(w - .012 - px, w + .02 + px, abs(q.x));
  float crater = texture(uNoise, p * .31 + .2).r * .5 + texture(uNoise, p * .9).g * .5;
  vec3 pale = vec3(.72, .78, .84) * (.62 + .55 * crater);
  vec3 c = mix(pale, blue, uLids.w);
  c += vec3(.9, 1., 1.1) * exp(-dot((p - vec2(-.27, .26)) * vec2(1., 1.25), (p - vec2(-.27, .26)) * vec2(1., 1.25)) * 150.) * uLids.w * open;
  c *= mix(1., .30 + .70 * ramp(0., .34, top - p.y), open);
  return vec4(c, in_);
}
void main() {
  vec3 d = normalize(vD), c = sky(d);
  if (uDark > 0.) {
    float px = length(fwidth(d)) * .75, far = 1.;
    vec3 M = uMoon.xyz, X = normalize(vec3(-M.z, 0., M.x)), Y = cross(X, M);
    float z = dot(d, M);
    vec4 e = vec4(0);
    if (z > .2) {
      vec2 p = vec2(dot(d, X), dot(d, Y)) / z / uMoon.w;
      float w = px / uMoon.w * 1.2;
      // Whoever it belongs to is only there as a place without stars: a brow, a cheek, two ears.
      vec2 h = p + vec2(1.52, .2), ear = vec2(abs(h.x) - 2.05, h.y - 2.2);
      float head = length(h * vec2(.84, 1.02)) - 2.85;
      head = min(head, max(max(ear.x * .93 + ear.y * .37 - .98, -ear.x * .80 + ear.y * .60 - 1.15), -ear.y - 1.2));
      // Hair, standing out from it in all directions.
      float a = atan(h.x, h.y) / 6.2832, fur = (texture(uNoise, vec2(a * 9., length(h) * .10)).b - .5) * .34 + (texture(uNoise, vec2(a * 3., .3)).g - .5) * .30;
      float dark = ramp(.16, -.10, head + fur) * ramp(0., .25, uLids.z);
      far -= dark;
      c *= 1. - .62 * dark * uDark;
      float t = .20;
      mat2 turn = mat2(cos(t), -sin(t), sin(t), cos(t));
      e = eye(transpose(turn) * p, p, uLids.x, uLids.y, w);
      if (uLids.z > .001) {
        vec2 l = p + vec2(3.04, 0.);
        vec4 o = eye(turn * l, l, uLids.z, uLids.y, w);
        o.a *= ramp(0., .04, uLids.z);
        if (o.a > e.a) e = o;
      }
    }
    far *= ramp(-.03, .10, d.y);
    c += uDark * uDark * far * (1. - uSea.y) * vec3(.80, .88, 1.) * stars(d, px);
    c = mix(c, e.rgb * mix(1.15, .95, uLids.w), e.a * uDark);
  }
  oC = vec4(c + halos(d, 260.), 1.);
}`;

// Only depths, seen from the flame: what stands in its light.
const shadeFS = `${HEAD}
void main() {}`;

// The lantern's light in the fog around it, with the shadows that hang in it.
const beamFS = `${HEAD}${FRAME}${LANTERN}
uniform sampler2D uDepth;
uniform vec3 uLens; // nearest, farthest, strength
uniform vec2 uSize;
uniform int uSteps;
in vec3 vD;
out vec4 oC;
void main() {
  float z = texture(uDepth, gl_FragCoord.xy / uSize).r * 2. - 1.;
  float len = length(vD), far = min(2. * uLens.x * uLens.y / (uLens.y + uLens.x - z * (uLens.y - uLens.x)) * len, 60.);
  vec3 d = vD / len, q = uCam - uL[0].xyz;
  // Steps are closest together where the ray passes the flame, which takes the glare out of the sum.
  float b = dot(d, q), s = inversesqrt(max(dot(q, q) - b * b, 0.) + .012), a = atan(b * s), e = atan((far + b) * s);
  float turn = grit(gl_FragCoord.xy + fract(uTime * 3.) * 47.), sum = 0.;
  for (int i = 0; i < uSteps; i++) {
    float t = tan(mix(a, e, (float(i) + turn) / float(uSteps))) / s - b;
    vec3 p = uCam + d * t;
    float wisp = texture(uNoise, p.xz * .16 + vec2(p.y * .11 - uTime * .021, uTime * .013)).r * texture(uNoise, vec2(p.x + p.z, p.y * 1.6 + uTime * .05) * .23).g;
    vec3 o = p - uL[0].xyz;
    // The cap lets some past: a black column over the lantern would look like a mistake.
    sum += reached(p, turn * 6.2832, 1) * mix(cage(o), .75, ramp(.35, 1.25, o.y / max(length(o.xz), 1e-4))) * (.10 + 3.2 * wisp) / (1. + .22 * dot(o, o));
  }
  oC = vec4(vec3(.0068, .0050, .0047) * uL[0].w * uLens.z * (e - a) * s * sum / float(uSteps), 1.);
}`;

// Pale motes hanging everywhere in the air, some of them so far off they look like stars.
const dustVS = `${HEAD}${FRAME}
layout(location = 0) in vec4 aR;
uniform vec4 uDust; // box size, point scale, brightness, drift
uniform vec3 uAhead;
out float vA;
void main() {
  float box = uDust.x;
  vec3 drift = vec3(sin(uTime * .13 + aR.w * 20.) * .9 + uTime * .16, uTime * uDust.w * (.4 + aR.w) + sin(uTime * .3 + aR.w * 50.) * .3, cos(uTime * .11 + aR.w * 33.) * .9);
  vec3 mid = uCam + uAhead * box * .42;
  vec3 off = fract(aR.xyz + (drift - mid) / box) - .5, p = mid + off * box;
  float d = distance(p, uCam);
  float near = 0.;
  for (int i = 0; i < 3; i++) if (uL[i].w > 0.) near += uL[i].w / (1. + .35 * dot(uL[i].xyz - p, uL[i].xyz - p));
  float twinkle = .65 + .35 * sin(uTime * (.7 + aR.w * 2.) + aR.w * 90.);
  vA = (uDust.z * (.25 + .75 * aR.w * aR.w) + near * .55) * twinkle * ramp(.5, .4, max(abs(off.x), max(abs(off.y), abs(off.z)))) * ramp(.25, .9, d);
  gl_Position = uVP * vec4(p, 1.);
  float size = uDust.y * (.55 + aR.w * aR.w * 1.1) * (1. + 2.2 / (.6 + d * .5));
  gl_PointSize = clamp(size, 1., 9.);
}`;

const dustFS = `${HEAD}
uniform float uPale;
in float vA;
out vec4 oC;
void main() {
  vec2 q = gl_PointCoord * 2. - 1.;
  float a = ramp(1., .15, dot(q, q)) * vA;
  oC = vec4(vec3(1., .93, .90) * a * (1. - uPale), min(1., a * uPale * 1.5)); // ash, in the white
}`;

// Glowing things: flames, lamp haloes, the far lights.
const glowVS = `${HEAD}${FRAME}
layout(location = 0) in vec2 aQ;
layout(location = 1) in vec4 aI;  // position, size
layout(location = 2) in vec4 aJ;  // strength, kind (0 light, 1 flame, 2 waits for the wave, 3 ember, 4 blue, 5 cold), random, how much nearer than it is
uniform vec3 uRayX, uRayY;
uniform vec4 uWave;               // where the last lamp was lit, how far its light has run
out vec2 vQ;
out vec3 vA;
void main() {
  vec3 v = aI.xyz - uCam;
  float d = length(v), k = aJ.x;
  if (aJ.y > 1.5 && aJ.y < 2.5) {
    float late = uWave.w - distance(aI.xyz, uWave.xyz) - aJ.z * 30.;
    k *= ramp(0., 14., late) * (1. + 2.5 * exp(-late * .03) * step(0., late));
  }
  k *= exp(-pow(d / (uFog.x * 1.9), 1.5));
  float size = max(aI.w, d * uPixel * (aJ.y > 2.5 ? 5. : 9.));
  if (aJ.y > .5 && aJ.y < 1.5) size = aI.w;
  vec3 X = normalize(uRayX), Y = aJ.y > .5 && aJ.y < 1.5 ? vec3(0., 1., 0.) : normalize(uRayY);
  vec3 p = aI.xyz + (X * aQ.x + Y * aQ.y) * size - v / d * (aJ.y > .5 && aJ.y < 1.5 ? .07 : min(.12, d * .1) * ramp(1., 1.8, d));
  p = mix(uCam, p, 1. - aJ.w / max(d, .3)); // nearer or further off, but looking the same
  vQ = aQ;
  vA = vec3(k, aJ.yz);
  gl_Position = k > .0005 ? uVP * vec4(p, 1.) : vec4(2., 2., 2., 1.);
}`;

const glowFS = `${HEAD}
uniform float uTime;
in vec2 vQ;
in vec3 vA;
out vec4 oC;
void main() {
  float r = length(vQ);
  if (vA.y > .5 && vA.y < 1.5) {
    // A flame: a teardrop that leans and licks.
    vec2 q = vQ * vec2(1.9, 1.05);
    q.y += .42;
    float wob = sin(uTime * 11. + q.y * 5. + vA.z * 9.) * .5 + sin(uTime * 17.3 + q.y * 9.) * .3;
    q.x += wob * .13 * ramp(-.3, 1.2, q.y);
    float w = .36 * sqrt(max(0., q.y + .12)) * (1. - ramp(.25, 1.18 + .08 * wob, q.y));
    float body = ramp(w + 1e-4, w * .35, abs(q.x)) * step(-.12, q.y) * step(1e-3, w);
    float halo = exp(-r * r * 9.) * .25;
    vec3 c = mix(vec3(1., .80, .62), vec3(1., .97, .93), body);
    oC = vec4(c * vA.x * (body * 3.2 + halo) * ramp(1., .75, r), 0.);
    return;
  }
  float a = (exp(-r * r * 420.) * 1.5 + exp(-r * 8.) * .40 + exp(-r * 3.2) * .055) * ramp(1., .55, r);
  vec3 tint = vA.y > 4.5 ? vec3(.70, .85, 1.08) : vA.y > 3.5 ? vec3(.12, .46, 1.) : vA.y > 2.5 ? vec3(1., .16, .07) : vec3(1., .90, .86);
  oC = vec4(tint * a * vA.x, 0.);
}`;

// Drifting banks of fog between the bridges.
const mistVS = `${HEAD}${FRAME}
layout(location = 0) in vec2 aQ;
layout(location = 1) in vec4 aI; // position, half width
layout(location = 2) in vec4 aJ; // half height, strength, random, -
out vec2 vQ, vU;
out vec3 vP;
out float vA;
void main() {
  vec3 p = aI.xyz + vec3(aQ.x * aJ.w, aQ.y * aJ.x, aQ.x * aI.w);
  vec3 v = p - uCam;
  vQ = aQ;
  vU = vec2(aQ.x * aI.w, aQ.y * aJ.x) * .0021 + aJ.z * vec2(7., 3.);
  vP = p;
  vA = aJ.y;
  gl_Position = uVP * vec4(p, 1.);
}`;

const mistFS = `${HEAD}${FRAME}${ATMOSPHERE}
in vec2 vQ, vU;
in vec3 vP;
in float vA;
out vec4 oC;
void main() {
  float n = texture(uNoise, vU + vec2(uTime * .0011, 0.)).r * .62 + texture(uNoise, vU * 2.7 - vec2(uTime * .0017, uTime * .0006)).g * .38;
  vec2 e = 1. - vQ * vQ;
  float a = ramp(.36, .82, n) * e.x * e.y * vA;
  vec3 d = vP - uCam;
  float l = length(d);
  d /= l;
  a *= ramp(.05, .35, abs(d.x)) * ramp(22., 80., l);
  oC = vec4(sky(d) * 1.12 + vec3(.012, .009, .009) * uSky.x, a * (1. - uSea.y));
}`;

// The tide. A mirror from above; from below, a bright round window with the dark all about it.
const waterVS = `${HEAD}${FRAME}
layout(location = 0) in vec2 aQ;
out vec3 vP;
void main() {
  vP = vec3(uCam.x + aQ.x * 1400., uSea.x, uCam.z + aQ.y * 1400.);
  gl_Position = uVP * vec4(vP, 1.);
}`;

const waterFS = `${HEAD}${FRAME}${ATMOSPHERE}
uniform sampler2D uView; // the world upside down, when there is one
uniform int uShown;
uniform vec2 uSize;
in vec3 vP;
out vec4 oC;
void main() {
  vec3 v = vP - uCam;
  float d = length(v);
  v /= d;
  vec2 a = vP.xz * .021 + uTime * vec2(.006, .004), b = vP.xz * .083 - uTime * vec2(.011, -.007), c2 = vP.xz * .31 + uTime * vec2(.02, .013);
  vec2 w = (texture(uNoise, a).rg - .5) * .5 + (texture(uNoise, b).gr - .5) * .55 + (texture(uNoise, c2).rg - .5) * .5 * exp(-d * .05);
  float calm = 1. / (1. + d * .012);
  vec3 c;
  float alpha;
  if (v.y < 0.) {
    vec3 n = normalize(vec3(w.x * .34 * calm, 1., w.y * .34 * calm));
    vec3 r = reflect(v, n);
    r.y = abs(r.y);
    float fres = .10 + .90 * pow(1. - clamp(dot(-v, n), 0., 1.), 4.);
    vec3 seen = sky(r);
    if (uShown == 3) {
      // Long wavering reflections, like anything tall standing in still water.
      vec2 u = gl_FragCoord.xy / uSize + n.xz * vec2(.16, .42) / (1. + d * .03);
      seen = min(texture(uView, clamp(u, .002, .998)).rgb, 1.6);
    }
    c = mix(tone(vec3(.022, .0010, .0014)) * uSky.x, seen * .92, fres);
    for (int i = 0; i < 3; i++) {
      if (uL[i].w <= 0.) continue;
      vec3 l = uL[i].xyz - vP;
      float r2 = dot(l, l);
      c += vec3(1., .95, .9) * uL[i].w * pow(max(0., dot(r, l * inversesqrt(r2))), 90.) * .5 / (1. + r2 * .02);
    }
    alpha = mix(.86, 1., fres);
  } else {
    vec3 n = normalize(vec3(w.x * .62, -1., w.y * .62));
    float up = dot(v, -n), window = ramp(.50, .86, up);
    vec3 out_ = refract(v, n, 1.33);
    if (dot(out_, out_) < .01) out_ = vec3(v.x, .05, v.z);
    float net = pow(texture(uNoise, vP.xz * .06 + w * .10).a, 3.);
    c = mix(sky(vec3(v.x, -v.y, v.z)) * .55, sky(normalize(vec3(out_.x, abs(out_.y) * .5, out_.z))) * 1.5 + tone(vec3(.5, .02, .02)) * net * uSky.x * .8, window);
    alpha = mix(.90, .97, window);
  }
  float f = 1. - exp(-pow(d / uFog.x, uFog.y));
  oC = vec4(mix(c, sky(v), f) + halos(v, d), alpha);
}`;

// ---------------------------------------------------------------- post
const quadVS = `${HEAD}
out vec2 vU;
void main() {
  vec2 p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.);
  vU = p * .5 + .5;
  gl_Position = vec4(p, 0., 1.);
}`;

const downFS = `${HEAD}
uniform sampler2D uTex;
uniform vec2 uTexel;
uniform float uFirst, uPale;
in vec2 vU;
out vec4 oC;
vec3 tap(vec2 o) {
  vec3 c = texture(uTex, vU + o * uTexel).rgb;
  if (uFirst > .5) {
    c = sound(c.rgbb).rgb;
    // Only white light blooms; the red stays flat. Weighting stops single hot pixels from flickering.
    float w = min(c.r, min(c.g, c.b));
    c = c * ramp(mix(.10, .72, uPale), mix(.9, 1.5, uPale), w);
    c /= 1. + max(c.r, c.g) * .22;
  }
  return c;
}
void main() {
  vec3 c = tap(vec2(0)) * .25;
  c += (tap(vec2(-1, -1)) + tap(vec2(1, -1)) + tap(vec2(-1, 1)) + tap(vec2(1, 1))) * .125;
  c += (tap(vec2(-2, 0)) + tap(vec2(2, 0)) + tap(vec2(0, -2)) + tap(vec2(0, 2))) * .0625;
  oC = vec4(c, 1.);
}`;

const upFS = `${HEAD}
uniform sampler2D uTex;
uniform vec2 uTexel;
uniform float uGain;
in vec2 vU;
out vec4 oC;
void main() {
  vec3 c = texture(uTex, vU).rgb * .25;
  c += (texture(uTex, vU + uTexel * vec2(1, 0)).rgb + texture(uTex, vU - uTexel * vec2(1, 0)).rgb + texture(uTex, vU + uTexel * vec2(0, 1)).rgb + texture(uTex, vU - uTexel * vec2(0, 1)).rgb) * .125;
  c += (texture(uTex, vU + uTexel).rgb + texture(uTex, vU - uTexel).rgb + texture(uTex, vU + uTexel * vec2(1, -1)).rgb + texture(uTex, vU + uTexel * vec2(-1, 1)).rgb) * .0625;
  oC = vec4(c * uGain, 1.);
}`;

const finalFS = `${HEAD}
uniform sampler2D uTex, uBloom;
uniform vec2 uSize;
uniform float uSeed, uGrain, uVignette, uGlow;
uniform vec4 uFade; // colour, amount
in vec2 vU;
out vec4 oC;
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * .1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float grainAt(vec2 p) {
  // Clumped, like film: the average of a pixel and its neighbours.
  vec2 i = floor(p);
  return (hash(i) + hash(i + vec2(1, 0)) + hash(i + vec2(0, 1)) + hash(i + 1.)) * .5 - 1.;
}
void main() {
  vec2 q = vU - .5;
  // The lens spreads colours a little towards the corners.
  vec2 ca = q * dot(q, q) * .006;
  vec3 c = sound(vec4(texture(uTex, vU - ca).r, texture(uTex, vU).g, texture(uTex, vU + ca).b, 1.)).rgb;
  c += texture(uBloom, vU).rgb * uGlow;
  c *= 1. - uVignette * ramp(.16, .95, dot(q, q) * 1.7);
  // Shoulder above .55 so the reds keep their colour.
  vec3 hot = max(c - .55, 0.);
  c = min(c, .55) + .45 * (1. - exp(-hot / .45));
  c = pow(max(c, 0.), vec3(1. / 2.2));
  float l = dot(c, vec3(.4, .4, .2));
  float g = grainAt(vU * uSize / max(1., uSize.y / 1100.) + uSeed * vec2(917., 613.));
  c += g * uGrain * (.22 + 1.05 * c) * (.8 + .4 * l);
  c = mix(c, uFade.rgb, uFade.a);
  oC = vec4(c + (hash(vU * uSize + uSeed * 71.) - .5) / 255., 1.);
}`;

// Everything that ends up in the picture goes through `sound` first.
const kept = (fs) => `${fs.replace('void main() {', 'void paint() {')}
void main() {
  paint();
  oC = sound(oC);
}`;

export const SOURCES = {
  bay: [bayVS, kept(bayFS)],
  fur: [furVS, kept(furFS)],
  grass: [grassVS, kept(grassFS)],
  flower: [flowerVS, kept(flowerFS)],
  mesh: [meshVS, kept(meshFS)],
  meshShade: [meshVS, shadeFS],
  flowerShade: [flowerVS, shadeFS],
  grassShade: [grassVS, shadeFS],
  beam: [skyVS, kept(beamFS)],
  sky: [skyVS, kept(skyFS)],
  dust: [dustVS, kept(dustFS)],
  glow: [glowVS, kept(glowFS)],
  mist: [mistVS, kept(mistFS)],
  water: [waterVS, kept(waterFS)],
  down: [quadVS, downFS],
  up: [quadVS, upFS],
  final: [quadVS, finalFS],
};
