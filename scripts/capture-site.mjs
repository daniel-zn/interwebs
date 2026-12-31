// Takes the pictures the site's own two pages need, from the pages themselves:
//
//   _site/arcade/cover.png   the arcade, as seen inside its lamp on the web
//   _site/web/card.jpg       the landing page, for link previews
//   _site/web/still.jpg      the city and the empty web, behind the landing page where there's no WebGL
//
//   npm run pictures         # after changing how either page looks
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { ROOT } from './lib.mjs';
import { serveDist } from './serve.mjs';

const build = () => execFileSync('node', ['build.mjs'], { cwd: ROOT, stdio: 'inherit' });
build();
const { base, server } = await serveDist();
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});

const arcade = await browser.newPage({ viewport: { width: 1040, height: 585 }, deviceScaleFactor: 1 });
await arcade.goto(`${base}/arcade/`, { waitUntil: 'networkidle' });
await arcade.keyboard.press('ArrowRight');
await arcade.keyboard.press('ArrowRight'); // the middle card
await arcade.waitForTimeout(500);
await arcade.screenshot({ path: join(ROOT, '_site', 'arcade', 'cover.png') });
await arcade.close();
build(); // the landing page shows that picture

const empty = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
await empty.route('**/empty', async (route) => {
  const res = await route.fetch();
  await route.fulfill({ response: res, status: 200, body: (await res.text()).replace('data-word="404"', 'data-word=""') });
});
await empty.addInitScript(() => localStorage.setItem('interwebs:spider', 'off'));
await empty.goto(`${base}/empty`, { waitUntil: 'networkidle' });
await empty.addStyleTag({ content: '.bar, main { visibility: hidden }' });
await empty.waitForTimeout(3000);
await empty.screenshot({ path: join(ROOT, '_site', 'web', 'still.jpg'), quality: 72 });
await empty.close();

const card = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await card.goto(base, { waitUntil: 'networkidle' });
await card.addStyleTag({ content: '.bar, .foot { visibility: hidden }' });
await card.waitForTimeout(7000);
await card.screenshot({ path: join(ROOT, '_site', 'web', 'card.jpg'), quality: 84 });

await browser.close();
server.close();
build();
