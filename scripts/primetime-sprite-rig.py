"""Authoring rig for PRIME TIME's bitmaps (src/games/primetime/sprites.ts).

Not part of the build or CI: a drawing aid. Figures are cut from flat planes
on a grid of *materials* (skin, steel, green suit...), never from circles:
`slabs()` runs a limb along a bone with a width at each point and lights it
in hard bands from the top left, `poly()` and `both()` lay single planes
with a tone each, `plate()` a bevelled box, and `stamp()` a head typed pixel
by pixel. Every part carries a dark line, so a figure reads on the bright
studio floors. There is no dither. The rig renders every sprite to a gallery
PNG for a look, and writes sprites.ts itself (the rows, the palettes and the
module's helpers), which is the thing the page ships and the tests check;
the prizes and gear are hand-typed rows kept here too. Needs Pillow.

    python3 scripts/primetime-sprite-rig.py gallery.png sprites.json src/games/primetime/sprites.ts
"""
from PIL import Image, ImageDraw
import math, json, sys, string

# ------------------------------------------------------------ materials
# Five tones each: deep, dark, mid, light, highlight.
MATS = {
    'ink':     ['#120a16', '#120a16', '#1c1020', '#1c1020', '#1c1020'],
    'skin':    ['#8a3a1a', '#c0683a', '#e8955e', '#f6b98a', '#ffd9bd'],
    'green':   ['#0f4a1a', '#1e7a2c', '#2fb044', '#5fd86a', '#a8f0a8'],
    'hair':    ['#102060', '#1c3aa8', '#2f5fe0', '#5a8aff', '#a8c4ff'],
    'shirt':   ['#5a0c0c', '#9c1f18', '#d9342b', '#f06050', '#ffb0a0'],
    'jeans':   ['#0e1e4a', '#1a3390', '#2a4fc9', '#4a74e8', '#9ab4ff'],
    'sleeve':  ['#5a5a66', '#8a8a96', '#b8b8c4', '#dcdce4', '#ffffff'],
    'steel':   ['#2a2a32', '#55555e', '#8a8a94', '#b8b8c2', '#e8e8f0'],
    'dark':    ['#000000', '#111118', '#222230', '#3a3a48', '#55556a'],
    'gold':    ['#5a3a08', '#9a6a14', '#d9a02a', '#f0c860', '#ffe8a0'],
    'orb':     ['#201c30', '#3d3550', '#6a6080', '#9a90b8', '#d0c8e8'],
    'red':     ['#4a0808', '#7a1410', '#c0281c', '#e85a3a', '#ffb0a0'],
    'olive':   ['#3a3a08', '#7a7a20', '#b8b830', '#dcdc50', '#f4f4a0'],
    'cgreen':  ['#0a3a0a', '#176117', '#2a8a2a', '#45c045', '#90e890'],
    'purple':  ['#2a0a40', '#5a1a80', '#7a2aa0', '#b060d8', '#e0a0ff'],
    'yellow':  ['#5a4000', '#a07a10', '#f0c040', '#ffe070', '#fff8c0'],
    'brain':   ['#6a1040', '#a83068', '#ff7ab6', '#ffa0d0', '#ffd0e8'],
    'white':   ['#808090', '#b0b0c0', '#ffffff', '#ffffff', '#ffffff'],
    'cyan':    ['#083a5a', '#0c6aa8', '#38bdf8', '#7ad8ff', '#c8f0ff'],
    'maw':     ['#5a1030', '#a02050', '#e04070', '#ff80a8', '#ffc0d8'],
    'red2':    ['#5a1208', '#a02c10', '#e05a1c', '#ff8a3a', '#ffc890'],
}

INK = ('ink', 2)

def tone_of(lit):
    """Hard bands, light to dark: no dither, so a plane has an edge."""
    return 4 if lit > 0.72 else 3 if lit > 0.3 else 2 if lit > -0.3 else 1 if lit > -0.72 else 0

class G:
    """A grid of (material, tone) cells, painted back to front."""
    def __init__(s, w, h):
        s.w, s.h = w, h
        s.c = [[None] * w for _ in range(h)]
    def put(s, x, y, cell):
        x, y = int(x), int(y)
        if 0 <= x < s.w and 0 <= y < s.h: s.c[y][x] = cell
    def rect(s, x0, y0, x1, y1, mat, tone=2):
        for y in range(int(y0), int(y1) + 1):
            for x in range(int(x0), int(x1) + 1): s.put(x, y, (mat, tone))
    def inside(s, pts):
        cells = set(); n = len(pts)
        for y in range(s.h):
            yy = y + 0.5; xs = []
            for i in range(n):
                (x0, y0), (x1, y1) = pts[i], pts[(i + 1) % n]
                if (y0 <= yy < y1) or (y1 <= yy < y0): xs.append(x0 + (yy - y0) * (x1 - x0) / (y1 - y0))
            xs.sort()
            for i in range(0, len(xs) - 1, 2):
                for x in range(max(0, round(xs[i])), min(s.w, round(xs[i + 1]))): cells.add((x, y))
        return cells
    def edge(s, cells):
        for (x, y) in cells:
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                if (x + dx, y + dy) not in cells: s.put(x + dx, y + dy, INK)
    def poly(s, pts, mat, tone=2, ink=False):
        """One flat plane, with a line round it when it is a part of its own."""
        cells = s.inside(pts)
        if ink: s.edge(cells)
        for (x, y) in cells: s.put(x, y, (mat, tone))
        return cells
    def both(s, pts, mat, tone=2, ink=False):
        """A plane on the lit side and its twin across the middle, one tone down."""
        s.poly([(s.w - x, y) for x, y in pts], mat, max(0, tone - 1), ink)
        s.poly(pts, mat, tone, ink)
    def plate(s, x0, y0, x1, y1, mat, bevel=1):
        """A bevelled box: lit along the top and left, dark along the foot and right."""
        s.rect(x0 - 1, y0 - 1, x1 + 1, y1 + 1, 'ink'); s.rect(x0, y0, x1, y1, mat, 2)
        for i in range(bevel):
            s.rect(x0 + i, y1 - i, x1 - i, y1 - i, mat, 1); s.rect(x1 - i, y0 + i, x1 - i, y1 - i, mat, 1)
            s.rect(x0 + i, y0 + i, x1 - i, y0 + i, mat, 4 if i == 0 else 3); s.rect(x0 + i, y0 + i, x0 + i, y1 - i, mat, 3)
    def slabs(s, group):
        """Limbs that belong together: (a, b, cut, mat) with one line round the lot."""
        cells = {}
        for a, b, cut, mat in group:
            L = math.hypot(b[0] - a[0], b[1] - a[1]) or 1
            ux, uy = (b[0] - a[0]) / L, (b[1] - a[1]) / L
            facing = uy * -0.62 + ux * 0.78
            for y in range(s.h):
                for x in range(s.w):
                    dx, dy = x + 0.5 - a[0], y + 0.5 - a[1]
                    t = (dx * ux + dy * uy) / L
                    if t < 0 or t > 1: continue
                    side = dx * uy - dy * ux
                    k = 1
                    while k < len(cut) - 1 and cut[k][0] < t: k += 1
                    p, q = cut[k - 1], cut[k]
                    f = (t - p[0]) / ((q[0] - p[0]) or 1)
                    i = 1 if side >= 0 else 2
                    width = p[i] + (q[i] - p[i]) * f
                    if abs(side) <= width: cells[(x, y)] = (mat, tone_of(side / (width or 1) * facing))
        s.edge(cells)
        for (x, y), v in cells.items(): s.put(x, y, v)
    def stamp(s, rows, x, y, inks, flip=False):
        for dy, row in enumerate(rows):
            for i, ch in enumerate(reversed(row) if flip else row):
                if ch in inks: s.put(x + i, y + dy, inks[ch])
    def dots(s, pts, mat, tone):
        for x, y in pts: s.put(x, y, (mat, tone))
    def line(s, x0, y0, x1, y1, mat, tone, w=1):
        n = int(max(abs(x1 - x0), abs(y1 - y0))) or 1
        for i in range(n + 1):
            x, y = round(x0 + (x1 - x0) * i / n), round(y0 + (y1 - y0) * i / n)
            for k in range(w): s.put(x + k, y, (mat, tone))

SPRITES = {}   # name -> dict(cells=grid of (mat,tone)|None, scale, order=[materials])
def add(name, g, scale=1, order=None):
    SPRITES[name] = dict(cells=g.c, scale=scale, order=order)

def inks(skin='skin', hair='hair'):
    return {'o': INK, 'H': (hair, 3), 'h': (hair, 2), 'j': (hair, 1), 'S': (skin, 3), 's': (skin, 2), 'd': (skin, 1), 'D': (skin, 0),
            'L': (skin, 4), 'w': ('white', 2), 'W': ('white', 2), 'v': ('white', 1), 'e': ('ink', 1), 'b': ('ink', 2), 'm': ('red', 0), 'r': ('red', 3)}
def straight(w0, w1=None): return [(0, w0, w0), (1, w0 if w1 is None else w1, w0 if w1 is None else w1)]
THIGH = [(0, 2.8, 2.8), (0.5, 2.8, 2.5), (1, 1.9, 1.9)]
CALF = [(0, 2, 2), (0.35, 2.5, 2.2), (1, 1.6, 1.6)]

# ------------------------------------------------------------ the contestant
HEAD_FRONT = [
    '..oooooo..',
    '.oHHhHhjo.',
    'oHhhHhhhjo',
    'oWWWWWWWvo',
    'ohSSsssdjo',
    'osbbssbbdo',
    'osSessesdo',
    'odSSsdssDo',
    '.osmwwmdo.',
    '..ossddo..',
    '...oooo...']
HEAD_BACK = [
    '..oooooo..',
    '.oHHhHhjo.',
    'oHhhHhhhjo',
    'oWWWWWWWvo',
    'oHhhWvhhjo',
    'osHWhvhjdo',
    'osHhhhhjdo',
    '.oHhhHhjo.',
    '.ojhhjjjo.',
    '..osssdo..',
    '...oooo...']
HEAD_SIDE = [
    '..oooooo..',
    '.oHHhHhho.',
    'oHhhHhhhho',
    'oWWWWWWWWo',
    'WvhhjsSSSo',
    'vohjdssbbo',
    '.ojjdsSseo',
    '..ojssSSSo',
    '..odssDmwo',
    '...oddsso.',
    '....oooo..']

def legs(g, hips, knees, feet, mat, boot, u=1.0, toes=1):
    cut = lambda c: [(t, l * u, r * u) for t, l, r in c]
    for i in (0, 1):
        g.slabs([(hips[i], knees[i], cut(THIGH), mat), (knees[i], feet[i], cut(CALF), mat)])
        g.put(knees[i][0] - 1, knees[i][1], (mat, 4)); g.put(knees[i][0], knees[i][1] + 1, (mat, 0))
        x, y = int(feet[i][0]), int(feet[i][1])
        d = toes if toes else (-1 if i == 0 else 1)
        x0, x1 = (x - 2, x + 3) if d > 0 else (x - 4, x + 1)
        g.rect(x0 - 1, y - 1, x1 + 1, y + 2, 'ink'); g.rect(x0, y, x1, y, boot, 3); g.rect(x0, y + 1, x1, y + 1, boot, 1)

def player(view, frame):
    """Three and a half heads tall, which at forty pixels is as lean as a readable face allows."""
    g = G(28, 40)
    if view == 'side':
        knees, feet = (((11, 29), (18, 28)), ((7, 35), (19, 36))) if frame else (((12, 30), (16, 30)), ((11, 37), (16, 37)))
        legs(g, ((13, 22), (15, 22)), knees, feet, 'jeans', 'white')
        g.slabs([((13, 10.5), (14, 23), [(0, 3, 3), (0.2, 5, 4.8), (0.7, 4.1, 3.9), (1, 4.1, 4.1)], 'shirt')])
        g.rect(9, 22, 18, 23, 'ink'); g.rect(17, 22, 18, 23, 'gold', 3)
        g.line(11, 18, 14, 19, 'shirt', 0); g.line(12, 20, 17, 19, 'shirt', 1); g.rect(9, 15, 10, 19, 'white', 1)
        g.stamp(HEAD_SIDE, 9, 0, inks())
        g.slabs([((13, 14), (14.5, 20.5), straight(2, 1.7), 'skin'), ((14.5, 20), (22, 20), straight(1.8, 1.5), 'skin')])
        g.slabs([((12.5, 12), (13.6, 17), straight(2.6, 2.5), 'sleeve')])
        g.rect(20, 18, 23, 21, 'ink'); g.rect(20, 18, 22, 20, 'dark', 3)
        return g
    if frame: knees, feet = ((9, 30), (18.5, 29)), ((8, 37), (19, 34))
    else: knees, feet = ((9.8, 30), (18.2, 30)), ((9, 37), (19, 37))
    legs(g, ((11.6, 23), (16.4, 23)), knees, feet, 'jeans', 'white', 0.95, toes=0)
    # arms, elbows out, both hands at the gun
    for l in (True, False):
        X = (lambda v: v) if l else (lambda v: 28 - v)
        g.slabs([((X(7), 13), (X(4.6), 20), straight(2, 1.7), 'skin'), ((X(4.6), 19.5), (X(9.5), 22), straight(1.8, 1.5), 'skin')])
    g.slabs([((14, 10), (14, 23.5), [(0, 2.6, 2.6), (0.1, 6.2, 6.2), (0.3, 6.6, 6.6), (0.8, 4.6, 4.6), (1, 4.8, 4.8)], 'shirt')])
    for l in (True, False):
        X = (lambda v: v) if l else (lambda v: 28 - v)
        g.slabs([((X(7.6), 11.5), (X(5.4), 17), straight(2.4, 2.4), 'sleeve')])
        x = 8 if l else 18
        g.rect(x, 20, x + 2, 23, 'ink'); g.rect(x, 21, x + 1, 22, 'dark', 3)
    if view == 'front':
        g.poly([(11.6, 10), (16.4, 10), (14, 14)], 'skin', 1)
        g.rect(10, 16, 12, 16, 'shirt', 1); g.rect(15, 16, 17, 16, 'shirt', 0); g.rect(14, 16, 14, 21, 'shirt', 1)     # chest
        g.stamp(['WW', 'WW'], 16, 12, inks())                                      # his number, too small to read
    else:
        g.stamp(['W.WWW', 'W.W.W', 'W.W.W', 'W.WWW'], 11, 14, inks())
        g.rect(11, 20, 13, 20, 'shirt', 1); g.rect(15, 21, 17, 21, 'shirt', 0)
    g.rect(9, 23, 18, 24, 'ink')
    if view == 'front': g.rect(12, 23, 15, 24, 'gold', 3); g.rect(13, 24, 15, 24, 'gold', 1)
    g.stamp(HEAD_FRONT if view == 'front' else HEAD_BACK, 9, 0, inks())
    return g
for v in ('front', 'back', 'side'):
    for f in (0, 1): add(f'PLAYER_{v.upper()}_{f}', player(v, f))

def player_down():
    g = G(44, 18)
    g.slabs([((28, 7), (36, 5), straight(2.6, 2.1), 'jeans'), ((36, 5), (41, 9), straight(2, 1.6), 'jeans')])
    g.slabs([((28, 11), (41, 14), straight(2.6, 1.8), 'jeans')])
    g.rect(40, 7, 43, 11, 'ink'); g.rect(41, 8, 42, 10, 'white', 2); g.rect(39, 12, 43, 16, 'ink'); g.rect(41, 13, 42, 15, 'white', 2)
    g.slabs([((17, 4), (22, 1.5), straight(1.8), 'skin')]); g.slabs([((18, 13), (12, 15.5), straight(1.8), 'skin')])
    g.slabs([((13, 9), (29, 9), [(0, 3, 3), (0.12, 6, 6), (0.7, 4.6, 4.6), (1, 4.6, 4.6)], 'shirt')])
    g.rect(28, 5, 29, 13, 'ink'); g.line(18, 6, 23, 8, 'shirt', 0); g.line(17, 11, 22, 10, 'shirt', 0)
    g.stamp(['..ooooooooo', '.ohhhWsSSso', 'oHhhhWsbbso', 'oHHhhWSeeSo', 'oHhhhWsSSSo', 'oHhhhWsssmo', 'ojhhhvdsswo', 'ojjhhvdbbso', '.ojjhvdeedo', '..ooooooooo'], 1, 4, inks())
    return g
add('PLAYER_DOWN', player_down())

# ------------------------------------------------------------ clubbers
BRUTE = [
    '..ooooo..',
    '.oLSSsso.',
    'oLSSsssso',
    'oSsssbbbo',
    'oSsbbbboo',
    'odssweswo',
    'osdssSsso',
    'oddDwwwo.',
    '.oddsso..',
    '..oooo...']
def grunt(frame):
    g = G(26, 32)
    hips = ((10, 18), (13, 18))
    knees, feet = [(((7.5, 23), (17.5, 21)), ((3, 28), (18, 29))), (((10, 24), (15, 23)), ((8, 29), (14, 29))), (((13, 23), (9.5, 24)), ((16, 29), (5, 27)))][frame]
    bob = 0 if frame != 1 else 1
    # far arm, reaching across to the club
    g.slabs([((15, 11 + bob), (20, 15 + bob), straight(1.9, 1.6), 'green')])
    legs(g, hips, knees, feet, 'dark', 'dark', 0.92)
    # the jacket: heavy shoulders thrown forward over narrow hips
    g.slabs([((13, 8.5 + bob), (11, 19.5), [(0, 3.6, 3.6), (0.12, 5.8, 5.2), (0.45, 5.5, 5), (1, 3.9, 3.9)], 'green')])
    g.line(15, 12 + bob, 14, 18, 'skin', 1); g.line(16, 12 + bob, 15, 17, 'skin', 2)       # open down the front
    g.line(8, 16 + bob, 11, 18 + bob, 'green', 1); g.rect(7, 18, 14, 19, 'ink'); g.rect(12, 18, 13, 19, 'gold', 3)
    # the club: a studded bat, up and ready
    tip = [(24, 3), (23, 2), (24, 4)][frame]
    g.slabs([((18.5, 18.5 + bob), tip, [(0, 0.9, 0.9), (0.45, 1.3, 1.3), (1, 2, 2)], 'gold')])
    g.dots([(tip[0] - 2, tip[1] + 3), (tip[0], tip[1] + 5)], 'white', 2); g.rect(18, 17 + bob, 19, 18 + bob, 'dark', 1)
    # near arm: a slab of a shoulder in a torn-off sleeve, a bare forearm bent to the grip
    g.slabs([((9.5, 16 + bob), (18, 16 + bob), [(0, 1.9, 1.9), (0.4, 2.2, 2), (1, 1.5, 1.5)], 'skin')])
    g.slabs([((8.6, 10.5 + bob), (10, 17 + bob), [(0, 2.6, 2.6), (0.35, 2.9, 2.8), (1, 2.2, 2.2)], 'green')])
    g.rect(15, 14 + bob, 16, 18 + bob, 'dark', 2); g.put(15, 14 + bob, ('dark', 4))    # wrist strap
    g.rect(17, 14 + bob, 20, 17 + bob, 'ink'); g.rect(17, 15 + bob, 19, 16 + bob, 'skin', 3); g.put(19, 16 + bob, ('skin', 1))
    g.stamp(BRUTE, 10, bob, inks())
    return g
for f in range(3): add(f'GRUNT_{f}', grunt(f), order=['green', 'skin', 'dark', 'gold'])

# ------------------------------------------------------------ orbs: faceted drones, not balls
def orb(state, frame):
    g = G(24, 26); cx, cy = 12, 11
    # thruster cage underneath
    g.poly([(4, 17), (20, 17), (17, 24), (7, 24)], 'red', 1, True); g.poly([(4, 17), (12, 17), (10, 24), (7, 24)], 'red', 2)
    for x in (8, 11, 14): g.rect(x, 20, x + 1, 23, 'ink')
    # fins
    g.both([(0, 8), (4, 9), (4, 14), (1, 15)], 'steel', 3, True)
    ring = [(cx + 9.4 * math.cos(math.pi / 8 + i * math.pi / 4), cy + 9.4 * math.sin(math.pi / 8 + i * math.pi / 4)) for i in range(8)]
    core = [(cx + 5 * math.cos(math.pi / 8 + i * math.pi / 4), cy + 5 * math.sin(math.pi / 8 + i * math.pi / 4)) for i in range(8)]
    g.edge(g.inside(ring))
    a = -2.3 + frame * 0.35
    for i in range(8):
        n = math.pi / 4 * (i + 1)
        g.poly([ring[i], ring[(i + 1) % 8], core[(i + 1) % 8], core[i]], 'orb', tone_of(math.cos(n - a) * 0.95))
    g.poly(core, 'orb', 2); g.poly([core[4], core[5], core[6], (cx, cy)], 'orb', 3)
    # the eye
    g.rect(6, 9, 17, 13, 'ink')
    lit = {'quiet': ('orb', 1), 'armed': ('red', 3), 'charging': ('white', 2)}[state]
    g.rect(7, 10, 16, 12, lit[0], lit[1] if state != 'armed' else 2)
    at = 7 + (0, 2, 5, 7)[frame]
    if state == 'quiet': g.rect(at, 10, at + 2, 12, 'orb', 4)
    elif state == 'armed': g.rect(at, 10, at + 2, 12, 'red', 4); g.rect(at + 1, 11, at + 1, 11, 'white')
    else: g.rect(7, 12, 16, 12, 'red', 4)
    return g
for st in ('quiet', 'armed', 'charging'):
    for f in range(4): add(f'ORB_{st}_{f}', orb(st, f))

# ------------------------------------------------------------ mines (jacks)
def mine():
    g = G(22, 22)
    for sx, sy in ((1, 1), (-1, 1), (1, -1), (-1, -1)):
        P = lambda x, y: (11 + sx * (x - 11), 11 + sy * (y - 11))
        up = sx > 0 and sy > 0
        g.poly([P(1, 1), P(11, 7), P(7, 11)], 'steel', 3 if up else 2 if sx > 0 or sy > 0 else 1, True)
        g.poly([P(1, 1), P(11, 7), P(9, 9)], 'steel', 4 if up else 3 if sy > 0 else 0)
    g.plate(8, 8, 13, 13, 'dark')
    g.rect(10, 10, 11, 11, 'red', 3); g.put(10, 10, ('red', 4))
    for x, y in [(2, 2), (18, 2), (2, 18), (18, 18)]: g.rect(x, y, x + 1, y + 1, 'red', 3)
    return g
add('MINE', mine())

# ------------------------------------------------------------ Mr Shrapnel: a riveted walking boiler
def shrapnel(frame):
    g = G(24, 32)
    for x, dy in ((5, 0 if frame else 2), (14, 2 if frame else 0)):
        g.plate(x, 21, x + 4, 26, 'dark'); g.plate(x - 1, 27 - (2 - dy), x + 5, 29 - (2 - dy) + 1, 'steel')
    for x, t in ((1, 0), (20, 1)):                                               # piston arms
        d = (1 if frame else -1) * (1 if t else -1)
        g.plate(x, 11, x + 2, 15, 'steel'); g.rect(x, 17, x + 2, 18 + d, 'dark', 3); g.plate(x, 19 + d, x + 2, 22 + d, 'red')
    g.both([(2, 9), (12, 9), (12, 21), (5, 21), (3, 17)], 'steel', 3, True)
    g.poly([(4, 17), (20, 17), (19, 21), (5, 21)], 'steel', 1)
    g.dots([(4, 10), (19, 10), (6, 19), (17, 19)], 'dark', 0); g.dots([(4, 9), (19, 9)], 'steel', 4)
    g.rect(8, 11, 15, 18, 'ink'); g.rect(9, 12, 14, 17, 'red', 2); g.rect(9, 12, 14, 12, 'red', 3); g.rect(9, 17, 14, 17, 'red', 1)
    g.rect(11, 13, 12, 16, 'yellow', 3); g.rect(10, 14, 13, 15, 'yellow', 3)      # the core behind its bars
    for x in (10, 13): g.rect(x, 12, x, 17, 'ink')
    g.both([(6, 2), (12, 1), (12, 8), (7, 8)], 'steel', 4, True)                  # helmet
    g.rect(7, 4, 16, 5, 'ink'); g.rect(8, 4, 10, 4, 'yellow', 3); g.rect(13, 4, 15, 4, 'yellow', 3)
    for x in range(9, 15, 2): g.rect(x, 7, x, 8, 'ink')
    g.rect(11, 0, 12, 1, 'red', 3)
    return g
for f in range(2): add(f'SHRAPNEL_{f}', shrapnel(f))

# ------------------------------------------------------------ tank
def tank():
    g = G(36, 26)
    for y in (1, 20):
        g.rect(1, y - 1, 34, y + 5, 'ink'); g.rect(2, y, 33, y + 4, 'dark', 2)
        for x in range(2, 34, 3): g.rect(x, y, x + 1, y + 4, 'dark', 3); g.rect(x, y, x + 1, y, 'dark', 4)
    g.poly([(3, 8), (27, 6), (34, 10), (34, 16), (27, 20), (3, 18)], 'steel', 2, True)   # hull
    g.poly([(3, 8), (27, 6), (29, 9), (5, 10)], 'steel', 4)
    g.poly([(27, 6), (34, 10), (34, 13), (28, 10)], 'steel', 3); g.poly([(5, 16), (29, 17), (27, 20), (3, 18)], 'steel', 1)
    g.poly([(28, 16), (34, 13), (34, 16), (27, 20)], 'steel', 0)
    for x in (4, 6, 8): g.rect(x, 11, x, 15, 'ink')                                        # grille
    g.dots([(31, 11), (31, 15)], 'yellow', 3); g.dots([(12, 8), (24, 8), (12, 17), (24, 17)], 'dark', 0)
    g.poly([(12, 10), (15, 7), (22, 7), (25, 10), (25, 16), (22, 19), (15, 19), (12, 16)], 'red', 2, True)
    g.poly([(12, 10), (15, 7), (22, 7), (24, 9), (14, 11)], 'red', 3); g.poly([(14, 16), (25, 15), (22, 19), (15, 19)], 'red', 1)
    # the pilot's helmet and visor
    g.poly([(15, 10), (17, 9), (20, 9), (22, 11), (22, 15), (20, 17), (17, 17), (15, 16)], 'dark', 3, True)
    g.rect(19, 11, 21, 15, 'yellow', 3); g.rect(19, 11, 19, 15, 'yellow', 1); g.rect(16, 10, 17, 11, 'dark', 4)
    return g
add('TANK', tank())

# ------------------------------------------------------------ snake
def snake_head():
    g = G(26, 20)
    g.poly([(1, 7), (7, 2), (14, 1), (24, 7), (24, 13), (14, 19), (7, 18), (1, 13)], 'cyan', 2, True)
    g.poly([(1, 7), (7, 2), (14, 1), (24, 7), (15, 7), (8, 8)], 'cyan', 3); g.poly([(7, 2), (14, 1), (18, 4), (10, 5)], 'cyan', 4)
    g.poly([(1, 13), (8, 12), (15, 13), (24, 13), (14, 19), (7, 18)], 'cyan', 1)
    g.poly([(3, 10), (8, 8), (12, 10), (8, 12)], 'white', 2); g.poly([(3, 10), (12, 10), (8, 12)], 'white', 1)
    for y in (4, 14): g.rect(14, y, 18, y + 2, 'ink'); g.rect(15, y + (1 if y < 10 else 0), 17, y + (1 if y < 10 else 0), 'yellow', 3)
    g.dots([(22, 8), (22, 12)], 'ink', 2); g.rect(24, 9, 25, 9, 'red', 3); g.dots([(25, 8), (25, 10)], 'red', 3)
    return g
def snake_seg():
    g = G(16, 14)
    g.poly([(1, 5), (5, 1), (11, 1), (15, 5), (15, 9), (11, 13), (5, 13), (1, 9)], 'cyan', 2, True)
    g.poly([(1, 5), (5, 1), (11, 1), (15, 5), (8, 6)], 'cyan', 3); g.poly([(1, 9), (8, 8), (15, 9), (11, 13), (5, 13)], 'cyan', 1)
    g.poly([(3, 7), (8, 4), (13, 7), (8, 10)], 'white', 2); g.poly([(3, 7), (13, 7), (8, 10)], 'white', 1); g.rect(7, 6, 8, 7, 'cyan', 1)
    return g
add('SNAKE_HEAD', snake_head()); add('SNAKE_SEGMENT', snake_seg())

# ------------------------------------------------------------ Mutoid Man (108 x 138)
MUTOID_HEAD = [
    '..........oooooooooo..........',
    '.......oooLLLSSSSSssooo.......',
    '.....ooLLLLSSSSSSSssssdoo.....',
    '....oLLLLSSSSSSSSssssssddo....',
    '...oLLLSSSSSSSSSSsssssssddo...',
    '...oLLSSSSSSSSSSssssssssddo...',
    '..oLLSSSSSSSSSSsssssssssdddo..',
    '..oLSSSSrrSSSSSsssssssssdddo..',
    '..oLSSSrDSSSSSssssssssssdDdo..',
    '..oSSSrrDSSSSSsssssssssddDdo..',
    '..oSSSSrDsSSssssssddsssddDdo..',
    '..oSSDDDDDDsssssssDDDDDDdDdo..',
    '.ooSDDooooDDDsssDDDooooDDdDoo.',
    'osdSDoobboooDDdDoooobbooDdDsdo',
    'oSdSsDoorrwoDsddDowrrooDddDddo',
    'oSdSSsDDwwoDsSsddDowwDDsddDdDo',
    'osDSSSSsDDDsSSsddsDDDsssddDdDo',
    '.ooSSSSSsssdSSsddDssssssddDoo.',
    '...oSSSSSsdSSSsdddDsssssddo...',
    '...osSSSsDsLSSsddDDDssssddo...',
    '...osSSsDsSDDsdDDsdDDsssddo...',
    '...odsSDDssssssddddsDDssdDo...',
    '....odsDooooooooooooooDdDo....',
    '....odsowwvwwvwwvwwvwvoddo....',
    '....odDowwvwwvwwvwwvwvoDDo....',
    '....oddoooooooooooooooodDo....',
    '.....odowvwwvwwvwwvwwvodo.....',
    '.....oddooooooooooooooddo.....',
    '......oddssSsssddddddDDo......',
    '.......oodssSssddddDDoo.......',
    '.........oooodddddooo.........',
    '.............ooooo............']
def mutoid(hurt=False):
    g = G(108, 138); C = 54
    M = lambda pts: [(108 - x, y) for x, y in pts]
    # the tank he is bolted to: tracks, skirt, exhausts, headlamps
    g.poly([(14, 104), (94, 104), (100, 116), (100, 132), (94, 137), (14, 137), (8, 132), (8, 116)], 'dark', 1, True)
    for x in range(12, 98, 7):
        g.rect(x, 121, x + 4, 135, 'dark', 3); g.rect(x, 121, x + 4, 122, 'dark', 4); g.rect(x, 134, x + 4, 135, 'dark', 2)
    g.poly([(10, 108), (98, 108), (101, 119), (7, 119)], 'steel', 2, True); g.poly([(10, 108), (98, 108), (99, 111), (9, 111)], 'steel', 4)
    g.poly([(8, 116), (100, 116), (101, 119), (7, 119)], 'steel', 1)
    for x in range(14, 98, 10): g.rect(x, 113, x + 1, 114, 'dark', 1); g.put(x, 113, ('steel', 4))
    g.poly([(20, 92), (88, 92), (94, 107), (14, 107)], 'steel', 2, True); g.poly([(20, 92), (88, 92), (89, 95), (19, 95)], 'steel', 4)
    g.poly([(76, 95), (89, 95), (94, 107), (80, 107)], 'steel', 1)
    g.plate(40, 98, 67, 112, 'dark', 2)
    for i, x in enumerate(range(42, 66, 6)): g.poly([(x + 3, 100), (x + 6, 100), (x + 3, 111), (x, 111)], 'yellow', 3 if i < 2 else 2)
    for side in (0, 1):
        x = 1 if side == 0 else 93
        g.plate(x, 101, x + 13, 110, 'steel', 2); g.plate(x + (0 if side == 0 else 10), 98, x + (3 if side == 0 else 13), 113, 'dark')
        g.rect(x + 5, 104, x + 8, 107, 'ink'); g.rect(x + 6, 105, x + 7, 106, 'red', 3)
        lx = 24 if side == 0 else 78
        g.rect(lx - 1, 98, lx + 6, 105, 'ink'); g.rect(lx, 99, lx + 5, 104, 'yellow', 3); g.rect(lx, 99, lx + 2, 101, 'white', 2); g.rect(lx, 104, lx + 5, 104, 'yellow', 1)
    # torso: lats, then the wall of the belly
    g.poly([(24, 38), (84, 38), (86, 56), (76, 94), (32, 94), (22, 56)], 'green', 2, True)
    g.poly([(24, 38), (36, 38), (34, 60), (38, 94), (32, 94), (22, 56)], 'green', 3)
    g.poly([(72, 60), (84, 38), (86, 56), (76, 94), (66, 94)], 'green', 1); g.poly([(80, 60), (86, 56), (76, 94), (73, 94)], 'green', 0)
    for i, y in enumerate((68, 76, 84)):                                         # the belly in blocks
        w = 13 - i
        g.poly([(C - w, y), (C - 1, y + 1), (C - 1, y + 7), (C - w + 1, y + 6)], 'green', 3, True); g.rect(C - w + 1, y, C - 3, y + 1, 'green', 4)
        g.poly([(C + 1, y + 1), (C + w, y), (C + w - 1, y + 6), (C + 1, y + 7)], 'green', 2, True); g.rect(C + 3, y + 6, C + w - 3, y + 6, 'green', 0)
    for i, y in enumerate((66, 72, 78)):                                         # ribs down the flanks
        g.line(30 + i, y, 37 + i, y + 4, 'green', 1); g.line(78 - i, y, 71 - i, y + 4, 'green', 0)
    # pectorals, each a slab with a lit top and a hard shadow under it
    for flip in (False, True):
        F = M if flip else (lambda p: p)
        t = 1 if flip else 0
        g.poly(F([(27, 46), (52, 46), (53, 62), (44, 68), (32, 66), (26, 57)]), 'green', 3 - t, True)
        g.poly(F([(29, 47), (50, 47), (46, 52), (31, 53)]), 'green', 4 - t); g.poly(F([(27, 58), (33, 63), (44, 64), (53, 58), (53, 62), (44, 68), (32, 66)]), 'green', 1 - t)
    # arms: deltoid, biceps, forearm in a riveted cuff, fist
    for flip in (False, True):
        F = (lambda x, y: (108 - x, y)) if flip else (lambda x, y: (x, y))
        cut = lambda c: [(t, r, l) for t, l, r in c] if flip else c
        g.slabs([(F(17, 58), F(10, 80), cut([(0, 9, 8), (0.4, 9.5, 9), (1, 6.5, 6.5)]), 'green')])
        g.slabs([(F(24, 36), F(15, 62), cut([(0, 7, 9), (0.3, 12.5, 11), (0.7, 12, 9.5), (1, 6, 5)]), 'green')])
        a, b = F(20, 42), F(13, 58); g.line(*a, *b, 'green', 0)
        a, b = F(27, 47), F(21, 60); g.line(*a, *b, 'green', 0)
        for p, q in (((8, 62), (12, 70)), ((12, 70), (9, 77)), ((12, 70), (15, 74))):    # veins
            a, b = F(*p), F(*q); g.line(*a, *b, 'cgreen', 3 if not flip else 2)
        x0, x1 = (2, 19) if not flip else (88, 105)
        g.plate(x0, 78, x1, 86, 'steel', 2)
        for x in range(x0 + 2, x1, 5): g.rect(x, 81, x + 1, 82, 'dark', 1)
        # the fist: four knuckles, a thumb across them
        g.poly([F(2, 88), F(20, 88), F(21, 97), F(18, 103), F(5, 103), F(1, 97)], 'skin', 2, True)
        for i in range(4):
            x = 3 + i * 4 if not flip else 101 - i * 4
            g.rect(x, 94, x + 2, 102, 'skin', 3 if not flip else 2); g.rect(x, 94, x + 2, 95, 'skin', 4 if not flip else 3); g.rect(x + 3 if not flip else x - 1, 95, x + 3 if not flip else x - 1, 102, 'skin', 0)
        x = 9 if not flip else 88
        g.rect(x, 89, x + 10, 92, 'skin', 3 if not flip else 1); g.rect(x, 93, x + 10, 93, 'skin', 0)
    # trapezius, collar, emblem on its chains
    g.both([(34, 38), (44, 26), (54, 26), (54, 44), (32, 44)], 'skin', 2, True)
    g.line(47, 32, 52, 43, 'skin', 0); g.line(60, 32, 55, 43, 'skin', 0)
    g.poly([(18, 38), (32, 37), (46, 42), (62, 42), (76, 37), (90, 38), (87, 46), (66, 50), (42, 50), (21, 46)], 'steel', 2, True)
    g.poly([(18, 38), (32, 37), (46, 42), (62, 42), (76, 37), (90, 38), (89, 40), (76, 40), (62, 44), (46, 44), (32, 40), (19, 40)], 'steel', 4)
    g.poly([(66, 47), (88, 43), (87, 46), (66, 50), (42, 50), (42, 48)], 'steel', 1)
    for x in (24, 32, 74, 82): g.rect(x, 42, x + 2, 44, 'ink'); g.put(x, 42, ('steel', 4))
    g.poly([(44, 47), (64, 47), (64, 56), (54, 66), (44, 56)], 'dark', 2, True)
    g.poly([(46, 49), (62, 49), (54, 63)], 'red', 2); g.poly([(46, 49), (62, 49), (54, 53)], 'red', 4); g.poly([(54, 53), (62, 49), (54, 63)], 'red', 1)
    ink = inks(); ink['r'] = ('red', 2); ink['b'] = ('red', 3)
    ink['r'] = ('red', 2)
    head = [r.replace('rrw', 'bbw').replace('wrr', 'wbb') for r in MUTOID_HEAD]
    g.stamp(head, 39, 0, ink)
    for x in range(64, 68):                                                         # stitches over the ear
        if x % 2: g.rect(x - 4, 5, x - 4, 9, 'red', 1)
    g.line(59, 7, 64, 7, 'red', 0)
    if hurt:
        # hide torn off the frame underneath: struts, cable, blood at the edges
        for pts, bars in (([(29, 50), (40, 48), (44, 55), (40, 66), (31, 63)], (52, 57, 62)), ([(64, 66), (74, 62), (78, 72), (72, 86), (64, 80)], (67, 72, 77)), ([(10, 50), (18, 46), (20, 60), (13, 66)], (51, 56, 61))):
            g.poly(pts, 'red', 1, True); inner = g.inside([(sum(p[0] for p in pts) / len(pts) + (x - sum(p[0] for p in pts) / len(pts)) * 0.76, sum(p[1] for p in pts) / len(pts) + (y - sum(p[1] for p in pts) / len(pts)) * 0.76) for x, y in pts])
            for x, y in inner: g.put(x, y, ('dark', 1))
            for y0 in bars:
                for x, y in inner:
                    if y in (y0, y0 + 1): g.put(x, y, ('steel', 4 if y == y0 else 2))
            for x, y in inner:
                if x == min(p[0] for p in pts) + 5: g.put(x, y, ('red', 3))
        for x, y, n in ((33, 64, 6), (38, 67, 9), (68, 86, 7), (74, 80, 10), (15, 66, 6), (47, 20, 7), (62, 18, 5)): g.rect(x, y, x + 1, y + n, 'red', 1); g.put(x, y + n, ('red', 3))
        g.line(43, 4, 47, 12, 'red', 1, 2); g.line(47, 12, 45, 17, 'red', 1, 2)
        for x in (52, 58): g.rect(x, 23, x + 2, 24, 'ink')                          # teeth gone
    return g
add('MUTOID', mutoid()); add('MUTOID_HURT', mutoid(True))

# ------------------------------------------------------------ Scarface (100 x 100)
def scarface(mode):
    g = G(100, 100); C = 50
    at = lambda a, r: (C + math.cos(a) * r, C + math.sin(a) * r)
    N = 8
    # eight armour plates bolted round him, a blade standing off each joint
    for i in range(N):
        a = math.pi / N + i * 2 * math.pi / N
        lit = math.cos(a + 2.25)
        g.poly([at(a - 0.17, 43), at(a, 50), at(a + 0.17, 43), at(a, 39)], 'steel', tone_of(lit) or 1, True)
        g.poly([at(a, 50), at(a + 0.17, 43), at(a, 39)], 'steel', max(0, tone_of(lit) - 2))
    for i in range(N):
        a0, a1 = -math.pi / N + i * 2 * math.pi / N, math.pi / N + i * 2 * math.pi / N
        t = tone_of(math.cos((a0 + a1) / 2 + 2.25))
        g.poly([at(a0 + .02, 47), at(a1 - .02, 47), at(a1 - .03, 36), at(a0 + .03, 36)], 'steel', min(3, max(1, t)), True)
        g.poly([at(a0 + .04, 47), at(a1 - .04, 47), at(a1 - .05, 44.5), at(a0 + .05, 44.5)], 'steel', min(4, max(1, t) + 1))
        for d in (-0.24, 0.24):
            x, y = at((a0 + a1) / 2 + d, 40.5); g.rect(x - 1, y - 1, x + 1, y + 1, 'ink'); g.put(x - 1, y - 1, ('steel', 4))
        x, y = at((a0 + a1) / 2, 40.5); g.rect(x - 1, y - 1, x + 1, y + 1, 'red', 2); g.put(x, y, ('red', 4))
    # the well the face is set in
    g.poly([at(math.pi / 8 + i * math.pi / 4, 37) for i in range(8)], 'dark', 0, True)
    # skull: brow, cheekbones, a jaw like a shovel
    g.both([(50, 15), (35, 17), (25, 27), (21, 42), (24, 56), (30, 66), (31, 76), (40, 84), (50, 85)], 'olive', 2, True)
    g.poly([(50, 15), (36, 17), (26, 27), (23, 38), (40, 34), (50, 35)], 'olive', 3); g.poly([(47, 16), (36, 19), (29, 27), (40, 25)], 'olive', 4)
    g.poly([(64, 17), (75, 28), (79, 42), (76, 56), (70, 66), (66, 60), (71, 44)], 'olive', 0)
    for y in (22, 27): g.line(37, y, 47, y + 1, 'olive', 1); g.line(53, y + 1, 63, y, 'olive', 0)     # furrows
    g.both([(23, 48), (40, 50), (38, 58), (30, 63), (25, 56)], 'olive', 3); g.both([(28, 60), (37, 57), (34, 74), (31, 72)], 'olive', 1)    # cheekbone and the hollow under it
    # eye sockets under one heavy brow
    g.both([(26, 36), (45, 39), (44, 49), (30, 48)], 'ink', 2)
    red = mode != 'calm'
    for x0, x1, p in ((31, 42, 38), (57, 68, 59)):
        g.poly([(x0, 41), (x1, 42), (x1 - 1, 46), (x0 + 2, 46)], 'yellow' if red else 'white', 4 if red else 2)
        g.rect(p, 41, p + 3, 45, 'red', 2 if red else 0); g.rect(p + 1, 42, p + 2, 44, 'ink'); g.put(p, 41, ('white', 2))
    g.poly([(23, 34), (47, 37), (50, 40), (53, 37), (77, 34), (76, 40), (54, 43), (46, 43), (24, 40)], 'olive', 3, True)
    g.poly([(24, 35), (47, 38), (46, 39), (24, 37)], 'olive', 4); g.poly([(53, 40), (76, 36), (76, 40), (54, 43)], 'olive', 1)
    # broken nose
    g.poly([(47, 42), (53, 42), (56, 57), (50, 61), (43, 57)], 'olive', 2, False); g.poly([(47, 42), (50, 42), (49, 59), (43, 57)], 'olive', 4)
    g.poly([(51, 43), (53, 42), (57, 57), (51, 61)], 'olive', 0); g.rect(44, 58, 46, 59, 'ink'); g.rect(52, 58, 55, 59, 'ink')
    # the scar, stitched
    for (x0, y0, x1, y1) in ((30, 20, 34, 33), (34, 47, 31, 58), (31, 58, 35, 68)): g.line(x0, y0, x1, y1, 'red', 1, 2); g.line(x0 + 2, y0, x1 + 2, y1, 'red', 3)
    for x, y in ((29, 23), (31, 28), (31, 51), (30, 56), (30, 62), (32, 66)): g.rect(x - 1, y, x + 5, y, 'ink')
    # mouth
    if mode == 'calm':
        g.poly([(35, 68), (65, 66), (66, 74), (36, 75)], 'ink', 2)
        for i in range(7): g.rect(37 + i * 4, 69 - (i > 3), 39 + i * 4, 72 - (i > 3), 'white', 2 if i % 3 else 1)
        g.rect(41, 69, 43, 72, 'gold', 3)
        g.line(35, 67, 64, 65, 'olive', 0); g.poly([(40, 77), (60, 77), (56, 82), (44, 82)], 'olive', 3)
    else:
        g.poly([(33, 64), (67, 64), (69, 72), (63, 82), (37, 82), (31, 72)], 'ink', 2); g.poly([(38, 71), (62, 71), (59, 80), (41, 80)], 'maw', 1); g.poly([(43, 74), (57, 74), (55, 80), (45, 80)], 'maw', 3)
        for i in range(8):
            x = 34 + i * 4; g.poly([(x, 65), (x + 4, 65), (x + 2, 71 if i % 2 else 73)], 'white', 2 if i % 3 else 1)
        for i in range(6): x = 38 + i * 4; g.poly([(x, 82), (x + 4, 82), (x + 2, 76)], 'white', 2 if i % 3 else 1)
        g.poly([(34, 65), (38, 65), (36, 73)], 'gold', 3)
    if mode == 'hurt':
        # the crown blown off: a jagged rim of bone, the brain standing in it
        for y in range(0, 27):
            for x in range(20, 81): g.c[y][x] = None
        lobes = [([(29, 24), (31, 13), (39, 6), (49, 5), (49, 26)], 3), ([(51, 26), (51, 5), (61, 6), (69, 13), (71, 24)], 2)]
        for pts, t in lobes: g.poly(pts, 'brain', t, True)
        g.poly([(33, 14), (40, 8), (47, 8), (45, 11), (37, 15)], 'brain', 4); g.poly([(62, 26), (68, 14), (71, 24)], 'brain', 1)
        for pts in (((32, 19), (37, 16), (40, 19), (45, 16)), ((34, 23), (39, 21), (43, 24), (48, 20)), ((40, 11), (43, 14), (48, 12)), ((53, 12), (57, 15), (61, 11), (66, 15)), ((52, 20), (57, 18), (60, 22), (66, 19), (69, 21))):
            for p, q in zip(pts, pts[1:]): g.line(*p, *q, 'brain', 0); g.line(p[0], p[1] + 1, q[0], q[1] + 1, 'brain', 1)
        rim = [(21, 34), (23, 26), (28, 21), (31, 26), (36, 22), (41, 27), (46, 23), (50, 27), (55, 22), (60, 27), (65, 22), (69, 26), (73, 21), (77, 27), (79, 34), (53, 36), (50, 38), (47, 36)]
        g.poly(rim, 'olive', 2, True); g.poly(rim[:7] + [(47, 33), (24, 31)], 'olive', 3)
        for x in (25, 33, 43, 52, 62, 70): g.rect(x, 27, x + 1, 30 + x % 4, 'red', 2)
        g.rect(14, 24, 19, 27, 'dark', 2); g.rect(82, 22, 86, 26, 'dark', 2)
        for x0, y0, x1, y1 in ((22, 25, 14, 14), (24, 22, 21, 10), (77, 25, 86, 13), (75, 22, 80, 9)): g.line(x0, y0, x1, y1, 'ink', 2, 2); g.rect(x1, y1, x1 + 1, y1 + 1, 'yellow', 3)      # torn cable
        for x, y in ((40, 48), (61, 48)): g.rect(x, y, x + 1, y + 12, 'red', 2)
    return g
for m in ('calm', 'rage', 'hurt'): add(f'SCARFACE_{m.upper()}', scarface(m))

# ------------------------------------------------------------ Cobra Death: plated, horned, angular
def cobra_seg():
    g = G(48, 48); C = 24
    at = lambda a, r: (C + math.cos(a) * r, C + math.sin(a) * r)
    for i in range(8):                                                             # thorns
        a = i * math.pi / 4; t = 3 if math.cos(a + 2.25) > 0 else 1
        g.poly([at(a - 0.24, 17), at(a, 23.5), at(a + 0.24, 17)], 'purple', t, True)
    ring = [at(math.pi / 8 + i * math.pi / 4, 19.5) for i in range(8)]; mid = [at(math.pi / 8 + i * math.pi / 4, 12) for i in range(8)]
    g.edge(g.inside(ring))
    for i in range(8):
        a = math.pi / 4 * (i + 1); g.poly([ring[i], ring[(i + 1) % 8], mid[(i + 1) % 8], mid[i]], 'cgreen', tone_of(math.cos(a + 2.25) * 0.95))
    for p, q in zip(ring, mid): g.line(*p, *q, 'ink', 2)
    g.poly(mid, 'cgreen', 2, True); g.poly([mid[4], mid[5], mid[6], (C, C), mid[3]], 'cgreen', 3)
    g.poly([(24, 15), (32, 24), (24, 33), (16, 24)], 'purple', 2, True); g.poly([(24, 15), (24, 24), (16, 24)], 'purple', 4); g.poly([(32, 24), (24, 33), (24, 24)], 'purple', 1)
    return g
def cobra_head():
    g = G(60, 54); m = lambda pts: [(x, 54 - y) for x, y in pts]
    def two(pts, mat, tone, ink=False): g.poly(m(pts), mat, max(0, tone - 1), ink); g.poly(pts, mat, tone, ink)
    two([(0, 3), (16, 10), (20, 17), (8, 16)], 'yellow', 3, True)                    # horns swept back
    two([(12, 2), (28, 8), (30, 14), (20, 13)], 'yellow', 3, True)
    g.poly([(4, 27), (8, 14), (20, 7), (34, 8), (50, 17), (55, 22), (55, 32), (50, 37), (34, 46), (20, 47), (8, 40)], 'red', 2, True)     # hood
    two([(4, 27), (8, 14), (20, 7), (26, 16), (14, 22)], 'red', 3); two([(20, 7), (34, 8), (40, 17), (26, 16)], 'red', 2, True)
    g.poly([(20, 7), (34, 8), (36, 11), (23, 10)], 'red', 4); g.poly([(8, 14), (18, 8), (20, 11), (10, 17)], 'red', 4)
    g.poly([(20, 47), (34, 46), (50, 37), (46, 36), (32, 42), (20, 43), (8, 37), (8, 40)], 'red', 0)
    # plates down the middle of the skull
    for x, w, t in ((6, 9, 2), (15, 10, 3), (25, 11, 3)):
        g.poly([(x, 27), (x + 3, 21), (x + w, 20), (x + w + 2, 27), (x + w, 34), (x + 3, 33)], 'red2', t, True); g.poly([(x, 27), (x + 3, 21), (x + w, 20), (x + w + 1, 24), (x + 4, 25)], 'red2', 4)
    # snout and open jaws
    g.poly([(37, 18), (50, 19), (57, 23), (57, 31), (50, 35), (37, 36)], 'red', 3, True); g.poly([(37, 30), (57, 29), (57, 31), (50, 35), (37, 36)], 'red', 1)
    g.poly([(47, 23), (58, 24), (58, 30), (47, 31)], 'maw', 1, True); g.poly([(51, 26), (60, 26), (60, 28), (51, 28)], 'maw', 3)
    for y0, y1 in ((22, 26), (32, 28)):
        g.poly([(50, y0), (54, y0), (53, y1)], 'white', 2) if y0 < y1 else g.poly([(50, y0), (54, y0), (53, y1)], 'white', 1)
        g.poly([(55, y0 + (1 if y0 < y1 else -1)), (58, y0 + (1 if y0 < y1 else -1)), (57, y1)], 'white', 2)
    # eyes: slits under a ridge
    for y in (15, 35):
        g.poly([(35, y), (45, y + 1), (46, y + 4), (36, y + 4)], 'ink', 2, True); g.rect(37, y + 1, 44, y + 3, 'yellow', 3); g.rect(41, y + 1, 41, y + 3, 'ink'); g.rect(37, y + 1, 39, y + 1, 'white', 2)
    return g
add('COBRA_SEGMENT', cobra_seg()); add('COBRA_HEAD', cobra_head())

# ------------------------------------------------------------ prizes and gear (hand rows, framed plaques)
ITEM_PALETTE = {"k": "#0b0b12", "g": "#2fa84a", "G": "#1b6b2e", "w": "#ffffff", "m": "#9a9aa4", "M": "#5a5a66", "d": "#1a1a22", "y": "#f0c040", "Y": "#b8860b", "r": "#d9342b", "R": "#9c1f18", "b": "#2a4fc9", "B": "#1a3390", "c": "#22d3ee", "o": "#e8742a", "s": "#f1b98a", "p": "#f472b6", "e": "#38bdf8"}
ITEMS = {
    "cash": ["..........", ".kkkkkkkk.", "kggggggggk", "kgGwwwwGgk", "kgGwwwwGgk", "kggggggggk", "kGGGGGGGGk", ".kkkkkkkk.", "..........", ".........."],
    "toaster": ["..........", ".kkkkkkkk.", "kmmkkkkmmk", "kmmmmmmmmk", "kmMmmmmMmk", "kmmmmmmmmk", "kMMMMMMMMk", ".kkkkkkkk.", "..k....k..", ".........."],
    "vcr": ["..........", "..........", "kkkkkkkkkk", "kddddddddk", "kdMMMMMddk", "kdkkkkkrdk", "kddddddddk", "kkkkkkkkkk", "..........", ".........."],
    "car": ["..........", "...kkkk...", "..krrrrk..", ".kkrccrkk.", "krrrrrrrrk", "krrrrrrrrk", ".kkrccrkk.", "..krrrrk..", "...kkkk...", ".........."],
    "key": ["kkkkkkkkkk", "kbbbbbbbbk", "kbbkkkbbbk", "kbkyyykbbk", "kbkykykbbk", "kbkyyykbbk", "kbbkykbbbk", "kbbkyykbbk", "kbbbkkbbbk", "kkkkkkkkkk"],
    "spread": ["kkkkkkkkkk", "kggggggggk", "kgwggwggwk", "kgkwgwgwgk", "kggkwwwggk", "kgggkwkggk", "kgggkwkggk", "kgggkwkggk", "kggggggggk", "kkkkkkkkkk"],
    "grenade": ["kkkkkkkkkk", "kbbbbbbbbk", "kbbbbkkbbk", "kbbbkddkbk", "kbbkddddkk", "kbbkdwddkk", "kbbkddddkk", "kbbbkddkbk", "kbbbbkkbbk", "kkkkkkkkkk"],
    "rocket": ["kkkkkkkkkk", "kooooooook", "koookwkook", "kookwwwkok", "kookwwwkok", "kookwrwkok", "kookwwwkok", "kokwwkwwkk", "kooooooook", "kkkkkkkkkk"],
    "shield": ["kkkkkkkkkk", "kmmmmmmmmk", "kmkkkkkkmk", "kmkccccckk", "kmkcwcccmk", "kmkccccmmk", "kmmkcccmmk", "kmmmkckmmk", "kmmmmkmmmk", "kkkkkkkkkk"],
    "boots": ["kkkkkkkkkk", "kyyyyyyyyk", "kyyykkkyyk", "kyyykddkyk", "kyyykddkyk", "kyykkddkyk", "kykddddkyk", "kykddddkyk", "kyykkkkkyk", "kkkkkkkkkk"],
    "bomb": ["kkkkkkkkkk", "krrrrrkyrk", "krrrrkyrrk", "krrkkkkrrk", "krkddddkrk", "krkdwdddkk", "krkddddkrk", "krkddddkrk", "krrkkkkrrk", "kkkkkkkkkk"],
    "life": ["kkkkkkkkkk", "kppppppppk", "kpkkpkkppk", "kkwwkwwkpk", "kkwwwwwkpk", "kpkwwwkppk", "kppkwkpppk", "kpppkppppk", "kppppppppk", "kkkkkkkkkk"]
}
SKULL = ["..kkkkk..", ".kwwwwwk.", "kwwwwwwwk", "kwkwwwkwk", "kwkkwkkwk", ".kwwwwwk.", ".kkwkwkk.", "..kwkwk..", "...kkk..."]

# ------------------------------------------------------------ gallery + emit
POOL = string.ascii_lowercase + string.ascii_uppercase + string.digits
def encode(entry):
    cells = entry['cells']
    order = list(entry['order'] or [])
    for row in cells:
        for c in row:
            if c and c[0] not in order: order.append(c[0])
    letters = {}
    palette = {}
    for i, mat in enumerate(order):
        for t in range(5):
            L = POOL[i * 5 + t]; letters[(mat, t)] = L; palette[L] = MATS[mat][t]
    rows = [''.join('.' if c is None else letters[c] for c in row) for row in cells]
    used = {ch for r in rows for ch in r if ch != '.'}
    palette = {k: v for k, v in palette.items() if k in used}
    return dict(rows=rows, palette=palette, scale=entry['scale'], order=order)
def render(enc, zoom):
    rows, pal, scale = enc['rows'], enc['palette'], enc['scale']
    w, h = len(rows[0]), len(rows)
    im = Image.new('RGBA', (w * scale * zoom, h * scale * zoom), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    for y, r in enumerate(rows):
        for x, c in enumerate(r):
            if c == '.': continue
            d.rectangle((x * scale * zoom, y * scale * zoom, (x + 1) * scale * zoom - 1, (y + 1) * scale * zoom - 1), fill=pal[c])
    return im
HEADER = """/**
 * PRIME TIME's pixel art: every figure on the floor as an authored bitmap
 * after Smash TV's own digitised sprites (Williams, 1990), rendered once
 * into an offscreen canvas per sprite (`sprite()`) and blitted with
 * smoothing off so every block stays a block at any device-pixel ratio.
 *
 * THIS FILE IS GENERATED by `scripts/primetime-sprite-rig.py`; edit the rig
 * and re-run it rather than the rows. The rig cuts each figure from flat
 * planes, five tones to a material, lit from the top left in hard bands with
 * a dark line round every part and no dither. The contestant is the
 * blue-haired, red-shirted first player in a white headband, two stride
 * frames per facing; the clubbers are brutes in the studio's jacket with a studded bat up;
 * the orbs faceted lilac drones with one eye over a red thruster; the mines
 * grey four-bladed jacks with red tips; Mutoid Man a stitched flesh head and
 * a wall of green muscle bolted to a grey tank; Scarface a scarred olive
 * face in eight bladed steel plates whose crown blows off to show the brain;
 * Cobra Death a horned red skull over plated green segments with purple
 * thorns. The prizes and the gear are hand rows: framed plaques as the
 * arcade drew every pick-up that was not loot.
 *
 * `validateSprite` checks every row's width and every letter's colour;
 * `sprite()` runs it before drawing and `tests/games/primetime.test.ts`
 * runs it over `ALL_SPRITES` without a DOM, so a slipped pixel fails a test
 * rather than drawing a sheared figure. `.` is transparent.
 */

import type { ItemId } from './items';

export interface SpriteDef {
  rows: string[];
  palette: Record<string, string>;
  /** Logical pixels per bitmap pixel. */
  scale: number;
}

export interface Sprite {
  canvas: HTMLCanvasElement;
  w: number;
  h: number;
}

/** Throws on a row of the wrong width or a letter with no colour. */
export function validateSprite(name: string, def: SpriteDef): void {
  const w = def.rows[0].length;
  for (const row of def.rows) {
    if (row.length !== w) throw new Error(`sprite ${name}: row "${row}" is ${row.length} wide, not ${w}`);
    for (const c of row) {
      if (c !== '.' && !def.palette[c]) throw new Error(`sprite ${name}: no colour for "${c}"`);
    }
  }
}

const cache = new Map<string, Sprite>();

/** The rendered sprite, built on first use and kept; null until a canvas context exists. */
export function sprite(name: string, def: SpriteDef): Sprite | null {
  const hit = cache.get(name);
  if (hit) return hit;
  validateSprite(name, def);
  const w = def.rows[0].length;
  const canvas = document.createElement('canvas');
  canvas.width = w * def.scale;
  canvas.height = def.rows.length * def.scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  def.rows.forEach((row, y) => {
    for (let x = 0; x < w; x++) {
      const c = row[x];
      if (c === '.') continue;
      ctx.fillStyle = def.palette[c];
      ctx.fillRect(x * def.scale, y * def.scale, def.scale, def.scale);
    }
  });
  const built = { canvas, w: canvas.width, h: canvas.height };
  cache.set(name, built);
  return built;
}

/** The same bitmap in solid white, for the flash on an enemy that has just been hit. */
export function flashDef(def: SpriteDef): SpriteDef {
  return { ...def, palette: Object.fromEntries(Object.keys(def.palette).map(k => [k, '#ffffff'])) };
}

/** Blits a sprite centred on (x, y), optionally mirrored, with no smoothing. */
export function drawSprite(ctx: CanvasRenderingContext2D, s: Sprite | null, x: number, y: number, flipX = false, angle = 0): void {
  if (!s) return;
  const smoothing = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = false;
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  if (angle) ctx.rotate(angle);
  if (flipX) ctx.scale(-1, 1);
  ctx.drawImage(s.canvas, -s.w / 2, -s.h / 2);
  ctx.restore();
  ctx.imageSmoothingEnabled = smoothing;
}

/** Five tones of a material, deep to highlight, as the rig lights them. */
export type Tones = [string, string, string, string, string];
"""

def ts_def(enc, indent='  '):
    rows = ',\n'.join(f"{indent}  '{r}'" for r in enc['rows'])
    pal = ', '.join(f"{k}: '{v}'" for k, v in enc['palette'].items())
    return f"{{\n{indent}scale: {enc['scale']},\n{indent}palette: {{ {pal} }},\n{indent}rows: [\n{rows}\n{indent}]\n{indent[:-2]}}}"

def emit_ts(enc, path):
    out = [HEADER]
    w = out.append
    w("/** The contestant: two stride frames for each facing, chosen by his aim and his walk. */")
    w("export const PLAYER: Record<'front' | 'back' | 'side', SpriteDef[]> = {")
    for v in ('front', 'back', 'side'):
        w(f"  {v}: [" + ", ".join(ts_def(enc[f'PLAYER_{v.upper()}_{f}'], '    ') for f in (0, 1)) + "],")
    w("};")
    w("/** The fallen contestant for the death. */")
    w("export const PLAYER_DOWN: SpriteDef = " + ts_def(enc['PLAYER_DOWN']) + ";")
    w("""
/**
 * The clubbers' three stride frames. Letters a to e are the suit's five
 * tones and f to j the skin's, so a studio's kit recolours the figure by
 * swapping those two blocks: the first studio's is the arcade's green grunt
 * with a flesh head, the second's orange with a blue-skinned head, the
 * third's purple with a yellow one.
 */
export const GRUNT_KITS: { suit: Tones; skin: Tones }[] = [
  { suit: ['#0f4a1a', '#1e7a2c', '#2fb044', '#5fd86a', '#a8f0a8'], skin: ['#8a3a1a', '#c0683a', '#e8955e', '#f6b98a', '#ffd9bd'] },
  { suit: ['#6a2a08', '#a8481a', '#e8742a', '#ffa050', '#ffd0a0'], skin: ['#1a2a6a', '#3a5acc', '#8fb0ff', '#b8ccff', '#e0ecff'] },
  { suit: ['#2a1050', '#5a2a99', '#8a4bd6', '#b080f0', '#d8c0ff'], skin: ['#6a5010', '#b89a20', '#f0d040', '#f8e080', '#fff8c0'] }
];""")
    w("const GRUNT_FRAMES: SpriteDef[] = [" + ", ".join(ts_def(enc[f'GRUNT_{f}'], '  ') for f in range(3)) + "];")
    w("""/** The clubber's frame in a studio's kit. */
export function gruntSprite(kit: number, frame: number): SpriteDef {
  const k = GRUNT_KITS[kit % GRUNT_KITS.length];
  const base = GRUNT_FRAMES[frame];
  const palette = { ...base.palette };
  'abcde'.split('').forEach((c, i) => (palette[c] = k.suit[i]));
  'fghij'.split('').forEach((c, i) => (palette[c] = k.skin[i]));
  return { ...base, palette };
}
export const GRUNT: SpriteDef[] = GRUNT_FRAMES.map((_, f) => gruntSprite(0, f));

/**
 * An orb: a faceted lilac drone on its red thruster. A quiet orb's eye is
 * dull; one that shoots has a red one, which goes white for the charge before
 * a shot. The eye sweeps and the light walks round the facets over four frames.
 */
export const ORB_FRAMES = 4;""")
    w("const ORB_SPRITES: Record<'quiet' | 'armed' | 'charging', SpriteDef[]> = {")
    for st in ('quiet', 'armed', 'charging'):
        w(f"  {st}: [" + ", ".join(ts_def(enc[f'ORB_{st}_{f}'], '    ') for f in range(4)) + "],")
    w("};")
    w("export const orbSprite = (state: 'quiet' | 'armed' | 'charging', frame: number): SpriteDef => ORB_SPRITES[state][frame % ORB_FRAMES];")
    w("/** A mine: Smash TV's grey four-pronged jack with a red lamp on each tip; the renderer blinks them. */")
    w("export const MINE: SpriteDef = " + ts_def(enc['MINE']) + ";")
    w("/** Mr Shrapnel: a walking steel robot with a red core that bursts into shards, two frames. */")
    w("export const SHRAPNEL: SpriteDef[] = [" + ", ".join(ts_def(enc[f'SHRAPNEL_{f}'], '  ') for f in range(2)) + "];")
    w("/** A tank: the arcade's grey hover-tank with its pilot in the saddle; the turret is the renderer's. */")
    w("export const TANK: SpriteDef = " + ts_def(enc['TANK']) + ";")
    w("/** A snake's head, facing right to be turned along its heading, and its body segment. */")
    w("export const SNAKE_HEAD: SpriteDef = " + ts_def(enc['SNAKE_HEAD']) + ";")
    w("export const SNAKE_SEGMENT: SpriteDef = " + ts_def(enc['SNAKE_SEGMENT']) + ";")
    w("/** Mutoid Man, whole, 108 x 138; the hurt variant has his hide torn to the steel beneath. */")
    w("export const MUTOID: SpriteDef = " + ts_def(enc['MUTOID']) + ";")
    w("export const MUTOID_HURT: SpriteDef = " + ts_def(enc['MUTOID_HURT']) + ";")
    w("/** Scarface: his float, the red-eyed open-mouthed wind-up and charge, and his second stage with the brain showing. */")
    w("export const SCARFACE: Record<'calm' | 'rage' | 'hurt', SpriteDef> = {")
    for m in ('calm', 'rage', 'hurt'):
        w(f"  {m}: " + ts_def(enc[f'SCARFACE_{m.upper()}'], '    ') + ",")
    w("};")
    w("/** Cobra Death's head, facing right to be turned along its heading, and a body segment. */")
    w("export const COBRA_HEAD: SpriteDef = " + ts_def(enc['COBRA_HEAD']) + ";")
    w("export const COBRA_SEGMENT: SpriteDef = " + ts_def(enc['COBRA_SEGMENT']) + ";")
    w("""
/**
 * The prizes and the gear, ten pixels square: cash is a banded bundle of
 * notes, the toaster and the VCR are the boxes they are, the car a red
 * roof; everything else is a framed plaque with a glyph, which is how the
 * arcade drew every pick-up that was not loot. Drawn at scale 2 on the
 * floor and at scale 1 on the map and over the doors.
 */""")
    pal = ', '.join(f"{k}: '{v}'" for k, v in ITEM_PALETTE.items())
    w(f"const ITEM_PALETTE = {{ {pal} }};")
    w("export const ITEM_SPRITES: Record<ItemId, SpriteDef> = {")
    for k, rows in ITEMS.items():
        r = ', '.join(f"'{x}'" for x in rows)
        w(f"  {k}: {{ scale: 2, palette: ITEM_PALETTE, rows: [{r}] }},")
    w("};")
    r = ', '.join(f"'{x}'" for x in SKULL)
    w("/** The boss marker on the map and over a door that leads to him. */")
    w(f"export const SKULL: SpriteDef = {{ scale: 2, palette: {{ k: '#0b0b12', w: '#ffffff' }}, rows: [{r}] }};")
    w("""
/** Every bitmap the module ships, for the width-and-palette test. */
export const ALL_SPRITES: Record<string, SpriteDef> = {
  ...Object.fromEntries((['front', 'back', 'side'] as const).flatMap(v => PLAYER[v].map((d, f) => [`PLAYER_${v}_${f}`, d]))),
  PLAYER_DOWN,
  ...Object.fromEntries(GRUNT_KITS.flatMap((_, kit) => [0, 1, 2].map(f => [`GRUNT_${kit}_${f}`, gruntSprite(kit, f)]))),
  ...Object.fromEntries((['quiet', 'armed', 'charging'] as const).flatMap(s => [0, 1, 2, 3].map(f => [`ORB_${s}_${f}`, orbSprite(s, f)]))),
  MINE,
  SHRAPNEL_0: SHRAPNEL[0],
  SHRAPNEL_1: SHRAPNEL[1],
  TANK,
  SNAKE_HEAD,
  SNAKE_SEGMENT,
  MUTOID,
  MUTOID_HURT,
  SCARFACE_CALM: SCARFACE.calm,
  SCARFACE_RAGE: SCARFACE.rage,
  SCARFACE_HURT: SCARFACE.hurt,
  COBRA_HEAD,
  COBRA_SEGMENT,
  ...Object.fromEntries(Object.entries(ITEM_SPRITES).map(([k, v]) => [`ITEM_${k}`, v])),
  SKULL
};
""")
    open(path, 'w').write('\n'.join(out))

if __name__ == '__main__':
    encoded = {n: encode(e) for n, e in SPRITES.items()}
    zoom = 3; x = y = 8; rowh = 0; W = 1600
    sheet = Image.new('RGB', (W, 1800), '#3a3a3e'); d = ImageDraw.Draw(sheet)
    for n, enc in encoded.items():
        im = render(enc, zoom)
        if x + im.width + 8 > W: x = 8; y += rowh + 26; rowh = 0
        sheet.paste(im, (x, y + 14), im); d.text((x, y), n, fill='#ffd000')
        x += max(im.width, 80) + 12; rowh = max(rowh, im.height + 14)
    sheet.crop((0, 0, W, y + rowh + 30)).save(sys.argv[1])
    json.dump(encoded, open(sys.argv[2], 'w'))
    if len(sys.argv) > 3: emit_ts(encoded, sys.argv[3])
    print('sprites', len(encoded))
