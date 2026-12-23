"""Models building fronts in Blender and renders them flat, for the street circuits.

Not in CI. `python3 scripts/grandprix/facades.py <out dir>`; `pack.py` tiles the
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
            tone = mat(f'g{f}{b}', tuple(c * random.uniform(0.6, 1.7) for c in (0.055, 0.08, 0.10)), 0.06)
            box(x, z + 1.05, -0.1, 1.42, 2.95, 0.05, tone); box(x - 0.75, z + 1.05, 0.0, 0.08, 2.95, 0.2, F)
            if random.random() < 0.4: box(x, z + 1.05 + 2.95 * random.uniform(0.35, 0.8), -0.05, 1.4, 1.2, 0.02, mat(f'bl{f}{b}', (0.62, 0.60, 0.55)))
        box(6, z + 3.88, 0.05, 12, 0.12, 0.3, F)

SHEETS = [lambda: riviera((0.72, 0.52, 0.34), (0.80, 0.76, 0.68), (0.16, 0.28, 0.24), 1, 2), lambda: riviera((0.78, 0.70, 0.56), (0.82, 0.80, 0.74), (0.24, 0.32, 0.40), 5, 1),
          lambda: riviera((0.70, 0.40, 0.30), (0.78, 0.73, 0.64), (0.62, 0.60, 0.54), 9, 0), lambda: modern((0.56, 0.54, 0.50), 3)]
for k, make in enumerate(SHEETS):
    s = scene_new(); make()
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); s.collection.objects.link(cam); s.camera = cam
    cam.data.type = 'ORTHO'; cam.data.ortho_scale = 12; cam.location = (6, -30, 6); cam.rotation_euler = (math.pi / 2, 0, 0)
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[1].default_value = 1.1; w.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1)
    sun = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN')); sun.data.energy = 1.1; sun.data.angle = 0.3; sun.rotation_euler = (math.radians(42), 0, math.radians(22)); s.collection.objects.link(sun)
    s.render.engine = 'CYCLES'; s.cycles.samples = 40; s.cycles.use_denoising = False
    s.render.resolution_x = s.render.resolution_y = 768; s.view_settings.view_transform = 'Standard'
    s.render.filepath = os.path.join(OUT, f'facade{k}.png'); bpy.ops.render.render(write_still=True)
print('OK facades')
