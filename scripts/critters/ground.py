"""Renders the ground of each act: its body in section, its surface and its underside.

Not in CI. Needs `pip install bpy numpy`:

    python3 scripts/critters/ground.py <out dir> <act 0-3> [body|crust|under ...]

The body is a sculpted cliff 480 units wide and 200 high, of which each level
shows a different 320. The crust and the underside are strips as wide with a
transparent ground, which the game lays along whatever surface the level has, a
column at a time.
"""
import math
import os
import sys
import numpy as np
import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from stage import *
from relief import *

OUT, ACT = sys.argv[1], int(sys.argv[2])
WHAT = sys.argv[3:] or ['body', 'crust', 'under']
SS = float(os.environ.get('SS', 4))   # pixels to a unit
SAMPLES = int(os.environ.get('SAMPLES', 32))
W, H = 480, 200
UP, DOWN = 7, 9        # units the crust strip shows over and under the surface line
HANG = 11              # units the underside strip hangs
rng = np.random.default_rng(100 + ACT)
c = srgb


def stage(w, h, foot, tilt=0.0, warm=(1.0, 0.95, 0.86), key=3.2, sky=0.9):
    s = reset(SAMPLES, True)
    world(srgb('#dcecff'), srgb(['#b59a84', '#c99a78', '#9fd0f0', '#b58c96'][ACT]), sky)
    sun('key', (0.45, 0.85, -1.15), key, 0.12, warm)
    camera(w, int(w * SS), int(h * SS), mid_x=w / 2, foot=foot, tilt=tilt)
    return s


# --- Bodies ----------------------------------------------------------------

def relief(name, height, colour, mat, res=4):
    """A cliff face: `height(x, z)` towards the camera, `colour(x, z, height)` on it."""
    nx, nz = W * res + 1, H * res + 1
    x, z = np.meshgrid(np.linspace(0, W, nx), np.linspace(-H, 0, nz))
    h = height(x, z)
    C = colour(x, z, h)
    V = np.stack([x, -h, z], -1).reshape(-1, 3)
    return mesh(name, V, grid(nx, nz), [mat], colour=C.reshape(-1, 3).clip(0, 1), smooth=True), h


def stones(n, where, size, tint, mat, height, flat=(1, 0.8, 0.72), seeds=8):
    """Stones bedded in the face. `where(n)` gives their x and z."""
    V, F, C, at = [], [], [], 0
    kinds = [rock(k + ACT * 20) for k in range(seeds)]
    x, z = where(n)
    r = size(n)
    hh = height(x, z)
    for i in range(n):
        P, Q = kinds[i % seeds]
        a = rng.uniform(-0.5, 0.5)
        rot = np.array([[math.cos(a), 0, math.sin(a)], [0, 1, 0], [-math.sin(a), 0, math.cos(a)]])
        p = (P * np.array(flat) * r[i] * rng.uniform(0.85, 1.15, 3)) @ rot + [x[i], -hh[i] + r[i] * 0.12, z[i]]
        V.append(p)
        F.append(Q + at)
        at += len(P)
        t = np.array(tint[rng.integers(len(tint))]) * rng.uniform(0.8, 1.15)
        C.append(np.tile(t, (len(P), 1)) * (0.9 + 0.2 * noise(P[:, 0:1] * 5, P[:, 2:3] * 5, i)))
    return mesh('stones', np.vstack(V), np.vstack(F), [mat], colour=np.vstack(C), smooth=True)


def fossils(kind, spots, mat, dark=None):
    for x, z, r, a in spots:
        e = bpy.data.objects.new('f', None)
        bpy.context.scene.collection.objects.link(e)
        e.location, e.rotation_euler = (x, -2.4, z), (0, a, 0)
        if kind == 'ammonite':
            t = np.linspace(0, 1, 90)
            ang, rad = t * 2.7 * 2 * math.pi, r * (0.12 + 0.88 * t ** 1.5)
            o = tube('shell', [(0, 0, 0)] * 90, 1.0, mat, e, None)
            bend(o, [(math.cos(a_) * r_, -0.1, math.sin(a_) * r_) for a_, r_ in zip(ang, rad)], [0.1 * r + 0.24 * r_ * (1 + 0.10 * math.sin(a_ * 13)) for a_, r_ in zip(ang, rad)])
        elif kind == 'bone':
            tube('shaft', [(-r, 0, 0), (0, 0, r * 0.06), (r, 0, 0)], r * 0.2, mat, e)
            for sx in (-1, 1):
                for sz in (-1, 1):
                    ball('knob', r * 0.3, (sx * r * 1.05, 0, sz * r * 0.2), mat, e, seg=16)
        elif kind == 'spine':
            for k in range(11):
                q = k / 10
                at = np.array([(q - 0.5) * 3.4 * r, 0, math.sin(q * 2.6) * r * 0.5])
                ball('bead', r * (0.17 - 0.07 * q), tuple(at), mat, e, seg=12)
                if 0 < k < 8:
                    L = r * (0.95 - 0.09 * k)
                    tube('rib', [tuple(at), tuple(at + [0.18 * r, -0.35, -L * 0.6]), tuple(at + [-0.05 * r, -0.1, -L])], r * 0.055, mat, e)
            ball('skull', (r * 0.42, r * 0.2, r * 0.3), (-2.05 * r, 0, -0.05 * r), mat, e, seg=20)
            ball('socket', (r * 0.1, r * 0.1, r * 0.1), (-2.1 * r, -r * 0.19, 0.02 * r), dark, e, seg=12)


def gems(spots, col, pocket):
    """Clusters of crystals, each standing out of a broken geode."""
    g = material('gem', col, 0.05, coat=1.0, glow=0.22)
    k_ = material('pocket', pocket, 0.9)
    for x, z, r in spots:
        ball('pocket', (r * 1.5, 1.2, r * 1.05), (x, -1.7, z), k_, None, lambda P: P * (1 + 0.16 * noise(P[:, :1] * 3 + x, P[:, 2:] * 3 + z, 5)), 24)
        for k in range(9):
            a = (k - 4) * 0.27 + rng.normal(0, 0.1)
            long_ = r * rng.uniform(0.7, 1.25) * (1.15 - abs(k - 4) * 0.12)
            o = lathe('gem', [(0, 1.0), (0.23, 0.72), (0.25, -0.2), (0, -0.2)], g, None, (x + (k - 4) * r * 0.17, -2.7 - rng.uniform(0, 0.5), z - r * 0.35), 6, (rng.uniform(0.1, 0.5), a, 0))
            o.scale = (long_ * rng.uniform(0.75, 1.1), long_ * 0.9, long_)
            for p in o.data.polygons:
                p.use_smooth = False


def loam():
    stage(W, H, -H)
    m = material('soil', '#ffffff', 0.95, vertex='col')
    layer = lambda x, z: z + (fbm(x / 60, z / 90, 3, 3) - 0.5) * 26

    def height(x, z):
        clod = 1 - cells(x / 5.2, z / 4.2, 2)[0]
        crumb = 1 - cells(x / 1.7, z / 1.5, 4)[0]
        return 2.3 * fbm(x / 22, z / 16, 1, 5) + 1.25 * clod + 0.5 * crumb + 0.5 * np.sin(layer(x, z) / 3.1)

    def colour(x, z, h):
        d = layer(x, z)
        top, mid, clay, deep = (np.array(c(v)) for v in ('#5b3a26', '#8a5a3a', '#b08050', '#6b4430'))
        t = lambda a, b: step(a, b, d)[..., None]
        col = lerp(deep, clay, t(-128, -112))
        col = lerp(col, mid, t(-88, -76))
        col = lerp(col, clay * 0.92, t(-48, -43))
        col = lerp(col, mid, t(-35, -30))
        col = lerp(col, top, t(-13, -4))
        k = 0.72 + 0.62 * fbm(x / 4, z / 3, 9, 4)
        return col * k[..., None]
    relief('soil', height, colour, m)
    st = material('stone', '#ffffff', 0.8, vertex='col')
    greys = [c('#a99d90'), c('#8d8379'), c('#bfae97'), c('#9a7d66')]

    def beds(n):
        # Most stones lie along two old stream beds; the rest are strays.
        x = rng.uniform(0, W, n)
        bed = rng.choice([-37, -70, -112, -160], n)
        z = np.where(rng.random(n) < 0.68, bed + rng.normal(0, 2.6, n) - (fbm(x / 60, x * 0 + bed / 90, 3, 3) - 0.5) * 26, rng.uniform(-H, -9, n))
        return x, z
    stones(560, beds, lambda n: 0.55 + rng.gamma(1.6, 0.55, n), greys, st, height)
    stones(54, beds, lambda n: rng.uniform(2.6, 5.0, n), greys, st, height)
    root = material('root', '#8a5a35', 0.8)
    for k in range(52):
        x, z = rng.uniform(4, W - 4), 0
        n, dx = rng.integers(5, 9), rng.normal(0, 1.6)
        P = [(x, -1.4, z)]
        for _ in range(n):
            x += dx + rng.normal(0, 1.7)
            z -= rng.uniform(1.4, 3.4)
            P.append((x, -float(height(np.array([x]), np.array([z]))[0]) + rng.uniform(-0.35, 0.5), z))
        tube('root', P, rng.uniform(0.28, 0.75), root, taper=list(np.linspace(1.1, 0.12, len(P))))
    bone = material('bone', '#f4e6c4', 0.6)
    fossils('bone', [(58, -23, 3.0, 0.5), (222, -57, 3.4, -0.4), (141, -101, 3.2, 0.2), (388, -88, 3.4, -0.3), (330, -150, 3.4, 0.4), (90, -168, 3.2, -0.5)], bone)
    fossils('ammonite', [(176, -28, 3.4, 0.4), (30, -84, 4.0, 2.0), (287, -100, 3.6, 1.0), (424, -34, 3.6, 0.2), (200, -140, 4.4, 1.4), (446, -160, 4.0, 2.4)], bone)
    gems([(104, -34, 3.0), (322, -28, 2.6), (75, -128, 3.2), (252, -166, 3.2), (404, -122, 3.0)], '#1fc983', '#4a3226')


def sandstone():
    stage(W, H, -H)
    m = material('rock', '#ffffff', 0.9, vertex='col')
    edges = np.concatenate([[0], np.cumsum(rng.uniform(3.2, 11, 50))])
    soft = rng.random(51)

    def bed(x, z):
        d = -z + (fbm(x / 85, z / 200, 5, 3) - 0.5) * 22 + 6
        i = np.clip(np.searchsorted(edges, d.ravel()).reshape(d.shape) - 1, 0, 49)
        f = (d - edges[i]) / (edges[i + 1] - edges[i])
        return i, np.clip(f, 0, 1), d

    def height(x, z):
        i, f, d = bed(x, z)
        hard = soft[i]
        lip = np.sin(np.clip(f, 0, 1) * math.pi) ** 0.35
        joint = cells(x / 21 + i * 3.7, z / 40 + i * 1.3, 6)
        crack = step(0.0, 0.045, joint[1] - joint[0])
        lam = 0.22 * np.sin((d + 0.35 * x * (hard > 0.6)) * 3.6 + 3 * fbm(x / 12, z / 9, 8, 2))
        return (1.4 + 2.9 * hard) * lip * (0.55 + 0.45 * crack) + lam + 1.3 * fbm(x / 9, z / 5, 2, 5)

    def colour(x, z, h):
        i, f, d = bed(x, z)
        pal = np.array([c(v) for v in ('#e58a4b', '#f2b06c', '#cf6a3a', '#f7cf94', '#dd7a44', '#b9532f')])
        col = pal[(hash2(i.astype(float), i * 0.0, 7) * 5.99).astype(int)]
        k = 0.8 + 0.42 * fbm(x / 14, z / 2.2, 9, 4)
        varnish = step(0.62, 0.8, fbm(x / 7, z / 45, 12, 3))[..., None]
        return lerp(col * k[..., None], np.array(c('#8a3f2a')), varnish * 0.4)
    relief('rock', height, colour, m)
    st = material('stone', '#ffffff', 0.85, vertex='col')
    any_ = lambda n: (rng.uniform(0, W, n), rng.uniform(-H, -5, n))
    stones(210, any_, lambda n: 0.4 + rng.gamma(1.4, 0.45, n), [c('#f8dcae'), c('#a5532f'), c('#d99a63')], st, height)
    bone = material('bone', '#fdf0d2', 0.6)
    dark = material('dark', '#5a2a1c', 0.9)
    fossils('ammonite', [(72, -21, 4.4, 0.4), (232, -58, 5.4, 2.0), (146, -88, 4.2, 1.0), (300, -27, 3.0, 0.1), (28, -52, 3.4, 1.3), (402, -44, 5.0, 0.8), (352, -112, 4.4, 2.2), (96, -146, 5.2, 1.6), (450, -154, 4.4, 0.3)], bone)
    fossils('spine', [(178, -24, 6.2, 0.12), (62, -88, 7.5, -0.15), (344, -66, 6.6, 0.2), (238, -140, 8.0, -0.1)], bone, dark)
    gems([(118, -44, 2.6), (268, -92, 3.0), (440, -96, 2.8), (180, -166, 3.0)], '#ffab12', '#7c3a22')


def ice():
    stage(W, H, -H, warm=(1.0, 0.97, 0.94), key=2.7, sky=1.0)
    m = material('ice', '#ffffff', 0.22, vertex='col', coat=0.8)

    def panes(x, z):
        qx, qz = x + 9 * fbm(x / 26, z / 26, 1, 3), z + 9 * fbm(x / 26, z / 26, 2, 3)
        return cells(qx / 34, qz / 21, 3), qx, qz

    def seam(x, z, s_, k):  # a hairline crack that wanders right across the face
        q = fbm(x / s_ + k * 7, z / s_ * 1.5 + k, 60 + k, 4) - 0.5
        return 1 - step(0.0, 0.012, np.abs(q))

    def height(x, z):
        (a, b, who), qx, qz = panes(x, z)
        return 3.4 * who + 1.5 * step(0, 0.3, b - a) + 0.9 * fbm(x / 13, z / 9, 4, 4) - 0.25 * seam(x, z, 40, 1)

    def colour(x, z, h):
        (a, b, who), qx, qz = panes(x, z)
        deep = step(-150, 0, z)[..., None]
        base = lerp(np.array(c('#2a86cc')), np.array(c('#5fbdec')), deep)
        cloud = fbm(x / 30, z / 17, 14, 5)
        col = lerp(base * 0.92, np.array(c('#b4ebfd')), np.clip(0.42 * who + 1.1 * (cloud - 0.36), 0, 1)[..., None])
        frost = 0.85 * (1 - step(0.0, 0.05, b - a)) + 0.3 * (1 - step(0.02, 0.2, b - a))
        frost = np.maximum(frost, 0.5 * seam(x, z, 70, 1) * step(0.45, 0.6, fbm(x / 50, z / 50, 33, 2)))
        return lerp(col, np.array(c('#f4fdff')), np.clip(frost, 0, 1)[..., None])
    relief('ice', height, colour, m, res=4)
    bub = material('bubble', '#f4fdff', 0.1, coat=1.0)
    for k in range(54):
        x, z = rng.uniform(4, W - 4), rng.uniform(-H + 14, -14)
        for q in range(rng.integers(4, 10)):
            ball('b', rng.uniform(0.18, 0.55), (x + rng.normal(0, 1.0), -float(height(np.array([x]), np.array([z + q * 1.3]))[0]) - 0.1, z + q * 1.35), bub, seg=10)
    # Things the ice has kept: two fish and a mammoth's tusks.
    for x, z, r, col in ((86, -26, 2.7, '#ff8a4a'), (246, -44, 3.1, '#ffc93c'), (170, -96, 2.8, '#ff8a4a'), (380, -34, 3.0, '#ff8a4a'), (330, -110, 3.2, '#ffc93c'), (110, -150, 3.0, '#ff8a4a'), (430, -140, 3.0, '#ffc93c')):
        f = material('fish', col, 0.4, coat=0.6)
        e = bpy.data.objects.new('fish', None)
        bpy.context.scene.collection.objects.link(e)
        e.location, e.rotation_euler = (x, -7.4, z), (0, rng.uniform(-0.3, 0.3), 0)
        ball('body', (r, r * 0.35, r * 0.56), (0, 0, 0), f, e)
        mesh('tail', [(r * 0.8, 0, 0), (r * 1.6, 0, r * 0.62), (r * 1.4, 0, 0), (r * 1.6, 0, -r * 0.62)], [(0, 1, 2, 3)], [f], parent=e)
        ball('eye', r * 0.13, (-r * 0.6, -r * 0.3, r * 0.1), material('eye', '#1b2b3d', 0.2), e, seg=10)
    gems([(140, -36, 2.8), (292, -78, 3.2), (40, -72, 2.8), (216, -140, 3.0), (456, -58, 3.0)], '#9b6bff', '#5aa9dc')


def castle():
    stage(W, H, -H, warm=(1.0, 0.86, 0.74), key=3.0, sky=0.85)
    m = material('mortar', '#ffffff', 0.95, vertex='col')
    relief('mortar', lambda x, z: 0.7 * fbm(x / 2, z / 2, 2, 4), lambda x, z, h: np.array(c('#6d5560')) * (0.7 + 0.6 * fbm(x / 3, z / 3, 4, 4))[..., None], m, res=2)
    st = material('block', '#ffffff', 0.85, vertex='col')
    pal = [c(v) for v in ('#cfa79a', '#b98f8c', '#dfbba4', '#a98488', '#c69c8c', '#b39a9c')]
    V, F, C, at, z, row = [], [], [], 0, 0.0, 0
    n = 13
    while z > -H - 2:
        hgt = rng.choice([4.6, 5.6, 6.6])
        x = -rng.uniform(0, 9)
        while x < W:
            w = rng.uniform(7, 14) if rng.random() > 0.15 else rng.uniform(4.5, 6.5)
            u, v = np.meshgrid(np.linspace(0, 1, n * 2), np.linspace(0, 1, n))
            gap = 0.32
            px, pz = x + gap + u * (w - gap * 2), z - hgt + gap + v * (hgt - gap * 2)
            # Worn towards its corners, chipped here and there, never quite flat.
            ex, ez = np.minimum(u, 1 - u) * w, np.minimum(v, 1 - v) * hgt
            edge = np.minimum(ex, ez) + 0.35 * (noise(px / 1.6, pz / 1.6, 3) - 0.5)
            corner = np.hypot(np.maximum(1.4 - ex, 0), np.maximum(1.4 - ez, 0))
            dep = 1.0 + 0.55 * hash2(np.array([x]), np.array([z]), 5)[0]
            hh = dep * step(-0.1, 0.75, edge) * (1 - 0.5 * step(0.9, 2.0, corner)) + 0.55 * fbm(px / 3.2, pz / 2.6, 7, 4)
            if rng.random() < 0.14:
                cx = rng.uniform(0.3, 0.7)
                hh -= 0.8 * (1 - step(0.0, 0.05, np.abs(u - cx - 0.12 * np.sin(v * 5 + x) - 0.05 * noise(pz * 2, px * 0, 8))))
            V.append(np.stack([px, -hh - 0.3, pz], -1).reshape(-1, 3))
            F.append(grid(n * 2, n) + at)
            at += n * n * 2
            tone = np.array(pal[rng.integers(len(pal))]) * rng.uniform(0.82, 1.1)
            C.append((tone * (0.78 + 0.45 * fbm(px / 2.4, pz / 2.0, 11, 4))[..., None]).reshape(-1, 3))
            x += w
        z -= hgt
        row += 1
    mesh('blocks', np.vstack(V), np.vstack(F), [st], colour=np.vstack(C), smooth=True)
    leaf = material('ivy', '#ffffff', 0.5, vertex='col', through=0.25)
    P = []
    for k in range(40):
        x, z = rng.uniform(0, W), -rng.uniform(0, 150)
        for _ in range(rng.integers(30, 90)):
            x += rng.normal(0, 0.9)
            z -= abs(rng.normal(0.1, 0.5))
            P.append((x + rng.normal(0, 1.3), -2.0 - rng.random() * 0.8, z + rng.normal(0, 1.0)))
    leaves('ivy', np.array(P), 1.0, [c('#6d8f3c'), c('#4d7434'), c('#92a848')], leaf)
    crest = material('crest', '#e9b04a', 0.3, metal=0.7)
    for x, z, col in ((66, -36, '#2f8f93'), (214, -30, '#b8323e'), (150, -84, '#2f8f93'), (296, -62, '#b8323e'), (392, -40, '#2f8f93'), (452, -96, '#b8323e'), (80, -130, '#b8323e'), (260, -150, '#2f8f93')):
        sh = [(-3.0, 3.2), (3.0, 3.2), (3.0, 0), (1.9, -2.4), (0, -3.8), (-1.9, -2.4), (-3.0, 0)]
        for k, (s_, mt) in enumerate(((1.0, crest), (0.8, material('field', col, 0.4)))):
            o = mesh('shield', [(x + a * s_, -2.6 - k * 0.6, z + b * s_) for a, b in sh], [(0, 1, 2, 3, 4, 5, 6)[::-1]], [mt])
            o.modifiers.new('t', 'SOLIDIFY').thickness = 0.6
        box('bar', (0.7, 0.4, 5.0), (x, -3.6, z), crest)
        box('bar', (4.6, 0.4, 0.7), (x, -3.6, z + 0.6), crest)


def leaves(name, P, size, tints, mat, up=0.0):
    """Small folded leaves at `P`, facing the player at all angles."""
    n = len(P)
    a = rng.uniform(0, 2 * math.pi, n)
    along = np.stack([np.cos(a), rng.normal(-0.25, 0.3, n), np.sin(a) + up], 1)
    along /= np.linalg.norm(along, axis=1, keepdims=True)
    side = np.cross(along, np.array([0, -1.0, 0]) + rng.normal(0, 0.4, (n, 3)))
    side /= np.linalg.norm(side, axis=1, keepdims=True)
    r = size * rng.uniform(0.6, 1.25, (n, 1))
    V = np.stack([P, P + along * r * 0.5 + side * r * 0.42, P + along * r, P + along * r * 0.5 - side * r * 0.42], 1).reshape(-1, 3)
    t = np.array(tints)[rng.integers(len(tints), size=n)] * rng.uniform(0.75, 1.25, (n, 1))
    return mesh(name, V, np.arange(n * 4).reshape(-1, 4), [mat], colour=np.repeat(t, 4, 0).clip(0, 1))


# --- Surfaces --------------------------------------------------------------

def blades(n, tall, wide, tints, mat, y=(-4, 5), base=0.0, lean=0.5, hang=False, x=None, tip=1.35, z0=None):
    """Grass: curved ribbons rooted on the ground, or spilling over its edge."""
    x = rng.uniform(-1, W + 1, n) if x is None else x
    yy = rng.uniform(*y, n)
    h = tall(x, n)
    a = rng.normal(0, lean, n)
    out = rng.uniform(0.2, 1.0, n)
    rows, k = [], 5
    for i in range(k):
        t = i / (k - 1)
        if hang:
            p = np.stack([x + a * t * h * 0.5, yy - out * np.sin(min(1, t * 1.6) * 1.57) * 1.1, base + 0.75 * np.sin(t * 2.6) - h * t ** 1.7], 1)
        else:
            p = np.stack([x + a * h * t ** 1.8, yy - 0.3 * h * t * t * out, (base if z0 is None else z0) + h * (t - 0.22 * abs(a) * t * t)], 1)
        w = wide * (1 - t) ** 0.7 * (0.8 + 0.4 * out)
        rows += [p - np.stack([w, 0 * w, 0 * w], 1), p + np.stack([w, 0 * w, 0 * w], 1)]
    V = np.stack(rows, 1).reshape(-1, 3)
    m = 2 * k
    F = np.concatenate([np.arange(n)[:, None] * m + np.array([[2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2]]) for i in range(k - 1)])
    t = np.array(tints)[rng.integers(len(tints), size=n)] * rng.uniform(0.78, 1.2, (n, 1))
    tone = np.repeat(np.linspace(0.45, tip, k), 2)
    return mesh('blades', V, F, [mat], colour=(t[:, None] * tone[None, :, None]).reshape(-1, 3).clip(0, 1))


def slab(mat, colour, bump, lip, back=7, front=-1.2, res=4, drop=8.0):
    """The rounded shoulder the surface sits on: flat on top, turning down over the face by `lip(x)`."""
    nx = W * res + 1
    x = np.linspace(0, W, nx)
    t = np.linspace(0, 1, 40)
    L = lip(x)
    rows = []
    for q in t:
        if q < 0.45:  # the top, from the back to the brow
            y, z = np.full(nx, back + (front + 1.2 - back) * q / 0.45), np.zeros(nx)
        elif q < 0.7:
            a = (q - 0.45) / 0.25 * math.pi / 2
            y, z = np.full(nx, front + 1.2 - 1.2 * math.sin(a)), np.full(nx, -1.2 + 1.2 * math.cos(a))
        else:
            u = (q - 0.7) / 0.3
            y, z = front + 1.4 * u ** 2.2 * np.ones(nx), -1.2 - (L - 1.2) * u
        b = bump(x, y, z)
        rows.append(np.stack([x, y - b * (0.3 if q < 0.45 else 1), z + b * (0.9 if q < 0.6 else 0.15)], 1))
    V = np.array(rows)
    C = colour(V[..., 0], V[..., 1], V[..., 2])
    return mesh('slab', V.reshape(-1, 3), grid(nx, len(t))[:, ::-1], [mat], colour=C.reshape(-1, 3).clip(0, 1), smooth=True)


def crust():
    warm = [(1.0, 0.95, 0.86), (1.0, 0.95, 0.86), (1.0, 0.97, 0.94), (1.0, 0.86, 0.74)][ACT]
    stage(W, UP + DOWN, -DOWN, tilt=math.radians(9), warm=warm, key=3.4)
    if ACT == 0:
        turf = material('turf', '#ffffff', 0.9, vertex='col')
        slab(turf, lambda x, y, z: lerp(np.array(c('#5d3a20')), np.array(c('#3f7a22')), step(-3.4, -1.2, z)[..., None]) * (0.8 + 0.4 * noise(x, y + z, 3))[..., None],
             lambda x, y, z: 0.7 * (fbm(x / 5, y / 3 + z / 3, 1, 3) - 0.5), lambda x: 2.6 + 2.6 * noise(x / 6, x * 0, 5))
        g = material('grass', '#ffffff', 0.5, vertex='col', through=0.4)
        greens = [c('#6fbf2c'), c('#8bd23a'), c('#4f9e26'), c('#a5dd4a')]
        clump = lambda x: 0.45 + 1.1 * fbm(x / 9, x * 0, 21, 3) ** 1.5
        blades(13500, lambda x, n: (0.9 + 2.4 * rng.random(n) ** 1.6) * clump(x), 0.13, greens, g, (-1.6, 5.5))
        blades(7800, lambda x, n: 0.9 + 3.6 * rng.random(n) ** 1.4 * (0.5 + noise(x / 4, x * 0, 8)), 0.14, greens, g, (-1.5, -0.8), hang=True)
        x = rng.uniform(0, W, 195)
        x = x[noise(x / 14, x * 0, 31) > 0.5]
        blades(len(x), lambda x, n: rng.uniform(3.2, 5.6, n), 0.10, [c('#a5dd4a'), c('#c9e277')], g, (0, 4), x=x)
        # Clover and daisies, far too small to pick out but there.
        dot = material('petal', '#fffdf4', 0.6)
        eye = material('eye', '#ffc21a', 0.5)
        for k in range(105):
            x, z = rng.uniform(0, W), rng.uniform(1.0, 2.0)
            if noise(np.array([x / 20]), np.array([0.0]), 41)[0] < 0.52:
                continue
            y = rng.uniform(-1.4, 1.5)
            ball('d', (0.5, 0.5, 0.2), (x, y, z), dot, seg=10)
            ball('d', (0.2, 0.2, 0.16), (x, y - 0.1, z + 0.12), eye, seg=8)
    elif ACT == 1:
        sand = material('sand', '#ffffff', 0.95, vertex='col')
        drift = lambda x: 2.6 + 4.2 * fbm(x / 13, x * 0, 5, 3) ** 1.4 + 1.6 * step(0.6, 0.8, noise(x / 5, x * 0, 9))
        slab(sand, lambda x, y, z: lerp(np.array(c('#d98f4a')), np.array(c('#fbdc9a')), step(-5.0, -0.4, z)[..., None]) * (0.86 + 0.25 * fbm(x, y * 2 + z * 2, 3, 3))[..., None],
             lambda x, y, z: 0.55 * np.sin(x * 1.15 + 3 * fbm(x / 9, y / 4, 6, 2) + y * 0.8) * step(-1.4, 0.2, z) * 0.45 + 1.0 * (fbm(x / 11, y / 5, 1, 3) - 0.5), drift)
        st = material('peb', '#ffffff', 0.8, vertex='col')
        V, F, C, at = [], [], [], 0
        for k in range(180):
            P, Q = rock(k % 7)
            r = 0.3 + rng.gamma(1.3, 0.25)
            V.append(P * [r, r, r * 0.7] + [rng.uniform(0, W), rng.uniform(-1.8, 3), 0.25 * r])
            F.append(Q + at)
            at += len(P)
            C.append(np.tile(np.array(c(rng.choice(['#c9713f', '#f2cf9b', '#a8583a']))), (len(P), 1)))
        mesh('peb', np.vstack(V), np.vstack(F), [st], colour=np.vstack(C), smooth=True)
        g = material('dry', '#ffffff', 0.6, vertex='col', through=0.3)
        x = np.concatenate([rng.normal(k, 1.0, rng.integers(10, 26)) for k in rng.uniform(4, W - 4, 39)])
        blades(len(x), lambda x, n: rng.uniform(1.2, 4.2, n), 0.10, [c('#d6b04e'), c('#a7a04a'), c('#e6cc74')], g, (-0.5, 2.5), x=x, lean=0.6)
    elif ACT == 2:
        snow = material('snow', '#ffffff', 0.75, vertex='col', sheen=0.3)
        lob = lambda x: 2.4 + 5.0 * noise(x / 5.5, x * 0, 5) ** 2 + 1.6 * noise(x / 1.9, x * 0, 6)
        slab(snow, lambda x, y, z: lerp(np.array(c('#b5d8f4')), np.array(c('#fbfdff')), step(-6.0, -0.8, z)[..., None]),
             lambda x, y, z: 1.35 * (fbm(x / 9, y / 6, 1, 3) - 0.38) + 0.5 * step(-2, -5, z), lob, front=-1.9)
        ic = material('icicle', '#c9efff', 0.08, coat=1.0, through=0.4)
        for k in range(105):
            x = rng.uniform(0, W)
            l = rng.uniform(1.0, 3.6)
            lathe('i', [(0, 0), (0.42, 0), (0.3, -l * 0.45), (0.08, -l * 0.9), (0, -l)], ic, None, (x, -1.6, -float(lob(np.array([x]))[0]) + 0.5), 8)
    else:
        st = material('cope', '#ffffff', 0.85, vertex='col')
        V, F, C, at, x = [], [], [], 0, -3.0
        pal = [c('#eccbb0'), c('#dcb4a4'), c('#f3d8b8'), c('#cfa69c')]
        while x < W:
            w = rng.uniform(9, 14)
            u, v = np.meshgrid(np.linspace(0, 1, 34), np.linspace(0, 1, 30))
            # A profile that runs over the top, round the nose and back under.
            y = np.where(v < 0.5, 6 - v * 2 * 8.4, np.where(v < 0.85, -2.4, -2.4 + (v - 0.85) / 0.15 * 1.6))
            z = np.where(v < 0.5, 0.0, np.where(v < 0.85, -(v - 0.5) / 0.35 * 3.7, -3.7))
            near = np.minimum(np.minimum(u, 1 - u) * w, 1.0)
            soft_ = 1 - step(0, 0.55, near + 0.25 * (noise(u * w, v * 9, int(x) + 50) - 0.5))
            px = x + 0.16 + u * (w - 0.32)
            brow = np.exp(-((v - 0.5) / 0.05) ** 2)
            b = 0.32 * (fbm(px / 2, v * 9, 4, 4) - 0.5) - 0.6 * soft_ - 0.45 * brow
            V.append(np.stack([px, y - b * (v >= 0.45), z + b * (v < 0.62)], -1).reshape(-1, 3))
            F.append(grid(34, 30)[:, ::-1] + at)
            at += 34 * 30
            tone = np.array(pal[rng.integers(4)]) * rng.uniform(0.85, 1.08)
            C.append((tone * (0.82 + 0.36 * fbm(px / 2, v * 8, 9, 4))[..., None]).reshape(-1, 3))
            x += w
        mesh('cope', np.vstack(V), np.vstack(F), [st], colour=np.vstack(C), smooth=True)
        box('under', (W + 4, 3, 4.6), (W / 2, 1.2, -2.3), material('gap', '#8a6a70', 0.95))
        leaf = material('moss', '#ffffff', 0.7, vertex='col', through=0.3)
        greens = [c('#7f9c3e'), c('#5f8234'), c('#a7b653')]
        x = rng.uniform(0, W, 7800)
        x = x[noise(x / 11, x * 0, 13) > 0.56]
        blades(len(x), lambda x, n: 0.4 + 0.9 * rng.random(n), 0.16, greens, leaf, (-2.3, 4), x=x)
        x = rng.uniform(0, W, 3900)
        x = x[noise(x / 11, x * 0, 13) > 0.6]
        P = np.stack([x, np.full(len(x), -2.6), 0.2 - np.abs(rng.normal(0, 2.4, len(x)))], 1)
        leaves('ivy', P, 1.0, greens, leaf, up=-0.4)


def under():
    warm = [(1.0, 0.95, 0.86), (1.0, 0.95, 0.86), (1.0, 0.97, 0.94), (1.0, 0.86, 0.74)][ACT]
    stage(W, HANG, -HANG, warm=warm, key=3.0)
    if ACT == 0:
        root = material('root', '#a06d40', 0.8)
        for k in range(225):
            x, z = rng.uniform(0, W), 0.5
            if noise(np.array([x / 13]), np.array([0.0]), 3)[0] < 0.42:
                continue
            P, dx = [(x, 0, z)], rng.normal(0, 0.5)
            for _ in range(rng.integers(3, 7)):
                x += dx + rng.normal(0, 0.55)
                z -= rng.uniform(0.6, 1.9)
                P.append((x, rng.normal(0, 0.4), z))
            tube('r', P, rng.uniform(0.14, 0.42), root, taper=list(np.linspace(1.1, 0.15, len(P))))
        clod = material('clod', '#ffffff', 0.95, vertex='col')
        for k in range(225):
            P, Q = rock(k % 9)
            r = rng.uniform(0.5, 1.4)
            o = mesh('c', P * r, Q, [clod], colour=np.tile(np.array(c('#7d4b2a')) * rng.uniform(0.7, 1.2), (len(P), 1)), smooth=True)
            o.location = (rng.uniform(0, W), 0.5, 0.35 * r)
    elif ACT == 1:
        rockm = material('drip', '#ffffff', 0.9, vertex='col')
        for k in range(345):
            P, Q = rock(k % 9)
            r = rng.uniform(0.7, 2.3)
            o = mesh('c', P * [r * 1.2, r, r * 0.7], Q, [rockm], colour=np.tile(np.array(c(rng.choice(['#c9693b', '#b4542f', '#dd8a50']))) * rng.uniform(0.8, 1.1), (len(P), 1)), smooth=True)
            o.location = (rng.uniform(0, W), 0.3, rng.uniform(-0.2, 0.7) * r)
    elif ACT == 2:
        ic = material('icicle', '#a8e2fb', 0.08, coat=1.0, through=0.45)
        x = 0.0
        while x < W:
            x += rng.gamma(1.6, 1.0) + 0.5
            l = rng.uniform(1.2, 9.5) * (0.35 + 0.65 * noise(np.array([x / 9]), np.array([0.0]), 5)[0])
            r = 0.35 + l * 0.085
            lathe('i', [(0, 0.6), (r * 1.25, 0.6), (r, -l * 0.12), (r * 0.66, -l * 0.45), (r * 0.3, -l * 0.8), (0, -l)], ic, None, (x, rng.uniform(-0.5, 0.5), 0), 10)
    else:
        leaf = material('ivy', '#ffffff', 0.5, vertex='col', through=0.35)
        P = []
        vine = material('vine', '#5d5a35', 0.8)
        for k in range(158):
            x0 = rng.uniform(0, W)
            if noise(np.array([x0 / 15]), np.array([0.0]), 3)[0] < 0.5:
                continue
            l = rng.uniform(1.5, 9.5)
            pts = [(x0 + 0.5 * math.sin(q * 1.4 + k), 0, 0.5 - q * l / 5) for q in range(6)]
            tube('v', pts, 0.1, vine)
            for q in np.arange(0, l, 0.42):
                P.append((x0 + 0.5 * math.sin(q * 7 / l + k) + rng.normal(0, 0.35), rng.normal(0, 0.3), 0.3 - q))
        leaves('ivy', np.array(P), 1.05, [c('#7f9c3e'), c('#567c33'), c('#a7b653')], leaf, up=-0.5)


os.makedirs(OUT, exist_ok=True)
for w in WHAT:
    if w == 'body':
        [loam, sandstone, ice, castle][ACT]()
    else:
        dict(crust=crust, under=under)[w]()
    shoot(os.path.join(OUT, f'{w}{ACT}.png'))
