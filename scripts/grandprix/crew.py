"""
One mechanic for the pit crew, seventeen to a team: MakeHuman's body (CC0) in a race suit draped by a real cloth
simulation, with gloves, boots and a full-face helmet, baked down to a mesh light enough to draw thirty-four times.

    python3 scripts/grandprix/crew.py [preview.png]      needs Blender as a module (pip install bpy)

Writes assets/crew.bin (geometry, bones and weights, read by gl/figure.ts) and assets/crew.webp, crew-n.webp.
"""
import gzip, json, math, os, sys
import bpy, bmesh
import numpy as np
from mathutils import Vector, noise
from mathutils.kdtree import KDTree
from PIL import Image
import places

SRC = 'https://raw.githubusercontent.com/makehumancommunity/makehuman/master/makehuman/data/'
OUT = os.path.join(places.ROOT, 'src/games/grandprix/assets')
TALL = 1.77
SIZE = 1024

# ---- the body, its joints and its weights ------------------------------------------------
text = places.get(SRC + '3dobjs/base.obj', 'mh-base.obj').decode()
V, faces, part = [], [], ''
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
used = np.unique(np.concatenate(faces))
foot = V[used, 1].min(); k = TALL / (V[used, 1].max() - foot)
V = (V - [0, foot, 0]) * k
skel = json.loads(places.get(SRC + 'rigs/default.mhskel', 'mh.mhskel')); rig = json.loads(places.get(SRC + 'rigs/default_weights.mhw', 'mh.mhw'))['weights']
joint = lambda name: V[skel['joints'][name]].mean(0)
start = {b: joint(v['head']) for b, v in skel['bones'].items()}
end = {b: joint(v['tail']) for b, v in skel['bones'].items()}

# Fingers closed on something about as thick as a tool, before anything is dressed.
def turn(p, about, axis, a):
    q = p - about; axis = axis / np.linalg.norm(axis)
    return about + q * math.cos(a) + np.cross(axis, q) * math.sin(a) + axis * (q @ axis)[..., None] * (1 - math.cos(a))
children = {}
for b, v in skel['bones'].items(): children.setdefault(v['parent'], []).append(b)
def family(b): return [b] + [c for q in children.get(b, []) for c in family(q)]
def curl(bone, axis, a):
    global V
    w = np.zeros(len(V))
    for b in family(bone):
        for i, s in rig.get(b, []): w[i] += s
    at = start[bone].copy(); m = w > 0
    V[m] += (turn(V[m], at, axis, a) - V[m]) * np.minimum(w[m], 1)[:, None]
    for b in family(bone):
        start[b] = turn(start[b][None], at, axis, a)[0]; end[b] = turn(end[b][None], at, axis, a)[0]
for s, sign in (('L', 1), ('R', -1)):
    across = start[f'finger2-1.{s}'] - start[f'finger5-1.{s}']
    along = start[f'finger3-1.{s}'] - start[f'wrist.{s}']
    palm = np.cross(across, along) * sign
    # The palm looks down and in on a hanging arm; closing means turning the tips towards it.
    for f, much in ((2, 0.62), (3, 0.72), (4, 0.78), (5, 0.8)):
        for n, share in ((1, 0.8), (2, 1.15), (3, 0.8)):
            tip = end[f'finger{f}-{n}.{s}'] - start[f'finger{f}-{n}.{s}']
            axis = across if np.dot(np.cross(across, tip), palm) * sign > 0 else -across
            curl(f'finger{f}-{n}.{s}', axis, much * share)
    curl(f'finger1-2.{s}', along, -0.35 * sign)

BONES = ['hips', 'chest', 'head', *[f'{q}.{s}' for s in 'LR' for q in ('upper', 'fore', 'hand', 'thigh', 'shin', 'foot')]]
def home(b):
    s = '.' + b[-1] if b[-2:] in ('.L', '.R') else ''; q = b[:-2] if s else b
    if q == 'head' or q.startswith(('neck02', 'neck03', 'jaw', 'eye', 'levator', 'oculi', 'orbic', 'oris', 'risor', 'special', 'temp', 'tongue')): return 'head'
    if q.startswith(('spine01', 'spine02', 'spine03', 'neck01', 'clavicle', 'shoulder', 'breast')): return 'chest'
    if q.startswith('upperarm'): return 'upper' + s
    if q.startswith('lowerarm'): return 'fore' + s
    if q.startswith(('wrist', 'finger', 'metacarpal')): return 'hand' + s
    if q.startswith('upperleg'): return 'thigh' + s
    if q.startswith('lowerleg'): return 'shin' + s
    if q.startswith(('foot', 'toe')): return 'foot' + s
    return 'hips'
W = np.zeros((len(V), len(BONES)))
for b, list_ in rig.items():
    for i, s in list_: W[i, BONES.index(home(b))] += s
W[W.sum(1) == 0, 0] = 1
W /= W.sum(1, keepdims=True)
ends = {}
for s in 'LR':
    ends[f'upper.{s}'] = (start[f'upperarm01.{s}'], start[f'lowerarm01.{s}']); ends[f'fore.{s}'] = (start[f'lowerarm01.{s}'], start[f'wrist.{s}'])
    ends[f'hand.{s}'] = (start[f'wrist.{s}'], start[f'finger3-1.{s}'] + 0.25 * (start[f'finger3-1.{s}'] - start[f'wrist.{s}']))
    ends[f'thigh.{s}'] = (start[f'upperleg01.{s}'], start[f'lowerleg01.{s}']); ends[f'shin.{s}'] = (start[f'lowerleg01.{s}'], start[f'foot.{s}'])
    ends[f'foot.{s}'] = (start[f'foot.{s}'], start[f'toe2-1.{s}'])
hip = (ends['thigh.L'][0] + ends['thigh.R'][0]) / 2
waist = start['spine03']; neck = start['neck02']
ends['hips'] = (hip, waist); ends['chest'] = (waist, neck); ends['head'] = (neck, np.array([neck[0], V[used, 1].max(), neck[2]]))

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
    return obj(name, P[ids], [[back[int(i)] for i in f] for f in fs]), ids
def select(o):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
def mod(o, kind, **kw):
    m = o.modifiers.new(kind, kind)
    for a, b in kw.items(): setattr(m, a, b)
    return m
def bake_mods(o):
    dg = bpy.context.evaluated_depsgraph_get(); m = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); o.data = m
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
fore = np.max([np.where(W[:, BONES.index(f'fore.{s}')] + W[:, BONES.index(f'hand.{s}')] > 0.5, along(f'fore.{s}', V), -9) for s in 'LR'], 0)
shin = np.max([np.where(W[:, BONES.index(f'shin.{s}')] + W[:, BONES.index(f'foot.{s}')] > 0.5, along(f'shin.{s}', V), -9) for s in 'LR'], 0)
collar = neck[1] + 0.012
suitable = (fore < 0.97) & (shin < 0.93) & (V[:, 1] < collar + 0.03 * np.clip(-V[:, 2] * 8, 0, 1))
body, _ = sub('body', np.ones(len(V), bool))
suit, _ = sub('suit', suitable)
mod(suit, 'SUBSURF', levels=2, render_levels=2); bake_mods(suit)
relax(suit, 30)
# Overalls hang from the chest; they do not follow it.
relax(suit, 220, 0.5, lambda c: abs(c.x) < 0.19 and waist[1] + 0.04 < c.z < neck[1] - 0.1)
# Loose in the leg and the sleeve, closer round the waist and the cuffs.
p = co(suit); y = p[:, 2]
ease_ = lambda a, b, v: np.clip((v - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((v - a) / (b - a), 0, 1))
loose = 0.02 + 0.014 * np.exp(-((y - 0.72) / 0.2) ** 2) + 0.012 * np.exp(-((y - 0.35) / 0.18) ** 2) - 0.008 * np.exp(-((y - waist[1]) / 0.035) ** 2) + 0.008 * np.exp(-((y - 1.25) / 0.12) ** 2)
put(suit, p + normals(suit) * loose[:, None])
p = co(suit); g = G(p)
def zone(o, trim, white):
    a = o.data.color_attributes.new('zone', 'FLOAT_COLOR', 'POINT')
    c = np.zeros((len(o.data.vertices), 4)); c[:, 1] = trim; c[:, 2] = white; c[:, 3] = 1
    a.data.foreach_set('color', c.ravel())
# Team colour over the shoulders and down the outside of arms and legs; a pale patch front and back.
# Cut on the pattern, before it is worn, or every fold would tear the edge of a panel.
nrm = G(normals(suit)); ax = np.abs(g[:, 0]); edge = lambda d, w=0.03: np.clip(0.5 + d / w, 0, 1)
top = ends['upper.L'][0][1]
yoke = np.minimum.reduce([edge(g[:, 1] - top + 0.082), edge(0.27 - ax), edge(ax - 0.035)])
sleeve = np.minimum.reduce([edge(ax - 0.235), edge(g[:, 1] - 0.9), edge(nrm[:, 1] - 0.3, 0.5)])
leg = np.minimum.reduce([edge(hip[1] + 0.02 - g[:, 1]), edge(g[:, 1] - 0.1), edge(np.sign(g[:, 0]) * nrm[:, 0] - 0.8, 0.35)])
chest = np.minimum.reduce([edge(0.115 - ax), edge(top - 0.11 - g[:, 1]), edge(g[:, 1] - top + 0.185), edge(nrm[:, 2], 0.2)])
back = np.minimum.reduce([edge(0.135 - ax), edge(top - 0.105 - g[:, 1]), edge(g[:, 1] - top + 0.2), edge(-nrm[:, 2], 0.2)])
pair = np.empty(len(suit.data.edges) * 2, int); suit.data.edges.foreach_get('vertices', pair); pair = pair.reshape(-1, 2)
def even(v, rounds):
    """Averages a value with its neighbours', so that a seam runs clean where the cloth lies nearly along it."""
    n = np.bincount(pair.ravel(), minlength=len(v))
    for _ in range(rounds): v = 0.5 * v + 0.5 * (np.bincount(pair[:, 0], v[pair[:, 1]], len(v)) + np.bincount(pair[:, 1], v[pair[:, 0]], len(v))) / n
    return np.clip(0.5 + (v - 0.5) * 1.8, 0, 1)
zone(suit, even(np.maximum.reduce([yoke, sleeve, leg]), 14), even(np.maximum(chest, back), 5))

af = np.max([along(f'fore.{s}', g) * (np.abs(g[:, 0]) > 0.28) for s in 'LR'], 0); lg = g[:, 1]
ankle = ends['shin.L'][1][1]
pin = np.maximum.reduce([ease_(0.86, 0.95, af), ease_(ankle + 0.09, ankle + 0.05, lg), ease_(collar - 0.02, collar, lg) * (np.abs(g[:, 0]) < 0.12), 0.9 * np.exp(-((lg - waist[1]) / 0.016) ** 2) * (np.abs(g[:, 0]) < 0.24)])
vg = suit.vertex_groups.new(name='pin')
for i in np.nonzero(pin > 0.02)[0]: vg.add([int(i)], float(pin[i]), 'REPLACE')
c = mod(body, 'COLLISION'); body.collision.thickness_outer = 0.005; body.collision.cloth_friction = 12
cl = mod(suit, 'CLOTH'); s = cl.settings
s.quality = 5; s.mass = 0.32; s.tension_stiffness = s.compression_stiffness = 28; s.shear_stiffness = 12; s.bending_stiffness = 0.35; s.air_damping = 2
s.vertex_group_mass = 'pin'; s.pin_stiffness = 1; s.shrink_min = s.shrink_max = -0.075
cl.collision_settings.distance_min = 0.004; cl.collision_settings.collision_quality = 2
FRAMES = 28; cl.point_cache.frame_end = FRAMES
base = p.copy()
import hashlib
kept = os.environ.get('GP_CACHE') and os.path.join(os.environ['GP_CACHE'], 'drape-' + hashlib.md5(p.tobytes() + pin.tobytes() + str([FRAMES, s.quality, s.mass, s.tension_stiffness, s.bending_stiffness, s.shrink_min]).encode()).hexdigest()[:10] + '.npy')
if kept and os.path.exists(kept): suit.modifiers.clear(); put(suit, np.load(kept))
else:
    for f in range(1, FRAMES + 1): scene.frame_set(f)
    bake_mods(suit)
    if kept: np.save(kept, co(suit))
mod(suit, 'SUBSURF', levels=1, render_levels=1); bake_mods(suit)
p = co(suit); g = G(p); base = p
hi = co(suit); print('suit', len(hi), flush=True)
relax(suit, 2, 0.4)

# ---- gloves, boots, belt, helmet ----------------------------------------------------------
glove, _ = sub('glove', fore > 0.8)
mod(glove, 'SUBSURF', levels=1, render_levels=1); bake_mods(glove); relax(glove, 3)
p = co(glove); f = np.max([along(f'fore.{s}', G(p)) for s in 'LR'], 0)
put(glove, p + normals(glove) * (0.004 + 0.016 * np.clip((0.97 - f) / 0.14, 0, 1))[:, None]); zone(glove, 0, 0)
boot, _ = sub('boot', shin > 0.72)
m = mod(boot, 'SOLIDIFY', thickness=0.012, offset=1); bake_mods(boot)
m = mod(boot, 'REMESH', mode='VOXEL', voxel_size=0.009); bake_mods(boot); relax(boot, 16)
p = co(boot); n = normals(boot); p = p + n * (0.006 + 0.006 * ease_(ankle - 0.01, ankle + 0.07, p[:, 2]))[:, None]
sole = p[:, 2] < 0.032; p[sole] += n[sole] * [0.006, 0.006, 0]; p[:, 2] = np.maximum(p[:, 2], 0.0); put(boot, p); zone(boot, 0, ((p[:, 2] < 0.03) & (p[:, 2] > 0.004)).astype(float) * 0.5)
ring = []
near = np.abs(hi[:, 2] - waist[1]) < 0.02
hr = hi[near & (np.abs(hi[:, 0]) < 0.24)]; mid = np.array([0, hr[:, 1].mean()])
ang = np.arctan2(hr[:, 1] - mid[1], hr[:, 0]); rad = np.hypot(hr[:, 0], hr[:, 1] - mid[1])
for zz, grow in ((-0.024, -0.004), (-0.022, 0.006), (0.022, 0.006), (0.024, -0.004)):
    for a in np.linspace(-math.pi, math.pi, 48, endpoint=False):
        d = np.abs(np.angle(np.exp(1j * (ang - a)))); r = np.percentile(rad[d < 0.2], 80) + grow
        ring.append([math.cos(a) * r, mid[1] + math.sin(a) * r, waist[1] + zz])
belt = obj('belt', ring, [[q * 48 + a, q * 48 + (a + 1) % 48, q * 48 + 48 + (a + 1) % 48, q * 48 + 48 + a] for q in range(3) for a in range(48)]); zone(belt, 0, 0)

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
hood, _ = sub('hood', (V[:, 1] > neck[1] - 0.012 - 0.03 * (V[:, 2] > neck[2] + 0.03)) & (V[:, 1] < neck[1] + 0.13) & (np.abs(V[:, 0]) < 0.13))
mod(hood, 'SUBSURF', levels=1, render_levels=1); bake_mods(hood); relax(hood, 8); put(hood, co(hood) + normals(hood) * 0.011); zone(hood, 0, 0)

# ---- the light one, and the bake -----------------------------------------------------------
PARTS = [(suit, 3300, 0), (glove, 900, 1), (boot, 620, 2), (belt, 96, 1), (lid, 760, 3), (hood, 120, 1)]
lows, spans = [], []
for o, most, code in PARTS:
    l = o.copy(); l.data = o.data.copy(); l.name = o.name + '_low'; scene.collection.objects.link(l)
    if o is suit: relax(l, 7)
    count = sum(len(q.vertices) - 2 for q in l.data.polygons)
    mod(l, 'TRIANGULATE'); bake_mods(l)
    if o is not belt: mod(l, 'DECIMATE', ratio=min(1, most / count), use_collapse_triangulate=True); bake_mods(l)
    a = l.data.attributes.new('code', 'INT', 'POINT'); a.data.foreach_set('value', np.full(len(l.data.vertices), code)); lows.append(l)
bpy.ops.object.select_all(action='DESELECT')
for l in lows: l.select_set(True)
bpy.context.view_layer.objects.active = lows[0]; bpy.ops.object.join(); low = lows[0]
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=math.radians(72), island_margin=0.006, area_weight=0.4); bpy.ops.object.mode_set(mode='OBJECT')
for q in low.data.polygons: q.use_smooth = True

scene.render.engine = 'CYCLES'; scene.cycles.device = 'CPU'; scene.cycles.samples = 24; scene.cycles.use_denoising = False
scene.world = bpy.data.worlds.new('w'); scene.world.light_settings.distance = 0.35
mat = bpy.data.materials.new('high'); mat.use_nodes = True; nt = mat.node_tree; nt.nodes.clear()
at = nt.nodes.new('ShaderNodeAttribute'); at.attribute_name = 'zone'; em = nt.nodes.new('ShaderNodeEmission'); ou = nt.nodes.new('ShaderNodeOutputMaterial')
nt.links.new(at.outputs['Color'], em.inputs['Color']); nt.links.new(em.outputs[0], ou.inputs[0])
for o, *_ in PARTS: o.data.materials.clear(); o.data.materials.append(mat)
lm = bpy.data.materials.new('low'); lm.use_nodes = True; low.data.materials.clear(); low.data.materials.append(lm)
body.hide_render = True
def bake(kind, name, colour):
    img = bpy.data.images.new(name, SIZE, SIZE, float_buffer=True); img.colorspace_settings.name = 'Non-Color'
    n = lm.node_tree.nodes.new('ShaderNodeTexImage'); n.image = img; lm.node_tree.nodes.active = n
    bpy.ops.object.select_all(action='DESELECT')
    for o, *_ in PARTS: o.select_set(True)
    low.select_set(True); bpy.context.view_layer.objects.active = low
    kw = {'normal_space': 'TANGENT'} if kind == 'NORMAL' else {}
    bpy.ops.object.bake(type=kind, use_selected_to_active=True, cage_extrusion=0.014, max_ray_distance=0.03, margin=8, use_clear=True, **kw)
    a = np.empty(SIZE * SIZE * 4, np.float32); img.pixels.foreach_get(a); return a.reshape(SIZE, SIZE, 4)[::-1, :, :3]
low.hide_render = False
scene.cycles.samples = 4; nmap = bake('NORMAL', 'n', None); zones = bake('EMIT', 'z', None)
scene.cycles.samples = 40; ao = bake('AO', 'a', None)
mask = zones.copy(); mask[..., 0] = np.clip(ao[..., 0], 0, 1) ** 0.9
to = lambda a: Image.fromarray(np.clip(np.round(a * 255), 0, 255).astype(np.uint8))
to(mask).save(os.path.join(OUT, 'crew.webp'), quality=88, method=6); to(nmap).save(os.path.join(OUT, 'crew-n.webp'), quality=90, method=6)

# ---- pack: a vertex for every corner that differs ---------------------------------------------
tree = KDTree(len(used)); [tree.insert(Vector(P[i]), int(i)) for i in used]; tree.balance()
data = {}
def pack(o, tag):
    me = o.data; me.calc_loop_triangles(); uv = me.uv_layers.active.data; code = [a.value for a in me.attributes['code'].data]
    lp = co(o); LW = np.zeros((len(lp), len(BONES)))
    for i, q in enumerate(lp):
        if code[i] == 3: LW[i, 2] = 1; continue              # the helmet does not bend
        for _, j, d in tree.find_n(Vector(q), 6): LW[i] += W[j] / (d + 0.004)
    LW /= LW.sum(1, keepdims=True)
    bm = bmesh.new(); bm.from_mesh(me); bm.verts.ensure_lookup_table()
    for _ in range(2):
        LW = np.array([LW[v.index] if code[v.index] == 3 or not v.link_edges else 0.5 * LW[v.index] + 0.5 * np.mean([LW[e.other_vert(v).index] for e in v.link_edges], 0) for v in bm.verts])
    bm.free()
    seen, vert, index = {}, [], []
    for tri in me.loop_triangles:
        for l in tri.loops:
            v = me.loops[l].vertex_index; t = uv[l].uv; nn = me.corner_normals[l].vector
            key = (v, round(t[0] * 4096), round(t[1] * 4096), round(nn[0] * 50), round(nn[1] * 50), round(nn[2] * 50))
            if key not in seen: seen[key] = len(vert); vert.append((v, t[0], 1 - t[1], *nn))
            index.append(seen[key])
    vi = np.array([q[0] for q in vert]); pos = G(lp[vi]); nor = G(np.array([q[3:6] for q in vert])); tex = np.array([q[1:3] for q in vert])
    order = np.argsort(-LW[vi], axis=1)[:, :4]; ww = np.take_along_axis(LW[vi], order, 1); ww /= ww.sum(1, keepdims=True); wb = np.round(ww * 255).astype(int); wb[:, 0] += 255 - wb.sum(1)
    for k_, v in {'position': np.round(pos * 10000).astype(np.int16), 'normal': np.round(nor * 127).astype(np.int8), 'uv': np.round(np.clip(tex, 0, 1) * 65535).astype(np.uint16),
                  'bone': order.astype(np.uint8), 'weight': wb.astype(np.uint8), 'code': np.array(code)[vi].astype(np.uint8), 'index': np.array(index, np.uint16)}.items(): data[k_ + tag] = v
    print('figure', tag or 'near', len(index) // 3, 'tris', len(vert), 'verts')
pack(low, '')
far = low.copy(); far.data = low.data.copy(); scene.collection.objects.link(far); mod(far, 'DECIMATE', ratio=0.2); bake_mods(far); far.hide_render = True; pack(far, 'Far')
head = {'bones': {b: [[round(float(c), 4) for c in q] for q in ends[b]] for b in BONES}, 'sections': []}; blob = b''
for k_, v in data.items():
    b = v.tobytes(); b += b'\0' * (-len(b) % 4); head['sections'].append([k_, v.dtype.str[1:], int(v.size), len(blob)]); blob += b
t = json.dumps(head, separators=(',', ':')).encode(); t += b' ' * (-(len(t) + 4) % 4)
open(os.path.join(OUT, 'crew.bin'), 'wb').write(gzip.compress(len(t).to_bytes(4, 'little') + t + blob, 9, mtime=0))

if len(sys.argv) > 1:
    # The high one and the light one side by side.
    look = bpy.data.materials.new('look'); look.use_nodes = True; q = look.node_tree.nodes['Principled BSDF']; q.inputs['Base Color'].default_value = (0.35, 0.03, 0.03, 1); q.inputs['Roughness'].default_value = 0.75
    for o, *_ in PARTS: o.data.materials.clear(); o.data.materials.append(look); o.location.x = -0.55
    q = lm.node_tree.nodes['Principled BSDF']; q.inputs['Base Color'].default_value = (0.35, 0.03, 0.03, 1); q.inputs['Roughness'].default_value = 0.75
    im = next(n for n in lm.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image.name.startswith('n')); nm = lm.node_tree.nodes.new('ShaderNodeNormalMap')
    lm.node_tree.links.new(im.outputs[0], nm.inputs['Color']); lm.node_tree.links.new(nm.outputs[0], q.inputs['Normal']); low.location.x = 0.55
    bpy.ops.object.light_add(type='SUN', rotation=(0.9, 0.2, 0.7)); bpy.context.object.data.energy = 3.5
    scene.world.use_nodes = True; scene.world.node_tree.nodes['Background'].inputs[0].default_value = (0.35, 0.4, 0.5, 1)
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); scene.collection.objects.link(cam); scene.camera = cam
    cam.location = (0.3, -4.6, 1.3); cam.rotation_euler = (math.radians(85), 0, math.radians(3)); cam.data.lens = 62
    scene.cycles.samples = 24; scene.render.resolution_x = 1100; scene.render.resolution_y = 900; scene.render.filepath = sys.argv[1]; bpy.ops.render.render(write_still=True)
