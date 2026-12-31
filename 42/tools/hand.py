#!/usr/bin/env python3
"""Your own hand, holding the Companion: MakeHuman's (CC0), closed round a box the size of a paperback.

    python3 tools/hand.py --core <makehuman/makehuman/data> --extra <makehuman-data 1.1.1 .../data>

Writes stuff/hand.bin and stuff/hand-c.webp. Everything's in metres, from the middle of the book, facing you.
Only needed again if the book changes size.
"""
import argparse
import os
import sys

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import land
import people as P

W, H, T = 0.196, 0.152, 0.021  # the book
a = argparse.ArgumentParser()
a.add_argument('--core', required=True)
a.add_argument('--extra', required=True)
a.add_argument('--out', default=os.path.join(HERE, '..', 'stuff'))
a = a.parse_args()
unit = lambda v: v / np.linalg.norm(v)

b = P.Body(a.core)
v = b.shape(dict(male=0.6, age=38, race={'caucasian': 0.5, 'african': 0.25, 'asian': 0.25}, muscle=0.5, weight=0.5, height=0.5,
                 face={'armslegs/hand-fingers-distance-decr': 0.7})) * 0.1
at = lambda n, e='head': b.joint(v, b.bones[f'{n}.L'][e])
wrist, k2, k3, k5 = at('wrist'), at('finger2-1'), at('finger3-1'), at('finger5-1')
along, across = unit(k3 - wrist), k5 - k2
across = unit(across - along * (across @ along))
palm = np.cross(along, across)
# Out of the palm is the way the fingers would close.
if (at('finger3-3', 'tail') - k3) @ palm < 0 and (at('finger1-3', 'tail') - wrist) @ palm < 0:
    palm = -palm
if np.linalg.det(np.stack([across, along, palm])) < 0:
    palm = -palm

# Behind the book, reaching up and across it from the bottom left.
up = unit(np.array([0.50, 0.86, 0.0]))
side = np.array([up[1], -up[0], 0.0])
R = np.stack([side, up, [0, 0, 1.0]], 1) @ np.stack([across, along, palm])
v = (v - k3) @ R.T + np.array([-0.030, -0.030, -T / 2 - 0.0165])

p = P.Pose(b, v)
rad = np.pi / 180
X = lambda r: P.turn(r, np.linalg.norm(r)) if np.linalg.norm(r) > 1e-9 else np.eye(3)
j = [b.joint(v, b.bones[f'finger1-{i}.L'][e]) for i, e in ((1, 'head'), (2, 'head'), (3, 'head'), (3, 'tail'))]
bend = np.cross(j[2] - j[1], j[3] - j[2])
bend = unit(bend) if np.linalg.norm(bend) > 1e-7 else side
pad = unit(np.cross(bend, j[3] - j[2]))  # which way the soft side of the thumb faces, at rest
if pad @ side < 0:
    pad = -pad


def thumb(x):
    """Where the thumb's joints get to, three turns down."""
    R1 = X(x[:3])
    R2 = R1 @ X(x[3:6])
    R3 = R2 @ X(x[6:9])
    q1 = j[0] + R1 @ (j[1] - j[0])
    q2 = q1 + R2 @ (j[2] - j[1])
    return q1, q2, q2 + R3 @ (j[3] - j[2]), R3 @ pad, (R1, R2, R3)


def badness(x):
    q1, q2, q3, d, _ = thumb(x)
    front = T / 2
    out = 40 * max(0, q1[0] + W / 2 + 0.009) + 60 * abs(q2[2] - front - 0.0125) + 60 * abs(q3[2] - front - 0.0075) + 30 * abs(q3[0] + W / 2 - 0.017) + 14 * abs(q3[1] - q2[1] - 0.018)
    out += 25 * abs(q2[0] + W / 2 + 0.006) + 1.2 * (1 + d[2])
    return out + 0.10 * (x[:3] ** 2).sum() + 0.35 * (x[3:6] ** 2).sum() + 0.30 * (x[6:9] ** 2).sum()


r = np.random.default_rng(4)
best, x = 1e9, None
for go in range(14):
    y = r.normal(0, 0.5, 9)
    e, step = badness(y), 0.4
    for i in range(6000):
        z = y + r.normal(0, step, 9) * (r.random(9) < 0.4)
        f = badness(z)
        if f < e:
            y, e = z, f
        step = max(0.0015, step * 0.9988)
    if e < best:
        best, x = e, y
print('thumb', round(best, 3), [q.round(3) for q in thumb(x)[:4]])
p.R['wrist.L'] = np.eye(3)
for i, M in enumerate(thumb(x)[4]):
    p.R[f'finger1-{i + 1}.L'] = M
# The rest lie along the back of it, not quite straight.
for f, curl in ((2, 3), (3, 4), (4, 6), (5, 9)):
    for k, share in ((1, -0.3), (2, 1.2), (3, 0.7)):
        p.own(f'finger{f}-{k}.L', P.turn(side, -curl * share * rad))
# The arm comes up from your elbow, which is nearer you than the book is, and lower.
fore = b.joint(v, b.bones['lowerarm01.L']['head']) - b.joint(v, b.bones['wrist.L']['head'])
turn = P.swing(fore, np.array([-0.30, -0.86, 0.30]))
j0 = b.joint(v, b.bones['wrist.L']['head'])
p.R['root'] = turn
p.shift = np.zeros(3)
p.R['wrist.L'] = np.eye(3)
p.solve()
for n in ('metacarpal1', 'metacarpal2', 'metacarpal3', 'metacarpal4'):
    p.R[f'{n}.L'] = np.eye(3)
p.solve()
# Solved from the hip; put the wrist back where it was.
q = p.move(v, b.W) + (j0 - p.point('wrist.L', j0))

names = b.names
hand = b.W[:, [i for i, n in enumerate(names) if n.endswith('.L') and n.startswith(('finger', 'metacarpal', 'wrist'))]].sum(1)
arm = b.W[:, [i for i, n in enumerate(names) if n in ('lowerarm02.L', 'lowerarm01.L')]].sum(1)
wj = p.point('wrist.L', j0) + (j0 - p.point('wrist.L', j0))
dn = unit(np.array([-0.30, -0.86, 0.30]))
near = (q - wj) @ dn < 0.075
keep = [i for i in range(len(b.f)) if b.group[i] == 'body' and (hand + arm)[b.f[i]].min() > 0.5 and near[b.f[i]].all()]
F, FT = b.f[keep], b.ft[keep]
used, F = np.unique(F, return_inverse=True)
F = F.reshape(-1, 4)
V, UV = q[used], b.vt[FT]


def finer(V, F, UV):
    """Once over with Catmull and Clark, so that a knuckle has a curve to it."""
    n, m = len(V), len(F)
    mid = V[F].mean(1)
    E = np.sort(np.stack([F, np.roll(F, -1, 1)], 2).reshape(-1, 2), 1)
    e, inv, count = np.unique(E, axis=0, return_inverse=True, return_counts=True)
    inv = inv.reshape(-1)
    fsum = np.zeros((len(e), 3))
    np.add.at(fsum, inv, np.repeat(mid, 4, 0))
    half = V[e].mean(1)
    edge = np.where((count == 2)[:, None], (V[e].sum(1) + fsum) / 4, half)
    val = np.bincount(F.ravel(), minlength=n)
    fa, ha, hc = np.zeros((n, 3)), np.zeros((n, 3)), np.bincount(e.ravel(), minlength=n)
    np.add.at(fa, F.ravel(), np.repeat(mid, 4, 0))
    np.add.at(ha, e.ravel(), np.repeat(half, 2, 0))
    lip = np.zeros(n, bool)
    lip[e[count == 1].ravel()] = True
    new = (fa / val[:, None] + 2 * ha / hc[:, None] + (val - 3)[:, None] * V) / val[:, None]
    new[lip] = V[lip]
    ed = n + inv.reshape(m, 4)
    c = n + len(e) + np.arange(m)
    um, uc = (UV + np.roll(UV, -1, 1)) / 2, UV.mean(1)
    Q = np.concatenate([np.stack([F[:, i], ed[:, i], c, ed[:, i - 1]], 1) for i in range(4)])
    U = np.concatenate([np.stack([UV[:, i], um[:, i], uc, um[:, i - 1]], 1) for i in range(4)])
    return np.concatenate([new, edge, mid]), Q, U


V, F, UV = finer(V, F, UV)
# Fingers go behind it, whatever they'd like.
through = (V[:, 0] > -0.062) & (np.abs(V[:, 0]) < W / 2 - 0.003) & (np.abs(V[:, 1]) < H / 2 - 0.003) & (V[:, 2] > -T / 2 + 0.002)
V[through, 2] = -T / 2 + 0.002
t = np.concatenate([F[:, [0, 1, 2]], F[:, [0, 2, 3]]])
u = np.concatenate([UV[:, [0, 1, 2]], UV[:, [0, 2, 3]]])
n = P.normals(V, t)
# A corner for each point and place on the picture that goes together.
key, first, inv = np.unique(np.concatenate([t.reshape(-1, 1), np.round(u.reshape(-1, 2) * 16384).astype(int)], 1), axis=0, return_index=True, return_inverse=True)
src, uv, tri = t.reshape(-1)[first], u.reshape(-1, 2)[first], inv.reshape(-1, 3)

# How much light gets to it, with the book in the way.
box = []
for s in range(3):
    size = np.array([W, H, T])
    g = np.stack(np.meshgrid(*[np.arange(-size[k] / 2, size[k] / 2, 0.0014) for k in range(3) if k != s], indexing='ij'), -1).reshape(-1, 2)
    for e in (-1, 1):
        f = np.insert(g, s, e * size[s] / 2, 1)
        box.append(f)
cloud = np.concatenate([P.scatter(V, t, 1.2e6), *box])
open_, _ = P.shade(V, n, cloud, 0.0022, dirs=160)
open_ = np.clip(open_ * 1.08, 0, 1)

# The picture: only the part of the skin that's hand.
sheet = 0
for name, k in (('middleage_lightskinned_male_diffuse', 0.45), ('middleage_darkskinned_female_diffuse', 0.2), ('middleage_lightskinned_female_diffuse', 0.35)):
    sheet = sheet + P.lin(P.load(f'{a.extra}/skins/textures/{name}.png')) * k
S = sheet.shape[0]
lo, hi = uv.min(0) - 3 / S, uv.max(0) + 3 / S
x0, x1, y0, y1 = int(lo[0] * S), int(np.ceil(hi[0] * S)), int((1 - hi[1]) * S), int(np.ceil((1 - lo[1]) * S))
# Fingers are laid out one above another with a lot of nothing between; fold it into something squarer.
crop = sheet[y0:y1, x0:x1]
hgt, wid = crop.shape[:2]
uv2 = np.stack([(uv[:, 0] * S - x0) / wid, 1 - ((1 - uv[:, 1]) * S - y0) / hgt], 1)
big = 2
C = np.asarray(Image.fromarray(land.to8(P.srgb(crop))).resize((wid * big, hgt * big), Image.LANCZOS)).astype(np.float32) / 255
vals, hit = P.draw(tri, uv2, np.concatenate([open_[src][:, None], n[src]], 1), wid * big, hgt * big)
C = P.lin(C)
rnd = np.random.default_rng(9)
blot = P.blur(rnd.random(C.shape[:2]).astype(np.float32), 14)
blot = (blot - blot.mean()) / blot.std()
C = C * (1 + 0.03 * blot[..., None] * [0.5, 1, 1.1])
k = np.clip(vals[..., :1], 0.06, 1)
C = C * np.where(hit[..., None], k ** np.array([0.62, 0.90, 1.0]), 1)
C = P.bleed(np.where(hit[..., None], C, 0), hit, 10)
C = P.srgb(np.clip(C, 0, 1))
C = np.clip(C + (C - P.blur(C, 2.0)) * 0.7, 0, 1)
print('picture', C.shape, P.webp(C, os.path.join(a.out, 'hand-c.webp'), 80))
land.OUT = a.out
# From the top down, like the other shapes: scans.js turns them over with the pictures.
land.bind({'hand': dict(p=V[src], n=n[src], u=np.column_stack([uv2[:, 0], 1 - uv2[:, 1]]), i=tri)}, 'hand.bin')
print('points', len(src), 'triangles', len(tri), 'wrist', wj.round(3), V.min(0).round(3), V.max(0).round(3))
