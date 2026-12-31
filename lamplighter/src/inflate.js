// Unpacks gzip by hand, for browsers that can't do it themselves (Safari before 16.4, Firefox before 113).
const LENGTH = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
const LENGTH_BITS = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const BACK = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
const ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];

/** A table that turns the next 15 bits into a symbol and how many bits it took: symbol * 16 + bits. */
function table(lengths) {
  const count = new Uint16Array(16), next = new Uint16Array(16), out = new Uint16Array(32768);
  for (const l of lengths) count[l]++;
  count[0] = 0;
  for (let l = 1, code = 0; l < 16; l++) next[l] = code = (code + count[l - 1]) << 1;
  lengths.forEach((l, symbol) => {
    if (!l) return;
    let code = next[l]++, turned = 0;
    for (let i = 0; i < l; i++, code >>= 1) turned = (turned << 1) | (code & 1);
    for (let i = turned; i < 32768; i += 1 << l) out[i] = symbol * 16 + l;
  });
  return out;
}

/** The bytes in a gzip file. Throws when there is something wrong with it. */
export function gunzipSlowly(src) {
  if (src[0] !== 0x1f || src[1] !== 0x8b || src[2] !== 8) throw new Error('That is not gzip.');
  if (src.length < 18) throw new Error('The file ends too soon.');
  const flags = src[3], end = src.length - 8, size = new DataView(src.buffer, src.byteOffset).getUint32(src.length - 4, true);
  let at = 10;
  if (flags & 4) at += 2 + src[at] + src[at + 1] * 256;
  for (const f of [8, 16]) if (flags & f) while (at < end && src[at++]);
  if (flags & 2) at += 2;
  if (at > end) throw new Error('The file ends too soon.');
  // The size is the file's last word, which means nothing in one that was cut short: room is made as it is needed.
  let out = new Uint8Array(Math.min(size, src.length * 8)), n = 0, hold = 0, held = 0;
  const room = (length) => {
    if (n + length > size) throw new Error('The file is damaged.');
    if (n + length <= out.length) return;
    const more = new Uint8Array(Math.min(size, Math.max(n + length, out.length * 2)));
    more.set(out);
    out = more;
  };
  const need = (bits) => {
    while (held < bits) {
      if (at > end + 4) throw new Error('The file ends too soon.');
      hold |= src[at++] << held;
      held += 8;
    }
  };
  const take = (bits) => {
    if (!bits) return 0;
    need(bits);
    const v = hold & ((1 << bits) - 1);
    hold >>>= bits;
    held -= bits;
    return v;
  };
  const symbol = (t) => {
    need(15);
    const e = t[hold & 32767], bits = e & 15;
    if (!bits) throw new Error('The file is damaged.');
    hold >>>= bits;
    held -= bits;
    return e >> 4;
  };
  let fixed = null;
  for (let last = 0; !last;) {
    last = take(1);
    const kind = take(2);
    if (kind === 0) {
      at -= held >> 3; // whole bytes that were read ahead go back
      hold = held = 0;
      const length = src[at] | (src[at + 1] << 8), check = src[at + 2] | (src[at + 3] << 8);
      at += 4;
      if (at + length > end) throw new Error('The file ends too soon.');
      if ((length ^ check) !== 0xffff) throw new Error('The file is damaged.');
      room(length);
      out.set(src.subarray(at, at + length), n);
      at += length;
      n += length;
      continue;
    }
    let codes, backs;
    if (kind === 1) {
      fixed ??= [table(Array.from({ length: 288 }, (_, i) => (i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8))), table(new Array(30).fill(5))];
      [codes, backs] = fixed;
    } else if (kind === 2) {
      const a = take(5) + 257, b = take(5) + 1, few = new Array(19).fill(0);
      for (let i = take(4) + 4, k = 0; k < i; k++) few[ORDER[k]] = take(3);
      const t = table(few), lengths = [];
      while (lengths.length < a + b) {
        const s = symbol(t);
        if (s < 16) lengths.push(s);
        else {
          const v = s === 16 ? lengths[lengths.length - 1] : 0;
          for (let i = s === 16 ? 3 + take(2) : s === 17 ? 3 + take(3) : 11 + take(7); i > 0; i--) lengths.push(v);
        }
      }
      codes = table(lengths.slice(0, a));
      backs = table(lengths.slice(a, a + b));
    } else throw new Error('The file is damaged.');
    for (;;) {
      const s = symbol(codes);
      if (s === 256) break;
      if (s < 256) {
        if (n === out.length) room(1);
        out[n++] = s;
        continue;
      }
      if (s > 285) throw new Error('The file is damaged.');
      const length = LENGTH[s - 257] + take(LENGTH_BITS[s - 257]), d = symbol(backs);
      if (d > 29) throw new Error('The file is damaged.');
      const back = BACK[d] + take(d < 2 ? 0 : (d >> 1) - 1);
      if (back > n) throw new Error('The file is damaged.');
      room(length);
      for (let i = 0; i < length; i++, n++) out[n] = out[n - back];
    }
  }
  if (n !== size) throw new Error('The file is damaged.');
  return out;
}
