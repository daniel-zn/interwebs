// Builds the site and checks it in headless Chromium, serving dist/ the way the
// Cloudflare config does (auto trailing slash, custom 404 page): the landing page
// (a street of screens at night, at /), the arcade (/arcade/), and what every project has to get right.
//
//   npm run check                 # build + checks
//   npm run check -- --shots DIR  # also save screenshots to DIR
//
// Two throwaway projects without cover art are added for the run, a game and one
// with nothing but a title, to exercise the generated covers and where things are
// listed. They're removed again.
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { NAMED, ROOT, findMounts, findProjects } from './lib.mjs';
import { serveDist } from './serve.mjs';
import worker from '../worker.js';

const shotsAt = process.argv.indexOf('--shots');
const SHOTS = shotsAt > 0 ? process.argv[shotsAt + 1] : null;
const DIST = join(ROOT, 'dist');
const TEMP = join(ROOT, 'zz-check-placeholder'), TEMP_LOOSE = join(ROOT, 'zz-check-loose');

let failures = 0;
const check = (ok, label, extra = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${extra ? `  (${extra})` : ''}`);
  if (!ok) failures++;
};

await mkdir(TEMP, { recursive: true });
await mkdir(TEMP_LOOSE, { recursive: true });
try {
  await writeFile(join(TEMP, 'index.html'), '<!doctype html><title>Check Placeholder</title><meta name="interwebs:kind" content="Game"><meta name="description" content="Temporary game."><h1>hi</h1>');
  await writeFile(join(TEMP_LOOSE, 'index.html'), '<!doctype html><title>Check &amp; Loose</title><h1>hi</h1>');
  execFileSync('node', ['build.mjs'], { cwd: ROOT, stdio: 'inherit' });
} finally {
  await rm(TEMP, { recursive: true, force: true });
  await rm(TEMP_LOOSE, { recursive: true, force: true });
}
// What should be listed where: games in the arcade, everything on the landing page.
const listed = [...await findProjects(), ...(await findMounts()).filter((m) => m.card)];
const inArcade = [...listed.filter((p) => p.kind === 'Game').map((p) => p.slug), 'zz-check-placeholder'].sort();
const onWeb = [...listed.map((p) => p.slug), 'zz-check-placeholder', 'zz-check-loose'].sort();

// ------------------------------------------------------------------ mounts
// Projects from other repos, served through worker.js and a service binding (README "Mounting another repo").
const mounts = await findMounts();
{
  const config = JSON.parse((await readFile(join(ROOT, 'wrangler.jsonc'), 'utf8')).replace(/^\s*\/\/.*$/gm, ''));
  const pages = (await Promise.all(['index.html', 'arcade/index.html'].map((f) => readFile(join(DIST, f), 'utf8')))).join('\n');
  const calls = [];
  const fake = (name) => ({ fetch: (req) => (calls.push([name, new URL(req.url).pathname]), new Response(name)) });
  const env = { ASSETS: fake('ASSETS'), ...Object.fromEntries(mounts.map((m) => [m.binding, fake(m.binding)])) };
  const get = (path) => worker.fetch(new Request(`https://interwebs.test${path}`), env);
  for (const m of mounts) {
    check(config.services?.some((s) => s.binding === m.binding && s.service), `${m.slug}: wrangler.jsonc binds ${m.binding}`);
    const first = config.assets?.run_worker_first || [];
    check(first.includes(`/${m.slug}`) && first.includes(`/${m.slug}/*`), `${m.slug}: its paths run worker.js first`);
    if (m.card) {
      check(pages.includes(`href="/${m.slug}/"`), `${m.slug}: is listed`);
      check(!!m.coverFile, `${m.slug}: has a cover in _mounts/`);
      if (m.kind === 'Game' && m.landing) check(pages.split(`href="/${m.slug}/"`).length > 3, `${m.slug}: is in the arcade and on the landing page`);
    } else {
      check(!pages.includes(`/${m.slug}/`), `${m.slug}: unlisted, on neither the landing page nor the arcade`);
    }
    const r = await get(`/${m.slug}?x=1`);
    check(r.status === 307 && r.headers.get('location') === `/${m.slug}/?x=1`, `${m.slug}: /${m.slug} redirects to /${m.slug}/`, r.headers.get('location'));
    calls.length = 0;
    await get(`/${m.slug}/`);
    await get(`/${m.slug}/js/main.js`);
    check(calls.every(([b]) => b === m.binding) && calls[1]?.[1] === `/${m.slug}/js/main.js`, `${m.slug}: its paths go to its Worker unchanged`, JSON.stringify(calls));
    calls.length = 0;
    await get(`/${m.slug}x/`);
    check(calls[0]?.[0] === 'ASSETS', `${m.slug}: neighbouring paths stay with the site's assets`);
  }
  const extra = (config.services || []).filter((s) => !mounts.some((m) => m.binding === s.binding));
  check(extra.length === 0, 'every service binding is a mount in _mounts/mounts.json', extra.map((s) => s.binding).join(' '));
}

const { base, server } = await serveDist((path, res) => {
  // Mounted projects live in another Worker: stand in for it with a page of the card's title.
  const mount = mounts.find((m) => path === `/${m.slug}/` || path === `/${m.slug}`);
  if (!mount) return false;
  if (!path.endsWith('/')) res.writeHead(307, { location: `${path}/` }).end();
  else res.writeHead(200, { 'content-type': 'text/html' }).end(`<!doctype html><title>${mount.title}</title><p>${mount.slug}`);
  return true;
});

const launch = () => chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
const browser = await launch();
/** Run these side by side, each in a browser of its own: pages in the same one share a graphics process, and a heavy page in it holds up all the others. */
const together = (...parts) => Promise.all(parts.map(async (part) => {
  const own = await launch();
  try {
    await part(own);
  } finally {
    await own.close();
  }
}));
const errors = [];
const watch = (page) => {
  page.on('pageerror', (e) => errors.push(e.message));
  // Only the deliberate request for a missing page may log a failed load;
  // anything else (a broken script, style or image) counts.
  page.on('console', (m) => m.type() === 'error' && !(m.location()?.url || '').endsWith('/does-not-exist') && errors.push(`${m.text()} ${m.location()?.url || ''}`));
};

// ------------------------------------------------------------------ the landing page
// An ordinary page, with the same thing drawn in relief behind it once WebGL is up.
const drawn = (page) => page.waitForSelector('html.drawn', { state: 'attached', timeout: 10000 }).then(() => true, () => false);
const pointed = (page, id) => page.waitForFunction((w) => document.documentElement.dataset.pointed === w, id, { timeout: 5000 }).then(() => true, () => false);
/** Click on something, and say whether it opened with no animation first. (Not by the clock: a busy machine is slow without one, too.) */
const opensStill = async (page, selector, url) => {
  await page.evaluate(() => {
    sessionStorage.removeItem('animated');
    new MutationObserver(() => document.body.classList.contains('launching') && sessionStorage.setItem('animated', 'yes')).observe(document.body, { attributeFilter: ['class'] });
  });
  await Promise.all([page.waitForURL(url), page.click(selector)]);
  return (await page.evaluate(() => sessionStorage.getItem('animated'))) === null;
};
/** The average colour of a small patch of the screen. */
const colourAt = async (page, x, y, size = 1) => {
  const shot = (await page.screenshot({ clip: { x, y, width: Math.max(4, size), height: size } })).toString('base64');
  return page.evaluate(async (data) => {
    const img = Object.assign(new Image(), { src: `data:image/png;base64,${data}` });
    await img.decode();
    const c = document.createElement('canvas').getContext('2d');
    c.drawImage(img, 0, 0, 1, 1);
    return [...c.getImageData(0, 0, 1, 1).data].slice(0, 3);
  }, shot);
};
{
  // A small window: this is about what happens, and it's a lot to draw without a graphics card. Sizes come later.
  const page = await browser.newPage({ viewport: { width: 820, height: 540 } });
  watch(page);
  await page.goto(base + '/');
  check(await drawn(page), 'landing: the night is drawn');
  const places = await page.$$eval('.place', (els) => els.map((a) => {
    const words = (s) => { const el = a.querySelector(s); return el && el.getBoundingClientRect().height > 8 && getComputedStyle(el).opacity === '1' ? el.textContent.trim() : ''; };
    return { slug: a.dataset.id, href: a.getAttribute('href'), name: words('h2'), line: words('p') };
  }));
  check(places.map((d) => d.slug).sort().join() === ['arcade', ...onWeb.filter((s) => !inArcade.includes(s) || listed.some((p) => p.slug === s && p.landing))].sort().join(), 'landing: a place for the arcade, one for everything outside it, and one for each game that asks', places.map((d) => d.slug).join(' '));
  check(places[0].slug === 'arcade' && places.every((d) => d.href === `/${d.slug}/`), 'landing: the arcade comes first, and places link to /<folder>/');
  check(places.every((d) => d.name && d.line) && places.some((d) => d.name === 'Check & Loose' && d.line === 'An experience.'), 'landing: every place has its name and what it is on show, without pointing at it', places.map((d) => `${d.name}: ${d.line}`).join(' | '));
  const menu = await page.$$eval('.place-list a', (els) => els.map((a) => a.getAttribute('href')));
  check(menu.join() === places.map((d) => d.href).join(), 'landing: and they’re all listed at the top');
  const names = [...listed.filter((p) => p.kind === 'Game').map((p) => p.title), 'Check Placeholder'], told = names.filter((n) => places[0].line.includes(n)).length;
  check(names.length > NAMED ? told === NAMED - 1 && places[0].line.includes(`and ${names.length - told} more`) : told === names.length, 'landing: the arcade’s words name its games', `${told} of ${names.length}`);
  check((await page.getAttribute('h1', 'aria-label')) === 'interwebs', 'landing: says where you are');
  check(await page.waitForFunction(() => [...document.querySelectorAll('.place')].every((a) => a.dataset.on), null, { timeout: 8000 }).then(() => true, () => false), 'landing: every place has its picture');
  if (SHOTS) {
    await page.waitForTimeout(5000);
    await page.screenshot({ path: `${SHOTS}/landing-desktop.png` });
  }
  // Things to play with: the letters, the sky, the sound of the rain, and an arcade that shows off its games.
  const said = (key, was) => page.waitForFunction(([k, w]) => document.documentElement.dataset[k] !== undefined && document.documentElement.dataset[k] !== w, [key, was], { timeout: 9000 }).then(() => page.evaluate((k) => document.documentElement.dataset[k], key), () => null);
  const name = await page.locator('h1').boundingBox();
  await page.mouse.click(name.x + name.width * 0.018, name.y + name.height * 0.4);
  check(await said('struck') === '0', 'landing: clicking the I hits the I');
  await page.mouse.click(12, 500);
  check(await said('struck', '0') === 'sky', 'landing: clicking the wall brings lightning');
  await page.click('#sound');
  check((await page.getAttribute('#sound', 'aria-pressed')) === 'true', 'landing: the sound can be turned on');
  await page.click('#sound');
  check((await page.getAttribute('#sound', 'aria-pressed')) === 'false', 'landing: and off');
  check(await page.waitForFunction(() => document.querySelector('.place').dataset.showing > 0, null, { timeout: 20000 }).then(() => true, () => false), 'landing: the arcade’s picture changes to one of its games');
  const shown = await page.evaluate(() => [document.querySelector('.place .words i.on')?.textContent, document.querySelectorAll('.place .words i')[document.querySelector('.place').dataset.showing - 1]?.textContent]);
  check(shown[0] && shown[0] === shown[1], 'landing: and its name is picked out', shown.join(' / '));
  const neon = await colourAt(page, name.x + name.width * 0.3, name.y + name.height * 0.3, 30);
  check(neon[0] > 60 && neon[0] > neon[2] * 1.8, 'landing: and through all that the name stays lit', neon.join());
  await page.hover('.place[data-id="lamplighter"]');
  check(await pointed(page, 'lamplighter'), 'landing: pointing at a place lights it up');
  await page.mouse.move(2, 200);
  check(await pointed(page, ''), 'landing: and looking away puts it back');

  // Keyboard: arrows pick places, Enter flies in.
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  await page.keyboard.press('ArrowRight');
  const first = await page.evaluate(() => document.activeElement.dataset.id);
  await page.keyboard.press('ArrowRight');
  const second = await page.evaluate(() => document.activeElement.dataset.id);
  check(first === places[0].slug && second === places[1].slug, 'landing: arrow keys pick places', `${first} -> ${second}`);
  await Promise.all([page.waitForURL(`**/${second}/`), page.keyboard.press('Enter')]);
  check(true, 'landing: Enter opens the picked one', new URL(page.url()).pathname);

  await page.goto(base + '/');
  await drawn(page);
  await Promise.all([page.waitForURL('**/arcade/'), page.click('.place[data-id="arcade"]')]);
  check(await page.locator('.card').count() > 0, 'landing: the arcade is one click away');

  // Coming back from the browser's cache mid-flight.
  await page.goto(base + '/');
  await drawn(page);
  await page.evaluate(() => {
    document.body.classList.add('launching');
    dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
  });
  check(!(await page.evaluate(() => document.body.classList.contains('launching'))), 'landing: back button returns to a usable page');
  await page.close();
}
await Promise.all([[390, 664], [320, 568], [820, 1180], [844, 390], [1280, 640], [1680, 1050]].map(async ([w, h]) => {
  // Reduced motion draws one still frame instead of rain: it's the layout that's being checked.
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: w < 1000, hasTouch: w < 1000, reducedMotion: w === 390 ? 'no-preference' : 'reduce' });
  const page = await ctx.newPage();
  watch(page);
  await page.goto(base + '/');
  await drawn(page);
  // With every place, as built for this run, and with one fewer.
  for (const few of [false, true]) {
    const at = `landing at ${w}x${h}${few ? ', one fewer' : ''}`;
    if (few) {
      await page.evaluate(() => document.querySelector('.place[data-id="zz-check-loose"]').remove());
      await page.waitForTimeout(300);
    }
    const r = await page.evaluate(() => {
      scrollTo({ top: 0, behavior: 'instant' });
      const boxes = [...document.querySelectorAll('.about p, .place-list a, #sound svg, h1, .screen, .place h2, .place p')].filter((el) => el.getBoundingClientRect().width).map((el) => {
        const b = el.getBoundingClientRect();
        return { name: `${el.closest('.place')?.dataset.id ?? ''} ${el.className.baseVal ?? el.className ?? ''} ${el.tagName}`.trim(), x0: b.left, x1: b.right, y0: b.top, y1: b.bottom, over: el.scrollWidth > el.clientWidth + 1 && !el.matches('.screen, svg') && el.clientWidth };
      });
      const hits = [];
      boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => {
        if (Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 2 && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > 2) hits.push(`${a.name}/${b.name}`);
      }));
      return {
        ends: Math.round(document.querySelector('.place').getBoundingClientRect().bottom), hits, wide: document.documentElement.scrollWidth > document.documentElement.clientWidth,
        small: boxes.filter((b) => / screen /.test(` ${b.name} `) && ((b.x1 - b.x0) / innerWidth < 0.88 || (b.y1 - b.y0) / Math.max(innerHeight, 480) < 0.36)).map((b) => `${b.name}: ${Math.round(b.x1 - b.x0)}x${Math.round(b.y1 - b.y0)}`),
        out: boxes.filter((b) => b.x0 < -1 || b.x1 > innerWidth + 1 || b.over).map((b) => b.name),
      };
    });
    check(!r.wide && !r.out.length, `${at}: everything fits where it is`, r.out.join(', '));
    check(!r.hits.length, `${at}: nothing covers anything else`, r.hits.join(', '));
    check(!r.small.length, `${at}: the screens are huge`, r.small.join(', '));
    if (h >= 600) check(r.ends <= h, `${at}: the name and the first place fill the first screen, and no more`, `${r.ends} of ${h}`);
    // The walk's screen, set into the concrete where the page says it is, is full of red fog.
    await page.evaluate(() => document.querySelector('[data-id="lamplighter"] .screen').scrollIntoView({ block: 'center', behavior: 'instant' }));
    await page.waitForTimeout(1500);
    const cut = await page.evaluate(() => { const b = document.querySelector('[data-id="lamplighter"] .screen').getBoundingClientRect(); return [b.left + b.width / 2 - 20, b.top + b.height * 0.2]; });
    const fog = await colourAt(page, ...cut, 40);
    check(fog[0] > fog[1] * 1.8, `${at}: the screens are where the page has them`, fog.join());
    if (SHOTS) {
      await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
      await page.waitForTimeout(1200);
      await page.screenshot({ path: `${SHOTS}/landing-${w}x${h}${few ? '-fewer' : ''}.png` });
    }
  }
  if (w === 390) {
    // A finger taps where the place is. page.tap() scrolls the page to retry, and can land mid-scroll on another one.
    await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
    const place = await page.locator('.place[data-id="arcade"]').boundingBox();
    await Promise.all([page.waitForURL('**/arcade/'), page.touchscreen.tap(place.x + place.width / 2, place.y + place.height / 2)]);
    check(true, 'landing on a phone: tapping a place opens it');
  }
  await ctx.close();
}));
/** On a phone: the page scrolls like any other, and the picture keeps up with it. */
const landingScroll = async (browser) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 664 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  watch(page);
  await page.addInitScript(() => {
    // Whatever's sent to the graphics card or worked out again, which should be nothing.
    window.made = 0;
    for (const name of ['texImage2D', 'texSubImage2D', 'generateMipmap', 'framebufferTexture2D']) {
      const real = WebGL2RenderingContext.prototype[name];
      WebGL2RenderingContext.prototype[name] = function (...args) { window.made++; return real.apply(this, args); };
    }
  });
  // The arcade's next picture never comes, so it doesn't change in the middle of this.
  const all = () => [...document.querySelectorAll('.place')].every((a) => a.dataset.on);
  await page.route(/\/(_covers\/|[\w-]+\/cover\.)/, async (route) => { if (!(await page.evaluate(all).catch(() => false))) await route.continue(); });
  await page.goto(base + '/');
  await drawn(page);
  check(await page.waitForFunction(all, null, { timeout: 20000 }).then(() => true, () => false), 'landing on a phone: every picture is there before you scroll to it');
  await page.waitForFunction(async () => { const n = window.made; await new Promise((ok) => setTimeout(ok, 700)); return window.made === n; }, null, { timeout: 20000 });
  const touch = async (type, y) => (await touch.cdp).send('Input.dispatchTouchEvent', { type, touchPoints: y === undefined ? [] : [{ x: 195, y }] });
  touch.cdp = ctx.newCDPSession(page);
  const strays = [];
  for (const by of [-420, -430, 350]) {
    const from = by < 0 ? 600 : 100, to = (await page.evaluate(() => scrollY)) - by;
    await touch('touchStart', from);
    for (let k = 1; k <= 12; k++) await touch('touchMove', from + (by * k) / 12);
    // Held still, then let go of: it isn't a flick. The last step comes to the page about a tenth of a second late, so wait
    // till it's as far as the finger went, less the few pixels before a touch counts as a drag.
    const there = await page.waitForFunction((y) => Math.abs(scrollY - y) < 20, to, { timeout: 10000 }).then(() => true, () => false);
    await page.waitForTimeout(120);
    const was = await page.evaluate(() => scrollY);
    await touch('touchEnd');
    await page.waitForTimeout(900);
    strays.push(there && was > 0 ? Math.abs(await page.evaluate(() => scrollY) - was) : NaN);
  }
  check(strays.every((d) => d < 2), 'landing on a phone: the page stays where it’s let go of', strays.join(', '));
  const r = await page.evaluate(async () => {
    const n = window.made, night = document.querySelector('#night'), frame = () => new Promise((ok) => requestAnimationFrame(ok));
    let bare = 0, words = 0;
    scrollTo({ top: 0, behavior: 'instant' });
    for (let y = 0; y < document.documentElement.scrollHeight - innerHeight; y += 90) {
      scrollTo({ top: y, behavior: 'instant' });
      await frame();
      await frame();
      const at = night.getBoundingClientRect();
      bare = Math.max(bare, at.top, innerHeight - at.bottom);
      words = Math.max(words, Math.abs(scrollY - y));
    }
    const scrolled = window.made - n, size = night.width;
    // The toolbars go away and come back.
    for (const h of [744, 664]) {
      Object.defineProperty(window, 'innerHeight', { configurable: true, value: h });
      dispatchEvent(new Event('resize'));
      await new Promise((ok) => setTimeout(ok, 300));
    }
    return { bare, words, scrolled, bars: window.made - n - scrolled, size, now: night.width, snap: getComputedStyle(document.documentElement).scrollSnapType };
  });
  check(r.words < 2, 'landing on a phone: and goes nowhere by itself', `${r.words} px`);
  check(r.bare <= 0, 'landing on a phone: the picture fills the window all the way down', `${r.bare} px short`);
  check(r.scrolled === 0, 'landing on a phone: and nothing has to be made again on the way', `${r.scrolled} things`);
  check(r.bars === 0 && r.size === r.now, 'landing on a phone: nor when its toolbars come and go', `${r.bars} things`);
  check(r.snap === 'none' && r.size <= 390 * 1.5, 'landing on a phone: no more pixels than it needs', `${r.size} across`);
  await ctx.close();
};
/** The way in to a place: it goes on till the page is there, however long that takes. */
const landingThrough = async (browser) => {
  const page = await browser.newPage({ viewport: { width: 480, height: 480 } });
  watch(page);
  // A page can't be asked anything while the next one's on its way, so it keeps a note of what it draws, for later: when,
  // and the colour near a corner.
  await page.addInitScript(() => {
    const real = WebGL2RenderingContext.prototype.drawArraysInstanced, notes = [];
    WebGL2RenderingContext.prototype.drawArraysInstanced = function (...args) {
      real.apply(this, args);
      if (!document.body.classList.contains('launching')) return;
      const some = new Uint8Array(4 * 400);
      this.readPixels(10, 10, 20, 20, this.RGBA, this.UNSIGNED_BYTE, some);
      notes.push([Math.round(performance.now()), ...[0, 1, 2].map((k) => Math.round(some.reduce((sum, v, i) => sum + (i % 4 === k ? v : 0), 0) / 400))]);
      sessionStorage.setItem('notes', JSON.stringify(notes));
    };
  });
  await page.route('**/arcade/', async (route) => { await new Promise((ok) => setTimeout(ok, 2500)); await route.continue(); });
  await page.goto(base + '/');
  await drawn(page);
  const ground = await page.evaluate(() => { const hex = document.querySelector('.place').dataset.ground; return [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16)); });
  await page.click('.place[data-id="arcade"]');
  await page.waitForURL('**/arcade/');
  const [notes, starts] = await page.evaluate(() => [JSON.parse(sessionStorage.getItem('notes')), getComputedStyle(document.body).backgroundColor]);
  const late = notes.filter(([at]) => at > notes.at(-1)[0] - 1000), seen = late.at(-1).slice(1);
  check(late.length > 4, 'landing: the way in to a place keeps moving while its page loads', `${late.length} frames in the last second`);
  check(seen.every((c, k) => c >= ground[k] - 4 && c < ground[k] + 60), 'landing: over the colour that page starts with', `${seen.join()} on ${ground.join()}`);
  check(starts === `rgb(${ground.join(', ')})`, 'landing: which is still the one it starts with', starts);
  // And if there's no page, we come back. (With the clock hurried along.)
  await page.unroute('**/arcade/');
  await page.route('**/arcade/', (route) => route.fulfill({ status: 204 })); // which leaves the page where it is
  // Each frame's noted: whether we're on the way in, and how it looks at a few points across the picture.
  await page.addInitScript(() => {
    let now = 0, drew = false;
    window.looks = [];
    const clear = WebGL2RenderingContext.prototype.clear;
    WebGL2RenderingContext.prototype.clear = function (...args) { drew = true; return clear.apply(this, args); };
    window.requestAnimationFrame = (f) => setTimeout(() => {
      drew = false;
      f((now += 50));
      if (!drew) return;
      const canvas = document.querySelector('#night'), gl = canvas?.getContext('webgl2'), some = new Uint8Array(4), look = [];
      if (!gl || !document.documentElement.classList.contains('drawn')) return;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      for (let i = 0; i < 25; i++) {
        gl.readPixels(Math.floor(canvas.width * (0.1 + 0.2 * (i % 5))), Math.floor(canvas.height * (0.1 + 0.2 * Math.floor(i / 5))), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, some);
        look.push(some[0] + some[1] + some[2]);
      }
      window.looks.push([document.body.classList.contains('launching'), look]);
    }, 0);
  });
  await page.goto(base + '/');
  await drawn(page);
  await page.click('.place[data-id="arcade"]');
  check(await page.waitForFunction(() => !document.body.classList.contains('launching'), null, { timeout: 40000 }).then(() => true, () => false), 'landing: and it comes back to the wall if the page never does');
  // The first picture back is of the wall, like the ones after it.
  await page.waitForFunction(() => window.looks.slice(window.looks.findLastIndex(([on]) => on)).length > 6);
  const back = await page.evaluate(() => { const k = window.looks.findLastIndex(([on]) => on), [a, b, c] = [1, 3, 5].map((n) => window.looks[k + n][1]), off = (p, q) => p.reduce((sum, v, i) => sum + Math.abs(v - q[i]), 0) / p.length; return [off(a, b), off(b, c)]; });
  check(back[0] < 12 + back[1] * 3, 'landing: straight to it, with no picture from inside the hallway', back.map((v) => v.toFixed(1)).join(' / '));
  // In a short window, to a place that's only just in it, and to one that isn't: there's something to see all the way.
  await page.setViewportSize({ width: 1500, height: 480 });
  for (const [say, n, off] of [['only its top is showing', 2, 450], ['it’s out of sight', 2, 1100], ['it’s at the other end of the page', 0, -9999]]) {
    await page.goto(base + '/');
    await drawn(page);
    await page.waitForFunction((n) => document.querySelectorAll('.place')[n].dataset.on, n);
    await page.evaluate(([n, y]) => { const el = document.querySelectorAll('.place')[n]; scrollTo({ top: el.getBoundingClientRect().top + scrollY - y, behavior: 'instant' }); }, [n, off]);
    await page.waitForTimeout(600);
    await page.route('**/*', (route) => (route.request().isNavigationRequest() ? route.fulfill({ status: 204 }) : route.continue()));
    await page.evaluate((n) => { window.looks = []; document.querySelectorAll('.place')[n].click(); }, n);
    await page.waitForFunction(() => window.looks.length > 20);
    const dark = await page.evaluate(() => window.looks.slice(0, 20).map(([, look]) => look.filter((v) => v > 6).length));
    check(Math.min(...dark) > 20, `landing: a place opens without a black picture on the way when ${say}`, dark.join());
    await page.unroute('**/*');
  }
  await page.close();
};
const landingStill = async (browser) => {
  const ctx = await browser.newContext({ viewport: { width: 1024, height: 700 }, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  watch(page);
  await page.goto(base + '/');
  await drawn(page);
  check(await opensStill(page, '.place[data-id="arcade"]', '**/arcade/'), 'landing: reduced motion goes straight there');
  await ctx.close();
};
const landingFlat = async (browser) => {
  // No WebGL2: the same page, flat.
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    const real = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) { return type === 'webgl2' ? null : real.call(this, type, ...args); };
  });
  await page.goto(base + '/', { waitUntil: 'networkidle' });
  const r = await page.evaluate(() => ({
    drawn: document.documentElement.classList.contains('drawn'), title: getComputedStyle(document.querySelector('h1 svg')).opacity,
    picture: getComputedStyle(document.querySelector('.screen img')).opacity,
  }));
  check(!r.drawn && r.title === '1' && r.picture === '1', 'landing: without WebGL it’s the same page, flat', JSON.stringify(r));
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/landing-flat.png` });
  await Promise.all([page.waitForURL('**/arcade/'), page.click('.place[data-id="arcade"]')]);
  check(true, 'landing: and its links work');
  await page.goto(base + '/');
  await page.evaluate(() => document.querySelectorAll('.place')[1].scrollIntoView({ block: 'end', behavior: 'instant' }));
  await page.keyboard.press('ArrowRight');
  check(await page.evaluate(() => document.activeElement === document.querySelectorAll('.place')[1]), 'landing: and the arrow keys pick the place on screen');
  await page.close();
};
/** What it sounds like: silence until each sound's moment, and none from a tab that's out of sight. */
const landingSound = async (browser) => {
  const page = await browser.newPage({ viewport: { width: 820, height: 540 } });
  watch(page);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'audioSession', { value: { type: 'auto' } });
    window.volumes = [];
    const real = AudioContext.prototype.createGain;
    AudioContext.prototype.createGain = function () { const gain = real.call(this); window.heard = this; window.volumes.push(gain.gain); return gain; };
  });
  await page.goto(base + '/');
  await drawn(page);
  await page.click('#sound');
  check(await page.evaluate(() => navigator.audioSession.type) === 'playback', 'landing: sounds on an iPhone with its silent switch on');
  await page.waitForFunction(() => window.heard.state === 'running');
  const loud = await page.evaluate(async () => {
    const before = window.volumes.length, at = window.heard.currentTime, heard = [0, 0];
    const wall = { bubbles: true, clientX: 12, clientY: 500, pointerType: 'mouse', button: 0 };
    document.querySelector('.stage').dispatchEvent(new PointerEvent('pointerdown', wall));
    while (window.heard.currentTime < at + 1.4) {
      await new Promise((ok) => setTimeout(ok, 20));
      const t = window.heard.currentTime - at, v = window.volumes[before]?.value ?? 0;
      if (t < 0.6) heard[0] = Math.max(heard[0], v);
      else heard[1] = Math.max(heard[1], v);
    }
    return heard;
  });
  check(loud[0] === 0 && loud[1] > 0.3, 'landing: thunder comes a moment after the lightning', loud.map((v) => v.toFixed(2)).join(' then '));
  const hide = (hidden) => page.evaluate((h) => { Object.defineProperty(document, 'hidden', { value: h, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }, hidden);
  const becomes = (state) => page.waitForFunction((s) => window.heard.state === s, state, { timeout: 5000 }).then(() => true, () => false);
  await hide(true);
  check(await becomes('suspended'), 'landing: a hidden tab is silent');
  await hide(false);
  check(await becomes('running'), 'landing: and sounds again when it’s back');
  await page.close();
};
/** The graphics card can go away at any moment, and the window can change shape. */
const landingUpset = async (browser) => {
  const page = await browser.newPage({ viewport: { width: 820, height: 540 } });
  watch(page);
  await page.addInitScript(() => {
    const real = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (...args) { const gl = real.apply(this, args); if (this.id === 'night') window.card = gl.getExtension('WEBGL_lose_context') ?? window.card; return gl; };
  });
  // The arcade's next picture is still on its way when the card goes.
  let asked, send;
  const wanted = new Promise((ok) => (asked = ok)), held = new Promise((ok) => (send = ok));
  let first = true;
  await page.route(/\/(_covers\/|[\w-]+\/cover\.)/, async (route) => {
    if (first && await page.evaluate(() => document.querySelector('.place').dataset.on === '1')) { first = false; asked(); await held; }
    await route.continue();
  });
  await page.goto(base + '/');
  await drawn(page);
  await wanted;
  await page.evaluate(() => window.card.loseContext());
  await page.waitForSelector('html:not(.drawn)', { state: 'attached' });
  send();
  await page.waitForTimeout(500);
  await page.evaluate(() => window.card.restoreContext());
  check(await drawn(page), 'landing: drawn again when the graphics card comes back');
  check(await page.waitForFunction(() => document.querySelector('.place').dataset.showing > 0, null, { timeout: 20000 }).then(() => true, () => false), 'landing: and the arcade goes on changing its picture');
  // Turned round on the way in to a place, then Back from the browser's cache.
  await page.route('**/arcade/', (route) => route.fulfill({ status: 204 })); // which leaves the page where it is
  await page.click('.place[data-id="arcade"]');
  await page.setViewportSize({ width: 540, height: 820 });
  await page.waitForTimeout(1500);
  await page.evaluate(() => dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
  await page.waitForTimeout(600);
  const wide = await page.evaluate(() => [document.querySelector('#night').getBoundingClientRect().width, document.documentElement.clientWidth]);
  check(wide[0] === wide[1], 'landing: Back after turning the phone fits the page to it', wide.join(' / '));
  // Going to a place when there's nothing left to draw the way in with.
  await page.unroute('**/arcade/');
  await page.goto(base + '/');
  await drawn(page);
  await page.click('.place[data-id="arcade"]');
  await page.evaluate(() => window.card.loseContext());
  check(await page.waitForURL('**/arcade/', { timeout: 5000 }).then(() => true, () => false), 'landing: a place opens even if the graphics card goes on the way');
  await page.close();
};
{
  // With its edges the other way round, what smoothstep() gives is up to the graphics card.
  const night = await readFile(join(ROOT, '_site/web/night.js'), 'utf8'), turned = [...night.matchAll(/smoothstep\((-?[\d.]+), (-?[\d.]+),/g)].filter(([, a, b]) => +a >= +b);
  check(!turned.length, 'landing: every smoothstep() has its edges in order', turned.map(([all]) => all).join(' '));
}
const landingPictures = async (browser) => {
  // Some browsers won't have a picture asked for that's left till it's scrolled to.
  const page = await browser.newPage({ viewport: { width: 480, height: 480 } });
  watch(page);
  await page.addInitScript(() => {
    const real = HTMLImageElement.prototype.decode;
    HTMLImageElement.prototype.decode = function () { return this.loading === 'lazy' && !this.complete ? Promise.reject(new DOMException('Invalid image request.', 'EncodingError')) : real.call(this); };
  });
  await page.goto(base + '/');
  check(await page.waitForFunction(() => [...document.querySelectorAll('.place')].every((el) => el.dataset.on), null, { timeout: 20000 }).then(() => true, () => false), 'landing: every screen comes on, in a browser that won’t be hurried');
  await page.close();
};
/** The mouse can be moving before there's anything to draw: the night still comes up where it should. */
const landingEarly = async (browser) => {
  const page = await browser.newPage({ viewport: { width: 820, height: 540 } });
  watch(page);
  // The shaders aren't ready until we say so.
  await page.addInitScript(() => {
    const DONE = 0x91b1, { getExtension, getProgramParameter } = WebGL2RenderingContext.prototype;
    WebGL2RenderingContext.prototype.getExtension = function (name) { return name === 'KHR_parallel_shader_compile' ? { COMPLETION_STATUS_KHR: DONE } : getExtension.call(this, name); };
    WebGL2RenderingContext.prototype.getProgramParameter = function (program, what) { if (what !== DONE) return getProgramParameter.call(this, program, what); window.asked = true; return !!window.ready; };
  });
  await page.goto(base + '/');
  await page.waitForFunction(() => window.asked);
  const name = await page.locator('h1').boundingBox(), at = [name.x + name.width * 0.018, name.y + name.height * 0.4];
  await page.mouse.move(...at);
  const early = await page.evaluate(() => { const was = !document.documentElement.classList.contains('drawn'); window.ready = true; return was; });
  await drawn(page);
  await page.mouse.click(...at);
  const struck = await page.evaluate(() => document.documentElement.dataset.struck);
  check(early && struck === '0', 'landing: a mouse that moves before the night is drawn doesn’t upset it', `${early} ${struck}`);
  await page.close();
};
/** On a machine so slow that the page only draws when touched, the sky still answers every time. */
const landingSlow = async (browser) => {
  const page = await browser.newPage({ viewport: { width: 480, height: 480 } });
  watch(page);
  await page.addInitScript(() => {
    window.drawings = 0;
    window.requestAnimationFrame = (f) => setTimeout(() => f(performance.now()), 70);
    const real = WebGL2RenderingContext.prototype.drawArrays;
    WebGL2RenderingContext.prototype.drawArrays = function (...args) { window.drawings++; return real.apply(this, args); };
  });
  await page.goto(base + '/');
  await drawn(page);
  const still = () => page.waitForFunction(async () => { const n = window.drawings; await new Promise((ok) => setTimeout(ok, 1000)); return window.drawings === n; }, null, { timeout: 30000 }).then(() => true, () => false);
  const strike = async () => {
    await page.evaluate(() => { delete document.documentElement.dataset.struck; });
    await page.mouse.click(6, 300);
    return page.evaluate(() => document.documentElement.dataset.struck);
  };
  check(await still(), 'landing: on a slow machine it all comes to rest');
  await strike();
  await still();
  await page.waitForTimeout(4000);
  check(await strike() === 'sky', 'landing: and lightning still comes whenever the wall is tapped');
  await page.close();
};

// ------------------------------------------------------------------ the arcade
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  watch(page);
  await page.goto(base + '/arcade/');
  const cards = await page.$$eval('.card', (els) => els.map((a) => ({
    href: a.getAttribute('href'), title: a.querySelector('.title').textContent,
    img: a.querySelector('img').complete && a.querySelector('img').naturalWidth > 0,
  })));
  check(cards.map((c) => c.href.slice(1, -1)).sort().join() === inArcade.join(), 'arcade: one card per game, and only games', cards.map((c) => c.href).join(' '));
  check(cards.every((c) => /^\/[\w-]+\/$/.test(c.href)), 'cards link to /<folder>/');
  // Covers further down load lazily: ask for them all now, then wait.
  await page.$$eval('img[loading="lazy"]', (els) => els.forEach((i) => (i.loading = 'eager')));
  await page.waitForFunction(() => [...document.images].every((i) => i.complete));
  const imgs = await page.$$eval('.card img', (els) => els.map((i) => i.naturalWidth));
  check(imgs.every((w) => w > 0), 'all cover images load (incl. generated placeholder)', imgs.join(','));
  check(cards.some((c) => c.title === 'Check Placeholder'), 'game without a cover still gets a card');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/arcade-desktop.png` });

  // Keyboard: arrows move focus between cards, Enter launches.
  await page.keyboard.press('ArrowRight');
  const f1 = await page.evaluate(() => document.activeElement.getAttribute('href'));
  await page.keyboard.press('ArrowRight');
  const f2 = await page.evaluate(() => document.activeElement.getAttribute('href'));
  check(f1 === cards[0].href && f2 === cards[1].href, 'arrow keys move between cards', `${f1} -> ${f2}`);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/arcade-selected.png` });
  // Two columns: down from the first card lands on the third.
  await page.setViewportSize({ width: 760, height: 800 });
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowDown');
  const f3 = await page.evaluate(() => document.activeElement.getAttribute('href'));
  check(f3 === cards[2].href, 'arrow down moves to the card below', f3);
  await page.keyboard.press('ArrowUp');
  const f4 = await page.evaluate(() => document.activeElement.getAttribute('href'));
  check(f4 === cards[0].href, 'arrow up moves back', f4);
  await page.setViewportSize({ width: 1280, height: 800 });

  await page.keyboard.press('Home');
  await Promise.all([page.waitForURL(`**${cards[0].href}`), page.keyboard.press('Enter')]);
  check(page.url().endsWith(cards[0].href), 'Enter launches the selected experience', new URL(page.url()).pathname);
  await page.waitForTimeout(600);
  check((await page.title()) === cards[0].title, 'experience page loads at its folder', await page.title());

  // Out of the arcade again.
  await page.goto(base + '/arcade/');
  await Promise.all([page.waitForURL(`${base}/`), page.click('.up')]);
  check(new URL(page.url()).pathname === '/', 'arcade: the link at the top goes back to the landing page');

  // Click path.
  await page.goto(base + '/arcade/');
  await Promise.all([page.waitForURL(`**${cards[1].href}`), page.click(`.card[href="${cards[1].href}"]`)]);
  check(page.url().endsWith(cards[1].href), 'clicking a card opens it', new URL(page.url()).pathname);

  // Folder URL without a trailing slash, and an unknown path.
  const noSlash = cards[1].href.slice(0, -1);
  await page.goto(base + noSlash);
  check(page.url().endsWith(cards[1].href), 'folder without trailing slash redirects', new URL(page.url()).pathname);
  // That's this script's own server; on Cloudflare the redirect and the 404
  // page come from the asset settings, so make sure those are what we test.
  const wrangler = await readFile(join(ROOT, 'wrangler.jsonc'), 'utf8');
  const setting = (key) => wrangler.match(new RegExp(`"${key}"\\s*:\\s*"([^"]+)"`))?.[1];
  check(setting('html_handling') === 'auto-trailing-slash' && setting('not_found_handling') === '404-page', 'Cloudflare serves folders with a trailing slash and the 404 page', `${setting('html_handling')}, ${setting('not_found_handling')}`);
  for (const icon of ['/favicon.ico', '/apple-touch-icon.png']) {
    const r = await page.goto(base + icon);
    const type = r.headers()['content-type'] || '';
    check(r.status() === 200 && !type.includes('html'), `root icon ${icon} is served`, `${r.status()} ${type}`);
  }
  const res = await page.goto(base + '/does-not-exist');
  check(res.status() === 404 && (await page.textContent('.about p')).includes('nothing at this address') && (await page.getAttribute('.about p a', 'href')) === '/', 'unknown path shows the 404 page');
  const deep = await page.goto(base + '/does/not/does-not-exist');
  check(deep.status() === 404 && await drawn(page), 'the 404 page works at any depth');
  await page.setViewportSize({ width: 390, height: 664 });
  check(await page.evaluate(() => document.querySelector('h1').getBoundingClientRect().height > 60), 'the 404 page shows its number on a phone');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/404.png` });
  await page.close();
}

// ------------------------------------------------------------------ the arcade: back button
// Playwright normally turns off the back/forward cache, which would make the
// back button reload the page and hide a stuck launch transition. Use a
// browser with it on, and make sure the page really came back from the cache.
const arcadeBack = async () => {
  const bf = await chromium.launch({ ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}), ignoreDefaultArgs: ['--disable-back-forward-cache'] });
  const page = await bf.newPage({ viewport: { width: 1280, height: 800 } });
  watch(page);
  // If the cache isn't used, Chromium says why.
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Page.enable');
  const notUsed = [];
  cdp.on('Page.backForwardCacheNotUsed', (e) => notUsed.push(...e.notRestoredExplanations.map((x) => x.reason)));
  await page.addInitScript(() => addEventListener('pageshow', (e) => (window.__persisted = e.persisted)));
  await page.goto(base + '/arcade/');
  const href = await page.getAttribute('.card', 'href');
  await page.keyboard.press('Home');
  await Promise.all([page.waitForURL(`**${href}`), page.keyboard.press('Enter')]);
  await page.waitForTimeout(800);
  await page.goBack({ waitUntil: 'commit' });
  await page.waitForTimeout(400);
  const state = () => page.evaluate(() => ({ persisted: window.__persisted, launching: document.body.classList.contains('launching'), wipe: getComputedStyle(document.querySelector('.wipe')).backgroundColor }));
  let back = await state();
  if (notUsed.includes('BackForwardCacheDisabledForDelegate')) {
    // This Chromium (Playwright's headless shell) has no back/forward cache at
    // all. Stage what a cached page looks like mid-launch and replay the
    // restore event instead.
    await page.evaluate(() => {
      document.body.classList.add('launching');
      document.querySelector('.card').classList.add('go');
      dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    });
    back = { ...(await state()), simulated: true };
  }
  check((back.persisted || back.simulated) && !back.launching && back.wipe === 'rgba(0, 0, 0, 0)', 'arcade: back button returns to a usable select screen (from the back/forward cache)', JSON.stringify({ ...back, notUsed }));
  await bf.close();
};

// ------------------------------------------------------------------ the arcade: phone
const arcadePhone = async (browser) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  watch(page);
  await page.goto(base + '/arcade/');
  // (On a phone innerWidth grows to fit wide content, so compare with the
  // layout width.)
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  check(!overflow, 'arcade: no horizontal scroll on phone');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/arcade-phone.png`, fullPage: true });
  const href = await page.getAttribute('.card', 'href');
  await Promise.all([page.waitForURL(`**${href}`), page.tap('.card')]);
  check(page.url().endsWith(href), 'tapping a card opens it', new URL(page.url()).pathname);
  await ctx.close();
};

// ------------------------------------------------------------------ the arcade: reduced motion
const arcadeStill = async (browser) => {
  const ctx = await browser.newContext({ viewport: { width: 1024, height: 700 }, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  watch(page);
  await page.goto(base + '/arcade/');
  const href = await page.getAttribute('.card', 'href');
  check(await opensStill(page, '.card', `**${href}`), 'arcade: reduced motion skips the launch animation');
  await ctx.close();
};

// None of those is much work, so they run together.
await Promise.all([arcadeBack(), together(landingStill, landingScroll, landingThrough, landingPictures, landingFlat, landingSound, landingUpset, landingEarly, landingSlow, arcadePhone, arcadeStill)]);

// ------------------------------------------------------------------ sound on phones
// Headless Chromium lets audio start anytime, which hides a classic phone bug:
// real phones only let an AudioContext start inside a finished tap (touchend,
// pointerup, click) or a key press, never on pointerdown or touchstart. This
// fakes that rule, taps every game twice and checks its sound actually starts.
const phoneSound = async (browser) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.addInitScript(() => {
    const Real = window.AudioContext || window.webkitAudioContext;
    if (!Real) return;
    window.__audio = [];
    let current = null;
    for (const type of ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'click', 'keydown', 'mousedown']) {
      window.addEventListener(type, (e) => {
        current = e;
        setTimeout(() => current === e && (current = null));
      }, true);
    }
    const allowed = (e) => !!e && (['pointerup', 'touchend', 'click', 'keydown', 'mousedown'].includes(e.type) || (e.type === 'pointerdown' && e.pointerType === 'mouse'));
    class PhoneAudioContext extends Real {
      constructor(...args) {
        super(...args);
        this.fakeState = 'suspended';
        window.__audio.push(this);
      }
      get state() {
        return this.fakeState;
      }
      resume() {
        if (!allowed(current)) return Promise.reject(new DOMException('The AudioContext was not allowed to start.', 'NotAllowedError'));
        this.fakeState = 'running';
        return super.resume();
      }
      suspend() {
        this.fakeState = 'suspended';
        return super.suspend();
      }
    }
    window.AudioContext = PhoneAudioContext;
    window.webkitAudioContext = PhoneAudioContext;
  });
  {
    const page = await ctx.newPage();
    await page.goto(`${base}/`);
    await drawn(page);
    await page.tap('#sound');
    await page.waitForTimeout(300);
    const states = await page.evaluate(() => (window.__audio || []).map((c) => c.state));
    check(states.join() === 'running' && (await page.getAttribute('#sound', 'aria-pressed')) === 'true', 'landing: sound starts from a phone tap', states.join());
    await page.close();
  }
  for (const p of await findProjects()) {
    const page = await ctx.newPage();
    await page.goto(`${base}/${p.slug}/`);
    await page.waitForTimeout(500);
    await page.touchscreen.tap(195, 460);
    await page.waitForTimeout(300);
    await page.touchscreen.tap(195, 460);
    await page.waitForTimeout(300);
    const states = await page.evaluate(() => (window.__audio || []).map((c) => c.state));
    if (states.length) check(states.includes('running'), `${p.slug}: sound starts from a phone tap`, states.join(','));
    await page.close();
  }
  await ctx.close();
};

// Board the crane through the arcade; exercise real input against its moving targets.
const craterCrane = async (browser) => {
  const page = await browser.newPage({ hasTouch: true, viewport: { width: 393, height: 696 } });
  watch(page);
  await page.goto(base + '/arcade/');
  check(await page.locator('.card[href="/signal-bloom/"]').count() === 0, 'retired game leaves the arcade');
  await page.locator('.card[href="/crater-crane/"]').tap();
  await page.waitForURL('**/crater-crane/');
  await page.addStyleTag({ content: 'html { font-size: 125% }' });
  // The clock below stops the page's own frames; this still waits for real ones. A tap straight after a
  // resize can land on the page as it was before, and be lost, until the new size has been drawn.
  await page.evaluate(() => {
    const next = requestAnimationFrame.bind(window);
    window.drawn = () => new Promise((done) => next(() => next(done)));
  });
  const resize = async (size) => {
    await page.setViewportSize(size);
    await page.evaluate(() => window.drawn());
  };
  await page.clock.install();
  await page.clock.pauseAt(new Date(Date.now() + 1500));
  const tapYard = async () => {
    const yard = await page.locator('#game').boundingBox();
    await page.touchscreen.tap(yard.x + yard.width / 2, yard.y + yard.height / 2);
  };
  const tapAction = async () => {
    const rect = await page.locator('#action').boundingBox();
    await page.touchscreen.tap(rect.x + rect.width/2, rect.y + rect.height/2);
  };
  const portraitLayout = await page.evaluate(() => {
    const yard = document.querySelector('#game').getBoundingClientRect();
    const controls = document.querySelector('#action').getBoundingClientRect();
    return yard.height > innerHeight*.65 && controls.height >= 48 &&
      controls.bottom <= innerHeight && controls.top > innerHeight*.72 && document.documentElement.scrollWidth <= innerWidth;
  });
  check(portraitLayout, 'portrait yard fills the phone with reachable controls at larger text');
  await tapYard();
  await page.clock.runFor(16);
  let frames = 0;
  const advance = async count => {
    await page.clock.runFor(count * 16);
    frames += count;
  };
  const align = async predicate => {
    let count = 0;
    while (count < 900 && !predicate((frames + count) * .016)) count++;
    if (count === 900) throw new Error('Crane cannot reach target');
    if (count) await advance(count);
  };
  // A hot core that lands on the outer deck misses. That same offset earns
  // one load for a crate. A centered core earns two and advances the crane speed.
  const contracts = [
    { loads: 0, bin: 107, offset: 11, message: 'missed the center' },
    { loads: 0, bin: 52, offset: 11, message: 'Freight received' },
    { loads: 1, bin: 160, offset: 0, message: 'Two loads' },
    { loads: 3, bin: 160, offset: 0, message: 'Shift complete' },
  ];
  for (const contract of contracts) {
    if (contract.loads === 1) {
      await resize({width: 844, height: 390});
    } else if (contract.loads === 3) {
      await resize({width: 1280, height: 800});
      const desktop = await page.locator('#game').boundingBox();
      check(Math.abs(desktop.width/desktop.height - 16/9) < .01, 'desktop keeps its wide yard');
    }
    const hook = t => 158 + 126 * Math.sin(t * (.95 + contract.loads * .09));
    await align(t => Math.abs(hook(t) - contract.bin) < 2);
    if (contract.loads === 3) await page.keyboard.press('Space');
    else await tapAction();
    await advance(48);
    check(await page.locator('#action').textContent() === 'Release cell', 'hoist brings the cell to the magnet');
    await align(t => Math.abs(hook(t) - (236 + 48 * Math.sin((t + .48) * 1.25)) - contract.offset) < 1);
    await tapYard();
    await advance(32);
    if (contract.message === 'Two loads') {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      // Exercise both modes at precisely the same contact frame.
      const reduced = await page.evaluate(async () => {
        const { draw } = await import('/crater-crane/art.js');
        const { newShift } = await import('/crater-crane/shift.js');
        const s = newShift();
        s.time = .2;
        s.event = { kind: 'land', credit: 2, x: 200, time: 0 };
        const c = document.createElement('canvas');
        c.width = 320; c.height = 180;
        const g = c.getContext('2d');
        draw(g, s, false, false, false);
        const particles = c.toDataURL();
        draw(g, s, false, false, matchMedia('(prefers-reduced-motion: reduce)').matches);
        return particles !== c.toDataURL();
      });
      check(reduced, 'reduced motion uses a distinct static landing payoff');
    }
    check((await page.locator('#status').innerText()).includes(contract.message), 'delivery outcome: ' + contract.message);
  }
  check((await page.locator('#status').textContent()).includes('Shift complete'), 'four loads complete a shift');
  await page.locator('#action').dispatchEvent('click');
  await page.keyboard.press('KeyP');
  check(await page.locator('#action').isDisabled(), 'new shift pauses');
  await page.keyboard.press('KeyP');
  await page.evaluate(() => {
    window.padButton = { pressed: false };
    Object.defineProperty(navigator, 'getGamepads', { value: () => [{ buttons: [window.padButton] }] });
  });
  for (let miss = 0; miss < 3; miss++) {
    await page.evaluate(() => { window.padButton.pressed = true; });
    await advance(1);
    await page.evaluate(() => { window.padButton.pressed = false; });
    await advance(25);
  }
  check((await page.locator('#status').innerText()).includes('Shift over'), 'three missed gamepad grabs end the shift');
  await page.goto(base + '/signal-bloom/');
  await page.waitForURL('**/crater-crane/');
  check(await page.title() === 'Crater Crane', 'old bookmarks open Crater Crane');
  await page.close();
};

// ------------------------------------------------------------------ phone gestures
// iOS Safari ignores user-scalable=no, so double-tapping a button or a gap in
// the controls zooms the page unless touch-action says otherwise, and a long
// press or double tap selects text (even visually hidden text) unless
// user-select is off. Headless Chromium doesn't zoom or select, so this reads
// the computed styles instead: every element in every game must be covered by
// a touch-action other than auto, and nothing but text fields may be selectable.
const phoneGestures = async (browser) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  for (const p of await findProjects()) {
    const page = await ctx.newPage();
    await page.goto(`${base}/${p.slug}/`);
    await page.waitForTimeout(300);
    const bad = await page.evaluate(() => {
      const zoomable = new Set(), selectable = new Set();
      const name = (el) => el.tagName.toLowerCase() + (el.id ? `#${el.id}` : '') + (el.classList.length ? `.${[...el.classList].join('.')}` : '');
      const scrolls = (el) => /(auto|scroll)/.test(getComputedStyle(el).overflowY + getComputedStyle(el).overflowX) || el === document.documentElement;
      for (const el of [document.documentElement, ...document.querySelectorAll('body, body *')]) {
        if (['SCRIPT', 'STYLE', 'TITLE', 'META', 'LINK'].includes(el.tagName)) continue;
        // touch-action applies as the intersection up to the nearest scroll container.
        let covered = false;
        for (let a = el; a; a = a.parentElement) {
          if (getComputedStyle(a).touchAction !== 'auto') {
            covered = true;
            break;
          }
          if (a !== el && scrolls(a)) break;
        }
        if (!covered) zoomable.add(name(el));
        const cs = getComputedStyle(el);
        const text = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
        if (text && !['INPUT', 'TEXTAREA'].includes(el.tagName) && (cs.userSelect ?? cs.webkitUserSelect) !== 'none' && cs.webkitUserSelect !== 'none') selectable.add(name(el));
      }
      return { zoomable: [...zoomable].slice(0, 6), selectable: [...selectable].slice(0, 6) };
    });
    check(!bad.zoomable.length, `${p.slug}: double-tap can't zoom anywhere`, bad.zoomable.join(' '));
    check(!bad.selectable.length, `${p.slug}: no stray text selection on long press`, bad.selectable.join(' '));
    const pinch = await page.evaluate(() => {
      const e = new Event('gesturestart', { cancelable: true });
      document.dispatchEvent(e);
      return e.defaultPrevented;
    });
    check(pinch, `${p.slug}: pinch-zoom is blocked on iOS`);
    await page.close();
  }
  await ctx.close();
};

// ------------------------------------------------------------------ edge to edge
// iPhones show the page behind the status bar and Safari's toolbars, outside
// the area a game's canvas fills. Each game's bleed.js paints strips just
// past the top and bottom of the screen in its canvas's edge colours, and
// keeps the page background in step with them. No theme-color, so Safari's
// bars stay see-through instead of solid.
const edgeToEdge = async (browser) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  {
    // The arcade: its own background runs behind the bars as it scrolls.
    const page = await ctx.newPage();
    await page.goto(`${base}/arcade/`);
    const home = await page.evaluate(() => ({
      theme: !!document.querySelector('meta[name="theme-color"]'),
      html: getComputedStyle(document.documentElement).backgroundImage + getComputedStyle(document.documentElement).backgroundColor,
      body: getComputedStyle(document.body).backgroundColor,
      height: document.documentElement.scrollHeight - document.querySelector('footer').getBoundingClientRect().bottom - scrollY,
    }));
    // Safari fills the strip behind the clock with the page's base colour (black
    // if there's none): it should match the purple at the top of the glow.
    check(!home.theme && home.html === 'nonergba(0, 0, 0, 0)' && home.body === 'rgb(20, 19, 65)', 'arcade: the strip behind the clock matches the top of the page', JSON.stringify(home));
    check(home.height < 40, 'arcade: nothing scrolls on past the footer', `${Math.round(home.height)} px`);
    await page.close();
  }
  {
    // The landing page: the wall fades to exactly the page's colour at its top edge, and carries on past both ends
    // of the window, so there's concrete behind Safari's bars.
    const page = await ctx.newPage();
    await page.goto(`${base}/`);
    await drawn(page);
    await page.waitForTimeout(1200);
    const body = await page.evaluate(() => getComputedStyle(document.body).backgroundColor.match(/\d+/g).map(Number));
    const edge = await colourAt(page, 150, 0);
    check(edge.every((v, i) => Math.abs(v - body[i]) < 8), 'landing: the strip behind the clock matches the top of the page', `${edge} / ${body}`);
    await page.evaluate(() => scrollTo({ top: 400, behavior: 'instant' }));
    await page.waitForTimeout(600);
    const r = await page.evaluate(() => {
      const b = document.querySelector('#night').getBoundingClientRect();
      return { theme: !!document.querySelector('meta[name="theme-color"]'), html: getComputedStyle(document.documentElement).backgroundColor, above: -b.top, below: b.bottom - innerHeight };
    });
    check(!r.theme && r.html === 'rgba(0, 0, 0, 0)' && r.above >= 100 && r.below >= 100, 'landing: the wall carries on behind the bars', JSON.stringify(r));
    await page.close();
  }
  for (const p of await findProjects()) {
    const page = await ctx.newPage();
    await page.goto(`${base}/${p.slug}/`);
    if (!(await page.$('canvas#game'))) {
      await page.close();
      continue;
    }
    await page.waitForTimeout(1500);
    const look = () => {
      const top = document.querySelector('.bleed-top'), bottom = document.querySelector('.bleed-bottom');
      if (!top || !bottom) return null;
      const rgb = (c) => c.getContext('2d').getImageData(c.width >> 1, 0, 1, 1).data.slice(0, 3).join(',');
      const game = document.getElementById('game');
      const g = document.createElement('canvas');
      g.width = 1;
      g.height = 1;
      g.getContext('2d').drawImage(game, game.width >> 1, 0, 1, 1, 0, 0, 1, 1);
      return {
        outside: top.getBoundingClientRect().top < -100 && bottom.getBoundingClientRect().bottom > innerHeight + 100 && getComputedStyle(document.body).backgroundColor === 'rgba(0, 0, 0, 0)',
        painted: rgb(top) !== '0,0,0' || rgb(g) === '0,0,0',
        root: getComputedStyle(document.documentElement).backgroundImage.includes('gradient'),
        seeThrough: !document.querySelector('meta[name="theme-color"]'),
      };
    };
    // On a busy machine it can take longer than that, so give it until it's right. One that never is still fails below.
    await page.waitForFunction(`Object.values((${look})() ?? { missing: false }).every(Boolean)`).catch(() => {});
    const r = await page.evaluate(look);
    check(r && r.outside && r.painted, `${p.slug}: the backdrop carries on past the top and bottom of the screen`, JSON.stringify(r));
    check(r && r.root && r.seeThrough, `${p.slug}: the page colour follows the game's edges, and Safari's bars stay see-through`, JSON.stringify(r));
    await page.close();
  }
  await ctx.close();
};

// None of these four depends on another, or on how fast the machine is, so they run together.
await together(phoneSound, craterCrane, phoneGestures, edgeToEdge);

check(errors.length === 0, 'no console errors', errors.join(' | '));

await browser.close();
server.close();
// Rebuild without the throwaway project so dist/ matches the repo.
execFileSync('node', ['build.mjs'], { cwd: ROOT, stdio: 'ignore' });
console.log(failures ? `\n${failures} check(s) failed` : '\nAll site checks passed');
process.exit(failures ? 1 : 0);
