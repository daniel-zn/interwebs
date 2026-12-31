// Shaping a world by hand, and folding one up small enough to go in a link.
import assert from 'node:assert/strict';
import test from 'node:test';
import { BEAST, pack, unpack } from '../src/code.js';
import { Hand, TOOLS, pieces } from '../src/hand.js';
import { DOWN } from '../src/layout.js';
import { Anchor, LEVEL, MARKS, PULL, PUSH, RAD, ROCK, Shape, angle, findSeed, mark } from '../src/sphere.js';
import { SHOTS } from '../src/state.js';

const site = new Anchor(DOWN), seed = 4242;
/** Enough of a planet to press on. */
const world = () => {
  const shape = new Shape(seed, 1, DOWN);
  return { shape, sea: -500, u: { uRaise: { value: 1 } }, remark: (m) => (shape.marks = m) };
};
/** Hold the brush at a place, or drag it from one to another. */
const press = (hand, a, b = a, seconds = 3, alt = 1e6) => {
  for (let t = 0; t <= seconds; t += 1 / 30) hand.update(1 / 30, site.at(a[0] + (b[0] - a[0]) * t / seconds, a[1] + (b[1] - a[1]) * t / seconds), true, alt);
  hand.update(1 / 30, null, false, alt);
};

/** Each tool changes the ground where it's pointed and nowhere else, and undo puts it back. */
test('every tool does what it says, where you pointed it and nowhere else', () => {
  const at = [900e3, 700e3], d = site.at(...at), off = site.at(-2500e3, 700e3), plain = new Shape(seed, 1, DOWN);
  for (const [tool, want] of [[PULL, (h, was) => h > was + 1500], [PUSH, (h) => h < -500], [LEVEL, (h) => h > -500 && h < 0], [ROCK, (h, was) => h < was - 1000]]) {
    const P = world(), hand = new Hand(P);
    hand.tool = tool;
    press(hand, at);
    for (let i = 0; i < 90; i++) hand.update(1 / 30, null, false, 1e6);
    // The very middle of a crater has a bump in it, so look beside that.
    const q = tool === ROCK ? site.at(at[0] + hand.strokes[0].r * 0.4, at[1]) : d;
    assert.ok(want(P.shape.height(q), plain.height(q)), `${TOOLS[tool].name}: ${plain.height(q).toFixed(0)} m became ${P.shape.height(q).toFixed(0)} m`);
    assert.equal(P.shape.height(off), plain.height(off), `${TOOLS[tool].name}: elsewhere is untouched`);
    assert.ok(hand.undo());
    assert.equal(P.shape.height(q), plain.height(q), `${TOOLS[tool].name}: rubbed out`);
    assert.equal(hand.undo(), false, 'nothing left to rub out');
  }
});

/** No tool changes the ground at the landing place. */
test('the landing place stays where it is, whatever you do to it', () => {
  const s = findSeed(DOWN, () => 0.42, 60), plain = new Shape(s, 1, DOWN);
  for (const { kind } of TOOLS) {
    const shape = new Shape(s, 1, DOWN);
    shape.marks = [mark(kind, DOWN, DOWN, 400e3, { to: -3000 })];
    for (const [x, y] of [[0, 0], [300, -200], [-9000, 4000]]) assert.equal(shape.height(site.at(x, y)), plain.height(site.at(x, y)));
    assert.notEqual(shape.height(site.at(150e3, 0)), plain.height(site.at(150e3, 0)));
  }
});

/** Holding longer has more effect, and one drag makes one long stroke. */
test('holding on longer makes more of it, and dragging makes it longer', () => {
  const tap = new Hand(world()), long = new Hand(world());
  press(tap, [900e3, 700e3], undefined, 0.3);
  press(long, [900e3, 700e3], undefined, 3);
  assert.ok(tap.strokes[0].am[0] < 0.2 && long.strokes[0].am[0] === 1);
  const drag = new Hand(world());
  press(drag, [600e3, 700e3], [1500e3, 900e3], 5);
  const s = drag.strokes[0], from = s.pts[0], to = s.pts.at(-1);
  assert.equal(drag.strokes.length, 1, 'one stroke');
  assert.ok(s.pts.length > 3 && angle(from, to) * RAD > 600e3, `${s.pts.length} points, ${(angle(from, to) * RAD / 1000).toFixed(0)} km`);
  assert.equal(pieces(drag.strokes).filter((m) => m.end).length, 1);
});

/** A world stops taking strokes when it's full. */
test('a world only has room for so much', () => {
  const hand = new Hand(world());
  for (let i = 0; i < MARKS + 20; i++) press(hand, [1e6 + i * 1000, 5e5], undefined, 0.07);
  assert.ok(hand.full && hand.count <= MARKS, `${hand.count}`);
});

/** Heights stay finite and within bounds when every kind of mark overlaps. */
test('ground stays ground: no holes, cliffs of glass or numbers that aren’t', () => {
  const shape = new Shape(seed, 2, DOWN), a = site.at(9e5, 6e5), b = site.at(12e5, 7e5);
  shape.marks = [mark(PULL, a, b, 200e3), mark(PUSH, b, a, 60e3, { to: -900 }), mark(LEVEL, a, a, 90e3, { to: 40 }), mark(ROCK, b, b, 50e3), mark(PULL, b, b, 300)];
  for (let i = 0; i < 1500; i++) {
    const h = shape.height(site.at(6e5 + i * 500, 6.5e5 + Math.sin(i) * 9e4));
    assert.ok(Number.isFinite(h) && h > -14000 && h < 16000, String(h));
  }
});

const made = () => {
  const hand = new Hand(world());
  press(hand, [600e3, 700e3], [1500e3, 900e3], 4);
  hand.tool = PUSH;
  press(hand, [-600e3, 300e3]);
  return {
    seed: 987654, heights: 2, dye: 1, moon: 3, lift: 0.8, sea: 0.4, cloud: 0.6, name: 'Tamby Régis', hand: hand.strokes,
    sown: Array.from({ length: SHOTS }, (_, i) => ({ dir: site.at(i * 2e5, -i * 1e5), shell: i % 3 })), beast: Object.fromEntries(Object.keys(BEAST).map((k, i) => [k, (i * 3) % BEAST[k]])),
  };
};

/** A world packed into a link comes back the same, near enough, and the link stays short. */
test('a world survives being folded into a link', () => {
  const w = made(), code = pack(w), back = unpack(code);
  assert.match(code, /^[\w-]+$/);
  assert.ok(code.length < 700, `${code.length} characters`);
  for (const k of ['seed', 'heights', 'dye', 'moon', 'name', 'beast']) assert.deepEqual(back[k], w[k], k);
  for (const k of ['lift', 'sea', 'cloud']) assert.ok(Math.abs(back[k] - w[k]) < 0.003, k);
  back.sown.forEach((s, i) => assert.ok(s.shell === w.sown[i].shell && angle(s.dir, w.sown[i].dir) * RAD < 3));
  // The same ground, near enough that you couldn't tell.
  const [a, b] = [w.hand, back.hand].map((h) => Object.assign(new Shape(w.seed, 2, DOWN), { marks: pieces(h) }));
  for (let i = 0; i < 60; i++) {
    const d = site.at(-9e5 + i * 45e3, 6.5e5);
    assert.ok(Math.abs(a.height(d) - b.height(d)) < 25, `${a.height(d)} and ${b.height(d)}`);
  }
  assert.equal(pack(back), pack(unpack(pack(back))), 'and again');
});

/** Damaged links are refused, and well-formed nonsense is brought within limits. */
test('anything else in a link is turned away', () => {
  const code = pack(made());
  for (const bad of ['', null, undefined, 'hello', '<script>', code.slice(0, -4), `${code}AAAA`, code.replace(/.(?=.{40}$)/, (c) => (c === 'A' ? 'B' : 'A')), 'A'.repeat(7000)]) assert.equal(unpack(bad), null, String(bad).slice(0, 20));
  // Well formed, but full of nonsense: it comes back sensible or not at all.
  let r = 12345;
  for (let i = 0; i < 300; i++) {
    const w = made(), n = () => ((r = (r * 16807) % 2147483647) / 2147483647);
    Object.assign(w, { heights: n() * 255, dye: n() * 255, moon: n() * 200, name: '<b>\u0000x', sown: [{ dir: [0, 1, 0], shell: n() * 255 }] });
    w.hand[0].kind = n() * 255;
    w.hand[0].r = n() * 9e6;
    const b = unpack(pack(w));
    assert.ok(b && b.heights < 3 && b.dye < 3 && b.moon < 5 && b.sown[0].shell < 3 && b.hand[0].kind <= 3 && b.hand[0].r <= 7e5 && b.name === 'bx', JSON.stringify(b?.name));
  }
});

/** Rocks still in the air count, so a world can't be sent off with more marks than fit in a link. */
test('rocks on their way down take up room too', () => {
  const hand = new Hand(world()), rock = TOOLS.findIndex((t) => t.kind === ROCK), at = site.at(1e6, 5e5);
  while (hand.count < MARKS - 1) hand.strokes.push({ kind: PULL, r: 1e5, to: 0, pts: [at, at], am: [1] });
  hand.tool = rock;
  for (let i = 0; i < 4; i++) {
    hand.update(0.01, at, true, 1e6);
    hand.update(0.01, at, false, 1e6);
  }
  assert.equal(hand.falling.length, 1, 'only one fits');
  for (let i = 0; i < 100; i++) hand.update(0.05, at, false, 1e6);
  assert.equal(hand.count, MARKS);
});
