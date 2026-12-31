// Draws the page with WebGL2: a concrete face at night in the rain. Each place is a hallway running back into it, with
// a screen the size of a building at the far end, and a wet ledge out in front that people cross. The name is a neon
// sign, bolted on above the first.
//
// Everything's in the page's own pixels: x across, y down, z out of the wall. The wall is z = 0, and what's on it lands
// exactly where the page has it. It all has to move with the page, on a phone too, so a frame is only a few flat pieces
// with a couple of looks at a texture for each pixel. What light falls where is the slow part, but it doesn't depend on
// where you're looking from: it's worked out once, very coarsely, and again only when a screen changes ("baking").
export const LETTERS = 12, PEOPLE = 40;
const SMALL = [16, 10], HALL = [96, 96];

const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform vec3 uEye;                // where we're looking from
uniform vec2 uMid, uLens;         // the middle of the window, on the page; how far the view's shifted to look from uEye
uniform float uFocal, uTime;
uniform float uFlash;             // lightning
uniform vec4 uView;               // the canvas on the page: top, width, height; and its pixels to one of the page's
uniform vec2 uPage;               // how big the page is
uniform vec4 uBox[PLACES];        // each hallway's mouth in the wall: left, top, right, bottom
uniform vec4 uDeep;               // how far back the screens are, how far out the ledges go, and their thickness; rain
uniform sampler2D uStone, uFigures;
uniform sampler2D uSmall;         // baked: every screen, as a blur
uniform sampler2D uHall;          // baked: the light on each hallway's floor, sides and ceiling
uniform sampler2D uGlow;          // baked: the light on the wall, the whole way down the page; and beside it, in the air in front

const vec3 NEON = vec3(1.0, 0.115, 0.022), NIGHT = vec3(0.0135, 0.0185, 0.0220), COLD = vec3(0.62, 0.80, 1.0), FLASH = vec3(0.50, 0.62, 0.82);
float sq(float x) { return x * x; }
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 hash3(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }

// Eight bits are enough for light this dim if they're spent evenly on what it looks like.
vec3 pack(vec3 c) { return pow(clamp(c * 0.25, 0.0, 1.0), vec3(1.0 / 3.0)); }
vec3 unpack(vec3 c) { return c * c * c * 4.0; }
vec3 small(int i, vec2 uv) {
  vec2 n = vec2(${SMALL.join('.0, ')}.0);
  return unpack(textureLod(uSmall, (clamp(uv * n, vec2(0.5), n - 0.5) + vec2(0.0, n.y * float(i))) / vec2(n.x, n.y * float(PLACES)), 0.0).rgb);
}
/** part 0 is the floor, by how far across the page and how far from the screen to the end of the ledge; 1, 2 and 3 are
    the left, the right and the ceiling, by how far from the screen to the wall and how far down, or across. */
vec3 hall(int i, int part, vec2 uv) {
  vec2 from = part == 0 ? vec2(0.0) : vec2(32.0 * float(part - 1), 48.0), n = part == 0 ? vec2(96.0, 48.0) : vec2(32.0, 48.0);
  return unpack(textureLod(uHall, (from + clamp(uv * n, vec2(0.5), n - 0.5) + vec2(0.0, 96.0 * float(i))) / vec2(96.0, 96.0 * float(PLACES)), 0.0).rgb);
}
vec3 glow(vec2 p, float air) {
  float n = float(textureSize(uGlow, 0).x) * 0.5;
  return unpack(textureLod(uGlow, vec2((clamp(p.x / uPage.x * n, 0.5, n - 0.5) / n + air) * 0.5, p.y / uPage.y), 0.0).rgb);
}
vec2 onScreen(int i, vec2 p) { return (p - uBox[i].xy) / (uBox[i].zw - uBox[i].xy); }

/** How much water's lying at a point on a floor. */
float wetness(vec2 at) { return smoothstep(0.555, 0.65, textureLod(uStone, at * vec2(0.21, 0.42) / 640.0 + 0.37, WET).r); }

/** Where a point in space is on the canvas. */
vec4 place_(vec3 at) {
  float w = (uEye.z - at.z) / uFocal;
  vec2 on = (uMid + uLens - vec2(0.0, uView.x)) * w + at.xy - uEye.xy;
  return vec4(on.x / uView.y * 2.0 - w, w - on.y / uView.z * 2.0, 0.0, w);
}
/** Which point of the page a pixel's at, and which point of the wall it's looking towards. */
#define HERE vec2(gl_FragCoord.x / uView.w, uView.x + uView.z - gl_FragCoord.y / uView.w)
vec2 onWall(vec2 p) { return uEye.xy + (p - uMid - uLens) * max(0.0, uEye.z) / uFocal; }

/** How much of a screen someone here, this far along, is in front of. */
float beside(float x, vec4 b, float z) {
  float s = max(30.0, z + uDeep.x);
  return clamp(0.5 + (x - b.x) / s, 0.0, 1.0) * clamp(0.5 + (b.z - x) / s, 0.0, 1.0);
}
/** Bright things go towards white, not flat. */
vec3 film(vec3 c) {
  c *= 1.12;
  c = clamp((c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14), 0.0, 1.0);
  // To the power of 1 / 2.2, near enough, in the cheapest way there is: every pixel does this.
  vec3 a = sqrt(c);
  return a * 0.989 + sqrt(a) * 0.079 - c * 0.068;
}
`;
// What a screen's showing. It changes a panel at a time.
const PICTURE = `
uniform sampler2D uCover, uNext;
uniform vec3 uShow;               // how far through changing to the next picture; brightness; how many halvings from 1024 across
vec3 picture(vec2 uv, float lod) {
  lod = max(0.0, lod - uShow.z);
  vec3 a = textureLod(uCover, uv, lod).rgb;
  if (uShow.x > 0.0) a = mix(a, textureLod(uNext, uv, lod).rgb, lod > 3.5 ? uShow.x : step(hash(floor(uv * vec2(18.0, 8.0)) + 7.0), uShow.x));
  a = mix(vec3(dot(a, vec3(0.25, 0.60, 0.15))), a, 0.93);
  return a * sqrt(sqrt(a)) * 1.55 * uShow.y;
}
`;
const FULL = 'in vec2 aAt; void main() { gl_Position = vec4(aAt, 0, 1); }';
// A flat piece of the place: a corner, and the two sides from there.
const PIECE = `
in vec2 aAt;
uniform vec3 uFrom, uAlong, uUp;
out vec3 vAt;
void main() { vAt = uFrom + uAlong * (aAt.x * 0.5 + 0.5) + uUp * (aAt.y * 0.5 + 0.5); gl_Position = place_(vAt); }`;
// The same, in a hallway. Round it every so often is a slot with a light in it, the colour of what's on.
const LAMP = `
uniform int uI;
vec3 lampOf() {
  vec3 c = vec3(0.0);
  for (int k = 0; k < 8; k++) c += small(uI, vec2(0.15 + 0.233 * float(k % 4), k < 4 ? 0.3 : 0.7)) * 0.125;
  float most = max(c.r, max(c.g, c.b));
  return max(vec3(0.0), mix(vec3(most), c, 1.25)) / max(most, 0.02) * smoothstep(0.0, 0.05, most);
}
`;
const ROOM = PIECE.replace('void main() {', `${LAMP}flat out vec3 vLamp;
void main() {
  vLamp = lampOf();`);
const SLOTS = `
flat in vec3 vLamp;
/** How far apart the joints down a hallway are. There's a light in every other one. */
float ringed() { return uDeep.x / max(1.0, floor(uDeep.x / (uFocal * 0.1) + 0.5)); }
/** How far a point that's this far in is from the nearest light. */
float toLamp(float in_, float ring) { return in_ < 0.0 ? ring - in_ : abs(mod(in_, ring * 2.0) - ring); }
`;
const FINISH = '\nvoid finish(vec3 c) { oColor = vec4(film(c) + (hash(gl_FragCoord.xy) - 0.5) / 160.0, 1.0); }\n';

// How much of what a surface at right angles to a screen sees is that screen: this far from it, from a to b along it.
const STRIP = `
float strip(float d, float a, float b) { return 0.5 * (d / sqrt(d * d + a * a) - d / sqrt(d * d + b * b)); }
float across(float d, float a, float b) { return 0.5 * (b / sqrt(d * d + b * b) - a / sqrt(d * d + a * a)); }
`;

const WALL = (front) => `
in vec3 vAt; out vec4 oColor;
uniform vec4 uBeam;               // a light on the wall: where, how wide, how bright
${front ? `
uniform vec3 uPlain;              // the page's own colour, which the top edge fades to
uniform sampler2D uSign, uSpill;
uniform vec4 uSignAt;             // the sign's grid on the page: left, top, and the size of a letter; 1 if there's a sign
uniform vec4 uSignGrid;           // where the grid starts, in letters, and how many letters across and down it is
uniform vec4 uSpillGrid;          // the same for the light it throws on the wall
uniform vec2 uSignZ;              // the back and front of the letters
uniform float uLit[${LETTERS}];   // how brightly each is burning
uniform vec2 uCentre[${LETTERS}]; // and where it is, in letters
uniform int uLetters, uLooks;

/** The sign's light on the wall, and which way it's coming from. */
vec3 spill(vec2 p) {
  if (uSignAt.w < 0.5) return vec3(0.0);
  vec2 s = (p - uSignAt.xy) / uSignAt.z, uv = (s - uSpillGrid.xy) / uSpillGrid.zw;
  if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) return vec3(0.0);
  return textureLod(uSpill, uv, 0.0).rba;
}
float litAt(vec2 p) {             // how bright the letters round here are
  if (uLetters == 0) return 1.0;
  vec2 at = (p - uSignAt.xy) / uSignAt.z;
  float sum = 0.0, all = 1e-5;
  for (int i = 0; i < uLetters; i++) { vec2 d = at - uCentre[i]; float w = 1.0 / (0.05 + sq(dot(d, d))); sum += w * uLit[i]; all += w; }
  return sum / all;
}

const float SHELL = 0.013, INSET = 0.050, TUBE = 0.0135;
vec4 letters(vec2 s) { return textureLod(uSign, (s - uSignGrid.xy) / uSignGrid.zw, 0.0); }
/** The letters over a pixel: steel trays, open at the front, with a neon tube bent round the inside of each. */
vec4 sign_(vec3 o, vec3 d) {
  float deep = (uSignZ.y - uSignZ.x) / uSignAt.z;
  vec2 s0 = (o.xy + d.xy * ((uSignZ.y - o.z) / d.z) - uSignAt.xy) / uSignAt.z, step_ = d.xy / -d.z;
  vec2 lo = uSignGrid.xy + 0.02, hi = lo + uSignGrid.zw - 0.04;
  if (any(lessThan(s0, lo)) || any(greaterThan(s0, hi))) return vec4(0.0);
  float at = deep * 0.42, h = 0.0, run = sqrt(1.0 + dot(step_, step_)), dist = 1.0;
  vec4 f = letters(s0);
  // Nothing within reach of here, at any depth.
  if (f.r - SHELL > deep * length(step_) + 0.01) return vec4(0.0);
  float px = 1.0 / (uSignAt.z * uView.w), solid = 1.0 - smoothstep(-px, px, f.r - SHELL);
  int what = 0;
  for (int i = 0; i < STEPS; i++) {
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
    if (h < 0.004) c = steel * (NIGHT * 3.0 + NEON * lit * 0.62 + FLASH * uFlash);
    c += steel * FLASH * uFlash * 0.25;
    a = 1.0;
  } else if (what == 3) {
    float across_ = f.g + INSET, off = deep - at;
    float sheen = exp(-sq(across_ / 0.016)) * 0.55;
    c = vec3(0.16, 0.165, 0.175) * NEON * lit * (0.030 / (across_ * across_ + off * off * 0.55) + sheen) + NIGHT * 0.12;
    c += FLASH * uFlash * 0.03;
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
}` : ''}
${FINISH}
void main() {
  vec2 p = vAt.xy;
  vec4 k = texture(uStone, p / 640.0);
  vec2 slope = (k.ba - 0.502) * 2.4;
  // Cast in panels, each a little different, with a groove between and four holes where the shuttering was tied.
  vec2 size = vec2(384.0, 236.0), at = p + vec2(130.0, 96.0), cell = floor(at / size), f = at - cell * size, g = min(f, size - f);
  float groove = min(g.x, g.y), tone = k.r * (0.90 + 0.20 * hash(cell + 3.0)) * (1.0 - 0.72 * (1.0 - smoothstep(0.8, 2.2, groove)));
  slope += (step(g.x, g.y) * vec2(f.x < g.x + 0.5 ? 1.0 : -1.0, 0.0) + step(g.y, g.x) * vec2(0.0, f.y < g.y + 0.5 ? 1.0 : -1.0)) * (1.0 - smoothstep(2.4, 4.5, groove)) * smoothstep(1.2, 2.6, groove) * 0.55;
  vec2 tie = g - vec2(64.0, 52.0);
  float r = length(tie);
  tone *= 1.0 - 0.80 * (1.0 - smoothstep(3.6, 5.0, r));
  slope += tie / (r + 0.01) * (1.0 - smoothstep(5.5, 8.0, r)) * smoothstep(3.8, 5.2, r) * 0.7;
  tone *= 1.0 - 0.46 * k.g;       // water has run down it, and is still running
  vec3 light = NIGHT * (1.0 + 0.7 * slope.y) + glow(p, 0.0) * (1.0 - 1.1 * slope.y);
  if (uBeam.w > 0.0) {
    float d = length((p - uBeam.xy) / vec2(1.0, 0.82)) / uBeam.z;
    light += COLD * uBeam.w * exp(-d * d * 2.6) * (1.0 - dot(slope, vec2(0.4, 0.9)));
  }
  float shade = 1.0;
${front ? `
  vec3 s = spill(p);
  float lit = s.x > 0.0 ? litAt(p) : 0.0;
  light += NEON * s.x * lit * 1.15 * max(0.15, 1.0 - dot(slope, s.yz) * 2.2 / (0.25 + length(s.yz)));
  if (uFlash > 0.0 && uSignAt.w > 0.5) {
    vec2 at_ = ((p - vec2(0.55, 0.85) * uSignZ.y - uSignAt.xy) / uSignAt.z - uSignGrid.xy) / uSignGrid.zw;
    if (at_.x > 0.0 && at_.x < 1.0 && at_.y > 0.0 && at_.y < 1.0) shade = 0.15 + 0.85 * smoothstep(-0.02, 0.05, textureLod(uSign, at_, 0.0).r);
  }` : ''}
  if (uFlash > 0.0) light += FLASH * uFlash * shade * (1.0 - dot(slope, vec2(0.55, 1.1)) * 1.6);
  vec3 c = light * tone;
${front ? `
  vec3 o = uEye, d = vec3(HERE - uMid - uLens, -uFocal);
  vec2 on = (p - uSignAt.xy) / uSignAt.z;
  bool over = uSignAt.w > 0.5 && all(greaterThan(on, uSignGrid.xy)) && all(lessThan(on, uSignGrid.xy + uSignGrid.zw));
  if (over) {
    // Two rails hold the letters, with the light from behind them on the rails too.
    vec2 q = (o.xy + d.xy * ((uSignZ.x * 0.6 - o.z) / d.z) - uSignAt.xy) / uSignAt.z;
    float wide = uSignGrid.x + uSignGrid.z - 0.32;
    if (q.x > -0.12 && q.x < wide + 0.12 && q.y > 0.0 && q.y < uSignGrid.y + uSignGrid.w) {
      float rail = min(abs(q.y - 0.26), abs(q.y - 0.78));
      if (rail < 0.026) c = (vec3(0.05) + 0.16 * sqrt(1.0 - sq(rail / 0.026))) * (NIGHT * 2.0 + NEON * lit * s.x * 0.8 + FLASH * uFlash);
    }
  }` : ''}
  c += glow(p, 1.0);
${front ? `
  if (over) {
    // On a screen that shows its pixels, the letters' edges are worth four looks.
    vec4 it = vec4(0.0);
    for (int i = 0; i < uLooks; i++) it += sign_(o, uLooks > 1 ? d + vec3(i % 2 == 0 ? 0.28 : -0.28, i < 2 ? 0.28 : -0.28, 0) / uView.w : d);
    it /= float(uLooks);
    c = c * (1.0 - it.a) + it.rgb + bloom(o, d);
  }` : ''}
  finish(c);
${front ? '  oColor.rgb = mix(uPlain, oColor.rgb, smoothstep(0.0, 56.0, p.y));' : ''}
}`;

const SHADERS = {
  // ---------------------------------------------------------------- made once: the concrete, as one tile. How light it
  // is, how stained, and which way it slopes
  stone: [`#version 300 es
in vec2 aAt; out vec2 vAt; void main() { vAt = aAt * 0.5 + 0.5; gl_Position = vec4(aAt, 0, 1); }`, `#version 300 es
precision highp float;
in vec2 vAt; out vec4 oColor;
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
  oColor = vec4(tone, smoothstep(0.40, 0.72, run), 0.5 + SLOPE * vec2(dFdx(high), dFdy(high)));
}`],

  // ---------------------------------------------------------------- baked: what a screen's showing, as a blur
  small: [`${HEAD}${FULL}`, `${HEAD}${PICTURE}
uniform int uI; out vec4 oColor;
void main() { oColor = vec4(pack(picture((gl_FragCoord.xy - vec2(0.0, ${SMALL[1]}.0 * float(uI))) / vec2(${SMALL.join('.0, ')}.0), 6.2)), 1.0); }`],

  // ---------------------------------------------------------------- baked: a screen's light on its hallway and ledge
  hall: [`${HEAD}${FULL}`, `${HEAD}${PICTURE}${STRIP}
uniform int uI; out vec4 oColor;
/** On a floor or a ceiling: gone is how far that is above or below the screen's nearest edge. */
vec3 lightOf(vec4 b, vec3 p, bool floor_) {
  float d = p.z + uDeep.x + 1.0, z = max(p.z, 0.001);
  // From out in front, the edges of the hallway's mouth hide some of it.
  float left = b.x + max(0.0, b.x - p.x) * uDeep.x / z, right = b.z - max(0.0, p.x - b.z) * uDeep.x / z;
  if (right <= left) return vec3(0.0);
  float wide = across(d, left - p.x, right - p.x), tall = b.w - b.y, up = strip(d, 0.0, tall), near = clamp(d * 0.5 / tall, 0.03, 0.5);
  vec2 uv = vec2(clamp((p.x - b.x) / (b.z - b.x), 0.03, 0.97), floor_ ? 1.0 - near : near);
  return picture(uv, clamp(log2(d * 1024.0 / (b.z - b.x)) - 0.5, 3.0, 7.5)) * max(0.0, up) * max(0.0, wide) * 2.0;
}
void main() {
  vec4 b = uBox[uI];
  vec2 at = gl_FragCoord.xy - vec2(0.0, 96.0 * float(uI)), size = b.zw - b.xy;
  // Light that's been round the walls a few times by the time it gets here.
  vec3 all = picture(vec2(0.5), 9.0), c;
  if (at.y < 48.0) {
    vec3 p = vec3(at.x / 96.0 * uPage.x, b.w, at.y / 48.0 * (uDeep.x + uDeep.y) - uDeep.x);
    float out_ = max(0.0, p.z), off = max(0.0, max(b.x - p.x, p.x - b.z));
    c = lightOf(b, p, true) * 1.5 + all * 0.045 * exp(-(p.z + uDeep.x) / size.y * 0.55) * exp(-off / (12.0 + out_ * 0.9)) / (1.0 + sq(out_ / size.y) * 6.0);
  } else {
    int part = int(at.x / 32.0);
    vec2 uv = vec2(fract(at.x / 32.0), (at.y - 48.0) / 48.0);
    float far = uv.x * uDeep.x + 1.0;
    if (part < 2) {
      float y = mix(b.y, b.w, uv.y), x = float(part), f = strip(far, 0.0, size.x) * across(far, b.y - y, b.w - y) * 2.0;
      c = (picture(vec2(mix(0.04, 0.96, x), clamp(uv.y, 0.03, 0.97)), clamp(log2(far) + 0.2, 2.5, 6.0)) + picture(vec2(mix(0.25, 0.75, x), 0.5), 8.0)) * f * 0.50;
    } else c = lightOf(b, vec3(mix(b.x, b.z, uv.y), b.y, far - 1.0 - uDeep.x), false) * 0.85;
    c += all * 0.040 * exp(-far / size.y * 0.55);
  }
  oColor = vec4(pack(c), 1.0);
}`],

  // ---------------------------------------------------------------- baked: the light on the wall, and in the wet air
  glow: [`${HEAD}${FULL}`, `${HEAD}${STRIP}
uniform sampler2D uSpill;
uniform vec4 uSignAt, uSpillGrid;
uniform vec2 uSize; out vec4 oColor;
void main() {
  bool air = gl_FragCoord.x > uSize.x;
  vec2 p = (gl_FragCoord.xy - vec2(air ? uSize.x : 0.0, 0.0)) / uSize * uPage;
  vec3 c = vec3(0.0);
  for (int i = 0; i < COUNT; i++) {
    vec4 b = uBox[i];
    float h = b.w - p.y, tall = b.w - b.y;
    if (air) {
      float d = length(max(max(b.xy - p, p - b.zw), 0.0)) / tall;
      c += small(i, clamp(onScreen(i, p), 0.04, 0.96)) * (0.042 * exp(-d * 9.0) + 0.016 * exp(-d * 2.6));
    } else if (h > 0.0 && h < tall * 1.9) {
      // What each ledge throws back up, and what comes out round the mouth.
      float side = across(uDeep.y * 0.8 + 0.25 * h, b.x - p.x, b.z - p.x);
      c += small(i, vec2(clamp((p.x - b.x) / (b.z - b.x), 0.04, 0.96), 0.80)) * side * (strip(h, 0.0, uDeep.y * 1.5) * 0.85 + 0.018 * exp(-h / tall)) * (1.0 - smoothstep(1.5, 1.9, h / tall));
    }
  }
  if (air && uSignAt.w > 0.0) c += NEON * textureLod(uSpill, ((p - uSignAt.xy) / uSignAt.z - uSpillGrid.xy) / uSpillGrid.zw, 0.0).g * 0.16;
  oColor = vec4(pack(c), 1.0);
}`],

  // ---------------------------------------------------------------- the wall, and the part of it with the sign on
  wall: [`${HEAD}${PIECE}`, `${HEAD}${WALL(false)}`],
  front: [`${HEAD}${PIECE}`, `${HEAD}${WALL(true)}`],

  // ---------------------------------------------------------------- the hallways' sides and ceilings, and the ledges
  slab: [`${HEAD}${ROOM}`, `${HEAD}${PICTURE}${SLOTS}
in vec3 vAt; out vec4 oColor;
uniform int uI, uKind;            // 0 is the front of a ledge; 1, 2 and 3 the left, right and ceiling; 4 is under a ledge
${FINISH}
/** A line every so often: how much of this pixel's in the groove, and how much is on the lip that faces the screen. */
vec2 joint(float at, float every, float px) {
  float s = mod(at, every); s = s > every * 0.5 ? s - every : s;
  float h = max(1.5, px);
  return vec2((1.0 - smoothstep(h * 0.3, h, abs(s))), (1.0 - smoothstep(0.0, h, abs(s + h * 1.5)))) * min(1.0, 1.9 / h);
}
void main() {
  vec4 b = uBox[uI];
  vec3 c;
  if (uKind == 0 || uKind == 4) {
    vec4 k = texture(uStone, (uKind == 0 ? vAt.xy + float(uI) * 90.0 + 40.0 : vAt.xz + 300.0) / 640.0);
    if (uKind == 0) {
      // A wet lip along the top, and drips below it.
      float down = vAt.y - b.w;
      c = (NIGHT * (1.0 + 1.7 * (k.a - 0.502)) + glow(vAt.xy, 0.0) * 0.5 + FLASH * uFlash) * k.r * (1.0 - 0.28 * k.g)
        + hall(uI, 0, vec2(vAt.x / uPage.x, 1.0)) * (0.62 * (1.0 - smoothstep(0.4, 3.2, down)) + 0.030 * exp(-down * 0.10));
    } else c = (NIGHT * 0.5 + glow(vAt.xy + vec2(0.0, 90.0), 0.0) * 0.5) * k.r;
  } else {
    bool side = uKind < 3;
    vec2 q = side ? vAt.zy : vAt.zx, size = b.zw - b.xy;
    float wide = side ? size.y : size.x, v = (q.y - (side ? b.y : b.x)) / wide;
    vec4 k = texture(uStone, (q + vec2(300.0, 210.0 * float(uKind))) / 640.0);
    // Cast in rings, one after another all the way back, so you can see how far that is.
    float ring = ringed(), row = wide / max(1.0, floor(wide / 150.0 + 0.5));
    vec2 px = fwidth(q), back = joint(-q.x, ring, px.x), along = joint(v * wide, row, px.y);
    float corner = min(v, 1.0 - v) * wide, tone = k.r * (1.0 - 0.3 * k.g) * (0.86 + 0.26 * hash(vec2(floor(-q.x / ring), floor(v * wide / row) + float(uKind) * 9.0)));
    tone *= (1.0 - 0.80 * back.x) * (1.0 - 0.62 * along.x * step(row * 0.5, corner)) * (1.0 - 0.45 * exp(-corner / 16.0));
    c = (hall(uI, uKind, vec2((vAt.z + uDeep.x) / uDeep.x, v)) * (1.0 + 2.6 * back.y) + NIGHT * 0.35 + FLASH * uFlash * 0.25 * smoothstep(-uDeep.x * 0.5, 0.0, vAt.z)) * tone;
    float lamp = toLamp(-q.x, ring), slot = (1.0 - smoothstep(1.2, max(2.6, px.x), lamp)) * min(1.0, 2.6 / px.x) * (side ? smoothstep(0.0, 1.0, size.y - (vAt.y - b.y) - 6.0) : 1.0);
    c = mix(c, vLamp * 1.5, slot) + vLamp * tone * (0.085 * exp(-lamp / (ring * 0.10)) + 0.018 * exp(-lamp / (ring * 0.45)));
    // Damp, so the screen slides along it where you look along it.
    vec3 n = uKind == 1 ? vec3(1, 0, 0) : uKind == 2 ? vec3(-1, 0, 0) : vec3(0, 1, 0), e = normalize(vAt - uEye), r = reflect(e, n);
    float far = (vAt.z + uDeep.x) / max(0.02, -r.z), slick = sq(sq(1.0 - clamp(-dot(e, n), 0.0, 1.0)));
    vec2 uv = onScreen(uI, vAt.xy + r.xy * far);
    uv = abs(mod(uv + 1.0, 2.0) - 1.0);
    vec3 seen = FINE ? picture(clamp(uv, 0.01, 0.99), clamp(log2(far + 1.0) - 1.6, 3.0, 6.5)) : small(uI, uv);
    c += seen * slick * (0.10 + 0.34 * k.r) * (1.0 - 0.7 * back.x);
  }
  finish(c + glow(onWall(HERE), 1.0));
}`],

  // ---------------------------------------------------------------- the floor, wet, in the hallway and out on the ledge
  floor: [`${HEAD}${ROOM}`, `${HEAD}${PICTURE}${SLOTS}
in vec3 vAt; out vec4 oColor;
uniform int uI;
${FINISH}
/** Rings where drops land on the wet. */
vec2 rings(vec2 p) {
  vec2 sum = vec2(0.0);
  for (int k = 0; k < RINGS; k++) {
    vec2 q = p / (26.0 + 9.0 * float(k)) + float(k) * 7.3, c = floor(q), f = q - c;
    float beat = uTime * 1.5 + hash(c + 5.0) * 9.0;
    vec3 h = hash3(c + floor(beat) * 1.7);
    float age = fract(beat), r = length(f - 0.3 - 0.4 * h.xy), w = r - age * 0.42;
    if (h.z < uDeep.w) sum += (f - 0.3 - 0.4 * h.xy) / (r + 0.01) * sin(w * 52.0) * exp(-abs(w) * 26.0) * (1.0 - age) * (1.0 - smoothstep(0.3, 0.5, r));
  }
  return sum;
}
/** What it reflects along a line, blurred. */
vec3 glimpse(vec4 b, vec3 o, vec3 d, float blur) {
  float soft = 1.0 + blur * blur, to = max(0.0, -o.z / d.z), hole = o.x + d.x * to;
  // Squashed, so more of the picture gets into the wet than a true mirror would show.
  vec2 uv = onScreen(uI, o.xy + d.xy * ((-uDeep.x - o.z) / d.z));
  uv.y = 1.0 - (1.0 - uv.y) * 1.45;
  // Off the sides of the screen it's the damp sides of the hallway, with the screen in them again; and over it, the ceiling.
  float past = max(-uv.x, uv.x - 1.0) * (b.z - b.x), over = -uv.y;
  uv.x = abs(mod(uv.x + 1.0, 2.0) - 1.0);
  vec3 c = picture(clamp(uv, 0.002, 0.998), blur + smoothstep(0.0, 30.0, past) * 2.0) * 1.35 * mix(1.0, 0.22, smoothstep(-soft, soft, past)) * mix(1.0, 0.15, smoothstep(0.0, 0.25, over));
  // And the lights in the sides.
  float away = max(0.0, d.x < 0.0 ? (b.x - o.x) / min(d.x, -1e-4) : (b.z - o.x) / max(d.x, 1e-4)), in_ = -(o.z + d.z * away), ring = ringed(), thick = 2.0 + 5.0 * soft + away * 0.012;
  if (in_ > 0.0 && in_ < uDeep.x && -d.y * away < b.w - b.y) c += vLamp * 1.5 * exp(-sq(toLamp(in_, ring) / thick)) * 2.2 / thick;
  return o.z > 0.0 ? mix(c, NIGHT * 0.6 + c * 0.05, smoothstep(-soft, soft, max(b.x - hole, hole - b.z))) : c;
}
void main() {
  vec4 b = uBox[uI], k = texture(uStone, (vAt.xz * vec2(0.9, 1.3) + float(uI) * 170.0) / 640.0);
  float wet = wetness(vAt.xz);
  float ring = ringed(), px = fwidth(vAt.z);
  float seam = max((1.0 - smoothstep(0.8, 2.0, 95.0 - abs(mod(vAt.x + 40.0, 190.0) - 95.0))), vAt.z < -4.0 ? (1.0 - smoothstep(0.5, max(1.6, px), abs(mod(vAt.z + ring * 0.5, ring) - ring * 0.5))) * min(1.0, 1.6 / px) : 0.0);
  vec2 stir = vAt.z > -90.0 ? rings(vAt.xz) * (0.25 + 0.75 * wet) * smoothstep(-90.0, 0.0, vAt.z) : vec2(0.0);  // the rain only gets so far in
  vec3 n = normalize(vec3(stir.x * 0.055 + (k.b - 0.502) * 0.16 * (1.0 - wet), -1.0, stir.y * 0.055)), e = normalize(vAt - uEye), r = reflect(e, n);
  r.z = min(r.z, -0.02);
  float shine = 0.20 + 0.80 * pow(1.0 - clamp(-dot(e, n), 0.0, 1.0), 2.6), seen = vAt.z + uDeep.x;
  // Water's a mirror; the rest is rough, and smears what it shows up and down.
  vec3 sharp = glimpse(b, vAt, r, 1.6), soft = vec3(0.0);
  float blur = clamp(log2(seen * 0.16) + 1.2 + (FINE ? 0.3 : 1.0), 2.8, 6.2);
  for (int j = 0; j < TAPS; j++) {
    vec3 q = r;
    float at = (float(j) + 0.5) / float(TAPS);
    q.y *= 0.42 + at * 1.5;
    q.x += (fract(float(j) * 0.618 + 0.5) - 0.5) * 0.45 * -q.z;
    soft += glimpse(b, vAt, q, blur) / float(TAPS);
  }
  vec3 light = hall(uI, 0, vec2(vAt.x / uPage.x, seen / (uDeep.x + uDeep.y))) + NIGHT * 0.8 + FLASH * uFlash * step(0.0, vAt.z);
  // The light from the slots, along the foot of each side.
  float foot = min(abs(vAt.x - b.x), abs(vAt.x - b.z));
  light += vLamp * 0.30 * exp(-foot / (ring * 0.5)) * exp(-toLamp(-vAt.z, ring) / (ring * 0.3));
  vec3 dry = light * k.r * (0.34 - 0.16 * wet) * (1.0 - 0.6 * seam) + soft * shine * 0.95;
  finish(mix(dry, dry * 0.35 + sharp * shine * 1.45, wet * (1.0 - seam)) + glow(onWall(HERE), 1.0));
}`],

  // ---------------------------------------------------------------- the screen itself: thousands of lamps, in panels
  // that don't quite match
  screen: [`${HEAD}${PIECE}`, `${HEAD}${PICTURE}
in vec3 vAt; out vec4 oColor;
uniform int uI;
${FINISH}
void main() {
  vec4 b = uBox[uI];
  vec2 size = b.zw - b.xy, n = floor(size / clamp(size.x / 520.0, 2.3, 3.2)), uv = (vAt.xy - b.xy) / size;
  n = floor(n / 16.0 + 0.5) * 16.0;
  vec2 g = uv * n, f = fract(g) - 0.5, panel = floor(g / vec2(32.0, 24.0));
  float wide = uView.w * uFocal / (uEye.z + uDeep.x) * size.x / n.x; // of one lamp, in the canvas's pixels
  float strength = smoothstep(2.0, 6.5, wide);
  // Too small to see one by one? Then they needn't be.
  vec3 c = picture(wide < 2.0 ? uv : (floor(g) + 0.5) / n, max(0.0, log2(1024.0 / n.x) - 0.4));
  c *= mix(1.0, (1.0 - smoothstep(0.22, 0.62, length(f))) * 2.35, strength * 0.86) * (0.94 + 0.10 * hash(panel + 11.0));
  vec2 seam = abs(fract(g / vec2(32.0, 24.0) + 0.5) - 0.5) * vec2(32.0, 24.0);
  c *= 1.0 - 0.22 * (1.0 - smoothstep(0.2, 0.6, min(seam.x, seam.y)));
  finish(c * 1.32 + 0.004 + glow(onWall(HERE), 1.0));
}`],

  // ---------------------------------------------------------------- people, and once more upside down in the wet
  people: [`${HEAD}
in vec2 aAt;
in vec4 aWho, aHow;               // across, out from the wall, height, which way; row and column of the sheet, which place
uniform float uFlip;
out vec2 vUv; out vec4 vHow; flat out int vPlace; out float vX;
void main() {
  int i = int(aHow.z); vPlace = i;
  vec4 b = uBox[i];
  float h = aWho.z * ${'REACH'}, w = h * ${'ASPECT'};
  vec2 q = vec2(aAt.x * 0.5, (aAt.y * 0.5 - 0.5)); // feet at 0, head at -1
  float feet = b.w + h * ${'UNDER'};
  vec3 at = vec3(aWho.x + q.x * w, feet + q.y * h, aWho.y);
  if (uFlip > 0.5) at.y = b.w * 2.0 - at.y;
  vUv = (vec2(aHow.y, aHow.x) + vec2(q.x * aWho.w + 0.5, q.y + 1.0)) / vec2(8.0, 6.0);
  vHow = vec4(aWho.y, h, aHow.w, q.y); vX = at.x;
  gl_Position = place_(at);
}`, `${HEAD}
in vec2 vUv; in vec4 vHow; flat in int vPlace; in float vX;
uniform float uFlip;
out vec4 oColor;
void main() {
  vec4 b = uBox[vPlace];
  vec2 p = HERE, on = onWall(p);
  // Someone in the hallway's only seen through the mouth of it.
  if (vHow.x < 0.0 && uEye.z > 0.0 && (on.x < b.x || on.x > b.z || on.y < b.y || on.y > b.w)) discard;
  vec3 d = vec3(p - uMid - uLens, -uFocal);
  if (uFlip > 0.5) {
    // Only where there's a floor to see them in, and less the further from their feet.
    float s = (b.w - uEye.y) / d.y, z = uEye.z + d.z * s;
    if (d.y <= 0.0 || z > uDeep.y || z < -uDeep.x) discard;
    vec2 k = texture(uStone, vec2(vX * 0.9, z * 1.3) / 640.0).rb;
    float wet = wetness(vec2(vX, z));
    vec4 f = texture(uFigures, vUv + vec2((k.y - 0.5) * 0.03, 0.0), 1.0);
    float a = (f.r + f.b * 0.4) * (0.42 + 0.34 * wet) * smoothstep(-0.95, -0.1, vHow.w);
    oColor = vec4(vec3(f.g * 0.35) * COLD, a);
    return;
  }
  if (uEye.z > uDeep.y && uEye.y + d.y * (uEye.z - uDeep.y) / uFocal > b.w) discard; // behind the front of the ledge
  vec4 f = texture(uFigures, vUv), soft = textureLod(uFigures, vUv, 3.2);
  vec3 behind = small(vPlace, onScreen(vPlace, vec2(vX, b.w - vHow.y * 0.7))) * beside(vX, b, vHow.x);
  // Black against the screen, with its light catching their edges.
  vec3 c = f.r * (vec3(0.0035) + behind * 0.55 * pow(1.0 - soft.r, 1.6) + FLASH * uFlash * 0.05);
  float a = max(f.r, f.b * 0.46);
  c += f.b * (behind * 0.24 + 0.004) + f.g * COLD * 1.9 + soft.g * COLD * 0.22;
  c += glow(p, 1.0) * 0.55 * a;
  oColor = vec4(film(c), a);
}`],

  // ---------------------------------------------------------------- rain, and where it lands
  rain: [`${HEAD}
in vec2 aAt;
uniform vec4 uFall;               // how far it's fallen; how many of these are drops landing; and on which places, from and to
out vec2 vAt; out vec3 vColor;
void main() {
  float id = float(gl_InstanceID);
  vec3 h = hash3(vec2(id * 0.731 + 3.0, id * 1.37)), g = hash3(vec2(id * 2.11, id * 0.47 + 9.0));
  float wide = uView.y, tall = uView.z;
  vAt = aAt;
  if (id >= uFall.y) {
    float z = mix(uDeep.y * 0.35, uFocal * 0.62, h.z * h.z), t = uFocal / (uEye.z - z), speed = 0.86 + 0.28 * g.x;
    // Falling past the window, wherever that is: the same drops come round again.
    float across_ = (wide + 260.0) / t, down = (tall + 240.0) / t;
    float y = mod(h.y * down + uFall.x * speed - uEye.y, down) - down * 0.5 + uEye.y;
    float x = mod(h.x * across_ + uFall.x * speed * 0.055, across_) - across_ * 0.5 + uMid.x;
    float long_ = mix(46.0, 92.0, g.y);
    gl_Position = place_(vec3(x + aAt.x * (0.55 + 0.35 / t) + aAt.y * long_ * 0.0275, y + aAt.y * long_ * 0.5, z));
    vec2 on = uMid + uLens + (vec2(x, y) - uEye.xy) * t;
    vColor = (glow(clamp(on, vec2(0.0), uPage), 1.0) * 1.9 + NIGHT * 1.2 + FLASH * uFlash * 0.4) * mix(0.35, 1.0, g.z) * step(g.x, uDeep.w) * min(1.0, sq(2.8 / t));
    if (t > 30.0 || t < 0.0) gl_Position = vec4(9.0, 9.0, 0.0, 1.0);
  } else {
    // A drop breaking on a ledge.
    float beat = uTime * (2.2 + g.y) + h.z * 7.0, age = fract(beat);
    vec3 now = hash3(vec2(id, floor(beat)));
    int i = int(uFall.z) + int(id) % max(1, int(uFall.w - uFall.z));
    vec4 b = uBox[i];
    vec3 at = vec3(now.x * wide, b.w - 0.5, mix(uDeep.y * 0.05, uDeep.y * 0.98, now.y));
    float size = (3.0 + 5.0 * age) * (0.7 + 0.6 * now.z);
    vColor = (hall(i, 0, vec2(at.x / uPage.x, (at.z + uDeep.x) / (uDeep.x + uDeep.y))) * 1.6 + NIGHT) * (1.0 - age) * step(now.z, uDeep.w) * (uFall.w > uFall.z ? step(uEye.y, b.w) : 0.0);
    at.xy += vec2(aAt.x * size, (aAt.y - 1.0) * size * 0.75);
    gl_Position = place_(at);
    vAt.y += 4.0;
  }
}`, `${HEAD}
in vec2 vAt; in vec3 vColor; out vec4 oColor;
void main() {
  float a;
  if (vAt.y > 2.0) {
    vec2 p = vec2(vAt.x, vAt.y - 5.0);
    a = (1.0 - smoothstep(0.0, 0.35, abs(length(p) - 0.62))) * step(p.y, 0.1) * 0.5;
  } else a = (1.0 - vAt.x * vAt.x) * smoothstep(-1.0, 0.3, vAt.y) * (1.0 - smoothstep(0.6, 1.0, vAt.y));
  oColor = vec4(pow(vColor, vec3(0.72)) * a, 0.0);
}`],

  // ---------------------------------------------------------------- through a screen: its light, swelling from where
  // we're headed till there's nothing else; and then, for as long as the next page takes, its lamps going by
  light: [`${HEAD}${LAMP}
in vec2 aAt; flat out vec3 vLamp;
void main() { vLamp = lampOf(); gl_Position = vec4(aAt, 0, 1); }`, `${HEAD}
flat in vec3 vLamp; out vec4 oColor;
uniform vec4 uGo;                 // how far we've gone, how fast; from the middle of the window to a corner; how much light
void main() {
  float r = length(HERE - uMid) / uGo.z, a = smoothstep(0.0, 1.0, uGo.w * 1.9 - r * 0.9);
  // White in the middle, and the picture's own colour round that and as it goes.
  vec3 c = mix(vec3(1.0), 0.25 + 0.75 * clamp(vLamp, 0.0, 1.0), clamp(r * 1.1 + 0.55 - uGo.w, 0.0, 0.9));
  oColor = vec4(c * a, a * a);
}`],
  lamps: [`${HEAD}${PICTURE}
in vec2 aAt;
uniform int uI;
uniform vec4 uGo;
out vec4 vAt; out vec3 vColor;    // where on it: across, along; and half how wide and how long it is
void main() {
  vec3 h = hash3(vec2(float(gl_InstanceID) * 0.731 + 3.0, 7.0));
  float turn = h.x * 6.2832, away = uGo.z * mix(0.10, 0.85, h.y), z = 0.05 + fract(h.z - uGo.x), long_ = 0.004 + uGo.y * 0.055;
  vec2 way = vec2(cos(turn), sin(turn)), from = way * away / (z + long_), to = way * away / z;
  // Round when it's slow, and drawn out when it isn't. Each has the colour it had in the picture.
  float wide = uGo.z * 0.0034 * mix(0.55, 1.35, fract(h.x * 57.0)) / max(z, 0.22), tall = length(to - from) * 0.5 + wide;
  vec2 at = uMid - vec2(0.0, uView.x) + (from + to) * 0.5 + vec2(-way.y, way.x) * aAt.x * wide + way * aAt.y * tall;
  vAt = vec4(aAt.x * wide, aAt.y * tall, wide, tall);
  vec3 c = picture(0.5 + way * mix(0.08, 0.48, h.y), 4.5);
  float most = max(c.r, max(c.g, c.b));
  vColor = mix(c, c / max(most, 0.03) * 0.75, 0.7) * (1.0 - smoothstep(0.55, 1.05, z)) * smoothstep(0.05, 0.12, z);
  gl_Position = vec4(at.x / uView.y * 2.0 - 1.0, 1.0 - at.y / uView.z * 2.0, 0.0, 1.0);
}`, `${HEAD}
in vec4 vAt; in vec3 vColor; out vec4 oColor;
void main() {
  float d = length(vec2(vAt.x, max(0.0, abs(vAt.y) - vAt.w + vAt.z))) / vAt.z, tail = 0.35 + 0.65 * smoothstep(-vAt.w, vAt.w, vAt.y);
  oColor = vec4(sqrt(vColor) * (1.0 - smoothstep(0.35, 1.0, d)) * tail, 0.0);
}`],

  // ---------------------------------------------------------------- something flying past, and its lights in the rain
  craft: [`${HEAD}
in vec2 aAt;
uniform vec4 uCraft;              // where it is, how long, which way
uniform float uCraftZ;
out vec2 vAt;
void main() {
  float long_ = uCraft.z, w = long_ * 4.2, h = long_ * 0.95;
  vAt = aAt * vec2(4.2, 0.95);
  gl_Position = place_(vec3(uCraft.x + aAt.x * w * uCraft.w, uCraft.y + aAt.y * h, uCraftZ));
}`, `${HEAD}
in vec2 vAt; out vec4 oColor;
void main() {
  vec4 f = vec4(0.0);
  // It's 2 long here, and has the left half of the sheet's last row.
  if (abs(vAt.x) < 1.0 && abs(vAt.y) < 0.37) f = textureLod(uFigures, vec2(vAt.x * 0.25 + 0.25, (5.5 + vAt.y / 0.75) / 6.0), 0.0);
  vec3 air = glow(HERE, 1.0);
  // Its headlights, in the rain ahead of it; a red one that turns; and what holds it up.
  float ahead = vAt.x - 0.94, cone = ahead > 0.0 ? exp(-sq((vAt.y - 0.02 - ahead * 0.075) / (0.02 + ahead * 0.14))) * exp(-ahead * 1.25) * smoothstep(0.0, 0.06, ahead) : 0.0;
  float nose = length((vAt - vec2(0.94, 0.03)) * vec2(1.0, 1.0)), tail = length(vAt - vec2(-0.96, 0.02));
  float turn = pow(0.5 + 0.5 * sin(uTime * 4.2), 12.0), top = length(vAt - vec2(0.03, -0.27));
  float under = exp(-sq((vAt.y - 0.30) / 0.10)) * (exp(-sq((abs(vAt.x + 0.03) - 0.56) / 0.16)));
  vec3 light = COLD * (cone * 0.34 + 0.012 / (nose * nose + 0.010) * 0.5 + under * 0.13 * step(0.16, vAt.y))
    + vec3(1.0, 0.05, 0.02) * (turn * 0.010 / (top * top + 0.006) + 0.0035 / (tail * tail + 0.004)) * (1.0 - smoothstep(0.2, 0.6, min(top, tail)));
  float edge = (1.0 - smoothstep(0.6, 0.95, abs(vAt.y))) * (1.0 - smoothstep(3.4, 4.2, abs(vAt.x)));
  vec3 c = f.r * (vec3(0.004) + air * 0.8) + f.b * vec3(0.05, 0.08, 0.10) + f.g * COLD * 2.4 + light * edge;
  oColor = vec4(film(c), f.r);
}`],
};

const UNITS = { uCover: 0, uNext: 1, uStone: 2, uSign: 3, uSpill: 4, uFigures: 5, uSmall: 6, uHall: 7, uGlow: 8 };

/** `places` is how many there are, and `fine` whether there's a graphics card to spare: phones get fewer looks at each thing. */
export async function createNight(canvas, figures, { REACH, ASPECT, UNDER, places, fine }) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: fine, depth: false, stencil: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  const STONE = fine ? 1024 : 512, MANY = Math.max(1, places);
  const defines = `#define FINE ${fine}\n#define WET ${fine ? '3.0' : '2.0'}\n#define PLACES ${MANY}\n#define COUNT ${places}\n#define STEPS ${fine ? 40 : 24}\n#define TAPS ${fine ? 5 : 2}\n#define RINGS ${fine ? 3 : 1}\n#define SLOPE ${(STONE / 256).toFixed(1)}\n`;
  const fill = (s) => s.replace('es\n', `es\n${defines}`).replace('* REACH', `* ${REACH.toFixed(5)}`).replace('* ASPECT', `* ${ASPECT.toFixed(5)}`).replace('* UNDER', `* ${UNDER.toFixed(5)}`);
  const programs = {};
  for (const [name, sources] of Object.entries(SHADERS)) {
    const program = gl.createProgram();
    const shaders = sources.map((source, i) => {
      const shader = gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER);
      gl.shaderSource(shader, fill(source));
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      return shader;
    });
    ['aAt', 'aWho', 'aHow'].forEach((a, i) => gl.bindAttribLocation(program, i, a));
    gl.linkProgram(program);
    programs[name] = { program, shaders, at: {}, frame: -1 };
  }
  // Compiling can take a while. Where the browser can say when it's done, let the page get on with things till then.
  const patient = gl.getExtension('KHR_parallel_shader_compile');
  while (patient && !gl.isContextLost() && Object.values(programs).some((p) => !gl.getProgramParameter(p.program, patient.COMPLETION_STATUS_KHR))) await new Promise((done) => setTimeout(done, 30));
  for (const [name, p] of Object.entries(programs)) {
    if (!gl.getProgramParameter(p.program, gl.LINK_STATUS)) throw new Error(`${name}: ${p.shaders.map((s) => gl.getShaderInfoLog(s)).join('') || gl.getProgramInfoLog(p.program)}`);
    gl.useProgram(p.program);
    for (let i = gl.getProgramParameter(p.program, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) {
      const u = gl.getActiveUniform(p.program, i).name.replace('[0]', '');
      p.at[u] = gl.getUniformLocation(p.program, u);
      if (u in UNITS) gl.uniform1i(p.at[u], UNITS[u]);
    }
  }
  const texture = (unit, { wrap = gl.CLAMP_TO_EDGE, min = gl.LINEAR } = {}) => {
    const it = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + UNITS[unit]);
    gl.bindTexture(gl.TEXTURE_2D, it);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, min);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    return it;
  };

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
  gl.bindVertexArray(square);
  const draw = () => gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

  // Things that are drawn once, to be looked at afterwards.
  const oven = gl.createFramebuffer();
  const into = (it, w, h, y = 0, tall = h) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, oven);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, it, 0);
    gl.viewport(0, y, w, tall);
  };
  const blank = (w, h) => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  const stone = texture('uStone', { wrap: gl.REPEAT, min: gl.LINEAR_MIPMAP_LINEAR }), sharper = gl.getExtension('EXT_texture_filter_anisotropic');
  if (sharper && fine) gl.texParameterf(gl.TEXTURE_2D, sharper.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  blank(STONE, STONE);
  into(stone, STONE, STONE);
  gl.useProgram(programs.stone.program);
  draw();
  gl.generateMipmap(gl.TEXTURE_2D);
  const small = texture('uSmall');
  blank(SMALL[0], SMALL[1] * MANY);
  const hall = texture('uHall');
  blank(HALL[0], HALL[1] * MANY);
  const glow = texture('uGlow'), glowing = [0, 0];

  texture('uFigures', { min: gl.LINEAR_MIPMAP_LINEAR });
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, figures);
  gl.generateMipmap(gl.TEXTURE_2D);
  texture('uSign');
  texture('uSpill');
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  const none = { it: texture('uCover'), less: 0, stamp: 0 }, covers = [];
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  const pen = document.createElement('canvas').getContext('2d'), blur = Object.assign(document.createElement('canvas'), { width: 16, height: 10 }).getContext('2d');

  const signed = { uSignAt: [0, 0, 1, 0], uSignGrid: [0, 0, 1, 1], uSpillGrid: [0, 0, 1, 1], uSignZ: [0, 1] };
  let centres = new Float32Array(LETTERS * 2), count = 0, frames = 0, stamps = 0;
  let size = [1, 1, '1px', '1px'], shape = '', baked = [], signStamp = 0;

  /** Get a program ready. What's the same for a whole frame is only set once in it. */
  const use = (name, view) => {
    const p = programs[name], { at } = p;
    gl.useProgram(p.program);
    if (p.frame === frames) return at;
    p.frame = frames;
    const set = (u, how, value) => at[u] && gl[how](at[u], value);
    set('uEye', 'uniform3fv', view.eye);
    set('uMid', 'uniform2fv', view.mid);
    set('uLens', 'uniform2fv', view.lens);
    set('uFocal', 'uniform1f', view.focal);
    set('uTime', 'uniform1f', view.time);
    set('uFlash', 'uniform1f', view.flash);
    set('uView', 'uniform4fv', [view.top, view.wide, view.tall, size[0] / view.wide]);
    set('uPage', 'uniform2fv', [view.wide, view.page]);
    set('uBox', 'uniform4fv', view.box);
    set('uDeep', 'uniform4fv', view.deep);
    set('uBeam', 'uniform4fv', view.beam);
    set('uPlain', 'uniform3fv', view.plain);
    set('uLit', 'uniform1fv', view.lit);
    set('uCentre', 'uniform2fv', centres);
    set('uLetters', 'uniform1i', view.lit.every((v, i) => i >= count || v === 1) ? 0 : count);
    set('uLooks', 'uniform1i', size[0] / view.wide < 1.8 ? 4 : 1);
    for (const [u, value] of Object.entries(signed)) set(u, value.length === 2 ? 'uniform2fv' : 'uniform4fv', value);
    return at;
  };
  /** Have a program show what place i's screen does. */
  const showing = (at, view, i) => {
    const [now, next, through, bright] = view.show.subarray(i * 4, i * 4 + 4), a = covers[now] ?? none, b = covers[next] ?? none;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, a.it);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, b.it);
    gl.uniform3f(at.uShow, through, a === none ? 0 : bright, a.less);
    gl.uniform1i(at.uI, i);
  };

  /** Work out the light again, for whatever has changed. */
  const bake = (view) => {
    const now = [view.wide, view.page, ...view.deep, ...view.box, signStamp].join(), moved = now !== shape;
    let any = moved;
    shape = now;
    for (let i = 0; i < places; i++) {
      const s = view.show.subarray(i * 4, i * 4 + 4), key = `${s.join()},${covers[s[0]]?.stamp},${covers[s[1]]?.stamp}`;
      if (!moved && key === baked[i]) continue;
      baked[i] = key;
      any = true;
      into(small, SMALL[0], SMALL[1], SMALL[1] * i);
      showing(use('small', view), view, i);
      draw();
      into(hall, HALL[0], HALL[1], HALL[1] * i);
      showing(use('hall', view), view, i);
      draw();
    }
    if (!any) return;
    const step = Math.max(8, view.wide / 96), w = Math.ceil(view.wide / step), h = Math.min(2048, Math.ceil(view.page / step));
    if (glowing[0] !== w || glowing[1] !== h) {
      gl.activeTexture(gl.TEXTURE0 + UNITS.uGlow);
      gl.bindTexture(gl.TEXTURE_2D, glow);
      blank(w * 2, h);
      [glowing[0], glowing[1]] = [w, h];
    }
    into(glow, w * 2, h);
    gl.uniform2f(use('glow', view).uSize, w, h);
    draw();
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
      signStamp++;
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
    /** Get picture i ready for a screen of this shape. `most` is how much of its width may be cropped away; `from`, how much of what's cropped of its height goes from the top. */
    cover(i, img, ratio, most = 1, from = 0.5) {
      const area = fine ? 1024 * 640 : 512 * 320, W = Math.round(Math.sqrt(area * ratio) / 4) * 4, H = Math.round(area / W / 4) * 4;
      const iw = img.naturalWidth, ih = img.naturalHeight, w = Math.max(Math.min(iw, ih * ratio), iw * (1 - most)), h = Math.min(ih, w / ratio), tall = (h / (w / ratio)) * H;
      if (pen.canvas.width !== W || pen.canvas.height !== H) [pen.canvas.width, pen.canvas.height] = [W, H];
      pen.imageSmoothingEnabled = true;
      if (tall < H - 1) {
        // Not enough picture for a screen this tall: fill in with a blur of it.
        blur.drawImage(img, (iw - ih * ratio) / 2, 0, ih * ratio, ih, 0, 0, 16, 10);
        pen.drawImage(blur.canvas, 1, 1, 14, 8, 0, 0, W, H);
        pen.fillStyle = 'rgb(0 0 0 / 0.45)';
        pen.fillRect(0, 0, W, H);
      }
      pen.imageSmoothingEnabled = iw > 700; // most of the games are drawn in big square pixels
      pen.drawImage(img, (iw - w) / 2, (ih - h) * from, w, h, 0, (H - tall) / 2, W, tall);
      if (covers[i]) gl.deleteTexture(covers[i].it);
      covers[i] = { it: texture('uCover', { min: gl.LINEAR_MIPMAP_LINEAR }), less: Math.log2(1024 / W), stamp: ++stamps };
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, pen.canvas);
      gl.generateMipmap(gl.TEXTURE_2D);
    },
    draw(view) {
      const [width, height] = size, k = width / view.wide, down_ = height / view.tall, [ex, ey, ez] = view.eye, [back, out, thick] = view.deep;
      frames++;
      gl.disable(gl.BLEND);
      bake(view);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      if (canvas.width !== width || canvas.height !== height) [canvas.width, canvas.height] = [width, height];
      [canvas.style.width, canvas.style.height] = [size[2], size[3]];
      gl.viewport(0, 0, width, height);
      gl.clear(gl.COLOR_BUFFER_BIT);

      let at;
      const light = () => {
        at = use('light', view);
        showing(at, view, view.into);
        gl.uniform4fv(at.uGo, view.go);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        draw();
      };
      if (view.through) {
        // There's no more wall, only the colour the next page starts with.
        gl.clearColor(...view.through, 1);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.clearColor(0, 0, 0, 0);
        at = use('lamps', view);
        showing(at, view, view.into);
        gl.uniform4fv(at.uGo, view.go);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, fine ? 520 : 260);
        if (view.go[3] > 0) light();
        return;
      }
      const piece = (from, along, up) => {
        gl.uniform3fv(at.uFrom, from);
        gl.uniform3fv(at.uAlong, along);
        gl.uniform3fv(at.uUp, up);
        draw();
      };
      const spots = view.shown.map((i) => [i, ...view.box.subarray(i * 4, i * 4 + 4)]);

      // Down the hallways. Each is only seen through its mouth (unless we're already in it), and the wall goes on after, over the edges.
      gl.enable(gl.SCISSOR_TEST);
      for (const [i, x0, y0, x1, y1] of spots) {
        if (ez > 1) {
          const t = view.focal / ez, to = (x, y) => [(view.mid[0] + view.lens[0] + (x - ex) * t) * k, height - (view.mid[1] + view.lens[1] + (y - ey) * t - view.top) * down_];
          const [l, t0] = to(x0, y0), [r, b0] = to(x1, y1), left = Math.max(0, Math.floor(l)), low = Math.max(0, Math.floor(b0));
          const w = Math.min(width, Math.ceil(r)) - left, h = Math.min(height, Math.ceil(t0)) - low;
          if (w <= 0 || h <= 0) continue;
          gl.scissor(left, low, w, h);
        } else {
          if (ex < x0 || ex > x1 || ey < y0 || ey > y1) continue;
          gl.scissor(0, 0, width, height);
        }
        const far = [0, 0, back], down = [0, y1 - y0, 0], wide = [x1 - x0, 0, 0];
        at = use('slab', view);
        showing(at, view, i);
        const side = (kind, from, up) => { gl.uniform1i(at.uKind, kind); piece(from, far, up); };
        if (ex > x0) side(1, [x0, y0, -back], down);
        if (ex < x1) side(2, [x1, y0, -back], down);
        if (ey > y0) side(3, [x0, y0, -back], wide);
        if (ey < y1) {
          at = use('floor', view);
          showing(at, view, i);
          piece([x0, y1, -back], wide, far);
        }
        at = use('screen', view);
        showing(at, view, i);
        piece([x0, y0, -back], wide, down);
      }
      gl.disable(gl.SCISSOR_TEST);

      if (ez > 1) {
        // The wall, in strips round the mouths. Only the top of it has the sign on, and the sign's light.
        const end = signed.uSignAt[3] ? signed.uSignAt[1] + (signed.uSpillGrid[1] + signed.uSpillGrid[3]) * signed.uSignAt[2] : 56;
        const strips = [[], []], strip = (x0, y0, x1, y1) => {
          const cut = Math.min(y1, Math.max(y0, end));
          if (cut > y0) strips[0].push([x0, y0, x1, cut]);
          if (y1 > cut) strips[1].push([x0, cut, x1, y1]);
        };
        // As much of it as is in the window: with us elsewhere, on the way in to a place, that isn't the piece of the page behind it.
      const [first, last] = [view.top, view.top + view.tall].map((at) => ey + (at - view.mid[1] - view.lens[1]) * ez / view.focal);
      let y = first - 1;
        for (const [, x0, y0, x1, y1] of spots) {
          strip(0, y, view.wide, Math.max(y, y0));
          strip(0, Math.max(y, y0), x0, y1);
          strip(x1, Math.max(y, y0), view.wide, y1);
          y = Math.max(y, y1);
        }
        strip(0, y, view.wide, last + 1);
        strips.forEach((all, n) => {
          if (!all.length) return;
          at = use(n ? 'wall' : 'front', view);
          for (const [x0, y0, x1, y1] of all) piece([x0, y0, 0], [x1 - x0, 0, 0], [0, y1 - y0, 0]);
        });
        // The ledges, furthest from level with us first.
        for (const [i, , , , y1] of [...spots].sort((a, b) => Math.abs(b[4] - ey) - Math.abs(a[4] - ey))) {
          if (ey < y1) {
            at = use('floor', view);
            showing(at, view, i);
            piece([0, y1, 0], [view.wide, 0, 0], [0, 0, out]);
          }
          at = use('slab', view);
          showing(at, view, i);
          if (ey > y1 + thick) {
            gl.uniform1i(at.uKind, 4);
            piece([0, y1 + thick, 0], [view.wide, 0, 0], [0, 0, out]);
          }
          gl.uniform1i(at.uKind, 0);
          if (ez > out) piece([0, y1, out], [view.wide, 0, 0], [0, thick, 0]);
        }
      }

      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      if (view.people) {
        gl.bindBuffer(gl.ARRAY_BUFFER, who);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, view.crowd, 0, view.people * 8);
        gl.bindVertexArray(crowd);
        at = use('people', view);
        for (const flip of [1, 0]) {
          gl.uniform1f(at.uFlip, flip);
          gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, view.people);
        }
        gl.bindVertexArray(square);
      }
      if (view.craft[2]) {
        at = use('craft', view);
        gl.uniform4fv(at.uCraft, view.craft);
        gl.uniform1f(at.uCraftZ, view.craftZ);
        draw();
      }
      if (view.drops && view.deep[3] > 0) {
        gl.blendFunc(gl.ONE, gl.ONE);
        at = use('rain', view);
        gl.uniform4f(at.uFall, view.fallen, Math.round(view.drops * 0.3), view.shown[0] ?? 0, (view.shown.at(-1) ?? -1) + 1);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, view.drops);
      }
      if (view.go[3] > 0) light();
    },
  };
}
