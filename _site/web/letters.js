// Lettering for words strung up in the web: 1930s letters, low in the waist, wide where they're round and narrow
// where they're square, each stroke made of parallel wires. Pure functions: nothing here draws.

// [width, strokes] in a box one unit tall. "M x y" starts a stroke, "L x y" is a line, "C ax ay bx by x y" a curve.
const LETTERS = {
  A: [0.72, 'M0 1 L.36 0 L.72 1 M.11 .7 L.61 .7'],
  B: [0.52, 'M0 .6 L.22 .6 C.42 .6 .5 .46 .5 .3 C.5 .14 .42 0 .22 0 L0 0 L0 1 L.22 1 C.42 1 .52 .93 .52 .8 C.52 .67 .42 .6 .22 .6'],
  C: [0.84, 'M.84 .18 C.75 .07 .62 0 .47 0 C.21 0 0 .22 0 .5 C0 .78 .21 1 .47 1 C.62 1 .75 .93 .84 .82'],
  D: [0.78, 'M0 0 L.3 0 C.6 0 .78 .2 .78 .5 C.78 .8 .6 1 .3 1 L0 1 L0 0'],
  E: [0.46, 'M.46 0 L0 0 L0 1 L.46 1 M0 .6 L.38 .6'],
  F: [0.46, 'M.46 0 L0 0 L0 1 M0 .6 L.38 .6'],
  G: [0.84, 'M.82 .16 C.73 .06 .61 0 .47 0 C.21 0 0 .22 0 .5 C0 .78 .21 1 .47 1 C.7 1 .84 .84 .84 .6 L.5 .6'],
  H: [0.66, 'M0 0 L0 1 M.66 0 L.66 1 M0 .6 L.66 .6'],
  I: [0.02, 'M.01 0 L.01 1'],
  J: [0.4, 'M.4 0 L.4 .74 C.4 .92 .31 1 .18 1 C.09 1 .03 .97 0 .92'],
  K: [0.56, 'M0 0 L0 1 M.54 0 L0 .66 M.15 .48 L.56 1'],
  L: [0.44, 'M0 0 L0 1 L.44 1'],
  M: [0.94, 'M0 1 L.1 0 L.47 .8 L.84 0 L.94 1'],
  N: [0.68, 'M0 1 L0 0 L.68 1 L.68 0'],
  O: [0.94, 'M.47 0 C.73 0 .94 .22 .94 .5 C.94 .78 .73 1 .47 1 C.21 1 0 .78 0 .5 C0 .22 .21 0 .47 0'],
  P: [0.52, 'M0 1 L0 0 L.22 0 C.42 0 .52 .14 .52 .3 C.52 .46 .42 .6 .22 .6 L0 .6'],
  Q: [0.94, 'M.47 0 C.73 0 .94 .22 .94 .5 C.94 .78 .73 1 .47 1 C.21 1 0 .78 0 .5 C0 .22 .21 0 .47 0 M.54 .68 L.94 1.04'],
  R: [0.54, 'M0 1 L0 0 L.22 0 C.42 0 .52 .14 .52 .3 C.52 .46 .42 .6 .22 .6 L0 .6 M.22 .6 L.54 1'],
  S: [0.52, 'M.5 .13 C.45 .05 .37 0 .27 0 C.12 0 .02 .1 .02 .25 C.02 .62 .52 .44 .52 .75 C.52 .9 .41 1 .26 1 C.14 1 .05 .95 0 .86'],
  T: [0.62, 'M0 0 L.62 0 M.31 0 L.31 1'],
  U: [0.66, 'M0 0 L0 .66 C0 .88 .13 1 .33 1 C.53 1 .66 .88 .66 .66 L.66 0'],
  V: [0.7, 'M0 0 L.35 1 L.7 0'],
  W: [1.02, 'M0 0 L.25 1 L.51 .2 L.77 1 L1.02 0'],
  X: [0.62, 'M0 0 L.62 1 M.6 0 L.02 1'],
  Y: [0.64, 'M0 0 L.32 .6 L.64 0 M.32 .6 L.32 1'],
  Z: [0.58, 'M.02 0 L.58 0 L0 1 L.58 1'],
  0: [0.6, 'M.3 0 C.5 0 .6 .2 .6 .5 C.6 .8 .5 1 .3 1 C.1 1 0 .8 0 .5 C0 .2 .1 0 .3 0'],
  1: [0.18, 'M0 .16 L.16 0 L.16 1'],
  2: [0.54, 'M.02 .22 C.05 .08 .14 0 .27 0 C.42 0 .52 .1 .52 .25 C.52 .5 .2 .68 0 1 L.54 1'],
  3: [0.53, 'M.02 .12 C.08 .04 .16 0 .25 0 C.4 0 .48 .08 .48 .2 C.48 .33 .38 .4 .2 .4 C.42 .4 .53 .52 .53 .69 C.53 .88 .41 1 .24 1 C.13 1 .05 .96 0 .88'],
  4: [0.62, 'M.44 1 L.44 0 L0 .7 L.62 .7'],
  5: [0.53, 'M.48 0 L.08 0 L.04 .42 C.1 .37 .17 .35 .25 .35 C.42 .35 .53 .48 .53 .66 C.53 .87 .41 1 .24 1 C.13 1 .05 .96 0 .88'],
  6: [0.56, 'M.42 .02 C.16 .12 0 .38 0 .66 C0 .87 .11 1 .28 1 C.45 1 .56 .87 .56 .68 C.56 .5 .45 .38 .28 .38 C.14 .38 .04 .47 .01 .6'],
  7: [0.54, 'M0 0 L.54 0 L.16 1'],
  8: [0.56, 'M.28 .42 C.14 .42 .06 .33 .06 .21 C.06 .08 .15 0 .28 0 C.41 0 .5 .08 .5 .21 C.5 .33 .42 .42 .28 .42 C.1 .42 0 .54 0 .7 C0 .88 .11 1 .28 1 C.45 1 .56 .88 .56 .7 C.56 .54 .46 .42 .28 .42'],
  9: [0.56, 'M.14 .98 C.4 .88 .56 .62 .56 .34 C.56 .13 .45 0 .28 0 C.11 0 0 .13 0 .32 C0 .5 .11 .62 .28 .62 C.42 .62 .52 .53 .55 .4'],
  '-': [0.3, 'M0 .6 L.3 .6'],
  '&': [0.7, 'M.7 1 L.14 .3 C.04 .16 .12 0 .28 0 C.44 0 .5 .16 .38 .28 L.1 .56 C-.08 .76 .04 1 .28 1 C.5 1 .62 .82 .66 .6'],
  '!': [0.02, 'M.01 0 L.01 .7 M.01 .94 L.01 1'],
  '?': [0.5, 'M0 .2 C.02 .07 .12 0 .25 0 C.4 0 .5 .1 .5 .25 C.5 .44 .26 .46 .26 .7 M.26 .94 L.26 1'],
  '.': [0.02, 'M.01 .94 L.01 1'],
  ':': [0.02, 'M.01 .5 L.01 .56 M.01 .94 L.01 1'],
  "'": [0.02, 'M.01 0 L.01 .16'],
};
const GAP = 0.25, SPACE = 0.4, LEADING = 1.36;
const BAND = 0.115; // how wide a stroke is, for letters one unit tall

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
  for (const [, op, args] of d.matchAll(/([MLC])([^MLC]*)/g)) {
    const n = args.trim().split(/\s+/).map(Number);
    if (op === 'M') out.push((line = [[n[0], n[1]]]));
    else if (op === 'L') line.push([n[0], n[1]]);
    else {
      for (let i = 1; i <= 9; i++) {
        const t = i / 9, u = 1 - t, [a, b, c, e] = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
        line.push([a * x + b * n[0] + c * n[2] + e * n[4], a * y + b * n[1] + c * n[3] + e * n[5]]);
      }
    }
    [x, y] = line[line.length - 1];
  }
  return out;
}

/**
 * The line running beside a stroke at `off`, square where it turns, and cut level with the top and bottom of the
 * letter so sharp corners end flat instead of running to a needle.
 */
function beside(p, off, top, bottom) {
  const n = p.length, closed = Math.hypot(p[0][0] - p[n - 1][0], p[0][1] - p[n - 1][1]) < 1e-6;
  const side = [];
  for (let i = 0; i < n - 1; i++) {
    const dx = p[i + 1][0] - p[i][0], dy = p[i + 1][1] - p[i][1], len = Math.hypot(dx, dy) || 1;
    side.push([-dy / len, dx / len]);
  }
  const line = p.map(([x, y], i) => {
    const a = side[i - 1] ?? (closed ? side[n - 2] : side[0]), b = side[i] ?? (closed ? side[0] : side[n - 2]);
    const mx = a[0] + b[0], my = a[1] + b[1], m = Math.hypot(mx, my) || 1;
    const k = off / Math.max(0.14, (mx * a[0] + my * a[1]) / m);
    return [x + (mx / m) * k, y + (my / m) * k];
  });
  const out = [];
  line.forEach((q, i) => {
    const o = line[i - 1];
    if (o) {
      const cuts = [top, bottom].filter((c) => (o[1] - c) * (q[1] - c) < 0).map((c) => (c - o[1]) / (q[1] - o[1])).sort((a, b) => a - b);
      for (const t of cuts) out.push([o[0] + (q[0] - o[0]) * t, o[1] + (q[1] - o[1]) * t]);
    }
    out.push([q[0], Math.max(top, Math.min(bottom, q[1]))]);
  });
  return out;
}

const known = (text) => [...text.toUpperCase().normalize('NFD')].filter((c) => c === ' ' || LETTERS[c]).join('').trim();
const lineWidth = (text) => [...text].reduce((w, c) => w + (c === ' ' ? SPACE : LETTERS[c][0] + GAP), BAND - GAP);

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
    const size = Math.min(w / Math.max(...lines.map(lineWidth), 0.5), h / (1 + BAND + (lines.length - 1) * LEADING));
    if (size > best.size) best = { size, lines };
  }
  return best;
}

/**
 * A word in wire: { points: [x, y, birth, ...], links: [a, b, glows, ...], size, wire, box }. `birth` runs 0 to 1 from the
 * first letter to the last, so the word can be strung (and taken down) in order; one wire in each stroke `glows` for the rest; `wire` is how
 * thick to draw it.
 */
export function weave(text, cx, cy, w, h, { maxLines = 3, maxSize = Infinity, step = 13 } = {}) {
  const set = fit(text, w, h, maxLines);
  const size = Math.min(set.size, maxSize);
  const count = size > 62 ? 4 : 3, band = BAND * size, points = [], links = [];
  const total = set.lines.join('').replace(/ /g, '').length;
  let letter = 0, half = 0;
  set.lines.forEach((line, row) => {
    const width = lineWidth(line) * size;
    half = Math.max(half, width / 2);
    let x = cx - width / 2 + band / 2;
    const top = cy + ((row - (set.lines.length - 1) / 2) * LEADING - 0.5) * size;
    for (const c of line) {
      if (c === ' ') {
        x += SPACE * size;
        continue;
      }
      const parts = strokes(LETTERS[c][1]).map((s) => s.map(([px, py]) => [x + px * size, top + py * size]));
      const long = (p) => p.reduce((sum, q, i) => sum + (i ? Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0), 0);
      const all = parts.reduce((sum, p) => sum + long(p), 0);
      let done = 0;
      for (const p of parts) {
        const mine = long(p);
        for (let k = 0; k < count; k++) {
          const wire = beside(p, (k / (count - 1) - 0.5) * band, top - band / 2, top + size + band / 2);
          const length = long(wire) || 1;
          let last = -1, at = 0;
          const add = (px, py) => {
            points.push(px, py, (letter + (done + (at / length) * mine) / all) / total);
            const id = points.length / 3 - 1;
            if (last >= 0) links.push(last, id, k === count >> 1 ? 1 : 0);
            last = id;
          };
          add(...wire[0]);
          for (let i = 1; i < wire.length; i++) {
            const [ax, ay] = wire[i - 1], [bx, by] = wire[i], len = Math.hypot(bx - ax, by - ay);
            if (len < 0.3) continue;
            const n = Math.max(1, Math.round(len / step)), from = at;
            for (let j = 1; j <= n; j++) {
              at = from + (len * j) / n;
              add(ax + ((bx - ax) * j) / n, ay + ((by - ay) * j) / n);
            }
          }
        }
        done += mine;
      }
      letter++;
      x += (LETTERS[c][0] + GAP) * size;
    }
  });
  const tall = ((set.lines.length - 1) * LEADING + 1 + BAND) * size;
  return { points, links, size, wire: (band / (count - 1)) * 0.52, box: [cx, cy, half, tall / 2] };
}
