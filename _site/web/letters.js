// The letters the site's name is made of: Chakra Petch Bold, by Cadson Demak (fonts/LICENSE.txt has its licence), as
// outlines. Only the ones it needs (and 404's). build.mjs draws the flat page's name with these too.
//
// A letter is a list of outlines, one unit from the baseline to the top, y down: "M x y", then "L x y" lines and "Q"
// curves. An outline inside another is a hole.

/** An outline as points. Curves become short straight pieces. */
function outline(d) {
  const out = [];
  for (const [, op, args] of d.matchAll(/([MLQ])([^MLQ]*)/g)) {
    const n = args.trim().split(/\s+/).map(Number);
    if (op !== 'Q') out.push([n[0], n[1]]);
    else {
      const [x, y] = out[out.length - 1];
      for (let i = 1; i <= 4; i++) {
        const t = i / 4, u = 1 - t;
        out.push([u * u * x + 2 * u * t * n[0] + t * t * n[2], u * u * y + 2 * u * t * n[1] + t * t * n[3]]);
      }
    }
  }
  const same = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 2e-3;
  return out.filter((p, i) => !same(p, out[(i + 1) % out.length]));
}
/** Where its ink starts and ends, how far on the next letter goes, and its outlines (moved to start at 0). */
const glyph = (from, to, step, ...paths) => ({ from, w: to - from, after: step - to, loops: paths.map((p) => outline(p).map(([x, y]) => [x - from, y])) });
const LETTERS = {
  I: glyph(0.1, 0.294, 0.394, 'M.1 0 L.294 0 L.294 1 L.1 1'),
  N: glyph(0.093, 0.903, 0.996, 'M.093 0 L.267 0 L.713 .679 L.716 .679 L.716 0 L.903 0 L.903 1 L.729 1 L.283 .323 L.28 .323 L.28 1 L.093 1'),
  T: glyph(0.021, 0.813, 0.834, 'M.32 .164 L.021 .164 L.021 0 L.813 0 L.813 .164 L.514 .164 L.514 1 L.32 1'),
  E: glyph(0.093, 0.816, 0.866, 'M.093 0 L.816 0 L.816 .164 L.287 .164 L.287 .417 L.774 .417 L.774 .579 L.287 .579 L.287 .836 L.816 .836 L.816 1 L.093 1'),
  R: glyph(0.093, 0.879, 0.964, 'M.879 .669 L.879 1 L.684 1 L.684 .713 L.599 .617 L.287 .617 L.287 1 L.093 1 L.093 0 L.72 0 L.873 .154 L.873 .457 L.776 .556', 'M.287 .457 L.631 .457 L.681 .407 L.681 .213 L.631 .163 L.287 .163'),
  W: glyph(0.036, 1.22, 1.256, 'M.036 0 L.231 0 L.353 .706 L.359 .706 L.557 0 L.703 0 L.897 .706 L.903 .706 L1.024 0 L1.22 0 L1.013 1 L.831 1 L.633 .297 L.627 .297 L.424 1 L.243 1'),
  B: glyph(0.093, 0.907, 0.957, 'M.093 0 L.72 0 L.863 .143 L.863 .423 L.806 .481 L.907 .584 L.907 .846 L.753 1 L.093 1', 'M.62 .419 L.671 .367 L.671 .213 L.621 .163 L.283 .163 L.283 .419', 'M.654 .837 L.716 .776 L.716 .636 L.654 .574 L.283 .574 L.283 .837'),
  S: glyph(0.071, 0.846, 0.91, 'M.071 .846 L.071 .703 L.263 .703 L.263 .787 L.31 .834 L.606 .834 L.654 .786 L.654 .62 L.607 .573 L.229 .573 L.074 .419 L.074 .154 L.229 0 L.68 0 L.834 .154 L.834 .299 L.643 .299 L.643 .213 L.596 .166 L.313 .166 L.266 .213 L.266 .36 L.313 .407 L.691 .407 L.846 .561 L.846 .843 L.689 1 L.226 1'),
  4: glyph(0.014, 0.813, 0.827, 'M.497 .814 L.014 .814 L.014 .619 L.459 0 L.691 0 L.691 .649 L.813 .649 L.813 .814 L.691 .814 L.691 1 L.497 1', 'M.506 .654 L.506 .217 L.5 .217 L.204 .634 L.204 .654'),
  0: glyph(0.079, 0.853, 0.931, 'M.079 .834 L.079 .166 L.244 0 L.687 0 L.853 .166 L.853 .834 L.687 1 L.244 1', 'M.596 .834 L.659 .771 L.659 .229 L.596 .166 L.336 .166 L.273 .229 L.273 .771 L.336 .834'),
};
const APART = 0.045; // more room between letters: each is its own steel tray

/**
 * Set a word to fill a width of 1. Returns { height, letters: [{ size, x, y, w, loops }] }, in that unit but for the
 * outlines: those are in the letter's own.
 */
export function cast(word) {
  const set = [...word].map((c) => LETTERS[c]), letters = [];
  const height = 1 / set.reduce((w, l, i) => w + l.w + (i ? l.from + set[i - 1].after + APART : 0), 0);
  let x = 0;
  for (const [i, { w, from, after, loops }] of set.entries()) {
    if (i) x += (from + APART) * height;
    letters.push({ size: height, x, y: 0, w: w * height, loops });
    x += (w + after) * height;
  }
  return { height, letters };
}

/**
 * How far every point round a set word is from its outlines: less than 0 inside. A grid of w by h points that starts
 * at x0, y0, in letter heights, as [distance, the same with its corners eased, which letter is nearest, 0] each.
 */
export function field(letters, size, { x0, y0, w, h, step }) {
  const sharp = new Float32Array(w * h).fill(9), which = new Float32Array(w * h);
  letters.forEach((l, k) => {
    const left = l.x / size - x0, top = l.y / size - y0, wide = l.w / size;
    const edges = l.loops.flatMap((loop) => loop.map((p, i) => [...p, ...loop[(i + 1) % loop.length]]));
    const from = Math.max(0, Math.floor((left - 0.5) / step)), to = Math.min(w, Math.ceil((left + wide + 0.5) / step));
    const up = Math.max(0, Math.floor((top - 0.6) / step)), down = Math.min(h, Math.ceil((top + 1.6) / step));
    for (let j = up; j < down; j++) {
      for (let i = from; i < to; i++) {
        const x = (i + 0.5) * step - left, y = (j + 0.5) * step - top;
        let near = 81, inside = false;
        for (const [ax, ay, bx, by] of edges) {
          const ex = bx - ax, ey = by - ay, px = x - ax, py = y - ay;
          const t = Math.max(0, Math.min(1, (px * ex + py * ey) / (ex * ex + ey * ey))), dx = px - ex * t, dy = py - ey * t;
          near = Math.min(near, dx * dx + dy * dy);
          if (ay > y !== by > y && x < (ex * (y - ay)) / ey + ax) inside = !inside;
        }
        const d = inside ? -Math.sqrt(near) : Math.sqrt(near), at = j * w + i;
        if (d < sharp[at]) [sharp[at], which[at]] = [d, k];
      }
    }
  });
  // Bent glass doesn't turn corners sharply.
  const r = Math.max(1, Math.round(0.026 / step)), pass = (src, across, by) => {
    const out = new Float32Array(w * h), run = 2 * r + 1;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      let sum = 0;
      for (let k = -r; k <= r; k++) {
        const n = Math.max(0, Math.min(across - 1, (by === 1 ? i : j) + k));
        sum += src[by === 1 ? j * w + n : n * w + i];
      }
      out[j * w + i] = sum / run;
    }
    return out;
  };
  let eased = sharp;
  for (let k = 0; k < 2; k++) eased = pass(pass(eased, w, 1), h, w);
  const out = new Float32Array(w * h * 4);
  for (let i = 0; i < w * h; i++) out.set([sharp[i], eased[i], which[i], 0], i * 4);
  return out;
}
