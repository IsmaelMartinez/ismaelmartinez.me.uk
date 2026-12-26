"""Renders the country behind each act as one wide panorama, and a mask of its water.

Not in CI. Needs `pip install bpy numpy scipy` (the trees are grown by
`scripts/grandprix/species.py`):

    python3 scripts/critters/land.py <out dir> <act 0-3>

A real landscape in metres, seen from a hilltop, with the air thickening over
distance. The sky is left clear so that the game can drift clouds behind the
hills. Each level looks at a different 320-unit stretch of the 480 rendered.
"""
import json
import math
import os
import sys
import numpy as np
import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, '..', 'grandprix')]
from stage import *
from relief import *
from species import grow, SPECIES

OUT, ACT = sys.argv[1], int(sys.argv[2])
SS = float(os.environ.get('SS', 4))
SAMPLES = int(os.environ.get('SAMPLES', 24))
WIDE, TALL, HORIZON = 480, 200, 112   # level units; the horizon is this far down
FOV = math.radians(74)
EYE = [20, 15, 16, 17][ACT]
FOCAL = (WIDE / 2) / math.tan(FOV / 2)
rng = np.random.default_rng(40 + ACT)
c = lambda h: np.array(srgb(h))

HAZE = ['#bfe4f4', '#fbdcae', '#bcd6f3', '#c5809f'][ACT]
AIR = [1000, 1500, 1700, 1500][ACT]    # metres over which the air takes hold
FAR = [0.24, 0.05, 0.22, 0.06][ACT]     # how much of the very furthest hills still shows through it
BASE = [0.06, 0.05, 0.06, 0.06][ACT] # and what it already hides at our feet

s = reset(SAMPLES, True)
s.cycles.denoising_input_passes = 'RGB_ALBEDO_NORMAL'
if ACT == 0:
    world(c('#5fb0f0') * 1.1, c('#d8f0fb'), 0.95)
    sun('sun', (0.5, 0.75, -0.62), 5.0, 0.02, (1.0, 0.93, 0.78))
elif ACT == 1:
    world(c('#4fb6de'), c('#ffe3b4'), 0.85)
    sun('sun', (0.75, 0.5, -0.55), 4.8, 0.02, (1.0, 0.86, 0.66))
elif ACT == 2:
    world(c('#6fb2f0'), c('#f4ecfb'), 0.9)
    sun('sun', (0.7, 0.45, -0.5), 3.4, 0.03, (1.0, 0.92, 0.84))
else:
    world(c('#7a55c0'), c('#ffb27c'), 1.0)
    sun('sun', (0.9, -0.12, -0.24), 5.2, 0.04, (1.0, 0.62, 0.36))
    sun('fill', (0.1, 0.9, -0.4), 0.9, 0.6, (0.86, 0.66, 1.0))

cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
s.collection.objects.link(cam)
s.camera = cam
cam.location, cam.rotation_euler = (0, 0, EYE), (math.pi / 2, 0, 0)
cam.data.angle = FOV
cam.data.clip_end = 20000
cam.data.shift_y = (HORIZON - TALL / 2) / WIDE
s.render.resolution_x, s.render.resolution_y = int(WIDE * SS), int(TALL * SS)


def screen(x, y, z=0.0):
    """Where a place in the world lands, in level units from the panorama's left and top."""
    return WIDE / 2 + x / y * FOCAL, HORIZON - (z - EYE) / y * FOCAL


MARKS = {}


def mark(kind, x, y, z, size=1.0):
    """Notes a spot the game animates: where it shows, and how big `size` metres are there."""
    sx, sy = screen(x, y, z)
    MARKS.setdefault(kind, []).append([round(sx, 2), round(sy, 2), round(size / y * FOCAL, 2)])


def at(sx, y):
    """The world x that shows at screen column `sx` when it stands `y` metres off."""
    return (sx - WIDE / 2) / FOCAL * y


def airy(m, more=0.0):
    """Puts the air between the camera and a material."""
    t = m.node_tree
    o = t.nodes['Material Output']
    was = o.inputs[0].links[0].from_socket
    d = t.nodes.new('ShaderNodeCameraData')
    q = t.nodes.new('ShaderNodeMath')
    q.operation = 'DIVIDE'
    q.inputs[1].default_value = -AIR
    e = t.nodes.new('ShaderNodeMath')
    e.operation = 'EXPONENT'
    k = t.nodes.new('ShaderNodeMath')
    k.operation = 'MULTIPLY'
    k.inputs[1].default_value = 1 - BASE - more - FAR
    p = t.nodes.new('ShaderNodeMath')
    p.inputs[1].default_value = FAR
    t.links.new(k.outputs[0], p.inputs[0])
    v = t.nodes.new('ShaderNodeMath')
    v.operation = 'SUBTRACT'
    v.inputs[0].default_value = 1.0
    g = t.nodes.new('ShaderNodeEmission')
    g.inputs[0].default_value = (*srgb(HAZE), 1)
    x = t.nodes.new('ShaderNodeMixShader')
    t.links.new(d.outputs['View Distance'], q.inputs[0])
    t.links.new(q.outputs[0], e.inputs[0])
    t.links.new(e.outputs[0], k.inputs[0])
    t.links.new(p.outputs[0], v.inputs[1])
    t.links.new(v.outputs[0], x.inputs[0])
    t.links.new(was, x.inputs[1])
    t.links.new(g.outputs[0], x.inputs[2])
    t.links.new(x.outputs[0], o.inputs[0])
    return m


def mat(name, *a, **k):
    return airy(material(name, *a, **k))


def country(height, colour, near=9, far=5200, rows=1000, cols=1500, rough=0.9, name='land', sheen=0.0):
    """Ground sampled evenly on the screen rather than on the map."""
    y = near * (far / near) ** np.linspace(0, 1, rows)
    u = np.linspace(-1.12, 1.12, cols) * math.tan(FOV / 2)
    Y, U = np.meshgrid(y, u, indexing='ij')
    X = U * Y
    Z = height(X, Y)
    gy = np.gradient(Z, axis=0) / np.gradient(Y, axis=0)
    gx = np.gradient(Z, axis=1) / np.maximum(np.gradient(X, axis=1), 1e-6)
    C = colour(X, Y, Z, np.hypot(gx, gy))
    V = np.stack([X, Y, Z], -1).reshape(-1, 3)
    return mesh(name, V, grid(cols, rows), [mat(name, '#ffffff', rough, vertex='col', sheen=sheen)], colour=C.reshape(-1, 3).clip(0, 1), smooth=True)


# --- Trees ------------------------------------------------------------------

GROWN = {}


def tree(kind, seed=7, tint=(1.7, 1.7, 1.3), spec=None):
    key = (kind, seed)
    if key in GROWN:
        return GROWN[key]
    if spec:
        SPECIES[kind] = spec
    v, f, col, wood = grow(kind, seed)
    col = col.copy()
    leaf = np.unique(f[wood:])
    col[leaf] = (col[leaf] * np.array(tint)).clip(0, 1)
    ms = [mat(f'wood{kind}{seed}', '#ffffff', 0.8, vertex='col'), mat(f'leaf{kind}{seed}', '#ffffff', 0.5, vertex='col', through=0.35)]
    o = mesh(f'{kind}{seed}', v, f, ms, colour=col, which=np.r_[np.zeros(wood, int), np.ones(len(f) - wood, int)])
    s.collection.objects.unlink(o)
    GROWN[key] = o.data
    return o.data


def plant(data, x, y, z, size=1.0, turn=None):
    o = bpy.data.objects.new('p', data)
    o.location = (x, y, z)
    o.scale = (size * rng.uniform(0.9, 1.1),) * 2 + (size,)
    o.rotation_euler = (0, 0, rng.uniform(0, 6.28) if turn is None else turn)
    s.collection.objects.link(o)
    return o


def ground_at(h, x, y):
    return float(h(np.array([[x]], float), np.array([[y]], float))[0, 0])


def water(level, y0, y1, col, bump=0.12, size=3.0, rough=0.04, shine=0.9):
    """A sheet of water: mirror, tint and wind, with the ripples drawn out by distance."""
    x = y1 * math.tan(FOV / 2) * 1.2
    o = mesh('water', [(-x, y0, level), (x, y0, level), (x, y1, level), (-x, y1, level)], [(0, 1, 2, 3)])
    m = material('water', col, rough)
    t = m.node_tree
    b = t.nodes['Principled BSDF']
    b.inputs['IOR'].default_value = 1.33
    b.inputs['Specular IOR Level'].default_value = shine
    co = t.nodes.new('ShaderNodeTexCoord')
    mp = t.nodes.new('ShaderNodeMapping')
    mp.inputs['Scale'].default_value = (1 / size / 2.6, 1 / size, 1)
    n = t.nodes.new('ShaderNodeTexNoise')
    n.inputs['Detail'].default_value = 5
    n.inputs['Scale'].default_value = 1
    bp = t.nodes.new('ShaderNodeBump')
    bp.inputs['Strength'].default_value = bump
    bp.inputs['Distance'].default_value = size * 0.4
    t.links.new(co.outputs['Object'], mp.inputs[0])
    t.links.new(mp.outputs[0], n.inputs['Vector'])
    t.links.new(n.outputs[0], bp.inputs['Height'])
    t.links.new(bp.outputs[0], b.inputs['Normal'])
    o.data.materials.append(airy(m, 0.0))
    return o


def crown_mask(sheet):
    """A second picture, white where the water shows and clear elsewhere."""
    white = bpy.data.materials.new('white')
    white.use_nodes = True
    t = white.node_tree
    e = t.nodes.new('ShaderNodeEmission')
    t.links.new(e.outputs[0], t.nodes['Material Output'].inputs[0])
    for o in s.objects:
        if o.type in ('MESH', 'CURVE') and o != sheet:
            o.is_holdout = True
    sheet.data.materials[0] = white
    s.cycles.samples = 16
    s.cycles.use_denoising = False


# --- Act I: a summer valley ---------------------------------------------------

def meadow():
    lake = lambda x, y: np.hypot((x - 60 - 0.16 * y) / (150 + 40 * np.sin(x / 70)), (y - 420) / 120)

    def height(x, y):
        k = step(20, 160, y)
        h = -9 + 5 * (fbm(x / 60, y / 60, 1, 4) - 0.5) * 2
        h += k * (34 * (fbm(x / 330, y / 420, 2, 4) - 0.42) + 9 * (fbm(x / 90, y / 110, 3, 4) - 0.5))
        h += step(600, 1700, y) * 190 * fbm(x / 900, y / 1100, 5, 5) ** 1.25
        far = step(2100, 3900, y)
        # Folded peaks: each finer ridge rides on the one before, so spurs run down from the crests.
        r, amp, f, w = 0, 1.0, 1 / 1700, 1.0
        for o in range(7):
            q = (1 - np.abs(2 * noise(x * f + 17 * o, y * f + 5 * o, 60 + o) - 1)) ** 2 * w
            w = np.clip(q * 1.8, 0, 1)
            r = r + amp * q
            amp *= 0.5
            f *= 2.1
        h += far * 430 * np.maximum(0, r - 0.35)
        h += (1 - step(40, 95, y)) * 6 * step(0.1, 1.2, np.abs(x) / np.maximum(y, 1))
        d = lake(x, y)
        h = lerp(np.full_like(h, -16.0), np.maximum(h, -12.4 + 6 * (d - 1)), step(0.86, 1.25, d))
        return h
    WATER = -12.4

    def colour(x, y, z, sl):
        lush, dry, hay, dark = c('#5fae2e'), c('#a9c94a'), c('#e2cf63'), c('#3f8a2c')
        n = fbm(x / 40, y / 60, 11, 5)
        col = lerp(lush, dry, step(0.38, 0.72, n)[..., None])
        # Fields: patches with their own crop and mown lines.
        a, b, who = cells(x / 130 + 0.3 * fbm(x / 200, y / 200, 4, 2), y / 190, 6)
        field = step(140, 260, y) * (1 - step(1300, 1900, y))
        kind = np.floor(who * 5).astype(int)
        crop = np.stack([c('#8fc540'), c('#d9cd5c'), c('#6fb53a'), c('#b6d455'), c('#5aa336')])[kind]
        rows_ = 0.93 + 0.07 * np.sin((x * np.cos(who * 9) + y * np.sin(who * 9)) * 0.9)
        col = lerp(col, crop * rows_[..., None], (field * step(0.02, 0.05, b - a) * 0.85)[..., None])
        col = lerp(col, dark, (field * (1 - step(0.012, 0.035, b - a)) * 0.9)[..., None])
        # Wild flowers in drifts on the near slope.
        near = 1 - step(60, 170, y)
        for seed, tint in ((21, '#fff6d8'), (22, '#ffd23f'), (23, '#f27fa9')):
            drift = step(0.56, 0.7, fbm(x / 13, y / 17, seed, 3)) * (noise(x * 3.1, y * 2.2, seed) > 0.7)
            col = lerp(col, c(tint), (drift * near * 0.75)[..., None])
        shore = step(WATER + 1.0, WATER + 0.2, z) if False else 1 - step(0.2, 1.1, z - WATER)
        col = lerp(col, c('#d9cfa0'), (shore * (y < 700))[..., None])
        rockc = lerp(c('#5f7a66'), c('#ffffff'), step(330, 470, z + 120 * (fbm(x / 120, y / 90, 17, 4) - 0.5))[..., None])
        col = lerp(col, rockc, (step(2100, 2900, y) * step(0.12, 0.45, sl))[..., None])
        col = lerp(col, c('#4f9650'), (step(1500, 2100, y) * (1 - step(2300, 2900, y)) * 0.6)[..., None])
        return col * (0.86 + 0.28 * fbm(x / 6, y / 8, 15, 4))[..., None]
    country(height, colour)
    sheet = water(WATER, 60, 1500, c('#2f86a8'), 0.10, 4.0)
    kinds = [tree('oak', 3, (3.3, 3.2, 2.0)), tree('maple', 5, (3.4, 3.0, 1.9)), tree('birch', 2, (2.9, 2.6, 2.0)), tree('poplar', 4, (2.5, 2.6, 1.7))]
    # Copses and hedgerow trees, thick on the middle hills.
    n = 0
    while n < 560:
        y = 95 * (1900 / 95) ** rng.random() ** 0.8
        x = rng.uniform(-1.1, 1.1) * math.tan(FOV / 2) * y
        w = float(fbm(np.array([x / 95]), np.array([y / 140]), 31, 3)[0])
        if w < 0.55 + 0.16 * (y < 260) or lake(x, y) < 1.22:
            continue
        z = ground_at(height, x, y)
        plant(kinds[min(3, int(rng.random() ** 1.4 * 4))], x, y, z - 0.4, rng.uniform(0.65, 1.15))
        n += 1
    for sx, y, k, size in ((34, 62, 0, 0.75), (300, 74, 1, 0.9), (452, 58, 0, 0.8), (346, 120, 2, 0.8), (12, 90, 2, 0.8)):
        x = at(sx, y)
        plant(kinds[k], x, y, ground_at(height, x, y) - 0.5, size)
    for sx in (246, 275, 368):
        y = 285
        x = at(sx, y)
        plant(tree('willow', 2, (1.7, 1.7, 1.4)), x, y, max(WATER, ground_at(height, x, y)) - 0.2, 1.0)
    mill(at(142, 175), 175, ground_at(height, at(142, 175), 175))
    for sx, y, r in ((214, 330, 0.3), (224, 350, -0.5), (232, 322, 1.0), (404, 260, 0.4), (415, 285, -0.3)):
        x = at(sx, y)
        cottage(x, y, max(WATER + 1.0, ground_at(height, x, y)), r)
    sheep = mat('wool', '#fff8ea', 0.9)
    face = mat('sheep', '#3b3130', 0.8)
    for k in range(26):
        cx, y = (at(80, 130), 130) if k < 14 else (at(350, 175), 175)
        x, y = cx + rng.normal(0, 9), y + rng.normal(0, 13)
        z = ground_at(height, x, y)
        ball('sheep', (0.95, 0.6, 0.62), (x, y, z + 1.0), sheep, seg=12)
        ball('head', (0.34, 0.26, 0.3), (x + rng.choice([-1, 1]) * 1.0, y, z + 1.15), face, seg=10)
    return sheet


def mill(x, y, z):
    white, roof, wood, glass = mat('lime', '#fdf4e0', 0.85), mat('cap', '#c9543a', 0.7), mat('oakwood', '#8a5a38', 0.8), mat('pane', '#4f7f96', 0.2)
    lathe('tower', [(5.0, -2), (4.6, 1), (3.4, 13.5), (0, 13.5)], white, None, (x, y, z), 40)
    lathe('band', [(4.75, 0.6), (4.85, 0.7), (4.8, 1.6), (4.6, 1.7)], mat('base', '#a89a8a', 0.9), None, (x, y, z), 40)
    lathe('cap', [(3.95, 13.2), (3.9, 13.8), (3.0, 16.0), (1.4, 17.7), (0, 18.2)], roof, None, (x, y, z), 40)
    box('door', (1.8, 0.6, 3.4), (x, y - 4.7, z + 1.6), wood)
    for h_ in (6.0, 10.0):
        box('frame', (1.7, 0.5, 2.0), (x, y - 4.15 + h_ * 0.02, z + h_), white, None, 0.05)
        box('pane', (1.1, 0.6, 1.4), (x, y - 4.2 + h_ * 0.02, z + h_), glass)
    box('axle', (0.7, 3.4, 0.7), (x, y - 4.3, z + 14.6), wood)
    # Where the game hangs the turning sails.
    mark('sails', x, y - 6, z + 14.6, 11.5)


def cottage(x, y, z, turn, walls='#fff3da', tiles='#d2674a', size=1.0, glow=False, snow=False):
    e = bpy.data.objects.new('cottage', None)
    s.collection.objects.link(e)
    e.location, e.rotation_euler, e.scale = (x, y, z), (0, 0, turn), (size,) * 3
    w = mat('w' + walls, walls, 0.85)
    r = mat('r' + tiles, tiles, 0.75)
    p = airy(material('p', '#ffd98a', 0.3, glow=3.0)) if glow else mat('p', '#53788c', 0.2)
    box('walls', (11, 7, 6), (0, 0, 2), w, e)
    V = [(-6.2, -4.4, 4.6), (6.2, -4.4, 4.6), (6.2, 0, 8.6), (-6.2, 0, 8.6), (-6.2, 4.4, 4.6), (6.2, 4.4, 4.6)]
    o = mesh('roof', V, [(0, 1, 2, 3), (3, 2, 5, 4)], [r], parent=e)
    o.modifiers.new('t', 'SOLIDIFY').thickness = 0.5
    for k in (-1, 1):
        mesh('gable', [(k * 5.5, -3.5, 4.9), (k * 5.5, 3.5, 4.9), (k * 5.5, 0, 8.2), (k * 5.5, 0, 8.2)], [(0, 1, 2, 3)], [w], parent=e)
    box('chimney', (1.3, 1.3, 3.4), (3.2, 0.9, 8.6), mat('brick', '#a9604a', 0.9), e)
    if snow:
        o = mesh('snow', [(a * 1.04, b * 1.05, h_ + 0.5) for a, b, h_ in V], [(0, 1, 2, 3), (3, 2, 5, 4)], [mat('snowcap', '#ffffff', 0.7)], parent=e)
        o.modifiers.new('t', 'SOLIDIFY').thickness = 0.7
    for k in (-3.2, 3.0):
        box('pane', (1.7, 0.3, 1.7), (k, -3.5, 2.6), p, e)
    box('door', (1.6, 0.3, 3.2), (0, -3.5, 1.4), mat('door', '#7a4a34', 0.7), e)


# --- Act II: canyon country -----------------------------------------------------

def butte(cx, cy, rx, ry, h, z0, seed, talus=0.34):
    """A flat-topped rock: hard bands standing proud of soft ones, over a skirt of scree."""
    na, nz = 420, 190
    a, t = np.meshgrid(np.linspace(0, 2 * math.pi, na), np.linspace(0, 1, nz))
    z = t * h
    out = 1 + 0.26 * (fbm(np.cos(a) * 1.3 + 5, np.sin(a) * 1.3 + 5, seed, 3) - 0.5) * 2
    # Buttresses: the wall stands in square pillars split by joints, as real sandstone does.
    q = a * 5.2 + 0.9 * noise(a * 3, a * 0, seed + 20)
    pillar = hash2(np.floor(q), q * 0, seed + 21) - 0.5
    split = 1 - step(0.0, 0.09, np.minimum(q % 1, 1 - q % 1))
    q2 = a * 17 + 0.8 * noise(a * 6, t * 3, seed + 22)
    fine = hash2(np.floor(q2), np.floor(t * 5 + 3 * hash2(np.floor(q2), q2 * 0, 1)), seed + 23) - 0.5
    flute = 0.20 * pillar + 0.12 * split + 0.05 * fine + 0.05 * fbm(a * 22, t * 14, seed + 3, 4)
    bandz = z / (h * 0.085) + 0.7 * fbm(a * 1.5, t * 0, seed + 4, 2)
    hard = hash2(np.floor(bandz), bandz * 0, seed)
    ledge = 0.075 * hard * np.sin(np.clip(bandz % 1, 0, 1) * math.pi) ** 0.3
    skirt = step(talus, 0, t) if False else np.clip(1 - t / talus, 0, 1) ** 1.3
    r = out * (0.80 + 0.12 * (1 - t)) + ledge - flute * (1 - 0.8 * skirt) + 0.62 * skirt + 0.05 * fbm(a * 12, t * 20, seed + 5, 3) * skirt
    r = r * (1 - 0.25 * step(0.975, 1.0, t))
    V = np.stack([cx + rx * r * np.cos(a), cy + ry * r * np.sin(a), z0 + z + 0.01 * h * fbm(a * 5, t, seed, 2)], -1)
    pal = np.stack([c(v) for v in ('#c9583a', '#e08a5a', '#f0b07c', '#d06a42', '#b34a34', '#eb9c68')])
    col = pal[(hash2(np.floor(bandz), bandz * 0, seed + 9) * 5.99).astype(int)]
    col = lerp(col, c('#dd9a66') * (0.85 + 0.3 * noise(a * 60, t * 60, 3))[..., None], (skirt > 0.02)[..., None] * step(0, 0.5, skirt)[..., None])
    varn = step(0.55, 0.8, noise(a * 14, t * 1.2, seed + 6))[..., None] * (1 - np.minimum(1, skirt * 3))[..., None]
    col = lerp(col, c('#7d3a30'), 0.34 * varn) * (0.85 + 0.3 * fbm(a * 20, t * 30, seed, 3))[..., None]
    mesh('butte', V.reshape(-1, 3), grid(na, nz), [mat('sandrock', '#ffffff', 0.9, vertex='col')], colour=col.reshape(-1, 3).clip(0, 1), smooth=True)
    ring = V[-1]
    mesh('top', np.vstack([ring, [[cx, cy, z0 + h * 1.005]]]), [(i, (i + 1) % na, na, na) for i in range(na - 1)], [mat('capstone', '#eeb07c', 0.9)])


def palm_mesh(seed=4):
    g = np.random.default_rng(seed)
    V, F, C, at_ = [], [], [], 0
    n, rows, H = 12, 60, 8.2
    for j in range(rows + 1):
        t = j / rows
        r = (0.27 - 0.09 * t + (0.14 * (1 - t * 8) if t < 0.12 else 0)) * (1.13 if j % 2 else 0.95)
        for k in range(n):
            a = 2 * math.pi * k / n
            V.append((r * math.cos(a) + 1.5 * t * t, r * math.sin(a), H * t))
            C.append(c('#9a7350') * (1.1 if j % 2 else 0.8))
    for j in range(rows):
        for k in range(n):
            F.append((j * n + k, j * n + (k + 1) % n, (j + 1) * n + (k + 1) % n, (j + 1) * n + k))
    wood = len(F)
    for f in range(46):
        up = g.uniform(-0.8, 1.15)
        az, length = g.uniform(0, 6.283), g.uniform(2.9, 4.1) * (0.8 if up < -0.2 else 1)
        p, d = np.array([1.5, 0, H]), np.array([math.cos(az) * math.cos(up), math.sin(az) * math.cos(up), math.sin(up)])
        for q in range(30):
            t = q / 30
            p = p + d * (length / 30)
            d = d + np.array([0, 0, -0.06 - 0.035 * t])
            d /= np.linalg.norm(d)
            side = np.cross(d, [0, 0, 1.0])
            side /= np.linalg.norm(side)
            lift = np.cross(side, d)
            w = 0.95 * math.sin(math.pi * min(1, t * 0.86 + 0.12)) ** 0.7
            for sg in (-1, 1):
                b = len(V)
                tip = p + side * sg * w + d * w * 0.6 - lift * w * 0.4
                mid = p + side * sg * w * 0.5 + d * w * 0.38 - lift * w * 0.12
                V += [tuple(p - d * 0.05), tuple(p + d * 0.05), tuple(mid + d * 0.05), tuple(tip)]
                F.append((b, b + 1, b + 3, b + 2))
                C += [(c('#c9a95a') if up < -0.5 else c('#6fa03a')) * g.uniform(0.8, 1.25)] * 4
    o = mesh('palm', V, F, [mat('trunk', '#ffffff', 0.8, vertex='col'), mat('frond', '#ffffff', 0.45, vertex='col', through=0.35)],
             colour=np.array(C).clip(0, 1), which=np.r_[np.zeros(wood, int), np.ones(len(F) - wood, int)])
    s.collection.objects.unlink(o)
    return o.data


def saguaro_mesh(seed):
    g = np.random.default_rng(seed)
    V, F, C, base = [], [], [], 0

    def limb(P, r):
        nonlocal base
        P = np.array(P, float)
        n, k = 24, len(P)
        T = np.gradient(P, axis=0)
        T /= np.linalg.norm(T, axis=1, keepdims=True)
        A = np.cross(T, [0, 1.0, 0.01])
        A /= np.linalg.norm(A, axis=1, keepdims=True)
        B = np.cross(T, A)
        for i in range(k):
            end = min(1.0, math.sqrt(max(0.0, 1 - (max(0, i - (k - 5)) / 4.001) ** 2)))
            for j in range(n):
                a = j / n * 2 * math.pi
                rr = r * end * (1 + 0.13 * math.cos(a * 12))
                V.append(P[i] + rr * (math.cos(a) * A[i] + math.sin(a) * B[i]))
                C.append(c('#4e8f4c') * (1.25 if math.cos(a * 12) > 0 else 0.62))
        for i in range(k - 1):
            for j in range(n):
                F.append((base + i * n + j, base + i * n + (j + 1) % n, base + (i + 1) * n + (j + 1) % n, base + (i + 1) * n + j))
        base += n * k
    H = g.uniform(6, 8.5)
    limb([(0, 0, z) for z in np.linspace(-0.4, H, 26)], 0.62)
    for sg in (-1, 1) if g.random() > 0.25 else (1,):
        z0, out, top = g.uniform(2.4, 4.0), g.uniform(1.5, 2.0), g.uniform(5.0, H - 0.6)
        curve = [(sg * out * math.sin(t * 1.57), 0, z0 + 0.9 * (1 - math.cos(t * 1.57))) for t in np.linspace(0, 1, 9)]
        limb(curve + [(sg * out, 0, z) for z in np.linspace(z0 + 1.1, top, 14)], 0.42)
    o = mesh('saguaro', V, F, [mat('cactus', '#ffffff', 0.6, vertex='col')], colour=np.array(C), smooth=True)
    s.collection.objects.unlink(o)
    return o.data


def desert():
    pool = lambda x, y: np.hypot((x - 22) / 62, (y - 205) / 34)
    WATER = -9.0

    def dune(x, y, k, seed):
        q = y / k + 0.6 * fbm(x / k / 2.4, y / k / 3, seed, 3) * 2.2 + x / k * 0.22
        f = q % 1
        return np.where(f < 0.72, step(0, 0.72, f), 1 - step(0.72, 1.0, f)) * (0.35 + fbm(x / k / 1.3, y / k / 1.7, seed + 3, 3))

    def height(x, y):
        h = -10 + 9 * dune(x, y, 95, 3) * (0.4 + step(90, 260, y)) + 3 * (fbm(x / 60, y / 70, 5, 4) - 0.5)
        h += 0.16 * np.sin((y * 1.2 + x * 0.35 + 5 * fbm(x / 14, y / 14, 6, 2)) * 1.9) * (1 - step(50, 150, y))
        h += 22 * step(600, 1700, y) * fbm(x / 500, y / 700, 8, 4)
        d = pool(x, y)
        return lerp(np.full_like(h, -13.0), np.maximum(h, WATER + 3 * (d - 1)), step(0.82, 1.4, d))

    def colour(x, y, z, sl):
        n = fbm(x / 30, y / 40, 11, 4)
        col = lerp(c('#f6cf8c'), c('#e8a968'), step(0.4, 0.75, n)[..., None])
        col = lerp(col, c('#d98a56'), (step(500, 1500, y) * 0.6)[..., None])
        green = (1 - step(1.05, 1.9, pool(x, y))) * step(0.3, 0.6, fbm(x / 7, y / 9, 14, 3))
        col = lerp(col, c('#7fae45'), (green * 0.85)[..., None])
        return col * (0.9 + 0.2 * fbm(x / 3, y / 4, 15, 3))[..., None]
    country(height, colour, far=6000)
    sheet = water(WATER, 140, 320, c('#0fa3ac'), 0.05, 2.2, shine=0.35)
    for sx, y, rx, ry, h, seed in ((70, 760, 85, 70, 175, 3), (128, 1150, 120, 90, 190, 5), (214, 1500, 70, 60, 230, 7), (300, 900, 105, 80, 205, 11), (392, 1250, 150, 110, 200, 13),
                                   (462, 700, 70, 60, 130, 17), (12, 1300, 120, 90, 230, 19), (262, 2400, 300, 160, 260, 23), (345, 1900, 60, 50, 300, 29), (165, 640, 26, 24, 92, 31), (180, 660, 16, 15, 66, 37)):
        butte(at(sx, y), y, rx, ry, h, -8, seed)
    arch()
    palms = [palm_mesh(k) for k in (4, 5, 6)]
    for k in range(34):
        a = rng.uniform(0, 6.283)
        x, y = 22 + math.cos(a) * 62 * rng.uniform(1.12, 1.5), 205 + math.sin(a) * 34 * rng.uniform(1.12, 1.7)
        plant(palms[k % 3], x, y, ground_at(height, x, y) - 0.2, rng.uniform(1.0, 1.75))
    sag = [saguaro_mesh(k) for k in range(5)]
    for sx, y, size in ((30, 58, 0.8), (118, 72, 0.9), (352, 60, 0.85), (440, 76, 1.0), (392, 110, 1.0), (80, 120, 1.0), (160, 150, 1.1), (330, 170, 1.0), (460, 160, 1.0), (15, 190, 1.0)):
        x = at(sx, y)
        plant(sag[int(rng.integers(5))], x, y, ground_at(height, x, y), size, 0.2)
    bush = tree('thorn', 3, (1.7, 1.5, 1.4))
    for k in range(70):
        y = 70 * (700 / 70) ** rng.random()
        x = rng.uniform(-1.1, 1.1) * math.tan(FOV / 2) * y
        if pool(x, y) > 1.2:
            plant(bush, x, y, ground_at(height, x, y) - 1.4 * 0.4, 0.4)
    for sx, y, a, b, r in ((384, 168, '#e2573f', '#fff1d8', 0.3), (402, 184, '#2f9e9a', '#fff1d8', -0.2), (369, 188, '#e9a72f', '#fff1d8', 0.1)):
        x = at(sx, y)
        tent(x, y, ground_at(height, x, y), a, b, r)
    return sheet


def arch():
    """A natural bridge on the skyline."""
    y = 520
    x = at(428, y)
    t = np.linspace(0, math.pi, 90)
    n = 40
    V, C = [], []
    for i, a in enumerate(t):
        p = np.array([x + 38 * math.cos(a) * (1 + 0.05 * math.sin(i)), y, -14 + 58 * math.sin(a) ** 0.75])
        nrm = np.array([math.cos(a), 0, math.sin(a)])
        r = 11 - 4.2 * math.sin(a)
        for j in range(n):
            b = j / n * 2 * math.pi
            k = 1 + 0.32 * (noise(np.array([i / 5.0]), np.array([j / 5.0]), 3)[0] - 0.5)
            q = p + r * k * (math.cos(b) * nrm + math.sin(b) * np.array([0, 1.2, 0]))
            V.append(q)
            C.append(lerp(c('#c9583a'), c('#eda570'), 0.5 + 0.5 * math.sin(q[2] * 0.9)))
    F = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(89) for j in range(n)]
    mesh('arch', V, F, [mat('archrock', '#ffffff', 0.9, vertex='col')], colour=np.array(C), smooth=True)


def tent(x, y, z, a, b, turn):
    e = bpy.data.objects.new('tent', None)
    s.collection.objects.link(e)
    e.location, e.rotation_euler = (x, y, z), (0, 0, turn)
    ms = [mat('t' + a, a, 0.8, through=0.2), mat('t' + b, b, 0.8, through=0.2)]
    n = 12
    V, F, W_ = [], [], []
    for r, h in ((6.0, 0.0), (5.6, 2.4), (2.2, 5.4), (0.15, 8.0)):
        for j in range(n):
            q = j / n * 2 * math.pi
            V.append((r * math.cos(q), r * math.sin(q), h))
    for i in range(3):
        for j in range(n):
            F.append((i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j))
            W_.append(j % 2)
    mesh('tent', V, F, ms, which=W_, parent=e)
    mesh('flap', [(-1.2, -5.9, 0), (1.2, -5.9, 0), (0.2, -5.55, 3.0), (-0.2, -5.55, 3.0)], [(0, 1, 2, 3)], [mat('inside', '#4a2a2a', 0.9)], parent=e)
    lathe('pole', [(0.12, 7), (0.12, 10.5), (0, 10.5)], mat('pole', '#6b4a33', 0.8), e, seg=8)


# --- Act III: high winter ------------------------------------------------------------

def fir_mesh(seed, snow=0.75):
    """A spruce under snow: tiers of drooping sprays, white on their upper sides."""
    g = np.random.default_rng(seed)
    H, V, F, C, w = 13.0, [], [], [], 0
    n = 10
    for z, r in ((-0.5, 0.34), (H, 0.03)):
        for j in range(n):
            a = j / n * 6.283
            V.append((r * math.cos(a), r * math.sin(a), z))
            C.append(c('#6b4f42'))
    F += [(j, (j + 1) % n, n + (j + 1) % n, n + j) for j in range(n)]
    z = 1.3
    while z < H - 0.3:
        t = z / H
        reach = 3.7 * (1 - t) ** 0.85 + 0.15
        for j in range(int(11 + 9 * (1 - t))):
            a = g.uniform(0, 6.283)
            L = reach * g.uniform(0.72, 1.08)
            d = np.array([math.cos(a), math.sin(a), 0])
            side = np.array([-math.sin(a), math.cos(a), 0])
            m = 9
            wide = L * 0.30
            load = snow * g.uniform(0.55, 1.1)
            for layer in (0, 1):  # needles below, snow lying on them
                if layer and load < 0.45:
                    continue
                b = len(V)
                for q in range(m):
                    u = q / (m - 1)
                    p = np.array([0, 0, z]) + d * L * u + np.array([0, 0, 0.25 * u - 0.62 * L * 0.55 * u * u])
                    ww = wide * math.sin(math.pi * min(1, 0.12 + u * 0.88)) ** 0.8 * (1 if q % 2 else 0.62) * (0.82 if layer else 1)
                    up = 0.10 + 0.10 * math.sin(math.pi * u) if layer else 0
                    V += [tuple(p + side * ww + [0, 0, up - 0.12]), tuple(p + [0, 0, up + 0.06]), tuple(p - side * ww + [0, 0, up - 0.12])]
                    base = c('#fbfdff') if layer else c('#2f6b5c') * g.uniform(0.75, 1.2) * (0.6 + 0.6 * u)
                    C += [base] * 3
                for q in range(m - 1):
                    k = b + q * 3
                    F += [(k, k + 1, k + 4, k + 3), (k + 1, k + 2, k + 5, k + 4)]
        z += 0.34 + 0.45 * (1 - t)
    o = mesh('fir', V, F, [mat('fir', '#ffffff', 0.7, vertex='col')], colour=np.array(C).clip(0, 1))
    s.collection.objects.unlink(o)
    return o.data


def winter():
    lake = lambda x, y: np.hypot((x + 70 - 0.1 * y + 30 * np.sin(y / 60)) / 210, (y - 390) / 135)
    WATER = -11.0

    def height(x, y):
        h = -9 + 5 * (fbm(x / 70, y / 60, 1, 4) - 0.5) + 30 * step(60, 500, y) * (fbm(x / 260, y / 300, 2, 4) - 0.42)
        m = step(750, 2300, y)
        r, amp, f, w = 0, 1.0, 1 / 1900, 1.0
        for o in range(7):
            q = (1 - np.abs(2 * noise(x * f + 31 * o, y * f + 7 * o, 40 + o) - 1)) ** 2 * w
            w = np.clip(q * 1.8, 0, 1)
            r = r + amp * q
            amp *= 0.5
            f *= 2.1
        massif = 0.5 + 0.6 * np.exp(-((x / y - 0.33) / 0.3) ** 2) + 0.35 * np.exp(-((x / y + 0.42) / 0.3) ** 2)
        h += m * 430 * np.maximum(0, r - 0.3) * massif
        d = lake(x, y)
        return lerp(np.full_like(h, -16.0), np.maximum(h, WATER + 5 * (d - 1)), step(0.86, 1.25, d))

    def colour(x, y, z, sl):
        snow, blue, rockc = c('#fbfdff'), c('#cfe2f7'), c('#7f8fae')
        col = lerp(snow, blue, step(0.5, 0.8, fbm(x / 50, y / 60, 11, 4))[..., None] * 0.6)
        # The near field keeps to the blue, so that the white is left for the ground underfoot.
        col = lerp(col, c('#a9c8ec'), ((1 - step(70, 330, y)) * 0.75)[..., None])
        steep = step(0.95, 1.35, sl + 0.6 * (fbm(x / 40, z / 22, 12, 4) - 0.5)) * step(800, 1300, y)
        col = lerp(col, rockc * (0.75 + 0.5 * fbm(x / 30, z / 14, 13, 4))[..., None], steep[..., None])
        return col
    country(height, colour, far=5600, rough=0.75, sheen=0.2)
    sheet = water(WATER, 120, 1200, c('#2b77a8'), 0.07, 3.0)
    floe = mat('floe', '#eef8ff', 0.5)
    n = 0
    while n < 70:
        x, y = rng.uniform(-330, 260), rng.uniform(270, 520)
        if lake(x, y) > 0.95 or (lake(x, y) < 0.6 and rng.random() < 0.75):
            continue
        k = rng.integers(6, 10)
        a = np.sort(rng.uniform(0, 6.283, k))
        r = rng.uniform(2.5, 10)
        P = [(x + r * 1.3 * math.cos(q), y + r * math.sin(q), WATER + 0.5) for q in a]
        me = bpy.data.meshes.new('f')
        me.from_pydata(P, [], [tuple(range(k))])
        me.materials.append(floe)
        o = bpy.data.objects.new('f', me)
        s.collection.objects.link(o)
        o.modifiers.new('t', 'SOLIDIFY').thickness = 0.9
        n += 1
    firs = [fir_mesh(k) for k in range(5)]
    n = 0
    while n < 760:
        y = 85 * (1500 / 85) ** rng.random() ** 0.75
        x = rng.uniform(-1.1, 1.1) * math.tan(FOV / 2) * y
        w = float(fbm(np.array([x / 110]), np.array([y / 150]), 33, 3)[0])
        if w < 0.53 or lake(x, y) < 1.2:
            continue
        plant(firs[n % 5], x, y, ground_at(height, x, y) - 0.3, rng.uniform(0.7, 1.45))
        n += 1
    for sx, y, size in ((22, 60, 0.85), (44, 72, 1.0), (300, 66, 0.8), (322, 78, 1.05), (455, 60, 0.9), (432, 82, 1.1), (196, 92, 0.9), (118, 100, 1.0)):
        x = at(sx, y)
        plant(firs[int(rng.integers(5))], x, y, ground_at(height, x, y) - 0.3, size)
    for sx, y, r in ((372, 205, 0.25), (150, 205, -0.3), (392, 212, -0.2)):
        x = at(sx, y)
        z = max(WATER + 1, ground_at(height, x, y))
        cottage(x, y, z, r, '#9a6a48', '#7f5440', 1.0, True, True)
        mark('smoke', x + 3.2 * math.cos(r), y, z + 10.4)
    return sheet


# --- Act IV: a castle at sundown ---------------------------------------------------------

def turret(x, y, z, r, h, stone, roof, lit, flag=True, cone=2.1):
    lathe('t', [(r * 1.12, -30), (r * 1.06, 0), (r, h * 0.12), (r, h - r * 0.78), (r * 1.2, h - r * 0.55), (r * 1.2, h), (r * 1.05, h), (r * 1.05, h * 0.97), (0, h * 0.97)], stone, None, (x, y, z), 36).modifiers.new('e', 'EDGE_SPLIT').split_angle = 0.25
    n = 12
    for k in range(n):
        a = k / n * 2 * math.pi
        box('m', (r * 0.36, r * 0.24, r * 0.36), (x + r * 1.13 * math.cos(a), y + r * 1.13 * math.sin(a), z + h + r * 0.16), stone, None, 0, (0, 0, a + math.pi / 2))
    lathe('c', [(r * 1.28, h + r * 0.1), (r * 1.2, h + r * 0.14), (r * 0.62, h + r * cone * 0.52), (r * 0.2, h + r * cone * 0.93), (0, h + r * cone * 1.12)], roof, None, (x, y, z), 40).modifiers.new('e', 'EDGE_SPLIT').split_angle = 0.6
    for k, q in enumerate((0.3, 0.5, 0.72)):
        a = -math.pi / 2 + (k - 1) * 0.42
        w = box('w', (r * 0.24, r * 0.12, r * 0.62), (x + r * 1.0 * math.cos(a), y + r * 1.0 * math.sin(a), z + h * q), lit, None, 0, (0, 0, a + math.pi / 2))
        w.modifiers.new('b', 'BEVEL').width = r * 0.05
    if flag:
        mark('flags', x, y, z + h + r * cone * 1.12, r)


def stonework(name, col, scale=0.55):
    """Dressed stone: courses drawn by a brick texture and weathered by noise."""
    m = material(name, col, 0.9)
    t = m.node_tree
    b = t.nodes['Principled BSDF']
    co = t.nodes.new('ShaderNodeTexCoord')
    n = t.nodes.new('ShaderNodeTexNoise')
    n.inputs['Scale'].default_value = 0.09
    n.inputs['Detail'].default_value = 8
    r = t.nodes.new('ShaderNodeMix')
    r.data_type = 'RGBA'
    r.inputs[6].default_value = (*(c(col) * 0.6), 1)
    r.inputs[7].default_value = (*(c(col) * 1.25).clip(0, 1), 1)
    t.links.new(co.outputs['Object'], n.inputs['Vector'])
    t.links.new(n.outputs[0], r.inputs[0])
    t.links.new(r.outputs[2], b.inputs['Base Color'])
    w = t.nodes.new('ShaderNodeTexWave')
    w.bands_direction = 'Z'
    w.inputs['Scale'].default_value = scale
    w.inputs['Distortion'].default_value = 0.6
    bp = t.nodes.new('ShaderNodeBump')
    bp.inputs['Strength'].default_value = 0.35
    t.links.new(co.outputs['Object'], w.inputs['Vector'])
    t.links.new(w.outputs[0], bp.inputs['Height'])
    t.links.new(bp.outputs[0], b.inputs['Normal'])
    return airy(m)


def castle():
    CX, CY = at(330, 330), 330
    WATER = -13.0
    crag = lambda x, y: np.hypot((x - CX) / 110, (y - CY) / 76)
    bay = lambda x, y: np.hypot((x - 10) / 330, (y - 400) / 270)

    def height(x, y):
        h = -9 + 5 * (fbm(x / 60, y / 50, 1, 4) - 0.5) + 26 * step(500, 1100, y) * fbm(x / 300, y / 400, 2, 4)
        h += 260 * step(900, 2600, y) * fbm(x / 800, y / 900, 5, 5) ** 1.2
        d = bay(x, y)
        h = lerp(np.full_like(h, -24.0), np.maximum(h, WATER + 6 * (d - 1)), step(0.88, 1.22, d))
        k = crag(x, y) + 0.22 * (fbm(x / 26, y / 26, 7, 4) - 0.5) * 2
        # Buttresses and gullies: folds that bite deepest half way down the face.
        fold = 1 - np.abs(2 * noise(x / 13 + 3 * fbm(x / 30, y / 30, 3, 3), y / 13, 8) - 1)
        fine = 1 - np.abs(2 * noise(x / 4.6, y / 4.6, 18) - 1)
        k = k + 0.16 * (0.6 - fold) + 0.05 * (0.6 - fine)
        rise = 40 * (0.55 * (1 - step(0.60, 0.92, k)) + 0.45 * (1 - step(0.84, 1.10, k)))
        rise = rise + 3 * (fbm(x / 6, y / 6, 9, 4) - 0.5) * (k < 1.1)
        return np.where(k < 1.12, np.maximum(h, -24 + rise), h)

    def colour(x, y, z, sl):
        col = lerp(c('#a8843c'), c('#7d6a35'), step(0.4, 0.7, fbm(x / 30, y / 40, 11, 4))[..., None])
        col = lerp(col, c('#8a5b6b'), (step(700, 1500, y) * 0.7)[..., None])
        rk = step(0.7, 1.2, sl) * (crag(x, y) < 1.3)
        strata = 0.55 + 0.5 * fbm(x / 9, z / 2.4 + x / 40, 12, 5) + 0.35 * fbm(x / 3, y / 3, 13, 3)
        return lerp(col, c('#8d6a7c') * strata[..., None], rk[..., None])
    country(height, colour)
    sheet = water(WATER, 60, 1600, c('#33306e'), 0.24, 3.5, 0.1)
    stone, pale = stonework('stone', '#cdb0a8'), stonework('pale', '#ecd3bd')
    roof, roof2 = mat('slate', '#b8434f', 0.55), mat('slate2', '#8f3a66', 0.55)
    lit = airy(material('lit', '#ffd77a', 0.4, glow=5.0), -0.05)
    top = 14.5
    # Curtain wall, its towers, the inner keep and the tall tower.
    ring = [(-54, -18), (-22, -34), (18, -34), (50, -18), (44, 22), (-46, 22)]
    for i, (a, b) in enumerate(ring):
        a2, b2 = ring[(i + 1) % len(ring)]
        L, ang = math.hypot(a2 - a, b2 - b), math.atan2(b2 - b, a2 - a)
        mx, my = CX + (a + a2) / 2, CY + (b + b2) / 2
        box('wall', (L, 4, 32), (mx, my, top - 2), stone, None, 0, (0, 0, ang))
        for k in range(int(L / 4)):
            q = -L / 2 + 2 + k * 4
            box('m', (2.2, 4.4, 2.4), (mx + q * math.cos(ang), my + q * math.sin(ang), top + 15), stone, None, 0, (0, 0, ang))
        turret(CX + a, CY + b, top - 8, 6.4, 30, pale if i in (1, 2) else stone, roof, lit, i < 4)
    box('keep', (44, 26, 48), (CX - 2, CY + 2, top + 16), pale)
    V = [(-24, -15, 40), (20, -15, 40), (20, 0, 56), (-24, 0, 56), (-24, 15, 40), (20, 15, 40)]
    mesh('keeproof', [(CX + a, CY + 2 + b, top + z_) for a, b, z_ in V], [(0, 1, 2, 3), (3, 2, 5, 4), (0, 3, 4, 4), (1, 5, 2, 2)], [roof2])
    for i in range(6):
        for j in range(2):
            w = box('w', (2.2, 0.8, 5), (CX - 19 + i * 6.6, CY - 11.3, top + 20 + j * 11), lit)
            w.modifiers.new('b', 'BEVEL').width = 0.5
    turret(CX - 26, CY + 4, top, 8.0, 62, pale, roof, lit, cone=2.6)
    turret(CX + 22, CY + 6, top, 7.0, 52, pale, roof2, lit, cone=2.6)
    turret(CX - 2, CY + 16, top, 9.5, 92, pale, roof, lit, cone=2.8)
    turret(CX + 9, CY - 6, top + 34, 4.2, 26, stone, roof2, lit, cone=2.8)
    gate = airy(material('gate', '#4a2436', 0.9))
    box('gate', (9, 2, 14), (CX - 2, CY - 35.4, top - 8), gate)
    # The causeway, from the gate to the near bank, with a parapet down each side.
    turn = math.atan2(16, 7)
    for k in range(14):
        x, y, z = CX - 2 - k * 7, CY - 52 - k * 16, top - 16 - k * 0.72
        box('deck', (18.4, 8, 2.4), (x, y, z), stone, None, 0, (0, 0, turn))
        for side in (-1, 1):
            q = side * 3.7
            box('rail', (18.4, 0.7, 1.5), (x - q * math.sin(turn), y + q * math.cos(turn), z + 1.9), pale, None, 0, (0, 0, turn))
        box('pier', (3.6, 8.8, 30), (x, y, z - 16), stone, None, 0, (0, 0, turn))
    warm = [tree('oak', 3, (4.6, 1.9, 1.3)), tree('maple', 5, (5.2, 1.5, 1.0)), tree('birch', 2, (4.0, 2.3, 1.2)), tree('cypress', 3, (2.2, 1.8, 2.0))]
    n = 0
    while n < 430:
        y = 80 * (1500 / 80) ** rng.random() ** 0.8
        x = rng.uniform(-1.1, 1.1) * math.tan(FOV / 2) * y
        w = float(fbm(np.array([x / 90]), np.array([y / 130]), 35, 3)[0])
        if w < 0.5 or bay(x, y) < 1.2 or crag(x, y) < 1.3:
            continue
        plant(warm[n % 4], x, y, ground_at(height, x, y) - 0.4, rng.uniform(0.6, 1.1))
        n += 1
    for sx, y, k, size in ((26, 60, 0, 0.75), (470, 62, 1, 0.8), (210, 84, 3, 0.9), (218, 90, 3, 1.0), (60, 88, 1, 0.85), (440, 92, 3, 1.0), (128, 96, 0, 0.8)):
        x = at(sx, y)
        plant(warm[k], x, y, ground_at(height, x, y) - 0.4, size)
    hull, sail = mat('hull', '#5a2f3a', 0.7), mat('sail', '#ffe6cf', 0.7, through=0.4)
    for sx, y, k in ((196, 420, 1.0), (128, 520, 1.1), (246, 560, 0.9)):
        x = at(sx, y)
        ball('hull', (7 * k, 2.4 * k, 2.4 * k), (x, y, WATER + 0.6), hull, seg=20)
        mesh('sail', [(x - 0.3, y, WATER + 4), (x - 0.3, y, WATER + 21 * k), (x + 8.5 * k, y, WATER + 5), (x + 8.5 * k, y, WATER + 4)], [(0, 1, 2, 3)], [sail])
        mesh('jib', [(x - 0.9, y, WATER + 4), (x - 0.9, y, WATER + 18 * k), (x - 6 * k, y, WATER + 4.2), (x - 6 * k, y, WATER + 4)], [(0, 1, 2, 3)], [sail])
    return sheet


os.makedirs(OUT, exist_ok=True)
sheet = [meadow, desert, winter, castle][ACT]()
json.dump(MARKS, open(os.path.join(OUT, f'marks{ACT}.json'), 'w'))
shoot(os.path.join(OUT, f'land{ACT}.png'))
crown_mask(sheet)
shoot(os.path.join(OUT, f'water{ACT}.png'))
