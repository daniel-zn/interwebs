// Keyboard and mouse, touch, and gamepad, folded into one small state.
export class Input {
  constructor(surface, { onAction, button }) {
    this.surface = surface;
    this.onAction = onAction;
    this.keys = new Set();
    this.lookX = this.lookY = 0;
    this.stick = this.view = null;
    this.holding = false;
    this.mouse = false;
    this.hurrying = false;
    this.typing = false;
    this.touch = matchMedia('(pointer: coarse)').matches;
    this.state = { move: [0, 0], look: [0, 0], run: false, hold: false, turn: 0 };

    addEventListener('keydown', (e) => {
      if (this.typing || e.metaKey || e.ctrlKey || e.altKey) return;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(e.code) && !['BUTTON', 'INPUT'].includes(e.target.tagName)) e.preventDefault();
      if (!e.repeat) this.onAction('key', e);
      this.keys.add(e.code);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.clear());
    addEventListener('mousemove', (e) => {
      if (document.pointerLockElement === surface || this.dragging) {
        if (Math.abs(e.movementX) > 350 || Math.abs(e.movementY) > 350) return;
        this.lookX += e.movementX * 0.0021;
        this.lookY += e.movementY * 0.0021;
        if (this.dragging) this.dragged += Math.abs(e.movementX) + Math.abs(e.movementY);
      }
    });
    surface.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      if (this.locked) {
        this.mouse = true;
        this.onAction('use', e);
      } else {
        this.dragging = true;
        this.dragged = 0;
      }
    });
    addEventListener('mouseup', () => {
      this.mouse = false;
      this.dragging = false;
    });
    surface.addEventListener('contextmenu', (e) => e.preventDefault());
    surface.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.onAction('wheel', Math.max(-1, Math.min(1, -e.deltaY / 100)));
    }, { passive: false });

    // Touch: the left side walks, the right side looks, and there's a button for hands.
    surface.addEventListener('touchstart', (e) => {
      this.touch = true;
      for (const t of e.changedTouches) {
        const p = { id: t.identifier, x0: t.clientX, y0: t.clientY, x: t.clientX, y: t.clientY };
        if (t.clientX < innerWidth * 0.45 && !this.stick) this.stick = p;
        else if (!this.view) this.view = p;
      }
      this.onAction('touch', e);
    }, { passive: true });
    surface.addEventListener('touchmove', (e) => {
      e.preventDefault();
      for (const t of e.changedTouches) {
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
        if (this.view?.id === t.identifier) this.view = null;
        if (this.stick?.id === t.identifier) this.stick = null;
      }
    };
    surface.addEventListener('touchend', lift);
    surface.addEventListener('touchcancel', lift);
    button.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.holding = true;
      this.holder = e.pointerId;
      this.onAction('use', e);
    });
    // Letting go counts wherever it happens, because the button may have been put away under your thumb. It has to be that thumb, though.
    const letGo = (e) => (this.holding &&= e.pointerId !== this.holder);
    button.addEventListener('pointerleave', letGo);
    for (const type of ['pointerup', 'pointercancel']) addEventListener(type, letGo);
    for (const type of ['gesturestart', 'gesturechange', 'dblclick']) document.addEventListener(type, (e) => e.preventDefault(), { passive: false });
  }

  get locked() {
    return document.pointerLockElement === this.surface;
  }

  clear() {
    this.keys.clear();
    this.mouse = this.dragging = this.holding = this.hurrying = false;
    this.stick = this.view = null;
    this.lookX = this.lookY = 0;
  }

  read(dt) {
    const k = this.keys, on = (...codes) => (codes.some((c) => k.has(c)) ? 1 : 0);
    let f = on('KeyW', 'ArrowUp', 'KeyZ') - on('KeyS', 'ArrowDown');
    let r = on('KeyD') - on('KeyA', 'KeyQ');
    let run = !!on('ShiftLeft', 'ShiftRight');
    let hold = this.mouse || this.holding || !!on('KeyE', 'Space', 'Enter');
    let hurry = this.hurrying || !!on('KeyT');
    let lx = this.lookX, ly = this.lookY;
    this.lookX = this.lookY = 0;
    const arrows = on('ArrowRight') - on('ArrowLeft');
    lx += arrows * dt * 1.7;
    let turn = r + arrows + f * 0.6;
    if (this.stick) {
      const dx = this.stick.x - this.stick.x0, dy = this.stick.y - this.stick.y0, d = Math.hypot(dx, dy);
      if (d > 8) {
        const m = Math.min(1, (d - 8) / 42);
        f -= (dy / d) * m;
        r += (dx / d) * m;
        turn += (dx / d) * m - (dy / d) * m * 0.4;
        if (d > 88 && -dy > Math.abs(dx)) run = true;
      }
    }
    for (const pad of navigator.getGamepads?.() ?? []) {
      if (!pad?.connected) continue;
      const dead = (v) => (Math.abs(v) < 0.16 ? 0 : (v - Math.sign(v) * 0.16) / 0.84);
      const [ax, ay, bx, by] = [0, 1, 2, 3].map((i) => dead(pad.axes[i] ?? 0));
      f -= ay;
      r += ax;
      turn += ax;
      lx += bx * Math.abs(bx) * dt * 2.9;
      ly += by * Math.abs(by) * dt * 2.1;
      if (pad.buttons[0]?.pressed || pad.buttons[7]?.pressed) hold = true;
      if (pad.buttons[10]?.pressed || pad.buttons[4]?.pressed || pad.buttons[6]?.pressed) run = true;
      if (pad.buttons[13]?.pressed) hurry = true;
      pad.buttons.forEach((b, i) => {
        if (b.pressed && !this.padWas?.[i]) this.onAction('pad', i);
      });
      this.padWas = pad.buttons.map((b) => b.pressed);
      break;
    }
    const l = Math.hypot(f, r);
    if (l > 1) {
      f /= l;
      r /= l;
    }
    Object.assign(this.state, { move: [f, r], look: [lx, ly], run, hold, hurry, turn: Math.max(-1, Math.min(1, turn)) });
    return this.state;
  }
}
