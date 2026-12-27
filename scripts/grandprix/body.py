"""MakeHuman's body (CC0), its joints and its weights, on the fifteen bones the game uses. For crew.py and crowd.py."""
import json, math
import numpy as np
import places

SRC = 'https://raw.githubusercontent.com/makehumancommunity/makehuman/master/makehuman/data/'

def load(target, tall):
    """Vertices in metres, y up and facing +z, with the hands half closed."""
    text = places.get(SRC + '3dobjs/base.obj', 'mh-base.obj').decode()
    V, faces, part = [], [], ''
    for line in text.splitlines():
        w = line.split()
        if not w: continue
        if w[0] == 'v': V.append([float(c) for c in w[1:4]])
        elif w[0] == 'g': part = w[1]
        elif w[0] == 'f' and part == 'body': faces.append([int(c.split('/')[0]) - 1 for c in w[1:]])
    V = np.array(V)
    for line in places.get(SRC + f'targets/macrodetails/{target}.target', target.split('-')[1].join(('mh-', '.target'))).decode().splitlines():
        w = line.split()
        if len(w) == 4 and w[0].isdigit(): V[int(w[0])] += [float(c) for c in w[1:]]
    used = np.unique(np.concatenate(faces))
    foot = V[used, 1].min(); k = tall / (V[used, 1].max() - foot)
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
        nonlocal V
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
    return V, faces, used, rig, start, end, W, BONES, ends, hip, waist, neck
