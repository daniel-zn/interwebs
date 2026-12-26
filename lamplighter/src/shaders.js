// GLSL. Everything is lit by at most three white lights (your lantern and the two nearest lamps) and
// sinks into the red. The fog colour depends only on direction, so far things dissolve into the sky exactly.

const HEAD = `
precision highp float;
precision highp int;
precision highp sampler2D;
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
uniform sampler2D uNoise;
`;

const ATMOSPHERE = `
vec3 sky(vec3 d) {
  float h = d.y;
  vec3 low = vec3(.044, .0080, .0088), mid = vec3(.40, .0062, .0080), high = vec3(.90, .0010, .0052);
  float a = smoothstep(uSky.y, uSky.z, h);
  vec3 c = mix(low, mid, smoothstep(0., .62, a));
  c = mix(c, high, smoothstep(.42, 1., a));
  // Red deepens again overhead.
  c *= 1. - .62 * smoothstep(.22, .95, h);
  // Slow curtains in the fog.
  float az = atan(d.x, d.z);
  float n = texture(uNoise, vec2(az * .3183, h * .55 - uTime * .0006)).r + texture(uNoise, vec2(az * .6366 + uTime * .0009, h * 1.3 + .37)).g * .5;
  c *= .68 + .36 * n;
  float b = max(dot(d, uBeacon), 0.);
  c += uSky.w * a * vec3(.50, .006, .006) * (pow(b, 6.) * .45 + pow(b, 40.) * .5);
  return c * uSky.x;
}
float fogAmount(vec3 p, float d) {
  float f = 1. - exp(-pow(d / uFog.x, uFog.y));
  float k = smoothstep(uFog.z - 34., uFog.z - 112., p.y);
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

const LIGHT = `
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
    float hit = smoothstep(r + soft, r - soft, length(q - d * t));
    hit *= smoothstep(o.y - .05, o.y + .02, h) * smoothstep(o.y + o.w + soft, o.y + o.w - soft, h);
    hit *= smoothstep(r * 1.02, r * 1.4, length(q));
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
    if (a > .002) a *= shadow(p, uL[i].xyz);
    s += a;
  }
  float ring = (distance(p, uPulse.xyz) - uPulse.w) / (1.6 + uPulse.w * .07);
  s += uPulseK * exp(-ring * ring);
  return s;
}
vec3 ambient(vec3 n) {
  return (vec3(.0125, .0088, .0090) + vec3(.040, .002, .003) * (n.y * .5 + .5)) * uSky.x;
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
vec3 lump(vec3 p) {
  float k = smoothstep(.2, 1.5, -p.y);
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
    float w = mix(1., .52, smoothstep(0., .75, t)) + .22 * smoothstep(.86, .97, t);
    w *= sqrt(max(0., 1. - pow(smoothstep(.95, 1., t), 2.)));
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
out vec3 vP, vN, vQ, vO;
void main() {
  vec3 q = vec3(aP.xy, aP.z + i2.w), R, F;
  vO = aN;
  vec3 p = bend(aP + lump(q) * vec3(1., 1., i3.w > .5 ? 0. : 1.), R, F);
  vP = p;
  vN = R * aN.x + vec3(0., aN.y, 0.) + F * aN.z;
  vQ = q;
  gl_Position = uVP * vec4(p, 1.);
}`;

const bayFS = `${HEAD}${FRAME}${ATMOSPHERE}${LIGHT}
in vec3 vP, vN, vQ, vO;
out vec4 oC;
void main() {
  vec3 n = normalize(vN), a = abs(normalize(vO));
  vec2 uv = a.y > .7 ? vQ.zx : a.x > .6 ? vQ.zy : vQ.xy;
  vec4 big = texture(uNoise, uv * .021), mid = texture(uNoise, uv * .13 + .3), fine = texture(uNoise, uv * .61);
  float leaf = fine.g * .7 + texture(uNoise, uv * 1.7 + .6).g * .45 + mid.g * .25 - .2;
  n = normalize(n + (vec3(fine.r, mid.r, fine.g) - .5) * 1.5);
  float alb = mix(.05, .74, smoothstep(.38, .82, leaf)) * (.55 + .8 * big.r);
  if (vO.y > .7) alb *= .30; // bare earth under the grass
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
  float grow = smoothstep(uRange.x, uRange.y, e) * (1. - smoothstep(uRange.z, uRange.w, e)) * size;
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
  h *= mix(.30, 1., smoothstep(.28, 1.15, worn));
  h *= smoothstep(.5, .40, abs(ds) / uRing.x) * smoothstep(uRing.y - 1.5, uRing.y + .5, abs(ds) + step(uRing.y, .01) * 9.);
  h *= (.8 + .2 * uRing.z) * step(-71.9, s) * step(s, uBay0.y - .05);
  float a = aR.w * 6.2832;
  vec3 lean = (R * cos(a) + F * sin(a)) * (.18 + .5 * aR.z * aR.z);
  // Blades spill over the edges.
  lean += R * sign(x) * smoothstep(2.7, 3.6, abs(x)) * .75;
  float gust = texture(uNoise, vec2(s * .012 - uTime * .035, x * .02 + uTime * .006)).r;
  lean += (R * .55 + F * .35) * (gust - .42) * 1.5 + R * .05 * sin(uTime * 2.6 + aR.w * 40. + s);
  // Pressed down where you stand.
  vec3 away = p - uFoot.xyz;
  float near = 1. - smoothstep(.06, .46, length(away.xz));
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
  float alb = mix(.02, 1., vB.x * vB.x * .6 + vB.x * .4) * (.30 + .80 * vB.y * vB.y) * (1. + vB.z * smoothstep(.45, .7, vB.x) * .5);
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
  float open = smoothstep(16., 3., distance(root, uL[0].xyz)) * .55 + .45;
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
  p = mix(root, p, smoothstep(34., 26., d) * uBloom);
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
  vec3 alb = vK.y < .5 ? vec3(.10, .09, .085) : vK.y < 1.5 ? mix(vec3(.16, .001, .003), vec3(.40, .006, .010), vK.x) : vec3(.55, .02, .02);
  vec3 c = alb * (min(l, 2.2) * (.55 + .45 * n.y) + .07 * uSky.x);
  oC = vec4(inFog(c, vP), 1.);
}`;

// Lamps, lanterns, people, your hand.
const meshVS = `${HEAD}${FRAME}
layout(location = 0) in vec3 aP;
layout(location = 1) in vec3 aN;
layout(location = 2) in float aM;
layout(location = 3) in vec4 aI;  // position, yaw
layout(location = 4) in vec4 aJ;  // dissolve, stride phase, glow, scale
uniform mat4 uModel;
out vec3 vP, vN, vO;
out vec4 vM;
void main() {
  vec3 q = aP;
  float leg = smoothstep(.95, .1, q.y) * step(1.5, aM) * step(.001, aJ.y);
  q.z += sin(aJ.y) * sign(q.x) * leg * .24;
  q.y += max(0., cos(aJ.y) * sign(q.x)) * leg * .05;
  q += vec3(sin(q.y * 7. + uTime * 2.), 2.2 + sin(q.x * 9. + q.z * 5.) * .6, cos(q.y * 5. + uTime)) * aJ.x * aJ.x * .5 * smoothstep(-.2, 1.9, q.y + .4);
  q *= aJ.w;
  float c = cos(aI.w), s = sin(aI.w);
  mat3 rot = mat3(c, 0., -s, 0., 1., 0., s, 0., c);
  vec4 p = uModel * vec4(rot * q + aI.xyz, 1.);
  vP = p.xyz;
  vN = mat3(uModel) * (rot * aN);
  vO = aP;
  vM = vec4(aM, aJ.xz, aI.w);
  gl_Position = uVP * p;
}`;

const meshFS = `${HEAD}${FRAME}${ATMOSPHERE}${LIGHT}
in vec3 vP, vN, vO;
in vec4 vM;
uniform float uHeld; // 1 for the lantern and hand in front of the eye
out vec4 oC;
void main() {
  vec3 n = normalize(vN), v = normalize(uCam - vP);
  if (dot(n, v) < 0. && vM.x > .5 && vM.x < 1.5) n = -n;
  float edge = 0.;
  if (vM.y > 0.) {
    float k = texture(uNoise, vO.xy * vec2(1.6, .9) + vO.z * .8).g * .55 + texture(uNoise, vO.zy * 5.).b * .3 + .12;
    if (k < vM.y * 1.1) discard;
    edge = smoothstep(.10, .0, k - vM.y * 1.1);
  }
  vec3 c;
  if (vM.x > .5 && vM.x < 1.5) {
    // Glass, lit from inside by the flame.
    float rim = 1. - abs(dot(n, v)), glow = exp(-pow((vO.y + .188) * 24., 2.));
    c = WHITE * vM.z * (.035 + .26 * glow + rim * rim * .22) + vec3(.012, .009, .009) + vec3(.10, .003, .004) * rim * uSky.x;
  } else {
    vec3 alb = vM.x < .5 ? vec3(.055) : vM.x < 2.5 ? vec3(.030, .026, .027) : vec3(.115, .098, .092);
    float gloss = vM.x < .5 ? 60. : vM.x < 2.5 ? 6. : 22., shine = vM.x < .5 ? .55 : vM.x < 2.5 ? .03 : .10;
    if (uHeld > .5) {
      vec3 l = uL[0].xyz - vP;
      float r2 = dot(l, l);
      l *= inversesqrt(r2);
      float cloth = vM.x > 1.5 ? texture(uNoise, vO.xy * vec2(9., 6.) + vO.z * 5.).g : .5;
      float weave = vM.x > 1.5 && vM.x < 2.5 ? .75 + .25 * sin(vO.z * 1400.) * sin((vO.x + vO.y) * 1400.) : 1.;
      n = normalize(vN + (cloth - .5) * .22);
      float a = uL[0].w * .062 / (r2 + .014), k = dot(n, l);
      c = WHITE * a * (alb * (max(0., k * .85 + .15)) * (.8 + .4 * cloth) * weave * 1.5 + shine * pow(max(0., dot(n, normalize(l + v))), gloss) * .5);
      float rim = pow(1. - max(dot(n, v), 0.), 3.);
      c += alb * ambient(n) * 9. + rim * vec3(.05, .002, .003) * uSky.x * (n.y * .4 + .6);
      oC = vec4(c, 1.);
      return;
    }
    // Under the hat there is nothing to see.
    if (vM.x > 1.5) alb *= .55 * (1. - .85 * smoothstep(1.53, 1.58, vO.y) * smoothstep(1.71, 1.69, vO.y));
    c = WHITE * alb * min(lit(vP, n, .2, 0.), 3.) * 1.7 + alb * ambient(n) * 5.;
    for (int i = 0; i < 2; i++) {
      vec3 l = uL[i].xyz - vP;
      float r2 = dot(l, l);
      c += WHITE * shine * uL[i].w / (.6 + r2 * .3) * pow(max(0., dot(n, normalize(normalize(l) + v))), gloss) * .5;
    }
    float rim = pow(1. - max(dot(n, v), 0.), 4.);
    c += rim * vec3(.035, .001, .002) * uSky.x;
  }
  c += WHITE * edge * 1.6 * smoothstep(0., .1, vM.y);
  oC = vec4(inFog(c, vP), 1.);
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
void main() {
  vec3 d = normalize(vD);
  oC = vec4(sky(d) + halos(d, 260.), 1.);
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
  vA = (uDust.z * (.25 + .75 * aR.w * aR.w) + near * .55) * twinkle * smoothstep(.5, .4, max(abs(off.x), max(abs(off.y), abs(off.z)))) * smoothstep(.25, .9, d);
  gl_Position = uVP * vec4(p, 1.);
  float size = uDust.y * (.55 + aR.w * aR.w * 1.1) * (1. + 2.2 / (.6 + d * .5));
  gl_PointSize = clamp(size, 1., 9.);
}`;

const dustFS = `${HEAD}
in float vA;
out vec4 oC;
void main() {
  vec2 q = gl_PointCoord * 2. - 1.;
  float a = smoothstep(1., .15, dot(q, q)) * vA;
  oC = vec4(vec3(1., .93, .90) * a, 0.);
}`;

// Glowing things: flames, lamp haloes, the far lights.
const glowVS = `${HEAD}${FRAME}
layout(location = 0) in vec2 aQ;
layout(location = 1) in vec4 aI;  // position, size
layout(location = 2) in vec4 aJ;  // strength, kind (0 light, 1 flame, 2 waits for the wave, 3 ember), random, -
uniform vec3 uRayX, uRayY;
uniform vec4 uWave;               // where the last lamp was lit, how far its light has run
out vec2 vQ;
out vec3 vA;
void main() {
  vec3 v = aI.xyz - uCam;
  float d = length(v), k = aJ.x;
  if (aJ.y > 1.5 && aJ.y < 2.5) {
    float late = uWave.w - distance(aI.xyz, uWave.xyz) - aJ.z * 30.;
    k *= smoothstep(0., 14., late) * (1. + 2.5 * exp(-late * .03) * step(0., late));
  }
  k *= exp(-pow(d / (uFog.x * 1.9), 1.5));
  float size = max(aI.w, d * uPixel * (aJ.y > 2.5 ? 5. : 9.));
  if (aJ.y > .5 && aJ.y < 1.5) size = aI.w;
  vec3 X = normalize(uRayX), Y = aJ.y > .5 && aJ.y < 1.5 ? vec3(0., 1., 0.) : normalize(uRayY);
  vec3 p = aI.xyz + (X * aQ.x + Y * aQ.y) * size - v / d * (aJ.y > .5 && aJ.y < 1.5 ? .07 : min(.12, d * .1) * step(1., d));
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
    q.x += wob * .13 * smoothstep(-.3, 1.2, q.y);
    float w = .36 * sqrt(max(0., q.y + .12)) * (1. - smoothstep(.25, 1.18 + .08 * wob, q.y));
    float body = smoothstep(w, w * .35, abs(q.x)) * step(-.12, q.y) * step(1e-3, w);
    float halo = exp(-r * r * 9.) * .25;
    vec3 c = mix(vec3(1., .80, .62), vec3(1., .97, .93), body);
    oC = vec4(c * vA.x * (body * 3.2 + halo) * smoothstep(1., .75, r), 0.);
    return;
  }
  float a = (exp(-r * r * 420.) * 1.5 + exp(-r * 8.) * .40 + exp(-r * 3.2) * .055) * smoothstep(1., .55, r);
  vec3 tint = vA.y > 2.5 ? vec3(1., .16, .07) : vec3(1., .90, .86);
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
  float a = smoothstep(.36, .82, n) * e.x * e.y * vA;
  vec3 d = vP - uCam;
  float l = length(d);
  d /= l;
  a *= smoothstep(.05, .35, abs(d.x)) * smoothstep(22., 80., l);
  oC = vec4(sky(d) * 1.12 + vec3(.012, .009, .009) * uSky.x, a);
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
uniform float uFirst;
in vec2 vU;
out vec4 oC;
vec3 tap(vec2 o) {
  vec3 c = texture(uTex, vU + o * uTexel).rgb;
  if (uFirst > .5) {
    // Only white light blooms; the red stays flat. Weighting stops single hot pixels from flickering.
    float w = min(c.r, min(c.g, c.b));
    c = c * smoothstep(.10, .9, w);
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
  vec3 c = vec3(texture(uTex, vU - ca).r, texture(uTex, vU).g, texture(uTex, vU + ca).b);
  c += texture(uBloom, vU).rgb * uGlow;
  c *= 1. - uVignette * smoothstep(.16, .95, dot(q, q) * 1.7);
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

export const SOURCES = {
  bay: [bayVS, bayFS],
  fur: [furVS, furFS],
  grass: [grassVS, grassFS],
  flower: [flowerVS, flowerFS],
  mesh: [meshVS, meshFS],
  sky: [skyVS, skyFS],
  dust: [dustVS, dustFS],
  glow: [glowVS, glowFS],
  mist: [mistVS, mistFS],
  down: [quadVS, downFS],
  up: [quadVS, upFS],
  final: [quadVS, finalFS],
};
