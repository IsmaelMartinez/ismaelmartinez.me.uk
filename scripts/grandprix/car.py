"""Models the Grand Prix car in Blender and writes src/games/grandprix/assets/car.glb.

Not in CI. Needs Blender as a Python module (`pip install bpy`, free, GPL) and scipy:

    python3 scripts/grandprix/car.py [render.png]

An original early-nineties single-seater: needle nose, wide front wing, fat
slicks, a tall airbox. Every part is lofted or revolved from the numbers below,
so a proportion is changed here and never by hand. Blender axes: +X forward,
+Y left, Z up; glTF turns that into the game's +X forward, +Z right.

Occlusion is baked by Cycles into the vertex colours. The paint is UV-mapped by
projection into three strips of one texture (right side, left side, top), which
`livery.ts` draws at run time for each team.
"""
import math, os, sys
import bpy, bmesh
import numpy as np
from mathutils import Vector
from scipy.interpolate import PchipInterpolator

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'src/games/grandprix/assets')
FRONT_X, REAR_X = 1.42, -1.5          # axles
FRONT_Y, REAR_Y = 0.86, 0.80          # wheel centres
FRONT_R, REAR_R = 0.325, 0.335
FRONT_W, REAR_W = 0.32, 0.45

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
MATS = {}
LOOK = {  # base colour, metallic, roughness: for the preview render only
    'paint': ((0.8, 0.02, 0.015), 0, 0.22), 'carbon': ((0.018, 0.018, 0.02), 0, 0.42), 'tyre': ((0.02, 0.02, 0.021), 0, 0.82),
    'rim': ((0.62, 0.62, 0.64), 0.9, 0.3), 'metal': ((0.45, 0.45, 0.47), 0.95, 0.35), 'glass': ((0.05, 0.06, 0.07), 0, 0.05),
    'helmet': ((0.95, 0.72, 0.02), 0, 0.15), 'visor': ((0.03, 0.02, 0.04), 0.6, 0.08), 'suit': ((0.65, 0.03, 0.03), 0, 0.85),
    'nut': ((0.9, 0.55, 0.05), 0.8, 0.3), 'stripe': ((0.9, 0.75, 0.05), 0, 0.7), 'pad': ((0.03, 0.03, 0.035), 0, 0.95),
    'lamp': ((0.5, 0.0, 0.0), 0, 0.3), 'dark': ((0.004, 0.004, 0.004), 0, 0.9), 'mirror': ((0.8, 0.85, 0.9), 1, 0.05),
    'glove': ((0.05, 0.05, 0.055), 0, 0.8), 'disc': ((0.06, 0.06, 0.065), 0.4, 0.45), 'dash': ((0.01, 0.01, 0.01), 0, 0.3), 'white': ((0.8, 0.8, 0.8), 0, 0.5)
}
for name, (c, m, r) in LOOK.items():
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    b = mat.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*c, 1)
    b.inputs['Metallic'].default_value = m
    b.inputs['Roughness'].default_value = r
    if name in ('paint', 'helmet'):
        b.inputs['Coat Weight'].default_value = 1
        b.inputs['Coat Roughness'].default_value = 0.04
    MATS[name] = mat

def add(name, verts, faces, mat, group='body', smooth=True, sharp=35, mirror=False, bevel=0):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    me.validate()
    ob = bpy.data.objects.new(name, me)
    scene.collection.objects.link(ob)
    me.materials.append(MATS[mat])
    ob['group'] = group
    bm = bmesh.new(); bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    if mirror:
        geom = bmesh.ops.duplicate(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:])['geom']
        for v in geom:
            if isinstance(v, bmesh.types.BMVert): v.co.y = -v.co.y
        bmesh.ops.reverse_faces(bm, faces=[f for f in geom if isinstance(f, bmesh.types.BMFace)])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in bm.faces: f.smooth = smooth
    bm.to_mesh(me); bm.free()
    if bevel:
        m = ob.modifiers.new('b', 'BEVEL'); m.width = bevel; m.segments = 2; m.limit_method = 'ANGLE'; m.angle_limit = math.radians(40)
        apply(ob)
    if smooth:
        me.set_sharp_from_angle(angle=math.radians(sharp))
    return ob

def apply(ob):
    bpy.context.view_layer.objects.active = ob
    for m in list(ob.modifiers):
        with bpy.context.temp_override(object=ob, active_object=ob, selected_objects=[ob]):
            bpy.ops.object.modifier_apply(modifier=m.name)

def ring(x, y0, zc, hw, up, dn, p, n):
    """One cross-section: a superellipse with its own top and bottom depth."""
    out = []
    for k in range(n):
        a = 2 * math.pi * k / n
        c, s = math.cos(a), math.sin(a)
        e = 2 / p
        out.append((x, y0 + hw * math.copysign(abs(c) ** e, c), zc + (up if s >= 0 else dn) * math.copysign(abs(s) ** e, s)))
    return out

def loft(name, table, mat, n=32, steps=5, cap=(True, True), **kw):
    """table rows: x, y0, zc, half width, up, down, squareness."""
    t = np.array(table, float)
    order = np.argsort(t[:, 0])
    t = t[order]
    f = [PchipInterpolator(t[:, 0], t[:, k]) for k in range(1, 7)]
    xs = np.unique(np.concatenate([np.linspace(a, b, steps, endpoint=False) for a, b in zip(t[:-1, 0], t[1:, 0])] + [t[-1:, 0]]))
    verts, faces = [], []
    for x in xs:
        verts += ring(x, *[float(g(x)) for g in f], n)
    for i in range(len(xs) - 1):
        for k in range(n):
            a, b = i * n + k, i * n + (k + 1) % n
            faces.append((a, b, b + n, a + n))
    if cap[0]: faces.append(tuple(range(n)))
    if cap[1]: faces.append(tuple((len(xs) - 1) * n + k for k in range(n)))
    return add(name, verts, faces, mat, **kw)

def cut(ob, table, n=28, steps=5, mat=None):
    c = loft('cut', table, mat or 'dark', n=n, steps=steps)
    m = ob.modifiers.new('c', 'BOOLEAN'); m.object = c; m.operation = 'DIFFERENCE'; m.solver = 'EXACT'
    ob.data.materials.append(MATS['dark'])
    m.material_mode = 'TRANSFER'
    apply(ob)
    bpy.data.objects.remove(c)
    ob.data.set_sharp_from_angle(angle=math.radians(35))

def aerofoil(chord, thick, camber, n=10):
    """Points round a wing section, leading edge at 0, working upside down for downforce."""
    up, dn = [], []
    for k in range(n + 1):
        u = 0.5 * (1 - math.cos(math.pi * k / n))
        h = 5 * thick * (0.2969 * math.sqrt(u) - 0.126 * u - 0.3516 * u * u + 0.2843 * u ** 3 - 0.1036 * u ** 4)
        c = -camber * 4 * u * (1 - u)
        up.append((u * chord, (c + h) * chord)); dn.append((u * chord, (c - h) * chord))
    return up + dn[-2:0:-1]

def wing(name, x, z, chord, span, tilt, mat, thick=0.1, camber=0.06, spans=7, shape=None, group='body', y0=0.0, mirror=False):
    """Leading edge at x, trailing towards -X, tilted nose down by `tilt` degrees."""
    sec = aerofoil(chord, thick, camber)
    a = math.radians(tilt)
    verts, faces, n = [], [], len(sec)
    ys = np.linspace(-span if not y0 else y0, span, spans)
    for y in ys:
        s, dz, dx = shape(abs(y) / span) if shape else (1, 0, 0)
        for u, h in sec:
            u, h = u * s, h * s
            verts.append((x + dx - (u * math.cos(a) - h * math.sin(a) * -1 * 0), y, z + dz + h * math.cos(a) + u * math.sin(a)))
    for i in range(len(ys) - 1):
        for k in range(n):
            p, q = i * n + k, i * n + (k + 1) % n
            faces.append((p, q, q + n, p + n))
    faces += [tuple(range(n)), tuple((len(ys) - 1) * n + k for k in range(n))]
    return add(name, verts, faces, mat, sharp=50, mirror=mirror, group=group)

def plate(name, outline, y, thick, mat, group='body', bevel=0.004, mirror=True):
    """A flat panel in the XZ plane, for endplates and boards."""
    n = len(outline)
    verts = [(x, y - thick / 2, z) for x, z in outline] + [(x, y + thick / 2, z) for x, z in outline]
    faces = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(k, (k + 1) % n, (k + 1) % n + n, k + n) for k in range(n)]
    return add(name, verts, faces, mat, mirror=mirror, bevel=bevel, group=group, sharp=30)

def strut(name, a, b, w, t, mat='carbon', group='body', mirror=True, n=8):
    """A suspension arm with a flattened section."""
    a, b = Vector(a), Vector(b)
    d = (b - a).normalized()
    side = Vector((1, 0, 0)) - d * d.x
    side.normalize()
    up = d.cross(side)
    verts = []
    for p in (a, b):
        for k in range(n):
            q = 2 * math.pi * k / n
            verts.append(p + side * math.cos(q) * w + up * math.sin(q) * t)
    faces = [(k, (k + 1) % n, (k + 1) % n + n, k + n) for k in range(n)]
    return add(name, verts, faces, mat, mirror=mirror, group=group)

def lathe(name, prof, mat, n=40, group='body', centre=(0, 0, 0), closed=True, sharp=30, mirror=False):
    """Revolves (radius, along Y) round the Y axis."""
    m = len(prof)
    verts, faces = [], []
    for k in range(n):
        a = 2 * math.pi * k / n
        for r, y in prof:
            verts.append((centre[0] + r * math.cos(a), centre[1] + y, centre[2] + r * math.sin(a)))
    for k in range(n):
        for j in range(m if closed else m - 1):
            a, b = k * m + j, k * m + (j + 1) % m
            c, d = ((k + 1) % n) * m + (j + 1) % m, ((k + 1) % n) * m + j
            faces.append((a, b, c, d))
    return add(name, verts, faces, mat, group=group, sharp=sharp, mirror=mirror)

# --- the tub, from the needle nose to behind the driver ----------------------
tub = loft('tub', [
    (2.30, 0, 0.215, 0.028, 0.022, 0.020, 2.0), (2.27, 0, 0.222, 0.055, 0.036, 0.034, 2.1), (2.12, 0, 0.246, 0.088, 0.058, 0.055, 2.3),
    (1.80, 0, 0.290, 0.128, 0.092, 0.092, 2.6), (1.42, 0, 0.330, 0.172, 0.132, 0.150, 2.8), (1.00, 0, 0.360, 0.222, 0.178, 0.215, 3.0),
    (0.66, 0, 0.372, 0.262, 0.212, 0.255, 3.1), (0.35, 0, 0.378, 0.292, 0.228, 0.288, 3.1), (0.00, 0, 0.385, 0.312, 0.236, 0.310, 3.0),
    (-0.42, 0, 0.392, 0.318, 0.250, 0.320, 2.9), (-0.80, 0, 0.385, 0.300, 0.240, 0.310, 2.7)
], 'paint', n=40, steps=6)
cut(tub, [(0.60, 0, 0.62, 0.02, 0.12, 0.02, 2.2), (0.52, 0, 0.61, 0.13, 0.14, 0.08, 2.3), (0.36, 0, 0.60, 0.195, 0.16, 0.20, 2.5),
          (0.05, 0, 0.60, 0.222, 0.18, 0.34, 2.6), (-0.22, 0, 0.60, 0.215, 0.2, 0.34, 2.6), (-0.36, 0, 0.62, 0.17, 0.2, 0.16, 2.4)])

# Engine cover: the headrest rises into the airbox, then falls to the gearbox.
cover = loft('cover', [
    (-0.30, 0, 0.60, 0.125, 0.10, 0.18, 2.3), (-0.42, 0, 0.66, 0.135, 0.25, 0.25, 2.2), (-0.52, 0, 0.67, 0.150, 0.310, 0.28, 2.2),
    (-0.75, 0, 0.64, 0.172, 0.325, 0.30, 2.2), (-1.05, 0, 0.58, 0.168, 0.315, 0.28, 2.2), (-1.40, 0, 0.50, 0.140, 0.265, 0.24, 2.2),
    (-1.72, 0, 0.42, 0.105, 0.195, 0.19, 2.2), (-1.98, 0, 0.36, 0.070, 0.120, 0.13, 2.2)
], 'paint', n=32, steps=6)
snorkel = loft('snorkel', [
    (-0.36, 0, 0.900, 0.086, 0.074, 0.085, 2.4), (-0.42, 0, 0.900, 0.096, 0.084, 0.10, 2.4), (-0.60, 0, 0.892, 0.100, 0.088, 0.14, 2.3),
    (-0.90, 0, 0.850, 0.090, 0.085, 0.16, 2.2), (-1.25, 0, 0.765, 0.055, 0.060, 0.14, 2.1), (-1.50, 0, 0.690, 0.018, 0.030, 0.10, 2.0)
], 'paint', n=28, steps=5)
cut(snorkel, [(-0.30, 0, 0.902, 0.078, 0.064, 0.066, 2.4), (-0.40, 0, 0.902, 0.076, 0.062, 0.064, 2.4), (-0.62, 0, 0.90, 0.05, 0.04, 0.04, 2.2)], n=24)

# Sidepods: a wide mouth, then the coke-bottle waist.
pod = loft('pod', [
    (0.42, 0.455, 0.300, 0.150, 0.155, 0.215, 4.2), (0.36, 0.470, 0.302, 0.182, 0.172, 0.235, 4.4), (0.10, 0.480, 0.305, 0.215, 0.180, 0.245, 4.6),
    (-0.40, 0.470, 0.300, 0.222, 0.172, 0.245, 4.6), (-0.80, 0.420, 0.285, 0.205, 0.145, 0.230, 4.2), (-1.12, 0.330, 0.260, 0.165, 0.110, 0.205, 3.4),
    (-1.42, 0.235, 0.235, 0.110, 0.070, 0.170, 2.8), (-1.66, 0.165, 0.215, 0.060, 0.040, 0.120, 2.4)
], 'paint', n=36, steps=5)
cut(pod, [(0.50, 0.468, 0.318, 0.138, 0.112, 0.178, 4.4), (0.30, 0.470, 0.318, 0.142, 0.112, 0.180, 4.4), (0.02, 0.45, 0.30, 0.10, 0.08, 0.13, 3.0)], n=28)
other = pod.copy(); other.data = pod.data.copy(); scene.collection.objects.link(other); other.name = 'pod2'
bm = bmesh.new(); bm.from_mesh(other.data)
for v in bm.verts: v.co.y = -v.co.y
bmesh.ops.reverse_faces(bm, faces=bm.faces); bm.to_mesh(other.data); bm.free()
# Cooling louvres on the pods' shoulders.
for k in range(5):
    x = -0.52 - k * 0.075
    add(f'louvre{k}', [(x, 0.40, 0.4615 - k * 0.0085), (x, 0.56, 0.4555 - k * 0.0085), (x - 0.045, 0.555, 0.478 - k * 0.0085), (x - 0.045, 0.405, 0.484 - k * 0.0085)],
        [(0, 1, 2, 3), (3, 2, 1, 0)], 'dark', mirror=True)

# Floor, skid block and diffuser.
def slab(name, outline, z0, z1, mat, bevel=0.004, group='body'):
    n = len(outline)
    verts = [(x, y, z0) for x, y in outline] + [(x, y, z1) for x, y in outline]
    add(name, verts, [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(k, (k + 1) % n, (k + 1) % n + n, k + n) for k in range(n)], mat, bevel=bevel, sharp=30, group=group)
slab('floor', [(0.95, 0.20), (0.50, 0.46), (0.40, 0.70), (-0.95, 0.70), (-1.08, 0.50), (-1.75, 0.46), (-1.75, -0.46), (-1.08, -0.50), (-0.95, -0.70), (0.40, -0.70), (0.50, -0.46), (0.95, -0.20)], 0.045, 0.062, 'carbon')
slab('skid', [(1.2, 0.05), (1.0, 0.13), (-1.4, 0.13), (-1.4, -0.13), (1.0, -0.13), (1.2, -0.05)], 0.028, 0.046, 'metal', 0.002)
add('diffuser', [(-1.45, -0.46, 0.055), (-1.45, 0.46, 0.055), (-1.95, 0.47, 0.215), (-1.95, -0.47, 0.215), (-1.45, -0.46, 0.07), (-1.45, 0.46, 0.07), (-1.95, 0.47, 0.23), (-1.95, -0.47, 0.23)],
    [(0, 1, 2, 3), (7, 6, 5, 4), (0, 3, 7, 4), (1, 5, 6, 2), (2, 6, 7, 3)], 'carbon', sharp=30)
for y in (0.16, 0.31, 0.465):
    plate(f'strake{y}', [(-1.42, 0.05), (-1.95, 0.06), (-1.96, 0.225), (-1.45, 0.07)], y, 0.008, 'carbon', bevel=0)
plate('barge', [(0.98, 0.06), (0.62, 0.06), (0.60, 0.33), (0.76, 0.37), (0.98, 0.30)], 0.43, 0.010, 'paint')
strut('bargestay', (0.8, 0.24, 0.24), (0.8, 0.43, 0.24), 0.02, 0.006)

# --- wings -------------------------------------------------------------------
sag = lambda u: (1.0, 0.018 * u ** 2, -0.05 * u ** 2)
wing('fw_main', 2.36, 0.105, 0.40, 0.745, 4, 'paint', 0.075, 0.05, 13, sag, group='nose')
wing('fw_flap', 2.05, 0.155, 0.19, 0.745, 22, 'paint', 0.08, 0.07, 5, sag, y0=0.13, mirror=True, group='nose')
wing('fw_flap2', 1.90, 0.235, 0.12, 0.745, 36, 'paint', 0.08, 0.07, 5, sag, y0=0.17, mirror=True, group='nose')
plate('fw_end', [(2.40, 0.055), (1.70, 0.045), (1.68, 0.20), (1.72, 0.355), (1.92, 0.345), (2.26, 0.235), (2.40, 0.15)], 0.752, 0.014, 'paint', bevel=0.005, group='nose')
slab('fw_skid', [(2.34, 0.80), (1.72, 0.80), (1.72, 0.735), (2.34, 0.735)], 0.040, 0.050, 'carbon', 0.002, group='nose')
slab('fw_skid2', [(2.34, -0.735), (1.72, -0.735), (1.72, -0.80), (2.34, -0.80)], 0.040, 0.050, 'carbon', 0.002, group='nose')
plate('fw_pylon', [(2.22, 0.12), (1.98, 0.125), (1.96, 0.22), (2.16, 0.22)], 0.055, 0.012, 'paint', bevel=0.003)

wing('rw_main', -1.88, 0.800, 0.30, 0.49, 12, 'paint', 0.10, 0.09, 7, group='tail')
wing('rw_flap', -2.14, 0.880, 0.17, 0.49, 38, 'paint', 0.09, 0.08, 5, group='tail')
wing('rw_flap2', -2.255, 0.990, 0.10, 0.49, 56, 'paint', 0.09, 0.07, 5, group='tail')
wing('rw_beam', -1.98, 0.390, 0.24, 0.49, 14, 'paint', 0.10, 0.08, 5)
wing('rw_beam2', -2.17, 0.455, 0.12, 0.49, 36, 'carbon', 0.09, 0.08, 5)
plate('rw_end', [(-1.80, 0.30), (-1.80, 0.93), (-1.90, 1.045), (-2.38, 1.075), (-2.40, 0.62), (-2.30, 0.30)], 0.497, 0.014, 'paint', bevel=0.005, group='tail')
plate('rw_post', [(-1.88, 0.30), (-2.06, 0.30), (-2.10, 0.84), (-1.96, 0.82)], 0.075, 0.012, 'carbon', bevel=0.003)

# Lips on the trailing edges and slot supports, so an edge catches the light.
slab('rw_lip', [(-2.318, 0.49), (-2.326, 0.49), (-2.326, -0.49), (-2.318, -0.49)], 1.060, 1.092, 'carbon', 0, group='tail')
for y in (0.17, 0.33):
    plate(f'rw_rib{y}', [(-1.96, 0.79), (-2.28, 0.90), (-2.30, 1.03), (-2.12, 0.93)], y, 0.006, 'carbon', bevel=0, group='tail')
for y in (0.32, 0.55):
    plate(f'fw_rib{y}', [(2.12, 0.075), (1.84, 0.13), (1.82, 0.26), (1.98, 0.21)], y, 0.006, 'carbon', bevel=0, group='nose')
# Winglets ahead of the rear wheels, and the plates that turn the air round the tyres.
plate('coke', [(-0.96, 0.06), (-1.22, 0.06), (-1.20, 0.22), (-0.98, 0.30)], 0.60, 0.008, 'carbon', bevel=0)
strut('winglet', (-0.92, 0.44, 0.45), (-1.02, 0.69, 0.47), 0.075, 0.007, 'paint')
plate('winglet_end', [(-0.85, 0.42), (-1.10, 0.44), (-1.10, 0.55), (-0.93, 0.52)], 0.69, 0.008, 'paint', bevel=0.002)

# --- gearbox, exhausts, lamp -------------------------------------------------
loft('gearbox', [(-1.30, 0, 0.26, 0.15, 0.12, 0.13, 3), (-1.70, 0, 0.27, 0.10, 0.09, 0.10, 3), (-2.02, 0, 0.29, 0.075, 0.07, 0.075, 3), (-2.10, 0, 0.29, 0.06, 0.055, 0.06, 3)], 'metal', n=20, steps=3)
loft('crash', [(-2.06, 0, 0.30, 0.075, 0.075, 0.070, 3.4), (-2.24, 0, 0.31, 0.062, 0.060, 0.058, 3.4), (-2.36, 0, 0.315, 0.056, 0.052, 0.050, 3.4)], 'carbon', n=20, steps=2)
for j in range(4):  # the rain light: four bars in a frame
    plate(f'lamp{j}', [(-2.355, 0.276 + j * 0.021), (-2.372, 0.276 + j * 0.021), (-2.372, 0.291 + j * 0.021), (-2.355, 0.291 + j * 0.021)], 0.0, 0.078, 'lamp', mirror=False, bevel=0.002)
# What shows between the wheels: dampers, coolers, and the starter's socket.
for y in (0.055,):
    strut('damper', (-1.36, y, 0.435), (-1.74, y * 1.2, 0.40), 0.028, 0.028, 'nut', n=12)
    strut('rod', (-1.74, y * 1.2, 0.40), (-1.86, y * 1.3, 0.385), 0.012, 0.012, 'metal', n=10)
loft('cooler', [(-1.52, 0, 0.44, 0.03, 0.02, 0.02, 4), (-1.60, 0, 0.45, 0.032, 0.024, 0.024, 4)], 'metal', n=16, steps=2)
strut('tow', (-2.30, 0.045, 0.375), (-2.36, 0.0, 0.40), 0.010, 0.006, 'nut')
plate('rduct', [(REAR_X + 0.20, 0.28), (REAR_X + 0.03, 0.21), (REAR_X - 0.09, 0.27), (REAR_X - 0.06, 0.45), (REAR_X + 0.17, 0.46)], REAR_Y - 0.25, 0.05, 'carbon', bevel=0.012)
# On top: the camera, the aerials, the roll hoop's lifting eye.
loft('camera', [(-0.60, 0, 0.995, 0.020, 0.014, 0.02, 2.4), (-0.66, 0, 1.005, 0.046, 0.024, 0.03, 3), (-0.80, 0, 0.998, 0.040, 0.020, 0.03, 3), (-0.86, 0, 0.985, 0.020, 0.010, 0.02, 2.4)], 'dark', n=18, steps=3)
strut('aerial', (0.86, 0.0, 0.54), (0.80, 0.0, 0.68), 0.006, 0.003, 'dark', mirror=False)
strut('aerial2', (1.22, 0.05, 0.475), (1.19, 0.05, 0.56), 0.004, 0.003, 'dark', mirror=False)
# Fins of the radiators, inside the mouths.
for k in range(9):
    z = 0.165 + k * 0.034
    add(f'fin{k}', [(0.20, 0.345, z), (0.20, 0.595, z), (0.10, 0.595, z + 0.010), (0.10, 0.345, z + 0.010)], [(0, 1, 2, 3), (3, 2, 1, 0)], 'metal', mirror=True)
for k, (y, z) in enumerate([(0.235, 0.335), (0.300, 0.315)]):
    verts, faces, n = [], [], 14
    path = [(-1.15, y * 0.75, z - 0.02), (-1.40, y * 0.9, z), (-1.62, y, z + 0.015), (-1.78, y + 0.01, z + 0.03)]
    for r, inner in ((0.036, 0), (0.030, 1)):
        for p in (path if not inner else path[::-1]):
            for q in range(n):
                a = 2 * math.pi * q / n
                verts.append((p[0], p[1] + r * math.cos(a), p[2] + r * math.sin(a)))
    for i in range(7):
        for q in range(n):
            faces.append((i * n + q, i * n + (q + 1) % n, (i + 1) * n + (q + 1) % n, (i + 1) * n + q))
    add(f'pipe{k}', verts, faces, 'metal', mirror=True)
    add(f'soot{k}', [(-1.70, y + 0.01 + 0.0315 * math.cos(2 * math.pi * q / 14), z + 0.022 + 0.0315 * math.sin(2 * math.pi * q / 14)) for q in range(14)], [tuple(range(14)), tuple(range(13, -1, -1))], 'dark', mirror=True)

# --- cockpit -----------------------------------------------------------------
# A lipped rim round the opening and a low screen ahead of the wheel.
verts, faces, n, seg = [], [], 48, 8
for k in range(n):
    a = 2 * math.pi * k / n
    cx, cy = 0.115 + 0.475 * math.copysign(abs(math.cos(a)) ** 0.8, math.cos(a)), 0.222 * math.copysign(abs(math.sin(a)) ** 0.78, math.sin(a))
    z = 0.602 + 0.012 * (1 - abs(cy) / 0.222) - 0.012 * max(0, cx) + (0.03 if cx < -0.2 else 0)
    out = Vector((math.cos(a), math.sin(a), 0))
    for j in range(seg):
        b = 2 * math.pi * j / seg
        verts.append(Vector((cx, cy, z)) + out * math.cos(b) * 0.013 + Vector((0, 0, math.sin(b) * 0.014)))
for k in range(n):
    for j in range(seg):
        faces.append((k * seg + j, k * seg + (j + 1) % seg, ((k + 1) % n) * seg + (j + 1) % seg, ((k + 1) % n) * seg + j))
add('rim', verts, faces, 'carbon')
verts, faces, n = [], [], 18
for j in range(5):
    v = j / 4
    for k in range(n + 1):
        a = math.radians(-78 + 156 * k / n)
        verts.append((0.13 + (0.45 - 0.10 * v) * math.cos(a) ** 0.9, (0.225 - 0.03 * v) * math.sin(a), 0.605 + 0.105 * v * (0.35 + 0.65 * math.cos(a))))
for j in range(4):
    for k in range(n):
        a = j * (n + 1) + k
        faces.append((a, a + 1, a + n + 2, a + n + 1))
add('screen', verts, faces, 'glass')
# Behind the wheel: a hood over the instruments, which the game draws, a row of switches either side and the cut-out handle.
loft('binnacle', [(0.600, 0, 0.585, 0.085, 0.030, 0.050, 3), (0.545, 0, 0.592, 0.108, 0.040, 0.055, 3.6), (0.470, 0, 0.596, 0.112, 0.044, 0.055, 4)], 'dark', n=32, steps=2)
add('dash', [(0.4685, 0.098 * a, 0.592 + 0.036 * b) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))], [(0, 1, 2, 3)], 'dash')
for k in range(4):
    strut(f'switch{k}', (0.40 - 0.03 * k, 0.205, 0.585), (0.40 - 0.03 * k, 0.190, 0.592), 0.004, 0.004, 'metal' if k % 2 else 'nut', n=8)
strut('cutout', (0.47, 0.13, 0.632), (0.44, 0.13, 0.632), 0.012, 0.004, 'lamp', mirror=False)
strut('mirrorstay', (0.46, 0.235, 0.545), (0.44, 0.40, 0.605), 0.022, 0.005)
# Bigger than the real thing: they are there to be read at speed.
# A hollow shell with a rolled lip, and the glass sunk inside it: never wider than what holds it.
MY, MZ, MIRROR = 0.45, 0.632, (0.106, 0.056, 0.053, 3.4)
loft('mirrorpod', [(0.515, MY, MZ, 0.030, 0.020, 0.018, 2.2), (0.500, MY, MZ, 0.066, 0.038, 0.036, 2.5), (0.465, MY, MZ, 0.097, 0.051, 0.048, 3), (0.415, MY, MZ, *MIRROR)], 'paint', n=48, steps=4, cap=(False, True), mirror=True)
verts, faces, n = [], [], 48
steps = [(0.4150, 1.0), (0.4105, 0.992), (0.4090, 0.968), (0.4105, 0.944), (0.4200, 0.935)]
for x, k in steps: verts += ring(x, MY, MZ, *[q - (1 - k) * 0.106 for q in MIRROR[:3]], MIRROR[3], n)
for i in range(len(steps) - 1):
    for k in range(n): faces.append((i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k))
add('mirrorlip', verts, faces, 'dark', mirror=True)
add('mirrorglass', ring(0.4185, MY, MZ, *[q - 0.0066 for q in MIRROR[:3]], MIRROR[3], n), [tuple(range(n))], 'mirror', mirror=True)

# Padding round the driver's shoulders.
loft('padding', [(0.10, 0.205, 0.600, 0.020, 0.020, 0.05, 3), (-0.02, 0.200, 0.612, 0.030, 0.034, 0.06, 3), (-0.24, 0.178, 0.628, 0.040, 0.052, 0.07, 3), (-0.33, 0.13, 0.640, 0.040, 0.060, 0.07, 3)], 'pad', n=16, steps=3, mirror=True)

# --- suspension --------------------------------------------------------------
for tag, x, y, body_y, r in (('f', FRONT_X, FRONT_Y - FRONT_W / 2 + 0.03, 0.14, FRONT_R), ('r', REAR_X, REAR_Y - REAR_W / 2 + 0.04, 0.12, REAR_R)):
    lift = 0.0 if tag == 'f' else -0.02
    strut(tag + 'lowA', (x + 0.24, body_y, 0.205 + lift), (x + 0.01, y, 0.165), 0.021, 0.008)
    strut(tag + 'lowB', (x - 0.24, body_y, 0.205 + lift), (x - 0.01, y, 0.165), 0.021, 0.008)
    strut(tag + 'upA', (x + 0.20, body_y + 0.01, 0.395 + lift), (x + 0.01, y, 0.455), 0.018, 0.007)
    strut(tag + 'upB', (x - 0.20, body_y + 0.01, 0.395 + lift), (x - 0.01, y, 0.455), 0.018, 0.007)
    strut(tag + 'push', (x + 0.03, body_y, 0.44 + lift), (x, y, 0.19), 0.013, 0.009, 'metal')
    strut(tag + 'toe', (x + (0.13 if tag == 'f' else -0.16), body_y, 0.30), (x + (0.12 if tag == 'f' else -0.13), y, 0.30), 0.011, 0.007, 'metal')
strut('shaft', (REAR_X, 0.10, 0.30), (REAR_X, REAR_Y - 0.14, REAR_R), 0.02, 0.02, 'metal')
plate('duct', [(FRONT_X + 0.17, 0.27), (FRONT_X + 0.02, 0.22), (FRONT_X - 0.09, 0.27), (FRONT_X - 0.05, 0.44), (FRONT_X + 0.15, 0.44)], FRONT_Y - 0.185, 0.045, 'carbon', bevel=0.012)

# --- driver ------------------------------------------------------------------
HX, HZ = -0.10, 0.738
def head(name, mat, grow, pick, group='driver'):
    verts, faces, nu, nv = [], [], 40, 26
    for j in range(nv + 1):
        b = math.pi * j / nv - math.pi / 2
        for k in range(nu):
            a = 2 * math.pi * k / nu
            front = max(0, math.cos(a))
            r = 0.133 * (1 + grow)
            jaw = 1 + 0.13 * front ** 2 * max(0, -math.sin(b)) ** 0.6 * math.cos(b)
            flat = 0.92 if b < -0.9 else 1
            verts.append((HX + r * 1.09 * jaw * math.cos(b) * math.cos(a), r * 0.97 * math.cos(b) * math.sin(a), HZ + r * 1.02 * flat * math.sin(b)))
    for j in range(nv):
        for k in range(nu):
            a = math.degrees(2 * math.pi * (k + 0.5) / nu); a = a - 360 if a > 180 else a
            b = 180 * (j + 0.5) / nv - 90
            if pick(a, b):
                faces.append((j * nu + k, j * nu + (k + 1) % nu, (j + 1) * nu + (k + 1) % nu, (j + 1) * nu + k))
    return add(name, verts, faces, mat, group=group, sharp=60)
visor = lambda a, b: abs(a) < 82 and -13 < b < 27
head('shell', 'helmet', 0, lambda a, b: not visor(a, b))
head('visor', 'visor', 0.012, lambda a, b: abs(a) < 87 and -15 < b < 29)
loft('torso', [(0.10, 0, 0.44, 0.13, 0.10, 0.16, 2.4), (0.00, 0, 0.47, 0.185, 0.13, 0.2, 2.6), (-0.14, 0, 0.49, 0.205, 0.155, 0.22, 2.6), (-0.28, 0, 0.50, 0.19, 0.14, 0.2, 2.6)], 'suit', n=24, steps=4, group='driver')
# Harness: two wide straps over the shoulders to one buckle, with their adjusters.
for k in range(1):
    path = [(-0.235, 0.088, 0.648), (-0.17, 0.090, 0.662), (-0.10, 0.086, 0.648), (-0.02, 0.070, 0.612), (0.06, 0.048, 0.562), (0.11, 0.026, 0.522)]
    verts, faces = [], []
    for x, y, z in path:
        for dy, dz in ((-0.024, 0.0), (0.024, 0.0), (0.024, 0.005), (-0.024, 0.005)): verts.append((x, y + dy, z + dz + 0.004))
    for i in range(len(path) - 1):
        for j in range(4): faces.append((i * 4 + j, i * 4 + (j + 1) % 4, (i + 1) * 4 + (j + 1) % 4, (i + 1) * 4 + j))
    add('belt', verts, faces, 'lamp', group='driver', mirror=True)
    strut('adjuster', (-0.055, 0.100, 0.638), (-0.055, 0.056, 0.638), 0.014, 0.004, 'metal', group='driver')
strut('buckle', (0.105, -0.022, 0.525), (0.105, 0.022, 0.525), 0.026, 0.010, 'metal', group='driver', mirror=False, n=12)
# The balaclava's collar, the helmet's rolled edge, the seal round its window, the vents and the visor's pivots.
def hoop(name, rx, ry, z, thick, mat, x0=HX, tilt=0.0, group='driver'):
    verts, faces, n, seg = [], [], 36, 8
    for k in range(n):
        a = 2 * math.pi * k / n
        for j in range(seg):
            b = 2 * math.pi * j / seg
            q = 1 + thick * math.cos(b) / rx
            verts.append((x0 + rx * q * math.cos(a), ry * q * math.sin(a), z + thick * math.sin(b) + tilt * math.cos(a)))
    for k in range(n):
        for j in range(seg): faces.append((k * seg + j, k * seg + (j + 1) % seg, ((k + 1) % n) * seg + (j + 1) % seg, ((k + 1) % n) * seg + j))
    add(name, verts, faces, mat, group=group)
hoop('edge', 0.098, 0.084, HZ - 0.108, 0.008, 'dark', group='lid')
hoop('collar', 0.082, 0.074, HZ - 0.124, 0.022, 'white', group='lid')
def onhead(a, b, grow=0.0):
    a, b = math.radians(a), math.radians(b)
    r = 0.133 * (1 + grow)
    jaw = 1 + 0.13 * max(0, math.cos(a)) ** 2 * max(0, -math.sin(b)) ** 0.6 * math.cos(b)
    return (HX + r * 1.09 * jaw * math.cos(b) * math.cos(a), r * 0.97 * math.cos(b) * math.sin(a), HZ + r * 1.02 * math.sin(b))
seal = [onhead(a, 29, 0.006) for a in range(-86, 87, 8)] + [onhead(87, b, 0.006) for b in (22, 7, -8)] + [onhead(a, -15, 0.006) for a in range(86, -87, -8)] + [onhead(-87, b, 0.006) for b in (-8, 7, 22)]
for i in range(len(seal)):
    strut(f'seal{i}', seal[i], seal[(i + 1) % len(seal)], 0.0042, 0.0042, 'dark', group='lid', mirror=False, n=6)
for i, (a, b) in enumerate([(74, 8), (0, -40), (22, -38)]):
    p, q = onhead(a, b, 0.010), onhead(a, b, 0.045 if i == 0 else 0.028)
    strut(f'fitting{i}', p, q, 0.016 if i == 0 else 0.011, 0.016 if i == 0 else 0.006, 'dark', group='lid', mirror=i != 1, n=10)
strut('tearoff', onhead(60, 4, 0.02), onhead(70, 3, 0.05), 0.007, 0.002, 'nut', group='lid', mirror=False)
# The arms are apart from the rest: the player's are moved by the game to follow the wheel.
def limb(name, pts, radii, mat, n=12, group='driver', mirror=True):
    verts, faces = [], []
    # Through the points in a curve, not from one to the next: a finger has no corners.
    P, R = [Vector(p) for p in pts], list(radii); pts, radii = [], []
    for i in range(len(P) - 1):
        a, b, c, d = P[max(i - 1, 0)], P[i], P[i + 1], P[min(i + 2, len(P) - 1)]
        for q in range(3):
            u = q / 3
            pts.append(0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u ** 3)); radii.append(R[i] + (R[i + 1] - R[i]) * u)
    pts.append(P[-1]); radii.append(R[-1])
    if group == 'steer': pts.append(P[-1] + (P[-1] - P[-2]).normalized() * radii[-1] * 0.6); radii.append(radii[-1] * 0.45)
    for i, p in enumerate(pts):
        p = Vector(p); d = (Vector(pts[min(i + 1, len(pts) - 1)]) - Vector(pts[max(i - 1, 0)])).normalized()
        s = d.cross(Vector((0, 0, 1))).normalized(); u = s.cross(d)
        for k in range(n):
            a = 2 * math.pi * k / n
            verts.append(p + (s * math.cos(a) + u * math.sin(a)) * radii[i])
    for i in range(len(pts) - 1):
        for k in range(n):
            faces.append((i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k))
    faces += [tuple(range(n)), tuple((len(pts) - 1) * n + k for k in range(n))]
    return add(name, verts, faces, mat, group=group, mirror=mirror)
limb('arm', [(-0.10, 0.185, 0.555), (0.02, 0.205, 0.50), (0.14, 0.185, 0.475), (0.25, 0.150, 0.505), (0.30, 0.130, 0.525)], [0.055, 0.052, 0.047, 0.040, 0.036], 'suit', group='arms')

# The wheel and the gloves turn together, so they are an object of their own.
WX, WZ = 0.335, 0.535
def wheelspace(y, z, x=0.0):  # tilted towards the driver
    t = math.radians(24)
    return (WX + z * math.sin(t) + x * math.cos(t), y, WZ + z * math.cos(t) - x * math.sin(t))
verts, faces, n, seg = [], [], 40, 10
for k in range(n):
    a = 2 * math.pi * k / n
    r = 0.130 * (1 - 0.10 * max(0, math.sin(a)) ** 4)
    for j in range(seg):
        b = 2 * math.pi * j / seg
        q = r + 0.0145 * math.cos(b)
        verts.append(wheelspace(q * math.cos(a), q * math.sin(a), 0.0145 * math.sin(b)))
for k in range(n):
    for j in range(seg):
        faces.append((k * seg + j, k * seg + (j + 1) % seg, ((k + 1) % n) * seg + (j + 1) % seg, ((k + 1) % n) * seg + j))
add('wheelrim', verts, faces, 'dark', group='steer')
for a0 in (0, 180, 270):
    a = math.radians(a0)
    c, s = math.cos(a), math.sin(a)
    w = 0.018
    pts = [(0.02 * c - w * s, 0.02 * s + w * c), (0.125 * c - w * 0.7 * s, 0.125 * s + w * 0.7 * c), (0.125 * c + w * 0.7 * s, 0.125 * s - w * 0.7 * c), (0.02 * c + w * s, 0.02 * s - w * c)]
    v = [wheelspace(p, q, 0.004) for p, q in pts] + [wheelspace(p, q, -0.004) for p, q in pts]
    add('spoke', v, [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)], 'metal', group='steer')
v = [wheelspace(0.042 * math.cos(q), 0.036 * math.sin(q), x) for x in (-0.018, 0.012) for q in np.linspace(0, 2 * math.pi, 16, endpoint=False)]
add('hub', v, [tuple(range(16)), tuple(range(31, 15, -1))] + [(k, (k + 1) % 16, (k + 1) % 16 + 16, k + 16) for k in range(16)], 'dark', group='steer', bevel=0.004)
for y, z, mat in ((0.048, 0.030, 'lamp'), (-0.048, 0.030, 'nut'), (0.052, -0.012, 'stripe'), (-0.052, -0.012, 'metal')):
    v = [wheelspace(y + 0.008 * math.cos(q), z + 0.008 * math.sin(q), x) for x in (-0.012, 0.0) for q in np.linspace(0, 2 * math.pi, 10, endpoint=False)]
    add('button', v, [tuple(range(10)), tuple(range(19, 9, -1))] + [(k, (k + 1) % 10, (k + 1) % 10 + 10, k + 10) for k in range(10)], mat, group='steer')
# Gloves closed round the rim at a quarter to three: a palm, four fingers over the front, a thumb along the top.
def blob(name, at, r, mat):
    vs, fs, nu, nv = [], [], 18, 12
    for j in range(nv + 1):
        b = math.pi * j / nv - math.pi / 2
        for k in range(nu):
            a = 2 * math.pi * k / nu
            vs.append(wheelspace(at[0] + r[0] * math.cos(b) * math.cos(a), at[1] + r[1] * math.sin(b), at[2] + r[2] * math.cos(b) * math.sin(a)))
    for j in range(nv):
        for k in range(nu):
            fs.append((j * nu + k, j * nu + (k + 1) % nu, (j + 1) * nu + (k + 1) % nu, (j + 1) * nu + k))
    add(name, vs, fs, mat, group='steer')
for sy in (1, -1):
    blob('palm', (sy * 0.150, 0.002, -0.022), (0.021, 0.044, 0.026), 'glove')
    for k in range(4): blob('knuckle', (sy * 0.160, 0.034 - 0.0215 * k, -0.018), (0.0135, 0.0125, 0.0135), 'glove')
    blob('cuff', (sy * 0.150, -0.022, -0.052), (0.031, 0.031, 0.030), 'suit')
    for k in range(4):
        z = 0.034 - 0.0215 * k
        arc = [(0.150, -0.030), (0.163, -0.008), (0.158, 0.016), (0.140, 0.027), (0.121, 0.020), (0.111, 0.004)]
        limb('finger', [wheelspace(sy * y, z - 0.004 * abs(k - 1), x) for y, x in arc], [0.0115, 0.0125, 0.0122, 0.0118, 0.0110, 0.0085], 'glove', n=9, group='steer', mirror=False)
    limb('thumb', [wheelspace(sy * y, z, x) for y, z, x in ((0.148, 0.022, -0.034), (0.134, 0.044, -0.026), (0.118, 0.058, -0.017), (0.103, 0.060, -0.010))], [0.0145, 0.0140, 0.0125, 0.0095], 'glove', n=9, group='steer', mirror=False)

# --- wheels, built at the origin and placed by the game ----------------------
def tyre(tag, R, W, group):
    h, rim_r = W / 2, 0.178
    lathe(tag + 'tyre', [(rim_r, -h * 0.86), (rim_r + 0.05, -h * 0.98), (R - 0.050, -h), (R - 0.018, -h * 0.955), (R - 0.004, -h * 0.86), (R, -h * 0.60), (R + 0.001, 0),
                         (R, h * 0.60), (R - 0.004, h * 0.86), (R - 0.018, h * 0.955), (R - 0.050, h), (R - 0.056, h * 1.004), (R - 0.0565, h * 0.999), (rim_r + 0.028, h * 0.955), (rim_r + 0.024, h * 0.985), (rim_r + 0.014, h * 0.985), (rim_r, h * 0.86), (rim_r - 0.012, 0)], 'tyre', 64, group, sharp=32)
    lathe(tag + 'stripe', [(R - 0.066, h * 1.003), (R - 0.058, h * 1.009), (R - 0.058, h * 1.0), (R - 0.066, h * 0.994)], 'stripe', 64, group, sharp=60)
    # outer face towards +Y
    lathe(tag + 'barrel', [(rim_r + 0.002, -h * 0.86), (rim_r + 0.004, h * 0.87), (rim_r - 0.012, h * 0.88), (rim_r - 0.020, h * 0.70), (rim_r - 0.026, -h * 0.80)], 'rim', 48, group, sharp=40)
    face = h * 0.50
    vs, fs, spokes = [], [], 8
    for s in range(spokes):
        a0 = 2 * math.pi * s / spokes
        base = len(vs)
        for r, w, y in ((0.040, 0.021, face + 0.02), (0.095, 0.020, face + 0.008), (0.156, 0.030, face + 0.03)):
            for side in (-1, 1):
                for yy in (y, y - 0.022):
                    c, q = math.cos(a0), math.sin(a0)
                    vs.append((r * c - side * w * q, yy, r * q + side * w * c))
        for i in range(2):
            o = base + i * 4
            fs += [(o, o + 4, o + 6, o + 2), (o + 1, o + 3, o + 7, o + 5), (o, o + 1, o + 5, o + 4), (o + 2, o + 6, o + 7, o + 3)]
    add(tag + 'spokes', vs, fs, 'rim', group=group, bevel=0.003)
    lathe(tag + 'nut', [(0.001, face + 0.055), (0.024, face + 0.052), (0.030, face + 0.03), (0.050, face + 0.025), (0.056, face - 0.005), (0.001, face - 0.01)], 'nut', 20, group, closed=False)
    lathe(tag + 'lip', [(rim_r + 0.004, h * 0.87), (rim_r - 0.004, h * 0.90), (rim_r - 0.016, h * 0.87), (rim_r - 0.012, h * 0.84)], 'metal', 48, group, sharp=50)
tyre('f', FRONT_R, FRONT_W, 'wheel_front')
tyre('r', REAR_R, REAR_W, 'wheel_rear')

# What the wheel hides, and the crew uncovers: a carbon disc on its bell, the caliper round it, the upright, and the
# threaded end of the axle with its drive pegs. The disc is apart, because it glows. The outer face is towards +Y.
def brake(tag, R, W):
    g, d = 'brake_' + tag, 'disc_' + tag
    lathe(tag + 'disc', [(0.088, -0.018), (0.143, -0.018), (0.143, -0.008), (0.136, -0.006), (0.136, 0.000), (0.143, 0.002), (0.143, 0.012), (0.088, 0.012)], 'disc', 48, d, sharp=25)
    for k in range(24):
        a = 2 * math.pi * k / 24
        lathe(tag + 'hole', [(0.0055, 0.0128), (0.0, 0.0128)], 'dark', 6, d, centre=((0.103 + 0.024 * (k % 2)) * math.cos(a), 0, (0.103 + 0.024 * (k % 2)) * math.sin(a)), closed=False)
    lathe(tag + 'bell', [(0.090, -0.012), (0.090, 0.006), (0.078, 0.010), (0.066, 0.036), (0.040, 0.040), (0.040, -0.012)], 'metal', 32, g)
    for k in range(6):
        a = 2 * math.pi * (k + 0.5) / 6
        lathe(tag + 'peg', [(0.0, 0.062), (0.007, 0.060), (0.008, 0.036), (0.0, 0.034)], 'nut', 10, g, centre=(0.053 * math.cos(a), 0, 0.053 * math.sin(a)), closed=False)
    thread = [(0.022 - 0.0025 * (k % 2), 0.045 + k * 0.004) for k in range(9)]
    lathe(tag + 'stub', [(0.034, 0.038), (0.026, 0.044)] + thread + [(0.014, 0.084), (0.0, 0.084)], 'metal', 20, g, closed=False, sharp=20)
    lathe(tag + 'upright', [(0.0, -W / 2 + 0.01), (0.050, -W / 2 + 0.01), (0.060, -0.060), (0.046, -0.030), (0.046, -0.014), (0.0, -0.014)], 'metal', 24, g, closed=False)
    # Caliper: a block bent round the back edge of the disc, bolted through, with its hose.
    verts, faces, n = [], [], 10
    prof = [(0.092, -0.044), (0.150, -0.050), (0.158, -0.036), (0.158, 0.030), (0.150, 0.044), (0.092, 0.038), (0.092, 0.016), (0.146, 0.016), (0.146, -0.022), (0.092, -0.022)]
    for k in range(n + 1):
        a = math.radians(148 + 64 * k / n)
        for q, y in prof: verts.append((q * math.cos(a), y, q * math.sin(a)))
    m = len(prof)
    for k in range(n):
        for j in range(m): faces.append((k * m + j, k * m + (j + 1) % m, (k + 1) * m + (j + 1) % m, (k + 1) * m + j))
    faces += [tuple(range(m)), tuple(n * m + j for j in range(m))]
    add(tag + 'caliper', verts, faces, 'lamp', group=g, bevel=0.003)
    for k in range(4):
        a = math.radians(158 + 44 * k / 3)
        lathe(tag + 'bolt', [(0.0, 0.050), (0.007, 0.049), (0.007, 0.040)], 'metal', 6, g, centre=(0.122 * math.cos(a), 0, 0.122 * math.sin(a)), closed=False)
brake('front', FRONT_R, FRONT_W)
brake('rear', REAR_R, REAR_W)

# --- UVs, occlusion, join, export --------------------------------------------
def project(ob):
    """Right side, left side and top strips of the livery sheet."""
    me = ob.data
    uv = me.uv_layers.new(name='UVMap')
    # A face goes with most of its neighbours, so that the seam between two strips runs clean instead of in teeth.
    kind = [0 if p.normal.z < -0.70 else 1 if p.normal.z > 0.70 else 2 if p.normal.y < 0 else 3 for p in me.polygons]
    if ob.name.startswith('pod'): kind = [1 if p.normal.z > 0.3 else k for p, k in zip(me.polygons, kind)]
    at = [[] for _ in me.vertices]
    for p in me.polygons:
        for v in p.vertices: at[v].append(p.index)
    for _ in range(6):
        new = list(kind)
        for p in me.polygons:
            votes = [0] * 4
            for v in p.vertices:
                for q in at[v]: votes[kind[q]] += 1 if q != p.index else 0
            best = max(range(4), key=lambda k: votes[k])
            if {best, kind[p.index]} != {2, 3} and votes[best] > votes[kind[p.index]] + 1: new[p.index] = best
        if new == kind: break
        kind = new
    plain = ob.name.startswith('mirrorpod')
    for p in me.polygons:
        for li in p.loop_indices:
            v = me.vertices[me.loops[li].vertex_index].co
            along = (v.x + 2.45) / 4.9
            if plain:  # too small for a pattern: one colour all round
                uv.data[li].uv = ((0.2 + 2.45) / 4.9, (0.6 + 1.1) / 2.2 * 0.5)
            elif kind[p.index] == 0:  # undersides take the colour of that station and none of the lettering
                uv.data[li].uv = (along, (1.03 + 1.1) / 2.2 * 0.5)
            elif kind[p.index] == 1:
                uv.data[li].uv = (along, (v.y + 1.1) / 2.2 * 0.5)
            elif kind[p.index] == 2:
                uv.data[li].uv = (along, 0.75 + v.z / 1.12 * 0.25)
            else:
                uv.data[li].uv = (1 - along, 0.5 + v.z / 1.12 * 0.25)

groups = {}
for ob in list(scene.objects):
    project(ob)
    groups.setdefault(ob['group'], []).append(ob)

def join(obs, name):
    for o in scene.objects: o.select_set(False)
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    with bpy.context.temp_override(active_object=obs[0], selected_editable_objects=obs, selected_objects=obs):
        bpy.ops.object.join()
    obs[0].name = name; obs[0].data.name = name
    return obs[0]
parts = {g: join(obs, g) for g, obs in groups.items()}

# Occlusion with the wheels in place, so the pods and arches darken as they should.
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = 48
stand = []
for g, xs, y0, r in (('wheel_front', FRONT_X, FRONT_Y, FRONT_R), ('wheel_rear', REAR_X, REAR_Y, REAR_R), ('brake_front', FRONT_X, FRONT_Y, FRONT_R), ('brake_rear', REAR_X, REAR_Y, REAR_R), ('disc_front', FRONT_X, FRONT_Y, FRONT_R), ('disc_rear', REAR_X, REAR_Y, REAR_R)):
    for s in (1, -1):
        c = parts[g].copy(); c.data = parts[g].data.copy(); scene.collection.objects.link(c)
        c.location = (xs, s * y0, r); c.rotation_euler = (0, 0, 0 if s > 0 else math.pi)
        stand.append(c)
    parts[g].hide_render = True
bpy.ops.mesh.primitive_plane_add(size=20); ground = bpy.context.object
world = bpy.data.worlds.new('w'); scene.world = world
world.light_settings.distance = 1.2
for ob in parts.values():
    ob.data.color_attributes.new('AO', 'FLOAT_COLOR', 'POINT')
    ob.data.color_attributes.active_color_index = 0
    if ob.name.startswith(('wheel', 'brake', 'disc')): ob.hide_render = False
    for o in scene.objects: o.select_set(False)
    ob.select_set(True); bpy.context.view_layer.objects.active = ob
    if ob.name.startswith(('wheel', 'brake', 'disc')): ground.hide_render = True
    bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
    ground.hide_render = False
    if ob.name.startswith(('wheel', 'brake', 'disc')): ob.hide_render = True

def tris(ob): return sum(len(p.vertices) - 2 for p in ob.data.polygons)
print('TRIS', {k: tris(v) for k, v in parts.items()})

if len(sys.argv) > 1 and sys.argv[1].endswith('.png'):
    world.use_nodes = True
    bg = world.node_tree.nodes['Background']
    hdr = os.environ.get('GP_HDR')
    if hdr:
        t = world.node_tree.nodes.new('ShaderNodeTexEnvironment'); t.image = bpy.data.images.load(hdr)
        world.node_tree.links.new(t.outputs[0], bg.inputs[0])
    g = bpy.data.materials.new('g'); g.use_nodes = True
    g.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.12, 0.12, 0.125, 1)
    ground.data.materials.append(g)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); scene.collection.objects.link(cam); scene.camera = cam
    scene.cycles.samples = 40; scene.cycles.use_denoising = False
    scene.render.resolution_x, scene.render.resolution_y = 960, 540
    scene.view_settings.view_transform = 'AgX'
    base = sys.argv[1][:-4]
    for k, (loc, at, lens) in enumerate([((4.6, 3.4, 1.25), (0.1, 0, 0.40), 50), ((-5.0, 2.6, 1.5), (-0.3, 0, 0.42), 50), ((0.2, 6.2, 0.7), (0, 0, 0.45), 50), ((1.2, 0.02, 6.4), (0, 0, 0), 45)]):
        cam.location = loc; cam.data.lens = lens
        cam.rotation_euler = (Vector(at) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
        scene.render.filepath = f'{base}{k}.png'
        bpy.ops.render.render(write_still=True)
    print('rendered')

# A light copy for the cars further away.
for o in stand: bpy.data.objects.remove(o)
bpy.data.objects.remove(ground)
for name in ('body', 'nose', 'tail', 'driver', 'lid', 'arms', 'wheel_front', 'wheel_rear'):
    src = parts[name]
    lo = src.copy(); lo.data = src.data.copy(); scene.collection.objects.link(lo)
    lo.name = name + '_far'; lo.data.name = lo.name
    m = lo.modifiers.new('d', 'DECIMATE'); m.ratio = {'body': 0.15, 'nose': 0.3, 'tail': 0.4}.get(name, 0.12)
    apply(lo); parts[lo.name] = lo
for o in scene.objects:
    o.hide_render = False
    o.select_set(True)
print('TRIS', {k: tris(v) for k, v in parts.items()})
os.makedirs(OUT, exist_ok=True)
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'car.glb'), export_format='GLB', use_selection=True, export_apply=True,
                          export_materials='EXPORT', export_vertex_color='ACTIVE', export_tangents=False, export_yup=True, export_animations=False)
print('SIZE', os.path.getsize(os.path.join(OUT, 'car.glb')))
