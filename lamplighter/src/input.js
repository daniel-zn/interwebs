// Keyboard and mouse, touch, and gamepad, folded into one small state.

/** How long a finger has to rest on the lantern before it lifts it, and how far it may stray meanwhile. */
const REST = 0.16, STILL = 14;

export class Input {
  constructor(surface, { onAction }) {
    this.surface = surface;
    this.onAction = onAction;
    this.keys = new Set();
    this.mouse = false;
    this.lookX = 0;
    this.lookY = 0;
    this.pointer = [0, 0];
    this.stick = null;
    this.view = null;
    this.held = null; // the finger holding the lantern
    this.lantern = null; // where the lantern is on screen, 0..1
    this.touch = matchMedia('(pointer: coarse)').matches;
    this.state = { move: [0, 0], look: [0, 0], run: false, raise: false };

    addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code) && e.target.tagName !== 'BUTTON') e.preventDefault();
      this.padded = false;
      if (!e.repeat) this.onAction('key', e);
      this.keys.add(e.code);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.clear());

    addEventListener('mousemove', (e) => {
      this.pointer = [(e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1];
      if (document.pointerLockElement === surface || this.dragging) {
        // Some browsers report a wild jump right after locking.
        if (Math.abs(e.movementX) > 350 || Math.abs(e.movementY) > 350) return;
        this.lookX += e.movementX * 0.0021;
        this.lookY += e.movementY * 0.0021;
      }
    });
    surface.addEventListener('mousedown', (e) => {
      if (e.button === 2) this.onAction('douse', e);
      if (e.button !== 0) return;
      if (this.locked) this.mouse = true;
      else this.dragging = true; // no pointer lock: drag to look
    });
    addEventListener('mouseup', () => {
      this.mouse = false;
      this.dragging = false;
    });
    surface.addEventListener('contextmenu', (e) => e.preventDefault());

    // Touch: the left side walks, the right side looks.
    surface.addEventListener('touchstart', (e) => {
      this.touch = true;
      this.missing(e);
      for (const t of e.changedTouches) {
        const p = { id: t.identifier, x0: t.clientX, y0: t.clientY, x: t.clientX, y: t.clientY, at: e.timeStamp, rested: 0 };
        // Taking hold of the lantern raises it; the same finger can still look around. A tap puts it out.
        const l = this.lantern;
        if (l && !this.held && Math.hypot(t.clientX - l[0] * innerWidth, t.clientY - l[1] * innerHeight) < 74) {
          this.held = p;
          if (!this.view) this.view = p;
        } else if (t.clientX < innerWidth * 0.45 && !this.stick) this.stick = p;
        else if (!this.view) this.view = p;
      }
      this.onAction('touch', e);
    }, { passive: true });
    surface.addEventListener('touchmove', (e) => {
      e.preventDefault();
      this.missing(e);
      for (const t of e.changedTouches) {
        // A finger that sets off at once is looking around: the lantern hangs right where a thumb comes down.
        if (this.held?.id === t.identifier && this.held.rested < REST && Math.hypot(t.clientX - this.held.x0, t.clientY - this.held.y0) > STILL) this.held = null;
        if (this.view?.id === t.identifier) {
          this.lookX += (t.clientX - this.view.x) * 0.0052;
          this.lookY += (t.clientY - this.view.y) * 0.0046;
          Object.assign(this.view, { x: t.clientX, y: t.clientY });
        }
        if (this.stick?.id === t.identifier) Object.assign(this.stick, { x: t.clientX, y: t.clientY });
      }
    }, { passive: false });
    const lift = (e) => {
      for (const t of e.changedTouches) {
        if (this.held?.id === t.identifier) {
          const h = this.held;
          this.held = null;
          if (e.type === 'touchend' && e.timeStamp - h.at < 280 && Math.hypot(t.clientX - h.x0, t.clientY - h.y0) < STILL) this.onAction('douse', e);
        }
        if (this.view?.id === t.identifier) this.view = null;
        if (this.stick?.id === t.identifier) this.stick = null;
      }
      this.missing(e);
    };
    surface.addEventListener('touchend', lift);
    surface.addEventListener('touchcancel', lift);
    for (const type of ['gesturestart', 'gesturechange', 'dblclick']) document.addEventListener(type, (e) => e.preventDefault(), { passive: false });
  }

  get locked() {
    return document.pointerLockElement === this.surface;
  }

  /** Lets go for fingers that have left without a word, as they do when a phone puts something over the page. */
  missing(e) {
    const here = new Set(Array.from(e.touches, (t) => t.identifier));
    for (const part of ['held', 'view', 'stick']) if (this[part] && !here.has(this[part].id)) this[part] = null;
  }

  clear() {
    this.keys.clear();
    this.mouse = false;
    this.dragging = false;
    this.held = null;
    this.stick = null;
    this.view = null;
  }

  read(dt) {
    const k = this.keys, on = (...codes) => (codes.some((c) => k.has(c)) ? 1 : 0);
    let f = on('KeyW', 'ArrowUp', 'KeyZ') - on('KeyS', 'ArrowDown');
    let r = on('KeyD') - on('KeyA', 'KeyQ');
    let run = !!on('ShiftLeft', 'ShiftRight');
    // A finger has to rest on the lantern a moment before it means to lift it.
    let raise = this.mouse || (!!this.held && (this.held.rested += dt) > REST) || !!on('Space');
    let lx = this.lookX, ly = this.lookY;
    this.lookX = this.lookY = 0;
    // Arrow keys turn, for playing without a mouse.
    lx += (on('ArrowRight') - on('ArrowLeft')) * dt * 1.7;

    if (this.stick) {
      const dx = this.stick.x - this.stick.x0, dy = this.stick.y - this.stick.y0, d = Math.hypot(dx, dy);
      if (d > 8) {
        const m = Math.min(1, (d - 8) / 42);
        f -= (dy / d) * m;
        r += (dx / d) * m;
        if (d > 88 && -dy > Math.abs(dx)) run = true;
      }
    }
    for (const pad of navigator.getGamepads?.() ?? []) {
      if (!pad?.connected) continue;
      const dead = (v) => (Math.abs(v) < 0.16 ? 0 : (v - Math.sign(v) * 0.16) / 0.84);
      const [ax, ay, bx, by] = [0, 1, 2, 3].map((i) => dead(pad.axes[i] ?? 0));
      f -= ay;
      r += ax;
      lx += bx * Math.abs(bx) * dt * 2.9;
      ly += by * Math.abs(by) * dt * 2.1;
      if (pad.buttons[7]?.pressed || pad.buttons[0]?.pressed) raise = true;
      if (pad.buttons[10]?.pressed || pad.buttons[4]?.pressed || pad.buttons[6]?.pressed) run = true;
      const any = pad.buttons.some((b, i) => (i === 0 || i === 9) && b.pressed);
      if (any && !this.padWas) this.onAction('pad', pad);
      this.padWas = any;
      const puff = pad.buttons[2]?.pressed || pad.buttons[3]?.pressed;
      if (puff && !this.puffWas) this.onAction('douse', pad);
      this.puffWas = puff;
      if (any || puff || ax || ay || bx || by) this.padded = true; // which buttons to name in hints
      break;
    }
    const l = Math.hypot(f, r);
    if (l > 1) {
      f /= l;
      r /= l;
    }
    Object.assign(this.state, { move: [f, r], look: [lx, ly], run, raise });
    return this.state;
  }
}
