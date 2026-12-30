// The gallery and the pole, without a screen: can you get everywhere, and nowhere you shouldn't?
import assert from 'node:assert/strict';
import test from 'node:test';
import { AMP, END, FLAT, Ground, HILL, LANDING, PLACES, PULPIT, PY, R, RI, RO, SHOP, TARN, TOP, into, out, place, polar, toPolar, topFree, topHeight } from '../src/layout.js';
import { JOBS } from '../src/state.js';

/** Everywhere you can get to from `start`, on a grid. */
function flood(start, free, step = 0.4) {
  const key = (i, j) => `${i},${j}`, seen = new Set([key(0, 0)]), list = [[0, 0]];
  for (let n = 0; n < list.length; n++) {
    const [i, j] = list[n];
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const k = key(i + a, j + b);
      if (seen.has(k) || !free(start[0] + (i + a) * step, start[1] + (j + b) * step)) continue;
      seen.add(k);
      list.push([i + a, j + b]);
    }
  }
  const spots = list.map(([i, j]) => [start[0] + i * step, start[1] + j * step]);
  return { spots, near: (x, z, d) => spots.some(([a, b]) => Math.hypot(a - x, b - z) < d) };
}

test('a place can be turned into world space and back', () => {
  for (const p of PLACES) {
    const [u, v] = into(p.th, ...out(p.th, 3.5, -7));
    assert.ok(Math.abs(u - 3.5) < 1e-9 && Math.abs(v + 7) < 1e-9, p.id);
  }
  const [th, r] = toPolar(...polar(0.4, 480).filter((_, i) => i !== 1));
  assert.ok(Math.abs(th - 0.4) < 1e-9 && Math.abs(r - 480) < 1e-9);
});

test('places are in walking order and don’t overlap', () => {
  for (let i = 1; i < PLACES.length; i++) {
    const a = PLACES[i - 1], b = PLACES[i], gap = (b.th - a.th) * RO;
    const half = (p) => (p.kind === 'shop' || p.kind === 'room' ? SHOP.w / 2 : 4);
    assert.ok(gap > half(a) + half(b), `${a.id} to ${b.id}: ${gap.toFixed(1)} m`);
  }
  const at = JOBS.map((j) => PLACES.indexOf(place(j.at)));
  assert.ok(at.every((n) => n >= 0), 'every job is somewhere');
  assert.deepEqual(at, [...at].sort((a, b) => a - b), 'the yellow line never sends you back');
});

test('from the staff entrance you can reach every shop, pulpit and stretch of deck', () => {
  const g = new Ground(), start = out(place('clock').th, 0.9, 9.6), got = flood(start, (x, z) => g.free(x, z), 0.5);
  for (const p of PLACES) {
    assert.ok(got.near(...out(p.th, 0, -6), 1), `${p.id}: the deck`);
    if (p.kind === 'shop') assert.ok(got.near(...out(p.th, 0, SHOP.d - 1), 1), `${p.id}: the back of the shop`);
    if (p.kind === 'shop' || p.kind === 'launch') assert.ok(got.near(...out(p.th, 0, RI - RO - PULPIT.d + 2), 1), `${p.id}: the pulpit`);
  }
  for (const [x, z] of got.spots) {
    const [th, r] = toPolar(x, z);
    assert.ok(Math.abs(th) < END && r > RI - PULPIT.d && r < RO + SHOP.d + 0.5, `out of bounds at ${th.toFixed(3)}, ${r.toFixed(1)}`);
  }
});

test('running doesn’t take you over the rail', () => {
  const g = new Ground();
  let [x, z] = out(place('returns').th, 0, -6);
  for (let i = 0; i < 400; i++) [x, z] = g.move(x, z, -Math.sin(place('returns').th) * 0.12, -Math.cos(place('returns').th) * 0.12);
  assert.ok(toPolar(x, z)[1] > RI, 'still on the deck');
});

test('the top of the world is walkable, all the way to the hill, but not into the tarn', () => {
  const got = flood([LANDING.x, LANDING.z - 2.6], (x, z) => topFree(x, z, []), 0.6);
  assert.ok(got.near(HILL.x, HILL.z, 1), 'the hill');
  for (const [x, z] of [[-9, 13], [22, 7], [6, -30]]) assert.ok(got.near(x, z, 1.2), `the snag at ${x}, ${z}`);
  assert.ok(!got.near(TARN.x, TARN.z, 3), 'the middle of the tarn is wet');
  assert.ok(got.spots.every(([x, z]) => Math.hypot(x, z) <= TOP.r), 'and it stops before the edge');
  let steep = 0;
  for (const [x, z] of got.spots) steep = Math.max(steep, Math.abs(topHeight(x + 0.3, z) - topHeight(x, z)) / 0.3);
  assert.ok(steep < 1.6, `nothing to climb (${steep.toFixed(2)})`);
});

test('the pole sits on the world, not in it or over it', () => {
  const flat = R + (FLAT - 0.5) * 2 * AMP;
  for (let a = 0; a < 6.28; a += 0.3) {
    const x = Math.cos(a) * 90, z = Math.sin(a) * 90;
    assert.ok(Math.abs(Math.hypot(x, topHeight(x, z), z) - flat) < 4, `the join at ${a.toFixed(1)}`);
  }
  assert.ok(PY + R < 640, 'and under the roof');
});
