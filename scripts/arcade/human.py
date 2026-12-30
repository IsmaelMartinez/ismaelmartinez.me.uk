"""One man for the arcade's close-ups: MakeHuman's body, eyes and teeth (CC0), every finger on its own joints.

Metres, x forward, y to his left, z up, standing with his arms a little out. `load()` shapes him, `posed()` bends him.
"""
import json, math, os, urllib.request
import numpy as np

SRC = 'https://raw.githubusercontent.com/makehumancommunity/makehuman/master/makehuman/data/'
CACHE = os.environ.get('ARCADE_CACHE', '/tmp/arcade-cache')
TALL = 1.80
FINGERS = range(1, 6)


def get(path):
    os.makedirs(CACHE, exist_ok=True)
    at = os.path.join(CACHE, 'mh-' + path.replace('/', '-'))
    if not os.path.exists(at):
        body = urllib.request.urlopen(SRC + path, timeout=120).read()
        # Several of these run at once, so nobody may find half a file under its name.
        part = f'{at}.{os.getpid()}'
        with open(part, 'wb') as f: f.write(body)
        os.replace(part, at)
    return open(at, 'rb').read().decode()


def spin(axis, deg):
    k = np.asarray(axis, float); k = k / np.linalg.norm(k); a = math.radians(deg); x, y, z = k
    K = np.array([[0, -z, y], [z, 0, -x], [-y, x, 0]])
    return np.eye(3) + math.sin(a) * K + (1 - math.cos(a)) * K @ K


def between(a, b):
    a, b = a / np.linalg.norm(a), b / np.linalg.norm(b); v = np.cross(a, b); s = np.linalg.norm(v)
    return np.eye(3) if s < 1e-9 else spin(v, math.degrees(math.atan2(s, a @ b)))


def turned(q):
    """From MakeHuman's axes to ours."""
    return q[..., [2, 0, 1]]


class Man:
    """Corners at rest, what they are part of, the bones and how far each corner goes with each."""

    def __init__(self, sliders, hand=1.0, head=1.0, eyes=1.22):
        P, parts, part = [], {}, ''
        for line in get('3dobjs/base.obj').splitlines():
            w = line.split()
            if not w: continue
            if w[0] == 'v': P.append([float(c) for c in w[1:4]])
            elif w[0] == 'g': part = w[1]
            elif w[0] == 'f': parts.setdefault(part, []).append([int(c.split('/')[0]) - 1 for c in w[1:]])
        P = np.array(P)
        for name, much in sliders.items(): P = P + self.target(name, len(P)) * much
        self.parts = {k: v for k, v in parts.items() if not k.startswith('joint')}
        skin = np.unique(np.concatenate(self.parts['body']))
        foot = P[skin, 1].min(); self.k = TALL / (P[skin, 1].max() - foot)
        P = turned((P - [0, foot, 0]) * self.k)
        skel = json.loads(get('rigs/default.mhskel')); rig = json.loads(get('rigs/default_weights.mhw'))['weights']
        joint = lambda n: P[skel['joints'][n]].mean(0)
        self.names = list(skel['bones']); self.parent = {b: v['parent'] for b, v in skel['bones'].items()}
        self.start = {b: joint(v['head']) for b, v in skel['bones'].items()}; self.end = {b: joint(v['tail']) for b, v in skel['bones'].items()}
        order = []
        def walk(b):
            order.append(b)
            for c in self.names:
                if self.parent[c] == b: walk(c)
        walk('root'); self.order = order
        W = np.zeros((len(P), len(order))); col = {b: i for i, b in enumerate(order)}
        for b, rows in rig.items():
            for i, s in rows: W[i, col[b]] += s
        # Teeth and tongue go with the head or the jaw; an eye with its own socket.
        for part, bone in (('helper-upper-teeth', 'head'), ('helper-lower-teeth', 'jaw'), ('helper-tongue', 'jaw'), ('helper-l-eye', 'head'), ('helper-r-eye', 'head')):
            ids = np.unique(np.concatenate(self.parts[part])); W[ids] = 0; W[ids, col[bone]] = 1
        W[W.sum(1) == 0, 0] = 1
        self.W, self.col = W / W.sum(1, keepdims=True), col
        self.P, self.big = P, head
        for s in 'LR': self.grow(f'wrist.{s}', hand)
        self.grow('head', head)
        self.skin = skin
        for k in 'lr': self.widen(np.unique(np.concatenate(self.parts[f'helper-{k}-eye'])), eyes)

    @staticmethod
    def target(name, n):
        out = np.zeros((n, 3))
        for line in get(f'targets/{name}.target').splitlines():
            w = line.split()
            if len(w) == 4 and w[0].isdigit(): out[int(w[0])] = [float(c) for c in w[1:]]
        return out

    def family(self, bone):
        return [bone] + [c for q in self.names if self.parent[q] == bone for c in self.family(q)]

    def going(self, bone):
        return self.W[:, [self.col[b] for b in self.family(bone)]].sum(1)

    def grow(self, bone, much):
        """A part a little larger than life, so that it reads at the size it is drawn."""
        at = self.start[bone].copy(); w = self.going(bone)[:, None]
        self.P = self.P + (self.P - at) * (much - 1) * w
        for b in self.family(bone):
            self.start[b] = at + (self.start[b] - at) * much; self.end[b] = at + (self.end[b] - at) * much

    def widen(self, ball, much):
        """An eye and its lids a little larger, which is the first thing a small face loses."""
        at = self.P[ball].mean(0); far = np.linalg.norm((self.P - at) * [0.6, 1, 1], axis=1); r = np.linalg.norm(self.P[ball] - at, axis=1).max()
        w = np.clip((3.2 * r - far) / (1.9 * r), 0, 1); w = w * w * (3 - 2 * w); w[ball] = 1
        self.P = self.P + (self.P - at) * ((much - 1) * w)[:, None]

    def face(self, sliders):
        """What an expression adds to the corners at rest."""
        out = np.zeros_like(self.P)
        for name, much in sliders.items():
            for n in ([name.replace('*', s) for s in ('left', 'right')] if '*' in name else [name]):
                out += turned(self.target('expression/units/caucasian/' + n, len(self.P))) * self.k * much
        return out * self.big

    def bend(self, absolute, local):
        """Bones' places from the turns given: `absolute` ones in the world, `local` ones on top of the parent's."""
        R, T = {}, {}
        for b in self.order:
            p = self.parent[b]; Rp, Tp = (R[p], T[p]) if p else (np.eye(3), np.zeros(3))
            here = Rp @ self.start[b] + Tp
            R[b] = absolute[b] if b in absolute else Rp @ local[b] if b in local else Rp
            T[b] = here - R[b] @ self.start[b]
        return R, T

    def carry(self, P, W, frames):
        """Corners taken along by their bones."""
        R, T = frames
        M = np.stack([R[b] for b in self.order]); t = np.stack([T[b] for b in self.order])
        return np.einsum('ij,jkl,il->ik', W, M, P) + W @ t


HANDS = {
    # How far each finger is closed at each of its three joints, the thumb, and how far they are apart.
    'loose': ((14, 26, 16), 8, 3), 'open': ((-6, 4, 2), -14, 9), 'flat': ((0, 4, 2), 0, 2), 'fist': ((78, 96, 62), 44, 0), 'half': ((34, 48, 30), 16, 5), 'claw': ((10, 34, 24), -8, 9), 'hold': ((-18, 8, 6), -20, 6),
}


def pose(man, p):
    """The bones of a posture. Angles are `rig.ts`'s: degrees forward of hanging straight down."""
    X, Y, Z = np.eye(3)
    lean, roll, twist, nod, look, tip = (p.get(k, 0) for k in ('lean', 'roll', 'twist', 'nod', 'look', 'tip'))
    A, L = {}, {}
    whole = spin(X, -roll) @ spin(Z, p.get('yaw', 0))
    A['root'] = whole
    trunk = lambda t: whole @ spin(X, tip * t) @ spin(Y, lean * t) @ spin(Z, twist * t)
    for b, t in (('spine05', 0.15), ('spine04', 0.35), ('spine03', 0.6), ('spine02', 0.85), ('spine01', 1.0)): A[b] = trunk(t)
    chest = trunk(1)
    skull = whole @ spin(X, tip * 0.4 + p.get('tilt', 0)) @ spin(Y, lean * 0.45 + nod) @ spin(Z, twist * 0.4 + look)
    mid = lambda t: (lambda q: q[0] @ np.diag([1, 1, np.linalg.det(q[0] @ q[2])]) @ q[2])(np.linalg.svd(chest * (1 - t) + skull * t))
    A['neck01'], A['neck02'], A['neck03'], A['head'] = mid(0.3), mid(0.55), mid(0.8), skull
    swing = lambda pitch, out, s: spin(X, (out if pitch <= 90 else -out) * s) @ spin(Y, -pitch)
    down = -Z
    for s, side in ((1, 'L'), (-1, 'R')):
        leg = p['legs'][0 if s > 0 else 1]
        rest = lambda a, b: between(man.start[f'{b}.{side}'] - man.start[f'{a}.{side}'], down)
        out = leg.get('out', 3)
        A[f'upperleg01.{side}'] = whole @ swing(leg['hip'], out, s) @ spin(Z, s * leg.get('turn', 6)) @ rest('upperleg01', 'lowerleg01')
        A[f'lowerleg01.{side}'] = whole @ swing(leg['hip'] - leg['knee'], out, s) @ spin(Z, s * leg.get('turn', 6)) @ rest('lowerleg01', 'foot')
        # The toe is pointed about the ankle.
        A[f'foot.{side}'] = whole @ swing(leg['hip'] - leg['knee'] - leg.get('toe', 0), out * 0.5, s) @ spin(Z, s * leg.get('turn', 6))
        arm = p['arms'][0 if s > 0 else 1]
        sw, el = arm['swing'], arm['elbow']; ao = arm.get('out', 8); fo = arm.get('fore', ao)
        lift = max(0.0, max(sw - 60, ao - 60) / 110)
        L[f'clavicle.{side}'] = spin(X, s * 22 * min(1, lift)) @ spin(Z, -s * 10 * min(1, max(0, sw) / 90))
        rot = arm.get('roll', 0)
        A[f'upperarm01.{side}'] = chest @ swing(sw, ao, s) @ spin(Z, s * rot) @ rest('upperarm01', 'lowerarm01')
        fore = chest @ swing(sw + el, fo, s) @ spin(Z, s * rot)
        A[f'lowerarm01.{side}'] = fore @ rest('lowerarm01', 'wrist')
        # The palm looks in at his side until it is turned; half of that is done by the forearm.
        turn = arm.get('palm', 0); hang = rest('lowerarm02', 'finger3-1')
        A[f'lowerarm02.{side}'] = fore @ spin(Z, s * turn * 0.5) @ rest('lowerarm01', 'wrist')
        A[f'wrist.{side}'] = fore @ spin(Z, s * turn) @ spin(X, s * arm.get('flap', 0)) @ spin(Y, -arm.get('cock', 0)) @ hang
        across = man.start[f'finger2-1.{side}'] - man.start[f'finger5-1.{side}']; along = man.start[f'finger3-1.{side}'] - man.start[f'wrist.{side}']
        palm = np.cross(across, along); sign = -s
        shape = arm.get('hand', 'loose'); curl, thumb, apart = HANDS['fist' if shape == 'point' else shape]
        for f in (2, 3, 4, 5):
            close = (2, 4, 2) if shape == 'point' and f == 2 else curl
            for n in (1, 2, 3):
                r = spin(across, sign * close[n - 1] * (1 + 0.05 * (f - 2)))
                if n == 1: r = r @ spin(palm, apart * (f - 3.4))
                L[f'finger{f}-{n}.{side}'] = r
        # The thumb lies across the closed fingers, or stands away from an open hand.
        shut = max(0, thumb) / 44; away = max(0, -thumb)
        L[f'finger1-1.{side}'] = spin(along, -sign * 52 * shut) @ spin(palm, 26 * shut - away)
        for n in (2, 3): L[f'finger1-{n}.{side}'] = spin(across, sign * 14 * shut) @ spin(palm, (22, 48)[n - 2] * shut)
    return man.bend(A, L)
