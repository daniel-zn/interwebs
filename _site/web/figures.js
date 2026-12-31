// The people out in the rain, and what flies past them, drawn as small as they'll be seen. One sheet has them all:
// red is what's solid, green is what gives off light, and blue is what light comes through.
export const FRAMES = 8, CELL = [128, 192], SHEET = [1024, 1152];
/** Rows of the sheet. The first few walk, eight steps to a stride; `still` is a row of people standing about. */
export const WALKS = 4, STILL = 4, CRAFT = 5;
const TALL = 142; // a person, in the sheet's pixels: the rest is umbrella
export const REACH = CELL[1] / TALL, FEET = 0.985; // how much taller a cell is than who's in it, and where the ground is

const SOLID = '#f00', LIT = '#0f0', CLEAR = '#00f';

function limb(pen, points, from, to) {
  // Tapers from one width to another along its joints.
  for (let i = 0; i < points.length - 1; i++) {
    const [ax, ay] = points[i], [bx, by] = points[i + 1], steps = 7;
    for (let k = 0; k <= steps; k++) {
      const t = k / steps, w = from + (to - from) * ((i + t) / (points.length - 1));
      pen.beginPath();
      pen.arc(ax + (bx - ax) * t, ay + (by - ay) * t, w / 2, 0, 7);
      pen.fill();
    }
  }
}

function umbrella(pen, x, y, hand, { wide = 0.385, tilt = 0, clear, lit }) {
  pen.save();
  pen.translate(x, y);
  pen.rotate(tilt);
  const h = wide * 0.52;
  // The shaft is a tube of light, on some.
  pen.lineCap = 'round';
  pen.strokeStyle = SOLID;
  pen.lineWidth = 0.018;
  pen.beginPath();
  pen.moveTo(0, -h - 0.03);
  pen.lineTo(0, hand - y);
  pen.stroke();
  if (lit) {
    pen.strokeStyle = LIT;
    pen.lineWidth = 0.026;
    pen.beginPath();
    pen.moveTo(0, -h * 0.72);
    pen.lineTo(0, hand - y - 0.03);
    pen.stroke();
  }
  const dome = () => {
    pen.beginPath();
    pen.moveTo(-wide, 0);
    pen.bezierCurveTo(-wide * 0.86, -h * 0.98, -wide * 0.3, -h, 0, -h);
    pen.bezierCurveTo(wide * 0.3, -h, wide * 0.86, -h * 0.98, wide, 0);
    for (let k = 3; k >= 0; k--) {
      const a = -wide + k * wide * 0.5;
      pen.quadraticCurveTo(a + wide * 0.25, -h * 0.17, a, 0);
    }
  };
  pen.fillStyle = clear ? CLEAR : SOLID;
  dome();
  pen.fill();
  if (clear) {
    pen.strokeStyle = SOLID;
    pen.lineWidth = 0.013;
    pen.stroke();
    for (const k of [-0.5, 0, 0.5]) {
      pen.beginPath();
      pen.moveTo(0, -h);
      pen.quadraticCurveTo(k * wide * 0.9, -h * 0.8, k * wide, -h * 0.02);
      pen.stroke();
    }
  }
  pen.restore();
}

/** Someone walking to the right, this far (0 to 1) through a stride. Everything's in heights, up from their feet. */
function walking(pen, stride, { coat = 0.30, hood, brolly, bag, lean = 0.03, broad = 1 }) {
  const a = stride * Math.PI * 2, bob = Math.abs(Math.sin(a)) * 0.012, hip = [-0.01, -0.49 - bob], neck = [lean, -0.845 - bob];
  pen.fillStyle = SOLID;
  for (const side of [0, Math.PI]) {
    const swing = Math.sin(a + side) * 0.44, bend = Math.max(0, Math.cos(a + side)) * 0.85 + 0.06;
    const knee = [hip[0] + Math.sin(swing) * 0.245, hip[1] + Math.cos(swing) * 0.245], shin = swing - bend * (swing > 0.3 ? 0.5 : 1);
    const foot = [knee[0] + Math.sin(shin) * 0.225, Math.min(-0.022, knee[1] + Math.cos(shin) * 0.225)];
    limb(pen, [hip, knee, foot], 0.105 * broad, 0.052);
    limb(pen, [foot, [foot[0] + 0.062, Math.min(-0.012, foot[1] + 0.006)]], 0.046, 0.030);
  }
  // A long coat, its hem swinging behind.
  const sway = Math.sin(a * 2) * 0.012, hem = hip[1] + coat;
  pen.beginPath();
  pen.moveTo(neck[0] - 0.045, neck[1]);
  pen.bezierCurveTo(neck[0] - 0.115 * broad, neck[1] + 0.03, hip[0] - 0.095 * broad, hip[1] - 0.16, hip[0] - 0.095 * broad, hip[1]);
  pen.lineTo(hip[0] - 0.135 * broad - sway, hem);
  pen.lineTo(hip[0] + 0.115 * broad - sway, hem + 0.012);
  pen.bezierCurveTo(hip[0] + 0.085, hip[1], neck[0] + 0.115 * broad, neck[1] + 0.14, neck[0] + 0.050, neck[1]);
  pen.fill();
  const head = [neck[0] + 0.018, -0.925 - bob];
  pen.beginPath();
  pen.ellipse(head[0], head[1], 0.054, 0.068, 0.12, 0, 7);
  pen.fill();
  limb(pen, [neck, head], 0.10, 0.06);
  if (hood) {
    pen.beginPath();
    pen.moveTo(neck[0] - 0.10, neck[1] + 0.05);
    pen.bezierCurveTo(head[0] - 0.12, head[1] - 0.02, head[0] - 0.05, head[1] - 0.105, head[0] + 0.045, head[1] - 0.055);
    pen.lineTo(neck[0] + 0.05, neck[1] + 0.04);
    pen.fill();
  }
  if (bag) {
    pen.beginPath();
    pen.roundRect(hip[0] - 0.185, hip[1] - 0.27 + sway, 0.13, 0.25, 0.04);
    pen.fill();
  }
  const swing = Math.sin(a + Math.PI) * 0.34;
  limb(pen, [[neck[0], neck[1] + 0.055], [neck[0] - Math.sin(swing) * 0.17, neck[1] + 0.22], [neck[0] - Math.sin(swing) * 0.27 + 0.035, neck[1] + 0.37]], 0.072, 0.045);
  if (brolly) {
    const hand = [neck[0] + 0.115, -0.655 - bob];
    limb(pen, [[neck[0], neck[1] + 0.05], [neck[0] + 0.05, -0.62 - bob], hand], 0.070, 0.046);
    umbrella(pen, hand[0] - 0.02, -1.035 - bob, hand[1] + 0.05, { tilt: 0.07, ...brolly });
  }
}

/** Someone standing with their back to us, looking up at the screen. */
function standing(pen, { coat = 0.30, brolly, hood, broad = 1, tall = 1, x = 0 }) {
  pen.save();
  pen.translate(x, 0);
  pen.scale(tall, tall);
  pen.fillStyle = SOLID;
  for (const s of [-1, 1]) {
    limb(pen, [[s * 0.045, -0.48], [s * 0.052, -0.25], [s * 0.056, -0.03]], 0.10 * broad, 0.055);
    limb(pen, [[s * 0.056, -0.026], [s * 0.072, -0.016]], 0.05, 0.036);
    limb(pen, [[s * 0.115 * broad, -0.79], [s * 0.15 * broad, -0.62], [s * 0.125 * broad, -0.46]], 0.075, 0.05);
  }
  pen.beginPath();
  pen.moveTo(-0.045, -0.86);
  pen.bezierCurveTo(-0.15 * broad, -0.84, -0.14 * broad, -0.70, -0.105 * broad, -0.52);
  pen.lineTo(-0.135 * broad, -0.49 + coat);
  pen.lineTo(0.135 * broad, -0.49 + coat);
  pen.lineTo(0.105 * broad, -0.52);
  pen.bezierCurveTo(0.14 * broad, -0.70, 0.15 * broad, -0.84, 0.045, -0.86);
  pen.fill();
  limb(pen, [[0, -0.86], [0, -0.93]], 0.075, 0.07);
  pen.beginPath();
  pen.ellipse(0, -0.935, hood ? 0.072 : 0.056, hood ? 0.085 : 0.068, 0, 0, 7);
  pen.fill();
  if (brolly) umbrella(pen, 0.05, -1.03, -0.66, brolly);
  pen.restore();
}

/** What flies past: a low, blunt thing with a light at each end. */
function craft(pen) {
  pen.fillStyle = SOLID;
  pen.beginPath();
  pen.moveTo(-1.48, 0.06);
  pen.bezierCurveTo(-1.44, -0.12, -1.10, -0.20, -0.62, -0.22);
  pen.bezierCurveTo(-0.34, -0.40, 0.22, -0.42, 0.58, -0.24);
  pen.bezierCurveTo(1.02, -0.18, 1.40, -0.06, 1.50, 0.08);
  pen.bezierCurveTo(1.34, 0.17, 0.9, 0.17, 0.62, 0.17);
  pen.lineTo(-1.06, 0.17);
  pen.bezierCurveTo(-1.32, 0.16, -1.48, 0.14, -1.48, 0.06);
  pen.fill();
  for (const [x, w] of [[-1.12, 0.44], [0.62, 0.40]]) {
    pen.beginPath();
    pen.roundRect(x, 0.10, w, 0.16, 0.06);
    pen.fill();
  }
  pen.beginPath();
  pen.moveTo(-1.42, -0.02);
  pen.lineTo(-1.52, -0.34);
  pen.lineTo(-1.36, -0.34);
  pen.lineTo(-1.04, -0.12);
  pen.fill();
  pen.fillStyle = LIT;
  pen.beginPath();
  pen.roundRect(1.34, 0.01, 0.13, 0.05, 0.02);
  pen.fill();
  pen.fillRect(-1.47, -0.01, 0.05, 0.08);
  for (const x of [-1.02, 0.72]) pen.fillRect(x, 0.245, 0.24, 0.022);
  pen.fillStyle = CLEAR;
  pen.beginPath();
  pen.moveTo(0.02, -0.33);
  pen.bezierCurveTo(0.24, -0.33, 0.42, -0.27, 0.54, -0.20);
  pen.lineTo(0.06, -0.21);
  pen.fill();
}

export function figures() {
  const canvas = Object.assign(document.createElement('canvas'), { width: SHEET[0], height: SHEET[1] }), pen = canvas.getContext('2d');
  pen.fillStyle = '#000';
  pen.fillRect(0, 0, ...SHEET);
  const at = (row, col, draw) => {
    pen.save();
    pen.beginPath();
    pen.rect(col * CELL[0], row * CELL[1], ...CELL);
    pen.clip();
    pen.translate((col + 0.5) * CELL[0], (row + FEET) * CELL[1]);
    pen.scale(TALL, TALL);
    draw();
    pen.restore();
  };
  const who = [
    { coat: 0.31, brolly: { lit: true } },
    { coat: 0.20, hood: true, bag: true, lean: 0.055 },
    { coat: 0.34, brolly: { clear: true }, broad: 0.92 },
    { coat: 0.15, brolly: { wide: 0.37 }, lean: 0.045, broad: 1.08 },
  ];
  who.forEach((w, row) => { for (let k = 0; k < FRAMES; k++) at(row, k, () => { pen.translate(-0.06, 0); walking(pen, k / FRAMES, w); }); });
  const still = [
    [{ coat: 0.32, brolly: {} }],
    [{ coat: 0.18, hood: true, broad: 1.06 }],
    [{ coat: 0.34, brolly: { clear: true, lit: true }, broad: 0.92 }],
    [{ coat: 0.30, x: -0.06, brolly: { wide: 0.38, tilt: 0.05 } }, { coat: 0.22, x: 0.18, tall: 0.62 }],
    [{ coat: 0.24, broad: 1.12, brolly: { lit: true } }],
    [{ coat: 0.33, broad: 0.9, x: -0.13 }, { coat: 0.17, x: 0.14, broad: 1.05, tall: 1.04 }],
    [{ coat: 0.36, broad: 1.02 }],
    [{ coat: 0.20, broad: 1.0, brolly: { clear: true, wide: 0.38, tilt: -0.06 } }],
  ];
  still.forEach((all, k) => at(STILL, k, () => all.forEach((w) => standing(pen, w))));
  pen.save();
  pen.translate(SHEET[0] / 4, (CRAFT + 0.5) * CELL[1]);
  pen.scale(SHEET[0] / 2 / 3.3, SHEET[0] / 2 / 3.3);
  craft(pen);
  pen.restore();
  return canvas;
}
