// Everything with writing on it shares one big sheet, drawn here once the lettering has loaded.
import * as T from '../vendor/three.js';
import { MATS, outfit } from './gfx.js';

const FACE = '"Hammersmith One", "Gill Sans", sans-serif';
const TYPE = '"Courier Prime", "Courier New", monospace';

export class Sheet {
  constructor(size = 2048, tall = 3072) {
    this.size = size;
    this.tall = tall;
    this.c = document.createElement('canvas');
    this.c.width = size;
    this.c.height = tall;
    this.g = this.c.getContext('2d');
    this.rows = [];
    this.used = 0;
    this.tex = new T.CanvasTexture(this.c);
    this.tex.colorSpace = T.SRGBColorSpace;
    this.tex.anisotropy = 8;
    MATS.sign = outfit(new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, map: this.tex, side: T.DoubleSide }), { grime: 0.45 });
  }

  /** Room for a drawing of w by h pixels. Returns its place on the sheet. */
  put(w, h, draw) {
    w = Math.ceil(w);
    h = Math.ceil(h);
    // On the shelf that fits it best, or on a new one.
    let on = null;
    for (const q of this.rows) if (q.h >= h && q.h <= h * 1.3 + 6 && q.x + w <= this.size && (!on || q.h < on.h)) on = q;
    if (!on) {
      this.rows.push((on = { x: 0, y: this.used, h }));
      this.used += h + 4;
      if (this.used > this.tall) console.warn('The sign sheet is full');
    }
    const { g, size, tall } = this, { x, y } = on;
    on.x += w + 4;
    g.save();
    g.beginPath();
    g.rect(x, y, w, h);
    g.clip();
    g.translate(x, y);
    draw(g, w, h);
    g.restore();
    return [x / size, 1 - (y + h) / tall, (x + w) / size, 1 - y / tall];
  }

  /** An enamel sign: words on a plate with a border. */
  enamel(text, w, h, { bg = '#1f4a43', fg = '#f3ead0', border = fg, font = FACE, scale = 0.62, sub = '' } = {}) {
    return this.put(w, h, (g) => {
      g.fillStyle = bg;
      g.fillRect(0, 0, w, h);
      g.strokeStyle = border;
      const b = Math.max(2, h * 0.035);
      g.lineWidth = b;
      g.strokeRect(b * 2, b * 2, w - b * 4, h - b * 4);
      g.fillStyle = fg;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      const lines = text.split('\n');
      let px = (h * scale) / lines.length;
      g.font = `${px}px ${font}`;
      const wide = Math.max(...lines.map((l) => g.measureText(l).width));
      px *= Math.min(1, (w - b * 14) / wide);
      g.font = `${px}px ${font}`;
      const top = (sub ? h * 0.42 : h * 0.52) - (lines.length - 1) * px * 0.55;
      lines.forEach((l, i) => g.fillText(l, w / 2, top + i * px * 1.1));
      if (sub) {
        g.font = `${h * 0.15}px ${font}`;
        g.fillText(sub, w / 2, h * 0.80, w - b * 14);
      }
      // Chips in the enamel, at the bolts.
      for (const [x, y] of [[b * 4.5, b * 4.5], [w - b * 4.5, b * 4.5], [b * 4.5, h - b * 4.5], [w - b * 4.5, h - b * 4.5]]) {
        g.fillStyle = '#2a2420';
        g.beginPath();
        g.arc(x, y, b * 1.1, 0, 7);
        g.fill();
      }
    });
  }

  /** A typed notice on paper. */
  paper(lines, w, h, { bg = '#e8dcbd', fg = '#2a2520', px = 15, stamp = '' } = {}) {
    return this.put(w, h, (g) => {
      g.fillStyle = bg;
      g.fillRect(0, 0, w, h);
      g.fillStyle = fg;
      g.textBaseline = 'top';
      lines.forEach((l, i) => {
        const big = l.startsWith('# ');
        g.font = big ? `${px * 1.5}px ${FACE}` : `${px}px ${TYPE}`;
        g.fillText(big ? l.slice(2) : l, w * 0.07, h * 0.07 + i * px * 1.5, w * 0.88);
      });
      if (stamp) {
        g.translate(w * 0.66, h * 0.78);
        g.rotate(-0.2);
        g.strokeStyle = g.fillStyle = 'rgba(160,40,30,.8)';
        g.lineWidth = 3;
        g.font = `${px * 1.7}px ${FACE}`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(stamp, 0, 0);
        const m = g.measureText(stamp).width;
        g.strokeRect(-m / 2 - 8, -px * 1.2, m + 16, px * 2.4);
      }
    });
  }

  /** Picture straight from another canvas or image. */
  picture(src, w, h) {
    return this.put(w, h, (g) => g.drawImage(src, 0, 0, w, h));
  }

  finish() {
    this.tex.needsUpdate = true;
  }
}
