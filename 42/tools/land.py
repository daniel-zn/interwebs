"""Turns photo scans into what grows and lies about outdoors.

    python3 -I tools/land.py <folder with the clones> [ground] [leaf] [bark] [rocks] [herbs]

Reads Poly Haven scans (CC0) from local copies of polyhaven-textures-ground-and-terrain and
polyhaven-models-nature, and writes stuff/land-*. Only needed again if those want changing.
"""
import heapq
import json
import math
import os
import sys

import numpy as np
from PIL import Image, ImageFilter

SRC = sys.argv[1] if len(sys.argv) > 1 else '.'
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'stuff')
GROUND = os.path.join(SRC, 'polyhaven-textures-ground-and-terrain')
NATURE = os.path.join(SRC, 'polyhaven-models-nature')

lin = lambda c: np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
srgb = lambda c: np.where(c <= 0.0031308, c * 12.92, 1.055 * np.clip(c, 0, None) ** (1 / 2.4) - 0.055)
to8 = lambda a: (np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)


def picture(path):
    return np.asarray(Image.open(path).convert('RGB')).astype(np.float32) / 255


def blur(a, r):
    """A soft blur that goes round the edges, for things that tile."""
    f = np.fft.rfft2(a, axes=(0, 1))
    y, x = np.fft.fftfreq(a.shape[0])[:, None], np.fft.rfftfreq(a.shape[1])[None]
    k = np.exp(-2 * (math.pi * r) ** 2 * (x * x + y * y))
    return np.fft.irfft2(f * (k[..., None] if a.ndim == 3 else k), s=a.shape[:2], axes=(0, 1)).astype(np.float32)


# ---------------------------------------------------------------- the ground: one tall picture, a square per sort

SORTS = ['brown_mud_dry', 'brown_mud_leaves_01', 'brown_mud_rocks_01', 'coast_sand_01', 'damp_beach_sand', 'burned_ground_01']


def ground(size=1024):
    cs, ns, means = [], [], []
    for n in SORTS:
        at = os.path.join(GROUND, n, '1k', n)
        c, nor, h = lin(picture(at + '_diff_1k.jpg')), picture(at + '_nor_gl_1k.jpg'), picture(at + '_disp_1k.jpg')[..., 0]
        # Big soft blotches are what give a repeat away.
        big = blur(c, 110)
        c = c * (c.mean((0, 1)) / np.maximum(big, 0.01)) ** 0.8
        h = h - blur(h, 90)
        lo, hi = np.percentile(h, [1, 99])
        h = np.clip((h - lo) / (hi - lo), 0, 1)
        if n == 'burned_ground_01':  # straw, but nobody's had a fire
            c = c * np.array([1.0, 0.93, 0.80]) * 1.1
        means.append([round(float(v), 3) for v in np.clip(c, 0, 1).mean((0, 1))])
        cs.append(srgb(np.clip(c, 0, 1))[::-1])
        ns.append(np.dstack([nor[..., 0], nor[..., 1], h])[::-1])
    Image.fromarray(to8(np.vstack(cs))).save(os.path.join(OUT, 'land-ground-c.webp'), quality=74, method=6)
    Image.fromarray(to8(np.vstack(ns))).save(os.path.join(OUT, 'land-ground-n.webp'), quality=72, method=6)
    print('ground means', means)


# ---------------------------------------------------------------- shapes

def load(name, size):
    """Every primitive of a glTF, with the pictures it wears."""
    base = os.path.join(NATURE, name, size)
    j = json.load(open(os.path.join(base, f'{name}_{size}.gltf')))
    b = open(os.path.join(base, j['buffers'][0]['uri']), 'rb').read()

    def acc(i):
        a = j['accessors'][i]
        v = j['bufferViews'][a['bufferView']]
        t = {5121: np.uint8, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}[a['componentType']]
        n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
        r = np.frombuffer(b, t, a['count'] * n, v.get('byteOffset', 0) + a.get('byteOffset', 0))
        return r.reshape(-1, n) if n > 1 else r

    out = []
    for k, m in enumerate(j['meshes']):
        for p in m['primitives']:
            at = p['attributes']
            out.append(dict(mesh=k, mat=j['materials'][p['material']]['name'], p=acc(at['POSITION']).astype(np.float64), n=acc(at['NORMAL']).astype(np.float64), u=acc(at['TEXCOORD_0']).astype(np.float64), i=acc(p['indices']).astype(np.int64).reshape(-1, 3)))
    return out


def welded(p, q=1e-5):
    _, inv = np.unique(np.round(p / q).astype(np.int64), axis=0, return_inverse=True)
    return inv.ravel()


def pieces(n, tri):
    lab = np.arange(n)
    while True:
        new = lab.copy()
        np.minimum.at(new, tri.ravel(), np.repeat(lab[tri].min(1), 3))
        new = new[new]
        if (new == lab).all():
            return lab
        lab = new


class Bake:
    """Looks at triangles square on and writes down what it sees: colour, how solid, and which way it faces."""

    def __init__(self, w, h, over=2):
        self.w, self.h, self.s = w, h, over
        W, H = w * over, h * over
        self.z = np.full((H, W), -1e9)
        self.c = np.zeros((H, W, 3), np.float32)
        self.n = np.zeros((H, W, 3), np.float32)
        self.n[..., 2] = 1
        self.a = np.zeros((H, W), np.float32)
        self.k = np.zeros((H, W), np.float32)

    def draw(self, m, tris, frame, box, tex, nor, alpha, kind, dim=1.0):
        """`frame` is (origin, right, up, towards you); `box` is (left, bottom, metres wide)."""
        o, r, u, f = frame
        P = m['p'] - o
        px = self.w * self.s / box[2]
        x, y, z = (P @ r - box[0]) * px, (P @ u - box[1]) * px, P @ f
        T, N, UV = m['i'][tris], m['n'], m['u']
        H, W = self.z.shape
        th, tw = tex.shape[:2]
        for t in T:
            X, Y = x[t], y[t]
            x0, x1, y0, y1 = max(0, int(X.min())), min(W - 1, int(X.max()) + 1), max(0, int(Y.min())), min(H - 1, int(Y.max()) + 1)
            if x1 < x0 or y1 < y0:
                continue
            d = (Y[1] - Y[2]) * (X[0] - X[2]) + (X[2] - X[1]) * (Y[0] - Y[2])
            if abs(d) < 1e-9:
                continue
            gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
            a = ((Y[1] - Y[2]) * (gx - X[2]) + (X[2] - X[1]) * (gy - Y[2])) / d
            b = ((Y[2] - Y[0]) * (gx - X[2]) + (X[0] - X[2]) * (gy - Y[2])) / d
            c = 1 - a - b
            ok = (a >= -1e-4) & (b >= -1e-4) & (c >= -1e-4)
            if not ok.any():
                continue
            iy, ix = np.nonzero(ok)
            a, b, c = a[ok], b[ok], c[ok]
            Z = a * z[t[0]] + b * z[t[1]] + c * z[t[2]]
            uv = a[:, None] * UV[t[0]] + b[:, None] * UV[t[1]] + c[:, None] * UV[t[2]]
            tx, ty = (uv[:, 0] % 1 * tw).astype(int) % tw, (uv[:, 1] % 1 * th).astype(int) % th
            iy, ix = iy + y0, ix + x0
            al = alpha[ty, tx] if alpha is not None else np.ones(len(Z), np.float32)
            keep = (al > 0.5) & (Z > self.z[iy, ix])
            if not keep.any():
                continue
            iy, ix, tx, ty, a, b, c = iy[keep], ix[keep], tx[keep], ty[keep], a[keep], b[keep], c[keep]
            n = a[:, None] * N[t[0]] + b[:, None] * N[t[1]] + c[:, None] * N[t[2]]
            n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9
            # The scan's own bumps, turned the way this triangle lies.
            e1, e2, d1, d2 = m['p'][t[1]] - m['p'][t[0]], m['p'][t[2]] - m['p'][t[0]], UV[t[1]] - UV[t[0]], UV[t[2]] - UV[t[0]]
            q = d1[0] * d2[1] - d2[0] * d1[1]
            if abs(q) > 1e-12:
                tan, bit = (e1 * d2[1] - e2 * d1[1]) / q, -(e2 * d1[0] - e1 * d2[0]) / q
                tan, bit = tan / (np.linalg.norm(tan) + 1e-12), bit / (np.linalg.norm(bit) + 1e-12)
                k = nor[ty, tx] * 2 - 1
                n = tan * k[:, :1] + bit * k[:, 1:2] + n * k[:, 2:3]
                n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9
            face = np.sign(n @ f)[:, None]
            face[face == 0] = 1
            n = n * face
            self.z[iy, ix] = Z[keep]
            self.c[iy, ix] = tex[ty, tx] * dim
            self.n[iy, ix] = np.stack([n @ r, n @ u, n @ f], 1)
            self.a[iy, ix] = 1
            self.k[iy, ix] = kind

    def done(self, shade=0.0):
        """Shrunk, with the colour spread out past the edges. Rows run upwards."""
        s, H, W = self.s, self.h, self.w
        c = self.c
        if shade:  # what's behind gets less light
            near = np.where(self.a > 0, self.z, np.nan)
            top = np.nanmax(near)
            c = c * (1 - shade * np.clip((top - np.where(self.a > 0, self.z, top)) / (np.nanpercentile(top - near, 90) + 1e-6), 0, 1))[..., None]
        f = lambda v: v.reshape(H, s, W, s, -1).mean((1, 3))
        a = f(self.a)
        w = np.maximum(a, 1e-6)
        c, n, k = f(c * self.a[..., None]) / w, f(self.n * self.a[..., None]) / w, f(self.k * self.a)[..., 0] / w[..., 0]
        a = a[..., 0]
        return spread(np.dstack([c, a, n, k]))


def spread(m, rounds=10):
    """Bleed everything but the edge itself (channel 3) outwards, so small copies don't go dark."""
    a = m[..., 3]
    full = (a > 0.02).astype(np.float32)
    out, w, r = m * full[..., None], full.copy(), 1
    have = full > 0
    res = np.where(have[..., None], m, 0)
    for _ in range(rounds):
        W = blur(w, r)
        V = np.dstack([blur(out[..., i], r) for i in range(m.shape[2])])
        fill = ~have & (W > 1e-3)
        res[fill] = (V / np.maximum(W, 1e-6)[..., None])[fill]
        have |= fill
        r *= 1.7
    res[..., 3] = a
    return res


# ---------------------------------------------------------------- leaves: a tree fern's frond, and boughs of fir

def turned(m, deg, scale, wide):
    """A piece of sheet, shrunk and turned about the middle of its foot; the ways it faces turn with it."""
    h, w = m.shape[:2]
    nw, nh = max(2, round(w * scale * wide)), max(2, round(h * scale))
    pre = m.copy()
    pre[..., [0, 1, 2, 4, 5, 6, 7]] *= m[..., 3:4]
    chans = []
    size = int(2 * math.hypot(nw, nh)) + 4
    for i in range(8):
        im = Image.fromarray(pre[..., i].astype(np.float32)).resize((nw, nh), Image.BOX if scale < 0.6 else Image.BILINEAR)
        big = Image.new('F', (size, size), 0)
        big.paste(im, (size // 2 - nw // 2, size // 2))
        chans.append(np.asarray(big.rotate(-deg, Image.BICUBIC if False else Image.BILINEAR)))
    o = np.dstack(chans)
    c, s = math.cos(math.radians(deg)), math.sin(math.radians(deg))
    x, y = o[..., 4].copy(), o[..., 5].copy()
    o[..., 4], o[..., 5] = x * c - y * s, x * s + y * c
    return o


def lay(canvas, m, x, y, dim=1.0):
    """Put one piece on top of what's there (`m` already multiplied by its own edge)."""
    h, w = m.shape[:2]
    x0, y0 = int(round(x - w / 2)), int(round(y - h / 2))
    a, b, c, d = max(0, y0), min(canvas.shape[0], y0 + h), max(0, x0), min(canvas.shape[1], x0 + w)
    if a >= b or c >= d:
        return
    s, t = m[a - y0:b - y0, c - x0:d - x0].copy(), canvas[a:b, c:d]
    s[..., :3] *= dim
    al = np.clip(s[..., 3:4], 0, 1)
    t[...] = t * (1 - al) + s


def leaf(size=2048):
    sheet = np.zeros((size, size, 8), np.float32)
    # --- one frond off the pot plant, cut out by the shine the scan gives it
    at = os.path.join(NATURE, 'fern_02', '2k', 'textures', 'fern_02_')
    c, arm, nor = lin(picture(at + 'diff_2k.jpg')), picture(at + 'arm_2k.jpg'), picture(at + 'nor_gl_2k.jpg')
    edge = np.clip((0.93 - arm[..., 1]) / 0.16, 0, 1)

    def frond(x0, y0, x1, y1):
        m = np.dstack([c[y0:y1, x0:x1] * (0.55 + 0.45 * arm[y0:y1, x0:x1, :1]), edge[y0:y1, x0:x1], nor[y0:y1, x0:x1] * 2 - 1, np.ones((y1 - y0, x1 - x0))])[::-1]
        w = np.where(m[..., 3] > 0.5)
        m = m[w[0].min():w[0].max() + 1, w[1].min():w[1].max() + 1]
        # Straighten the stalk: slide each row so that its middle is in the middle.
        h, wd = m.shape[:2]
        xs = np.arange(wd)
        mid = np.array([(xs * r).sum() / max(r.sum(), 1e-3) if r.sum() > 1 else np.nan for r in m[..., 3]])
        ys = np.arange(h)
        good = ~np.isnan(mid)
        fit = np.polyval(np.polyfit(ys[good], mid[good], 4), ys)
        out = np.zeros((h, 300, 8), np.float32)
        for y in range(h):
            s = np.arange(300) - 150 + fit[y]
            k = np.clip(np.round(s).astype(int), 0, wd - 1)
            out[y] = m[y, k] * ((s >= 0) & (s < wd))[:, None]
        return out

    fronds = [frond(640, 40, 940, 1580), frond(150, 200, 500, 1960), frond(1050, 1020, 1300, 1980)]
    # --- a tree fern's is made of those: thirty-odd each side of a stalk as thick as your thumb
    W, H = 640, 2048
    big = np.zeros((H, W, 8), np.float32)
    big[..., 6] = 0
    r = np.random.default_rng(4)
    n = 40
    for i in list(range(n))[::-1]:
        t = i / (n - 1)
        y = H * (0.10 + 0.86 * t ** 0.94)
        L = W * 0.52 * min(1, 0.42 + t * 2.6) * (1 - t ** 2.2 * 0.93)
        for s in (-1, 1):
            f = fronds[int(r.integers(0, 2))]
            if r.random() < 0.5:
                f = f[:, ::-1].copy()
                f[..., 4] *= -1
            a = (66 - 34 * t + r.normal(0, 3.0)) * s
            k = L * r.uniform(0.92, 1.06) / f.shape[0]
            lay(big, turned(f, a, k, 1.55), W / 2, y + r.normal(0, 3), 0.80 + 0.32 * r.random())
    yy, xx = np.mgrid[0:H, 0:W]
    wob = W / 2 + 5 * np.sin(yy / 310)
    thick = 7.5 * (1 - yy / H) ** 0.8 + 1.0
    q = (xx - wob) / thick
    on = np.clip((1 - np.abs(q)) * thick, 0, 1) * (yy < H * 0.965)
    nz = np.sqrt(np.clip(1 - q * q, 0.05, 1))
    stalk = np.dstack([np.full((H, W), v) * (0.7 + 0.5 * nz) for v in (0.115, 0.095, 0.035)] + [on, q, np.zeros((H, W)), nz, np.full((H, W), 0.35)])
    big = big * (1 - on[..., None]) + stalk * np.dstack([on] * 3 + [np.ones((H, W))] + [on] * 4)
    al = np.maximum(big[..., 3:4], 1e-4)
    big[..., [0, 1, 2, 4, 5, 6, 7]] /= al
    big = spread(big)
    sheet[:, :W] = big
    print('frond covers', round(float((big[..., 3] > 0.5).mean()), 3))
    # --- boughs, as they grew
    ms = load('fir_sapling_medium', '2k')
    at = os.path.join(NATURE, 'fir_sapling_medium', '2k', 'textures', 'fir_sapling_medium_')
    tw, twn, br, brn = lin(picture(at + 'twigs_diff_2k.jpg')), picture(at + 'twigs_nor_gl_2k.jpg'), lin(picture(at + 'branches_diff_2k.jpg')), picture(at + 'branches_nor_gl_2k.jpg')
    m8 = srgb(tw).max(2)
    ta = (blur(m8, 0.7) > 0.085).astype(np.float32)
    trees = [bones(ms[k * 3], ms[k * 3 + 1]) for k in range(3)]
    print('boughs', [len(t['boughs']) for t in trees])
    # Sapling boughs are thin, so each card is two or three of them grown through one another.
    want = [[(1, 2, 0), (1, 7, 9), (1, 9, -10)], [(1, 11, 0), (1, 13, 8), (2, 14, -9)], [(1, 14, 0), (2, 24, 9), (1, 17, -9)], [(1, 24, 0), (1, 27, 9), (1, 35, -8)]]
    CW, CH, TALL = 469, 682, 1.10
    cells = [(0, 0, 0), (0, 1, 1), (1, 0, 0), (1, 1, 1), (2, 0, 0), (2, 1, 1), (3, 0, 0), (3, 1, 1)]
    for at_, (k, v, _) in enumerate(cells):
        B, col = Bake(CW, CH), [0, 1, 0, 1, 0, 1, 2, 2][at_]
        row = [0, 0, 1, 1, 2, 2, 0, 1][at_]
        for ti, bi, lean in want[k]:
            b, wood, tw_ = trees[ti]['boughs'][bi], ms[ti * 3], ms[ti * 3 + 1]
            o, out = b['from'], b['to'] - b['from']
            L = np.linalg.norm(out)
            out = out / L
            side = np.cross(out, [0, 1, 0])
            side /= np.linalg.norm(side)
            up = np.cross(side, out)
            c_, s_ = math.cos(math.radians(lean)), math.sin(math.radians(lean))
            out, side = out * c_ + side * s_, side * c_ - out * s_
            right, face = [(side, up), (up, -side)][v]
            wide = TALL * CW / CH
            unit = [dict(m, p=(m['p'] - o) / L) for m in (wood, tw_)]
            zero = np.zeros(3)
            B.draw(unit[0], b['wood'], (zero, right, out, face), (-wide / 2, -0.03, wide), br, brn, None, 0.0)
            B.draw(unit[1], b['twigs'], (zero, right, out, face), (-wide / 2, -0.03, wide), tw, twn, ta, 1.0)
        m = B.done(0.35)
        # The stalks among the needles aren't leaf.
        m[..., 7] *= 1 - np.clip((m[..., 0] / np.maximum(m[..., 1], 1e-3) - 0.95) / 0.25, 0, 1)
        y0, x0 = row * CH, 640 + col * CW
        sheet[y0:y0 + CH, x0:x0 + CW] = m
        print('bough', k, 'from the side' if v else 'from above', 'covers', round(float((m[..., 3] > 0.5).mean()), 3))
    a = sheet[..., 3]
    Image.fromarray(np.dstack([to8(srgb(np.clip(sheet[..., :3], 0, 1))), to8(a)])[::-1]).save(os.path.join(OUT, 'land-leaf-c.webp'), quality=78, alpha_quality=80, method=6, exact=True)
    n = sheet[..., 4:7]
    n = n / (np.linalg.norm(n, axis=2, keepdims=True) + 1e-6)
    Image.fromarray(to8(np.dstack([n[..., 0] * 0.5 + 0.5, n[..., 1] * 0.5 + 0.5, sheet[..., 7]]))[::-1]).save(os.path.join(OUT, 'land-leaf-n.webp'), quality=70, method=6)
    lum = (sheet[..., :3] @ [0.3, 0.55, 0.15])
    for name, (y0, y1, x0, x1) in dict(frond=(0, 2048, 0, 640), fir=(0, 2046, 640, 2048)).items():
        w = (a * sheet[..., 7])[y0:y1, x0:x1]
        print(name, 'mean', [(round(float((sheet[y0:y1, x0:x1, i] * w).sum() / w.sum()), 4)) for i in range(3)], 'lum', round(float((lum[y0:y1, x0:x1] * w).sum() / w.sum()), 4))


def bones(wood, twigs):
    """Which bough is which: where each leaves the trunk, where it ends, and the twigs that belong to it."""
    w = welded(wood['p'])
    lab = pieces(w.max() + 1, w[wood['i']])[w]
    tl = lab[wood['i'][:, 0]]
    ids, count = np.unique(tl, return_counts=True)
    trunk = ids[count.argmax()]
    tp = wood['p'][lab == trunk]
    order = np.argsort(tp[:, 1])
    mid = lambda y: tp[order][np.abs(tp[order][:, 1] - y).argsort()[:12]].mean(0)
    W = welded(twigs['p'])
    tlab = pieces(W.max() + 1, W[twigs['i']])[W]
    tid, tinv = np.unique(tlab, return_inverse=True)
    n = np.bincount(tinv)
    cen = np.stack([np.bincount(tinv, twigs['p'][:, k]) / n for k in range(3)], 1)
    boughs, pts, own = [], [], []
    for q in ids:
        if q == trunk:
            continue
        p = wood['p'][lab == q]
        m = mid(p[:, 1].mean())
        d = np.hypot(p[:, 0] - m[0], p[:, 2] - m[2])
        a, b = p[d <= np.percentile(d, 8)].mean(0), p[d >= np.percentile(d, 92)].mean(0)
        boughs.append({'from': a, 'to': b, 'wood': np.nonzero(tl == q)[0]})
        pts.append(p[::2])
        own.append(np.full(len(p[::2]), len(boughs) - 1))
    top = max(b['from'][1] for b in boughs)
    # And whatever sprouts straight out of the leader, above the last of them.
    pts.append(tp[tp[:, 1] > top + 0.15])
    own.append(np.full(len(pts[-1]), -1))
    pts, own = np.concatenate(pts), np.concatenate(own)
    near = np.empty(len(cen), int)
    for s in range(0, len(cen), 2000):
        near[s:s + 2000] = own[((cen[s:s + 2000, None] - pts[None]) ** 2).sum(2).argmin(1)]
    tb = near[tinv[twigs['i'][:, 0]]]
    for k, b in enumerate(boughs):
        b['twigs'] = np.nonzero(tb == k)[0]
        v = twigs['p'][twigs['i'][b['twigs']].ravel()]
        if len(v):
            ax = b['to'] - b['from']
            ax /= np.linalg.norm(ax)
            b['to'] = b['from'] + ax * np.percentile((v - b['from']) @ ax, 99.7)
            b['wide'] = float(np.percentile(np.abs((v - b['from']) @ np.cross(ax, [0, 1, 0])), 99))
            b['deep'] = float(np.percentile(np.abs((v - b['from'])[:, 1]), 99))
    boughs.sort(key=lambda b: b['from'][1])
    return {'boughs': [b for b in boughs if len(b['twigs'])], 'trunk': tp, 'leader': np.nonzero(tb == -1)[0]}


def bark(size=1024):
    """Two squares: fir, and the matted fibre a tree fern stands up in."""
    at = os.path.join(NATURE, 'fir_sapling_medium', '2k', 'textures', 'fir_sapling_medium_branches_')
    c, n, arm = lin(picture(at + 'diff_2k.jpg')), picture(at + 'nor_gl_2k.jpg'), picture(at + 'arm_2k.jpg')
    half = lambda a: a.reshape(size, a.shape[0] // size, size, a.shape[1] // size, -1).mean((1, 3))
    c, n, ao = half(c), half(n), half(arm)[..., :1]
    c = c * (c.mean((0, 1)) / np.maximum(blur(c, 140), 0.004)) ** 0.7 * (0.5 + 0.5 * ao)
    r = np.random.default_rng(8)
    # Fibres: noise pulled out long, up and down, a few sizes of it, and the stubs of old fronds in a spiral.
    hair = np.zeros((size, size), np.float32)
    for wide, long, k in ((0.8, 22, 1.0), (2.2, 60, 1.0), (6, 40, 0.8)):
        f = np.fft.rfft2(r.normal(size=(size, size)))
        y, x = np.fft.fftfreq(size)[:, None], np.fft.rfftfreq(size)[None]
        g = np.fft.irfft2(f * np.exp(-2 * math.pi ** 2 * ((x * wide) ** 2 + (y * long) ** 2)), s=(size, size))
        hair += k * (g / g.std()).astype(np.float32)
    hair = (hair - hair.min()) / np.ptp(hair)
    stub = np.zeros((size, size), np.float32)
    yy, xx = np.mgrid[0:size, 0:size]
    for i in range(40):
        cx, cy = ((i * 5 % 40) / 40 + r.normal() * 0.03) * size, (i / 40 + r.normal() * 0.02) * size
        dx, dy = (xx - cx + size / 2) % size - size / 2, (yy - cy + size / 2) % size - size / 2
        stub = np.maximum(stub, np.clip(1.25 - np.hypot(dx / 26, dy / 44), 0, 1) ** 0.6)
    h = hair * 0.85 + stub * 0.28 * (0.4 + 1.2 * hair)
    gy, gx = np.gradient(np.pad(h, 1, mode='wrap'))
    gx, gy = gx[1:-1, 1:-1] * 9, gy[1:-1, 1:-1] * 9
    l = np.sqrt(gx * gx + gy * gy + 1)
    fn = np.dstack([-gx / l, gy / l, 1 / l]) * 0.5 + 0.5
    tone = np.clip((h - 0.15) * 1.15, 0.03, 1)[..., None]
    fc = np.array([0.070, 0.044, 0.026]) * (0.25 + 1.6 * tone) * (0.75 + 0.5 * c / c.mean((0, 1)))
    print('bark means', c.mean((0, 1)).round(4), fc.mean((0, 1)).round(4))
    Image.fromarray(to8(srgb(np.clip(np.vstack([c[::-1], fc[::-1]]), 0, 1)))).save(os.path.join(OUT, 'land-bark-c.webp'), quality=66, method=6)
    Image.fromarray(to8(np.vstack([n[::-1], fn[::-1]]))).save(os.path.join(OUT, 'land-bark-n.webp'), quality=60, method=6)


# ---------------------------------------------------------------- fewer triangles

def cluster(m, cell):
    """Everything within a hand's breadth becomes one point, one island of the picture at a time."""
    chart = pieces(len(m['p']), m['i'])
    k = np.floor(m['p'] / cell).astype(np.int64)
    k -= k.min(0)
    s = k.max(0) + 1
    pk = (k[:, 0] * s[1] + k[:, 1]) * s[2] + k[:, 2]
    _, pi = np.unique(pk, return_inverse=True)
    n = np.bincount(pi)
    P = np.stack([np.bincount(pi, m['p'][:, a]) / n for a in range(3)], 1)
    _, first, vi = np.unique(pi.astype(np.int64) * (chart.max() + 1) + chart, return_index=True, return_inverse=True)
    n = np.bincount(vi)
    avg = lambda a: np.stack([np.bincount(vi, a[:, q]) / n for q in range(a.shape[1])], 1)
    t = vi[m['i']]
    pt = pi[first]
    keep = (pt[t[:, 0]] != pt[t[:, 1]]) & (pt[t[:, 1]] != pt[t[:, 2]]) & (pt[t[:, 0]] != pt[t[:, 2]])
    t = t[keep]
    _, one = np.unique(np.sort(pt[t], 1), axis=0, return_index=True)
    return tidy(dict(p=P[pt], n=avg(m['n']), u=avg(m['u']), i=t[one]))


def tidy(m):
    used, inv = np.unique(m['i'].ravel(), return_inverse=True)
    return dict(p=m['p'][used], n=m['n'][used] / (np.linalg.norm(m['n'][used], axis=1, keepdims=True) + 1e-9), u=m['u'][used], i=inv.reshape(-1, 3))


def fewer(m, target, edge=30.0):
    """Garland and Heckbert's way: keep folding the shortest-regretted edge shut. Corners keep their place in the picture."""
    pos = welded(m['p'], 1e-6)
    np_ = pos.max() + 1
    P = np.zeros((np_, 3))
    P[pos] = m['p']
    tris = [tuple(t) for t in m['i']]
    at = [set() for _ in range(np_)]
    alive = [True] * len(tris)
    Q = np.zeros((np_, 4, 4))
    seen = {}
    for k, t in enumerate(tris):
        a, b, c = pos[t[0]], pos[t[1]], pos[t[2]]
        if a == b or b == c or a == c:
            alive[k] = False
            continue
        for q in (a, b, c):
            at[q].add(k)
        n = np.cross(P[b] - P[a], P[c] - P[a])
        l = np.linalg.norm(n)
        if l < 1e-14:
            continue
        pl = np.append(n / l, -(n / l) @ P[a])
        q = np.outer(pl, pl) * l
        for v in (a, b, c):
            Q[v] += q
        for i, j in ((0, 1), (1, 2), (2, 0)):
            e = tuple(sorted((int(t[i]), int(t[j]))))
            seen[e] = None if e in seen else (t[i], t[j], n / l)
    # Edges of the thing, and of islands in its picture, are held on to.
    for e in seen.values():
        if e:
            a, b = P[pos[e[0]]], P[pos[e[1]]]
            d = b - a
            n = np.cross(d, e[2])
            l = np.linalg.norm(n)
            if l > 1e-12:
                pl = np.append(n / l, -(n / l) @ a)
                q = np.outer(pl, pl) * (d @ d) * edge
                Q[pos[e[0]]] += q
                Q[pos[e[1]]] += q
    ver = [0] * np_

    def cost(a, b):
        v = np.append(P[b], 1)
        return float(v @ (Q[a] + Q[b]) @ v) + 1e-9 * float(((P[a] - P[b]) ** 2).sum())

    heap = []

    def push(a):
        for k in at[a]:
            for v in tris[k]:
                b = pos[v]
                if b != a:
                    heapq.heappush(heap, (cost(a, b), a, b, ver[a], ver[b]))
                    heapq.heappush(heap, (cost(b, a), b, a, ver[b], ver[a]))

    done = set()
    for k, t in enumerate(tris):
        if alive[k]:
            for i, j in ((0, 1), (1, 2), (2, 0)):
                for a, b in ((pos[t[i]], pos[t[j]]), (pos[t[j]], pos[t[i]])):
                    if (a, b) not in done:
                        done.add((a, b))
                        heap.append((cost(a, b), a, b, 0, 0))
    heapq.heapify(heap)
    left = sum(alive)
    while left > target and heap:
        _, a, b, va, vb = heapq.heappop(heap)
        if ver[a] != va or ver[b] != vb or not at[a] or not at[b]:
            continue
        both = at[a] & at[b]
        if not both:
            continue
        swap = {}
        for k in both:
            t = tris[k]
            wa, wb = next(v for v in t if pos[v] == a), next(v for v in t if pos[v] == b)
            swap[wa] = wb
        ok = True
        for k in at[a] - both:
            t = tris[k]
            wa = next(v for v in t if pos[v] == a)
            if wa not in swap:
                ok = False
                break
            p = [P[pos[v]] for v in t]
            q = [P[b] if pos[v] == a else P[pos[v]] for v in t]
            n0, n1 = np.cross(p[1] - p[0], p[2] - p[0]), np.cross(q[1] - q[0], q[2] - q[0])
            if n0 @ n1 < 0.2 * np.linalg.norm(n0) * np.linalg.norm(n1) or np.linalg.norm(n1) < 1e-14:
                ok = False
                break
        if not ok:
            continue
        for k in both:
            alive[k] = False
            left -= 1
            for v in tris[k]:
                at[pos[v]].discard(k)
        for k in list(at[a]):
            tris[k] = tuple(swap[v] if pos[v] == a else v for v in tris[k])
            at[b].add(k)
        at[a] = set()
        Q[b] += Q[a]
        ver[a] += 1
        ver[b] += 1
        push(b)
    return tidy(dict(p=m['p'], n=m['n'], u=m['u'], i=np.array([t for k, t in enumerate(tris) if alive[k]])))


def bind(shapes, name):
    """All the shapes in one file: a note of what's where, then the numbers, as small as they'll go."""
    note, data = {}, b''
    for key, m in shapes.items():
        lo, hi = m['p'].min(0), m['p'].max(0)
        q = np.round((m['p'] - lo) / np.maximum(hi - lo, 1e-9) * 65535).astype('<u2')
        u0, u1 = m['u'].min(0), m['u'].max(0)
        u = np.round((m['u'] - u0) / np.maximum(u1 - u0, 1e-9) * 65535).astype('<u2')
        n = np.round(np.clip(m['n'], -1, 1) * 127).astype('i1')
        note[key] = dict(at=len(data), v=len(q), i=int(m['i'].size), lo=[round(float(x), 5) for x in lo], hi=[round(float(x), 5) for x in hi], u0=[round(float(x), 5) for x in u0], u1=[round(float(x), 5) for x in u1])
        one = q.tobytes() + u.tobytes() + n.tobytes()
        one += b'\0' * (len(one) % 2) + m['i'].astype('<u2').tobytes()
        data += one
        print(key, len(q), 'points', m['i'].shape[0], 'triangles')
    head = json.dumps(note, separators=(',', ':')).encode()
    head += b' ' * (-(len(head) + 4) % 4)
    with open(os.path.join(OUT, name), 'wb') as f:
        f.write(len(head).to_bytes(4, 'little') + head + data)


# ---------------------------------------------------------------- stones

STONES = [
    # name, middle and half-widths of the part wanted, how far down the ground comes, coarse grid, triangles near and far
    ('a', 'boulder_01', None, 0.0, None, 1300, 240),
    ('b', 'coast_rocks_05', (0.1, -0.2, 1.75, 1.65), 0.0, 0.035, 1700, 320),
]


def rocks():
    shapes = {}
    for key, name, crop, down, cell, near, far in STONES:
        m = load(name, '1k')[0]
        if crop:
            x, z, a, b = crop
            c = m['p'][m['i']].mean(1)
            m = tidy(dict(p=m['p'], n=m['n'], u=m['u'], i=m['i'][((c[:, 0] - x) / a) ** 2 + ((c[:, 2] - z) / b) ** 2 < 1]))
        m = cluster(m, cell or 0.022)
        print(name, 'comes down to', len(m['i']))
        p = m['p']
        base = np.percentile(p[:, 1], 6) if crop else p[:, 1].min() + 0.12
        m['p'] = p - np.array([(p[:, 0].min() + p[:, 0].max()) / 2, base, (p[:, 2].min() + p[:, 2].max()) / 2])
        shapes[key] = fewer(m, near)
        shapes[key + '1'] = fewer(shapes[key], far)
        at = os.path.join(NATURE, name, '1k', 'textures', name)
        c, arm = picture(at + '_diff_1k.jpg'), picture(at + '_arm_1k.jpg')
        c = srgb(lin(c) * (0.45 + 0.55 * arm[..., :1]))
        Image.fromarray(to8(c)).save(os.path.join(OUT, f'land-rock-{key}-c.webp'), quality=66, method=6)
        n = picture(at + '_nor_gl_1k.jpg')
        Image.fromarray(to8(np.dstack([n[..., :2], arm[..., 1]]))).save(os.path.join(OUT, f'land-rock-{key}-n.webp'), quality=58, method=6)
        print(key, 'mean', lin(c).mean((0, 1)).round(3))
    bind(shapes, 'land-rocks.bin')


# ---------------------------------------------------------------- what comes up between the grass

def join(*ms):
    n, out = 0, dict(p=[], n=[], u=[], i=[])
    for m in ms:
        for k in 'pnu':
            out[k].append(m[k])
        out['i'].append(m['i'] + n)
        n += len(m['p'])
    return {k: np.concatenate(v) for k, v in out.items()}


def herbs(size=1536):
    half = size // 2
    sheet = np.zeros((size, size, 4), np.float32)
    shapes = {}

    def put(col, row, path, solid):
        c = lin(picture(path))
        a = solid(srgb(c))
        m = spread(np.dstack([c, a]), 8)
        s = c.shape[0] // half if c.shape[0] % half == 0 else None
        im = [np.asarray(Image.fromarray(m[..., k]).resize((half, half), Image.BOX if s else Image.LANCZOS)) for k in range(4)]
        sheet[row * half:(row + 1) * half, col * half:(col + 1) * half] = np.dstack(im)

    def cell(m, col, row):
        u = m['u'] % 1
        return dict(m, u=np.stack([(u[:, 0] + col) / 2, (u[:, 1] + row) / 2], 1))

    def up(m):
        """Stood on the ground, over the middle of its foot."""
        p = m['p']
        low = p[p[:, 1] < p[:, 1].min() + 0.02]
        return dict(m, p=p - np.array([low[:, 0].mean(), 0.0, low[:, 2].mean()]))

    dark = lambda c: np.clip((blur(c.max(2), 0.6) - 0.10) / 0.06, 0, 1)
    f = os.path.join(NATURE, '{0}', '{1}', 'textures', '{0}_{2}_{1}.jpg')
    arm = picture(f.format('fern_02', '2k', 'arm'))
    put(0, 0, f.format('dandelion_01', '1k', 'diff'), dark)
    put(1, 0, f.format('celandine_01', '1k', 'diff'), dark)
    put(0, 1, f.format('fern_02', '2k', 'diff'), lambda c: np.clip((0.93 - arm[..., 1]) / 0.16, 0, 1))
    put(1, 1, f.format('dry_branches_medium_01', '1k', 'diff'), lambda c: np.ones(c.shape[:2], np.float32))
    # Dandelions: the leaves as scanned, and each flower a shallow dish with its picture on.
    d = load('dandelion_01', '1k')

    def parts(m, least):
        w = welded(m['p'])
        l = pieces(w.max() + 1, w[m['i']])[w[m['i'][:, 0]]]
        ids, inv, n = np.unique(l, return_inverse=True, return_counts=True)
        big = n[inv] >= least
        return tidy(dict(m, i=m['i'][big])), tidy(dict(m, i=m['i'][~big]))

    leaves, petals = parts(d[0], 100)
    heads = petals['p'][petals['p'][:, 1] > petals['p'][:, 1].max() - 0.05]
    mid = [heads.mean(0)]
    if np.ptp(heads[:, 0]) > 0.075 or np.ptp(heads[:, 2]) > 0.075:
        a, b = heads[heads[:, 0].argmin()], heads[heads[:, 0].argmax()]
        for _ in range(8):
            near = ((heads - a) ** 2).sum(1) < ((heads - b) ** 2).sum(1)
            a, b = heads[near].mean(0), heads[~near].mean(0)
        mid = [a, b]
    print('flowers at', [m.round(3).tolist() for m in mid])
    dishes = []
    for k, c in enumerate(mid):
        cu, cv, r = [(0.678, 0.142, 0.095), (0.900, 0.137, 0.085)][k]
        a = np.arange(9) / 9 * math.tau
        ring = lambda q, y: np.stack([c[0] + np.cos(a) * q, np.full(9, c[1] + y), c[2] + np.sin(a) * q], 1)
        p = np.concatenate([[c + [0, 0.004, 0]], ring(0.012, 0.007), ring(0.021, 0.0)])
        u = np.concatenate([[[cu, cv]], np.stack([cu + np.cos(a) * r * 0.57, cv + np.sin(a) * r * 0.57], 1), np.stack([cu + np.cos(a) * r, cv + np.sin(a) * r], 1)])
        i = [[0, 1 + (j + 1) % 9, 1 + j] for j in range(9)] + [t for j in range(9) for t in ([1 + j, 1 + (j + 1) % 9, 10 + j], [1 + (j + 1) % 9, 10 + (j + 1) % 9, 10 + j])]
        dishes.append(dict(p=p, n=np.tile([0.0, 1.0, 0.0], (len(p), 1)), u=u, i=np.array(i)))
    shapes['flower'] = up(cell(join(fewer(leaves, 520), *dishes), 0, 0))
    shapes['rosette'] = up(cell(fewer(d[4], 420), 0, 0))
    c = load('celandine_01', '1k')
    shapes['celandine'] = up(cell(fewer(c[0], 330), 1, 0))
    shapes['celandine2'] = up(cell(fewer(c[4], 260), 1, 0))
    g = load('fern_02', '2k')
    shapes['fern'] = up(cell(fewer(g[0], 900), 0, 1))
    shapes['fern2'] = up(cell(fewer(g[3], 420), 0, 1))
    b = load('dry_branches_medium_01', '1k')
    for k in (0, 2):
        m = fewer(b[k], 260)
        m['p'] = m['p'] - np.array([0, m['p'][:, 1].min() + 0.03, 0])
        shapes[f'stick{k // 2 + 1}'] = cell(m, 1, 1)
    Image.fromarray(np.dstack([to8(srgb(np.clip(sheet[..., :3], 0, 1))), to8(sheet[..., 3])])).save(os.path.join(OUT, 'land-herbs-c.webp'), quality=76, alpha_quality=80, method=6, exact=True)
    bind(shapes, 'land-herbs.bin')


JOBS = [j for j in sys.argv[2:]] or ['ground', 'leaf', 'bark', 'rocks', 'herbs']
if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for j in JOBS:
        globals()[j]()
    print({f: os.path.getsize(os.path.join(OUT, f)) for f in sorted(os.listdir(OUT)) if f.startswith('land-')})
