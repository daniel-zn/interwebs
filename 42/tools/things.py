"""Turns scans of real objects into what stands about on the deck.

    python3 -I tools/things.py <a copy of polyhaven-models-industrial-and-infrastructure>

Reads Poly Haven scans (CC0) and writes stuff/things.bin and stuff/things-*.webp: the shapes, folded down to
a few thousand triangles each, and one sheet with all their paint on it. Only needed again if those want changing.
"""
import importlib.util
import os
import sys

import numpy as np
from PIL import Image

spec = importlib.util.spec_from_file_location('land', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'land.py'))
land = importlib.util.module_from_spec(spec)
spec.loader.exec_module(land)
land.NATURE = sys.argv[1]

# name, scan, what it's made of, triangles, where on the sheet and how big
THINGS = [
    ('hydrant', 'fire_hydrant', 'fire_hydrant_aged', 5200, (0, 0, 1024)),
    ('generator', 'portable_generator', 'portable_generator', 6500, (1024, 0, 1024)),
    ('box', 'utility_box_01', 'utility_box_01', 2200, (0, 1024, 1024)),
    ('alarm', 'fire_alarm', 'fire_alarm', 1100, (1024, 1024, 512)),
    ('wet', 'WetFloorSign_01', 'WetFloorSign_01', 228, (1536, 1024, 512)),
    ('cover', 'water_manhole_cover', 'water_manhole_cover', 1500, (1024, 1536, 512)),
]
S = 2048
paint, lie, shapes = np.full((S, S, 3), 0.2, np.float32), np.full((S, S, 3), 0.5, np.float32), {}
for name, scan, wears, most, (x, y, s) in THINGS:
    parts = [m for m in land.load(scan, '1k') if m['mat'] == wears and np.ptp(m['p'], axis=0).max() > 0.045]
    m = land.tidy(land.join(*parts)) if len(parts) > 1 else land.tidy(parts[0])
    print(name, len(m['i']), 'uv', m['u'].min(0).round(3), m['u'].max(0).round(3))
    if len(m['i']) > most:
        # Two goes: roughly first, which is quick, then with care.
        if len(m['i']) > most * 3.5:
            m = land.cluster(m, np.ptp(m['p'], axis=0).max() / 230)
            print('  roughly', len(m['i']))
        m = land.fewer(m, most, 6.0)
    m['u'] = (np.clip(m['u'], 0, 1) * (s - 2) + 1 + np.array([x, y])) / S
    shapes[name] = m
    at = os.path.join(sys.argv[1], scan, '1k', 'textures', wears)
    get = lambda k: np.asarray(Image.open(f'{at}_{k}_1k.jpg').convert('RGB').resize((s, s), Image.LANCZOS)).astype(np.float32) / 255
    c, n, arm = get('diff'), get('nor_gl'), get('arm')
    paint[y:y + s, x:x + s] = land.srgb(land.lin(c) * (0.35 + 0.65 * arm[..., :1]))
    lie[y:y + s, x:x + s] = np.dstack([n[..., :2], arm[..., 1]])
Image.fromarray(land.to8(paint)).save(os.path.join(land.OUT, 'things-c.webp'), quality=72, method=6)
Image.fromarray(land.to8(lie)).save(os.path.join(land.OUT, 'things-n.webp'), quality=64, method=6)
land.bind(shapes, 'things.bin')
