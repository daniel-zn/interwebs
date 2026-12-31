// Draws the scene with WebGL2: an out-of-focus meadow, the silk, the dew on it, the big drops with a place
// inside each, and the spider. Positions of everything that hangs on the web come from one texture of nodes, so
// a frame only uploads that texture and a few dozen moving parts.
import { random } from './silk.js';

const NODES_W = 128, NODES_H = 64;
export const NODE_COUNT = NODES_W * NODES_H;
const COVER_W = 512, COVER_H = 288;

const HEAD = `#version 300 es
precision highp float;
precision highp sampler2D;       // samplers are low precision unless told, too coarse for positions
precision highp sampler2DArray;
uniform sampler2D uNodes, uMeadow;
uniform vec2 uView;     // the canvas, in CSS pixels
uniform float uScroll, uTime, uPx;  // uPx: one device pixel in CSS pixels
uniform vec4 uGround;   // meadow texture = screen position * xy + zw
const vec2 SUN = vec2(-0.55, -0.835);  // towards the light, on screen (y down)
vec2 meadowAt(vec2 screen) { return screen * uGround.xy + uGround.zw; }
`;
const VERT = `${HEAD}
vec4 nodeAt(float i) { int k = int(i + 0.5); return texelFetch(uNodes, ivec2(k & ${NODES_W - 1}, k >> 7), 0); }
vec4 place(vec2 screen) { return vec4(screen.x / uView.x * 2.0 - 1.0, 1.0 - screen.y / uView.y * 2.0, 0.0, 1.0); }
uniform vec2 uWoven;    // the part of a word that shows, first letter to last
uniform vec4 uQuiet;    // where the word is: the web steps back behind it
float quiet(vec2 p) {
  vec2 d = abs(p - uQuiet.xy) / max(uQuiet.zw + vec2(26.0, 18.0), vec2(1.0));
  return smoothstep(1.25, 0.8, max(d.x, d.y));
}
`;

const SHADERS = {
  // ---------------------------------------------------------------- the meadow, painted once into a texture
  blur: [`${HEAD}
layout(location=0) in vec2 aQ;
layout(location=1) in vec4 aBox;   // centre, half width, half height, in heights of the texture
layout(location=2) in vec4 aHue;
layout(location=3) in vec4 aShape; // turn, softness, bright rim, bend
uniform float uAspect;
out vec2 vP; out vec4 vHue; out vec3 vShape;
void main() {
  vP = aQ;
  vHue = aHue;
  vShape = aShape.yzw;
  vec2 q = aQ * aBox.zw;
  q.x += aShape.w * aQ.y * aQ.y * aBox.w;
  float c = cos(aShape.x), s = sin(aShape.x);
  vec2 p = aBox.xy + mat2(c, s, -s, c) * q;
  gl_Position = vec4(p.x / uAspect * 2.0 - 1.0, p.y * 2.0 - 1.0, 0.0, 1.0);
}`, `${HEAD}
in vec2 vP; in vec4 vHue; in vec3 vShape;
out vec4 o;
void main() {
  float d = length(vP);
  float a = 1.0 - smoothstep(1.0 - vShape.x, 1.0, d);
  a *= 1.0 + vShape.y * smoothstep(0.55, 0.95, d);
  a *= vHue.a;
  o = vec4(vHue.rgb * a, a);
}`],
  ground: [`${HEAD}
layout(location=0) in vec2 aQ;
out vec2 vP;
void main() { vP = vec2(aQ.x, -aQ.y) * 0.5 + 0.5; gl_Position = vec4(aQ, 0.0, 1.0); }`, `${HEAD}
in vec2 vP;
uniform vec3 uSky;   // the page's own colour, which the top edge has to match
uniform vec4 uQuiet;
uniform float uDeep; // how far down the page we are, 0 to 1
out vec4 o;
void main() {
  vec2 s = vP * uView;
  vec2 sway = vec2(sin(uTime * 0.23 + vP.y * 3.0), cos(uTime * 0.19 + vP.x * 4.0)) * 0.0022;
  vec3 c = texture(uMeadow, meadowAt(s) + sway).rgb;
  // Light spilling in from the top left.
  vec2 r = (s - vec2(uView.x * 0.16, -uScroll * 0.6 - 40.0)) / max(uView.x, uView.y);
  c += vec3(1.0, 0.9, 0.55) * 0.20 * exp(-dot(r, r) * 7.0) * (0.92 + 0.08 * sin(uTime * 0.4));
  c *= mix(1.0, 0.66, uDeep);
  // Shade behind the word, so the silk stands out wherever the light falls.
  vec2 w = (s + vec2(0.0, uScroll) - uQuiet.xy) / max(uQuiet.zw + vec2(90.0, 70.0), vec2(1.0));
  c *= 1.0 - 0.40 * exp(-pow(dot(w, w), 1.6) * 1.1);
  float edge = length((vP - 0.5) * vec2(0.9, 0.75));
  c *= 1.0 - 0.55 * smoothstep(0.32, 0.8, edge);
  c = mix(uSky, c, smoothstep(0.0, 90.0, s.y));
  // A little grain keeps the soft gradients from banding.
  c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 160.0;
  o = vec4(c, 1.0);
}`],
  // ---------------------------------------------------------------- silk
  thread: [`${VERT}
layout(location=0) in vec2 aQ;     // along 0..1, side -1..1
layout(location=1) in vec4 aLink;  // from, to, sag x, sag y
layout(location=2) in vec4 aLook;  // brightness, width, birth, kind
out float vSide, vHalf, vA;
out vec3 vC;
void main() {
  vec4 a = nodeAt(aLink.x), b = nodeAt(aLink.y);
  float t = aQ.x;
  vec2 along = b.xy - a.xy;
  vec2 p = a.xy + along * t + aLink.zw * 4.0 * t * (1.0 - t);
  vec2 dir = normalize(along + aLink.zw * 4.0 * (1.0 - 2.0 * t) + vec2(1e-4));
  vec2 n = vec2(-dir.y, dir.x);
  float word = step(0.5, aLook.w);
  vHalf = aLook.y * 0.5;
  vSide = aQ.y * (vHalf + uPx);
  // Silk lights up where it runs across the light, and flashes as it moves.
  float glint = pow(abs(dot(n, SUN)), 5.0);
  float wave = abs(a.z + b.z) * 0.035;
  float shimmer = 0.5 + 0.5 * sin(p.x * 0.021 + p.y * 0.017 + uTime * 0.5);
  float hue = dot(n, SUN) * 4.0 + p.x * 0.004;
  vec3 rainbow = 0.5 + 0.5 * cos(6.2832 * (hue + vec3(0.0, 0.33, 0.67)));
  vC = mix(vec3(0.97, 1.0, 0.93), rainbow, 0.24 * (1.0 - word) * glint);
  float web = aLook.x * (0.40 + 0.75 * glint * shimmer + min(wave, 0.8)) * (1.0 - 0.72 * quiet(p));
  vA = mix(web, aLook.x * (0.86 + 0.14 * glint), word);
  float shown = step(uWoven.x, aLook.z) * step(aLook.z, uWoven.y);
  p += n * vSide;
  gl_Position = shown > 0.0 ? place(p - vec2(0.0, uScroll)) : vec4(2.0, 2.0, 0.0, 1.0);
}`, `${HEAD}
in float vSide, vHalf, vA;
in vec3 vC;
out vec4 o;
void main() {
  float a = clamp((vHalf + 0.5 * uPx - abs(vSide)) / uPx, 0.0, 1.0) * min(1.0, vA);
  o = vec4(vC * a, a * 0.75);
}`],
  // ---------------------------------------------------------------- the small dew
  bead: [`${VERT}
layout(location=0) in vec2 aQ;
layout(location=1) in vec4 aOn;    // from, to, along, radius
layout(location=2) in vec4 aLook;  // seed, sag x, sag y, birth
out vec2 vP, vAt;
out float vR, vSeed;
void main() {
  vec4 a = nodeAt(aOn.x), b = nodeAt(aOn.y);
  float t = aOn.z;
  vec2 p = mix(a.xy, b.xy, t) + aLook.yz * 4.0 * t * (1.0 - t) - vec2(0.0, uScroll);
  vR = aOn.w * mix(a.w, b.w, t);
  p.y += vR * 0.35;
  vP = aQ * (1.0 + uPx / max(vR, 0.2));
  vAt = meadowAt(p);
  vSeed = aLook.x;
  float shown = step(uWoven.x, aLook.w) * step(aLook.w, uWoven.y);
  gl_Position = shown > 0.0 ? place(p + vP * vR) : vec4(2.0, 2.0, 0.0, 1.0);
}`, `${HEAD}
in vec2 vP, vAt;
in float vR, vSeed;
out vec4 o;
void main() {
  float d = length(vP);
  float a = clamp((1.0 - d) * vR / uPx + 0.5, 0.0, 1.0);
  vec3 c = textureLod(uMeadow, vAt + vP * vec2(-0.22, 0.30), 2.0).rgb * 1.35;
  c *= 1.0 - 0.55 * smoothstep(0.45, 1.0, d) * smoothstep(0.7, -0.6, vP.y);
  c += vec3(1.0, 0.98, 0.86) * 0.75 * smoothstep(0.85, 0.0, length(vP - vec2(0.30, 0.42)));
  float twinkle = 0.75 + 0.25 * sin(uTime * (0.7 + vSeed) + vSeed * 40.0);
  c += vec3(1.0) * twinkle * smoothstep(0.42, 0.10, length(vP - vec2(-0.34, -0.40)));
  // The tiniest are only a point of light.
  c = mix(vec3(0.95, 1.0, 0.90) * twinkle, c, smoothstep(0.9, 1.9, vR));
  o = vec4(c * a, a * 0.92);
}`],
  // ---------------------------------------------------------------- the big drops
  drop: [`${VERT}
layout(location=0) in vec2 aQ;
layout(location=1) in vec4 aAt;    // screen x, y, radius, cover layer (-1: only water)
layout(location=2) in vec4 aLook;  // how lit, how ready its cover is, stretch, opacity
out vec2 vP, vAt;
out float vR;
flat out vec4 vLook;
flat out float vLayer;
void main() {
  vP = aQ * 1.3;
  vAt = aAt.xy;
  vR = aAt.z;
  vLook = aLook;
  vLayer = aAt.w;
  gl_Position = place(aAt.xy + vP * aAt.z * vec2(1.0 - aLook.z * 0.5, 1.0 + aLook.z));
}`, `${HEAD}
in vec2 vP, vAt;
in float vR;
flat in vec4 vLook;
flat in float vLayer;
uniform sampler2DArray uCovers;
out vec4 o;
void main() {
  // Heavier at the bottom, as a hanging drop is.
  vec2 p = vP;
  p.x *= 1.0 - 0.07 * p.y;
  p.y *= p.y < 0.0 ? 0.97 : 1.02;
  float d = length(p);
  float a = clamp((1.0 - d) * vR / uPx + 0.5, 0.0, 1.0);
  float d2 = d * d;

  // A drop is a strong little lens: the meadow shows in it whole, and upside down.
  vec2 bend = -p * (0.30 + 0.75 * d2 * d2);
  vec2 wide = vec2(1.0, 0.8);
  vec2 at = vAt * 0.35 + uView * vec2(0.325, 0.36);
  vec3 water;
  water.r = textureLod(uMeadow, meadowAt(at + bend * wide * uView * 0.94), 1.0).r;
  water.g = textureLod(uMeadow, meadowAt(at + bend * wide * uView), 1.0).g;
  water.b = textureLod(uMeadow, meadowAt(at + bend * wide * uView * 1.07), 1.0).b;
  water *= 1.25;
  vec3 c = water;

  // The place inside, bulging towards you and running out into the water at the rim.
  if (vLayer >= 0.0) {
    float bulge = 0.80 + 0.42 * d2 * d2;
    vec2 u = p * bulge * vec2(0.40, 0.60);
    vec2 inside = smoothstep(vec2(0.5), vec2(0.44), abs(u));
    float k = inside.x * inside.y * smoothstep(0.97, 0.74, d) * vLook.y;
    vec3 cover = texture(uCovers, vec3(u + 0.5, vLayer)).rgb;
    cover = cover * (1.05 + 0.35 * vLook.x) + 0.02;
    c = mix(water, cover, k);
  }

  // Dark where light is bent away, bright where it gathers, far side from the sun.
  float up = dot(p, SUN);
  c *= 1.0 - 0.62 * smoothstep(0.62, 0.99, d) * smoothstep(-0.55, 0.75, up);
  c += vec3(1.0, 0.95, 0.74) * smoothstep(0.55, 0.97, d) * smoothstep(0.1, 0.95, -up) * (0.62 + 0.3 * vLook.x);
  c += vec3(0.85, 1.0, 0.88) * 0.35 * smoothstep(0.90, 1.0, d);
  // The sky's reflection, and a second faint one inside.
  vec2 h = (p - vec2(-0.40, -0.54)) * mat2(0.82, -0.57, 0.57, 0.82);
  c += 0.95 * smoothstep(1.0, 0.55, length(h / vec2(0.24, 0.115)));
  vec2 h2 = p - vec2(0.44, 0.60);
  c += 0.32 * smoothstep(1.0, 0.2, length(h2 / vec2(0.13, 0.08)));
  c += 0.10 * smoothstep(0.35, -0.9, p.y) * smoothstep(1.0, 0.7, d);

  // A soft shade around it lifts it off the web.
  float shade = (1.0 - a) * 0.30 * smoothstep(1.28, 0.96, length(vP - vec2(0.03, 0.05)));
  o = vec4(c * a, a + shade) * vLook.w;
}`],
  // ---------------------------------------------------------------- the spider: rounded limbs, lit from the sun
  limb: [`${VERT}
layout(location=0) in vec2 aQ;
layout(location=1) in vec4 aEnds;  // screen x, y of both ends
layout(location=2) in vec4 aLook;  // radius at each end, material, seed
out vec2 vL;
flat out vec4 vLook;
flat out float vLen;
flat out vec2 vDir;
void main() {
  vec2 along = aEnds.zw - aEnds.xy;
  float len = max(length(along), 0.01);
  vec2 dir = along / len, n = vec2(-dir.y, dir.x);
  float r = max(aLook.x, aLook.y) + uPx * 1.5;
  vL = vec2(mix(-r, len + r, aQ.x * 0.5 + 0.5), aQ.y * r);
  vLook = aLook;
  vLen = len;
  vDir = dir;
  gl_Position = place(aEnds.xy + dir * vL.x + n * vL.y);
}`, `${HEAD}
in vec2 vL;
flat in vec4 vLook;
flat in float vLen;
flat in vec2 vDir;
out vec4 o;
float blob(vec2 p, vec2 c, vec2 r) { return smoothstep(1.12, 0.88, length((p - c) / r)); }
void main() {
  int mat = int(vLook.z + 0.5);
  vec3 n, c;
  float a, gloss = 0.5;
  if (mat == 2 || mat == 3) {
    // A round body: ends are its back and front, the first radius is half its width.
    vec2 q = vec2(vL.x / vLen * 2.0 - 1.0, vL.y / vLook.x);
    float taper = mat == 2 ? 1.0 + 0.16 * q.x : 1.0 + 0.10 * q.x;
    q.y *= taper;
    float d = length(q);
    a = clamp((1.0 - d) * vLook.x / uPx + 0.5, 0.0, 1.0);
    n = vec3(q, sqrt(max(0.0, 1.0 - d * d)));
    float side = abs(q.y);
    if (mat == 2) {
      // The writing spider's coat: black, with yellow in patches down each side.
      c = vec3(0.035, 0.032, 0.03);
      vec3 gold = vec3(0.98, 0.76, 0.10);
      float y = blob(vec2(q.x, side), vec2(0.66, 0.26), vec2(0.17, 0.22));
      y = max(y, blob(vec2(q.x, side), vec2(0.30, 0.46), vec2(0.19, 0.25)));
      y = max(y, blob(vec2(q.x, side), vec2(-0.10, 0.52), vec2(0.17, 0.24)));
      y = max(y, blob(vec2(q.x, side), vec2(-0.45, 0.42), vec2(0.14, 0.20)));
      y = max(y, blob(vec2(q.x, side), vec2(-0.72, 0.26), vec2(0.10, 0.14)));
      y = max(y, smoothstep(0.80, 0.90, side) * smoothstep(0.75, 0.2, abs(q.x + 0.1)));
      c = mix(c, gold, y);
      c = mix(c, vec3(0.96, 0.93, 0.80), 0.8 * blob(vec2(q.x, side), vec2(0.02, 0.10), vec2(0.07, 0.05)));
      c = mix(c, vec3(0.96, 0.93, 0.80), 0.8 * blob(vec2(q.x, side), vec2(-0.32, 0.09), vec2(0.06, 0.045)));
    } else {
      // Head: silver down, with two shining eyes at the front.
      c = mix(vec3(0.80, 0.78, 0.70), vec3(0.42, 0.37, 0.30), smoothstep(0.2, 0.95, d));
      c *= 1.0 - 0.35 * smoothstep(0.10, 0.0, side) * smoothstep(0.5, -0.2, q.x);
      vec2 e = vec2(q.x, side) - vec2(0.66, 0.36);
      float eye = smoothstep(0.25, 0.19, length(e * vec2(1.0, 0.8)));
      c = mix(c, vec3(0.02), eye);
      vec2 toSun = vec2(dot(SUN, vDir), dot(SUN, vec2(-vDir.y, vDir.x)));
      c += eye * smoothstep(0.10, 0.05, length(vec2(q.x, q.y) - vec2(0.66, 0.36 * sign(q.y)) - toSun * 0.08)) * 1.3;
      gloss = 0.25;
    }
  } else {
    // A leg: amber near the body, then black with amber bands.
    float t = clamp(vL.x / vLen, 0.0, 1.0);
    float r = mix(vLook.x, vLook.y, t);
    vec2 to = vec2(vL.x - t * vLen, vL.y);
    float d = length(to) / r;
    a = clamp((1.0 - d) * r / uPx + 0.5, 0.0, 1.0);
    n = vec3(to / r, sqrt(max(0.0, 1.0 - d * d)));
    vec3 black = vec3(0.045, 0.04, 0.035), amber = vec3(0.86, 0.42, 0.10);
    if (mat == 4) {
      o = vec4(0.9, 0.95, 0.88, 0.7) * a; // her line
      return;
    }
    c = mat == 0 ? mix(amber, black, smoothstep(0.62, 0.74, t))
                 : mix(black, amber, smoothstep(0.30, 0.36, t) * smoothstep(0.56, 0.50, t));
  }
  // Light from behind and above: a warm edge towards the sun, green bounced up from below.
  vec2 ns = vDir * n.x + vec2(-vDir.y, vDir.x) * n.y;
  float lit = dot(vec3(ns, n.z), normalize(vec3(SUN, 0.75)));
  vec3 light = vec3(1.0, 0.94, 0.80) * (0.42 + 0.85 * max(lit, 0.0)) + vec3(0.10, 0.16, 0.06) * max(ns.y, 0.0);
  c = c * light;
  c += vec3(1.0, 0.95, 0.78) * 0.55 * pow(1.0 - n.z, 2.5) * smoothstep(-0.1, 0.9, dot(ns, SUN));
  c += vec3(1.0) * gloss * pow(max(lit, 0.0), 26.0);
  o = vec4(c * a, a);
}`],
};

function compile(gl, [vs, fs]) {
  const program = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    gl.attachShader(program, s);
    program[type] = s;
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) {
    throw new Error([program[gl.VERTEX_SHADER], program[gl.FRAGMENT_SHADER]].map((s) => gl.getShaderInfoLog(s)).join('\n') || gl.getProgramInfoLog(program));
  }
  const at = {};
  for (let i = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) {
    const { name } = gl.getActiveUniform(program, i);
    at[name] = gl.getUniformLocation(program, name);
  }
  return { program, at };
}

/** The meadow: [x, y, half width, half height, r, g, b, alpha, turn, softness, rim, bend] per blurred thing. */
function meadow(aspect) {
  const rnd = random(1899);
  const out = [];
  const put = (x, y, w, h, [r, g, b], a, { turn = 0, soft = 1, rim = 0, bend = 0 } = {}) => out.push(x, y, w, h, r / 255, g / 255, b / 255, a, turn, soft, rim, bend);
  const pick = (list) => list[Math.floor(rnd() * list.length)];
  // y runs up. Big soft masses first: hedge and field, dark at the foot.
  const mass = [[63, 104, 44], [88, 128, 46], [44, 88, 48], [120, 150, 56], [34, 74, 46]];
  for (let i = 0; i < 46; i++) {
    const y = rnd() * 1.1;
    put(rnd() * aspect, y, 0.14 + rnd() * 0.22, 0.08 + rnd() * 0.16, y > 0.55 ? pick(mass) : pick(mass.slice(2)), 0.28);
  }
  // Sun through the far trees.
  put(aspect * 0.16, 0.98, 0.42, 0.26, [236, 222, 128], 0.55);
  put(aspect * 0.50, 0.80, 0.50, 0.10, [168, 186, 84], 0.34);
  put(aspect * 0.80, 0.70, 0.30, 0.13, [140, 172, 76], 0.30);
  put(aspect * 0.5, -0.02, aspect * 0.8, 0.30, [12, 38, 28], 0.75);
  put(aspect * 0.5, 0.10, aspect * 0.8, 0.22, [14, 44, 30], 0.45);
  // Points of light thrown into discs, thick towards the sun.
  const lights = [[255, 246, 178], [214, 232, 122], [240, 214, 110], [186, 220, 120], [232, 250, 200]];
  for (let i = 0; i < 230; i++) {
    const x = rnd() * aspect, y = 0.36 + rnd() * 0.70;
    const sun = Math.exp(-(((x / aspect - 0.22) / 0.42) ** 2) - ((y - 0.95) / 0.34) ** 2);
    const r = 0.010 + rnd() ** 2 * 0.034;
    put(x, y, r, r, pick(lights), (0.05 + 0.34 * sun) * (0.35 + rnd() * 0.65), { soft: 0.18 + rnd() * 0.2, rim: 0.55 });
  }
  // Stems, out of focus.
  for (let i = 0; i < 80; i++) {
    const h = 0.16 + rnd() * 0.30, near = rnd();
    put(rnd() * aspect, h * 0.5 + rnd() * 0.36, 0.003 + near * 0.008, h, pick([[122, 160, 70], [70, 116, 54], [32, 72, 42], [168, 186, 96]]), 0.16 + rnd() * 0.26, { turn: (rnd() - 0.5) * 0.7, soft: 0.95, bend: (rnd() - 0.5) * 0.35 });
  }
  // Foxgloves and buttercups.
  for (const [fx, fy, size] of [[0.855, 0.54, 1.15], [0.93, 0.47, 0.8], [0.075, 0.46, 0.95], [0.60, 0.30, 0.6], [0.30, 0.25, 0.55]]) {
    const lean = (rnd() - 0.5) * 0.3;
    for (let k = 0; k < 15; k++) {
      const up = k / 14;
      const r = (0.026 - up * 0.015) * size;
      put(fx * aspect + (rnd() - 0.5) * 0.03 * size + lean * up * 0.26 * size, fy + up * 0.27 * size, r, r * 1.15, pick([[214, 82, 150], [232, 116, 176], [186, 62, 140], [240, 156, 200]]), 0.42, { soft: 0.55 });
    }
  }
  for (let i = 0; i < 34; i++) {
    const r = 0.006 + rnd() * 0.013;
    put(rnd() * aspect, 0.10 + rnd() * 0.42, r, r, pick([[255, 214, 60], [255, 232, 120], [255, 246, 232]]), 0.30 + rnd() * 0.4, { soft: 0.4, rim: 0.3 });
  }
  // Nearest of all, blades of grass so close they're only shade.
  for (const [x, h, turn, w] of [[-0.02, 0.42, -0.30, 0.030], [0.05, 0.30, -0.12, 0.022], [0.97, 0.40, 0.26, 0.032], [1.03, 0.50, 0.12, 0.040], [0.90, 0.22, 0.42, 0.018], [0.14, 0.18, -0.5, 0.016]]) {
    put(x * aspect, h * 0.42, w, h, [13, 40, 26], 0.72, { turn, soft: 0.85, bend: turn * 0.5 });
  }
  return new Float32Array(out);
}

export function createPaint(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'low-power' });
  if (!gl) return null;
  const programs = Object.fromEntries(Object.entries(SHADERS).map(([k, v]) => [k, compile(gl, v)]));

  // ---------------------------------------------------------------- geometry
  const shape = (data) => {
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    return { b, n: data.length / 2 };
  };
  const quad = shape([-1, -1, 1, -1, -1, 1, 1, 1]);
  const strip = (n) => shape(Array.from({ length: n + 1 }, (_, i) => [i / n, -1, i / n, 1]).flat());
  const curve = strip(6), straight = strip(1);

  /** A buffer of instances, `parts` vec4s each, drawn over a base shape. */
  function layer(base, parts, usage = gl.STATIC_DRAW) {
    const vao = gl.createVertexArray(), b = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, base.b);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    for (let i = 0; i < parts; i++) {
      gl.enableVertexAttribArray(i + 1);
      gl.vertexAttribPointer(i + 1, 4, gl.FLOAT, false, parts * 16, i * 16);
      gl.vertexAttribDivisor(i + 1, 1);
    }
    gl.bindVertexArray(null);
    let count = 0;
    return {
      set(data) {
        gl.bindBuffer(gl.ARRAY_BUFFER, b);
        gl.bufferData(gl.ARRAY_BUFFER, data, usage);
        count = data.length / (parts * 4);
      },
      draw() {
        if (!count) return;
        gl.bindVertexArray(vao);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, base.n, count);
      },
    };
  }
  const layers = {
    blur: layer(quad, 3), ground: layer(quad, 1),
    threads: layer(curve, 2), beads: layer(quad, 2),
    words: [0, 1].map(() => ({ threads: layer(straight, 2, gl.DYNAMIC_DRAW), beads: layer(quad, 2, gl.DYNAMIC_DRAW) })),
    drops: layer(quad, 2, gl.DYNAMIC_DRAW), limbs: layer(quad, 2, gl.DYNAMIC_DRAW),
  };
  layers.ground.set(new Float32Array(4));

  // ---------------------------------------------------------------- textures
  const texture = (unit, target, min, mag) => {
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(target, t);
    gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, min);
    gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, mag);
    gl.texParameteri(target, gl.TEXTURE_WRAP_S, target === gl.TEXTURE_2D ? gl.MIRRORED_REPEAT : gl.CLAMP_TO_EDGE);
    gl.texParameteri(target, gl.TEXTURE_WRAP_T, target === gl.TEXTURE_2D ? gl.MIRRORED_REPEAT : gl.CLAMP_TO_EDGE);
    return t;
  };
  texture(0, gl.TEXTURE_2D, gl.NEAREST, gl.NEAREST);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, NODES_W, NODES_H);
  const field = texture(1, gl.TEXTURE_2D, gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR);
  const target = gl.createFramebuffer();
  texture(2, gl.TEXTURE_2D_ARRAY, gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR);
  const nodes = new Float32Array(NODE_COUNT * 4);
  const small = document.createElement('canvas');
  small.width = COVER_W;
  small.height = COVER_H;
  const pen = small.getContext('2d');
  pen.imageSmoothingQuality = 'high';

  gl.disable(gl.DEPTH_TEST);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  let vw = 1, vh = 1, dpr = 1, tall = 1;
  const use = (name, view) => {
    const { program, at } = programs[name];
    gl.useProgram(program);
    gl.uniform1i(at.uNodes, 0);
    gl.uniform1i(at.uMeadow, 1);
    if (at.uCovers) gl.uniform1i(at.uCovers, 2);
    if (view) {
      gl.uniform2f(at.uView, vw, vh);
      gl.uniform1f(at.uScroll, view.scroll);
      gl.uniform1f(at.uTime, view.time);
      gl.uniform1f(at.uPx, 1 / dpr);
      gl.uniform4f(at.uGround, view.ground[0], view.ground[1], view.ground[2], view.ground[3]);
      gl.uniform2f(at.uWoven, -1, 2);
      gl.uniform4fv(at.uQuiet, view.quiet);
    }
    return at;
  };

  return {
    gl, nodes,
    covers(n) {
      gl.activeTexture(gl.TEXTURE2);
      gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RGBA8, COVER_W, COVER_H, Math.max(1, n), 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    },
    /** Put an image on a layer, cropped to 16:9. */
    cover(i, img) {
      const w = img.naturalWidth, h = img.naturalHeight, s = Math.max(COVER_W / w, COVER_H / h);
      pen.fillRect(0, 0, COVER_W, COVER_H);
      pen.drawImage(img, (COVER_W - w * s) / 2, (COVER_H - h * s) / 2, w * s, h * s);
      gl.activeTexture(gl.TEXTURE2);
      gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, COVER_W, COVER_H, 1, gl.RGBA, gl.UNSIGNED_BYTE, small);
      gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    },
    /** `ratio` is how much taller than the view the meadow is, for the drift as the page scrolls. */
    resize(w, h, scale, ratio) {
      if (w !== vw || h !== vh || ratio !== tall) {
        const aspect = w / (h * ratio), H = 720, W = Math.max(256, Math.min(2048, Math.round(H * aspect)));
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, target);
        gl.bindTexture(gl.TEXTURE_2D, field);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, field, 0);
        gl.bindTexture(gl.TEXTURE_2D, null);
        gl.viewport(0, 0, W, H);
        gl.clearColor(0.17, 0.33, 0.16, 1);
        gl.clear(gl.COLOR_BUFFER_BIT);
        layers.blur.set(meadow(aspect));
        gl.uniform1f(use('blur').uAspect, aspect);
        layers.blur.draw();
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.bindTexture(gl.TEXTURE_2D, field);
        gl.generateMipmap(gl.TEXTURE_2D);
      }
      [vw, vh, dpr, tall] = [w, h, scale, ratio];
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
    },
    silk({ threads, beads }) {
      layers.threads.set(new Float32Array(threads.flat()));
      layers.beads.set(new Float32Array(beads.flat()));
    },
    word(slot, threads, beads) {
      layers.words[slot].threads.set(new Float32Array(threads));
      layers.words[slot].beads.set(new Float32Array(beads));
    },
    /** One frame. `view`: scroll, time, ground, deep, sky, quiet, near (is the web in view), words, drops, limbs. */
    draw(view) {
      gl.activeTexture(gl.TEXTURE0);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, NODES_W, NODES_H, gl.RGBA, gl.FLOAT, nodes);
      gl.viewport(0, 0, canvas.width, canvas.height);
      let at = use('ground', view);
      gl.uniform3fv(at.uSky, view.sky);
      gl.uniform1f(at.uDeep, view.deep);
      layers.ground.draw();
      for (const kind of ['thread', 'bead']) {
        at = use(kind, view);
        layers[`${kind}s`].draw();
        if (!view.near) continue;
        view.words.forEach(([from, to], i) => {
          if (to <= from) return;
          gl.uniform2f(at.uWoven, from, to);
          layers.words[i][`${kind}s`].draw();
        });
      }
      use('drop', view);
      layers.drops.set(view.drops);
      layers.drops.draw();
      if (view.limbs.length) {
        use('limb', view);
        layers.limbs.set(view.limbs);
        layers.limbs.draw();
      }
      if (view.front) {
        use('drop', view);
        layers.drops.set(view.front);
        layers.drops.draw();
      }
    },
  };
}
