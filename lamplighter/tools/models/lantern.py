"""The lantern, and the post one hangs from. The middle of the wooden grip is the origin; the flame is 0.185 below it."""
import sys
import numpy as np
from shapes import *
from pack import Pack, reduce, shade

FLAME = -.185


def lantern(fine=True):
    seg = 48 if fine else 14
    arc = lambda n: np.linspace(0, 1, n)
    parts = []
    # A wire bail, its ends hooked into ears, and a turned grip on it.
    bail = [[.0585, -.1185, 0], [.0605, -.112, 0], [.0592, -.098, 0], [.0605, -.070, 0], [.0585, -.036, 0], [.0525, -.010, 0], [.0455, -.0004, 0], [.036, 0, 0]]
    wire = spline(bail, 26 if fine else 9)
    parts.append(rod(np.vstack([wire, wire[::-1] * [-1, 1, 1]]), .0017, 8 if fine else 4))
    grip = np.array([[0, .0455], [.0052, .0455], [.0066, .0445], [.0070, .042], [.0066, .040], [.0061, .039], [.0070, .036], [.0080, .025], [.0084, .010], [.0084, 0]])
    grip = np.vstack([grip, grip[::-1][1:] * [1, -1]])
    g = lathe(grip, 20 if fine else 8, WOOD, (.135, .070, .038), uvs=True)
    parts.append(g.move(rot([0, 0, 1], np.pi / 2)))
    for s in (-1, 1):
        # Ears: a riveted strap with an eye in it, and the end of the wire turned up through it.
        ear = lathe([[0, .0014], [.0062, .0014], [.0068, .0006], [.0068, -.0006], [.0062, -.0014], [0, -.0014]], 16 if fine else 8)
        parts.append(ear.move(rot([0, 0, 1], np.pi / 2), (s * .0578, -.1165, 0)))
        parts.append(plank((s * .0535, -.1225, 0), (.009, .0026, .010), IRON, TIN, bevel=.0008))
        parts.append(ball(.0024, (s * .0505, -.1200, 0), seg=10 if fine else 6))
        if fine:
            parts.append(rod(spline([[s * .0585, -.1185, 0], [s * .0600, -.1235, 0], [s * .0630, -.1240, 0], [s * .0640, -.1205, 0]], 10), .0017, 7))
    # Crown: a lid with a rolled edge, a throat pierced for the heat, a broad cap over the glass with a beaded rim.
    parts.append(lathe([[0, -.0725], [.006, -.0728], [.014, -.0745], [.0195, -.0775], [.0212, -.0798], [.0216, -.0812], [.0208, -.0824], [.0190, -.0820], [.0150, -.0812]], seg))
    parts.append(lathe([[.0158, -.0800], [.0158, -.0968], [.0172, -.0982], [.0192, -.0988], [.0205, -.1000], [.0205, -.1012]], seg))
    cap = [[.0190, -.1004], [.0230, -.1022], [.0290, -.1046], [.0360, -.1082], [.0430, -.1128], [.0500, -.1184], [.0560, -.1228], [.0605, -.1254], [.0622, -.1262], [.0630, -.1274], [.0626, -.1288], [.0612, -.1294], [.0596, -.1288]]
    parts.append(lathe(cap, seg))
    parts.append(lathe([[.0596, -.1288], [.0540, -.1262], [.0470, -.1240], [.0420, -.1225]], seg))
    parts.append(lathe([[.0470, -.1240], [.0478, -.1262], [.0478, -.1310], [.0466, -.1322], [.0440, -.1322]], seg))
    if fine:
        for k in range(10):
            a = k / 10 * 2 * np.pi
            hole = lathe([[0, .0001], [.0021, .0001], [.0027, .0006], [.0030, 0]], 10, IRON, (.004, .003, .003)).move(rot([1, 0, 0], np.pi / 2), (0, -.0890, .0159))
            hole.c[:] = (.003, .002, .002)
            parts.append(hole.move(rot([0, 1, 0], a)))
        # Seams pressed into the cap.
        for k in range(8):
            a = k / 8 * 2 * np.pi + .2
            line = np.array([[0, y + .0002, r] for r, y in cap[1:9]])
            parts.append(rod(spline(line, 12), lambda t: .0011 * np.sin(np.pi * np.clip(t * .9 + .08, 0, 1)) ** .5 + 1e-5, 6, ends=False).move(rot([0, 1, 0], a)))
    # Glass: a barrel, thick at its lips.
    parts.append(lathe([[.0415, -.1290], [.0428, -.1330], [.0452, -.1420], [.0478, -.1550], [.0494, -.1700], [.0500, -.1840], [.0494, -.1980], [.0478, -.2110], [.0452, -.2230], [.0428, -.2310], [.0415, -.2345]], seg, GLASS, (.5, .5, .5)))
    # Gallery, tank, foot.
    parts.append(lathe([[.0380, -.2318], [.0436, -.2318], [.0448, -.2330], [.0448, -.2375], [.0470, -.2392], [.0528, -.2404], [.0580, -.2424], [.0610, -.2452], [.0620, -.2490], [.0620, -.2640], [.0628, -.2652], [.0640, -.2660], [.0640, -.2685], [.0628, -.2695],
                        [.0655, -.2715], [.0676, -.2745], [.0682, -.2780], [.0674, -.2798], [.0650, -.2800], [.0600, -.2770], [0, -.2765]], seg))
    if fine:
        parts.append(lathe([[.0618, -.2470], [.0628, -.2478], [.0632, -.2490], [.0628, -.2502], [.0618, -.2510]], seg))
        # Filler cap on a short neck, milled round the edge.
        n = 24
        a = np.arange(n * 2 + 1) / (n * 2) * 2 * np.pi
        r = .0088 + .0005 * (np.arange(n * 2 + 1) % 2)
        ring = np.stack([np.sin(a) * r, 0 * a, np.cos(a) * r], 1)
        side = np.stack([ring + [0, .0050, 0], ring + [0, .0004, 0]])
        v, f = tube(side, close=False)
        knurl = Mesh(v, triangles(f)[:, ::-1], BRASS, c=BRASSY)
        top = lathe([[0, .0060], [.0060, .0060], [.0080, .0057], [.0088, .0050]], 24, BRASS, BRASSY)
        a0 = 2.35
        parts.append(join(knurl, top, lathe([[.0072, .0006], [.0072, -.006]], 16)).move(rot([1, 0, 0], .55), (0, -.2425, .0555)).move(rot([0, 1, 0], a0)))
        # A maker's plate on the tank.
        plate = sheet(lambda u, v: ((.0626) * np.sin((u - .5) * .62), -.2510 - .0102 * v, .0626 * np.cos((u - .5) * .62)), 14, 2, BRASS, BRASSY, flip=True)
        parts.append(plate.move(rot([0, 1, 0], -.35)))
        for u in (-.28, .28):
            parts.append(ball(.0011, (.0626 * np.sin(u), -.2561, .0626 * np.cos(u)), BRASS, BRASSY, 8).move(rot([0, 1, 0], -.35)))
    # Four guard wires, tied to two hoops. The light falls through them, so shaders.js knows where they stand.
    for k in range(4):
        a = k / 4 * 2 * np.pi + .6
        line = spline([[.0505, -.1290, 0], [.0545, -.1370, 0], [.0572, -.1560, 0], [.0580, -.1850, 0], [.0572, -.2120, 0], [.0545, -.2310, 0], [.0545, -.2405, 0]], 22 if fine else 7)
        parts.append(rod(line, .0016, 8 if fine else 3).move(rot([0, 1, 0], -a)))
        if fine:
            for y, r in ((-.1600, .0588), (-.2085, .0588)):
                parts.append(rod(np.array([[r * 1.0 + .0024 * np.cos(t), y + .0026 * np.sin(t), .0016 * (t / 9.4 - .5)] for t in np.linspace(0, 9.4, 18)]), .0007, 5).move(rot([0, 1, 0], -a)))
    for y in (-.1600, -.2085):
        t = np.linspace(0, 2 * np.pi, seg + 1)
        parts.append(rod(np.stack([np.cos(t) * .0588, 0 * t + y, np.sin(t) * .0588], 1), .0014, 7 if fine else 3, ends=False))
    # Burner, wick tube and the wheel that turns it.
    parts.append(lathe([[.0016, -.2020], [.0060, -.2022], [.0078, -.2034], [.0088, -.2060], [.0118, -.2085], [.0150, -.2100], [.0155, -.2125], [.0170, -.2150], [.0230, -.2200], [.0260, -.2240], [.0262, -.2320]], 24 if fine else 8, BRASS, BRASSY))
    if fine:
        parts.append(plank((0, -.2010, 0), (.0100, .0050, .0016), LINEN, (.03, .025, .022), bevel=.0004))
        for k in range(16):
            a = k / 16 * 2 * np.pi
            parts.append(ball(.0013, (.0245 * np.cos(a), -.2212, .0245 * np.sin(a)), IRON, (.01, .006, .004), 6))
        d = np.array([np.cos(.785), 0, np.sin(.785)])
        parts.append(rod([d * .020 + [0, -.2275, 0], d * .073 + [0, -.2275, 0]], .0013, 7, BRASS, BRASSY))
        wheel = lathe([[0, .0018], [.0052, .0018], [.0062, .0012], [.0064, 0], [.0062, -.0012], [.0052, -.0018], [0, -.0018]], 22, BRASS, BRASSY)
        parts.append(wheel.move(rot([0, 1, 0], -.785) @ rot([0, 0, 1], np.pi / 2), d * .0735 + [0, -.2275, 0]))
    m = join(*parts)
    glass = m.m == GLASS
    shade(m, rays=96 if fine else 48, reach=.05, lift=.0004)
    m.a[glass] = 1
    return m


if __name__ == '__main__':
    fine, low = lantern(), lantern(False)
    if sys.argv[2:]:
        np.savez(sys.argv[2], v=fine.v, f=np.hstack([fine.f, fine.f[:, 2:]]), c=np.sqrt(fine.c) * fine.a[:, None])
    Pack().add('lantern', [fine, low]).save(sys.argv[1])
