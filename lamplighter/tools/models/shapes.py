"""Shapes that things are put together from: turned, bent, planed and stretched. All face outwards and know where they
are on their own grain (u across it, v along it, in metres)."""
import numpy as np
from cloth import tube
from human import fbm, noise3, normals, rot, triangles
from pack import Mesh, join, smooth, weld

IRON, GLASS, CLOTH, LINEN, WOOD, CANVAS, HIDE, CATEYE, MIRROR, BEYOND, RED, FEATHER, STONE, SCALE, LIGHT, BONE = 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11, 13, 14, 15, 16, 17
SKIN, WOOL, HORN, THREAD, HAIR, FUR, EYE, SILK, LEATHER, WET, BRASS, VANE = 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 30
TIN = (.042, .040, .041)
OAK = (.115, .066, .042)
DARK = (.070, .038, .026)
BRASSY = (.36, .24, .10)


def lathe(profile, seg=32, m=IRON, c=TIN, at=(0, 0, 0), crease=35, squash=1.0, uvs=False):
    """Turns a profile of (radius, height), listed from the top down on the outside, about Y. Sharp corners stay sharp."""
    p = np.asarray(profile, float)
    keep = np.r_[True, np.linalg.norm(np.diff(p, axis=0), axis=1) > 1e-7]
    p = p[keep]
    d = np.diff(p, axis=0)
    d /= np.linalg.norm(d, axis=1, keepdims=True)
    # Split where it turns sharply.
    out, start = [], 0
    for i in range(1, len(p)):
        end = i == len(p) - 1
        if end or np.degrees(np.arccos(np.clip(d[i - 1] @ d[i], -1, 1))) > crease:
            out.append(p[start:i + 1])
            start = i
    a = np.arange(seg + 1) / seg * 2 * np.pi
    parts = []
    along = 0
    for q in out:
        t = np.gradient(q, axis=0) if len(q) > 1 else np.zeros_like(q)
        t /= np.maximum(np.linalg.norm(t, axis=1, keepdims=True), 1e-12)
        n2 = np.stack([-t[:, 1], t[:, 0]], 1)  # outwards when going down
        s = along + np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]
        along = s[-1]
        v = np.stack([np.outer(q[:, 0], np.sin(a)), np.repeat(q[:, 1:2], seg + 1, 1), np.outer(q[:, 0], np.cos(a)) * squash], -1)
        n = np.stack([np.outer(n2[:, 0], np.sin(a)), np.repeat(n2[:, 1:2], seg + 1, 1), np.outer(n2[:, 0], np.cos(a)) / squash], -1)
        n /= np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-9)
        _, f = tube(v, close=False)
        uv = np.stack([np.outer(np.full(len(q), max(q[:, 0].max(), 1e-3)), a), np.repeat(s[:, None], seg + 1, 1)], -1)
        t3 = triangles(f)[:, ::-1]
        v3 = v.reshape(-1, 3)
        area = np.linalg.norm(np.cross(v3[t3[:, 1]] - v3[t3[:, 0]], v3[t3[:, 2]] - v3[t3[:, 0]]), axis=1)
        parts.append(Mesh(v3 + np.asarray(at, float), t3[area > 1e-12], m, n.reshape(-1, 3), c, uv=uv.reshape(-1, 2) if uvs else None))
    return join(*parts)


def ball(r, at=(0, 0, 0), m=IRON, c=TIN, seg=16, tall=1.0):
    t = np.linspace(0, np.pi, seg // 2 + 1)
    return lathe(np.stack([np.sin(t) * r, np.cos(t) * r * tall], 1), seg, m, c, at, crease=90)


def spline(points, n):
    """A smooth line through points, evenly walked."""
    from scipy.interpolate import CubicSpline
    p = np.asarray(points, float)
    if len(p) == 2:
        return p[0] + np.linspace(0, 1, n)[:, None] * (p[1] - p[0])
    t = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1) ** .5)]
    c = CubicSpline(t, p)
    fine = c(np.linspace(0, t[-1], n * 8))
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(fine, axis=0), axis=1))]
    return np.stack([np.interp(np.linspace(0, s[-1], n), s, fine[:, k]) for k in range(3)], 1)


def rod(points, r, sides=8, m=IRON, c=TIN, ends=True, flat=1.0, n=None):
    """Something long and round, bent through points. r may be one radius, or a function of 0..1 along it."""
    p = np.asarray(points, float) if n is None else spline(points, n)
    k = len(p)
    q = np.linspace(0, 1, k)
    rad = np.array([r(t) for t in q]) if callable(r) else np.full(k, float(r))
    t = np.gradient(p, axis=0)
    t /= np.linalg.norm(t, axis=1, keepdims=True)
    nrm = np.cross(t[0], [0, 1, 0] if abs(t[0][1]) < .9 else [1, 0, 0])
    a = np.arange(sides + 1) / sides * 2 * np.pi
    rings, ns = [], []
    for i in range(k):
        nrm = nrm - t[i] * (nrm @ t[i])
        nrm /= np.linalg.norm(nrm)
        b = np.cross(t[i], nrm)
        w = np.outer(np.cos(a), nrm) * flat + np.outer(np.sin(a), b)
        rings.append(p[i] + rad[i] * w)
        ns.append(np.outer(np.cos(a), nrm) / flat + np.outer(np.sin(a), b))
    v, f = tube(np.stack(rings), close=False)
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    uv = np.stack([np.tile(a * rad.max(), k), np.repeat(s, sides + 1)], 1)
    n_ = np.concatenate(ns)
    out = [Mesh(v, triangles(f), m, n_ / np.linalg.norm(n_, axis=1, keepdims=True), c, uv=uv)]
    if ends:
        for i, way in ((0, -1), (k - 1, 1)):
            if rad[i] > 1e-5:
                ring = rings[i][:-1]
                cap = np.vstack([ring, p[i]])
                j = np.arange(sides)
                tri = np.stack([j, (j + 1) % sides, np.full(sides, sides)], 1)
                out.append(Mesh(cap, tri if way > 0 else tri[:, ::-1], m, np.tile(t[i] * way, (sides + 1, 1)), c, uv=np.zeros((sides + 1, 2))))
    return join(*out)


def plank(at, size, m=WOOD, c=OAK, grain=None, bevel=.003, turn=None, seed=0, warp=0.0):
    """A squared piece of wood, its edges taken off. The grain runs along its longest side, or the one named."""
    s = np.asarray(size, float)
    g = int(np.argmax(s)) if grain is None else 'xyz'.index(grain)
    b = min(bevel, s.min() * .3)
    h = s / 2
    vs, ns, fs, uvs = [], [], [], []
    at_ = 0
    # Six faces, twelve edges and eight corners, all flat-shaded towards their own way but sharing soft normals.
    for ax in range(3):
        for sg in (-1, 1):
            u, w = [k for k in range(3) if k != ax]
            q = []
            for su, sw in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                p = np.zeros(3)
                p[ax], p[u], p[w] = sg * h[ax], su * (h[u] - b), sw * (h[w] - b)
                q.append(p)
            n = np.zeros(3)
            n[ax] = sg
            vs += q
            ns += [n] * 4
            uvs += [(x[u if w == g else w] + x[ax] * .37 if g != ax else x[u] * .2 + 7, x[g] if g != ax else x[w] * .1) for x in q]
            o = [0, 1, 2, 0, 2, 3]
            tri = np.array(o).reshape(2, 3)
            if np.cross(q[1] - q[0], q[2] - q[0])[ax] * sg < 0:
                tri = tri[:, ::-1]
            fs.append(tri + at_)
            at_ += 4
    for ax in range(3):
        u, w = [k for k in range(3) if k != ax]
        for su in (-1, 1):
            for sw in (-1, 1):
                a1, a2, b1, b2 = np.zeros((4, 3))
                for p, e in ((a1, -1), (a2, 1)):
                    p[ax], p[u], p[w] = e * (h[ax] - b), su * h[u], sw * (h[w] - b)
                for p, e in ((b1, -1), (b2, 1)):
                    p[ax], p[u], p[w] = e * (h[ax] - b), su * (h[u] - b), sw * h[w]
                n1, n2 = np.zeros(3), np.zeros(3)
                n1[u], n2[w] = su, sw
                q = [a1, a2, b2, b1]
                vs += q
                ns += [n1, n1, n2, n2]
                uvs += [(x[u] * .5 + x[w] * .5, x[ax]) for x in q]
                tri = np.array([[0, 1, 2], [0, 2, 3]])
                if np.cross(q[1] - q[0], q[2] - q[0]) @ (n1 + n2) < 0:
                    tri = tri[:, ::-1]
                fs.append(tri + at_)
                at_ += 4
    for sx in (-1, 1):
        for sy in (-1, 1):
            for sz in (-1, 1):
                sg = np.array([sx, sy, sz])
                q = [sg * (h - b * (1 - e)) for e in np.eye(3)]
                vs += q
                ns += [e * sg for e in np.eye(3)]
                uvs += [(0, 0)] * 3
                tri = np.array([[0, 1, 2]])
                if np.cross(q[1] - q[0], q[2] - q[0]) @ sg < 0:
                    tri = tri[:, ::-1]
                fs.append(tri + at_)
                at_ += 3
    v, n = np.array(vs), np.array(ns, float)
    if turn is not None:
        v, n = v @ np.asarray(turn).T, n @ np.asarray(turn).T
    rng = np.random.default_rng(int(abs(np.sum(np.asarray(at) * [127, 311, 73])) * 1000 + seed) % (1 << 31))
    tint = 1 + .18 * (rng.random() - .5)
    uv = np.array(uvs, float) + rng.random(2) * 1.5
    return Mesh(v + np.asarray(at, float), np.concatenate(fs), m, n, np.asarray(c) * tint, uv=uv)


def sheet(fn, nu, nv, m=LINEN, c=(.46, .425, .395), closed=False, uv=(1, 1), flip=False):
    """A surface from fn(u, v) -> places, u and v being arrays 0..1."""
    U, V = np.meshgrid(np.linspace(0, 1, nu + 1)[:nu + (0 if closed else 1)], np.linspace(0, 1, nv + 1))
    p = np.stack(np.broadcast_arrays(*fn(U, V)), -1).astype(float)
    v, f = tube(p, close=closed)
    t = triangles(f)
    if flip:
        t = t[:, ::-1]
    return Mesh(v, t, m, normals(v, t), c, uv=np.stack([U.ravel() * uv[0], V.ravel() * uv[1]], 1))


def mirrored(mesh, axis=0):
    out = mesh.copy()
    out.v[:, axis] *= -1
    out.n[:, axis] *= -1
    out.f = out.f[:, ::-1]
    return out


def around(mesh, n, at=(0, 0, 0), first=0.0):
    """Copies of a mesh, turned about Y."""
    return join(*[mesh.move(rot([0, 1, 0], first + k * 2 * np.pi / n), at) for k in range(n)])
