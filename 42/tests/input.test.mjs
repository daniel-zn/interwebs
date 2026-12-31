// Hands off: what's held down has to be let go of, whatever happens to the thing you were holding.
import assert from 'node:assert/strict';
import test from 'node:test';
import { Input } from '../src/input.js';
import { serve } from '../tools/serve.mjs';

/** Just enough of a page to press things on. */
function page() {
  const here = new EventTarget();
  globalThis.addEventListener = here.addEventListener.bind(here);
  globalThis.document = new EventTarget();
  globalThis.matchMedia = () => ({ matches: true });
  const button = new EventTarget();
  return { here, button, input: new Input(new EventTarget(), { onAction() {}, button }) };
}

/** The button is hidden when some things open, so the release never reaches it. */
test('letting go counts even when the button’s gone', () => {
  const { here, button, input } = page();
  button.dispatchEvent(new Event('pointerdown'));
  assert.ok(input.holding);
  here.dispatchEvent(new Event('pointerup'));
  assert.ok(!input.holding);
});

/** Aiming with one finger and holding on with the other: lifting the first leaves the second where it is. */
test('another finger lifting doesn’t let go for you', () => {
  const { here, button, input } = page(), finger = (type, pointerId) => Object.assign(new Event(type), { pointerId });
  button.dispatchEvent(finger('pointerdown', 2));
  here.dispatchEvent(finger('pointerup', 1));
  assert.ok(input.holding);
  here.dispatchEvent(finger('pointerup', 2));
  assert.ok(!input.holding);
});

/** Pausing lets go of everything, the sun included. */
test('clearing lets go of the sun', () => {
  const { input } = page();
  input.hurrying = input.holding = true;
  input.clear();
  assert.ok(!input.hurrying && !input.holding);
});

/** The local server gives out the game, and nothing from the folders next to it. */
test('the little server stays indoors', async () => {
  const { server, url } = await serve();
  try {
    assert.equal((await fetch(url)).status, 200);
    assert.equal((await fetch(`${url}..%2f42-old%2fx`)).status, 404);
    assert.equal((await fetch(`${url}..%2fpackage.json`)).status, 404);
  } finally {
    server.close();
  }
});
