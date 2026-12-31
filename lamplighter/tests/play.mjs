// Plays the real page in headless Chromium with real input: node tests/play.mjs
// The clock is stepped by hand, so a slow software renderer can't change the result.
import { chromium } from 'playwright-core';
import { serve } from '../tools/serve.mjs';
import { LAMPS, PIER } from '../src/world.js';

const { server, url } = await serve();
// Each page gets a browser of its own: pages in one browser share its graphics process, and drawn in software they'd queue behind each other.
const launch = () => chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
let failed = 0;
const check = (ok, label, extra = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${extra !== '' ? `  (${extra})` : ''}`);
  if (!ok) failed++;
};

async function open(name, options, query = '&manual', { before, expected = /^$/ } = {}) {
  const browser = await launch(), page = await (await browser.newContext(options)).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !expected.test(m.text()) && errors.push(m.text()));
  await before?.(page);
  await page.goto(`${url}?quality=low${query}`);
  await page.waitForFunction(() => window.lamplighter && !document.body.classList.contains('loading'), null, { timeout: 30000 });
  const get = (js) => page.evaluate(`(() => { const L = lamplighter, g = L.game; return ${js}; })()`);
  // Let some seconds pass, with whatever keys and fingers are down, and draw where that leads.
  const pass = (seconds, js = '') => page.evaluate(`(() => { const L = lamplighter, g = L.game; ${js}; L.step(${seconds}); L.draw(); })()`);
  const done = async () => {
    check(!errors.length, `${name}: no errors`, errors.join(' | '));
    check((await get('L.error()')) === 0, `${name}: no WebGL errors`);
    await browser.close();
  };
  return { page, get, pass, done };
}

async function desktop() {
  const { page, get, pass, done } = await open('desktop', { viewport: { width: 640, height: 360 } });
  await pass(4);
  const [r, g, b] = await page.evaluate(() => {
    lamplighter.draw();
    const c = new OffscreenCanvas(1, 1).getContext('2d'), game = document.getElementById('game');
    c.drawImage(game, 0, 0, game.width, game.height / 2, 0, 0, 1, 1);
    return [...c.getImageData(0, 0, 1, 1).data];
  });
  check(r > 110 && g < 60 && b < 60, 'desktop: the title picture is red', `${r},${g},${b}`);

  await page.click('#begin');
  check((await get('g.phase')) === 'dive', 'desktop: Walk starts the dive');
  await pass(8);
  check((await get('g.phase')) === 'walk', 'desktop: and ends behind the eyes');
  const s0 = await get('g.s');
  await page.keyboard.down('KeyW');
  await pass(2);
  await page.keyboard.up('KeyW');
  const s1 = await get('g.s');
  check(s1 > s0 + 1.5, 'desktop: W walks forward', `${(s1 - s0).toFixed(1)} m`);
  await pass(1);
  const s2 = await get('g.s');
  await pass(1);
  check(Math.abs((await get('g.s')) - s2) < 0.05, 'desktop: and letting go stops');
  const yaw = await get('g.yaw');
  check(await get('L.input.locked'), 'desktop: the mouse belongs to the game');
  // A locked mouse in headless Chromium jumps back after every move, so its moves are made here.
  await page.evaluate(() => {
    for (let i = 0; i < 6; i++) document.getElementById('game').dispatchEvent(new MouseEvent('mousemove', { bubbles: true, movementX: 20 }));
  });
  await pass(0.5);
  check(Math.abs((await get('g.yaw')) - yaw) > 0.05, 'desktop: the mouse looks around');
  await page.keyboard.down('Space');
  await pass(1.5);
  check((await get('g.raise')) > 0.5, 'desktop: Space raises the lantern');
  await page.keyboard.up('Space');
  await page.keyboard.press('KeyF');
  await pass(4);
  check((await get('g.out')) && (await get('g.dark')) > 0.9, 'desktop: F puts the lantern out');
  await page.mouse.click(300, 200, { button: 'right' });
  await pass(4);
  check(!(await get('g.out')) && (await get('g.flame')) > 0.9, 'desktop: a right click lights it again');
  await page.keyboard.press('KeyP');
  check(await page.isVisible('#pause'), 'desktop: P pauses');
  await page.click('#mute');
  check((await page.textContent('#mute')) === 'Sound off', 'desktop: sound can be turned off');
  await page.click('#resume');
  check(!(await page.isVisible('#pause')), 'desktop: and walks on');
  await done();
}

async function ending() {
  const { page, get, pass, done } = await open('ending', { viewport: { width: 640, height: 360 } });
  await page.click('#begin');
  await pass(8);
  await pass(3, `g.skipTo(${LAMPS[1].s - 2})`);
  check((await get('g.lamps[1].on')) === true, 'ending: lamps light');
  await pass(24, `g.skipTo(${PIER.end - 2.8}); g.count = 7; g.curios.seen.add('cat')`);
  check((await get('g.phase')) === 'outro', 'ending: the end comes');
  check((await get('g.closing')) && await page.isVisible('#again'), 'ending: and offers another walk');
  check(/1 of 28/.test(await page.textContent('#ending .count')), 'ending: and says what you noticed');
  await page.waitForFunction(() => !document.pointerLockElement, null, { timeout: 3000 }).then(() => true, () => false)
    .then((free) => check(free, 'ending: the mouse is let go'));
  await page.waitForFunction(() => !document.getElementById('ending').classList.contains('faint'));
  await page.click('#again');
  check((await get('g.phase')) === 'title', 'ending: which goes back to the picture');
  await page.waitForFunction(() => Number(getComputedStyle(document.getElementById('title')).opacity) > 0.9);
  await page.click('#begin');
  check((await get('g.phase')) === 'dive', 'ending: ready to start again');
  await done();
}

async function phone() {
  const { page, get, pass, done } = await open('phone', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  const fits = await page.evaluate(() => {
    const h = document.querySelector('#title h1').getBoundingClientRect(), b = document.querySelector('#begin').getBoundingClientRect();
    return h.left >= 0 && h.right <= innerWidth && b.bottom <= innerHeight && document.documentElement.scrollWidth <= innerWidth;
  });
  check(fits, 'phone: the title fits');
  await page.touchscreen.tap(195, 300);
  check((await get('g.phase')) === 'dive', 'phone: a tap anywhere starts');
  await pass(8);
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, ...points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([id, x, y]) => ({ id, x, y })) });
  const s0 = await get('g.s'), y0 = await get('g.yaw');
  await touch('touchStart', [1, 80, 600]);
  await touch('touchMove', [1, 80, 540]);
  await pass(2);
  await touch('touchEnd');
  const walked = (await get('g.s')) - s0;
  check(walked > 1.2, 'phone: dragging on the left walks', `${walked.toFixed(1)} m`);
  await touch('touchStart', [2, 300, 250]);
  await touch('touchMove', [2, 240, 250]);
  await pass(0.5);
  await touch('touchEnd');
  check(Math.abs((await get('g.yaw')) - y0) > 0.1, 'phone: dragging on the right looks');
  await pass(1);
  const at = await get('L.input.lantern && [L.input.lantern[0] * innerWidth, L.input.lantern[1] * innerHeight]');
  check(at && at[0] > 0 && at[0] < 390 && at[1] > 0 && at[1] < 844, 'phone: the lantern is on screen', at?.map(Math.round));
  await touch('touchStart', [3, ...at]);
  await pass(1.5);
  check((await get('g.raise')) > 0.5, 'phone: holding it raises it');
  await page.waitForTimeout(400); // a tap and a hold are told apart by the real clock, not by the game's
  await touch('touchEnd');
  check(!(await get('g.out')), 'phone: without putting it out');
  await pass(1.5);
  await page.touchscreen.tap(...(await get('[L.input.lantern[0] * innerWidth, L.input.lantern[1] * innerHeight]')));
  await pass(3);
  check(await get('g.out'), 'phone: a tap puts it out');
  await page.touchscreen.tap(...(await get('[L.input.lantern[0] * innerWidth, L.input.lantern[1] * innerHeight]')));
  await pass(3);
  // The lantern hangs where a thumb comes down to look around, which mustn't lift it or put it out.
  const [x, y] = await get('[L.input.lantern[0] * innerWidth, L.input.lantern[1] * innerHeight]'), y1 = await get('g.yaw');
  await touch('touchStart', [4, x, y]);
  let most = 0;
  for (let i = 1; i <= 8; i++) {
    await touch('touchMove', [4, x - i * 12, y]);
    await pass(0.1);
    most = Math.max(most, await get('g.raise'));
  }
  await touch('touchEnd');
  check(Math.abs((await get('g.yaw')) - y1) > 0.2 && most < 0.05 && !(await get('g.out')), 'phone: looking around from the lantern leaves it alone', most.toFixed(2));
  // Fingers that leave without a word: the page hears of the next touch only.
  await page.evaluate(() => { lamplighter.input.stick = { id: 77, x0: 80, y0: 600, x: 80, y: 500 }; });
  await page.touchscreen.tap(300, 200);
  check((await get('L.input.stick')) === null, 'phone: nobody walks on without a finger');
  await page.tap('#menu');
  check(await page.isVisible('#pause'), 'phone: the pause button works');
  await done();
}

/** One frame of everything that is drawn in its own way. */
async function sights() {
  const { page, get, pass, done } = await open('sights', { viewport: { width: 400, height: 225 } });
  // The colour of the sky, as an average over the top of the picture.
  const sky = () => page.evaluate(() => {
    lamplighter.draw();
    const c = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true }), game = document.getElementById('game');
    c.imageSmoothingQuality = 'high';
    c.drawImage(game, 0, 0, game.width, game.height * 0.3, 0, 0, 1, 1);
    return [...c.getImageData(0, 0, 1, 1).data].slice(0, 3);
  });
  const inset = 'g.frame(16 / 9).inset?.kind';
  await page.click('#begin');
  await pass(1, 'g.skipTo(101)');
  check((await get(inset)) === 'paint', 'sights: the painter is painting');
  await pass(3, 'g.skipTo(177)');
  check((await get(inset)) === 'mirror', 'sights: the mirror has something in it');
  await pass(1, 'g.skipTo(238); g.raise = 1');
  await pass(4, 'g.skipTo(312)');
  const white = await sky();
  check(Math.max(...white) - Math.min(...white) < 24 && white[0] > 50, 'sights: it is white on the other side of the door', white);
  await pass(6, 'g.skipTo(448)');
  check((await get(inset)) === 'water', 'sights: the water reflects');
  const red = await sky();
  check(red[0] > 60 && red[1] < 40, 'sights: and it is red again', red);
  await pass(9, 'g.skipTo(505)');
  check((await get('g.curios.under')) === 1 && (await get('g.curios.whale.u')) > 0, 'sights: something passes over, under water');
  await pass(3, 'g.skipTo(585)');
  await pass(2, 'g.skipTo(770)');
  await pass(2, 'g.skipTo(1000)');
  await done();
}

/** The same bridge with the lantern out, to where that leads. */
async function dark() {
  const { page, get, pass, done } = await open('dark', { viewport: { width: 400, height: 225 } });
  const colour = (from, to) => page.evaluate(([from, to]) => {
    lamplighter.draw();
    const c = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true }), game = document.getElementById('game');
    c.imageSmoothingQuality = 'high';
    c.drawImage(game, 0, game.height * from, game.width, game.height * (to - from), 0, 0, 1, 1);
    return [...c.getImageData(0, 0, 1, 1).data].slice(0, 3);
  }, [from, to]);
  await page.click('#begin');
  await pass(4, 'g.skipTo(101); g.douse()');
  const sky = await colour(0, 0.3);
  check(Math.max(...sky) < 90 && sky[0] <= sky[2] + 4, 'dark: there is no red left in the sky', sky);
  await pass(4, 'g.skipTo(206)');
  check((await get('g.frame(16 / 9).objects.house?.length')) === 1, 'dark: the house is there');
  await pass(4, 'g.skipTo(318)');
  check((await get('g.frame(16 / 9).objects.frame?.length')) > 20, 'dark: and the other doors');
  await pass(5, 'g.skipTo(505)');
  check((await get('g.frame(16 / 9).objects.bones?.length')) === 1, 'dark: and the bones');
  await pass(5, 'g.skipTo(640)');
  check((await get('g.frame(16 / 9).objects.watcher.length')) > 40, 'dark: and the singers');
  await pass(2, 'g.skipTo(1000)');
  await pass(5, `g.skipTo(${PIER.end - 2.8}); g.count = 7`);
  check((await get('g.phase')) === 'cross', 'dark: with the lantern out, you walk on');
  await pass(9);
  const eye = await colour(0.1, 0.5);
  check(eye[2] > eye[0] + 12, 'dark: into something blue', eye);
  await pass(28);
  check((await get('g.phase')) === 'outro' && (await get('g.away')) && !(await get('g.out')), 'dark: and the lantern stays behind, burning');
  await pass(4);
  check((await page.textContent('#last')) === 'You left it burning.' && await page.isVisible('#again'), 'dark: which is the other ending');
  check((await get('JSON.parse(localStorage.getItem("lamplighter.walk"))?.length')) > 300, 'dark: the way you went is kept for next time');
  await done();
}

/** Listens to the walk through an offline audio context: noise with a top end sounds like static. */
async function sound() {
  const { page, done } = await open('sound', { viewport: { width: 320, height: 180 } });
  const heard = await page.evaluate(async () => {
    const seconds = 14, rate = 48000, ctx = new OfflineAudioContext(2, rate * seconds, rate), resume = ctx.resume.bind(ctx);
    ctx.resume = async () => {}; // the game would resume it too
    window.AudioContext = function () { return ctx; };
    const L = lamplighter, g = L.game;
    g.sound.unlock();
    g.begin();
    for (let t = 0; t < seconds - 0.1; t += 1 / 30) ctx.suspend(t).then(() => { L.step(1 / 30); resume(); });
    const walk = await ctx.startRendering();
    // How loud the last six seconds, standing still, are above some frequency (or altogether).
    const level = async (above) => {
      const c = new OfflineAudioContext(1, rate * 6, rate), s = c.createBufferSource();
      s.buffer = walk;
      let node = s;
      for (let i = 0; above && i < 3; i++) {
        const f = c.createBiquadFilter();
        f.type = 'highpass';
        f.frequency.value = above;
        node = node.connect(f);
      }
      node.connect(c.destination);
      s.start(0, 8);
      // Cutting in halfway through a wave clicks, so the first half second doesn't count.
      const d = (await c.startRendering()).getChannelData(0).subarray(rate / 2);
      return 10 * Math.log10(d.reduce((sum, v) => sum + v * v, 0) / d.length + 1e-12);
    };
    const peak = Math.max(...[0, 1].map((ch) => walk.getChannelData(ch).reduce((m, v) => Math.max(m, Math.abs(v)), 0)));
    return { all: await level(0), hiss: await level(2000), peak };
  });
  check(heard.all > -35, 'sound: the bridge can be heard', `${heard.all.toFixed(0)} dB`);
  check(heard.hiss < heard.all - 45, 'sound: without static', `${heard.hiss.toFixed(0)} dB above 2 kHz`);
  check(heard.peak < 1, 'sound: or clipping', heard.peak.toFixed(2));
  await done();
}

/** Things that go wrong on real phones. */
async function trouble() {
  let refused = 0;
  const { page, get, pass, done } = await open('trouble', { viewport: { width: 390, height: 700 } }, '&manual&s=60', {
    expected: /Failed to load resource/,
    async before(page) {
      // The hand gets a pixel here and there that is no number, whenever this test asks for it.
      await page.route('**/src/shaders.js', async (route) => {
        const response = await route.fetch(), was = await response.text(), end = 'oC = vec4(uHeld > .5 ? c : inFog(c, vP), 1.);';
        check(was.split(end).length === 2, 'trouble: the hand can be spoiled');
        const nan = 'uintBitsToFloat(gl_FragCoord.x > 260. ? 0x7fc00000u : 0x7f800000u)';
        await route.fulfill({ response, body: was.replace(end, `${end}\n  if (uHeld > .5 && uPulse.w > 900. && mod(floor(gl_FragCoord.x) + floor(gl_FragCoord.y) * 3., 41.) < 1.) oC = vec4(vec3(${nan}), 1.);`) });
      });
      // The connection drops twice, one picture never comes, and the browser can't unpack anything.
      await page.route('**/models/people.bin', (route) => (refused++ < 2 ? route.abort() : route.continue()));
      await page.route('**/models/skin.webp*', (route) => route.abort());
      await page.addInitScript(() => { delete window.DecompressionStream; });
    },
  });
  check(refused === 3, 'trouble: a download that breaks off is tried again');
  await pass(1);
  const spoiled = await page.evaluate(() => {
    const L = lamplighter, gl = document.getElementById('game').getContext('webgl2'), [w, h] = L.renderer.size;
    const picture = (r) => {
      L.game.pulse = { p: [0, 0, 0], r, k: 0 };
      L.draw();
      const out = new Uint8Array(w * h * 4);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, out);
      return out;
    };
    const a = picture(0), b = picture(999);
    let few = 0, bright = 0;
    for (let i = 0; i < a.length; i += 4) {
      const d = Math.max(...[0, 1, 2].map((c) => Math.abs(a[i + c] - b[i + c])));
      if (d > 12) few++;
      if (Math.min(b[i], b[i + 1], b[i + 2]) - Math.min(a[i], a[i + 1], a[i + 2]) > 40) bright++;
    }
    L.game.pulse = { p: [0, 0, 0], r: 0, k: 0 };
    return { few, bright, all: w * h };
  });
  check(spoiled.few > 5, 'trouble: some pixels of the hand are spoiled', spoiled.few);
  check(spoiled.few < spoiled.all * 0.01 && spoiled.bright === 0, 'trouble: and it stays at those pixels, without a flash', JSON.stringify(spoiled));

  await page.evaluate(() => { lamplighter.game.yaw = NaN; lamplighter.game.swing.vz = Infinity; });
  await pass(0.5);
  check((await get('[g.s, g.yaw, g.swing.z, ...g.pos].every(Number.isFinite)')) && Math.abs((await get('g.s')) - 60) < 1, 'trouble: a lost number does not lose you');

  // Toolbars that slide away: the picture waits until they have settled.
  const tall = await get('L.renderer.size[1]');
  await page.waitForTimeout(200);
  await page.setViewportSize({ width: 390, height: 640 });
  const during = await page.evaluate(() => { lamplighter.draw(); return lamplighter.renderer.size[1]; });
  await page.waitForTimeout(200);
  const after = await page.evaluate(() => { lamplighter.draw(); return lamplighter.renderer.size[1]; });
  check(during === tall && after === 640, 'trouble: sliding toolbars cost one new picture, not one for each frame', `${tall}, ${during}, ${after}`);

  const at = await get('g.s');
  await page.evaluate(() => { (window.lose = document.getElementById('game').getContext('webgl2').getExtension('WEBGL_lose_context')).loseContext(); });
  await page.waitForFunction(() => !lamplighter.renderer);
  check(await page.isVisible('#sorry'), 'trouble: it says so when the graphics card lets go');
  await page.evaluate(() => lose.restoreContext());
  const back = await page.waitForFunction(() => lamplighter.renderer, null, { timeout: 30000 }).then(() => true, () => false);
  check(back && !(await page.isVisible('#sorry')), 'trouble: and lights the lantern again by itself');
  await pass(0.2);
  const lit = await page.evaluate(() => {
    const gl = document.getElementById('game').getContext('webgl2'), [w, h] = lamplighter.renderer.size, out = new Uint8Array(w * h * 4);
    lamplighter.draw();
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, out);
    return out.reduce((n, v, i) => n + (i % 4 === 0 && v > 60 ? 1 : 0), 0) / (w * h);
  });
  check(lit > 0.2 && (await get('g.s')) === at, 'trouble: with you where you were', lit.toFixed(2));
  await done();
}

/** The one part that runs on the real clock: the loop has to move by itself. */
async function clock() {
  const { page, get, done } = await open('clock', { viewport: { width: 320, height: 180 } }, '');
  await page.click('#begin');
  const moved = await page.waitForFunction(() => lamplighter.game.phase === 'dive' && lamplighter.game.clock > 0.3, null, { timeout: 15000 }).then(() => true, () => false);
  check(moved, 'clock: time passes by itself');
  await page.keyboard.press('Escape');
  const at = await get('g.clock');
  await page.waitForTimeout(700);
  check((await get('g.clock')) === at, 'clock: and stops while paused');
  await done();
}

await Promise.all([desktop(), ending(), phone(), sound()]);
await Promise.all([sights(), dark(), clock(), trouble()]);
server.close();
console.log(failed ? `\n${failed} check(s) failed` : '\nAll play checks passed');
process.exit(failed ? 1 : 0);
