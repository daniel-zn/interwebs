// Who everybody is. The game says where people are; this says which of them each one is, and takes them apart into the
// models they are drawn from: a body that stands, walks, carries, sits or rows, and a head that can turn to look at you.

/** Which of the six can be what. Every body is made for one person's build (tools/models/people.py). */
export const ROLES = { walker: ['carry', [0, 2, 4]], watcher: ['stand', [0, 1, 2, 3, 4, 5]], seated: ['seat', [1, 2, 3, 5]], rower: ['row', [2]] };
/** Where whoever carries a lantern holds it, from between their feet. */
export const GRIP = [-0.2, 1.276, 0.557];
/** How high each of them wears their hat. */
export const BRIM = [1.70, 1.58, 1.78, 1.50, 1.58, 1.72];
/** How far they sink into what they sit on. */
const SOFT = 0.035;
/** How much lower somebody is at this point of their stride: legs apart, a person is not so tall. */
export const dip = (phase) => 0.062 * (phase ? Math.sin(phase) ** 2 : 0);

export const bodyOf = (list, who = 0) => {
  const [kind, some] = ROLES[list];
  return kind + some[((who % some.length) + some.length) % some.length];
};

/** In: lists of [x, y, z, yaw, ash, phase, ghost, size, who, how much they look at you]. Out: the same objects, with
    bodies and heads instead of people. `models` says where each body carries its head, and how high it sits. */
export function cast(objects, models) {
  const out = { ...objects };
  for (const list of Object.keys(ROLES)) {
    delete out[list];
    for (const o of objects[list] ?? []) {
      const [x, y, z, yaw, ash, phase, ghost, size, who = 0, look = 1] = o, body = bodyOf(list, who), at = models[body]?.head;
      if (!at) continue;
      // Whoever sits is put where the seat is.
      const low = y - ((models[body].seat !== undefined ? models[body].seat + SOFT : 0) + dip(phase)) * size, c = Math.cos(yaw), s = Math.sin(yaw), [hx, hy, hz] = at.map((v) => v * size);
      (out[body] ??= []).push([x, low, z, yaw, ash, phase, ghost, size]);
      (out[`head${body.at(-1)}`] ??= []).push([x + c * hx + s * hz, low + hy, z - s * hx + c * hz, yaw, ash, look, ghost, size]);
    }
  }
  return out;
}
