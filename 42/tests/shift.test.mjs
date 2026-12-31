// The job card, the certificate, and everything anybody says.
import assert from 'node:assert/strict';
import test from 'node:test';
import { EARLY, LATE, NOTES, SIGNS, SNAG_NOTES, STAFF, TALK, TANNOY } from '../src/script.js';
import { CURIOS, DYES, HEIGHTS, JOBS, MOONS, SHELLS, SHOTS, SNAGS, Shift, cleanName, settle, suggestName } from '../src/state.js';
import { PLACES } from '../src/layout.js';

/** Each job can be stamped only when its turn comes, and only once. */
test('jobs are stamped once each, in order', () => {
  const s = new Shift(7);
  assert.equal(s.now.id, 'clock');
  assert.equal(s.stamp('launch'), false, 'not early');
  for (const j of JOBS) {
    assert.ok(s.is(j.id) && !s.done(j.id));
    if (j.id === 'snags') {
      for (const id of SNAGS) assert.ok(s.clearSnag(id));
    } else assert.ok(s.stamp(j.id));
    assert.ok(s.done(j.id));
    assert.equal(s.stamp(j.id), false, `${j.id}: not twice`);
  }
  assert.equal(s.now, null);
});

/** A snag counts only during the snags job, only once, and only if it's a real one. */
test('snags only count when it’s time, and only once', () => {
  const s = new Shift(7);
  assert.equal(s.clearSnag('ladder'), false);
  s.job = JOBS.findIndex((j) => j.id === 'snags');
  assert.equal(s.clearSnag('ladder'), true);
  assert.equal(s.clearSnag('ladder'), false);
  assert.equal(s.clearSnag('sock'), false);
  assert.ok(s.is('snags'));
});

/** A world takes only its allowance of seed shells. */
test('six shells, and no more', () => {
  const s = new Shift(7);
  for (let i = 0; i < SHOTS; i++) assert.ok(s.sow([0, 1, 0], i % 3));
  assert.equal(s.sow([0, 1, 0], 0), false);
  assert.equal(s.world.sown.length, SHOTS);
});

/** Each curiosity counts once, and unknown ones don't count. */
test('a curiosity is noticed once', () => {
  const s = new Shift(7);
  assert.ok(CURIOS.every((c) => s.notice(c)));
  assert.ok(CURIOS.every((c) => !s.notice(c)));
  assert.equal(s.notice('nothing'), false);
  assert.equal(s.seen.size, CURIOS.length);
});

/** The certificate has words for every combination of heights, dye, moon and sea. */
test('the certificate describes any world at all', () => {
  const blank = Object.fromEntries(new Shift(7).describe());
  assert.equal(blank.Growing, 'Not a thing');
  assert.equal(blank.Moon, 'None');
  for (let h = 0; h < HEIGHTS.length; h++) for (let d = 0; d < DYES.length; d++) for (let m = 0; m < MOONS.length; m++) for (const sea of [0, 0.3, 0.6, 1]) {
    const s = new Shift(7);
    Object.assign(s.world, { heights: h, dye: d, moon: m, sea, cloud: sea, byhand: true });
    s.sow([0, 1, 0], d);
    for (const [k, v] of s.describe()) assert.ok(k && v && !/undefined|NaN/.test(v), `${k}: ${v}`);
  }
});

/** Suggested names are always valid, and typed ones lose markup and extra length but keep their accents. */
test('names: suggestions fit, and anything typed is made safe', () => {
  for (let i = 0; i < 500; i++) {
    const n = suggestName();
    assert.ok(n.length > 3 && n.length <= 24 && cleanName(n) === n, n);
  }
  assert.equal(cleanName('  <b>Mum’s   World</b>  '), 'bMum’s Worldb');
  assert.equal(cleanName('x'.repeat(80)).length, 24);
  assert.equal(cleanName('\n\t<>{}'), '');
  assert.equal(cleanName('Ærøskøbing 2'), 'Ærøskøbing 2');
});

/** Every line has a real speaker, fits the caption, uses curly quotes and is never repeated. */
test('everybody who speaks works here, and nobody goes on too long', () => {
  const lines = [];
  for (const [key, list] of Object.entries(TALK)) for (const x of list) (Array.isArray(x[0]) ? x : [x]).forEach((l) => lines.push([key, ...l]));
  for (const [key, who, text] of lines) {
    assert.ok(STAFF[who], `${key}: who’s ${who}?`);
    assert.ok(text.length > 1 && text.length < 125, `${key}: ${text.length} letters: ${text}`);
    assert.ok(!/["']/.test(text), `${key}: straight quotes in: ${text}`);
  }
  for (const [title, text] of [...Object.values(NOTES), ...Object.values(SNAG_NOTES)]) assert.ok(title && !/["']/.test(title + text), title);
  for (const t of [...TANNOY, EARLY, LATE]) assert.ok(t && !/["']/.test(t), t);
  const all = lines.map((l) => l[2]);
  assert.equal(new Set(all).size, all.length, 'no line is used twice');
});

/** Every place, curiosity, snag and choice has its words written. */
test('everything that needs words has some', () => {
  for (const p of PLACES) assert.ok(SIGNS[p.id], `a sign for ${p.id}`);
  for (const c of CURIOS) assert.ok(NOTES[c] || TALK[{ buns: 'siskin', accounts: 'dotterel' }[c]], `something to say about ${c}`);
  for (const s of SNAGS) assert.ok(SNAG_NOTES[s], s);
  for (const x of [...HEIGHTS, ...DYES, ...SHELLS, ...MOONS]) assert.ok(x.name && x.note, x.id);
});

/** What spreads over the rest of the world is something that was sown, whichever two shells were used. */
test('nothing grows that nobody planted', () => {
  for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) {
    const got = settle([a, a, a, a, b, b].map((shell) => ({ shell }))).map((q) => q.shell);
    assert.deepEqual(got, [a, b], `${a} and ${b}`);
  }
});
