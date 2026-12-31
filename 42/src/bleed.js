// Edge to edge on phones: soft layers behind the picture, in the colours along its top and bottom,
// run on behind the status bar and Safari's toolbars, and the page colour follows them.
const COLS = 16;

/** Returns a function to call right after each frame is drawn (WebGL keeps the picture only that long).
 *  It asks for the colours and picks them up a frame or two later: waiting for them there and then holds
 *  everything up until the graphics chip has finished, which is a stumble you can see. Without a touch screen
 *  there's nothing past the edges to colour, so it does nothing. */
export function bleed(source) {
  if (!matchMedia('(pointer: coarse)').matches) return () => {};
  const gl = source.getContext('webgl2'), buffer = gl.createBuffer();
  const strip = (cls) => {
    const c = document.createElement('canvas');
    c.width = COLS;
    c.height = 1;
    c.className = `bleed ${cls}`;
    c.setAttribute('aria-hidden', 'true');
    document.body.appendChild(c);
    return c.getContext('2d');
  };
  const top = strip('bleed-top'), bottom = strip('bleed-bottom');
  /** Paints a strip from its rows of the picture, and says what colour it is altogether. */
  const paint = (g, px, w, rows) => {
    const out = g.createImageData(COLS, 1), all = [0, 0, 0];
    for (let c = 0; c < COLS; c++) {
      const from = Math.floor(c * w / COLS), to = Math.max(from + 1, Math.floor((c + 1) * w / COLS));
      for (let k = 0; k < 3; k++) {
        let sum = 0;
        for (let y = 0; y < rows; y++) for (let x = from; x < to; x++) sum += px[(y * w + x) * 4 + k];
        out.data[c * 4 + k] = sum / (rows * (to - from));
        all[k] += out.data[c * 4 + k];
      }
      out.data[c * 4 + 3] = 255;
    }
    g.putImageData(out, 0, 0);
    return `#${all.map((v) => Math.round(v / COLS).toString(16).padStart(2, '0')).join('')}`;
  };
  let frame = 0, last = '', asked = null;
  const ask = () => {
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, rows = Math.max(1, Math.round(h / 150)), size = w * rows * 4;
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
    gl.bufferData(gl.PIXEL_PACK_BUFFER, size * 2, gl.STREAM_READ);
    gl.readPixels(0, h - rows, w, rows, gl.RGBA, gl.UNSIGNED_BYTE, 0);
    gl.readPixels(0, 0, w, rows, gl.RGBA, gl.UNSIGNED_BYTE, size);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    asked = { w, rows, size, ready: gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) };
    gl.flush();
  };
  const collect = () => {
    const { w, rows, size, ready } = asked, px = new Uint8Array(size * 2);
    gl.deleteSync(ready);
    asked = null;
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
    gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, px);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    const t = paint(top, px, w, rows), b = paint(bottom, px.subarray(size), w, rows);
    if (t + b === last) return;
    last = t + b;
    document.documentElement.style.background = `linear-gradient(${b}, ${b}) left 0 bottom -100vh / 100% calc(50% + 100vh) no-repeat, ${t}`;
  };
  return () => {
    if (asked && gl.getSyncParameter(asked.ready, gl.SYNC_STATUS) === gl.SIGNALED) collect();
    if (!(frame++ % 12) && !asked) ask();
  };
}
