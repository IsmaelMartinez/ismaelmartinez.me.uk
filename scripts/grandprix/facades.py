"""Models building fronts in Blender and renders them flat, for the towns and
the sheds round the circuits.

Not in CI. `python3 scripts/grandprix/facades.py <out dir> [sheets]`; `pack.py` tiles the
result. Each sheet is 12 m square, lit by an open sky so the recesses, shutters
and balconies carry their own shade.
"""
import math, os, random, sys
import bpy
OUT = sys.argv[1]

def scene_new():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    return bpy.context.scene

def mat(name, col, rough=0.8):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = rough
    return m

def box(x, z, y, w, h, d, m):
    """Centre x, base z, front face at -y, going back d."""
    v = [(x + a * w / 2, -y + b * d, z + c * h) for c in (0, 1) for b in (0, 1) for a in (-1, 1)]
    me = bpy.data.meshes.new('b'); me.from_pydata(v, [], [(0, 1, 5, 4), (1, 3, 7, 5), (3, 2, 6, 7), (2, 0, 4, 6), (4, 5, 7, 6), (0, 2, 3, 1)])
    o = bpy.data.objects.new('b', me); me.materials.append(m); bpy.context.scene.collection.objects.link(o)

def riviera(wall, trim, shutter, seed, balcony):
    random.seed(seed)
    W, T, S, G, I = mat('w', wall), mat('t', trim), mat('s', shutter), mat('g', (0.045, 0.06, 0.075), 0.1), mat('i', (0.03, 0.03, 0.03))
    awn = [mat(f'a{k}', c) for k, c in enumerate([(0.55, 0.10, 0.06), (0.08, 0.22, 0.35), (0.75, 0.62, 0.35)])]
    # wall as strips round the openings
    bays, floors, bw, fh = 4, 4, 3.0, 3.0
    for f in range(floors):
        z = f * fh
        ow, oh, sill = 1.15, 2.05, 0.35
        box(6, z, 0, 12, sill, 0.4, W); box(6, z + sill + oh, 0, 12, fh - sill - oh, 0.4, W)
        for b in range(bays + 1):
            w = bw - ow if 0 < b < bays else (bw - ow) / 2
            x = b * bw if 0 < b < bays else ((bw - ow) / 4 if b == 0 else 12 - (bw - ow) / 4)
            box(x, z + sill, 0, w, oh, 0.4, W)
        box(6, z + fh - 0.16, 0.09, 12, 0.12, 0.1, T)
        for b in range(bays):
            x = (b + 0.5) * bw
            box(x, z + sill, -0.22, ow, oh, 0.05, G)
            for dx in (-ow / 4 * 0, ): box(x + dx, z + sill, -0.19, 0.06, oh, 0.05, T)
            box(x, z + sill + oh * 0.62, -0.19, ow, 0.05, 0.05, T)
            box(x, z + sill + oh, 0.05, ow + 0.3, 0.12, 0.08, T)
            shut = random.random()
            if shut < 0.22:
                for k in range(16): box(x, z + sill + k * oh / 16, -0.12, ow, oh / 16 * 0.72, 0.03, S)
            else:
                for sg in (-1, 1):
                    for k in range(16): box(x + sg * (ow * 0.75 + 0.03), z + sill + k * oh / 16, 0.07, ow / 2 - 0.05, oh / 16 * 0.72, 0.05, S)
            if balcony and (f % 2 == balcony % 2 or f > 0):
                box(x, z + 0.14, 0.85, ow + 1.0, 0.13, 0.85, T)
                n = 14
                for k in range(n + 1): box(x - (ow + 0.96) / 2 + k * (ow + 0.96) / n, z + 0.26, 0.83, 0.03, 0.85, 0.03, I)
                box(x, z + 1.1, 0.85, ow + 1.0, 0.05, 0.05, I)
                if random.random() < 0.3:
                    a = random.choice(awn)
                    v = [(x - 0.95, -0.02, z + 2.75), (x + 0.95, -0.02, z + 2.75), (x + 0.95, -1.05, z + 2.25), (x - 0.95, -1.05, z + 2.25)]
                    me = bpy.data.meshes.new('a'); me.from_pydata(v, [], [(0, 1, 2, 3)]); o = bpy.data.objects.new('a', me); me.materials.append(a); bpy.context.scene.collection.objects.link(o)

def modern(wall, seed):
    random.seed(seed)
    W, G, F = mat('w', wall), mat('g', (0.06, 0.09, 0.11), 0.06), mat('f', (0.16, 0.16, 0.17), 0.4)
    for f in range(3):
        z = f * 4
        box(6, z, 0.12, 12, 1.05, 0.5, W)
        for b in range(8):
            x = 0.75 + b * 1.5
            k = random.uniform(0.7, 1.35); tone = mat(f'g{f}{b}', tuple(c * k for c in (0.055, 0.075, 0.09)), 0.06)
            box(x, z + 1.05, -0.1, 1.42, 2.95, 0.05, tone); box(x - 0.75, z + 1.05, 0.0, 0.08, 2.95, 0.2, F)
            if random.random() < 0.3:
                h = 2.95 * random.uniform(0.15, 0.45); box(x, z + 4 - h, -0.05, 1.4, h, 0.02, mat(f'bl{f}{b}', (0.30, 0.30, 0.29)))
        box(6, z + 3.88, 0.05, 12, 0.12, 0.3, F)

def bricks(name, a, b, mortar):
    m = mat(name, a); t = m.node_tree; n = t.nodes.new('ShaderNodeTexBrick'); c = t.nodes.new('ShaderNodeTexCoord'); g = t.nodes.new('ShaderNodeMapping')
    g.inputs['Rotation'].default_value = (math.pi / 2, 0, 0)
    for k, v in (('Color1', (*a, 1)), ('Color2', (*b, 1)), ('Mortar', (*mortar, 1)), ('Scale', 1.0), ('Brick Width', 0.24), ('Row Height', 0.08), ('Mortar Size', 0.008)): n.inputs[k].default_value = v
    t.links.new(c.outputs['Object'], g.inputs[0]); t.links.new(g.outputs[0], n.inputs[0]); t.links.new(n.outputs[0], t.nodes['Principled BSDF'].inputs['Base Color'])
    return m

def wall(W, bays, floors, ow, oh, sill, each):
    """A wall with an opening in every bay, and whatever `each` puts there."""
    bw, fh = 12 / bays, 12 / floors
    for f in range(floors):
        z = f * fh
        box(6, z, 0, 12, sill, 0.4, W); box(6, z + sill + oh, 0, 12, fh - sill - oh, 0.4, W)
        for b in range(bays + 1):
            w = bw - ow if 0 < b < bays else (bw - ow) / 2
            box(b * bw if 0 < b < bays else ((bw - ow) / 4 if b == 0 else 12 - (bw - ow) / 4), z + sill, 0, w, oh, 0.4, W)
        for b in range(bays): each((b + 0.5) * bw, z + sill, f, b)

def sash(W, trim, seed, lintel):
    """Northern houses: a plain wall, white sashes, a stone lintel and sill."""
    random.seed(seed)
    T, G, C = mat('t', trim), mat('g', (0.045, 0.06, 0.075), 0.1), mat('c', (0.42, 0.40, 0.37))
    def each(x, z, f, b):
        box(x, z, -0.2, 1.2, 1.5, 0.05, G)
        for dx, w in ((-0.56, 0.09), (0.56, 0.09), (0, 0.05)): box(x + dx, z, -0.14, w, 1.5, 0.08, T)
        for dz in (0, 0.72, 1.42): box(x, z + dz, -0.13, 1.2, 0.08, 0.08, T)
        if random.random() < 0.5:
            for sg in (-1, 1): box(x + sg * 0.42, z, -0.17, 0.3, 1.5, 0.02, C)
        box(x, z - 0.12, 0.1, 1.45, 0.12, 0.14, lintel); box(x, z + 1.5, 0.03, 1.5, 0.2, 0.1, lintel)
    wall(W, 4, 4, 1.2, 1.5, 0.85, each)
    box(11.9, 0, 0.08, 0.1, 12, 0.08, mat('p', (0.10, 0.10, 0.11)))

def slab(seed):
    """A block of flats: concrete bands, long balconies, the odd bit of washing."""
    random.seed(seed)
    W, P, T, G = mat('w', (0.56, 0.54, 0.50)), mat('p', (0.44, 0.43, 0.41)), mat('t', (0.66, 0.66, 0.64)), mat('g', (0.045, 0.06, 0.075), 0.1)
    I = mat('i', (0.12, 0.12, 0.13)); cloth = [mat(f'k{k}', c) for k, c in enumerate([(0.5, 0.12, 0.1), (0.12, 0.2, 0.4), (0.7, 0.7, 0.68), (0.6, 0.5, 0.2)])]
    def each(x, z, f, b):
        w = 2.3 if b % 2 == 0 else 1.5; box(x, z, -0.25, 2.3, 2.0, 0.05, G)
        if w < 2.3:
            for sg in (-1, 1): box(x + sg * 0.95, z, 0, 0.4, 2.0, 0.3, W)
        for dx in (-w / 2 + 0.04, 0, w / 2 - 0.04): box(x + dx, z, -0.19, 0.07, 2.0, 0.06, T)
        if random.random() < 0.35: box(x, z + 2.0 - 0.9, -0.2, w, 0.9, 0.03, T)
        if b % 2 == 0:
            box(x, z - 0.35, 0.95, 3.0, 0.14, 0.95, T); box(x, z - 0.21, 0.95, 3.0, 0.75, 0.06, P); box(x, z + 0.6, 0.95, 3.0, 0.05, 0.06, I)
            if random.random() < 0.45: box(x + random.uniform(-0.8, 0.8), z + 0.05, 0.99, 0.6, 0.56, 0.03, random.choice(cloth))
        elif random.random() < 0.6: box(x + 0.6, z - 0.55, 0.3, 0.75, 0.5, 0.3, T); box(x + 0.6, z - 0.48, 0.32, 0.36, 0.36, 0.05, I)
    wall(W, 4, 4, 2.3, 2.0, 0.55, each)
    for f in range(4): box(6, f * 3 + 2.86, 0.05, 12, 0.14, 0.1, P)

def cladding():
    """Profiled steel sheet, near white so that it takes any paint."""
    S, D, F = mat('s', (0.62, 0.62, 0.62), 0.5), mat('d', (0.36, 0.36, 0.36), 0.5), mat('f', (0.30, 0.30, 0.30), 0.5)
    box(6, 0, 0, 12, 12, 0.2, S)
    for k in range(40):
        x = (k + 0.5) * 0.3; v = [(x + a, -d, z) for z in (0, 12) for a, d in ((-0.09, 0), (-0.05, 0.05), (0.05, 0.05), (0.09, 0))]
        me = bpy.data.meshes.new('r'); me.from_pydata(v, [], [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6)]); me.materials.append(S); me.materials.append(D); me.polygons[2].material_index = 1
        bpy.context.scene.collection.objects.link(bpy.data.objects.new('r', me))
    for z in (0.0, 4.0, 8.0): box(6, z, 0.052, 12, 0.05, 0.05, F)
    for x in (0.03, 6.0): box(x, 0, 0.056, 0.05, 12, 0.05, F)

SHEETS = [lambda: riviera((0.72, 0.52, 0.34), (0.80, 0.76, 0.68), (0.16, 0.28, 0.24), 1, 2), lambda: riviera((0.78, 0.70, 0.56), (0.82, 0.80, 0.74), (0.24, 0.32, 0.40), 5, 1),
          lambda: riviera((0.70, 0.40, 0.30), (0.78, 0.73, 0.64), (0.62, 0.60, 0.54), 9, 0), lambda: modern((0.56, 0.54, 0.50), 3),
          lambda: sash(bricks('b', (0.30, 0.115, 0.07), (0.38, 0.17, 0.11), (0.42, 0.38, 0.33)), (0.78, 0.77, 0.74), 4, mat('l', (0.58, 0.54, 0.47))), lambda: slab(6),
          lambda: sash(mat('w', (0.74, 0.70, 0.62)), (0.72, 0.71, 0.68), 8, mat('l', (0.60, 0.56, 0.50))), cladding]
ONLY = [int(k) for k in sys.argv[2].split(',')] if len(sys.argv) > 2 else range(len(SHEETS))
for k, make in enumerate(SHEETS):
    if k not in ONLY: continue
    s = scene_new(); make()
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); s.collection.objects.link(cam); s.camera = cam
    cam.data.type = 'ORTHO'; cam.data.ortho_scale = 12; cam.location = (6, -30, 6); cam.rotation_euler = (math.pi / 2, 0, 0)
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[1].default_value = 1.1; w.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1)
    sun = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN')); sun.data.energy = 1.1; sun.data.angle = 0.3; sun.rotation_euler = (math.radians(42), 0, math.radians(22)); s.collection.objects.link(sun)
    s.render.engine = 'CYCLES'; s.cycles.samples = 40; s.cycles.use_denoising = False
    s.render.resolution_x = s.render.resolution_y = 768; s.view_settings.view_transform = 'Standard'
    s.render.filepath = os.path.join(OUT, f'facade{k}.png'); bpy.ops.render.render(write_still=True)
print('OK facades')
