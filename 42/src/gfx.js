// The renderer: how much detail to draw, the material nearly everything is made of, the few textures
// (all drawn here, none loaded), and the last pass that turns light into a picture.
import * as T from '../vendor/three.js';
import { AIR, HAZE } from './glsl.js';
import { RI } from './layout.js';
import { scan, scanSize } from './scans.js';
import { LAYER, LOOK3, SKINS, SKIN_GLSL, makeSkins } from './skins.js';

export const TIERS = {
  low: { name: 'low', ao: 0, ratio: 1, scale: 0.8, msaa: 0, shadow: 1024, face: 72, bake: 512, grass: 8000, lawn: 21, lights: 2, bloom: 4, dust: 220, map: 256, cells: 64, steps: 9 },
  medium: { name: 'medium', ao: 2, ratio: 1.5, scale: 1, msaa: 4, shadow: 1536, face: 104, bake: 1024, grass: 20000, lawn: 29, lights: 4, bloom: 5, dust: 500, map: 512, cells: 96, steps: 15 },
  high: { name: 'high', ao: 3, ratio: 2, scale: 1, msaa: 4, shadow: 2048, face: 144, bake: 1024, grass: 40000, lawn: 38, lights: 5, bloom: 6, dust: 900, map: 768, cells: 144, steps: 20 },
};

export function guessTier(gl) {
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const name = (info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)) || '';
  if (/swiftshader|llvmpipe|software|basic render/i.test(name)) return 'low';
  if (matchMedia('(pointer: coarse)').matches) return /apple|adreno \(tm\) [78]|mali-g7[1-9]|immortalis/i.test(name) ? 'medium' : 'low';
  if (/intel|uhd|iris|mali|adreno|vega \d\b/i.test(name)) return 'medium';
  return 'high';
}

// ---------------------------------------------------------------- textures

const canvas = (w, h = w) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
};
export const rng = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

function texture(c, srgb = true) {
  const t = new T.CanvasTexture(c);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.anisotropy = 8;
  t.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace;
  return t;
}

/** Smooth noise that repeats: r, g, b, a are four different patterns. */
/** The ground from about a yard up. Red is how light it is, green and blue which way it leans, alpha is thatch. */
function soil(size = 512) {
  const r = rng(77), h = new Float32Array(size * size), at = (x, y) => ((y % size + size) % size) * size + ((x % size + size) % size);
  for (let cells = 8, amp = 1; cells <= 256; cells *= 2, amp *= 0.62) {
    const g = Float32Array.from({ length: cells * cells }, () => r() - 0.5), s = cells / size;
    for (let y = 0; y < size; y++) {
      const fy = y * s, j = Math.floor(fy), ty = fy - j, v = ty * ty * (3 - 2 * ty), a = j * cells, b = ((j + 1) % cells) * cells;
      for (let x = 0; x < size; x++) {
        const fx = x * s, i = Math.floor(fx), tx = fx - i, u = tx * tx * (3 - 2 * tx), k = (i + 1) % cells;
        h[y * size + x] += amp * 2.6 * ((g[a + i] * (1 - u) + g[a + k] * u) * (1 - v) + (g[b + i] * (1 - u) + g[b + k] * u) * v);
      }
    }
  }
  // Pebbles, mostly small, each a slightly different colour.
  const tone = new Float32Array(size * size).fill(0.5);
  for (let n = 0; n < 900; n++) {
    const R = 1.6 + r() ** 5 * 15, cx = r() * size, cy = r() * size, a = r() * 3.14, c = Math.cos(a), s = Math.sin(a), q = 0.6 + r() * 0.35, t = 0.35 + r() * 0.45, base = h[at(Math.floor(cx), Math.floor(cy))], m = Math.ceil(R / q) + 1;
    for (let y = -m; y <= m; y++) for (let x = -m; x <= m; x++) {
      const u = (x * c + y * s) / R, v = (y * c - x * s) / (R * q), d = u * u + v * v;
      if (d >= 1) continue;
      const i = at(Math.floor(cx) + x, Math.floor(cy) + y), up = base + Math.sqrt(1 - d) * R * 0.42;
      if (up > h[i]) {
        h[i] = up;
        tone[i] = t;
      }
    }
  }
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const g = cv.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#2a2a2a';
  g.fillRect(0, 0, size, size);
  g.lineCap = 'round';
  for (let i = 0, n = 5200; i < n; i++) {
    const x = r() * size, y = r() * size, a = r() * 6.283, l = 9 + r() * 24, b = (r() - 0.5) * 0.9, v = Math.round(30 + 205 * (i / n) ** 0.8 * (0.65 + r() * 0.35));
    g.strokeStyle = `rgb(${v},${v},${v})`;
    g.lineWidth = 1 + r() * 1.7;
    for (const ox of [0, x < 40 ? size : x > size - 40 ? -size : 0]) for (const oy of [0, y < 40 ? size : y > size - 40 ? -size : 0]) {
      g.beginPath();
      g.moveTo(x + ox, y + oy);
      g.quadraticCurveTo(x + ox + Math.cos(a) * l * 0.5, y + oy + Math.sin(a) * l * 0.5, x + ox + Math.cos(a + b) * l, y + oy + Math.sin(a + b) * l);
      g.stroke();
    }
  }
  const px = g.getImageData(0, 0, size, size).data, data = new Uint8Array(size * size * 4), c255 = (v) => Math.min(255, Math.max(0, v * 255));
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x, dx = h[at(x + 1, y)] - h[at(x - 1, y)], dy = h[at(x, y + 1)] - h[at(x, y - 1)], round = h[at(x + 4, y)] + h[at(x - 4, y)] + h[at(x, y + 4)] + h[at(x, y - 4)];
    data[i * 4] = c255(tone[i] + (h[i] - round / 4) * 0.13);
    data[i * 4 + 1] = c255(0.5 - dx * 0.22);
    data[i * 4 + 2] = c255(0.5 - dy * 0.22);
    data[i * 4 + 3] = px[i * 4];
  }
  const t = new T.DataTexture(data, size, size, T.RGBAFormat);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.magFilter = T.LinearFilter;
  t.minFilter = T.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

function grunge(size = 256, from = [4, 8, 6, 16], fall = 0.6) {
  const data = new Uint8Array(size * size * 4);
  for (let ch = 0; ch < 4; ch++) {
    const f = new Float32Array(size * size);
    let amp = 1, total = 0;
    for (let cells = from[ch]; cells <= 128; cells *= 2) {
      const r = rng(ch * 100 + cells), g = Float32Array.from({ length: cells * cells }, () => r());
      const s = cells / size;
      for (let y = 0; y < size; y++) {
        const fy = y * s, j = Math.floor(fy), ty = fy - j, v = ty * ty * (3 - 2 * ty), j1 = (j + 1) % cells;
        for (let x = 0; x < size; x++) {
          const fx = x * s, i = Math.floor(fx), tx = fx - i, u = tx * tx * (3 - 2 * tx), i1 = (i + 1) % cells;
          f[y * size + x] += amp * ((g[j * cells + i] * (1 - u) + g[j * cells + i1] * u) * (1 - v) + (g[j1 * cells + i] * (1 - u) + g[j1 * cells + i1] * u) * v);
        }
      }
      total += amp;
      amp *= fall;
    }
    for (let i = 0; i < f.length; i++) data[i * 4 + ch] = Math.min(255, Math.max(0, ((f[i] / total - 0.5) * 2.1 + 0.5) * 255));
  }
  const t = new T.DataTexture(data, size, size, T.RGBAFormat);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.magFilter = T.LinearFilter;
  t.minFilter = T.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

// ---------------------------------------------------------------- the material

export const TEX = {};

/** Give any of three's lit materials our haze, a real surface, and per-vertex roughness, metalness and glow. `skin` is a layer
 * laid along the uvs, or nothing for whatever `aMat` says, looked at from three sides. `size` is how big a yard is. */
export function outfit(material, { grime = 1, local = true, head = '', body = '', uniforms = {}, skin = null, size = 1, worn = 1, shine = '' } = {}) {
  const near_ = size === 1, on = skin === null ? '' : `${LAYER[skin]}.`;
  const surface = {
    tiles: `c_ = mix(c_ * skin_.tone, vec3(.60, .55, .47) * skin_.tone, skin_.wear); rough_ = mix(skin_.rough * vMat.x * 4., .9, skin_.wear);`,
    lino: `c_ *= mix(vec3(.47, .43, .35), vec3(.050, .078, .068), skin_.wear) * skin_.tone; rough_ = skin_.rough * vMat.x * 2.5 + smoothstep(.45, .8, grime_.r) * .10;`,
    plates: `c_ *= mix(1., skin_.tone, .8); bare_ = skin_.wear * worn_; c_ = mix(c_, rust_, bare_ * .85); rough_ = vMat.x + (skin_.rough - .55) * .6 + bare_ * .2; metal_ *= 1. - bare_ * .7;`,
    'deck-m': `rough_ = skin_.rough * .92 + smoothstep(.5, .85, grime_.r) * .10 - .04; metal_ = skin_.wear * .7;`,
  }[skin] ?? `
    if (kind_ > 3.5 && kind_ < 6.5) { c_ = pow(c_, vec3(mix(1.30, .92, min(skin_.tone, 1.5) / 1.5))) * mix(1., skin_.tone, .85); rough_ = vMat.x + (skin_.rough - .7) * .7; }
    else if (kind_ > 2.5) { c_ *= mix(1., skin_.tone, kind_ > 6.5 ? .35 : .8); rough_ = max(vMat.x, .55) + (skin_.rough - .8) * .8; }
    else if (kind_ > 1.5) { float t_ = smoothstep(.52, .86, grime_.g) * .55; c_ *= mix(.72, 1., min(skin_.tone, 1.2)) * mix(vec3(1.), vec3(.60, .48, .38), t_); rough_ = vMat.x + (skin_.rough - .36) * .9 + t_ * .28; metal_ *= 1. - t_ * .4; }
    else if (kind_ > .5) {
      float edge_ = ${near_ ? 'smoothstep(16., 44., length(fwidth(vOwnN)) / max(foot_, 1e-5)) * smoothstep(.012, .004, foot_)' : '0.'};
      bare_ = clamp(skin_.wear * worn_ + edge_ * smoothstep(.42, .66, grime_.a * .75 + skin_.tone * .15 + .02), 0., 1.) * ${worn.toFixed(2)};
      c_ *= mix(1., skin_.tone, .8); c_ = mix(c_, mix(rust_, vec3(.30, .29, .28) * skin_.tone, edge_ * .75), bare_ * .85);
      rough_ = vMat.x + (skin_.rough - .5) * .55 + bare_ * .15;
    } else { c_ *= mix(1., skin_.tone, .16); rough_ = vMat.x + (skin_.rough - .5) * .22; }`;
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, AIR, SKINS, { uGrunge: { value: TEX.grunge } }, uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 aMat; varying vec4 vMat; varying vec3 vWorld; varying vec3 vOwn; varying vec3 vOwnN; varying vec2 vLaid;`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vMat = aMat; vLaid = uv;
        vec4 wp_ = vec4(transformed, 1.);
        vOwn = transformed; vOwnN = normal;
        #ifdef USE_INSTANCING
          wp_ = instanceMatrix * wp_;
          vOwn += instanceMatrix[3].xyz;
        #endif
        vWorld = (modelMatrix * wp_).xyz;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        ${HAZE}
        uniform sampler2D uGrunge; uniform mat3 normalMatrix;
        varying vec4 vMat; varying vec3 vWorld; varying vec3 vOwn; varying vec3 vOwnN; varying vec2 vLaid;
        vec4 grime_; float rough_, metal_;
        ${SKIN_GLSL} ${skin === null ? LOOK3(rich) : ''}
        ${head}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          vec3 p_ = ${local ? 'vOwn' : 'vWorld'} * ${(0.21 * size).toFixed(5)}, w_ = abs(vOwnN);
          w_ /= w_.x + w_.y + w_.z + 1e-4;
          grime_ = texture2D(uGrunge, p_.zy) * w_.x + texture2D(uGrunge, p_.xz) * w_.y + texture2D(uGrunge, p_.xy) * w_.z;
          float kind_ = floor(vMat.w + .5), foot_ = length(fwidth(vOwn)), bare_ = 0., worn_ = .10 + .75 * smoothstep(.50, .80, grime_.g);
          ${skin === null ? `look3(vOwn, vOwnN, kind_, ${size.toFixed(5)});` : `{ vec4 a_ = texture(uSkinA, vec3(vLaid, ${on})), b_ = texture(uSkinB, vec3(vLaid, ${on})); skin_ = Skin(a_.r * 2., a_.g, a_.b, b_.z, vec3(b_.xy * 2. - 1., 0.)); }`}
          vec3 c_ = diffuseColor.rgb, rust_ = vec3(.082, .046, .030) * (.35 + .9 * skin_.tone);
          rough_ = vMat.x; metal_ = vMat.y;
          ${surface}
          // Grime in the corners and wherever it's been left, and dust on whatever faces up.
          float g_ = ${grime.toFixed(2)} * (1. - min(vMat.z, 1.)), dust_ = smoothstep(.80, .99, vOwnN.y) * smoothstep(.34, .78, grime_.r) * ${skin === 'lino' || skin === 'deck-m' ? '.10' : '.34'} * g_;
          c_ *= mix(1., (.80 + .30 * grime_.r) * mix(.55, 1., skin_.hollow), g_);
          c_ = mix(c_, vec3(.235, .20, .155), dust_);
          rough_ = clamp(rough_ + dust_ * .5 + (grime_.b - .5) * .16 * g_, .045, 1.); metal_ *= 1. - dust_ * .8;
          diffuseColor.rgb = max(c_, 0.);
        }
        ${body}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(rough_ * roughness, .045, 1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = clamp(metal_, 0., 1.);')
      .replace('#include <normal_fragment_maps>', skin === null ? `normal = normalize(normal + normalize(normalMatrix * skin_.lean + 1e-6) * length(skin_.lean) * ${near_ ? '(vMat.w < .5 ? .14 : 1.)' : '.6'} * faceDirection);` : `{
        vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition), a0 = cross(q1, normal), a1 = cross(normal, q0); vec2 s0 = dFdx(vLaid), s1 = dFdy(vLaid);
        vec3 t_ = a0 * s0.x + a1 * s1.x, b_ = a0 * s0.y + a1 * s1.y; float d_ = max(dot(t_, t_), dot(b_, b_)), k_ = d_ > 0. ? inversesqrt(d_) : 0.;
        normal = normalize(normal + (t_ * skin_.lean.x + b_ * skin_.lean.y) * k_); }`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        reflectedLight.indirectDiffuse *= skin_.hollow; reflectedLight.indirectSpecular *= mix(1., skin_.hollow, .8);`)
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance += diffuseColor.rgb * vMat.z * uLamps; ${shine}`)
      .replace('#include <fog_fragment>', 'gl_FragColor.rgb = applyHaze(gl_FragColor.rgb, vWorld);');
  };
  material.customProgramCacheKey = () => `outfit${grime}${local}${head}${body}${skin}${size}${worn}${rich}`;
  return material;
}

let rich = true;
export const MATS = {};
export const FAR = {}; // the same stuff for the yard, which is lit on its own
export function makeMaterials(tier, renderer) {
  TEX.grunge = grunge();
  TEX.soil = soil();
  TEX.grain = grunge(256, [24, 32, 20, 40], 0.85); // only the fine part, for looking at sideways
  TEX.grunge.anisotropy = TEX.soil.anisotropy = TEX.grain.anisotropy = { low: 4, medium: 8, high: 16 }[tier?.name] ?? 8;
  rich = tier.name !== 'low';
  scanSize(tier);
  makeSkins(renderer, tier);
  const make = (extra, opts) => outfit(new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, ...extra }), opts);
  MATS.plain = make({});
  // Past the few lamps that are real, the pools of light they'd leave on the boards are worked out here.
  MATS.planks = make({ map: scan('deck', { flat: [104, 88, 72], srgb: true }) }, { grime: 0.6, skin: 'deck-m', shine: `if (abs(vWorld.y) < .6) {
    float th_ = atan(vWorld.x, vWorld.z), s_ = ${(1.5 * Math.PI / 180).toFixed(6)}, o_ = ${(-37.6 * Math.PI / 180).toFixed(6)}, r_ = length(vWorld.xz), t0_ = (floor((th_ - o_) / s_ + .5)) * s_ + o_; vec3 e_ = vec3(0.);
    for (int i = -1; i <= 1; i++) { float t_ = t0_ + float(i) * s_; vec3 d_ = vec3(sin(t_) * ${(RI + 1.5).toFixed(1)}, 3.2, cos(t_) * ${(RI + 1.5).toFixed(1)}) - vWorld; float q_ = dot(d_, d_); e_ += vec3(1., .63, .35) * 3.2 * d_.y / (q_ * sqrt(q_)) * exp(-q_ * .012); }
    totalEmissiveRadiance += diffuseColor.rgb * e_ * smoothstep(15., 27., distance(vWorld, cameraPosition)) * uLamps; }` });
  MATS.tiles = make({}, { grime: 0.55, skin: 'tiles' });
  MATS.plates = make({}, { skin: 'plates' });
  MATS.floor = make({}, { grime: 0.7, skin: 'lino' });
  FAR.plain = make({}, { size: 0.03, worn: 0.6 });
  FAR.plates = make({}, { skin: 'plates', size: 0.03 });
  MATS.glass = outfit(new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, transparent: true, opacity: 0.24, depthWrite: false, side: T.DoubleSide }), { grime: 0.2 });
  return MATS;
}

/** A material that shines by itself, seen through the haze. */
export function lit({ vertex = '', fragment, uniforms = {}, ...rest }) {
  return new T.ShaderMaterial({
    glslVersion: T.GLSL3,
    uniforms: { ...AIR, ...uniforms },
    vertexShader: `varying vec2 vUv; varying vec3 vWorld; varying vec3 vN; varying vec3 vOwn; uniform float uTime;
      void main() {
        vUv = uv; vOwn = position;
        vec3 p = position;
        ${vertex}
        vec4 q = vec4(p, 1.); vec3 n_ = normal;
        #ifdef USE_INSTANCING
          q = instanceMatrix * q; n_ = mat3(instanceMatrix) * n_;
        #endif
        vec4 w = modelMatrix * q;
        vWorld = w.xyz; vN = normalize(mat3(modelMatrix) * n_);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `precision highp float; out vec4 col;
      varying vec2 vUv; varying vec3 vWorld; varying vec3 vN; varying vec3 vOwn;
      ${HAZE}
      ${fragment}`,
    ...rest,
  });
}

// ---------------------------------------------------------------- the picture

const QUAD = 'out vec2 uv_; void main() { uv_ = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }';
const pass = (fragment, uniforms) => new T.RawShaderMaterial({
  glslVersion: T.GLSL3, depthTest: false, depthWrite: false, uniforms,
  vertexShader: `in vec3 position; ${QUAD}`,
  fragmentShader: `precision highp float; in vec2 uv_; out vec4 col; ${fragment}`,
});

export class Picture {
  constructor(renderer, tier) {
    this.renderer = renderer;
    this.tier = tier;
    this.scale = tier.scale;
    this.dt = 99; // how long since the last one
    this.scene = new T.Scene();
    this.camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new T.Mesh(new T.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
    const rt = (opts = {}) => new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter, ...opts });
    const depth = tier.ao ? new T.DepthTexture(4, 4, T.UnsignedIntType) : null;
    this.hdr = rt({ depthBuffer: true, samples: tier.msaa, ...(depth ? { depthTexture: depth } : {}) });
    this.shade = [0, 1].map(() => rt({ type: T.UnsignedByteType }));
    this.down = Array.from({ length: tier.bloom }, () => rt());
    this.up = Array.from({ length: tier.bloom - 1 }, () => rt());
    const tap = { map: { value: null }, px: { value: new T.Vector2() } };
    this.mDown = pass(`uniform sampler2D map; uniform vec2 px; uniform float first;
      vec3 s(float x, float y) { vec3 c = texture(map, uv_ + vec2(x, y) * px).rgb; if (first > .5) { c = min(c, 24.); float l = max(c.r, max(c.g, c.b)); c *= smoothstep(.75, 2.1, l); } return c; }
      void main() {
        vec3 c = s(0.,0.) * .125 + (s(-1.,-1.) + s(1.,-1.) + s(-1.,1.) + s(1.,1.)) * .125;
        c += (s(-2.,0.) + s(2.,0.) + s(0.,-2.) + s(0.,2.)) * .0625 + (s(-2.,-2.) + s(2.,-2.) + s(-2.,2.) + s(2.,2.)) * .03125;
        col = vec4(c, 1.);
      }`, { ...tap, first: { value: 0 } });
    this.mUp = pass(`uniform sampler2D map, base; uniform vec2 px;
      void main() {
        vec3 c = vec3(0.);
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) c += texture(map, uv_ + vec2(x, y) * px).rgb * float((2 - abs(x)) * (2 - abs(y)));
        col = vec4(c / 16. * .92 + texture(base, uv_).rgb, 1.);
      }`, { map: { value: null }, base: { value: null }, px: { value: new T.Vector2() } });
    // Light doesn't get into corners. For each dot, look along a few lines across the picture and see how much of the sky is blocked.
    this.mShade = pass(`uniform sampler2D depth; uniform vec4 uCam; uniform vec2 px; uniform float reach, turn;
      float far_(vec2 p) { float d = textureLod(depth, p, 0.).r; return uCam.x * uCam.y / (uCam.y - d * (uCam.y - uCam.x)); }
      vec3 at(vec2 p) { float z = far_(p); return vec3((p * 2. - 1.) * uCam.zw * z, -z); }
      void main() {
        float d0 = textureLod(depth, uv_, 0.).r; if (d0 >= .99999) { col = vec4(1.); return; }
        vec3 p = at(uv_), r = at(uv_ + vec2(px.x, 0.)) - p, l = p - at(uv_ - vec2(px.x, 0.)), u = at(uv_ + vec2(0., px.y)) - p, d = p - at(uv_ - vec2(0., px.y));
        vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d)), v = normalize(-p);
        float far = smoothstep(90., 45., -p.z); if (far <= 0.) { col = vec4(1.); return; }
        vec2 c = gl_FragCoord.xy; float n0 = fract(52.9829189 * fract(dot(c + turn, vec2(.06711056, .00583715)))), n1 = fract(n0 * 17.31 + c.x * .618 + c.y * .381);
        vec2 size = clamp(reach / (-p.z * uCam.zw), vec2(0.), vec2(.42)) * .5; float sum = 0.;
        for (int i = 0; i < ${Math.max(2, tier.ao)}; i++) {
          float a = (float(i) + n0) * 3.14159265 / ${Math.max(2, tier.ao)}., hc[2]; vec2 w = vec2(cos(a), sin(a)); vec3 dir = vec3(w, 0.), o = dir - dot(dir, v) * v, ax = normalize(cross(dir, v)), pn = n - ax * dot(n, ax);
          float ln = length(pn) + 1e-5, cn = clamp(dot(pn, v) / ln, -1., 1.), an = sign(dot(o, pn)) * acos(cn);
          for (int s = 0; s < 2; s++) {
            float h = -1., side = s == 0 ? -1. : 1.;
            for (int j = 0; j < 5; j++) {
              float t = (float(j) + n1) / 5.; vec2 q = uv_ + w * side * size * max(t * t, .012);
              if (q.x < 0. || q.x > 1. || q.y < 0. || q.y > 1.) break;
              vec3 e = at(q) - p; float le = length(e) + 1e-5; h = max(h, mix(-1., dot(e / le, v), clamp(1.35 - le / reach * 1.35, 0., 1.)));
            }
            hc[s] = h;
          }
          float h0 = an + max(-acos(hc[0]) - an, -1.5707963), h1 = an + min(acos(hc[1]) - an, 1.5707963), sn = sin(an);
          sum += ln * (cn + 2. * h0 * sn - cos(2. * h0 - an) + cn + 2. * h1 * sn - cos(2. * h1 - an)) * .25;
        }
        col = vec4(vec3(mix(1., clamp(sum / ${Math.max(2, tier.ao)}., 0., 1.), far)), 1.);
      }`, { depth: { value: depth }, uCam: { value: new T.Vector4() }, px: { value: new T.Vector2() }, reach: { value: 1.1 }, turn: { value: 0 } });
    // Your eyes get used to it: a rough idea of how light the picture is, remembered from one frame to the next.
    this.eyes = [0, 1].map(() => new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, depthBuffer: false, minFilter: T.NearestFilter, magFilter: T.NearestFilter }));
    this.mEyes = pass(`uniform sampler2D map, was; uniform float k; void main() { float s = 0., w = 0.; vec3 t = vec3(0.);
        for (int y = 0; y < 12; y++) for (int x = 0; x < 12; x++) { vec2 q = (vec2(x, y) + .5) / 12.; float c = exp(-dot(q - .5, q - .5) * 3.5); vec3 v = min(textureLod(map, q, 0.).rgb, 6.); s += c * log(dot(v, vec3(.2126, .7152, .0722)) + .004); t += c * v / (dot(v, vec3(.333)) + .02); w += c; }
        vec4 a = vec4(exp(s / w), t / w), b = texelFetch(was, ivec2(0), 0); col = b.r > 0. ? mix(b, a, k) : a; }`, { map: { value: null }, was: { value: null }, k: { value: 1 } });
    // Rub out the grain in that, without rubbing it over an edge.
    this.mRub = pass(`uniform sampler2D map, depth; uniform vec4 uCam; uniform vec2 px;
      float far_(vec2 p) { float d = textureLod(depth, p, 0.).r; return uCam.x * uCam.y / (uCam.y - d * (uCam.y - uCam.x)); }
      void main() { float z = far_(uv_), s = 0., w = 0.;
        for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) { vec2 q = uv_ + vec2(x, y) * px; float k = exp(-abs(far_(q) - z) / (.02 * z + .02)) * (x == -2 || x == 2 ? .6 : 1.) * (y == -2 || y == 2 ? .6 : 1.); s += texture(map, q).r * k; w += k; }
        col = vec4(vec3(s / max(w, 1e-4)), 1.); }`, { map: { value: null }, depth: { value: depth }, uCam: this.mShade.uniforms.uCam, px: { value: new T.Vector2() } });
    // How film sees it: long shoulder, soft toe, and bright colours going pale before they clip. After Troy Sobotka's AgX.
    this.mOut = pass(`uniform sampler2D map, glow, shade, eyes; uniform float used, exposure, bloom, fade, time, aspect, shaded, grain; uniform vec3 tint;
      const mat3 IN = mat3(.842479062253094, .0423282422610123, .0423756549057051, .0784335999999992, .878468636469772, .0784336, .0792237451477643, .0791661274605434, .879142973793104);
      const mat3 OUT = mat3(1.19687900512017, -.0528968517574562, -.0529716355144438, -.0980208811401368, 1.15190312990417, -.0980434501171241, -.0990297440797205, -.0989611768448433, 1.15107367264116);
      vec3 film(vec3 c) {
        c = max(IN * max(c, 0.), 1e-10);
        c = clamp((log2(c) + 12.47393) / 16.5, 0., 1.);
        vec3 a = c * c, b = a * a;
        c = 15.5 * b * a - 40.14 * b * c + 31.96 * b - 6.868 * a * c + .4298 * a + .1191 * c - .00232;
        // A little more bite than it comes with, and a little more colour.
        c = pow(max(c, 0.), vec3(1.16)) * vec3(1.055, 1.05, 1.04);
        float l = dot(c, vec3(.2126, .7152, .0722)); c = l + (c - l) * 1.22;
        return pow(clamp(OUT * c, 0., 1.), vec3(2.2));
      }
      float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      void main() {
        vec3 c = texture(map, uv_).rgb;
        if (shaded > .5) { float l = max(c.r, max(c.g, c.b)), a = texture(shade, uv_).r; a = mix(a, 1., smoothstep(.6, 3., l)); c *= mix(vec3(a), 1. - (1. - a) * (1. - .35 * c / max(l, 1e-4)), .6); }
        c += texture(glow, uv_).rgb * bloom;
        vec2 q = (uv_ - .5) * vec2(min(aspect, 1.8) / 1.5, 1.);
        float v = 1. + dot(q, q) * .55; c /= v * v; // what a wide lens does to its corners
        vec4 seen = texelFetch(eyes, ivec2(0), 0); c *= clamp(pow(.085 / max(seen.r, 1e-3), used), .45, 3.2);
        // White's whatever's lit by the lamp you're under, or near enough.
        c /= pow(max(seen.gba, .05) / max(dot(seen.gba, vec3(.3, .6, .1)), .05), vec3(used * .95));
        c = film(c * exposure * tint);
        float l = dot(c, vec3(.2126, .7152, .0722));
        c = mix(vec3(0.), c, fade);
        c = mix(12.92 * c, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c));
        vec2 g = gl_FragCoord.xy + floor(fract(time * .731) * 977.); float n = hash(g) + hash(g + 71.7) - 1.;
        col = vec4(c + n * (grain * (.35 + .65 * smoothstep(.0, .25, l) * smoothstep(1., .4, l)) * fade + .5 / 255.), 1.);
      }`, {
      map: { value: null }, glow: { value: null }, shade: { value: null }, eyes: { value: null }, used: { value: 0 }, shaded: { value: 0 }, exposure: { value: 1 }, bloom: { value: 0.075 }, fade: { value: 0 },
      time: { value: 0 }, aspect: { value: 1 }, grain: { value: 0.022 }, tint: { value: new T.Color(1, 1, 1) },
    });
  }

  resize(w, h, dpr) {
    const r = Math.min(dpr, this.tier.ratio) * this.scale;
    const W = Math.max(2, Math.round(w * r)), H = Math.max(2, Math.round(h * r));
    if (W === this.W && H === this.H) return;
    this.W = W;
    this.H = H;
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(W, H, false);
    this.hdr.setSize(W, H);
    this.shade.forEach((t) => t.setSize(Math.max(1, W >> 1), Math.max(1, H >> 1)));
    this.down.forEach((t, i) => t.setSize(Math.max(1, W >> (i + 1)), Math.max(1, H >> (i + 1))));
    this.up.forEach((t, i) => t.setSize(Math.max(1, W >> (i + 1)), Math.max(1, H >> (i + 1))));
  }

  blit(material, target) {
    this.quad.material = material;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.scene, this.camera);
  }

  /** `layers` are drawn one over another, each with its own idea of how far away far is. */
  render(layers) {
    const { renderer: r, down, up } = this, auto = r.autoClear;
    r.setRenderTarget(this.hdr);
    r.autoClear = false;
    r.clear();
    layers.forEach(({ scene, camera, before }, i) => {
      if (i) r.clearDepth();
      before?.();
      r.render(scene, camera);
    });
    r.autoClear = auto;
    let from = this.hdr;
    down.forEach((t, i) => {
      this.mDown.uniforms.map.value = from.texture;
      this.mDown.uniforms.px.value.set(1 / from.width, 1 / from.height);
      this.mDown.uniforms.first.value = i ? 0 : 1;
      this.blit(this.mDown, t);
      from = t;
    });
    for (let i = up.length - 1; i >= 0; i--) {
      this.mUp.uniforms.map.value = from.texture;
      this.mUp.uniforms.base.value = down[i].texture;
      this.mUp.uniforms.px.value.set(1 / from.width, 1 / from.height);
      this.blit(this.mUp, up[i]);
      from = up[i];
    }
    const o = this.mOut.uniforms, last = layers[layers.length - 1];
    o.shaded.value = this.tier.ao && last.shade !== false && !this.flat ? 1 : 0;
    if (o.shaded.value) {
      const c = last.camera, t = Math.tan(c.fov * Math.PI / 360) / c.zoom, [a, b] = this.shade, px = [1 / a.width, 1 / a.height];
      this.mShade.uniforms.uCam.value.set(c.near, c.far, t * c.aspect, t);
      this.mShade.uniforms.px.value.set(...px);
      this.mRub.uniforms.px.value.set(...px);
      this.mRub.uniforms.map.value = a.texture;
      this.blit(this.mShade, a);
      this.blit(this.mRub, b);
      o.shade.value = b.texture;
    }
    this.mEyes.uniforms.map.value = this.hdr.texture;
    this.mEyes.uniforms.was.value = this.eyes[1].texture;
    this.mEyes.uniforms.k.value = 1 - Math.exp(-this.dt * 1.5);
    this.blit(this.mEyes, this.eyes[0]);
    this.eyes.reverse();
    o.eyes.value = this.eyes[1].texture;
    o.map.value = this.hdr.texture;
    o.glow.value = from.texture;
    o.time.value = AIR.uTime.value;
    o.aspect.value = this.W / this.H;
    this.blit(this.mOut, null);
  }
}
