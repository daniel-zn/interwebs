// What the staff are made of: fetching their bodies, putting them on bones, and the light on skin, eyes,
// hair and cloth. The bodies themselves are built ahead of time by tools/people.py.
import * as T from '../vendor/three.js';
import { AIR, HAZE } from './glsl.js';
import { TEX } from './gfx.js';

const HOME = new URL('../people/', import.meta.url);

// ---------------------------------------------------------------- out of the box

/** Numbers were stored as differences, one byte-plane at a time, so that they'd squash. */
function run(bytes, at, n, wide, axes, Out) {
  const out = new Out(n * axes), big = Out !== Int8Array && wide === 1 ? Uint8Array : Out;
  const total = n * axes, wrap = new (wide === 2 ? Uint16Array : big === Int8Array ? Int8Array : Uint8Array)(1);
  for (let k = 0; k < axes; k++) {
    wrap[0] = 0;
    for (let i = 0; i < n; i++) {
      const p = at + k * n + i;
      wrap[0] += wide === 2 ? bytes[p] | (bytes[p + total] << 8) : bytes[p];
      out[i * axes + k] = wrap[0];
    }
  }
  return out;
}
const plain = (bytes, at, n) => Uint16Array.from({ length: n }, (_, i) => bytes[at + i] | (bytes[at + n + i] << 8));

function unpack(h, bytes) {
  const g = new T.BufferGeometry(), n = h.n;
  const p = run(bytes, h.p, n, 2, 3, Uint16Array), pos = new Float32Array(n * 3);
  for (let i = 0; i < n * 3; i++) pos[i] = h.lo[i % 3] + p[i] * h.k;
  const u = run(bytes, h.u, n, 2, 2, Uint16Array), uv = new Float32Array(n * 2);
  for (let i = 0; i < n * 2; i++) uv[i] = h.ulo[i % 2] + u[i] * h.uk;
  const pad = (a) => {
    const o = new Int8Array(n * 4);
    for (let i = 0; i < n; i++) o.set(a.subarray(i * 3, i * 3 + 3), i * 4);
    return o;
  };
  g.setAttribute('position', new T.BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.BufferAttribute(uv, 2));
  g.setAttribute('normal', new T.BufferAttribute(pad(run(bytes, h.nn, n, 1, 3, Int8Array)), 4, true));
  g.setAttribute('aBent', new T.BufferAttribute(pad(run(bytes, h.b, n, 1, 3, Int8Array)), 4, true));
  g.setAttribute('aMask', new T.BufferAttribute(run(bytes, h.a, n, 1, 4, Uint8Array), 4, true));
  if (h.c !== undefined) g.setAttribute('aTone', new T.BufferAttribute(run(bytes, h.c, n, 1, 4, Uint8Array), 4, true));
  g.setAttribute('skinIndex', new T.BufferAttribute(run(bytes, h.j, n, 1, 4, Uint8Array), 4));
  g.setAttribute('skinWeight', new T.BufferAttribute(run(bytes, h.w, n, 1, 4, Uint8Array), 4, true));
  const back = plain(bytes, h.i, h.t * 3), idx = new Uint16Array(h.t * 3);
  for (let i = 0, top = -1; i < idx.length; i++) {
    idx[i] = top + 1 - back[i];
    if (idx[i] > top) top = idx[i];
  }
  g.setIndex(new T.BufferAttribute(idx, 1));
  const names = Object.keys(h.m);
  if (names.length) {
    const same = plain(bytes, h.s, n).map((d, i) => i - d);
    const smooth = (P) => {
      const N = new Float32Array(n * 3);
      for (let i = 0; i < idx.length; i += 3) {
        const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
        const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
        const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
        for (const q of [same[idx[i]], same[idx[i + 1]], same[idx[i + 2]]]) {
          N[q * 3] += x;
          N[q * 3 + 1] += y;
          N[q * 3 + 2] += z;
        }
      }
      for (let i = 0; i < n; i++) {
        const q = same[i] * 3, l = i === same[i] ? Math.hypot(N[q], N[q + 1], N[q + 2]) || 1 : 1;
        for (let k = 0; k < 3; k++) N[i * 3 + k] = N[q + k] / l;
      }
      return N;
    };
    const rest = smooth(pos), P = [], N = [];
    for (const name of names) {
      const [m, k, gaps, at] = h.m[name], step = plain(bytes, gaps, m), d = run(bytes, at, m, 1, 3, Int8Array);
      const move = new Float32Array(n * 3);
      for (let i = 0, q = 0; i < m; i++) {
        q += step[i];
        for (let j = 0; j < 3; j++) move[q * 3 + j] = d[i * 3 + j] / 127 * k;
      }
      const nn = smooth(pos.map((v, i) => v + move[i])).map((v, i) => v - rest[i]);
      P.push(new T.BufferAttribute(move, 3));
      N.push(new T.BufferAttribute(nn, 3));
    }
    g.morphAttributes.position = P;
    g.morphAttributes.normal = N;
    g.morphTargetsRelative = true;
    g.userData.shapes = names;
  }
  return g;
}

const kept = new Map();
const once = (name, make) => {
  if (!kept.has(name)) kept.set(name, make());
  return kept.get(name);
};

function picture(name, srgb, small) {
  return once(name, async () => {
    const r = await fetch(new URL(name, HOME));
    if (!r.ok) throw new Error(`${name}: ${r.status}`);
    let bits = await createImageBitmap(await r.blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    if (small) bits = await createImageBitmap(bits, { resizeWidth: bits.width >> 1, resizeHeight: bits.height >> 1, resizeQuality: 'high', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    const t = new T.Texture(bits);
    t.flipY = false;
    t.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace;
    t.anisotropy = 8;
    t.generateMipmaps = true;
    t.minFilter = T.LinearMipmapLinearFilter;
    t.needsUpdate = true;
    return t;
  });
}

/** One of the staff, as `{ head, parts: [{ geometry, material, ... }] }`. */
export async function body(id, tier) {
  const r = await fetch(new URL(`${id}.bin`, HOME));
  if (!r.ok) throw new Error(`${id}: ${r.status}`);
  const bytes = new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
  const size = new DataView(bytes.buffer).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + size))), data = bytes.subarray(4 + size);
  const small = tier === 'low';
  const parts = await Promise.all(head.parts.map(async (h) => {
    const [map, normal] = await Promise.all([h.map ? picture(h.map, true, small) : null, h.normal ? picture(h.normal, false, small).catch(() => null) : null]);
    return { h, geometry: unpack(h, data), material: once(`${h.kind}|${h.map}|${h.normal}|${JSON.stringify(h.set ?? 0)}`, () => surface(h, map, normal, tier)) };
  }));
  return { head, parts };
}

// ---------------------------------------------------------------- light

const chunk = T.ShaderChunk.lights_physical_pars_fragment;
const start = chunk.indexOf('void RE_Direct_Physical'), end = chunk.indexOf('void RE_IndirectDiffuse_Physical');
const between = chunk.slice(start, end), tail = between.indexOf('\n}\n') + 3;
const physical = (direct) => chunk.slice(0, start) + `void RE_Direct_Physical(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  vec3 L = directLight.direction, N = geometryNormal, V = geometryViewDir;
  float raw = dot(N, L), nl = saturate(raw);
  // The lamps throw no shadows of their own, so each point remembers which way was open and how wide.
  float cone = sqrt(1. - min(vMask.x, .98)), open = smoothstep(-.34, .30, dot(normalize(vBent), L) - cone * .92 + .12);
  // The lamps are very orange, and an eye would have got used to that by now.
  vec3 light = directLight.color * mix(open, 1., vMask.x * vMask.x);
  light = mix(light, vec3(dot(light, vec3(.30, .55, .15))) * vec3(1.10, .98, .86), uCalm);
  ${direct}
}
` + between.slice(tail) + chunk.slice(end);

const LIGHTS = {
  // Skin: light goes in, wanders about, and comes out redder a little way round the corner.
  skin: physical(`
    vec3 w = vec3(.36, .15, .08) * (1. + vMask.w * 1.6);
    vec3 soft = saturate((raw + w) / ((1. + w) * (1. + w)));
    soft += vec3(.55, .10, .03) * vMask.w * pow(saturate(dot(V, -L)), 2.) * .5;
    reflectedLight.directDiffuse += light * soft * BRDF_Lambert(material.diffuseContribution);
    PhysicalMaterial wide = material; wide.roughness = min(1., material.roughness * 1.55);
    reflectedLight.directSpecular += light * nl * (BRDF_GGX(L, V, N, material) * .55 + BRDF_GGX(L, V, N, wide) * .55);`),
  // Eyes: a wet ball with a coloured well in it.
  eye: physical(`
    float in_ = saturate(dot(normalize(vWell), L));
    reflectedLight.directDiffuse += light * mix(saturate((raw + .3) / 1.69), in_, vIris) * BRDF_Lambert(material.diffuseContribution);
    reflectedLight.directSpecular += light * nl * BRDF_GGX(L, V, N, material);`),
  // Hair: two bands of shine along the strand, the second in its own colour.
  hair: physical(`
    vec3 T_ = strand_; float tl = dot(T_, L), tv = dot(T_, V);
    float dif = sqrt(max(0., 1. - tl * tl)) * .55 + .45 * saturate((raw + .5) / 1.5);
    reflectedLight.directDiffuse += light * dif * saturate((raw + .9) / 1.9) * BRDF_Lambert(material.diffuseContribution);
    vec3 H = normalize(L + V);
    float a = dot(normalize(T_ + N * (.07 + wob_)), H), b = dot(normalize(T_ - N * (.16 - wob_)), H);
    float sa = pow(max(1. - a * a, 0.), 60.), sb = pow(max(1. - b * b, 0.), 18.);
    reflectedLight.directSpecular += light * smoothstep(-.25, .5, raw) * (vec3(.055) * sa + material.diffuseContribution * .35 * sb) * uShine;`),
  // Cloth: duller than anything else, with a fuzz at the edges.
  cloth: physical(`
    reflectedLight.directDiffuse += light * mix(nl, saturate((raw + .25) / 1.5625), .6) * BRDF_Lambert(material.diffuseContribution);
    float fuzz = pow(1. - saturate(dot(N, V)), 4.);
    reflectedLight.directSpecular += light * nl * (BRDF_GGX(L, V, N, material) * uShine + material.diffuseContribution * fuzz * .25);`),
};

const HEAD = {
  skin: '', cloth: '', mouth: '', fine: '', prop: '',
  eye: 'varying vec3 vEye; varying vec3 vSee; varying vec3 vE0; varying vec3 vE1; varying vec3 vE2; vec3 vWorldEye(vec3 d) { return vE0 * d.x + vE1 * d.y + vE2 * d.z; } vec3 vWell; float vIris; uniform vec3 uTint;',
  hair: 'vec3 strand_; float wob_; uniform vec3 uTint;',
};

const COLOUR = {
  skin: `
    vec3 lum_ = vec3(.3, .55, .15);
    vec4 pore_ = texture2D(uGrunge, vMapUv * 31.) , pore2_ = texture2D(uGrunge, vMapUv.yx * 67. + .3);`,
  hair: `
    float lum0 = dot(diffuseColor.rgb, vec3(.3, .55, .15)) * uGain;
    // The strands that catch the light are the ones that have gone grey.
    float dye_ = smoothstep(-.22, .22, lum0 + (texture2D(uGrunge, vMapUv * 5.).g - .5) * .9 - mix(1.9, .35, uGrey.x)) * step(.001, uGrey.x);
    diffuseColor.rgb = mix(uTint, vec3(uGrey.y) * vec3(1., .97, .92), dye_) * (.10 + .90 * pow(max(lum0, 0.), 1.15));`,
  fine: 'diffuseColor.rgb = uTint;',
  eye: `
    // Look in through the cornea to where the iris is, a couple of millimetres behind it.
    vec3 e_ = vEye * uRelief, n_ = normalize(vec3(e_.xy, e_.z - mix(0., .34, smoothstep(.70, .86, e_.z)))), s_ = normalize(vSee);
    vec3 in_ = refract(-s_, n_, .727);
    vec2 h_ = e_.xy + in_.xy * max(0., (e_.z - .80) / max(-in_.z, .15));
    float r_ = length(h_) / .452;
    vIris = smoothstep(1.03, .95, r_) * smoothstep(.55, .75, e_.z);
    vec2 at_ = h_ / .452; float l0 = max(length(at_), 1e-4);
    float pupil = .30, wide = l0 < pupil ? l0 * .33 / pupil : .33 + (l0 - pupil) * .67 / (1. - pupil);
    vec3 iris = textureLod(map, vec2(.2896, .2905) + at_ / l0 * wide * .1135, 0.).rgb;
    iris = pow(iris, vec3(1.15)) * mix(.95, .22, smoothstep(.70, 1.0, l0)) * mix(.05, 1., smoothstep(pupil * .85, pupil * 1.08, l0));
    float a_ = acos(clamp(e_.z / length(e_), -1., 1.)) / .646;
    vec3 white = textureLod(map, vec2(.2896, .2905) + normalize(e_.xy + 1e-5) * .26 * (1. - exp(-pow(a_, 1.5))), 0.).rgb;
    white = mix(vec3(dot(white, vec3(.33))), white, 1.2) * vec3(1.18, 1.10, 1.04);
    white *= mix(.52, 1., smoothstep(.98, 1.16, length(e_.xy) / .452));
    diffuseColor.rgb = mix(white, iris * uTint, vIris);
    vWell = mat3(viewMatrix) * vWorldEye(normalize(vec3(-h_ * .9, 1.)));`,
  cloth: `
    // Threads, for as long as you're near enough to see any.
    vec2 th_ = vMapUv * 1300.; float far_ = max(fwidth(th_.x), fwidth(th_.y));
    float weave_ = (sin((th_.x + th_.y) * 3.1416) * .6 + sin((th_.x - th_.y * .5) * 6.2832) * .4) * smoothstep(.55, .12, far_);
    vec4 fluff_ = texture2D(uGrunge, vMapUv * 19.);
    diffuseColor.rgb *= 1. + (weave_ * .10 + (fluff_.r - .5) * .10) * uWeave;`,
  prop: `
    vec2 cell_ = vec2(mod(floor(vTone.a * 255. + .5), 4.), 3. - floor(floor(vTone.a * 255. + .5) / 4.));
    vec2 dx_ = dFdx(vMapUv) * .25, dy_ = dFdy(vMapUv) * .25, in_ = (cell_ + clamp(fract(vMapUv), .02, .98)) * .25;
    float t0_ = textureGrad(map, in_, dx_, dy_).g;
    vec3 tone_ = vTone.rgb; tone_ = tone_ * tone_ * (tone_ * .305 + .682) + tone_ * .0125;
    diffuseColor.rgb = tone_ * clamp(t0_ * 4.6, 0., 2.4);`,
  mouth: 'diffuseColor.rgb *= vec3(.80, .75, .68);',
};

const NORMAL = {
  skin: `{
    // Creases are darker than what's round them; pores are too small to have been photographed.
    vec2 px = vec2(1. / 1024., 0.);
    float h0 = dot(texture2D(map, vMapUv).rgb, lum_), hx = dot(texture2D(map, vMapUv + px).rgb, lum_), hy = dot(texture2D(map, vMapUv + px.yx).rgb, lum_);
    vec2 g_ = vec2(hx - h0, hy - h0) / (h0 + .02) * uRelief;
    g_ += (vec2(pore_.r, pore2_.g) - .5) * uPore;
    vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(vMapUv), s1 = dFdy(vMapUv);
    vec3 a_ = cross(q1, normal), b_ = cross(normal, q0);
    vec3 t_ = a_ * s0.x + b_ * s1.x, u_ = a_ * s0.y + b_ * s1.y;
    float k_ = inversesqrt(max(max(dot(t_, t_), dot(u_, u_)), 1e-20));
    normal = normalize(normal - (t_ * g_.x + u_ * g_.y) * k_);
  }`,
  hair: `{
    normal *= faceDirection; // a strand hasn't got a back
    vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(vMapUv), s1 = dFdy(vMapUv);
    vec3 t_ = q0 * s1.x - q1 * s0.x; float l_ = dot(t_, t_);
    strand_ = l_ > 0. ? t_ * inversesqrt(l_) : vec3(0., 1., 0.);
    strand_ = normalize(strand_ - normal * dot(strand_, normal));
    wob_ = (dot(texture2D(map, vMapUv).rgb, vec3(.33)) - .3) * .25;
  }`,
  prop: `{
    vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(vMapUv), s1 = dFdy(vMapUv);
    float hx = dFdx(t0_), hy = dFdy(t0_);
    vec3 r1 = cross(q1, normal), r2 = cross(normal, q0); float det_ = dot(q0, r1);
    normal = normalize(abs(det_) * normal - sign(det_) * (hx * r1 + hy * r2) * .0045 * smoothstep(.9, .2, max(length(s0), length(s1)) * 32.));
  }`,
  eye: '', cloth: '', mouth: '', fine: '',
};

const ROUGH = {
  skin: 'float roughnessFactor = mix(mix(.62, .44, vMask.z), .30, vMask.y) + (pore_.b - .5) * .12;',
  eye: 'float roughnessFactor = .07;', mouth: 'float roughnessFactor = .22;', fine: 'float roughnessFactor = .8;', hair: 'float roughnessFactor = .55;',
  cloth: 'float roughnessFactor = clamp(roughness + (fluff_.b - .5) * .2, .05, 1.);', prop: 'float roughnessFactor = mix(.95, .16, vMask.z);',
};

function surface(h, map, normal, tier) {
  const kind = h.kind, set = { tint: null, rough: 0.9, shine: 1, relief: 0.5, pore: 0.22, metal: 0, gain: 2.2, grey: [0, 0], cut: 0.35, weave: 1, calm: kind === 'skin' || kind === 'eye' ? 0.62 : 0.45, ...h.set };
  const see = kind === 'hair' || kind === 'fine';
  const m = new T.MeshStandardMaterial({
    map, normalMap: normal, roughness: set.rough, metalness: set.metal, side: ['hair', 'fine', 'cloth', 'prop'].includes(kind) ? T.DoubleSide : T.FrontSide,
    alphaTest: kind === 'fine' ? 0.5 : see ? set.cut : 0, alphaToCoverage: see && tier !== 'low',
  });
  if (normal) m.normalScale.set(set.bump ?? 1, set.bump ?? 1);
  const light = LIGHTS[kind] ?? LIGHTS.cloth;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, AIR, {
      uGrunge: { value: TEX.grunge }, uTint: { value: new T.Color(...(set.tint ?? [1, 1, 1])) }, uShine: { value: set.shine }, uRelief: { value: set.relief }, uPore: { value: set.pore },
      uGain: { value: set.gain }, uGrey: { value: new T.Vector4(set.grey[0], set.grey[1], 0, 0.6) }, uWeave: { value: set.weave }, uCalm: { value: set.calm },
    });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 aMask; attribute vec4 aBent; varying vec4 vMask; varying vec3 vBent; varying vec3 vWorld; ${kind === 'prop' ? 'attribute vec4 aTone; varying vec4 vTone;' : ''} ${kind === 'eye' ? 'varying vec3 vEye; varying vec3 vSee; varying vec3 vE0; varying vec3 vE1; varying vec3 vE2; attribute vec3 aEye;' : ''}`)
      .replace('#include <skinnormal_vertex>', `#include <skinnormal_vertex>
        vec3 bent_ = aBent.xyz;
        #ifdef USE_SKINNING
          bent_ = (skinMatrix * vec4(bent_, 0.)).xyz;
        #endif
        vBent = normalMatrix * bent_; vMask = aMask;`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vWorld = (modelMatrix * vec4(transformed, 1.)).xyz; ${kind === 'prop' ? 'vTone = aTone;' : ''} ${kind === 'eye' ? `vEye = aEye;
        #ifdef USE_SKINNING
          mat3 to_ = mat3(modelMatrix) * mat3(skinMatrix);
        #else
          mat3 to_ = mat3(modelMatrix);
        #endif
        vSee = (cameraPosition - vWorld) * to_; vE0 = to_[0]; vE1 = to_[1]; vE2 = to_[2];` : ''}`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        ${HAZE}
        uniform sampler2D uGrunge; uniform float uShine, uRelief, uPore, uGain, uWeave, uCalm; uniform vec4 uGrey; ${kind === 'prop' ? 'varying vec4 vTone;' : ''} ${/uTint/.test(HEAD[kind]) ? '' : 'uniform vec3 uTint;'}
        varying vec4 vMask; varying vec3 vBent; varying vec3 vWorld; ${HEAD[kind]}`)
      .replace('#include <lights_physical_pars_fragment>', light)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${COLOUR[kind]}`)
      .replace('#include <roughnessmap_fragment>', ROUGH[kind])
      .replace('#include <metalnessmap_fragment>', kind === 'prop' ? 'float metalnessFactor = vMask.y;' : 'float metalnessFactor = metalness;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${NORMAL[kind]}`)
      .replace('#include <aomap_fragment>', `
        reflectedLight.indirectDiffuse *= ${kind === 'skin' ? 'pow(vec3(vMask.x), vec3(.72, .92, 1.))' : 'vMask.x'};
        #if NUM_HEMI_LIGHTS > 0
        { // You're usually between them and the wall, and the wall's pale. Without what it throws back, anybody
          // standing in front of a world is only a shape.
          vec3 to_ = normalize(geometryViewDir + .5 * (viewMatrix * vec4(0., 1., 0., 0.)).xyz);
          reflectedLight.indirectDiffuse += getHemisphereLightIrradiance(hemisphereLights[0], to_) * vec3(1., .93, .84) * ${['cloth', 'prop'].includes(kind) ? '.8' : '1.9'} * saturate((dot(normal, to_) + .3) / 1.3) * mix(.45, 1., vMask.x) * BRDF_Lambert(material.diffuseContribution);
        }
        { // Nothing here has a mirror of the room in it, so what's reflected is guessed from the light overhead.
          vec3 r_ = reflect(-geometryViewDir, normal);
          vec3 room_ = getHemisphereLightIrradiance(hemisphereLights[0], r_) * RECIPROCAL_PI;
          ${kind === 'prop' ? 'reflectedLight.indirectSpecular = room_ * material.specularColorBlended * 2.2 * vMask.x; if (vMask.y < .5) {' : '{'}
          float f_ = .04 + .96 * pow(1. - saturate(dot(normal, geometryViewDir)), 5.);
          reflectedLight.indirectSpecular = room_ * mix(f_, .04, material.roughness) * vMask.x * uShine; }
        }
        #endif`)
      .replace('#include <fog_fragment>', 'gl_FragColor.rgb = applyHaze(gl_FragColor.rgb, vWorld);');
  };
  m.customProgramCacheKey = () => `body-${kind}`;
  return m;
}
