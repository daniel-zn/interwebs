// Walks the whole bridge without a screen and checks that the story happens, in order.
import assert from 'node:assert/strict';
import test from 'node:test';
import { Colossus, gait } from '../src/colossus.js';
import { Game } from '../src/game.js';
import { COLOSSUS, LAMPS, PATH_END, buildWorld, pathAt } from '../src/world.js';

const world = buildWorld();
const DT = 1 / 30;

function setup() {
  const heard = [], said = [];
  const sound = new Proxy({}, { get: (_, name) => (...args) => { if (name !== 'frame') heard.push(name === 'lamp' || name === 'snuff' ? `${name}${args[0]}` : name); } });
  const ui = { line: (t) => said.push(t), hint() {}, lamps() {}, begin() {}, walking() {}, ending() { said.push('(end)'); }, reset() {} };
  const game = new Game(world, sound, ui);
  return { game, heard, said };
}
const input = (over = {}) => ({ move: [0, 0], look: [0, 0], run: false, raise: false, ...over });
/** Keeps to the middle of the bridge, looking ahead. */
const steer = (game) => {
  game.yaw = pathAt(Math.min(PATH_END, game.s + 4)).yaw + game.t * 0.12;
  return input({ move: [1, 0] });
};
const finite = (v) => (typeof v === 'number' ? Number.isFinite(v) : Array.isArray(v) || ArrayBuffer.isView(v) ? [...v].every(finite) : v && typeof v === 'object' ? Object.values(v).every(finite) : true);

test('walking to the end lights every lamp and finishes', () => {
  const { game, heard, said } = setup();
  assert.ok(game.begin());
  let seconds = 0;
  while (game.phase !== 'outro' && seconds < 700) {
    game.update(DT, game.phase === 'walk' ? steer(game) : input());
    seconds += DT;
    if (Math.round(seconds / DT) % 45 === 0) {
      const f = game.frame(16 / 9);
      assert.ok(finite({ ...f, colossus: f.colossus.map((b) => b.data) }), `bad number in the frame at s=${game.s.toFixed(1)} (${game.phase})`);
      assert.ok(f.lights.length <= 3 && Object.values(f.objects).every((o) => o.length <= 200));
    }
  }
  assert.equal(game.phase, 'outro', `stuck at s=${game.s.toFixed(1)}, lamps ${game.count}, ${game.phase}`);
  assert.deepEqual(heard.filter((h) => /^lamp\d/.test(h)).slice(0, 7), LAMPS.map((_, i) => `lamp${i}`));
  assert.deepEqual(heard.filter((h) => /^snuff/.test(h)), ['snuff0', 'snuff1', 'snuff2', 'snuff3', 'snuff4']);
  assert.ok(heard.filter((h) => h === 'groan').length === 2, 'the bridge that walks is heard twice');
  assert.ok(heard.filter((h) => h === 'boom').length > 12, 'and its steps are heard');
  assert.ok(!heard.includes('slip'), 'nobody fell');
  assert.ok(game.lamps.every((l) => l.on), 'every lamp burns at the end');
  assert.ok(seconds > 330 && seconds < 560, `an even walk takes some minutes: ${seconds.toFixed(0)} s`);
  for (let t = 0; t < 12; t += DT) game.update(DT, input());
  assert.equal(said.at(-1), '(end)');
  game.again();
  assert.equal(game.phase, 'title');
  assert.equal(game.count, 0);
});

test('falling off brings you back to the last lamp', () => {
  const { game, said } = setup();
  game.skipTo(LAMPS[1].s + 8);
  game.yaw = pathAt(LAMPS[1].s + 8).yaw - Math.PI / 2;
  for (let t = 0; t < 6 && game.phase === 'walk'; t += DT) game.update(DT, input({ move: [1, 0] }));
  assert.equal(game.phase, 'fall');
  for (let t = 0; t < 30 && game.phase === 'fall'; t += DT) game.update(DT, input());
  assert.equal(game.phase, 'walk');
  assert.ok(Math.abs(game.s - LAMPS[1].s) < 4 && Math.abs(game.t) < 0.5, `s=${game.s}`);
  assert.match(said.at(-1), /fall/);
});

test('running and strafing never gets you stuck or lost', () => {
  const { game } = setup();
  game.skipTo(300);
  for (let i = 0; i < 3000; i++) {
    const a = Math.sin(i * 0.05);
    if (game.phase === 'walk') game.yaw = pathAt(game.s).yaw + a * 0.6 + game.t * 0.3;
    game.update(DT, input({ move: [0.9, a * 0.4], run: true }));
    assert.ok(Number.isFinite(game.s) && Number.isFinite(game.pos[1]));
  }
});

test('the one behind you only moves while you look away', () => {
  const { game } = setup();
  game.skipTo(LAMPS[4].s + 30);
  Object.assign(game.follower, { on: true, s: game.s - 30, ash: 0 });
  const wait = (n) => { for (let i = 0; i < n; i++) game.update(DT, input()); };
  wait(30);
  const closer = game.follower.s;
  assert.ok(closer > game.s - 29);
  game.yaw += Math.PI;
  wait(2);
  const caught = game.follower.s;
  wait(60);
  assert.equal(game.follower.s, caught);
  game.yaw += Math.PI;
  wait(600);
  assert.ok(game.s - game.follower.s >= 6.9, 'and never quite reaches you');
});

test('the walking thing steps over the path, never onto it', () => {
  const c = new Colossus();
  c.start([0, 0, 0], [0, 0, 1], -230);
  let landed = 0, over = Infinity;
  for (let t = 0; t < 90; t += DT) {
    for (const { p } of c.update(DT, true, t)) {
      landed++;
      const m = Math.abs(p[2] / COLOSSUS.stride) % 1;
      assert.ok(Math.abs(m - 0.5) < 0.02, `foot down at ${p[2].toFixed(1)}`);
    }
  }
  assert.ok(landed > 30);
  for (let h = -8; h <= 8; h += 0.25) {
    const g = gait(h);
    if (Math.abs(h + g.z) < 10) over = Math.min(over, COLOSSUS.rest + g.lift * COLOSSUS.lift);
  }
  assert.ok(over > 5, `lowest foot over the path: ${over.toFixed(1)} m`);
});
