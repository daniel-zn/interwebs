import * as T from '../vendor/three.js';
import { Sound } from './audio.js';
import { bleed } from './bleed.js';
import { Game } from './game.js';
import { Picture, TIERS, guessTier, lit, makeMaterials } from './gfx.js';
import { AIR } from './glsl.js';
import { Input } from './input.js';
import { Baker, LIGHT } from './planet.js';
import { Sheet } from './signs.js';
import { CURIOS, cleanName, suggestName } from './state.js';
import { UI } from './ui.js';

const $ = (id) => document.getElementById(id);
const canvas = $('game');
const query = new URLSearchParams(location.search);
const KEEP = 'slip42.worlds';

function sorry(text) {
  $('sorry').textContent = text;
  $('sorry').hidden = false;
  $('begin').hidden = $('wait').hidden = true;
}

const load = () => {
  try {
    const l = JSON.parse(localStorage.getItem(KEEP) ?? '[]');
    return Array.isArray(l) ? l.filter((w) => typeof w?.name === 'string') : [];
  } catch {
    return [];
  }
};

/** What shiny things reflect: the hall, roughly. */
function surroundings(renderer) {
  const s = new T.Scene(), rt = new T.WebGLCubeRenderTarget(128, { type: T.HalfFloatType }), cam = new T.CubeCamera(0.1, 100, rt);
  s.add(new T.Mesh(new T.SphereGeometry(40, 24, 16), lit({
    side: T.BackSide,
    fragment: `void main() { vec3 d = normalize(vOwn); vec3 c = hazeColor(d) * 1.9;
      vec2 g = vec2(atan(d.x, d.z) * 5., d.y * 9.); vec2 f = abs(fract(g) - .5);
      c += vec3(5., 3.1, 1.5) * smoothstep(.12, .06, max(f.x, f.y)) * smoothstep(.15, .4, d.y);
      c += vec3(.55, .30, .16) * smoothstep(.72, .80, -d.z) * 1.2;
      c = mix(c, vec3(.16, .11, .07), smoothstep(-.15, -.5, d.y));
      col = vec4(c, 1.); }`,
  })));
  cam.update(renderer, s);
  return rt.texture;
}

async function start() {
  let renderer;
  try {
    renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', alpha: false, preserveDrawingBuffer: false });
  } catch {
    sorry('The yard needs WebGL 2, which this browser doesn’t offer.');
    return;
  }
  // The lettering is painted onto signs, so it has to be here first.
  await Promise.race([
    Promise.all(['40px "Hammersmith One"', '16px "Courier Prime"', 'bold 16px "Courier Prime"'].map((f) => document.fonts.load(f))),
    new Promise((ok) => setTimeout(ok, 4000)),
  ]).catch(() => {});

  const tierName = TIERS[query.get('quality')] ? query.get('quality') : guessTier(renderer.getContext());
  const tier = { ...TIERS[tierName] };
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.toneMapping = T.NoToneMapping;
  renderer.info.autoReset = false;
  makeMaterials();
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(68, 16 / 9, 0.12, 9000);
  scene.environment = surroundings(renderer);
  scene.environmentIntensity = 0.62;
  const picture = new Picture(renderer, tier);
  const sound = new Sound(), ui = new UI();
  const input = new Input(canvas, { onAction: (kind, e) => act(kind, e), button: $('use') });
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let worlds = load();
  const game = new Game({ scene, camera, baker: new Baker(renderer, tier.bake), tier, sheet: new Sheet(), sound, ui, calm, worlds });

  let paused = false, muted = false;
  const lock = () => {
    if (input.touch || input.locked) return;
    try {
      canvas.requestPointerLock?.()?.catch?.(() => {});
    } catch { /* drag to look instead */ }
  };
  const playing = () => ['shift', 'top', 'ride'].includes(game.phase);
  const begin = () => {
    if (!game.begin()) return;
    $('title').classList.add('gone');
    document.body.classList.add('playing');
    $('menu').hidden = false;
    $('next').hidden = false;
    canvas.focus({ preventScroll: true });
    lock();
  };
  const setPaused = (on, relock = true) => {
    if (on === paused || (on && (!playing() || !$('naming').hidden))) return;
    paused = on;
    $('pause').hidden = !on;
    document.body.classList.toggle('playing', !on);
    input.clear();
    sound.hush(on);
    if (on) {
      const n = game.shift.seen.size;
      $('seen').textContent = n ? `Curiosities noticed: ${n} of ${CURIOS.length}` : '';
      document.exitPointerLock?.();
      $('resume').focus({ preventScroll: true });
    } else if (relock) {
      canvas.focus({ preventScroll: true });
      lock();
    }
  };
  const setMuted = (on) => {
    muted = on;
    sound.mute(on);
    $('mute').textContent = on ? 'Sound off' : 'Sound on';
    $('mute').setAttribute('aria-pressed', String(on));
  };
  function act(kind, e) {
    if (kind === 'use') {
      if (!paused) game.use();
      return;
    }
    if (kind === 'touch') return;
    if (kind === 'pad') {
      if (e === 9) setPaused(!paused);
      else if (game.phase === 'title') begin();
      else if (game.phase === 'end' && e === 0) again();
      else if (paused) setPaused(false);
      else if (e === 0 || e === 7) game.use();
      else if (e === 3 || e === 8) ui.toggleCard();
      return;
    }
    const button = e.target.tagName === 'BUTTON';
    if (e.code === 'KeyM') setMuted(!muted);
    else if (e.code === 'Escape' || e.code === 'KeyP') setPaused(!paused);
    else if (game.phase === 'title' && ['Enter', 'Space', 'KeyE'].includes(e.code) && !button) begin();
    else if (paused || !playing()) return;
    else if (e.code === 'Tab' || e.code === 'KeyC') ui.toggleCard();
    else if (['KeyE', 'Enter', 'Space'].includes(e.code) && !button) game.use();
  }
  canvas.addEventListener('click', () => {
    if (game.phase === 'title') begin();
    else if (!paused && playing() && !input.locked && !input.touch) {
      // No pointer lock here: a click that wasn't a drag is a hand.
      if (document.pointerLockElement === null && lockFailed && input.dragged < 6) game.use();
      lock();
    }
  });
  let lockFailed = false;
  document.addEventListener('pointerlockerror', () => (lockFailed = true));
  $('begin').addEventListener('click', begin);
  $('resume').addEventListener('click', () => setPaused(false));
  $('menu').addEventListener('click', () => setPaused(true));
  $('next').addEventListener('click', () => {
    ui.toggleCard();
    canvas.focus({ preventScroll: true });
  });
  $('mute').addEventListener('click', () => setMuted(!muted));

  const fresh = () => {
    game.worlds = worlds;
    game.reset();
    ui.caption();
    ui.note();
    ui.prompt('', '');
    ui.next('', '');
    ui.toggleCard(false);
  };
  const again = () => {
    $('ending').hidden = true;
    fresh();
    game.phase = 'title';
    begin();
  };
  $('restart').addEventListener('click', () => {
    setPaused(false, false);
    again();
  });
  $('again').addEventListener('click', again);

  // Naming it.
  game.onName = () => {
    input.typing = true;
    input.clear();
    $('naming').hidden = false;
    document.exitPointerLock?.();
    $('name').value = suggestName();
    if (!input.touch) {
      $('name').focus();
      $('name').select();
    }
  };
  $('another').addEventListener('click', () => {
    $('name').value = suggestName();
  });
  $('naming').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = cleanName($('name').value) || suggestName();
    $('naming').hidden = true;
    input.typing = false;
    $('name').blur();
    canvas.focus({ preventScroll: true });
    lock();
    game.named(name);
  });

  /** A portrait, taken from close by once it's outside. */
  const shoot = () => {
    const g0 = game.planet.group, p = g0.position, s = 2.15, home = [p.clone(), g0.scale.x], was = [camera.position.clone(), camera.quaternion.clone(), camera.fov, camera.aspect];
    const o = picture.mOut.uniforms, exposure = o.exposure.value, hidden = [game.gallery.root, game.ride.rail, game.ride.cab, ...Object.values(game.crew).map((c) => c.g), ...game.yard.group.children.filter((c) => c !== game.yard.dome)].map((g) => [g, g.visible]);
    for (const [g] of hidden) g.visible = false;
    // Well clear of the doors, with the moon beside it and the light coming from one side.
    p.set(60, 270, -4400);
    g0.scale.setScalar(s);
    game.setMoon(0);
    const sun = LIGHT.uSunDir.value, moon = game.moon ? game.moon.position.clone().sub(p).normalize() : new T.Vector3(0, 1, 0), dir = new T.Vector3(), best = { v: -9, d: new T.Vector3(0.5, 0.2, 0.85) };
    for (let i = 0; i < 90; i++) {
      dir.setFromSphericalCoords(1, 1.12 + (i % 3) * 0.16, i * 0.0698);
      const across = Math.sqrt(Math.max(0, 1 - dir.dot(moon) ** 2)), v = Math.min(across, 0.97) * 1.6 - Math.abs(dir.dot(sun) - 0.62) + (dir.dot(moon) > 0 ? 0.05 : 0) + dir.z * 0.1;
      if (v > best.v) Object.assign(best, { v, d: dir.clone() });
    }
    const off = moon.clone().addScaledVector(best.d, -moon.dot(best.d)).multiplyScalar(105 * s);
    camera.position.copy(p).add(off).addScaledVector(best.d, 1150 * s);
    camera.lookAt(p.clone().add(off));
    camera.fov = 46;
    camera.aspect = picture.W / picture.H;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    game.yard.dome.position.copy(camera.position);
    picture.render(scene, camera);
    const out = $('portrait'), g = out.getContext('2d'), side = Math.min(canvas.width, canvas.height);
    g.drawImage(canvas, (canvas.width - side) / 2, (canvas.height - side) / 2, side, side, 0, 0, out.width, out.height);
    for (const [q, v] of hidden) q.visible = v;
    p.copy(home[0]);
    g0.scale.setScalar(home[1]);
    game.setMoon(0);
    camera.position.copy(was[0]);
    camera.quaternion.copy(was[1]);
    camera.fov = was[2];
    camera.aspect = was[3];
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    game.yard.dome.position.copy(camera.position);
    o.exposure.value = exposure;
  };
  game.onEnd = () => {
    const w = game.shift.world, rows = game.shift.describe();
    $('cert-name').textContent = w.name;
    $('cert').replaceChildren(...rows.map(([k, v]) => {
      const d = document.createElement('div'), a = document.createElement('dt'), b = document.createElement('dd');
      a.textContent = k;
      b.textContent = v;
      d.append(a, b);
      return d;
    }));
    $('cert-seen').textContent = `Curiosities noticed: ${game.shift.seen.size} of ${CURIOS.length}`;
    $('ending').hidden = false;
    $('menu').hidden = $('next').hidden = true;
    document.body.classList.remove('playing', 'aim');
    ui.prompt('', '');
    document.exitPointerLock?.();
    input.clear();
    $('again').focus({ preventScroll: true });
    const small = document.createElement('canvas');
    small.width = small.height = 192;
    small.getContext('2d').drawImage($('portrait'), 0, 0, 192, 192);
    worlds = [...worlds, { name: w.name, img: small.toDataURL('image/jpeg', 0.82) }].slice(-6);
    try {
      localStorage.setItem(KEEP, JSON.stringify(worlds));
    } catch { /* private window: they just won't be on the wall next time */ }
  };
  $('save').addEventListener('click', () => {
    const src = $('portrait'), c = document.createElement('canvas');
    c.width = 720;
    c.height = 820;
    const g = c.getContext('2d');
    g.fillStyle = '#ecdfbf';
    g.fillRect(0, 0, 720, 820);
    g.drawImage(src, 20, 20, 680, 680);
    g.fillStyle = '#2a2520';
    g.font = '46px "Hammersmith One", sans-serif';
    g.fillText(game.shift.world.name, 22, 762, 676);
    g.font = '19px "Courier Prime", monospace';
    g.fillText('Built on Slip 42. Oke & Niece, Worldwrights.', 22, 796, 676);
    c.toBlob((b) => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(b);
      a.download = `${game.shift.world.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'world'}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    }, 'image/png');
  });

  let wasLocked = false;
  document.addEventListener('pointerlockchange', () => {
    if (wasLocked && !input.locked && !paused) setPaused(true);
    wasLocked = input.locked;
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) setPaused(true);
    if (sound.ctx) sound.hush(document.hidden || paused);
  });
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    sorry('The graphics card has knocked off early. Reload to call it back.');
  });

  const resize = () => {
    const w = canvas.clientWidth, h = Math.max(1, canvas.clientHeight);
    picture.resize(w, h, devicePixelRatio || 1);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    game.px = picture.H / (2 * Math.tan(camera.fov * Math.PI / 360));
  };
  const paintEdges = bleed(canvas);
  function draw() {
    resize();
    game.touch = input.touch;
    const o = picture.mOut.uniforms;
    o.fade.value = game.fade;
    o.exposure.value = 1.12 + (game.flash ?? 0) * 0.06;
    renderer.info.reset();
    if (game.wantPhoto) {
      game.wantPhoto = false;
      shoot();
    }
    renderer.shadowMap.enabled = true;
    picture.render(scene, camera);
    paintEdges();
  }
  // If frames take too long, draw fewer pixels; if they're easy, go back up a little.
  let slow = 0, quick = 0;
  function adapt(ms) {
    if (ms > 200) return;
    slow = ms > 24 ? slow + 1 : Math.max(0, slow - 2);
    quick = ms < 13 ? quick + 1 : 0;
    if (slow > 45 && picture.scale > 0.5) {
      picture.scale = Math.max(0.5, picture.scale * 0.86);
      slow = 0;
    } else if (quick > 600 && picture.scale < tier.scale) {
      picture.scale = Math.min(tier.scale, picture.scale * 1.08);
      quick = 0;
    }
  }

  let manual = query.has('manual'), last = performance.now();
  function loop(now) {
    requestAnimationFrame(loop);
    const ms = now - last;
    last = now;
    if (paused || document.hidden || manual) return;
    adapt(ms);
    const dt = Math.min(ms / 1000, 0.05);
    game.update(dt, input.read(dt));
    draw();
  }
  // For tests and screenshots: stop the clock and step by hand.
  window.slip42 = {
    game, picture, input, renderer, scene, camera, tierName, AIR,
    step(seconds, dt = 1 / 30) {
      manual = true;
      for (let t = 0; t < seconds - 1e-6; t += dt) game.update(dt, input.read(dt));
    },
    draw, shoot,
    run() {
      manual = false;
    },
  };
  resize();
  game.see(0);
  if (query.has('job')) {
    $('title').classList.add('gone');
    document.body.classList.add('playing');
    $('next').hidden = false;
    $('menu').hidden = false;
    game.skipTo(query.get('job'));
  }
  // Compile everything before the curtain goes up, so nothing stutters later: the pole, the stray and the rest included.
  const early = [game.cloud.g, game.shell, game.cloud.rain, ...Object.values(game.crew).map((c) => c.g), game.planet.shell, game.planet.halo].map((o) => [o, o.visible]);
  for (const [o] of early) o.visible = true;
  if (!game.top.built) game.top.build(game.shift.world);
  game.top.g.visible = true;
  renderer.compile(scene, camera);
  for (const [o, v] of early) o.visible = v;
  game.top.clear();
  game.update(1 / 60, input.read(1 / 60));
  draw();
  document.body.classList.remove('loading');
  requestAnimationFrame(loop);
}

start().catch((e) => {
  console.error(e);
  sorry('Something came loose while opening the yard.');
});
