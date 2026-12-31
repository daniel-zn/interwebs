// The landing page: a brass spider's web strung over a city of the future as 1939 saw it, with a lamp hanging from it
// for every place on the site. The page is real HTML (links laid over the lamps, and an index below); this draws the
// scene behind it, moves the links with it, bends the name of whatever you point at out of gold wire while the
// searchlights swing round to it, and dives into a lamp when you choose it.
import { traffic } from './city.js';
import { weave } from './letters.js';
import { NODE_COUNT, createPaint } from './paint.js';
import { MAX_NODES, Riders, Rig } from './rig.js';
import { Spider } from './spider.js';
import { Strings } from './strings.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const root = document.documentElement;
const canvas = $('#web'), hero = $('.hero'), title = $('h1'), caption = $('#caption');
const HOME = title.dataset.word, HOME_LINE = caption.textContent;
const ROOM = Math.floor((NODE_COUNT - MAX_NODES) / 2), SLOT = [MAX_NODES, MAX_NODES + ROOM]; // where the two words' points go

// Every place: its row in the index, its lamp on the web (the index has them all; the web, the first few).
const items = $$('.row').map((row, i) => ({
  i, row, img: $('img', row), slot: $('.slot', row), href: row.href,
  word: row.dataset.word, line: $('.line', row).textContent, lamp: null, lit: 0, ready: 0,
}));
for (const lamp of $$('.lamp')) {
  const item = items.find((it) => it.row.dataset.id === lamp.dataset.id);
  item.lamp = lamp;
  item.own = lamp.classList.contains('place');
}

let paint = null, rig = null, ropes = [], vw = 0, vh = 0, heroH = 0, scale = 1, hubY = 0, cars = null;
let time = 0, last = 0, scroll = scrollY, dirty = true;
let hot = null, launching = null, intro = false;
let sparks = [];
const quiet = [0, 0, 0, 0];
const words = [0, 1].map(() => ({ text: '', riders: null, from: 1, to: 1, box: [0, 0, 0, 0] }));
let now = 0; // which of the two words is the current one
const spider = new Spider(40);
const strings = new Strings();
// The sky's top edge, and the page's own colour with it (Safari shows that behind the clock): from the
// stylesheet's night at the top of the page to its deep down in the streets.
const [night, shade] = ['--night', '--deep'].map((v) => getComputedStyle(root).getPropertyValue(v).trim().match(/\w\w/g).map((c) => parseInt(c, 16)));
let sky = night, painted = -1;
function tint(deep) {
  const step = Math.round(deep * 12) / 12;
  sky = night.map((c, i) => (c + (shade[i] - c) * step) / 255);
  if (step !== painted) document.body.style.backgroundColor = `rgb(${sky.map((c) => Math.round(c * 255)).join(' ')})`;
  painted = step;
}

// ------------------------------------------------------------------ layout
const CAP = 1.52, FOOT = 1.37; // how far a lamp's fittings reach above and below its middle, in radii

/** Where everything goes: the word, the web around it, and the lamps ({ x, y } is where the cable meets the cap). */
function arrange() {
  const wide = vw >= 760 && vw > heroH * 0.95;
  // The arcade and the ideas that aren't games get big lamps with nameplates, as many as there's room for.
  const own = items.filter((it) => it.lamp && it.own), places = own.slice(0, wide && heroH >= 780 ? 5 : 3);
  const little = [...own.slice(places.length), ...items.filter((it) => it.lamp && !it.own)];
  for (const it of own) {
    it.lamp.classList.toggle('place', places.includes(it));
    it.lamp.classList.toggle('small', !places.includes(it));
  }
  const put = (it, x, y, r) => Object.assign(it, { x, y: y - r * CAP, r });
  if (wide) {
    const orb = { hub: [vw / 2, heroH * 0.115], across: vw * 0.60, up: heroH * 0.5, down: heroH * 0.40 };
    const word = [vw / 2, heroH * 0.285, Math.min(vw * 0.70, 1180) / 2, heroH * 0.115];
    const rim = (x) => orb.hub[1] + orb.down * Math.sqrt(1 - ((x - vw / 2) / orb.across) ** 2);
    const r = clamp(Math.min(vw * 0.075, heroH * 0.112), 54, 128), y = heroH * 0.715;
    if (places[0]) put(places[0], vw / 2, y, r);
    // Loose ideas hang out to the sides: one each, or two.
    places.slice(1).forEach((it, k) => {
      const side = k % 2 ? -1 : 1, pairs = places.length > 3;
      const [x, y, size] = !pairs ? [0.365, 0.655, 0.74] : k < 2 ? [0.345, 0.70, 0.58] : [0.435, 0.53, 0.52];
      put(it, vw / 2 + side * vw * x, Math.min(heroH * y, heroH - 182 - r * size * 1.42), r * size); // clear of the caption
    });
    // The games hang either side of the arcade, on long cables and short ones by turns.
    const half = Math.ceil(little.length / 2), span = Math.min(vw * (places.length > 1 ? 0.275 : 0.36), 520);
    const step = Math.min(84, (span - r - 26) / Math.max(1, half - 1)), size = clamp(Math.min(step * 0.40, heroH * 0.036), 16, 32);
    little.forEach((it, k) => {
      const side = k % 2 ? 1 : -1, n = k >> 1, x = vw / 2 + side * (r + 34 + n * step);
      put(it, x, rim(x) + size * CAP + heroH * (n % 2 ? 0.028 : 0.105), size);
    });
    return { word, orb, wide };
  }
  // A column, from the bottom up: caption, places, the games in rows, and the word in the web in what's left.
  const top = $('.bar').offsetHeight + 4, bottom = heroH - ($('.foot')?.offsetHeight ?? 160), room = bottom - top;
  const r = clamp(Math.min(vw * 0.15, room * 0.105), 38, 110), y = bottom - 60 - r * 1.42; // (a nameplate starts 1.42 radii down)
  if (places[0]) put(places[0], vw / 2, y, r);
  // The other two hang either side, their nameplates higher than the arcade's, so the three don't touch.
  const less = r * 0.64, sideY = y + r * 1.42 - 54 - less * 1.42;
  places.slice(1).forEach((it, k) => put(it, vw * (k ? 0.20 : 0.80), sideY, less));
  const rows = Math.ceil(little.length / (vw < 600 ? 5 : 7)), perRow = Math.ceil(little.length / rows) || 1, step = Math.min(110, (vw - 28) / perRow);
  const apart = clamp(room * 0.105, 48, 92), size = clamp(Math.min(step * 0.27, apart * 0.34), 15, 28);
  // The last row can hang beside the arcade's cap, not over it.
  const last = little.length - (rows - 1) * perRow;
  let above = y - r * CAP - size * FOOT - 2 + (last % 2 ? 0 : Math.min(r * 0.5, 26));
  if (places.length > 1) above = Math.min(above, sideY - less - size * 1.5);
  little.forEach((it, k) => {
    const row = Math.floor(k / perRow), n = row < rows - 1 ? perRow : little.length - row * perRow, t = (k % perRow) - (n - 1) / 2;
    put(it, vw / 2 + t * step, above - (rows - 1 - row) * apart, size);
  });
  above -= rows ? (rows - 1) * apart + size * CAP + 16 : 0;
  const down = Math.min((above - top) * 0.92, heroH * 0.46), hub = above - down;
  const orb = { hub: [vw / 2, hub], across: vw * 0.86, up: heroH * 0.5, down };
  return { word: [vw / 2, hub + down * 0.42, vw * 0.44, down * 0.36], orb, wide };
}

const pageY = (el) => el.getBoundingClientRect().top + scrollY;

function layout() {
  vw = root.clientWidth;
  vh = canvas.clientHeight;
  heroH = hero.offsetHeight;
  paint.resize(vw, vh, heroH, Math.min(2, devicePixelRatio || 1) * scale);
  cars = traffic(vw, heroH);

  const { word, orb, wide } = arrange();
  hubY = orb.hub[1];
  rig = new Rig();
  rig.orb({ ...orb, spokes: 44 });
  for (const it of items) {
    if (!it.lamp) continue;
    const { node, cable } = rig.hang(it.x, it.y, it.r);
    Object.assign(it, { hang: node, cable });
    Object.assign(it.lamp.style, { left: `${it.x}px`, top: `${it.y + it.r * CAP}px` });
    it.lamp.style.setProperty('--r', `${it.r}px`);
    it.lamp.style.setProperty('--room', `${2 * Math.min(it.x, vw - it.x) - 6}px`); // for its label
  }
  // The index: one rope for each column of rows.
  const columns = new Map();
  for (const it of items) {
    const b = it.slot.getBoundingClientRect();
    Object.assign(it, { rowX: b.left + b.width / 2, rowY: b.top + scrollY + b.height / 2, rowR: b.width / 2 });
    const key = Math.round(it.rowX);
    if (!columns.has(key)) columns.set(key, []);
    columns.get(key).push(it);
  }
  const loose = $('.loose');
  ropes = [...columns].map(([x, list]) => {
    const stops = list.map((it) => ({ y: it.rowY, r: it.rowR, it }));
    const end = Math.max(...list.map((it) => it.rowY + it.rowR)) + 46;
    const tail = loose && Math.abs(loose.getBoundingClientRect().left + parseFloat(getComputedStyle(loose).getPropertyValue('--rope')) - x) < 40;
    const rope = rig.rope(x, tail ? pageY(loose) + loose.offsetHeight * 0.6 : end, stops);
    for (const s of stops) Object.assign(s.it, { string: s.node, rope });
    return rope;
  });
  paint.web(rig);

  size = wide ? clamp(vw * 0.027, 28, 42) : clamp(vw * 0.062, 22, 36);
  // Where she waits when there's nothing to do: up on the web, clear of the word.
  const on = (turns, f) => [orb.hub[0] + Math.cos(turns) * orb.across * f, orb.hub[1] + Math.sin(turns) * orb.down * f];
  spots = wide ? [on(2.30, 0.985), on(0.62, 0.80), on(2.62, 0.72)] : [on(2.0, 0.97), on(1.05, 0.97)];
  box = word;
  const { to, speed } = words[now];
  for (const w of words) Object.assign(w, { text: '', from: 1, to: 1 });
  write(hot ? hot.word : HOME, 0);
  if (speed) Object.assign(words[now], { to, speed }); // carry on if she was half way through it
  dirty = true;
}
let spots = [[0, 0]], box = [0, 0, 1, 1], size = 40;

// ------------------------------------------------------------------ the word
/** Bend `text` out of wire, unpicking what was there. `speed` is how many words a second; 0 is at once. */
function write(text, speed = 1.9) {
  if (words[now].text === text) return;
  const old = words[now];
  now = 1 - now;
  const word = words[now];
  const [cx, cy, w, h] = box;
  const hand = { maxLines: vw < 760 ? 3 : 2, maxSize: heroH * 0.2 };
  let wire = weave(text, cx, cy, w * 2, h * 2, hand);
  // (There's room for so many points; a very long name is bent from longer pieces.)
  for (let step = 20; wire.points.length / 3 > ROOM && step < 400; step *= 1.6) wire = weave(text, cx, cy, w * 2, h * 2, { ...hand, step });
  const riders = new Riders(rig, new Float32Array(wire.points));
  const base = SLOT[now], threads = [];
  for (let i = 0; i < wire.links.length; i += 3) {
    const [a, b, glows] = [wire.links[i], wire.links[i + 1], wire.links[i + 2]];
    threads.push(base + a, base + b, 0, 0, 1, wire.wire, wire.points[b * 3 + 2], 1 + glows);
  }
  paint.word(now, threads);
  Object.assign(word, { text, riders, wire: wire.wire, box: wire.box, from: 0, to: speed ? 0 : 1, speed });
  Object.assign(old, { speed, to: Math.min(old.to, 1), from: speed ? old.from : 1 });
  root.dataset.woven = text.replace('|', '');
  if (!speed) quiet.splice(0, 4, ...wire.box);
  dirty = true;
}

function weaveOn(dt) {
  const word = words[now], old = words[1 - now];
  if (word.speed) {
    word.to = Math.min(1, word.to + dt * word.speed);
    old.from = Math.max(old.from, Math.min(1, word.to * 1.25));
    // Every letter tugs the web as it goes in.
    if (word.to < 1) rig.pluck(word.box[0] + (word.to * 2 - 1) * word.box[2], word.box[1], 0, 14, 60 * dt * 60, 70);
    else word.speed = 0;
  }
  const k = 1 - Math.exp(-dt * 7);
  for (let c = 0; c < 4; c++) quiet[c] += (word.box[c] - quiet[c]) * k;
}

// ------------------------------------------------------------------ pointing at things
let wanted = null, wantTimer = 0;
/** Point at a place (or, with null, at nothing). A pause first, so sweeping across lamps doesn't stutter. */
function point(item, wait = 70) {
  if (item === wanted) return;
  wanted = item;
  clearTimeout(wantTimer);
  wantTimer = setTimeout(() => {
    hot = item;
    visit = null;
    write(item ? item.word : HOME, reduced.matches ? 0 : 1.9);
    caption.textContent = item ? item.line : HOME_LINE;
    caption.classList.toggle('told', !!item);
    for (const it of items) for (const el of [it.row, it.lamp]) el?.classList.toggle('hot', it === item);
    if (item && !reduced.matches) {
      const n = scroll < heroH * 0.7 && item.lamp ? item.hang : item.string;
      rig.pluck(rig.rest[n * 2], rig.rest[n * 2 + 1], 0, 60, 160, 90);
      strings.pluck(item.i * 2 + 1, 0.4);
    }
    dirty = true;
  }, item ? wait : 700);
}

for (const it of items) {
  for (const el of [it.row, it.lamp]) {
    if (!el) continue;
    el.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && point(it));
    el.addEventListener('pointerleave', (e) => e.pointerType === 'mouse' && document.activeElement !== el && point(null));
    el.addEventListener('focus', () => point(it, 0));
    el.addEventListener('blur', () => point(null));
    el.addEventListener('click', (e) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      if (!paint || reduced.matches) return;
      e.preventDefault();
      launch(it, el === it.lamp);
    });
  }
}
// The arcade's link in the menu dives in too.
for (const a of $$('.bar nav a')) {
  const it = items.find((x) => x.href === a.href);
  if (!it) continue;
  a.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && point(it));
  a.addEventListener('pointerleave', (e) => e.pointerType === 'mouse' && point(null));
  a.addEventListener('focus', () => point(it, 0));
  a.addEventListener('blur', () => point(null));
}

function launch(it, fromWeb) {
  if (launching) return;
  point(it, 0);
  launching = { it, fromWeb, t: 0 };
  document.body.classList.add('launching');
}
addEventListener('pageshow', () => {
  launching = null;
  document.body.classList.remove('launching');
  dirty = true;
});

// ------------------------------------------------------------------ touching the web
let finger = null, visit = null;
const spokeAt = (x, y) => {
  const a = Math.atan2(y - hubY, x - vw / 2);
  const i = rig.radials.findIndex((r) => r > a);
  return i < 0 ? 0 : i;
};
/** Sparks, from the bulbs nearest a knock. */
function shed(x, y, n, force) {
  for (let k = 0; k < n && sparks.length < 70; k++) {
    const i = rig.nearest(x + (Math.random() - 0.5) * 130, y + (Math.random() - 0.5) * 130);
    sparks.push({ x: rig.x(i), y: rig.y(i), vx: (Math.random() - 0.5) * 210 * force, vy: -120 * Math.random() * force, r: 1.6 + Math.random() * 2.2, life: 0.6 + Math.random() * 0.8 });
  }
}
addEventListener('pointermove', (e) => {
  if (!paint || reduced.matches || launching) return;
  const at = { x: e.clientX, y: e.clientY + scrollY, t: e.timeStamp };
  const from = finger;
  finger = at;
  if (!from || at.t - from.t > 120) return;
  const dt = Math.max(4, at.t - from.t) / 1000, vx = (at.x - from.x) / dt, vy = (at.y - from.y) / dt;
  const speed = Math.hypot(vx, vy);
  if (speed < 40) return;
  const push = Math.min(1, speed / 1600);
  rig.pluck(at.x, at.y, clamp(vx * 0.10, -110, 110), clamp(vy * 0.10, -110, 110), 60 + push * 170, 46, push * 0.35);
  if (at.y < heroH && spokeAt(at.x, at.y) !== spokeAt(from.x, from.y)) {
    strings.pluck(spokeAt(at.x, at.y), push);
    if (push > 0.55 && Math.random() < 0.5) shed(at.x, at.y, 1, 1);
  }
}, { passive: true });
addEventListener('pointerout', (e) => !e.relatedTarget && (finger = null));
hero.addEventListener('click', (e) => {
  if (!paint || reduced.matches || e.target.closest('a, button')) return;
  const x = e.clientX, y = e.clientY + scrollY;
  rig.pluck(x, y, 0, 150, 620, 150, 1.5);
  shed(x, y, 16, 1.6);
  strings.pluck(spokeAt(x, y), 1);
  visit = { x, y, until: time + 5 }; // she comes to see what she's caught
});

// ------------------------------------------------------------------ keys and gamepads
/** The nearest link in a direction, among the lamps while the web is in view and the rows once it isn't. */
function toward(key) {
  const onWeb = scrollY < heroH * 0.6;
  const list = items.map((it) => (onWeb ? it.lamp : it.row)).filter(Boolean);
  const here = list.includes(document.activeElement) ? document.activeElement : null;
  if (!here) return list[0];
  const mid = (el) => {
    const b = (el.querySelector('.slot') || el).getBoundingClientRect();
    return [b.left + b.width / 2, b.top + b.height / 2];
  };
  const [x, y] = mid(here), [dx, dy] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[key];
  let best = null, bestScore = Infinity;
  for (const el of list) {
    const [ex, ey] = mid(el), along = (ex - x) * dx + (ey - y) * dy, off = Math.abs((ex - x) * dy) + Math.abs((ey - y) * dx);
    if (el === here || along < 4 || off > along * 3.5) continue;
    if (along + off * 1.6 < bestScore) [best, bestScore] = [el, along + off * 1.6];
  }
  return best;
}
function move(key) {
  const el = toward(key);
  if (!el) return false;
  el.focus({ preventScroll: true });
  el.scrollIntoView({ block: 'nearest', behavior: reduced.matches ? 'auto' : 'smooth' });
  return true;
}
addEventListener('keydown', (e) => {
  if (!e.key.startsWith('Arrow') || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || !items.length) return;
  // Up and down scroll the page, unless a place is already picked.
  const picked = items.some((it) => it.row === document.activeElement || it.lamp === document.activeElement);
  if ((picked || /Left|Right/.test(e.key)) && move(e.key)) e.preventDefault();
});
let pad = {}, padAgain = 0;
function gamepad(at) {
  const p = [...(navigator.getGamepads?.() || [])].find(Boolean);
  if (!p) return;
  const [ax = 0, ay = 0] = p.axes, on = (i) => !!p.buttons[i]?.pressed;
  const state = { ArrowLeft: on(14) || ax < -0.5, ArrowRight: on(15) || ax > 0.5, ArrowUp: on(12) || ay < -0.5, ArrowDown: on(13) || ay > 0.5, go: on(0) || on(9) };
  for (const key of Object.keys(state)) {
    if (!state[key]) continue;
    if (key === 'go') {
      if (!pad.go && document.activeElement?.matches('a, button')) document.activeElement.click();
    } else if (!pad[key] || at > padAgain) {
      if (!move(key) && /Up|Down/.test(key)) scrollBy({ top: key === 'ArrowDown' ? 220 : -220, behavior: 'smooth' });
      padAgain = at + (pad[key] ? 150 : 380);
    }
  }
  pad = state;
}

// ------------------------------------------------------------------ switches
const soundSwitch = $('#sound'), spiderSwitch = $('#spider');
soundSwitch?.addEventListener('click', async () => {
  const on = await strings.toggle();
  soundSwitch.textContent = on ? 'Sound on' : 'Sound off';
  soundSwitch.setAttribute('aria-pressed', String(!!on));
  if (on) [1, 3, 5, 7].forEach((n, k) => setTimeout(() => strings.pluck(n, 0.6), 60 + k * 110));
});
const remember = (k, v) => { try { v === undefined ? (v = localStorage.getItem(k)) : localStorage.setItem(k, v); } catch {} return v; };
let hidden = remember('interwebs:spider') === 'off';
function showSpider() {
  if (spiderSwitch) spiderSwitch.textContent = hidden ? 'Call the spider back' : 'Hide the spider';
  dirty = true;
}
spiderSwitch?.addEventListener('click', () => {
  hidden = !hidden;
  remember('interwebs:spider', hidden ? 'off' : 'on');
  showSpider();
});
showSpider();

// ------------------------------------------------------------------ where the spider goes
let rope = null, crossing = null; // the rope (or lamp's cable) she's on; where she left the last one, if she's between two
function perch() {
  const down = Math.PI / 2, s = spider.size;
  if (visit && time > visit.until) visit = null;
  if (hot) {
    // Down the cable to a lamp, or down the line to a row.
    if (hot.lamp && scroll < heroH * 0.7) return { x: hot.x, y: hot.y - s * 0.62, face: down, rope: hot.cable };
    return { x: hot.rope.x, y: hot.rowY - hot.rowR * CAP - s * 0.62, face: down, rope: hot.rope };
  }
  if (intro && words[now].speed) return { x: words[now].box[0] + (words[now].to * 2.1 - 1) * words[now].box[2], y: words[now].box[1], face: 0 };
  if (scroll > heroH * 0.55 && items.length) {
    // Keep the reader company: down the line to whichever row is mid-screen.
    const mid = scroll + innerHeight * 0.45;
    const it = items.reduce((a, b) => (Math.abs(b.rowY - mid) < Math.abs(a.rowY - mid) - (b.rope === rope ? 1 : 0) ? b : a));
    return { x: it.rope.x, y: it.rowY - it.rowR * CAP - s * 0.62, face: down, rope: it.rope };
  }
  if (visit) return { ...visit, face: null };
  const [x, y] = spots[Math.floor(time / 17) % spots.length];
  return { x, y, face: x < vw / 2 ? 0.55 : Math.PI - 0.55 };
}
function route(goal) {
  return (gx, gy) => {
    if (rope && goal.rope !== rope) {
      if (goal.rope) {
        crossing = [spider.x, spider.y];
        rope = null;
      } else if (spider.y > rope.top + 6) return [rope.x, rope.top];
      else rope = null;
    }
    if (!rope && goal.rope) {
      if (!crossing && spider.y < goal.rope.top - 2) {
        if (Math.hypot(spider.x - goal.rope.x, spider.y - goal.rope.top) < 14) rope = goal.rope;
        return [goal.rope.x, goal.rope.top];
      }
      if (Math.abs(spider.x - goal.rope.x) < 6) {
        rope = goal.rope;
        crossing = null;
      }
    }
    if (!goal.rope && !rope) crossing = null;
    return [gx, gy];
  };
}
const carried = (x, y) => {
  const i = rig.nearest(x, y);
  return [rig.off[i * 3], rig.off[i * 3 + 1]];
};
function moveSpider(dt) {
  // She tucks herself in on a rope, where there's less room.
  spider.size += (size * (rope ? 0.72 : 1) - spider.size) * (reduced.matches ? 1 : 1 - Math.exp(-dt * 6));
  spider.away = clamp(spider.away + (hidden ? dt : -dt) * (reduced.matches ? 99 : 1.4), 0, 1);
  const goal = perch();
  if (reduced.matches) {
    rope = goal.rope || null;
    spider.put(goal.x, goal.y, goal.face ?? spider.face);
    return;
  }
  spider.go(goal.x, goal.y, goal.face);
  // Left far behind by a jump down the page, she catches up out of sight.
  const seen = spider.y > scroll - 160 && spider.y < scroll + innerHeight + 160;
  if (!seen && Math.abs(goal.y - spider.y) > innerHeight * 1.2) {
    rope = goal.rope || null;
    crossing = null;
    spider.put(goal.x, goal.y < scroll + innerHeight / 2 ? Math.min(goal.y, scroll - 60) : scroll - 60, Math.PI / 2);
  }
  spider.step(dt, rope ? rope.x : null, route(goal), time);
  if (spider.speed > 60 && Math.random() < dt * 14) rig.pluck(spider.x, spider.y, 0, 9, 46, 44);
}

// ------------------------------------------------------------------ frames
const smooth = (t) => t * t * (3 - 2 * t);
function frame(at) {
  requestAnimationFrame(frame);
  if (!paint) return;
  const dt = Math.min(0.05, (at - last) / 1000 || 0);
  last = at;
  gamepad(at);
  if (scroll !== scrollY) dirty = true;
  scroll = scrollY;
  if (reduced.matches && !dirty) return;
  dirty = false;
  time += reduced.matches ? 0 : dt;
  if (!reduced.matches) easeOff(at, dt);

  weaveOn(dt);
  if (!reduced.matches) rig.step(dt, 0.55 + 0.45 * Math.sin(time * 0.21) + 0.25 * Math.sin(time * 0.57));
  rig.write(paint.nodes, vw / 2, hubY);
  words.forEach((w, i) => w.riders && w.to > w.from && w.riders.write(rig, paint.nodes, SLOT[i], vw / 2, hubY));
  moveSpider(dt);

  const near = scroll < heroH * 1.15;
  const lamps = [], front = [];
  const show = (it, n, r, hang, web) => {
    const x = paint.nodes[n * 4], y = paint.nodes[n * 4 + 1] - scroll + r * hang;
    if (web && near) it.lamp.style.translate = `calc(${(x - it.x).toFixed(1)}px - 50%) calc(${(y + scroll - it.y - r * hang).toFixed(1)}px - 50%)`;
    const turn = clamp(web ? (it.x - x) / Math.max(90, it.y - it.cable.top) : -rig.vel[n * 3] * 0.0012, -0.3, 0.3);
    if (launching && launching.it === it && launching.fromWeb === web) {
      launching.t += dt / 0.72;
      const t = Math.min(1, launching.t), k = t ** 3.2, m = smooth(Math.min(1, t * 1.15));
      const size = r * (1 + 0.12 * Math.sin(Math.min(1, t * 2.2) * Math.PI)) + (Math.hypot(vw, innerHeight) * 0.95 - r) * k;
      front.push(x + (vw / 2 - x) * m, y + (innerHeight / 2 - y) * m, size, it.i, 1, it.ready, turn * (1 - t), 0);
      if (launching.t >= 1 && !launching.gone) {
        launching.gone = true;
        location.href = it.href;
      }
      return;
    }
    if (y < -r * 2.2 || y > vh + r * 2.2) return;
    lamps.push(x, y, r * (1 + 0.07 * it.lit), it.i, it.lit, it.ready, turn, 0);
  };
  for (const it of items) {
    it.lit += ((it === hot ? 1 : 0) - it.lit) * (reduced.matches ? 1 : 1 - Math.exp(-dt * 10));
    if (it.img.dataset.on) it.ready = Math.min(1, it.ready + (reduced.matches ? 1 : dt * 2.2));
    if (it.lit > 0.01 || (it.ready > 0 && it.ready < 1)) dirty = true;
    if (it.lamp && near) show(it, it.hang, it.r, CAP, true);
    show(it, it.string, it.rowR, 0, false);
  }
  sparks = sparks.filter((f) => {
    f.vy += 900 * dt;
    f.x += f.vx * dt;
    f.y += f.vy * dt;
    f.life -= dt;
    lamps.unshift(f.x, f.y - scroll, f.r, -1, 0, clamp(f.life * 2.5, 0, 1), 0, 0);
    return f.life > 0 && f.y < scroll + vh + 20;
  });
  const limbs = spider.limbs(carried, scroll);
  if (crossing && !rope && limbs.length) limbs.unshift(crossing[0], crossing[1] - scroll, spider.x, spider.y - scroll, 0.8, 0.8, 4, 0);

  const reach = Math.max(1, root.scrollHeight - innerHeight), deep = clamp(scroll / Math.min(reach, heroH * 1.1), 0, 1);
  tint(deep);
  const lean = finger && !reduced.matches ? finger.x / vw - 0.5 : 0;
  leaning += (lean - leaning) * Math.min(1, dt * 3);
  const above = [], road = [];
  searchlights(dt, above, road);
  airship(above);
  cars(time, scroll, 1 - 0.7 * deep, road);
  paint.draw({
    scroll, time, sky, deep, quiet, near, lean: leaning * 1.6, wire: words[now].wire,
    sun: [vw / 2, heroH * 0.70 - scroll * 0.10, 1 - 0.55 * deep],
    words: words.map((w) => [w.from, w.to]),
    beams: new Float32Array(above), cars: new Float32Array(road), torch: new Float32Array(spider.torch()),
    lamps: new Float32Array(lamps), limbs: new Float32Array(limbs), front: front.length ? new Float32Array(front) : null,
  });
  if (!root.classList.contains('drawn')) root.classList.add('drawn');
}

/**
 * Too much for this machine? Draw fewer pixels, and go back if that didn't help: an iPhone saving power caps the
 * frame rate however little there is to draw. Resizing clears the canvas, so this comes before a frame is drawn.
 */
function easeOff(at, dt) {
  pace += (dt * 1000 - pace) * 0.05;
  if (at < lookAt) return;
  if (trial) {
    if (pace > trial.pace * 0.88) [scale, capped] = [trial.scale, true];
    trial = null;
  } else if (pace > 25 && scale > 0.5 && !capped) {
    trial = { pace, scale };
    scale = Math.max(0.5, scale * 0.7);
  } else return;
  lookAt = at + 2500;
  paint.resize(vw, vh, heroH, Math.min(2, devicePixelRatio || 1) * scale);
}
let pace = 16, lookAt = 4000, trial = null, capped = false;
let leaning = 0;

// ------------------------------------------------------------------ in the sky
const lights = [[0.17, 0.93, 0.0], [0.83, 0.93, 2.1], [0.33, 0.80, 4.0], [0.69, 0.80, 5.3]].map(([x, y, seed]) => ({ x, y, seed, turn: -Math.PI / 2 }));
/** Four searchlights sweep the sky, two of them far off. Point at a lamp and the near two swing round to it. */
function searchlights(dt, far, near) {
  lights.forEach((l, i) => {
    const x = l.x * vw, y = l.y * heroH - scroll * 0.2, big = i < 2;
    let turn = -Math.PI / 2 + (l.x < 0.5 ? 0.30 : -0.30) + Math.sin(time * (big ? 0.13 : 0.19) + l.seed) * 0.42;
    const found = big && hot?.lamp && scroll < heroH * 0.7;
    if (found) turn = Math.atan2(hot.y + hot.r * CAP - scroll - y, hot.x - x);
    l.turn += (turn - l.turn) * (reduced.matches ? 1 : 1 - Math.exp(-dt * (found ? 5 : 1.6)));
    l.found = (l.found || 0) + ((found ? 1 : 0) - (l.found || 0)) * (reduced.matches ? 1 : 1 - Math.exp(-dt * 5));
    (big ? near : far).push(x, y, heroH * 1.25, heroH * (big ? 0.115 : 0.075), 1, 0.93, 0.74, big ? 0.26 + 0.34 * l.found : 0.17, l.turn, 2, 0, 0);
  });
}
function airship(out) {
  const wide = vw > heroH, size = clamp(vw * 0.034, 24, 54), t = (0.86 - time * 0.0035 + 13) % 1.3 - 0.15;
  out.push(t * vw, heroH * (wide ? 0.525 : 0.41) - scroll * 0.13 + Math.sin(time * 0.3) * 3, size, size * 0.42, 1, 1, 1, 1, 0, 3, 0, 0);
}

// ------------------------------------------------------------------ start
function loadCover(it) {
  const done = () => {
    if (!paint || !it.img.naturalWidth) return;
    paint.cover(it.i, it.img);
    it.img.dataset.on = '1';
    dirty = true;
  };
  if (it.img.complete) done();
  else it.img.addEventListener('load', done, { once: true });
}
function start() {
  try {
    paint = createPaint(canvas);
  } catch (e) {
    console.warn('The web could not be drawn:', e);
  }
  // Without WebGL the page is a still picture and a list of links.
  root.classList.toggle('gl', !!paint);
  if (!paint) return;
  paint.covers(items.length);
  layout();
  items.forEach(loadCover);
}
start();
if (paint) {
  const [x, y] = [words[now].box[0] - words[now].box[2] * 1.05, words[now].box[1]];
  spider.put(x, y, 0);
  spider.away = hidden ? 1 : 0;
  if (!reduced.matches && scrollY < heroH * 0.3) {
    // The first word goes in letter by letter, and she's the one doing it.
    intro = true;
    Object.assign(words[now], { from: 0, to: 0, speed: 0.42 });
  }
}
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  paint = null;
  root.classList.remove('gl');
});
canvas.addEventListener('webglcontextrestored', start);
let settle = 0;
new ResizeObserver(() => {
  if (!paint || (root.clientWidth === vw && canvas.clientHeight === vh && hero.offsetHeight === heroH && root.scrollHeight === pageH)) return;
  pageH = root.scrollHeight;
  clearTimeout(settle);
  settle = setTimeout(() => paint && layout(), 60);
}).observe(document.body);
let pageH = root.scrollHeight;
document.fonts?.ready.then(() => paint && layout());
requestAnimationFrame(frame);
