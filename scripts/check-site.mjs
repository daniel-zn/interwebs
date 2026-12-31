// Builds the site and checks it in headless Chromium, serving dist/ the way the
// Cloudflare config does (auto trailing slash, custom 404 page): the landing page
// (the web, at /), the arcade (/arcade/), and what every project has to get right.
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
import { ROOT, findMounts, findProjects } from './lib.mjs';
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
// What should be listed where: games in the arcade, everything on the web.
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
const errors = [];
const watch = (page) => {
  page.on('pageerror', (e) => errors.push(e.message));
  // Only the deliberate request for a missing page may log a failed load;
  // anything else (a broken script, style or image) counts.
  page.on('console', (m) => m.type() === 'error' && !(m.location()?.url || '').endsWith('/does-not-exist') && errors.push(`${m.text()} ${m.location()?.url || ''}`));
};

// ------------------------------------------------------------------ the web
// The landing page draws itself with WebGL and lays real links over what it draws.
const woven = (page, word) => page.waitForFunction((w) => document.documentElement.dataset.woven === w, word, { timeout: 5000 }).then(() => true, () => false);
const drawn = (page) => page.waitForSelector('html.gl.drawn', { state: 'attached', timeout: 10000 }).then(() => true, () => false);
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  watch(page);
  await page.goto(base + '/');
  check(await drawn(page), 'web: the scene is drawn');
  const rows = await page.$$eval('.row', (els) => els.map((a) => ({ slug: a.dataset.id, href: a.getAttribute('href'), name: a.querySelector('b').textContent })));
  check(rows.filter((r) => r.slug !== 'arcade').map((r) => r.slug).sort().join() === onWeb.join(), 'web: the index lists the arcade and everything else on the site', rows.map((r) => r.slug).join(' '));
  check(rows.every((r) => r.href === `/${r.slug}/`) && rows.some((r) => r.name === 'Check & Loose'), 'web: rows link to /<folder>/');
  const lamps = await page.$$eval('.lamp', (els) => els.map((a) => [a.dataset.id, a.classList.contains('place')]));
  check(lamps.filter(([, place]) => place).map(([id]) => id).sort().join() === ['arcade', ...onWeb.filter((s) => !inArcade.includes(s))].slice(0, 5).sort().join(), 'web: the arcade and everything outside it hang as big lamps', lamps.map((d) => d[0]).join(' '));
  check(await page.waitForFunction(() => [...document.querySelectorAll('.row img')].every((i) => i.complete && i.naturalWidth && i.dataset.on), null, { timeout: 8000 }).then(() => true, () => false), 'web: every picture loads into its lamp');
  const lost = await page.$$eval('.bar nav a', (els) => els.map((a) => a.getAttribute('href')).filter((h) => h[0] === '#' && !document.querySelector(h)));
  check(!lost.length, 'web: the menu only points at places that exist', lost.join(' '));
  check(await woven(page, 'INTERWEBS'), 'web: the name of the site is woven in');
  if (SHOTS) {
    await page.waitForTimeout(5000);
    await page.screenshot({ path: `${SHOTS}/web-desktop.png` });
  }
  await page.hover('.lamp[data-id="pac-man"]');
  check(await woven(page, 'Pac-Man') && (await page.textContent('#caption')).startsWith('The arcade classic'), 'web: pointing at a lamp weaves its name and says what it is');
  await page.mouse.move(640, 420);
  check(await woven(page, 'INTERWEBS'), 'web: looking away weaves the site back');

  // Hiding the spider lasts.
  await page.click('#spider');
  await page.reload();
  check((await page.textContent('#spider')) === 'Call the spider back', 'web: hiding the spider is remembered');
  await page.click('#spider');

  // Keyboard: left and right pick lamps, Enter dives in.
  await page.evaluate(() => document.activeElement.blur());
  await page.keyboard.press('ArrowRight');
  const first = await page.evaluate(() => document.activeElement.dataset.id);
  await page.keyboard.press('ArrowRight');
  const second = await page.evaluate(() => document.activeElement.dataset.id);
  check(first === 'arcade' && second && second !== first, 'web: arrow keys pick lamps', `${first} -> ${second}`);
  await Promise.all([page.waitForURL(`**/${second}/`), page.keyboard.press('Enter')]);
  check(true, 'web: Enter dives into the picked lamp', new URL(page.url()).pathname);

  await page.goto(base + '/');
  await drawn(page);
  await Promise.all([page.waitForURL('**/arcade/'), page.click('.lamp[data-id="arcade"]')]);
  check(await page.locator('.card').count() > 0, 'web: the arcade is one click away');

  // Coming back from the browser's cache mid-dive.
  await page.goto(base + '/');
  await drawn(page);
  await page.evaluate(() => {
    document.body.classList.add('launching');
    dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
  });
  check(!(await page.evaluate(() => document.body.classList.contains('launching'))), 'web: back button returns to a usable page');
  await page.close();
}
await Promise.all([[390, 664], [375, 553], [820, 1180], [1280, 640]].map(async ([w, h]) => {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: w < 1000, hasTouch: w < 1000 });
  const page = await ctx.newPage();
  watch(page);
  await page.goto(base + '/');
  await drawn(page);
  const at = `web at ${w}x${h}`;
  const r = await page.evaluate(() => {
    const boxes = [...document.querySelectorAll('.lamp, .lamp.place .name, .foot p, .switches, .bar')].map((el) => {
      const b = el.getBoundingClientRect();
      return { el: el.className || el.id || el.tagName, id: el.closest('[data-id]')?.dataset.id ?? '', x0: b.left, x1: b.right, y0: b.top, y1: b.bottom, round: el.matches('.lamp') };
    });
    const hits = [];
    boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => {
      if (a.id && a.id === b.id) return;
      // Lamps are round, everything else is a box.
      const mid = (c) => [(c.x0 + c.x1) / 2, (c.y0 + c.y1) / 2], near = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
      const [ball, box] = a.round ? [a, b] : [b, a], [x, y] = mid(ball), r = (ball.x1 - ball.x0) / 2;
      const over = a.round && b.round ? Math.hypot(x - mid(b)[0], y - mid(b)[1]) < r + (b.x1 - b.x0) / 2 - 2
        : ball.round ? Math.hypot(x - near(x, box.x0, box.x1), y - near(y, box.y0, box.y1)) < r - 2
          : Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 3 && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > 3;
      if (over) hits.push(`${a.id || a.el}/${b.id || b.el}`);
    }));
    return { hits, wide: document.documentElement.scrollWidth > document.documentElement.clientWidth, off: boxes.filter((b) => b.x0 < -1 || b.x1 > innerWidth + 1).map((b) => b.id || b.el) };
  });
  check(!r.wide && !r.off.length, `${at}: everything fits across`, r.off.join(' '));
  check(!r.hits.length, `${at}: no lamp, label or caption covers another`, r.hits.join(' '));
  if (SHOTS) {
    await page.waitForTimeout(3500);
    await page.screenshot({ path: `${SHOTS}/web-${w}x${h}.png` });
  }
  if (w === 390) {
    // A finger taps where the lamp is. page.tap() scrolls the page to retry, and can land mid-scroll on another lamp.
    const lamp = await page.locator('.lamp[data-id="arcade"]').boundingBox();
    await Promise.all([page.waitForURL('**/arcade/'), page.touchscreen.tap(lamp.x + lamp.width / 2, lamp.y + lamp.height / 2)]);
    check(true, `${at}: tapping a lamp opens it`);
  }
  await ctx.close();
}));
{
  const ctx = await browser.newContext({ viewport: { width: 1024, height: 700 }, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  watch(page);
  await page.goto(base + '/');
  await drawn(page);
  const t0 = Date.now();
  await Promise.all([page.waitForURL('**/arcade/', { waitUntil: 'commit' }), page.click('.lamp[data-id="arcade"]')]);
  check(Date.now() - t0 < 600, 'web: reduced motion goes straight there', `${Date.now() - t0} ms`);
  await ctx.close();
}
{
  // No WebGL2: a still picture and a plain list.
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    const real = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) { return type === 'webgl2' ? null : real.call(this, type, ...args); };
  });
  await page.goto(base + '/', { waitUntil: 'networkidle' });
  const r = await page.evaluate(() => ({
    gl: document.documentElement.classList.contains('gl'), title: getComputedStyle(document.querySelector('h1')).opacity,
    img: getComputedStyle(document.querySelector('.slot img')).opacity, still: getComputedStyle(document.body).backgroundImage.includes('still.jpg'),
  }));
  check(!r.gl && r.title === '1' && r.img === '1' && r.still, 'web: without WebGL the page is a picture and a list', JSON.stringify(r));
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/web-plain.png` });
  await Promise.all([page.waitForURL('**/arcade/'), page.click('.row[data-id="arcade"]')]);
  check(true, 'web: and its links work');
  await page.close();
}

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
  check(res.status() === 404 && (await page.textContent('.lost p')).includes('been caught at this address') && (await page.getAttribute('.lost a', 'href')) === '/', 'unknown path shows the 404 page');
  const deep = await page.goto(base + '/does/not/does-not-exist');
  check(deep.status() === 404 && await page.waitForFunction(() => document.documentElement.dataset.woven === '404', null, { timeout: 5000 }).then(() => true, () => false), 'the 404 page works at any depth, and weaves its number');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/404.png` });
  await page.close();
}

// ------------------------------------------------------------------ the arcade: back button
// Playwright normally turns off the back/forward cache, which would make the
// back button reload the page and hide a stuck launch transition. Use a
// browser with it on, and make sure the page really came back from the cache.
{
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
}

// ------------------------------------------------------------------ the arcade: phone
{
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
}

// ------------------------------------------------------------------ the arcade: reduced motion
{
  const ctx = await browser.newContext({ viewport: { width: 1024, height: 700 }, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  watch(page);
  await page.goto(base + '/arcade/');
  const href = await page.getAttribute('.card', 'href');
  const t0 = Date.now();
  await Promise.all([page.waitForURL(`**${href}`, { waitUntil: 'commit' }), page.click('.card')]);
  check(Date.now() - t0 < 450, 'arcade: reduced motion skips the launch animation', `${Date.now() - t0} ms`);
  await ctx.close();
}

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
    await page.tap('#sound');
    await page.waitForTimeout(300);
    const states = await page.evaluate(() => (window.__audio || []).map((c) => c.state));
    check(states.join() === 'running' && (await page.textContent('#sound')) === 'Sound on', 'web: sound starts from a phone tap', states.join(','));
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
    // The landing page: the drawn sky's top edge is exactly the page's colour, here and further down,
    // and its canvas reaches on behind Safari's toolbar.
    const page = await ctx.newPage();
    await page.goto(`${base}/`);
    await drawn(page);
    for (const y of [0, 900]) {
      await page.evaluate((top) => scrollTo({ top, behavior: 'instant' }), y);
      await page.waitForTimeout(1200);
      const body = await page.evaluate(() => getComputedStyle(document.body).backgroundColor.match(/\d+/g).map(Number));
      // Read the drawn edge back from a screenshot: the commonest colour along it, since the web's own wires
      // cross it here and there, in places that depend on how many lamps are hanging and how it's swaying.
      const shot = (await page.screenshot({ clip: { x: 0, y: 0, width: 390, height: 1 } })).toString('base64');
      const edge = await page.evaluate(async (data) => {
        const img = new Image();
        img.src = `data:image/png;base64,${data}`;
        await img.decode();
        const canvas = Object.assign(document.createElement('canvas'), { width: img.width, height: 1 }), c = canvas.getContext('2d');
        c.drawImage(img, 0, 0);
        const row = c.getImageData(0, 0, img.width, 1).data, seen = new Map();
        for (let x = 0; x < row.length; x += 4) seen.set(`${row.slice(x, x + 3)}`, (seen.get(`${row.slice(x, x + 3)}`) ?? 0) + 1);
        return [...seen].sort((a, b) => b[1] - a[1])[0][0].split(',').map(Number);
      }, shot);
      check(edge.every((v, i) => Math.abs(v - body[i]) < 8), `web: the strip behind the clock matches the top of the page, ${y} px down`, `${edge} / ${body}`);
    }
    const r = await page.evaluate(() => ({ theme: !!document.querySelector('meta[name="theme-color"]'), html: getComputedStyle(document.documentElement).backgroundColor, below: document.querySelector('#web').getBoundingClientRect().bottom - innerHeight }));
    check(!r.theme && r.html === 'rgba(0, 0, 0, 0)' && r.below >= 100, 'web: the sky carries on behind the bars', JSON.stringify(r));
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

// None of these four depends on another, or on how fast the machine is, so they run together. Each has its own
// browser: pages in the same one share a graphics process, and a heavy page in it holds up all the others.
await Promise.all([phoneSound, craterCrane, phoneGestures, edgeToEdge].map(async (part) => {
  const own = await launch();
  try {
    await part(own);
  } finally {
    await own.close();
  }
}));

check(errors.length === 0, 'no console errors', errors.join(' | '));

await browser.close();
server.close();
// Rebuild without the throwaway project so dist/ matches the repo.
execFileSync('node', ['build.mjs'], { cwd: ROOT, stdio: 'ignore' });
console.log(failures ? `\n${failures} check(s) failed` : '\nAll site checks passed');
process.exit(failures ? 1 : 0);
