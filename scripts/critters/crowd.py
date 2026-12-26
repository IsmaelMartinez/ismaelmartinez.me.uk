"""Renders the critters: one furry figure, posed frame by frame, for every job in the game.

Not in CI. Needs `pip install bpy numpy`:

    python3 scripts/critters/crowd.py <out dir> [pose ...]

Each frame is a PNG with the feet at the middle of its foot line; `pack.py`
trims them into one sheet. The walk is planted: a boot on the ground moves back
exactly one unit for every unit the critter covers, over a stride of eleven, so
the game can pick the frame from the critter's own position.
"""
import math
import os
import sys
import numpy as np
import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from stage import *

OUT = sys.argv[1]
ONLY = set(sys.argv[2:])
SCALE = float(os.environ.get('SCALE', 8))  # pixels to a unit; pack.py halves it
WIDE, TALL, FOOT = 34, 42, 9  # units covered by a frame, and how many of them are under the feet
TAU = 2 * math.pi

s = reset(samples=int(os.environ.get('SAMPLES', 40)))
world(srgb('#cfe6ff'), srgb('#c9a98c'), 1.0)
sun('key', (0.3, 0.95, -0.8), 4.6, 0.25, (1.0, 0.95, 0.86))
sun('rim', (-0.5, -1.0, -0.55), 3.2, 0.2, (0.92, 0.95, 1.0))
sun('rim2', (0.9, -0.8, -0.2), 1.6, 0.3, (1.0, 0.85, 0.95))
camera(WIDE, int(WIDE * SCALE), int(TALL * SCALE), foot=-FOOT, tilt=math.radians(7))

PLUM, PLUM_DARK = srgb('#ff6fe0'), srgb('#c23ab8')
M = dict(
    skin=material('skin', '#dc48c4', 0.8),
    fur=material('fur', '#ffffff', 0.55, vertex='col', through=0.25, sheen=0.3),
    face=material('face', '#fff1d6', 0.8, glow=0.12),
    eye=material('eye', '#12060f', 0.08, coat=1.0),
    shine=material('shine', '#ffffff', 0.3, glow=2.5),
    white=material('white', '#fffaf2', 0.45),
    lid=material('lid', '#f3c79a', 0.7),
    mouth=material('mouth', '#6d1733', 0.6),
    tongue=material('tongue', '#ff7d8e', 0.5),
    cheek=material('cheek', '#ff9a8f', 0.8),
    boot=material('boot', '#ff8a12', 0.35, coat=0.5),
    sole=material('sole', '#5a2415', 0.7),
    gold=material('gold', '#ffc81e', 0.3, glow=0.45, coat=0.6),
    wood=material('wood', '#b9702f', 0.55),
    plank=material('plank', '#f0b865', 0.55),
    steel=material('steel', '#c9d6e4', 0.25, metal=0.85),
    dark=material('dark', '#2a2433', 0.4, coat=0.4),
    hat=material('hat', '#ffc400', 0.28, coat=0.8),
    hat2=material('hat2', '#1ea0e6', 0.28, coat=0.8),
    red=material('red', '#e52534', 0.5),
    vest=material('vest', '#ff6a10', 0.5),
    tape=material('tape', '#f4ffb0', 0.3, glow=0.3),
    cloth=material('cloth', '#1597dd', 0.6, through=0.3),
    cloth2=material('cloth2', '#fff7e4', 0.6, through=0.3),
    glow=material('glow', '#fff0a8', 0.4, glow=5),
    spark=material('spark', '#ffb347', 0.4, glow=9),
    ghost=material('ghost', '#ffffff', 0.6, through=0.3, glow=0.25),
)

root = bpy.data.objects.new('root', None)   # stands on the ground, turned by the pose
body = bpy.data.objects.new('body', None)   # squashes, leans and hops
for o in (root, body):
    s.collection.objects.link(o)
body.parent = root
R = (3.55, 3.3, 3.55)
MID = 5.75


def pear(P):
    k = 1 + 0.13 * np.clip(-P[:, 2:3], -0.4, 1)
    return P * np.hstack([k, k, np.ones_like(k)])


def furry():
    """The plum coat round a smooth cream face, and a cap of fur that a helmet can take off."""
    ball('core', np.array(R) * 0.97, (0, 0, MID), M['skin'], body, pear)

    def mask(P):
        # The front of the body, pushed out a little and rounded at the rim.
        P = P.copy()
        P[:, 1] = -np.abs(P[:, 1])
        return P
    f = ball('face', (3.05, 0.95, 2.62), (0, -2.52, MID + 0.02), M['face'], body, mask, seg=64)
    f.rotation_euler = (-0.04, 0, 0)
    P, N = scatter_ball(17000, R, shape=pear)
    q = np.hypot(P[:, 0] / 2.95, (P[:, 2] - 0.02) / 2.52)
    q = np.where(P[:, 1] < 0, q, 9)
    keep = q > 1.0
    P, N, q = P[keep], N[keep], q[keep]
    up = np.clip((P[:, 2] / R[2] + 1) / 2, 0, 1)[:, None]
    colour = np.array(PLUM_DARK) * (1 - up) + np.array(PLUM) * up
    long = 0.85 + 0.3 * up[:, 0]
    long = np.where(q < 1.25, 0.62, long)
    cap = P[:, 2] > 1.25
    objs = []
    for name, w in (('coat', ~cap), ('cap', cap)):
        objs.append(fur(name, P[w] + [0, 0, MID], N[w], long[w], 0.085, colour[w], M['fur'], body, comb=(0, 0, -0.42), curl=0.27))
    # A tuft on the crown.
    g = np.random.default_rng(9)
    T = np.stack([g.normal(0, 0.45, 260), g.normal(0, 0.45, 260), np.full(260, R[2] - 0.15)], 1)
    objs.append(fur('tuft', T + [0, 0, MID], np.stack([T[:, 0] * 0.8, T[:, 1] * 0.8, np.ones(260)], 1), 1.7, 0.1,
                    np.tile(np.array(PLUM) * 1.2, (260, 1)), M['fur'], body, comb=(0.12, 0, 0.1), seed=4))
    return objs[1:]


crown = furry()
eyes, lids, shines = [], [], []
for sgn in (-1, 1):
    e = ball('eye', (0.95, 0.5, 1.32), (sgn * 1.25, -3.22, MID + 0.3), M['eye'], body)
    e.rotation_euler = (0.06, 0, sgn * 0.3)
    eyes.append(e)
    shines.append(ball('shine', 0.27, (sgn * 1.24 - 0.24, -3.74, MID + 0.84), M['shine'], body, seg=16))
    shines.append(ball('shine2', 0.13, (sgn * 1.24 + 0.24, -3.76, MID - 0.16), M['shine'], body, seg=12))
    l = tube('lid', [(sgn * 1.2 - 0.85, -3.40, MID + 0.15), (sgn * 1.2, -3.50, MID + 0.5), (sgn * 1.2 + 0.85, -3.40, MID + 0.15)], 0.17, M['eye'], body)
    lids.append(l)
    c = ball('cheek', (0.62, 0.2, 0.42), (sgn * 2.2, -3.0, MID - 1.05), M['cheek'], body)
    c.rotation_euler = (0, 0, sgn * 0.65)
smile = tube('smile', [(-0.7, -3.46, MID - 1.05), (0, -3.52, MID - 1.5), (0.7, -3.46, MID - 1.05)], 0.15, M['mouth'], body)
grin = ball('grin', (0.78, 0.35, 0.62), (0, -3.40, MID - 1.3), M['mouth'], body)
tongue = ball('tongue', (0.46, 0.2, 0.28), (0, -3.64, MID - 1.58), M['tongue'], body)
oh = ball('oh', (0.48, 0.3, 0.62), (0, -3.40, MID - 1.35), M['mouth'], body)
grit = tube('grit', [(-0.7, -3.40, MID - 1.12), (0, -3.52, MID - 1.06), (0.7, -3.40, MID - 1.12)], 0.16, M['mouth'], body)

stalks = [tube('stalk', [(0, 0, 0), (0, 0, 1), (0, 0, 2)], 0.2, M['skin'], body) for _ in (0, 1)]
bobs = [ball('bob', 0.78, (0, 0, 0), M['gold'], body, seg=24) for _ in (0, 1)]
boots = []
for sgn in (-1, 1):
    b = bpy.data.objects.new('boot', None)
    s.collection.objects.link(b)
    b.parent = root

    def shoe(P):
        P = P.copy()
        P[:, 2] = np.maximum(P[:, 2], -0.62)
        P[:, 2] *= np.where(P[:, 1] < 0, 0.8, 1.15)
        return P
    ball('shoe', (1.12, 1.75, 1.15), (0, -0.4, 0.86), M['boot'], b, shoe)
    ball('sole', (1.2, 1.85, 0.32), (0, -0.42, 0.2), M['sole'], b)
    lathe('cuff', [(0.0, 1.35), (0.86, 1.35), (0.98, 1.6), (0.86, 1.86), (0, 1.86)], M['white'], b, (0, 0.35, 0), 24)
    boots.append(b)
legs = [tube('leg', [(0, 0, 0), (0, 0, 1), (0, 0, 2)], 0.72, M['skin'], root) for _ in (0, 1)]
arms = [tube('arm', [(0, 0, 0), (0, 0, 1), (0, 0, 2)], 0.62, M['skin'], root) for _ in (0, 1)]
hands = [ball('hand', 0.98, (0, 0, 0), M['white'], root, seg=24) for _ in (0, 1)]

# --- Props, each built round its own grip and hidden until a pose asks for it ---
props = {}


def prop(name, build, parent=root):
    e = bpy.data.objects.new(name, None)
    s.collection.objects.link(e)
    e.parent = parent
    build(e)
    props[name] = e


def spade(e):
    lathe('shaft', [(0, -3.4), (0.32, -3.4), (0.32, 1.0), (0, 1.0)], M['wood'], e, seg=16)
    tube('grip', [(-1.1, 0, 1.1), (0, 0, 1.35), (1.1, 0, 1.1)], 0.36, M['red'], e)
    V = [(-1.45, 0, 0), (1.45, 0, 0), (1.5, 0, -2.2), (0.85, 0, -3.5), (0, 0, -4.1), (-0.85, 0, -3.5), (-1.5, 0, -2.2)]
    o = mesh('blade', [(x, 0.22 * abs(x) - 0.2, z - 2.6) for x, _, z in V], [(0, 6, 5), (0, 5, 4), (0, 4, 3), (0, 3, 2), (0, 2, 1)], [M['steel']], parent=e)
    o.modifiers.new('t', 'SOLIDIFY').thickness = 0.32


def mallet(e):
    lathe('shaft', [(0, -1.6), (0.32, -1.6), (0.28, 6.2), (0, 6.2)], M['wood'], e, seg=16)
    h = lathe('head', [(0, -2.5), (1.5, -2.5), (1.75, -2.2), (1.75, -1.6), (1.5, -1.4), (1.5, 1.4), (1.75, 1.6), (1.75, 2.2), (1.5, 2.5), (0, 2.5)], M['steel'], e, (0, 0, 6.4), 28)
    h.rotation_euler = (0, math.pi / 2, 0)
    lathe('band', [(1.54, -0.7), (1.62, -0.7), (1.62, 0.7), (1.54, 0.7)], M['red'], e, (0, 0, 6.4), 28, (0, math.pi / 2, 0))


def board(e):
    box('board', (6.4, 1.6, 0.95), (0, 0, 0), M['plank'], e, 0.14)
    for x in (-2.4, 2.4):
        ball('nail', 0.2, (x, -0.8, 0.1), M['steel'], e, seg=10)


def hardhat(m):
    def build(e):
        lathe('dome', [(0, 2.95), (1.0, 2.85), (2.1, 2.35), (2.95, 1.45), (3.3, 0.4), (3.4, 0), (4.1, -0.12), (4.15, -0.32), (3.3, -0.3)], M[m], e, seg=48)
        for x in (-1.05, 0, 1.05):
            tube('rib', [(x, -2.9, 1.5), (x * 1.05, 0, 3.12 - abs(x) * 0.28), (x, 2.9, 1.5)], 0.22, M[m], e)
        lathe('lamp', [(0, 0.55), (0.75, 0.5), (0.8, 0), (0, 0)], M['steel'], e, (0, -3.15, 1.0), 20, (math.pi / 2 - 0.2, 0, 0))
        ball('bulb', (0.55, 0.3, 0.55), (0, -3.62, 1.1), M['glow'], e, seg=16)
    return build


def band(e):
    lathe('band', [(3.42, 0), (3.62, 0.08), (3.55, 0.95), (3.3, 1.0)], M['red'], e, seg=48)


def tails(e):
    for k, z in enumerate((0.25, -0.3)):
        V = [(0, 0, z + 0.35), (0, 0, z - 0.35), (-1.6, 0.4 * k, z - 0.15), (-1.6, 0.4 * k, z + 0.5), (-3.3, 0.9 * k, z - 0.5), (-3.3, 0.9 * k, z + 0.4)]
        mesh('tail', V, [(0, 1, 2, 3), (3, 2, 4, 5)], [M['red']], parent=e).modifiers.new('t', 'SOLIDIFY').thickness = 0.18


def umbrella(e):
    """Eight gores between ribs, a scalloped hem, a crook to hold."""
    lathe('pole', [(0, 0), (0.2, 0), (0.2, 11.0), (0, 11.0)], M['white'], e, seg=12)
    tube('crook', [(0, 0, 0.2), (0, 0, -0.9), (0.6, 0, -1.4), (1.15, 0, -0.8)], 0.3, M['wood'], e)
    n, rows = 8, 10
    for g_ in range(n):
        V, F = [], []
        for i in range(rows + 1):
            t = i / rows
            for j in range(7):
                a = (g_ + j / 6) * TAU / n
                sag = 1 - 0.09 * math.sin(math.pi * j / 6) * t
                r = 7.6 * math.sin(t * 1.36) / math.sin(1.36) * sag
                z = 10.7 - 4.0 * (1 - math.cos(t * 1.36)) / (1 - math.cos(1.36)) + 0.65 * math.sin(math.pi * j / 6) * t ** 3
                V.append((r * math.cos(a), r * math.sin(a), z))
        for i in range(rows):
            for j in range(6):
                k = i * 7 + j
                F.append((k, k + 1, k + 8, k + 7))
        o = mesh('gore', V, F, [M['cloth' if g_ % 2 else 'cloth2']], smooth=True, parent=e)
        o.modifiers.new('t', 'SOLIDIFY').thickness = 0.12
    lathe('ferrule', [(0, 12.0), (0.18, 12.0), (0.42, 10.8), (0, 10.6)], M['gold'], e, seg=12)


def furled(e):
    prof = [(0, 0), (0.3, 0.1), (0.95, 2.5), (1.2, 6.5), (0.75, 8.2), (0.25, 9.1), (0, 9.8)]
    seg, V, F, W = 32, [], [], []
    for i, (r, z) in enumerate(prof):
        for j in range(seg):
            a = j / seg * TAU
            rr = r * (1 + 0.16 * math.sin(a * 8 + z * 0.4))
            V.append((rr * math.cos(a), rr * math.sin(a), z))
    for i in range(len(prof) - 1):
        for j in range(seg):
            F.append((i * seg + j, i * seg + (j + 1) % seg, (i + 1) * seg + (j + 1) % seg, (i + 1) * seg + j))
            W.append(int((j / seg * 8) % 2))
    mesh('furl', V, F, [M['cloth'], M['cloth2']], which=W, smooth=True, parent=e)
    tube('strap', [(-1.15, -0.3, 5.0), (0, -1.25, 5.0), (1.15, -0.3, 5.0)], 0.2, M['red'], e)
    tube('crook', [(0, 0, 0.2), (0, 0, -0.9), (0.6, 0, -1.4), (1.15, 0, -0.8)], 0.28, M['wood'], e)


def barrier(e):
    box('bar', (15.4, 0.7, 2.6), (0, 0, 0), M['white'], e, 0.2)
    for i in range(4):
        x = -5.7 + i * 3.8
        V = [(x - 1.7, -0.42, -1.25), (x + 0.2, -0.42, -1.25), (x + 1.7, -0.42, 1.25), (x - 0.2, -0.42, 1.25)]
        mesh('stripe', V, [(0, 1, 2, 3)], [M['red']], parent=e)
    for x in (-6.8, 6.8):
        ball('lamp', (0.75, 0.6, 0.75), (x, 0, 2.1), M['spark'], e, seg=20)
        box('foot', (0.6, 0.6, 1.0), (x, 0, 1.6), M['dark'], e)


def vest(e):
    P = [(3.62, -3.0), (3.98, -2.2), (4.08, -1.2), (3.95, -0.4)]
    lathe('vest', P, M['vest'], e, (0, 0, MID), 48)
    lathe('tape', [(4.02, -1.9), (4.14, -1.85), (4.16, -1.25), (4.08, -1.2)], M['tape'], e, (0, 0, MID), 48)


def bomb(e):
    ball('shell', 2.5, (0, 0, 0), M['dark'], e)
    lathe('neck', [(0, 2.9), (0.75, 2.9), (0.8, 2.2), (0, 2.2)], M['steel'], e, seg=20)
    tube('fuse', [(0, 0, 2.8), (0.3, 0, 3.7), (1.1, 0, 4.0), (1.6, 0, 4.7)], 0.2, M['cloth2'], e)
    ball('spark', 0.8, (1.65, 0, 4.8), M['spark'], e, seg=16)


prop('spade', spade)
prop('mallet', mallet)
prop('board', board)
prop('hat', hardhat('hat'), body)
prop('hat2', hardhat('hat2'), body)
prop('band', band, body)
prop('tails', tails, body)
prop('umbrella', umbrella)
prop('furled', furled, body)
prop('barrier', barrier)
prop('vest', vest, body)
prop('bomb', bomb)


def show(o, on):
    o.hide_render = not on
    for c in o.children:
        show(c, on)


def pose(turn=0.0, at=(0, 0), hop=0.0, squash=1.0, lean=0.0, nod=0.0, feet=((-1.7, 0, 0, 0), (1.7, 0, 0, 0)), hold=None,
         eyes_='open', mouth='smile', sway=0.0, lift=0.0, fold=0.0, props_=None, tilt=0.0):
    """Sets the figure. `turn` is 0 facing the player and 1 facing right.

    `feet` are (x, z, pitch, y) along the direction of travel; `hold` are hand
    places (x, y, z) in the picture's own axes, or None to let the arms hang.
    """
    yaw = turn * math.radians(42)
    root.location = (at[0], 0, at[1])
    root.rotation_euler = (0, tilt, 0)
    body.location = (0, 0, hop)
    body.rotation_euler = (nod, lean, yaw)
    body.scale = (1 / math.sqrt(squash), 1 / math.sqrt(squash), squash)
    for b, (x, z, pitch, y) in zip(boots, feet):
        b.location = (x, y, z)
        b.rotation_euler = (0, 0, 0)
        b.rotation_mode = 'ZYX'
        b.rotation_euler = (pitch, 0, yaw * 1.7)
    for l, b, sgn in zip(legs, boots, (-1, 1)):
        hip = np.array([math.cos(yaw) * sgn * 1.25 + lean * 2, math.sin(yaw) * sgn * 1.25, MID - 2.9 + hop])
        ankle = np.array([*b.location]) + [0, 0.35, 1.5]
        bend(l, [hip, (hip + ankle) / 2 + [0.25 * turn, -0.2, 0], ankle], [1.2, 1.0, 0.9])
    for i, sgn in enumerate((-1, 1)):
        r = 1.35 - fold * 0.25
        top = MID + R[2] - 0.35
        tip = (sgn * (2.35 + fold * 0.5) + sway, 0.2, top + (2.9 + lift) * (1 - fold) + fold * 0.1)
        mid = (sgn * 1.5 + sway * 0.15, 0.1, top + (1.7 + lift * 0.5) * (1 - fold * 0.75))
        if fold:
            tip = (-3.6 * fold + sgn * 0.9, 1.6 + sgn * 0.8, top - 0.6 + (1 - fold) * 2)
            mid = (-1.2 + sgn * 0.8, 0.8, top + 0.65)
        bend(stalks[i], [(sgn * r * 0.75, 0, top - 0.3), mid, tip], [1.25, 0.85, 0.7])
        bobs[i].location = tip
        shoulder = np.array([math.cos(yaw) * sgn * 3.25, math.sin(yaw) * sgn * 3.0, MID - 0.5]) * [1, 1, squash] + [lean * 3, 0, hop]
        h = hold[i] if hold else None
        if h is None:
            h = shoulder + np.array([math.cos(yaw) * sgn * 0.9, math.sin(yaw) * sgn * 0.9 - 0.5, -2.5])
        h = np.array(h, float)
        out = np.array([math.cos(yaw) * sgn, math.sin(yaw) * sgn - 0.35, -0.25]) * 0.8
        bend(arms[i], [shoulder, (shoulder + h) / 2 + out, h], [1.05, 0.95, 0.85])
        hands[i].location = h
    for e in eyes:
        e.scale = {'open': (1, 1, 1), 'wide': (1.22, 1, 1.25), 'half': (1, 1, 0.55), 'shut': (0.01, 0.01, 0.01), 'happy': (0.01, 0.01, 0.01)}[eyes_]
    for l, sgn in zip(lids, (-1, 1)):
        up = {'happy': 0.55, 'shut': -0.35}.get(eyes_, 0)
        l.hide_render = eyes_ not in ('shut', 'happy')
        x = sgn * 1.2
        bend(l, [(x - 0.85, -3.42, MID + 0.15), (x, -3.58, MID + 0.15 + up), (x + 0.85, -3.42, MID + 0.15)])
    for sh in shines:
        sh.hide_render = eyes_ in ('shut', 'happy')
    for name, o in dict(smile=smile, grin=grin, oh=oh, grit=grit).items():
        o.hide_render = mouth != name
    tongue.hide_render = mouth != 'grin'
    for o in crown:
        o.hide_render = bool(props_) and ('hat' in props_ or 'hat2' in props_)
    for name, o in props.items():
        want = (props_ or {}).get(name)
        show(o, want is not None)
        if want:
            o.location = want[0]
            o.rotation_euler = want[1] if len(want) > 1 else (0, 0, 0)
            o.scale = (want[2],) * 3 if len(want) > 2 else (1, 1, 1)


HAT = (0, 0.1, MID + 1.45)
STRIDE = 11
BACK = ((-2.4, 3.0, MID - 1.6), (0.25, -0.62, 0))


def gait(phase):
    """Both boots at a phase of the stride (in units walked), planted for just over half of it."""
    out = []
    for k, off in enumerate((0.0, 0.5)):
        t = (phase / STRIDE + off) % 1
        if t < 0.5:
            x, z, pitch = 2.75 - t * STRIDE, 0.0, 0.0
            if t > 0.4:
                pitch, z = (t - 0.4) * 5, (t - 0.4) * 3
        else:
            q = (t - 0.5) * 2
            e = q * q * (3 - 2 * q)
            x, z, pitch = -2.75 + 5.5 * e, math.sin(q * math.pi) * 1.9 + 0.3 * (1 - q), 0.5 * (1 - q) - 0.35 * q
        out.append((x, z, pitch, -0.95 if k else 0.95))
    return out


def walk(i, extra=None, **kw):
    a = i / STRIDE * TAU
    bob = 0.30 * math.cos(2 * a + 0.5)
    swing = math.cos(a)
    y = -3.1
    p = dict(turn=1, hop=0.1 + bob, squash=1 + 0.03 * math.cos(2 * a + 0.5), lean=0.05, feet=gait(i), sway=-0.9 - 0.45 * math.cos(2 * a - 0.8),
             lift=0.35 * math.cos(2 * a - 0.8), hold=[(-1.1 - swing * 2.1, y, MID - 2.3 + abs(swing) * 0.5 + bob), (1.6 + swing * 2.0, 2.4, MID - 2.2 + bob)],
             eyes_='open', mouth='smile', props_=extra)
    p.update(kw)
    pose(**p)


def ease(t):
    return t * t * (3 - 2 * t)


def fall(i, n, scared):
    a = i / n * TAU
    pose(turn=0.35, feet=((-2.2, 0.8 + math.sin(a) * 0.9, 0.4, 0.5), (2.0, 0.8 - math.sin(a) * 0.9, 0.2, -0.3)), sway=0, lift=2.2 + 0.3 * math.sin(a * 2), hop=0.4,
         squash=1.06, hold=[(-5.6, -1, MID + 3.6 + math.sin(a) * 1.1), (5.6, -1, MID + 3.6 - math.sin(a) * 1.1)],
         eyes_='wide' if scared else 'open', mouth='oh' if scared else 'grin')


def float_(i, n, size=1.0):
    a = i / n * TAU
    pose(turn=0.45, feet=((-1.9 + math.sin(a) * 0.7, 0.2 + math.cos(a) * 0.3, 0.5, 0.6), (1.7 + math.sin(a + 0.7) * 0.7, 0.4 - math.cos(a) * 0.3, 0.4, -0.4)),
         sway=math.sin(a) * 0.5, lift=-0.4, fold=0, hop=0.3, hold=[(-4.2, -2.0, MID + 1.4), (3.3, -1.9, MID + 3.4)],
         eyes_='happy' if n / 3 < i < n / 3 + 3 else 'open', mouth='grin', props_=dict(umbrella=((3.3, -1.7, MID + 2.4), (0, -0.27, 0.3), size)))


def block(i, n):
    t = i / n
    look = 0.75 if 0.12 < t < 0.42 else -0.75 if 0.6 < t < 0.9 else 0
    edge = min(abs(t - k) for k in (0.12, 0.42, 0.6, 0.9))
    if edge < 0.03:
        look *= 0.5
    breathe = math.sin(t * TAU * 3)
    pose(turn=look, feet=((-2.6, 0, 0, 0), (2.6, 0, 0, 0)), squash=1 + 0.018 * breathe, sway=-look * 0.8, lift=0.2 + breathe * 0.1,
         hold=[(-5.4, -4.6, 2.7), (5.4, -4.6, 2.7)], eyes_='shut' if i in (int(n * 0.42) + 1, int(n * 0.9) + 1) else 'open', mouth='grit',
         props_=dict(barrier=((0, -4.5, 1.9),), vest=((0, 0, 0),)))


def dig(i, n):
    t = i / n
    drive = ease(t / 0.28) if t < 0.28 else 1 - ease((t - 0.28) / 0.72)
    z = 3.5 - drive * 2.7
    pose(turn=0.12, feet=((-2.7, 0, 0, 0), (2.7, 0, 0, 0)), hop=-drive * 0.7, squash=1 - 0.1 * drive, nod=0.12 + 0.1 * drive, fold=0.0, sway=0, lift=-1.5,
         hold=[(-1.2, -5.0, z + 1.2), (1.2, -5.0, z + 1.2)], eyes_='shut' if drive > 0.75 else 'open', mouth='grit',
         props_=dict(spade=((0, -5.0, z), (0.0, 0, 0)), hat=(HAT, (0.05, 0, 0))))


def bash(i, n):
    t = i / n
    # Wind up over the shoulder, hold, then a fast blow.
    if t < 0.5:
        w = ease(t / 0.5)
    elif t < 0.62:
        w = 1
    elif t < 0.76:
        w = 1 - (t - 0.62) / 0.14
    else:
        w = 0
    ang = 1.5 - w * 2.45
    grip = np.array([2.2 - w * 1.4, -3.9, MID - 1.1 + w * 1.5])
    hit = t >= 0.74
    pose(turn=0.95, at=(0.5 if hit else -w * 0.7, 0), feet=((-2.7, 0, 0, 0.9), (2.5, 0, 0, -0.9)), lean=0.16 if hit else -0.1 * w, hop=-0.15, fold=0.0, sway=-1.4 + (0.9 if hit else 0), lift=-0.9,
         hold=[tuple(grip), tuple(grip + 1.7 * np.array([math.sin(ang), 0.1, math.cos(ang)]))], eyes_='shut' if hit else 'open', mouth='grit',
         props_=dict(mallet=(tuple(grip), (0, ang, 0)), band=((0, 0, MID + 1.6), (0, 0, 0)), tails=((-3.0, 1.2, MID + 2.0), (0, 0.3 * math.sin(t * TAU), 0.3))))


def build(i, n):
    t = i / n
    r = ease(t / 0.45) if t < 0.45 else 1 - ease((t - 0.45) / 0.55)
    x, z = 3.2 + r * 2.0, MID + 0.6 - r * 4.4
    pose(turn=0.95, feet=((-2.6, 0, 0, 0.9), (1.9, 0, 0, -0.9)), lean=0.05 + 0.16 * r, hop=-0.5 * r, squash=1 - 0.05 * r, fold=0.0, sway=-0.7, lift=-1.5,
         hold=[(x - 1.6, -4.3, z + 0.4), (x + 0.8, -2.2, z + 0.4)], eyes_='open' if r < 0.8 else 'half', mouth='smile',
         props_=dict(board=((x + 0.7, -3.4, z), (0, 0.12 * (1 - r), 0)), hat2=(HAT, (0.05, 0, 0))))


def cheer(i, n):
    a = i / n * TAU
    up = abs(math.sin(a))
    pose(turn=0.3, hop=up * 1.6, squash=0.94 + up * 0.13, feet=((-1.9, up * 1.5, up * 0.6, 0.3), (1.9, up * 1.5, up * 0.4, -0.3)), lift=0.6 * math.cos(a), sway=0,
         hold=[(-4.6 - 0.5 * up, -1.5, MID + 3.5 + up * 2.6), (4.6 + 0.5 * up, -1.5, MID + 3.5 + up * 2.6)], eyes_='happy', mouth='grin')


def wave(i, n):
    a = i / n * TAU
    pose(turn=0.15, squash=1 + 0.015 * math.sin(a), feet=((-1.8, 0, 0, 0), (1.8, 0, 0, 0)), sway=0.35 * math.sin(a), lift=0.4, lean=0.05 * math.sin(a),
         hold=[None, (5.6 + 1.3 * math.sin(2 * a), -1.6, MID + 3.7)], eyes_='shut' if i == 2 else 'open', mouth='grin')


def alarm(i, n):
    a = i / STRIDE * TAU
    walk(i, dict(bomb=((0.2, -1.2, MID + 8.0 + 0.4 * math.cos(2 * a)), (0, 0.12 * math.sin(2 * a), 0))), eyes_='wide', mouth='oh', fold=1.0, lean=0.0,
         hold=[(-2.1, -2.3, MID + 6.6 + 0.4 * math.cos(2 * a)), (2.5, -2.0, MID + 6.6 + 0.4 * math.cos(2 * a))])


F = dict(furled=BACK)
POSES = dict(
    walk=(11, lambda i, n: walk(i)),
    low=(11, lambda i, n: walk(i, fold=1.0)),
    walkf=(11, lambda i, n: walk(i, F)),
    lowf=(11, lambda i, n: walk(i, dict(furled=((-2.2, 2.8, MID - 2.2), (0.35, -1.25, 0))), fold=1.0)),
    fall=(6, lambda i, n: fall(i, n, False)),
    scared=(6, lambda i, n: fall(i, n, True)),
    pop=(3, lambda i, n: float_(0, 18, (0.35, 0.65, 0.88)[i])),
    float=(18, float_),
    block=(28, block),
    dig=(7, dig),
    bash=(8, bash),
    build=(6, build),
    bomb=(11, alarm),
    cheer=(10, cheer),
    wave=(12, wave),
)
if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    every = int(os.environ.get('EVERY', 1))
    for name, (n, f) in POSES.items():
        if ONLY and name not in ONLY:
            continue
        for i in range(0, n, every):
            f(i, n)
            shoot(os.path.join(OUT, f'{name}_{i:02d}.png'))
