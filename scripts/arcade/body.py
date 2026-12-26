"""Bodies for the arcade's rendered figures: bones fattened into muscle and fused into one skin, horns, blades, cloth.

x runs forward, y to the figure's left, z up. `fresh()` clears the scene and gives the figure a new root to stand on.
"""
import math
import numpy as np
import bpy
import bmesh

V = lambda *a: np.array(a, float)
_root = [None]


def root():
    return _root[0]


def fresh():
    for o in list(bpy.data.objects):
        if o.type in ('MESH', 'CURVE', 'EMPTY'): bpy.data.objects.remove(o, do_unlink=True)
    for m in list(bpy.data.meshes): bpy.data.meshes.remove(m)
    for c in list(bpy.data.curves): bpy.data.curves.remove(c)
    _root[0] = bpy.data.objects.new('root', None); bpy.context.scene.collection.objects.link(_root[0])
    return _root[0]


def basis(z):
    z = z / (np.linalg.norm(z) + 1e-9)
    a = V(0, 1, 0) if abs(z[1]) < 0.9 else V(1, 0, 0)
    x = np.cross(a, z); x /= np.linalg.norm(x)
    return x, np.cross(z, x), z


def bone(a, b, ra, rb, seg=18, rings=6, flat=1.0):
    """A tapered capsule's vertices and faces; `flat` squashes it across its second axis."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    x, y, z = basis(b - a if np.linalg.norm(b - a) > 1e-6 else V(0, 0, 1))
    rows = [(a, ra, t) for t in np.linspace(-math.pi / 2, 0, rings)] + [(b, rb, t) for t in np.linspace(0, math.pi / 2, rings)]
    th = np.linspace(0, math.tau, seg, endpoint=False)
    P = np.concatenate([c + z * r * math.sin(t) + (x[None] * np.cos(th)[:, None] + y[None] * np.sin(th)[:, None] * flat) * r * max(math.cos(t), 0.02) for c, r, t in rows])
    i = np.arange((len(rows) - 1) * seg); j = (i // seg) * seg + (i + 1) % seg
    F = np.stack([i, j, j + seg, i + seg], 1)
    caps = [list(range(seg))[::-1], list(range((len(rows) - 1) * seg, len(rows) * seg))]
    return P, F.tolist() + caps


def egg(at, r, rot=None):
    P, F = bone(V(0, 0, 0), V(0, 0, 1e-7), 1, 1)
    P = P * np.array(r)
    if rot is not None: P = P @ np.array(rot).T
    return P + np.asarray(at, float), F


def flesh(name, parts, mat, voxel=0.34, relax=5):
    """Fuse overlapping parts into one skin."""
    vs, fs, n = [], [], 0
    for P, F in parts:
        vs.append(P); fs += [[k + n for k in f] for f in F]; n += len(P)
    me = bpy.data.meshes.new(name); me.from_pydata(np.concatenate(vs).tolist(), [], fs)
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); o.parent = _root[0]
    me.materials.append(mat)
    m = o.modifiers.new('r', 'REMESH'); m.mode, m.voxel_size, m.use_smooth_shade = 'VOXEL', voxel, True
    if relax:
        m = o.modifiers.new('s', 'SMOOTH'); m.factor, m.iterations = 0.5, relax
    return o


def solid(name, verts, faces, mat, bevel=0.0, smooth=False):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in verts], [], faces); me.materials.append(mat)
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); o.parent = _root[0]
    if bevel:
        m = o.modifiers.new('b', 'BEVEL'); m.width, m.segments, m.limit_method = bevel, 2, 'ANGLE'
    if smooth:
        for p in me.polygons: p.use_smooth = True
    return o


def horn(pts, radii, mat, seg=12):
    """A tapering horn, claw, ear or tail through `pts`."""
    pts = [np.asarray(p, float) for p in pts]
    # A curve through the points, resampled finely.
    t = np.linspace(0, len(pts) - 1, 6 * (len(pts) - 1) + 1)
    P = np.array(pts)
    pad = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]])
    out = []
    for u in t:
        k = min(int(u), len(pts) - 2); f = u - k; a, b, c, d = pad[k:k + 4]
        out.append(0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f ** 3))
    r = np.interp(t, range(len(radii)), radii)
    th = np.linspace(0, math.tau, seg, endpoint=False); rows = []
    for k, p in enumerate(out):
        x, y, _ = basis(out[min(k + 1, len(out) - 1)] - out[max(k - 1, 0)])
        rows.append(p + (x[None] * np.cos(th)[:, None] + y[None] * np.sin(th)[:, None]) * r[k])
    n = len(rows)
    F = [[i * seg + j, i * seg + (j + 1) % seg, (i + 1) * seg + (j + 1) % seg, (i + 1) * seg + j] for i in range(n - 1) for j in range(seg)]
    F += [list(range(seg)), list(range((n - 1) * seg, n * seg))]
    return solid('horn', np.concatenate(rows), F, mat, smooth=True)


def blade(points, thick, mat, at, along, across):
    """A flat shape in (along, across) coordinates, edge-on to nothing: thickest at its middle."""
    along, across = along / np.linalg.norm(along), across / np.linalg.norm(across)
    nrm = np.cross(along, across); nrm /= np.linalg.norm(nrm)
    P = [at + along * u + across * v for u, v in points]; mid = sum(P) / len(P)
    n = len(P)
    return solid('blade', P + [mid + nrm * thick, mid - nrm * thick], [[i, (i + 1) % n, n] for i in range(n)] + [[(i + 1) % n, i, n + 1] for i in range(n)], mat)


def sheetof(rows, mat, thick=0.25):
    """Cloth from rows of points."""
    m, n = len(rows), len(rows[0])
    F = [[i * n + j, i * n + j + 1, (i + 1) * n + j + 1, (i + 1) * n + j] for i in range(m - 1) for j in range(n - 1)]
    o = solid('cloth', [p for r in rows for p in r], F, mat, smooth=True)
    s = o.modifiers.new('u', 'SUBSURF'); s.levels = s.render_levels = 1
    s = o.modifiers.new('t', 'SOLIDIFY'); s.thickness = thick; s.offset = 0
    return o


def swing(a, out=0.0):
    """The way a limb points: `a` degrees forward of straight down, leaning `out` to its own side (+y)."""
    a = math.radians(a)
    d = V(math.sin(a), out, -math.cos(a)); return d / np.linalg.norm(d)


def leg_at(p, stand=0.5):
    """Where a foot is in its step at phase `p` (0..1): forward from -1 to 1, and how high it is lifted."""
    p %= 1
    if p < stand: return 1 - 2 * p / stand, 0.0
    t = (p - stand) / (1 - stand)
    return -math.cos(t * math.pi), math.sin(t * math.pi)


def knee(hip, foot, l1, l2, side=1):
    """The knee of a two-bone leg, bent forwards (`side` 1) or, for a hind leg's hock, back (-1)."""
    d = foot - hip; L = min(np.linalg.norm(d), (l1 + l2) * 0.998); u = d / np.linalg.norm(d)
    a = (l1 * l1 - l2 * l2 + L * L) / (2 * L); h = math.sqrt(max(0, l1 * l1 - a * a))
    f = V(1, 0, 0) - u * u[0]; f /= np.linalg.norm(f)
    return hip + u * a + f * h * side


def rx(p, about, deg):
    """Pitch a point forward about a point."""
    a = math.radians(deg); q = np.asarray(p, float) - about
    return about + V(q[0] * math.cos(a) + q[2] * math.sin(a), q[1], -q[0] * math.sin(a) + q[2] * math.cos(a))
