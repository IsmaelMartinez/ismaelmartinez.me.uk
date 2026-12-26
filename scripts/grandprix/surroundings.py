"""
What stands round each circuit: OpenStreetMap's grandstands, buildings, woods, water and roads, and the real
lie of the land from the public terrain tiles, packed into src/games/grandprix/assets/land/<id>.bin.

    python3 scripts/grandprix/surroundings.py [id ...]      GP_CACHE=<dir> keeps the downloads

The file is gzipped: a uint32 length, a JSON header, then the sections it lists. Everything is in the game's
axes (x east, z south), metres from the origin the plan in circuits.data.ts uses; int16 streams are decimetres.
"""
import gzip, io, json, math, os, re, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
import places

TILES = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{}/{}/{}.png'
OUT = os.path.join(places.ROOT, 'src/games/grandprix/assets/land')
REACH, CELL, STEP = 1040, 8, 20
FAR, FARSTEP = 9000, 180
GRASS, WOOD, WATER, TOWN, YARD, FIELD, SAND, SCRUB, PAVED = range(9)
MOST = 5200

def heights(name, x, y, z):
    """Ground level at points east and north of the origin."""
    lat0, lon0 = places.centre(name); kx, ky = places.scale(name)
    n = 2 ** z
    u = (lon0 + x / kx + 180) / 360 * n
    la = np.radians(lat0 + y / ky)
    v = (1 - np.log(np.tan(la) + 1 / np.cos(la)) / np.pi) / 2 * n
    px, py = u * 256 - 0.5, v * 256 - 0.5
    a0, b0 = int(px.min() // 256), int(py.min() // 256)
    a1, b1 = int((px.max() + 1) // 256), int((py.max() + 1) // 256)
    big = np.zeros(((b1 - b0 + 1) * 256, (a1 - a0 + 1) * 256))
    for a in range(a0, a1 + 1):
        for b in range(b0, b1 + 1):
            t = np.asarray(Image.open(io.BytesIO(places.get(TILES.format(z, a, b), f'dem-{z}-{a}-{b}.png'))).convert('RGB'), float)
            big[(b - b0) * 256:(b - b0 + 1) * 256, (a - a0) * 256:(a - a0 + 1) * 256] = t[..., 0] * 256 + t[..., 1] + t[..., 2] / 256 - 32768
    return nd.map_coordinates(big, [py - b0 * 256, px - a0 * 256], order=1)

def simplify(p, tol):
    if len(p) < 3: return p
    a, b = p[0], p[-1]
    d = b - a; L = np.hypot(*d)
    off = np.abs(d[0] * (p[:, 1] - a[1]) - d[1] * (p[:, 0] - a[0])) / L if L > 1e-6 else np.hypot(*(p - a).T)
    k = int(off.argmax())
    return np.array([a, b]) if off[k] < tol else np.vstack([simplify(p[:k + 1], tol)[:-1], simplify(p[k:], tol)])

def rings(lines):
    """Joins the ways of a multipolygon end to end."""
    out, lines = [], [l for l in lines if len(l) > 1]
    while lines:
        r = lines.pop(0)
        while np.hypot(*(r[0] - r[-1])) > 0.5:
            for k, l in enumerate(lines):
                if np.hypot(*(l[0] - r[-1])) < 0.5: r = np.vstack([r, l[1:]]); break
                if np.hypot(*(l[-1] - r[-1])) < 0.5: r = np.vstack([r, l[-2::-1]]); break
            else: break
            lines.pop(k)
        out.append(r)
    return out

area = lambda p: 0.5 * float(np.dot(p[:, 0], np.roll(p[:, 1], -1)) - np.dot(p[:, 1], np.roll(p[:, 0], -1)))

def number(s):
    m = re.match(r'\s*([\d.]+)', s or '')
    return float(m[1]) if m else 0

def storeys(name, t, size, seed):
    h = number(t.get('height')) or number(t.get('building:levels')) * 3.1 + (1.5 if t.get('building:levels') else 0)
    if h: return min(h, 230)
    kind = t.get('building', 'yes'); r = (seed * 2654435761 % 1000) / 1000
    if kind in ('garage', 'garages', 'shed', 'hut', 'kiosk', 'toilets', 'roof', 'carport'): return 3
    if kind in ('industrial', 'warehouse', 'hangar', 'retail', 'supermarket'): return 8 + 3 * r
    if kind in ('apartments', 'hotel', 'office'): return (22 if name == 'monaco' else 13) + 12 * r
    if name == 'monaco': return 10 + 16 * r if size > 90 else 6
    if kind in ('house', 'detached', 'semidetached_house', 'terrace', 'residential', 'farm', 'bungalow'): return 5 + 2.5 * r
    return 4 if size < 60 else 6 + 2 * r if size < 260 else 8 + 4 * r

def slices(poly, track):
    """A grandstand as two lines, the foot of the seats and the back of them: cut across its long side every so often."""
    c = poly - poly.mean(0); best = None
    for e in range(len(poly)):
        d = np.roll(poly, -1, 0)[e] - poly[e]
        if np.hypot(*d) < 1: continue
        d = d / np.hypot(*d); u = c @ d; v = c @ np.array([-d[1], d[0]])
        size = np.ptp(u) * np.ptp(v)
        if best is None or size < best[0]: best = (size, d if np.ptp(u) >= np.ptp(v) else np.array([-d[1], d[0]]))
    if best is None: return None
    d = best[1]; e = np.array([-d[1], d[0]]); m = poly.mean(0); u = c @ d; v = c @ e
    if np.ptp(u) < 8 or np.ptp(v) < 2.5: return None
    # A square-looking one still faces the road, whichever way it is a little longer.
    near = lambda q: np.hypot(*(track - q).T).min()
    if np.ptp(v) > 0.7 * np.ptp(u):
        side = [near(m + d * np.ptp(u) / 2), near(m - d * np.ptp(u) / 2)]; front = [near(m + e * np.ptp(v) / 2), near(m - e * np.ptp(v) / 2)]
        if min(side) < min(front): d, e = e, -d; u, v = v, -u
    s = 1 if near(m + e * (v.max())) < near(m + e * (v.min())) else -1
    k = max(2, int(np.ptp(u) / 9) + 1); A, B = [], []
    for q in np.linspace(u.min() + 0.4, u.max() - 0.4, k):
        hits = []
        for i in range(len(u)):
            j = (i + 1) % len(u)
            if (u[i] - q) * (u[j] - q) < 0: hits.append(v[i] + (v[j] - v[i]) * (q - u[i]) / (u[j] - u[i]))
        if len(hits) < 2: continue
        lo, hi = min(hits), max(hits)
        f, b = (hi, lo) if s > 0 else (lo, hi)
        if abs(f - b) > 34: b = f + math.copysign(34, b - f)
        A.append(m + d * q + e * f); B.append(m + d * q + e * b)
    return (np.array(A), np.array(B)) if len(A) > 1 else None

def build(name):
    lat, lon = places.centre(name); kx, ky = places.scale(name); width, plan = places.plan(name)
    road = np.vstack([plan, plan[:1]])[:, :2]
    fine = np.concatenate([np.linspace(road[i], road[i + 1], max(2, int(np.hypot(*(road[i + 1] - road[i])) / 5)), endpoint=False) for i in range(len(plan))])
    lo, hi = road.min(0) - REACH, road.max(0) + REACH
    away = lambda p: np.hypot(fine[:, None, 0] - p[None, ::max(1, len(p) // 12), 0], fine[:, None, 1] - p[None, ::max(1, len(p) // 12), 1]).min()

    # ---- the land
    nx, nz = (np.ceil((hi - lo) / STEP).astype(int) + 1)
    X, Y = np.meshgrid(lo[0] + np.arange(nx) * STEP, hi[1] - np.arange(nz) * STEP)
    raw = heights(name, X, Y, 14)
    smooth = nd.gaussian_filter(raw, 1.6)
    # The plan carries its own levels; the land is moved to meet them.
    at = heights(name, plan[:, 0], plan[:, 1], 14)
    lift = float(np.median(plan[:, 2] - at)); print(f'  {name}: land moved {lift:+.1f} m, spread {np.std(plan[:, 2] - at):.1f}', end=' ')
    fx = np.arange(-FAR, FAR + 1, FARSTEP); mid = (lo + hi) / 2
    FX, FY = np.meshgrid(mid[0] + fx, mid[1] - fx)
    farh = nd.gaussian_filter(heights(name, FX, FY, 11), 0.7)

    # ---- what covers it
    cw, ch = (np.ceil((hi - lo) / CELL).astype(int))
    cover = np.zeros((ch, cw), np.uint8)
    cells = lambda p: [((x - lo[0]) / CELL, (hi[1] - y) / CELL) for x, y in p]
    def fill(outer, inner, value, where=None):
        im = Image.new('L', (cw, ch)); d = ImageDraw.Draw(im)
        for r in outer:
            if len(r) > 2: d.polygon(cells(r), fill=1)
        for r in inner:
            if len(r) > 2: d.polygon(cells(r), fill=0)
        m = np.asarray(im) > 0
        (cover if where is None else where)[m] = value
    xy = lambda g: np.array([[(q['lon'] - lon) * kx, (q['lat'] - lat) * ky] for q in g if q])
    KIND = {'forest': WOOD, 'residential': TOWN, 'commercial': YARD, 'industrial': YARD, 'retail': YARD, 'construction': YARD, 'farmland': FIELD, 'farmyard': YARD,
            'orchard': SCRUB, 'vineyard': SCRUB, 'allotments': TOWN, 'railway': YARD, 'religious': TOWN, 'basin': WATER, 'reservoir': WATER}
    NAT = {'wood': WOOD, 'water': WATER, 'scrub': SCRUB, 'heath': SCRUB, 'sand': SAND, 'beach': SAND, 'bare_rock': SAND}
    order = {TOWN: 0, FIELD: 1, YARD: 2, SAND: 3, SCRUB: 4, WOOD: 5, PAVED: 6, WATER: 7}
    areas, stands, blocks, roads, trees, marks, coast, pit = [], [], [], [], [], [], [], []
    box = lambda p: (p[:, 0].max() > lo[0]) and (p[:, 0].min() < hi[0]) and (p[:, 1].max() > lo[1]) and (p[:, 1].min() < hi[1])
    for e in places.osm(name):
        t = e.get('tags', {}); label = t.get('name', '')
        if e['type'] == 'node':
            p = np.array([(e['lon'] - lon) * kx, (e['lat'] - lat) * ky])
            if t.get('natural') == 'tree': trees.append(p)
            elif t.get('man_made') in ('tower', 'water_tower', 'mast', 'chimney', 'lighthouse', 'communications_tower') or t.get('attraction') == 'big_wheel':
                marks.append({'kind': t.get('attraction') or t['man_made'], 'p': p, 'h': number(t.get('height'))})
            continue
        if e['type'] == 'way': outer, inner = [xy(e['geometry'])], []
        else:
            ms = [m for m in e.get('members', []) if m.get('geometry')]
            outer, inner = rings([xy(m['geometry']) for m in ms if m.get('role') != 'inner']), rings([xy(m['geometry']) for m in ms if m.get('role') == 'inner'])
        outer = [r for r in outer if len(r) > 1 and box(r)]
        if not outer: continue
        g = outer[0]
        if t.get('natural') == 'coastline': coast.append(g); continue
        if t.get('natural') == 'tree_row':
            L = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(g, axis=0).T))])
            trees += [np.array([np.interp(q, L, g[:, 0]), np.interp(q, L, g[:, 1])]) for q in np.arange(0, L[-1], 8)]; continue
        if t.get('attraction') == 'big_wheel' or t.get('man_made') in ('tower', 'water_tower', 'chimney', 'communications_tower'):
            marks.append({'kind': t.get('attraction') or t['man_made'], 'p': g.mean(0), 'h': number(t.get('height'))}); continue
        if t['highway'] == 'raceway' if 'highway' in t else False:
            if re.search(r'sopraelevata|alta velocit', label, re.I) and len(g) > 2: marks.append({'kind': 'banking', 'p': g.mean(0), 'h': 0, 'line': simplify(g, 0.3)})
        if t.get('building') and re.search(r'biosph', label, re.I): marks.append({'kind': 'biosphere', 'p': g.mean(0), 'h': 62}); continue
        if 'highway' in t:
            if t.get('area') == 'yes': areas.append((PAVED, outer, inner)); continue
            if t['highway'] == 'raceway' and re.search(r'pit|stand|box|via dei', label, re.I): pit.append(g)
            w = {'motorway': 12, 'trunk': 11, 'primary': 10, 'secondary': 8, 'tertiary': 7, 'residential': 6, 'unclassified': 6, 'service': 4.5, 'raceway': 9, 'track': 3, 'pedestrian': 5, 'motorway_link': 6, 'living_street': 5}.get(t['highway'])
            if w and t.get('tunnel') not in ('yes',) and not (t['highway'] == 'raceway' and away(g) < 7): roads.append((w, g))
            continue
        if t.get('railway'): roads.append((-4, g)); continue
        stand = t.get('leisure') == 'bleachers' or t.get('building') in ('grandstand', 'stadium') or ('building' in t and re.search(r'tribun|tribün|grandstand|\bstand\b|gradas?\b|arquibancad', label, re.I))
        if stand:
            for r in outer:
                r = r[:-1] if np.hypot(*(r[0] - r[-1])) < 0.1 else r
                if len(r) > 2 and abs(area(r)) > 45 and away(r) < 260:
                    s = slices(r, fine)
                    if s: stands.append((s, t.get('building') == 'grandstand' or t.get('covered') == 'yes', away(r)))
            continue
        if 'building' in t or 'building:part' in t:
            if 'building' not in t: continue
            for r in outer:
                r = r[:-1] if np.hypot(*(r[0] - r[-1])) < 0.1 else r
                r = simplify(np.vstack([r, r[:1]]), 0.9)[:-1]
                size = abs(area(r)) if len(r) > 2 else 0
                if size < 24: continue
                blocks.append((r, storeys(name, t, size, e['id']), size, away(r), t.get('building'), label))
            continue
        if t.get('amenity') == 'parking': areas.append((PAVED, outer, inner))
        elif t.get('aeroway') in ('runway', 'taxiway', 'apron'):
            if len(g) > 3 and np.hypot(*(g[0] - g[-1])) < 1: areas.append((PAVED, outer, inner))
            else: roads.append((40 if t['aeroway'] == 'runway' else 12, g))
        elif t.get('landuse') in KIND: areas.append((KIND[t['landuse']], outer, inner))
        elif t.get('natural') in NAT: areas.append((NAT[t['natural']], outer, inner))
        elif t.get('waterway') in ('river', 'canal') and len(g) > 1:
            w = 10; n = np.gradient(g, axis=0); n = np.stack([-n[:, 1], n[:, 0]], 1) / (np.hypot(*n.T)[:, None] + 1e-9)
            areas.append((WATER, [np.vstack([g + n * w / 2, (g - n * w / 2)[::-1]])], []))
        elif t.get('waterway') == 'riverbank': areas.append((WATER, outer, inner))
    for kind, outer, inner in sorted(areas, key=lambda a: order[a[0]]): fill(outer, inner, kind)
    if coast:
        # The sea is what the coastline walls off and the terrain puts at or below nought.
        im = Image.new('L', (cw, ch)); d = ImageDraw.Draw(im)
        for r in coast: d.line(cells(r), fill=1, width=2)
        parts, many = nd.label(np.asarray(im) == 0)
        cx, cy = np.meshgrid(lo[0] + (np.arange(cw) + .5) * CELL, hi[1] - (np.arange(ch) + .5) * CELL)
        z = heights(name, cx, cy, 14)
        for k in range(1, many + 1):
            m = parts == k
            if m.sum() > 60 and np.median(z[m]) <= 0.5: cover[nd.binary_dilation(m, iterations=1)] = WATER
    # Not under the road, whatever the map says.
    im = Image.new('L', (cw, ch)); ImageDraw.Draw(im).line(cells(road), fill=1, width=max(2, round(26 / CELL)), joint='curve')
    cover[(np.asarray(im) > 0) & (cover == WATER)] = GRASS
    wet = cover == WATER; parts, many = nd.label(wet)
    size = nd.sum(wet, parts, range(1, many + 1)) if many else []
    for k, s in enumerate(size, 1):
        if s < 6: cover[parts == k] = GRASS
    wet = cover == WATER

    # ---- the level of the water, carried a little way ashore
    j = np.clip(((np.arange(nz) * STEP) / CELL).astype(int), 0, ch - 1); i = np.clip(((np.arange(nx) * STEP) / CELL).astype(int), 0, cw - 1)
    share = nd.zoom(wet.astype(float), 1, order=0)[np.ix_(j, i)]
    level = np.full((nz, nx), -32768, np.int16); sea = lift
    if wet.any():
        w = nd.uniform_filter(share, 3); s = nd.gaussian_filter(share, 6); lev = nd.gaussian_filter(np.where(share > 0, np.minimum(raw, nd.minimum_filter(raw, 3) + 1), 0), 6) / np.maximum(s, 1e-9)
        lev = np.where(lev < 1.2, 0, lev) if coast else lev
        ok = (s > 0.004) & (nd.maximum_filter(share, 7) > 0)
        lev = lev + lift
        # The heights are too coarse to be trusted by the water's edge, and a lake may never stand over the
        # road: each stretch of water goes down, all of it together, until it is well below any track beside it.
        ground = np.hypot(X[ok][:, None] - plan[None, :, 0], Y[ok][:, None] - plan[None, :, 1])
        over = np.where(ground < 70, lev[ok][:, None] - (plan[None, :, 2] - 1.6), 0).max(1)
        bodies, _ = nd.label(ok); tide = coast and (np.abs(lev - lift) < 0.7); down = np.zeros_like(lev)
        for k in range(1, bodies.max() + 1): down[bodies == k] = max(0, over[bodies[ok] == k].max())
        if coast and (ok & tide).any(): sea -= down[ok & tide].max(); down[ok & tide] = lift - sea
        lev = lev - down; print(f'water down {down.max():.1f}', end=' ')
        level[ok] = np.clip(np.round(lev[ok] * 10), -32000, 32000)

    # ---- pits: which side of the start they are on
    ahead = road[1] - road[0]; k = 1
    ahead = fine[12] - fine[0]; ahead = ahead / np.hypot(*ahead); right = np.array([ahead[1], -ahead[0]]); votes = 0
    for g in pit:
        for q in g:
            u, v = (q - fine[0]) @ ahead, (q - fine[0]) @ right
            if abs(u) < 260 and 5 < abs(v) < 70: votes += np.sign(v)

    # ---- pack
    stands = [s for s in stands if s[2] > 4]
    keep = [b for b in blocks if b[3] > 9 and (b[3] < 900 or b[1] > 34)]
    keep.sort(key=lambda b: -(b[2] * b[1]) ** 0.6 / (b[3] + 60)); keep = keep[:MOST]
    dm = lambda p: np.round(np.stack([p[:, 0], -p[:, 1]], 1) * 10).astype(int).ravel().tolist()
    B, R, T, N = [], [], [], []
    for r, h, size, _, kind, _ in keep:
        if area(r) < 0: r = r[::-1]
        if len(r) > 60 or np.abs(r).max() > 3200: continue
        style = 1 if kind in ('industrial', 'warehouse', 'hangar', 'retail', 'supermarket', 'roof', 'garage', 'garages', 'shed') or (size > 1500 and h < 14) else 2 if h > 24 or kind in ('office', 'hotel') else 0
        B += [len(r), round(h * 10), style, *dm(r)]
    for w, g in roads:
        if away(g) > 1000: continue
        q = simplify(g, 1.5); q = q[(np.abs(q) < 3200).all(1)]
        for a in range(0, len(q) - 1, 90): R += [len(q[a:a + 91]), round(w * 10), *dm(q[a:a + 91])]
    for (a, b), roof, _ in stands: N += [len(a), int(bool(roof)), *dm(a), *dm(b)]
    trees = np.array([p for p in trees if (p > lo).all() and (p < hi).all() and np.abs(p).max() < 3200]) if trees else np.zeros((0, 2))
    if len(trees) > 4000: trees = trees[np.argsort([np.hypot(*(fine[::6] - p).T).min() for p in trees])[:4000]]
    if len(trees): T = dm(trees)
    def delta(a): return np.diff(a.astype(np.int32), axis=1, prepend=0).astype(np.int16)
    dec = lambda a: np.clip(np.round((a + lift) * 10), -32000, 32000)
    data = {'height': delta(dec(smooth)), 'level': level, 'cover': cover, 'far': delta(dec(farh)), 'buildings': np.array(B, np.int16), 'roads': np.array(R, np.int16), 'stands': np.array(N, np.int16), 'trees': np.array(T, np.int16)}
    seen = []
    marks = [m for m in marks if (m['p'] > lo).all() and (m['p'] < hi).all()]
    for m in marks:
        if 'line' in m or all(np.hypot(*(m['p'] - q['p'])) > 25 for q in seen): seen.append(m)
    head = {'x0': round(float(lo[0]), 1), 'z0': round(float(-hi[1]), 1), 'step': STEP, 'nx': int(nx), 'nz': int(nz), 'cell': CELL, 'cw': int(cw), 'ch': int(ch), 'farStep': FARSTEP, 'farN': len(fx), 'farX': round(float(mid[0] - FAR), 1), 'farZ': round(float(-mid[1] - FAR), 1),
            'sea': round(sea, 1) if coast else None, 'marks': [{'kind': m['kind'], 'x': round(float(m['p'][0])), 'z': round(float(-m['p'][1])), 'h': m['h'], **({'line': [round(float(c), 1) for q in m['line'] for c in (q[0], -q[1])]} if 'line' in m else {})} for m in seen if m['kind'] != 'mast' or m['h'] > 45], 'sections': []}
    blob = b''
    for k, v in data.items():
        body = v.astype(v.dtype.newbyteorder('<')).tobytes(); body += b'\0' * (-len(body) % 4)
        head['sections'].append([k, 'u1' if v.dtype == np.uint8 else 'i2', int(v.size), len(blob)]); blob += body
    text = json.dumps(head, separators=(',', ':')).encode(); text += b' ' * (-(len(text) + 4) % 4)
    os.makedirs(OUT, exist_ok=True)
    packed = gzip.compress(len(text).to_bytes(4, 'little') + text + blob, 9, mtime=0)
    open(os.path.join(OUT, name + '.bin'), 'wb').write(packed)
    print(f'stands {len(stands)} buildings {len(keep)}/{len(blocks)} roads {len(roads)} trees {len(trees)} water {wet.mean():.0%} wood {(cover == WOOD).mean():.0%} pits {"right" if votes > 0 else "left" if votes < 0 else "?"} marks {[m["kind"] for m in head["marks"]]} {len(packed) // 1024} kB', flush=True)

if __name__ == '__main__':
    for n in sys.argv[1:] or places.IDS: build(n)
