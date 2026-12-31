"""Clay: shapes that melt into each other, and the skin of the result. Everything in millimetres while it is worked."""
import numpy as np
from scipy.ndimage import map_coordinates
from body import grid, nets, relax
from cloth import finer
from human import normals, rot, triangles
from pack import Mesh


def smin(a, b, k):
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def cone(a, b, ra, rb):
    a, b = np.asarray(a, float), np.asarray(b, float)

    def f(p):
        d = b - a
        t = np.clip(((p - a) @ d) / (d @ d), 0, 1)
        return np.linalg.norm(p - a - t[..., None] * d, axis=-1) - (ra + (rb - ra) * t)
    return f


def egg(c, r, turn=None):
    c, r = np.asarray(c, float), np.asarray(r, float)

    def f(p):
        q = p - c
        if turn is not None:
            q = q @ turn
        k0, k1 = np.linalg.norm(q / r, axis=-1), np.linalg.norm(q / r ** 2, axis=-1)
        return np.where(k1 > 1e-9, k0 * (k0 - 1) / np.maximum(k1, 1e-9), -r.min())
    return f


def both(make):
    """The same on both sides: make(sign) gives a shape for x > 0 when sign is 1."""
    one, two = make(1), make(-1)
    return lambda p: np.minimum(one(p), two(p))


class Clay:
    def __init__(self):
        self.steps = []

    def add(self, shape, k=8):
        self.steps.append(('add', shape, k))
        return self

    def cut(self, shape, k=3):
        self.steps.append(('cut', shape, k))
        return self

    def __call__(self, p):
        d = None
        for what, shape, k in self.steps:
            q = shape(p)
            if d is None:
                d = q
            elif what == 'add':
                d = smin(d, q, k)
            else:
                d = -smin(-d, q, k)
        return d

    def skin(self, lo, hi, step, smooth=2, fine=0):
        """Its surface, as quads: places and faces."""
        ax, P = grid(lo, hi, step)
        shape = P.shape[:3]
        F = np.concatenate([self(q) for q in np.array_split(P.reshape(-1, 3), 24)]).reshape(shape)
        v, f = nets(F, ax)
        v = relax(v, f, times=smooth, k=.5)
        # Back onto the surface after smoothing, but not into its sharpest corners.
        e = step * .5
        for _ in range(2):
            d = self(v)
            g = np.stack([self(v + e * i) - self(v - e * i) for i in np.eye(3)], 1) / (2 * e)
            v = v - g * (np.clip(d, -step, step) / np.maximum((g ** 2).sum(1), .25))[:, None] * .8
        return finer(v, f, fine) if fine else (v, f)


def mesh(v, f, m, c, scale=.001, **k):
    v = np.asarray(v) * scale
    t = triangles(f) if f.shape[1] == 4 else f
    return Mesh(v, t, m, normals(v, t), c, **k)
