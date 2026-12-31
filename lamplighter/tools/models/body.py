"""Bodies in the coats they wear: tailored round each one with its arms out, then posed while the cloth falls."""
import numpy as np
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation
import hand as hands
import skin
from cloth import drape, finer, rim, tube
from human import Human, bend, compact, fbm, noise3, normals, rot, subdivide, triangles
from pack import Mesh, join, smooth
from shapes import *

unit = lambda a: np.asarray(a, float) / np.linalg.norm(a)
HEM = .39


# ---------------------------------------------------------------- posing
class Pose:
    """Turns bones to face ways given in the world, whatever their parents do."""

    def __init__(self, h):
        self.h, self.p = h, {}

    def world(self, bone):
        r = np.eye(3)
        while bone:
            if bone in self.p:
                r = self.p[bone] @ r
            bone = self.h.skel['bones'][bone]['parent']
        return r

    def set(self, bone, r):
        up = self.h.skel['bones'][bone]['parent']
        self.p[bone] = (self.world(up) if up else np.eye(3)).T @ r
        return self

    def aim(self, bone, to_bone, way, twist=0.0):
        """Turns a bone so that the line from its joint to another's points along `way`, by the shortest turn."""
        h, up = self.h, self.h.skel['bones'][bone]['parent']
        R = self.world(up)
        a, b = R @ unit(h.head(to_bone) - h.head(bone)), unit(way)
        ax = np.cross(a, b)
        s, c = np.linalg.norm(ax), a @ b
        turn = np.eye(3) if s < 1e-9 else rot(ax, np.arctan2(s, c))
        return self.set(bone, rot(b, twist) @ turn @ R)

    def at(self, bone):
        return (self.h.solve(self.p)[bone] @ np.r_[self.h.head(bone), 1])[:3]

    def part(self, t):
        """The same, only t of the way there."""
        out = Pose(self.h)
        out.p = {k: Rotation.from_rotvec(Rotation.from_matrix(m).as_rotvec() * t).as_matrix() for k, m in self.p.items()}
        return out


def palm(h, side):
    """A hand's own directions as it rests: towards the little finger, out of its back, towards the wrist."""
    w, k3, k2, k5 = (h.head(f'{b}.{side}') for b in ('wrist', 'finger3-1', 'finger2-1', 'finger5-1'))
    z = unit(w - k3)
    x = k5 - k2
    x = unit(x - z * (x @ z))
    return np.stack([x, np.cross(z, x) * (1 if side == 'R' else -1), z])


def lay_hand(p, side, fingers, back):
    """Points a hand's fingers one way and its back another, the forearm taking half of the turn."""
    z = -unit(fingers)
    y = np.asarray(back, float)
    y = unit(y - z * (y @ z))
    x = np.cross(y, z) * (1 if side == 'R' else -1)
    R = np.stack([x, y, z]).T @ palm(p.h, side)
    half = Rotation.from_matrix(R @ p.world(f'lowerarm01.{side}').T).as_rotvec()
    axis = unit(p.at(f'wrist.{side}') - p.at(f'lowerarm01.{side}'))
    p.set(f'lowerarm02.{side}', rot(axis, (half @ axis) * .55) @ p.world(f'lowerarm01.{side}'))
    p.set(f'wrist.{side}', R)


def loose_hand(p, side, curl=(16, 24, 14)):
    h = p.h
    A = palm(h, side)
    for i, c in zip(range(2, 6), (-7, -1, 5, 10)):
        p.p[f'finger{i}-1.{side}'] = rot(A[1], np.radians(c) * (1 if side == 'R' else -1))
    for i in range(2, 6):
        for j in range(3):
            b = f'finger{i}-{j + 1}.{side}'
            p.p[b] = p.p.get(b, np.eye(3)) @ rot(h.plane(b), -np.radians(curl[j] * (.7 + .16 * i)))
    b = f'finger1-2.{side}'
    p.p[b] = rot(h.plane(b), -np.radians(16))


def standing(h, seed=0):
    r = np.random.default_rng(seed)
    p = Pose(h)
    for s, sg in (('R', -1), ('L', 1)):
        p.aim(f'clavicle.{s}', f'shoulder01.{s}', h.head(f'shoulder01.{s}') - h.head(f'clavicle.{s}') + [0, -.012, .003])
        p.aim(f'upperarm01.{s}', f'lowerarm01.{s}', [sg * (.17 + .04 * r.random()), -1, .02 - .08 * r.random()])
        p.aim(f'lowerarm01.{s}', f'wrist.{s}', [sg * .05, -1, .20 + .12 * r.random()])
        lay_hand(p, s, [sg * .0, -1, .10], [sg, .05, .45])
        loose_hand(p, s, (14 + 8 * r.random(), 22 + 10 * r.random(), 13))
        p.aim(f'upperleg01.{s}', f'lowerleg01.{s}', [sg * .035, -1, .01])
        p.aim(f'lowerleg01.{s}', f'foot.{s}', [sg * .02, -1, -.035])
        p.set(f'foot.{s}', rot([0, 1, 0], sg * .12))
    return p


def carrying(h, at=(-.20, 1.27, .56)):
    """The right hand held out in front, palm down, round a handle that runs from side to side."""
    p = standing(h, 5)
    A, o = hands.frame(h)
    fist, _ = hands.fist(h, [[60, 84, 42], [64, 88, 42], [68, 88, 42], [72, 84, 42]], [-9, -2, 4, 9], (26, 38), [[-.036, -.040, .018], [-.014, -.047, -.004]], A, o)
    for k in [k for k in p.p if k.startswith('finger') and k.endswith('.R')]:
        del p.p[k]
    p.p.update(fist)
    want = np.array([[-1, 0, 0], [0, 1, 0], [0, 0, -1.]])
    tilt = rot([1, 0, 0], .10) @ rot([0, 1, 0], -.10)
    R = tilt @ want.T @ A
    # Where the wrist has to be for the grip to be in the right place.
    grip = o + A.T @ hands.GRIP
    wrist = np.asarray(at) + R @ (h.head('wrist.R') - grip)
    sh, el, wr = p.at('upperarm01.R'), h.head('lowerarm01.R'), h.head('wrist.R')
    L1, L2 = np.linalg.norm(el - h.head('upperarm01.R')), np.linalg.norm(wr - el)
    d = wrist - sh
    D = min(np.linalg.norm(d), (L1 + L2) * .995)
    d = unit(d)
    a = np.arccos(np.clip((L1 ** 2 + D ** 2 - L2 ** 2) / (2 * L1 * D), -1, 1))
    down = np.array([-.55, -1, -.1])
    down = unit(down - d * (down @ d))
    elbow = sh + L1 * (d * np.cos(a) + down * np.sin(a))
    p.aim('upperarm01.R', 'lowerarm01.R', elbow - sh)
    p.aim('lowerarm01.R', 'wrist.R', sh + d * D - elbow, twist=-.35)
    p.set('wrist.R', R)
    got = p.h.solve(p.p)['wrist.R']
    p.grip = (got @ np.r_[grip, 1])[:3]
    return p


SEAT = .46  # how high a chair is


def seated(h, seed=0, rowing=False):
    """On a chair, knees forward, hands in the lap or on the thighs; or at the oars."""
    r = np.random.default_rng(seed)
    p = Pose(h)
    lean = .05 + .10 * r.random()
    p.p['spine05'] = rot([1, 0, 0], lean * .5)
    p.p['spine03'] = rot([1, 0, 0], lean * .6)
    p.p['spine01'] = rot([1, 0, 0], lean * .4)
    p.p['neck01'] = rot([1, 0, 0], -lean * .9)
    for s, sg in (('R', -1), ('L', 1)):
        p.aim(f'clavicle.{s}', f'shoulder01.{s}', h.head(f'shoulder01.{s}') - h.head(f'clavicle.{s}') + [0, -.012, .006])
        if rowing:
            p.aim(f'upperarm01.{s}', f'lowerarm01.{s}', [sg * .20, -1, .62])
            p.aim(f'lowerarm01.{s}', f'wrist.{s}', [sg * .10, -.10, 1])
            lay_hand(p, s, [sg * .05, -.12, 1], [0, 1, .1])
            loose_hand(p, s, (72, 92, 52))
        else:
            p.aim(f'upperarm01.{s}', f'lowerarm01.{s}', [sg * .22, -1, .16 + .08 * r.random()])
            p.aim(f'lowerarm01.{s}', f'wrist.{s}', [-sg * (.10 + .22 * r.random()), -.42, 1])
            lay_hand(p, s, [-sg * .30, -.35, 1], [sg * .35, 1, .1])
            loose_hand(p, s, (20, 30, 16))
        p.aim(f'upperleg01.{s}', f'lowerleg01.{s}', [sg * .17, -.06, 1])
        # Feet as far forward as brings them to the floor.
        shin = np.linalg.norm(h.head(f'foot.{s}') - h.head(f'lowerleg01.{s}'))
        floor = p.at(f'upperleg01.{s}')[1] - .088 - SEAT
        drop = p.at(f'lowerleg01.{s}')[1] - floor - h.head(f'foot.{s}')[1] - .022
        a = np.arccos(np.clip(drop / shin, .5, .998))
        p.aim(f'lowerleg01.{s}', f'foot.{s}', [sg * .02, -np.cos(a), np.sin(a)])
        p.set(f'foot.{s}', rot([0, 1, 0], sg * .16))
    return p


# ---------------------------------------------------------------- shapes round a body
class Solid:
    """How far points are from a surface, less inside it."""

    def __init__(self, v, tris):
        self.v, self.n = v, normals(v, tris)
        self.t = cKDTree(v)

    def __call__(self, p, k=6):
        d, i = self.t.query(p, k=k)
        w = 1 / np.maximum(d, 1e-5) ** 2
        w /= w.sum(1, keepdims=True)
        q, n = (self.v[i] * w[..., None]).sum(1), (self.n[i] * w[..., None]).sum(1)
        n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
        s = ((p - q) * n).sum(1)
        return np.where(np.abs(s) > .6 * d[:, 0], s, np.sign(s) * d[:, 0])


def smin(a, b, k):
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def grid(lo, hi, step):
    ax = [np.arange(a, b + step, step) for a, b in zip(lo, hi)]
    return ax, np.stack(np.meshgrid(*ax, indexing='ij'), -1)


def nets(F, ax):
    """Quads on the zero surface of a field: one corner for each cell it passes through, so they are all much alike."""
    step = ax[0][1] - ax[0][0]
    s = F < 0
    cells = np.zeros([n - 1 for n in F.shape], bool)
    total = sum(s[i:F.shape[0] - 1 + i, j:F.shape[1] - 1 + j, k:F.shape[2] - 1 + k].astype(int) for i in (0, 1) for j in (0, 1) for k in (0, 1))
    cells = (total > 0) & (total < 8)
    idx = np.full(cells.shape, -1)
    c = np.argwhere(cells)
    idx[cells] = np.arange(len(c))
    pos, cnt = np.zeros((len(c), 3)), np.zeros(len(c))
    for a in range(3):
        o = [k for k in range(3) if k != a]
        for u in (0, 1):
            for w in (0, 1):
                p0 = c.copy()
                p0[:, o[0]] += u
                p0[:, o[1]] += w
                p1 = p0.copy()
                p1[:, a] += 1
                f0, f1 = F[tuple(p0.T)], F[tuple(p1.T)]
                x = (f0 < 0) != (f1 < 0)
                t = np.where(x, f0 / np.where(x, f0 - f1, 1), 0)
                q = p0.astype(float)
                q[:, a] += t
                pos[x] += q[x]
                cnt += x
    v = pos / cnt[:, None] * step + [a[0] for a in ax]
    quads = []
    for a in range(3):
        u, w = (a + 1) % 3, (a + 2) % 3
        sl = [slice(None)] * 3
        sl[a] = slice(0, -1)
        s0 = s[tuple(sl)]
        sl[a] = slice(1, None)
        s1 = s[tuple(sl)]
        e = np.argwhere(s0 != s1)
        ok = (e[:, u] > 0) & (e[:, w] > 0) & (e[:, u] < s.shape[u] - 1) & (e[:, w] < s.shape[w] - 1)
        e = e[ok]
        inside = s0[tuple(e.T)]

        def cell(du, dw):
            q = e.copy()
            q[:, u] -= du
            q[:, w] -= dw
            return idx[tuple(q.T)]
        q = np.stack([cell(1, 1), cell(0, 1), cell(0, 0), cell(1, 0)], 1)
        quads.append(np.where(inside[:, None], q, q[:, ::-1]))
    q = np.concatenate(quads)
    return v, q[(q >= 0).all(1)]


def relax(v, f, fixed=None, times=3, k=.5):
    e = np.concatenate([f[:, [i, (i + 1) % 4]] for i in range(4)])
    e = np.concatenate([e, e[:, ::-1]])
    deg = np.bincount(e[:, 0], minlength=len(v)).astype(float)
    for _ in range(times):
        s = np.zeros_like(v)
        np.add.at(s, e[:, 0], v[e[:, 1]])
        m = s / np.maximum(deg, 1)[:, None]
        nv = v + (m - v) * k
        if fixed is not None:
            nv[fixed] = v[fixed]
        v = nv
    return v


def cut(v, f, point, way, near=None):
    """Takes away what lies beyond a plane and trues up the edge that is left."""
    d = (v - point) @ unit(way)
    zone = np.ones(len(v), bool) if near is None else near
    beyond = (d > 0) & zone
    g = f[~(beyond[f].sum(1) >= 2)]
    g, used = compact(g, len(v))
    v, d, zone = v[used].copy(), d[used], zone[used]
    e = np.unique(rim(g))
    e = e[zone[e] & (np.abs(d[e]) < .03)]
    v[e] -= np.outer(d[e], unit(way))
    return v, g


def slit(v, f, x0, front, low, high):
    """Opens a seam at x0, front or back, between two heights."""
    c = v[f].mean(1)
    side = c[:, 0] < x0
    zone = ((c[:, 2] > 0) == front) & (np.abs(c[:, 0] - x0) < .03) & (c[:, 1] < high + .02)
    left, right = np.unique(f[side & zone]), np.unique(f[~side & zone])
    seam = np.intersect1d(left, right)
    seam = seam[(v[seam, 1] < high) & (v[seam, 1] > low) & ((v[seam, 2] > 0) == front)]
    v = v.copy()
    v[seam, 0] = x0
    new = np.arange(len(seam)) + len(v)
    move = np.arange(len(v) + len(seam))
    move[seam] = new
    g = f.copy()
    pick = side & np.isin(f, seam).any(1)
    g[pick] = move[f[pick]]
    v2 = v[seam].copy()
    v[seam, 0] += .0015
    v2[:, 0] -= .0015
    return np.vstack([v, v2]), g


def tailor(h, step=.0145, hem=HEM, room=0.0):
    """A long coat, laid out round the body as it rests, with its arms away from its sides."""
    body = h.faces[h.groups['body']]
    f, used = compact(body, len(h.v))
    g, S = subdivide(f, len(used))
    v = S @ h.v[used]
    solid = Solid(v, triangles(g))
    neck = h.head('neck01')
    ax, P = grid([-.70, hem - .06, -.32], [.70, neck[1] + .10, .46], step)
    q = P.reshape(-1, 3)
    F = solid(q).reshape(P.shape[:3])
    X, Y, Z = P[..., 0], P[..., 1], P[..., 2]
    F = np.where((Y < 1.0) & (np.abs(X) < .30), np.maximum(F, .05), F)
    soft = gaussian_filter(F, .022 / step)
    arm = skin.step(.17, .24, np.abs(X))
    d = soft * (1 - arm) + F * arm - (.021 + room) * (1 - arm) - (.0185 + .008 * skin.step(.24, .5, np.abs(X)) + room) * arm
    # Skirts: from the ribs down, widening.
    slab = v[(np.abs(v[:, 1] - 1.0) < .02) & (np.abs(v[:, 0]) < .25)]
    rx, rz, cz = np.abs(slab[:, 0]).max() + .028, (slab[:, 2].max() - slab[:, 2].min()) / 2 + .030, (slab[:, 2].max() + slab[:, 2].min()) / 2
    t = np.clip((1.06 - Y) / (1.06 - hem), 0, 1.1)
    RX, RZ = rx + (.285 - rx) * t ** .85, rz + (.255 - rz) * t ** .85
    skirt = (np.sqrt((X / RX) ** 2 + ((Z - cz) / RZ) ** 2) - 1) * np.minimum(RX, RZ)
    skirt = np.maximum(skirt, (Y - 1.10))
    d = smin(d, skirt, .05)
    cv, cf = nets(d, ax)
    cv = relax(cv, cf, times=4)
    # Openings: hem, neck and wrists.
    cv, cf = cut(cv, cf, [0, hem, 0], [0, -1, 0])
    cv, cf = cut(cv, cf, neck + [0, .022, 0], [0, 1, .42], near=np.abs(cv[:, 0]) < .13)
    for s, sg in (('R', -1), ('L', 1)):
        w, e = h.head(f'wrist.{s}'), h.head(f'lowerarm01.{s}')
        way = unit(w - e)
        cv, cf = cut(cv, cf, w + way * .004, way, near=(cv[:, 0] * sg > .3))
    cv = relax(cv, cf, np.unique(rim(cf)), 2)
    cv, cf = slit(cv, cf, 0.0, True, hem - .1, .80)
    cv, cf = slit(cv, cf, 0.0, False, hem - .1, .78)
    return cv, cf


def carry_over(h, points, pose_steps):
    """Where points fixed to the body's surface go as it moves."""
    W, names = h.bind()
    body = h.verts('body')
    d, i = cKDTree(h.v[body]).query(points, k=8)
    w = 1 / np.maximum(d, 1e-4)
    w /= w.sum(1, keepdims=True)
    from scipy.sparse import coo_matrix
    M = coo_matrix((w.ravel(), (np.repeat(np.arange(len(points)), 8), body[i].ravel())), (len(points), len(h.v))).tocsr()
    WW = (M @ W).tocsr()
    return [bend(points, WW, names, h.solve(p.p)) for p in pose_steps], WW, names


def wear(h, pose, seat=None, frames=(60, 34), hem=HEM, room=0.0, bend_=1.1, mass=.42, hold=.055):
    """The coat on the posed body: rest places, corners now, quads."""
    v, f = tailor(h, hem=hem, room=room)
    neck = h.head('neck01')
    top = (v - (neck + [0, .022, 0])) @ unit([0, 1, .42])
    pin = np.where((top > -.034) & (np.abs(v[:, 0]) < .125), 1.0, 0)
    # The yoke sits on the shoulders; the sleeves are held a little by the arms in them.
    solid = Solid(h.v[h.verts('body')], compact(h.faces[h.groups['body']], len(h.v))[0][:, :3])
    ax = np.abs(v[:, 0])
    yoke = skin.step(neck[1] - .13, neck[1] - .03, v[:, 1] + .9 * np.maximum(0, ax - .13))
    pin = np.maximum(pin, .30 * yoke * skin.step(.34, .24, ax) + hold * skin.step(.20, .26, ax))
    steps = [pose.part(t) for t in np.linspace(0, 1, 9)]
    path, WW, names = carry_over(h, v, steps)
    W, bn = h.bind()
    w = np.asarray(W[:, [i for i, b in enumerate(bn) if b.startswith(('head', 'jaw', 'oris', 'orbi', 'levator', 'oculi', 'special', 'risorius', 'temporalis', 'tongue', 'finger', 'toe', 'metacarpal', 'neck03'))]].sum(1)).ravel()
    bf = h.faces[h.groups['body']]
    bf = bf[(w[bf] < .5).all(1)]
    bf, used = compact(bf, len(h.v))
    walls = [bend(h.v, W, bn, h.solve(p.p))[used] for p in steps]
    if seat is not None:
        # The chair is there from the start, but only comes up under them as they sit down.
        sv, sf = seat
        far = np.array([0, -1.2, 0])
        walls = [np.vstack([a, sv + far * (1 - t) ** 2]) for a, t in zip(walls, np.linspace(0, 1, 9))]
        bf = np.vstack([bf, sf + len(used)])
    out = drape(v, f, pin, np.stack(path), np.stack(walls), bf, frames=frames[0], move=frames[1], mass=mass, bend=bend_, tension=18, compression=18, shear=8, friction=8, gap=.004, self_gap=.004, wall_gap=.003, damping=12, air=2.5)
    # Nothing of the body comes through.
    now = bend(h.v, W, bn, h.solve(pose.p))
    body, used = compact(h.faces[h.groups['body']][(w[h.faces[h.groups['body']]] < .5).all(1)], len(h.v))
    g, S = subdivide(body, len(used))
    out = clear(out, f, Solid(S @ now[used], triangles(g)), .0045)
    return v, out, f, WW, names


def clear(v, f, solid, margin, times=8):
    for _ in range(times):
        d, i = solid.t.query(v)
        d = solid(v)
        push = np.where(d > -.09, np.maximum(0, margin - d), 0)
        if push.max() < 2e-4:
            break
        move = solid.n[i] * push[:, None]
        v = v + move
        moved = push > 0
        near = np.zeros(len(v), bool)
        near[f[moved[f].any(1)].ravel()] = True
        s = relax(v, f, None, 1, .5)
        v = np.where(near[:, None], s, v)
    return v


HOLD = dict(stand=.12, carry=.42, seat=.16, row=.40)


def dressed(who, i, what):
    """Someone in their coat: the Human, the pose, their body posed, and the coat as `wear` gives it."""
    h = Human(details={**who['shape'], **who['face']}, **who['body'])
    pose = standing(h, i) if what == 'stand' else carrying(h) if what == 'carry' else seated(h, i, what == 'row')
    W, names = h.bind()
    b = bend(h.v, W, names, h.solve(pose.p))
    seat = None
    if what in ('seat', 'row'):
        y = b[h.verts('body')]
        under = y[(np.abs(y[:, 0]) < .2) & (np.abs(y[:, 2]) < .1)][:, 1].min()
        s = plank((0, under - .03, .02), (.46, .05, .44), bevel=.012)
        seat = (s.v, np.hstack([s.f, s.f[:, 2:]]))
        pose.seat = under - .005
    return h, pose, b, wear(h, pose, seat, hold=HOLD[what], room=.004)


if __name__ == '__main__':
    import sys
    import faces
    i, what = int(sys.argv[1]), sys.argv[2]
    dressed(faces.CAST[i], i, what)
    print('worn', i, what)
