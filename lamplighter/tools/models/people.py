"""Everyone on the bridges, dressed: python people.py out-folder [names...]. Bodies and heads are kept apart, so that a
head can turn to look at you, and so that whoever stands can also sit."""
import sys
import numpy as np
from scipy.interpolate import CubicSpline, LinearNDInterpolator
from scipy.spatial import cKDTree
import faces
import hand as hands
import skin
from body import HEM, Solid, clear, dressed, relax, unit, wear
from cloth import finer, rim, thick, tube
from human import bend, compact, fbm, noise3, normals, rot, subdivide, triangles
from pack import Mesh, Pack, coarse, join, reduce, shade
from shapes import *

step = skin.step
STARCH = (.47, .44, .41)
BLACK = (.021, .019, .020)
# What each of them wears: the wool, the collar, and what is at the neck.
WEAR = [
    dict(wool=(.046, .041, .042), collar='down', neck='cravat', buttons=5),
    dict(wool=(.060, .049, .044), collar='down', neck='cravat', buttons=6),
    dict(wool=(.052, .040, .035), collar='down', neck='scarf', scarf=(.115, .100, .092), buttons=5),
    dict(wool=(.040, .037, .041), collar='up', neck='scarf', scarf=(.150, .030, .028), buttons=6),
    dict(wool=(.034, .031, .033), collar='up', neck='cravat', buttons=5),
    dict(wool=(.066, .053, .046), collar='down', neck='scarf', scarf=(.070, .062, .064), buttons=5),
]


def loops(f):
    """The loose edges of a mesh, each followed round."""
    e = rim(f)
    after = dict(e.tolist())
    out = []
    while after:
        a, b = after.popitem()
        loop = [a]
        while b != loop[0] and b in after:
            loop.append(b)
            b = after.pop(b)
        out.append(np.array(loop))
    return out


def even(p, n, start=None):
    """A closed line walked in n even steps, from the corner nearest to `start`."""
    if start is not None:
        p = np.roll(p, -int(np.argmin(np.linalg.norm(p - start, axis=1))), 0)
    q = np.vstack([p, p[:1]])
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]
    c = CubicSpline(s, q, bc_type='periodic')
    return c(np.arange(n) / n * s[-1])


def calm(p, keep):
    """Takes the small wobbles out of a closed line."""
    f = np.fft.fft(p, axis=0)
    f[np.abs(np.fft.fftfreq(len(p), 1 / len(p))) > keep] = 0
    return np.real(np.fft.ifft(f, axis=0))


def surface(rows, m, c, depth=0, closed=False, scale=(1, 1), smoother=0):
    """Cloth laid out in rows of places, with a thickness if it has one."""
    v, f = tube(np.asarray(rows), close=closed)
    k, n = np.asarray(rows).shape[:2]
    a = np.linalg.norm(np.diff(np.asarray(rows), axis=1), axis=-1).mean(0)
    b = np.linalg.norm(np.diff(np.asarray(rows), axis=0), axis=-1).mean(1)
    u, w = np.r_[0, np.cumsum(a)][:n], np.r_[0, np.cumsum(b)]
    uv = np.stack([np.tile(u, k), np.repeat(w, n)], 1)
    if smoother:
        v, f, uv = finer(v, f, smoother, uv)
    if depth:
        v, t, src = thick(v, f, depth)
        return Mesh(v, t, m, normals(v, t), c, uv=uv[src])
    t = triangles(f)
    return Mesh(v, t, m, normals(v, t), c, uv=uv)


class Coat:
    def __init__(self, i, what):
        self.i, self.what, self.style = i, what, WEAR[i]
        self.h, self.pose, self.body, (rest, now, f, _, _) = dressed(faces.CAST[i], i, what)
        self.at = {b: (self.h.solve(self.pose.p)[b] @ np.r_[self.h.head(b), 1])[:3] for b in self.h.skel['bones']}
        self.neck = self.h.head('neck01')
        self.shift = self.at['neck01'] - self.neck
        self.wool = np.array(self.style['wool'])
        self.v, self.f, self.rest = finer(now, f, 1, rest)
        self.tri = triangles(self.f)
        self.n = normals(self.v, self.tri)
        self.cut()
        self.lapped()
        self.solid = Solid(self.v, self.tri)

    # -------------------------------------------------- the lie of the cloth
    def cut(self):
        h, r = self.h, self.rest
        self.arm = {}
        for s in 'RL':
            a, b = h.head(f'upperarm01.{s}'), h.head(f'wrist.{s}')
            w = unit(b - a)
            t = (r - a) @ w
            sg = -1 if s == 'R' else 1
            # Along the arm, and how far round it.
            side = unit(np.cross(w, [0, 0, 1]))
            q = r - a - np.outer(t, w)
            # Set in along a line that hangs straight once the arm is down.
            hang = unit(w * [1, .35, .35])
            self.arm[s] = dict(set=np.where(r[:, 0] * sg > .08, (r - a) @ hang, -1), t=np.where(r[:, 0] * sg > .1, t, -1), round=np.arctan2(q @ side, q[:, 2]), way=w, length=np.linalg.norm(b - a))
        t = np.maximum(self.arm['R']['t'], self.arm['L']['t'])
        self.along = t
        self.set = np.maximum(self.arm['R']['set'], self.arm['L']['set'])
        self.sleeve = self.set > .018
        # A walk's weights: skirts go with the legs a little, sleeves swing.
        x, y = r[:, 0], r[:, 1]
        skirt = step(.86, .45, y) * .55 * step(.0, .11, np.abs(x)) * np.sign(x) * ~self.sleeve
        swing = step(-.02, .12, t) * np.sign(x)
        if self.what == 'carry':
            swing = np.where(x < 0, 0, swing)
        self.r = np.stack([skirt, 0 * x, 0 * x, swing], 1)
        if self.what in ('seat', 'row'):
            self.r *= 0

    def lapped(self):
        """The left front over the right one, the seams, and years of use."""
        r, v = self.rest, self.v
        x, y, z = r.T
        front = (z > 0) & ~self.sleeve & (y > HEM - .01)
        lap = np.where(front, step(-.030, -.024, x) * step(.10, .0, x), 0)
        v = v + self.n * (lap * .0042)[:, None]
        c = np.tile(self.wool, (len(v), 1))
        dark = np.where(front, np.exp(-((x + .031) / .004) ** 2), 0)
        # Where the sleeves are set in, and down the back.
        seam = np.exp(-((self.set - .018) / .0045) ** 2) + np.where((z < 0) & ~self.sleeve, np.exp(-(x / .0035) ** 2), 0)
        v = v - self.n * (seam * .0016)[:, None]
        c *= (1 - .55 * np.clip(dark, 0, 1) - .45 * np.clip(seam, 0, 1))[:, None]
        # Dust at the hem, threadbare where it rubs.
        dust = step(.62, .40, y + .10 * noise3(r * 9, 3)) * ~self.sleeve
        c += (np.array([.105, .086, .080]) * (.6 + self.wool / .05 * .2) - c) * (dust * (.35 + .35 * fbm(r * 22, 3, 5)))[:, None].clip(0, .75)
        worn = np.exp(-((self.along - .30) / .06) ** 2) * step(0, -.05, z) + .5 * step(.03, 0, np.abs(x) - .02) * step(1.2, 1.3, y) * (z < 0)
        c *= (1 + .5 * worn * (.5 + .5 * noise3(r * 30, 6)))[:, None]
        c *= (1 + .16 * fbm(r * 7, 3, 9))[:, None]
        self.v, self.c = v + self.n * (.0005 * noise3(r * 160, 4))[:, None], c
        self.n = normals(self.v, self.tri)

    def cloth(self):
        """The coat itself, cut into pieces that each lie flat: body, sleeves; with an inside near its edges."""
        f = self.f
        r = self.rest
        label = np.where(self.sleeve[f].mean(1) > .5, np.where(r[f][:, :, 0].mean(1) < 0, 1, 2), 0)
        ang = np.arctan2(r[:, 0], r[:, 2])
        rs = np.where(label[:, None] == 1, self.arm['R']['round'][f], np.where(label[:, None] == 2, self.arm['L']['round'][f], ang[f]))
        rs = np.where(rs - rs[:, :1] > np.pi, rs - 2 * np.pi, np.where(rs - rs[:, :1] < -np.pi, rs + 2 * np.pi, rs))
        rad = np.where(label[:, None] == 0, .19, .062)
        u = rs * rad + label[:, None] * 1.3
        w = np.where(label[:, None] == 0, r[f][:, :, 1], self.along[f])
        key = np.round(np.stack([f.ravel(), (label[:, None] + 0 * f).ravel(), np.round(rs / np.pi / 2 - ang[f] / np.pi / 2 if False else rs, 3).ravel() * 1000], 1)).astype(np.int64)
        _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
        g = inv.ravel().reshape(-1, 4)
        src = f.ravel()[first]
        uv = np.stack([u.ravel()[first], w.ravel()[first]], 1)
        out = Mesh(self.v[src], triangles(g), WOOL, self.n[src], self.c[src], r=self.r[src], uv=uv)
        # Its lining, as far in as can be seen.
        e = np.unique(rim(f))
        d, _ = cKDTree(r[e]).query(r)
        near = f[(d[f] < .11).any(1)]
        iv, it, isrc = thick(*self.part(near), .0030)
        orig = self.used[isrc]
        t = it[(it >= len(self.used)).any(1)]
        lin = Mesh(iv, t, WOOL, normals(iv, t), (self.wool * .55)[None] + 0 * iv, r=self.r[orig], uv=np.stack([r[orig, 0] + r[orig, 2], r[orig, 1]], 1))
        return join(out, lin.take(lin.f))

    def part(self, f):
        g, used = compact(f, len(self.v))
        self.used = used
        return self.v[used], g

    def follow(self, mesh):
        """Moves with whatever part of the coat it is on."""
        mesh.r = self.r[cKDTree(self.v).query(mesh.v)[1]]
        return mesh

    def front(self, x, y, off=0.0):
        """Where a place on the front, as it was cut, has ended up; and which way it faces."""
        if not hasattr(self, '_front'):
            k = (self.rest[:, 2] > .02) & ~self.sleeve & (np.abs(self.rest[:, 0]) < .24) & (self.n[:, 2] > -.4 if self.what not in ('seat', 'row') else True)
            self._front = LinearNDInterpolator(self.rest[k][:, :2], np.hstack([self.v, self.n])[k])
        q = self._front(np.asarray(x, float), np.asarray(y, float))
        n = q[..., 3:] / np.maximum(np.linalg.norm(q[..., 3:], axis=-1, keepdims=True), 1e-9)
        return q[..., :3] + n * off, n

    # -------------------------------------------------- what is sewn on
    def openings(self):
        out = {}
        for l in loops(self.f):
            p = self.rest[l]
            m = p.mean(0)
            if np.abs(p[:, 0]).max() < .16 and m[1] > self.neck[1] - .08:
                out['neck'] = l
            elif self.sleeve[l].all():
                out['R' if m[0] < 0 else 'L'] = l
        return out

    def collar(self, ring):
        n = 80
        up = unit([0, 1, .30])
        p = calm(even(self.v[ring], n, self.v[ring][np.argmax(self.rest[ring][:, 2])]), 9)
        mid = p.mean(0)
        if np.cross(p[5] - mid, p[15] - mid) @ up < 0:
            p = p[::-1]
        a = np.arange(n) / n * 2 * np.pi
        out = p - mid
        out -= np.outer(out @ up, up)
        out /= np.linalg.norm(out, axis=1, keepdims=True)
        back = (1 - np.cos(a)) / 2
        k = np.arange(4, n - 3)  # open at the throat
        p, out, back, a = p[k], out[k], back[k], a[k]
        side = np.sin(a)
        end = np.exp(-np.minimum(k - 4, n - 4 - k) / 5.0)
        wave = .003 * np.sin(a * 5 + self.i) + .002 * np.sin(a * 9 + 2 * self.i)
        rows = []
        if self.style['collar'] == 'down':
            H, L = .028 + .013 * back, .050 + .010 * back + .020 * end
            for s in np.linspace(-.35, 1, 6):
                rows.append(p + np.outer(H * s, up) + out * (.001 + .003 * s ** 2 + wave * max(s, 0) * .4)[:, None])
            for t in np.linspace(.3, np.pi * .85, 5):
                rows.append(p + np.outer(H + .0055 * np.sin(t), up) + out * (.004 + .0055 * (1 - np.cos(t)) + wave * .5)[:, None])
            for s in np.linspace(.12, 1, 9):
                fall = out * (.62 + .2 * back)[:, None] - np.outer(.80 - .25 * back, up)
                fall += np.outer(np.sign(np.sin(a)) * end * .25, [1, 0, 0])
                rows.append(p + np.outer(H, up) + out * (.0145 + wave)[:, None] + fall * (L * s)[:, None])
            rows = np.stack(rows)
            low = clear(rows[10:].reshape(-1, 3), tube(rows[10:], False)[1], self.solid, .0062, 14)
            rows[10:] = low.reshape(rows[10:].shape)
        else:
            H = .074 + .022 * back - .012 * end
            for s in np.linspace(-.12, 1, 13):
                lean = .006 * s + .030 * max(s, 0) ** 2.2 * (.55 + .6 * back) + wave * 2.2 * s + .016 * end * s ** 2
                rows.append(p + np.outer(H * s, up) + out * lean[:, None])
            rows = np.stack(rows)
        m = surface(rows, WOOL, self.wool * .92, .0034, smoother=1)
        m.uv += [.4, 2.2]
        return self.follow(m)

    def cuff(self, ring, s):
        n = 44
        w, e = self.at[f'wrist.{s}'], self.at[f'lowerarm01.{s}']
        back = unit(e - w)
        p = calm(even(self.v[ring], n), 7)
        mid = p.mean(0)
        if np.cross(p[3] - mid, p[9] - mid) @ -back < 0:
            p = p[::-1]
        p = p + np.outer((p - mid) @ back, -back) * .7
        out = p - mid
        out -= np.outer(out @ back, back)
        out /= np.linalg.norm(out, axis=1, keepdims=True)
        rows = [p + back * .02 - out * .0035, p + back * .006 - out * .0035, p - back * .001 - out * .002, p - back * .0035 + out * .0015, p - back * .001 + out * .0050]
        for t in np.linspace(.008, .062, 9):
            rows.append(p + back * t + out * .0052)
        rows = np.stack(rows)
        got = clear(rows[5:].reshape(-1, 3), tube(rows[5:])[1], self.solid, .0048, 8).reshape(rows[5:].shape)
        rows[5:] = got
        lip = rows[-1] - out * .0040
        m = surface(np.concatenate([rows, lip[None], (lip - out * .003)[None]]), WOOL, self.wool * .95, closed=True, smoother=1)
        m.uv = m.uv * [1, 1] + [.9, 1.7]
        # Which way out it is made does not depend on the arm.
        if ((m.n * (m.v - (mid + np.outer((m.v - mid) @ back, back)))).sum(1)).mean() < 0:
            m.f, m.n = m.f[:, ::-1], -m.n
        return self.follow(m)

    def buttons(self):
        out = []
        top = self.neck[1] - .062
        ys = top - np.arange(self.style['buttons']) * (top - .80) / (self.style['buttons'] - 1)
        if self.what in ('seat', 'row'):
            ys = ys[ys > 1.0]
        for y in ys:
            p, n = self.front(-.006, y)
            if not np.isfinite(p).all():
                continue
            al = unit(np.cross(n, [1, 0, 0]))
            out.append(hands.button(p + n * .0015, n, al, .0104))
        return [self.follow(b) for b in out]

    def pockets(self):
        out = []
        if self.what in ('seat', 'row'):
            return out
        for sg in (-1, 1):
            u, w = np.meshgrid(np.linspace(-.072, .072, 13), np.linspace(0, 1, 7))
            q, n = self.front(sg * (.128 + u) , .925 + .012 * u / .07 * sg - w * .056)
            if not np.isfinite(q).all():
                continue
            q = q + n * (.0022 + .0030 * np.sin(np.pi * np.clip(w * .9, 0, 1)) + .001 * w)[..., None]
            if sg < 0:
                q = q[:, ::-1]
            m = surface(q[:, ::-1] if sg > 0 else q[:, ::-1], WOOL, self.wool * .96, .0024, smoother=1)
            if (m.n[:20] @ n.reshape(-1, 3).mean(0)).mean() < 0:
                m = surface(q, WOOL, self.wool * .96, .0024, smoother=1)
            m.uv += [2.6, .3]
            out.append(self.follow(m))
        return out

    # -------------------------------------------------- what is at the neck
    def throat(self):
        """How far the neck reaches at each angle, in the slanting plane of a collar."""
        h = self.h
        up = unit([0, 1, .30])
        base = self.neck + [0, .030, .004]
        W, names = h.bind()
        w = np.asarray(W[:, [k for k, b in enumerate(names) if b.startswith(('neck', 'head'))]].sum(1)).ravel()
        v = h.v[h.verts('body')]
        v = v[(w[h.verts('body')] > .35)]
        q = v - base
        k = np.abs(q @ up) < .018
        q = q[k] - np.outer(q[k] @ up, up)
        fwd = unit(np.array([0, 0, 1.]) - up * up[2])
        cen = fwd * ((q @ fwd).max() + (q @ fwd).min()) / 2
        q = q - cen
        a = np.arctan2(q[:, 0], q @ fwd)
        r = np.linalg.norm(q, axis=1)
        aa = np.arange(64) / 64 * 2 * np.pi
        R = np.array([r[np.abs(np.angle(np.exp(1j * (a - t)))) < .25].max() for t in aa])
        R = calm(R[:, None], 5)[:, 0]
        way = np.outer(np.sin(aa), [1, 0, 0]) + np.outer(np.cos(aa), fwd)
        return base + cen + self.shift, up, fwd, aa, R, way

    def linen(self):
        mid, up, fwd, a, R, way = self.throat()
        ring = lambda o, y: mid + way * (R + o)[:, None] + np.outer(np.broadcast_to(y, a.shape), up)
        front = np.exp(-(np.angle(np.exp(1j * a)) / .30) ** 2)
        H = .030 - .010 * front
        rows = [ring(.0025, -.030), ring(.0028, -.010), ring(.0032, .008), ring(.0040, H), ring(.0046, H + .0010), ring(.0052, H), ring(.0050, .008), ring(.0050, -.012), ring(.0052, -.032)]
        out = [surface(rows, LINEN, STARCH, closed=True, smoother=1)]
        if self.style['neck'] == 'cravat':
            # A black cravat wound round it, a knot, and two short ends.
            rows = []
            for t in np.linspace(0, 2 * np.pi, 13)[:-1]:
                rows.append(ring(.0105 + .0050 * np.cos(t) + .0008 * np.sin(a * 7 + 3 * np.sin(t)), .002 + .0125 * np.sin(t) + .0008 * np.sin(a * 11 + t * 2)))
            rows.append(rows[0])
            m = surface(rows[::-1], CLOTH, BLACK, closed=True, smoother=0)
            out.append(m)
            k = mid + way[0] * (R[0] + .017)
            knot = lambda u, v: [k[j] + np.cos(v * 2 * np.pi) * np.sin(u * np.pi) * [.0145, 0, 0][j] + np.sin(v * 2 * np.pi) * np.sin(u * np.pi) * .0085 * fwd[j] + np.cos(u * np.pi) * .0125 * up[j] * (1 + .08 * np.cos(v * 25)) for j in range(3)]
            b = sheet(knot, 20, 10, CLOTH, BLACK, uv=(.09, .03))
            if (b.n * (b.v - k)).sum(1).mean() < 0:
                b.f, b.n = b.f[:, ::-1], -b.n
            out.append(b)
            for sg in (-1, 1):
                pts = [k + fwd * .002, k + fwd * .010 + [sg * .008, -.022, 0], k + fwd * .012 + [sg * .017, -.055, .002], k + fwd * .008 + [sg * .022, -.085, .002]]
                line = spline(pts, 12)
                wid = np.interp(np.linspace(0, 1, 12), [0, .25, 1], [.006, .013, .017])
                q = np.linspace(-1, 1, 7)
                rows = np.stack([p + np.outer(q * w_, [1, 0, .1 * sg]) + np.outer((.0025 * np.cos(q * 5 + j * .5)), fwd) for j, (p, w_) in enumerate(zip(line, wid))])
                out.append(surface(rows, CLOTH, BLACK, .0016))
        return out

    def scarf(self):
        mid, up, fwd, a, R, way = self.throat()
        col = np.array(self.style['scarf'])
        rng = np.random.default_rng(self.i)
        out = []

        def band(line, side, face, wide, deep, seed):
            """Knitted wool folded along its length: a fat, creased ribbon through a line."""
            k = len(line)
            t = np.arange(28) / 28 * 2 * np.pi
            rows = []
            for j in range(k):
                fold = 1 + .20 * np.sin(3 * t + seed + j * .05) + .13 * np.sin(5 * t + 2 * seed - j * .11) + .06 * np.sin(9 * t + j * .2)
                w_ = wide if np.isscalar(wide) else wide[j]
                d_ = deep if np.isscalar(deep) else deep[j]
                rows.append(line[j] + np.outer(np.cos(t) * w_ * fold, side[j]) + np.outer(np.sin(t) * d_ * fold, face[j]))
            m = surface(rows, WOOL, col, closed=True)
            m.uv = m.uv + rng.random(2)
            if (m.n * (m.v - np.repeat(line, 28, 0))).sum(1).mean() < 0:
                m.f, m.n = m.f[:, ::-1], -m.n
            m.c *= (1 + .25 * noise3(m.v * 120, 5))[:, None]
            return m
        for turn, (lift, off, seed) in enumerate(((-.004, .021, 1.0), (.024, .026, 4.0))):
            q = np.linspace(0, 2 * np.pi, 57)
            RR = np.interp(q, np.r_[a, 2 * np.pi], np.r_[R, R[0]])
            w = np.outer(np.sin(q), [1, 0, 0]) + np.outer(np.cos(q), fwd)
            line = mid + w * (RR + off + .004 * np.sin(q * 2 + seed))[:, None] + np.outer(lift + .009 * np.sin(q + seed) + .003 * np.sin(q * 3), up)
            out.append(band(line, np.tile(up, (57, 1)), w, .021, .012, seed))
        # One end hangs down the front.
        sg = 1 if self.i % 2 else -1
        k = mid + way[0] * (R[0] + .034) + np.array([sg * .022, .012, 0])
        ys = np.linspace(self.neck[1] - .05, self.neck[1] - .36, 7)
        q, n = self.front(np.linspace(sg * .030, sg * .062, 7), ys, .016)
        ok = np.isfinite(q).all(1)
        line = spline(np.vstack([k[None], q[ok]]), 34)
        d = np.gradient(line, axis=0)
        d /= np.linalg.norm(d, axis=1, keepdims=True)
        face = np.interp(np.linspace(0, 1, 34), [0, 1], [0, 0])[:, None] + unit([0, .1, 1])
        face = face - d * (face * d).sum(1, keepdims=True)
        face /= np.linalg.norm(face, axis=1, keepdims=True)
        side = np.cross(d, face)
        wide = np.interp(np.linspace(0, 1, 34), [0, .15, 1], [.020, .034, .047])
        out.append(band(line, side, face, wide, np.interp(np.linspace(0, 1, 34), [0, .2, 1], [.013, .0095, .0065]), 2.2))
        for s in np.linspace(-.92, .92, 17):
            p = line[-1] + side[-1] * wide[-1] * s
            e = [p, p + d[-1] * .015 + rng.normal(size=3) * .002, p + d[-1] * .034 + rng.normal(size=3) * .004]
            out.append(rod(e, .0019, 5, WOOL, col, n=5))
        return out

    # -------------------------------------------------- below the hem
    def legs(self):
        """Trousers: a body's own legs, with the shape taken off them and creases put on."""
        h = self.h
        hip, knee, ankle = h.head('upperleg01.L')[1], h.head('lowerleg01.L')[1], h.head('foot.L')[1]
        f = h.faces[h.groups['body']]
        y = h.v[f][:, :, 1]
        f = f[(y.min(1) > ankle * .75) & (y.max(1) < hip + (.02 if self.what not in ('seat', 'row') else .10)) & (np.abs(h.v[f][:, :, 0]).max(1) < .3)]
        g, used = compact(f, len(h.v))
        rest = h.v[used].copy()
        g, S = subdivide(g, len(rest))
        W, names = h.bind()
        rest, W = S @ rest, (S @ W[used]).tocsr()
        rest = relax(rest, g, np.unique(rim(g)), 10)
        side = np.sign(rest[:, 0])
        bones = lambda b: np.array([h.head(f'{b}.R') if s < 0 else h.head(f'{b}.L') for s in side])
        K, A, H = bones('lowerleg01'), bones('foot'), bones('upperleg01')
        yy = rest[:, 1]
        t = np.clip((yy - A[:, 1]) / (K[:, 1] - A[:, 1]), 0, 1)
        t2 = np.clip((yy - K[:, 1]) / (H[:, 1] - K[:, 1]), 0, 1)
        axis = np.where((yy < K[:, 1])[:, None], A + (K - A) * t[:, None], K + (H - K) * t2[:, None])
        q = rest - axis
        q[:, 1] = 0
        rad = np.linalg.norm(q, axis=1)
        a = np.arctan2(q[:, 0], q[:, 2])
        want = np.where(yy < K[:, 1], .078 - .008 * t, .070 + .012 * t2)
        want = want * (.92 if h.v[:, 1].max() < 1.65 else 1.0)
        rr = np.maximum(rad + .005, want * step(.98, .55, t2) + (rad + .005) * step(.55, .98, t2))
        low = step(.30, .0, t)
        crease = .0055 * low * np.sin((yy - A[:, 1]) * 150 + 1.8 * np.sin(a + side) + 2.2 * noise3(rest * [9, 14, 9], 8)) + .004 * step(.16, .02, np.abs(yy - K[:, 1])) * np.sin(yy * 120 + 1.5 * np.cos(a) * side + 3 * noise3(rest * 8, 9)) * step(.3, -.6, np.cos(a))
        rr = rr + crease + .004 * fbm(rest * 13, 3, 11) + .0035 * np.exp(-(a / .10) ** 2) * step(.0, .15, t)
        zone = step(1.0, .75, t2)
        new = axis + q / np.maximum(rad, 1e-6)[:, None] * (rr * zone + (rad + .004) * (1 - zone))[:, None]
        new[:, 1] = yy
        v = bend(new, W, names, h.solve(self.pose.p))
        v2, tr, src = thick(v, g, .002, inner=False)
        hipw = step(hip + .02, hip - .16, yy) * side
        r = np.stack([hipw, step(knee + .05, knee - .05, yy), 0 * yy + 2.2 / 127, 0 * yy], 1)  # the third says it is a leg
        if self.what in ('seat', 'row'):
            r *= 0
        c = np.array([.032, .029, .031]) * (1 + .8 * step(.20, .05, yy - ankle + .03 * noise3(rest * 14, 2)))[:, None]
        return Mesh(v, triangles(g), WOOL, normals(v, triangles(g)), c, r=r, uv=np.stack([a * .075 + side * .5, yy], 1))

    def boots(self):
        out = []
        h = self.h
        for s, sg in (('R', -1), ('L', 1)):
            foot = h.v[h.verts('body')]
            foot = foot[(foot[:, 1] < .07) & (foot[:, 0] * sg > 0)]
            at = h.head(f'foot.{s}')
            L = foot[:, 2].max() - foot[:, 2].min()
            k = L / .262
            heel = foot[:, 2].min() - at[2]
            m = boot(sg).move(scale=k)
            m.v[:, 2] += heel - m.v[:, 2].min() + .004
            R = self.pose.world(f'foot.{s}')
            drop = np.array([0, at[1], 0])
            m = m.move(R, self.at[f'foot.{s}'] - R @ drop)
            low = m.v[:, 1].min()
            m.r[:] = [sg, 1, 1, 0] if self.what not in ('seat', 'row') else [0, 0, 0, 0]
            self.floor = min(getattr(self, 'floor', 9), low)
            out.append(m)
        return out

    # -------------------------------------------------- hands
    def hand(self, s):
        h, who = self.h, faces.CAST[self.i]
        W, names = h.bind()
        mine = [i for i, b in enumerate(names) if b.endswith('.' + s) and b.startswith(('finger', 'metacarpal', 'wrist', 'lowerarm'))]
        w = np.asarray(W[:, mine].sum(1)).ravel()
        body = h.groups['body']
        fs = body[(w[h.faces[body]] > .5).all(1)]
        used, S, vi, uv, tri = skin.corners(h, fs, 1, True)
        know = skin.Hand() if not hasattr(Coat, 'know') else Coat.know
        Coat.know = know
        flip = np.array([1, 1, 1]) if s == 'R' else np.array([-1, 1, 1])
        whole = np.stack([vi[tri[:, k]] for k in range(3)], 1)
        plain = S @ know.h.v[used]
        k = know(plain * flip, normals(plain, whole) * flip)
        v = S @ bend(h.v, W, names, h.solve(self.pose.p))[used]
        n = normals(v, whole)
        old = who['wrinkles']
        v = v + n * ((k['raised'] * 2.2 - 1.4 * k['back'] * (1 - np.clip(k['raised'], 0, 1)) * (1 - k['nail'])) * .001 * old)[:, None]
        k['spots'] = k['spots'] * who['spots']
        n = normals(v, whole)
        m = Mesh(v[vi], tri, SKIN, n[vi], np.clip(skin.colour(k, np.array(who['tone'])), 0, 1)[vi], uv=uv, r=np.zeros((len(vi), 4)))
        t = (m.v - self.at[f'wrist.{s}']) @ unit(self.at[f'lowerarm01.{s}'] - self.at[f'wrist.{s}'])
        m = m.take(m.f[(t[m.f] < .05).all(1)])
        swing = 0 if self.what in ('seat', 'row') or (self.what == 'carry' and s == 'R') else (1 if s == 'L' else -1)
        nail = m.r.copy()
        m.r[:, 3] = swing
        m.nail = k['nail'][vi]
        return m, swing

    def shirtcuff(self, s, swing):
        w, e = self.at[f'wrist.{s}'], self.at[f'lowerarm01.{s}']
        back = unit(e - w)
        x = unit(np.cross(back, [0, 0, 1.]) if abs(back[2]) < .8 else np.cross(back, [0, 1, 0]))
        y = np.cross(back, x)
        b = self.body[self.h.verts('body')]
        q = b - w
        k = (np.abs(q @ back - .015) < .022) & (np.linalg.norm(q, axis=1) < .07)
        a = np.arctan2(q[k] @ y, q[k] @ x)
        r = np.hypot(q[k] @ y, q[k] @ x)
        aa = np.arange(40) / 40 * 2 * np.pi
        R = np.array([r[np.abs(np.angle(np.exp(1j * (a - t)))) < .35].max() for t in aa]) + .0035
        R = np.maximum(calm(R[:, None], 3)[:, 0], .024)
        way = np.outer(np.cos(aa), x) + np.outer(np.sin(aa), y)
        rows = [w + way * (R + o)[:, None] + back * t for t, o in ((.035, -.001), (.008, -.001), (.0005, -.0008), (-.0008, .0002), (.0005, .0012), (.012, .0014), (.036, .0012))]
        m = surface(rows, LINEN, STARCH, closed=True)
        if (m.n[-20:] * np.tile(way, (len(rows), 1))[-20:]).sum(1).mean() < 0:
            m.f, m.n = m.f[:, ::-1], -m.n
        m.r[:, 3] = swing
        return m

    def all(self):
        o = self.openings()
        parts = [self.cloth(), self.collar(o['neck']), *self.buttons(), *self.pockets(), *self.linen()]
        if self.style['neck'] == 'scarf':
            parts += self.scarf()
        nails = []
        for s in 'RL':
            parts.append(self.cuff(o[s], s))
            m, swing = self.hand(s)
            nails.append(m)
            parts += [m, self.shirtcuff(s, swing)]
        parts += [self.legs(), *self.boots()]
        m = join(*parts)
        m.v[:, 1] -= self.floor
        return m


def boot(sg):
    """A laced ankle boot, heel at the back of z = 0, for the left (sg = 1) or the right foot."""
    n = 56
    a = np.arange(n) / n * 2 * np.pi
    from scipy.interpolate import PchipInterpolator
    # The shape it was made on: from above, at the welt.
    zs = np.array([-.075, -.066, -.04, 0, .05, .10, .145, .178, .196, .2])
    inn = np.array([0, .020, .029, .028, .027, .033, .036, .028, .010, 0])
    out = np.array([0, .021, .031, .034, .040, .044, .037, .022, .006, 0])
    t = np.linspace(0, 1, 400)
    zz = -.075 + .275 * t
    I, O = PchipInterpolator(zs, inn), PchipInterpolator(zs, out)

    def outline(grow=0.0):
        z = np.concatenate([zz, zz[::-1]])
        x = np.concatenate([O(zz), -I(zz[::-1])]) * sg
        p = np.stack([x, 0 * x, z], 1)
        keep = np.r_[True, np.linalg.norm(np.diff(p, axis=0), axis=1) > 1e-6]
        p = even(p[keep][:-1], n)
        c = np.array([0, 0, .05])
        q = p.copy()
        d = np.roll(p, -1, 0) - np.roll(p, 1, 0)
        nn = np.stack([d[:, 2], 0 * a, -d[:, 0]], 1)
        nn /= np.linalg.norm(nn, axis=1, keepdims=True)
        if (nn * (p - c)).sum(1).mean() < 0:
            nn = -nn
        return q + nn * grow, nn
    P, N = outline()
    z = P[:, 2]
    rows = []
    SOLE = .021
    # How far it reaches in front of, behind and beside the ankle at each height, going up.
    way = np.arctan2(P[:, 0], z - .03)
    ys = np.array([.021, .030, .040, .050, .058, .066, .076, .088, .102, .118, .135, .152, .170, .190])
    toe = np.array([.200, .203, .200, .188, .168, .143, .118, .096, .076, .061, .053, .050, .050, .051])
    heel = np.array([-.075, -.078, -.079, -.078, -.077, -.076, -.074, -.071, -.069, -.068, -.069, -.071, -.073, -.074])
    wide = np.array([1.0, 1.05, 1.06, 1.05, 1.02, .98, .95, .93, .92, .92, .94, .97, 1.0, 1.02])
    for y in np.r_[np.linspace(.021, .03, 3), np.linspace(.034, .074, 11), np.linspace(.08, .19, 12)]:
        t, h_, w_ = (PchipInterpolator(ys, q)(y) for q in (toe, heel, wide))
        # Near the toes the foot is flat and broad; higher up it is an egg round the leg.
        egg = step(.045, .12, y)
        zz_ = np.where(z > 0, z * t / .2, z * h_ / -.075)
        arch = np.sqrt(np.clip(1 - (np.clip(zz_, 0, None) / max(t, 1e-4)) ** 6, 0, 1))
        x_foot = P[:, 0] * w_ * (.55 + .45 * arch) * (1 - .30 * step(.04, .075, y) * step(.02, .12, zz_))
        a_ = np.arctan2(P[:, 0], z - .02)
        x_leg, z_leg = .037 * w_ * np.sin(a_), (t + h_) / 2 + (t - h_) / 2 * np.cos(a_)
        rows.append(np.stack([x_foot * (1 - egg) + x_leg * egg, np.full(n, y), zz_ * (1 - egg) + z_leg * egg], 1))
    for w, y in ((.95, .191), (.90, .185), (.88, .150)):
        q = rows[25].copy()
        c_ = np.array([0, 0, -.011])
        q = c_ + (q - c_) * [w, 0, w]
        q[:, 1] = y
        rows.append(q)
    R = np.stack(rows)
    v, f = tube(R)
    v, f = finer(v, f)
    # It creases where a foot bends, and leather remembers.
    cr = np.exp(-((v[:, 2] - .098) / .030) ** 2) * step(SOLE + .012, SOLE + .03, v[:, 1])
    w = np.sin(v[:, 2] * 420 + 9 * v[:, 0] * sg * 6 + 2.0 * noise3(v * 40, 3))
    t = triangles(f)
    nr = normals(v, t)
    if (nr * (v - [0, .07, .03])).sum(1).mean() < 0:
        t = t[:, ::-1]
        nr = -nr
    an = np.exp(-((v[:, 1] - .128) / .022) ** 2) * np.sin(v[:, 1] * 330 + 2 * noise3(v * 30, 5))
    toecap = np.exp(-((v[:, 2] - .142 + 9 * v[:, 0] ** 2) / .0016) ** 2)
    v = v + nr * (.0011 * cr * w + .0013 * an + .0010 * noise3(v * 28, 7) - .0010 * toecap)[:, None]
    dust = step(.075, .02, v[:, 1] + .012 * noise3(v * 60, 2))
    c = np.array([.026, .017, .014]) * (1 + .5 * np.clip(cr * w, 0, 1))[:, None]
    c = c + (np.array([.085, .068, .062]) - c) * (dust * .45)[:, None]
    up = Mesh(v, t, LEATHER, normals(v, t), c, uv=np.stack([v[:, 0] * .7 + v[:, 2], v[:, 1] + v[:, 0] * .7], 1))
    parts = [up]
    # Sole, welt and heel.
    def slab(z0, z1, y0, y1, grow, col, m=LEATHER):
        Q, _ = outline(grow)
        Q = Q.copy()
        Q[:, 2] = np.clip(Q[:, 2], z0, z1)
        lift = lambda y: y + 0 * Q[:, 2]
        ring = lambda y, g: np.stack([Q[:, 0] * g, lift(y), Q[:, 2] * g + (1 - g) * np.clip(.05, z0, z1)], 1)
        rr = np.stack([ring(y0, 1e-4), ring(y0, .985), ring(y0 + .0012, 1), ring(y1 - .001, 1), ring(y1, .985), ring(y1, 1e-4)])
        v, f = tube(rr)
        t = triangles(f)
        if (np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]) * (v[t].mean(1) - [0, (y0 + y1) / 2, np.clip(.05, z0, z1)])).sum(1).mean() < 0:
            t = t[:, ::-1]
        return Mesh(v, t, m, normals(v, t), col, uv=v[:, [0, 2]])
    parts += [slab(-1, 1, .0125, .0215, .0035, (.020, .014, .012)), slab(-1, -.018, 0, .0135, .0015, (.017, .012, .010))]
    # Laces, over a tongue, up to the ankle.
    k = up.n[:, 2] > .08
    ahead = LinearNDInterpolator(up.v[k][:, :2], up.v[k][:, 2])
    for j in range(5):
        y = .084 + j * .0150
        zc = PchipInterpolator(ys, toe)(y)
        pts = []
        for x in np.linspace(-.017, .017, 7):
            yy = y + .003 * np.sin(x * 90)
            at = ahead(x, yy)
            pts.append([x, yy, (at if np.isfinite(at) else zc) + .0010])
        parts.append(rod(np.array(pts), .0017, 6, THREAD, (.02, .017, .016)))
    m = join(*parts)
    m.v[:, 2] += .075
    return m


# ---------------------------------------------------------------- hats
def hat(ax=.082, az=.102, inside=False):
    """A silk hat, its brim at y = 0, made to fit a head so wide and so long."""
    n = 96
    a = np.arange(n) / n * 2 * np.pi
    oval = lambda k, y, dx=0: np.stack([np.sin(a) * (ax + k), np.full(n, y) if np.isscalar(y) else y, np.cos(a) * (az + k)], 1)
    parts = []
    # The crown: drawn in a little at the waist, flat on top with a soft edge.
    prof = []
    for y in np.linspace(.0, .158, 15):
        prof.append((.0045 + .0095 * (y / .158) ** 2.4 - .0030 * np.sin(np.pi * y / .158), y))
    for t in np.linspace(.25, np.pi / 2, 5):
        prof.append((.0140 - .0045 * (1 - np.cos(t)), .158 + .0045 * np.sin(t)))
    rows = [oval(k, y) for k, y in prof]
    for s in (.85, .55, .25, .001):
        q = oval(.0095, .1628)
        q[:, [0, 2]] *= s
        q[:, 1] += .0012 * (1 - s)
        rows.append(q)
    m = surface(rows, SILK, BLACK, closed=True)
    m.v[:, [0, 2]] += (m.n * .0006 * noise3(m.v * [30, 60, 30], 5)[:, None])[:, [0, 2]]
    parts.append(m)
    # The band.
    band = [oval(.0052, .0006)] + [oval(.0062 + .0004 * np.sin(np.pi * t), .001 + .036 * t) for t in np.linspace(0, 1, 6)] + [oval(.0040, .0375)]
    parts.append(surface(band, CLOTH, (.012, .011, .012), closed=True))
    bow = [plank((ax + .0085, .019, .0), (.0035, .026, .016), CLOTH, (.013, .012, .013), bevel=.0015)]
    parts += bow
    # The brim: dips at front and back, curls up at the sides, bound with ribbon.
    dip = lambda k: -.012 * np.cos(a) ** 2 * (k / .05) ** 1.4
    curl = lambda k: .021 * np.sin(a) ** 2 * np.clip(k / .05, 0, 1) ** 2.4
    W = .050
    top, under = [], []
    for s in np.linspace(0, 1, 10):
        k = .003 + W * s
        q = oval(k - .007 * np.sin(a) ** 2 * s ** 3, dip(k) + curl(k) + .0022)
        top.append(q)
        q = oval(k - .007 * np.sin(a) ** 2 * s ** 3, dip(k) + curl(k) - .0010)
        under.append(q)
    edge = []
    for t in np.linspace(-np.pi / 2, np.pi / 2, 5):
        k = .003 + W
        edge.append(oval(k - .007 * np.sin(a) ** 2 + .0026 * np.cos(t), dip(k) + curl(k) + .0006 - .0026 * np.sin(-t) * -1))
    parts.append(surface(top[::-1], SILK, BLACK, closed=True))
    u = surface(under, SILK, (.030, .027, .028), closed=True)
    parts.append(u)
    parts.append(surface(np.stack(edge), CLOTH, (.013, .012, .013), closed=True))
    # Inside: a leather band and a lining.
    ins = [oval(.0030, -.0008), oval(.0022, .004), oval(.0016, .036), oval(.0028, .038)] if inside else []
    if inside:
        parts.append(surface(ins, LEATHER, (.16, .085, .05), closed=True))
        parts.append(surface([oval(.0010, .034), oval(-.0002, .062), oval(-.0002, .09), oval(.0025, .125), oval(.0070, .152), oval(-.03, .156), oval(-.0815, .156)], CLOTH, (.20, .17, .16), closed=True))
    for p in parts:
        if len(p.v) > 200:
            pass
    return join(*parts)


def head(i):
    who = faces.CAST[i]
    o = faces.head(who, seed=i)
    h, sk = o['human'], o['skin']
    v, whole, n = o['vertex']
    eye = o['eye']
    # Where the hat sits: a slanting plane round the brow.
    tilt = rot([1, 0, 0], -.10)
    base = np.array([0, eye[1] + .060, eye[2] - .075])
    q = (v - base) @ tilt
    ring = q[(np.abs(q[:, 1]) < .006)]
    ax = np.abs(ring[:, 0]).max() + .0050
    az = (ring[:, 2].max() - ring[:, 2].min()) / 2 + .0050
    base = base + tilt @ [0, 0, (ring[:, 2].max() + ring[:, 2].min()) / 2]
    top = hat(ax, az).move(tilt, base)
    top.r[:, 0] = 1
    # Hair as it is under a hat.
    p, w, c = o['hairs'].all()
    q = (p - base) @ tilt
    under = (q[..., 1] > -.0015) & ((q[..., 0] / (ax + .062)) ** 2 + (q[..., 2] / (az + .062)) ** 2 < 1)
    k = p.shape[1]
    # Each hair starts where it comes out.
    first = np.where(under.any(1), k - 1 - np.argmax(under[:, ::-1], 1) + 1, 0)
    keep = first < k - 1
    p, w, c, first = p[keep], w[keep], c[keep], first[keep]
    t = first[:, None] + np.linspace(0, 1, k)[None] * (k - 1 - first[:, None])
    j = np.minimum(t.astype(int), k - 2)
    row = np.arange(len(p))[:, None]
    p = p[row, j] + (p[row, j + 1] - p[row, j]) * (t - j)[..., None]
    # The skin that the hat hides.
    q = (sk.v - base) @ tilt
    hid = (q[:, 1] > .012) & ((q[:, 0] / (ax + .004)) ** 2 + (q[:, 2] / (az + .004)) ** 2 < 1.2)
    sk.r[:, 0] = np.clip(o['rise'], 0, 1)
    sk.r[:, 1] = 0
    sk = sk.take(sk.f[~hid[sk.f].all(1)])
    # Below the collar, too.
    low = h.head('neck01')[1] - .012
    sk = sk.take(sk.f[(sk.v[sk.f][:, :, 1] + .30 * sk.v[sk.f][:, :, 2]).max(1) > low + .0])
    eyes = o['eyes']
    eyes.r[:, 0] = 1
    solid = join(sk, eyes, top)
    # Hair shades the skin.
    shade(solid, rays=72, reach=.10, lift=.0006)
    tree = cKDTree(sk.v)
    root = tree.query(p[:, 0])[1]
    turn = sk.r[root, 0]
    from pack import openness
    walls = (solid.v, solid.f)
    mid = p[:, k // 2]
    up = sk.n[tree.query(mid)[1]]
    a = openness(mid, up, walls, rays=32, reach=.08, lift=.002)
    # Hairs deep in a beard are darker than those on the outside.
    d, _ = cKDTree(p.reshape(-1, 3)).query(mid + up * .002, k=24)
    dense = np.clip(.0035 / d.mean(1), 0, 1)
    out = ((mid - sk.v[tree.query(mid)[1]]) * up).sum(1)
    a = np.clip(a * (1 - .5 * dense * step(.008, 0, out)), 0, 1)
    # And how bumpy the skin is, with age.
    s = solid.m == SKIN
    solid.r[s, 1] = 0
    solid.r[s, 2] = .25 + .75 * who['wrinkles']
    r = np.zeros((len(p), 4))
    r[:, 0] = turn
    hairs = (p, w, c, a, r, HAIR)
    j = h.head('neck03')
    return solid, hairs, [0, float(j[1]), float(j[2]), .95]


def write(what, folder):
    kind, i = what[:-1], int(what[-1])
    out = Pack()
    if kind == 'head':
        m, hairs, joint = head(i)
        np.savez(f'{folder}/{what}.npz', v=m.v, f=np.hstack([m.f, m.f[:, 2:]]), c=m.c * (.25 + .75 * m.a[:, None]))
        np.savez(f'{folder}/{what}h.npz', p=hairs[0], w=hairs[1], c=hairs[2] * (.3 + .7 * hairs[3][:, None]))
        out.add(what, [reduce(m, 17000, .003), reduce(m, 5200, .02), coarse(m, 1300), coarse(m, 380)], hair=hairs, fine=.00006, joint=joint)
    else:
        c = Coat(i, kind)
        m = c.all()
        shade(m, rays=64, reach=.28, lift=.002)
        np.savez(f'{folder}/{what}.npz', v=m.v, f=np.hstack([m.f, m.f[:, 2:]]), c=m.c * (.25 + .75 * m.a[:, None]))
        h = c.h
        notes = dict(joint=[float(h.head(b)[1]) - c.floor for b in ('upperleg01.L', 'lowerleg01.L', 'foot.L', 'upperarm01.L')])
        if kind in ('seat', 'row'):
            notes = dict(seat=round(c.pose.seat - c.floor, 4))
        if kind == 'carry':
            notes['grip'] = [round(float(x), 4) for x in c.pose.grip - [0, c.floor, 0]]
        notes['head'] = [round(float(x), 5) for x in c.shift - [0, c.floor, 0]]
        out.add(what, [reduce(m, 18000, .004), reduce(m, 5600, .02), coarse(m, 1500), coarse(m, 420)], fine=.0002, **notes)
    out.save(f'{folder}/{what}.bin')


ALL = [f'head{i}' for i in range(6)] + [f'stand{i}' for i in range(6)] + ['carry0', 'carry2', 'carry4', 'seat1', 'seat2', 'seat3', 'seat5', 'row2']
if __name__ == '__main__' and sys.argv[2:3] == ['boot']:
    m = boot(1)
    shade(m, rays=48, reach=.1)
    np.savez(sys.argv[1] + '/boot.npz', v=m.v, f=np.hstack([m.f, m.f[:, 2:]]), c=m.c * 3 * (.25 + .75 * m.a[:, None]))
elif __name__ == '__main__':
    for what in sys.argv[2:] or ALL:
        write(what, sys.argv[1])
