import { Sound } from './audio.js';
import { bleed } from './bleed.js';
import { Game } from './game.js';
import { createGL } from './gl.js';
import { Input } from './input.js';
import { createRenderer, guessTier } from './render.js';
import { createUI } from './ui.js';
import { buildWorld } from './world.js';

const $ = (id) => document.getElementById(id);
const canvas = $('game');
const query = new URLSearchParams(location.search);

function sorry(text) {
  $('sorry').textContent = text;
  $('sorry').hidden = false;
  $('begin').hidden = true;
}

async function start() {
  const gl = createGL(canvas);
  if (!gl) {
    sorry('This walk needs WebGL 2, which this browser doesn’t offer.');
    return;
  }
  const world = buildWorld();
  const sound = new Sound();
  let paused = false;
  let renderer = null;

  const input = new Input(canvas, { onAction: (kind, e) => act(kind, e) });
  const ui = createUI(input);
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const game = new Game(world, sound, ui, { calm });

  const lock = () => {
    if (input.touch || input.locked) return;
    try {
      canvas.requestPointerLock?.()?.catch?.(() => {});
    } catch { /* drag to look instead */ }
  };
  const begin = () => {
    if (!renderer || !game.begin()) return;
    canvas.focus({ preventScroll: true });
    lock();
  };
  const setPaused = (on, resumeLock = true) => {
    if (on === paused || (on && !['walk', 'fall', 'dive', 'cross'].includes(game.phase))) return;
    paused = on;
    $('pause').hidden = !on;
    document.body.classList.toggle('playing', !on);
    input.clear();
    sound.hush(on);
    if (on) {
      document.exitPointerLock?.();
      $('resume').focus({ preventScroll: true });
    } else if (resumeLock) {
      canvas.focus({ preventScroll: true });
      lock();
    }
  };
  const setMuted = (on) => {
    sound.mute(on);
    $('mute').textContent = on ? 'Sound off' : 'Sound on';
    $('mute').setAttribute('aria-pressed', String(on));
  };
  let muted = false;
  function act(kind, e) {
    if (kind === 'douse') {
      if (!paused) game.douse();
    } else if (kind === 'key') {
      if (e.code === 'KeyM') setMuted((muted = !muted));
      else if (['KeyF', 'KeyE'].includes(e.code) && !paused) game.douse();
      else if (e.code === 'Escape' || e.code === 'KeyP') setPaused(!paused);
      else if (game.phase === 'title' && ['Enter', 'Space', 'KeyW', 'ArrowUp'].includes(e.code) && e.target.tagName !== 'BUTTON') begin();
      else if (game.closing && ['Enter', 'Space'].includes(e.code) && e.target.tagName !== 'BUTTON') game.again();
    } else if (kind === 'pad') {
      if (game.phase === 'title') begin();
      else if (game.phase === 'outro' && game.closing) game.again();
      else if (e.buttons[9]?.pressed) setPaused(!paused);
    }
  }
  canvas.addEventListener('click', () => {
    if (game.phase === 'title') begin();
    else if (!paused && game.phase !== 'outro') lock();
  });
  $('begin').addEventListener('click', begin);
  $('resume').addEventListener('click', () => setPaused(false));
  $('menu').addEventListener('click', () => setPaused(true));
  $('mute').addEventListener('click', () => setMuted((muted = !muted)));
  $('restart').addEventListener('click', () => {
    setPaused(false, false);
    document.exitPointerLock?.();
    game.reset();
    sound.reset();
  });
  $('again').addEventListener('click', () => game.again());
  let wasLocked = false;
  document.addEventListener('pointerlockchange', () => {
    if (wasLocked && !input.locked && !paused) setPaused(true);
    wasLocked = input.locked;
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) setPaused(true);
    sound.hush(document.hidden || paused);
  });
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    sorry('The graphics card let go of the lantern. Reload to pick it up again.');
  });

  renderer = await createRenderer(gl, canvas, world, query.get('quality') || guessTier(gl));
  const paintEdges = bleed(canvas);
  document.body.classList.remove('loading');

  let last = performance.now();
  function draw(dt) {
    game.update(dt, input.read(dt));
    renderer.render(game.frame(canvas.clientWidth / Math.max(1, canvas.clientHeight), input.touch ? [0, 0] : input.pointer));
    input.lantern = game.phase === 'walk' ? game.lanternAt : null;
    paintEdges();
  }
  function loop(now) {
    requestAnimationFrame(loop);
    const ms = Math.max(0, now - last); // the first frame can be stamped before the page got here
    last = now;
    if (paused || document.hidden || manual) return;
    renderer.adapt(ms);
    draw(Math.min(ms / 1000, 0.06));
  }
  // For tests and screenshots: stop the clock and step by hand.
  let manual = query.has('manual');
  window.lamplighter = {
    game, renderer, input,
    step(seconds, dt = 1 / 30) {
      manual = true;
      for (let t = 0; t < seconds - 1e-6; t += dt) game.update(dt, input.read(dt));
    },
    draw: () => draw(0),
    run() { manual = false; },
    error: () => gl.getError(),
  };
  if (query.has('s')) {
    ui.begin();
    game.skipTo(Number(query.get('s')));
  }
  if (manual) draw(0);
  requestAnimationFrame(loop);
}

start().catch((e) => {
  console.error(e);
  sorry('Something went wrong lighting the lantern.');
});
