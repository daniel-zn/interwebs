// Works a whole shift on the real page, in headless Chromium with real input: node tests/play.mjs
// The clock is stepped by hand, so a slow software renderer can't change the result.
import { chromium } from 'playwright-core';
import { serve } from '../tools/serve.mjs';

const { server, url } = await serve();
const browser = await chromium.launch({
  ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
  args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
let failed = 0;
const check = (ok, label, extra = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${extra !== '' ? `  (${extra})` : ''}`);
  if (!ok) failed++;
};

/** Finds its way about: runs in the page, and only ever turns its head. The walking is done by the keys. */
function guide() {
  const L = window.slip42, g = L.game, S = 0.4;
  const free = (x, z) => (g.phase === 'top' ? g.top.free(x, z) : g.ground.free(x, z));
  const route = (tx, tz, close) => {
    const key = (i, j) => `${i},${j}`, from = new Map([[key(0, 0), null]]), list = [[0, 0]];
    for (let n = 0; n < list.length && n < 90000; n++) {
      const [i, j] = list[n], x = g.x + i * S, z = g.z + j * S;
      if (Math.hypot(x - tx, z - tz) < close) {
        const path = [];
        for (let k = key(i, j); k; k = from.get(k)) path.unshift(k.split(',').map((v, a) => (a ? g.z : g.x) + v * S));
        return path;
      }
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const k = key(i + a, j + b);
        if (from.has(k) || !free(x + a * S, z + b * S) || (a && b && (!free(x + a * S, z) || !free(x, z + b * S)))) continue;
        from.set(k, key(i, j));
        list.push([i + a, j + b]);
      }
    }
    return null;
  };
  window.guide = {
    route,
    /** Walk (with whatever keys are held) until within `close` metres. */
    go(tx, tz, close = 0.6, limit = 90) {
      const path = route(tx, tz, close);
      if (!path) return 'no way there';
      let n = 0;
      for (let t = 0; t < limit; t += 1 / 30) {
        if (Math.hypot(g.x - tx, g.z - tz) < close + 0.25) return 'there';
        while (n < path.length - 1 && Math.hypot(path[n][0] - g.x, path[n][1] - g.z) < 0.55) n++;
        g.yaw = Math.atan2(-(path[n][0] - g.x), -(path[n][1] - g.z));
        g.pitch = 0;
        L.step(1 / 30);
      }
      return `stuck ${Math.hypot(g.x - tx, g.z - tz).toFixed(1)} m short`;
    },
    face(p) {
      const e = L.camera.position, d = [p.x - e.x, p.y - e.y, p.z - e.z];
      g.yaw = Math.atan2(-d[0], -d[2]);
      g.pitch = Math.atan2(d[1], Math.hypot(d[0], d[2]));
      L.step(0.1);
      return document.getElementById('prompt-text').textContent;
    },
    /** Let them finish what they're saying. */
    hush(limit = 80) {
      let t = 0;
      while ((g.line || g.lines.length) && t < limit) L.step(0.2), (t += 0.2);
      return t < limit;
    },
  };
}

async function open(name, options, query = '&manual') {
  const context = await browser.newContext(options), page = await context.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/GPU stall|swiftshader/i.test(m.text()) && errors.push(m.text().slice(0, 300)));
  await page.goto(`${url}?quality=low${query}`);
  await page.waitForFunction(() => window.slip42 && !document.body.classList.contains('loading'), null, { timeout: 120000 });
  await page.evaluate(guide);
  const get = (js) => page.evaluate(`(() => { const L = slip42, g = L.game, G = guide, sp = g.gallery.spots; return ${js}; })()`);
  const pass = (seconds, js = '') => page.evaluate(`(() => { const L = slip42, g = L.game; ${js}; L.step(${seconds}); })()`);
  const done = async () => {
    await get('L.draw()');
    check((await get('L.renderer.getContext().getError()')) === 0, `${name}: no WebGL errors`);
    check(!errors.length, `${name}: nothing on the console`, errors.join(' | '));
    await context.close();
  };
  return { page, get, pass, done };
}

async function shift() {
  const { page, get, pass, done } = await open('shift', { viewport: { width: 640, height: 360 } });
  const job = () => get('g.shift.now?.id ?? "all done"');
  const stamped = async (id, label) => check(await get(`g.shift.done('${id}')`), label, await job());
  /** Walk up to something, look at it, and check what the prompt says. */
  const walk = async (spot, close = 1.3) => {
    await page.keyboard.down('KeyW');
    await page.keyboard.down('ShiftLeft');
    const r = await get(`(() => { const p = ${spot}; return G.go(p.x, p.z, ${close}); })()`);
    await page.keyboard.up('KeyW');
    await page.keyboard.up('ShiftLeft');
    await pass(0.4);
    if (r !== 'there') check(false, `getting to ${spot}`, r);
    return get(`G.face(${spot})`);
  };
  const use = async (spot, want, close) => {
    const said = await walk(spot, close);
    if (said !== want) check(false, `${spot} offers “${want}”`, said);
    await page.keyboard.press('KeyE');
    await pass(0.1);
  };

  await page.click('#begin');
  await pass(2.5);
  check((await get('g.phase')) === 'shift', 'the button starts the shift');
  await use('sp.clock', 'Clock on');
  await stamped('clock', 'clocking on opens the card');
  await pass(12);
  check((await get('g.gallery.shutter.up')) > 0.98, 'and the shutter');
  check(await get('G.hush()'), 'Dunnock stops talking eventually');

  // Out of turn, a machine only tells you so.
  await use('sp.seas', 'Look: the chalk on it');
  check((await job()) === 'middles' && /NOT YET/.test(await page.textContent('#note-text')), 'machines wait their turn');

  await use('sp.middles', 'Pull the lever');
  await pass(8);
  await stamped('middles', 'the lever lights the middle');
  check((await get('g.planet.u.uHeat.value')) > 0.8, 'and it’s lit');

  await use('sp.heights', 'Look: the chalk on it');
  check((await job()) === 'heights', 'no crank without a pattern');
  await use('sp.heights2', 'Choose: Argumentative');
  await get('G.hush()');
  await use('sp.heights', 'Take the crank');
  await page.keyboard.down('KeyD');
  await pass(5);
  await page.keyboard.up('KeyD');
  await page.keyboard.press('KeyE');
  await pass(3);
  await stamped('heights', 'winding the crank raises the hills');
  check((await get('g.shift.world.lift')) > 0.6 && (await get('g.shift.world.heights')) === 2, 'as chosen', await get('g.shift.world.lift.toFixed(2)'));

  await get('G.hush()');
  await use('sp.seas1', 'Choose: Bottle');
  await get('G.hush()');
  await use('sp.seas', 'Take the wheel');
  await page.keyboard.down('KeyD');
  await pass(4);
  await page.keyboard.up('KeyD');
  await pass(6);
  await page.keyboard.press('KeyE');
  await pass(0.5);
  await stamped('seas', 'the wheel lets the sea in');
  check((await get('g.planet.u.uSea.value')) > 0.3, 'and it’s wet');

  await get('G.hush()');
  await use('sp.air', 'Take hold');
  await page.keyboard.down('KeyE');
  await pass(7);
  await page.keyboard.up('KeyE');
  check((await get('g.grip?.kind')) === 'air', 'holding E pumps the air in');
  await get('G.hush()');
  await page.keyboard.down('KeyA');
  await pass(0.6);
  await page.keyboard.up('KeyA');
  await page.keyboard.press('KeyE');
  await pass(12);
  await stamped('air', 'the beam settles the weather');
  check((await get('g.cloud.mode')) === 'follow', 'a small cloud gets out');
  await get('G.hush()');

  await use('sp.growing1', 'Choose: Emberwood');
  await get('G.hush()');
  await use('sp.growing', 'Take the seed gun');
  for (let i = 0; i < 6; i++) {
    await pass(0.8, `g.yaw = ${(6.5 * Math.PI / 180 + (i % 3 - 1) * 0.3).toFixed(3)}; g.pitch = ${(0.05 + (i % 2) * 0.25).toFixed(2)}`);
    await page.keyboard.press('KeyE');
  }
  await pass(9);
  await stamped('growing', 'six shells sow the world');
  check((await get('g.shift.world.sown.length')) === 6, 'all of which landed');
  await get('G.hush()');

  await use('sp.moons3', 'Choose: The Pair');
  await get('G.hush()');
  await use('sp.moons', 'Hoist it');
  await pass(13);
  await stamped('moons', 'the hoist hangs the moon');
  await get('G.hush()');

  check((await get('g.crew.stint.g.position.y')) > 4, 'Stint is on the ceiling');
  await use('sp.gravity', 'Switch it on');
  await pass(5);
  await stamped('gravity', 'the switch turns gravity on');
  check((await get('g.crew.stint.g.position.y')) < 0.1, 'and Stint isn’t');
  check(await get('g.gallery.floaters.every((f) => f.g.position.y < 0.35)'), 'nor is anything else');
  await get('G.hush()');

  await use('sp.dock', 'Step in');
  await pass(50);
  check((await get('g.phase')) === 'top', 'the car goes over the top', await get('g.phase'));
  await get('G.hush()');
  for (const [id, want] of [['ticket', 'Take the ticket'], ['ladder', 'Fold the ladder'], ['level', 'Take the spirit level']]) await use(`g.top.snags.${id}.p`, want, 1.6);
  await stamped('snags', 'three snags cleared');
  await get('G.hush()');
  await walk('({ x: -17, y: g.camera.position.y, z: -25 })', 0.8);
  await pass(6);
  check((await get('G.face(g.cloud.g.position)')) === 'Let it go', 'the cloud knows where it’s going', await page.textContent('#prompt-text'));
  await page.keyboard.press('KeyE');
  await pass(18);
  await stamped('byhand', 'one thing by hand');
  check((await get('g.cloud.mode')) === 'gone', 'and it’s gone');
  await get('G.hush()');
  await use('({ x: 7, y: g.camera.position.y, z: 33 })', 'Ride down', 2.6);
  await pass(36);
  check((await get('g.phase')) === 'shift', 'and back down', await get('g.phase'));

  await use('sp.launch', 'Look: the chalk on it');
  check((await get('g.launchT')) < 0 && /HAS A NAME/.test(await page.textContent('#note-text')), 'it won’t go without a name');
  await use('g.crew.niece.g.position.clone().setY(1.5)', 'Say hello', 1.6);
  await get('G.hush()');
  await pass(0.3);
  check(await page.isVisible('#naming'), 'the Niece wants a name');
  await page.fill('#name', 'Mum’s <World> 2');
  await page.keyboard.press('Enter');
  check(!(await page.isVisible('#naming')) && (await get('g.shift.world.name')) === 'Mum’s World 2', 'and gets one', await get('g.shift.world.name'));
  await get('G.hush()');
  await use('sp.launch', 'Knock out the chocks');
  await pass(20);
  await get('L.draw()');
  check((await get('g.yard.open')) === 1 && (await get('g.planet.group.position.z')) < -20, 'the doors open and it goes');
  await pass(35);
  await get('L.draw()');
  await pass(30);
  await stamped('launch', 'the last job is stamped');
  check(await page.isVisible('#ending'), 'there’s a certificate');
  check((await page.textContent('#cert-name')) === 'Mum’s World 2', 'with its name on');
  const cert = await page.textContent('#cert');
  check(/Argumentative/.test(cert) && /Bottle/.test(cert) && /Emberwood/.test(cert) && /The Pair/.test(cert) && /One small cloud/.test(cert), 'and what it’s made of', cert.replace(/\s+/g, ' ').slice(0, 160));
  const lit = await page.evaluate(() => {
    const c = document.getElementById('portrait'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let dark = 0, bright = 0;
    for (let i = 0; i < d.length; i += 16) (d[i] + d[i + 1] + d[i + 2] > 180 ? bright++ : dark++);
    return bright / (dark + bright);
  });
  check(lit > 0.1 && lit < 0.75, 'and a portrait, with a world and some dark in it', lit.toFixed(2));

  await page.click('#again');
  await pass(3);
  check((await get('g.shift.job')) === 0 && (await get('g.phase')) === 'shift', 'another shift starts from the beginning');
  check((await get('g.planet.group.position.z')) === 0 && (await get('g.yard.open')) === 0 && (await get('g.planet.u.uSea.value')) === 0, 'on a bare world, with the doors shut');
  await page.waitForTimeout(300);
  check((await get('g.gallery.frames.filter((m) => m.material.uniforms.uOn.value).length')) === 1, 'and the last one is on the wall');
  await use('sp.clock', 'Clock on');
  await stamped('clock', 'and it works again');
  await done();
}

/** Everything you can put a hand to can be got to, with all the furniture in the way. */
async function reachable() {
  const { page, get, pass, done } = await open('reach', { viewport: { width: 640, height: 360 } }, '&manual&job=heights');
  const lost = await page.evaluate(() => {
    const L = window.slip42, g = L.game, bad = [];
    L.step(0.1);
    const spots = g.things.filter((h) => h.p && Math.abs(h.p.y) < 20).map((h, i) => [`thing ${i}`, h.p, h.r + 0.5]);
    for (const [id, c] of Object.entries(g.crew)) if (c.g.visible) spots.push([id, c.g.position, 3.4]);
    for (const [name, p, r] of spots) if (!window.guide.route(p.x, p.z, r)) bad.push(`${name} at ${p.x.toFixed(0)}, ${p.z.toFixed(0)}`);
    return { bad, n: spots.length };
  });
  check(!lost.bad.length && lost.n > 40, 'everything can be reached', lost.bad.join('; ') || `${lost.n} things`);

  // Curiosities: each says its piece and is counted once.
  await page.keyboard.down('KeyW');
  await page.keyboard.down('ShiftLeft');
  const missed = await page.evaluate(() => {
    const L = window.slip42, g = L.game, sp = g.gallery.spots, bad = [];
    for (const id of ['peg', 'board', 'returns', 'museum', 'portraits', 'lost', 'airnotice', 'telescope', 'plate', 'incident']) {
      const r = window.guide.go(sp[id].x, sp[id].z, 1.4);
      const said = window.guide.face(sp[id]);
      g.use();
      if (!g.shift.seen.has(id) || !document.getElementById('note-text').textContent) bad.push(`${id}: ${r}, “${said}”`);
      g.zoomed = false;
      g.closeNote();
    }
    return bad;
  });
  await page.keyboard.up('KeyW');
  await page.keyboard.up('ShiftLeft');
  check(!missed.length, 'curiosities can be looked at', missed.join('; '));

  // The rest of the keys.
  await page.keyboard.press('Tab');
  check(await page.evaluate(() => document.getElementById('card').classList.contains('on')), 'Tab shows the job card');
  await page.keyboard.press('Tab');
  await page.keyboard.press('KeyP');
  check(await page.isVisible('#pause'), 'P pauses');
  check(/10 of 12/.test(await page.textContent('#seen')), 'and says what you’ve noticed', await page.textContent('#seen'));
  await page.click('#mute');
  check((await page.textContent('#mute')) === 'Sound off', 'sound can be turned off');
  await page.click('#resume');
  check(!(await page.isVisible('#pause')), 'and back to work');
  const yaw = await get('g.yaw');
  await page.mouse.move(300, 200);
  await page.mouse.down();
  for (let i = 1; i <= 6; i++) await page.mouse.move(300 + i * 20, 200);
  await page.mouse.up();
  await pass(0.2);
  check(Math.abs((await get('g.yaw')) - yaw) > 0.1, 'the mouse looks around');
  await done();
}

/** Giving up halfway, at every awkward moment, still leaves a clean slate. */
async function restarts() {
  const { page, get, pass, done } = await open('restart', { viewport: { width: 640, height: 360 } }, '&manual&job=middles');
  for (const [name, js, seconds] of [
    ['holding the seed gun', "g.skipTo('growing'); g.shift.picked.growing = 1; g.hold('gun'); L.step(0.5); g.fire(g.gallery.machines.growing)", 0.6],
    ['with the moon on its chain', "g.skipTo('moons'); g.shift.picked.moons = 1; g.shift.world.moon = 0; g.hangMoon(0); g.hoist()", 5],
    ['halfway up in the car', "g.skipTo('snags'); L.step(0.5); g.ascend()", 20],
    ['halfway out of the doors', "g.skipTo('launch'); L.step(0.5); g.shift.world.name = 'Nearly'; g.away()", 40],
  ]) {
    await pass(seconds, js);
    await get('L.draw()');
    await page.keyboard.press('KeyP');
    await page.click('#restart');
    await pass(3);
    await get('L.draw()');
    const left = await get(`[g.phase !== 'shift' && 'phase ' + g.phase, g.shift.job && 'job', g.grip && 'grip', g.moon && 'moon', g.chain && 'chain', g.ride.t && 'ride', g.yard.open && 'doors', g.launchT >= 0 && 'launch',
      g.planet.group.position.z && 'planet moved', g.planet.group.scale.x !== 1 && 'planet grew', g.planet.u.uSea.value && 'sea', g.planet.u.uHeat.value > 0.01 && 'heat', g.planet.u.uSown.value.some((v) => v.w) && 'sown', g.cloud.mode !== 'hidden' && 'cloud',
      g.top.g.visible && 'pole', g.gallery.gravityOn && 'gravity', g.crew.niece.g.visible && 'niece', L.AIR.uLamps.value !== 1 && 'lamps', g.lines.length && 'talk'].filter(Boolean).join(', ')`);
    check(!left, `starting again ${name}`, left || 'nothing left over');
  }
  await done();
}

async function phone() {
  const { page, get, pass, done } = await open('phone', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await get('L.draw()');
  const box = async (sel) => page.locator(sel).boundingBox();
  const inside = (b, w, h) => b && b.x >= 0 && b.y >= 0 && b.x + b.width <= w + 0.5 && b.y + b.height <= h + 0.5;
  check(inside(await box('#begin'), 390, 844), 'phone: the title fits');
  await page.tap('#begin');
  await pass(2.5);
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) });
  const was = await get('[g.x, g.z, g.yaw]');
  await touch('touchStart', [[90, 600, 1]]);
  await touch('touchMove', [[90, 540, 1]]);
  await pass(1.2);
  await touch('touchStart', [[90, 540, 1], [300, 600, 2]]);
  await touch('touchMove', [[90, 540, 1], [340, 600, 2]]);
  await pass(0.1);
  await touch('touchEnd', []);
  const now = await get('[g.x, g.z, g.yaw]');
  check(Math.hypot(now[0] - was[0], now[1] - was[1]) > 2, 'phone: the left thumb walks', Math.hypot(now[0] - was[0], now[1] - was[1]).toFixed(1));
  check(Math.abs(now[2] - was[2]) > 0.1, 'phone: the right thumb looks', (now[2] - was[2]).toFixed(2));
  await pass(1);
  const rest = await get('[g.x, g.z]');
  await pass(1);
  check(Math.hypot(...(await get(`[g.x - ${rest[0]}, g.z - ${rest[1]}]`))) < 0.05, 'phone: letting go stops');
  await get('(g.x = sp.clock.x, g.z = sp.clock.z, 0)');
  await pass(0.3, 'const c = g.gallery.spots.clock, r = Math.hypot(c.x, c.z); g.x = c.x * (r - 1.6) / r; g.z = c.z * (r - 1.6) / r');
  check((await get('G.face(sp.clock)')) === 'Clock on', 'phone: the button says what it does', await page.textContent('#use'));
  check(inside(await box('#use'), 390, 844) && (await box('#use')).height >= 44, 'phone: and is big enough to hit');
  await page.tap('#use');
  await pass(2);
  check(await get("g.shift.done('clock')"), 'phone: and does it');
  await page.tap('#next');
  await page.waitForTimeout(600);
  check(inside(await box('#card'), 402, 844), 'phone: the job card fits', JSON.stringify(await box('#card')));
  await page.tap('#next');
  await page.setViewportSize({ width: 844, height: 390 });
  await page.tap('#menu');
  check(inside(await box('#pause'), 844, 390), 'phone: the pause sheet fits sideways', JSON.stringify(await box('#pause')));
  await page.tap('#resume');
  await done();
}

try {
  await Promise.all([shift(), reachable(), restarts(), phone()].map((p) => p.catch((e) => check(false, 'a test fell over', e.stack?.slice(0, 600)))));
} finally {
  await browser.close();
  server.close();
}
console.log(failed ? `\n${failed} failed` : '\nAll passed');
process.exitCode = failed ? 1 : 0;
