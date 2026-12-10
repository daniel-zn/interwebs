import assert from 'node:assert/strict';
import test from 'node:test';
import { applyCoatPattern, CAT_TYPES, OSCAR_APPEARANCE, OSCAR_GRIDS, resolvePalette } from '../src/catSprites.js';
import { LEVELS, SLING_X, SLING_Y } from '../src/levels.js';
import {
  computeTrajectory,
  createLevelState,
  getLaunchVelocity,
  launchCat,
  launchFromPull,
  stepSimulation,
  triggerAbility,
  triggerMeow,
} from '../src/sim.js';

function advance(state, seconds, dt = 1 / 60) {
  const steps = Math.round(seconds / dt);
  for (let i = 0; i < steps; i++) stepSimulation(state, dt);
}

// Guards that every level loads cleanly and structures remain stably standing at rest with zero self-collapse or damage.
test('all levels load cleanly and structures remain stable at rest', () => {
  assert.ok(LEVELS.length >= 8, 'expected at least 8 levels');
  for (let i = 0; i < LEVELS.length; i++) {
    const state = createLevelState(i);
    const initialBlocks = state.blocks.length;
    const initialTargets = state.targets.length;
    const initialY = state.blocks.map((b) => b.y);
    assert.ok(initialBlocks > 0, `level ${i + 1} has blocks`);
    assert.ok(initialTargets > 0, `level ${i + 1} has targets`);

    advance(state, 3.0);

    assert.equal(state.blocks.filter((b) => b.alive).length, initialBlocks, `level ${i + 1} lost blocks at rest`);
    assert.equal(state.targets.filter((t) => t.alive).length, initialTargets, `level ${i + 1} lost targets at rest`);
    assert.equal(state.score, 0, `level ${i + 1} scored unintended damage at rest`);
    for (let j = 0; j < state.blocks.length; j++) {
      assert.equal(state.blocks[j].hp, state.blocks[j].maxHp, `level ${i + 1} block ${j} took damage at rest`);
      assert.ok(Math.abs(state.blocks[j].y - initialY[j]) < 1.0, `level ${i + 1} block ${j} drifted at rest`);
    }
  }
});

// Guards that pulling and releasing the slingshot launches Oscar with forward velocity along the previewed parabolic arc.
test('slingshot launch imparts velocity and moves cat along trajectory', () => {
  const state = createLevelState(0);
  const pullX = SLING_X - 36;
  const pullY = SLING_Y + 22;
  const { vx, vy } = getLaunchVelocity(pullX, pullY);
  const preview = computeTrajectory(vx, vy, 10, 0.05);
  assert.ok(vx > 150 && vy < -80, 'launch velocity goes up and right');
  assert.ok(preview.length >= 6, 'trajectory preview has points');

  const ok = launchFromPull(state, pullX, pullY);
  assert.equal(ok, true);
  assert.equal(state.phase, 'flight');
  assert.equal(state.activeCats.length, 1);

  const startX = state.activeCats[0].x;
  advance(state, 0.45);
  assert.ok(state.activeCats[0].x > startX + 70, 'cat moves forward along arc');
});

// Guards that Oscar Pounce Dash, Defluxor UV EMP, Chonker Rooftop Slam, and Alley Trio Split all activate mid-air and affect physics/targets.
test('all four mid-air cat abilities activate and affect physics or targets', () => {
  // 1. Oscar Pounce Dash increases forward speed
  const sOscar = createLevelState(0);
  launchCat(sOscar, 180, -140);
  advance(sOscar, 0.15);
  const beforeDashVx = sOscar.activeCats[0].vx;
  assert.equal(triggerAbility(sOscar), true);
  assert.ok(sOscar.activeCats[0].vx > beforeDashVx + 100, 'Oscar dash boosts horizontal speed');
  assert.equal(triggerAbility(sOscar), false, 'ability only triggers once per launch');

  // 2. Defluxor UV EMP zaps a nearby target and blasts blocks
  const sEmp = createLevelState(2); // Sentinel Watch (starts with defluxor)
  launchCat(sEmp, 220, -150);
  // Move cat right beside the Sentinel drone and fire EMP
  const sentinel = sEmp.targets.find((t) => t.kind === 'sentinel');
  sEmp.activeCats[0].x = sentinel.x - 12;
  sEmp.activeCats[0].y = sentinel.y;
  assert.equal(triggerAbility(sEmp), true);
  assert.equal(sentinel.alive, false, 'Defluxor EMP zaps nearby Sentinel drone');

  // 3. Chonker Rooftop Slam dives downward rapidly
  const sChonk = createLevelState(4); // AC Bunker (starts with chonker)
  launchCat(sChonk, 200, -160);
  advance(sChonk, 0.2);
  assert.equal(triggerAbility(sChonk), true);
  assert.ok(sChonk.activeCats[0].vy >= 320, 'Chonker slam drives rapid downward velocity');
  assert.equal(sChonk.activeCats[0].slamming, true);

  // 4. Alley Trio splits into 3 airborne kittens
  const sTrio = createLevelState(5); // Split Shift (starts with trio)
  launchCat(sTrio, 210, -150);
  advance(sTrio, 0.15);
  assert.equal(triggerAbility(sTrio), true);
  assert.equal(sTrio.activeCats.length, 3, 'Alley Trio splits into 3 kittens');
});

// Guards that impacts damage/destroy blocks and targets, trigger explosive canisters, award score, and transition to won when cleared.
test('collisions destroy blocks and targets, award score, and trigger level victory', () => {
  const state = createLevelState(0); // Alley Warmup (2 Zurks)
  // Direct high-speed launch into the structure
  launchCat(state, 265, -135);
  advance(state, 0.65);
  triggerAbility(state); // Pounce dash right through the shack
  advance(state, 3.0);

  const damagedOrBroken = state.blocks.some((b) => !b.alive || b.hp < b.maxHp);
  assert.equal(damagedOrBroken, true, 'blocks took damage or broke from impact');
  assert.ok(state.score > 0, 'score increased from destruction');

  // Clear any remaining target with a follow-up shot or direct blast to verify victory flow
  for (const t of state.targets) {
    if (t.alive) {
      state.phase = 'flight';
      state.activeCats = [{
        typeId: 'defluxor',
        x: t.x,
        y: t.y,
        vx: 10,
        vy: 0,
        angle: 0,
        radius: 8,
        mass: 1.2,
        invMass: 1 / 1.2,
        inFlight: true,
        abilityUsed: false,
        isMini: false,
        dashTimer: 0,
        slamming: false,
        slamImpactDone: false,
        restTimer: 0,
        alive: true,
        trail: [],
        trailTimer: 0,
      }];
      triggerAbility(state);
    }
  }
  advance(state, 1.5);
  assert.equal(state.phase, 'won', 'clearing all targets wins the level');
  assert.ok(state.stars >= 1 && state.stars <= 3, 'victory awards 1-3 stars');
});

// Guards that pressing meow triggers Oscar and B-12 speech bubbles and emits a meow audio event.
test('meow easter egg sets Oscar and B-12 bubbles and emits meow event', () => {
  const state = createLevelState(0);
  triggerMeow(state);
  assert.ok(state.meowBubble && state.meowBubble.text.length > 0);
  assert.ok(state.b12Bubble && state.b12Bubble.text.length > 0);
  assert.ok(state.events.some((e) => e.type === 'meow' && e.variant));
});

// Guards that Oscar spontaneously chatters while waiting on the perch and meows on launch and dash.
test('chatty Oscar autonomously meows on perch, on launch, and on pounce dash', () => {
  const state = createLevelState(0);
  state.events.length = 0;
  advance(state, 1.5);
  assert.ok(state.events.some((e) => e.type === 'meow' && e.mood === 'chat'), 'Oscar greets/chatters while idling on perch');

  state.events.length = 0;
  assert.equal(launchCat(state, 220, -140), true);
  assert.ok(state.events.some((e) => e.type === 'meow' && e.mood === 'launch'), 'Oscar meows when launched');
  assert.ok(state.meowBubble, 'launch sets a mid-air speech bubble');

  state.events.length = 0;
  assert.equal(triggerAbility(state), true);
  assert.ok(state.events.some((e) => e.type === 'meow' && e.mood === 'dash'), 'Oscar meows on Pounce Dash');
});

// Guards that restarting a level resets state cleanly and advancing to later districts loads distinct levels.
test('level restart and progression reset and advance cleanly', () => {
  const s1 = createLevelState(0);
  launchCat(s1, 220, -140);
  advance(s1, 0.5);
  assert.equal(s1.queue.length, LEVELS[0].cats.length - 1);

  const restarted = createLevelState(0);
  assert.equal(restarted.phase, 'aim');
  assert.equal(restarted.score, 0);
  assert.equal(restarted.queue.length, LEVELS[0].cats.length);

  const later = createLevelState(LEVELS.length - 1);
  assert.equal(later.level.district, 'CONTROL ROOM');
  assert.equal(later.level.number, LEVELS.length);
});

// Guards that OSCAR_APPEARANCE supports all coat patterns and distinguishes Oscar as the exclusive harness + B-12 lead cat.
test('Oscar appearance config supports all coat patterns and exclusive hero metadata', () => {
  const patterns = ['sealpoint', 'tabby', 'tuxedo', 'calico', 'solid', 'bicolor', 'patches'];
  const outputs = new Set();
  for (const pose of Object.values(OSCAR_GRIDS)) {
    const w = pose[0].length;
    for (const row of pose) assert.equal(row.length, w, 'every row in an Oscar pose has uniform width');
  }
  for (const pat of patterns) {
    const grid = applyCoatPattern(OSCAR_GRIDS.idle, pat);
    assert.equal(grid.length, OSCAR_GRIDS.idle.length);
    assert.equal(grid[0].length, OSCAR_GRIDS.idle[0].length);
    outputs.add(grid.join('\n'));
  }
  assert.equal(outputs.size, patterns.length, 'each coat pattern produces a distinct pixel marking grid');
  assert.equal(OSCAR_APPEARANCE.coatPattern, 'sealpoint');

  const oscarPal = resolvePalette('oscar', OSCAR_APPEARANCE);
  assert.equal(oscarPal.o, OSCAR_APPEARANCE.palette.primary);
  assert.equal(oscarPal.c, OSCAR_APPEARANCE.palette.led);

  assert.equal(CAT_TYPES.oscar.isHero, true);
  assert.equal(CAT_TYPES.oscar.hasHarness, true);
  assert.equal(CAT_TYPES.oscar.hasB12, true);
  for (const ally of ['defluxor', 'chonker', 'trio']) {
    assert.equal(CAT_TYPES[ally].isHero, false);
    assert.equal(CAT_TYPES[ally].hasHarness, false);
    assert.equal(CAT_TYPES[ally].hasB12, false);
  }
});
