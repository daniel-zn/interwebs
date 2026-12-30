// The staff. Real people, more or less: a body on bones, a face that moves, and the small things somebody does
// when they aren't doing anything. bodies.js fetches them; this is how they carry themselves.
import * as T from '../vendor/three.js';
import { rng } from './gfx.js';
import { body } from './bodies.js';

// How tall they are, and what's particular about them. `brow` and `mood` are how a face rests.
const WHO = {
  dunnock: { h: 1.77, hat: true, hold: 'clip' },
  twite: { h: 1.5, loud: true, hat: true },
  smew: { h: 1.97, hat: true, slow: 0.7 },
  knot: { h: 1.64, hat: true },
  ruff: { h: 1.74, hold: 'brolly', slow: 0.8 },
  pipit: { h: 1.66, hat: true },
  whinchat: { h: 1.79, hat: true, quiet: true, slow: 0.75 },
  stint: { h: 1.72 },
  dotterel: { h: 1.76, hat: true },
  siskin: { h: 1.6 },
  niece: { h: 1.72, hat: true, slow: 0.85 },
};
export const CREW = Object.keys(WHO);

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const X = new T.Vector3(1, 0, 0), Y = new T.Vector3(0, 1, 0), Z = new T.Vector3(0, 0, 1);
const q1 = new T.Quaternion(), q2 = new T.Quaternion(), v1 = new T.Vector3(), v2 = new T.Vector3(), v3 = new T.Vector3(), v4 = new T.Vector3(), m1 = new T.Matrix4(), m2 = new T.Matrix4();

/** A frame with y along `d` and z as near as it'll go to `pole`. */
const frame = (m, d, pole) => {
  v3.crossVectors(d, pole).normalize();
  v4.crossVectors(v3, d);
  return m.makeBasis(v3, d, v4);
};

/** Two bones and somewhere to reach: a shoulder, an elbow and a hand, or a hip, a knee and a foot. */
class Limb {
  constructor(bones, at, pole) {
    this.bones = bones;
    [this.a, this.b, this.c] = at;
    this.la = this.b.distanceTo(this.a);
    this.lb = this.c.distanceTo(this.b);
    // The way it bends at rest is the way it always bends.
    const ab = this.b.clone().sub(this.a).normalize(), bc = this.c.clone().sub(this.b).normalize();
    this.r1 = new T.Matrix4();
    this.r2 = new T.Matrix4();
    const bend = ab.clone().sub(bc);
    const p = bend.length() > 0.12 ? bend : pole.clone();
    frame(this.r1, ab, p).transpose();
    frame(this.r2, bc, p).transpose();
    this.q1 = new T.Quaternion();
    this.q2 = new T.Quaternion();
  }

  /** Turns, in the axes of the body, that put the end at `to` with the middle joint towards `pole`. */
  reach(from, to, pole) {
    const d = v1.subVectors(to, from), l = clamp(d.length(), Math.abs(this.la - this.lb) + 0.01, (this.la + this.lb) * 0.9985);
    d.normalize();
    const c = (this.la * this.la + l * l - this.lb * this.lb) / (2 * this.la * l), s = Math.sqrt(Math.max(0, 1 - c * c));
    const side = v2.copy(pole).addScaledVector(d, -pole.dot(d)).normalize();
    const ab = new T.Vector3().copy(d).multiplyScalar(c).addScaledVector(side, s);
    const bc = new T.Vector3().copy(d).multiplyScalar(l).addScaledVector(ab, -this.la).normalize();
    this.q1.setFromRotationMatrix(frame(m1, ab, side).multiply(this.r1));
    this.q2.setFromRotationMatrix(frame(m2, bc, side).multiply(this.r2));
  }
}

const staff = [];

export class Person {
  constructor(id) {
    const W = WHO[id];
    this.id = id;
    this.who = W;
    this.g = new T.Group();
    this.r = rng(id.length * 31 + id.charCodeAt(0));
    this.t = this.r() * 10;
    this.talk = 0;
    this.hatUp = 0;
    this.wave = 0;
    this.look = null; // world point to look at
    this.turnTo = null; // yaw to stand at
    this.yaw = 0;
    this.headY = W.h * 0.86;
    this.eyeY = W.h * 0.93;
    this.hasHat = !!W.hat;
    this.loud = !!W.loud;
    this.face = {}; // how much of each shape is showing
    this.eye = { x: 0, y: 0, tx: 0, ty: 0, next: 0, blink: 1, shut: 0 };
    this.headTurn = { x: 0, y: 0, z: 0 };
    this.say = { next: 0, to: {}, beat: 0, gesture: 0, next2: 0.4, which: 0, amp: 0 };
    this.pace = 0; // how fast they're going
    this.stride = this.r();
    this.last = new T.Vector3(1e9, 0, 0);
    this.lastYaw = 0;
    this.seen = 0;
    this.skip = 0;
    const blob = new T.Mesh(new T.CircleGeometry(0.42, 24), Person.shade ??= new T.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
      vertexShader: 'varying vec2 u; void main() { u = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'varying vec2 u; void main() { float r = length(u); gl_FragColor = vec4(0., 0., 0., .5 * smoothstep(1., .1, r)); }',
    }));
    blob.rotation.x = -Math.PI / 2;
    blob.position.y = 0.02;
    this.blob = blob;
    this.g.add(blob);
    this.ready = typeof document === 'undefined' ? Promise.resolve(this) : body(id, Person.tier).then((b) => this.dress(b), (e) => console.warn(`${id} hasn't turned up: ${e.message}`)).then(() => this);
    staff.push(this);
  }

  /** When everybody made so far has arrived (or isn't going to). */
  static get ready() {
    return Promise.all(staff.map((p) => p.ready));
  }

  /** Get their pictures and programs onto the graphics card a bit at a time, before anybody's looking at them. */
  static async warm(renderer, scene, camera) {
    const breath = () => new Promise((r) => setTimeout(r, 30));
    for (const p of staff) {
      await p.ready;
      for (const m of p.meshes ?? []) for (const t of [m.material.map, m.material.normalMap]) if (t && !t.userData.sent) {
        t.userData.sent = true;
        renderer.initTexture(t);
        await breath();
      }
    }
    // In the background, where that can be done.
    if (renderer.getContext().getExtension('KHR_parallel_shader_compile')) await renderer.compileAsync(scene, camera);
    else renderer.compile(scene, camera);
  }

  dress({ head, parts }) {
    const bones = {}, at = {}, list = [], inverse = [];
    this.head = head;
    this.frame = new T.Group(); // so that the game can put them where it likes and they can still lean
    this.g.add(this.frame);
    head.joints.forEach(([name, parent, x, y, z], i) => {
      const b = new T.Bone();
      b.name = name;
      at[name] = new T.Vector3(x, y, z);
      if (parent >= 0) {
        const p = head.joints[parent];
        b.position.set(x - p[2], y - p[3], z - p[4]);
        list[parent].add(b);
      } else {
        b.position.set(x, y, z);
        this.frame.add(b);
      }
      b.userData.rest = b.position.clone();
      list.push(b);
      bones[name] = b;
      inverse.push(new T.Matrix4().makeTranslation(-x, -y, -z));
    });
    this.bones = bones;
    this.at = at;
    this.eyeY = at.eyeL.y;
    this.headY = this.eyeY - 0.11;
    const skeleton = new T.Skeleton(list, inverse), room = new T.Sphere(new T.Vector3(0, head.tall * 0.55, 0), head.tall * 0.75);
    this.meshes = [];
    this.small = []; // not worth drawing from across the room
    for (const { h, geometry, material } of parts) {
      if (h.kind === 'eye') this.eyes(geometry, h);
      const m = new T.SkinnedMesh(geometry, material);
      m.bind(skeleton, new T.Matrix4());
      m.boundingSphere = room;
      const small = ['fine', 'mouth'].includes(h.kind) || ['glasses', 'earrings', 'medal'].includes(h.name);
      if (small) this.small.push(m);
      m.castShadow = !small && h.kind !== 'eye' && (Person.tier !== 'low' || h.kind === 'cloth');
      m.receiveShadow = true;
      if (geometry.userData.shapes) m.morphTargetInfluences = geometry.userData.shapes.map(() => 0);
      m.onBeforeRender = () => (this.seen = this.t);
      m.name = h.name;
      this.meshes.push(m);
      this.frame.add(m);
    }
    this.arms = ['L', 'R'].map((s) => new Limb(['shoulder', 'elbow', 'hand'].map((n) => bones[n + s]), ['shoulder', 'elbow', 'hand'].map((n) => at[n + s]), new T.Vector3(0, 0, -1)));
    this.legs = ['L', 'R'].map((s) => new Limb(['thigh', 'shin', 'foot'].map((n) => bones[n + s]), ['thigh', 'shin', 'foot'].map((n) => at[n + s]), new T.Vector3(0, 0, 1)));
    this.hands = [0, 1].map((i) => ({ k: 0, want: 0, to: new T.Vector3(), now: at[i ? 'handR' : 'handL'].clone(), palm: 0, open: 0, wrist: 0 }));
    this.pose(0);
  }

  /** Where each point of an eye is on the ball it's part of, for the wet well in the middle of it. */
  eyes(geometry, h) {
    const p = geometry.attributes.position, e = new Float32Array(p.count * 3), q = new T.Vector3();
    for (let i = 0; i < p.count; i++) {
      q.fromBufferAttribute(p, i);
      const c = q.x > (this.at.eyeL.x + this.at.eyeR.x) / 2 ? this.at.eyeL : this.at.eyeR;
      q.sub(c).toArray(e, i * 3);
    }
    geometry.setAttribute('aEye', new T.BufferAttribute(e, 3));
  }

  /** Put them somewhere, facing a way. */
  stand(x, y, z, yaw) {
    this.g.position.set(x, y, z);
    this.yaw = this.turnTo = this.lastYaw = yaw;
    this.g.rotation.set(0, yaw, 0);
    this.last.copy(this.g.position);
    this.pace = 0;
    return this;
  }

  update(dt, eye) {
    this.t += dt;
    const t = this.t, p = this.g.position, on = Math.min(1, this.talk);
    // Look at whoever's nearest: with the eyes first, then the head, then everything.
    const ex = eye.x - p.x, ez = eye.z - p.z, d = Math.hypot(ex, ez), up = this.free ? -1 : 1;
    let want, tip, near = false;
    if (this.gaze) {
      want = Math.atan2(this.gaze.x - p.x, this.gaze.z - p.z) - this.yaw;
      tip = Math.atan2(this.gaze.y - p.y - this.eyeY, Math.hypot(this.gaze.x - p.x, this.gaze.z - p.z));
    } else if (d < 9) {
      want = Math.atan2(ex, ez) - this.yaw;
      tip = Math.atan2((eye.y - p.y) * up - this.eyeY, d);
      near = true;
    } else {
      want = Math.sin(t * 0.23) * 0.6;
      tip = -0.08 + Math.sin(t * 0.31) * 0.1;
    }
    want = wrap(want);
    if (this.free) want = -want;
    if (this.turns !== false && !this.free && Math.abs(want) > 0.8 && (d < 5 || this.gaze)) this.turning = true;
    if (this.turning) {
      this.yaw += clamp(want, -1, 1) * Math.min(1, dt * 2.6);
      if (Math.abs(want) < 0.12 || this.turns === false) this.turning = false;
    }
    this.g.rotation.y = this.yaw;
    if (!this.free) this.g.rotation.z = 0;
    if (!this.bones) return;
    // Nobody's looking, so there's no need to go on being a person every single frame.
    this.skip += dt;
    if (this.skip < (t - this.seen > 0.4 ? 0.25 : d > 16 ? 0.045 : 0)) return;
    if (this.close !== d < 11) {
      this.close = d < 11;
      for (const m of this.small) m.visible = this.close;
    }
    dt = Math.min(this.skip, 0.25);
    this.skip = 0;

    const moved = Math.hypot(p.x - this.last.x, p.z - this.last.z) / dt, spin = Math.abs(wrap(this.yaw - this.lastYaw)) / dt;
    this.pace += ((moved > 9 ? 0 : moved) - this.pace) * Math.min(1, dt * 9);
    this.step = (this.step ?? 0) + (Math.min(1, this.pace * 1.6 + spin * 0.8) - (this.step ?? 0)) * Math.min(1, dt * 8);
    this.last.copy(p);
    this.lastYaw = this.yaw;
    this.watch(dt, want, tip, near, on);
    this.speak(dt, on);
    this.pose(dt, on);
  }

  /** Eyes and lids, and the head following after. */
  watch(dt, want, tip, near, on) {
    const E = this.eye, H = this.headTurn, r = this.r, slow = this.who.slow ?? 1;
    E.next -= dt;
    if (E.next < 0) {
      // Eyes don't hold still: they hop about the thing they're looking at, and now and then somewhere else.
      const away = r() < (on ? 0.22 : 0.12);
      E.next = away ? 0.5 + r() * 0.9 : 0.25 + r() * 1.5;
      E.tx = away ? (r() - 0.5) * 0.5 : (r() - 0.5) * 0.05;
      E.ty = away ? (r() - 0.6) * 0.25 : (r() - 0.5) * 0.04;
      if (away && r() < 0.6) E.blink = 0;
    }
    const k = Math.min(1, dt * 4.2 * slow), hy = clamp(want, -1.0, 1.0) * 0.86 + E.tx * 0.2, hx = clamp(-tip, -0.55, 0.5) * 0.8;
    H.y += (hy - H.y) * k;
    H.x += (hx - H.x) * k;
    const s = Math.min(1, dt * 32);
    E.x += (clamp(want + E.tx - H.y, -0.55, 0.55) - E.x) * s;
    E.y += (clamp(-tip + E.ty - H.x, -0.35, 0.40) - E.y) * s;
    E.blink += dt / 0.24;
    if (E.blink > (E.rest ?? 12)) {
      E.blink = 0;
      E.rest = 8 + r() * 18;
    }
    E.shut = E.blink < 1 ? Math.sin(Math.min(1, E.blink * 1.35) ** 0.8 * Math.PI) : 0;
  }

  /** What the mouth does, and what the hands do about it. */
  speak(dt, on) {
    const S = this.say, r = this.r, F = this.face;
    S.next -= dt;
    if (on > 0.5) {
      if (S.next < 0) {
        const gap = r() < 0.09, k = (this.loud ? 1.35 : this.who.quiet ? 0.6 : 1) * (0.55 + r() * 0.6), n = r();
        S.next = gap ? 0.16 + r() * 0.2 : 0.075 + r() * 0.085;
        S.to = gap ? {} : n < 0.34 ? { open: 0.52 * k } : n < 0.52 ? { open: 0.28 * k, wide: 0.55 * k } : n < 0.70 ? { open: 0.24 * k, round: 0.75 } : n < 0.82 ? { press: 0.7 } : { open: 0.2 * k, part: 0.5 };
        if (!gap && r() < 0.16) S.beat = 1;
      }
    } else S.to = {};
    S.beat = Math.max(0, S.beat - dt * 2.4);
    for (const n of ['open', 'wide', 'round', 'press', 'part']) F[n] = (F[n] ?? 0) + ((S.to[n] ?? 0) - (F[n] ?? 0)) * Math.min(1, dt * 19);
    const b = Math.sin(this.t * 0.7) * 0.5 + Math.sin(this.t * 1.9 + 1) * 0.5;
    F.up = (F.up ?? 0) + ((on ? 0.05 + S.beat * 0.45 + Math.max(0, b) * 0.2 : 0) - (F.up ?? 0)) * Math.min(1, dt * 7);
    F.smile = (F.smile ?? 0) + ((this.gaze ? 0.3 : 0) - (F.smile ?? 0)) * Math.min(1, dt * 1.5);
    // Hands come up to help, one or both, and go down again when the point's been made.
    S.next2 -= dt;
    if (S.next2 < 0) {
      if (on > 0.5 && S.which === 0) {
        S.which = r() < 0.3 ? 3 : r() < 0.55 ? 2 : 1;
        S.next2 = 0.9 + r() * 1.6;
        S.lift = r();
        S.wide = r();
      } else {
        S.which = 0;
        S.next2 = on > 0.5 ? 0.3 + r() * 1.4 : 0.5;
      }
    }
  }

  /** Put every bone where it goes. */
  pose(dt, on = 0) {
    const B = this.bones, A = this.at, t = this.t, H = this.headTurn, S = this.say, F = this.face, tall = this.head.tall;
    const slow = this.who.slow ?? 1, breath = Math.sin(t * 1.5 * slow), sway = Math.sin(t * 0.42 * slow) * 0.6 + Math.sin(t * 0.27 + 2) * 0.4;
    const walk = this.step ?? 0, float = this.free ? 1 : 0;

    // Walking: feet first, and the rest of it keeps up.
    const v = this.pace, len = clamp(0.30 + 0.27 * v, 0.24, 0.95) * tall / 1.75;
    this.stride = (this.stride + dt * Math.max(v / (2 * len), walk > 0.05 ? 0.9 : 0)) % 1;
    const c = this.stride * Math.PI * 2, going = walk * smooth(0.15, 0.9, v);
    const drop = -0.006 * walk - going * (0.010 + 0.034 * (0.5 + 0.5 * Math.cos(c * 2 - 0.6)));
    B.hips.position.copy(B.hips.userData.rest);
    B.hips.position.y += drop * tall / 1.75 + breath * 0.0008;
    B.hips.position.x += (1 - walk) * sway * 0.007 + walk * Math.cos(c) * 0.018;
    B.hips.position.z += going * 0.02;
    const e = new T.Euler();
    const set = (name, x, y, z) => B[name].quaternion.setFromEuler(e.set(x, y, z));
    set('hips', going * 0.05, going * Math.sin(c) * 0.11, walk * Math.cos(c) * 0.035 + (1 - walk) * sway * 0.006);
    set('waist', going * 0.03 + breath * 0.002, going * -Math.sin(c) * 0.07, walk * -Math.cos(c) * 0.03 - (1 - walk) * sway * 0.010);
    set('chest', -breath * 0.008 + S.beat * 0.012, going * -Math.sin(c) * 0.09 + H.y * 0.10, 0);
    set('top', -breath * 0.006, H.y * 0.10, 0);
    const nod = S.beat * 0.07 + on * Math.sin(t * 3.7) * 0.02, tilt = Math.sin(t * 0.53) * 0.02 + on * Math.sin(t * 1.35 + 1) * 0.045;
    set('neck', H.x * 0.38 + nod * 0.4 - going * 0.04, H.y * 0.32, tilt * 0.4);
    set('head', H.x * 0.62 + nod * 0.6 + breath * 0.003 - going * 0.03, H.y * 0.48, tilt * 0.6 + Math.sin(t * 0.9) * 0.004);
    for (const [n, s] of [['eyeL', -1], ['eyeR', 1]]) set(n, this.eye.y, this.eye.x + s * 0.035, 0);

    // Legs.
    B.hips.updateMatrix();
    ['L', 'R'].forEach((s, i) => {
      const leg = this.legs[i], thigh = B['thigh' + s], shin = B['shin' + s], foot = B['foot' + s], side = i ? -1 : 1;
      const hip = v3.copy(thigh.position).applyMatrix4(B.hips.matrix).clone(), to = A['foot' + s].clone();
      const ph = (this.stride + i * 0.5) % 1, stance = 0.6;
      let pitch = 0;
      if (walk > 0.002) {
        // Down and back with the floor, then up and through.
        const down = ph < stance, k = down ? ph / stance : (ph - stance) / (1 - stance);
        const reach = len * stance * 2 * 0.5, z = down ? reach * (1 - 2 * k) : reach * (-1 + 2 * smooth(0, 1, k));
        const lift = down ? 0 : Math.sin(k * Math.PI) * (0.045 + 0.06 * going);
        pitch = (down ? -0.32 * (1 - smooth(0, 0.18, k)) + 0.75 * smooth(0.62, 1, k) : 0.75 * (1 - smooth(0, 0.5, k)) - 0.32 * smooth(0.55, 1, k)) * going;
        to.x += (side * tall * 0.045 - to.x) * walk * 0.6;
        // Up on the toes the ankle's further forward and higher than the foot is; back on the heel it's further back.
        const toe = Math.max(0, pitch), heel = Math.max(0, -pitch);
        to.z += (z * going + 0.02 + 0.14 * (1 - Math.cos(toe)) + 0.08 * Math.sin(toe) - 0.07 * Math.sin(heel) - to.z) * walk;
        to.y += (lift + Math.sin(toe) * 0.13 + heel * 0.03) * walk;
      }
      if (float) {
        to.z -= 0.10 + 0.05 * Math.sin(t * 0.7 + i * 2);
        to.y += 0.05 + (i ? 0.06 : 0) + 0.02 * Math.sin(t * 0.5 + i);
        to.x += side * 0.05;
      }
      leg.reach(hip, to, Z);
      q1.copy(B.hips.quaternion).invert();
      thigh.quaternion.copy(q1).multiply(leg.q1);
      q1.copy(leg.q1).invert();
      shin.quaternion.copy(q1).multiply(leg.q2);
      q1.copy(leg.q2).invert();
      q2.setFromAxisAngle(X, pitch + float * 0.5);
      foot.quaternion.copy(q1).multiply(q2);
      B['toe' + s].quaternion.setFromAxisAngle(X, -Math.max(0, pitch) * 0.6);
    });

    // Arms. Left alone they hang; otherwise the hand goes somewhere and the rest of the arm sorts itself out.
    for (const n of ['waist', 'chest', 'top']) B[n].updateMatrix();
    const spine = m1.copy(B.hips.matrix).multiply(B.waist.matrix).multiply(B.chest.matrix).multiply(B.top.matrix).clone();
    const qs = new T.Quaternion().setFromRotationMatrix(spine);
    // A hat comes off by the brim, up and a little forward. If there's a hand free it's for waving with; if not, wave the hat.
    const doff = this.hasHat && !(this.who.hold === 'brolly') ? smooth(0.3, 1, this.hatUp) : 0;
    const top = spine.clone().multiply(m2.compose(B.neck.position, B.neck.quaternion, B.neck.scale)).multiply(m1.compose(B.head.position, B.head.quaternion, B.head.scale));
    const grip = new T.Vector3(...(this.head.grip ?? [0, 0, 0])).sub(A.head).applyMatrix4(top), lift = new T.Vector3();
    const free = this.who.hold === 'clip' ? 1 : 0, waving = this.wave > 0.002 && !(free === 1 && this.hatUp > 0.002) ? free : -1;
    if (doff) {
      lift.set(-0.10 * doff, 0.17 * doff, 0.13 * doff);
      if (waving < 0 && this.wave > 0) lift.x += this.wave * Math.sin(t * 6.4) * 0.06;
      q1.setFromRotationMatrix(top).invert();
      B.hat.position.copy(B.hat.userData.rest).add(v1.copy(lift).applyQuaternion(q1));
      // Turned about the place it's held by.
      q2.setFromEuler(e.set(-0.5 * doff, 0, 0.35 * doff));
      const from = v1.copy(A.hat).sub(v2.fromArray(this.head.grip));
      B.hat.position.sub(from).add(from.applyQuaternion(q2));
      B.hat.quaternion.copy(q2);
    } else {
      B.hat.position.copy(B.hat.userData.rest);
      B.hat.quaternion.identity();
    }
    ['L', 'R'].forEach((s, i) => {
      const side = i ? -1 : 1, h = this.hands[i], arm = this.arms[i];
      const collar = B['collar' + s], sh = B['shoulder' + s], up = B['arm' + s], el = B['elbow' + s], fore = B['fore' + s], hand = B['hand' + s];
      const rest = v4.copy(A['hand' + s]).sub(A.top).applyMatrix4(spine).clone();
      const pole = new T.Vector3(side * 0.35, -0.2, -1);
      let palm = 0, open = 0, wrist = 0, flap = 0;
      const to = rest.clone(), hw = Math.abs(A.shoulderL.x - A.shoulderR.x) / 2, sy = A['shoulder' + s].y;
      const holds = (this.who.hold === 'clip' && !i) || (this.who.hold === 'brolly' && i);
      if (walk > 0.01) {
        const w = Math.sin(c + (i ? 0 : Math.PI)) * going;
        to.z += w * 0.20;
        to.y += Math.abs(w) * 0.05 + Math.max(0, w) * 0.06;
        to.x -= side * Math.max(0, w) * 0.05;
      }
      if (float) {
        to.set(side * (hw + 0.27 + 0.03 * Math.sin(t * 0.6 + i)), sy - 0.30 + 0.05 * Math.sin(t * 0.8 + i * 2), 0.20);
        pole.set(side * 0.9, -0.6, -0.6);
        open = 0.5;
      }
      h.want = on > 0.5 && !holds && (S.which & (i ? 1 : 2)) ? 1 : 0;
      h.k += (h.want - h.k) * Math.min(1, dt * (h.want ? 5 : 3.2));
      if (h.k > 0.003) {
        const beat = S.beat * S.beat;
        v3.set(side * (hw * (0.72 + 0.45 * (S.wide ?? 0)) + Math.sin(t * 2.1 + i) * 0.02), sy + (-0.27 + 0.11 * (S.lift ?? 0)) * tall / 1.7 + Math.sin(t * 2.7 + i * 1.3) * 0.02 - beat * 0.05, (0.27 + 0.05 * (S.lift ?? 0)) * tall / 1.7 + beat * 0.03);
        const k = smooth(0, 1, h.k);
        to.lerp(v3, k);
        // On its way up a hand goes round the front of you, not through you.
        to.z += Math.sin(k * Math.PI) * 0.05;
        palm = k * (0.9 + 0.5 * (S.wide ?? 0));
        open = k * 0.7;
        wrist = k * (-0.25 + 0.2 * Math.sin(t * 2.3 + i));
      }
      if (i && doff > 0) {
        const a = smooth(0, 0.45, this.hatUp);
        v3.copy(grip).addScaledVector(lift, 1);
        // The hand holds it by the brim, so the wrist is a bit further out.
        v3.x -= 0.075;
        v3.y -= 0.055;
        to.lerp(v3, a);
        to.z += Math.sin(a * Math.PI) * 0.16;
        pole.lerp(v3.set(-0.9, -0.55, 0.15), a);
        palm += a * 0.5;
        wrist -= a * 0.35;
      }
      if (waving === i) {
        const k = smooth(0, 1, this.wave);
        v3.set(side * (hw + 0.13 + Math.sin(t * 6.4) * 0.06), tall - 0.13, 0.22);
        to.lerp(v3, k);
        to.z += Math.sin(k * Math.PI) * 0.18;
        pole.lerp(v3.set(side * 0.8, -0.9, -0.1), k);
        open = Math.max(open, k);
        palm += k * -1.2;
        flap = k * Math.sin(t * 6.4 + 0.5) * 0.25;
      }
      // The collarbone goes up with the arm.
      const high = clamp((to.y - (sy - 0.25)) / 0.6, 0, 1);
      collar.quaternion.setFromEuler(e.set(0, 0, side * (high * 0.32 + breath * 0.006)));
      const from = v3.copy(sh.position).applyQuaternion(collar.quaternion).add(collar.position).applyMatrix4(spine).clone();
      arm.reach(from, to, pole);
      q1.copy(qs).multiply(collar.quaternion).invert();
      sh.quaternion.copy(q1).multiply(arm.q1);
      up.quaternion.identity();
      q1.copy(arm.q1).invert();
      el.quaternion.copy(q1).multiply(arm.q2);
      // Turning the palm is done by the whole of the forearm.
      const along = v4.subVectors(A['hand' + s], A['elbow' + s]).normalize();
      fore.quaternion.setFromAxisAngle(along, side * palm * 0.55);
      hand.quaternion.setFromAxisAngle(along, side * palm * 0.45);
      q2.setFromAxisAngle(X, wrist);
      hand.quaternion.multiply(q2);
      if (flap) hand.quaternion.multiply(q2.setFromAxisAngle(Z, flap));
      this.fingers(s, side, open, t);
    });

    // The face.
    const E = this.eye, lids = clamp(E.y * 0.55, 0, 0.5) + (this.head.lids ?? 0);
    const mood = this.head.mood ?? {}, still = 1 - on * 0.4;
    const all = { ...F, blinkL: clamp(E.shut + lids * (1 - E.shut), 0, 1), blinkR: clamp(E.shut + lids * (1 - E.shut), 0, 1) };
    for (const m of this.meshes) {
      const names = m.geometry.userData.shapes;
      if (names) for (let i = 0; i < names.length; i++) m.morphTargetInfluences[i] = (all[names[i]] ?? 0) + (mood[names[i]] ?? 0) * still;
    }
  }

  /** Straighten the fingers, or let them go back to how they hang. */
  fingers(s, side, open, t) {
    const A = this.at, B = this.bones, across = (this['across' + s] ??= A['little' + 'A' + s].clone().sub(A['indexA' + s]).normalize());
    ['index', 'middle', 'ring', 'little'].forEach((n, i) => {
      const k = -side * (open * (0.26 + i * 0.07) + Math.sin(t * 0.8 + i * 0.9) * 0.02);
      B[n + 'A' + s].quaternion.setFromAxisAngle(across, k * 0.7);
      B[n + 'B' + s].quaternion.setFromAxisAngle(across, k * 1.2);
    });
  }
}
