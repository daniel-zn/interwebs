"""What skin looks like up close: creases, pores and veins, worked out from where a point is on the resting body.

`python skin.py out.webp` draws the relief of half a head (it is folded down the middle) and a right hand into one
picture, 2048 by 1024. Grey is level; white is RELIEF millimetres up, black as far down.
"""
import sys
import numpy as np
from human import Human, normals, triangles, subdivide, compact, fbm, noise3, DATA

RELIEF = 0.45
# Where in the body's layout each half of the picture comes from: u0, v0, size.
HEAD = (0.640, 0.4835, 0.357)   # u, distance from the middle line
HAND = (0.358, 0.007, 0.199)

_uv = {}


def layout():
    """Corners' places in the body's layout: uv, and for each face of the base mesh its four."""
    if not _uv:
        vt, ft = [], []
        with open(DATA + '/3dobjs/base.obj') as f:
            for line in f:
                w = line.split()
                if w and w[0] == 'vt':
                    vt.append([float(w[1]), float(w[2])])
                elif w and w[0] == 'f':
                    t = [int(x.split('/')[1]) - 1 for x in w[1:]]
                    ft.append((t + [t[-1]])[:4])
        _uv['v'], _uv['f'] = np.array(vt), np.array(ft)
    return _uv['v'], _uv['f']


def picture(uv, hand):
    """From the body's layout to the picture's, 0..1 across and down. Left hands are right hands seen in a mirror."""
    u, v = uv[:, 0], uv[:, 1]
    if hand:
        u = np.where(u > .562, 1.124 - u, u)
        return np.stack([.5 + .5 * (u - HAND[0]) / HAND[2], (v - HAND[1]) / HAND[2]], 1)
    return np.stack([.5 * (u - HEAD[0]) / HEAD[2], np.abs(v - HEAD[1]) / HEAD[2]], 1)


def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def bump(x, w):
    return np.exp(-(x / w) ** 2)


def cells(p, seed=0):
    """Distance to the nearest and second nearest of points scattered one to a cell."""
    i, f = np.floor(p).astype(np.int64), p - np.floor(p)
    d1, d2 = np.full(len(p), 9.), np.full(len(p), 9.)
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            for c in (-1, 0, 1):
                j = i + [a, b, c]
                h = (j[:, 0] * 73856093) ^ (j[:, 1] * 19349663) ^ (j[:, 2] * 83492791) ^ (seed * 7919)
                h = (h ^ (h >> 13)) * 1274126177
                q = np.stack([(h & 1023), (h >> 10) & 1023, (h >> 20) & 1023], 1) / 1023
                d = np.linalg.norm(q * .9 + .05 + [a, b, c] - f, axis=1)
                d2 = np.where(d < d1, d1, np.minimum(d2, d))
                d1 = np.minimum(d1, d)
    return d1, d2


def polyline(p, pts):
    """Distance from points to a line through pts, and how far along it, 0..1."""
    pts = np.asarray(pts, float)
    best, at = np.full(len(p), 1e9), np.zeros(len(p))
    n = len(pts) - 1
    for i in range(n):
        a, d = pts[i], pts[i + 1] - pts[i]
        t = np.clip(((p - a) @ d) / (d @ d), 0, 1)
        e = np.linalg.norm(p - a - t[:, None] * d, axis=1)
        at = np.where(e < best, (i + t) / n, at)
        best = np.minimum(best, e)
    return best, at


class Hand:
    """The right hand of the plain body, in millimetres."""

    def __init__(self):
        h = Human(male=1, age=.5)
        self.h = h
        body = h.faces[h.groups['body']]
        self.n = normals(h.v, triangles(body))
        W, names = h.bind()
        mm = lambda p: p * 1000
        self.bones = {}
        for i in range(1, 6):
            for j in range(1, 4):
                b = f'finger{i}-{j}.R'
                a, t = mm(h.head(b)), mm(h.tail(b))
                ax = (t - a) / np.linalg.norm(t - a)
                up = np.cross(ax, h.plane(b))
                up /= np.linalg.norm(up)
                self.bones[i, j] = a, ax, up, np.cross(up, ax), np.linalg.norm(t - a)
        self.wrist = mm(h.head('wrist.R'))
        self.knuckle = {i: mm(h.head(f'finger{i}-1.R')) for i in range(2, 6)}
        k = np.mean([self.knuckle[3], self.knuckle[4]], 0)
        self.along = (k - self.wrist) / np.linalg.norm(k - self.wrist)
        x = self.knuckle[2] - self.knuckle[5]
        x -= self.along * (x @ self.along)
        self.across = x / np.linalg.norm(x)          # towards the thumb
        self.up = np.cross(self.across, self.along)  # out of the back of the hand
        if self.up @ self.bones[3, 1][2] < 0:
            self.up = -self.up

    def __call__(self, p, n):
        """p in metres on the resting plain body, n its normals. Relief (mm), colour, how glossy, how much is nail."""
        p = p * 1000
        size = len(p)
        h, warm, dark, blue = np.zeros(size), np.zeros(size), np.zeros(size), np.zeros(size)
        nail, moon, edge = np.zeros(size), np.zeros(size), np.zeros(size)
        q = p - self.wrist
        s, x, y = q @ self.along, q @ self.across, q @ self.up
        back = step(-.15, .5, n @ self.up)
        wob = fbm(p * .22, 3, 5)
        # Fine lozenges all over, longer across the hand than along it.
        w = np.stack([s * 1.0, x * .62, y * .8], 1) * .95 + wob[:, None] * .7
        d1, d2 = cells(w, 1)
        fine = step(0, .22, d2 - d1)
        e1, e2 = cells(np.stack([s * .42 + x * .1, x * .24 - s * .08, y * .3], 1) + wob[:, None] * .4, 2)
        coarse = step(0, .10, e2 - e1)
        amount = .35 + .65 * back
        h += (.055 * (fine - 1) + .085 * (coarse - 1)) * amount
        h += .03 * noise3(p * 1.9, 3) + .05 * fbm(p * .6, 3, 4)
        # Fingers.
        near = np.full(size, 1e9)
        finger = np.zeros(size)
        for (i, j), (a, ax, up, side, L) in self.bones.items():
            r = p - a
            t, u, v = r @ ax, r @ side, r @ up
            rad = np.hypot(u, v)
            dist = np.where((t > -2) & (t < L + 6), rad, 99)
            mine = dist < 13.5
            near = np.minimum(near, dist)
            dorsal = step(-.1, .55, n @ up)
            palm = step(.0, .5, -(n @ up))
            if j > 1:
                # Folds over the joint, bowed, each fading towards the sides, and the deep ones under it.
                reach = 5.2 if j == 2 else 3.2
                ks = (-6.6, -4.4, -2.5, -.8, .9, 2.8, 4.9, 7.) if j == 2 else (-3.6, -1.7, .1, 1.9, 3.8)
                for m, k in enumerate(ks):
                    bow = .055 * u * u * np.sign(k + .01) * (1 if abs(k) > 1 else .3)
                    line = t - k + bow * .5 + 1.1 * noise3(np.stack([u * .33, np.full(size, m * 7. + i), np.zeros(size)], 1), 11)
                    f = bump(line, .34) * bump(u, reach * (1.2 - .08 * abs(k))) * dorsal * mine
                    h -= f * (.42 if j == 2 else .3)
                    dark += f * .55
                    h += .16 * bump(line - .85, .6) * bump(u, reach) * dorsal * mine
                warm += .75 * bump(t, 7.5) * dorsal * mine * (1 if j == 2 else .6)
                for k in (-1.1, .9) if j == 2 else (0,):
                    f = bump(t - k + .02 * u * u, .4) * palm * mine
                    h -= .4 * f
                    dark += .5 * f
            elif i > 1:
                f = bump(t - .42 * L + .02 * u * u, .5) * palm * mine
                h -= .4 * f
                dark += .5 * f
                warm += .8 * bump(np.hypot(t, u), 9) * dorsal * mine
            if j == 3:
                half, wide, mid = (.30 * L, 6.6, 1.2) if i == 1 else (.285 * L, 5.4 * (L / 25) ** .7, -.3)
                c = .645 * L
                a_, b_ = (t - c) / half, (u - mid) / wide
                out = (np.abs(a_) ** np.where(a_ < 0, 2.3, 4)) + np.abs(b_) ** 3.2
                on = mine * (n @ up > .1)
                body = step(1.12, .93, out) * on
                nail = np.maximum(nail, body)
                rim = bump(out - 1.12, .13) * on * step(1.25, .6, a_)
                h += -.36 * rim * (1 - .55 * step(.2, .9, a_)) + .22 * bump(out - 1.55, .32) * on * step(.7, .0, a_)
                dark += rim * .8
                h += body * .02 * np.sin(u * 9 + np.sin(u * 2.3) * 2)
                moon = np.maximum(moon, body * step(1.0, .55, np.hypot((a_ + 1.12) * 1.5, b_)))
                edge = np.maximum(edge, body * step(.62, .80, a_ + .12 * b_ * b_))
                warm += .55 * step(.5, 1.05, t / L) * mine
            finger = np.maximum(finger, mine * 1.)
        dorsum = back * step(2, 14, s) * step(100, 88, s)
        # The strings of the fingers, fanning out from the wrist, and the veins that cross them.
        raised = np.zeros(size)
        for i, k in self.knuckle.items():
            foot = self.wrist + self.along * 6 + self.across * (i - 3.4) * -3.5
            d, t = polyline(p - np.outer(y, self.up), [foot - self.up * ((foot - self.wrist) @ self.up), k - self.up * ((k - self.wrist) @ self.up)])
            raised += .75 * bump(d, 2.4) * step(.12, .55, t) * step(1.0, .86, t) * back
        at = lambda s_, x_: self.wrist + self.along * s_ + self.across * x_
        for pts, w_ in ((((-22, 13), (-4, 17), (14, 12), (30, 13), (46, 10), (62, 11), (76, 9)), 1.), (((30, 13), (42, 1), (56, -4), (72, -3)), .9),
                        (((-20, -12), (0, -14), (18, -11), (36, -15), (54, -13), (72, -16)), 1.), (((36, -15), (50, -23), (66, -27)), .75),
                        (((14, 12), (24, 0), (34, -5), (36, -15)), .8), (((30, 13), (40, 23), (56, 27)), .7), (((42, 1), (54, 3), (66, 0)), .6)):
            flat = np.array([at(*k) for k in pts])
            wig = p - np.outer(y, self.up) + np.outer(noise3(p * .09, 21), self.across) * 2.4 + np.outer(noise3(p * .1, 22), self.along) * 2
            d, t = polyline(wig, flat)
            v = bump(d, 1.55 * w_) * back * step(-26, -8, s) * step(90, 74, s)
            raised += .8 * w_ * v
            blue += .8 * w_ * bump(d, 2.1 * w_) * back * step(90, 74, s)
        # Rings round the wrist.
        for k in (-6., -1.5, 4.):
            f = bump(s - k + .012 * x * x + 1.2 * noise3(p * .12, 31), .5) * (1 - back * .75) * (np.abs(x) < 32)
            h -= .3 * f
            dark += .3 * f
        h *= 1 - nail * .93
        # Freckles and the brown spots that come with age.
        c1, _ = cells(p * .115 + 5, 8)
        spots = step(.24, .16, c1 + .10 * noise3(p * .8, 9)) * back * step(-.2, .3, noise3(p * .05, 10)) + .6 * step(.17, .10, cells(p * .28, 12)[0]) * back
        blotch = fbm(p * .13, 4, 14)
        return dict(relief=h, raised=raised * (1 - nail), warm=np.clip(warm, 0, 1), dark=np.clip(dark, 0, 1), blue=np.clip(blue, 0, 1), nail=nail, moon=moon, edge=edge, spots=np.clip(spots, 0, 1), blotch=blotch, back=back)


def colour(k, base=(.50, .315, .235)):
    """Skin's own colour from what is known about each point."""
    c = np.tile(np.asarray(base), (len(k['warm']), 1))
    mix = lambda c, to, a: c + (np.asarray(to) - c) * np.clip(a, 0, 1)[:, None]
    c *= (1 + .22 * k['blotch'])[:, None]
    c = mix(c, np.asarray(base) * (1.04, .70, .66), k['warm'] * .62 + np.clip(k['blotch'], 0, 1) * .35)
    c = mix(c, np.asarray(base) * (.62, .80, .92), k['blue'] * .42)
    c = mix(c, np.asarray(base) * (.52, .42, .36), k['spots'] * .55)
    c = mix(c, np.asarray(base) * (.55, .36, .32), k['dark'] * .55)
    if 'mouth' in k:
        c = mix(c, np.asarray(base) * (.80, .47, .46), k['mouth'] * .85)
        c = mix(c, np.asarray(base) * (.72, .52, .52), k['lid'] * .4 + k['under'] * .35)
    if 'nail' in k:
        c = mix(c, (.56, .345, .28), k['nail'])
        c = mix(c, (.66, .53, .47), k['moon'] * .7)
        c = mix(c, (.60, .52, .42), k['edge'] * .85)
    return c


class Head:
    """The head of the plain body, in millimetres from between the eyes."""

    def __init__(self):
        h = Human(male=1, age=.5)
        self.h = h
        self.eye = np.array([abs(h.head('eye.R')[0]), h.head('eye.R')[1], h.head('eye.R')[2]]) * 1000
        lips = h.head('oris05'), h.tail('oris05')
        self.mouth = np.mean([h.tail('oris01'), h.tail('oris05')], 0) * 1000

    def __call__(self, p, n):
        p = p * 1000
        x, y, z = np.abs(p[:, 0]), p[:, 1] - self.eye[1], p[:, 2] - self.eye[2]
        q = np.stack([p[:, 0], y, z], 1)
        fold = np.stack([x, y, z], 1)
        size = len(p)
        ex = self.eye[0]
        my = self.mouth[1] - self.eye[1]
        front = step(-45, -15, z)
        wob = fbm(fold * .09, 3, 5)
        mouth = step(1.25, .85, np.hypot(x / 27, (y - my) / 10.5)) * front
        nose = step(1.2, .5, np.hypot(x / 17, (y + 32) / 17)) * front * step(-2, 8, z)
        cheek = bump(np.hypot((x - 40) / 24, (y + 36) / 22), 1) * front
        brow = step(18, 30, y) * step(85, 60, y) * step(58, 35, x) * front
        d1, d2 = cells(fold * 1.05 + wob[:, None], 1)
        e1, e2 = cells(fold * .46 + wob[:, None] * .7, 2)
        pores = step(.34, .12, d1)
        h = -.10 * pores * (.35 + .65 * np.clip(nose + cheek, 0, 1)) * (1 - mouth)
        h += .04 * (step(0, .2, d2 - d1) - 1) + .07 * (step(0, .1, e2 - e1) - 1) * (1 - mouth) + .05 * fbm(fold * .5, 3, 4)
        dark = pores * .16 * np.clip(nose + cheek * .6, 0, 1)
        lines = np.zeros(size)
        # Across the forehead.
        for m, (k, a) in enumerate(((33, .7), (41, 1), (49.5, .95), (58, .7))):
            wave = y - k - 2.6 * np.cos(x * .075) + 2.4 * noise3(np.stack([x * .05, np.full(size, m * 3.), np.zeros(size)], 1), 7)
            lines += a * bump(wave, .85) * brow * step(-.55, .1, noise3(np.stack([x * .045, np.full(size, m * 9.), np.zeros(size)], 1), 17))
            h += .12 * a * bump(wave - 2.6, 1.7) * brow
        # Between the brows, at the corners of the eyes, and under them.
        lines += .9 * bump(x - 6 - .05 * (y - 18) + .8 * noise3(q * .1, 8), .8) * step(6, 14, y) * step(34, 22, y) * front
        r, a = np.hypot(x - ex - 15, y + 1), np.arctan2(y + 1, x - ex - 15)
        lines += .85 * bump(np.sin(a * 4.6 + .4 + .25 * noise3(q * .1, 9)) , .2) * step(3, 9, r) * step(30, 14, r) * step(1.2, .8, np.abs(a)) * front
        for k, w in ((13.5, .8), (17.5, 1), (22.5, .7)):
            rr = np.hypot((x - ex) * .74, y + 0 + .1 * (x - ex)) + 1.2 * noise3(q * .13, 10)
            lines += .6 * w * bump(rr - k * .92, .7) * step(-3, -8, y) * step(26, 12, np.abs(x - ex - 2)) * front
        # Up and down on the lips, and round the mouth.
        lip = bump(np.sin(x * 2.0 + 1.3 * noise3(q * .3, 12) + .03 * x * x * .1), .28)
        lines += .45 * lip * mouth
        lines += .4 * bump(np.sin(x * .75 + noise3(q * .2, 13)), .2) * step(4, 7, y - my - 3) * step(19, 11, y - my) * step(28, 20, x) * front
        # Rings round the neck.
        for m, k in enumerate((my - 62, my - 76, my - 92)):
            lines += .7 * bump(y - k + .10 * (z + 40) + 3 * noise3(fold * .03, 20 + m), 1.1) * step(-55, -40, y - my)
        h -= .33 * np.clip(lines, 0, 1.4)
        spots = step(.2, .13, cells(q * .09 + 3, 8)[0] + .08 * noise3(q * .6, 9)) * step(-.1, .35, noise3(q * .035, 10)) + .5 * step(.15, .09, cells(q * .22, 12)[0]) * step(0, .3, noise3(q * .05, 15))
        blotch = fbm(q * .07, 4, 14)
        lid = bump(np.hypot((x - ex) / 17, (y + 1) / 9), 1) * front
        under = bump(np.hypot((x - ex + 1) / 15, (y + 12) / 7), 1) * front
        ear = step(66, 72, x) * step(-30, -20, z) * step(30, 20, np.abs(y + 14))
        return dict(relief=h, raised=np.zeros(size), warm=np.clip(nose * .9 + cheek * .75 + ear * .8 + lid * .35, 0, 1), dark=np.clip(dark + lines * .5, 0, 1), blue=np.clip(under * .9, 0, 1),
                    spots=np.clip(spots, 0, 1) * (1 - mouth), blotch=blotch, mouth=mouth, back=front, nose=nose, cheek=cheek, lid=lid, under=under)


def corners(model, faces, times, hand):
    """The faces of a body made smooth: places, places in the picture, and triangles, split where the layout is cut."""
    vt, ft = layout()
    f, used = compact(model.faces[faces], len(model.v))
    g, cut = compact(ft[faces], len(vt))
    uv = picture(vt[cut], hand)
    A = B = None
    for _ in range(times):
        f, S = subdivide(f, len(used) if A is None else A.shape[0])
        g, T = subdivide(g, len(cut) if B is None else B.shape[0])
        A, B = S if A is None else S @ A, T if B is None else T @ B
    if A is not None:
        uv = B @ uv
    n = int(g.max()) + 1
    pairs, inv = np.unique(f.ravel().astype(np.int64) * n + g.ravel(), return_inverse=True)
    return used, A, pairs // n, uv[pairs % n], triangles(inv.reshape(-1, 4))


def relief(size=1024):
    from scipy.interpolate import LinearNDInterpolator
    from scipy.ndimage import gaussian_filter
    out = np.zeros((size, 2 * size), np.float32)
    hand, head = Hand(), Head()
    for k, what in enumerate((head, hand)):
        h = what.h
        W, names = h.bind()
        mine = [i for i, b in enumerate(names) if (b.endswith('.R') and b.startswith(('finger', 'metacarpal', 'wrist', 'lowerarm02')) if k else b.startswith(('head', 'jaw', 'neck', 'oris', 'orbi', 'levator', 'oculi', 'special', 'risorius', 'temporalis')))]
        w = np.asarray(W[:, mine].sum(1)).ravel()
        vt, ft = layout()
        body = h.groups['body']
        zone = ft[body]
        c = vt[zone].mean(1)
        if k:
            ok = (c[:, 0] > HAND[0]) & (c[:, 0] < .562) & (c[:, 1] < HAND[1] + HAND[2])
        else:
            ok = (c[:, 0] > HEAD[0]) & (c[:, 1] > .14)
        used, A, vi, uv, tri = corners(h, body[ok], 2, bool(k))
        p = (A @ h.v[used])
        n = normals(p, np.stack([vi[tri[:, i]] for i in range(3)], 1))
        q = uv.copy()
        q[:, 0] = (q[:, 0] - .5 * k) * 2
        grid = (np.arange(size) + .5) / size
        U, V = np.meshgrid(grid, grid)
        data = np.hstack([p, n])[vi]
        if not k:
            data = data * [1, 1, 1, 1, 1, 1]
            keep = data[:, 0] >= -1e-4
            q, data = q[keep], data[keep]
        got = LinearNDInterpolator(q, data)(np.stack([U.ravel(), V.ravel()], 1))
        bad = np.isnan(got[:, 0])
        got[bad] = got[~bad][0]
        got[:, 3:] /= np.maximum(np.linalg.norm(got[:, 3:], axis=1, keepdims=True), 1e-9)
        r = np.concatenate([what(a[:, :3], a[:, 3:])['relief'] for a in np.array_split(got, 8)])
        r[bad] = 0
        out[:, k * size:(k + 1) * size] = r.reshape(size, size)
    return out


if __name__ == '__main__':
    from PIL import Image
    r = relief()
    print('relief', r.min(), r.max(), np.percentile(r, [1, 50, 99]))
    Image.fromarray(np.round(np.clip(r / RELIEF * .5 + .62, 0, 1) * 255).astype(np.uint8)).save(sys.argv[1], quality=88, method=6)
