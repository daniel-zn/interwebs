// Edge to edge on phones: soft layers behind the picture, in the colours along its top and bottom,
// run on behind the status bar and Safari's toolbars, and the page colour follows them.
const COLS = 16;

/** Returns a function to call right after each frame is drawn (WebGL keeps the picture only that long). */
export function bleed(source) {
  const strip = (cls) => {
    const c = document.createElement('canvas');
    c.width = COLS;
    c.height = 1;
    c.className = `bleed ${cls}`;
    c.setAttribute('aria-hidden', 'true');
    document.body.appendChild(c);
    return c.getContext('2d', { willReadFrequently: true });
  };
  const top = strip('bleed-top'), bottom = strip('bleed-bottom');
  const average = (g) => {
    const d = g.getImageData(0, 0, COLS, 1).data, sum = [0, 0, 0];
    for (let i = 0; i < d.length; i++) if (i % 4 < 3) sum[i % 4] += d[i];
    return `#${sum.map((v) => Math.round(v / COLS).toString(16).padStart(2, '0')).join('')}`;
  };
  let frame = 0, last = '';
  return () => {
    if (frame++ % 12) return;
    const w = source.width, h = source.height, rows = Math.max(1, Math.round(h / 150));
    top.drawImage(source, 0, 0, w, rows, 0, 0, COLS, 1);
    bottom.drawImage(source, 0, h - rows, w, rows, 0, 0, COLS, 1);
    const t = average(top), b = average(bottom);
    if (t + b === last) return;
    last = t + b;
    document.documentElement.style.background = `linear-gradient(${b}, ${b}) left 0 bottom -100vh / 100% calc(50% + 100vh) no-repeat, ${t}`;
  };
}
