"""What swims under the bridges: a fish, and a humpback whale thirty-two metres long; and the whale's bones."""
import sys
import numpy as np
from cloth import tube
from human import fbm, noise3, normals, rot, triangles
from pack import Mesh, Pack, coarse, join, reduce, shade
from sculpt import Clay, both, cone, egg
from shapes import BONE, EYE, HIDE, SCALE, STONE, WET, ball, rod, spline
from skin import step

GRASS = 12
ivory = (.55, .50, .42)
unit = lambda a: a / np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-9)


def shell(v, m, c, uv=None):
    q, f = tube(v)
    f = triangles(f)
    n = normals(q, f)
    if (np.cross(q[f[:, 1]] - q[f[:, 0]], q[f[:, 2]] - q[f[:, 0]]) * q[f[:, 0]]).sum() < 0:
        f, n = f[:, ::-1], -n
    return Mesh(q, f, m, n, c, uv=uv)


def foil(line, wide, thick, turn, m, c, around=24, front=None):
    """A fin: a line out along it, how broad and thick it is there, and where its flat side faces."""
    n = len(line)
    a = np.linspace(0, 2 * np.pi, around + 1)[:-1]
    x = np.cos(a)
    y = np.sin(a) * (1 - .55 * np.clip(-x, 0, 1) ** 1.2) * np.where(x < -.9, .6, 1)
    lead = unit(np.asarray(front, float)) * np.ones((n, 3)) if np.ndim(front) == 1 else front
    up = np.asarray(turn, float) * np.ones((n, 3))
    rings = line[:, None] + lead[:, None] * (x[None, :, None] * wide[:, None, None] * .5) + up[:, None] * (y[None, :, None] * thick[:, None, None] * .5)
    return shell(rings, m, c)


# ---------------------------------------------------------------------------------------------- the fish

def fish(fine=True):
    N, A = (150, 72) if fine else (24, 12)
    z = np.linspace(0, 1, N) ** .85
    zz = 140 - 270 * z
    keys = [0, .02, .06, .14, .26, .40, .55, .72, .86, .95, 1]
    top = np.interp(z, keys, [0, 7, 14, 27, 45, 52, 45, 28, 15.5, 14, 17])
    low = np.interp(z, keys, [-3, -9, -15, -25, -37, -44, -40, -22, -12, -12, -15])
    wid = np.interp(z, keys, [.5, 5.5, 10, 16, 21.5, 23, 20, 11.5, 5, 2.6, .3])
    k = np.hanning(13 if fine else 3)
    pad = lambda a: np.convolve(np.pad(a, len(k) // 2, 'edge'), k / k.sum(), 'valid')
    top, low, wid = pad(top), pad(low), pad(wid)
    a = np.linspace(0, 2 * np.pi, A + 1)[:-1]
    c, s = np.cos(a), np.sin(a)
    mid, half = (top + low) / 2, (top - low) / 2
    Z = np.repeat(zz[:, None], A, 1)
    X = wid[:, None] * np.sign(c) * np.abs(c) ** .9
    Y = mid[:, None] + half[:, None] * np.sign(s) * np.abs(s) ** .95
    side = np.abs(c)[None]
    if fine:
        # The gill cover, its edge standing off; the cheek; the corner of the mouth; the hollow round the eye.
        g = 82 - 13 * np.sqrt(np.clip(1 - ((Y + 2) / 33) ** 2, 0, 1)) - Z
        X *= 1 + .085 * step(-26, -2, g) * step(3.5, 0, g) * side - .06 * step(0, 2, g) * step(9, 3, g) * side
        g2 = 101 - 8 * np.sqrt(np.clip(1 - ((Y + 5) / 24) ** 2, 0, 1)) - Z
        X *= 1 - .05 * np.exp(-(g2 / 1.4) ** 2) * side
        mouth = np.exp(-((Y + 5 - .30 * (138 - Z) * 0 + .35 * (140 - Z)) / 1.6) ** 2) * step(118, 126, Z)
        X *= 1 - .5 * mouth
        Z -= 1.8 * np.exp(-((Y + 3) / 1.6) ** 2) * step(134, 140, Z)
        e = np.hypot(Z - 112, Y - 7)
        X *= 1 - .16 * step(10.5, 8, e) + .05 * np.exp(-((e - 11) / 1.6) ** 2)
        X *= 1 - .03 * np.exp(-((Y - 6 - 9 * np.sin(np.clip((80 - Z) / 190, 0, 1) * np.pi)) / .9) ** 2) * step(78, 70, Z)
    v = np.stack([X, Y, Z], -1)
    q = v.reshape(-1, 3)
    dark = step(.05, .75, (q[:, 1] - np.repeat(mid, A)) / np.repeat(half, A))
    mott = fbm(q / 14, 3, 4)
    col = np.array([.17, .165, .155])[None] * (1 + .15 * mott)[:, None]
    col = col + (np.array([.045, .050, .052]) - col) * (np.clip(dark + .25 * mott, 0, 1) * .93)[:, None]
    head_ = step(62, 72, q[:, 2])
    col = col * (1 - .35 * head_)[:, None]
    uv = np.stack([-q[:, 2] / 1000 + .15, q[:, 1] / 1000 + .06], 1) * np.where(q[:, 2] > 66, 0, 1)[:, None]
    parts = [shell(v, SCALE, col, uv)]
    fin = np.array([.085, .020, .016])

    def web(a, b, rays, flare=.0, m=5):
        """Skin between spines: from the line a (on the back) to the line b (the edge)."""
        n = rays * 2 + 1 if fine else 5
        s = np.linspace(0, 1, n)
        t = np.linspace(0, 1, m if fine else 2)
        A_, B_ = spline(a, n), spline(b, n)
        p = A_[:, None] + (B_ - A_)[:, None] * t[None, :, None]
        ray = (np.arange(n) % 2 == 0) * 1.
        p = p + (p - A_[:, None]) * (ray - 1)[:, None, None] * .045 * t[None, :, None] ** 3
        w = np.cross(np.gradient(p, axis=0), np.gradient(p, axis=1))
        w = unit(w)
        p = p + w * ((ray * .45 - .1)[:, None, None] * (1 - .6 * t)[None, :, None])
        i = np.arange(n - 1)[:, None] * len(t) + np.arange(len(t) - 1)[None]
        f = np.stack([i, i + 1, i + len(t) + 1, i + len(t)], -1).reshape(-1, 4)
        f3 = triangles(f)
        q = p.reshape(-1, 3)
        return Mesh(q, f3, SCALE, normals(q, f3), fin * (.55 + .6 * np.repeat(ray, len(t)))[:, None] * (1 + .4 * fbm(q / 9, 2, 3))[:, None], uv=np.zeros((len(q), 2)))
    Y0 = lambda zz_, up: np.interp(-zz_, -zz, top if up else low) - (2.5 if up else -2.5)
    line = lambda zs, up: [[0, Y0(z_, up), z_] for z_ in zs]
    parts.append(web(line([38, 18, 0, -18], True), [[0, 78, 22], [0, 80, 6], [0, 62, -18], [0, 48, -34]], 11))
    parts.append(web(line([-42, -56, -72], False), [[0, -58, -56], [0, -44, -74], [0, -32, -90]], 9))
    for u in (1, -1):
        parts.append(web([[0, 1 * u, -121], [0, 9 * u, -120], [0, 14 * u, -114]], [[0, 5 * u, -152], [0, 30 * u, -172], [0, 56 * u, -190]], 9, m=7))
    for s_ in (1, -1):
        parts.append(web([[s_ * 19, -14, 62], [s_ * 19, -19, 60], [s_ * 18, -23, 57]], [[s_ * 34, -8, 26], [s_ * 37, -24, 20], [s_ * 30, -38, 32]], 9))
        parts.append(web([[s_ * 9, -39, 12], [s_ * 9, -39.5, 7], [s_ * 8, -40, 1]], [[s_ * 17, -62, -6], [s_ * 14, -63, -16], [s_ * 8, -52, -20]], 7))
        x = np.interp(-112, -zz, wid)
        parts.append(ball(7.6, (s_ * (x - 4.6), 7, 112), EYE, (.42, .28, .10), 24 if fine else 8))
    m = join(*parts)
    m.v = m.v * .001
    return m


# ---------------------------------------------------------------------------------------------- the whale

def side_of(z):
    """Where the whale's outline is at z: half its width, its back, its belly."""
    k = [-16.6, -15, -13, -10, -5, 0, 4, 7, 9.2, 11, 12.6, 14, 15, 15.6, 15.95]
    w = np.interp(z, k, [.10, .24, .42, .95, 1.98, 2.62, 2.86, 2.78, 2.52, 2.22, 1.80, 1.24, .74, .36, .05])
    t = np.interp(z, k, [.62, .88, 1.18, 1.62, 2.20, 2.62, 2.66, 2.40, 1.98, 1.42, .95, .56, .30, .10, -.10])
    b = np.interp(z, k, [.42, -.02, -.28, -.98, -2.05, -2.72, -2.98, -3.06, -2.95, -2.70, -2.28, -1.66, -1.08, -.66, -.28])
    return w, t, b


def whale_body(N=430, A=260):
    z = -16.6 + 32.55 * np.linspace(0, 1, N)
    w, t, b = side_of(z)
    k = np.hanning(31)
    pad = lambda a: np.convolve(np.pad(a, 15, 'edge'), k / k.sum(), 'valid')
    w, t, b = pad(w), pad(t), pad(b)
    w[-1], t[-1], b[-1] = .02, -.17, -.21
    # More corners below, where the throat is pleated.
    s = np.linspace(0, 1, A + 1)[:-1]
    a = np.pi / 2 + 2 * np.pi * (s - .055 * np.sin(4 * np.pi * s) * 0 - .09 * np.sin(2 * np.pi * s))
    c, y = np.cos(a), np.sin(a)
    Z = np.repeat(z[:, None], A, 1)
    # Head: broad and flat above, a deep pouch below.
    hd = step(8, 13, z)[:, None]
    e = 1 - .22 * hd
    lip = np.interp(z, [8.5, 9.6, 11.2, 13, 15, 15.95], [-1.25, -1.02, -.80, -.62, -.36, -.16])
    X = w[:, None] * np.sign(c) * np.abs(c) ** e
    mid = np.where(z > 8.5, (1 - step(8.5, 11, z)) * (t + b) / 2 + step(8.5, 11, z) * (lip * .9), (t + b) / 2)
    Y = np.where(y > 0, mid[:, None] + (t - mid)[:, None] * np.abs(y) ** (1 + .15 * hd), mid[:, None] - (mid - b)[:, None] * np.abs(y) ** e)
    P = np.stack([X, Y, Z], -1)
    n = unit(np.cross(np.gradient(P, axis=1), np.gradient(P, axis=0)))
    n *= np.sign((n[..., 0] * X + n[..., 1] * (Y - mid[:, None])).mean())
    d = np.zeros(X.shape)
    ax = np.abs(X)
    head_ = step(9.2, 10.2, z)[:, None]
    L = lip[:, None] + .30 * step(11.4, 9.4, Z) * -1 * 0
    # The lips: the lower one stands out round the upper.
    gap = Y - L
    d += head_ * (.13 * step(-.55, -.08, gap) * step(.02, -.04, gap) - .12 * step(-.02, .05, gap) * step(.7, .1, gap)) * step(15.95, 15.2, Z)
    # Pleats from the chin to the navel.
    under = step(-.10, -.34, y)[None] * step(-3.5, 0, Z) * step(15.7, 14.6, Z) * step(L - .30, L - .55, np.where(Z > 8.5, Y, -9))
    arc = np.arctan2(X, -(Y - (mid[:, None] + .4)))
    d -= .085 * under * np.clip(np.cos(arc * 46), 0, 1) ** 1.5
    d += .03 * under
    # A ridge down the snout, the mound the blowholes are on, and the knobs.
    d += .10 * np.exp(-(X / .20) ** 2) * step(10.4, 11.5, Z) * step(15.6, 14.6, Z) * (Y > L)
    d += .26 * np.exp(-(X / .50) ** 2 - ((Z - 9.75) / .55) ** 2) * (Y > 0)
    for s_ in (1, -1):
        d -= .20 * np.exp(-((X - s_ * (.12 + .10 * (10.1 - Z))) / .055) ** 2) * step(9.35, 9.55, Z) * step(10.2, 10.0, Z) * (Y > 0)
    rng = np.random.default_rng(3)
    knobs = [(0, zz, 1) for zz in np.arange(11.2, 15.4, .62)]
    for s_ in (1, -1):
        knobs += [(s_ * (.42 + .10 * j) * (1.5 - .07 * i), 14.9 - .62 * i + .2 * j, 1) for j in range(2) for i in range(7)]
        knobs += [(s_, 15.1 - .55 * i, 0) for i in range(9)]
    for x0, z0, over in knobs:
        r = .085 + .045 * rng.random()
        if over:
            q = np.hypot(X - x0 - .05 * rng.normal(), Z - z0) / r
            d += (.075 + .03 * rng.random()) * np.exp(-q ** 2) * (Y > L)
        else:
            q = np.hypot(Y - np.interp(z0, z, lip) + .36, Z - z0) / r * (np.sign(X) == x0) + 9 * (np.sign(X) != x0)
            d += (.075 + .03 * rng.random()) * np.exp(-q ** 2)
    # Round the eye.
    for s_ in (1, -1):
        q = np.hypot((Z - 10.55) / 1.25, Y + .62)
        d += (.13 * np.exp(-((q - .20) / .09) ** 2) - .10 * np.exp(-(q / .15) ** 2) - .03 * np.exp(-((q - .36) / .04) ** 2)) * (np.sign(X) == s_)
    # The fin on the back, and the knuckles down to the tail.
    fz = np.clip((Z + 4.3) / -2.6, 0, 1)
    d += (.95 * np.sin(np.pi * np.clip(fz, 0, 1) ** 1.9) ** 1.1 * np.exp(-(X / .15) ** 2) + .40 * np.exp(-((Z + 5.2) / 1.5) ** 2 - (X / .55) ** 2)) * (Y > mid[:, None])
    d += .13 * np.clip(np.cos((Z + 8) * 5.6), 0, 1) ** 2 * step(-7.4, -8.6, Z) * step(-14.6, -13.4, Z) * np.exp(-(X / .16) ** 2) * (Y > mid[:, None])
    q = P.reshape(-1, 3)
    d += (.045 * fbm(q / 1.6, 3, 7) + .012 * fbm(q / .33, 2, 9)).reshape(d.shape) * step(16, 15, np.abs(Z))
    P = P + n * d[..., None]
    q = P.reshape(-1, 3)
    # Slate above, chalk below, scratched and blotched.
    blot = fbm(q / 1.1, 4, 5)
    belly = step(-.1, -.75, (q[:, 1] - np.repeat(mid, A)) / np.repeat(t - b, A) * 2 + .5 * blot)
    c = np.array([.052, .055, .062])[None] * (1 + .5 * fbm(q / .5, 3, 6))[:, None]
    c = c + (np.array([.27, .27, .26]) - c) * (belly * .8)[:, None]
    groove = (under * np.clip(np.cos(arc * 46), 0, 1) ** 1.5).reshape(-1)
    c = c * (1 - .6 * groove)[:, None]
    return shell(P, HIDE, c)


def barnacle(rng, r):
    a = np.linspace(0, 2 * np.pi, 8)[:-1]
    rough = 1 + .16 * rng.random(7)
    rings = [np.stack([np.cos(a) * r * k * rough, np.full(7, h * r), np.sin(a) * r * k * rough], 1) for k, h in ((1.05, -.1), (.72, .62), (.48, .74), (.05, .20))]
    v, f = tube(np.stack(rings))
    f = triangles(f)
    n = normals(v, f)
    if (n * v).sum() < 0:
        f, n = f[:, ::-1], -n
    return Mesh(v, f, STONE, n, np.array([.42, .40, .36]) * (.7 + .5 * rng.random()))


def turned(way):
    """Turns up into the way given."""
    way = unit(np.asarray(way, float))
    x = unit(np.cross(way, [.3, .1, 1.]))
    return np.stack([x, way, np.cross(x, way)], 1)


def whale():
    rng = np.random.default_rng(6)
    body = whale_body()
    parts = [body]
    limbs = []
    for s in (1, -1):
        S = np.array([s, 1, 1])
        # Flukes: swept, notched in the middle, ragged behind.
        u = np.linspace(0, 1, 60)
        x = -.15 + 4.55 * u
        front = -14.3 - 2.15 * u ** 1.55 - .5 * step(.93, 1, u) * u
        back = -16.55 - .45 * np.sin(np.pi * u ** .8) * 1.0 - .55 * step(.7, 1, u) + .35 * step(.10, 0, u) + .055 * np.sin(u * 46) * step(0, .2, u) + .035 * np.sin(u * 87 + 1)
        chord = np.maximum(front - back, .02) * (1 - step(.93, 1, u) * .6)
        line = np.stack([x, .52 + .16 * u ** 2, (front + back) / 2], 1) * S
        limbs.append(foil(line, chord, .34 * (1 - u) ** 1.0 + .035, [0, 1, 0], HIDE, (.05, .052, .058), 26, [0, 0, 1]))
        # Flippers: a third as long as the whale, knobbed in front.
        u = np.linspace(0, 1, 90)
        line = np.stack([1.55 + 4.95 * u, -1.05 - 1.95 * u - .25 * u * u, 7.35 - 3.5 * u ** 1.3], 1)
        chord = 1.62 * np.sin(.72 + u * 2.28) * (1 - .30 * u) + .05
        knob = .16 * sum(np.exp(-((u - k) / .016) ** 2) for k in (.14, .24, .33, .42, .51, .60, .69, .78, .86, .93))
        lead = unit(np.stack([.55 * u, .05 + 0 * u, np.ones(90)], 1))
        line = (line + lead * (knob * .5 + .03 * np.sin(u * 53))[:, None]) * S
        t = np.gradient(line, axis=0)
        up = unit(np.cross(t, lead * S)) * s * -1
        limbs.append(foil(line, chord + knob, .50 * (1 - u) ** .7 * (.55 + .45 * step(.3, 0, u)) + .05, up, HIDE, (.05, .052, .058), 26, lead * S))
    for m in limbs:
        q = m.v
        blot = fbm(q / .9, 4, 8)
        white = step(-.05, .28, blot + .35 * (m.n[:, 1] < 0))
        m.c = np.array([.052, .055, .062]) * (1 + .5 * fbm(q / .4, 3, 6))[:, None]
        m.c = m.c + (np.array([.30, .30, .29]) - m.c) * (white * .75)[:, None]
    parts += limbs
    skin = join(*parts)
    # Barnacles: on the chin, the knobs, the front of the flippers and the ends of the tail.
    shells = []
    v, n = skin.v, skin.n
    seeds = np.concatenate([rng.choice(np.where((v[:, 2] > 14.2) & (v[:, 1] < -.5))[0], 5), rng.choice(np.where((np.abs(v[:, 0]) > 3.5) & (v[:, 2] > 0) & (n[:, 2] > .5))[0], 9),
                            rng.choice(np.where((np.abs(v[:, 0]) > 3.2) & (v[:, 2] < -14))[0], 6), rng.choice(np.where((v[:, 2] > 11) & (n[:, 1] > .3))[0], 5)])
    for k in seeds:
        near = np.where(np.linalg.norm(v - v[k], axis=1) < .42)[0]
        for i in rng.choice(near, min(13, len(near)), replace=False):
            shells.append(barnacle(rng, .035 + .05 * rng.random() ** 2).move(turned(n[i]), v[i]))
    eyes = []
    for s in (1, -1):
        eyes.append(ball(.165, (s * (np.interp(10.55, *zip(*[(z, side_of(z)[0]) for z in (10, 10.55, 11)])) - .175), -.62, 10.55), EYE, (.055, .040, .030), 28))
    return skin, join(*shells), join(*eyes)


def turf(skin, count, rng, tall=.46, k=3):
    """Grass, like everything here that keeps still for long enough."""
    a, b, c = [skin.v[skin.f[:, i]] for i in range(3)]
    n = np.cross(b - a, c - a)
    area = np.linalg.norm(n, axis=1)
    n = n / np.maximum(area, 1e-12)[:, None]
    m = (a + b + c) / 3
    w = area * np.clip(n[:, 1] - .30, 0, 1) * (np.abs(m[:, 0]) < 2.8) * step(-14, -12, m[:, 2]) * step(13.2, 11.8, m[:, 2]) * (m[:, 1] > .2) * np.clip(.35 + 1.6 * fbm(m / 1.3, 3, 2), .02, 1)
    i = rng.choice(len(w), count, p=w / w.sum())
    u, v = rng.random((2, count))
    over = u + v > 1
    u[over], v[over] = 1 - u[over], 1 - v[over]
    p = a[i] + (b - a)[i] * u[:, None] + (c - a)[i] * v[:, None]
    L = tall * (.45 + .8 * rng.random(count))
    lean = np.stack([rng.normal(size=count) * .28, np.zeros(count), -.55 - .4 * rng.random(count)], 1)
    side = unit(np.stack([rng.normal(size=count), np.zeros(count), rng.normal(size=count)], 1)) * (.012 + .012 * rng.random(count))[:, None] * (1 if k > 2 else 1.7)
    t = np.linspace(0, 1, k)
    q = p[:, None] - [0, .03, 0] + (np.array([0, 1., 0]) * t[None, :, None] + lean[:, None] * t[None, :, None] ** 2) * L[:, None, None]
    e = side[:, None] * (1 - t)[None, :, None]
    va = np.stack([q - e, q + e], 2)
    va[:, -1, 1] = va[:, -1, 0]
    o = np.arange(count)[:, None] * 2 * k + np.arange(k - 1)[None] * 2
    f = np.concatenate([np.stack([o, o + 1, o + 2], -1).reshape(-1, 3), np.stack([o + 1, o + 3, o + 2], -1).reshape(-1, 3)[np.tile(np.arange(k - 1) < k - 2, count)]])
    va = va.reshape(-1, 3)
    up = unit(np.repeat(n[i] + [0, .8, 0], 2 * k, 0) + rng.normal(size=(len(va), 3)) * .15)
    tone = np.repeat(np.exp(rng.normal(size=count) * .35), 2 * k)[:, None] * (.35 + .9 * np.tile(np.repeat(t, 2), count))[:, None]
    m = Mesh(va, f, GRASS, up, np.array([.070, .066, .060]) * tone)
    m.a = .35 + .65 * np.tile(np.repeat(t, 2), count)
    return m


# ---------------------------------------------------------------------------------------------- its bones

def bone(clay, lo, hi, step_, count=None):
    v, f = clay.skin(np.array(lo), np.array(hi), step_, 2)
    f = triangles(f)
    m = Mesh(v, f, BONE, normals(v, f), ivory)
    return reduce(m, count, .02) if count else m


def drum(r, h, waist=.86):
    """The body of a vertebra: broad at both ends."""
    def f(p):
        k = r * (waist + (1 - waist) * np.clip(np.abs(p[..., 2]) / h, 0, 1) ** 2.2)
        a = np.hypot(p[..., 0], p[..., 1] * 1.08) - k
        b = np.abs(p[..., 2]) - h + .10 * np.exp(-(np.hypot(p[..., 0], p[..., 1]) / (.6 * r)) ** 2) * 0
        return np.maximum(a, b) * .9
    return f


def plate(a, b, wa, wb, thin, face):
    """A flat process from a to b, wa and wb wide."""
    a, b, face = np.asarray(a, float), np.asarray(b, float), unit(np.asarray(face, float))
    d = b - a
    L = np.linalg.norm(d)
    d = d / L
    w = np.cross(face, d)

    def f(p):
        q = p - a
        t = q @ d
        s = np.clip(t / L, 0, 1)
        x = np.abs(q @ w) - (wa + (wb - wa) * s)
        y = np.abs(q @ face) - thin * (1 + .5 * np.exp(-((s - 1) / .12) ** 2))
        e = np.maximum(-t, t - L)
        o = np.stack([x, y, e], -1)
        return np.linalg.norm(np.maximum(o, 0), axis=-1) + np.minimum(o.max(-1), 0) - .03
    return f


def vertebra(kind):
    c = Clay().add(drum(1, .62 if kind != 'neck' else .20), .1)
    if kind == 'neck':
        c.add(both(lambda s: egg((s * 1.15, -.1, 0), (.55, .34, .14))), .15)
        c.add(cone((0, 1.0, 0), (0, 1.75, -.12), .22, .10), .2).cut(cone((0, 1.18, -1), (0, 1.18, 1), .30, .30), .1)
        return bone(c, (-2, -1.4, -.6), (2, 2.1, .6), .09, 420)
    c.add(both(lambda s: cone((s * .50, .75, .05), (s * .32, 1.55, -.05), .19, .17)), .15)
    if kind == 'chest':
        c.add(plate((0, 1.35, .02), (0, 3.05, -.62), .36, .27, .07, (1, 0, 0)), .16)
        c.add(both(lambda s: plate((s * .55, .75, .05), (s * 2.15, 1.05, -.05), .30, .27, .10, (0, 1, .1))), .2)
        c.add(both(lambda s: egg((s * 2.2, 1.0, -.05), (.20, .20, .27))), .12)
    elif kind == 'loin':
        c.add(plate((0, 1.35, .05), (0, 3.35, -.40), .42, .36, .07, (1, 0, 0)), .16)
        c.add(both(lambda s: plate((s * .7, -.10, 0), (s * 2.75, -.35, .12), .36, .30, .08, (0, 1, 0))), .2)
    else:
        c.add(plate((0, 1.25, 0), (0, 2.15, -.45), .30, .18, .08, (1, 0, 0)), .16)
        c.add(both(lambda s: plate((s * .7, 0, 0), (s * 1.42, -.05, 0), .30, .18, .10, (0, 1, 0))), .2)
    c.add(both(lambda s: cone((s * .30, 1.42, .35), (s * .40, 1.70, .85), .12, .10)), .1)
    c.cut(cone((0, 1.12, -2), (0, 1.12, 2), .25, .25), .08)
    return bone(c, (-3.1, -1.4, -1.6), (3.1, 3.8, 1.3), .125, 900)


def ribs(z, y, big, s, k):
    t = np.linspace(0, 1, 26)
    a = -.42 + 2.95 * t
    x = .28 + 2.42 * big * np.sin(np.clip((a + .42) * .86, 0, 9)) ** .72
    p = np.stack([s * x, y + .28 - .10 * k * 0 - (1 - np.cos((a + .42) * .88)) * 2.02 * big, z - 1.55 * t ** 1.7], 1)
    ax = np.gradient(p, axis=0)
    r = .072 + .045 * np.sin(np.pi * np.clip(t * 1.05, 0, 1)) + .05 * np.exp(-((t - .10) / .05) ** 2) + .035 * step(.72, .95, t)
    m = rod(p, lambda q: np.interp(q, t, r) * (1 - .55 * step(.975, 1, q)), 9, BONE, ivory, flat=1.35)
    return m


def skull():
    c = Clay()
    c.add(egg((0, .80, 9.75), (1.05, .60, .80)), .2)
    c.add(plate((0, 1.18, 9.10), (0, 1.12, 10.7), 1.05, .42, .20, (0, 1, .35)), .3)                        # the shield at the back
    c.add(both(lambda s: egg((s * 1.32, .42, 9.35), (.42, .62, .50), rot([0, 0, 1], s * .35))), .25)       # where the jaw hangs
    c.add(both(lambda s: egg((s * 1.40, -.05, 9.40), (.30, .30, .34))), .15)
    c.add(both(lambda s: plate((s * .62, .98, 10.45), (s * 1.92, .62, 10.55), .46, .36, .085, (s * .25, 1, 0))), .2)  # over the eyes
    c.add(both(lambda s: egg((s * 1.90, .56, 10.55), (.16, .16, .42))), .12)
    c.add(both(lambda s: cone((s * 1.55, .28, 9.75), (s * 1.75, .34, 10.45), .11, .10)), .1)               # the cheekbone
    axis = lambda z: np.interp(z, [10.2, 11.2, 12.5, 14, 15.2, 15.8], [.86, .74, .50, .16, -.12, -.27])
    wide = lambda z: np.interp(z, [10.2, 10.9, 11.6, 12.8, 14.2, 15.3, 15.8], [.80, 1.02, .92, .66, .40, .20, .06])

    def beak(p):
        z = np.clip(p[..., 2], 10.2, 15.8)
        w, y0 = wide(z), axis(z)
        x = np.abs(p[..., 0])
        y = p[..., 1] - y0 + .20 * (x / np.maximum(w, .05)) ** 2 * np.clip(w * 1.4, 0, 1)
        th = .11 + .16 * np.clip(1 - x / np.maximum(w, .05), 0, 1) * np.clip(w, .25, 1)
        q = np.stack([x - w, np.abs(y) - th, np.abs(p[..., 2] - 13) - 2.8], -1)
        return (np.linalg.norm(np.maximum(q, 0), axis=-1) + np.minimum(q.max(-1), 0)) * .75 - .02
    c.add(beak, .2)
    for z0, z1 in zip((11.0, 12.0, 13.2, 14.4), (12.0, 13.2, 14.4, 15.5)):
        c.add(both(lambda s, a=z0, b=z1: cone((s * (.20 * (16.6 - a) / 5.6), axis(a) + .20, a), (s * (.20 * (16.6 - b) / 5.6), axis(b) + .15, b), .10, .085)), .06)
    c.add(cone((0, .35, 10.6), (0, -.05, 14.4), .16, .06), .2)                                             # the keel beneath
    c.cut(egg((0, .98, 11.15), (.21, .34, .62)), .08)                                                      # the nose
    for z0, z1 in zip((11.6, 12.8, 14.0), (12.8, 14.0, 15.4)):
        c.cut(cone((0, axis(z0) + .26, z0), (0, axis(z1) + .20, z1), .075, .055), .05)
    c.cut(both(lambda s: egg((s * 1.42, .16, 10.50), (.62, .34, .40))), .12)                               # the eyes
    c.cut(both(lambda s: egg((s * .98, .86, 9.92), (.24, .50, .24))), .12)
    c.cut(egg((0, .62, 8.98), (.23, .20, .30)), .06)                                                       # where the spine came in
    c.add(both(lambda s: egg((s * .32, .45, 9.02), (.17, .22, .17))), .06)
    return bone(c, (-2.4, -.6, 8.7), (2.4, 1.7, 16.1), .055, 9000)


def bones():
    parts = [skull()]
    kinds = {k: vertebra(k) for k in ('neck', 'chest', 'loin', 'tail')}
    spine = lambda z: .75 + .55 * np.exp(-((z - 1) / 8) ** 2) - .012 * np.maximum(0, -z - 8)
    slope = lambda z: (spine(z + .05) - spine(z - .05)) / .1
    rng = np.random.default_rng(2)

    def put(kind, z, r, tall=1.0, wide=1.0, long=1.0):
        m = kinds[kind]
        q = m.v.copy()
        up = q[:, 1] > 1.0
        q[:, 1] = np.where(up, 1 + (q[:, 1] - 1) * tall, q[:, 1])
        q[:, 0] = np.where(np.abs(q[:, 0]) > 1, np.sign(q[:, 0]) * (1 + (np.abs(q[:, 0]) - 1) * wide), q[:, 0])
        q[:, 2] *= long
        R = rot([1, 0, 0], -np.arctan(slope(z)) + rng.normal() * .012) @ rot([0, 0, 1], rng.normal() * .015)
        parts.append(Mesh((q * r) @ R.T + [rng.normal() * .008, spine(z), z], m.f, BONE, m.n @ R.T, ivory))
    for i in range(7):
        put('neck', 8.86 - i * .125, .37 + .004 * i)
    at = []
    z = 7.80
    for i in range(14):
        r = .335 + .004 * i
        put('chest', z, r, .75 + .035 * i, 1.0, .92)
        at.append((z, spine(z)))
        z -= .60 + .010 * i
    for i in range(12):
        r = .385 - .002 * i
        put('loin', z, r, 1.05 - .02 * i, 1.0 - .03 * i, 1.0)
        z -= .70
    n = 21
    while z > -16.5 and n:
        t = np.clip((-z - 8.6) / 8, 0, 1)
        r = .36 * (1 - t) ** .85 + .055
        put('tail', z, r, 1.15 * (1 - t) ** .8 + .05, 1 - .8 * t, 1.05)
        if t < .75:   # chevrons
            for s in (1, -1):
                parts.append(rod([[s * r * .45, spine(z) - r * .95, z - r * .75], [s * r * .30, spine(z) - r * 1.6, z - r * .85], [0, spine(z) - r * 2.5, z - r * 1.0]], lambda q: r * (.13 + .10 * q), 6, BONE, ivory, n=6))
        z -= r * 1.62
        n -= 1
    for k, (z, y) in enumerate(at):
        big = np.sin(np.pi * (.17 + .72 * (k / 13))) ** .62
        for s in (1, -1):
            parts.append(ribs(z, y, big, s, k))
    for s in (1, -1):
        S = np.array([s, 1, 1])
        jaw = spline([[1.42, -.36, 9.35], [1.72, -.50, 9.9], [2.08, -.86, 11.6], [1.80, -1.05, 13.4], [1.06, -.86, 15.0], [.20, -.55, 15.95]], 60)
        parts.append(rod(jaw * S, lambda t: (.235 - .10 * t) * (1 + .45 * np.exp(-(t / .05) ** 2) + .28 * np.exp(-((t - .17) / .035) ** 2)) * (1 - .4 * step(.97, 1, t)), 14, BONE, ivory, flat=.72))
        # The blade of the shoulder, then an arm folded into a fin. It had fingers.
        c = Clay()

        def blade(p):
            q = p - np.array([1.92, .15, 7.35])
            h, w = q[..., 1], q[..., 2] + .15 * q[..., 1]
            fan = np.hypot(w / 1.02, np.maximum(h + .78, 0) / 1.38) - 1.0
            fan = np.maximum(fan, np.abs(w) - (.16 + .92 * np.clip((h + .78) / 1.2, 0, 1)))
            fan = np.maximum(fan, -h - .78)
            t = np.abs(q[..., 0] + .30 * h ** 2 * np.sign(h) * .6 + .16 * h) - (.045 + .06 * np.exp(-((h + .75) / .22) ** 2) + .035 * np.exp(-((w - .25 * h) / .07) ** 2))
            return np.maximum(fan * .6, t * .8) - .02
        c.add(blade, .1)
        c.add(egg((2.02, -.66, 7.35), (.17, .14, .24)), .12).add(cone((1.98, -.45, 7.6), (2.05, -.42, 8.25), .10, .13), .08)
        m = bone(c, (1.4, -1.0, 6.0), (2.5, 1.2, 8.7), .045, 1600)
        parts.append(m if s > 0 else Mesh(m.v * S, m.f[:, ::-1], BONE, m.n * S, ivory))
        out = lambda u, v: np.array([s * (2.02 + 4.4 * u), -.82 - 1.75 * u - .25 * u * u, 7.35 - 3.4 * u ** 1.3 - v])
        knuckle = lambda r, n=.42: (lambda t: r * (1 - n * np.sin(np.pi * t)) * (1 - .35 * np.exp(-(min(t, 1 - t) / .05) ** 2)))
        parts.append(rod([out(-.005, .02), out(.09, .10), out(.17, .16)], knuckle(.235, .35), 12, BONE, ivory, n=14))
        for v0, v1, r in ((.02, .00, .150), (.38, .42, .120)):
            parts.append(rod([out(.19, v0), out(.32, (v0 + v1) / 2 + .02 * (v0 > .2)), out(.455, v1)], knuckle(r, .40), 10, BONE, ivory, n=14))
        for j in range(5):
            parts.append(ball(.085, out(.485 + .012 * (j % 2), -.08 + .145 * j), BONE, ivory, 10, .8))
        for g in range(4):
            long = (.80, 1.0, .93, .74)[g]
            n = (6, 8, 7, 4)[g]
            for j in range(n):
                u0, u1 = .52 + (long - .52) * j / n, .52 + (long - .52) * (j + .84) / n
                v = lambda u: -.10 + g * .20 * (1 + u * .55) * (1 - .35 * u * u)
                parts.append(rod([out(u0, v(u0)), out((u0 + u1) / 2, v((u0 + u1) / 2)), out(u1, v(u1))], knuckle(.075 * (1 - .085 * j), .38), 8, BONE, ivory, n=8))
        parts.append(rod(np.array([[.05, -1.02, 9.9], [.55, -.95, 9.7], [.98, -.70, 9.35]]) * S, lambda t: .11 * (1 - .35 * t), 8, BONE, ivory, n=10))
        parts.append(rod(np.array([[.42, -.85, -6.0], [.50, -.95, -6.45], [.40, -.80, -6.9]]) * S, knuckle(.07, .3), 7, BONE, ivory, n=8))
    c = Clay().add(egg((0, -2.35, 6.7), (.38, .10, .42)), .1).add(cone((0, -2.35, 6.5), (0, -2.42, 5.7), .17, .08), .15).cut(egg((0, -2.35, 7.15), (.13, .3, .2)), .1)
    parts.append(bone(c, (-.6, -2.7, 5.4), (.6, -2.1, 7.4), .05, 500))
    m = join(*parts)
    shade(m, rays=48, reach=1.6, lift=.01)
    return m


if __name__ == '__main__':
    out, todo = sys.argv[1], sys.argv[2:] or ['fish', 'whale', 'bones']
    save = lambda name, m, k=1: np.savez(f'{out}/{name}.npz', v=m.v, f=np.hstack([m.f, m.f[:, 2:]]), c=np.clip(m.c * k, 0, 1) * (.25 + .75 * m.a[:, None]))
    if 'fish' in todo:
        a, b = fish(), fish(False)
        for m in (a, b):
            shade(m, rays=48, reach=.05, lift=.0006)
        print('fish', len(a.f), len(b.f))
        save('fish', a)
        Pack().add('fish', [reduce(a, 9000, .002), reduce(b, 700, .05), coarse(b, 160)], fine=.00005).save(f'{out}/fish.bin')
    if 'whale' in todo:
        rng = np.random.default_rng(9)
        skin, shells, eyes = whale()
        solid = join(skin, shells, eyes)
        shade(solid, rays=48, reach=1.4, lift=.01)
        print('whale', len(solid.f))
        n = len(skin.v)
        body = solid.take(solid.f[:len(skin.f)])
        rest = solid.take(solid.f[len(skin.f):])
        save('whale', join(solid, turf(skin, 9000, rng, k=4)), 2)
        Pack().add('whale', [join(reduce(body, 34000, .002), rest, turf(skin, 7000, rng, k=3)), join(reduce(body, 9000, .004), eyes, turf(skin, 3600, rng, k=2)), join(reduce(body, 2400, .05), turf(skin, 1200, rng, k=2))], fine=.0006).save(f'{out}/whale.bin')
    if 'bones' in todo:
        m = bones()
        print('bones', len(m.f))
        save('bones', m)
        Pack().add('bones', [reduce(m, 40000, .0006), reduce(m, 16000, .0018), reduce(m, 7000, .004)], fine=.0006).save(f'{out}/bones.bin')
