"""Who they are: bodies, faces, clothes. Ages in years, everything else 0..1 with 0.5 in the middle unless it's a
face, where it's how much of one of MakeHuman's shapes to add (names as in its targets folder, sides left off).

A garment's `tone` says, piece by piece, what colour its darkest and lightest threads are. Colours of hair and eyes
are linear, everything written 0x is as you'd see it."""

SUIT05 = lambda coat, shirt, legs, o={}: [((0, 1), *coat, o), ((2,), *shirt), ((3,), *legs)]
SUIT03 = lambda shirt, legs: [((0,), *shirt), ((1,), *legs)]
SUIT01 = lambda shirt, legs: [(('>2.0',), *shirt), (('all',), *legs)]
WORK = lambda bib, tee: [((0,), *tee, {'flat': 1}), (('all',), *bib)]
BADGE = [[0.50, 0.05, 0.92, 0.42]]
S = 'young_', 'middleage_', 'old_'

CAST = {
    # The foreman. Thirty years of other people's mountains.
    'dunnock': dict(
        male=1, age=61, race={'caucasian': 0.8, 'african': 0.2}, muscle=0.62, weight=0.62, height=0.52, tall=1.77,
        face={'armslegs/hand-fingers-distance-decr': 0.7, 'nose/nose-hump-incr': 0.6, 'nose/nose-scale-horiz-incr': 0.45, 'nose/nose-volume-incr': 0.5, 'chin/chin-width-incr': 0.4, 'head/head-square': 0.45,
              'eyes/eye-bag-incr': 0.5, 'eyes/eye-eyefold-down': 0.3, 'mouth/mouth-laugh-lines-in': 0.5, 'forehead/forehead-temple-decr': 0.2, 'ears/ear-scale-incr': 0.4,
              'asym/asym-nose-1-l': 0.4, 'asym/asym-jaw-1-r': 0.3, 'stomach/stomach-pregnant-incr': 0.18},
        skin=[('old_lightskinned_male_diffuse2', 0.6), ('middleage_lightskinned_male_diffuse2', 0.4)], tone=[0.94, 0.90, 0.88], flush=0.55, stubble=(0.32, 0x6d655c), spots=0.6,
        wear=[dict(name='male_casualsuit05', tone=SUIT05((0x3a2c1e, 0x665139), (0x4b525c, 0xa8a698), (0x24272b, 0x4b4f54)), bump=1.1), dict(name='shoes01', tone=[('all', 0x1f130b, 0x7a4c2b)])],
        hair='short02', hairc=[0.30, 0.27, 0.23], grey=(0.45, 0.5), brow='eyebrow009', browc=[0.13, 0.11, 0.09], eyes='grey', iris=[0.8, 0.8, 0.8],
        hat=('cap', dict(c=0x5c4a33)), has=['clip'], grows=[dict(where='tash', n=170, long=0.022, wide=0.0062, tint=[0.46, 0.43, 0.38], fall=0.35, lift=0.35, mess=0.10)],
        stand=dict(bendL=74, turnL=-86, outL=8, gripL=[-7, -7, -6, -5], thumbL=((2, 2), (3, 8)), stiff='L', side=1)),

    # Runs the yard, and can be heard doing it. The shortest, by a head.
    'twite': dict(
        male=0.0, age=52, race={'caucasian': 1.0}, muscle=0.66, weight=0.72, height=0.24, tall=1.50, cup=0.45, firm=0.4,
        face={'armslegs/hand-fingers-distance-decr': 0.7, 'head/head-round': 0.5, 'nose/nose-point-up': 0.45, 'nose/nose-scale-vert-decr': 0.35, 'nose/nose-width3-incr': 0.3, 'chin/chin-prominent-incr': 0.45, 'chin/chin-width-incr': 0.3, 'mouth/mouth-scale-horiz-incr': 0.6,
              'mouth/mouth-dimples-in': 0.5, 'cheek/cheek-volume-incr': 0.45, 'eyebrows/eyebrows-angle-up': 0.35, 'eyes/eye-scale-incr': 0.15, 'asym/asym-mouth-1-l': 0.4, 'asym/asym-brown-1-r': 0.35, 'neck/neck-scale-horiz-incr': 0.3},
        skin=[('middleage_lightskinned_female_diffuse2', 0.35), ('old_lightskinned_female_diffuse2', 0.65)], tone=[1.02, 0.95, 0.93], flush=0.75, freckles=0.6, lips=(0.35, 0xb0605a),
        wear=[dict(name='male_worksuit01', tone=WORK((0x4a1a11, 0x8e402b), (0xb7aa8a, 0xd6cbb0)), bump=1.2), dict(name='shoes02', tone=[('all', 0x1a130d, 0x8a6a48)])],
        hair='ponytail01', hairc=[0.26, 0.060, 0.018], grey=(0.12, 0.45), brow='eyebrow011', browc=[0.16, 0.055, 0.022], eyes='green', iris=[0.8, 0.8, 0.8],
        hat=('hard', {}), stand=dict(out=14, bend=16, feet=2.0)),

    # Weather. Has been rained on professionally for years, and it shows.
    'smew': dict(
        male=1, age=56, race={'caucasian': 1.0}, muscle=0.48, weight=0.40, height=0.86, tall=1.97,
        face={'armslegs/hand-fingers-distance-decr': 0.7, 'head/head-rectangular': 0.55, 'head/head-scale-vert-incr': 0.35, 'nose/nose-scale-vert-incr': 0.5, 'nose/nose-point-down': 0.5, 'nose/nose-hump-incr': 0.4, 'nose/nose-width2-decr': 0.3, 'eyes/eye-corner2-down': 0.55, 'eyes/eye-bag-incr': 0.6,
              'mouth/mouth-angles-down': 0.45, 'cheek/cheek-volume-decr': 0.55, 'cheek/cheek-bones-incr': 0.4, 'chin/chin-height-incr': 0.35, 'eyebrows/eyebrows-angle-up': 0.6, 'ears/ear-scale-vert-incr': 0.35, 'asym/asym-eye-3-l': 0.3, 'asym/asym-nose-2-r': 0.3},
        skin=[('old_lightskinned_male_diffuse', 0.5), ('middleage_lightskinned_male_diffuse2', 0.5)], tone=[0.97, 0.95, 0.96], flush=0.6, stubble=(0.80, 0x6d6861),
        wear=[dict(name='male_casualsuit05', tone=SUIT05((0xa0670e, 0xe0a628), (0x14202c, 0x2b3c4c), (0x141b22, 0x37424b)), bump=1.2, rough=0.42, shine=1.3, weave=0.15), dict(name='shoes04', tone=[('all', 0x0b0c0d, 0x3a3f3f)], rough=0.4)],
        hair='short02', hairc=[0.36, 0.34, 0.31], grey=(0.5, 0.6), brow='eyebrow012', browc=[0.20, 0.18, 0.16], eyes='ice', iris=[0.62, 0.66, 0.70],
        hat=('sou', {}, dict(room=0.0125)), has=[('mug', {})],
        stand=dict(slouch=7, nod=3, out=7, bend=12, feet=4.8, side=-1, bendL=82, inL=16, turnL=4, gripL=[50, 54, 56, 58], thumbL=((2, 6), (3, 10)), stiff='L')),

    # Sunrises.
    'knot': dict(
        male=0, age=41, race={'caucasian': 0.7, 'african': 0.3}, muscle=0.44, weight=0.80, height=0.46, tall=1.64, cup=0.6, firm=0.45,
        face={'armslegs/hand-fingers-distance-decr': 0.7, 'head/head-round': 0.55, 'head/head-fat-incr': 0.35, 'cheek/cheek-volume-incr': 0.6, 'mouth/mouth-angles-up': 0.45, 'mouth/mouth-dimples-in': 0.6, 'nose/nose-point-width-incr': 0.4, 'nose/nose-scale-depth-decr': 0.15, 'mouth/mouth-scale-horiz-incr': 0.4,
              'eyes/eye-height2-decr': 0.2, 'asym/asym-cheek-1-l': 0.3, 'asym/asym-mouth-2-r': 0.25, 'neck/neck-double-incr': 0.25},
        skin=[('middleage_lightskinned_female_diffuse', 0.6), ('young_lightskinned_female_diffuse2', 0.4)], tone=[1.02, 0.96, 0.90], flush=0.65, freckles=0.35, lips=(0.4, 0xb8605a),
        wear=[dict(name='male_casualsuit03', tone=SUIT03((0xb98a34, 0xe9dcb4), (0x4a3a28, 0x86694a)), bump=1.1), dict(name='shoes01', tone=[('all', 0x2a160c, 0x9a5a34)])],
        hair='long01', hairc=[0.36, 0.17, 0.055], brow='eyebrow006', browc=[0.17, 0.08, 0.035], eyes='brownlight', lash='eyelashes02',
        hat=('sun', {}), has=[('swatches', {})],
        stand=dict(out=15, bend=14, side=-1, bendL=88, inL=20, turnL=-46, gripL=[34, 40, 46, 50], thumbL=((2, 4), (3, 8)), stiff='L')),

    # Umbrella. It hasn't been invented yet.
    'ruff': dict(
        male=1, age=53, race={'asian': 1.0}, muscle=0.46, weight=0.52, height=0.50, tall=1.74,
        face={'armslegs/hand-fingers-distance-decr': 0.7, 'head/head-oval': 0.4, 'eyes/eye-bag-incr': 0.55, 'eyes/eye-corner2-down': 0.25, 'mouth/mouth-angles-down': 0.5, 'mouth/mouth-laugh-lines-in': 0.4, 'nose/nose-width1-incr': 0.25, 'nose/nose-hump-incr': 0.2, 'cheek/cheek-bones-incr': 0.35,
              'chin/chin-width-incr': 0.2, 'eyebrows/eyebrows-angle-up': 0.4, 'asym/asym-brown-1-l': 0.4, 'asym/asym-jaw-2-r': 0.25, 'forehead/forehead-scale-vert-incr': 0.3},
        skin=[('old_lightskinned_male_diffuse2', 0.4), ('middleage_lightskinned_male_diffuse2', 0.6)], tone=[0.95, 0.90, 0.78], flush=0.15, stubble=(0.16, 0x3a3836),
        wear=[dict(name='male_elegantsuit01', tone=[('all', 0x141a22, 0x333f4e, {'keep': 0.36})]), dict(name='shoes04', rough=0.35, shine=1.4)],
        shine=0.55, hair='short04', cut=0.25, hairc=[0.030, 0.028, 0.030], grey=(0.42, 0.42), brow='eyebrow001', browc=[0.025, 0.022, 0.020], eyes='brown', iris=[0.75, 0.62, 0.52],
        has=['brolly'], stand=dict(slouch=4, bendR=34, outR=11, gripR=[46, 48, 50, 52], thumbR=((2, 30), (3, 34)), stiff='R', side=1)),

    # Things that grow. Talks to them, and isn't surprised when they answer.
    'pipit': dict(
        male=0, age=34, race={'caucasian': 0.5, 'african': 0.25, 'asian': 0.25}, muscle=0.58, weight=0.46, height=0.50, tall=1.67, cup=0.42, firm=0.6, ideal=0.6,
        face={'armslegs/hand-fingers-distance-decr': 0.7, 'head/head-oval': 0.4, 'cheek/cheek-bones-incr': 0.4, 'nose/nose-hump-incr': 0.3, 'nose/nose-scale-vert-incr': 0.2, 'mouth/mouth-lowerlip-volume-incr': 0.4, 'mouth/mouth-upperlip-volume-incr': 0.25, 'eyes/eye-corner2-up': 0.3,
              'chin/chin-triangle': 0.25, 'eyebrows/eyebrows-angle-up': 0.7, 'asym/asym-nose-3-l': 0.3, 'asym/asym-eye-5-r': 0.3, 'eyes/eye-scale-incr': 0.15},
        skin=[('young_lightskinned_female_diffuse3', 0.55), ('middleage_darkskinned_female_diffuse', 0.45)], tone=[1.12, 1.06, 1.0], flush=0.3, lips=(0.3, 0x8f4a42),
        wear=[dict(name='female_casualsuit01', tone=[((0,), 0x36432a, 0x59684a, {'flat': 1, 'trim': 0xb9ad84, 'not': BADGE}), ('all', 0x3a3022, 0x85724f, {'dirt': 0.8})], bump=1.2), dict(name='shoes02', tone=[('all', 0x20180f, 0x7f6a48)])],
        hair='braid01', hairc=[0.050, 0.026, 0.015], brow='eyebrow006', browc=[0.035, 0.02, 0.013], eyes='brown', lash='eyelashes03',
        hat=('bucket', {}), has=[('pot', {})], tight=2.0,
        stand=dict(out=11, bend=15, side=1, bendL=86, inL=22, turnL=-10, gripL=[40, 43, 46, 49], thumbL=((2, 2), (3, 6)), stiff='L')),

    # Nights. Speaks quietly, so as not to wake them.
    'whinchat': dict(
        male=1, age=37, race={'african': 1.0}, muscle=0.60, weight=0.40, height=0.62, tall=1.82, ideal=0.65,
        face={'armslegs/hand-fingers-distance-decr': 0.7, 'head/head-oval': 0.5, 'cheek/cheek-bones-incr': 0.5, 'nose/nose-scale-horiz-decr': 0.2, 'eyes/eye-scale-incr': 0.2, 'mouth/mouth-lowerlip-volume-incr': 0.2, 'chin/chin-jaw-drop-decr': 0.2, 'chin/chin-prominent-incr': 0.25,
              'eyebrows/eyebrows-angle-up': 0.3, 'asym/asym-eye-1-l': 0.3, 'asym/asym-mouth-1-r': 0.25, 'eyes/eye-eyefold-down': 0.25},
        skin=[('young_darkskinned_male_diffuse', 0.55), ('middleage_darkskinned_male_diffuse', 0.45)], tone=[1.28, 1.24, 1.22], flush=0.1, stubble=(0.5, 0x0d0a09), shaved=(0.82, 0x0e0b0a), surface={'pore': 0.26},
        wear=[dict(name='male_casualsuit02', tone=[((1,), 0x141933, 0x2a3059, {'flat': 1, 'trim': 0x6e79a4, 'not': [[0.45, 0.06, 0.76, 0.32]]}), ('all', 0x10121c, 0x3a3f52)], bump=1.2), dict(name='shoes04', rough=0.45)],
        hair=None, hairc=[0.012, 0.010, 0.010], brow='eyebrow001', browc=[0.012, 0.010, 0.009], eyes='brown', iris=[0.55, 0.45, 0.4],
        hat=('beanie', {}, dict(up=0.030)), has=[('lantern', {})],
        stand=dict(out=8, bend=10, side=-1, outL=11, bendL=16, gripL=[58, 62, 64, 66], thumbL=((2, 26), (3, 30)), stiff='L')),

    # Retired from volcanoes. Never quite got it out of his hair.
    'stint': dict(
        male=1, age=74, race={'caucasian': 1.0}, muscle=0.42, weight=0.46, height=0.46, tall=1.71,
        face={'armslegs/hand-fingers-distance-decr': 0.7, 'head/head-oval': 0.3, 'nose/nose-volume-incr': 0.6, 'nose/nose-point-width-incr': 0.5, 'nose/nose-hump-incr': 0.25, 'eyes/eye-scale-incr': 0.35, 'eyes/eye-bag-incr': 0.4, 'mouth/mouth-angles-up': 0.35, 'mouth/mouth-scale-horiz-incr': 0.4,
              'ears/ear-scale-incr': 0.55, 'ears/ear-wing-incr': 0.4, 'chin/chin-prognathism-incr': 0.25, 'cheek/cheek-volume-decr': 0.3, 'asym/asym-brown-2-l': 0.5, 'asym/asym-mouth-1-l': 0.4, 'forehead/forehead-scale-vert-incr': 0.4},
        skin=[('old_lightskinned_male_diffuse', 0.55), ('old_lightskinned_male_diffuse2', 0.45)], tone=[0.99, 0.94, 0.92], flush=0.7, spots=0.9, stubble=(0.28, 0xa39c92),
        wear=[dict(name='male_casualsuit01', tone=SUIT01((0x40160d, 0x84402b), (0x25262a, 0x5a5c60)), bump=1.1), dict(name='shoes01', tone=[('all', 0x160d08, 0x5c3a24)])],
        shine=0.55, hair='short04', cut=0.3, hairc=[0.52, 0.50, 0.46], brow='eyebrow012', browc=[0.42, 0.40, 0.37], eyes='grey', iris=[0.62, 0.62, 0.62],
        grows=[dict(where='wild', n=780, long=0.072, wide=0.027, fall=1.3, lift=0.45, mess=0.35, curl=1.1, seg=3, up=0.85, back=-0.55, cols=(4, 8)),
               dict(where='fringe', n=60, long=0.050, wide=0.022, fall=0.2, lift=0.8, mess=0.45, curl=1.1, seg=3, cols=(4, 8))], stand=dict(slouch=5, out=12, bend=20, side=1)),

    # Accounts. Everything adds up eventually; that's how he knows something's wrong.
    'dotterel': dict(
        male=1, age=47, race={'caucasian': 0.6, 'asian': 0.25, 'african': 0.15}, muscle=0.40, weight=0.46, height=0.52, tall=1.75,
        face={'armslegs/hand-fingers-distance-decr': 0.7, 'head/head-invertedtriangular': 0.35, 'nose/nose-scale-vert-incr': 0.4, 'nose/nose-width1-decr': 0.3, 'nose/nose-curve-convex': 0.4, 'mouth/mouth-scale-horiz-decr': 0.25, 'mouth/mouth-upperlip-volume-decr': 0.3, 'eyes/eye-bag-incr': 0.35,
              'chin/chin-prominent-decr': 0.2, 'forehead/forehead-scale-vert-incr': 0.35, 'eyebrows/eyebrows-angle-up': 0.5, 'asym/asym-ear-1-l': 0.4, 'asym/asym-nose-4-l': 0.3, 'ears/ear-wing-incr': 0.25},
        skin=[('middleage_lightskinned_male_diffuse', 0.55), ('middleage_darkskinned_male_diffuse', 0.45)], tone=[1.18, 1.10, 1.0], flush=0.15, stubble=(0.40, 0x1d1815),
        wear=[dict(name='male_casualsuit03', tone=SUIT03((0x203f36, 0xd9d2ba), (0x14181a, 0x343a3c)), bump=1.0), dict(name='shoes04', rough=0.35, shine=1.4)],
        shine=0.55, hair='short04', hairc=[0.018, 0.014, 0.012], grey=(0.22, 0.4), brow='eyebrow011', browc=[0.018, 0.013, 0.011], eyes='brown', iris=[0.7, 0.6, 0.5],
        hat=('visor', {}, dict(up=0.030, over=True, room=0.003)), has=['glasses', ('ledger', {})],
        stand=dict(out=8, bend=18, slouch=4, side=1, bendL=112, inL=48, outL=13, turnL=-30, gripL=[16, 16, 18, 20], thumbL=((2, 4), (3, 8)), stiff='L')),

    # The apprentice. First week.
    'siskin': dict(
        male=0, age=20, race={'caucasian': 1.0}, muscle=0.48, weight=0.42, height=0.44, tall=1.61, cup=0.40, firm=0.7,
        face={'armslegs/hand-fingers-distance-decr': 0.7, 'head/head-oval': 0.35, 'nose/nose-point-up': 0.3, 'nose/nose-scale-vert-decr': 0.2, 'nose/nose-width2-incr': 0.2, 'mouth/mouth-scale-horiz-incr': 0.25, 'mouth/mouth-lowerlip-volume-incr': 0.15, 'ears/ear-wing-incr': 0.5, 'ears/ear-scale-incr': 0.2,
              'eyes/eye-scale-incr': 0.2, 'chin/chin-height-decr': 0.15, 'asym/asym-eye-2-r': 0.3, 'asym/asym-mouth-2-l': 0.3, 'eyebrows/eyebrows-trans-up': 0.3},
        skin=[('young_lightskinned_female_diffuse', 0.5), ('young_lightskinned_female_diffuse2', 0.5)], tone=[1.02, 0.97, 0.94], flush=0.5, freckles=1.0, lips=(0.25, 0xb5675e),
        wear=[dict(name='male_worksuit01', tone=WORK((0x776d52, 0xc9bf9f), (0x5c1f1a, 0x84352b)), bump=1.2), dict(name='shoes01', tone=[('all', 0x23140c, 0x84502f)])],
        hair='short02', cut=0.3, hairc=[0.30, 0.095, 0.028], brow='eyebrow010', browc=[0.15, 0.06, 0.025], eyes='bluegreen', iris=[0.66, 0.60, 0.58], lash='eyelashes02',
        grows=[dict(where='wild', n=430, long=0.043, wide=0.013, fall=1.1, lift=0.16, mess=0.30, curl=0.8, seg=3, up=0.35, back=0.45, above=7.55, cols=(0, 8)),
               dict(where='fringe', n=90, long=0.052, wide=0.013, fall=1.7, lift=0.40, mess=0.30, curl=0.6, seg=4, cols=(0, 8))],
        stand=dict(out=8, bend=12, side=-1, feet=3)),

    # Moving things. Anything that kicks, bites or has to be asked twice.
    'wheatear': dict(
        male=1, age=55, race={'caucasian': 0.75, 'african': 0.25}, muscle=0.80, weight=0.74, height=0.60, tall=1.83,
        face={'armslegs/hand-fingers-distance-decr': 0.7, 'head/head-square': 0.5, 'head/head-fat-incr': 0.15, 'neck/neck-scale-horiz-incr': 0.6, 'nose/nose-scale-horiz-incr': 0.4, 'nose/nose-curve-concave': 0.25, 'nose/nose-volume-incr': 0.35, 'chin/chin-width-incr': 0.5, 'chin/chin-height-incr': 0.2,
              'cheek/cheek-volume-incr': 0.25, 'eyes/eye-bag-incr': 0.3, 'eyes/eye-eyefold-down': 0.35, 'eyes/eye-corner2-down': 0.25, 'mouth/mouth-laugh-lines-in': 0.4, 'mouth/mouth-scale-horiz-incr': 0.35, 'ears/ear-scale-incr': 0.25,
              'asym/asym-nose-2-l': 0.55, 'asym/asym-brown-1-r': 0.3, 'asym/asym-ear-1-r': 0.4, 'stomach/stomach-pregnant-incr': 0.10},
        skin=[('middleage_lightskinned_male_diffuse', 0.55), ('old_lightskinned_male_diffuse', 0.45)], tone=[0.93, 0.86, 0.80], flush=0.6, stubble=(0.55, 0x5a4a3c), spots=0.4, scratches=1.0,
        wear=[dict(name='male_casualsuit03', tone=SUIT03((0x2f4a5e, 0x9db4bd), (0x3a3126, 0x6f604a)), bump=1.1, roll=0.42), dict(name='shoes02', tone=[('all', 0x1c130b, 0x6e4d2e)])],
        hair='short01', cut=0.3, hairc=[0.23, 0.135, 0.062], grey=(0.30, 0.42), brow='eyebrow009', browc=[0.15, 0.09, 0.045], eyes='brownlight', iris=[0.8, 0.72, 0.6],
        grows=[dict(where='wild', n=420, long=0.034, wide=0.012, fall=0.8, lift=0.20, mess=0.38, curl=1.0, seg=3, up=0.5, back=0.0, above=7.5, cols=(0, 8))],
        has=[('apron', {}), ('straw', {}), ('bandage', {})], stand=dict(out=13, bend=17, side=1, feet=5.2)),

    # Whose shop it is.
    'niece': dict(
        male=0, age=66, race={'african': 0.75, 'caucasian': 0.25}, muscle=0.52, weight=0.50, height=0.60, tall=1.74, cup=0.45, firm=0.35, ideal=0.6,
        face={'armslegs/hand-fingers-distance-decr': 0.7, 'head/head-oval': 0.35, 'cheek/cheek-bones-incr': 0.5, 'chin/chin-width-decr': 0.35, 'chin/chin-triangle': 0.2, 'nose/nose-scale-horiz-decr': 0.35, 'nose/nose-scale-vert-decr': 0.2, 'mouth/mouth-laugh-lines-in': 0.45, 'mouth/mouth-lowerlip-volume-incr': 0.15, 'chin/chin-prominent-incr': 0.3,
              'eyes/eye-eyefold-down': 0.3, 'eyes/eye-bag-incr': 0.25, 'asym/asym-brown-1-l': 0.35, 'asym/asym-mouth-1-r': 0.3, 'eyebrows/eyebrows-angle-up': 0.2},
        skin=[('old_darkskinned_female_diffuse', 0.65), ('old_lightskinned_female_diffuse2', 0.35)], tone=[1.10, 1.06, 1.04], flush=0.2, spots=0.4, lips=(0.65, 0x86302f),
        wear=[dict(name='male_elegantsuit01', tone=[('all', 0x0d1c18, 0x223f36, {'keep': 0.36, 'light': 0xefe6d0})]), dict(name='shoes04', rough=0.32, shine=1.5)],
        hair='long01', hairc=[0.60, 0.58, 0.55], brow='eyebrow006', browc=[0.20, 0.18, 0.17], eyes='brown', iris=[0.6, 0.5, 0.42], lash='eyelashes02',
        hat=('fedora', dict(tone=[('all', 0x0c1a16, 0x25423a)])), has=['medal', 'earrings'], stand=dict(out=8, bend=11, side=-1)),
}

# Everybody else. Four people, thinned out and handed round: `faces` are other noses and chins for the same head,
# `hats` other hats for it, and cloth with `dye` comes in three greys for extras.js to colour in.
FEW = ['blinkL', 'blinkR', 'slitL', 'slitR', 'upL', 'upR', 'inL', 'inR', 'smileL', 'smileR', 'open', 'round', 'press']
THIN = {'skin': 0.34, 'cloth': 0.40, 'hair': 0.42, 'mouth': 0.25, 'eye': 0.5, 'hat': 0.40}
SHOES = dict(name='shoes01', tone=[('all', 0, 0)], size=512)
EXTRA = dict(dye=True, tight=2.0, moves=FEW, thin=THIN, sheet=768)

EXTRAS = {
    # Jumper.
    'hand-a': dict(
        EXTRA, male=1, age=36, race={'african': 0.5, 'caucasian': 0.5}, muscle=0.62, weight=0.52, height=0.56, tall=1.79,
        face={'armslegs/hand-fingers-distance-decr': 0.7, 'head/head-oval': 0.3, 'nose/nose-hump-incr': 0.2, 'cheek/cheek-bones-incr': 0.3, 'eyebrows/eyebrows-angle-up': 0.3, 'asym/asym-nose-1-l': 0.3},
        faces=[{'nose/nose-scale-horiz-incr': 0.8, 'chin/chin-width-incr': 0.9, 'mouth/mouth-scale-horiz-incr': 0.5, 'cheek/cheek-volume-incr': 0.6}, {'nose/nose-scale-vert-incr': 0.7, 'nose/nose-point-down': 0.6, 'cheek/cheek-volume-decr': 0.8, 'chin/chin-height-incr': 0.5}],
        skin=[('middleage_darkskinned_male_diffuse', 0.5), ('middleage_lightskinned_male_diffuse', 0.5)], tone=[1.12, 1.06, 1.02], flush=0.2, stubble=(0.5, 0x1d1713),
        wear=[dict(name='male_casualsuit02', tone=[((1,), 0, 0, {'flat': 1, 'not': [[0.45, 0.06, 0.76, 0.32]]}), ('all', 0, 0)], bump=1.2), SHOES],
        hair='short01', hairc=[0.05, 0.03, 0.02], brow='eyebrow001', browc=[0.03, 0.02, 0.015], eyes='brown', hat=('beanie', dict(c=0xb4b4b4, trim=0xe4e4e4)), hats=[('cap', dict(c=0x9a9a9a)), ('hard', {})],
        stand=dict(out=11, bend=14)),
    # Dungarees.
    'hand-b': dict(
        EXTRA, male=0, age=44, race={'caucasian': 0.6, 'asian': 0.4}, muscle=0.56, weight=0.58, height=0.46, tall=1.67, cup=0.42, firm=0.5,
        face={'armslegs/hand-fingers-distance-decr': 0.7, 'head/head-round': 0.4, 'cheek/cheek-volume-incr': 0.3, 'mouth/mouth-dimples-in': 0.4, 'eyebrows/eyebrows-angle-up': 0.5, 'asym/asym-mouth-1-l': 0.3},
        faces=[{'nose/nose-hump-incr': 0.7, 'nose/nose-scale-vert-incr': 0.5, 'cheek/cheek-volume-decr': 0.7, 'chin/chin-triangle': 0.5}, {'nose/nose-point-up': 0.6, 'mouth/mouth-scale-horiz-incr': 0.7, 'chin/chin-prominent-incr': 0.6, 'cheek/cheek-volume-incr': 0.5}],
        skin=[('middleage_lightskinned_female_diffuse', 0.5), ('middleage_lightskinned_female_diffuse2', 0.5)], tone=[1.02, 0.96, 0.92], flush=0.5, freckles=0.3, lips=(0.3, 0xb0605a),
        wear=[dict(name='male_worksuit01', tone=[((0,), 0, 0, {'flat': 1}), (('all',), 0, 0)], bump=1.2), SHOES],
        hair='short02', hairc=[0.20, 0.11, 0.05], brow='eyebrow006', browc=[0.10, 0.06, 0.03], eyes='brownlight', hat=('hard', {}), hats=[('bucket', dict(c=0xa8a8a8, band=0x6a6a6a)), ('cap', dict(c=0x9a9a9a))],
        stand=dict(out=13, bend=15, side=-1)),
    # Coat.
    'hand-c': dict(
        EXTRA, male=1, age=60, race={'caucasian': 0.8, 'asian': 0.2}, muscle=0.52, weight=0.68, height=0.48, tall=1.73,
        face={'armslegs/hand-fingers-distance-decr': 0.7, 'head/head-square': 0.4, 'nose/nose-volume-incr': 0.4, 'eyes/eye-bag-incr': 0.4, 'eyebrows/eyebrows-angle-up': 0.4, 'ears/ear-scale-incr': 0.4, 'asym/asym-jaw-1-r': 0.3, 'stomach/stomach-pregnant-incr': 0.2},
        faces=[{'nose/nose-hump-incr': 0.8, 'nose/nose-scale-vert-incr': 0.6, 'cheek/cheek-volume-decr': 0.9, 'chin/chin-prominent-incr': 0.5}, {'nose/nose-scale-horiz-incr': 0.9, 'chin/chin-width-incr': 0.8, 'neck/neck-double-incr': 0.8, 'mouth/mouth-scale-horiz-incr': 0.5}],
        skin=[('old_lightskinned_male_diffuse2', 0.5), ('middleage_lightskinned_male_diffuse2', 0.5)], tone=[0.95, 0.91, 0.88], flush=0.6, stubble=(0.4, 0x7a746c), spots=0.4,
        wear=[dict(name='male_casualsuit05', tone=[((0, 1), 0, 0), ((2,), 0, 0), ((3,), 0, 0)], bump=1.1), SHOES],
        hair='short02', hairc=[0.34, 0.31, 0.27], grey=(0.4, 0.5), brow='eyebrow009', browc=[0.16, 0.14, 0.12], eyes='grey', hat=('cap', dict(c=0x9a9a9a)), hats=[('hard', {}), ('beanie', dict(c=0xb4b4b4, trim=0xe4e4e4))],
        stand=dict(out=12, bend=14, slouch=3)),
    # T-shirt. Doesn't believe in hats.
    'hand-d': dict(
        EXTRA, male=0, age=27, race={'african': 0.5, 'caucasian': 0.3, 'asian': 0.2}, muscle=0.55, weight=0.45, height=0.52, tall=1.69, cup=0.4, firm=0.65,
        face={'armslegs/hand-fingers-distance-decr': 0.7, 'head/head-oval': 0.4, 'cheek/cheek-bones-incr': 0.3, 'eyes/eye-scale-incr': 0.15, 'eyebrows/eyebrows-angle-up': 0.6, 'mouth/mouth-lowerlip-volume-incr': 0.2, 'asym/asym-eye-1-l': 0.2},
        faces=[{'nose/nose-scale-horiz-decr': 0.7, 'nose/nose-hump-incr': 0.5, 'chin/chin-triangle': 0.7, 'mouth/mouth-scale-horiz-decr': 0.4}, {'nose/nose-point-width-incr': 0.6, 'cheek/cheek-volume-incr': 0.7, 'chin/chin-width-incr': 0.6, 'mouth/mouth-scale-horiz-incr': 0.5}],
        skin=[('young_darkskinned_female_diffuse', 0.5), ('young_lightskinned_female_diffuse3', 0.5)], tone=[1.10, 1.05, 1.0], flush=0.2, lips=(0.3, 0x8f4a42),
        wear=[dict(name='female_casualsuit01', tone=[((0,), 0, 0, {'flat': 1, 'not': BADGE}), ('all', 0, 0)], bump=1.2), SHOES],
        hair='ponytail01', hairc=[0.06, 0.035, 0.02], brow='eyebrow010', browc=[0.04, 0.025, 0.015], eyes='brown', lash='eyelashes03',
        stand=dict(out=10, bend=14)),
}
