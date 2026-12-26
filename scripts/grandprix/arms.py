"""The driver's arms for car.py: MakeHuman's arm and hand (CC0), closed on the wheel and dressed in gloves and draped sleeves.

`build()` gives the left arm in the car's axes (x forward, y left, z up): vertices, faces, a material and a tint for each
part, and how far every vertex goes with the upper arm, the two halves of the forearm and the hand. The right is its mirror.
"""
import json, math, os
import bpy, bmesh
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from scipy.optimize import minimize
import places
from body import SRC

# The wheel, shared with car.py, and with createHands in gl/cars.ts.
HUB = np.array([0.335, 0.0, 0.535]); TILT = math.radians(24)
A = np.array([math.cos(TILT), 0, -math.sin(TILT)])     # along the column, away from the driver
U0 = U = np.array([math.sin(TILT), 0, math.cos(TILT)])      # up the face of the wheel
R0 = R = np.array([0.0, 1.0, 0.0])
RIM, THICK = 0.135, 0.0155
SHOULDER = np.array([-0.135, 0.178, 0.545])
LONG = (0.262, 0.262)                                  # shoulder to elbow, elbow to wrist

unit = lambda v: v / np.linalg.norm(v)
def spin(axis, a):
    x, y, z = unit(np.asarray(axis, float)); c, s = math.cos(a), math.sin(a)
    return np.array([[c + x * x * (1 - c), x * y * (1 - c) - z * s, x * z * (1 - c) + y * s], [y * x * (1 - c) + z * s, c + y * y * (1 - c), y * z * (1 - c) - x * s], [z * x * (1 - c) - y * s, z * y * (1 - c) + x * s, c + z * z * (1 - c)]])
def between(a, b):
    a, b = unit(a), unit(b); v = np.cross(a, b); s = np.linalg.norm(v)
    return np.eye(3) if s < 1e-9 else spin(v, math.atan2(s, a @ b))
frame = lambda h, x: (lambda q: np.stack([h, q, np.cross(h, q)], 1))(unit(x - h * (x @ h)))
step = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))

def raw():
    """The left arm as MakeHuman has it, in the car's axes, with its bones and weights."""
    text = places.get(SRC + '3dobjs/base.obj', 'mh-base.obj').decode(); V, faces, part = [], [], ''
    for line in text.splitlines():
        w = line.split()
        if not w: continue
        if w[0] == 'v': V.append([float(c) for c in w[1:4]])
        elif w[0] == 'g': part = w[1]
        elif w[0] == 'f' and part == 'body': faces.append([int(c.split('/')[0]) - 1 for c in w[1:]])
    V = np.array(V)
    for line in places.get(SRC + 'targets/macrodetails/caucasian-male-young.target', 'mh-male.target').decode().splitlines():
        w = line.split()
        if len(w) == 4 and w[0].isdigit(): V[int(w[0])] += [float(c) for c in w[1:]]
    used = np.unique(np.concatenate(faces)); V *= 1.75 / np.ptp(V[used, 1])
    V = V[:, [2, 0, 1]]
    skel = json.loads(places.get(SRC + 'rigs/default.mhskel', 'mh.mhskel')); rig = json.loads(places.get(SRC + 'rigs/default_weights.mhw', 'mh.mhw'))['weights']
    joint = lambda name: V[skel['joints'][name]].mean(0)
    names = [b for b in skel['bones'] if b.endswith('.L') and b.startswith(('upperarm', 'lowerarm', 'wrist', 'metacarpal', 'finger', 'shoulder01'))]
    bones = {b: (joint(skel['bones'][b]['head']), joint(skel['bones'][b]['tail'])) for b in names}
    W = {b: np.zeros(len(V)) for b in names}
    for b in names:
        for i, s in rig.get(b, []): W[b][i] = s
    return V, faces, bones, W

def solid(p, reach=0.0):
    """How far a point is from the wheel: its rim and the ends of its spokes."""
    q = np.atleast_2d(p) - HUB; a = q @ A; y = q @ R; u = q @ U; rho = np.hypot(y, u)
    rim = np.hypot(rho - RIM, a) - THICK
    d = np.maximum(np.maximum(np.abs(u) - 0.013, np.abs(a) - 0.005), rho - RIM)
    return np.minimum(rim, d) - reach

HOLD = 0.13                                            # where on the rim: a quarter to three, and a little above
def pose(V, bones, W):
    G, at = {}, {}
    R = math.cos(HOLD) * R0 + math.sin(HOLD) * U0; U = math.cos(HOLD) * U0 - math.sin(HOLD) * R0
    head = lambda b: bones[b][0]
    grip = HUB + RIM * R
    # The hand: palm against the outside of the rim, fingers going forward and round it, the wrist lower than the knuckles.
    mcp = [head(f'finger{f}-1.L') for f in (2, 3, 4, 5)]
    h0 = unit(mcp[1] - head('wrist.L')); F0 = frame(h0, mcp[0] - mcp[3])
    tip = bones['finger3-3.L'][1] - mcp[1]
    assert tip @ F0[:, 2] > 0, 'the palm faces the other way'
    lift, yaw = math.radians(27), math.radians(9)
    h = unit(A * math.cos(lift) + U * math.sin(lift) - R * math.sin(yaw))
    F1 = frame(h, U + 0.10 * R)
    H = F1 @ F0.T
    wrist = grip - F1[:, 0] * 0.074 - F1[:, 2] * 0.031 - F1[:, 1] * 0.004
    # Two bones of fixed length, the elbow hanging down and a little out.
    way = wrist - SHOULDER; far = np.linalg.norm(way); d = way / far
    a = (LONG[0] ** 2 - LONG[1] ** 2 + far ** 2) / (2 * far); drop = math.sqrt(max(0, LONG[0] ** 2 - a * a))
    pole = np.array([0, 0.16, -1.0]); pole = unit(pole - d * (pole @ d)); elbow = SHOULDER + d * a + pole * drop
    s0, e0, w0 = head('upperarm01.L'), head('lowerarm01.L'), head('wrist.L')
    up = between(e0 - s0, elbow - SHOULDER); fo = between(w0 - e0, wrist - elbow)
    # What the hand turns about the forearm is shared out along it.
    axis = unit(wrist - elbow); rel = H @ fo.T; twist = math.atan2(axis @ np.array([rel[2, 1] - rel[1, 2], rel[0, 2] - rel[2, 0], rel[1, 0] - rel[0, 1]]), np.trace(rel) - 1)
    stretch = lambda p, a0, b0, a1, b1, M: a1 + M @ (p - a0) + unit(b1 - a1) * ((p - a0) @ unit(b0 - a0)) * (np.linalg.norm(b1 - a1) / np.linalg.norm(b0 - a0) - 1)
    put = {}
    for b in ('shoulder01.L', 'upperarm01.L', 'upperarm02.L'): put[b] = lambda p, M=up: np.apply_along_axis(lambda q: stretch(q, s0, e0, SHOULDER, elbow, M), 1, p)
    for b, share in (('lowerarm01.L', 0.3), ('lowerarm02.L', 0.75)): put[b] = lambda p, M=spin(axis, twist * share) @ fo: np.apply_along_axis(lambda q: stretch(q, e0, w0, elbow, wrist, M), 1, p)
    for b in bones:
        if b.startswith(('wrist', 'metacarpal')): G[b], at[b] = H, wrist + H @ (head(b) - w0)
    n = F1[:, 2]
    size = {2: 0.0098, 3: 0.0100, 4: 0.0094, 5: 0.0084}
    def seg(p, q, k=9): return p + (q - p) * np.linspace(0.12, 1, k)[:, None]
    for f in (2, 3, 4, 5):
        M = H; p = wrist + H @ (head(f'finger{f}-1.L') - w0)
        # Fingers lie side by side.
        M = spin(n, {2: -0.02, 3: 0.0, 4: 0.03, 5: 0.10}[f]) @ M
        for j, most in ((1, 98), (2, 105), (3, 62)):
            b = f'finger{f}-{j}.L'; v = bones[b][1] - bones[b][0]; axis_ = unit(np.cross(M @ unit(v), n)) if j == 1 else ax_
            ax_ = axis_; best = M
            for deg in np.arange(-10, most, 1.0):
                Q = spin(axis_, math.radians(deg)) @ M
                if solid(seg(p, p + Q @ v)).min() < size[f] * (1 - 0.06 * j) + 0.0012 and deg > -9: break
                best = Q
            M = best; G[b], at[b] = M, p; p = p + M @ v
    # The thumb comes over the driver's side of the rim and hooks down inside it. Its joints are found by asking for where they should be.
    b1, b2, b3 = (f'finger1-{j}.L' for j in (1, 2, 3)); p1 = wrist + H @ (head(b1) - w0)
    def ring(a, back, out=0.0): return HUB + (RIM + out) * (math.cos(a) * R + math.sin(a) * U) - A * back
    want = (ring(0.20, 0.0300, 0.000), ring(0.36, 0.0190, -0.0235), )
    vs = [bones[b][1] - bones[b][0] for b in (b1, b2, b3)]
    def chain(x):
        M, p, out = H, p1, []
        for j in range(3):
            r = x[3 * j:3 * j + 3]; a = np.linalg.norm(r); M = (spin(r, a) if a > 1e-8 else np.eye(3)) @ M; out.append((M, p)); p = p + M @ vs[j]
        return out, p
    def cost(x):
        ch, end = chain(x); pts = np.concatenate([seg(ch[j][1], (ch[j + 1][1] if j < 2 else end)) for j in range(3)])
        return 900 * np.sum((ch[2][1] - want[0]) ** 2) + 1800 * np.sum((end - want[1]) ** 2) + 0.010 * np.sum(x ** 2) + 4e4 * np.sum(np.clip(0.0118 - solid(pts), 0, 1) ** 2)
    x = min((minimize(cost, s, method='BFGS') for s in (np.zeros(9), np.full(9, 0.15), np.full(9, -0.15))), key=lambda r: r.fun).x
    ch, end = chain(x)
    for b, (M, p) in zip((b1, b2, b3), ch): G[b], at[b] = M, p
    print('thumb', np.linalg.norm(end - want[1]).round(4), np.degrees([np.linalg.norm(x[k:k + 3]) for k in (0, 3, 6)]).round())
    out = np.zeros_like(V); tot = np.zeros(len(V))
    for b, w in W.items():
        m = w > 0
        q = put[b](V[m]) if b in put else at[b] + (V[m] - bones[b][0]) @ G[b].T
        out[m] += q * w[m][:, None]; tot[m] += w[m]
    keep = tot > 0.5; out[keep] /= tot[keep][:, None]
    return out, keep, elbow, wrist, F1, G, at


def co(o):
    a = np.empty(len(o.data.vertices) * 3); o.data.vertices.foreach_get('co', a); return a.reshape(-1, 3)
def normals(o):
    a = np.empty(len(o.data.vertices) * 3); o.data.vertices.foreach_get('normal', a); return a.reshape(-1, 3)
def put_(o, a): o.data.vertices.foreach_set('co', a.ravel()); o.data.update()
def mesh(name, v, f, fields=()):
    m = bpy.data.meshes.new(name); m.from_pydata([tuple(map(float, q)) for q in v], [], [tuple(int(i) for i in q) for q in f])
    for k, a in fields: m.attributes.new(k, 'FLOAT', 'POINT').data.foreach_set('value', np.asarray(a, np.float32))
    o = bpy.data.objects.new(name, m); bpy.context.scene.collection.objects.link(o)
    for p in m.polygons: p.use_smooth = True
    return o
def field(o, k):
    a = np.empty(len(o.data.vertices), np.float32); o.data.attributes[k].data.foreach_get('value', a); return a.astype(float)
def mod(o, kind, **kw):
    m = o.modifiers.new(kind, kind)
    for a, b in kw.items(): setattr(m, a, b)
    return m
def settle(o):
    dg = bpy.context.evaluated_depsgraph_get(); m = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); o.data = m
def relax(o, rounds, amount=0.5, where=None):
    bm = bmesh.new(); bm.from_mesh(o.data); vs = [v for v in bm.verts if not v.is_boundary and (where is None or where[v.index])]
    for _ in range(rounds): bmesh.ops.smooth_vert(bm, verts=vs, factor=amount, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bm.to_mesh(o.data); bm.free(); o.data.update()
def even(o, v, rounds):
    e = np.empty(len(o.data.edges) * 2, int); o.data.edges.foreach_get('vertices', e); e = e.reshape(-1, 2); n = np.bincount(e.ravel(), minlength=len(v))
    for _ in range(rounds): v = 0.5 * v + 0.5 * (np.bincount(e[:, 0], v[e[:, 1]], len(v)) + np.bincount(e[:, 1], v[e[:, 0]], len(v))) / n
    return v

def build():
    """Needs an empty scene, and leaves its own things in it."""
    V, faces, bones, W = raw(); P, keep, elbow, wrist, F1, G, at = pose(V, bones, W)
    fs = [f for f in faces if all(keep[i] for i in f)]
    fore = unit(wrist - elbow); reach = (P - elbow) @ fore / LONG[1]
    hand = sum(w for b, w in W.items() if b.startswith(('wrist', 'meta', 'finger')))
    def sub(name, ok, *fields):
        f_ = [f for f in fs if all(ok[i] for i in f)]; ids = np.unique(np.concatenate(f_)); back = {int(i): n for n, i in enumerate(ids)}
        return mesh(name, P[ids], [[back[int(i)] for i in f] for f in f_], [(k, a[ids]) for k, a in fields])
    # Which side of a seam: the palm and the insides of the fingers are leather, judged on the open hand.
    me = mesh('open', V[keep], [[int(np.searchsorted(np.nonzero(keep)[0], i)) for i in f] for f in fs]); n0 = np.zeros_like(V); n0[keep] = normals(me); bpy.data.objects.remove(me)
    w0 = bones['wrist.L'][0]; m3 = bones['finger3-1.L'][0]; h0 = unit(m3 - w0); f0 = frame(h0, bones['finger2-1.L'][0] - bones['finger5-1.L'][0]); palm = np.zeros(len(V))
    palm = n0 @ f0[:, 2]
    for b, w in W.items():
        if b.startswith('finger'):
            d = unit(bones[b][1] - bones[b][0]); q = unit(f0[:, 2] - d * (d @ f0[:, 2])) if not b.startswith('finger1') else unit(np.cross(d, np.cross(f0[:, 2] * 0.6 + f0[:, 1] * -0.8, d)))
            palm = palm * (1 - w) + (n0 @ q) * w
    along = (V - w0) @ h0
    along = np.where(along < 0, (V - w0) @ unit(w0 - bones['lowerarm01.L'][0]), along)
    glove = sub('glove', (reach > 0.84) | (hand > 0.5), ('palm', palm), ('along', along), ('hand', np.clip(hand, 0, 1)), ('reach', np.where(hand > 0.9, 2, reach)))
    mod(glove, 'SUBSURF', levels=1, render_levels=1); settle(glove); relax(glove, 3)
    r = field(glove, 'reach'); p = co(glove) + normals(glove) * 0.0021
    for _ in range(4):  # nothing goes into the wheel
        d = solid(p); m = d < 0.0006
        if not m.any(): break
        g = np.stack([(solid(p[m] + e) - solid(p[m] - e)) / 2e-4 for e in np.eye(3) * 1e-4], 1); g /= np.linalg.norm(g, axis=1)[:, None] + 1e-9
        p[m] += g * (0.0006 - d[m])[:, None]
    put_(glove, p)

    # The sleeve: a tube laid along the arm with cloth to spare, and let go.
    n, m = 150, 48; t = np.linspace(0, 1, n); path = np.where(t[:, None] < 0.5, SHOULDER + (elbow - SHOULDER) * t[:, None] * 2, elbow + (wrist - elbow) * (t[:, None] * 2 - 1))
    for _ in range(40): path[1:-1] = 0.5 * path[1:-1] + 0.25 * (path[:-2] + path[2:])
    path = path[: int(n * 0.93)]; n = len(path); t = t[:n]
    T = np.gradient(path, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]
    wide = np.interp(t, [0, 0.12, 0.35, 0.5, 0.62, 0.8, 0.90, 0.97], [0.064, 0.063, 0.057, 0.055, 0.053, 0.045, 0.0365, 0.034])
    side = unit(np.cross(T[0], [0, 1, 0.2])); verts, tri = [], []
    for k in range(n):
        side = unit(side - T[k] * (side @ T[k])); up = np.cross(T[k], side)
        for j in range(m):
            a = 2 * math.pi * j / m; verts.append(path[k] + (side * math.cos(a) + up * math.sin(a)) * wide[k])
            if k < n - 1: tri.append((k * m + j, k * m + (j + 1) % m, k * m + m + (j + 1) % m, k * m + m + j))
    T_ = np.repeat(t, m); sleeve = mesh('sleeve', verts, tri, [('along', T_), ('round', np.tile(np.arange(m) / m, n))])
    arm = sub('arm', reach < 1.05); mod(arm, 'SUBSURF', levels=1, render_levels=1); settle(arm); mod(arm, 'COLLISION'); arm.collision.thickness_outer = 0.003; arm.collision.cloth_friction = 14
    g = sleeve.vertex_groups.new(name='pin'); pin = np.maximum(step(0.03, 0.0, T_), step(0.875, 0.905, T_))
    for i in np.nonzero(pin > 0.02)[0]: g.add([int(i)], float(pin[i]), 'REPLACE')
    # Cut longer than the arm, so that it gathers.
    sleeve.shape_key_add(name='Basis'); k_ = sleeve.shape_key_add(name='cut'); cut = np.zeros((n * m, 3)); run = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]) * 1.30
    for k in range(n):
        for j in range(m): cut[k * m + j] = (run[k], wide[k] * 1.05 * math.cos(2 * math.pi * j / m), wide[k] * 1.05 * math.sin(2 * math.pi * j / m))
    k_.data.foreach_set('co', cut.ravel()); k_.value = 0
    c = mod(sleeve, 'CLOTH'); s = c.settings; s.quality = 7; s.mass = 0.28; s.tension_stiffness = s.compression_stiffness = 24; s.shear_stiffness = 9; s.bending_stiffness = 0.1; s.air_damping = 3
    s.vertex_group_mass = 'pin'; s.pin_stiffness = 1; s.rest_shape_key = k_; s.shrink_min = s.shrink_max = -0.02; c.collision_settings.distance_min = 0.003; c.collision_settings.collision_quality = 3
    c.collision_settings.use_self_collision = True; c.collision_settings.self_distance_min = 0.002
    last = 40; c.point_cache.frame_end = last
    for f in range(1, last + 1): bpy.context.scene.frame_set(f)
    p = co(sleeve.evaluated_get(bpy.context.evaluated_depsgraph_get())); sleeve.modifiers.clear(); sleeve.shape_key_clear(); put_(sleeve, p); relax(sleeve, 1, 0.4)
    # Creases on top of what the cloth did: short ridges that wind part of the way round, crowded inside the elbow and above the cuff.
    rng = np.random.default_rng(7); p = co(sleeve); th = np.tile(np.arange(m) / m * 2 * math.pi, n); run = np.repeat(np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]), m); push = np.zeros(len(p)); long_ = run.max()
    for q in range(46):
        c0 = long_ * (rng.normal(0.52, 0.09) if q % 3 == 0 else rng.uniform(0.60, 0.97) if q % 3 == 1 else rng.uniform(0.1, 0.95)); phi = rng.uniform(0, 2 * math.pi); d = (th - phi + math.pi) % (2 * math.pi) - math.pi
        wide_ = rng.uniform(0.0055, 0.010); x = (run - c0 - d * rng.uniform(-0.022, 0.022) - 0.004 * np.sin(d * 2 + q)) / wide_
        push += rng.uniform(0.0016, 0.0042) * np.exp(-(d / rng.uniform(0.5, 1.2)) ** 2) * (np.exp(-x * x) - 0.55 * np.exp(-((np.abs(x) - 1.5) / 0.9) ** 2))
    put_(sleeve, p + normals(sleeve) * (push * step(long_, long_ - 0.03, run))[:, None]); relax(sleeve, 1, 0.3)
    bpy.data.objects.remove(arm)

    # The gauntlet: whatever is there, sleeve or wrist, and a little more, with a rolled hem.
    trees = [BVHTree.FromPolygons([Vector(q) for q in co(o)], [tuple(f.vertices) for f in o.data.polygons]) for o in (sleeve, glove)]
    nk, na = 26, 48; ks = np.linspace(1.02, 0.70, nk); side = unit(np.cross(fore, [0, 0, 1])); up = np.cross(side, fore); rad = np.zeros((nk, na))
    for i, k in enumerate(ks):
        for j in range(na):
            d = Vector(side * math.cos(2 * math.pi * j / na) + up * math.sin(2 * math.pi * j / na)); o_ = Vector(elbow + fore * LONG[1] * k)
            for t_ in trees:
                h_ = t_.ray_cast(o_ + d * 0.075, -d, 0.075)
                if h_[0] is not None: rad[i, j] = max(rad[i, j], 0.075 - h_[3])
    for _ in range(3): rad = np.maximum(rad, (np.roll(rad, 1, 1) + np.roll(rad, -1, 1)) / 2)
    # It widens before the sleeve begins, so that no edge of cloth looks out between them.
    grown = np.stack([rad[max(0, i - 1):i + 5].max(0) for i in range(nk)]); rad = np.where((ks < 0.985)[:, None], grown, rad)
    for _ in range(4): rad[1:-1] = 0.25 * (rad[:-2] + rad[2:]) + 0.5 * rad[1:-1]
    flat = step(1.01, 0.97, ks); rad += (-0.0015 + 0.0050 * flat + 0.002 * step(0.86, 0.70, ks))[:, None]
    rows = [(k, rad[i]) for i, k in enumerate(ks)] + [(ks[-1] - 0.006, rad[-1] + 0.0008), (ks[-1] - 0.011, rad[-1] - 0.0008), (ks[-1] - 0.008, rad[-1] - 0.0032), (ks[-1] + 0.03, rad[-1] - 0.0045)]
    gv = [elbow + fore * LONG[1] * k + (side * math.cos(2 * math.pi * j / na) + up * math.sin(2 * math.pi * j / na)) * r[j] for k, r in rows for j in range(na)]
    gf = [(i * na + j, i * na + (j + 1) % na, (i + 1) * na + (j + 1) % na, (i + 1) * na + j) for i in range(len(rows) - 1) for j in range(na)]
    cuff = mesh('cuff', gv, gf, [('palm', np.array([-(q[0] @ F1[:, 2]) * 0 - 1 for q in zip(gv)])), ('along', np.repeat([(k - 1) * LONG[1] for k, _ in rows], na)), ('hand', np.repeat(step(0.97, 1.03, np.array([k for k, _ in rows])), na))])

    out = []
    for o, name in ((glove, 'glove'), (cuff, 'glove'), (sleeve, 'suit')):
        p = co(o); o.data.calc_loop_triangles()
        d = (p - elbow) @ fore / LONG[1]; q = (p - SHOULDER) @ unit(elbow - SHOULDER) / LONG[0]
        # Upper arm, near and far forearm, hand.
        if name == 'glove': h = step(0.5, 1, field(o, 'hand')); s = np.zeros(len(p))
        else: h = np.zeros(len(p)); a = field(o, 'along'); s = 1 - step(0.41, 0.59, a)
        far = step(0.15, 0.85, d) * (1 - s)
        w = np.stack([s, (1 - s - far) * (1 - h), far * (1 - h), h], 1); w[:, 3] += (1 - w.sum(1))
        pat = np.stack([even(o, field(o, 'palm'), 3), field(o, 'along')], 1) if name == 'glove' else np.stack([field(o, 'round'), field(o, 'along')], 1)
        out.append(dict(name=name, v=p, f=[tuple(q.vertices) for q in o.data.polygons], w=w, pat=pat)); bpy.data.objects.remove(o)
    return dict(parts=out, elbow=elbow, wrist=wrist)

def kept():
    """`build()`, remembered between runs: the cloth takes a while."""
    import hashlib, pickle
    path = os.path.join(places.CACHE, 'arms-' + hashlib.md5(open(__file__, 'rb').read()).hexdigest()[:10] + '.pkl')
    if not os.path.exists(path):
        bpy.ops.wm.read_factory_settings(use_empty=True); d = build(); os.makedirs(places.CACHE, exist_ok=True); pickle.dump(d, open(path, 'wb'))
    return pickle.load(open(path, 'rb'))
