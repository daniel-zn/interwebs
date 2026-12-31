// Builds the site served at interwebs.danielzn.com.
//
// Every top-level folder with an index.html is a project. It is copied to
// dist/<folder>/, so it is served at /<folder>/, without dev-only files (tests,
// tooling, package manifests). Two pages lead to them:
//
//   /          the landing page, a street of screens at night (_site/web/): everything on the site
//   /arcade/   the "select an experience" screen (_site/arcade/): a title card per game
//
// Games go in the arcade; anything else gets a screen of its own after it, and so
// does a game that asks for one. Both
// are generated from each project's index.html:
//
//   <title>                          card title
//   <meta name="description">        card blurb
//   <meta name="theme-color">        card accent (or <meta name="interwebs:accent">)
//   <meta name="interwebs:kind">     small label, e.g. "Walk" (default "Experience"); "Game" is the arcade
//   <meta name="interwebs:landing">  "yes": a game that gets its own screen on the landing page as well
//   <meta name="interwebs:order">    optional sort order (lower first)
//   cover.png / .webp / .jpg / .svg  card art (16:9); `npm run covers` captures one.
//                                    Without it the card gets a generated pixel cover.
//
// Projects mounted from their own repo and Worker (_mounts/mounts.json) are listed too.

import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { basename, join, relative, sep } from 'node:path';
import { findMounts, findProjects, NAMED, ROOT, sortProjects } from './scripts/lib.mjs';
import { iconIco, iconPng, iconSvgDataUri } from './scripts/icons.mjs';
import { pixelText } from './scripts/pixelfont.mjs';
import { cast } from './_site/web/letters.js';

const OUT = join(ROOT, 'dist');
const SITE = 'interwebs.danielzn.com';
const ARCADE = 'arcade', ARCADE_KIND = 'Game';
const WEB_MODULES = ['figures.js', 'letters.js', 'night.js', 'sound.js'];

// Dev-only files and folders at the top of a project, skipped when copying it
// (a project's own src/scripts/ or img/tools/ are published as normal).
// Dotfiles are skipped everywhere.
const EXCLUDE = new Set([
  'node_modules', 'tests', 'test-results', 'scripts', 'tools',
  'package.json', 'package-lock.json', 'eslint.config.js', 'README.md', 'AGENTS.md',
]);
const publish = (dir) => (src) => {
  const rel = relative(dir, src);
  return !basename(src).startsWith('.') && !(rel && !rel.includes(sep) && EXCLUDE.has(rel));
};

const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[c]);

const isColor = (c) => /^#[0-9a-f]{3,8}$/i.test(c);

// Accents that are too dark to read against the page fall back to a palette colour.
function accentFor(project, i) {
  const fallback = ['#7ff4ff', '#f3c252', '#e38bc4', '#8fcf78', '#ff9b6a'][i % 5];
  const c = project.accent;
  if (!isColor(c)) return fallback;
  const hex = c.length === 4 ? c.slice(1).split('').map((x) => x + x).join('') : c.slice(1, 7);
  const [r, g, b] = [0, 2, 4].map((k) => parseInt(hex.slice(k, k + 2), 16));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 90 ? fallback : c;
}

function logoSvg(text, label) {
  const { path, width } = pixelText(text);
  return `<svg viewBox="-1 -1 ${width + 3} 8" role="img" aria-label="${escapeHtml(label)}">
      <defs><linearGradient id="lg" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#fff6d6"/><stop offset=".55" stop-color="#fff6d6"/><stop offset=".56" stop-color="#7ff4ff"/><stop offset="1" stop-color="#7ff4ff"/>
      </linearGradient></defs>
      <path d="${path}" fill="#3b2a78" transform="translate(1 1)"/>
      <path d="${path}" fill="url(#lg)"/>
    </svg>`;
}

/** A generated pixel cover for projects without cover art: stars, a planet, the title. */
function placeholderCover(project, accent) {
  let seed = 0;
  for (const ch of project.slug) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const W = 160, H = 90;
  let stars = '';
  for (let i = 0; i < 70; i++) stars += `M${Math.floor(rnd() * W)} ${Math.floor(rnd() * H)}h1v1h-1z`;
  const px = 30 + Math.floor(rnd() * 100), py = 18 + Math.floor(rnd() * 20), r = 9 + Math.floor(rnd() * 6);
  const words = project.title.toUpperCase().split(/\s+/);
  const lines = [];
  for (const w of words) {
    const lastLine = lines[lines.length - 1];
    if (lastLine && (lastLine + ' ' + w).length <= 12) lines[lines.length - 1] = `${lastLine} ${w}`;
    else lines.push(w.slice(0, 12));
  }
  const text = lines.slice(0, 2).map((line, i) => {
    const t = pixelText(line);
    const x = Math.round((W - t.width * 2) / 2);
    const y = 50 + i * 14;
    return `<path d="${t.path}" transform="translate(${x + 1} ${y + 1}) scale(2)" fill="#07081a"/><path d="${t.path}" transform="translate(${x} ${y}) scale(2)" fill="#fff6d6"/>`;
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W * 6}" height="${H * 6}" viewBox="0 0 ${W} ${H}" shape-rendering="crispEdges">
<rect width="${W}" height="${H}" fill="#0d1030"/>
<path d="${stars}" fill="#8e97cf"/>
<circle cx="${px}" cy="${py}" r="${r}" fill="${accent}" opacity=".85"/>
<circle cx="${px - 3}" cy="${py - 3}" r="${r - 4}" fill="#ffffff" opacity=".18"/>
<rect x="${px - r - 7}" y="${py}" width="${2 * r + 14}" height="1" fill="#eef1f6" opacity=".6"/>
${text}
</svg>
`;
}

/** The head both pages share. */
const HEAD = ({ title, description, image, scheme }) => `  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="color-scheme" content="${scheme}">
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(description)}">
  <meta property="og:title" content="${escapeHtml(title)}">
  <meta property="og:description" content="${escapeHtml(description)}">
  <meta property="og:image" content="https://${SITE}${image}">
  <link rel="icon" href="/favicon.ico" sizes="16x16 32x32 48x48">
  <link rel="icon" type="image/svg+xml" href="${iconSvgDataUri()}">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png">`;

function arcadePage({ title, description, image, body }) {
  return `<!doctype html>
<html lang="en">
<head>
${HEAD({ title, description, image, scheme: 'dark' })}
  <link rel="stylesheet" href="arcade.css">
</head>
<body>
  <canvas id="sky" aria-hidden="true"></canvas>
  <div class="scanlines" aria-hidden="true"></div>
${body}
  <div class="wipe" aria-hidden="true"></div>
  <script type="module" src="arcade.js"></script>
</body>
</html>
`;
}

const path = (loops) => loops.map((l) => `M${l.map(([x, y]) => `${+x.toFixed(4)} ${+y.toFixed(4)}`).join('L')}Z`).join('');

/** A word in the site's own letters: the outline that web.js bends neon round. */
const sign = (word) => {
  const { height, letters } = cast(word);
  return `<svg data-word="${word}" viewBox="0 0 1 ${+height.toFixed(4)}" aria-hidden="true"><path d="${letters.map((l) => path(l.loops.map((loop) => loop.map(([x, y]) => [l.x + x * l.size, l.y + y * l.size])))).join('')}"/></svg>`;
};

const SOUND = `
    <button id="sound" type="button" aria-pressed="false" aria-label="Sound" title="Sound"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9v6h4l6 5V4L7 9z"/><path class="on" d="M16.500 8.500a5 5 0 0 1 0 7M19 5.500a9 9 0 0 1 0 13"/><path class="off" d="M16.500 9.500l5 5m0-5l-5 5"/></svg></button>`;

// Root paths, because the 404 page is served at any depth.
function webPage({ title, description, word, about, body }) {
  return `<!doctype html>
<html lang="en">
<head>
${HEAD({ title, description, image: '/_web/card.jpg', scheme: 'dark' })}
  <link rel="preload" href="/_web/fonts/chakra-petch-700.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="preload" href="/_web/fonts/chakra-petch-500.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="/_web/web.css">
${WEB_MODULES.map((f) => `  <link rel="modulepreload" href="/_web/${f}">`).join('\n')}
</head>
<body>
  <div class="stage" aria-hidden="true"><canvas id="night"></canvas></div>
  <header class="top">
    <h1 aria-label="${word.toLowerCase()}">${sign(word)}</h1>
    <div class="about">
${about}
    </div>${SOUND}
  </header>
  <main>
${body}
  </main>
  <script type="module" src="/_web/web.js"></script>
</body>
</html>
`;
}

// ------------------------------------------------------------------ build
const projects = await findProjects();
const mounts = await findMounts();
const listed = sortProjects([...projects, ...mounts.filter((m) => m.card)]);
const games = listed.filter((p) => p.kind === ARCADE_KIND);
const loose = listed.filter((p) => p.kind !== ARCADE_KIND || p.landing);
for (const { slug } of [...projects, ...mounts]) {
  if (slug === ARCADE) throw new Error(`"${ARCADE}/" is the arcade's own address: rename that folder.`);
}

await rm(OUT, { recursive: true, force: true });
// Bookmarks to the retired game keep working without a second arcade card.
await mkdir(join(OUT, 'signal-bloom'), { recursive: true });
await writeFile(join(OUT, 'signal-bloom', 'index.html'), `<!doctype html>
<html lang="en"><meta charset="utf-8"><title>Crater Crane</title>
<meta http-equiv="refresh" content="0;url=../crater-crane/">
<a href="../crater-crane/">Play Crater Crane</a></html>`);

for (const { slug } of projects) {
  await cp(join(ROOT, slug), join(OUT, slug), { recursive: true, filter: publish(join(ROOT, slug)) });
}
await cp(join(ROOT, '_site', 'arcade'), join(OUT, ARCADE), { recursive: true });
await cp(join(ROOT, '_site', 'web'), join(OUT, '_web'), { recursive: true });
// Root icons: browsers that skip a page's SVG icon (Safari, notably) ask for these.
await writeFile(join(OUT, 'favicon.ico'), iconIco());
await writeFile(join(OUT, 'apple-touch-icon.png'), iconPng(180));
await writeFile(join(OUT, 'apple-touch-icon-precomposed.png'), iconPng(180));

// Everything listed needs a picture: its own, its mount's, or a generated one.
await mkdir(join(OUT, '_covers'), { recursive: true });
for (const [i, p] of listed.entries()) {
  p.accent = accentFor(p, i);
  if (p.cover) p.image = `/${p.slug}/${p.cover}`;
  else if (p.coverFile) {
    await cp(join(ROOT, '_mounts', p.coverFile), join(OUT, '_covers', p.coverFile));
    p.image = `/_covers/${p.coverFile}`;
  } else {
    await writeFile(join(OUT, '_covers', `${p.slug}.svg`), placeholderCover(p, p.accent));
    p.image = `/_covers/${p.slug}.svg`;
  }
}

// ------------------------------------------------------------------ the arcade
const cards = games.map((p, i) => `      <li>
        <a class="card" href="/${p.slug}/" style="--accent:${p.accent}">
          <span class="shot"><img src="${p.image}" alt="" width="400" height="225" loading="${i < 6 ? 'eager' : 'lazy'}" decoding="async"><span class="num" aria-hidden="true">${String(i + 1).padStart(2, '0')}</span></span>
          <span class="body">
            <span class="kind">${escapeHtml(p.kind)}</span>
            <span class="title">${escapeHtml(p.title)}</span>
            ${p.description ? `<span class="desc">${escapeHtml(p.description)}</span>` : ''}
            <span class="play" aria-hidden="true"><b>▶</b>Press start</span>
          </span>
        </a>
      </li>`);
const count = `${games.length} ${games.length === 1 ? 'game' : 'games'}`;
await writeFile(join(OUT, ARCADE, 'index.html'), arcadePage({
  title: 'Arcade · interwebs',
  description: `Small games by Daniel. ${count}. Select an experience.`,
  image: `/${ARCADE}/cover.png`,
  body: `  <header class="top">
    <a class="up" href="/"><b aria-hidden="true">◀</b> interwebs</a>
    <h1 class="logo">${logoSvg('ARCADE', 'Arcade')}</h1>
    <p class="tagline">Select an experience<span class="cursor" aria-hidden="true">_</span></p>
  </header>
  <main>
${games.length
    ? `    <ul class="grid${games.length < 3 ? ' few' : ''}" aria-label="Experiences">
${cards.join('\n')}
    </ul>`
    : '    <p class="empty">Nothing here yet. Add a folder with an index.html.</p>'}
  </main>
  <footer>
    <p class="hint-keys"><kbd>←</kbd> <kbd>→</kbd> <kbd>↑</kbd> <kbd>↓</kbd> choose · <kbd>Enter</kbd> start · gamepad works too</p>
    <p class="hint-touch">Tap a card to start</p>
    <p>${count}</p>
  </footer>`,
}));

// ------------------------------------------------------------------ the landing page
const number = (n) => ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'][n] ?? String(n);
const listOf = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);

/** What something is, in a line: the first sentence it says about itself, after its kind if it doesn't say what it is ("A …"). */
function whatItIs({ kind, description }) {
  const line = description.match(/^.+?[.!?](?=\s|$)/)?.[0] ?? description;
  if (/^an? /i.test(line) || line.toLowerCase().includes(kind.toLowerCase())) return line;
  return `${/^[aeiou]/i.test(kind) ? 'An' : 'A'} ${kind.toLowerCase()}. ${line}`.trim();
}
const some = games.length > NAMED ? [...games.slice(0, NAMED - 1).map((p) => p.title), `${games.length - NAMED + 1} more`] : games.map((p) => p.title);
const places = [
  {
    slug: ARCADE, title: 'The arcade', ground: '#141341', image: `/${ARCADE}/sign.jpg`, more: games.map((p) => p.image),
    line: `${number(games.length)} small ${games.length === 1 ? 'game' : 'games'}: ${listOf(some.map((name) => `<i>${escapeHtml(name)}</i>`))}.`,
  },
  ...loose.map((p) => ({ ...p, line: escapeHtml(whatItIs(p)) })),
];
const place = (p, i) => `    <a class="place" href="/${p.slug}/" data-id="${p.slug}"${p.ground ? ` data-ground="${p.ground}"` : ''}${p.more ? ` data-more="${escapeHtml(JSON.stringify(p.more))}"` : ''}>
      <div class="words">
        <h2>${escapeHtml(p.title)}</h2>
        <p>${p.line}</p>
      </div>
      <span class="screen"><img src="${p.image}" alt="" decoding="async"${i > 1 ? ' loading="lazy"' : ''}></span>
    </a>`;

await writeFile(join(OUT, 'index.html'), webPage({
  title: 'interwebs',
  description: 'Small games, walks and other ideas by Daniel.',
  word: 'INTERWEBS',
  about: `      <p>Small games, walks and other ideas by <a href="https://danielzn.com/">Daniel</a>.</p>
      <nav class="place-list" aria-label="Places">${places.map((p) => `<a href="/${p.slug}/">${escapeHtml(p.title)}</a>`).join(' ')}</nav>`,
  body: places.map(place).join('\n'),
}));
await writeFile(join(OUT, '404.html'), webPage({
  title: 'Nothing here · interwebs',
  description: 'Nothing lives at this address.',
  word: '404',
  about: '      <p>There’s nothing at this address.</p>\n      <p><a href="/">Back to the front page</a></p>',
  body: '',
}));

// Guard against publishing an HTML file from a project that links outside its folder.
for (const { slug } of projects) {
  const html = await readFile(join(OUT, slug, 'index.html'), 'utf8');
  const rootRefs = [...html.matchAll(/(?:src|href)="(\/[^/"][^"]*)"/g)].map((m) => m[1]);
  if (rootRefs.length) console.warn(`warning: ${slug}/index.html uses root paths (${rootRefs.join(', ')}); use relative paths.`);
}

console.log(`Built ${projects.length} project(s): ${projects.map((p) => p.slug).join(', ')}; mounted: ${mounts.map((m) => m.slug).join(', ') || 'none'}`);
