"""
The people in the pits: MakeHuman's body (CC0) dressed twice over by a real cloth simulation, once in overalls with
gloves, boots and a full-face helmet and once in a team shirt and trousers with bare arms, and the heads of heads.py.
Everything is baked down to meshes light enough to draw thirty at a time.

    python3 scripts/grandprix/crew.py [preview.png]      needs Blender as a module (pip install bpy), scipy and meshoptimizer

Writes assets/crew.bin (geometry, bones and weights, read by gl/figure.ts) and, a pair each of what is where and of
relief, assets/crew.webp and crew-n.webp for the overalls, staff.webp and staff-n.webp for the shirt, head.webp and
head-n.webp for the heads, with their faces in faces.webp.
"""
import gzip, hashlib, json, math, os, sys
import bpy, bmesh
import ctypes, meshoptimizer
from meshoptimizer._loader import lib as meshlib
import numpy as np
from scipy.ndimage import binary_dilation, distance_transform_edt
from mathutils import Vector, noise
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree
from PIL import Image
import places
from body import load
import heads
import crew_sleeves

OUT = os.path.join(places.ROOT, 'src/games/grandprix/assets')
TALL = 1.77
SIZE = 1024

V, faces, used, rig, start, end, W, BONES, ends, hip, waist, neck = load('caucasian-male-young', TALL)
# The four fingers of a hand open and close as one, at the knuckles.
BONES = [*BONES, 'grip.L', 'grip.R']; W = np.hstack([W, np.zeros((len(V), 2))])
for s in 'LR':
    ends[f'grip.{s}'] = (start[f'finger3-1.{s}'], start[f'finger3-1.{s}'] + 0.35 * (ends[f'hand.{s}'][1] - ends[f'hand.{s}'][0]))
    w = np.zeros(len(V))
    for f in (2, 3, 4, 5):
        for n in (1, 2, 3):
            for i, much in rig[f'finger{f}-{n}.{s}']: w[i] += much
    w = np.minimum(w, W[:, BONES.index(f'hand.{s}')]); W[:, BONES.index(f'hand.{s}')] -= w; W[:, BONES.index(f'grip.{s}')] = w
# Which finger a corner is on (0 the thumb) and how many of its joints turn it, so that gl/figure.ts can close each of them by itself.
DIGIT = np.zeros((len(V), 5))
for s in 'LR':
    for f in range(5):
        for n in (1, 2, 3):
            for i, much in rig[f'finger{f + 1}-{n}.{s}']: DIGIT[i, f] += n * much
# Each finger of the left hand, joint by joint to its tip, along the hand, out of its palm and towards its thumb.
al_ = ends['hand.L'][1] - ends['hand.L'][0]; al_ /= np.linalg.norm(al_); th_ = np.array([0, 0, 1.0]) - al_ * al_[2]; th_ /= np.linalg.norm(th_); own_ = np.stack([al_, np.cross(al_, th_), th_])
FINGERS = [[[round(float(c), 4) for c in own_ @ (q - ends['hand.L'][0])] for q in [*(start[f'finger{f}-{n}.L'] for n in (1, 2, 3)), end[f'finger{f}-3.L']]] for f in (1, 2, 3, 4, 5)]
# Round the armpit one bone gives way to the next over a hand's breadth, or cloth tears there when an arm goes up.
pair = np.array(sorted({(min(a, b), max(a, b)) for f in faces for a, b in zip(f, f[1:] + f[:1])})); near = np.maximum(np.bincount(pair.ravel(), minlength=len(V)), 1)[:, None]
pit = np.max([np.exp(-(np.linalg.norm(V - ends[f'upper.{s}'][0] - [0, -0.055, 0], axis=1) / 0.1) ** 4) for s in 'LR'], 0)[:, None]
for _ in range(26):
    mean = np.zeros_like(W); np.add.at(mean, pair[:, 0], W[pair[:, 1]]); np.add.at(mean, pair[:, 1], W[pair[:, 0]]); W += pit * 0.6 * (mean / near - W) * (near > 1)

# ---- into Blender, z up and facing -y ----------------------------------------------------
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
B = lambda p: np.stack([p[..., 0], -p[..., 2], p[..., 1]], -1)
G = lambda p: np.stack([p[..., 0], p[..., 2], -p[..., 1]], -1)
P = B(V)
def obj(name, verts, fs):
    m = bpy.data.meshes.new(name); m.from_pydata([tuple(v) for v in verts], [], [tuple(int(i) for i in f) for f in fs]); m.validate()
    o = bpy.data.objects.new(name, m); scene.collection.objects.link(o)
    for q in m.polygons: q.use_smooth = True
    return o
def sub(name, keep):
    """The part of the body whose vertices all pass."""
    fs = [f for f in faces if all(keep[i] for i in f)]
    ids = np.unique(np.concatenate(fs)); back = {int(i): n for n, i in enumerate(ids)}
    o = obj(name, P[ids], [[back[int(i)] for i in f] for f in fs])
    # What it is cut from is what it moves with, whatever else it comes to lie beside.
    for b, w in zip(BONES, W[ids].T):
        g = o.vertex_groups.new(name=b)
        for i in np.nonzero(w > 0.002)[0]: g.add([int(i)], float(w[i]), 'REPLACE')
    return o, ids
def select(o):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
def mod(o, kind, **kw):
    m = o.modifiers.new(kind, kind)
    for a, b in kw.items(): setattr(m, a, b)
    return m
def bake_mods(o):
    dg = bpy.context.evaluated_depsgraph_get(); m = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg); o.modifiers.clear(); o.data = m
    for q in m.polygons: q.use_smooth = True
def co(o):
    a = np.empty(len(o.data.vertices) * 3); o.data.vertices.foreach_get('co', a); return a.reshape(-1, 3)
def put(o, a): o.data.vertices.foreach_set('co', a.ravel()); o.data.update()
def normals(o):
    a = np.empty(len(o.data.vertices) * 3); o.data.vertices.foreach_get('normal', a); return a.reshape(-1, 3)
def relax(o, rounds, amount=0.5, where=None):
    bm = bmesh.new(); bm.from_mesh(o.data); vs = [v for v in bm.verts if not v.is_boundary and (where is None or where(v.co))]
    for _ in range(rounds): bmesh.ops.smooth_vert(bm, verts=vs, factor=amount, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bm.to_mesh(o.data); bm.free(); o.data.update()

along = lambda b, p: ((p - ends[b][0]) @ (ends[b][1] - ends[b][0])) / np.sum((ends[b][1] - ends[b][0]) ** 2)
fore = np.max([np.where(W[:, [BONES.index(f'{q}.{s}') for q in ('fore', 'hand', 'grip')]].sum(1) > 0.5, along(f'fore.{s}', V), -9) for s in 'LR'], 0)
shin = np.max([np.where(W[:, BONES.index(f'shin.{s}')] + W[:, BONES.index(f'foot.{s}')] > 0.5, along(f'shin.{s}', V), -9) for s in 'LR'], 0)
upper = np.max([np.where(W[:, [BONES.index(f'{q}.{s}') for q in ('upper', 'fore', 'hand', 'grip')]].sum(1) > 0.5, along(f'upper.{s}', V), -9) for s in 'LR'], 0)
# Where a neck comes out of its clothes: lower in front than behind, and higher at the sides, where it runs into the shoulders.
brim = lambda q: neck[1] - 0.069 - 0.017 * np.exp(-(q[..., 0] / 0.05) ** 2) + 0.4 * (neck[2] + 0.061 - q[..., 2]) + 1.1 * np.maximum(0, np.abs(q[..., 0]) - 0.05)
ease_ = lambda a, b, v: np.clip((v - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((v - a) / (b - a), 0, 1))
body, _ = sub('body', np.ones(len(V), bool))
# Cloth hangs from a chest as if it were flat, and the folds under a muscle look like something else.
relax(body, 90, 0.5, lambda c: abs(c.x) < 0.2 and c.y < 0 and waist[1] + 0.08 < c.z < neck[1] - 0.12)
c = mod(body, 'COLLISION'); body.collision.thickness_outer = 0.005; body.collision.cloth_friction = 12
ankle = ends['shin.L'][1][1]; top = ends['upper.L'][0][1]
reach = lambda b, g: np.max([along(f'{b}.{s}', g) * (np.abs(g[:, 0]) > 0.2) * (np.sign(g[:, 0]) == (1 if s == 'L' else -1)) for s in 'LR'], 0)

def zone(o, trim, white):
    a = o.data.color_attributes.new('zone', 'FLOAT_COLOR', 'POINT')
    c = np.zeros((len(o.data.vertices), 4)); c[:, 0] = 1; c[:, 1] = trim; c[:, 2] = white; c[:, 3] = 1
    a.data.foreach_set('color', c.ravel())
edge = lambda d, w=0.03: np.clip(0.5 + d / w, 0, 1)
def even(o, v, rounds):
    """Averages a value with its neighbours', so that a seam runs clean where the cloth lies nearly along it."""
    pair = np.empty(len(o.data.edges) * 2, int); o.data.edges.foreach_get('vertices', pair); pair = pair.reshape(-1, 2); n = np.bincount(pair.ravel(), minlength=len(v))
    for _ in range(rounds): v = 0.5 * v + 0.5 * (np.bincount(pair[:, 0], v[pair[:, 1]], len(v)) + np.bincount(pair[:, 1], v[pair[:, 0]], len(v))) / n
    return np.clip(0.5 + (v - 0.5) * 1.8, 0, 1)

def hem(o, at, way, only=lambda c: True):
    """Cuts off what is past a point, in a clean line."""
    bm = bmesh.new(); bm.from_mesh(o.data); vs = {v for v in bm.verts if only(v.co)}
    bmesh.ops.bisect_plane(bm, geom=[*vs, *[e for e in bm.edges if vs.issuperset(e.verts)], *[f for f in bm.faces if vs.issuperset(f.verts)]], plane_co=at, plane_no=way, clear_outer=True)
    # And any scrap that is left hanging in the air.
    left = set(bm.verts); scraps = []
    while left:
        piece, edge_ = set(), [left.pop()]
        while edge_:
            v = edge_.pop(); piece.add(v); more = [w for w in (e.other_vert(v) for e in v.link_edges) if w in left]; left.difference_update(more); edge_ += more
        if len(piece) < 0.03 * len(bm.verts): scraps += piece
    bmesh.ops.delete(bm, geom=scraps, context='VERTS'); bm.to_mesh(o.data); bm.free()
def over(o, inner, gap, below):
    """Lets cloth out where what is under it would come through: sideways, so that a hem stays level."""
    tree = BVHTree.FromObject(inner, bpy.context.evaluated_depsgraph_get()); p = co(o)
    for i in np.nonzero(p[:, 2] < below)[0]:
        q, n, _, d = tree.find_nearest(Vector(p[i]), 0.05)
        if q is None or (Vector(p[i]) - q).dot(n) >= gap: continue
        way = Vector((n.x, n.y, 0)); flat = max(way.length, 0.4); p[i, :2] += np.array(way.normalized()[:2]) * min((gap - (Vector(p[i]) - q).dot(n)) / flat, 0.03)
    put(o, p)
up = lambda y: (Vector((0, 0, y)), Vector((0, 0, -1)))

# ---- boots, which the cloth goes over -----------------------------------------------------
boot, _ = sub('boot', shin > 0.72)
m = mod(boot, 'SOLIDIFY', thickness=0.012, offset=1); bake_mods(boot)
m = mod(boot, 'REMESH', mode='VOXEL', voxel_size=0.009); bake_mods(boot); relax(boot, 16)
p = co(boot); n = normals(boot); p = p + n * (0.006 + 0.006 * ease_(ankle - 0.01, ankle + 0.07, p[:, 2]))[:, None]
sole = p[:, 2] < 0.032; p[sole] += n[sole] * [0.006, 0.006, 0]; p[:, 2] = np.maximum(p[:, 2], 0.0); put(boot, p); zone(boot, 0, ((p[:, 2] < 0.03) & (p[:, 2] > 0.004)).astype(float) * 0.5)
shoe = boot.copy(); shoe.data = boot.data.copy(); shoe.name = 'shoe'; scene.collection.objects.link(shoe); hem(shoe, Vector((0, 0, ankle + 0.035)), Vector((0, 0, 1)))

FRAMES = 28
def garment(name, keep, loose, cut, pin, shrink=-0.05, stiff=28, bend=0.35, tailor=None):
    """A piece of clothing: cut from the skin and let out by `loose`, its panels marked by `cut` before it is worn (or every
    fold would tear the edge of one), held where `pin` says, left to fall on the body and then finished by `tailor`."""
    o, _ = sub(name, keep); mod(o, 'SUBSURF', levels=2, render_levels=2); bake_mods(o); relax(o, 30)
    # It hangs from the chest and does not follow it.
    relax(o, 220, 0.5, lambda c: abs(c.x) < 0.19 and waist[1] + 0.04 < c.z < neck[1] - 0.1)
    p = co(o); put(o, p + normals(o) * loose(G(p))[:, None]); p = co(o); g = G(p); zone(o, *cut(o, g, G(normals(o)))); hold = pin(g)
    vg = o.vertex_groups.new(name='pin')
    for i in np.nonzero(hold > 0.02)[0]: vg.add([int(i)], float(hold[i]), 'REPLACE')
    cl = mod(o, 'CLOTH'); s = cl.settings
    s.quality = 5; s.mass = 0.32; s.tension_stiffness = s.compression_stiffness = stiff; s.shear_stiffness = stiff * 3 / 7; s.bending_stiffness = bend; s.air_damping = 2
    s.vertex_group_mass = 'pin'; s.pin_stiffness = 1; s.shrink_min = s.shrink_max = shrink
    cl.collision_settings.distance_min = 0.004; cl.collision_settings.collision_quality = 2; cl.point_cache.frame_end = FRAMES
    kept = os.environ.get('GP_CACHE') and os.path.join(os.environ['GP_CACHE'], 'drape-' + hashlib.md5(p.tobytes() + hold.tobytes() + co(body).tobytes() + str([FRAMES, stiff, bend, shrink]).encode()).hexdigest()[:10] + '.npy')
    if kept and os.path.exists(kept): o.modifiers.clear(); put(o, np.load(kept))
    else:
        for f in range(1, FRAMES + 1): scene.frame_set(f)
        bake_mods(o); scene.frame_set(1)
        if kept: np.save(kept, co(o))
    if tailor: tailor(o)
    mod(o, 'SUBSURF', levels=1, render_levels=1); bake_mods(o); hi = co(o); relax(o, 2, 0.4); print(name, len(hi), flush=True)
    return o, hi

# ---- overalls: loose in the leg and the sleeve, closer round the waist and the cuffs ------------
def cut(o, g, nrm):
    # Team colour over the shoulders and down the outside of arms and legs; a pale patch front and back.
    ax = np.abs(g[:, 0])
    yoke = np.minimum.reduce([edge(g[:, 1] - top + 0.082), edge(0.27 - ax), edge(ax - 0.035)])
    sleeve = np.minimum.reduce([edge(ax - 0.235), edge(g[:, 1] - 0.9), edge(nrm[:, 1] - 0.3, 0.5)])
    # Down the outer half of each leg: between them cloth faces outwards too.
    knee = np.interp(g[:, 1], *zip(*[(q[1], q[0]) for q in (ends['shin.L'][1], ends['shin.L'][0], ends['thigh.L'][0])]))
    leg = np.minimum.reduce([edge(hip[1] + 0.02 - g[:, 1]), edge(g[:, 1] - 0.1), edge(np.sign(g[:, 0]) * nrm[:, 0] - 0.8, 0.35), edge(ax - knee - 0.01)])
    chest = np.minimum.reduce([edge(0.115 - ax), edge(top - 0.11 - g[:, 1]), edge(g[:, 1] - top + 0.185), edge(nrm[:, 2], 0.2)])
    back = np.minimum.reduce([edge(0.135 - ax), edge(top - 0.105 - g[:, 1]), edge(g[:, 1] - top + 0.2), edge(-nrm[:, 2], 0.2)])
    return even(o, np.maximum.reduce([yoke, sleeve, leg]), 14), even(o, np.maximum(chest, back), 5)
def cuffs(o, bone, at):
    for s, q in (('L', 1), ('R', -1)):
        a, b = B(ends[f'{bone}.{s}'][0]), B(ends[f'{bone}.{s}'][1]); hem(o, Vector(a + (b - a) * at), Vector(b - a), lambda c: c.x * q > 0.2 and c.z > 0.8)
bump = lambda y, at, wide: np.exp(-((y - at) / wide) ** 2)
suit, hi = garment('suit', (fore < 0.97) & (shin < 0.93) & (V[:, 1] < brim(V)),
    lambda g: 0.02 + 0.014 * bump(g[:, 1], 0.72, 0.2) + 0.012 * bump(g[:, 1], 0.35, 0.18) - 0.008 * bump(g[:, 1], waist[1], 0.035) + 0.008 * bump(g[:, 1], 1.25, 0.12) - 0.012 * ease_(0.8, 0.92, reach('fore', g))
    # A sleeve is no wider at the shoulder than it has to be, or it stands there like padding.
    - 0.011 * ease_(0.2, 0.42, reach('upper', g)) * ease_(1.05, 0.8, reach('upper', g)), cut,
    lambda g: np.maximum.reduce([ease_(0.86, 0.95, reach('fore', g)), ease_(ankle + 0.09, ankle + 0.05, g[:, 1]), ease_(-0.02, 0, g[:, 1] - brim(g)) * (np.abs(g[:, 0]) < 0.12), 0.9 * bump(g[:, 1], waist[1], 0.016) * (np.abs(g[:, 0]) < 0.24)]), tailor=lambda o: (cuffs(o, 'fore', 0.95), hem(o, *up(ankle + 0.045)), over(o, boot, 0.004, ankle + 0.2)))

# ---- a shirt with short sleeves, tucked into trousers ----------------------------------------------
HEM = 0.66
TUCK = waist[1] - 0.062
def cut_shirt(o, g, nrm):
    r = reach('upper', g); ax = np.abs(g[:, 0]); side = np.minimum.reduce([edge(np.sign(g[:, 0]) * nrm[:, 0] - 0.9, 0.2), edge(top - 0.13 - g[:, 1]), edge(0.24 - ax)])
    return even(o, np.maximum(edge(r - HEM + 0.12, 0.02), side), 10), np.zeros(len(g))
shirt, hi2 = garment('shirt', (upper < HEM + 0.1) & (V[:, 1] > TUCK - 0.05) & (V[:, 1] < brim(V)),
    lambda g: 0.019 + 0.012 * bump(g[:, 1], TUCK + 0.06, 0.09) + 0.012 * (reach('upper', g) > 0.2) - 0.012 * ease_(TUCK + 0.03, TUCK - 0.02, g[:, 1]), cut_shirt,
    lambda g: np.maximum(ease_(TUCK + 0.004, TUCK - 0.012, g[:, 1]), ease_(-0.02, 0, g[:, 1] - brim(g)) * (np.abs(g[:, 0]) < 0.12)), shrink=-0.02, stiff=22, bend=0.22, tailor=lambda o: (cuffs(o, 'upper', HEM), hem(o, *up(TUCK - 0.012))))
def longer(o):
    # Down over the shoe, and cut higher over the instep than at the heel.
    p = co(o); p[:, 2] -= 0.045 * ease_(ankle + 0.12, ankle, p[:, 2]); put(o, p); hem(o, Vector((0, -ends['shin.L'][1][2], 0.05)), Vector((0, -0.22, -1))); over(o, shoe, 0.011, 0.16)
slacks, hi3 = garment('slacks', (shin < 0.985) & (V[:, 1] < TUCK + 0.03) & (upper < 0),
    lambda g: 0.013 + 0.012 * bump(g[:, 1], 0.66, 0.2) + 0.011 * ease_(0.62, 0.16, g[:, 1]), lambda o, g, nrm: (np.zeros(len(g)), np.zeros(len(g))),
    lambda g: np.maximum(ease_(TUCK - 0.012, TUCK + 0.006, g[:, 1]), 0.35 * ease_(ankle + 0.05, ankle + 0.02, g[:, 1])), shrink=-0.03, stiff=26, bend=0.4, tailor=longer)

# ---- gloves, belt, helmet -----------------------------------------------------------------
glove, _ = sub('glove', fore > 0.8)
mod(glove, 'SUBSURF', levels=1, render_levels=1); bake_mods(glove); relax(glove, 1)
put(glove, co(glove) + normals(glove) * 0.0022); zone(glove, 0, 0)
arm, _ = sub('arm', upper > HEM - 0.22); mod(arm, 'SUBSURF', levels=1, render_levels=1); bake_mods(arm); zone(arm, 0, 0)
def belted(name, hi, at, deep=0.022, grow=0.0085, n=28):
    ring = []; hr = hi[(np.abs(hi[:, 2] - at) < 0.02) & (np.abs(hi[:, 0]) < 0.24)]; mid = np.array([0, hr[:, 1].mean()])
    ang = np.arctan2(hr[:, 1] - mid[1], hr[:, 0]); rad = np.hypot(hr[:, 0], hr[:, 1] - mid[1])
    for zz, out in ((-deep - 0.002, -0.02), (-deep, grow), (deep, grow), (deep + 0.002, -0.02)):
        for a in np.linspace(-math.pi, math.pi, n, endpoint=False):
            d = np.abs(np.angle(np.exp(1j * (ang - a)))); r = np.percentile(rad[d < 0.2], 80) + out
            ring.append([math.cos(a) * r, mid[1] + math.sin(a) * r, at + zz])
    o = obj(name, ring, [[q * n + a, q * n + (a + 1) % n, q * n + n + (a + 1) % n, q * n + n + a] for q in range(3) for a in range(n)]); zone(o, 0, 0)
    # Its edges are edges, or it is a tyre round his middle.
    for q in o.data.polygons: q.use_smooth = n <= q.index < 2 * n
    return o
belt = belted('belt', hi, waist[1]); strap = belted('strap', np.vstack([hi2, hi3]), TUCK, 0.018, 0.008)

# Collars, round the neck as it is: what is outside, over the top, and a little way down inside.
hide = BVHTree.FromPolygons([tuple(v) for v in P], [list(map(int, f)) for f in faces]); mid = np.array([0, 0.028])
def throat(a, up):
    """The skin of the neck in a direction, nought in front, `up` above the edge of the clothes."""
    x, z = 0.06 * math.sin(a), neck[2] + 0.05 * math.cos(a); p = None
    for _ in range(12):
        y = float(brim(np.array([x, 0, z]))) + up; h = hide.ray_cast(Vector((0, -mid[1], y)), Vector((math.sin(a), -math.cos(a), 0)), 0.2)[0]; p = h or p
        if h: x += 0.5 * (h.x - x); z += 0.5 * (-h.y - z)
    return np.array([p.x, y, -p.y]) if p else np.array([x, y, z])
def collar(name, rows, n=40, split=0.0, lies=False):
    vs, fs = [], []
    for up, out, drop in rows:
        for i in range(n + 1):
            a = split + (2 * math.pi - 2 * split) * i / n; q = throat(a, up); tip = math.exp(-((min(a, 2 * math.pi - a) - split) / 0.35) ** 2)
            vs.append(q + np.array([math.sin(a), 0, math.cos(a)]) * out + [0, -drop * tip, 0.004 * tip * (drop > 0)])
    for j in range(len(rows) - 1):
        for i in range(n): k = j * (n + 1) + i; fs.append([k, k + 1, k + n + 2, k + n + 1])
    o = obj(name, B(np.array(vs)), fs); bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free()
    # Whichever way that came out, the first rows face outwards, or up.
    g = G(co(o)); nn = G(normals(o))
    if (nn[:, 1].sum() if lies else (nn[:2 * n, [0, 2]] * (g[:2 * n, [0, 2]] - mid[[0, 1]] * [0, 1])).sum()) < 0: o.data.flip_normals()
    zone(o, 1, 0); return o
stand = collar('stand', ((-0.021, 0.021, 0), (0.0, 0.0175, 0), (0.026, 0.014, 0), (0.031, 0.0115, 0), (0.029, 0.0085, 0), (0.004, 0.0075, 0)), n=26, split=0.24)
fold = collar('fold', ((-0.012, 0.033, 0.03), (0.002, 0.026, 0.022), (0.026, 0.017, 0.006), (0.032, 0.0125, 0.002), (0.029, 0.0085, 0.001), (-0.004, 0.0075, 0)), split=0.2)
# What is under it, so that nobody sees down inside.
throats = [collar(f'under{k}', ((-0.012, 0.026, 0), (-0.02, 0.008, 0), (-0.034, -0.008, 0)), n=20, lies=True) for k in (0, 1)]
# The lower edge of either lies on the cloth, where it is a line, and not half in it.
for o, under, gap in ((stand, suit, 0.004), (fold, shirt, 0.007)):
    p = co(o); on = BVHTree.FromObject(under, bpy.context.evaluated_depsgraph_get())
    for i in range(2 * len(p) // 6):
        q, n, _, _ = on.find_nearest(Vector(p[i]))
        if (Vector(p[i]) - q).dot(n) < gap: p[i] = q + n * gap
    put(o, p)
# What is up his trouser leg is drawn in, or a heel would come through behind.
p = co(shoe); high = (p - B(np.array([0, 0.05, ends['shin.L'][1][2]]))) @ np.array([0, 0.22, 1]); foot = np.sign(p[:, 0]) * ends['shin.L'][1][0]; inn = np.stack([foot - p[:, 0], -ends['shin.L'][1][2] - p[:, 1]], -1)
p[:, :2] += inn * (ease_(-0.002, 0.012, high) * 0.014 / np.maximum(np.linalg.norm(inn, axis=1), 0.02))[:, None]; put(shoe, p)
# What an engineer carries on him: a radio on the belt behind the right hip, and a pass on a ribbon.
def box(name, at, size, turn=0.0, axes=None):
    c, s = math.cos(turn), math.sin(turn); v = np.array([[x, y, z] for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)]) * np.array(size) / 2
    v = (v @ axes if axes is not None else np.stack([v[:, 0] * c + v[:, 2] * s, v[:, 1], -v[:, 0] * s + v[:, 2] * c], -1)) + at
    o = obj(name, B(v), [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]]); zone(o, 0, 0)
    for q in o.data.polygons: q.use_smooth = False
    return o
shells = [BVHTree.FromObject(o, bpy.context.evaluated_depsgraph_get()) for o in (shirt, slacks, strap)]
def outside(a, y):
    """How far the clothes come out in a direction, nought in front, at a height."""
    d = Vector((math.sin(a), -math.cos(a), 0)); hits = [h for h in (t.ray_cast(Vector((0, 0, y)) + d * 0.5, -d, 0.5)[0] for t in shells) if h]
    return max(0.5 - (Vector((0, 0, y)) + d * 0.5 - h).length for h in hits)
side_ = -2.05; out_ = max(outside(side_ + e, TUCK + h) for h in (-0.08, -0.04, 0, 0.018) for e in (-0.12, 0, 0.12))
beside = lambda out, y, along=0.0: [math.sin(side_) * out + math.cos(side_) * along, y, math.cos(side_) * out - math.sin(side_) * along]
radio = box('radio', beside(out_ + 0.018, TUCK - 0.03), [0.06, 0.112, 0.032], side_); aerial = box('aerial', beside(out_ + 0.02, TUCK + 0.066, 0.02), [0.009, 0.085, 0.009], side_)
clip = box('clip', beside(out_ - 0.004, TUCK + 0.018), [0.03, 0.012, 0.03], side_); card = box('card', [0.0, 1.145, outside(0, 1.145) + 0.005], [0.062, 0.088, 0.003])
# A clipboard that lies on the open left hand: out of the palm, along the fingers and across them.
wrist_, tip_ = ends['hand.L']; al = (tip_ - wrist_) / np.linalg.norm(tip_ - wrist_); th = np.array([0, 0, 1.0]); th = th - al * (th @ al); th /= np.linalg.norm(th); palm = np.cross(al, th); held = np.stack([palm, al, th])
on = lambda out, along, across: wrist_ + palm * out + al * along + th * across
board = box('board', on(0.03, 0.07, -0.01), [0.004, 0.33, 0.235], axes=held); paper = box('paper', on(0.034, 0.06, -0.01), [0.003, 0.285, 0.205], axes=held); jaw = box('jaw', on(0.038, 0.215, -0.01), [0.012, 0.024, 0.1], axes=held)
for o, b in ((card, 'chest'), (board, 'hand.L'), (paper, 'hand.L'), (jaw, 'hand.L')): o.vertex_groups.new(name=b).add(range(8), 1, 'REPLACE')
# The radio goes with the bit of belt it hangs from.
hung = W[np.asarray(used)[np.linalg.norm(V[used] - beside(out_ - 0.02, TUCK), axis=1).argmin()]]
for o in (radio, aerial, clip):
    for b, w in zip(BONES, hung):
        if w > 0.01: o.vertex_groups.new(name=b).add(range(8), float(w), 'REPLACE')
skull = V[used][V[used, 1] > neck[1] + 0.1]; centre = np.array([0, (skull[:, 1].min() + skull[:, 1].max()) / 2 + 0.012, (skull[:, 2].min() + skull[:, 2].max()) / 2 - 0.004])
def shell(nu, nv):
    vs, fs, trim_, vis = [], [], [], []
    for j in range(nv + 1):
        e = math.radians(-62 + 152 * j / nv)
        for i in range(nu):
            a = 2 * math.pi * i / nu - math.pi              # 0 in front
            front = math.cos(a); ch = ease_(-0.15, -0.75, e) * ease_(0.15, 0.95, front)
            r = 1 / (abs(math.cos(e) * math.sin(a) / 0.128) ** 2.3 + abs(math.cos(e) * front / 0.156) ** 2.3 + abs(math.sin(e) / 0.148) ** 2.3) ** (1 / 2.3)
            r += 0.024 * ch
            # The visor sits in a recess, with a lip above it and a chin bar below.
            hood = 0.42 - 0.1 * (1 - front); low = -0.2 - 0.02 * (1 - front)
            v = ease_(hood + 0.035, hood, e) * ease_(low - 0.035, low, e) * ease_(1.28, 1.22, abs(a))
            lip = math.exp(-((e - hood - 0.06) / 0.035) ** 2) * ease_(1.5, 1.1, abs(a))
            vent = math.exp(-((e + 0.62) / 0.05) ** 2) * ease_(0.36, 0.3, abs(a)) + 0.7 * math.exp(-((e - 0.95) / 0.05) ** 2) * ease_(0.3, 0.24, abs(abs(a) - 0.35))
            rim = math.exp(-((e + 1.05) / 0.05) ** 2)
            r += 0.004 * lip - 0.006 * v - 0.007 * vent + 0.005 * rim
            vs.append([centre[0] - math.sin(a) * math.cos(e) * r, centre[1] + math.sin(e) * r, centre[2] + front * math.cos(e) * r])
            vis.append(v); trim_.append(ease_(0.09, 0.075, abs(abs(a) - 0.0) * math.cos(e)) * (e > hood) + (abs(e - 0.62) < 0.05) * (abs(a) > 1.0))
    for j in range(nv):
        for i in range(nu): fs.append([j * nu + i, j * nu + i + nu, j * nu + (i + 1) % nu + nu, j * nu + (i + 1) % nu])
    return B(np.array(vs)), fs, np.clip(trim_, 0, 1), np.array(vis)
hv, hf, ht, hx = shell(220, 150); hv = hv.mean(0) + (hv - hv.mean(0)) * 0.95; lid = obj('lid', hv, hf); zone(lid, ht, hx)
bm = bmesh.new(); bm.from_mesh(lid.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(lid.data); bm.free()
# The cloth hood between the collar and the helmet.
hood, _ = sub('hood', (V[:, 1] > brim(V) - 0.03) & (V[:, 1] < neck[1] + 0.13) & (np.abs(V[:, 0]) < 0.13))
mod(hood, 'SUBSURF', levels=1, render_levels=1); bake_mods(hood); relax(hood, 8); put(hood, co(hood) + normals(hood) * 0.011); zone(hood, 0, 0)

# ---- the light one, and the bake -----------------------------------------------------------
tree = KDTree(len(used)); [tree.insert(Vector(P[i]), int(i)) for i in used]; tree.balance()
LIMB = [0 if b in ('hips', 'chest', 'head') else (1 + 'LR'.index(b[-1])) + 2 * (b.split('.')[0] in ('thigh', 'shin', 'foot')) for b in BONES]
def turned(l, o):
    """Puts a hem back on the line it was cut along, and turns it under, so that nobody sees up a sleeve."""
    bm = bmesh.new(); bm.from_mesh(o.data); line_ = KDTree(sum(v.is_boundary for v in bm.verts)); [line_.insert(v.co, v.index) for v in bm.verts if v.is_boundary]; line_.balance(); bm.free()
    bm = bmesh.new(); bm.from_mesh(l.data); rim = []
    for v in bm.verts:
        if not v.is_boundary: continue
        v.co = line_.find(v.co)[0]; p = np.array([v.co.x, v.co.z, -v.co.y]); b = BONES[W[tree.find(v.co)[1]].argmax()]
        if b[-2:] in ('.L', '.R') and abs(p[1] - TUCK) > 0.05: rim.append(v)
    at = {v: v for v in rim}; new = [e for e in bmesh.ops.extrude_edge_only(bm, edges=[e for e in bm.edges if e.is_boundary and at.keys() >= set(e.verts)])['geom'] if isinstance(e, bmesh.types.BMVert)]
    for v in new:
        p = np.array([v.co.x, v.co.z, -v.co.y]); b = BONES[W[tree.find(v.co)[1]].argmax()]; b = {'hand': 'fore', 'grip': 'fore', 'foot': 'shin'}.get(b[:-2], b[:-2]) + b[-2:]; a, c = ends[b]; way = (c - a) / np.linalg.norm(c - a)
        inn = a + way * ((p - a) @ way) - p; q = p + inn / max(np.linalg.norm(inn), 1e-6) * 0.013 - way * 0.004; v.co = (q[0], -q[2], q[1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(l.data); bm.free()
def light(parts):
    """The light copy of a set of clothes: each part taken down to its share of triangles, all of them on one sheet."""
    lows = []
    for o, most, code in parts:
        l = o.copy(); l.data = o.data.copy(); l.name = o.name + '_low'; scene.collection.objects.link(l)
        if o in (suit, shirt, slacks): relax(l, 7)
        count = sum(len(q.vertices) - 2 for q in l.data.polygons)
        mod(l, 'TRIANGULATE'); bake_mods(l)
        if most < count:
            # A hem is seen as a line, and has to stay one.
            bm = bmesh.new(); bm.from_mesh(l.data); rim = [v.index for v in bm.verts if v.is_boundary]; bm.free(); g = l.vertex_groups.new(name='far'); g.add(list(range(len(l.data.vertices))), 0.75, 'REPLACE')
            if rim: g.add(rim, 0.3, 'REPLACE')
            mod(l, 'DECIMATE', ratio=most / count, vertex_group='far', vertex_group_factor=0.7, use_collapse_triangulate=True); bake_mods(l)
        # Having lost most of its corners it may cut into what is under it again.
        if o is stand:
            # It lies on the cloth as that is now, or the two cut in and out of one another all along its edge.
            on = BVHTree.FromObject(lows[0], bpy.context.evaluated_depsgraph_get()); p = co(l); n_ = G(p); low_ = np.nonzero(n_[:, 1] < brim(n_) + 0.008)[0]
            for i in low_:
                q, nn, _, _ = on.find_nearest(Vector(p[i]))
                if (Vector(p[i]) - q).dot(nn) < 0.0075: p[i] = q + nn * 0.0075
            put(l, p)
        if o in (suit, slacks): over(l, boot if o is suit else shoe, 0.01, ankle + 0.12)
        if o in (suit, shirt, slacks): turned(l, o)
        a = l.data.attributes.new('code', 'INT', 'POINT'); a.data.foreach_set('value', np.full(len(l.data.vertices), code)); lows.append(l)
        for q in l.data.polygons if code not in (1, 9, 13, 14) else (): q.use_smooth = True
    bpy.ops.object.select_all(action='DESELECT')
    for l in lows: l.select_set(True)
    bpy.context.view_layer.objects.active = lows[0]; bpy.ops.object.join(); low = lows[0]
    # Limbs are laid out by themselves: a sleeve that hangs in front of the chest would land on top of it.
    bm = bmesh.new(); bm.from_mesh(low.data); limb = {f: LIMB[W[tree.find(f.calc_center_median())[1]].argmax()] for f in bm.faces}
    bmesh.ops.split_edges(bm, edges=[e for e in bm.edges if len({limb[f] for f in e.link_faces}) > 1]); bm.to_mesh(low.data); bm.free()
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(72), island_margin=0.006, area_weight=0.4); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True, shape_method='CONCAVE', margin_method='ADD', margin=0.004); bpy.ops.object.mode_set(mode='OBJECT')
    bm = bmesh.new(); bm.from_mesh(low.data); bmesh.ops.remove_doubles(bm, verts=[v for v in bm.verts if v.is_boundary], dist=1e-7); bm.to_mesh(low.data); bm.free()
    laid = np.zeros((SIZE, SIZE), int); uv = low.data.uv_layers.active.data
    for q in low.data.polygons:
        for c in range(1, len(q.loop_indices) - 1):
            a, b, d = (np.array(uv[q.loop_indices[k]].uv) * SIZE for k in (0, c, c + 1)); lo = np.floor(np.minimum.reduce([a, b, d])).astype(int); up_ = np.ceil(np.maximum.reduce([a, b, d])).astype(int); area = (b - a)[0] * (d - a)[1] - (b - a)[1] * (d - a)[0]
            if abs(area) < 1e-6: continue
            y, x = np.mgrid[lo[1]:up_[1], lo[0]:up_[0]] + 0.5; s = ((x - a[0]) * (d - a)[1] - (y - a[1]) * (d - a)[0]) / area; t = ((b - a)[0] * (y - a[1]) - (b - a)[1] * (x - a[0])) / area
            laid[lo[1]:up_[1], lo[0]:up_[0]] += (s > 0.02) & (t > 0.02) & (s + t < 0.98)
    print('sheet used', round((laid > 0).mean(), 3), 'laid twice', round((laid > 1).sum() / (laid > 0).sum(), 4), flush=True)
    return low

scene.render.engine = 'CYCLES'; scene.cycles.device = 'CPU'; scene.cycles.samples = 24; scene.cycles.use_denoising = False
scene.world = bpy.data.worlds.new('w'); scene.world.light_settings.distance = 0.35
mat = bpy.data.materials.new('high'); mat.use_nodes = True; nt = mat.node_tree; nt.nodes.clear()
at = nt.nodes.new('ShaderNodeAttribute'); at.attribute_name = 'zone'; em = nt.nodes.new('ShaderNodeEmission'); ou = nt.nodes.new('ShaderNodeOutputMaterial')
nt.links.new(at.outputs['Color'], em.inputs['Color']); nt.links.new(em.outputs[0], ou.inputs[0])
to = lambda a: Image.fromarray(np.clip(np.round(a * 255), 0, 255).astype(np.uint8))
def upright(nmap, name):
    """Where a ray met the inside of a fold the relief points into the cloth, and is drawn as a grey rag. Such places go flat, and what is round them comes down to them over a few texels."""
    low_ = nmap[..., 2] * 2 - 1 < 0.3; bad = binary_dilation(low_, iterations=2); near = np.clip(1 - distance_transform_edt(~bad) / 5, 0, 1)[..., None]
    v = (nmap * 2 - 1) * (1 - near) + np.array([0, 0, 1]) * near; v /= np.maximum(np.linalg.norm(v, axis=2, keepdims=True), 1e-6)
    print(name, 'relief flattened', round(100 * low_.mean(), 2), '% of the sheet'); assert v[..., 2].min() > 0.25, 'relief that points into the cloth'
    return v * 0.5 + 0.5

def printed(parts, low, name, room=SIZE):
    """Shade, colours and relief of the full clothes, on the sheet of the light ones. With GP_KEEP set they stay as they are: it takes five minutes, and only the shapes may have changed."""
    if os.environ.get('GP_KEEP'): return
    lm = bpy.data.materials.new('low'); lm.use_nodes = True; low.data.materials.clear(); low.data.materials.append(lm); own = {o for o, *_ in parts}
    for o in scene.objects: o.hide_render = o not in own and o is not low
    for o in own: o.data.materials.clear(); o.data.materials.append(mat)
    def bake(kind):
        img = bpy.data.images.new(kind + name, SIZE, SIZE, float_buffer=True); img.colorspace_settings.name = 'Non-Color'
        n = lm.node_tree.nodes.new('ShaderNodeTexImage'); n.image = img; lm.node_tree.nodes.active = n; low.hide_render = False
        bpy.ops.object.select_all(action='DESELECT')
        for o in own: o.select_set(True)
        low.select_set(True); bpy.context.view_layer.objects.active = low
        bpy.ops.object.bake(type=kind, use_selected_to_active=True, cage_extrusion=0.014, max_ray_distance=0.03, margin=8, use_clear=True, **({'normal_space': 'TANGENT'} if kind == 'NORMAL' else {}))
        a = np.empty(SIZE * SIZE * 4, np.float32); img.pixels.foreach_get(a); return a.reshape(SIZE, SIZE, 4)[::-1, :, :3]
    scene.cycles.samples = 4; nmap = bake('NORMAL').copy(); mask = bake('EMIT').copy(); scene.cycles.samples = 40; met = mask[..., 0] > 0.5; mask[..., 0] = np.clip(bake('AO')[..., 0], 0, 1) ** 0.9
    # Where the light one is too far from the full one to have met it, what is beside it does.
    far, (y, x) = distance_transform_edt(~met, return_indices=True); lost = ~met & (far < 24); mask[lost] = mask[y[lost], x[lost]]; nmap[lost] = (0.5, 0.5, 1)
    nmap = upright(nmap, name)
    to(mask).resize((room, room), Image.LANCZOS).save(os.path.join(OUT, f'{name}.webp'), quality=88, method=6); to(nmap).resize((room, room), Image.LANCZOS).save(os.path.join(OUT, f'{name}-n.webp'), quality=90, method=6); low.hide_render = True

# What a part is, as gl/figure.ts knows them: 0 cloth, 1 black, 2 boots, 3 a helmet, 4 the hood under it, 5 gloves, 6 skin, 7 trousers, 8 a collar, 9 a pass.
OVERALLS = [(suit, 3200, 0), (glove, 1300, 5), (boot, 560, 2), (belt, 168, 1), (lid, 760, 3), (hood, 120, 4), (stand, 999, 8), (throats[0], 999, 8)]
SHIRT = [(shirt, 1350, 0), (slacks, 1150, 7), (arm, 1500, 6), (shoe, 460, 2), (strap, 168, 1), (fold, 200, 8), (throats[1], 999, 8), (radio, 12, 1), (aerial, 12, 1), (clip, 12, 1), (card, 12, 9), (board, 12, 13), (paper, 12, 14), (jaw, 12, 13)]
worn = light(OVERALLS); printed(OVERALLS, worn, 'crew'); smart = light(SHIRT); printed(SHIRT, smart, 'staff', SIZE // 2)

# ---- pack: a vertex for every corner that differs ---------------------------------------------
data = {}
def pack(o, tag):
    me = o.data; me.calc_loop_triangles(); uv = me.uv_layers.active.data; code = [a.value for a in me.attributes['code'].data]
    lp = co(o); LW = np.zeros((len(lp), len(BONES))); own = {g.index: BONES.index(g.name) for g in o.vertex_groups if g.name in BONES}
    for i, q in enumerate(lp):
        if code[i] in (3, 10, 11, 12): LW[i, 2] = 1; continue              # a helmet does not bend
        for g in me.vertices[i].groups:
            if g.group in own: LW[i, own[g.group]] = g.weight
        if LW[i].sum() > 0.5: continue
        LW[i] = 0
        for _, j, d in tree.find_n(Vector(q), 6): LW[i] += W[j] / (d + 0.004)
    LW /= LW.sum(1, keepdims=True)
    joints = np.zeros((len(lp), 5))
    for i, q in enumerate(lp):
        if code[i] not in (5, 6): continue
        k = np.array([[j, 1 / (d + 0.002)] for _, j, d in tree.find_n(Vector(q), 4)]); joints[i] = (DIGIT[k[:, 0].astype(int)] * k[:, 1:]).sum(0) / k[:, 1].sum()
    bm = bmesh.new(); bm.from_mesh(me); bm.verts.ensure_lookup_table()
    for _ in range(2):
        LW = np.array([LW[v.index] if code[v.index] in (3, 10, 11, 12) or not v.link_edges else 0.5 * LW[v.index] + 0.5 * np.mean([LW[e.other_vert(v).index] for e in v.link_edges], 0) for v in bm.verts])
    # An arm going up opens the armpit, and a man who kneels his seat: there the cloth gives over a hand's breadth, not at one edge.
    kind = np.array(code); e = np.array([[v.index for v in q.verts] for q in bm.edges]); e = e[(kind[e[:, 0]] == kind[e[:, 1]]) & np.isin(kind[e[:, 0]], (0, 7))]; bm.free()
    # And over the muscle of the shoulder too, but not as far in as the collar, which would stand off his neck.
    places = [(ends[f'upper.{s}'][0] - [0, 0.08, 0], 0.16) for s in 'LR'] + [(ends[f'upper.{s}'][0] + [0.045 * np.sign(ends[f'upper.{s}'][0][0]), -0.02, 0], 0.09) for s in 'LR'] + [((ends['thigh.L'][0] + ends['thigh.R'][0]) / 2 - [0, 0.12, 0], 0.14)]
    gives = (np.max([np.exp(-(np.linalg.norm(G(lp) - c, axis=1) / r) ** 4) for c, r in places], 0) * np.isin(kind, (0, 7)))[:, None]; near = np.maximum(np.bincount(e.ravel(), minlength=len(lp)), 1)[:, None]
    for _ in range(120):
        mean = np.zeros_like(LW); np.add.at(mean, e[:, 0], LW[e[:, 1]]); np.add.at(mean, e[:, 1], LW[e[:, 0]]); LW += gives * 0.6 * (mean / near - LW) * (mean.sum(1, keepdims=True) > 0)
    # An arm goes where its sleeve does, for as far as it is in it, and a collar with what it is sewn to.
    skin = np.nonzero(np.isin(kind, (6, 8)))[0]
    if len(skin):
        cloth = np.nonzero(kind == 0)[0]; apart = np.linalg.norm(lp[skin][:, None] - lp[cloth][None], axis=2); q = np.argsort(apart, 1)[:, :4]; d = np.take_along_axis(apart, q, 1); k = 1 / (d + 0.003)
        LW[skin] += np.where(kind[skin] == 6, ease_(0.07, 0.02, d[:, 0]), ease_(0.035, 0.008, d[:, 0]))[:, None] * ((LW[cloth][q] * k[..., None]).sum(1) / k.sum(1, keepdims=True) - LW[skin])
    seen, vert, index = {}, [], []
    for tri in me.loop_triangles:
        for l in tri.loops:
            v = me.loops[l].vertex_index; t = uv[l].uv; nn = me.corner_normals[l].vector
            key = (v, round(t[0] * 4096), round(t[1] * 4096), round(nn[0] * 50), round(nn[1] * 50), round(nn[2] * 50))
            if key not in seen: seen[key] = len(vert); vert.append((v, t[0], 1 - t[1], *nn))
            index.append(seen[key])
    vi = np.array([q[0] for q in vert]); pos = G(lp[vi]); nor = G(np.array([q[3:6] for q in vert])); tex = np.array([q[1:3] for q in vert])
    order = np.argsort(-LW[vi], axis=1)[:, :4]; ww = np.take_along_axis(LW[vi], order, 1); ww /= ww.sum(1, keepdims=True); wb = np.round(ww * 255).astype(int); wb[:, 0] += 255 - wb.sum(1)
    # A hand has two bones and four places for them: the spare two say which finger, and how many of its joints by eightieths.
    order[wb == 0] = 0; much = joints[vi].max(1)
    for i in np.nonzero((much > 0.04) & (wb[:, 2:].sum(1) < 26))[0]: k = wb[i, 0] / max(1, wb[i, :2].sum()); wb[i] = [round(255 * k), 255 - round(255 * k), 0, 0]; order[i, 2:] = [joints[vi[i]].argmax() + 1, min(240, round(much[i] * 80))]
    for k_, v in {'position': np.round(pos * 10000).astype(np.int16), 'normal': np.round(nor * 127).astype(np.int8), 'uv': np.round(np.clip(tex, 0, 1) * 65535).astype(np.uint16),
                  'bone': order.astype(np.uint8), 'weight': wb.astype(np.uint8), 'code': np.array(code)[vi].astype(np.uint8), 'index': np.array(index, np.uint16)}.items(): data[k_ + tag] = v
    if tag != 'Far': data['mid' + tag] = fewer(index, pos, nor, np.array(code)[vi], 0.4)
    print('figure', tag or 'near', len(index) // 3, 'tris', len(vert), 'verts', len(data.get('mid' + tag, [])) // 3, 'in the middle', flush=True)
def fewer(index, pos, nor, code, share):
    """The same corners with fewer triangles between them, for whoever stands further off than anybody can count them."""
    out = []; index = np.array(index, np.uint32).reshape(-1, 3)
    for c in np.unique(code):
        t = index[code[index[:, 0]] == c].ravel(); to = np.zeros(len(t), np.uint32)
        # What is as plain as a box is left alone, and so are the thin rings a collar and a belt are.
        n = meshoptimizer.simplify_with_attributes(to, t.copy(), pos.astype(np.float32), nor.astype(np.float32), np.full(3, 0.02, np.float32), target_index_count=int(len(t) * share) // 3 * 3, target_error=0.05) if len(t) > 600 else len(t)
        out.append(to[:n] if len(t) > 600 else t)
    return np.concatenate(out).astype(np.uint16)
_z, _p, _f = ctypes.c_size_t, ctypes.c_void_p, ctypes.c_float; _s = meshlib.meshopt_simplifyWithAttributes; _s.restype = _z; _s.argtypes = [_p, _p, _z, _p, _z, _z, _p, _z, _p, _z, _p, _z, _f, ctypes.c_uint, _p]
pack(worn, ''); pack(smart, 'Shirt')

# ---- the heads, and the shape for anybody further off ------------------------------------------
crown = heads.Heads(neck, TALL / np.ptp(heads.shaped(heads.base()[0], {'macrodetails/caucasian-male-young': 1})[used, 1])); H = crown.build(); n = heads.CELL
enc = lambda c: np.where(c < 0.0031308, c * 12.92, 1.055 * np.clip(c, 1e-6, 1) ** (1 / 2.4) - 0.055)
to(enc(np.vstack([np.hstack(crown.cells[r * heads.ACROSS:(r + 1) * heads.ACROSS]) for r in range(heads.DOWN)]))).resize((320 * heads.ACROSS, 320 * heads.DOWN), Image.LANCZOS).save(os.path.join(OUT, 'faces.webp'), quality=86, method=6)
to(crown.mask).save(os.path.join(OUT, 'head.webp'), quality=90, method=6); to(crown.relief).save(os.path.join(OUT, 'head-n.webp'), quality=80, method=6)
data['midHead'] = fewer(H['index'], np.ascontiguousarray(H['pos'].mean(0)), np.ascontiguousarray(H['nor'].mean(0)), H['code'], 0.4)
data |= {'positionHead': np.round((H['pos'] - neck) * 50000).astype(np.int16), 'normalHead': np.round(H['nor'] * 127).astype(np.int8), 'tuftHead': np.round(np.clip(H['tuft'], 0, 0.05) * 5000).astype(np.uint8), 'uvHead': np.round(np.clip(H['uv'], 0, 1) * 65535).astype(np.uint16),
         'codeHead': H['code'].astype(np.uint8), 'holdHead': np.round(np.stack([H['under'], H['fluff']], -1) * 255).astype(np.uint8), 'indexHead': H['index'].astype(np.uint16)}
def lump(code, keep, most):
    """A few triangles that will do for a head, a cap or a pair of ear defenders at thirty metres."""
    t = H['index'][np.isin(H['code'][H['index'][:, 0]], keep)]; ids = np.unique(t); back = np.zeros(len(H['code']), int); back[ids] = np.arange(len(ids)); mean = (H['pos'] + H['nor'] * H['tuft'][..., None] * (code == 10)).mean(0)
    o = heads.mesh('lump', mean[ids], back[t]); bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bm.to_mesh(o.data); bm.free()
    count = len(o.data.polygons); mod(o, 'DECIMATE', ratio=min(1, most / count), use_collapse_triangulate=True); bake_mods(o); a = o.data.attributes.new('code', 'INT', 'POINT'); a.data.foreach_set('value', np.full(len(o.data.vertices), code)); o.data.uv_layers.new(name='UVMap'); return o
far = worn.copy(); far.data = worn.data.copy(); far.name = 'far'; scene.collection.objects.link(far); mod(far, 'DECIMATE', ratio=1160 / len(worn.data.polygons)); bake_mods(far)
bpy.ops.object.select_all(action='DESELECT')
for o in (far, lump(10, [0], 170), lump(11, [2, 3], 60), lump(12, [4, 5], 72)): o.select_set(True)
bpy.context.view_layer.objects.active = far; bpy.ops.object.join(); pack(far, 'Far')
head = {'bones': {b: [[round(float(c), 4) for c in q] for q in ends[b]] for b in BONES}, 'neck': [round(float(c), 5) for c in neck], 'eyes': [round(float(c), 4) for c in crown.eyes[0]], 'lips': round(crown.lips, 4), 'middle': [round(float(c), 4) for c in crown.middle],
        'hem': round(float(ends['upper.L'][0][0] + HEM * (ends['upper.L'][1][0] - ends['upper.L'][0][0])), 4), 'wrist': round(float(ends['fore.L'][1][0]), 4), 'tuck': round(float(TUCK), 4), 'fingers': FINGERS, 'tie': [round(float(c), 4) for c in crown.tie],
        'faces': [{'skin': [round(float(c), 4) for c in tone], 'woman': bool(f.get('woman')), 'gone': f.get('recede', 0), 'tail': bool(f.get('pony'))} for f, tone in zip(heads.FACES, crown.tone)], 'sections': [], 'sleeves': 1}; blob = b''
# Whose arm the cloth of a sleeve is, and the folds under it.
crew_sleeves.mend(lambda name: data[name], data.__setitem__, head['bones'])
for k_, v in data.items():
    b = v.tobytes(); b += b'\0' * (-len(b) % 4); head['sections'].append([k_, v.dtype.str[1:], int(v.size), len(blob)]); blob += b
t = json.dumps(head, separators=(',', ':')).encode(); t += b' ' * (-(len(t) + 4) % 4)
open(os.path.join(OUT, 'crew.bin'), 'wb').write(gzip.compress(len(t).to_bytes(4, 'little') + t + blob, 9, mtime=0))

if len(sys.argv) > 1:
    # Both sets of clothes, the full and the light side by side.
    tint = {'suit': (0.35, 0.03, 0.03), 'shirt': (0.03, 0.08, 0.3), 'slacks': (0.03, 0.03, 0.035), 'arm': (0.55, 0.3, 0.2), 'glove': (0.05, 0.05, 0.05), 'lid': (0.6, 0.6, 0.6)}; col = lambda name: tint.get(name, (0.08, 0.08, 0.09))
    def look(name, c, bumps=None):
        m = bpy.data.materials.new(name); m.use_nodes = True; q = m.node_tree.nodes['Principled BSDF']; q.inputs['Base Color'].default_value = (*c, 1); q.inputs['Roughness'].default_value = 0.75
        if bumps: im = m.node_tree.nodes.new('ShaderNodeTexImage'); im.image = bumps; nm = m.node_tree.nodes.new('ShaderNodeNormalMap'); m.node_tree.links.new(im.outputs[0], nm.inputs['Color']); m.node_tree.links.new(nm.outputs[0], q.inputs['Normal'])
        return m
    for o in scene.objects: o.hide_render = True
    for x, parts, low, name in ((-1.65, OVERALLS, worn, 'crew'), (0.55, SHIRT, smart, 'staff')):
        for o, *_ in parts:
            c = o.copy(); c.data = o.data.copy(); scene.collection.objects.link(c); c.hide_render = False; c.location.x = x; c.data.materials.clear(); c.data.materials.append(look(o.name, col(o.name)))
        low.hide_render = False; low.location.x = x + 1.1; code = [a.value for a in low.data.attributes['code'].data]; low.data.materials.clear(); names = {k: o.name for o, _, k in parts}; order = sorted(names)
        for k in order: low.data.materials.append(look(names[k] + 'low', col(names[k]), bpy.data.images['NORMAL' + name]))
        low.data.polygons.foreach_set('material_index', [order.index(code[q.vertices[0]]) for q in low.data.polygons])
    bpy.ops.object.light_add(type='SUN', rotation=(0.9, 0.2, 0.7)); bpy.context.object.data.energy = 3.5
    scene.world.use_nodes = True; scene.world.node_tree.nodes['Background'].inputs[0].default_value = (0.35, 0.4, 0.5, 1)
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); scene.collection.objects.link(cam); scene.camera = cam; turn = float(os.environ.get('TURN', 0))
    cam.location = (7 * math.sin(turn), -7 * math.cos(turn), 1.3); cam.rotation_euler = (math.radians(87), 0, turn); cam.data.lens = 62
    scene.cycles.samples = 24; scene.cycles.use_denoising = True; scene.render.resolution_x = 1700; scene.render.resolution_y = 900; scene.render.filepath = sys.argv[1]; bpy.ops.render.render(write_still=True)
