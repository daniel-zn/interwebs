// Photographs of real things, out of stuff/. Each starts as a single flat colour and sharpens when its
// picture turns up, so nothing has to wait and nothing breaks if one never does.
import * as T from '../vendor/three.js';

const HOME = new URL('../stuff/', import.meta.url), all = new Map(), going = new Set();
let small = false, sharp = 8;

/** Phones get them at half size. Say so before asking for any. */
export function scanSize(tier) {
  small = tier.name === 'low';
  sharp = { low: 4, medium: 8, high: 16 }[tier.name] ?? 8;
}

async function fetchBits(file) {
  const r = await fetch(new URL(file, HOME));
  if (!r.ok) throw new Error(`${file}: ${r.status}`);
  const how = { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }, bits = await createImageBitmap(await r.blob(), how);
  if (!small || bits.width <= 256) return bits;
  // It's been turned over already, and mustn't be again.
  const half = await createImageBitmap(bits, { ...how, imageOrientation: 'none', resizeWidth: bits.width >> 1, resizeHeight: bits.height >> 1, resizeQuality: 'high' });
  bits.close();
  return half;
}

/** A picture by name (`stuff/<name>.webp`). `flat` is what it is until then; `srgb` for colours, not for measurements. */
export function scan(name, { flat = [128, 128, 128], srgb = false, wrap = true } = {}) {
  if (all.has(name)) return all.get(name);
  const c = document.createElement('canvas');
  c.width = c.height = 1;
  const g = c.getContext('2d');
  g.fillStyle = `rgb(${flat})`;
  g.fillRect(0, 0, 1, 1);
  const t = new T.Texture(c);
  t.wrapS = t.wrapT = wrap ? T.RepeatWrapping : T.ClampToEdgeWrapping;
  t.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace;
  t.anisotropy = sharp;
  t.flipY = false;
  t.needsUpdate = true;
  all.set(name, t);
  const p = fetchBits(`${name}.webp`).then((bits) => {
    t.dispose();
    t.image = bits;
    t.needsUpdate = true;
    t.dispatchEvent({ type: 'arrived' });
  }).catch((e) => console.warn(`${name} hasn't turned up: ${e.message}`)).finally(() => going.delete(p));
  going.add(p);
  return t;
}

/** Anything else kept with them. */
export const stuff = async (file) => {
  const r = await fetch(new URL(file, HOME));
  if (!r.ok) throw new Error(`${file}: ${r.status}`);
  return r.arrayBuffer();
};

/** Settles when everything asked for so far has turned up, or `most` seconds later. */
export const scansIn = (most = 12) => Promise.race([Promise.allSettled([...going]), new Promise((ok) => setTimeout(ok, most * 1000))]);

/** A tall picture that's really `n` square ones, one above another, for a shader that wants to choose between them (a sampler2DArray). */
export function scanStack(name, n, { flat = [128, 128, 128], srgb = false, slant = 4 } = {}) {
  if (all.has(name)) return all.get(name);
  // Three has the class; it just isn't one of the names in our copy.
  const Stack = new T.WebGLArrayRenderTarget(1, 1, 1).texture.constructor, t = new Stack(new Uint8Array(Array.from({ length: n }, () => [...flat, 255]).flat()), 1, 1, n);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.magFilter = T.LinearFilter;
  t.minFilter = T.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace;
  t.anisotropy = Math.min(sharp, slant);
  t.needsUpdate = true;
  all.set(name, t);
  const p = (async () => {
    const r = await fetch(new URL(`${name}.webp`, HOME));
    if (!r.ok) throw new Error(r.status);
    const bits = await createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), w = small ? bits.width >> 1 : bits.width;
    const c = document.createElement('canvas');
    c.width = c.height = w;
    const g = c.getContext('2d', { willReadFrequently: true }), data = new Uint8Array(w * w * 4 * n);
    // One at a time, so that shrinking them doesn't smudge one into the next.
    for (let i = 0; i < n; i++) {
      g.drawImage(bits, 0, i * bits.width, bits.width, bits.width, 0, 0, w, w);
      data.set(g.getImageData(0, 0, w, w).data, i * w * w * 4);
      await new Promise((ok) => setTimeout(ok));
    }
    bits.close();
    t.dispose();
    t.image = { data, width: w, height: w, depth: n };
    t.needsUpdate = true;
    t.dispatchEvent({ type: 'arrived' });
  })().catch((e) => console.warn(`${name} hasn't turned up: ${e.message}`)).finally(() => going.delete(p));
  going.add(p);
  return t;
}

/** Shapes out of one of the files tools/land.py makes: { name: { position, normal, uv, index } }, as plain arrays. */
export async function shapes(file) {
  const p = stuff(file).then((b) => {
    const n = new DataView(b).getUint32(0, true), note = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), out = {};
    for (const [k, m] of Object.entries(note)) {
      let at = 4 + n + m.at;
      const q = new Uint16Array(b.slice(at, at += m.v * 6)), u = new Uint16Array(b.slice(at, at += m.v * 4)), s = new Int8Array(b.slice(at, at += m.v * 3));
      at += (m.v * 13) % 2;
      const index = new Uint16Array(b.slice(at, at + m.i * 2)), size = [0, 1, 2].map((i) => m.hi[i] - m.lo[i]);
      out[k] = {
        position: Float32Array.from(q, (v, i) => m.lo[i % 3] + v / 65535 * size[i % 3]), normal: Float32Array.from(s, (v) => v / 127),
        // The pictures have been turned over on the way in, so these are too.
        uv: Float32Array.from(u, (v, i) => (i % 2 ? 1 - (m.u0[1] + v / 65535 * (m.u1[1] - m.u0[1])) : m.u0[0] + v / 65535 * (m.u1[0] - m.u0[0]))), index,
      };
    }
    return out;
  }).finally(() => going.delete(p));
  going.add(p);
  return p;
}
