// The car's way over the top: clear of the pointiest mountains there are, and never through anything.
import assert from 'node:assert/strict';
import test from 'node:test';
import { HALL, LANDING, PULPIT, PY, R, RI, topHeight } from '../src/layout.js';
import { LINE } from '../src/ride.js';

test('the car clears the mountains, the roof and the deck', () => {
  const peaks = R + 22; // the highest the most argumentative ground gets
  let was = null;
  for (let i = 0; i <= 600; i++) {
    const p = LINE.getPointAt(i / 600), up = p.y - PY, r = Math.hypot(p.x, p.z);
    const over = r < 88 && up > 0;
    if (over) assert.ok(p.y > PY + topHeight(p.x, p.z) + 0.2, `into the pole at ${i}`);
    else assert.ok(Math.hypot(r, up) > peaks + 2, `into a mountain at ${i}: ${(Math.hypot(r, up) - peaks).toFixed(1)}`);
    assert.ok(p.y < HALL.roof - 60, `into the roof at ${i}`);
    assert.ok(r < RI - 1.9, `into the rail at ${i}`);
    if (p.y > 8) assert.ok(r < RI || r > RI - PULPIT.d);
    if (was) assert.ok(p.distanceTo(was) < 2.5, `a jump at ${i}`);
    was = p.clone();
  }
  assert.ok(Math.hypot(was.x - LANDING.x, was.z - LANDING.z) < 0.1, 'and it lands where it says');
});
