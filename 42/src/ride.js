// The car over the top: a cab hung from a rail that leaves the gallery, climbs past the whole world
// and lets you off at the pole.
import * as T from '../vendor/three.js';
import { C, Kit } from './kit.js';
import { HALL, LANDING, PY, RI, R, out, place, polar, topHeight } from './layout.js';

const dock = place('dock');
const at = (th, r, y) => new T.Vector3(...polar(th, r, y));
export const LIFT = 3.0; // the rail is this far above the cab's floor

/** Where the cab's floor goes, from the dock (0) to the pole (1). */
export const LINE = new T.CatmullRomCurve3([
  at(dock.th, RI - 2.2, 0.32),
  at(dock.th, RI - 3.5, 14),
  at(dock.th - 0.03, RI - 6, 70),
  at(dock.th - 0.10, RI - 26, 190),
  at(dock.th - 0.22, RI - 110, 330),
  at(dock.th - 0.40, 215, 418),
  at(dock.th - 0.50, 105, 424),
  new T.Vector3(LANDING.x + 6, PY + R + 24, LANDING.z + 22),
  new T.Vector3(LANDING.x, PY + topHeight(LANDING.x, LANDING.z) + 0.34, LANDING.z),
], false, 'centripetal');

export class Ride {
  constructor(scene) {
    this.t = 0;
    this.dir = 0;
    const k = new Kit();
    // The rail, and what holds it up. It hangs from the roof on wires.
    const pts = LINE.getSpacedPoints(160).map((p) => [p.x, p.y + LIFT, p.z]);
    k.pipe(pts, 0.16, C.red, { along: 320, seg: 8, metal: 0.4, rough: 0.4 });
    for (let i = 8; i < 160; i += 8) {
      const p = pts[i];
      if (i < 152) k.bar(p, [p[0], HALL.roof - 60, p[2]], 0.09, C.steel, { seg: 5, metal: 0.5 });
      k.box(0.7, 0.24, 0.7, p[0], p[1] + 0.12, p[2], C.yellow, { metal: 0.3 });
    }
    const e = pts[160];
    for (const s of [-1, 1]) k.bar([e[0] + s * 3.4, e[1] - LIFT - 1, e[2] + 1.6], [e[0], e[1] + 0.2, e[2]], 0.09, C.red, { metal: 0.4 });
    // A step to stand on at the top.
    k.box(3.4, 0.3, 3, LANDING.x, PY + topHeight(LANDING.x, LANDING.z) - 0.02, LANDING.z - 2.4, C.wood, { rough: 0.6 });
    this.rail = k.build({ cast: false });
    scene.add(this.rail);

    // The cab: a brass birdcage with a wooden floor.
    this.cab = new T.Group();
    const c = new Kit(), rad = 1.45;
    c.cyl(rad + 0.1, 0.12, 0, -0.12, 0, C.wood, { seg: 28, rough: 0.55 });
    c.cyl(rad + 0.16, 0.1, 0, -0.2, 0, C.dkmint, { seg: 28, metal: 0.4 });
    for (const [y, t, m] of [[1.02, 0.045, C.brass], [0.5, 0.02, C.brass], [2.42, 0.06, C.dkmint]]) c.ring(rad, t, 0, y, 0, m, { rx: Math.PI / 2, metal: 0.8, rough: 0.3, seg: 40 });
    for (let i = 0; i < 10; i++) {
      const a = (i + 0.5) / 10 * Math.PI * 2;
      c.bar([Math.cos(a) * rad, 0, Math.sin(a) * rad], [Math.cos(a) * rad, 2.42, Math.sin(a) * rad], 0.022, C.brass, { metal: 0.9, rough: 0.3 });
    }
    c.turn([[0.1, 0.42], [0.3, 0.34], [rad * 0.8, 0.12], [rad + 0.14, 0], [rad + 0.1, -0.02], [rad * 0.75, 0.08], [0.1, 0.3]], 0, 2.42, 0, C.dkmint, { rough: 0.35, metal: 0.4, seg: 32 });
    c.ball(0.1, 0, 2.5, 0, 0xffc070, { glow: 5 });
    c.bar([0, 2.75, 0], [0, LIFT + 0.12, 0], 0.07, C.iron, { metal: 0.6 });
    for (const z of [-0.3, 0.3]) c.cyl(0.14, 0.12, 0, LIFT + 0.24, z, C.iron, { lie: 'x', metal: 0.7, rough: 0.4 });
    this.cab.add(c.build());
    scene.add(this.cab);
    this.place(0);
  }

  place(t) {
    this.t = t;
    const s = t * t * t * (t * (t * 6 - 15) + 10);
    LINE.getPointAt(Math.min(1, Math.max(0, s)), this.cab.position);
    this.cab.rotation.z = Math.sin(t * 40) * 0.012;
  }

  start(dir) {
    this.dir = dir;
  }

  /** Returns true on the frame it arrives. */
  update(dt, seconds) {
    if (!this.dir) return false;
    const t = Math.min(1, Math.max(0, this.t + this.dir * dt / seconds));
    this.place(t);
    if (t === 0 || t === 1) {
      this.dir = 0;
      return true;
    }
    return false;
  }
}

/** Where to stand on the deck when you get out. */
export const STEP_OFF = out(dock.th, 0, -11.2);
