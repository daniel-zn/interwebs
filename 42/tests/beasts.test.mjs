// The animals, without a screen: any order can be filled, and nobody's put anywhere silly.
import assert from 'node:assert/strict';
import test from 'node:test';
import { Beast, FEATURES, Flesh, Herds, LIMITS, anyBeast, cellOf, cleanBeast, finish, firstHerd, herdAt, model, plan, pleasant, ration } from '../src/beasts.js';
import { Birds, flockAt } from '../src/birds.js';
import { Frame } from '../src/frame.js';
import { DOWN, LANDING, TARN, bumps } from '../src/layout.js';
import { Anchor, RAD, Shape, add, dot, findSeed, len, mul, seaMetres, unit } from '../src/sphere.js';
import * as T from '../vendor/three.js';

const steady = (n = 1) => () => ((n = (n * 16807) % 2147483647) / 2147483647), DT = 1 / 60;

/** As much of a planet as an animal cares about. */
function land(seed = 7) {
  const site = new Anchor(DOWN), shape = new Shape(findSeed(DOWN, steady(seed)), 0), at = shape.height(site.d), sea = seaMetres(0.5);
  return {
    site, shape, sea, sown: [], wet: (d) => shape.wet(d), toChart: (d) => site.to(d), growth: () => ({ gr: 0.8 }),
    height(d) {
      const [x, y] = site.to(d), k = Math.min(1, Math.max(0, (420 - Math.hypot(x, y)) / 330)), w = k * k * (3 - 2 * k), h = shape.height(d);
      return h + (at + (Math.hypot(x, y) < 96 ? bumps(x, -y) : 0) - h) * w;
    },
  };
}
const every = function* () {
  const n = FEATURES.map((f) => f.options.length), of = steady(3);
  for (const [i, f] of FEATURES.entries()) for (let v = 0; v < n[i]; v++) yield { ...anyBeast(of), [f.id]: v };
};

/** Every feature on the order form has its own id, a name, and at least four different options. */
test('the order form is in order', () => {
  assert.equal(new Set(FEATURES.map((f) => f.id)).size, FEATURES.length);
  for (const f of FEATURES) {
    assert.ok(f.name && f.options.length >= 4, f.id);
    assert.equal(new Set(f.options).size, f.options.length, f.id);
  }
});

/** Any input, however malformed, is cleaned into a valid recipe, and cleaning it again changes nothing. */
test('anything at all comes out as an animal', () => {
  const awkward = { get size() { return Symbol('no'); }, legs: '2', neck: Infinity, head: -9, coat: 1e9, mark: 1.4, hue: [] };
  for (const x of [undefined, null, 0, 'cow', [], {}, awkward, { size: NaN, legs: {} }, ...every()]) {
    const r = cleanBeast(x);
    for (const f of FEATURES) assert.ok(Number.isInteger(r[f.id]) && r[f.id] >= 0 && r[f.id] < f.options.length, `${f.id} from ${typeof x}`);
    assert.deepEqual(cleanBeast(JSON.parse(JSON.stringify(r))), r, 'and it stays that way');
  }
  const r = cleanBeast(awkward);
  assert.deepEqual([r.legs, r.neck, r.head, r.coat, r.mark], [2, 1, 0, 3, 1]);
});

/** Every animal's mesh is finite, symmetrical, stands on the floor and keeps within its triangle allowance. */
test('every feature makes a sound skin, on both sides', () => {
  for (const r of every()) {
    const p = plan(r);
    for (const d of [2, 0]) {
      const m = finish(model(p, d)), what = JSON.stringify(r);
      assert.ok(m.position.every(Number.isFinite) && m.normal.every(Number.isFinite) && m.flow.every(Number.isFinite), what);
      assert.ok(m.index.every((i) => i < m.n) && m.bone.every((b) => b < p.bones.length && b >= 0), what);
      let low = 9, left = 0, right = 0;
      for (let i = 0; i < m.n; i++) {
        low = Math.min(low, m.position[i * 3 + 1]);
        left = Math.max(left, m.position[i * 3]);
        right = Math.min(right, m.position[i * 3]);
        const w = m.weight.slice(i * 4, i * 4 + 4).reduce((a, b) => a + b);
        assert.ok(Math.abs(w - 1) < 1e-6, what);
      }
      assert.ok(low > -0.03 && low < (d ? 0.03 : 0.06), `${what} stands on the floor: ${low}`);
      assert.ok(Math.abs(left + right) < 0.02, `${what} matches itself`);
      assert.ok(m.index.length / 3 < [2600, 5000, 24000][d], `${what} costs ${m.index.length / 3}`);
    }
  }
});

/** No combination of features takes a herd over the triangle allowance for its quality level. */
test('a herd of anything costs the same as a herd of anything else', () => {
  const most = { low: 0, medium: 0, high: 0 }, of = (p, d, hair) => finish(model(p, d, hair)).index.length / 3;
  for (let size = 0; size < 4; size++) for (const legs of [1, 2]) for (const neck of [0, 3]) for (let head = 0; head < 4; head++) for (let coat = 0; coat < 4; coat++) {
    const p = plan({ size, legs, neck, head, coat, mark: 0, hue: 0 }), t = [0, 1, 2].map((d) => of(p, d));
    if (coat < 2) t.push(of(p, coat ? 1 : 2, true));
    for (const k in LIMITS) {
      const [, b, c, h, l] = ration(LIMITS[k], k === 'low' ? t.slice(0, 3) : t, coat), all = (LIMITS[k].rows - b - c) * t[0] + b * t[1] + c * t[2] + h * l * (t[3] ?? 0);
      assert.ok(b >= 2 && all < 150e3 * { low: 0.34, medium: 0.67, high: 1 }[k], `${JSON.stringify(p.recipe)} on ${k}: ${all}`);
      most[k] = Math.max(most[k], all);
    }
  }
  if (process.env.SHOW) console.log(most);
  assert.ok(most.high > 90e3, JSON.stringify(most));
});

/** Eyes and ears are never buried inside the body, whatever the size, legs, neck, head and coat. */
test('nobody is swallowed by their own neck', () => {
  for (let size = 0; size < 4; size++) for (let legs = 0; legs < 4; legs++) for (let neck = 0; neck < 4; neck++) for (let head = 0; head < 4; head++) for (const coat of [0, 1, 3]) {
    const p = plan({ size, legs, neck, head, coat, mark: 0, hue: 0 }), F = new Flesh(p), E = p.eyes, what = JSON.stringify(p.recipe);
    assert.ok(F.at(...add(E.p, E.out, E.r * 1.9)) > E.r * 0.25, `${what} can see out`);
    if (p.ears) assert.ok(F.at(...add(p.ears.p, p.ears.dir, p.ears.l * 0.9)) > 0, `${what} can hear`);
  }
});

/** A foot on the ground doesn't slide at any pace, turning or not. */
test('feet stay where they’re put', () => {
  for (const r of [{ size: 0 }, { size: 1, legs: 2 }, { size: 2, legs: 0 }, { size: 2, legs: 1, neck: 3 }, { size: 3 }]) {
    const b = new Beast(r, 'low'), rig = b.rig, { walk, trot, run } = b.paces;
    for (const [speed, turn] of [[walk, 0], [trot, 0], [run, 0], [walk, 0.5], [0, 0]]) {
      const last = new Map();
      let x = 0, z = 0, yaw = 0, moved = 0;
      for (let i = 0; i < 300; i++) {
        b.update(DT, { speed, turn });
        yaw += rig.w * DT;
        x += Math.sin(yaw) * rig.v * DT;
        z += Math.cos(yaw) * rig.v * DT;
        assert.ok(rig.P.every(Number.isFinite));
        if (i < 60) continue;
        for (const [k, l] of rig.legs.entries()) {
          const at = [x + Math.cos(yaw) * l.x + Math.sin(yaw) * l.z, z - Math.sin(yaw) * l.x + Math.cos(yaw) * l.z], was = last.get(k);
          if (l.air) last.delete(k);
          else {
            if (was) moved = Math.max(moved, Math.hypot(at[0] - was[0], at[1] - was[1]) / DT);
            last.set(k, at);
          }
        }
      }
      assert.ok(moved < 0.02 * Math.max(1, speed), `${JSON.stringify(r)} at ${speed.toFixed(1)}: ${moved.toFixed(3)} m/s of slide`);
    }
    assert.ok(b.height > 0.2 && b.length > 0.2);
    b.dispose();
  }
});

/** Changing an animal's recipe in mid-step finishes, and ends up as exactly the recipe asked for. */
test('one animal turns into another', () => {
  const b = new Beast({ size: 3, head: 2 }, 'low'), rng = steady(11);
  for (let i = 0; i < 8; i++) {
    const r = anyBeast(rng);
    b.set(r);
    // In the middle of a step, as often as not.
    const o = { speed: i % 3 * b.paces.walk, turn: i % 2 * 0.4 };
    for (let t = 0; t < 400 && b.making; t++) b.update(DT, o);
    for (let t = 0; t < 40; t++) b.update(DT, o);
    assert.deepEqual(b.recipe, r);
    assert.ok(b.tex.image.data.every(Number.isFinite));
    assert.equal(b.from, null, 'and it’s finished');
  }
});

/** Herds are the same on every visit, and never in the sea, up a cliff or outside their own square. */
test('a square of the world always has the same herd in it, somewhere pleasant', () => {
  const A = land(), B = land(), of = steady(5);
  let some = 0, dry = 0;
  for (let i = 0; i < 700; i++) {
    const d = A.site.at((of() - 0.5) * 4e5, (of() - 0.5) * 4e5), [f, u, v] = cellOf(d), a = herdAt(A, f, Math.floor(u), Math.floor(v)), b = herdAt(B, f, Math.floor(u), Math.floor(v));
    assert.deepEqual(a, b);
    if (A.height(d) > A.sea + 20) dry++;
    if (!a) continue;
    some++;
    assert.ok(A.height(a.d) > A.sea + 2, 'not in the sea');
    assert.ok(pleasant(A, a.d), 'not up a cliff');
    const [f2, u2, v2] = cellOf(a.d);
    assert.deepEqual([f2, Math.floor(u2), Math.floor(v2)], [f, Math.floor(u), Math.floor(v)], 'and in its own square');
  }
  assert.ok(dry > 60 && some > dry * 0.15 && some < 700 * 0.62, `${some} herds, ${dry} dry places`);
  // The edges of the world's six sides are as good as anywhere.
  for (const d of [[1, 1, 0.2], [-1, 0.3, 1], [0, 0, 1], [0.577, -0.577, 0.577]]) {
    const [, u, v] = cellOf(unit(d));
    assert.ok(u >= 0 && v >= 0 && Number.isFinite(u + v));
  }
});

/** Herd animals stay dry, on the ground and off the landing place, through visitors, cars and a change of species. */
test('a herd keeps its feet on the ground and out of the water, whatever happens', () => {
  const P = land(), spot = firstHerd(P), scene = new T.Group();
  assert.ok(spot, 'there’s one to meet you');
  const [sx, sy] = P.site.to(spot.d);
  assert.ok(Math.hypot(sx - LANDING.x, sy + LANDING.z) > 55, 'but not on the mat');
  const H = new Herds(P, 'high'), frame = Frame.on(P.site, RAD + P.height(P.site.d)), calls = [], from = P.site.at(sx + 14, sy);
  scene.add(H.g);
  H.set({ size: 2 });
  // Stand there; then have a car come over.
  let car = null, ran = 0, looked = 0;
  for (let i = 0; i < 60 * 60; i++) {
    if (i > 2400) car = { p: frame.in(mul(P.site.at(sx + 30 - (i - 2400) * 0.2, sy), RAD + P.height(spot.d) + 12)), speed: 12 };
    H.update(DT, frame, mul(from, RAD + P.height(from) + 1.6), { car, onCall: (k) => calls.push(k) });
    if (i % 20 || !H.p) continue;
    for (const h of H.herds.values()) for (const b of h.list) {
      const d = h.a.at(b.x, -b.z), real = P.height(d), y = dot(frame.out(H.spot(b, 0)), d) - RAD;
      assert.ok(real > P.sea + 0.2, 'dry');
      assert.ok(Math.abs(y - real) < 0.30, `on the ground: ${(y - real).toFixed(2)} m off`);
      const [x, z] = P.site.to(d);
      assert.ok(Math.hypot(x - LANDING.x, z + LANDING.z) > 40, 'not at the landing place');
      assert.ok(Math.hypot(x - TARN.x, z + TARN.z) > TARN.r, 'not in the pond');
      if (h.key === 'first') {
        if (b.mode === 'flee') ran++;
        if (b.mode === 'look' || b.mode === 'visit') looked++;
      }
    }
  }
  assert.ok(looked > 5 && ran > 5, `${looked} looked, ${ran} ran`);
  assert.ok(calls.includes('alarm') && calls.includes('call'));
  const near = [...H.herds.get('first').list][0], hit = H.near(H.spot(near), 3);
  assert.ok(hit && hit.p.isVector3);
  hit.pet();
  assert.equal(hit.beast.mode, 'pet');
  assert.ok(H.stats.animals > 4 && H.stats.triangles < 150e3, JSON.stringify(H.stats));
  // Changed for something else while they're all running away.
  for (const r of [{ size: 3, legs: 2, head: 2 }, { size: 0, legs: 0, coat: 3 }, { size: 1, coat: 1 }]) {
    H.set(r);
    for (let i = 0; i < 200; i++) H.update(DT, frame, mul(from, RAD + P.height(from) + 1.6), { car: { p: H.spot(near), speed: 12 } });
    assert.equal(H.making, null);
    for (const h of H.herds.values()) for (const b of h.list) assert.ok(b.rig.P.every(Number.isFinite) && Number.isFinite(b.x + b.z + b.y));
  }
  H.set(null);
  assert.equal(H.herds.size, 0);
  assert.equal(H.near(new T.Vector3(), 99), null);
});

/** No herds are made while you're passing far overhead at speed. */
test('nothing happens to anybody at a kilometre a second', () => {
  const P = land(), H = new Herds(P, 'low'), frame = Frame.on(P.site, RAD + P.height(P.site.d) + 300);
  H.set({ size: 1 });
  for (let i = 0; i < 300; i++) H.update(DT, frame, mul(P.site.at(i * 17, 0), RAD + 3000), {});
  assert.equal(H.herds.size, 0);
  assert.equal(H.g.visible, false);
});

/** Flocks are the same on every visit, land birds stay over land, and they keep within their triangle allowance. */
test('birds keep to their own country', () => {
  const A = land(), B = land(), of = steady(9), kinds = new Set();
  for (let i = 0; i < 500; i++) {
    const f = Math.floor(of() * 6), u = Math.floor(of() * 12000), v = Math.floor(of() * 12000), a = flockAt(A, f, u, v);
    assert.deepEqual(a, flockAt(B, f, u, v));
    if (!a) continue;
    kinds.add(a.kind);
    if (a.kind === 0 || a.kind === 3) assert.ok(A.height(a.d) > A.sea, 'land birds, over land');
  }
  assert.equal(kinds.size, 4);
  const F = new Birds(A, 'high'), frame = Frame.on(A.site, RAD + A.height(A.site.d)), eye = mul(A.site.d, RAD + A.height(A.site.d) + 1.7);
  let calls = 0;
  for (let i = 0; i < 1200; i++) F.update(DT, frame, eye, { onCall: (k, p) => { calls++; assert.ok(p.isVector3 && Number.isFinite(p.x)); } });
  assert.ok(F.stats.flocks > 0 && F.stats.birds > 4 && F.stats.triangles < 45e3 && calls, JSON.stringify(F.stats));
  assert.ok(len(add(F.was, eye, -1)) === 0);
});

/** Asking for the animal that's already being made carries on making it; asking for none forgets it. */
test('asking twice for the same animal doesn’t lose it', () => {
  const h = new Herds({}, 'low'), r = anyBeast(() => 0.4);
  h.set(r);
  const making = h.making;
  h.set({ ...r });
  assert.ok(making && h.making === making, 'still being made');
  h.set(null);
  assert.ok(!h.making && !h.recipe && !h.p, 'gone');
});
