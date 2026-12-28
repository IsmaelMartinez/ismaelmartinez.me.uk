"""
What the arms of the people in the pits are held by: which share of every corner of a sleeve goes with the trunk, the upper
arm and the forearm. A sleeve is a tube, and stays one if every ring of it moves as one; a share that dies away over the whole
of the upper arm, as the weights the body comes with do once cloth has taken them over, presses it flat when the arm goes up.
So all of a sleeve is the arm's own from the armpit down, what gives is the cloth of the shoulder and the flank, evenly from
there to the neck and the ribs, and the elbow bends across a hand's breadth.

    python3 scripts/grandprix/crew_sleeves.py

puts them into the crew.bin that is there, once, and opens the folds under its arms. crew.py does the same by itself through `mend`.
"""
import gzip, json, os
import numpy as np

ease = lambda a, b, v: (lambda q: q * q * (3 - 2 * q))(np.clip((v - a) / (b - a), 0, 1))
# Along the upper arm: from where on it has nothing of the trunk in it, in overalls and in a shirt. How far from the neck, and below the joint, the cloth goes as it did, with the collar.
OWN, NECK, RIBS = {'': 0.46, 'Shirt': 0.36, 'Far': 0.46}, 0.1, 0.3
# How far round an armpit its folds are opened.
PIT = 0.092
# A short sleeve ends so near the armpit that its hem has to be kept out of that: from where along the upper arm to where the cloth is let be less and less.
HEM = {'Shirt': (0.46, 0.6)}
ELBOW = 0.05

def sleeves(P, code, bone, weight, index, names, bones, own=0.46):
    """Corners in metres, four bones and weights (to 255) to each, three corners to a triangle. Gives bones and weights back."""
    P = np.asarray(P, float); n = len(P); full = np.zeros((n, len(names)))
    # The spare places of a hand say which finger it is, and are no bones.
    for q in range(4): np.add.at(full, (np.arange(n), np.where(weight[:, q] > 0, bone[:, q], 0)), weight[:, q] / 255)
    was = full.copy(); at = {b: i for i, b in enumerate(names)}
    _, weld = np.unique(np.round(P * 1e4).astype(int), axis=0, return_inverse=True); weld = weld.ravel(); m = weld.max() + 1
    first = np.zeros(m, int); first[weld[::-1]] = np.arange(n)[::-1]
    tri = weld[np.asarray(index).reshape(-1, 3)]; edges = np.unique(np.sort(np.vstack([tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [2, 0]]]), 1), axis=0); edges = edges[edges[:, 0] != edges[:, 1]]
    for s, way in (('L', 1), ('R', -1)):
        o, e = (np.array(q) for q in bones[f'upper.{s}']); e, wr = (np.array(q) for q in bones[f'fore.{s}'])
        u = (e - o) / np.linalg.norm(e - o); f = (wr - e) / np.linalg.norm(wr - e); mine = [at[f'{b}.{s}'] for b in ('upper', 'fore', 'hand', 'grip')]
        arm = full[:, mine].sum(1); along = (P - o) @ u / np.linalg.norm(e - o)
        side = P[:, 0] * way > 0.03
        for kind in np.unique(code):
            on = side & (code == kind) & (P[:, 1] > 0.7)
            if not on.any(): continue
            if kind not in (0, 5, 6):
                # What lies on the chest has nothing of a forearm in it either.
                if kind == 8: full[on, mine[0]] = arm[on]; full[np.ix_(on, mine[1:])] = 0
                continue
            K = np.ones(n)
            if kind == 0:
                # The rest settles between the arm and the trunk as a skin would that is held at both.
                here = np.zeros(m, bool); here[weld[on]] = True; w_ = first
                one = here & (along[w_] > own) & (arm[w_] > 0.45); none = here & ~one & ((P[w_, 0] * way < NECK) | (P[w_, 1] < o[1] - RIBS))
                free = here & ~one & ~none; ids = np.nonzero(free)[0]
                i, j = edges[here[edges].all(1) & free[edges].any(1)].T; pull = 1 / np.maximum(np.linalg.norm(P[first[i]] - P[first[j]], axis=1), 0.004)
                A = np.zeros((m, m)); np.add.at(A, (i, j), -pull); np.add.at(A, (j, i), -pull); np.add.at(A, (i, i), pull); np.add.at(A, (j, j), pull)
                val = np.zeros(m); val[one] = 1; val[none] = arm[w_][none]
                val[ids] = np.linalg.solve(A[np.ix_(ids, ids)] + 1e-9 * np.eye(len(ids)), -A[np.ix_(ids, np.nonzero(~free)[0])] @ val[~free])
                K = val[weld]
            d = (P - e) @ (u + f) / np.linalg.norm(u + f); F = ease(-ELBOW, ELBOW, d)
            hand = full[:, mine[2:]].sum(1); far = hand / np.maximum(full[:, mine[1:]].sum(1), 1e-6) * ((P - e) @ f > 0.1)
            rest = full.copy(); rest[:, mine] = 0; rest /= np.maximum(rest.sum(1, keepdims=True), 1e-6); trunk = rest.sum(1) > 0
            K = np.where(trunk, K, 1.0)
            new = rest * (1 - K)[:, None]
            new[:, mine[0]] = K * (1 - F) * (1 - far); new[:, mine[1]] = K * F * (1 - far)
            for q in mine[2:]: new[:, q] = K * far * full[:, q] / np.maximum(hand, 1e-6)
            full[on] = new[on]
    order = np.argsort(-full, axis=1, kind='stable')[:, :4]; w = np.take_along_axis(full, order, 1); w /= w.sum(1, keepdims=True); w = np.round(w * 255).astype(int); w[:, 0] += 255 - w.sum(1)
    changed = np.abs(full - was).max(1) > 1 / 255
    # Whoever has a finger's number in the spare places keeps all of it.
    changed &= ~((np.asarray(code) > 4.5) & (np.asarray(code) < 6.5) & (weight[:, 2] == 0) & (bone[:, 3] > 0))
    return np.where(changed[:, None], order, bone).astype(np.uint8), np.where(changed[:, None], w, weight).astype(np.uint8)

def opened(P, N, code, index, bones, mine, hem=None, rounds=60):
    """Takes the deepest folds out of the cloth under the arms: they were laid there with the arm down, and go through one another when it goes up. `mine` is how much of a corner is the upper arm's own."""
    P, N = np.array(P, float), np.array(N, float); n = len(P)
    _, weld = np.unique(np.round(P * 1e4).astype(int), axis=0, return_inverse=True); weld = weld.ravel(); m = weld.max() + 1
    X = np.zeros((m, 3)); X[weld] = P; tri = weld[np.asarray(index).reshape(-1, 3)]; cloth = np.zeros(m, bool); cloth[weld[np.asarray(code) == 0]] = True
    e = np.unique(np.sort(np.vstack([tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [2, 0]]]), 1), axis=0); e = e[(e[:, 0] != e[:, 1]) & cloth[e].all(1)]
    count = np.maximum(np.bincount(e.ravel(), minlength=m), 1)[:, None]; much = np.zeros(m)
    for s, way in (('L', 1), ('R', -1)):
        o, q = (np.array(v) for v in bones[f'upper.{s}']); pit = o + (q - o) * 0.4 + [-0.055 * way, -0.035, 0]
        near = np.exp(-(np.linalg.norm((X - pit) * [1, 1, 0.75], axis=1) / PIT) ** 4)
        if hem:
            own = np.zeros(m); own[weld] = mine[s]
            near *= 1 - ease(0.9, 1, own) * ease(*hem, (X - o) @ (q - o) / ((q - o) @ (q - o)))
        much = np.maximum(much, near)
    much[~cloth] = 0; Y = X.copy()
    for k in range(rounds):
        mean = np.zeros_like(Y); np.add.at(mean, e[:, 0], Y[e[:, 1]]); np.add.at(mean, e[:, 1], Y[e[:, 0]])
        # There and back again, so that it goes smooth and not thin.
        Y += (0.6 if k % 2 == 0 else -0.62) * much[:, None] * (mean / count - Y)
    def facing(X):
        t = np.cross(X[tri[:, 1]] - X[tri[:, 0]], X[tri[:, 2]] - X[tri[:, 0]]); out = np.zeros((m, 3))
        for q in range(3): np.add.at(out, tri[:, q], t)
        return out / np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-12)
    N = N + (facing(Y) - facing(X))[weld]; N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
    return Y[weld], N

def mend(read, put, bones):
    """Both of them for the three bodies of a crew.bin, by the names its sections have."""
    names = list(bones)
    for tag in OWN:
        P, code, index = read('position' + tag).reshape(-1, 3) / 10000, read('code' + tag), read('index' + tag)
        got = sleeves(P, code, read('bone' + tag).reshape(-1, 4), read('weight' + tag).reshape(-1, 4), index, names, bones, OWN[tag])
        mine = {s: (got[1] * (got[0] == names.index(f'upper.{s}'))).sum(1) / 255 for s in 'LR'}
        P, N = opened(P, read('normal' + tag).reshape(-1, 3) / 127, code, index, bones, mine, HEM.get(tag))
        for name, v in (('bone', got[0]), ('weight', got[1]), ('position', np.round(P * 10000).astype(np.int16)), ('normal', np.round(N * 127).astype(np.int8))): put(name + tag, v)

if __name__ == '__main__':
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../src/games/grandprix/assets/crew.bin')
    raw = gzip.decompress(open(path, 'rb').read()); long = int.from_bytes(raw[:4], 'little'); head = json.loads(raw[4:4 + long]); body = bytearray(raw[4 + long:])
    if head.get('sleeves'): raise SystemExit('done already')
    where = {name: (kind, size, at) for name, kind, size, at in head['sections']}
    def put(name, v): at = where[name][2]; b = v.tobytes(); body[at:at + len(b)] = b
    mend(lambda name: np.frombuffer(bytes(body), *where[name]), put, head['bones'])
    head['sleeves'] = 1; t = json.dumps(head, separators=(',', ':')).encode(); t += b' ' * (-(len(t) + 4) % 4)
    open(path, 'wb').write(gzip.compress(len(t).to_bytes(4, 'little') + t + bytes(body), 9, mtime=0)); print('crew.bin', os.path.getsize(path))
