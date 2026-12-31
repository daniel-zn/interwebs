"""A carrion crow, standing and flying: every quill and most of the small feathers, laid the way they lie."""
import sys
import numpy as np
from scipy.spatial import cKDTree
from faces import Strands, comb, scatter
from human import fbm, normals, rot, triangles
from pack import Mesh, Pack, coarse, join, reduce, shade
from sculpt import Clay, both, cone, egg, mesh
from shapes import FEATHER, FUR, HORN, VANE, WET, ball, rod, spline
from skin import step

INK, SHAFT, BEAK = np.array([.0135, .0140, .0185]), np.array([.030, .028, .028]), np.array([.020, .019, .020])
unit = lambda a: a / np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-9)


def outline(v):
    """How wide a feather is along its length."""
    return np.sqrt(np.clip(v * 4.5 + .10, 0, 1)) * np.sqrt(np.clip(1 - np.clip(v, 0, 1) ** 4.5, 0, 1)) + .015


def vanes(P, N, W, across=3, lead=None, camber=.10, tone=1.0, bare=.0):
    """Feathers along the lines P (n, k, 3), facing N, half as wide as W. `lead` makes one vane narrower than the other."""
    n, k = P.shape[:2]
    t = np.gradient(P, axis=1)
    t = unit(t)
    side = unit(np.cross(N, t))
    v = np.linspace(0, 1, k)
    shape_ = outline(np.clip((v - bare) / (1 - bare), 0, 1))[None, :] * np.asarray(W).reshape(-1, 1)
    u = np.linspace(-1, 1, across)
    wide = np.ones((n, across)) * np.abs(u)
    if lead is not None:
        wide = np.where(u[None] * np.sign(lead)[:, None] > 0, wide * (1 - np.abs(lead)[:, None]), wide * 1.12)
    x = np.sign(u)[None] * wide
    q = P[:, :, None] + side[:, :, None] * (x[:, None, :, None] * shape_[:, :, None, None]) - N[:, :, None] * ((x ** 2)[:, None, :, None] * shape_[:, :, None, None] * camber)
    i = np.arange(n)[:, None, None] * k * across + np.arange(k - 1)[None, :, None] * across + np.arange(across - 1)[None, None]
    f = np.stack([i, i + 1, i + across + 1, i + across], -1).reshape(-1, 4)
    f = f[:, [0, 3, 2, 1]]
    q = q.reshape(-1, 3)
    t3 = triangles(f)
    nn = normals(q, t3)
    if (nn * np.repeat(N.reshape(-1, 3), across, 0)).sum(1).mean() < 0:
        t3, nn = t3[:, ::-1], -nn
    L = np.linalg.norm(np.diff(P, axis=1), axis=2).sum(1)
    uv = np.stack([np.tile(np.tile(u, (k, 1))[None], (n, 1, 1)), np.tile(np.tile(v[:, None], (1, across))[None], (n, 1, 1))], -1).reshape(-1, 2)
    r = np.zeros((len(q), 4))
    r[:, 0] = np.repeat(np.clip(L / 320, 0, 1), k * across)
    c = np.repeat(INK[None] * np.asarray(tone).reshape(-1, 1) * np.ones((n, 1)), k * across, 0)
    return Mesh(q, t3, VANE, nn, c, uv=uv, r=r)


def coat(v, f, mask, flow, count, size, rng, k=4, rise=1.6, ragged=.12):
    """Small feathers all over a skin, following it."""
    n = normals(v, f)
    tree = cKDTree(v)
    fi, b = scatter(v, f, mask, count, rng)
    p = (v[fi] * b[:, :, None]).sum(1)
    L = size(p) * (.8 + .4 * rng.random(len(p)))
    line, face = [], []
    d = None
    for j in range(k):
        i = tree.query(p, k=3)[1]
        m = unit(n[i].mean(1))
        near = v[i].mean(1)
        p = p - m * ((p - near) * m).sum(1, keepdims=True)
        t = j / (k - 1)
        line.append(p + m * (.3 + rise * (.4 + .6 * t))[..., None] if np.ndim(rise) else p + m * (.3 + rise * (.4 + .6 * t)))
        face.append(m)
        w = flow(p)
        if d is None:
            jitter = rng.normal(size=p.shape) * ragged
        d = unit(w + jitter)
        d = unit(d - m * (d * m).sum(1, keepdims=True))
        p = p + d * (L / (k - 1))[:, None]
    return vanes(np.stack(line, 1), np.stack(face, 1), L * .30, 3, tone=.75 + .5 * rng.random(len(p)))


def quills(root, tip, n, width, k, across, lead, bow=0., twist=None, bare=.0, rng=None):
    root, tip, n = [np.asarray(a, float) for a in (root, tip, n)]
    t = np.linspace(0, 1, k)[None, :, None]
    d = tip - root
    N = unit(n - unit(d) * (n * unit(d)).sum(1, keepdims=True))
    if twist is not None:
        s = np.cross(unit(d), N)
        N = unit(N + s * np.asarray(twist).reshape(-1, 1))
    P = root[:, None] + d[:, None] * t + N[:, None] * (np.asarray(bow).reshape(-1, 1, 1) * np.linalg.norm(d, axis=1)[:, None, None] * 4 * t * (1 - t))
    F = np.repeat(N[:, None], k, 1)
    parts = [vanes(P, F, width, across, lead=lead, camber=.10, bare=bare)]
    if across > 2:   # the shafts
        w = np.asarray(width).reshape(-1) * np.ones(len(root))
        parts += [rod(p + m * .25, lambda q, w=w_: (.045 * w + .25) * (1 - .8 * q), 4, FEATHER, SHAFT, ends=False) for p, m, w_ in zip(P, F, w)]
    return join(*parts)


def head(at, flying=False):
    """The skull and bill: at is where the middle of the skull goes."""
    o = np.array(at, float)
    h = Clay()
    h.add(egg(o, (24, 26, 33)))
    h.add(egg(o + [0, -8, 14], (18, 17, 26)), 10)
    h.add(both(lambda s: egg(o + [s * 13, 5, 20], (9, 5, 12))), 6)
    h.cut(both(lambda s: egg(o + [s * 21.5, 2.5, 17], (5.0, 4.6, 5.0))), 2)
    return h


def bill(at):
    o = np.array(at, float)
    a = np.linspace(0, 2 * np.pi, 25)[:-1]
    out = []
    for low in (0, 1):
        k = np.linspace(0, 1, 22)
        rings = []
        for t in k:
            z = 26 + 58 * t * (1 if not low else .955)
            w = (10.2 * (1 - t) ** .72 + .55 * (1 - t) + .3) * (1 if not low else .86)
            if not low:
                top = 3.0 + 9.6 * np.sqrt(np.clip(1 - t ** 2.3, 0, 1)) - 3.6 * t ** 2.2 - 3.0
                base = -2.0 - 1.4 * np.sin(np.pi * t) * .4 - 3.6 * t ** 4
            else:
                top = -2.4 - 1.4 * np.sin(np.pi * t) * .4 - 2.0 * t ** 4
                base = -2.6 - 7.2 * (1 - t) ** .60 - 1.4 * t ** 3
            c, s = np.cos(a), np.sin(a)
            y = np.where(s > 0, top * 1.0, base)
            m = (top + base) / 2
            hh = max((top - base) / 2, .15)
            pw = .82 if not low else .9
            x = np.sign(c) * np.abs(c) ** pw * w * np.where(s > 0, 1 if not low else 1.0, 1.0)
            yy = m + np.sign(s) * np.abs(s) ** pw * hh
            rings.append(np.stack([x, yy - 3, np.full(24, z)], 1) + o)
        from cloth import tube
        v, f = tube(np.stack(rings))
        f = triangles(f)
        n = normals(v, f)
        if (n * (v - v.mean(0))).sum(1).mean() < 0:
            f, n = f[:, ::-1], -n
        c = BEAK * (1 + .5 * fbm(v / [3, 3, 11], 3, 5))[:, None]
        out.append(Mesh(v, f, FEATHER, n, c))
    return join(*out)


def foot(o, s, grip=0.):
    """Four toes, scaled and clawed. grip closes them."""
    parts = []
    for a, L, back in ((-.42, 33, 0), (0, 42, 0), (.42, 34, 0), (np.pi, 24, 1)):
        d = np.array([np.sin(a), 0, np.cos(a)])
        n = 13
        q = np.linspace(0, 1, n)
        th = grip * q * 2.4
        pts = o + np.outer(q * L * np.cos(th * .6), d) + np.outer(-q * L * np.sin(th * .6) + (1 - q) * 3.0 * (1 - grip), [0, 1, 0])
        r = lambda t, w=(3.1 if not back else 3.3): w * (1 - .32 * t) * (1 + .13 * np.cos(t * 2 * np.pi * (4 if not back else 2))) * (1 + .05 * np.cos(t * 60))
        parts.append(rod(pts, r, 9, HORN, INK * 1.5, n=26))
        e, w = pts[-1], unit(pts[-1] - pts[-2])
        claw = np.array([e - w, e + w * 5 + [0, 1.2 * (1 - grip), 0], e + w * 9.5 + [0, -1.0, 0], e + w * 12 + [0, -4.6, 0]])
        parts.append(rod(claw, lambda t: 1.9 * (1 - t) ** .8 + .12, 6, HORN, BEAK, n=8))
    return parts


def eye(o):
    out = []
    for s in (1, -1):
        out.append(ball(4.6, o + np.array([s * 17.6, 2.5, 17]), WET, (.012, .008, .007), 20))
        a = np.linspace(0, 2 * np.pi, 19)
        ring = o + np.stack([np.full(19, s * 20.4) - s * .8 * np.abs(np.cos(a)), 2.5 + 3.9 * np.sin(a), 17 + 4.3 * np.cos(a)], 1)
        out.append(rod(ring, .7, 5, HORN, INK * 1.6, ends=False))
    return out


def bristles(o, rng, n=70):
    a = rng.random(n) * 2 * np.pi
    a = a[np.sin(a) > -.35]
    m = len(a)
    r = o + np.stack([np.cos(a) * 9.5, np.sin(a) * 8 + 0, np.full(m, 25.)], 1)
    d = unit(np.stack([np.cos(a) * .10, .10 * np.sin(a) - .05, np.ones(m)], 1))
    L = 17 + 9 * rng.random(m)
    N = unit(np.stack([np.cos(a), np.sin(a) + .2, np.zeros(m)], 1))
    P = r[:, None] + d[:, None] * (np.linspace(0, 1, 4)[None] * L[:, None])[..., None] - N[:, None] * (np.linspace(0, 1, 4)[None] ** 2 * 2.5)[..., None]
    return vanes(P, np.repeat(N[:, None], 4, 1), np.full(m, 1.1), 3)


def crow(flying, fine=True, seed=8):
    rng = np.random.default_rng(seed)
    o = np.array([0, 26, 150.]) if flying else np.array([0, 262, 90.])
    line = np.array([[0, 24, 180], [0, 25, 150], [0, 16, 110], [0, 4, 50], [0, 0, -30], [0, 4, -110], [0, 8, -270]] if flying else
                    [[0, 262, 130], [0, 266, 88], [0, 240, 58], [0, 190, 28], [0, 150, -30], [0, 122, -100], [0, 78, -270]], float)
    axis = spline(line, 90)
    along = unit(np.gradient(axis, axis=0))
    tree = cKDTree(axis)
    flow = lambda p: along[tree.query(p)[1]] + [0, -.10 if not flying else 0, 0]
    b = Clay()
    if flying:
        b.add(egg((0, 0, 12), (41, 38, 88)))
        b.add(cone((0, 14, 96), (0, 6, 60), 25, 33), 18)
        b.add(cone((0, 3, -50), (0, 6, -112), 28, 13), 22)
        b.add(both(lambda s: cone((s * 26, 18, 48), (s * 60, 21, 44), 17, 12)), 14)
    else:
        b.add(egg((0, 164, 0), (46, 50, 92), rot([1, 0, 0], .42)))
        b.add(cone((0, 236, 66), (0, 200, 40), 26, 40), 22)
        b.add(egg((0, 218, 78), (20, 22, 17)), 14)                         # the crop and shaggy throat
        b.add(cone((0, 140, -60), (0, 121, -108), 29, 13), 20)
        b.add(both(lambda s: egg((s * 41, 172, 2), (15, 33, 72), rot([1, 0, 0], .50))), 12)
        b.add(both(lambda s: cone((s * 30, 130, -8), (s * 33, 84, -14), 21, 7.5)), 12)
    skull = head(o)
    b.add(skull, 12)
    lo, hi = ((-90, -50, -140), (90, 65, 200)) if flying else ((-75, 65, -140), (75, 300, 150))
    v, f = b.skin(lo, hi, 4.2 if fine else 9.0, 2)
    f = triangles(f)
    parts = [Mesh(v, f, FEATHER, normals(v, f), INK * .8)]
    if fine:
        beak = step(15, 11, np.hypot(v[:, 0], v[:, 1] - o[1] + 3)) * step(24, 28, v[:, 2] - o[2])
        eyes = np.maximum(*[step(6.4, 5.4, np.linalg.norm(v - o - [s * 21, 2.5, 17], axis=1)) for s in (1, -1)])
        mask = (1 - beak) * (1 - eyes)
        d = np.linalg.norm(v - o, axis=1)
        size = lambda p: 8 + 19 * step(26, 90, np.linalg.norm(p - o, axis=1))
        small = mask * step(62, 40, d)
        parts.append(coat(v, f, small, flow, 1100, lambda p: np.full(len(p), 6.5) + 6 * step(24, 48, np.linalg.norm(p - o, axis=1)), rng, 3, .7))
        parts.append(coat(v, f, mask * step(44, 66, d) * (step(90, 110, v[:, 1]) if not flying else 1), flow, 900, size, rng, 5, 1.4))
        if not flying:   # throat hackles and trousers
            parts.append(coat(v, f, step(250, 236, v[:, 1]) * step(186, 200, v[:, 1]) * step(56, 74, v[:, 2]), lambda p: np.tile([0, -1., .12], (len(p), 1)), 130, lambda p: np.full(len(p), 25.), rng, 4, 5., .25))
            parts.append(coat(v, f, step(130, 112, v[:, 1]) * step(18, 26, np.abs(v[:, 0])), lambda p: np.tile([0, -1., -.15], (len(p), 1)), 150, lambda p: np.full(len(p), 15.), rng, 4, 1.4))
        parts.append(bristles(o, rng))
    k, across = (9, 5) if fine else (4, 2)
    parts += [bill(o)] if fine else [reduce(bill(o), 60, .2)]
    parts += eye(o) if fine else []
    q = lambda n: np.linspace(0, 1, n)
    # The tail.
    t = np.linspace(-1, 1, 11)
    order = np.abs(t)
    if flying:
        root = np.stack([t * 9, 6 - order * 2, np.full(11, -92.)], 1)
        tip = np.stack([t * 78, 3 - order * 7, -272 + 34 * order ** 2], 1)
        up = np.stack([t * .15, np.ones(11), np.zeros(11)], 1)
    else:
        root = np.stack([t * 9, 127 - order * 3, np.full(11, -84.)], 1)
        tip = np.stack([t * 27, 76 - order * 6, -266 + 16 * order ** 2], 1)
        up = np.stack([t * .5, np.ones(11), np.full(11, -.3)], 1)
    parts.append(quills(root, tip, up, np.full(11, 15.5), k, across, -t * .3, bow=.012, twist=t * .10))
    for s in (1, -1):
        S = np.array([s, 1, 1])
        if flying:
            # Primaries fan out from the hand, secondaries hang off the forearm.
            u = q(10)
            root = np.stack([232 + 76 * u, 24 - 1 * u, 66 - 4 * u], 1)
            a = np.radians(76 - 62 * u ** .92)
            L = 150 + 66 * np.sin(np.pi * np.clip(u * .80 + .06, 0, 1)) ** .8
            tip = root + np.stack([np.cos(a), .10 + .05 * u, -np.sin(a)], 1) * L[:, None]
            parts.append(quills(root * S, tip * S, np.tile([0, 1., 0], (10, 1)), 14.5 - 3.4 * u, k, across, -s * (.35 + .3 * u), bow=-.02, twist=-s * .11, bare=.03))
            u = q(11)
            root = np.stack([40 + 190 * u, 20 + 4 * u, 20 + 38 * u ** 1.5], 1)
            tip = root + np.stack([-6 + 34 * u, np.full(11, -6.), -(122 + 14 * np.sin(np.pi * u))], 1)
            parts.append(quills(root * S, tip * S, np.tile([0, 1., 0], (11, 1)), np.full(11, 16.0), k, across, np.full(11, -s * .2), bow=.030, twist=-s * .11))
            for face in (1, -1):
                for row, (n, L0, y, z0, w) in enumerate(((22, 62, 3.2, 8, 10.), (26, 40, 5.2, 15, 8.), (30, 24, 6.4, 24, 6.), (30, 16, 5.6, 32, 5.)) if fine else ((9, 66, 3.2, 8, 20.), (9, 36, 5.6, 20, 18.))):
                    u = q(n)
                    x = 32 + 280 * u
                    front = np.interp(x, [32, 120, 235, 312], [50, 36, 89, 76])
                    root = np.stack([x, 22 + face * y * (1 - .35 * u), front - 36 + z0], 1)
                    b_ = np.radians(np.interp(x, [44, 200, 312], [96, 84, 34]))
                    tip = root + np.stack([np.cos(b_), np.full(n, -.02 * face), -np.sin(b_)], 1) * (L0 * (1 - .25 * u))[:, None]
                    parts.append(quills(root * S, tip * S, np.tile([0, 1. * face, 0], (n, 1)), np.full(n, w), 5 if fine else 3, 2 if not fine else 2, None, bow=.05, twist=-s * .1 * face))
            arm = spline([[40, 20, 44], [120, 22, 24], [235, 24, 76], [312, 23, 66]], 24) * S
            parts.append(rod(arm, lambda t: 8.5 * (1 - .65 * t), 8 if fine else 4, FEATHER, INK))
            if fine:
                legs = [rod([[s * 15, -26, -66], [s * 14, -27, -110]], 2.6, 7, HORN, INK * 1.4), *foot(np.array([s * 14, -27, -112.]), s, .8)]
                parts += [m if i == 0 else m for i, m in enumerate(legs)]
        else:
            # Folded: the long quills run back along the tail, the shorter ones lie over them.
            u = q(8)
            root = np.stack([58 - 5 * u, 176 - 14 * u, 8 - 6 * u], 1)
            tip = np.stack([20 + 9 * u, 101 - 8 * u, -232 + 74 * u ** 1.4], 1)
            parts.append(quills(root * S, tip * S, np.tile([s * 1., .35, 0], (8, 1)), np.full(8, 9.5), k, across, np.full(8, -s * .4), bow=.045 - .010 * u, twist=s * (.10 - .16 * u)))
            u = q(8)
            root = np.stack([58 - 7 * u, 180 + 20 * u, 14 - 10 * u], 1)
            tip = np.stack([36 - 8 * u, 118 + 26 * u, -128 + 2 * u], 1)
            parts.append(quills(root * S, tip * S, np.tile([s * 1., .55, 0], (8, 1)) + np.outer(u, [0, .5, 0]), np.full(8, 13.5), k, across, np.full(8, -s * .2), bow=.075, twist=s * .06))
            for L0, x0, n, w in ((62, 61.5, 9, 10.5), (40, 62, 9, 9.5)) if fine else ():
                u = q(n)
                root = np.stack([x0 - 6 * u ** 2, 172 + 34 * u, 38 - 22 * u - (62 - L0) * -.55], 1)
                tip = root + np.stack([-6 - 4 * u, -.42 * L0 + 6 * u, np.full(n, -.88 * L0)], 1)
                parts.append(quills(root * S, tip * S, np.tile([s * 1., .4, 0], (n, 1)) + np.outer(u, [0, .5, 0]), np.full(n, w), 5, 3, None, bow=.05, twist=s * .06))
            # Legs.
            ankle, heel = np.array([s * 33, 86, -14.]), np.array([s * 34, 6.5, 6.])
            parts.append(rod([ankle + [0, 6, 0], ankle, (ankle + heel) / 2 + [0, 0, -1], heel], lambda t: 3.4 * (1 + .30 * np.exp(-((t - .06) / .10) ** 2) + .20 * np.exp(-((t - 1) / .08) ** 2)) * (1 + .045 * np.cos(t * 95)), 9 if fine else 4, HORN, INK * 1.5, n=44 if fine else 3))
            parts += foot(heel - [0, 3.2, 0], s) if fine else [rod([heel, heel + [s * -8, -4, 34]], 3, 3, HORN, INK * 1.5), rod([heel, heel + [s * 8, -4, 30]], 3, 3, HORN, INK * 1.5)]
    m = join(*parts)
    m.v = m.v * .001
    shade(m, rays=48, reach=.05, lift=.0006)
    if not fine:
        return m
    # The loose ends of the small feathers, hair by hair.
    hairs, vm, n = Strands(4), v * .001, normals(v, f)
    skin = cKDTree(vm)
    mask = mask * (1 - np.maximum(*[step(15, 11, np.linalg.norm(v - o - [s * 21, 2.5, 15], axis=1)) for s in (1, -1)]))
    for count, where, L, wide, lift in ((3600, mask * step(74, 50, d), .0085, .00026, .10), (3400, mask * step(50, 74, d) * (step(88, 104, v[:, 1]) if not flying else 1), .021, .00034, .16)):
        fi, w = scatter(vm, f, where, count, rng)
        a, up = [(q_[fi] * w[:, :, None]).sum(1) for q_ in (vm, n)]
        P = comb(a + up * .0012, up, unit(flow(a * 1000)), L * (.6 + .7 * rng.random(len(a))), skin, n, rng, steps=4, lift=lift, fall=.06, clear=.0022, wild=.12)
        hairs.add(P, wide * (.7 + .6 * rng.random(len(a))), np.clip(INK * 1.3 * np.exp(rng.normal(size=(len(a), 1)) * .5), 0, 1))
    P, w, col = hairs.all()
    return m, (P, w, col, np.full(len(P), .8), np.zeros((len(P), 4)), FUR)


if __name__ == '__main__':
    out = sys.argv[1]
    for name, flying in (('crow', False), ('crowFlying', True)):
        (a, hairs), b = crow(flying), crow(flying, False)
        print(name, len(a.f), len(b.f), a.v.min(0).round(3), a.v.max(0).round(3))
        np.savez(f'{out}/{name}.npz', v=a.v, f=np.hstack([a.f, a.f[:, 2:]]), c=a.c * 2.2 * (.3 + .7 * a.a[:, None]))
        np.savez(f'{out}/{name}h.npz', p=hairs[0], w=hairs[1], c=hairs[2] * 2.2)
        Pack().add(name, [reduce(a, 26000, .004), reduce(b, 3200, .05), coarse(b, 480)], hair=hairs, fine=.0001).save(f'{out}/{name}.bin')
