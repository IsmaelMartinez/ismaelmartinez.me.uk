"""Draws CALCIO '90's close-ups: a footballer with a real body, dressed, posed and brought down to flat pixels.

Not in CI. Needs `pip install bpy numpy pillow scipy`, and fetches MakeHuman's body (CC0) the first time:

    python3 scripts/arcade/footballers.py <out dir> [name ...]    every figure and closeups.ts, or only the ones named
    python3 scripts/arcade/footballers.py <out dir> pack          closeups.ts from the figures already there

The man is `human.py`'s, down to the joints of his fingers. His shirt and shorts are cut from his skin, let out, and
fall on him as cloth in every pose. Four pictures are taken of each: which piece every point is of, where on that piece
it was before he moved, how much light it gets and how far off it is. What a pixel is made of (a lip, a cuff, the
stripe on a boot) is worked out from the first two in `made_of`, so a detail is a line there and never a drawing. They
are brought together at the framebuffer's own resolution as material and tone, and the game puts the colours on.
A posture is written as `rig.ts` writes one: degrees forward of hanging straight down.
"""
import math
import os
import subprocess
import sys
import time
import numpy as np
import bpy
import pickle
from scipy import ndimage as nd
from scipy.sparse import coo_matrix, csr_matrix, diags
from scipy.spatial import cKDTree
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, '..', 'critters')]
from stage import *
from body import *
from human import Man, pose as bones_of, spin

OUT = sys.argv[1]
os.makedirs(OUT, exist_ok=True)
SUB = 6
CLOCK = time.time()
def tick(what):
    if os.environ.get('TICKS'): print(f'{time.time() - CLOCK:6.1f}', what, file=sys.stderr, flush=True)
W, H, AX, AY = 200, 176, 100, 148
TILT = 9
# A posture's lengths are in the units the figures were first drawn in, 104 to a man.
UNIT = 104 / 1.80
MATS = ['none', 'kit', 'stripe', 'trim', 'skin', 'hair', 'sock', 'boot', 'flash', 'hand', 'sleeve', 'white', 'pupil', 'brow', 'mouth', 'cuff', 'lip', 'gold', 'base', 'band', 'sole', 'teeth']
ID = {m: i for i, m in enumerate(MATS)}
# Small things that must not be voted away by what is round them, and the share of a pixel they need.
LOUD = {'brow': 0.34, 'white': 0.24, 'pupil': 0.26, 'mouth': 0.34, 'teeth': 0.45, 'lip': 0.42, 'flash': 0.42}
PIECES = ['none', 'body', 'eye', 'teeth', 'shirt', 'shorts', 'sock', 'boot', 'hair', 'glove', 'gold', 'base', 'band']

SHAPE = {'macrodetails/caucasian-male-young': 1, 'macrodetails/universal-male-young-maxmuscle-averageweight': 0.8, 'macrodetails/universal-male-young-averagemuscle-averageweight': 0.2}
FACES = {
    'calm': {'mouth-corner-puller': 0.25},
    'cheer': {'mouth-open': 0.75, 'mouth-corner-puller': 0.9, 'eyebrows-*-up': 0.5},
    'effort': {'mouth-open': 0.35, 'eyebrows-*-down': 0.6},
    'roar': {'mouth-open': 1.0, 'mouth-retraction': 0.5, 'eye-*-slit': 0.3, 'eyebrows-*-down': 0.5, 'nose-compression': 0.5},
}
step = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
bump = lambda v, at, wide: np.exp(-((v - at) / wide) ** 2)


def used(faces, *rows):
    """Only the corners some face stands on: the body carries helpers nobody sees, and they would be taken for his feet."""
    ids = np.unique(np.concatenate(faces)); back = np.zeros(ids.max() + 1, int); back[ids] = np.arange(len(ids))
    return [[int(back[i]) for i in f] for f in faces], *(np.asarray(q)[ids] for q in rows)


def add(name, verts, faces, mat=None, smooth=True):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in verts], [], [tuple(int(i) for i in f) for f in faces])
    if mat: me.materials.append(mat)
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    me.polygons.foreach_set('use_smooth', [smooth] * len(me.polygons))
    return o


def corners(o):
    a = np.empty(len(o.data.vertices) * 3); o.data.vertices.foreach_get('co', a); return a.reshape(-1, 3)


def normals(o):
    a = np.empty(len(o.data.vertices) * 3); o.data.vertices.foreach_get('normal', a); return a.reshape(-1, 3)


def settle(o):
    dg = bpy.context.evaluated_depsgraph_get(); m = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); o.data = m


def relax(o, rounds, where=None):
    """Evens a surface out, its edges and whatever is not asked for left where they are."""
    n = len(o.data.vertices); e = np.empty(len(o.data.edges) * 2, int); o.data.edges.foreach_get('vertices', e); e = e.reshape(-1, 2)
    loops = np.empty(len(o.data.loops), int); o.data.loops.foreach_get('edge_index', loops); rim = e[np.bincount(loops, minlength=len(e)) == 1]
    A = coo_matrix((np.ones(2 * len(e)), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(n, n)).tocsr(); A = diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A
    p = corners(o); free = np.ones(n, bool); free[rim.ravel()] = False
    if where is not None: free &= where(p)
    for _ in range(rounds): p[free] = 0.5 * (p + A @ p)[free]
    o.data.vertices.foreach_set('co', p.ravel()); o.data.update()


class Dressed:
    """The man and everything he wears, standing at rest: corners, faces and what each goes with."""

    def __init__(self, keeper, hair):
        m = self.man = Man(SHAPE, hand=1.3 if keeper else 1.15, head=1.16)
        self.keeper = keeper
        P, W_ = m.P, m.W
        along = lambda a, b, p: ((p - m.start[a]) @ (m.start[b] - m.start[a])) / np.sum((m.start[b] - m.start[a]) ** 2)
        ends = lambda a, b, bone, p, w: np.max([np.where(w[:, [m.col[c] for c in m.family(f'{bone}.{s}')]].sum(1) > 0.5, along(f'{a}.{s}', f'{b}.{s}', p), -9) for s in 'LR'], 0)
        upper, fore = ends('upperarm01', 'lowerarm01', 'upperarm01', P, W_), ends('lowerarm01', 'wrist', 'lowerarm01', P, W_)
        thigh, shin = ends('upperleg01', 'lowerleg01', 'upperleg01', P, W_), ends('lowerleg01', 'foot', 'lowerleg01', P, W_)
        limbed = np.maximum(upper, fore) > -9
        self.near = cKDTree(P[m.skin])
        body = m.parts['body']; self.pieces = []
        sleeve, leg, belt = 0.98 if keeper else 0.66, 0.5, m.start['upperleg01.L'][2] + 0.085
        self.belt = belt; self.neck = m.start['neck01']; tick('man')
        neck = m.start['neck01']
        cut = lambda keep: [f for f in body if all(keep[i] for i in f)]

        def cloth(name, keep, loose, pin, rounds, soft=0):
            fs = cut(keep); ids = np.unique(np.concatenate(fs)); back = {int(i): n for n, i in enumerate(ids)}
            o = add(name, P[ids], [[back[int(i)] for i in f] for f in fs])
            d = o.modifiers.new('s', 'SUBSURF'); d.levels = d.render_levels = 1; settle(o)
            relax(o, rounds)
            if soft: relax(o, soft, lambda c: (np.abs(c[:, 1]) < 0.17) & (belt < c[:, 2]) & (c[:, 2] < neck[2] - 0.09))
            p = corners(o); p = p + normals(o) * loose(p, self.weigh(p))[:, None]
            tick(name); self.pieces.append(dict(name=name, rest=p, faces=[tuple(f.vertices) for f in o.data.polygons], W=self.weigh(p, 12), pin=pin(p)))
        sl = lambda p, w: ends('upperarm01', 'lowerarm01', 'upperarm01', p, w); fl = lambda p, w: ends('lowerarm01', 'wrist', 'lowerarm01', p, w); tl = lambda p, w: ends('upperleg01', 'lowerleg01', 'upperleg01', p, w)
        torso = ~limbed & (thigh < 0.12) & (P[:, 2] > belt - 0.05) & (P[:, 2] < self.brim(P))
        cloth('shirt', torso | (limbed & (upper < sleeve if not keeper else fore < sleeve)),
              lambda p, w: 0.016 + 0.016 * bump(p[:, 2], belt + 0.09, 0.08) - 0.008 * step(belt + 0.03, belt - 0.02, p[:, 2]) + (0.004 if keeper else 0.02 * step(0.2, 0.66, sl(p, w))) - 0.006 * step(self.brim(p) - 0.05, self.brim(p), p[:, 2]) * (np.abs(p[:, 1]) < 0.1),
              lambda p: np.maximum.reduce([step(belt + 0.012, belt - 0.012, p[:, 2]) * (np.abs(p[:, 1]) < 0.24), step(self.brim(p) - 0.03, self.brim(p) - 0.012, p[:, 2]) * (np.abs(p[:, 1]) < 0.1)] + ([step(0.86, 0.93, fl(p, self.weigh(p)))] if keeper else [])), 10, 80)
        cloth('shorts', (np.maximum(thigh, shin) < leg) & (P[:, 2] < belt + 0.012) & ~limbed,
              lambda p, w: 0.018 + 0.026 * step(0.05, leg, tl(p, w)) - 0.004 * step(belt - 0.03, belt, p[:, 2]), lambda p: step(belt - 0.03, belt - 0.012, p[:, 2]), 24)
        # Socks turned over below the knee, and boots that are one skin over the toes.
        knee, ankle = m.start['lowerleg01.L'][2], m.start['foot.L'][2]
        self.sock = knee - 0.075
        self.stiff('sock', cut((P[:, 2] < self.sock) & (P[:, 2] > ankle - 0.03) & (thigh > -9)), lambda p: 0.005 + 0.006 * step(self.sock - 0.062, self.sock - 0.055, p[:, 2]))
        self.boot(cut((P[:, 2] < ankle + 0.028) & (thigh > -9)), ankle)
        if keeper: self.stiff('glove', cut(fore > 0.9), lambda p: 0.006 + 0 * p[:, 0], 2)
        self.hair(hair)
        # Only the skin that shows is drawn, but cloth falls on all of it.
        bare = (~limbed & (P[:, 2] > self.brim(P) - 0.05) & (thigh < 0)) | (limbed & (fore > 0.9 if keeper else upper > sleeve - 0.25)) | ((thigh > 0.25) & (P[:, 2] > self.sock - 0.03))
        if keeper: bare &= ~(limbed & (fore > 0.95))
        self.bare = [f for f in body if all(bare[i] for i in f)]

    def brim(self, q):
        """How high the shirt comes, all round the neck."""
        neck = self.neck
        return neck[2] - 0.012 - 0.055 * bump(q[:, 1], 0, 0.045) * (q[:, 0] > neck[0]) + 0.35 * (neck[0] - q[:, 0]) * (q[:, 0] < neck[0]) + 0.35 * np.maximum(0, np.abs(q[:, 1]) - 0.06)

    def weigh(self, p, k=4):
        d, i = self.near.query(p, k=k); w = 1 / np.maximum(d, 1e-4) ** 2; w /= w.sum(1, keepdims=True)
        return np.einsum('ij,ijk->ik', w, self.man.W[self.man.skin[i]])

    def stiff(self, name, fs, out, levels=2):
        ids = np.unique(np.concatenate(fs)); back = {int(i): n for n, i in enumerate(ids)}
        o = add(name, self.man.P[ids], [[back[int(i)] for i in f] for f in fs])
        d = o.modifiers.new('s', 'SUBSURF'); d.levels = d.render_levels = levels; settle(o); p = corners(o); p = p + normals(o) * out(p)[:, None]
        self.pieces.append(dict(name=name, rest=p, faces=[tuple(f.vertices) for f in o.data.polygons], W=self.weigh(p)))

    def boot(self, fs, ankle):
        ids = np.unique(np.concatenate(fs)); back = {int(i): n for n, i in enumerate(ids)}
        o = add('boot', self.man.P[ids], [[back[int(i)] for i in f] for f in fs])
        d = o.modifiers.new('t', 'SOLIDIFY'); d.thickness, d.offset = 0.012, 1; settle(o)
        d = o.modifiers.new('r', 'REMESH'); d.mode, d.voxel_size = 'VOXEL', 0.007; settle(o); relax(o, 14)
        p = corners(o); p = p + normals(o) * 0.006; p[:, 2] = np.maximum(p[:, 2], -0.004)
        self.pieces.append(dict(name='boot', rest=p, faces=[tuple(f.vertices) for f in o.data.polygons], W=self.weigh(p)))

    def hair(self, style):
        """A scalp let out into locks: how long they are, where they lie and how rough they are is the style."""
        m = self.man; P = m.P; skull = m.skin[m.going('head')[m.skin] > 0.5]
        eye = P[np.unique(np.concatenate(m.parts['helper-l-eye']))].mean(0); top = P[skull, 2].max(); behind = P[skull, 0].min(); brow = P[skull, 0].max() - 0.02
        c = self.crown = np.array([(behind + brow) / 2 - 0.005, 0, top - 0.095]); self.eye = eye
        def line(q):
            """How far inside the hair a place on the head is: over the brow, round the ear, down to the nape."""
            f = (q[:, 0] - behind) / (brow - behind); side = np.abs(q[:, 1])
            front = eye[2] + 0.062 - 0.016 * step(0.03, 0.06, side)
            low = np.where(f > 0.62, front + (0.84 - np.minimum(f, 0.84)) / 0.22 * (eye[2] - 0.006 - front) * step(0.045, 0.065, side), eye[2] - 0.006)
            low = np.where(f < 0.44, eye[2] - 0.075, low); low = np.where((f >= 0.44) & (f <= 0.62), eye[2] + 0.012, low)
            return q[:, 2] - low
        inside = line(P); on = m.going('head') > 0.4; fs = [f for f in m.parts['body'] if all(on[i] for i in f) and np.mean(inside[f]) > 0]
        wide = np.abs(P[skull][np.abs(P[skull, 2] - eye[2] - 0.05) < 0.01, 1]).max()
        fs = [f for f in fs if not any(abs(P[i, 1]) > wide + 0.004 and P[i, 2] < eye[2] + 0.03 for i in f)]
        ids = np.unique(np.concatenate(fs)); back = {int(i): n for n, i in enumerate(ids)}
        o = add('hair', P[ids], [[back[int(i)] for i in f] for f in fs])
        d = o.modifiers.new('s', 'SUBSURF'); d.levels = d.render_levels = 3; settle(o); relax(o, 6)
        p = corners(o); n = p - c; n /= np.linalg.norm(n, axis=1, keepdims=True); deep = step(-0.002, 0.03, line(p))
        g = np.random.default_rng(7); a = np.arctan2(p[:, 1], p[:, 0] - c[0]); up_ = step(0.0, 0.07, p[:, 2] - c[2])
        if style == 'curls':
            seeds = g.normal(size=(150, 3)); seeds /= np.linalg.norm(seeds, axis=1, keepdims=True)
            far = np.sort(np.linalg.norm(n[:, None] - seeds[None], axis=2), axis=1); long = 0.03 + 0.016 * up_ + 0.017 * np.clip((far[:, 1] - far[:, 0]) / 0.16, 0, 1)
        else:
            # Locks run back from a parting on his left, breaking up towards their ends.
            across = p[:, 1] * 60 + 7 * p[:, 0] + 1.1 * np.sin(p[:, 0] * 55) if style == 'short' else p[:, 1] * 52 - 10 * np.abs(p[:, 0] - c[0])
            low = 1 - up_; across = across * up_ + low * a * 9
            lock = np.abs(np.sin(across)) ** 0.7
            long = {'short': 0.009 + 0.012 * up_, 'mullet': 0.013 + 0.012 * up_, 'flow': 0.02 + 0.018 * up_}[style] + 0.017 * lock
            long += 0.006 * bump(p[:, 0], brow - 0.03, 0.03) * up_
        p = p + n * (long * deep)[:, None]
        if style in ('mullet', 'flow'):
            tail_ = step(eye[2] + 0.01, eye[2] - 0.07, p[:, 2]) * step(c[0] + 0.0, c[0] - 0.05, p[:, 0])
            p[:, 1] *= 1 - 0.34 * tail_; p[:, 0] -= tail_ * (0.012 + 0.012 * np.abs(np.sin(p[:, 1] * 75))); p[:, 2] -= tail_ * (0.03 + 0.036 * np.abs(np.sin(p[:, 1] * 75 + 0.7)))
        W_ = np.zeros((len(p), m.W.shape[1])); W_[:, m.col['head']] = 1
        self.pieces.append(dict(name='hair', rest=p, faces=[tuple(f.vertices) for f in o.data.polygons], W=W_, thick=0.006))


def dressed(keeper, hair):
    """The same man is wanted for one posture after another, so he is kept for as long as this file stays as it is."""
    age = max(os.path.getmtime(os.path.join(HERE, f)) for f in ('footballers.py', 'human.py')); at = os.path.join(OUT, f"man-{'keeper' if keeper else hair}.pickle")
    if not os.path.exists(at) or os.path.getmtime(at) < age:
        d = Dressed(keeper, hair); d.near = None
        for q in d.pieces: q['W'] = csr_matrix(q['W'].astype('f4'))
        with open(at + str(os.getpid()), 'wb') as f: pickle.dump(d, f)
        os.replace(at + str(os.getpid()), at)
    with open(at, 'rb') as f: return pickle.load(f)


def dress(p, look):
    """The man in a posture, his clothes fallen on him: a list of pieces to photograph, and where a few places on him are."""
    d = dressed(look.get('keeper', False), look.get('hair', 'short')); m = d.man
    tick('dressed'); frames = bones_of(m, p); R, T = frames
    body = m.carry(m.P + m.face(FACES[look.get('face', 'calm')]), m.W, frames)
    for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
    under = add('under', body, m.parts['body']); under.modifiers.new('c', 'COLLISION')
    under.collision.thickness_outer = 0.004; under.collision.cloth_friction = 14
    out = [('body', m.P, body, d.bare), *[(k, m.P, body, f) for k, f in (('eye', m.parts['helper-l-eye'] + m.parts['helper-r-eye']), ('teeth', m.parts['helper-upper-teeth'] + m.parts['helper-lower-teeth']))]]
    scene = bpy.context.scene; scene.frame_start, scene.frame_end = 1, 30
    for q in d.pieces:
        at = m.carry(q['rest'], q['W'].toarray(), frames)
        if 'pin' in q:
            o = add(q['name'], at, q['faces']); vg = o.vertex_groups.new(name='pin')
            for i in np.nonzero(q['pin'] > 0.02)[0]: vg.add([int(i)], float(q['pin'][i]), 'REPLACE')
            c = o.modifiers.new('cloth', 'CLOTH'); s = c.settings
            s.quality, s.mass, s.air_damping = 5, 0.3, 3
            s.tension_stiffness = s.compression_stiffness = 22; s.shear_stiffness = 9; s.bending_stiffness = 0.35
            s.vertex_group_mass, s.pin_stiffness = 'pin', 1; s.shrink_min = s.shrink_max = -0.05
            c.collision_settings.distance_min = 0.004; c.collision_settings.collision_quality = 2; c.point_cache.frame_end = 30
            for f in range(1, 29): scene.frame_set(f)
            settle(o); relax(o, 1); at = corners(o); bpy.data.objects.remove(o, do_unlink=True); scene.frame_set(1); tick(f"{q['name']} {len(at)}")
        out.append((q['name'], q['rest'], at, q['faces']))
    spot = lambda b, q: R[b] @ np.asarray(q, float) + T[b]
    chest = m.start['spine01']
    info = dict(hands=[spot(f'finger3-1.{s}', (m.start[f'finger3-1.{s}'] + m.start[f'finger3-2.{s}']) / 2) for s in 'LR'], head=spot('head', d.crown), back=spot('spine01', chest + [-0.12, 0, -0.1]), badge=spot('spine01', chest + [0.13, 0.085, -0.085]))
    return d, out, info


def made_of(d, piece, at):
    """What every point is, from the piece it is of and where on that piece it was before he moved."""
    x, y, z = at[..., 0], at[..., 1], at[..., 2]; side = np.abs(y); m = np.zeros(piece.shape, int)
    on = lambda name: piece == PIECES.index(name)
    man, eye = d.man, d.eye; lips = (man.start['oris05'] + man.start['oris01']) / 2
    m[on('body')] = ID['skin']
    arm_ = on('body') & (side > 0.24) & (z < 1.4) & (z > 0.8)
    wrist = man.start['wrist.L']
    m[arm_] = ID['sleeve']; m[arm_ & (x > wrist[0] - 0.005) & (z < wrist[2] + 0.02)] = ID['hand']
    face = on('body') & (z > lips[2] - 0.08) & (x > eye[0] - 0.045)
    from_eye = np.sqrt((x - eye[0]) ** 2 + (side - eye[1]) ** 2 + (z - eye[2]) ** 2)
    m[face & (from_eye < d.ball * 1.2) & (z > eye[2] + 0.003)] = ID['brow']
    arch = eye[2] + 0.0245 + 0.004 * bump(side, eye[1] + 0.006, 0.014) - 0.004 * step(eye[1] + 0.01, eye[1] + 0.028, side)
    m[face & (np.abs(z - arch) < 0.0048 - 0.0025 * step(eye[1], eye[1] + 0.03, side)) & (side > 0.013) & (side < eye[1] + 0.025)] = ID['brow']
    m[face & (side < 0.027 - np.abs(z - lips[2]) * 0.7) & (z < lips[2] + 0.009) & (z > lips[2] - 0.012) & (x > lips[0] - 0.03)] = ID['lip']
    m[on('body') & (side < 0.034) & (np.abs(z - lips[2]) < 0.05) & (x < d.lipped - 0.024 - 24 * y * y) & (x > d.lipped - 0.17)] = ID['mouth']
    m[on('teeth')] = ID['teeth']
    m[on('eye')] = ID['white']; m[on('eye') & (np.hypot(side - eye[1], z - eye[2]) < d.ball * 0.46)] = ID['pupil']
    m[on('hair')] = ID['hair']
    shirt = on('shirt'); m[shirt] = ID['kit']
    m[shirt & (np.cos(y * UNIT * math.pi / 3.6) < 0) & (side < 0.2)] = ID['stripe']
    flat_ = np.stack([x.ravel(), y.ravel(), z.ravel()], 1)
    m[shirt & (z > d.brim(flat_).reshape(z.shape) - 0.024) & (side < 0.12)] = ID['cuff']
    shoulder, elbow = man.start['upperarm01.L'], man.start['lowerarm01.L']
    reach = lambda a, b: ((x - a[0]) * (b[0] - a[0]) + (side - a[1]) * (b[1] - a[1]) + (z - a[2]) * (b[2] - a[2])) / np.sum((b - a) ** 2)
    if d.keeper: m[shirt & (side > 0.3) & (reach(elbow, wrist) > 0.86)] = ID['cuff']
    else: m[shirt & (side > 0.24) & (reach(shoulder, elbow) > 0.56)] = ID['cuff']
    shorts = on('shorts'); m[shorts] = ID['trim']
    m[on('sock')] = ID['sock']; m[on('sock') & (z > d.sock - 0.055)] = ID['cuff']
    boot = on('boot'); foot = man.start['foot.L']; toe = x - foot[0]
    m[boot] = ID['boot']; m[boot & (z < 0.012)] = ID['sole']
    # Six studs under each boot, for whoever is running away from us.
    for along, out in ((0.115, 0.026), (0.065, 0.03), (-0.045, 0.022)): m[boot & (z < 0.012) & (np.hypot(toe - along, np.abs(side - foot[1]) - out) < 0.0105)] = ID['flash']
    lean_ = toe + (z - 0.03) * 0.5
    m[boot & (z > 0.018) & (z < 0.07) & ((np.abs(lean_ - 0.045) < 0.009) | (np.abs(lean_ - 0.085) < 0.009))] = ID['flash']
    m[on('glove')] = ID['hand']; m[on('glove') & (reach(elbow, wrist) > 0) & (reach(elbow, wrist) < 1.06)] = ID['band']
    for k in ('gold', 'base', 'band'): m[on(k)] = ID[k]
    return m


def trophy():
    """The cabinet's own cup, meant to look like no other: a deep flared bowl, two tall handles, a banded plinth."""
    M = {m: material(m, (0.5, 0.5, 0.5)) for m in ('gold', 'base', 'band')}
    turned = lambda prof, m: lathe(m, prof, M[m], root(), seg=56)
    turned([(0, 0), (11, 0), (11, 3), (9.8, 3.6), (0, 3.6)], 'base'); turned([(0, 3.6), (9.6, 3.6), (9.6, 9.2), (0, 9.2)], 'band')
    turned([(0, 9.2), (9.8, 9.2), (9.8, 10.6), (7.6, 11.6), (0, 11.6)], 'base')
    turned([(0, 11.6), (6.4, 11.6), (3.4, 13.4), (2.0, 16.5), (2.0, 18.5), (3.8, 19.6), (3.8, 20.6), (2.4, 21.8), (5.4, 24), (8.4, 28), (9.8, 33), (10.2, 38), (11.6, 42), (12.6, 43.6), (12.2, 44.6), (10.6, 44), (9.4, 40)], 'gold')
    turned([(0, 41.5), (10.4, 43)], 'base')
    for s in (-1, 1): horn([V(s * 9.4, 0, 27), V(s * 15.6, 0, 27.6), V(s * 18.4, 0, 34), V(s * 16.6, 0, 40.6), V(s * 11.4, 0, 41)], [1.5, 1.5, 1.6, 1.5, 1.5], M['gold'])
    star = [(math.sin(i * math.pi / 5) * (4.4 if i % 2 == 0 else 2.0), math.cos(i * math.pi / 5) * (4.4 if i % 2 == 0 else 2.0)) for i in range(10)]
    blade([(v, u) for u, v in star], 0.6, M['base'], V(0, -10.4, 33.5), V(0, 0.18, 1), V(1, 0, 0))
    o = V(0, 0, 0); return dict(hands=[o, o], head=o, back=o, badge=o)


def flat_material(name, build):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; t.nodes.clear()
    e, o = t.nodes.new('ShaderNodeEmission'), t.nodes.new('ShaderNodeOutputMaterial'); t.links.new(e.outputs[0], o.inputs[0]); build(t, e)
    return m


def picture(name):
    tick(name)
    path = os.path.join(OUT, name + '.exr'); bpy.context.scene.render.filepath = path; bpy.ops.render.render(write_still=True)
    img = bpy.data.images.load(path); a = np.empty(img.size[0] * img.size[1] * 4, 'f4'); img.pixels.foreach_get(a)
    a = a.reshape(img.size[1], img.size[0], 4)[::-1].copy(); bpy.data.images.remove(img); os.remove(path)
    return a


def take(name, pose, angle, scale, **look):
    """Photograph a pose. `angle` is `rig.ts`'s: degrees clockwise from facing away from us."""
    s = reset(samples=1)
    s.view_settings.view_transform = 'Raw'
    if 'only' in sys.argv: s.render.threads_mode, s.render.threads = 'FIXED', 1
    zoom = scale * UNIT if pose else scale
    if pose:
        d, pieces, info = dress(pose, look)
        for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
        fresh(); r = root()
        for kind, rest, at, faces in pieces:
            faces, at, rest = used(faces, at, rest); o = add(kind, at, faces); o.parent = r; o['piece'] = PIECES.index(kind)
            c = o.data.color_attributes.new('rest', 'FLOAT_COLOR', 'POINT'); c.data.foreach_set('color', np.hstack([rest + [1, 1, 0], np.ones((len(rest), 1))]).ravel())
            if kind == 'hair': q = o.modifiers.new('t', 'SOLIDIFY'); q.thickness, q.offset = 0.004, 0
            if kind in ('shirt', 'shorts'): q = o.modifiers.new('s', 'SUBSURF'); q.levels = q.render_levels = 1; q = o.modifiers.new('t', 'SOLIDIFY'); q.thickness, q.offset = 0.004, 0
            if kind == 'body': q = o.modifiers.new('s', 'SUBSURF'); q.levels = q.render_levels = 2
        balls = np.unique(np.concatenate(d.man.parts['helper-l-eye'])); d.ball = np.linalg.norm(d.man.P[balls] - d.eye, axis=1).max()
        front = d.man.P[d.man.skin]; lips = d.man.start['oris05']; d.lipped = front[(np.abs(front[:, 1]) < 0.01) & (np.abs(front[:, 2] - lips[2]) < 0.012), 0].max()
    else:
        d = None; fresh(); info = trophy(); r = root()
        for o in bpy.data.objects:
            if o.type == 'MESH': o['piece'] = PIECES.index(o.name.split('.')[0]) if o.name.split('.')[0] in PIECES else PIECES.index(o.data.materials[0].name)
    r.rotation_euler = (0, 0, math.radians(90 - angle))
    cam = camera(W / zoom, W * SUB, H * SUB, tilt=math.radians(TILT), foot=0)
    bpy.context.view_layer.update()
    deps = bpy.context.evaluated_depsgraph_get(); objs = [o for o in bpy.data.objects if o.type == 'MESH']
    low = min(float(np.min(np.array([o.matrix_world @ v.co for v in o.evaluated_get(deps).data.vertices])[:, 2])) for o in objs)
    r.location.z = -low + (pose or {}).get('lift', 0) / (UNIT if pose else 1)
    cam.location -= Vector((0, math.sin(math.radians(TILT)), math.cos(math.radians(TILT)))) * ((H - AY) / zoom)
    s.cycles.pixel_filter_type = 'BOX'; s.cycles.filter_width = 0.01
    s.render.image_settings.file_format = 'OPEN_EXR'; s.render.image_settings.color_depth = '32'; s.render.image_settings.color_mode = 'RGBA'
    # Everything put in one material after another, and a picture taken of each.
    def wear(pick):
        for o in objs: o.data.materials.clear(); o.data.materials.append(pick(o))
    solid_ = {}
    def number(o):
        k = o['piece']
        if k not in solid_: solid_[k] = flat_material(f'n{k}', lambda t, e: setattr(e.inputs[0], 'default_value', (k, 0, 0, 1)))
        return solid_[k]
    wear(number); piece = picture(name + '-id'); piece = np.where(piece[..., 3] > 0.5, np.rint(piece[..., 0]), 0).astype(int)
    if pose:
        def attr(t, e): a = t.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'rest'; t.links.new(a.outputs[0], e.inputs[0])
        rest = flat_material('rest', attr); wear(lambda o: rest); at = picture(name + '-at')[..., :3] - [1, 1, 0]
        what = made_of(d, piece, at); face = (piece == PIECES.index('body')) & (at[..., 2] > d.eye[2] - 0.13)
    else: face = np.zeros(piece.shape, bool); what = np.array([ID.get(p, 0) for p in PIECES])[piece]
    # How far off everything is, for the lines where one limb passes in front of another.
    def deep(t, e): c = t.nodes.new('ShaderNodeCameraData'); t.links.new(c.outputs['View Z Depth'], e.inputs[0])
    far = flat_material('far', deep); wear(lambda o: far); z = picture(name + '-far'); z = np.where(z[..., 3] > 0.5, z[..., 0] * (UNIT if pose else 1), 1e4)
    # The same again in white plaster under one sun, high and to the left.
    plaster = material('plaster', (0.8, 0.8, 0.8), 1.0); wear(lambda o: plaster)
    world((1, 1, 1), (0.6, 0.6, 0.6), 0.5); sun('key', (0.5, 0.85, -0.62), 2.5, 0.05)
    s.cycles.samples = 48; s.cycles.use_denoising = True
    lit = picture(name + '-light')[..., 0]
    bpy.context.view_layer.update()
    view = cam.matrix_world.inverted()
    def px(p):
        q = view @ (r.matrix_world @ Vector(p)); return [round((q.x * zoom) + W / 2 - AX, 1), round(-(q.y * zoom) + H / 2 - AY, 1)]
    np.savez_compressed(os.path.join(OUT, name + '-seen.npz'), what=what.astype('u1'), far=z.astype('f4'), lit=lit.astype('f4'), face=face)
    return {k: [px(h) for h in v] if k == 'hands' else px(v) for k, v in info.items()}


# Where shadow, plain, lit, light and shine begin, in how much of the sun a thing gets. Lit is there for cloth: a colour
# with room above it stays itself there, and one already at the top of the ladder is itself only from there on.
CLOTH, CLOTH_STOPS = ('kit', 'stripe', 'trim', 'sock', 'cuff'), (0.27, 0.45, 0.70, 0.86, 1.02)
STOPS = (0.27, 0.45, 0.72)
SHINE = 0.93
SOFT = ('white', 'teeth', 'pupil', 'brow', 'mouth', 'flash', 'gold', 'base')
# How far off nothing at all is: further than any camera stands.
AWAY = 1e9
# And these are one colour whatever the light does.
FLAT = ('white', 'teeth', 'pupil', 'brow', 'mouth', 'flash')


def flatten(name):
    """Material and tone for every pixel of the framebuffer, from the photographs."""
    got = np.load(os.path.join(OUT, name + '-seen.npz'))
    # Folds and locks stand out against what is round them, and not only where they turn from the light.
    lit, on = got['lit'].astype(float), got['what'] > 0
    around = nd.gaussian_filter(lit * on, 11) / np.maximum(nd.gaussian_filter(on.astype(float), 11), 0.02)
    crisp = np.select([got['what'] == ID['hair'], got['what'] == ID['hand']], [3.2, 2.0], 0.9); lit = np.where(on, lit + crisp * (lit - around), 0)
    # And a small face is held up to the light a little, or on dark skin there is nothing in it but the eyes.
    if not name.startswith('sit'): lit = np.where(got['face'], lit * 1.08 + 0.09, lit)
    blocks = lambda m: m.reshape(H, SUB, W, SUB).swapaxes(1, 2).reshape(H, W, SUB * SUB)
    I, L, Z = blocks(got['what'].astype(int)), blocks(lit), blocks(np.where(on, got['far'], AWAY))
    share = np.stack([(I == k).mean(-1) for k in range(len(MATS))], -1)
    solid_ = share[..., 0] < 0.5
    vote = share.copy(); vote[..., 0] = 0
    m = np.where(solid_, vote.argmax(-1), 0)
    for k, need in LOUD.items(): m = np.where(solid_ & (share[..., ID[k]] >= need), ID[k], m)
    mine = (I == m[..., None]); light = (L * mine).sum(-1) / np.maximum(mine.sum(-1), 1)
    cloth = np.isin(m, [ID[k] for k in CLOTH])
    tone = np.where(m > 0, np.where(cloth, np.digitize(light, CLOTH_STOPS), np.where(light > SHINE, 5, np.digitize(light, STOPS))), 0)
    # No lone specks of tone: a pixel unlike all of its like-made neighbours goes with them.
    for _ in range(2):
        for y, x in zip(*np.nonzero(m)):
            a, b = slice(max(0, y - 1), y + 2), slice(max(0, x - 1), x + 2); near = tone[a, b][m[a, b] == m[y, x]]
            if (near == tone[y, x]).sum() < 3 and len(near) > 4: tone[y, x] = np.sort(near)[len(near) // 2]
    # Whatever is well behind what it touches is drawn dark along that edge: 0 its shadow, 6 the line itself. Fingers are thin, but a tilted palm
    # must not pass for one.
    near = np.where(solid_, np.min(Z, -1), AWAY); edge = np.zeros((H, W))
    for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
        o = np.roll(near, (dy, dx), (0, 1)); edge = np.maximum(edge, np.where((o < AWAY) & (near < AWAY), near - o, 0))
    soft = np.isin(m, [ID[k] for k in SOFT]); hand = m == ID['hand']
    tone[(m > 0) & ~soft & (edge > np.where(hand, 2.6, 3.2))] = 0
    tone[(m > 0) & ~soft & (edge > np.where(hand, 5, 7))] = 6
    tone[np.isin(m, [ID[k] for k in FLAT])] = 2
    return m, tone


from_legs = lambda *l: [dict(hip=h, knee=k, out=o, toe=t) for h, k, o, t in l]
arm = lambda swing, elbow, out=8, fore=None, hand='loose', **more: dict(swing=swing, elbow=elbow, out=out, hand=hand, **more, **({} if fore is None else {'fore': fore}))
P = lambda legs, arms, **k: dict(legs=from_legs(*legs), arms=arms, **k)

# Limbs are given left, then right.
SHOTS = {
    'volleySet': (P([(6, 10, 4, 0), (-12, 24, 4, 10)], [arm(24, 34, 26, hand='claw'), arm(-20, 36, 28, hand='loose')], lean=8, look=-26), 104, 1.1, dict(hair='mullet')),
    'volleyWind': (P([(14, 24, 4, 0), (-46, 84, 8, 34)], [arm(62, 20, 38, hand='open'), arm(-50, 26, 34, hand='claw')], lean=8, twist=-16, look=-26), 104, 1.1, dict(hair='mullet')),
    'volleyStrike': (P([(-4, 12, 4, 0), (92, 8, 6, 44)], [arm(70, 16, 44, hand='open'), arm(-58, 14, 40, hand='open')], lean=-24, twist=22, nod=14, look=-26), 104, 1.1, dict(hair='mullet', face='effort')),
    'volleyLand': (P([(-16, 22, 4, 10), (44, 40, 4, 0)], [arm(-26, 40, 26, hand='fist'), arm(40, 40, 28, hand='fist')], lean=4, look=-26), 104, 1.1, dict(hair='mullet', face='cheer')),
    'ready': (P([(54, 86, 25, 0), (54, 86, 25, 0)], [arm(26, 14, 50, 138, hand='open'), arm(26, 14, 50, 138, hand='open')], lean=20, nod=-8), 180, 0.72, dict(keeper=True)),
    'push': (P([(44, 84, 6, 0), (8, 20, 28, 0)], [arm(158, 14, 14, hand='open', palm=80), arm(158, 14, 14, hand='open', palm=80)], lean=4, roll=34, nod=0), 180, 0.77, dict(keeper=True)),
    'fly': (P([(26, 56, 4, 20), (-6, 16, 8, 26)], [arm(166, 8, 12, hand='open', palm=80), arm(166, 8, 8, hand='open', palm=80)], roll=76), 180, 0.77, dict(keeper=True)),
    'down': (P([(30, 50, 4, 20), (4, 18, 6, 26)], [arm(160, 12, 12, hand='open', palm=80), arm(166, 8, 8, hand='open', palm=80)], roll=90), 180, 0.77, dict(keeper=True)),
    'takerWait': (P([(2, 4, 8, 0), (2, 4, 8, 0)], [arm(-14, 62, 34, -14, hand='flat'), arm(-14, 62, 34, -14, hand='flat')], lean=6), 14, 1.02, dict(hair='mullet')),
    'takerLeft': (P([(36, 40, 3, 0), (-26, 44, 3, 24)], [arm(-34, 60, 12, hand='half'), arm(30, 74, 26, 34, hand='half')], lean=14), 14, 1.02, dict(hair='mullet')),
    'takerRight': (P([(-26, 44, 3, 24), (36, 40, 3, 0)], [arm(30, 74, 26, 34, hand='half'), arm(-34, 60, 12, hand='half')], lean=14), 14, 1.02, dict(hair='mullet')),
    'takerSwing': (P([(16, 24, 4, 0), (-38, 74, 8, 30)], [arm(40, 24, 56, hand='open'), arm(-40, 28, 34)], lean=12, twist=-16), 14, 1.02, dict(hair='mullet')),
    'takerStruck': (P([(-6, 10, 2, 16), (58, 10, 34, 36)], [arm(24, 18, 70, hand='open'), arm(-40, 20, 40, hand='open')], lean=-6, roll=8, twist=18), 14, 1.02, dict(hair='mullet')),
    'takerWatch': (P([(6, 8, 7, 0), (-8, 12, 7, 0)], [arm(6, 22, 14), arm(-6, 26, 14)], lean=2), 14, 1.02, dict(hair='mullet')),
    'takerJoy': (P([(-10, 20, 8, 10), (28, 66, 8, 10)], [arm(168, 6, 26, hand='fist'), arm(168, 6, 26, hand='open', palm=90)], lean=-4, lift=5), 0, 1.02, dict(hair='mullet')),
    'takerSorry': (P([(2, 4, 8, 0), (2, 4, 8, 0)], [arm(112, 86, 48, -30, hand='flat', palm=80), arm(112, 86, 48, -30, hand='flat', palm=80)], lean=12, nod=24), 0, 1.02, dict(hair='mullet')),
    'cheer0': (P([(-12, 22, 8, 16), (34, 74, 10, 16)], [arm(170, 6, 24, hand='fist', palm=90), arm(170, 6, 24, hand='open', palm=90)], lean=-3), 172, 0.84, dict(face='cheer')),
    'cheer1': (P([(18, 28, 14, 0), (-14, 16, 12, 6)], [arm(26, 116, 24, 10, hand='fist'), arm(172, 6, 10, hand='point', palm=60)], roll=-5), 164, 0.84, dict(face='roar', hair='curls')),
    'cheer2': (P([(38, 60, 4, 0), (-24, 34, 6, 20)], [arm(6, 6, 82, hand='open'), arm(6, 6, 96, hand='open')], lean=8, roll=10, look=18), 200, 0.84, dict(face='cheer', hair='mullet')),
    'cheer3': (P([(8, 14, 18, 0), (8, 14, 18, 0)], [arm(4, 0, 80, 172, hand='fist', palm=90), arm(4, 0, 80, 172, hand='fist', palm=90)], lean=2), 180, 0.84, dict(face='cheer', hair='curls')),
    'lift': (P([(3, 6, 9, 0), (3, 6, 9, 0)], [arm(172, 4, 2, -2, hand='hold'), arm(172, 4, 2, -2, hand='hold')], nod=-6), 180, 0.84, dict(face='cheer', hair='curls')),
    'cup': (None, 90, 0.8, {}),
    'sit0': (P([(0, 0, 4, 0), (0, 0, 4, 0)], [arm(-4, 14, 10), arm(-4, 14, 10)], lift=-52), 180, 1.72, dict()),
    'sit1': (P([(0, 0, 4, 0), (0, 0, 4, 0)], [arm(-4, 14, 10), arm(-4, 14, 10)], lift=-52), 180, 1.72, dict(hair='curls')),
    'sit2': (P([(0, 0, 4, 0), (0, 0, 4, 0)], [arm(-4, 14, 10), arm(-4, 14, 10)], lift=-52), 180, 1.72, dict(hair='mullet')),
}

CODE = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_!#$%&()*+,./:;<=>?@[]^{|}~'


def write():
    """Every figure as runs of pixels: a letter for what it is, a letter for how many."""
    import json
    got = {n: (np.load(os.path.join(OUT, n + '.npz')), json.load(open(os.path.join(OUT, n + '.json')))) for n in SHOTS}
    seen = {n: z['m'] * 8 + z['t'] * (z['m'] > 0) for n, (z, _) in got.items()}
    # One letter an ink: the rarest shades go with the nearest of the same stuff until there are letters enough.
    count = {int(v): 0 for q in seen.values() for v in np.unique(q)}
    for v in count: count[v] = sum(int((q == v).sum()) for q in seen.values())
    into, depth = {}, lambda v: -0.5 if v % 8 == 6 else v % 8
    while len(count) > len(CODE):
        rare = min((v for v in count if v and any(w != v and w // 8 == v // 8 for w in count)), key=count.get)
        near = min((w for w in count if w != rare and w // 8 == rare // 8), key=lambda w: abs(depth(w) - depth(rare)))
        count[near] += count[rare]; print('ink', rare, 'into', near, count.pop(rare), 'pixels'); into[rare] = near
    for old, new in into.items(): seen = {n: np.where(q == old, new, q) for n, q in seen.items()}
    inks = sorted(count); print(len(inks), 'inks')
    code = {v: CODE[i] for i, v in enumerate(inks)}
    out, size = [], 0
    for n, (z, info) in got.items():
        v = seen[n]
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
/** What each letter stands for: material times eight, plus tone (0 deep, 1 shadow, 2 plain, 3 lit, 4 light, 5 shine, 6 line). */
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
    asked = [n for n in sys.argv[2:] if n != 'pack']
    if 'only' in asked:
        for name in asked[1:]:
            pose, angle, scale, look = SHOTS[name]
            info = take(name, pose, angle, scale, **look); json.dump(info, open(os.path.join(OUT, name + '.json'), 'w'))
    else:
        # A process to a figure: Blender does not give back what a cloth took.
        todo = asked or ([] if 'pack' in sys.argv else list(SHOTS)); busy = []
        while todo or busy:
            while todo and len(busy) < (os.cpu_count() or 2): busy.append(subprocess.Popen([sys.executable, __file__, OUT, 'only', todo.pop(0)], stdout=subprocess.DEVNULL, env={**os.environ, 'OMP_NUM_THREADS': '1', 'OPENBLAS_NUM_THREADS': '1'}))
            # Asked once a round, or one that fails between two askings is let go as if it had finished.
            ended = [(b, b.poll()) for b in busy]
            for b, code in ended:
                if code: raise SystemExit('a figure failed: ' + str(b.args))
            busy = [b for b, code in ended if code is None]; time.sleep(0.2)
        for name in SHOTS:
            if os.path.exists(os.path.join(OUT, name + '-seen.npz')): m, t = flatten(name); np.savez_compressed(os.path.join(OUT, name + '.npz'), m=m, t=t)
        if len(sys.argv) == 2 or 'pack' in sys.argv: write()
