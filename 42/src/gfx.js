// The renderer: how much detail to draw, the material nearly everything is made of, the few textures
// (all drawn here, none loaded), and the last pass that turns light into a picture.
import * as T from '../vendor/three.js';
import { AIR, HAZE } from './glsl.js';

export const TIERS = {
  low: { ratio: 1, scale: 0.8, msaa: 0, shadow: 1024, face: 72, bake: 512, grass: 8000, lawn: 21, lights: 2, bloom: 4, dust: 220, far: 1 },
  medium: { ratio: 1.5, scale: 1, msaa: 4, shadow: 1536, face: 104, bake: 1024, grass: 20000, lawn: 29, lights: 4, bloom: 5, dust: 500, far: 1 },
  high: { ratio: 2, scale: 1, msaa: 4, shadow: 2048, face: 144, bake: 1024, grass: 40000, lawn: 38, lights: 5, bloom: 6, dust: 900, far: 1 },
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

/** A normal map from a drawing of heights (light is high). */
function normals(c, strength) {
  const w = c.width, h = c.height, src = c.getContext('2d').getImageData(0, 0, w, h).data;
  const o = canvas(w, h), g = o.getContext('2d'), img = g.createImageData(w, h);
  const at = (x, y) => src[(((y + h) % h) * w + ((x + w) % w)) * 4];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (at(x - 1, y) - at(x + 1, y)) * strength / 255, dy = (at(x, y + 1) - at(x, y - 1)) * strength / 255;
      const l = Math.hypot(dx, dy, 1), i = (y * w + x) * 4;
      img.data[i] = (dx / l * 0.5 + 0.5) * 255;
      img.data[i + 1] = (dy / l * 0.5 + 0.5) * 255;
      img.data[i + 2] = (1 / l * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return texture(o, false);
}

/** Smooth noise that repeats: r, g, b, a are four different patterns. */
function grunge(size = 256) {
  const data = new Uint8Array(size * size * 4);
  for (let ch = 0; ch < 4; ch++) {
    const f = new Float32Array(size * size);
    let amp = 1, total = 0;
    for (let cells = [4, 8, 6, 16][ch]; cells <= 128; cells *= 2) {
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
      amp *= 0.6;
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

/** Draws a colour picture and a height picture side by side with the same strokes. */
function pair(size, draw, strength) {
  const c = canvas(size), h = canvas(size);
  draw(c.getContext('2d'), h.getContext('2d'), size);
  return { map: texture(c), normalMap: normals(h, strength) };
}

const grey = (v) => `rgb(${v | 0},${v | 0},${v | 0})`;

function planks() {
  return pair(1024, (g, h, S) => {
    const r = rng(5), n = 8, w = S / n;
    for (let i = 0; i < n; i++) {
      let y = -r() * 400;
      while (y < S) {
        const len = 340 + r() * 300, base = 118 + r() * 66;
        g.fillStyle = `rgb(${base * 1.05 | 0},${base * 0.86 | 0},${base * 0.66 | 0})`;
        g.fillRect(i * w, y, w, len);
        h.fillStyle = grey(150 + r() * 50);
        h.fillRect(i * w, y, w, len);
        for (let k = 0; k < 46; k++) {
          const x = i * w + r() * w, a = 0.05 + r() * 0.13;
          g.strokeStyle = r() < 0.7 ? `rgba(40,24,12,${a})` : `rgba(255,226,180,${a * 0.6})`;
          h.strokeStyle = `rgba(0,0,0,${a})`;
          for (const q of [g, h]) {
            q.lineWidth = 0.6 + r() * 1.6;
            q.beginPath();
            q.moveTo(x, y);
            q.bezierCurveTo(x + r() * 8 - 4, y + len * 0.3, x + r() * 8 - 4, y + len * 0.6, x + r() * 4 - 2, y + len);
            q.stroke();
          }
        }
        for (const q of [g, h]) {
          q.fillStyle = q === g ? 'rgba(14,10,8,.95)' : '#000';
          q.fillRect(i * w, y + len - 3, w, 5);
          for (const yy of [y + 16, y + len - 20]) for (const xx of [0.2, 0.8]) {
            q.beginPath();
            q.arc((i + xx) * w, yy, 4.5, 0, 7);
            q.fill();
          }
        }
        y += len;
      }
      for (const q of [g, h]) {
        q.fillStyle = q === g ? 'rgba(12,8,6,.95)' : '#000';
        q.fillRect(i * w - 2.5, 0, 5, S);
      }
    }
  }, 2.2);
}

function tiles() {
  return pair(512, (g, h, S) => {
    const r = rng(9), rows = 8, cols = 4, w = S / cols, t = S / rows;
    g.fillStyle = '#6b6353';
    g.fillRect(0, 0, S, S);
    h.fillStyle = '#000';
    h.fillRect(0, 0, S, S);
    for (let j = 0; j < rows; j++) {
      for (let i = -1; i < cols; i++) {
        const x = (i + (j % 2) * 0.5) * w, v = 226 + r() * 24, cracked = r() < 0.05;
        for (const dx of [0, S]) {
          g.fillStyle = grey(cracked ? v * 0.86 : v);
          g.fillRect(x + dx + 2, j * t + 2, w - 4, t - 4);
          const l = h.createLinearGradient(0, j * t, 0, j * t + t);
          l.addColorStop(0, '#777');
          l.addColorStop(0.14, '#e6e6e6');
          l.addColorStop(0.86, '#e6e6e6');
          l.addColorStop(1, '#777');
          h.fillStyle = l;
          h.fillRect(x + dx + 2, j * t + 2, w - 4, t - 4);
        }
      }
    }
  }, 2.4);
}

function plates() {
  return pair(1024, (g, h, S) => {
    const r = rng(21), n = 2, w = S / n;
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const v = 196 + r() * 40;
        g.fillStyle = grey(v);
        g.fillRect(i * w, j * w, w, w);
        h.fillStyle = grey(140 + r() * 30);
        h.fillRect(i * w, j * w, w, w);
      }
    }
    for (let k = 0; k < 260; k++) {
      const x = r() * S, y = r() * S, l = 30 + r() * 220;
      const d = g.createLinearGradient(0, y, 0, y + l);
      d.addColorStop(0, `rgba(70,38,18,${0.05 + r() * 0.13})`);
      d.addColorStop(1, 'rgba(70,38,18,0)');
      g.fillStyle = d;
      g.fillRect(x, y, 2 + r() * 9, l);
    }
    for (let i = 0; i <= n; i++) {
      for (const q of [g, h]) {
        q.fillStyle = q === g ? 'rgba(20,16,14,.8)' : '#000';
        q.fillRect(i * w - 3, 0, 6, S);
        q.fillRect(0, i * w - 3, S, 6);
      }
    }
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 16; k++) {
        for (const [x, y] of [[i * w + 26, (k + 0.5) * S / 16], [(i + 1) * w - 26, (k + 0.5) * S / 16], [(k + 0.5) * S / 16, i * w + 26], [(k + 0.5) * S / 16, (i + 1) * w - 26]]) {
          const d = h.createRadialGradient(x, y, 1, x, y, 10);
          d.addColorStop(0, '#fff');
          d.addColorStop(0.7, '#ccc');
          d.addColorStop(1, 'rgba(120,120,120,0)');
          h.fillStyle = d;
          h.fillRect(x - 10, y - 10, 20, 20);
          g.fillStyle = 'rgba(0,0,0,.12)';
          g.beginPath();
          g.arc(x, y + 2, 9, 0, 7);
          g.fill();
        }
      }
    }
  }, 2.6);
}

function floor() {
  return pair(512, (g, h, S) => {
    const r = rng(33), n = 4, w = S / n;
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const dark = (i + j) % 2, v = dark ? 74 + r() * 12 : 176 + r() * 18;
        g.fillStyle = dark ? `rgb(${v * 0.82 | 0},${v | 0},${v * 0.96 | 0})` : `rgb(${v | 0},${v * 0.95 | 0},${v * 0.84 | 0})`;
        g.fillRect(i * w, j * w, w, w);
        h.fillStyle = grey(190 + r() * 20);
        h.fillRect(i * w, j * w, w, w);
        for (let k = 0; k < 40; k++) {
          g.fillStyle = `rgba(${r() < 0.5 ? '255,250,235' : '20,20,20'},${r() * 0.1})`;
          g.fillRect(i * w + r() * w * 0.8, j * w + r() * w, 6 + r() * 22, 1 + r() * 2);
        }
      }
    }
    for (let i = 0; i <= n; i++) {
      for (const q of [g, h]) {
        q.fillStyle = q === g ? 'rgba(20,18,14,.7)' : '#333';
        q.fillRect(i * w - 1, 0, 2, S);
        q.fillRect(0, i * w - 1, S, 2);
      }
    }
  }, 1);
}

// ---------------------------------------------------------------- the material

export const TEX = {};

/** Give any of three's lit materials our haze, grime, and per-vertex roughness, metalness and glow. */
export function outfit(material, { grime = 1, local = true, head = '', body = '', uniforms = {} } = {}) {
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, AIR, { uGrunge: { value: TEX.grunge } }, uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec3 aMat; varying vec3 vMat; varying vec3 vWorld; varying vec3 vOwn; varying vec3 vOwnN;`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vMat = aMat;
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
        uniform sampler2D uGrunge;
        varying vec3 vMat; varying vec3 vWorld; varying vec3 vOwn; varying vec3 vOwnN;
        vec4 grime_;
        ${head}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          vec3 p_ = ${local ? 'vOwn' : 'vWorld'} * .21, w_ = abs(vOwnN);
          w_ /= w_.x + w_.y + w_.z + 1e-4;
          grime_ = texture2D(uGrunge, p_.zy) * w_.x + texture2D(uGrunge, p_.xz) * w_.y + texture2D(uGrunge, p_.xy) * w_.z;
          diffuseColor.rgb *= mix(1., .74 + .46 * grime_.r, ${grime.toFixed(2)});
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.62, .48, .36), smoothstep(.62, .9, grime_.g) * ${(grime * 0.3).toFixed(2)} * (1. - vMat.z));
        }
        ${body}`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = clamp(roughness * vMat.x + (grime_.b - .5) * .34 * ${grime.toFixed(2)}, .05, 1.);`)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vMat.y;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * vMat.z * uLamps;')
      .replace('#include <fog_fragment>', 'gl_FragColor.rgb = applyHaze(gl_FragColor.rgb, vWorld);');
  };
  material.customProgramCacheKey = () => `outfit${grime}${local}${head}${body}`;
  return material;
}

export const MATS = {};
export function makeMaterials() {
  TEX.grunge = grunge();
  const make = (extra, opts) => outfit(new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, ...extra }), opts);
  const n = (v) => new T.Vector2(v, v);
  MATS.plain = make({});
  MATS.planks = make({ ...planks(), normalScale: n(0.8) }, { grime: 0.8 });
  MATS.tiles = make({ ...tiles(), normalScale: n(0.55) }, { grime: 0.5 });
  MATS.plates = make({ ...plates(), normalScale: n(0.9) });
  MATS.floor = make({ ...floor(), normalScale: n(0.4) }, { grime: 0.7 });
  // Turf, seen from standing height: clumps, bald bits, and last year's.
  MATS.turf = make({}, {
    grime: 0.4, local: false, head: '', body: `{
      vec4 a_ = texture2D(uGrunge, vWorld.xz * .37), b_ = texture2D(uGrunge, vWorld.zx * 1.9 + .3), c_ = texture2D(uGrunge, vWorld.xz * .031);
      float t_ = a_.r * .5 + b_.g * .5;
      diffuseColor.rgb *= mix(.42, 1.22, t_) * mix(.8, 1.15, c_.r);
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.35, 1.02, .55), smoothstep(.55, .85, c_.g) * .7);
    }`,
  });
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
    this.scene = new T.Scene();
    this.camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new T.Mesh(new T.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
    const rt = (opts = {}) => new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter, ...opts });
    this.hdr = rt({ depthBuffer: true, samples: tier.msaa });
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
    this.mOut = pass(`uniform sampler2D map, glow; uniform float exposure, bloom, fade, time, aspect, warm; uniform vec3 tint;
      // A filmic curve with a soft toe that keeps hue, so that lamps stay amber as they brighten.
      vec3 film(vec3 x) {
        vec3 a = x * (x * 2.51 + .03) / (x * (x * 2.43 + .59) + .14);
        float l = max(x.r, max(x.g, x.b)) + 1e-5, k = l * (l * 2.51 + .03) / (l * (l * 2.43 + .59) + .14);
        return clamp(mix(a, x / l * k, .38), 0., 1.);
      }
      float dither(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
      void main() {
        vec3 c = texture(map, uv_).rgb + texture(glow, uv_).rgb * bloom;
        vec2 q = (uv_ - .5) * vec2(min(aspect, 1.8) / 1.5, 1.);
        c *= mix(1., .60, smoothstep(.25, .95, length(q)));
        c = film(c * exposure * tint);
        float l = dot(c, vec3(.2126, .7152, .0722));
        c = mix(vec3(l), c, 1.10);
        c += vec3(-.006, .002, .012) * (1. - l) + vec3(.014, .006, -.012) * l;
        c = mix(vec3(0.), c, fade);
        c = mix(12.92 * c, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c));
        col = vec4(c + (dither(gl_FragCoord.xy + fract(time) * 61.) - .5) / 150., 1.);
      }`, {
      map: { value: null }, glow: { value: null }, exposure: { value: 1 }, bloom: { value: 0.13 }, fade: { value: 0 },
      time: { value: 0 }, aspect: { value: 1 }, warm: { value: 0 }, tint: { value: new T.Color(1, 1, 1) },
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
    this.down.forEach((t, i) => t.setSize(Math.max(1, W >> (i + 1)), Math.max(1, H >> (i + 1))));
    this.up.forEach((t, i) => t.setSize(Math.max(1, W >> (i + 1)), Math.max(1, H >> (i + 1))));
  }

  blit(material, target) {
    this.quad.material = material;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.scene, this.camera);
  }

  render(scene, camera) {
    const { renderer: r, down, up } = this;
    r.setRenderTarget(this.hdr);
    r.render(scene, camera);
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
    const o = this.mOut.uniforms;
    o.map.value = this.hdr.texture;
    o.glow.value = from.texture;
    o.time.value = AIR.uTime.value;
    o.aspect.value = this.W / this.H;
    this.blit(this.mOut, null);
  }
}
