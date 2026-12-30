"""Models the Grand Prix car in Blender and writes src/games/grandprix/assets/car.glb.

Not in CI. Needs Blender as a Python module (`pip install bpy`, free, GPL) and scipy:

    python3 scripts/grandprix/car.py [render.png]

An original early-nineties single-seater: needle nose, wide front wing, fat
slicks, a tall airbox. Every part is lofted or revolved from the numbers below,
so a proportion is changed here and never by hand. Blender axes: +X forward,
+Y left, Z up; glTF turns that into the game's +X forward, +Z right.

Occlusion is baked by Cycles into the vertex colours. The paint is UV-mapped by
projection into three strips of one texture (right side, left side, top), which
`livery.ts` draws at run time for each team. Everything that is not paint carries
a pattern coordinate in its UVs instead, in metres unless its part says otherwise:
`cars.ts` weaves the carbon, scuffs the rubber and stitches the leather from it.
The driver's arms come from arms.py.
"""
import math, os, sys
import bpy, bmesh
import numpy as np
from mathutils import Vector
from scipy.interpolate import PchipInterpolator
import arms

LIMBS = arms.kept()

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
    'glove': ((0.05, 0.05, 0.055), 0, 0.8), 'suede': ((0.02, 0.02, 0.02), 0, 0.9), 'arm': ((0.02, 0.02, 0.022), 0, 0.35), 'cast': ((0.12, 0.12, 0.125), 0.6, 0.5),
    'pipe': ((0.3, 0.24, 0.2), 0.9, 0.35), 'rubber': ((0.02, 0.02, 0.02), 0, 0.7), 'web': ((0.03, 0.06, 0.3), 0, 0.7), 'print': ((0.02, 0.02, 0.02), 0.2, 0.4), 'core': ((0.1, 0.1, 0.1), 0.5, 0.5),
    'spoke': ((0.06, 0.06, 0.065), 0.5, 0.4), 'go': ((0.0, 0.3, 0.08), 0, 0.4), 'clear': ((0.1, 0.1, 0.1), 0, 0.05), 'alloy': ((0.7, 0.7, 0.72), 0.95, 0.25), 'shell': ((0.02, 0.02, 0.02), 0, 0.5), 'lining': ((0.03, 0.025, 0.02), 0, 0.5), 'disc': ((0.06, 0.06, 0.065), 0.4, 0.45), 'dash': ((0.01, 0.01, 0.01), 0, 0.3), 'white': ((0.8, 0.8, 0.8), 0, 0.5)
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

def add(name, verts, faces, mat, group='body', smooth=True, sharp=35, mirror=False, bevel=0, pat=None, segments=2):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    me.validate()
    ob = bpy.data.objects.new(name, me)
    scene.collection.objects.link(ob)
    me.materials.append(MATS[mat])
    ob['group'] = group
    if pat is not None:
        for k, n in enumerate(('pu', 'pv')): me.attributes.new(n, 'FLOAT', 'POINT').data.foreach_set('value', np.array([p[k] for p in pat], np.float32))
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
        m = ob.modifiers.new('b', 'BEVEL'); m.width = bevel; m.segments = segments; m.limit_method = 'ANGLE'; m.angle_limit = math.radians(40)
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

def cut(ob, table, n=28, steps=5, mat='dark'):
    c = loft('cut', table, mat, n=n, steps=steps)
    m = ob.modifiers.new('c', 'BOOLEAN'); m.object = c; m.operation = 'DIFFERENCE'; m.solver = 'EXACT'
    ob.data.materials.append(MATS[mat])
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

def lathe(name, prof, mat, n=40, group='body', centre=(0, 0, 0), closed=True, sharp=30, mirror=False, pat=None):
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
    return add(name, verts, faces, mat, group=group, sharp=sharp, mirror=mirror, pat=[pat(r, y) for _ in range(n) for r, y in prof] if pat else None)

def tiny(ob):
    """Too small for the copy that stands in for a distant car."""
    ob.data.attributes.new('tiny', 'FLOAT', 'FACE').data.foreach_set('value', np.ones(len(ob.data.polygons), np.float32))
    return ob

def curve(pts, per=5):
    """Through the points without corners."""
    P, out = [Vector(p) for p in pts], []
    for i in range(len(P) - 1):
        a, b, c, d = P[max(i - 1, 0)], P[i], P[i + 1], P[min(i + 2, len(P) - 1)]
        for q in range(per):
            u = q / per
            out.append(0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u ** 3))
    return out + [P[-1]]

def tube(name, pts, r, mat, n=10, group='body', mirror=False, per=3, caps=True, wall=0.0):
    """A round bar or hose along a curve; with a `wall`, open at the end and hollow for a way in."""
    path = curve(pts, per); rs = np.interp(np.linspace(0, 1, len(path)), np.linspace(0, 1, len(r)), r) if isinstance(r, (list, tuple)) else [r] * len(path)
    rows, run, s = [], 0, None
    for i, p in enumerate(path):
        d = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
        s = (d.cross(Vector((0, 0, 1))) if s is None and abs(d.z) < 0.9 else d.cross(Vector((0, 1, 0))) if s is None else s - d * s.dot(d)).normalized(); u = s.cross(d)
        run += (p - path[i - 1]).length if i else 0
        rows.append((p, s, u, rs[i], run))
    if wall: rows += [(p, s, u, r_ - wall, run_) for p, s, u, r_, run_ in rows[-1:-6:-1]]
    verts = [p + (s * math.cos(2 * math.pi * k / n) + u * math.sin(2 * math.pi * k / n)) * q for p, s, u, q, _ in rows for k in range(n)]
    faces = [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k) for i in range(len(rows) - 1) for k in range(n)]
    if wall: faces += [tuple((len(rows) - 1) * n + k for k in range(n))]
    if caps: faces += [tuple(range(n))] + [tuple((len(rows) - 1) * n + k for k in range(n))]
    ob = add(name, verts, faces, mat, group=group, mirror=mirror, pat=[(w, 2.0 if i >= len(path) else 0.5) for i, (*_, w) in enumerate(rows) for k in range(n)], sharp=60)
    return tiny(ob) if max(rs) < 0.012 else ob

def stud(name, at, axis, r, high, mat, n=8, group='body', mirror=False, dome=0.4):
    """A bolt head, a button, a knob: a short round thing standing on a surface."""
    d = Vector(axis).normalized(); s = d.orthogonal().normalized(); u = d.cross(s); at = Vector(at)
    rows = [(r, 0), (r, high * 0.75), (r * (1 - dome * 0.5), high), (r * 0.02, high * (1 + dome * 0.15))]
    verts = [at + d * h + (s * math.cos(2 * math.pi * k / n) + u * math.sin(2 * math.pi * k / n)) * q for q, h in rows for k in range(n)]
    faces = [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k) for i in range(3) for k in range(n)]
    return tiny(add(name, verts, faces, mat, group=group, mirror=mirror, sharp=45))

def panel(name, outline, place, thick, mat, group='body', bevel=0.0, mirror=False, pat=None, segments=2):
    """A flat shape of any outline: `place(a, b, t)` says where it is in the world."""
    n = len(outline)
    verts = [place(a, b, t) for t in (0, thick) for a, b in outline]
    faces = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(k, (k + 1) % n, (k + 1) % n + n, k + n) for k in range(n)]
    return add(name, verts, faces, mat, group=group, bevel=bevel, mirror=mirror, sharp=30, segments=segments, pat=[pat(a, b) for _ in (0, 1) for a, b in outline] if pat else None)

def rounded(outline, r, n=5):
    """The outline with its corners taken off; `r` for all, or one for each."""
    out = []
    for i, p in enumerate(outline):
        p = np.array(p, float); a = np.array(outline[i - 1], float); b = np.array(outline[(i + 1) % len(outline)], float); q = r[i] if isinstance(r, (list, tuple)) else r
        u, v = a - p, b - p; lu, lv = np.linalg.norm(u), np.linalg.norm(v); q = min(q, lu * 0.48, lv * 0.48)
        if q < 1e-5: out.append(tuple(p)); continue
        s, e = p + u / lu * q, p + v / lv * q
        for t in np.linspace(0, 1, n): out.append(tuple((1 - t) ** 2 * s + 2 * t * (1 - t) * p + t * t * e))
    return out

# --- the tub, from the needle nose to behind the driver ----------------------
tub = loft('tub', [
    (2.30, 0, 0.215, 0.028, 0.022, 0.020, 2.0), (2.27, 0, 0.222, 0.055, 0.036, 0.034, 2.1), (2.12, 0, 0.246, 0.088, 0.058, 0.055, 2.3),
    (1.80, 0, 0.290, 0.128, 0.092, 0.092, 2.6), (1.42, 0, 0.330, 0.172, 0.132, 0.150, 2.8), (1.00, 0, 0.360, 0.222, 0.178, 0.215, 3.0),
    (0.66, 0, 0.372, 0.262, 0.212, 0.255, 3.1), (0.35, 0, 0.378, 0.292, 0.228, 0.288, 3.1), (0.00, 0, 0.385, 0.312, 0.236, 0.310, 3.0),
    (-0.42, 0, 0.392, 0.318, 0.250, 0.320, 2.9), (-0.74, 0, 0.385, 0.292, 0.238, 0.310, 2.7),
    (-1.00, 0, 0.360, 0.205, 0.190, 0.280, 2.6), (-1.22, 0, 0.330, 0.140, 0.140, 0.210, 2.6)
], 'paint', n=40, steps=6)
cut(tub, [(0.60, 0, 0.62, 0.02, 0.12, 0.02, 2.2), (0.52, 0, 0.61, 0.13, 0.14, 0.08, 2.3), (0.36, 0, 0.60, 0.195, 0.16, 0.20, 2.5),
          (0.05, 0, 0.60, 0.224, 0.18, 0.36, 3.6), (-0.22, 0, 0.60, 0.217, 0.2, 0.36, 3.6), (-0.36, 0, 0.62, 0.17, 0.2, 0.16, 2.6)], n=40, mat='lining')

# Engine cover: the headrest rises into the airbox, then falls to the gearbox.
cover = loft('cover', [
    (-0.30, 0, 0.60, 0.125, 0.10, 0.18, 2.3), (-0.42, 0, 0.66, 0.135, 0.25, 0.25, 2.2), (-0.52, 0, 0.67, 0.150, 0.310, 0.28, 2.2),
    (-0.75, 0, 0.64, 0.172, 0.325, 0.30, 2.2), (-1.05, 0, 0.58, 0.168, 0.315, 0.26, 2.2), (-1.40, 0, 0.50, 0.140, 0.265, 0.17, 2.3),
    (-1.70, 0, 0.435, 0.108, 0.180, 0.085, 2.5), (-1.80, 0, 0.425, 0.096, 0.146, 0.069, 2.6)
], 'paint', n=40, steps=6)
cut(cover, [(-1.50, 0, 0.44, 0.055, 0.12, 0.045, 2.6), (-1.72, 0, 0.431, 0.098, 0.166, 0.074, 2.5), (-1.79, 0, 0.426, 0.091, 0.142, 0.063, 2.6), (-1.95, 0, 0.415, 0.080, 0.105, 0.055, 2.6)], n=32)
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
plate('fw_pylon', [(2.22, 0.12), (1.98, 0.125), (1.96, 0.22), (2.16, 0.22)], 0.055, 0.012, 'carbon', bevel=0.003)

# --- the tail, which is what the player looks at all day ----------------------
# Three planes between plates that are paint outside and bare carbon within.
wing('rw_main', -1.87, 0.795, 0.32, 0.492, 9, 'paint', 0.11, 0.09, 9, group='tail')
wing('rw_flap', -2.150, 0.858, 0.205, 0.492, 47, 'paint', 0.085, 0.07, 9, group='tail')
wing('rw_beam', -1.97, 0.400, 0.25, 0.492, 12, 'paint', 0.10, 0.08, 7)
wing('rw_beam2', -2.185, 0.462, 0.10, 0.492, 34, 'carbon', 0.09, 0.08, 7)
END = rounded([(-1.80, 0.315), (-1.80, 0.965), (-1.875, 1.040), (-2.400, 1.052), (-2.412, 0.640), (-2.330, 0.315)], [0.03, 0.05, 0.05, 0.045, 0.06, 0.05], 6)
plate('rw_end', END, 0.4995, 0.011, 'paint', bevel=0.003, group='tail')
inner = [(x + (0.006 if x < -2.1 else -0.006), z + (0.006 if z < 0.7 else -0.006)) for x, z in END]
plate('rw_in', inner, 0.4930, 0.003, 'carbon', bevel=0, group='tail')
# The gurney on the flap, folded from strip, and two fins that stop the planes fluttering.
slab('rw_lip', [(-2.2925, 0.490), (-2.2965, 0.490), (-2.2965, -0.490), (-2.2925, -0.490)], 1.002, 1.030, 'carbon', 0, group='tail')
for y in (0.0, 0.245):
    plate(f'rw_rib{y}', rounded([(-2.03, 0.776), (-2.20, 0.812), (-2.302, 0.985), (-2.292, 1.000), (-2.17, 0.868), (-2.10, 0.815)], 0.012, 3), y, 0.005, 'carbon', bevel=0, group='tail', mirror=y > 0)
# Swan necks from the gearbox, and the bolts through the plates.
plate('rw_post', rounded([(-1.885, 0.33), (-2.055, 0.33), (-2.03, 0.56), (-2.115, 0.792), (-1.955, 0.800), (-1.905, 0.56)], [0.0, 0.0, 0.10, 0.01, 0.01, 0.10], 6), 0.070, 0.013, 'carbon', bevel=0.004)
for x, z in ((-1.93, 0.788), (-2.03, 0.792), (-2.13, 0.812), (-2.20, 0.90), (-2.26, 0.965), (-2.02, 0.402), (-2.12, 0.412), (-2.22, 0.475)):
    stud(f'rw_bolt{x}{z}', (x, 0.5045, z), (0, 1, 0), 0.0050, 0.0012, 'alloy', 10, group='tail', mirror=True)

# Lips and slot supports on the front wing, so an edge catches the light.
for y in (0.32, 0.55):
    plate(f'fw_rib{y}', [(2.12, 0.075), (1.84, 0.13), (1.82, 0.26), (1.98, 0.21)], y, 0.006, 'carbon', bevel=0, group='nose')
# Winglets ahead of the rear wheels, and the plates that turn the air round the tyres.
plate('coke', rounded([(-0.96, 0.06), (-1.22, 0.06), (-1.20, 0.22), (-0.98, 0.30)], [0, 0, 0.05, 0.04]), 0.60, 0.008, 'carbon', bevel=0)
strut('winglet', (-0.92, 0.44, 0.45), (-1.02, 0.69, 0.47), 0.075, 0.007, 'carbon')
plate('winglet_end', rounded([(-0.85, 0.42), (-1.10, 0.44), (-1.10, 0.55), (-0.93, 0.52)], 0.03), 0.69, 0.008, 'carbon', bevel=0.002)

# The diffuser: three tunnels that sweep up from the flat floor, fenced from one another.
def sweep(t): return 0.052 + 0.205 * t ** 1.7
def tunnel(name, y0, y1, x0, x1, high, thick=0.006, n=14, bulge=0.0):
    verts, faces = [], []
    for i in range(n + 1):
        t = i / n; x = x0 + (x1 - x0) * t; z = 0.052 + (sweep(t) - 0.052) * high
        for k in range(5):
            u = k / 4; b = bulge * t * (1 - (2 * u - 1) ** 4)
            for q in (0, thick): verts.append((x, y0 + (y1 - y0) * u, z + b + q))
    at = lambda i, k, q: i * 10 + k * 2 + q
    for i in range(n):
        for k in range(4):
            faces += [(at(i, k, 0), at(i, k + 1, 0), at(i + 1, k + 1, 0), at(i + 1, k, 0)), (at(i, k, 1), at(i + 1, k, 1), at(i + 1, k + 1, 1), at(i, k + 1, 1))]
        faces += [(at(i, 0, 0), at(i + 1, 0, 0), at(i + 1, 0, 1), at(i, 0, 1)), (at(i, 4, 0), at(i, 4, 1), at(i + 1, 4, 1), at(i + 1, 4, 0))]
    faces += [tuple(at(n, k, 0) for k in range(5)) + tuple(at(n, k, 1) for k in range(4, -1, -1))]
    return add(name, verts, faces, 'carbon', mirror=y0 > 0, sharp=40)
tunnel('diff_mid', -0.150, 0.150, -1.42, -2.06, 1.0, bulge=0.012)
tunnel('diff_out', 0.158, 0.480, -1.50, -2.02, 0.80, bulge=0.010)
def fence(name, y, x0, x1, high, low=0.040):
    top = [(x0 + (x1 - x0) * t, 0.058 + (sweep(t) - 0.052) * high) for t in np.linspace(0, 1, 9)]
    plate(name, top + [(x1 + 0.012, low + 0.022), (x1 + 0.05, low), (x0, low)], y, 0.006, 'carbon', bevel=0)
fence('strake1', 0.154, -1.44, -2.07, 1.03); fence('strake2', 0.262, -1.60, -2.02, 0.80); fence('strake3', 0.370, -1.60, -2.02, 0.80); fence('strake4', 0.480, -1.46, -2.03, 0.86)
slab('diff_lip', [(-2.018, 0.480), (-2.024, 0.480), (-2.024, 0.158), (-2.018, 0.158)], 0.212, 0.240, 'carbon', 0); slab('diff_lip2', [(-2.018, -0.158), (-2.024, -0.158), (-2.024, -0.480), (-2.018, -0.480)], 0.212, 0.240, 'carbon', 0)
for y in (0.30, 0.44): strut(f'diff_stay{y}', (-1.98, y, 0.222), (-1.80, y * 0.55, 0.325), 0.006, 0.004, 'arm')

# --- gearbox, exhausts, lamp -------------------------------------------------
# A magnesium casting: bell housing, a ribbed main case, the differential across it, an end cover with its studs.
loft('bell', [(-1.20, 0, 0.27, 0.150, 0.125, 0.150, 3.2), (-1.34, 0, 0.27, 0.150, 0.125, 0.150, 3.2), (-1.36, 0, 0.27, 0.118, 0.100, 0.125, 3.2), (-1.50, 0, 0.27, 0.100, 0.092, 0.115, 3.2)], 'cast', n=32, steps=2)
loft('gearbox', [(-1.44, 0, 0.27, 0.100, 0.098, 0.112, 3.6), (-1.80, 0, 0.275, 0.088, 0.088, 0.095, 3.6), (-1.985, 0, 0.285, 0.080, 0.080, 0.080, 3.6)], 'cast', n=32, steps=3)
for x, grow in ((-1.505, 0.012), (-1.60, 0.006), (-1.695, 0.006), (-1.79, 0.006), (-1.90, 0.010), (-1.975, 0.014)):
    t = (x + 1.44) / -0.545; hw, up, dn = 0.100 - 0.020 * t, 0.098 - 0.018 * t, 0.112 - 0.032 * t; zc = 0.27 + 0.015 * t
    w = 0.010 if grow > 0.007 else 0.004
    loft(f'web{x}', [(x - w, 0, zc, hw + grow, up + grow, dn + grow, 3.6), (x + w, 0, zc, hw + grow, up + grow, dn + grow, 3.6)], 'cast', n=32, steps=1)
for k in range(10):
    a = 2 * math.pi * (k + 0.5) / 10; q = 2 / 3.6
    stud(f'case{k}', (-1.985, 0.0865 * math.copysign(abs(math.cos(a)) ** q, math.cos(a)), 0.285 + 0.0865 * math.copysign(abs(math.sin(a)) ** q, math.sin(a))), (-1, 0, 0), 0.0065, 0.010, 'alloy', 6)
lathe('diff', [(0.001, 0.150), (0.050, 0.150), (0.054, 0.142), (0.054, 0.120), (0.078, 0.112), (0.088, 0.100), (0.088, 0.060), (0.001, 0.060)], 'cast', 28, centre=(REAR_X, 0, 0.300), closed=False, mirror=True)
for k in range(8):
    a = 2 * math.pi * k / 8
    stud(f'diffbolt{k}', (REAR_X + 0.069 * math.cos(a), 0.1145, 0.300 + 0.069 * math.sin(a)), (0, 1, 0), 0.0055, 0.008, 'alloy', 6, mirror=True)
# The crash structure on the end of it, and the rain light: four bars in a frame.
loft('crash', [(-1.99, 0, 0.292, 0.070, 0.066, 0.066, 4.0), (-2.20, 0, 0.300, 0.060, 0.056, 0.056, 4.0), (-2.345, 0, 0.305, 0.055, 0.052, 0.052, 4.0), (-2.352, 0, 0.305, 0.052, 0.049, 0.049, 4.0)], 'carbon', n=36, steps=2)
panel('lampbox', rounded([(-0.046, 0.262), (0.046, 0.262), (0.046, 0.348), (-0.046, 0.348)], 0.008, 4), lambda a, b, t: (-2.350 - t, a, b), 0.013, 'shell', bevel=0.002)
for j in range(4):
    panel(f'lamp{j}', rounded([(-0.038, 0.2695 + j * 0.0185), (0.038, 0.2695 + j * 0.0185), (0.038, 0.2850 + j * 0.0185), (-0.038, 0.2850 + j * 0.0185)], 0.003, 3), lambda a, b, t: (-2.360 - t, a, b), 0.008, 'lamp', bevel=0.0025)
tube('tow', [(-2.28, 0.030, 0.352), (-2.315, 0.030, 0.386), (-2.335, 0.0, 0.396), (-2.315, -0.030, 0.386), (-2.28, -0.030, 0.352)], 0.0055, 'nut', 8)
# What shows between the wheels: rockers and dampers on top, the shift rod, hoses, a catch tank, the starter's socket.
for y in (1, -1):
    tube(f'damper{y}', [(-1.40, 0.046 * y, 0.415), (-1.56, 0.052 * y, 0.400)], 0.021, 'alloy', 14, per=2)
    tube(f'spring{y}', [(-1.56 + 0.0055 * k * -1, 0.052 * y + 0.021 * math.cos(k * 1.05), 0.400 - 0.0007 * k + 0.021 * math.sin(k * 1.05)) for k in range(30)], 0.0036, 'nut', 5, per=1)
    tube(f'rodend{y}', [(-1.56, 0.052 * y, 0.400), (-1.745, 0.060 * y, 0.382)], 0.0075, 'alloy', 8, per=1)
    plate(f'rocker{y}', rounded([(-1.725, 0.362), (-1.765, 0.362), (-1.775, 0.398), (-1.715, 0.398)], 0.012, 4), 0.082 * y, 0.010, 'alloy', bevel=0.002, mirror=False)
tube('shift', [(-1.30, -0.020, 0.395), (-1.60, -0.026, 0.378), (-1.86, -0.030, 0.372), (-1.93, -0.030, 0.345)], 0.006, 'alloy', 8)
tube('hose1', [(-1.40, 0.10, 0.36), (-1.55, 0.125, 0.385), (-1.72, 0.115, 0.375), (-1.80, 0.090, 0.330)], 0.0085, 'rubber', 8)
tube('hose2', [(-1.42, -0.11, 0.35), (-1.60, -0.130, 0.372), (-1.78, -0.110, 0.345), (-1.84, -0.082, 0.300)], 0.0065, 'web', 8)
tube('loom', [(-1.62, 0.07, 0.36), (-1.86, 0.095, 0.350), (-2.05, 0.078, 0.330), (-2.30, 0.056, 0.318), (-2.35, 0.040, 0.315)], 0.0042, 'rubber', 6)
plate('rduct', rounded([(REAR_X + 0.215, 0.275), (REAR_X + 0.03, 0.215), (REAR_X - 0.09, 0.27), (REAR_X - 0.06, 0.45), (REAR_X + 0.19, 0.47)], 0.03), REAR_Y - 0.25, 0.05, 'carbon', bevel=0.010)
# On top: the camera, the aerials.
loft('camera', [(-0.60, 0, 0.995, 0.020, 0.014, 0.02, 2.4), (-0.66, 0, 1.005, 0.046, 0.024, 0.03, 3), (-0.80, 0, 0.998, 0.040, 0.020, 0.03, 3), (-0.86, 0, 0.985, 0.020, 0.010, 0.02, 2.4)], 'shell', n=28, steps=4)
stud('lens', (-0.605, 0, 0.998), (1, 0, 0.1), 0.011, 0.006, 'visor', 14)
strut('aerial', (0.86, 0.0, 0.54), (0.80, 0.0, 0.68), 0.006, 0.003, 'shell', mirror=False)
strut('aerial2', (1.22, 0.05, 0.475), (1.19, 0.05, 0.56), 0.004, 0.003, 'shell', mirror=False)
# The radiators, inside the mouths.
add('core', [(0.16, 0.33, 0.125), (0.16, 0.61, 0.125), (0.09, 0.61, 0.43), (0.09, 0.33, 0.43)], [(0, 1, 2, 3)], 'core', mirror=True)
# Four pipes gathered into one on each side, blued by the heat and open at the end.
tube('tailpipe', [(-1.30, 0.225, 0.300), (-1.46, 0.252, 0.330), (-1.64, 0.272, 0.352), (-1.86, 0.284, 0.376)], [0.050, 0.047, 0.043, 0.041], 'pipe', 20, mirror=True, per=6, wall=0.0028, caps=False)
for k, (a, b) in enumerate(((0.05, 0.03), (0.05, -0.028), (-0.02, 0.055), (-0.02, -0.052))):
    tube(f'primary{k}', [(-1.00, 0.170 + a * 0.6, 0.295 + b * 1.2), (-1.16, 0.205 + a, 0.300 + b * 1.1), (-1.33, 0.232 + a * 0.45, 0.306 + b * 0.55), (-1.42, 0.245 + a * 0.2, 0.324 + b * 0.25)], 0.021, 'pipe', 10, mirror=True, per=3)
tube('clamp', [(-1.452, 0.251, 0.3285), (-1.470, 0.2535, 0.3318)], 0.0505, 'alloy', 20, mirror=True, per=1)

# --- cockpit -----------------------------------------------------------------
# The edge of the opening: the carbon turned over and trimmed, a rubber bead on it, and foam where the shoulders rub.
def brim(a, inset=0.0):
    c, s = math.cos(a), math.sin(a)
    cx, cy = 0.115 + (0.475 - inset) * math.copysign(abs(c) ** 0.8, c), (0.222 - inset) * math.copysign(abs(s) ** 0.78, s)
    return cx, cy, 0.602 + 0.012 * (1 - abs(cy) / 0.222) - 0.012 * max(0, cx) + 0.03 * max(0, min(1, (-0.12 - cx) / 0.12))
prof = [(0.020, -0.022), (0.019, -0.004), (0.013, 0.007), (0.002, 0.0115), (-0.009, 0.009), (-0.0145, 0.001), (-0.0155, -0.014), (-0.0150, -0.040)]
verts, faces, pat, n, m = [], [], [], 96, len(prof); run = 0; last = None
for k in range(n + 1):
    a = 2 * math.pi * k / n; cx, cy, z = brim(a); q0, q1 = Vector(brim(a - 0.01)), Vector(brim(a + 0.01)); d = (q1 - q0).normalized(); out = Vector((d.y, -d.x, 0)).normalized()
    p = Vector((cx, cy, z)); run += (p - last).length if last else 0; last = p
    for o, h in prof: verts.append(p + out * o + Vector((0, 0, h))); pat.append((run, o * 1.2 - h))
for k in range(n):
    for j in range(m - 1): faces.append((k * m + j, k * m + j + 1, (k + 1) * m + j + 1, (k + 1) * m + j))
add('rim', verts, faces, 'carbon', pat=pat, sharp=60)
bead = [Vector(brim(2 * math.pi * k / 72)) + Vector((0, 0, 0.0118)) for k in range(73)]
tube('bead', bead, 0.0034, 'rubber', 5, per=1, caps=False)
# The screen: perspex bent round the front of the opening, with a trimmed top edge and its row of fasteners.
def pane(v, k, n):
    a = math.radians(-74 + 148 * k / n); c = math.cos(a); high = max(0.0, (c - 0.27) / 0.73) ** 0.55
    return (0.118 + (0.462 - 0.105 * v * high) * c ** 0.86, (0.219 - 0.022 * v * high) * math.sin(a), 0.611 + 0.082 * v * high)
verts, faces, n = [], [], 36
for j in range(7):
    for k in range(n + 1): verts.append(pane(j / 6, k, n))
for j in range(6):
    for k in range(n):
        a = j * (n + 1) + k
        faces.append((a, a + 1, a + n + 2, a + n + 1))
add('screen', verts, faces, 'clear', group='clear')
tube('screenedge', [pane(1, k, n) for k in range(n + 1)], 0.0021, 'rubber', 6, per=1)
for k in range(3, n - 2, 5):
    p, q = Vector(pane(0.10, k, n)), Vector(pane(0.10, k, n)) - Vector((0.118, 0, 0.611)); stud(f'screenbolt{k}', p, (q.x, q.y, 0.05), 0.0042, 0.0028, 'alloy', 8)
# The instruments: a moulded box on two carbon brackets, a bezel round the liquid crystal the game draws, lamps and switches beside it.
FX, FZ, LEAN = 0.4665, 0.592, math.radians(9)
def facia(a, b, t=0.0):  # across, up, and out towards the driver
    return (FX + b * math.sin(LEAN) - t * math.cos(LEAN), a, FZ + b * math.cos(LEAN) + t * math.sin(LEAN))
face = rounded([(-0.142, -0.036), (-0.118, -0.046), (0.118, -0.046), (0.142, -0.036), (0.138, 0.020), (0.104, 0.043), (-0.104, 0.043), (-0.138, 0.020)], 0.014, 5)
panel('dashbox', face, lambda a, b, t: facia(a * (1 - 0.10 * (t < -0.02)), b * (1 - 0.12 * (t < -0.02)), t), -0.055, 'shell', bevel=0.004, segments=3)
W2, H2 = 0.098, 0.0355
hole = rounded([(-W2 - 0.001, -H2 - 0.001), (W2 + 0.001, -H2 - 0.001), (W2 + 0.001, H2 + 0.001), (-W2 - 0.001, H2 + 0.001)], 0.004, 4)
rim2 = rounded([(-W2 - 0.007, -H2 - 0.006), (W2 + 0.007, -H2 - 0.006), (W2 + 0.007, H2 + 0.006), (-W2 - 0.007, H2 + 0.006)], 0.009, 4)
m = len(hole); verts = [facia(a, b, t) for ring_, t in ((rim2, 0.0), (rim2, 0.0042), (hole, 0.0050), (hole, 0.0008)) for a, b in ring_]
add('bezel', verts, [(i * m + k, i * m + (k + 1) % m, (i + 1) * m + (k + 1) % m, (i + 1) * m + k) for i in range(3) for k in range(m)], 'shell', sharp=25)
add('dash', [facia(W2 * a, H2 * b, 0.0012) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))], [(0, 1, 2, 3)], 'dash')
for sy in (1, -1):
    for k, (b, mat) in enumerate(((0.012, 'lamp' if sy > 0 else 'nut'), (-0.008, 'go' if sy > 0 else 'lamp'))):
        n_ = Vector(facia(0, 0, 1)) - Vector(facia(0, 0, 0))
        stud(f'lampring{sy}{k}', facia(sy * 0.121, b, 0), n_, 0.0072, 0.0035, 'alloy', 12); stud(f'warn{sy}{k}', facia(sy * 0.121, b, 0.002), n_, 0.0052, 0.0045, mat, 12, dome=0.8)
    stud(f'togglebase{sy}', facia(sy * 0.119, -0.029, 0), n_, 0.0058, 0.004, 'alloy', 6); tube(f'toggle{sy}', [facia(sy * 0.119, -0.029, 0.003), facia(sy * 0.119, -0.021, 0.017)], [0.0022, 0.0034], 'alloy', 8, per=1)
    plate(f'dashstay{sy}', rounded([(FX + 0.035, 0.560), (FX - 0.012, 0.556), (FX - 0.004, 0.500), (FX + 0.030, 0.500)], 0.008), 0.100 * sy, 0.005, 'carbon', bevel=0, mirror=False)
tube('dashloom', [(FX + 0.03, 0.05, 0.56), (FX + 0.02, 0.09, 0.525), (FX - 0.05, 0.150, 0.500), (0.20, 0.196, 0.500), (-0.05, 0.200, 0.49)], 0.0055, 'rubber', 8)
tube('dashloom2', [(FX + 0.03, -0.05, 0.56), (FX + 0.01, -0.10, 0.52), (FX - 0.10, -0.165, 0.505), (0.10, -0.202, 0.47)], 0.0045, 'rubber', 8)
# On the right the gear lever, on the left the brake balance; the extinguisher's and the ignition's pulls under the lip.
plate('gate', rounded([(0.435, 0.455), (0.325, 0.455), (0.325, 0.495), (0.435, 0.495)], 0.010), -0.2085, 0.006, 'alloy', bevel=0.0015, mirror=False)
tube('lever', [(0.375, -0.203, 0.475), (0.380, -0.196, 0.498), (0.385, -0.188, 0.525)], [0.0062, 0.0052], 'carbon', 10)
def ball(name, at, r, mat, group='body', squash=1.0):
    vs, fs, nu, nv = [], [], 16, 10
    for j in range(nv + 1):
        b = math.pi * j / nv - math.pi / 2
        for k in range(nu): a = 2 * math.pi * k / nu; vs.append((at[0] + r * math.cos(b) * math.cos(a), at[1] + r * math.cos(b) * math.sin(a), at[2] + r * squash * math.sin(b)))
    for j in range(nv):
        for k in range(nu): fs.append((j * nu + k, j * nu + (k + 1) % nu, (j + 1) * nu + (k + 1) % nu, (j + 1) * nu + k))
    return add(name, vs, fs, mat, group=group)
# Ahead of the hand, so that no lock of the wheel takes the glove through it.
ball('knob', (0.3865, -0.187, 0.531), 0.0140, 'alloy', squash=1.15)
stud('balance', (0.400, 0.204, 0.530), (0, -1, 0.15), 0.0165, 0.016, 'alloy', 18, dome=0.2); stud('balance2', (0.400, 0.2065, 0.530), (0, -1, 0.15), 0.021, 0.006, 'shell', 18)
for k in range(4):
    stud(f'switchbase{k}', (0.432 - 0.019 * k, 0.2035, 0.580), (0, -1, 0.25), 0.0052, 0.004, 'alloy', 6); tube(f'switch{k}', [(0.432 - 0.019 * k, 0.200, 0.581), (0.432 - 0.019 * k, 0.188, 0.590 if k % 2 else 0.578)], [0.0019, 0.0030], 'alloy', 8, per=1)
tube('pull', [(0.395, -0.196, 0.588), (0.372, -0.182, 0.592), (0.360, -0.190, 0.578), (0.372, -0.200, 0.572), (0.395, -0.196, 0.588)], 0.0034, 'lamp', 8)
# The knees go up beside the column: through the wheel there is somebody in there.
for sy in (1, -1): tube(f'leg{sy}', [(-0.05, 0.085 * sy, 0.290), (0.16, 0.105 * sy, 0.350), (0.36, 0.108 * sy, 0.392), (0.46, 0.100 * sy, 0.395), (0.66, 0.075 * sy, 0.330)], [0.085, 0.080, 0.066, 0.062, 0.050], 'suit', 14, group='driver', per=4)
# Foam behind the helmet.
loft('headrest', [(-0.262, 0, 0.690, 0.070, 0.075, 0.070, 4), (-0.270, 0, 0.690, 0.086, 0.090, 0.085, 4), (-0.315, 0, 0.690, 0.092, 0.095, 0.090, 4)], 'pad', n=28, steps=2)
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
from mathutils.bvhtree import BVHTree
def skin(*names):
    """Where the arms meet the car: everything named, as one thing to be hit by a line."""
    vs, fs = [], []
    for ob in scene.objects:
        if ob.name.startswith(names):
            o = len(vs); vs += [ob.matrix_world @ v.co for v in ob.data.vertices]; fs += [[o + q for q in p.vertices] for p in ob.data.polygons]
    return BVHTree.FromPolygons(vs, fs)
SKIN = {'f': skin('tub'), 'r': skin('gearbox', 'bell', 'web', 'diff')}
def link(name, a, b, w, t, mat, n=8):
    """An arm that goes in through the skin, with a gaiter where it does, or ends in a ball if there is nothing there."""
    a, b = Vector(a), Vector(b); d = (a - b).normalized()
    at, normal, *_ = SKIN[name[0]].ray_cast(b, d, (a - b).length + 0.06)
    if at:
        strut(name, at + d * 0.03, b, w, t, mat, n=n)
        stud(name + 'gaiter', at - normal * 0.004, normal, w * 1.45, 0.0085, 'rubber', 10, mirror=True, dome=0.7)
        if name[0] == 'r': stud(name + 'lug', at - normal * 0.004, normal, w * 1.15, 0.026, 'cast', 12, mirror=True, dome=0.5)
    else:
        strut(name, a, b, w, t, mat, n=n); print('NO SKIN', name)
for tag, x, y, body_y, r in (('f', FRONT_X, FRONT_Y - FRONT_W / 2 + 0.03, 0.11, FRONT_R), ('r', REAR_X, REAR_Y - REAR_W / 2 + 0.04, 0.06, REAR_R)):
    lift = 0.0 if tag == 'f' else -0.02
    link(tag + 'lowA', (x + 0.24, body_y, 0.205 + lift), (x + 0.01, y, 0.165), 0.0195, 0.0085, 'arm')
    link(tag + 'lowB', (x - 0.24, body_y, 0.205 + lift), (x - 0.01, y, 0.165), 0.0195, 0.0085, 'arm')
    link(tag + 'upA', (x + 0.20, body_y + 0.01, 0.395 + lift), (x + 0.01, y, 0.455), 0.0170, 0.0075, 'arm')
    link(tag + 'upB', (x - 0.20, body_y + 0.01, 0.395 + lift), (x - 0.01, y, 0.455), 0.0170, 0.0075, 'arm')
    link(tag + 'push', (x + 0.03, body_y, 0.44 + lift), (x, y, 0.19), 0.0115, 0.0095, 'arm', n=12)
    link(tag + 'toe', (x + (0.13 if tag == 'f' else -0.16), body_y, 0.30), (x + (0.12 if tag == 'f' else -0.13), y, 0.30), 0.0105, 0.0080, 'arm')
tube('shaft', [(REAR_X, 0.10, 0.300), (REAR_X, REAR_Y - 0.14, REAR_R)], 0.0165, 'alloy', 16, mirror=True, per=1)
for y0, y1, z0, z1 in ((0.150, 0.215, 0.302, 0.307), (REAR_Y - 0.215, REAR_Y - 0.155, 0.324, 0.330)):  # the boots on its joints
    out = y0 < 0.3; tube(f'boot{y0}', [(REAR_X, y0 + (y1 - y0) * k / 10, z0 + (z1 - z0) * k / 10) for k in range(11)], [(0.044 - 0.0022 * k if out else 0.022 + 0.0022 * k) + 0.0022 * (-1) ** k for k in range(11)], 'rubber', 14, mirror=True, per=1)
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
    add('belt', verts, faces, 'web', group='driver', mirror=True, pat=[(i * 0.075, dy) for i in range(len(path)) for dy in (-0.024, 0.024, 0.024, -0.024)])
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
# The player's arms are moved by the game to follow the wheel, so they come with their weights; everyone else's hold still.
def reach(name, group, ratio=1.0):
    for sy in (1, -1):
        for i, p in enumerate(LIMBS['parts']):
            v = p['v'] * [1, sy, 1]
            ob = add(f'{name}{sy}{i}', v, [f[::sy] for f in p['f']], p['name'], group=group, pat=[tuple(q) for q in p['pat']], sharp=180)
            # Welding may have dropped a vertex, so the weights are looked up by place.
            from scipy.spatial import cKDTree
            at = np.empty(len(ob.data.vertices) * 3); ob.data.vertices.foreach_get('co', at); k = cKDTree(v).query(at.reshape(-1, 3))[1]
            for key in ('pu', 'pv'): ob.data.attributes[key].data.foreach_set('value', p['pat'][k, 0 if key == 'pu' else 1].astype(np.float32))
            if group == 'reach': ob.data.attributes.new('_ARM', 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', p['w'][k][:, [0, 2, 3]].astype(np.float32).ravel())  # the near forearm is what is left
            m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = ratio; apply(ob)
            ob.data.set_sharp_from_angle(angle=math.pi)
reach('arm', 'arms', 0.11)
reach('reach', 'reach', 0.34)

# The wheel turns, so it is an object of its own. Suede over a flat carbon-and-alloy spider, stitched on the inside.
WX, WZ = arms.HUB[0], arms.HUB[2]
def wheelspace(y, z, x=0.0):  # across, up its face, and away from the driver
    t = arms.TILT
    return (WX + z * math.sin(t) + x * math.cos(t), y, WZ + z * math.cos(t) - x * math.sin(t))
RIMR, FAT = arms.RIM, arms.THICK - 0.0006
verts, faces, pat, n, seg = [], [], [], 96, 14
for k in range(n + 1):
    a = 2 * math.pi * k / n
    # A little oval in section, and fuller where the thumbs go.
    f = FAT * (1 + 0.05 * math.exp(-((abs(abs(a - math.pi) - math.pi / 2) - math.pi / 2 + 0.35) / 0.2) ** 2))
    for j in range(seg):
        b = 2 * math.pi * j / seg; q = RIMR + f * math.cos(b)
        verts.append(wheelspace(q * math.cos(a), q * math.sin(a), f * 1.06 * math.sin(b))); pat.append((RIMR * a, (b + math.pi) % (2 * math.pi) - math.pi))
for k in range(n):
    for j in range(seg): faces.append((k * seg + j, k * seg + (j + 1) % seg, (k + 1) * seg + (j + 1) % seg, (k + 1) * seg + j))
add('wheelrim', verts, faces, 'suede', group='steer', pat=pat)
for a0 in (0, 180, 270):  # where the leather runs down the spokes
    a = math.radians(a0); c, s = math.cos(a), math.sin(a); verts, pat, rows = [], [], []
    for r_, w, t in ((RIMR - 0.004, 0.0300, 0.0100), (RIMR - 0.014, 0.0220, 0.0088), (RIMR - 0.026, 0.0185, 0.0072), (0.088, 0.0180, 0.0062), (0.086, 0.0170, 0.0050)):
        for j in range(20):
            b = 2 * math.pi * j / 20; u = w * math.copysign(abs(math.cos(b)) ** 0.55, math.cos(b)); v = t * math.copysign(abs(math.sin(b)) ** 0.8, math.sin(b))
            verts.append(wheelspace(r_ * c - u * s, r_ * s + u * c, v)); pat.append((r_, 2.0))
    faces = [(i * 20 + j, i * 20 + (j + 1) % 20, (i + 1) * 20 + (j + 1) % 20, (i + 1) * 20 + j) for i in range(4) for j in range(20)] + [tuple(range(80, 100))]
    add(f'spokewrap{a0}', verts, faces, 'suede', group='steer', pat=pat)
tee = rounded([(-0.094, 0.0135), (-0.066, 0.0135), (-0.056, 0.036), (0.056, 0.036), (0.066, 0.0135), (0.094, 0.0135), (0.094, -0.0135), (0.066, -0.0135), (0.030, -0.034), (0.0140, -0.062), (0.0140, -0.094), (-0.0140, -0.094), (-0.0140, -0.062), (-0.030, -0.034), (-0.066, -0.0135), (-0.094, -0.0135)],
              [0, 0.012, 0.008, 0.008, 0.012, 0, 0, 0.014, 0.02, 0.012, 0, 0, 0.012, 0.02, 0.014, 0], 5)
panel('spider', tee, lambda a, b, t: wheelspace(a, b, -0.0030 + t), 0.005, 'print', group='steer', bevel=0.0009, pat=lambda a, b: (a, b))
back = tuple(np.array(wheelspace(0, 0, -1)) - np.array(wheelspace(0, 0, 0)))
for y, z in ((-0.048, 0.029), (0.048, 0.029), (-0.060, 0.0), (0.060, 0.0), (0.0, -0.079), (-0.0225, -0.036), (0.0225, -0.036)):
    stud(f'screw{y}{z}', wheelspace(y, z, -0.0028), back, 0.0036, 0.0022, 'alloy', 10, group='steer', dome=0.7)
for k, (y, z, mat, r_) in enumerate(((-0.044, 0.0125, 'lamp', 0.0072), (0.044, 0.0125, 'go', 0.0072), (-0.0335, -0.0175, 'nut', 0.0062), (0.0335, -0.0175, 'stripe', 0.0062))):
    stud(f'collar{k}', wheelspace(y, z, -0.0028), back, r_ + 0.0026, 0.0040, 'alloy', 18, group='steer', dome=0.3); stud(f'button{k}', wheelspace(y, z, -0.0050), back, r_, 0.0062, mat, 18, group='steer', dome=0.35)
stud('radio', wheelspace(0, -0.0545, -0.0028), back, 0.0060, 0.0040, 'alloy', 6, group='steer'); tube('radio2', [wheelspace(0, -0.0545, -0.005), wheelspace(0.003, -0.049, -0.019)], [0.0022, 0.0034], 'alloy', 8, group='steer', per=1)
stud('badge', wheelspace(0, 0.004, -0.0028), back, 0.0225, 0.0022, 'print', 40, group='steer', dome=0.05)
me = bpy.data.objects['badge'].data
for n_ in ('pu', 'pv'): me.attributes.new(n_, 'FLOAT', 'POINT')
for i, p in enumerate(me.vertices):
    q = np.array(p.co) - np.array(wheelspace(0, 0, 0)); me.attributes['pu'].data[i].value = q[1] + 1.0; me.attributes['pv'].data[i].value = q @ arms.U
# The quick release behind it: a splined boss, a sprung collar, the column down to the bulkhead.
def axial(name, rows, mat, n=24):
    verts = [wheelspace(r_ * math.cos(2 * math.pi * k / n), r_ * math.sin(2 * math.pi * k / n), x) for x, r_ in rows for k in range(n)]
    add(name, verts, [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k) for i in range(len(rows) - 1) for k in range(n)] + [tuple(range(n)), tuple((len(rows) - 1) * n + k for k in range(n))], mat, group='steer', sharp=25)
axial('boss', [(0.002, 0.030), (0.010, 0.030), (0.012, 0.024), (0.022, 0.024)], 'alloy')
axial('release', [(0.020, 0.028), (0.022, 0.030), (0.034, 0.030), (0.036, 0.028)], 'web')
axial('column', [(0.034, 0.0135), (0.26, 0.0135)], 'arm', 16)

# --- wheels, built at the origin and placed by the game ----------------------
# Outer face towards +Y. The letters stand on the straight part of the sidewall: SIDE is shared with sidewall() in gl/cars.ts.
def tyre(tag, R, W, group):
    h, rim_r = W / 2, 0.178
    # A slick: flat across, square shoulders worn round, a sidewall that swells a little and tucks in to the bead.
    half = [(0.0, R), (0.50, R - 0.0004), (0.74, R - 0.0016), (0.86, R - 0.0046), (0.925, R - 0.0096), (0.965, R - 0.0175), (0.990, R - 0.029), (1.004, R - 0.044), (1.010, R - 0.060), (1.000, 0.212), (0.985, 0.200), (0.955, 0.190), (0.915, 0.1835), (0.890, 0.1790)]
    prof = [(r, -h * y) for y, r in half[::-1]] + [(r, h * y) for y, r in half[1:]] + [(rim_r - 0.010, h * 0.80), (rim_r - 0.010, -h * 0.80)]
    lathe(tag + 'tyre', prof, 'tyre', 64, group, sharp=60, pat=lambda r, y: (y / h, R - r))
    # A deep barrel in two halves with a rolled flange, the well showing its bolts.
    f = h * 0.915
    lathe(tag + 'barrel', [(rim_r + 0.0035, -f), (rim_r + 0.0045, f - 0.004), (rim_r + 0.0010, f + 0.001), (rim_r - 0.0050, f), (rim_r - 0.0080, f - 0.007), (rim_r - 0.0085, f - 0.022), (rim_r - 0.0150, f - 0.030), (rim_r - 0.0190, f - 0.060), (rim_r - 0.0230, 0.012), (rim_r - 0.0180, 0.004), (rim_r - 0.0180, -0.03), (rim_r - 0.0100, -h * 0.62), (rim_r - 0.0060, -f + 0.004)], 'rim', 48, group, sharp=32)
    face = min(h * 0.50, 0.095)
    # Six spokes, broad at the root and the rim and waisted between, each with a raised spine.
    vs, fs, N, wide = [], [], 6, [(0.036, 0.0185, 0.012), (0.050, 0.0200, 0.010), (0.066, 0.0165, 0.004), (0.085, 0.0145, 0.000), (0.105, 0.0145, 0.002), (0.125, 0.0170, 0.009), (0.142, 0.0230, 0.018), (0.1535, 0.0330, 0.026), (0.1600, 0.0480, 0.030)]
    f_ = [PchipInterpolator([w[0] for w in wide], [w[k] for w in wide]) for k in (1, 2)]
    for s_ in range(N):
        a0 = 2 * math.pi * s_ / N; c, q = math.cos(a0), math.sin(a0); base = len(vs); rows = np.linspace(0.036, 0.1600, 12)
        for r in rows:
            w, y = float(f_[0](r)), face + float(f_[1](r)); deep = 0.030 - 0.010 * (r - 0.036) / 0.124
            for u, dy in ((-1, -deep), (-1, -0.0065), (-0.86, -0.0016), (-0.40, 0.0), (0, 0.0022), (0.40, 0.0), (0.86, -0.0016), (1, -0.0065), (1, -deep)):
                rr = math.sqrt(max(r * r - (u * w) ** 2, 1e-6)) if r > 0.14 else r
                vs.append((rr * c - u * w * q, y + dy, rr * q + u * w * c))
        for i in range(11):
            for k in range(9): fs.append((base + i * 9 + k, base + i * 9 + (k + 1) % 9, base + (i + 1) * 9 + (k + 1) % 9, base + (i + 1) * 9 + k))
    add(tag + 'spokes', vs, fs, 'spoke', group=group, sharp=28)
    lathe(tag + 'centre', [(0.0300, face - 0.03), (0.0560, face - 0.025), (0.0560, face + 0.004), (0.0530, face + 0.010), (0.0440, face + 0.0125), (0.0400, face + 0.008), (0.0300, face + 0.008)], 'rim', 36, group, sharp=30)
    for k in range(6):  # drive pegs
        a = 2 * math.pi * (k + 0.5) / 6
        stud(f'{tag}drive{k}', (0.0480 * math.cos(a), face + 0.011, 0.0480 * math.sin(a)), (0, 1, 0), 0.0050, 0.0035, 'alloy', 12, group=group)
    # One nut, red on one side of the car and blue on the other in life; here gold, with its flats and the retaining pin.
    lathe(tag + 'nut', [(0.0385, face + 0.007), (0.0390, face + 0.012), (0.0360, face + 0.0165), (0.0320, face + 0.0175)], 'nut', 36, group, closed=False)
    hexa = [(0.0330 * math.cos(math.pi / 3 * k), 0.0330 * math.sin(math.pi / 3 * k)) for k in range(6)]
    panel(tag + 'hex', rounded(hexa, 0.003, 3), lambda a, b, t: (a, face + 0.014 + t, b), 0.026, 'nut', group=group, bevel=0.0018)
    lathe(tag + 'bore', [(0.0220, face + 0.0402), (0.0185, face + 0.0410), (0.0180, face + 0.030), (0.0, face + 0.030)], 'alloy', 28, group, closed=False)
    panel(tag + 'pin', [(-0.016, -0.0022), (0.016, -0.0022), (0.016, 0.0022), (-0.016, 0.0022)], lambda a, b, t: (a, face + 0.036 + t, b), 0.004, 'alloy', group=group)
    tube(tag + 'valve', [((rim_r - 0.012) * math.cos(0.52), f - 0.045, (rim_r - 0.012) * math.sin(0.52)), ((rim_r - 0.026) * math.cos(0.52), f - 0.030, (rim_r - 0.026) * math.sin(0.52))], 0.0036, 'alloy', 8, group=group, per=1)
    for k, a in enumerate((2.3, 2.37, 2.44)):  # balance weights
        panel(f'{tag}weight{k}', [(-0.0055, -0.004), (0.0055, -0.004), (0.0055, 0.004), (-0.0055, 0.004)], lambda u, b, t, a=a: ((rim_r - 0.0088 - t) * math.cos(a) - u * math.sin(a), f - 0.016 + b, (rim_r - 0.0088 - t) * math.sin(a) + u * math.cos(a)), 0.003, 'alloy', group=group)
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
    pu = me.attributes.get('pu'); pv = me.attributes.get('pv'); bare = [m.name not in ('paint', 'helmet') for m in me.materials]
    patch = ob.name.startswith('rw_flap')
    if patch: zs = [v.co.z for v in me.vertices]; lo, hi = min(zs), max(zs)
    for p in me.polygons:
        if bare[p.material_index]:  # not paint: where on the stuff it is, in metres
            n = [abs(c) for c in p.normal]; k = n.index(max(n)); a, b = [(1, 2), (0, 2), (0, 1)][k]
            for li in p.loop_indices:
                i = me.loops[li].vertex_index; v = me.vertices[i].co
                uv.data[li].uv = (pu.data[i].value, pv.data[i].value) if pu else (v[a], v[b])
            continue
        for li in p.loop_indices:
            v = me.vertices[me.loops[li].vertex_index].co
            along = (v.x + 2.45) / 4.9
            if patch:  # the flap has a board of its own on each side, on the margin of the plan
                back = p.normal.x < 0
                x = (-1.775 - v.y / 0.984 * 1.23) if back else (-0.475 + v.y / 0.984 * 1.23)
                uv.data[li].uv = ((x + 2.45) / 4.9, (0.01 + 0.29 * (v.z - lo) / (hi - lo)) / 2.2 * 0.5)
            elif ob.name.startswith('fw_end'):  # above the nose on the sheet, so that neither spoils the other
                uv.data[li].uv = (along, 0.75 + (v.z + 0.68) / 1.12 * 0.25) if p.normal.y < 0 else (1 - along, 0.5 + (v.z + 0.68) / 1.12 * 0.25)
            elif plain:  # too small for a pattern: one colour all round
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
    # There are two pairs of arms in the same place.
    parts['reach'].hide_render = ob.name != 'reach'; parts['arms'].hide_render = ob.name == 'reach'; parts['clear'].hide_render = ob.name != 'clear'
    ob.data.color_attributes.new('AO', 'FLOAT_COLOR', 'POINT')
    ob.data.color_attributes.active_color_index = 0
    # These are built at the origin, in the middle of the car: on their own, or its shade is baked across the tyres.
    alone = ob.name.startswith(('wheel', 'brake', 'disc'))
    if alone:
        was = {o: o.hide_render for o in scene.objects}
        for o in was: o.hide_render = o != ob
    for o in scene.objects: o.select_set(False)
    ob.select_set(True); bpy.context.view_layer.objects.active = ob
    bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
    if alone:
        for o, h in was.items(): o.hide_render = h

parts['reach'].hide_render = True; parts['clear'].hide_render = True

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
    if 'tiny' in lo.data.attributes:
        bm = bmesh.new(); bm.from_mesh(lo.data); key = bm.faces.layers.float['tiny']
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f[key] > 0.5], context='FACES'); bm.to_mesh(lo.data); bm.free()
    m = lo.modifiers.new('d', 'DECIMATE'); m.ratio = {'body': 0.15, 'nose': 0.3, 'tail': 0.4}.get(name, 0.12)
    apply(lo); parts[lo.name] = lo
for o in scene.objects:
    for k in ('pu', 'pv', 'tiny'):
        if k in o.data.attributes: o.data.attributes.remove(o.data.attributes[k])
    o.hide_render = False
    o.select_set(True)
print('TRIS', {k: tris(v) for k, v in parts.items()})
os.makedirs(OUT, exist_ok=True)
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'car.glb'), export_format='GLB', use_selection=True, export_apply=True,
                          export_materials='EXPORT', export_vertex_color='ACTIVE', export_attributes=True, export_tangents=False, export_yup=True, export_animations=False)

def squeeze(path):
    """Normals, shade and weights in bytes: the file halves, and nothing can be seen of it. Four to a vertex, because the
    loader hands back a strided buffer for three, and those cannot be merged."""
    import gzip, json, struct
    raw = open(path, 'rb').read(); n = struct.unpack('<I', raw[12:16])[0]; j = json.loads(raw[20:20 + n]); blob = raw[28 + n:]
    size = {5120: 1, 5121: 1, 5123: 2, 5125: 4, 5126: 4}; kind = {5120: np.int8, 5121: np.uint8, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}; wide = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
    out, views = b'', []
    def read(a):
        v = j['bufferViews'][a['bufferView']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); w = wide[a['type']]
        return np.frombuffer(blob, kind[a['componentType']], a['count'] * w, o).reshape(-1, w)
    def write(a, d, code, type_, norm):
        nonlocal out
        a.update(bufferView=len(views), componentType=code, type=type_, byteOffset=0); a.pop('normalized', None)
        if norm: a['normalized'] = True
        b = d.tobytes(); views.append({'buffer': 0, 'byteOffset': len(out), 'byteLength': len(b)}); out += b + bytes(-len(b) % 4)
    done = set()
    for m in j['meshes']:
        for p in m['primitives']:
            for k, i in [*p['attributes'].items(), ('INDEX', p['indices'])]:
                if i in done: continue
                done.add(i); a = j['accessors'][i]; d = read(a)
                if k == 'NORMAL': write(a, np.round(np.pad(d, ((0, 0), (0, 1))) * 127).astype(np.int8), 5120, 'VEC4', True); a.pop('min', None); a.pop('max', None)
                elif k.startswith('COLOR') or k == '_ARM':
                    d = d / (65535 if d.dtype == np.uint16 else 255 if d.dtype == np.uint8 else 1)
                    write(a, np.round(np.clip(np.pad(d, ((0, 0), (0, 4 - d.shape[1])), constant_values=1), 0, 1) * 255).astype(np.uint8), 5121, 'VEC4', True)
                # Places and pictures to a sixteenth of a millimetre: what is finer cannot be seen, and packs badly.
                else: write(a, np.round(d * 16384).astype(np.float32) / np.float32(16384) if d.dtype == np.float32 else d, a['componentType'], a['type'], False)
    j['bufferViews'] = views; j['buffers'] = [{'byteLength': len(out)}]
    t = json.dumps(j, separators=(',', ':')).encode(); t += b' ' * (-len(t) % 4)
    # Packed, and unpacked by the page (`gl/pack.ts`), because hardly any server does it for a file of this kind.
    open(path, 'wb').write(gzip.compress(struct.pack('<4sII', b'glTF', 2, 28 + len(t) + len(out)) + struct.pack('<I4s', len(t), b'JSON') + t + struct.pack('<I4s', len(out), b'BIN\0') + out, 9, mtime=0))
squeeze(os.path.join(OUT, 'car.glb'))
print('SIZE', os.path.getsize(os.path.join(OUT, 'car.glb')))
