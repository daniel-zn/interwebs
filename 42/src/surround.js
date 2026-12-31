// What shines in things. Rather than a made-up sky, the place itself gets photographed all round from where
// you're standing, one side a frame, and that's what lights the shadows and shows in the brass.
import * as T from '../vendor/three.js';

const V = (x, y, z) => new T.Vector3(x, y, z);
// Which way each side of the cube looks, and which way is up in it, as the graphics card has always had it.
const SIDES = [[V(1, 0, 0), V(0, 1, 0)], [V(-1, 0, 0), V(0, 1, 0)], [V(0, 1, 0), V(0, 0, -1)], [V(0, -1, 0), V(0, 0, 1)], [V(0, 0, 1), V(0, 1, 0)], [V(0, 0, -1), V(0, 1, 0)]];

export class Surround {
  constructor(renderer, tier) {
    this.r = renderer;
    this.size = { low: 64, medium: 128, high: 256 }[tier.name] ?? 128;
    this.wait = { low: 14, medium: 6, high: 3.5 }[tier.name] ?? 6;
    const rt = () => new T.WebGLCubeRenderTarget(this.size, { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter });
    this.a = rt();
    this.b = rt();
    this.face = 0;
    this.age = 0;
    this.at = V(1e9, 0, 0);
    this.aim = new T.PerspectiveCamera(90, 1, 0.1, 10);
    this.quats = SIDES.map(([to, up]) => {
      this.aim.up.copy(up);
      this.aim.lookAt(to);
      return this.aim.quaternion.clone();
    });
    this.texture = null;
  }

  /** Something's changed all at once: start again. */
  stale() {
    this.at.x = 1e9;
    this.age = 1e9;
    this.face = 0;
  }

  /** One side of it. `game` has the cameras and knows what's in front of them. */
  shoot(game, face) {
    const r = this.r, cam = game.camera, all = [cam, game.yardCam, game.far.camera], turn = game.yardCam.quaternion.clone().multiply(cam.quaternion.clone().invert());
    const keep = all.map((c) => [c.quaternion.clone(), c.fov, c.aspect]), was = r.getRenderTarget(), auto = r.autoClear, shadows = r.shadowMap.autoUpdate, hide = [game.motes, ...game.shy()].filter((o) => o?.visible);
    all.forEach((c, i) => {
      c.quaternion.copy(this.quats[face]);
      if (i === 1) c.quaternion.premultiply(turn);
      Object.assign(c, { fov: 90, aspect: 1 });
      c.updateProjectionMatrix();
      // Back to front, like three's own, which turns the pictures the right way round. It's done here because a lens that's less than nothing upsets whoever asks how wide it is.
      for (const k of [0, 5]) c.projectionMatrix.elements[k] *= -1;
      c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
      c.updateMatrixWorld();
    });
    for (const o of hide) o.visible = false;
    r.shadowMap.autoUpdate = false;
    r.autoClear = false;
    r.setRenderTarget(this.b, face);
    r.clear();
    game.layers().forEach(({ scene, camera, before }, i) => {
      if (i) r.clearDepth();
      before?.();
      r.render(scene, camera);
    });
    r.setRenderTarget(was);
    r.autoClear = auto;
    r.shadowMap.autoUpdate = shadows;
    for (const o of hide) o.visible = true;
    all.forEach((c, i) => {
      [c.fov, c.aspect] = keep[i].slice(1);
      c.quaternion.copy(keep[i][0]);
      c.updateProjectionMatrix();
      c.updateMatrixWorld();
    });
  }

  /** Call it once a frame. `all` does the whole job on the spot. */
  update(game, dt, all = false) {
    this.age += dt;
    if (!this.face) {
      const moved = this.at.distanceTo(game.camera.position);
      // On the way down everything changes all the time, and nothing does so quickly.
      if (!all && (game.home ? moved < (this.age > 1 ? 1.8 : 6) && this.age < this.wait : this.age < this.wait * 0.2)) return false;
      this.at.copy(game.camera.position);
    }
    do this.shoot(game, this.face++); while (all && this.face < 6);
    if (this.face < 6) return false;
    this.face = this.age = 0;
    [this.a, this.b] = [this.b, this.a];
    this.a.texture.needsPMREMUpdate = true;
    this.texture = this.a.texture;
    return true;
  }
}
