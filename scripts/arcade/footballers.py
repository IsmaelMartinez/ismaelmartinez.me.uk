"""Draws CALCIO '90's close-ups: a footballer modelled, dressed, posed and brought down to flat pixels.

Not in CI. Needs `pip install bpy numpy pillow scipy`:

    python3 scripts/arcade/footballers.py <out dir> [name ...]    writes src/games/football/closeups.ts when nothing is named

Two pictures are taken of every pose: one that says what each pixel is made of (shirt, shorts, skin, hair) and one
that says how much light it gets. They are brought together at the framebuffer's own resolution as material and
tone, so the game can put any side's kit on any figure, and no colour is ever chosen here. A posture is written as
`rig.ts` writes one: degrees forward of hanging straight down.
"""
import math
import os
import sys
import numpy as np
import bpy
from scipy import ndimage as nd
from PIL import Image
from mathutils import Vector, Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, '..', 'critters')]
from stage import *
from body import *

OUT = sys.argv[1]
os.makedirs(OUT, exist_ok=True)
SUB = 4
W, H, AX, AY = 200, 176, 100, 148
TILT = 9
MATS = ['none', 'kit', 'stripe', 'trim', 'skin', 'hair', 'sock', 'boot', 'flash', 'hand', 'sleeve', 'white', 'pupil', 'brow', 'mouth', 'cuff', 'lip', 'gold', 'base', 'band']
ID = {m: i for i, m in enumerate(MATS)}
# Small things that must not be voted away by what is round them, and the share of a pixel they need.
LOUD = {'pupil': 0.3, 'white': 0.34, 'brow': 0.34, 'mouth': 0.34, 'flash': 0.4, 'cuff': 0.42}

THIGH, SHIN, UPPER, FORE = 23.5, 22.5, 14.5, 13.0
HIP_Z = 50
# Heads are a shade larger than life, so that a face can be read.
HEAD = 1.24


def tint(name):
    """A flat, unlit colour that is really a number."""
    m = bpy.data.materials.new('id-' + name); m.use_nodes = True
    t = m.node_tree; t.nodes.clear()
    e, o = t.nodes.new('ShaderNodeEmission'), t.nodes.new('ShaderNodeOutputMaterial')
    v = ID[name] / 32
    e.inputs[0].default_value = (v, v, v, 1); t.links.new(e.outputs[0], o.inputs[0])
    return m


def striped(lat, mid):
    """Shirt cloth whose stripes run down it whichever way he turns."""
    m = tint('kit'); t = m.node_tree; e = next(n for n in t.nodes if n.type == 'EMISSION')
    co, dot, sub, sn, gt, mr = (t.nodes.new(n) for n in ('ShaderNodeTexCoord', 'ShaderNodeVectorMath', 'ShaderNodeMath', 'ShaderNodeMath', 'ShaderNodeMath', 'ShaderNodeMapRange'))
    dot.operation = 'DOT_PRODUCT'; dot.inputs[1].default_value = tuple(lat)
    sub.operation = 'MULTIPLY_ADD'; sub.inputs[1].default_value = math.pi / 3.6; sub.inputs[2].default_value = -float(np.dot(lat, mid)) * math.pi / 3.6
    sn.operation = 'COSINE'; gt.operation = 'GREATER_THAN'; gt.inputs[1].default_value = 0
    mr.inputs[3].default_value, mr.inputs[4].default_value = ID['kit'] / 32, ID['stripe'] / 32
    t.links.new(co.outputs['Object'], dot.inputs[0]); t.links.new(dot.outputs['Value'], sub.inputs[0]); t.links.new(sub.outputs[0], sn.inputs[0])
    t.links.new(sn.outputs[0], gt.inputs[0]); t.links.new(gt.outputs[0], mr.inputs[0]); t.links.new(mr.outputs[0], e.inputs[0])
    return m


def turn(v, about, axis, deg):
    a = math.radians(deg); k = np.asarray(axis, float); p = np.asarray(v, float) - about
    return about + p * math.cos(a) + np.cross(k, p) * math.sin(a) + k * np.dot(k, p) * (1 - math.cos(a))


def limb(a, l, pitch, out, side):
    """The end of a limb `l` long, `pitch` degrees forward of hanging and swung `out` to its side."""
    d = turn(V(0, 0, -1), V(0, 0, 0), V(0, 1, 0), -pitch)
    # Past the horizontal, out is the other way about the body.
    d = turn(d, V(0, 0, 0), V(1, 0, 0), (out if pitch <= 90 else -out) * side)
    return a + d * l


def footballer(pose, hair='short', face='calm', keeper=False):
    """One man. Returns where his hands, head, back and badge are."""
    M = {m: tint(m) for m in MATS[1:]}
    X, Y, Z = V(1, 0, 0), V(0, 1, 0), V(0, 0, 1)
    hip = V(0, 0, HIP_Z)
    lean, roll, twist, nod, look = (pose.get(k, 0) for k in ('lean', 'roll', 'twist', 'nod', 'look'))
    whole = lambda p: turn(p, hip, X, -roll)
    trunk = lambda p: whole(turn(turn(p, hip, Z, twist), hip, Y, lean))
    T = lambda *p: trunk(hip + V(*p))
    arms = lambda p: trunk(p)
    skin, info = [], {}

    # ---- legs
    lowest = []
    for s, leg in zip((1, -1), pose['legs']):
        h = hip + V(0, s * 5.4, -1); out = leg.get('out', 3)
        k = limb(h, THIGH, leg['hip'], out, s); an = limb(k, SHIN, leg['hip'] - leg['knee'], out, s)
        toe_dir = limb(V(0, 0, 0), 1, leg['hip'] - leg['knee'] + 90 - leg.get('toe', 0), out * 0.6 + 6, s)
        up = np.cross(toe_dir, limb(V(0, 0, 0), 1, 0, 90, s)); up = up * (1 if up[2] > 0 or abs(leg['hip'] - leg['knee']) > 60 else -1)
        sh = (an - k) / SHIN; fwd = toe_dir - sh * np.dot(toe_dir, sh); fwd /= np.linalg.norm(fwd)
        h, k, an = whole(h), whole(k), whole(an); td = whole(hip + toe_dir) - hip; sh = whole(hip + sh) - hip; fwd = whole(hip + fwd) - hip
        at = lambda t: k + (an - k) * t
        thigh = lambda t: h + (k - h) * t
        skin += [bone(thigh(0.2), thigh(0.9), 5.8, 4.2), egg(thigh(0.55) + fwd * 1.2, (4.8, 4.8, 4.8)), bone(k + fwd * 0.5, at(0.3), 4.0, 3.5)]
        flesh('sock', [bone(at(0.24), at(0.42), 3.7, 4.0), bone(at(0.36) - fwd * 1.5, at(0.62) - fwd * 0.4, 3.6, 2.8), bone(at(0.5), at(0.97), 3.3, 2.5)], M['sock'], 0.6, 3)
        flesh('cuff', [bone(at(0.21), at(0.25), 4.1, 4.15)], M['cuff'], 0.5, 1)
        heel, ball_ = an + sh * 2.4 - td * 2.2, an + sh * 2.9 + td * 8.6
        flesh('boot', [bone(an + sh * 0.2, heel, 2.7, 2.5), bone(heel, ball_, 2.5, 2.2), bone(an + sh * 0.4 + td * 1.2, ball_ - sh * 0.3, 2.5, 2.1), bone(ball_, ball_ + td * 2.0, 2.2, 1.7)], M['boot'], 0.5, 2)
        side = np.cross(td, sh)
        for q in (0.0, 2.6): flesh('flash', [bone(an + sh * 0.6 + td * (2.4 + q) - side * 2.7, an + sh * 3.2 + td * (1.0 + q) - side * 2.7, 0.75, 0.75), bone(an + sh * 0.6 + td * (2.4 + q) + side * 2.7, an + sh * 3.2 + td * (1.0 + q) + side * 2.7, 0.75, 0.75)], M['flash'], 0.35, 0)
        leg['pts'] = (h, k, an, fwd)
    # Shorts: a seat, and two wide legs that hang off it.
    short = [egg(T(0, 0, 2), (6.6, 8.8, 6)), egg(whole(hip + V(-1.8, 0, -1)), (6.0, 8.2, 5.4))]
    for s, leg in zip((1, -1), pose['legs']):
        h, k, an, fwd = leg['pts']
        short += [bone(h, h + (k - h) * 0.46, 6.5, 6.4), bone(h + (k - h) * 0.3, h + (k - h) * 0.6, 6.3, 6.8)]
    flesh('shorts', short, M['trim'], 0.7, 4)

    # ---- trunk: chest over waist, and the shirt hanging from the shoulders
    shirt = [egg(T(0.2, 0, 21), (6.9, 10.6, 9.6)), bone(T(0, -3.2, 17), T(0, -2.4, 5.5), 6.3, 6.1), bone(T(0, 3.2, 17), T(0, 2.4, 5.5), 6.3, 6.1), bone(T(-0.4, -8.4, 27.2), T(-0.4, 8.4, 27.2), 4.3, 4.3), egg(T(2.6, -4.2, 23), (4.4, 5.0, 4.8)), egg(T(2.6, 4.2, 23), (4.4, 5.0, 4.8)), bone(T(0, -2.2, 4), T(0, 2.2, 4), 6.7, 6.7)]
    hands = []
    for s, arm in zip((1, -1), pose['arms']):
        sh = hip + V(-0.2, s * 11.6, 27.4); raised = max(0, arm['swing'] - 70) / 110 if arm['swing'] > 70 else min(1, max(0, arm.get('out', 8) - 60) / 60) * 0.6
        sh = sh + V(0, -s * 1.6 * raised, 3.0 * raised)
        out = arm.get('out', 8)
        el = limb(sh, UPPER, arm['swing'], out, s); fo = arm.get('fore', out)
        ha = limb(el, FORE, arm['swing'] + arm['elbow'], fo, s); tip_ = limb(ha, 3.0, arm['swing'] + arm['elbow'] + 8, fo, s)
        sh, el, ha, tip_ = arms(sh), arms(el), arms(ha), arms(tip_)
        u = lambda t: sh + (el - sh) * t
        lo = lambda t: el + (ha - el) * t
        shirt += [egg(sh, (4.6, 4.4, 4.6)), bone(sh, u(0.68), 4.5, 4.7)]
        flesh('hem', [bone(u(0.7), u(0.72), 4.75, 4.8)], M['cuff'], 0.5, 1)
        flesh('arm', [bone(u(0.4), u(0.95), 3.9, 3.2), bone(lo(0.0), lo(0.35), 3.2, 3.4), bone(lo(0.3), lo(1.0), 3.3, 2.2)], M['sleeve'], 0.5, 3)
        big = 1.45 if keeper else 1.0
        fist = [egg(ha + (tip_ - ha) * 0.55, (2.7 * big, 2.5 * big, 2.8 * big))]
        if arm.get('open') or keeper:
            d = (tip_ - ha) / 3.0; e = np.cross(d, V(1, 0, 0)); e = e / (np.linalg.norm(e) + 1e-6)
            e = arms(hip + V(0, 1, 0)) - hip if abs(np.dot(e, e)) < 0.1 else e
            fist += [bone(ha + d * 1.5, ha + d * (5.6 * big ** 0.6) + e * q, 1.5 * big, 0.85 * big) for q in (-2.0, 0, 2.0)] + [bone(ha + d * 1.2, ha + d * 3.0 + e * 3.4 * s, 1.1 * big, 0.8 * big)]
        flesh('hand', fist, M['hand'], 0.42, 2)
        if keeper: flesh('band', [bone(lo(0.86), lo(0.98), 2.9, 3.0)], M['cuff'], 0.4, 1)
        hands.append(tip_)
    lat = arms(hip + V(0, 1, 0)) - hip
    flesh('collar', [bone(T(0.6, -1.6, 31.0), T(0.6, 1.6, 31.0), 3.9, 3.9)], M['cuff'], 0.45, 1)
    skin.append(egg(T(2.6, 0, 31.4), (3.0, 3.0, 3.4)))
    M['kit'] = striped(lat, T(0, 0, 20))
    flesh('shirt', shirt, M['kit'], 0.7, 4)

    # ---- head: he looks where his face points, whatever his body is doing
    neck = T(0.4, 0, 33); base = T(0, 0, 28)
    skin.append(bone(base, neck + (neck - base) * 0.4, 3.5, 3.4))
    c = T(1.6, 0, 43.6)
    F = lambda *p: (whole(turn(turn(hip + V(*p) * HEAD, hip, Z, twist * 0.4 + look), hip, Y, lean * 0.45 + nod)) - hip) + c
    fx, fy, fz = (F(*e) - c for e in ((1, 0, 0), (0, 1, 0), (0, 0, 1)))
    R = np.stack([fx, fy, fz], 1) / HEAD
    E = lambda at, r: egg(F(*at), np.array(r) * HEAD, R)
    head = [E((-0.6, 0, 1.6), (6.6, 5.7, 6.4)), E((1.0, 0, -2.6), (4.9, 4.6, 5.0)), bone(F(2.8, -1.2, -6.0), F(2.8, 1.2, -6.0), 2.5, 2.5), bone(F(5.2, 0, 0.9), F(6.6, 0, -1.6), 0.9, 1.35), bone(F(4.6, -2.7, 1.9), F(4.6, 2.7, 1.9), 1.35, 1.35), E((3.4, -2.8, -2.0), (2.0, 2.0, 1.8)), E((3.4, 2.8, -2.0), (2.0, 2.0, 1.8))]
    for s in (-1, 1): head.append(E((-0.8, s * 5.9, -0.6), (1.5, 0.9, 2.1)))
    flesh('head', head, M['skin'], 0.42, 3)
    flesh('skin', skin, M['skin'], 0.55, 4)
    wide = {'calm': 0.0, 'cheer': 0.5, 'roar': 0}[face]
    for s in (-1, 1):
        if face != 'roar':
            flesh('white', [E((4.75, s * 2.35, 0.1), (1.2, 1.55, 1.15 + wide * 0.5))], M['white'], 0.25, 0)
            flesh('pupil', [E((5.75, s * 2.15 + look * 0.01, 0.05), (0.55, 0.8, 1.05 + wide * 0.4))], M['pupil'], 0.2, 0)
            flesh('brow', [bone(F(5.85, s * 1.0, 2.05 + wide * 1.6), F(4.9, s * 3.9, 2.3 + wide * 1.5), 0.62, 0.5)], M['brow'], 0.25, 0)
        else:
            flesh('lid', [bone(F(5.75, s * 1.2, 0.1), F(4.7, s * 3.6, 0.55), 0.5, 0.45)], M['pupil'], 0.22, 0)
    if face == 'calm': flesh('mouth', [bone(F(5.6, -1.5, -4.5), F(5.6, 1.5, -4.5), 0.45, 0.45), bone(F(5.6, 1.5, -4.5), F(5.2, 2.5, -4.0), 0.4, 0.35)], M['mouth'], 0.2, 0)
    else:
        tall = 1.55 if face == 'cheer' else 2.1
        flesh('mouth', [E((4.7, 0, -5.0), (1.55, 2.7, tall))], M['mouth'], 0.25, 0)
        flesh('teeth', [bone(F(5.95, -1.4, -3.9), F(5.95, 1.4, -3.9), 0.55, 0.55)], M['white'], 0.22, 0)
    # Hair, over the ears and off the brow.
    cap = [E((-1.7, 0, 2.7), (6.7, 6.2, 6.3)), E((-3.4, 0, -0.6), (4.4, 5.3, 5.4)), bone(F(2.6, -3.2, 6.2), F(2.6, 3.2, 6.2), 2.2, 2.2)]
    for s in (-1, 1): cap.append(bone(F(0.6, s * 5.0, 3.0), F(0.9, s * 5.4, -0.6), 1.4, 0.9))
    if hair == 'short':
        for q, y in enumerate((-3.4, -1.2, 1.2, 3.4)): cap.append(bone(F(2.4, y, 6.6), F(5.4, y + 0.7, 5.4 + (q % 2) * 0.8), 1.7, 0.9))
    if hair == 'curls':
        g = np.random.default_rng(4)
        for q in range(46):
            a, b = g.uniform(0, math.tau), g.uniform(-0.25, 1.0); r = math.sqrt(1 - min(1, b * b))
            p = V(-1.8 + 7.0 * r * math.cos(a), 6.6 * r * math.sin(a), 2.6 + 6.8 * b)
            if p[0] > 2.6 and p[2] < 5.2: continue
            cap.append(E(p, (2.1, 2.1, 2.1)))
    if hair in ('mullet', 'flow'):
        for y in (-3.6, -1.2, 1.2, 3.6): cap.append(bone(F(-4.4, y, 0), F(-5.4, y * 0.95, -5.6 - (1.2 if abs(y) < 2 else 0)), 2.4, 1.0))
        for y in (-3.0, 0, 3.0): cap.append(bone(F(1.0, y, 7.6), F(4.6, y * 1.2, 6.2), 2.1, 1.2))
    flesh('hair', cap, M['hair'], 0.42, 2)

    info.update(hands=hands, head=F(0, 0, 0), back=T(-7.5, 0, 21), badge=T(6.8, 5.2, 24.5))
    return info


def trophy():
    """The cabinet's own cup, meant to look like no other: a deep flared bowl, two tall handles, a banded plinth."""
    M = {m: tint(m) for m in ('gold', 'base', 'band', 'mouth')}
    turned = lambda prof, m: lathe(m, prof, M[m], root(), seg=56)
    turned([(0, 0), (11, 0), (11, 3), (9.8, 3.6), (0, 3.6)], 'base'); turned([(0, 3.6), (9.6, 3.6), (9.6, 9.2), (0, 9.2)], 'band')
    turned([(0, 9.2), (9.8, 9.2), (9.8, 10.6), (7.6, 11.6), (0, 11.6)], 'base')
    turned([(0, 11.6), (6.4, 11.6), (3.4, 13.4), (2.0, 16.5), (2.0, 18.5), (3.8, 19.6), (3.8, 20.6), (2.4, 21.8), (5.4, 24), (8.4, 28), (9.8, 33), (10.2, 38), (11.6, 42), (12.6, 43.6), (12.2, 44.6), (10.6, 44), (9.4, 40)], 'gold')
    turned([(0, 41.5), (10.4, 43)], 'base')
    for s in (-1, 1): horn([V(s * 9.4, 0, 27), V(s * 15.6, 0, 27.6), V(s * 18.4, 0, 34), V(s * 16.6, 0, 40.6), V(s * 11.4, 0, 41)], [1.5, 1.5, 1.6, 1.5, 1.5], M['gold'])
    star = [(math.sin(i * math.pi / 5) * (4.4 if i % 2 == 0 else 2.0), math.cos(i * math.pi / 5) * (4.4 if i % 2 == 0 else 2.0)) for i in range(10)]
    blade([(v, u) for u, v in star], 0.6, M['base'], V(0, -10.4, 33.5), V(0, 0.18, 1), V(1, 0, 0))
    o = V(0, 0, 0); return dict(hands=[o, o], head=o, back=o, badge=o)


def take(name, pose, angle, scale, **who):
    """Photograph a pose. `angle` is `rig.ts`'s: degrees clockwise from facing away from us."""
    s = reset(samples=1)
    s.render.film_transparent = True
    s.view_settings.view_transform = 'Raw'
    fresh(); info = footballer(pose, **who) if pose else trophy(); pose = pose or {}
    r = root(); r.rotation_euler = (0, 0, math.radians(90 - angle))
    cam = camera(W / scale, W * SUB, H * SUB, tilt=math.radians(TILT), foot=0)
    bpy.context.view_layer.update()
    deps = bpy.context.evaluated_depsgraph_get()
    low = min(float(np.min(np.array([o.matrix_world @ v.co for v in o.evaluated_get(deps).data.vertices])[:, 2])) for o in bpy.data.objects if o.type == 'MESH')
    r.location.z = -low + pose.get('lift', 0)
    cam.location -= Vector((0, math.sin(math.radians(TILT)), math.cos(math.radians(TILT)))) * ((H - AY) / scale)
    s.cycles.pixel_filter_type = 'BOX'; s.cycles.filter_width = 0.01
    s.render.image_settings.color_depth = '16'
    path = os.path.join(OUT, name)
    shoot(path + '-id.png')
    # How far off everything is, for the lines where one limb passes in front of another.
    far = bpy.data.materials.new('far'); far.use_nodes = True; t = far.node_tree; t.nodes.clear()
    e, o_, c, mr = (t.nodes.new(n) for n in ('ShaderNodeEmission', 'ShaderNodeOutputMaterial', 'ShaderNodeCameraData', 'ShaderNodeMapRange'))
    mr.inputs[1].default_value, mr.inputs[2].default_value = 100, 300
    t.links.new(c.outputs['View Z Depth'], mr.inputs[0]); t.links.new(mr.outputs[0], e.inputs[0]); t.links.new(e.outputs[0], o_.inputs[0])
    dress = lambda m: [(o.data.materials.clear(), o.data.materials.append(m)) for o in bpy.data.objects if o.type == 'MESH']
    dress(far); shoot(path + '-far.png')
    # The same again in white plaster under one sun, high and to the left.
    plaster = material('plaster', (0.8, 0.8, 0.8), 1.0)
    dress(plaster)
    world((1, 1, 1), (0.55, 0.55, 0.55), 0.42); sun('key', (0.62, 0.62, -0.72), 2.6, 0.05)
    s.cycles.samples = 12; s.cycles.use_denoising = True
    shoot(path + '-light.png')
    s.render.image_settings.color_depth = '8'
    bpy.context.view_layer.update()
    view = cam.matrix_world.inverted()
    def px(p):
        q = view @ (r.matrix_world @ Vector(p)); return [round((q.x * scale) + W / 2 - AX, 1), round(-(q.y * scale) + H / 2 - AY, 1)]
    return dict(hands=[px(h) for h in info['hands']], head=px(info['head']), back=px(info['back']), badge=px(info['badge']))


def pixels(path):
    img = bpy.data.images.load(path); img.colorspace_settings.name = 'Non-Color'
    a = np.empty(img.size[0] * img.size[1] * 4, 'f4'); img.pixels.foreach_get(a)
    a = a.reshape(img.size[1], img.size[0], 4)[::-1].copy(); bpy.data.images.remove(img)
    return a


def flatten(name):
    """Material and tone for every pixel of the framebuffer, from the two photographs."""
    a, b = pixels(os.path.join(OUT, name + '-id.png')), pixels(os.path.join(OUT, name + '-light.png'))
    ids = np.where(a[..., 3] > 0.5, np.rint(a[..., 0] * 32), 0).astype(int)
    lit = np.where(b[..., 3] > 0.2, b[..., 0] / np.maximum(b[..., 3], 0.2), 0)
    blocks = lambda m: m.reshape(H, SUB, W, SUB).swapaxes(1, 2).reshape(H, W, SUB * SUB)
    I, L = blocks(ids), blocks(lit)
    share = np.stack([(I == k).mean(-1) for k in range(len(MATS))], -1)
    solid_ = share[..., 0] < 0.5
    vote = share.copy(); vote[..., 0] = 0
    m = np.where(solid_, vote.argmax(-1), 0)
    for k, need in LOUD.items():
        m = np.where(solid_ & (share[..., ID[k]] >= need), ID[k], m)
    mine = (I == m[..., None]); light = (L * mine).sum(-1) / np.maximum(mine.sum(-1), 1)
    tone = np.ones((H, W), int)
    for k in range(1, len(MATS)):
        at = m == k
        if not at.any(): continue
        tone[at & (light < DARK)] = 0; tone[at & (light > LIGHT)] = 2
    # No lone specks of tone: a pixel unlike all of its like-made neighbours goes with them.
    for _ in range(2):
        for k in range(1, len(MATS)):
            at = m == k
            for t in (0, 2):
                mine = at & (tone == t); n = nd.convolve(mine.astype(int), np.ones((3, 3), int), mode='constant') - mine
                tone[mine & (n < 3)] = 1
    # Whatever is well behind what it touches is drawn dark along that edge: 0 its shadow, 3 the line itself.
    z = pixels(os.path.join(OUT, name + '-far.png')); near = np.where(z[..., 3] > 0.5, 100 + z[..., 0] * 200, 1e4)
    near = blocks(near).min(-1)
    edge = np.full((H, W), 0.0)
    for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
        o = np.roll(near, (dy, dx), (0, 1)); hop = near - o; edge = np.maximum(edge, np.where((o < 9e3) & (near < 9e3), hop, 0))
    soft = np.isin(m, [ID[k] for k in ('white', 'pupil', 'brow', 'mouth', 'hair', 'flash', 'gold', 'base', 'band')])
    tone[(m > 0) & ~soft & (edge > 4)] = 0
    tone[(m > 0) & ~soft & (edge > 9)] = 3
    return m, tone


DARK, LIGHT = 0.42, 0.74
from_legs = lambda *l: [dict(hip=h, knee=k, out=o, toe=t) for h, k, o, t in l]
arm = lambda swing, elbow, out=8, fore=None, open=False: dict(swing=swing, elbow=elbow, out=out, open=open, **({} if fore is None else {'fore': fore}))
P = lambda legs, arms, **k: dict(legs=from_legs(*legs), arms=arms, **k)

# Limbs are given left, then right.
SHOTS = {
    'volleySet': (P([(6, 10, 4, 0), (-12, 24, 4, 10)], [arm(24, 34, 26), arm(-20, 36, 28)], lean=8), 104, 1.1, dict(hair='mullet')),
    'volleyWind': (P([(14, 24, 4, 0), (-46, 84, 8, 34)], [arm(62, 20, 38), arm(-50, 26, 34)], lean=8, twist=-16), 104, 1.1, dict(hair='mullet')),
    'volleyStrike': (P([(-4, 12, 4, 0), (92, 8, 6, 44)], [arm(70, 16, 44, open=True), arm(-58, 14, 40, open=True)], lean=-24, twist=22, nod=14), 104, 1.1, dict(hair='mullet', face='roar')),
    'volleyLand': (P([(-16, 22, 4, 10), (44, 40, 4, 0)], [arm(-26, 40, 26), arm(40, 40, 28)], lean=4), 104, 1.1, dict(hair='mullet', face='cheer')),
    'ready': (P([(46, 72, 24, 0), (46, 72, 24, 0)], [arm(26, 14, 50, 112, open=True), arm(26, 14, 50, 112, open=True)], lean=20, nod=-8), 180, 0.72, dict(keeper=True)),
    'push': (P([(44, 84, 6, 0), (8, 20, 28, 0)], [arm(158, 14, 14), arm(158, 14, 14)], lean=4, roll=34, nod=0), 180, 0.77, dict(keeper=True)),
    'fly': (P([(26, 56, 4, 20), (-6, 16, 8, 26)], [arm(166, 8, 12), arm(166, 8, 8)], roll=76), 180, 0.77, dict(keeper=True)),
    'down': (P([(30, 50, 4, 20), (4, 18, 6, 26)], [arm(160, 12, 12), arm(166, 8, 8)], roll=90), 180, 0.77, dict(keeper=True)),
    'takerWait': (P([(2, 4, 8, 0), (2, 4, 8, 0)], [arm(-14, 62, 34, -14), arm(-14, 62, 34, -14)], lean=6), 14, 1.02, dict(hair='mullet')),
    'takerLeft': (P([(36, 40, 3, 0), (-26, 44, 3, 24)], [arm(-34, 60, 12), arm(34, 70, 12)], lean=14), 14, 1.02, dict(hair='mullet')),
    'takerRight': (P([(-26, 44, 3, 24), (36, 40, 3, 0)], [arm(34, 70, 12), arm(-34, 60, 12)], lean=14), 14, 1.02, dict(hair='mullet')),
    'takerSwing': (P([(16, 24, 4, 0), (-38, 74, 8, 30)], [arm(40, 24, 56, open=True), arm(-40, 28, 34)], lean=12, twist=-16), 14, 1.02, dict(hair='mullet')),
    'takerStruck': (P([(-6, 10, 2, 16), (58, 10, 34, 36)], [arm(24, 18, 70, open=True), arm(-40, 20, 40, open=True)], lean=-6, roll=8, twist=18), 14, 1.02, dict(hair='mullet')),
    'takerWatch': (P([(6, 8, 7, 0), (-8, 12, 7, 0)], [arm(6, 22, 14), arm(-6, 26, 14)], lean=2), 14, 1.02, dict(hair='mullet')),
    'takerJoy': (P([(-10, 20, 8, 10), (28, 66, 8, 10)], [arm(168, 6, 26), arm(168, 6, 26)], lean=-4, lift=5), 0, 1.02, dict(hair='mullet')),
    'takerSorry': (P([(2, 4, 8, 0), (2, 4, 8, 0)], [arm(150, 118, -40, -44, open=True), arm(150, 118, -40, -44, open=True)], lean=16, nod=26), 0, 1.02, dict(hair='mullet')),
    'cheer0': (P([(-12, 22, 8, 16), (34, 74, 10, 16)], [arm(170, 6, 24), arm(170, 6, 24)], lean=-3), 172, 0.84, dict(face='cheer')),
    'cheer1': (P([(18, 28, 14, 0), (-14, 16, 12, 6)], [arm(26, 116, 24, 10), arm(172, 6, 10)], roll=-5), 164, 0.84, dict(face='roar', hair='curls')),
    'cheer2': (P([(38, 60, 4, 0), (-24, 34, 6, 20)], [arm(6, 6, 82, open=True), arm(6, 6, 96, open=True)], lean=8, roll=10), 200, 0.84, dict(face='cheer', hair='mullet')),
    'cheer3': (P([(8, 14, 18, 0), (8, 14, 18, 0)], [arm(4, 0, 80, 172), arm(4, 0, 80, 172)], lean=2), 180, 0.84, dict(face='cheer', hair='curls')),
    'lift': (P([(3, 6, 9, 0), (3, 6, 9, 0)], [arm(172, 4, 2, -2), arm(172, 4, 2, -2)], nod=-6), 180, 0.84, dict(face='cheer', hair='curls')),
    'cup': (None, 90, 0.8, {}),
    'sit0': (P([(0, 0, 4, 0), (0, 0, 4, 0)], [arm(-4, 14, 10), arm(-4, 14, 10)], lift=-52), 180, 1.72, dict()),
    'sit1': (P([(0, 0, 4, 0), (0, 0, 4, 0)], [arm(-4, 14, 10), arm(-4, 14, 10)], lift=-52), 180, 1.72, dict(hair='curls')),
    'sit2': (P([(0, 0, 4, 0), (0, 0, 4, 0)], [arm(-4, 14, 10), arm(-4, 14, 10)], lift=-52), 180, 1.72, dict(hair='mullet')),
}

CODE = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'


def write():
    """Every figure as runs of pixels: a letter for what it is, a letter for how many."""
    import json
    got = {n: (np.load(os.path.join(OUT, n + '.npz')), json.load(open(os.path.join(OUT, n + '.json')))) for n in SHOTS}
    inks = sorted({int(v) for z, _ in got.values() for v in np.unique(z['m'] * 4 + z['t'] * (z['m'] > 0))})
    assert len(inks) <= 64
    code = {v: CODE[i] for i, v in enumerate(inks)}
    out, size = [], 0
    for n, (z, info) in got.items():
        v = z['m'] * 4 + z['t'] * (z['m'] > 0)
        ys, xs = np.nonzero(v); y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
        flat = v[y0:y1, x0:x1].ravel(); cuts = np.flatnonzero(np.diff(flat)) + 1
        runs = ''
        for part in np.split(flat, cuts):
            left = len(part)
            while left: k = min(64, left); runs += code[int(part[0])] + CODE[k - 1]; left -= k
        size += len(runs); q = lambda p: f'[{round(p[0])}, {round(p[1])}]'
        out.append(f"  {n}: {{ x: {x0 - AX}, y: {y0 - AY}, w: {x1 - x0}, h: {y1 - y0}, hands: [{', '.join(q(h) for h in info['hands'])}], head: {q(info['head'])}, back: {q(info['back'])}, badge: {q(info['badge'])}, runs: '{runs}' }}")
    names = ', '.join(f"'{m}'" for m in MATS)
    with open(os.path.join(HERE, '../../src/games/football/closeups.ts'), 'w') as f:
        f.write(f'''/**
 * The close-ups' pixels: a modelled footballer, brought down to what each pixel
 * is made of and how much light it has. Written by
 * `scripts/arcade/footballers.py`; run that rather than editing this.
 */
export const MATERIALS = [{names}] as const;
/** What each letter stands for: material times four, plus tone (0 shadow, 1 plain, 2 light, 3 line). */
export const INKS = [{', '.join(map(str, inks))}] as const;

export interface Closeup {{
  /** The box he fills, measured from the spot between his feet. */
  x: number;
  y: number;
  w: number;
  h: number;
  hands: readonly (readonly [number, number])[];
  head: readonly [number, number];
  back: readonly [number, number];
  badge: readonly [number, number];
  /** Pairs of letters: an ink, and how many pixels of it. */
  runs: string;
}}

export const CLOSEUPS = {{
{(',' + chr(10)).join(out)}
}} as const satisfies Record<string, Closeup>;
''')
    print(len(got), 'figures', size // 1024, 'KB', flush=True)


if __name__ == '__main__':
    import json
    for name in [n for n in sys.argv[2:] if n != 'pack'] or (SHOTS if 'pack' not in sys.argv else []):
        pose, angle, scale, who = SHOTS[name]
        info = take(name, pose, angle, scale, **who)
        m, t = flatten(name)
        np.savez_compressed(os.path.join(OUT, name + '.npz'), m=m, t=t)
        json.dump(info, open(os.path.join(OUT, name + '.json'), 'w'))
    if len(sys.argv) == 2 or 'pack' in sys.argv: write()
