"""Renders the leafy ends of branches that the trees are made of, seen from above.

Not in CI. Needs `pip install bpy scipy pillow` and the CC0 leaf scans from
ambientcg.com (LeafSet004, 010, 013, 016, 019, 022 and 024, 1K JPG) unpacked in one folder:

    python3 scripts/grandprix/sprays.py <leaf scans> <out dir> [tile ...]

Each tile is one spray a metre or two long, its stem at the bottom middle: colour
under an open sky, and normals. `grow.py` hangs them on branches, `pack.py`
sheets them five to a row in the order of SPRAYS.
"""
import math, os, sys
import bpy
import numpy as np
from PIL import Image
from scipy import ndimage

LEAVES, OUT, *ONLY = sys.argv[1:]
SPRAYS = ['maple', 'maple2', 'oak', 'oak2', 'beech', 'beech2', 'birch', 'poplar', 'willow', 'holm', 'olive', 'gum', 'thorn', 'canopy', 'bloom', 'cedar', 'fir', 'pine', 'umbrella', 'palm']
SIZE = 512

def norm(v): return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)

class Build:
    """Quads with a texture box and a tint, gathered by material."""
    def __init__(self): self.q, self.uv, self.c, self.m, self.mats = [], [], [], [], []
    def mat(self, name, image=None, through=0.4):
        self.mats.append((name, image, through)); return len(self.mats) - 1
    def quads(self, v, uv, col, m):
        self.q.append(v); self.uv.append(uv); self.c.append(col); self.m.append(np.full(len(v), m))

def boxes(name, turn=0):
    """Every leaf on a scan as a box in its texture, biggest first."""
    a = np.asarray(Image.open(f'{LEAVES}/{name}_Opacity.jpg').convert('L')) > 100
    lab, n = ndimage.label(ndimage.binary_dilation(a, iterations=2))
    out = []
    for sl in ndimage.find_objects(lab):
        h, w = sl[0].stop - sl[0].start, sl[1].stop - sl[1].start
        if h * w > a.size * 0.006: out.append((sl[1].start / a.shape[1], 1 - sl[0].stop / a.shape[0], sl[1].stop / a.shape[1], 1 - sl[0].start / a.shape[0], w / h))
    return out

def stick(b, pts, r0, r1, col, m):
    """A stem: a flat cross of ribbons is enough from above."""
    pts = np.asarray(pts, float); n = len(pts)
    r = np.linspace(r0, r1, n)[:, None]
    d = norm(np.gradient(pts, axis=0)); s = norm(np.cross(d, [0, 0, 1.0]) + 1e-6); u = np.cross(s, d)
    for x, y in ((s, u * 0.6), (u, s * 0.0), (s * 0.7 + u * 0.7, s * 0), (s * 0.7 - u * 0.7, s * 0)):
        q = np.stack([pts[:-1] - x[:-1] * r[:-1], pts[1:] - x[1:] * r[1:], pts[1:] + x[1:] * r[1:], pts[:-1] + x[:-1] * r[:-1]], 1)
        b.quads(q, np.zeros((len(q), 4, 2)), np.tile(col, (len(q), 1)), m)

def leaves(b, rng, seat, along, up, long, bx, m, tint, fold=0.35, droop=0.3, wide=1.0):
    """One scanned leaf at each seat: folded along its rib and curling over at the tip."""
    n = len(seat); along = norm(along); side = norm(np.cross(along, up)); up = np.cross(side, along)
    box = np.array(bx)[rng.integers(len(bx), size=n)]
    L = (long * np.ones(n))[:, None]; W = L * box[:, 4:5] * 0.5 * wide
    rows = []
    for t, dz in ((0, 0), (0.5, 0.06), (1, -droop * 0.5)):
        mid = seat + along * L * t + up * L * dz
        rows.append((mid - side * W + up * W * fold, mid, mid + side * W + up * W * fold))
    u0, v0, u1, v1 = box[:, 0], box[:, 1], box[:, 2], box[:, 3]
    for k in range(2):
        for h in range(2):
            q = np.stack([rows[k][h], rows[k][h + 1], rows[k + 1][h + 1], rows[k + 1][h]], 1)
            ua, ub = u0 + (u1 - u0) * h / 2, u0 + (u1 - u0) * (h + 1) / 2
            va, vb = v0 + (v1 - v0) * k / 2, v0 + (v1 - v0) * (k + 1) / 2
            b.quads(q, np.stack([np.stack([ua, va], 1), np.stack([ub, va], 1), np.stack([ub, vb], 1), np.stack([ua, vb], 1)], 1), tint, m)

def blades(b, rng, seat, along, long, wide, m, tint):
    """Needles, leaflets and petals: a plain diamond each."""
    along = norm(along); side = norm(np.cross(along, norm(rng.normal(size=along.shape) * 0.5 + [0, 0, 1.0])))
    a = along * np.reshape(long, (-1, 1)); s = side * np.reshape(wide, (-1, 1)) * 0.5
    q = np.stack([seat, seat + a * 0.45 + s, seat + a, seat + a * 0.45 - s], 1)
    b.quads(q, np.zeros((len(q), 4, 2)), tint, m)

def shades(rng, col, n, much=0.16):
    return np.array(col) * (1 + rng.normal(0, much, (n, 1))).clip(0.5, 1.6) * (1 + rng.normal(0, 0.05, (n, 3)))

def frame(rng, twigs, spread, reach, top=0.86, bend=0.1, lift=0.25, start=0.14):
    """A main stem with side twigs left and right of it; every twig is a list of points."""
    t = np.linspace(0, 1, 14)
    bx = bend * rng.uniform(-1, 1); wob = rng.normal(0, 0.012, 14).cumsum()
    main = np.stack([bx * t ** 2 + wob * t, t * top, 0.05 * np.sin(t * 3)], 1)
    out = [main]
    for k in range(twigs):
        f = start + (1 - start) * (k + 0.5 * rng.random()) / twigs
        at = np.array([np.interp(f, t, main[:, c]) for c in range(3)])
        s = 1 if k % 2 else -1
        ang = math.radians(spread * rng.uniform(0.75, 1.2)) * (1 - 0.35 * f)
        long = reach * (1 - 0.62 * f ** 1.6) * rng.uniform(0.72, 1.12) * min(1, 0.6 + f * 2)
        u = np.linspace(0, 1, 9)[:, None]
        d = np.array([s * math.sin(ang), math.cos(ang), rng.normal(0, lift)])
        curl = np.array([-s * 0.10, 0.16, -0.10]) * rng.uniform(0.3, 1.3)
        out.append(at + d * long * u + curl * long * u ** 2)
    return out

def seats(rng, twig, gap, first=0.12):
    L = np.linalg.norm(np.diff(twig, axis=0), axis=1).sum(); n = max(2, int(L * (1 - first) / gap)); f = np.linspace(first, 1, n)
    at = np.linspace(0, 1, len(twig)); p = np.stack([np.interp(f, at, twig[:, c]) for c in range(3)], 1)
    d = norm(np.stack([np.interp(f, at, np.gradient(twig[:, c])) for c in range(3)], 1))
    return p, d, f

def broad(b, rng, scan, col, bark, leaf, gap, twigs=8, spread=58, reach=0.5, angle=60, hang=0.35, pair=False, wide=1.0, lift=0.25, bend=0.1, fold=0.35, stems=0.006, airy=2.1):
    bx = boxes(scan); m = b.mat('leaf', scan); w = b.mat('wood', None, 0)
    for k, tw in enumerate(frame(rng, twigs, spread, reach, bend=bend, lift=lift)):
        stick(b, tw, stems * (1.7 if k == 0 else 1), stems * 0.4, bark, w)
        # Open enough that light comes between the leaves: a full sprig is one great leaf from a few metres off.
        p, d, f = seats(rng, tw, gap * airy, 0.3 if k == 0 else 0.1)
        for s in ((-1, 1) if pair else (0,)):
            n = len(p); side = np.where(np.arange(n) % 2, 1.0, -1.0) if s == 0 else np.full(n, float(s))
            a = np.radians(angle * rng.uniform(0.6, 1.3, n)) * (1 - 0.8 * (f > 0.97))
            lat = norm(np.cross(d, [0, 0, 1.0])) * side[:, None]
            al = d * np.cos(a)[:, None] + lat * np.sin(a)[:, None] + rng.normal(0, 0.18, (n, 3)) + [0, 0, -hang]
            up = norm(np.array([0, 0, 1.0]) + rng.normal(0, 0.42, (n, 3)))
            leaves(b, rng, p, al, up, leaf * 1.12 * rng.uniform(0.72, 1.2, n) * (1 - 0.25 * f), bx, m, shades(rng, col, n, 0.5), fold=fold, droop=0.5, wide=wide)

def needled(b, rng, col, bark, long, gap, twigs, spread, reach, ang, tuft=0.0, wide=0.010, around=5, tips=None):
    m, w = b.mat('needle', None, 0.15), b.mat('wood', None, 0)
    for k, tw in enumerate(frame(rng, twigs, spread, reach, top=0.88, lift=0.12, bend=0.05, start=0.06)):
        stick(b, tw, 0.010 if k == 0 else 0.006, 0.003, bark, w)
        p, d, f = seats(rng, tw, gap, tuft)
        for q in range(around):
            n = len(p); a = np.radians(ang * rng.uniform(0.7, 1.25, n)); th = rng.uniform(0, 2 * math.pi, n)
            x = norm(np.cross(d, [0, 0, 1.0])); y = np.cross(x, d)
            r = x * np.cos(th)[:, None] * 1.0 + y * np.sin(th)[:, None] * 0.75
            c = shades(rng, col, n, 0.2)
            if tips is not None: c = np.where((f > 0.72)[:, None], c * 0.4 + np.array(tips) * 0.6, c)
            blades(b, rng, p, d * np.cos(a)[:, None] + r * np.sin(a)[:, None], long * rng.uniform(0.7, 1.15, n), np.full(n, wide), m, c)

def make(kind, b, rng):
    GREEN = {'maple': (0.95, 1.0, 0.8), 'oak': (0.62, 0.74, 0.55), 'beech': (0.92, 1.05, 0.80)}
    brown, grey = (0.10, 0.075, 0.05), (0.16, 0.13, 0.10)
    if kind.startswith('maple'): broad(b, rng, 'LeafSet010', GREEN['maple'], brown, 0.185, 0.066, twigs=12 if kind[-1] == '2' else 11, spread=56, reach=0.5, pair=True, hang=0.5)
    elif kind.startswith('oak'): broad(b, rng, 'LeafSet016', GREEN['oak'], grey, 0.150, 0.034, twigs=13, spread=62, reach=0.48, angle=52, hang=0.15, lift=0.35)
    elif kind.startswith('beech'): broad(b, rng, 'LeafSet024', GREEN['beech'], grey, 0.125, 0.036, twigs=14, spread=52, reach=0.48, angle=52, hang=0.12, lift=0.12)
    elif kind == 'birch': broad(b, rng, 'LeafSet004', (1.6, 1.42, 0.9), brown, 0.095, 0.024, twigs=16, spread=36, reach=0.42, angle=62, hang=0.3, wide=1.0, bend=0.2, stems=0.004, airy=1.4)
    elif kind == 'poplar': broad(b, rng, 'LeafSet004', (1.35, 1.25, 0.85), grey, 0.135, 0.034, twigs=15, spread=40, reach=0.44, angle=64, hang=0.4, airy=1.25)
    elif kind == 'willow':
        # A length of curtain: slender shoots side by side, in leaf from one end to the other, so that one hung below another runs on.
        bx = boxes('LeafSet013'); m = b.mat('leaf', 'LeafSet013'); w = b.mat('wood', None, 0)
        # Across the whole width of it, no two alike nor evenly apart: a fringe in bunches came out as the teeth of a comb.
        at = np.cumsum([0.0] + [0.016 + 0.052 * v for v in rng.random(16) ** 1.4]); at = (at / at[-1] - 0.5) * 0.82
        for k, x in enumerate(at):
            u = np.linspace(0, 1, 16); long = 0.97 - 0.27 * rng.random() ** 1.3  # past where the next length of it begins, or it hangs there in dashes
            sway = rng.normal(0, 0.05)
            tw = np.stack([x + 0.022 * np.sin(u * rng.uniform(3, 7) + k * 2.1) * u + sway * u ** 2, u * long, 0.05 * np.sin(k * 2.4) + 0.02 * np.sin(u * 5 + k)], 1)
            stick(b, tw, 0.0026, 0.0012, (0.24, 0.21, 0.08), w)
            p, d, f = seats(rng, tw, 0.0115, 0.0); n = len(p); side = norm(np.cross(d, [0, 0, 1.0])) * np.where(np.arange(n) % 2, 1.0, -1.0)[:, None]
            a = np.radians(rng.uniform(14, 40, n)) * (1 - 0.7 * (f > 0.97)); al = d * np.cos(a)[:, None] + side * np.sin(a)[:, None] + rng.normal(0, 0.12, (n, 3))
            up = norm(np.array([0, 0, 1.0]) + rng.normal(0, 0.5, (n, 3)))
            leaves(b, rng, p, al, up, 0.052 * rng.uniform(0.72, 1.2, n) * (1 - 0.35 * f ** 3), bx, m, shades(rng, (0.95, 1.0, 0.75), n), droop=0.5, wide=0.8)
    elif kind == 'holm': broad(b, rng, 'LeafSet022', (0.42, 0.50, 0.42), brown, 0.098, 0.020, twigs=16, spread=60, reach=0.46, angle=55, hang=0.05, lift=0.4)
    elif kind == 'olive': broad(b, rng, 'LeafSet022', (0.95, 1.02, 1.15), grey, 0.115, 0.022, twigs=15, spread=48, reach=0.46, angle=42, hang=0.0, wide=0.42, lift=0.35)
    elif kind == 'gum': broad(b, rng, 'LeafSet013', (0.62, 0.82, 0.95), (0.26, 0.15, 0.09), 0.225, 0.034, twigs=13, spread=50, reach=0.46, angle=50, hang=0.9, wide=1.0, bend=0.25, stems=0.005, airy=1.15)
    elif kind == 'canopy': broad(b, rng, 'LeafSet022', (0.72, 0.95, 0.62), grey, 0.155, 0.033, twigs=14, spread=62, reach=0.5, angle=55, hang=0.25, lift=0.3)
    elif kind in ('thorn', 'bloom'):
        m, w = b.mat('leaflet', None, 0.4), b.mat('wood', None, 0)
        for k, tw in enumerate(frame(rng, 11, 56, 0.48, lift=0.25)):
            stick(b, tw, 0.007 if k == 0 else 0.005, 0.002, brown, w)
            p, d, f = seats(rng, tw, 0.052, 0.12)
            for s in (-1, 1):  # feathered leaves: a rib with leaflets down both sides
                lat = norm(np.cross(d, [0, 0, 1.0])) * s
                rib = norm(d * 0.7 + lat + rng.normal(0, 0.25, d.shape)); L = 0.13 * rng.uniform(0.7, 1.2, len(p))
                for q in np.linspace(0.12, 1, 11):
                    for z in (-1, 1):
                        c = shades(rng, (0.105, 0.150, 0.045) if kind == 'thorn' else (0.13, 0.24, 0.055), len(p))
                        blades(b, rng, p + rib * (L * q)[:, None], rib * 0.35 + np.cross(rib, [0, 0, 1.0]) * z + [0, 0, -0.1], 0.030 * (1.15 - q * 0.6), np.full(len(p), 0.011), m, c)
            if kind == 'bloom':
                # The flowers stand in trusses at the ends of the twigs, and the leaves are seen between them.
                p, d, f = seats(rng, tw, 0.022, 0.62)
                for q in range(13):
                    n = len(p); at = p + rng.normal(0, 0.034, (n, 3)) + [0, 0, 0.035]
                    blades(b, rng, at, rng.normal(0, 1, (n, 3)) + [0, 0, -0.3], np.full(n, 0.056), np.full(n, 0.034), m, shades(rng, (0.36, 0.24, 1.0), n, 0.20))
    elif kind == 'cedar':
        bx = [(u0, v0, u1, v1, a) for u0, v0, u1, v1, a in boxes('LeafSet019')]; m = b.mat('leaf', 'LeafSet019', 0.15); w = b.mat('wood', None, 0)
        for k, tw in enumerate(frame(rng, 13, 44, 0.42, lift=0.2)):
            stick(b, tw, 0.008 if k == 0 else 0.005, 0.002, brown, w); p, d, f = seats(rng, tw, 0.075, 0.05); n = len(p)
            side = norm(np.cross(d, [0, 0, 1.0])) * np.where(np.arange(n) % 2, 1.0, -1.0)[:, None]
            al = norm(d + side * 0.6 * (f < 0.96)[:, None] + rng.normal(0, 0.14, (n, 3))); up = norm(rng.normal(0, 0.35, (n, 3)) + [0, 0, 1.0])
            # These scans lie on their side, stems to the right.
            box = np.array(bx)[rng.integers(len(bx), size=n)]; s = norm(np.cross(al, up)); L = 0.21 * rng.uniform(0.8, 1.2, (n, 1)); W = L / box[:, 4:5] * 0.5
            q = np.stack([p - s * W, p + s * W, p + al * L + s * W, p + al * L - s * W], 1); u0, v0, u1, v1 = box[:, 0], box[:, 1], box[:, 2], box[:, 3]
            b.quads(q, np.stack([np.stack([u1, v0], 1), np.stack([u1, v1], 1), np.stack([u0, v1], 1), np.stack([u0, v0], 1)], 1), shades(rng, (0.85, 1.0, 0.72), n), m)
    elif kind == 'fir': needled(b, rng, (0.042, 0.082, 0.034), brown, 0.036, 0.0052, 24, 52, 0.46, 58, wide=0.0062, around=5, tips=(0.085, 0.14, 0.045))
    elif kind == 'pine': needled(b, rng, (0.060, 0.098, 0.050), (0.20, 0.11, 0.06), 0.105, 0.0085, 13, 50, 0.42, 34, tuft=0.38, wide=0.0052, around=8)
    elif kind == 'umbrella': needled(b, rng, (0.052, 0.098, 0.034), (0.18, 0.10, 0.06), 0.125, 0.0085, 15, 54, 0.40, 46, tuft=0.42, wide=0.0056, around=9)
    elif kind == 'palm':
        m, w = b.mat('leaflet', None, 0.3), b.mat('wood', None, 0); t = np.linspace(0, 1, 20)
        stick(b, np.stack([0 * t, t * 0.95, 0 * t], 1), 0.011, 0.003, (0.20, 0.22, 0.07), w)
        f = np.repeat(np.linspace(0.09, 0.985, 92), 2); n = len(f); s = np.where(np.arange(n) % 2, 1.0, -1.0)
        a = np.radians(66 - 40 * f + rng.normal(0, 4, n)); L = 0.255 * np.sin(np.pi * np.clip(f * 0.84 + 0.13, 0, 1)) ** 0.6 * rng.uniform(0.9, 1.05, n)
        for part in range(2):
            d = np.stack([s * np.sin(a), np.cos(a), 0.22 - 0.5 * part * np.ones(n)], 1); seat = np.stack([0 * f, f * 0.95, 0 * f], 1)
            blades(b, rng, seat, d, L * (1 - 0.1 * part), np.full(n, 0.0125), m, shades(rng, (0.105, 0.165, 0.048), n, 0.14))

def render(kind):
    bpy.ops.wm.read_factory_settings(use_empty=True); scene = bpy.context.scene
    rng = np.random.default_rng(sum(map(ord, kind)) * 31 + 5); b = Build(); make(kind, b, rng)
    v, uv, c, mi = np.concatenate(b.q), np.concatenate(b.uv), np.concatenate(b.c), np.concatenate(b.m)
    # The whole of it inside its tile, whatever the roll of the dice.
    lo, hi = v.reshape(-1, 3).min(0), v.reshape(-1, 3).max(0); v = v * min(0.985 / hi[1], 0.485 / max(-lo[0], hi[0]))
    me = bpy.data.meshes.new('s'); me.from_pydata(v.reshape(-1, 3).tolist(), [], np.arange(len(v) * 4).reshape(-1, 4).tolist())
    me.uv_layers.new(name='uv').data.foreach_set('uv', uv.reshape(-1).astype('f4'))
    paint = me.color_attributes.new('col', 'FLOAT_COLOR', 'CORNER'); paint.data.foreach_set('color', np.concatenate([np.repeat(c, 4, 0), np.ones((len(c) * 4, 1))], 1).astype('f4').ravel())
    me.polygons.foreach_set('material_index', mi.astype('i4'))
    for name, scan, through in b.mats:
        m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; N = t.nodes; bs = N['Principled BSDF']; out = N['Material Output']
        a = N.new('ShaderNodeVertexColor'); a.layer_name = 'col'; colour = a.outputs[0]; alpha = None
        if scan:
            i = N.new('ShaderNodeTexImage'); i.image = bpy.data.images.load(f'{LEAVES}/{scan}_Color.jpg')
            o = N.new('ShaderNodeTexImage'); o.image = bpy.data.images.load(f'{LEAVES}/{scan}_Opacity.jpg'); o.image.colorspace_settings.name = 'Non-Color'
            x = N.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = 1; t.links.new(i.outputs[0], x.inputs[6]); t.links.new(a.outputs[0], x.inputs[7]); colour, alpha = x.outputs[2], o.outputs[0]
        t.links.new(colour, bs.inputs['Base Color']); bs.inputs['Roughness'].default_value = 0.7; bs.inputs['Specular IOR Level'].default_value = 0.1
        last = bs.outputs[0]
        if through:
            g = N.new('ShaderNodeBsdfTranslucent'); x = N.new('ShaderNodeMixShader'); x.inputs[0].default_value = through; t.links.new(colour, g.inputs[0]); t.links.new(last, x.inputs[1]); t.links.new(g.outputs[0], x.inputs[2]); last = x.outputs[0]
        if alpha:
            g = N.new('ShaderNodeBsdfTransparent'); x = N.new('ShaderNodeMixShader'); t.links.new(alpha, x.inputs[0]); t.links.new(g.outputs[0], x.inputs[1]); t.links.new(last, x.inputs[2]); last = x.outputs[0]
        t.links.new(last, out.inputs[0]); me.materials.append(m)
    scene.collection.objects.link(bpy.data.objects.new('s', me))
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); scene.collection.objects.link(cam); scene.camera = cam
    cam.data.type = 'ORTHO'; cam.data.ortho_scale = 1.0; cam.location = (0, 0.5, 5)
    w = bpy.data.worlds.new('w'); scene.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1)
    r = scene.render; r.engine = 'CYCLES'; scene.cycles.device = 'CPU'; scene.cycles.samples = 32; scene.cycles.use_denoising = False; scene.cycles.max_bounces = 4; scene.cycles.transparent_max_bounces = 32
    r.resolution_x = r.resolution_y = SIZE * 3 // 2; r.film_transparent = True; r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGBA'; scene.view_settings.view_transform = 'Standard'
    r.filepath = f'{OUT}/{kind}_c.png'; bpy.ops.render.render(write_still=True)
    scene.cycles.samples = 8; scene.view_settings.view_transform = 'Raw'
    for m in me.materials:
        t = m.node_tree; N = t.nodes; g = N.new('ShaderNodeNewGeometry'); s = N.new('ShaderNodeVectorMath'); s.operation = 'MULTIPLY_ADD'; s.inputs[1].default_value = s.inputs[2].default_value = (0.5,) * 3
        e = N.new('ShaderNodeEmission'); t.links.new(g.outputs['Normal'], s.inputs[0]); t.links.new(s.outputs[0], e.inputs[0]); last = e.outputs[0]
        o = next((n for n in N if n.type == 'TEX_IMAGE' and 'Opacity' in n.image.name), None)
        if o: c2 = N.new('ShaderNodeBsdfTransparent'); x = N.new('ShaderNodeMixShader'); t.links.new(o.outputs[0], x.inputs[0]); t.links.new(c2.outputs[0], x.inputs[1]); t.links.new(last, x.inputs[2]); last = x.outputs[0]
        t.links.new(last, N['Material Output'].inputs[0])
    r.filepath = f'{OUT}/{kind}_n.png'; bpy.ops.render.render(write_still=True); print('OK', kind, len(v), 'quads')

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for kind in ONLY or SPRAYS: render(kind)
