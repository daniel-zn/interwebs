// The model files: do they unpack, are they whole, and do they agree with what the game takes for granted about them?
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import { CORNER, finer, layers, unpack } from '../src/models.js';
import { BRIM, GRIP, ROLES, bodyOf, cast } from '../src/people.js';
import { CLOCK, HANG, PICTURE } from '../src/props.js';

const load = (name) => unpack(new Uint8Array(gunzipSync(readFileSync(new URL(`../models/${name}.bin`, import.meta.url)))));
const packs = Object.fromEntries(['hand', 'lantern', 'people', 'animals', 'things'].map((n) => [n, load(n)]));
const fine = Object.fromEntries(['people', 'animals', 'things'].map((n) => [n, load(`${n}-fine`)]));
const all = Object.assign({}, ...Object.values(packs));

/** Corners of one level in metres, and what each is made of. */
function corners(model, level) {
  const s = new Int16Array(level.data.buffer ?? level.data), out = [];
  for (let i = 0; i < s.length; i += CORNER / 2) out.push([...model.mid.map((v, c) => v + (s[i + c] / 32767) * model.half), s[i + 3]]);
  return out;
}
const extent = (points) => [0, 1, 2].map((c) => points.reduce(([a, b], p) => [Math.min(a, p[c]), Math.max(b, p[c])], [Infinity, -Infinity]));

/** A damaged pack, or detail levels in the wrong order, would draw holes or cost more far off than close up. */
test('every model unpacks into whole triangles, finest first', () => {
  for (const [name, m] of Object.entries(all)) {
    assert.ok(m.levels.length, name);
    let last = Infinity;
    for (const l of m.levels) {
      assert.equal(l.index.length, l.triangles * 3, name);
      assert.ok(l.index.reduce((a, b) => Math.max(a, b), 0) < l.corners, `${name}: a triangle has a corner that isn't there`);
      assert.ok(l.triangles <= last, `${name}: further off is not simpler`);
      last = l.triangles;
    }
    for (const l of layers(m)) assert.ok(l.index.reduce((a, b) => Math.max(a, b), 0) < l.corners, `${name}: with its hair`);
  }
});

/** The fine files are fetched later and swapped in, so they must line up with the models already on show. */
test('the finest detail fits what it is for', () => {
  for (const [pack, models] of Object.entries(fine)) {
    for (const [name, f] of Object.entries(models)) {
      const m = packs[pack][name];
      assert.ok(m, `${name} has detail but no beginning`);
      assert.deepEqual([f.mid, f.half], [m.mid, m.half], name);
      const whole = finer(m, f);
      assert.equal(whole.levels.length, m.levels.length + 1);
      assert.ok(whole.levels[0].triangles >= whole.levels[1].triangles, name);
      assert.equal(!!f.hairs.length, !!m.hairs.length, `${name}: hair in one and not in the other`);
    }
  }
});

/** Hair has to be in the first download, not only in the fine files. */
test('nobody is ever bald, not even before the detail comes', () => {
  for (let i = 0; i < 6; i++) assert.ok(all[`head${i}`].hairs.length, `head${i}`);
  assert.ok(all.cat.hairs.length);
});

/** Every role the game casts needs its body and a head whose neck meets the collar. */
test('everybody the game can ask for is there, with a head in the right place', () => {
  for (const [role, [kind, some]] of Object.entries(ROLES)) {
    for (const i of some) {
      const body = all[kind + i];
      assert.ok(body && all[`head${i}`], `${role} ${i}`);
      // The neck goes down into the collar.
      const [, y] = extent(corners(body, body.levels[0])), neck = body.head[1] + extent(corners(all[`head${i}`], all[`head${i}`].levels[0]))[1][0];
      assert.ok(neck < y[1] - 0.02 && neck > y[1] - 0.4, `${kind}${i}: neck from ${neck.toFixed(2)}, collar to ${y[1].toFixed(2)}`);
      if (role === 'seated' || role === 'rower') assert.ok(body.seat > 0.3 && body.seat < 0.7, `${kind}${i} sits at ${body.seat}`);
    }
  }
});

/** The game hangs the lantern at GRIP, so a walker's hand has to be there. */
test('a lantern hangs from the hand that carries it', () => {
  for (const i of ROLES.walker[1]) {
    const m = all[`carry${i}`], near = corners(m, m.levels[0]).filter((p) => Math.hypot(p[0] - GRIP[0], p[1] - GRIP[1], p[2] - GRIP[2]) < 0.07);
    assert.ok(near.length > 20, `carry${i} has nothing at the grip`);
  }
});

/** The dark lines its watchers up by BRIM, which has to match the hats as modelled. */
test('hats are where the watchers in the dark are lined up by them', () => {
  for (let i = 0; i < 6; i++) {
    const h = all[`head${i}`], [, y] = extent(corners(h, h.levels[0])), top = all[`stand${i}`].head[1] + y[1];
    assert.ok(top > BRIM[i] + 0.08 && top < BRIM[i] + 0.30, `${i}: hat to ${top.toFixed(2)}, brim ${BRIM[i]}`);
  }
});

/** Bodies and heads are drawn separately, each head at its own body's neck. */
test('people come apart into bodies and heads', () => {
  const out = cast({ walker: [[1, 2, 3, 0, 0, 0, 0, 1, 1, 1]], lamp: [[0]] }, all);
  assert.deepEqual(Object.keys(out).sort(), ['carry2', 'head2', 'lamp']);
  assert.equal(bodyOf('walker', -1), 'carry4');
  assert.ok(Math.abs(out.head2[0][1] - 2 - all.carry2.head[1]) < 1e-9);
});

/** The picture, mirror, clock hands, lantern and flames are placed by numbers in props.js, which must match the models. */
test('things are where the game puts what moves on them', () => {
  const at = (name, material) => extent(corners(all[name], all[name].levels[0]).filter((p) => material === undefined || p[3] === material));
  const close = (a, b, e, what) => assert.ok(Math.abs(a - b) <= e, `${what}: ${a.toFixed(3)}, not ${b}`);
  const [px, py] = at('easel', 6);
  close(px[0], PICTURE[0], 0.004, 'picture, left');
  close(px[1], PICTURE[0] + PICTURE[2], 0.004, 'picture, right');
  close(py[0], PICTURE[1], 0.004, 'picture, bottom');
  close(py[1], PICTURE[1] + PICTURE[3], 0.004, 'picture, top');
  const glass = at('mirror', 9);
  assert.ok(Math.abs(glass[2][0]) < 0.004 && Math.abs(glass[2][1]) < 0.004, 'the mirror is flat, at z = 0');
  assert.ok(corners(all.clock, all.clock.levels[0]).some((p) => p[3] === 4 && Math.abs(p[1] - CLOCK.face[1]) < 0.2 && Math.abs(p[2] - CLOCK.face[2]) < 0.02), 'the clock has a face');
  const [, reach] = at('hanging');
  assert.ok(reach[0] < -HANG && reach[0] > -HANG - 0.7, `a lantern at the end of its cord: ${reach[0]}`);
  const [, table] = at('table', 4);
  assert.ok(table[1] > 1.2 && table[1] < 1.24, `candles end under their flames: ${table[1]}`);
});

/** Only the fine files may be big: the walk waits for all the others. */
test('the first download stays small enough for a phone', () => {
  const dir = new URL('../models/', import.meta.url), size = (f) => readFileSync(new URL(f, dir)).length;
  const first = readdirSync(dir).filter((f) => !f.includes('-fine')).reduce((n, f) => n + size(f), 0);
  assert.ok(first < 4.6e6, `${(first / 1e6).toFixed(1)} MB`);
});

/** A place just past the end of its 16 bits goes round to the other side, and draws a hair right across the animal. */
test('no hair runs from one end of its model to the other', () => {
  for (const [pack, models] of Object.entries({ ...packs, ...Object.fromEntries(Object.entries(fine).map(([n, m]) => [`${n}-fine`, m])) })) {
    for (const [name, m] of Object.entries(models)) {
      for (const h of m.hairs) {
        const at = new Int16Array(h.data.buffer ?? h.data);
        for (let i = 0; i < h.index.length; i += 3) {
          for (let c = 0; c < 3; c++) {
            const [a, b, d] = [0, 1, 2].map((k) => at[h.index[i + k] * (CORNER / 2) + c]);
            assert.ok(Math.max(a, b, d) - Math.min(a, b, d) < 32767, `${pack} ${name}: a hair jumps across it`);
          }
        }
      }
    }
  }
});

/** The weave and the grain are drawn from these, and only reach so far: past the end they'd smear, and going round they'd bunch up. */
test('cloth and wood lie flat on what they cover', () => {
  const LINEN = 4;
  for (const name of ['chair', 'table']) {
    for (const l of [...fine.things[name].levels, ...packs.things[name].levels]) {
      const s = new Int16Array(l.data.buffer ?? l.data), v = (i) => (s[i * (CORNER / 2) + 11] / 32767) * 4, at = corners(packs.things[name], l);
      for (let i = 0; i < l.corners; i++) assert.ok(Math.abs(v(i)) < 3.99, `${name}: past the end`);
      for (let i = 0; i < l.index.length; i++) {
        const a = l.index[i], b = l.index[i % 3 === 2 ? i - 2 : i + 1];
        if (at[a][3] === LINEN) assert.ok(Math.abs(v(a) - v(b)) < Math.hypot(...[0, 1, 2].map((k) => at[a][k] - at[b][k])) + 0.06, `${name}: more weave than cloth`);
      }
    }
  }
});
