// The same walk with the lantern out: what it shows, what it stops, and the other way to end.
import assert from 'node:assert/strict';
import test from 'node:test';
import { TRACK, UNSEEN } from '../src/dark.js';
import { Game } from '../src/game.js';
import { LAMPS, PATH_END, PIER, SPOTS, buildWorld, pathAt } from '../src/world.js';

const world = buildWorld();
const DT = 1 / 30;

function setup(kept = null) {
  const heard = [], said = [], taught = [], saved = [];
  const sound = new Proxy({}, { get: (_, name) => (...args) => { if (name !== 'frame') heard.push([name, ...args]); } });
  const ui = {
    line: (t) => said.push(t), hint() {}, lamps() {}, begin() {}, walking() {}, reset() {}, ending: (list, away) => said.push(away ? '(left)' : '(stayed)'),
    teach: (what) => taught.push(what), keep: (track) => saved.push(track), recall: () => kept,
  };
  const game = new Game(world, sound, ui);
  const step = (seconds, over = {}) => { for (let t = 0; t < seconds - 1e-6; t += DT) game.update(DT, { move: [0, 0], look: [0, 0], run: false, raise: false, ...over }); };
  /** Walks along the middle until s, or for so many seconds. */
  const walk = (to, seconds = 60) => {
    for (let t = 0; game.s < to && t < seconds && game.phase === 'walk'; t += DT) {
      game.yaw = pathAt(Math.min(PATH_END, game.s + 4)).yaw + game.t * 0.12;
      step(DT, { move: [1, 0] });
    }
  };
  /** Arrives somewhere, with the lantern out. */
  const at = (s) => {
    game.skipTo(s);
    game.t = 0;
    if (!game.out) game.douse();
    step(3);
  };
  return { game, heard, said, taught, saved, step, walk, at };
}
const finite = (v) => (typeof v === 'number' ? Number.isFinite(v) : Array.isArray(v) || ArrayBuffer.isView(v) ? [...v].every(finite) : v && typeof v === 'object' ? Object.values(v).every(finite) : true);
const face = (game, p) => {
  const d = [p[0] - game.pos[0], p[1] - game.pos[1] - 1.66, p[2] - game.pos[2]];
  game.yaw = Math.atan2(d[0], d[2]);
  game.pitch = Math.atan2(d[1], Math.hypot(d[0], d[2]));
};

test('the lantern goes out and comes back, but not in the middle of anything else', () => {
  const { game, heard, step } = setup();
  assert.equal(game.douse(), false, 'not in the title picture');
  game.skipTo(20);
  assert.equal(game.douse(), true);
  step(5);
  assert.ok(game.out && game.dark === 1 && game.flame === 0);
  assert.equal(game.douse(), true);
  assert.equal(game.douse(), false, 'one match at a time');
  step(5);
  assert.ok(!game.out && game.dark === 0 && game.flame > 0.95);
  assert.deepEqual(heard.map(([n]) => n).filter((n) => n === 'douse' || n === 'match'), ['douse', 'match']);
});

test('a lamp needs a flame', () => {
  const { game, taught, step, walk } = setup();
  game.skipTo(LAMPS[0].s - 6);
  game.douse();
  walk(LAMPS[0].s);
  step(3);
  assert.ok(!game.lamps[0].on && taught.includes('flame'));
  game.douse();
  step(6);
  assert.ok(game.lamps[0].on, 'and takes it as soon as there is one');
});

test('there is something to see in every place, once it is dark', () => {
  const { game, said, step, walk, at } = setup();
  const found = (id) => assert.ok(game.curios.seen.has(id), `${id} not noticed at s=${game.s.toFixed(0)}`);
  at(100);
  step(4);
  found('steps');
  for (let i = 0; i < 12 / DT; i++) {
    const { moon } = game.moon(game.pos);
    face(game, game.pos.map((v, k) => v + 1.66 * (k === 1) + 100 * moon[k]));
    step(DT);
  }
  found('moon');
  at(206); step(8); found('house');
  at(320); step(8); found('doors');
  at(500);
  assert.ok(game.curios.under > 0.5);
  for (let i = 0; i < 60 / DT && !game.curios.seen.has('bones'); i++) {
    if (game.curios.dark.bones) face(game, game.curios.dark.bones.p);
    step(DT);
  }
  found('bones');
  at(640); step(10); found('choir');
  game.count = 4;
  game.skipTo(LAMPS[4].s - 5);
  game.lamps[4].on = false;
  game.count = 4;
  if (game.out) game.douse();
  step(2);
  walk(LAMPS[4].s + 4);
  step(4);
  assert.equal(game.count, 5);
  game.douse();
  walk(LAMPS[4].s + 30);
  step(8);
  found('beside');
  assert.ok(game.follower.friend, 'and nobody is behind you after that');
  game.skipTo(770);
  step(2);
  assert.ok(game.colossus.active);
  for (let i = 0; i < 20 / DT && !game.curios.seen.has('windows'); i++) {
    const b = game.colossus.bays[1].data;
    face(game, [b[4], b[5] - 20, b[6]]);
    step(DT);
  }
  found('windows');
  at((SPOTS.stakes.from + SPOTS.stakes.to) / 2); step(8); found('owners');
  assert.deepEqual(Object.keys(UNSEEN).filter((id) => !game.curios.seen.has(id)), ['eyes'], 'all but the last');
  assert.ok(said.length > 8);
});

test('nothing in the dark breaks a frame, from one end to the other', () => {
  const { game, step } = setup();
  for (let s = -66; s < PATH_END - 8; s += 11) {
    game.skipTo(s);
    game.out = true;
    step(0.5);
    game.dark = 1;
    const f = game.frame(16 / 9);
    assert.ok(finite({ ...f, colossus: f.colossus.map((b) => b.data) }), `bad number at s=${s}`);
    for (const [name, list] of Object.entries(f.objects)) assert.ok(list.length <= 200, `${list.length} of ${name} at s=${s}`);
    assert.ok(f.lights.length <= 3);
  }
});

test('with the lantern out at the end, nobody has to stay', () => {
  const { game, heard, said, saved, step, walk } = setup();
  game.skipTo(PIER.end - 12);
  step(6);
  game.count = 7;
  game.douse();
  walk(PATH_END, 20);
  assert.equal(game.phase, 'cross');
  assert.ok(game.curios.seen.has('eyes'));
  let gone = 0;
  while (game.phase === 'cross' && gone < 60) {
    step(DT);
    gone += DT;
    assert.ok(finite(game.pos) && finite(game.frame(16 / 9).cam));
  }
  assert.equal(game.phase, 'outro');
  assert.ok(gone > 20 && gone < 40, `it takes a while: ${gone.toFixed(0)} s`);
  assert.ok(!heard.some(([n]) => n === 'slip'), 'and is not a fall');
  const f = game.frame(16 / 9);
  assert.ok(game.away && f.objects.lantern.length > 0 && f.dark < 0.01, 'the lantern is still there, burning');
  step(14);
  assert.equal(said.at(-1), '(left)');
  assert.equal(saved.at(-1).length, TRACK);
  game.again();
  assert.ok(!game.away && !game.out && game.crossed === 0 && game.phase === 'title');
});

test('the way you walked is there the next time', () => {
  const first = setup();
  first.game.skipTo(60);
  for (let i = 0; i < 20 / DT; i++) {
    first.game.yaw = pathAt(first.game.s + 4).yaw + (first.game.t - 1.8) * 0.2;
    first.step(DT, { move: [1, 0] });
  }
  const track = first.game.track(), second = setup(track);
  assert.equal(track.length, TRACK);
  assert.ok(Math.abs(second.game.curios.dark.track(first.game.s - 8) - 1.8) < 0.5, 'the footprints are where yours were');
  second.game.skipTo(75);
  second.game.douse();
  second.step(9);
  assert.ok(second.said.some((l) => /yours, from last time/.test(l)));
});
