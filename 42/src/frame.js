// Where you are, twice over. Everything near you is placed in metres from a spot nearby, because that is
// all a graphics card can count; the spot itself is kept in metres from the middle of the world.
import * as T from '../vendor/three.js';
import { add, cross, dot, mul, spin, unit } from './sphere.js';

export class Frame {
  /** `o` is the spot, and `b` its three directions, in the yard's own. */
  constructor(o, b = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) {
    this.o = o;
    this.b = b;
  }

  /** Standing on the ground at an Anchor, `h` metres above the datum: x east, y up, z south. */
  static on(a, r) {
    return new Frame(mul(a.d, r), [a.e, a.d, mul(a.n, -1)]);
  }

  copy() {
    return new Frame([...this.o], this.b.map((v) => [...v]));
  }

  turn(v) {
    const [X, Y, Z] = this.b;
    return add(add(mul(X, v.x), Y, v.y), Z, v.z);
  }

  /** A nearby place, from the middle of the world. */
  out(p) {
    return add(this.o, this.turn(p));
  }

  unturn(V, to = new T.Vector3()) {
    return to.set(dot(V, this.b[0]), dot(V, this.b[1]), dot(V, this.b[2]));
  }

  in(P, to) {
    return this.unturn(add(P, this.o, -1), to);
  }

  /** Put a group that lives in another frame where it should be in this one. */
  hold(group, other) {
    const [X, Y, Z] = other.b.map((v) => this.unturn(v));
    group.matrixAutoUpdate = false;
    group.matrix.makeBasis(X, Y, Z).setPosition(this.in(other.o));
    group.matrixWorldNeedsUpdate = true;
  }

  /** Tip it over so that its up is nearer to `up`, by no more than `most`. */
  tip(up, most) {
    const Y = this.b[1], ax = cross(Y, up), s = Math.hypot(...ax), a = Math.atan2(s, dot(Y, up));
    if (a < 1e-9 || s < 1e-12) return a;
    const k = Math.min(1, most / a), axis = mul(ax, 1 / s);
    const y = unit(spin(Y, axis, a * k));
    let x = spin(this.b[0], axis, a * k);
    x = unit(add(x, y, -dot(x, y)));
    this.b = [x, y, cross(x, y)];
    return a * (1 - k);
  }

  /** Its directions, for a camera that sits in some other scene. */
  matrix(to = new T.Matrix4()) {
    const [X, Y, Z] = this.b;
    return to.set(X[0], Y[0], Z[0], 0, X[1], Y[1], Z[1], 0, X[2], Y[2], Z[2], 0, 0, 0, 0, 1);
  }
}
