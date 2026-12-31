"""What people put on, hold and grow: hats, spectacles, mugs, seedlings, aprons, whiskers. All made here, from sums."""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

rgb = lambda h: np.array([(h >> 16) & 255, (h >> 8) & 255, h & 255]) / 255
# The little squares of stuff in props.webp, four to a side.
STUFF = ['tweed', 'felt', 'knit', 'straw', 'canvas', 'leather', 'wood', 'paper', 'plain', 'brushed', 'ribbon', 'oil']


def rim(n, closed=True):
    return np.arange(n) / n * 2 * np.pi


class Solid:
    """A collection of surfaces: points with a colour, a stuff, and how metal and how shiny they are."""

    def __init__(self):
        self.v, self.u, self.t, self.c, self.m, self.n = [], [], [], [], [], 0

    def add(self, v, u, t, colour, stuff='plain', metal=0.0, gloss=0.3, glow=0.0):
        v = np.asarray(v, float)
        c = np.broadcast_to(rgb(colour) if isinstance(colour, int) else np.asarray(colour, float), (len(v), 3))
        self.v.append(v)
        self.u.append(np.asarray(u, float))
        self.t.append(np.asarray(t, int) + self.n)
        self.c.append(np.concatenate([c, np.full((len(v), 1), STUFF.index(stuff) / 255)], 1))
        self.m.append(np.broadcast_to([metal, gloss, glow], (len(v), 3)))
        self.n += len(v)
        return self

    def grid(self, P, colour, stuff='plain', rep=(1, 1), wrap=False, flip=False, **k):
        """A sheet of points, rows by columns. `wrap` joins the last column to the first."""
        P = np.asarray(P, float)
        if wrap:
            P = np.concatenate([P, P[:, :1]], 1)
        r, c = P.shape[:2]
        U, V = np.meshgrid(np.linspace(0, rep[0], c), np.linspace(0, rep[1], r))
        a = (np.arange(r - 1)[:, None] * c + np.arange(c - 1)).ravel()
        t = np.concatenate([np.stack([a, a + 1, a + c + 1], 1), np.stack([a, a + c + 1, a + c], 1)])
        q = P.reshape(-1, 3)
        ok = np.linalg.norm(np.cross(q[t[:, 1]] - q[t[:, 0]], q[t[:, 2]] - q[t[:, 0]]), axis=1) > 1e-10
        t = t[ok]
        return self.add(q, np.stack([U.ravel(), V.ravel()], 1), t[:, ::-1] if flip else t, colour, stuff, **k)

    def tube(self, path, r, colour, sides=8, closed=False, **k):
        """A pipe along a path; `r` can be one width or one for each point."""
        path = np.asarray(path, float)
        n = len(path)
        d = np.roll(path, -1, 0) - np.roll(path, 1, 0) if closed else np.gradient(path, axis=0)
        d /= np.linalg.norm(d, axis=1, keepdims=True)
        r = np.broadcast_to(r, n)
        side = np.cross(d[0], [0, 1, 0] if abs(d[0][1]) < 0.9 else [1, 0, 0])
        rows = []
        for i in range(n):
            side = side - d[i] * (side @ d[i])
            side /= np.linalg.norm(side)
            up = np.cross(d[i], side)
            a = rim(sides)
            rows.append(path[i] + r[i] * (np.cos(a)[:, None] * side + np.sin(a)[:, None] * up))
        if closed:
            rows.append(rows[0])
        return self.grid(rows, colour, wrap=True, flip=True, rep=(2, n / 4), **k)

    def lathe(self, prof, at, colour, sides=20, axis=None, **k):
        """Turned on a wheel: (radius, height) pairs."""
        a = rim(sides)
        A = np.eye(3) if axis is None else axis
        P = [[A @ [r * np.sin(x), y, r * np.cos(x)] + at for x in a] for r, y in prof]
        return self.grid(P, colour, wrap=True, rep=(3, 1), **k)

    def box(self, size, at, colour, axis=None, bevel=0.002, **k):
        A = np.eye(3) if axis is None else axis
        s = np.array(size) / 2
        for ax in range(3):
            for sg in (-1, 1):
                b, c = (ax + 1) % 3, (ax + 2) % 3
                q = np.zeros((2, 2, 3))
                for i in (0, 1):
                    for j in (0, 1):
                        q[i, j, ax], q[i, j, b], q[i, j, c] = sg * s[ax], (2 * j - 1) * s[b], (2 * i - 1) * s[c]
                self.grid(q @ A.T + at, colour, flip=sg < 0, **k)
        return self

    def done(self):
        return np.concatenate(self.v), np.concatenate(self.u), np.concatenate(self.t), np.concatenate(self.c), np.concatenate(self.m)


class Head:
    """The top of somebody's head, measured for a hat."""

    def __init__(self, v, brow, top, up=0.034, tilt=0.10, room=0.007):
        self.y = brow[1] + up
        self.tilt = tilt
        lo = v[:, 1] > self.y - 0.002
        s = v[lo & (v[:, 1] < self.y + 0.03)]
        self.c = np.array([(s[:, 0].min() + s[:, 0].max()) / 2, self.y, (s[:, 2].min() + s[:, 2].max()) / 2])
        self.r = np.array([(s[:, 0].max() - s[:, 0].min()) / 2 + room, (s[:, 2].max() - s[:, 2].min()) / 2 + room])
        self.h = top - self.y

    def shell(self, rows, n=48, wave=None):
        """Rings round the head: each (times as wide, and so much out, how high, how far forward)."""
        a = rim(n)
        P = []
        for row in rows:
            k, out, y, fz = (*row, 0, 0)[:4]
            d = np.stack([np.sin(a), np.cos(a)], 1)
            r = self.r * k
            x, z = d[:, 0] * r[0], d[:, 1] * r[1]
            nn = d / self.r
            nn /= np.linalg.norm(nn, axis=1, keepdims=True)
            o = out(a) if callable(out) else out
            h = y(a) if callable(y) else y
            x, z = x + nn[:, 0] * o, z + nn[:, 1] * o + fz
            P.append(np.stack([self.c[0] + x, self.c[1] + h - z * self.tilt * -1, self.c[2] + z], 1))
        return np.array(P)

    def inside(self, v, lift=0.0, k=0.965, slope=0.0):
        """Hair that has to fit under a hat is squashed to fit."""
        v = v.copy()
        d = v - self.c
        h = d[:, 1] - d[:, 2] * self.tilt
        on = h > lift
        e = np.sqrt((d[:, 0] / self.r[0]) ** 2 + (d[:, 2] / self.r[1]) ** 2)
        t = np.clip(h / (self.h + 0.012), 0, 1)
        lim = k * np.clip(1 - t ** 2.1, 0, 1) ** (1 / 2.1)
        ease = np.clip((h - lift) / 0.012, 0, 1)
        f = np.where(on & (e > lim), (lim / np.maximum(e, 1e-6)) * ease + (1 - ease), 1)
        v[:, 0] = self.c[0] + d[:, 0] * f
        v[:, 2] = self.c[2] + d[:, 2] * f
        top = self.c[1] + d[:, 2] * f * self.tilt + self.h + 0.002
        v[:, 1] = np.where(on, np.minimum(v[:, 1], top), v[:, 1])
        # Under the brim, too.
        out = (np.sqrt((d[:, 0] / self.r[0]) ** 2 + (d[:, 2] / self.r[1]) ** 2) - 1) * self.r.mean()
        most = -slope * out - 0.006
        under = slope and (out > -0.004) & (h > most) & (h < 0.035)
        v[:, 1] = np.where(under, self.c[1] + d[:, 2] * self.tilt + most, v[:, 1])
        return v


def dome(h, n=9, square=2.4, k0=1.0, y0=0.0):
    """Rings for the crown of a hat."""
    out = []
    for t in np.linspace(0, 1, n):
        a = t * np.pi / 2
        out.append((k0 * max(np.cos(a), 0) ** (2 / square), 0, y0 + (h - y0) * np.sin(a) ** (2 / square)))
    return out


def flat_cap(H, c=0x5b4a35):
    s = Solid()
    front = lambda a: (np.cos(a) + 1) / 2
    h = H.h + 0.006
    rows = [(1.0, -0.004, -0.004), (1.0, 0.004, 0.004), (1.0, lambda a: 0.012 + 0.006 * front(a), lambda a: 0.020 - 0.008 * front(a)),
            (1.0, lambda a: 0.018 + 0.016 * front(a), lambda a: 0.034 - 0.018 * front(a)),
            (1.0, lambda a: 0.013 + 0.018 * front(a), lambda a: 0.048 - 0.022 * front(a)),
            (0.90, lambda a: 0.010 + 0.012 * front(a), lambda a: h * 0.82 - 0.020 * front(a)),
            (0.72, lambda a: 0.004 + 0.006 * front(a), lambda a: h * 0.97 - 0.013 * front(a)),
            (0.45, 0, lambda a: h * 1.05 - 0.005 * front(a)), (0.2, 0, h * 1.07), (0.0, 0, h * 1.075)]
    P = H.shell(rows, 56)
    lump = 0.0016 * np.sin(np.arange(56) * 2 * np.pi / 56 * 8)
    P[2:7, :, 1] += lump
    s.grid(P, c, 'tweed', rep=(14, 7), wrap=True, gloss=0.05)
    # The button, and the peak.
    top = P[-1, 0]
    s.lathe([(0.0, 0.004), (0.006, 0.003), (0.008, 0)], top, c, 10, stuff='tweed', gloss=0.05)
    a = np.linspace(-1.12, 1.12, 29)
    e = np.clip(1 - (a / 1.12) ** 2, 0, 1) ** 0.6
    d = np.stack([np.sin(a), np.cos(a)], 1)
    nn = d / H.r
    nn /= np.linalg.norm(nn, axis=1, keepdims=True)
    up, lo = [], []
    for t in np.linspace(0, 1, 7):
        o = 0.006 + t * e * 0.050
        x, z = d[:, 0] * H.r[0] + nn[:, 0] * o * 0.7, d[:, 1] * H.r[1] + nn[:, 1] * o
        y = 0.008 - 0.022 * t ** 1.4 * e - 0.010 * np.abs(np.sin(a)) ** 2 * t
        up.append(np.stack([H.c[0] + x, H.c[1] + y + z * H.tilt, H.c[2] + z], 1))
        lo.append(up[-1] - [0, 0.0035, 0])
    s.grid(up, c, 'tweed', rep=(7, 1.6), gloss=0.05)
    s.grid(lo, np.array(rgb(c)) * 0.7, 'tweed', rep=(7, 1.6), flip=True, gloss=0.05)
    s.grid([up[-1], lo[-1]], c, 'tweed', rep=(7, 0.2), gloss=0.05)
    return s


def hard_hat(H, c=0xe9e2cf, band=0x9a3a26):
    s = Solid()
    h = H.h + 0.030
    n = 72
    rows = dome(h, 15, 2.25, 1.06, 0.004)
    P = H.shell(rows, n)
    a = rim(n)
    # Three ridges over the top, front to back.
    x = P[..., 0] - H.c[0]
    ridge = sum(np.exp(-((x - o) / 0.0065) ** 2) for o in (-0.032, 0, 0.032))
    lift = np.clip((P[..., 1] - H.c[1] - 0.05) / 0.05, 0, 1)
    out = P - (H.c + [0, 0.02, 0])
    out /= np.linalg.norm(out, axis=-1, keepdims=True)
    P = P + out * (ridge * lift * 0.0055)[..., None]
    s.grid(P, c, 'plain', wrap=True, gloss=0.75)
    front = lambda a: np.clip(np.cos(a), 0, 1) ** 1.6
    brim = H.shell([(1.06, 0, 0.004), (1.06, lambda a: 0.007 + 0.012 * front(a), 0.000), (1.06, lambda a: 0.012 + 0.036 * front(a), lambda a: -0.004 - 0.010 * front(a)),
                    (1.06, lambda a: 0.0115 + 0.036 * front(a), lambda a: -0.0075 - 0.010 * front(a)), (1.04, 0, -0.002), (1.0, -0.004, 0.02)], n)
    s.grid(brim, c, 'plain', wrap=True, flip=True, gloss=0.75)
    s.grid(H.shell([(1.0, -0.003, 0.012), (1.0, -0.003, -0.012)], n), 0x2a2622, 'leather', rep=(12, 0.6), wrap=True, flip=True, gloss=0.3)
    # A stripe, so that she can be seen from a crane.
    k = [r for r in dome(h, 60, 2.25, 1.066, 0.004) if 0.016 < r[2] < 0.040]
    s.grid(H.shell([(a_, 0.0006, y) for a_, _, y in k[::max(1, len(k) // 4)]], n), band, 'plain', wrap=True, gloss=0.7)
    return s


def sou_wester(H, c=0xdf9f1c):
    s = Solid()
    n = 60
    h = H.h + 0.012
    back = lambda a: (1 - np.cos(a)) / 2
    lean = lambda a: 0.040 + 0.055 * back(a) ** 1.3
    P = H.shell([(k, o + 0.003, y) for k, o, y in dome(h, 9, 2.1, 1.0, 0.0)], n)
    a = rim(n)
    seam = np.abs(((a / (2 * np.pi) * 6) % 1) - 0.5) < 0.045
    P[1:, seam, :] += (P[1:, seam, :] - H.c) * 0.012
    s.grid(P, c, 'oil', rep=(6, 3), wrap=True, gloss=0.62)
    rows = [(1.0, 0.003, 0.0)] + [(1.0, (lambda a, t=t: 0.003 + t * lean(a)), (lambda a, t=t: -t * (0.020 + 0.060 * back(a) ** 1.5) - 0.012 * t * np.sin(a) ** 2 + 0.003 * np.sin(a * 5 + 1) * t)) for t in np.linspace(0.15, 1, 6)]
    B = H.shell(rows, n)
    s.grid(B, c, 'oil', rep=(8, 1), wrap=True, flip=True, gloss=0.62)
    s.grid(B - [0, 0.0025, 0], np.array(rgb(c)) * 0.75, 'oil', rep=(8, 1), wrap=True, gloss=0.5)
    e = np.concatenate([B[-1], B[-1][:1]])
    s.tube(B[-1] - [0, 0.0012, 0], 0.0024, np.array(rgb(c)) * 0.85, 6, closed=True, stuff='oil', gloss=0.6)
    return s


def sun_hat(H, c=0xe2c07a, band=0xa3341f):
    s = Solid()
    n = 72
    h = H.h + 0.022
    P = H.shell([(k, 0.002, y) for k, _, y in dome(h, 10, 3.0, 1.0, 0.0)], n)
    s.grid(P, c, 'straw', rep=(16, 6), wrap=True, gloss=0.18)
    wave = lambda a, t: t * t * (0.012 * np.sin(a * 2 + 0.6) + 0.007 * np.sin(a * 3 + 2) - 0.012 * np.cos(a * 2)) - 0.020 * t ** 1.5
    rows = [(1.0, 0.002, 0.0)] + [(1.0, 0.002 + t * 0.098, (lambda a, t=t: wave(a, t))) for t in np.linspace(0.08, 1, 9)]
    B = H.shell(rows, n)
    s.grid(B, c, 'straw', rep=(26, 5), wrap=True, flip=True, gloss=0.18)
    s.grid(B - [0, 0.002, 0], np.array(rgb(c)) * 0.72, 'straw', rep=(26, 5), wrap=True, gloss=0.1)
    s.tube(B[-1] - [0, 0.001, 0], 0.0022, np.array(rgb(c)) * 0.9, 6, closed=True, stuff='straw', gloss=0.1)
    k = [r for r in dome(h, 60, 3.0, 1.0, 0.0) if r[2] < 0.028]
    s.grid(H.shell([(a_, 0.0045, y) for a_, _, y in (k[0], k[len(k) // 2], k[-1])], n), band, 'ribbon', rep=(12, 1), wrap=True, gloss=0.35)
    return s


def bucket_hat(H, c=0x8b8a5c, band=None):
    s = Solid()
    n = 60
    h = H.h + 0.012
    rows = [(1.0, 0.003, 0.0), (0.985, 0.003, h * 0.35), (0.95, 0.002, h * 0.7), (0.90, 0.001, h * 0.95), (0.87, 0, h * 1.02), (0.80, 0, h * 1.045), (0.5, 0, h * 1.06), (0.0, 0, h * 1.065)]
    P = H.shell(rows, n)
    a = rim(n)
    P[1:4, :, 0] += (0.0022 * np.sin(a * 4 + 1))[None]
    P[1:5, :, 1] -= (0.003 * (np.sin(a * 3) + 1) / 2)[None]
    s.grid(P, c, 'canvas', rep=(16, 6), wrap=True, gloss=0.05)
    wave = lambda a, t: -0.040 * t ** 1.15 + t * (0.005 * np.sin(a * 3 + 1.2) + 0.004 * np.sin(a * 5)) + 0.012 * t * np.clip(np.cos(a), 0, 1)
    B = H.shell([(1.0, 0.003, 0.0)] + [(1.0, 0.003 + t * 0.046, (lambda a, t=t: wave(a, t))) for t in np.linspace(0.1, 1, 9)], n)
    ring = np.arange(len(B))[:, None] % 2 * 0.0007
    s.grid(B + ring[..., None] * [0, 1, 0], c, 'canvas', rep=(18, 3), wrap=True, flip=True, gloss=0.05)
    s.grid(B - [0, 0.002, 0], np.array(rgb(c)) * 0.75, 'canvas', rep=(18, 3), wrap=True, gloss=0.05)
    s.tube(B[-1] - [0, 0.001, 0], 0.0018, np.array(rgb(c)) * 0.9, 6, closed=True, stuff='canvas', gloss=0.05)
    s.grid(H.shell([(1.0, 0.0045, 0.002), (0.995, 0.0045, 0.014)], n), band if band is not None else np.array(rgb(c)) * 0.6, 'canvas', rep=(18, 0.8), wrap=True, gloss=0.05)
    return s


def beanie(H, c=0x1f2750, trim=0x8a98cc):
    s = Solid()
    n = 96
    h = H.h + 0.022
    a = rim(n)
    rib = np.where(np.arange(n) % 2 == 0, 0.0011, -0.0007)
    rows = [(k, 0.006, y) for k, _, y in dome(h, 13, 2.0, 1.0, 0.0)]
    P = H.shell(rows, n)
    d = P - H.c
    P += d / np.linalg.norm(d, axis=-1, keepdims=True) * rib[None, :, None] * np.linspace(1, 0.2, len(rows))[:, None, None]
    slump = np.linspace(0, 1, len(rows))[:, None] ** 2
    P[..., 2] -= slump * 0.018
    s.grid(P, c, 'knit', rep=(12, 5), wrap=True, gloss=0.03)
    C = H.shell([(1.0, 0.004, -0.030), (1.0, 0.010, -0.031), (1.0, 0.0125, -0.022), (1.0, 0.0130, -0.004), (1.0, 0.0125, 0.012), (1.0, 0.008, 0.017)], n)
    d = C - H.c
    d[..., 1] = 0
    C += d / np.linalg.norm(d, axis=-1, keepdims=True) * rib[None, :, None] * 1.2
    s.grid(C, c, 'knit', rep=(12, 1.6), wrap=True, gloss=0.03)
    for y in (-0.010, 0.000):
        L = H.shell([(1.0, 0.0136, y), (1.0, 0.0142, y + 0.002), (1.0, 0.0136, y + 0.004)], n)
        s.grid(L, trim, 'knit', rep=(12, 0.3), wrap=True, gloss=0.03)
    return s


def visor(H, c=0x1f6a3e, band=0x20241f):
    s = Solid()
    n = 56
    s.grid(H.shell([(1.0, 0.001, -0.012), (1.0, 0.004, -0.010), (1.0, 0.004, 0.012), (1.0, 0.001, 0.014)], n), band, 'leather', rep=(12, 0.7), wrap=True, gloss=0.35)
    a = np.linspace(-1.28, 1.28, 33)
    e = np.clip(1 - (a / 1.28) ** 2, 0, 1) ** 0.55
    d = np.stack([np.sin(a), np.cos(a)], 1)
    nn = d / H.r
    nn /= np.linalg.norm(nn, axis=1, keepdims=True)
    up = []
    for t in np.linspace(0, 1, 7):
        o = 0.004 + t * e * 0.072
        x, z = d[:, 0] * H.r[0] + nn[:, 0] * o * 0.75, d[:, 1] * H.r[1] + nn[:, 1] * o
        y = -0.004 - 0.026 * t ** 1.2 * e - 0.012 * np.sin(a) ** 2 * t
        up.append(np.stack([H.c[0] + x, H.c[1] + y + z * H.tilt, H.c[2] + z], 1))
    up = np.array(up)
    s.grid(up, c, 'plain', gloss=0.95)
    s.grid(up - [0, 0.0016, 0], np.array(rgb(c)) * 1.1, 'plain', flip=True, gloss=0.95)
    s.tube(up[-1] - [0, 0.0008, 0], 0.0016, band, 6, stuff='leather', gloss=0.4)
    return s


HATS = {'cap': flat_cap, 'hard': hard_hat, 'sou': sou_wester, 'sun': sun_hat, 'bucket': bucket_hat, 'beanie': beanie, 'visor': visor}


def spectacles(eyes, nose, ear, c=0xb58a3a, metal=0.95, r=(0.0225, 0.0195), fat=0.0011, square=2.3, down=0.004, ahead=0.021):
    """`eyes` are the middles of the eyes, `ear` where an arm rests over the left one."""
    s = Solid()
    a = rim(40)
    shape = np.stack([np.sign(np.sin(a)) * np.abs(np.sin(a)) ** (2 / square) * r[0], np.sign(np.cos(a)) * np.abs(np.cos(a)) ** (2 / square) * r[1]], 1)
    z = max(eyes[0][2], eyes[1][2]) + ahead
    mid = (eyes[0] + eyes[1]) / 2
    ends = []
    for e, x in zip(eyes, (1, -1)):
        cx = e[0] + x * 0.0015
        off = shape[:, 0]
        P = np.stack([cx + off, e[1] - down + shape[:, 1], z - 0.10 * (cx + off - mid[0]) * x * 1.0 - np.maximum(0, (cx + off - cx) * x) * 0.12], 1)
        s.tube(P, fat, c, 8, closed=True, metal=metal, gloss=0.8)
        out = P[np.argmax(P[:, 0] * x)]
        hinge = np.array([out[0] + x * 0.004, out[1] + r[1] * 0.35, out[2] - 0.003])
        E = np.array([ear[0] if x > 0 else 2 * mid[0] - ear[0], ear[1], ear[2]])
        path = [out + [0, r[1] * 0.35, 0], hinge, hinge + (E - hinge) * [0.75, 0.3, 0.3], hinge + (E - hinge) * [1.0, 0.7, 0.75], E, E + [-x * 0.002, -0.016, -0.014], E + [-x * 0.004, -0.030, -0.018]]
        path = np.array(path)
        t = np.linspace(0, len(path) - 1, 22)
        path = np.stack([np.interp(t, np.arange(len(path)), path[:, k]) for k in range(3)], 1)
        s.tube(path, fat * 0.95, c, 6, metal=metal, gloss=0.8)
        ends.append(P[np.argmin(P[:, 0] * x)])
        pad = np.array([P[np.argmin(P[:, 0] * x)] + [0, -0.004, -0.001], P[np.argmin(P[:, 0] * x)] + [-x * 0.001, -0.006, -0.007]])
        s.tube(pad, [fat * 0.6, 0.0022], 0xd8c8b0, 6, gloss=0.7)
    b = [ends[0] + [0, 0.003, 0], (ends[0] + ends[1]) / 2 + [0, 0.0065, 0.0025], ends[1] + [0, 0.003, 0]]
    t = np.linspace(0, 2, 9)
    b = np.array(b)
    y = np.interp(t, [0, 1, 2], b[:, 1]) + 0.0012 * np.sin(t * np.pi / 2)
    s.tube(np.stack([np.interp(t, [0, 1, 2], b[:, 0]), y, np.interp(t, [0, 1, 2], b[:, 2])], 1), fat * 1.1, c, 6, metal=metal, gloss=0.8)
    return s


def clipboard(at, axis):
    """Held along the forearm: `axis` has across, out of the board and along it as columns."""
    s = Solid()
    w, l = 0.225, 0.315
    s.box((w, 0.004, l), at, 0x6b4526, axis, stuff='wood', gloss=0.45)
    for i, (dx, dz, c) in enumerate(((0.0035, -0.004, 0xe9e0c8), (0, 0, 0xf0e8d3))):
        g = np.array([[[x, 0.0031 + i * 0.0006 + 0.0025 * max(0, y) ** 6, z * l * 0.45 + dz + 0.008] for x in (-w * 0.455 + dx, 0, w * 0.455 + dx)] for y, z in ((-1, 1), (0, 0.4), (0.5, -0.3), (1, -1))])
        s.grid(g[::-1] @ axis.T + at, c, 'paper', rep=(1, 1), flip=True, gloss=0.1)
    s.box((0.105, 0.006, 0.020), at + axis @ [0, 0.006, -l * 0.44], 0xa8adb0, axis, stuff='brushed', metal=0.9, gloss=0.65)
    s.tube((np.array([[-0.045, 0.010, -l * 0.44], [0.045, 0.010, -l * 0.44]]) @ axis.T) + at, 0.0042, 0xb8bcc0, 8, metal=0.9, gloss=0.7)
    s.tube((np.array([[-0.03, 0.008, 0.115], [0.04, 0.0085, 0.06], [0.098, 0.009, 0.015]]) @ axis.T) + at, [0.0036, 0.0036, 0.0008], 0xb8862a, 7, gloss=0.6)
    return s


def umbrella(grip, foot, side):
    """Rolled up, from the hand to the floor."""
    s = Solid()
    d = grip - foot
    L = np.linalg.norm(d)
    y = d / L
    x = side - y * (side @ y)
    x /= np.linalg.norm(x)
    A = np.stack([x, y, np.cross(x, y)], 1)
    P = lambda q: np.asarray(q, float) @ A.T + foot
    s.tube(P([[0, 0, 0], [0, 0.05, 0], [0, L + 0.02, 0]]), 0.0045, 0x2a2a2e, 8, metal=0.6, gloss=0.6)
    s.tube(P([[0, 0.002, 0], [0, 0.045, 0]]), 0.0065, 0xb08a3c, 10, metal=0.95, gloss=0.75)
    # The cloth, wound round in folds.
    n, rows = 48, []
    a = rim(n)
    for t in np.linspace(0, 1, 16):
        r = 0.009 + 0.022 * np.sin(np.pi * min(1, t * 0.95 + 0.03)) ** 0.7 * (0.55 + 0.45 * t)
        r = r * (1 - 0.35 * np.exp(-((t - 0.60) / 0.035) ** 2))
        saw = ((a / (2 * np.pi) * 8 + t * 1.3) % 1)
        rr = r * (0.84 + 0.22 * saw)
        rows.append(np.stack([np.sin(a) * rr, np.full(n, 0.07 + t * (L - 0.24)), np.cos(a) * rr], 1))
    s.grid([P(q) for q in rows], 0x1b2433, 'canvas', rep=(10, 14), wrap=True, gloss=0.25)
    s.lathe([(0.0145, 0.07 + 0.60 * (L - 0.24) - 0.008), (0.0205, 0.07 + 0.60 * (L - 0.24) - 0.006), (0.0205, 0.07 + 0.60 * (L - 0.24) + 0.006), (0.0145, 0.07 + 0.60 * (L - 0.24) + 0.008)], foot, 0x141a26, 20, A, stuff='canvas', gloss=0.2)
    h = [[0, L - 0.16, 0], [0, L - 0.02, 0]] + [[0.030 - 0.030 * np.cos(t), L - 0.02 + 0.034 * np.sin(t), 0] for t in np.linspace(0.2, np.pi, 11)] + [[0.060, L - 0.045, 0]]
    s.tube(P(h), 0.0098, 0x6e4322, 12, stuff='wood', gloss=0.6)
    return s


def medal(at, axis):
    s = Solid()
    P = lambda q: np.asarray(q, float) @ axis.T + at
    s.grid(P([[[-0.016, 0.026, 0.001], [0.016, 0.026, 0.001]], [[-0.016, 0.0, 0.0025], [0.016, 0.0, 0.0025]], [[0, -0.014, 0.003], [0, -0.014, 0.003]]]), 0x8c1f1a, 'ribbon', rep=(1, 1.5), flip=True, gloss=0.3)
    s.grid(P([[[-0.004, 0.026, 0.0016], [0.004, 0.026, 0.0016]], [[-0.004, -0.008, 0.0032], [0.004, -0.008, 0.0032]]]), 0xd9b25a, 'ribbon', rep=(1, 1.5), flip=True, gloss=0.3)
    Z = np.stack([axis[:, 0], axis[:, 2], -axis[:, 1]], 1)
    s.lathe([(0.0, 0.0045), (0.009, 0.0042), (0.0105, 0.0052), (0.0165, 0.005), (0.018, 0.0035), (0.018, 0.0)], at + axis @ [0, -0.031, 0.001], 0xc9983a, 32, Z, metal=1.0, gloss=0.8)
    star = []
    for i in range(10):
        r = 0.0088 if i % 2 == 0 else 0.0040
        t = i / 10 * 2 * np.pi
        star.append([np.sin(t) * r, -0.031 + np.cos(t) * r, 0.0056])
    star = np.array(star)
    s.grid(P([np.tile([[0, -0.031, 0.0078]], (10, 1)), star]), 0xe2bb5c, wrap=True, flip=True, metal=1.0, gloss=0.85)
    s.box((0.036, 0.005, 0.0035), at + axis @ [0, 0.027, 0.002], 0xb98a35, axis, metal=1.0, gloss=0.7)
    return s


def earrings(lobes, c=0xc9983a, r=0.0085):
    s = Solid()
    for p in lobes:
        a = rim(20)
        s.tube(p + np.stack([np.cos(a) * r * 0.25, np.sin(a) * r - r, np.cos(a) * r], 1), 0.0011, c, 7, closed=True, metal=1.0, gloss=0.8)
    return s


def garter(ring, c=0x7a1f1c, wide=0.014):
    """A band round a sleeve: `ring` is points round the arm, and the way along it."""
    P, d = ring
    m = P.mean(0)
    out = P - m
    out /= np.linalg.norm(out, axis=1, keepdims=True)
    s = Solid()
    s.grid([P + out * o + d * w for o, w in ((0.000, -wide / 2 - 0.001), (0.004, -wide / 2), (0.005, 0), (0.004, wide / 2), (0.0, wide / 2 + 0.001))], c, 'ribbon', rep=(6, 1), wrap=True, gloss=0.3)
    return s

def mug(at, axis, c=0xe4e0d2, band=0x24365c):
    """Enamel, chipped, and tea. `axis` has right, up and towards you as columns."""
    s = Solid()
    k = dict(sides=28, axis=axis)
    s.lathe([(0.0, -0.043), (0.036, -0.043), (0.0385, -0.040), (0.0395, 0.036), (0.0405, 0.040)], at, c, gloss=0.72, **k)
    s.lathe([(0.0405, 0.040), (0.0415, 0.0425), (0.0400, 0.0435), (0.0385, 0.041)], at, band, gloss=0.75, **k)
    s.lathe([(0.0385, 0.041), (0.0375, 0.024)], at, c, gloss=0.6, **k)
    s.lathe([(0.0376, 0.026), (0.0, 0.026)], at, 0x3b1c0c, gloss=0.95, **k)
    a = np.linspace(-1.35, 1.35, 11)
    s.tube(np.stack([-(0.038 + np.cos(a) * 0.026), np.sin(a) * 0.027, 0 * a], 1) @ axis.T + at, 0.0042, band, 8, gloss=0.7)
    for y, t, r in ((-0.030, 0.6, 0.004), (0.031, 2.2, 0.003), (-0.034, 3.9, 0.0045), (0.010, 5.0, 0.0022)):  # where it's been dropped
        n = np.array([np.sin(t), 0, np.cos(t)])
        x = np.cross([0, 1, 0], n)
        e = rim(9)
        q = [n * 0.0399 + [0, y, 0] + r * (1 + 0.35 * np.sin(e * 3 + t))[:, None] * (np.cos(e)[:, None] * x + np.sin(e)[:, None] * np.array([0, 1, 0]))]
        s.grid(np.array([np.tile(n * 0.0401 + [0, y, 0], (9, 1)), q[0]]) @ axis.T + at, 0x1a1c22, wrap=True, flip=True, gloss=0.3)
    return s


def swatches(at, axis):
    """Tonight's dawn, on cards, held by the bottom corner."""
    s = Solid()
    cols = [0x27305e, 0x4d3f78, 0x8a4a78, 0xc65f5f, 0xe58a4a, 0xf0b557, 0xf6dc9a]
    for i, c in enumerate(cols):
        t = (i - 3) * 0.19
        R = np.array([[np.cos(t), np.sin(t), 0], [-np.sin(t), np.cos(t), 0], [0, 0, 1]])
        z = (i - 3) * 0.0016
        s.box((0.044, 0.150, 0.0011), at + axis @ (R @ [0, 0.060, z]), 0xece4d0, axis @ R, stuff='paper', gloss=0.1)
        for sg in (1, -1):
            g = [[[x, y, z + sg * 0.0008] for x in (-0.019, 0.019)] for y in (0.022, 0.131)]
            s.grid(np.array(g) @ R.T @ axis.T + at, c, flip=sg < 0, gloss=0.25)
    s.lathe([(0.0, 0.0085), (0.0042, 0.008), (0.0046, 0.0068), (0.0046, -0.0068), (0.0, -0.008)], at + axis @ [0, -0.006, 0], 0xb98a35, 12, np.stack([axis[:, 0], axis[:, 2], -axis[:, 1]], 1), metal=1.0, gloss=0.7)
    return s


def seedling(at, axis, seed=6):
    """Something in a pot. It isn't sure what yet."""
    s, r = Solid(), np.random.default_rng(seed)
    k = dict(sides=24, axis=axis)
    s.lathe([(0.0, -0.036), (0.0265, -0.036), (0.0355, 0.020), (0.0400, 0.020), (0.0415, 0.036), (0.0375, 0.037), (0.0355, 0.026)], at, 0x96593c, stuff='felt', gloss=0.12, **k)
    s.lathe([(0.036, 0.028), (0.018, 0.032), (0.0, 0.033)], at, 0x2a1a10, stuff='felt', gloss=0.05, **k)
    t = np.linspace(0, 1, 9)
    stem = np.stack([0.010 * np.sin(t * 2.6), 0.030 + t * 0.105, 0.006 * np.sin(t * 4)], 1)
    s.tube(stem @ axis.T + at, np.linspace(0.0026, 0.0014, 9), 0x6f9440, 7, gloss=0.3)
    for j, (h, a, ln) in enumerate(((0.34, 0.4, 0.040), (0.42, 3.4, 0.043), (0.66, 1.9, 0.036), (0.74, 5.0, 0.036), (0.98, 0.9, 0.026), (1.0, 3.7, 0.022))):
        p = np.array([np.interp(h, t, stem[:, i]) for i in range(3)])
        d = np.array([np.sin(a), 0, np.cos(a)])
        side = np.array([d[2], 0, -d[0]])
        rows = []
        for u in np.linspace(0, 1, 7):
            w = ln * 0.36 * np.sin(np.pi * u ** 0.75) ** 0.9
            q = p + d * ln * u + np.array([0, ln * (0.62 * u - 0.75 * u * u), 0])
            rows.append([q - side * w + [0, w * 0.35, 0], q, q + side * w + [0, w * 0.35, 0]])
        c = np.array(rgb(0x7fae4a)) * (0.85 + 0.25 * r.random())
        for flip in (False, True):
            s.grid((np.array(rows) - [0, 0.0004 * flip, 0]) @ axis.T + at, c * (0.8 if flip else 1), flip=flip, gloss=0.35)
    tag = np.array([[[x, y, 0.024 + y * 0.12] for x in (-0.013, 0.004)] for y in (0.026, 0.072)])
    for flip in (False, True):
        s.grid((tag - [0, 0, 0.0008 * flip]) @ axis.T + at, 0xe6dcc0, 'paper', flip=flip, gloss=0.1)
    return s


def lantern(at, axis):
    """Turned down low, so as not to wake them. Hangs from `at`."""
    s = Solid()
    P = lambda q: np.asarray(q, float) @ axis.T + at
    k = dict(sides=20, axis=axis)
    a = np.linspace(-1.62, 1.62, 17)
    s.tube(P(np.stack([np.sin(a) * 0.050, -0.052 + np.cos(a) * 0.052, 0 * a], 1)), 0.0021, 0x2c2a28, 7, metal=0.8, gloss=0.5)
    s.lathe([(0.0, -0.046), (0.013, -0.048), (0.015, -0.060), (0.026, -0.068), (0.046, -0.082), (0.049, -0.088), (0.046, -0.091), (0.0, -0.091)], at, 0x2f4a56, metal=0.25, gloss=0.55, **k)
    s.lathe([(0.036, -0.091), (0.0385, -0.120), (0.0385, -0.160), (0.036, -0.186)], at, 0xffca7a, gloss=0.9, glow=0.34, **k)
    s.lathe([(0.0, -0.182), (0.040, -0.186), (0.049, -0.191), (0.051, -0.206), (0.047, -0.214), (0.0, -0.214)], at, 0x2f4a56, metal=0.25, gloss=0.55, **k)
    for i in range(5):
        t = i / 5 * 2 * np.pi + 0.3
        s.tube(P([[np.sin(t) * 0.0425, y, np.cos(t) * 0.0425] for y in (-0.088, -0.138, -0.190)]), 0.0018, 0x2c2a28, 6, metal=0.8, gloss=0.5)
    return s


def ledger(at, axis, c=0x5d1c1a):
    """Everything there is, in two columns. `axis` has across, up and out of the front cover."""
    s = Solid()
    w, h, d = 0.205, 0.285, 0.034
    s.box((w - 0.010, h - 0.012, d - 0.008), at + axis @ [0.004, 0, 0], 0xe8dcc0, axis, stuff='ribbon', gloss=0.08)
    for z in (-1, 1):
        s.box((w, h, 0.0035), at + axis @ [0, 0, z * (d / 2 - 0.002)], c, axis, stuff='leather', gloss=0.4)
        for x in (-1, 1):
            for y in (-1, 1):
                s.box((0.030, 0.030, 0.0042), at + axis @ [x * (w / 2 - 0.0148), y * (h / 2 - 0.0148), z * (d / 2 - 0.002)], 0xb08a3c, axis, metal=0.9, gloss=0.6)
    a = np.linspace(-np.pi / 2, np.pi / 2, 9)
    s.grid(np.array([[[-w / 2 - np.cos(t) * 0.007, y, np.sin(t) * d / 2] for t in a] for y in (-h / 2, h / 2)]) @ axis.T + at, c, 'leather', rep=(1, 4), gloss=0.4)
    s.box((0.105, 0.045, 0.0042), at + axis @ [0, 0.062, d / 2 - 0.002], 0xd9cda8, axis, stuff='paper', gloss=0.15)
    return s


def pencil(at, axis, c=0xc79a2c):
    s = Solid()
    s.tube(np.array([[0, 0, -0.085], [0, 0, 0.062], [0, 0, 0.0625], [0, 0, 0.078]]) @ axis.T + at, [0.0036, 0.0036, 0.0034, 0.0006], c, 6, gloss=0.6)
    s.tube(np.array([[0, 0, -0.095], [0, 0, -0.084]]) @ axis.T + at, 0.0038, 0xb86a62, 8, gloss=0.2)
    return s


def straws(roots, norms, seed=4, long=0.055):
    """It gets everywhere."""
    s, r = Solid(), np.random.default_rng(seed)
    for p, n in zip(roots, norms):
        d = np.cross(n, r.normal(0, 1, 3))
        d = d / np.linalg.norm(d) + n * r.uniform(-0.05, 0.45)
        d /= np.linalg.norm(d)
        ln, bend = long * r.uniform(0.6, 1.3), np.cross(d, n) * r.normal(0, 0.010)
        t = np.linspace(-0.5, 0.5, 4)[:, None]
        s.tube(p + d * ln * t + bend * (1 - 4 * t * t), 0.0011, np.array(rgb(0xd9b765)) * r.uniform(0.8, 1.15), 5, stuff='straw', gloss=0.35)
    return s


def bandage(path, r, c=0xe7dcc4):
    """Three times round and a knot. Something bit him; it's sorry."""
    s = Solid()
    path = np.asarray(path, float)
    t = np.linspace(0, 1, 13)
    q = np.stack([np.interp(t, np.linspace(0, 1, len(path)), path[:, k]) for k in range(3)], 1)
    s.tube(q, r * (1 + 0.10 * np.abs(np.sin(t * np.pi * 4)) + 0.02), c, 12, stuff='canvas', gloss=0.05)
    return s


def cuff(el, wr, ring, c, along=0.0, wide=0.034):
    """A sleeve rolled up twice: `ring` is how far out the arm is, all the way round, about the line from elbow to wrist."""
    s = Solid()
    d = (wr - el) / np.linalg.norm(wr - el)
    x = np.cross(d, [0, 0, 1])
    x /= np.linalg.norm(x)
    y = np.cross(d, x)
    a = rim(len(ring))
    o = np.cos(a)[:, None] * x + np.sin(a)[:, None] * y
    lump = 0.0016 * np.sin(a * 3 + 1) + 0.0012 * np.sin(a * 7)
    rows = []
    for out, at in ((-0.004, 0.004), (0.004, 0.0035), (0.0078, 0.000), (0.0072, -0.35), (0.0058, -0.42), (0.0098, -0.47), (0.0098, -0.90), (0.004, -1.0), (-0.004, -1.0)):
        w = at * wide if at <= 0 else at
        rows.append(el + d * (along + w) + o * (ring + out + lump * (out > 0))[:, None] + d * (0.0022 * np.sin(a * 2 + 0.7))[:, None])
    s.grid(rows, c, 'canvas', rep=(10, 2), wrap=True, flip=True, gloss=0.05)
    return s


def apron(cloud, back, neck, waist, low, top, c=0x5e3a20):
    """Leather, from the chest to the knee. `cloud` is whatever it hangs against: points of the shirt and trousers."""
    s = Solid()
    x0 = cloud[np.abs(cloud[:, 1] - waist) < 0.05][:, 0].mean()

    def hull(y, n=73):
        """How far out a tight string would be, all the way round, at some height."""
        q = cloud[np.abs(cloud[:, 1] - y) < 0.022]
        z0 = (q[:, 2].min() + q[:, 2].max()) / 2
        a = np.linspace(-np.pi, np.pi, n)
        d = np.stack([np.sin(a), np.cos(a)], 1)
        sup = ((q[:, [0, 2]] - [x0, z0]) @ d.T).max(0)
        # Where a line at each angle first comes to one of the string's sides.
        r = (sup[None] / np.maximum(d @ d.T, 0.05)).min(1)
        return a, r, z0
    ys = np.concatenate([np.linspace(top, waist, 12), np.linspace(waist, low, 16)[1:]])
    A, R, Z = hull(ys[0])[0], np.array([hull(y)[1] for y in ys]), np.array([hull(y)[2] for y in ys])
    for _ in range(2):  # leather doesn't follow every crease
        R[1:-1] = np.maximum(R[1:-1], (R[:-2] + R[2:]) / 2)
        Z[1:-1] = (Z[:-2] + Z[2:] + 2 * Z[1:-1]) / 4
    wide = np.interp(ys, [low, waist - 0.02, waist, waist + 0.05, top - 0.02, top], [1.55, 1.62, 1.62, 1.20, 0.62, 0.56])
    n = 37
    u = np.linspace(-1, 1, n)
    P = np.zeros((len(ys), n, 3))
    for i, y in enumerate(ys):
        a = u * wide[i]
        fall = np.clip((waist - y) / (waist - low), 0, 1)
        r = np.interp(a, A, R[i]) + 0.013 + 0.030 * fall + 0.007 * fall * np.sin(u * 7 + 1)
        P[i] = np.stack([x0 + np.sin(a) * r, np.full(n, y) - 0.012 * (1 - u ** 2) * (i == 0) - 0.010 * fall * u ** 4, Z[i] + np.cos(a) * r], 1)
    N = np.cross(np.gradient(P, axis=0), np.gradient(P, axis=1))
    N /= np.maximum(np.linalg.norm(N, axis=-1, keepdims=True), 1e-9)
    N *= np.sign((N * (P - [x0, 0, Z.mean()]) * [1, 0, 1]).sum(-1, keepdims=True) + 1e-9)
    r = np.random.default_rng(8)
    worn = np.clip(0.92 + 0.10 * np.sin(u * 3 + ys[:, None] * 17) + 0.08 * r.normal(size=(len(ys), n)), 0.6, 1.2)
    worn = worn * (1 - 0.25 * np.exp(-((ys[:, None] - waist + 0.16) / 0.10) ** 2) * (1 - u ** 2))  # where the hands get wiped
    col = (rgb(c) * worn[..., None]).reshape(-1, 3)
    s.grid(P, col, 'leather', rep=(9, 13), flip=True, gloss=0.34)
    s.grid(P - N * 0.0028, rgb(c) * 1.25, 'felt', rep=(9, 13), gloss=0.05)
    edge = np.concatenate([P[:, 0], P[-1, 1:], P[::-1, -1][1:], P[0, ::-1][1:-1]])
    s.tube(edge, 0.0028, rgb(c) * 0.95, 6, closed=True, stuff='leather', gloss=0.4)
    # A pocket, and somebody's lunch.
    i0, i1, j0, j1 = 14, 19, 12, 25
    pk = P[i0:i1, j0:j1] + N[i0:i1, j0:j1] * (0.006 + 0.010 * np.linspace(1, 0.2, i1 - i0)[:, None, None])
    s.grid(pk, rgb(c) * 0.88, 'leather', rep=(4, 3), flip=True, gloss=0.34)
    rim_ = np.concatenate([pk[:, 0], pk[-1, 1:], pk[::-1, -1][1:]])
    s.tube(rim_, 0.0020, 0xb79a63, 5, stuff='ribbon', gloss=0.1)
    at, out = P[i0, 16] + N[i0, 16] * 0.012, N[i0, 16]
    for k, (dx, lean, ln) in enumerate(((0.0, 0.15, 0.050), (0.026, -0.12, 0.040))):
        d = np.array([lean, 1.0, 0.10])
        d /= np.linalg.norm(d)
        t = np.linspace(-1.4, 1, 9)[:, None]
        w = 0.0125 * np.sqrt(np.clip(1.06 - ((t[:, 0] - 0.1) / 1.6) ** 2, 0.02, 1)) * (1 - 0.35 * (t[:, 0] > 0.95))
        s.tube(at + [dx, 0, 0] + d * ln * t, w, 0xd9702a, 9, stuff='felt', gloss=0.25)
        tip = at + [dx, 0, 0] + d * ln
        for m in range(6):
            e = d + r.normal(0, 0.42, 3)
            e /= np.linalg.norm(e)
            f = np.linspace(0, 1, 5)[:, None]
            s.tube(tip + e * f * r.uniform(0.045, 0.085) + [0, -0.03, 0.01] * f ** 2, np.linspace(0.0014, 0.0030, 5) * [1, 0.8, 1.2, 1.5, 0.3], 0x5f8a35, 5, gloss=0.2)

    def strap(path, w, colour, up):
        q = np.asarray(path)
        for _ in range(3):
            q[1:-1] = (q[:-2] + 2 * q[1:-1] + q[2:]) / 4
        s.grid(np.stack([q - up * w, q - up * w * 0.98 + (q - q.mean(0)) * 0.02, q + up * w * 0.98 + (q - q.mean(0)) * 0.02, q + up * w]), colour, 'leather', rep=(10, 0.5), gloss=0.35, flip=True)
    # Round the back at the waist, and round the neck.
    i = 11
    a = np.concatenate([np.linspace(wide[i], np.pi, 14), np.linspace(-np.pi, -wide[i], 14)[1:]])
    r_ = np.interp(a, A, R[i]) + 0.007
    strap(np.stack([x0 + np.sin(a) * r_, np.full(len(a), waist), Z[i] + np.cos(a) * r_], 1), 0.010, rgb(c) * 1.1, np.array([0, 1.0, 0]))
    knot = np.array([x0, waist, Z[i] - R[i][0] - 0.012])
    for sg in (-1, 1):
        t = np.linspace(0, 2 * np.pi, 13)
        s.tube(knot + np.stack([sg * (0.030 - 0.030 * np.cos(t)), -0.012 + 0.016 * np.sin(t) - 0.006 * (1 - np.cos(t)), -0.004 + 0 * t], 1), 0.0034, rgb(c) * 1.1, 6, stuff='leather', gloss=0.35)
        s.tube(knot + np.stack([sg * np.linspace(0, 0.030, 6), -np.linspace(0, 0.115, 6), -0.004 - 0.004 * np.sin(np.linspace(0, 3, 6))], 1), 0.0034, rgb(c) * 1.1, 6, stuff='leather', gloss=0.35)
    path = neck(P[0, 1], P[0, -2])
    s.tube(path, 0.0052, rgb(c) * 1.1, 7, stuff='leather', gloss=0.35)
    for q, n_ in ((P[1, 1], N[1, 1]), (P[1, -2], N[1, -2])):
        x_ = np.cross(n_, [0, 1, 0])
        x_ = x_ / np.linalg.norm(x_)
        Zn = np.stack([x_, n_, np.cross(x_, n_)], 1)
        s.lathe([(0.0, 0.004), (0.006, 0.0034), (0.0075, 0.0)], q + n_ * 0.002, 0xb98a35, 12, Zn, metal=1.0, gloss=0.7)
    return s

# ---------------------------------------------------------------- pictures


def stuffs(size=512, seed=3):
    """The squares of tweed, felt, straw and so on, in grey: colour comes from whoever's wearing it."""
    r = np.random.default_rng(seed)
    c = size // 4
    out = np.full((size, size), 0.5)
    y, x = np.mgrid[0:c, 0:c] / c

    def noise(f, rough=0.55, sx=1, sy=1):
        a, k, t = np.zeros((c, c)), 1.0, 0
        while f * max(sx, sy) <= c // 2:
            g = r.random((max(1, int(f * sy)), max(1, int(f * sx))))
            g = np.pad(g, ((0, 1), (0, 1)), mode='wrap')
            Y, X = y * (g.shape[0] - 1), x * (g.shape[1] - 1)
            i, j = Y.astype(int), X.astype(int)
            u, v = Y - i, X - j
            u, v = u * u * (3 - 2 * u), v * v * (3 - 2 * v)
            a += k * (g[i, j] * (1 - u) * (1 - v) + g[i + 1, j] * u * (1 - v) + g[i, j + 1] * (1 - u) * v + g[i + 1, j + 1] * u * v)
            t += k
            k *= rough
            f *= 2
        return a / t
    grain = r.random((c, c))
    S = lambda a: np.sin(a * 2 * np.pi)
    zig = np.abs(((x * 4) % 1) - 0.5) * 2
    cells = {
        'tweed': 0.5 + 0.13 * np.sign(S(y * 16 + zig * 3)) + 0.22 * (grain - 0.5) + 0.12 * (noise(16) - 0.5) + 0.25 * (noise(32) > 0.68),
        'felt': 0.5 + 0.35 * (noise(16, 0.8) - 0.5) + 0.16 * (grain - 0.5),
        'knit': 0.42 + 0.20 * np.abs(S(x * 4)) + 0.13 * S(y * 14 + np.abs(((x * 8) % 1) - 0.5) * 1.2) + 0.12 * (grain - 0.5),
        'straw': 0.5 + 0.13 * np.sign(S(x * 8)) * np.sign(S(y * 8)) + 0.10 * S(x * 32 * (np.sign(S(y * 8)) > 0) + y * 32 * (np.sign(S(y * 8)) <= 0)) + 0.18 * (noise(8) - 0.5),
        'canvas': 0.5 + 0.09 * S(x * 32) + 0.09 * S(y * 32) + 0.12 * (grain - 0.5) + 0.25 * (noise(4) - 0.5),
        'leather': 0.5 + 0.4 * (noise(12, 0.8) - 0.5) + 0.06 * (grain - 0.5),
        'wood': 0.5 + 0.30 * (noise(2, 0.6, 12, 1) - 0.5) + 0.12 * S(x * 5 + noise(2) * 2) * 0.5,
        'plain': np.full((c, c), 0.5) + 0.03 * (noise(4) - 0.5),
        'brushed': 0.5 + 0.12 * (noise(1, 0.9, 1, 32) - 0.5),
        'ribbon': 0.5 + 0.10 * S(x * 40) + 0.05 * (grain - 0.5),
        'oil': 0.5 + 0.14 * (noise(3, 0.7) - 0.5),
    }
    p = Image.new('L', (c * 4, c * 4), 132)
    g = ImageDraw.Draw(p)
    g.rectangle([c * 0.3, c * 0.24, c * 2.1, c * 0.32], fill=52)
    for i in range(17):
        yy = c * (0.55 + i * 0.19)
        xx = c * 0.3
        while xx < c * (3.7 if i % 6 != 5 else 1.8):
            w = c * (0.08 + r.random() * 0.26)
            g.rectangle([xx, yy, min(xx + w, c * 3.72), yy + c * 0.045], fill=86)
            xx += w + c * 0.06
    g.rectangle([c * 2.7, c * 0.2, c * 3.7, c * 0.42], outline=80, width=3)
    cells['paper'] = np.asarray(p.resize((c, c), Image.LANCZOS), float) / 255
    for i, name in enumerate(STUFF):
        a = cells[name]
        out[i // 4 * c:(i // 4 + 1) * c, i % 4 * c:(i % 4 + 1) * c] = a
    return np.clip(out, 0, 1)


def strands(w=512, h=512, cols=8, seed=5):
    """Locks of hair, eight across, root at the top. Grey, with how solid they are."""
    r = np.random.default_rng(seed)
    k = 3
    L, A = Image.new('L', (w * k, h * k), 128), Image.new('L', (w * k, h * k), 0)
    gl, ga = ImageDraw.Draw(L), ImageDraw.Draw(A)
    cw = w * k / cols
    for c in range(cols):
        loose = c >= 4  # wisps, that wander off on their own instead of coming to a point
        many = [54, 46, 40, 50, 34, 28, 22, 30][c]
        spread = [0.30, 0.34, 0.36, 0.28, 0.38, 0.38, 0.40, 0.34][c]
        for _ in range(many):
            x0 = r.normal(0, spread * 0.55)
            x1 = x0 * (0.9 + 0.5 * r.random()) + r.normal(0, 0.14) if loose else x0 * (0.25 + 0.5 * r.random()) + r.normal(0, 0.12)
            bow, ph, amp = r.normal(0, 0.10), r.random() * 6, r.random() * (0.10 if loose else 0.05)
            end = 0.72 + 0.27 * r.random()
            wide = (0.7 + r.random() * 0.7 if loose else 0.9 + r.random() * 1.3) * k
            shade = int(np.clip(r.normal(128, 24), 60, 200))
            t = np.linspace(0.0, end, 40)
            u = t / end
            x = x0 * (1 - u) + x1 * u + bow * np.sin(u * np.pi) + amp * np.sin(u * 7 + ph)
            x = np.clip(x, -0.44, 0.44)
            pts = np.stack([(c + 0.5 + x) * cw, t * h * k], 1)
            for i in range(len(pts) - 1):
                ww = max(1, int(wide * (1 - u[i] ** 3 * 0.85)))
                q = [tuple(pts[i]), tuple(pts[i + 1] + [0, 2])]
                gl.line(q, fill=int(shade * (0.75 + 0.35 * u[i])), width=ww + 2)
                ga.line(q, fill=255, width=ww)
    L = np.asarray(L.resize((w, h), Image.LANCZOS), float) / 255
    A = np.asarray(A.resize((w, h), Image.LANCZOS), float) / 255
    return np.dstack([L, L, L, A])


def locks(roots, norms, dirs, length, width, r, seg=3, lift=0.35, fall=0.0, curl=0.0, cols=(0, 8), roll=0.5, flat=0.0):
    """Little ribbons of hair: where from, which way, how long and how wide. `fall` is how much they give in to gravity."""
    n = len(roots)
    V, U, N, T, S = [], [], [], [], []
    for i in range(n):
        d = dirs[i] / np.linalg.norm(dirs[i])
        p = roots[i].copy()
        nn = norms[i]
        side = np.cross(d, nn)
        side /= max(np.linalg.norm(side), 1e-6)
        a = r.normal(0, roll)
        side = side * np.cos(a) + nn * np.sin(a)
        c = r.integers(*cols)
        ln, w = length[i], width[i]
        bend = r.normal(0, curl, 3)
        base = len(V)
        for s in range(seg + 1):
            t = s / seg
            k = w * (0.75 + 0.5 * np.sin(t * np.pi * 0.8)) * 0.5
            for x in (-1, 1):
                V.append(p + side * k * x)
                U.append([(c + 0.5 + x * 0.47) / 8, 1 - (0.01 + t * 0.98)])
                m = nn + side * x * 0.35 + d * 0.15
                N.append(m / np.linalg.norm(m))
                S.append(i)
            d = d + bend / seg + np.array([0, -fall / seg, 0]) - nn * lift * flat / seg
            d /= np.linalg.norm(d)
            p = p + d * ln / seg
        for s in range(seg):
            q = base + s * 2
            T += [[q, q + 1, q + 3], [q, q + 3, q + 2]]
    return np.array(V), np.array(U), np.array(N), np.array(T), np.array(S)
