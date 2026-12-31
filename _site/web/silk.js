// Lettering for words woven into the web. Each letter is a few pen strokes in a box one unit tall; a word is
// laid out, split over lines if that makes it bigger, and turned into the zigzag of silk a writing spider
// (Argiope) really does lay down. Pure functions: nothing here draws.

// [width, strokes]: "M x y" starts a stroke, "L x y" is a line, "Q cx cy x y" a curve.
const LETTERS = {
  A: [0.68, 'M0 1 L.34 0 L.68 1 M.12 .66 L.57 .64'],
  B: [0.56, 'M0 1 L0 0 Q.5 -.02 .5 .24 Q.5 .48 0 .48 Q.57 .48 .57 .75 Q.55 1.02 0 1'],
  C: [0.62, 'M.6 .17 Q.44 -.05 .23 .06 Q0 .2 0 .52 Q.02 .86 .24 .97 Q.48 1.05 .62 .83'],
  D: [0.62, 'M0 1 L0 0 Q.62 0 .62 .5 Q.6 1 0 1'],
  E: [0.5, 'M.5 .02 L0 0 L0 1 L.52 .98 M0 .49 L.42 .48'],
  F: [0.48, 'M.5 .02 L0 0 L0 1 M0 .49 L.4 .48'],
  G: [0.66, 'M.6 .17 Q.44 -.05 .23 .06 Q0 .2 0 .52 Q.02 .86 .26 .98 Q.54 1.02 .64 .8 L.64 .56 L.38 .56'],
  H: [0.6, 'M0 0 L0 1 M.6 0 L.6 1 M0 .5 L.6 .48'],
  I: [0.32, 'M.16 0 L.16 1 M0 .01 L.32 0 M0 1 L.32 .99'],
  J: [0.46, 'M.46 0 L.46 .72 Q.44 1 .2 1 Q.02 .98 0 .78'],
  K: [0.58, 'M0 0 L0 1 M.55 0 L0 .56 M.17 .4 L.58 1'],
  L: [0.48, 'M0 0 L0 1 L.5 .98'],
  M: [0.78, 'M0 1 L.05 0 L.39 .64 L.73 0 L.78 1'],
  N: [0.62, 'M0 1 L0 0 L.62 1 L.62 0'],
  O: [0.7, 'M.35 0 Q0 .02 0 .5 Q0 .98 .35 1 Q.7 .98 .7 .5 Q.7 .02 .35 0'],
  P: [0.54, 'M0 1 L0 0 Q.54 -.02 .54 .28 Q.54 .56 0 .55'],
  Q: [0.7, 'M.35 0 Q0 .02 0 .5 Q0 .98 .35 1 Q.7 .98 .7 .5 Q.7 .02 .35 0 M.42 .72 L.74 1.06'],
  R: [0.58, 'M0 1 L0 0 Q.54 -.02 .54 .28 Q.54 .54 0 .55 M.2 .55 L.6 1'],
  S: [0.52, 'M.5 .15 Q.36 -.03 .2 .02 Q.02 .08 .04 .27 Q.08 .44 .28 .5 Q.54 .58 .5 .79 Q.44 1.01 .22 1 Q.06 .98 0 .83'],
  T: [0.62, 'M0 .02 L.62 0 M.31 .01 L.31 1'],
  U: [0.62, 'M0 0 L0 .64 Q.03 1 .31 1 Q.59 1 .62 .64 L.62 0'],
  V: [0.64, 'M0 0 L.32 1 L.64 0'],
  W: [0.94, 'M0 0 L.23 1 L.47 .26 L.71 1 L.94 0'],
  X: [0.58, 'M0 0 L.58 1 M.58 0 L0 1'],
  Y: [0.6, 'M0 0 L.3 .5 L.6 0 M.3 .5 L.3 1'],
  Z: [0.58, 'M0 .01 L.57 0 L0 1 L.58 .98'],
  0: [0.62, 'M.31 0 Q0 .02 0 .5 Q0 .98 .31 1 Q.62 .98 .62 .5 Q.62 .02 .31 0'],
  1: [0.32, 'M0 .2 L.18 0 L.18 1 M0 1 L.34 .99'],
  2: [0.54, 'M0 .22 Q.06 0 .28 0 Q.52 .02 .52 .26 Q.5 .5 0 1 L.55 .98'],
  3: [0.52, 'M0 .1 Q.2 -.05 .38 .05 Q.54 .2 .42 .36 Q.32 .47 .16 .47 Q.52 .48 .52 .74 Q.48 1.02 .2 1 Q.06 .98 0 .88'],
  4: [0.6, 'M.44 1 L.44 0 L0 .68 L.6 .66'],
  5: [0.54, 'M.5 0 L.08 .01 L.04 .44 Q.52 .34 .54 .68 Q.5 1 .22 1 Q.06 .98 0 .87'],
  6: [0.56, 'M.46 .06 Q.02 .1 0 .66 Q.02 1 .28 1 Q.56 .98 .56 .7 Q.52 .44 .28 .44 Q.06 .46 .01 .66'],
  7: [0.54, 'M0 .01 L.54 0 L.18 1'],
  8: [0.56, 'M.28 .46 Q.04 .42 .05 .22 Q.08 0 .28 0 Q.5 .02 .51 .22 Q.5 .42 .28 .46 Q0 .5 0 .74 Q.04 1 .28 1 Q.54 .98 .56 .74 Q.54 .5 .28 .46'],
  9: [0.56, 'M.55 .34 Q.5 .56 .28 .56 Q0 .54 0 .3 Q.04 0 .28 0 Q.54 .02 .55 .34 Q.54 .84 .12 1'],
  '-': [0.34, 'M0 .52 L.34 .5'],
  '&': [0.7, 'M.7 1 L.14 .3 Q.06 .04 .28 0 Q.48 .04 .4 .28 L.08 .6 Q-.06 .92 .24 1 Q.52 1 .66 .56'],
  '!': [0.1, 'M.05 0 L.05 .68 M.02 .96 L.08 1'],
  '?': [0.5, 'M0 .2 Q.06 0 .26 0 Q.5 .04 .48 .26 Q.44 .42 .25 .5 L.25 .7 M.22 .96 L.28 1'],
  '.': [0.08, 'M0 .96 L.07 1'],
  ':': [0.08, 'M0 .32 L.07 .36 M0 .9 L.07 .94'],
  "'": [0.08, 'M.06 0 L.01 .2'],
};
const GAP = 0.2, SPACE = 0.42, LEADING = 1.34;

export function random(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** One letter's strokes as polylines. */
function strokes(d) {
  const out = [];
  let line = null, x = 0, y = 0;
  for (const [, op, args] of d.matchAll(/([MLQ])([^MLQ]*)/g)) {
    const n = args.trim().split(/\s+/).map(Number);
    if (op === 'M') out.push((line = [[n[0], n[1]]]));
    else if (op === 'L') line.push([n[0], n[1]]);
    else {
      for (let i = 1; i <= 8; i++) {
        const t = i / 8, u = 1 - t;
        line.push([u * u * x + 2 * u * t * n[0] + t * t * n[2], u * u * y + 2 * u * t * n[1] + t * t * n[3]]);
      }
    }
    [x, y] = line[line.length - 1];
  }
  return out;
}

const known = (text) => [...text.toUpperCase().normalize('NFD')].filter((c) => c === ' ' || LETTERS[c]).join('').trim();
const lineWidth = (text) => [...text].reduce((w, c) => w + (c === ' ' ? SPACE : LETTERS[c][0] + GAP), -GAP);

/** Every way to set the words on up to `max` lines. A "|" in the text is a break to use only when splitting. */
function settings(text, max) {
  const words = known(text.replace(/\|/g, ' ')).split(/\s+/).filter(Boolean);
  const whole = [known(text.replace(/\|/g, ''))];
  const out = text.includes('|') ? [whole] : [];
  const cut = (from, lines) => {
    if (from === words.length) out.push(lines);
    else if (lines.length < max) for (let to = from + 1; to <= words.length; to++) cut(to, [...lines, words.slice(from, to).join(' ')]);
  };
  cut(0, []);
  return text.includes('|') ? out.filter((l) => l === whole || l.length > 1) : out;
}

/** The setting that makes the letters biggest inside w x h: { size, lines }. */
export function fit(text, w, h, maxLines = 3) {
  let best = { size: 0, lines: [''] };
  for (const lines of settings(text, maxLines)) {
    const size = Math.min(w / Math.max(...lines.map(lineWidth), 0.5), h / (1 + (lines.length - 1) * LEADING));
    if (size > best.size) best = { size, lines };
  }
  return best;
}

/**
 * A word as silk: { points: [x, y, birth, ...], links: [a, b, kind, ...], size, box }, where
 * kind is 1 for the zigzag and 0 for the plain thread laid down its middle.
 * `birth` runs 0 to 1 from the first letter to the last, so the word can be woven (and unpicked) in order.
 */
export function weave(text, cx, cy, w, h, { maxLines = 3, maxSize = Infinity, budget = 2600 } = {}) {
  const set = fit(text, w, h, maxLines);
  const size = Math.min(set.size, maxSize);
  const rnd = random([...text].reduce((s, c) => s * 31 + c.charCodeAt(0), 7));
  const pen = [];
  const total = set.lines.join('').replace(/ /g, '').length;
  let letter = 0, inked = 0, half = 0;
  set.lines.forEach((line, row) => {
    const width = lineWidth(line) * size;
    half = Math.max(half, width / 2);
    let x = cx - width / 2;
    const top = cy + ((row - (set.lines.length - 1) / 2) * LEADING - 0.5) * size;
    for (const c of line) {
      if (c === ' ') {
        x += SPACE * size;
        continue;
      }
      // Hung by hand: every letter sits a touch high or low, and leans a little.
      const lift = (rnd() - 0.5) * 0.07 * size, lean = (rnd() - 0.5) * 0.07;
      const [lw, d] = LETTERS[c];
      const parts = strokes(d).map((s) => s.map(([px, py]) => [x + (px - (py - 0.5) * lean) * size, top + lift + (py + (px - lw / 2) * lean) * size]));
      const lengths = parts.map((p) => p.reduce((sum, q, i) => sum + (i ? Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0), 0));
      const all = lengths.reduce((a, b) => a + b, 0);
      let done = 0;
      parts.forEach((p, i) => {
        pen.push({ p, length: lengths[i], from: (letter + done / all) / total, to: (letter + (done + lengths[i]) / all) / total });
        done += lengths[i];
      });
      inked += all;
      letter++;
      x += (lw + GAP) * size;
    }
  });

  const points = [], links = [];
  const add = (x, y, birth) => points.push(x, y, birth) / 3 - 1;
  const wide = Math.max(2.1, size * 0.055); // half the width of the zigzag band
  const pitch = Math.max(size * 0.014, 1.5, inked / (budget * 0.76));
  const walk = (stroke, step, kind, place) => {
    const { p, length, from, to } = stroke;
    const n = Math.max(2, Math.round(length / step));
    let seg = 0, before = 0, last = -1;
    for (let k = 0; k <= n; k++) {
      const at = (length * k) / n;
      let len = Math.hypot(p[seg + 1][0] - p[seg][0], p[seg + 1][1] - p[seg][1]);
      while (at > before + len && seg < p.length - 2) {
        before += len;
        seg++;
        len = Math.hypot(p[seg + 1][0] - p[seg][0], p[seg + 1][1] - p[seg][1]);
      }
      const t = len ? Math.min(1, (at - before) / len) : 0;
      const ux = len ? (p[seg + 1][0] - p[seg][0]) / len : 1, uy = len ? (p[seg + 1][1] - p[seg][1]) / len : 0;
      const off = place(k);
      const id = add(p[seg][0] + ux * len * t - uy * off, p[seg][1] + uy * len * t + ux * off, from + ((to - from) * k) / n);
      if (last >= 0) links.push(last, id, kind);
      last = id;
    }
  };
  for (const s of pen) {
    walk(s, pitch, 1, (k) => (k % 2 ? 1 : -1) * wide * (0.72 + rnd() * 0.5));
    walk(s, Math.max(9, size * 0.12, inked / (budget * 0.18)), 0, () => (rnd() - 0.5) * wide * 0.5);
  }
  const tall = ((set.lines.length - 1) * LEADING + 1) * size;
  return { points, links, size, box: [cx, cy, half, tall / 2] };
}
