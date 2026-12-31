// The car and the world it flies over: big enough to feel like one, and quick enough to be worth having.
import assert from 'node:assert/strict';
import test from 'node:test';
import { CEILING, Car, FLOOR, far, fast, pace } from '../src/car.js';
import { Frame } from '../src/frame.js';
import { DOWN, HANG, LANDING, bumps } from '../src/layout.js';
import { Anchor, RAD, Shape, STYLES, add, angle, dot, findSeed, len, mul, seaMetres, unit } from '../src/sphere.js';
import * as T from '../vendor/three.js';

const steady = (n = 1) => () => ((n = (n * 16807) % 2147483647) / 2147483647);
const rnd = steady(7), shape = new Shape(findSeed(DOWN, rnd), 1), sea = seaMetres(0.55), land = (d) => Math.max(shape.height(d), sea);
const site = new Anchor(DOWN), DT = 1 / 30;
/** Drive somewhere, and say how it went. */
function drive(from, to) {
  const c = new Car({ add() {} });
  let t = 0, top = 0, low = 1e9, high = 0;
  c.put(from);
  c.wound = 0;
  for (; t < 200; t += DT) {
    const there = c.drive(DT, to, land);
    top = Math.max(top, c.speed);
    high = Math.max(high, c.alt);
    if (len(add(c.p, to, -1)) > 3 && len(add(c.p, from, -1)) > 3) low = Math.min(low, c.alt - land(unit(c.p)));
    if (there) break;
  }
  return { t, top, low, high, end: len(add(c.p, to, -1)) };
}
const on = (d) => mul(d, RAD + land(d) + FLOOR);

/** The world is Earth's size, and the gallery hangs well clear of it. */
test('it’s the size of a world', () => {
  assert.equal(RAD, 6371000);
  assert.ok(HANG >= 9e5, 'and the gallery is well clear of it');
});

/** The drive between the gallery and the ground stays under a minute each way, and stops where it should. */
test('there and back takes under a minute, from a thousand kilometres up', () => {
  const up = mul(DOWN, RAD + HANG), down = drive(up, on(DOWN)), back = drive(on(DOWN), up);
  assert.ok(down.t < 45 && down.end < 0.05, `down in ${down.t.toFixed(0)} s`);
  assert.ok(back.t < 60 && back.end < 0.05, `up in ${back.t.toFixed(0)} s`);
  assert.ok(down.top > 1e5, 'and it’s properly quick in the middle');
});

/** Long and short drives finish in reasonable time without going through a hill or over the ceiling. */
test('the far side of the world is about a minute away, and the next valley less', () => {
  const round = drive(on(DOWN), on(mul(DOWN, -1)));
  assert.ok(round.t < 80 && round.end < 0.05, `${round.t.toFixed(0)} s to the other side`);
  assert.ok(round.high < CEILING);
  const hop = drive(on(DOWN), on(site.at(6000, 1500)));
  assert.ok(hop.t < 40, `${hop.t.toFixed(0)} s for six kilometres`);
  for (const r of [round, hop]) assert.ok(r.low > -0.5, `through a hill by ${(-r.low).toFixed(1)} m`);
});

/** The car's speed grows with its height, and is gentle near the ground. */
test('it goes slower the closer you are to anything', () => {
  assert.ok(pace(2) < 12, 'about a bicycle, among the daisies');
  assert.ok(pace(1e6) > 4e5);
  const c = new Car({ add() {} });
  let was = 0;
  for (const h of [3, 100, 5000, 200000]) {
    c.put(mul(DOWN, RAD + land(DOWN) + h));
    for (let i = 0; i < 60; i++) c.fly(DT / 60, site.e, land);
    assert.ok(c.speed > was * 2, `${h} m up: ${c.speed.toFixed(0)} m/s`);
    was = c.speed;
  }
});

/** The car can't get below the ground or above the ceiling, however it's steered. */
test('you can’t fly it into the ground, or out of the yard', () => {
  const c = new Car({ add() {} });
  c.put(mul(DOWN, RAD + land(DOWN) + 60));
  for (let i = 0; i < 600; i++) {
    c.fly(DT, add(mul(unit(c.p), -1), site.e, 0.6), land);
    assert.ok(c.alt >= land(unit(c.p)) + FLOOR - 0.01);
  }
  for (let i = 0; i < 1500; i++) c.fly(DT, unit(c.p), land);
  assert.ok(c.alt <= CEILING + 1);
});

/** Changing the frame of reference keeps positions, directions and right angles as they were. */
test('measuring from somewhere else moves nothing', () => {
  const a = Frame.on(site, RAD + 900), b = Frame.on(new Anchor(site.at(2e6, 3e6)), RAD), p = new T.Vector3(12.5, 3, -40), P = a.out(p);
  assert.ok(len(add(b.out(b.in(P)), P, -1)) < 0.01);
  const v = b.unturn(a.turn(new T.Vector3(0.6, 0, 0.8)));
  assert.ok(Math.abs(v.length() - 1) < 1e-9);
  const f = a.copy();
  for (let i = 0; i < 40; i++) f.tip(b.b[1], 0.1);
  assert.ok(dot(f.b[1], b.b[1]) > 1 - 1e-9 && Math.abs(dot(f.b[0], f.b[1])) < 1e-9 && Math.abs(dot(f.b[0], f.b[2])) < 1e-9, 'and it comes round the right way up');
});

/** Every world has a dry, low landing place, hills near it, and a sensible share of sea. */
test('every world has land under the landing, hills in sight and sea somewhere', () => {
  for (let i = 0; i < 6; i++) {
    const seed = findSeed(DOWN, steady(100 + i));
    for (let style = 0; style < STYLES.length; style++) {
      const s = new Shape(seed, style), h = s.height(DOWN);
      assert.ok(h > seaMetres(1) + 20, `${seed}/${style}: the landing’s wet at high tide`);
      assert.ok(h < 3400, `${seed}/${style}: the landing’s up a mountain`);
    }
    const s = new Shape(seed, 1);
    let wet = 0, up = 0;
    for (let j = 0; j < 300; j++) {
      const z = 1 - (j + 0.5) / 150, a = j * 2.39996, q = Math.sqrt(1 - z * z);
      if (s.height([Math.cos(a) * q, z, Math.sin(a) * q]) < sea) wet++;
      up = Math.max(up, s.height(site.at(Math.cos(j) * (5000 + j * 80), Math.sin(j) * (5000 + j * 80))) - s.height(DOWN));
    }
    assert.ok(wet > 90 && wet < 270, `${seed}: ${wet} of 300 wet`);
    assert.ok(up > 500, `${seed}: nothing to look at (${up.toFixed(0)} m)`);
  }
});

/** An anchor turns distances into directions and back without losing any. */
test('an anchor knows how far off things are', () => {
  const d = site.at(3e6, -4e6), [x, y] = site.to(d);
  assert.ok(Math.abs(x - 3e6) < 0.1 && Math.abs(y + 4e6) < 0.1);
  assert.ok(Math.abs(angle(d, site.d) * RAD - 5e6) < 0.1);
});

/** Distances and speeds are rounded and given units the way the signs show them. */
test('distances and speeds are said the way you’d say them', () => {
  assert.equal(far(7.2), '7 m');
  assert.equal(far(412), '410 m');
  assert.equal(far(3456), '3.5 km');
  assert.equal(far(8214000), '8,214 km');
  assert.equal(fast(10), '36 km/h');
  assert.equal(fast(255000), '255 km/s');
});

/** The ground under the landing mat is close to level. */
test('the landing itself is level enough to park on', () => {
  for (let a = 0; a < 6.3; a += 0.4) assert.ok(Math.abs(bumps(LANDING.x + Math.cos(a) * 1.7, LANDING.z + Math.sin(a) * 1.7) - bumps(LANDING.x, LANDING.z)) < 0.35);
});

/** A car that's just been put somewhere knows its height before it moves. */
test('it knows how high it is as soon as it’s put somewhere', () => {
  const c = new Car({ add() {} });
  c.put(mul(DOWN, RAD + HANG));
  assert.ok(Math.abs(c.high - HANG) < 100, `hanging: ${c.high}`);
  c.put(on(DOWN), land);
  assert.ok(Math.abs(c.high) < 1, `parked: ${c.high}`);
});
