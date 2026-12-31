import * as T from '../vendor/three.js';
import { Sound } from './audio.js';
import { pack, unpack } from './code.js';
import { bleed } from './bleed.js';
import { Person } from './people.js';
import { Game } from './game.js';
import { scansIn } from './scans.js';
import { Picture, TIERS, guessTier, lit, makeMaterials } from './gfx.js';
import { AIR } from './glsl.js';
import { Input } from './input.js';
import { LIGHT } from './planet.js';
import { PX } from './points.js';
import { Sheet } from './signs.js';
import { CURIOS, cleanName, suggestName } from './state.js';
import { mul } from './sphere.js';
import { UI } from './ui.js';
import { U } from './layout.js';
import { Yard } from './yard.js';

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
    return Array.isArray(l) ? l.filter((w) => typeof w?.name === 'string' && /^data:image\/jpeg/.test(w.img ?? '')) : [];
  } catch {
    return [];
  }
};

/** What shiny things reflect: the hall, roughly, or the open air. */
function surroundings(renderer, outside) {
  const s = new T.Scene(), rt = new T.WebGLCubeRenderTarget(128, { type: T.HalfFloatType }), cam = new T.CubeCamera(0.1, 100, rt);
  s.add(new T.Mesh(new T.SphereGeometry(40, 24, 16), lit({
    side: T.BackSide,
    fragment: outside ? `void main() { vec3 d = normalize(vOwn); float u = max(d.y, 0.);
      vec3 c = mix(vec3(.62, .74, .86), vec3(.10, .25, .55), pow(u, .45)) * 1.3; c = mix(c, vec3(.12, .13, .07), smoothstep(.02, -.06, d.y));
      col = vec4(c, 1.); }` : `void main() { vec3 d = normalize(vOwn); vec3 c = hazeColor(d) * 1.9;
      vec2 g = vec2(atan(d.x, d.z) * 5., d.y * 9.); vec2 f = abs(fract(g) - .5);
      c += vec3(5., 3.1, 1.5) * smoothstep(.12, .06, max(f.x, f.y)) * smoothstep(.15, .4, d.y);
      c += vec3(.55, .30, .16) * smoothstep(.72, .80, -d.z) * 1.2;
      c = mix(c, vec3(.16, .11, .07), smoothstep(-.15, -.5, d.y));
      col = vec4(c, 1.); }`,
  })));
  cam.update(renderer, s);
  return rt.texture;
}

/** What the keys do while there's a long arm in your hands. */
const TOOLKEYS = { KeyR: ['undo'], Backspace: ['undo'], KeyF: ['hand'], KeyX: ['done'], BracketLeft: ['wide', -0.08], BracketRight: ['wide', 0.08], Minus: ['wide', -0.08], Equal: ['wide', 0.08], KeyT: ['next', 1] };

/** The same on a gamepad: B, X, Y, the right shoulder and the cross. */
const TOOLPAD = { 1: ['done'], 2: ['undo'], 3: ['next', 1], 5: ['next', 1], 12: ['hand'], 14: ['wide', -0.08], 15: ['wide', 0.08] };

/** And what they do while you've got your hands on the wheels. */
const MAKEKEYS = { KeyW: ['wheel', -1], ArrowUp: ['wheel', -1], KeyS: ['wheel', 1], ArrowDown: ['wheel', 1], KeyA: ['turn', -1], ArrowLeft: ['turn', -1], KeyD: ['turn', 1], ArrowRight: ['turn', 1], KeyR: ['any'], KeyX: ['leave'] };
const MAKEPAD = { 12: ['wheel', -1], 13: ['wheel', 1], 14: ['turn', -1], 15: ['turn', 1], 2: ['any'], 0: ['done'], 1: ['leave'] };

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
  makeMaterials(tier, renderer);
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(68, 16 / 9, 0.12, 30000);
  const indoors = surroundings(renderer), outdoors = surroundings(renderer, true);
  scene.environment = indoors;
  scene.environmentIntensity = 0.62;
  const picture = new Picture(renderer, tier);
  const sound = new Sound(), ui = new UI();
  const input = new Input(canvas, { onAction: (kind, e) => act(kind, e), button: $('use') });
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let worlds = load();
  const yard = new Yard(tier, indoors);
  Person.tier = tierName;
  const game = new Game({ renderer, scene, camera, yard, tier, sheet: new Sheet(), sound, ui, calm, worlds });
  Object.assign(game, { indoors, outdoors });

  let paused = false, muted = false;
  const lock = () => {
    if (input.touch || input.locked) return;
    try {
      canvas.requestPointerLock?.()?.catch?.(() => {});
    } catch { /* drag to look instead */ }
  };
  const playing = () => ['shift', 'top', 'ride', 'down'].includes(game.phase);
  const loading = () => document.body.classList.contains('loading');
  const begin = (there = false) => {
    if (loading()) return;
    if (!game.begin(there === true)) return;
    $('title').classList.add('gone');
    document.body.classList.add('playing');
    $('menu').hidden = false;
    $('next').hidden = false;
    canvas.focus({ preventScroll: true });
    lock();
  };
  const setPaused = (on, relock = true) => {
    if (on === paused || !$('ending').hidden || (on && (!playing() || !$('naming').hidden))) return;
    paused = on;
    $('pause').hidden = !on;
    document.body.classList.toggle('playing', !on);
    input.clear();
    $('sun').classList.remove('on');
    sound.hush(on);
    if (on) {
      game.companion.hush();
      const n = game.out.on ? 0 : game.shift.seen.size;
      $('restart').textContent = game.out.on ? 'Back to the yard' : 'Start a new shift';
      $('pause-title').textContent = game.out.on ? game.shift.world.name : 'Tea break';
      $('resume').textContent = game.out.on ? 'Stay a bit' : 'Back to work';
      $('link-out').textContent = 'Copy a link to here';
      const [some, all] = game.companion.count;
      $('seen').textContent = [n ? `Curiosities noticed: ${n} of ${CURIOS.length}.` : '', some ? `Entries looked up: ${some} of ${all}.` : ''].filter(Boolean).join(' ');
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
    if (kind === 'wheel') {
      if (!paused && game.companion.wheel_(-Math.sign(e))) return;
      if (!paused && !game.make('turn', Math.sign(e))) game.tool('wide', e * 0.07);
      return;
    }
    if (!paused && game.phase === 'down' && (kind === 'pad' ? e === 1 : e?.code === 'KeyX')) return game.way.stairs();
    if (kind === 'pad' && !paused && MAKEPAD[e] && game.make(...MAKEPAD[e])) return;
    if (kind === 'pad' && !paused && TOOLPAD[e] && game.tool(...TOOLPAD[e])) return;
    if (kind === 'pad') {
      if (e === 9) setPaused(!paused);
      else if (game.phase === 'title') sent ? visit(sent) : begin();
      else if (!$('ending').hidden) e === 0 && $('visit').click();
      else if (paused) setPaused(false);
      else if (e === 0 || e === 7) game.use();
      else if (e === 3 || e === 8) game.out.on ? game.later() : ui.toggleCard();
      else if (e === 2) game.companion.toggle();
      else if (e === 14 || e === 15) game.companion.wheel_(e === 14 ? -1 : 1);
      return;
    }
    const button = e.target.tagName === 'BUTTON';
    if (e.code === 'KeyM') setMuted(!muted);
    else if (e.code === 'Escape' || e.code === 'KeyP') setPaused(!paused);
    else if (game.phase === 'title' && ['Enter', 'Space', 'KeyE'].includes(e.code) && !button) sent ? visit(sent) : begin();
    else if (paused || !playing()) return;
    else if (MAKEKEYS[e.code] && game.make(...MAKEKEYS[e.code])) return;
    else if (/^(Digit|Numpad)[1-4]$/.test(e.code) && game.tool('pick', e.code.at(-1) - 1)) return;
    else if (TOOLKEYS[e.code] && game.tool(...TOOLKEYS[e.code])) return;
    else if (e.code === 'Tab' || e.code === 'KeyC') game.out.on || ui.toggleCard();
    else if (e.code === 'KeyG') game.companion.toggle();
    else if (e.code === 'KeyL') game.later();
    else if (['KeyE', 'Enter', 'Space'].includes(e.code) && !button) game.use();
  }
  $('tools').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || paused) return;
    if (b.dataset.tool) game.tool('pick', +b.dataset.tool);
    else game.tool(b.dataset.do, +(b.dataset.by ?? 0));
    canvas.focus({ preventScroll: true });
  });
  $('book').addEventListener('click', () => {
    if (!paused) game.companion.toggle();
    canvas.focus({ preventScroll: true });
  });
  $('aloud').hidden = !game.companion.voices;
  $('aloud').addEventListener('click', () => {
    const c = game.companion;
    c.hush();
    c.aloud = !c.aloud;
    $('aloud').textContent = c.aloud ? 'The Companion reads aloud' : 'The Companion mumbles';
    $('aloud').setAttribute('aria-pressed', String(c.aloud));
  });
  $('maker').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || paused) return;
    if (b.dataset.make) game.make(b.dataset.make);
    else {
      game.make('wheel', +b.dataset.wheel, true);
      game.make('turn', +b.dataset.by);
    }
    canvas.focus({ preventScroll: true });
  });
  canvas.addEventListener('click', () => {
    if (game.phase === 'title') sent ? visit(sent) : begin();
    else if (!paused && playing() && !input.typing && !input.locked && !input.touch) {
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
    if (game.out.on) return setPaused(true);
    ui.toggleCard();
    canvas.focus({ preventScroll: true });
  });
  $('mute').addEventListener('click', () => setMuted(!muted));

  const fresh = () => {
    game.worlds = worlds;
    game.reset();
    game.code = null;
    ui.caption();
    ui.note();
    ui.prompt('', '');
    ui.next('', '');
    ui.toggleCard(false);
  };
  const again = () => {
    $('ending').hidden = true;
    paused = false;
    sound.hush(false);
    document.body.classList.remove('abroad');
    history.replaceState(null, '', location.pathname + location.search);
    fresh();
    game.phase = 'title';
    begin(true);
  };
  $('restart').addEventListener('click', () => {
    const out = game.out.on;
    setPaused(false, false);
    if (out) yardAgain();
    else again();
  });
  $('again').addEventListener('click', again);

  // Going out to a finished one, by its code: your own, or somebody's link.
  let sent = null;
  const linkTo = (code) => `${location.origin}${location.pathname}#w=${code}`;
  const visit = (code) => {
    if (loading()) return;
    const w = unpack(code);
    if (!w || !game.visit(w)) return;
    $('title').classList.add('gone');
    $('ending').hidden = true;
    document.body.classList.add('playing', 'abroad');
    $('menu').hidden = $('next').hidden = false;
    game.code = code;
    history.replaceState(null, '', `#w=${code}`);
    ui.toggleCard(false);
    canvas.focus({ preventScroll: true });
    lock();
  };
  /** Back to the front page. */
  const yardAgain = () => {
    history.replaceState(null, '', location.pathname + location.search);
    document.body.classList.remove('playing', 'abroad', 'aim');
    document.exitPointerLock?.();
    fresh();
    game.phase = 'title';
    game.see(0);
    game.look(99);
    game.fade = 0;
    game.fadeTo = 1;
    $('menu').hidden = $('next').hidden = true;
    sent = null;
    front();
    if (!game.way.been) game.way.make();
    $('title').classList.remove('gone');
  };
  const front = () => {
    const code = location.hash.match(/^#w=([\w-]+)$/)?.[1], w = code && unpack(code);
    sent = w ? code : null;
    $('go').hidden = !w;
    $('begin').classList.toggle('quiet', !!w);
    $('begin').textContent = w ? 'Or build one' : 'Clock on';
    $('go').textContent = w ? `Go and see ${w.name}` : 'Go and see it';
    document.querySelector('.blurb').textContent = w ? `${w.name} was built here, and somebody’s sent you the way.` : location.hash.startsWith('#w=') ? 'That link’s lost a bit of itself on the way, so there’s no telling which world it was. You could always build one.' : 'It goes out tonight. It isn’t finished.';
    const mine = worlds.filter((q) => q.code && unpack(q.code));
    $('shelf').hidden = !mine.length;
    $('worlds').replaceChildren(...mine.map((q) => {
      const b = document.createElement('button'), i = document.createElement('img'), n = document.createElement('span');
      b.type = 'button';
      i.src = q.img;
      i.alt = '';
      n.textContent = q.name;
      b.append(i, n);
      b.addEventListener('click', () => visit(q.code));
      return b;
    }));
  };
  const copy = async (button, code) => {
    try {
      await navigator.clipboard.writeText(linkTo(code));
      button.textContent = 'Link copied';
    } catch {
      history.replaceState(null, '', `#w=${code}`);
      button.textContent = 'It’s in the address bar';
    }
  };
  $('go').addEventListener('click', () => visit(sent));
  $('visit').addEventListener('click', () => {
    if (!game.out.on) return visit(game.code);
    // It was the form, and there's still a party going on.
    $('ending').hidden = true;
    $('menu').hidden = $('next').hidden = false;
    document.body.classList.add('playing');
    paused = false;
    sound.hush(false);
    canvas.focus({ preventScroll: true });
    lock();
  });
  $('later').addEventListener('click', () => {
    if (!paused) game.later();
    canvas.focus({ preventScroll: true });
  });
  $('link').addEventListener('click', () => copy($('link'), game.code));
  $('link-out').addEventListener('click', () => copy($('link-out'), game.code));
  addEventListener('hashchange', () => game.phase === 'title' && front());
  for (const [type, on] of [['pointerdown', true], ['pointerup', false], ['pointercancel', false], ['pointerleave', false]]) {
    $('sun').addEventListener(type, (e) => {
      e.preventDefault();
      input.hurrying = on;
      $('sun').classList.toggle('on', on);
    });
  }
  front();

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

  /** A portrait, taken from close by once it's outside, with the light coming from one side. */
  const shoot = () => {
    const { planet, far, moon } = game, o = picture.mOut.uniforms, exposure = o.exposure.value, px = PX.value;
    const hidden = yard.group.children.filter((c) => c !== yard.dome && c !== moon).map((g) => [g, g.visible]), sun = LIGHT.uSunDir.value, home = yard.dome.position.clone();
    for (const [g] of hidden) g.visible = false;
    if (moon) moon.visible = true;
    // Well clear of the doors.
    const mid = new T.Vector3(60, 270, -5200), at = moon ? moon.position.clone() : null;
    // Somewhere that sees the half of it that was worked on, mostly lit.
    const face = new T.Vector3(...planet.site.d), best = { v: -9, d: null }, dir = new T.Vector3();
    for (let i = 0; i < 200; i++) {
      dir.setFromSphericalCoords(1, 0.95 + (i % 5) * 0.14, i * 0.0943);
      const v = Math.min(dir.dot(face), 0.80) * 1.2 - Math.abs(dir.dot(sun) - 0.66);
      if (v > best.v) Object.assign(best, { v, d: dir.clone() });
    }
    const d = best.d, cam = new T.PerspectiveCamera(40, picture.W / picture.H, 0.5, 14000), right = new T.Vector3(0, 1, 0).cross(d).normalize(), up = d.clone().cross(right);
    if (moon) moon.position.copy(mid).addScaledVector(right, 290).addScaledVector(up, 250).addScaledVector(d, -60);
    cam.position.copy(mid).addScaledVector(d, 1160);
    cam.up.copy(up);
    cam.lookAt(mid);
    cam.updateMatrixWorld();
    const keep = [far.camera.quaternion.clone(), far.camera.near, far.camera.far, far.camera.fov, far.camera.aspect], eye = mul([d.x, d.y, d.z], 1160 * U);
    LIGHT.uSun.value.setRGB(4.2, 3.9, 3.5);
    LIGHT.uKey.value.setRGB(0, 0, 0);
    LIGHT.uFill.value.setRGB(0.02, 0.03, 0.045);
    planet.look(eye, [[1, 0, 0], [0, 1, 0], [0, 0, 1]], 99);
    planet.look(eye, [[1, 0, 0], [0, 1, 0], [0, 0, 1]], 99);
    Object.assign(far.camera, { near: 700 * U, far: 1600 * U, fov: cam.fov, aspect: cam.aspect });
    far.camera.quaternion.copy(cam.quaternion);
    far.camera.updateProjectionMatrix();
    far.camera.updateMatrixWorld();
    yard.dome.position.copy(cam.position);
    const layers = game.layers();
    layers[0].camera = cam;
    layers[0].before = () => (AIR.uHzD.value = 0);
    layers.length = 2;
    PX.value = picture.H / (2 * Math.tan(cam.fov * Math.PI / 360));
    o.exposure.value = 1.15;
    o.used.value = 0;
    picture.flat = true;
    picture.render(layers);
    picture.flat = false;
    const out = $('portrait'), g = out.getContext('2d'), s = Math.min(canvas.width, canvas.height);
    g.drawImage(canvas, (canvas.width - s) / 2, (canvas.height - s) / 2, s, s, 0, 0, out.width, out.height);
    for (const [q, v] of hidden) q.visible = v;
    if (moon) moon.position.copy(at);
    yard.dome.position.copy(home);
    far.camera.quaternion.copy(keep[0]);
    [far.camera.near, far.camera.far, far.camera.fov, far.camera.aspect] = keep.slice(1);
    o.exposure.value = exposure;
    PX.value = px;
    game.launch(0);
    game.look(99);
  };
  const certify = (w, rows, seen) => {
    $('cert-name').textContent = w.name;
    $('cert').replaceChildren(...rows.map(([k, v]) => {
      const d = document.createElement('div'), a = document.createElement('dt'), b = document.createElement('dd');
      a.textContent = k;
      b.textContent = v;
      d.append(a, b);
      return d;
    }));
    $('cert-seen').textContent = seen;
    $('ending').hidden = false;
    $('menu').hidden = $('next').hidden = true;
    document.body.classList.remove('playing', 'aim');
    ui.prompt('', '');
    document.exitPointerLock?.();
    input.clear();
    $('visit').focus({ preventScroll: true });
  };
  /** The form, filled in. The picture's whatever you were looking at when you signed. */
  game.onSigned = (rows) => {
    draw();
    const out = $('portrait'), s = Math.min(canvas.width, canvas.height);
    out.getContext('2d').drawImage(canvas, (canvas.width - s) / 2, (canvas.height - s) / 2, s, s, 0, 0, out.width, out.height);
    paused = true;
    $('cert-kind').textContent = 'Aftercare, as filled in by the inhabitants';
    $('visit').textContent = 'Stay a bit';
    $('link').textContent = 'Copy a link to it';
    certify(game.shift.world, rows, 'Signed for. Nothing further is required of you. It’s theirs now.');
  };
  game.onEnd = () => {
    const w = game.shift.world;
    $('cert-kind').textContent = 'Oke & Niece, Worldwrights';
    $('visit').textContent = 'Go and see it';
    certify(w, game.shift.describe(), `Curiosities noticed: ${game.shift.seen.size} of ${CURIOS.length}`);
    game.code = pack(w);
    $('link').textContent = 'Copy a link to it';
    const small = document.createElement('canvas');
    small.width = small.height = 192;
    small.getContext('2d').drawImage($('portrait'), 0, 0, 192, 192);
    worlds = [...worlds, { name: w.name, img: small.toDataURL('image/jpeg', 0.82), code: game.code }].slice(-6);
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
    PX.value = picture.H / (2 * Math.tan(camera.fov * Math.PI / 360));
  };
  const paintEdges = bleed(canvas);
  let frameT = 1 / 60, first = true, manual = query.has('manual');
  function draw() {
    resize();
    game.touch = input.touch;
    const o = picture.mOut.uniforms;
    o.fade.value = game.fade;
    o.exposure.value = (1.12 + (game.flash ?? 0) * 0.06) * game.eyes;
    renderer.info.reset();
    if (game.wantPhoto) {
      game.wantPhoto = false;
      shoot();
    }
    renderer.shadowMap.enabled = true;
    if (game.roofed) game.surround.update(game, frameT, first);
    first = false;
    picture.dt = manual ? 99 : frameT;
    o.used.value = game.phase === 'down' ? game.way.used : game.home ? 0.5 : 0;
    picture.render(game.layers());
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

  let last = performance.now();
  function loop(now) {
    requestAnimationFrame(loop);
    const ms = now - last;
    last = now;
    if (paused || document.hidden || manual) return;
    adapt(ms);
    const dt = (frameT = Math.min(ms / 1000, 0.05));
    game.update(dt, input.read(dt));
    draw();
  }
  // For tests and screenshots: stop the clock and step by hand.
  window.slip42 = {
    game, picture, input, renderer, scene, camera, yard, tierName, AIR,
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
  // Compile everything before the curtain goes up, so nothing stutters later: the ground, the stray and the rest included.
  const early = [game.cloud.g, game.shell, game.cloud.rain, ...Object.values(game.crew).map((c) => c.g), game.meadow.g, game.companion.g, ...yard.jets].map((o) => [o, o.visible]);
  for (const [o] of early) o.visible = true;
  if (!game.top.built) game.top.build(game.shift.world);
  game.top.g.visible = true;
  for (const l of game.layers()) {
    l.before();
    for (const m of game.planet.ground.children) m.visible = m.userData.k === game.planet.range[1];
    renderer.compile(l.scene, l.camera);
  }
  for (const [o, v] of early) o.visible = v;
  game.top.clear();
  game.update(1 / 60, input.read(1 / 60));
  draw();
  // Dunnock's the first person you see, so it's worth hanging on a moment. The rest arrive while you're reading the sign.
  await Promise.race([Promise.all([game.crew.dunnock.ready, scansIn()]), new Promise((ok) => setTimeout(ok, 9000))]);
  Person.warm(renderer, scene, camera).catch((e) => console.warn(e));
  document.body.classList.remove('loading');
  // There's a moor to put up, and a hole to dig in it, while you're reading that.
  if (game.phase === 'title') setTimeout(() => game.phase === 'title' && game.way.make(), 400);
  requestAnimationFrame(loop);
}

start().catch((e) => {
  console.error(e);
  sorry('Something came loose while opening the yard.');
});
