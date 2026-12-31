// The arcade's behaviour: a drifting pixel starfield, arrow-key / gamepad selection,
// and a short "launch" transition before following a card's link.
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

// ------------------------------------------------------------------ starfield
const sky = document.getElementById('sky');
const ctx = sky.getContext('2d');
const PX = 3; // one star pixel = 3 CSS pixels
let W = 0, H = 0, stars = [], shoot = null, shootIn = 4;

function newStar(x0, y0, x1, y1) {
  const layer = Math.random() < 0.65 ? 0 : Math.random() < 0.7 ? 1 : 2;
  return {
    x: x0 + Math.random() * (x1 - x0), y: y0 + Math.random() * (y1 - y0), layer,
    ph: Math.random() * 7, sp: 0.6 + Math.random() * 2,
    c: layer === 2 ? (Math.random() < 0.3 ? '#9fd8ff' : '#fff6d6') : layer === 1 ? '#8e97cf' : '#4a3f86',
  };
}

// Phones resize the page all the time (the toolbar sliding, pull to reload),
// so the stars stay put: every star keeps its place, and new ones are only
// scattered over sky that has never been shown before.
let maxW = 0, maxH = 0;
function fill(x0, y0, x1, y1) {
  const n = Math.round(((x1 - x0) * (y1 - y0)) / 260);
  for (let i = 0; i < n; i++) stars.push(newStar(x0, y0, x1, y1));
}
function resize() {
  const w = Math.ceil((sky.clientWidth || innerWidth) / PX);
  const h = Math.ceil((sky.clientHeight || innerHeight) / PX);
  if (w === W && h === H) return;
  W = w;
  H = h;
  sky.width = W;
  sky.height = H;
  // New columns on the right (full height), then new rows along the bottom
  // under the old width: together they cover the new sky exactly once.
  if (W > maxW) fill(maxW, 0, W, Math.max(H, maxH));
  if (H > maxH) fill(0, maxH, maxW, H);
  maxW = Math.max(maxW, W);
  maxH = Math.max(maxH, H);
  draw(0);
}

function draw(t) {
  ctx.clearRect(0, 0, W, H);
  for (const s of stars) {
    ctx.fillStyle = s.c;
    if (s.layer === 2 && Math.sin(t * s.sp + s.ph) < -0.6) ctx.fillStyle = '#8e97cf';
    ctx.fillRect(Math.round(s.x), Math.round(s.y), 1, 1);
  }
  if (shoot) {
    for (let i = 0; i < 10; i++) {
      if (i > 4 && i % 2) continue;
      ctx.fillStyle = i < 2 ? '#ffffff' : '#fff6d6';
      ctx.fillRect(Math.round(shoot.x - shoot.vx * i * 0.012), Math.round(shoot.y - shoot.vy * i * 0.012), 1, 1);
    }
  }
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!reduced.matches) {
    for (const s of stars) {
      s.x -= (0.4 + s.layer * 1.1) * dt;
      if (s.x < 0) s.x += maxW; // stars live across the widest sky shown
    }
    if (shoot) {
      shoot.x += shoot.vx * dt;
      shoot.y += shoot.vy * dt;
      if ((shoot.t += dt) > 1) shoot = null;
    } else if ((shootIn -= dt) <= 0) {
      shootIn = 6 + Math.random() * 10;
      shoot = { x: Math.random() * W * 0.7, y: Math.random() * H * 0.4, vx: 70 + Math.random() * 40, vy: 25 + Math.random() * 15, t: 0 };
    }
    draw(now / 1000);
  }
  requestAnimationFrame(frame);
}
addEventListener('resize', resize);
resize();
requestAnimationFrame(frame);

// ------------------------------------------------------------------ selection
const cards = [...document.querySelectorAll('.card')];
let sel = 0;

function select(i, focus = true) {
  if (!cards.length) return;
  sel = (i + cards.length) % cards.length;
  cards.forEach((c, k) => c.classList.toggle('sel', k === sel));
  if (focus) {
    cards[sel].focus({ preventScroll: true });
    cards[sel].scrollIntoView({ block: 'nearest', behavior: reduced.matches ? 'auto' : 'smooth' });
  }
}

/** Nearest card in the row above/below, by horizontal centre. */
function vertical(dir) {
  const r = cards[sel].getBoundingClientRect();
  const cx = r.left + r.width / 2;
  let best = -1, bestScore = Infinity;
  cards.forEach((c, k) => {
    const b = c.getBoundingClientRect();
    const dy = dir > 0 ? b.top - r.bottom : r.top - b.bottom;
    if (k === sel || dy < -1) return;
    const score = dy * 4 + Math.abs(b.left + b.width / 2 - cx);
    if (score < bestScore) {
      bestScore = score;
      best = k;
    }
  });
  return best;
}

function move(key) {
  if (key === 'Home') return select(0);
  if (key === 'End') return select(cards.length - 1);
  const active = cards.indexOf(document.activeElement);
  if (active < 0) return select(sel);
  sel = active;
  if (key === 'ArrowRight') select(sel + 1);
  else if (key === 'ArrowLeft') select(sel - 1);
  else {
    const k = vertical(key === 'ArrowDown' ? 1 : -1);
    if (k >= 0) select(k);
  }
}

/**
 * Enter / Space / gamepad A: launch the focused card (or the selected one).
 * If that card is off screen, bring it into view and select it first, so a
 * launch never happens out of sight.
 */
function go() {
  const card = cards.includes(document.activeElement) ? document.activeElement : cards[sel];
  const r = card.getBoundingClientRect();
  if (r.bottom < 0 || r.top > innerHeight) select(cards.indexOf(card));
  else launch(card);
}

addEventListener('keydown', (e) => {
  // On the link back to the web, Enter is the link's own.
  if (document.activeElement?.matches('.up') && (e.key === 'Enter' || e.key === ' ')) return;
  if (e.altKey || e.ctrlKey || e.metaKey || !cards.length) return;
  if (['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) {
    e.preventDefault();
    move(e.key);
  } else if ((e.key === 'Enter' && !cards.includes(document.activeElement)) || e.key === ' ') {
    // (Enter on a focused card is the link's own click.)
    e.preventDefault();
    go();
  }
});
// Only a mouse that really moves picks a card: scrolling the page under a
// still mouse (with the keyboard or a gamepad) must not steal the selection.
let mouseAt = '';
cards.forEach((c, k) => {
  c.addEventListener('pointermove', (e) => {
    const at = `${e.screenX},${e.screenY}`;
    if (e.pointerType !== 'mouse' || at === mouseAt) return;
    mouseAt = at;
    if (k !== sel) select(k, false);
  });
  c.addEventListener('focus', () => select(k, false));
  c.addEventListener('click', (e) => {
    // Let new-tab / new-window clicks behave normally.
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    if (cards.indexOf(document.activeElement) === k) go();
    else launch(c);
  });
});
select(0, false);

// ------------------------------------------------------------------ launch
let launching = false;
function launch(card) {
  if (launching) return;
  if (reduced.matches) {
    location.href = card.href;
    return;
  }
  launching = true;
  const r = card.getBoundingClientRect();
  document.body.style.setProperty('--x', `${r.left + r.width / 2}px`);
  document.body.style.setProperty('--y', `${r.top + r.height / 2}px`);
  card.classList.add('go');
  document.body.classList.add('launching');
  setTimeout(() => {
    location.href = card.href;
  }, 520);
}
// Coming back with the browser's back button restores the page from cache.
addEventListener('pageshow', () => {
  launching = false;
  document.body.classList.remove('launching');
  cards.forEach((c) => c.classList.remove('go'));
});

// ------------------------------------------------------------------ gamepad
let padLoop = false, prev = {}, repeatAt = 0;
function poll(now) {
  const pad = [...(navigator.getGamepads?.() || [])].find(Boolean);
  if (!pad) {
    padLoop = false;
    return;
  }
  const ax = pad.axes[0] || 0, ay = pad.axes[1] || 0;
  const state = {
    ArrowLeft: pad.buttons[14]?.pressed || ax < -0.5, ArrowRight: pad.buttons[15]?.pressed || ax > 0.5,
    ArrowUp: pad.buttons[12]?.pressed || ay < -0.5, ArrowDown: pad.buttons[13]?.pressed || ay > 0.5,
    A: pad.buttons[0]?.pressed || pad.buttons[9]?.pressed, B: pad.buttons[1]?.pressed,
  };
  for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']) {
    if (state[key] && (!prev[key] || now > repeatAt)) {
      if (!cards.includes(document.activeElement)) select(sel);
      else move(key);
      repeatAt = now + (prev[key] ? 140 : 380);
    }
  }
  if (state.A && !prev.A && cards.length) go();
  if (state.B && !prev.B) location.href = '/'; // back out to the web
  prev = state;
  requestAnimationFrame(poll);
}
addEventListener('gamepadconnected', () => {
  if (!padLoop) {
    padLoop = true;
    requestAnimationFrame(poll);
  }
});
