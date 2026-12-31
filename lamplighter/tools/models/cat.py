"""A long-haired cat, pale with a dark face, ears, feet and tail, sitting up straight with its tail round its feet."""
import sys
import numpy as np
from scipy.spatial import cKDTree
from body import relax
from cloth import thick, tube
from faces import Strands, comb, scatter
from human import noise3, fbm, normals, rot, triangles
from pack import Mesh, Pack, coarse, join, openness, reduce, shade
from sculpt import Clay, both, cone, egg, mesh
from shapes import CATEYE, FUR, HORN, SKIN, rod, spline
from skin import step

PELT = 12
CREAM, SEAL, NOSE = np.array([.36, .305, .25]), np.array([.032, .021, .017]), np.array([.060, .030, .030])
EYE = np.array([26.5, 392.5, 132.5])
AXIS = np.array([.20, .02, .98]) / np.linalg.norm([.20, .02, .98])
R = 14.0
TAIL = spline([[0, 62, -135], [70, 42, -165], [142, 33, -110], [168, 32, -10], [140, 30, 85], [70, 27, 138], [8, 26, 146]], 40)


def head():
    h = Clay()
    h.add(egg((0, 396, 66), (47, 42, 55)))
    h.add(egg((0, 416, 92), (35, 25, 34)), 14)
    h.add(both(lambda s: egg((s * 31, 376, 88), (26, 25, 33))), 14)       # cheeks
    h.add(both(lambda s: egg((s * 25, 409, 119), (19, 9.5, 18))), 9)        # brows
    h.add(cone((0, 407, 116), (0, 384, 147), 19, 11), 12)                # bridge of the nose
    h.add(both(lambda s: cone((s * 24, 358, 92), (0, 351, 134), 14, 9)), 9)  # jaw
    h.add(both(lambda s: egg((s * 11.0, 367.5, 147), (14.5, 11.5, 14))), 4)  # whisker pads
    h.add(egg((0, 352.5, 142), (11, 7.5, 11)), 4)                         # chin
    h.add(egg((0, 380.0, 158.0), (7.6, 5.2, 5.4)), 4)                   # nose
    h.cut(both(lambda s: egg((s * 3.6, 378.2, 163), (1.7, 1.4, 3))), 1.0)
    h.cut(both(lambda s: egg((s * 6.0, 377.6, 161.5), (2.6, .7, 2.6), rot([0, 0, 1], s * .5))), .8)
    h.cut(egg((0, 369.5, 160.5), (.7, 7.5, 5)), 1.4)                      # the split under it
    h.cut(both(lambda s: cone((0, 361.6, 158), (s * 13, 357.8, 148), 1.0, .8)), 1.5)  # the mouth
    h.cut(both(lambda s: cone((s * 13, 357.8, 148), (s * 21, 360.5, 134), .8, .5)), 1.5)

    # Eyes: a socket, a ball in it, and lids with an almond between them.
    def lids(p):
        out = np.full(p.shape[:-1], 99.)
        for s in (1, -1):
            c, ax = EYE * [s, 1, 1], AXIS * [s, 1, 1]
            q = p - c
            near = np.abs(np.linalg.norm(q, axis=-1) - (R + 1.1)) - 1.3
            z = q @ ax
            side = np.cross([0, 1, 0], ax) * s
            side /= np.linalg.norm(side)
            up = np.cross(ax, side) * s
            x, y = q @ side, q @ up
            y = y - x * .16                                               # outer corners higher
            top = 8.6 * np.sqrt(np.clip(1 - (np.abs(x + 1.0) / 13.0) ** 2.2, 0, 1))
            low = 7.6 * np.sqrt(np.clip(1 - (np.abs(x - .5) / 13.0) ** 2.0, 0, 1))
            gap = np.where(y > 0, top - y, low + y)                       # > 0 inside the opening
            shell = np.maximum(near, np.where(z > 0, gap, -99) * .9)
            shell = np.maximum(shell, -(z + 7))
            out = np.minimum(out, shell)
        return out
    h.cut(both(lambda s: egg(EYE * [s, 1, 1], (R + .4,) * 3)), 2.0)
    h.add(lids, 2.0)
    return h


def trunk():
    b = Clay()
    b.add(cone((0, 262, 26), (0, 160, -18), 56, 76))
    b.add(cone((0, 128, -52), (0, 100, -92), 80, 68), 30)
    b.add(cone((0, 335, 38), (0, 285, 26), 41, 50), 24)
    b.add(both(lambda s: egg((s * 42, 226, 40), (29, 54, 37))), 18)
    b.add(both(lambda s: egg((s * 74, 88, -40), (38, 72, 80), rot([1, 0, 0], -.25))), 16)
    b.add(both(lambda s: cone((s * 74, 24, -34), (s * 66, 17, 52), 19, 15)), 10)
    b.add(both(lambda s: egg((s * 65, 15, 66), (19, 14.5, 22))), 6)
    b.add(both(lambda s: cone((s * 40, 212, 62), (s * 35, 112, 82), 29, 18.5)), 14)
    b.add(both(lambda s: cone((s * 35, 112, 82), (s * 33, 34, 88), 18.0, 14.5)), 6)
    b.add(both(lambda s: egg((s * 33, 15, 100), (19, 14.5, 23))), 6)
    for x0, z0 in ((33, 117), (65, 83)):
        for dx, dz in ((-12.5, -5), (-4.4, 0), (4.4, 0), (12.5, -5)):
            b.add(both(lambda s, x=x0 + dx, z=z0 + dz: egg((s * x, 9.5, z), (5.4, 8.6, 10))), 2.2)
    for i in range(len(TAIL) - 1):
        t = i / (len(TAIL) - 1)
        r = 19 - 6 * t
        b.add(cone(TAIL[i], TAIL[i + 1], r, r), 5 if i else 16)
    floor = lambda p: 1.0 - p[..., 1]
    b.cut(lambda p: p[..., 1] - 1.0 if False else -floor(p) * 1.0, 2) if False else None
    return b


def ear(s):
    """A cone of skin open towards the front and side."""
    base, tip = np.array([36, 422, 64.]), np.array([60, 482, 58.])
    up = (tip - base) / np.linalg.norm(tip - base)
    face = np.array([.42, 0, .9])
    face -= up * (face @ up)
    face /= np.linalg.norm(face)
    side = np.cross(up, face)
    L = np.linalg.norm(tip - base)
    rows = []
    for t in np.r_[-.28, -.12, np.linspace(0, .97, 15), .995]:
        w = 30 * np.clip(1 - max(t, 0) ** 1.7, .004, 1) ** .72 * (1 + .12 * np.sin(np.pi * np.clip(t, 0, 1)))
        a = np.linspace(-1, 1, 19)
        bend = 1.45 - .75 * np.clip(t, 0, 1)
        x = np.sin(a * bend) / np.sin(min(bend, 1.45)) * w
        z = -(np.cos(a * bend) - np.cos(bend)) * w * .72
        x = x + 2.0 * (a > .55) * np.sin((a - .55) / .45 * np.pi) * (t > 0) * np.exp(-((t - .12) / .12) ** 2) * 2
        lean = 5 * np.clip(t, 0, 1) ** 2
        rows.append(base + up * L * t + np.outer(x, side) + np.outer(z + lean, face))
    v, f = tube(np.stack(rows), close=False)
    v, t, src = thick(v, f, 1.5)
    if s < 0:
        v = v * [-1, 1, 1]
        t = t[:, ::-1]
    return v, t, src < 0, face * [s, 1, 1], up * [s, 1, 1], base * [s, 1, 1], side * [s, 1, 1]


def build(seed=4):
    rng = np.random.default_rng(seed)
    hv, hf = head().skin((-80, 335, 0), (80, 450, 172), 1.7, 2)
    bv, bf = trunk().skin((-130, -3, -200), (200, 345, 172), 4.6, 2)
    # Only the front of the head is seen without fur; what is inside the neck goes.
    keep = ~((hv[hf][:, :, 1].mean(1) < 352) & (hv[hf][:, :, 2].mean(1) < 60))
    parts = [mesh(hv, hf[keep], PELT, CREAM), mesh(bv, bf, PELT, CREAM)]
    ears = []
    for s in (1, -1):
        v, t, _, face, up, base, side = ear(s)
        ears.append((mesh(v, t, PELT, CREAM), face, up, base, side))
    parts += [e[0] for e in ears]
    n_head = len(parts[0].v)
    pelt = join(*parts)
    p = pelt.v * 1000
    x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
    which = np.repeat(np.arange(4), [len(q.v) for q in parts])
    tail_d, tail_i = cKDTree(TAIL).query(p)
    wob = fbm(p / 26, 3, 3)
    # Points: the face mask, ears, legs below the elbow, and the tail.
    mask = step(62, 40, np.hypot(x * np.where(y > 392, 1 + (y - 392) * .030, .92), np.hypot((y - 381) * .82, np.maximum(0, 150 - z) * .55)) + 5 * wob) * (which == 0)
    dark = np.maximum.reduce([mask, (which >= 2) * step(418, 436, y + 4 * wob), step(118, 52, y + 14 * wob) * step(40, 62, z) * (which == 1) * (x < 58),
                              step(40, 22, y + 5 * wob) * step(-20, 15, z) * (which == 1), step(30, 22, tail_d) * step(1.0, 5, tail_i)])
    c = CREAM * (1 + .12 * wob[:, None]) * (1 - .22 * step(-60, -130, z) - .10 * step(250, 330, y) * (z < 40))[:, None]
    c = c + (SEAL - c) * (dark * .97)[:, None]
    # Bare skin: the nose, the rims of the eyes, lips and pads.
    nose = step(1.35, .95, np.linalg.norm((p - [0, 380.2, 160.5]) / [8.2, 6.2, 6.5], axis=1)) * (which == 0)
    d_eye = np.minimum(*[np.linalg.norm(p - EYE * [s, 1, 1], axis=1) for s in (1, -1)])
    ax_eye = np.maximum(*[((p - EYE * [s, 1, 1]) @ (AXIS * [s, 1, 1])) / np.maximum(np.linalg.norm(p - EYE * [s, 1, 1], axis=1), 1) for s in (1, -1)])
    rim = step(R + 1.5, R + .2, d_eye) * step(.4, .6, ax_eye) * (which == 0)
    c = c + (NOSE - c) * nose[:, None]
    c = c + (np.array([.012, .008, .008]) - c) * (rim * .9)[:, None]
    lip = np.exp(-((y - 360.5 + .3 * x) / 1.6) ** 2) * (z > 146) * (x < 20) * (which == 0)
    c *= (1 - .6 * lip)[:, None]
    pelt.c = c
    # The insides of the ears.
    inner = np.zeros(len(p))
    for k, (e, face, up, base, side) in enumerate(ears):
        at = which == 2 + k
        inner[at] = np.clip((pelt.n[at] @ face) * 2.2, 0, 1)
    pelt.c = pelt.c + (np.array([.115, .060, .055]) - pelt.c) * (inner * .8)[:, None]
    bare = np.maximum.reduce([nose, rim, inner])
    pelt.m = np.where(nose > .5, SKIN, PELT).astype(float)
    turn = step(300, 352, y + .25 * (z - 40)) * (which != 1) + step(292, 345, y + .25 * (z - 40)) * (which == 1)
    pelt.r[:, 0] = np.clip(turn, 0, 1)

    # ------------------------------------------------ fur
    hairs = Strands(5)
    tree, tn, tv = cKDTree(pelt.v), pelt.n, pelt.v
    unit = lambda a: a / np.maximum(np.linalg.norm(a, axis=1, keepdims=True), 1e-9)

    def plant(mask, count, way, long, wide, lift=.35, wild=.16, fall=.2, tint=.22, clear=.0008, shade_=1.0):
        fi, b = scatter(tv, pelt.f, mask, count, rng)
        r, m, q = [(a[fi] * b[:, :, None]).sum(1) for a in (tv, tn, p)]
        col = (pelt.c[fi] * b[:, :, None]).sum(1) * np.exp(rng.normal(size=(len(r), 1)) * tint) * shade_
        L = (long(q) if callable(long) else long) * (.6 + .6 * rng.random(len(r)))
        hairs.add(comb(r - m * .0004, m, unit(way(q, m)), L / 1000, tree, tn, rng, steps=6, lift=lift, fall=fall, wild=wild, clear=clear), wide / 1000 * (.7 + .6 * rng.random(len(r))), np.clip(col, 0, 1))
    away = lambda q, m: unit(q - np.array([0, 378, 172])) + [0, -.05, -.25]
    is_head, is_body = (which == 0) * (1 - bare), (which == 1) * 1.0
    face_ = is_head * step(108, 122, z)
    plant(face_, 3200, away, 5.0, .26, lift=.12, wild=.10, fall=0)
    plant(is_head * step(126, 104, z), 2600, lambda q, m: np.stack([np.sign(q[:, 0]) * .35, -.35 - .5 * step(400, 360, q[:, 1]), np.full(len(q), -.8)], 1), lambda q: 10 + 24 * step(395, 360, q[:, 1]) * step(18, 40, np.abs(q[:, 0])), .36, lift=.4, wild=.2)
    down = lambda q, m: np.stack([np.sign(q[:, 0]) * .12, np.full(len(q), -1.), -.45 + .5 * step(20, 60, q[:, 2])], 1)
    tail_ = is_body * step(34, 24, tail_d) * step(.5, 3, tail_i)
    torso = is_body * (1 - tail_) * step(60, 95, y + .4 * np.maximum(0, -z))
    ruff = is_body * step(200, 236, y) * step(-10, 25, z)
    plant(torso, 6400, down, lambda q: 30 + 16 * step(190, 240, q[:, 1]) * step(-10, 40, q[:, 2]), .46, lift=.45, wild=.2, fall=.35)
    plant(ruff, 1700, down, 52, .46, lift=.7, wild=.22, fall=.5, shade_=1.12)
    plant(is_body * (1 - tail_) * step(95, 60, y + .4 * np.maximum(0, -z)) * step(3, 8, y), 2000, lambda q, m: np.stack([0 * q[:, 0], np.full(len(q), -.7), np.where(q[:, 1] < 30, .6, -.1)], 1), lambda q: 7 + 13 * step(30, 90, q[:, 1]), .36, lift=.2, wild=.14)
    along = np.gradient(TAIL, axis=0)
    along /= np.linalg.norm(along, axis=1, keepdims=True)
    plant(tail_, 2700, lambda q, m: along[cKDTree(TAIL).query(q)[1]] + m * .35, 38, .46, lift=.55, wild=.24, fall=.2)
    for k, (e, face, up, base, side) in enumerate(ears):
        plant((which == 2 + k) * (1 - inner), 420, lambda q, m, u=up: np.tile(u, (len(q), 1)), 6, .30, lift=.08, wild=.10, fall=0)
        # Long pale hairs out of the inside.
        n = 280
        t = rng.random(n)
        root = base + np.outer(2 + 34 * t, up) + np.outer(-(.35 + .5 * rng.random(n)) * 22 * (1 - t * .6), side) * 1.0 + face * -6
        goal = unit(np.outer(np.ones(n), side) * 1.0 + np.outer(.7 + rng.random(n) * .9, up) + np.outer(.6 + .4 * rng.random(n), face) + rng.normal(size=(n, 3)) * .15)
        L = 16 + 14 * rng.random(n)
        s_ = np.linspace(0, 1, 5)[None, :, None]
        hairs.add((root[:, None] + goal[:, None] * L[:, None, None] * s_ + np.array([0, -5, 0]) * s_ ** 2) / 1000, .00016, CREAM * 1.05)
    # Whiskers.
    for s in (1, -1):
        for j in range(17):
            brow = j > 12
            r0 = np.array([s * (9 + 3 * (j % 3)), 371 - 3.2 * (j % 4), 158 - 3 * (j % 3)]) if not brow else np.array([s * (22 + 2 * (j - 13)), 414, 128.])
            a = (j % 4 - 1.2) * .22
            d = np.array([s * 1., .10 + .20 * (1 - (j % 4) / 1.5), .10 - .10 * (j % 3)]) if not brow else np.array([s * .35, .9, .35])
            d /= np.linalg.norm(d)
            L = (58 + 26 * rng.random()) if not brow else 34 + 10 * rng.random()
            t = np.linspace(0, 1, 5)[:, None]
            q = r0 + d * L * t + np.array([0, -13 if not brow else -6, -9 if not brow else -8.]) * t ** 2
            hairs.add(q[None] / 1000, .00026, np.array([.62, .58, .54]))
    # Eyes.
    eyes = []
    for s in (1, -1):
        th, ph = np.meshgrid(np.linspace(0, 1.5, 12), np.linspace(0, 2 * np.pi, 29)[:-1], indexing='ij')
        d = np.stack([np.sin(th) * np.cos(ph), np.sin(th) * np.sin(ph), np.cos(th)], -1)
        v, f = tube(d)
        e = Mesh((EYE * [s, 1, 1] + v * (R - .2)) / 1000, triangles(f), CATEYE, v, (.05, .235, .60))
        e.r[:, 0] = 1
        eyes.append(e)
    # Claws, just showing.
    claws = []
    for s in (1, -1):
        for x0, z0 in ((33, 117), (65, 83)):
            for dx, dz in ((-12.5, -5), (-4.4, 0), (4.4, 0), (12.5, -5)):
                a = np.array([s * (x0 + dx), 7.0, z0 + dz + 8.5])
                claws.append(rod([a / 1000, (a + [0, -1.2, 3.5]) / 1000, (a + [0, -4.8, 4.6]) / 1000], lambda t: .0011 * (1 - .8 * t), 5, HORN, (.16, .12, .10), n=5))
    solid = join(pelt, *eyes, *claws)
    shade(solid, rays=64, reach=.09, lift=.0008)
    P, w, col = hairs.all()
    mid = P[:, 2]
    near = tree.query(mid)[1]
    up = tn[near]
    a = openness(mid, up, (pelt.v, pelt.f), rays=32, reach=.09, lift=.002)
    r = np.zeros((len(P), 4))
    r[:, 0] = pelt.r[tree.query(P[:, 0])[1], 0]
    return solid, (P, w, col, a, r, FUR)


if __name__ == '__main__':
    m, hairs = build()
    print('cat', len(m.f), len(hairs[0]))
    np.savez(sys.argv[1] + '/cat.npz', v=m.v, f=np.hstack([m.f, m.f[:, 2:]]), c=m.c * (.25 + .75 * m.a[:, None]))
    np.savez(sys.argv[1] + '/cath.npz', p=hairs[0], w=hairs[1], c=hairs[2] * (.3 + .7 * hairs[3][:, None]))
    Pack().add('cat', [reduce(m, 24000, .004), reduce(m, 7000, .02), coarse(m, 1500)], hair=hairs, joint=[0, .345, .045, 1.25], fine=.00008).save(sys.argv[1] + '/cat.bin')
