// Draws the scene with WebGL2, in the manner of an airbrushed poster: a sky of banded light, the skyline, traffic and
// searchlights, the web in brass, its lit panes, the words in gold wire, the lamps with a place inside each, and the
// spider. Whatever hangs on the web takes its position from one texture of nodes, so a frame only uploads that
// texture and a few dozen moving parts.
import { skyline } from './city.js';

const NODES_W = 128, NODES_H = 64;
export const NODE_COUNT = NODES_W * NODES_H;
const COVER_W = 512, COVER_H = 288;

const HEAD = `#version 300 es
precision highp float;
precision highp sampler2D;       // samplers are low precision unless told, too coarse for positions
precision highp sampler2DArray;
uniform sampler2D uNodes;
uniform vec2 uView;              // the canvas, in CSS pixels
uniform float uHero, uScroll, uTime, uPx, uDeep; // uPx: a device pixel in CSS pixels. uDeep: how far down, 0 to 1
uniform vec3 uSky;               // the page's own colour, which the top edge has to match
uniform vec4 uQuiet;             // where the word is: everything steps back behind it
uniform vec3 uSun;               // the light everything radiates from: x, y, strength
const vec3 NIGHT = vec3(0.030, 0.125, 0.150), TEAL = vec3(0.040, 0.265, 0.275), JADE = vec3(0.335, 0.570, 0.480);
const vec3 PEACH = vec3(0.985, 0.735, 0.445), RUST = vec3(0.700, 0.270, 0.150), PIT = vec3(0.045, 0.110, 0.130);
const vec3 IVORY = vec3(1.0, 0.945, 0.800), GOLD = vec3(0.960, 0.700, 0.300), RED = vec3(0.830, 0.215, 0.120);
vec3 skyAt(vec2 s) {
  float y = (s.y + uScroll * 0.10) / uHero;
  vec3 c = mix(NIGHT, TEAL, smoothstep(0.0, 0.36, y));
  c = mix(c, JADE, smoothstep(0.32, 0.58, y));
  c = mix(c, PEACH, smoothstep(0.50, 0.70, y));
  c = mix(c, RUST, smoothstep(0.74, 0.96, y));
  return mix(c, PIT, smoothstep(0.90, 1.30, y));
}
float grain(vec2 p) { return fract(sin(dot(floor(p), vec2(12.9898, 78.233))) * 43758.5453) - 0.5; }
`;
const FRAG = `${HEAD}
/** The streets are in shadow at the foot of the first screen, where the caption is, except down the avenue. */
float dusk(vec2 s) {
  float y = (s.y + uScroll) / uHero, side = max(smoothstep(0.10, 0.30, abs(s.x / uView.x - 0.5)), smoothstep(1.1, 0.8, uView.x / uHero));
  return 1.0 - 0.72 * smoothstep(0.80, 0.93, y) * side;
}
/** What every painted surface gets last: shade for the word, the dark further down, the edges, and the airbrush's grain. */
vec3 finish(vec3 c, vec2 s) {
  vec2 w = (s + vec2(0.0, uScroll) - uQuiet.xy) / max(uQuiet.zw + vec2(120.0, 60.0), vec2(1.0));
  c *= 1.0 - 0.42 * exp(-pow(dot(w, w), 1.6));
  c *= mix(1.0, dusk(s), 0.75);
  c = mix(c, c * vec3(0.34, 0.44, 0.48) + PIT * 0.25, uDeep);
  vec2 e = s / uView - 0.5;
  c *= 1.0 - 0.42 * smoothstep(0.32, 0.78, length(e * vec2(0.95, 0.8)));
  c *= 1.0 + 0.17 * grain(gl_FragCoord.xy * uPx * 1.35);
  return mix(uSky, c, smoothstep(0.0, 80.0, s.y));
}
`;
const VERT = `${HEAD}
vec4 nodeAt(float i) { int k = int(i + 0.5); return texelFetch(uNodes, ivec2(k & ${NODES_W - 1}, k >> 7), 0); }
vec4 place(vec2 screen) { return vec4(screen.x / uView.x * 2.0 - 1.0, 1.0 - screen.y / uView.y * 2.0, 0.0, 1.0); }
uniform vec2 uStrung;            // the part of a word that shows, first letter to last
float quiet(vec2 p) {
  vec2 d = abs(p - uQuiet.xy) / max(uQuiet.zw + vec2(30.0, 20.0), vec2(1.0));
  return smoothstep(1.3, 0.85, max(d.x, d.y));
}
`;

const SHADERS = {
  // ---------------------------------------------------------------- the sky
  sky: [`${HEAD}
layout(location=0) in vec2 aQ;
out vec2 vS;
void main() { vS = (vec2(aQ.x, -aQ.y) * 0.5 + 0.5) * uView; gl_Position = vec4(aQ, 0.0, 1.0); }`, `${FRAG}
in vec2 vS;
out vec4 o;
void main() {
  vec3 c = skyAt(vS);
  // Light goes up from the sun in bands, each sprayed bright at its inner edge, as on a poster.
  vec2 r = (vS - uSun.xy) / uHero;
  float d = length(r), band = d / 0.088, in1 = fract(band), n = floor(band);
  float edge = smoothstep(0.0, 0.03, in1), up = smoothstep(0.05, -0.03, r.y);
  c += vec3(1.0, 0.80, 0.50) * uSun.z * mix(0.62, pow(1.0 - in1 * edge, 1.7), up) * exp(-n * 0.30) * 0.34;
  c += vec3(0.30, 0.62, 0.55) * uSun.z * up * pow(1.0 - in1 * edge, 2.2) * smoothstep(2.0, 5.0, n) * exp(-n * 0.16) * 0.16;
  // And in rays, narrow and wide by turns.
  float a = atan(r.x, -r.y), ray = abs(fract(a * 24.0 / 6.28318) - 0.5) * 2.0;
  c *= 1.0 + 0.14 * up * smoothstep(0.42, 0.50, ray) * exp(-d * 1.1) * smoothstep(0.12, 0.22, d);
  o = vec4(finish(c, vS), 1.0);
}`],
  // ---------------------------------------------------------------- towers
  tower: [`${VERT}
layout(location=0) in vec2 aQ;
layout(location=1) in vec4 aBox;   // x, top, half width, bottom
layout(location=2) in vec4 aLook;  // depth, seed, style, shoulder
out vec2 vS, vAt;
flat out vec4 vBox, vLook;
uniform float uLean;
void main() {
  float move = mix(0.09, 0.62, aLook.x * aLook.x);
  vec4 box = aBox;
  box.x += uLean * aLook.x * 34.0;
  box.yw -= uScroll * move;
  vec2 s = vec2(box.x + aQ.x * (box.z + 1.0), aQ.y < 0.0 ? box.y - 1.0 : min(box.w, uView.y + 4.0));
  vS = s;
  vAt = vec2(s.x - box.x, s.y - box.y);
  vBox = box;
  vLook = aLook;
  gl_Position = box.y > uView.y ? vec4(2.0, 2.0, 0.0, 1.0) : place(s);
}`, `${FRAG}
in vec2 vS, vAt;
flat in vec4 vBox, vLook;
out vec4 o;
float rand(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
void main() {
  float depth = vLook.x, seed = vLook.y, half_ = vBox.z, tall = vBox.w - vBox.y;
  float x = vAt.x, y = vAt.y;
  int style = int(vLook.z + 0.5);
  if (style == 2) half_ *= clamp(y / tall, 0.0, 1.0) * 0.9 + 0.1;
  float a = clamp((half_ - abs(x)) / uPx + 0.5, 0.0, 1.0) * clamp(y / uPx + 0.5, 0.0, 1.0);
  float round_ = vLook.w;
  if (round_ > 0.0) {
    vec2 q = vec2(abs(x) - half_ + round_, round_ - y);
    if (q.x > 0.0 && q.y > 0.0) a *= clamp((round_ - length(q)) / uPx + 0.5, 0.0, 1.0);
  }

  // Stone: petrol up close, thinning into the air with distance.
  vec3 stone = mix(vec3(0.30, 0.46, 0.42), vec3(0.030, 0.100, 0.118), smoothstep(0.1, 0.85, depth));
  // Two faces: the one towards the sun catches it.
  float side = sign(uSun.x - vBox.x) * x / max(half_, 1.0);
  float lit = smoothstep(0.40, 0.44, side);
  float glow = exp(-max(0.0, abs(vS.y - uSun.y) / uHero - 0.02) * 2.6) * uSun.z;
  vec3 c = stone * (0.86 + 0.34 * smoothstep(-1.0, 0.4, side));
  c = mix(c, vec3(0.94, 0.55, 0.30), lit * glow * mix(0.78, 0.36, depth));

  // Ribs up the face, or bands around it.
  float pitch = mix(3.4, 11.0, depth);
  if (style == 1) {
    float b = fract(y / (pitch * 2.3));
    c *= 1.0 - 0.30 * smoothstep(0.52, 0.60, b);
    c += IVORY * 0.10 * smoothstep(0.06, 0.0, b);
  } else if (style == 0) {
    float b = fract((x + half_) / pitch);
    c *= 1.0 - 0.30 * smoothstep(0.50, 0.62, b) * smoothstep(0.02, 0.08, depth);
  }
  // Windows, a floor at a time; more of them the lower you look.
  if (style < 2 && depth > 0.12) {
    vec2 cell = style == 1 ? vec2(pitch * 1.9, pitch * 2.3) : vec2(pitch, pitch * 1.75);
    vec2 g = vec2(x + half_, y) / cell, id = floor(g), f = fract(g);
    float hole = style == 1 ? step(0.56, f.y) * step(f.y, 0.90) * step(0.06, f.x) * step(f.x, 0.94)
                            : step(0.56, f.x) * step(f.x, 0.94) * step(0.24, f.y) * step(f.y, 0.80);
    float floor_ = rand(vec2(id.y, seed * 91.0));
    float on = step(rand(id + seed * 57.0), 0.10 + 0.34 * floor_ * floor_ + 0.16 * smoothstep(0.0, 600.0, y));
    vec3 lamp = mix(vec3(1.0, 0.70, 0.30), vec3(1.0, 0.92, 0.70), rand(id * 1.7 + seed));
    c = mix(c, c * 0.72, hole * (1.0 - on));
    c = mix(c, lamp * (0.70 + 0.35 * floor_), hole * on * smoothstep(8.0, 14.0, y) * mix(0.55, 0.92, depth) * (1.0 - 0.72 * uDeep) * dusk(vS));
  }
  // An enamel sign: red, ribbed, edged in lights that run downwards.
  if (style == 3) {
    float u = abs(x) / half_;
    c = RED * (0.72 + 0.35 * smoothstep(-0.9, 0.6, side)) * (1.0 - 0.28 * step(0.5, fract(u * 2.5)));
    float run = fract(y / 13.0), bulb = smoothstep(0.34, 0.20, length(vec2((u - 0.86) * half_ / 8.0, run - 0.5)));
    float chase = 0.45 + 0.55 * step(0.6, fract(floor(y / 13.0) / 4.0 - uTime * 1.1));
    c = mix(c, IVORY, bulb * chase);
  }
  // A bright line where each tier begins.
  if (style != 2) c = mix(c, mix(IVORY, PEACH, 0.4), smoothstep(2.2, 0.6, y) * mix(0.75, 0.34, depth));

  // The air between: thickest at the foot of the far towers, and lit from below.
  float low = smoothstep(-0.30, 0.06, (vS.y + uScroll * 0.1) / uHero - 0.70);
  float air = clamp((1.0 - smoothstep(0.0, 0.80, depth)) * mix(0.42, 1.05, low), 0.0, 0.96);
  c = mix(c, skyAt(vS) * 1.02 + vec3(0.05, 0.03, 0.0) * uSun.z, air);
  o = vec4(finish(c, vS) * a, a);
}`],
  // ---------------------------------------------------------------- light: cars, beams, halos (and an airship)
  glow: [`${VERT}
layout(location=0) in vec2 aQ;
layout(location=1) in vec4 aBox;   // screen x, y, half length, half width
layout(location=2) in vec4 aHue;
layout(location=3) in vec4 aKind;  // turn, kind
out vec2 vP;
flat out vec4 vHue;
flat out float vKind;
void main() {
  vP = aQ;
  vHue = aHue;
  vKind = aKind.y;
  float c = cos(aKind.x), s = sin(aKind.x);
  vec2 q = vKind > 1.5 && vKind < 2.5 ? vec2((aQ.x * 0.5 + 0.5) * aBox.z, aQ.y * aBox.w) : aQ * aBox.zw;
  gl_Position = place(aBox.xy + mat2(c, s, -s, c) * q);
}`, `${FRAG}
in vec2 vP;
flat in vec4 vHue;
flat in float vKind;
out vec4 o;
void main() {
  float d = length(vP);
  if (vKind > 2.5) {
    // The evening airship.
    vec2 p = vP * vec2(1.0, 1.5);
    float hull = length(vec2(p.x, p.y * (1.0 + 0.35 * smoothstep(0.0, -1.0, p.x)))) ;
    float a = smoothstep(1.0, 0.96, hull * vec2(1.02).x);
    float fin = step(abs(vP.x + 0.86), 0.11) * step(abs(vP.y), 0.62 - (vP.x + 0.86) * 1.6);
    float car = step(abs(vP.x - 0.10), 0.16) * step(abs(vP.y - 0.72), 0.12);
    a = max(a, max(fin, car));
    vec3 c = mix(vec3(0.98, 0.72, 0.46), vec3(0.09, 0.24, 0.25), smoothstep(0.75, -0.75, vP.y));
    c *= 1.0 - 0.18 * step(0.5, fract(p.y * 3.2)) * smoothstep(1.0, 0.9, hull);
    c = mix(c, RED, fin * 0.9);
    c = mix(c, IVORY, car * step(0.4, fract(vP.x * 26.0)));
    o = vec4(finish(c, vec2(gl_FragCoord.x, uView.y / uPx - gl_FragCoord.y) * uPx) * a, a) * vHue.a;
    return;
  }
  float a;
  if (vKind > 1.5) {
    // A beam, spreading from its lamp.
    float t = vP.x * 0.5 + 0.5, w = mix(0.05, 1.0, t), u = abs(vP.y) / w;
    a = smoothstep(1.0, 0.55, u) * (0.55 + 0.45 * smoothstep(0.7, 0.0, u)) * pow(1.0 - t, 1.3) * smoothstep(0.0, 0.02, t);
  } else if (vKind > 0.5) a = pow(max(0.0, 1.0 - d), 1.2) * 1.4;
  else a = pow(max(0.0, 1.0 - d), 2.4);
  a *= vHue.a * (1.0 + 0.3 * grain(gl_FragCoord.xy * uPx * 1.35));
  o = vec4(vHue.rgb * a, 0.0);
}`],
  // ---------------------------------------------------------------- the web
  pane: [`${VERT}
layout(location=0) in vec2 aQ;
layout(location=1) in vec4 aNodes;  // two on the inner ring, two on the rim
layout(location=2) in vec4 aPart;   // from, to: its part of the side; how far round the web it is
out vec2 vP;
flat out vec2 vA, vB, vC;
flat out float vLit;
void main() {
  vec4 a = nodeAt(aNodes.x), b = nodeAt(aNodes.y), c = nodeAt(aNodes.z), d = nodeAt(aNodes.w);
  vec2 p0 = mix(c.xy, d.xy, aPart.x), p1 = mix(c.xy, d.xy, aPart.y), tip = mix(a.xy, b.xy, (aPart.x + aPart.y) * 0.5);
  vec2 mid = (p0 + p1 + tip) / 3.0;
  vA = mix(mid, p0, 0.93);
  vB = mix(mid, p1, 0.93);
  vC = mix(mid, tip, 0.93);
  // Two bright patches run round the crown; each pane trembles a little, and goes dark when knocked.
  float run = pow(0.5 + 0.5 * cos(aPart.z * 12.56637 - uTime * 0.7), 5.0);
  vLit = (0.62 + 0.38 * run + 0.07 * sin(uTime * 3.0 + aPart.z * 700.0)) * min(c.w, d.w);
  vP = aQ.y < 0.0 ? (aQ.x < 0.0 ? vA : vB) : vC;
  // (A little over the edges, for smooth sides.)
  vec2 out_ = vP - mid;
  vP += normalize(out_ + vec2(1e-4)) * uPx * 2.0;
  gl_Position = place(vP - vec2(0.0, uScroll));
}`, `${FRAG}
in vec2 vP;
flat in vec2 vA, vB, vC;
flat in float vLit;
out vec4 o;
float edge(vec2 a, vec2 b, vec2 in_) {
  vec2 d = normalize(b - a), n = vec2(-d.y, d.x);
  return dot(vP - a, n) * sign(dot(in_ - a, n));
}
void main() {
  float d = min(edge(vA, vB, vC), min(edge(vB, vC, vA), edge(vC, vA, vB)));
  float a = clamp(d / uPx + 0.5, 0.0, 1.0);
  float up = clamp(edge(vA, vB, vC) / max(1.0, length(vC - (vA + vB) * 0.5)), 0.0, 1.0);
  vec3 lamp = mix(IVORY, vec3(1.0, 0.58, 0.18), smoothstep(0.05, 0.75, up + 0.55 * (1.0 - vLit)));
  vec3 c = mix(vec3(0.10, 0.20, 0.20), lamp * 1.08, clamp(vLit * 1.25, 0.0, 1.0) * (1.0 - 0.30 * up));
  c = mix(vec3(0.62, 0.38, 0.15), c, smoothstep(1.0, 2.2, d)); // leaded in brass
  o = vec4(c, 1.0) * a * 0.93;
}`],
  thread: [`${VERT}
layout(location=0) in vec2 aQ;     // along 0..1, side -1..1
layout(location=1) in vec4 aLink;  // from, to, sag x, sag y
layout(location=2) in vec4 aLook;  // brightness, width, birth, kind
uniform vec2 uFat;                 // for the glow around a word: how far it reaches, and how strong
out float vSide, vHalf, vA;
out vec2 vGlow;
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
  if (word > 0.5) {
    // Gold leaf: ivory at the top of the letters, amber at the foot, and a gleam that crosses now and then.
    float v = clamp((p.y - uQuiet.y) / max(uQuiet.w, 1.0) * 0.5 + 0.5, 0.0, 1.0);
    float x = (p.x - uQuiet.x) / max(uQuiet.z, 1.0) + (v - 0.5) * 0.25;
    float gleam = exp(-pow((x - (mod(uTime * 0.55, 5.0) * 1.0 - 1.6)) * 7.0, 2.0));
    vC = mix(IVORY, vec3(0.985, 0.720, 0.330), smoothstep(0.15, 0.95, v)) + gleam * 0.5;
    vA = aLook.x;
  } else {
    // Brass: it flashes where it faces the sun, and when it moves.
    vec2 to = normalize(uSun.xy + vec2(0.0, uScroll) - p + vec2(0.01));
    float glint = pow(abs(dot(n, to)), 3.0), wave = min(abs(a.z + b.z) * 0.05, 1.0);
    float sweep = 0.5 + 0.5 * sin(p.x * 0.012 - p.y * 0.016 + uTime * 0.6);
    vC = mix(vec3(0.80, 0.50, 0.20), IVORY, clamp(0.15 + 0.55 * glint * sweep + wave, 0.0, 1.0));
    vA = aLook.x * (0.50 + 0.40 * glint * sweep + 0.4 * wave) * (1.0 - 0.80 * quiet(p) * step(aLook.y, 2.0));
  }
  float shown = step(uStrung.x, aLook.z) * step(aLook.z, uStrung.y);
  p += n * vSide;
  if (uFat.y > 0.0) {
    // The glow is a string of soft spots, one for each piece of the wire that carries it.
    vGlow = vec2(t * 2.0 - 1.0, aQ.y);
    vA = min(1.6, length(along) / 13.0);
    p = (a.xy + b.xy) * 0.5 + vGlow * uFat.x;
    shown *= step(1.5, aLook.w);
  }
  gl_Position = shown > 0.0 ? place(p - vec2(0.0, uScroll)) : vec4(2.0, 2.0, 0.0, 1.0);
}`, `${FRAG}
in float vSide, vHalf, vA;
in vec2 vGlow;
in vec3 vC;
uniform vec2 uFat;
out vec4 o;
void main() {
  if (uFat.y > 0.0) {
    float g = max(0.0, 1.0 - dot(vGlow, vGlow));
    o = vec4(vec3(1.0, 0.60, 0.22) * g * g * uFat.y * vA, 0.0);
    return;
  }
  float a = clamp((vHalf + 0.5 * uPx - abs(vSide)) / uPx, 0.0, 1.0) * min(1.0, vA);
  o = vec4(vC * a, a);
}`],
  bulb: [`${VERT}
layout(location=0) in vec2 aQ;
layout(location=1) in vec4 aOn;    // node, radius, seed
out vec2 vP;
out float vR, vLit;
void main() {
  vec4 a = nodeAt(aOn.x);
  vR = aOn.y;
  vLit = a.w * (0.80 + 0.20 * sin(uTime * (1.0 + aOn.z * 2.0) + aOn.z * 40.0)) * (1.0 - 0.75 * quiet(a.xy));
  vP = aQ * 4.0;
  gl_Position = place(a.xy - vec2(0.0, uScroll) + vP * vR);
}`, `${FRAG}
in vec2 vP;
in float vR, vLit;
out vec4 o;
void main() {
  float d = length(vP), a = clamp((1.0 - d) * vR / uPx + 0.5, 0.0, 1.0) * smoothstep(0.0, 0.3, vLit + 0.12);
  float halo = pow(max(0.0, 1.0 - d / 4.0), 3.0) * vLit;
  vec3 c = mix(vec3(0.45, 0.28, 0.12), mix(IVORY, vec3(1.0), 0.4), vLit);
  o = vec4(c * a + vec3(1.0, 0.62, 0.24) * halo * 0.40, a);
}`],
  // ---------------------------------------------------------------- the lamps
  lamp: [`${VERT}
layout(location=0) in vec2 aQ;
layout(location=1) in vec4 aAt;    // screen x, y, radius, cover layer (-1: a spark)
layout(location=2) in vec4 aLook;  // how lit, how ready its cover is, turn
out vec2 vP;
out float vR;
flat out vec4 vLook;
flat out float vLayer;
void main() {
  vP = aQ * 2.1;
  vR = aAt.z;
  vLook = aLook;
  vLayer = aAt.w;
  float c = cos(aLook.z), s = sin(aLook.z);
  vec2 q = vP * aAt.z;
  if (vLayer > -0.5) q = vec2(0.0, -aAt.z) + mat2(c, s, -s, c) * (q + vec2(0.0, aAt.z)); // it swings from its top
  gl_Position = place(aAt.xy + q);
}`, `${FRAG}
in vec2 vP;
in float vR;
flat in vec4 vLook;
flat in float vLayer;
uniform sampler2DArray uCovers;
out vec4 o;
float px;
float fill(float d) { return clamp(-d / px + 0.5, 0.0, 1.0); }          // inside where d < 0
float slab(vec2 p, vec2 at, vec2 half_, float r) { vec2 q = abs(p - at) - half_ + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
vec3 brass(float t) {                                                    // polished metal, across its width
  float b = 0.5 + 0.5 * cos((t + 0.22) * 4.6);
  vec3 c = mix(vec3(0.36, 0.19, 0.07), vec3(0.93, 0.66, 0.28), b);
  return mix(c, IVORY, smoothstep(0.90, 1.0, b));
}
void main() {
  px = uPx / vR;
  float d = length(vP), lit = vLook.x;
  if (vLayer < -0.5) {                                                   // a spark, knocked loose
    float a = pow(max(0.0, 1.0 - d / 2.0), 2.0);
    o = vec4(mix(vec3(1.0, 0.55, 0.18), IVORY, a) * a * 1.6, 0.0) * vLook.y;
    return;
  }
  vec4 c = vec4(0.0);
  // Its light in the haze.
  float halo = pow(max(0.0, 1.0 - max(d - 0.9, 0.0) / 1.15), 3.0);
  c.rgb += vec3(1.0, 0.60, 0.26) * halo * (0.20 + 0.42 * lit);

  // Fittings: a stepped cap, and a stepped foot with a ball.
  float cap = min(min(slab(vP, vec2(0.0, -1.02), vec2(0.50, 0.075), 0.03), slab(vP, vec2(0.0, -1.15), vec2(0.34, 0.075), 0.03)),
                  min(slab(vP, vec2(0.0, -1.28), vec2(0.20, 0.075), 0.03), slab(vP, vec2(0.0, -1.45), vec2(0.075, 0.13), 0.05)));
  float foot = min(min(slab(vP, vec2(0.0, 1.02), vec2(0.36, 0.06), 0.03), slab(vP, vec2(0.0, 1.12), vec2(0.20, 0.06), 0.03)), length(vP - vec2(0.0, 1.27)) - 0.095);
  float metal = min(cap, foot);
  vec3 shine = brass(vP.x * (vP.y < 0.0 ? 1.5 : 2.4));
  float k = fill(metal);
  c = mix(c, vec4(shine, 1.0), k);
  c.rgb = mix(c.rgb, vec3(0.10, 0.06, 0.04), k * smoothstep(-2.5 * px, 0.0, metal) * 0.8);

  // The rim: brass, a ring of red enamel, brass again.
  float ring = fill(d - 1.0);
  float round_ = atan(vP.y, vP.x);
  vec3 bezel = brass(sin(round_ * 2.0 + 0.9) * 0.55 + (d - 0.93) * 2.0);
  vec3 enamel = RED * (0.55 + 0.55 * smoothstep(0.6, -0.8, vP.y)) * (0.8 + 0.5 * lit);
  bezel = mix(bezel, enamel, fill(abs(d - 0.915) - 0.028));
  bezel *= 1.0 - 0.5 * smoothstep(3.0 * px, 0.0, abs(abs(d - 0.915) - 0.028));
  c = mix(c, vec4(bezel, 1.0), ring);

  // The glass, and the place inside.
  float glass = fill(d - 0.85);
  if (glass > 0.0) {
    vec2 p = vP / 0.85;
    float d2 = dot(p, p), bulge = 0.80 + 0.30 * d2 * d2;
    vec2 u = p * bulge * vec2(0.42, 0.60);
    vec2 inside = smoothstep(vec2(0.5), vec2(0.46), abs(u));
    vec3 cover = texture(uCovers, vec3(u + 0.5, vLayer)).rgb;
    vec3 dim = mix(vec3(0.050, 0.150, 0.165), vec3(0.02, 0.05, 0.06), d2);
    vec3 g = mix(dim, pow(cover, vec3(0.88)) * (1.16 + 0.35 * lit) + 0.03, inside.x * inside.y * vLook.y);
    g *= 1.0 - 0.55 * smoothstep(0.45, 1.0, d2) * smoothstep(-0.9, 0.5, p.y + 0.3);
    g += vec3(1.0, 0.70, 0.36) * smoothstep(0.62, 1.0, d2) * smoothstep(0.1, 1.0, p.y) * (0.40 + 0.35 * lit);
    // A window reflected in it, through its blinds.
    vec2 h = (p - vec2(-0.36, -0.42)) * mat2(0.93, -0.36, 0.36, 0.93);
    h.x += h.y * 0.25;
    float pane = smoothstep(0.30, 0.27, abs(h.x)) * smoothstep(0.27, 0.24, abs(h.y)) * smoothstep(0.45, 0.60, abs(fract(h.y * 9.5) - 0.5) * 2.0);
    g += IVORY * pane * mix(0.34, 0.12, lit) * smoothstep(38.0, 60.0, vR);
    float arc = smoothstep(0.05, 0.0, abs(length(p) - 0.80)) * smoothstep(0.62, 1.0, dot(normalize(p + 1e-4), vec2(-0.6, -0.8)));
    g += IVORY * arc * 0.55;
    c = mix(c, vec4(g, 1.0), glass);
  }
  o = c;
}`],
  // ---------------------------------------------------------------- the spider: enamel and chrome, and a hat
  limb: [`${VERT}
layout(location=0) in vec2 aQ;
layout(location=1) in vec4 aEnds;  // screen x, y of both ends
layout(location=2) in vec4 aLook;  // radius at each end, material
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
}`, `${FRAG}
in vec2 vL;
flat in vec4 vLook;
flat in float vLen;
flat in vec2 vDir;
out vec4 o;
const vec2 LIGHT = vec2(-0.45, -0.89);
void main() {
  int mat = int(vLook.z + 0.5);
  vec3 n, c;
  float a, gloss = 0.6;
  if (mat >= 2 && mat != 4) {
    // Something round: its ends are its back and front, the first radius is half its width.
    vec2 q = vec2(vL.x / vLen * 2.0 - 1.0, vL.y / vLook.x);
    if (mat == 2) q.y *= 1.0 + 0.30 * q.x * step(q.x, 0.0) * -1.0 + 0.10 * max(q.x, 0.0); // the body tapers to its tail
    float d = length(q), side = abs(q.y);
    a = clamp((1.0 - d) * min(vLook.x, vLen * 0.5) / uPx + 0.5, 0.0, 1.0);
    n = vec3(q, sqrt(max(0.0, 1.0 - d * d)));
    if (mat == 2) {
      // Red lacquer with chrome speed lines sweeping back.
      c = RED * 0.95;
      float line = min(min(abs(side - 0.10 - 0.05 * q.x), abs(side - 0.36 - 0.16 * q.x)), abs(side - 0.62 - 0.26 * q.x));
      float w = 0.040;
      c = mix(c, vec3(1.0, 0.90, 0.68), smoothstep(w + 0.03, w, line) * smoothstep(-0.95, -0.6, q.x) * smoothstep(0.80, 0.62, q.x));
      gloss = 1.0;
    } else if (mat == 3) c = vec3(0.90, 0.66, 0.30); // brass head, mostly under the hat
    else if (mat == 5) {
      // The brim, turned up at the back.
      c = vec3(0.93, 0.80, 0.58) * (0.80 + 0.28 * smoothstep(0.70, 0.95, d));
      n = normalize(vec3(q * 0.5, 1.0));
      gloss = 0.0;
    } else {
      // The crown: a dark band, a crease down the middle and a dent either side at the front.
      c = vec3(1.0, 0.88, 0.66) * (1.10 - 0.22 * d);
      vec2 dent = (vec2(q.x - 0.42, side - 0.42)) / vec2(0.42, 0.24);
      c *= 1.0 - 0.62 * smoothstep(0.17, 0.05, side) * smoothstep(-0.80, -0.45, q.x) * smoothstep(0.75, 0.45, q.x);
      c *= 1.0 - 0.32 * smoothstep(1.0, 0.3, length(dent));
      c = mix(c, vec3(0.10, 0.045, 0.04), smoothstep(0.80, 0.84, d));
      n = normalize(vec3(q * 0.8, 1.0));
      gloss = 0.0;
    }
  } else {
    float t = clamp(vL.x / vLen, 0.0, 1.0);
    float r = mix(vLook.x, vLook.y, t);
    vec2 to = vec2(vL.x - t * vLen, vL.y);
    float d = length(to) / r;
    a = clamp((1.0 - d) * r / uPx + 0.5, 0.0, 1.0);
    if (mat == 4) {
      o = vec4(IVORY, 1.0) * a * 0.8; // the line she swings on
      return;
    }
    n = vec3(to / r, sqrt(max(0.0, 1.0 - d * d)));
    // Legs: brass, jointed in black.
    vec3 dark = vec3(0.045, 0.040, 0.040), metal = vec3(0.93, 0.70, 0.36);
    float joint = mat == 0 ? smoothstep(0.82, 0.86, t) : max(smoothstep(0.10, 0.06, t), smoothstep(0.52, 0.55, t) * smoothstep(0.68, 0.65, t));
    c = mix(metal, dark, joint);
  }
  vec2 ns = vDir * n.x + vec2(-vDir.y, vDir.x) * n.y;
  float up = dot(vec3(ns, n.z), normalize(vec3(LIGHT, 0.85)));
  c *= vec3(1.0, 0.96, 0.88) * (0.48 + 0.72 * max(up, 0.0));
  c += vec3(1.0, 0.62, 0.32) * 0.40 * pow(1.0 - n.z, 2.0) * max(ns.y, 0.0); // the city, from below
  c += IVORY * gloss * (pow(max(up, 0.0), 40.0) + 0.25 * smoothstep(0.80, 0.84, up) * smoothstep(0.93, 0.90, up));
  o = vec4(c * a, a);
}`],
};

function compile(gl, [vs, fs]) {
  const program = gl.createProgram();
  const parts = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([type, src]) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    gl.attachShader(program, s);
    return s;
  });
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) {
    throw new Error(parts.map((s) => gl.getShaderInfoLog(s)).join('\n') || gl.getProgramInfoLog(program));
  }
  const at = {};
  for (let i = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) {
    const { name } = gl.getActiveUniform(program, i);
    at[name] = gl.getUniformLocation(program, name);
  }
  return { program, at };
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
  const curve = strip(5), straight = strip(1);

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
    sky: layer(quad, 1), far: layer(quad, 2), near: layer(quad, 2),
    panes: layer(quad, 2), threads: layer(curve, 2), bulbs: layer(quad, 1),
    words: [0, 1].map(() => layer(straight, 2, gl.DYNAMIC_DRAW)),
    glow: layer(quad, 3, gl.DYNAMIC_DRAW), lamps: layer(quad, 2, gl.DYNAMIC_DRAW), limbs: layer(quad, 2, gl.DYNAMIC_DRAW),
  };
  layers.sky.set(new Float32Array(4));

  // ---------------------------------------------------------------- textures
  const texture = (unit, target, min, mag) => {
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(target, t);
    gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, min);
    gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, mag);
    gl.texParameteri(target, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(target, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  };
  texture(0, gl.TEXTURE_2D, gl.NEAREST, gl.NEAREST);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, NODES_W, NODES_H);
  texture(1, gl.TEXTURE_2D_ARRAY, gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR);
  const nodes = new Float32Array(NODE_COUNT * 4);
  const small = document.createElement('canvas');
  small.width = COVER_W;
  small.height = COVER_H;
  const pen = small.getContext('2d');
  pen.imageSmoothingQuality = 'high';

  gl.disable(gl.DEPTH_TEST);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  let vw = 1, vh = 1, hero = 1, dpr = 1;
  const use = (name, view) => {
    const { program, at } = programs[name];
    gl.useProgram(program);
    gl.uniform1i(at.uNodes, 0);
    gl.uniform1i(at.uCovers, 1);
    gl.uniform2f(at.uView, vw, vh);
    gl.uniform1f(at.uHero, hero);
    gl.uniform1f(at.uScroll, view.scroll);
    gl.uniform1f(at.uTime, view.time);
    gl.uniform1f(at.uPx, 1 / dpr);
    gl.uniform1f(at.uDeep, view.deep);
    gl.uniform1f(at.uLean, view.lean);
    gl.uniform3fv(at.uSky, view.sky);
    gl.uniform3fv(at.uSun, view.sun);
    gl.uniform4fv(at.uQuiet, view.quiet);
    gl.uniform2f(at.uStrung, -1, 2);
    gl.uniform2f(at.uFat, 0, 0);
    return at;
  };
  const put = (name, program, data, view) => {
    if (!data?.length) return;
    use(program, view);
    layers[name].set(data);
    layers[name].draw();
  };

  return {
    gl, nodes,
    covers(n) {
      gl.activeTexture(gl.TEXTURE1);
      gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RGBA8, COVER_W, COVER_H, Math.max(1, n), 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    },
    /** Put an image on a layer, cropped to 16:9. */
    cover(i, img) {
      const w = img.naturalWidth, h = img.naturalHeight, s = Math.max(COVER_W / w, COVER_H / h);
      pen.fillRect(0, 0, COVER_W, COVER_H);
      pen.drawImage(img, (COVER_W - w * s) / 2, (COVER_H - h * s) / 2, w * s, h * s);
      gl.activeTexture(gl.TEXTURE1);
      gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, COVER_W, COVER_H, 1, gl.RGBA, gl.UNSIGNED_BYTE, small);
      gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    },
    /** The canvas is w x h; the hero, which the city is laid out in, is `tall`. */
    resize(w, h, tall, scale) {
      if (w !== vw || tall !== hero) {
        const city = skyline(w, tall);
        layers.far.set(city.far);
        layers.near.set(city.near);
      }
      [vw, vh, hero, dpr] = [w, h, tall, scale];
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
    },
    web({ threads, bulbs, panes }) {
      layers.threads.set(new Float32Array(threads.flat()));
      layers.bulbs.set(new Float32Array(bulbs.flat()));
      layers.panes.set(new Float32Array(panes.flat()));
    },
    word(slot, threads) { layers.words[slot].set(new Float32Array(threads)); },
    /** One frame. `view`: scroll, time, deep, lean, sky, sun, quiet, near (is the web in view), words, and lists of moving parts. */
    draw(view) {
      gl.activeTexture(gl.TEXTURE0);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, NODES_W, NODES_H, gl.RGBA, gl.FLOAT, nodes);
      gl.viewport(0, 0, canvas.width, canvas.height);
      use('sky', view);
      layers.sky.draw();
      put('glow', 'glow', view.beams, view);
      use('tower', view);
      layers.far.draw();
      put('glow', 'glow', view.cars, view);
      use('tower', view);
      layers.near.draw();
      if (view.near) {
        use('pane', view);
        layers.panes.draw();
      }
      let at = use('thread', view);
      layers.threads.draw();
      if (view.near) {
        for (const fat of [[view.wire * 5 + 11, 0.17], [0, 0]]) {
          gl.uniform2f(at.uFat, fat[0], fat[1]);
          view.words.forEach(([from, to], i) => {
            if (to <= from) return;
            gl.uniform2f(at.uStrung, from, to);
            layers.words[i].draw();
          });
        }
      }
      use('bulb', view);
      layers.bulbs.draw();
      put('lamps', 'lamp', view.lamps, view);
      put('glow', 'glow', view.torch, view);
      put('limbs', 'limb', view.limbs, view);
      put('lamps', 'lamp', view.front, view);
    },
  };
}
