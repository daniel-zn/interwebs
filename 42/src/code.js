// A whole world in a line of text, so that it can go in a link. What comes back out of a link could have been
// typed by anybody, so nothing here takes its word for anything.
import { ODDITIES } from './script.js';
import { MARKS, PULL, ROCK } from './sphere.js';
import { DYES, HEIGHTS, MOONS, SHELLS, SHOTS, cleanName } from './state.js';

const VERSION = 1, TURN = 0xffffff;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

class Out {
  bytes = [];

  n(v, size = 1) {
    v = clamp(Math.round(v), 0, 256 ** size - 1);
    for (let i = size - 1; i >= 0; i--) this.bytes.push(Math.floor(v / 256 ** i) % 256);
    return this;
  }

  /** A direction, to a couple of metres. */
  dir([x, y, z]) {
    return this.n((Math.asin(clamp(y, -1, 1)) / Math.PI + 0.5) * TURN, 3).n((Math.atan2(x, z) / Math.PI / 2 + 0.5) * TURN, 3);
  }
}

class In {
  at = 0;

  constructor(bytes) {
    this.bytes = bytes;
  }

  n(size = 1) {
    let v = 0;
    for (let i = 0; i < size; i++) {
      if (this.at >= this.bytes.length) throw new Error('short');
      v = v * 256 + this.bytes[this.at++];
    }
    return v;
  }

  dir() {
    const a = (this.n(3) / TURN - 0.5) * Math.PI, b = (this.n(3) / TURN - 0.5) * Math.PI * 2, c = Math.cos(a);
    return [Math.sin(b) * c, Math.sin(a), Math.cos(b) * c];
  }
}

const sum = (bytes) => bytes.reduce((s, b) => (s * 31 + b) % 65521, 7);
/** The questions an animal answers, in the order they're kept, and how many answers each has. */
export const BEAST = { legs: 4, neck: 4, size: 4, coat: 4, mark: 4, head: 4, hue: 8 };

export function pack(w) {
  const o = new Out();
  o.n(VERSION).n(w.seed, 3).n(w.heights).n(w.dye).n(w.moon + 1).n(w.lift * 255).n(w.sea * 255).n(w.cloud * 255);
  o.n(w.sown.length);
  for (const s of w.sown) o.n(s.shell).dir(s.dir);
  o.n(w.beast ? 1 : 0);
  if (w.beast) for (const k of Object.keys(BEAST)) o.n(w.beast[k] ?? 0);
  const hand = w.hand.filter((s) => s.am.length);
  o.n(hand.length);
  for (const s of hand) {
    o.n(s.kind).n(s.r / 5, 3).n(s.to + 32768, 2).n(s.pts.length);
    for (const p of s.pts) o.dir(p);
    for (const a of s.am) o.n(a * 65535, 2);
  }
  const name = new TextEncoder().encode(w.name);
  o.n(name.length).bytes.push(...name);
  if (w.odd) o.n(w.odd); // on the end, and only if there is one: a link without it is one from before there were any
  o.n(sum(o.bytes), 2);
  return btoa(String.fromCharCode(...o.bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** The world a code describes, or null if it doesn't describe one. */
export function unpack(code) {
  try {
    const text = String(code).trim();
    if (!/^[\w-]{12,6000}$/.test(text)) return null;
    const all = Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)), body = all.slice(0, -2);
    if (sum([...body]) !== all.at(-2) * 256 + all.at(-1)) return null;
    const i = new In(body), pick = (list) => Math.min(list.length - 1, i.n());
    if (i.n() !== VERSION) return null;
    const w = { seed: Math.max(1, i.n(3)), heights: pick(HEIGHTS), dye: pick(DYES), moon: Math.min(MOONS.length, i.n()) - 1, lift: i.n() / 255, sea: i.n() / 255, cloud: i.n() / 255, sown: [], hand: [], beast: null, heat: 1, air: 1, gravity: true, byhand: true };
    for (let n = Math.min(SHOTS, i.n()); n > 0; n--) w.sown.push({ shell: pick(SHELLS), dir: i.dir() });
    if (i.n()) w.beast = Object.fromEntries(Object.entries(BEAST).map(([k, n]) => [k, Math.min(n - 1, i.n())]));
    let room = MARKS;
    for (let n = i.n(); n > 0; n--) {
      const s = { kind: clamp(i.n(), PULL, ROCK), r: clamp(i.n(3) * 5, 50, 700e3), to: clamp(i.n(2) - 32768, -9000, 9000) }, m = i.n();
      s.pts = Array.from({ length: m }, () => i.dir());
      s.am = Array.from({ length: Math.max(1, m - 1) }, () => i.n(2) / 65535);
      room -= s.am.length;
      if (m < 1 || room < 0) return null;
      w.hand.push(s);
    }
    w.name = cleanName(new TextDecoder().decode(Uint8Array.from({ length: i.n() }, () => i.n()))) || 'Unnamed';
    w.odd = i.at < body.length ? i.n() : 0;
    if (w.odd >= ODDITIES.length) w.odd = 0;
    return w;
  } catch {
    return null;
  }
}
