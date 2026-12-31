// Lamps too far away to be anything but a light.
import * as T from '../vendor/three.js';
import { AIR } from './glsl.js';

/** Dots to the unit, one unit away. The same for every layer of the picture. */
export const PX = { value: 900 };

/** Each lamp is [x, y, z, size, r, g, b]. `more` is GLSL that can move `p` about. */
export function points(list, more = '', { least = 1.6, most = 90, gain = '2.6', extra = '' } = {}) {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(list.flatMap((l) => l.slice(0, 3)), 3));
  g.setAttribute('size', new T.Float32BufferAttribute(list.map((l) => l[3]), 1));
  g.setAttribute('tone', new T.Float32BufferAttribute(list.flatMap((l) => l.slice(4, 7)), 3));
  const p = new T.Points(g, new T.ShaderMaterial({
    glslVersion: T.GLSL3, uniforms: { ...AIR, uPx: PX }, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: `attribute float size; attribute vec3 tone; varying vec3 vC; uniform float uPx, uHzD, uLamps, uTime;
      void main() {
        vec3 p = position; ${more}
        vec4 m = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * m;
        float d = -m.z, s = size * uPx / max(d, 1e-3);
        gl_PointSize = clamp(s, ${least.toFixed(1)}, ${most.toFixed(1)}); ${extra}
        vC = tone * uLamps * exp(-d * uHzD * .8) * min(1., s * s / 4. + .06) * ${gain};
      }`,
    fragmentShader: 'precision highp float; out vec4 col; varying vec3 vC; void main() { float r = length(gl_PointCoord - .5) * 2.; col = vec4(vC * (smoothstep(.34, .1, r) * 2. + pow(max(1. - r, 0.), 3.) * .5), 1.); }',
  }));
  p.frustumCulled = false;
  p.renderOrder = 3;
  return p;
}

/** Motes near your eyes, so that there's air between you and it. */
export function motes(n, rnd) {
  return points(Array.from({ length: n }, () => [rnd() * 40, rnd() * 40, rnd() * 40, 0.018 + rnd() * 0.03, 1, 0.82, 0.6]), `
    vec3 c = cameraPosition; p += vec3(sin(uTime * .11 + position.y), -uTime * .16 + sin(uTime * .2 + position.x) * .6, cos(uTime * .09 + position.z) * 1.4);
    p = mod(p - c, 40.) - 20. + c;`, { least: 1, most: 7, gain: '.16 * smoothstep(20., 6., d)', extra: 'if (d < .5) gl_PointSize = 0.;' });
}
