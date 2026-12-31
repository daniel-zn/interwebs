#!/usr/bin/env python3
"""Builds the staff: twelve people, and four more who get shared out among everybody else on the deck, from
MakeHuman's CC0 body, clothes, hair and skins, into 42/people/.

Only needed when somebody's looks change. It wants numpy and Pillow, and two folders of MakeHuman's data:

    python3 tools/people.py --core <makehuman/makehuman/data> --extra <makehuman-data 1.1.1 .../data> [id ...]

The program code of MakeHuman isn't used here, only its assets (released as CC0 by the MakeHuman team).
"""
import argparse, heapq, io, json, os, sys, zlib
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import people_props as props

# ---------------------------------------------------------------- the body, and what's worn on it


class Body:
    """MakeHuman's base mesh: 19158 points, of which the first 13380 are skin and the rest are for hanging things on."""

    def __init__(self, core):
        self.core = core
        v, vt, f, ft, group = [], [], [], [], []
        cur = ''
        for line in open(f'{core}/3dobjs/base.obj'):
            p = line.split()
            if not p:
                continue
            if p[0] == 'v':
                v.append([float(x) for x in p[1:4]])
            elif p[0] == 'vt':
                vt.append([float(x) for x in p[1:3]])
            elif p[0] == 'g':
                cur = p[1]
            elif p[0] == 'f':
                q = [x.split('/') for x in p[1:]]
                f.append([int(x[0]) - 1 for x in q])
                ft.append([int(x[1]) - 1 for x in q])
                group.append(cur)
        self.v = np.array(v)
        self.vt = np.array(vt)
        self.f = np.array(f)
        self.ft = np.array(ft)
        self.group = np.array(group)
        self.cache = {}
        rig = json.load(open(f'{core}/rigs/default.mhskel'))
        w = json.load(open(f'{core}/rigs/default_weights.mhw'))['weights']
        self.joints, self.bones = rig['joints'], rig['bones']
        self.names = list(self.bones)
        W = np.zeros((len(v), len(self.names)), np.float32)
        for name, list_ in w.items():
            for i, k in list_:
                W[i, self.names.index(name)] = k
        W[W.sum(1) == 0, self.names.index('root')] = 1
        self.W = W / W.sum(1, keepdims=True)

    def target(self, path):
        """One of MakeHuman's shapes, as (which points, how far)."""
        if path not in self.cache:
            full = f'{self.core}/targets/{path}.target'
            i, d = [], []
            if os.path.exists(full):
                for line in open(full):
                    if line[0] in '#\n':
                        continue
                    p = line.split()
                    i.append(int(p[0]))
                    d.append([float(x) for x in p[1:4]])
            elif 'averagefirmness' not in path:
                raise SystemExit(f'no such shape: {path}')
            self.cache[path] = (np.array(i, int), np.array(d).reshape(-1, 3))
        return self.cache[path]

    def delta(self, path):
        d = np.zeros_like(self.v)
        i, x = self.target(path)
        d[i] = x
        return d

    def shape(self, who):
        v = self.v.copy()

        def add(path, k):
            if abs(k) > 1e-4:
                i, d = self.target(path)
                if len(i):
                    v[i] += d * k
        three = lambda x, lo, mid, hi: {lo: max(0, 1 - 2 * x), hi: max(0, 2 * x - 1), mid: 1 - abs(2 * x - 1)}
        gender = {'male': who['male'], 'female': 1 - who['male']}
        old = max(0, (who['age'] - 25) / 65)
        age = {'young': 1 - old, 'old': old}
        muscle = three(who['muscle'], 'minmuscle', 'averagemuscle', 'maxmuscle')
        weight = three(who['weight'], 'minweight', 'averageweight', 'maxweight')
        height = {k: x for k, x in three(who['height'], 'minheight', '', 'maxheight').items() if k}
        prop = {k: x for k, x in three(who.get('ideal', 0.5), 'uncommonproportions', '', 'idealproportions').items() if k}
        cup = three(who.get('cup', 0.5), 'mincup', 'averagecup', 'maxcup')
        firm = three(who.get('firm', 0.5), 'minfirmness', 'averagefirmness', 'maxfirmness')
        for g, kg in gender.items():
            for a, ka in age.items():
                for r, kr in who['race'].items():
                    add(f'macrodetails/{r}-{g}-{a}', kg * ka * kr)
                for m, km in muscle.items():
                    for w, kw in weight.items():
                        k = kg * ka * km * kw
                        if k <= 0:
                            continue
                        add(f'macrodetails/universal-{g}-{a}-{m}-{w}', k)
                        for h, kh in height.items():
                            add(f'macrodetails/height/{g}-{a}-{m}-{w}-{h}', k * kh)
                        for p, kp in prop.items():
                            add(f'macrodetails/proportions/{g}-{a}-{m}-{w}-{p}', k * kp)
                        if g == 'female':
                            for c, kc in cup.items():
                                for q, kq in firm.items():
                                    if not (c == 'averagecup' and q == 'averagefirmness'):
                                        add(f'breast/{g}-{a}-{m}-{w}-{c}-{q}', k * kc * kq)
        for name, k in who['face'].items():
            folder, rest = name.split('/')
            for path in self.sides(folder, rest):
                add(path, k)
        return v

    def sides(self, folder, name):
        """Names that come as a left and a right are given once, unless they say which."""
        one = f'{folder}/{name}'
        if os.path.exists(f'{self.core}/targets/{one}.target'):
            return [one]
        return [f'{folder}/{s}-{name}' for s in 'lr']

    def joint(self, v, name):
        return v[self.joints[name]].mean(0)


class Worn:
    """Something fitted to the body: every point hangs from three of the body's."""

    def __init__(self, extra, kind, name, file=None):
        base = f'{extra}/{kind}/{name}'
        file = file or name
        self.name = name
        self.dir = base
        self.scale, self.hide = {}, set()
        ref, bary, off, mode = [], [], [], ''
        for line in open(f'{base}/{file}.mhclo', errors='replace'):
            p = line.split()
            if not p or p[0][0] == '#':
                continue
            if p[0] in ('x_scale', 'y_scale', 'z_scale'):
                self.scale['xyz'.index(p[0][0])] = (int(p[1]), int(p[2]), float(p[3]))
            elif p[0] == 'verts':
                mode = 'verts'
            elif p[0] == 'delete_verts':
                mode = 'hide'
            elif mode == 'verts' and p[0].isdigit():
                if len(p) == 1:
                    p = [p[0]] * 3 + ['1', '0', '0', '0', '0', '0']
                ref.append([int(x) for x in p[:3]])
                bary.append([float(x) for x in p[3:6]])
                off.append([float(x) for x in p[6:9]])
            elif mode == 'hide' and (p[0].isdigit() or p[0] == '-'):
                i = 0
                while i < len(p):
                    if i + 2 < len(p) and p[i + 1] == '-':
                        self.hide.update(range(int(p[i]), int(p[i + 2]) + 1))
                        i += 3
                    else:
                        self.hide.add(int(p[i]))
                        i += 1
        self.ref, self.bary, self.off = np.array(ref), np.array(bary), np.array(off)
        z = np.load(f'{base}/{file}.npz', allow_pickle=True)
        self.f, self.ft, self.vt = z['fvert'].astype(int), z['fuvs'].astype(int), z['texco'].astype(float)
        self.group = z['group']

    def fit(self, v):
        s = np.ones(3)
        for k, (a, b, d) in self.scale.items():
            s[k] = abs(v[a][k] - v[b][k]) / d
        return (v[self.ref] * self.bary[:, :, None]).sum(1) + self.off * s

    def weights(self, W):
        w = (W[self.ref] * np.clip(self.bary, 0, None)[:, :, None]).sum(1)
        return w / np.maximum(w.sum(1, keepdims=True), 1e-9)


def triangles(f, ft):
    """Quads (or triangles written as quads) to triangles."""
    t = np.concatenate([f[:, [0, 1, 2]], f[:, [0, 2, 3]]])
    u = np.concatenate([ft[:, [0, 1, 2]], ft[:, [0, 2, 3]]])
    ok = (t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])
    return t[ok], u[ok]


def normals(v, t):
    n = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    out = np.zeros_like(v)
    for k in range(3):
        np.add.at(out, t[:, k], n)
    return out / np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-12)

# ---------------------------------------------------------------- bones

# Ours, their parents, where they start, and which of MakeHuman's 163 each one stands in for.
FINGERS = ['thumb', 'index', 'middle', 'ring', 'little']


def skeleton():
    b = [
        ('hips', None, 'root____head', ['root', 'pelvis.L', 'pelvis.R']),
        ('waist', 'hips', 'spine04____head', ['spine05', 'spine04']),
        ('chest', 'waist', 'spine02____head', ['spine03', 'spine02', 'breast.L', 'breast.R']),
        ('top', 'chest', 'spine01____head', ['spine01']),
        ('neck', 'top', 'neck01____head', ['neck01', 'neck02']),
        ('head', 'neck', 'neck03____head', ['neck03', 'head']),
        ('eyeL', 'head', 'eye.L____head', ['eye.L']),
        ('eyeR', 'head', 'eye.R____head', ['eye.R']),
        ('hat', 'head', 'head____tail', []),
    ]
    for s in 'LR':
        b += [
            ('collar' + s, 'top', f'clavicle.{s}____head', [f'clavicle.{s}']),
            ('shoulder' + s, 'collar' + s, f'upperarm01.{s}____head', [f'shoulder01.{s}', f'upperarm01.{s}']),
            ('arm' + s, 'shoulder' + s, f'upperarm02.{s}____head', [f'upperarm02.{s}']),
            ('elbow' + s, 'arm' + s, f'lowerarm01.{s}____head', [f'lowerarm01.{s}']),
            ('fore' + s, 'elbow' + s, f'lowerarm02.{s}____head', [f'lowerarm02.{s}']),
            ('hand' + s, 'fore' + s, f'wrist.{s}____head', [f'wrist.{s}'] + [f'metacarpal{i}.{s}' for i in range(1, 5)]),
        ]
        for i, name in enumerate(FINGERS):
            b.append((f'{name}A{s}', 'hand' + s, f'finger{i + 1}-1.{s}____head', [f'finger{i + 1}-1.{s}']))
            b.append((f'{name}B{s}', f'{name}A{s}', f'finger{i + 1}-2.{s}____head', [f'finger{i + 1}-2.{s}'] + ([] if i == 0 else [f'finger{i + 1}-3.{s}'])))
        b.append((f'thumbC{s}', f'thumbB{s}', f'finger1-3.{s}____head', [f'finger1-3.{s}']))
        b += [
            ('thigh' + s, 'hips', f'upperleg01.{s}____head', [f'upperleg01.{s}', f'upperleg02.{s}']),
            ('shin' + s, 'thigh' + s, f'lowerleg01.{s}____head', [f'lowerleg01.{s}', f'lowerleg02.{s}']),
            ('foot' + s, 'shin' + s, f'foot.{s}____head', [f'foot.{s}']),
            ('toe' + s, 'foot' + s, f'toe2-1.{s}____head', [f'toe{i}-{j}.{s}' for i in range(1, 6) for j in range(1, 4)]),
        ]
    return b


OURS = skeleton()
OUR = [b[0] for b in OURS]


def reduce_weights(body, W):
    """MakeHuman's weights to ours, at most four to a point."""
    m = np.zeros((len(body.names), len(OURS)))
    for i, (_, _, _, theirs) in enumerate(OURS):
        for t in theirs:
            if t in body.names:
                m[body.names.index(t), i] = 1
    m[m.sum(1) == 0, OUR.index('head')] = 1  # everything else is a muscle in the face
    w = W @ m
    top = np.argsort(-w, axis=1)[:, :4]
    k = np.take_along_axis(w, top, 1)
    k /= np.maximum(k.sum(1, keepdims=True), 1e-9)
    q = np.round(k * 255).astype(int)
    q[:, 0] += 255 - q.sum(1)
    return top.astype(np.uint8), q.astype(np.uint8)


def turn(axis, angle):
    a = np.array(axis, float)
    a /= np.linalg.norm(a)
    c, s = np.cos(angle), np.sin(angle)
    x = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]])
    return np.eye(3) + s * x + (1 - c) * (x @ x)


def swing(a, b, k=1.0):
    """The shortest turn that takes direction a to direction b, or part of it."""
    a, b = a / np.linalg.norm(a), b / np.linalg.norm(b)
    ax = np.cross(a, b)
    s = np.linalg.norm(ax)
    return np.eye(3) if s < 1e-8 else turn(ax, np.arctan2(s, a @ b) * k)


class Pose:
    """Which way MakeHuman's own bones have turned, in the axes of the room. One that isn't told goes with its parent."""

    def __init__(self, body, v):
        self.body, self.v = body, v
        self.at = {n: body.joint(v, b['head']) for n, b in body.bones.items()}
        self.R, self.shift = {}, np.zeros(3)

    def now(self, bone):
        while bone:
            if bone in self.R:
                return self.R[bone]
            bone = self.body.bones[bone]['parent']
        return np.eye(3)

    def world(self, bone, R):
        """Turn a bone on top of wherever its parent has got to."""
        self.R[bone] = R @ self.now(bone)

    def own(self, bone, R):
        """Turn a bone about an axis that belongs to it."""
        self.R[bone] = self.now(bone) @ R

    def solve(self):
        G = {}

        def go(n):
            if n not in G:
                p = self.body.bones[n]['parent']
                R0, t0 = go(p) if p else (np.eye(3), self.shift)
                R, j = self.now(n), self.at[n]
                G[n] = (R, R0 @ j + t0 - R @ j)
            return G[n]
        for n in self.body.names:
            go(n)
        self.G = G
        self.M = np.stack([G[n][0] for n in self.body.names])
        self.T = np.stack([G[n][1] for n in self.body.names])
        return self

    def move(self, p, W):
        """Dual quaternions, so that a turned shoulder keeps its girth."""
        q = quats(self.M)
        t = self.T
        d = np.stack([
            -0.5 * (t[:, 0] * q[:, 1] + t[:, 1] * q[:, 2] + t[:, 2] * q[:, 3]),
            0.5 * (t[:, 0] * q[:, 0] + t[:, 1] * q[:, 3] - t[:, 2] * q[:, 2]),
            0.5 * (-t[:, 0] * q[:, 3] + t[:, 1] * q[:, 0] + t[:, 2] * q[:, 1]),
            0.5 * (t[:, 0] * q[:, 2] - t[:, 1] * q[:, 1] + t[:, 2] * q[:, 0]),
        ], 1)
        lead = np.argmax(W, 1)
        sign = np.sign(q @ q.T)
        sign[sign == 0] = 1
        w = W * sign[lead]
        a, b = w @ q, w @ d
        n = np.linalg.norm(a, axis=1, keepdims=True)
        a, b = a / n, b / n
        s, r = a[:, :1], a[:, 1:]
        moved = p + 2 * np.cross(r, np.cross(r, p) + s * p)
        return moved + 2 * (s * b[:, 1:] - b[:, :1] * r + np.cross(r, b[:, 1:]))

    def point(self, bone, p):
        R, t = self.G[bone]
        return R @ p + t


def quats(M):
    out = []
    for m in M:
        k = np.array([
            [m[0, 0] - m[1, 1] - m[2, 2], 0, 0, 0], [m[0, 1] + m[1, 0], m[1, 1] - m[0, 0] - m[2, 2], 0, 0],
            [m[0, 2] + m[2, 0], m[1, 2] + m[2, 1], m[2, 2] - m[0, 0] - m[1, 1], 0],
            [m[2, 1] - m[1, 2], m[0, 2] - m[2, 0], m[1, 0] - m[0, 1], m[0, 0] + m[1, 1] + m[2, 2]]]) / 3
        w, v = np.linalg.eigh(k)
        q = v[[3, 0, 1, 2], np.argmax(w)]
        out.append(q if q[0] >= 0 else -q)
    return np.array(out)


def stand(body, v, who):
    """From MakeHuman's arms-out stance to how somebody stands when they've been on their feet since six."""
    p = Pose(body, v)
    o = {'out': 9, 'bend': 10, 'lean': 1.2, 'slouch': 0, 'side': 1, 'twist': 0, **who.get('stand', {})}
    rad = np.pi / 180
    X, Y, Z = np.eye(3)
    # Weight on one leg, and everything above it finding the middle again.
    k = o['side']
    hip = o.get('hip', 3.6) * k * rad
    p.world('root', turn(Z, hip * 0.6))
    p.world('spine04', turn(Z, -hip * 0.9))
    p.world('spine03', turn(X, (o['lean'] + o['slouch']) * rad))
    p.world('spine02', turn(Z, -hip * 0.4))
    p.world('spine01', turn(X, o['slouch'] * 0.8 * rad))
    p.world('neck01', turn(X, -o['slouch'] * 0.5 * rad))
    p.world('neck02', turn(Z, hip * 0.6))
    p.R['head'] = turn(X, o.get('nod', 0) * rad)
    for s, x in (('L', 1), ('R', -1)):
        free = 1 if (k > 0) == (s == 'L') else 0
        p.R[f'upperleg01.{s}'] = turn(Z, x * (1.0 * free - o.get('feet', 4.2)) * rad) @ turn(X, -12 * rad * free)
        p.R[f'lowerleg01.{s}'] = turn(Z, x * (0.5 * free - o.get('feet', 4.2) * 0.55) * rad) @ turn(X, 11 * rad * free)
        p.R[f'foot.{s}'] = turn(Y, x * (5 + 6 * free) * rad)
        # Arms.
        sh, el, wr = (p.at[f'{b}.{s}'] for b in ('upperarm01', 'lowerarm01', 'wrist'))
        up, fore = el - sh, wr - el
        out, bend = o.get('out' + s, o['out']) * rad, o.get('bend' + s, o['bend'] + (5 if s == 'L' else 0)) * rad
        p.world(f'clavicle.{s}', turn(Z, -x * 3 * rad))
        to = np.array([x * np.sin(out), -np.cos(out), -0.04])
        full = swing(p.now(f'clavicle.{s}') @ up, to)
        p.world(f'shoulder01.{s}', swing(p.now(f'clavicle.{s}') @ up, to, 0.45))
        roll = o.get('roll', 0) * rad * x
        p.R[f'upperarm01.{s}'] = turn(to, roll * 0.5) @ full @ p.now(f'clavicle.{s}')
        p.R[f'upperarm02.{s}'] = turn(to, roll) @ full @ p.now(f'clavicle.{s}')
        into = np.tan(o.get('in' + s, 3.4) * rad)  # how far across in front of them
        go = np.array([-x * into * max(np.sin(bend), 0.3), -np.cos(bend), np.sin(bend)])
        go /= np.linalg.norm(go)
        p.world(f'lowerarm01.{s}', swing(p.now(f'lowerarm01.{s}') @ fore, go))
        tw = o.get('turn' + s, o['twist']) * rad * x
        p.world(f'lowerarm02.{s}', turn(go, tw * 0.5))
        p.world(f'wrist.{s}', turn(go, tw * 0.5))
        if o.get('drop', 12) and s not in o.get('stiff', ''):  # left alone, a hand hangs
            p.world(f'wrist.{s}', turn([1, 0, 0], o.get('drop', 12) * rad))
        # Fingers, closing a little more towards the small one.
        k2, k5 = p.at[f'finger2-1.{s}'], p.at[f'finger5-1.{s}']
        across = (k5 - k2) / np.linalg.norm(k5 - k2)
        for i, amount in zip(range(2, 6), o.get('grip' + s) or [11, 14, 17, 21]):
            for j, share in ((1, 0.9), (2, 1.0), (3, 0.6)):
                p.own(f'finger{i}-{j}.{s}', turn(across, amount * share * rad * x))
        thumb, hand = p.at[f'finger1-2.{s}'] - p.at[f'finger1-1.{s}'], p.at[f'finger3-1.{s}'] - p.at[f'wrist.{s}']
        p.world(f'finger1-1.{s}', swing(p.now(f'finger1-1.{s}') @ thumb, p.now(f'wrist.{s}') @ hand, o.get('tucked', 0.34)))
        for j, share in o.get('thumb' + s) or ((2, 14), (3, 18)):
            p.own(f'finger1-{j}.{s}', turn(across, share * rad * x))
    return p.solve()

# ---------------------------------------------------------------- into the box


class Part:
    """A piece of somebody that's drawn in one go: points (split where the picture has a seam), triangles, weights."""
    colour = None

    def __init__(self, name, v, f, ft, vt, W, keep=None):
        t, u = triangles(f, ft)
        if keep is not None:
            ok = keep[t].all(1) if keep.dtype == bool else keep
            t, u = t[ok], u[ok]
        pair, inv = np.unique(np.stack([t.ravel(), u.ravel()], 1), axis=0, return_inverse=True)
        self.name = name
        self.src, self.uvi = pair[:, 0], pair[:, 1]
        self.t = inv.reshape(-1, 3)
        self.v, self.uv = v[self.src], vt[self.uvi]
        self.full, self.W = v, W[self.src]
        n = normals(v, t)  # smooth across the seams
        self.n = n[self.src]
        self.morphs = {}
        self.ao = np.ones(len(self.v))
        self.bent = self.n.copy()
        self.mask = np.zeros((len(self.v), 3))  # wet, oily, thin enough to let light through

    @classmethod
    def made(cls, name, kind, v, uv, t, n, JW, **more):
        """One that was worked out here instead of being fitted."""
        p = cls.__new__(cls)
        p.name, p.kind, p.v, p.uv, p.t, p.n, p.JW = name, kind, v, uv, t, n, JW
        k = len(v)
        p.src = p.uvi = np.arange(k)
        p.W, p.morphs, p.ao, p.bent, p.mask = np.zeros((k, 1)), {}, np.ones(k), n.copy(), np.zeros((k, 3))
        for a, b in more.items():
            setattr(p, a, b)
        return p

    def order(self):
        """Number the points in the order they're first used: smaller once squashed, and quicker to draw."""
        t = self.t
        t = t[np.argsort(t.min(1), kind='stable')]
        _, first = np.unique(t.ravel(), return_index=True)
        rank = np.argsort(np.argsort(first))
        used = np.unique(t.ravel())
        back = used[np.argsort(first)]
        new = np.zeros(t.max() + 1, int)
        new[used] = rank
        self.t = new[t]
        self.JW = tuple(x[back] for x in self.JW)
        if self.colour is not None:
            self.colour = self.colour[back]
        for k in ('src', 'uvi', 'v', 'uv', 'W', 'n', 'ao', 'bent', 'mask'):
            setattr(self, k, getattr(self, k)[back])
        self.morphs = {k: m[back] for k, m in self.morphs.items()}
        return self


def thin(p, keep, face=None):
    """Lose points until `keep` of the triangles are left, dullest first. A point is only ever moved onto its neighbour,
    so everything else that was worked out about the ones that stay is still true. `face` marks points worth more."""
    key, G = np.unique(np.round(p.v, 6), axis=0, return_inverse=True)
    G = G.ravel()
    T = [list(map(int, t)) for t in p.t]
    g = G.tolist()
    T = [t for t in T if len({g[i] for i in t}) == 3]
    goal, N, V = int(len(T) * keep), len(key), key.tolist()
    nor = np.zeros((N, 3))
    np.add.at(nor, G, p.n)
    nor = (nor / np.maximum(np.linalg.norm(nor, axis=1, keepdims=True), 1e-9)).tolist()
    dear = np.ones(N)
    if face is not None:
        np.maximum.at(dear, G, face)
    dear = dear.tolist()
    near = [set() for _ in range(N)]
    edges = {}
    Q = np.zeros((N, 10))
    A = np.array(T)
    a, b, c = key[G[A[:, 0]]], key[G[A[:, 1]]], key[G[A[:, 2]]]
    n = np.cross(b - a, c - a)
    area = np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-14)
    n /= area
    pl = np.concatenate([n, -(n * a).sum(1, keepdims=True)], 1)
    ij = [(0, 0), (0, 1), (0, 2), (0, 3), (1, 1), (1, 2), (1, 3), (2, 2), (2, 3), (3, 3)]
    q10 = lambda pl, w: np.stack([pl[:, i] * pl[:, j] * w for i, j in ij], 1)
    for k in range(3):
        np.add.at(Q, G[A[:, k]], q10(pl, area[:, 0] / 6))
    for i, t in enumerate(T):
        for k in range(3):
            near[g[t[k]]].add(i)
            u, w = t[k], t[(k + 1) % 3]
            e = (min(g[u], g[w]), max(g[u], g[w]))
            edges.setdefault(e, []).append((i, (u, w) if g[u] < g[w] else (w, u)))
    # An edge of the thing, or of its picture, has to go on looking like one.
    rim_ = [set() for _ in range(N)]
    for (x, y), list_ in edges.items():
        if len(list_) != 2 or list_[0][1] != list_[1][1]:
            rim_[x].add(y)
            rim_[y].add(x)
            d = key[y] - key[x]
            for i, _ in list_:
                m = np.cross(d, n[i])
                m /= max(np.linalg.norm(m), 1e-12)
                q = q10(np.array([[*m, -(m @ key[x])]]), float(d @ d) * 1.5)[0]
                Q[x] += q
                Q[y] += q
    Q = Q.tolist()
    alive, stamp, left = [True] * len(T), [0] * N, len(T)

    def cost(x, y):
        a, b, (X, Y, Z) = Q[x], Q[y], V[y]
        q = [i + j for i, j in zip(a, b)]
        e = X * X * q[0] + 2 * X * Y * q[1] + 2 * X * Z * q[2] + 2 * X * q[3] + Y * Y * q[4] + 2 * Y * Z * q[5] + 2 * Y * q[6] + Z * Z * q[7] + 2 * Z * q[8] + q[9]
        d2 = sum((i - j) ** 2 for i, j in zip(V[x], V[y]))
        return (abs(e) + d2 * d2 * (0.02 + 0.10 * sum((i - j) ** 2 for i, j in zip(nor[x], nor[y])))) * dear[x]
    round_ = lambda x: {g[k] for i in near[x] for k in T[i]} - {x}
    heap = []

    def ask(x):
        stamp[x] += 1
        if rim_[x] and len(rim_[x]) != 2:
            return
        for y in rim_[x] or round_(x):
            heapq.heappush(heap, (cost(x, y), x, y, stamp[x]))
    for x in range(N):
        ask(x)
    sub, dot = lambda a, b: (a[0] - b[0], a[1] - b[1], a[2] - b[2]), lambda a, b: a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
    cross = lambda a, b: (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])
    while left > goal and heap:
        _, x, y, s = heapq.heappop(heap)
        if s != stamp[x]:
            continue
        gone = [i for i in near[x] if y in (g[T[i][0]], g[T[i][1]], g[T[i][2]])]
        if not gone or len(round_(x) & round_(y)) != len(gone):
            continue
        to = {}
        for i in gone:
            u, w = [k for k in T[i] if g[k] == x][0], [k for k in T[i] if g[k] == y][0]
            to[u] = w
        stay = [i for i in near[x] if i not in gone]
        ok = all(k in to for i in stay for k in T[i] if g[k] == x)
        for i in stay if ok else ():
            P = [V[g[k]] for k in T[i]]
            R = [V[y] if g[k] == x else V[g[k]] for k in T[i]]
            m, o = cross(sub(P[1], P[0]), sub(P[2], P[0])), cross(sub(R[1], R[0]), sub(R[2], R[0]))
            if dot(m, o) < 0.35 * (dot(m, m) * dot(o, o)) ** 0.5 or dot(o, o) < 1e-20:
                ok = False
                break
        if not ok:
            continue
        for i in gone:
            alive[i] = False
            for k in T[i]:
                near[g[k]].discard(i)
        left -= len(gone)
        for i in stay:
            T[i] = [to[k] if g[k] == x else k for k in T[i]]
            near[y].add(i)
        near[x] = set()
        Q[y] = [i + j for i, j in zip(Q[x], Q[y])]
        dear[y] = max(dear[x], dear[y])
        for z in rim_[x]:
            rim_[z].discard(x)
            if z != y:
                rim_[z].add(y)
                rim_[y].add(z)
        rim_[y].discard(y)
        stamp[x] += 1
        for z in {y} | round_(y):
            ask(z)
    p.t = np.array([t for t, a in zip(T, alive) if a])


class Box:
    """One file: a line of JSON saying what's where, then the numbers, all deflated."""

    def __init__(self):
        self.head, self.data = {'parts': []}, bytearray()

    def put(self, a, delta=False):
        a = np.ascontiguousarray(a)
        if delta:
            a = a.reshape(len(a), -1)
            d = a.copy()
            d[1:] = a[1:] - a[:-1]
            a = d.T  # one run for each axis
        b = np.ascontiguousarray(a)
        size = b.dtype.itemsize
        raw = b.tobytes() if size == 1 else np.frombuffer(b.tobytes(), np.uint8).reshape(-1, size).T.tobytes()
        at = len(self.data)
        self.data += raw
        return at

    def part(self, p, **more):
        p.order()
        n = len(p.v)
        lo, hi = p.v.min(0), p.v.max(0)
        k = float((hi - lo).max()) / 16383  # a tenth of a millimetre
        h = {'name': p.name, 'n': n, 't': len(p.t), 'lo': [round(float(x), 5) for x in lo], 'k': k, **more}
        h['p'] = self.put(np.round((p.v - lo) / k).astype(np.uint16), True)
        ulo, uhi = p.uv.min(0), p.uv.max(0)
        uk = float((uhi - ulo).max()) / 8191 or 1.0
        h['ulo'], h['uk'] = [float(x) for x in ulo], uk
        h['u'] = self.put(np.round((p.uv - ulo) / uk).astype(np.uint16), True)
        h['nn'] = self.put(np.round(p.n * 127).astype(np.int8), True)
        j, w = p.JW
        h['j'], h['w'] = self.put(j, True), self.put(w, True)
        h['b'] = self.put(np.round(p.bent * 127).astype(np.int8), True)
        h['a'] = self.put(np.round(np.clip(np.concatenate([p.ao[:, None], p.mask], 1), 0, 1) * 255).astype(np.uint8), True)
        if p.colour is not None:
            h['c'] = self.put(np.round(np.clip(p.colour, 0, 1) * 255).astype(np.uint8), True)
        # Triangles count back from the highest number seen, which makes most of them small.
        flat, out, top = p.t.ravel(), np.zeros(p.t.size, np.int64), 0
        run = np.maximum.accumulate(np.concatenate([[-1], flat]))[:-1] + 1
        out = (run - flat).astype(np.uint16)
        h['i'] = self.put(out)
        h['m'] = {}
        if p.morphs:  # which points are the same point, for smoothing over the seams
            _, first, inv = np.unique(p.src, return_index=True, return_inverse=True)
            h['s'] = self.put((np.arange(n) - first[inv]).astype(np.uint16))
        for name, d in p.morphs.items():
            top = float(np.abs(d).max())
            if top < 1e-5:
                continue
            on = np.nonzero(np.abs(d).max(1) > top / 250)[0]
            gap = np.diff(np.concatenate([[0], on])).astype(np.uint16)
            h['m'][name] = [len(on), round(top, 6), self.put(gap), self.put(np.round(d[on] / top * 127).astype(np.int8), True)]
        self.head['parts'].append(h)

    def save(self, path):
        head = json.dumps(self.head, separators=(',', ':')).encode()
        raw = len(head).to_bytes(4, 'little') + head + bytes(self.data)
        c = zlib.compressobj(9, zlib.DEFLATED, -15)
        z = c.compress(raw) + c.flush()
        open(path, 'wb').write(z)
        return len(z)

# ---------------------------------------------------------------- pictures


def lin(a):
    a = np.asarray(a, np.float32)
    return np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)


def srgb(a):
    a = np.clip(a, 0, 1)
    return np.where(a <= 0.0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - 0.055)


def load(path, size=None, mode='RGB'):
    im = Image.open(path).convert(mode)
    if size and im.size != (size, size):
        im = im.resize((size, size), Image.LANCZOS)
    return np.asarray(im, np.float32) / 255


def image(a):
    return Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))


def blur(a, r):
    if a.ndim == 2:
        return _blur(a, r)
    return np.stack([_blur(a[..., k], r) for k in range(a.shape[-1])], -1)


def _blur(a, r):
    """Three box blurs, which is near enough a Gaussian."""
    a = a.astype(np.float32)
    w = max(1, int(round(r * 0.94)))
    for axis in (0, 1):
        for _ in range(3):
            p = np.pad(a, [(w + 1, w) if i == axis else (0, 0) for i in range(2)], mode='edge')
            c = np.cumsum(p, axis=axis, dtype=np.float64)
            hi = np.take(c, range(2 * w + 1, c.shape[axis]), axis)
            lo = np.take(c, range(0, c.shape[axis] - 2 * w - 1), axis)
            a = ((hi - lo) / (2 * w + 1)).astype(np.float32)
    return a


def draw(tris, uv, values, size, h=None):
    """Spread values given at the corners of triangles over a picture laid out by uv (0..1, up)."""
    h = h or size
    out = np.zeros((h, size, values.shape[-1]), np.float32)
    hit = np.zeros((h, size), bool)
    P = uv * [size, -h] + [0, h] - 0.5
    for q, val in zip(P[tris], values[tris]):
        x0, y0 = np.maximum(np.floor(q.min(0)).astype(int) - 1, 0)
        x1, y1 = np.minimum(np.ceil(q.max(0)).astype(int) + 2, [size, h])
        if x1 <= x0 or y1 <= y0:
            continue
        a, b, c = q
        d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(d) < 1e-9:
            continue
        X, Y = np.meshgrid(np.arange(x0, x1), np.arange(y0, y1))
        w1 = ((X - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (Y - a[1])) / d
        w2 = ((b[0] - a[0]) * (Y - a[1]) - (X - a[0]) * (b[1] - a[1])) / d
        w0 = 1 - w1 - w2
        e = 0.6 / max(abs(d) ** 0.5, 1)
        ok = (w0 > -e) & (w1 > -e) & (w2 > -e)
        out[y0:y1, x0:x1][ok] = (w0[..., None] * val[0] + w1[..., None] * val[1] + w2[..., None] * val[2])[ok]
        hit[y0:y1, x0:x1] |= ok
    return out, hit


def bleed(a, hit, n=24):
    """Carry colours a little past their edges, so that a smaller copy doesn't pick up what's outside."""
    a, hit = a.copy(), hit.copy()
    for _ in range(n):
        s, c = np.zeros_like(a), np.zeros(hit.shape, np.float32)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            h = np.roll(hit, (dy, dx), (0, 1))
            s += np.roll(a, (dy, dx), (0, 1)) * h[..., None]
            c += h
        new = ~hit & (c > 0)
        a[new] = s[new] / c[new][:, None]
        hit |= new
    if not hit.all():
        a[~hit] = a[hit].mean(0)
    return a


def islands(u, n):
    """Which patch of the picture each triangle is on."""
    up = np.arange(n)

    def find(i):
        while up[i] != i:
            up[i] = up[up[i]]
            i = up[i]
        return i
    for a, b, c in u:
        ra, rb, rc = find(a), find(b), find(c)
        up[rb] = ra
        up[find(rc)] = ra
    root = np.array([find(i) for i in u[:, 0]])
    first = np.full(n, n)
    np.minimum.at(first, root, u.min(1))
    _, k = np.unique(first[root], return_inverse=True)  # numbered in the order they come in the file
    return k


def pack(sizes, side):
    """Rectangles into a square, largest first, each into the tightest hole it fits."""
    free, out = [(0, 0, side, side)], [None] * len(sizes)
    for i in sorted(range(len(sizes)), key=lambda i: -max(sizes[i])):
        best = None
        for flip in (False, True):
            w, h = sizes[i][::-1] if flip else sizes[i]
            for x, y, W, H in free:
                if w <= W and h <= H:
                    s = (min(W - w, H - h), max(W - w, H - h))
                    if best is None or s < best[0]:
                        best = (s, x, y, w, h, flip)
        if best is None:
            return None
        _, x, y, w, h, flip = best
        out[i] = (x, y, flip)
        cut = []
        for X, Y, W, H in free:
            if x >= X + W or x + w <= X or y >= Y + H or y + h <= Y:
                cut.append((X, Y, W, H))
                continue
            if x > X:
                cut.append((X, Y, x - X, H))
            if x + w < X + W:
                cut.append((x + w, Y, X + W - x - w, H))
            if y > Y:
                cut.append((X, Y, W, y - Y))
            if y + h < Y + H:
                cut.append((X, y + h, W, Y + H - y - h))
        free = [a for i_, a in enumerate(cut) if not any(j != i_ and a[0] >= b[0] and a[1] >= b[1] and a[0] + a[2] <= b[0] + b[2] and a[1] + a[3] <= b[1] + b[3] and (a != b or j < i_) for j, b in enumerate(cut))]
    return out


def repack(t, u, vt, side, scale_of, pic, gap=6):
    """Move the patches that are used onto a sheet of their own. Gives new uvs and the sheet, cut from `pic`."""
    k = islands(u, len(vt))
    S = pic.shape[0]
    P = vt * [S, -S] + [0, S]
    boxes, scales = [], []
    for i in range(k.max() + 1):
        q = P[np.unique(u[k == i])]
        boxes.append((np.maximum(q.min(0) - 2, 0), np.minimum(q.max(0) + 2, S)))
        scales.append(scale_of(t[k == i]))
    lo, hi, best = 0.05, 1.0, None
    for _ in range(12):
        m = (lo + hi) / 2
        sizes = [tuple(np.ceil((b - a) * s * m).astype(int) + gap) for (a, b), s in zip(boxes, scales)]
        got = pack(sizes, side)
        if got:
            best, lo = (m, got, sizes), m
        else:
            hi = m
    m, got, sizes = best
    new, sheet = np.zeros_like(vt), np.zeros((side, side, pic.shape[2]), np.float32)
    done = np.zeros((side, side), bool)
    src = Image.fromarray((np.clip(pic, 0, 1) * 255).astype(np.uint8))
    for i, ((a, b), s, (x, y, flip), (w, h)) in enumerate(zip(boxes, scales, got, sizes)):
        ids = np.unique(u[k == i])
        w, h = w - gap, h - gap
        q = (P[ids] - a) / (b - a)
        cut = src.resize((w, h), Image.LANCZOS, box=(*a, *b))
        if flip:
            cut = cut.transpose(Image.TRANSPOSE)
            q = q[:, ::-1]
            w, h = h, w
        g = gap // 2
        sheet[y + g:y + g + h, x + g:x + g + w] = np.asarray(cut, np.float32) / 255
        done[y + g:y + g + h, x + g:x + g + w] = True
        new[ids] = np.stack([(x + g + q[:, 0] * w) / side, 1 - (y + g + q[:, 1] * h) / side], 1)
    return new, bleed(sheet, done, gap), m


def webp(a, path, q=82):
    im = image(a)
    im.save(path, 'WEBP', quality=q, method=6)
    return os.path.getsize(path)

# ---------------------------------------------------------------- shade


def shade(points, norms, cloud, cell, size=None, dirs=96, seed=1):
    """How much of the room each point can see, and which way it's most open, by looking at a cloud of points from many sides."""
    r = np.random.default_rng(seed)
    i = np.arange(dirs) + 0.5
    ph, th = np.arccos(1 - 2 * i / dirs), np.pi * (1 + 5 ** 0.5) * i
    D = np.stack([np.cos(th) * np.sin(ph), np.cos(ph), np.sin(th) * np.sin(ph)], 1)
    seen, total, way = np.zeros(len(points)), np.zeros(len(points)), np.zeros((len(points), 3))
    lo = cloud.min(0) - cell * 2
    for d in D:
        w = np.clip(norms @ d, 0, 1)
        if d[1] < -0.2:
            w = w * 0.5
        a = np.cross(d, [0, 1, 0] if abs(d[1]) < 0.9 else [1, 0, 0])
        a /= np.linalg.norm(a)
        b = np.cross(d, a)
        off = r.random(2)
        U = np.stack([cloud @ a, cloud @ b], 1) / cell + off
        o = np.floor(U.min(0)).astype(int) - 2
        ij = np.floor(U).astype(int) - o
        W, H = ij.max(0) + 3
        z = np.full(W * H, -1e9)
        np.maximum.at(z, ij[:, 0] * H + ij[:, 1], cloud @ d)
        p = points + norms * cell * 1.2
        q = np.stack([p @ a, p @ b], 1) / cell + off - 0.5
        f = np.floor(q).astype(int)
        t = q - f
        f = f - o
        depth = p @ d
        vis = 0
        for dx in (0, 1):
            for dy in (0, 1):
                X, Y = np.clip(f[:, 0] + dx, 0, W - 1), np.clip(f[:, 1] + dy, 0, H - 1)
                k = (t[:, 0] if dx else 1 - t[:, 0]) * (t[:, 1] if dy else 1 - t[:, 1])
                vis = vis + k * (z[X * H + Y] < depth + cell * 0.9)
        seen += vis * w
        total += w
        way += (vis * w)[:, None] * d
    way += norms * 1e-3
    return seen / np.maximum(total, 1e-9), way / np.maximum(np.linalg.norm(way, axis=1, keepdims=True), 1e-9)


def scatter(v, t, per_area, seed=2):
    """Points all over some triangles, `per_area` to a square unit."""
    r = np.random.default_rng(seed)
    a, b, c = v[t[:, 0]], v[t[:, 1]], v[t[:, 2]]
    area = np.linalg.norm(np.cross(b - a, c - a), axis=1) / 2
    n = r.poisson(area * per_area)
    i = np.repeat(np.arange(len(t)), n)
    u, w = r.random((2, len(i)))
    k = u + w > 1
    u[k], w[k] = 1 - u[k], 1 - w[k]
    return a[i] + (b[i] - a[i]) * u[:, None] + (c[i] - a[i]) * w[:, None]

# ---------------------------------------------------------------- one of them

# What a face can do. A shape that ends in L or R is only that side's half of it, because nobody smiles evenly.
MORPHS = {
    'blinkL': [('eye-left-closure', 1)], 'blinkR': [('eye-right-closure', 1)],
    'slitL': [('eye-left-slit', 0.7)], 'slitR': [('eye-right-slit', 0.7)],
    'upL': [('eyebrows-left-up', 1), ('eye-left-opened-up', 0.2)], 'upR': [('eyebrows-right-up', 1), ('eye-right-opened-up', 0.2)],
    'downL': [('eyebrows-left-down', 1)], 'downR': [('eyebrows-right-down', 1)],
    'inL': [('eyebrows-left-inner-up', 1)], 'inR': [('eyebrows-right-inner-up', 1)],
    'smileL': [('mouth-corner-puller', 1)], 'smileR': [('mouth-corner-puller', 1)],
    # A smile backwards, mostly. The proper one shows people's teeth.
    'frownL': [('mouth-corner-puller', -0.75), ('mouth-depression-retraction', 0.22), ('mouth-compression', 0.35)], 'frownR': [('mouth-corner-puller', -0.75), ('mouth-depression-retraction', 0.22), ('mouth-compression', 0.35)],
    'grin': [('mouth-upward-retraction', 0.9)],
    'open': [('mouth-open', 0.8), ('mouth-parling', 0.15)], 'part': [('mouth-parling', 0.7)],
    'wide': [('mouth-retraction', 0.8)], 'round': [('mouth-protusion', 0.6), ('mouth-pursing', 0.5)],
    'press': [('mouth-compression', 0.8)], 'teeth': [('mouth-elevation', 0.45), ('mouth-parling', 0.2)],
}


class Maker:
    def __init__(self, core, extra, out):
        self.body = Body(core)
        self.extra, self.out = extra, out
        self.worn = {}
        self.sheets = {}
        os.makedirs(out, exist_ok=True)
        self.landmarks()

    def landmarks(self):
        """Where things are on a face nobody has: MakeHuman's plain one, which every other face is a pushed-about copy of."""
        v = self.body.v
        self.at = {k: v[i] for k, i in dict(tip=294, base=316, lip=343, mouth=467, under=496, brow=227, line=1013).items()}
        self.at.update(eye=self.body.joint(v, 'eye.L____head'), chin=self.body.joint(v, 'special04____head'), jaw=self.body.joint(v, 'jaw____head'), neck=self.body.joint(v, 'neck02____head'))

    def get(self, kind, name, file=None):
        k = (kind, name, file)
        if k not in self.worn:
            self.worn[k] = Worn(self.extra, kind, name, file)
        return self.worn[k]

    # ------------------------------------------------------------ shape

    def make(self, id, who):
        B = self.body
        v0 = B.shape(who)
        pose = stand(B, v0, who)
        posed = pose.move(v0, B.W)
        fits = []
        wear = [w if isinstance(w, dict) else {'name': w} for w in who['wear']]
        for w in wear:
            fits.append(('cloth', self.get('clothes', w['name']), w))
        if who.get('hair'):
            fits.append(('hair', self.get('hair', who['hair']), {}))
        fits += [('eye', self.get('eyes', 'high-poly'), {}), ('lash', self.get('eyelashes', who.get('lash', 'eyelashes01')), {}), ('brow', self.get('eyebrows', who['brow']), {}),
                 ('mouth', self.get('teeth', who.get('teeth', 'teeth_base')), {}), ('mouth', self.get('tongue', 'tongue01'), {})]
        done, rolled = [], np.zeros(len(v0), bool)
        for kind, w, spec in fits:
            W = w.weights(B.W)
            q = w.fit(v0)
            f, ft = w.f, w.ft
            if spec.get('roll'):  # up past the elbow, so the arms come out
                q, keep, bare = self.roll(q, v0, spec['roll'], pose)
                f, ft = f[keep[f].any(1)], ft[keep[f].any(1)]
                rolled |= bare
            if kind == 'hair':  # hair hangs from a head and lies on a back; it doesn't shrug
                n = pose.at['neck02'][1]
                k = np.clip((q[:, 1] - n + 1.0) / 1.3, 0, 1)
                k = k * k * (3 - 2 * k)
                W = np.zeros_like(W)
                W[:, B.names.index('head')], W[:, B.names.index('spine01')] = k, 1 - k
            if kind == 'eye':  # eyes look straight ahead, whatever the head is up to
                left = q[:, 0] > 0
                for s, side in (('L', left), ('R', ~left)):
                    c = pose.at['eye.' + s]
                    q[side] += pose.point('eye.' + s, c) - c
            else:
                q = pose.move(q, W)
            if kind == 'hair' and who.get('fringe'):  # out of their eyes
                e = (pose.point('eye.L', pose.at['eye.L']) + pose.point('eye.R', pose.at['eye.R'])) / 2
                low = e[1] + who['fringe']
                d = low - q[:, 1]
                k = np.clip((0.82 - np.abs(q[:, 0] - e[0])) / 0.2, 0, 1) * np.clip((q[:, 2] - e[2] + 0.1) / 0.2, 0, 1)
                on = (d > 0) & (d < 2.4)
                q[on, 1] += (d * 0.86 * k)[on]
                q[on, 2] += (np.minimum(d, 0.7) * 0.10 * k)[on]
            done.append((kind, w, spec, W, q, f, ft))
        floor = min(d[4][:, 1].min() for d in done if d[0] == 'cloth')
        size = who['tall'] / (posed[:13380, 1].max() - floor)
        feet = (pose.point('foot.L', pose.at['foot.L']) + pose.point('foot.R', pose.at['foot.R'])) / 2
        base = np.array([feet[0], floor, feet[2] + 0.45])
        place = lambda p: (p - base) * size
        self.size, self.place, self.pose = size, place, pose

        hide = np.zeros(len(v0), bool)
        for _, w, _ in fits:
            hide[list(w.hide)] = True
        hide &= ~rolled
        on = (B.group == 'body') & ~hide[B.f].all(1)
        f, ft = self.visible(B.f[on], B.ft[on])
        P = Part('skin', place(posed), f, ft, B.vt, B.W)
        P.kind = 'skin'
        P.JW = reduce_weights(B, P.W)
        whole, _ = triangles(B.f[B.group == 'body'], B.ft[B.group == 'body'])
        P.n = normals(place(posed), whole)[P.src]
        P.morphs = self.moves(P.src, None, B.W, who)
        self.skin_mask(P)
        parts = [P]
        for kind, w, spec, W, p, f, ft in done:
            if kind == 'eye':  # the iris is worked out from the ray that gets to it, so only the outside is wanted
                f, ft = self.outside(w, v0)
            if kind == 'lash' and who['male'] > 0.5:  # the bottom ones are there, but you'd have to be told
                f, ft = f[p[f][:, :, 1].mean(1) > (pose.point('eye.L', pose.at['eye.L'])[1])], ft[p[f][:, :, 1].mean(1) > (pose.point('eye.L', pose.at['eye.L'])[1])]
            if kind == 'mouth' and 'teeth' in w.name:  # nobody has ever seen the backs of them
                t, _ = triangles(f, ft)
                piece = np.zeros(len(p), int)
                piece[t.ravel()] = np.repeat(islands(t, len(p)), 3)
                p = p - (piece[:, None] >= 17) * np.array([0, 0.034, 0])  # the top row, down to where a lip shows it
                m = p[f]
                n = np.cross(m[:, 1] - m[:, 0], m[:, 2] - m[:, 0])
                n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
                far = p[:, 2].max() - m[:, :, 2].mean(1)
                ok = (far < 0.26) & (n[:, 2] + np.abs(n[:, 0]) * 0.6 > -0.35)
                f, ft = f[ok], ft[ok]
            q = Part(w.name, place(p), f, ft, w.vt, W)
            q.kind, q.spec, q.worn = kind, spec, w
            q.JW = reduce_weights(B, q.W)
            if kind in ('lash', 'brow', 'mouth'):
                q.morphs = self.moves(q.src, w, W, who)
            parts.append(q)
        self.tight = who.get('tight', 1.0)
        self.tuck(P, [q for q in parts if q.kind == 'cloth'])
        self.shorten([q for q in parts if q.kind == 'cloth'])
        for q in parts:
            if q.kind == 'hair' and not q.spec.get('strands'):
                self.lift(P, q)
        parts += self.extras(id, who, P, parts, v0)
        self.light(parts)
        core = [OUR.index(n) for n in ('hips', 'waist', 'chest', 'top')]
        collar = place(pose.point('spine01', B.joint(v0, 'spine01____head'))[None])[0, 1] + 0.02
        for p in parts:  # linings, and the shirt behind the bib
            if p.kind == 'cloth':
                p.t = p.t[((np.maximum(p.ao, p.mask[:, 0]) > 0.004) | (p.v[:, 1] > collar) | (~np.isin(p.JW[0], core) & (p.JW[1] > 4)).any(1))[p.t].any(1)]
        joints = [[n, OUR.index(p) if p else -1, *[round(float(x), 5) for x in place(pose.point((theirs or ['head'])[0], B.joint(v0, at)))]] for n, p, at, theirs in OURS]
        head = dict(id=id, side=who.get('stand', {}).get('side', 1), size=round(float(size), 5), tall=round(float(P.v[:, 1].max()), 4), joints=joints)
        head['lids'] = self.lids(P, {s: place(pose.point('eye.' + s, pose.at['eye.' + s])) for s in 'LR'}, 0.155 * size)
        if hasattr(self, 'grip') and who.get('hat'):
            head['grip'] = [round(float(x), 4) for x in self.grip]
        return head, parts

    def roll(self, q, v0, at, pose):
        """Cuts a sleeve off part way down the forearm. Gives where its points go, which are wanted, and what skin that bares."""
        keep, bare, q = np.ones(len(q), bool), np.zeros(len(v0), bool), q.copy()
        for s, x in (('L', 1), ('R', -1)):
            el, wr = pose.at['lowerarm01.' + s], pose.at['wrist.' + s]
            d = wr - el
            t = lambda p: (p - el) @ d / (d @ d)
            far = lambda p: np.linalg.norm(p - el - t(p)[:, None] * d, axis=1) < 0.9
            k = t(q)
            off = (k > at) & far(q)
            keep &= ~off
            q[off] -= ((k[off] - at)[:, None]) * d
            bare |= (t(v0) > at - 0.18) & far(v0) & (v0[:, 0] * x > 0)
        return q, keep, bare

    def moves(self, src, w, W, who):
        B, out = self.body, {}
        for name, list_ in MORPHS.items():
            if name not in who.get('moves', MORPHS):
                continue
            d = sum(B.delta(f'expression/units/{max(who["race"], key=who["race"].get)}/{n}') * k for n, k in list_)
            if w is not None:
                d = (d[w.ref] * w.bary[:, :, None]).sum(1)
            if name[-1] in 'LR':
                x = B.v[:, :1] if w is None else (B.v[w.ref] * w.bary[:, :, None]).sum(1)[:, :1]
                k = np.clip(0.5 + x / 0.5 * (1 if name[-1] == 'L' else -1), 0, 1)
                d = d * (k * k * (3 - 2 * k))
            M = np.einsum('ij,jkl->ikl', W, self.pose.M)
            out[name] = np.einsum('ikl,il->ik', M, d)[src] * self.size
        # Somebody who's going to be four people needs more than one nose.
        for i, face in enumerate(who.get('faces', [])):
            d = sum(B.delta(path) * k for name, k in face.items() for path in B.sides(*name.split('/')))
            if w is not None:
                d = (d[w.ref] * w.bary[:, :, None]).sum(1)
            out[f'who{i}'] = np.einsum('ikl,il->ik', np.einsum('ij,jkl->ikl', W, self.pose.M), d)[src] * self.size
        return out

    def lids(self, P, eyes, r):
        """Where the edges of the lids are across each eye, open, half shut and screwed up: a curve for the top and one for
        the bottom, in balls of an eye from its middle. The light needs to know, or a face stares."""
        out, N = {}, 72
        gx = (np.arange(N) + 0.5) / N * 2 - 1
        X, Y = np.meshgrid(gx, gx)
        ball = np.sqrt(np.clip(1 - X * X - Y * Y, 0, None))
        for s, c in eyes.items():
            rows = []
            for name in (None, 'blink' + s, 'slit' + s):
                v = (P.v + (P.morphs[name] * 0.5 if name else 0) - c) / r
                q = v[P.t]
                q = q[(np.abs(q[..., :2]).min(1) < 1.05).all(1) & (q[..., 2].max(1) > -0.2)]
                deep = np.full((N, N), -9.0)
                for a, b, d in q:
                    x0, y0 = np.clip(((np.minimum(np.minimum(a, b), d)[:2] + 1) / 2 * N - 1).astype(int), 0, N)
                    x1, y1 = np.clip(((np.maximum(np.maximum(a, b), d)[:2] + 1) / 2 * N + 2).astype(int), 0, N)
                    k = (b[0] - a[0]) * (d[1] - a[1]) - (d[0] - a[0]) * (b[1] - a[1])
                    if x1 <= x0 or y1 <= y0 or abs(k) < 1e-12:
                        continue
                    xx, yy = X[y0:y1, x0:x1], Y[y0:y1, x0:x1]
                    w1 = ((xx - a[0]) * (d[1] - a[1]) - (d[0] - a[0]) * (yy - a[1])) / k
                    w2 = ((b[0] - a[0]) * (yy - a[1]) - (xx - a[0]) * (b[1] - a[1])) / k
                    ok = (w1 > -0.02) & (w2 > -0.02) & (w1 + w2 < 1.02)
                    z = np.where(ok, a[2] + w1 * (b[2] - a[2]) + w2 * (d[2] - a[2]), -9)
                    deep[y0:y1, x0:x1] = np.maximum(deep[y0:y1, x0:x1], z)
                seen = (deep < ball) & (X * X + Y * Y < 0.98)
                xs, hi, lo = [], [], []
                for i in np.nonzero(np.abs(gx) < 0.72)[0]:
                    on = np.nonzero(seen[:, i] & (np.abs(gx) < 0.8))[0]
                    if len(on) > 1:
                        xs.append(gx[i])
                        hi.append(gx[on.max()])
                        lo.append(gx[on.min()])
                rows += [[round(float(x), 3) for x in np.polyfit(xs, y, 2)[::-1]] if len(xs) > 8 else None for y in (hi, lo)]
            out[s] = rows
        return out

    def outside(self, w, v0):
        q = w.fit(v0)
        t = w.vt[w.ft].mean(1)
        m = q[w.f].mean(1)
        d = m - np.where(m[:, :1] > 0, self.pose.at['eye.L'], self.pose.at['eye.R'])
        ok = (t[:, 0] > 0.86) & (t[:, 1] < 0.14) & (np.degrees(np.arccos(d[:, 2] / np.linalg.norm(d, axis=1))) < 100)
        return w.f[ok], w.ft[ok]

    def visible(self, f, ft):
        """Only what can be seen: anything still joined to the head or the hands."""
        up = np.arange(13380)

        def find(i):
            while up[i] != i:
                up[i] = up[up[i]]
                i = up[i]
            return i
        for q in f:
            r = find(q[0])
            for k in q[1:]:
                up[find(k)] = r
        root = np.array([find(i) for i in f[:, 0]])
        names, top = self.body.names, np.argmax(self.body.W, 1)
        want = {i for i, b in enumerate(names) if b.startswith(('head', 'finger', 'wrist')) or b == 'neck02'}
        good = set(root[[top[q[0]] in want for q in f]])
        ok = np.array([r in good for r in root])
        return f[ok], ft[ok]

    def skin_mask(self, P):
        """Which skin is wet, which is oily, and which is thin enough for light to come through."""
        q, A = self.body.v[P.src], self.at
        near = lambda c, r: np.exp(-(((q - c) / r) ** 2).sum(1))
        m = (A['lip'] + A['under']) / 2
        wet = np.clip(near(m, [0.24, 0.10, 0.2]) * 1.2, 0, 1) * 0.55
        for x in (1, -1):
            wet = np.maximum(wet, near(A['eye'] * [x, 1, 1] + [0, -0.045, 0.14], [0.17, 0.045, 0.1]) * 0.35)
        oil = np.maximum.reduce([near(A['tip'] + [0, 0.1, 0], [0.16, 0.30, 0.3]), near((A['brow'] + A['line']) / 2, [0.45, 0.35, 0.5]) * 0.8, near(A['chin'] + [0, 0.12, 0.2], [0.2, 0.14, 0.3]) * 0.6]
                                + [near(A['eye'] * [x * 1.2, 1, 1] + [0, -0.28, 0.1], [0.2, 0.16, 0.3]) * 0.7 for x in (1, -1)])
        thin = np.maximum.reduce([near([x * 0.86, 7.15, 0.35], [0.12, 0.32, 0.3]) for x in (1, -1)] + [near([x * 0.13, A['base'][1] + 0.08, A['tip'][2] - 0.12], [0.08, 0.1, 0.12]) * 0.6 for x in (1, -1)])
        lead = np.array(self.body.names)[np.argmax(self.body.W, 1)[P.src]]
        thin = np.maximum(thin, np.char.startswith(lead.astype(str), 'finger') * 0.35)
        P.mask = np.stack([wet, oil, thin], 1)

    def tuck(self, P, cloth):
        """Skin near a collar or a cuff goes in a little, so that it stays inside."""
        for q in cloth:
            c, n = q.v, q.n
            lo, hi = c.min(0) - 0.01, c.max(0) + 0.01
            i = np.nonzero(((P.v > lo) & (P.v < hi)).all(1))[0]
            c, n = c.astype(np.float32), n.astype(np.float32)
            for a in range(0, len(i), 1500):
                k = i[a:a + 1500]
                b = P.v[k].astype(np.float32)
                d = (b * b).sum(1)[:, None] + (c * c).sum(1) - 2 * b @ c.T
                j = d.argmin(1)
                near = d[np.arange(len(k)), j] < 0.016 ** 2
                out = ((P.v[k] - c[j]) * n[j]).sum(1)
                push = np.where(near, np.clip(0.0035 * self.tight + out, 0, 0.012 * self.tight), 0)
                P.v[k] -= P.n[k] * push[:, None]
        # Points that are the same point have to have gone to the same place.
        _, inv = np.unique(P.src, return_inverse=True)
        s, c = np.zeros((inv.max() + 1, 3)), np.bincount(inv)
        np.add.at(s, inv, P.v)
        P.v = (s / c[:, None])[inv]

    def lift(self, P, q, was=None):
        """Hair stays out of the skull, whether it's been squashed by a hat or was only cut a bit close."""
        i = np.nonzero(np.linalg.norm(q.v - was, axis=1) > 1e-5)[0] if was is not None else np.arange(len(q.v))
        j = np.concatenate([[], *[((q.v[i[a:a + 800], None] - P.v[None]) ** 2).sum(2).argmin(1) for a in range(0, len(i), 800)]]).astype(int)
        up = lambda v: ((v[i] - P.v[j]) * P.n[j]).sum(1)
        now = up(q.v)
        want = np.minimum(up(was), 0.0022) if was is not None else np.where(now > -0.004, 0.0018, now)
        q.v[i] += P.n[j] * np.maximum(want - now, 0)[:, None]

    def shorten(self, cloth):
        """Whatever of a boot is well up a trouser leg goes, or it comes out through the shin."""
        legs = np.concatenate([q.v for q in cloth if not q.name.startswith('shoes')])
        for q in cloth:
            if not q.name.startswith('shoes'):
                continue
            high = np.zeros(len(q.v), bool)
            for s in 'LR':
                a = self.place(self.pose.point('foot.' + s, self.pose.at['foot.' + s]))
                near = legs[(np.hypot(legs[:, 0] - a[0], legs[:, 2] - a[2]) < 0.14) & (legs[:, 1] < a[1] + 0.12)]
                i = np.nonzero(np.abs(q.v[:, 0] - a[0]) < 0.12)[0]
                if not len(near) or not len(i):
                    continue
                way = lambda p: np.arctan2(p[:, 0] - a[0], p[:, 2] - a[2])
                off = np.abs((way(q.v[i])[:, None] - way(near)[None] + np.pi) % (2 * np.pi) - np.pi)
                hem = np.where(off < 0.35, near[None, :, 1], 9).min(1)
                high[i] |= q.v[i, 1] > hem + 0.022
            q.t = q.t[~high[q.t].all(1)]

    def light(self, parts):
        solid = [p for p in parts if p.kind in ('skin', 'cloth', 'hair', 'prop')]
        solid = [p for p in solid if not (p.kind == 'hair' and p.spec.get('strands'))]
        shadow = [p for p in solid if not p.name.startswith('hat')]  # a hat comes off, so it only half counts
        spread = lambda list_, k, where=None: np.concatenate([scatter(p.v, p.t if where is None else p.t[(p.v[p.t][:, :, 1] > where).all(1)], k) for p in list_])
        cloud = spread(shadow, 60000)
        neck = parts[0].v[:, 1].max() - 0.30
        fine, hatted = spread(shadow, 900000, neck), spread(shadow + [p for p in solid if p.name.startswith('hat')][:1], 900000, neck) if len(solid) > len(shadow) else None
        mouth = [p for p in parts if p.kind == 'mouth']
        front = max(p.v[:, 2].max() for p in mouth)
        limb = [i for i, n in enumerate(OUR) if n[:-1] in ('arm', 'elbow', 'fore', 'hand') or n[:-2] in FINGERS]
        arms = [np.isin(p.JW[0][:, 0], limb) for p in parts]
        alone = np.concatenate([scatter(p.v, p.t[a[p.t].all(1)], 60000) for p, a in zip(parts, arms) if p in shadow])
        torso = np.concatenate([scatter(p.v, p.t[~a[p.t].any(1)], 60000) for p, a in zip(parts, arms) if p in shadow])
        for p, a in zip(parts, arms):
            p.ao, p.bent = shade(p.v, p.n, torso if p.name == 'apron' else cloud, 0.012)
            if p.kind == 'cloth' and p.name != 'hat':  # how light it'd be with the arm up and out of the way, and whose arm
                free = np.zeros(len(p.v))
                free[~a] = shade(p.v[~a], p.n[~a], torso, 0.012)[0]
                if a.any():
                    free[a] = shade(p.v[a], p.n[a], alone, 0.012)[0]
                side = np.clip(0.5 + p.v[:, 0] / 0.08, 0, 1)
                p.mask = np.stack([free, side, 1 - side], 1)
            if a.any():  # an arm isn't always beside its body, and mustn't look as if it were
                ao, bent = shade(p.v[a], p.n[a], alone, 0.012)
                p.ao[a] = np.maximum(p.ao[a] * 0.35 + ao * 0.65, 0.35)
                b = p.bent[a] * 0.35 + bent * 0.65
                p.bent[a] = b / np.maximum(np.linalg.norm(b, axis=1, keepdims=True), 1e-9)
            if p.kind == 'mouth':  # which can only be seen when it's open, so there's no use asking about it shut
                p.ao = np.clip(0.80 - (front - p.v[:, 2]) * 22, 0.06, 1)
                p.bent = p.n * 0.3 + [0, 0.1, 1.0]
                p.bent /= np.linalg.norm(p.bent, axis=1, keepdims=True)
                continue
            if p.name in ('straw', 'bandage', 'apron'):  # too thin to be in their own way
                least = 0.55 if p.name == 'apron' else 0.7
                k = np.clip((least - p.ao) / 0.3, 0, 1)[:, None]
                p.ao, p.bent = np.maximum(p.ao, least), p.bent * (1 - k) + p.n * k
                continue
            up = p.v[:, 1] > neck + 0.02
            if up.any():
                a, b = shade(p.v[up], p.n[up], fine, 0.0028)
                if hatted is not None and not p.name.startswith('hat'):
                    a2, b2 = shade(p.v[up], p.n[up], hatted, 0.0028)
                    a, b = (a + a2) / 2, b + b2
                p.ao[up] = np.minimum(p.ao[up] + 0.12, 1) * a
                b = b * 0.6 + p.bent[up] * 0.4
                if p.kind == 'hair' and p.spec.get('strands'):
                    p.ao[up] = 0.72 + 0.28 * p.ao[up]
                    b = b * 0.3 + p.n[up] * 0.7
                p.bent[up] = b / np.maximum(np.linalg.norm(b, axis=1, keepdims=True), 1e-9)

    # ------------------------------------------------------------ things on them

    def solid(self, name, s, joint, **more):
        v, u, t, c, m = s.done()
        J = np.zeros((len(v), 4), np.uint8)
        J[:, 0] = OUR.index(joint)
        W = np.zeros((len(v), 4), np.uint8)
        W[:, 0] = 255
        return Part.made(name, 'prop', v, u, t, normals(v, t), (J, W), colour=c, mask=m, **more)

    def soft(self, name, s, near, hips=0.0, arms=True, **more):
        """Something that goes with whatever it's lying against, instead of being fixed to one bone."""
        v, u, t, c, m = s.done()
        q, J, W = np.concatenate([p.v for p in near]), np.concatenate([p.JW[0] for p in near]), np.concatenate([p.JW[1] for p in near]).astype(float)
        if arms is not True:  # it's worn, not held; or it's round one arm and nothing else
            ok = ~np.isin(J[:, 0], [OUR.index(b + s_) for b in ('collar', 'shoulder', 'arm', 'elbow', 'fore', 'hand') for s_ in 'LR']) if not arms else np.isin(J[:, 0], [OUR.index(b + arms) for b in ('arm', 'elbow', 'fore')])
            q, J, W = q[ok], J[ok], W[ok]
        w = np.zeros((len(v), len(OURS)))
        for a in range(0, len(v), 400):
            d = ((v[a:a + 400, None] - q[None]) ** 2).sum(2)
            j = np.argpartition(d, 8, axis=1)[:, :8]
            k = 1 / (np.take_along_axis(d, j, 1) + 1e-5)
            k /= k.sum(1, keepdims=True)
            for b in range(8):
                for e in range(4):
                    np.add.at(w, (np.arange(a, a + len(j)), J[j[:, b], e]), k[:, b] * W[j[:, b], e] / 255)
        if not arms:
            w[:, [i for i, b in enumerate(OUR) if b[:-1] in ('collar', 'shoulder', 'arm', 'elbow', 'fore', 'hand')]] = 0
            w /= np.maximum(w.sum(1, keepdims=True), 1e-9)
            # It hangs across both legs, so it's shared out between them gradually, and it doesn't care about shins.
            legs = [[OUR.index(b + s_) for b in ('thigh', 'shin', 'foot')] for s_ in 'LR']
            both, mid = w[:, legs[0] + legs[1]].sum(1), v[:, 0].mean()
            side = np.clip((v[:, 0] - mid) / 0.30 + 0.5, 0, 1)
            side = side * side * (3 - 2 * side)
            w[:, legs[0] + legs[1]] = 0
            w[:, legs[0][0]], w[:, legs[1][0]] = both * side, both * (1 - side)
        if hips:
            w *= 1 - hips
            w[:, OUR.index('hips')] += hips * (v[:, 1] < self.waist)
            w /= w.sum(1, keepdims=True)
        if arms:
            arms = arms if arms is not True else ''
            for i, b in enumerate(OUR) if arms else ():
                w[:, i] *= b in ('arm' + arms, 'elbow' + arms, 'fore' + arms)
            w /= w.sum(1, keepdims=True)
        top = np.argsort(-w, axis=1)[:, :4]
        k = np.take_along_axis(w, top, 1)
        k = np.round(k / k.sum(1, keepdims=True) * 255).astype(int)
        k[:, 0] += 255 - k.sum(1)
        return Part.made(name, 'prop', v, u, t, normals(v, t), (top.astype(np.uint8), k.astype(np.uint8)), colour=c, mask=m, **more)

    def palm(self, J, s):
        """The middle of a closed hand, and its axes: towards the thumb, out of the palm, along the fingers."""
        wr, index, little, mid = (J(f'{b}.{s}', f'{b}.{s}____head') for b in ('wrist', 'finger2-1', 'finger5-1', 'finger3-1'))
        z = (mid - wr) / np.linalg.norm(mid - wr)
        x = index - little
        x -= z * (x @ z)
        x /= np.linalg.norm(x)
        y = np.cross(z, x) * (1 if s == 'R' else -1)
        return mid, x, y, z

    def extras(self, id, who, P, parts, v0):
        out, B = [], self.body
        J = lambda bone, at: self.place(self.pose.point(bone, B.joint(v0, at)))
        full = self.place(self.pose.move(v0, B.W))
        eyes = [J('eye.L', 'eye.L____head'), J('eye.R', 'eye.R____head')]
        if who.get('hat'):
            kind, *more = who['hat']
            skull = full[:13380][np.abs(B.v[:13380, 0]) < 0.80]
            fit = dict(more[1]) if len(more) > 1 else {}
            over = fit.pop('over', False)  # goes round the hair and doesn't squash it
            if over:
                skull = np.concatenate([skull] + [q.v[q.v[:, 1] > full[227][1]] for q in parts if q.kind == 'hair'])
            H = props.Head(skull, full[227], skull[:, 1].max(), **fit)
            for q in parts:
                if q.kind == 'hair' and not over:
                    was = q.v
                    q.v = H.inside(q.v, slope={'bucket': 0.95, 'sou': 0.75, 'sun': 0.25, 'hard': 0.3, 'fedora': 0.15}.get(kind, 0))
                    self.lift(P, q, was)
            if kind == 'fedora':
                h = self.fedora(H, more[0])
            else:
                h = self.solid('hat', props.HATS[kind](H, **more[0]), 'hat')
            out.append(h)
            # Where a right hand takes hold of it.
            for other, o in who.get('hats', []):
                h.name = f'hat-{kind}'
                out.append(self.solid(f'hat-{other}', props.HATS[other](H, **o), 'hat'))
            front = h.v[(h.v[:, 0] < H.c[0] - H.r[0] * 0.35) & (h.v[:, 2] > H.c[2] + H.r[1] * 0.35) & (h.v[:, 1] < H.y + 0.03)]
            self.grip = front[np.argmax((front - H.c) @ [-0.75, 0, 0.66])]
        for thing in who.get('has', []):
            name, more = thing if isinstance(thing, tuple) else (thing, {})
            if name == 'glasses':
                top = [i for i in range(13380) if B.v[i, 0] > 0.70 and abs(B.v[i, 1] - 7.30) < 0.06 and 0.35 < B.v[i, 2] < 0.62]
                ear = full[top][np.argmax(full[top][:, 1])] + [0.001, 0.002, 0]
                out.append(self.solid('glasses', props.spectacles(eyes, full[134], ear, **more), 'head'))
            if name == 'clip':
                el, wr, mid = J('lowerarm01.L', 'lowerarm01.L____head'), J('wrist.L', 'wrist.L____head'), J('finger3-1.L', 'finger3-1.L____head')
                index, little = J('finger2-1.L', 'finger2-1.L____head'), J('finger5-1.L', 'finger5-1.L____head')
                z = (wr - mid) / np.linalg.norm(wr - mid)  # the top of the page is the far end
                y = np.cross(index - wr, little - wr)
                y = y / np.linalg.norm(y) * np.sign(y[1]) * 0.5 + np.array([-0.05, 0.8, -0.45]) * 0.6  # up, and towards his face
                y -= z * (y @ z)
                y /= np.linalg.norm(y)
                x = np.cross(y, z)
                axis = np.stack([x, y, z], 1)
                thumb = np.sign((index - little) @ x)
                out.append(self.solid('clip', props.clipboard(wr - z * 0.135 + y * more.get('up', 0.031) - x * thumb * 0.066, axis), 'handL'))
            if name == 'brolly':
                k = J('finger3-1.R', 'finger3-1.R____head') * 0.5 + J('finger3-2.R', 'finger3-2.R____head') * 0.5
                k = k + more.get('off', np.array([0.012, 0.0, 0.0]))
                foot = np.array([k[0] - 0.03, 0.0, k[2] + 0.05])
                top = k + (k - foot) / np.linalg.norm(k - foot) * 0.03
                out.append(self.solid('brolly', props.umbrella(top, foot, np.array([0.25, 0, 1.0])), 'handR'))
            if name in ('mug', 'pot', 'lantern', 'swatches'):
                m, x, y, z = self.palm(J, 'L')
                up = np.array([0, 1.0, 0])
                far = np.array([z[0], 0, z[2]]) / np.hypot(z[0], z[2])
                A = np.stack([np.cross(up, far), up, far], 1)
                off = more.get('off', {'mug': (0.0, 0.010, 0.040), 'pot': (0.0, 0.012, 0.040), 'lantern': (0.0, 0.0, 0.016), 'swatches': (0.0, 0.004, 0.012)}[name])
                at = m + x * off[1] + y * off[2] + z * off[0]
                if name == 'lantern':
                    A = np.stack([y, up, np.cross(y, up)], 1)
                    A -= up[:, None] * (up @ A) * [1, 0, 1]
                    A /= np.linalg.norm(A, axis=0)
                if name == 'swatches':  # fanned out for whoever's holding them
                    f = np.array([0.10, 0.42, -0.90]) / np.linalg.norm([0.10, 0.42, -0.90])
                    u_ = up - f * (up @ f)
                    u_ = u_ / np.linalg.norm(u_) + np.array([-0.35, 0, 0])
                    u_ /= np.linalg.norm(u_)
                    A = np.stack([np.cross(u_, f), u_, f], 1)
                out.append(self.solid(name, {'mug': props.mug, 'pot': props.seedling, 'lantern': props.lantern, 'swatches': props.swatches}[name](at, A), 'handL'))
            if name == 'ledger':
                m, x, y, z = self.palm(J, 'L')
                coat = max((q for q in parts if q.kind == 'cloth'), key=lambda q: q.v[:, 1].max())
                core = coat.v[~np.isin(coat.JW[0][:, 0], [OUR.index(b + 'L') for b in ('arm', 'elbow', 'fore', 'hand', 'shoulder')])]
                c = np.array([m[0] + 0.030, m[1] + 0.055, 0])
                front = core[(np.abs(core[:, 0] - c[0]) < 0.10) & (np.abs(core[:, 1] - c[1]) < 0.13)][:, 2].max()
                c[2] = front + 0.020
                f = np.array([0.10, 0.05, 1.0]) / np.linalg.norm([0.10, 0.05, 1.0])
                u_ = np.array([0.16, 1.0, -0.05])
                u_ -= f * (u_ @ f)
                u_ /= np.linalg.norm(u_)
                out.append(self.solid('ledger', props.ledger(c, np.stack([np.cross(u_, f), u_, f], 1)), 'handL'))
                self.book = (c, front)
            if name == 'apron':
                coat = [q for q in parts if q.kind == 'cloth' and not q.name.startswith('shoes')]
                arm = [OUR.index(b + s) for b in ('shoulder', 'arm', 'elbow', 'fore', 'hand') for s in 'LR']
                body_ = [q.v[~np.isin(q.JW[0][:, 0], arm)] for q in coat]
                self.waist = J('spine04', 'spine04____head')[1] + 0.035
                neck = J('neck01', 'neck01____head')
                skin = np.concatenate([P.v] + [q.v for q in coat])
                nor = np.concatenate([P.n] + [q.n for q in coat])

                def round_neck(a, b):
                    """Up from one corner, over the shoulder, round the back of the neck and down to the other."""
                    half = [[0.095, -0.055, 0.05], [0.088, 0.010, 0.0], [0.055, 0.045, -0.055]]
                    s = np.sign(a[0] - b[0])
                    pts = np.array([a, *[neck + np.array(h) * [s, 1, 1] for h in half], neck + [0, 0.052, -0.075], *[neck + np.array(h) * [-s, 1, 1] for h in half[::-1]], b])
                    t = np.linspace(0, len(pts) - 1, 41)
                    q = np.stack([np.interp(t, np.arange(len(pts)), pts[:, k]) for k in range(3)], 1)
                    for _ in range(4):
                        j = ((q[:, None] - skin[None]) ** 2).sum(2).argmin(1)
                        up = ((q - skin[j]) * nor[j]).sum(1)
                        q[1:-1] += (nor[j] * (0.0065 - up)[:, None])[1:-1] * np.where(up < 0.0065, 1, 0.55)[1:-1, None]
                        q[1:-1] = (q[:-2] + 2 * q[1:-1] + q[2:]) / 4
                    return q
                knee = J('lowerleg01.L', 'lowerleg01.L____head')[1]
                ap = props.apron(np.concatenate(body_), None, round_neck, self.waist, knee + 0.02, J('spine01', 'spine01____head')[1] - 0.02)
                out.append(self.soft('apron', ap, coat, 0.10, arms=False))
            if name == 'straw':
                r = np.random.default_rng(12)
                hair = [q for q in parts if q.kind == 'hair']
                hv, hn = np.concatenate([q.v for q in hair]), np.concatenate([q.n for q in hair])
                i = r.choice(np.nonzero(hv[:, 1] > hv[:, 1].max() - 0.13)[0], 17, replace=False)
                hc = hv[i].mean(0) - [0, 0.05, 0]
                nn = hv[i] - hc
                nn /= np.linalg.norm(nn, axis=1, keepdims=True)
                out.append(self.solid('straw', props.straws(hv[i] + nn * 0.004, nn), 'head'))
            if name == 'bandage':
                a, b = J('finger2-2.L', 'finger2-2.L____head'), J('finger2-3.L', 'finger2-3.L____head')
                d = (b - a) / np.linalg.norm(b - a)
                q = P.v[np.abs((P.v - (a + b) / 2) @ d) < np.linalg.norm(b - a) * 0.4]
                q = q[np.linalg.norm(q - (a + b) / 2, axis=1) < 0.017]
                rr = np.linalg.norm(q - a - ((q - a) @ d)[:, None] * d, axis=1)
                mid = q.mean(0)
                out.append(self.solid('bandage', props.bandage([mid - d * 0.013, mid + d * 0.013], float(np.percentile(rr, 90)) + 0.0016), 'indexBL'))
            if name == 'earrings':
                out.append(self.solid('earrings', props.earrings([P.v[np.argmin(((B.v[P.src] - [x * 0.80, 6.985, 0.42]) ** 2).sum(1))] + [x * 0.0015, 0.002, 0] for x in (1, -1)]), 'head'))
            if name == 'medal':
                coat = max((q for q in parts if q.kind == 'cloth'), key=lambda q: q.v[:, 1].max())
                aim = np.array([J('upperarm01.L', 'upperarm01.L____head')[0] * 0.52, J('spine01', 'spine01____head')[1] - 0.005])
                i = np.nonzero(coat.v[:, 2] > coat.v[:, 2].mean())[0]
                i = i[np.argmin(((coat.v[i][:, :2] - aim) ** 2).sum(1))]
                z = coat.n[i] * [0.8, 0.3, 1]
                z /= np.linalg.norm(z)
                x = np.cross([0, 1, 0], z)
                x /= np.linalg.norm(x)
                out.append(self.solid('medal', props.medal(coat.v[i] + z * 0.004, np.stack([x, np.cross(z, x), z], 1)), 'top'))
        for q in parts:
            if q.kind == 'cloth' and q.spec.get('roll'):
                for s in 'LR':
                    el, wr = J('lowerarm01.' + s, 'lowerarm01.' + s + '____head'), J('wrist.' + s, 'wrist.' + s + '____head')
                    d = wr - el
                    ln = np.linalg.norm(d)
                    d /= ln
                    k = (q.v - el) @ d / ln
                    end = q.v[(np.abs(k - q.spec['roll']) < 0.07) & (np.linalg.norm(q.v - el - (k * ln)[:, None] * d, axis=1) < 0.09)]
                    x = np.cross(d, [0, 0, 1])
                    x /= np.linalg.norm(x)
                    y = np.cross(d, x)
                    a = props.rim(28)
                    o = np.cos(a)[:, None] * x + np.sin(a)[:, None] * y
                    e = (end - el) - ((end - el) @ d)[:, None] * d
                    ring = np.array([(e @ w_).max() for w_ in o])
                    lo, hi = q.spec['tone'][0][1:3]
                    out.append(self.soft('cuff' + s, props.cuff(el, wr, ring * 0.98, (props.rgb(lo) * 0.45 + props.rgb(hi) * 0.55), q.spec['roll'] * ln), [q], arms=s))
        for thing in who.get('grows', []):
            out.append(self.grow(P, who, **thing))
        return out

    def fedora(self, H, tone):
        w = self.get('clothes', 'fedora01', 'fedora')
        q = w.fit(self.v_plain if hasattr(self, 'v_plain') else self.body.v)
        # Sit it on this head instead of the one it was made for.
        s = self.body.v[:13380]
        s = s[np.abs(s[:, 0]) < 0.80]
        y0 = self.body.v[227][1] + 0.034 / 0.1 * 0.86
        ring = s[(s[:, 1] > y0) & (s[:, 1] < y0 + 0.3)]
        c = np.array([0, y0, (ring[:, 2].min() + ring[:, 2].max()) / 2])
        r = np.array([ring[:, 0].max(), (ring[:, 2].max() - ring[:, 2].min()) / 2])
        d = q - c
        k = H.r / r
        up = k.mean() * 0.98
        v = np.stack([d[:, 0] * k[0], d[:, 1] * up, d[:, 2] * k[1]], 1)
        v[:, 1] += v[:, 2] * (H.tilt - 0.06)
        v = v * 1.03 + H.c
        p = Part('hat', v, w.f, w.ft, w.vt, np.zeros((len(v), 1)))
        p.kind, p.spec, p.worn = 'cloth', {'name': 'fedora', 'hat': True, **tone}, w
        J = np.zeros((len(p.v), 4), np.uint8)
        J[:, 0] = OUR.index('hat')
        W = np.zeros((len(p.v), 4), np.uint8)
        W[:, 0] = 255
        p.JW = (J, W)
        return p

    # Whiskers and so on: where they are on a plain face, which way they lie.
    def grow(self, P, who, where, n, long, wide, tint=None, seed=1, seg=3, **k):
        r = np.random.default_rng(seed + len(who['face']))
        q, A = self.body.v[P.src], self.at
        x, y, z = q.T
        ax = np.abs(x)
        lip, base = A['lip'][1], A['base'][1]
        if where == 'tash':
            top = base + 0.03 - 0.10 * np.clip(ax / 0.30, 0, 1) ** 1.6
            w = (y < top) & (y > top - 0.115 - 0.02 * ax) & (ax < 0.36) & (z > 1.15)
            way = lambda q: np.stack([np.sign(q[:, 0]) * (0.35 + 2.2 * np.abs(q[:, 0])), np.full(len(q), -0.9), np.full(len(q), 0.35)], 1)
        elif where == 'beard':
            w = self.whiskers(q) > 0.5
            w &= ~((ax < 0.33) & (y > A['under'][1] - 0.01)) & (y > A['chin'][1] - 0.18)
            way = lambda q: np.stack([q[:, 0] * 0.35, np.full(len(q), -1.0), 0.30 + 0 * q[:, 0]], 1)
        elif where == 'fringe':
            w = (np.abs(y - A['line'][1] - 0.02) < 0.13) & (ax < 0.52) & (z > 0.7)
            way = lambda q: np.stack([0.55 + q[:, 0] * 0.6, np.full(len(q), 0.10), np.full(len(q), 0.95)], 1)
        else:  # all over the top
            w = (self.scalp(q) > 0.5) & (y > k.get('above', 0))
            c = np.array([0, 7.35, 0.15])
            way = lambda q: (q - c) / np.linalg.norm(q - c, axis=1, keepdims=True) * [1.25, k.get('up', 0.55), 1.1] + [0, 0, k.get('back', -0.25)]
        ok = w[P.t].all(1)
        t = P.t[ok]
        area = np.linalg.norm(np.cross(P.v[t[:, 1]] - P.v[t[:, 0]], P.v[t[:, 2]] - P.v[t[:, 0]]), axis=1)
        i = r.choice(len(t), n, p=area / area.sum())
        a, b = r.random((2, n))
        a, b = np.where(a + b > 1, 1 - a, a), np.where(a + b > 1, 1 - b, b)
        mix = lambda X: X[t[i, 0]] + (X[t[i, 1]] - X[t[i, 0]]) * a[:, None] + (X[t[i, 2]] - X[t[i, 0]]) * b[:, None]
        root, nn, flat = mix(P.v), mix(P.n), mix(q)
        nn /= np.linalg.norm(nn, axis=1, keepdims=True)
        d = way(flat)
        d /= np.linalg.norm(d, axis=1, keepdims=True)
        d = d + nn * k.get('lift', 0.3) + r.normal(0, k.get('mess', 0.12), (n, 3))
        ln = long * (0.7 + 0.6 * r.random(n))
        V, U, N, T, S = props.locks(root - nn * 0.001, nn, d, ln, wide * (0.7 + 0.6 * r.random(n)), r, seg=seg, **{a: b for a, b in k.items() if a in ('fall', 'curl', 'cols', 'roll', 'flat')})
        own = t[i, 0][S]
        p = Part.made(where, 'hair', V, U, T, N, tuple(x[own] for x in P.JW), spec={'strands': True, 'tint': tint})
        if where not in ('wild', 'fringe'):
            p.morphs = {name: m[own] for name, m in P.morphs.items() if np.abs(m[own]).max() > 1e-4}
            p.src = np.arange(len(V))
        return p

    def whiskers(self, q):
        """How much of a beard would grow at each point of a plain face."""
        A = self.at
        ax, y, z = np.abs(q[:, 0]), q[:, 1], q[:, 2]
        s = lambda a, b, x: np.clip((x - a) / (b - a), 0, 1)
        top = A['base'][1] - 0.02 - 0.28 * np.exp(-((ax - 0.36) / 0.16) ** 2) + 0.55 * s(0.52, 0.78, ax)
        low = A['chin'][1] - 0.42
        k = s(top + 0.05, top - 0.05, y) * s(low - 0.1, low + 0.12, y) * s(0.32, 0.55, z + 0.45 * s(0.6, 0.8, ax))
        lips = np.exp(-((ax / 0.27) ** 4 + ((y - (A['lip'][1] + A['under'][1]) / 2) / 0.125) ** 4))
        return k * (1 - lips) * s(0.80, 0.70, ax) * s(0.50, 0.66, z + 0.35 * s(6.95, 6.6, y))

    def scalp(self, q):
        A = self.at
        ax, y, z = np.abs(q[:, 0]), q[:, 1], q[:, 2]
        s = lambda a, b, x: np.clip((x - a) / (b - a), 0, 1)
        line = np.where(z > 0.75, A['line'][1] - 0.62 * s(0.42, 0.68, ax), np.where(z > 0.42, 7.35 + (z - 0.42) * 0.4, 6.75 - 0.15 * s(0.3, -0.3, z)))
        return s(line - 0.05, line + 0.06, y) * (1 - (ax > 0.80) * (y < 7.5))

    # ------------------------------------------------------------ pictures of them

    def skin_picture(self, who):
        a = 0
        for name, k in who['skin']:
            a = a + lin(load(f'{self.extra}/skins/textures/{name}.png')) * k
        return srgb(a * np.array(who.get('tone', [1, 1, 1])))

    def paint(self, P, sheet, uv, who, seed):
        """What thirty years of weather, breakfast and shaving have done."""
        S = sheet.shape[0]
        r = np.random.default_rng(seed)
        q = self.body.v[P.src]
        where, hit = draw(P.t, uv, np.concatenate([q, P.n], 1), S)
        ok = hit & (where[..., 1] > self.at['neck'][1] - 0.6) & (np.abs(where[..., 0]) < 1.1)
        p = where[ok][:, :3]
        a = lin(sheet)
        c = a[ok]
        A = self.at
        near = lambda c, r: np.exp(-(((p - c) / r) ** 2).sum(1))
        flush = np.maximum.reduce([near(A['tip'], [0.16, 0.16, 0.2])] + [near(A['eye'] * [x * 1.45, 1, 1] + [0, -0.38, 0.05], [0.26, 0.22, 0.4]) * 0.9 for x in (1, -1)] + [near([x * 0.86, 7.15, 0.35], [0.12, 0.3, 0.3]) * 0.8 for x in (1, -1)])
        blot = blur(r.random((S, S)).astype(np.float32), 9)
        blot = (blot - blot.mean()) / blot.std()
        k = who.get('flush', 0.25) * flush * np.clip(1 + 0.35 * blot[ok], 0.2, 2)
        c = c * (1 - k[:, None] * [0.02, 0.30, 0.30])
        c = c * (1 + 0.025 * blot[ok][:, None] * [0.6, 1, 1])
        lips = np.exp(-((np.abs(p[:, 0]) / 0.25) ** 4 + ((p[:, 1] - (A['lip'][1] + A['under'][1]) / 2) / 0.115) ** 4)) * (p[:, 2] > 1.2)
        if who.get('lips'):
            k, col = who['lips']
            l = c.mean(1, keepdims=True) / max(c[lips > 0.5].mean(), 1e-6)
            c = c * (1 - lips[:, None] * k) + lips[:, None] * k * lin(props.rgb(col)) * l
        under = None if who.get('shaved') or not who.get('hair') else (0.9, None)  # what's under a hat, or a thin patch
        for name, f in (('stubble', self.whiskers), ('shaved', self.scalp)):
            if who.get(name) or (name == 'shaved' and under):
                k, col = who.get(name) or under
                dots = blur((r.random((S, S)) > 0.80).astype(np.float32), 0.8) * 2.2
                g = f(p) * k
                if col is None:
                    g = g * np.clip((p[:, 1] - 7.55 + 0.3 * (p[:, 2] < 0.3)) / 0.25, 0, 1) * np.clip((A['line'][1] + 0.05 - p[:, 1] + 2 * (p[:, 2] < 0.8)) / 0.1, 0, 1)
                g = g * np.clip(0.45 + 0.75 * dots[ok], 0, 1.3)
                g = np.clip(g, 0, 0.93)[:, None]
                c = c * (1 - g) + (np.array(who['hairc']) * 0.45 if col is None else lin(props.rgb(col))) * g
        if who.get('brow'):  # an eyebrow has skin under it, and hairs too fine to be worth a triangle
            w = self.get('eyebrows', who['brow'])
            t, u = triangles(w.f, w.ft)
            q, uv_ = w.fit(self.body.v), w.vt
            i = r.integers(0, len(t), 9000)
            a1, b1 = r.random((2, len(i), 1))
            a1, b1 = np.where(a1 + b1 > 1, 1 - a1, a1), np.where(a1 + b1 > 1, 1 - b1, b1)
            mix = lambda X, T: X[T[i, 0]] * (1 - a1 - b1) + X[T[i, 1]] * a1 + X[T[i, 2]] * b1
            at, h = mix(q, t), mix(uv_, u)
            area = np.linalg.norm(np.cross(q[t[i, 1]] - q[t[i, 0]], q[t[i, 2]] - q[t[i, 0]]), axis=1)
            pic = load(f'{self.extra}/eyebrows/{w.name}/{w.name}.png', 512, 'RGBA')[..., 3]
            hair = pic[np.clip(((1 - h[:, 1]) * 512).astype(int), 0, 511), np.clip((h[:, 0] * 512).astype(int), 0, 511)] * area
            at, hair = at[hair > 0], hair[hair > 0]
            j = np.nonzero((p[:, 1] > at[:, 1].min() - 0.1) & (p[:, 1] < at[:, 1].max() + 0.1) & (np.abs(p[:, 0]) < np.abs(at[:, 0]).max() + 0.1) & (p[:, 2] > at[:, 2].min() - 0.15))[0]
            g = np.zeros(len(p))
            for a0 in range(0, len(j), 1500):
                k = j[a0:a0 + 1500]
                g[k] = (np.exp(-((p[k, None, :2] - at[None, :, :2]) ** 2).sum(2) / (2 * 0.021 ** 2)) * hair).sum(1)
            g = np.clip(g / max(np.percentile(g[j], 97), 1e-9), 0, 1)[:, None] * who.get('browk', 0.45)
            c = c * (1 - g) + np.array(who.get('browc') or who['hairc']) * g
        if who.get('scratches'):  # by things with claws, mostly, on the way out of boxes
            n = np.zeros((S, S), np.float32)
            t = P.t[np.isin(np.argmax(self.body.W, 1)[P.src], [i for i, b in enumerate(self.body.names) if b.startswith('lowerarm')])[P.t].all(1)]
            for i in r.choice(len(t), 26):
                at, d = uv[t[i]].mean(0) * [S, -S] + [0, S], uv[t[i, 1]] - uv[t[i, 0]]
                d = np.array([d[0], -d[1]]) / max(np.linalg.norm(d), 1e-9)
                if r.random() < 0.7:
                    d = np.array([d[1], -d[0]])
                bow, long = r.normal(0, 0.12), r.uniform(9, 26)
                for m in range(r.choice([1, 1, 2, 3])):
                    for e in np.linspace(-1, 1, 60):
                        x, y = at + d * e * long + np.array([-d[1], d[0]]) * (m * 4.2 + bow * long * e * e)
                        X, Y = int(x), int(y)
                        if 0 <= X < S and 0 <= Y < S and hit[Y, X]:
                            n[Y, X] = max(n[Y, X], (1 - e * e) * r.uniform(0.6, 1.0))
            n = np.clip(blur(n, 0.6) * 1.7, 0, 1)[..., None] * who['scratches']
            c = c * (1 - n[ok] * [0.10, 0.46, 0.50])
            a = a * (1 - n * [0.10, 0.46, 0.50])
        if who.get('freckles'):
            n = np.zeros((S, S), np.float32)
            for rad, thr in ((1.6, 2.35), (2.6, 2.6)):
                b = blur(r.random((S, S)).astype(np.float32), rad)
                b = (b - b.mean()) / b.std()
                n = np.maximum(n, np.clip((b - thr) * 2.2, 0, 1))
            g = np.maximum.reduce([near(A['eye'] * [x, 1, 1] + [0, -0.22, 0.2], [0.42, 0.30, 0.5]) for x in (1, -1)] + [near(A['line'] - [0, 0.45, 0], [0.7, 0.5, 0.6]) * 0.5]) * who['freckles']
            k = (np.clip(g * 1.4, 0, 1) * n[ok])[:, None]
            c = c * (1 - k * [0.35, 0.55, 0.68])
        if who.get('spots'):
            n = np.zeros((S, S), np.float32)
            for rad, thr in ((3, 2.7), (6, 2.6)):
                b = blur(r.random((S, S)).astype(np.float32), rad)
                b = (b - b.mean()) / b.std()
                n = np.maximum(n, np.clip((b - thr) * 1.5, 0, 1))
            k = (n[ok] * who['spots'])[:, None]
            c = c * (1 - k * [0.25, 0.38, 0.45])
        a[ok] = c
        # The camera's softness, taken back off again.
        out = srgb(a)
        return np.clip(out + (out - blur(out, 1.3)) * who.get('crisp', 0.55), 0, 1)

    def cloth(self, p, id):
        """A garment's own picture in colours of our own, with its shading worked in, and its bumps."""
        w, spec = p.worn, p.spec
        hat = spec.get('hat')
        base = f'{w.dir}/materials/fedora_texture_grey.png' if hat else f'{w.dir}/{w.name}_diffuse.png'
        S = spec.get('size', 512 if hat else 1024)
        a = load(base, S)
        t, u = triangles(w.f, w.ft)
        # What's what: separate pieces first, then patches of the pattern by how high up they're worn.
        if 'tone' in spec:
            piece = islands(t, len(w.ref))
            patch = islands(u, len(w.vt))
            plain = w.fit(self.body.v)[t].mean(1)
            high = np.bincount(patch, plain[:, 1]) / np.bincount(patch)
            rule = np.full(len(t), -1)
            for i, (sel, *_) in enumerate(spec['tone']):
                for s in sel if isinstance(sel, (list, tuple)) else [sel]:
                    if s == 'all':
                        ok = np.ones(len(t), bool)
                    elif isinstance(s, int):
                        ok = piece == s
                    else:
                        cut = float(s[1:])
                        ok = high[patch] > cut if s[0] == '>' else high[patch] <= cut
                    rule[ok & (rule < 0)] = i
            m, hit = draw(np.arange(len(t) * 3).reshape(-1, 3), w.vt[u].reshape(-1, 2), np.repeat(rule, 3)[:, None].astype(np.float32), S)
            m = np.round(bleed(m, hit, 8)[..., 0]).astype(int)
            out = a.copy()
            orange = np.clip((a[..., 0] - a[..., 2] - 0.18) * 5, 0, 1)
            for i, (sel, lo, hi, *more) in enumerate(spec['tone']):
                o = more[0] if more else {}
                on = (m == i)
                l = a @ np.array([0.3, 0.55, 0.15], np.float32)
                if 'keep' in o:
                    dark = np.clip((o['keep'] - l) / 0.08, 0, 1)
                    body = l[on & hit & (dark > 0.5)]
                else:
                    body = l[on & hit]
                p0, p1 = np.percentile(body, [o.get('p0', 4), o.get('p1', 96)])
                x = np.clip((l - p0) / max(p1 - p0, 1e-3), -0.15, 1.2)
                yy, xx = np.mgrid[0:S, 0:S] / S
                badge = blur(sum((((xx >= b[0]) & (xx <= b[2]) & (yy >= b[1]) & (yy <= b[3])).astype(np.float32) for b in o.get('not', [])), np.zeros((S, S), np.float32)), 3)
                if o.get('flat'):  # a plain shirt with a badge on the front: keep the weave, lose the badge
                    soft = (l - blur(l, 3)) * (1 - badge) * (1 - blur(orange, 2))
                    x = np.clip(0.5 + soft / max(soft[on & hit].std(), 1e-3) * 0.06, 0.2, 0.8)
                col = props.rgb(lo) + (props.rgb(hi) - props.rgb(lo)) * x[..., None]
                if self.who.get('dye'):  # how light it is, in red, green or blue for which of three dyes it gets
                    col = np.clip(0.48 + 0.27 * x, 0, 1)[..., None] * np.eye(3)[i]
                    o = {k: v for k, v in o.items() if k not in ('trim', 'dirt')}
                if 'trim' in o:
                    k = blur(orange * (1 - badge) * (blur(orange, 5) > 0.22), 0.7)  # piping, not the odd stray thread
                    col = col * (1 - k[..., None]) + props.rgb(o['trim']) * k[..., None]
                if 'keep' in o:
                    lit = a if 'light' not in o else props.rgb(o['light']) * np.clip(l / 0.82, 0, 1.1)[..., None]
                    col = col * dark[..., None] + lit * (1 - dark[..., None])
                if o.get('dirt'):
                    r = np.random.default_rng(7 + i)
                    d = blur(r.random((S, S)).astype(np.float32), 14) + 0.6 * blur(r.random((S, S)).astype(np.float32), 4) * 0.4
                    d = np.clip(((d - d.mean()) / d.std() - 0.6) * 0.6, 0, 1)
                    col = col * (1 - o['dirt'] * d[..., None] * [0.35, 0.42, 0.5])
                out[on] = col[on]
            a = out
        if not hat and os.path.exists(f'{w.dir}/{w.name}_ao.png'):
            a = srgb(lin(a) * np.clip(load(f'{w.dir}/{w.name}_ao.png', S) * 0.85 + 0.15, 0, 1))
        if self.who.get('dye'):
            return self.shared(f'dye-{w.name}.webp', lambda: a, 80), self.shared(f'{w.name}-n.webp', lambda: self.folds(load(f'{w.dir}/{w.name}_normal.png', S)), 82) if os.path.exists(f'{w.dir}/{w.name}_normal.png') else None, 0
        name = f'{id}-{p.name}.webp'
        n = webp(a, f'{self.out}/{name}', 78)
        bump = None
        f = f'{w.dir}/materials/fedora_normal.png' if hat else f'{w.dir}/{w.name}_normal.png'
        if os.path.exists(f):
            bump = self.shared(f'{"fedora" if hat else w.name}-n.webp', lambda: load(f, S) if hat else self.folds(load(f, S)), 82)
        return name, bump, n

    def folds(self, n):
        """Half of these clothes have creases in the trousers and none at all in the shirt. This gives the shirt some."""
        S = n.shape[0]
        r = np.random.default_rng(4)
        still = blur((np.abs(n[..., :2] - 0.5).max(-1) < 0.012).astype(np.float32), 5)
        k = np.clip((still - 0.9) / 0.1, 0, 1)

        def noise(w, h):
            im = Image.fromarray((r.random((h, w)) * 255).astype(np.uint8)).resize((S, S), Image.BICUBIC)
            return blur(np.asarray(im, np.float32) / 255 - 0.5, 2)
        yy, xx = np.mgrid[0:S, 0:S]
        up = 0
        for w, h, size in ((26, 9, 1.0), (11, 24, 0.8), (50, 20, 0.35)):
            a, b = noise(7, 7) * 0.30 * S, noise(7, 7) * 0.30 * S
            m = noise(w, h)[np.clip(yy + a, 0, S - 1).astype(int), np.clip(xx + b, 0, S - 1).astype(int)]
            up = up + size * (1 - np.abs(m) * 4) ** 3 * np.clip(noise(5, 5) * 3 + 0.45, 0, 1)
        up = blur(up, 3) * k
        gy, gx = np.gradient(up)
        out = np.stack([-gx * 5.0, gy * 5.0, np.ones_like(gx)], -1)
        out = out / np.linalg.norm(out, axis=-1, keepdims=True) * 0.5 + 0.5
        return n * (1 - k[..., None]) + out * k[..., None]

    def shared(self, name, get, q):
        if name not in self.sheets:
            path = f'{self.out}/{name}'
            if not os.path.exists(path) or name in ('props.webp', 'strands.webp'):
                webp(get(), path + f'.{os.getpid()}', q)
                os.replace(path + f'.{os.getpid()}', path)
            self.sheets[name] = os.path.getsize(path)
        return name

    def finish(self, id, who):
        box = Box()
        self.who = who
        head, parts = self.make(id, who)
        for p in parts:
            k = who.get('thin', {}).get('hat' if p.name.startswith('hat') else p.kind)
            if k:
                hand = np.array([OUR[i][:4] in ('hand', 'thum', 'inde', 'midd', 'ring', 'litt') for i in p.JW[0][:, 0]])
                thin(p, k, np.where(np.max([np.abs(m).max(1) for m in p.morphs.values()], 0) > 0.0008, 6.0, 1.0) * np.where(hand, 0.5, 1) if p.morphs else None)
        box.head.update(head)
        total, mats = 0, []
        lum = np.array([0.3, 0.55, 0.15])
        grey = {'grey': who['grey']} if who.get('grey') else {}
        for p in parts:
            m = {'kind': p.kind}
            if p.kind == 'skin':
                lead = np.array(self.body.names)[np.argmax(self.body.W, 1)]
                heady = np.array([n.startswith(('head', 'neck03', 'levator', 'oculi', 'orbic', 'oris', 'risor', 'special', 'temp')) for n in lead])

                def scale(t):
                    i = np.unique(t)
                    return 0.25 if np.mean(p.ao[i]) < 0.06 else 1.0 if heady[p.src[i]].mean() > 0.4 else 0.62
                uv, sheet, k = repack(p.t, p.uvi[p.t], self.body.vt, who.get('sheet', 1024), scale, self.skin_picture(who))
                p.uv = uv[p.uvi]
                sheet = self.paint(p, sheet, p.uv, who, len(id) * 7 + ord(id[1]))
                m['map'] = f'{id}-skin.webp'
                m['set'] = who.get('surface', {})
                total += webp(sheet, f'{self.out}/{m["map"]}', 86)
                print('  skin at', round(k, 2))
            elif p.kind == 'cloth':
                m['map'], bump, n = self.cloth(p, id)
                total += n
                if bump:
                    m['normal'] = bump
                m['set'] = {k: v for k, v in p.spec.items() if k in ('rough', 'shine', 'bump', 'weave')}
            elif p.kind == 'hair':
                if p.spec.get('strands'):
                    m['map'], mean = self.shared('strands.webp', props.strands, 84), 0.5
                else:
                    f = f'{p.worn.dir}/' + [x for x in os.listdir(p.worn.dir) if x.endswith('_diffuse.png')][0]
                    pic = load(f, 1024, 'RGBA')
                    l = pic[..., :3] @ lum
                    mean = float(np.median(l[pic[..., 3] > 0.6]))
                    solid = (pic[..., 3] > 0.35).astype(np.float32)
                    hole = blur(solid, 7) > 0.8  # pinholes, and a few white squares that were left in some of these
                    spot = blur((l > 0.8).astype(np.float32), 2) > 0.02 if mean < 0.3 else hole & False
                    pic = np.dstack([bleed(pic[..., :3], ~spot & (solid > 0), 24), np.where(hole, 1, pic[..., 3])])
                    l = pic[..., :3] @ lum  # the light's ours to put there, so theirs comes off
                    mild = blur(l * solid, 36) / np.maximum(blur(solid, 36), 0.02)
                    pic[..., :3] *= np.clip((mean / np.maximum(mild, 0.01)) ** 0.7, 0.45, 2.2)[..., None]
                    m['map'] = self.shared(f'{p.name}.webp', lambda: np.dstack([bleed(pic[..., :3], pic[..., 3] > 0.35, 10), pic[..., 3]]), 82)
                m['set'] = {'tint': p.spec.get('tint') or who['hairc'], 'gain': round(1 / max(mean, 0.03), 2), 'cut': who.get('cut', 0.35), 'shine': who.get('shine', 1.0), **grey}
            elif p.kind == 'eye':
                m['map'] = self.shared(f'eye-{who["eyes"]}.webp', lambda: load(f'{self.extra}/eyes/materials/{who["eyes"]}_eye.png', 512), 88)
                m['set'] = {'relief': round(1 / (0.155 * head['size']), 3), 'tint': who.get('iris', [1, 1, 1])}
            elif p.kind in ('lash', 'brow'):
                kind = 'eyelashes' if p.kind == 'lash' else 'eyebrows'
                m['kind'] = 'fine'
                m['map'] = self.shared(f'{p.name}.webp', lambda: load(f'{self.extra}/{kind}/{p.name}/{p.name}.png', 512, 'RGBA'), 80)
                m['set'] = {'tint': [0.018, 0.012, 0.009] if p.kind == 'lash' else who.get('browc') or who['hairc'], 'shine': 0.2}
            elif p.kind == 'mouth':
                teeth = 'teeth' in p.name
                m['map'] = self.shared('teeth.webp' if teeth else 'tongue.webp', lambda: load(f'{self.extra}/teeth/materials/teeth.png' if teeth else f'{self.extra}/tongue/tongue01/tongue01_diffuse.png', 512 if teeth else 128), 80)
            elif p.kind == 'prop':
                m['map'] = self.shared('props.webp', lambda: np.dstack([props.stuffs()] * 3), 80)
            mats.append(m)
        for p, m in zip(parts, mats):
            box.part(p, **m)
        n = box.save(f'{self.out}/{id}.bin')
        print('  ' + ', '.join(f'{p.name} {len(p.v)}' for p in parts))
        return {'bin': n, 'pictures': total, 'points': sum(len(p.v) for p in parts), 'triangles': sum(len(p.t) for p in parts)}


def main():
    a = argparse.ArgumentParser()
    a.add_argument('--core', required=True)
    a.add_argument('--extra', required=True)
    a.add_argument('--out', default=os.path.join(HERE, '..', 'people'))
    a.add_argument('who', nargs='*')
    a = a.parse_args()
    from people_cast import CAST, EXTRAS
    m = Maker(a.core, a.extra, a.out)
    for id in a.who or [*CAST, *EXTRAS]:
        print(id, m.finish(id, {**CAST, **EXTRAS}[id]))


if __name__ == '__main__':
    main()
