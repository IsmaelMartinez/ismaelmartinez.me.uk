"""
The country round a circuit as it was in 1992, where the map of today would mislead: woods that have been felled since,
and what has been built in their place. `surroundings.py` calls it on what it has made out of the map; run by itself it
does the same to the files that are there, without asking for the map again, and doing so twice changes nothing.

    python3 scripts/grandprix/period.py [id ...]

A circuit is a list of steps, each a function below with what it is told. Distances along the lap are metres from the
line; places are in the game's axes (x east, z south). Run `sights.js` for the circuit afterwards.
"""
import gzip, json, os, re, sys
import numpy as np
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
LAND = os.path.join(HERE, '../../src/games/grandprix/assets/land')
GRASS, WOOD, WATER, TOWN, YARD, FIELD, SAND, SCRUB, PAVED = range(9)
KINDS = {'u1': np.uint8, 'i2': np.dtype('<i2')}


def centreline(name):
    """The road in the game's axes, closed, and the metres to each of its points."""
    text = open(os.path.join(HERE, '../../src/games/grandprix/circuits.data.ts')).read()
    nodes = re.search(name + r": \{ width: \d+, nodes: '([^']+)'", text)[1]
    p = np.array([[float(v) / 10 for v in q.split(',')[:2]] for q in nodes.split(' ')]) * [1, -1]
    p = np.vstack([p, p[:1]])
    return p, np.concatenate([[0], np.cumsum(np.hypot(*np.diff(p, axis=0).T))])


def stretch(name, a, b):
    p, at = centreline(name)
    s = np.arange(a, b, 8.0)
    return np.stack([np.interp(s, at, p[:, k]) for k in (0, 1)], 1)


def away(points, line):
    points = np.asarray(points, float)
    return np.concatenate([np.hypot(*(q[:, None] - line[None]).transpose(2, 0, 1)).min(1) for q in np.array_split(points, max(1, len(points) // 4000))]) if len(points) else np.zeros(0)


def items(data, head, pairs):
    """The records of a section: `head` numbers, the first of which says how many points follow, `pairs` times over."""
    k, data = 0, data.astype(int)
    while k < len(data):
        n = head + data[k] * 2 * pairs
        yield data[k:k + head], data[k + head:k + n].reshape(-1, 2) / 10
        k += n


def packed(records):
    return np.array([v for h, q in records for v in [*h, *np.round(q * 10).astype(int).ravel()]], '<i2')


def middles(head):
    """Where the cells of the cover are."""
    x, z = np.meshgrid(head['x0'] + (np.arange(head['cw']) + 0.5) * head['cell'], head['z0'] + (np.arange(head['ch']) + 0.5) * head['cell'])
    return np.stack([x.ravel(), z.ravel()], 1)


def forest(name, head, data, a, b, deep):
    """Wood on both sides of the road from `a` to `b` metres, `deep` metres of it, and none of the roads, sheds and yards that lie there now."""
    line, rest = stretch(name, a, b), np.vstack([stretch(name, b + 40, centreline(name)[1][-1]), stretch(name, 0, a - 40)])
    p = middles(head)
    # Not across to another part of the lap that is to stay as it is.
    here = (away(p, line) < deep) & (away(p, rest) > 75)
    data['cover'][here & (data['cover'] != WATER)] = WOOD
    inside = lambda q: (away(q, line) < deep) & (away(q, rest) > 75)
    data['buildings'] = packed([(h, q) for h, q in items(data['buildings'], 3, 1) if not inside(q).any()])
    roads = []
    for h, q in items(data['roads'], 2, 1):
        keep, run = ~inside(q), []
        for k in range(len(q) + 1):
            if k < len(q) and keep[k]: run.append(q[k])
            else:
                if len(run) > 1: roads.append(([len(run), h[1]], np.array(run)))
                run = []
    data['roads'] = packed(roads)


def gone(name, head, data, x, z, r, stands=False):
    """What was built round a place since: houses and halls within `r` metres of it, and its stands if asked."""
    near = lambda q: np.hypot(*(q.mean(0) - [x, z])) < r
    data['buildings'] = packed([(h, q) for h, q in items(data['buildings'], 3, 1) if not near(q)])
    if stands: data['stands'] = packed([(h, q) for h, q in items(data['stands'], 2, 2) if not near(q)])


def rural(name, head, data, most, farms):
    """Fields where an industrial park stands now: nothing with more floor than `most` square metres, but for a farmhouse
    where one in so many of the big ones stood, none within 250 m of another."""
    line, _ = centreline(name)
    area = lambda q: abs(np.dot(q[:, 0], np.roll(q[:, 1], 1)) - np.dot(q[:, 1], np.roll(q[:, 0], 1))) / 2
    kept, houses = [], []
    for h, q in items(data['buildings'], 3, 1):
        if area(q) <= most:
            kept.append((h, q))
            continue
        x, z = np.round(q.mean(0))
        if len(houses) < farms and 90 < away([[x, z]], line)[0] < 600 and all(np.hypot(x - a, z - b) > 250 for a, b in houses):
            houses.append((x, z))
            kept.append(([4, 50, 0], np.array([[x - 7, z - 4], [x + 7, z - 4], [x + 7, z + 4], [x - 7, z + 4]])))
    data['buildings'] = packed(kept)


def veld(name, head, data, clear):
    """And no yards, car parks or streets of it further than `clear` metres from the road."""
    line, _ = centreline(name)
    far = away(middles(head), line) > clear
    data['cover'][far & np.isin(data['cover'], (PAVED, YARD, TOWN))] = GRASS
    data['roads'] = packed([(h, q) for h, q in items(data['roads'], 2, 1) if h[1] >= 70 or away(q, line).max() <= clear])


def green(name, head, data):
    """Grass inside the lap where there are car parks and works yards now."""
    p, _ = centreline(name)
    im = Image.new('L', (head['cw'], head['ch']))
    ImageDraw.Draw(im).polygon([tuple(q) for q in (p - [head['x0'], head['z0']]) / head['cell'] - 0.5], fill=1)
    data['cover'][(np.asarray(im).ravel() > 0) & np.isin(data['cover'], (PAVED, YARD))] = GRASS


def mark(name, head, data, kind, x, z, h):
    """Something the circuit is known by, for `landmarks` in `gl/landmarks.ts`; nothing else is left standing inside it."""
    head['marks'] = [m for m in head['marks'] if np.hypot(m['x'] - x, m['z'] - z) > 40] + [{'kind': kind, 'x': x, 'z': z, 'h': h}]


def unmark(name, head, data, x, z):
    head['marks'] = [m for m in head['marks'] if np.hypot(m['x'] - x, m['z'] - z) > 40]


def squat(name, head, data, over, tall):
    """Nothing in town over so many metres but `tall` ones: the towers of today are not those of then, which have a line each in `gl/houses.ts`."""
    data['buildings'] = packed([(h if h[1] <= over * 10 else [h[0], tall * 10, h[2]], q) for h, q in items(data['buildings'], 3, 1)])


def paths(name, head, data):
    """No scraps of path that lead from nowhere to nowhere, and one line where the map has a path along both sides of another."""
    roads = list(items(data['roads'], 2, 1))
    long = lambda q: np.hypot(*np.diff(q, axis=0).T).sum()
    fine = lambda q: np.concatenate([np.linspace(a, b, max(2, int(np.hypot(*(b - a)) / 5) + 1)) for a, b in zip(q[:-1], q[1:])])
    keep, laid = [], []
    for h, q in sorted(roads, key=lambda r: -abs(r[0][1]) * 1e6 - long(r[1])):
        dots = fine(q)
        if h[1] == 30:
            near = [e for e in laid if (np.abs(e - dots.mean(0)).max(1) < 400).any()]
            by = away(dots, np.vstack(near)) if near else np.full(len(dots), 1e9)
            if (by < 12).mean() > 0.8 or (long(q) < 40 and not (by[0] < 6 and by[-1] < 6)): continue
        keep.append(id(q)); laid.append(dots)
    data['roads'] = packed([(h, q) for h, q in roads if id(q) in keep])


STEPS = {
    # Kyalami ran through smallholdings and open veld; Silverstone's sheds and the white halls along its first half are of this century.
    'kyalami': [(rural, 350, 5), (veld, 60)],
    'silverstone': [(rural, 150, 3)],
    # The old straights ran through closed forest from the Nordkurve to the stadium; it was felled in 2002.
    'hockenheim': [(forest, 440, 5540, 110)],
    # The sports palace of 1968 under its copper dome, and none of the ballpark of 2019.
    'mexico': [(gone, -1061, -281, 60), (mark, 'dome', -1061, -281, 41), (gone, 422, -171, 130, True)],
    'interlagos': [(green,)],
    # What `gl/landmarks.ts` builds in full: the prince's palace and the museum on the Rock, and the pavilion of the fair; and its churches, here and at Imola.
    'monaco': [(gone, -416, 644, 20), (gone, 14, 713, 12), (gone, 23, 692, 4), (gone, -208, 748, 6)],
    'montreal': [(gone, 46, -124, 40), (gone, 992, 481, 4)],
    # The east end of the city was three and four storeys high; the blocks of flats beside the park came after 2005.
    'adelaide': [(squat, 45, 15)],
    # The road drops into the wooded park of the Acque Minerali and climbs out of it; and two floodlight poles of today, one of them at the rail.
    'imola': [(forest, 2330, 2920, 95), (unmark, 859, -483), (unmark, 729, -421), (gone, 300, -814, 5), (gone, 632, -14, 4), (gone, -284, -1130, 5)],
}


def patch(name, head, data):
    data['cover'] = data['cover'].ravel().copy()
    for step, *told in STEPS.get(name, []): step(name, head, data, *told)
    paths(name, head, data)


def read(name):
    raw = gzip.decompress(open(os.path.join(LAND, name + '.bin'), 'rb').read())
    n = int.from_bytes(raw[:4], 'little')
    head = json.loads(raw[4:4 + n])
    return head, {k: np.frombuffer(raw, KINDS[kind], count, 4 + n + at).copy() for k, kind, count, at in head['sections']}


def write(name, head, data):
    blob, head['sections'] = b'', []
    for k, v in data.items():
        body = v.astype(v.dtype.newbyteorder('<')).tobytes()
        body += b'\0' * (-len(body) % 4)
        head['sections'].append([k, 'u1' if v.dtype == np.uint8 else 'i2', int(v.size), len(blob)])
        blob += body
    text = json.dumps(head, separators=(',', ':')).encode()
    text += b' ' * (-(len(text) + 4) % 4)
    done = gzip.compress(len(text).to_bytes(4, 'little') + text + blob, 9, mtime=0)
    open(os.path.join(LAND, name + '.bin'), 'wb').write(done)
    return len(done)


if __name__ == '__main__':
    for name in sys.argv[1:] or sorted(os.path.splitext(f)[0] for f in os.listdir(LAND)):
        head, data = read(name)
        before = {k: len(v) for k, v in data.items()}
        patch(name, head, data)
        print(name, write(name, head, data) // 1024, 'kB', {k: (before[k], len(v)) for k, v in data.items() if len(v) != before[k]}, f"wood {(data['cover'] == WOOD).mean():.1%}")
