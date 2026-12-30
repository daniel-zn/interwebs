// A world, at every stage of being built. Its shape is worked out once into cube maps (height and
// slope; plates, damp and cloud), and everything after that is a dial: plates on, middle lit,
// mountains wound up, sea let in, air pumped, green spreading from wherever the shells landed.
import * as T from '../vendor/three.js';
import { AIR, HAZE, NOISE } from './glsl.js';
import { TEX } from './gfx.js';
import { AMP, FLAT, PY, R } from './layout.js';
import { DYES, SHELLS, SHOTS } from './state.js';

const FACES = `vec3 dir(int f, vec2 q) {
  if (f == 0) return vec3(1., -q.y, -q.x);
  if (f == 1) return vec3(-1., -q.y, q.x);
  if (f == 2) return vec3(q.x, 1., q.y);
  if (f == 3) return vec3(q.x, -1., -q.y);
  if (f == 4) return vec3(q.x, -q.y, 1.);
  return vec3(-q.x, -q.y, -1.);
}`;

const SHAPE = /* glsl */`
uniform vec3 uSeedO; uniform vec4 uStyle; uniform float uPole;
float shape(vec3 d) {
  vec3 p = d * 1.55 + uSeedO;
  vec3 w = vec3(gn(p * 1.1 + 3.1), gn(p * 1.1 + 17.7), gn(p * 1.1 + 41.3));
  float c = fbm(p * .95 + w * .85, 5) + .05;
  float land = smoothstep(-.20, .30, c);
  float m = ridge(p * uStyle.y + w * .7, 6);
  float mask = smoothstep(-.02, .30, c + .28 * gn(p * 1.9 + 9.));
  float h = .13 + land * .40 + mask * m * uStyle.x + fbm(p * 7., 4) * uStyle.z;
  // Argumentative ground goes up in steps and then changes its mind.
  float st = 13., q = h * st, t = (floor(q) + smoothstep(.55, 1., fract(q))) / st;
  h = mix(h, t, uStyle.w * mask);
  // The top is kept level, so that there is somewhere to stand.
  h = mix(h, ${FLAT.toFixed(3)}, uPole * smoothstep(.885, .945, d.y));
  return clamp(h, 0., 1.);
}`;

/** How far each pattern goes, up and down. */
const TALL = [0.62, 1.15, 1.95];
const STYLES = [[0.26, 1.9, 0.10, 0], [0.56, 2.6, 0.17, 0], [0.70, 4.3, 0.15, 0.85]];

export class Baker {
  constructor(renderer, size) {
    this.renderer = renderer;
    this.size = size;
    this.scene = new T.Scene();
    this.cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new T.Mesh(new T.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
    const make = (body) => new T.RawShaderMaterial({
      glslVersion: T.GLSL3, depthTest: false, depthWrite: false,
      uniforms: { face: { value: 0 }, uSeedO: { value: new T.Vector3() }, uStyle: { value: new T.Vector4() }, uPole: { value: 1 } },
      vertexShader: 'in vec3 position; out vec2 q; void main() { q = position.xy; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `precision highp float; precision highp int; in vec2 q; out vec4 col; uniform int face; ${NOISE} ${FACES} ${SHAPE} void main() { vec3 d = normalize(dir(face, q)); ${body} }`,
    });
    this.land = make(`
      vec3 a = normalize(abs(d.y) < .9 ? cross(d, vec3(0., 1., 0.)) : cross(d, vec3(1., 0., 0.))), b = cross(d, a);
      float e = .0024, h = shape(d);
      float ga = (shape(normalize(d + a * e)) - h) / e, gb = (shape(normalize(d + b * e)) - h) / e;
      col = vec4(h, a * ga + b * gb);`);
    this.skin = make(`
      float damp = fbm(d * 3.1 + uSeedO.yxz, 5) * 1.1 + .5;
      vec3 s = d * vec3(1., 2.1, 1.) * 1.7 + uSeedO;
      vec3 k = vec3(fbm(s + 2., 4), fbm(s + 8., 4), fbm(s + 13., 4));
      float cloud = fbm(s * 1.35 + k * 1.9, 7) * 1.25 + .5;
      col = vec4(k.x, k.y, damp, cloud);`);
  }

  cube(size = this.size) {
    return new T.WebGLCubeRenderTarget(size, {
      type: T.HalfFloatType, format: T.RGBAFormat, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, depthBuffer: false,
    });
  }

  bake(target, kind, seed, style = 1, pole = 1) {
    const m = this[kind], was = this.renderer.getRenderTarget();
    m.uniforms.uSeedO.value.set((seed * 0.731) % 97, (seed * 1.377) % 89, (seed * 2.113) % 83);
    m.uniforms.uStyle.value.set(...STYLES[style]);
    m.uniforms.uPole.value = pole;
    this.quad.material = m;
    for (let f = 0; f < 6; f++) {
      m.uniforms.face.value = f;
      m.uniformsNeedUpdate = true;
      this.renderer.setRenderTarget(target, f);
      this.renderer.render(this.scene, this.cam);
    }
    this.renderer.setRenderTarget(was);
  }
}

/** A ball made of six bent squares, so that no part of it is finer than another. */
export function cubeBall(n) {
  const pos = [], idx = [], v = new T.Vector3();
  for (let f = 0; f < 6; f++) {
    const base = pos.length / 3;
    for (let j = 0; j <= n; j++) {
      for (let i = 0; i <= n; i++) {
        const a = Math.tan((i / n - 0.5) * Math.PI / 2), b = Math.tan((j / n - 0.5) * Math.PI / 2);
        v.set(...[[1, b, -a], [-1, b, a], [a, 1, -b], [a, -1, b], [a, b, 1], [-a, b, -1]][f]).normalize();
        pos.push(v.x, v.y, v.z);
      }
    }
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const p = base + j * (n + 1) + i;
        idx.push(p, p + 1, p + n + 2, p, p + n + 2, p + n + 1);
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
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

const SURFACE = /* glsl */`
uniform samplerCube uLand, uSkin; uniform sampler2D uGrunge, uChalk;
uniform float uTall, uPlates, uHeat, uRaise, uRock, uSea, uWet, uAirAmt, uCloud, uSnow, uRad;
uniform vec3 uFrom, uDeep, uShallow, uSkyCol;
uniform vec4 uSown[${SHOTS + 2}]; uniform vec3 uSownA[${SHOTS + 2}], uSownB[${SHOTS + 2}];
uniform mat3 uTurn, uCloudTurn;
uniform vec3 uKeyDir, uKey, uFill, uSunDir, uSun;
`;

export const LIGHT = {
  uKeyDir: { value: new T.Vector3(0.42, 0.66, 0.62).normalize() },
  uKey: { value: new T.Color(3.1, 2.75, 2.25) },
  uFill: { value: new T.Color(0.16, 0.24, 0.33) },
  uSunDir: { value: new T.Vector3(0.86, 0.30, 0.18).normalize() },
  uSun: { value: new T.Color(0, 0, 0) },
};

export class Planet {
  constructor(baker, { seed = 1, face = 96, radius = R, bake = baker.size, style = 1, pole = 1 } = {}) {
    this.baker = baker;
    this.group = new T.Group();
    this.radius = radius;
    this.seed = seed;
    this.landMap = baker.cube(bake);
    this.skinMap = baker.cube(Math.min(bake, 512));
    this.pole = pole;
    baker.bake(this.landMap, 'land', seed, style, pole);
    baker.bake(this.skinMap, 'skin', seed, style, pole);
    const none = Array.from({ length: SHOTS + 2 }, () => new T.Vector4(0, 1, 0, 0));
    this.u = {
      uLand: { value: this.landMap.texture }, uSkin: { value: this.skinMap.texture }, uGrunge: { value: TEX.grunge }, uChalk: { value: (TEX.chalk ??= chalk()) },
      uPlates: { value: 0.72 }, uHeat: { value: 0 }, uRaise: { value: 0 }, uRock: { value: 0 }, uSea: { value: 0 }, uWet: { value: 0 }, uAirAmt: { value: 0 },
      uCloud: { value: 0 }, uSnow: { value: 0 }, uRad: { value: radius }, uFrom: { value: new T.Vector3(0, 0, 1) },
      uDeep: { value: new T.Vector3(...DYES[0].deep) }, uShallow: { value: new T.Vector3(...DYES[0].shallow) }, uSkyCol: { value: new T.Color(0.22, 0.48, 0.95) },
      uSown: { value: none }, uSownA: { value: none.map(() => new T.Vector3()) }, uSownB: { value: none.map(() => new T.Vector3()) },
      uTurn: { value: new T.Matrix3() }, uCloudTurn: { value: new T.Matrix3() }, uSquare: { value: 0 }, uTall: { value: TALL[style] }, uPlateO: { value: new T.Vector3((seed * 1.37) % 61, (seed * 0.73) % 53, (seed * 2.11) % 47) },
      ...LIGHT,
    };
    this.turn = 0;
    this.drift = 0;
    const uniforms = { ...AIR, ...this.u };
    this.ball = new T.Mesh(cubeBall(face), new T.ShaderMaterial({
      glslVersion: T.GLSL3, uniforms,
      vertexShader: `${SURFACE} uniform float uSquare; varying vec3 vD; varying vec3 vWorld;
        void main() {
          vec3 d = position; vD = d;
          float h = textureLod(uLand, d, 0.).r;
          float up = ((max(h, uSea * uWet) - ${FLAT.toFixed(3)}) * uTall + ${(FLAT - 0.5).toFixed(3)}) * ${(2 * AMP).toFixed(1)} * uRaise * uRad / ${R.toFixed(1)};
          float sq = 1. / max(abs(d.x), max(abs(d.y), abs(d.z)));
          vec4 w = modelMatrix * vec4(d * (uRad * mix(1., sq * .84, uSquare) + up), 1.);
          vWorld = w.xyz;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: `precision highp float; precision highp int; precision highp samplerCube; out vec4 col; varying vec3 vD; varying vec3 vWorld;
        uniform vec3 uPlateO; ${NOISE} ${SURFACE} ${HAZE}
        // Two copies at odds with each other, so that the repeat never lines up.
        vec4 rough(vec3 d, float k) {
          vec3 p = d * k, q = p.yzx * .731 + p * .317 + 3.7, w = pow(abs(d), vec3(4.)); w /= w.x + w.y + w.z;
          vec4 a = texture(uGrunge, p.zy) * w.x + texture(uGrunge, p.xz) * w.y + texture(uGrunge, p.xy) * w.z;
          vec4 b = texture(uGrunge, q.zy) * w.x + texture(uGrunge, q.xz) * w.y + texture(uGrunge, q.xy) * w.z;
          return clamp((a + b.gbar - 1.) * .74 + .5, 0., 1.);
        }
        void main() {
          vec3 d = normalize(vD), n0 = normalize(uTurn * d), v = normalize(cameraPosition - vWorld);
          vec4 L = texture(uLand, d), S = texture(uSkin, d);
          float dist = length(cameraPosition - vWorld);
          vec4 g1 = rough(d, uRad * .045), g2 = rough(d, uRad * .31);
          float near = exp(-dist / 260.);
          vec4 g3 = rough(d, uRad * 1.7);
          g2 = mix(g2, g3, near * .5);
          float h = L.r, slope = ${(2 * AMP / R * 2.6).toFixed(5)} * uRaise * uTall;
          vec3 bump = (vec3(g2.r, g2.g, g2.b) - .5) * .55 + (vec3(g1.b, g1.r, g1.g) - .5) * .5;
          bump -= d * dot(bump, d);

          // --- the plates, bolted on over the works
          vec2 pl = uRock < 1. ? plates(d * 4.6 + uPlateO + (vec3(g1.r, g1.g, g1.b) - .5) * .02) : vec2(1., 0.);
          float seam = pl.x, on = step(pl.y, uPlates);
          float flange = smoothstep(.085, .06, seam), join = smoothstep(.022, .008, seam);
          float tone = fract(pl.y * 13.7);
          vec3 primer = mix(vec3(.25, .058, .030), vec3(.32, .10, .045), g1.r) * (.75 + .5 * tone);
          primer = mix(primer, vec3(.17, .19, .20), step(.80, tone));
          primer = mix(primer, vec3(.42, .27, .05), step(.955, tone));
          primer *= .62 + .7 * g2.g;
          primer *= mix(1., .6, flange);
          vec2 e = vec2(atan(d.x, d.z) / 6.2831853 + .5, asin(clamp(d.y, -1., 1.)) / 3.1415927 + .5);
          vec2 fw = vec2(fwidth(e.y));
          float ch = textureGrad(uChalk, e, vec2(fw.x * .5, 0.), vec2(0., fw.y)).r * smoothstep(.95, .8, abs(d.y));
          primer = mix(primer, vec3(.72, .70, .64), ch * (.55 + .45 * g2.r));
          vec3 inside = vec3(.012, .012, .014);
          float vein = smoothstep(.45, .8, g1.g) * .6 + g2.b * .6;
          vec3 fire = mix(vec3(2.6, .34, .03), vec3(7., 2.3, .5), smoothstep(.55, 1.1, vein)) * (.35 + vein);
          vec3 glow = fire * uHeat * (1. - on) + vec3(3.2, .62, .08) * uHeat * join * on;
          vec3 base = mix(inside, primer, on);
          vec3 nrm = d + bump * .12 * on;
          float rgh = .55, met = .35 * on;

          // --- bare rock follows the press round
          float a = acos(clamp(dot(d, uFrom), -1., 1.));
          float front = uRock * 3.7 - a + (g1.r - .5) * .35;
          float rock = smoothstep(0., .16, front);
          float steep = length(L.yzw) * slope;
          vec3 stone = mix(vec3(.16, .115, .082), vec3(.33, .27, .205), g1.r);
          stone = mix(stone, vec3(.115, .10, .095), smoothstep(.10, .55, steep));
          stone *= .70 + .65 * g2.g;
          stone = mix(stone, stone * vec3(1.22, .86, .66), smoothstep(.35, .75, S.b) * .6);
          stone = mix(stone, vec3(.36, .33, .30) * (.7 + .5 * g2.r), smoothstep(.72, .95, h) * .6);
          vec3 nr = normalize(d - L.yzw * slope + bump * (.35 + .4 * steep));
          glow += vec3(3.4, .8, .13) * uHeat * exp(-abs(front - .02) * 16.) * step(.001, uRock) * step(uRock, .999);
          glow *= 1. - rock * smoothstep(.0, .5, front);

          // --- sea level, and what's just above it
          float lvl = uSea * uWet, dh = h + (g2.r - .5) * .012 - lvl;
          float wetOn = step(.0005, uWet * uSea);
          vec3 sand = vec3(.42, .34, .22) * (.75 + .4 * g2.r);
          stone = mix(stone, sand, wetOn * smoothstep(.030, .010, dh) * smoothstep(.5, .15, steep));

          // --- whatever's been sown
          float gr = 0.; vec3 gc = vec3(0.);
          float fits = smoothstep(1.05, .30, steep) * smoothstep(.94, .74, h) * smoothstep(.012, .034, dh);
          for (int i = 0; i < ${SHOTS + 2}; i++) {
            float r = uSown[i].w;
            if (r <= 0.) continue;
            float q = acos(clamp(dot(d, uSown[i].xyz), -1., 1.)) + (S.b - .5) * .55 + (g1.g - .5) * .16 + (g2.b - .5) * .05;
            float k = smoothstep(r, r * .72, q) * fits;
            vec3 c = mix(uSownA[i], uSownB[i], clamp(g2.r * .75 + (g1.b - .3) * .6, 0., 1.));
            gc = mix(gc, c, k > gr ? k / (k + gr * .5 + 1e-4) : .3 * k); gr = max(gr, k);
          }
          stone = mix(stone, gc * (.6 + .7 * g2.g), gr * (.80 + .2 * g1.r));

          // --- snow, on whatever is high enough or far enough round the bottom
          float cold = smoothstep(.80, .90, h + (g1.r - .5) * .10) + smoothstep(-.80, -.93, d.y + (g1.g - .5) * .12);
          stone = mix(stone, vec3(.78, .84, .90), clamp(cold, 0., 1.) * uSnow * smoothstep(1.2, .4, steep));

          base = mix(base, stone, rock); nrm = normalize(mix(nrm, nr, rock)); rgh = mix(rgh, .92, rock); met *= 1. - rock;

          // --- water
          float t = uTime;
          vec4 w1 = rough(d + vec3(t * .00035, 0., t * .0002), uRad * .16), w2 = rough(d - vec3(0., t * .0003, t * .00025), uRad * .43);
          float water = wetOn * smoothstep(.002, -.002, dh) * rock;
          float deep = clamp(-dh * 7., 0., 1.);
          vec3 sea = mix(uShallow, uDeep, 1. - pow(1. - deep, 2.2));
          float surf = smoothstep(.5, .85, sin(dh * 420. + t * .9 + g1.r * 9.) * .5 + .5) * smoothstep(-.040, -.004, dh) * smoothstep(.35, .65, g2.r);
          sea = mix(sea, vec3(.80, .86, .86), surf * .6);
          vec3 nw = normalize(d + (vec3(w1.r, w2.g, w1.b) - .5) * mix(.03, .10, near) );
          base = mix(base, sea, water); nrm = normalize(mix(nrm, nw, water)); rgh = mix(rgh, .22, water); met *= 1. - water;

          // --- light
          vec3 n = normalize(uTurn * nrm);
          float cl = texture(uSkin, uCloudTurn * (n0 + uKeyDir * .05)).a;
          float shade = 1. - .62 * smoothstep(1.02 - uCloud * .72, 1.30 - uCloud * .72, cl) * uAirAmt;
          vec3 light = vec3(0.), spec = vec3(0.);
          float shin = exp2(9.5 - 8.5 * rgh);
          for (int i = 0; i < 2; i++) {
            vec3 l = i == 0 ? uKeyDir : uSunDir, c = i == 0 ? uKey : uSun;
            float wrap = smoothstep(-.10, .30, dot(n0, l));
            float nl = max(dot(n, l), 0.) * wrap * (i == 0 ? mix(1., shade, .9) : shade);
            light += c * nl;
            vec3 hv = normalize(l + v);
            spec += c * pow(max(dot(n, hv), 0.), shin) * (shin + 8.) * .03 * nl * (i == 0 ? 1. - water * .93 : 1.);
          }
          float up = n.y * .5 + .5;
          vec3 fill = uFill * mix(vec3(1.25, .85, .55), vec3(.85, 1., 1.15), up) * (.55 + .45 * g1.b);
          float fr = pow(1. - max(dot(n, v), 0.), 5.);
          vec3 f0 = mix(vec3(.035), base, met);
          vec3 c = base * (light * .318 + fill) * (1. - met * .6);
          c += spec * mix(f0, vec3(1.), fr * .6) * (1. - rgh * .72);
          c += hazeColor(reflect(-v, n)) * mix(f0, vec3(1.), fr) * mix(.25, 1.1, water) * (1. - rgh);
          // The yard's roof lights, row after row of them, in the sea.
          if (water > 0. && dot(uKey, vec3(1.)) > .01) {
            vec3 rr = reflect(-v, normalize(uTurn * normalize(d + (vec3(w1.r, w2.g, w1.b) - .5) * .13 + (vec3(w2.b, w1.g, w2.r) - .5) * .05)));
            float k = (640. - vWorld.y) / max(rr.y, .06); vec2 at = abs(fract((vWorld.xz + rr.xz * k) / vec2(150., 64.)) - .5);
            float lamp = smoothstep(.17, .10, at.x) * smoothstep(.40, .30, at.y) * smoothstep(.06, .3, rr.y) * exp(-k * .0009);
            c += uKey * vec3(1., .84, .6) * lamp * (.10 + fr) * water * (.5 + g2.r);
          }
          c += glow * uLamps;

          // --- air, thicker towards the edge
          float rim = pow(1. - max(dot(n0, v), 0.), 2.6);
          float day = max(dot(n0, uKeyDir) * .75 + .35, 0.) * dot(uKey, vec3(.12)) + max(dot(n0, uSunDir) * .8 + .22, 0.) * dot(uSun, vec3(.13));
          c = mix(c, uSkyCol * day, clamp(uAirAmt * (.10 + .80 * rim), 0., .92));
          col = vec4(applyHaze(c, vWorld), 1.);
        }`,
    }));
    this.ball.frustumCulled = false;
    this.group.add(this.ball);

    this.shell = new T.Mesh(cubeBall(Math.min(48, face)), new T.ShaderMaterial({
      glslVersion: T.GLSL3, uniforms, transparent: true, depthWrite: false, side: T.DoubleSide,
      vertexShader: `uniform float uRad; varying vec3 vD; varying vec3 vWorld; void main() { vD = position; vec4 w = modelMatrix * vec4(position * uRad * 1.075, 1.); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `precision highp float; precision highp samplerCube; out vec4 col; varying vec3 vD; varying vec3 vWorld; ${SURFACE} ${HAZE}
        float amount(vec3 d) {
          vec3 q = uCloudTurn * d, w = pow(abs(q), vec3(4.)), p = q * 9.; w /= w.x + w.y + w.z;
          float f = (texture(uGrunge, p.zy) * w.x + texture(uGrunge, p.xz) * w.y + texture(uGrunge, p.xy) * w.z).r;
          p *= 4.7;
          float f2 = (texture(uGrunge, p.zy) * w.x + texture(uGrunge, p.xz) * w.y + texture(uGrunge, p.xy) * w.z).g;
          return texture(uSkin, q).a + (f - .5) * .20 + (f2 - .5) * .10;
        }
        void main() {
          vec3 d = normalize(vD), v = normalize(cameraPosition - vWorld);
          float lo = 1.04 - uCloud * .72, a = smoothstep(lo, lo + .26, amount(d));
          float b = smoothstep(lo, lo + .26, amount(normalize(d + uKeyDir * .022)));
          float facing = abs(dot(d, v));
          float day = max(dot(d, uKeyDir) * .7 + .35, 0.), sun = smoothstep(-.12, .6, dot(d, uSunDir));
          vec3 c = (uKey * day * (1. - .55 * b) + uSun * sun) * .30 + uFill * .9;
          float thin = smoothstep(14., 60., length(cameraPosition - vWorld));
          col = vec4(applyHaze(c, vWorld), a * uAirAmt * smoothstep(.0, .22, facing) * .94 * mix(.45, 1., thin));
        }`,
    }));
    this.shell.renderOrder = 2;
    this.shell.visible = false;
    this.group.add(this.shell);

    this.halo = new T.Mesh(cubeBall(24), new T.ShaderMaterial({
      glslVersion: T.GLSL3, uniforms, transparent: true, depthWrite: false, side: T.BackSide, blending: T.AdditiveBlending,
      vertexShader: `uniform float uRad; varying vec3 vWorld; varying vec3 vMid; void main() { vec4 w = modelMatrix * vec4(position * uRad * 1.32, 1.); vMid = modelMatrix[3].xyz; vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `precision highp float; out vec4 col; varying vec3 vWorld; varying vec3 vMid; ${SURFACE.replace('samplerCube uLand', 'highp samplerCube uLand')} ${HAZE}
        void main() {
          vec3 v = normalize(vWorld - cameraPosition), m = vMid - cameraPosition;
          float along = dot(m, v); vec3 p = cameraPosition + v * along - vMid; float s = length(vWorld - vMid) / (uRad * 1.32), b = length(p) / (uRad * s) - 1.;
          float f = exp(-max(b, 0.) * 22.) * smoothstep(.31, .16, b);
          vec3 n = normalize(p);
          float day = max(dot(n, uKeyDir) * .7 + .45, 0.) * dot(uKey, vec3(.10)) + max(dot(n, uSunDir) * .8 + .3, 0.) * dot(uSun, vec3(.16));
          vec3 c = mix(uSkyCol, vec3(.75, .85, 1.), exp(-max(b, 0.) * 60.) * .35) * f * day * uAirAmt;
          float outside = smoothstep(1.0, 1.25, length(m) / (uRad * s));
          col = vec4(c * outside * exp(-min(length(vWorld - cameraPosition), 1500.) * uHzD), 1.);
        }`,
    }));
    this.halo.renderOrder = 1;
    this.halo.visible = false;
    this.group.add(this.halo);
  }

  /** Put the pattern for the mountains in. Only worth doing while they're still flat. */
  setStyle(style) {
    this.u.uTall.value = TALL[style];
    this.baker.bake(this.landMap, 'land', this.seed, style, this.pole);
  }

  setDye(i) {
    this.u.uDeep.value.set(...DYES[i].deep);
    this.u.uShallow.value.set(...DYES[i].shallow);
  }

  /** Something starts growing around `dir` (in the world's own turning frame). */
  sow(i, dir, shell, size) {
    this.u.uSown.value[i].set(dir.x, dir.y, dir.z, size);
    this.u.uSownA.value[i].set(...SHELLS[shell].a);
    this.u.uSownB.value[i].set(...SHELLS[shell].b);
  }

  /** A direction in the yard, as the world sees it. */
  own(v) {
    return v.clone().applyAxisAngle(new T.Vector3(0, 1, 0), -this.turn);
  }

  update(dt, spin) {
    this.turn += dt * spin;
    this.drift += dt * (spin + 0.004);
    this.ball.rotation.y = this.turn;
    const m = new T.Matrix4();
    this.u.uTurn.value.setFromMatrix4(m.makeRotationY(this.turn));
    this.u.uCloudTurn.value.setFromMatrix4(m.makeRotationY(-this.drift));
    this.shell.visible = this.u.uAirAmt.value > 0.01 && this.u.uCloud.value > 0.01;
    this.halo.visible = this.u.uAirAmt.value > 0.01;
  }
}

/** Sea level as the shape counts it, from the 0..1 on the wheel. */
export const seaLevel = (wheel) => 0.16 + wheel * 0.42;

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

export const MIDDLE = new T.Vector3(0, PY, 0);
