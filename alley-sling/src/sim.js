// Deterministic 2D rigid-body physics & game simulation for Alley Sling.
// Pure ES module (no DOM dependencies) so automated tests can run directly in Node.

import { CAT_TYPES } from './catSprites.js';
import { GROUND_Y, LEVELS, SLING_X, SLING_Y, WORLD_W } from './levels.js';

export const MAX_PULL = 44;
export const LAUNCH_POWER = 7.45;
export const GRAVITY = 265;
export const FIXED_DT = 1 / 120;

export const MATERIALS = {
  wood: { density: 0.0032, hp: 34, restitution: 0.16, friction: 0.58, score: 150 },
  glass: { density: 0.0020, hp: 16, restitution: 0.12, friction: 0.40, score: 180 },
  metal: { density: 0.0055, hp: 78, restitution: 0.18, friction: 0.52, score: 260 },
  concrete: { density: 0.0075, hp: 112, restitution: 0.10, friction: 0.68, score: 320 },
  canister: { density: 0.0028, hp: 14, restitution: 0.22, friction: 0.50, score: 250, explosive: true },
};

const TARGET_SPECS = {
  zurk: { radius: 6.5, hp: 18, mass: 0.55, score: 500 },
  sentinel: { radius: 8.0, hp: 24, mass: 0.85, score: 650 },
  relay: { radius: 7.0, hp: 22, mass: 0.70, score: 600 },
};

const DAMAGE_SPEED_THRESHOLD = 36;
const MEOW_CHAT = [
  { text: 'MEOW!', variant: 'classic' },
  { text: 'MRROW?', variant: 'chirp' },
  { text: 'PRRRT!', variant: 'trill' },
  { text: 'MAOW!', variant: 'classic' },
  { text: 'MEW~', variant: 'chirp' },
  { text: 'MROW!', variant: 'trill' },
];
const MEOW_PULL = [
  { text: 'PRRRT!', variant: 'trill' },
  { text: 'MRRR!', variant: 'chirp' },
];
const MEOW_LAUNCH = [
  { text: 'MEEEOW!', variant: 'yowl' },
  { text: 'MROW!!', variant: 'yowl' },
  { text: 'NYAA!', variant: 'chirp' },
];
const MEOW_DASH = [
  { text: 'YEOW!!', variant: 'yowl' },
  { text: 'MRROW!!', variant: 'yowl' },
];
const MEOW_WIN = [
  { text: 'PURR-MEOW!', variant: 'happy' },
  { text: 'MEOW!!', variant: 'happy' },
];
const B12_LINES = ['*BEEP!*', '*CHIRP*', 'GO OSCAR!', '01001!'];

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function makeBlock(spec, id) {
  const mat = MATERIALS[spec.material] || MATERIALS.wood;
  const area = spec.w * spec.h;
  const mass = Math.max(0.35, area * mat.density);
  const inertia = (mass * (spec.w * spec.w + spec.h * spec.h)) / 12;
  return {
    id,
    x: spec.x,
    y: spec.y,
    w: spec.w,
    h: spec.h,
    angle: spec.angle || 0,
    vx: 0,
    vy: 0,
    av: 0,
    mass,
    invMass: 1 / mass,
    inertia,
    invInertia: 1 / inertia,
    material: spec.material,
    hp: mat.hp,
    maxHp: mat.hp,
    restitution: mat.restitution,
    friction: mat.friction,
    score: mat.score,
    explosive: !!mat.explosive,
    sleeping: true,
    sleepTimer: 0,
    alive: true,
    hitFlash: 0,
  };
}

function makeTarget(spec, id) {
  const cfg = TARGET_SPECS[spec.kind] || TARGET_SPECS.zurk;
  return {
    id,
    kind: spec.kind,
    x: spec.x,
    y: spec.y,
    baseY: spec.y,
    vx: 0,
    vy: 0,
    radius: cfg.radius,
    mass: cfg.mass,
    invMass: 1 / cfg.mass,
    hp: cfg.hp,
    maxHp: cfg.hp,
    score: cfg.score,
    hover: !!spec.hover,
    sweep: spec.sweep || 0.5,
    phase: (id * 1.37) % (Math.PI * 2),
    sleeping: !spec.hover,
    alive: true,
    hitFlash: 0,
  };
}

function makeCatProjectile(typeId, x, y, vx, vy, isMini = false) {
  const cfg = CAT_TYPES[typeId] || CAT_TYPES.oscar;
  const r = isMini ? cfg.radius * 0.78 : cfg.radius;
  const mass = isMini ? cfg.mass * 0.65 : cfg.mass;
  return {
    typeId,
    x,
    y,
    vx,
    vy,
    angle: Math.atan2(vy, vx),
    radius: r,
    mass,
    invMass: 1 / mass,
    inFlight: true,
    abilityUsed: isMini,
    isMini,
    dashTimer: 0,
    slamming: false,
    slamImpactDone: false,
    restTimer: 0,
    alive: true,
    trail: [],
    trailTimer: 0,
  };
}

export function createLevelState(levelIndex = 0) {
  const idx = clamp(levelIndex, 0, LEVELS.length - 1);
  const level = LEVELS[idx];
  return {
    levelIndex: idx,
    level,
    time: 0,
    phase: 'aim', // 'aim' | 'flight' | 'settle' | 'won' | 'lost'
    score: 0,
    stars: 0,
    queue: [...level.cats],
    activeCats: [],
    blocks: level.blocks.map((b, i) => makeBlock(b, i + 1)),
    targets: level.targets.map((t, i) => makeTarget(t, i + 1)),
    particles: [],
    rings: [],
    popups: [],
    events: [], // consumed by audio/UI layer each frame
    aim: {
      dragging: false,
      x: SLING_X,
      y: SLING_Y,
      kbAngle: -0.62,
      kbPower: 0.76,
    },
    camera: {
      x: 140, // starts showing structure then smoothly pans to slingshot
      targetX: 0,
      introTimer: 1.15,
      manualX: null,
    },
    shake: 0,
    settleTimer: 0,
    meowBubble: null,
    b12Bubble: null,
    meowIndex: 0,
    chatterTimer: 1.15,
    pullMeowed: false,
    blinkTimer: 2.2,
    blinking: false,
    accum: 0,
  };
}

export function emitEvent(state, type, data = {}) {
  state.events.push({ type, ...data });
}

export function triggerMeow(state, { mood = 'chat', withB12 = true } = {}) {
  const pool = mood === 'pull' ? MEOW_PULL
    : mood === 'launch' ? MEOW_LAUNCH
    : mood === 'dash' ? MEOW_DASH
    : mood === 'win' ? MEOW_WIN
    : MEOW_CHAT;
  const pick = pool[state.meowIndex % pool.length];
  const b12Line = B12_LINES[state.meowIndex % B12_LINES.length];
  state.meowIndex++;
  state.meowBubble = { text: pick.text, timer: mood === 'launch' || mood === 'dash' ? 1.1 : 1.35, mood };
  if (withB12) {
    state.b12Bubble = { text: b12Line, timer: 1.45, delay: 0.22 };
  }
  state.chatterTimer = 3.6 + Math.random() * 2.4;
  emitEvent(state, 'meow', { variant: pick.variant, mood, withB12 });
}

export function getLaunchVelocity(pullX, pullY) {
  let dx = pullX - SLING_X;
  let dy = pullY - SLING_Y;
  const dist = Math.hypot(dx, dy);
  if (dist > MAX_PULL && dist > 0) {
    dx = (dx / dist) * MAX_PULL;
    dy = (dy / dist) * MAX_PULL;
  }
  return {
    vx: -dx * LAUNCH_POWER,
    vy: -dy * LAUNCH_POWER,
    pullX: SLING_X + dx,
    pullY: SLING_Y + dy,
    power: Math.min(1, dist / MAX_PULL),
  };
}

export function computeTrajectory(vx, vy, steps = 22, dt = 0.055) {
  const pts = [];
  for (let i = 1; i <= steps; i++) {
    const t = i * dt;
    const x = SLING_X + vx * t;
    const y = SLING_Y + vy * t + 0.5 * GRAVITY * t * t;
    if (y > GROUND_Y) break;
    pts.push({ x, y });
  }
  return pts;
}

export function launchCat(state, vx, vy) {
  if (state.phase !== 'aim' || state.queue.length === 0) return false;
  const speed = Math.hypot(vx, vy);
  if (speed < 35) return false;
  const typeId = state.queue.shift();
  const cat = makeCatProjectile(typeId, SLING_X, SLING_Y, vx, vy, false);
  state.activeCats = [cat];
  state.phase = 'flight';
  state.aim.dragging = false;
  state.aim.x = SLING_X;
  state.aim.y = SLING_Y;
  state.camera.introTimer = 0;
  state.camera.manualX = null;
  state.settleTimer = 0;
  state.pullMeowed = false;
  emitEvent(state, 'launch', { typeId });
  if (typeId === 'oscar') {
    triggerMeow(state, { mood: 'launch', withB12: false });
  } else {
    emitEvent(state, 'meow', { variant: 'chirp', mood: 'launch', withB12: false });
  }
  return true;
}

export function launchFromPull(state, pullX, pullY) {
  const { vx, vy, power } = getLaunchVelocity(pullX, pullY);
  if (power < 0.12) {
    state.aim.dragging = false;
    state.aim.x = SLING_X;
    state.aim.y = SLING_Y;
    return false;
  }
  return launchCat(state, vx, vy);
}

export function triggerAbility(state) {
  if (state.phase !== 'flight') return false;
  const primary = state.activeCats.find((c) => c.alive && c.inFlight && !c.abilityUsed);
  if (!primary) return false;

  primary.abilityUsed = true;
  const type = primary.typeId;

  if (type === 'oscar') {
    // Pounce Dash: sharp neon-amber velocity burst forward
    const curSpeed = Math.hypot(primary.vx, primary.vy) || 1;
    let dirX = primary.vx / curSpeed;
    let dirY = primary.vy / curSpeed;
    if (dirX < 0.25) {
      dirX = 0.92;
      dirY = clamp(dirY, -0.35, 0.35);
      const n = Math.hypot(dirX, dirY);
      dirX /= n;
      dirY /= n;
    }
    primary.vx += dirX * 195;
    primary.vy += dirY * 140 - 12;
    primary.dashTimer = 0.4;
    state.rings.push({ x: primary.x, y: primary.y, r: 4, maxR: 26, color: '#ff9b54', alpha: 1 });
    spawnParticles(state, primary.x, primary.y, '#ffba66', 14, 120);
    emitEvent(state, 'ability', { ability: 'dash' });
    triggerMeow(state, { mood: 'dash', withB12: false });
    return true;
  }

  if (type === 'defluxor') {
    // UV/EMP Pulse: cyan shockwave zaps pests/drones and blasts blocks outward
    const radius = 86;
    state.rings.push({ x: primary.x, y: primary.y, r: 6, maxR: radius, color: '#5cf2ff', alpha: 1 });
    state.rings.push({ x: primary.x, y: primary.y, r: 2, maxR: radius * 0.65, color: '#ffffff', alpha: 0.9 });
    spawnParticles(state, primary.x, primary.y, '#5cf2ff', 22, 160);
    state.shake = Math.max(state.shake, 5);
    applyRadialBlast(state, primary.x, primary.y, radius, 190, 44, 105);
    emitEvent(state, 'ability', { ability: 'emp' });
    return true;
  }

  if (type === 'chonker') {
    // Rooftop Slam: heavy downward dive that crushes metal & concrete
    primary.vx *= 0.22;
    primary.vy = Math.max(primary.vy + 220, 325);
    primary.mass *= 1.8;
    primary.invMass = 1 / primary.mass;
    primary.slamming = true;
    state.rings.push({ x: primary.x, y: primary.y, r: 5, maxR: 24, color: '#ffd15c', alpha: 1 });
    spawnParticles(state, primary.x, primary.y, '#ffd15c', 12, 90);
    emitEvent(state, 'ability', { ability: 'slam' });
    return true;
  }

  if (type === 'trio') {
    // Zoomies Split: fan out into 3 glowing kittens
    const baseAngle = Math.atan2(primary.vy, primary.vx);
    const speed = Math.max(145, Math.hypot(primary.vx, primary.vy) * 1.08);
    for (const offset of [-0.25, 0.25]) {
      const a = baseAngle + offset;
      const kitten = makeCatProjectile('trio', primary.x, primary.y, Math.cos(a) * speed, Math.sin(a) * speed, true);
      state.activeCats.push(kitten);
    }
    state.rings.push({ x: primary.x, y: primary.y, r: 4, maxR: 30, color: '#ff6ad5', alpha: 1 });
    spawnParticles(state, primary.x, primary.y, '#ff6ad5', 16, 130);
    emitEvent(state, 'ability', { ability: 'split' });
    return true;
  }

  return false;
}

// --- Particle & Popup Helpers -----------------------------------------------
function spawnParticles(state, x, y, color, count, speed = 90) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = (0.25 + Math.random() * 0.75) * speed;
    state.particles.push({
      x,
      y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s - 28,
      size: Math.random() < 0.45 ? 2 : 3,
      color,
      life: 0.35 + Math.random() * 0.45,
      maxLife: 0.8,
    });
  }
}

function addScore(state, amount, x, y, color = '#fff0d4') {
  state.score += amount;
  state.popups.push({ text: `+${amount}`, x, y, color, life: 0.9 });
}

function materialColor(material) {
  if (material === 'glass') return '#5cf2ff';
  if (material === 'metal') return '#8fa2c7';
  if (material === 'concrete') return '#767a8c';
  if (material === 'canister') return '#5cf2ff';
  return '#c77f46';
}

function wakeNear(state, x, y, radius) {
  const r2 = radius * radius;
  for (const b of state.blocks) {
    if (!b.alive || !b.sleeping) continue;
    const dx = b.x - x;
    const dy = b.y - y;
    if (dx * dx + dy * dy <= r2) {
      b.sleeping = false;
      b.sleepTimer = 0;
    }
  }
  for (const t of state.targets) {
    if (!t.alive || t.hover || !t.sleeping) continue;
    const dx = t.x - x;
    const dy = t.y - y;
    if (dx * dx + dy * dy <= r2) t.sleeping = false;
  }
}

function damageBlock(state, block, dmg, impactSpeed = 80) {
  if (!block.alive || dmg <= 0) return;
  block.sleeping = false;
  block.sleepTimer = 0;
  block.hp -= dmg;
  block.hitFlash = 0.14;
  emitEvent(state, 'hitMaterial', { material: block.material, intensity: clamp(impactSpeed / 180, 0.25, 1) });
  if (block.hp <= 0) {
    block.alive = false;
    addScore(state, block.score, block.x, block.y - 6, materialColor(block.material));
    spawnParticles(state, block.x, block.y, materialColor(block.material), block.material === 'glass' ? 14 : 10, 110);
    wakeNear(state, block.x, block.y - 26, Math.max(block.w, block.h) + 46);
    if (block.explosive) {
      triggerExplosion(state, block.x, block.y);
    }
  } else if (dmg > 10) {
    spawnParticles(state, block.x, block.y, materialColor(block.material), 4, 65);
  }
}

function damageTarget(state, target, dmg) {
  if (!target.alive || dmg <= 0) return;
  target.sleeping = false;
  target.hp -= dmg;
  target.hitFlash = 0.16;
  if (target.hp <= 0) {
    target.alive = false;
    const col = target.kind === 'zurk' ? '#ff6ba8' : target.kind === 'sentinel' ? '#ff6b4a' : '#d645ff';
    addScore(state, target.score, target.x, target.y - 8, col);
    spawnParticles(state, target.x, target.y, col, 16, 135);
    state.rings.push({ x: target.x, y: target.y, r: 3, maxR: 22, color: col, alpha: 0.9 });
    state.shake = Math.max(state.shake, 3);
    emitEvent(state, 'targetPop', { kind: target.kind });
  }
}

function triggerExplosion(state, x, y) {
  const radius = 78;
  state.rings.push({ x, y, r: 5, maxR: radius, color: '#5cf2ff', alpha: 1 });
  state.rings.push({ x, y, r: 3, maxR: radius * 0.65, color: '#ffba66', alpha: 1 });
  spawnParticles(state, x, y, '#5cf2ff', 18, 180);
  spawnParticles(state, x, y, '#ff9b54', 14, 150);
  state.shake = Math.max(state.shake, 7);
  emitEvent(state, 'blast');
  applyRadialBlast(state, x, y, radius, 240, 88, 95);
}

function applyRadialBlast(state, cx, cy, radius, force, blockDamage, targetDamage) {
  for (const b of state.blocks) {
    if (!b.alive) continue;
    const dx = b.x - cx;
    const dy = b.y - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > radius + Math.max(b.w, b.h) * 0.5) continue;
    const falloff = clamp(1 - dist / (radius + 14), 0.18, 1);
    const nx = dist > 0.01 ? dx / dist : 0;
    const ny = dist > 0.01 ? dy / dist : -1;
    b.sleeping = false;
    b.sleepTimer = 0;
    b.vx += nx * force * falloff * Math.min(1.4, b.invMass * 1.4);
    b.vy += (ny * force - 45) * falloff * Math.min(1.4, b.invMass * 1.4);
    b.av += (Math.random() - 0.5) * 4 * falloff;
    damageBlock(state, b, blockDamage * falloff, 160 * falloff);
  }
  for (const t of state.targets) {
    if (!t.alive) continue;
    const dx = t.x - cx;
    const dy = t.y - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > radius + t.radius) continue;
    const falloff = clamp(1 - dist / (radius + 12), 0.25, 1);
    t.sleeping = false;
    if (!t.hover) {
      const nx = dist > 0.01 ? dx / dist : 0;
      const ny = dist > 0.01 ? dy / dist : -1;
      t.vx += nx * force * 0.9 * falloff;
      t.vy += (ny * force - 35) * 0.9 * falloff;
    }
    damageTarget(state, t, targetDamage * falloff);
  }
}

// --- Geometry & Collision Solvers -------------------------------------------
function getObbCorners(b) {
  const c = Math.cos(b.angle);
  const s = Math.sin(b.angle);
  const hw = b.w * 0.5;
  const hh = b.h * 0.5;
  return [
    { x: b.x + (-hw * c - -hh * s), y: b.y + (-hw * s + -hh * c) },
    { x: b.x + (hw * c - -hh * s), y: b.y + (hw * s + -hh * c) },
    { x: b.x + (hw * c - hh * s), y: b.y + (hw * s + hh * c) },
    { x: b.x + (-hw * c - hh * s), y: b.y + (-hw * s + hh * c) },
  ];
}

function projectCorners(corners, ax, ay) {
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < 4; i++) {
    const p = corners[i].x * ax + corners[i].y * ay;
    if (p < min) min = p;
    if (p > max) max = p;
  }
  return { min, max };
}

function obbVsObb(a, b) {
  const ca = getObbCorners(a);
  const cb = getObbCorners(b);
  const axes = [
    { x: Math.cos(a.angle), y: Math.sin(a.angle) },
    { x: -Math.sin(a.angle), y: Math.cos(a.angle) },
    { x: Math.cos(b.angle), y: Math.sin(b.angle) },
    { x: -Math.sin(b.angle), y: Math.cos(b.angle) },
  ];
  let minOverlap = Infinity;
  let bestAxis = null;
  for (const ax of axes) {
    const pa = projectCorners(ca, ax.x, ax.y);
    const pb = projectCorners(cb, ax.x, ax.y);
    const overlap = Math.min(pa.max, pb.max) - Math.max(pa.min, pb.min);
    if (overlap <= 0) return null;
    if (overlap < minOverlap) {
      minOverlap = overlap;
      bestAxis = ax;
    }
  }
  // Orient normal from A -> B
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  let nx = bestAxis.x;
  let ny = bestAxis.y;
  if (dx * nx + dy * ny < 0) {
    nx = -nx;
    ny = -ny;
  }
  // Approximate contact point as average of deepest penetrating vertex
  let bestB = cb[0];
  let minDotB = Infinity;
  for (const p of cb) {
    const d = p.x * nx + p.y * ny;
    if (d < minDotB) {
      minDotB = d;
      bestB = p;
    }
  }
  return { nx, ny, pen: minOverlap, cx: bestB.x, cy: bestB.y };
}

function circleVsObb(circle, b) {
  const c = Math.cos(-b.angle);
  const s = Math.sin(-b.angle);
  const dx = circle.x - b.x;
  const dy = circle.y - b.y;
  const lx = dx * c - dy * s;
  const ly = dx * s + dy * c;
  const hw = b.w * 0.5;
  const hh = b.h * 0.5;
  const clx = clamp(lx, -hw, hw);
  const cly = clamp(ly, -hh, hh);
  const dlx = lx - clx;
  const dly = ly - cly;
  const distSq = dlx * dlx + dly * dly;
  if (distSq >= circle.radius * circle.radius) return null;

  const cosA = Math.cos(b.angle);
  const sinA = Math.sin(b.angle);
  let lnx = 0;
  let lny = -1;
  let pen = circle.radius;
  if (distSq > 0.0001) {
    const dist = Math.sqrt(distSq);
    lnx = dlx / dist;
    lny = dly / dist;
    pen = circle.radius - dist;
  } else {
    // Center is inside OBB; push out along closest face
    const ox = hw - Math.abs(lx);
    const oy = hh - Math.abs(ly);
    if (ox < oy) {
      lnx = lx >= 0 ? 1 : -1;
      lny = 0;
      pen = ox + circle.radius;
    } else {
      lnx = 0;
      lny = ly >= 0 ? 1 : -1;
      pen = oy + circle.radius;
    }
  }
  // Normal from block -> circle
  const nx = lnx * cosA - lny * sinA;
  const ny = lnx * sinA + lny * cosA;
  const cx = b.x + (clx * cosA - cly * sinA);
  const cy = b.y + (clx * sinA + cly * cosA);
  return { nx, ny, pen, cx, cy };
}

function resolveBlockGround(state, b) {
  const corners = getObbCorners(b);
  let deepest = null;
  let maxY = GROUND_Y;
  for (const p of corners) {
    if (p.y > maxY) {
      maxY = p.y;
      deepest = p;
    }
  }
  if (!deepest) return;
  const pen = maxY - GROUND_Y;
  b.y -= pen * 0.85;
  const rx = deepest.x - b.x;
  const ry = deepest.y - b.y;
  const vpx = b.vx - b.av * ry;
  const vpy = b.vy + b.av * rx;
  if (vpy > 0) {
    const rn = rx; // cross(r, (0, -1)) = -rx; using n = (0, -1)
    const denom = b.invMass + rn * rn * b.invInertia;
    const e = vpy > 25 ? b.restitution : 0;
    const j = (-(1 + e) * (-vpy)) / denom;
    b.vy -= j * b.invMass;
    b.av -= rx * j * b.invInertia;
    // Ground friction
    const tx = 1;
    const vt = vpx * tx;
    const rt = -ry;
    const tDenom = b.invMass + rt * rt * b.invInertia;
    let jt = -vt / tDenom;
    const maxF = j * b.friction;
    jt = clamp(jt, -maxF, maxF);
    b.vx += jt * b.invMass;
    b.av -= ry * jt * b.invInertia;
    if (vpy > DAMAGE_SPEED_THRESHOLD * 1.45) {
      damageBlock(state, b, (vpy - DAMAGE_SPEED_THRESHOLD * 1.45) * 0.28, vpy);
    }
  }
}

function resolveBlockPair(state, a, b) {
  if (a.sleeping && b.sleeping) return;
  const col = obbVsObb(a, b);
  if (!col) return;
  const { nx, ny, pen, cx, cy } = col;
  const rax = cx - a.x;
  const ray = cy - a.y;
  const rbx = cx - b.x;
  const rby = cy - b.y;
  const vax = a.vx - a.av * ray;
  const vay = a.vy + a.av * rax;
  const vbx = b.vx - b.av * rby;
  const vby = b.vy + b.av * rbx;
  const rvx = vbx - vax;
  const rvy = vby - vay;
  const velAlongNormal = rvx * nx + rvy * ny;

  // Wake sleeping partner only on real impact
  if (a.sleeping && Math.abs(velAlongNormal) > 14) {
    a.sleeping = false;
    a.sleepTimer = 0;
  }
  if (b.sleeping && Math.abs(velAlongNormal) > 14) {
    b.sleeping = false;
    b.sleepTimer = 0;
  }
  if (a.sleeping && b.sleeping) return;

  const invMassA = a.sleeping ? 0 : a.invMass;
  const invMassB = b.sleeping ? 0 : b.invMass;
  const invInA = a.sleeping ? 0 : a.invInertia;
  const invInB = b.sleeping ? 0 : b.invInertia;
  const invMassSum = invMassA + invMassB;
  if (invMassSum === 0) return;

  // Positional correction with slop to keep stacks quiet
  const slop = 0.32;
  const corr = (Math.max(pen - slop, 0) / invMassSum) * 0.45;
  a.x -= nx * corr * invMassA;
  a.y -= ny * corr * invMassA;
  b.x += nx * corr * invMassB;
  b.y += ny * corr * invMassB;

  if (velAlongNormal > 0) return;
  const raCrossN = rax * ny - ray * nx;
  const rbCrossN = rbx * ny - rby * nx;
  const denom = invMassSum + raCrossN * raCrossN * invInA + rbCrossN * rbCrossN * invInB;
  const e = -velAlongNormal > 28 ? Math.min(a.restitution, b.restitution) : 0;
  const j = (-(1 + e) * velAlongNormal) / denom;
  const ix = j * nx;
  const iy = j * ny;

  a.vx -= ix * invMassA;
  a.vy -= iy * invMassA;
  a.av -= raCrossN * j * invInA;
  b.vx += ix * invMassB;
  b.vy += iy * invMassB;
  b.av += rbCrossN * j * invInB;

  // Friction
  const tx = -ny;
  const ty = nx;
  const vt = rvx * tx + rvy * ty;
  const raCrossT = rax * ty - ray * tx;
  const rbCrossT = rbx * ty - rby * tx;
  const tDenom = invMassSum + raCrossT * raCrossT * invInA + rbCrossT * rbCrossT * invInB;
  const mu = Math.sqrt(a.friction * b.friction);
  const jt = clamp(-vt / tDenom, -j * mu, j * mu);
  a.vx -= jt * tx * invMassA;
  a.vy -= jt * ty * invMassA;
  a.av -= raCrossT * jt * invInA;
  b.vx += jt * tx * invMassB;
  b.vy += jt * ty * invMassB;
  b.av += rbCrossT * jt * invInB;

  const impactSpeed = -velAlongNormal;
  if (impactSpeed > DAMAGE_SPEED_THRESHOLD) {
    const dmg = (impactSpeed - DAMAGE_SPEED_THRESHOLD) * 0.32;
    damageBlock(state, a, dmg * clamp(b.mass / a.mass, 0.5, 1.8), impactSpeed);
    damageBlock(state, b, dmg * clamp(a.mass / b.mass, 0.5, 1.8), impactSpeed);
  }
}

function resolveCatBlock(state, cat, b) {
  const col = circleVsObb(cat, b);
  if (!col) return;
  const { nx, ny, pen, cx, cy } = col; // block -> cat
  b.sleeping = false;
  b.sleepTimer = 0;

  const rbx = cx - b.x;
  const rby = cy - b.y;
  const vbx = b.vx - b.av * rby;
  const vby = b.vy + b.av * rbx;
  const rvx = cat.vx - vbx;
  const rvy = cat.vy - vby;
  const velAlongNormal = rvx * nx + rvy * ny;

  const invSum = cat.invMass + b.invMass;
  cat.x += nx * pen * (cat.invMass / invSum);
  cat.y += ny * pen * (cat.invMass / invSum);
  b.x -= nx * pen * (b.invMass / invSum);
  b.y -= ny * pen * (b.invMass / invSum);

  if (velAlongNormal >= 0) return;
  const impactSpeed = -velAlongNormal;
  const rbCrossN = rbx * ny - rby * nx;
  const denom = invSum + rbCrossN * rbCrossN * b.invInertia;
  const e = 0.28;
  const j = (-(1 + e) * velAlongNormal) / denom;
  cat.vx += j * nx * cat.invMass;
  cat.vy += j * ny * cat.invMass;
  b.vx -= j * nx * b.invMass;
  b.vy -= j * ny * b.invMass;
  b.av -= rbCrossN * j * b.invInertia;

  // Material bonus by cat type
  let mult = 1.0;
  if (cat.typeId === 'oscar' && (b.material === 'wood' || b.material === 'glass')) {
    mult = cat.dashTimer > 0 ? 2.2 : 1.35;
  } else if (cat.typeId === 'chonker' && (b.material === 'metal' || b.material === 'concrete')) {
    mult = cat.slamming ? 2.5 : 1.45;
  } else if (cat.typeId === 'trio' && b.material === 'glass') {
    mult = 1.8;
  }

  if (impactSpeed > 22) {
    const dmg = impactSpeed * 0.42 * cat.mass * mult;
    damageBlock(state, b, dmg, impactSpeed);
  }

  // Chonker slam shockwave on first heavy impact
  if (cat.slamming && !cat.slamImpactDone && impactSpeed > 70) {
    cat.slamImpactDone = true;
    state.rings.push({ x: cat.x, y: cat.y, r: 5, maxR: 60, color: '#ffd15c', alpha: 1 });
    spawnParticles(state, cat.x, cat.y, '#ffd15c', 16, 150);
    state.shake = Math.max(state.shake, 6);
    applyRadialBlast(state, cat.x, cat.y, 60, 175, 62, 70);
    emitEvent(state, 'hitMaterial', { material: 'concrete', intensity: 1 });
  }
}

function resolveTargetCollisions(state, t) {
  if (!t.alive) return;
  // Cat vs Target
  for (const cat of state.activeCats) {
    if (!cat.alive) continue;
    const dx = t.x - cat.x;
    const dy = t.y - cat.y;
    const rSum = t.radius + cat.radius;
    const d2 = dx * dx + dy * dy;
    if (d2 >= rSum * rSum) continue;
    const dist = Math.sqrt(d2) || 0.01;
    const nx = dx / dist;
    const ny = dy / dist;
    const rvx = t.vx - cat.vx;
    const rvy = t.vy - cat.vy;
    const impact = -(rvx * nx + rvy * ny);
    t.sleeping = false;
    t.vx += nx * Math.max(40, impact * 0.6);
    t.vy += ny * Math.max(40, impact * 0.6) - 20;
    cat.vx -= nx * impact * 0.2;
    cat.vy -= ny * impact * 0.2;
    damageTarget(state, t, Math.max(26, impact * 0.55 * cat.mass));
    if (!t.alive) return;
  }

  // Block vs Target
  for (const b of state.blocks) {
    if (!b.alive) continue;
    if (b.sleeping && t.sleeping) continue;
    const col = circleVsObb(t, b);
    if (!col) continue;
    const { nx, ny, pen } = col;
    if (!t.hover) {
      t.x += nx * pen * 0.7;
      t.y += ny * pen * 0.7;
    }
    const rvx = t.vx - b.vx;
    const rvy = t.vy - b.vy;
    const impact = -(rvx * nx + rvy * ny);
    if (impact > 0) {
      if (!t.hover) {
        t.vx += nx * impact * 0.6;
        t.vy += ny * impact * 0.6;
      }
      if (impact > 28) {
        damageTarget(state, t, (impact - 20) * 0.55 * Math.max(0.8, b.mass));
        if (!t.alive) return;
      }
    }
  }
}

function hasSupportBelow(state, body, bottomY, halfW) {
  if (bottomY >= GROUND_Y - 2.5) return true;
  for (const other of state.blocks) {
    if (!other.alive || other === body) continue;
    const topY = other.y - other.h * 0.5;
    if (Math.abs(topY - bottomY) > 4.5) continue;
    if (Math.abs(other.x - body.x) < halfW + other.w * 0.5 + 1) return true;
  }
  return false;
}

function subStep(state, dt) {
  // 1. Wake unsupported blocks/targets (e.g. pillar destroyed underneath)
  for (const b of state.blocks) {
    if (!b.alive || !b.sleeping) continue;
    if (!hasSupportBelow(state, b, b.y + b.h * 0.5, b.w * 0.5)) {
      b.sleeping = false;
      b.sleepTimer = 0;
    }
  }
  for (const t of state.targets) {
    if (!t.alive || t.hover || !t.sleeping) continue;
    if (!hasSupportBelow(state, t, t.y + t.radius, t.radius)) {
      t.sleeping = false;
    }
  }

  // 2. Integrate active cats
  for (const cat of state.activeCats) {
    if (!cat.alive) continue;
    cat.vy += GRAVITY * dt;
    cat.x += cat.vx * dt;
    cat.y += cat.vy * dt;
    if (cat.dashTimer > 0) cat.dashTimer = Math.max(0, cat.dashTimer - dt);

    // Trail breadcrumbs
    cat.trailTimer += dt;
    if (cat.trailTimer >= 0.032 && Math.hypot(cat.vx, cat.vy) > 45) {
      cat.trailTimer = 0;
      cat.trail.push({ x: cat.x, y: cat.y });
      if (cat.trail.length > 34) cat.trail.shift();
    }

    // Ground bounce
    if (cat.y + cat.radius > GROUND_Y) {
      const impact = cat.vy;
      cat.y = GROUND_Y - cat.radius;
      cat.vy = -cat.vy * 0.36;
      cat.vx *= 0.72;
      if (Math.abs(cat.vy) < 18) cat.vy = 0;
      if (cat.slamming && !cat.slamImpactDone && impact > 80) {
        cat.slamImpactDone = true;
        state.rings.push({ x: cat.x, y: GROUND_Y, r: 5, maxR: 60, color: '#ffd15c', alpha: 1 });
        spawnParticles(state, cat.x, GROUND_Y - 2, '#ffd15c', 16, 150);
        state.shake = Math.max(state.shake, 6);
        applyRadialBlast(state, cat.x, GROUND_Y - 4, 60, 175, 62, 70);
        emitEvent(state, 'hitMaterial', { material: 'concrete', intensity: 1 });
      }
    }

    const spd = Math.hypot(cat.vx, cat.vy);
    if (spd > 15) cat.angle = Math.atan2(cat.vy, cat.vx);
    if (cat.x > WORLD_W + 60 || cat.x < -60) {
      cat.alive = false;
    } else if (spd < 14 && cat.y + cat.radius >= GROUND_Y - 2) {
      cat.restTimer += dt;
    } else {
      cat.restTimer = 0;
    }
  }

  // 3. Integrate awake blocks
  for (const b of state.blocks) {
    if (!b.alive) continue;
    if (b.hitFlash > 0) b.hitFlash = Math.max(0, b.hitFlash - dt);
    if (b.sleeping) continue;
    b.vy += GRAVITY * dt;
    b.vx *= Math.pow(0.992, dt * 60);
    b.av *= Math.pow(0.96, dt * 60);
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.angle += b.av * dt;
    if (b.x > WORLD_W + 90 || b.x < -90 || b.y > GROUND_Y + 80) {
      b.alive = false;
    }
  }

  // 4. Integrate targets
  for (const t of state.targets) {
    if (!t.alive) continue;
    if (t.hitFlash > 0) t.hitFlash = Math.max(0, t.hitFlash - dt);
    if (t.hover) {
      t.y = t.baseY + Math.sin(state.time * 2.4 + t.phase) * 4.5;
      continue;
    }
    if (t.sleeping) continue;
    t.vy += GRAVITY * dt;
    t.vx *= Math.pow(0.96, dt * 60);
    t.x += t.vx * dt;
    t.y += t.vy * dt;
    if (t.y + t.radius > GROUND_Y) {
      const impact = t.vy;
      t.y = GROUND_Y - t.radius;
      t.vy = -t.vy * 0.25;
      t.vx *= 0.72;
      if (impact > 72) damageTarget(state, t, (impact - 65) * 0.45);
    }
    if (t.x > WORLD_W + 60 || t.x < -60) t.alive = false;
  }

  // 5. Solve collisions (multiple iterations for solid stacks)
  for (let iter = 0; iter < 4; iter++) {
    for (const b of state.blocks) {
      if (!b.alive || b.sleeping) continue;
      resolveBlockGround(state, b);
    }
    for (let i = 0; i < state.blocks.length; i++) {
      const a = state.blocks[i];
      if (!a.alive) continue;
      for (let j = i + 1; j < state.blocks.length; j++) {
        const b = state.blocks[j];
        if (!b.alive) continue;
        resolveBlockPair(state, a, b);
      }
    }
    if (iter === 0) {
      for (const cat of state.activeCats) {
        if (!cat.alive) continue;
        for (const b of state.blocks) {
          if (!b.alive) continue;
          resolveCatBlock(state, cat, b);
        }
      }
      for (const t of state.targets) resolveTargetCollisions(state, t);
    }
  }

  // 6. Put settled blocks back to sleep
  for (const b of state.blocks) {
    if (!b.alive || b.sleeping) continue;
    const spd = Math.hypot(b.vx, b.vy);
    if (spd < 7 && Math.abs(b.av) < 0.12) {
      b.sleepTimer += dt;
      if (b.sleepTimer > 0.42) {
        b.vx = 0;
        b.vy = 0;
        b.av = 0;
        b.sleeping = true;
      }
    } else {
      b.sleepTimer = 0;
    }
  }
}

export function stepSimulation(state, dt, viewW = 400) {
  const clampedDt = Math.min(dt, 0.05);
  state.time += clampedDt;

  // Idle blink for Oscar on perch
  state.blinkTimer -= clampedDt;
  if (state.blinkTimer <= 0) {
    state.blinking = !state.blinking;
    state.blinkTimer = state.blinking ? 0.14 : 2.1 + Math.random() * 2.4;
  }

  // Autonomous chatty Oscar: spontaneously meows while waiting on the perch
  if (state.phase === 'aim' && state.queue[0] === 'oscar' && !state.aim.dragging) {
    state.chatterTimer -= clampedDt;
    if (state.chatterTimer <= 0) {
      triggerMeow(state, { mood: 'chat', withB12: state.meowIndex % 2 === 0 });
    }
  }

  // Speech bubbles
  if (state.meowBubble) {
    state.meowBubble.timer -= clampedDt;
    if (state.meowBubble.timer <= 0) state.meowBubble = null;
  }
  if (state.b12Bubble) {
    if (state.b12Bubble.delay > 0) state.b12Bubble.delay -= clampedDt;
    else {
      state.b12Bubble.timer -= clampedDt;
      if (state.b12Bubble.timer <= 0) state.b12Bubble = null;
    }
  }

  // Fixed-step physics
  state.accum += clampedDt;
  let steps = 0;
  while (state.accum >= FIXED_DT && steps < 8) {
    subStep(state, FIXED_DT);
    state.accum -= FIXED_DT;
    steps++;
  }

  // Visual particles, shockwave rings, popups
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const p = state.particles[i];
    p.vy += GRAVITY * 0.7 * clampedDt;
    p.x += p.vx * clampedDt;
    p.y += p.vy * clampedDt;
    p.life -= clampedDt;
    if (p.life <= 0) state.particles.splice(i, 1);
  }
  for (let i = state.rings.length - 1; i >= 0; i--) {
    const r = state.rings[i];
    r.r += (r.maxR - r.r) * Math.min(1, clampedDt * 12) + 45 * clampedDt;
    r.alpha -= clampedDt * 2.6;
    if (r.alpha <= 0 || r.r >= r.maxR) state.rings.splice(i, 1);
  }
  for (let i = state.popups.length - 1; i >= 0; i--) {
    const p = state.popups[i];
    p.y -= 18 * clampedDt;
    p.life -= clampedDt;
    if (p.life <= 0) state.popups.splice(i, 1);
  }
  if (state.shake > 0) state.shake = Math.max(0, state.shake - clampedDt * 18);

  // Check phase transitions (flight -> settle -> aim / won / lost)
  const remainingTargets = state.targets.filter((t) => t.alive).length;
  if (state.phase === 'flight' || state.phase === 'settle') {
    const catsDone = state.activeCats.every((c) => !c.alive || c.restTimer > 0.75);
    const blocksMoving = state.blocks.some((b) => b.alive && !b.sleeping && Math.hypot(b.vx, b.vy) > 10);

    if (remainingTargets === 0) {
      state.settleTimer += clampedDt;
      if (state.settleTimer > 0.85 || (!blocksMoving && state.settleTimer > 0.45)) {
        // Award unused cat bonus
        if (state.queue.length > 0) {
          const bonus = state.queue.length * 1000;
          addScore(state, bonus, SLING_X + 20, SLING_Y - 26, '#ffd15c');
        }
        const [s1, s2, s3] = state.level.stars;
        state.stars = state.score >= s3 ? 3 : state.score >= s2 ? 2 : 1;
        state.phase = 'won';
        triggerMeow(state, { mood: 'win', withB12: true });
        emitEvent(state, 'won', { stars: state.stars, score: state.score });
      }
    } else if (catsDone) {
      state.phase = 'settle';
      state.settleTimer += clampedDt;
      if ((!blocksMoving && state.settleTimer > 0.55) || state.settleTimer > 2.4) {
        if (state.queue.length > 0) {
          state.activeCats = [];
          state.phase = 'aim';
          state.settleTimer = 0;
        } else {
          state.phase = 'lost';
          emitEvent(state, 'lost');
        }
      }
    }
  }

  // Smooth camera tracking
  const maxCamX = Math.max(0, WORLD_W - viewW);
  if (state.camera.introTimer > 0) {
    state.camera.introTimer -= clampedDt;
    state.camera.targetX = clamp(185, 0, maxCamX);
  } else if (state.camera.manualX !== null && state.phase === 'aim') {
    state.camera.targetX = clamp(state.camera.manualX, 0, maxCamX);
  } else if (state.phase === 'flight' && state.activeCats.length > 0) {
    const lead = state.activeCats.reduce((best, c) => (c.alive && (!best || c.x > best.x) ? c : best), null);
    if (lead) {
      state.camera.targetX = clamp(lead.x - viewW * 0.38, 0, maxCamX);
    }
  } else if (state.phase === 'aim') {
    state.camera.targetX = 0;
  }
  state.camera.x += (state.camera.targetX - state.camera.x) * Math.min(1, clampedDt * 5.5);
}
