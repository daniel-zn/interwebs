"""People, from the MakeHuman base mesh and its shape data (both CC0): put together, posed and smoothed.

The mesh faces +Z with its right hand at -X, in metres, feet at y = 0. MAKEHUMAN names a checkout of
https://github.com/makehumancommunity/makehuman (without it: a folder makehuman where you are).
"""
import json
import os
import numpy as np
from scipy.sparse import csr_matrix, coo_matrix

DATA = os.path.join(os.environ.get('MAKEHUMAN', 'makehuman'), 'makehuman', 'data')
_cache = {}


def _base():
    if 'base' in _cache:
        return _cache['base']
    v, faces, groups, group = [], [], {}, None
    with open(os.path.join(DATA, '3dobjs', 'base.obj')) as f:
        for line in f:
            w = line.split()
            if not w:
                continue
            if w[0] == 'v':
                v.append([float(x) for x in w[1:4]])
            elif w[0] == 'g':
                group = w[1]
            elif w[0] == 'f':
                groups.setdefault(group, []).append(len(faces))
                faces.append([int(x.split('/')[0]) - 1 for x in w[1:]])
    faces = np.array([(f + [f[-1]])[:4] if len(f) == 3 else f for f in faces])
    skel = json.load(open(os.path.join(DATA, 'rigs', 'default.mhskel')))
    weights = json.load(open(os.path.join(DATA, 'rigs', 'default_weights.mhw')))['weights']
    _cache['base'] = np.array(v), faces, {k: np.array(x) for k, x in groups.items()}, skel, weights
    return _cache['base']


def target(name, n=19158):
    """Offsets of one shape, as a dense array."""
    if name not in _cache:
        d = np.zeros((n, 3))
        with open(os.path.join(DATA, 'targets', name + '.target')) as f:
            for line in f:
                w = line.split()
                if len(w) == 4 and w[0][0] != '#':
                    d[int(w[0])] = [float(x) for x in w[1:]]
        _cache[name] = d
    return _cache[name]


def rot(axis, angle):
    a = np.asarray(axis, float)
    a = a / np.linalg.norm(a)
    c, s = np.cos(angle), np.sin(angle)
    k = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]])
    return np.eye(3) + s * k + (1 - c) * (k @ k)


def quat(m):
    """Unit quaternion (w, x, y, z) of a rotation matrix."""
    t = np.trace(m)
    if t > 0:
        s = np.sqrt(t + 1) * 2
        return np.array([s / 4, (m[2, 1] - m[1, 2]) / s, (m[0, 2] - m[2, 0]) / s, (m[1, 0] - m[0, 1]) / s])
    i = int(np.argmax(np.diag(m)))
    j, k = (i + 1) % 3, (i + 2) % 3
    s = np.sqrt(max(1e-12, m[i, i] - m[j, j] - m[k, k] + 1)) * 2
    q = np.zeros(4)
    q[0], q[1 + i], q[1 + j], q[1 + k] = (m[k, j] - m[j, k]) / s, s / 4, (m[j, i] + m[i, j]) / s, (m[k, i] + m[i, k]) / s
    return q


def qmul(a, b):
    w1, x1, y1, z1 = np.moveaxis(np.asarray(a), -1, 0)
    w2, x2, y2, z2 = np.moveaxis(np.asarray(b), -1, 0)
    return np.stack([w1 * w2 - x1 * x2 - y1 * y2 - z1 * z2, w1 * x2 + x1 * w2 + y1 * z2 - z1 * y2, w1 * y2 - x1 * z2 + y1 * w2 + z1 * x2, w1 * z2 + x1 * y2 - y1 * x2 + z1 * w2], -1)


class Human:
    """age 0 (twenty-five) .. 1 (ninety); muscle and weight -1 .. 1; race: (african, asian, caucasian)."""

    def __init__(self, male=1.0, age=0.5, muscle=0.0, weight=0.0, height=0.0, race=(0, 0, 1), ideal=0.0, details=None):
        base, self.faces, self.groups, self.skel, self.weights = _base()
        v = base.copy()
        three = lambda x, lo, hi: [(lo, max(0, -x)), ('average', 1 - abs(x)), (hi, max(0, x))]
        for sex, ks in (('male', male), ('female', 1 - male)):
            for old, ka in (('young', 1 - age), ('old', age)):
                k = ks * ka
                if k <= 0:
                    continue
                for r, kr in zip(('african', 'asian', 'caucasian'), race):
                    if kr:
                        v += target(f'macrodetails/{r}-{sex}-{old}') * k * kr
                for m, km in three(muscle, 'min', 'max'):
                    for w, kw in three(weight, 'min', 'max'):
                        q = k * km * kw
                        if q <= 0:
                            continue
                        who = f'{sex}-{old}-{m}muscle-{w}weight'
                        v += target(f'macrodetails/universal-{who}') * q
                        if height:
                            v += target(f'macrodetails/height/{who}-{"max" if height > 0 else "min"}height') * q * abs(height)
                        if ideal:
                            v += target(f'macrodetails/proportions/{who}-{"ideal" if ideal > 0 else "uncommon"}proportions') * q * abs(ideal)
        for name, k in (details or {}).items():
            v += target(name) * k
        self.v = v * 0.1
        self.v[:, 1] -= self.v[self.verts('body')][:, 1].min()
        self.rest = self.v.copy()
        self.joints = self._joints(self.v)

    def verts(self, *groups):
        return np.unique(np.concatenate([self.faces[self.groups[g]].ravel() for g in groups]))

    def _joints(self, v):
        return {k: v[i].mean(0) for k, i in self.skel['joints'].items()}

    def head(self, bone):
        return self.joints[self.skel['bones'][bone]['head']]

    def tail(self, bone):
        return self.joints[self.skel['bones'][bone]['tail']]

    def plane(self, bone):
        """The axis a finger bends about."""
        a, b, c = [self.joints[j] for j in self.skel['planes'][self.skel['bones'][bone]['rotation_plane']]]
        n = np.cross(b - a, c - b)
        return n / np.linalg.norm(n)

    def solve(self, pose):
        """pose: bone -> 3x3 rotation in the axes of the resting mesh. Returns bone -> 4x4."""
        out = {}

        def get(b):
            if b in out:
                return out[b]
            bone = self.skel['bones'][b]
            up = get(bone['parent']) if bone['parent'] else np.eye(4)
            h = self.head(b)
            m = np.eye(4)
            r = pose.get(b)
            if r is not None:
                m[:3, :3] = r
                m[:3, 3] = h - r @ h
            out[b] = up @ m
            return out[b]
        for b in self.skel['bones']:
            get(b)
        return out

    def bind(self):
        """Vertices by bones: a sparse matrix of weights that add up to one, and the names."""
        names = [b for b in self.weights if b in self.skel['bones']]
        r, c, d = [], [], []
        for j, b in enumerate(names):
            for i, w in self.weights[b]:
                r.append(i), c.append(j), d.append(w)
        m = coo_matrix((d, (r, c)), (len(self.v), len(names))).tocsr()
        s = np.asarray(m.sum(1)).ravel()
        root = names.index('root')
        loose = np.where(s < 1e-6)[0]
        m = m + coo_matrix((np.ones(len(loose)), (loose, np.full(len(loose), root))), m.shape).tocsr()
        s[loose] = 1
        return csr_matrix(m.multiply(1 / s[:, None])), names


def bend(points, weights, names, bones, normals=None):
    """Dual quaternion skinning, which keeps bent joints from collapsing."""
    q = np.array([quat(bones[b][:3, :3]) for b in names])
    ref = q[0]
    q *= np.where(q @ ref < 0, -1, 1)[:, None]
    t = np.array([[0, *bones[b][:3, 3]] for b in names])
    d = 0.5 * qmul(t, q)
    # Each point follows the side its heaviest bone is on.
    w = weights.tocsr()
    lead = np.asarray(w.argmax(1)).ravel()
    coo = w.tocoo()
    sign = np.where((q[coo.col] * q[lead[coo.row]]).sum(1) < 0, -1, 1)
    w = csr_matrix((coo.data * sign, (coo.row, coo.col)), w.shape)
    Q, D = w @ q, w @ d
    n = np.linalg.norm(Q, axis=1, keepdims=True)
    Q, D = Q / n, D / n
    conj = Q * [1, -1, -1, -1]
    p = qmul(qmul(Q, np.hstack([np.zeros((len(points), 1)), points])), conj)[:, 1:] + 2 * qmul(D, conj)[:, 1:]
    if normals is None:
        return p
    return p, qmul(qmul(Q, np.hstack([np.zeros((len(points), 1)), normals])), conj)[:, 1:]


# ---------------------------------------------------------------- meshes
def compact(faces, n):
    """Drops unused vertices: new faces, and which old vertex each new one was."""
    used = np.unique(faces)
    where = np.full(n, -1)
    where[used] = np.arange(len(used))
    return where[faces], used


def subdivide(faces, n, crease=None):
    """One round of Catmull-Clark on quads (triangles repeat their last corner). Returns new faces and a matrix that
    makes the new vertices out of the old ones, whatever they carry."""
    tri = faces[:, 2] == faces[:, 3]
    size = np.where(tri, 3, 4)
    m = len(faces)
    corners = np.concatenate([[(i, k) for k in range(size[i])] for i in range(m)]) if tri.any() else np.stack([np.repeat(np.arange(m), 4), np.tile(np.arange(4), m)], 1)
    fi, k = corners[:, 0], corners[:, 1]
    a = faces[fi, k]
    b = faces[fi, (k + 1) % size[fi]]
    F = coo_matrix((1 / size[fi], (fi, a)), (m, n)).tocsr()
    lo, hi = np.minimum(a, b), np.maximum(a, b)
    keys, inv, count = np.unique(lo * n + hi, return_inverse=True, return_counts=True)
    e = len(keys)
    ea, eb = keys // n, keys % n
    mid = coo_matrix((np.full(2 * e, .5), (np.tile(np.arange(e), 2), np.r_[ea, eb])), (e, n)).tocsr()
    ef = coo_matrix((1 / count[inv], (inv, fi)), (e, m)).tocsr() @ F
    inner = (count == 2).astype(float)
    E = csr_matrix(mid.multiply((1 - inner / 2)[:, None]) + ef.multiply((inner / 2)[:, None]))
    # Old vertices.
    val = np.bincount(a, minlength=n).astype(float)
    val[val == 0] = 1
    Fv = coo_matrix((1 / val[a], (a, fi)), (n, m)).tocsr() @ F
    deg = np.bincount(np.r_[ea, eb], minlength=n).astype(float)
    deg[deg == 0] = 1
    Ev = coo_matrix((1 / deg[np.r_[ea, eb]], (np.r_[ea, eb], np.tile(np.arange(e), 2))), (n, e)).tocsr() @ mid
    I = coo_matrix((np.ones(n), (np.arange(n), np.arange(n))), (n, n)).tocsr()
    V = csr_matrix(Fv.multiply((1 / val)[:, None]) + Ev.multiply((2 / val)[:, None]) + I.multiply(((val - 3) / val)[:, None]))
    rim = count == 1
    onrim = np.zeros(n, bool)
    onrim[np.r_[ea[rim], eb[rim]]] = True
    if onrim.any():
        r = np.where(rim)[0]
        R = coo_matrix((np.full(4 * len(r), .125), (np.r_[ea[r], ea[r], eb[r], eb[r]], np.r_[ea[r], eb[r], ea[r], eb[r]])), (n, n)).tocsr() + I.multiply(.5)
        keep = csr_matrix(I.multiply(onrim[:, None].astype(float)))
        V = csr_matrix(I.multiply((~onrim)[:, None].astype(float))) @ V + keep @ R
    from scipy.sparse import vstack
    prev = np.zeros(len(fi), int)
    start = np.r_[0, np.cumsum(size)[:-1]]
    prev = start[fi] + (k - 1) % size[fi]
    out = np.stack([a, n + inv, n + e + fi, n + inv[prev]], 1)
    return out, vstack([V, E, F]).tocsr()


def triangles(faces):
    tri = faces[:, 2] == faces[:, 3]
    return np.concatenate([faces[:, [0, 1, 2]], faces[~tri][:, [0, 2, 3]]])


def normals(v, tris):
    n = np.cross(v[tris[:, 1]] - v[tris[:, 0]], v[tris[:, 2]] - v[tris[:, 0]])
    out = np.zeros_like(v)
    for k in range(3):
        np.add.at(out, tris[:, k], n)
    l = np.linalg.norm(out, axis=1, keepdims=True)
    return out / np.maximum(l, 1e-12)


def noise3(p, seed=0):
    """Smooth value noise in -1..1 at points."""
    i = np.floor(p).astype(np.int64)
    f = p - i
    f = f * f * f * (f * (f * 6 - 15) + 10)
    h = lambda x, y, z: (((x * 374761393 + y * 668265263 + z * 2147483647 + seed * 974711) ^ ((x * 374761393 + y * 668265263 + z * 2147483647 + seed * 974711) >> 13)) * 1274126177 & 0xffffff) / 0x7fffff - 1
    out = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                w = (f[:, 0] if a else 1 - f[:, 0]) * (f[:, 1] if b else 1 - f[:, 1]) * (f[:, 2] if c else 1 - f[:, 2])
                out = out + w * h(i[:, 0] + a, i[:, 1] + b, i[:, 2] + c)
    return out


def fbm(p, octaves=4, seed=0):
    out, amp = 0, .5
    for o in range(octaves):
        out = out + amp * noise3(p * 2 ** o, seed + o * 7)
        amp *= .5
    return out
