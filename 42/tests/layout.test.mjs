// The gallery and the landing place, without a screen: can you get everywhere, and nowhere you shouldn't?
import assert from 'node:assert/strict';
import test from 'node:test';
import { END, Ground, HILL, LANDING, PLACES, PULPIT, RI, RO, SHOP, TARN, bumps, into, out, place, polar, toPolar, topFree } from '../src/layout.js';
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

/** Turning a place's own coordinates into the world's and back gives the same ones. */
test('a place can be turned into world space and back', () => {
  for (const p of PLACES) {
    const [u, v] = into(p.th, ...out(p.th, 3.5, -7));
    assert.ok(Math.abs(u - 3.5) < 1e-9 && Math.abs(v + 7) < 1e-9, p.id);
  }
  const [th, r] = toPolar(...polar(0.4, 480).filter((_, i) => i !== 1));
  assert.ok(Math.abs(th - 0.4) < 1e-9 && Math.abs(r - 480) < 1e-9);
});

/** Places never overlap, and the jobs come in the order you walk past them. */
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

/** Every shop, pulpit and stretch of deck can be walked to, and nowhere out of bounds can. */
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

/** Running straight at the rail leaves you on the deck. */
test('running doesn’t take you over the rail', () => {
  const g = new Ground();
  let [x, z] = out(place('returns').th, 0, -6);
  for (let i = 0; i < 400; i++) [x, z] = g.move(x, z, -Math.sin(place('returns').th) * 0.12, -Math.cos(place('returns').th) * 0.12);
  assert.ok(toPolar(x, z)[1] > RI, 'still on the deck');
});

/** The hill and every snag can be walked to from the landing, the tarn can't, and nothing's too steep. */
test('the landing place is walkable, all the way to the hill, but not into the tarn', () => {
  const got = flood([LANDING.x, LANDING.z - 2.6], (x, z) => Math.hypot(x, z) < 88 && topFree(x, z, []), 0.6);
  assert.ok(got.near(HILL.x, HILL.z, 1), 'the hill');
  for (const [x, z] of [[-9, 13], [22, 7], [6, -30]]) assert.ok(got.near(x, z, 1.2), `the snag at ${x}, ${z}`);
  assert.ok(!got.near(TARN.x, TARN.z, 3), 'the middle of the tarn is wet');
  let steep = 0;
  for (const [x, z] of got.spots) steep = Math.max(steep, Math.abs(bumps(x + 0.3, z) - bumps(x, z)) / 0.3);
  assert.ok(steep < 1.5, `nothing to climb (${steep.toFixed(2)})`);
});

/** The landing place's own bumps fade out where it meets the rest of the world. */
test('its edges die away, so that it joins on to the rest of the world', () => {
  for (let a = 0; a < 6.28; a += 0.3) assert.ok(Math.abs(bumps(Math.cos(a) * 95, Math.sin(a) * 95)) < 2.5, `the join at ${a.toFixed(1)}`);
});

/** Something that lands where you're standing lets you walk off it, but not back on. */
test('you can get out from under a thing that’s come down on you', () => {
  const g = new Ground(), [x, z] = out(0, 0, -7);
  assert.ok(g.free(x, z), 'an empty bit of deck');
  g.things.push({ x, z, r: 1 });
  let at = [x + 0.1, z];
  for (let i = 0; i < 40; i++) at = g.move(...at, 0.1, 0);
  assert.ok(Math.hypot(at[0] - x, at[1] - z) > 1, 'walked clear of it');
  for (let i = 0; i < 40; i++) at = g.move(...at, -0.1, 0);
  assert.ok(Math.hypot(at[0] - x, at[1] - z) >= 1, 'and it’s solid from outside');
});
