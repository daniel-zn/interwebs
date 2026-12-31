// Odds: the pack it deals from, what's printed on everything, and the odd thing it leaves on a world.
import assert from 'node:assert/strict';
import test from 'node:test';
import { pack, unpack } from '../src/code.js';
import { LANDING, PLACES, RI, bumps, topFree } from '../src/layout.js';
import { MAKE } from '../src/chances.js';
import { Deck } from '../src/odds.js';
import { KINDS, SPOTS } from '../src/oddities.js';
import { CHANCES, ODDITIES, ODD_NOTES } from '../src/script.js';
import { skinOf } from '../src/shapes.js';
import { Shift } from '../src/state.js';

const rnd = (s) => () => ((s = (s * 16807) % 2147483647) / 2147483647);

/** The pack deals every card once before any comes round again, and never the same one twice running. */
test('everything comes up once before anything comes up again, and never twice running', () => {
  for (let seed = 1; seed < 40; seed++) {
    const ids = Object.keys(CHANCES), d = new Deck(ids, rnd(seed * 991)), out = Array.from({ length: ids.length * 6 }, () => d.deal());
    for (let i = 0; i < 6; i++) assert.equal(new Set(out.slice(i * ids.length, (i + 1) * ids.length)).size, ids.length);
    out.forEach((c, i) => assert.ok(!i || c !== out[i - 1], `${c}, twice`));
  }
});

/** Every chance has something behind it and a ticket, and its words fit on the board. */
test('there’s something behind every ticket, and it fits on the board', () => {
  assert.deepEqual(Object.keys(MAKE).sort(), Object.keys(CHANCES).sort());
  assert.ok(Object.keys(CHANCES).length >= 9);
  for (const [id, c] of Object.entries(CHANCES)) {
    for (const t of [c.odds, c.name]) assert.ok(/^[A-Z0-9 ,.]{3,18}$/.test(t), `${id}: ${t}`);
    for (const t of [c.says, c.stint, c.after, c.ticket, ...(c.cards ?? []).flat()].filter(Boolean)) assert.ok(t.length < 125 && !/["']/.test(t), `${id}: ${t}`);
    assert.ok(c.ticket && (c.says || c.cards || id === 'chord'), id);
  }
  for (const [id, n] of Object.entries(ODD_NOTES)) for (const t of [n].flat()) assert.ok(t && !/["']/.test(t), id);
});

/** The odds shop is far enough from its neighbours not to overlap them. */
test('its shop’s clear of the ones either side', () => {
  const p = PLACES.find((q) => q.id === 'odds');
  for (const q of PLACES) if (q !== p) assert.ok(Math.abs(q.th - p.th) * RI > 13, `${q.id}: ${(Math.abs(q.th - p.th) * RI).toFixed(1)} m`);
});

/** Links made before oddities existed still open unchanged, and an unknown oddity counts as none. */
test('a link from before there were oddities is the same link, and has none', () => {
  const old = 'AQAQkgECA7-MjwEB____gAAAAQECAgACAQAAEFVwcGVyIEZlbm5lcmZvcmQTPg', w = unpack(old);
  assert.equal(w.name, 'Upper Fennerford');
  assert.equal(w.odd, 0);
  assert.equal(pack(w), old);
  for (let odd = 1; odd <= KINDS; odd++) {
    const code = pack({ ...w, odd }), back = unpack(code);
    assert.equal(back.odd, odd);
    assert.equal(back.name, w.name);
    assert.ok(code.length <= old.length + 2);
    assert.equal(pack(back), code);
  }
  for (const odd of [KINDS + 1, 60, 127]) assert.equal(unpack(pack({ ...w, odd })).odd, 0, `there’s no ${odd}`);
});

/** The certificate names the world's oddity, and says so when there isn't one. */
test('the certificate says which', () => {
  const s = new Shift(7), row = () => s.describe().find(([k]) => k === 'Oddity')[1];
  assert.equal(ODDITIES.length, KINDS + 1);
  assert.equal(row(), ODDITIES[0]);
  for (let i = 1; i <= KINDS; i++) {
    s.world.odd = i;
    assert.equal(row(), ODDITIES[i]);
  }
  s.world.odd = undefined;
  assert.equal(row(), ODDITIES[0]);
});

/** Oddities stand within reach of the landing without crowding it, where you can walk. */
test('they stand where you’ll come across them, and not in the way', () => {
  for (const [i, s] of SPOTS.entries()) if (s) for (const [x, z] of [s.at, ...(s.also ? [s.also] : [])]) {
    const d = Math.hypot(x - LANDING.x, z - LANDING.z);
    assert.ok(d > (i === 2 ? 45 : 60) && d < 200, `${ODDITIES[i]}: ${d.toFixed(0)} m`);
    assert.ok(Number.isFinite(bumps(x, z)));
    if (i !== 2) assert.ok(topFree(x, z, []), `${ODDITIES[i]} is somewhere you can walk`);
  }
});

/** A generated skin has no holes, faces outwards, and holds the volume it should. */
test('a skin closes up, and faces outwards', () => {
  const g = skinOf((x, y, z) => Math.hypot(x, y * 1.4, z) - 0.8, [-1, -1, -1], [1, 1, 1], 24), p = g.attributes.position.array, x = g.index.array, edges = new Map();
  let volume = 0;
  for (let i = 0; i < x.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((j) => p.slice(x[i + j] * 3, x[i + j] * 3 + 3));
    volume += (a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
    for (let j = 0; j < 3; j++) {
      const e = [x[i + j], x[i + (j + 1) % 3]], k = e.toSorted((q, r) => q - r).join();
      edges.set(k, (edges.get(k) ?? 0) + (e[0] < e[1] ? 1 : -1));
    }
  }
  assert.ok([...edges.values()].every((n) => n === 0), 'every edge is shared');
  assert.ok(Math.abs(volume - 4 / 3 * Math.PI * 0.8 ** 3 / 1.4) < 0.08, volume.toFixed(3));
});
