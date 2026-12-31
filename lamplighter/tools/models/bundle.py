"""Puts packs together into what the page loads: python bundle.py out-name pack.bin... writes out-name.bin, which is
enough to begin with, and out-name-fine.bin, the finest level and all of the hair, which can come later. To begin with
there is one hair in FEW, and that one broader, so nobody has to be bald while they wait, or on a phone."""
import gzip
import json
import struct
import sys

import numpy as np

from pack import planes

FEW, BROADER = 7, 2.7


def read(path):
    raw = gzip.open(path).read()
    size = struct.unpack('<I', raw[4:8])[0]
    return json.loads(raw[8:8 + size]), raw[8 + size:]


SIZES = dict(place=(3, 3), material=(1, 1), normal=(3, 3), colour=(4, 1), weight=(4, 1), uv=(2, 3), index=(1, 4))


def flat(block, rows, cols, wide):
    """Undoes `planes` in pack.py."""
    b = np.frombuffer(block, np.uint8).reshape(wide, cols, rows).astype(np.int64)
    if wide == 1:
        return (np.cumsum(b[0], axis=1) & 255).astype(np.uint8).T
    z = (b << (8 * np.arange(wide))[:, None, None]).sum(0)
    v = np.cumsum(np.where(z % 2, -(z + 1) // 2, z // 2), axis=1)
    return v.astype(np.int16).T


def thinned(h, body):
    """One hair in FEW: what to say about them, and their blocks."""
    n, out, blocks = h['strands'], dict(h), {}
    for key, cols, wide, kind in (('place', h['points'] * 3, 3, np.int16), ('look', 5, 1, np.uint8), ('weight', 4, 1, np.int8)):
        blocks[key] = planes(flat(body[h[key]:h[key] + n * cols * wide], n, cols, wide)[::FEW].astype(kind))
    out.update(strands=len(range(0, n, FEW)), widest=h['widest'] * BROADER)
    return out, blocks


def bundle(out, paths, split=True):
    first, fine = {}, {}
    data = {0: [], 1: []}
    at = {0: 0, 1: 0}

    def put(which, block):
        data[which].append(block)
        at[which] += len(block)
        return at[which] - len(block)
    for path in paths:
        head, body = read(path)
        for name, e in head.items():
            several = split and len(e['levels']) > 2
            levels = {0: [], 1: []}
            for i, l in enumerate(e['levels']):
                k = 1 if several and i == 0 else 0
                l = dict(l)
                for key, (cols, wide) in SIZES.items():
                    rows = l['triangles'] * 3 if key == 'index' else l['corners']
                    l[key] = put(k, body[l[key]:l[key] + rows * cols * wide])
                levels[k].append(l)
            rest = {k: v for k, v in e.items() if k not in ('levels', 'hair')}
            first[name] = dict(rest, levels=levels[0])
            hair = None
            if 'hair' in e:
                h = dict(e['hair'])
                k = 1 if several else 0
                for key, n in (('place', h['strands'] * h['points'] * 9), ('look', h['strands'] * 5), ('weight', h['strands'] * 4)):
                    h[key] = put(k, body[h[key]:h[key] + n])
                hair = h
            if several and hair:
                few, blocks = thinned(e['hair'], body)
                first[name]['hair'] = dict(few, **{key: put(0, b) for key, b in blocks.items()})
            if several:
                fine[name] = dict(mid=e['mid'], half=e['half'], levels=levels[1], **({'hair': hair} if hair else {}))
            elif hair:
                first[name]['hair'] = hair
    for k, (heads, tail) in enumerate(((first, ''), (fine, '-fine'))):
        if not heads:
            continue
        text = json.dumps(heads, separators=(',', ':')).encode()
        packed = gzip.compress(b'LMP1' + struct.pack('<I', len(text)) + text + b''.join(data[k]), 9, mtime=0)
        with open(f'{out}{tail}.bin', 'wb') as f:
            f.write(packed)
        print(f'{out}{tail}.bin: {len(packed) / 1024:.0f} KB, {len(heads)} models, {sum(l["triangles"] for e in heads.values() for l in e["levels"])} triangles')


if __name__ == '__main__':
    bundle(sys.argv[1], sys.argv[2:])
