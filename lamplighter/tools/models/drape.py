"""Cloth, by Blender: blender -b -P drape.py -- in.npz out.npz

in.npz: v, f (corners of cloth; triangles or quads, a triangle repeats its last corner), pin (0..1), v1 (where pinned
corners end up), walls (k, n, 3) and wf (what the cloth lies on, moving through k places), stiff (0..1), and settings as JSON.
"""
import json
import sys
import bpy
import numpy as np

src, dst = sys.argv[sys.argv.index('--') + 1:][:2]
d = np.load(src)
o = dict(frames=80, move=40, quality=5, mass=0.35, tension=25, compression=20, shear=10, bend=0.6, bend_max=0, air=1.0, friction=12, gap=0.003, self_gap=0.003, selfish=True, gravity=1.0, shrink=0.0, damping=8, collide=2, wall_gap=0.002)
o.update(json.loads(str(d['settings'])))
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.frame_start, scene.frame_end = 1, o['frames']
scene.gravity = (0, 0, -9.81 * o['gravity'])
turn = lambda v: np.stack([v[..., 0], -v[..., 2], v[..., 1]], -1)


def thing(name, v, f):
    m = bpy.data.meshes.new(name)
    m.from_pydata(turn(v).tolist(), [], [list(dict.fromkeys(q)) for q in f.tolist()])
    m.update()
    x = bpy.data.objects.new(name, m)
    scene.collection.objects.link(x)
    bpy.context.view_layer.objects.active = x
    return x


def keys(x, shapes, end):
    """Moves an object's corners through several shapes, evenly, reaching the last at frame `end`."""
    x.shape_key_add(name='0')
    n = len(shapes)
    for i in range(1, n):
        k = x.shape_key_add(name=str(i))
        k.data.foreach_set('co', turn(shapes[i]).astype(np.float32).ravel())
        for j in (i - 1, i, i + 1):
            if j < n:
                k.value = 1.0 if j == i else 0.0
                k.keyframe_insert('value', frame=1 + (end - 1) * j / (n - 1))
    for c in x.data.shape_keys.animation_data.action.fcurves:
        for p in c.keyframe_points:
            p.interpolation = 'LINEAR'


if 'walls' in d and len(d['walls']):
    walls = d['walls']
    w = thing('walls', walls[0], d['wf'])
    if len(walls) > 1:
        keys(w, walls, o['move'])
    w.modifiers.new('c', 'COLLISION')
    w.collision.thickness_outer = o['wall_gap']
    w.collision.thickness_inner = .02
    w.collision.cloth_friction = o['friction']
    w.collision.use_culling = False
c = thing('cloth', d['v'], d['f'])
pin = d['pin']
if pin.any():
    g = c.vertex_groups.new(name='pin')
    for i in np.where(pin > 0)[0]:
        g.add([int(i)], float(pin[i]), 'REPLACE')
if 'v1' in d:
    keys(c, d['v1'] if d['v1'].ndim == 3 else [d['v'], d['v1']], o['move'])
m = c.modifiers.new('cloth', 'CLOTH')
s = m.settings
s.quality, s.mass, s.air_damping = o['quality'], o['mass'], o['air']
s.tension_stiffness, s.compression_stiffness, s.shear_stiffness, s.bending_stiffness = o['tension'], o['compression'], o['shear'], o['bend']
s.tension_damping = s.compression_damping = s.shear_damping = o['damping']
s.bending_damping = .5
s.shrink_min = o['shrink']
if 'stiff' in d:
    # Parts made of several layers, such as cuffs and collars, bend less.
    g = c.vertex_groups.new(name='stiff')
    for i in np.where(d['stiff'] > 0)[0]:
        g.add([int(i)], float(d['stiff'][i]), 'REPLACE')
    s.vertex_group_bending, s.bending_stiffness_max = 'stiff', o['bend_max']
if pin.any():
    s.vertex_group_mass = 'pin'
    s.pin_stiffness = 1.0
k = m.collision_settings
k.collision_quality, k.distance_min = o['collide'], o['gap']
k.use_self_collision, k.self_distance_min, k.self_friction = o['selfish'], o['self_gap'], 5
m.point_cache.frame_start, m.point_cache.frame_end = 1, o['frames']
for frame in range(1, o['frames'] + 1):
    scene.frame_set(frame)
mesh = c.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
out = np.zeros(len(mesh.vertices) * 3, np.float32)
mesh.vertices.foreach_get('co', out)
out = out.reshape(-1, 3)
np.savez(dst, v=np.stack([out[:, 0], out[:, 2], -out[:, 1]], 1))
