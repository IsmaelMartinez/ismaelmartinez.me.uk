"""Builds src/games/grandprix/circuits.data.ts, the centrelines of the season.

Not in CI. Needs numpy, scipy and a network connection:

    python3 scripts/grandprix/circuits.py [preview.png]

The plan of each circuit comes from github.com/bacinger/f1-circuits (MIT, (c)
Tomislav Bacinger). Those are today's layouts, so the circuits that lost their
famous part are put back by hand below (`EDITS`): Tamburello without a chicane,
the old Hockenheim through the forest, the 1991 Silverstone, the Peraltada.
Adelaide is drawn from scratch. The climbs are real: EU-DEM and SRTM heights
from opentopodata.org, smoothed hard because a digital surface model sees trees.
"Close enough to feel like the place" is the brief, not survey accuracy.
"""
import json, math, os, sys, time, urllib.request
import numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.interpolate import CubicSpline

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
OUT = os.path.join(ROOT, 'src/games/grandprix/circuits.data.ts')
CACHE = os.environ.get('GP_CACHE', '/tmp/grandprix-cache')
SRC = 'https://raw.githubusercontent.com/bacinger/f1-circuits/master/f1-circuits.geojson'
STEP = 12.0  # metres between the nodes the game interpolates

def fetch(url, name):
    os.makedirs(CACHE, exist_ok=True)
    path = os.path.join(CACHE, name)
    if not os.path.exists(path):
        req = urllib.request.Request(url, headers={'User-Agent': 'circuit-builder/1.0'})
        with urllib.request.urlopen(req, timeout=60) as r, open(path, 'wb') as o:
            o.write(r.read())
    return json.load(open(path))

def arc(cx, cy, r, a0, a1, n):
    """Points on a circle, angles in degrees, for hand-drawn corners."""
    return [(cx + r * math.cos(math.radians(a)), cy + r * math.sin(math.radians(a)))
            for a in np.linspace(a0, a1, n)]

def imola(p):
    # Tamburello as one flat-out left, Villeneuve as a fast kink rather than a chicane.
    return p[:5] + [(-150, 392), (-250, 374), (-340, 338), (-415, 286), (-480, 222), (-532, 150),
                    (-585, 30), (-628, -90), (-655, -180), (-672, -262)] + p[21:]

def mexico(p):
    # The back straight runs on into the banked Peraltada.
    return p[:67] + [(-330, 77), (-440, 94), (-540, 107), (-600, 117), (-655, 135), (-702, 166),
                     (-733, 210), (-743, 262), (-733, 312), (-705, 354), (-662, 385), (-612, 398)] + p[100:]

def silverstone(p):
    # Abbey chicane, Bridge, Priory, Brooklands in place of the modern arena.
    return p[:71] + [(-262, -104), (-246, -76), (-236, -48), (-212, -26), (-176, 22), (-110, 130), (-62, 230),
                     (-34, 312), (-28, 372), (-44, 428), (-82, 470), (-122, 508), (-140, 552), (-158, 580),
                     (-186, 589)] + p[110:]

def hockenheim(p):
    # The forest: two long straights, three chicanes and the Ostkurve.
    forest = [(-120, 352), (0, 372), (200, 408), (400, 450), (560, 486), (612, 494), (642, 520), (676, 520),
              (704, 512), (800, 536), (1000, 596), (1200, 660), (1352, 706), (1398, 726), (1432, 716), (1462, 690),
              (1486, 650), (1484, 604), (1452, 566), (1400, 536), (1200, 436), (1000, 338), (850, 264), (800, 236),
              (778, 206), (748, 196), (716, 190), (600, 128), (480, 52), (380, -30), (320, -92), (278, -122)]
    return p[:19] + forest + p[71:]

# The real streets: Wakefield Road, East Terrace, Rundle Road, Dequetteville Terrace and the straight in the park.
ADELAIDE = [(22, 98), (-59, 206), (-97, 257), (-116, 281), (-134, 293), (-158, 297), (-190, 315), (-221, 335), (-248, 349), (-277, 355),
            (-360, 350), (-436, 345), (-530, 341), (-556, 346), (-567, 362), (-571, 410), (-575, 462), (-584, 488), (-606, 498), (-628, 503),
            (-641, 520), (-645, 560), (-649, 620), (-662, 643), (-690, 649), (-730, 649), (-748, 660), (-764, 684), (-800, 721), (-819, 746), (-826, 790),
            (-832, 871), (-834, 920), (-822, 944), (-796, 954), (-722, 956), (-604, 963), (-506, 969), (-448, 975), (-420, 966), (-401, 942), (-372, 905),
            (-311, 853), (-233, 787), (-146, 709), (-43, 620), (31, 554), (110, 486), (196, 410), (212, 389), (204, 372), (182, 366), (132, 372), (92, 370),
            (52, 351), (20, 330), (10, 308), (20, 275), (42, 217), (64, 183), (124, 127), (176, 80), (197, 42), (203, 0), (206, -60), (203, -92),
            (190, -106), (174, -100), (150, -72)]

# id, source feature, edit, dataset, road width (m), height exaggeration, start node
SEASON = [
    ('kyalami', 'za-1961', None, 'srtm30m', 14, 1.0, 0),
    ('mexico', 'mx-1962', mexico, 'srtm30m', 14, 0.3, 0),
    ('interlagos', 'br-1940', None, 'srtm30m', 14, 1.0, 0),
    ('montmelo', 'es-1991', None, 'eudem25m', 14, 1.0, 0),
    ('imola', 'it-1953', imola, 'eudem25m', 13, 1.0, 0),
    ('monaco', 'mc-1929', None, 'eudem25m', 11, 0.9, 116),
    ('montreal', 'ca-1978', None, 'srtm30m', 13, 0.5, 0),
    ('magnycours', 'fr-1960', None, 'eudem25m', 14, 1.0, 0),
    ('silverstone', 'gb-1948', silverstone, 'eudem25m', 15, 1.0, 0),
    ('hockenheim', 'de-1932', hockenheim, 'eudem25m', 14, 0.5, 0),
    ('hungaroring', 'hu-1986', None, 'eudem25m', 13, 1.0, 0),
    ('spa', 'be-1925', None, 'eudem25m', 14, 1.0, 0),
    ('monza', 'it-1922', None, 'eudem25m', 14, 0.6, 0),
    ('estoril', 'pt-1972', None, 'eudem25m', 14, 1.0, 0),
    ('suzuka', 'jp-1962', None, 'srtm30m', 13, 1.0, 0),
    ('adelaide', None, None, 'srtm30m', 13, 0.3, 0),
]
ORIGIN = {'adelaide': (-34.9310, 138.6200)}
MIN_RADIUS = 13.0

def resample(p, step=None, n=None):
    q = np.vstack([p, p[:1]])
    d = np.r_[0, np.cumsum(np.hypot(*np.diff(q[:, :2], axis=0).T))]
    n = n or max(8, int(round(d[-1] / step)))
    t = np.linspace(0, d[-1], n, endpoint=False)
    return np.c_[[np.interp(t, d, q[:, k]) for k in range(q.shape[1])]].T

def spline(p):
    """Centripetal interpolation, so a chicane next to a long straight does not overshoot."""
    q = np.vstack([p, p[:1]])
    t = np.r_[0, np.cumsum(np.sqrt(np.hypot(*np.diff(q, axis=0).T)))]
    c = CubicSpline(t, q, bc_type='periodic')
    return c(np.linspace(0, t[-1], 12000, endpoint=False))

def radius(p, step):
    d1 = (np.roll(p, -1, 0) - np.roll(p, 1, 0)) / (2 * step)
    d2 = (np.roll(p, -1, 0) - 2 * p + np.roll(p, 1, 0)) / step ** 2
    return 1 / np.maximum(1e-6, np.abs(d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]))

def smooth(p):
    p = resample(p, 2.0)
    p = gaussian_filter1d(p, 3.0, axis=0, mode='wrap')
    for _ in range(400):  # open out only what is tighter than an F1 car can turn
        p = resample(p, 2.0)
        w = gaussian_filter1d((radius(p, 2.0) < MIN_RADIUS).astype(float), 6, mode='wrap')
        if (radius(p, 2.0) >= MIN_RADIUS).all():
            break
        p = p + np.minimum(1, w * 2)[:, None] * (gaussian_filter1d(p, 3.0, axis=0, mode='wrap') - p)
    return resample(p, 2.0)

def heights(name, dataset, lat0, lon0, p):
    q = resample(p, 32.0)
    lat = lat0 + q[:, 1] / 110540
    lon = lon0 + q[:, 0] / (111320 * math.cos(math.radians(lat0)))
    z = []
    for k in range(0, len(q), 100):
        loc = '|'.join(f'{a:.5f},{b:.5f}' for a, b in zip(lat[k:k + 100], lon[k:k + 100]))
        key = f'{name}-{len(q)}-{k}.json'
        fresh = not os.path.exists(os.path.join(CACHE, key))
        r = fetch(f'https://api.opentopodata.org/v1/{dataset if dataset == 'srtm30m' else dataset + ',srtm30m'}?locations={loc}', key)
        if fresh:
            time.sleep(1.2)
        z += [x['elevation'] if x['elevation'] is not None else float('nan') for x in r['results']]
    z = np.array(z)
    bad = np.isnan(z)
    if bad.any():
        z[bad] = np.interp(np.flatnonzero(bad), np.flatnonzero(~bad), z[~bad])
    z = np.median([np.roll(z, k) for k in (-1, 0, 1)], axis=0)
    z = gaussian_filter1d(z, 3.2 if dataset == 'srtm30m' else 2.2, mode='wrap')
    return np.interp(np.linspace(0, len(z), len(p), endpoint=False), np.arange(len(z) + 1), np.r_[z, z[0]])

def crossings(p):
    """Index pairs (at 2 m) where the lap passes over itself."""
    out = []
    n = len(p)
    for i in range(0, n, 4):
        d = np.hypot(p[:, 0] - p[i, 0], p[:, 1] - p[i, 1])
        far = np.minimum(np.abs(np.arange(n) - i), n - np.abs(np.arange(n) - i)) > 100
        j = int(np.argmin(np.where(far, d, 1e9)))
        if d[j] < 4 and j > i and not any(abs(i - a) < 40 for a, _ in out):
            out.append((i, j))
    return out

def main():
    feats = {f['properties']['id']: f for f in fetch(SRC, 'f1.geojson')['features']}
    rows, drawn = [], []
    for name, fid, edit, dataset, width, exag, start in SEASON:
        if fid:
            c = np.array(feats[fid]['geometry']['coordinates'])[:, :2]
            lat0, lon0 = c[:, 1].mean(), c[:, 0].mean()
            pts = [((a - lon0) * 111320 * math.cos(math.radians(lat0)), (b - lat0) * 110540) for a, b in c]
            if math.dist(pts[0], pts[-1]) < 1:
                pts = pts[:-1]
        else:
            pts, (lat0, lon0) = ADELAIDE, ORIGIN[name]
        if edit:
            pts = edit(pts)
        pts = pts[start:] + pts[:start]
        p = smooth(spline(np.array(pts, float)))
        z = heights(name, dataset, lat0, lon0, p) * exag
        for i, j in crossings(p):  # Suzuka: the way back from Spoon goes over the bridge
            gap = 7.6 - (z[j] - z[i])
            idx = np.arange(len(p))
            for at, sign in ((i, -0.5), (j, 0.5)):
                d = np.abs(idx - at)
                z += sign * gap * np.exp(-(np.minimum(d, len(p) - d) * 2 / 110.0) ** 2)
            print('  crossing', name, i * 2, j * 2)
        z -= z.min()
        full = np.c_[p, z]
        n = int(round(len(p) * 2 / STEP))
        nodes = full[np.linspace(0, len(p), n, endpoint=False).astype(int)]
        grade = np.abs(np.diff(z)).max() / 2
        print(f'{name:12s} {len(p) * 2:5d} m  minR {radius(p, 2.0).min():5.1f}  climb {z.max():5.1f} m  max grade {grade * 100:4.1f}%  nodes {n}')
        flat = ' '.join(f'{round(a * 10)},{round(b * 10)},{round(c * 10)}' for a, b, c in nodes)
        rows.append(f"  {name}: {{ width: {width}, nodes: '{flat}' }}")
        drawn.append((name, full))
    with open(OUT, 'w') as f:
        f.write('// Generated by scripts/grandprix/circuits.py; edit that script, not this file.\n'
                '// Centreline nodes about 12 m apart, as "x,y,z" in decimetres (x east, y north, z up).\n'
                '// Plans from github.com/bacinger/f1-circuits (MIT, (c) Tomislav Bacinger).\n'
                'export const CIRCUIT_DATA = {\n' + ',\n'.join(rows) + '\n} as const;\n')
    if len(sys.argv) > 1:
        import matplotlib
        matplotlib.use('Agg')
        import matplotlib.pyplot as plt
        fig, ax = plt.subplots(4, 8, figsize=(40, 20), gridspec_kw={'width_ratios': [2, 1] * 4})
        for (name, q), k in zip(drawn, range(16)):
            a, b = ax[k // 4][(k % 4) * 2], ax[k // 4][(k % 4) * 2 + 1]
            a.scatter(q[:, 0], q[:, 1], c=q[:, 2], s=3)
            a.plot(*q[0, :2], 'r^', ms=12)
            a.plot(*q[80, :2], 'ro', ms=6)
            a.set_aspect('equal'); a.set_title(name)
            b.plot(np.arange(len(q)) * 2, q[:, 2])
        plt.tight_layout(); plt.savefig(sys.argv[1], dpi=45)

main()
