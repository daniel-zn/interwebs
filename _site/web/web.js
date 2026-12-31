// The landing page. It's an ordinary page that works without this file: the site's name, and a screenful for each place
// on it. This finds where the page has put everything and builds it behind the words: a concrete face at night, the
// name in neon, and each place's picture on a screen the size of a building, down a hallway, with people crossing the
// wet in front. The page scrolls by itself, and nothing here holds it up: this only follows.
// Click a letter and it cuts out and catches again; click the wall and there's lightning.
import { CELL, FEET, FRAMES, REACH, STILL, WALKS, figures } from './figures.js';
import { cast, field } from './letters.js';
import { LETTERS, PEOPLE, createNight } from './night.js';
import { crackle, sound, thunder } from './sound.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const root = document.documentElement, canvas = $('#night');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const fine = !matchMedia('(pointer: coarse)').matches; // not a phone or a tablet, so there's a graphics card to spare
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);
const rgb = (hex) => hex.trim().match(/\w\w/g).map((c) => parseInt(c, 16) / 255);
const PLAIN = rgb(getComputedStyle(root).getPropertyValue('--night'));

const places = $$('.place').map((el, i) => ({ i, el, screen: $('.screen', el), ground: el.dataset.ground ? rgb(el.dataset.ground) : PLAIN, glow: 0, ready: false, box: [0, 0, 0, 0] }));
const letters = [], lit = new Float32Array(LETTERS);
let night = null, vw = 0, vh = 0, big = 0, pageH = 0, over = 0, focal = 1000, scale = 1, signAt = null, tall = 40;
let hot = null, launching = null, dirty = true, awake = false, time = 40;
const deep = [400, 200, 34, 1]; // how far back the screens are, how far out the ledges come, how thick they are; rain
const lens = [0, 0], aim = [0, 0], beam = [0, 0, 200, 0];
let pointer = null;

// ------------------------------------------------------------------ building it
const place_ = (el) => { const b = el.getBoundingClientRect(); return [b.left, b.top + scrollY, b.width, b.height]; };

/** The sign's light on the wall behind it, and in the air: what each bit of it adds, all round. */
function throwLight(f, grid, wide) {
  const from = [], bit = Math.round(0.0875 / grid.step);
  for (let j = 3; j < grid.h; j += bit) for (let i = 3; i < grid.w; i += bit) if (f[(j * grid.w + i) * 4] < 0) from.push(grid.x0 + i * grid.step, grid.y0 + j * grid.step);
  const out = new Float32Array(wide.w * wide.h * 4), each = (bit * grid.step) ** 2;
  for (let j = 0, k = 0; j < wide.h; j++) for (let i = 0; i < wide.w; i++, k += 4) {
    const x = wide.x0 + (i + 0.5) * wide.step, y = wide.y0 + (j + 0.5) * wide.step;
    let near = 0, air = 0;
    for (let n = 0; n < from.length; n += 2) {
      const r = (from[n] - x) ** 2 + (from[n + 1] - y) ** 2;
      near += 1 / ((r + 0.10) * (r + 0.10));
      air += 1 / ((r + 0.8) * (r + 0.8));
    }
    // Nothing by the edge of the grid.
    const edge = Math.min(1, Math.min(i, j, wide.w - 1 - i, wide.h - 1 - j) / 9), fade = edge * edge * (3 - 2 * edge);
    out[k] = near * each * 0.030 * fade;
    out[k + 1] = air * each * 0.30 * fade;
  }
  // And which way it's coming from.
  for (let j = 0, k = 0; j < wide.h; j++) for (let i = 0; i < wide.w; i++, k += 4) {
    out[k + 2] = (out[k] - out[i + 1 < wide.w ? k + 4 : k]) * 6;
    out[k + 3] = (out[k] - out[j + 1 < wide.h ? k + wide.w * 4 : k]) * 6;
  }
  return out;
}
/** The canvas's pixels to one of the page's. A phone's are too small to miss a few. */
const sharpness = () => Math.min(fine ? 2 : 1.5, devicePixelRatio || 1);
let made = null, plan = ''; // what the sign was last made as, and everything
const ruler = document.createElement('div');
ruler.style.cssText = 'position:absolute;visibility:hidden';
$('.stage').append(ruler);
/** The window's height with a phone's toolbars out (svh) or away (lvh). They come and go as you scroll, and nothing should jump when they do. */
const windowIs = (unit) => { ruler.style.height = `100${unit}`; return ruler.offsetHeight || innerHeight; };

function layout() {
  vw = root.clientWidth;
  vh = windowIs('svh');
  big = windowIs('lvh');
  pageH = root.scrollHeight;
  for (const it of places) {
    const [x, y, w, h] = place_(it.screen);
    // (One that isn't on the page is put where it'll never be seen.)
    [it.box, it.ratio] = w && h ? [[x, y, x + w, y + h], w / h] : [[-9e4, -9e4, -9e4 + 100, -9e4 + 100], 0];
  }
  const now = [vw, vh, big, pageH, devicePixelRatio, ...places.map((it) => it.box), $('h1 svg') ? place_($('h1 svg')) : ''].join();
  if (made !== null && now === plan) return;
  plan = now;
  // The canvas scrolls with the page, so the concrete never slips against the words on it. It reaches past the
  // window both ways, so there's always some to scroll to, and to show through Safari's bars.
  over = Math.round(clamp(big * 0.2, 140, 260));
  focal = clamp(vw * 0.95, 620, 1500);
  night.resize(vw, big + 2 * over, sharpness() * scale);
  if (places.length) {
    // The ledge comes out as far as reaches the bottom of the window, with a place scrolled into view.
    const [, y, , h] = place_(places[0].el), under = y + h - places[0].box[3], half = vh / 2 - clamp(vh - y - h, 0, vh * 0.2);
    const k = clamp((half - under * 0.24) / Math.max(40, half - under), 1.08, 1.5);
    deep[0] = focal * (1 / (vw < 700 ? 0.66 : 0.56) - 1); // so the screen, at the far end, looks this much smaller than the way in
    deep[1] = focal * (1 - 1 / k);
    deep[2] = clamp(under * 0.32, 18, 40);
    tall = clamp(vh * 0.074, 38, 76);
  }
  // The name stands off the wall, so it looks bigger than it is. It's made that much smaller, to end up (with the
  // page at its top) where the page has it.
  const sign = $('h1 svg');
  signAt = null;
  if (sign?.getBoundingClientRect().width) {
    const [x, y, w] = place_(sign), set = cast(sign.dataset.word), full = set.letters[0].size * w;
    const near = 1 - (full * 0.46) / focal, size = full * near, unit = set.letters[0].size;
    signAt = { x: mix(vw / 2, x, near), y: mix(vh / 2, y, near), size, z: [size * 0.17, size * 0.46], centres: new Float32Array(set.letters.flatMap((l) => [(l.x + l.w / 2) / unit, (l.y + l.size / 2) / unit])) };
    set.letters.forEach((l, i) => { letters[i] ??= { i, x: l.x / unit, y: l.y / unit, w: l.w / unit, out: 0, t: 0, on: 1 }; });
    if (made !== sign.dataset.word) {
      const step = fine ? 0.0125 : 0.015, broad = fine ? 0.1 : 0.16, grid = { x0: -0.3, y0: -0.3, step, w: Math.ceil((1 / unit + 0.6) / step), h: Math.ceil((set.height / unit + 0.6) / step) };
      const wide = { x0: -2.6, y0: -2.2, step: broad, w: Math.ceil((1 / unit + 5.2) / broad), h: Math.ceil((set.height / unit + 4.4) / broad) };
      const f = field(set.letters, unit, grid);
      night.sign({ ...signAt, grid, wide, field: f, spill: throwLight(f, grid, wide) });
      made = sign.dataset.word;
    } else night.sign(signAt);
  } else night.sign(null);
  for (const it of places) if (it.ready && it.fitted !== it.ratio) show(it);
  gather();
  dirty = true;
}
/** Put a place's picture up, cropped to its screen. */
function show(it) {
  if (!it.ratio) return;
  it.fitted = it.ratio;
  const on = it === reel.it && reel.shown;
  // (People stand in front of the bottom of it, so that's what goes if it's too tall. The arcade's sign is in the middle of its picture.)
  night.cover(it === reel.it ? reel.now : it.i, on || it.img, it.ratio, on ? 0.28 : 1, it.el.dataset.more ? 0.5 : 0);
}

// ------------------------------------------------------------------ people
const crowd = [], who = new Float32Array(PEOPLE * 8);
const rnd = (a, b) => a + Math.random() * (b - a);
/** As many as there's room for on each ledge (z is how far out on it, or below 0 how far in): some going by, some stopped to look up. */
function gather() {
  if (crowd.across === vw) return;
  crowd.length = 0;
  crowd.across = vw;
  for (const it of places) {
    const walking = clamp(Math.round(vw / 230), 3, 8), still = clamp(Math.round(vw / 330), 1, 5);
    for (let k = 0; k < walking; k++) crowd.push({ it, x: ((k + Math.random() * 0.8) / walking) * vw, z: mix(0.03, 0.9, Math.random() ** 1.7), way: Math.random() < 0.5 ? -1 : 1, pace: rnd(0.85, 1.2), step: Math.random(), row: k % WALKS, h: rnd(0.93, 1.06) });
    const first = Math.floor(Math.random() * FRAMES);
    for (let k = 0; k < still; k++) crowd.push({ it, x: mix(it.box[0], it.box[2], (k + rnd(0.2, 0.8)) / still), z: rnd(0.05, 0.42), way: 1, row: STILL, frame: (first + k * 3) % FRAMES, h: rnd(0.95, 1.05) });
    // And some have gone in.
    const inside = clamp(Math.round(vw / 420), 1, 4);
    for (let k = 0; k < inside; k++) crowd.push({ it, x: mix(it.box[0], it.box[2], 0.06 + 0.88 * (k + rnd(0.1, 0.9)) / inside), z: -rnd(0.12, 0.74), way: Math.random() < 0.5 ? -1 : 1, row: STILL, frame: (first + 5 + k * 3) % FRAMES, h: rnd(0.95, 1.05) });
  }
}
function walk(dt) {
  const slack = tall * 2;
  for (const p of crowd) {
    if (p.row === STILL) continue;
    p.x += p.way * p.pace * tall * 0.70 * dt;
    p.step = (p.step + (p.pace * dt) / 1.12) % 1;
    if (p.way > 0 ? p.x > vw + slack : p.x < -slack) p.x = p.way > 0 ? -slack : vw + slack;
  }
}
/** Lay out who's in view, furthest first. */
function line(shown, from) {
  let n = 0;
  const far = deep[1] - 6;
  for (const p of crowd.filter((q) => shown.includes(q.it)).sort((a, b) => a.z - b.z).slice(0, PEOPLE)) {
    const z = p.z * (p.z < 0 ? deep[0] : far);
    if (z < from - 70) who.set([p.x, z, tall * p.h, p.way, p.row, p.frame ?? Math.floor(p.step * FRAMES), p.it.i, 0], n++ * 8);
  }
  return n;
}

// ------------------------------------------------------------------ pointing at places
let timer = 0;
/** Point at a place, or (with null) at nothing: its screen comes up, and the others' go down. */
function point(it) {
  clearTimeout(timer);
  timer = setTimeout(() => {
    hot = it;
    for (const t of places) t.el.classList.toggle('hot', t === it);
    root.dataset.pointed = it?.el.dataset.id ?? '';
    dirty = true;
  }, it ? 40 : 250);
}
for (const it of places) {
  it.el.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && point(it));
  it.el.addEventListener('pointerleave', (e) => e.pointerType === 'mouse' && document.activeElement !== it.el && point(null));
  it.el.addEventListener('focus', () => point(it));
  it.el.addEventListener('blur', () => point(null));
  it.el.addEventListener('click', (e) => {
    if (!night || reduced.matches || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    if (launching) return;
    launching = { it, t: 0, far: 0 };
    document.body.classList.add('launching');
    dirty = true;
  });
}
/** Back to the wall. */
function land() {
  launching = null;
  dirty = true;
  document.body.classList.remove('launching');
}
addEventListener('pageshow', () => {
  land();
  rebuild(); // the window may have changed shape since
});
addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse' || reduced.matches) return;
  // We lean to look round things, a little, and there's a torch on the wall where you point.
  aim[0] = (e.clientX - innerWidth / 2) * 0.14; // (vw and vh aren't known until there's something to draw)
  aim[1] = (e.clientY - innerHeight / 2) * 0.08;
  if (!pointer) beam.splice(0, 2, e.clientX, e.clientY + scrollY);
  pointer = [e.clientX, e.clientY];
  dirty = true;
}, { passive: true });
document.addEventListener('pointerleave', () => { pointer = null; dirty = true; });

// ------------------------------------------------------------------ the sign, and the sky
/** Which letter is at a point of the window? They stand off the wall, so not quite where they'd be on it. */
function letterAt(x, y) {
  if (!signAt) return null;
  const t = (focal - signAt.z[1]) / focal, px = vw / 2 + lens[0] + (x - vw / 2 - lens[0]) * t, py = scrollY + vh / 2 + lens[1] + (y - vh / 2 - lens[1]) * t;
  const u = (px - signAt.x) / signAt.size, v = (py - signAt.y) / signAt.size;
  return letters.find((l) => u > l.x - 0.02 && u < l.x + l.w + 0.02 && v > l.y - 0.05 && v < l.y + 1.05) ?? null;
}
/** A letter cuts out, and catches again after this long. */
function cut(l, seconds) {
  l.out = l.t = seconds;
  crackle(seconds);
  awake = dirty = true;
}
/** How brightly each is burning. A tube that's catching stutters. */
function burn(dt) {
  let busy = false;
  for (const l of letters) {
    if (l.t > 0) {
      busy = true;
      l.t = Math.max(0, l.t - dt);
      const go = 1 - l.t / l.out;
      if (go < 0.12) l.on = l.on > 0.5 && Math.random() < 0.4 ? 0.12 : 0.85; // going
      else if (go < 0.55) l.on = Math.max(0, l.on - dt * 14); // out
      else if (Math.random() < dt * 22) l.on = l.on > 0.3 ? 0.04 : mix(0.35, 0.9, Math.random()); // catching
      if (!l.t) l.on = 1;
    }
    lit[l.i] = l.on;
  }
  return busy;
}
const sky = { t: 9, power: 0, next: 24000, last: -Infinity };
function lightning(power) {
  const now = performance.now();
  if (now - sky.last < 4000) return; // never strobing
  [sky.t, sky.power, sky.last] = [0, power, now];
  root.dataset.struck = 'sky';
  thunder();
  awake = dirty = true;
}
const flash = () => (sky.t > 1.4 ? 0 : sky.power * (Math.min(1, sky.t / 0.03) * Math.exp(-sky.t * 9) * 0.6 + (sky.t > 0.22 ? Math.min(1, (sky.t - 0.22) / 0.05) * Math.exp(-(sky.t - 0.22) * 5) : 0)));

let touched = 0;
/** With nobody about for a while, or on a machine that can't keep up, it all stops until something's touched. */
const alone = (at) => calm || at - touched > 90000;
function poke(e) {
  touched = performance.now();
  if (!night || launching || e.target.closest?.('a, button')) return;
  const l = letterAt(e.clientX, e.clientY);
  if (l) root.dataset.struck = l.i;
  if (reduced.matches) return void (l && crackle(0.5));
  if (l) cut(l, 1.3);
  else if (!getSelection()?.toString()) lightning(0.30);
}
// A finger might be about to scroll, so wait for it to come up where it went down.
let finger = null;
addEventListener('pointerdown', (e) => {
  finger = e.pointerType === 'mouse' ? null : [e.clientX, e.clientY];
  if (!finger && e.button === 0) poke(e);
});
addEventListener('pointerup', (e) => {
  if (finger && Math.hypot(e.clientX - finger[0], e.clientY - finger[1]) < 12) poke(e);
  finger = null;
});
addEventListener('pointercancel', () => { finger = null; });
for (const type of ['pointermove', 'scroll', 'keydown']) addEventListener(type, () => { touched = performance.now(); }, { passive: true });

const speaker = $('#sound');
speaker?.addEventListener('click', () => {
  const on = speaker.getAttribute('aria-pressed') !== 'true';
  speaker.setAttribute('aria-pressed', on);
  sound(on);
});

// ------------------------------------------------------------------ something flying past
const craft = { on: false, t: 0, next: 6000, way: 1, at: new Float32Array(4), z: 0 };
function fly(at, dt, shown) {
  if (!craft.on) {
    if (at < craft.next || launching || alone(at) || !shown.length) return;
    const { box } = shown.reduce((a, b) => (Math.abs(b.box[1] + b.box[3] - 2 * seen - vh) < Math.abs(a.box[1] + a.box[3] - 2 * seen - vh) ? b : a));
    Object.assign(craft, { on: true, t: 0, way: -craft.way, z: deep[1] * rnd(0.7, 1.3), y: mix(box[1], box[3], rnd(0.10, 0.42)), long: clamp(vw * 0.085, 64, 128), takes: rnd(7.5, 10) });
    root.dataset.passing = 'craft';
  }
  craft.t += dt / craft.takes;
  const reach = craft.long * 4.5, x = mix(-reach, vw + reach, craft.t);
  craft.at.set([craft.way > 0 ? x : vw - x, craft.y + Math.sin(craft.t * 7) * 7 - craft.t * 26, craft.long / 2, craft.way]);
  if (craft.t < 1) return;
  craft.on = false;
  craft.next = at + rnd(12000, 24000);
  craft.at.fill(0);
  delete root.dataset.passing;
}

// ------------------------------------------------------------------ the arcade's picture
// Like a machine waiting for a coin, it shows its sign, then its games one after another, and picks each out in the
// words as it does.
const reel = { it: null, list: [], k: 0, next: 0, t: -1, now: 0, spare: 0 };
function changeChannel(at, dt) {
  const { it } = reel;
  if (!it?.ready || (reel.t < 0 && at < reel.next)) return;
  if (reel.t < 0) {
    if (reel.loading || launching || alone(at)) return;
    const k = (reel.k + 1) % reel.list.length, img = Object.assign(new Image(), { src: reel.list[k] });
    reel.loading = true;
    img.decode().then(() => {
      if (!night) return void (reel.next = 0); // it can try again when there's something to draw on
      night.cover(reel.spare, img, it.ratio, k ? 0.28 : 1);
      [reel.k, reel.shown, reel.t, dirty] = [k, k ? img : null, 0, true];
      reel.names.forEach((el, i) => el.classList.toggle('on', i === k - 1));
    }, () => { reel.next = at + 9000; }).finally(() => { reel.loading = false; });
    reel.next = Infinity;
    return;
  }
  reel.t += dt / 0.5;
  if (reel.t >= 1) {
    [reel.now, reel.spare, reel.t] = [reel.spare, reel.now, -1];
    reel.next = at + (reel.k ? 4200 : 7000);
    it.el.dataset.showing = reel.k;
  }
  dirty = true;
}

// ------------------------------------------------------------------ keys and gamepads
/** Pick the place after this one, or before it. */
function move(step) {
  if (!places.length) return false;
  const here = places.findIndex((t) => t.el === document.activeElement), middle = (t) => { const b = t.el.getBoundingClientRect(); return Math.abs(b.top + b.height / 2 - innerHeight / 2); };
  const it = here < 0 ? places.reduce((a, b) => (middle(b) < middle(a) ? b : a)) : places[here + step];
  if (!it) return false;
  it.el.focus({ preventScroll: true });
  it.el.scrollIntoView({ block: 'end', behavior: reduced.matches ? 'auto' : 'smooth' });
  return true;
}
const STEPS = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
addEventListener('keydown', (e) => {
  if (!STEPS[e.key] || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
  // Up and down scroll the page, unless a place is already picked.
  const picked = places.some((t) => t.el === document.activeElement);
  if ((picked || /Left|Right/.test(e.key)) && move(STEPS[e.key])) e.preventDefault();
});
let pad = {}, padAgain = 0;
function gamepad(at) {
  const p = [...(navigator.getGamepads?.() || [])].find(Boolean);
  if (!p) return;
  const [ax = 0, ay = 0] = p.axes, on = (i) => !!p.buttons[i]?.pressed;
  const state = { ArrowLeft: on(14) || ax < -0.5, ArrowRight: on(15) || ax > 0.5, ArrowUp: on(12) || ay < -0.5, ArrowDown: on(13) || ay > 0.5, go: on(0) || on(9) };
  for (const key of Object.keys(state)) {
    if (!state[key]) continue;
    touched = at;
    if (key === 'go') {
      if (!pad.go && document.activeElement?.matches('a, button')) document.activeElement.click();
    } else if (!pad[key] || at > padAgain) {
      if (!move(STEPS[key]) && /Up|Down/.test(key)) scrollBy({ top: STEPS[key] * 220, behavior: 'smooth' });
      padAgain = at + (pad[key] ? 260 : 480);
    }
  }
  pad = state;
}

// ------------------------------------------------------------------ frames
let pace = 16, lookAt = 2500, trial = null, capped = false, slow = 0, calm = false;
// Into a place, in seconds: when we're through its screen; when the light has nearly gone, and its page can come; and when
// to stop waiting for that. The page is asked for sooner than it can come by about as long as this one took to answer.
const [came] = performance.getEntriesByType('navigation');
const THROUGH = 0.8, READY = 0.95, ENOUGH = 20, LEAVE = READY - clamp((came?.responseStart - came?.requestStart) / 1000 * 0.7 || 0, 0, 0.45);
let last = 0, seen = -1, beat = 0, rested = false, fallen = 0, lead = 0;
const box = new Float32Array(Math.max(1, places.length) * 4), shows = new Float32Array(box.length);
function frame(at) {
  requestAnimationFrame(frame);
  gamepad(at);
  if (!night) return;
  if (scrollY !== seen || awake || (!reduced.matches && !alone(at))) dirty = true;
  const gap = at - beat;
  beat = at;
  if (!dirty) return void (last = at); // nothing has moved: the picture can stay as it is
  if (!reduced.matches) easeOff(at, gap);
  // With only the rain falling, half as often will do on a phone: it has a battery to look after.
  if (!fine && scrollY === seen && !launching && !(reel.t > 0) && (rested = !rested)) return;
  const dt = Math.min(0.05, (at - last) / 1000 || 0);
  last = at;
  const went = seen < 0 ? 0 : scrollY - seen;
  seen = scrollY;
  dirty = false;

  const quick = (a, b, speed, close = 0.006) => {
    if (reduced.matches || Math.abs(a - b) < close) return b;
    dirty = true;
    return a + (b - a) * (1 - Math.exp(-dt * speed));
  };
  // The canvas can't hang off either end of the page, or the page would grow. A phone may have scrolled on by the time
  // this is seen, so when it's going fast there's more of it ahead than behind.
  lead = quick(lead, reduced.matches ? 0 : clamp(went * 3, -over * 0.85, over * 0.85), 22, 1);
  const tallest = big + 2 * over, top = Math.round(clamp(seen - over + lead, 0, Math.max(0, pageH - tallest)));
  // (and on the way in to one that's further off, whatever we pass)
  const way = launching?.it.box ?? [0, top, 0, top], from = Math.min(top, way[1]), to = Math.max(top + tallest, way[3]);
  const shown = places.filter(({ box: b }) => b[3] + 260 > from && b[1] - 260 < to);

  if (!reduced.matches) {
    time += dt;
    fallen += dt * 1900;
    sky.t += dt;
    walk(dt);
    fly(at, dt, shown);
    changeChannel(at, dt);
    if (at > sky.next && !alone(at)) {
      lightning(0.16);
      sky.next = at + rnd(35000, 70000);
    }
    if (letters.length > 3 && !alone(at) && !letters.some((l) => l.t) && Math.random() < dt / 26) cut(letters[Math.floor(Math.random() * letters.length)], rnd(0.4, 1.0));
  }
  awake = (reduced.matches ? lit.fill(1) && false : burn(dt)) || sky.t < 1.4 || craft.on;
  for (const k of [0, 1]) lens[k] = quick(lens[k], launching ? 0 : aim[k], 4, 0.1);
  if (pointer) {
    beam[0] = quick(beam[0], pointer[0], 9, 0.5);
    beam[1] = quick(beam[1], pointer[1] + seen, 9, 0.5);
    beam[2] = clamp(vw * 0.16, 130, 240);
  }
  beam[3] = quick(beam[3], pointer && !launching ? 0.115 : 0, 5);
  for (const it of places) it.glow = quick(it.glow, it.ready ? (it === hot || launching?.it === it ? 1.22 : hot ? 0.62 : 1) : 0, it.glow < 0.9 ? 2.6 : 6);
  for (const it of places) {
    const on = it === reel.it;
    box.set(it.box, it.i * 4);
    shows.set([on ? reel.now : it.i, on ? reel.spare : it.i, on && reel.t > 0 ? smooth(Math.min(1, reel.t)) : 0, it.ratio ? it.glow : 0], it.i * 4);
  }

  const go = [0, 0, 1, 0];
  const mid = [vw / 2, seen + vh / 2], eye = [mid[0] + lens[0], mid[1] + lens[1], focal];
  canvas.style.transform = `translateY(${top}px)`;
  if (launching && (launching.t += dt) > ENOUGH) land(); // that page isn't coming
  if (launching) {
    // Down the hallway and into the screen, till its lamps are all there is.
    const { it } = launching, [x0, y0, x1, y1] = it.box;
    dirty = true;
    const t = Math.min(1, launching.t / THROUGH), since = launching.t - THROUGH, away = focal + deep[0], room = Math.min(x1 - x0, y1 - y0) * 0.34;
    eye[2] = -deep[0] + away * (Math.max(0.02, room / Math.hypot(vw, vh)) ) ** (t * t * (2 - t));
    // In front of the middle of it before we're at the wall, however far off we were: there's nothing to see inside the wall.
    const across = smooth(clamp((focal - eye[2]) / focal * 1.15, 0, 1));
    eye[0] = mix(eye[0], (x0 + x1) / 2, across);
    eye[1] = mix(eye[1], (y0 + y1) / 2, across);
    // Then through it, into its light; and that clears to its lamps going by, till the page is there.
    go[1] = mix(0.35, 2.4, Math.exp(-Math.max(0, since) * 1.7));
    if (since > 0) launching.far += dt * go[1];
    go[0] = launching.far % 1;
    go[2] = Math.hypot(vw, big) / 2;
    go[3] = since < 0 ? clamp((t - 0.62) / 0.38, 0, 1) ** 2 : Math.exp(-since / 0.12);
    if (go[3] < 0.004) go[3] = 0;
    if (launching.t >= LEAVE && !launching.gone) {
      launching.gone = true;
      location.href = it.el.href;
    }
  }
  night.draw({
    eye, mid, lens, focal, time, plain: PLAIN, shown: shown.map((it) => it.i), box, show: shows, deep, lit, flash: reduced.matches ? 0 : flash(), beam,
    craft: craft.at, craftZ: craft.z, crowd: who, people: line(shown, eye[2]),
    into: launching?.it.i ?? 0, go, through: launching?.t > THROUGH ? launching.it.ground : null,
    wide: vw, page: pageH, top, tall: tallest, fallen, drops: Math.round(clamp((vw * tallest) / 1700, 220, 900)),
  });
  if (!root.classList.contains('drawn')) root.classList.add('drawn');
}

/**
 * Too much for this machine? Draw fewer pixels, and go back if that didn't help: an iPhone saving power caps the
 * frame rate however little there is to draw. Still too much? Then calm down.
 */
function easeOff(at, gap) {
  if (gap < 400) pace += (gap - pace) * 0.08; // (more than that, and the tab was away)
  if (at < lookAt) return;
  if (trial) {
    if (pace > trial.pace * 0.88) [scale, capped] = [trial.scale, true];
    trial = null;
  } else if (pace > 25 && scale > 0.5 && !capped) {
    trial = { pace, scale };
    scale = Math.max(0.5, scale * 0.7);
  } else {
    slow = pace > 45 ? slow + 1 : 0;
    calm ||= slow > 20;
    return;
  }
  lookAt = at + 1500;
  night.resize(vw, big + 2 * over, sharpness() * scale);
}

// ------------------------------------------------------------------ start
let starting = 0;
async function start() {
  const turn = ++starting;
  let made_ = null;
  try {
    made_ = await createNight(canvas, figures(), { REACH, ASPECT: CELL[0] / CELL[1], UNDER: 1 - FEET, places: places.length, fine });
  } catch (e) {
    console.warn('The page could not be drawn:', e);
  }
  if (turn !== starting) return; // the graphics card went away, and came back, while this was being made
  night = made_;
  if (!night) return root.classList.remove('drawn');
  made = null;
  layout();
  // The sign catches a letter at a time.
  if (!reduced.matches && scrollY < 200) for (const l of letters) [l.out, l.t, l.on] = [1.5, rnd(0.25, 0.80), 0];
  for (const it of places) {
    it.img = $('img', it.screen);
    const ready = () => it.img.decode().then(() => {
      if (!night) return;
      show(it);
      it.ready = dirty = true;
      it.el.dataset.on = '1';
    }, () => {});
    // One that's left till it's scrolled to can't be asked for yet: some browsers say no, and wouldn't be asked again.
    if (it.img.loading === 'lazy' && !(it.img.complete && it.img.naturalWidth)) it.img.addEventListener('load', ready, { once: true });
    else ready();
  }
  // The pictures further down wait till this much is up, then come one at a time, before anyone gets there.
  if (navigator.connection?.saveData) return;
  for (const { img } of places) {
    if (img.loading !== 'lazy') continue;
    await new Promise((done) => setTimeout(done, 400));
    if (turn !== starting) return;
    img.loading = 'eager';
    await img.decode().catch(() => {});
  }
}
reel.it = places.find((it) => it.el.dataset.more);
if (reel.it) {
  const games = JSON.parse(reel.it.el.dataset.more);
  reel.names = $$('i', reel.it.el);
  reel.list = [$('img', reel.it.screen).src, ...games];
  [reel.now, reel.spare, reel.next] = [reel.it.i, places.length, 5000];
  if (!games.length || navigator.connection?.saveData) reel.it = null;
}
start();
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  night = null;
  if (launching && !launching.gone) location.href = launching.it.el.href; // nothing to fly into: just go
  starting++;
  root.classList.remove('drawn');
});
canvas.addEventListener('webglcontextrestored', start);
// The first place gets the rest of the first screen, however long the list of them above it.
new ResizeObserver(([top]) => $('main').style.setProperty('--above', `${top.borderBoxSize[0].blockSize}px`)).observe($('.top'));
// Whenever the page has moved anything, build it again.
let settle = 0;
const watch = new ResizeObserver(rebuild);
for (const el of [document.body, $('main'), ...places.map((it) => it.el)]) watch.observe(el);
addEventListener('resize', rebuild);
function rebuild() {
  clearTimeout(settle);
  settle = setTimeout(() => night && !launching && layout(), 60);
}
document.fonts?.ready.then(() => night && layout());
requestAnimationFrame(frame);
