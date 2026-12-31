// What the locals build, without a screen: is there a wall wherever there ought to be one?
import assert from 'node:assert/strict';
import test from 'node:test';
import { house } from '../src/homes.js';
import { Kit } from '../src/kit.js';

/** How far out from the middle, on that side, the outermost thing is that a line along x at (y, z) goes through. */
function outermost(kit, y, z, side) {
  let far = -Infinity;
  for (const { pos, idx } of Object.values(kit.parts)) for (let i = 0; i < idx.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => pos.slice(idx[i + k] * 3, idx[i + k] * 3 + 3));
    const area = (b[1] - a[1]) * (c[2] - a[2]) - (c[1] - a[1]) * (b[2] - a[2]);
    const v = ((y - a[1]) * (c[2] - a[2]) - (c[1] - a[1]) * (z - a[2])) / area, w = ((b[1] - a[1]) * (z - a[2]) - (y - a[1]) * (b[2] - a[2])) / area;
    if (v >= 0 && w >= 0 && v + w <= 1) far = Math.max(far, side * (a[0] + v * (b[0] - a[0]) + w * (c[0] - a[0])));
  }
  return far;
}

/** The pitched-roof house has an end wall under both ends of its roof. */
test('a house with a pitched roof has walls right up to it, at both ends', () => {
  const kit = new Kit();
  house(kit, 1);
  for (const side of [-1, 1]) for (const y of [9.9, 10.5, 11]) {
    const x = outermost(kit, y, 0.313, side);
    assert.ok(Math.abs(x - 3.2) < 0.3, `${side < 0 ? 'left' : 'right'}, ${y} m up: ${x.toFixed(2)} m from the middle`);
  }
});
