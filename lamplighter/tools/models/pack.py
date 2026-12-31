"""Meshes to files. A pack is gzip'd: 'LMP1', the length of a JSON header, the header, then the numbers.

Every corner has a place (metres, 16 bits a side), a material, a normal (or, for hair and fur, the way it runs), a
colour with how open the spot is to the sky (ambient occlusion), four weights that say how it moves, and a place on the
cloth or skin (u, v). See src/models.js, which reads this.
"""
import ctypes
import gzip
import json
import struct
import numpy as np
import meshoptimizer as mo
from meshoptimizer import simplifier
from trimesh import Trimesh
from trimesh.ray.ray_pyembree import RayMeshIntersector

# The Python package leaves this one's arguments undeclared.
_p = ctypes.c_void_p
simplifier.lib.meshopt_simplifyWithAttributes.argtypes = [_p, _p, ctypes.c_size_t, _p, ctypes.c_size_t, ctypes.c_size_t, _p, ctypes.c_size_t, _p, ctypes.c_size_t, _p, ctypes.c_size_t, ctypes.c_float, ctypes.c_uint, _p]
simplifier.lib.meshopt_simplifyWithAttributes.restype = ctypes.c_size_t

UV_RANGE = 4.0  # u and v reach from -4 to 4
HAIR_GRID = 16  # hairs are placed this many times as roughly as corners are


class Mesh:
    """Corners v, normals n, colours c (linear, 0..1), material m, openness a, weights r, coordinates uv; triangles f."""

    def __init__(self, v, f, m=0, n=None, c=None, a=None, r=None, uv=None):
        k = len(v)
        full = lambda x, w, d: np.broadcast_to(np.asarray(d if x is None else x, float), (k, w)).copy()
        self.v, self.f = np.asarray(v, float).reshape(-1, 3), np.asarray(f, np.int64).reshape(-1, 3)
        self.n = smooth(self.v, self.f) if n is None else np.asarray(n, float).copy()
        self.c, self.r, self.uv = full(c, 3, 0.5), full(r, 4, 0), full(uv, 2, 0)
        self.m = np.broadcast_to(np.asarray(m, float), (k,)).copy()
        self.a = np.broadcast_to(np.asarray(1 if a is None else a, float), (k,)).copy()

    def copy(self):
        return Mesh(self.v, self.f, self.m, self.n, self.c, self.a, self.r, self.uv)

    def take(self, faces):
        used, inv = np.unique(faces, return_inverse=True)
        return Mesh(self.v[used], inv.reshape(-1, 3), self.m[used], self.n[used], self.c[used], self.a[used], self.r[used], self.uv[used])

    def move(self, matrix=None, by=(0, 0, 0), scale=1.0):
        out = self.copy()
        if matrix is not None:
            out.v, out.n = out.v @ np.asarray(matrix).T, out.n @ np.asarray(matrix).T
        out.v = out.v * scale + np.asarray(by, float)
        return out


def join(*meshes):
    meshes = [m for m in meshes if m is not None and len(m.v)]
    at, f = 0, []
    for m in meshes:
        f.append(m.f + at)
        at += len(m.v)
    cat = lambda k: np.concatenate([getattr(m, k) for m in meshes])
    return Mesh(cat('v'), np.concatenate(f), cat('m'), cat('n'), cat('c'), cat('a'), cat('r'), cat('uv'))


def smooth(v, f):
    n = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    out = np.zeros_like(v)
    for k in range(3):
        np.add.at(out, f[:, k], n)
    return out / np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-12)


def weld(v, f, tol=1e-6):
    """Joins corners that are in the same place."""
    key = np.round(v / tol).astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    f = inv.ravel()[f]
    f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
    return v[first], f


def sphere(n, seed=1):
    """Directions spread evenly over a half sphere about +Z, more of them near the middle (cosine)."""
    k = np.arange(n) + .5
    r, a = np.sqrt(k / n), np.pi * (1 + 5 ** .5) * k + seed
    return np.stack([r * np.cos(a), r * np.sin(a), np.sqrt(1 - r * r)], 1)


def openness(points, normals, walls, rays=96, reach=0.3, lift=0.0015, power=1.0):
    """How much of what is above each point is open, 0..1, with nearer things counting for more."""
    v, f = walls
    hit = RayMeshIntersector(Trimesh(v, f, process=False))
    out = np.zeros(len(points))
    t = np.cross(normals, np.where(np.abs(normals[:, :1]) > .8, [[0, 1, 0]], [[1, 0, 0]]))
    t /= np.maximum(np.linalg.norm(t, axis=1, keepdims=True), 1e-9)
    b = np.cross(normals, t)
    rnd = np.random.default_rng(3).random(len(points)) * 6.283
    cs, sn = np.cos(rnd)[:, None], np.sin(rnd)[:, None]
    for d in sphere(rays):
        x, y = d[0] * cs - d[1] * sn, d[0] * sn + d[1] * cs
        way = t * x + b * y + normals * d[2]
        start = points + normals * lift + way * lift
        loc, ray, _ = hit.intersects_location(start, way, multiple_hits=False)
        block = np.zeros(len(points))
        block[ray] = np.clip(1 - np.linalg.norm(loc - start[ray], axis=1) / reach, 0, 1) ** .6
        out += 1 - block
    return (out / rays) ** power


def shade(mesh, *others, **k):
    """Fills in how open each corner is, given everything around it."""
    tris = [(mesh.v, mesh.f)] + [(o.v, o.f) for o in others]
    at, v, f = 0, [], []
    for a, b in tris:
        v.append(a), f.append(b + at)
        at += len(a)
    mesh.a = openness(mesh.v, mesh.n, (np.concatenate(v), np.concatenate(f)), **k)
    return mesh


def reduce(mesh, count, error=0.05, keep=None):
    """Fewer triangles, spending them where they show. count is a number of triangles."""
    if len(mesh.f) <= count:
        return mesh
    out = np.zeros(len(mesh.f) * 3, np.uint32)
    attrs = np.hstack([mesh.n * .5, mesh.c * .6, mesh.a[:, None] * .3]).astype(np.float32)
    w = np.ones(attrs.shape[1], np.float32) * .35
    n = mo.simplify_with_attributes(out, mesh.f.astype(np.uint32).ravel(), mesh.v.astype(np.float32), attrs, w, vertex_lock=keep, target_index_count=int(count * 3), target_error=error)
    return mesh.take(out[:n].reshape(-1, 3).astype(np.int64))


def coarse(mesh, count):
    """For far away: seams don't matter, nor do things as small as thread."""
    small = {21}
    m = mesh.take(mesh.f[~np.isin(mesh.m[mesh.f[:, 0]], list(small))])
    key = np.round(np.hstack([m.v / 4e-4, m.m[:, None]])).astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    f = inv.ravel()[m.f]
    f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
    n = np.zeros((len(first), 3))
    np.add.at(n, inv.ravel(), m.n)
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
    w = Mesh(m.v[first], f, m.m[first], n, m.c[first], m.a[first], m.r[first], m.uv[first])
    out = reduce(w, count, 1.0)
    if len(out.f) > count * 1.35:  # too many loose pieces to do it neatly
        idx = np.zeros(len(w.f) * 3, np.uint32)
        k = mo.simplify_sloppy(idx, w.f.astype(np.uint32).ravel(), w.v.astype(np.float32), target_index_count=int(count * 3), target_error=1.0)
        out = w.take(idx[:k].reshape(-1, 3).astype(np.int64))
        out.n = smooth(out.v, out.f) * .6 + out.n * .4
    return out


def order(mesh):
    """Puts triangles and corners in an order the graphics card likes, which also packs smaller."""
    idx = mesh.f.astype(np.uint32).ravel()
    out = np.zeros_like(idx)
    mo.optimize_vertex_cache(out, idx, len(idx), len(mesh.v))
    first = np.full(len(mesh.v), -1, np.int64)
    _, at = np.unique(out, return_index=True)
    used = out[np.sort(at)].astype(np.int64)
    first[used] = np.arange(len(used))
    m = Mesh(mesh.v[used], first[out.astype(np.int64)].reshape(-1, 3), mesh.m[used], mesh.n[used], mesh.c[used], mesh.a[used], mesh.r[used], mesh.uv[used])
    return m


def planes(a):
    """Integers as differences from the one before, low bytes first and then high ones: what gzip likes best. Shorts go round
    their ends, and the page takes them back round."""
    a = np.asarray(a)
    if a.dtype == np.uint32:
        a, wide = a.astype(np.int64), 4  # these don't go round
    else:
        wide = 3 if a.dtype == np.int16 else 2
    d = np.diff(a, axis=0, prepend=np.zeros((1,) + a.shape[1:], a.dtype)).astype(np.int64)
    if a.dtype in (np.int8, np.uint8):
        return (d & 255).astype(np.uint8).T.tobytes()
    z = ((d << 1) ^ (d >> 63)).astype(np.uint64)
    out = b''
    for k in range(wide):
        out += ((z >> np.uint64(8 * k)) & np.uint64(255)).astype(np.uint8).T.tobytes()
    return out


class Pack:
    def __init__(self):
        self.head, self.body = {}, []
        self.size = 0

    def put(self, data):
        at = self.size
        self.body.append(data)
        self.size += len(data)
        return at

    def add(self, name, levels, hair=None, fine=.0001, **notes):
        """levels: [mesh, ...] from fine to coarse. fine: how exactly places are kept, in metres. hair: (points (n, k, 3), width (n,), colour (n, 3), openness (n,), weights (n, 4), material)."""
        v = np.concatenate([m.v for m in levels])
        lo, hi = v.min(0), v.max(0)
        if hair:
            lo, hi = np.minimum(lo, hair[0].min((0, 1))), np.maximum(hi, hair[0].max((0, 1)))
        mid, half = (lo + hi) / 2, float((hi - lo).max() / 2 * 1.0001)
        grid = lambda p: np.round((p - mid) / half * 32767).astype(np.int16)
        out = []
        # No finer than can be seen: every number is kept as so many steps.
        steps = [max(1, int(fine / (half / 32767))), 4, 6]
        for m in levels:
            m = order(m)
            n = m.n / np.maximum(np.linalg.norm(m.n, axis=1, keepdims=True), 1e-9)
            small = lambda x, k=255: np.round(np.clip(x, 0, 1) * k).astype(np.uint8)
            out.append(dict(
                corners=len(m.v), triangles=len(m.f),
                steps=steps,
                place=self.put(planes(np.round(grid(m.v) / steps[0]).astype(np.int16))),
                material=self.put(planes(np.round(m.m).astype(np.uint8)[:, None])),
                normal=self.put(planes(np.round(n * 511 / steps[1]).astype(np.int16))),
                colour=self.put(planes(np.hstack([small(np.sqrt(np.clip(m.c, 0, 1))), small(m.a)[:, None]]))),
                weight=self.put(planes(np.round(np.clip(m.r, -1, 1) * 127).astype(np.int8))),
                uv=self.put(planes(np.round(np.clip(m.uv / UV_RANGE, -1, 1) * 32767 / steps[2]).astype(np.int16))),
                index=self.put(planes(m.f.astype(np.uint32).ravel()[:, None]))))
        entry = dict(mid=[round(float(x), 6) for x in mid], half=round(half, 7), levels=out, **notes)
        if hair:
            p, w, c, a, r, mat = hair
            # Neighbours next to each other; each hair as where it starts, which way it goes, and how that bends.
            key = np.zeros(len(p), np.int64)
            cell = np.round((p[:, 0] - p[:, 0].min(0)) / .006).astype(np.int64)
            for b in range(7):
                for k in range(3):
                    key |= ((cell[:, k] >> b) & 1) << (3 * b + k)
            o = np.argsort(key, kind='stable')
            p, w, c, a, r = p[o], w[o], c[o], a[o], r[o]
            g = np.round((p - mid) / half * 32767 / HAIR_GRID).astype(np.int64)
            d = np.diff(g, axis=1)
            bends = np.concatenate([g[:, :1], d[:, :1], np.diff(d, axis=1)], 1).astype(np.int16)
            entry['hair'] = dict(
                strands=len(p), points=p.shape[1], widest=float(w.max()), material=mat,
                place=self.put(planes(bends.reshape(len(p), -1))),
                look=self.put(planes(np.hstack([np.round(np.sqrt(np.clip(c, 0, 1)) * 255), np.round(np.clip(a, 0, 1) * 255)[:, None], np.round(w / w.max() * 255)[:, None]]).astype(np.uint8))),
                weight=self.put(planes(np.round(np.clip(r, -1, 1) * 127).astype(np.int8))))
        self.head[name] = entry
        return self

    def save(self, path):
        head = json.dumps(self.head, separators=(',', ':')).encode()
        raw = b'LMP1' + struct.pack('<I', len(head)) + head + b''.join(self.body)
        with open(path, 'wb') as f:
            f.write(gzip.compress(raw, 9, mtime=0))
        import os
        print(f'{path}: {os.path.getsize(path) / 1024:.0f} KB, unpacked {len(raw) / 1024:.0f} KB;', ', '.join(f"{k} {'/'.join(str(l['triangles']) for l in e['levels'])}" + (f" +{e['hair']['strands']} hairs" if 'hair' in e else '') for k, e in self.head.items()))
