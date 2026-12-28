"""
The heads of the people in the pits, for crew.py: twelve faces from MakeHuman (CC0) on one light mesh, with the hair,
caps, headsets, ear defenders and headbands that go on them. What differs from face to face is only where the corners of
that mesh are and what is painted on it, so a whole crew's heads are still one draw.

Every head is in metres, y up, facing +z, with the bottom of its neck where the body's is.
"""
import json, math, os
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from PIL import Image
import places
from body import SRC

# MakeHuman's own skins, eyebrows and eyelashes, given to the public domain in September 2020 and since moved out of its
# repository: a copy of them, held to one commit.
KIT = 'https://raw.githubusercontent.com/vidya-hub/makehuman-core/06e129ac920593f9f315e03d6d5b3f843504de7f/data/'
CELL, ACROSS, DOWN = 512, 4, 3
M, F, C, A, S = 'male', 'female', 'caucasian', 'african', 'asian'

def macro(who, sex, age, weight='averageweight', muscle='averagemuscle'):
    """`age` 0 is about twenty-five, 1 is well past sixty."""
    out = {}
    for years, m in (('young', 1 - age), ('old', age)):
        if m <= 0: continue
        for e, k in who.items(): out[f'macrodetails/{e}-{sex}-{years}'] = k * m
        out[f'macrodetails/universal-{sex}-{years}-{muscle}-{weight}'] = m
    return out

def kind(corners, brows):
    """MakeHuman's faces at rest look as if they had had bad news: the corners of the mouth up a little, and the brows let go."""
    return {'mouth/mouth-angles-up': corners, 'expression/units/caucasian/mouth-corner-puller': corners * 0.22, 'eyebrows/eyebrows-trans-up': brows}

# `hair` is how long it is on top, at the sides and behind, in metres; `lock` how long its locks are beside everybody's, `nape` how much further they hang there, `curl` how rough it is.
# Nobody in particular: each is mixed from MakeHuman's averages and a few of its sliders.
FACES = [
    dict(shape=macro({C: 1}, M, 0.12), more={**kind(.55, .3), 'nose/nose-scale-horiz-incr': .3, 'chin/chin-width-incr': .3, 'head/head-square': .3, 'nose/nose-hump-incr': .3, '*ears/ear-wing-incr': .4, 'asym/asym-nose-1-l': .4}, skin='young_caucasian_male/young_lightskinned_male_diffuse', iris='blue', brow='008', hair=(0.026, 0.013, 0.01), part=0.42, lock=1.15),
    dict(shape=macro({C: 1}, M, 0.45, 'maxweight'), more={**kind(.7, .35), 'head/head-round': .5, 'nose/nose-volume-incr': .5, 'nose/nose-width1-incr': .4, 'neck/neck-double-incr': .5, '*cheek/cheek-volume-incr': .4, 'mouth/mouth-lowerlip-volume-decr': .5, 'asym/asym-jaw-1-r': .4}, skin='middleage_caucasian_male/middleage_lightskinned_male_diffuse', iris='brown', brow='009', hair=(0.014, 0.01, 0.009), recede=0.7),
    dict(shape=macro({C: 1}, M, 0.25, 'minweight'), more={**kind(.45, .15), 'head/head-rectangular': .45, 'nose/nose-scale-depth-incr': .4, 'nose/nose-hump-incr': .6, 'nose/nose-point-down': .3, 'chin/chin-height-incr': .3, '*cheek/cheek-bones-incr': .5, 'mouth/mouth-scale-horiz-incr': .4}, skin='young_caucasian_male2/young_lightskinned_male_diffuse2', iris='brown', brow='001', hair=(0.021, 0.013, 0.022), nape=0.05),
    dict(shape=macro({C: 1}, M, 0.75), more={**kind(.6, .4), 'head/head-oval': .4, 'nose/nose-scale-vert-incr': .3, '*ears/ear-scale-incr': .4, 'mouth/mouth-laugh-lines-in': .4, 'chin/chin-prominent-incr': .3}, skin='old_caucasian_male/old_lightskinned_male_diffuse', iris='grey', brow='009', hair=(0.02, 0.016, 0.016), recede=.55),
    dict(shape=macro({A: 1}, M, 0.2), more={**kind(.4, .25), 'head/head-oval': .3, 'chin/chin-width-incr': .3, 'mouth/mouth-upperlip-volume-decr': .3, 'nose/nose-flaring-decr': .3}, skin='young_african_male/young_darkskinned_male_diffuse', iris='dark', brow='010', hair=(0.006, 0.005, 0.005)),
    dict(shape=macro({S: .85, C: .15}, M, 0.3), more={**kind(.6, .2), 'head/head-round': .3, 'nose/nose-hump-incr': .3, 'chin/chin-width-decr': .2, '*cheek/cheek-volume-decr': .3}, skin='middleage_asian_male/middleage_lightskinned_male_diffuse2', iris='dark', brow='001', hair=(0.03, 0.016, 0.01), part=-0.2, lock=1.2),
    dict(shape=macro({C: 1}, F, 0.2), more={**kind(.7, .3), 'head/head-oval': .3, 'nose/nose-scale-horiz-incr': .3, 'chin/chin-width-incr': .2, 'nose/nose-hump-incr': .3, 'mouth/mouth-scale-horiz-incr': .2}, skin='young_caucasian_female/young_lightskinned_female_diffuse', iris='blue', brow='001', hair=(0.012, 0.008, 0.008), pony=True, woman=True),
    dict(shape=macro({C: .5, A: .5}, F, 0.3), more={**kind(.55, .35), 'head/head-square': .2, 'nose/nose-point-up': .2, '*cheek/cheek-bones-incr': .3}, skin='young_caucasian_female2/young_lightskinned_female_diffuse2', iris='brown', brow='001', hair=(0.026, 0.028, 0.026), woman=True, nape=0.018, lock=1.3, tan=(0.72, 0.6, 0.52)),
    dict(shape=macro({C: .75, A: .25}, M, 0.35), more={**kind(.4, .1), 'nose/nose-hump-incr': .7, 'nose/nose-scale-vert-incr': .3, 'chin/chin-prominent-incr': .4, 'head/head-triangular': .25, 'mouth/mouth-lowerlip-volume-incr': .3, 'asym/asym-eye-3-l': .4}, skin='young_caucasian_male2/young_lightskinned_male_diffuse2', iris='brown', brow='009', hair=(0.022, 0.018, 0.02), curl=0.8, lock=0.6, tan=(0.86, 0.76, 0.68)),
    dict(shape=macro({C: 1}, M, 0.55, 'maxweight', 'maxmuscle'), more={**kind(.65, .3), 'head/head-square': .5, 'nose/nose-base-up': .4, 'nose/nose-width3-incr': .4, 'chin/chin-cleft-incr': .5, 'forehead/forehead-temple-decr': .3, '*eyes/eye-scale-decr': .3, 'asym/asym-mouth-1-l': .4}, skin='middleage_caucasian_male/middleage_lightskinned_male_diffuse', iris='grey', brow='008', hair=(0.008, 0.006, 0.006), recede=0.5, tan=(1.03, 0.94, 0.92)),
    dict(shape=macro({S: .7, C: .3}, F, 0.25), more={**kind(.5, .3), 'head/head-oval': .5, 'nose/nose-width2-decr': .3, 'mouth/mouth-scale-horiz-incr': .2, 'chin/chin-width-decr': .2}, skin='young_asian_female/young_lightskinned_female_diffuse3', iris='dark', brow='001', hair=(0.011, 0.008, 0.009), pony=True, woman=True, tan=(0.86, 0.76, 0.68)),
    dict(shape=macro({A: .7, C: .3}, M, 0.55), more={**kind(.6, .35), 'head/head-round': .4, 'nose/nose-scale-horiz-incr': .2, 'neck/neck-double-incr': .3, 'forehead/forehead-scale-vert-incr': .2}, skin='middleage_african_male/middleage_darkskinned_male_diffuse', iris='dark', brow='008', hair=(0.004, 0.004, 0.004), recede=0.8, tan=(1.35, 1.25, 1.2)),
]
IRIS = {'blue': (0.13, 0.2, 0.26), 'brown': (0.085, 0.04, 0.018), 'grey': (0.17, 0.2, 0.19), 'dark': (0.035, 0.017, 0.01)}

ease = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
B = lambda p: np.stack([p[..., 0], -p[..., 2], p[..., 1]], -1)
G = lambda p: np.stack([p[..., 0], p[..., 2], -p[..., 1]], -1)
unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)

def base():
    V, T, faces, part = [], [], [], ''
    for line in places.get(SRC + '3dobjs/base.obj', 'mh-base.obj').decode().splitlines():
        w = line.split()
        if not w: continue
        if w[0] == 'v': V.append([float(c) for c in w[1:4]])
        elif w[0] == 'vt': T.append([float(c) for c in w[1:3]])
        elif w[0] == 'g': part = w[1]
        elif w[0] == 'f' and part in ('body', 'helper-l-eye', 'helper-r-eye'):
            q = [c.split('/') for c in w[1:]]; faces.append((part != 'body', [int(c[0]) - 1 for c in q], [int(c[1]) - 1 for c in q]))
    return np.array(V), np.array(T), faces

def shaped(V, sliders):
    V = V.copy()
    for name, much in sliders.items():
        a, b = name.rsplit('/', 1)
        for n in ([f'{a[1:]}/l-{b}', f'{a[1:]}/r-{b}'] if a[0] == '*' else [name]):
            for line in places.get(SRC + f'targets/{n}.target', 'mht-' + n.replace('/', '-') + '.target').decode().splitlines():
                w = line.split()
                if len(w) == 4 and w[0].isdigit(): V[int(w[0])] += [float(c) * much for c in w[1:]]
    return V

def card(kind, name, V):
    """One of MakeHuman's own cards of hair, laid on this face: corners, texture places, faces and its picture."""
    text = places.get(KIT + f'{kind}/{name}/{name}.mhclo', f'mhk-{name}.mhclo').decode().splitlines(); scale, rows, on = [1, 1, 1], [], False
    for line in text:
        w = line.split()
        if not w: continue
        if w[0] in ('x_scale', 'y_scale', 'z_scale'): k = 'xyz'.index(w[0][0]); scale[k] = abs(V[int(w[1])][k] - V[int(w[2])][k]) / float(w[3])
        elif w[0] == 'verts': on = True
        elif on and w[0][0].isdigit(): rows.append([float(c) for c in w])
        elif on and rows: break
    P = np.array([V[int(r[0])] if len(r) == 1 else sum(V[int(r[k])] * r[3 + k] for k in range(3)) + np.array(r[6:9]) * scale for r in rows]); T, faces = [], []
    for line in places.get(KIT + f'{kind}/{name}/{name}.obj', f'mhk-{name}.obj').decode().splitlines():
        w = line.split()
        if w and w[0] == 'vt': T.append([float(c) for c in w[1:3]])
        elif w and w[0] == 'f': q = [c.split('/') for c in w[1:]]; faces.append(([int(c[0]) - 1 for c in q], [int(c[1]) - 1 for c in q]))
    return P, np.array(T), faces, picture(f'{kind}/{name}/{name}.png')

def picture(path):
    name = 'mhk-' + path.split('/')[-1]; places.get(KIT + path, name); return os.path.join(places.CACHE, name)

def mesh(name, verts, faces, uv=None, smooth=True):
    m = bpy.data.meshes.new(name); m.from_pydata([tuple(v) for v in B(np.asarray(verts, float))], [], [list(map(int, f)) for f in faces])
    if uv is not None: m.uv_layers.new(name='uv').data.foreach_set('uv', np.asarray(uv, float).ravel())
    o = bpy.data.objects.new(name, m); bpy.context.scene.collection.objects.link(o)
    for q in m.polygons: q.use_smooth = smooth
    return o
def places_of(o):
    a = np.empty(len(o.data.vertices) * 3); o.data.vertices.foreach_get('co', a); return G(a.reshape(-1, 3))
def settle(o):
    dg = bpy.context.evaluated_depsgraph_get(); m = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); o.data = m
def normals(P, tris):
    n = np.cross(P[tris[:, 1]] - P[tris[:, 0]], P[tris[:, 2]] - P[tris[:, 0]]); out = np.zeros_like(P)
    for k in range(3): np.add.at(out, tris[:, k], n)
    return unit(out)

lin = lambda c: np.where(c < 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
def fuzz(p, seed):
    """Smooth noise from 0 to 1 at places in space."""
    i = np.floor(p).astype(np.int64); f = p - i; f = f * f * (3 - 2 * f); out = 0
    for k in range(8):
        o = np.array([k & 1, k >> 1 & 1, k >> 2]); q = i + o; h = np.modf(np.abs(np.sin(q[..., 0] * 127.1 + q[..., 1] * 311.7 + q[..., 2] * 74.7 + seed * 17.3)) * 43758.5453)[0]
        out = out + h * np.prod(np.where(o, f, 1 - f), -1)
    return out
def sample(im, uv):
    h, w = im.shape[:2]; x = np.clip(uv[:, 0] * w - 0.5, 0, w - 1.001); y = np.clip((1 - uv[:, 1]) * h - 0.5, 0, h - 1.001); i, j = x.astype(int), y.astype(int); a, b = x - i, y - j
    if im.ndim == 3: a, b = a[:, None], b[:, None]
    return (im[j, i] * (1 - a) + im[j, i + 1] * a) * (1 - b) + (im[j + 1, i] * (1 - a) + im[j + 1, i + 1] * a) * b
def blur(v, r):
    for ax in (0, 1):
        v = sum(np.roll(v, k, ax) * math.exp(-(k / r) ** 2 * 2) for k in range(-r * 2, r * 2 + 1)) / sum(math.exp(-(k / r) ** 2 * 2) for k in range(-r * 2, r * 2 + 1))
    return v
def spread(v, ys, xs, n):
    """Pixels nothing lies on take after their neighbours, so that no edge is seen from further off."""
    a = np.zeros((n, n)); a[ys, xs] = v; w = np.zeros((n, n)); w[ys, xs] = 1
    for _ in range(40):
        if w.min() > 0: break
        s = sum(np.roll(a * w, d, ax) for ax in (0, 1) for d in (1, -1)); c = sum(np.roll(w, d, ax) for ax in (0, 1) for d in (1, -1)); new = (w == 0) & (c > 0); a[new] = s[new] / c[new]; w[new] = 1
    a[w == 0] = np.mean(v); return a

class Heads:
    """Everything the game needs of them. `neck` is where the body's neck begins and `k` metres to one of MakeHuman's units."""
    def __init__(self, neck, k):
        self.V0, self.T, self.faces = base()
        J = json.loads(places.get(SRC + 'rigs/default.mhskel', 'mh.mhskel'))['joints']['neck02____head']
        self.neck, self.k, self.J = neck, k, J
        plain = shaped(self.V0, {'macrodetails/caucasian-male-young': 1}); fit = lambda V: (V - V[J].mean(0)) * k + neck
        self.raw = [shaped(self.V0, {**f['shape'], **f['more']}) for f in FACES]; plain = fit(plain); self.V = []
        for V in self.raw:
            p = fit(V)
            # All of them go into the same collar.
            w = ease(neck[1] - 0.075, neck[1] - 0.02, plain[:, 1])[:, None]; self.V.append(plain * (1 - w) + p * w)
        self.mean = np.mean(self.V, 0)
        self.region(); self.light()

    def region(self):
        """The faces of the head that can be seen from outside it."""
        P = self.mean; y0 = self.neck[1]
        near = lambda f: all(P[i, 1] > y0 - 0.1 and np.hypot(P[i, 0], P[i, 2] - self.neck[2] - 0.01) < 0.074 + max(0, P[i, 1] - y0 + 0.045) * 4 for i in f)
        fs = [f for f in self.faces if near(f[1])]; ids = np.unique([i for f in self.faces for i in f[1]]); used = np.zeros(len(P), bool); used[ids] = True
        tree = BVHTree.FromPolygons([tuple(p) for p in P], [f[1] for f in self.faces if not f[0]])
        rng = np.random.default_rng(3); rays = unit(rng.normal(size=(90, 3))); self.skin, self.balls = [], []
        for f in fs:
            q = P[f[1]]; n = unit(np.cross(q[2] - q[0], q[3 % len(q)] - q[1])); c = q.mean(0) + n * 0.0006
            seen = sum(tree.ray_cast(Vector(c), Vector(r if r @ n > 0 else -r), 1.0)[0] is None for r in rays)
            if f[0]: (self.balls.append(f) if n[2] > 0.45 and seen else None)
            elif seen > 1: self.skin.append(f)
        print('head', len(self.skin), 'faces seen,', len(self.balls), 'of the eyes', flush=True)

    def light(self):
        """The light mesh, drawn on the average head, and each of its corners tied to the triangle it lies on."""
        P = self.mean; lows = []
        eyes = [np.mean([P[f[1]].mean(0) for f in self.balls if P[f[1][0], 0] * s > 0], 0) for s in (1, -1)]
        self.eyes = eyes; mid = (eyes[0] + eyes[1]) / 2
        fine = lambda p: max(0.0, 1 - min(min(np.hypot((p[0] - e[0]) / 0.021, (p[1] - e[1]) / 0.015) for e in eyes), np.hypot(p[0] / 0.034, (p[1] - mid[1] + 0.07) / 0.02), np.hypot(p[0] / 0.022, (p[1] - mid[1] + 0.04) / 0.018)) * 0.72) * (p[2] > mid[2] - 0.03)
        for fs, count in ((self.skin, 1750), (self.balls, 48)):
            tris = np.array([[f[1][0], f[1][j], f[1][j + 1]] for f in fs for j in range(1, len(f[1]) - 1)]); ids = np.unique(tris); back = np.zeros(len(P), int); back[ids] = np.arange(len(ids))
            o = mesh('light', P[ids], back[tris])
            g = o.vertex_groups.new(name='far')
            for a, i in enumerate(ids):
                q = P[i]; ear = abs(q[0]) > 0.068 and abs(q[1] - mid[1] + 0.012) < 0.045 and abs(q[2] - mid[2] + 0.1) < 0.035
                g.add([a], float(np.clip(0.75 - 0.6 * fine(q) - 0.1 * ear, 0.1, 1)) if fs is self.skin else 1.0, 'REPLACE')
            d = o.modifiers.new('d', 'DECIMATE'); d.ratio = count / len(tris); d.vertex_group = 'far'; d.vertex_group_factor = 0.7; d.use_collapse_triangulate = True; settle(o)
            p = places_of(o); t = np.array([list(q.vertices) for q in o.data.polygons]); bpy.data.objects.remove(o)
            tree = BVHTree.FromPolygons([tuple(v) for v in P], [list(map(int, q)) for q in tris]); hold, share = [], []
            for v in p:
                at, _, i, _ = tree.find_nearest(Vector(v)); a, b, c = P[tris[i]]; m = np.stack([b - a, c - a], 1); u = np.linalg.lstsq(m, np.array(at) - a, rcond=None)[0]
                hold.append(tris[i]); share.append([1 - u.sum(), *u])
            lows.append((np.array(hold), np.array(share), t)); print('light', len(t), 'triangles', len(p), 'corners', flush=True)
        n = len(lows[0][0]); self.hold = np.concatenate([lows[0][0], lows[1][0]]); self.share = np.concatenate([lows[0][1], lows[1][1]])
        self.tris = np.concatenate([lows[0][2], lows[1][2] + n]); self.ball = np.arange(len(self.hold)) >= n
        self.at = lambda V: np.einsum('vk,vkc->vc', self.share, V[self.hold])


    # ---- where on the sheet, and what grows where ---------------------------------------
    def globe(self, p):
        """Azimuth, nought in front and growing to the left, and height above the eyes as seen from the middle of the head."""
        c = self.middle; d = p - c
        return np.arctan2(d[..., 0], d[..., 2]), np.arctan2(d[..., 1], np.hypot(d[..., 0], d[..., 2]))
    @property
    def middle(self): return np.array([0, self.eyes[0][1] - 0.005, self.eyes[0][2] - 0.095])
    @staticmethod
    def sheet(a, e):
        """The face has most of it: three fifths of the width and three quarters of the height."""
        s = np.abs(a) / math.pi; w = np.where(s < 1, 0.35 * s + 0.65 * (1 - (1 - np.minimum(s, 1)) ** 2), 1 + 0.35 * (s - 1))
        return 0.5 + 0.5 * np.sign(a) * w / 1.06, 1 - np.interp(np.degrees(e), [-82, -52, 38, 90], [0.01, 0.1, 0.86, 0.99])

    def fields(self, p):
        """Metres above the hairline, and how much a beard grows here, for places on the average head."""
        a, e = self.globe(p); d = np.degrees(np.abs(a)); E_ = self.eyes[0][1]; y = p[..., 1] - E_
        line = np.interp(d, [0, 22, 38, 52, 66, 78, 86, 98, 108, 122, 150, 180], [0.066, 0.066, 0.072, 0.06, 0.03, -0.022, 0.02, 0.026, -0.01, -0.05, -0.082, -0.088])
        hair = y - line
        lips = 1 - ease(0.8, 1.25, np.hypot(p[..., 0] / 0.027, (y + 0.0715) / 0.0115))
        top = np.interp(d, [0, 9, 20, 34, 55, 76, 84], [-0.0535, -0.055, -0.062, -0.074, -0.056, -0.02, -0.02]); under = np.interp(d, [0, 40, 76, 90], [-0.135, -0.128, -0.075, -0.05])
        beard = ease(0.004, -0.004, y - top) * ease(-0.012, 0.004, y - under) * ease(86, 80, d) * (1 - lips)
        return hair, beard

    def strands(self, p):
        """Hair combed out from the crown: long along the way it lies and fine across it."""
        c = self.middle + [0.012, 0.09, -0.045]; d = p - c; r = np.linalg.norm(d, axis=-1); around = np.arctan2(d[..., 0], d[..., 2]) + 0.7 * np.exp(-(r / 0.035) ** 2)      # it starts out from there in a whorl
        u = around * 26 + 1.6 * fuzz(np.stack([p[..., 0], p[..., 1], p[..., 2]], -1) * 24, 5); return 0.62 * fuzz(np.stack([u, r * 26, 0 * r], -1), 1) + 0.38 * fuzz(np.stack([u * 2.7, r * 60, 0 * r], -1), 2)

    def paint(self):
        """Everything that is painted, a pixel at a time: which part of the head it is on, and from there each face's skin."""
        n = CELL; P = self.at(self.mean); a, e = self.globe(P); self.uv = np.zeros((len(self.tris), 3, 2)); hold = np.full((n, n), -1); bary = np.zeros((n, n, 3)); out = np.zeros((n, n)) - 1; c = self.middle
        for t, tri in enumerate(self.tris):
            mid = math.atan2(*(P[tri].mean(0) - c)[[0, 2]]); az = a[tri]; az = mid + np.angle(np.exp(1j * (az - mid)))
            # The very top of the head has no side of its own.
            az = np.where(e[tri] > 1.5, mid, az)
            u, v = self.sheet(az, e[tri]); self.uv[t] = np.stack([u, v], -1); q = self.uv[t] * n - 0.5
            lo = np.maximum(np.floor(q.min(0)).astype(int), 0); hi = np.minimum(np.ceil(q.max(0)).astype(int), n - 1)
            if (hi < lo).any(): continue
            X, Y = np.meshgrid(np.arange(lo[0], hi[0] + 1), np.arange(lo[1], hi[1] + 1)); m = np.array([q[1] - q[0], q[2] - q[0]]).T; det = np.linalg.det(m)
            if abs(det) < 1e-9: continue
            w = np.linalg.solve(m, np.stack([X - q[0, 0], Y - q[0, 1]]).reshape(2, -1)); b = np.stack([1 - w.sum(0), *w], -1); ok = (b > -0.02).all(1)
            if not ok.any(): continue
            y, x = Y.ravel()[ok], X.ravel()[ok]; b = b[ok]; far = np.linalg.norm(b @ P[tri] - c, axis=1) - 0.0025 * self.ball[tri[0]]; win = far > out[y, x]
            hold[y[win], x[win]] = t; bary[y[win], x[win]] = b[win]; out[y[win], x[win]] = far[win]
        self.got = hold >= 0; ys, xs = np.nonzero(self.got); t = hold[ys, xs]; b = np.clip(bary[ys, xs], 0, 1); b /= b.sum(1, keepdims=True); tri = self.tris[t]; flat = np.einsum('nk,nkc->nc', b, P[tri]); ball = self.ball[tri[:, 0]]
        fan = lambda fs: (np.array([[f[1][0], f[1][j], f[1][j + 1]] for f in fs for j in range(1, len(f[1]) - 1)]), np.array([[f[2][0], f[2][j], f[2][j + 1]] for f in fs for j in range(1, len(f[1]) - 1)]))
        (st, su), (bt, bu) = fan(self.skin), fan(self.balls); verts = [tuple(v) for v in self.mean]
        trees = [BVHTree.FromPolygons(verts, [list(map(int, q)) for q in f]) for f in (st, bt)]; hi, share, place = np.zeros((len(t), 3), int), np.zeros((len(t), 3)), np.zeros((len(t), 2)); lid = np.zeros(len(t))
        for i, p in enumerate(flat):
            f, uv = ((bt, bu) if ball[i] else (st, su)); at, _, k, _ = trees[int(ball[i])].find_nearest(Vector(p)); A = self.mean[f[k]]
            w = np.linalg.lstsq(np.stack([A[1] - A[0], A[2] - A[0]], 1), np.array(at) - A[0], rcond=None)[0]; share[i] = [1 - w.sum(), *w]; hi[i] = f[k]; place[i] = share[i] @ self.T[uv[k]]
            if abs(p[0]) < 0.055 and abs(p[1] - self.eyes[0][1]) < 0.03 and p[2] > self.middle[2] + 0.06: lid[i] = trees[1 - int(ball[i])].find_nearest(Vector(p))[3]
            else: lid[i] = 1
        # How open each corner of the full head is to the sky.
        ids = np.unique(st); nrm = np.zeros_like(self.mean); fn = np.cross(self.mean[st[:, 1]] - self.mean[st[:, 0]], self.mean[st[:, 2]] - self.mean[st[:, 0]]); [np.add.at(nrm, st[:, k], fn) for k in range(3)]; nrm = unit(nrm)
        everything = BVHTree.FromPolygons(verts, [f[1] for f in self.faces if not f[0]]); rng = np.random.default_rng(1); rays = unit(rng.normal(size=(140, 3))); sky = np.ones(len(self.mean))
        for i in ids:
            r = unit(np.where((rays @ nrm[i])[:, None] > 0, rays, -rays) + nrm[i]); o = Vector(self.mean[i] + nrm[i] * 0.0008); sky[i] = np.mean([everything.ray_cast(o, Vector(q), 0.09)[0] is None for q in r])
        open_ = np.where(ball, 1, np.einsum('nk,nk->n', share, sky[hi])); fill = lambda v: spread(v, ys, xs, n)
        hair, beard = self.fields(flat); st_ = self.strands(flat); b_ = np.where(hair > -0.012, st_, beard) * ~ball
        self.mask = np.stack([fill(open_ ** 1.1), fill(np.clip(0.5 + hair / 0.05, 0, 1) * ~ball), fill(b_)], -1)
        # Relief from the picture of a skin and from the hair, on top of what the full head has that the light one lacks.
        nv = normals(P, self.tris); low = unit(np.einsum('nk,nkc->nc', b, nv[tri])); high = np.where(ball[:, None], low, unit(np.einsum('nk,nkc->nc', share, nrm[hi])))
        grey = lambda name: np.asarray(Image.open(picture('skins/' + name + '.png')).convert('L'), float) / 255
        look = sample(grey('old_caucasian_male/old_lightskinned_male_diffuse'), place); rise = fill(np.where(ball, 0, look)); rise = rise - blur(rise, 5); up = rise * 0.0026 + fill(np.where((hair > 0) & ~ball, st_, 0.5)) * 0.0022 * ease(-0.002, 0.012, fill(hair))
        gy, gx = np.gradient(up); E = [np.stack([np.zeros(len(t))] * 3, -1)] * 2; q = self.uv[t] * n; e1, e2 = P[tri[:, 1]] - P[tri[:, 0]], P[tri[:, 2]] - P[tri[:, 0]]; d1, d2 = q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]; det = d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]; det = np.where(np.abs(det) < 1e-6, 1e-6, det)[:, None]
        tu, tv = (e1 * d2[:, 1:] - e2 * d1[:, 1:]) / det, (e2 * d1[:, :1] - e1 * d2[:, :1]) / det; per = lambda g, w: g[ys, xs][:, None] * w / np.maximum((w * w).sum(1, keepdims=True), 1e-9)
        high = unit(high - per(gx, tu) - per(gy, tv)); T_ = unit(tu - low * (tu * low).sum(1, keepdims=True)); V_ = unit(tv - low * (tv * low).sum(1, keepdims=True))
        # Green is up the picture, as Blender has it.
        self.relief = np.stack([fill(0.5 + 0.5 * (high * T_).sum(1)), fill(0.5 - 0.5 * (high * V_).sum(1)), fill(0.5 + 0.5 * np.maximum((high * low).sum(1), 0.05))], -1)
        self.cells, self.tone = [], []
        for f, V, raw in zip(FACES, self.V, self.raw):
            im = lin(np.asarray(Image.open(picture('skins/' + f['skin'] + '.png')).convert('RGB'), float) / 255); c = sample(im, place)
            # A photograph of skin lit from everywhere is paler than skin is.
            c = np.clip(c * np.array(f.get('tan', (1, 1, 1))), 0, 1) * [0.86, 0.82, 0.8]; g = c.mean(1, keepdims=True); c = g + (c - g) * 0.86
            p = np.einsum('nk,nkc->nc', share, V[hi]); dark = f['iris'] == 'dark'
            # Lashes and the shade along the lid.
            c = np.where(ball[:, None], c, c * (1 - (0.72 if f.get('woman') else 0.5) * np.exp(-(lid / 0.0016) ** 2) - 0.12 * np.exp(-(lid / 0.006) ** 2))[:, None])
            P_, uv, fs, img = card('eyebrows', 'eyebrow' + f['brow'], raw); P_ = (P_ - raw[self.J].mean(0)) * self.k + self.neck
            q3 = [([f_[0][0], f_[0][j], f_[0][j + 1]], [f_[1][0], f_[1][j], f_[1][j + 1]]) for f_ in fs for j in range(1, len(f_[0]) - 1)]; tree = BVHTree.FromPolygons([tuple(v) for v in P_], [q_[0] for q_ in q3])
            alpha = np.asarray(Image.open(img).convert('RGBA'), float)[..., 3] / 255; y = p[:, 1] - V[self.balls[0][1][0], 1]
            for i in np.nonzero((np.abs(p[:, 0]) < 0.075) & (y > -0.01) & (y < 0.055) & (p[:, 2] > self.middle[2] + 0.04) & ~ball)[0]:
                at, _, k, d = tree.find_nearest(Vector(p[i]))
                if d is None or d > 0.006: continue
                A = P_[q3[k][0]]; w = np.linalg.lstsq(np.stack([A[1] - A[0], A[2] - A[0]], 1), np.array(at) - A[0], rcond=None)[0]; s = sample(alpha, (np.array([1 - w.sum(), *w]) @ uv[q3[k][1]])[None])[0]; s = 0.92 * float(ease(0.12, 0.6, s))
                c[i] = c[i] * (1 - s) + np.array([0.008, 0.006, 0.005] if dark else [0.03, 0.018, 0.011]) * s
            for side in (1, -1):
                ids_ = np.unique([i for f_ in self.faces if f_[0] for i in f_[1]]); own = V[ids_[V[ids_, 0] * side > 0]]; mid = (own.min(0) + own.max(0)) / 2; R = np.ptp(own[:, 1]) / 2
                w = ball & (p[:, 0] * side > 0); d = unit(p[w] - mid); aim = unit(p[w].mean(0) - mid) * 0.6; off = np.hypot(d[:, 0] - aim[0], d[:, 1] - aim[1]) * R; ir = np.array(IRIS[f['iris']])
                col = np.tile([0.5, 0.43, 0.4], (w.sum(), 1)); inside = ease(0.0063, 0.0056, off)[:, None]; ring = ease(0.0042, 0.006, off)[:, None]
                col = col * (1 - inside) + ir * (1.25 - 0.8 * ring) * inside; col *= (1 - ease(0.0024, 0.0019, off) * 0.96)[:, None]; col *= (0.42 + 0.58 * ease(0, 0.0045, lid[w]))[:, None]
                spark = ease(0.0011, 0.0006, np.hypot((d[:, 0] - aim[0]) * R - 0.0021, (d[:, 1] - aim[1]) * R - 0.0022))[:, None]; c[w] = col * (1 - spark) + 0.8 * spark
            cheek = ~ball & (hair < -0.015) & (beard < 0.05) & (np.abs(p[:, 0]) < 0.07) & (flat[:, 1] < self.eyes[0][1] - 0.02) & (p[:, 2] > self.middle[2]); self.tone.append(c[cheek].mean(0)); self.cells.append(np.stack([fill(c[:, k]) for k in range(3)], -1))
        self.lips = float(self.eyes[0][1] - 0.0662)      # where they meet, on the average head: gl/figure.ts opens the mouth along it

    # ---- hair, and what is worn on it ------------------------------------------------------
    def grow(self, f, p):
        """How far the hair stands off the skin, for places on the average head."""
        a, e = self.globe(p); hair, _ = self.fields(p); d = np.degrees(np.abs(a)); top, side, back = f['hair']
        long = side + (back - side) * ease(100, 150, d); long = long + (top - long) * ease(0.035, 0.085, p[..., 1] - self.eyes[0][1])
        long = long * (0.8 + 0.4 * fuzz(p * 38, 9)) * (1 + f.get('curl', 0) * (fuzz(p * 95, 4) - 0.55)) * (1 + 0.35 * ease(60, 0, d) * ease(0.07, 0.1, p[..., 1] - self.eyes[0][1]))
        if 'part' in f: long = long * (1 - 0.6 * np.exp(-((p[..., 0] - 0.1 * f['part']) / 0.007) ** 2) * ease(0.0, 0.05, p[..., 2] - self.middle[2] + 0.06))
        # A hairline that has gone back leaves the top nearly bare.
        gone = f.get('recede', 0) * 0.06 * ease(80, 30, d); ear = ease(0.012, 0.0, np.hypot((d - 92) / 900, 0 * d)) * ease(0.03, 0.02, hair)
        return long * ease(0, 0.024, hair - gone) ** 0.7 * (1 - 0.7 * ear)

    def skull(self, a, e, extra=0.0):
        """The outside of the average head in a direction, `extra` metres further out."""
        d = np.array([math.sin(a) * math.cos(e), math.sin(e), math.cos(a) * math.cos(e)]); hit = self.crust.ray_cast(Vector(self.middle + d * 0.4), Vector(-d), 0.4)[0]
        return np.array(hit if hit is not None else self.middle + d * 0.09) + d * extra

    def gear(self):
        """Each piece: which it is, its corners and its triangles. All of it is fitted to the average head and moved with each face."""
        E_ = self.eyes[0][1]; mean = self.at(self.mean); bare = [f for f in self.skin if not self.ears(np.mean(self.mean[f[1]], 0))]; self.crust = BVHTree.FromPolygons([tuple(v) for v in self.mean], [f[1] for f in bare]); out = []
        def add(code, rows, closed=True, cap=False, both=False):
            """A skin over rows of points, each row a loop unless told otherwise."""
            R = np.array(rows); n = R.shape[1]; v = R.reshape(-1, 3); t = []
            for j in range(len(R) - 1):
                for i in range(n if closed else n - 1): i2 = (i + 1) % n; t += [[j * n + i, j * n + i2, j * n + n + i], [j * n + i2, j * n + n + i2, j * n + n + i]]
            if cap: v = np.vstack([v, R[-1].mean(0)]); t += [[(len(R) - 1) * n + i, (len(R) - 1) * n + (i + 1) % n, len(v) - 1] for i in range(n)]
            t = np.array(t); nn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); c = v.mean(0)
            if both is False and (nn * (v[t].mean(1) - c)).sum() < 0: t = t[:, ::-1]
            out.append((code, v, t))
        edge = lambda a: E_ + 0.049 - 0.026 * (1 - math.cos(a)) / 2          # where a cap's rim runs, high in front
        # ---- a cap: the crown, then the peak over and under
        N = 20; rows = []
        for j, up in enumerate((0, 0.012, 0.035, 0.058, 0.078)):
            row = []
            for i in range(N):
                a = 2 * math.pi * i / N; y = edge(a) + up - self.middle[1]; q = self.skull(a, 0.4)
                # Straight up from the rim to begin with, and then over.
                lo, hi_ = 0.0, 1.5
                for _ in range(22):
                    m = (lo + hi_) / 2; q = self.skull(a, m, 0.0085); (lo, hi_) = (m, hi_) if q[1] - self.middle[1] < y else (lo, m)
                front = max(0, math.cos(a)); q = q + np.array([math.sin(a), 0, math.cos(a)]) * (0.004 * (j > 0) + 0.011 * front * (0, 0.3, 0.8, 1, 0.8)[j]) + [0, 0.006 * front * (0, 0, 0.5, 1, 1)[j], 0]; row.append(q)
            rows.append(row)
        top = np.array(self.skull(math.pi, 1.45, 0.011)); rows.append([top + (np.array(q) - top) * 0.5 + [0, 0.0075, 0] for q in rows[-1]]); rows.append([top + (np.array(q) - top) * 0.3 + [0, 0.0065, 0] for q in rows[-1]]); add(2, rows, cap=True)
        # The rim's own thickness, turned under.
        add(2, [[np.array(q) + (self.middle * [1, 0, 1] + [0, q[1], 0] - q) * 0.1 for q in rows[0]], rows[0]])
        over = []
        for r in range(4):
            row = []
            for i in range(11):
                a = math.radians(-62 + 124 * i / 10); w = math.cos(math.radians(-90 + 180 * i / 10)) ** 0.6 if 0 < i < 10 else 0
                q = self.edge_at(rows[0], a); reach = 0.072 * w * r / 3; row.append(q + np.array([math.sin(a) * 0.25, 0, 1]) * reach + [0, -0.0035 * r * w - 0.05 * (q[0] ** 2) / 0.07 * r / 3 * 1.6 + 0.001, 0])
            over.append(row)
        O = np.array(over); add(3, O, closed=False, both=True); c, v, t = out[-1]; n_ = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); t = t if n_[:, 1].sum() > 0 else t[:, ::-1]; out[-1] = (3, v, t); out.append((3, v - [0, 0.0022, 0], t[:, ::-1]))
        # ---- ear defenders or a headset: two cups on their cushions, and the band over the top
        for s in (1, -1):
            ear = mean[(mean[:, 0] * s > 0.072) & (np.abs(mean[:, 1] - E_ + 0.012) < 0.045) & (mean[:, 2] < self.middle[2] + 0.03)]; c = np.array([s * 0.0735, E_ - 0.013, ear[:, 2].mean() + 0.004]); M_ = 11; ring = lambda x, ry, rz, lift=0: [c + [s * x, math.sin(k / M_ * 2 * math.pi) * ry + lift, math.cos(k / M_ * 2 * math.pi) * rz] for k in range(M_)]
            add(5, [ring(0.0, 0.038, 0.031), ring(0.009, 0.038, 0.031)]); add(4, [ring(0.008, 0.036, 0.029), ring(0.011, 0.0385, 0.0315), ring(0.024, 0.0355, 0.0285, 0.001), ring(0.031, 0.025, 0.019, 0.002)], cap=True)
        arc = []
        for i in range(15):
            t = math.pi * i / 14 - math.pi / 2; d = np.array([math.sin(t), math.cos(t), 0]); z = self.middle[2] - 0.004; hit = self.crust.ray_cast(Vector([d[0] * 0.3, self.middle[1] + 0.02 + d[1] * 0.3, z]), Vector(-d), 0.4)[0]; q = np.array(hit if hit is not None else self.middle) + d * (0.015 + 0.003 * abs(d[0]))
            if i in (0, 14): q = np.array([math.copysign(0.098, d[0]), E_ + 0.012, z])
            arc.append((q, d))
        arc[1] = (np.array([-0.0965, E_ + 0.05, self.middle[2] - 0.004]), unit(np.array([-1, 0.25, 0]))); arc[13] = (arc[1][0] * [-1, 1, 1], unit(np.array([1, 0.25, 0])))
        add(5, [[q + d * h + [0, 0, w] for w, h in ((-0.011, 0), (-0.011, 0.004), (0.011, 0.004), (0.011, 0))] for q, d in arc])
        # The microphone on its stalk, from the left cup to the corner of the mouth.
        lip = np.array([0.012, self.eyes[0][1] - 0.077, mean[:, 2][(np.abs(mean[:, 0]) < 0.03) & (np.abs(mean[:, 1] - E_ + 0.0715) < 0.012)].max() + 0.016]); a0 = np.array([0.098, E_ - 0.03, c[2] + 0.012]); a1 = np.array([0.094, E_ - 0.062, lip[2] - 0.03]); a2 = lip + [0.014, 0, -0.002]
        path = [(1 - t) ** 2 * a0 + 2 * t * (1 - t) * a1 + t * t * a2 for t in np.linspace(0, 1, 8)]; add(6, [[q + [0, 0.0022 * math.sin(k * math.pi / 2), 0.0022 * math.cos(k * math.pi / 2)] for k in range(4)] for q in path])
        add(6, [[lip + [x, r * math.sin(k * math.pi / 3), r * math.cos(k * math.pi / 3)] for k in range(6)] for x, r in ((0.014, 0.002), (0.011, 0.0075), (0.0, 0.0095), (-0.01, 0.007), (-0.013, 0.001))])
        # ---- a headband, tied behind
        band = []
        for up, e_ in ((-0.0115, 0.0035), (-0.0095, 0.0082), (0.0095, 0.0088), (0.0118, 0.004)):
            row = []
            for i in range(26):
                a = 2 * math.pi * i / 26; lo, hi_ = -0.4, 1.2; y = E_ + 0.05 - 0.012 * (1 - math.cos(a)) / 2 + up - self.middle[1]
                for _ in range(22):
                    m = (lo + hi_) / 2; q = self.skull(a, m, e_); (lo, hi_) = (m, hi_) if q[1] - self.middle[1] < y else (lo, m)
                row.append(q)
            band.append(row)
        add(7, band)
        # ---- glasses
        for s in (1, -1):
            c = np.array([s * 0.0325, E_ - 0.004, self.eyes[0][2] + 0.0165]); bow = lambda x, y, grow: [c[0] + x, c[1] + y, c[2] - 7 * max(0, abs(c[0] + x) - 0.02) ** 2 + grow]
            rim = [(0.0245 * math.copysign(abs(math.cos(k)) ** 0.75, math.cos(k)) , (0.019 if math.sin(k) > 0 else 0.021) * math.copysign(abs(math.sin(k)) ** 0.8, math.sin(k)) + 0.003 * s * math.cos(k)) for k in np.linspace(0, 2 * math.pi, 14, endpoint=False)]
            v = np.array([bow(x, y, 0) for x, y in rim] + [bow(0, 0, 0.002)]); t = np.array([[i, (i + 1) % 14, 14] for i in range(14)]); out.append((8, v, t)); add(9, [[bow(x * g, y * g, z) for x, y in rim] for g, z in ((1.0, -0.001), (1.07, 0.0), (1.07, 0.002), (0.97, 0.002))])
            hinge = np.array(bow(s * 0.0255, 0.008, 0)); back = np.array([s * 0.0785, E_ + 0.004, self.middle[2] - 0.006]); add(9, [[q + [0, h, 0] + np.array([s, 0, 0]) * w for h, w in ((-0.0025, 0), (-0.0025, 0.0015), (0.0025, 0.0015), (0.0025, 0))] for q in (hinge, hinge * [0, 1, 1] + [s * 0.0735, 0, -0.03], back)])
        z = self.eyes[0][2] + 0.0165; add(9, [[[x, E_ + 0.004 + h, z + w] for h, w in ((-0.0018, 0), (0, 0.002), (0.0018, 0))] for x in (-0.009, 0, 0.009)])
        # ---- hair tied back
        # It comes out of the head under a tie, closed at that end, is widest a third of the way down and lies flat towards the neck. Where it ends is cut in gl/figure.ts, a strand at a time.
        tail = []; root = np.array(self.skull(math.pi, 0.16)); self.tie = root
        for k, (dy, dz, rx, rz, tip) in enumerate(((-0.002, 0.014, 0.0006, 0.0006, 80), (0.002, -0.006, 0.0125, 0.0115, 70), (0.002, -0.0135, 0.0135, 0.012, 50), (-0.013, -0.025, 0.02, 0.0145, 25), (-0.045, -0.029, 0.026, 0.0145, 4), (-0.09, -0.021, 0.024, 0.011, -8), (-0.13, -0.011, 0.018, 0.007, -10), (-0.168, -0.004, 0.011, 0.004, -10))):
            m = root + [0, dy, dz]; tip = math.radians(tip); ay = np.array([0, math.sin(tip), math.cos(tip)]); tail.append([m + np.array([1, 0, 0]) * rx * math.cos(q) + ay * rz * math.sin(q) for q in np.linspace(0, 2 * math.pi, 8, endpoint=False)])
        add(10, tail)
        self.along = np.repeat([0, 0.1, 0.15, 0.25, 0.42, 0.65, 0.85, 1], 8)
        return out

    def locks(self):
        """
        Where hair stands off the head in locks, which is what makes an outline of it: each a strip a finger wide, laid the way the hair is combed and lifted at its end, for
        the places on the average head. gl/figure.ts cuts its strands out of it. Where a face has no hair to speak of its locks are nothing.
        """
        c = self.middle; crown = unit(np.array([0.012, 0.09, -0.045])); side = unit(np.cross(crown, [0, 0, 1])); ahead = np.cross(side, crown); out = []; rng = np.random.default_rng(12)
        for polar, count, turn in ((16, 5, 0.3), (38, 9, 0.0), (60, 12, 0.5), (82, 13, 0.0), (104, 15, 0.5), (122, 15, 0.0), (138, 13, 0.5)):
            for k in range(count):
                az = 2 * math.pi * (k + turn + rng.uniform(-0.2, 0.2)) / count; po = math.radians(polar + rng.uniform(-4, 4)); d = crown * math.cos(po) + (ahead * math.cos(az) + side * math.sin(az)) * math.sin(po); hit = self.crust.ray_cast(Vector(c + d * 0.4), Vector(-d), 0.4)[0]
                if hit is None: continue
                p = np.array(hit)
                if self.fields(p[None])[0][0] < 0.007 or self.ears(p) or (abs(p[0]) > 0.066 and p[1] < self.eyes[0][1] + 0.022 and p[2] > c[2] - 0.045): continue
                away = unit(d * math.cos(po) - crown)                    # down from the crown
                out.append((p, unit(d), away, unit(np.cross(d, away)), rng.uniform(0.85, 1.15), rng.uniform(-0.25, 0.25)))
        return out

    def ears(self, p): return abs(p[0]) > 0.071 and abs(p[1] - self.eyes[0][1] + 0.012) < 0.05 and abs(p[2] - self.middle[2] + 0.01) < 0.05
    @staticmethod
    def edge_at(row, a):
        n = len(row); k = (a / (2 * math.pi) * n) % n; i = int(k); return np.array(row[i]) * (1 - k + i) + np.array(row[(i + 1) % n]) * (k - i)

    def level(self, p, mean):
        """One whose shape has sunk him into his collar is stood up again, his eyes level with everybody's."""
        low = float(mean[self.ball][:, 1].mean() - p[self.ball][:, 1].mean())
        if abs(low) > 0.01:
            # And his neck is everybody's as far up as his collar goes, or it comes out over it.
            p = p + [0, low, 0]; own = ease(self.neck[1] - 0.005, self.neck[1] + 0.06, mean[:, 1])[:, None]; p = mean + (p - mean) * own
        return p

    def build(self):
        """Corners the game can draw. Skin first; what is worn carries a number that says what it is (figure.ts knows them)."""
        self.paint(); mean = self.at(self.mean); P = [self.level(self.at(V), mean) for V in self.V]; N = [normals(p, self.tris) for p in P]; seen, src, uv, index = {}, [], [], []
        for t, tri in enumerate(self.tris):
            for k in range(3):
                key = (int(tri[k]), round(float(self.uv[t, k, 0]) * 2048), round(float(self.uv[t, k, 1]) * 2048))
                if key not in seen: seen[key] = len(src); src.append(tri[k]); uv.append(self.uv[t, k])
                index.append(seen[key])
        src = np.array(src); m = mean[src]; code = self.ball[src].astype(int); hair, beard = self.fields(m); w = ~self.ball[src]
        rim = self.eyes[0][1] + 0.05 - 0.026 * (1 - np.cos(self.globe(m)[0])) / 2; under = ease(-0.012, 0.006, m[:, 1] - rim) * w; fluff = beard * w
        pos = [p[src] for p in P]; nor = [q[src] for q in N]; tuft = [self.even(self.grow(f, mean))[src] * w for f in FACES]
        # Hair lies over: its own surface has its own light.
        nor = [self.relit(p, q, h, index, src) for p, q, h in zip(pos, nor, tuft)]
        c_ = self.middle; scalp = np.nonzero((mean[:, 1] > self.eyes[0][1] - 0.09) & ~self.ball)[0]
        for c, v, t in self.gear():
            gap = ((v[:, None] - mean[scalp]) ** 2).sum(-1); s_ = np.exp(-(gap - gap.min(1, keepdims=True)) / (2 * 0.018 ** 2)); s_ /= s_.sum(1, keepdims=True); n0 = len(uv); index += (t + n0).ravel().tolist(); uv += [[0.5, 0.45]] * len(v); code = np.concatenate([code, np.full(len(v), c)]); under = np.concatenate([under, np.zeros(len(v))]); fluff = np.concatenate([fluff, np.zeros(len(v))])
            for f in range(len(FACES)): q = v + s_ @ (P[f][scalp] - mean[scalp]); pos[f] = np.vstack([pos[f], q]); nor[f] = np.vstack([nor[f], normals(q, t)]); tuft[f] = np.concatenate([tuft[f], np.zeros(len(v))])
        # Locks of hair, six corners and four triangles each.
        tail = np.nonzero(code == 10)[0]; uv = np.array(uv); uv[tail, 0] = np.tile(np.arange(8) / 8, 8); uv[tail, 1] = self.along; uv = uv.tolist(); surface = BVHTree.FromPolygons([tuple(v) for v in mean], self.tris.tolist()); full = [normals(p, self.tris) for p in P]
        rim_ = lambda p: self.eyes[0][1] + 0.05 - 0.026 * (1 - math.cos(self.globe(p)[0])) / 2; band_ = lambda p: self.eyes[0][1] + 0.05 - 0.012 * (1 - math.cos(self.globe(p)[0])) / 2; laid = self.locks()
        for k, (p, d, away, across, size, bend) in enumerate(laid):
            n0 = len(uv); index += [n0, n0 + 2, n0 + 1, n0 + 1, n0 + 2, n0 + 3, n0 + 2, n0 + 4, n0 + 3, n0 + 3, n0 + 4, n0 + 5]; uv += [[(k + u) / 128, v] for v in (0, 0.5, 1) for u in (0.03, 0.97)]
            code = np.concatenate([code, np.full(6, 11)]); under = np.concatenate([under, np.full(6, float(p[1] > rim_(p) - 0.014))]); fluff = np.concatenate([fluff, np.full(6, float(-0.02 < p[1] - band_(p) < 0.034 or (p[2] > c_[2] and p[1] > band_(p))))])
            for f, face in enumerate(FACES):
                def lies(q):
                    """The hair's surface under a place on the average head, and which way that faces."""
                    at, _, i, _ = surface.find_nearest(Vector(q)); t = self.tris[i]; A = mean[t]; w = np.linalg.lstsq(np.stack([A[1] - A[0], A[2] - A[0]], 1), np.array(at) - A[0], rcond=None)[0]; w = np.array([1 - w.sum(), *w]); n = unit(w @ full[f][t]); return w @ P[f][t], n, float(self.grow(face, np.array(at)[None])[0])
                at, n, h = lies(p); long = face.get('lock', 1) * size * min(0.052, 0.010 + 1.5 * h) * float(ease(0.0045, 0.0085, h)); low = self.fields(p[None])[0][0] < 0.034 and p[2] < c_[2]
                if low: long += face.get('nape', 0) * float(ease(0.0045, 0.0085, h))
                wide = (0.0165 if low else 0.013) * min(1, long / 0.022); go = unit(away + across * bend * (0.35 if low else 1)); rows, stands, faces_ = [], [], []
                for along, broad, lift in ((-0.25, 0.8, -0.0015), (0.38, 1, 0.0016), (1, 0.75, 0.0045)):
                    q, m, g = lies(p + go * long * along); new = [q - across * wide * broad, q + across * wide * broad]; rows += new; stands += [max(0, max(g, h * (0.8 if along < 1 else 0.62)) + lift * min(1, long / 0.03))] * len(new); faces_ += [m] * len(new)
                pos[f] = np.vstack([pos[f], rows]); nor[f] = np.vstack([nor[f], faces_]); tuft[f] = np.concatenate([tuft[f], stands])
        self.out = dict(pos=np.array(pos), nor=np.array(nor), tuft=np.array(tuft), uv=np.array(uv), code=code, under=under, fluff=fluff, index=np.array(index).reshape(-1, 3))
        print('heads', len(self.out['index']), 'triangles', len(uv), 'corners', {c: int((code[self.out['index'][:, 0]] == c).sum()) for c in np.unique(code)}, flush=True)
        return self.out

    def even(self, v):
        for _ in range(2):
            a, c = v.copy(), np.ones(len(v))
            for i, j in ((0, 1), (1, 2), (2, 0)): [(np.add.at(a, self.tris[:, x], v[self.tris[:, y]]), np.add.at(c, self.tris[:, x], 1)) for x, y in ((i, j), (j, i))]
            v = np.minimum(a / c, v + 0.004)
        return v

    def relit(self, p, n, h, index, src):
        """Normals of the skin with its hair on it, shared across the seam behind."""
        first = {}; own = np.array([first.setdefault(int(s), i) for i, s in enumerate(src)]); t = own[np.array(index).reshape(-1, 3)]; q = normals(p + n * h[:, None], t)[own]; return np.where((h > 0.001)[:, None], q, n)
