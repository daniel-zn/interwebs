"""Cut the yard's surfaces out of photographs of real ones.

    python3 -I tools/surfaces.py <folder of scans> <where to put them> [name ...]

The scans are Poly Haven's (CC0): steel pipes, a painted box, guttering, a concrete barrier, telegraph
poles. Each surface comes out as one grey sheet of six squares, because WebP blurs colour but not grey:

    tone  wear  rough
    nx    ny    hollow

`tone` is how light it is next to its usual colour (half is the same), so the game can paint it any colour
it likes. `wear` is where the top layer has gone. The deck is the exception: it keeps its own colours.
"""
import glob
import sys

import numpy as np
from PIL import Image

SCANS, OUT = sys.argv[1], sys.argv[2]
ONLY = sys.argv[3:]
N = 1024
PIPES = (80, 950, 1370, 1290), (80, 1322, 1370, 1700)
rnd = np.random.default_rng(42)


def scan(name, box=None):
    """Colour (linear), normal x and y, roughness and hollows of part of a scan: h x w x 7."""
    def get(kind):
        f = glob.glob(f'{SCANS}/**/2k/textures/{name}_{kind}_2k.*', recursive=True)[0]
        im = Image.open(f).convert('RGB')
        return np.asarray(im.crop(box) if box else im, np.float32) / 255
    d, n, a = get('diff'), get('nor_gl'), get('arm')
    lin = np.where(d <= 0.04045, d / 12.92, ((d + 0.055) / 1.055) ** 2.4)
    return np.concatenate([lin, n[..., :2] * 2 - 1, a[..., 1:2], a[..., :1]], -1)


def lum(c):
    return c[..., 0] * 0.2126 + c[..., 1] * 0.7152 + c[..., 2] * 0.0722


def blur(a, s):
    """A soft average that wraps round."""
    h, w = a.shape[:2]
    fy, fx = np.fft.fftfreq(h)[:, None], np.fft.rfftfreq(w)[None]
    k = np.exp(-2 * (np.pi * s) ** 2 * (fx ** 2 + fy ** 2))
    if a.ndim == 3:
        return np.stack([np.fft.irfft2(np.fft.rfft2(a[..., i]) * k, (h, w)) for i in range(a.shape[-1])], -1).astype(np.float32)
    return np.fft.irfft2(np.fft.rfft2(a) * k, (h, w)).astype(np.float32)


def noise(size, s, seed=0):
    v = blur(np.random.default_rng(seed).standard_normal((size, size)).astype(np.float32), s)
    return v / (np.abs(v).max() + 1e-9)


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def flatten(p, s):
    """Take out the slow changes of brightness that would give a repeat away."""
    q = np.pad(p[..., :3], ((s, s), (s, s), (0, 0)), 'reflect')
    m = blur(q, s / 2)[s:-s, s:-s]
    p = p.copy()
    p[..., :3] *= np.median(p[..., :3], (0, 1)) / np.maximum(m, 1e-3) * 0.75 + 0.25
    # And the shape of whatever it was wrapped round.
    p[..., 3:5] -= blur(np.pad(p[..., 3:5], ((s, s), (s, s), (0, 0)), 'reflect'), s / 3)[s:-s, s:-s]
    return p


def quilt(patches, size=N, cell=(300, 420), soft=26, turn=False, tries=3, seed=1):
    """Cover a square with ragged pieces of the patches, so that it repeats and nobody can see where."""
    r = np.random.default_rng(seed)
    # Lean out of it: a scan that's a degree off level shows up as a tile once it's lit.
    patches = [p.copy() for p in patches]
    for p in patches:
        p[..., 3:5] -= p[..., 3:5].mean((0, 1))
    # Start with one of them folded back and forth like a map, which has no edges.
    p = max(patches, key=lambda p: min(p.shape[:2]))
    def fold(n):
        k = 1
        while size / (2 * k) > n - 1:
            k += 1
        t = np.arange(size) * k % size
        return np.minimum((np.abs(t - size / 2) / k).round().astype(int), n - 1), np.where(t < size / 2, -1, 1)
    (iy, fy), (ix, fx) = fold(p.shape[0]), fold(p.shape[1])
    out = p[np.ix_(iy, ix)].astype(np.float32)
    out[..., 3] *= fx[None]
    out[..., 4] *= fy[:, None]
    done = np.zeros((size, size), np.float32)
    rag = noise(size, 14, seed) * 60 + noise(size, 5, seed + 1) * 14
    spots = [(x, y) for y in range(0, size, 170) for x in range(0, size, 170)]
    r.shuffle(spots)
    for sx, sy in spots * tries:
        if done[sy, sx] > 0.98 and r.random() < 0.7:
            continue
        p = patches[r.integers(len(patches))]
        if turn and r.random() < 0.5:
            p = p[::-1, ::-1].copy()
            p[..., 3:5] *= -1
        w, h = min(r.integers(*cell), p.shape[1]), min(r.integers(*cell), p.shape[0])
        ox, oy = r.integers(0, p.shape[1] - w + 1), r.integers(0, p.shape[0] - h + 1)
        q = p[oy:oy + h, ox:ox + w]
        x = (np.arange(w) + sx - w // 2) % size
        y = (np.arange(h) + sy - h // 2) % size
        yy, xx = np.mgrid[:h, :w]
        edge = np.minimum(np.minimum(xx, w - 1 - xx), np.minimum(yy, h - 1 - yy)).astype(np.float32)
        a = smooth(0, soft, edge - 34 + rag[np.ix_(y, x)] * smooth(0, 60, edge)) * smooth(0, 8, edge)
        ix = np.ix_(y, x)
        out[ix] = out[ix] * (1 - a[..., None]) + q * a[..., None]
        done[ix] = np.maximum(done[ix], a)
    return out


def save(name, tone, wear, rough, nx, ny, hollow, q=86):
    if ONLY and name not in ONLY:
        return
    s = [np.clip(v, 0, 1) for v in (tone / 2, wear, rough, nx / 2 + 0.5, ny / 2 + 0.5, hollow)]
    im = np.concatenate([np.concatenate(s[:3], 1), np.concatenate(s[3:], 1)], 0)
    Image.fromarray((im * 255 + 0.5).astype(np.uint8), 'L').convert('RGB').save(f'{OUT}/{name}.webp', quality=q, method=6)
    print(name, im.shape)


def sheet(name, t, wear=None, tone=None, q=86):
    l = lum(t) if tone is None else tone
    l = l / np.median(l)
    save(name, l, np.zeros_like(l) if wear is None else wear, t[..., 5], t[..., 3], t[..., 4], t[..., 6], q)


def want(*names):
    return not ONLY or any(n in ONLY for n in names)


def paint():
    pipes = [scan('modular_industrial_pipes_01_group01', b) for b in PIPES]
    box = [scan('utility_box_02', b) for b in ((810, 560, 1490, 890), (50, 1580, 630, 1950))]
    def ratio(p, chip):
        m = np.median(p[..., :3], (0, 1))
        c = p[..., :3] / m
        rust = smooth(1.25, 1.9, (c[..., 0] + 0.02) / (c[..., 2] + 0.02)) if chip else np.zeros(p.shape[:2])
        l = lum(p) / lum(m[None])[0]
        return np.concatenate([np.stack([l, rust, l], -1), p[..., 3:]], -1).astype(np.float32)
    a = [ratio(p, True) for p in pipes]
    bs = [ratio(flatten(b, 90), False) for b in box]
    base = quilt(bs, seed=3, turn=True)
    chips = quilt(a, seed=5, cell=(340, 560), turn=True)
    # The box's own clouding, and the pipe's chips and streaks on top.
    k = 0.5
    t = base * k + chips * (1 - k)
    t[..., 1] = chips[..., 1]
    t[..., 3:5] = base[..., 3:5] + chips[..., 3:5]
    # Paint has a thickness: chips have an edge you can see.
    e = blur(t[..., 1], 1.2)
    t[..., 3] += (np.roll(e, -1, 1) - np.roll(e, 1, 1)) * 1.4
    t[..., 4] -= (np.roll(e, -1, 0) - np.roll(e, 1, 0)) * 1.4
    t[..., 5] = np.clip(t[..., 5] + t[..., 1] * 0.2, 0, 1)
    sheet('paint', t, wear=t[..., 1], tone=np.clip(t[..., 0], 0.05, 2))


def steel():
    ps = [flatten(scan('modular_metal_gutter', b), 80) for b in ((30, 1270, 385, 2000), (860, 1650, 1210, 1900))]
    for p in ps:
        p[..., :3] /= np.median(p[..., :3], (0, 1))
        p[..., 5] += 0.36 - np.median(p[..., 5])
    t = quilt(ps, cell=(300, 370), seed=7, turn=True)
    l = lum(t)
    sheet('steel', t, wear=smooth(0.75, 0.45, l), tone=0.35 + 0.65 * l)


def concrete():
    ps = [flatten(scan('concrete_road_barrier_02', b), 100) for b in ((500, 340, 1640, 980), (900, 1310, 1640, 1960))]
    for p in ps:
        p[..., :3] /= np.median(p[..., :3], (0, 1))
    t = quilt(ps, cell=(340, 520), seed=9, turn=True)
    l = lum(t)
    sheet('concrete', t, wear=smooth(0.7, 0.4, l), q=76)


def strips():
    """Lengths of telegraph pole, each a clean run of grain without the joins."""
    w = scan('modular_electricity_poles')
    out = []
    for y0, y1 in ((8, 676), (690, 1360), (1374, 2040)):
        for i in range(6):
            x0 = int(14 + i * 306.5)
            if (y0 == 8 and i in (2, 4)) or (y0 == 690 and i in (1, 5)) or x0 + 280 > 1840:
                continue
            p = w[y0:y1, x0 + 6:x0 + 274]
            out.append(p)
    return out


def board(s, r, w, l, scale):
    """One board: `w` across and `l` along, with the grain running down it, from a random piece of a random pole."""
    p = s[r.integers(len(s))]
    if r.random() < 0.5:
        p = p[:, ::-1].copy()
        p[..., 3] *= -1
    if r.random() < 0.5:
        p = p[::-1].copy()
        p[..., 4] *= -1
    sw, sl = max(8, int(w * scale)), int(l * scale)
    ox = r.integers(0, max(1, p.shape[1] - sw))
    # Longer than the scan: carry on from the far end, turned back on itself.
    k = np.abs((np.arange(sl) + r.integers(0, p.shape[0])) % (2 * p.shape[0] - 2) - (p.shape[0] - 1))
    q = p[k, ox:ox + sw]
    flip = ((np.arange(sl)) % (2 * p.shape[0] - 2)) < 0
    q = q.copy()
    q[flip, :, 4] *= -1
    return np.stack([np.asarray(Image.fromarray(q[..., i]).resize((w, l), Image.LANCZOS)) for i in range(q.shape[-1])], -1)


def wood():
    s = strips()
    r = np.random.default_rng(12)
    t = np.zeros((N, N, 7), np.float32)
    x, ws, F = 0, [256, 230, 270, 268], 40
    for w in ws:
        q = board(s, r, w + 40, N + 120, 0.9)
        q[..., :3] *= np.median(lum(s[0])) / np.median(lum(q))
        # The ends run into each other, and so do the sides.
        f = smooth(0, 1, np.linspace(0, 1, 120))[:, None, None]
        q[:120] = q[:120] * f + q[N:N + 120] * (1 - f)
        q = q[:N]
        c = np.arange(w + F)
        a = np.ones(w + F) if x == 0 else smooth(0, F, c)
        if x + w == N:
            a = a * smooth(0, F, w + F - 1 - c)
        ix = (c + x) % N
        t[:, ix] = t[:, ix] * (1 - a[None, :, None]) + q * a[None, :, None]
        x += w
    l = lum(t)
    sheet('wood', t, tone=0.12 + 0.88 * l / np.median(l), wear=smooth(0.62, 0.25, l / np.median(l)), q=74)


def deck():
    """Four metres of it: sixteen boards across, laid at different times by different people."""
    S, B = 2048, 16
    s = strips()
    r = np.random.default_rng(5)
    t = np.zeros((S, S, 7), np.float32)
    high = np.ones((S, S), np.float32)
    w = S // B
    nail = np.zeros((S, S), np.float32)
    joists = [int(S * (i + 0.5) / 7) for i in range(7)]
    for i in range(B):
        cuts = sorted(r.choice(7, 2, replace=False)) if i % 5 else [r.integers(7)]
        ends = [joists[c] for c in cuts]
        for a, b in zip(ends, ends[1:] + [ends[0] + S]):
            l = b - a
            q = board(s, r, w, l, 0.95)
            m = np.median(q[..., :3], (0, 1))
            old = r.random()
            # Sun and boots take the brown out of it; a new board still has it.
            hue = np.array([0.150, 0.105, 0.068]) * (1 - old) + np.array([0.128, 0.112, 0.092]) * old
            q[..., :3] = (np.maximum(q[..., :3], 0) / m) ** 0.82 * hue * r.uniform(0.72, 1.28)
            q[..., 3] += r.normal(0, 0.02)
            q[..., 4] += r.normal(0, 0.012)
            xx, yy = np.arange(w), np.arange(l)[:, None]
            wob = np.interp(np.arange(l), np.linspace(0, l, 9), r.uniform(-1.5, 1.5, 9))[:, None]
            e = np.minimum(xx + wob, w - 1 - xx + wob * 0.7)
            e = np.minimum(e, np.minimum(yy, l - 1 - yy))
            rnd_ = smooth(1.2, 9, e)
            gx = np.where(xx < w / 2, -1, 1) * (1 - smooth(1.5, 9, np.minimum(xx, w - 1 - xx))) * 0.55
            gy = np.where(yy < l / 2, 1, -1) * (1 - smooth(1.5, 7, np.minimum(yy, l - 1 - yy))) * 0.5
            q[..., 3] += gx
            q[..., 4] += gy
            iy = (np.arange(l) + a) % S
            ix = np.arange(w) + i * w
            t[np.ix_(iy, ix)] = q
            high[np.ix_(iy, ix)] = rnd_
        for j in joists:
            for u in (0.22, 0.78):
                for dy in ((-13, 13) if j in ends else (0,)):
                    cx, cy = i * w + u * w + r.normal(0, 1.5), j + dy + r.normal(0, 1.5)
                    yy, xx = np.mgrid[int(cy) - 26:int(cy) + 27, int(cx) - 26:int(cx) + 27]
                    d = np.hypot(yy - cy, xx - cx)
                    iy, ix = yy[:, 0] % S, xx[0] % S
                    k = np.ix_(iy, ix)
                    nail[k] = np.maximum(nail[k], smooth(5.2, 4.0, d))
                    stain = np.exp(-(d / 9) ** 2) * 0.45 + np.exp(-(((xx - cx) / 5) ** 2 + ((yy - cy) / 17) ** 2)) * 0.25
                    t[..., :3][k] *= (1 - stain[..., None] * np.array([0.75, 0.85, 0.95]))
                    t[..., 3][k] += (smooth(4, 6, d) - smooth(6, 9, d)) * (xx - cx) / np.maximum(d, 1) * -0.5
                    t[..., 4][k] += (smooth(4, 6, d) - smooth(6, 9, d)) * (yy - cy) / np.maximum(d, 1) * 0.5
    # Grit in the gaps, dust over everything, and where things have been spilled.
    c = t[..., :3]
    dirt = np.array([0.020, 0.016, 0.012])
    gap = 1 - high
    c = c * (1 - gap[..., None]) + dirt * gap[..., None]
    c = c * (1 - nail[..., None]) + np.array([0.055, 0.045, 0.038]) * nail[..., None]
    big = np.asarray(Image.fromarray(noise(1024, 60, 31)).resize((S, S), Image.BICUBIC))
    fine = np.asarray(Image.fromarray(noise(1024, 9, 32)).resize((S, S), Image.BICUBIC))
    stain = smooth(0.25, 0.75, big + fine * 0.35)[..., None]
    c = c * (1 - stain * 0.38)
    dust = smooth(0.1, 0.9, -big + fine * 0.3)[..., None] * 0.16
    c = c * (1 - dust) + np.array([0.21, 0.185, 0.15]) * dust
    # Black heels.
    for _ in range(70):
        x, y, a, l = r.uniform(0, S), r.uniform(0, S), r.uniform(0, 6.28), r.uniform(20, 120)
        k = np.linspace(0, 1, int(l * 2))
        for o in np.arange(-1.5, 2):
            ix = (x + np.cos(a) * l * k + np.sin(a) * o + np.sin(k * 3) * 4).astype(int) % S
            iy = (y + np.sin(a) * l * k - np.cos(a) * o).astype(int) % S
            c[iy, ix] *= 0.72
    if want('deck'):
        srgb = np.where(c <= 0.0031308, c * 12.92, 1.055 * np.maximum(c, 1e-6) ** (1 / 2.4) - 0.055)
        Image.fromarray((np.clip(srgb, 0, 1) * 255 + 0.5).astype(np.uint8)).save(f'{OUT}/deck.webp', quality=82, method=6)
        print('deck', srgb.shape)
    half = lambda a: a.reshape(S // 2, 2, S // 2, 2).mean((1, 3))
    rough = t[..., 5] * (1 - nail) + 0.42 * nail + stain[..., 0] * -0.10 + gap * 0.2
    save('deck-m', np.ones((N, N)), half(nail), half(rough), half(t[..., 3]), half(t[..., 4]), half(np.clip(high * 0.75 + 0.25, 0, 1) * (0.5 + 0.5 * t[..., 6])), 84)


def tiles():
    """Glazed brick, eight courses of four. Every one's a little out of true, which is most of what makes a wall of them look real."""
    S, rows, cols = N, 8, 4
    r = np.random.default_rng(9)
    con = quilt([flatten(scan('concrete_road_barrier_02', (500, 340, 1640, 980)), 100)], cell=(340, 520), seed=21)
    cl = lum(con) / np.median(lum(con))
    cloud, grain, mott = noise(S, 26, 1), noise(S, 1.1, 2), noise(S, 7, 3)
    h, w = S // rows, S // cols
    yy, xx = np.mgrid[:S, :S].astype(np.float32)
    wob = noise(S, 18, 4) * 2.2
    row = np.floor(yy / h).astype(int)
    sx = xx + (row % 2) * w / 2
    col = np.floor(sx / w).astype(int) % cols
    lx, ly = (sx % w), (yy % h)
    ex, ey = np.minimum(lx, w - lx) + wob, np.minimum(ly, h - ly) + wob * 0.8
    e = np.minimum(ex, ey)
    v = lambda lo, hi: r.uniform(lo, hi, (rows, cols))[row, col]
    g = lambda s: r.normal(0, s, (rows, cols))[row, col]
    face = smooth(3.0, 5.0, e)
    lip = lambda d: np.exp(-((d - 7.5) / 4.0) ** 2) * face
    nx = g(0.022) + np.where(lx < w / 2, -1, 1) * lip(ex) * 0.5 + (np.roll(cloud, -2, 1) - np.roll(cloud, 2, 1)) * 0.35
    ny = g(0.026) + np.where(ly < h / 2, 1, -1) * lip(ey) * 0.5 - (np.roll(cloud, -2, 0) - np.roll(cloud, 2, 0)) * 0.35
    tone = v(0.90, 1.08) * (1 + mott * 0.05 + cloud * 0.05) * (1 - np.exp(-((e - 5) / 5.0) ** 2) * 0.10)
    # Crazing: thin dark lines in the glaze of the older ones.
    n1, n2 = noise(S, 9, 11), noise(S, 7, 12)
    craze = np.maximum(np.exp(-(n1 / 0.012) ** 2), np.exp(-(n2 / 0.012) ** 2)) * (v(0, 1) > 0.66)
    tone *= 1 - craze * 0.13
    # Chips at the corners, down to the clay.
    chip = (v(0, 1) > 0.86) * smooth(0.30, 0.42, noise(S, 10, 13)) * smooth(30, 8, e) * face
    grime = np.clip(np.exp(-np.maximum(e - 4, 0) / 7) * 0.30 * (0.6 + 0.8 * smooth(-0.3, 0.6, cloud)), 0, 1)
    drip = smooth(0.35, 0.9, np.abs(np.repeat(noise(S, 5, 14)[:1], S, 0))) * 0.10
    tone = tone * (1 - grime) * (1 - drip)
    rough = 0.10 + grime * 0.9 + 0.05 * np.abs(grain) + craze * 0.12 + chip * 0.6 + drip * 0.8
    joint = 1 - face
    tone = tone * face + joint * 0.36 * cl
    rough = rough * face + joint * 0.92
    nx = nx * face + joint * con[..., 3] * 1.4
    ny = ny * face + joint * con[..., 4] * 1.4
    save('tiles', tone * (1 - chip * 0.45), np.maximum(chip, joint), rough, nx, ny, 0.45 + 0.55 * smooth(-1, 9, e))


def lino():
    """The shop floor: stone-coloured and slate-green squares, four by four, walked on for ninety years."""
    S, k = N, 4
    r = np.random.default_rng(33)
    con = quilt([flatten(scan('concrete_road_barrier_02', b), 100) for b in ((500, 340, 1640, 980), (900, 1310, 1640, 1960))], cell=(340, 520), seed=41, turn=True)
    st = quilt([flatten(scan('modular_metal_gutter', (30, 1270, 385, 2000)), 80)], cell=(300, 370), seed=43, turn=True)
    cl, sl = lum(con) / np.median(lum(con)), lum(st) / np.median(lum(st))
    s = S // k
    yy, xx = np.mgrid[:S, :S].astype(np.float32)
    i, j = (xx // s).astype(int), (yy // s).astype(int)
    e = np.minimum(np.minimum(xx % s, s - xx % s), np.minimum(yy % s, s - yy % s)) + noise(S, 6, 5) * 1.2
    v = lambda lo, hi: r.uniform(lo, hi, (k, k))[j, i]
    dark = ((i + j) % 2).astype(np.float32)
    face = smooth(1.2, 2.6, e)
    cloud, mott = noise(S, 60, 6), noise(S, 5, 7)
    vein = np.exp(-(noise(S, 22, 8) / 0.02) ** 2) * 0.06 + np.exp(-(noise(S, 11, 9) / 0.02) ** 2) * 0.04
    tone = v(0.86, 1.1) * (0.55 + 0.45 * np.clip(cl, 0.4, 1.4)) * (1 + mott * 0.07) * (1 + vein * np.where(dark > 0, 1.6, -0.9))
    scuff = smooth(0.80, 0.55, sl)
    dirt = np.clip(np.exp(-np.maximum(e - 2, 0) / 9) * 0.5 + smooth(0.0, 0.8, cloud) * 0.22 + scuff * 0.25, 0, 1)
    tone = tone * (1 - dirt * 0.45)
    rough = np.clip(0.20 + 0.10 * smooth(-0.4, 0.8, cloud) + dirt * 0.35 + (cl < 0.7) * 0.2 + scuff * 0.2, 0, 1)
    joint = 1 - face
    tone, rough = tone * face + joint * 0.2, rough * face + joint * 0.9
    nx = (r.normal(0, 0.010, (k, k))[j, i] + con[..., 3] * 0.16 + st[..., 3] * 0.3) * face
    ny = (r.normal(0, 0.010, (k, k))[j, i] + con[..., 4] * 0.16 + st[..., 4] * 0.3) * face
    save('lino', tone, dark, rough, nx, ny, 0.6 + 0.4 * smooth(0, 5, e))


def plates():
    """Riveted steel, two plates by two, painted some time ago."""
    S = N
    r = np.random.default_rng(21)
    pipes = [scan('modular_industrial_pipes_01_group01', b) for b in PIPES]
    a = []
    for p in pipes:
        m = np.median(p[..., :3], (0, 1))
        c = p[..., :3] / m
        rust = smooth(1.2, 1.9, (c[..., 0] + 0.02) / (c[..., 2] + 0.02))
        a.append(np.concatenate([np.stack([lum(p) / lum(m[None])[0], rust, rust], -1), p[..., 3:]], -1).astype(np.float32))
    t = quilt(a, cell=(330, 640), seed=23, turn=True)
    yy, xx = np.mgrid[:S, :S].astype(np.float32)
    s = S // 2
    lx, ly = xx % s, yy % s
    e = np.minimum(np.minimum(lx, s - lx), np.minimum(ly, s - ly))
    i, j = (xx // s).astype(int), (yy // s).astype(int)
    tone = np.clip(t[..., 0], 0.2, 1.8) * r.uniform(0.9, 1.1, (2, 2))[j, i]
    nx, ny, wear, hollow = t[..., 3].copy(), t[..., 4].copy(), t[..., 1].copy(), np.ones((S, S), np.float32)
    # Plates bulge between their rivets.
    dent = noise(S, 34, 24)
    nx += (np.roll(dent, -3, 1) - np.roll(dent, 3, 1)) * 0.8
    ny -= (np.roll(dent, -3, 0) - np.roll(dent, 3, 0)) * 0.8
    seam = smooth(3.4, 1.4, e)
    nx += np.where(lx < s / 2, -1, 1) * np.exp(-((np.minimum(lx, s - lx) - 3.5) / 2) ** 2) * 0.6
    ny += np.where(ly < s / 2, 1, -1) * np.exp(-((np.minimum(ly, s - ly) - 3.5) / 2) ** 2) * 0.6
    streak = np.zeros((S, S), np.float32)
    for a_ in range(2):
        for k in range(16):
            for x, y in ((a_ * s + 17, (k + 0.5) * S / 16), ((a_ + 1) * s - 17, (k + 0.5) * S / 16), ((k + 0.5) * S / 16, a_ * s + 17), ((k + 0.5) * S / 16, (a_ + 1) * s - 17)):
                y0, x0 = int(y) - 12, int(x) - 12
                Y, X = np.mgrid[y0:y0 + 25, x0:x0 + 25]
                d = np.hypot(X - x, Y - y)
                ix = np.ix_(Y[:, 0] % S, X[0] % S)
                dome = smooth(8.2, 7.0, d)
                nx[ix] = nx[ix] * (1 - dome) + dome * (X - x) / 7.4 * 0.8
                ny[ix] = ny[ix] * (1 - dome) - dome * (Y - y) / 7.4 * 0.8
                hollow[ix] = np.minimum(hollow[ix], 1 - 0.5 * np.exp(-((d - 8.5) / 2.2) ** 2))
                wear[ix] = np.maximum(wear[ix], np.exp(-((d - 8.5) / 1.8) ** 2) * r.uniform(0, 0.8))
                n = r.integers(30, 150)
                if r.random() < 0.5:
                    Y2 = (int(y) + 6 + np.arange(n)) % S
                    f = (1 - np.arange(n) / n)[:, None] * np.exp(-((np.arange(-6, 7)) / 3.0) ** 2)[None] * r.uniform(0.1, 0.5)
                    q = np.ix_(Y2, (np.arange(-6, 7) + int(x)) % S)
                    streak[q] = np.maximum(streak[q], f)
    wear = np.clip(np.maximum(np.maximum(wear, streak), seam * 0.6), 0, 1)
    tone *= 1 - seam * 0.7
    save('plates', tone, wear, np.clip(t[..., 5] + wear * 0.2, 0, 1), nx, ny, hollow * (1 - seam * 0.6) * (0.4 + 0.6 * t[..., 6]))


for f in (paint, steel, concrete, wood, tiles, lino, plates, deck):
    if want(f.__name__, 'deck-m' if f is deck else ''):
        f()
