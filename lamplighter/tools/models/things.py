"""The things left standing on the bridge, made the way they would be made: joined, turned, moulded, riveted, draped."""
import sys
import numpy as np
from cloth import drape, finer, thick, tube
from faces import Strands
from human import fbm, noise3, normals, rot, triangles
from pack import Mesh, Pack, coarse, join, reduce, shade
from sculpt import Clay, both, cone, egg
from shapes import *
from skin import step
import people

MAHOGANY, WALNUT, PINE, EBONY = (.085, .036, .022), (.070, .040, .025), (.150, .095, .060), (.022, .016, .014)
SILVER, WHITE_, WAX, CHINA = (.40, .385, .36), (.42, .39, .355), (.52, .47, .38), (.50, .485, .455)
CORD = (.21, .175, .13)
unit = lambda a: a / np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-12)
R = lambda axis, a: rot(axis, a)
RED_, WINE = 11, (.10, .003, .006)


def moulding(path, profile, up, m=WOOD, c=MAHOGANY, closed=True, flip=False):
    """A profile (out, up) run along a path with mitred corners. The profile is listed going up and over the outside."""
    P, up = np.asarray(path, float), unit(np.asarray(up, float))
    n = len(P)
    q = np.asarray(profile, float)
    d = np.diff(q, axis=0)
    keep = np.r_[True, np.linalg.norm(d, axis=1) > 1e-7]
    q = q[keep]
    d = unit(np.diff(q, axis=0))
    runs, a = [], 0
    for i in range(1, len(q)):
        if i == len(q) - 1 or np.degrees(np.arccos(np.clip(d[i - 1] @ d[i], -1, 1))) > 32:
            runs.append((a, i + 1))
            a = i
    edges = range(n if closed else n - 1)
    way = lambda i: unit(P[(i + 1) % n] - P[i % n])
    side = lambda i: np.cross(way(i), up) * (-1 if flip else 1)

    def mitre(i, own):
        if not closed and i in (0, n - 1):
            return own
        o1, o2 = side((i - 1) % n), side(i % n)
        return (o1 + o2) / (1 + o1 @ o2)
    V, N, F, U = [], [], [], []
    at = 0
    length = 0
    rng = np.random.default_rng(int(np.abs(P).sum() * 1000) % (1 << 31))
    for e in edges:
        own = side(e)
        a_, b_ = mitre(e, own), mitre((e + 1) % n if closed else e + 1, own)
        L = np.linalg.norm(P[(e + 1) % n] - P[e])
        off = rng.random(2)
        for i, j in runs:
            s = q[i:j]
            t = unit(np.gradient(s, axis=0))
            nn = np.outer(t[:, 1], own) - np.outer(t[:, 0], up)
            k = j - i
            va = P[e] + np.outer(s[:, 0], a_) + np.outer(s[:, 1], up)
            vb = P[(e + 1) % n] + np.outer(s[:, 0], b_) + np.outer(s[:, 1], up)
            w = np.r_[0, np.cumsum(np.linalg.norm(np.diff(s, axis=0), axis=1))]
            V += [va, vb]
            N += [nn, nn]
            U += [np.stack([w + off[0], np.full(k, off[1])], 1), np.stack([w + off[0], np.full(k, off[1] + L)], 1)]
            r = np.arange(k - 1)
            f = np.concatenate([np.stack([r, r + 1, r + k], 1), np.stack([r + 1, r + 1 + k, r + k], 1)])
            g = np.cross(va[1] - va[0], vb[0] - va[0]) @ nn[0]
            F.append((f if g > 0 else f[:, ::-1]) + at)
            at += 2 * k
    return Mesh(np.concatenate(V), np.concatenate(F), m, np.concatenate(N), c, uv=np.concatenate(U))


def rect(w, h, z=0, y=0, plane='xy'):
    """Corners of a rectangle, half as wide as w, going round so that `moulding` puts its outside outside."""
    p = [(-w, -h), (w, -h), (w, h), (-w, h)]
    return [(a, b + y, z) for a, b in p] if plane == 'xy' else [(a, y, -b + z) for a, b in p]


def cove(r, x=0, y=0, n=6, start=0, end=90):
    a = np.radians(np.linspace(start, end, n))
    return [(x + r * np.cos(t), y + r * np.sin(t)) for t in a]


def turned(profile, m=WOOD, c=WALNUT, at=(0, 0, 0), seg=24):
    """A profile smoothed the way a gouge leaves it."""
    p = np.asarray(profile, float)
    q = spline(np.stack([p[:, 0], p[:, 1], 0 * p[:, 0]], 1), max(24, len(p) * 5))[:, :2] if len(p) > 4 else p
    q[:, 0] = np.maximum(q[:, 0], .0005)
    out = lathe(q, seg, m, c, at, crease=50, uvs=True)
    if m == WOOD:   # a round top is cut from a board: its grain runs straight across
        top = (np.abs(out.n[:, 1]) > .55) & (q[:, 0].max() > .1)
        out.uv[top] = (out.v - at)[top][:, [2, 0]]
    return out


def baluster(x0, y0, x1, y1, r, rings=(), c=WALNUT, seg=14):
    """A turned spindle between two places, thicker in the middle, with beads where asked."""
    a, b = np.asarray(x0 if np.ndim(x0) else [x0, y0, 0], float), np.asarray(x1 if np.ndim(x1) else [x1, y1, 0], float)
    t = np.unique(np.r_[np.linspace(0, 1, 26), *[k + np.linspace(-.02, .02, 9) for k in rings]]).clip(0, 1)

    def rad(t):
        return r * (.72 + .28 * np.sin(np.pi * t)) * (1 + sum(.42 * np.exp(-((t - k) / .008) ** 2) - .16 * np.exp(-((abs(t - k) - .018) / .005) ** 2) for k in rings))
    return rod(a + np.outer(t, b - a), lambda s: rad(np.interp(s, np.linspace(0, 1, len(t)), t)), seg, WOOD, c)


def screw(at, way, r=.004, c=BRASSY, m=BRASS):
    way = unit(np.asarray(way, float))
    x = unit(np.cross(way, [.31, .2, .93]))
    return lathe([[0, r * .45], [r * .5, r * .40], [r * .9, r * .16], [r, 0]], 10, m, c).move(np.stack([x, way, np.cross(x, way)], 1), at)


# ------------------------------------------------------------------------------------------------ chair, table

RUSH = (.20, .15, .085)


def chair():
    """A ladder-back with a rush seat."""
    parts, c = [], WALNUT
    for s in (-1, 1):
        parts.append(baluster((s * .195, .47, .185), 0, (s * .200, -.06, .195), 0, .0195, (.14, .20, .62, .92), c))
        post = spline([[s * .188, -.06, -.232], [s * .188, .20, -.205], [s * .186, .47, -.188], [s * .182, .80, -.215], [s * .178, 1.12, -.272]], 44)
        parts.append(rod(post, lambda t: .0185 * (1 - .10 * t) * (1 + .28 * np.exp(-((t - .47) / .006) ** 2) + .28 * np.exp(-((t - .10) / .006) ** 2)), 14, WOOD, c))
        top = turned([[.0005, .062], [.008, .058], [.017, .044], [.019, .032], [.014, .020], [.008, .014], [.012, .009], [.018, .004], [.0165, -.004]], WOOD, c, seg=18)
        parts.append(top.move(R([1, 0, 0], -.17), (s * .178, 1.118, -.2715)))
        for y, z0, z1 in ((.32, .19, -.193), (.145, .192, -.207)):
            parts.append(baluster((s * .197, y, z0), 0, (s * .188, y, z1), 0, .0105, (), c, 10))
        parts.append(rod([[s * .20, .463, .20], [s * .19, .463, -.20]], .0145, 10, WOOD, c))
    parts.append(baluster((-.197, .25, .191), 0, (.197, .25, .191), 0, .0135, (.32, .5, .68), c, 14))
    parts.append(baluster((-.197, .37, .189), 0, (.197, .37, .189), 0, .0115, (), c, 10))
    parts.append(baluster((-.188, .23, -.203), 0, (.188, .23, -.203), 0, .0105, (), c, 10))
    for z in (.192, -.190):
        parts.append(rod([[-.20, .463, z], [.20, .463, z]], .0145, 10, WOOD, c))
    # Slats, bent to a back and shaped along the top.
    for y, h, z in ((.66, .058, -.197), (.815, .064, -.216), (.985, .092, -.243)):
        u, v = np.meshgrid(np.linspace(-1, 1, 25), np.linspace(0, 1, 7))
        hh = h * (.72 + .28 * np.cos(u * 1.35)) - .012 * np.abs(u) ** 8
        p = np.stack([u * .182, y - h * .42 + v * hh, z - .034 * (1 - u ** 2) - (v - .5) * h * .17], -1)
        q, f = tube(p, close=False)
        q, t, src = thick(q, f[:, ::-1], .009)
        parts.append(Mesh(q, t, WOOD, normals(q, t), c, uv=np.stack([v.ravel() * h, u.ravel() * .19 + y * 7], 1)[src]))
    # The seat: rush cord wound in from the four corners.
    n = 76
    u, w = np.meshgrid(np.linspace(-1, 1, n), np.linspace(-1, 1, n))
    X, Z = u * (.205 + .006 * w), w * .200
    across = np.abs(u) > np.abs(w)                      # which way the cord lies here
    k = np.where(across, w, u) * 19
    ridge = np.abs(np.sin(np.pi * k))
    pad = np.minimum(1 - np.abs(u), 1 - np.abs(w))
    seam = np.exp(-(np.abs(np.abs(u) - np.abs(w)) / .035) ** 2)
    top = .4735 + .0105 * np.sqrt(np.clip(pad * 6, 0, 1)) - .010 * np.clip(pad - .3, 0, 1) - .004 * seam
    grid_ = np.stack([X, top + .0034 * ridge - .012 * np.clip(1 - pad * 30, 0, 1), Z], -1)
    v, f = tube(grid_, close=False)
    t = triangles(f)
    nn = normals(v, t)
    if nn[:, 1].mean() < 0:
        t, nn = t[:, ::-1], -nn
    col = np.array(RUSH) * (.45 + .75 * ridge.ravel())[:, None] * (1 + .35 * noise3(np.stack([np.floor(k.ravel()), across.ravel() * 9., np.zeros(n * n)], 1) * 3.7, 2))[:, None] * (1 - .4 * np.exp(-((u.ravel()) ** 2 + w.ravel() ** 2) / .3))[:, None]
    parts.append(Mesh(v, t, CORDS, nn, col))
    edge = [[s * .208 * a, .463 + .0165 * np.sin(b), z * .201 + 0] for a, b, z, s in ()]
    for a, b in (((-1, 1), (1, 1)), ((1, 1), (1, -1)), ((1, -1), (-1, -1)), ((-1, -1), (-1, 1))):
        a, b = np.array(a, float), np.array(b, float)
        line = [[p[0] * .200, .463, p[1] * .193] for p in (a + (b - a) * s for s in np.linspace(.09, .91, 90))]
        s = np.linspace(0, 1, 90)
        parts.append(rod(line, lambda q: .0185 + .0016 * np.abs(np.sin(q * np.pi * 17)), 10, CORDS, RUSH, ends=False))
    return join(*parts)


CORDS = 6 + 6  # drawn like pale fur: soft, with a little sheen
CANDLES = (-1.4, 0, 1.4)


def cutlery():
    """A fork, a knife and a spoon, lying along -Z from the origin."""
    out = {}
    s = np.linspace(0, 1, 26)
    handle = lambda t: np.interp(t, [0, .06, .25, .62, .70], [.0055, .0105, .0070, .0028, .0030])
    u = np.array([-1, -.6, 0, .6, 1])

    def flat(width, height, m=BRASS, thin=.0016, bowl=None):
        z = -np.linspace(0, .195, len(width))
        x = u[None] * width[:, None]
        y = height[:, None] + (.0012 * (1 - u ** 2))[None] - (0 if bowl is None else bowl[:, None] * (1 - u ** 2)[None])
        v, f = tube(np.stack([x, y, np.repeat(z[:, None], 5, 1)], -1), close=False)
        v, t, _ = thick(v, f, thin)
        n = normals(v, t)
        return Mesh(v, t, m, n, SILVER)
    lift = .004 + .010 * np.sin(np.pi * np.clip(s * 1.05, 0, 1)) ** 2 * step(.35, .8, s)
    w = np.where(s < .70, handle(s), .0175 * np.sqrt(np.clip(1 - ((s - .85) / .155) ** 2, .0004, 1)))
    out['spoon'] = flat(w, lift, bowl=.0085 * np.clip(1 - ((s - .86) / .13) ** 2, 0, 1))
    w = np.where(s < .66, handle(s), np.interp(s, [.66, .74, .78], [.003, .0112, .0115]))
    k = s < .80
    fork = [flat(w, lift)]
    head = fork[0].take(fork[0].f[(fork[0].v[fork[0].f][:, :, 2] > -.155).all(1)])
    tines = [rod([[x, .0135, -.150], [x * .98, .0125, -.172], [x * .94, .0075, -.198]], lambda t: .0017 * (1 - .5 * t), 6, BRASS, SILVER, n=9) for x in (-.0098, -.0033, .0033, .0098)]
    out['fork'] = join(head, *tines)
    blade = np.where(s < .42, np.interp(s, [0, .05, .3, .42], [.0075, .0088, .0070, .0062]), np.interp(s, [.42, .46, .9, .97, 1], [.0050, .0092, .0098, .0070, .0008]))
    knife = flat(blade, np.full(26, .0035), thin=.0022)
    knife.m[knife.v[:, 2] > -.080] = HORN
    knife.c[knife.v[:, 2] > -.080] = (.40, .35, .27)
    out['knife'] = knife
    return out


def plate(r=.128, y=.7895):
    return lathe([[0, .0060], [.52 * r, .0060], [.60 * r, .0068], [.68 * r, .0105], [.80 * r, .0135], [.985 * r, .0185], [r, .0180], [.985 * r, .0160], [.75 * r, .0100], [.60 * r, .0020], [.55 * r, 0], [.50 * r, .0010], [0, .0010]], 48, LINEN, CHINA, (0, y, 0))


def goblet(y=.7895, full=.62):
    """Thin glass on a stem, with something red in it."""
    bowl = [[.0305, .172], [.0338, .150], [.0350, .132], [.0325, .112], [.0235, .094], [.0100, .0850], [.0048, .0800], [.0036, .0700], [.0036, .0520], [.0062, .0470], [.0036, .0420], [.0034, .0160], [.0060, .0080], [.0180, .0040], [.0330, .0018], [.0340, .0006], [.0330, 0]]
    glass = lathe(spline(np.c_[np.array(bowl), np.zeros(len(bowl))], 60)[:, :2], 32, MIRROR, (.2, .2, .2), (0, y, 0), crease=60)
    inner = [[0, .087], [.0100, .0880], [.0220, .0960], [.0312, .1125], [.0335, .1310]]
    wine = lathe([[0, .1312], [.0325, .1312]], 28, RED_, WINE, (0, y, 0))
    return join(glass, wine)


def candle(rng):
    parts = [lathe([[.0120, .2160], [.0150, .2175], [.0350, .2110], [.0365, .2085], [.0300, .2060], [.0140, .2020], [.0120, .1960], [.0190, .1890], [.0225, .1820], [.0190, .1750], [.0110, .1700], [.0085, .1500], [.0100, .1100], [.0145, .0850], [.0215, .0730], [.0160, .0660], [.0120, .0600], [.0190, .0500], [.0420, .0330], [.0560, .0240], [.0600, .0180], [.0640, .0160], [.0660, .0100], [.0660, 0]], 32, BRASS, (.13, .095, .055), (0, .7895, 0))]
    # Wax: a cup burnt in the top, and what has run down.
    y0, top = .985, 1.224
    a = np.arange(28) / 28 * 2 * np.pi
    runs = [(rng.random() * 6.28, .35 + .6 * rng.random(), .16 + .10 * rng.random()) for _ in range(6)]
    rows = []
    for t in np.r_[0, np.linspace(.002, 1, 26)]:
        r = np.full(28, .0112)
        for b, deep, w in runs:
            d = np.abs((a - b + np.pi) % (2 * np.pi) - np.pi)
            r += .0030 * np.exp(-(d / w) ** 2) * step(deep + .04, deep - .02, t) * (1 + .7 * np.exp(-((t - deep) / .03) ** 2))
        rows.append(np.stack([np.cos(a) * r, np.full(28, top - (top - y0) * t) - .004 * (t == 0) * 0, np.sin(a) * r], 1))
    cup = [rows[0] * [k, 1, k] + [0, dy, 0] for k, dy in ((.02, -.007), (.5, -.0065), (.86, -.003))]
    parts.append(people.surface(np.stack(cup + rows)[:, ::-1], LINEN, WAX, closed=True))
    parts[-1] = outside(parts[-1])
    parts.append(rod([[0, top - .008, 0], [.0006, top + .004, .0004], [.0022, top + .010, .0010]], .0009, 5, IRON, (.01, .008, .008)))
    return join(*parts)


def outside(m):
    """Turns a closed thing the right way out."""
    v = m.v - m.v.mean(0)
    a = np.einsum('ij,ij->i', np.cross(m.v[m.f[:, 1]] - m.v[m.f[:, 0]], m.v[m.f[:, 2]] - m.v[m.f[:, 0]]), v[m.f[:, 0]])
    if a.sum() < 0:
        m.f, m.n = m.f[:, ::-1], -m.n
    return m


def pear(rng):
    m = lathe(spline([[.001, .098, 0], [.012, .096, 0], [.0185, .082, 0], [.024, .062, 0], [.036, .038, 0], [.037, .022, 0], [.024, .004, 0], [.006, .0015, 0], [.001, .004, 0]], 26)[:, :2], 26, RED_, (.13, .020, .012), crease=90)
    stalk = rod([[0, .094, 0], [.002, .108, .001], [.007, .118, .002]], .0014, 5, WOOD, EBONY)
    k = .85 + .25 * rng.random()
    return join(m, stalk).move(R([rng.normal(), 0, rng.normal()], 1.25 + .3 * rng.normal()) * k)


def table():
    W, L, y = .56, 2.6, .78
    parts = []
    rng = np.random.default_rng(11)
    for s in (-1, 1):
        for z in (-2.3, 0, 2.3):
            leg = turned([[.030, .70], [.031, .64], [.040, .625], [.028, .605], [.034, .58], [.046, .50], [.040, .40], [.024, .28], [.021, .20], [.032, .18], [.022, .16], [.020, .10], [.032, .06], [.030, .02], [.018, -.04]], WOOD, MAHOGANY, (s * .44, 0, z), 20)
            parts += [leg, plank((s * .44, .705, z), (.075, .11, .075), WOOD, MAHOGANY, 'y')]
    parts += [plank((s * .44, .705, 0), (.024, .09, 4.56), WOOD, MAHOGANY) for s in (-1, 1)] + [plank((0, .705, s * 2.3), (.84, .09, .024), WOOD, MAHOGANY) for s in (-1, 1)]
    # The cloth, let fall over it.
    a, b, d = W + .43, L + .43, .036
    nx, nz = int(round(2 * a / d)), int(round(2 * b / d))
    X, Z = np.meshgrid(np.linspace(-a, a, nx + 1), np.linspace(-b, b, nz + 1))
    v, f = tube(np.stack([X, np.full(X.shape, y + .012) + .0004 * noise3(np.stack([X, X * 0, Z], -1).reshape(-1, 3) * 6, 1).reshape(X.shape), Z], -1), close=False)
    top = plank((0, y - .02, 0), (2 * W, .036, 2 * L), bevel=.010)
    floor = plank((0, -.02, 0), (4, .04, 8))
    walls = join(top, floor)
    now = drape(v, f, np.where((np.abs(v[:, 0]) < W - .1) & (np.abs(v[:, 2]) < L - .1), .6, 0), None, walls.v[None], np.hstack([walls.f, walls.f[:, 2:]]), frames=75, mass=.30, bend=.35, tension=18, compression=18, shear=6, gap=.003, wall_gap=.002, air=2)
    rest = v.copy()
    q, g, r = finer(now, f, 1, rest)
    t = triangles(g)
    n = normals(q, t)
    if n[np.abs(q[:, 0]) < .3][:, 1].mean() < 0:
        g = g[:, ::-1]
        t = triangles(g)
    q, t, src = thick(q, g, .0012)
    n = normals(q, t)
    r = r[src]
    # Pressed folds, a hem, and the stains of other dinners.
    stain = np.zeros(len(q))
    for _ in range(11):
        c0 = np.array([rng.uniform(-W, W), rng.uniform(-L, L)])
        dd = np.hypot(r[:, 0] - c0[0], r[:, 2] - c0[1]) / (.02 + .05 * rng.random())
        stain = np.maximum(stain, np.exp(-((dd - 1) / .14) ** 2) * .8 + .35 * (dd < 1))
    hem = np.exp(-((np.minimum(a - np.abs(r[:, 0]), b - np.abs(r[:, 2])) - .03) / .0025) ** 2)
    c = np.array(WHITE_) * (1 - .30 * hem - .10 * np.exp(-(np.abs(r[:, 0]) / .004) ** 2))[:, None]
    c = c + (np.array([.16, .030, .026]) - c) * (stain * .55)[:, None]
    parts.append(Mesh(q, t, LINEN, n, c, uv=np.stack([r[:, 0], r[:, 2] % 1.7], 1)))
    seat = cutlery()
    for z in (-1.95, -.65, .65, 1.95):
        for s in (-1, 1):
            turn = R([0, 1, 0], s * np.pi / 2)       # towards whoever sits there
            put = lambda m, x, zz, up=0, extra=0: parts.append(m.move(turn @ R([0, 1, 0], extra + .05 * rng.normal()), (s * .36 + (turn @ [x, 0, zz])[0], up, z + (turn @ [x, 0, zz])[2])))
            put(plate(), 0, 0)
            put(plate(.085, .7955), 0, 0)
            put(goblet(), .150, -.150)
            put(seat['fork'], -.165, .09, .7895)
            put(seat['fork'].move(np.eye(3) * .9), -.195, .08, .7895)
            put(seat['knife'], .165, .09, .7895)
            put(seat['spoon'], .195, .085, .7895)
            napkin = sheet(lambda u, v: ((u - .5) * .09 * (1 - .75 * v), .8165 + .055 * np.sin(np.pi * np.clip(v * 1.1, 0, 1)) * np.exp(-((u - .5) / .33) ** 2) + .006 * np.sin(u * 22), .05 - .12 * v), 22, 14, LINEN, WHITE_, uv=(.09, .12))
            put(napkin, 0, .0)
    parts += [plate().move(by=(0, 0, -2.38)), goblet().move(by=(.15, 0, -2.25))]
    for z in CANDLES:
        parts.append(candle(rng).move(by=(0, 0, z)))
    bowl = lathe([[.150, .098], [.153, .094], [.140, .060], [.095, .030], [.045, .020], [.040, .012], [.060, .004], [.062, 0]], 44, LINEN, CHINA, (0, .7895, .7))
    inside = lathe([[0, .026], [.045, .028], [.095, .038], [.138, .066], [.150, .098]][::1], 44, LINEN, CHINA, (0, .7895, .7))
    parts += [bowl, inside]
    for k in range(9):
        a_ = k * 2.4
        rr = .075 if k < 6 else .03
        parts.append(pear(rng).move(R([0, 1, 0], a_), (np.cos(a_) * rr, .7895 + (.062 if k < 6 else .115), .7 + np.sin(a_) * rr)))
    loaf = Clay().add(egg((0, 0, 0), (.075, .052, .135)), .01)
    lv, lf = loaf.skin(np.array([-.09, -.07, -.15]), np.array([.09, .07, .15]), .008, 1)
    lt = triangles(lf)
    ln = normals(lv, lt)
    cut = np.clip(np.cos((lv[:, 2] + lv[:, 0] * .6) * 70), .5, 1) * (lv[:, 1] > .01)
    lv = lv + ln * (.004 * fbm(lv * 60, 3, 2) - .009 * step(.85, 1, cut))[:, None]
    parts.append(plank((0, .7975, -.7), (.24, .016, .40), WOOD, PINE, 'z', .004))
    parts.append(Mesh(lv + [.01, .845, -.72], lt, WOOD, normals(lv, lt), np.array([.24, .125, .055]) * (.7 + 1.0 * step(.8, 1, cut))[:, None], uv=np.zeros((len(lv), 2)) + .3))
    return join(*parts)


# ------------------------------------------------------------------------------------------------ the bed

def bed():
    W, parts = .56, []
    blacked = (.040, .036, .037)
    for z, h in ((-1.05, 1.28), (1.05, .92)):
        for s in (-1, 1):
            parts.append(rod([[s * W, -.05, z], [s * W, h - .20, z]], .0185, 16, IRON, blacked))
            parts.append(turned([[.0005, .072], [.012, .069], [.026, .052], [.030, .036], [.024, .018], [.012, .008], [.018, .002], [.024, -.004], [.0185, -.012]], BRASS, BRASSY, (s * W, h - .19, z), 28))
            parts += [lathe([[.0185, .014], [.026, .008], [.027, 0], [.026, -.008], [.0185, -.014]], 18, IRON, blacked, (s * W, y, z)) for y in (.40, .62, h - .34)]
            parts.append(lathe([[.0185, .02], [.026, .012], [.028, 0], [.022, -.03]], 14, IRON, blacked, (s * W, 0, z)))
        a = np.linspace(0, np.pi, 40)
        parts.append(rod(np.stack([-W * np.cos(a), h - .20 + .20 * np.sin(a), np.full(40, z)], 1), .0125, 12, IRON, blacked))
        parts.append(rod(np.stack([-W * np.cos(a), h - .34 + .20 * np.sin(a), np.full(40, z)], 1), .0085, 10, IRON, blacked))
        parts.append(rod([[-W, .40, z], [W, .40, z]], .0125, 12, IRON, blacked))
        for k in range(-3, 4):
            x = k * .14
            y1 = h - .20 + .20 * np.sqrt(1 - (x / W) ** 2)
            parts.append(rod([[x, .40, z], [x, y1, z]], .0065, 10, IRON, blacked))
            parts.append(lathe([[.006, .018], [.013, .010], [.015, 0], [.013, -.010], [.006, -.018]], 14, BRASS, BRASSY, (x, .40 + (y1 - .40) * .52, z)))
        # Scrolls between the uprights.
        for k in (-2, -1, 0, 1):
            x = k * .14 + .07
            t = np.linspace(0, 1, 34)
            for s in (-1, 1):
                sp = np.stack([x + s * (.012 + .044 * np.cos(t * 5.2) * (1 - .78 * t)), .40 + (h - .20 - .40) * .26 + .055 * np.sin(t * 5.2) * (1 - .78 * t) + .03 * s, np.full(34, z)], 1)
                parts.append(rod(sp, .0042, 7, IRON, blacked))
    for s in (-1, 1):
        parts.append(plank((s * .545, .315, 0), (.010, .050, 2.08), IRON, blacked, bevel=.002))
        parts.append(plank((s * .520, .295, 0), (.045, .008, 2.08), IRON, blacked, bevel=.002))
    parts += [plank((0, .305, z), (1.06, .006, .035), IRON, blacked, bevel=.001) for z in np.linspace(-.95, .95, 12)]
    # Mattress: buttoned ticking with a roll round each edge.
    n, m_ = 64, 116
    for up in (1, -1):
        u, w = np.meshgrid(np.linspace(-1, 1, n), np.linspace(-1, 1, m_))
        e = (1 - np.abs(u) ** 14) * (1 - np.abs(w) ** 24)
        tuft = sum(np.exp(-(((u * .53 - x) ** 2 + (w * 1.01 - z) ** 2) / .0022)) for x in (-.32, 0, .32) for z in (-.8, -.4, 0, .4, .8))
        y = .44 + up * (.082 + .026 * np.sqrt(np.clip(e, 0, 1)) - .022 * tuft + .003 * noise3(np.stack([u * 3, w * 6, u * 0], -1).reshape(-1, 3), 4).reshape(u.shape))
        stripe = (np.abs((u * .53 * 22) % 1 - .5) < .07) | (np.abs((u * .53 * 22 + .16) % 1 - .5) < .025)
        c = np.where(stripe[..., None], np.array([.10, .10, .14]), np.array([.37, .335, .29]))
        v, f = tube(np.stack([u * .530, y, w * 1.010], -1), close=False)
        t = triangles(f)
        nn = normals(v, t)
        if nn[:, 1].mean() * up < 0:
            t, nn = t[:, ::-1], -nn
        parts.append(Mesh(v, t, LINEN, nn, c.reshape(-1, 3), uv=np.stack([u.ravel() * .53, w.ravel() * 1.01], 1)))
    box = rect(.530, 1.010, plane='xz')
    side = [(0, .358)] + [(.004 + .012 * np.sin(np.pi * t), .358 + .164 * t) for t in np.linspace(0, 1, 7)] + [(0, .522)]
    parts.append(moulding([(p[0], 0, p[2]) for p in box], side, (0, 1, 0), LINEN, (.36, .325, .28)))
    for y in (.524, .356):
        a = np.array(rect(.528, 1.008, y=y, plane='xz'))
        loop = np.concatenate([a[i] + (a[(i + 1) % 4] - a[i]) * np.linspace(.012, .988, 20)[:, None] for i in range(4)] + [a[:1] + [.012 * 1.06, 0, 0]])
        parts.append(rod(loop, .0095, 8, LINEN, (.30, .27, .24), ends=False))
    parts.append(pillow())
    # A stool beside it with a music box on it, lid open.
    x, z = .86, -.72
    parts.append(turned([[.0005, .500], [.150, .500], [.166, .496], [.170, .487], [.164, .476], [.120, .468], [.034, .462], [.026, .420], [.034, .400], [.022, .380], [.030, .250], [.040, .200], [.030, .150], [.034, .140], [.028, .125]], WOOD, WALNUT, (x, 0, z), 32))
    for k in range(3):
        a = k * 2.094 + .5
        leg = spline([[.022, .160, 0], [.085, .125, 0], [.130, .020, 0], [.185, -.045, 0]], 18) @ R([0, 1, 0], a).T + [x, 0, z]
        parts.append(rod(leg, lambda t: .016 * (1 - .35 * t) * (1 + .5 * np.exp(-((t - 1) / .07) ** 2)), 12, WOOD, WALNUT))
    T, o = R([0, 1, 0], .3), np.array([x, .538, z])
    put = lambda m: parts.append(m.move(T, o))
    wall = .006
    for s in (-1, 1):
        put(plank((s * .082, 0, 0), (wall, .075, .120), WOOD, MAHOGANY, 'z', .001))
        put(plank((0, 0, s * .057), (.158, .075, wall), WOOD, MAHOGANY, 'x', .001))
    put(plank((0, -.034, 0), (.158, .006, .108), WOOD, EBONY))
    lid = join(plank((0, .060, 0), (.170, .120, .007), WOOD, MAHOGANY, 'x', .0015), plank((0, .060, .0045), (.140, .092, .002), LINEN, (.12, .012, .016), bevel=.0008), *[lathe(cove(.012, .003), 14, BRASS, BRASSY) for _ in ()])
    put(lid.move(R([1, 0, 0], -.32), (0, .038, -.060)))
    drum = rod([[-.045, 0, 0], [.045, 0, 0]], .0165, 26, BRASS, BRASSY)
    rng = np.random.default_rng(4)
    pins = [ball(.0011, (rng.uniform(-.042, .042), .0168 * np.cos(q), .0168 * np.sin(q)), BRASS, (.5, .36, .16), 5) for q in rng.uniform(0, 6.28, 130)]
    put(join(drum, *pins).move(by=(-.018, .012, .004)))
    put(join(*[plank((-.060 + k * .0036, .024, .034), (.0026, .0014, .032 - .00035 * k), IRON, (.18, .18, .18), bevel=.0004) for k in range(24)]))
    put(plank((-.018, .008, .044), (.10, .030, .012), BRASS, BRASSY))
    put(join(*[lathe([[0, .003], [r, .003], [r + .0008, .0015], [r, 0]], 26, BRASS, BRASSY, (.052, .020 - .006 * i, .012 * i - .012)) for i, r in enumerate((.020, .012))]))
    put(join(rod([[.085, .0, .02], [.102, 0, .02], [.102, .022, .02]], .002, 6, BRASS, BRASSY), ball(.005, (.106, .024, .02), WOOD, EBONY, 10)))
    return join(*parts)


def pillow(k=1.0):
    n = 46
    parts = []
    for up in (1, -1):
        u, w = np.meshgrid(np.linspace(-1, 1, n), np.linspace(-1, 1, n))
        e = np.clip((1 - np.abs(u) ** 2.6) * (1 - np.abs(w) ** 2.4), 0, 1) ** .55
        pinch = 1 - .06 * (np.abs(w) ** 2 * (1 - np.abs(u) ** 4)) - .05 * np.abs(w) ** 6
        p2 = 1 - .07 * (1 - np.abs(u) ** 2) * 0 - .06 * (np.abs(u) ** 3 * (1 - np.abs(w) ** 3))
        wr = .010 * np.abs(np.sin(6 * np.arctan2(w, u) + 3 * u)) * (np.hypot(u, w) > .5) * e
        dent = .045 * np.exp(-(u / .38) ** 2 - ((w - .15) / .5) ** 2) if up > 0 else 0
        y = .598 + up * (.066 * e - wr) - dent * e
        v, f = tube(np.stack([u * .36 * p2, y, -.80 + w * .215 * pinch], -1), close=False)
        t = triangles(f)
        nn = normals(v, t)
        if nn[:, 1].mean() * up < 0:
            t, nn = t[:, ::-1], -nn
        parts.append(Mesh(v, t, LINEN, nn, WHITE_, uv=np.stack([u.ravel() * .36, w.ravel() * .215], 1)))
    return join(*parts)


def sleeper():
    """Whoever is asleep, drawn up on their side with the covers over their head. Only the covers are here, and some hair."""
    b = Clay()
    y = .545
    b.add(egg((-.02, y + .155, -.70), (.088, .098, .118)))
    b.add(cone((0, y + .13, -.60), (.02, y + .13, -.50), .062, .075), .03)
    b.add(egg((.02, y + .165, -.40), (.135, .185, .150)), .06)              # a shoulder up
    b.add(cone((.02, y + .15, -.38), (.03, y + .14, -.02), .125, .125), .06)
    b.add(egg((.01, y + .170, .10), (.135, .185, .155)), .06)               # a hip up
    b.add(cone((.02, y + .175, .12), (.33, y + .150, .26), .098, .068), .05)  # thighs drawn up
    b.add(cone((.02, y + .085, .10), (.28, y + .070, .30), .090, .068), .05)
    b.add(cone((.33, y + .140, .26), (.10, y + .085, .62), .062, .046), .03)  # shins going back
    b.add(cone((.10, y + .070, .62), (.16, y + .050, .74), .045, .035), .03)
    b.add(cone((.04, y + .26, -.40), (.25, y + .10, -.34), .052, .042), .04)  # an arm
    b.add(cone((.25, y + .10, -.34), (.10, y + .07, -.56), .042, .034), .03)
    bv, bf = b.skin(np.array([-.30, y - .06, -.95]), np.array([.55, y + .45, .90]), .024, 2)
    mat = plank((0, .447, 0), (1.092, .216, 2.05), bevel=.03)
    pil = pillow()
    walls = [bv, mat.v, pil.v]
    wf = [bf, np.hstack([mat.f, mat.f[:, 2:]]) + len(bv), np.hstack([pil.f, pil.f[:, 2:]]) + len(bv) + len(mat.v)]
    for x in (plank((0, .02, 0), (3, .02, 4)), plank((-.545, .300, 0), (.080, .110, 2.10)), plank((.545, .300, 0), (.080, .110, 2.10))):
        wf.append(np.hstack([x.f, x.f[:, 2:]]) + sum(map(len, walls)))
        walls.append(x.v)
    d = .027
    X, Z = np.meshgrid(np.arange(-.94, .94 + d, d), np.arange(-.845, 1.17, d))
    v, f = tube(np.stack([X, np.full(X.shape, y + .40), Z], -1), close=False)
    now = drape(v, f, None, None, np.concatenate(walls)[None], np.concatenate(wf), frames=70, mass=.55, bend=1.6, tension=16, compression=12, shear=5, gap=.004, wall_gap=.004, self_gap=.005, air=2.5, friction=18)
    q, g, r = finer(now, f, 1, v.copy())
    t = triangles(g)
    if normals(q, t)[:, 1].mean() < 0:
        g = g[:, ::-1]
    q, t, src = thick(q, g, .006)
    n = normals(q, t)
    r = r[src]
    # A quilt of squares, stitched, with one corner patched in red.
    a, b_ = r[:, 0] / .115, (r[:, 2] + .845) / .115
    seam = np.exp(-(np.minimum(np.abs(a - np.round(a)), np.abs(b_ - np.round(b_))) / .055) ** 2)
    k = noise3(np.stack([np.floor(a), np.floor(b_), 0 * a], 1) * 3.31, 5)
    k2 = noise3(np.stack([np.floor(a), np.floor(b_), 0 * a + 4], 1) * 2.17, 8)
    c = np.array([.150, .132, .114]) * (1 + .60 * k)[:, None] * np.stack([1 + .10 * k2, 1 + 0 * k2, 1 - .12 * k2], 1)
    c = np.where(((np.floor(a) == 3) & (np.floor(b_) == 6) | (np.floor(a) == -4) & (np.floor(b_) == 11))[:, None], np.array([.20, .020, .020]), c) * (1 - .45 * seam)[:, None]
    outer = src == np.arange(len(src))
    q = q + n * (.0035 * (1 - seam) - .002)[:, None] * (np.arange(len(q)) < len(r) // 2)[:, None]
    m = Mesh(q, t, LINEN, normals(q, t), c, uv=r[:, [0, 2]])
    # Hair, spilling out over the pillow.
    rng = np.random.default_rng(3)
    H = Strands(9)
    n_ = 620
    s = np.linspace(0, 1, 9)
    x0 = rng.normal(size=n_) * .040 - .01
    way = rng.normal(size=n_) * .30 + x0 * 5
    L = .16 + .16 * rng.random(n_)
    wave = rng.random(n_) * 6.28
    px = x0[:, None] + (np.sin(way)[:, None] * s * L[:, None]) + .010 * np.sin(s * 9 + wave[:, None]) * s
    pz = -.79 - np.cos(way)[:, None] * s * L[:, None] - .008 * np.cos(s * 7 + wave[:, None]) * s
    from scipy.spatial import cKDTree
    pt = pil.v[pil.n[:, 1] > .1]
    tree = cKDTree(pt[:, [0, 2]])
    dist, i = tree.query(np.stack([px, pz], -1).reshape(-1, 2), k=4)
    under = pt[i][:, :, 1].mean(1).reshape(px.shape)
    under = np.where(dist[:, 0].reshape(px.shape) > .02, .56 - .5 * dist[:, 0].reshape(px.shape), under)
    py = under + .004 + .011 * rng.random(n_)[:, None] + .030 * (1 - s) ** 3
    py = np.minimum.accumulate(np.maximum(py, .30), 1) * .5 + np.maximum(py, .30) * .5
    H.add(np.stack([px, py, pz], -1), .00042 * (.7 + .6 * rng.random(n_)), np.clip(np.array([.052, .028, .018]) * np.exp(rng.normal(size=(n_, 1)) * .3), 0, 1))
    P, w, col = H.all()
    return m, (P, w, col, np.full(len(P), .75), np.zeros((len(P), 4)), HAIR)


# ------------------------------------------------------------------------------------------------ painting, mirror, clock, telephone

PICTURE = (-.64, .98, 1.28, .72)


def easel():
    x, y, w, h = PICTURE
    parts, c = [], (.120, .075, .045)
    slope = lambda yy: (.16 - (yy + .05) * .23 / 2.05)
    for s in (-1, 1):
        a, b = np.array([s * .42, -.05, .16]), np.array([s * .06, 2.0, -.07])
        d = unit(b - a)
        X = unit(np.cross([0, 0, 1.], d))
        T = np.stack([X, d, np.cross(X, d)], 1)
        parts.append(plank((0, 0, 0), (.046, np.linalg.norm(b - a), .022), WOOD, c, 'y', .003).move(T, (a + b) / 2))
        for k in range(9):   # peg holes
            p = a + d * (.45 + k * .09)
            parts.append(lathe([[0, .0003], [.0052, .0003], [.0062, .0008], [.0070, .0002]], 12, WOOD, (.012, .008, .006)).move(T @ R([1, 0, 0], np.pi / 2), p + T[:, 2] * .0112))
        parts.append(rod([a + d * .85 - [0, 0, .02], a + d * .85 + [0, .004, .115]], .0085, 12, WOOD, WALNUT))
        parts.append(ball(.013, a + d * .85 + [0, .004, .118], WOOD, WALNUT, 14))
        parts.append(lathe([[0, .02], [.016, .018], [.024, .006], [.026, -.02]], 14, IRON, TIN, a + [0, 0, 0]))
    a, b = np.array([0, -.05, -.75]), np.array([0, 1.93, -.085])
    d = unit(b - a)
    T = np.stack([np.array([1., 0, 0]), d, np.cross([1., 0, 0], d)], 1)
    parts.append(plank((0, 0, 0), (.040, np.linalg.norm(b - a), .020), WOOD, c, 'y', .003).move(T, (a + b) / 2))
    parts.append(plank((0, 1.90, -.066), (.20, .07, .024), WOOD, c, 'x'))
    parts.append(rod([[-.09, 1.905, -.070], [.09, 1.905, -.070]], .006, 10, BRASS, BRASSY))
    parts.append(plank((0, .55, slope(.55) + .018), (.70, .045, .018), WOOD, c, 'x'))
    # A chain from front to back, so that it can't slip.
    t = np.linspace(0, 1, 27)
    line = np.stack([0 * t, .55 - .16 * np.sin(np.pi * t), .09 - .62 * t], 1)
    for i in range(26):
        p, q = line[i], line[i + 1]
        z = unit(q - p)
        X = unit(np.cross(z, [0, 1, 0] if i % 2 else [1, 0, 0]))
        o = np.linspace(0, 2 * np.pi, 13)
        parts.append(rod((p + q) / 2 + np.outer(np.cos(o) * .015, z) + np.outer(np.sin(o) * .0065, X), .0016, 5, IRON, TIN, ends=False))
    # The ledge, with a lip, and the clamp on top.
    parts.append(plank((0, y - .034, .068), (1.10, .026, .105), WOOD, c, 'x', .004))
    parts.append(plank((0, y - .012, .116), (1.10, .018, .012), WOOD, c, 'x', .003))
    parts.append(plank((0, y + h + .035, .010), (.10, .045, .065), WOOD, c, 'x', .004))
    # Canvas, folded round its stretcher and tacked.
    parts.append(plank((0, y + h / 2, .0225), (w + .030, h + .030, .033), LINEN, (.36, .33, .28), bevel=.004))
    for s in (-1, 1):
        parts += [screw((s * (w / 2 + .0152), yy, .020), (s, 0, 0), .0042, TIN, IRON) for yy in np.linspace(y + .02, y + h - .02, 9)]
        parts += [screw((xx, y + h / 2 + s * (h / 2 + .0152), .020), (0, s, 0), .0042, TIN, IRON) for xx in np.linspace(x + .03, x + w - .03, 14)]
    pic = sheet(lambda u, v: (x + w * u, y + h * v, .0420 + 0 * u), 2, 2, CANVAS, (1, 1, 1))
    if pic.n[:, 2].mean() < 0:
        pic.f, pic.n = pic.f[:, ::-1], -pic.n
    parts.append(pic)
    # The painter's stool.
    o = np.array([-.95, 0, .75])
    parts.append(turned([[.0005, .496], [.10, .494], [.155, .498], [.172, .494], [.178, .482], [.170, .466], [.140, .462], [.0005, .462]], WOOD, WALNUT, o, 36))
    legs = []
    for k in range(3):
        a = k * 2.1 + .4
        p, q = o + [np.cos(a) * .10, .466, np.sin(a) * .10], o + [np.cos(a) * .20, -.05, np.sin(a) * .20]
        parts.append(baluster(p, 0, q, 0, .0160, (.2, .75), WALNUT, 14))
        legs.append(p + (q - p) * .62)
    parts += [rod([legs[i], legs[(i + 1) % 3]], .0085, 9, WOOD, WALNUT) for i in range(3)]
    # On it: a palette with a hole for the thumb, a jar of brushes, a rag.
    a = np.linspace(0, 2 * np.pi, 61)[:-1]
    r = .128 + .020 * np.cos(a) - .034 * np.exp(-((a - 4.4) / .28) ** 2)
    edge = np.stack([np.cos(a) * r * 1.16, 0 * a, np.sin(a) * r * .86], 1)
    hole = np.array([-.075, 0, -.030]) + np.stack([np.cos(a) * .013, 0 * a, np.sin(a) * .017], 1)
    rows = np.stack([hole + (edge - hole) * k for k in (0, .06, .3, .6, .9, 1.0)])
    v, f = tube(rows)
    q, t, src = thick(v, f if normals(v, triangles(f))[:, 1].mean() > 0 else f[:, ::-1], .0055)
    at = o + [.03, .5075, .035]
    parts.append(Mesh(q + at, t, WOOD, normals(q, t), (.13, .072, .040), uv=v[src][:, [0, 2]] + [.2, 0]))
    rng = np.random.default_rng(6)
    for k in range(9):
        b_ = -.3 + k * .42
        p = at + [np.cos(b_) * .108, 0, np.sin(b_) * .080]
        kind = [(.30, .004, .008), (.42, .40, .36), (.24, .003, .006), (.020, .017, .018), (.36, .02, .02), (.15, .002, .004), (.30, .10, .07), (.09, .02, .02), (.40, .005, .012)][k]
        blob = Clay().add(egg((0, 0, 0), (.013 + .004 * rng.random(), .0055, .012)), .004).add(cone((0, .002, 0), (.004, .013, .003), .0055, .0012), .005).add(egg((.010 * rng.normal(), 0, .008), (.008, .003, .008)), .006)
        bv, bf = blob.skin(np.array([-.035, -.002, -.035]), np.array([.035, .018, .035]), .0024, 1)
        t = triangles(bf)
        parts.append(Mesh(bv + p, t, RED_, normals(bv, t), kind))
    jar = o + [-.105, .497, -.035]
    parts.append(lathe([[.028, .078], [.0305, .080], [.032, .077], [.0305, .068], [.034, .060], [.034, .006], [.030, 0], [0, 0]], 28, MIRROR, (.2, .2, .2), jar))
    for k in range(5):
        lean = np.array([rng.normal() * .10, 1, rng.normal() * .10])
        lean /= np.linalg.norm(lean)
        L = .19 + .05 * rng.random()
        p = jar + [rng.normal() * .008, .006, rng.normal() * .008]
        parts.append(rod(p + np.outer(np.linspace(0, 1, 9), lean * L), lambda t: .0022 + .0014 * np.sin(np.pi * t), 7, WOOD, [(.16, .02, .02), (.03, .02, .02), PINE][k % 3]))
        parts.append(rod(p + np.outer([1, 1.09], lean * L), .0030, 8, BRASS, SILVER))
        parts.append(rod(p + np.outer(np.linspace(1.09, 1.27, 7), lean * L), lambda t: .0042 * np.sin(np.pi * (.30 + .68 * t)) ** .8 + .0002, 9, FUR_ if k % 2 else RED_, (.10, .05, .03) if k % 2 else (.24, .004, .008)))
    return join(*parts)


FUR_ = 12


def brush():
    p = spline([[0, 0, 0], [.004, .012, .05], [.014, .038, .16], [.021, .053, .235]], 26)
    d = unit(p[0] - p[1])
    return join(rod(p, lambda t: np.interp(t, [0, .10, .22, .6, 1], [.0036, .0040, .0052, .0036, .0016]), 12, WOOD, (.17, .018, .018)),
                rod([p[0] + d * k for k in (-.002, .010, .012, .022)], lambda t: .0044 * (1 + .12 * np.exp(-((t - .5) / .1) ** 2)), 14, BRASS, SILVER, n=14),
                rod([p[0] + d * k for k in np.linspace(.020, .048, 10)], lambda t: .0066 * np.sin(np.pi * (.27 + .71 * t)) ** .7 + .0002, 14, RED_, (.24, .004, .008)))


FRAME = [(.085, -.028), (.085, .004), (.078, .012), (.070, .014), *cove(.020, .050, .012, 7, 0, 90), (.044, .032), (.040, .024), *[(.040 - .024 * t, .024 - .010 * np.sin(np.pi * t / 2)) for t in np.linspace(0, 1, 6)][1:], (.012, .018), (.006, .019), (0, .014), (0, 0)]
GLASS_HALF = (.40, .86, 1.02)


def mirror():
    w, h, y = GLASS_HALF
    c = MAHOGANY
    parts = []
    g = sheet(lambda u, v: (w * (2 * u - 1), y + h * (2 * v - 1), 0 * u), 2, 2, MIRROR, (1, 1, 1))
    if g.n[:, 2].mean() < 0:
        g.f, g.n = g.f[:, ::-1], -g.n
    parts.append(g)
    parts.append(moulding(rect(w - .002, h - .002, 0, y), FRAME, (0, 0, 1), WOOD, c))
    parts.append(plank((0, y, -.032), (w * 2 + .14, h * 2 + .14, .014), WOOD, PINE, 'y'))
    parts += [bead for bead in [ball(.0045, p, BRASS, BRASSY, 8) for p in np.concatenate([np.stack([np.linspace(-w, w, 36), np.full(36, y + s * (h + .043)), np.full(36, .033)], 1) for s in (-1, 1)] + [np.stack([np.full(74, s * (w + .043)), np.linspace(y - h, y + h, 74), np.full(74, .033)], 1) for s in (-1, 1)])]]
    X = w + .135
    for s in (-1, 1):
        parts.append(turned([[.0005, 1.700], [.010, 1.694], [.022, 1.668], [.026, 1.640], [.018, 1.612], [.011, 1.600], [.020, 1.588], [.028, 1.572], [.020, 1.555], [.018, 1.530], [.024, 1.360], [.027, 1.180], [.024, 1.110], [.031, 1.095], [.033, 1.020], [.031, .945], [.024, .930], [.020, .800], [.019, .560], [.026, .420], [.032, .340], [.022, .315], [.031, .295], [.033, .230], [.031, .120], [.026, .100]], WOOD, c, (s * X, 0, -.012), 28))
        for e in (-1, 1):   # cabriole feet
            leg = spline([[s * X, .205, -.012 + e * .018], [s * X, .185, -.012 + e * .110], [s * X, .070, -.012 + e * .205], [s * X, -.030, -.012 + e * .330], [s * X, -.034, -.012 + e * .372]], 30)
            parts.append(rod(leg, lambda t: .024 * (1 - .50 * t) * (1 + .75 * np.exp(-((t - .97) / .05) ** 2)), 14, WOOD, c, flat=.80))
        parts.append(rod([[s * (w + .070), y, -.002], [s * (X + .040), y, -.010]], .007, 12, BRASS, BRASSY))
        parts.append(turned([[.0005, .030], [.010, .028], [.019, .018], [.021, .008], [.014, -.002], [.009, -.008], [.012, -.014]], BRASS, BRASSY, seg=22).move(R([0, 0, 1], -s * np.pi / 2), (s * (X + .046), y, -.010)))
    # The stretcher bows back, out of the way of the frame when it tips.
    t = np.linspace(-1, 1, 60)
    parts.append(rod(np.stack([t * X, np.full(60, .235), -.012 - .085 * (1 - t ** 4)], 1), lambda q: .0135 + .004 * np.sin(np.pi * q) + .006 * np.exp(-((q - .5) / .012) ** 2), 16, WOOD, c))
    # Carving along the top: a wreath of leaves either side of a shell.
    for s in (-1, 1):
        for k in range(8):
            a = k / 8
            L = .070 * (1 - .55 * a)
            base = np.array([s * (.045 + .23 * a), y + h + .086 + .045 * (1 - a) ** 1.5, .012])
            th = .55 - .9 * a
            d, n_ = np.array([s * np.cos(th), np.sin(th), .10]), np.array([0, 0, 1.])
            sd = np.cross(n_, unit(d))
            u, v = np.meshgrid(np.linspace(-1, 1, 7), np.linspace(0, 1, 9))
            wd = L * .27 * np.sin(np.pi * np.clip(v * .9 + .08, 0, 1)) * (1 + .15 * np.cos(v * 30))
            p = base + v[..., None] * L * d + (u * wd)[..., None] * sd + (.012 * np.sin(np.pi * v) - .008 * u ** 2 + .003 * np.exp(-(u / .15) ** 2))[..., None] * n_
            q, f = tube(p, close=False)
            q, t, _ = thick(q, f if normals(q, triangles(f))[:, 2].mean() > 0 else f[:, ::-1], .010)
            parts.append(Mesh(q, t, WOOD, normals(q, t), np.array(c) * 1.1))
    u, v = np.meshgrid(np.linspace(0, 1, 49), np.linspace(0, 1, 12))
    a = np.pi * (.06 + .88 * u)
    rr = v * (.082 + .008 * np.abs(np.sin(u * 9 * np.pi)))
    p = np.stack([np.cos(a) * rr, y + h + .078 + np.sin(a) * rr, .010 + .024 * np.sqrt(np.clip(1 - v ** 2, 0, 1)) + .007 * v * np.abs(np.sin(u * 9 * np.pi))], -1)
    q, f = tube(p, close=False)
    q, t, _ = thick(q, f if normals(q, triangles(f))[:, 2].mean() > 0 else f[:, ::-1], .020)
    parts.append(Mesh(q, t, WOOD, normals(q, t), np.array(c) * 1.1))
    return join(*parts)


NUMERALS = 'XII I II III IIII V VI VII VIII IX X XI'.split()


def numeral(text, k):
    """Roman figures as thin inlay, standing on the edge of the dial, reading outwards."""
    wide = dict(I=.40, V=.95, X=.95)
    total = sum(wide[ch] for ch in text)
    x, out = -total / 2, []

    def stroke(a, b, w):
        a, b = np.array(a, float), np.array(b, float)
        d = unit(b - a)
        s = np.array([-d[1], d[0]]) * w / 2
        q = np.array([a - s, a + s, b + s, b - s]) * k
        return Mesh(np.c_[q, np.zeros(4)], np.array([[0, 2, 1], [0, 3, 2]]), HORN, np.tile([0, 0, 1.], (4, 1)), (.010, .008, .009))
    for ch in text:
        w = wide[ch]
        m = x + w / 2
        if ch == 'I':
            out += [stroke((m, 0), (m, 1.7), .20), stroke((m - .17, .03), (m + .17, .03), .07), stroke((m - .17, 1.67), (m + .17, 1.67), .07)]
        elif ch == 'V':
            out += [stroke((m, 0), (m - .34, 1.7), .22), stroke((m, 0), (m + .34, 1.7), .08), stroke((m - .48, 1.67), (m - .2, 1.67), .07), stroke((m + .2, 1.67), (m + .48, 1.67), .07)]
        else:
            out += [stroke((m + .32, 0), (m - .32, 1.7), .22), stroke((m - .32, 0), (m + .32, 1.7), .08), *[stroke((m + s * .32 - .13, y), (m + s * .32 + .13, y), .07) for s in (-1, 1) for y in (.03, 1.67)]]
        x += w
    m = join(*out)
    flip = np.cross(m.v[m.f[:, 1]] - m.v[m.f[:, 0]], m.v[m.f[:, 2]] - m.v[m.f[:, 0]])[:, 2] < 0
    m.f[flip] = m.f[flip][:, ::-1]
    return m


CLOCK = dict(face=(0, 1.80, .175), radius=.17, pivot=(0, 1.46, .11))


def clock():
    _, fy, fz = CLOCK['face']
    c, parts = MAHOGANY, []
    # Plinth, with a bevelled panel, bracket feet and a moulding where the trunk begins.
    parts.append(plank((0, .215, 0), (.50, .46, .31), WOOD, c, 'y', .004))
    parts.append(moulding(rect(.17, .15, .155, .225), [(.035, 0), (.030, .008), (.016, .010), (.006, .006), (0, 0)], (0, 0, 1), WOOD, c))
    parts.append(moulding(rect(.250, .155, y=-.05, plane='xz'), [(0, 0), (.018, 0), (.018, .070), (.014, .078), (.005, .086), (0, .096)], (0, 1, 0), WOOD, c))
    parts.append(moulding(rect(.250, .155, y=.435, plane='xz'), [(0, 0), (.006, .002), *cove(.020, .006, .024, 6, -90, 0), (.028, .030), (.020, .040), (-.004, .052), (-.030, .060), (-.060, .062)], (0, 1, 0), WOOD, c))
    # Trunk: open in front, so the pendulum shows, and a door standing ajar.
    parts.append(plank((0, 1.0, -.095), (.37, 1.04, .020), WOOD, PINE, 'y'))
    for s in (-1, 1):
        parts.append(plank((s * .180, 1.0, .010), (.020, 1.04, .230), WOOD, c, 'y'))
        parts.append(plank((s * .163, 1.0, .118), (.052, 1.04, .018), WOOD, c, 'y', .002))
        for y0 in (.52, 1.46):
            parts.append(lathe(cove(.018, 0, 0, 5, 90, 0) + [(.018, -.012), (.013, -.018)], 18, BRASS, BRASSY, (s * .172, y0 + .02 * (y0 < 1), .128)))
        col = [(.0150, .90)] + [(.0142 + .0018 * np.cos(k * np.pi), .90 - k * .008) for k in range(3)] + [(.0135, .85), (.0148, .45), (.0135, .05), (.0160, .03), (.0135, .015), (.0165, 0)]
        parts.append(lathe(col, 16, WOOD, c, (s * .172, .535, .126)))
    parts.append(plank((0, .495, .118), (.27, .030, .018), WOOD, c, 'x'))
    parts.append(plank((0, 1.505, .118), (.27, .030, .018), WOOD, c, 'x'))
    door = join(moulding(rect(.098, .435), [(.030, -.009), (.030, .009), (.024, .010), (.006, .007), (0, .001), (0, -.009)], (0, 0, 1), WOOD, c), ball(.007, (-.112, 0, .014), BRASS, BRASSY, 12))
    parts.append(door.move(R([0, 1, 0], 1.95), (.137 + .048, 1.0, .128 + .118)))
    # Lead weights on chains, one lower than the other: the clock has been going for a while.
    for s, yy in ((-1, .82), (1, 1.12)):
        parts.append(lathe([[.0005, .115], [.010, .112], [.020, .100], [.024, .090], [.024, -.090], [.020, -.100], [.0005, -.102]], 24, BRASS, BRASSY, (s * .085, yy, .030)))
        n = int((1.50 - yy - .115) / .011)
        parts += [rod(np.array([s * .085, yy + .118 + k * .011, .030]) + np.stack([np.cos(o) * .0035 * (k % 2), np.sin(o) * .0075, np.cos(o) * .0035 * (1 - k % 2)], 1), .0011, 4, BRASS, BRASSY, ends=False) for k in range(n) for o in [np.linspace(0, 2 * np.pi, 9)]]
    # The hood.
    parts.append(moulding(rect(.200, .125, y=1.520, plane='xz'), [(0, 0), (.010, .004), *cove(.028, .010, .036, 7, -90, 0), (.050, .040), (.054, .050), (.054, .062), (.020, .064), (-.02, .064)], (0, 1, 0), WOOD, c))
    parts.append(plank((0, 1.805, -.030), (.44, .45, .245), WOOD, c, 'y'))
    for s in (-1, 1):
        parts.append(turned([[.0200, .440], [.0215, .432], [.0170, .424], [.0130, .414], [.0165, .404], [.0128, .396], [.0145, .250], [.0150, .150], [.0132, .040], [.0168, .032], [.0132, .024], [.0185, .014], [.0210, .004], [.0210, 0]], WOOD, c, (s * .222, 1.584, .150), 20))
        parts += [lathe([[.0215, .010], [.0225, .005], [.0215, 0]], 20, BRASS, BRASSY, (s * .222, yy, .150)) for yy in (1.584, 2.014)]
    parts.append(moulding(rect(.202, .206, .118, fy), [(.028, -.02), (.028, .030), (.020, .038), (.008, .036), (0, .026), (0, 0)], (0, 0, 1), WOOD, c))
    parts.append(moulding(rect(.222, .130, y=2.024, plane='xz'), [(0, 0), (.008, .002), *cove(.026, .008, .030, 6, -90, 0), (.040, .034), (.050, .044), (.052, .056), (.010, .058), (-.03, .058)], (0, 1, 0), WOOD, c))
    # Swan necks, and three brass finials.
    for s in (-1, 1):
        neck = spline([[s * .262, 2.090, .148], [s * .200, 2.112, .148], [s * .130, 2.176, .148], [s * .082, 2.222, .148], [s * .052, 2.212, .148], [s * .058, 2.180, .148], [s * .078, 2.184, .148]], 46)
        parts.append(rod(neck, lambda t: .017 * (1 - .50 * t), 12, WOOD, c, flat=.7))
        parts.append(rod(neck + [0, .0105, .010], lambda t: .0065 * (1 - .45 * t), 8, WOOD, c))
        parts.append(lathe([[0, .010], [.010, .009], [.014, .004], [.015, -.002]], 18, BRASS, BRASSY).move(R([1, 0, 0], np.pi / 2), (s * .070, 2.199, .160)))
    board = sheet(lambda u, v: ((u - .5) * .50, 2.080 + v * (.012 + .150 * np.exp(-(((np.abs(u - .5) - .16) / .11) ** 2)) * (np.abs(u - .5) < .16) + v * .150 * np.exp(-(((np.abs(u - .5) - .16) / .11) ** 2)) * (np.abs(u - .5) >= .16) * 0 + .10 * np.exp(-(((np.abs(u - .5) - .16) / .12) ** 2)) * (np.abs(u - .5) >= .16)) * .8, .140 + 0 * u), 48, 5, WOOD, c, uv=(.5, .15))
    if board.n[:, 2].mean() < 0:
        board.f, board.n = board.f[:, ::-1], -board.n
    parts.append(board)
    fin = [[.0005, .135], [.0025, .110], [.006, .096], [.004, .088], [.018, .072], [.024, .054], [.018, .036], [.007, .026], [.013, .020], [.007, .014], [.016, .006], [.018, 0]]
    parts += [turned(fin, BRASS, BRASSY, p, 24) for p in ((0, 2.100, .125), (-.245, 2.082, .125), (.245, 2.082, .125))]
    # The dial: painted iron, engraved ring, a sunk circle where the moon would be.
    dial = lathe([[0, .0010], [.092, .0010], [.094, 0], [.098, 0], [.100, .0010], [.180, .0010], [.182, .003], [.190, .003], [.192, 0]], 72, LINEN, CHINA).move(R([1, 0, 0], np.pi / 2), (0, fy, fz - .012))
    parts.append(dial)
    parts.append(plank((0, fy, fz - .020), (.40, .41, .010), BRASS, (.20, .13, .055), bevel=.001))
    at = np.array([0, fy, fz - .0105])
    for k, text in enumerate(NUMERALS):
        a = k / 12 * 2 * np.pi
        T = R([0, 0, 1], -a)
        parts.append(numeral(text, .0172).move(T, at + T @ [0, .124, .0004]))
    for k in range(60):
        a = k / 60 * 2 * np.pi
        T = R([0, 0, 1], -a)
        w_, h_ = (.0030, .0085) if k % 5 == 0 else (.0011, .0060)
        q = np.array([[-w_, 0, 0], [w_, 0, 0], [w_, h_, 0], [-w_, h_, 0]]) / [2, 1, 1] + [0, .165, .0004]
        parts.append(Mesh(q @ T.T + at, np.array([[0, 1, 2], [0, 2, 3]]), HORN, np.tile([0, 0, 1.], (4, 1)), (.010, .008, .009)))
    for sx in (-1, 1):
        for sy in (-1, 1):   # brass leaves in the corners
            for k in range(5):
                a = np.arctan2(sy, sx) + (k - 2) * .42
                L = .040 - .006 * abs(k - 2)
                b0 = np.array([sx * .172, fy + sy * .176, fz - .013]) - np.array([np.cos(a), np.sin(a), 0]) * .012
                leaf = Clay().add(egg((0, 0, 0), (L * .5, .0042, .0045)), .001)
                lv, lf = leaf.skin(np.array([-L * .6, -.007, -.007]), np.array([L * .6, .007, .007]), .0032, 1)
                parts.append(Mesh(lv @ R([0, 0, 1], a).T + b0 - np.array([np.cos(a), np.sin(a), 0]) * L * .3, triangles(lf), BRASS, normals(lv, triangles(lf)) @ R([0, 0, 1], a).T, BRASSY))
    parts.append(lathe([[0, .006], [.005, .005], [.008, 0]], 14, BRASS, BRASSY).move(R([1, 0, 0], np.pi / 2), at + [0, .055, 0]))
    return join(*parts)


def clock_hand():
    """Pointing up: pierced like the hands of its time."""
    y = np.linspace(-.032, .156, 60)
    t = (y + .032) / .188
    w = .0030 + .0060 * np.exp(-((y + .024) / .008) ** 2) + .0055 * np.exp(-((y - .100) / .012) ** 2) - .0028 * step(.12, .156, y) + .0050 * np.exp(-(y / .010) ** 2)
    u = np.linspace(-1, 1, 5)
    p = np.stack([u[None] * w[:, None], np.repeat(y[:, None], 5, 1), .0010 * (1 - u ** 2)[None] + 0 * y[:, None]], -1)
    v, f = tube(p, close=False)
    v, tr, _ = thick(v, f if normals(v, triangles(f))[:, 2].mean() > 0 else f[:, ::-1], .0012)
    ring = np.linspace(0, 2 * np.pi, 25)
    return join(Mesh(v, tr, HORN, normals(v, tr), (.012, .010, .011)), lathe([[0, .0042], [.0040, .0036], [.0064, .0010], [.0066, -.0010]], 18, BRASS, BRASSY).move(R([1, 0, 0], np.pi / 2)),
                *[rod(np.stack([s * .0085 + np.cos(ring) * .0060, .078 + np.sin(ring) * .0085, 0 * ring], 1), .0011, 6, HORN, (.012, .010, .011), ends=False) for s in (-1, 1)])


def pendulum():
    bob = lathe([[.0005, .0150], [.020, .0145], [.045, .0110], [.064, .0045], [.068, .0010], [.070, .0002], [.0705, -.0010], [.064, -.0045], [.045, -.0110], [.0005, -.0150]], 48, BRASS, BRASSY)
    ring = lathe([[.030, .0142], [.032, .0156], [.034, .0138]], 48, BRASS, (.5, .36, .16))
    return join(join(bob, ring).move(R([1, 0, 0], np.pi / 2), (0, -.74, 0)), rod([[0, 0, 0], [0, -.67, 0]], .0030, 8, BRASS, BRASSY), plank((0, -.60, 0), (.012, .05, .006), BRASS, BRASSY),
                lathe([[.0030, .010], [.0075, .008], [.0075, -.008], [.0030, -.010]], 14, BRASS, BRASSY, (0, -.835, 0)), plank((0, .012, 0), (.012, .030, .002), IRON, TIN))


def phone():
    parts = []
    # A little table: tilt-top with a raised edge, on three legs.
    parts.append(turned([[.0005, .7365], [.25, .7365], [.262, .7372], [.268, .7430], [.276, .7455], [.286, .7430], [.290, .7350], [.284, .7240], [.262, .7160], [.060, .7100], [.056, .6900], [.030, .6780]], WOOD, MAHOGANY, seg=64))
    parts.append(turned([[.024, .690], [.026, .660], [.038, .645], [.026, .628], [.022, .600], [.030, .520], [.046, .450], [.050, .415], [.034, .372], [.024, .358], [.036, .345], [.026, .330], [.025, .260], [.036, .215], [.040, .170], [.030, .140], [.012, .125], [.0005, .118]], WOOD, MAHOGANY, seg=32))
    for k in range(3):
        leg = spline([[.026, .205, 0], [.100, .200, 0], [.172, .110, 0], [.240, -.010, 0], [.292, -.038, 0]], 34) @ R([0, 1, 0], k * 2.094).T
        parts.append(rod(leg, lambda t: .023 * (1 - .52 * t) * (1 + .85 * np.exp(-((t - .985) / .045) ** 2)), 14, WOOD, MAHOGANY, flat=.72))
    # The candlestick telephone, japanned black with nickelled trim.
    black = (.014, .012, .013)
    y = .7365
    parts.append(lathe([[.0140, .2500], [.0140, .0560], [.0165, .0500], [.0230, .0430], [.0380, .0350], [.0560, .0280], [.0660, .0210], [.0700, .0150], [.0705, .0070], [.0730, .0060], [.0735, .0010], [.0720, 0], [0, 0]], 56, HORN, black, (0, y, 0)))
    parts += [lathe([[.0140, .004], [.0162, .003], [.0168, 0], [.0162, -.003], [.0140, -.004]], 28, BRASS, SILVER, (0, y + yy, 0)) for yy in (.060, .185, .246)]
    parts.append(lathe([[.0005, .0270], [.0120, .0255], [.0210, .0180], [.0245, .0070], [.0240, -.0040], [.0200, -.0120], [.0145, -.0160]], 36, HORN, black, (0, y + .268, 0)))
    # What you speak into.
    horn = lathe([[.0052, .0560], [.0085, .0552], [.0230, .0640], [.0300, .0700], [.0312, .0690], [.0305, .0660], [.0220, .0560], [.0135, .0440], [.0125, .0360], [.0180, .0340], [.0265, .0320], [.0275, .0290], [.0275, .0120], [.0250, .0090], [0, .0080]][::1], 40, HORN, black)
    pierce = [ball(.0016, (np.cos(a) * r, .0560, np.sin(a) * r), HORN, (.002, .002, .002), 6) for r, n in ((0, 1), (.0035, 6)) for a in np.arange(n) / n * 2 * np.pi]
    parts.append(join(horn, *pierce).move(R([1, 0, 0], np.pi / 2 - .10), (0, y + .272, .012)))
    parts.append(lathe([[.0278, .004], [.0290, .002], [.0278, 0]], 40, BRASS, SILVER).move(R([1, 0, 0], np.pi / 2 - .10), (0, y + .2695, .040)))
    # The hook: a forked lever out of a slot.
    parts.append(rod([[.010, .213 + y, 0], [.040, .2145 + y, 0], [.060, .220 + y, 0]], .0030, 9, BRASS, SILVER, n=10))
    for s in (-1, 1):
        parts.append(rod(spline([[.058, .2195 + y, 0], [.064, .2200 + y, s * .012], [.076, .2235 + y, s * .0145], [.094, .2320 + y, s * .0125]], 12), .0026, 8, BRASS, SILVER))
    parts.append(plank((.0135, .213 + y, 0), (.004, .024, .008), HORN, (.004, .004, .004), bevel=.001))
    parts += [screw((np.cos(a) * .060, y + .0245, np.sin(a) * .060), (np.cos(a) * .5, 1, np.sin(a) * .5), .0032, SILVER) for a in (.5, 2.6, 4.7)]
    parts.append(plank((0, y + .0275, .0555), (.030, .0008, .014), BRASS, BRASSY).move(by=(0, 0, 0)))
    # Its cord: cloth-covered, off the edge and into the grass, joined to nothing.
    a = spline([[-.070, y + .006, -.012], [-.120, y + .004, .020], [-.185, y + .004, -.020], [-.255, y + .010, -.030], [-.300, y + .006, -.034], [-.312, y - .060, -.036], [-.300, .40, -.040], [-.310, .10, -.030], [-.330, -.03, .02], [-.40, -.045, .12]], 120)
    parts.append(rod(a, lambda t: .0030 * (1 + .10 * np.sin(t * 900)), 7, CLOTH, (.050, .020, .018)))
    cord = spline([[.0735, y + .006, 0], [.110, y + .003, -.040], [.095, y + .003, -.095], [.040, y + .003, -.120], [.020, y + .003, -.080], [.075, y + .004, -.060], [.120, y + .003, -.010], [.128, y + .030, .010], [.098, y + .080, .012], [.080, y + .105, .004]], 90)
    parts.append(rod(cord, .0026, 7, CLOTH, (.050, .020, .018)))
    return join(*parts)


def receiver():
    black = (.014, .012, .013)
    return join(lathe([[.0005, .0480], [.0070, .0470], [.0125, .0420], [.0140, .0340], [.0120, .0270], [.0130, .0230], [.0148, .0180], [.0150, -.0500], [.0165, -.0740], [.0215, -.0880], [.0290, -.0950], [.0318, -.0990], [.0322, -.1090], [.0300, -.1130], [.0230, -.1120], [.0110, -.1060], [0, -.1050]], 40, HORN, black),
                lathe([[.0152, -.044], [.0168, -.046], [.0168, -.052], [.0152, -.054]], 32, BRASS, SILVER), lathe([[.0320, -.0965], [.0332, -.0985], [.0320, -.1005]], 40, BRASS, SILVER),
                rod([[0, .046, 0], [0, .056, 0]], .0034, 9, BRASS, SILVER))


# ------------------------------------------------------------------------------------------------ door, stone, stakes, coats

ARCH = [(.140, -.020), (.140, .012), (.134, .020), (.120, .024), *cove(.018, .096, .012, 6, 0, 90), (.090, .026), (.060, .018), (.046, .020), (.030, .016), (.022, .008), (.012, .010), (.004, .006), (0, 0), (0, -.02)]


def door_frame():
    c, parts = (.060, .034, .025), []
    for s in (-1, 1):
        parts.append(plank((s * .575, 1.08, 0), (.090, 2.34, .180), WOOD, c, 'y', .004))
        parts.append(plank((s * .524, 1.08, -.010), (.014, 2.30, .050), WOOD, c, 'y', .002))
        for z in (-1, 1):
            parts.append(plank((s * .605, .11, z * .100), (.170, .32, .044), WOOD, c, 'y', .006))
    parts.append(plank((0, 2.275, 0), (1.24, .110, .180), WOOD, c, 'x', .004))
    for z in (-1, 1):
        path = [(-.532, .26, z * .092), (-.532, 2.222, z * .092), (.532, 2.222, z * .092), (.532, .26, z * .092)]
        parts.append(moulding(path[::-1] if z > 0 else path, [(a, b) for a, b in ARCH], (0, 0, z), WOOD, c, closed=False))
        cap = [(-.70, 0, z * .095), (.70, 0, z * .095)]
    parts.append(moulding([(x, 2.362, zz) for x, _, zz in rect(.685, .118, plane='xz')], [(0, 0), (.008, .003), *cove(.022, .008, .028, 6, -90, 0), (.036, .032), (.046, .046), (.046, .058), (-.02, .066), (-.10, .068)], (0, 1, 0), WOOD, c))
    parts.append(moulding([(-.09, 2.43, .118), (.09, 2.43, .118), (.09, 2.52, .118), (-.09, 2.52, .118)], [(.004, -.02), (.004, 0), (0, .004), (-.03, .004)], (0, 0, 1), WOOD, c))
    parts.append(sheet(lambda u, v: (np.cos(np.pi * u) * .30 * (1 - .10 * np.sin(np.pi * u)), 2.428 + v * .115 * np.sin(np.pi * u) ** .8, .10 + .012 * np.sqrt(np.clip(1 - v, 0, 1))), 36, 6, WOOD, c, uv=(.6, .1), flip=True))
    parts.append(plank((0, .000, 0), (1.10, .050, .240), WOOD, c, 'x', .012))
    parts.append(plank((0, .028, 0), (1.04, .006, .070), BRASS, (.20, .13, .06), bevel=.002))
    for y in (.32, 1.11, 1.94):
        parts.append(rod([[-.522, y - .045, .028], [-.522, y + .045, .028]], .0068, 12, BRASS, BRASSY))
        parts += [ball(.0075, (-.522, y + s * .049, .028), BRASS, BRASSY, 10) for s in (-1, 1)]
    parts.append(plank((.519, 1.06, .0), (.004, .070, .030), BRASS, BRASSY, bevel=.001))
    return join(*parts)


def door_leaf():
    c, parts = (.105, .006, .009), []          # it was painted, once
    parts.append(plank((.52, 1.11, 0), (1.02, 2.16, .026), WOOD, c, 'y', .003))
    for x, w in ((.075, .130), (.52, .110), (.965, .130)):
        parts.append(plank((x, 1.11, 0), (w, 2.16, .046), WOOD, c, 'y', .003))
    for y, h in ((.115, .170), (1.06, .220), (2.125, .130)):
        parts += [plank(((a + b) / 2, y, 0), (b - a, h, .0455), WOOD, c, 'x', .003) for a, b in ((.140, .465), (.575, .900))]
    for z in (-1, 1):
        for x0, x1 in ((.140, .465), (.575, .900)):
            for y0, y1 in ((.200, .950), (1.170, 2.060)):
                w, h, cx, cy = (x1 - x0) / 2, (y1 - y0) / 2, (x0 + x1) / 2, (y0 + y1) / 2
                r = rect(w - .020, h - .020)
                path = [(cx + a, cy + b, z * .013) for a, b, _ in (r if z > 0 else r[::-1])]
                parts.append(moulding(path, [(.021, 0), (.020, .010), (.014, .013), (.008, .010), (.004, .004), (0, .001)], (0, 0, z), WOOD, c))
                r = rect(w - .048, h - .048)
                path = [(cx + a, cy + b, z * .013) for a, b, _ in (r if z > 0 else r[::-1])]
                parts.append(moulding(path, [(.024, 0), (.002, .009), (0, .011), (-.006, .011)], (0, 0, z), WOOD, c))
                parts.append(plank((cx, cy, z * .0190), (2 * w - .106, 2 * h - .106, .0094), WOOD, c, 'y', .0004))
        T = R([1, 0, 0], z * np.pi / 2)
        parts.append(turned([[.0005, .064], [.012, .063], [.026, .056], [.0315, .046], [.028, .034], [.016, .026], [.0105, .018], [.0115, .006], [.026, .004], [.030, 0]], BRASS, BRASSY, seg=36).move(T, (.955, 1.06, z * .023)))
        parts.append(lathe([[0, .0030], [.0120, .0030], [.0145, .0015], [.0150, 0]], 24, BRASS, BRASSY).move(T, (.955, .965, z * .023)))
        parts.append(plank((.955, .962, z * .0262), (.0042, .016, .001), HORN, (.002, .002, .002), bevel=.0003))
        parts.append(ball(.0038, (.955, .970, z * .0252), HORN, (.002, .002, .002), 10))
        for y in (.32, 1.11, 1.94):
            parts.append(plank((.022, y, z * .0236), (.040, .092, .002), BRASS, BRASSY, bevel=.0008))
            parts += [screw((.028, y + dy, z * .0246), (0, 0, z), .0038) for dy in (-.032, 0, .032)]
    # A knocker: a hand holding a ball, green with age.
    k = np.array([.52, 1.57, .024])
    parts.append(lathe([[0, .010], [.018, .008], [.024, 0]], 24, BRASS, (.16, .13, .07)).move(R([1, 0, 0], np.pi / 2), k + [0, .06, 0]))
    ring = np.linspace(np.pi * .62, np.pi * 2.38, 40)
    parts.append(rod(k + np.stack([np.cos(ring) * .042, .015 + np.sin(ring) * .046, .014 + 0 * ring + .012 * (np.sin(ring) < 0) * -np.sin(ring)], 1), lambda t: .0058 + .0035 * np.sin(np.pi * t) ** 2, 12, BRASS, (.16, .13, .07)))
    parts.append(ball(.0125, k + [0, -.033, .028], BRASS, (.16, .13, .07), 18))
    m = join(*parts)
    # Years of hands and weather: darker low down and round the knob.
    paint = m.m == WOOD
    p = m.v[paint]
    worn = .45 * step(.55, .05, p[:, 1]) + .35 * np.exp(-((p[:, 0] - .93) ** 2 / .02 + (p[:, 1] - 1.06) ** 2 / .05))
    m.c[paint] = m.c[paint] * (1 - worn)[:, None]
    return m


def stone():
    """A milestone nobody has read for a long time: rounded top, chisel marks, lichen."""
    def body(p):
        x, y, z = p[..., 0], p[..., 1], p[..., 2]
        top = np.maximum(0, y - .56)
        wide = .192 - 1.15 * top ** 1.6 - .012 * step(.2, .7, y)
        r = .034
        q = np.stack([np.abs(x) - wide + r, np.abs(y - .28) - .47 + r, np.abs(z + .010 * y) - .098 + .012 * y + r], -1)
        return np.linalg.norm(np.maximum(q, 0), axis=-1) + np.minimum(q.max(-1), 0) - r
    c = Clay().add(body)
    c.cut(egg((.185, .66, .07), (.055, .07, .06)), .012).cut(egg((-.20, .20, .09), (.035, .10, .04)), .015)     # knocks
    v, f = c.skin(np.array([-.24, -.24, -.15]), np.array([.24, .80, .15]), .0125, 1)
    v, f = finer(v, f, 1)
    t = triangles(f)
    n = normals(v, t)
    chisel = np.abs(noise3(v @ R([.2, .1, 1], .6) * [14, 90, 30], 7))
    face = step(.6, .9, np.abs(n[:, 2]))
    d = .0055 * fbm(v * 11, 4, 3) + .0028 * fbm(v * 55, 3, 5) - .0030 * face * step(.12, 0, chisel) - .004 * np.clip(noise3(v * 70, 8) - .45, 0, 1)
    # A hat cut into the front, and under it three strokes of a count.
    X, Y = v[:, 0], v[:, 1] - .47
    seg = lambda a, b, r: np.linalg.norm(np.stack([X, Y], 1) - np.array(a) - np.clip(((np.stack([X, Y], 1) - np.array(a)) @ (np.array(b) - a)) / ((np.array(b) - a) @ (np.array(b) - a)), 0, 1)[:, None] * (np.array(b) - a), axis=1) - r
    box = np.maximum(np.abs(X) - .036 - .05 * np.clip(Y - .02, 0, .1), np.abs(Y - .052) - .048)
    mark = np.minimum.reduce([seg([-.066, 0], [.066, 0], .0085), box, *[seg([k * .034, -.118], [k * .034 + .004, -.052], .0065) for k in (-1, 0, 1)]])
    cutin = step(.003, -.004, mark) * (n[:, 2] > .5)
    d = d * (1 - .85 * cutin) - .0105 * cutin
    v = v + n * d[:, None]
    n = normals(v, t)
    g = .5 + .9 * fbm(v * 9, 4, 2)
    col = np.array([.165, .150, .140]) * (.62 + .55 * np.clip(g, 0, 1.3))[:, None] * (1 - .62 * cutin)[:, None]
    lich = step(.16, .30, fbm(v * 13, 4, 12) + .22 * n[:, 1])
    col = col + (np.array([.27, .275, .225]) * (.8 + .4 * noise3(v * 160, 3))[:, None] - col) * (lich * .75 * (1 - cutin))[:, None]
    rust = step(.26, .38, fbm(v * 17, 3, 21))
    col = col + (np.array([.22, .070, .035]) - col) * (rust * .6)[:, None]
    damp = step(.16, -.02, v[:, 1] + .05 * fbm(v * 20, 2, 4))
    col = col * (1 - .55 * damp)[:, None]
    return Mesh(v, t, STONE, n, col)


def stake(hatted=False):
    """A cleft post, weathered silver, split where it was driven."""
    n, k = 60, 20
    y = np.linspace(-.12, 1.42, n)
    a = np.arange(k) / k * 2 * np.pi
    A, Y = np.meshgrid(a, y)
    r = (.0270 - .0065 * (Y + .1) / 1.5) * (1 - .10 * np.cos(3 * A + .6)) * (1 + .05 * np.sin(Y * 9 + A))
    r = r - .0050 * np.exp(-((((A - 1.2 - .5 * Y) + np.pi) % (2 * np.pi) - np.pi) / .10) ** 2) - .0035 * np.exp(-((((A - 3.9 + .3 * Y) + np.pi) % (2 * np.pi) - np.pi) / .08) ** 2)
    r = r + .0014 * fbm(np.stack([np.cos(A) * 4, Y * 5, np.sin(A) * 4], -1).reshape(-1, 3) * [6, 1.2, 6], 3, 3).reshape(A.shape)
    r *= 1 - .92 * step(1.405, 1.42, Y) * .5
    bend = np.stack([.010 * np.sin(Y * 2.2), 0 * Y, .008 * np.sin(Y * 3 + 1)], -1)
    p = np.stack([np.cos(A) * r, Y, np.sin(A) * r], -1) + bend
    p = np.concatenate([p, p[-1:] * [1, 1, 1] * .5 + p[-1:].mean(1, keepdims=True) * .5, p[-1:] * 0 + p[-1:].mean(1, keepdims=True)])
    v, f = tube(p)
    m = Mesh(v, triangles(f), WOOD, normals(v, triangles(f)), (.135, .118, .102), uv=np.stack([np.tile(a * .025, n + 2), v[:, 1]], 1))
    m = outside(m)
    m.c = m.c * (.55 + .8 * np.clip(.5 + fbm(m.v * [60, 7, 60], 3, 8), 0, 1.3))[:, None]
    parts = [m]
    wire = np.linspace(0, 6 * np.pi, 50)
    parts.append(rod(np.stack([np.cos(wire) * .0262, .98 + .004 * wire / 6.28, np.sin(wire) * .0262], 1) + [.007, 0, .004], .0014, 5, IRON, (.05, .028, .02)))
    if hatted:
        parts.append(people.hat(inside=True).move(R([.4, 0, 1], .10), (.004, 1.352, .004)))
    return join(*parts)


class Hung(people.Coat):
    """A coat on a peg, with nobody in it: the same coat, held by its loop and let go."""
    def __init__(self, i):
        real = people.dressed

        def limp(who, k, what):
            h, pose, b, (rest, now, f, WW, names) = real(who, k, what)
            neck = h.head('neck01')
            nape = now[np.argmin(np.linalg.norm(rest - (neck + [0, .015, -.055]), axis=1))]
            pin = step(.060, .030, np.linalg.norm(now - nape, axis=1))
            soft = now.copy()
            wall = plank((nape[0], nape[1] + .02, nape[2] - .075), (1.2, .16, .035), bevel=.004)
            peg = rod([nape + [0, -.004, -.06], nape + [0, -.004, .035], nape + [0, .02, .06]], .010, 10)
            w = join(wall, peg)
            out = drape(soft, f, pin, None, w.v[None], np.hstack([w.f, w.f[:, 2:]]), frames=95, mass=.42, bend=.8, tension=16, compression=14, shear=6, friction=8, gap=.004, self_gap=.004, wall_gap=.002, damping=14, air=3)
            self.nape = out[pin > .99].mean(0)
            return h, pose, b, (rest, out, f, WW, names)
        people.dressed = limp
        try:
            super().__init__(i, 'stand')
        finally:
            people.dressed = real

    def whole(self):
        m = self.cloth()
        m = m if isinstance(m, Mesh) else join(*m)
        extra = [x for x in [*self.buttons(), *self.pockets()] if np.isfinite(x.v).all()]
        out = join(m, *extra)
        out.r = out.r * 0
        return out.move(by=-self.nape)


def rail():
    c, parts = WALNUT, []
    for s in (-1, 1):
        parts.append(turned([[.0005, 2.050], [.014, 2.044], [.030, 2.016], [.034, 1.985], [.022, 1.955], [.014, 1.940], [.030, 1.925], [.042, 1.905], [.028, 1.880], [.027, 1.700], [.036, 1.560], [.033, 1.450], [.026, 1.435], [.034, 1.415], [.026, 1.395], [.024, .900], [.030, .500], [.042, .330], [.036, .300], [.046, .270], [.046, .120], [.036, .060], [.028, -.020]], WOOD, c, (s * 1.42, 0, 0), 28))
        for e in (-1, 1):
            leg = spline([[s * 1.42, .225, e * .02], [s * 1.42, .205, e * .110], [s * 1.42, .080, e * .200], [s * 1.42, -.030, e * .315], [s * 1.42, -.035, e * .350]], 28)
            parts.append(rod(leg, lambda t: .027 * (1 - .48 * t) * (1 + .7 * np.exp(-((t - .97) / .05) ** 2)), 13, WOOD, c, flat=.8))
    parts.append(plank((0, 1.735, 0), (2.80, .130, .030), WOOD, c, 'x', .004))
    parts.append(moulding([(-1.40, 1.800, 0), (1.40, 1.800, 0)][::-1], [(-.022, .004), (-.022, 0)][::-1], (0, 1, 0), WOOD, c, closed=False)) if False else None
    parts.append(plank((0, 1.815, .012), (2.86, .022, .100), WOOD, c, 'x', .007))
    parts.append(plank((0, 1.665, .012), (2.78, .014, .040), WOOD, c, 'x', .005))
    for k in range(7):
        x = (k - 3) * .38
        parts.append(lathe([[0, .006], [.016, .005], [.021, 0]], 20, BRASS, BRASSY).move(R([1, 0, 0], np.pi / 2), (x, 1.735, .015)))
        for pts, r in (([[x, 1.745, .015], [x, 1.748, .070], [x, 1.772, .112], [x, 1.800, .122]], .0075), ([[x, 1.725, .015], [x, 1.705, .045], [x, 1.704, .072], [x, 1.722, .084]], .0060)):
            parts.append(rod(spline(pts, 16), r, 12, BRASS, BRASSY))
            parts.append(ball(r * 2.0, pts[-1], BRASS, BRASSY, 16))
    return join(*[p for p in parts if p is not None])


def coats():
    whole = rail()
    fine, mid, far = [reduce(whole, 9000, .0008)], [reduce(whole, 2200, .010)], [coarse(whole, 600)]
    hung = {i: Hung(i).whole() for i in (0, 2, 4)}
    hat = people.hat(inside=True)
    hats = [reduce(hat, 2800, .004), reduce(hat, 520, .05), coarse(hat, 180)]
    rng = np.random.default_rng(5)
    order_ = [0, 2, 4, 0, None, 4, 2]
    for k, i in enumerate(order_):
        if i is None:
            continue
        x = (k - 3) * .38
        T = R([0, 1, 0], .22 * rng.normal()) * np.array([1 if k % 2 else -1, 1, 1])[None]
        m = hung[i].copy()
        m.v = m.v * [1 if k % 2 else -1, 1, 1]
        m.n = m.n * [1 if k % 2 else -1, 1, 1]
        if not k % 2:
            m.f = m.f[:, ::-1]
        m = m.move(R([0, 1, 0], .12 * rng.normal()), (x, 1.700, .080))
        for out, n, e in ((fine, 8000, .010), (mid, 1700, .08)):
            out.append(reduce(m, n, e))
        far.append(coarse(m, 420))
        tilt = R([1, 0, 0], .30 + .10 * rng.normal()) @ R([0, 1, 0], 6 * rng.random())
        for out, h in zip((fine, mid, far), hats):
            out.append(h.move(tilt, (x, 1.795, .128)))
    return [join(*q) for q in (fine, mid, far)]


# ------------------------------------------------------------------------------------------------ boat, balloon, lamps

def boat():
    """Clinker-built: planks lapped and riveted over steamed ribs."""
    L, parts = 2.35, []
    wide = lambda u: .72 * np.clip(1 - np.abs(u * 2 - 1) ** 2.6, 0, 1) ** .8 + .012
    rim_ = lambda u: .50 + .30 * np.abs(u * 2 - 1) ** 2.4
    deep = lambda u: .52 * (1 - .35 * np.abs(u * 2 - 1) ** 3)

    def hull(u, v, out=0.):
        a = v * np.pi / 2
        return np.stack([np.sin(a) * (wide(u) + out), rim_(u) - np.clip(np.cos(a), 0, 1) ** .75 * (deep(u) + out), (2 * u - 1) * L * np.ones_like(v * u)], -1)
    N, S = 72, 7
    c = np.array([.105, .072, .050])
    rng = np.random.default_rng(8)
    edges = np.linspace(.045, 1, S + 1)
    u = .5 - .5 * np.cos(np.linspace(.012, 1 - .012, N) * np.pi) * .9999
    for s in (-1, 1):
        for k in range(S):
            v0, v1 = edges[k] - .022 * (k > 0), edges[k + 1]
            w = np.linspace(0, 1, 5)
            U, W = np.meshgrid(u, w)
            V = v0 + (v1 - v0) * W
            # Each plank's lower edge lies outside the one below it.
            p = hull(U, V, .020 - .015 * W)
            p = p * [s, 1, 1]
            q, f = tube(p, close=False)
            nn = normals(q, triangles(f))
            if (nn[:, 0] * s).mean() < 0:
                f = f[:, ::-1]
            q, t, src = thick(q, f, .012)
            uv = np.stack([(W * .11 + k * .29 + (s > 0) * 1.83).ravel(), ((2 * U - 1) * L).ravel()], 1)[src]
            parts.append(Mesh(q, t, WOOD, normals(q, t), c * (1 + .25 * rng.normal() * .6), uv=uv))
            if k:   # rivets
                uu = np.linspace(.05, .95, 38)
                p = hull(uu, np.full(38, v0 + .010), .0215) * [s, 1, 1]
                n_ = unit(hull(uu, np.full(38, v0 + .010), .05) * [s, 1, 1] - p)
                parts += [screw(a, b, .0052, (.10, .075, .05)) for a, b in zip(p, n_)]
        # Gunwale, inside and out, and a rubbing strake.
        uu = np.linspace(.004, .996, 60)
        for off, y, r in ((.030, 0, .021), (-.012, -.004, .016)):
            p = np.stack([s * (wide(uu) + off * np.clip(np.minimum(uu, 1 - uu) * 22, .15, 1)), rim_(uu) + y, (2 * uu - 1) * L], 1)
            parts.append(rod(p, r, 9, WOOD, c * .9))
        # Rowlocks.
        o = np.array([s * .735, .575, .25])
        parts.append(plank(o + [0, .012, 0], (.050, .022, .16), WOOD, c * .8, 'z', .005))
        horn = np.linspace(-np.pi * .12, np.pi * 1.12, 22)
        parts.append(rod(o + np.stack([0 * horn, .075 - .034 * np.sin(horn), .034 * np.cos(horn)], 1), .0062, 9, IRON, (.06, .05, .045)))
        parts.append(rod([o + [0, .015, 0], o + [0, .042, 0]], .0085, 10, IRON, (.06, .05, .045)))
    # Keel, stem and stern.
    kz = np.linspace(-1, 1, 60)
    ku = (kz + 1) / 2
    keel = np.stack([0 * kz, rim_(ku) - deep(ku) - .035, kz * L], 1)
    parts.append(rod(keel, .030, 8, WOOD, c * .8, flat=.6))
    for e in (-1, 1):
        post = spline([[0, .375, e * 2.315], [0, .47, e * 2.332], [0, .70, e * 2.352], [0, .90, e * 2.375]], 20)
        parts.append(rod(post, lambda t: .036 * (1 - .15 * t), 10, WOOD, c * .85, flat=.7))
    # Ribs and the boards in the bottom.
    for z in np.linspace(-1.9, 1.9, 17):
        uu = (z / L + 1) / 2
        v = np.linspace(-1, 1, 41)
        p = np.stack([np.sin(v * np.pi / 2) * (wide(uu) - .012), rim_(uu) - np.clip(np.cos(v * np.pi / 2), 0, 1) ** .75 * (deep(uu) - .014), np.full(41, z)], 1)
        parts.append(rod(p, .0125, 7, WOOD, c * 1.05, flat=.7))
    for x in np.linspace(-.26, .26, 5):
        parts.append(plank((x, .085 + .10 * x * x, 0), (.095, .014, 2.3), WOOD, np.array(PINE) * .8, 'z', .003))
    for z in (-1.1, .10, 1.2):
        w = 2 * float(wide((z / L + 1) / 2)) - .05
        parts.append(plank((0, .362, z), (w, .034, .230), WOOD, np.array(PINE) * .85, 'x', .006))
        for s in (-1, 1):
            parts.append(plank((s * (w / 2 - .05), .400, z), (.080, .050, .030), WOOD, c, 'x', .008))
    parts += [plank((0, .20, z), (.060, .30, .030), WOOD, c, 'y') for z in (-1.1, .10, 1.2)]
    # A crook in the bow for the lantern, a coil of rope, a bailing tin.
    crook = spline([[0, .58, 2.10], [0, .95, 2.15], [0, 1.30, 2.20], [0, 1.46, 2.28], [0, 1.475, 2.38], [0, 1.400, 2.42], [0, 1.388, 2.40]], 44)
    parts.append(rod(crook, lambda t: .0135 * (1 - .35 * t), 11, IRON, (.05, .042, .040)))
    parts += [lathe([[.0135, .016], [.022, .010], [.022, -.010], [.0135, -.016]], 16, IRON, (.05, .042, .040), (0, y, z)) for y, z in ((.66, 2.108), (.80, 2.127))]
    turns = np.linspace(0, 2 * np.pi * 9, 330)
    r = .075 + .017 * (turns / 6.283 % 4.5)
    y = .222 + .020 * np.floor(turns / 6.283 / 4.5) + .004 * np.sin(turns * 1.3)
    parts.append(rod(np.stack([np.cos(turns) * r + .02, y, np.sin(turns) * r + 1.62], 1), lambda t: .0098 * (1 + .10 * np.sin(t * 2600)), 7, CORDS, CORD))
    parts.append(lathe([[.052, .090], [.054, .092], [.056, .089], [.050, .002], [.046, 0], [0, .001]], 26, IRON, (.10, .09, .085), (-.17, .185, -1.55)))
    parts.append(lathe([[0, .006], [.044, .006], [.052, .090]], 26, IRON, (.05, .045, .042), (-.17, .185, -1.55)))
    m = join(*parts)
    wet = step(.18, .05, m.v[:, 1] + .03 * fbm(m.v * 7, 2, 3))
    m.c = m.c * (1 - .45 * wet)[:, None] * (1 + .25 * fbm(m.v * [9, 9, 3], 3, 5))[:, None]
    return m


def oar():
    c = np.array(PINE) * .9
    x = np.linspace(-.55, 1.62, 40)
    shaft = rod(np.stack([x, 0 * x, 0 * x], 1), lambda t: np.interp(t, [0, .015, .065, .09, .35, 1], [.014, .0175, .0165, .0225, .0225, .0165]), 14, WOOD, c)
    leather = rod([[-.06, 0, 0], [.16, 0, 0]], .0250, 14, LEATHER, (.055, .030, .020))
    button = rod([[.15, 0, 0], [.175, 0, 0]], .0315, 16, LEATHER, (.055, .030, .020))
    u, w = np.meshgrid(np.linspace(-1, 1, 11), np.linspace(0, 1, 30))
    half = np.interp(w, [0, .12, .35, .92, .985, 1], [.017, .032, .066, .074, .066, .050])
    p = np.stack([1.56 + .74 * w, u * half, .020 * np.sin(w * 1.8) * 0 + .0165 * np.exp(-(u / .22) ** 2) * (1 - w) + .0045 * (1 - u ** 2)], -1)
    parts = [shaft, leather, button]
    for s in (1, -1):
        q, f = tube(p * [1, 1, s], close=False)
        t = triangles(f)
        n = normals(q, t)
        if n[:, 2].mean() * s < 0:
            t, n = t[:, ::-1], -n
        parts.append(Mesh(q, t, WOOD, n, c, uv=np.stack([u.ravel() * .07, w.ravel() * .74], 1)))
    for xx in (2.18, 2.24):
        parts.append(rod([[xx, -.075, .0], [xx, -.03, .0062], [xx, 0, .0066], [xx, .03, .0062], [xx, .075, 0], [xx, .03, -.0062], [xx, 0, -.0066], [xx, -.03, -.0062], [xx, -.075, 0]], .0022, 6, BRASS, (.22, .12, .06), ends=False))
    return join(*parts)


def balloon():
    t = np.linspace(0, 1, 40)
    a = np.pi * t
    r = np.sin(a) * .2 * (1 - .20 * t ** 2.2) * (1 + .03 * np.sin(np.pi * t))
    y = 2.02 + np.cos(a) * .25 - .062 * t ** 5
    skin = [[max(p, .0007), q] for p, q in zip(r, y)]
    skin = skin[:-2] + [[.014, 1.722], [.0085, 1.712], [.0060, 1.706]]
    parts = [lathe(skin, 56, RED_, (.36, .004, .010), crease=90)]
    # The neck, tied off, and its lip crumpled below the knot.
    th = np.linspace(0, 2 * np.pi, 41)[:-1]
    rows = [np.stack([np.cos(th) * k * (1 + w * np.cos(7 * th)), np.full(40, yy) + w * .010 * np.sin(5 * th), np.sin(th) * k * (1 + w * np.cos(7 * th))], 1) for k, yy, w in ((.0060, 1.706, 0), (.0050, 1.699, .05), (.0100, 1.688, .18), (.0165, 1.678, .28), (.0180, 1.675, .30), (.0150, 1.679, .28), (.0040, 1.692, .1))]
    neck = people.surface(np.stack(rows), RED_, (.30, .003, .008), closed=True)
    parts.append(outside(neck))
    o = np.linspace(0, 2 * np.pi * 3, 40)
    parts.append(rod(np.stack([np.cos(o) * .0066, 1.703 + .0005 * o, np.sin(o) * .0066], 1), .0010, 5, LINEN, (.38, .35, .31)))
    s = np.linspace(0, 1, 90)
    line = np.stack([np.sin(s * 7) * .03 * s * (1 - s) * 4, 1.703 * (1 - s), np.cos(s * 5) * .02 * (1 - s) * s * 4], 1)
    parts.append(rod(line, lambda q: .0013 * (1 + .12 * np.sin(q * 1500)), 5, LINEN, (.38, .35, .31)))
    loop = np.linspace(0, 2 * np.pi, 22)
    parts.append(rod(np.stack([np.sin(loop) * .016, -.022 + .022 * np.cos(loop), .003 * np.sin(loop * 2)], 1), .0013, 5, LINEN, (.38, .35, .31), ends=False))
    return join(*parts)


HANG, LAMP_HOOK = 14, (0, 2.56, .62)


def hanging(fine=True):
    from lantern import lantern
    lamp = lantern(fine)
    parts = [lamp.move(np.eye(3) * 1.7, (0, -HANG, 0))]
    # A tarred cord down to a ring and a hook.
    parts.append(rod([[0, 4, 0], [0, -HANG + (.16 if fine else .004), 0]], .0062, 5 if fine else 3, CLOTH, (.032, .026, .022), n=30 if fine else 3))
    if fine:
        t = np.linspace(0, 2 * np.pi, 26)
        parts.append(rod(np.stack([np.cos(t) * .022, -HANG + .132 + np.sin(t) * .022, 0 * t], 1), .0040, 8, IRON, TIN, ends=False))
        parts.append(rod(spline([[0, -HANG + .110, 0], [0, -HANG + .080, 0], [0, -HANG + .045, .016], [0, -HANG + .012, .018], [0, -HANG - .003, .002], [0, -HANG + .008, -.014]], 22), .0042, 8, IRON, TIN))
        w = np.linspace(0, 2 * np.pi * 7, 80)
        parts.append(rod(np.stack([np.cos(w) * .0085, -HANG + .165 + w * .0011, np.sin(w) * .0085], 1), .0022, 5, CORDS, CORD))
    return join(*parts)


def lamp(fine=True):
    """A shepherd's crook of wrought iron with a lantern on it."""
    from lantern import lantern
    c, parts = (.048, .044, .045), []
    seg = 30 if fine else 9
    parts.append(lathe([[.030, .392], [.044, .386], [.052, .372], [.044, .356], [.040, .340], [.052, .318], [.064, .296], [.060, .272], [.050, .262], [.074, .216], [.096, .160], [.108, .122], [.112, .104], [.128, .092], [.132, .078], [.132, -.30]], seg, IRON, c))
    if fine:
        for k in range(8):   # leaves cast into the foot
            a = k / 8 * 2 * np.pi
            u, v = np.meshgrid(np.linspace(-1, 1, 7), np.linspace(0, 1, 10))
            r = np.interp(v, [0, .3, .7, 1], [.114, .092, .062, .060]) + .006 * (1 - u ** 2) + .010 * v ** 4
            w = .032 * np.sin(np.pi * np.clip(v * .82 + .12, 0, 1))
            p = np.stack([u * w, .108 + .185 * v, np.sqrt(np.maximum(r ** 2 - (u * w) ** 2, 1e-6))], -1)
            q, f = tube(p, close=False)
            q, t, _ = thick(q, f if normals(q, triangles(f))[:, 2].mean() > 0 else f[:, ::-1], .006)
            parts.append(Mesh(q, t, IRON, normals(q, t), c).move(R([0, 1, 0], a)))
    a = np.pi - np.linspace(0, 1, 19)[1:] * np.pi * 1.02
    pts = np.array([[0, .3, 0], [0, 1.2, 0], [0, 2.1, 0], [0, 2.5, .005]] + [[0, 2.55 + np.sin(x) * .36, .31 + np.cos(x) * .31] for x in a])
    line = spline(pts, 110 if fine else 24)
    parts.append(rod(line, lambda t: (.034 - .018 * t) * (1 + (.018 * np.sin(t * 160) * (t < .6) if fine else 0)), 14 if fine else 6, IRON, c))
    # The end of the crook, beaten out and curled back, with a hook under it.
    end, d = line[-1], unit(line[-1] - line[-2])
    if fine:
        s = np.linspace(0, 1, 30)
        curl = end + np.stack([0 * s, -.004 - .040 * np.sin(s * 4.6) * (1 - .55 * s), .040 * (1 - np.cos(s * 4.6)) * (1 - .55 * s)], 1)
        parts.append(rod(curl, lambda t: .0155 * (1 - .62 * t), 10, IRON, c, flat=1.5))
        o = np.linspace(-.3, 4.4, 20)
        parts.append(rod(np.array(LAMP_HOOK) + np.stack([0 * o, .014 - .018 * np.cos(o) * -1 - .018, .018 * np.sin(o)], 1), .0055, 9, IRON, c))
        for y in (.86, 1.60):
            parts.append(lathe([[.030, .034], [.040, .030], [.044, .020], [.038, .010], [.050, 0], [.038, -.010], [.044, -.020], [.040, -.030], [.030, -.034]], 26, IRON, c, (0, y, 0)))
        # Scrolls in the crook's elbow.
        for y0, L, turn, way in ((2.02, .62, 8.6, 1), (2.00, .34, 9.5, -1)):
            t = np.linspace(0, 1, 90)
            th = -.12 + turn * t ** 2.1
            sp = np.stack([0 * t, y0 + way * np.cumsum(np.cos(th)) * L / 90, .030 + np.cumsum(np.sin(th)) * L / 90], 1)
            parts.append(rod(sp, lambda q: .0095 * (1 - .45 * q) * (1 + .7 * np.exp(-((q - 1) / .04) ** 2)), 9, IRON, c))
        parts.append(lathe([[.026, .028], [.036, .022], [.036, -.022], [.026, -.028]], 22, IRON, c, (0, 2.01, 0)))
        parts += [screw((np.sin(q) * .121, .096, np.cos(q) * .121), (0, 1, 0), .0095, c, IRON) for q in np.arange(6) / 6 * 2 * np.pi]
    else:
        parts.append(lathe([[.030, .034], [.050, 0], [.030, -.034]], 9, IRON, c, (0, 1.60, 0)))
    parts.append(lantern(fine).move(np.eye(3) * 1.55, (0, LAMP_HOOK[1], LAMP_HOOK[2])))
    return join(*parts)


# ------------------------------------------------------------------------------------------------ packing

#        how fine: triangles near, further, far; how far apart things shade each other
SIZES = dict(chair=(11000, 2600, 480), table=(52000, 13000, 2600), bed=(34000, 8000, 1500), sleeper=(20000, 5200, 1100), easel=(22000, 5000, 1000), brush=(1600, 300), mirror=(24000, 5200, 1000), clock=(36000, 8000, 1400),
             clockHand=(900, 200), pendulum=(2600, 500), phone=(18000, 4200, 800), receiver=(2400, 500), frame=(9000, 2000, 400), leaf=(12000, 2600, 500), stone=(14000, 2600, 400), stake=(2400, 500, 90), hatted=(7600, 1600, 300),
             boat=(40000, 8000, 1500), oar=(2600, 500, 90), balloon=(5200, 1200, 260), hat=(8000, 1800, 300))
MAKE = dict(chair=chair, table=table, bed=bed, easel=easel, brush=brush, mirror=mirror, clock=clock, clockHand=clock_hand, pendulum=pendulum, phone=phone, receiver=receiver, frame=door_frame, leaf=door_leaf, stone=stone,
            stake=stake, hatted=lambda: stake(True), boat=boat, oar=oar, balloon=balloon, hat=lambda: people.hat(inside=True))


def write(name, folder):
    hair = None
    if name == 'sleeper':
        m, hair = sleeper()
    elif name in ('lamp', 'hanging'):
        make = dict(lamp=lamp, hanging=hanging)[name]
        a, b = make(True), make(False)
        levels = [reduce(a, 26000, .0004), b, coarse(b, 700)]
        m = a
    elif name == 'coats':
        levels = coats()
        for q in levels:
            shade(q, rays=48, reach=.25, lift=.002)
        m = levels[0]
    else:
        m = MAKE[name]()
    if name in SIZES:
        size = float((m.v.max(0) - m.v.min(0)).max())
        shade(m, rays=64, reach=min(.35, size * .3), lift=.0008 if size > .4 else .0003)
        # Detail is worth so many metres of error, whatever the size of the thing.
        levels = [reduce(m, SIZES[name][0], .0010 / size)] + [reduce(m, n, e / size) for n, e in zip(SIZES[name][1:2], (.012,))] + [coarse(m, n) for n in SIZES[name][2:]]
    np.savez(f'{folder}/{name}.npz', v=m.v, f=np.hstack([m.f, m.f[:, 2:]]), c=np.clip(m.c * (.25 + .75 * m.a[:, None]), 0, 1))
    if hair:
        np.savez(f'{folder}/{name}h.npz', p=hair[0], w=hair[1], c=hair[2])
    size = float((m.v.max(0) - m.v.min(0)).max())
    Pack().add(name, levels, hair=hair, fine=.00005 * max(1, size)).save(f'{folder}/{name}.bin')


ALL = [*MAKE, 'sleeper', 'coats', 'lamp', 'hanging']
if __name__ == '__main__':
    for name in sys.argv[2:] or ALL:
        write(name, sys.argv[1])
