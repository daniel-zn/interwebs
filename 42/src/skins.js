// What things are made of. Eight surfaces cut from photographs (tools/surfaces.py), stacked in two texture
// arrays so that one material can be all of them: how light, how worn, how rough; and which way it leans.
import * as T from '../vendor/three.js';
import { scan } from './scans.js';

const NAMES = ['paint', 'steel', 'concrete', 'wood', 'tiles', 'lino', 'plates', 'deck-m'];
export const LAYER = Object.fromEntries(NAMES.map((n, i) => [n, i]));
/** What a part can be, in the fourth number of `aMat`. Wood has a grain, so it comes in three directions. */
export const SKIN = { smooth: 0, paint: 1, steel: 2, concrete: 3, woodX: 4, woodY: 5, woodZ: 6, rubber: 7 };

export const SKINS = { uSkinA: { value: null }, uSkinB: { value: null } };

/** Set the arrays up plain, then fill each layer in as its sheet turns up. */
export function makeSkins(renderer, tier) {
  const N = tier.name === 'low' ? 512 : 1024;
  const array = () => {
    const t = new T.WebGLArrayRenderTarget(N, N, NAMES.length, { depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping });
    t.texture.wrapS = t.texture.wrapT = T.RepeatWrapping;
    t.texture.anisotropy = { low: 4, medium: 8, high: 16 }[tier.name] ?? 8;
    return t;
  };
  const A = array(), B = array(), scene = new T.Scene(), camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  SKINS.uSkinA.value = A.texture;
  SKINS.uSkinB.value = B.texture;
  const mat = new T.RawShaderMaterial({
    glslVersion: T.GLSL3, depthTest: false, depthWrite: false, uniforms: { map: { value: null }, row: { value: 0 }, on: { value: 0 }, flat_: { value: new T.Vector3() } },
    vertexShader: 'in vec3 position; void main() { gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `precision highp float; uniform sampler2D map; uniform float on; uniform int row; uniform vec3 flat_; out vec4 col;
      void main() {
        if (on < .5) { col = vec4(flat_, 1.); return; }
        ivec2 s = textureSize(map, 0) / ivec2(3, 2), p = ivec2(gl_FragCoord.xy / ${N}. * vec2(s)) + ivec2(0, row * s.y);
        col = vec4(texelFetch(map, p, 0).r, texelFetch(map, p + ivec2(s.x, 0), 0).r, texelFetch(map, p + ivec2(s.x * 2, 0), 0).r, 1.);
      }`,
  });
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), mat);
  quad.frustumCulled = false;
  scene.add(quad);
  const lay = (i, map) => {
    const u = mat.uniforms, was = renderer.getRenderTarget(), face = renderer.getActiveCubeFace(), auto = renderer.autoClear;
    renderer.autoClear = false;
    u.map.value = map;
    u.on.value = map ? 1 : 0;
    u.row.value = 1;
    u.flat_.value.set(0.5, 0, [0.5, 0.36, 0.8, 0.7, 0.12, 0.25, 0.5, 0.7][i]);
    renderer.setRenderTarget(A, i);
    renderer.render(scene, camera);
    u.row.value = 0;
    u.flat_.value.set(0.5, 0.5, 1);
    renderer.setRenderTarget(B, i);
    renderer.render(scene, camera);
    renderer.autoClear = auto;
    renderer.setRenderTarget(was, face);
  };
  NAMES.forEach((_, i) => lay(i, null));
  NAMES.forEach((n, i) => {
    const t = scan(n);
    t.generateMipmaps = false;
    t.minFilter = t.magFilter = T.NearestFilter;
    t.addEventListener('arrived', () => {
      lay(i, t);
      t.dispose();
      t.image?.close?.();
    });
  });
}

/** Finding your place on them. `skin_` is filled in once, near the top, and the rest of the shader helps itself. */
export const SKIN_GLSL = /* glsl */`
uniform highp sampler2DArray uSkinA, uSkinB;
struct Skin { float tone, wear, rough, hollow; vec3 lean; };
Skin skin_;
float hx_(vec3 p) { return fract(sin(dot(floor(p * .7), vec3(12.99, 78.23, 37.7))) * 43758.5); }
`;

/** Three looks at it, one along each axis, blended where it turns a corner. */
export const LOOK3 = (rich) => /* glsl */`
void look3(vec3 p, vec3 n, float kind, float size) {
  float layer = kind < .5 ? 0. : kind < 3.5 ? kind - 1. : kind < 6.5 ? 3. : 2.;
  float s = (layer < .5 ? .55 : layer < 1.5 ? .95 : layer < 2.5 ? (kind > 6.5 ? 1.7 : .42) : .8) * size;
  bool across = kind > 3.5 && kind < 4.5, along = kind > 5.5 && kind < 6.5;
  // Turn it so that the grain always runs up.
  if (across) { p = p.yxz; n = n.yxz; } else if (along) { p = p.xzy; n = n.xzy; }
  p *= s;
  vec3 w = pow(abs(n), vec3(${rich ? '6.' : '24.'})); w /= w.x + w.y + w.z + 1e-5;
  ${rich ? `vec4 ax = texture(uSkinA, vec3(p.zy, layer)), ay = texture(uSkinA, vec3(p.xz + .37, layer)), az = texture(uSkinA, vec3(p.xy + .71, layer));
  vec4 bx = texture(uSkinB, vec3(p.zy, layer)), by = texture(uSkinB, vec3(p.xz + .37, layer)), bz = texture(uSkinB, vec3(p.xy + .71, layer));
  vec4 a = ax * w.x + ay * w.y + az * w.z;
  vec3 t = vec3(0., bx.y - .5, bx.x - .5) * w.x + vec3(by.x - .5, 0., by.y - .5) * w.y + vec3(bz.x - .5, bz.y - .5, 0.) * w.z;
  float h = bx.z * w.x + by.z * w.y + bz.z * w.z;` : `vec2 q = w.x > .5 ? p.zy : w.y > .5 ? p.xz + .37 : p.xy + .71;
  vec2 gx = dFdx(p.xy + p.zz * .5), gy = dFdy(p.xy + p.zz * .5);
  vec4 a = textureGrad(uSkinA, vec3(q, layer), gx, gy), b = textureGrad(uSkinB, vec3(q, layer), gx, gy);
  vec3 t = w.x > .5 ? vec3(0., b.y - .5, b.x - .5) : w.y > .5 ? vec3(b.x - .5, 0., b.y - .5) : vec3(b.xy - .5, 0.);
  float h = b.z;`}
  t *= 2.; if (across) t = t.yxz; else if (along) t = t.xzy;
  skin_ = Skin(a.r * 2., a.g, a.b, h, t);
}
`;
