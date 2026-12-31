// The staff. Real people, more or less: a body on bones, a face that moves, and the small things somebody does
// when they aren't doing anything. bodies.js fetches them; this is how they carry themselves.
import * as T from '../vendor/three.js';
import { rng } from './gfx.js';
import { body } from './bodies.js';

// How tall they are, and what's particular about them. `rest` is how a face hangs when nobody's asking anything of
// it, with L and R for each side, because nobody's is even. `lid` is how far down their eyelids sit. `stance` is
// what they do with their arms, `tics` what they do when they think you aren't looking, `busy` the hand with
// something in it worth looking at.
const WHO = {
  // Has heard it before, and will hear you out anyway.
  dunnock: { h: 1.77, hat: true, hold: 'L', bent: true, busy: true, lid: 0.08, rest: { smileL: 0.62, smileR: 0.10, upR: 0.62, inR: 0.15, inL: 0.10, slitL: 0.16, press: 0.10 }, stance: ['pocket', 'rest', 'hip'], tics: ['tick', 'neck'] },
  // It's going very well, and she'd like that noted.
  twite: { h: 1.5, loud: true, hat: true, lid: 0.04, rest: { smileL: 0.50, smileR: 0.66, press: 0.20, upL: 0.46, upR: 0.24, inL: 0.36, inR: 0.32, slitL: 0.03, slitR: 0.08 }, stance: ['hips', 'straps', 'folded', 'hips'], tics: ['bounce', 'point'] },
  // It's going to rain.
  smew: { h: 1.97, hat: true, slow: 0.7, hold: 'L', bent: true, lid: 0.18, rest: { inL: 0.95, inR: 0.70, frownL: 0.30, frownR: 0.22, press: 0.10 }, stance: ['pocket', 'pocket', 'rest'], tics: ['sip', 'sigh', 'sky'] },
  knot: { h: 1.64, hat: true, hold: 'L', bent: true, busy: true, lid: 0.03, rest: { smileL: 0.56, smileR: 0.46, slitL: 0.08, slitR: 0.04, upL: 0.26, upR: 0.34, inL: 0.18, inR: 0.18 }, stance: ['hip', 'under', 'pocket'], tics: ['compare', 'hum'] },
  // It's going to rain, and he's the only one who's brought anything.
  ruff: { h: 1.74, hold: 'R', slow: 0.8, lid: 0.0, rest: { inL: 0.90, inR: 0.66, upL: 0.12, frownL: 0.10, frownR: 0.16, press: 0.30 }, stance: ['behind', 'over', 'behind'], tics: ['rain', 'watch', 'sky'] },
  pipit: { h: 1.66, hat: true, hold: 'L', bent: true, busy: true, lid: 0.02, rest: { smileL: 0.40, smileR: 0.54, upL: 0.46, upR: 0.34, inL: 0.62, inR: 0.56, slitR: 0.06 }, stance: ['tend', 'pocket', 'tend'], tics: ['tend', 'whisper'] },
  whinchat: { h: 1.79, hat: true, quiet: true, slow: 0.75, hold: 'L', lid: 0.20, rest: { smileL: 0.32, smileR: 0.42, upL: 0.26, upR: 0.30, inL: 0.24, inR: 0.24 }, stance: ['pocket', 'small', 'rest'], tics: ['sky', 'hush'] },
  // Retired. Best thing that ever happened.
  stint: { h: 1.72, lid: -0.04, rest: { upL: 0.80, upR: 0.58, inL: 0.42, inR: 0.42, smileL: 0.66, smileR: 0.76, slitL: 0.10, slitR: 0.14, grin: 0.10 }, stance: ['clasp', 'behind', 'pockets', 'clasp'], tics: ['bounce', 'rub', 'sky'] },
  // The numbers are fine. It's the rest of it.
  dotterel: { h: 1.76, hat: true, hold: 'L', bent: true, lid: 0.06, rest: { inL: 0.62, inR: 0.84, downL: 0.20, downR: 0.10, press: 0.50, slitL: 0.18, slitR: 0.08, frownR: 0.24, frownL: 0.08 }, stance: ['under', 'chin', 'pocket'], tics: ['nose', 'specs'] },
  // First week, and already knows where the biscuits are.
  siskin: { h: 1.6, lid: 0.05, rest: { smileR: 0.80, smileL: 0.24, upL: 0.70, upR: 0.16, inL: 0.16, inR: 0.30, slitR: 0.18, press: 0.06 }, stance: ['pockets', 'straps', 'behind', 'folded'], tics: ['bounce', 'sniff', 'neck'] },
  wheatear: { h: 1.83, slow: 0.8, steps: 0.72, // there's only so far you can stride in an apron
    lid: 0.10, rest: { smileL: 0.50, smileR: 0.32, slitL: 0.10, slitR: 0.12, upR: 0.28, inL: 0.42, inR: 0.36 }, stance: ['folded', 'hips', 'clasp', 'folded'], tics: ['neck', 'sniff', 'sky'] },
  // Has seen better launches. Has seen worse.
  niece: { h: 1.72, hat: true, slow: 0.85, lid: 0.10, rest: { smileL: 0.62, smileR: 0.26, upR: 0.58, upL: 0.14, inL: 0.22, inR: 0.10, slitL: 0.14, press: 0.12 }, stance: ['clasp', 'think', 'behind'], tics: ['sky'] },
};
export const CREW = Object.keys(WHO);

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const ease = (v, to, k) => v + (to - v) * Math.min(1, k);
const X = new T.Vector3(1, 0, 0), Y = new T.Vector3(0, 1, 0), Z = new T.Vector3(0, 0, 1);
const q1 = new T.Quaternion(), q2 = new T.Quaternion(), v1 = new T.Vector3(), v2 = new T.Vector3(), v3 = new T.Vector3(), v4 = new T.Vector3(), m1 = new T.Matrix4(), m2 = new T.Matrix4();

// What a mouth does about each kind of sound, near enough. Nobody lip-reads from four metres, but everybody can
// tell when somebody isn't really saying anything.
const SOUNDS = {
  a: { open: 0.62, part: 0.1 }, e: { open: 0.34, wide: 0.34, part: 0.25 }, i: { open: 0.15, wide: 0.72, teeth: 0.3 }, o: { open: 0.44, round: 0.62 }, u: { open: 0.13, round: 1.05 },
  m: { press: 1 }, f: { teeth: 0.62, open: 0.03, press: 0.15 }, s: { teeth: 0.42, open: 0.09, wide: 0.22 }, l: { open: 0.24, part: 0.55 }, k: { open: 0.20, part: 0.35 }, r: { round: 0.45, open: 0.16 }, '': {},
};
const SPELT = [
  [/^(oo|ou|ow|ew|ue|wh?|q)/, 'u', 1.1], [/^(ee|ea|ie|ei|y$|ey|ai|ay)/, 'i', 1.3], [/^(igh|i(?=.e\b)|au|aw|ar|a)/, 'a', 1.25], [/^(oa|or|o)/, 'o', 1.25], [/^(er|ir|ur|e)/, 'e', 1], [/^i/, 'i', 0.9], [/^u/, 'e', 0.9], [/^y/, 'i', 0.6],
  [/^(mm?|bb?|pp?)/, 'm', 0.75], [/^(ff?|v|ph)/, 'f', 0.8], [/^(sh|ch|ss?|zz?|j|x|c(?=[eiy]))/, 's', 0.8], [/^(th|ll?|tt?|dd?|nn?)/, 'l', 0.6], [/^(ck|k|c|g|h|ng)/, 'k', 0.55], [/^r/, 'r', 0.7],
];

/** A line, as what the mouth does and when, and what the rest of the face thinks about it. */
function script(text, secs) {
  const out = [], marks = [];
  let t = 0;
  const words = text.toLowerCase().replace(/[^a-z'.,;:!?\u2014\u2019 -]/g, '').split(/[\s\u2014-]+/);
  const long = [...words].sort((a, b) => b.length - a.length)[Math.floor(words.length / 3)]?.length ?? 5;
  words.forEach((w, k) => {
    let r = w.replace(/['\u2019.,;:!?]/g, '');
    const big = r.length >= Math.max(4, long);
    if (/^(no|not|never|none|nobody|nothing|isnt|dont|wont|cant|didnt)$/.test(r)) marks.push([t, 'no']);
    else if (/^(yes|right|good|exactly|course|quite|there)$/.test(r)) marks.push([t, 'yes']);
    else if (/^(sorry|afraid|rain|lost|sad|poor|gone|unfortunately|worse)$/.test(r)) marks.push([t, 'sad']);
    else if (big || k === 0) marks.push([t + 0.6, 'beat']);
    let first = true;
    while (r) {
      const hit = SPELT.find(([e]) => e.test(r));
      if (!hit) {
        r = r.slice(1);
        continue;
      }
      const vowel = 'aeiou'.includes(hit[1]), d = hit[2] * (big && vowel && first ? 1.35 : 1);
      if (vowel && first) first = false;
      out.push([t, hit[1], (big ? 1.12 : 0.88) * (vowel || hit[1] === 'm' ? 1 : 0.9)]);
      t += d;
      r = r.slice(r.match(hit[0])[0].length);
    }
    const stop = w.match(/[.,;:!?]+$/)?.[0];
    if (stop) {
      if (/\?/.test(stop)) marks.push([Math.max(0, t - 5), 'ask']);
      if (/!/.test(stop)) marks.push([Math.max(0, t - 4), 'wow']);
      out.push([t, '', 0]);
      t += /[.!?]/.test(stop) ? 5.5 : 3;
      marks.push([t, /[.!?]/.test(stop) ? 'new' : 'comma']);
    } else t += 0.35;
  });
  const k = secs / Math.max(t, 1);
  for (const a of out) a[0] *= k;
  for (const a of marks) a[0] *= k;
  return { out, marks: marks.sort((a, b) => a[0] - b[0]), end: secs, t: 0, i: 0, j: 0, v: {} };
}
// For when nobody's said what they're saying.
const MUMBLE = ['well now, that would be the other one, over there by the door', 'and I told them, not on a Tuesday, never on a Tuesday', 'you can see where it goes, more or less, if you look along the edge', 'so we moved it, and it moved back, and there we are', 'oh, that one, that was before my time, most of it was'];

/** Fingers along `d`, palm towards `palm`. */
const basis = (m, d, palm) => {
  const p = palm.clone().addScaledVector(d, -palm.dot(d)).normalize();
  return m.makeBasis(new T.Vector3().crossVectors(d, p), d, p);
};
/** A frame with y along `d` and z as near as it'll go to `pole`. */
const frame = (m, d, pole) => {
  v3.crossVectors(d, pole).normalize();
  v4.crossVectors(v3, d);
  return m.makeBasis(v3, d, v4);
};

/** Two bones and somewhere to reach: a shoulder, an elbow and a hand, or a hip, a knee and a foot. */
class Limb {
  constructor(bones, at, pole) {
    this.bones = bones;
    [this.a, this.b, this.c] = at;
    this.la = this.b.distanceTo(this.a);
    this.lb = this.c.distanceTo(this.b);
    // The way it bends at rest is the way it always bends.
    const ab = this.b.clone().sub(this.a).normalize(), bc = this.c.clone().sub(this.b).normalize();
    this.r1 = new T.Matrix4();
    this.r2 = new T.Matrix4();
    const bend = ab.clone().sub(bc);
    const p = bend.length() > 0.12 ? bend : pole.clone();
    frame(this.r1, ab, p).transpose();
    frame(this.r2, bc, p).transpose();
    this.q1 = new T.Quaternion();
    this.q2 = new T.Quaternion();
  }

  /** Turns, in the axes of the body, that put the end at `to` with the middle joint towards `pole`. */
  reach(from, to, pole) {
    const d = v1.subVectors(to, from), l = clamp(d.length(), Math.abs(this.la - this.lb) + 0.01, (this.la + this.lb) * 0.9985);
    d.normalize();
    const c = (this.la * this.la + l * l - this.lb * this.lb) / (2 * this.la * l), s = Math.sqrt(Math.max(0, 1 - c * c));
    const side = v2.copy(pole).addScaledVector(d, -pole.dot(d)).normalize();
    const ab = new T.Vector3().copy(d).multiplyScalar(c).addScaledVector(side, s);
    const bc = new T.Vector3().copy(d).multiplyScalar(l).addScaledVector(ab, -this.la).normalize();
    this.q1.setFromRotationMatrix(frame(m1, ab, side).multiply(this.r1));
    this.q2.setFromRotationMatrix(frame(m2, bc, side).multiply(this.r2));
  }
}

// The parts of a face that belong to how somebody feels. The others belong to what they're saying.
const FEATURES = ['smileL', 'smileR', 'frownL', 'frownR', 'upL', 'upR', 'downL', 'downR', 'inL', 'inR', 'slitL', 'slitR', 'grin', 'press', 'part', 'round', 'open'];
// Things that cross people's minds, as seen from outside.
const THOUGHTS = {
  ah: { upL: 0.30, upR: 0.22 }, hm: { press: 0.45, downL: 0.18, slitL: 0.15 }, wry: { smileL: 0.32, upR: 0.18 }, quite: { smileR: 0.30, smileL: 0.22, slitL: 0.15, slitR: 0.15 },
  oh: { inL: 0.35, inR: 0.35, part: 0.2 }, ooh: { upL: 0.25, upR: 0.3, part: 0.25 }, far: { slitL: 0.2, slitR: 0.2, downL: 0.15, downR: 0.15 },
};

// Where hands go when they aren't doing anything: at what point the wrist is, which way the fingers go and which way
// the palm looks. Worked out from how big round somebody is, so nobody's hand ends up inside them unless it's in a pocket.
const ARMS = {
  clasp: ({ s, i, k, V, G, cx, wy }) => ({ at: V(cx + s * 0.078 * k, wy - 0.075 * k + (i ? 0.014 : 0), G.front(wy - 0.07 * k) + (0.045 + (i ? 0.024 : 0)) * k), dir: V(-s * 0.86, -0.46, 0.16), palm: V(-s * 0.1, 0.15, -1), pole: V(s * 0.9, -0.3, -0.5), curl: i ? -0.32 : -0.18 }),
  rub: ({ s, k, V, G, cx, wy }) => ({ at: V(cx + s * 0.034 * k, wy + 0.09 * k, G.front(wy + 0.09 * k) + 0.11 * k), dir: V(-s * 0.18, 0.42, 0.88), palm: V(-s, 0, 0), pole: V(s * 0.8, -0.6, -0.4), curl: 0.2 }),
  behind: ({ s, i, k, V, G, cx, wy }) => ({ at: V(cx + s * 0.07 * k, wy - 0.05 * k, G.back(wy - 0.05 * k) - (0.045 + (i ? 0.022 : 0)) * k), dir: V(-s * 0.88, -0.45, 0), palm: V(0, 0, -1), pole: V(s * 0.8, -0.1, -0.55), curl: -0.4, round: 0.15, front: -0.02 }),
  pocket: ({ s, k, V, G, cx, hy }) => ({ at: V(cx + s * (G.side(hy + 0.06 * k) - 0.026 * k), hy + 0.062 * k, 0.030 * k), dir: V(-s * 0.30, -0.93, 0.12), palm: V(-s, 0.1, -0.1), pole: V(s * 0.75, 0, -0.75), curl: -0.45, hip: true, round: 0.07 }),
  hip: ({ s, k, V, G, cx, wy }) => ({ at: V(cx + s * (G.side(wy - 0.02 * k) + 0.040 * k), wy - 0.005 * k, -0.035 * k), dir: V(-s * 0.36, -0.42, 0.83), palm: V(-s * 0.85, -0.42, -0.30), pole: V(s, -0.02, -0.42), curl: -0.12, round: 0.08 }),
  folded: ({ s, i, k, V, G, cx, sy }) => i
    ? { at: V(cx + 0.075 * k, sy - 0.245 * k, G.front(sy - 0.25 * k) + 0.050 * k), dir: V(0.92, 0.18, -0.34), palm: V(0.1, -0.35, -1), pole: V(-0.55, -1, 0.05), curl: -0.25, front: 0.10 }
    : { at: V(cx - 0.070 * k, sy - 0.215 * k, G.front(sy - 0.24 * k) + 0.105 * k), dir: V(-0.90, 0.24, -0.36), palm: V(-0.2, -0.3, -1), pole: V(0.55, -1, 0.05), curl: -0.30, front: 0.14 },
  strap: ({ s, k, V, G, cx, sy }) => ({ at: V(cx + s * 0.120 * k, sy - 0.215 * k, G.front(sy - 0.20 * k) + 0.030 * k), dir: V(-s * 0.35, 0.80, 0.12), palm: V(-s * 0.15, 0.1, -1), pole: V(s * 0.95, -0.7, -0.25), curl: -1.15 }),
  across: ({ s, k, V, G, cx, wy }) => ({ at: V(cx - s * 0.045 * k, wy + 0.055 * k, G.front(wy + 0.05 * k) + 0.045 * k), dir: V(-s * 0.96, 0.10, -0.10), palm: V(0, 0.1, -1), pole: V(s * 0.75, -0.85, -0.15), curl: -0.22 }),
  chin: ({ s, k, V, cx, eye, face }) => ({ at: V(cx + s * 0.040 * k, eye - 0.225 * k, face + 0.005 * k), dir: V(-s * 0.22, 0.90, -0.10), palm: V(-s * 0.25, 0.1, -1), pole: V(s * 0.45, -1, 0.1), curl: -0.75, head: true }),
  over: ({ V, A }) => ({ at: V(A.handR.x + 0.115, A.handR.y + 0.045, A.handR.z + 0.055), dir: V(-0.93, -0.30, 0.05), palm: V(-0.2, -1, 0), pole: V(0.8, -0.5, -0.5), curl: -0.45 }),
  tend: ({ k, V, held }) => ({ at: V(held.x - 0.115 * k, held.y + 0.075 * k, held.z + 0.005), dir: V(0.88, 0.02, 0.30), palm: V(0.15, -0.9, 0.2), pole: V(-0.7, -0.75, -0.3), curl: -0.30, point: 0.7 }),
  write: ({ k, V, held }) => ({ at: V(held.x - 0.10 * k, held.y + 0.045 * k, held.z - 0.05 * k), dir: V(0.72, -0.28, 0.55), palm: V(0.35, -0.85, -0.1), pole: V(-0.7, -0.75, -0.3), curl: -0.85, point: 0.25 }),
  nape: ({ s, k, V, A, cx, eye }) => ({ at: V(cx + s * 0.095 * k, eye - 0.115 * k, A.head.z - 0.035 * k), dir: V(-s * 0.72, -0.12, -0.60), palm: V(-s * 0.55, 0.1, 0.70), pole: V(s, 0.12, 0.35), curl: -0.15, head: true, front: 0.12, round: 0.12 }),
  there: ({ s, k, V, cx, sy }) => ({ at: V(cx + s * 0.40 * k, sy - 0.06 * k, 0.36 * k), dir: V(s * 0.62, 0.10, 0.78), palm: V(-s * 0.3, -1, 0), pole: V(s * 0.5, -1, -0.2), curl: -1, point: 1 }),
  rain: ({ s, k, V, cx, sy }) => ({ at: V(cx + s * 0.22 * k, sy - 0.20 * k, 0.33 * k), dir: V(s * 0.12, 0.06, 1), palm: V(0, 1, 0.05), pole: V(s * 0.4, -1, -0.2), curl: 0.45 }),
  time: ({ s, k, V, cx, sy }) => ({ at: V(cx + s * 0.02 * k, sy - 0.19 * k, 0.29 * k), dir: V(-s * 0.94, 0.02, 0.10), palm: V(0, -0.85, 0.50), pole: V(s * 0.8, -0.7, -0.1), curl: -0.7 }),
  hush: ({ s, k, V, cx, eye, face }) => ({ at: V(cx + s * 0.030 * k, eye - 0.245 * k, face + 0.040 * k), dir: V(-s * 0.13, 1, -0.10), palm: V(-s, 0.1, -0.45), pole: V(s * 0.55, -1, 0.05), curl: -1.1, point: 1, head: true }),
  bridge: ({ s, k, V, cx, eye, face }) => ({ at: V(cx + s * 0.052 * k, eye - 0.145 * k, face + 0.060 * k), dir: V(-s * 0.26, 0.95, -0.30), palm: V(-s * 0.5, 0.1, -1), pole: V(s * 0.6, -1, 0.1), curl: -0.50, head: true }),
  push: ({ s, k, V, cx, eye, face }) => ({ at: V(cx + s * 0.050 * k, eye - 0.165 * k, face + 0.055 * k), dir: V(-s * 0.22, 0.97, -0.16), palm: V(-s * 0.7, 0.1, -0.7), pole: V(s * 0.6, -1, 0.1), curl: -1, point: 1, head: true }),
  wipe: ({ s, k, V, cx, eye, face }) => ({ at: V(cx + s * 0.075 * k, eye - 0.075 * k, face + 0.030 * k), dir: V(-s * 0.93, -0.10, 0.22), palm: V(0, -0.25, 1), pole: V(s, -0.3, 0.35), curl: -0.6, head: true }),
  // The ones below are for people with something to carry. `still` ones are measured from the floor they're standing on,
  // for when it's the thing that's staying put and not the person.
  carry: ({ s, k, V, A, i }) => ({ at: V(A['hand' + (i ? 'R' : 'L')].x + s * 0.02, A.hips.y - 0.02 * k, 0.015), dir: V(0, -1, 0.06), palm: V(-s, 0, 0), pole: V(s * 0.3, -0.2, -1), curl: -1.05 }),
  shoulder: ({ s, k, V, A, i }) => ({ at: V(A['shoulder' + (i ? 'R' : 'L')].x + s * 0.045 * k, A.shoulderL.y + 0.035 * k, 0.225 * k), dir: V(-s * 0.15, 0.80, -0.35), palm: V(-s * 0.55, 0.3, -0.8), pole: V(s * 0.75, -1, 0.15), curl: -0.85 }),
  shafts: ({ s, k, V, A }) => ({ at: V(A.hips.x + s * 0.29, A.hips.y - 0.10 * k, 0.24 * k), dir: V(0, -0.86, 0.50), palm: V(-s, 0, 0), pole: V(s * 0.5, -0.2, -1), curl: -1.05 }),
  rail: ({ s, i, k, V, A }) => ({ at: V(A.hips.x + s * 0.045, 1.215 + (i ? 0.022 : 0), 0.50 * k), dir: V(-s * 0.86, -0.42, 0.30), palm: V(-s * 0.2, -0.6, -0.8), pole: V(s, -0.55, -0.15), curl: -0.25, still: true }),
  elbow: ({ s, k, V, A }) => ({ at: V(A.hips.x - s * 0.05, 1.20, 0.44 * k), dir: V(-s * 0.95, -0.1, 0.15), palm: V(0, -1, 0), pole: V(s, -0.4, -0.2), curl: -0.35, still: true }),
  belly: ({ s, i, k, V, G, cx, wy }) => ({ at: V(cx + s * 0.075 * k, wy + 0.075 * k + (i ? 0.012 : 0), G.front(wy + 0.08 * k) + (0.030 + (i ? 0.022 : 0)) * k), dir: V(-s * 0.95, -0.12, 0.05), palm: V(0, 0.05, -1), pole: V(s, -0.35, -0.3), curl: -0.15 }),
  hat: ({ s, k, V, A, cx, eye }) => ({ at: V(cx + s * 0.090 * k, eye + 0.150 * k, A.head.z + 0.035 * k), dir: V(-s * 0.80, 0.42, 0.10), palm: V(-s * 0.35, -0.9, 0), pole: V(s, 0.1, 0.2), curl: -0.25, head: true, front: 0.12, round: 0.10 }),
  pump: ({ s, k, V, A, sy }) => ({ at: V(A.shoulderL.x * s * 0.95, sy - 0.30 * k, 0.24 * k), dir: V(-s * 0.35, 0.35, 0.87), palm: V(-s, 0, 0), pole: V(s * 0.25, -0.55, -1), curl: -0.95 }),
  offer: ({ s, V, A }) => ({ at: V(0, 0, 0), dir: V(-s * 0.10, 0.10, 1), palm: V(-s * 0.35, 1, 0.1) }),
  chop: ({ s, V }) => ({ at: V(0, 0, 0), dir: V(-s * 0.25, 0.12, 1), palm: V(-s, 0.12, 0) }),
  press: ({ s, V }) => ({ at: V(0, 0, 0), dir: V(-s * 0.15, 0.30, 1), palm: V(-s * 0.2, -1, 0.35) }),
  hello: ({ s, V }) => ({ at: V(0, 0, 0), dir: V(s * 0.12, 1, 0.05), palm: V(-s * 0.15, 0, 1) }),
};
/** Which of those each hand's doing, left and then right. */
const STANCES = {
  rest: [], pocket: ['pocket', 'pocket'], pockets: ['pocket', 'pocket'], hip: ['hip', 'hip'], hips: ['hip', 'hip'], clasp: ['clasp', 'clasp'], behind: ['behind', 'behind'], small: ['behind', 'behind'], folded: ['folded', 'folded'],
  straps: ['strap', 'strap'], under: ['across', 'across'], chin: ['chin', 'chin'], think: ['across', 'chin'], over: ['over'], tend: [null, 'tend'],
};

// What people do when they think nobody's looking. `arms` is as above, `look` which way (across, up) or 'held'.
const TICS = {
  tick: { long: 3.4, arms: [null, 'write'], look: 'held', move: (t) => [Math.sin(t * 11) * 0.006 + (t % 1.4) * 0.018, 0, Math.sin(t * 8) * 0.005], face: { press: 0.3, downL: 0.15 } },
  neck: { long: 3.6, arms: [null, 'nape'], move: (t) => [Math.sin(t * 5) * 0.012, Math.cos(t * 5) * 0.016, 0], tilt: 0.12, tip: 0.10, face: { press: 0.2, slitL: 0.3, slitR: 0.3 } },
  bounce: { long: 1.9, rise: true, face: { upL: 0.3, upR: 0.3, smileL: 0.15, smileR: 0.15 } },
  point: { long: 2.6, arms: [null, 'there'], look: [-0.75, 0.02], face: { upL: 0.2, upR: 0.3, press: 0.2 } },
  sip: { long: 4.2, held: { at: [0, -0.122, 0.075], tilt: -0.55 }, look: [0, -0.35], tip: -0.10, shut: 0.35, face: { round: 0.5, upL: 0.15, upR: 0.15 } },
  sigh: { long: 3.6, sigh: true, look: [0.25, -0.22], face: { inL: 0.3, inR: 0.3, press: 0.3, frownL: 0.15, frownR: 0.15 } },
  sky: { long: 3.2, look: [0.35, 0.55], face: { upL: 0.3, upR: 0.25, part: 0.3 } },
  compare: { long: 4.0, held: { at: [0.045, -0.03, 0.36] }, look: [0.10, 0.02], tilt: 0.10, face: { slitL: 0.5, slitR: 0.2, press: 0.3, upR: 0.25 } },
  hum: { long: 4.4, sway: true, face: { smileL: 0.2, smileR: 0.2, slitL: 0.2, slitR: 0.2, press: 0.4 }, tilt: 0.09 },
  rain: { long: 3.8, arms: ['rain'], look: [0.15, 0.5], face: { inL: 0.3, inR: 0.4, downL: 0.1 } },
  watch: { long: 2.6, arms: ['time'], look: [0.05, -0.75], face: { inL: 0.2, inR: 0.35, press: 0.2 } },
  tend: { long: 4.0, look: 'held', bow: 0.12, tilt: 0.10, arms: [null, 'tend'], move: (t) => [Math.sin(t * 2.4) * 0.012, Math.sin(t * 3.1) * 0.016, 0], face: { smileL: 0.3, smileR: 0.2, slitL: 0.2, slitR: 0.2 } },
  whisper: { long: 4.0, look: 'held', bow: 0.26, tilt: 0.16, face: { upL: 0.3, upR: 0.25 } },
  hush: { long: 2.4, arms: [null, 'hush'], face: { round: 0.45, upL: 0.4, upR: 0.4 } },
  rub: { long: 2.8, arms: ['rub', 'rub'], move: (t, s) => [0, s * Math.sin(t * 13) * 0.018, s * Math.sin(t * 13) * 0.022], face: { smileL: 0.3, smileR: 0.3, slitL: 0.3, slitR: 0.3, upL: 0.2, upR: 0.2 } },
  nose: { long: 3.4, arms: [null, 'bridge'], tip: 0.22, shut: 0.95, move: (t) => [Math.sin(t * 4) * 0.004, Math.sin(t * 4) * 0.006, 0], face: { downL: 0.5, downR: 0.5, press: 0.3, inL: 0.2, inR: 0.2 } },
  specs: { long: 1.7, arms: [null, 'push'], face: { upL: 0.25, upR: 0.25 } },
  sniff: { long: 1.7, arms: [null, 'wipe'], move: (t) => [Math.sin(t * 6) * 0.022, 0, 0], tilt: -0.06, face: { slitL: 0.3, slitR: 0.3 } },
};

const staff = [];

export class Person {
  /** Somebody on the staff, by name; or anybody else, given what's particular about them and how to fetch a body. */
  constructor(id, who = WHO[id], fetch = () => body(id, Person.tier)) {
    const W = who;
    this.id = id;
    this.who = W;
    this.g = new T.Group();
    this.r = rng(id.length * 31 + id.charCodeAt(0) + id.charCodeAt(id.length - 1) * 7);
    this.t = this.r() * 10;
    this.talk = 0;
    this.hatUp = 0;
    this.wave = 0;
    this.look = null; // world point to look at
    this.turnTo = null; // yaw to stand at
    this.yaw = 0;
    this.headY = W.h * 0.86;
    this.eyeY = W.h * 0.93;
    this.hasHat = !!W.hat;
    this.loud = !!W.loud;
    this.face = {}; // how much of each shape is showing
    this.eye = { x: 0, y: 0, tx: 0, ty: 0, next: 0, blink: 1, shut: 0 };
    this.headTurn = { x: 0, y: 0, z: 0 };
    this.say = { beat: 0, next2: 0.4, which: 0, nod: 0, shake: 0, tilt: 0, tiltTo: 0, turn: 0, turnTo: 0, pitch: 0, pitchTo: 0, ask: 0, wow: 0, sad: 0 };
    this.mood = { glad: 0, flash: 0, next: 2 + this.r() * 6, to: {}, hold: 0, awe: 0 }; // what's passing across it
    this.mind = { on: 1, next: 2, yaw: 0, tip: 0, met: -99, was: false }; // whether it's you they're thinking about
    this.stance = { now: null, k: 0, want: W.stance?.[Math.floor(this.r() * W.stance.length)] ?? 'rest', next: 12 + this.r() * 25 };
    this.tic = { now: null, t: 0, next: 5 + this.r() * 12, k: 0 };
    this.doing = null; // a job: { arms: [left, right], bow, feet, hat, move }, arms and feet as in ARMS
    this.busy = 0; // how far into it they've got
    this.lean = { v: 1, to: 1, next: 8 + this.r() * 14 };
    this.pace = 0; // how fast they're going
    this.stride = this.r();
    this.last = new T.Vector3(1e9, 0, 0);
    this.lastYaw = 0;
    this.seen = 0;
    this.skip = 0;
    const blob = new T.Mesh(Person.disc ??= new T.CircleGeometry(0.42, 24), Person.shade ??= new T.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
      vertexShader: 'varying vec2 u; void main() { u = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'varying vec2 u; void main() { float r = length(u); gl_FragColor = vec4(0., 0., 0., .5 * smoothstep(1., .1, r)); }',
    }));
    blob.rotation.x = -Math.PI / 2;
    blob.position.y = 0.02;
    this.blob = blob;
    this.g.add(blob);
    this.ready = typeof document === 'undefined' ? Promise.resolve(this) : fetch().then((b) => this.dress(b)).catch((e) => console.warn(`${id} hasn't turned up: ${e.message}`)).then(() => this);
    if (WHO[id]) staff.push(this);
  }

  /** Everybody on the staff, so that nobody else walks into them. */
  static get staff() {
    return staff;
  }

  /** When everybody made so far has arrived (or isn't going to). */
  static get ready() {
    return Promise.all(staff.map((p) => p.ready));
  }

  /** Get their pictures and programs onto the graphics card a bit at a time, before anybody's looking at them. */
  static async warm(renderer, scene, camera) {
    const breath = () => new Promise((r) => setTimeout(r, 30));
    for (const p of staff) {
      await p.ready;
      for (const m of p.meshes ?? []) for (const t of [m.material.map, m.material.normalMap]) if (t && !t.userData.sent) {
        t.userData.sent = true;
        renderer.initTexture(t);
        await breath();
      }
    }
    // In the background, where that can be done.
    if (renderer.getContext().getExtension('KHR_parallel_shader_compile')) await renderer.compileAsync(scene, camera);
    else renderer.compile(scene, camera);
  }

  dress({ head, parts }) {
    const bones = {}, at = {}, list = [], inverse = [];
    this.head = head;
    this.frame = new T.Group(); // so that the game can put them where it likes and they can still lean
    this.g.add(this.frame);
    head.joints.forEach(([name, parent, x, y, z], i) => {
      const b = new T.Bone();
      b.name = name;
      at[name] = new T.Vector3(x, y, z);
      if (parent >= 0) {
        const p = head.joints[parent];
        b.position.set(x - p[2], y - p[3], z - p[4]);
        list[parent].add(b);
      } else {
        b.position.set(x, y, z);
        this.frame.add(b);
      }
      b.userData.rest = b.position.clone();
      list.push(b);
      bones[name] = b;
      inverse.push(new T.Matrix4().makeTranslation(-x, -y, -z));
    });
    this.bones = bones;
    this.at = at;
    this.eyeY = at.eyeL.y;
    this.headY = this.eyeY - 0.11;
    const skeleton = new T.Skeleton(list, inverse), room = new T.Sphere(new T.Vector3(0, head.tall * 0.55, 0), head.tall * 0.75);
    this.meshes = [];
    this.small = []; // not worth drawing from across the room
    for (const { h, geometry, material } of parts) {
      if (h.kind === 'eye') this.eyes(geometry, h);
      const m = new T.SkinnedMesh(geometry, material);
      m.bind(skeleton, new T.Matrix4());
      m.boundingSphere = room;
      const small = ['fine', 'mouth'].includes(h.kind) || ['glasses', 'earrings', 'medal', 'straw', 'bandage'].includes(h.name);
      if (small) this.small.push(m);
      m.castShadow = !small && h.kind !== 'eye' && (Person.tier !== 'low' || h.kind === 'cloth');
      m.receiveShadow = true;
      if (geometry.userData.shapes) m.morphTargetInfluences = geometry.userData.shapes.map(() => 0);
      m.onBeforeRender = () => (this.seen = this.t);
      const live = material.userData.live;
      if (h.kind === 'cloth') (this.sleeves ??= []).push(live.uUp.value);
      if (h.kind === 'eye') this.lit = live;
      m.name = h.name;
      this.meshes.push(m);
      this.frame.add(m);
    }
    this.arms = ['L', 'R'].map((s) => new Limb(['shoulder', 'elbow', 'hand'].map((n) => bones[n + s]), ['shoulder', 'elbow', 'hand'].map((n) => at[n + s]), new T.Vector3(0, 0, -1)));
    this.legs = ['L', 'R'].map((s) => new Limb(['thigh', 'shin', 'foot'].map((n) => bones[n + s]), ['thigh', 'shin', 'foot'].map((n) => at[n + s]), new T.Vector3(0, 0, 1)));
    this.hands = [0, 1].map((i) => {
      // Which way the fingers point and the palm faces, as they were when they were made.
      const n = i ? 'R' : 'L', dir = at['middleA' + n].clone().sub(at['hand' + n]).normalize(), across = at['littleA' + n].clone().sub(at['indexA' + n]);
      return { k: 0, want: 0, rel: new T.Quaternion(), grip: basis(new T.Matrix4(), dir, across.cross(dir).multiplyScalar(i ? -1 : 1)).transpose(), palm: 0, open: 0, wrist: 0 };
    });
    this.measure(parts);
    this.pose(0);
  }

  /** How big round they are, every couple of centimetres up, so that a hand put on a hip gets there and stops. */
  measure(parts) {
    const n = Math.ceil(this.head.tall / 0.025) + 1, F = new Float32Array(n).fill(-9), K = new Float32Array(n).fill(9), S = new Float32Array(n).fill(0);
    const core = new Set(['hips', 'waist', 'chest', 'top', 'thighL', 'thighR'].map((b) => this.head.joints.findIndex((j) => j[0] === b)));
    const mid = this.at.hips.x;
    for (const { h, geometry: g } of parts) if ((h.kind === 'cloth' && h.name !== 'hat') || h.name === 'apron') {
      const p = g.attributes.position, j = g.attributes.skinIndex;
      for (let i = 0; i < p.count; i++) if (core.has(j.getX(i))) {
        const y = Math.max(0, Math.min(n - 1, Math.round(p.getY(i) / 0.025))), x = Math.abs(p.getX(i) - mid);
        if (x < 0.11) {
          F[y] = Math.max(F[y], p.getZ(i));
          K[y] = Math.min(K[y], p.getZ(i));
        }
        S[y] = Math.max(S[y], x);
      }
    }
    const at = (a, empty) => (y) => {
      let best = empty;
      const i = Math.round(y / 0.025);
      for (let k = -1; k <= 1; k++) if (Math.abs(a[i + k]) < 5) best = a === K ? Math.min(best, a[i + k]) : Math.max(best, a[i + k]);
      return Math.abs(best) > 5 ? (a === K ? -0.12 : 0.12) : best;
    };
    this.girth = { front: at(F, -9), back: at(K, 9), side: at(S, 0) };
    const held = parts.find(({ h }) => ['mug', 'pot', 'swatches', 'clip', 'lantern', 'ledger'].includes(h.name));
    if (held) {
      held.geometry.computeBoundingBox();
      this.held = held.geometry.boundingBox.getCenter(new T.Vector3());
    }
  }

  /** Where each point of an eye is on the ball it's part of, for the wet well in the middle of it. */
  eyes(geometry, h) {
    if (geometry.attributes.aEye) return;
    const p = geometry.attributes.position, e = new Float32Array(p.count * 4), q = new T.Vector3(), mid = (this.at.eyeL.x + this.at.eyeR.x) / 2;
    for (let i = 0; i < p.count; i++) {
      q.fromBufferAttribute(p, i);
      const left = q.x > mid;
      q.sub(left ? this.at.eyeL : this.at.eyeR).toArray(e, i * 4);
      e[i * 4 + 3] = left ? 0 : 1;
    }
    geometry.setAttribute('aEye', new T.BufferAttribute(e, 4));
  }

  /** Put them somewhere, facing a way. */
  stand(x, y, z, yaw) {
    this.g.position.set(x, y, z);
    this.yaw = this.turnTo = this.lastYaw = yaw;
    this.g.rotation.set(0, yaw, 0);
    this.last.copy(this.g.position);
    this.pace = 0;
    this.turning = false;
    return this;
  }

  /** Say something in particular: `secs` is how long the words take. Without this they mumble for as long as `talk` is up. */
  says(text, secs = text.length * 0.05) {
    this.script = script(text, Math.max(0.6, secs));
    this.scripted = true;
  }

  update(dt, eye) {
    this.t += dt;
    const p = this.g.position, on = Math.min(1, this.talk);
    // Look at whoever's nearest: with the eyes first, then the head, then everything.
    const ex = eye.x - p.x, ez = eye.z - p.z, d = Math.hypot(ex, ez), up = this.free ? -1 : 1;
    let want, tip, near = false;
    const at = this.gaze ?? this.with; // something to marvel at, or just whoever they're talking to
    if (at) {
      want = Math.atan2(at.x - p.x, at.z - p.z) - this.yaw;
      tip = Math.atan2(at.y - p.y - this.eyeY, Math.hypot(at.x - p.x, at.z - p.z));
    } else {
      want = Math.atan2(ex, ez) - this.yaw;
      tip = Math.atan2((eye.y - p.y) * up - this.eyeY, d);
      near = d < 9;
    }
    if (this.asleep) near = false;
    want = wrap(want);
    if (this.free) want = -want;
    if (this.turns !== false && !this.free && Math.abs(want) > 0.8 && (d < 5 || this.gaze)) this.turning = true;
    if (this.turns === false || this.free) this.turning = false;
    if (this.turning) {
      this.yaw += clamp(want, -1, 1) * Math.min(1, dt * 2.6);
      if (Math.abs(want) < 0.12) this.turning = false;
    }
    this.g.rotation.y = this.yaw;
    if (!this.free) this.g.rotation.z = 0;
    if (!this.bones) return;
    // Nobody's looking, so there's no need to go on being a person every single frame.
    this.skip += dt;
    if (this.skip <= 0 || this.skip < (this.t - this.seen > 0.4 ? 0.25 : d > 60 ? 0.09 : d > 16 ? 0.045 : 0)) return;
    if (this.close !== d < 11) {
      this.close = d < 11;
      for (const m of this.small) m.visible = this.close;
    }
    dt = Math.min(this.skip, 0.25);
    this.skip = 0;

    const moved = Math.hypot(p.x - this.last.x, p.z - this.last.z) / dt, spin = Math.abs(wrap(this.yaw - this.lastYaw)) / dt;
    this.pace += ((moved > 9 ? 0 : moved) - this.pace) * Math.min(1, dt * 9);
    this.step = (this.step ?? 0) + (Math.min(1, this.pace * 1.6 + spin * 0.8) - (this.step ?? 0)) * Math.min(1, dt * 8);
    this.last.copy(p);
    this.lastYaw = this.yaw;
    this.busy = clamp(this.busy + (this.doing ? 1 : -1) * dt * 1.6, 0, 1);
    if (this.doing) this.job = this.doing;
    this.idle(dt, d, on, near);
    this.watch(dt, want, tip, near, on);
    this.speak(dt, on);
    this.feel(dt, on);
    this.pose(dt, on);
  }

  /** What they do with themselves: who they're attending to, how they're standing, and the odd small habit. */
  idle(dt, d, on, near) {
    const r = this.r, M = this.mind, S = this.stance, I = this.tic, L = this.lean, W = this.who, t = this.t;
    // You're interesting when you turn up, and when you're being talked to. The rest of the time there's work.
    M.next -= dt;
    if (near && d < 4.6 && !M.was) {
      M.was = true;
      if (t - M.met > 25) this.greet();
      M.met = t;
    } else if (d > 7) M.was = false;
    if (on || this.wave > 0.1 || this.gaze) {
      M.on = 1;
      M.next = 3 + r() * 3;
    } else if (M.next < 0) {
      M.on = near && !M.on ? 1 : 0;
      M.next = M.on ? 2.5 + r() * 5 : 2 + r() * 4.5;
      M.work = !!W.busy && r() < 0.6;
      M.yaw = (r() - 0.5) * 1.3;
      M.tip = -0.12 + (r() - 0.5) * 0.22;
    }
    if (this.pace > 0.4) M.on = near && d < 3 ? M.on : 0;

    // Standing about.
    S.next -= dt;
    const moving = this.pace > 0.35 || this.free;
    if (S.next < 0 && !on) {
      const list = W.stance ?? ['rest'];
      S.want = list[Math.floor(r() * list.length)];
      S.next = 14 + r() * 30;
    }
    const to = moving ? 'rest' : S.want;
    if (S.now !== to) {
      S.k = Math.max(0, S.k - dt * 1.7);
      if (S.k === 0) S.now = to;
    } else S.k = Math.min(1, S.k + dt * 1.15);
    L.next -= dt;
    if (L.next < 0) {
      L.to = -L.to;
      L.next = 9 + r() * 18;
    }
    L.v += clamp(L.to - L.v, -dt * 0.9, dt * 0.9);

    I.next -= dt;
    if (!I.now && I.next < 0) {
      const list = W.tics ?? [];
      if (list.length && !on && !moving && !this.gaze && this.wave < 0.01 && this.hatUp < 0.01 && !(near && t - M.met < 3)) {
        I.now = list[Math.floor(r() * list.length)];
        I.t = 0;
        I.long = TICS[I.now].long * (0.85 + r() * 0.3);
      }
      I.next = 9 + r() * 16;
    }
    if (this.busy) I.now = null;
    if (I.now) {
      I.t += dt;
      if ((on || moving || this.gaze || this.wave > 0.01 || this.hatUp > 0.01) && I.t < I.long - 0.6) I.t = I.long - 0.6 * I.k; // caught
      const T_ = Math.min(0.75, I.long * 0.4);
      I.k = smooth(0, T_, I.t) * (1 - smooth(I.long - T_, I.long, I.t));
      if (I.t >= I.long) {
        I.now = null;
        I.k = 0;
        I.next = 7 + r() * 16;
      }
    }
  }

  /** Oh, hello. */
  greet() {
    this.mood.glad = 1;
    this.mood.flash = 1;
    this.mind.on = 1;
    this.mind.next = 4 + this.r() * 3;
    this.say.nod = 1;
  }

  /** Eyes and lids, and the head following after. */
  watch(dt, want, tip, near, on) {
    const E = this.eye, H = this.headTurn, r = this.r, slow = this.who.slow ?? 1, M = this.mind, tic = this.tic.now ? TICS[this.tic.now] : null, S = this.say;
    if (!this.gaze && !this.with && (!near || !M.on)) {
      want = M.yaw + Math.sin(this.t * 0.23) * 0.2;
      tip = M.tip + Math.sin(this.t * 0.31) * 0.05;
      if (M.work && this.held) [want, tip] = this.towards(this.held);
    }
    if (tic?.look && this.tic.k > 0.05) {
      const at = tic.look === 'held' ? this.towards(this.held) : tic.look;
      want += (at[0] - want) * this.tic.k;
      tip += (at[1] - tip) * this.tic.k;
    }
    E.next -= dt;
    if (E.next < 0) {
      // Eyes don't hold still: they hop about the thing they're looking at, and now and then somewhere else.
      const away = r() < (on ? 0.26 : 0.10);
      E.next = away ? 0.5 + r() * 0.9 : 0.3 + r() * 1.6;
      E.tx = away ? (r() - 0.5) * 0.55 : (r() - 0.5) * 0.045;
      E.ty = away ? (r() - 0.62) * 0.28 : (r() - 0.62) * 0.05;
      if (away && r() < 0.6) E.blink = 0;
    }
    const k = Math.min(1, dt * 3.6 * slow), hy = clamp(want, -1.0, 1.0) * 0.82 + E.tx * 0.2, hx = clamp(-tip, -0.62, 0.62) * 0.72;
    if (Math.abs(hy - H.y) > 0.5 && E.blink > 3) E.blink = 0; // nobody turns their head without blinking
    H.y += (hy - H.y) * k;
    H.x += (hx - H.x) * k;
    const s = Math.min(1, dt * 30);
    E.x += (clamp(want + E.tx - H.y - S.turn, -0.5, 0.5) - E.x) * s;
    E.y += (clamp(-tip + E.ty - H.x - S.pitch, -0.30, 0.42) - E.y) * s;
    E.blink += dt / 0.26;
    if (E.blink > (E.rest ?? 12)) {
      E.blink = 0;
      E.rest = r() < 0.14 ? 1.3 : 7 + r() * 17; // sometimes twice
    }
    if (this.asleep) {
      E.shut = 1;
      E.x = E.y = 0;
      H.x = ease(H.x, 0.12, dt * 2);
      H.y = ease(H.y, 0.35, dt * 2);
    } else E.shut = E.blink < 1 ? Math.sin(Math.min(1, E.blink * 1.35) ** 0.8 * Math.PI) : 0;
  }

  /** Which way something of theirs is from between their eyes. */
  towards(q) {
    const y = q.y - this.eyeY, z = q.z - this.at.eyeL.z, x = q.x - (this.at.eyeL.x + this.at.eyeR.x) / 2;
    return [Math.atan2(x, Math.max(z, 0.1)), Math.atan2(y, Math.hypot(x, z))];
  }

  /** What the mouth does, and what the head and hands do about it. */
  speak(dt, on) {
    const S = this.say, r = this.r, F = this.face;
    let to = SOUNDS[''], loud = 0;
    if (on > 0.5) {
      if (!this.script || (this.script.t > this.script.end && !this.scripted)) {
        const line = MUMBLE[Math.floor(r() * MUMBLE.length)];
        this.script = script(line, line.length * 0.055);
      }
      const L = this.script;
      L.t += dt;
      while (L.i < L.out.length && L.out[L.i][0] <= L.t) L.i++;
      if (L.i && L.t < L.end) {
        const [, v, amount] = L.out[L.i - 1];
        to = SOUNDS[v];
        loud = amount * (this.loud ? 1.28 : this.who.quiet ? 0.62 : 1);
      }
      while (L.j < L.marks.length && L.marks[L.j][0] <= L.t) {
        const kind = L.marks[L.j++][1];
        if (kind === 'beat') S.beat = 1;
        if (kind === 'no') S.shake = 1;
        if (kind === 'yes') S.nod = 1;
        if (kind === 'ask') S.ask = 1;
        if (kind === 'wow') S.wow = 1;
        if (kind === 'sad') S.sad = 1;
        if (kind === 'comma') S.turnTo = (r() - 0.5) * 0.10;
        if (kind === 'new') {
          S.turnTo = (r() - 0.5) * 0.16;
          S.tiltTo = (r() - 0.5) * 0.16;
          S.pitchTo = (r() - 0.6) * 0.09;
          if (r() < 0.6) this.eye.blink = 0;
        }
      }
    } else if (this.script && (this.script.t > 0 || !this.scripted)) { // one that's been given and not begun can wait
      this.script = null;
      this.scripted = false;
      S.turnTo = S.tiltTo = S.pitchTo = 0;
    }
    if (this.tic.now === 'whisper' && this.tic.k > 0.8) {
      const n = Math.floor(this.t * 9);
      to = SOUNDS['aelsuml'[Math.floor(Math.abs(Math.sin(n * 12.9)) * 7) % 7]];
      loud = 0.4;
    }
    S.beat = Math.max(0, S.beat - dt * 2.6);
    S.nod = Math.max(0, S.nod - dt * 1.5);
    S.shake = Math.max(0, S.shake - dt * 1.05);
    S.ask = Math.max(0, S.ask - dt * 0.75);
    S.wow = Math.max(0, S.wow - dt * 0.9);
    S.sad = Math.max(0, S.sad - dt * 0.45);
    for (const a of ['turn', 'tilt', 'pitch']) S[a] = ease(S[a], S[`${a}To`], dt * 3);
    for (const n of ['open', 'wide', 'round', 'press', 'part', 'teeth']) F[n] = ease(F[n] ?? 0, (to[n] ?? 0) * (n === 'press' ? Math.min(1, loud * 1.2) : loud), dt * (n === 'press' ? 26 : 17));
    // Hands come up to help, one or both, and go down again when the point's been made.
    S.next2 -= dt;
    if (S.next2 < 0) {
      if (on > 0.5 && S.which === 0) {
        S.which = r() < 0.3 ? 3 : r() < 0.55 ? 2 : 1;
        S.next2 = 0.9 + r() * 1.6;
        S.lift = r();
        S.wide = r();
        S.sort = r() < 0.45 ? 'offer' : r() < 0.6 ? 'chop' : 'press';
      } else {
        S.which = 0;
        S.next2 = on > 0.5 ? 0.5 + r() * 1.8 : 0.5;
      }
    }
  }

  /** What passes across a face: the way it rests, the odd passing thought, and being pleased to see you. */
  feel(dt, on) {
    const M = this.mood, r = this.r, F = this.face, S = this.say, rest = this.who.rest ?? {}, slow = this.who.slow ?? 1;
    M.next -= dt;
    if (M.next < 0) {
      const all = Object.keys(THOUGHTS), n = all[Math.floor(r() * all.length)], k = 0.5 + r() * 0.5;
      M.to = Object.fromEntries(Object.entries(THOUGHTS[n]).map(([a, b]) => [a, b * k]));
      M.next = 1.4 + r() * 2.6;
      if (M.had) {
        M.to = {};
        M.next = 3 + r() * 7 / slow;
      }
      M.had = !M.had;
    }
    M.glad = Math.max(0, M.glad - dt * 0.24);
    M.flash = Math.max(0, M.flash - dt * 1.7);
    M.smile = ease(M.smile ?? 0, Math.max(M.glad > 0 ? Math.min(1, M.glad * 2.2) * 0.75 : 0, this.wave * 0.95, this.hatUp * 0.55, this.gaze ? 0.45 : 0), dt * 4.5);
    M.awe = ease(M.awe, this.gaze ? 1 : 0, dt * 1.4);
    const tic = this.tic.now ? TICS[this.tic.now].face : null, still = 1 - on * 0.35, w = M.smile, quiet = 1 - Math.min(1, (F.open ?? 0) * 1.2 + (F.round ?? 0));
    const up = w * 0.16 + S.beat * S.beat * 0.34 + S.ask * 0.6 + S.wow * 0.65 + Math.sin(M.flash * Math.PI) * 0.75 + M.awe * 0.4, tilt = S.tilt + S.ask * 0.5;
    for (const n of FEATURES) {
      let v = (rest[n] ?? 0) * (n[0] === 'f' || n[0] === 'd' ? 1 - w * 0.75 : 1) * (n === 'press' ? quiet * (1 - w) : still) + (M.to[n] ?? 0) * (1 - w) + (tic?.[n] ?? 0) * this.tic.k;
      if (n === 'upL') v += up * (tilt > 0 ? 1.15 : 0.85);
      if (n === 'upR') v += up * (tilt > 0 ? 0.85 : 1.15);
      if (n === 'inL' || n === 'inR') v += S.sad * 0.7 + S.ask * 0.25;
      // One that's meant gets as far as the eyes.
      if (n === 'smileL' || n === 'smileR') v += w * (0.85 - (rest[n] ?? 0) * 0.45) * (0.5 + 0.5 * quiet) + S.wow * 0.2;
      if (n === 'slitL' || n === 'slitR') v += w * 0.27;
      if (n === 'grin') v += w * 0.34 * quiet;
      if (n === 'part') v += M.awe * 0.35;
      F[`_${n}`] = ease(F[`_${n}`] ?? v, v, dt * 6);
    }
  }

  /** Where one of the ARMS puts a hand, on somebody this size: worked out once and kept. */
  goal(name, i) {
    const key = name + i;
    if (this.goals?.[key]) return this.goals[key];
    const A = this.at, G = this.girth, s = i ? -1 : 1, k = this.head.tall / 1.75, V = (x, y, z) => new T.Vector3(x, y, z);
    const g = ARMS[name]({ s, i, k, V, A, G, cx: A.hips.x, sy: A.shoulderL.y, wy: A.waist.y, hy: A.hips.y, face: A.eyeL.z + 0.03 * k, eye: this.eyeY, held: this.held ?? A.handL });
    g.pole ??= V(s * 0.35, -0.2, -1);
    return ((this.goals ??= {})[key] = this.grasp(g, i));
  }

  /** Which way round a hand is for that. */
  grasp(g, i) {
    if (g.dir && !g.q) g.q = new T.Quaternion().setFromRotationMatrix(basis(new T.Matrix4(), g.dir.normalize(), g.palm).multiply(this.hands[i].grip));
    return g;
  }

  /** Put every bone where it goes. */
  pose(dt, on = 0) {
    const B = this.bones, A = this.at, t = this.t, H = this.headTurn, S = this.say, F = this.face, tall = this.head.tall, I = this.tic, W = this.who;
    const slow = W.slow ?? 1, breath = Math.sin(t * 1.5 * slow), sway = Math.sin(t * 0.42 * slow) * 0.6 + Math.sin(t * 0.27 + 2) * 0.4;
    const walk = this.step ?? 0, float = this.free ? 1 : 0, tic = I.now ? TICS[I.now] : null, stand = this.asleep ? 0 : (1 - walk) * (1 - float);

    // Walking: feet first, and the rest of it keeps up.
    const v = this.pace, len = clamp(0.30 + 0.27 * v, 0.24, 1.32) * tall / 1.75 * (W.steps ?? 1);
    this.stride = (this.stride + dt * Math.max(v / (2 * len), walk > 0.05 ? 0.9 : 0)) % 1;
    const c = this.stride * Math.PI * 2, going = walk * smooth(0.15, 0.9, v);
    // Faster than about a fast walk both feet are off the floor for some of it, and it's a different thing altogether.
    const run = smooth(2.1, 3.1, v), job = this.job ?? {}, jk = smooth(0, 1, this.busy);
    const drop = -0.006 * walk - going * (0.010 + 0.034 * (0.5 + 0.5 * Math.cos(c * 2 - 0.6))) * (1 - run) + run * (0.045 * Math.sin(c * 2 + 0.9) - 0.045);
    // They were made standing on one leg. After a while it's the other one's turn.
    const side = this.head.side ?? 1, shift = (smooth(-1, 1, this.lean.v) * 2 - 1 - 1) / 2 * stand * side;
    const rise = tic?.rise ? I.k * (0.5 - 0.5 * Math.cos(I.t * 7)) * 0.028 : 0, sigh = tic?.sigh ? Math.sin(Math.min(1, I.t / I.long * 1.15) * Math.PI) * Math.min(1, I.k * 1.5) * (I.t < I.long * 0.45 ? 1 : -0.6) : 0;
    B.hips.position.copy(B.hips.userData.rest);
    B.hips.position.y += drop * tall / 1.75 + breath * 0.0008 + rise - Math.abs(shift) * (1 - Math.abs(shift)) * 0.02;
    B.hips.position.x += (1 - walk) * sway * 0.007 + walk * Math.cos(c) * 0.018 - shift * 0.052;
    B.hips.position.z += going * 0.02 - (job.bow ?? 0) * jk * 0.22;
    B.hips.position.y -= (job.bow ?? 0) * jk * 0.05;
    const e = new T.Euler();
    const set = (name, x, y, z) => B[name].quaternion.setFromEuler(e.set(x, y, z));
    const bow = (tic?.bow ?? 0) * I.k + (job.bow ?? 0) * jk * 0.8;
    set('hips', going * 0.05 + run * 0.10 + (job.bow ?? 0) * jk * 0.36, going * Math.sin(c) * 0.11 + shift * 0.05, walk * Math.cos(c) * 0.035 + (1 - walk) * sway * 0.006 + shift * 0.085);
    set('waist', going * 0.03 + breath * 0.002 + bow * 0.4, going * -Math.sin(c) * 0.07, walk * -Math.cos(c) * 0.03 - (1 - walk) * sway * 0.010 - shift * 0.125);
    set('chest', -breath * 0.008 + S.beat * 0.012 - sigh * 0.05 + bow * 0.4, going * -Math.sin(c) * 0.09 + H.y * 0.10, -shift * 0.055);
    set('top', -breath * 0.006 - sigh * 0.03, H.y * 0.10, 0);
    const shake = Math.sin(S.shake * Math.PI * 4.5) * Math.min(1, S.shake * 2) * 0.085, dip = Math.sin(S.nod * Math.PI * 2) * -0.075 * (S.nod > 0 ? 1 : 0);
    const nod = S.beat * S.beat * 0.075 + dip + on * Math.sin(t * 3.1) * 0.012 + S.pitch - S.ask * 0.03, tilt = Math.sin(t * 0.53) * 0.02 + S.tilt + S.ask * 0.10 + (tic?.tilt ?? 0) * I.k + shift * 0.05;
    const turn = shake + S.turn + on * Math.sin(t * 1.1 + 1) * 0.02, tip = (tic?.tip ?? 0) * I.k;
    set('neck', H.x * 0.38 + nod * 0.4 - going * 0.04 - run * 0.10 - (job.bow ?? 0) * jk * 0.45 + tip * 0.4 + sigh * 0.04, H.y * 0.32 + turn * 0.4, tilt * 0.4);
    set('head', H.x * 0.62 + nod * 0.6 + breath * 0.003 - going * 0.03 + tip * 0.6 + sigh * 0.03 - (job.bow ?? 0) * jk * 0.45, H.y * 0.48 + turn * 0.6, tilt * 0.6 + Math.sin(t * 0.9) * 0.004);
    for (const [n, s] of [['eyeL', -1], ['eyeR', 1]]) set(n, this.eye.y, this.eye.x + s * 0.035, 0);

    // Legs.
    B.hips.updateMatrix();
    const ground = Math.min(A.footL.y, A.footR.y);
    ['L', 'R'].forEach((s, i) => {
      const leg = this.legs[i], thigh = B['thigh' + s], shin = B['shin' + s], foot = B['foot' + s], side = i ? -1 : 1;
      const hip = v3.copy(thigh.position).applyMatrix4(B.hips.matrix).clone(), to = A['foot' + s].clone();
      const ph = (this.stride + i * 0.5) % 1, stance = 0.6 - 0.24 * run;
      let pitch = 0;
      to.y = ground;
      if (rise) {
        pitch = rise * 9;
        to.y += Math.sin(pitch) * 0.13;
        to.z += 0.08 * Math.sin(pitch);
      }
      if (walk > 0.002) {
        // Down and back with the floor, then up and through.
        const down = ph < stance, k = down ? ph / stance : (ph - stance) / (1 - stance);
        const reach = len * stance * 2 * 0.5, z = down ? reach * (1 - 2 * k) : reach * (-1 + 2 * smooth(0, 1, k));
        const lift = down ? 0 : Math.sin(k * Math.PI) * (0.045 + 0.06 * going) + run * Math.sin(Math.min(1, k * 1.35) * Math.PI) ** 2 * 0.26;
        pitch = (down ? -0.32 * (1 - smooth(0, 0.18, k)) + 0.75 * smooth(0.62, 1, k) : 0.75 * (1 - smooth(0, 0.5, k)) - 0.32 * smooth(0.55, 1, k)) * going;
        to.x += (side * tall * 0.045 - to.x) * walk * 0.6;
        // Up on the toes the ankle's further forward and higher than the foot is; back on the heel it's further back.
        const toe = Math.max(0, pitch), heel = Math.max(0, -pitch);
        to.z += (z * going + 0.02 + 0.14 * (1 - Math.cos(toe)) + 0.08 * Math.sin(toe) - 0.07 * Math.sin(heel) - to.z) * walk;
        to.y += (lift + Math.sin(toe) * 0.13 + heel * 0.03) * walk;
      }
      const put = job.feet?.[i];
      if (put && jk > 0) {
        to.x += put[0] * jk;
        to.y += put[1] * jk;
        to.z += put[2] * jk;
        pitch += (put[3] ?? 0) * jk;
      }
      if (float) {
        to.z -= 0.10 + 0.05 * Math.sin(t * 0.7 + i * 2);
        to.y += 0.05 + (i ? 0.06 : 0) + 0.02 * Math.sin(t * 0.5 + i);
        to.x += side * 0.05;
      }
      leg.reach(hip, to, Z);
      q1.copy(B.hips.quaternion).invert();
      thigh.quaternion.copy(q1).multiply(leg.q1);
      q1.copy(leg.q1).invert();
      shin.quaternion.copy(q1).multiply(leg.q2);
      q1.copy(leg.q2).invert();
      q2.setFromAxisAngle(X, pitch + float * 0.5);
      foot.quaternion.copy(q1).multiply(q2);
      B['toe' + s].quaternion.setFromAxisAngle(X, -Math.max(0, pitch) * 0.6);
    });
    this.hold(dt, on, { walk, going, float, c, breath, sigh, tic, run, job, jk });

    // The face.
    const E = this.eye, lids = clamp(E.y * 0.5, -0.12, 0.45) + (W.lid ?? 0.15) + (tic?.shut ?? 0) * I.k - this.mood.flash * 0.1 - S.wow * 0.12 - this.mood.awe * 0.1;
    if (this.asleep) F.open = 0.16 + 0.05 * breath;
    const shut = (s) => clamp(E.shut + clamp(lids, -0.05, 1) * (1 - E.shut), 0, 1) * (1 - 0.35 * Math.min(1, F[`_slit${s}`] ?? 0) * (1 - E.shut));
    const bl = shut('L'), br = shut('R');
    for (const m of this.meshes) {
      const names = m.geometry.userData.shapes;
      if (names) for (let i = 0; i < names.length; i++) {
        const n = names[i];
        m.morphTargetInfluences[i] = n === 'blinkL' ? bl : n === 'blinkR' ? br : Math.min(1.15, (F[n] ?? 0) + (F[`_${n}`] ?? 0));
      }
    }
    // Where that leaves the edges of the lids, so that the eyes can be in their shade.
    const lit = this.lit, table = this.head.lids;
    if (lit && table) {
      lit.uLook.value.set(E.y, E.x - 0.035, E.x + 0.035);
      ['L', 'R'].forEach((s, i) => {
        const [u0, l0, u1, l1, u2, l2] = table[s], b = (i ? br : bl) * 2, z = (F[`_slit${s}`] ?? 0) * 2;
        for (const [out, a, b1, b2] of [[lit.uLidU.value[i], u0, u1, u2], [lit.uLidL.value[i], l0, l1, l2]]) if (a) out.set(...a.map((x, k) => x + ((b1?.[k] ?? x) - x) * Math.min(b, 1.5) + ((b2?.[k] ?? x) - x) * z));
      });
    }
  }

  /** Arms. Left alone they hang; otherwise the hand goes somewhere and the rest of the arm sorts itself out. */
  hold(dt, on, { walk, going, float, c, breath, sigh, tic, run, job, jk }) {
    const B = this.bones, A = this.at, t = this.t, S = this.say, tall = this.head.tall, I = this.tic, W = this.who, e = new T.Euler();
    for (const n of ['waist', 'chest', 'top']) B[n].updateMatrix();
    const spine = m1.copy(B.hips.matrix).multiply(B.waist.matrix).multiply(B.chest.matrix).multiply(B.top.matrix).clone();
    const qs = new T.Quaternion().setFromRotationMatrix(spine);
    // A hat comes off by the brim, up and a little forward. If there's a hand free it's for waving with; if not, wave the hat.
    const doff = this.hasHat && W.hold !== 'R' ? smooth(0.3, 1, this.hatUp) : 0;
    const top = spine.clone().multiply(m2.compose(B.neck.position, B.neck.quaternion, B.neck.scale)).multiply(m1.compose(B.head.position, B.head.quaternion, B.head.scale));
    const grip = new T.Vector3(...(this.head.grip ?? [0, 0, 0])).sub(A.head).applyMatrix4(top), lift = new T.Vector3();
    const free = W.hold === 'L' ? 1 : 0, waving = this.wave > 0.002 && !(free === 1 && this.hatUp > 0.002) ? free : -1;
    if (doff) {
      lift.set(-0.10 * doff, 0.17 * doff, 0.13 * doff);
      if (waving < 0 && this.wave > 0) lift.x += this.wave * Math.sin(t * 6.4) * 0.06;
      q1.setFromRotationMatrix(top).invert();
      B.hat.position.copy(B.hat.userData.rest).add(v1.copy(lift).applyQuaternion(q1));
      // Turned about the place it's held by.
      q2.setFromEuler(e.set(-0.5 * doff, 0, 0.35 * doff));
      const from = v1.copy(A.hat).sub(v2.fromArray(this.head.grip));
      B.hat.position.sub(from).add(from.applyQuaternion(q2));
      B.hat.quaternion.copy(q2);
    } else {
      B.hat.position.copy(B.hat.userData.rest);
      B.hat.quaternion.identity();
      if (job.hat) { // over their eyes, against the light
        const from = v1.copy(A.hat).sub(v2.set(A.hips.x, A.eyeL.y + 0.02, A.eyeL.z - 0.085)); // it slides round the skull, not off it
        B.hat.quaternion.setFromAxisAngle(X, job.hat[3] * jk);
        B.hat.position.sub(from).add(from.applyQuaternion(B.hat.quaternion)).add(v2.set(job.hat[0], job.hat[1], job.hat[2]).multiplyScalar(jk));
      }
    }
    const stance = STANCES[this.stance.now] ?? [], sk = smooth(0, 1, this.stance.k);
    ['L', 'R'].forEach((s, i) => {
      const side = i ? -1 : 1, h = this.hands[i], arm = this.arms[i];
      const collar = B['collar' + s], sh = B['shoulder' + s], up = B['arm' + s], el = B['elbow' + s], fore = B['fore' + s], hand = B['hand' + s];
      const rest = v4.copy(A['hand' + s]).sub(A.top).applyMatrix4(spine).clone();
      const pole = new T.Vector3(side * 0.35, -0.2, -1);
      const holds = (W.hold === 'L' && !i) || (W.hold === 'R' && i), bent = holds && W.bent, turns = [];
      let palm = 0, open = 0, wrist = 0, flap = 0, curl = 0, point = 0, loose = 0;
      const to = rest.clone(), hw = Math.abs(A.shoulderL.x - A.shoulderR.x) / 2, sy = A['shoulder' + s].y;
      if (walk > 0.01) {
        const w = Math.sin(c + (i ? 0 : Math.PI)) * going * (bent ? 0.22 : 1) * (1 - run);
        to.z += w * 0.20;
        to.y += Math.abs(w) * 0.03 + Math.max(0, w) * 0.035;
        loose = bent || holds ? 0 : going * (1 - run);
        to.x -= side * Math.max(0, w) * 0.05;
      }
      if (float) {
        to.set(side * (hw + 0.27 + 0.03 * Math.sin(t * 0.6 + i)), sy - 0.30 + 0.05 * Math.sin(t * 0.8 + i * 2), 0.20);
        pole.set(side * 0.9, -0.6, -0.6);
        open = 0.5;
      }
      const go = (name, k, wob) => {
        const g = typeof name === 'string' ? this.goal(name, i) : this.grasp(name, i);
        v3.copy(g.at);
        if (wob) v3.add(wob);
        if (g.hip) v3.sub(A.hips).applyMatrix4(B.hips.matrix);
        else if (g.head) v3.sub(A.head).applyMatrix4(top);
        else if (!g.still) v3.sub(A.top).applyMatrix4(spine);
        const b = Math.sin(k * Math.PI);
        to.lerp(v3, k);
        to.x += side * b * (g.round ?? 0.05);
        to.z += b * (g.front ?? 0.05);
        pole.lerp(g.pole, k);
        if (g.q) turns.push([k, g.q, g.hip ? B.hips.quaternion : g.head || g.still ? null : qs]);
        curl += ((g.curl ?? 0) - curl) * k;
        point += ((g.point ?? 0) - point) * k;
        open *= 1 - k;
      };
      if (stance[i] && !holds && sk > 0.002) go(stance[i], sk);
      if (run > 0) go('pump', run, v2.set(0, 0.10, 0.16).multiplyScalar(-Math.cos(c + (i ? Math.PI : 0))));
      if (job.arms?.[i] && jk > 0.002) go(job.arms[i], jk, job.move ? v2.fromArray(job.move(t, side)) : null);
      // Something small and habitual.
      const mine = tic?.arms?.[i];
      if (mine && I.k > 0.002) go(mine, I.k, tic.move ? v2.fromArray(tic.move(I.t, side)) : null);
      h.want = on > 0.5 && !holds && !(job.arms?.[i] && this.doing) && (S.which & (i ? 1 : 2)) ? 1 : 0;
      h.k += (h.want - h.k) * Math.min(1, dt * (h.want ? 4.5 : 2.8));
      if (h.k > 0.003) {
        const beat = S.beat * S.beat, wide = S.wide ?? 0, high = S.lift ?? 0, sort = S.sort;
        v3.set(side * (hw * (0.78 + 0.5 * wide) + Math.sin(t * 2.1 + i) * 0.015), sy + (-0.27 + 0.10 * high) * tall / 1.7 + Math.sin(t * 2.7 + i * 1.3) * 0.015 - beat * 0.055, (0.27 + 0.06 * high) * tall / 1.7 + beat * 0.035);
        const k = smooth(0, 1, h.k);
        to.lerp(v3.sub(A.top).applyMatrix4(spine), k);
        // On its way up a hand goes round the front of you, not through you.
        to.z += Math.sin(k * Math.PI) * 0.05;
        pole.lerp(v2.set(side * 0.45, -0.75, -0.6), k);
        curl *= 1 - k;
        point *= 1 - k;
        loose *= 1 - k;
        turns.push([k, this.goal(sort === 'offer' ? 'offer' : sort === 'chop' ? 'chop' : 'press', i).q, qs]);
        open += (( sort === 'offer' ? 0.55 : 0.35) - open) * k;
        flap = k * (0.10 * Math.sin(t * 2.3 + i) - beat * 0.15);
      }
      if (i && this.hasHat && W.hold !== 'R' && this.hatUp > 0.002) {
        const a = smooth(0, 0.45, this.hatUp);
        v3.copy(grip).addScaledVector(lift, 1);
        // The hand holds it by the brim, so the wrist is a bit further out.
        v3.x -= 0.075;
        v3.y -= 0.055;
        to.lerp(v3, a);
        to.z += Math.sin(a * Math.PI) * 0.16;
        pole.lerp(v3.set(-0.9, -0.55, 0.15), a);
        for (const u of turns) u[0] *= 1 - a;
        palm += a * 0.5;
        wrist -= a * 0.35;
        curl *= 1 - a;
      }
      if (waving === i) {
        const k = smooth(0, 1, this.wave);
        v3.set(side * (hw + 0.15 + Math.sin(t * 6.4) * 0.055), tall - 0.10, 0.20);
        to.lerp(v3, k);
        to.z += Math.sin(k * Math.PI) * 0.18;
        pole.lerp(v3.set(side * 0.8, -0.9, -0.1), k);
        turns.push([k, this.goal('hello', i).q, null]);
        open = Math.max(open, k);
        curl *= 1 - k;
        flap = k * Math.sin(t * 6.4 + 0.5) * 0.25;
      }
      if (holds && tic?.held && I.k > 0.002) {
        // What's in the hand goes to the face, right way up, or tipped if that's the point of it.
        const k = I.k, q = q2.setFromEuler(e.set((tic.held.tilt ?? 0) * smooth(0.6, 1, k), tic.held.yaw ?? 0, 0));
        const mouth = v3.set(A.hips.x * 0 + (A.eyeL.x + A.eyeR.x) / 2 + (tic.held.at[0] ?? 0), this.eyeY + tic.held.at[1], A.eyeL.z + tic.held.at[2]).sub(A.head).applyMatrix4(top);
        mouth.sub(v2.copy(this.held).sub(A['hand' + s]).applyQuaternion(q));
        to.lerp(mouth, k);
        to.z += Math.sin(k * Math.PI) * 0.05;
        pole.lerp(v2.set(side * 0.8, -0.8, -0.2), k);
        turns.push([k, q.clone(), null]);
      }
      // The collarbone goes up with the arm.
      const high = clamp((to.y - (sy - 0.25)) / 0.6, 0, 1);
      collar.quaternion.setFromEuler(e.set(0, 0, side * (high * 0.32 + breath * 0.006 + sigh * 0.10)));
      const from = v3.copy(sh.position).applyQuaternion(collar.quaternion).add(collar.position).applyMatrix4(spine).clone();
      arm.reach(from, to, pole);
      q1.copy(qs).multiply(collar.quaternion).invert();
      sh.quaternion.copy(q1).multiply(arm.q1);
      up.quaternion.identity();
      q1.copy(arm.q1).invert();
      el.quaternion.copy(q1).multiply(arm.q2);
      // How the hand's turned, as something the elbow would recognise: loosely, unless it's got a job to do.
      const along = v4.subVectors(A['hand' + s], A['elbow' + s]).normalize(), rel = h.rel.setFromAxisAngle(along, side * palm);
      rel.multiply(q2.setFromAxisAngle(X, wrist));
      q1.copy(arm.q2).invert();
      if (bent) rel.slerp(q2.copy(q1).multiply(qs), 0.75); // a mug stays the right way up, whatever the elbow's doing
      if (loose > 0.01) { // swinging along, the backs of the hands face outwards
        v1.copy(along).applyQuaternion(arm.q2);
        v1.z += 0.12;
        rel.slerp(q2.copy(q1).multiply(new T.Quaternion().setFromRotationMatrix(basis(m1, v1.normalize(), v2.set(-side, 0, -0.25)).multiply(h.grip))), loose * 0.8);
      }
      for (const [k, q, frame_] of turns) if (k > 0.002) {
        q2.copy(q1);
        if (frame_) q2.multiply(frame_);
        rel.slerp(q2.multiply(q), k);
      }
      if (flap) rel.multiply(q2.setFromAxisAngle(waving === i ? Z : X, flap));
      // Turning the palm is done by the whole of the forearm; only the rest of it's done by the wrist.
      const twist = rel.x * along.x + rel.y * along.y + rel.z * along.z;
      q2.set(along.x * twist, along.y * twist, along.z * twist, rel.w).normalize();
      if (q2.w < 0) q2.set(-q2.x, -q2.y, -q2.z, -q2.w);
      fore.quaternion.identity().slerp(q2, 0.55);
      hand.quaternion.copy(q1.copy(fore.quaternion).invert()).multiply(rel);
      this.fingers(s, side, open + curl, t, holds ? 0.15 : 1, point);
      // How far out from beside them it is, for the light on the sleeve.
      v1.subVectors(A['elbow' + s], A['shoulder' + s]).normalize().applyQuaternion(arm.q1);
      const out = smooth(-0.93, -0.35, v1.y);
      for (const u of this.sleeves ?? []) u.setComponent(i, out);
    });
  }

  /** Straighten the fingers, close them, or let them go back to how they hang. `point` leaves the first one out of it. */
  fingers(s, side, open, t, much = 1, point = 0) {
    const A = this.at, B = this.bones, across = (this['across' + s] ??= A['little' + 'A' + s].clone().sub(A['indexA' + s]).normalize());
    ['index', 'middle', 'ring', 'little'].forEach((n, i) => {
      const o = i === 0 && point ? open + (0.7 - open) * point : open;
      const k = -side * (o * (o > 0 ? 0.26 + i * 0.07 : 0.95) + Math.sin(t * 0.8 + i * 0.9) * 0.02) * much;
      B[n + 'A' + s].quaternion.setFromAxisAngle(across, k * 0.7);
      B[n + 'B' + s].quaternion.setFromAxisAngle(across, k * 1.2);
    });
    const shut = Math.max(0, -open) * much;
    B['thumbB' + s].quaternion.setFromAxisAngle(across, side * shut * 0.35);
    B['thumbC' + s].quaternion.setFromAxisAngle(across, side * shut * 0.5);
  }
}
