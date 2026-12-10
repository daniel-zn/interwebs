// Alley Sling — main entry point, input handling, audio bridge, and UI wiring.

import { SoundEngine } from './audio.js';
import { bleed } from './bleed.js';
import { CAT_TYPES } from './catSprites.js';
import { LEVELS, SLING_X, SLING_Y, WORLD_W } from './levels.js';
import { Renderer } from './render.js';
import {
  createLevelState,
  getLaunchVelocity,
  launchCat,
  launchFromPull,
  MAX_PULL,
  stepSimulation,
  triggerAbility,
  triggerMeow,
} from './sim.js';
import { loadStore, recordLevelResult, saveStore, totalStars } from './storage.js';

// Block iOS Safari pinch-zoom (double-tap zoom is blocked via CSS touch-action).
for (const type of ['gesturestart', 'gesturechange']) {
  document.addEventListener(type, (e) => e.preventDefault(), { passive: false });
}

const params = new URLSearchParams(location.search);
const seed = params.has('seed') ? Number(params.get('seed')) >>> 0 : 7;

const store = loadStore();
const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
const reducedMotion = () => !!(store.settings.reducedMotion ?? motionQuery.matches);

const canvas = document.getElementById('game');
bleed(canvas);
const ctx = canvas.getContext('2d', { alpha: false });
const audio = new SoundEngine();
audio.setMuted(store.settings.muted);
const renderer = new Renderer(seed);

// UI elements
const btnMeow = document.getElementById('btn-meow');
const btnLevels = document.getElementById('btn-levels');
const btnRestart = document.getElementById('btn-restart');
const btnSound = document.getElementById('btn-sound');
const btnHelp = document.getElementById('btn-help');
const hintEl = document.getElementById('hint');
const resultEl = document.getElementById('result');
const resultKicker = document.getElementById('result-kicker');
const resultTitle = document.getElementById('result-title');
const resultStars = document.getElementById('result-stars');
const resultScore = document.getElementById('result-score');
const resultBest = document.getElementById('result-best');
const btnNext = document.getElementById('btn-next');
const btnRetry = document.getElementById('btn-retry');
const btnResLevels = document.getElementById('btn-res-levels');
const levelsDialog = document.getElementById('levels-dialog');
const levelsGrid = document.getElementById('levels-grid');
const levelsStars = document.getElementById('levels-stars');
const helpDialog = document.getElementById('help');
const optSound = document.getElementById('opt-sound');
const optMotion = document.getElementById('opt-motion');
const menuNav = document.querySelector('.hud .buttons');

// ------------------------------------------------------------------ state
let mode = 'title'; // 'title' | 'play'
let sim = createLevelState(0);
sim.camera.x = 0;
sim.camera.introTimer = 0;
let resultShown = false;

// ------------------------------------------------------------------ sizing
let scale = 1;
function resize() {
  const dpr = window.devicePixelRatio || 1;
  const vw = Math.round(window.innerWidth * dpr);
  const vh = Math.round(window.innerHeight * dpr);
  const minW = vw < vh ? 240 : 380;
  const minH = 225;
  scale = Math.max(1, Math.floor(Math.min(vw / minW, vh / minH)));
  const W = Math.ceil(vw / scale);
  const H = Math.ceil(vh / scale);
  canvas.style.width = `${(W * scale) / dpr}px`;
  canvas.style.height = `${(H * scale) / dpr}px`;
  renderer.menuLeft = (menuNav.getBoundingClientRect().left * dpr) / scale;
  if (W === canvas.width && H === canvas.height) return;
  canvas.width = W;
  canvas.height = H;
  ctx.imageSmoothingEnabled = false;
  renderer.resize(W, H);
}

let resizeQueued = false;
window.addEventListener('resize', () => {
  if (resizeQueued) return;
  resizeQueued = true;
  requestAnimationFrame(() => {
    resizeQueued = false;
    resize();
  });
});
resize();

// ------------------------------------------------------------------ UI sync
function syncSettingsUI() {
  btnSound.dataset.on = String(!store.settings.muted);
  btnSound.setAttribute('aria-pressed', String(!store.settings.muted));
  optSound.checked = !store.settings.muted;
  optMotion.checked = reducedMotion();
}
syncSettingsUI();

function setHint(text) {
  if (!text) {
    hintEl.textContent = '';
    hintEl.classList.add('empty');
  } else {
    hintEl.textContent = text;
    hintEl.classList.remove('empty');
  }
}

function renderLevelsGrid() {
  levelsStars.textContent = `STARS EARNED: ${totalStars(store)} / ${LEVELS.length * 3}`;
  levelsGrid.innerHTML = '';
  for (let i = 0; i < LEVELS.length; i++) {
    const lvl = LEVELS[i];
    const saved = store.levels[lvl.id] || { stars: 0, score: 0 };
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `level-card${i === sim.levelIndex && mode === 'play' ? ' active' : ''}`;
    const starText = '★'.repeat(saved.stars) + '☆'.repeat(3 - saved.stars);
    btn.innerHTML = `<span class="l-dist">${lvl.number}. ${lvl.district}</span><span class="l-name">${lvl.name}</span><span class="l-stars">${starText}</span>`;
    btn.addEventListener('click', () => {
      audio.click();
      levelsDialog.close();
      startLevel(i);
    });
    levelsGrid.appendChild(btn);
  }
}

function startLevel(index) {
  audio.unlock();
  mode = 'play';
  resultEl.hidden = true;
  resultShown = false;
  sim = createLevelState(index);
  if (reducedMotion()) {
    sim.camera.introTimer = 0;
    sim.camera.x = 0;
  }
  setHint(sim.level.tip);
  canvas.focus({ preventScroll: true });
}

function showResultCard() {
  resultShown = true;
  const won = sim.phase === 'won';
  resultEl.dataset.outcome = won ? 'won' : 'lost';
  resultKicker.textContent = `${sim.level.district} · LEVEL ${sim.level.number}`;
  resultTitle.textContent = won ? 'SECTOR CLEARED!' : 'OUT OF CATS';
  resultScore.textContent = String(sim.score);

  if (won) {
    const starStr = '★'.repeat(sim.stars) + '☆'.repeat(3 - sim.stars);
    resultStars.textContent = starStr;
    resultStars.setAttribute('aria-label', `${sim.stars} of 3 stars`);
    const rec = recordLevelResult(store, sim.level.id, sim.score, sim.stars);
    resultBest.textContent = rec.isNewBest ? `NEW BEST! (${rec.bestScore})` : `BEST: ${rec.bestScore}`;
    const hasNext = sim.levelIndex < LEVELS.length - 1;
    btnNext.textContent = hasNext ? 'Next level' : 'Play again';
    btnNext.hidden = false;
  } else {
    resultStars.textContent = '☆☆☆';
    resultStars.setAttribute('aria-label', '0 of 3 stars');
    resultBest.textContent = 'TRY A DIFFERENT ANGLE OR ABILITY!';
    btnNext.textContent = 'Retry level';
    btnNext.hidden = false;
  }
  resultEl.hidden = false;
  setHint('');
}

// ------------------------------------------------------------------ coordinate mapping
function pointerToWorld(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const cx = ((clientX - rect.left) / rect.width) * canvas.width;
  const cy = ((clientY - rect.top) / rect.height) * canvas.height;
  const viewOffsetY = canvas.height > 300 ? canvas.height - 255 : canvas.height - 225;
  return {
    wx: cx + sim.camera.x,
    wy: cy - viewOffsetY,
    cx,
    cy,
  };
}

// ------------------------------------------------------------------ pointer / touch input
let dragMode = null; // 'sling' | 'pan' | null
let dragStart = null;
let dragMoved = false;
let lastStretchSfx = 0;

canvas.addEventListener('pointerdown', (e) => {
  if (levelsDialog.open || helpDialog.open || !resultEl.hidden) return;
  audio.unlock();
  if (mode === 'title') {
    startLevel(0);
    return;
  }
  if (sim.phase === 'flight') {
    if (triggerAbility(sim)) setHint('');
    return;
  }
  if (sim.phase !== 'aim') return;

  canvas.setPointerCapture(e.pointerId);
  const p = pointerToWorld(e.clientX, e.clientY);
  const distToSling = Math.hypot(p.wx - SLING_X, p.wy - SLING_Y);
  dragStart = { x: p.wx, y: p.wy, cx: p.cx, camX: sim.camera.x };
  dragMoved = false;

  if (distToSling <= 52) {
    dragMode = 'sling';
    sim.camera.introTimer = 0;
    sim.camera.manualX = 0;
    sim.aim.dragging = true;
    sim.aim.x = p.wx;
    sim.aim.y = p.wy;
  } else {
    dragMode = 'pan';
    sim.camera.introTimer = 0;
  }
});

canvas.addEventListener('pointermove', (e) => {
  if (!dragMode) return;
  const p = pointerToWorld(e.clientX, e.clientY);
  if (dragMode === 'sling') {
    if (Math.hypot(p.wx - dragStart.x, p.wy - dragStart.y) > 7) dragMoved = true;
    sim.aim.x = p.wx;
    sim.aim.y = p.wy;
    const { power } = getLaunchVelocity(p.wx, p.wy);
    const now = performance.now();
    if (power > 0.2 && now - lastStretchSfx > 160) {
      lastStretchSfx = now;
      audio.stretch(power);
    }
    if (power > 0.58 && !sim.pullMeowed && sim.queue[0] === 'oscar') {
      sim.pullMeowed = true;
      triggerMeow(sim, { mood: 'pull', withB12: false });
    }
  } else if (dragMode === 'pan') {
    const dx = dragStart.cx - p.cx;
    if (Math.abs(dx) > 5) dragMoved = true;
    const maxCamX = Math.max(0, WORLD_W - canvas.width);
    sim.camera.manualX = Math.max(0, Math.min(maxCamX, dragStart.camX + dx));
  }
});

function endPointer(e) {
  if (!dragMode) return;
  if (dragMode === 'sling') {
    const p = pointerToWorld(e.clientX, e.clientY);
    const pull = getLaunchVelocity(p.wx, p.wy);
    if (!dragMoved || pull.power < 0.12) {
      // Tapping Oscar on the perch makes him meow!
      sim.aim.dragging = false;
      sim.aim.x = SLING_X;
      sim.aim.y = SLING_Y;
      sim.pullMeowed = false;
      if (!dragMoved) triggerMeow(sim);
    } else {
      const launched = launchFromPull(sim, p.wx, p.wy);
      if (launched) {
        const activeId = sim.activeCats[0]?.typeId;
        const cfg = CAT_TYPES[activeId];
        if (cfg) setHint(cfg.hint);
      }
    }
  }
  dragMode = null;
}

canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);

// ------------------------------------------------------------------ keyboard input
window.addEventListener('keydown', (e) => {
  if (levelsDialog.open || helpDialog.open) {
    if (e.key === 'Escape') {
      levelsDialog.close();
      helpDialog.close();
    }
    return;
  }
  const k = e.key;
  if (mode === 'title' && (k === ' ' || k === 'Enter')) {
    e.preventDefault();
    startLevel(0);
    return;
  }
  if (k === 'r' || k === 'R') {
    e.preventDefault();
    startLevel(sim.levelIndex);
    return;
  }
  if (k === 'l' || k === 'L') {
    e.preventDefault();
    renderLevelsGrid();
    levelsDialog.showModal();
    return;
  }
  if (k === 'h' || k === 'H') {
    e.preventDefault();
    helpDialog.showModal();
    return;
  }
  if (k === 'm' || k === 'M') {
    e.preventDefault();
    audio.unlock();
    triggerMeow(sim);
    return;
  }

  if (!resultEl.hidden) {
    if (k === ' ' || k === 'Enter') {
      e.preventDefault();
      btnNext.click();
    }
    return;
  }

  if (mode !== 'play') return;

  if (sim.phase === 'flight' && (k === ' ' || k === 'Enter')) {
    e.preventDefault();
    if (triggerAbility(sim)) setHint('');
    return;
  }

  if (sim.phase === 'aim') {
    if (k === 'ArrowUp' || k === 'w' || k === 'W') {
      e.preventDefault();
      sim.aim.kbAngle = Math.max(-1.32, sim.aim.kbAngle - 0.06);
      applyKeyboardAimPreview();
    } else if (k === 'ArrowDown' || k === 's' || k === 'S') {
      e.preventDefault();
      sim.aim.kbAngle = Math.min(-0.15, sim.aim.kbAngle + 0.06);
      applyKeyboardAimPreview();
    } else if (k === 'ArrowRight' || k === 'd' || k === 'D') {
      e.preventDefault();
      sim.aim.kbPower = Math.min(1, sim.aim.kbPower + 0.06);
      applyKeyboardAimPreview();
    } else if (k === 'ArrowLeft' || k === 'a' || k === 'A') {
      e.preventDefault();
      sim.aim.kbPower = Math.max(0.28, sim.aim.kbPower - 0.06);
      applyKeyboardAimPreview();
    } else if (k === ' ' || k === 'Enter') {
      e.preventDefault();
      applyKeyboardAimPreview();
      const { vx, vy } = getLaunchVelocity(sim.aim.x, sim.aim.y);
      if (launchCat(sim, vx, vy)) {
        const cfg = CAT_TYPES[sim.activeCats[0]?.typeId];
        if (cfg) setHint(cfg.hint);
      }
    }
  }
});

function applyKeyboardAimPreview() {
  sim.camera.introTimer = 0;
  sim.camera.manualX = 0;
  const pull = sim.aim.kbPower * MAX_PULL;
  sim.aim.dragging = true;
  sim.aim.x = SLING_X - Math.cos(sim.aim.kbAngle) * pull;
  sim.aim.y = SLING_Y - Math.sin(sim.aim.kbAngle) * pull;
}

// ------------------------------------------------------------------ buttons
btnMeow.addEventListener('click', () => {
  audio.unlock();
  triggerMeow(sim, { mood: 'chat', withB12: true });
  drainEvents();
});
btnLevels.addEventListener('click', () => {
  audio.click();
  renderLevelsGrid();
  levelsDialog.showModal();
});
btnRestart.addEventListener('click', () => {
  audio.click();
  startLevel(sim.levelIndex);
});
btnSound.addEventListener('click', () => {
  store.settings.muted = !store.settings.muted;
  audio.setMuted(store.settings.muted);
  saveStore(store);
  syncSettingsUI();
  audio.click();
});
btnHelp.addEventListener('click', () => {
  audio.click();
  helpDialog.showModal();
});
optSound.addEventListener('change', () => {
  store.settings.muted = !optSound.checked;
  audio.setMuted(store.settings.muted);
  saveStore(store);
  syncSettingsUI();
});
optMotion.addEventListener('change', () => {
  store.settings.reducedMotion = optMotion.checked;
  saveStore(store);
  syncSettingsUI();
});
btnNext.addEventListener('click', () => {
  audio.click();
  if (sim.phase === 'won' && sim.levelIndex < LEVELS.length - 1) {
    startLevel(sim.levelIndex + 1);
  } else {
    startLevel(sim.phase === 'won' ? 0 : sim.levelIndex);
  }
});
btnRetry.addEventListener('click', () => {
  audio.click();
  startLevel(sim.levelIndex);
});
btnResLevels.addEventListener('click', () => {
  audio.click();
  resultEl.hidden = true;
  renderLevelsGrid();
  levelsDialog.showModal();
});

// ------------------------------------------------------------------ audio event drain
function drainEvents() {
  while (sim.events.length > 0) {
    const ev = sim.events.shift();
    if (ev.type === 'meow') {
      audio.meow(ev.variant || 'classic');
      if (ev.withB12 !== false) audio.b12Chirp();
    } else if (ev.type === 'launch') {
      audio.launch();
    } else if (ev.type === 'ability') {
      if (ev.ability === 'dash') audio.dash();
      else if (ev.ability === 'emp') audio.emp();
      else if (ev.ability === 'slam') audio.slam();
      else if (ev.ability === 'split') audio.split();
    } else if (ev.type === 'hitMaterial') {
      audio.hitMaterial(ev.material, ev.intensity);
    } else if (ev.type === 'blast') {
      audio.blast();
    } else if (ev.type === 'targetPop') {
      audio.targetPop(ev.kind);
    } else if (ev.type === 'won') {
      audio.win();
    } else if (ev.type === 'lost') {
      audio.fail();
    }
  }
}

// ------------------------------------------------------------------ main loop
let lastTime = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  if (mode === 'title') {
    sim.time += dt;
    sim.blinkTimer -= dt;
    if (sim.blinkTimer <= 0) {
      sim.blinking = !sim.blinking;
      sim.blinkTimer = sim.blinking ? 0.14 : 2.3;
    }
    if (sim.meowBubble) {
      sim.meowBubble.timer -= dt;
      if (sim.meowBubble.timer <= 0) sim.meowBubble = null;
    }
    if (sim.b12Bubble) {
      if (sim.b12Bubble.delay > 0) sim.b12Bubble.delay -= dt;
      else {
        sim.b12Bubble.timer -= dt;
        if (sim.b12Bubble.timer <= 0) sim.b12Bubble = null;
      }
    }
    sim.chatterTimer -= dt;
    if (sim.chatterTimer <= 0) {
      triggerMeow(sim, { mood: 'chat', withB12: sim.meowIndex % 2 === 0 });
    }
    drainEvents();
  } else if (!levelsDialog.open && !helpDialog.open) {
    stepSimulation(sim, dt, canvas.width);
    drainEvents();
    if ((sim.phase === 'won' || sim.phase === 'lost') && !resultShown) {
      showResultCard();
    }
  }

  renderer.draw(ctx, sim, { mode, reducedMotion: reducedMotion() });
}
requestAnimationFrame(frame);

// Expose lightweight debug/test hooks for automated verification
window.__alleySling = {
  getState: () => ({ mode, sim }),
  startLevel,
  launchCat: (vx, vy) => launchCat(sim, vx, vy),
  triggerAbility: () => triggerAbility(sim),
  triggerMeow: () => triggerMeow(sim),
  setAimPull: (pullX, pullY) => {
    sim.camera.introTimer = 0;
    sim.camera.manualX = 0;
    sim.camera.x = 0;
    sim.aim.dragging = true;
    sim.aim.x = pullX;
    sim.aim.y = pullY;
  },
};
