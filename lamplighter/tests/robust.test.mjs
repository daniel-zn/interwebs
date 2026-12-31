// What keeps the game going where browsers and graphics cards differ.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { deflateRawSync, gunzipSync, gzipSync } from 'node:zlib';
import { compilePrograms } from '../src/gl.js';
import { gunzipSlowly } from '../src/inflate.js';
import { stubborn } from '../src/models.js';
import { SOURCES } from '../src/shaders.js';

// Guards the models loading in browsers that have no DecompressionStream.
test('gzip is unpacked right without the browser’s help', () => {
  const dir = new URL('../models/', import.meta.url);
  for (const f of readdirSync(dir).filter((f) => /\.bin$/.test(f) && !/-fine/.test(f))) {
    const packed = new Uint8Array(readFileSync(new URL(f, dir)));
    assert.ok(Buffer.from(gunzipSlowly(packed)).equals(gunzipSync(packed)), f);
  }
  // Stored, fixed and made-to-measure codes, and long repeats.
  const noise = Uint8Array.from({ length: 70000 }, (_, i) => (Math.imul(i + 1, 2654435761) >>> 13) & 255), text = Buffer.from('lantern '.repeat(9000));
  for (const [data, options] of [[noise, { level: 0 }], [noise, {}], [text, { strategy: 4 }], [text, { level: 9 }], [new Uint8Array(0), {}], [Buffer.from('x'), {}]]) {
    assert.ok(Buffer.from(gunzipSlowly(new Uint8Array(gzipSync(data, options)))).equals(Buffer.from(data)));
  }
});

// Guards against a cut-off or corrupt model hanging the loading screen.
test('a damaged file is noticed instead of going on for ever', () => {
  const good = new Uint8Array(gzipSync(Buffer.from('a bridge, and another bridge, and another'.repeat(50))));
  assert.throws(() => gunzipSlowly(good.subarray(0, 40)));
  assert.throws(() => gunzipSlowly(new Uint8Array(deflateRawSync(Buffer.from('no head')))));
  const bad = good.slice();
  bad.fill(0xff, 14, 40);
  assert.throws(() => gunzipSlowly(bad));
  // Wherever it is cut off, whatever is in its head: not one hangs, and none comes out as if it were whole.
  const noise = Buffer.from(Uint8Array.from({ length: 300 }, (_, i) => (Math.imul(i + 1, 2654435761) >>> 13) & 255));
  for (const whole of [good, new Uint8Array(gzipSync(noise, { level: 0 }))]) {
    for (const flags of [0, 2, 4, 8, 16, 31]) {
      for (let n = 0; n < whole.length; n++) {
        const cut = whole.slice(0, n);
        if (n > 3) cut[3] = flags;
        assert.throws(() => gunzipSlowly(cut), Error, `${n} bytes, flags ${flags}`);
      }
    }
  }
  // Symbols that mean nothing: a length of 286, and a stored block whose two sizes disagree.
  const packed = (...body) => Uint8Array.from([0x1f, 0x8b, 8, 0, 0, 0, 0, 0, 0, 0, ...body, 0, 0, 0, 0, 0, 4, 0, 0]);
  assert.throws(() => gunzipSlowly(packed(0x1b, 0x03, 0, 0, 0, 0)), /damaged/);
  assert.throws(() => gunzipSlowly(packed(0x01, 2, 0, 0, 0, 65, 66)), /damaged/);
});

// Guards a cut-off file, whose last bytes can claim any size, from taking gigabytes on a phone before it is noticed.
test('room is made for what is unpacked, not for what a cut-off file claims', () => {
  const lying = new Uint8Array(gzipSync(Buffer.from('lantern '.repeat(900))));
  lying.fill(0xff, lying.length - 4);
  const Real = globalThis.Uint8Array;
  let most = 0;
  globalThis.Uint8Array = new Proxy(Real, { construct: (T, args) => { if (typeof args[0] === 'number') most = Math.max(most, args[0]); return new T(...args); } });
  try {
    assert.throws(() => gunzipSlowly(lying), /damaged/);
  } finally {
    globalThis.Uint8Array = Real;
  }
  assert.ok(most < 1e5, `${most} bytes`);
});

// Guards the page from waiting for ever on shaders that a lost graphics context was compiling.
test('shaders that a lost context was building are given up', async () => {
  const gl = new Proxy({}, { get: (_, k) => (k === 'isProgram' ? () => false : k === 'getProgramParameter' ? () => null : k === 'getExtension' ? () => ({}) : () => ({})) });
  await assert.rejects(compilePrograms(gl, { bay: ['', ''] }).finish(), /let go/);
});

// Guards a brief network failure being retried, and a lasting one being reported.
test('what goes wrong is tried again, but not for ever', async () => {
  let n = 0;
  assert.equal(await stubborn(async (i) => { if (n++ < 2) throw new Error('no'); return i; }, [1, 1, 1]), 2);
  n = 0;
  await assert.rejects(stubborn(async () => { n++; throw new Error('never'); }, [1, 1]));
  assert.equal(n, 3);
});

// Guards against shader maths that is undefined, and so black or NaN on some graphics cards.
test('no shader leaves it to the graphics card what a number is', () => {
  for (const [name, [vs, fs]] of Object.entries(SOURCES)) {
    const code = `${vs}\n${fs}`.replace(/\/\/.*$/gm, '');
    assert.doesNotMatch(code, /\bsmoothstep\(/, `${name}: smoothstep() is undefined with its edges turned round; use ramp()`);
    assert.doesNotMatch(code, /pow\((?!ramp|clamp|abs|max)[^,;]*,\s*2\.\)/, `${name}: pow() of something negative is undefined; use sq()`);
  }
  // Whatever a scene shader works out goes through sound() last.
  for (const name of ['bay', 'fur', 'grass', 'flower', 'mesh', 'beam', 'sky', 'dust', 'glow', 'mist', 'water']) {
    assert.match(SOURCES[name][1], /paint\(\);\s*oC = sound\(oC\);\s*}\s*$/, name);
  }
});
