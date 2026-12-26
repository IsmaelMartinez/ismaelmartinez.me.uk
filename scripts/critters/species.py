"""Grows the trees nobody has scanned for free: each species by its own habit, bark and leaf.

A crown is a set of clumps filling an outline; branches grow towards the light in
them (space colonisation), thicken down to the trunk, and carry leaves on their
twigs. `grow` returns the mesh that `land.py` plants. The Grand Prix grew its
trees with this too until it moved to `scripts/grandprix/grow.py`.
"""
import math
import numpy as np
from scipy.spatial import cKDTree

# Crown outlines: radius (0 to 1) at a height in the crown (0 to 1).
dome = lambda t: np.sqrt(np.clip(1 - (2 * t - 0.8) ** 2 / 1.45, 0, 1))
egg = lambda t: np.clip(np.sin(math.pi * np.clip(t * 0.9 + 0.08, 0, 1)) ** 0.7, 0, 1)
column = lambda t: np.clip(np.minimum(1, 0.35 + t * 2.4) * np.minimum(1, (1.02 - t) * 2.2) ** 0.8, 0, 1)
spire = lambda t: np.clip((1.02 - t) ** 0.85 * np.minimum(1, 0.55 + t * 4), 0, 1)
table = lambda t: np.clip(1 - 0.75 * t ** 2, 0.15, 1)

GREY, BROWN, RED, PALE, WHITE = (0.13, 0.11, 0.09), (0.085, 0.06, 0.042), (0.17, 0.085, 0.05), (0.40, 0.34, 0.27), (0.62, 0.60, 0.56)
# h height, w crown radius, base where the crown starts, clumps how many and how big (flat squashes them), top how far up the
# trunk stays one stem, leaf length and width, per leaves to a twig, hang metres of trailing shoot.
SPECIES = {
    'oak': dict(h=18, w=9.5, base=0.17, line=dome, clumps=62, size=2.1, flat=0.78, top=0.42, leaf=(0.17, 0.10), per=17, col=(0.075, 0.125, 0.026), bark=GREY, girth=0.55),
    'maple': dict(h=16, w=6.6, base=0.16, line=egg, clumps=58, size=1.75, flat=0.85, top=0.6, leaf=(0.15, 0.125), per=24, col=(0.085, 0.155, 0.030), bark=GREY, girth=0.36),
    'beech': dict(h=25, w=6.8, base=0.24, line=egg, clumps=105, size=1.9, flat=0.75, top=0.8, leaf=(0.17, 0.11), per=17, col=(0.070, 0.135, 0.026), bark=(0.13, 0.125, 0.11), girth=0.42),
    'birch': dict(h=17, w=3.8, base=0.24, line=egg, clumps=60, size=1.05, flat=0.8, top=0.93, leaf=(0.12, 0.08), per=9, col=(0.115, 0.175, 0.036), bark=WHITE, girth=0.19, hang=0.9, marks=True),
    'poplar': dict(h=25, w=2.5, base=0.07, line=column, clumps=105, size=1.0, flat=1.7, top=0.95, leaf=(0.14, 0.12), per=11, col=(0.080, 0.140, 0.030), bark=GREY, girth=0.36, rise=0.8),
    'willow': dict(h=14, w=7.6, base=0.34, line=dome, clumps=44, size=1.7, flat=0.7, top=0.4, leaf=(0.20, 0.045), per=5, col=(0.135, 0.185, 0.050), bark=BROWN, girth=0.5, hang=4.6),
    'umbrella': dict(h=16, w=7.6, base=0.70, fork=0.8, line=table, clumps=48, size=1.55, flat=0.55, top=0.62, leaf=(0.22, 0.035), per=30, col=(0.055, 0.105, 0.026), bark=RED, girth=0.36, spike=True),
    'cypress': dict(h=17, w=1.5, base=0.03, line=column, clumps=125, size=0.62, flat=2.2, top=0.96, leaf=(0.16, 0.05), per=20, col=(0.030, 0.060, 0.022), bark=BROWN, girth=0.24, rise=1.0),
    'holm': dict(h=10, w=5.6, base=0.17, line=dome, clumps=58, size=1.4, flat=0.8, top=0.4, leaf=(0.11, 0.06), per=26, col=(0.040, 0.068, 0.024), bark=BROWN, girth=0.36),
    'gum': dict(h=24, w=7.8, base=0.36, line=egg, clumps=36, size=1.75, flat=0.6, top=0.5, leaf=(0.24, 0.05), per=15, col=(0.085, 0.115, 0.055), bark=PALE, girth=0.46, hang=0.9),
    'thorn': dict(h=8, w=6.2, base=0.66, line=table, clumps=40, size=1.25, flat=0.33, top=0.14, fork=0.9, stems=5, leaf=(0.09, 0.045), per=26, col=(0.085, 0.120, 0.036), bark=BROWN, girth=0.26),
    'canopy': dict(h=16, w=9.6, base=0.42, line=dome, clumps=62, size=1.9, flat=0.5, top=0.2, fork=0.9, stems=4, leaf=(0.15, 0.09), per=20, col=(0.070, 0.145, 0.024), bark=GREY, girth=0.46),
    'sugi': dict(h=28, w=4.9, base=0.12, line=spire, clumps=330, size=0.95, flat=0.9, top=0.98, leaf=(0.24, 0.07), per=9, col=(0.045, 0.085, 0.024), bark=RED, girth=0.42, spike=True),
    'bloom': dict(h=11, w=6.2, base=0.28, line=dome, clumps=52, size=1.4, flat=0.65, top=0.28, leaf=(0.13, 0.10), per=15, col=(0.080, 0.125, 0.034), flower=(0.30, 0.17, 0.52), bark=GREY, girth=0.32),
    'parana': dict(h=22, w=6.6, base=0.62, line=None, clumps=0, size=0.85, flat=0.75, top=1.0, leaf=(0.24, 0.05), per=34, col=(0.040, 0.075, 0.026), bark=BROWN, girth=0.42, spike=True),
}

def skeleton(s, rng):
    """Branch nodes, each with the one it grew from, and the points the crown fills."""
    H, w, base = s['h'], s['w'], s['base'] * s['h']
    if s['line']:
        t = np.sort(rng.random(s['clumps'] * 3)); keep = rng.random(len(t)) < s['line'](t) ** 1.3 + 0.12
        t = rng.permutation(t[keep])[:s['clumps']]
        a = np.arange(len(t)) * 2.39996 + rng.normal(0, 0.4, len(t))
        r = (w - s['size'] * 0.7) * s['line'](t) * np.sqrt(rng.uniform(0.12, 1.0, len(t))) * rng.uniform(0.82, 1.1, len(t))
        c = np.stack([r * np.cos(a), r * np.sin(a), base + t * (H - base - s['size'] * s['flat'] * 0.6)], 1)
        size = s['size'] * rng.uniform(0.65, 1.3, len(t)) * (0.55 + 0.45 * s['line'](t))
    else:  # a candelabra: whorls of bare arms that end in upturned tufts
        c, size = [], []
        for ring, (z, reach) in enumerate([(0.66, 0.78), (0.75, 1.0), (0.84, 0.94), (0.92, 0.66)]):
            for k in range(8):
                a = k * math.pi / 4 + ring * 0.4 + rng.normal(0, 0.1)
                for out in (1.0, 0.8): c.append([w * reach * out * math.cos(a), w * reach * out * math.sin(a), H * z + out * 1.1 + rng.normal(0, 0.25)]); size.append(s['size'] * out)
        c.append([0, 0, H * 0.97]); size.append(1.1); c, size = np.array(c), np.array(size)
    each = 46
    d = rng.normal(size=(len(c), each, 3)); d /= np.linalg.norm(d, axis=2, keepdims=True)
    light = (c[:, None] + d * (rng.random((len(c), each, 1)) ** (1 / 3)) * size[:, None, None] * np.array([1, 1, s['flat']])).reshape(-1, 3)
    light = light[light[:, 2] > 0.5]
    step = max(0.16, H / 75); top = s['top'] * H
    n = int(top / step); z = np.arange(n + 1) * step
    bend = np.cumsum(rng.normal(0, 0.035 if s['top'] < 0.7 else 0.008, (n + 1, 2)), 0) * step * 3
    P = [np.array([bend[k, 0], bend[k, 1], z[k]]) for k in range(n + 1)]; parent = [max(0, k - 1) for k in range(n + 1)]
    first = int(s.get('fork', 0.72) * base / step) if s['line'] else int(0.6 * H / step)
    first = min(first, int(0.8 * n))
    if s.get('stems'):  # it forks low, into a few leaning stems that carry the crown
        for k in range(s['stems']):
            a = k * 2 * math.pi / s['stems'] + rng.normal(0, 0.25); last, p = n, P[n].copy()
            goal = np.array([math.cos(a), math.sin(a), 0]) * w * rng.uniform(0.3, 0.55) + [0, 0, base * 1.04]
            for q in range(int(np.linalg.norm(goal - p) / step)):
                to = goal - p; to = to / np.linalg.norm(to) + [0, 0, 0.35 - 0.05 * q] + rng.normal(0, 0.16, 3)
                p = p + to / np.linalg.norm(to) * step; P.append(p); parent.append(last); last = len(P) - 1
    alive = light.copy(); P = np.array(P); parent = np.array(parent)
    for _ in range(260):
        if len(alive) < 8: break
        near, who = cKDTree(P[first:]).query(alive); who += first
        ok = near > step * 1.5
        alive, who = alive[ok], who[ok]
        if not len(alive): break
        pull = np.zeros_like(P); v = alive - P[who]; v /= np.linalg.norm(v, axis=1, keepdims=True)
        np.add.at(pull, who, v); grown = np.unique(who)
        d = pull[grown] + rng.normal(0, 0.12, (len(grown), 3)); d /= np.linalg.norm(d, axis=1, keepdims=True)
        back = P[grown] - P[parent[grown]]; back /= np.maximum(np.linalg.norm(back, axis=1, keepdims=True), 1e-6)
        d = d + 0.45 * back + np.array([0, 0, s.get('rise', 0.12)]); d /= np.linalg.norm(d, axis=1, keepdims=True)
        new = P[grown] + d * step
        fresh = cKDTree(P).query(new)[0] > step * 0.35
        if not fresh.any(): break
        P = np.vstack([P, new[fresh]]); parent = np.append(parent, grown[fresh])
    return P, parent, light, step

def grow(kind, seed=7):
    """Vertices, quads and a colour for each vertex: wood first, then leaves."""
    s = SPECIES[kind]; rng = np.random.default_rng(seed)
    P, parent, light, step = skeleton(s, rng)
    n = len(P); area = np.zeros(n); kids = np.bincount(parent[1:], minlength=n)
    for k in range(n - 1, 0, -1):
        area[k] = max(area[k], 0.012 ** 2.3); area[parent[k]] += area[k]
    R = area ** (1 / 2.3); R *= s['girth'] / R[0]; R = np.maximum(R, 0.011)
    R *= 1 + 0.55 * np.exp(-P[:, 2] / (0.05 * s['h']))
    # wood
    A, B = P[parent[1:]], P[1:]; ra, rb = np.minimum(R[parent[1:]], R[1:] * 1.35), R[1:]
    d = B - A; d /= np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-6)
    u = np.cross(d, np.where(np.abs(d[:, 2:]) > 0.9, [[1.0, 0, 0]], [[0, 0, 1.0]])); u /= np.linalg.norm(u, axis=1, keepdims=True); w = np.cross(d, u)
    S = 9; ang = np.arange(S) * 2 * math.pi / S
    ring = u[:, None] * np.cos(ang)[None, :, None] + w[:, None] * np.sin(ang)[None, :, None]
    V = np.concatenate([A[:, None] + ring * ra[:, None, None], B[:, None] + d[:, None] * (rb * 0.3)[:, None, None] + ring * rb[:, None, None]], 1).reshape(-1, 3)
    k = np.arange(len(A))[:, None] * 2 * S; a = np.arange(S)[None]; b = (a + 1) % S
    F = np.stack([k + a, k + b, k + S + b, k + S + a], 2).reshape(-1, 4)
    tone = rng.uniform(0.86, 1.12, (len(A), 2 * S, 1)) * np.array(s['bark'])
    thin = np.clip((0.07 - rb) / 0.06, 0, 1)[:, None, None]
    if s.get('marks'): tone = np.where(rng.random((len(A), 1, 1)) < 0.16 + 0.4 * (P[1:, 2] < 1.0)[:, None, None], tone * 0.16, tone)
    C = (tone * (1 - thin) + np.array(BROWN) * thin).reshape(-1, 3)
    # leaves, on the twigs, and along the shoots that hang from them
    twig = P[(R < 0.05) & (P[:, 2] > s['base'] * s['h'] * 0.8)]
    near = cKDTree(twig).query(light)[0]
    seat = np.concatenate([np.repeat(twig, s['per'], 0), np.repeat(light[near < step * 4], s['per'], 0)])
    seat = seat + rng.normal(0, 0.24 if s['size'] > 0.8 else 0.16, seat.shape) * [1, 1, 0.8 if s['flat'] < 0.7 else 1]
    if s.get('hang'):
        m = min(len(light), 1900 if s['hang'] > 2 else 1100); root = light[rng.permutation(len(light))[:m]]
        outer = np.clip(np.hypot(root[:, 0], root[:, 1]) / s['w'], 0.2, 1)
        long = s['hang'] * outer * rng.uniform(0.35, 1.0, m); q = 46 if s['hang'] > 2 else 16
        f = rng.random((m, q)); hang = root[:, None] + np.stack([0.06 * root[:, 0:1] * f, 0.06 * root[:, 1:2] * f, -long[:, None] * f], 2)
        hang = hang + rng.normal(0, 0.05, hang.shape); hang[..., 2] = np.maximum(hang[..., 2], 0.8 + 0.5 * rng.random((m, 1)))
        seat = np.concatenate([seat, hang.reshape(-1, 3)])
    m = len(seat); L, W = s['leaf']; size = rng.uniform(0.7, 1.3, (m, 1))
    if s.get('hang'): along = np.array([0, 0, -1.0]) + rng.normal(0, 0.42, (m, 3))
    elif s.get('rise', 0) > 0.5: along = np.array([0, 0, 1.0]) + rng.normal(0, 0.45, (m, 3))
    else: along = rng.normal(0, 1, (m, 3)) + (np.array([0, 0, 0.55]) if s.get('spike') else np.array([0, 0, -0.15]))
    along /= np.linalg.norm(along, axis=1, keepdims=True)
    side = np.cross(along, rng.normal(0, 1, (m, 3)) + np.array([0, 0, 0.0])); side /= np.linalg.norm(side, axis=1, keepdims=True)
    a, b = along * L * size * 1.5, side * W * size * 0.75
    LV = np.stack([seat, seat + a * 0.45 + b, seat + a, seat + a * 0.45 - b], 1).reshape(-1, 3)
    LF = len(V) + np.arange(m * 4).reshape(-1, 4)
    clump = np.sin(seat @ np.array([1.1, 1.7, 1.3])) * 0.09
    lc = np.array(s['col']) * (1 + clump[:, None] + rng.normal(0, 0.17, (m, 1))).clip(0.5, 1.7) * (1 + rng.normal(0, 0.07, (m, 3)))
    if s.get('flower'):
        open_ = np.sin(seat @ np.array([1.9, 1.3, 2.3])) > -0.55
        lc = np.where((open_ & (rng.random(m) < 0.86))[:, None], np.array(s['flower']) * rng.uniform(0.75, 1.3, (m, 1)), lc)
    return np.vstack([V, LV]), np.vstack([F, LF]), np.vstack([C, np.repeat(lc, 4, 0)]), len(F)
