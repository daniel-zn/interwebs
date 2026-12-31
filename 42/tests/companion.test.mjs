import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AFTER, ASIDES, ENTRIES, LATER, words } from '../src/entries.js';
import { DRAW } from '../src/drawings.js';
import { CURIOS, JOBS, Shift } from '../src/state.js';
import { STAFF } from '../src/script.js';

const game = (over = {}) => ({ shift: new Shift(7), launchT: -1, herds: {}, worlds: [], out: { on: false }, planet: { sea: 0 }, ...over });

/** Every book entry has a drawing, some text, and links only to other entries that exist. */
test('every entry leads somewhere, and has a picture', () => {
  for (const [id, e] of Object.entries(ENTRIES)) {
    assert.ok(DRAW[e.art], `${id}: a drawing called ${e.art}`);
    assert.ok(e.say.length && e.see.length, id);
    for (const k of e.see) assert.ok(ENTRIES[k] && k !== id, `${id}: see ${k}`);
  }
  for (const k of ASIDES) assert.ok(ENTRIES[k], k);
});

/** Every member of staff, curiosity and job has a book entry. */
test('there’s one for everybody, everything to look at, and every job', () => {
  for (const id of Object.keys(STAFF)) if (id !== 'tannoy') assert.ok(ENTRIES[id], id);
  for (const id of CURIOS) assert.ok(ENTRIES[id], id);
  for (const j of JOBS) if (j.id !== 'launch') assert.ok(ENTRIES[AFTER[j.id]], j.id);
});

/** Every entry reads properly at every stage of the shift, with no missing values, in four rows at most. */
test('it can say all of it at any point in the shift, and it fits on the glass', () => {
  for (let job = 0; job <= JOBS.length; job++) for (const out of [false, true]) {
    const g = game({ out: { on: out } });
    g.shift.job = job;
    if (job > 7 || out) {
      Object.assign(g.shift.world, { name: 'Upper Fennerford', beast: { size: 2, body: 1, legs: 3, neck: 2, head: 1, coat: 0, mark: 2 } });
      g.herds.recipe = g.shift.world.beast;
    }
    for (const id of Object.keys(ENTRIES)) {
      const { name, lines } = words(id, g);
      assert.ok(name && name.length < 34, `${id}: ${name}`);
      for (const l of lines) {
        assert.ok(l && !/undefined|NaN|["']|\[object/.test(l), `${id}: ${l}`);
        const rows = [''];
        for (const w of l.split(' ')) rows.at(-1).length + w.length > 50 ? rows.push(`${w} `) : (rows[rows.length - 1] += `${w} `);
        assert.ok(rows.length <= 4, `${id}: ${rows.length} rows: ${l}`);
      }
    }
  }
});

/** The works museum and the museum about you are two entries, and the birds can be got to. */
test('no two entries share a name, and each can be looked up', () => {
  assert.equal(ENTRIES.museum.name, 'The first one');
  assert.equal(ENTRIES.museum_you.name, 'The Museum of You');
  assert.ok(!LATER.museum && LATER.museum_you === 3, 'only the later one waits');
  for (const k of Object.keys(LATER)) assert.ok(ENTRIES[k], k);
  assert.ok(Object.values(ENTRIES).some((e) => e.see.includes('birds')), 'birds');
});
