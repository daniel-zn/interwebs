// The layout is generated, so make sure the walk is actually walkable.
import assert from 'node:assert/strict';
import test from 'node:test';
import { dist } from '../src/math.js';
import {
  BAY, COLOSSUS, HALF_WIDTH, LAMPS, PATH_BAYS, PATH_END, PATH_START, buildWorld, insideBay, onPath, pathAt, project, toBay,
} from '../src/world.js';

const world = buildWorld();
const others = world.bays.slice(PATH_BAYS);

test('nothing blocks the walking space above the path', () => {
  const hits = [];
  for (let s = PATH_START + 1; s < PATH_END - 1; s += 1.5) {
    for (const t of [-HALF_WIDTH, 0, HALF_WIDTH]) {
      for (const up of [0.6, 3, 5.5]) {
        // Arches may round in above head height at the very edges.
        const p = onPath(s, up > 5 ? t * 0.7 : t, up);
        for (const bay of others) {
          const reach = BAY.length * bay.scale;
          if (Math.abs(p[0] - bay.center[0]) > reach || Math.abs(p[2] - bay.center[2]) > reach) continue;
          if (insideBay(...toBay(bay, p))) hits.push(`s=${s} t=${t} up=${up}`);
        }
      }
    }
  }
  assert.deepEqual(hits.slice(0, 5), []);
});

test('the path is smooth, gently sloped and close to unit speed', () => {
  let prev = pathAt(PATH_START);
  for (let s = PATH_START + 1; s < PATH_END; s++) {
    const c = pathAt(s);
    assert.ok(Math.abs(dist(c.p, prev.p) - 1) < 0.03, `step at ${s}: ${dist(c.p, prev.p)}`);
    assert.ok(Math.abs(c.slope) < 0.13, `slope at ${s}: ${c.slope}`);
    assert.ok(Math.abs(c.yaw - prev.yaw) < 0.02, `turn at ${s}`);
    prev = c;
  }
});

test('projecting a point on the deck gives back its path coordinates', () => {
  for (let s = PATH_START + 5; s < PATH_END - 5; s += 37) {
    for (const t of [-3, 0, 2.4]) {
      const r = project(onPath(s, t), s + 2);
      assert.ok(Math.abs(r.s - s) < 0.02 && Math.abs(r.t - t) < 0.02, `${s},${t} -> ${r.s},${r.t}`);
    }
  }
});

test('lamps stand on the deck in walking order, with their lanterns over it', () => {
  let last = 0;
  for (const lamp of LAMPS) {
    assert.ok(lamp.s > last && lamp.s < PATH_END - 20);
    assert.ok(Math.abs(lamp.t) < HALF_WIDTH);
    assert.ok(Math.abs(project(lamp.light, lamp.s).t) < Math.abs(lamp.t));
    last = lamp.s;
  }
});

test('the walking thing never plants a foot on the path', () => {
  // Feet rest at half strides from the path; a foot is about one pier wide.
  const foot = (BAY.length / 2 - BAY.opening) * COLOSSUS.scale;
  assert.ok(COLOSSUS.stride / 2 - foot > HALF_WIDTH + 4);
});

test('watchers and distant lamps exist and stand clear of the path centre', () => {
  assert.ok(world.distant.length > 100);
  assert.ok(world.watchers.filter((w) => w.group === 'nave').length >= 12);
  for (const w of world.watchers) {
    if (w.group === 'nave') assert.ok(Math.abs(project(w.p, w.s).t) > 2);
  }
});
