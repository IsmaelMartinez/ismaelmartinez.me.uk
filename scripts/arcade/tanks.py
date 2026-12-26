"""Renders Tank Duel's tanks: a toy-sized but properly built machine, in both teams' paint, whole and wrecked.

Not in CI. Needs `pip install bpy numpy pillow`:

    python3 scripts/arcade/tanks.py <out dir>       every frame, then src/games/tanks/assets/tanks.webp and sheet.ts

One unit is one of the game's. The turret is a dome centred on the point the gun turns about (`TANK_H` over the
ground in match.ts), so the collar that carries the gun hugs it at every elevation, and body and dome are one
picture: nothing can come apart when the tank stands on a slope. SAMPLES is the light, SCALE pixels to a unit.
"""
import math
import os
import sys
import numpy as np
import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, '..', 'critters')]
from stage import *
from sheet import pack

OUT = sys.argv[1]
os.makedirs(OUT, exist_ok=True)
SCALE = float(os.environ.get('SCALE', 4))
SAMPLES = int(os.environ.get('SAMPLES', 32))
WIDE, TALL, FOOT = 72, 56, 8
PIVOT, DOME, REACH = 14, 7.8, 24
# The hull is modelled 39 long and held to the 34 the rules hit-test.
HELD = 0.87
STEP = 5

TEAMS = {'blue': ('#1f7bf2', '#ffe04a', '#ffffff'), 'red': ('#e92f3a', '#ffffff', '#ffffff')}


def setting(team):
    # The red tank faces left. It is modelled facing right under a sun on the other side, and the game turns the picture over.
    side = 1 if team == 'blue' else -1
    s = reset(samples=SAMPLES, denoise=True)
    world(srgb('#dcecff'), srgb('#b98f6a'), 0.75)
    sun('key', (0.35 * side, 0.8, -1.0), 4.4, 0.12, (1.0, 0.96, 0.88))
    sun('rim', (-0.6 * side, -0.9, -0.7), 2.4, 0.2, (0.9, 0.95, 1.0))
    camera(WIDE, int(WIDE * SCALE), int(TALL * SCALE), foot=-FOOT, tilt=math.radians(9))
    return s


def prism(name, side, half, mat, parent=None, bevel=0.5, y=0.0):
    """A plate cut to an outline seen from the side (x, z), `half` deep either way."""
    n = len(side)
    me = bpy.data.meshes.new(name)
    V = [(x, y - half, z) for x, z in side] + [(x, y + half, z) for x, z in side]
    F = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n)]
    me.from_pydata(V, [], F)
    me.materials.append(mat)
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    o.parent = parent
    import bmesh
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    if bevel:
        m = o.modifiers.new('b', 'BEVEL'); m.width, m.segments, m.limit_method = bevel, 3, 'ANGLE'
        for p in me.polygons: p.use_smooth = True
        w = o.modifiers.new('n', 'WEIGHTED_NORMAL'); w.keep_sharp = False
    return o


def disc(name, r, thick, at, mat, parent=None, lip=0.18):
    """A wheel facing us."""
    return lathe(name, [(0, 0), (r - lip, 0), (r, lip), (r, thick - lip), (r - lip, thick), (0, thick)], mat, parent, at, 40, (math.pi / 2, 0, 0))


def oval(front, back, low, high, n=26):
    """The line a track runs along, clockwise from the ground at the back."""
    # Sprocket and idler sit higher than the road wheels, so the run slopes up at both ends.
    ax, bx = back + 5.2, front - 5.2
    pts = [(ax, low), (bx, low)]
    r = (high - 2.4) / 2
    cz = high - r
    pts += [(front - r + r * math.sin(a), cz - r * math.cos(a)) for a in np.linspace(0.75, math.pi, n)]
    pts += [(back + r - r * math.sin(a), cz + r * math.cos(a)) for a in np.linspace(0, math.pi - 0.75, n)]
    return np.array(pts)


def along(pts, gap):
    """Even stops round a closed line, with the way it runs at each."""
    P = np.vstack([pts, pts[:1]])
    d = np.hypot(*np.diff(P, axis=0).T)
    s = np.concatenate([[0], np.cumsum(d)])
    n = round(s[-1] / gap)
    t = np.arange(n) * s[-1] / n
    q = np.stack([np.interp(t, s, P[:, 0]), np.interp(t, s, P[:, 1])], 1)
    e = np.stack([np.interp((t + 0.4) % s[-1], s, P[:, 0]), np.interp((t + 0.4) % s[-1], s, P[:, 1])], 1)
    return q, np.arctan2(*(e - q).T[::-1])


def star(r, k, n=5):
    return [(math.sin(i * math.pi / n) * (r if i % 2 == 0 else r * k), math.cos(i * math.pi / n) * (r if i % 2 == 0 else r * k)) for i in range(2 * n)]


def hull(M, team, wreck=False):
    paint, trim, steel, rubber = M['paint'], M['trim'], M['steel'], M['rubber']
    # Two tracks: ours, and the far one showing under the belly.
    line = oval(17.4, -17.2, 0.55, 9.2)
    for y, near in ((-7.6, True), (7.2, False)):
        q, a = along(line, 1.72)
        for (x, z), t in zip(q, a):
            box('link', (1.42, 5.0, 0.95), (x, y, z), M['link'], None, 0.2, (0, -t, 0))
            if near: box('grip', (0.5, 5.2, 0.5), (x - math.sin(t) * -0.55, y, z - math.cos(t) * 0.55), M['link'], None, 0.1, (0, -t, 0))
        prism('web', oval(16.3, -16.1, 1.4, 8.1).tolist(), 1.6, rubber, None, 0.2, y + 0.6)
        if not near: continue
        for x, z, r in [(-9.4, 3.1, 2.55), (-3.2, 3.1, 2.55), (3.0, 3.1, 2.55), (9.2, 3.1, 2.55), (-14.2, 5.5, 2.2), (14.3, 5.5, 2.2)]:
            disc('tyre', r, 2.2, (x, y - 0.6, z), rubber)
            disc('rim', r * 0.74, 0.5, (x, y - 2.7, z), paint if not wreck else steel)
            disc('hub', r * 0.32, 0.7, (x, y - 2.95, z), trim if not wreck else steel)
            for k in range(5):
                b = k * math.tau / 5 + 0.3
                ball('nut', 0.2, (x + math.cos(b) * r * 0.53, y - 3.25, z + math.sin(b) * r * 0.53), steel, seg=10)
    # Belly, then the armour over it: a sloped nose, a flat deck, an engine at the back.
    prism('belly', [(-15, 4), (13, 4), (16, 6.5), (13, 9), (-15.5, 9)], 5.5, M['dark'], None, 0.4)
    prism('armour', [(-17.2, 8.2), (17.6, 8.2), (17.9, 9.1), (10.6, 12.6), (-15.6, 12.6), (-17.6, 10.6)], 7.0, paint, None, 0.55)
    # Mudguard over our track, with its bent ends and a stripe.
    prism('guard', [(-19.2, 7.6), (-18.0, 9.0), (-15.8, 9.9), (13.6, 9.9), (17.4, 9.0), (19.2, 7.2), (19.6, 7.7), (17.8, 9.8), (13.8, 10.8), (-16.0, 10.8), (-18.6, 9.7), (-19.7, 8.1)], 3.3, paint, None, 0.2, -7.9)
    prism('skirt', [(-15.6, 10.2), (13.6, 10.2), (13.0, 8.0), (8.0, 7.5), (-10.0, 7.5), (-15.0, 8.0)], 0.35, paint, None, 0.18, -10.9)
    prism('stripe', [(-14.9, 9.5), (13.1, 9.5), (12.9, 8.85), (-14.9, 8.85)], 0.1, trim, None, 0, -11.3)
    for x in np.linspace(-13, 11, 7): ball('bolt', 0.27, (x, -11.25, 8.2), steel, seg=10)
    if wreck: return
    # Lamp, tow hook, stowage, jerrycan, exhaust.
    lathe('lamp', [(0, 0), (1.25, 0), (1.55, 1.4), (1.25, 1.7), (0, 1.7)], steel, None, (14.0, -6.8, 11.9), 24, (0, math.pi / 2, 0))
    ball('beam', (0.35, 1.15, 1.15), (15.8, -6.8, 11.9), M['lamp'], seg=20)
    tube('hook', [(17.6, -4, 8.2), (19.4, -4, 7.9), (19.0, -4, 6.6)], 0.38, steel)
    box('box', (5.4, 4.0, 2.7), (-11.9, -6.6, 12.1), M['wood'], None, 0.25)
    for x in (-13.5, -10.3): box('strap', (0.6, 4.2, 2.85), (x, -6.6, 12.1), M['dark'], None, 0.1)
    tube('pipe', [(-16.2, -3.6, 11.2), (-18.4, -3.6, 11.4), (-19.4, -3.6, 13.0), (-19.6, -3.6, 15.0)], 0.85, steel)
    tube('mouth', [(-19.6, -3.6, 14.8), (-19.62, -3.6, 15.3)], 1.0, M['dark'])


def dome(M, team, wreck=False):
    """The turret: a dome round the gun's own axis, its ring bolted to the deck."""
    paint, trim, steel = M['paint'], M['trim'], M['steel']
    lathe('ring', [(0, 0), (8.9, 0), (8.9, 0.8), (8.3, 1.2), (0, 1.2)], steel, None, (0, 0, 10.6), 56)
    for k in range(18):
        a = k * math.tau / 18
        ball('b', 0.32, (math.cos(a) * 8.55, math.sin(a) * 8.55, 11.75), M['dark'], seg=8)
    ball('dome', (DOME, 7.4, DOME), (0, 0, PIVOT), paint, seg=72)
    # The slot the gun runs in, a dark band over the crown edge on to us.
    if wreck: return
    band = [(math.cos(a) * (DOME + 0.12), math.sin(a) * (DOME + 0.12)) for a in np.linspace(-0.06, math.pi + 0.06, 40)]
    band += [(math.cos(a) * (DOME - 1.2), math.sin(a) * (DOME - 1.2)) for a in np.linspace(math.pi + 0.06, -0.06, 40)]
    o = prism('slot', band, 1.15, M['dark'], None, 0)
    o.location.z = PIVOT
    # Our side: the badge, a vision port under its hood, and a grab rail.
    face = lambda x, z: -7.4 * math.sqrt(max(0, 1 - (x / DOME) ** 2 - (z / DOME) ** 2))
    if team == 'blue': shape = star(3.0, 0.46)
    else: shape = [(-2.7, -1.9), (0, 2.6), (2.7, -1.9), (1.25, -1.9), (0, 0.35), (-1.25, -1.9)]
    m = bpy.data.meshes.new('badge')
    # Cut fine, then laid on the dome.
    import bmesh
    bm = bmesh.new(); f = bm.faces.new([bm.verts.new((x, 0, z + 2.2)) for x, z in shape])
    bmesh.ops.triangulate(bm, faces=[f])
    bmesh.ops.subdivide_edges(bm, edges=bm.edges, cuts=14, use_grid_fill=True)
    for v in bm.verts: v.co.y = face(v.co.x, v.co.z) - 0.3
    bm.to_mesh(m); bm.free(); m.materials.append(M['badge'])
    o = bpy.data.objects.new('badge', m); bpy.context.scene.collection.objects.link(o); o.location.z = PIVOT


def collar(M):
    """The mantlet: a curved shoe that rides on the dome, and the sleeve the barrel slides in. Along +x at rest."""
    e = bpy.data.objects.new('gun', None); bpy.context.scene.collection.objects.link(e); e.location = (0, 0, PIVOT)
    arc = np.linspace(-0.44, 0.44, 14)
    shoe = [(math.cos(a) * (DOME + 1.5 - 5 * a * a), math.sin(a) * (DOME + 1.5 - 5 * a * a)) for a in arc] + [(math.cos(a) * (DOME - 1.6), math.sin(a) * (DOME - 1.6)) for a in arc[::-1]]
    prism('shoe', shoe, 3.6, M['paint'], e, 0.35)
    lathe('sleeve', [(0, 0), (2.9, 0), (2.9, 1.9), (2.55, 2.4), (0, 2.4)], M['steel'], e, (DOME + 0.8, 0, 0), 36, (0, math.pi / 2, 0))
    for s in (-1, 1): ball('bolt', 0.42, (DOME + 0.1, -3.4, s * 2.3), M['steel'], e, seg=12)
    return e


def barrel(M):
    e = bpy.data.objects.new('barrel', None); bpy.context.scene.collection.objects.link(e); e.location = (0, 0, PIVOT)
    end = REACH
    lathe('tube', [(0, 4), (2.15, 4), (2.15, 12.8), (1.75, 13.4), (1.6, end - 4.6), (0, end - 4.6)], M['paint'], e, seg=36, rot=(0, math.pi / 2, 0))
    lathe('band', [(1.5, 15.2), (2.05, 15.2), (2.05, 16.5), (1.5, 16.5)], M['trim'], e, seg=36, rot=(0, math.pi / 2, 0))
    lathe('brake', [(0, end - 5.0), (2.3, end - 5.0), (2.65, end - 4.5), (2.65, end - 0.5), (2.3, end), (1.45, end), (1.3, end - 1.8), (0, end - 1.8)], M['steel'], e, seg=36, rot=(0, math.pi / 2, 0))
    for y in (-1, 1): box('port', (1.3, 0.5, 1.7), (end - 2.5, y * 2.55, 0), M['dark'], e, 0.1)
    return e


def burn(m, body, much):
    """Licks of soot over the paint, `much` of it from 0 to 1."""
    t = m.node_tree
    co, no, ra = (t.nodes.new('ShaderNode' + n) for n in ('NewGeometry', 'TexNoise', 'ValToRGB'))
    no.inputs['Scale'].default_value, no.inputs['Detail'].default_value = 0.34, 1.5
    ra.color_ramp.elements[0].position, ra.color_ramp.elements[1].position = 0.62 - 0.28 * much, 0.78 - 0.28 * much
    ra.color_ramp.elements[0].color = (*(srgb(body) if isinstance(body, str) else body), 1)
    ra.color_ramp.elements[1].color = (*srgb('#2b2530'), 1)
    t.links.new(co.outputs['Position'], no.inputs['Vector']); t.links.new(no.outputs[0], ra.inputs[0])
    t.links.new(ra.outputs[0], t.nodes['Principled BSDF'].inputs['Base Color'])


def materials(team, wreck=False, soot=0.0):
    body, trim, badge = TEAMS[team]
    if wreck:
        # Burnt through: soot over what is left of the paint.
        c = np.array(srgb(body)) * 0.1 + np.array(srgb('#5e545a')) * 0.8
        body = tuple(c); trim = badge = srgb('#6a6168')
    paint = material('paint', body, 0.42 if not wreck else 0.85, coat=0.35 if not wreck else 0)
    if soot: burn(paint, body, soot)
    return dict(
        paint=paint,
        trim=material('trim', trim, 0.5), badge=material('badge', badge, 0.6, glow=0 if wreck else 0.12),
        steel=material('steel', '#8d93a6' if not wreck else '#5c5660', 0.38, metal=0.35), link=material('link', '#4b4c5c' if not wreck else '#36323a', 0.6, metal=0.2),
        rubber=material('rubber', '#23232e', 0.75), dark=material('dark', '#20202b', 0.7), wood=material('wood', '#c08a4a', 0.75),
        lamp=material('lamp', '#fff2a6', 0.3, glow=2.2))


only = set(sys.argv[2:])
frames = {}
def snap(name, *rest):
    path = os.path.join(OUT, name + '.png')
    frames[name] = path
    if not only or any(name.startswith(o) for o in only): shoot(path)

if only != {'pack'}:
    for team in TEAMS:
        for state, soot in (('body', 0), ('hurt', 0.3), ('wreck', 0.75)):
            wreck = state == 'wreck'
            setting(team); M = materials(team, wreck, soot)
            hull(M, team, wreck)
            held = bpy.data.objects.new('held', None); bpy.context.scene.collection.objects.link(held)
            for o in list(bpy.context.scene.collection.objects):
                if o.type in ('MESH', 'CURVE') and not o.parent: o.parent = held
            held.scale = (HELD,) * 3
            dome(M, team, wreck)
            if wreck:
                # Blown off its ring: the dome sits skewed on the deck, its gun drooping over the nose.
                g, b = collar(M), barrel(M)
                tip = bpy.data.objects.new('tip', None); bpy.context.scene.collection.objects.link(tip)
                tip.location, tip.rotation_euler = (0.6, -3.4, PIVOT + 1.2), (-0.12, 0.3, -0.2)
                for o in [o for o in bpy.data.objects if o.name.startswith('dome')] + [g, b]: o.parent, o.location = tip, (0, 0, 0)
                hatch = lathe('hatch', [(0, 0), (3.0, 0), (3.0, 0.7), (2.4, 1.0), (0, 1.0)], M['steel'], None, (-13.5, -5.5, 12.2), 30, (0.5, -0.9, 0))
            snap(f'{team}-{state}')
        for part, make in (('barrel', barrel), ('collar', collar)):
            setting(team); M = materials(team); e = make(M)
            for deg in range(0, 181, STEP):
                e.rotation_euler = (0, -math.radians(deg), 0)
                snap(f'{team}-{part}-{deg:03d}')
if not only or 'pack' in only:
    names = {}
    for team in TEAMS:
        names[f'{team}Hull'] = [f'{team}-body', f'{team}-hurt', f'{team}-wreck']
        for part in ('barrel', 'collar'): names[f'{team}{part.title()}'] = [f'{team}-{part}-{d:03d}' for d in range(0, 181, STEP)]
    pack(OUT, names, os.path.join(HERE, '../../src/games/tanks/assets/tanks.webp'), os.path.join(HERE, '../../src/games/tanks/sheet.ts'),
         origin=(WIDE / 2 * SCALE, (TALL - FOOT) * SCALE), scale=SCALE, about='Tank Duel: each tank\'s picture', script='scripts/arcade/tanks.py',
         extra=f'/** Degrees between one picture of the gun and the next. */\nexport const GUN_STEP = {STEP};\n')
