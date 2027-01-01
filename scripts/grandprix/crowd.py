"""
The people in the stands: twelve of them, made from MakeHuman's bodies (CC0), dressed and lit in Blender, and each taken in
twenty poses that belong together, so that going from one to the next reads as the same person moving. After them come sixteen
pictures of people who do one thing only (`EXTRAS`). The stands draw one to a seat, and `src/games/grandprix/gl/crowd.ts` says
who does what and when.

    python3 scripts/grandprix/crowd.py [preview.png] [people, 12 the extras]      needs Blender as a module (pip install bpy); some ten minutes

Writes assets/crowd.webp, 4096 x 1536: four bands of thirty-two sitting (128 x 160) over thirty-two standing (128 x 224),
ten of each to a person, one person after another, and eight of each for the extras. A picture is 1.1 m wide and 1.57 or 2.2 m tall, feet at the bottom.
What the game is to dye is pure green there, and only that: nothing else has more green in it than red or blue.
"""
import math, os, random, sys, tempfile
import bpy
import numpy as np
from PIL import Image
import places
from body import load

OUT = os.path.join(places.ROOT, 'src/games/grandprix/assets')
PEOPLE, ACROSS, TW, LOW, TALL = 12, 32, 128, 160, 224
WIDE, HIGH = 1.1, 2.2
SEATED = ['ahead', 'left', 'right', 'own', 'open', 'shut', 'rise', 'chat', 'fold', 'call']
UP = ['ahead', 'left', 'right', 'half', 'up', 'upleft', 'upright', 'own', 'open', 'shut']
# Those who come after the twelve: asleep under a hat, two of a drum, an air horn, heads in hands, and so on; and on their feet two steps
# down towards us, two up with their backs to us, a seller with a tray, and hands on heads.
EXTRAS = [['asleep', 'drum', 'beat', 'horn', 'grief', 'bored', 'read', 'gasp'], ['down', 'downon', 'climb', 'climbon', 'tray', 'trayon', 'despair', 'woe']]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
B = lambda p: np.stack([p[..., 0], -p[..., 2], p[..., 1]], -1)
PARENT = {'chest': 'hips', 'head': 'chest', **{f'{a}.{s}': (f'{b}.{s}' if b in ('upper', 'fore', 'thigh', 'shin') else b) for s in 'LR' for a, b in (('upper', 'chest'), ('fore', 'upper'), ('hand', 'fore'), ('thigh', 'hips'), ('shin', 'thigh'), ('foot', 'shin'))}}

def rot(x=0, y=0, z=0):
    (cx, sx), (cy, sy), (cz, sz) = [(math.cos(math.radians(a)), math.sin(math.radians(a))) for a in (x, y, z)]
    return np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]]) @ np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]) @ np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]])
unit = lambda v: np.asarray(v, float) / max(np.linalg.norm(v), 1e-9)
def swing(a, b):
    """The shortest turn from one way to another."""
    a, b = unit(a), unit(b); v = np.cross(a, b); c = a @ b
    if c < -0.999: return rot(180)
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]]); return np.eye(3) + K + K @ K / (1 + c)

# Where the hands are, left and then right, from the middle of the shoulders: across (to the right of the picture), up, and towards us. One row where they mirror each other.
HANDS = {
    'lap': [(0.09, -0.44, 0.33)], 'knees': [(0.17, -0.42, 0.40)], 'down': [(0.27, -0.55, 0.05)], 'hips': [(0.25, -0.36, 0.04)],
    'open': [(0.21, -0.10, 0.37)], 'shut': [(0.035, -0.06, 0.38)], 'half': [(0.36, 0.13, 0.26)], 'up': [(0.36, 0.56, 0.06)],
    'upleft': [(0.10, 0.60, 0.12), (-0.52, 0.40, 0.06)], 'upright': [(0.52, 0.40, 0.06), (-0.10, 0.60, 0.12)], 'over': [(0.04, 0.60, 0.14)],
    'fold': [(-0.15, -0.20, 0.24), (0.15, -0.17, 0.20)], 'eyes': [(0.075, 0.185, 0.20)], 'brow': [(0.07, -0.42, 0.36), (-0.09, 0.27, 0.17)],
    'drink': [(0.12, -0.42, 0.36), (-0.03, 0.10, 0.22)], 'point': [(0.09, -0.44, 0.33), (-0.42, 0.22, 0.36)], 'call': [(0.09, -0.44, 0.33), (-0.30, 0.52, 0.14)],
    'tell': [(0.26, -0.12, 0.36), (0.02, -0.40, 0.33)], 'flag': [(0.24, -0.50, 0.08), (-0.30, 0.34, 0.22)], 'fist': [(0.24, -0.50, 0.08), (-0.24, 0.60, 0.10)], 'scarf': [(0.37, 0.46, 0.12)], 'hold': [(0.13, -0.02, 0.23)],
    'lean': [(0.16, -0.36, 0.34)],
    'asleep': [(0.03, -0.34, 0.36), (-0.05, -0.31, 0.38)], 'drum': [(0.20, -0.02, 0.36), (-0.15, -0.30, 0.36)], 'beat': [(0.15, -0.30, 0.36), (-0.20, -0.02, 0.36)], 'horn': [(0.20, -0.42, 0.34), (-0.05, 0.15, 0.25)],
    'grief': [(0.11, 0.33, 0.05)], 'bored': [(0.10, 0.05, 0.23)], 'read': [(0.20, -0.16, 0.36)], 'gasp': [(0.09, 0.10, 0.24)],
    'down': [(0.26, -0.40, 0.20), (-0.27, -0.52, -0.08)], 'downon': [(0.27, -0.52, -0.08), (-0.26, -0.40, 0.20)], 'climb': [(0.25, -0.38, 0.22), (-0.27, -0.52, -0.05)], 'climbon': [(0.27, -0.52, -0.05), (-0.25, -0.38, 0.22)],
    'tray': [(0.24, -0.36, 0.30)], 'trayon': [(0.24, -0.36, 0.30)], 'despair': [(0.11, 0.34, 0.03)], 'woe': [(0.10, 0.33, 0.06)],
}
# How each leg goes for those who walk: thigh and shin, left and then right.
STEP = {'down': [(-34, 58), (2, 6)], 'downon': [(2, 6), (-34, 58)], 'climb': [(-52, 60), (4, 2)], 'climbon': [(4, 2), (-52, 60)], 'tray': [(-24, 40), (2, 6)], 'trayon': [(2, 6), (-24, 40)]}
def mat(name, rgb, rough=0.8):
    m = bpy.data.materials.new(name); m.use_nodes = True; p = m.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = (*rgb, 1); p.inputs['Roughness'].default_value = rough; return m
def cloth(name, rgb):
    """Something worn: with folds in it, or it looks painted on."""
    m = mat(name, rgb, 0.92); nt = m.node_tree; at = nt.nodes.new('ShaderNodeTexCoord'); n = nt.nodes.new('ShaderNodeTexNoise'); b = nt.nodes.new('ShaderNodeBump'); w = nt.nodes.new('ShaderNodeMapping')
    w.inputs['Scale'].default_value = (1.0, 1.0, 0.45); n.inputs['Scale'].default_value = 11; n.inputs['Detail'].default_value = 1.5; b.inputs['Strength'].default_value = 0.9; b.inputs['Distance'].default_value = 0.035
    nt.links.new(at.outputs['Object'], w.inputs[0]); nt.links.new(w.outputs[0], n.inputs['Vector']); nt.links.new(n.outputs[0], b.inputs['Height']); nt.links.new(b.outputs[0], nt.nodes['Principled BSDF'].inputs['Normal']); return m
def flat(name, v):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
    e = nt.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = (v, v, v, 1); o = nt.nodes.new('ShaderNodeOutputMaterial'); nt.links.new(e.outputs[0], o.inputs[0]); return m
YES, NO = flat('yes', 1), flat('no', 0)

BODIES = {}
def body(kind):
    if kind not in BODIES:
        V, faces, used, rig, start, end, W, BONES, ends, hip, waist, neck = load(f'caucasian-{kind}-young', 1.74 if kind == 'male' else 1.63)
        V = V.copy(); n = np.zeros_like(V)
        for f in faces:
            p = V[f[:3]]; c = np.cross(p[1] - p[0], p[2] - p[0]); n[f] += c
        n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
        near = [[] for _ in V]
        for f in faces:
            for a, b in zip(f, f[1:] + f[:1]): near[a].append(b); near[b].append(a)
        BODIES[kind] = V, faces, W, BONES, ends, hip, waist, neck, n, near, np.unique(np.concatenate(faces))
    return BODIES[kind]

SKINS = [(0.62, 0.38, 0.27), (0.55, 0.32, 0.22), (0.66, 0.43, 0.32), (0.36, 0.2, 0.13), (0.17, 0.09, 0.06), (0.48, 0.29, 0.19)]
HAIRS = [(0.03, 0.02, 0.015), (0.09, 0.05, 0.025), (0.015, 0.012, 0.012), (0.42, 0.27, 0.11), (0.34, 0.32, 0.31), (0.16, 0.07, 0.03)]
LEGS = [(0.03, 0.05, 0.11), (0.07, 0.11, 0.22), (0.03, 0.03, 0.035), (0.36, 0.28, 0.18), (0.24, 0.24, 0.24), (0.14, 0.19, 0.29), (0.5, 0.48, 0.44)]
# Who they are: man or woman, skin, hair, legs, whether those are short, how long the sleeves are (as shares of the upper arm; over 1, down to the wrist),
# what is on the head, what is before the eyes, and what is their own to do, sitting and standing.
WHO = [
    dict(kind='male', skin=0, hair=1, legs=5, short=True, sleeve=0.62, hat='cap', dyedhat=True, own=('camera', 'camera')),
    dict(kind='female', skin=2, hair=3, legs=1, short=False, sleeve=0.45, hat=None, shades=True, own=('brow', 'over')),
    dict(kind='male', skin=1, hair=0, legs=0, short=False, sleeve=9, hat=None, own=('drink', 'scarf'), scarf=True),
    dict(kind='male', skin=4, hair=2, legs=3, short=True, sleeve=0.55, hat=None, trim='sleeves', own=('point', 'flag')),
    dict(kind='female', skin=5, hair=0, legs=6, short=False, sleeve=0.3, hat='straw', own=('brow', 'over')),
    dict(kind='male', skin=2, hair=4, legs=4, short=False, sleeve=0.62, hat='cap', dyedhat=False, capped=(0.5, 0.03, 0.03), trim='band', own=('glasses', 'glasses')),
    dict(kind='female', skin=0, hair=5, legs=2, short=False, sleeve=9, hat=None, own=('drink', 'scarf'), scarf=True),
    dict(kind='male', skin=5, hair=2, legs=5, short=False, sleeve=0.62, hat=None, shades=True, own=('brow', 'fist')),
    dict(kind='female', skin=1, hair=1, legs=3, short=True, sleeve=0.5, hat='cap', dyedhat=True, trim='yoke', own=('camera', 'flag')),
    dict(kind='female', skin=2, hair=1, legs=0, short=False, sleeve=0.6, hat=None, own=('point', 'over'), child=True),
    dict(kind='male', skin=0, hair=3, legs=2, short=True, sleeve=0.95, hat='straw', shades=True, trim='band', own=('drink', 'hat')),
    dict(kind='male', skin=3, hair=2, legs=1, short=False, sleeve=0.55, hat='cap', dyedhat=False, capped=(0.02, 0.03, 0.1), own=('glasses', 'scarf'), scarf=True),
]

made = []
def add(name, verts, faces, m, dyed=False, soft=True):
    d = bpy.data.meshes.new(name); d.from_pydata([tuple(v) for v in B(np.asarray(verts, float))], [], faces); d.validate()
    o = bpy.data.objects.new(name, d); scene.collection.objects.link(o); d.materials.append(m)
    for q in d.polygons: q.use_smooth = soft
    made.append((o, dyed)); return o

def figure(who, k, up, does, size=1.0, sits=None, rides=False):
    """One person in one pose, facing us. Returns where the shoulders are and, for whoever carries somebody, where that one sits."""
    rng = random.Random(100 + k); j = lambda a: rng.uniform(-a, a)
    V, faces, W, BONES, ends, hip, waist, neck, n, near, all_ = body(who['kind'])
    # The whole of it that does not change from one pose to the next.
    turn, tilt, spread = j(6), rng.choice([4, 9, 14]) + j(3), {s: rng.uniform(3, 11) for s in 'LR'}
    look = {'left': -1, 'right': 1}.get(does, 0)
    chat = does == 'chat'; own = does == 'own' and who['own'][1 if up else 0]
    head = rot(-4 + (-16 if does in ('up', 'upleft', 'upright', 'half', 'call') else 0) + (4 if own in ('camera', 'glasses') else 0), look * 52 + (58 if chat else 0) + (turn if not look else 0), -look * 5)
    lean = {'upleft': 9, 'upright': -9, 'left': 10, 'right': -10}.get(does, -5 if chat else 0)
    back = {'rise': 34, 'fold': -4, 'left': 24, 'right': 24}.get(does, tilt)
    if up: back = {'left': 14, 'right': 14, 'half': 3, 'up': -4, 'climb': 12, 'climbon': 12}.get(does, 2)
    else: back = {'asleep': -9, 'bored': 31, 'drum': 9, 'beat': 9, 'grief': 14}.get(does, back)
    if does in ('asleep', 'bored', 'read'): head = rot({'asleep': 34, 'bored': -8, 'read': 16}[does], 0, 9 if does == 'asleep' else 0)
    if does in ('despair', 'woe', 'grief', 'gasp'): head = rot(4, turn)
    if does in STEP: turn = 180 if does.startswith('climb') else 0
    R = {'hips': rot(-4 if not up else 0, turn), 'chest': rot(back, look * 20 + (16 if chat else 0), lean), 'head': rot(-back * 0.7) @ head}
    if rides: R['hips'] = rot(0); R['chest'] = rot(4, look * 14, lean); R['head'] = rot(-4, look * 40)
    for s in 'LR':
        q = 1 if s == 'L' else -1
        thigh, shin = (-3, 4) if up else (-46, 62) if does == 'rise' else (-82, 80)
        wide = 2 if up else spread[s]
        if rides: thigh, shin, wide = -62, 66, 16
        if does in STEP: (thigh, shin), wide = STEP[does][0 if s == 'L' else 1], 3
        R[f'thigh.{s}'] = rot(thigh, 0, wide * q); R[f'shin.{s}'] = rot(shin); R[f'foot.{s}'] = rot()
    M = {}
    for b in [b for b in BONES if b.split('.')[0] not in ('upper', 'fore', 'hand')]:
        at = ends[b][0]; over = PARENT.get(b); r = R[b]; P, o = M[over] if over else (np.eye(3), np.zeros(3))
        M[b] = (P @ r, P @ (at - r @ at) + o)
    # The arms by where the hands are to be, with the elbows out and down.
    P, o = M['chest']; joint = {s: P @ ends[f'upper.{s}'][0] + o for s in 'LR'}; mid = (joint['L'] + joint['R']) / 2
    pose_ = {'ahead': 'down' if up else ('lap', 'knees', 'lean')[k % 3], 'left': 'hips' if up else 'knees', 'right': 'down' if up else 'lean', 'rise': 'knees', 'chat': 'tell',
             'own': {'camera': 'eyes', 'glasses': 'eyes', 'hat': 'fist'}.get(own, own)}.get(does, does)
    if who.get('child') and not rides: pose_ = 'hold' if up else 'lap'
    hands = {}
    row = HANDS[pose_]
    for s in 'LR':
        q = 1 if s == 'L' else -1
        t = np.array(row[0], float) * [q, 1, 1] if len(row) == 1 else np.array(row[0 if s == 'L' else 1], float)
        t = t + [j(0.02), j(0.02), j(0.02)]
        if turn == 180: t = t * [-1, 1, -1]
        if look and not up: t = t + [look * 0.05, 0, 0]
        T = mid + t * (0.94 if who['kind'] == 'female' else 1)
        S = joint[s]; e0, h0 = ends[f'upper.{s}'][1], ends[f'hand.{s}'][0]; a, b = np.linalg.norm(e0 - ends[f'upper.{s}'][0]), np.linalg.norm(h0 - ends[f'fore.{s}'][0])
        d = np.linalg.norm(T - S); d = min(max(d, 0.12), (a + b) * 0.99); way = unit(T - S)
        high = t[1] > 0.3
        if turn == 180: q = -q
        pole = unit([q * 1.0, 0.0 if high else -0.9, 0.5 if high else (-0.5 if t[1] < -0.3 else -0.1)]); pole = unit(pole - way * (pole @ way))
        c = (a * a + d * d - b * b) / (2 * a * d); E = S + way * a * c + pole * a * math.sqrt(max(0, 1 - c * c)); H = S + way * d
        Gu = swing(ends[f'upper.{s}'][1] - ends[f'upper.{s}'][0], E - S); Gf = swing(ends[f'fore.{s}'][1] - ends[f'fore.{s}'][0], H - E)
        M[f'upper.{s}'] = (Gu, S - Gu @ ends[f'upper.{s}'][0]); M[f'fore.{s}'] = (Gf, E - Gf @ ends[f'fore.{s}'][0]); M[f'hand.{s}'] = (Gf, E - Gf @ ends[f'fore.{s}'][0])
        hands[s] = H + unit(H - E) * 0.07
    pose = lambda p, w: sum(w[:, i:i + 1] * (p @ M[b][0].T + M[b][1]) for i, b in enumerate(BONES))
    low = pose(V, W)[all_]; drop = np.array([0, low[:, 1].min(), 0])
    if sits is not None: drop = (M['hips'][0] @ hip + M['hips'][1]) * [0, 1, 1] - np.asarray(sits) / size
    put = lambda p: (p - drop) * size
    one = lambda b, m: np.tile(np.eye(len(BONES))[BONES.index(b)], (m, 1))
    onhead = lambda p: put(pose(np.asarray(p, float), one('head', len(p))))
    along = lambda b, p: ((p - ends[b][0]) @ (ends[b][1] - ends[b][0])) / np.sum((ends[b][1] - ends[b][0]) ** 2)
    w = lambda b: W[:, BONES.index(b)]
    limb = lambda a, b: np.max([np.where(w(f'{a}.{s}') + w(f'{b}.{s}') > 0.5, along(f'{a}.{s}', V), -9) for s in 'LR'], 0)
    upper, fore, thigh, shin = limb('upper', 'fore'), limb('fore', 'hand'), limb('thigh', 'shin'), limb('shin', 'foot')
    top = V[all_, 1].max(); headed = w('head') > 0.6
    skull = V[headed & (V[:, 1] > neck[1] + 0.09)]; cz = (skull[:, 2].min() + skull[:, 2].max()) / 2
    def mesh(name, on, grow, m, dyed=False, relax=0):
        fs = [f for f in faces if all(on[i] for i in f)]
        if not fs: return
        p = V + n * (grow if np.ndim(grow) == 0 else grow[:, None]); ids = np.unique(np.concatenate(fs))
        for _ in range(relax):
            q = p.copy()
            for i in ids: q[i] = 0.5 * p[i] + 0.5 * p[near[i]].mean(0)
            p = q
        p = put(pose(p, W)); at = {int(i): a for a, i in enumerate(ids)}
        s = add(name, p[ids], [[at[i] for i in f] for f in fs], m, dyed).modifiers.new('s', 'SUBSURF'); s.levels = s.render_levels = 1
    def turned(rings, m, dyed=False, about=(0, 0), sides=20):
        """Something round on the head: (radius, height) from the top down."""
        p = [[about[0] + math.sin(a) * r, y, about[1] + math.cos(a) * r * 1.16] for r, y in rings for a in np.linspace(0, 2 * math.pi, sides, False)]
        add('round', onhead(p), [[i * sides + a, i * sides + (a + 1) % sides, (i + 1) * sides + (a + 1) % sides, (i + 1) * sides + a] for i in range(len(rings) - 1) for a in range(sides)], m, dyed)
    def box(c, half, turn_, m, dyed=False):
        p = [[x * half[0], y * half[1], z * half[2]] for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)]
        add('box', put(np.asarray(p) @ turn_.T + c), [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]], m, dyed, False)
    skin = SKINS[who['skin']]; hair = HAIRS[who['hair']]
    mesh('skin', np.ones(len(V), bool), 0.0, mat('skin', skin, 0.55))
    sleeve = who['sleeve']
    # Straight round at the hem when they stand, over the belt.
    trunk = (w('hips') + w('chest') + (w('thigh.L') + w('thigh.R') if up else 0) > 0.5) & (V[:, 1] > hip[1] + (0.02 if up else 0.075)) & (V[:, 1] < neck[1] - 0.012)
    sleeves = (upper > -5) & (upper < sleeve) if sleeve < 5 else (upper > -5) | ((fore > -5) & (fore < 0.9))
    shirt = trunk | sleeves | (w('chest') + w('upper.L') + w('upper.R') > 0.6) & (V[:, 1] < neck[1] - 0.012) & ((upper < sleeve) | (sleeve > 5))
    loose = 0.024 + 0.014 * np.clip((waist[1] + 0.12 - V[:, 1]) / 0.2, 0, 1)
    mesh('shirt', shirt, loose, cloth('shirt', who.get('shirt', (0.5, 0.5, 0.5))), 'shirt' not in who, 2)
    white = cloth('trim', (0.62, 0.61, 0.58))
    if who.get('trim') == 'band': mesh('band', shirt & (upper < 0.05) & (V[:, 1] < neck[1] - 0.15) & (V[:, 1] > neck[1] - 0.26), loose + 0.003, white, relax=2)
    if who.get('trim') == 'sleeves': mesh('arms', shirt & (upper > 0.12), loose + 0.003, white, relax=2)
    if who.get('trim') == 'yoke': mesh('yoke', shirt & (V[:, 1] > neck[1] - 0.13), loose + 0.003, white, relax=2)
    mesh('legs', ((w('hips') > 0.4) & (V[:, 1] < waist[1] - 0.02)) | ((thigh > -5) & (thigh < 1.2) & ((shin < -5) | (shin < 0.12)) if who['short'] else ((thigh > -5) | (shin > -5)) & (shin < 0.93)), 0.016, cloth('legs', LEGS[who['legs']]), relax=1)
    mesh('shoes', shin > 0.95, 0.012, mat('shoes', [(0.5, 0.5, 0.5), (0.03, 0.03, 0.03), (0.3, 0.05, 0.04), (0.1, 0.12, 0.2)][k % 4], 0.6), relax=1)
    long = who['kind'] == 'female' and not rides; hat = None if own == 'hat' else who['hat']
    # The hair leaves the ears and the forehead free, and goes down behind.
    ear = (V[:, 1] < top - 0.085) & (V[:, 2] > cz - 0.035)
    mesh('hair', headed & ~ear & (V[:, 1] > top - np.where(V[:, 2] > cz + 0.03, 0.062, 0.18)), 0.007 if hat else 0.017, mat('hair', hair, 0.6), relax=1)
    if long:
        p, f = [], []
        for a in range(9):
            for b in range(16):
                u, v = math.pi * a / 8, 2 * math.pi * b / 16; p.append([math.sin(u) * math.sin(v) * 0.088, top - 0.125 + math.cos(u) * 0.125 - 0.05 * (a > 4), cz - 0.045 + math.sin(u) * math.cos(v) * 0.075])
        f = [[a * 16 + b, a * 16 + (b + 1) % 16, (a + 1) * 16 + (b + 1) % 16, (a + 1) * 16 + b] for a in range(8) for b in range(16)]
        add('locks', onhead(p), f, mat('locks', hair, 0.6))
    front = V[headed & (np.abs(V[:, 1] - top + 0.09) < 0.02)][:, 2].max()
    if hat == 'cap':
        dyed = who.get('dyedhat'); m = mat('cap', (0.5, 0.5, 0.5) if dyed else who['capped'], 0.8)
        mesh('cap', headed & (V[:, 1] > top - 0.08), 0.02, m, dyed, 1)
        r = 0.075; peak = [[math.sin(a) * r * 1.05, top - 0.07 - 0.012 * (f > 0), front - 0.01 + f * math.cos(a) * r] for f in (0, 1) for a in np.linspace(-1.35, 1.35, 9)]
        add('peak', onhead(peak), [[i, i + 1, i + 10, i + 9] for i in range(8)], m, dyed)
    straw = mat('straw', (0.62, 0.47, 0.26), 0.9)
    STRAW = [(0.001, 0.035), (0.05, 0.033), (0.075, 0.015), (0.085, -0.055), (0.12, -0.062), (0.165, -0.075)]
    if hat == 'straw': turned([(r, top + y) for r, y in STRAW], straw, about=(0, cz))
    if who.get('shades'):
        eye = top - 0.115; f = V[headed & (np.abs(V[:, 1] - eye) < 0.015)][:, 2].max(); g = []
        for x in (-0.034, 0.034): g += [[x - 0.028, eye - 0.018, f + 0.004], [x + 0.028, eye - 0.018, f + 0.004], [x + 0.03, eye + 0.018, f + 0.004], [x - 0.03, eye + 0.018, f + 0.004]]
        g = np.array(g); g[:, 2] -= np.abs(g[:, 0]) * 0.35; add('shades', onhead(g), [[0, 1, 2, 3], [4, 5, 6, 7]], mat('shades', (0.01, 0.01, 0.012), 0.2), soft=False)
    L, H = hands['L'], hands['R']; dark = lambda: mat('dark', (0.02, 0.02, 0.022), 0.4)
    if own == 'camera': box((L + H) / 2 + [0, 0.01, 0.0], (0.07, 0.045, 0.03), np.eye(3), dark()); box((L + H) / 2 + [0, 0.01, 0.06], (0.032, 0.032, 0.04), np.eye(3), mat('lens', (0.06, 0.06, 0.07), 0.2))
    if own == 'glasses':
        for x in (-0.036, 0.036): box((L + H) / 2 + [x, 0.02, 0.0], (0.028, 0.028, 0.07), np.eye(3), dark())
    if does in ('drum', 'beat'):
        # A side drum on the knees, and a stick in either hand.
        c = (P @ np.array([0, 0, 0]) + mid) * [0, 1, 0] + [0, -0.44, 0.34]; tip = rot(24)
        ring = [c + tip @ np.array([math.sin(a) * r, y, math.cos(a) * r]) for r, y in ((0.2, -0.17), (0.2, -0.11), (0.2, 0.07), (0.2, 0.12)) for a in np.linspace(0, 2 * math.pi, 20, False)]
        for i, m in enumerate((mat('hoop', (0.6, 0.58, 0.5)), mat('shell', (0.42, 0.03, 0.03), 0.4), mat('hoop', (0.6, 0.58, 0.5)))):
            add('drum', put(np.array(ring)), [[i * 20 + a, i * 20 + (a + 1) % 20, (i + 1) * 20 + (a + 1) % 20, (i + 1) * 20 + a] for a in range(20)], m)
        add('skin', put(np.array(ring[60:])), [list(range(20))], mat('head', (0.72, 0.7, 0.64), 0.6), soft=False)
        for e in (L, H): box(e * [0.62, 1, 1] + [0, -0.03, 0.09], (abs(e[0]) * 0.55, 0.009, 0.009), rot(0, 0, 14 if e[0] < 0 else -14), mat('stick', (0.45, 0.3, 0.16)))
    if does == 'horn':
        box(H + [0, -0.03, 0.02], (0.028, 0.06, 0.028), np.eye(3), mat('can', (0.55, 0.05, 0.04), 0.4))
        for r, z in ((0.018, 0.06), (0.03, 0.10), (0.05, 0.14)): box(H + [0, 0.05, z], (r, r, 0.022), np.eye(3), mat('bell', (0.62, 0.6, 0.55), 0.4))
    if does == 'read':
        for s in (-1, 1): box((L + H) / 2 + [s * 0.115, 0.06, 0.0], (0.115, 0.15, 0.003), rot(-16, s * 16), mat('sheet', (0.6, 0.59, 0.54), 0.95))
    if does in ('tray', 'trayon'):
        c = (L + H) / 2 + [0, 0.02, 0.02]; box(c, (0.27, 0.022, 0.15), np.eye(3), mat('tray', (0.6, 0.42, 0.04), 0.6))
        for i in range(8): box(c + [-0.2 + 0.133 * (i % 4), 0.07, -0.05 + 0.1 * (i // 4)], (0.034, 0.05, 0.034), np.eye(3), mat('cup', ((0.7, 0.68, 0.64), (0.55, 0.06, 0.04), (0.65, 0.4, 0.04))[i * 5 % 3], 0.5))
        for s in (-1, 1): box(mid + [s * 0.12, -0.16, 0.16], (0.008, 0.19, 0.005), rot(-32), dark())
    if own == 'drink': box(H + [0.0, 0.03, 0.03], (0.034, 0.055, 0.034), rot(-18), mat('cup', (0.7, 0.68, 0.64), 0.5))
    if own == 'hat': turned([(r, y) for r, y in STRAW], straw); o_, _ = made[-1]; o_.data.transform(__import__('mathutils').Matrix.Translation(B(put(H) + [0, 0.05, 0.02] - onhead([[0, 0, 0]])[0]).tolist()))
    if own == 'flag':
        # A little one on a stick, blown to one side.
        box(H + [0, 0.12, 0], (0.011, 0.24, 0.011), np.eye(3), dark())
        p = [[H[0] + 0.05 * i + 0.01, H[1] + 0.10 + 0.24 * v + 0.012 * math.sin(i * 1.3), H[2] + 0.03 * math.sin(i * 1.1)] for v in (0, 1) for i in range(8)]
        add('flag', put(np.array(p)), [[i, i + 1, i + 9, i + 8] for i in range(7)], mat('flag', (0.5, 0.5, 0.5), 0.9), True)
    if who.get('scarf') and not rides:
        wool = mat('wool', (0.5, 0.5, 0.5), 1.0); white = mat('white', (0.55, 0.54, 0.52), 1.0)
        if own == 'scarf':
            # Stretched between the hands, with bars of white in it and the ends hanging.
            for i in range(11):
                a, b = [L + (H - L) * f + [0, -0.035 * math.sin(math.pi * f), 0.03] for f in (i / 11, (i + 1) / 11)]
                add('scarf', put(np.array([a - [0, 0.085, 0], b - [0, 0.085, 0], b + [0, 0.085, 0], a + [0, 0.085, 0]])), [[0, 1, 2, 3]], white if i % 4 == 1 else wool, i % 4 != 1)
            for e in (L, H): add('end', put(np.array([e + [x, y, 0.04] for y in (-0.36, 0.05) for x in (-0.07, 0.07)])), [[0, 1, 3, 2]], wool, True)
        else:
            c = P @ np.array([0, neck[1] - 0.005, neck[2]]) + o; Q = P
            ring = [c + Q @ np.array([math.sin(a) * 0.088, 0.03 * v - 0.02 * math.cos(a), math.cos(a) * 0.092 + 0.012]) for v in (-1, 1) for a in np.linspace(0, 2 * math.pi, 16, False)]
            add('wrap', put(np.array(ring)), [[i, (i + 1) % 16, 16 + (i + 1) % 16, 16 + i] for i in range(16)], wool, True)
            for x in (-0.07, 0.06): add('end', put(np.array([c + Q @ np.array([x + u, y, 0.105 + 0.10 * (y < -0.1)]) for y in (-0.33, -0.02) for u in (-0.035, 0.035)])), [[0, 1, 3, 2]], white if x < 0 else wool, x > 0)
    return put(mid), put(M['hips'][0] @ hip + M['hips'][1])

CHILD = dict(shirt=(0.5, 0.52, 0.55), kind='female', skin=2, hair=3, legs=1, short=True, sleeve=0.6, hat='cap', dyedhat=False, capped=(0.6, 0.42, 0.03), own=('up', 'over'))
# Whose picture each of them is.
_man, _woman = WHO[7], WHO[4]
EXTRA = {
    'asleep': {**WHO[10], 'own': ('', '')}, 'drum': {**WHO[3], 'trim': None}, 'beat': {**WHO[3], 'trim': None}, 'horn': WHO[0], 'grief': {**_man, 'shades': False}, 'bored': WHO[5], 'read': {**WHO[5], 'hair': 4, 'hat': None}, 'gasp': {**WHO[1], 'shades': False},
    'down': WHO[0], 'downon': WHO[0], 'climb': WHO[7], 'climbon': WHO[7], 'despair': {**_man, 'shades': False}, 'woe': {**WHO[1], 'shades': False},
    **{t: dict(kind='male', skin=5, hair=2, legs=2, short=False, sleeve=0.62, hat='cap', capped=(0.55, 0.54, 0.5), shirt=(0.6, 0.59, 0.55), own=('', '')) for t in ('tray', 'trayon')}
}
def person(k, up, does):
    made.clear(); who = EXTRA[does] if k == PEOPLE else WHO[k]; shoulders, hips = figure(who, k, up, does)
    if who.get('child'):
        # Somebody small on the lap, or on the shoulders once everybody is up.
        at = shoulders + [0, 0.10, -0.035] if up else hips + [0.05, 0.13, 0.20] if does != 'rise' else hips + [0.05, 0.1, 0.24]
        figure(CHILD, 77, up, {'rise': 'half', 'chat': 'ahead', 'call': 'up', 'fold': 'left', 'ahead': 'half' if up else 'ahead'}.get(does, does), 0.56, at, True)
    return list(made)

scene.render.engine = 'CYCLES'; scene.cycles.device = 'CPU'; scene.cycles.use_denoising = False; scene.render.film_transparent = True
scene.view_settings.view_transform = 'Standard'
scene.render.resolution_x = TW * 2; scene.render.resolution_y = TALL * 2
scene.render.pixel_aspect_x = (WIDE / TW) / (HIGH / TALL); scene.render.pixel_aspect_y = 1
if scene.render.pixel_aspect_x < 1: scene.render.pixel_aspect_x, scene.render.pixel_aspect_y = 1, 1 / scene.render.pixel_aspect_x
scene.world = bpy.data.worlds.new('w'); scene.world.use_nodes = True; bg = scene.world.node_tree.nodes['Background']; bg.inputs[0].default_value = (0.92, 0.96, 1, 1); bg.inputs[1].default_value = 0.42
bpy.ops.object.light_add(type='SUN', rotation=(math.radians(34), math.radians(-34), 0)); sun = bpy.context.object; sun.data.energy = 2.2; sun.data.angle = 0.2
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); scene.collection.objects.link(cam); scene.camera = cam
cam.data.type = 'ORTHO'; cam.data.ortho_scale = HIGH; cam.data.sensor_fit = 'VERTICAL'; cam.location = (0, -6, HIGH / 2 - 0.35); cam.rotation_euler = (math.radians(90 + 3.3), 0, 0)
shot = os.path.join(tempfile.mkdtemp(), 'p.png')
def picture():
    scene.render.filepath = shot; bpy.ops.render.render(write_still=True); a = np.asarray(Image.open(shot).convert('RGBA'), np.float32) / 255
    a[..., :3] *= a[..., 3:]                       # so that edges do not go dark in the shrinking
    a = np.stack([np.asarray(Image.fromarray(a[..., c]).resize((TW, TALL), Image.LANCZOS)) for c in range(4)], -1)
    a = np.clip(a, 0, 1); a[..., :3] /= np.maximum(a[..., 3:], 0.02); return np.clip(a, 0, 1)
KEPT = os.path.join(tempfile.gettempdir(), 'crowd-sheet.npy')
# With some of them named, the rest are taken from the last time.
sheet = np.load(KEPT) if len(sys.argv) > 2 and os.path.exists(KEPT) else np.zeros(((LOW + TALL) * 4, TW * ACROSS, 4), np.uint8)
only = [int(v) for v in sys.argv[2].split(',')] if len(sys.argv) > 2 else range(PEOPLE + 1)
for k in only:
    for up in (0, 1):
        for e, does in enumerate(EXTRAS[up] if k == PEOPLE else UP if up else SEATED):
            for o in [o for o in scene.objects if o.type == 'MESH']: bpy.data.objects.remove(o)
            for d in list(bpy.data.meshes): bpy.data.meshes.remove(d)
            some = person(k, up, does); tall = TALL if up else LOW
            scene.cycles.samples = 24; col = picture()
            for o, dyed in some: o.data.materials[0] = YES if dyed else NO
            scene.cycles.samples = 4; dye = picture()
            dye = np.clip(dye[..., 0] * np.minimum(1, dye[..., 3] * 4), 0, 1)[..., None]
            rgb = col[..., :3].copy(); rgb[..., 1] = np.minimum(rgb[..., 1], np.maximum(rgb[..., 0], rgb[..., 2]))
            col[..., :3] = rgb * (1 - dye) + np.stack([0 * rgb[..., 0], col[..., 1], 0 * rgb[..., 0]], -1) * dye
            # Under the edge the colour goes on, or the smaller copies of the sheet would have dark rims.
            solid = col[..., 3] > 0.5; mean = col[solid][:, :3].mean(0) if solid.any() else np.zeros(3)
            for y in range(TALL):
                xs = np.nonzero(solid[y])[0]
                col[y, ~solid[y], :3] = col[y, xs[np.abs(np.arange(TW)[~solid[y]][:, None] - xs[None]).argmin(1)], :3] if len(xs) else mean
            i = k * 10 + e; c = i % ACROSS; y = i // ACROSS * (LOW + TALL) + (LOW if up else 0)
            sheet[y:y + tall, c * TW:(c + 1) * TW] = np.round(col[TALL - tall:] * 255)
    print('PERSON', k, flush=True)
np.save(KEPT, sheet)
Image.fromarray(sheet).save(os.path.join(OUT, 'crowd.webp'), quality=80, alpha_quality=60, method=6, exact=True)
if len(sys.argv) > 1:
    im = Image.new('RGBA', (sheet.shape[1], sheet.shape[0]), (70, 75, 85, 255)); im.alpha_composite(Image.fromarray(sheet)); im.convert('RGB').save(sys.argv[1])
