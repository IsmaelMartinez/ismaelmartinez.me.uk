"""
The people in the stands: thirty-two of them, posed from MakeHuman's bodies (CC0), dressed and lit in Blender, and
flattened to a sheet the stands draw one to a seat.

    python3 scripts/grandprix/crowd.py [preview.png]      needs Blender as a module (pip install bpy)

Writes assets/crowd.webp, 2048 x 1024, sixteen people to a row. Each is 0.66 m wide and 1.9 m tall, feet at the bottom.
The upper two rows are the people, their shirts left pale; the lower two say where the shirt is, so that the game can dye it.
"""
import math, os, random, sys, tempfile
import bpy
import numpy as np
from PIL import Image
import places
from body import load

OUT = os.path.join(places.ROOT, 'src/games/grandprix/assets')
COLS, ROWS, TW, TH = 16, 2, 128, 256
WIDE, HIGH = 0.66, 1.9
random.seed(5)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
B = lambda p: np.stack([p[..., 0], -p[..., 2], p[..., 1]], -1)
PARENT = {'chest': 'hips', 'head': 'chest', **{f'{a}.{s}': (f'{b}.{s}' if b in ('upper', 'fore', 'thigh', 'shin') else b) for s in 'LR' for a, b in (('upper', 'chest'), ('fore', 'upper'), ('hand', 'fore'), ('thigh', 'hips'), ('shin', 'thigh'), ('foot', 'shin'))}}

def rot(x=0, y=0, z=0):
    (cx, sx), (cy, sy), (cz, sz) = [(math.cos(math.radians(a)), math.sin(math.radians(a))) for a in (x, y, z)]
    return np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]]) @ np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]) @ np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]])

def about(axis, a):
    x, y, z = np.array(axis, float) / np.linalg.norm(axis); K = np.array([[0, -z, y], [z, 0, -x], [-y, x, 0]]); a = math.radians(a)
    return np.eye(3) + math.sin(a) * K + (1 - math.cos(a)) * K @ K

def arm(s, kind):
    """Upper arm: how far forwards, and how far out from the forty-five degrees it is modelled at. Elbow: its bend, and which way the forearm points."""
    q = 1 if s == 'L' else -1
    fwd, out, bend, inward = {'lap': (22, -36, 72, 42), 'knee': (38, -34, 34, 14), 'up': (10, 128, 26, -30), 'wave': (30, 84, 84, -70), 'clap': (50, -34, 84, 44),
                              'fold': (26, -34, 98, 78), 'face': (64, -30, 132, 34), 'down': (-4, -36, 12, 0), 'cup': (24, -36, 98, 18)}[kind]
    d = np.array([q * 0.707, -0.707, 0])
    return rot(-fwd) @ rot(0, 0, out * q), about(d, inward * q) @ about(np.cross(d, [0, 0, 1]), bend)

def mat(name, rgb, rough=0.8):
    m = bpy.data.materials.new(name); m.use_nodes = True; p = m.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = (*rgb, 1); p.inputs['Roughness'].default_value = rough; return m
def flat(name, v):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
    e = nt.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = (v, v, v, 1); o = nt.nodes.new('ShaderNodeOutputMaterial'); nt.links.new(e.outputs[0], o.inputs[0]); return m
YES, NO = flat('yes', 1), flat('no', 0)

BODIES = {}
def body(kind):
    if kind not in BODIES:
        V, faces, used, rig, start, end, W, BONES, ends, hip, waist, neck = load(f'caucasian-{kind}-young', 1.77 if kind == 'male' else 1.65)
        keep = set(int(i) for i in used); V = V.copy()
        n = np.zeros_like(V)
        for f in faces:
            p = V[f[:3]]; c = np.cross(p[1] - p[0], p[2] - p[0]); n[f] += c
        n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
        near = [[] for _ in V]
        for f in faces:
            for a, b in zip(f, f[1:] + f[:1]): near[a].append(b); near[b].append(a)
        BODIES[kind] = V, faces, W, BONES, ends, hip, waist, neck, n, near
    return BODIES[kind]

def person(k):
    """Builds one, facing the camera, and returns the objects with whether each is dyed."""
    kind = 'female' if k % 5 in (1, 3) else 'male'
    V, faces, W, BONES, ends, hip, waist, neck, n, near = body(kind)
    stands = k % 8 == 6 or k % 16 == 3
    arms = [('lap', 'lap'), ('up', 'up'), ('knee', 'knee'), ('clap', 'clap'), ('fold', 'fold'), ('wave', 'lap'), ('up', 'down' if stands else 'knee'), ('face', 'face'), ('cup', 'lap'), ('lap', 'wave'), ('knee', 'cup')][(k * 7 + k // 11) % 11]
    if stands: arms = [('up', 'up'), ('wave', 'down'), ('clap', 'clap'), ('down', 'up')][(k // 4) % 4]
    j = lambda a: random.uniform(-a, a)
    R = {'hips': rot(-4 + j(4), j(8)), 'chest': rot(random.choice([4, 12, 20]) + j(4), j(7), j(4)), 'head': rot(-6 + j(8), j(34), j(6))}
    for s, a in zip('LR', arms):
        up, fore = arm(s, a); R[f'upper.{s}'] = up; R[f'fore.{s}'] = fore; R[f'hand.{s}'] = rot()
        q = 1 if s == 'L' else -1; wide = random.uniform(2, 12) * q
        R[f'thigh.{s}'] = rot(-3, 0, 2 * q) if stands else rot(-82 + j(5), 0, wide); R[f'shin.{s}'] = rot(4) if stands else rot(80 + j(10)); R[f'foot.{s}'] = rot()
    M = {}
    for b in BONES:
        at = ends[b][0]; up = PARENT.get(b); r = R[b]
        P, o = M[up] if up else (np.eye(3), np.zeros(3))
        M[b] = (P @ r, P @ (at - r @ at) + o)
    pose = lambda p, w: sum(w[:, i:i + 1] * (p @ M[b][0].T + M[b][1]) for i, b in enumerate(BONES))
    drop = pose(V, W)[np.unique(np.concatenate(faces)), 1].min()
    along = lambda b, p: ((p - ends[b][0]) @ (ends[b][1] - ends[b][0])) / np.sum((ends[b][1] - ends[b][0]) ** 2)
    w = lambda b: W[:, BONES.index(b)]
    limb = lambda a, b: np.max([np.where(w(f'{a}.{s}') + w(f'{b}.{s}') > 0.5, along(f'{a}.{s}', V), -9) for s in 'LR'], 0)
    upper, fore, thigh, shin = limb('upper', 'fore'), limb('fore', 'hand'), limb('thigh', 'shin'), limb('shin', 'foot')
    top = V[np.unique(np.concatenate(faces)), 1].max(); headed = w('head') > 0.6
    skull = V[headed & (V[:, 1] > neck[1] + 0.09)]; cz = (skull[:, 2].min() + skull[:, 2].max()) / 2
    made = []
    def mesh(name, on, grow, m, dyed=False, relax=0, bend=None):
        fs = [f for f in faces if all(on[i] for i in f)]
        if not fs: return None
        p = V + n * (grow if np.ndim(grow) == 0 else grow[:, None])
        ids = np.unique(np.concatenate(fs))
        for _ in range(relax):
            q = p.copy()
            for i in ids: q[i] = 0.5 * p[i] + 0.5 * p[near[i]].mean(0)
            p = q
        if bend is not None: p = bend(p)
        p = pose(p, W) - [0, drop, 0]; back = {int(i): a for a, i in enumerate(ids)}
        d = bpy.data.meshes.new(name); d.from_pydata([tuple(v) for v in B(p[ids])], [], [[back[i] for i in f] for f in fs]); d.validate()
        o = bpy.data.objects.new(name, d); scene.collection.objects.link(o); d.materials.append(m)
        for q in d.polygons: q.use_smooth = True
        s = o.modifiers.new('s', 'SUBSURF'); s.levels = s.render_levels = 1
        made.append((o, dyed)); return o
    skin = random.choice([(0.62, 0.38, 0.27), (0.55, 0.32, 0.22), (0.66, 0.43, 0.32), (0.36, 0.2, 0.13), (0.17, 0.09, 0.06), (0.48, 0.29, 0.19)])
    hair = random.choice([(0.03, 0.02, 0.015), (0.09, 0.05, 0.025), (0.015, 0.012, 0.012), (0.3, 0.19, 0.09), (0.25, 0.24, 0.23), (0.14, 0.07, 0.03)])
    if skin[0] < 0.4: hair = (0.012, 0.01, 0.01)
    mesh('skin', np.ones(len(V), bool), 0.0, mat('skin', skin, 0.55))
    sleeve = random.choice([0.55, 0.62, 0.95, 9])
    trunk = (w('hips') + w('chest') > 0.5) & (V[:, 1] > hip[1] + (-0.03 if stands else 0.075)) & (V[:, 1] < neck[1] - 0.012)
    sleeves = (upper > -5) & (upper < sleeve) if sleeve < 5 else (upper > -5) | ((fore > -5) & (fore < 0.9))
    mesh('shirt', trunk | sleeves | (w('chest') + w('upper.L') + w('upper.R') > 0.6) & (V[:, 1] < neck[1] - 0.012) & ((upper < sleeve) | (sleeve > 5)), 0.022, mat('shirt', (0.5, 0.5, 0.5), 0.9), True, 2)
    short = random.random() < 0.4
    legs = random.choice([(0.03, 0.05, 0.11), (0.06, 0.1, 0.2), (0.03, 0.03, 0.035), (0.33, 0.26, 0.17), (0.2, 0.2, 0.2), (0.12, 0.17, 0.26)])
    mesh('legs', ((w('hips') > 0.4) & (V[:, 1] < waist[1] - 0.02)) | ((thigh > -5) & (thigh < 1.2) & ((shin < -5) | (shin < 0.12)) if short else ((thigh > -5) | (shin > -5)) & (shin < 0.93)), 0.014, mat('legs', legs, 0.9), relax=1)
    mesh('shoes', shin > 0.95, 0.012, mat('shoes', random.choice([(0.5, 0.5, 0.5), (0.03, 0.03, 0.03), (0.3, 0.05, 0.04), (0.1, 0.12, 0.2)]), 0.6), relax=1)
    cap = random.random() < 0.42
    long = kind == 'female'
    brow = top - 0.075
    scalp = headed & ((V[:, 1] > brow) | (V[:, 2] < cz + 0.01) & (V[:, 1] > top - (0.26 if long else 0.17)))
    mesh('hair', scalp, (0.012 if cap else 0.03) if long else (0.006 if cap else 0.014), mat('hair', hair, 0.6), relax=1)
    if cap:
        dyed = random.random() < 0.6
        m = mat('cap', (0.5, 0.5, 0.5) if dyed else random.choice([(0.5, 0.03, 0.03), (0.02, 0.03, 0.1), (0.6, 0.6, 0.58), (0.55, 0.4, 0.03)]), 0.8)
        mesh('cap', headed & (V[:, 1] > top - 0.095), 0.02, m, dyed, 1)
        front = V[headed & (np.abs(V[:, 1] - top + 0.09) < 0.02)][:, 2].max()
        r = 0.075; peak = np.array([[math.sin(a) * r * 1.05, top - 0.085 - 0.01 * (f > 0), front - 0.01 + f * math.cos(a) * r] for f in (0, 1) for a in np.linspace(-1.35, 1.35, 9)])
        ww = np.zeros((18, len(BONES))); ww[:, BONES.index('head')] = 1; p = B(pose(peak, ww) - [0, drop, 0])
        d = bpy.data.meshes.new('peak'); d.from_pydata([tuple(v) for v in p], [], [[i, i + 1, i + 10, i + 9] for i in range(8)]); o = bpy.data.objects.new('peak', d); scene.collection.objects.link(o); d.materials.append(m); made.append((o, dyed))
    if random.random() < 0.4:
        eye = top - 0.115; f = V[headed & (np.abs(V[:, 1] - eye) < 0.015)][:, 2].max(); g = []
        for x in (-0.034, 0.034): g += [[x - 0.028, eye - 0.018, f + 0.004], [x + 0.028, eye - 0.018, f + 0.004], [x + 0.03, eye + 0.018, f + 0.004], [x - 0.03, eye + 0.018, f + 0.004]]
        g = np.array(g); g[:, 2] -= np.abs(g[:, 0]) * 0.35; ww = np.zeros((8, len(BONES))); ww[:, BONES.index('head')] = 1; p = B(pose(g, ww) - [0, drop, 0])
        d = bpy.data.meshes.new('shades'); d.from_pydata([tuple(v) for v in p], [], [[0, 1, 2, 3], [4, 5, 6, 7]]); o = bpy.data.objects.new('shades', d); scene.collection.objects.link(o); d.materials.append(mat('shades', (0.01, 0.01, 0.012), 0.2)); made.append((o, False))
    return made

scene.render.engine = 'CYCLES'; scene.cycles.device = 'CPU'; scene.cycles.samples = 24; scene.cycles.use_denoising = False; scene.render.film_transparent = True
scene.view_settings.view_transform = 'Standard'
scene.render.resolution_x = TW * 2 * 95 // 66 // 2 * 2; scene.render.resolution_y = TH * 2
scene.world = bpy.data.worlds.new('w'); scene.world.use_nodes = True; bg = scene.world.node_tree.nodes['Background']; bg.inputs[0].default_value = (0.92, 0.96, 1, 1); bg.inputs[1].default_value = 0.42
bpy.ops.object.light_add(type='SUN', rotation=(math.radians(34), math.radians(-34), 0)); sun = bpy.context.object; sun.data.energy = 2.2; sun.data.angle = 0.2
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); scene.collection.objects.link(cam); scene.camera = cam
cam.data.type = 'ORTHO'; cam.data.ortho_scale = HIGH; cam.data.sensor_fit = 'VERTICAL'; cam.location = (0, -6, HIGH / 2 - 0.35); cam.rotation_euler = (math.radians(90 + 3.3), 0, 0)
sheet = np.zeros((TH * ROWS * 2, TW * COLS, 4), np.uint8); shot = os.path.join(tempfile.mkdtemp(), 'p.png')
def picture():
    scene.render.filepath = shot; bpy.ops.render.render(write_still=True); im = Image.open(shot).convert('RGBA')
    w = im.width * WIDE / (HIGH * im.width / im.height); x = (im.width - w) / 2
    a = np.asarray(im, np.float32) / 255; a[..., :3] *= a[..., 3:]                       # so that edges do not go dark in the shrinking
    a = np.stack([np.asarray(Image.fromarray(a[..., c]).resize((TW, TH), Image.LANCZOS, box=(x, 0, x + w, im.height))) for c in range(4)], -1)
    a = np.clip(a, 0, 1); a[..., :3] /= np.maximum(a[..., 3:], 0.02); return np.clip(a, 0, 1)
for k in range(COLS * ROWS):
    if len(sys.argv) > 2 and k >= int(sys.argv[2]): break
    for o in [o for o in scene.objects if o.type == 'MESH']: bpy.data.objects.remove(o)
    made = person(k); r, c = k // COLS, k % COLS
    scene.cycles.samples = 24; col = picture()
    for o, dyed in made: o.data.materials[0] = YES if dyed else NO
    scene.cycles.samples = 4; dye = picture()
    # Under the edge the colour goes on, or the smaller copies of the sheet would have dark rims.
    solid = col[..., 3] > 0.5; mean = col[solid][:, :3].mean(0) if solid.any() else np.zeros(3)
    for y in range(TH):
        xs = np.nonzero(solid[y])[0]
        col[y, ~solid[y], :3] = col[y, xs[np.abs(np.arange(TW)[~solid[y]][:, None] - xs[None]).argmin(1)], :3] if len(xs) else mean
    sheet[r * TH:(r + 1) * TH, c * TW:(c + 1) * TW] = np.round(col * 255)
    m = np.round(dye[..., 0] * dye[..., 3] * 255); q = sheet[(r + ROWS) * TH:(r + ROWS + 1) * TH, c * TW:(c + 1) * TW]; q[..., :3] = m[..., None]; q[..., 3] = 255
Image.fromarray(sheet).save(os.path.join(OUT, 'crowd.webp'), quality=86, alpha_quality=80, method=6, exact=True)
if len(sys.argv) > 1:
    im = Image.new('RGBA', (TW * COLS, TH * ROWS * 2), (70, 75, 85, 255)); im.alpha_composite(Image.fromarray(sheet)); im.convert('RGB').save(sys.argv[1])
