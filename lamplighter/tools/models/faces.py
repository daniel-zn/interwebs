"""Heads: six people who carried the light. Bones from the shape data, then skin, eyes, lashes, brows and hair."""
import numpy as np
from scipy.spatial import cKDTree
import skin
from human import Human, fbm, noise3, normals, triangles
from pack import Mesh, join, shade
from shapes import EYE, FUR, HAIR, SKIN

both = lambda name, k: {f'{d}/{s}-{name[len(d) + 1:]}': k for d in [name.split('/')[0]] for s in 'lr'}


def shape(**k):
    """Names like nose_hump_incr=.5 (both sides at once for eyes, cheeks and ears) to target files."""
    out = {}
    for name, v in k.items():
        d, rest = name.split('_', 1)
        d = {'eye': 'eyes', 'ear': 'ears'}.get(d, d)
        rest = rest.replace('_', '-')
        if d in ('eyes', 'cheek', 'ears'):
            for s in 'lr':
                out[f'{d}/{s}-{ {"eyes": "eye", "ears": "ear"}.get(d, d)}-{rest}'] = v
        else:
            out[f'{d}/{ {"forehead": "forehead"}.get(d, d)}-{rest}'] = v
    return out


face = lambda **k: {f'expression/units/caucasian/{a.replace("_", "-")}': v for a, v in k.items()}
odd = lambda **k: {f'asym/asym-{a.replace("_", "-")}': v for a, v in k.items()}

CAST = [
    dict(name='keeper', body=dict(male=1, age=.98, muscle=-.35, weight=-.55, race=(0, 0, 1)), tone=(.47, .295, .225), iris=(.10, .15, .17), wrinkles=1.0, spots=1.0,
         shape={**shape(nose_hump_incr=.7, nose_scale_vert_incr=.5, nose_point_down=.5, cheek_inner_decr=.9, cheek_bones_incr=.5, eye_bag_incr=.7, eye_eyefold_down=.5, ear_scale_incr=.6, ear_lobe_incr=.6, chin_prominent_incr=.4, head_scale_horiz_decr=.25, mouth_angles_down=.5, mouth_upperlip_volume_decr=.6, mouth_lowerlip_volume_decr=.5, neck_scale_horiz_decr=.4), **odd(nose_1_l=.4, eye_3_r=.4, jaw_1_l=.4)},
         face=face(eyebrows_left_down=.25, eyebrows_right_down=.15, mouth_compression=.2), hair='sides', beard='whiskers', hue=(.50, .47, .44), stubble=.0),
    dict(name='matron', body=dict(male=0, age=.80, muscle=-.2, weight=.12, race=(0, 0, 1)), tone=(.50, .32, .25), iris=(.075, .10, .055), wrinkles=.75, spots=.6,
         shape={**shape(nose_point_width_incr=.4, nose_curve_concave=.3, cheek_volume_incr=.5, eye_bag_incr=.5, eye_corner2_down=.5, chin_width_incr=.4, mouth_angles_down=.35, neck_double_incr=.4, head_round=.4, mouth_scale_horiz_decr=.3), **odd(eye_4_l=.4, mouth_1_r=.4, cheek_1_l=.3)},
         face=face(eyebrows_left_inner_up=.35, eyebrows_right_inner_up=.3), hair='bun', beard=None, hue=(.20, .175, .16), stubble=0),
    dict(name='stoker', body=dict(male=1, age=.45, muscle=.45, weight=.25, race=(1, 0, 0)), tone=(.115, .058, .038), iris=(.035, .018, .010), wrinkles=.5, spots=.0,
         shape={**shape(nose_scale_horiz_incr=.2, cheek_bones_incr=.4, chin_width_incr=.5, chin_prominent_incr=.3, head_square=.4, forehead_nubian_incr=.3, eye_bag_incr=.2), **odd(brown_1_l=.4, nose_2_r=.3, jaw_2_r=.3)},
         face=face(eyebrows_left_down=.2, eyebrows_right_down=.35), hair='short', beard='full', hue=(.012, .010, .009), stubble=.5),
    dict(name='girl', body=dict(male=0, age=.10, muscle=-.2, weight=-.35, race=(0, .85, .15)), tone=(.52, .345, .255), iris=(.040, .022, .013), wrinkles=.12, spots=.15,
         shape={**shape(head_oval=.5, cheek_bones_incr=.35, nose_scale_vert_decr=.2, mouth_scale_horiz_decr=.2, eye_scale_incr=.25, chin_width_decr=.3, neck_scale_horiz_decr=.2), **odd(eye_1_r=.35, mouth_2_l=.3, brown_2_r=.3)},
         face=face(eye_left_opened_up=.25, eye_right_opened_up=.25), hair='bun', beard=None, hue=(.010, .008, .008), stubble=0),
    dict(name='widow', body=dict(male=0, age=1.0, muscle=-.5, weight=-.8, race=(.12, 0, .88)), tone=(.44, .275, .205), iris=(.13, .16, .17), wrinkles=1.0, spots=.9,
         shape={**shape(nose_hump_incr=.45, nose_point_down=.35, nose_scale_depth_incr=.3, cheek_inner_decr=1.0, cheek_bones_incr=.7, eye_push1_in=.6, eye_bag_incr=.8, eye_eyefold_down=.35, mouth_upperlip_volume_decr=.8, mouth_lowerlip_volume_decr=.7, chin_prognathism_incr=.3, head_scale_horiz_decr=.3, neck_scale_horiz_decr=.5, chin_prominent_incr=.3), **odd(eye_6_l=.4, jaw_3_r=.4, cheek_2_r=.4)},
         face=face(mouth_compression=.35, eyebrows_left_up=.2), hair='bun', beard=None, hue=(.58, .55, .52), stubble=0),
    dict(name='lad', body=dict(male=1, age=.12, muscle=.0, weight=-.35, race=(.1, .1, .8)), tone=(.52, .335, .255), iris=(.050, .075, .045), wrinkles=.15, spots=.2,
         shape={**shape(nose_scale_vert_incr=.25, nose_point_up=.3, ear_wing_incr=.6, cheek_volume_decr=.3, chin_width_decr=.2, head_rectangular=.3, mouth_lowerlip_volume_incr=.2), **odd(ear_2_l=.5, eye_2_l=.3, nose_3_l=.3)},
         face=face(eyebrows_left_inner_up=.3, eyebrows_right_inner_up=.35, mouth_part_later=.12), hair='short', beard=None, hue=(.060, .032, .018), stubble=.25),
]


def sphere_fit(p):
    a = np.hstack([2 * p, np.ones((len(p), 1))])
    s = np.linalg.lstsq(a, (p ** 2).sum(1), rcond=None)[0]
    return s[:3], np.sqrt(s[3] + s[:3] @ s[:3])


class Strands:
    def __init__(self, points=6):
        self.k, self.p, self.w, self.c = points, [], [], []

    def add(self, p, w, c):
        """p: (n, any, 3) resampled to the same number of points each."""
        if p.shape[1] != self.k:
            t = np.linspace(0, p.shape[1] - 1, self.k)
            i = np.minimum(t.astype(int), p.shape[1] - 2)
            p = p[:, i] + (p[:, i + 1] - p[:, i]) * (t - i)[None, :, None]
        self.p.append(p), self.w.append(np.broadcast_to(w, (len(p),)).copy()), self.c.append(np.broadcast_to(c, (len(p), 3)).copy())

    def all(self):
        return np.concatenate(self.p), np.concatenate(self.w), np.concatenate(self.c)


def scatter(v, f, weight, count, rng):
    """Random spots on triangles, more where weight is: (triangle's corners, how much of each)."""
    area = np.linalg.norm(np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]), axis=1) * weight[f].mean(1)
    if area.sum() <= 0:
        return np.zeros((0, 3), int), np.zeros((0, 3))
    t = rng.choice(len(f), count, p=area / area.sum())
    a, b = rng.random(count), rng.random(count)
    s = a + b > 1
    a[s], b[s] = 1 - a[s], 1 - b[s]
    return f[t], np.stack([1 - a - b, a, b], 1)


def comb(root, normal, way, length, tree, tn, rng, steps=9, lift=.3, fall=.25, clear=.0012, wild=.15, curl=0.0, stay=None):
    """Hairs grown from roots, laid along the skin the way a comb would, falling, never through it. way: a direction for
    each, or a function of where it has got to."""
    n = len(root)
    d0 = way(root) if callable(way) else way
    if callable(way):
        d0 = d0 - normal * np.minimum(0, (d0 * normal).sum(1))[:, None]
    side = rng.normal(size=(n, 3)) * wild
    d = d0 + normal * (lift * (.4 + rng.random(n)))[:, None] + side
    d /= np.linalg.norm(d, axis=1, keepdims=True)
    step = (np.broadcast_to(length, (n,)) / (steps - 1))[:, None]
    keep = clear * (.3 + 1.7 * rng.random(n) ** 1.5)[:, None]
    p, out = root.copy(), [root.copy()]
    ph = rng.random(n) * 6.28
    for s in range(1, steps):
        q = p + d * step
        near, i = tree.query(q)
        gap = ((q - tree.data[i]) * tn[i]).sum(1)
        push = np.maximum(0, keep[:, 0] * min(1, s / 2) - gap)
        q = q + tn[i] * push[:, None]
        if stay is not None:  # tied back, so held to the head
            q = q - tn[i] * np.maximum(0, gap - stay * (.4 + .6 * keep[:, 0] / keep.max()))[:, None]
        nd = q - p
        nd /= np.maximum(np.linalg.norm(nd, axis=1, keepdims=True), 1e-9)
        w = way(q) if callable(way) else way
        if callable(way):  # along the skin, not into it
            w = w - tn[i] * np.minimum(0, (w * tn[i]).sum(1))[:, None]
            w /= np.maximum(np.linalg.norm(w, axis=1, keepdims=True), 1e-6)
        d = nd * .7 + w * .3 + side * .25 + np.array([0, -fall, 0]) * .3
        if curl:
            e = np.cross(nd, [0.3, 1, .2])
            d += curl * (e * np.sin(ph + s * 2.1)[:, None] + np.cross(nd, e) * np.cos(ph + s * 2.1)[:, None])
        d /= np.linalg.norm(d, axis=1, keepdims=True)
        out.append(q)
        p = q
    return np.stack(out, 1)


def head(who, levels=1, seed=0, thick=1.0):
    """One head and neck, where it stands on its body: skin and eyes, and hairs. Also the Human."""
    rng = np.random.default_rng(100 + seed)
    h = Human(details={**who['shape'], **who['face']}, **who['body'])
    W, names = h.bind()
    up = [i for i, b in enumerate(names) if b.startswith(('head', 'jaw', 'neck', 'oris', 'orbi', 'levator', 'oculi', 'special', 'risorius', 'temporalis', 'tongue'))]
    w = np.asarray(W[:, up].sum(1)).ravel()
    turn = np.asarray(W[:, [i for i in up if not names[i].startswith(('neck01', 'neck02'))]].sum(1)).ravel()
    body = h.groups['body']
    f = h.faces[body]
    base = h.head('neck01')[1]
    uv, ft = skin.layout()
    # Not the inside of the mouth.
    out = uv[ft[body]].mean(1)
    inside = (out[:, 0] > .745) & (out[:, 1] < .15) | (out[:, 0] < .16) & (out[:, 1] > .54) & (out[:, 1] < .64)
    keep = (h.v[f][:, :, 1].mean(1) > base - .045) & (np.abs(h.v[f][:, :, 0]).mean(1) < .115) & ~inside
    used, S, vi, puv, tri = skin.corners(h, body[keep], levels, False)
    know = skin.Head()
    plain = S @ know.h.v[used]
    v = S @ h.v[used]
    whole = np.stack([vi[tri[:, k]] for k in range(3)], 1)
    n = normals(v, whole)
    k = know(plain, normals(plain, whole))
    k['spots'] = k['spots'] * who['spots']
    k['under'] = k['under'] * (.4 + .6 * who['wrinkles'])
    tone = np.array(who['tone'])
    c = skin.colour(k, tone)
    q = plain * 1000 - [0, know.eye[1], know.eye[2]]
    x, y, z, ex = np.abs(q[:, 0]), q[:, 1], q[:, 2], know.eye[0]
    my = know.mouth[1] - know.eye[1]
    pn = normals(plain, whole)
    step, bump = skin.step, skin.bump
    lips = k['mouth']
    # Where hair grows.
    ear = step(62, 68, x) * step(24, 16, np.abs(y + 13)) * step(-62, -50, z) * step(-14, -22, z)
    line = 52 + 10 * np.cos(x * .03) - 20 * step(40, 62, x)   # the hairline
    scalp = np.maximum(step(line - 4, line + 6, y), step(-34, -46, z) * step(-92, -76, y + .35 * (z + 60))) * (1 - ear)
    burn = step(58, 64, x) * step(-14, -20, z) * step(-44, -34, z) * step(-32, -20, y) * step(60, 40, y)
    scalp = np.maximum(scalp, burn * .8) * (1 - ear)
    lipline = np.hypot(x / 27, (y - my) / 10.5)
    tash = step(31, 25, x) * step(my + 5, my + 8, y) * step(my + 24, my + 19, y + .12 * x) * step(-20, -5, z)
    jaw = step(my + 4 + .92 * np.maximum(0, x - 27) - 5, my - 6 + .92 * np.maximum(0, x - 27) - 5, y) * step(my - 66, my - 52, y + .55 * np.minimum(0, z)) * step(-52, -40, z)
    jaw = np.maximum(jaw, step(48, 58, x) * step(-52, -44, z) * step(-10, -20, z) * step(-4, -14, y) * step(my - 40, my - 25, y)) * (1 - step(1.35, 1.1, lipline))
    chops = jaw * step(24, 36, x)
    c *= 1 - .35 * who['stubble'] * np.maximum(jaw, tash)[:, None] * [[.9, .75, .55]]
    under = np.array(who['hue']) * .55 + tone * .1
    if who['hair'] != 'none':
        c = c + (under - c) * (scalp * .85)[:, None]
    brow_y = 15.5 + 5.5 * np.sin(np.clip((x - ex + 18) / 44, 0, 1) * np.pi * .8) - 3.2 * step(ex + 10, ex + 26, x)
    thin = 1.0 if who['body']['male'] else 1.7
    brow = step(4.4, 1.6, thin * np.abs(y - brow_y) * (1 + .5 * step(ex + 4, ex + 24, x))) * step(ex - 21, ex - 15, x) * step(ex + 25, ex + 17, x) * step(-30, -10, z)
    c = c + (under - c) * (brow * .45)[:, None]
    tree, hairs = cKDTree(v), Strands(6)
    hue = np.array(who['hue'])
    shade_of = lambda n, spread=.35: hue * np.exp(rng.normal(size=(n, 1)) * spread) + rng.normal(size=(n, 1)) * .01 * hue.mean()

    def plant(mask, count, way, length, width, spread=.35, **style):
        fi, b = scatter(v, whole, mask, count, rng)
        r, m, p0 = [(a[fi] * b[:, :, None]).sum(1) for a in (v, n, q)]
        L = length(p0) if callable(length) else length
        L = L * (.65 + .55 * rng.random(len(r)))
        face = style.pop('face', True)
        s = comb(r - m * .0004, m, way(p0), L, tree, n, rng, **style)
        if not face:   # nothing hangs over the eyes
            a = (s - [0, *h.head('eye.R')[1:]]) * 1000
            ok = ~((np.abs(a[..., 0]) < 56) & (a[..., 2] > -42) & (a[..., 1] < 34)).any(1)
            s, r = s[ok], r[ok]
        hairs.add(s, width * thick * (.7 + .6 * rng.random(len(r))), np.clip(shade_of(len(r), spread), 0, 1))

    unit = lambda a: a / np.maximum(np.linalg.norm(a, axis=1, keepdims=True), 1e-9)
    # Brows.
    plant(brow, 380 if who['body']['male'] else 240, lambda p: unit(np.stack([np.sign(p[:, 0]) * (.35 + .9 * skin.step(ex - 16, ex + 6, np.abs(p[:, 0]))), 1.0 - 1.1 * skin.step(ex - 14, ex + 12, np.abs(p[:, 0])), np.full(len(p), .12)], 1)), .0080 if who['body']['male'] else .0058, .00019, lift=.35, wild=.18, clear=.0008, fall=.0)
    if who['hair'] == 'bun':
        eye = h.head('eye.R')
        knot = np.array([0, eye[1] - .008, v[:, 2].min() - .012])
        top = np.array([0, eye[1] + .075, eye[2] - .10])
        flow = lambda p: unit(unit(knot - p) + np.array([0, .16, 0]))
        fi, b = scatter(v, whole, scalp * step(line + 24, line + 8, y), 6400, rng)
        r, m = [(a[fi] * b[:, :, None]).sum(1) for a in (v, n)]
        L = np.linalg.norm(knot - r, axis=1) * 1.18 + .01
        hairs.add(comb(r - m * .0004, m, flow, L, tree, n, rng, steps=14, lift=.25, fall=0, wild=.05, clear=.0036, stay=.0065), .00040 * thick * (.7 + .6 * rng.random(len(r))), np.clip(shade_of(len(r), .28), 0, 1))
        # The knot, wound round itself.
        m = 1100
        t0, turnn, rad = rng.random(m) * 6.283, .9 + rng.random(m) * 1.2, rng.random(m) ** .6
        tt = t0[:, None] + turnn[:, None] * np.linspace(0, 1, 6)[None]
        tilt = (rng.random(m) - .5) * 2.2
        rr = .0145 + .0135 * np.cos(tilt)
        px, py = np.cos(tt) * rr[:, None], np.sin(tt) * rr[:, None]
        pz = np.repeat((.016 * np.sin(tilt) * 1.0)[:, None], 6, 1) + .002 * np.sin(tt * 3 + rad[:, None] * 9)
        hairs.add(np.stack([px, py, -pz], -1) + knot + [0, 0, -.004], .00075 * thick, np.clip(shade_of(m, .25), 0, 1))
        # What has come loose.
        plant(step(-4, 6, y - line + 10) * step(line + 22, line + 8, y) * step(20, 50, x) * (1 - ear), 90, lambda p: np.tile([0, -1., -.25], (len(p), 1)) + np.sign(p[:, :1]) * [.12, 0, 0], .075, .00025, lift=.5, wild=.25, fall=.7, clear=.006, face=False)
    elif who['hair'] in ('sides', 'short'):
        long = .036 if who['hair'] == 'short' else .052
        way = lambda p: unit(np.stack([np.sign(p[:, 0]) * .12 * (1 - skin.step(-60, -90, p[:, 2])), -.55 - .5 * skin.step(-30, -80, p[:, 2]), -.8 + .5 * skin.step(-60, -100, p[:, 2])], 1))
        plant(scalp * step(line + 26, line + 8, y), 6200, way, long, .00042, lift=.5 if who['hair'] == 'short' else .8, wild=.16 if who['body']['race'][0] < .5 else .5, fall=.35, clear=.0045, curl=.0 if who['body']['race'][0] < .5 else .8, face=False)
    if who['beard']:
        full = who['beard'] == 'full'
        down = lambda p: unit(np.stack([np.sign(p[:, 0]) * (.35 if full else .5) * skin.step(4, 40, np.abs(p[:, 0])), np.full(len(p), -1.), .25 + .3 * skin.step(-20, 10, p[:, 2])], 1))
        plant(jaw if full else np.maximum(chops, step(my + 2, my - 8, y) * 0), 4600 if full else 3000, down, (lambda p: .020 + .012 * skin.step(my + 10, my - 30, p[:, 1])) if full else (lambda p: .026 + .012 * skin.step(my + 25, my - 10, p[:, 1])), .00038, spread=.45, lift=.75, wild=.3, fall=.5, clear=.003, curl=.35 if full else .2)
        plant(tash, 1700, lambda p: unit(np.stack([np.sign(p[:, 0]) * (.25 + 1.0 * skin.step(3, 24, np.abs(p[:, 0]))), np.full(len(p), -.8), np.full(len(p), .35)], 1)), .017 if full else .024, .00033, spread=.45, lift=.5, wild=.2, fall=.5, clear=.002)
    # Lashes.
    for side in 'lr':
        for j, (lid, m, L) in enumerate((('1', 70, .92), ('2', 34, .5))):
            quads = h.faces[h.groups[f'helper-{side}-eyelashes-{lid}']]
            centre, _ = sphere_fit(h.v[h.verts(f'helper-{side}-eye')])
            dist = np.linalg.norm(h.v - centre, axis=1)
            t = rng.integers(0, len(quads), m)
            a = rng.random(m)
            qd = quads[t]
            order = np.argsort(dist[qd], axis=1)
            root = np.take_along_axis(qd, order[:, :2], 1)
            tip = np.take_along_axis(qd, order[:, 2:], 1)
            near = np.linalg.norm(h.v[root[:, 0]] - h.v[tip[:, 0]], axis=1) < np.linalg.norm(h.v[root[:, 0]] - h.v[tip[:, 1]], axis=1)
            tip = np.where(near[:, None], tip, tip[:, ::-1])
            r = h.v[root[:, 0]] * (1 - a)[:, None] + h.v[root[:, 1]] * a[:, None]
            e = h.v[tip[:, 0]] * (1 - a)[:, None] + h.v[tip[:, 1]] * a[:, None]
            e = r + (e - r) / np.maximum(np.linalg.norm(e - r, axis=1, keepdims=True), 1e-6) * (.0070 * L * (.7 + .5 * rng.random(m)) * (1 if not who['body']['male'] else .8))[:, None]
            s = np.linspace(0, 1, 6)[None, :, None]
            bend = np.array([0, (.0022 if j == 0 else -.0012), 0])
            hairs.add(r[:, None] * (1 - s) + e[:, None] * s - bend * np.sin(np.pi * s) * 1.0 + bend * s, .00007 * (1.25 if not who['body']['male'] else 1.), np.minimum(hue * .25, .03) + .006)
    skin_mesh = Mesh(v[vi], tri, SKIN, n[vi], np.clip(c, 0, 1)[vi], uv=puv, r=np.zeros((len(vi), 4)))
    rise = S @ turn[used]
    # Eyes.
    eyes = []
    for side in 'lr':
        centre, r = sphere_fit(h.v[h.verts(f'helper-{side}-eye')])
        th, ph = np.meshgrid(np.linspace(0, 1.45, 11), np.linspace(0, 2 * np.pi, 25)[:-1], indexing='ij')
        d = np.stack([np.sin(th) * np.cos(ph), np.sin(th) * np.sin(ph), np.cos(th)], -1)
        from cloth import tube
        ev, ef = tube(d)
        eyes.append(Mesh(centre + ev * r * .985, triangles(ef), EYE, ev, who['iris']))
    return dict(human=h, skin=skin_mesh, rise=rise[vi], eyes=join(*eyes), hairs=hairs, wrinkles=who['wrinkles'], plain=q[vi], vertex=(v, whole, n), eye=h.head('eye.R'))


def ribbons(p, w, c, eye):
    """Hairs as strips facing one place, for looking at in Blender."""
    t = np.gradient(p, axis=1)
    s = np.cross(t, eye - p)
    s /= np.maximum(np.linalg.norm(s, axis=-1, keepdims=True), 1e-12)
    k = p.shape[1]
    ww = (w[:, None] * (1 - .6 * np.linspace(0, 1, k) ** 2))[..., None]
    v = np.stack([p - s * ww, p + s * ww], 2).reshape(-1, 3)
    i = np.arange(len(p))[:, None] * 2 * k + np.arange(k - 1)[None] * 2
    f = np.stack([i, i + 1, i + 3, i + 2], -1).reshape(-1, 4)
    return v, f, np.repeat(c, 2 * k, 0)


if __name__ == '__main__':
    import sys
    from concurrent.futures import ProcessPoolExecutor
    def one(i):
        o = head(CAST[i], seed=i)
        m = join(o['skin'], o['eyes'])
        p, w, c = o['hairs'].all()
        shade(m, rays=48, reach=.06, lift=.0005)
        eye = o['eye'] * [0, 1, 1]
        cam = eye + [.18, .02, .72]
        hv, hf, hc = ribbons(p, w, c, cam)
        col = m.c.copy()
        e = m.m == EYE
        # A stand-in for what the shader does.
        g = np.array([.18, .02, .72]) / np.linalg.norm([.18, .02, .72])
        a = np.arccos(np.clip(m.n @ g, -1, 1))
        col[e] = np.where((a < .16)[:, None], .003, np.where((a < .5)[:, None], np.array(CAST[i]['iris']), .5))[e]
        np.savez(f'{sys.argv[1]}/head{i}.npz', v=m.v, f=np.hstack([m.f, m.f[:, 2:]]), c=col * (.3 + .7 * m.a[:, None]))
        np.savez(f'{sys.argv[1]}/hair{i}.npz', v=hv, f=hf, c=hc)
        return i, len(m.f), len(p), cam.tolist(), eye.tolist()
    which = [int(x) for x in sys.argv[2:]] or range(6)
    for i in which:
        print(one(i))
