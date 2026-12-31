// The diagrams in the Companion. Each is handed a pen, and `s`, which knows how long it's been up (`t`), which sentence
// has been got to (`step`), and how far each sentence's part of the drawing has got: s.k(1) runs from 0 to 1 once the
// second sentence starts. Nothing in one waits for anything, so they can be hurried.
import { TAU, clamp, ease, mix, some } from './pen.js';

const { sin, cos, PI, abs, floor, max, min, hypot } = Math;
const stage = (g, id) => g.shift.done(id);

/** A pile of paper seen a little from above. */
const pile = (p, x, y, n, w = 180, k = 1) => {
  for (let i = 0; i < n * k; i++) p.line([[x - w / 2 + sin(i * 9) * 5, y - i * 9], [x + w / 2 + sin(i * 9) * 5, y - i * 9]], { ink: i % 4 ? 'd' : 'a', w: 5 });
};
/** Hills along a line. */
const hills = (x0, x1, y, h, seed = 1, n = 60) => Array.from({ length: n + 1 }, (_, i) => {
  const x = mix(x0, x1, i / n), q = i * 0.31 + seed;
  return [x, y - h * (0.45 + 0.3 * sin(q * 1.3) + 0.2 * sin(q * 2.9 + 1) + 0.12 * sin(q * 6.1))];
});
const FOUND = { cap: [[-22, 0], [-20, -14], [0, -21], [20, -14], [22, 0], [44, 5], [22, 4]], hard: [[-32, 2], [-26, 0], [-22, -20], [0, -30], [22, -20], [26, 0], [32, 2]], sou: [[-46, 16], [-24, -2], [-20, -20], [0, -27], [20, -20], [24, -2], [40, 8]], sun: [[-56, 6], [-24, 0], [-19, -20], [19, -20], [24, 0], [56, 6]], top: [[-34, 2], [-22, 0], [-20, -44], [20, -44], [22, 0], [34, 2]], none: [[-20, -2], [-14, -16], [0, -21], [14, -16], [20, -2]] };

/** Head and shoulders, for the who's who. */
const WHO = {
  dunnock: { hat: 'cap', tag: 'FOREMAN', prop: (p, s) => { p.ring(190, 40, 60, { k: s.k(0) }).ring(190, 40, 16, { k: s.k(0) }); for (let i = 0; i < 5; i++) p.at(190, 40, () => p.line([[0, 16], [0, 60]], { k: s.k(0), w: 5 }), 1, i * TAU / 5 + ease(s.k(2, 3)) * 5); p.dim(s.k(1), () => p.globe(-250, 30, 74, { t: s.t, ink: 't' })); } },
  twite: { hat: 'hard', tag: 'HEIGHTS', prop: (p, s) => { for (let i = 0; i < 5; i++) { const k = (s.t * 0.7 + i / 5) % 1; p.dim(1 - k, () => p.ring(90, 0, 40 + k * 300, { from: -0.5, turn: 1, w: 5, ink: 'r' })); } p.line([[60, 0], [100, -22], [100, 22]], { shut: true, full: 0.4, k: s.k(0) }); for (let i = 0; i < 6; i++) p.dim(s.k(1), () => p.man(-420 + i * 44 + ((s.t * 14) % 44), 190 - i * 14, 44, { walk: s.t * 5 + i, w: 3 })); } },
  smew: { hat: 'sou', tag: 'SEAS', prop: (p, s) => { const l = 150 - 70 * s.k(0, 4); for (const q of [0, 1]) p.curve((u) => [-460 + u * 920, l + q * 22 + sin(u * 26 + s.t * (2 - q)) * 7], { ink: 't', w: 5 - q * 2 }); for (let i = 0; i < 6; i++) { const k = (s.t * 0.8 + i * 0.37) % 1; p.dot((i % 2 ? 44 : -44) + (i - 3) * 6, -60 + k * 170, 5, 't', 1 - k); } p.dim(s.k(1), () => p.ring(250, l - 24, 44, { ink: 'r', w: 14 }).text('NO', 250, l - 24, { px: 26 })); } },
  knot: { hat: 'sun', tag: 'HIGHS', prop: (p, s) => { p.ring(230, -90, 44, { ink: 'a', full: 0.5, k: s.k(0) }); for (let i = 0; i < 12; i++) p.at(230, -90, () => p.line([[60, 0], [84 + 8 * sin(s.t * 3 + i), 0]], { k: s.k(0), w: 5 }), 1, i * TAU / 12 + s.t * 0.15); p.dim(s.k(1), () => { for (let i = 0; i < 3; i++) { const u = clamp(s.u(1) * 0.6 - i * 0.5), x = -430 + u * 260; p.cloud(x - max(0, s.u(1) - 2 - i) * 60, -60 + i * 70, 90, { ink: 'd' }); } }); } },
  ruff: { hat: 'none', tag: 'LOWS', prop: (p, s) => { p.ring(0, -150, 150, { from: PI, turn: PI, k: s.k(0), ink: 'c', w: 5 }); p.line([[-150, -150], [-100, -164], [-50, -150], [0, -164], [50, -150], [100, -164], [150, -150]], { k: s.k(0), ink: 'c', w: 4 }); for (const [a, b, c] of some(46, 5)) { const y = ((b + s.t * (0.9 + c * 0.3)) % 1) * 420 - 210, x = a * 940 - 470; if (abs(x) > 160 || y < -190) p.line([[x, y], [x - 7, y + 22]], { ink: 't', w: 2.5 }); } p.dim(s.k(1), () => p.text('“NO”', 300, 0, { px: 70, ink: 'r', turn: -0.08 })); } },
  pipit: { hat: 'none', tag: 'GROWING THINGS', prop: (p, s) => { p.tree(210, 180, 260, { k: s.k(0, 3), seed: 6 }); p.line([[170, 180], [250, 180], [240, 210], [180, 210]], { shut: true, k: s.k(0) }); const n = floor(s.t * 0.5) % 4; p.text(n < 2 ? '…' : n < 3 ? 'WELL, YES' : '…', -250, -40, { px: 40, ink: n === 2 ? 'c' : 'd' }); } },
  wheatear: { hat: 'cap', tag: 'MOVING THINGS', prop: (p, s) => { p.at(230, 40, () => { for (let i = 0; i < 5; i++) { const h = [70, 104, 116, 100, 0][i], x = -60 + i * 32; if (h) p.line([[x, 40], [x, 40 - h]], { w: 24, k: s.k(0), ink: 'd' }); } p.line([[52, 40], [60, 16]], { w: 24, ink: 'c' }); p.line([[-76, 60], [66, 60], [50, 130], [-60, 130]], { shut: true, full: 0.2, k: s.k(0) }); }); p.dim(s.k(1), () => { const x = -440 + ((s.u(1) * 40) % 330); p.line([[x, 150], [x + 14, 128 + sin(s.t * 6) * 8], [x + 32, 150]], { w: 12 }); p.text('DOING WELL', -290, 190, { px: 24, ink: 'd' }); }); } },
  whinchat: { hat: 'top', tag: 'NIGHT & MOONS', prop: (p, s) => { for (const [a, b, c] of some(60, 8)) p.dot(a * 940 - 470, b * 420 - 210, 1.5 + c * 2.5, 'c', 0.3 + 0.7 * abs(sin(s.t * c * 2 + a * 9))); p.at(-230, -20, () => { p.ring(0, 0, 62, { full: 0.3, ink: 'c', k: s.k(0) }); p.ring(-18, -14, 12, { ink: 'd' }).ring(20, 18, 8, { ink: 'd' }); }, 1, s.t * 0.1); p.dim(s.k(1), () => { for (const x of [200, 280]) p.at(x, 130, () => { p.line([[-24, -20], [-20, 20], [20, 20], [24, -20]], { shut: true, ink: x > 250 ? 'r' : 'a' }); p.ring(30, -2, 11, { from: -1.6, turn: PI, ink: x > 250 ? 'r' : 'a' }); }); }); } },
  stint: { hat: 'cap', tag: 'GRAVITY', flip: true, prop: (p, s) => { p.line([[-470, -205], [470, -205]], { ink: 'd', w: 6 }); for (let i = 0; i < 9; i++) p.at(-400 + i * 100, 40 + sin(s.t * 0.7 + i * 2) * 60, () => (i === 4 ? 0 : p.box(-14, -14, 28, 28, { ink: 'd', w: 3 })), 1, s.t * 0.3 + i); p.dim(s.k(1), () => p.ring(0, -205, 80, { ry: 12, ink: 'r', w: 3 })); } },
  siskin: { hat: 'none', tag: 'APPRENTICE', prop: (p, s) => { p.at(230, 60, () => { p.ring(0, 0, 74, { from: PI, turn: PI, k: s.k(0), ry: 60 }); p.line([[-74, 0], [-66, 30], [66, 30], [74, 0]], { shut: true, k: s.k(0) }); for (let i = 0; i < 3; i++) p.curve((u) => [-30 + i * 30 + sin(u * 6 + s.t * 3 + i) * 7, -70 - u * 50], { ink: 'c', w: 3 }); }); p.dim(s.k(1), () => { p.text('?', -240, -40, { px: 190, ink: 't' }); p.globe(-240, 122, 40, { t: s.t }); }); p.dim(s.k(2), () => p.at(-60, -170, () => p.ring(0, 0, 26, { ink: 'r', full: 0.7 * (floor(s.t * 5) % 2) }))); } },
  dotterel: { hat: 'none', tag: 'ACCOUNTS', prop: (p, s) => { p.box(120, -120, 280, 270, { k: s.k(0) }); for (let i = 0; i < 8; i++) p.dim(s.k(0, 1, i * 0.12), () => p.text(['1 SKY', '1 SEA', 'HILLS', 'LAMPS', 'NAILS', 'WEEKENDS', 'SUNDRIES', 'TOTAL'][i], 140, -94 + i * 32, { px: 24, mid: false, typed: true }).text(['12', '9', '400', '4', '6', '8', '1', 'ALL'][i], 340, -94 + i * 32, { px: 24, mid: false, typed: true, ink: 'a' })); p.dim(s.k(1), () => { p.line([[-440, -190], [-130, -190], [-130 - 60 * s.k(1, 2), -40], [-400, -20]], { shut: true, ink: 't', full: 0.15 }); p.ring(-180, 60, 16, { ink: 'a', full: 0.5 }).text('1p', -140, 60, { px: 26, mid: false }); }); } },
  niece: { hat: 'top', tag: 'PROPRIETOR', prop: (p, s) => { for (let i = 0; i < 7; i++) { const a = -0.62 + i * 0.13; p.globe(sin(a) * 760, 610 - cos(a) * 700, 34, { t: s.t + i, ink: i === 3 ? 'c' : 'd', k: s.k(0, 1, i * 0.15) }); } p.dim(s.k(1), () => p.box(170, 20, 230, 70).text('NAME', 180, 4, { px: 20, ink: 'd', mid: false }).line([[190, 55], [380, 55]], { ink: 'r', w: 5 })); } },
};

/** The odd things, by number: each with something for the second sentence and something for the third. */
const ODD = [
  (p, s) => { for (let i = 0; i < 5; i++) p.tree(-380 + i * 190 + (i > 1 ? 110 : -40), 150, 120, { k: s.k(0, 2), seed: i + 2, ink: 'd' }); p.line([[-60, 150], [-60, -40], [60, -40], [60, 150]], { shut: true, ink: 'r', w: 3, k: s.k(1), full: 0.04 }).text('?', 0, 60, { px: 120, ink: 'r', k: s.k(1) }); p.dim(s.k(2), () => p.man(0 + 170, 150, 100, { face: floor(s.t * 0.8) % 2 ? 1 : -1 })); },
  (p, s) => { for (let i = 0; i < 13; i++) { const a = i * TAU / 13 + s.t * 0.25, q = 26 + (i * 17) % 22, y = -20 + sin(a) * 52; p.at(cos(a) * 270, y, () => p.line([[-q, 6], [-q * 0.6, -q * 0.7], [q * 0.3, -q * 0.8], [q, -4], [q * 0.5, q * 0.6], [-q * 0.5, q * 0.7]], { shut: true, ink: i % 3 ? 'a' : 'c', full: 0.12, k: s.k(0, 0.6, i * 0.08) }), 0.75 + 0.35 * sin(a), a * 0.7); } p.dim(s.k(1), () => p.arrow([0, 40], [0, 130], { ink: 'd' }).text('DOWN', 0, 160, { px: 26, ink: 'd' })); p.dim(s.k(2), () => p.man(-300, 190, 96, { arm: 0.3 }).text('…', -240, 90, { px: 50, ink: 't' })); },
  (p, s) => { p.ring(0, 160, 230, { ry: 30, ink: 't', k: s.k(0), full: 0.15 }); for (const [a, b, c] of some(60, 12)) { const y = 160 - ((b + s.t * (0.35 + c * 0.2)) % 1) * 340; p.dim(s.k(0), () => p.line([[(a - 0.5) * 400, y], [(a - 0.5) * 400, y + 20]], { ink: 't', w: 3 })); } p.dim(s.k(1), () => p.cloud(0, -120, 260, { t: s.t }).arrow([330, 120], [330, -100], { ink: 'c' })); p.dim(s.k(2), () => p.ring(-350, -90, 40, { from: 0.9, turn: 4.4, ink: 'c' }).text('NIGHT', -350, -20, { px: 24, ink: 'd' })); },
  (p, s) => { p.line([[-54, 180], [-34, -110], [34, -110], [54, 180]], { shut: true, k: s.k(0) }); for (let i = 0; i < 3; i++) { const y = 130 - i * 86, w = (q) => 34 + (q + 110) / 290 * 20; p.dim(s.k(0, 1, 0.5), () => p.line([[-w(y), y], [w(y), y], [w(y - 42), y - 42], [-w(y - 42), y - 42]], { shut: true, ink: 'r', full: 0.4, w: 2 })); } p.box(-24, -152, 48, 40, { ink: 'c', k: s.k(0) }).line([[-32, -152], [0, -184], [32, -152]], { shut: true, k: s.k(0) }); const a = s.t * 0.8; p.dim(s.k(0, 1, 1), () => p.line([[0, -132], [cos(a) * 480, -132 + sin(a) * 26 - 30], [cos(a) * 480, -132 + sin(a) * 26 + 30]], { shut: true, ink: 'c', w: 1, full: 0.22 })); p.dim(s.k(1), () => p.ring(-300, 176, 90, { ry: 14, ink: 't', full: 0.2 }).text('SHIPS HIT: 0', -300, 110, { px: 30 })); p.dim(s.k(2), () => p.line([[190, 150], [220, 180], [330, 180], [370, 144]], { shut: true, ink: 'a', full: 0.12 })); },
  (p, s) => { const door = (x, k, o) => p.at(x, 0, () => { p.box(-62, -130, 124, 290, { k, w: 7 }); p.dim(o, () => p.text('›', 0, 10, { px: 120, ink: 't' })); p.line([[-62, -130], [-62 + 124 * (1 - o * 0.8), -130 - o * 24], [-62 + 124 * (1 - o * 0.8), 160 + o * 24], [-62, 160]], { shut: true, ink: 'c', full: 0.12, k }); p.dot(-62 + 124 * (1 - o * 0.8) - 14, 24, 7, 'a'); }); const o = 0.5 + 0.5 * sin(s.t); door(-230 * s.k(2), s.k(0), o * s.k(1)); if (s.step >= 2) { door(230, s.k(2), o); const u = (s.t * 0.35) % 1; p.man(u < 0.5 ? -430 + u * 400 : 230 + (u - 0.5) * 400, 160, 120, { walk: s.t * 6 }); } p.dim(s.k(1) * (1 - s.k(2)), () => { for (const x of [-1, 1]) p.box(x > 0 ? 90 : -290, -130, 200, 290, { ink: 'd', w: 2 }).text('WALL', x * 190, 0, { px: 30, ink: 'd' }).line([[x * 100, 30], [x * 280, -30]], { ink: 'r', w: 6 }); }); },
  (p, s) => { p.line([[-460, 170], [460, 170]], { ink: 'd', w: 6 }).line([[-150, 170], [-150, -110]], { w: 9, k: s.k(0) }).box(-226, -180, 152, 80, { ink: 'r', w: 6, full: 0.2, k: s.k(0) }).text('STOP', -150, -139, { px: 40, k: s.k(0) }); for (let i = 0; i < 1 + (s.step > 1 ? 1 : 0); i++) p.man(-40 + i * 100, 168, 130, { k: s.k(i ? 2 : 0), arm2: i ? 0.4 : 0, face: i ? -1 : 1 }); p.dim(s.k(1), () => { p.globe(280, -30, 110, { t: s.t, ink: 'd' }); p.at(280, -30, () => p.dot(0, -110, 10, 'r'), 1, s.t * 0.3).text('1 OF 1', 280, 120, { px: 26 }); }); p.dim(s.k(2), () => p.text('SINCE WHEN?', 70, -20, { px: 26, ink: 't' })); },
  (p, s) => { const h = (u) => 170 - 130 * Math.exp(-((u - 0.5) ** 2) * 14) * (1 - 0.18 * s.k(2) * max(0, 1 - abs(u - 0.5) * 9)); p.curve((u) => [-470 + u * 940, h(u)], { ink: 'a', k: s.k(0) }); p.at(0, 38 + 22 * s.k(2), () => p.line([[-110, -70], [70, -70], [110, -50], [110, -34], [-110, -34]], { shut: true, ink: 'c', full: 0.25, k: s.k(0) }).line([[-100, -70], [-50, -160], [80, -74]], { ink: 'c', k: s.k(0) }).line([[-90, -34], [-90, 4]], { ink: 'c', w: 7 }).line([[90, -34], [90, 4]], { ink: 'c', w: 7 })); for (let i = 0; i < 4; i++) { const u = (s.t * 0.25 + i / 4) % 1; p.dim(sin(u * PI) * s.k(0), () => p.text('♪', 60 + u * 260, -110 - u * 70 + sin(u * 9) * 14, { px: 42, ink: 't' })); } p.dim(s.k(1) * (1 - s.k(2)), () => { for (let i = 0; i < 4; i++) p.man(-420 + i * 52, 172 - i * 4, 84, { lean: 0.5, walk: s.t * 2 + i, w: 3 }); }); p.dim(s.k(2), () => p.text('♭', -240, 60, { px: 80, ink: 'r' })); },
  (p, s) => { p.line([[-470, 180], [470, 180]], { ink: 'd', w: 5 }).line([[-190, 180], [190, -160]], { w: 12, k: s.k(0) }).line([[-230, 10], [170, 180]], { w: 12, k: s.k(0) }).line([[90, -70], [230, 160]], { w: 9, k: s.k(0) }); p.curve((u) => [mix(-226, 186, u), mix(14, -156, u) + sin(u * PI) * 150], { ink: 'r', w: 16, k: s.k(0, 1.2, 0.6) }); p.dim(s.k(1), () => p.man(-350, 178, 40).tag('ORDINARY', 280, -170, 190, -120, s.k(1))); p.dim(s.k(2), () => { for (let i = 0; i < 4; i++) p.at(-150 + i * 62, 34 + sin(i * 1.05 + 0.3) * 40 + sin(s.t * 3 + i) * 4, () => p.ring(0, 0, 26, { ry: 19, ink: 'c', full: 0.2 }).ring(24, -8, 13, { ink: 'c', full: 0.2 }).curve((u) => [35 + u * 12, -4 + u * 24], { ink: 'c', w: 5 }).line([[-14, 16], [-14, 30]], { ink: 'c', w: 6 }).line([[10, 16], [10, 30]], { ink: 'c', w: 6 })); }); },
];

export const DRAW = {
  // ---------------------------------------------------------------- the book itself
  book(p, s) {
    const o = s.k(0, 1.4), n = 9;
    p.at(0, 20 - 40 * s.k(1), () => {
      for (let i = 0; i < n; i++) {
        const a = mix(0, (i / (n - 1) - 0.5) * 2.5 + sin(s.t + i) * 0.03, o);
        p.line([[0, 110], [sin(a) * 230, 110 - cos(a) * 230]], { ink: i % 2 ? 'a' : 'c', w: 4 });
      }
      for (let i = 0; i < 16; i++) { const a = (i / 15 - 0.5) * 2.4, r = 250 + ((s.t * 40 + i * 37) % 90); p.dim(o * (1 - (r - 250) / 90), () => p.text('ABCDEFGHJKLMNPQR'[i], sin(a) * r, 110 - cos(a) * r, { px: 24, ink: 'a' })); }
      p.line([[-60, 130], [0, 112], [60, 130]], { ink: 'c', w: 8, k: o });
    }, (1 - 0.45 * s.k(1)) * (1 - 0.999 * ease(s.k(3, 0.3))));
    p.dim(s.k(1), () => { for (let i = 0; i < 18; i++) p.at(-420 + i * 24 + (i > 8 ? 408 : 0), 190, () => p.box(0, -120 + (i * 7) % 30, 18, 120 - (i * 7) % 30, { ink: i % 3 ? 'd' : 'a', k: s.k(1, 0.5, i * 0.06), w: 3 }), 1, (i % 5 === 0 ? 0.05 : 0)); });
    if (s.step >= 2) p.dim(s.k(2) * (1 - s.k(3, 0.3)), () => ['WHAT IT IS', 'WHAT IT WAS MEANT TO BE', 'WHOSE FAULT'].forEach((w, i) => p.text(w, 0, -186 + i * 34, { ink: 'atr'[i], px: 28, k: s.k(2, 0.7, i * 0.7) })));
    if (s.step >= 3) p.at(0, -20, () => p.dim(1, () => p.box(-300, -46, 600, 92, { ink: 'r', w: 6, full: 0.12 }).text('IT’S PROBABLY FINE', 0, 2, { ink: 'r', px: 58 })), mix(2.2, 1, ease(s.k(3, 0.35))), -0.06);
  },

  here(p, s) {
    // Half as wide as what's in the picture, in metres, a sentence at a time.
    const W = [2.6, 420, 1.35e7, 5.2e7, 1.5e9, 3e17, 4e27, 2.6], n = min(s.step, 7), a = Math.log(W[max(0, n - 1)]), b = Math.log(W[n]), e = n ? ease(clamp(s.u(n) / (n === 7 ? 5 : 2.6))) : 1, half = Math.exp(mix(a, b, e)), z = 440 / half;
    const thing = (size, f, lo = 3, hi = 5200) => { const q = size * z; if (q > lo && q < hi) p.dim(min(1, (q - lo) / 12, (hi - q) / (hi * 0.5)), () => f(q)); };
    thing(1.8, (q) => { p.man(0, q * 0.5, q, { arm: s.step === 7 ? 0 : clamp(sin(s.t * 3) * 0.5 + 0.5), w: clamp(q / 40, 1.5, 5) }); p.line([[-2 * q, q * 0.5], [2 * q, q * 0.5]], { ink: 'd', w: 3 }); }, 4, 900);
    if (half > 5 && half < 1e6) p.dot(0, 0, 4, 'c');
    thing(600, (q) => { for (const o of [0, 0.03]) p.ring(0, -q * 0.78 + o * q + q * 0.02, q * 0.78, { from: PI / 2 - 0.67, turn: 1.34, w: 5 - o * 60, ink: 'a' }); for (let i = 0; i < 18; i++) { const t = PI / 2 - 0.62 + i * 0.073; p.line([[cos(t) * q * 0.80, -q * 0.78 + sin(t) * q * 0.80 + 0.02 * q], [cos(t) * q * 0.83, -q * 0.78 + sin(t) * q * 0.83 + 0.02 * q]], { ink: 'd', w: 7 }); } }, 8, 2600);
    const R = 6.371e6, slip = 2.65e7;
    for (let i = -1; i <= 2; i++) thing(R * 2, (q) => { const x = i * slip * z, y = (R + 1e6) * z * 1; if (abs(x) - q < 700) (i === 2 ? p.at(x, y, () => p.box(-q * 0.42, -q * 0.42, q * 0.84, q * 0.84, { ink: 'd' })) : p.globe(x, y, q / 2, { t: s.t, ink: i ? 'd' : 'a', full: i ? 0.03 : 0.12 })); }, 5, 3000);
    thing(6.1e7, (q) => { const h = q * 0.44, y = q * 0.02; p.line([[-q * 1.1, -h * 0.55], [q * 1.4, -h * 0.55]], { ink: 'c', w: 4 }).line([[-q * 1.1, h * 0.75], [q * 1.4, h * 0.75]], { ink: 'c', w: 4 }); for (let i = -4; i <= 5; i++) p.line([[i * q * 0.26, -h * 0.55], [i * q * 0.26 + q * 0.13, -h * 0.55 - q * 0.04], [i * q * 0.26 + q * 0.26, -h * 0.55]], { ink: 'd', w: 3 }); void y; }, 30, 2600);
    thing(2e9, (q) => { p.globe(0, q * 0.5 - 0.02 * q, q / 2, { ink: 'd', t: s.t * 0.3, full: 0.10, w: 5 }); for (const [a2, b2] of some(26, 4)) { const t = -PI / 2 + (a2 - 0.5) * 1.2; p.line([[cos(t) * q * 0.5, q * 0.48 + sin(t) * q * 0.5], [cos(t) * q * (0.503 + b2 * 0.006), q * 0.48 + sin(t) * q * (0.503 + b2 * 0.006)]], { ink: 't', w: 3 }); } }, 30, 5200);
    thing(4e17, (q) => { p.dot(-q * 0.42, q * 0.1, max(5, 16), 'r').ring(-q * 0.42, q * 0.1, 30, { ink: 'd', w: 2 }).dot(-q * 0.42 + cos(s.t) * 30, q * 0.1 + sin(s.t) * 30, 5, 'c').text('ITS SUN', -q * 0.42, q * 0.1 + 56, { px: 24 }); p.dot(q * 0.40, -q * 0.12, 18, 'a').text('THE NEXT ONE', q * 0.40, -q * 0.12 + 44, { px: 24 }); const u = (s.t * 0.02) % 1; p.line([[-q * 0.36, q * 0.08], [q * 0.35, -q * 0.105]], { ink: 'd', w: 2 }); p.at(mix(-q * 0.36, q * 0.35, 0.35 + u * 0.3), mix(q * 0.08, -q * 0.105, 0.35 + u * 0.3) - 14, () => p.box(-24, -12, 48, 22, { ink: 'c', w: 3, full: 0.2 }).dot(-14, 12, 5).dot(14, 12, 5).text('9', 0, 0, { px: 18 })); }, 200, 1500);
    if (half > 1e19) p.dim(ease((Math.log10(half) - 20) / 6), () => { const r = some(260, 11); r.forEach(([a2, b2, c], i) => { const q = Math.sqrt(a2) * 210, t = b2 * TAU + s.t * 0.02, x = cos(t) * q * 2.0, y = sin(t) * q; p.dot(x, y, 1.2 + c * 2.6, i % 7 ? 'a' : 't', 0.3 + c * 0.7); if (i < 26) p.curve((u) => [x + cos(u * 7 + i) * u * 14, y + sin(u * 7 + i) * u * 8], { ink: 'c', w: 1.6, n: 14 }); }); p.ring(0, 0, 440, { ry: 210, ink: 'd', w: 3 }); });
    const U = half < 10 ? '' : half < 1e3 ? 'METRES' : 'KILOMETRES';
    if (n && n < 7) p.text(n >= 5 ? (n === 6 ? 'EVERYTHING' : 'A LONG WAY') : `${Math.round((half < 1e3 ? half * 2 : half / 500)).toLocaleString('en-GB')} ${U}`, 0, 196, { px: 26, ink: 'd' });
    if (s.step === 7) p.dim(s.k(7, 1, 4.4), () => p.text('FRIDAY', 0, -150, { px: 44, ink: 'r' }));
  },

  // ---------------------------------------------------------------- the work
  world(p, s) {
    const g = s.game, mid = stage(g, 'middles') || g.out?.on, wet = stage(g, 'seas') || g.out?.on, air = stage(g, 'air') || g.out?.on, green = stage(g, 'growing') || g.out?.on, y = -20 - 50 * s.k(2), r = 160 - 40 * s.k(2);
    p.globe(0, y, r, { k: s.k(0), t: s.t, full: 0.06, lines: 7 });
    p.dim(s.k(1), () => {
      if (mid) p.ring(0, y, r * 0.42, { ink: 'r', full: 0.35 + 0.1 * sin(s.t * 3), k: s.k(1) });
      if (wet) p.ring(0, y, r * 0.99, { ink: 't', w: 8, from: 0.5, turn: 2.2, k: s.k(1) });
      if (green) for (let i = 0; i < 9; i++) p.at(0, y, () => p.line([[-5, -r], [0, -r - 16], [5, -r]], { ink: 't', w: 3 }), 1, -0.9 + i * 0.12);
      if (air) p.ring(0, y, r * 1.12, { ink: 'c', w: 2, k: s.k(1) }).cloud(-r * 0.7, y - r * 0.95, 70, { t: s.t });
    });
    p.dim(s.k(0, 0.7, 0.9) * (1 - s.k(2)), () => { const q = y + r + 26; p.arrow([0, q - 0 + 0], [r, q], { w: 3, k: s.k(0, 0.6, 1) }).arrow([0, q], [-r, q], { w: 3, k: s.k(0, 0.6, 1) }); p.text('12 742 km', 0, q + 26, { px: 30 }); });
    if (s.step >= 2 && s.id !== 'yourworld') for (let i = 0; i < 4; i++) { const w = 120 + i * 90, q = y + r + 46 + i * 26; p.dim(s.k(2, 0.4, i * 0.45), () => p.line([[-w / 2, q + 22], [-w / 2 + 14, q], [w / 2 - 14, q], [w / 2, q + 22]], { shut: true, ink: i === 3 ? 'd' : 'a', w: 4, full: 0.1 })); }
    if (s.step >= 2 && s.id === 'yourworld') for (let i = 0; i < 14; i++) { const a = -1.9 + i * 0.09; p.dim(s.k(2, 0.3, i * 0.2), () => p.ring(cos(a) * r * 1.02, y + sin(a) * r * 1.02 + (i % 2) * 7, 5, { ry: 3, ink: 'c', w: 3 })); }
  },
  size(p, s) {
    p.dim(1 - s.k(3), () => {
      p.globe(-190, 40, mix(150, 96, s.k(0, 2)), { t: s.t, k: s.k(0) });
      p.man(-190, 40 - mix(150, 96, s.k(0, 2)), 74, { arm: s.step ? 1 : 0, k: s.k(0) });
      if (s.step >= 1) for (let i = 0; i < 4; i++) { const u = (s.t * 0.3 + i / 4) % 1; p.dim(sin(u * PI), () => p.text('♪', -160 + u * 160, -100 - u * 80 + sin(u * 9) * 10, { px: 44, ink: 't' })); }
      if (s.step >= 2) { p.globe(230, 20, 70, { t: s.t, k: s.k(2) }); p.man(230, -50, 66, { k: s.k(2) }); for (const [a, w] of [[0.5, 'KEYS'], [1.7, 'OTHER SHOE'], [2.9, 'HAT']]) p.dim(s.k(2, 0.5, 0.7), () => p.tag(w, 230 + cos(a) * 130 + (a > 1.6 ? -20 : 20), 40 + sin(a) * 130, 230 + cos(a) * 70, 20 + sin(a) * 70, s.k(2, 0.8, 0.7))); }
    });
    if (s.step >= 3) { const k = ease(s.k(3, 2.6)), n = 28; for (let j = 0; j <= 6; j++) p.dim(s.k(3), () => { for (const flip of [0, 1]) p.line(Array.from({ length: n + 1 }, (_, i) => { const u = i / n - 0.5, v = j / 6 - 0.5, [a, b] = flip ? [v, u] : [u, v], x = a * 520, y = b * 240 + a * 60, q = hypot(a, b) * 2, t = Math.atan2(b, a); return [mix(x, sin(min(q, 1.4) * 1.9) * cos(t) * 150, k), mix(y, (sin(min(q, 1.4) * 1.9) * sin(t) * 150), k)]; }), { ink: flip ? 'a' : 't', w: 3 }); }); }
  },
  number(p, s) {
    for (const [i, w] of [[-1, '41'], [0, '42'], [1, '43']]) p.dim(s.k(0, 0.6, abs(i) * 0.7) * (i ? 0.55 : 1), () => { p.text(w, i * 330, -50, { px: i ? 110 : 230, ink: i ? 'd' : 'a' }); p.line([[i * 330 - 90, 60], [i * 330 + 90, 60]], { ink: i ? 'd' : 'a', w: 6 }); });
    if (s.step >= 1) for (let i = 0; i < 9; i++) { const u = s.u(1) * 170 - i * 46, home = s.step >= 2 ? max(0, s.u(2) * 130 - i * 46) : 0, x = -520 + min(max(0, u), 470 - i * 46) - home; p.man(x, 186, 70, { walk: (u < 470 - i * 46) || home ? s.t * 7 + i : null, face: home ? -1 : 1, arm: home && i % 2 ? 1 : 0, arm2: home ? 0.4 : 0, lift: home ? abs(sin(s.t * 6 + i)) * 0.6 : 0 }); }
    if (s.step >= 2) p.text('AH', 150, 120, { px: 40, ink: 't', k: s.k(2) });
  },
  middle(p, s) {
    const sh = s.k(3, 1.6), r = mix(170, 60, sh), x = mix(-150, 0, sh), y = mix(0, 36, sh), hot = 1 - 0.9 * sh;
    p.at(x, y, () => {
      p.ring(0, 0, r, { k: s.k(0), full: 0.05 }).ring(0, 0, r * 0.93, { ink: 'd', w: 2, k: s.k(0) }).ring(0, 0, r * 0.55, { k: s.k(0), ink: 'a', full: 0.12 * hot, by: 'r' }).ring(0, 0, r * 0.2, { ink: 'r', k: s.k(0), full: 0.5 * hot });
      for (let i = 0; i < 16; i++) p.at(0, 0, () => p.dim(hot, () => p.curve((u) => [r * (0.24 + u * 0.26), sin(u * 8 + s.t * 4 + i) * 5], { ink: 'r', w: 3, n: 10, k: s.k(1) })), 1, i * TAU / 16);
    });
    p.dim((1 - sh) * s.k(0, 1, 0.8), () => p.tag('IRON', 90, -150, -150 + 20, -20, s.k(0, 0.8, 0.8)).tag('ROCK', 90, -100, -150 + 125, -60, s.k(0, 0.8, 1.2)).dim(1 - s.k(1), () => p.tag('NOT LOOKED AT', 90, 150, -150 + 60, 60, s.k(0, 0.8, 1.6), 'd')));
    if (s.step === 1) p.at(330, 10, () => { p.box(-16, -110, 32, 200, { k: s.k(1) }); const h = 180 * ease(s.k(1, 2)); p.line([[0, 80], [0, 80 - h]], { ink: 'r', w: 16 }); p.text(`${Math.round(5500 * ease(s.k(1, 2)))}°`, 0, 124, { px: 40 }); });
    if (s.step >= 2) p.dim(s.k(2) * (1 - sh), () => { p.line([[210, 100], [280, -10], [320, -10], [390, 100]], { k: s.k(2) }); for (let i = 0; i < 12; i++) { const u = (s.t * 0.7 + i / 12) % 1, a = (i % 5 - 2) * 0.35; p.dot(300 + a * u * 170, -10 - u * 130 + u * u * 120, 6 * (1 - u) + 2, 'r'); } });
    if (s.step >= 3) p.dim(sh, () => { pile(p, 0, 176, 9, 260); });
  },
  weight(p, s) {
    pile(p, 0, 190, 16, 300, s.k(0));
    const y = mix(-260, -34, clamp(s.k(0, 0.7, 0.8) ** 2));
    p.globe(0, y - 6, 84, { ink: 'd', t: 0 }).text('17', 0, y - 6, { px: 40, ink: 'c' });
    if (s.step >= 1) { const q = sin(s.t * 5) * 6; p.man(-290 + q, 190, 110, { arm: 0.5, arm2: 0.5, lean: -0.25 }); p.line([[-262 + q, 112], [-150, 110]], { ink: 'c', w: 5 }); p.dim(s.k(1), () => p.text('REPORT', 0, 160, { px: 26, ink: 'r' })); }
  },
  mountain(p, s) {
    const u = s.step === 0 ? ease(s.k(0, 4)) : 1, m = [[-210, 0], [-150, -60], [-110, -48], [-40, -190], [-12, -170], [20, -226], [70, -120], [104, -132], [170, -40], [210, 0]].map(([x, y]) => [x * (1.25 - 0.25 * u), y * u]);
    p.at(0, 120, () => {
      p.line(m, { ink: 'a', w: 5, full: 0.08 }); p.dim(u, () => p.line([[-30, -186 * u], [-4, -150 * u], [16, -168 * u], [46, -146 * u]], { ink: 'c', w: 3 }));
      for (const q of [-1, 1]) p.at(q * (260 - 50 * u), 0, () => p.box(q > 0 ? 0 : -260, 0, 260, 60, { ink: 'd', full: 0.1 }).dim(1 - s.k(1), () => p.arrow([q * 210, 30], [q * 70, 30], { ink: 'r', w: 6 })));
    });
    if (s.step === 1) { p.text(`${Math.round(4e7 * s.k(1, 1.8)).toLocaleString('en-GB')} YEARS`, -250, -150, { px: 34, ink: 'c' }); p.dim(s.k(1, 0.5, 2), () => p.text('OR 11 MINUTES', 280, -150, { px: 34, ink: 'r' })); p.at(360, -40, () => p.ring(0, 0, 44, {}).line([[0, 0], [44, 0]], { w: 6 }).dot(44, 0, 9), 1, s.t * 4); }
    if (s.step >= 2) { p.man(22, 120 - 226, 58, { k: s.k(2) }); for (const q of [-1, 1]) p.dim(s.k(2, 1, 0.4) * 0.8, () => p.line([[q * 300 - 110, 120], [q * 300, -10], [q * 300 + 90, 120]], { ink: 't', w: 4, k: s.k(2, 1, 0.4) }).line([[22 + q * 14, -164], [q * 290, -20]], { ink: 'c', w: 2 })); p.text('?', 22, 60, { px: 60, ink: 'r', k: s.k(2, 0.4, 1.6) }); }
  },
  sea(p, s) {
    p.at(-60, 30, () => {
      p.globe(0, 0, 160, { k: s.k(0), full: 0.04 });
      for (let i = 0; i < 7; i++) p.curve((u) => { const a = u * 1.9 + i * 0.9, q = 40 + i * 17; return [cos(a) * q * (1 + 0.1 * sin(a * 8)), sin(a) * q]; }, { ink: 'r', w: 2.5, k: s.k(0) * (1 - 0.7 * s.k(0, 2, 1.6)) });
      const l = mix(160, -44, ease(s.k(0, 3.4, 0.8))), h = Math.asin(clamp(l / 160, -1, 1)), pts = [];
      for (let i = 0; i <= 30; i++) { const a = h + (i / 30) * (PI - 2 * h); pts.push([cos(a) * 158, sin(a) * 158]); }
      for (let i = 0; i <= 20; i++) pts.push([mix(-1, 1, i / 20) * cos(h) * 158, l + sin(i * 1.1 + s.t * 3) * 4]);
      if (l < 150) p.line(pts, { ink: 't', full: 0.28, shut: true });
      p.line([[-100, -205], [-20, -205], [-20, -176]], { w: 12, ink: 'c' }); p.line([[-60, -205], [-60, -222]], { w: 8 });
      p.dim(1 - s.k(2), () => p.line([[-20, -170], [-20 + sin(s.t * 20) * 2, l]], { ink: 't', w: 9 }));
    });
    if (s.step >= 1) p.dim(s.k(1), () => { p.box(210, -160, 210, 290, { w: 3 }); p.text('TAP ROTA', 315, -132, { px: 30, ink: 'a' }); ['MON  SMEW', 'TUE  SMEW', 'WED  SMEW', 'THU  SMEW', 'FRI  SMEW', 'SAT  SMEW'].forEach((w, i) => p.text(w, 232, -92 + i * 36, { px: 26, typed: true, mid: false, k: s.k(1, 0.5, 0.4 + i * 0.25) })); });
    if (s.step >= 2) p.at(-150 + sin(s.t * 9) * 8, -150, () => { p.line([[-22, -34], [22, -34], [28, 30], [-28, 30]], { shut: true, ink: 'c', full: 0.15 }).text('S', 0, 0, { px: 30 }); }, 1, 2.5), some(16, 3).forEach(([a, b]) => { const u = (s.t * 0.9 + b) % 1; p.dot(-130 + a * 60, -110 + u * 120, 3, 'c', 1 - u); });
  },
  arm(p, s) {
    const a = s.t * 0.5, tip = [40 + sin(a) * 170 * (1 - s.k(1) * 0.7), 110 + cos(a * 1.7) * 14], el = [170, -90 + sin(a) * 14];
    p.line([[330, -215], el, tip], { ink: 'a', w: 16, k: s.k(0) }).line([[330, -215], el, tip], { ink: 'c', w: 3, k: s.k(0) }); p.ring(...el, 18, { ink: 'c', k: s.k(0) }).ring(...tip, 14, { ink: 'r', full: 0.5, k: s.k(0) });
    p.curve((u) => { const x = -430 + u * 640; return [x, 140 - 26 * sin(u * 9) - 14 * sin(u * 23) - 30 * Math.exp(-(((x - tip[0]) / 50) ** 2))]; }, { ink: 't', w: 5, n: 120, k: s.k(0, 1.6) });
    p.text('1 100 km', 330, -80, { px: 28, k: s.k(0, 0.6, 1) });
    if (s.step >= 1) p.dim(s.k(1) * (1 - s.k(2)), () => { p.ring(-300, 10, 60, { ink: 'c', w: 3 }).curve((u) => [-330 + u * 60, 20 - 9 * sin(u * 9)], { ink: 't' }).line([[-258, 52], [-228, 84]], { w: 8, ink: 'c' }).text('SORRY', -300, -84, { px: 32, ink: 'r', k: s.k(1, 0.6, 1.4) }); });
    if (s.step >= 2) p.at(-260, -40, () => { const w = 230, h = 170, e = []; for (let i = 0; i <= 22; i++) e.push([-w / 2 + (i / 22) * w, -h / 2 - (i % 2) * 9]); for (let i = 0; i <= 16; i++) e.push([w / 2 + (i % 2) * 9, -h / 2 + (i / 16) * h]); for (let i = 22; i >= 0; i--) e.push([-w / 2 + (i / 22) * w, h / 2 + (i % 2) * 9]); for (let i = 16; i >= 0; i--) e.push([-w / 2 - (i % 2) * 9, -h / 2 + (i / 16) * h]); p.line(e, { ink: 'c', w: 3, k: s.k(2), full: 0.08 }); p.dim(s.k(2, 0.5, 0.6), () => p.line(hills(-100, 100, 60, 90, 4), { ink: 'a' }).curve((u) => [-100 + u * 200, 64 + sin(u * 20 + s.t * 2) * 4], { ink: 't' }).text('1ST', 78, -58, { px: 28 })); }, 1, -0.05);
  },
  weather(p, s) {
    const up = (h) => 170 - h * 330;
    p.line([[-420, 170], [-60, 170]], { ink: 'd', w: 6, k: s.k(0) }); p.arrow([-420, 170], [-420, -190], { ink: 'd', w: 3, k: s.k(0) }).text('100 km', -340, -176, { px: 24, ink: 'd', k: s.k(0) });
    some(150, 6).forEach(([a, b, c]) => { const h = mix(b, b ** 7 * 0.9 + 0.01 * c, ease(s.k(0, 1.8, 1.4))); p.dot(-400 + a * 330 + sin(s.t * 2 + c * 20) * 5, up(h) - 4, 4, c > 0.5 ? 't' : 'c', 0.9); });
    if (s.id === 'airnotice') { p.at(220, -20, () => { p.box(-190, -110, 380, 200, { ink: 'c', k: s.k(0), full: 0.06 }); ['AIR:', 'PLEASE STAY', 'WHERE YOU ARE'].forEach((w, i) => p.text(w, 0, -62 + i * 54, { px: 40, ink: i ? 'c' : 'r', k: s.k(0, 0.6, 0.6 + i * 0.4) })); }); if (s.step >= 1) p.text('EXCEPT TUE.', 220, 130, { px: 34, ink: 'r', k: s.k(1), turn: -0.05 }); return; }
    if (s.step >= 1) p.dim(s.k(1), () => { for (const [x, q, w, ink] of [[90, 1, 'WARM', 'r'], [330, -1, 'NOT', 't']]) { for (let i = 0; i < 3; i++) p.curve((u) => { const a = u * 4.6 * q + s.t * 0.8 * q + i * TAU / 3; return [x + cos(a) * (24 + u * 62), -70 + sin(a) * (24 + u * 62)]; }, { ink, w: 4 }); p.text(w, x, -70, { px: 22 }); } });
    if (s.step >= 2) p.dim(s.k(2), () => { p.line([[30, 190], [440, 190]], { ink: 'd', w: 3 }); p.curve((u) => [30 + u * 210, 130 + sin(u * 7) * 22], { ink: 'a', k: s.k(2, 1.2) }); const n = s.k(2, 2, 1.2); p.curve((u) => [240 + u * 200 + sin(u * 61) * 14 * u, 130 + sin(u * 7 + 7) * 22 + sin(u * 93) * 52 * u], { ink: 'r', k: n, n: 90 }); p.line([[240, 70], [240, 190]], { ink: 'c', w: 2 }).text('5 DAYS', 240, 56, { px: 22 }); });
  },
  grow(p, s) {
    p.line([[-460, 170], [460, 170]], { ink: 'd', w: 5, k: s.k(0) });
    p.line([[0, -215], [0, -180]], { ink: 'c' }).line([[-40, -150], [-24, -180], [24, -180], [40, -150]], { shut: true, ink: 'c', full: 0.3 }); p.dim(0.16 + 0.04 * sin(s.t * 7), () => p.line([[-40, -150], [40, -150], [170, 170], [-170, 170]], { w: 0.01, full: 1, shut: true, ink: 'a' }));
    some(18, 9).forEach(([a, b]) => p.dim(1 - s.k(0, 1, 2), () => p.dot(-60 + a * 120, 166 - b * 20, 6, 'd')));
    p.tree(0, 170, 270, { k: s.k(0, 4, 1.4) });
    if (s.step >= 1) for (let i = 0; i < 10; i++) p.tree((i % 2 ? 1 : -1) * (110 + floor(i / 2) * 78), 170, 150 + (i * 53) % 110, { k: s.k(1, 1.6, i * 0.14), seed: i + 2, w: 3 });
    if (s.step >= 2) p.at(-250, -100, () => { p.box(-80, -70, 160, 140, { ink: 'c', full: 0.1, k: s.k(2) }).text('DEADLINE', 0, -40, { px: 28, ink: 'r', k: s.k(2) }); for (let i = 0; i < 7; i++) p.curve((u) => [-90 + i * 30 + sin(u * 8 + i) * 12, 76 - u * 150], { ink: 't', w: 4, k: s.k(2, 1.6, 0.8 + i * 0.12) }); }, 1, 0.04);
  },
  animal(p, s) {
    const g = s.game, a = (s.id === 'beast' ? g.herds?.recipe ?? g.shift.world.beast ?? g.beast?.recipe : g.beast?.recipe) ?? {}, one = s.id === 'beast';
    const body = (x, y, z, r) => p.at(x, y, () => {
      const short = r.legs === 3, L = short ? 42 : 84, legs = r.legs === 0 ? [0] : r.legs === 2 ? [-62, 0, 62] : [-62, 62], N = [10, 46, 104, 178][r.neck ?? 1], w = s.t * 5, ink = 'a';
      for (const [i, q] of legs.entries()) for (const o of [0, PI]) { const h = sin(w + i * 2 + o) * 18; p.line([[q + (o ? 10 : -10), -L], [q + (o ? 10 : -10) + h * 0.5, -L * 0.5], [q + (o ? 10 : -10) + h, -max(0, cos(w + i * 2 + o)) * 10]], { ink: o ? 'd' : ink, w: 9 }); }
      p.ring(0, -L - 34, 92, { ry: r.legs === 0 ? 54 : 44, ink, full: 0.12 });
      const hx = 104 + N * 0.42, hy = -L - 60 - N; p.line([[76, -L - 48], [hx - 18, hy + 14]], { ink, w: r.neck ? 20 : 30 });
      p.ring(hx, hy, 30, { ry: 23, ink, full: 0.2 }).dot(hx + 10, hy - 5, 4, 'c');
      if (r.head === 0) for (const o of [-1, 1]) p.curve((u) => [hx - 8 + o * 8 + u * u * 26 * o, hy - 20 - u * 50], { ink: 'c', w: 6 });
      if (r.head === 1) for (const o of [-1, 1]) p.ring(hx - 12 + o * 12, hy - 46, 11, { ry: 32, ink, full: 0.25, tilt: o * 0.25 });
      if (r.head === 2) p.curve((u) => [hx + 24 + u * 40, hy + 6 + sin(u * 3.4 + sin(s.t * 2) * 0.5) * 54 * u], { ink, w: 12 });
      if (r.head === 3) for (let i = 0; i < 5; i++) p.line([[hx - 14 + i * 5, hy - 18], [hx - 44 + i * 16, hy - 58 - (i % 2) * 12]], { ink: 'r', w: 5 });
      p.curve((u) => [-90 - u * 40, -L - 44 + u * 50 + sin(s.t * 6) * 10 * u], { ink, w: 7 });
      for (let i = 0; i < 9; i++) { const q = -66 + i * 16, h = -L - 34 + ((i * 37) % 40) - 20; if (r.mark === 1) p.dot(q, h, 6, 'c', 0.8); if (r.mark === 2) p.line([[q, -L - 34 - 30], [q + 5, -L - 34 + 22]], { ink: 'c', w: 4 }); if (r.mark === 3 && i % 3 === 0) p.ring(q + 6, h, 17, { ry: 12, ink: 'c', w: 0.01, full: 0.5 }); }
    }, z);
    if (one) {
      const z = [0.75, 1, 1.05, 1.15][a.size ?? 1] * (a.neck === 3 ? 0.8 : 1);
      p.line([[-460, 180], [460, 180]], { ink: 'd', w: 4 }); body(-40, 180, z, a);
      const on = s.step, L = (a.legs === 3 ? 42 : 84) * z, N = [10, 46, 104, 178][a.neck ?? 1];
      if (on === 1) p.tag('LEGS', 250, 130, 20, 180 - L * 0.5, s.k(1)); if (on === 2) p.tag('NECK', 280, -60, 60 + N * 0.2 * z, 180 - L - (50 + N * 0.5) * z, s.k(2)); if (on === 3) p.tag(['HORNS', 'EARS', 'TRUNK', 'CREST'][a.head ?? 1], 280, -130, -40 + (110 + N * 0.42) * z, 180 - L - (70 + N) * z, s.k(3));
      return;
    }
    p.dim(1 - 0.8 * s.k(1), () => { for (let i = 0; i < 5; i++) p.tree(-400 + i * 200, 150, 130, { seed: i + 3, k: s.k(0, 1.4), w: 3 }); });
    if (s.step < 1) body(-520 + ((s.t * 70) % 1100), 170, 0.7, a);
    if (s.step === 1) { const t = s.t * 1.2, c = [cos(t) * 120, 50 + sin(t) * 36]; p.ring(0, 50, 120, { ry: 36, ink: 'd', w: 3 }); p.at(...c, () => { for (let i = 0; i < 3; i++) p.line([[-20 + i * 20, -50], [-24 + i * 24, 0]], { ink: 'a', w: 8 }); p.ring(0, -70, 46, { ry: 24, ink: 'a', full: 0.15 }).ring(48, -94, 15, { ink: 'a' }); }, 1.3); p.text('3', -340, -60, { px: 150, ink: 'r', k: s.k(1) }); }
    if (s.step >= 2) ['DINNER', 'A LIE DOWN', s.step >= 3 ? ['A HAT', 'THE OTHER ONE', 'NEXT DOOR’S', 'A GO'][floor(s.u(3) * 1.4) % 4] : '…'].forEach((w, i) => p.dim(s.k(2, 0.5, i * 0.6), () => p.ring(-300 + i * 300, -10, 100, { ink: i === 2 ? 'r' : 'a', full: 0.08 }).text(String(i + 1), -300 + i * 300, -36, { px: 60, ink: 'd' }).text(w, -300 + i * 300, 30, { px: 26 })));
  },
  night(p, s) {
    const n = 7, prog = s.t * 0.55;
    for (let i = 0; i < n; i++) { const k = clamp(prog - i * 0.55); if (k > 0) p.line([[-450, -170 + i * 56], [mix(-450, 450, k), -170 + i * 56]], { ink: '#1d2a3a', w: 58 }); if (k > 0 && k < 1) p.at(mix(-450, 450, k), -170 + i * 56, () => p.line([[0, -26], [0, 26]], { w: 12, ink: 'c' }).line([[8, 0], [70, -10]], { w: 9, ink: 'a' })); }
    some(70, 2).forEach(([a, b, c]) => { const x = -450 + a * 900, y = -190 + b * 390, i = floor((y + 198) / 56), k = clamp(prog - i * 0.55); if (mix(-450, 450, k) > x) p.dot(x, y, 1.4 + c * 2.6, 'c', 0.35 + 0.65 * abs(sin(s.t * (0.5 + c) + a * 30))); });
    if (s.step >= 2) p.dim(s.k(2), () => p.ring(170, -20, 64, { ry: 40, ink: 'r', w: 3 }).line([[150, -40], [170, -4], [196, -30]], { ink: 'd', w: 16 }).tag('AN ELBOW', 250, 110, 200, 14, s.k(2, 0.8, 0.4)));
  },
  gravity(p, s) {
    const out = s.step === 2 ? ease(s.k(2, 2.4)) : 0, z = 1 - 0.72 * out, m = 90;
    if (s.step < 3) p.at(0, -30, () => { const dip = (x, y) => { const q = hypot(x, y * 1.7); return y + m * 2.4 / (1 + (q / 70) ** 1.6); }; for (let i = -7; i <= 7; i++) { p.curve((u) => { const x = -560 + u * 1120, y = i * 26; return [x, dip(x, y) * 0.62 + 30]; }, { ink: 'd', w: 2.5, n: 60, k: s.k(0, 1.2) }); p.curve((u) => { const y = -190 + u * 380, x = i * 78; return [x, dip(x, y) * 0.62 + 30]; }, { ink: 'd', w: 2.5, n: 30, k: s.k(0, 1.2) }); } p.globe(0, 84, 62, { t: s.t, k: s.k(0) }); const a = s.t * 1.1; p.dot(cos(a) * 230, 60 + sin(a) * 70, 12, 'c'); }, z);
    if (s.step === 1) p.dim(s.k(1), () => p.at(330, -90, () => { p.box(-70, -80, 140, 160, { ink: 'c', full: 0.15 }); p.ring(0, 14, 30, { ink: 'a', w: 4 }).line([[-28, 0], [-24, -34], [-8, -14]], { w: 4 }).line([[28, 0], [24, -34], [8, -14]], { w: 4 }).dot(-10, 10, 4).dot(10, 10, 4).line([[-6, 24], [0, 28], [6, 24]], { w: 3 }); p.box(-16, -96, 32, 26, { ink: 'r', full: 0.8 }); }, 1, sin(s.t * 2) * 0.02).text('1 – 0', 330, 60, { px: 40, ink: 'r', k: s.k(1, 0.5, 1) }));
    if (s.step === 2) p.arrow([20, 0], [440, 0], { k: s.k(2, 2.4), ink: 't' }).line([[448, -150], [448, 150]], { ink: 'c', w: 6, k: s.k(2, 1, 1.6) }).text('EDGE', 380, 176, { px: 28, k: s.k(2, 0.5, 2.2) });
    if (s.step >= 3) { p.ring(-190, 0, 100, { ry: 60, ink: 'c', w: 6, k: s.k(3) }).ring(-190, 0, 36, { ink: 'a', full: 0.4, k: s.k(3) }).dot(-190, 0, 15, 'c'); for (let i = 0; i < 4; i++) { const u = (s.t * 0.5 + i / 4) % 1; p.dim(sin(u * PI), () => p.arrow([-80 + u * 190, 0], [-40 + u * 190, 0], { ink: 't', w: 5 })); } p.box(180, -90, 230, 170, { ink: 'a', full: 0.08, k: s.k(3) }).box(204, -70, 182, 110, { ink: 'c', w: 3, k: s.k(3) }); p.at(295, -16, () => p.ring(0, 0, 20, { ry: 12, w: 2 }).dot(0, 0, 4), 1); }
  },
  car(p, s) {
    const x = s.step === 1 ? -220 : 0;
    p.line([[x, -215], [x, -110]], { ink: 'd', w: 4 });
    p.at(x + sin(s.t) * 3, 0, () => { p.box(-110, -110, 220, 200, { k: s.k(0), full: 0.06, w: 6 }).box(-76, -80, 100, 80, { ink: 't', full: 0.12, k: s.k(0) }).line([[-96, 90], [96, 90]], { ink: 't', w: 9, k: s.k(0) }); p.at(66, 50, () => p.line([[0, 0], [0, -64]], { ink: 'r', w: 8 }).dot(0, -68, 11, 'r'), 1, sin(s.t * 0.9) * 0.4); });
    p.dim(1 - s.k(1), () => p.tag('LEVER', 200, 0, 70, -10, s.k(0, 0.7, 0.8)).tag('WINDOW', 200, -90, 20, -60, s.k(0, 0.7, 1.4)).tag('BRAKE (SEE NOTE)', 200, 110, 112, 92, s.k(0, 0.7, 2), 'd'));
    if (s.step === 1) { const k = s.k(1, 5), n = floor(10 ** (k * 7.4)); p.text(`${n.toLocaleString('en-GB')}`, 180, -30, { px: 68, ink: 'a' }).text('KM AN HOUR', 180, 34, { px: 28 }); p.line(hills(-60, 440, 200, 20 + 100 * (1 - k), 3), { ink: 't' }); for (let i = 0; i < 9; i++) p.line([[-440, -190 + ((i * 53 + s.t * (60 + 900 * k)) % 390)], [-440, -190 + ((i * 53 + s.t * (60 + 900 * k)) % 390) + 10 + 60 * k]], { ink: 'd', w: 3 }); }
    if (s.step >= 2) { p.dim(s.k(2), () => { p.man(-30, 86, 120, { hat: 1 }); for (let i = 0; i < 7; i++) p.line([[-90 + i * 30, 100], [(-90 + i * 30) * 2.6, 205]], { ink: 'd', w: 2 }); p.globe(0, 420, 260, { ink: 't', t: s.t }); p.text('OH', 170, -10, { px: 44, ink: 'c', k: s.k(2, 0.3, 1.2) }); }); }
  },
  wire(p, s) {
    p.curve((u) => [mix(330, -330, u) + sin(u * PI) * 60, mix(-130, 130, u)], { ink: 'a', w: 4, k: s.k(0, 2) }); const u = (s.t * 0.13) % 1; p.box(mix(330, -330, u) + sin(u * PI) * 60 - 16, mix(-130, 130, u) - 14, 32, 28, { ink: 'c', full: 0.3 });
    p.line([[230, -110], [440, -110]], { ink: 'd', w: 8, k: s.k(0) }).ring(-330, 620, 480, { ink: 'd', from: -PI / 2 - 0.5, turn: 1.0, k: s.k(0) }).text('1 000 km', 40, 40, { px: 32, k: s.k(0, 0.6, 1.4) });
    if (s.step >= 1) p.man(370, -114, 84, { arm: 0.9, k: s.k(1) }).man(-380, 142, 84, { arm: 0.9, k: s.k(1), turn: PI }).text('TOP!', 430, -190, { px: 30, ink: 'r', k: s.k(1, 0.3, 1) }).text('NO, TOP!', -370, 30, { px: 30, ink: 'r', k: s.k(1, 0.3, 1.8) });
  },
  launch(p, s) {
    const go = s.step === 0 ? max(0, s.t - 1.8) : s.step >= 2 ? 0 : 0, d = go * go * 26, sl = 0.28;
    if (s.step < 1) { p.line([[-460, 60], [460, 60 + 920 * sl * 0.5]], { ink: 'd', w: 6, k: s.k(0) }); const x = -190 + d, y = 60 + (x + 460) * sl * 0.5; if (s.step === 0) { p.globe(x, y - 112, 108, { t: d / 40, k: s.k(0) }); p.at(-80, 112 + min(1, go) * -30, () => p.line([[0, 0], [54, 0], [54, -44]], { shut: true, ink: 'r', full: 0.4 }), 1, go * 2).man(20, 128, 92, { arm: go ? 0.2 : 0.9, arm2: 0.2, face: -1 }); } }
    if (s.step === 1) { for (let i = 0; i < 40; i++) { const gone = i > 2 && s.u(1) > 0.5 + i * 0.035; p.at(-370 + (i % 10) * 82, -150 + floor(i / 10) * 70, () => p.dim(gone ? 0.13 : 1, () => p.line([[0, 0], [44, 0], [44, -36]], { shut: true, ink: 'a', full: 0.2 }))); } p.dim(s.k(1, 0.5, 2.4), () => p.at(300, 170, () => p.line([[-60, 0], [60, 0], [40, -40], [-40, -40]], { shut: true, ink: 'r', full: 0.15 }).line([[-52, -14], [-20, -22], [10, -12], [46, -22]], { ink: 't' }).text('LUNCH', 0, 26, { px: 24 }))); }
    if (s.step >= 2) { const u = s.u(2); p.globe(-560 + u * 260, -70, 100, { t: s.t * 3 }); for (let i = 0; i < 9; i++) p.man(-400 + i * 100, 190, 96, { lift: clamp((-560 + u * 260 - (-430 + i * 100)) / 90) * (0.7 + 0.4 * abs(sin(s.t * 3 + i))), arm: clamp((-560 + u * 260 - (-430 + i * 100)) / 90) * 0.95 }); }
  },

  // ---------------------------------------------------------------- along the gallery
  clock(p, s) {
    p.ring(-190, -10, 140, { k: s.k(0), w: 6, full: 0.05 }); for (let i = 0; i < 12; i++) p.at(-190, -10, () => p.line([[0, -126], [0, -112]], { k: s.k(0) }), 1, i * TAU / 12);
    p.at(-190, -10, () => p.line([[0, 0], [0, -70]], { w: 8 }), 1, s.t * 0.1 + 4).at(-190, -10, () => p.line([[0, 0], [0, -104]], { w: 5, ink: 'c' }), 1, s.t * 1.2);
    const l = ((s.t * 90) % 330); p.box(20, -44, 40, 88, { ink: 'c', k: s.k(0) }); p.line([[60, 0], [60 + l, 0]], { ink: 't', w: 44 }); if (l > 170) p.text('8 HOURS', 60 + l - 80, 0, { px: 28, ink: '#0b0a08' });
    if (s.step >= 1) { p.curve((u) => { const a = u * 26, r = 14 + u * 74; return [290 + cos(a) * r, 130 + sin(a) * r * 0.5]; }, { ink: 'r', w: 5, n: 160, k: s.k(1, 2) }); p.text('16 HOURS. SEE LETTER', 290, 196, { px: 24, k: s.k(1, 1, 1) }); }
  },
  returns(p, s) {
    const belt = 120; p.line([[-460, belt], [460, belt]], { ink: 'd', w: 6, k: s.k(0) }); for (let i = 0; i < 12; i++) p.ring(-430 + i * 78, belt + 18, 14, { ink: 'd', w: 3, k: s.k(0) });
    if (s.step === 0) for (let i = 0; i < 9; i++) { const back = i === 6, u = s.t * 60, x = back ? mix(-420 + i * 100, -520, clamp(s.k(0, 3, 1.4))) : -420 + i * 100 + max(0, u - 70) * 2.2; p.globe(x, belt - 42, 38, { ink: back ? 'r' : 'a', t: s.t }); }
    if (s.step === 1) { p.at(0, belt - 104, () => { p.ring(0, 0, 100, { ink: 'r', full: 0.08 }); p.ring(-34, 62, 16, { ink: 'c' }).ring(34, 62, 16, { ink: 'c' }).line([[-30, 24], [0, 38], [30, 24]], { ink: 'c' }); p.text('THIS WAY UP', 0, -30, { px: 26, turn: PI }).arrow([0, -44], [0, -8], { ink: 'c' }); }); p.text('“CHANGED OUR MINDS”', -300, -170, { px: 28, k: s.k(1) }); }
    if (s.step === 2) p.globe(0, belt - 104, 100, { t: s.t * 4, ink: 'a' }).at(150, -40, () => p.box(-20, -34, 190, 60, { ink: 'c', full: 0.12 }).text(floor(s.u(2) * 1.3) % 2 ? 'SOMEWHERE' : 'ELSEWHERE', 74, -4, { px: 28 }), 1, 0.05);
    if (s.step >= 3) { p.dim(s.k(3), () => { p.box(-330, -180, 240, 300, { ink: 'a', w: 5 }).line([[-290, 120], [-290, -90], [-200, -90], [-200, 120]], { ink: 'c' }).dot(-216, 20, 6); p.man(-20, 116, 130, { arm: 0.6 }); p.box(130, -150, 270, 240, { ink: 'd' }).line([[130, -20], [280, -20], [280, -150]], { ink: 'd' }).text('KITCHEN', 205, -84, { px: 28, ink: 't' }); p.curve((u) => [40 + u * 160, 30 - sin(u * PI) * 70], { ink: 't', w: 4, k: s.k(3, 1.4, 0.8) }); }); }
  },
  bun(p, s) {
    const bun = (x, y, r, k = 1) => p.at(x, y, () => { p.ring(0, 0, r, { from: PI, turn: PI, ry: r * 0.82, k }); p.line([[-r, 0], [-r * 0.9, r * 0.36], [r * 0.9, r * 0.36], [r, 0]], { k, shut: true, full: 0.12 }); for (let i = 0; i < 6; i++) p.dim(k, () => p.dot(-r * 0.5 + i * r * 0.2, -r * 0.4 - (i % 3) * r * 0.12, r * 0.045, 'c')); });
    if (s.step === 0) for (let i = 0; i < 5; i++) { p.globe(-360 + i * 180, 60, 58, { t: s.t, ink: 'd', k: s.k(0, 0.6, i * 0.3) }); if (s.k(0, 0.5, 0.7 + i * 0.3)) bun(-360 + i * 180, -44, 40, s.k(0, 0.5, 0.7 + i * 0.3)); for (let j = 0; j < 4; j++) p.man(-400 + i * 180 + j * 26, 190, 46, { k: s.k(0, 0.4, 2 + j * 0.1), w: 2.5 }); }
    if (s.step === 1) { bun(-200, 60, 130); for (let i = 0; i < 14; i++) p.at(-200, 0, () => p.line([[170, 0], [205 + 10 * sin(s.t * 4 + i), 0]], { ink: 'c', w: 4, k: s.k(1) }), 1, -PI + i * PI / 13); p.ring(240, 0, 110, { ink: 't', k: s.k(1) }).at(240, 0, () => p.line([[0, 0], [0, -84]], { ink: 't', w: 5 })).at(240, 0, () => p.line([[0, 0], [0, -56]], { ink: 'c', w: 7 }), 1, -TAU / 12); }
    if (s.step >= 2) { p.line([[-430, -120], [430, -120]], { w: 18, ink: 'a' }).line([[-330, -120], [-330, 180]], { w: 16, ink: 'a' }).line([[330, 180], [330, 74]], { w: 16, ink: 'a' }); p.dim(1, () => bun(330, 40, 62)); p.line([[330, -6], [330, -110]], { w: 16, ink: 'a' }); p.globe(0, -170, 48, { t: s.t }); p.tag('HOLDING', 180, 130, 290, 60, s.k(2, 0.7, 0.5)); }
  },
  plum(p, s) {
    p.ring(0, 40, 150, { from: PI, turn: PI, ry: 210, ink: 'c', k: s.k(0) }).line([[-150, 40], [-150, 120], [150, 120], [150, 40]], { ink: 'c', k: s.k(0) }).box(-190, 120, 380, 50, { full: 0.1, k: s.k(0) }).text('No. 1', 0, 146, { px: 30, k: s.k(0) }); p.line([[70, -110], [104, -30]], { ink: 'c', w: 6, k: s.k(0) });
    p.globe(0, 56, 58, { t: s.t * 0.4 }); p.dim(s.k(0, 0.5, 1), () => p.ring(-22, 40, 11, { ry: 15, ink: 'd', w: 3 }).ring(14, 72, 11, { ry: 15, ink: 'd', w: 3 }));
    if (s.step >= 1) { const b = sin(s.t * 1.6) * 2; p.dim(s.k(1), () => { p.curve((u) => [-70 + u * 126, -6 - sin(u * PI) * (16 + b) + u * 4], { ink: 't', w: 15 }); p.ring(62, -10, 14, { ry: 10, ink: 't', full: 0.5 }).line([[58, -12], [68, -12]], { ink: '#0b0a08', w: 3 }).curve((u) => [-70 - u * 40, -4 + u * u * 34], { ink: 't', w: 8 }); for (let i = 0; i < 3; i++) { const u = (s.t * 0.35 + i / 3) % 1; p.dim(sin(u * PI), () => p.text('z', 84 + u * 60, -34 - u * 70, { px: 24 + u * 22 })); } }); }
    if (s.step >= 2) for (let i = 0; i < 5; i++) p.at(-300 + i * 0, -120 + i * 56, () => { const q = []; for (let j = 0; j < 10; j++) { const a = -PI / 2 + j * PI / 5, r = j % 2 ? 10 : 24; q.push([cos(a) * r, sin(a) * r]); } p.line(q, { shut: true, ink: 'a', full: 0.7, k: s.k(2, 0.4, i * 0.2) }); });
  },
  bill(p, s) {
    const l = 380 * ease(s.k(0, 3)); p.at(-160, -205, () => { p.line([[-120, 0], [-120, l], [120, l], [120, 0]], { ink: 'c', w: 4 }); const w = ['HILLS', 'SEA (1)', 'LIDS', 'SKY, BLUE', 'NIGHTS', 'STRING', 'VAT', 'WHAT YOU’VE GOT']; w.forEach((q, i) => { if (l > 40 + i * 42) p.text(q, -104, 26 + i * 42, { px: 24, typed: true, mid: false, ink: i === 7 ? 'r' : 'c' }); }); });
    if (s.step >= 1) for (let i = 0; i < 9; i++) { const u = clamp(s.u(1) * 1.4 - i * 0.18), y = mix(-240, 130 - (i % 3) * 16, u * u); p.ring(180 + floor(i / 3) * 84, y, 34, { ry: 12, ink: 'a', full: 0.3 }); if (u >= 1) for (let j = 0; j < 2; j++) { const q = (s.t * 0.6 + j / 2 + i * 0.1) % 1; p.dot(160 + floor(i / 3) * 84 + j * 40, y + 12 + q * 40, 4, 't', 1 - q); } }
    if (s.step >= 2) p.dim(s.k(2), () => p.ring(-90, 120, 54, { ink: 't', w: 7, k: s.k(2, 1) }).ring(-90, 120, 47, { ink: 't', w: 2, k: s.k(2, 1) }).tag('SIGNATURE?', 90, 20, -40, 96, s.k(2, 0.7, 0.8)));
  },
  client(p, s) {
    const known = stage(s.game, 'launch');
    if (!known) { p.box(-180, -110, 360, 220, { ink: 'c', k: s.k(0), full: 0.06 }).line([[-180, -110], [0, 20], [180, -110]], { ink: 'c', k: s.k(0) }); for (let i = 0; i < 9; i++) { const u = (s.t * 0.5 + i / 9) % 1; p.dot(-160 + i * 40, 114 + u * u * 90, 6 * (1 - u) + 2, 't'); } p.dim(s.k(0, 0.6, 1), () => p.ring(110, 60, 30, { ink: 't', w: 5 })); if (s.step >= 1) p.text('“SURPRISE US”', 0, -160, { px: 40, ink: 'a', k: s.k(1) }).text('IT DEPENDS ON THE WIND', 0, 190, { px: 28, ink: 'd', k: s.k(1, 1, 1.4) }); return; }
    p.globe(0, 420, 330, { t: s.t, ink: 'a' }); p.cloud(0, -60 + sin(s.t * 1.2) * 8, 210, { t: s.t }); p.dot(-24, -66 + sin(s.t * 1.2) * 8, 6).dot(24, -66 + sin(s.t * 1.2) * 8, 6); if (s.step >= 1) for (let i = 0; i < 12; i++) { const u = (s.t * 0.8 + i * 0.37) % 1; p.line([[-70 + i * 12, -10 + u * 100], [-72 + i * 12, 4 + u * 100]], { ink: 't', w: 3 }); }
  },
  frames(p, s) {
    for (let i = 0; i < 6; i++) p.at(-330 + (i % 3) * 330, -95 + floor(i / 3) * 200, () => { p.box(-120, -82, 240, 164, { ink: 'a', w: 7, k: s.k(0, 0.6, i * 0.15) }); p.dim(s.k(0, 0.6, 0.4 + i * 0.15), () => p.globe(0, 0, 58, { t: s.t + i * 3, ink: i % 2 ? 't' : 'c', w: 3 })); if (s.step >= 1) some(12, i + 1).forEach(([a, b, c]) => { const q = a * TAU, r = b * 52; p.dot(cos(q) * r, sin(q) * r, 2.6, 'r', c > (s.u(1) * 0.3) % 1 ? 0 : 1); }); });
  },
  shelf(p, s) {
    for (const y of [-60, 110]) p.line([[-440, y], [440, y]], { ink: 'a', w: 9, k: s.k(0) });
    p.dim(s.k(0, 0.6, 0.5), () => { p.at(-340, -60, () => p.line([[-30, 0], [-34, -50], [-26, -96], [-14, -54], [-10, -106], [0, -56], [6, -104], [14, -52], [24, -86], [28, -40], [46, -52], [34, 0]], { shut: true, ink: 'c', full: 0.08 })); p.box(-200, -170, 80, 110, { ink: 't', full: 0.1 }).curve((u) => [-190 + u * 60, -110 + sin(u * 20 + s.t * 8) * 16 * sin(u * PI)], { ink: 'c', w: 3 }).text('ECHO', -160, -34, { px: 20, ink: 'd' }); p.line(hills(230, 420, -62, 60, 7, 24), { ink: 'a' }); });
    if (s.step >= 1) p.dim(s.k(1), () => p.at(-10, 110, () => { p.box(-90, -34, 180, 34, { ink: 'r', full: 0.2 }).box(-84, -66, 168, 32, { ink: 'r', full: 0.2 }); p.line([[-90, -24], [90, -24]], { ink: 'c', w: 3 }).line([[-84, -56], [84, -56]], { ink: 'c', w: 3 }).tag('BACK SOON', 170, -110, 60, -60, s.k(1, 0.7, 0.6)); }));
    if (s.step >= 2) p.at(-300, 110, () => p.dim(1 - s.k(2, 1.2, 1.4), () => p.line([[0, 0], [0, -100]], { ink: 'c', k: s.k(2) }).ring(0, -100, 60, { from: PI, turn: PI, ink: 'c', k: s.k(2) }).line([[-60, -100], [60, -100]], { ink: 'c', k: s.k(2) })), 1, 0.5 * s.k(2, 2, 1));
  },
  counter(p, s) {
    p.box(-300, -120, 600, 210, { ink: 'c', w: 6, k: s.k(0), full: 0.05 }).text('DAYS SINCE LAST INCIDENT', 0, -84, { px: 34, k: s.k(0) }); const n = floor(s.t * 0.7), f = (s.t * 0.7) % 1; p.box(-70, -50, 140, 120, { ink: 'a' }).text(String([3, 2, 1, 0, 0, 3][n % 6]), 0, 12, { px: 110 * (f < 0.08 ? f / 0.08 : 1), ink: 'a' });
    if (s.step >= 1) p.text('INCIDENT → OCCURRENCE → TRADITION', 0, 150, { px: 32, ink: 'r', k: s.k(1, 3) });
  },
  scope(p, s) {
    p.at(-190, 0, () => p.line([[-190, 26], [60, 40], [60, -40], [-190, -26]], { shut: true, k: s.k(0), full: 0.08, w: 5 }).line([[60, 48], [150, 60], [150, -60], [60, -48]], { shut: true, k: s.k(0), w: 5, full: 0.08 }).line([[-40, 40], [-90, 200]], { k: s.k(0), w: 8 }).line([[-40, 40], [20, 200]], { k: s.k(0), w: 8 }), 1, -0.12 + sin(s.t * 0.5) * 0.02);
    const b = 26 + 90 * ease(s.k(0, 2, 1)); p.at(300, -40, () => p.ring(0, 0, b, { ink: 'r', full: 0.12 }).text('!', 0, 0, { px: b * 1.4, ink: 'r' }));
    if (s.step >= 1) { p.man(150, 196, 110, { k: s.k(1) }); for (let i = 0; i < 3; i++) p.ring(172 + i * 22, 70 - i * 26, 6 + i * 5, { ink: 'c', w: 3, k: s.k(1, 0.4, 0.5 + i * 0.3) }); }
  },
  oke(p, s) {
    if (s.step === 0) { p.line([[-240, 60], [240, 60]], { w: 9, k: s.k(0) }).line([[-200, 60], [-200, 200]], { w: 7, k: s.k(0) }).line([[200, 60], [200, 200]], { w: 7, k: s.k(0) }); p.globe(-20, 0, 56, { t: s.t }); p.man(-330, 200, 170, { arm: 0.5 }); p.at(150, 36, () => p.line([[-30, -40], [30, -40], [24, 22], [-24, 22]], { shut: true, ink: 'c' }).ring(38, -10, 14, { ink: 'c' })); p.text('MOVE THAT', 330, -110, { px: 40, ink: 'r', k: s.k(0, 0.4, 1.6) }); }
    if (s.step === 1) { const r = 40 + 500 * ease(s.k(1, 2.2)) ** 2; p.dim(1 - 0.75 * s.k(1, 2.2), () => p.box(-150, -60, 300, 220, { ink: 'c' }).line([[-180, -60], [0, -170], [180, -60]], { ink: 'c' })); p.globe(0, 60 + r * 0.6, r, { t: s.t }); if (s.k(1, 0.1, 2)) p.at(-120, -70, () => p.box(-50, -40, 100, 70, { ink: 'c', full: 0.15 }).line([[-60, -40], [0, -80], [60, -40]], { ink: 'c' }).text('KITCHEN', 0, 50, { px: 22 }), 1, -0.3); }
    if (s.step >= 2) { p.box(-90, -180, 180, 350, { ink: 'a', w: 7 }); p.line([[-90, -180], [20, -150], [20, 200], [-90, 170]], { shut: true, ink: 'a', w: 5, full: 0.1 }); p.dim(0.25, () => p.line([[20, -150], [90, -180], [90, 170], [20, 200]], { shut: true, full: 1, ink: 'c', w: 0.01 })); p.text('IN', 250, 0, { px: 100, ink: 't', k: s.k(2) }); p.arrow([190, 0], [110, 0], { ink: 't', k: s.k(2, 0.5, 0.5) }); }
  },
  notices(p, s) {
    p.box(-430, -190, 860, 390, { ink: 'a', w: 8, k: s.k(0) }); some(11, 4).forEach(([a, b, c], i) => p.at(-340 + (i % 4) * 226, -120 + floor(i / 4) * 126, () => p.dim(s.k(0, 0.4, i * 0.1), () => { p.box(-80, -44, 160, 88, { ink: 'd', w: 3 }).dot(0, -40, 5, 'r'); p.text(['BICYCLE', 'RE: BICYCLE', 'BICYCLE?', 'NOT A BICYCLE', 'BICYCLE', 'BELL, FOR BICYCLE', 'BICYCLE (HALF)', 'WHOSE BICYCLE', 'SWAP: BICYCLE', 'BASSES WANTED', 'STILL BICYCLE'][i], 0, 4, { px: 18, typed: true, ink: i === 9 ? 't' : 'c' }); }), 1, (a - 0.5) * 0.16 + b * 0 + c * 0));
    if (s.step >= 1) { const x = -560 + ((s.u(1) * 150) % 1150); p.at(x, 130, () => { for (const o of [-44, 44]) { p.ring(o, 0, 32, { ink: 'c' }); for (let i = 0; i < 4; i++) p.at(o, 0, () => p.line([[-32, 0], [32, 0]], { ink: 'c', w: 1.5 }), 1, s.t * 6 + i * PI / 4); } p.line([[-44, 0], [-16, -46], [30, -46], [0, 0], [-44, 0]], { ink: 'r', w: 5 }).line([[0, 0], [-20, -58]], { ink: 'r', w: 5 }).line([[44, 0], [26, -66], [44, -72]], { ink: 'r', w: 5 }).line([[-32, -58], [-8, -58]], { ink: 'r', w: 7 }); }); }
  },
  hat(p, s) {
    p.line([[-60, -150], [60, -150]], { w: 12, k: s.k(0) }).line([[0, -150], [0, -100], [18, -84]], { w: 10, k: s.k(0) }).text('OKE', 0, -186, { px: 34, k: s.k(0) });
    p.at(10, 20, () => p.line([[-150, 20], [-74, 0], [-66, -96], [66, -96], [74, 0], [150, 20]], { w: 6, shut: true, full: 0.1, k: s.k(0) }).line([[-72, -20], [72, -20]], { ink: 'r', w: 12, k: s.k(0) }), 1, sin(s.t * 0.8) * 0.02);
    for (let i = 0; i < 3; i++) { const u = (s.t * 0.4 + i / 3) % 1; p.dot(-90 + i * 90, 50 + u * u * 150, 6 * (1 - u * 0.5), 't', 1 - u); }
    if (s.step >= 1) p.text('BACK SOON', 0, 180, { px: 46, ink: 'd', k: s.k(1, 4) });
  },
  person(p, s) {
    const w = WHO[s.id] ?? WHO.dunnock, b = sin(s.t * 1.3) * 3;
    w.prop(p, s);
    p.at(0, w.flip ? -30 : 0, () => {
      p.line([[-120, 200], [-112, 120], [-60, 84], [-24, 72], [24, 72], [60, 84], [112, 120], [120, 200]], { k: s.k(0), full: 0.12, w: 5 });
      p.line([[-24, 72], [0, 104], [24, 72]], { ink: 'c', w: 3, k: s.k(0) });
      p.ring(0, 6 + b, 54, { ry: 66, k: s.k(0), full: 0.10, w: 5 });
      const blink = s.t % 3.7 < 0.14 ? 0.15 : 1; for (const x of [-20, 20]) p.at(x, 2 + b, () => p.ring(0, 0, 4.5, { ry: 5.5 * blink, ink: 'c', full: 1, w: 2 }));
      p.line([[0, 8 + b], [-5, 24 + b], [4, 25 + b]], { ink: 'c', w: 3, k: s.k(0) }); p.curve((u) => [-16 + u * 32, 40 + b + sin(u * PI) * (s.talk ? 4 + 5 * abs(sin(s.t * 9)) : 4)], { ink: 'c', w: 3.5, k: s.k(0) });
      p.at(0, -36 + b, () => p.line(FOUND[w.hat], { ink: 'a', w: 5, full: 0.35, shut: true, k: s.k(0) }), 2.05);
    }, 1, w.flip ? PI + sin(s.t * 0.5) * 0.06 : 0);
    p.text(w.tag, 0, w.flip ? 200 : -196, { px: 30, ink: 'd', k: s.k(0) });
  },
  crowd(p, s) {
    some(64, 5).sort((a, b) => a[1] - b[1]).forEach(([a, b, c], i) => { const an = a * TAU, r = 0.35 + b * 0.65; p.man(cos(an) * r * 430, 90 + sin(an) * r * 90, 74, { ink: i % 5 ? 'a' : 't', w: 3, k: s.k(0, 0.3, i * 0.02), arm: s.step ? (sin(s.t * 3 + i) > 0.7 ? 1 : 0) : 0, lift: 0, face: cos(an) > 0 ? -1 : 1, lean: c * 0.05 }); });
    p.at(0, 90, () => { p.line([[-34, 0], [-40, -44], [-22, -62], [22, -62], [40, -44], [34, 0]], { shut: true, ink: 'c', full: 0.5, w: 5 }).ring(0, -66, 26, { from: PI, turn: PI, ink: 'c' }).line([[38, -40], [64, -58]], { ink: 'c', w: 8 }); for (let i = 0; i < 3; i++) p.curve((u) => [66 + i * 8 + sin(u * 7 + s.t * 4 + i) * 9, -66 - u * 90], { ink: 'c', w: 3 }); });
    if (s.step >= 1) p.text('FRIDAY', 0, -160, { px: 74, ink: 'r', k: s.k(1) });
  },

  // ---------------------------------------------------------------- the yard
  gallery(p, s) {
    for (const o of [0, 16]) p.ring(0, -640, 520 + o, { from: PI / 2 - 0.62, turn: 1.24, w: o ? 3 : 7, k: s.k(0) }); for (let i = 0; i < 12; i++) { const a = PI / 2 - 0.56 + i * 0.1; p.dim(s.k(0, 0.4, 0.5 + i * 0.05), () => p.line([[cos(a) * 536, -640 + sin(a) * 536], [cos(a) * 548, -640 + sin(a) * 548 - 38]], { ink: 'd', w: 16 })); }
    p.man(60, -122, 34, { w: 3, k: s.k(0) }); const u = (s.step ? s.t * 0.05 + 0.35 : clamp(s.k(0, 5, 1.8) * 0.45)) % 1; p.at(110 + u * 26, -100 + u * u * 290, () => p.line([[-22, 0], [22, 0]], { ink: 'r', w: 8 }).ring(28, 0, 11, { from: -2.2, turn: 4.4, ink: 'r', w: 6 }), 1 - u * 0.6, s.t * 3);
    p.globe(0, 640, 450, { t: s.t, k: s.k(0) }); if (s.step >= 1) { p.at(-280, 60, () => { p.box(-60, -10, 120, 60, { ink: 'c', full: 0.1 }); for (let i = 0; i < 3; i++) p.line([[-36 + i * 36, -10], [-36 + i * 36, -40]], { ink: 'c', w: 6 }).dot(-36 + i * 36, -50 + sin(s.t * 9 + i) * 2, 7, 'r'); }); p.text('MANY HAPPY RETURNS', -270, 140, { px: 24, k: s.k(1) }); }
  },
  drop(p, s) {
    p.line([[-460, -90], [-120, -90]], { w: 9, k: s.k(0) }).line([[-120, -90], [-120, -170], [-460, -170]], { w: 5, k: s.k(0) }); p.man(-190, -94, 120, { arm: s.step ? 0.7 : 0.1, k: s.k(0) });
    if (s.step < 1) for (let i = 0; i < 3; i++) p.ring(-150 + i * 22, -210 - i * 0, 5 + i * 3, { ink: 'd', w: 3, k: s.k(0, 0.3, 1 + i * 0.3) });
    const T = 8.3, f = s.step >= 2 ? (s.u(2) * 1.1) % (T + 1.4) : s.step === 1 ? 0 : -1; if (f >= 0) { const u = clamp(f / T), y = -100 + u * u * 270; p.at(-70, y, () => p.ring(0, 0, 22 * (1 - u * 0.55), { from: PI, turn: PI, ink: 'c' }).line([[-22 * (1 - u * 0.55), 0], [22 * (1 - u * 0.55), 0]], { ink: 'c' }), 1, s.t); p.text(`${floor(f / T * 8.2)}:${String(floor((f / T * 8.2 * 60) % 60)).padStart(2, '0')}`, 220, -30, { px: 110, ink: 'a' }).text('MINUTES', 220, 50, { px: 28 }); if (u >= 1) p.text('SORRY', -70, 130, { px: 32, ink: 'r' }); }
    p.globe(-70, 640, 460, { t: s.t, k: s.k(0) });
  },
  line(p, s) {
    const f = (u) => [-430 + u * 760 + 60 * sin(u * 7), 60 + 110 * sin(u * 5.2) * (1 - u * 0.5)], k = s.k(0, 5); p.curve(f, { ink: 'a', w: 18, k, n: 90 }); const e = f(k); p.man(e[0] + 30, e[1] + 6, 100, { arm: 0.3 + 0.2 * sin(s.t * 6), face: -1, walk: k < 1 ? s.t * 5 : null });
    ['MIDDLES', 'HEIGHTS', 'SEAS', 'AIR'].forEach((w, i) => p.dim(s.k(0, 0.4, 0.8 + i), () => p.text(w, f(0.12 + i * 0.22)[0], f(0.12 + i * 0.22)[1] - 50, { px: 24, ink: 'd' }))); if (k >= 1) p.ring(e[0] + 30, e[1], 54, { ry: 18, ink: 'r', w: 3 }); if (s.step >= 1) p.text('THANK YOU', 330, -140, { px: 34, ink: 't', k: s.k(1) });
  },
  yard(p, s) {
    p.box(-440, -160, 880, 330, { ink: 'a', w: 7, k: s.k(0, 1.6), full: 0.03 }); for (let i = 0; i < 11; i++) p.line([[-440 + i * 80, -160], [-400 + i * 80, -196], [-360 + i * 80, -160]], { ink: 'd', w: 3, k: s.k(0, 1, 0.5) }); for (let i = 0; i < 4; i++) i === 3 ? p.box(228, -4, 110, 110, { ink: 'c', k: s.k(0, 0.6, 1.4) }) : p.globe(-300 + i * 190, 50, 62, { t: s.t, k: s.k(0, 0.6, 0.8 + i * 0.2), ink: i === 1 ? 'c' : 'd' });
    if (s.step === 0) p.man(-110, 168, 60, { arm: 0.6 + 0.4 * sin(s.t * 7), k: s.k(0) }).line([[-76, 138], [-40, 100]], { ink: 'c', w: 5 });
    if (s.step === 1) p.text('MORNING', -330, -110, { px: 30, k: s.k(1) }).text('MARNIN', 350, -110, { px: 30, ink: 't', k: s.k(1, 0.5, 1) });
    if (s.step >= 2) { for (let i = 0; i < 10; i++) p.dot(-396 + i * 88, -150, 9, i === 7 ? '#33291c' : 'c'); p.line([[212, 168], [220, -40 - 60 * s.k(2, 3)]], { ink: 'c', w: 3 }).line([[230, 168], [236, -40 - 60 * s.k(2, 3)]], { ink: 'c', w: 3 }); p.man(224, 150 - ((s.u(2) * 7) % 120), 26, { w: 2.5, walk: s.t * 6 }).tag('SPRING', 300, 140, 226, 120, s.k(2, 0.6, 0.4), 'r'); }
  },
  crane(p, s) {
    const d = min(1, max(0, s.t - 3.4)), y = mix(-70 + sin(s.t) * 4, 150, d * d); p.line([[-440, -170], [440, -170]], { w: 9, k: s.k(0) }).line([[-440, -140], [440, -140]], { w: 4, k: s.k(0) }); for (let i = 0; i < 14; i++) p.line([[-440 + i * 63, -170], [-408 + i * 63, -140], [-377 + i * 63, -170]], { ink: 'd', w: 3, k: s.k(0) }); if (d < 1) p.line([[0, -140], [0, y - 40]], { ink: 'c', w: 5 });
    p.at(0, y, () => p.line(hills(-230, 230, -10, 60, 2, 30).concat([[200, 26], [80, 44], [-90, 38], [-210, 24]]), { shut: true, ink: 't', full: 0.14, k: s.k(0) }), 1, d >= 1 ? 0.05 : 0); if (d >= 1) p.at(0, 0, () => { for (let i = 0; i < 12; i++) p.at(-260 + i * 48, 190, () => p.line([[0, 0], [0, -26 - (i * 17) % 30]], { ink: 'r', w: 5 }), 1, (i - 6) * 0.15); p.text('GONE HOME', 0, -60, { px: 48, ink: 'r', k: clamp(s.t - 4.6) }); });
    p.line([[-440, 196], [440, 196]], { ink: 'd', w: 5 });
  },
  frame43(p, s) {
    p.globe(-120, 0, 170, { ink: 'a', t: s.t * 0.4, k: s.k(0), lines: 8, full: 0 }).ring(-120, 0, 90, { ink: 'r', full: 0.18 + 0.05 * sin(s.t * 3), k: s.k(0) }); some(9, 3).forEach(([a, b], i) => p.dim(s.k(0, 0.4, i * 0.12), () => { const q = a * TAU, r = 60 + b * 80; p.at(-120 + cos(q) * r, sin(q) * r, () => p.line([[-26, -18], [22, -24], [28, 14], [-14, 24]], { shut: true, ink: 'c', w: 3, full: 0.12 })); })); p.text('900 YEARS', 260, -120, { px: 40, k: s.k(0) });
    if (s.step >= 1) p.man(170, 190, 100, { arm: 0.8 + 0.1 * sin(s.t * 6), face: -1, k: s.k(1) }).man(350, 190, 100, { arm: 0.8 + 0.1 * cos(s.t * 5), k: s.k(1) }).text('OUT', 130, 40, { px: 40, ink: 'r', k: s.k(1, 0.3, 0.6) }).text('OUT', 390, 40, { px: 40, ink: 't', k: s.k(1, 0.3, 1.2) });
  },
  ringed(p, s) {
    const tilt = -0.25; p.globe(0, 0, 120, { t: s.t, k: s.k(0) }); const n = 60; for (let i = 0; i < n * s.k(0, 2, 0.4); i++) { const a = i / n * TAU + s.t * 0.25, r = 210 + (i % 3) * 36, x = cos(a) * r, y = sin(a) * r * 0.2, X = x * cos(tilt) - y * sin(tilt), Y = x * sin(tilt) + y * cos(tilt); if (sin(a) < 0 && hypot(X, Y) < 122) continue; p.at(X, Y, () => p.box(-9, -12, 18, 24, { ink: s.step ? 'c' : 'a', w: 2.5, full: s.step ? 0.4 : 0.1 }), 1, sin(i * 7) * 0.5); }
    if (s.step >= 1) p.tag('FORM 9 (PAGE 1 OF MOST)', 40, 176, -190, 70, s.k(1), 'r');
  },
  lodgers(p, s) {
    p.globe(0, 120, 220, { t: 0, k: s.k(0), full: 0.05 }); for (let i = 0; i < 13; i++) { const a = -PI / 2 - 0.9 + i * 0.15; p.at(cos(a) * 220, 120 + sin(a) * 220, () => { p.box(-13, -26, 26, 26, { ink: i % 2 ? 'a' : 't', w: 3, k: s.k(0, 0.3, 0.6 + i * 0.12) }).line([[-17, -26], [0, -42], [17, -26]], { ink: i % 2 ? 'a' : 't', w: 3, k: s.k(0, 0.3, 0.6 + i * 0.12) }); if (s.k(0, 0.2, 1 + i * 0.12) >= 1 && sin(s.t + i * 5) > -0.5) p.dot(0, -13, 5, 'c'); }, 1, a + PI / 2); }
    if (s.step >= 1) p.text('PLEASE LEAVE', -300, -170, { px: 34, ink: 'r', k: s.k(1) }).text('WHO’S ASKING?', 290, -170, { px: 34, ink: 'c', k: s.k(1, 0.6, 1.2) });
  },
  cube(p, s) {
    const a = s.t * 0.3, v = []; for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) { const X = x * cos(a) - z * sin(a), Z = x * sin(a) + z * cos(a); v.push([-60 + X * 120, (y * 0.94 + Z * 0.34) * 118]); } for (const [i, j] of [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]]) p.line([v[i], v[j]], { ink: 'a', w: 5, k: s.k(0) });
    if (s.step < 1) p.line([[160, 110], [460, 200]], { ink: 'd', w: 5 }).globe(200 + ((s.t * 90) % 300), 62 + ((s.t * 90) % 300) * 0.3, 48, { t: s.t * 6, ink: 't' }).text('NO', 330, -60, { px: 60, ink: 'r', k: s.k(0, 0.3, 1.2) });
    else p.dim(s.k(1), () => { p.line([[200, 60], [360, 60], [360, 200]], { ink: 'a', w: 6 }).man(270, 58, 80, { arm: 0.9 }); const u = (s.t * 0.4) % 1; p.ring(410, -120 + u * 260, 26, { ink: 'r', full: 0.5 }); if (u > 0.7) p.text('OH', 270, -60, { px: 34 }); });
  },

  // ---------------------------------------------------------------- out on the ground
  layers(p, s) {
    const w = ['GRASS', 'LAST YEAR’S GRASS', 'A SEA', 'ANOTHER SEA', 'SOMETHING LARGE', 'NOT SURE']; for (let i = 0; i < 6; i++) p.dim(s.k(0, 0.5, i * 0.35), () => { p.curve((u) => [-440 + u * 880, -70 + i * 48 + sin(u * 5 + i * 1.4) * 10], { ink: i ? (i % 2 ? 'a' : 'd') : 't', w: 5 }); p.text(w[i], -420, -46 + i * 48, { px: 24, mid: false, ink: i % 2 ? 'c' : 'd' }); });
    p.curve((u) => [80 + u * 150, 146 - sin(u * PI) * 22], { ink: 'c', w: 3, k: s.k(0, 0.6, 2) }); for (let i = 0; i < 7; i++) p.line([[96 + i * 20, 140 - sin((i + 1) / 8 * PI) * 22], [96 + i * 20, 158]], { ink: 'c', w: 3, k: s.k(0, 0.6, 2) });
    p.man(200, -80 + 4 * s.k(1, 2), 120, { k: s.k(0) }); if (s.step >= 1) p.tag('YOU WERE HERE', 270, -150, 206, -72, s.k(1), 'r');
  },
  tree(p, s) {
    p.tree(0, 180, 380, { k: s.k(0, 3), w: 9 }).line([[-460, 180], [460, 180]], { ink: 'd', w: 4 }); const inn = (n, ink, dir, y0) => { for (let i = 0; i < n; i++) { const u = (s.t * 0.25 + i / n) % 1, q = dir > 0 ? 1 - u : u, side = i % 2 ? 1 : -1; p.dim(sin(u * PI), () => p.ring(side * (70 + q * 330), y0 + sin(u * 6 + i) * 26 + (i % 3) * 30, 8, { ink, w: 3 })); } }; inn(16, 'c', 1, -140);
    if (s.step >= 1) { inn(14, 't', -1, 20); p.man(330, 180, 120, { k: s.k(1) }).text('NO MENTION', -330, 140, { px: 28, ink: 'd', k: s.k(1, 1, 2) }); }
  },
  moss(p, s) {
    p.curve((u) => [-300 + u * 600, 160 - sin(u * PI) * 190 - sin(u * 13) * 10], { ink: 'd', w: 6, k: s.k(0) }); some(180, 7).forEach(([a, b, c], i) => { if (i > 180 * s.k(0, 5)) return; const x = -290 + a * 580, u = (x + 300) / 600, y = 160 - sin(u * PI) * 190 * (1 - b * 0.35) - sin(u * 13) * 10; p.line([[x, y], [x + (c - 0.5) * 12, y - 12 - c * 12]], { ink: 't', w: 4 }); });
    if (s.step >= 1) p.text('…', 0, -120, { px: 90, ink: 'd', k: s.k(1) });
  },
  wave(p, s) {
    if (s.step < 1) { for (let j = 0; j < 4; j++) p.curve((u) => [-470 + u * 940, -20 + j * 44 + sin(u * 14 - s.t * 2 + j) * (18 - j * 3)], { ink: j ? 'd' : 't', w: 5 - j, n: 90, k: s.k(0, 1.4) }); p.text('6 000 km', 0, -130, { px: 40, k: s.k(0) }).arrow([-220, -90], [220, -90], { k: s.k(0, 2, 0.5) }); return; }
    const u = (s.u(1) * 0.28) % 1, x = -200 + ease(min(1, u * 1.6)) * 330 - max(0, u - 0.62) * 700; p.line([[60, 60], [470, 20]], { ink: 'a', w: 5 }).line([[60, 60], [-470, 180]], { ink: 'a', w: 5 }); p.curve((q) => [-470 + q * (x + 470), 66 + (1 - q) * 6 + sin(q * 16 - s.t * 3) * 5], { ink: 't', w: 6 }); p.curve((q) => [x - 60 + q * 60, 66 - sin(q * PI) * 26 * (1 - u)], { ink: 'c', w: 6 }); some(14, 3).forEach(([a, b]) => p.dot(x - a * 90, 60 - b * 16, 3, 'c', 0.8)); if (s.step >= 2) p.man(300, 40, 110, { arm: 0, k: s.k(2) }).text('LOVELY', 300, -110, { px: 36, ink: 'c', k: s.k(2, 0.6, 1) });
  },
  sky(p, s) {
    p.at(-290, 110, () => { p.box(-80, -90, 160, 150, { ink: 'c', k: s.k(0), full: 0.05 }).ring(0, -90, 80, { ry: 18, ink: 't', full: 0.4, k: s.k(0) }).text('BLUE', 0, -30, { px: 36, ink: 't' }).text('(LEFT OVER)', 0, 10, { px: 20 }); }); const k = s.k(1, 4); for (let i = 0; i < 6; i++) { const q = clamp(k * 6 - i); if (q > 0) p.dim(0.75, () => p.line([[-440, -190 + i * 34], [mix(-440, 440, q), -190 + i * 34]], { ink: 't', w: 32 })); }
    p.line([[-460, 190], [460, 190]], { ink: 'd', w: 5 }).man(200, 188, 100, { arm: 1, arm2: 1, k: s.k(0) });
  },
  sun(p, s) {
    p.at(-330, 0, () => { p.ring(0, 0, 90, { ink: 'a', full: 0.5, k: s.k(0), w: 6 }); for (let i = 0; i < 18; i++) p.at(0, 0, () => p.line([[108, 0], [130 + 14 * sin(s.t * 4 + i * 2), 0]], { w: 6, k: s.k(0) }), 1, i * TAU / 18 + s.t * 0.1); }); p.line([[-200, 0], [300, 0]], { ink: 'd', w: 3, k: s.k(0) }); p.man(350, 50, 100, { arm: s.step >= 2 ? 0.95 : 0.2, k: s.k(0), face: -1 }); ['FIRE', 'STILL FIRE', 'NICE DAY'].forEach((w, i) => p.text(w, -140 + i * 190, 40, { px: 24, ink: 'rac'[i], k: s.k(0, 0.4, 1 + i * 0.6) }));
    if (s.step >= 1) p.text(`−${(floor(s.u(1) * 4) * 1e6).toLocaleString('en-GB')} t`, 20, -120, { px: 52, ink: 'r' }); if (s.step >= 2) p.text('AFTER YOU', 320, -90, { px: 28, k: s.k(2) });
  },
  dawn(p, s) {
    p.globe(s.step ? -230 : 0, 0, 150, { t: s.t, k: s.k(0) }); const cx = s.step ? -230 : 0, a = s.t * 0.6; p.dim(0.4, () => p.curve((u) => [cx + sin(a) * 150 * sin(u * PI), -150 + u * 300], { ink: 'c', w: 12 })); for (let i = 0; i < 8; i++) { const q = i / 8 * TAU, up = cos(q - a); p.dot(cx + cos(q) * 176, sin(q) * 176, 5 + 7 * max(0, up), up > 0.8 ? 'c' : 'a', 0.3 + 0.7 * max(0, up)); } p.arrow([cx + 190 * cos(a), 190 * sin(a)], [cx + 190 * cos(a + 0.3), 190 * sin(a + 0.3)], { ink: 'r', w: 5 });
    if (s.step >= 1) { p.line([[90, 60], [430, 60]], { ink: 't', w: 9, k: s.k(1) }); for (let i = 0; i < 11; i++) p.at(110 + i * 30, 54, () => p.text('!', 0, -30 - abs(sin(s.t * 9 + i)) * 30, { px: 40, ink: 'r', k: s.k(1, 0.2, 0.8 + i * 0.05) })).man(110 + i * 30, 58, 46, { arm: 1, arm2: 1, w: 2.5, k: s.k(1) }); }
  },
  stars(p, s) {
    some(110, 12).forEach(([a, b, c], i) => { const x = a * 940 - 470, y = b * 420 - 210, out = s.step >= 1 && i % 9 === 0; p.dot(x, y, 1.5 + c * 3.4, i % 6 ? 'c' : 't', 0.4 + 0.6 * abs(sin(s.t * (0.4 + c) + a * 40))); if (out) p.dim(s.k(1), () => p.ring(x, y, 13, { ink: 'r', w: 2.5 })); if (i % 13 === 0 && s.step === 0) p.dim(s.k(0, 1, 0.5), () => p.line([[x - 9, y - 14], [x + 9, y - 14], [x + 14, y + 4], [x - 14, y + 4]], { ink: 'a', w: 2.5, shut: true })); });
    if (s.step >= 2) { const u = s.k(2, 4); p.at(mix(-460, 170, u), 60 - sin(u * PI) * 60, () => p.box(-70, -44, 140, 88, { ink: 'r', full: 0.25 }).line([[-70, -44], [0, 10], [70, -44]], { ink: 'r' }).text('FINAL', 0, 26, { px: 22 }), 1, -0.1); for (let i = 1; i < 6; i++) p.line([[mix(-460, 170, u) - 90 - i * 10, 60 - sin(u * PI) * 60 - 30 + i * 11], [mix(-460, 170, u) - 150 - i * 14, 60 - sin(u * PI) * 60 - 30 + i * 11]], { ink: 'd', w: 3 }); }
  },
  moon(p, s) {
    const a = s.t * 0.5; p.globe(-60, 0, 100, { t: s.t, k: s.k(0) }).ring(-60, 0, 280, { ry: 150, ink: 'd', w: 2, k: s.k(0) }); const m = [-60 + cos(a) * 280, sin(a) * 150]; p.at(...m, () => p.ring(0, 0, 32, { ink: 'c', full: 0.35 }).ring(-9, -6, 7, { ink: 'd', w: 3 }).ring(10, 9, 5, { ink: 'd', w: 3 }));
    if (s.step >= 1) { p.dim(s.k(1), () => p.ring(-60, 0, 112, { ry: 104, ink: 't', w: 6, tilt: a }).ring(-60, 0, 126, { ry: 102, ink: 't', w: 5, tilt: Math.atan2(sin(a) * 150, cos(a) * 280) })); p.at(360, 190, () => p.line([[-50, 0], [-46, -40], [20, -44], [24, 0]], { ink: 'a', w: 7 }).line([[18, -44], [36, -84], [62, -100]], { ink: 'a', w: 9 }).line([[30, -90], [22, -112]], { ink: 'a', w: 6 }).line([[-46, -40], [-74, -62 + sin(s.t * 8) * 8]], { ink: 'a', w: 6 }), s.k(1)); if (sin(s.t * 2) > 0.2) p.text('OO', 440, 60, { px: 34 }); }
  },
  horizon(p, s) {
    const x = -300 + ((s.t * 24) % 420); p.line([[-470, 120], [470, 120]], { ink: 'd', w: 6, k: s.k(0) }).man(x, 118, 120, { walk: s.t * 5, k: s.k(0) }); p.at(x + 330, 0, () => p.line([[0, 120], [0, -90]], { ink: 'r', w: 5, k: s.k(0) }).ring(0, 120, 60, { from: PI, turn: PI, ink: 'a', full: 0 }).text('5 km', 0, -120, { px: 34, k: s.k(0) })); p.arrow([x + 60, 60], [x + 300, 60], { ink: 'c', k: s.k(0, 1, 0.5), w: 3 });
    if (s.step >= 1) p.text('NEARLY', x + 40, -50, { px: 34, ink: 't', k: s.k(1) });
  },
  snow(p, s) {
    const arm = (n, l) => { if (n < 0) return; p.line([[0, 0], [0, -l]], { ink: 'c', w: 3 }); for (const [u, q] of [[0.45, 0.42], [0.72, 0.28]]) for (const o of [-1, 1]) p.at(0, -l * u, () => p.line([[0, 0], [0, -l * q]], { ink: 't', w: 3 }), 1, o * PI / 3); }; const k = s.k(0, 3); p.at(0, 0, () => { for (let i = 0; i < 6; i++) p.at(0, 0, () => arm(1, 180 * k + 1), 1, i * PI / 3); }, 1, s.t * 0.12);
    some(40, 9).forEach(([a, b, c]) => { const y = ((b + s.t * (0.05 + c * 0.05)) % 1) * 430 - 215; p.at(a * 940 - 470 + sin(s.t + c * 9) * 16, y, () => { for (let i = 0; i < 3; i++) p.at(0, 0, () => p.line([[-6 - c * 5, 0], [6 + c * 5, 0]], { ink: 'c', w: 2 }), 1, i * PI / 3 + a * 9); }); });
    if (s.step >= 1) p.tag('DRAWING: MISLAID', 230, 170, 60, 90, s.k(1), 'r');
  },
  cloud(p, s) {
    const n = s.step;
    if (n === 0) { p.line([[-300, 40], [300, 40]], { w: 7 }).line([[0, 40], [-40, 190], [40, 190]], { shut: true, w: 6 }); p.cloud(-250, -40, 170, { t: s.t }); for (let i = 0; i < 6; i++) p.at(170 + (i % 3) * 66, 34 - floor(i / 3) * 54, () => p.ring(0, -20, 22, { ry: 16, ink: 'a', full: 0.15 }).ring(26, -28, 11, { ink: 'a' }).curve((u) => [34 + u * 9, -24 + u * 22], { ink: 'a', w: 4 }).line([[-12, -6], [-12, 2]], { w: 6 }).line([[10, -6], [10, 2]], { w: 6 }), s.k(0, 0.4, i * 0.2)); p.text('× 100', 330, -110, { px: 40, k: s.k(0, 0.5, 1.5) }); return; }
    const x = n >= 2 ? -160 + ((s.t * 40) % 340) : 0; p.cloud(x, -70 + sin(s.t * 2) * 6, 190, { t: s.t, ink: 'c' }).dot(x - 20, -74 + sin(s.t * 2) * 6, 6).dot(x + 24, -74 + sin(s.t * 2) * 6, 6);
    if (n === 1) p.ring(0, 130, 110, { ry: 26, ink: 'a', w: 5 }).text('1 DINNER', 0, 130, { px: 28 }); if (n >= 2) p.man(x + 170, 190, 130, { walk: s.t * 5 }).line([[-460, 190], [460, 190]], { ink: 'd' }); if (n >= 3) { for (let i = 0; i < 8; i++) { const u = (s.t * 0.9 + i / 8) % 1; p.line([[x - 60 + i * 17, -36 + u * 200], [x - 62 + i * 17, -20 + u * 200]], { ink: 't', w: 3 }); } p.ring(x, 190, 70, { ry: 12, ink: 't', k: s.k(3) }); }
  },
  birds(p, s) {
    for (let i = 0; i < 26; i++) { const lead = i / 26, t = s.t * 0.5 - lead * 0.9, x = sin(t) * 330 + sin(i * 3.1) * 60, y = -40 + sin(t * 2.1) * 70 + cos(i * 5.3) * 40, f = sin(s.t * 9 + i) * 11; p.line([[x - 20, y - f], [x, y], [x + 20, y - f]], { ink: i ? 'c' : 'r', w: 3.5 }); }
    if (s.step >= 1) p.text('AFTER YOU', 0, 150, { px: 34, ink: 'd', k: s.k(1) }).text('NO, AFTER YOU', 0, 192, { px: 34, ink: 'd', k: s.k(1, 1, 1) });
  },
  snag(p, s) {
    p.line([[-460, 130], [460, 130]], { w: 6, ink: 'd' }).line([[-460, 200], [460, 200]], { w: 6, ink: 'd' }); for (let i = 0; i < 8; i++) p.line([[-430 + i * 120, 166], [-380 + i * 120, 166]], { ink: 'c', w: 4 }); p.at(0, 110, () => p.line([[-70, 0], [-74, -60], [-34, -60], [-26, -30], [40, -18], [62, 0]], { shut: true, ink: 'a', full: 0.2, w: 6, k: s.k(0) }).line([[-20, -26], [-6, -36]], { ink: 'c' }).line([[-2, -22], [10, -32]], { ink: 'c' })); p.text('ONE MINUTE', 0, -70, { px: 44, ink: 'r', k: s.k(0) }); if (s.step >= 1) p.tag('MISSED', 190, 0, 66, 90, s.k(1));
  },
  hill(p, s) {
    p.curve((u) => [-460 + u * 920, 190 - Math.exp(-(((u - 0.5) * 4) ** 2)) * 190], { ink: 'a', w: 6, k: s.k(0) }); p.man(0, 2, 70, { k: s.k(0) }); for (let i = 0; i < 11; i++) p.at(0, -40, () => p.line([[150, 0], [185 + 12 * sin(s.t * 2 + i), 0]], { ink: 'd', w: 4, k: s.k(0, 1, 0.6) }), 1, -PI + i * PI / 10); p.text('ASK ME AFTER', 0, 140, { px: 34, ink: 'd', k: s.k(0, 1, 2) });
  },

  // ---------------------------------------------------------------- and another thing
  soup(p, s) {
    p.at(0, 60, () => { p.line([[-240, -40], [-210, 100], [210, 100], [240, -40]], { w: 7, k: s.k(0) }).line([[240, -20], [380, -50]], { w: 14, ink: 'd', k: s.k(0) }).ring(0, -40, 240, { ry: 34, ink: 't', full: 0.2, k: s.k(0) }); for (let i = 0; i < 12; i++) { const u = (s.t * 0.5 + i * 0.29) % 1; p.ring(-170 + (i * 97) % 340, -40 + sin(i) * 14, 5 + u * 9, { ink: 'c', w: 2.5 * (1 - u) + 0.4 }); } });
    if (s.step === 0) p.ring(-330, -140, 40, { ink: 'a', full: 0.5 }).text('1 000 000 000 YEARS', 60, -150, { px: 38, k: s.k(0, 1, 1) });
    if (s.step >= 1) { p.at(80, -10, () => p.line([[0, 0], [60, -170]], { ink: 'c', w: 10 }), 1, sin(s.t * 2.4) * 0.3); if (s.step < 3 && s.t % 2.6 < 0.24) p.line([[-120, -215], [-90, -130], [-130, -110], [-84, 10]], { ink: 'c', w: 7 }); }
    if (s.step >= 2) for (let i = 0; i < 3; i++) { const u = ease(s.k(2, 1.4, i * 0.5)); p.at(mix(-90 - i * 40, -300 - i * 50, u), mix(20, 170, u * u) - sin(u * PI) * 130, () => p.ring(0, 0, 22, { ink: 'r', full: 0.4 }).dot(8, -5, 4).line([[-12, 18], [-16, 32]], { ink: 'r' }).line([[8, 20], [10, 32]], { ink: 'r' })); }
    if (s.step >= 3) p.text('SERVES 8 000 000 000', -200, -150, { px: 38, ink: 'a', k: s.k(3) });
  },
  ends(p, s) {
    if (s.step < 1) { p.box(-250, -150, 500, 310, { ink: 'c', k: s.k(0), full: 0.05, w: 6 }).box(-234, -134, 468, 278, { ink: 'd', w: 2, k: s.k(0) }).text('GUARANTEE', 0, -90, { px: 50, ink: 'a', k: s.k(0) }).text('10 000 000 000 YEARS', 0, -20, { px: 36, k: s.k(0, 1, 0.6) }).text('OR UNTIL DARK', 0, 34, { px: 30, ink: 'd', k: s.k(0, 1, 1.4) }).ring(170, 100, 40, { ink: 'r', full: 0.3, k: s.k(0, 0.5, 2) }); return; }
    const k = ease(s.k(1, 1.8)); p.globe(-0, mix(-130, 60, k), 84, { t: s.t, ink: 'd' }); p.dim(1 - s.k(2, 1.4), () => p.line([[-110, -40], [-110, 170], [110, 170], [110, -40]], { ink: 'a', w: 7 }).line([[-110, -40], [-190, -90]], { ink: 'a', w: 7 }).line([[110, -40], [190, -90]], { ink: 'a', w: 7 }).text('THIS WAY UP', 0, 150, { px: 24, ink: 'c' })); if (s.step >= 2) p.text('WHAT BOX', 0, -160, { px: 50, ink: 'r', k: s.k(2, 0.5, 1) });
  },
  map(p, s) {
    const f = s.step >= 2 ? 1 : s.k(1, 3), w = mix(200, 470, f), h = mix(120, 205, f); p.box(-w, -h, w * 2, h * 2, { ink: 'c', w: 5, k: s.k(0), full: 0.05 }); for (let i = 1; i < 6; i++) p.dim(0.4, () => p.line([[-w + i * w / 3, -h], [-w + i * w / 3, h]], { ink: 'c', w: 2 })); p.line(hills(-w * 0.8, w * 0.1, h * 0.2, h * 0.7, 5), { ink: 'a' }).curve((u) => [w * 0.1 + u * w * 0.7, h * 0.5 * sin(u * 6)], { ink: 't', w: 5 });
    if (s.step < 1) p.text('(DIFFICULT)', w * 0.5, -h * 0.6, { px: 26, ink: 'r', k: s.k(0, 0.6, 1) }).ring(w * 0.5, -h * 0.6, 100, { ry: 32, ink: 'r', w: 2, k: s.k(0, 0.6, 1.2) }); if (s.step >= 1) p.man(-40, h * 0.6, 60, { walk: s.t * 5, k: s.k(1) }).man(140, h * 0.7, 60, { k: s.k(1), arm: 0.8 }); if (s.step >= 2) for (let i = 0; i < 5; i++) p.at(-300 + i * 150, h * 0.86, () => p.box(-16, -30, 32, 30, { ink: 'a', k: s.k(2, 0.4, i * 0.2) }).line([[-21, -30], [0, -50], [21, -30]], { ink: 'a', k: s.k(2, 0.4, i * 0.2) }));
  },
  house(p, s) {
    p.line([[-460, 170], [460, 170]], { ink: 'd', w: 5 }); p.at(130, 170, () => p.box(-100, -150, 200, 150, { k: s.k(0), w: 6, full: 0.04 }).line([[-125, -150], [0, -240], [125, -150]], { w: 6, k: s.k(0) }).line([[-20, 0], [-20, -80], [24, -80], [24, 0]], { ink: 'c', k: s.k(0) })); if (s.step >= 2) { const l = s.k(2, 0.4, 0.6); p.dim(l, () => { p.box(56, 60, 46, 40, { ink: 'c', full: 0.8 }).line([[106, 90], [154, 90], [330, 200], [-60, 200]], { shut: true, w: 0.01, full: 0.12, ink: 'c' }).dot(132, 76, 8, 'c'); }); }
    for (let i = 0; i < 7; i++) { const u = s.t * 26 - i * 40, stop = 20 + i * 4; p.man(-480 + min(u, 440 - i * 52), 168, 84, { walk: u < 440 - i * 52 ? s.t * 5 + i : null, w: 3.5 }); void stop; } if (s.step === 1) { some(26, 4).forEach(([a, b, c]) => { const y = ((b + s.t * 0.3) % 1) * 380 - 210; p.dot(a * 900 - 450, y, 3 + c * 4, 't'); }); p.text('ICE', 280, -130, { px: 60, ink: 't', k: s.k(1) }); }
  },
  rock(p, s) {
    const u = min(1, s.t / 2.4), x = mix(-460, 60, u), y = mix(-300, 40, u * u); p.globe(130, 190, 180, { t: s.t, k: s.k(0) }); if (u < 1) { for (let i = 0; i < 7; i++) p.line([[x - 20 - i * 4, y - 30 + i * 9], [x - 120 - i * 26, y - 110 - i * 6]], { ink: 'r', w: 4 }); p.line([[x - 40, y - 10], [x - 20, y - 40], [x + 24, y - 34], [x + 40, y], [x + 10, y + 34], [x - 26, y + 24]], { shut: true, ink: 'a', full: 0.3, w: 6 }); } else { const f = s.t - 2.4; for (let i = 0; i < 16; i++) p.at(60, 30, () => p.line([[40 + f * 60, 0], [70 + f * 90, 0]], { ink: 'r', w: 6 }), 1, -PI + i * PI / 15); p.dim(1 - f * 0.4, () => p.ring(60, 30, 30 + f * 190, { ink: 'c', w: 5 })); }
    if (s.step >= 1) { for (let i = 0; i < 5; i++) p.at(-380 + i * 62, -150, () => { const q = []; for (let j = 0; j < 10; j++) { const a = -PI / 2 + j * PI / 5, r = j % 2 ? 11 : 26; q.push([cos(a) * r, sin(a) * r]); } p.line(q, { shut: true, ink: i ? 'd' : 'a', full: i ? 0 : 0.8, k: s.k(1, 0.3, i * 0.15) }); }); p.text('“WOULDN’T USE AGAIN”', -250, -96, { px: 28, k: s.k(1, 0.8, 1) }); }
  },
  queue(p, s) {
    if (s.step < 1) { const n = 2 + floor(max(0, s.t - 1.4) * 2.2); p.line([[-460, 120], [460, 120]], { ink: 'd', w: 5 }); for (let i = 0; i < min(n, 14); i++) p.man(-330 + i * 58, 118, 120, { k: clamp((s.t - 1.4) * 2.2 - i + 2.4) }); return; }
    p.globe(0, 10, 130, { t: s.t, k: 1 }); const n = 44; for (let i = 0; i < n * s.k(1, 3); i++) { const a = -PI / 2 + (i / n) * TAU; p.at(cos(a) * 132, 10 + sin(a) * 132, () => p.man(0, 0, 44, { w: 2.6, ink: i === 0 || i === n - 1 ? 'r' : 'c', arm: i === 0 && s.u(1) > 3.4 ? 0.6 : 0, face: -1 }), 1, a + PI / 2); } if (s.u(1) > 3.4) p.text('EXCUSE ME', 0, -186, { px: 34, ink: 'r', k: s.u(1) - 3.4 });
  },
  inspector(p, s) {
    if (s.step === 0) { p.ring(-140, 0, 130, { from: PI / 2, turn: PI, w: 6, k: s.k(0) }).line([[-140, -130], [-140, 130]], { ink: 'd', w: 4, k: s.k(0) }).text('LOVELY', -220, -10, { px: 30 }).tag('NOTHING', 60, -80, -130, -40, s.k(0, 0.7, 0.6), 'r'); p.at(250, 60, () => p.box(-110, -40, 220, 80, { ink: 'r', w: 7 }).text('PASSED', 0, 2, { px: 54, ink: 'r' }), mix(2, 1, ease(s.k(0, 0.3, 1.6))) * (s.k(0, 0.05, 1.6) ? 1 : 0.001), -0.12); }
    if (s.step === 1) { p.curve((u) => [-460 + u * 920, 120 - u * 210 + sin(u * 11) * 26], { ink: 'a', w: 12, k: s.k(1, 1.4) }); const u = clamp(s.u(1) * 0.16); p.man(-460 + u * 920, 118 - u * 210 + sin(u * 11) * 26, 100 * (1 - u * 0.75), { walk: s.t * 5 }); for (let i = 0; i < 2; i++) p.at(-190 + i * 230, -120 + i * 30, () => p.box(-84, -52, 168, 104, { ink: 'c', full: 0.12 }).line(hills(-70, 10, 30, 50, i + 2, 16), { ink: 'a' }).box(50, -42, 24, 28, { ink: 'r', w: 3 }).text(i ? 'STILL GOING' : 'GOING WELL', 0, 42, { px: 17, typed: true }), s.k(1, 0.4, 2 + i * 1.6), 0.1 - i * 0.2); }
    if (s.step >= 2) p.man(0, 170, 260, { arm: 0.2, w: 7, k: s.k(2) }).text('?', 170, -40, { px: 150, ink: 'd', k: s.k(2, 0.4, 1) });
  },
  towel(p, s) {
    p.line([[-170, -130], [170, -130]], { ink: 'c', w: 9, k: s.k(0) }); p.at(0, -130, () => { const e = [[-110, 0]]; for (let i = 0; i <= 14; i++) e.push([-110 + i * 220 / 14, 230 + sin(i * 0.9 + s.t * 1.4) * 5]); e.push([110, 0]); p.line(e, { ink: 'a', w: 5, full: 0.14, k: s.k(0, 1.4) }); for (const y of [170, 188]) p.line([[-108, y], [108, y]], { ink: 'r', w: 6, k: s.k(0, 1, 0.8) }); });
    for (const x of [-290, 290]) p.line([[x, 190], [x, 40]], { ink: 'd', w: 8, k: s.k(0) }).dot(x, 34, 12, 'd'); p.curve((u) => [-290 + u * 580, 46 + sin(u * PI) * 60], { ink: 'r', w: 9, k: s.k(0, 1, 1) }); p.text('AFTER YOU', 0, 176, { px: 28, ink: 'c', k: s.k(0, 1, 2) });
  },
  week(p, s) {
    const d = ['MON', 'WED', 'THU', 'FRI', 'SAT', 'SUN'], o = ease(s.k(0, 1.2, 1)); d.forEach((w, i) => { const x = -360 + (i ? i * 118 + o * 118 : 0) * 0.98; p.box(x - 50, -60, 100, 120, { ink: 'a', k: s.k(0, 0.4, i * 0.08), full: 0.05 }).text(w, x, 0, { px: 32 }); }); p.at(-360 + 116, mix(-260, 0, ease(s.k(0, 0.7, 2))), () => p.box(-50, -60, 100, 120, { ink: 'r', full: 0.16 }).text('TUE', 0, 0, { px: 32, ink: 'r' }));
    if (s.step >= 1) p.at(120, 150, () => p.box(-50, -46, 100, 80, { ink: 'r', full: 0.1, k: s.k(1) }).text('TUE', 0, -4, { px: 28, ink: 'r', k: s.k(1) }), 1, 0.1).tag('SPARE', 250, 160, 172, 150, s.k(1, 0.6, 0.5));
  },
  tea(p, s) {
    const steam = (x, y) => { for (let i = 0; i < 3; i++) p.curve((u) => [x - 24 + i * 24 + sin(u * 7 + s.t * 3 + i) * 10, y - u * 100], { ink: 'c', w: 3 }); }; if (s.step < 1) { p.at(0, 60, () => p.line([[-110, -70], [-84, 80], [84, 80], [110, -70]], { shut: true, w: 7, k: s.k(0), full: 0.06 }).ring(118, -4, 40, { from: -1.4, turn: 2.8, w: 9, k: s.k(0) }).line([[-160, 96], [160, 96]], { ink: 'd', w: 6 })); steam(0, -30); const u = clamp(s.t * 0.5); p.at(-220 + u * 190, -150 + u * 130, () => p.ring(0, 0, 34, { ry: 15, ink: 't', full: 0.4 }).line([[-34, 0], [34, 0]], { ink: 't', w: 2 }), 1 - u * 0.4, u * 5); return; }
    p.at(0, 70, () => { for (let i = 0; i < 20; i++) p.at(0, 0, () => p.line([[120, 0], [160 + 16 * sin(s.t * 5 + i * 3), 0]], { ink: 'r', w: 5 }), 1, i * TAU / 20 + s.t * 0.2); p.ring(0, 0, 100, { ink: 'a', full: 0.55 + 0.1 * sin(s.t * 6), w: 6 }).ring(0, -96, 60, { from: PI, turn: PI, ink: 'c', w: 8 }).line([[92, -30], [160, -70]], { ink: 'a', w: 16 }); }); steam(170, -20); p.text('LEVEL 2', -330, 170, { px: 30, ink: 'd', k: s.k(1) });
  },
  hole(p, s) {
    if (s.step < 1) { p.at(0, 30, () => { p.line([[-110, -110], [-84, 130], [84, 130], [110, -110]], { w: 7, k: s.k(0) }).ring(0, -110, 110, { ry: 22, k: s.k(0), ink: 'a' }).ring(0, -110, 130, { from: PI, turn: PI, ink: 'c', k: s.k(0), w: 4 }); p.ring(0, 50, 46, { ry: 30, ink: 'c', w: 5, k: s.k(0, 0.5, 1.2) }); for (let i = 0; i < 4; i++) { const u = (s.t * 0.8 + i / 4) % 1; p.dot(-20 + i * 14, 60 + u * 120, 5, 't', 1 - u); } }); return; }
    p.line([[-460, 150], [40, 150]], { ink: 'd', w: 7 }).line([[230, 150], [460, 150]], { ink: 'd', w: 7 }); const j = s.t % 1.4 < 0.3 ? -8 : 0; p.at(-190 + ((s.t * 30) % 60), 110 + j, () => { p.box(-150, -70, 230, 70, { ink: 'a', w: 6, full: 0.06 }).line([[80, 0], [80, -96], [130, -96], [160, -50], [160, 0]], { shut: true, ink: 'a', w: 6 }); for (const x of [-100, 0, 120]) p.ring(x, 14, 24, { ink: 'c', w: 6 }); for (let i = 0; i < 3; i++) p.ring(-110 + i * 74, -76, 30, { ry: 10, ink: 'c', full: 0.0 }); }); p.ring(135, 150, 94, { ry: 20, ink: 'r', w: 5, k: s.k(1, 0.4, 0.8) }).tag('ROAD (WAS)', 210, 20, 140, 134, s.k(1, 0.7, 1.4), 'r');
  },
  moor(p, s) {
    const land = (k = 1) => p.line(hills(-470, 470, 74, 16, 3), { ink: 'a', w: 5, k }), wet = (n = 40) => { for (const [a, b, c] of some(n, 9)) { const y = ((b + s.t * (0.7 + c * 0.4)) % 1) * 420 - 210, x = a * 940 - 470; p.line([[x, y], [x - 4, y + 16]], { ink: 't', w: 2 }); } };
    const bus = (x, y, z = 1, ink = 'c') => p.at(x, y, () => { p.box(-62, -58, 124, 50, { ink, full: 0.10 }); for (let i = 0; i < 4; i++) p.box(-52 + i * 28, -48, 20, 17, { ink: 'd', w: 2.5 }); p.ring(-36, -6, 11, { ink, w: 4 }).ring(38, -6, 11, { ink, w: 4 }); }, z);
    if (s.step === 0) {
      p.ring(-210, 66, 104, { from: PI, turn: PI, ink: 'r', w: 6, k: s.k(0, 1.2), full: 0.0 }); land(s.k(0, 1.6)); wet();
      for (const [a, b] of some(30, 5)) { const x = a * 920 - 460, y = 100 + b * 100; for (const d of [-7, 0, 8]) p.line([[x, y], [x + d, y - 15 - b * 9]], { ink: 'd', w: 2.5, k: s.k(0, 0.6, a) }); }
      p.ring(240, 150, 74, { ry: 17, ink: 'c', w: 3, k: s.k(0, 0.7, 2.2) }).tag('DRIER', 330, -70, 250, 134, s.k(0, 0.7, 2.6)); p.man(238, 152, 74, { k: s.k(0, 0.6, 2.4), arm: 0.2 });
    }
    if (s.step === 1) { land(); wet(24); ['MINES', 'FARMS', 'HOLIDAYS'].forEach((w, i) => p.at(-290 + i * 290, 10, () => { const k = s.k(1, 0.5, i * 0.9); p.box(-104, -104, 208, 84, { ink: 'c', k, full: 0.06 }).line([[-60, -20], [-60, 96]], { ink: 'd', w: 7, k }).line([[60, -20], [60, 96]], { ink: 'd', w: 7, k }).text(w, 0, -62, { px: 38, k }); p.line([[-116, 0], [116, -124]], { ink: 'r', w: 10, k: s.k(1, 0.25, i * 0.9 + 0.8) }); })); }
    if (s.step === 2) { land(); wet(24); const x = -330 + clamp(s.u(2) * 0.24) * 300; p.box(120, -76, 260, 96, { ink: 'c', full: 0.08 }).line([[170, 20], [170, 92]], { ink: 'd', w: 7 }).line([[330, 20], [330, 92]], { ink: 'd', w: 7 }).text('NOTHING', 250, -26, { px: 44 }); p.man(x, 112, 150, { walk: s.u(2) * 0.24 < 1 ? s.t * 5 : null, arm: s.u(2) > 4.4 ? 0.55 : 0.15 }); p.line([[-60, 140], [-30, 172], [36, 96]], { ink: 't', w: 12, k: s.k(2, 0.5, 4.8) }).text('STILL', 110, 150, { px: 34, ink: 't', k: s.k(2, 0.5, 5.1) }); }
    if (s.step >= 3) { land(); wet(24); const n = 15; for (let i = 0; i < n; i++) { const u = clamp((s.u(3) - i * 0.42) / 1.1), r = floor(i / 5), z = 1 - r * 0.16; if (u > 0) bus(mix(-620, 330 - (i % 5) * 172 * z - r * 22, ease(u)), 178 - r * 58, z, i === n - 1 ? 'r' : 'c'); } p.line([[430, 200], [430, -60]], { ink: 'd', w: 7 }).box(384, -120, 92, 62, { ink: 'r', w: 5, full: 0.1 }).text('BUS', 430, -88, { px: 30, ink: 'r' }); }
  },
  lift(p, s) {
    const cage = (x, y, z = 1) => p.at(x, y, () => { p.box(-34, -84, 68, 84, { ink: 'c', w: 5, full: 0.06 }); for (let i = -1; i < 2; i++) p.line([[i * 22 - 11, -34], [i * 22 + 11, 0]], { ink: 'a', w: 2 }).line([[i * 22 + 11, -34], [i * 22 - 11, 0]], { ink: 'a', w: 2 }); p.man(0, -2, 62, { w: 3 }); }, z);
    if (s.step === 0) {
      const u = (s.t * 0.22) % 1, y = -120 + ease(clamp(u * 1.15)) * 306; p.line([[-460, -150], [-190, -150]], { ink: 'a', w: 6, k: s.k(0) }).line([[-90, -150], [470, -150]], { ink: 'a', w: 6, k: s.k(0) });
      for (const x of [-190, -90]) p.line([[x, -150], [x, 210]], { ink: 'd', w: 5, k: s.k(0, 1.2) }); p.line([[-140, -205], [-140, y - 60]], { ink: 'd', w: 3 }); cage(-140, y, 0.72); p.text('1½ MINUTES', -330, 30, { px: 32, k: s.k(0, 0.7, 0.8) });
      const st = []; for (let i = 0; i <= 26; i++) { const f = floor(i / 9), q = i % 9, x = f % 2 ? 300 - q * 22 : 100 + q * 22; st.push([x, -150 + i * 13], [x + (f % 2 ? -22 : 22), -150 + i * 13]); } p.line(st, { ink: 'c', w: 4, k: s.k(0, 2.2, 1.6) });
      p.man(150 + sin(s.t * 0.3) * 4, -114, 40, { w: 2.6, ink: 'r', walk: s.t * 3, k: s.k(0, 0.4, 2) }).text('19 YEARS', 390, 40, { px: 32, ink: 'r', k: s.k(0, 0.7, 3) });
    }
    if (s.step === 1) {
      const past = (i, f) => { const y = 330 - ((s.u(1) * 92 + 60 + i * 215) % 860); if (abs(y) < 330) p.at(0, y, f); }; for (const x of [-60, 60]) p.line([[x, -214], [x, 214]], { ink: 'd', w: 5 });
      for (let i = 0; i < 9; i++) { const y = 230 - ((s.u(1) * 92 + i * 52) % 468); for (const q of [-1, 1]) p.line([[q * 60, y], [q * 460, y + 14 * sin(i * 3 + q)]], { ink: 'd', w: 1.6 }); } cage(0, 46, 0.95);
      past(0, () => { p.line([[90, -60], [440, -40], [440, 40], [90, 20]], { shut: true, ink: 'd', full: 0.5 }).text('COAL', 260, -8, { px: 36 }); });
      past(1, () => p.box(-430, -44, 340, 88, { ink: 't', full: 0.08 }).ring(-260, 0, 34, { ink: 'r', w: 9 }).line([[-330, 0], [-190, 0]], { ink: 'c', w: 12 }));
      past(2, () => p.curve((u) => [270 + cos(u * TAU * 3.2) * (12 + u * 96), sin(u * TAU * 3.2) * (12 + u * 96)], { ink: 'a', w: 6, n: 90 }));
      past(3, () => p.line([[-450, -76], [-390, 10], [-350, -20], [-290, 84], [-230, 0], [-190, 34], [-110, -76]], { shut: true, ink: 'c', full: 0.08, w: 5 }));
    }
    if (s.step === 2) { p.box(-120, -196, 240, 392, { ink: 'a', w: 6, full: 0.05, k: s.k(2) }).text('DOWN', 0, -160, { px: 30, k: s.k(2) }); const on = floor(s.t * 2) % 2; p.ring(0, -96, 34, { ink: 'c', w: 6, full: on ? 0.7 : 0.1, k: s.k(2) }); for (let i = 0; i < 8; i++) p.ring(i % 2 ? 50 : -50, -26 + floor(i / 2) * 58, 19, { ink: 'd', w: 5, k: s.k(2, 0.4, i * 0.08) }); p.curve((u) => [34 + u * 270, -96 + sin(u * PI) * 40], { ink: 't', w: 5, k: s.k(2, 0.8, 1.2) }).ring(340, -100, 34, { ink: 't', from: PI, turn: PI, k: s.k(2, 0.4, 1.8) }).line([[300, -98], [380, -98]], { ink: 't', k: s.k(2, 0.4, 1.8) }); for (let i = 0; i < 4; i++) p.curve((u) => [-68 - u * (90 + i * 16), -26 + i * 58 + u * u * 70], { ink: 'd', w: 3, k: s.k(2, 0.6, 1.4 + i * 0.1) }); p.text('LOVELY, THANK YOU', -300, 30, { px: 26, ink: 'd', k: s.k(2, 1, 2.4) }); }
    if (s.step >= 3) { p.ring(-230, -20, 118, { ry: 118, ink: 'a', w: 8, k: s.k(3), full: 0.05 }); for (let i = -4; i <= 4; i++) { const h = Math.sqrt(1 - (i * 0.21) ** 2) * 98; p.line([[-230 + i * 23, -20 - h], [-230 + i * 23, -20 + h]], { ink: 'd', w: 5, k: s.k(3, 0.6, 0.3) }); } for (let i = 0; i < 3; i++) { const u = (s.t * 0.6 + i / 3) % 1; p.dim(1 - u, () => p.ring(-230, -20, 130 + u * 150, { from: -0.5, turn: 1, ink: 'c', w: 5 })); } p.man(250, 170, 250, { w: 6, arm: 0.35 + 0.08 * sin(s.t * 3), k: s.k(3, 0.8, 0.6), face: -1 }).box(330, -30, 92, 74, { ink: 't', k: s.k(3, 0.5, 1.2) }).text('METER', 376, 62, { px: 22, ink: 't', k: s.k(3, 0.5, 1.4) }); p.text('OH. IS IT ON?', 190, -160, { px: 34, k: s.k(3, 0.9, 1.6) }); }
  },
  purpose(p, s) {
    if (s.step === 0) { const n = 9; for (let i = 0; i < n; i++) p.line([[-300, -150 + i * 36], [300 - (i * 83) % 200, -150 + i * 36]], { ink: 'c', w: 7, k: s.k(0, 0.3, i * 0.12) }); p.line([[-330, 160], [330, -170]], { ink: 'r', w: 12, k: s.k(0, 0.4, 2) }); if (s.t > 3) p.text('OH ALL RIGHT', 0, 190, { px: 34, ink: 'a', k: s.t - 3 }); }
    if (s.step === 1) p.text('18th EDITION, p. 1', 0, -170, { px: 26, ink: 'd' }).text('See Buns.', 0, 0, { px: 90, ink: 'c', k: s.k(1, 1) });
    if (s.step >= 2) p.man(0, 150, 280, { arm: 0.85 + 0.12 * sin(s.t * 6), w: 7, k: s.k(2) }).text('17th EDITION', 0, -190, { px: 26, ink: 'd' });
  },
  form(p, s) {
    for (let i = 0; i < 7; i++) { const z = 0.78 ** i; p.at(-60 + i * 16, -6 + i * 10, () => p.dim(s.k(0, 0.4, i * 0.25), () => { p.box(-190, -190, 380, 380, { ink: i % 2 ? 'c' : 'a', w: 4, full: 0.03 }).text(i ? 'FORM FOR A FORM' : 'FORM', 0, -160, { px: 32 }); for (let j = 0; j < 2; j++) p.line([[-160, -120 + j * 24], [160, -120 + j * 24]], { ink: 'd', w: 3 }); }), z, s.step ? 0.02 * sin(s.t + i) : 0); }
    if (s.step >= 1) p.at(290, 20, () => p.box(-130, -44, 260, 88, { ink: 'r', w: 7 }).text('OUT OF PRINT', 0, 2, { px: 34, ink: 'r' }), mix(2, 1, ease(s.k(1, 0.3))), 0.12);
  },
  dice(p, s) {
    if (s.step === 0) for (let i = 0; i < 65; i++) { const x = -420 + (i % 13) * 70, y = -160 + floor(i / 13) * 80, hit = i === 33; p.dim(s.k(0, 0.3, i * 0.03), () => p.text(hit && s.t > 3 ? 'YES' : 'NO', x, y, { px: hit && s.t > 3 ? 34 : 24, ink: hit && s.t > 3 ? 'r' : 'd' })); }
    if (s.step === 1) { for (const q of [-1, 1]) p.man(q * mix(420, 120, clamp(s.u(1) * 0.6)) - 160, 170, 150, { face: -q, walk: s.u(1) < 1.7 ? s.t * 6 : null, lift: s.u(1) > 2 ? 0.5 : 0, arm: s.u(1) > 2 ? 0.7 : 0 }); const u = clamp(s.u(1) * 0.7 - 1.2); p.at(270, mix(-190, 120, u * u), () => p.box(-50, -10, 100, 20, { ink: 'a', full: 0.3 }).line([[-46, -13], [46, -13]], { ink: 'c', w: 7 }), 1, (1 - u) * 9); p.line([[190, 140], [350, 140]], { ink: 'd', w: 6 }); }
    if (s.step === 2) { p.line([[-330, 60], [-60, 60], [-60, 180], [-330, 180]], { shut: true, ink: 'a', full: 0.06, k: s.k(2) }).at(-195, 20, () => p.box(-90, -34, 180, 68, { ink: 'c', k: s.k(2) }).text('BACK IN 5 MIN', 0, 0, { px: 22, k: s.k(2) })); p.ring(-195, -110, 58, { k: s.k(2) }); for (const [l, v] of [[44, 1.6], [28, 0.14]]) p.line([[-195, -110], [-195 + sin(s.t * v * 3) * l, -110 - cos(s.t * v * 3) * l]], { ink: 'c', w: 5 }); for (let i = 0; i < 4; i++) p.dim(s.k(2, 0.4, 0.8 + i * 0.9), () => p.man(80 + i * 90, 178, 130, { face: i % 2 ? -1 : 1, arm: 0.6 + 0.3 * sin(s.t * 6 + i) })); }
    if (s.step >= 3) { const tip = ease(s.k(3, 0.6, 0.4)); p.line([[-360, 170], [-160, 170]], { w: 12, ink: 'd' }).line([[-260, 170], [-260 + sin(mix(-0.7, 0.7, tip)) * 220, 170 - cos(mix(-0.7, 0.7, tip)) * 220]], { w: 10, ink: 'c' }).dot(-260 + sin(mix(-0.7, 0.7, tip)) * 220, 170 - cos(mix(-0.7, 0.7, tip)) * 220, 16, 'r'); const u = s.u(3), back = clamp((u - 3.4) / 1.4), out_ = ease(clamp((u - 0.9) / 0.6)) * (1 - ease(back)); [['HAT', 0, -90], ['CUP', 130, -90], ['MOON', 260, -90], ['BUN', 0, 60], ['WEST', 130, 60], ['YOU', 260, 60]].forEach(([w, x, y], i) => { p.box(x - 56, y - 46, 112, 92, { ink: 'd', w: 2 }); p.at(x + sin(i * 9 + u) * 120 * out_, y + cos(i * 5 + u) * 90 * out_, () => p.text(w, 0, 0, { px: 32, ink: i === 5 ? 'r' : 'c' }), 1, sin(i * 7) * 2 * out_); }); }
  },
  // ---------------------------------------------------------------- later on
  lever(p, s) {
    p.line([[-460, 180], [460, 180]], { ink: 'd', w: 5 });
    const pull = ease(s.k(2, 0.9, 0.5)), a = mix(-0.6, 0.65, pull);
    p.at(250, 180, () => p.box(-60, -120, 120, 120, { k: s.k(0), full: 0.05 }).line([[0, -120], [sin(a) * 170, -120 - cos(a) * 170]], { w: 10, k: s.k(0) }).dot(sin(a) * 178, -120 - cos(a) * 178, 17, 'r'));
    // An umbrella, and what's grown up round it.
    p.at(-190, 60, () => p.ring(0, -40, 120, { from: PI, turn: PI, k: s.k(1), ink: 'a' }).line([[0, -40], [0, 96], [-16, 112], [-32, 96]], { k: s.k(1), ink: 'a', w: 6 }));
    for (let i = 0; i < 7; i++) p.dim(s.k(1, 0.6, 1 + i * 0.12), () => p.at(-370 + i * 60, 180, () => p.box(-7, -34, 14, 34, { ink: 'c', w: 3 }).dot(0, -46 - 3 * sin(s.t * 9 + i * 3), 6, 'a')));
    if (s.step < 1) p.globe(-190, 0, 110, { t: s.t, k: s.k(0, 1.4) }).text('BYE', -190, 160, { px: 34, ink: 'd', k: s.k(0, 0.6, 1.2) });
    p.dim(pull, () => p.ring(0, 260, 400, { from: PI * 1.1, turn: PI * 0.8, ink: 'a', w: 14 }));
  },
  locals(p, s) {
    p.line([[-460, 170], [460, 170]], { ink: 'd', w: 5 });
    const hat = [[[-22, 0], [22, 0], [18, -10], [14, -34], [-14, -34], [-18, -10]], [[-26, 0], [0, -46], [26, 0]], [[-30, 0], [-20, -20], [20, -20], [30, 0]]];
    for (let i = 0; i < 5; i++) p.at(-360 + i * 150, 170 - abs(sin(s.t * 2.2 + i * 1.3)) * 5, () => {
      p.ring(0, -70, 52, { ry: 32, k: s.k(0, 1, i * 0.2) }).ring(56, -118, 21, { k: s.k(0, 1, i * 0.2) });
      for (const x of [-32, -14, 14, 32]) p.line([[x, -44], [x, 0]], { w: 5, k: s.k(0, 1, i * 0.2) });
      p.at(58, -136, () => p.line(hat[i % 3], { shut: true, ink: 'a', full: 0.2, k: s.k(0, 0.6, 1 + i * 0.2) }));
    });
    p.dim(s.k(1), () => p.ring(-170, -140, 58, { ry: 34, ink: 't', full: 0.12 }).text('OR', 0, -138, { px: 34, ink: 'd' }).man(170, -84, 116));
    p.dim(s.k(2), () => { for (let i = 0; i < 5; i++) p.text('!', -300 + i * 150, -10 - 8 * abs(sin(s.t * 3 + i)), { px: 40, ink: 'a' }); });
  },
  stones(p, s) {
    p.line([[-460, 160], [460, 160]], { ink: 'd', w: 5 });
    const up = 0.5 + 0.5 * s.k(1, 2.4);
    p.dim(s.k(1), () => p.ring(0, 160 - up * 150, 44, { ink: 'a', full: 0.4 }));
    for (let i = 0; i < 8; i++) {
      const x = -400 + i * 100 + (i > 3 ? 100 : 0), h = 130 + (i * 37) % 50, tip = i === 6 ? 0.22 * s.k(2) : 0;
      p.at(x, 160, () => p.line([[-24, 0], [-20, -h], [14, -h - 12], [26, 0]], { shut: true, k: s.k(0, 1, i * 0.12), ink: i === 6 && s.step >= 2 ? 'r' : 'c', full: 0.06 }), 1, tip);
    }
    p.line([[-64, 160], [-58, -60], [-26, -60], [-30, 160]], { shut: true, k: s.k(0) }).line([[64, 160], [58, -60], [26, -60], [30, 160]], { shut: true, k: s.k(0) }).box(-90, -100, 180, 38, { k: s.k(0, 1, 0.6), full: 0.06 });
  },
  roofs(p, s) {
    p.line([[-460, 170], [460, 170]], { ink: 'd', w: 5 });
    const one = (x, k, z = 1, ink = 'c') => p.at(x, 170, () => p.box(-80, -110, 160, 110, { k, ink, w: 6, full: 0.04 }).line([[-108, -106], [0, -200], [108, -106]], { k, ink: 'a', w: 9 }).box(-18, -62, 36, 62, { k, ink: 'a', w: 4 }), z);
    if (s.step < 1) for (const [a, b, c] of some(50, 5)) { const y = -210 + ((b + s.t * (0.7 + c * 0.4)) % 1) * 380, x = a * 900 - 450; if (abs(x) > 104 || y < -30 + abs(x) * 0.9) p.line([[x, y], [x - 3, y + 18]], { ink: 't', w: 3 }); }
    one(0, s.k(0, 1.2, 0.8));
    if (s.step >= 1) one(-250, s.k(1)), one(250, s.k(1, 1, 1.6)), p.man(330 + min(150, s.u(1) * 22), 168, 90, { walk: s.t * 6 });
    if (s.step >= 2) p.man(110, 168, 290, { k: s.k(2), w: 6 }).ring(110, -128, 60, { from: PI * 1.1, turn: PI * 0.8, ink: 'r', k: s.k(2, 0.5, 0.8) });
  },
  museum(p, s) {
    p.line([[-460, 170], [460, 170]], { ink: 'd', w: 5 }).line([[-270, -60], [0, -190], [270, -60]], { shut: true, k: s.k(0), w: 7, full: 0.05 });
    for (let i = 0; i < 6; i++) p.box(-240 + i * 89, -52, 34, 190, { k: s.k(0, 1, i * 0.1), w: 5 });
    p.box(-280, 140, 560, 28, { k: s.k(0), w: 5 });
    if (s.step < 1) p.at(0, 60, () => p.box(-92, -30, 184, 60, { ink: 'r', full: 0.3, k: s.k(0, 0.5, 1) }).text('CLOSED', 0, 2, { px: 36, k: s.k(0, 0.5, 1) }), 1, -0.08);
    if (s.step === 1) for (let i = 0; i < 10; i++) p.dim(s.k(1, 0.4, i * 0.16), () => p.at(-380 + (i % 5) * 190, i < 5 ? -20 : 90, () => p.line([[-34, 0], [34, 0], [22, -6], [18, -34], [-18, -34], [-22, -6]], { shut: true, ink: 'a', full: 0.25, w: 4 })));
    if (s.step >= 2) p.at(0, 138, () => p.line([[-30, 0], [-30, -60], [30, -60], [30, 0]], { ink: 'a', k: s.k(2), w: 7 }).line([[-30, -60], [-30, -140]], { ink: 'a', k: s.k(2), w: 7 }));
  },
  town(p, s) {
    p.line([[-460, 170], [460, 170]], { ink: 'd', w: 5 });
    const eye = s.k(0, 4);
    for (let i = 0; i < 11; i++) {
      const h = (60 + (i * 53) % 70) * (1 + eye * (0.7 + (i * 31 % 17) / 17)), x = -440 + i * 82;
      p.box(x, 170 - h, 62, h, { k: s.k(0, 0.8, i * 0.08), w: 4 });
      for (let j = 0; j < floor(h / 30); j++) for (const q of [0, 1]) if ((i * 7 + j * 5 + q * 3) % 4 < 1 + 2 * s.k(1)) p.dim(0.35 + 0.65 * s.k(1), () => p.box(x + 10 + q * 26, 170 - h + 10 + j * 30, 14, 14, { ink: 'a', full: 0.6, w: 2 }));
    }
  },
  slipone(p, s) {
    p.ring(0, 760, 640, { from: PI * 1.2, turn: PI * 0.6, ink: 't', k: s.k(0) });
    p.at(0, -40, () => {
      for (const y of [-110, 110]) p.line([[-330, y], [330, y]], { ink: 'r', w: 8, k: s.k(0) });
      for (let i = 0; i < 12; i++) p.line([[-330 + i * 60, -110], [-330 + (i + (i % 2 ? 1 : 0)) * 60 - (i % 2 ? 60 : 0), 110]], { ink: 'd', w: 4, k: s.k(0, 0.7, 0.5 + i * 0.08) });
      p.globe(0, 0, 84, { t: s.t, k: s.k(1, 1.4) });
      p.dim(s.k(1, 1, 1), () => p.ring(0, 0, 98, { from: s.t, turn: 1.2, ink: 'a', w: 6 }));
      if (s.step >= 2) p.man(-300 + min(150, s.u(2) * 40), 108, 80, { walk: s.u(2) < 3.7 ? s.t * 6 : null, k: s.k(2) }).line([[-140, 6], [-100, 6], [-100, 56], [-140, 56]], { shut: true, ink: 'a', k: s.k(2, 0.5, 1) });
    }, 1, -0.10);
  },
  oddity(p, s) {
    (ODD[s.game.shift.world.odd ?? 0] ?? ODD[0])(p, s);
  },
  spoon(p, s) {
    const sp = (x, z, ink) => p.at(x, 0, () => p.ring(0, -90, 34, { ry: 52, ink, full: 0.12, w: 6 }).line([[0, -38], [0, 130]], { ink, w: 11 }), z); if (s.step < 1) { sp(0, 1.25 * ease(s.k(0, 0.8)) + 0.001, 'a'); for (let i = 0; i < 12; i++) p.at(0, -100, () => p.line([[130, 0], [160 + 10 * sin(s.t * 3 + i), 0]], { ink: 'd', w: 4 }), 1, i * TAU / 12); return; }
    p.box(-300, 30, 600, 150, { w: 8, ink: 'a', full: 0.05, k: s.k(1) }).ring(0, 110, 24, { ink: 'c', k: s.k(1) }); for (let i = 0; i < 13; i++) p.at(-260 + i * 43, 60, () => p.ring(0, -70, 15, { ry: 23, ink: i % 3 ? 'c' : 't', w: 4 }).line([[0, -48], [0, 0]], { ink: i % 3 ? 'c' : 't', w: 5 }), s.k(1, 0.3, 0.4 + i * 0.1), (i % 5 - 2) * 0.25);
  },
};
