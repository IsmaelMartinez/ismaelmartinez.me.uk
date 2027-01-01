"""Grows the trees: trunk, limbs, boughs and the leafy sprays at their ends.

Not in CI. Needs numpy:

    python3 scripts/grandprix/grow.py src/games/grandprix/assets/trees.bin

Every species is a habit: how high the crown starts, its outline, how many limbs
leave the trunk and at what angle, how they bend towards the light, how they
divide, and which spray (`sprays.py`) they carry. Two individuals of each are
grown, in metres. The game hangs the sprays as cards on these branches close to,
and photographs the same trees from eight sides for the distance (`gl/trees.ts`).

Per tree: `wood`, rings of a tapered tube (x, y, z, radius) with their parent
ring, and `cards`, (x, y, z, along, up, length, tile, how deep in the crown).
"""
import gzip, json, math, struct, sys
import numpy as np
from multiprocessing import Pool

TILES = ['maple', 'maple2', 'oak', 'oak2', 'beech', 'beech2', 'birch', 'poplar', 'willow', 'holm', 'olive', 'gum', 'thorn', 'canopy', 'bloom', 'cedar', 'fir', 'pine', 'umbrella', 'palm']
BARK = {'rough': 0, 'smooth': 1, 'birch': 2, 'red': 3}
norm = lambda v: v / max(np.linalg.norm(v), 1e-9)

# Radius of the crown (0 to 1) at a height in it (0 to 1).
dome = lambda t: math.sqrt(max(0, 1 - ((t - 0.38) / 0.64) ** 2)) if t > 0.38 else 0.72 + 0.28 * math.sin(t / 0.38 * math.pi / 2)
egg = lambda t: max(0.05, math.sin(math.pi * min(1, t * 0.86 + 0.12)) ** 0.75)
column = lambda t: min(1, 0.45 + t * 2) * min(1, (1.03 - t) * 2.4) ** 0.8
spire = lambda t: max(0.03, (1.0 - t) ** 0.86) * min(1, 0.62 + t * 3)
table = lambda t: 1 - 0.55 * t ** 2
tall = lambda t: max(0.1, 1 - 1.7 * abs(t - 0.45) ** 1.7)

# h height, w crown radius, base where the crown starts, top how far up the trunk stays one stem, limbs off the trunk,
# ang their angle from it low and high in the crown, rise how they turn up (down when negative), boughs per metre of limb, spray how long
# the leafy ends are and `gap` metres between them, sag how those hang, flat how level they lie, gaps how much of the crown is missing.
SPECIES = {
    'oak': dict(h=17, w=8.6, base=.17, top=.62, line=dome, limbs=17, ang=(78, 28), rise=.10, wild=.24, bough=.95, spray=1.45, gap=.42, tile=(2, 3), bark='rough', girth=.46, gaps=.20),
    'maple': dict(h=16, w=5.9, base=.17, top=.78, line=egg, limbs=24, ang=(66, 24), rise=.16, wild=.15, bough=1.05, spray=1.4, gap=.42, tile=(0, 1), bark='rough', girth=.30, gaps=.16),
    'beech': dict(h=24, w=6.6, base=.20, top=.86, line=egg, limbs=34, ang=(72, 26), rise=.10, wild=.14, bough=.95, spray=1.6, gap=.47, tile=(4, 5), bark='smooth', girth=.36, flat=.7, gaps=.18),
    'birch': dict(h=16, w=3.1, base=.24, top=.95, line=egg, limbs=38, ang=(58, 24), rise=.05, wild=.16, bough=2.3, spray=1.1, gap=.31, tile=(6,), bark='birch', girth=.14, sag=.75, gaps=.16),
    'poplar': dict(h=25, w=2.1, base=.06, top=.96, line=column, limbs=62, ang=(34, 16), rise=.35, wild=.08, bough=1.0, spray=1.5, gap=.52, tile=(7,), bark='rough', girth=.32, sag=-.7, gaps=.08),
    'willow': dict(h=12.5, w=5.6, base=.24, top=.5, line=dome, limbs=22, ang=(62, 12), rise=.10, wild=.20, bough=1.3, spray=1.35, gap=.58, tile=(8,), bark='rough', girth=.42, sag=1.5, trail=.80, gaps=.05),
    'umbrella': dict(h=15, w=6.4, base=.70, top=.80, line=table, limbs=20, ang=(62, 40), rise=.05, wild=.16, bough=1.45, spray=.95, gap=.27, tile=(18,), bark='red', girth=.29, sag=-.35, gaps=.10, crown=1.0),
    'cypress': dict(h=16, w=1.25, base=.03, top=.97, line=column, limbs=170, ang=(30, 14), rise=.4, wild=.06, bough=1.0, spray=.72, gap=.24, thin=.35, tile=(16,), bark='rough', girth=.15, sag=-.7, tuft=0, gaps=.03),
    'holm': dict(h=9.5, w=5.0, base=.18, top=.5, line=dome, limbs=17, ang=(72, 26), rise=.12, wild=.24, bough=1.2, spray=1.15, gap=.36, tile=(9,), bark='rough', girth=.27, gaps=.12),
    'olive': dict(h=6, w=3.4, base=.26, top=.34, line=dome, limbs=11, ang=(56, 24), rise=.12, wild=.30, bough=2.3, spray=.75, gap=.21, tile=(10,), bark='rough', girth=.30, gaps=.18),
    'gum': dict(h=23, w=6.6, base=.38, top=.62, line=tall, limbs=13, ang=(50, 24), rise=.20, wild=.26, bough=1.0, spray=1.15, gap=.28, tile=(11,), bark='smooth', girth=.30, sag=.6, tuft=.40, gaps=.22),
    'thorn': dict(h=8, w=6.0, base=.52, top=.30, line=table, limbs=8, ang=(50, 34), rise=-.10, wild=.18, bough=1.4, spray=.9, gap=.27, tile=(12,), bark='rough', girth=.22, flat=.95, crown=.7, gaps=.12),
    'canopy': dict(h=15, w=8.4, base=.34, top=.40, line=dome, limbs=14, ang=(64, 30), rise=.12, wild=.22, bough=1.2, spray=1.1, gap=.30, tile=(13,), bark='smooth', girth=.29, gaps=.14),
    'bloom': dict(h=10, w=5.6, base=.28, top=.42, line=dome, limbs=11, ang=(60, 26), rise=.14, wild=.24, bough=1.8, spray=1.1, gap=.29, tile=(14, 14, 12), bark='rough', girth=.25, gaps=.16),
    'sugi': dict(h=27, w=4.0, base=.12, top=1, line=spire, limbs=120, ang=(80, 48), rise=.14, wild=.08, bough=1.9, spray=1.6, gap=.55, tile=(15,), bark='red', girth=.36, sag=.15, gaps=.10),
    'fir': dict(h=24, w=4.6, base=.06, top=1, line=spire, limbs=132, ang=(98, 52), rise=.07, wild=.06, bough=1.9, spray=1.9, gap=.62, tile=(16,), bark='rough', girth=.30, sag=.22, flat=.9, whorl=6, gaps=.10),
    'pine': dict(h=20, w=3.6, base=.45, top=.96, line=tall, limbs=44, ang=(82, 34), rise=.18, wild=.20, bough=1.9, spray=1.55, gap=.46, tile=(17,), bark='red', girth=.23, sag=-.25, whorl=4, gaps=.22),
    'parana': dict(h=22, w=6.0, base=.66, top=1, line=table, limbs=26, ang=(80, 52), rise=.22, wild=.06, bough=1.15, spray=1.15, gap=.25, tile=(18,), bark='rough', girth=.36, sag=-.8, whorl=7, tuft=.6, gaps=.05),
    'palm': dict(h=10, palm=True, tile=(19,), bark='rough', girth=.24),
    'shrub': dict(h=2.1, w=1.5, base=.0, top=.3, line=dome, limbs=26, ang=(86, 18), rise=.16, wild=.25, bough=2.8, spray=.42, gap=.15, tuft=0, tile=(9, 5), bark='rough', girth=.05, gaps=.12),
}

class Tree:
    def __init__(self): self.rings, self.cards = [], []
    def ring(self, p, r, parent): self.rings.append((*p, r, parent)); return len(self.rings) - 1
    def card(self, p, along, up, size, tile): self.cards.append((*p, *norm(along), *norm(up), size, tile))

def side_of(d, az):
    """A direction square to `d`, turned `az` round it."""
    x = norm(np.cross(d, [0.0, 1.0, 0.0] if abs(d[1]) < 0.9 else [1.0, 0.0, 0.0])); y = np.cross(d, x)
    return x * math.cos(az) + y * math.sin(az)

def palm(s, rng):
    t = Tree(); last, p, lean = -1, np.zeros(3), norm(np.array([rng.normal(0, .05), 1, rng.normal(0, .05)])); H = s['h'] * .74
    for k in range(9):
        u = k / 8; last = t.ring(p, s['girth'] * (1.55 - .9 * min(1, u * 6) if u < .16 else .95 - .22 * u + (.16 if u > .93 else 0)), last); p = p + lean * H / 8; lean = norm(lean + [0, .01, 0])
    top = p - lean * H / 8
    for k in range(46):
        # The youngest stand up in the middle; the oldest hang brown against the trunk.
        age = k / 45; el = math.radians(82 - 128 * age ** 1.05 + rng.normal(0, 5)); az = k * 2.39996
        d = np.array([math.cos(az) * math.cos(el), math.sin(el), math.sin(az) * math.cos(el)])
        t.card(top + d * .12 + [0, .15 - .35 * age, 0], d, np.array([-math.cos(az) * math.sin(el), math.cos(el), -math.sin(az) * math.sin(el)]), 3.0 * rng.uniform(.88, 1.08) * (.8 if age > .85 else 1), 19)
    return t

def grow(name, seed):
    s = SPECIES[name]; rng = np.random.default_rng(seed)
    if s.get('palm'): return palm(s, rng)
    t = Tree(); H, W, base = s['h'], s['w'], s['base'] * s['h']; span = H - base
    # A crown is lopsided, and has holes where a bough came down.
    lob = [(rng.uniform(0, 2 * math.pi), rng.uniform(.05, .13), q) for q in (1, 2, 3)]
    holes = [(rng.uniform(0, 2 * math.pi), rng.uniform(.1, .95)) for _ in range(5)]
    def reach(az, u):
        k = 1 + sum(a * math.cos(q * (az - f)) for f, a, q in lob)
        for f, z in holes: k -= s['gaps'] * 1.5 * math.exp(-((math.atan2(math.sin(az - f), math.cos(az - f)) / .42) ** 2) - ((u - z) / .13) ** 2)
        return W * s['line'](min(1, max(0, u))) * max(.25, k)
    stem = []; p, d = np.zeros(3), np.array([rng.normal(0, .03), 1, rng.normal(0, .03)]); last = -1; n = 14; top = s['top'] * H
    for k in range(n + 1):
        u = k / n; r = s['girth'] * ((1 - u * min(.93, s['top'] * .97)) + .75 * math.exp(-u * top / .55))
        last = t.ring(p, max(.018, r), last); stem.append((p.copy(), last, r)); d = norm(d + rng.normal(0, s['wild'] * .22, 3) * [1, 0, 1] + [0, .03, 0]); p = p + d * top / n
    def on_stem(y):
        k = int(min(n - 1, max(0, np.searchsorted([q[0][1] for q in stem], y) - 1))); a, b = stem[k], stem[k + 1]; f = min(1, max(0, (y - a[0][1]) / max(1e-6, b[0][1] - a[0][1])))
        return a[0] + (b[0] - a[0]) * f, a[1], a[2] + (b[2] - a[2]) * f
    centre = np.array([0, base + span * .45, 0])
    def leaf(p, d, out, scale=1.0):
        """A spray at the end of a twig, its good side to the light."""
        sag = s.get('sag', .12); d = norm(d + np.array([0, -sag, 0]) + rng.normal(0, .16, 3)); up = np.array([0, 1.0, 0]) * (.55 + s.get('flat', .3)) + out * .55 + rng.normal(0, .42 * (1.15 - s.get('flat', .3)), 3)
        if s['line'] is spire: scale *= .38 + .80 * (1 - min(1, max(0, p[1] - base) / span)) ** .8  # smaller towards the tip
        t.card(p - d * .06, d, up - d * np.dot(up, d), s['spray'] * scale * rng.uniform(.78, 1.16), s['tile'][rng.integers(len(s['tile']))])
    def bough(p, d, long, r, last, az, deep):
        """Second and third order: a thin branch with sprays down both sides and one at its end."""
        steps = max(2, int(long / .55)); q = p.copy(); wood = r > .012; hold = 0.0
        for k in range(steps):
            f = (k + 1) / steps; d = norm(d + rng.normal(0, s['wild'] * .8, 3) + [0, s['rise'] * .35, 0]); q = q + d * long / steps
            if wood and (k % 2 or k == steps - 1): last = t.ring(q, max(.006, r * (1 - .8 * f)), last)
            hold += long / steps
            if f > s.get('tuft', .18):
                while hold > s['gap'] * (1.0 if deep else 1.0):
                    hold -= s['gap']; sg = 1 if rng.random() < .5 else -1; lat = side_of(d, rng.normal(0, .5) + (0 if sg > 0 else math.pi)); out = norm(q - centre); leaf(q, d * .75 + lat * .75 + out * .25, out)
            else: hold = min(hold, s['gap'])
            if not deep and k and steps > 3 and rng.random() < .62: bough(q, norm(d * .7 + side_of(d, rng.uniform(0, 6.28)) * .75), long * (1 - f * .55) * .52, r * .5, last, az, True)
        leaf(q, d, norm(q - centre), 1.05)
    whorl = s.get('whorl', 1); N = s['limbs']
    for k in range(N):
        g = (k // whorl) * whorl if whorl > 1 else k; u = (g + .5 * whorl) / N; u = min(.985, max(0, u ** (.92 if s['top'] > .9 else .8) + rng.normal(0, .02)))
        az = k * 2.39996 + rng.normal(0, .3) if whorl == 1 else (k % whorl) * 2 * math.pi / whorl + (k // whorl) * .7 + rng.normal(0, .18)
        y = base * s.get('crown', .82) + (top * .985 - base * s.get('crown', .82)) * u; p, last, r0 = on_stem(y)
        ang = math.radians(s['ang'][0] + (s['ang'][1] - s['ang'][0]) * u + rng.normal(0, 5)); out = np.array([math.cos(az), 0, math.sin(az)]); d = out * math.sin(ang) + np.array([0, math.cos(ang), 0])
        # As long as it takes to meet the outline of the crown.
        q, e, far = p.copy(), d.copy(), 0.0
        while far < W * 2.2 and far < H:
            q = q + e * .3; e = norm(e + [0, s['rise'] * .06, 0]); far += .3
            if q[1] > H * .985 or math.hypot(q[0], q[2]) > reach(math.atan2(q[2], q[0]), (q[1] - base) / span): break
        long = max(s['spray'] * .3, far - s['spray'] * .55) * rng.uniform(.86, 1.06); r = min(r0 * .62, .02 + .021 * long) * s.get('thin', 1); steps = max(2, int(long / .75)); q = p.copy(); hold = rng.random() * .5; first = t.ring(p + d * min(.1, r0 * .4), r, last); last = first
        for j in range(steps):
            f = (j + 1) / steps; d = norm(d + rng.normal(0, s['wild'] * .55, 3) + [0, s['rise'] * .75 / steps * 3, 0]); q = q + d * long / steps; last = t.ring(q, max(.01, r * (1 - .82 * f)), last); hold += long / steps * s['bough']
            while hold > 1 and f > (.12 if whorl > 1 or s['top'] > .9 else .22):
                hold -= 1; sg = rng.choice([-1, 1]); lat = norm(np.cross(d, [0, 1.0, 0])) * sg + [0, rng.normal(.08, .35 * (1.1 - s.get('flat', .3))), 0]
                b = norm(d * .72 + norm(lat) * .85); size = (long * (1.02 - f) * .62 + s['spray'] * .42) * rng.uniform(.75, 1.15); bough(q, b, min(size, W * .55), r * (1 - .7 * f) * .5, last, az, size < 1.3)
        leaf(q, d, norm(q - centre), 1.1)
        if s.get('trail'):  # curtains: lengths of the same hanging shoots, each begun well above the end of the last
            for _ in range(10):
                a = q + rng.normal(0, .85, 3) * [1, .35, 1] - out * (.55 + rng.uniform(0, 1.6)) - [0, .55, 0]; az = rng.uniform(0, 6.28); way = norm(out + rng.normal(0, .55, 3) * [1, .2, 1]); face = np.array([math.cos(az), 0, math.sin(az)])
                size = s['spray'] * rng.uniform(.8, 1.15); n = int(min(rng.integers(3, 13), max(3, (a[1] - rng.uniform(.8, 3.2)) / s['trail'])))
                # Begun inside the crown, a little over the shoulder and then straight down: one from mid air hangs there like washing, and one that sets out level is a wisp against the sky.
                for j in range(n):
                    fall = min(1, .58 + .30 * j); lean = norm(way * (1 - fall) + [0, .25 - 1.25 * fall, 0] + rng.normal(0, .05, 3) * [1, 0, 1]); good = way * .4 + face + [0, .9 * (1 - fall), 0]
                    t.card(a, lean, good - lean * np.dot(good, lean), size * (1 if j < n - 1 else .75), s['tile'][0]); a = a + lean * s['trail']; face = norm(face + rng.normal(0, .12, 3) * [1, 0, 1])
    q, d = stem[-1][0], norm(np.array([rng.normal(0, .1), 1, rng.normal(0, .1)]))
    if not s.get('trail'): leaf(q, d, np.array([0, 1.0, 0])); leaf(q, d + side_of(d, 1) * .5, np.array([0, 1.0, 0]))
    t.cards = [c for c in t.cards if c[1] > .5 or H < 4]
    return pruned(t, s)

def pruned(t, s):
    """Without the sprigs that stand out alone past the crown, or the bare twigs that held them."""
    if s.get('trail'): return t
    c = np.array(t.cards); mid = c[:, :3] + c[:, 3:6] * c[:, 9:10] * .5
    near = (np.linalg.norm(mid[None] - mid[:, None], axis=2) < s['spray'] * 1.05).sum(1) - 1
    t.cards = [q for q, k in zip(t.cards, near) if k >= (5 if s['line'] is not spire else 1)]; ends = np.array(t.cards)[:, :3]
    rings = t.rings; keep = [False] * len(rings)
    for k in range(len(rings) - 1, -1, -1):
        keep[k] = keep[k] or rings[k][3] > .09 or np.linalg.norm(ends - np.array(rings[k][:3]), axis=1).min() < .75
        if keep[k] and rings[k][4] >= 0: keep[int(rings[k][4])] = True
    to = np.cumsum(keep) - 1
    t.rings = [(*r[:4], int(to[int(r[4])]) if r[4] >= 0 else -1) for r, k in zip(rings, keep) if k]
    return t

def depth(cards):
    """How far inside the leaves each card is, 0 at the outside and 1 at the heart: how much of the sky the others hide from it."""
    P = cards[:, :3] + cards[:, 3:6] * cards[:, 9:10] * .5; dirs = np.array([[math.cos(a) * math.cos(e), math.sin(e), math.sin(a) * math.cos(e)] for e in (-.2, .35, .8, 1.35) for a in np.arange(6) * 1.047 + e])
    out = np.zeros(len(P))
    for d in dirs:
        rel = P[None] - P[:, None]; along = rel @ d; off = np.linalg.norm(rel - along[..., None] * d, axis=2)
        out += 1 - np.exp(-((along > .35) & (off < cards[None, :, 9] * .38)).sum(1) * .30)
    return out / len(dirs)

def raise_(name, v):
    t = grow(name, sum(map(ord, name)) * 7 + v * 101 + 3); c = np.array(t.cards); return c, np.array(t.rings), depth(c)

def pack(path):
    heads, sections, blobs, at = {}, [], [], 0
    def put(name, kind, a):
        nonlocal at
        raw = a.astype({'i2': '<i2', 'u1': 'u1', 'i1': 'i1'}[kind]).tobytes(); raw += b'\0' * (-len(raw) % 4); sections.append([name, kind, int(a.size), at]); blobs.append(raw); at += len(raw)
    with Pool() as pool: grown = dict(zip(((n, v) for n in SPECIES for v in range(2)), pool.starmap(raise_, ((n, v) for n in SPECIES for v in range(2)))))
    for name, s in SPECIES.items():
        for v in range(2):
            c, r, D = grown[name, v]; k = 32000 / (s['h'] * 1.4); key = f'{name}{v}'
            put(key + 'w', 'i2', np.concatenate([np.round(r[:, :3] * k), np.round(r[:, 3:4] * 8000), r[:, 4:5]], 1)); put(key + 'p', 'i2', np.concatenate([np.round(c[:, :3] * k), np.round(c[:, 9:10] * 4000)], 1))
            put(key + 'd', 'i1', np.round(c[:, 3:9] * 127)); put(key + 't', 'u1', np.stack([c[:, 10], np.round(D * 255)], 1)); print(f'{key:12} {len(r):5} rings {len(c):5} cards, top {(c[:, 1] + c[:, 4].clip(0) * c[:, 9]).max():5.1f} m, half width {np.hypot(c[:, 0] + c[:, 3] * c[:, 9], c[:, 2] + c[:, 5] * c[:, 9]).max():4.1f}')
        heads[name] = dict(h=s['h'], k=k, bark=BARK[s['bark']])
    head = json.dumps(dict(trees=heads, sections=sections), separators=(',', ':')).encode(); head += b' ' * (-len(head) % 4)
    open(path, 'wb').write(gzip.compress(struct.pack('<I', len(head)) + head + b''.join(blobs), 9))

if __name__ == '__main__': pack(sys.argv[1])
