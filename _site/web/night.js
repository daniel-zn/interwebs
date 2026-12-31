// Draws the page with WebGL2: a concrete face at night in the rain. Each place is a screen the size of a building, set
// back into it, with a wet ledge in front that people cross. The name is a neon sign, bolted on above the first.
//
// Everything's in the page's own pixels: x across, y down, z out of the wall. The wall is z = 0, and what's on it lands
// exactly where the page has it. The big things are flat, so one shader finds what each pixel's line of sight meets,
// and what it meets again in the wet; the sign, being shaped, is felt out from its letters' distance field.
export const PLACES = 3, LETTERS = 12, PEOPLE = 40; // the most that can be in view at once
const LAYER = [1024, 640];

const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DArray;
uniform vec3 uEye;                // where we're looking from
uniform vec2 uMid, uLens;         // the middle of the window, on the page; how far the view's shifted to look from uEye
uniform float uFocal, uTime;
uniform int uPlaces;
uniform vec4 uBox[${PLACES}];     // each screen's hole in the wall: left, top, right, bottom
uniform vec4 uShow[${PLACES}];    // the picture on it, the one it's changing to, how far through that it is, brightness
uniform vec4 uDeep;               // how far back the screens are, how far out the ledges go, and their thickness; rain
uniform sampler2DArray uCovers;
uniform sampler2D uStone, uSign, uSpill, uFigures;
uniform vec4 uSignAt;             // the sign's grid on the page: left, top, and the size of a letter; 1 if there's a sign
uniform vec4 uSignGrid;           // where the grid starts, in letters, and how many letters across and down it is
uniform vec4 uSpillGrid;          // the same for the light it throws on the wall
uniform vec2 uSignZ;              // the back and front of the letters
uniform float uLit[${LETTERS}];   // how brightly each is burning
uniform vec2 uCentre[${LETTERS}]; // and where it is, in letters
uniform int uLetters;
uniform float uFlash;             // lightning
uniform vec4 uBeam;               // a light on the wall: where, how wide, how bright
uniform vec4 uCraft;              // what's flying past: where, how long, which way
uniform vec3 uCraftZ;

const vec3 NEON = vec3(1.0, 0.115, 0.022), NIGHT = vec3(0.0135, 0.0185, 0.0220), COLD = vec3(0.62, 0.80, 1.0);
float sq(float x) { return x * x; }
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 hash3(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }

/** What a screen is showing, seen this blurred. It changes a panel at a time. */
vec3 picture(int i, vec2 uv, float lod) {
  vec4 s = uShow[i];
  vec3 a = textureLod(uCovers, vec3(uv, s.x), lod).rgb;
  if (s.z > 0.0) {
    float part = lod > 3.5 ? s.z : step(hash(floor(uv * vec2(18.0, 8.0)) + s.y * 7.0), s.z);
    a = mix(a, textureLod(uCovers, vec3(uv, s.y), lod).rgb, part);
  }
  a = mix(vec3(dot(a, vec3(0.25, 0.60, 0.15))), a, 0.93);
  return pow(a, vec3(1.28)) * 1.55 * s.w;
}
vec2 onScreen(int i, vec2 p) { return (p - uBox[i].xy) / (uBox[i].zw - uBox[i].xy); }

/** What the wet air adds in front of a point of the page. */
vec3 haze(vec2 p) {
  vec3 sum = vec3(0.0);
  for (int i = 0; i < uPlaces; i++) {
    vec4 b = uBox[i];
    vec2 size = b.zw - b.xy, out_ = max(max(b.xy - p, p - b.zw), 0.0);
    float d = length(out_) / size.y;
    vec2 uv = clamp(onScreen(i, p), 0.04, 0.96);
    sum += picture(i, uv, 6.2) * (0.070 * exp(-d * 9.0) + 0.040 * exp(-d * 2.6));
  }
  if (uSignAt.w > 0.0) {
    vec2 s = (p - uSignAt.xy) / uSignAt.z;
    vec2 uv = (s - uSpillGrid.xy) / uSpillGrid.zw;
    sum += NEON * textureLod(uSpill, uv, 0.0).g * 0.16;
  }
  return sum;
}
vec4 place_(vec3 at) {            // where a point in space lands on the page, and how much nearer than the wall it looks
  float t = uFocal / max(1.0, uEye.z - at.z);
  return vec4(uMid + uLens + (at.xy - uEye.xy) * t, t, 0.0);
}
`;

const SHADERS = {
  // ---------------------------------------------------------------- the concrete, as one tile: how light it is, how
  // stained, and which way it slopes
  stone: [`#version 300 es
in vec2 aAt; out vec2 vAt; void main() { vAt = aAt * 0.5 + 0.5; gl_Position = vec4(aAt, 0, 1); }`, `#version 300 es
precision highp float;
in vec2 vAt; out vec4 oColor;
float hash(vec2 p, float n) { p = mod(p, n); vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p, vec2 n) {
  p *= n; vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  #define H(o) (fract(sin(dot(mod(i + o, n), vec2(127.1, 311.7)) + n.x) * 43758.5453))
  return mix(mix(H(vec2(0)), H(vec2(1, 0)), f.x), mix(H(vec2(0, 1)), H(vec2(1)), f.x), f.y);
}
float many(vec2 p, vec2 n) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * noise(p, n); n *= 2.0; a *= 0.5; } return s / 0.97; }
void main() {
  float slow = many(vAt + 0.05 * noise(vAt, vec2(6)), vec2(4)), fine = many(vAt, vec2(48));
  float grain = noise(vAt, vec2(512)), pit = smoothstep(0.80, 0.94, noise(vAt, vec2(150))) * smoothstep(0.42, 0.62, noise(vAt, vec2(9)));
  float run = many(vAt, vec2(46, 3)) * 0.6 + many(vAt, vec2(130, 5)) * 0.4; // where water has run down it
  float tone = 0.62 + 0.42 * (slow - 0.5) + 0.26 * (fine - 0.5) + 0.10 * (grain - 0.5) - 0.24 * pit;
  float high = 0.34 * noise(vAt, vec2(48)) + 0.17 * noise(vAt + 0.3, vec2(96)) + 0.10 * noise(vAt + 0.6, vec2(192)) - 0.42 * pit;
  oColor = vec4(tone, smoothstep(0.40, 0.72, run), 0.5 + 4.0 * vec2(dFdx(high), dFdy(high)));
}`],

  // ---------------------------------------------------------------- the wall, the screens, the ledges, the sign
  wall: [`#version 300 es
in vec2 aAt; void main() { gl_Position = vec4(aAt, 0, 1); }`, `${HEAD}
uniform vec4 uView;               // the canvas on the page: top, height, and its pixels to a page pixel; how fine to draw
uniform vec3 uPlain;              // the page's own colour, which the top edge fades to
out vec4 oColor;

const int WALL = 0, FLOOR = 1, EDGE = 2, UNDER = 3, SIDE = 4, LINTEL = 5, SCREEN = 6;

/** What a line from o along d meets first. (d always heads for the wall.) */
float meet(vec3 o, vec3 d, out int what, out int who) {
  float t = -o.z / d.z;
  bool inside = o.z <= 0.0;
  what = WALL; who = -1;
  if (inside) t = 0.0;
  vec2 p = o.xy + d.xy * t;
  for (int i = 0; i < uPlaces; i++) {
    vec4 b = uBox[i];
    if (p.x > b.x && p.x < b.z && p.y > b.y && p.y <= b.w + (inside ? 1.0 : 0.0)) who = i;
  }
  if (!inside) for (int i = 0; i < uPlaces; i++) {
    float up = uBox[i].w, s;
    if (d.y > 0.0) {
      s = (up - o.y) / d.y;
      float z = o.z + d.z * s;
      if (s > 1e-4 && s < t && z < uDeep.y) { t = s; what = FLOOR; who = i; }
    } else {
      s = (up + uDeep.z - o.y) / d.y;
      float z = o.z + d.z * s;
      if (s > 1e-4 && s < t && z < uDeep.y) { t = s; what = UNDER; who = i; }
    }
    s = (uDeep.y - o.z) / d.z;
    float y = o.y + d.y * s;
    if (s > 1e-4 && s < t && y > up && y < up + uDeep.z) { t = s; what = EDGE; who = i; }
  }
  if (what == WALL && who >= 0) {
    vec4 b = uBox[who];
    float tx = d.x == 0.0 ? 1e9 : ((d.x > 0.0 ? b.z : b.x) - o.x) / d.x, ty = d.y == 0.0 ? 1e9 : ((d.y > 0.0 ? b.w : b.y) - o.y) / d.y;
    float tz = (-uDeep.x - o.z) / d.z;
    t = min(tx, min(ty, tz));
    what = t == tz ? SCREEN : t == tx ? SIDE : d.y > 0.0 ? FLOOR : LINTEL;
  }
  return t;
}

/** How much of what a surface at right angles to a screen sees is that screen: this far from it, from a to b along it. */
float strip(float d, float a, float b) { return 0.5 * (d / sqrt(d * d + a * a) - d / sqrt(d * d + b * b)); }
float across(float d, float a, float b) { return 0.5 * (b / sqrt(d * d + b * b) - a / sqrt(d * d + a * a)); }

/** The screen's light on a floor or a ceiling: h is how far that is above or below the screen's nearest edge. */
vec3 lightOf(int i, vec3 p, float gone, bool floor_) {
  vec4 b = uBox[i];
  float d = p.z + uDeep.x + 1.0, z = max(p.z, 0.001);
  // From out here, the edges of the hole hide some of it.
  float left = b.x + max(0.0, b.x - p.x) * uDeep.x / z, right = b.z - max(0.0, p.x - b.z) * uDeep.x / z;
  if (right <= left) return vec3(0.0);
  float wide = across(d, left - p.x, right - p.x), tall = b.w - b.y;
  float up = strip(d, gone + (p.z > 0.0 && !floor_ ? gone * uDeep.x / z : 0.0), gone + tall);
  float near = clamp(d * 0.5 / tall, 0.03, 0.5);
  vec2 uv = vec2(clamp((p.x - b.x) / (b.z - b.x), 0.03, 0.97), floor_ ? 1.0 - near : near);
  return picture(i, uv, clamp(log2(d * 1024.0 / (b.z - b.x)) - 0.5, 3.0, 7.5)) * max(0.0, up) * max(0.0, wide) * 2.0;
}

vec4 stone(vec2 p, float lod) { return texture(uStone, p / 640.0, lod); }

/** The sign's light on the wall, and which way it's coming from. */
vec3 spill(vec2 p) {
  if (uSignAt.w < 0.5) return vec3(0.0);
  vec2 s = (p - uSignAt.xy) / uSignAt.z, uv = (s - uSpillGrid.xy) / uSpillGrid.zw;
  if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) return vec3(0.0);
  return texture(uSpill, uv).rba;
}
float litAt(vec2 p) {             // how bright the letters round here are
  if (uLetters == 0) return 1.0;
  vec2 at = (p - uSignAt.xy) / uSignAt.z;
  float sum = 0.0, all = 1e-5;
  for (int i = 0; i < uLetters; i++) { vec2 d = at - uCentre[i]; float w = 1.0 / (0.05 + sq(dot(d, d))); sum += w * uLit[i]; all += w; }
  return sum / all;
}

/** Bare concrete facing us, lit by whatever's about. */
vec3 concrete(vec2 p, bool edge) {
  vec4 k = stone(p, 0.0);
  vec2 slope = (k.ba - 0.502) * 2.4;
  float tone = k.r;
  if (!edge) {
    // Cast in panels, each a little different, with a groove between and four holes where the shuttering was tied.
    vec2 size = vec2(384.0, 236.0), at = p + vec2(130.0, 96.0), cell = floor(at / size), f = at - cell * size;
    vec2 g = min(f, size - f);
    float groove = min(g.x, g.y);
    tone *= 0.90 + 0.20 * hash(cell + 3.0);
    tone *= 1.0 - 0.72 * smoothstep(2.2, 0.8, groove);
    slope += (step(g.x, g.y) * vec2(f.x < g.x + 0.5 ? 1.0 : -1.0, 0.0) + step(g.y, g.x) * vec2(0.0, f.y < g.y + 0.5 ? 1.0 : -1.0)) * smoothstep(4.5, 2.4, groove) * smoothstep(1.2, 2.6, groove) * 0.55;
    vec2 tie = g - vec2(64.0, 52.0);
    float r = length(tie);
    tone *= 1.0 - 0.80 * smoothstep(5.0, 3.6, r);
    slope += normalize(tie + 0.001) * smoothstep(8.0, 5.5, r) * smoothstep(3.8, 5.2, r) * 0.7;
  }
  // Water has run down it, and is still running.
  float wet = k.g * (edge ? 0.6 : 1.0);
  tone *= 1.0 - 0.46 * wet;
  vec3 light = NIGHT * (1.0 + 0.7 * slope.y);
  vec3 s = spill(p);
  if (s.x > 0.0) {
    vec2 dir = s.yz;
    float shape = 1.0 - dot(slope, dir) * 2.2 / (0.25 + length(dir));
    light += NEON * s.x * litAt(p) * 1.15 * max(0.15, shape);
  }
  for (int i = 0; i < uPlaces; i++) {
    // What each ledge throws back up.
    vec4 b = uBox[i];
    float h = b.w - p.y, tall = b.w - b.y;
    if (h > 0.0 && h < tall * 1.9) {
      float side = across(uDeep.y * 0.8 + 0.25 * h, b.x - p.x, b.z - p.x);
      vec3 c = picture(i, vec2(clamp((p.x - b.x) / (b.z - b.x), 0.04, 0.96), 0.80), 6.5);
      light += c * strip(h, 0.0, uDeep.y * 1.5) * side * 0.85 * (1.0 - 1.1 * slope.y);
      light += c * side * 0.018 * exp(-h / tall);
    }
  }
  float d = length((p - uBeam.xy) / vec2(1.0, 0.82)) / uBeam.z;
  if (d < 2.0) light += COLD * uBeam.w * exp(-d * d * 2.6) * (1.0 - dot(slope, vec2(0.4, 0.9)));
  if (uFlash > 0.0) {
    float shade = 1.0;
    if (uSignAt.w > 0.5) {
      vec2 at = ((p - vec2(0.55, 0.85) * uSignZ.y - uSignAt.xy) / uSignAt.z - uSignGrid.xy) / uSignGrid.zw;
      if (at.x > 0.0 && at.x < 1.0 && at.y > 0.0 && at.y < 1.0) shade = 0.15 + 0.85 * smoothstep(-0.02, 0.05, texture(uSign, at).r);
    }
    light += vec3(0.50, 0.62, 0.82) * uFlash * shade * (1.0 - dot(slope, vec2(0.55, 1.1)) * 1.6);
  }
  return light * tone;
}

/** Rings where drops land on the wet. */
vec2 rings(vec2 p) {
  vec2 sum = vec2(0.0);
  for (int k = 0; k < 3; k++) {
    vec2 q = p / (26.0 + 9.0 * float(k)) + float(k) * 7.3, c = floor(q), f = q - c;
    float beat = uTime * 1.5 + hash(c + 5.0) * 9.0;
    vec3 h = hash3(c + floor(beat) * 1.7);
    float age = fract(beat), r = length(f - 0.3 - 0.4 * h.xy), w = r - age * 0.42;
    if (h.z < uDeep.w) sum += (f - 0.3 - 0.4 * h.xy) / (r + 0.01) * sin(w * 52.0) * exp(-abs(w) * 26.0) * (1.0 - age) * smoothstep(0.5, 0.3, r);
  }
  return sum;
}

/** What the ground in front of a screen reflects along a line, blurred. */
vec3 glimpse(int i, vec3 o, vec3 d, float blur) {
  vec4 b = uBox[i];
  float soft = 1.0 + blur * blur, to = max(0.0, -o.z / d.z);
  vec2 hole = o.xy + d.xy * to, back = o.xy + d.xy * ((-uDeep.x - o.z) / d.z);
  // Squashed, so more of the picture gets into the wet than a true mirror would show.
  vec2 uv = onScreen(i, back);
  uv.y = 1.0 - (1.0 - uv.y) * 2.3;
  vec2 past = max(b.xy - back, back - b.zw); // off the sides of the screen, it's the sides of the hole
  vec3 c = picture(i, clamp(uv, 0.002, 0.998), blur + smoothstep(0.0, 30.0, past.x) * 2.0) * 1.35 * mix(1.0, 0.22, smoothstep(-soft, soft, past.x));
  float wall = o.z > 0.0 ? smoothstep(-soft, soft, max(b.x - hole.x, hole.x - b.z)) : 0.0;
  return mix(c, NIGHT * 0.6 + c * 0.05, wall);
}

float puddle(vec2 p) { return smoothstep(0.60, 0.68, textureLod(uStone, p * vec2(0.21, 0.42) / 640.0 + 0.37, 2.0).r); }
vec3 ground(vec3 p, vec3 d, int i) {
  vec4 k = stone(p.xz * vec2(0.9, 1.3) + float(i) * 170.0, 0.0);
  float wet = puddle(p.xz);
  float joint = smoothstep(2.0, 0.8, 95.0 - abs(mod(p.x + 40.0, 190.0) - 95.0));
  vec2 stir = rings(p.xz) * (0.25 + 0.75 * wet);
  vec3 n = normalize(vec3(stir.x * 0.055 + (k.b - 0.502) * 0.16 * (1.0 - wet), -1.0, stir.y * 0.055));
  vec3 e = normalize(d), r = reflect(e, n);
  r.z = min(r.z, -0.02);
  float shine = 0.20 + 0.80 * pow(1.0 - clamp(-dot(e, n), 0.0, 1.0), 2.6), seen = p.z + uDeep.x;
  // Water's a mirror; the rest is rough, and smears what it shows up and down.
  vec3 sharp = glimpse(i, p, r, 1.6), soft = vec3(0.0);
  float jitter = fract(52.98 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711, 0.00584)))) - 0.5, blur = clamp(log2(seen * 0.16) + 1.6, 3.2, 5.8);
  for (int j = 0; j < 6; j++) {
    vec3 q = r;
    q.y *= 0.50 + (float(j) + jitter) * 0.26;
    q.x += (fract(float(j) * 0.618 + jitter * 0.4 + 0.5) - 0.5) * 0.55 * -q.z;
    soft += glimpse(i, p, q, blur) / 6.0;
  }
  vec3 lit = lightOf(i, p, 0.0, true) + NIGHT * 0.8 + vec3(0.5, 0.62, 0.82) * uFlash * step(0.0, p.z);
  vec3 dry = lit * k.r * (0.34 - 0.16 * wet) * (1.0 - 0.6 * joint) + soft * shine * 0.95;
  return mix(dry, dry * 0.35 + sharp * shine * 1.45, wet * (1.0 - joint));
}

/** The screen itself: thousands of lamps, in panels that don't quite match. */
vec3 lamps(int i, vec2 p, float scale) {
  vec4 b = uBox[i];
  vec2 size = b.zw - b.xy, n = floor(size / clamp(size.x / 520.0, 2.3, 3.2)), uv = (p - b.xy) / size;
  n = floor(n / 16.0 + 0.5) * 16.0;
  vec2 g = uv * n, f = fract(g) - 0.5, panel = floor(g / vec2(32.0, 24.0));
  float wide = scale * size.x / n.x; // of one lamp, in the canvas's pixels
  vec3 c = picture(i, (floor(g) + 0.5) / n, max(0.0, log2(${LAYER[0]}.0 / n.x) - 0.4));
  float dot_ = smoothstep(0.62, 0.22, length(f)) * 2.35, strength = smoothstep(2.0, 6.5, wide);
  c *= mix(1.0, dot_, strength * 0.86) * (0.94 + 0.10 * hash(panel + 11.0));
  vec2 seam = abs(fract(g / vec2(32.0, 24.0) + 0.5) - 0.5) * vec2(32.0, 24.0);
  c *= 1.0 - 0.22 * smoothstep(0.6, 0.2, min(seam.x, seam.y));
  return c * 1.32 + 0.004;
}

// ---------------------------------------------------------------- the sign
const float SHELL = 0.013, INSET = 0.050, TUBE = 0.0135;
vec4 letters(vec2 s) { return texture(uSign, (s - uSignGrid.xy) / uSignGrid.zw); }
/** The letters over a pixel: steel trays, open at the front, with a neon tube bent round the inside of each. */
vec4 sign_(vec3 o, vec3 d) {
  float deep = (uSignZ.y - uSignZ.x) / uSignAt.z;
  vec2 s0 = (o.xy + d.xy * ((uSignZ.y - o.z) / d.z) - uSignAt.xy) / uSignAt.z, step_ = d.xy / -d.z;
  vec2 lo = uSignGrid.xy + 0.02, hi = lo + uSignGrid.zw - 0.04;
  if (any(lessThan(s0, lo)) || any(greaterThan(s0, hi))) return vec4(0.0);
  float at = deep * 0.42, h = 0.0, run = sqrt(1.0 + dot(step_, step_)), dist = 1.0;
  vec4 f = letters(s0);
  float px = 1.0 / (uSignAt.z * uView.z), solid = 1.0 - smoothstep(-px, px, f.r - SHELL);
  int what = 0;
  for (int i = 0; i < 40; i++) {
    f = letters(clamp(s0 + step_ * h, lo, hi));
    float shell = abs(f.r) - SHELL, tube = length(vec2(f.g + INSET, h - at)) - TUBE, back = f.r < 0.0 ? deep - h : 9.0;
    dist = min(shell, min(tube, back));
    if (dist < 0.0016) { what = dist == tube ? 1 : dist == back ? 3 : 2; break; }
    h += max(dist, 0.002) / run * 0.92;
    if (h > deep) break;
  }
  float lit = uLit[int(f.b + 0.5)], near = length(vec2(f.g + INSET, h - at));
  vec3 c = vec3(0.0);
  float a = 0.0;
  if (what == 1) {
    // Hottest where you look straight into it.
    float face = clamp((at - h) / TUBE, 0.0, 1.0);
    c = mix(NEON * 2.6, vec3(6.5, 3.1, 1.6), pow(face, 2.2)) * lit + vec3(0.030, 0.027, 0.026) * (1.0 - lit) * (0.5 + pow(face, 18.0) * 9.0);
    a = 1.0;
  } else if (what == 2) {
    float in_ = f.r < 0.0 ? 1.0 : 0.0;
    vec3 steel = vec3(0.30, 0.31, 0.33);
    c = in_ * steel * NEON * lit * 0.105 / (0.012 + near * 0.42) + steel * (NIGHT * 1.2 + (1.0 - in_) * NEON * lit * 0.035 * smoothstep(0.0, deep, h));
    if (h < 0.004) c = steel * (NIGHT * 3.0 + NEON * lit * 0.62 + vec3(0.5, 0.62, 0.82) * uFlash);
    c += steel * vec3(0.5, 0.62, 0.82) * uFlash * 0.25;
    a = 1.0;
  } else if (what == 3) {
    float across_ = f.g + INSET, off = deep - at;
    float sheen = exp(-sq(across_ / 0.016)) * 0.55;
    c = vec3(0.16, 0.165, 0.175) * NEON * lit * (0.030 / (across_ * across_ + off * off * 0.55) + sheen) + NIGHT * 0.12;
    c += vec3(0.5, 0.62, 0.82) * uFlash * 0.03;
    a = 1.0;
  }
  a *= f.r < SHELL * 2.0 ? 1.0 : 0.0;
  if (what == 2 && h < 0.004) a = solid;
  return vec4(c * a, a);
}
/** The air round the tubes. */
vec3 bloom(vec3 o, vec3 d) {
  vec2 s = (o.xy + d.xy * ((mix(uSignZ.y, uSignZ.x, 0.42) - o.z) / d.z) - uSignAt.xy) / uSignAt.z;
  vec2 lo = uSignGrid.xy + 0.02, hi = lo + uSignGrid.zw - 0.04, in_ = clamp(s, lo, hi);
  vec4 f = letters(in_);
  float away = abs(f.g + INSET) + length(s - in_);
  return NEON * uLit[int(f.b + 0.5)] * (0.30 * exp(-away * 26.0) + 0.050 * exp(-away * 6.0));
}

/** What is at a point of the window. Also says where on the wall that is. */
vec3 look(vec2 p, out vec2 on) {
  vec3 o = uEye, d = vec3(p - uMid - uLens, -uFocal);
  on = o.xy + d.xy * max(0.0, o.z) / uFocal;
  int what, who;
  float t = meet(o, d, what, who);
  vec3 at = o + d * t, c;
  if (what == WALL || what == EDGE) c = concrete(what == EDGE ? at.xy + float(who) * 90.0 + 40.0 : at.xy, what == EDGE);
  if (what == WALL) {
    if (uSignAt.w > 0.5) {
      // Two rails hold the letters, with the light from behind them on the rails too.
      vec2 s = (o.xy + d.xy * ((uSignZ.x * 0.6 - o.z) / d.z) - uSignAt.xy) / uSignAt.z;
      float wide = uSignGrid.x + uSignGrid.z - 0.32;
      if (s.x > -0.12 && s.x < wide + 0.12 && s.y > 0.0 && s.y < uSignGrid.y + uSignGrid.w) {
        float r = min(abs(s.y - 0.26), abs(s.y - 0.78));
        if (r < 0.026) c = (vec3(0.05) + 0.16 * sqrt(1.0 - sq(r / 0.026))) * (NIGHT * 2.0 + NEON * litAt(at.xy) * spill(at.xy).x * 0.8 + vec3(0.5, 0.62, 0.82) * uFlash);
      }
    }
  } else if (what == SCREEN) {
    c = lamps(who, at.xy, uView.z * uFocal / (uEye.z + uDeep.x));
  } else if (what == FLOOR) {
    c = ground(at, d, who);
  } else if (what == EDGE) {
    // The front of a ledge: a wet lip along the top, and drips below it.
    float down = at.y - uBox[who].w;
    vec3 over = lightOf(who, vec3(at.x, at.y, uDeep.y - 2.0), 0.0, true);
    c += over * (0.62 * smoothstep(3.2, 0.4, down) + 0.030 * exp(-down * 0.10));
  } else {
    vec3 q = what == SIDE ? at.zyx : at.xzy;
    vec4 k = stone(vec2(q.x * 1.0 + 300.0, q.y), 0.0);
    if (what == SIDE) {
      vec4 b = uBox[who];
      float far = at.z + uDeep.x + 1.0, v = clamp((at.y - b.y) / (b.w - b.y), 0.03, 0.97);
      float f = strip(far, 0.0, b.z - b.x) * across(far, b.y - at.y, b.w - at.y) * 2.0;
      c = (picture(who, vec2(at.x < b.x + 2.0 ? 0.04 : 0.96, v), clamp(log2(far) + 0.2, 2.5, 6.0)) + picture(who, vec2(at.x < b.x + 2.0 ? 0.25 : 0.75, 0.5), 8.0)) * f * 0.55 * k.r * (1.0 - 0.4 * k.g);
    } else if (what == LINTEL) c = lightOf(who, at, 0.0, false) * 0.62 * k.r;
    else {
      // Looking up under a ledge, at the light from the screen below it.
      c = NIGHT * 0.5 * k.r;
      for (int i = 0; i < uPlaces; i++) {
        float gone = uBox[i].y - at.y;
        if (gone > 0.0 && gone < 900.0) c += lightOf(i, at, gone, false) * 0.6 * k.r;
      }
    }
  }
  c += haze(on);
  if (uSignAt.w > 0.5) {
    vec2 s = (on - uSignAt.xy) / uSignAt.z;
    if (all(greaterThan(s, uSignGrid.xy)) && all(lessThan(s, uSignGrid.xy + uSignGrid.zw))) {
      // On a screen that shows its pixels, the letters' edges are worth four looks.
      vec4 it = vec4(0.0);
      int looks = uView.w > 0.5 ? 4 : 1;
      for (int i = 0; i < looks; i++) it += sign_(o, looks > 1 ? d + vec3(i % 2 == 0 ? 0.28 : -0.28, i < 2 ? 0.28 : -0.28, 0) / uView.z : d);
      it /= float(looks);
      c = c * (1.0 - it.a) + it.rgb + bloom(o, d);
    }
  }
  return c;
}

/** Bright things go towards white, not flat. */
vec3 film(vec3 c) {
  c *= 1.12;
  return clamp((c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14), 0.0, 1.0);
}
void main() {
  vec2 p = vec2(gl_FragCoord.x / uView.z, uView.x + uView.y - gl_FragCoord.y / uView.z);
  vec2 on;
  vec3 c = look(p, on);
  c = pow(film(c), vec3(1.0 / 2.2));
  c = mix(uPlain, c, smoothstep(0.0, 56.0, on.y)) + (hash(gl_FragCoord.xy) - 0.5) / 160.0;
  oColor = vec4(c, 1.0);
}`],

  // ---------------------------------------------------------------- the last one of those, again
  same: [`#version 300 es
in vec2 aAt; void main() { gl_Position = vec4(aAt, 0, 1); }`, `#version 300 es
precision highp float; precision highp sampler2D;
uniform sampler2D uKept; out vec4 oColor;
void main() { oColor = texelFetch(uKept, ivec2(gl_FragCoord.xy), 0); }`],

  // ---------------------------------------------------------------- people, and once more upside down in the wet
  people: [`${HEAD}
in vec2 aAt;
in vec4 aWho, aHow;               // across, out from the wall, height, which way; row and column of the sheet, which place
uniform vec4 uView;
uniform float uFlip;
out vec2 vUv, vPage; out vec4 vHow; flat out int vPlace; out float vX;
void main() {
  int i = int(aHow.z); vPlace = i;
  vec4 b = uBox[i];
  float h = aWho.z * ${'REACH'}, w = h * ${'ASPECT'};
  vec2 q = vec2(aAt.x * 0.5, (aAt.y * 0.5 - 0.5)); // feet at 0, head at -1
  float feet = b.w + h * ${'UNDER'};
  vec3 at = vec3(aWho.x + q.x * w, feet + q.y * h, aWho.y);
  if (uFlip > 0.5) at.y = b.w * 2.0 - at.y;
  vec4 on = place_(at);
  vUv = (vec2(aHow.y, aHow.x) + vec2(q.x * aWho.w + 0.5, q.y + 1.0)) / vec2(8.0, 6.0);
  vPage = on.xy; vHow = vec4(aWho.y, h, aHow.w, q.y); vX = at.x;
  gl_Position = vec4(on.x / uView.y * uView.x * 2.0 - 1.0, 1.0 - (on.y - uView.z) / uView.w * 2.0, 0, 1);
}`, `${HEAD}
in vec2 vUv, vPage; in vec4 vHow; flat in int vPlace; in float vX;
uniform float uFlip;
out vec4 oColor;
vec3 film(vec3 c) { c *= 1.12; return clamp((c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14), 0.0, 1.0); }
void main() {
  vec4 b = uBox[vPlace];
  vec3 d = vec3(vPage - uMid - uLens, -uFocal);
  if (uFlip > 0.5) {
    // Only where there's a floor to see them in, and less the further from their feet.
    float s = (b.w - uEye.y) / d.y, z = uEye.z + d.z * s;
    if (d.y <= 0.0 || z > uDeep.y || z < -uDeep.x) discard;
    vec2 k = texture(uStone, vec2(vX * 0.9, z * 1.3) / 640.0).rb;
    float wet = smoothstep(0.60, 0.68, textureLod(uStone, vec2(vX, z) * vec2(0.21, 0.42) / 640.0 + 0.37, 2.0).r);
    vec4 f = texture(uFigures, vUv + vec2((k.y - 0.5) * 0.03, 0.0), 1.0);
    float a = (f.r + f.b * 0.4) * (0.42 + 0.34 * wet) * smoothstep(-0.95, -0.1, vHow.w);
    oColor = vec4(vec3(f.g * 0.35) * COLD, a);
    return;
  }
  if (uEye.y + d.y * (uEye.z - uDeep.y) / uFocal > b.w) discard; // behind the front of the ledge
  vec4 f = texture(uFigures, vUv), soft = textureLod(uFigures, vUv, 3.2);
  vec2 uv = clamp(onScreen(vPlace, vec2(vX, b.w - vHow.y * 0.7)), 0.02, 0.98);
  float beside = across_(vX, b, vHow.x);
  vec3 behind = picture(vPlace, uv, 4.6) * beside;
  // Black against the screen, with its light catching their edges.
  vec3 c = f.r * (vec3(0.0035) + behind * 0.55 * pow(1.0 - soft.r, 1.6) + vec3(0.5, 0.62, 0.82) * uFlash * 0.05);
  float a = max(f.r, f.b * 0.46);
  c += f.b * (behind * 0.24 + 0.004) + f.g * COLD * 1.9 + soft.g * COLD * 0.22;
  c += haze(vPage) * 0.55 * a;
  oColor = vec4(pow(film(c), vec3(1.0 / 2.2)), a);
}`],

  // ---------------------------------------------------------------- rain, and where it lands
  rain: [`${HEAD}
in vec2 aAt;
uniform vec4 uView;
uniform vec2 uFall;               // how far it's fallen; how many of these are drops landing
out vec2 vAt; out vec3 vColor;
void main() {
  float id = float(gl_InstanceID);
  vec3 h = hash3(vec2(id * 0.731 + 3.0, id * 1.37)), g = hash3(vec2(id * 2.11, id * 0.47 + 9.0));
  float wide = uView.y / uView.x, tall = uView.w;
  vAt = aAt;
  vec4 on;
  if (id >= uFall.y) {
    float z = mix(uDeep.y * 0.35, uFocal * 0.62, h.z * h.z), t = uFocal / (uEye.z - z), speed = 0.86 + 0.28 * g.x;
    // Falling past the window, wherever that is: the same drops come round again.
    float across_ = (wide + 260.0) / t, down = (tall + 240.0) / t;
    float y = mod(h.y * down + uFall.x * speed - uEye.y, down) - down * 0.5 + uEye.y;
    float x = mod(h.x * across_ + uFall.x * speed * 0.055, across_) - across_ * 0.5 + uMid.x;
    float long_ = mix(46.0, 92.0, g.y);
    vec3 at = vec3(x + aAt.x * 0.55 + aAt.y * long_ * 0.0275, y + aAt.y * long_ * 0.5, z);
    on = place_(at);
    on.x += aAt.x * 0.35;
    vColor = (haze(clamp(on.xy, vec2(0.0), vec2(wide, 1e6))) * 1.9 + NIGHT * 1.2 + vec3(0.5, 0.62, 0.82) * uFlash * 0.4) * mix(0.35, 1.0, g.z) * step(g.x, uDeep.w);
  } else {
    // A drop breaking on a ledge.
    float beat = uTime * (2.2 + g.y) + h.z * 7.0, age = fract(beat);
    vec3 now = hash3(vec2(id, floor(beat)));
    int i = int(id) % max(1, uPlaces);
    vec4 b = uBox[i];
    vec3 at = vec3(now.x * wide, b.w - 0.5, mix(uDeep.y * 0.05, uDeep.y * 0.98, now.y));
    float size = (3.0 + 5.0 * age) * (0.7 + 0.6 * now.z);
    at.xy += vec2(aAt.x * size, (aAt.y - 1.0) * size * 0.75);
    on = place_(at);
    vec2 uv = clamp(onScreen(i, vec2(at.x, b.w - 20.0)), 0.03, 0.97);
    vColor = (picture(i, uv, 6.0) * 1.1 * across_(at.x, b, at.z) + NIGHT) * (1.0 - age) * step(now.z, uDeep.w) * (uPlaces > 0 ? 1.0 : 0.0);
    vAt.y += 4.0;
  }
  gl_Position = vec4(on.x / wide * 2.0 - 1.0, 1.0 - (on.y - uView.z) / tall * 2.0, on.z > uFocal / 30.0 ? 9.0 : 0.0, 1);
}`, `${HEAD}
in vec2 vAt; in vec3 vColor; out vec4 oColor;
void main() {
  float a;
  if (vAt.y > 2.0) {
    vec2 p = vec2(vAt.x, vAt.y - 5.0);
    a = smoothstep(0.35, 0.0, abs(length(p) - 0.62)) * step(p.y, 0.1) * 0.5;
  } else a = (1.0 - vAt.x * vAt.x) * smoothstep(-1.0, 0.3, vAt.y) * smoothstep(1.0, 0.6, vAt.y);
  oColor = vec4(pow(vColor, vec3(0.72)) * a, 0.0);
}`],

  // ---------------------------------------------------------------- something flying past, and its lights in the rain
  craft: [`${HEAD}
in vec2 aAt;
uniform vec4 uView;
out vec2 vAt, vPage;
void main() {
  float long_ = uCraft.z, w = long_ * 4.2, h = long_ * 0.95;
  vec4 on = place_(vec3(uCraft.x + aAt.x * w * uCraft.w, uCraft.y + aAt.y * h, uCraftZ.x));
  vAt = aAt * vec2(4.2, 0.95); vPage = on.xy;
  gl_Position = vec4(on.x / uView.y * uView.x * 2.0 - 1.0, 1.0 - (on.y - uView.z) / uView.w * 2.0, 0, 1);
}`, `${HEAD}
in vec2 vAt, vPage; out vec4 oColor;
vec3 film(vec3 c) { c *= 1.12; return clamp((c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14), 0.0, 1.0); }
void main() {
  vec4 f = vec4(0.0);
  // It's 2 long here, and has the left half of the sheet's last row.
  if (abs(vAt.x) < 1.0 && abs(vAt.y) < 0.37) f = texture(uFigures, vec2(vAt.x * 0.25 + 0.25, (5.5 + vAt.y / 0.75) / 6.0));
  vec3 air = haze(vPage);
  // Its headlights, in the rain ahead of it; a red one that turns; and what holds it up.
  float ahead = vAt.x - 0.94, cone = ahead > 0.0 ? exp(-sq((vAt.y - 0.02 - ahead * 0.075) / (0.02 + ahead * 0.14))) * exp(-ahead * 1.25) * smoothstep(0.0, 0.06, ahead) : 0.0;
  float nose = length((vAt - vec2(0.94, 0.03)) * vec2(1.0, 1.0)), tail = length(vAt - vec2(-0.96, 0.02));
  float turn = pow(0.5 + 0.5 * sin(uTime * 4.2), 12.0), top = length(vAt - vec2(0.03, -0.27));
  float under = exp(-sq((vAt.y - 0.30) / 0.10)) * (exp(-sq((abs(vAt.x + 0.03) - 0.56) / 0.16)));
  vec3 light = COLD * (cone * 0.34 + 0.012 / (nose * nose + 0.010) * 0.5 + under * 0.13 * step(0.16, vAt.y))
    + vec3(1.0, 0.05, 0.02) * (turn * 0.010 / (top * top + 0.006) + 0.0035 / (tail * tail + 0.004)) * smoothstep(0.6, 0.2, min(top, tail));
  float edge = smoothstep(0.95, 0.6, abs(vAt.y)) * smoothstep(4.2, 3.4, abs(vAt.x));
  vec3 c = f.r * (vec3(0.004) + air * 0.8) + f.b * vec3(0.05, 0.08, 0.10) + f.g * COLD * 2.4 + light * edge;
  float a = f.r;
  oColor = vec4(pow(film(c), vec3(1.0 / 2.2)), a);
}`],
};

export async function createNight(canvas, figures, { REACH, ASPECT, UNDER }) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  const shared = `float across_(float x, vec4 b, float z) {   // how much of a screen someone out here, this far along, is in front of
  float s = max(30.0, z + uDeep.x);
  return clamp(0.5 + (x - b.x) / s, 0.0, 1.0) * clamp(0.5 + (b.z - x) / s, 0.0, 1.0);
}
`;
  const fill = (s) => (s.startsWith(HEAD) ? HEAD + shared + s.slice(HEAD.length) : s).replace('* REACH', `* ${REACH.toFixed(5)}`).replace('* ASPECT', `* ${ASPECT.toFixed(5)}`).replace('* UNDER', `* ${UNDER.toFixed(5)}`);
  const programs = {};
  for (const [name, sources] of Object.entries(SHADERS)) {
    const program = gl.createProgram();
    sources.forEach((source, i) => {
      const shader = gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER);
      gl.shaderSource(shader, fill(source));
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      programs[name] = { program, shaders: [...(programs[name]?.shaders ?? []), shader], at: {} };
    });
    ['aAt', 'aWho', 'aHow'].forEach((a, i) => gl.bindAttribLocation(program, i, a));
    gl.linkProgram(program);
  }
  // Compiling can take a while. Where the browser can say when it's done, let the page get on with things till then.
  const patient = gl.getExtension('KHR_parallel_shader_compile');
  while (patient && !gl.isContextLost() && Object.values(programs).some((p) => !gl.getProgramParameter(p.program, patient.COMPLETION_STATUS_KHR))) await new Promise((done) => setTimeout(done, 30));
  for (const [name, p] of Object.entries(programs)) {
    if (!gl.getProgramParameter(p.program, gl.LINK_STATUS)) throw new Error(`${name}: ${p.shaders.map((s) => gl.getShaderInfoLog(s)).join('') || gl.getProgramInfoLog(p.program)}`);
    for (let i = gl.getProgramParameter(p.program, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) {
      const { name: u } = gl.getActiveUniform(p.program, i);
      p.at[u.replace('[0]', '')] = gl.getUniformLocation(p.program, u);
    }
  }
  const UNITS = { uCovers: 0, uStone: 1, uSign: 2, uSpill: 3, uFigures: 4, uKept: 5 };
  const texture = (unit, target = gl.TEXTURE_2D, wrap = gl.CLAMP_TO_EDGE, min = gl.LINEAR) => {
    gl.activeTexture(gl.TEXTURE0 + UNITS[unit]);
    gl.bindTexture(target, gl.createTexture());
    gl.texParameteri(target, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(target, gl.TEXTURE_WRAP_T, wrap);
    gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, min);
  };
  const sharper = gl.getExtension('EXT_texture_filter_anisotropic');

  // One square to draw everything with, and who's where, for the people.
  const square = gl.createVertexArray(), crowd = gl.createVertexArray(), corners = gl.createBuffer(), who = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, corners);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  for (const array of [square, crowd]) {
    gl.bindVertexArray(array);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, who);
  gl.bufferData(gl.ARRAY_BUFFER, PEOPLE * 32, gl.DYNAMIC_DRAW);
  for (const [i, at] of [[1, 0], [2, 16]]) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, at);
    gl.vertexAttribDivisor(i, 1);
  }

  // The concrete is made once.
  const STONE = 1024;
  texture('uStone', gl.TEXTURE_2D, gl.REPEAT, gl.LINEAR_MIPMAP_LINEAR);
  if (sharper) gl.texParameterf(gl.TEXTURE_2D, sharper.TEXTURE_MAX_ANISOTROPY_EXT, 4);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, STONE, STONE, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  const target = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, target);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, gl.getParameter(gl.TEXTURE_BINDING_2D), 0);
  gl.viewport(0, 0, STONE, STONE);
  gl.useProgram(programs.stone.program);
  gl.bindVertexArray(square);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.deleteFramebuffer(target);
  gl.generateMipmap(gl.TEXTURE_2D);

  texture('uFigures', gl.TEXTURE_2D, gl.CLAMP_TO_EDGE, gl.LINEAR_MIPMAP_LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, figures);
  gl.generateMipmap(gl.TEXTURE_2D);
  texture('uCovers', gl.TEXTURE_2D_ARRAY, gl.CLAMP_TO_EDGE, gl.LINEAR_MIPMAP_LINEAR);
  texture('uSign');
  texture('uSpill');
  const pen = Object.assign(document.createElement('canvas'), { width: LAYER[0], height: LAYER[1] }).getContext('2d');
  const small = Object.assign(document.createElement('canvas'), { width: 16, height: 10 }).getContext('2d');

  const signed = { uSignAt: [0, 0, 1, 0], uSignGrid: [0, 0, 1, 1], uSpillGrid: [0, 0, 1, 1], uSignZ: [0, 1] };
  let centres = new Float32Array(LETTERS * 2), count = 0;
  const use = (name, view) => {
    const { program, at } = programs[name];
    gl.useProgram(program);
    for (const [u, unit] of Object.entries(UNITS)) if (at[u]) gl.uniform1i(at[u], unit);
    const set = (u, how, value) => at[u] && gl[how](at[u], value);
    set('uEye', 'uniform3fv', view.eye);
    set('uMid', 'uniform2fv', view.mid);
    set('uLens', 'uniform2fv', view.lens);
    set('uFocal', 'uniform1f', view.focal);
    set('uTime', 'uniform1f', view.time);
    set('uPlaces', 'uniform1i', view.places);
    set('uBox', 'uniform4fv', view.box);
    set('uShow', 'uniform4fv', view.show);
    set('uDeep', 'uniform4fv', view.deep);
    set('uLit', 'uniform1fv', view.lit);
    set('uCentre', 'uniform2fv', centres);
    set('uLetters', 'uniform1i', view.lit.every((v, i) => i >= count || v === 1) ? 0 : count);
    set('uFlash', 'uniform1f', view.flash);
    set('uBeam', 'uniform4fv', view.beam);
    set('uCraft', 'uniform4fv', view.craft);
    set('uCraftZ', 'uniform3fv', [view.craftZ, 0, 0]);
    for (const [u, value] of Object.entries(signed)) set(u, value.length === 2 ? 'uniform2fv' : 'uniform4fv', value);
    set('uPlain', 'uniform3fv', view.plain);
    return at;
  };

  // Most of it only changes when the page scrolls or the pointer moves, so it's kept between frames.
  let size = [1, 1, '1px', '1px'], kept = false, before = [], keep = gl.createFramebuffer(), picture = null;
  const draw = (view, k) => {
    gl.uniform4f(use('wall', view).uView, view.top, view.tall, k, k < 1.5 && !view.rough ? 1 : 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };

  return {
    gl,
    /** Be this big from the next time it's drawn: changing size clears it. */
    resize(w, h, scale) {
      const most = gl.getParameter(gl.MAX_TEXTURE_SIZE), s = Math.min(scale, most / w, most / h);
      size = [Math.round(w * s), Math.round(h * s), `${w}px`, `${h}px`];
    },
    /** The sign, as grids of how far things are from its letters and of the light it throws; or nothing. */
    sign(it) {
      before = [];
      signed.uSignAt[3] = it ? 1 : 0;
      if (!it) return;
      Object.assign(signed, { uSignAt: [it.x, it.y, it.size, 1], uSignZ: it.z });
      [centres, count] = [it.centres, it.centres.length / 2];
      if (!it.field) return;
      signed.uSignGrid = [it.grid.x0, it.grid.y0, it.grid.w * it.grid.step, it.grid.h * it.grid.step];
      signed.uSpillGrid = [it.wide.x0, it.wide.y0, it.wide.w * it.wide.step, it.wide.h * it.wide.step];
      gl.activeTexture(gl.TEXTURE0 + UNITS.uSign);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, it.grid.w, it.grid.h, 0, gl.RGBA, gl.FLOAT, it.field);
      gl.activeTexture(gl.TEXTURE0 + UNITS.uSpill);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, it.wide.w, it.wide.h, 0, gl.RGBA, gl.FLOAT, it.spill);
    },
    covers(n) {
      gl.activeTexture(gl.TEXTURE0 + UNITS.uCovers);
      gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.SRGB8_ALPHA8, ...LAYER, Math.max(1, n), 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    },
    /** Put a picture on layer i for a screen of this shape. `most` is how much of its width may be cropped away; `from`, how much of what's cropped of its height goes from the top. */
    cover(i, img, ratio, most = 1, from = 0.5) {
      before = [];
      const iw = img.naturalWidth, ih = img.naturalHeight, w = Math.max(Math.min(iw, ih * ratio), iw * (1 - most)), h = Math.min(ih, w / ratio), [W, H] = LAYER;
      const tall = (h / (w / ratio)) * H;
      pen.imageSmoothingEnabled = true;
      if (tall < H - 1) {
        // Not enough picture for a screen this tall: fill in with a blur of it.
        small.drawImage(img, (iw - ih * ratio) / 2, 0, ih * ratio, ih, 0, 0, 16, 10);
        pen.drawImage(small.canvas, 1, 1, 14, 8, 0, 0, W, H);
        pen.fillStyle = 'rgb(0 0 0 / 0.45)';
        pen.fillRect(0, 0, W, H);
      }
      pen.imageSmoothingEnabled = iw > 700; // most of the games are drawn in big square pixels
      pen.drawImage(img, (iw - w) / 2, (ih - h) * from, w, h, 0, (H - tall) / 2, W, tall);
      gl.activeTexture(gl.TEXTURE0 + UNITS.uCovers);
      gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, W, H, 1, gl.RGBA, gl.UNSIGNED_BYTE, pen.canvas);
      gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    },
    draw(view) {
      const [width, height] = size, k = width / view.wide;
      if (canvas.width !== width || canvas.height !== height) [canvas.width, canvas.height] = [width, height];
      [canvas.style.width, canvas.style.height] = [size[2], size[3]];
      gl.viewport(0, 0, width, height);
      gl.disable(gl.BLEND);
      gl.bindVertexArray(square);
      const now = [width, height, view.top, view.places, view.flash, ...view.eye, ...view.lens, ...view.box, ...view.show, ...view.lit, ...view.beam];
      if (now.length !== before.length || now.some((v, i) => v !== before[i])) {
        [before, kept] = [now, false];
        draw(view, k);
      } else {
        if (!kept) {
          // (Off its unit while it's drawn into.)
          gl.activeTexture(gl.TEXTURE0 + UNITS.uKept);
          gl.deleteTexture(picture);
          gl.bindTexture(gl.TEXTURE_2D, picture = gl.createTexture());
          gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, width, height);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
          gl.bindTexture(gl.TEXTURE_2D, null);
          gl.bindFramebuffer(gl.FRAMEBUFFER, keep);
          gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, picture, 0);
          draw(view, k);
          gl.bindFramebuffer(gl.FRAMEBUFFER, null);
          gl.bindTexture(gl.TEXTURE_2D, picture);
          kept = true;
        }
        // Drawn, not blitted: Chrome clears the canvas at a frame's first draw, after anything that isn't one.
        gl.useProgram(programs.same.program);
        gl.uniform1i(programs.same.at.uKept, UNITS.uKept);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        // But the rain never stops landing on the ground.
        gl.enable(gl.SCISSOR_TEST);
        for (let i = 0; i < view.places; i++) {
          const ey = view.eye[1], y1 = view.box[i * 4 + 3], at = (z) => ((view.mid[1] + view.lens[1] + ((y1 - ey) * view.focal) / (view.eye[2] - z)) - view.top) * k;
          const from = Math.floor(at(-view.deep[0])) - 1, to = Math.ceil(at(view.deep[1])) + 1;
          if (y1 <= ey || to < 0 || from > height) continue;
          gl.scissor(0, height - to, width, to - from);
          draw(view, k);
        }
        gl.disable(gl.SCISSOR_TEST);
      }
      let at;

      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      const window_ = [1, view.wide, view.top, view.tall];
      if (view.people) {
        gl.bindBuffer(gl.ARRAY_BUFFER, who);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, view.crowd, 0, view.people * 8);
        gl.bindVertexArray(crowd);
        at = use('people', view);
        gl.uniform4fv(at.uView, window_);
        for (const flip of [1, 0]) {
          gl.uniform1f(at.uFlip, flip);
          gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, view.people);
        }
        gl.bindVertexArray(square);
      }
      if (view.craft[2]) {
        at = use('craft', view);
        gl.uniform4fv(at.uView, window_);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      if (view.drops && view.deep[3] > 0) {
        gl.blendFunc(gl.ONE, gl.ONE);
        at = use('rain', view);
        gl.uniform4fv(at.uView, window_);
        gl.uniform2f(at.uFall, view.fallen, Math.round(view.drops * 0.3));
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, view.drops);
      }
    },
  };
}
