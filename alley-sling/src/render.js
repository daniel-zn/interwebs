// Crisp pixel-art renderer for Alley Sling (Stray-inspired cyberpunk walled city).

import { buildCatSprites, CAT_TYPES } from './catSprites.js';
import { drawText, measureText } from './font.js';
import { GROUND_Y, SLING_X, SLING_Y, WORLD_W } from './levels.js';
import { computeTrajectory, getLaunchVelocity } from './sim.js';
import { buildTargetSprites } from './sprites.js';

const PALETTES = {
  slums: {
    sky: ['#070917', '#0d1129', '#141938', '#1d1d47', '#291f4d'],
    farBuild: '#11152e',
    midBuild: '#181e3b',
    neonA: '#ff9b54',
    neonB: '#5cf2ff',
    neonC: '#ff52c8',
    ground: '#1a1f36',
    groundTop: '#2c3557',
    puddle: '#10152b',
  },
  neon: {
    sky: ['#060718', '#0d0d2e', '#181242', '#261552', '#381959'],
    farBuild: '#111030',
    midBuild: '#1b1642',
    neonA: '#ff52c8',
    neonB: '#5cf2ff',
    neonC: '#ffd15c',
    ground: '#171430',
    groundTop: '#2d2659',
    puddle: '#0e0c24',
  },
  midtown: {
    sky: ['#060d17', '#0a1829', '#0f243b', '#17304d', '#1f3b57'],
    farBuild: '#0d1a2b',
    midBuild: '#14263d',
    neonA: '#39e8b8',
    neonB: '#ff9b54',
    neonC: '#5cf2ff',
    ground: '#152333',
    groundTop: '#2a4159',
    puddle: '#0b1624',
  },
  deadend: {
    sky: ['#090712', '#140e21', '#21142e', '#2e1836', '#3b1c38'],
    farBuild: '#171024',
    midBuild: '#221733',
    neonA: '#ff528e',
    neonB: '#ffaa33',
    neonC: '#5cf2ff',
    ground: '#1d1529',
    groundTop: '#362647',
    puddle: '#120d1c',
  },
  control: {
    sky: ['#050a14', '#081426', '#0d2038', '#132d4a', '#1b3859'],
    farBuild: '#0c1829',
    midBuild: '#13243b',
    neonA: '#5cf2ff',
    neonB: '#ff4254',
    neonC: '#d645ff',
    ground: '#132030',
    groundTop: '#263e59',
    puddle: '#09121f',
  },
};

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Renderer {
  constructor(seed = 7) {
    this.W = 400;
    this.H = 225;
    this.menuLeft = 320;
    this.catSprites = buildCatSprites();
    this.targetSprites = buildTargetSprites();
    this.rain = [];
    this.steam = [];
    this.farBuildings = [];
    this.midBuildings = [];
    this.signs = [];
    this.initBackdrop(seed);
  }

  initBackdrop(seed) {
    const rnd = mulberry32(seed);
    this.farBuildings = [];
    let x = -20;
    while (x < WORLD_W + 120) {
      const w = 26 + Math.floor(rnd() * 34);
      const h = 65 + Math.floor(rnd() * 95);
      const windows = [];
      for (let wy = 8; wy < h - 14; wy += 9) {
        for (let wx = 4; wx < w - 5; wx += 6) {
          if (rnd() < 0.34) {
            windows.push({ x: wx, y: wy, warm: rnd() < 0.55, flicker: rnd() * 10 });
          }
        }
      }
      this.farBuildings.push({ x, w, h, antenna: rnd() < 0.45, windows });
      x += w - 2 + Math.floor(rnd() * 8);
    }

    this.midBuildings = [];
    this.signs = [];
    x = -10;
    let signIdx = 0;
    while (x < WORLD_W + 100) {
      const w = 36 + Math.floor(rnd() * 44);
      const h = 38 + Math.floor(rnd() * 58);
      const hasAc = rnd() < 0.6;
      const hasPipe = rnd() < 0.5;
      this.midBuildings.push({ x, w, h, hasAc, hasPipe });
      if (rnd() < 0.72) {
        const vertical = rnd() < 0.5;
        this.signs.push({
          x: x + 6 + Math.floor(rnd() * Math.max(4, w - 22)),
          y: GROUND_Y - h + 6 + Math.floor(rnd() * Math.max(6, h - 26)),
          w: vertical ? 10 : 22 + Math.floor(rnd() * 14),
          h: vertical ? 24 + Math.floor(rnd() * 14) : 10,
          colKey: ['neonA', 'neonB', 'neonC'][signIdx++ % 3],
          vertical,
          phase: rnd() * 6.28,
        });
      }
      x += w + 4 + Math.floor(rnd() * 14);
    }

    this.rain = [];
    for (let i = 0; i < 68; i++) {
      this.rain.push({
        x: rnd() * 520,
        y: rnd() * 225,
        speed: 135 + rnd() * 70,
        len: 4 + Math.floor(rnd() * 4),
      });
    }

    this.steam = [];
    for (let i = 0; i < 6; i++) {
      this.steam.push({
        x: 135 + i * 86,
        phase: rnd() * 6.28,
      });
    }
  }

  resize(W, H) {
    this.W = W;
    this.H = H;
  }

  draw(ctx, state, { mode = 'play', reducedMotion = false } = {}) {
    const W = this.W;
    const H = this.H;
    const pal = PALETTES[state.level?.palette] || PALETTES.slums;
    const camX = Math.round(state.camera.x);
    const viewOffsetY = H > 300 ? H - 255 : H - 225; // keeps ground comfortably above bottom hint on tall portrait phones

    const shakeX = !reducedMotion && state.shake > 0.2 ? Math.round((Math.random() - 0.5) * state.shake) : 0;
    const shakeY = !reducedMotion && state.shake > 0.2 ? Math.round((Math.random() - 0.5) * state.shake) : 0;

    // 1. Sky gradient (banded pixel art)
    const bands = pal.sky;
    const bandH = Math.ceil((GROUND_Y + viewOffsetY) / bands.length);
    for (let i = 0; i < bands.length; i++) {
      ctx.fillStyle = bands[i];
      ctx.fillRect(0, i * bandH, W, bandH + 1);
      // Subtle pixel dither strip between sky bands
      if (i > 0) {
        ctx.fillStyle = bands[i - 1];
        const dy = i * bandH;
        for (let dx = 0; dx < W; dx += 4) {
          ctx.fillRect(dx, dy, 2, 1);
          ctx.fillRect(dx + 2, dy + 2, 2, 1);
        }
      }
    }

    // Walled-city upper megastructure ceiling beams
    ctx.fillStyle = '#060714';
    ctx.fillRect(0, 0, W, 10);
    for (let gx = -((camX * 0.12) % 48); gx < W; gx += 48) {
      ctx.fillRect(Math.round(gx), 10, 6, 12);
      ctx.fillStyle = pal.neonB;
      ctx.globalAlpha = 0.28;
      ctx.fillRect(Math.round(gx + 14), 6, 18, 2);
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#060714';
    }

    ctx.save();
    ctx.translate(shakeX, viewOffsetY + shakeY);

    // 2. Far parallax megastructures
    const farShift = Math.round(camX * 0.22);
    for (const b of this.farBuildings) {
      const bx = b.x - farShift;
      if (bx + b.w < -10 || bx > W + 10) continue;
      const by = GROUND_Y - b.h;
      ctx.fillStyle = pal.farBuild;
      ctx.fillRect(bx, by, b.w, b.h);
      if (b.antenna) {
        ctx.fillRect(bx + (b.w >> 1), by - 12, 1, 12);
        ctx.fillStyle = pal.neonC;
        ctx.fillRect(bx + (b.w >> 1), by - 13, 1, 1);
      }
      for (const win of b.windows) {
        const glow = Math.sin(state.time * 1.1 + win.flicker) > -0.82;
        if (!glow) continue;
        ctx.fillStyle = win.warm ? '#ffd178' : '#74e8ff';
        ctx.globalAlpha = 0.42;
        ctx.fillRect(bx + win.x, by + win.y, 3, 4);
      }
      ctx.globalAlpha = 1;
    }

    // 3. Midground rooftops, AC units, cables, neon signs & steam vents
    const midShift = Math.round(camX * 0.48);
    for (const b of this.midBuildings) {
      const bx = b.x - midShift;
      if (bx + b.w < -20 || bx > W + 20) continue;
      const by = GROUND_Y - b.h;
      ctx.fillStyle = pal.midBuild;
      ctx.fillRect(bx, by, b.w, b.h);
      // Roof lip
      ctx.fillStyle = pal.groundTop;
      ctx.fillRect(bx - 1, by, b.w + 2, 2);
      if (b.hasAc) {
        ctx.fillStyle = '#252f4d';
        ctx.fillRect(bx + 5, by - 7, 11, 7);
        ctx.fillStyle = '#0d1324';
        ctx.fillRect(bx + 7, by - 5, 4, 3);
      }
      if (b.hasPipe) {
        ctx.fillStyle = '#262f4a';
        ctx.fillRect(bx + b.w - 4, by + 4, 2, b.h - 4);
      }
    }

    // Dangling catenary power cables
    ctx.strokeStyle = '#090c1c';
    ctx.lineWidth = 1;
    for (let i = 0; i < this.midBuildings.length - 1; i += 2) {
      const a = this.midBuildings[i];
      const b = this.midBuildings[i + 1];
      const ax = a.x + a.w - midShift;
      const ay = GROUND_Y - a.h + 4;
      const bx = b.x - midShift;
      const by = GROUND_Y - b.h + 6;
      if (bx < -20 || ax > W + 20) continue;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.quadraticCurveTo((ax + bx) * 0.5, Math.max(ay, by) + 12, bx, by);
      ctx.stroke();
    }

    // Glowing neon signs
    for (const s of this.signs) {
      const sx = s.x - midShift;
      if (sx + s.w < -16 || sx > W + 16) continue;
      const col = pal[s.colKey];
      const flicker = Math.sin(state.time * 7 + s.phase) > -0.94 ? 1 : 0.35;
      ctx.globalAlpha = 0.16 * flicker;
      ctx.fillStyle = col;
      ctx.fillRect(sx - 3, s.y - 3, s.w + 6, s.h + 6);
      ctx.globalAlpha = 0.9 * flicker;
      ctx.fillStyle = '#090d1f';
      ctx.fillRect(sx, s.y, s.w, s.h);
      ctx.strokeStyle = col;
      ctx.lineWidth = 1;
      ctx.strokeRect(sx + 0.5, s.y + 0.5, s.w - 1, s.h - 1);
      // Pixel glyph bars inside neon sign
      ctx.fillStyle = col;
      if (s.vertical) {
        for (let gy = s.y + 3; gy < s.y + s.h - 3; gy += 5) {
          ctx.fillRect(sx + 3, gy, s.w - 6, 2);
        }
      } else {
        for (let gx = sx + 3; gx < sx + s.w - 3; gx += 5) {
          ctx.fillRect(gx, s.y + 3, 3, s.h - 6);
        }
      }
      ctx.globalAlpha = 1;
    }

    // Steam vents rising from midground grates
    if (!reducedMotion) {
      for (const st of this.steam) {
        const sx = st.x - midShift;
        if (sx < -15 || sx > W + 15) continue;
        for (let k = 0; k < 4; k++) {
          const p = (state.time * 0.45 + st.phase + k * 0.25) % 1;
          const py = GROUND_Y - 2 - p * 26;
          const px = sx + Math.sin(p * 6 + st.phase) * 3;
          ctx.fillStyle = '#9db7d9';
          ctx.globalAlpha = (1 - p) * 0.22;
          ctx.fillRect(Math.round(px), Math.round(py), 3 + Math.floor(p * 3), 2);
        }
      }
      ctx.globalAlpha = 1;
    }

    // 4. World-space foreground (ground, puddles, slingshot, structures, targets, Oscar)
    ctx.save();
    ctx.translate(-camX, 0);

    this.drawGround(ctx, pal, state.time, camX, W);
    this.drawSlingshotBack(ctx, state);
    this.drawBlocks(ctx, state);
    this.drawTargets(ctx, state);
    this.drawActiveCats(ctx, state);
    this.drawPerchCatAndB12(ctx, state, mode);
    this.drawSlingshotFront(ctx, state);
    this.drawTrajectory(ctx, state, mode);
    this.drawEffects(ctx, state);

    ctx.restore();

    // 5. Pixel rain streaks (screen-space)
    if (!reducedMotion) {
      ctx.fillStyle = '#8ecfff';
      ctx.globalAlpha = 0.26;
      for (const r of this.rain) {
        const rx = ((r.x - state.time * 28 - camX * 0.7) % (W + 40) + (W + 40)) % (W + 40) - 20;
        const ry = ((r.y + state.time * r.speed) % (GROUND_Y + 8));
        ctx.fillRect(Math.round(rx), Math.round(ry), 1, r.len);
      }
      ctx.globalAlpha = 1;
    }

    ctx.restore();

    // 6. Screen-space UI (Title logo OR In-game pixel HUD)
    if (mode === 'title') {
      this.drawTitleOverlay(ctx, W, H, state.time);
    } else {
      this.drawHud(ctx, state, W);
    }
  }

  drawGround(ctx, pal, time, camX, W) {
    const startX = Math.max(0, camX - 10);
    const width = W + 24;
    ctx.fillStyle = pal.ground;
    ctx.fillRect(startX, GROUND_Y, width, 120);
    ctx.fillStyle = pal.groundTop;
    ctx.fillRect(startX, GROUND_Y, width, 3);
    // Alley pavement tiles
    ctx.fillStyle = '#111529';
    for (let x = 0; x < WORLD_W + 40; x += 24) {
      ctx.fillRect(x, GROUND_Y + 3, 1, 24);
    }
    // Wet neon puddle reflections
    const puddles = [
      { x: 42, w: 42, col: pal.neonA },
      { x: 148, w: 56, col: pal.neonB },
      { x: 268, w: 48, col: pal.neonC },
      { x: 382, w: 62, col: pal.neonB },
      { x: 498, w: 52, col: pal.neonA },
    ];
    for (const p of puddles) {
      ctx.fillStyle = pal.puddle;
      ctx.fillRect(p.x, GROUND_Y + 5, p.w, 6);
      ctx.fillStyle = p.col;
      ctx.globalAlpha = 0.25 + 0.1 * Math.sin(time * 3 + p.x);
      ctx.fillRect(p.x + 4, GROUND_Y + 6, p.w - 8, 2);
      ctx.fillRect(p.x + 9, GROUND_Y + 9, p.w - 18, 1);
      ctx.globalAlpha = 1;
    }
  }

  drawSlingshotBack(ctx, state) {
    // Salvaged rebar + crate perch platform
    ctx.fillStyle = '#252c45';
    ctx.fillRect(SLING_X - 16, GROUND_Y - 12, 32, 12);
    ctx.fillStyle = '#3c476b';
    ctx.fillRect(SLING_X - 16, GROUND_Y - 12, 32, 2);
    // Back fork prong
    ctx.fillStyle = '#3c476b';
    ctx.fillRect(SLING_X + 2, SLING_Y - 2, 4, GROUND_Y - 10 - (SLING_Y - 2));
    ctx.fillStyle = '#5cf2ff';
    ctx.fillRect(SLING_X + 3, SLING_Y - 1, 2, 3);

    // Back elastic band when pulling
    if (state.phase === 'aim' && state.queue.length > 0 && state.aim.dragging) {
      const { pullX, pullY } = getLaunchVelocity(state.aim.x, state.aim.y);
      ctx.strokeStyle = '#ff9b54';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(SLING_X + 4, SLING_Y);
      ctx.lineTo(pullX, pullY);
      ctx.stroke();
    }
  }

  drawSlingshotFront(ctx, state) {
    // Front elastic band
    if (state.phase === 'aim' && state.queue.length > 0 && state.aim.dragging) {
      const { pullX, pullY } = getLaunchVelocity(state.aim.x, state.aim.y);
      ctx.strokeStyle = '#ffd15c';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(SLING_X - 4, SLING_Y);
      ctx.lineTo(pullX, pullY);
      ctx.stroke();
    }
    // Front fork prong
    ctx.fillStyle = '#52618c';
    ctx.fillRect(SLING_X - 6, SLING_Y - 2, 4, 16);
    ctx.fillStyle = '#7e8bb3';
    ctx.fillRect(SLING_X - 5, SLING_Y - 2, 1, 14);
    ctx.fillStyle = '#5cf2ff';
    ctx.fillRect(SLING_X - 5, SLING_Y - 1, 2, 3);
    // Stem down to plinth
    ctx.fillStyle = '#47547a';
    ctx.fillRect(SLING_X - 3, SLING_Y + 13, 6, GROUND_Y - 12 - (SLING_Y + 13));
  }

  drawPerchCatAndB12(ctx, state, mode) {
    // Waiting cats lined up behind the slingshot
    if (mode !== 'title' && state.queue.length > 1) {
      for (let i = 1; i < state.queue.length; i++) {
        const typeId = state.queue[i];
        const spr = this.catSprites[typeId]?.idle;
        if (!spr) continue;
        const qx = SLING_X - 24 - (i - 1) * 20;
        const bob = Math.sin(state.time * 3 + i * 1.4) > 0.7 ? -1 : 0;
        ctx.drawImage(spr, Math.round(qx - spr.width / 2), Math.round(GROUND_Y - spr.height + bob));
      }
    }

    // Current perched cat (Oscar or current crew cat)
    const activeType = state.queue[0];
    if ((state.phase === 'aim' || mode === 'title') && activeType) {
      const set = this.catSprites[activeType] || this.catSprites.oscar;
      let cx = SLING_X;
      let cy = SLING_Y;
      let spr = state.blinking ? set.blink : set.idle;
      if (state.aim.dragging && mode !== 'title') {
        const pull = getLaunchVelocity(state.aim.x, state.aim.y);
        cx = pull.pullX;
        cy = pull.pullY;
        spr = set.crouch;
      }
      if (spr) {
        const dx = Math.round(cx - spr.width / 2);
        const dy = Math.round(cy - spr.height / 2 - 1);
        ctx.drawImage(spr, dx, dy);
        // Cute open-mouth pink blep while Oscar is meowing!
        if (activeType === 'oscar' && state.meowBubble) {
          ctx.fillStyle = '#ff8fab';
          ctx.fillRect(dx + (state.aim.dragging && mode !== 'title' ? 14 : 13), dy + (state.aim.dragging && mode !== 'title' ? 8 : 6), 2, 1);
        }
      }
      // Speech bubble for Oscar's meows on the perch
      if (state.meowBubble) {
        this.drawSpeechBubble(ctx, cx + 2, cy - 16, state.meowBubble.text, '#fff0d4', '#8be6ff');
      }
    }

    // Hovering B-12 companion drone — exclusively shadows Oscar!
    const b12 = this.catSprites.b12;
    if (b12) {
      const flyingOscar = state.activeCats.find((c) => c.alive && c.typeId === 'oscar');
      const oscarQueueIdx = state.queue.indexOf('oscar');
      let bx = null;
      let by = null;
      if (flyingOscar) {
        bx = flyingOscar.x - 14;
        by = flyingOscar.y - 10 + Math.sin(state.time * 8) * 1.5;
      } else if ((state.phase === 'aim' || mode === 'title') && activeType === 'oscar') {
        const baseCx = state.aim.dragging && mode !== 'title'
          ? getLaunchVelocity(state.aim.x, state.aim.y).pullX
          : SLING_X;
        const baseCy = state.aim.dragging && mode !== 'title'
          ? getLaunchVelocity(state.aim.x, state.aim.y).pullY
          : SLING_Y;
        bx = baseCx - 19 + Math.sin(state.time * 1.7) * 2.5;
        by = baseCy - 20 + Math.cos(state.time * 2.6) * 2.5;
      } else if (oscarQueueIdx > 0) {
        bx = SLING_X - 24 - (oscarQueueIdx - 1) * 20;
        by = GROUND_Y - 24 + Math.cos(state.time * 2.6) * 2;
      }
      if (bx !== null) {
        ctx.fillStyle = '#5cf2ff';
        ctx.globalAlpha = 0.24;
        ctx.fillRect(Math.round(bx - 6), Math.round(by - 5), 12, 10);
        ctx.globalAlpha = 1;
        ctx.drawImage(b12, Math.round(bx - b12.width / 2), Math.round(by - b12.height / 2));
        if (state.b12Bubble && state.b12Bubble.delay <= 0) {
          this.drawSpeechBubble(ctx, bx, by - 11, state.b12Bubble.text, '#aafaff', '#5cf2ff');
        }
      }
    }
  }

  drawSpeechBubble(ctx, cx, bottomY, text, fg, border) {
    const tw = measureText(text, 1);
    const padX = 4;
    const bw = tw + padX * 2;
    const bh = 11;
    const x = Math.round(cx - bw / 2);
    const y = Math.round(bottomY - bh);
    ctx.fillStyle = '#090c1c';
    ctx.fillRect(x, y, bw, bh);
    ctx.fillStyle = border;
    ctx.fillRect(x, y, bw, 1);
    ctx.fillRect(x, y + bh - 1, bw, 1);
    ctx.fillRect(x, y, 1, bh);
    ctx.fillRect(x + bw - 1, y, 1, bh);
    ctx.fillRect(Math.round(cx) - 1, y + bh, 2, 2);
    drawText(ctx, text, x + padX, y + 3, fg, 1);
  }

  drawTrajectory(ctx, state, mode) {
    if (mode === 'title' || state.phase !== 'aim' || state.queue.length === 0) return;
    let vx = 0;
    let vy = 0;
    let show = false;
    if (state.aim.dragging) {
      const v = getLaunchVelocity(state.aim.x, state.aim.y);
      if (v.power >= 0.12) {
        vx = v.vx;
        vy = v.vy;
        show = true;
      }
    }
    if (!show) return;
    const pts = computeTrajectory(vx, vy, 20, 0.055);
    const accent = CAT_TYPES[state.queue[0]]?.accent || '#ff9b54';
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const alpha = 1 - i / pts.length;
      ctx.fillStyle = i % 2 === 0 ? accent : '#fff0d4';
      ctx.globalAlpha = alpha * 0.9;
      const sz = i < 6 ? 3 : 2;
      ctx.fillRect(Math.round(p.x - sz / 2), Math.round(p.y - sz / 2), sz, sz);
    }
    ctx.globalAlpha = 1;
  }

  drawBlocks(ctx, state) {
    for (const b of state.blocks) {
      if (!b.alive) continue;
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.angle);
      const hw = b.w / 2;
      const hh = b.h / 2;
      const dmgRatio = 1 - b.hp / b.maxHp;

      if (b.material === 'wood') {
        ctx.fillStyle = b.hitFlash > 0 ? '#ffe0b5' : '#9c5f36';
        ctx.fillRect(-hw, -hh, b.w, b.h);
        ctx.fillStyle = '#c77f46';
        ctx.fillRect(-hw + 1, -hh + 1, b.w - 2, Math.min(3, b.h - 2));
        ctx.fillStyle = '#5c341d';
        ctx.strokeStyle = '#07081a';
        ctx.lineWidth = 1;
        ctx.strokeRect(-hw + 0.5, -hh + 0.5, b.w - 1, b.h - 1);
        // Plank grain
        if (b.w > b.h) {
          ctx.fillRect(-hw + 2, 0, b.w - 4, 1);
        } else {
          ctx.fillRect(0, -hh + 2, 1, b.h - 4);
        }
      } else if (b.material === 'glass') {
        ctx.fillStyle = b.hitFlash > 0 ? '#ffffff' : 'rgba(92, 242, 255, 0.32)';
        ctx.fillRect(-hw, -hh, b.w, b.h);
        ctx.strokeStyle = '#5cf2ff';
        ctx.lineWidth = 1;
        ctx.strokeRect(-hw + 0.5, -hh + 0.5, b.w - 1, b.h - 1);
        ctx.fillStyle = '#d4fcff';
        ctx.fillRect(-hw + 2, -hh + 2, Math.max(1, b.w - 4), 1);
      } else if (b.material === 'metal') {
        ctx.fillStyle = b.hitFlash > 0 ? '#dce8ff' : '#4a5a7a';
        ctx.fillRect(-hw, -hh, b.w, b.h);
        ctx.fillStyle = '#7b8fb5';
        ctx.fillRect(-hw + 1, -hh + 1, b.w - 2, 2);
        // Corrugated ribs / AC slats
        ctx.fillStyle = '#2b354d';
        if (b.w > b.h) {
          for (let gx = -hw + 4; gx < hw - 2; gx += 5) ctx.fillRect(gx, -hh + 2, 1, b.h - 4);
        } else {
          for (let gy = -hh + 4; gy < hh - 2; gy += 5) ctx.fillRect(-hw + 2, gy, b.w - 4, 1);
        }
        ctx.strokeStyle = '#07081a';
        ctx.lineWidth = 1;
        ctx.strokeRect(-hw + 0.5, -hh + 0.5, b.w - 1, b.h - 1);
      } else if (b.material === 'concrete') {
        ctx.fillStyle = b.hitFlash > 0 ? '#cfd4e3' : '#53586b';
        ctx.fillRect(-hw, -hh, b.w, b.h);
        ctx.fillStyle = '#757c94';
        ctx.fillRect(-hw + 1, -hh + 1, b.w - 2, 2);
        ctx.fillStyle = '#343847';
        ctx.fillRect(-hw + 2, -hh + Math.floor(b.h / 2), b.w - 4, 1);
        ctx.strokeStyle = '#07081a';
        ctx.lineWidth = 1;
        ctx.strokeRect(-hw + 0.5, -hh + 0.5, b.w - 1, b.h - 1);
      } else if (b.material === 'canister') {
        // Explosive neon coolant canister
        const pulse = 0.75 + 0.25 * Math.sin(state.time * 6 + b.id);
        ctx.fillStyle = '#1f2b40';
        ctx.fillRect(-hw, -hh, b.w, b.h);
        ctx.fillStyle = '#5cf2ff';
        ctx.globalAlpha = pulse;
        ctx.fillRect(-hw + 2, -hh + 3, b.w - 4, b.h - 6);
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#ff9b54';
        ctx.fillRect(-hw + 1, -1, b.w - 2, 2);
        ctx.strokeStyle = '#07081a';
        ctx.lineWidth = 1;
        ctx.strokeRect(-hw + 0.5, -hh + 0.5, b.w - 1, b.h - 1);
      }

      // Crack marks when damaged
      if (dmgRatio > 0.35) {
        ctx.fillStyle = '#07081a';
        ctx.fillRect(-2, -2, 2, 1);
        ctx.fillRect(0, -1, 2, 2);
        if (dmgRatio > 0.65) {
          ctx.fillRect(-3, 1, 3, 1);
          ctx.fillRect(1, 1, 2, 2);
        }
      }
      ctx.restore();
    }
  }

  drawTargets(ctx, state) {
    for (const t of state.targets) {
      if (!t.alive) continue;
      if (t.kind === 'sentinel') {
        // Sweeping red/amber scanner light cone
        const sway = Math.sin(state.time * 2.1 + t.phase) * t.sweep;
        ctx.save();
        ctx.translate(t.x, t.y + 2);
        ctx.rotate(sway);
        ctx.fillStyle = 'rgba(255, 74, 90, 0.17)';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(-18, 44);
        ctx.lineTo(18, 44);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        const spr = this.targetSprites.sentinel;
        if (spr) ctx.drawImage(spr, Math.round(t.x - spr.width / 2), Math.round(t.y - spr.height / 2));
      } else if (t.kind === 'relay') {
        ctx.fillStyle = 'rgba(214, 69, 255, 0.2)';
        ctx.fillRect(Math.round(t.x - 8), Math.round(t.y - 8), 16, 16);
        const spr = this.targetSprites.relay;
        if (spr) ctx.drawImage(spr, Math.round(t.x - spr.width / 2), Math.round(t.y - spr.height / 2));
      } else {
        // Skittering Zurk pest
        const frameB = Math.floor(state.time * 5 + t.phase) % 2 === 1;
        const spr = frameB ? this.targetSprites.zurkB : this.targetSprites.zurkA;
        ctx.fillStyle = 'rgba(255, 82, 142, 0.22)';
        ctx.fillRect(Math.round(t.x - 7), Math.round(t.y - 5), 14, 10);
        if (spr) ctx.drawImage(spr, Math.round(t.x - spr.width / 2), Math.round(t.y - spr.height / 2));
      }
    }
  }

  drawActiveCats(ctx, state) {
    for (const cat of state.activeCats) {
      if (!cat.alive) continue;
      const cfg = CAT_TYPES[cat.typeId] || CAT_TYPES.oscar;
      const accent = cfg.accent || '#ff9b54';
      const trailCols = cfg.trailColors || [accent, '#fff0d4'];
      // Dotted flight trail (Oscar gets a signature golden/cyan neon trail!)
      for (let i = 0; i < cat.trail.length; i++) {
        const pt = cat.trail[i];
        ctx.fillStyle = trailCols[i % trailCols.length];
        ctx.globalAlpha = 0.28 + (i / cat.trail.length) * 0.65;
        const sz = cat.typeId === 'oscar' && i % 2 === 0 ? 3 : 2;
        ctx.fillRect(Math.round(pt.x), Math.round(pt.y), sz, sz);
      }
      ctx.globalAlpha = 1;

      const set = this.catSprites[cat.typeId] || this.catSprites.oscar;
      const spr = set.fly || set.idle;
      if (!spr) continue;
      ctx.save();
      ctx.translate(Math.round(cat.x), Math.round(cat.y));
      const tilt = Math.max(-0.8, Math.min(0.8, cat.angle));
      ctx.rotate(tilt);
      if (cat.isMini) ctx.scale(0.8, 0.8);
      if (cat.dashTimer > 0 || cat.slamming) {
        ctx.fillStyle = cat.typeId === 'oscar' ? '#5cf2ff' : accent;
        ctx.globalAlpha = 0.38;
        ctx.fillRect(-12, -8, 24, 16);
        ctx.fillStyle = accent;
        ctx.globalAlpha = 0.32;
        ctx.fillRect(-10, -6, 20, 12);
        ctx.globalAlpha = 1;
      }
      ctx.drawImage(spr, -Math.round(spr.width / 2), -Math.round(spr.height / 2));
      if (cat.typeId === 'oscar' && state.meowBubble) {
        ctx.fillStyle = '#ff8fab';
        ctx.fillRect(Math.round(spr.width / 2) - 3, 0, 2, 1);
      }
      ctx.restore();
      if (cat.typeId === 'oscar' && state.meowBubble) {
        this.drawSpeechBubble(ctx, cat.x + 2, cat.y - 14, state.meowBubble.text, '#fff0d4', '#8be6ff');
      }
    }
  }

  drawEffects(ctx, state) {
    // Shockwave rings
    for (const r of state.rings) {
      ctx.strokeStyle = r.color;
      ctx.globalAlpha = Math.max(0, r.alpha);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(Math.round(r.x), Math.round(r.y), Math.round(r.r), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Pixel particles
    for (const p of state.particles) {
      ctx.fillStyle = p.color;
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
    }
    ctx.globalAlpha = 1;

    // Floating score popups
    for (const pop of state.popups) {
      ctx.globalAlpha = Math.min(1, pop.life * 1.6);
      drawText(ctx, pop.text, Math.round(pop.x - 10), Math.round(pop.y), pop.color, 1, '#07081a');
    }
    ctx.globalAlpha = 1;
  }

  drawTitleOverlay(ctx, W, H, time) {
    const title = 'ALLEY SLING';
    const scale = W >= 360 ? 4 : 3;
    const tw = measureText(title, scale);
    const tx = Math.round((W - tw) / 2);
    const ty = Math.round(Math.min(44, H * 0.16));

    // Pixel logo with cyber-indigo drop shadow and warm amber neon glow
    drawText(ctx, title, tx + scale, ty + scale, '#2b1b59', scale);
    drawText(ctx, title, tx, ty, '#ff9b54', scale);
    // Top highlight slice
    ctx.save();
    ctx.beginPath();
    ctx.rect(tx, ty, tw, Math.ceil(scale * 2.5));
    ctx.clip();
    drawText(ctx, title, tx, ty, '#fff0d4', scale);
    ctx.restore();

    // Neon divider bar
    const barW = Math.min(tw + 12, W - 24);
    const barX = Math.round((W - barW) / 2);
    const barY = ty + 5 * scale + 5;
    ctx.fillStyle = '#5cf2ff';
    ctx.fillRect(barX, barY, Math.round(barW * 0.45), 2);
    ctx.fillStyle = '#ff52c8';
    ctx.fillRect(barX + Math.round(barW * 0.48), barY, Math.round(barW * 0.52), 2);

    // Subtitle featuring Oscar
    const sub = "OSCAR'S NEON WALLED CITY";
    const subW = measureText(sub, 1);
    const subX = Math.round((W - subW) / 2);
    ctx.fillStyle = 'rgba(7, 9, 23, 0.72)';
    ctx.fillRect(subX - 5, barY + 6, subW + 10, 11);
    drawText(ctx, sub, subX, barY + 9, '#aafaff', 1);

    // Blinking prompt (subtle, stays out of cover center)
    if (Math.floor(time * 2.2) % 2 === 0) {
      const cta = 'TAP OR PRESS SPACE TO PLAY';
      const cw = measureText(cta, 1);
      const cx = Math.round((W - cw) / 2);
      const cy = H - 22;
      ctx.fillStyle = 'rgba(7, 9, 23, 0.78)';
      ctx.fillRect(cx - 5, cy - 3, cw + 10, 11);
      drawText(ctx, cta, cx, cy, '#ffd15c', 1);
    }
  }

  drawHud(ctx, state, W) {
    // Top-left compact pixel bar
    const lvlLabel = `${state.level.number}/${9} ${state.level.name}`;
    const scoreLabel = `SCORE ${String(state.score).padStart(5, '0')}`;
    const maxHudW = Math.max(120, Math.floor(this.menuLeft) - 10);

    ctx.fillStyle = 'rgba(7, 9, 23, 0.72)';
    ctx.fillRect(6, 6, Math.min(186, maxHudW), 25);
    ctx.fillStyle = '#5cf2ff';
    ctx.fillRect(6, 6, 2, 25);

    drawText(ctx, lvlLabel.slice(0, 22), 12, 10, '#aafaff', 1, '#07081a');
    drawText(ctx, scoreLabel, 12, 20, '#ffd15c', 1, '#07081a');

    // Cat queue & active ability badge below top-left HUD
    const currentId = state.phase === 'flight' && state.activeCats[0]
      ? state.activeCats[0].typeId
      : state.queue[0];
    if (currentId) {
      const cfg = CAT_TYPES[currentId] || CAT_TYPES.oscar;
      const isOscar = cfg.isHero;
      const badge = isOscar ? `* ${cfg.name}: ${cfg.ability} *` : `${cfg.name}: ${cfg.ability}`;
      const bw = Math.min(measureText(badge, 1) + 10, W - 16);
      ctx.fillStyle = isOscar ? 'rgba(20, 16, 40, 0.88)' : 'rgba(7, 9, 23, 0.72)';
      ctx.fillRect(6, 34, bw, 11);
      if (isOscar) {
        ctx.strokeStyle = '#ffd15c';
        ctx.lineWidth = 1;
        ctx.strokeRect(6.5, 34.5, bw - 1, 10);
      }
      drawText(ctx, badge, 10, 37, isOscar ? '#ffd15c' : cfg.accent, 1);
    }

    // Remaining cats icons (Oscar gets a signature gold/cyan hero star frame)
    if (state.queue.length > 0) {
      let ix = 8;
      for (let i = 0; i < state.queue.length; i++) {
        const catId = state.queue[i];
        const icon = this.catSprites[catId]?.icon;
        if (catId === 'oscar') {
          ctx.fillStyle = 'rgba(7, 9, 23, 0.8)';
          ctx.fillRect(ix - 1, 47, 14, 12);
          ctx.strokeStyle = '#ffd15c';
          ctx.lineWidth = 1;
          ctx.strokeRect(ix - 0.5, 47.5, 13, 11);
          ctx.fillStyle = '#5cf2ff';
          ctx.fillRect(ix - 1, 47, 2, 2);
        }
        if (icon) {
          ctx.drawImage(icon, ix, 48);
          ix += 16;
        }
      }
    }

    // Remaining targets counter
    const left = state.targets.filter((t) => t.alive).length;
    const tLabel = `TARGETS ${left}`;
    const tw = measureText(tLabel, 1);
    const tx = Math.min(198, maxHudW - tw - 4);
    if (tx > 120) {
      ctx.fillStyle = 'rgba(7, 9, 23, 0.72)';
      ctx.fillRect(tx - 4, 6, tw + 8, 12);
      drawText(ctx, tLabel, tx, 10, '#ff6ba8', 1);
    }
  }
}
