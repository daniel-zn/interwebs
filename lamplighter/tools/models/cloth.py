"""Garments: helpers that lay cloth out, have it simulated, and turn the result into something with a thickness."""
import hashlib
import json
import os
import subprocess
import tempfile
import numpy as np
from human import subdivide, triangles, normals

HERE = os.path.dirname(os.path.abspath(__file__))
KEPT = os.path.join(tempfile.gettempdir(), 'lamplighter-cloth')  # simulations are slow, so each is done once


def drape(v, f, pin=None, v1=None, walls=None, wf=None, stiff=None, **settings):
    key = hashlib.sha1(json.dumps(settings, sort_keys=True).encode())
    with open(HERE + '/drape.py', 'rb') as f_:  # its defaults and its setup count too
        key.update(f_.read())
    for a in (v, f, pin, v1, walls, wf, stiff):
        key.update(b'-' if a is None else np.round(np.asarray(a, float), 7).tobytes())
    kept = os.path.join(KEPT, key.hexdigest()[:20] + '.npy')
    if os.path.exists(kept):
        return np.load(kept)
    with tempfile.TemporaryDirectory() as d:
        a = dict(v=v, f=f, pin=np.zeros(len(v)) if pin is None else pin, settings=json.dumps(settings))
        if v1 is not None:
            a['v1'] = v1
        if walls is not None:
            a['walls'], a['wf'] = np.asarray(walls), wf
        if stiff is not None:
            a['stiff'] = stiff
        np.savez(d + '/in.npz', **a)
        run = subprocess.run(['blender', '-b', '-P', HERE + '/drape.py', '--', d + '/in.npz', d + '/out.npz'], capture_output=True, text=True)
        if not os.path.exists(d + '/out.npz'):
            raise RuntimeError(run.stdout[-3000:] + run.stderr[-3000:])
        out = np.load(d + '/out.npz')['v'].astype(float)
    os.makedirs(KEPT, exist_ok=True)
    np.save(kept, out)
    return out


def tube(rings, close=True):
    """Quads between rings of corners (k, n, 3): corners, faces, and u, v (0..1 round, 0..1 along)."""
    k, n = rings.shape[:2]
    i = np.arange(n if close else n - 1)
    f = np.concatenate([np.stack([j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i], 1) for j in range(k - 1)])
    return rings.reshape(-1, 3), f


def finer(v, f, times=1, extra=None):
    for _ in range(times):
        f, S = subdivide(f, len(v))
        v = S @ v
        if extra is not None:
            extra = S @ extra
    return (v, f) if extra is None else (v, f, extra)


def rim(f):
    """The loose edges of a mesh of quads, as directed pairs."""
    size = np.where(f[:, 2] == f[:, 3], 3, 4)
    e = np.concatenate([np.stack([f[:, k], np.where(size > k + 1, f[:, (k + 1) % 4], f[:, 0])], 1)[size > k] for k in range(4)])
    n = e.max() + 1
    have = set((e[:, 0] * n + e[:, 1]).tolist())
    return np.array([p for p in e.tolist() if p[1] * n + p[0] not in have]).reshape(-1, 2)


def thick(v, f, depth, extra=None, inner=True):
    """Gives cloth a thickness: an inside, and rounded edges that join the two. Returns triangles, corners, and for
    each corner which one it came from."""
    t = triangles(f)
    n = normals(v, t)
    e = rim(f)
    count = len(v)
    if not inner:
        return v, t, np.arange(count)
    vs, src = [v, v - n * depth], [np.arange(count), np.arange(count)]
    tris = [t, t[:, ::-1] + count]
    if len(e):
        out = np.zeros_like(v)  # which way is out over the edge
        d = v[e[:, 1]] - v[e[:, 0]]
        o = np.cross(d, n[e[:, 0]])
        np.add.at(out, e[:, 0], o), np.add.at(out, e[:, 1], o)
        ids = np.unique(e)
        out = out[ids] / np.maximum(np.linalg.norm(out[ids], axis=1, keepdims=True), 1e-9)
        where = np.full(count, -1)
        where[ids] = np.arange(len(ids)) + 2 * count
        vs.append(v[ids] - n[ids] * depth * .5 + out * depth * .55)
        src.append(ids)
        a, b = e[:, 0], e[:, 1]
        m, p = where[a], where[b]
        tris += [np.stack([a, m, b], 1), np.stack([b, m, p], 1), np.stack([m, a + count, p], 1), np.stack([p, a + count, b + count], 1)]
    return np.concatenate(vs), np.concatenate(tris), np.concatenate(src)
