"""Your right hand round the handle of a lantern, in a shirt cuff and the sleeve of a wool coat.

The handle runs along X through the origin; you look along -Z. python hand.py out.bin [preview.npz]
"""
import sys
import numpy as np
from scipy.optimize import minimize
import skin
from cloth import drape, finer, rim, thick, tube
from human import Human, fbm, noise3, normals, quat, rot, bend, triangles
from pack import Mesh, join, openness, shade

SKIN, WOOL, LINEN, HORN, THREAD = 18, 19, 4, 20, 21
GRIP = np.array([.003, -.0205, .0105])  # the middle of the handle, from the middle knuckle
rad = np.radians


def frame(h):
    w, k3, k2, k5 = h.head('wrist.R'), h.head('finger3-1.R'), h.head('finger2-1.R'), h.head('finger5-1.R')
    z = w - k3
    z /= np.linalg.norm(z)
    x = k5 - k2
    x -= z * (x @ z)
    x /= np.linalg.norm(x)
    return np.stack([x, np.cross(z, x), z]), k3


def fist(h, flex, close, thumb, to, A, o):
    """Fingers bent by so many degrees, and a thumb whose last two joints get as near as they can to `to`."""
    p = {}
    for i in range(2, 6):
        for j in range(3):
            p[f'finger{i}-{j + 1}.R'] = rot(h.plane(f'finger{i}-{j + 1}.R'), -rad(flex[i - 2][j]))
        p[f'finger{i}-1.R'] = p[f'finger{i}-1.R'] @ rot(A[1], rad(close[i - 2]))
    chain = [f'finger1-{j}.R' for j in (1, 2, 3)]
    up = h.solve(p)[h.skel['bones'][chain[0]]['parent']]
    ends = [h.head(chain[2]), h.tail(chain[2])]

    def turn(q):
        return {chain[0]: rot([1, 0, 0], q[0]) @ rot([0, 1, 0], q[1]) @ rot([0, 0, 1], q[2]) @ np.eye(3), chain[1]: rot(h.plane(chain[1]), -q[3]), chain[2]: rot(h.plane(chain[2]), -q[4])}

    def reach(q):
        m, t = up.copy(), turn(q)
        for b in chain:
            step = np.eye(4)
            step[:3, :3] = t[b]
            step[:3, 3] = h.head(b) - t[b] @ h.head(b)
            m = m @ step
            if b == chain[1]:
                ip = m[:3, :3] @ ends[0] + m[:3, 3]
        tip = m[:3, :3] @ ends[1] + m[:3, 3]
        return np.array([(ip - o) @ A.T, (tip - o) @ A.T])

    def cost(q):
        return (((reach(q) - np.asarray(to)) * 1000) ** 2 * [[.5], [1]]).sum() + 25 * (q[:3] ** 2).sum() + 40 * ((q[3] - rad(thumb[0])) ** 2 + (q[4] - rad(thumb[1])) ** 2)
    best = min((minimize(cost, s, method='Nelder-Mead', options=dict(maxiter=4000, xatol=1e-4, fatol=1e-4)) for s in ([0, 0, 0, .3, .5], [.3, .3, 0, .3, .5], [0, .4, .4, .3, .5])), key=lambda r: r.fun)
    p.update(turn(best.x))
    return p, reach(best.x)


def hand():
    h = Human(male=1, age=.62, muscle=.2, weight=-.55)
    W, names = h.bind()
    A, o = frame(h)
    p, got = fist(h, [[60, 84, 42], [64, 88, 42], [68, 88, 42], [72, 84, 42]], [-9, -2, 4, 9], (26, 38), [[-.036, -.040, .018], [-.014, -.047, -.004]], A, o)
    print('thumb', np.round(got * 1000))
    # The forearm runs back, and down to the right.
    arm = (h.head('lowerarm01.R') - h.head('wrist.R')) @ A.T
    want = np.array([.20, -.30, 1.0])
    arm, want = arm / np.linalg.norm(arm), want / np.linalg.norm(want)
    ax = np.cross(want, arm)
    turn = A.T @ rot(ax, np.arcsin(np.linalg.norm(ax))) @ A
    p['wrist.R'] = turn
    bones = h.solve(p)
    root = bones['wrist.R']
    A2 = A @ root[:3, :3].T
    place = lambda v: (v - (root[:3, :3] @ o + root[:3, 3])) @ A2.T - GRIP
    mine = [i for i, b in enumerate(names) if b.endswith('.R') and b.startswith(('finger', 'metacarpal', 'wrist', 'lowerarm'))]
    w = np.asarray(W[:, mine].sum(1)).ravel()
    body = h.groups['body']
    faces = body[(w[h.faces[body]] > .5).all(1)]
    used, S, vi, uv, tri = skin.corners(h, faces, 2, True)
    know = skin.Hand()
    plain = S @ know.h.v[used]
    whole = np.stack([vi[tri[:, k]] for k in range(3)], 1)
    k = know(plain, normals(plain, whole))
    v = S @ place(bend(h.v, W, names, bones))[used]
    n = normals(v, whole)
    # Old hands: less on them, so the strings and veins stand up and the skin between has sunk.
    v = v + n * ((k['raised'] * 2.3 - 1.5 * k['back'] * (1 - np.clip(k['raised'], 0, 1)) * (1 - k['nail'])) * .001)[:, None]
    n = normals(v, whole)
    out = Mesh(v[vi], tri, SKIN, n[vi], skin.colour(k)[vi], uv=uv, r=np.stack([.9 + 0 * vi, k['nail'][vi], 0 * vi, 0 * vi], 1))
    wrist = place((bones['wrist.R'] @ np.r_[h.head('wrist.R'), 1])[None, :3])[0]
    return out, (v, whole), wrist, want


def around(axis):
    """Two directions across an axis: to the right, and up."""
    x = np.array([1., 0, 0]) - axis * axis[0]
    x /= np.linalg.norm(x)
    return x, np.cross(axis, x)


def button(at, up, along, size=.0085):
    """Horn, with a rim and four holes sewn through."""
    r = np.array([0, .16, .30, .42, .56, .70, .82, .93, 1.0, .97, .8]) * size
    y = np.array([.55, .55, .55, .58, .62, .72, .98, 1.0, .75, .2, 0]) * size * .34
    n = 36
    a = np.arange(n) / n * 2 * np.pi
    side = np.cross(up, along)
    rings = np.stack([at + up * q + np.outer(np.cos(a) * k, along) + np.outer(np.sin(a) * k, side) for k, q in zip(np.maximum(r, 1e-5), y)])
    v, f = tube(rings)
    f = f[:, ::-1]
    m = Mesh(v, triangles(f), HORN, c=(.035, .024, .019))
    streak = .6 + .7 * np.clip(fbm((v - at) @ np.stack([along, side * 3, up]).T * 260 + at * 900, 3), -.6, 1)
    m.c *= streak[:, None]
    parts = [m]
    for i in range(4):
        b = i * np.pi / 2 + np.pi / 4
        p = at + up * size * .2 + (along * np.cos(b) + side * np.sin(b)) * size * .24
        k = np.arange(8) / 8 * 2 * np.pi
        hv, hf = tube(np.stack([p + np.outer(np.cos(k) * q, along) + np.outer(np.sin(k) * q, side) for q in (size * .075, 1e-6)]))
        parts.append(Mesh(hv, triangles(hf), HORN, np.tile(up, (len(hv), 1)), (.002, .002, .002)))
    for s in (-1, 1):
        # Two loops of thread, crossed.
        d = (along * np.cos(np.pi / 4) + side * np.sin(np.pi / 4) * s) * size * .25
        parts.append(rope([at + up * size * .14 - d, at + up * size * .30 - d * .5, at + up * size * .33, at + up * size * .30 + d * .5, at + up * size * .14 + d], size * .07, 6, THREAD, (.05, .045, .043)))
    return join(*parts)


def rope(points, radius, sides, m, c, uvs=None):
    p = np.asarray(points, float)
    r = np.broadcast_to(radius, (len(p),))
    t = np.gradient(p, axis=0)
    t /= np.linalg.norm(t, axis=1, keepdims=True)
    n = np.cross(t[0], [0, 1, 0] if abs(t[0][1]) < .9 else [1, 0, 0])
    a = np.arange(sides) / sides * 2 * np.pi
    rings = []
    for i in range(len(p)):
        n = n - t[i] * (n @ t[i])
        n /= np.linalg.norm(n)
        rings.append(p[i] + r[i] * (np.outer(np.cos(a), n) + np.outer(np.sin(a), np.cross(t[i], n))))
    v, f = tube(np.stack(rings))
    along = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    return Mesh(v, triangles(f), m, c=c, uv=np.stack([np.tile(a * float(np.max(r)), len(p)), np.repeat(along, sides)], 1))


def sleeve(wrist, axis, hand):
    x, y = around(axis)
    n, rows = 64, 84
    a = np.arange(n) / n * 2 * np.pi
    ring = lambda t, rx, ry, dx=0, dy=0: wrist + axis * t + np.outer(np.cos(a) * rx + dx, x) + np.outer(np.sin(a) * ry + dy, y)
    ts = np.linspace(.012, .72, rows)
    wide = lambda t: np.interp(t, [0, .08, .3, .72], [.0465, .049, .062, .078])
    rest = np.stack([ring(t, wide(t), wide(t) * .96, 0, -.006) for t in ts])
    v, f = tube(rest)
    # Pushed up the arm, so that it gathers; the hem rests on the wrist.
    end = rest.copy()
    end[-3:] -= axis * .085
    top = np.sin(a) > .55
    end[:2] -= y * .010
    pin = np.zeros((rows, n))
    pin[-3:] = 1
    pin[0, top] = 1
    pin[1, top] = .6
    tt = np.linspace(-.05, .75, 40)
    rr = np.interp(tt, [-.05, 0, .05, .15, .22, .32, .75], [.030, .0275, .0305, .0395, .0445, .046, .052])
    wall, wf = tube(np.stack([ring(t, r, r * np.interp(t, [0, .15], [.8, .95])) for t, r in zip(tt, rr)]))
    got = drape(v, f, pin.ravel(), end.reshape(-1, 3), walls=wall[None], wf=wf, stiff=np.repeat(np.clip(1.25 - ts / .11, 0, 1), n), frames=95, move=55, mass=.45, tension=30, compression=30, shear=12, bend=1.6, bend_max=60, friction=20, quality=5, collide=2)
    return got.reshape(rows, n, 3), rest


def grid(rows, uv, m, c, closed=True):
    v, f = tube(np.asarray(rows))
    t = triangles(f)
    n = normals(v, t)
    return Mesh(v, t, m, n, c, uv=np.asarray(uv).reshape(-1, 2))


def cloth_parts(wrist, axis, hand, seed=2):
    g, rest = sleeve(wrist, axis, hand)
    rows, n = g.shape[:2]
    # Twice as fine, smoothly.
    from scipy.interpolate import CubicSpline
    k = np.arange(rows)
    # Finer near the hand, where it is seen; ends well behind the eye.
    at = np.concatenate([np.arange(0, 48, .4), np.arange(48, rows - 3, .8)])
    g = CubicSpline(k, g)(at)
    ang = np.arange(n + 1)
    g = CubicSpline(ang, np.concatenate([g, g[:, :1]], 1), axis=1, bc_type='periodic')(np.arange(0, n, .4))
    n2 = g.shape[1]
    _, f = tube(g)
    N = normals(g.reshape(-1, 3), triangles(f)).reshape(g.shape)
    u = np.arange(n2) / n2 * .30
    lay = at * (.708 / (rows - 1))
    fuzz = lambda p: .00025 * noise3(p.reshape(-1, 3) * 210, 4).reshape(p.shape[:-1])[..., None]
    wool = (.050, .044, .044)
    uv = lambda js, ex=0: np.stack([np.stack([u, np.full(n2, lay[int(j)] + ex)], 1) for j in js])
    back = 22  # rows in the turned-back cuff
    lip = -axis * .0016
    js = list(range(8, 0, -1)) + [0, 0, 0] + list(range(0, back + 1)) + [back, back]
    off = [-.0021] * 8 + [-.0021, .0004, .0030] + [.0032 + .0010 * np.sin(np.pi * j / back) for j in range(0, back + 1)] + [.0022, -.0012]
    push = [0] * 8 + [.6, 1.6, 1.0] + [0] * (back + 1) + [-.9, -.6]
    cuff = [g[j] + N[j] * o + lip * p for j, o, p in zip(js, off, push)]
    cuff = [r + N[j] * fuzz(r) for r, j in zip(cuff, js)]
    a = grid(cuff, uv(js) * [1, -1], WOOL, wool)
    b = grid([g[j] + N[j] * fuzz(g[j]) for j in range(back - 2, len(at))], uv(range(back - 2, len(at))), WOOL, wool)
    parts = [a, b]
    x, y = around(axis)
    for j in (5, 11, 17):
        i = int(round(n2 * .085))
        j0 = int(j)
        p = (g[j0, i] + g[min(j0 + (j % 1 > 0), len(g) - 1), i]) / 2
        up = N[j0, i]
        al = axis - up * (up @ axis)
        parts.append(button(p + up * .0040, up / np.linalg.norm(up), al / np.linalg.norm(al)))
    # The shirt: starched, a little open, following the wrist.
    hv = hand - wrist
    t, hx, hy = hv @ axis, hv @ x, hv @ y
    a_ = np.arange(72) / 72 * 2 * np.pi
    here = (t > -.012) & (t < .05)
    ha, hr = np.arctan2(hy[here], hx[here]), np.hypot(hx[here], hy[here])
    need = np.array([hr[np.abs(np.angle(np.exp(1j * (ha - q)))) < .16].max() for q in a_])
    need = np.real(np.fft.ifft(np.fft.fft(need) * (np.abs(np.fft.fftfreq(72, 1 / 72)) < 4)))
    need = np.maximum(need + .0022, .0295 + .0025 * np.sin(a_ - .6) - .003 * np.maximum(0, np.sin(a_)))
    shirt = []
    for q, o in [(.035, -.0008), (.012, -.0008), (.0, -.0008), (-.0055, -.0007), (-.0068, -.0002), (-.0070, .0004), (-.0062, .0009), (-.0045, .0011), (.0, .0011), (.012, .0011), (.024, .0012), (.036, .0010)]:
        r = need + o + .0004 * np.sin(a_ * 3 + q * 60)
        shirt.append(wrist + np.outer(q + .0035 * np.sin(a_ + .5) * np.exp(-(q / .02) ** 2), axis) + np.outer(np.cos(a_) * r, x) + np.outer(np.sin(a_) * r, y))
    parts.append(grid(shirt, np.stack([np.stack([a_ * .032, np.full(72, .003 * i)], 1) for i in range(len(shirt))]), LINEN, (.50, .465, .43)))
    return parts


def build():
    out, (v, whole), wrist, axis = hand()
    # The sleeve has slipped back a little from the wrist.
    parts = cloth_parts(wrist + axis * .022, axis, v)
    # Only what comes out of the sleeve.
    t = (out.v - wrist) @ axis
    out = out.take(out.f[(t[out.f] < .055).all(1)])
    every = join(out, *parts)
    handle = rope([[-.045, 0, 0], [0, 0, 0], [.045, 0, 0]], .0078, 12, 0, (.1, .1, .1))
    shade(every, handle, rays=128, reach=.09, lift=.0004)
    return every


if __name__ == '__main__':
    import time
    from pack import reduce, Pack
    s = time.time()
    m = build()
    print('made', len(m.f), round(time.time() - s, 1))
    if sys.argv[2:]:
        np.savez(sys.argv[2], v=m.v, f=np.hstack([m.f, m.f[:, 2:]]), c=m.c * m.a[:, None])
    fine, low = reduce(m, 60000, .001), reduce(m, 16000, .02)
    Pack().add('hand', [fine, low], fine=.00003).save(sys.argv[1])
