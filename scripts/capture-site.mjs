// Takes the pictures the site's own two pages need, from the pages themselves:
//
//   cover   _site/arcade/cover.png   the arcade, for its link previews
//   sign    _site/arcade/sign.jpg    its sign, for its screen on the landing page
//   card    _site/web/card.jpg       the landing page, for link previews
//
//   npm run pictures                 # after changing how either page looks
//   npm run pictures -- sign card    # just those
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { ROOT } from './lib.mjs';
import { serveDist } from './serve.mjs';

const only = process.argv.slice(2), wanted = (name) => !only.length || only.includes(name);
const build = () => execFileSync('node', ['build.mjs'], { cwd: ROOT, stdio: 'inherit' });
build();
const { base, server } = await serveDist();
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});

if (wanted('cover')) {
  const arcade = await browser.newPage({ viewport: { width: 1040, height: 585 }, deviceScaleFactor: 1 });
  await arcade.goto(`${base}/arcade/`, { waitUntil: 'networkidle' });
  await arcade.keyboard.press('ArrowRight');
  await arcade.keyboard.press('ArrowRight'); // the middle card
  await arcade.waitForTimeout(500);
  await arcade.screenshot({ path: join(ROOT, '_site', 'arcade', 'cover.png') });
}
if (wanted('sign')) {
  // On its own, in the middle of plenty of sky, so a screen of any shape can show it, and with that sky getting light
  // towards the bottom, to see people against.
  const sign = await browser.newPage({ viewport: { width: 1040, height: 1000 }, deviceScaleFactor: 1.6 });
  await sign.goto(`${base}/arcade/`, { waitUntil: 'networkidle' });
  await sign.addStyleTag({ content: '.up, .tagline, main, footer { visibility: hidden } body { background: linear-gradient(#0c1220 26%, #14303f 50%, #2b6470 66%, #6ba7a6 78%) fixed }' });
  await sign.locator('.top').evaluate((top) => {
    const { top: y, bottom } = top.querySelector('.logo svg').getBoundingClientRect();
    top.style.transform = `translateY(${innerHeight / 2 - (y + bottom) / 2}px)`;
  });
  await sign.waitForTimeout(300);
  await sign.screenshot({ path: join(ROOT, '_site', 'arcade', 'sign.jpg'), clip: { x: 220, y: 250, width: 600, height: 500 }, quality: 82 });
  build(); // the landing page shows that
}
if (wanted('card')) {
  const card = await browser.newPage({ viewport: { width: 1200, height: 630 }, reducedMotion: 'reduce' });
  await card.goto(base, { waitUntil: 'networkidle' });
  await card.waitForTimeout(2500);
  await card.screenshot({ path: join(ROOT, '_site', 'web', 'card.jpg'), quality: 84 });
}

await browser.close();
server.close();
build();
