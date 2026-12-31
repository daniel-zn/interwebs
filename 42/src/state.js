// The job card, and the world as you have made it so far. No drawing in here.

import { Hand } from './hand.js';
import { DOWN } from './layout.js';
import { ODDITIES } from './script.js';

export const JOBS = [
  { id: 'clock', name: 'Clock on', at: 'clock' },
  { id: 'middles', name: 'Middle: light it', at: 'middles' },
  { id: 'heights', name: 'Heights: put some in', at: 'heights' },
  { id: 'seas', name: 'Seas: fill to taste', at: 'seas' },
  { id: 'shaping', name: 'Shape it. Mind your hands', at: 'shaping' },
  { id: 'air', name: 'Air: pump, then argue', at: 'air' },
  { id: 'growing', name: 'Growing things: sow', at: 'growing' },
  { id: 'moving', name: 'Moving things: let one out', at: 'moving' },
  { id: 'moons', name: 'Moon: choose and hang', at: 'moons' },
  { id: 'gravity', name: 'Gravity: on', at: 'gravity' },
  { id: 'snags', name: 'Walk it. Clear three snags', at: 'dock' },
  { id: 'byhand', name: 'One thing by hand', at: 'dock' },
  { id: 'launch', name: 'Name it. Let it go', at: 'launch' },
];

export const HEIGHTS = [
  { id: 'rolling', name: 'Rolling', note: 'Worn in at the works, so you don’t have to wait.' },
  { id: 'rugged', name: 'Rugged', note: 'Our bestseller, and our most returned.' },
  { id: 'argumentative', name: 'Argumentative', note: 'Two clients have asked for this. They were the same client.' },
];
export const DYES = [
  { id: 'works', name: 'Works Blue', deep: [0.008, 0.055, 0.13], shallow: [0.05, 0.34, 0.42], note: 'The one people mean when they say sea.' },
  { id: 'bottle', name: 'Bottle', deep: [0.006, 0.07, 0.045], shallow: [0.10, 0.42, 0.26], note: 'Named after the bottle. The bottle was a mistake.' },
  { id: 'plum', name: 'Plum', deep: [0.06, 0.012, 0.085], shallow: [0.40, 0.14, 0.36], note: 'Stains. Don’t lean over it.' },
];
export const SHELLS = [
  { id: 'fernlike', name: 'Fernlike', a: [0.055, 0.15, 0.028], b: [0.20, 0.33, 0.05], note: 'Green. Reliable. Slightly pleased with itself.' },
  { id: 'emberwood', name: 'Emberwood', a: [0.24, 0.045, 0.018], b: [0.52, 0.20, 0.035], note: 'Permanent autumn. Saves on sweeping if nobody starts.' },
  { id: 'bluesorts', name: 'Blue Sorts', a: [0.028, 0.075, 0.17], b: [0.12, 0.33, 0.38], note: 'Nobody ordered blue. It keeps coming up.' },
];
export const MOONS = [
  { id: 'plain', name: 'The Plain', note: 'You’ll stop noticing it. That’s how you know it’s good.' },
  { id: 'chipped', name: 'The Chipped', note: 'Dropped once. It sells better.' },
  { id: 'amber', name: 'The Amber', note: 'Matured next to the lamps.' },
  { id: 'pair', name: 'The Pair', note: 'Won’t be separated. We tried it for a week and nobody slept.' },
  { id: 'half', name: 'The Half', note: 'Somebody else has the other one.' },
];
export const SNAGS = ['ticket', 'ladder', 'level'];
export const CURIOS = ['board', 'peg', 'returns', 'buns', 'museum', 'accounts', 'portraits', 'lost', 'airnotice', 'telescope', 'plate', 'incident', 'odds'];
export const SHOTS = 6;

const A = ['Mar', 'Tam', 'Oss', 'Bel', 'Hin', 'Pel', 'Dor', 'Wen', 'Cald', 'Ish', 'Lum', 'Quen', 'Thrum', 'Yar', 'Fenn', 'Nob'];
const B = ['o', 'a', 'er', 'i', 'ow', 'en', 'u', 'ey'];
const C = ['by', 'ria', 'dle', 'mere', 'nock', 'wick', 'lon', 'sey', 'ton', 'ble', 'na', 'ford', 'th', 'x'];
export function suggestName(rnd = Math.random) {
  const pick = (l) => l[Math.floor(rnd() * l.length)];
  const n = pick(A) + pick(B) + pick(C);
  return rnd() < 0.16 ? `Upper ${n}` : rnd() < 0.12 ? `${n} Regis` : n;
}
/** What the whole planet does about six shots: the landing place, and then everywhere else, given time. */
export function settle(sown) {
  const n = SHELLS.map((_, k) => sown.filter((q) => q.shell === k).length), main = n.indexOf(Math.max(...n));
  const other = n.map((c, k) => (k === main ? 0 : c)), next = Math.max(...other) ? other.indexOf(Math.max(...other)) : main;
  return [{ dir: DOWN, shell: main, r: 0.20 }, { dir: [-0.3, -0.35, -0.9], shell: next, r: 1.7 }];
}

export const cleanName = (s) => String(s ?? '').replace(/[^\p{L}\p{N} '’.,!?&-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 24);

export class Shift {
  constructor(seed = 1 + Math.floor(Math.random() * 9999)) {
    this.job = 0; // index of the job you're on
    this.snags = new Set();
    this.seen = new Set();
    this.world = {
      seed, heat: 0, heights: 1, lift: 0, dye: 0, sea: 0, air: 0, cloud: 0.5, sown: [], moon: -1, gravity: false, byhand: false, name: '', hand: [], beast: null, odd: 0,
    };
    this.picked = { heights: false, seas: false, growing: 0, moving: false, moons: false };
  }

  get now() {
    return JOBS[this.job] ?? null;
  }

  is(id) {
    return this.now?.id === id;
  }

  /** True once a job is stamped. */
  done(id) {
    return JOBS.findIndex((j) => j.id === id) < this.job;
  }

  /** Stamp the job you're on. Nothing can be stamped early, late or twice. */
  stamp(id) {
    if (!this.is(id)) return false;
    this.job++;
    return true;
  }

  notice(id) {
    if (!CURIOS.includes(id) || this.seen.has(id)) return false;
    this.seen.add(id);
    return true;
  }

  clearSnag(id) {
    if (!this.is('snags') || !SNAGS.includes(id) || this.snags.has(id)) return false;
    this.snags.add(id);
    if (this.snags.size === SNAGS.length) this.stamp('snags');
    return true;
  }

  sow(dir, shell) {
    const w = this.world;
    if (w.sown.length >= SHOTS) return false;
    w.sown.push({ dir, shell });
    return true;
  }

  /** How the certificate describes it. */
  describe() {
    const w = this.world;
    const wet = w.sea < 0.18 ? 'Mostly dry' : w.sea < 0.45 ? 'More land than sea' : w.sea < 0.75 ? 'More sea than land' : 'Mostly wet';
    const sky = w.cloud < 0.33 ? 'settled' : w.cloud < 0.67 ? 'changeable' : 'unsettled';
    const tally = SHELLS.map((s, i) => [s.name, w.sown.filter((x) => x.shell === i).length]).filter(([, n]) => n);
    return [
      ['Heights', HEIGHTS[w.heights].name],
      ['Seas', `${DYES[w.dye].name}. ${wet}`],
      ['Shaped', Hand.describe(w.hand)],
      ['Weather', `Generally ${sky}`],
      ['Growing', tally.length ? tally.map(([n]) => n).join(', ') : 'Not a thing'],
      ['Moon', MOONS[w.moon]?.name ?? 'None'],
      ['By hand', w.byhand ? 'One small cloud, let go' : 'Pending'],
      ['Client', w.byhand ? 'The same cloud. Delighted' : 'Not known'],
      ['Oddity', ODDITIES[w.odd ?? 0] ?? ODDITIES[0]],
    ];
  }
}
