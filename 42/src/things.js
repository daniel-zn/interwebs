// Real things: a hydrant, a generator, junction boxes, fire alarms, lids. Scanned, so every scratch on them happened to
// somebody. There are only a few sorts, and each is drawn all at once wherever it stands.
import * as T from '../vendor/three.js';
import { DEG, PLACES, RI, RO, out, place, polar } from './layout.js';
import { scan, shapes } from './scans.js';

const IN = Math.PI; // a thing's front is its +z; on the wall side of the deck that wants turning round
/** What stands where, as [angle, metres in from the shop fronts, height, turn, size]. */
export const THINGS = {
  hydrant: [-27.85, -12.85, 2.15, 17.15].map((a, i) => [a * DEG, RI + 0.7 - RO, 0, i * 1.9, 1]),
  generator: [[6.65 * DEG, RI + 1 - RO, 0, 0.12, 1.15]],
  box: [-20.6, -12.95, 2.55, 15.55, 25.75].map((a) => [a * DEG, -0.24, 0, IN, 1]),
  alarm: PLACES.filter((p) => p.kind === 'shop').map((p) => [p.th - 1.01 * DEG, -0.002, 1.68, IN, 1.25]),
  cover: [-23.8, -8.4, 3.3, 11.1, 21.4].map((a, i) => [a * DEG, -6.2 - (i % 3), 0.004, i * 2.3, 1]),
  wet: [[-1.45, 3.1, 0.7], [4.7, 2.2, 2.6], [0.9, 9.3, 0.2]].map(([u, v, t]) => {
    const [x, z] = out(place('seas').th, u, v);
    return [Math.atan2(x, z), Math.hypot(x, z) - RO, 0.002, t, 1];
  }),
};
const WIDTH = { hydrant: 0.17, generator: [0.98, 0.7], box: [0.56, 0.5], wet: 0.2 };

/** Puts them all out, and tells the ground about the ones you'd walk into. */
export function things(root, ground) {
  const lie = scan('things-n', { flat: [128, 128, 170], wrap: false });
  const m = new T.MeshStandardMaterial({ map: scan('things-c', { flat: [96, 84, 70], srgb: true, wrap: false }), normalMap: lie, roughness: 1, metalness: 0.12 });
  m.onBeforeCompile = (s) => {
    // Two of the three numbers say which way it faces, and the third how rough it is.
    s.fragmentShader = s.fragmentShader
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(texture2D(normalMap, vNormalMapUv).b * .92, .06, 1.);')
      .replace('#include <normal_fragment_maps>', T.ShaderChunk.normal_fragment_maps.replaceAll('texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0', 'vec3(texture2D( normalMap, vNormalMapUv ).xy * 2. - 1., 0.); mapN.z = sqrt(max(1. - dot(mapN.xy, mapN.xy), .05))'));
  };
  for (const [k, w] of Object.entries(WIDTH)) for (const [th, v, , turn] of THINGS[k]) Array.isArray(w) ? ground.block(th, 0, v, ...w, turn) : ground.block(th, 0, v, w);
  return shapes('things.bin').then((all) => {
    const M = new T.Matrix4(), Q = new T.Quaternion(), S = new T.Vector3(), P = new T.Vector3(), up = new T.Vector3(0, 1, 0);
    for (const [k, at] of Object.entries(THINGS)) {
      const s = all[k], g = new T.BufferGeometry();
      for (const [name, n] of [['position', 3], ['normal', 3], ['uv', 2]]) g.setAttribute(name, new T.BufferAttribute(s[name], n));
      g.setIndex(new T.BufferAttribute(s.index, 1));
      const mesh = new T.InstancedMesh(g, m, at.length);
      at.forEach(([th, v, y, turn, size], i) => mesh.setMatrixAt(i, M.compose(P.set(...polar(th, RO + v, y)), Q.setFromAxisAngle(up, th + turn), S.setScalar(size))));
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      root.add(mesh);
    }
  }).catch((e) => console.warn(`nothing's been put out: ${e.message}`));
}
