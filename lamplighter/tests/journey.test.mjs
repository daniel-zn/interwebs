// A curious walker, who goes up to everything: checks that all of it can be found, and that none of it is in the way.
import assert from 'node:assert/strict';
import test from 'node:test';
import { CURIOS } from '../src/curios.js';
import { angleDiff, clamp } from '../src/math.js';
import { Game } from '../src/game.js';
import { GRIP, cast } from '../src/people.js';
import { LAMPS, PATH_END, PIER, PLACES, SPOTS, buildWorld, onPath, pathAt, tideAt } from '../src/world.js';

const world = buildWorld();
const DT = 1 / 30;

function setup() {
  const heard = [], said = [], places = [];
  const sound = new Proxy({}, { get: (_, name) => (...args) => { if (name !== 'frame') heard.push([name, ...args]); } });
  const ui = { line: (t) => said.push(t), hint() {}, lamps() {}, begin() {}, walking() {}, ending() {}, reset() {}, place: (p) => places.push(p) };
  const game = new Game(world, sound, ui);
  const step = (move = [0, 0], raise = false, run = false) => game.update(DT, { move, look: [0, 0], run, raise });
  return {
    game, heard, said, places, step,
    /** Walks to a spot on the path, then looks at another for a while, with the lantern up or not. */
    visit(s, t, look, seconds = 1, raise = false) {
      for (let i = 0; ; i++) {
        assert.ok(i < 60 / DT, `stuck at s=${game.s.toFixed(1)} t=${game.t.toFixed(1)} on the way to ${s}`);
        assert.equal(game.phase, 'walk', `at s=${game.s.toFixed(1)}`);
        const near = Math.abs(s - game.s) < 8, to = onPath(near ? s : game.s + 6 * Math.sign(s - game.s), near ? t : clamp(game.t, -0.4, 0.4));
        const dx = to[0] - game.pos[0], dz = to[2] - game.pos[2];
        if (near && Math.hypot(dx, dz) < 0.35) break;
        game.yaw += clamp(angleDiff(Math.atan2(dx, dz), game.yaw), -0.3, 0.3);
        game.pitch = 0;
        step([1, 0], false, Math.abs(s - game.s) > 25);
      }
      for (let k = 0; k < seconds; k += DT) {
        if (look) {
          const p = onPath(...look), d = [p[0] - game.pos[0], p[1] - game.pos[1] - 1.66, p[2] - game.pos[2]];
          game.yaw = Math.atan2(d[0], d[2]);
          game.pitch = Math.atan2(d[1], Math.hypot(d[0], d[2]));
        }
        step([0, 0], raise);
      }
    },
  };
}
const at = (spot, up) => [spot.s, spot.t, up];

test('everything can be noticed on one walk, and every place has its name', () => {
  const { game, heard, places, visit, step } = setup();
  game.begin();
  while (game.phase !== 'walk') step();
  const found = (id) => assert.ok(game.curios.seen.has(id), `${id} not noticed by s=${game.s.toFixed(0)}`);

  visit(PIER.hat + 2.5, 0, [PIER.hat, 0, 0.3]);
  found('hat');
  visit(24, 0);
  found('crows');
  visit(SPOTS.below, 2.9, [SPOTS.below - 2, 14, -26], 4, true);
  found('below');
  visit(LAMPS[0].s, 1, null, 3);
  visit(70, 1, at(SPOTS.stone, 1.1), 1);
  found('cat');
  visit(101.5, 0.8, at(SPOTS.easel, 1.3), 2);
  found('easel');
  visit(LAMPS[1].s, -1, null, 3);
  visit(165, -0.6, at(SPOTS.coats, 1.6));
  found('peg');
  visit(177.5, 0.8, at(SPOTS.mirror, 1.2), 5);
  found('mirror');
  const crowd = game.frame(16 / 9).inset;
  assert.equal(crowd.kind, 'mirror');
  assert.ok(crowd.objects.watcher.length >= 6, 'there is a crowd in the mirror');
  assert.ok(game.frame(16 / 9).objects.watcher.length < crowd.objects.watcher.length, 'which is not there behind you');
  visit(200.5, -1.2, at(SPOTS.clock, 1.7));
  found('clock');
  visit(210, 0, [230, 15, 1.5], 6);
  if (!game.curios.seen.has('rower')) for (let i = 0; i < 40 / DT && !game.curios.seen.has('rower'); i++) {
    const b = game.curios.boat.p;
    if (b) game.yaw = Math.atan2(b[0] - game.pos[0], b[2] - game.pos[2]);
    step();
  }
  found('rower');
  visit(218, 1.1, at(SPOTS.phone, 0.9), 2);
  found('phone');
  visit(239, -0.8, at(SPOTS.table, 1), 4, true);
  found('table');
  visit(268, -0.4, at(SPOTS.bed, 0.7), 2, true);
  found('bed');
  visit(294, 0, null, 1);
  found('door');
  assert.ok(game.curios.beyond && game.pale > 0.5, 'it is another place through there');
  visit(334, -1.2, at(SPOTS.balloon, 2), 2);
  found('balloon');
  visit(LAMPS[2].s, 1, null, 5);
  assert.ok(!game.curios.beyond && game.pale < 0.5, 'and the lamp brings the red back');
  visit(480, 0, null, 6, true);
  assert.equal(game.curios.under, 1);
  found('shoal');
  visit(500, 0, [520, 0, 9], 20);
  found('whale');
  visit(LAMPS[3].s, -1, null, 14);
  assert.ok(game.curios.level < -20 && game.curios.under === 0, 'the tide goes out');
  const chimes = heard.length;
  visit(604, 0);
  assert.ok(heard.slice(chimes).filter(([n]) => n === 'chime').length > 12, 'the lanterns play');
  visit(LAMPS[4].s, 1, null, 3);
  const cat = game.curios.cat.at;
  visit(777.5, -1.2, at(SPOTS.secondPhone, 0.9), 2);
  found('second');
  assert.ok(game.curios.cat.at > cat + 2, 'the cat goes on ahead in the dark');
  visit(LAMPS[5].s, -1, null, 3);
  visit(1044, -0.6, [SPOTS.stakes.to, -1.75, 1]);
  found('stake');
  visit(LAMPS[6].s, 1, null, 5);
  assert.deepEqual(places, PLACES.map((p) => p.name));
  assert.equal(game.curios.seen.size, Object.keys(CURIOS).length);
  assert.ok(!heard.some(([n]) => n === 'slip'));

  for (let i = 0; i < 90 / DT && game.phase !== 'outro'; i++) {
    game.yaw = pathAt(Math.min(PATH_END, game.s + 4)).yaw + game.t * 0.12;
    step(game.phase === 'walk' ? [1, 0] : [0, 0]);
  }
  assert.equal(game.phase, 'outro');
  game.again();
  assert.equal(game.curios.seen.size, 0);
});

test('you can go round the door, and nothing traps you wherever you walk', () => {
  for (const t of [-3, -2.2, -1.2, 0, 1.2, 2.2, 3]) {
    const { game, step } = setup();
    game.skipTo(60);
    game.t = t;
    game.pos = onPath(60, t);
    let best = game.s, still = 0;
    while (game.s < 400) {
      // Someone who walks straight at things, and leans to one side when nothing happens.
      const c = pathAt(game.s + 3), dodge = still > 0.4 ? (still % 4 < 2 ? 1 : -1) * 0.9 : 0;
      game.yaw = c.yaw + (game.t - t) * 0.15;
      step([1, dodge * (Math.abs(game.t) > 2.9 ? -Math.sign(game.t) * Math.sign(dodge) : 1)]);
      if (game.phase === 'fall') break; // pushed over the side is allowed, stuck is not
      still = game.s > best + 0.02 ? 0 : still + DT;
      best = Math.max(best, game.s);
      assert.ok(still < 25, `stuck at s=${game.s.toFixed(1)} t=${game.t.toFixed(1)}, walking at t=${t}`);
    }
    if (t && Math.abs(t) > 1 && game.phase === 'walk') assert.ok(!game.curios.seen.has('door'), 'walked round the door');
  }
});

test('the door works both ways', () => {
  const { game, visit } = setup();
  game.skipTo(286);
  visit(296, 0);
  assert.ok(game.curios.beyond);
  visit(287, 0);
  assert.ok(!game.curios.beyond, 'and back into the red');
});

test('nothing the size of a person stands on a lamp or in the middle of the path', () => {
  const { game } = setup();
  for (const { p, r } of game.curios.solid) {
    for (const l of LAMPS) assert.ok(Math.hypot(p[0] - l.base[0], p[2] - l.base[2]) > r + 0.8);
  }
  for (let s = 0; s < 1100; s += 0.5) {
    const c = pathAt(s);
    let free = false;
    for (let t = -2.9; t <= 2.9; t += 0.2) {
      const q = [c.p[0] + c.right[0] * t, 0, c.p[2] + c.right[2] * t];
      free ||= game.curios.solid.every(({ p, r }) => Math.hypot(p[0] - q[0], p[2] - q[2]) > r);
    }
    assert.ok(free, `no way past at s=${s}`);
  }
});

test('falling off where the tide is in ends in the water', () => {
  const { game, heard, step } = setup();
  game.skipTo(426);
  game.yaw = pathAt(426).yaw + Math.PI / 2;
  for (let t = 0; t < 8 && game.phase === 'walk'; t += DT) step([1, 0]);
  assert.equal(game.phase, 'fall');
  const from = game.pos[1];
  let lowest = Infinity;
  for (let t = 0; t < 40 && game.phase === 'fall'; t += DT) {
    step();
    if (game.drop === 1) lowest = Math.min(lowest, game.pos[1]);
  }
  assert.equal(heard.filter(([n]) => n === 'surface').length, 1);
  assert.ok(from - lowest < 45, `sank ${(from - lowest).toFixed(0)} m`);
  assert.equal(game.phase, 'walk');
  assert.ok(Math.abs(game.s - LAMPS[2].s) < 4);
});

test('the tide only ever rises on the way in', () => {
  for (let s = 300; s < 560; s++) assert.ok(tideAt(s + 1) >= tideAt(s));
  assert.ok(tideAt(LAMPS[2].s) < -60 && tideAt(LAMPS[3].s) > 10);
});

/** Somebody walking sinks a little with each step. The lantern has to go down with the hand, or it floats out of it. */
test('a lantern stays in the hand of whoever is walking with it', () => {
  const { game } = setup(), draw = game.curios.draw.bind(game.curios), models = { carry0: { head: [0, 0, 0] } };
  let carry;
  game.curios.draw = (...args) => { carry = args.at(-1); return draw(...args); };
  game.frame(1.6);
  for (let phase = 0; phase < 6.3; phase += 0.3) {
    const into = { walker: [], lantern: [] };
    carry([0, 5, 0], 0, phase, 1, 0, false, into, []);
    const [[, feet]] = cast(into, models).carry0;
    assert.ok(Math.abs(into.lantern[0][1] - feet - GRIP[1]) < 1e-9, `${(into.lantern[0][1] - feet - GRIP[1]).toFixed(3)} m out at ${phase.toFixed(1)}`);
  }
});
