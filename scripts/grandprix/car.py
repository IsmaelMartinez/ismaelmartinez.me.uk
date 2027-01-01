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
from shapes import ENDS, PLATES, SHAPES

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

# Whose the parts are that are being built: a team, an engine by its cylinders, or nobody's in particular.
WHO = ''

def add(name, verts, faces, mat, group='body', smooth=True, sharp=35, mirror=False, bevel=0, pat=None, segments=2):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    me.validate()
    ob = bpy.data.objects.new(name, me)
    scene.collection.objects.link(ob)
    me.materials.append(MATS[mat])
    ob['group'] = f'{group}_{WHO}' if WHO and group in ('body', 'nose', 'tail') else group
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

def pin(name, at, axis, r, high, mat, group='body', mirror=False):
    """The least of a fastener: six sides and a flat head."""
    d = Vector(axis).normalized(); s = d.orthogonal().normalized(); u = d.cross(s); at = Vector(at)
    verts = [at + d * h + (s * math.cos(math.pi * k / 3) + u * math.sin(math.pi * k / 3)) * r for h in (0, high) for k in range(6)]
    return tiny(add(name, verts, [(k, (k + 1) % 6, (k + 1) % 6 + 6, k + 6) for k in range(6)] + [tuple(range(6, 12))], mat, group=group, mirror=mirror, sharp=45))

def flip(ob):
    """To the other side of the car."""
    bm = bmesh.new(); bm.from_mesh(ob.data)
    for v in bm.verts: v.co.y = -v.co.y
    bmesh.ops.reverse_faces(bm, faces=bm.faces); bm.to_mesh(ob.data); bm.free()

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

def tiny(ob, side=1):
    """Too small for the copy that stands in for a distant car; with -1, only there in that copy."""
    ob.data.attributes.new('tiny', 'FLOAT', 'FACE').data.foreach_set('value', np.full(len(ob.data.polygons), side, np.float32))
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

# --- the tub -----------------------------------------------------------------
# From the front axle back every car has the same one, because the driver, his arms and the player's own view live in it. Ahead
# of JOINT it is each team's, laid along the same rows as far as they go, so that the two halves meet without a crease.
JOINT = 1.0
TUB = [
    (1.42, 0, 0.330, 0.172, 0.132, 0.150, 2.8), (1.00, 0, 0.360, 0.222, 0.178, 0.215, 3.0),
    (0.66, 0, 0.372, 0.262, 0.212, 0.255, 3.1), (0.35, 0, 0.378, 0.292, 0.228, 0.288, 3.1), (0.00, 0, 0.385, 0.312, 0.236, 0.310, 3.0),
    (-0.42, 0, 0.392, 0.318, 0.250, 0.320, 2.9), (-0.74, 0, 0.385, 0.292, 0.238, 0.310, 2.7),
    (-1.00, 0, 0.360, 0.205, 0.190, 0.280, 2.6), (-1.22, 0, 0.330, 0.140, 0.140, 0.210, 2.6)
]
def only(ob, keep):
    """Leaves the faces whose middle `keep` says yes to."""
    bm = bmesh.new(); bm.from_mesh(ob.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if not keep(f.calc_center_median())], context='FACES'); bm.to_mesh(ob.data); bm.free()
    return ob
whole_tub = loft('tub', TUB, 'paint', n=40, steps=6).data.copy()  # for how it is lit where the halves meet
bpy.data.objects.remove(bpy.data.objects['tub'])
tub = only(loft('tub', TUB, 'paint', n=40, steps=6), lambda p: p.x < JOINT)
cut(tub, [(0.60, 0, 0.62, 0.02, 0.12, 0.02, 2.2), (0.52, 0, 0.61, 0.13, 0.14, 0.08, 2.3), (0.36, 0, 0.60, 0.195, 0.16, 0.20, 2.5),
          (0.05, 0, 0.60, 0.224, 0.18, 0.36, 3.6), (-0.22, 0, 0.60, 0.217, 0.2, 0.36, 3.6), (-0.36, 0, 0.62, 0.17, 0.2, 0.16, 2.6)], n=40, mat='lining')

# Floor, skid block and diffuser.
def slab(name, outline, z0, z1, mat, bevel=0.004, group='body'):
    n = len(outline)
    verts = [(x, y, z0) for x, y in outline] + [(x, y, z1) for x, y in outline]
    add(name, verts, [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(k, (k + 1) % n, (k + 1) % n + n, k + n) for k in range(n)], mat, bevel=bevel, sharp=30, group=group)
slab('floor', [(0.95, 0.20), (0.50, 0.46), (0.40, 0.70), (-0.95, 0.70), (-1.08, 0.50), (-1.75, 0.46), (-1.75, -0.46), (-1.08, -0.50), (-0.95, -0.70), (0.40, -0.70), (0.50, -0.46), (0.95, -0.20)], 0.045, 0.062, 'carbon')
slab('skid', [(1.2, 0.05), (1.0, 0.13), (-1.4, 0.13), (-1.4, -0.13), (1.0, -0.13), (1.2, -0.05)], 0.028, 0.046, 'metal', 0.002)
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
# On top: the aerials.
strut('aerial', (0.86, 0.0, 0.54), (0.80, 0.0, 0.68), 0.006, 0.003, 'shell', mirror=False)
strut('aerial2', (1.22, 0.05, 0.475), (1.19, 0.05, 0.56), 0.004, 0.003, 'shell', mirror=False)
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
# Bigger than the real thing: they are there to be read at speed.
# A hollow shell with a rolled lip, and the glass sunk inside it: never wider than what holds it.
MY, MZ, MIRROR = 0.45, 0.632, (0.106, 0.056, 0.053, 3.4)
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
    """Where something meets the car: everything named that belongs to whoever is being built, as one thing to be hit by a line."""
    vs, fs = [], []
    for ob in scene.objects:
        if ob.name.startswith(names) and ob['group'] in ('body', f'body_{WHO}'):
            o = len(vs); vs += [ob.matrix_world @ v.co for v in ob.data.vertices]; fs += [[o + q for q in p.vertices] for p in ob.data.polygons]
    return BVHTree.FromPolygons(vs, fs)
def arm(name, root, end, w, t, mat):
    """An aerofoil of forged steel, broad where it is bolted to the car and drawn out towards the wheel."""
    root, end = Vector(root), Vector(end); d = (end - root).normalized(); side = Vector((1, 0, 0)) - d * d.x; side.normalize(); up = d.cross(side)
    sec = [(1.0, 0.0), (0.72, 0.72), (0.25, 1.0), (-0.35, 0.80), (-1.0, 0.0), (-0.35, -0.80), (0.25, -1.0), (0.72, -0.72)]; n = len(sec)
    rows = [(0.0, 1.30, 1.25), (0.16, 1.02, 1.0), (0.90, 0.92, 0.95), (1.0, 0.70, 1.15)]
    verts = [root.lerp(end, q) + side * a * w * kw + up * b * t * kt for q, kw, kt in rows for a, b in sec]
    add(name, verts, [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k) for i in range(len(rows) - 1) for k in range(n)], mat, mirror=True, sharp=50)
def link(name, a, b, w, t, mat, skins):
    """An arm to the car's skin, bolted to a lug there: whoever's skin is not in its way has no car, and that is a mistake."""
    a, b = Vector(a), Vector(b); d = (a - b).normalized()
    at, normal, *_ = skins[name[0]].ray_cast(b, d, (a - b).length + 0.10)
    if not at: raise SystemExit(f'NO SKIN for {name} of {WHO}')
    arm(name, at + d * 0.02, b, w, t, mat)
    stud(name + 'gaiter', at - normal * 0.004, normal, w * 1.35, 0.0085, 'rubber', 8, mirror=True, dome=0.7)
    if name[0] == 'r': stud(name + 'lug', at - normal * 0.004, normal, w * 1.05, 0.026, 'cast', 12, mirror=True, dome=0.5)
tube('shaft', [(REAR_X, 0.10, 0.300), (REAR_X, REAR_Y - 0.14, REAR_R)], 0.0165, 'alloy', 16, mirror=True, per=1)
for y0, y1, z0, z1 in ((0.150, 0.215, 0.302, 0.307), (REAR_Y - 0.215, REAR_Y - 0.155, 0.324, 0.330)):  # the boots on its joints
    out = y0 < 0.3; tube(f'boot{y0}', [(REAR_X, y0 + (y1 - y0) * k / 10, z0 + (z1 - z0) * k / 10) for k in range(11)], [(0.044 - 0.0022 * k if out else 0.022 + 0.0022 * k) + 0.0022 * (-1) ** k for k in range(11)], 'rubber', 14, mirror=True, per=1)
def scoop(name, x, y, z, long, wide, high, out):
    """A brake's: a carbon box open to the front, dark inside, with a hose from the back of it to the hub."""
    ob = loft(name, [(x, y, z, wide * 0.92, high, high, 5), (x - long * 0.2, y, z, wide, high * 1.04, high * 1.04, 5), (x - long, y, z - 0.01, wide * 0.7, high * 0.7, high * 0.7, 4)], 'carbon', n=20, steps=2)
    cut(ob, [(x + 0.02, y, z, wide * 0.92 - 0.004, high - 0.005, high - 0.005, 5), (x - long * 0.7, y, z - 0.005, wide * 0.55, high * 0.6, high * 0.6, 4)], n=20, steps=2)
    other = ob.copy(); other.data = ob.data.copy(); scene.collection.objects.link(other); flip(other)
    tube(name + 'hose', [(x - long * 0.95, y, z - 0.01), (x - long * 1.25, y + out * 0.5, z - 0.005), (x - long * 1.4, y + out, z)], high * 0.55, 'rubber', 10, mirror=True)
scoop('duct', FRONT_X + 0.24, FRONT_Y - 0.205, 0.345, 0.20, 0.034, 0.072, 0.03)
scoop('rduct', REAR_X + 0.27, REAR_Y - 0.265, 0.365, 0.22, 0.032, 0.066, 0.03)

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

# --- what each team has of its own -------------------------------------------
smooth = lambda a, b, x: (lambda u: u * u * (3 - 2 * u))(min(1, max(0, (x - a) / (b - a))))
def grooved(ob, x, by=0.0035, half=0.0016):
    """A joint all round a loft: two panels with a gap between them."""
    bm = bmesh.new(); bm.from_mesh(ob.data)
    for at in (x - half * 1.6, x - half, x + half, x + half * 1.6):
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(at, 0, 0), plane_no=(1, 0, 0), dist=1e-6)
    ring_ = [v for v in bm.verts if abs(v.co.x - x) <= half * 1.01]; mid = sum((v.co.z for v in ring_)) / len(ring_)
    for v in ring_:
        d = Vector((0, v.co.y, v.co.z - mid)).normalized(); v.co -= d * by
    bm.to_mesh(ob.data); bm.free(); ob.data.set_sharp_from_angle(angle=math.radians(35))

def snout(S):
    """The nose ahead of JOINT, how the wing hangs from it, and what it is lifted by when that is off."""
    rows = S['snout']
    nose = only(loft('tub', [(x, 0, *q) for x, *q in rows] + TUB[:5], 'paint', n=40, steps=4), lambda p: p.x > JOINT)
    grooved(nose, 1.74)
    zc = lambda x: float(PchipInterpolator(*np.array(sorted((r[0], r[1]) for r in rows + [(1.42, 0.33), (1.0, 0.36)])).T)(x)) if x < rows[-1][0] else rows[-1][1]
    under = lambda x, y: (lambda hit: hit[0].z if hit[0] else zc(x))(skin('tub').ray_cast(Vector((x, y, -0.5)), Vector((0, 0, 1))))
    # Whatever the nose is like, the wing is pinned at x 2.2, z 0.25, 85 mm either side, where the crew have their ratchets, and there is a foot under it for the jack.
    if S['legs'] == 'two':
        for y in (0.066,):
            top = [(x, under(x, y) + 0.012) for x in (1.99, 2.08, 2.17)]
            plate('fw_pylon', rounded([(2.245, 0.122), (2.03, 0.122), (2.005, 0.19), top[0], top[1], top[2], (2.225, 0.20)], [0.01, 0.01, 0.06, 0, 0, 0, 0.05], 4), y, 0.014, 'carbon', bevel=0.003)
    elif S['legs'] == 'one':
        plate('fw_pylon', rounded([(2.27, 0.122), (1.98, 0.122), (1.95, under(1.96, 0) + 0.012), (2.10, under(2.10, 0) + 0.012), (2.21, under(2.21, 0) + 0.012), (2.235, 0.19)], [0.01, 0.01, 0, 0, 0, 0.05], 4), 0, 0.030, 'paint', bevel=0.006, mirror=False)
    else:
        loft('fw_pylon', [(2.26, 0, 0.215, 0.010, 0.10, 0.092, 3), (2.18, 0, 0.215, 0.034, 0.10, 0.092, 3), (2.05, 0, 0.21, 0.036, 0.10, 0.085, 3), (1.90, 0, 0.23, 0.008, 0.06, 0.05, 3)], 'carbon', n=20, steps=2)
    panel('fw_beam', rounded([(-0.080, 0.238), (0.080, 0.238), (0.080, 0.262), (-0.080, 0.262)], 0.008, 3), lambda a, b, t: (2.188 + t, a, b), 0.024, 'carbon', bevel=0.002)
    stud('fw_pinhead', (2.200, 0.080, 0.250), (0, 1, 0), 0.010, 0.009, 'alloy', 8, mirror=True)
    panel('fw_foot', rounded([(-0.075, 2.12), (0.075, 2.12), (0.075, 2.25), (-0.075, 2.25)], 0.02, 3), lambda a, b, t: (b, a, 0.118 + t), 0.007, 'alloy', bevel=0.0015)
    # Fasteners round the joint of the nose.
    skins = skin('tub')
    for x in (1.715, 1.765):
        for a in (20, 55, 125, 160, 215, 325):
            d = Vector((0, -math.cos(math.radians(a)), -math.sin(math.radians(a)))); at, normal, *_ = skins.ray_cast(Vector((x, 0, zc(x))) - d * 0.5, d)
            if at: pin(f'dzus{x}{a}', at - normal * 0.0012, normal, 0.0062, 0.0022, 'alloy')

def smooth_plan(kind):
    """How far the front wing's planes are up at so much of the half span."""
    return {'flat': lambda u: 0.0, 'gull': lambda u: 0.078 * (1 - smooth(0.12, 0.60, u)), 'droop': lambda u: 0.100 * max(0.0, 1 - u / 0.60) ** 1.25}[kind]

def front_wing(S):
    """What the crew carry: they have it by its corners (x 2.36, z 0.17), by the top of its plates (2.17, 0.23) and under its main plane (2.39, 0.15, 22 cm out)."""
    f = S['fw']; rise = smooth_plan(f['plan'])
    shape = lambda u: (1.0, 0.018 * u ** 2 + rise(u), -0.05 * u ** 2)
    wing('fw_main', 2.36, 0.105, 0.40, 0.745, 4, 'paint', 0.075, 0.05, 13 if f['plan'] == 'flat' else 21, shape, group='nose')
    names = iter(('fw_flap', 'fw_flap2'))
    for x, z, chord, tilt, y0 in f['flaps']:
        # What is behind the plates' own end is in front of a tyre that turns, so the last flap stops short of it.
        wing(next(names), x, z, chord, 0.745, tilt, 'paint', 0.08, 0.07, 7 if f['plan'] == 'flat' else 15, shape, y0=y0, mirror=True, group='nose')
    # A gurney along the last of them, folded from strip.
    a = math.radians(tilt); tx, tz = x - chord * math.cos(a), z + chord * math.sin(a); ys = np.linspace(y0 + 0.01, 0.738, 6)
    lift = lambda y: shape(y / 0.745)
    vs = [(tx + lift(y)[2] + p, y, tz + lift(y)[1] + q) for y in ys for p, q in ((0.002, -0.004), (-0.003, -0.004), (-0.003, 0.012), (0.002, 0.012))]
    add('fw_gurney', vs, [(i * 4 + k, i * 4 + (k + 1) % 4, i * 4 + 4 + (k + 1) % 4, i * 4 + 4 + k) for i in range(5) for k in range(4)] + [(0, 1, 2, 3), (20, 21, 22, 23)], 'carbon', mirror=True, group='nose', smooth=False)
    plate('fw_end', PLATES[f['plate']], 0.752, 0.012, 'paint', bevel=0.004, group='nose')
    foot = 0.835 if f['plate'] in ('low', 'tall') else 0.800
    for sy in (1, -1): slab('fw_skid', [(2.34, foot * sy), (1.82, foot * sy), (1.81, 0.735 * sy), (2.34, 0.735 * sy)][::sy], 0.040, 0.050, 'carbon', 0.002, group='nose')
    # Between one plane and the next, inside the slot: thin fins that stop them fluttering.
    (x1, z1, c1, t1, _), *more = f['flaps']; a = math.radians(t1)
    for y in (0.32, 0.55):
        u = y / 0.745; dz, dx = shape(u)[1], shape(u)[2]
        out = [(x1 + 0.06, 0.128), (x1 + 0.015, 0.166), (x1 - 0.03, 0.176), (x1 - 0.05, 0.145), (x1 - 0.045, 0.118)]
        plate('fw_rib', [(px + dx, pz + dz) for px, pz in out], y, 0.003, 'alloy', bevel=0, group='nose')
        if more:
            ex, ez = x1 - c1 * math.cos(a), z1 + c1 * math.sin(a)
            plate('fw_rib', [(px + dx, pz + dz) for px, pz in ((ex + 0.045, ez - 0.012), (ex + 0.010, ez + 0.010), (ex - 0.020, ez + 0.026), (ex - 0.022, ez + 0.004), (ex + 0.02, ez - 0.022))], y, 0.003, 'alloy', bevel=0, group='nose')
    for px, pz in ((2.28, 0.110), (2.05, 0.118), (1.95, 0.200)): pin('fw_bolt', (px, 0.7575, pz), (0, 1, 0), 0.0055, 0.0014, 'alloy', group='nose', mirror=True)

def rear_wing(S):
    """The same at the back: plates that come down to z 0.31, back to x -2.40 at 0.74 and up to 1.04 at x -2.10, where they are held and slapped."""
    r = S['rw']; mx, mz, mc, mt = r['main']; ma = math.radians(mt)
    wing('rw_main', mx, mz, mc, 0.492, mt, 'paint', 0.11, 0.09, 9, group='tail')
    for k, (x, z, chord, tilt) in enumerate(r['flaps']):
        last = k == len(r['flaps']) - 1
        wing('rw_flap' if last else 'rw_upper', x, z, chord, 0.492, tilt, 'paint', 0.085, 0.07, 9, group='tail')
    a = math.radians(tilt); tx, tz = x - chord * math.cos(a), z + chord * math.sin(a)
    slab('rw_lip', [(tx - 0.002, 0.490), (tx - 0.006, 0.490), (tx - 0.006, -0.490), (tx - 0.002, -0.490)], tz - 0.008, tz + 0.020, 'carbon', 0, group='tail')
    end = rounded(ENDS[r['end']], 0.045, 4)
    plate('rw_end', end, 0.4995, 0.011, 'paint', bevel=0.003, group='tail')
    fx, fz, fc, ft = r['flaps'][0]; fa = math.radians(ft); ex, ez = mx - mc * math.cos(ma), mz + mc * math.sin(ma)
    for y in (0.0, 0.245):
        plate('rw_rib', rounded([(mx - 0.16, mz - 0.018), (ex - 0.01, ez - 0.038), (fx - fc * math.cos(fa) * 0.30 - 0.010, fz + fc * math.sin(fa) * 0.30 - 0.030), (fx - fc * math.cos(fa) * 0.42, fz + fc * math.sin(fa) * 0.42), (fx - 0.02, fz + 0.012), (ex + 0.05, ez + 0.012)], 0.012, 3), y, 0.005, 'carbon', bevel=0, group='tail', mirror=y > 0)
    for x_, z_ in ((mx - 0.06, mz - 0.005), (mx - 0.16, mz), (mx - 0.26, mz + 0.018), (fx - fc * 0.25, fz + fc * 0.18), (tx + 0.035, tz - 0.035), (-2.02, 0.402), (-2.12, 0.412), (-2.22, 0.475)):
        pin('rw_bolt', (x_, 0.5045, z_), (0, 1, 0), 0.0050, 0.0012, 'alloy', group='tail', mirror=True)
    # What holds it up, and the lower plane, stay on the car.
    stem = lambda y, wide, **kw: plate('rw_post', rounded([(-1.885, 0.33), (-2.055, 0.33), (-2.03, 0.56), (mx - 0.245, mz - 0.006), (mx - 0.085, mz - 0.004), (-1.905, 0.56)], [0.0, 0.0, 0.10, 0.01, 0.01, 0.10], 4), y, wide, 'carbon', bevel=0.004, **kw)
    if r['post'] == 'two': stem(0.070, 0.013)
    else: stem(0.0, 0.030, mirror=False)
    if r['beam'] == 'split':
        wing('rw_beam', -1.97, 0.400, 0.25, 0.492, 16, 'paint', 0.10, 0.08, 4, y0=0.17, mirror=True); wing('rw_beam2', -2.10, 0.500, 0.13, 0.492, 24, 'carbon', 0.09, 0.08, 4, y0=0.17, mirror=True)
        for sy in (1, -1): plate('rw_beamend', rounded([(-1.95, 0.35), (-2.25, 0.36), (-2.25, 0.57), (-2.08, 0.55)], 0.03, 4), 0.17 * sy, 0.006, 'carbon', bevel=0, mirror=False)
    else:
        bow = (lambda u: (1.0, 0.085 * (1 - smooth(0.1, 0.8, u)), 0)) if r['beam'] == 'gull' else None
        wing('rw_beam', -1.97, 0.400, 0.25, 0.492, 12, 'paint', 0.10, 0.08, 7 if not bow else 13, bow); wing('rw_beam2', -2.185, 0.462, 0.10, 0.492, 34, 'carbon', 0.09, 0.08, 7 if not bow else 13, bow)
    for y in S['fences']:
        edge = y in (S['fences'][0], S['fences'][-1])
        fence('strake', y, -1.46 if edge else -1.60, -2.07 if y < 0.2 else -2.03, 1.03 if y < 0.2 else 0.86 if edge else 0.80)

def top_side(S):
    """The engine's cover and the way the air goes in. Between x -1.45 and -0.85 it comes off in the hands of two of the crew, and a lid is opened in its flank."""
    base = [(-0.30, 0.60, 0.125, 0.18, 2.3), (-0.42, 0.66, 0.135, 0.25, 2.2), (-0.52, 0.67, 0.150, 0.28, 2.2), (-0.75, 0.64, 0.172, 0.30, 2.2), (-1.05, 0.58, 0.168, 0.26, 2.2), (-1.40, 0.50, 0.140, 0.17, 2.3), (-1.70, 0.435, 0.108, 0.085, 2.5), (-1.80, 0.425, 0.096, 0.069, 2.6)]
    broad = {8: 0.90, 10: 1.0, 12: 1.16}[S['engine']]
    tops = [0.70, *S['top']]; wide = lambda x: 1 + (broad - 1) * smooth(-1.3, -1.6, x)
    rows = [(x, 0, zc, hw * wide(x), t - zc, dn, p) for (x, zc, hw, dn, p), t in zip(base, tops)]
    cover = loft('cover', rows, 'paint', n=32, steps=4)
    at = [PchipInterpolator(*np.array(sorted((r[0], r[k]) for r in rows)).T) for k in (3, 4)]
    hw, up = [lambda x, f=f: float(f(max(-1.8, x))) for f in at]
    cut(cover, [(-1.50, 0, 0.44, 0.055, 0.12, 0.045, 2.6), (-1.72, 0, 0.431, hw(-1.72) - 0.008, up(-1.72) - 0.006, 0.074, 2.5), (-1.79, 0, 0.426, hw(-1.79) - 0.005, up(-1.79) - 0.004, 0.063, 2.6), (-1.95, 0, 0.415, 0.080, up(-1.80) - 0.04, 0.055, 2.6)], n=32)
    kind = S['box']
    # Each a mouth on its neck, running back into the cover: the outside, and how thick its lip is.
    if kind == 'ears':
        ear = [(-0.36, 0.175, 0.775, 0.050, 0.058, 0.066, 2.8), (-0.42, 0.176, 0.775, 0.058, 0.066, 0.080, 2.8), (-0.60, 0.150, 0.765, 0.060, 0.062, 0.10, 2.5), (-0.80, 0.120, 0.745, 0.040, 0.050, 0.10, 2.2), (-0.90, 0.110, 0.735, 0.015, 0.025, 0.06, 2.0)]
        ob = loft('snorkel', ear, 'paint', n=24, steps=4); cut(ob, [(-0.30, 0.176, 0.773, 0.045, 0.052, 0.056, 2.8), (-0.45, 0.170, 0.772, 0.046, 0.050, 0.055, 2.8), (-0.66, 0.13, 0.76, 0.025, 0.03, 0.03, 2.2)], n=24, mat='lining')
        other = ob.copy(); other.data = ob.data.copy(); scene.collection.objects.link(other); flip(other)
        # The hoop over his head, with nothing round it.
        tube('hoop', [(-0.40, 0.075, 0.70), (-0.44, 0.066, 0.83), (-0.46, 0.0, 0.892), (-0.44, -0.066, 0.83), (-0.40, -0.075, 0.70)], 0.014, 'metal', 10); crest = 0.862
    else:
        front, zc, w, u, d, p, back, tail = {
            'tall': (-0.36, 0.950, 0.068, 0.100, 0.085, 2.3, [(-0.60, 0.945, 0.078, 0.103, 0.15, 2.3), (-0.90, 0.880, 0.075, 0.090, 0.18, 2.2)], (0.050, 0.060)),
            'round': (-0.36, 0.905, 0.086, 0.080, 0.080, 2.2, [(-0.60, 0.900, 0.100, 0.095, 0.14, 2.3), (-0.90, 0.880, 0.085, 0.100, 0.18, 2.2)], (0.045, 0.100)),
            'oval': (-0.34, 0.868, 0.158, 0.056, 0.058, 2.5, [(-0.60, 0.855, 0.150, 0.056, 0.12, 2.4), (-0.90, 0.815, 0.110, 0.055, 0.14, 2.2)], (0.050, 0.055)),
            'fin': (-0.40, 0.905, 0.080, 0.078, 0.070, 2.1, [(-0.60, 0.895, 0.088, 0.078, 0.14, 2.1), (-0.90, 0.845, 0.070, 0.070, 0.15, 2.0)], (0.030, 0.040)),
            'letter': (-0.33, 0.950, 0.176, 0.037, 0.037, 5.0, [(-0.55, 0.940, 0.160, 0.036, 0.06, 4.0), (-0.90, 0.868, 0.090, 0.035, 0.08, 2.6)], (0.045, 0.040)),
            'peak': (-0.38, 0.868, 0.128, 0.175, 0.030, 1.35, [(-0.60, 0.860, 0.118, 0.160, 0.10, 1.45), (-0.90, 0.830, 0.080, 0.095, 0.14, 1.7)], (0.040, 0.060)),
            'square': (-0.34, 0.945, 0.098, 0.088, 0.088, 8.0, [(-0.60, 0.940, 0.098, 0.086, 0.16, 7.0), (-0.80, 0.850, 0.080, 0.060, 0.14, 3.5)], (0.040, 0.030))}[kind]
        ob = loft('snorkel', [(front, 0, zc, w - 0.003, u - 0.003, d - 0.003, p), (front - 0.012, 0, zc, w, u, d, p), (front - 0.08, 0, zc, w * 1.05, u * 1.03, d * 1.15, p)] + [(x, 0, *q) for x, *q in back] + [(-1.18, 0, 0.775, *tail, 0.13, 2.0), (-1.44, 0, 0.690, 0.016, 0.026, 0.08, 2.0)], 'paint', n=28, steps=3)
        # Eight millimetres of lip, and then deep enough for the light not to come back.
        throat = [(front + 0.05, 0, zc, w - 0.008, u - 0.008, d - 0.008, p), (front - 0.10, 0, zc, w - 0.009, u - 0.009, d - 0.009, p), (front - 0.34, 0, zc - 0.03, w * 0.45, u * 0.4, d * 0.4, 2.2)]
        cut(ob, throat, n=28, steps=2, mat='lining')
        if zc - d < max(S['top'][:3]): cut(cover, throat, n=28, steps=2, mat='lining')  # or it would stand up in it
        # What it stands on: the hoop that is there for the day the car is upside down.
        if zc - d > S['top'][0] - 0.02:
            tube('hoop', [(-0.395, w * 0.72, S['top'][0] - 0.10), (-0.385, w * 0.62, zc - d + 0.012)], 0.013, 'metal', 10, mirror=True, per=1)
        crest = None
    if kind == 'fin':
        z0 = S['top']
        plate('fin', rounded([(-1.50, 0.50), (-1.50, 0.70), (-1.60, 0.965), (-1.64, 0.985), (-1.840, 0.985), (-1.780, 0.50)], [0, 0.1, 0.04, 0.03, 0.03, 0], 5), 0, 0.011, 'paint', bevel=0.004, mirror=False)
    top = skin('cover', 'snorkel'); down = lambda x: top.ray_cast(Vector((x, 0, 2)), Vector((0, 0, -1)))[0].z
    # The camera rides where the top of the car has begun to fall, so that it is never what stands highest over a tall one.
    x = {'tall': -0.92, 'peak': -0.80, 'square': -0.72, 'letter': -0.62}.get(kind, -0.66); z = down(x) + 0.012; dz = (down(x - 0.14) + 0.012 - z)
    loft('camera', [(x + 0.06, 0, z - 0.002, 0.020, 0.014, 0.02, 2.4), (x, 0, z + 0.004, 0.044, 0.022, 0.03, 3), (x - 0.14, 0, z + dz + 0.002, 0.038, 0.018, 0.03, 3), (x - 0.20, 0, z + dz - 0.012, 0.018, 0.010, 0.02, 2.4)], 'shell', n=16, steps=2)
    stud('lens', (x + 0.055, 0, z), (1, 0, 0.1), 0.011, 0.006, 'visor', 12)
    for x in (-0.55, -0.72, -0.89, -1.06, -1.23, -1.355):  # quarter-turn fasteners along the foot of the cover, none on a corner of it, which would be baked black
        at, normal, *_ = top.ray_cast(Vector((x, 0.6, 0.640 - 0.08 * smooth(-0.6, -1.4, x))), Vector((0, -1, 0)))
        if at: pin('dzus', at - normal * 0.0012, normal, 0.0062, 0.0022, 'alloy', mirror=True)

MOUTH = {  # on the pod's front: how much of its height and width, where, and how square
    'wide': (0.0, 0.90, 0.0, 0.86, 4.4), 'tall': (-0.02, 0.84, 0.0, 0.92, 6.0), 'slot': (0.055, 0.50, 0.02, 0.92, 4.0), 'round': (-0.01, 0.80, 0.02, 0.74, 2.2), 'tri': (0.0, 0.88, 0.05, 0.80, 2.6), 'twin': (0.0, 0.92, 0.0, 0.80, 8.0)}
def side_pod(S):
    P = S['pod']; f, out, top, p = P['front'], P['out'], P['top'], P['p']; inn, foot, zc = 0.265, 0.055, 0.30
    y0, hw, up, dn = (out + inn) / 2, (out - inn) / 2, top - zc, zc - foot
    waist = {8: -0.030, 10: 0.0, 12: 0.030}[S['engine']]; back = lambda x: waist * smooth(-0.7, -1.1, x) * (1 - smooth(-1.45, -1.66, x))
    low = min(1.0, (top - 0.30) / 0.18)
    rows = [(f, y0 - 0.012, zc, hw - 0.030, up - 0.018, dn - 0.025, p), (f - 0.018, y0 - 0.006, zc, hw - 0.012, up - 0.006, dn - 0.010, p), (f - 0.07, y0, zc, hw - 0.003, up, dn - 0.003, p), (min(0.05, f - 0.25), y0, zc, hw, up, dn, p), (-0.40, y0 - 0.006, zc, hw, up * 0.97, dn, p),
            (-0.80, 0.420 + back(-0.8), 0.285, 0.205 + back(-0.8), 0.145 * (0.4 + 0.6 * low), 0.230, min(p, 4.2)), (-1.12, 0.330 + back(-1.12), 0.260, 0.165 + back(-1.12), 0.110 * (0.5 + 0.5 * low), 0.205, 3.4), (-1.42, 0.235 + back(-1.42), 0.235, 0.110 + back(-1.42), 0.070, 0.170, 2.8), (-1.66, 0.165, 0.215, 0.060, 0.040, 0.120, 2.4)]
    pod = loft('pod', rows, 'paint', n=32, steps=3)
    if S['gills'] == 'step':  # the back of it stands a step below the front
        for v in pod.data.vertices: v.co.z -= 0.035 * smooth(-0.60, -0.615, v.co.x) * smooth(0.30, 0.36, v.co.z) * (1 - smooth(-0.9, -1.3, v.co.x))
    dy, kw, dz, kh, q = MOUTH[P['mouth']]; w, h = hw * kw - 0.014, (up + dn) / 2 * kh - 0.012; yc, z = y0 - 0.008 - dy, zc + (up - dn) / 2 + 0.012 + dz * 0.4
    hole = lambda yc, w: [(f + 0.08, yc, z, w, h, h, q), (f - 0.03, yc, z, w, h, h, q), (f - 0.16, yc, z, w * 1.02, h, h, q), (f - 0.36, yc - 0.01, z, w * 0.8, h * 0.75, h * 0.8, q), (f - 0.46, yc - 0.01, z, w * 0.55, h * 0.5, h * 0.5, 3)]
    if P['mouth'] == 'twin':
        cut(pod, hole(yc + w * 0.53, w * 0.44), n=24, steps=2); cut(pod, hole(yc - w * 0.53, w * 0.44), n=24, steps=2)
    else: cut(pod, hole(yc, w), n=32, steps=2 if not P['under'] else 5)
    if P['under']:  # cut away along the foot, so that the floor stands out from under it: after the hole was made, and the hole with it, or that comes out through the skin
        for v in pod.data.vertices:
            x, y, z = v.co
            t = smooth(0.30, 0.09, z) * smooth(f + 0.02, f - 0.16, x) * smooth(-1.25, -0.75, x) * smooth(inn + 0.05, inn + 0.20, y)
            v.co.y = y - P['under'] * t
        pod.data.set_sharp_from_angle(angle=math.radians(35))
    other = pod.copy(); other.data = pod.data.copy(); scene.collection.objects.link(other); other.name = 'pod2'; flip(other)
    # The radiator, leant back in the hole and lit by what comes in: core, tanks along its ends, the pipe out of the upper one, stays across it.
    lean = math.radians(24); xr = f - 0.115; H = h * 0.94; W = w * 0.96
    # In a pod that is rounder than the radiator is square, or cut away along its foot, the corners of it would come out through the skin.
    def reach(b, side, x=f - 0.115):
        high = z + b * math.cos(lean) - 0.01; d = up if high > zc else dn
        out_ = (hw - 0.012) * max(0.0, 1 - min(1, abs(high - zc) / d) ** p) ** (1 / p) + (y0 - yc) * side
        return min(W, out_ - (P['under'] * smooth(0.30, 0.09, high) * smooth(f + 0.02, f - 0.16, x) + 0.004 if side > 0 and P['under'] else 0))
    while min(reach(b, q) for b in (-H, H) for q in (-1, 1)) < 0.35 * W: H *= 0.97
    face = lambda a, b, t: (xr - (b + H) * math.sin(lean) + t * math.cos(lean), yc + a, z + b * math.cos(lean) + t * math.sin(lean) - 0.01)
    add('core', [face(a, b, 0) for a, b in ((-reach(-H, -1), -H), (reach(-H, 1), -H), (reach(H, 1), H), (-reach(H, -1), H))], [(0, 1, 2, 3)], 'core', mirror=True)
    for b0, b1 in ((-H, -H + 0.022), (H - 0.026, H)): panel('tank', [(-reach(b0, -1), b0), (reach(b0, 1), b0), (reach(b1, 1), b1), (-reach(b1, -1), b1)], face, 0.014, 'metal', bevel=0.004, mirror=True)
    for a in (-W * 0.36, W * 0.36): panel('corestay', [(a - 0.003, -H), (a + 0.003, -H), (a + 0.003, H), (a - 0.003, H)], face, 0.007, 'metal', mirror=True)
    # A splitter stands off the tub, so that the way in is seen to be apart from it.
    plate('splitter', rounded([(f + 0.075, foot + 0.02), (f - 0.10, foot + 0.02), (f - 0.10, top - 0.03), (f + 0.02, top - 0.03)], [0.04, 0, 0, 0.03], 4), inn + (0.050 if S['pod']['mouth'] != 'slot' else 0.030), 0.006, 'carbon', bevel=0.0015)
    skins = skin('pod')
    def gill(a, b0, b1, flank, long=0.050):
        """A slot in the skin under a lip of it: up on the shoulder, or upright in the side."""
        shoot = (lambda a, b: skins.ray_cast(Vector((a, 1.2, b)), Vector((0, -1, 0)))) if flank else (lambda a, b: skins.ray_cast(Vector((a, b, 1.2)), Vector((0, 0, -1))))
        lip, slot = [], []
        # One way out for the whole of it: the skin's faces are few, and a lip that followed each of them would be ragged.
        ways = [shoot(a - long * 0.7, b0 + (b1 - b0) * i / 6)[1] for i in range(7)]
        if not all(ways): return
        way = sum(ways, Vector()).normalized()
        for i in range(7):
            b = b0 + (b1 - b0) * i / 6; high = 0.0135 * max(0.0, math.sin(math.pi * i / 6)) ** 0.45
            pts = []
            for dx, h_ in ((0, -0.0015), (long * 0.35, high * 0.45), (long * 0.72, high), (long * 0.72, high - 0.0022), (long * 0.73, 0.0006), (long * 0.73 + 0.026 * (high / 0.0135), 0.0008)):
                at, normal, *_ = shoot(a - dx, b)
                if not at: return
                pts.append(at + (way if h_ > 0.001 else normal) * h_)
            lip += pts[:4]; slot += pts[4:]
        add('podgill', lip, [(i * 4 + k, i * 4 + k + 1, i * 4 + 5 + k, i * 4 + 4 + k) for i in range(6) for k in range(3)], 'paint', mirror=True, sharp=50)
        for side in (1, -1): tiny(add('slot', slot, [(i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2) for i in range(6)], 'dark', mirror=True), side) if side > 0 else None
    style = S['gills']
    if style == 'five': [gill(-0.46 - k * 0.078, y0 - 0.105, y0 + 0.075, False) for k in range(5)]
    elif style == 'three': [gill(-0.42 - k * 0.125, y0 - 0.115, y0 + 0.085, False, 0.078) for k in range(3)]
    elif style == 'flank': [gill(-0.66 - k * 0.052, 0.17, min(0.36, top - 0.10), True, 0.036) for k in range(6)]
    elif style == 'step': [gill(-0.66 - k * 0.09, y0 - 0.10, y0 + 0.03, False, 0.060) for k in range(2)]
    if style in ('five', 'three', 'flank'):  # for the light copy: as dark as they are together
        n, x0, x1 = {'five': (5, -0.50, -0.84), 'three': (3, -0.48, -0.76), 'flank': (6, -0.68, -0.98)}[style]
        for k in range(2):
            a0 = x0 + (x1 - x0) * (k + 0.2) / 2; a1 = a0 + (x1 - x0) * 0.22; v = []
            for a, b in ((a0, 0), (a0, 1), (a1, 1), (a1, 0)):
                at, normal, *_ = skins.ray_cast(Vector((a, 1.2, 0.18 + 0.19 * b)), Vector((0, -1, 0))) if style == 'flank' else skins.ray_cast(Vector((a, y0 - 0.10 + 0.17 * b, 1.2)), Vector((0, 0, -1)))
                v.append(at + normal * 0.006)
            tiny(add('slots', v, [(0, 1, 2, 3)], 'dark', mirror=True), -1)
    # The little wings ahead of the rear wheels, from the pod's own shoulder, and the plates that turn the air round the tyres.
    at, *_ = skins.ray_cast(Vector((-0.94, 0.44, 1.2)), Vector((0, 0, -1)))
    if style != 'step':
        arm('winglet', (-0.94, 0.43, at.z + 0.012), (-1.03, 0.69, at.z + 0.035), 0.072, 0.007, 'carbon')
        plate('winglet_end', rounded([(-0.87, at.z - 0.02), (-1.11, at.z), (-1.11, at.z + 0.11), (-0.95, at.z + 0.08)], 0.03), 0.69, 0.006, 'carbon', bevel=0.0015)
    plate('coke', rounded([(-0.96, 0.06), (-1.22, 0.06), (-1.20, 0.22), (-0.98, 0.30)], [0, 0, 0.05, 0.04]), 0.60, 0.006, 'carbon', bevel=0)

def barge(S):
    """What turns the air behind the front wheels: a board bent in plan, on its stay."""
    def board(line, lo, hi, mat='paint', thick=0.005):
        path = curve([(x, y, 0) for x, y in line], 5); n = len(path); vs = []
        for i, q in enumerate(path):
            d = (path[min(n - 1, i + 1)] - path[max(0, i - 1)]).normalized(); side = Vector((-d.y, d.x, 0)); u = i / (n - 1)
            z0, z1 = float(np.interp(u, *zip(*lo))), float(np.interp(u, *zip(*hi)))
            for s, z in ((-1, z0), (-1, z1), (-0.5, z1 + 0.003), (0.5, z1 + 0.003), (1, z1), (1, z0)): vs.append(q + side * s * thick * (2.0 if z > z1 - 0.004 else 1) / 2 + Vector((0, 0, z)))
        add('barge', vs, [(i * 6 + k, i * 6 + (k + 1) % 6, i * 6 + 6 + (k + 1) % 6, i * 6 + 6 + k) for i in range(n - 1) for k in range(6)] + [tuple(range(6)), tuple((n - 1) * 6 + k for k in range(6))], mat, mirror=True, sharp=40)
    kind = S['barge']; f = S['pod']['front']
    if kind == 'tall': board([(1.02, 0.36), (0.88, 0.40), (0.74, 0.46), (0.62, 0.55)], [(0, 0.06), (1, 0.06)], [(0, 0.26), (0.35, 0.39), (1, 0.33)])
    elif kind == 'long': board([(1.00, 0.35), (0.80, 0.41), (0.56, 0.47), (0.36, 0.58)], [(0, 0.06), (1, 0.06)], [(0, 0.20), (0.4, 0.27), (0.8, 0.27), (1, 0.18)])
    elif kind == 'curl': board([(0.98, 0.42), (0.86, 0.43), (0.76, 0.48), (0.70, 0.57)], [(0, 0.06), (1, 0.06)], [(0, 0.33), (0.6, 0.36), (1, 0.22)])
    else:  # none, and a vane hung behind the wheel instead
        board([(1.00, 0.46), (0.92, 0.48), (0.84, 0.53)], [(0, 0.16), (1, 0.12)], [(0, 0.36), (1, 0.34)], 'carbon'); arm('vanestay', (0.92, 0.20, 0.35), (0.92, 0.48, 0.34), 0.016, 0.005, 'arm')
    if kind != 'vane': arm('bargestay', (0.80, 0.20, 0.23), (0.80, 0.425, 0.22), 0.018, 0.005, 'arm')

def mirror_shell(S):
    """Only the outside of it: the lip and the glass behind are every car's, and so is what is seen in them."""
    fronts = {'round': [(0.515, 0.030, 0.020, 0.018, 2.2), (0.500, 0.066, 0.038, 0.036, 2.5), (0.465, 0.097, 0.051, 0.048, 3)],
              'wedge': [(0.560, 0.020, 0.010, 0.010, 2.6), (0.530, 0.060, 0.026, 0.024, 3.0), (0.470, 0.098, 0.050, 0.046, 3.4)],
              'blade': [(0.468, 0.060, 0.030, 0.028, 3.0), (0.462, 0.088, 0.044, 0.042, 3.2), (0.445, 0.103, 0.054, 0.051, 3.4)]}[S['mirror']]
    loft('mirrorpod', [(x, MY, MZ, *q) for x, *q in fronts] + [(0.415, MY, MZ, *MIRROR)], 'paint', n=32, steps=2, cap=(False, True), mirror=True)
    if S['mirror'] == 'round': arm('mirrorstay', (0.46, 0.235, 0.545), (0.44, 0.40, 0.605), 0.022, 0.005, 'arm')
    else:
        for x in (0.50, 0.435): arm('mirrorstay', (x, 0.225, 0.548), (0.450 if x < 0.45 else 0.465, 0.415, 0.592), 0.008, 0.004, 'arm')

def legs(mat, which):
    skins = {'f': skin('tub', 'keel'), 'r': skin('gearbox', 'bell', 'web', 'diff')}
    for tag, x, y, body_y in (('f', FRONT_X, FRONT_Y - FRONT_W / 2 + 0.03, 0.11), ('r', REAR_X, REAR_Y - REAR_W / 2 + 0.04, 0.06)):
        if tag != which: continue
        lift = 0.0 if tag == 'f' else -0.02; up = 0.395 if tag == 'f' else 0.340; near = 0.24 if tag == 'f' else 0.20
        link(tag + 'lowA', (x + near, body_y * 0.6, 0.205 + lift), (x + 0.01, y, 0.165), 0.0235, 0.0080, mat, skins)
        link(tag + 'lowB', (x - 0.24, body_y, 0.205 + lift), (x - 0.01, y, 0.165), 0.0235, 0.0080, mat, skins)
        link(tag + 'upA', (x + near - 0.04, body_y * 0.6, up + lift), (x + 0.01, y, 0.455), 0.0210, 0.0070, mat, skins)
        link(tag + 'upB', (x - 0.20, body_y * 0.8, up + lift), (x - 0.01, y, 0.455), 0.0210, 0.0070, mat, skins)
        link(tag + 'push', (x + 0.03, body_y * 0.5, (0.42 if tag == 'f' else 0.33) + lift), (x, y, 0.19), 0.0125, 0.0095, mat, skins)
        link(tag + 'toe', (x + (0.13 if tag == 'f' else -0.16), body_y * 0.6, 0.30), (x + (0.12 if tag == 'f' else -0.13), y, 0.30), 0.0125, 0.0070, mat, skins)

def rain_lamp(kind):
    """In the box that every car has at its tail: bars across, bars upright, one round glass, or nine bulbs. How each of them shines is `LENS` in gl/cars.ts."""
    face = lambda a, b, t: (-2.360 - t, a, b); seen = lambda ob: ob.data.attributes.remove(ob.data.attributes['tiny'])  # from afar as well
    if kind == 'bars':
        for j in range(4): panel('lamp', rounded([(-0.038, 0.2695 + j * 0.0185), (0.038, 0.2695 + j * 0.0185), (0.038, 0.2850 + j * 0.0185), (-0.038, 0.2850 + j * 0.0185)], 0.003, 3), face, 0.008, 'lamp', bevel=0.0025)
    elif kind == 'posts':
        for y in (-0.026, 0, 0.026): panel('lamp', rounded([(y - 0.0105, 0.269), (y + 0.0105, 0.269), (y + 0.0105, 0.342), (y - 0.0105, 0.342)], 0.004, 3), face, 0.008, 'lamp', bevel=0.0025)
    elif kind == 'round': stud('lampring', (-2.361, 0, 0.3055), (-1, 0, 0), 0.0400, 0.006, 'metal', 24, dome=0.1); seen(stud('lamp', (-2.363, 0, 0.3055), (-1, 0, 0), 0.0345, 0.010, 'lamp', 20, dome=0.9))
    else:
        for y in (-0.026, 0, 0.026):
            for z in (-0.026, 0, 0.026): seen(stud('lamp', (-2.362, y, 0.3055 + z), (-1, 0, 0), 0.0112, 0.007, 'lamp', 10, dome=0.9))

def keel(S):
    """Under a nose that stands high, something for the feet of the lower arms to hold on to."""
    if skin('tub').ray_cast(Vector((1.66, 0.4, 0.20)), Vector((0, -1, 0)))[0]: return
    loft('keel', [(1.76, 0, 0.27, 0.008, 0.06, 0.03, 2.6), (1.68, 0, 0.255, 0.026, 0.08, 0.075, 3), (1.46, 0, 0.255, 0.060, 0.08, 0.075, 3), (1.20, 0, 0.26, 0.030, 0.08, 0.06, 2.6)], 'paint', n=20, steps=3)

def pipes(n):
    """Eight, ten or twelve cylinders: how many pipes there are a side, and the way out they have. All end where the flames are lit (gl/fx.ts)."""
    ends = {8: [(0.0, 0.0, 0.051, -1.835)], 10: [(0.0, 0.0, 0.041, -1.875)], 12: [(0.030, 0.0, 0.031, -1.865), (-0.034, 0.012, 0.031, -1.865)]}[n]
    for dz, dy, r, x in ends:
        lift = {8: 0.022, 10: 0.0, 12: 0.0}[n]
        tube('tailpipe', [(-1.30, 0.225 + dy * 0.4, 0.300 + dz * 0.6), (-1.46, 0.252 + dy, 0.330 + dz), (-1.64, 0.272 + dy, 0.352 + dz + lift * 0.6), (x, 0.284 + dy, 0.376 + dz + lift)], [r * 1.22, r * 1.14, r * 1.05, r], 'pipe', 18 if n < 12 else 14, mirror=True, per=4, wall=0.0028, caps=False)
        tube('clamp', [(-1.452, 0.251 + dy, 0.3285 + dz), (-1.470, 0.2535 + dy, 0.3318 + dz)], r * 1.23, 'alloy', 14, mirror=True, per=1)
    at = {8: ((0.05, 0.03), (0.05, -0.028), (-0.02, 0.055), (-0.02, -0.052)), 10: ((0.055, 0.0), (0.03, 0.050), (0.03, -0.050), (-0.025, 0.055), (-0.025, -0.052)), 12: ((0.05, 0.045), (0.06, 0.0), (0.05, -0.045), (-0.02, 0.070), (-0.03, 0.01), (-0.02, -0.065))}[n]
    for a, b in at:
        tube('primary', [(-1.00, 0.170 + a * 0.6, 0.295 + b * 1.2), (-1.16, 0.205 + a, 0.300 + b * 1.1), (-1.33, 0.232 + a * 0.45, 0.306 + b * 0.55), (-1.42, 0.245 + a * 0.2, 0.324 + b * 0.25)], {8: 0.023, 10: 0.0195, 12: 0.0175}[n], 'pipe', 7, mirror=True, per=2)

for WHO in (8, 10, 12): pipes(WHO)
for WHO, S in SHAPES.items():
    snout(S); front_wing(S); rear_wing(S); top_side(S); side_pod(S); barge(S); mirror_shell(S); keel(S); rain_lamp(S['lamp']); legs(S['arm'], 'f')
WHO = ''
legs('arm', 'r')

# --- UVs, occlusion, join, export --------------------------------------------
def team_of(name): return name.split('_', 1)[1] if name.startswith(('body_', 'nose_', 'tail_')) else ''
def lettered(ob):
    """The sheet has the name on a rear plate at x -2.10, z 0.90 and the number under it at 0.60, half a metre wide; no two teams' plates are alike, so theirs is laid down smaller and at a slant."""
    out = ENDS[SHAPES[team_of(ob['group'])]['rw']['end']]; top = max(z for _, z in out)
    def across(z):
        xs = [x0 + (x1 - x0) * (z - z0) / (z1 - z0) for (x0, z0), (x1, z1) in zip(out, out[1:] + out[:1]) if min(z0, z1) <= z < max(z0, z1)]
        return min(xs), max(xs)
    hi, lo = across(top - 0.115), across(top - 0.42); by = min(1, (hi[1] - hi[0]) / 0.60, (lo[1] - lo[0]) / 0.46)
    mid, slant = sum(hi) / 2, (sum(hi) - sum(lo)) / 2 / 0.305
    lay = lambda x, z: (-2.10 + (x - mid - slant * (z - top + 0.115)) / by, 0.90 + (z - top + 0.115) / max(by, 0.80))
    # Upright enough for no corner of the plate to be off the sheet, where it would be folded back.
    while min(lay(*q)[0] for q in out) < -2.445 and abs(slant) > 0.01: slant *= 0.9
    return lay

def project(ob):
    """Right side, left side and top strips of the livery sheet."""
    me = ob.data
    uv = me.uv_layers.new(name='UVMap')
    # A face goes with most of its neighbours, so that the seam between two strips runs clean instead of in teeth.
    kind = [0 if p.normal.z < -0.70 else 1 if p.normal.z > 0.70 else 2 if p.normal.y < 0 else 3 for p in me.polygons]
    if ob.name.startswith('rw_upper'): kind = [1] * len(kind)  # the lettering is on the one below it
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
    plain = ob.name.startswith(('mirrorpod', 'mirrorfoot', 'barge'))
    # The name on a pod is laid between where it begins and where it is slotted: no two of them begin at the same place.
    on = max(-0.18, min(0.10, SHAPES[team_of(ob['group'])]['pod']['front'] - 0.32)) if ob.name.startswith('pod') else 0
    pu = me.attributes.get('pu'); pv = me.attributes.get('pv'); bare = [m.name not in ('paint', 'helmet') for m in me.materials]
    patch = ob.name.startswith('rw_flap'); at_end = lettered(ob) if ob.name.startswith('rw_end') else None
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
            x, z = v.x, v.z
            if at_end and kind[p.index] > 1: x, z = at_end(x, z); z = min(1.10, max(0.02, z))
            along = (x - on + 2.45) / 4.9
            if patch:  # the flap has a board of its own on each side, on the margin of the plan
                back = p.normal.x < 0
                x = (-1.775 - v.y / 0.984 * 1.23) if back else (-0.475 + v.y / 0.984 * 1.23)
                uv.data[li].uv = ((x + 2.45) / 4.9, (0.01 + 0.29 * (v.z - lo) / (hi - lo)) / 2.2 * 0.5)
            elif ob.name.startswith('fw_end'):  # above the nose on the sheet, so that neither spoils the other, and a little smaller than there
                along = (2.0 + (v.x - 2.09) / 0.88 + 2.45) / 4.9; z = max(0.72, 0.85 + (v.z - 0.14) / 0.88)
                uv.data[li].uv = (along, 0.75 + z / 1.12 * 0.25) if p.normal.y < 0 else (1 - along, 0.5 + z / 1.12 * 0.25)
            elif plain:  # too small for a pattern: one colour all round
                uv.data[li].uv = ((0.2 + 2.45) / 4.9, (0.6 + 1.1) / 2.2 * 0.5)
            elif kind[p.index] == 0:  # undersides take the colour of that station and none of the lettering
                uv.data[li].uv = (along, (1.03 + 1.1) / 2.2 * 0.5)
            elif kind[p.index] == 1:
                uv.data[li].uv = (along, (v.y + 1.1) / 2.2 * 0.5)
            elif kind[p.index] == 2:
                uv.data[li].uv = (along, 0.75 + z / 1.12 * 0.25)
            else:
                uv.data[li].uv = (1 - along, 0.5 + z / 1.12 * 0.25)

# What is painted by itself, for the paint to go by (`PIECE` in gl/livery.ts): the numbers go into the cover of the shade, which nothing else uses.
PIECES = {'fw_main': 1, 'fw_flap': 1, 'fw_end': 1, 'rw_': 2, 'mirrorpod': 3, 'snorkel': 4}
groups = {}
for ob in list(scene.objects):
    project(ob)
    piece = next((n for k, n in PIECES.items() if ob.name.startswith(k)), 0)
    if piece: ob.data.attributes.new('_piece', 'FLOAT', 'POINT').data.foreach_set('value', np.full(len(ob.data.vertices), piece, np.float32))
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
scene.cycles.samples = int(os.environ.get("GP_SAMPLES", 48))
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
NEIGHBOUR = {'8': 'emerald', '10': 'tyrone', '12': 'albion'}
for ob in parts.values():
    # There are two pairs of arms in the same place.
    parts['reach'].hide_render = ob.name != 'reach'; parts['arms'].hide_render = ob.name == 'reach'; parts['clear'].hide_render = ob.name != 'clear'
    # Each team's parts in the company of its own, and what is common to all in that of one of them.
    whose = team_of(ob.name)
    for o in parts.values():
        if team_of(o.name): o.hide_render = team_of(o.name) not in ((whose, f'{SHAPES[whose]["engine"]}') if whose in SHAPES else (NEIGHBOUR.get(whose, 'emerald'), whose))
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
    # Down a dark hole there is still something to be seen of a radiator.
    slots = [m.name for m in ob.data.materials]
    shade = ob.data.color_attributes['AO'].data
    if 'core' in slots:
        for v in {v for p in ob.data.polygons if slots[p.material_index] in ('core', 'metal') for v in p.vertices}: shade[v].color = [max(0.62, q) for q in shade[v].color[:3]] + [1]
    # A corner that happens to lie under a stud or inside a neck is black by itself, and is seen as a smudge on white as far as the next ones reach.
    if team_of(ob.name):
        skin_ = {v for p in ob.data.polygons if slots[p.material_index] == 'paint' for v in p.vertices}; beside = {}
        for e in ob.data.edges:
            a, b = e.vertices
            if a in skin_ and b in skin_: beside.setdefault(a, []).append(b); beside.setdefault(b, []).append(a)
        for _ in range(2):
            now = {v: shade[v].color[0] for v in skin_}
            for v, near in beside.items():
                q = float(np.median([now[k] for k in near]))
                if now[v] < q - 0.10: shade[v].color = [q, q, q, 1]
        # A plate has corners at its edges alone, and what one of them has of a tyre's shade would be drawn right across it as a crease: evened out over each side.
        if ob.name.startswith('tail_'):
            for side in (-1, 1):
                flat = sorted({v for p in ob.data.polygons if slots[p.material_index] == 'paint' and p.normal.y * side > 0.99 and abs(p.center.y) > 0.49 for v in p.vertices}, key=int)
                for near in (-1, 1):
                    of = [v for v in flat if ob.data.vertices[v].co.y * near > 0]
                    if len(of) < 4: continue
                    m = np.array([[1, *ob.data.vertices[v].co.xz] for v in of]); fit = m @ np.linalg.lstsq(m, np.array([shade[v].color[0] for v in of]), rcond=None)[0]
                    for v, q in zip(of, fit): shade[v].color = [min(1, max(0.25, q))] * 3 + [1]
    # Paint in a gap gets some of its own colour back from what it faces: without that a red car has black holes in it.
    if ob.name == 'body' or team_of(ob.name):
        for v in {v for p in ob.data.polygons if slots[p.material_index] == 'paint' for v in p.vertices}: shade[v].color = [0.12 + 0.88 * q for q in shade[v].color[:3]] + [1]
    # The edge of the tub under the cockpit's rim is out of sight, but the long faces that begin there would carry its shade out in teeth.
    if ob.name == 'body':
        for v in {v for p in ob.data.polygons if slots[p.material_index] == 'paint' for v in p.vertices}:
            x, y, z = ob.data.vertices[v].co; near = min(math.hypot(x - q[0], y - q[1]) for q in (brim(k * math.pi / 48) for k in range(96)))
            if z > 0.5 and near < 0.04: shade[v].color = [max(0.80, q) for q in shade[v].color[:3]] + [1]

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

# The two halves of the tub are lit as one where they meet.
def mended(ob):
    me = ob.data; ns = np.empty(len(me.loops) * 3, np.float32); me.corner_normals.foreach_get('vector', ns); ns = ns.reshape(-1, 3); far = False
    for lp in me.loops:
        x, y, z = me.vertices[lp.vertex_index].co
        if abs(x - JOINT) > 1e-4: continue
        a = SEAM.get((round(y, 4), round(z, 4)))
        if a is not None and ns[lp.index] @ a > 0.7: ns[lp.index] = a; far = True
    if far: me.normals_split_custom_set(ns.tolist())
SEAM = {}
for x, y, z, n in ((v.co.x, v.co.y, v.co.z, v.normal) for v in whole_tub.vertices):
    if abs(x - JOINT) < 1e-4: SEAM[(round(y, 4), round(z, 4))] = np.array(n)
for name, ob in parts.items():
    if name.startswith('body'): mended(ob)
# A light copy for the cars further away: more of it where the outline is, which is what each team has of its own.
FAR = {'body': 0.15, 'nose': 0.3, 'tail': 0.4}
for o in stand: bpy.data.objects.remove(o)
bpy.data.objects.remove(ground)
for name in [n for n in parts if n.startswith(('body', 'nose', 'tail'))] + ['driver', 'lid', 'arms', 'wheel_front', 'wheel_rear']:
    src = parts[name]
    lo = src.copy(); lo.data = src.data.copy(); scene.collection.objects.link(lo)
    lo.name = name + '_far'; lo.data.name = lo.name
    for ob, side in ((lo, 1), (src, -1)):  # what is too small for the one, and what stands in for that and is not in the other
        if 'tiny' not in ob.data.attributes: continue
        bm = bmesh.new(); bm.from_mesh(ob.data); key = bm.faces.layers.float['tiny']
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f[key] * side > 0.5], context='FACES'); bm.to_mesh(ob.data); bm.free()
    m = lo.modifiers.new('d', 'DECIMATE'); m.ratio = FAR.get(name.split('_')[0], 0.12) if team_of(name) or name == 'body' else 0.12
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
    out, views, folded, rows = b'', [], [], []
    def planes(d, deep):
        """Each number as its difference from the one before, the low bytes of all of them first: that is what packs well. It goes round, as the numbers themselves do."""
        d = np.diff(d.astype(np.int64), axis=0, prepend=0); half = 1 << (8 * deep - 1); d = (d + half) % (2 * half) - half; d = np.where(d >= 0, d * 2, -d * 2 - 1).astype(np.uint32)
        return b''.join(((d[:, k] >> s) & 255).astype(np.uint8).tobytes() for k in range(d.shape[1]) for s in range(0, 8 * deep, 8))
    def list_of(a):
        v = j['bufferViews'][a['bufferView']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); w = wide[a['type']]
        return np.frombuffer(blob, kind[a['componentType']], a['count'] * w, o).reshape(-1, w)
    def write(a, d, code, type_, norm):
        nonlocal out
        a.update(bufferView=len(views), componentType=code, type=type_, byteOffset=0); a.pop('normalized', None)
        if norm: a['normalized'] = True
        whole = np.round(d * 4096).astype(np.int64) if d.dtype == np.float32 else d
        deep = 3 if d.dtype in (np.float32, np.uint32) else d.dtype.itemsize
        rows.append([code, len(d), d.shape[1], deep]); folded.append(planes(whole, deep))
        b = d.tobytes(); views.append({'buffer': 0, 'byteOffset': len(out), 'byteLength': len(b)}); out += b + bytes(-len(b) % 4)
    # Read before anything is written: two shapes may have a list in common.
    was = {id(a): list_of(a) for a in j['accessors']}; read = lambda a: was[id(a)]
    done = set()
    for m in j['meshes']:
        for p in m['primitives']:
            # The corners in the order in which the triangles come by them.
            ix = read(j['accessors'][p['indices']]).ravel(); _, first = np.unique(ix, return_index=True); order = ix[np.sort(first)]; place = np.zeros(ix.max() + 1, ix.dtype); place[order] = np.arange(len(order))
            piece = p['attributes'].pop('_PIECE', None); painted = j['materials'][p['material']]['name'] == 'paint'; which = read(j['accessors'][piece])[:, 0][order] if piece is not None and painted else 0
            for k, i in [*p['attributes'].items(), ('INDEX', p['indices'])]:
                if i in done: continue
                done.add(i); a = j['accessors'][i]; d = place[read(a)] if k == 'INDEX' else read(a)[order]; a['count'] = len(d)
                if k == 'NORMAL': write(a, np.round(np.pad(d, ((0, 0), (0, 1))) * 127).astype(np.int8), 5120, 'VEC4', True); a.pop('min', None); a.pop('max', None)
                elif k.startswith('COLOR') or k == '_ARM':
                    d = d / (65535 if d.dtype == np.uint16 else 255 if d.dtype == np.uint8 else 1)
                    d = np.round(np.clip(np.pad(d, ((0, 0), (0, 4 - d.shape[1])), constant_values=1), 0, 1) * 255)
                    if k.startswith('COLOR'): d[:, 3] = 255 - 40 * np.round(which)
                    write(a, d.astype(np.uint8), 5121, 'VEC4', True)
                # The sheet's corners in two bytes each, to an eighth thousandth of it.
                elif k == 'TEXCOORD_0' and painted: write(a, (np.round(np.clip(d, 0, 1) * 8191) * 8).astype(np.uint16), 5123, 'VEC2', True); a.pop('min', None); a.pop('max', None)
                # Places and pictures to a quarter of a millimetre: what is finer cannot be seen, and packs badly.
                else: write(a, np.round(d * 4096).astype(np.float32) / np.float32(4096) if d.dtype == np.float32 else d, a['componentType'], a['type'], False)
    j['bufferViews'] = views; j['buffers'] = [{'byteLength': len(out)}]
    t = json.dumps(j, separators=(',', ':')).encode(); t += b' ' * (-len(t) % 4)
    if os.environ.get('GP_PLAIN'): open(os.environ['GP_PLAIN'], 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(t) + len(out)) + struct.pack('<I4s', len(t), b'JSON') + t + struct.pack('<I4s', len(out), b'BIN\0') + out)
    # Folded and packed, and put right by the page (`unfold` in gl/pack.ts), because hardly any server does it for a file of this kind.
    head = json.dumps(rows, separators=(',', ':')).encode()
    open(path, 'wb').write(gzip.compress(struct.pack('<4sII', b'FOLD', len(head), len(t)) + head + t + b''.join(folded), 9, mtime=0))
squeeze(os.path.join(OUT, 'car.glb'))
print('SIZE', os.path.getsize(os.path.join(OUT, 'car.glb')))
