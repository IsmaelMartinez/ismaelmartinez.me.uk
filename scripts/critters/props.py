"""Renders what stands on the ground: doors, the crate, plants, steel, planks, chamber walls and the mill's sails.

Not in CI. Needs `pip install bpy numpy`:

    python3 scripts/critters/props.py <out dir> <door0-3|crate|plants0-3|steel|plank|wall0-3|sails ...>
"""
import math
import os
import sys
import numpy as np
import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from stage import *
from relief import *

OUT = sys.argv[1]
SS = float(os.environ.get('SS', 4))
SAMPLES = int(os.environ.get('SAMPLES', 40))
c = lambda h: np.array(srgb(h))
WARM = ['#fff2dc', '#ffeccf', '#fff6ee', '#ffdcbc']
FILL = ['#b59a84', '#c99a78', '#a8d4f0', '#b58c96']
rng = np.random.default_rng(5)


def stage(w, h, foot, act=0, tilt=8, key=3.5, sky=0.95, denoise=True, mid=0):
    global rng
    rng = np.random.default_rng(5 + act)
    s = reset(SAMPLES, denoise)
    world(srgb('#dcecff'), srgb(FILL[act]), sky)
    sun('key', (0.45, 0.85, -1.0), key, 0.12, srgb(WARM[act]))
    camera(w, round(w * SS), round(h * SS), mid_x=mid, foot=-foot, tilt=math.radians(tilt))
    return s


def speckled(name, col, rough=0.85, scale=1.6, deep=0.62, bump=0.35, glow=0.0):
    """A material whose colour and surface wander, so nothing built from it is one flat tone."""
    m = material(name, col, rough)
    t = m.node_tree
    b = t.nodes['Principled BSDF']
    co = t.nodes.new('ShaderNodeTexCoord')
    n = t.nodes.new('ShaderNodeTexNoise')
    n.inputs['Scale'].default_value = scale
    n.inputs['Detail'].default_value = 7
    n.inputs['Roughness'].default_value = 0.6
    r = t.nodes.new('ShaderNodeMapRange')
    r.inputs[1].default_value, r.inputs[2].default_value = 0.3, 0.7
    x = t.nodes.new('ShaderNodeMix')
    x.data_type = 'RGBA'
    base = c(col) if isinstance(col, str) else np.array(col)
    x.inputs[6].default_value = (*(base * deep), 1)
    x.inputs[7].default_value = (*(base * 1.2).clip(0, 1), 1)
    p = t.nodes.new('ShaderNodeBump')
    p.inputs['Strength'].default_value = bump
    p.inputs['Distance'].default_value = 0.3
    t.links.new(co.outputs['Object'], n.inputs['Vector'])
    t.links.new(n.outputs[0], r.inputs[0])
    t.links.new(r.outputs[0], x.inputs[0])
    t.links.new(x.outputs[2], b.inputs['Base Color'])
    t.links.new(n.outputs[0], p.inputs['Height'])
    t.links.new(p.outputs[0], b.inputs['Normal'])
    return m


def blade_tuft(x, y, z, n, tall, wide, tints, mat, lean=0.6, spread=0.8, droop=0.35, back=0.9):
    """Leaves or grass springing from one spot."""
    V, F, C = [], [], []
    for _ in range(n):
        a, l = rng.uniform(0, 2 * math.pi), rng.uniform(0.6, 1.1) * tall
        out = abs(rng.normal(0, lean))
        d = np.array([math.cos(a), math.sin(a) * back, 0])
        p0 = np.array([x, y, z]) + d * rng.uniform(0, spread)
        t0 = np.array(tints[rng.integers(len(tints))]) * rng.uniform(0.8, 1.2)
        side = np.array([math.cos(a + 1.3), math.sin(a + 1.3), 0]) if rng.random() < .5 else np.array([1.0, 0.2, 0])
        b, k = len(V), 7
        for i in range(k):
            t = i / (k - 1)
            p = p0 + d * out * l * t ** 1.3 + np.array([0, 0, l * (t - droop * out * t * t)])
            w = wide * math.sin(math.pi * min(1, 0.18 + 0.82 * t)) ** 0.8 + 0.01
            V += [p - side * w, p + side * w]
            C += [t0 * (0.5 + 0.75 * t)] * 2
        F += [(b + 2 * i, b + 2 * i + 1, b + 2 * i + 3, b + 2 * i + 2) for i in range(k - 1)]
    return mesh('tuft', V, F, [mat], colour=np.array(C).clip(0, 1))


def boulder(x, z, r, mat, y=0.0, seed=None, flat=0.8, snow=None):
    P, Q = rock(int(rng.integers(99)) if seed is None else seed)
    o = mesh('rock', P * [r * 1.15, r, r * flat], Q, [mat], smooth=True)
    o.location, o.rotation_euler = (x, y, z), (0, 0, rng.uniform(0, 6))
    if snow:
        lid = P[:, 2] > 0.18
        q = P.copy()
        q[~lid, 2] = 0.1
        q = q * [r * 1.17, r * 1.03, r * flat * 1.1] + [0, 0, 0.12]
        s_ = mesh('snow', q, Q, [snow], smooth=True)
        s_.location, s_.rotation_euler = (x, y, z + r * 0.07), o.rotation_euler
    return o


def snowy():
    return material('snow', '#fbfdff', 0.7, sheen=0.3)


# --- Doors: every home's doorway is the same warm arch ----------------------

def doorway(y, frame, hw=5.6, h=15.5, wide=1.7):
    """The way in: a lit passage behind an arch, with its threshold on the ground."""
    top = h - hw
    arc = [(-hw, 0), (-hw, top)] + [(-hw * math.cos(a), top + hw * math.sin(a)) for a in np.linspace(0, math.pi, 19)] + [(hw, 0)]
    m = bpy.data.materials.new('light')
    m.use_nodes = True
    t = m.node_tree
    co = t.nodes.new('ShaderNodeTexCoord')
    mp = t.nodes.new('ShaderNodeMapping')
    mp.inputs['Location'].default_value = (0, 0, -0.42)
    mp.inputs['Scale'].default_value = (1 / hw / 1.05, 0, 1 / h / 0.92)
    g = t.nodes.new('ShaderNodeTexGradient')
    g.gradient_type = 'SPHERICAL'
    r = t.nodes.new('ShaderNodeValToRGB')
    e = r.color_ramp.elements
    e[0].color, e[1].color = (*srgb('#f08a1c'), 1), (*srgb('#fffbe2'), 1)
    e[1].position = 0.72
    k = e.new(0.34)
    k.color = (*srgb('#ffd34d'), 1)
    em = t.nodes.new('ShaderNodeEmission')
    em.inputs[1].default_value = 1.25
    for a, b in ((co.outputs['Object'], mp.inputs[0]), (mp.outputs[0], g.inputs[0]), (g.outputs[0], r.inputs[0]), (r.outputs[0], em.inputs[0]), (em.outputs[0], t.nodes['Material Output'].inputs[0])):
        t.links.new(a, b)
    V = [(a, y + 0.6, z) for a, z in arc] + [(0, y + 0.6, 0)]
    mesh('light', V, [(i, i + 1, len(arc), len(arc)) for i in range(len(arc) - 1)], [m])
    if frame:
        tube('frame', [(a, y - 0.5, z) for a, z in arc], wide / 2, frame)
    l = bpy.data.lights.new('spill', 'POINT')
    l.energy, l.color, l.shadow_soft_size = 900, srgb('#ffc85a'), 2
    o = bpy.data.objects.new('spill', l)
    o.location = (0, y - 4, 7)
    bpy.context.scene.collection.objects.link(o)


def lamp(x, y, z, k=1.0, metal=None):
    metal = metal or material('iron', '#3b3344', 0.4, metal=0.6)
    lathe('top', [(0, 1.9), (0.3, 1.6), (1.15, 1.0), (1.0, 0.85), (0, 0.85)], metal, None, (x, y, z), 6).scale = (k,) * 3
    lathe('glass', [(0.72, 0.9), (0.85, -0.7), (0, -0.7)], material('lamp', '#ffcf55', 0.3, glow=4.0), None, (x, y, z), 6).scale = (k,) * 3
    lathe('base', [(1.0, -0.65), (0.8, -1.0), (0, -1.0)], metal, None, (x, y, z), 6).scale = (k,) * 3


def stump():
    bark = speckled('bark', '#9a6238', 0.9, 0.7, 0.45, 0.8)
    n, m = 160, 60
    a, t = np.meshgrid(np.linspace(0, 2 * math.pi, n), np.linspace(0, 1, m))
    ridge = np.abs(noise(a * 6, t * 2.2, 3) - 0.5) + 0.6 * np.abs(noise(a * 15, t * 4, 4) - 0.5)
    r = 10.6 + 5.0 * (1 - t) ** 3 * (0.6 + 0.8 * noise(a * 2.4, a * 0, 6)) - 0.7 * np.sin(t * math.pi) + 2.2 * (ridge - 0.35)
    V = np.stack([r * np.cos(a), 5 + r * 0.8 * np.sin(a), t * 20.5 - 0.5], -1)
    way = (np.abs(V[..., 0]) < 6.6) & (V[..., 2] < 15.4) & (V[..., 1] < 2)   # hollowed out behind the door
    V[..., 1] = np.where(way, np.maximum(V[..., 1], -2.6), V[..., 1])
    col = lerp(c('#5b351f'), c('#b67a48'), step(0.12, 0.6, ridge)[..., None])
    mesh('bark', V.reshape(-1, 3), grid(n, m), [material('b', '#ffffff', 0.9, vertex='col')], colour=col.reshape(-1, 3), smooth=True)
    moss = material('moss', '#ffffff', 0.7, vertex='col', through=0.35)
    P, N = scatter_ball(26000, (13.6, 11.5, 7.2), 3)
    keep = P[:, 2] > -0.5
    lumps = 1 + 0.10 * (noise(P[:, 0] / 2.2, P[:, 1] / 2.2 + P[:, 2], 5) - 0.5)
    ball('cap', (13.4, 11.3, 7.0), (0, 5, 19), speckled('sod', '#4d8a2a', 0.9), None, lambda q: q * [1, 1, 1] * np.where(q[:, 2:] < 0, [1, 1, 0.12], 1), 40)
    tint = np.where((rng.random(len(P)) < 0.5)[:, None], c('#79c234'), c('#56a02a'))
    fur('grass', P[keep] * lumps[keep][:, None] + [0, 5, 19], N[keep], 1.5, 0.11, tint[keep], moss, comb=(0, 0, 0.35), curl=0.45, seed=4)
    ang = rng.uniform(math.pi, 2 * math.pi, 1500)
    edge = np.stack([13.5 * np.cos(ang), 5 + 11.4 * np.sin(ang), np.full(1500, 19.2)], 1)
    fur('eaves', edge, np.stack([np.cos(ang), np.sin(ang), 0 * ang], 1), 2.6, 0.12, np.tile(c('#6bb52f'), (1500, 1)), moss, comb=(0, 0, -1.3), curl=0.35, seed=9)
    doorway(-4.6, speckled('frame', '#c98a4c', 0.7, 1.4))
    red, white, stem_ = material('red', '#e4382c', 0.35, coat=0.5), material('w', '#fff8e8', 0.7), material('st', '#fbe9cb', 0.8)
    for x, y, z, k in ((11.6, -4.6, 0, 1.35), (13.6, -4.9, 0, 0.8), (-6.6, 0.5, 24.6, 1.0)):
        toadstool(x, y, z, k, red, white, stem_)
    tin = material('tin', '#8d96a8', 0.4, metal=0.7)
    lathe('pipe', [(1.0, 0), (1.0, 5), (1.7, 5.1), (1.7, 5.7), (0, 7.0)], tin, None, (6.4, 5, 24.4), 20)
    lamp(-9.4, -5.6, 12.6, 0.95)
    white_, yolk = material('petal', '#ffffff', 0.6), material('yolk', '#ffc21a', 0.5)
    for k in range(16):
        q = P[keep][rng.integers(keep.sum())] * 1.09 + [0, 5, 19]
        if q[1] < 5:
            ball('d', (0.55, 0.55, 0.3), tuple(q), white_, seg=10)
            ball('d', (0.22, 0.3, 0.22), tuple(q + [0, -0.4, 0.1]), yolk, seg=8)
    tufts = material('g', '#ffffff', 0.5, vertex='col', through=0.4)
    for x in (-13.5, -11, 9.0, 14.5, -8):
        blade_tuft(x, -5.2, 0, 26, 2.6, 0.13, [c('#6fbf2c'), c('#8bd23a')], tufts)


def toadstool(x, y, z, k, cap, spots, stem_):
    lathe('stem', [(0.75, 0), (0.55, 0.8), (0.6, 2.4), (0, 2.6)], stem_, None, (x, y, z), 16).scale = (k,) * 3
    lathe('gill', [(0.5, 2.2), (2.1, 2.05), (0.5, 2.6)], material('gill', '#f3d7b2', 0.8), None, (x, y, z), 24).scale = (k,) * 3
    lathe('cap', [(2.15, 2.05), (2.3, 2.3), (2.0, 3.2), (1.2, 4.0), (0, 4.3)], cap, None, (x, y, z), 28).scale = (k,) * 3
    for a, h, r in ((-1.9, 3.1, 0.42), (-1.1, 3.4, 0.36), (-0.3, 2.8, 0.40), (-2.6, 2.6, 0.32), (-1.5, 4.05, 0.3), (-0.7, 3.9, 0.24)):
        q = 2.25 * math.sqrt(max(0, 1 - ((h - 2.1) / 2.25) ** 2))
        ball('spot', r * k, (x + q * math.cos(a) * k, y + q * math.sin(a) * k, z + h * k), spots, seg=12)


def adobe():
    wall, pale = speckled('clay', '#e89f63', 0.95, 0.5, 0.72, 0.5), speckled('lime', '#fbe0b0', 0.95, 0.6, 0.8, 0.4)

    def lump(P):
        return P
    for size, at, m in (((24, 14, 20), (0, 4, 9.6), wall), ((13, 11, 8), (4.5, 6, 23), wall), ((25.4, 15.2, 2.0), (0, 4, 20.0), pale), ((14.2, 12.2, 1.6), (4.5, 6, 27.4), pale)):
        o = box('w', size, at, m, None, 0.9)
        d = o.modifiers.new('s', 'SUBSURF')
        d.levels = d.render_levels = 3
        d.subdivision_type = 'SIMPLE'
        q = o.modifiers.new('d', 'DISPLACE')
        tex = bpy.data.textures.new('t', 'CLOUDS')
        tex.noise_scale = 4
        q.texture, q.strength = tex, 0.9
    beam, dark = speckled('beam', '#7a4526', 0.8), material('dark', '#3a1f1c', 0.9)
    for x in np.linspace(-10, 10, 6):
        o = lathe('beam', [(0, 0), (0.62, 0), (0.62, 3), (0, 3)], beam, None, (x, -3.0, 17.2), 12, (math.pi / 2, 0, 0))
    doorway(-4.4, pale, wide=1.9)
    box('win', (2.6, 0.8, 3.0), (5.0, 0.4, 23.2), dark)
    for k in (-0.6, 0.6):
        box('bar', (0.22, 0.5, 3.0), (5.0 + k, -0.1, 23.2), beam)
    # A striped awning on two poles.
    stripes = [material('s1', '#d9432f', 0.8, through=0.25), material('s2', '#fff1d8', 0.8, through=0.25)]
    n = 10
    V, F, W_ = [], [], []
    for i in range(n + 1):
        x = -8.2 + 16.4 * i / n
        for t in np.linspace(0, 1, 7):
            V.append((x, -3.6 - 5.2 * t, 18.6 - 2.2 * t - 0.5 * math.sin(t * math.pi) * (1 if i % 2 else 0.4)))
        V.append((x, -8.85, 15.2 - (0.0 if i % 2 else 0.35)))
    for i in range(n):
        for j in range(7):
            F.append((i * 8 + j, i * 8 + j + 1, i * 8 + j + 9, i * 8 + j + 8))
            W_.append(i % 2)
    mesh('awning', V, F, stripes, which=W_)
    for x in (-8.0, 8.0):
        tube('pole', [(x, -8.7, 0), (x, -8.7, 16.4)], 0.26, beam)
    pot, pot2 = speckled('pot', '#c55f36', 0.6), speckled('pot2', '#2f8f93', 0.4)
    prof = [(0, 0), (1.1, 0), (2.0, 1.4), (2.1, 2.4), (1.2, 3.8), (1.1, 4.3), (1.5, 4.7), (1.2, 4.7), (0.9, 4.0), (0, 3.6)]
    lathe('pot', prof, pot, None, (12.8, -5.4, 0), 28)
    lathe('pot', prof, pot2, None, (10.0, -6.8, 0), 28).scale = (0.62,) * 3
    lathe('pot', prof, pot, None, (-12.4, -5.6, 0), 28).scale = (0.8,) * 3
    g = material('leafy', '#ffffff', 0.5, vertex='col', through=0.3)
    blade_tuft(-12.4, -5.6, 3.6, 22, 5.0, 0.42, [c('#7fb04a'), c('#5b9440')], g, 0.7, 0.3)
    lamp(-9.8, -4.0, 13.0, 0.9)


def igloo():
    sn, pal = snowy(), [c('#f5fbff'), c('#dcedfa'), c('#cfe5f7'), c('#ffffff')]
    m = material('block', '#ffffff', 0.7, vertex='col', sheen=0.2)
    V, F, C, at = [], [], [], 0
    R, rows = 14.0, 7
    q = 9
    for j in range(rows):
        t0, t1 = j / rows * 1.38, (j + 1) / rows * 1.38
        n = max(5, round(22 * math.cos((t0 + t1) / 2)))
        for i in range(n):
            a0 = (i + (j % 2) * 0.5) / n * 2 * math.pi
            a1 = a0 + 2 * math.pi / n
            u, v = np.meshgrid(np.linspace(0, 1, q), np.linspace(0, 1, q))
            g = 0.045
            a, t = a0 + (a1 - a0) * (g + u * (1 - 2 * g)), t0 + (t1 - t0) * (g + v * (1 - 2 * g))
            e = np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v))
            r = R - 1.0 + 1.0 * step(0, 0.2, e) + 0.35 * noise(u * 3 + i, v * 3 + j, 4)
            V.append(np.stack([r * np.cos(t) * np.cos(a), 5 + 0.85 * r * np.cos(t) * np.sin(a), 1.42 * r * np.sin(t)], -1).reshape(-1, 3))
            F.append(grid(q, q) + at)
            at += q * q
            C.append(np.tile(np.array(pal[rng.integers(4)]) * rng.uniform(0.93, 1.02), (q * q, 1)))
    mesh('blocks', np.vstack(V), np.vstack(F), [m], colour=np.vstack(C).clip(0, 1), smooth=True)
    ball('core', (12.9, 11.0, 18.2), (0, 5, 0), material('core', '#7db4dc', 0.6), None, lambda P: P * [1, 1, 1] * np.where(P[:, 2:] < 0, [1, 1, 0.02], 1))
    ball('top', (4.6, 4.0, 1.9), (0, 5, 18.6), sn, None, lambda P: P * (1 + 0.15 * (noise(P[:, :1] * 3, P[:, 1:2] * 3, 1) - .5)))
    # The tunnel, in a ring of blocks.
    n = 11
    for k in range(n):
        a = math.pi * (k + 0.5) / n
        o = box('v', (2.9, 7.5, 2.7), (-7.0 * math.cos(a), -6.0, 9.4 + 7.0 * math.sin(a) - 0.4), m, None, 0.45, (0, a - math.pi / 2, 0))
        o.data.color_attributes.new('col', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', np.tile([*pal[k % 4], 1], (len(o.data.vertices), 1)).ravel().astype('f4'))
    for s_ in (-1, 1):
        for j in range(3):
            o = box('j', (2.7, 7.5, 2.8), (s_ * 7.1, -6.0, 1.5 + j * 2.95), m, None, 0.45)
            o.data.color_attributes.new('col', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', np.tile([*pal[(j + s_) % 4], 1], (len(o.data.vertices), 1)).ravel().astype('f4'))
    doorway(-7.0, None)
    for x, y, r in ((-13.5, -4, 2.6), (13, -4.5, 3.0), (-10.4, -8.0, 1.3), (10.6, -8.2, 1.4), (16.4, -4, 1.5)):
        ball('drift', (r * 1.7, r, r * 0.7), (x, y, 0.1), sn)
    ic = material('icicle', '#c4ecff', 0.05, coat=1.0, through=0.4)
    for k in range(9):
        a = math.pi * (k + 1) / 10
        l = rng.uniform(0.8, 2.2)
        lathe('i', [(0, 0), (0.33, 0), (0.18, -l * 0.6), (0, -l)], ic, None, (-5.9 * math.cos(a), -9.6, 9.4 + 5.9 * math.sin(a)), 8)
    wood = speckled('wood', '#9a6238', 0.8)
    tube('post', [(-11.4, -7, 0), (-11.4, -7, 11.5), (-9.4, -7, 12.4)], 0.42, wood)
    lamp(-9.3, -7, 10.1, 1.0)


def gatehouse():
    st = material('s', '#ffffff', 0.88, vertex='col')
    pal = [c(v) for v in ('#d8b5a6', '#c39e9a', '#e8c7ae', '#b89496', '#cfa89a')]
    V, F, C, at, n = [], [], [], 0, 8

    def course(x0, x1, z0, z1, y, bw, bh, hole=None, bend=None):
        nonlocal at
        z, r = z0, 0
        while z < z1 - 0.1:
            x = x0 - (bw / 2 if r % 2 else 0)
            while x < x1 - 0.1:
                a0, a1 = max(x, x0), min(x + bw * rng.uniform(0.98, 1.02), x1)
                x += bw
                if a1 - a0 < 0.5 or (hole and hole((a0 + a1) / 2, z + bh / 2)):
                    continue
                u, v = np.meshgrid(np.linspace(0, 1, n), np.linspace(0, 1, n))
                px, pz = a0 + 0.1 + u * (a1 - a0 - 0.2), z + 0.1 + v * (min(bh, z1 - z) - 0.2)
                e = np.minimum(np.minimum(u, 1 - u) * (a1 - a0), np.minimum(v, 1 - v) * bh)
                hh = 0.75 * step(0, 0.35, e) + 0.35 * fbm(px, pz, 5, 3) + 0.25 * rng.random()
                P = np.stack([px, y - hh, pz], -1)
                if bend:
                    P = bend(P)
                V.append(P.reshape(-1, 3))
                F.append(grid(n, n) + at)
                at += n * n
                C.append(np.tile(np.array(pal[rng.integers(5)]) * rng.uniform(0.86, 1.08), (n * n, 1)))
            z += bh
            r += 1
    hole = lambda x, z: abs(x) < 6.4 and z < 15.0 - max(0, abs(x) - 3) * 0.9
    course(-9, 9, 0, 21.5, 0, 3.4, 2.15, hole)
    for sx in (-1, 1):  # two drum towers
        def bend(P, sx=sx):
            q = P[..., 0] / 4.6
            r = 4.9 - P[..., 1]
            return np.stack([sx * 11.6 + r * np.sin(q), 1.4 - r * np.cos(q), P[..., 2]], -1)
        course(-7.4, 7.4, 0, 25.6, 0, 3.0, 2.15, None, bend)
    mesh('blocks', np.vstack(V), np.vstack(F), [st], colour=np.vstack(C).clip(0, 1), smooth=True)
    mort = material('m', '#7a5f68', 0.95)
    box('back', (18, 2, 22), (0, 1.2, 10.7), mort)
    cope = speckled('cope', '#f0d2b6', 0.8, 0.8, 0.75)
    for sx in (-1, 1):
        lathe('drum', [(4.75, 0), (4.75, 25.5), (0, 25.5)], mort, None, (sx * 11.6, 1.4, 0), 40)
        lathe('ring', [(5.4, 24.2), (6.3, 25.4), (6.3, 26.8), (5.2, 26.9), (0, 26.9)], cope, None, (sx * 11.6, 1.4, 0), 40)
        for k in range(8):
            a = (k + 0.5) / 8 * 2 * math.pi
            box('merlon', (2.5, 1.3, 2.6), (sx * 11.6 + 5.6 * math.cos(a), 1.4 + 5.6 * math.sin(a), 28.0), cope, None, 0.2, (0, 0, a + math.pi / 2))
        box('slit', (1.1, 0.8, 3.4), (sx * 11.6, -4.55, 19.4), material('slit', '#ffd267', 0.4, glow=2.5))
    box('cope', (13.5, 3.4, 1.3), (0, 0.4, 22.0), cope, None, 0.25)
    for x in (-4.6, 0, 4.6):
        box('merlon', (2.8, 2.8, 2.6), (x, 0.4, 23.9), cope, None, 0.2)
    doorway(-1.2, speckled('arch', '#f0d2b6', 0.8, 0.9, 0.72), wide=2.0)
    iron = material('iron', '#4a3b52', 0.4, metal=0.7)
    for x in (-4, -2, 0, 2, 4):  # the portcullis, drawn up
        tube('bar', [(x, -1.4, 17), (x, -1.4, 12.6 - abs(x) * 0.05)], 0.24, iron)
        lathe('tip', [(0.36, 0), (0, -1.0)], iron, None, (x, -1.4, 12.6 - abs(x) * 0.05), 8)
    tube('bar', [(-4.8, -1.5, 13.9), (4.8, -1.5, 13.9)], 0.22, iron)
    for sx, col in ((-1, '#b8323e'), (1, '#b8323e')):
        V2, F2 = [], []
        for i in range(9):
            for x in (-1.7, 1.7):
                V2.append((sx * 11.6 + x, -5.1 - 0.25 * math.sin(i * 0.8 + x), 14.6 - i * 0.9))
        F2 = [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(8)]
        b = len(V2)
        V2 += [(sx * 11.6, -5.1, 9.0)]
        mesh('banner', V2, F2 + [(16, 17, b, b)], [material('cloth', col, 0.8, through=0.2)])
        ball('boss', (0.9, 0.3, 0.9), (sx * 11.6, -5.4, 11.6), material('gold', '#f3bd4a', 0.3, metal=0.7), seg=20)
        lamp(sx * 7.6, -2.4, 9.8, 0.85)


DOOR = (46, 38, 4)


def door(act):
    stage(DOOR[0], DOOR[1], DOOR[2], act, tilt=8)
    [stump, adobe, igloo, gatehouse][act]()
    shoot(f'{OUT}/door{act}.png')


# --- The crate that flies them in --------------------------------------------

CRATE, SPIN = (40, 26, 4), 8


def crate():
    s = stage(*CRATE, 0, tilt=9)
    plank, dark = speckled('plank', '#e0a45e', 0.6, 1.2, 0.66, 0.5), material('gap', '#5a321c', 0.9)
    steel = material('steel', '#b9c6d6', 0.28, metal=0.85)
    W_, D, H = 23, 13, 9
    box('core', (W_ - 1, D - 1, H - 0.6), (0, 0, H / 2 + 1), dark)
    for k in range(4):
        box('p', (W_, 0.7, 1.95), (0, -D / 2, 2.0 + k * 2.2), plank, None, 0.22)
    for x in np.linspace(-W_ / 2 + 1.3, W_ / 2 - 1.3, 9):
        box('t', (2.5, D, 0.7), (x, 0, H + 1), plank, None, 0.2)
    for sx in (-1, 1):
        box('side', (0.7, D, H - 0.5), (sx * W_ / 2, 0, H / 2 + 1), plank, None, 0.2)
        box('strap', (1.7, 0.5, H + 0.6), (sx * (W_ / 2 - 1.6), -D / 2 - 0.45, H / 2 + 1), steel, None, 0.12)
        box('strap', (1.7, D + 0.6, 0.4), (sx * (W_ / 2 - 1.6), 0, H + 1.5), steel, None, 0.12)
        for z in (2.2, H - 0.2):
            ball('rivet', 0.34, (sx * (W_ / 2 - 1.6), -D / 2 - 0.75, z), steel, seg=12)
    # Its badge: a critter's face.
    badge = lathe('disc', [(0, 0), (3.5, 0), (3.5, 0.5), (0, 0.5)], material('cream', '#fff1cf', 0.4, coat=0.5), None, (0, -D / 2 - 0.45, 5.5), 40, (math.pi / 2, 0, 0))
    lathe('rim', [(3.3, 0), (3.9, 0.1), (3.9, 0.7), (3.3, 0.8)], material('gold', '#ffc02e', 0.25, metal=0.6), None, (0, -D / 2 - 0.4, 5.5), 40, (math.pi / 2, 0, 0))
    fur_, face, eye = material('plum', '#e34ac6', 0.7), material('face', '#ffeccb', 0.7), material('eye', '#1a0a18', 0.1, coat=1.0)
    y = -D / 2 - 1.1
    ball('h', (2.7, 0.5, 2.45), (0, y, 5.0), fur_, seg=30)
    ball('f', (2.2, 0.4, 1.85), (0, y - 0.35, 4.85), face, seg=30)
    for sx in (-1, 1):
        ball('e', (0.42, 0.2, 0.72), (sx * 0.9, y - 0.72, 5.15), eye, seg=14)
        ball('g', (0.15, 0.1, 0.18), (sx * 0.9 + 0.12, y - 0.92, 5.45), material('gl', '#ffffff', 0.4, glow=1), seg=8)
        tube('a', [(sx * 0.9, y, 6.9), (sx * 1.3, y, 7.9), (sx * 1.9, y, 8.7)], 0.2, fur_)
        ball('b', 0.55, (sx * 1.95, y, 8.8), material('bob', '#ffc81e', 0.3, glow=0.4), seg=14)
    tube('m', [(-0.45, y - 0.72, 4.05), (0, y - 0.74, 3.8), (0.45, y - 0.72, 4.05)], 0.12, eye)
    # The trapdoor hangs open underneath.
    for sx in (-1, 1):
        box('flap', (0.6, D - 2, 4.6), (sx * (W_ / 2 - 2.6), 0, -0.7), plank, None, 0.15, (0, sx * 0.2, 0))
    red, white = material('red', '#e5383f', 0.35, coat=0.6), material('white', '#ffffff', 0.4)
    hubs = []
    for sx in (-1, 1):
        lathe('mast', [(0.9, 0), (0.55, 0.5), (0.4, 4.2), (0, 4.2)], steel, None, (sx * 8.4, 0, H + 1.4), 20)
        e = bpy.data.objects.new('hub', None)
        s.collection.objects.link(e)
        e.location = (sx * 8.4, 0, H + 5.6)
        ball('nut', (0.85, 0.85, 0.6), (0, 0, 0.1), material('brass', '#f2b62e', 0.3, metal=0.7), e, seg=20)
        for q in (0, 1):
            b = box('blade', (7.2, 1.5, 0.24), (3.9 * (1 if q else -1), 0, 0), red, e, 0.1, (0.24 * (1 if q else -1), 0, 0))
            box('tip', (1.3, 1.54, 0.28), (6.9 * (1 if q else -1), 0, 0), white, e, 0.1, (0.24 * (1 if q else -1), 0, 0))
        hubs.append(e)
    s.render.use_motion_blur = True
    s.render.motion_blur_shutter = 1.0
    for f in range(SPIN):  # half a turn, blurred over most of a step
        for k, e in enumerate(hubs):
            a = (f / SPIN) * math.pi * (1 if k else -1) + k * 0.9
            e.animation_data_clear()
            for t, d in ((1, -0.42), (2, 0.42)):
                e.rotation_euler = (0, 0, a + d * math.pi / SPIN * (1 if k else -1))
                e.keyframe_insert('rotation_euler', frame=t)
        s.frame_set(1, subframe=0.5)
        shoot(f'{OUT}/crate{f}.png')


# --- Plants ----------------------------------------------------------------------

CELL, KINDS = (18, 18, 3), 8


def flowerhead(x, y, z, r, petal, heart, n=8, cup=0.25, face=0.9):
    e = bpy.data.objects.new('fl', None)
    bpy.context.scene.collection.objects.link(e)
    e.location, e.rotation_euler = (x, y, z), (face, rng.uniform(-0.4, 0.4), 0)
    for k in range(n):
        a = k / n * 2 * math.pi
        p = ball('p', (r * 0.62, r * 0.34, r * 0.12), (math.cos(a) * r * 0.62, math.sin(a) * r * 0.62, 0), petal, e, seg=14)
        p.rotation_euler = (0, -cup, a)
    ball('h', (r * 0.36, r * 0.36, r * 0.24), (0, 0, r * 0.08), heart, e, seg=14)


def plants(act):
    s = stage(CELL[0] * KINDS, CELL[1], CELL[2], act, tilt=9, mid=0)
    at = lambda k: (k - KINDS / 2 + 0.5) * CELL[0]
    g = material('g', '#ffffff', 0.5, vertex='col', through=0.4)
    greens = [c('#6fbf2c'), c('#8bd23a'), c('#4f9e26')]
    stalk = material('stalk', '#5aa52c', 0.6)
    if act == 0:
        def bunch(x, petal, heart, n, r, tall, **k):
            pm, hm = material('p', petal, 0.5, through=0.25), material('h', heart, 0.6)
            blade_tuft(x, 0, 0, 30, tall * 0.6, 0.16, greens, g, 0.6, 1.4)
            for i in range(n):
                fx, h = x + (i - (n - 1) / 2) * 2.3 + rng.normal(0, 0.3), tall * rng.uniform(0.7, 1.05)
                y = rng.uniform(-1, 1)
                tube('s', [(x + (fx - x) * 0.4, y, 0), (fx + 0.2, y, h * 0.6), (fx, y, h)], 0.13, stalk)
                flowerhead(fx, y - 0.2, h, r, pm, hm, **k)
        bunch(at(0), '#ffffff', '#ffbf1f', 4, 1.35, 6.5, n=11) if False else None
        def spray(x, petal, heart, count, r, tall, petals, cup):
            pm, hm = material('p', petal, 0.5, through=0.25), material('h', heart, 0.6)
            blade_tuft(x, 0, 0, 34, tall * 0.6, 0.16, greens, g, 0.6, 1.4)
            for i in range(count):
                fx, h = x + (i - (count - 1) / 2) * 2.4 + rng.normal(0, 0.3), tall * rng.uniform(0.66, 1.05)
                y = rng.uniform(-1, 1)
                tube('s', [(x + (fx - x) * 0.4, y, 0), (fx + 0.2, y, h * 0.6), (fx, y, h)], 0.13, stalk)
                flowerhead(fx, y - 0.2, h, r, pm, hm, petals, cup)
        spray(at(0), '#ffffff', '#ffbf1f', 4, 1.45, 7, 11, 0.1)
        spray(at(1), '#ff4b34', '#2b1420', 3, 1.7, 7.5, 5, 0.6)
        red, white, st = material('red', '#e4382c', 0.35, coat=0.5), material('w', '#fff8e8', 0.7), material('st', '#fbe9cb', 0.8)
        toadstool(at(2) - 1, 0, 0, 1.7, red, white, st)
        toadstool(at(2) + 3.4, -0.8, 0, 0.95, red, white, st)
        blade_tuft(at(2) - 4, 0, 0, 20, 2.6, 0.15, greens, g)
        spray(at(3), '#ffd21f', '#e08a12', 5, 1.15, 6, 6, 0.45)
        # A round bush in berry.
        P, N = scatter_ball(1500, (4.6, 3.4, 4.0), 3)
        P = P * (1 + 0.16 * (noise(P[:, 0] / 1.6, P[:, 2] / 1.6 + P[:, 1], 4) - 0.5))[:, None]
        keep = P[:, 2] > -3
        leafs(P[keep] + [at(4), 0, 3.4], N[keep], 0.95, [c('#4c9a34'), c('#68b83e'), c('#3b812f')], g)
        ball('in', (4.0, 2.9, 3.4), (at(4), 0, 3.4), material('in', '#24501f', 0.9))
        by = material('berry', '#ff3d52', 0.25, coat=0.8)
        for k in range(26):
            q = P[rng.integers(len(P))]
            if q[1] < 0 and q[2] > -2:
                ball('b', 0.42, tuple(q * 1.05 + [at(4), 0, 3.4]), by, seg=12)
        spray(at(5), '#8d7bff', '#fff0a8', 5, 1.05, 6.6, 5, 0.75)
        for k in range(9):  # a fern
            a = (k / 8 - 0.5) * 2.5
            frond(at(6), 0, 0, a, 7.5 * (1 - abs(a) * 0.13), g, [c('#5cab36'), c('#7cc84a')])
        for x, k in ((-2.4, 1.0), (0.4, 1.4), (2.9, 0.8)):
            toadstool(at(7) + x, rng.uniform(-1, 1), 0, k, material('ochre', '#f0a63a', 0.4, coat=0.4), white, st)
        blade_tuft(at(7) + 4.5, 0, 0, 16, 2.4, 0.14, greens, g)
    elif act == 1:
        gr = material('cactus', '#ffffff', 0.55, vertex='col')
        spine = material('spine', '#fff3cf', 0.6)
        pink, yel = material('pink', '#ff5f8f', 0.5, through=0.2), material('yel', '#ffd84a', 0.6)

        def ribbed(x, r, h, ribs=14, y=0, z=0, tip=1.0):
            n, m = ribs * 6, 26
            a, t = np.meshgrid(np.linspace(0, 2 * math.pi, n), np.linspace(0, 1, m))
            prof = np.sqrt(np.clip(1 - np.abs(t * 1.55 - 0.55).clip(0, 1) ** 2.6, 0, 1)) * (0.88 + 0.12 * np.sin(t * math.pi))
            rib = 0.5 + 0.5 * np.cos(a * ribs)
            rr = r * prof * (0.84 + 0.16 * rib)
            V = np.stack([x + rr * np.cos(a), y + rr * np.sin(a), z + h * t], -1)
            col = lerp(c('#2f6f3c'), c('#7cc062'), rib[..., None])
            mesh('c', V.reshape(-1, 3), grid(n, m), [gr], colour=col.reshape(-1, 3), smooth=True)
            for i in range(ribs):
                aa = i / ribs * 2 * math.pi
                if math.sin(aa) > 0.3:
                    continue
                for tt in np.linspace(0.12, 0.92, max(4, int(h / 1.1))):
                    pr = math.sqrt(max(0, 1 - max(0, tt * 1.55 - 0.55) ** 2.6)) * (0.88 + 0.12 * math.sin(tt * math.pi)) * r
                    ball('s', 0.13, (x + pr * 1.02 * math.cos(aa), y + pr * 1.02 * math.sin(aa), z + h * tt), spine, seg=6)
        ribbed(at(0), 3.0, 5.4)
        flowerhead(at(0) + 0.3, -0.8, 5.7, 1.4, pink, yel, 9, 0.7, 0.7)
        flowerhead(at(0) - 1.5, -1.0, 5.1, 1.0, pink, yel, 9, 0.7, 0.9)
        pad = lambda x, z, r, a: ball('pad', (r * 0.82, r * 0.3, r), (x, rng.uniform(-0.4, 0.4), z), speckled('pad', '#64ab55', 0.6, 1.2, 0.7), None, lambda P: P @ np.array([[math.cos(a), 0, -math.sin(a)], [0, 1, 0], [math.sin(a), 0, math.cos(a)]]), 30)
        x = at(1)
        pad(x, 2.2, 2.6, 0); pad(x - 2.4, 5.4, 2.1, 0.5); pad(x + 2.3, 5.6, 2.2, -0.45); pad(x + 0.2, 8.0, 1.6, 0)
        for dx, z in ((-3.6, 7.3), (3.5, 7.6), (0.2, 9.8), (2.2, 8.0)):
            ball('fruit', (0.5, 0.5, 0.75), (x + dx, -0.3, z), material('fruit', '#e8345c', 0.4, coat=0.4), seg=14)
        dry = [c('#d6b04e'), c('#a7a04a'), c('#e6cc74')]
        blade_tuft(at(2), 0, 0, 60, 6.2, 0.13, dry, g, 0.55, 0.9)
        # A steer's skull.
        bone, dark = speckled('bone', '#fdf0d2', 0.6, 1.4, 0.8, 0.2), material('hole', '#4a2a22', 0.9)
        x = at(3)
        ball('cran', (2.2, 1.9, 1.7), (x - 0.4, 0, 2.4), bone)
        ball('snout', (2.1, 1.25, 1.0), (x + 2.2, -0.2, 1.5), bone)
        ball('eye', (0.62, 0.4, 0.6), (x + 0.4, -1.65, 2.5), dark, seg=16)
        ball('nose', (0.42, 0.4, 0.3), (x + 3.7, -1.0, 1.7), dark, seg=12)
        for sx, k in ((-1, 1.0), (1, 0.75)):
            tube('horn', [(x - 0.6 + sx * 0.8, 0.2, 3.6), (x - 0.6 + sx * 3.2, 0.2, 4.4), (x - 0.6 + sx * 3.8 * k, 0.1, 7.2)], 0.62, bone, taper=[1.1, 0.8, 0.12])
        blade_tuft(x - 4.6, 0.5, 0, 14, 3.0, 0.12, dry, g)
        rk = speckled('rk', '#d9824e', 0.9, 0.9, 0.6, 0.6)
        boulder(at(4) - 1.6, 1.4, 2.9, rk); boulder(at(4) + 2.4, 0.8, 1.8, rk, -0.8); boulder(at(4) + 4.4, 0.4, 0.9, rk, -1)
        blade_tuft(at(5), 0, 0.2, 24, 5.6, 0.62, [c('#7fb38a'), c('#9ccaa0'), c('#6aa07c')], g, 0.75, 0.3, 0.3)
        ribbed(at(6), 1.35, 9.6, 11)
        for sx, z, h in ((-1, 3.2, 3.8), (1, 4.4, 3.4)):
            tube('arm', [(at(6) + sx * 0.8, 0, z), (at(6) + sx * 2.4, 0, z + 0.1), (at(6) + sx * 2.7, 0, z + 1.3)], 0.78, material('arm', '#4f9850', 0.6))
            ribbed(at(6) + sx * 2.7, 0.9, h, 9, 0, z + 0.4)
        flowerhead(at(6), -0.5, 9.8, 0.9, material('w', '#fff6e0', 0.5), yel, 8, 0.6, 0.6)
        tw = material('tumble', '#c99a55', 0.8)
        for k in range(46):  # tumbleweed
            a = rng.normal(0, 1, (4, 3))
            a = a / np.linalg.norm(a, axis=1, keepdims=True) * [3.3, 2.6, 3.0]
            a[1:3] *= 1.08
            tube('t', [tuple(q + [at(7), 0, 3.0]) for q in a], 0.09, tw)
    elif act == 2:
        sn = snowy()
        ice = material('ice', '#8fd6fb', 0.04, coat=1.0, through=0.35, glow=0.08)
        rk = speckled('rk', '#8ea6c6', 0.85, 0.9, 0.6, 0.6)

        def crystals(x, col, k=1.0):
            m = material('cr', col, 0.04, coat=1.0, through=0.35, glow=0.1)
            for dx, h, r, a in ((-2.6, 4.2, 0.95, -0.42), (2.5, 4.8, 1.0, 0.36), (0.2, 7.6, 1.35, 0.04), (-1.2, 5.6, 0.9, -0.18), (1.3, 5.0, 0.85, 0.2), (3.6, 2.6, 0.6, 0.6)):
                o = lathe('cr', [(0, 1), (0.95, 0.76), (1, 0), (0, 0)], m, None, (x + dx, rng.uniform(-0.8, 0.8), -0.2), 6, (0, a, rng.uniform(0, 1)))
                o.scale = (r * k, r * k, h * k)
                for p in o.data.polygons:
                    p.use_smooth = False
            ball('d', (4.6, 1.8, 0.8), (x, -0.2, 0), sn)
        crystals(at(0), '#7fd0fb')
        spruce(at(1), 9.5, 3.6)
        boulder(at(2) - 1.5, 1.4, 2.9, rk, snow=sn); boulder(at(2) + 2.5, 0.7, 1.7, rk, -0.8, snow=sn)
        x = at(3)  # a snowman
        coal, car = material('coal', '#23202c', 0.6), material('carrot', '#ff8a1f', 0.5)
        for z, r in ((2.4, 2.8), (6.0, 2.05), (8.9, 1.5)):
            ball('b', (r, r * 0.95, r * 0.95), (x, 0, z), sn)
        for dx in (-0.5, 0.5):
            ball('e', 0.2, (x + dx, -1.36, 9.3), coal, seg=10)
        lathe('n', [(0.26, 0), (0, 1.7)], car, None, (x, -1.3, 8.85), 10, (math.pi / 2, 0, 0.3))
        for z in (5.3, 6.3):
            ball('u', 0.22, (x, -1.95, z), coal, seg=10)
        lathe('sc', [(1.35, -0.4), (1.75, 0), (1.35, 0.4)], material('sc', '#e5383f', 0.9), None, (x, 0, 7.55), 30)
        box('se', (0.8, 0.4, 2.0), (x + 0.9, -1.75, 6.6), material('se', '#e5383f', 0.9), None, 0.12, (0.1, -0.15, 0))
        lathe('hat', [(2.0, 0), (2.0, 0.25), (1.2, 0.3), (1.25, 2.2), (0, 2.25)], coal, None, (x, 0, 10.0), 30, (0, 0.12, 0))
        for sx in (-1, 1):
            tube('arm', [(x + sx * 1.8, 0, 6.4), (x + sx * 3.4, -0.3, 7.4), (x + sx * 4.4, -0.3, 8.6)], 0.17, material('tw', '#6b4a35', 0.9))
        crystals(at(4), '#b69cff', 0.86)
        # A holly bush under snow.
        P, N = scatter_ball(1100, (4.2, 3.2, 3.4), 3)
        P = P * (1 + 0.16 * (noise(P[:, 0] / 1.6, P[:, 2] / 1.6 + P[:, 1], 4) - 0.5))[:, None]
        k_ = P[:, 2] > -2.6
        leafs(P[k_] + [at(5), 0, 2.9], N[k_], 1.0, [c('#2f7a4a'), c('#3f9458'), c('#25603c')], g)
        ball('in', (3.7, 2.7, 2.9), (at(5), 0, 2.9), material('in', '#1d4a33', 0.9))
        ball('cap', (4.1, 3.0, 1.7), (at(5), 0.2, 5.2), sn, None, lambda P: P * (1 + 0.3 * (noise(P[:, :1] * 3, P[:, 1:2] * 3, 1) - .5)))
        by = material('berry', '#ff2f48', 0.25, coat=0.8)
        for k in range(40):
            q = P[rng.integers(len(P))]
            if q[1] < -0.6 and -2.0 < q[2] < 1.8:
                ball('b', 0.42, tuple(q * 1.06 + [at(5), 0, 2.9]), by, seg=12)
        spruce(at(6) - 1.6, 7.4, 3.0, 4)
        spruce(at(6) + 3.4, 4.6, 2.1, 5)
        for dx, z, k in ((0, 1.1, 1.5), (-2.4, 0.7, 1.1), (2.2, 0.7, 1.2), (0.2, 3.2, 1.0)):  # a stack of snowballs and a lantern
            ball('sb', k, (at(7) + dx, 0.3, z), sn)
        lamp(at(7) + 4.6, -0.6, 1.1, 1.05)
    else:
        iron = material('iron', '#43364f', 0.4, metal=0.6)
        x = at(0)  # a lamp post
        lathe('post', [(1.1, 0), (1.1, 0.5), (0.45, 1.0), (0.32, 8.0), (0.6, 8.3), (0, 8.4)], iron, None, (x, 0, 0), 16)
        lamp(x, 0, 10.0, 1.45, iron)
        wood, hoop = speckled('w', '#b06c3a', 0.7, 1.6, 0.55, 0.5), material('hoop', '#c9a24c', 0.35, metal=0.7)
        x = at(1)
        lathe('barrel', [(0, 0), (2.3, 0), (2.85, 2.0), (2.95, 3.4), (2.85, 4.8), (2.3, 6.8), (2.0, 6.8), (2.0, 6.5), (0, 6.5)], wood, None, (x, 0, 0), 40)
        for k in range(18):
            a = k / 18 * 2 * math.pi
            tube('seam', [(x + 2.33 * math.cos(a), 2.33 * math.sin(a), 0), (x + 2.98 * math.cos(a), 2.98 * math.sin(a), 3.4), (x + 2.33 * math.cos(a), 2.33 * math.sin(a), 6.8)], 0.06, material('seam', '#5a3018', 0.9))
        for z, r in ((1.2, 2.72), (5.6, 2.72), (0.35, 2.45), (6.4, 2.45)):
            lathe('hoop', [(r, -0.35), (r + 0.18, -0.3), (r + 0.18, 0.3), (r, 0.35)], hoop, None, (x, 0, z), 40)
        # Roses climbing out of an urn.
        stone = speckled('stone', '#e2c0ac', 0.85, 1.2, 0.7, 0.4)
        for x, petal in ((at(2), '#e0284e'), (at(5), '#ffb3c8')):
            lathe('urn', [(0, 0), (1.7, 0), (1.7, 0.5), (0.8, 0.9), (0.8, 1.4), (2.2, 2.4), (2.7, 4.2), (3.1, 4.5), (3.1, 5.0), (2.5, 5.0), (0, 4.6)], stone, None, (x, 0, 0), 36)
            P, N = scatter_ball(620, (3.3, 2.7, 2.4), 3)
            k_ = P[:, 2] > -0.8
            leafs(P[k_] + [x, 0, 6.0], N[k_], 0.95, [c('#4a8a34'), c('#69a83e'), c('#3a6f2c')], g)
            ball('in', (2.8, 2.2, 1.9), (x, 0, 6.0), material('in', '#28451f', 0.9))
            rm = material('rose', petal, 0.5, through=0.2)
            for dx, dz in ((-2.0, 6.6), (0.3, 8.0), (2.2, 6.9), (0.6, 6.0), (-0.9, 7.4), (-1.1, 5.4), (1.9, 5.3)):
                for q in range(3):
                    lathe('r', [(0.12, 0), (0.75 - q * 0.2, 0.35), (0.82 - q * 0.22, 0.75 + q * 0.12), (0.6 - q * 0.2, 0.6)], rm, None, (x + dx, -2.4, dz), 14, (1.0, rng.uniform(-0.4, 0.4), q))
        x = at(3)  # a banner on a stand
        lathe('foot', [(1.5, 0), (1.4, 0.4), (0.3, 0.9), (0.24, 12.2), (0, 12.2)], iron, None, (x, 0.4, 0), 16)
        tube('arm', [(x - 2.5, 0, 11.6), (x + 2.5, 0, 11.6)], 0.2, iron)
        ball('fin', 0.5, (x, 0.4, 12.6), hoop, seg=16)
        V = [(x - 2.1 + 4.2 * i / 8, -0.3 - 0.25 * math.sin(i * 1.3 + j * 0.7), 11.5 - j * (0.95 if j < 9 else 0.95) - (0 if j < 9 else abs(i - 4) * -0.35)) for j in range(10) for i in range(9)]
        mesh('b', V, grid(9, 10), [material('cl', '#2f8f93', 0.8, through=0.2)], smooth=True)
        ball('boss', (1.05, 0.3, 1.05), (x, -0.7, 7.6), hoop, seg=24)
        boulder(at(4) - 1.5, 1.2, 2.5, stone); boulder(at(4) + 2.2, 0.8, 1.7, stone, -0.6)
        for k in range(5):
            frond(at(4) + 3.6, 0, 0, (k / 4 - 0.5) * 2, 4.6, g, [c('#5f8f3a'), c('#86ad4c')])
        x = at(6)  # a stack of crates
        for dx, z, k, r in ((-1.6, 1.8, 3.6, 0.1), (2.4, 1.5, 3.0, -0.2), (-0.8, 5.0, 2.8, 0.35)):
            box('c', (k, k, k), (x + dx, 0, z), wood, None, 0.15, (0, 0, r))
            for q in (-1, 1):
                box('e', (k * 1.05, k * 1.05, k * 0.16), (x + dx, 0, z + q * k * 0.42), wood, None, 0.08, (0, 0, r))
        for dx, h in ((-1.6, 4.4), (0.4, 6.0), (2.1, 3.4)):  # candles
            lathe('candle', [(0, 0), (0.8, 0), (0.72, h), (0.4, h - 0.2), (0, h - 0.3)], material('wax', '#fff0d0', 0.4, through=0.3), None, (at(7) + dx, 0, 0), 20)
            lathe('flame', [(0, 0), (0.36, 0.5), (0.24, 1.2), (0, 2.0)], material('flame', '#ffc545', 0.3, glow=6), None, (at(7) + dx, 0, h - 0.1), 12)
        lathe('dish', [(3.4, 0), (3.7, 0.5), (3.3, 0.35), (0, 0.3)], hoop, None, (at(7) + 0.3, 0, 0), 36)
    shoot(f'{OUT}/plants{act}.png')


def leafs(P, N, size, tints, mat):
    """Leaves lying outward over a mass."""
    n = len(P)
    side = np.cross(N, rng.normal(0, 1, (n, 3)))
    side /= np.linalg.norm(side, axis=1, keepdims=True)
    along = np.cross(N, side) + N * rng.uniform(0.1, 0.9, (n, 1))
    r = size * rng.uniform(0.7, 1.2, (n, 1))
    V = np.stack([P, P + along * r * .5 + side * r * .4, P + along * r, P + along * r * .5 - side * r * .4], 1).reshape(-1, 3)
    t = np.array(tints)[rng.integers(len(tints), size=n)] * rng.uniform(0.75, 1.3, (n, 1))
    mesh('leafs', V, np.arange(n * 4).reshape(-1, 4), [mat], colour=np.repeat(t, 4, 0).clip(0, 1))


def frond(x, y, z, a, L, mat, tints):
    """One arching fern frond with its leaflets."""
    V, F, C = [], [], []
    p, d = np.array([x, y, z], float), np.array([math.sin(a), rng.uniform(-0.3, 0.1), math.cos(a)])
    n = 22
    for q in range(n):
        t = q / n
        p = p + d * L / n
        d = d + np.array([math.sin(a) * 0.05, 0, -0.045 * (0.6 + abs(a)) - 0.03 * t])
        d /= np.linalg.norm(d)
        side = np.cross(d, [0, -1.0, 0])
        w = L * 0.24 * math.sin(math.pi * min(1, 0.15 + t * 0.85)) ** 0.8
        for sg in (-1, 1):
            b, tip = len(V), p + side * sg * w + d * w * 0.5
            mid = p + side * sg * w * .5 + d * w * .1
            V += [tuple(p), tuple(mid - d * 0.17), tuple(tip), tuple(mid + d * 0.2)]
            F.append((b, b + 1, b + 2, b + 3))
            C += [np.array(tints[q % len(tints)]) * (0.7 + 0.5 * t)] * 4
    mesh('frond', V, F, [mat], colour=np.array(C).clip(0, 1))


def spruce(x, H, R, seed=2):
    """The landscape's snow-laden spruce, small and near."""
    g = np.random.default_rng(seed)
    V, F, C = [], [], []
    lathe('trunk', [(0.5, -0.3), (0.12, H * 0.9), (0, H * 0.9)], material('trunk', '#7a5642', 0.9), None, (x, 0, 0), 12)
    z = 1.0
    while z < H - 0.3:
        t = z / H
        reach = R * (1 - t) ** 0.85 + 0.15
        for j in range(int(12 + 9 * (1 - t))):
            a, L = g.uniform(0, 6.283), reach * g.uniform(0.75, 1.08)
            d, side = np.array([math.cos(a), math.sin(a), 0]), np.array([-math.sin(a), math.cos(a), 0])
            load = g.uniform(0.4, 1.0)
            for layer in (0, 1):
                if layer and load < 0.52:
                    continue
                b, m = len(V), 9
                for q in range(m):
                    u = q / (m - 1)
                    p = np.array([x, 0, z]) + d * L * u + np.array([0, 0, 0.25 * u - 0.36 * L * u * u])
                    w = L * 0.3 * math.sin(math.pi * min(1, .12 + u * .88)) ** .8 * (1 if q % 2 else .62) * (.82 if layer else 1)
                    up = (0.10 + 0.14 * math.sin(math.pi * u)) if layer else 0
                    V += [p + side * w + [0, 0, up - .1], p + [0, 0, up + .05], p - side * w + [0, 0, up - .1]]
                    C += [c('#fbfdff') if layer else c('#2f7a62') * g.uniform(.8, 1.2) * (.6 + .6 * u)] * 3
                for q in range(m - 1):
                    k = b + q * 3
                    F += [(k, k + 1, k + 4, k + 3), (k + 1, k + 2, k + 5, k + 4)]
        z += (0.34 + 0.4 * (1 - t)) * H / 11
    mesh('spruce', V, F, [material('sp', '#ffffff', 0.7, vertex='col')], colour=np.array(C).clip(0, 1))
    ball('foot', (R * 0.8, R * 0.5, 0.6), (x, 0, 0), snowy())


# --- Steel and planks: tiles the ground painter repeats --------------------------

def steel():
    """A 96 by 96 unit sheet of riveted plate that repeats both ways."""
    s = stage(96, 96, 0, 2, tilt=0, key=3.2)
    s.camera.location.z = 48
    m = material('plate', '#ffffff', 0.42, metal=0.35, vertex='col')
    V, F, C, at, n = [], [], [], 0, 60
    PW, PH = 16, 12
    for j in range(-1, 9):
        for i in range(-1, 7):
            gx, gy = i % 6, j % 8
            r = np.random.default_rng(gx * 17 + gy * 101 + 3)
            u, v = np.meshgrid(np.linspace(0, 1, n), np.linspace(0, 1, n))
            x, z = -48 + (i + (j % 2) * 0.5) * PW + u * PW, 96 - (j + v) * PH
            e = np.minimum(np.minimum(u, 1 - u) * PW, np.minimum(v, 1 - v) * PH)
            h = 0.9 * step(0.12, 0.55, e) + 0.5 * r.random()
            wear = fbm(u * 5 + gx * 9, v * 4 + gy * 7, 3, 4)
            brushed = noise(u * 5 + gx * 3, v * 95, 5)
            tone = np.array([0.50, 0.57, 0.68]) * r.uniform(0.82, 1.1)
            col = tone * (0.84 + 0.22 * brushed + 0.35 * (wear - 0.5))[..., None]
            rust = step(0.60, 0.78, wear + 0.10 * (1 - step(0, 1.8, e)))[..., None] * 0.75
            col = lerp(col, c('#a5663c'), rust)
            col = lerp(col, np.array([0.16, 0.18, 0.24]), (1 - step(0.05, 0.3, e))[..., None])
            V.append(np.stack([x, -h, z], -1).reshape(-1, 3))
            F.append(grid(n, n)[:, ::-1] + at)
            at += n * n
            C.append(col.reshape(-1, 3))
    mesh('plates', np.vstack(V), np.vstack(F), [m], colour=np.vstack(C).clip(0, 1), smooth=True)
    rv = material('rivet', '#b9c4d4', 0.35, metal=0.5)
    for j in range(-1, 9):
        for i in range(-1, 7):
            x, z = -48 + (i + (j % 2) * 0.5) * PW, 96 - j * PH
            for dx in (1.7, PW / 2, PW - 1.7):
                for dz in (1.6, PH - 1.6):
                    ball('r', (0.62, 0.55, 0.62), (x + dx, -1.25, z - dz), rv, seg=14)
    shoot(f'{OUT}/steel.png')


def hazard():
    """The painted lip steel wears: 48 units of stripe, four deep, repeating."""
    stage(48, 5, 5, 2, tilt=0, key=3.4)
    yel, blk = speckled('y', '#ffc81c', 0.45, 0.8, 0.86, 0.1), speckled('b', '#2c2c38', 0.5, 0.8, 0.8, 0.1)
    box('lip', (60, 2, 4), (0, 0, -2), yel, None, 0.45)
    for k in range(-5, 6):
        x = k * 8
        mesh('s', [(x, -1.06, -3.9), (x + 4, -1.06, -3.9), (x + 7, -1.06, -0.1), (x + 3, -1.06, -0.1)], [(0, 1, 2, 3)], [blk])
    box('edge', (60, 2.6, 0.5), (0, 0, -0.2), material('bright', '#e9f0f8', 0.3, metal=0.6), None, 0.15)
    box('gap', (60, 2, 0.6), (0, 0.4, -4.5), material('gap', '#3a4152', 0.8))
    shoot(f'{OUT}/hazard.png')


def plank():
    """Boards on edge, 96 units of them, eight deep, repeating."""
    stage(96, 8, 8, 0, tilt=0, key=3.6)
    V, F, C, at, n = [], [], [], 0, 14
    for k in range(24):
        r = np.random.default_rng(k)
        u, v = np.meshgrid(np.linspace(0, 1, n), np.linspace(0, 1, 40))
        x, z = -48 + k * 4 + 0.12 + u * 3.76, -v * 8.4 + 0.1
        e = np.minimum(u, 1 - u) * 3.76
        grain = noise(u * 9 + k * 7 + 1.2 * noise(v * 3, u * 0 + k, 2), v * 2.5, 6)
        h = 0.5 * step(0, 0.35, e) + 0.35 * r.random() + 0.16 * grain
        tone = np.array(c(['#eebb74', '#e3a559', '#f3c888', '#d9984e'][r.integers(4)])) * r.uniform(0.9, 1.06)
        col = tone * (0.72 + 0.42 * grain)[..., None]
        V.append(np.stack([x, -h, z], -1).reshape(-1, 3))
        F.append(grid(n, 40)[:, ::-1] + at)
        at += n * 40
        C.append(col.reshape(-1, 3))
        ball('nail', (0.34, 0.2, 0.34), (-48 + k * 4 + 2, -1.0, -1.5), material('nail', '#6d5a50', 0.4, metal=0.6), seg=12)
    mesh('boards', np.vstack(V), np.vstack(F), [material('wd', '#ffffff', 0.7, vertex='col')], colour=np.vstack(C).clip(0, 1), smooth=True)
    box('back', (100, 1, 9), (0, 1, -4), material('bk', '#5e3517', 0.9))
    shoot(f'{OUT}/plank.png')


# --- Chamber walls: the far side of a sealed cave, with openings to the country ---

WALL = (480, 112)


def wall(act):
    """The back of a cave, `WALL` units, standing on its floor, pierced by openings a level apart."""
    w, h = WALL
    s = stage(w, h, 0, act, tilt=0, key=2.2, sky=0.9)
    res = 3 if SS > 2 else 2
    nx, nz = w * res, h * res
    x, z = np.meshgrid(np.linspace(-w / 2, w / 2, nx), np.linspace(0, h, nz))
    pitch = 80
    cx = (np.round(x / pitch - 0.5) + 0.5) * pitch
    ident = hash2(cx, cx * 0, 9)
    m = material('cave', '#ffffff', 0.9 if act != 2 else 0.35, vertex='col', coat=0.4 if act == 2 else 0)
    if act == 3:  # a cellar arcade: pointed windows between ribs
        hw, sill, spring = 13.0, 13.0, 30.0
        dx = np.abs(x - cx)
        arch = np.where(z < spring, dx - hw, np.hypot(dx + hw * 0.6, z - spring) - hw * 1.6)
        d = np.maximum(arch, sill - z)
    else:
        wob = 6 * (fbm(x / 21, z / 19, 3 + act, 2) - 0.5) * 2 + 1.2 * (noise(x / 4, z / 4, 8) - 0.5)
        hw = 15 + 10 * ident
        d = (np.hypot((x - cx - 8 * (ident - 0.5)) / hw, (z - 27 - 8 * ident) / (15 + 7 * ident)) - 1) * 14 + wob
        if act == 1:
            d = np.maximum(d, (11 + 3 * fbm(x / 9, z * 0, 5, 3)) - z)
    lip = np.exp(-np.maximum(d, 0) / 3.5)
    if act == 0:
        clod = 1 - cells(x / 8, z / 6.5, 2)[0]
        dep = 5 * fbm(x / 26, z / 20, 1, 5) + 2.0 * clod - 3.5 * lip
        band = z + 16 * fbm(x / 50, z / 50, 4, 3)
        col = lerp(c('#7a5338'), c('#a87a50'), step(0.35, 0.7, fbm(x / 40, band / 7, 7, 4))[..., None])
        col = lerp(col, c('#6c8a3c'), (0.55 * step(0.5, 0.72, fbm(x / 12, z / 9, 13, 4)) * step(9, 0.5, d))[..., None] if False else (0.5 * step(0.52, 0.7, fbm(x / 12, z / 9, 13, 4)) * lip)[..., None])
    elif act == 1:
        band = z / 7 + 2.4 * fbm(x / 70, z / 60, 4, 3)
        hard = hash2(np.floor(band), band * 0, 3)
        dep = 3.2 * hard * np.sin((band % 1) * math.pi) ** 0.35 + 3 * fbm(x / 22, z / 9, 5, 5) - 3 * lip
        pal = np.stack([c(v) for v in ('#c98055', '#dd9f6c', '#b96a44', '#e5b27e')])
        col = pal[(hash2(np.floor(band), band * 0, 8) * 3.99).astype(int)]
    elif act == 2:
        a, b, who = cells((x + 9 * fbm(x / 20, z / 20, 1, 3)) / 24, z / 17, 3)
        dep = 4.5 * who + 2 * step(0, 0.2, b - a) + 2 * fbm(x / 14, z / 12, 4, 4) - 3 * lip
        col = lerp(c('#6fb4dc'), c('#b4e2f6'), np.clip(0.6 * who + 0.9 * (fbm(x / 30, z / 20, 6, 4) - 0.3), 0, 1)[..., None])
        col = lerp(col, c('#eefaff'), (0.8 * (1 - step(0, 0.05, b - a)) + 0.5 * lip).clip(0, 1)[..., None])
    else:
        rowh, bw = 7.0, 15.0
        r = np.floor(z / rowh)
        bx = x + (r % 2) * bw / 2
        ex, ez = np.minimum(bx % bw, bw - bx % bw), np.minimum(z % rowh, rowh - z % rowh)
        e = np.minimum(ex, ez)
        who = hash2(np.floor(bx / bw), r, 4)
        frame = 1 - step(2.6, 3.0, d)
        pil = 1 - step(4.4, 5.0, np.abs(np.abs(x - cx) - pitch / 2))
        dep = 0.9 * step(0.1, 0.6, e) * (1 - frame) + 0.5 * who + 0.9 * fbm(x / 6, z / 5, 5, 4) + 1.6 * frame + 3.4 * pil
        pal = np.stack([c(v) for v in ('#b08f98', '#c3a0a0', '#a58692', '#ceaca6')])
        col = pal[(who * 3.99).astype(int)] * (0.55 + 0.45 * step(0, 0.4, np.maximum(e, frame * 9)))[..., None]
        col = lerp(col, c('#ddc0b0'), (frame * 0.8 + pil * 0.35).clip(0, 1)[..., None])
    col = col * (0.72 + 0.5 * fbm(x / 7, z / 6, 21, 4))[..., None]
    dep = dep - 2.5 * np.exp(-((np.maximum(d, 0) / 1.6) ** 2)) * (act != 3)
    V = np.stack([x, -dep, z], -1).reshape(-1, 3)
    mesh('cave', V, grid(nx, nz), [m], colour=col.reshape(-1, 3).clip(0, 1), smooth=True)
    if act == 0:  # pit props hold the roof
        wood = speckled('prop', '#a8713f', 0.8, 0.6, 0.55, 0.7)
        for k in range(-3, 4):
            px = k * pitch
            tube('p', [(px, -8, -1), (px + 0.6, -8, 55), (px, -8, 113)], 2.6, wood)
            for sg in (-1, 1):
                tube('b', [(px, -8, 62), (px + sg * 16, -8, 84)], 1.6, wood)
        root = material('root', '#8a5a35', 0.8)
        for k in range(70):
            rx, rz = rng.uniform(-w / 2, w / 2), rng.uniform(64, 112)
            P = [(rx, -7.5, rz)]
            for _ in range(6):
                rx += rng.normal(0, 2.4)
                rz -= rng.uniform(2, 7)
                P.append((rx, -7.5, rz))
            tube('r', P, rng.uniform(0.3, 0.9), root, taper=list(np.linspace(1.1, 0.12, 7)))
    shoot(f'{OUT}/wall{act}.png')
    # The openings, cut from the exact distance to their edge so that it is clean.
    from PIL import Image
    im = np.array(Image.open(f'{OUT}/wall{act}.png'))
    hole = np.array(Image.fromarray(d[::-1].astype('f4')).resize(im.shape[1::-1], Image.BICUBIC))
    im[..., 3] = (np.clip(hole * SS / 1.4 + 0.5, 0, 1) * 255).astype('u1')
    Image.fromarray(im).save(f'{OUT}/wall{act}.png')


# --- The mill's sails, seen from the hill -------------------------------------------

def sails():
    s = stage(30, 30, 15, 0, tilt=0, key=4.2)
    s.camera.location.z = 0
    wood, cloth = material('w', '#a8784e', 0.8), material('cl', '#fff6e4', 0.8, through=0.3)
    e = bpy.data.objects.new('e', None)
    s.collection.objects.link(e)
    for k in range(4):
        a = bpy.data.objects.new('a', None)
        s.collection.objects.link(a)
        a.parent, a.rotation_euler = e, (0, k * math.pi / 2, 0)
        box('spar', (0.55, 0.55, 14), (0, 0, 7), wood, a)
        mesh('cloth', [(0.4, 0.1, 2.6), (3.6, -0.5, 2.6), (3.6, -0.5, 13.6), (0.4, 0.1, 13.6)], [(0, 1, 2, 3)], [cloth], parent=a)
        for z in np.linspace(2.6, 13.6, 8):
            box('lath', (3.4, 0.2, 0.22), (2.0, -0.45, z), wood, a, 0, (0, 0, -0.18))
        for x in (3.6, 2.0):
            box('hem', (0.22, 0.2, 11), (x, -0.6 if x > 3 else -0.4, 8.1), wood, a)
    ball('hub', (1.3, 0.8, 1.3), (0, -0.5, 0), wood)
    e.rotation_euler = (0, 0.35, 0)
    shoot(f'{OUT}/sails.png')


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for job in sys.argv[2:]:
        name, act = job.rstrip('0123'), job[len(job.rstrip('0123')):]
        fn = dict(door=door, crate=crate, plants=plants, steel=steel, hazard=hazard, plank=plank, wall=wall, sails=sails)[name]
        fn(int(act)) if act else fn()
