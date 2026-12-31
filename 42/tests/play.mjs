// Works a whole shift on the real page, in headless Chromium with real input: node tests/play.mjs
// The clock is stepped by hand, so a slow software renderer can't change the result.
import { chromium } from 'playwright-core';
import { pack } from '../src/code.js';
import { serve } from '../tools/serve.mjs';

const { server, url } = await serve();
// Each page gets a browser of its own: pages in one browser share its graphics process, and drawn in software they'd queue behind each other.
const browsers = new Set(), launch = async (args) => {
  const b = await chromium.launch({ ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}), args: ['--ignore-gpu-blocklist', ...args] });
  browsers.add(b);
  return b;
};
const software = ['--enable-unsafe-swiftshader'], chip = ['--enable-gpu', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])];
let failed = 0;
const check = (ok, label, extra = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${extra !== '' ? `  (${extra})` : ''}`);
  if (!ok) failed++;
};

/** Finds its way about: runs in the page, and only ever turns its head. The walking is done by the keys. */
function guide() {
  const L = window.slip42, g = L.game, S = 0.4;
  const free = (x, z) => (g.phase === 'top' ? g.top.free(x, z) && Math.hypot(x - g.frame.in(g.car.p).x, z - g.frame.in(g.car.p).z) > 2.1 : g.ground.free(x, z));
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

async function open(name, options, query = '&manual', quality = 'low', args = software) {
  const browser = await launch(args), page = await (await browser.newContext(options)).newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/GPU stall|swiftshader/i.test(m.text()) && errors.push(m.text().slice(0, 300)));
  await page.goto(`${url}?quality=${quality}${query}`);
  await page.waitForFunction(() => window.slip42 && !document.body.classList.contains('loading'), null, { timeout: 120000 });
  await page.evaluate(guide);
  const get = (js) => page.evaluate(`(() => { const L = slip42, g = L.game, G = guide, sp = g.gallery.spots; return ${js}; })()`);
  const pass = (seconds, js = '') => page.evaluate(`(() => { const L = slip42, g = L.game; ${js}; L.step(${seconds}); })()`);
  const done = async () => {
    await get('L.draw()');
    check((await get('L.renderer.getContext().getError()')) === 0, `${name}: no WebGL errors`);
    check(!errors.length, `${name}: nothing on the console`, errors.join(' | '));
    await browser.close();
  };
  return { page, get, pass, done };
}

/** Off to work, and straight past the scenery. */
async function toWork(page, pass, get, press) {
  await page.waitForFunction(() => slip42.game.way.built || slip42.game.way.been, null, { timeout: 90000 });
  await press('#begin');
  await pass(1.6);
  if ((await get('g.phase')) !== 'down') return;
  await pass(8);
  await press('#stairs');
  await pass(1.8);
}

/** The long way to work: a moor, a hut, a hole, and then all of it. */
async function down() {
  const { page, get, pass, done } = await open('down', { viewport: { width: 640, height: 360 } });
  const text = (id) => page.evaluate((i) => document.getElementById(i).textContent, id);
  /** Follow these with the forward key held. */
  const along = async (points) => {
    await page.keyboard.down('KeyW');
    const said = await page.evaluate((list) => {
      const L = slip42, g = L.game;
      for (const [x, z] of list) {
        let t = 0;
        while (Math.hypot(g.x - x, g.z - z) > 0.3 && t < 12) {
          g.yaw = Math.atan2(g.x - x, g.z - z);
          L.step(1 / 30);
          t += 1 / 30;
        }
        if (t >= 12) return `stuck at ${g.x.toFixed(1)}, ${g.z.toFixed(1)}`;
      }
      return 'there';
    }, points);
    await page.keyboard.up('KeyW');
    await pass(0.4);
    return said;
  };
  await page.waitForFunction(() => slip42.game.way.built, null, { timeout: 90000 });
  check((await get('g.phase')) === 'title', 'down: it’s all dug while the title’s up');
  await page.click('#begin');
  await pass(2.4);
  check((await get('g.phase')) === 'down' && (await get('g.way.stage')) === 'moor', 'you turn up on the moor');
  check(!(await page.isVisible('#stairs')), 'and nobody mentions the stairs yet');
  await page.keyboard.press('KeyG');
  await pass(0.3);
  check(!(await get('g.companion.up')) && !(await get('g.companion.g.visible')), 'there’s no book out here');
  check((await along([[2.6, 24.2]])) === 'there' && (await get('G.face({ x: 3.35, y: 1.42, z: 23.35 })')) === 'Look: the timetable', 'there’s a timetable');
  await page.keyboard.press('KeyE');
  await pass(0.3);
  check(/1652/.test(await text('note-text')), 'with a bus on it', await text('note-text'));
  const got = await along([[-1.5, 18.9], [-1.9, 16.2], [-1.2, 13.2], [0.5, 10.4], [0.9, 7.6], [0.1, 4.4], [0, 3.4]]);
  check(got === 'there', 'there’s a way over the bog', got);
  check(await page.isVisible('#stairs'), 'and by now there are stairs');
  check((await get('G.face({ x: 0, y: 1.2, z: 2.6 })')) === 'Open the staff door', 'the hut has a door', await text('prompt-text'));
  await page.keyboard.press('KeyE');
  await pass(1.5);
  check((await along([[0, 1.8], [0, 0.1]])) === 'there', 'which opens');
  check((await get('G.face({ x: 0.84, y: 1.4, z: -0.8 })')) === 'Press the button', 'the lift has a button', await text('prompt-text'));
  await page.keyboard.press('KeyE');
  await pass(3);
  check((await get('g.way.stage')) === 'lift' && /sky/.test(await text('caption')), 'which works', await text('caption'));
  await page.keyboard.press('KeyG');
  await pass(0.3);
  check(!(await get('g.companion.up')), 'nor in the lift');
  const made = await get('L.renderer.info.memory.geometries'), seen = [];
  for (const t of [14, 22, 35, 45, 55]) {
    await pass(t - (await get('g.way.t')));
    await get('L.draw()');
    seen.push(await get('g.way.layers().length'));
  }
  check(seen.join() === '1,1,2,2,2', 'things go by', seen.join());
  check(/km down/.test(await text('dial')), 'a long way down', await text('dial'));
  await pass(66 - (await get('g.way.t')));
  await get('L.draw()');
  check((await get('g.way.stage')) === 'roof' && (await get('g.way.high')) > 3e6, 'you come out through the roof', await text('dial'));
  const took = await get('(() => { let t = 0; while (g.phase === "down" && t < 60) { L.step(0.1); t += 0.1; } return t; })()');
  check(took > 18 && took < 32, 'and all the way down to the gallery', `${took.toFixed(1)} s`);
  const at = await get('[g.phase, g.x, g.y, g.z, g.shift.job, g.gallery.shutter.up]');
  check(at[0] === 'shift' && Math.hypot(at[1] + 289.4, at[2], at[3] - 399.9) < 0.3 && at[4] === 0 && at[5] === 0, 'where it always starts', at.map((v) => v?.toFixed?.(1) ?? v).join(' '));
  await get('L.draw()');
  await page.waitForTimeout(1600);
  await pass(0.1);
  check((await get('g.way.scene')) == null && !(await page.$('#stairs')) && (await get('L.renderer.info.memory.geometries')) < made, 'and the way down’s been taken away', `${made} to ${await get('L.renderer.info.memory.geometries')}`);
  await page.keyboard.press('KeyP');
  await page.click('#restart');
  await pass(2.5);
  check((await get('g.phase')) === 'shift', 'a new shift starts at the clock');
  await done();

  // Regulars.
  const two = await open('down', { viewport: { width: 640, height: 360 } });
  await two.page.waitForFunction(() => slip42.game.way.built, null, { timeout: 90000 });
  await two.get('g.worlds.push({ name: "Elsewhere" })');
  await two.page.click('#begin');
  await two.pass(2.4);
  check(await two.page.isVisible('#stairs'), 'regulars are told about the stairs at once');
  await two.page.keyboard.press('KeyX');
  await two.pass(2.6);
  check((await two.get('g.phase')) === 'shift' && /flight/.test(await two.page.textContent('#note-text')), 'and take them', await two.page.textContent('#note-text'));
  await two.done();

  const three = await open('down', { viewport: { width: 640, height: 360 } }, '&manual&job=seas');
  await three.pass(1);
  check((await three.get('g.phase')) === 'shift' && !(await three.get('g.way.job')), 'if you’re sent somewhere there’s no moor on the way');
  await three.done();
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

  await toWork(page, pass, get, (id) => (id === '#stairs' ? page.keyboard.press('KeyX') : page.click(id))); // (the mouse is busy looking round)
  await pass(0.5);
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
  check((await get('G.face(sp.middles)')) !== 'Pull the lever', 'a lever that’s been pulled can’t be pulled again');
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
  check((await get('g.planet.u.uWet.value')) === 1 && (await get('g.planet.u.uSea.value')) > -2000, 'and it’s wet', `${await get('g.planet.u.uSea.value.toFixed(0)')} m`);

  // A mountain range, a rock, and a change of mind.
  await get('G.hush()');
  await use('sp.shaping', 'Take hold of the long arm');
  await get('G.hush()');
  check(await page.isVisible('#tools'), 'the long arm has its tools out');
  await get('g.pitch = -0.2');
  await pass(0.3);
  await page.keyboard.down('KeyE');
  for (let i = 0; i < 4; i++) await get('(g.yaw -= 0.03, L.step(0.4, 0.1))');
  await page.keyboard.up('KeyE');
  await pass(0.1);
  await page.keyboard.press('Digit4');
  await get('g.yaw += 0.35');
  await pass(0.2);
  await page.keyboard.down('KeyE');
  await get('L.step(0.2, 0.1)');
  await page.keyboard.up('KeyE');
  await get('L.step(2.4, 0.1)');
  check((await get('g.shift.world.hand.map((s) => s.kind).join()')) === '0,3', 'pulling makes mountains, and a rock makes a hole', await get('g.shift.world.hand.map((s) => s.kind).join()'));
  await page.keyboard.press('KeyR');
  check((await get('g.shift.world.hand.length')) === 1, 'and anything can be rubbed out');
  await page.keyboard.press('KeyX');
  await pass(0.3);
  await stamped('shaping', 'shaped by hand');
  check(!(await page.isVisible('#tools')), 'and the tools go away');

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
    await pass(0.8, `g.yaw = ${(5.2 * Math.PI / 180 + (i % 3 - 1) * 0.3).toFixed(3)}; g.pitch = ${(-0.35 + (i % 2) * 0.25).toFixed(2)}`);
    await page.keyboard.press('KeyE');
  }
  await pass(9);
  await stamped('growing', 'six shells sow the world');
  check((await get('g.shift.world.sown.length')) === 6, 'all of which landed');
  await get('G.hush()');

  await use('sp.moving', 'Look: the chalk on it');
  await use('sp.moving0', 'Make an animal');
  await get('G.hush()');
  check(await page.isVisible('#maker'), 'an animal has seven wheels');
  const was = await get('g.beast.recipe');
  await page.keyboard.press('KeyD');
  await page.keyboard.press('KeyS');
  await page.keyboard.press('KeyA');
  await pass(0.4);
  const now = await get('g.beast.recipe');
  check(now.size === (was.size + 1) % 4 && now.legs === (was.legs + 3) % 4, 'which turn both ways');
  await page.keyboard.press('KeyE');
  await get('G.hush()');
  check(!(await page.isVisible('#maker')) && (await get('g.shift.world.beast.size')) === now.size, 'and that’s the one');
  await use('sp.moving', 'Let one out');
  await pass(6);
  await stamped('moving', 'over the side it goes');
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
  await pass(6);
  check((await get('g.phase')) === 'ride' && !(await get('g.docked')), 'the car sets off by itself');
  await pass(34);
  check((await get('g.phase')) === 'top' && (await get('g.atSite')), 'and lands, a thousand kilometres down', await get('g.phase'));
  await get('G.hush()');
  await get('L.step(4, 0.25)');
  check((await get('g.herds.stats.animals')) > 0, 'there’s something moving on it', `${await get('g.herds.stats.animals')} of them`);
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
  await use('g.frame.in(g.car.p).setY(g.y + 1.4)', 'Get in', 2.9);
  await pass(1.5);
  check((await page.textContent('#prompt-text')) === 'Take me back up', 'the car knows the way home', await page.textContent('#prompt-text'));
  await page.keyboard.press('KeyE');
  await pass(50);
  check((await get('g.phase')) === 'shift' && (await get('g.docked')), 'and goes there', await get('g.phase'));

  await use('sp.launch', 'Look: the chalk on it');
  check((await get('g.launchT')) < 0 && /HAS A NAME/.test(await page.textContent('#note-text')), 'it won’t go without a name');
  await get('G.hush()');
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
  check((await get('g.yard.open')) === 1 && (await get('g.away_[2]')) > 1e6, 'the doors open and it goes');
  await pass(35);
  await get('L.draw()');
  await pass(10);
  await stamped('launch', 'the last job is stamped');
  check(/^(Dotterel|The Niece)$/.test(await page.textContent('#who')), 'Dotterel’s found something out', await page.textContent('#said'));
  await get('G.hush()'); // they've a good deal to say about it
  await pass(2);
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

  // And then go and stand on it.
  const code = await get('g.code');
  await page.click('#visit');
  await pass(1.3);
  await get('L.step(50, 0.5)');
  check((await get('g.out.on')) && (await get('g.phase')) === 'top', 'you can go out to it');
  check((await page.textContent('#next-text')) === 'Mum’s World 2' && page.url().endsWith(`#w=${code}`), 'and the way there is in the address bar', await page.textContent('#next-way'));
  await page.keyboard.down('KeyT');
  await get('L.step(4, 0.1)');
  await page.keyboard.up('KeyT');
  check((await get('g.out.mu')) > 0.05, 'the sun comes up, sooner if it’s hurried', await page.textContent('#next-way'));
  check((await get('g.shift.world.hand.length')) === 1 && (await get('g.herds.recipe?.size')) === now.size && (await get('g.shift.world.sown.length')) === 6, 'it’s the one you made');
  await page.keyboard.press('KeyP');
  await page.click('#restart');
  await pass(1.5);
  check((await get('g.phase')) === 'title' && (await page.isVisible('#worlds button')) && !page.url().includes('#'), 'and back to the yard, where it’s on the front page');
  await toWork(page, pass, get, (id) => (id === '#stairs' ? page.keyboard.press('KeyX') : page.click(id))); // (the mouse is busy looking round)
  await pass(1);
  check((await get('g.shift.job')) === 0 && (await get('g.phase')) === 'shift', 'another shift starts from the beginning');
  check((await get('g.away_[2]')) === 0 && (await get('g.yard.open')) === 0 && (await get('g.planet.u.uWet.value')) === 0, 'on a bare world, with the doors shut');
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
    const spots = g.things.filter((h) => h.p && Math.abs(h.p.y) < 20 && Math.hypot(h.p.x, h.p.z) > 400) // (the rest are on the ground)
      .map((h, i) => [`thing ${i}`, h.p, h.r + 0.5]);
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

  // The telescope takes your eyes a long way off, and the same key brings them back.
  await get("(g.read('telescope'), L.step(1))");
  check((await get('g.zoom')) > 0.9 && /Stop looking/.test(await page.textContent('#prompt')), 'the telescope says how to stop');
  await page.keyboard.press('KeyE');
  await pass(1);
  check(!(await get('g.zoomed')) && (await get('g.zoom')) < 0.1, 'and does');

  // The rest of the keys.
  await page.keyboard.press('Tab');
  check(await page.evaluate(() => document.getElementById('card').classList.contains('on')), 'Tab shows the job card');
  await page.keyboard.press('Tab');
  await page.keyboard.press('KeyP');
  check(await page.isVisible('#pause'), 'P pauses');
  check(/10 of 13/.test(await page.textContent('#seen')), 'and says what you’ve noticed', await page.textContent('#seen'));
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
    ['halfway down in the car', "g.skipTo('snags'); L.step(0.5); g.ascend()", 20],
    ['on foot on the far side', "g.skipTo('snags'); L.step(0.5); g.ascend(); L.step(4); g.car.p = g.planet.site.at(9e6, 9e6).map((v) => v * 6372000); g.setDown(); L.step(20)", 1],
    ['halfway out of the doors', "g.skipTo('launch'); L.step(0.5); g.shift.world.name = 'Nearly'; g.away()", 40],
  ]) {
    await pass(seconds, js);
    await get('L.draw()');
    await page.keyboard.press('KeyP');
    await page.click('#restart');
    await pass(3);
    await get('L.draw()');
    const left = await get(`[g.phase !== 'shift' && 'phase ' + g.phase, g.shift.job && 'job', g.grip && 'grip', g.moon && 'moon', g.chain && 'chain', !g.docked && 'car', g.frame.o[2] < 1e6 && 'measuring from somewhere else', !g.hall.visible && 'no gallery', g.yard.open && 'doors', g.launchT >= 0 && 'launch',
      g.away_.some((v) => v) && 'planet moved', g.planet.u.uWet.value && 'sea', g.planet.u.uHeat.value > 0.01 && 'heat', g.planet.sown.some((v) => v.r) && 'sown', g.cloud.mode !== 'hidden' && 'cloud',
      g.top.g.visible && 'landing place', g.gallery.gravityOn && 'gravity', g.crew.niece.g.visible && 'niece', L.AIR.uLamps.value !== 1 && 'lamps', g.lines.length && 'talk'].filter(Boolean).join(', ')`);
    check(!left, `starting again ${name}`, left || 'nothing left over');
  }
  await done();
}

/** Flying it yourself: across the world and down somewhere nobody's ever been. */
async function flight() {
  const { page, get, pass, done } = await open('flight', { viewport: { width: 640, height: 360 } }, '&manual&job=snags');
  // The ground you stand on is worked out twice, once to look at and once to walk on. They'd better agree.
  const apart = await page.evaluate(async () => {
    const L = window.slip42, g = L.game, P = g.planet, r = L.renderer, out = [], { mark } = await import('./src/sphere.js');
    const half = (v) => {
      const s = v >> 15 ? -1 : 1, e = (v >> 10) & 31, m = v & 1023;
      return e ? s * 2 ** (e - 15) * (1 + m / 1024) : s * m * 2 ** -24;
    };
    // The last time round, with a range pulled up, a sea pushed in across it, a plain, and a rock dropped on that.
    const spot = (x, y) => P.site.at(x, y), marks = [
      mark(0, spot(2.0e6, 1.0e6), spot(2.4e6, 1.2e6), 300e3, { end: false }), mark(0, spot(2.4e6, 1.2e6), spot(2.6e6, 0.9e6), 300e3),
      mark(1, spot(2.3e6, 1.13e6), spot(2.35e6, 1.2e6), 40e3, { to: -900 }), mark(2, spot(2.3e6, 1.08e6), spot(2.3e6, 1.08e6), 30e3, { to: 150 }),
      mark(3, spot(2.3e6, 1.1e6), spot(2.3e6, 1.1e6), 400), mark(0, spot(-4e6, 3e6), spot(-4e6, 3e6), 5e3), mark(2, spot(0, 60e3), spot(0, 60e3), 80e3, { to: 900 }),
    ];
    for (const style of [0, 1, 2, 1]) {
      P.setStyle(style);
      if (out.length > 53) P.remark(marks);
      for (const [x, y] of [[0, 0], [2.3e6, 1.1e6], [-4e6, 3e6]]) {
        const a = P.site.at(x, y), p = a.map((v) => v * (6371000 + P.height(a) + 2));
        for (let i = 0; i < 3; i++) P.look(p, [[1, 0, 0], [0, 1, 0], [0, 0, 1]], 99);
        const k = P.range[0], N = P.res, tiles = P.raw.width / N, px = new Uint16Array(4);
        for (let i = 0; i < 6; i++) {
          const u = Math.floor(N * (0.2 + i * 0.11)), v = Math.floor(N * (0.8 - i * 0.1));
          r.readRenderTargetPixels(P.raw, (k % tiles) * N + u, (Math.floor(k / tiles) % tiles) * N + v, 1, 1, px);
          const wide = P.halfOf(k), at = (dx, dy) => P.levels[k].a.at(((u + 0.5) / N * 2 - 1) * wide + dx, ((v + 0.5) / N * 2 - 1) * wide + dy), h = P.shape.height(at(0, 0));
          // How far one surface is from the other: straight up means nothing on a cliff.
          out.push(Math.abs(half(px[0]) + half(px[1]) - h) / Math.hypot(1, P.shape.height(at(2, 0)) / 2 - h / 2, P.shape.height(at(0, 2)) / 2 - h / 2));
        }
      }
    }
    P.remark([]);
    P.setStyle(g.shift.world.heights);
    g.fresh = true;
    return { most: Math.max(...out.slice(0, 54)), marked: Math.max(...out.slice(54)), n: out.length };
  });
  check(Math.max(apart.most, apart.marked) < 0.3, 'the ground you see is the ground you stand on', `${(apart.most * 100).toFixed(1)} cm apart at most, ${(apart.marked * 100).toFixed(1)} where it’s been shaped, over ${apart.n} places`);

  await pass(1, 'g.ascend()');
  await pass(4);
  check(/Take the controls/.test(await page.textContent('#prompt-text')), 'it drives itself to start with');
  await page.keyboard.down('KeyW');
  await pass(0.6, 'g.yaw = 1.2; g.pitch = 0.1');
  check((await get('g.driving')) === null, 'pushing forward takes the controls');
  await page.keyboard.down('ShiftLeft');
  // Keep the horizon ahead and see how long half a world takes.
  const trip = await get(`(() => {
    const from = g.car.p.slice(); let t = 0, top = 0;
    const angle = () => { const a = from, b = g.car.p, d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; return Math.acos(Math.max(-1, Math.min(1, d / Math.hypot(...a) / Math.hypot(...b)))); };
    while (angle() < 2.6 && t < 120) { g.pitch = g.car.alt < 1.2e6 ? 0.1 : -0.12; L.step(1 / 10); t += 0.1; top = Math.max(top, g.car.speed); }
    return { t, top, alt: g.car.alt };
  })()`);
  check(trip.t < 75, 'most of the way round the world in about a minute, by hand', `${trip.t.toFixed(0)} s, ${(trip.top / 1000).toFixed(0)} km/s at most, ${(trip.alt / 1000).toFixed(0)} km up`);
  check(/km up/.test(await page.textContent('#dial')) && /km\/s/.test(await page.textContent('#dial')), 'and it says how far and how fast', await page.textContent('#dial'));
  await page.keyboard.up('ShiftLeft');
  // Straight down.
  const fall = await get('(() => { let t = 0; g.pitch = -1.5; while (g.car.high > 30 && t < 90) { L.step(0.1); t += 0.1; } return { t, high: g.car.high, v: g.car.speed }; })()');
  check(fall.t < 45 && fall.v < 60, 'coming down slows it, without being told', `${fall.t.toFixed(0)} s, ${(fall.v * 3.6).toFixed(0)} km/h by the end`);
  await page.keyboard.up('KeyW');
  await get('L.draw()');

  // The sea's no place to get out, and dry land is.
  const pick = (ok) => `(() => { const P = g.planet; for (let i = 0; i < 4000; i++) { const d = P.site.at(Math.cos(i * 2.4) * (3e5 + i * 700), Math.sin(i * 2.4) * (3e5 + i * 700)), h = P.height(d) - P.sea; if (${ok}) { g.car.stop(); g.car.p = d.map((v) => v * (6371000 + Math.max(P.height(d), P.sea) + 6)); g.fresh = true; return h; } } return null; })()`;
  await get(pick('h < -200'));
  await pass(1);
  check((await page.textContent('#prompt-text')) === '', 'no getting out in the sea', await page.textContent('#prompt-text'));
  await get(pick('h > 60 && h < 900 && Math.abs(P.height(P.site.at(...P.site.to(d).map((v) => v + 4))) - P.height(d)) < 0.8'));
  await pass(1.5);
  check((await page.textContent('#prompt-text')) === 'Get out here', 'but on land you can', await page.textContent('#prompt-text'));
  await page.keyboard.press('KeyE');
  await pass(7);
  check((await get('g.phase')) === 'top' && !(await get('g.atSite')), 'and do');
  const feet = async () => Math.abs(await get('(() => { const p = g.frame.out(g.camera.position.clone().setY(g.y)), r = Math.hypot(...p); return r - 6371000 - g.planet.height(p.map((v) => v / r)); })()'));
  check((await feet()) < 0.05, 'feet on the ground', `${((await feet()) * 100).toFixed(1)} cm out`);
  await get('L.draw()');
  const from = await get('g.frame.out(g.camera.position)');
  await page.keyboard.down('KeyW');
  await page.keyboard.down('ShiftLeft');
  let walked = 0;
  for (let i = 0; i < 12 && walked < 60; i++) {
    await pass(3, `g.pitch = 0; g.yaw = ${i % 4 * 1.57}`);
    walked = Math.max(walked, await get(`Math.hypot(...g.frame.out(g.camera.position).map((v, i) => v - ${JSON.stringify(from)}[i]))`));
  }
  await page.keyboard.up('KeyW');
  await page.keyboard.up('ShiftLeft');
  await pass(0.6);
  check(walked > 12, 'you can walk about on it', `${walked.toFixed(0)} m`);
  check((await feet()) < 0.12, 'over whatever ground there is', `${((await feet()) * 100).toFixed(1)} cm out`);

  // And home again, to where the job is.
  await get('(() => { const p = g.frame.in(g.car.p); g.x = p.x + 2.6; g.z = p.z; g.yaw = Math.PI / 2; g.pitch = 0; g.stood = undefined; })()');
  await pass(0.4);
  check((await page.textContent('#prompt-text')) === 'Get in', 'the car waits', await page.textContent('#prompt-text'));
  await page.keyboard.press('KeyE');
  await pass(1.5);
  check((await page.textContent('#prompt-text')) === 'Take me to the landing', 'and knows where you’re meant to be', await page.textContent('#prompt-text'));
  await page.keyboard.press('KeyE');
  await pass(75);
  check((await get('g.phase')) === 'top' && (await get('g.atSite')), 'and takes you', await get('g.phase'));
  await done();
}

/** Pull the lever until everything unlikely has happened, and see that none of it's left lying about. */
async function odds() {
  const { page, get, pass, done } = await open('odds', { viewport: { width: 480, height: 270 } }, '&manual&job=gravity');
  await get('G.hush()');
  const state = () => get(`(() => { const crew = Object.entries(g.crew).map(([k, p]) => [k, ...p.g.position.toArray(), p.g.visible, p.turns, p.talk]), kids = (o) => o.children.map((c) => c.type + c.visible).join();
    return { hall: g.hall.children.length, scene: g.scene.children.length, yard: g.yard.scene.children.length, next: kids(g.yard.others[0].m.parent), arm: g.layers().length, lamps: L.AIR.uLamps.value, snowed: L.AIR.uSnowed.value, colours: g.lights.filter((s) => s.lamp).every((s) => s.l.color.equals(s.lamp.c)), crew }; })()`);
  /** Bring it to the moment that it happens. Shaders are made in their own time, whatever the clock says. */
  const until = async (stage, limit = 40) => {
    for (let i = 0; i < limit; i++) {
      if ((await get('g.odds.stage')) === stage) return true;
      await pass(0.25);
      await page.waitForTimeout(30);
    }
    return false;
  };
  await page.keyboard.down('KeyW');
  await get('G.go(sp.odds.x, sp.odds.z, 1.3)');
  await page.keyboard.up('KeyW');
  await pass(0.4);
  check((await get('G.face(sp.odds)')) === 'Pull the lever', 'there’s a lever, and nobody to ask', await get('G.face(sp.odds)'));
  const ids = await get('g.odds.deck.cards');
  await get('L.draw()');
  let seen = 0;
  for (const id of ids) {
    // From out by the rail, so that whatever it is gets drawn.
    await get(`(() => { const p = sp.odds, r = Math.hypot(p.x, p.z), k = 474.5 / r; g.x = p.x * k; g.z = p.z * k; g.yaw = Math.atan2(p.x, p.z); g.pitch = 0.1; g.odds.queue = ['${id}']; L.step(0.2); L.draw(); })()`);
    const before = await state();
    if (id === ids[0]) {
      await get('(() => { const p = sp.odds; (g.x = p.x * 0.9965, g.z = p.z * 0.9965); G.face(p); })()');
      await page.keyboard.press('KeyE');
      await pass(0.1);
    } else await get('g.odds.pull()');
    if ((await get('g.odds.stage')) !== 'wind') check(false, `${id}: it winds itself up`, await get('g.odds.stage'));
    if (!(await until('on'))) check(false, `${id}: and then it happens`, await get('g.odds.stage'));
    await get("g.x = sp.odds.x * 474.5 / Math.hypot(sp.odds.x, sp.odds.z), g.z = sp.odds.z * 474.5 / Math.hypot(sp.odds.x, sp.odds.z), g.yaw = Math.atan2(sp.odds.x, sp.odds.z)");
    await get('(L.step(9, 1 / 15), L.draw())');
    const during = await state();
    if (JSON.stringify(during) === JSON.stringify(before) && id !== 'film') check(false, `${id}: something’s happened`);
    await get('(() => { for (let t = 0; t < 45 && g.odds.stage !== "idle"; t += 0.2) L.step(0.2, 1 / 15); g.closeNote(); L.draw(); })()');
    const after = await state();
    const where = (s) => s.crew.map(([k, x, y, z, ...q]) => [k, Math.round(x * 2), Math.round(z * 2), q].join()), odd = ['hall', 'scene', 'yard', 'next', 'arm', 'lamps', 'snowed', 'colours'].filter((k) => after[k] !== before[k]).map((k) => `${k}: ${before[k]} → ${after[k]}`);
    where(after).forEach((p, i) => p !== where(before)[i] && odd.push(`${where(before)[i]} → ${p}`));
    check(!odd.length && (await get('g.odds.stage')) === 'idle', `${id}: and it’s put back`, odd.join('; ').slice(0, 400));
    if (await get('!!g.odds.ticket')) seen++;
  }
  check(seen === ids.length && ids.length >= 9, 'with a ticket every time', `${seen} of ${ids.length}`);
  // Going round again shouldn't leave the card any fuller than it was.
  const full = () => get('[L.renderer.info.memory.geometries, L.renderer.info.memory.textures]'), held = await full();
  for (const id of ['ducks', 'orange', 'umbrellas', 'duck']) {
    await get(`(g.odds.queue = ['${id}'], g.odds.pull())`);
    await until('on');
    await get('(() => { L.step(3, 0.1); L.draw(); for (let t = 0; t < 45 && g.odds.stage !== "idle"; t += 0.2) L.step(0.2, 0.1); L.draw(); })()');
  }
  const now = await full();
  check(now.every((v, i) => v <= held[i] + 1), 'and nothing kept', `${held} → ${now}`);
  await get('(() => { const p = sp.oddsticket, k = 0.9965; g.x = p.x * k; g.z = p.z * k; })()');
  check((await get('G.face(sp.oddsticket)')) === 'Take the ticket', 'which you can take', await get('G.face(sp.oddsticket)'));
  await page.keyboard.press('KeyE');
  await pass(0.1);
  check(!!(await page.textContent('#note-text')) && !(await get('g.odds.ticket')), 'and read', await page.textContent('#note-text'));
  const fitted = await get('g.shift.world.odd');
  check(fitted > 0 && (await get('g.shift.seen.has("odds")')), 'it’s fitted one to the world as well', String(fitted));

  // Stopping it halfway.
  const start = async (id) => {
    await get(`(() => { const p = sp.odds; g.x = p.x * 0.985; g.z = p.z * 0.985; g.odds.queue = ['${id}']; g.odds.pull(); })()`);
    await until('on');
    await pass(2);
  };
  const clean = () => get(`[g.odds.now && 'still going', g.odds.haste !== 1 && 'in a hurry', g.launchT < 0 && L.AIR.uLamps.value !== 1 && 'lamps', L.AIR.uSnowed.value && 'snow', !g.yard.others[0].m.visible && 'next door', g.yard.others[0].m.parent.children.length > 3 && 'more next door'].filter(Boolean).join(', ')`);
  await get("g.skipTo('gravity')");
  await start('umbrellas');
  await page.keyboard.press('KeyP');
  const at = await get('g.odds.t');
  await page.waitForTimeout(200);
  check((await get('g.odds.t')) === at && (await page.isVisible('#pause')), 'it stops when you do');
  await page.keyboard.press('KeyP');
  await get('(g.x = -300, g.z = 390, L.step(6))');
  check((await get('g.odds.stage')) === 'idle' && !(await clean()), 'if you walk off, it tidies up by itself', await clean());
  await get("g.skipTo('gravity')");
  await start('snow');
  await get("g.skipTo('snags')");
  await pass(0.3);
  check(!(await clean()), 'or if you’re suddenly somewhere else', await clean());
  await start('wool');
  await get('g.ascend()');
  await pass(8);
  check((await get('g.odds.stage')) === 'idle' && !(await clean()), 'or if you go off in the car', await clean());
  await get("g.skipTo('gravity')");
  check(await get('g.home && g.launchT < 0 && g.docked && g.hall.visible'), 'and skipping to a job brings you home');
  check((await get("g.shift.now.id + ' ' + [g.want.heat, g.want.sea, g.shift.world.sea, g.shift.snags.size].join(' ')")) === 'gravity 1 0.55 0.55 0', 'with everything before it done', await get("g.shift.now.id + ' ' + [g.want.heat, g.want.sea, g.shift.world.sea, g.shift.snags.size].join(' ')"));
  await get("g.skipTo('launch'); g.shift.world.name = 'Nearly'");
  await start('chord');
  await get('g.away()');
  await pass(6);
  check((await get('g.odds.stage')) === 'idle' && !(await clean()), 'and it doesn’t get in the way of a launch', await clean());
  await get("g.skipTo('gravity')");
  await start('moons');
  await page.keyboard.press('KeyP');
  await page.click('#restart');
  await pass(1);
  check(!(await clean()) && !(await get('g.odds.ticket')) && !(await get('g.shift.world.odd')), 'starting again starts it again too', await clean());

  // And down on the ground, one of each.
  await get(`(g.phase = 'shift', g.skipTo('snags'), g.shift.world.odd = 1, L.step(0.5), g.ascend())`);
  await get('(() => { for (let i = 0; i < 400 && g.phase !== "top"; i++) L.step(0.5, 0.1); L.step(1); })()');
  check((await get('g.phase')) === 'top' && (await get('g.top.odd?.kind')) === 1, 'the odd thing’s there when you land', await get('g.phase'));
  const kinds = await get('g.odds.kinds'), bad = [];
  for (let i = 1; i <= kinds; i++) {
    const r = await page.evaluate((k) => {
      const L = window.slip42, g = L.game;
      g.shift.world.odd = k;
      g.top.clear(g);
      g.top.build(g.shift.world);
      L.step(0.2);
      const o = g.top.odd, h = o.hands[0], near = Array.from({ length: 24 }, (_, i) => [h.x + Math.sin(i / 24 * Math.PI * 2) * (o.reach + 9), h.z + Math.cos(i / 24 * Math.PI * 2) * (o.reach + 9)]).find(([x, z]) => g.top.free(x, z));
      [g.x, g.z] = near;
      const from = window.guide.route(h.x, h.z, o.reach * 0.8);
      if (!from) return 'no way there';
      [g.x, g.z] = from.at(-1);
      L.step(0.4);
      window.guide.hush();
      const say = window.guide.face(h);
      L.draw();
      if (say !== o.say) return `“${say}”`;
      g.closeNote();
      const p = [g.x, g.z];
      g.use();
      L.step(3.5);
      L.draw();
      const note = document.getElementById('note-text').textContent, moved = Math.hypot(g.x - p[0], g.z - p[1]);
      const nan = [];
      o.g.traverse((m) => m.geometry?.attributes.position?.array.some((v) => v !== v) && nan.push(m.type));
      if (nan.length) return `holes in ${nan}`;
      return o.doors ? (moved > 30 && g.top.free(g.x, g.z) ? '' : `through the door, and ${moved.toFixed(0)} m on`) : note ? '' : 'nothing to say';
    }, i);
    if (r) bad.push(`${i}: ${r}`);
    // The boulders are fetched, so they turn up a moment after everything else. Drawing in software can hold the
    // page up for longer than that, so let it finish before starting to count.
    if (i === 1) {
      await get('L.renderer.getContext().finish()');
      const up = await page.waitForFunction(() => {
        let n = 0;
        window.slip42.game.top.odd.g.traverse((m) => (n += m.isInstancedMesh ? m.count : 0));
        return n > 10 && n;
      }, null, { polling: 200, timeout: 15000 }).then((v) => v.jsonValue(), () => 0);
      check(up, 'the boulders are up there', up);
    }
  }
  check(kinds >= 6 && !bad.length, 'there’s one of each, and you can walk up to it', bad.join('; ') || String(kinds));
  await done();

  // By link, to somebody who's never been here.
  const w = { seed: 4242, heights: 1, dye: 2, moon: 2, lift: 0.75, sea: 0.55, cloud: 0.56, name: 'Upper Fennerford', odd: 5, hand: [], sown: [{ dir: [0, 1, 0], shell: 1 }], beast: { size: 2, body: 1, legs: 1, neck: 2, head: 1, coat: 0, mark: 2 } };
  const there = await open('odds by link', { viewport: { width: 480, height: 270 } }, `&manual#w=${pack(w)}`);
  await there.page.click('#go');
  await there.pass(1.3);
  await there.get('L.step(60, 0.5)');
  check((await there.get('g.phase')) === 'top' && (await there.get('g.out.on')) && (await there.get('g.top.odd?.kind')) === 5, 'and it’s there in a link', await there.get('g.phase'));
  await there.done();
}

async function book() {
  const { page, get, pass, done } = await open('book', { viewport: { width: 640, height: 400 } }), c = 'g.companion', key = async () => {
    await page.keyboard.press('KeyG');
    await pass(1);
  };
  await toWork(page, pass, get, (id) => (id === '#stairs' ? page.keyboard.press('KeyX') : page.click(id))); // (the mouse is busy looking round)
  await pass(0.5);
  await key();
  check(!(await get(`${c}.up`)), 'there’s no book until you’ve clocked on');
  await get("g.skipTo('heights')");
  await pass(0.5);
  await key();
  check((await get(`${c}.up`)) && (await get(`${c}.g.visible`)) && (await get(`${c}.id`)) === 'companion', 'G opens it, and it introduces itself');
  const at = await get('[g.x, g.z]');
  await page.keyboard.down('KeyS');
  await pass(0.6);
  await page.keyboard.up('KeyS');
  check(Math.hypot(...(await get(`[g.x - ${at[0]}, g.z - ${at[1]}]`))) > 0.8, 'you can read and walk');
  await get('L.draw()');
  const lit = await get(`(() => { const d = ${c}.c.getContext('2d').getImageData(0, 0, 1024, 704).data; let n = 0; for (let i = 0; i < d.length; i += 4) n += d[i] > 120; return n; })()`);
  check(lit > 4000, 'there’s something on the glass', lit);
  await page.keyboard.press('KeyE');
  await pass(0.2);
  check((await get(`${c}.step`)) === 1 && (await page.textContent('#prompt-text')) === 'Go on', 'E goes on to the next bit');
  await page.mouse.wheel(0, -100);
  await pass(0.3);
  check((await get(`${c}.step`)) === 0, 'and the wheel goes back');
  await pass(40, '0');
  check((await get(`${c}.over`)) && (await page.textContent('#said')) === '', 'left alone, it gets to the end by itself');
  // It looks up whatever's in front of you.
  const look = async (id, u, v, yaw, pitch) => {
    await page.evaluate(async ([id, u, v, yaw, pitch]) => {
      const { out, place } = await import('./src/layout.js'), g = window.slip42.game, { th } = place(id);
      [g.x, g.z] = out(th, u, v);
      Object.assign(g, { yaw: th + yaw, pitch });
      g.companion.offer = null;
    }, [id, u, v, yaw, pitch]);
    await pass(0.2);
    return get(`${c}.subject()`);
  };
  check((await look('seas', 0, -6, Math.PI, 0)) === 'seas', 'it knows a department when it sees one');
  check((await look('gravity', 0, -5, 0, 0)) === 'world', 'and a world');
  check(/^Look up: /.test(await page.textContent('#prompt-text')), 'and offers', await page.textContent('#prompt-text'));
  await page.keyboard.press('KeyE');
  await pass(0.2);
  check((await get(`${c}.id`)) === 'world', 'and does');
  // Somebody talking comes first.
  await get("g.say([['dunnock', 'Put that down a minute.']])");
  await pass(0.5);
  const t = await get(`${c}.t`);
  await pass(1);
  check((await get(`${c}.t`)) === t && (await page.textContent('#who')) === 'Dunnock', 'it waits while somebody else is talking');
  await pass(3);
  check((await get(`${c}.t`)) > t && (await page.textContent('#who')) === 'The Companion', 'and picks up where it was');
  await key();
  check(!(await get(`${c}.up`)) && !(await get(`${c}.g.visible`)), 'G puts it away');
  await get("g.companion.stamped('heights')");
  await key();
  check((await get(`${c}.id`)) === 'reviews', 'after a job it’s got something to say about it', await get(`${c}.id`));
  // Every entry, right through, with its picture.
  const bad = await page.evaluate(async () => {
    const { ENTRIES } = await import('./src/entries.js'), b = window.slip42.game.companion, out = [];
    for (const id of Object.keys(ENTRIES)) {
      try {
        b.turn(id);
        b.warm = 1;
        for (b.step = 0; b.step < b.text.lines.length; b.step++) {
          b.began[b.step] = b.t;
          for (const dt of [0.01, 0.5, 3]) {
            b.t += dt;
            b.draw();
          }
        }
      } catch (e) {
        out.push(`${id}: ${e.message}`);
      }
    }
    b.turn('companion');
    return out;
  });
  check(!bad.length, 'every entry has a picture that draws', bad.join('; ').slice(0, 300));
  await get("g.hold('heights')");
  await pass(0.5);
  check(!(await get(`${c}.up`)), 'it goes away when your hands are full');
  await done();
}

/** Going back later on: four goes of the lever, and what's there each time. */
async function later() {
  const w = { seed: 480052, heights: 1, dye: 0, moon: 1, lift: 0.75, sea: 0.5, cloud: 0.42, name: 'Tamby', hand: [], odd: 4, beast: { size: 1, legs: 1, neck: 1, head: 1, coat: 0, mark: 3, hue: 0 }, sown: [] };
  const { page, get, pass, done } = await open('later', { viewport: { width: 480, height: 270 } }, `&manual#w=${pack(w)}`);
  await page.click('#go');
  await pass(1.3);
  await get('L.step(20, 0.5)');
  check((await get("g.phase + g.out.on + g.out.later.era")) === 'toptrue0', 'it starts on day one');
  await get('G.hush()');
  const T = 'g.out.later';
  await get('L.draw()');
  const wild = await get('g.top.things.length');
  check((await get(`(g.x = ${T}.handAt.x - 1.4, g.z = ${T}.handAt.z + 0.9, L.step(0.3), G.face(${T}.handAt))`)) === 'Pull for LATER', 'there’s a lever on the hill', await page.textContent('#prompt-text'));
  await page.keyboard.press('KeyE');
  await pass(0.1);
  check(await get(`${T}.busy`), 'which can be pulled');
  await page.keyboard.down('KeyW');
  const from = await get('[g.x, g.z]');
  let most = 0, years = [];
  for (let i = 0; i < 12; i++) {
    const was = await get('g.out.sky.t');
    await get('L.step(0.5, 0.1)');
    most = Math.max(most, Math.abs((((await get('g.out.sky.t')) - was + 1.5) % 1) - 0.5));
    years.push(Number((await page.textContent('#dial')).replace(/\D/g, '')));
    if (i === 5) check(Math.hypot(...(await get(`[g.x - ${from[0]}, g.z - ${from[1]}]`))) < 0.05, 'you stay put while it goes by');
  }
  await page.keyboard.up('KeyW');
  check(years.every((y, i) => !i || y >= years[i - 1]) && years.at(-1) > 5000, 'and the years go up', `${years[0]} … ${years.at(-1)}`);
  check(most < 0.25, 'without the days flashing past', most.toFixed(3));
  const met = new Set(), names = [];
  for (let n = 1; n <= 4; n++) {
    if (n > 1) {
      await page.keyboard.press('KeyL');
      await pass(0.1);
    }
    await get('L.step(11, 0.1)');
    const it = await get(`({ era: ${T}.era, busy: ${T}.busy, up: ${T}.now.filter((p) => p.g?.visible).length, all: ${T}.now.length, left: ${T}.pieces.filter((p) => p.g && !${T}.now.includes(p)).length, folk: ${T}.folk.list.length, stand: g.top.free(g.x, g.z) })`);
    await get('L.step(3, 0.1)');
    check(it.era === n && !it.busy && it.up === it.all && it.all > 8 && it.folk >= 5 && it.stand, `age ${n}: it’s all there, and there’s room to stand`, JSON.stringify(it));
    // Nothing in the water, on top of the car, or inside anything else.
    const bad = await get(`(() => { const l = ${T}, P = l.now.filter((p) => p.solid.length && (p.x || p.z) && p.r > 0.5), out = []; for (const p of P) { if (l.y(p.x, p.z) < -0.75 && Math.hypot(p.x - 21, p.z + 13) < 16) out.push(p.id + ' in the water'); if (!p.id.startsWith('stone') && Math.hypot(p.x - 7, p.z - 33) < p.r + 2) out.push(p.id + ' on the car'); for (const q of P) if (p !== q && p.id < q.id && Math.hypot(p.x - q.x, p.z - q.z) < (p.r + q.r) * 0.75) out.push(p.id + ' in ' + q.id); } return out; })()`);
    check(!bad.length, `age ${n}: and none of it’s in the way of the rest`, bad.join(', '));
    // Everybody can be walked up to, and has something to say.
    await get('G.hush()');
    const mute = await get(`(() => { const out = []; for (const b of [...g.herds.herds.get('folk').list]) {
      const long = g.herds.p.H * b.size; let ok = false;
      for (let a = 0; a < 16 && !ok; a++) for (const d of [1.2, 1.7, 2.3]) {
        const x = b.x + Math.sin(a * 0.3927) * (long * 0.6 + d), z = b.z + Math.cos(a * 0.3927) * (long * 0.6 + d);
        if (!g.top.free(x, z)) continue;
        g.x = x; g.z = z; L.step(0.4, 0.1);
        const p = g.herds.spot(b, g.herds.p.top * 0.85, L.camera.position.clone());
        if (/^Talk to: /.test(G.face(p)) && g.met_2.b === b) { ok = true; break; }
      }
      if (!ok) { out.push(b.folk.name + ' can’t be reached'); continue; }
      g.use(); L.step(0.3, 0.1);
      const said = document.getElementById('caption').textContent; let heard = said;
      for (let t = 0; t < 40 && (g.line || g.lines.length); t += 0.2) { L.step(0.2, 0.1); heard += document.getElementById('caption').textContent; }
      if (!heard.includes(b.folk.name)) out.push(b.folk.name + ' says nothing: ' + said.slice(0, 60));
    } return out; })()`);
    check(!mute.length, `age ${n}: everybody can be spoken to`, mute.join('; '));
    names.push(...(await get(`${T}.folk.list.map((q) => q.name)`)));
    await get('L.draw()');
    met.add(await get("document.getElementById('dial').textContent"));
  }
  check(new Set(names).size > 18, 'and there’s somebody new each time', `${new Set(names).size} people`);
  // That's all the later there is.
  await page.keyboard.press('KeyL');
  await pass(0.2);
  check((await get(`${T}.era`)) === 4 && !(await get(`${T}.busy`)) && /later there is/i.test(await page.textContent('#note-text')), 'and then there isn’t any more', await page.textContent('#note-text'));
  await page.keyboard.press('KeyE');
  await pass(0.2);
  // The Companion's kept up.
  const looks = await get(`(() => { const l = ${T}, c = g.companion, out = {}; const see = (k, x, z, p) => { g.x = x; g.z = z; L.step(0.3, 0.1); G.face(p); out[k] = c.subject(); };
    const at = (q, d) => { for (let a = 0; a < 24; a++) { const x = q.x + Math.sin(a * 0.2618) * d, z = q.z + Math.cos(a * 0.2618) * d; if (g.top.free(x, z)) return [x, z]; } return [0, 0]; };
    const V = (p, up) => ({ x: p.x, y: l.y(p.x, p.z) + up, z: p.z }), st = l.pieces.find((p) => p.id === 'stone3');
    see('lever', l.handAt.x - 1.5, l.handAt.z + 1, l.handAt); see('stone', ...at(st, 3), V(st, 1)); see('museum', l.museum.x - 14, l.museum.z - 6, V(l.museum, 3)); return out; })()`);
  check(looks.lever === 'aftercare' && looks.stone === 'stones' && ['museum_you', 'roofs', 'folk'].includes(looks.museum), 'the Companion knows what they are', JSON.stringify(looks));
  // The form.
  const at = await get(`(() => { const l = ${T}, d = l.at(l.desk, 0, 0, 2.0), p = l.at(l.desk, 0, 1.0, 0); g.x = d.x; g.z = d.z; L.step(0.4, 0.1); return G.face(p); })()`);
  check(at === 'Sign the form', 'there’s a form', at);
  await page.keyboard.press('KeyE');
  await get('G.hush()');
  await pass(2);
  check(await page.isVisible('#ending'), 'which they’ve filled in');
  const cert = await page.textContent('#cert');
  check(/10,706 years/.test(cert) && /Door, draughts/.test(cert) && /all of whom/.test(cert) && !/undefined|NaN/.test(cert), 'about this world', cert.replace(/\s+/g, ' ').slice(0, 200));
  await page.click('#visit');
  await pass(0.5);
  check(!(await page.isVisible('#ending')) && (await get('g.phase')) === 'top', 'and you can stay for the party');
  // And away.
  await page.keyboard.press('KeyP');
  await page.click('#restart');
  await pass(1.5);
  await get('L.draw()');
  check((await get('g.phase')) === 'title' && !(await get('g.out.on')) && !(await get(`${T}.on`)) && (await get('g.planet.u.uFolk.value.x')) === 0 && !(await get('g.herds.town')), 'going back to the yard puts it all away');
  check((await get('L.AIR.uLamps.value')) === 1, 'and leaves the lamps on', String(await get('L.AIR.uLamps.value')));
  // Round again: as young as it was, and no fuller.
  await page.evaluate((code) => (location.hash = `w=${code}`), pack(w));
  await page.waitForTimeout(200);
  await page.click('#go');
  await pass(1.3);
  await get('L.step(20, 0.5)');
  await get('L.draw()');
  check((await get(`${T}.era`)) === 0 && (await get('g.top.things.length')) === wild, 'and it’s day one again', `${wild} → ${await get('g.top.things.length')}`);
  // What's really on the card: buffers and all, and not only what three.js says there is.
  await page.evaluate(() => {
    const gl = window.slip42.renderer.getContext();
    window.held = {};
    for (const what of ['Texture', 'Buffer', 'VertexArray', 'Framebuffer']) {
      const make = gl[`create${what}`].bind(gl), drop = gl[`delete${what}`].bind(gl);
      window.held[what] = 0;
      gl[`create${what}`] = () => (window.held[what]++, make());
      gl[`delete${what}`] = (o) => (o && window.held[what]--, drop(o));
    }
  });
  const full = () => page.evaluate(() => ({ ...window.held }));
  // Every age, twice over, without the front page getting anything ready in between.
  const round = async () => {
    await get('(g.out.end(), g.reset(slip42.game.shift.world), g.out.begin(g.shift.world), g.fade = 1, L.step(1.5))');
    for (let n = 1; n <= 4; n++) await get(`(${T}.pull(), L.step(11, 0.1), L.draw())`);
    return full();
  };
  // (The scans and the staff's clothes are sent to the card in the background, and would be counted if they turned up halfway.)
  await page.evaluate(async () => (await import('./src/scans.js')).scansIn());
  await page.waitForFunction(() => Object.values(slip42.game.crew).every((p) => p.meshes?.length && p.meshes.every((m) => [m.material.map, m.material.normalMap].every((t) => !t || t.userData.sent))), null, { timeout: 60000 });
  await round();
  const held = await round();
  check((await get(`${T}.era`)) === 4, 'and four goes gets you there again');
  const now = await round();
  check(Object.keys(now).every((k) => now[k] <= held[k]), 'with nothing kept', `${JSON.stringify(held)} → ${JSON.stringify(now)}`);
  await done();
}

async function phone() {
  const { page, get, pass, done } = await open('phone', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await get('L.draw()');
  const box = async (sel) => page.locator(sel).boundingBox();
  const inside = (b, w, h) => b && b.x >= 0 && b.y >= 0 && b.x + b.width <= w + 0.5 && b.y + b.height <= h + 0.5;
  check(inside(await box('#begin'), 390, 844), 'phone: the title fits');
  await toWork(page, pass, get, (id) => page.tap(id));
  await pass(0.5);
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
  await page.tap('#book');
  await pass(1.5);
  const covers = await get('g.companion.up');
  check(covers && inside(await box('#book'), 390, 844) && (await box('#book')).height >= 44, 'phone: there’s a button for the book');
  await page.tap('#book');
  await pass(1);
  check(!(await get('g.companion.up')), 'phone: which puts it away again');
  await page.tap('#next');
  // However long it takes to slide in, on however busy a machine.
  await page.waitForFunction(() => {
    const c = document.getElementById('card');
    return c.classList.contains('on') && !c.getAnimations().length && new DOMMatrix(getComputedStyle(c).transform).e < 1;
  });
  check(inside(await box('#card'), 402, 844), 'phone: the job card fits', JSON.stringify(await box('#card')));
  await page.tap('#next');
  await page.setViewportSize({ width: 844, height: 390 });
  await page.tap('#menu');
  check(inside(await box('#pause'), 844, 390), 'phone: the pause sheet fits sideways', JSON.stringify(await box('#pause')));
  await page.tap('#resume');
  await done();

  // Out on a finished one, held upright: nothing on top of anything else.
  const w = { seed: 480052, heights: 1, dye: 0, moon: 1, lift: 0.75, sea: 0.5, cloud: 0.42, name: 'Upper Fennerford', hand: [], odd: 0, beast: { size: 1, legs: 1, neck: 1, head: 1, coat: 0, mark: 3, hue: 0 }, sown: [] };
  const out = await open('phone, outside', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, `&manual#w=${pack(w)}`);
  await out.page.tap('#go');
  await out.pass(1.3);
  await out.get('L.step(20, 0.5)');
  await out.get("(g.lines = [], g.line = null, g.ui.caption('Somebody', 'We’ve got quite a lot to say about this, and we’d like you to be able to read every single word of it.'))");
  const over = await out.page.evaluate(() => {
    const at = (id) => document.getElementById(id).getBoundingClientRect(), ids = ['next', 'sun', 'later', 'menu', 'book', 'caption'], bad = [];
    for (const a of ids) for (const b of ids) if (a < b) {
      const p = at(a), q = at(b);
      if (p.width && q.width && p.left < q.right && q.left < p.right && p.top < q.bottom && q.top < p.bottom) bad.push(`${a} and ${b}`);
    }
    return bad;
  });
  check(!over.length, 'phone: outside, there’s room for everything', over.join(', '));
  await out.page.tap('#later');
  await out.pass(0.3);
  check(await out.get('g.out.later.busy'), 'phone: and a button for later');
  await out.done();
}

/** The colours past the edges of a phone's screen: they turn up, and nothing ever waits for the graphics chip to get them. */
async function edges() {
  for (const [name, options] of [['a phone', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }], ['a desk', { viewport: { width: 640, height: 400 } }]]) {
    const { page, done } = await open(`edges on ${name}`, options);
    const r = await page.evaluate(async (touch) => {
      const L = window.slip42, flat = CanvasRenderingContext2D.prototype, gl = WebGL2RenderingContext.prototype, { getImageData } = flat, { readPixels } = gl, n = { waits: 0, asks: 0 };
      flat.getImageData = function (...a) { n.waits += this.canvas.classList.contains('bleed'); return getImageData.apply(this, a); };
      gl.readPixels = function (...a) { n[typeof a[6] === 'number' ? 'asks' : 'waits']++; return readPixels.apply(this, a); };
      const past = () => document.documentElement.style.background.includes('gradient');
      for (let i = 0; i < 26 || (touch && !past() && i < 200); i++) { L.draw(); await new Promise((ok) => setTimeout(ok, 20)); }
      Object.assign(flat, { getImageData }); Object.assign(gl, { readPixels });
      const c = document.querySelector('.bleed-top');
      return { ...n, page: past(), strip: c && getImageData.call(c.getContext('2d'), 8, 0, 1, 1).data[3] };
    }, options.hasTouch);
    check(r.waits === 0, `edges on ${name}: nothing waits for the picture`, r.waits);
    if (options.hasTouch) check(r.asks > 0 && r.strip === 255 && r.page, 'edges on a phone: and they’re coloured in', JSON.stringify(r));
    else check(!r.asks, 'edges on a desk: there’s nothing past them, so nobody asks', r.asks);
    await done();
  }
}

/** One dot that isn't a number, and the bloom spreads it about. It takes smoothed edges on a real
 *  graphics chip to find some of them: drawn in software they never turn up, so without a chip this says so and stops. */
async function numbers() {
  const { get, done } = await open('numbers', { viewport: { width: 390, height: 844 } }, '&manual', 'medium', chip);
  const by = await get("(() => { const gl = L.renderer.getContext(); return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER); })()");
  if (/swiftshader|llvmpipe|software/i.test(by)) return console.log(`SKIP  numbers: there’s no graphics chip here  (${by})`);
  const bad = await get(`(() => { L.draw(); const r = L.renderer, P = L.picture, gl = r.getContext(), W = P.W, H = P.H, t = r.properties.get(P.hdr).__webglFramebuffer, a = new Float32Array(W * H * 4);
    r.setRenderTarget(P.hdr); gl.bindFramebuffer(gl.FRAMEBUFFER, t); gl.readPixels(0, 0, W, H, gl.RGBA, gl.FLOAT, a); r.setRenderTarget(null);
    return gl.getError() ? 'could not read it' : a.reduce((n, v) => n + !Number.isFinite(v), 0); })()`);
  check(bad === 0, 'numbers: every dot of the picture is one', bad);
  await done();
}

try {
  const all = { down, shift, reachable, restarts, odds, later, flight, book, phone, edges, numbers }, only = process.env.ONLY?.split(',') ?? Object.keys(all);
  // Drawn in software, a page takes about 40 seconds of processor time just to load, so only a few parts run at once.
  const left = [...only], next = async () => {
    for (let k; (k = left.shift()); ) await all[k]().catch((e) => check(false, `${k}: a test fell over`, e.stack?.slice(0, 600)));
  };
  await Promise.all([next(), next(), next(), next()]);
} finally {
  await Promise.all([...browsers].map((b) => b.close()));
  server.close();
}
console.log(failed ? `\n${failed} failed` : '\nAll passed');
process.exitCode = failed ? 1 : 0;
