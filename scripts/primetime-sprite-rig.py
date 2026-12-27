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
    # The clubbers' own hair: skin until a look says otherwise, and no crest at all.
    'crown':   ['#8a3a1a', '#c0683a', '#e8955e', '#f6b98a', '#ffd9bd'],
    'crest':   ['#120a16', '#c02878', '#c02878', '#ff5cb0', '#ff5cb0'],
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
        s.warp = None   # moves the corners of planes and lines, to turn a drawing a little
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
        if s.warp: pts = [s.warp(*p) for p in pts]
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
        if s.warp: (x0, y0), (x1, y1) = s.warp(x0, y0), s.warp(x1, y1)
        n = int(max(abs(x1 - x0), abs(y1 - y0))) or 1
        for i in range(n + 1):
            x, y = round(x0 + (x1 - x0) * i / n), round(y0 + (y1 - y0) * i / n)
            for k in range(w): s.put(x + k, y, (mat, tone))

SPRITES = {}   # name -> dict(cells=grid of (mat,tone)|None, scale, order=[materials])
def add(name, g, at=None, order=None):
    """Keeps a drawing, trimmed to its pixels; `at` is the cell that lands on the point it is drawn at (its middle when left out)."""
    if at:
        ys = [y for y, r in enumerate(g.c) if any(r)]; xs = [x for x in range(g.w) if any(r[x] for r in g.c)]
        g.c = [r[xs[0]:xs[-1] + 1] for r in g.c[ys[0]:ys[-1] + 1]]; at = (at[0] - xs[0], at[1] - ys[0])
    SPRITES[name] = dict(cells=g.c, at=at, order=order)

def inks(skin='skin', hair='hair'):
    return {'o': INK, 'H': (hair, 3), 'h': (hair, 2), 'j': (hair, 1), 'S': (skin, 3), 's': (skin, 2), 'd': (skin, 1), 'D': (skin, 0),
            'C': ('crown', 3), 'c': ('crown', 2), 'k': ('crown', 1), 'x': ('crest', 0), 'z': ('crest', 1), 'X': ('crest', 3), 'Y': ('crest', 2), 'L': (skin, 4), 'w': ('white', 2), 'W': ('white', 2), 'v': ('white', 1), 'e': ('ink', 1), 'b': ('ink', 2), 'm': ('red', 0), 'r': ('red', 3)}
def straight(w0, w1=None): return [(0, w0, w0), (1, w0 if w1 is None else w1, w0 if w1 is None else w1)]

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

HEAD_FRONT34 = [
    '..oooooo..',
    '.oHHhHhho.',
    'oHhhHhhhho',
    'oWWWWWWWWo',
    'vohjSSSsso',
    'oohSbbSbbo',
    '.ojSSeSseo',
    '.ojsSSSSdo',
    '..osSmwwmo',
    '..odsSsdo.',
    '...ooooo..']
HEAD_BACK34 = [
    '..oooooo..',
    '.oHHhHhjo.',
    'oHhhHhhhjo',
    'oWWWWWWWWo',
    'oHWvhhhsSo',
    'ovhhhhjsso',
    'ohvhhhjsdo',
    '.oHhhhjdo.',
    '.ojhhjddo.',
    '..ojjsdo..',
    '...oooo...']
PLAYER_HEADS = [HEAD_SIDE, HEAD_FRONT34, HEAD_FRONT, HEAD_BACK34, HEAD_BACK]

# ------------------------------------------------------------ a walking figure
# The runners are posed as skeletons on the floor plan (forward, left, up),
# turned to one of five headings and drawn part by part, furthest first; the
# other three headings are the mirror's. One pose therefore walks the same
# way whichever way it faces, and nobody's feet slide.
HEADINGS = {'e': 0, 'se': 45, 's': 90, 'ne': -45, 'n': -90}
STRIDE = 4      # frames in a walk

class Pose:
    def __init__(p, g, heading, foot):
        p.g, p.a, p.at, p.parts = g, math.radians(HEADINGS[heading]), foot, []
    def plan(p, f, l):
        """Forward and right of the body, to the floor's x and y."""
        return f * math.cos(p.a) - l * math.sin(p.a), f * math.sin(p.a) + l * math.cos(p.a)
    def px(p, j):
        x, y = p.plan(j[0], j[1])
        return p.at[0] + x, p.at[1] + y * 0.62 - j[2] * 0.92
    def depth(p, j): return p.plan(j[0], j[1])[1]
    def add(p, depth, draw): p.parts.append((depth, len(p.parts), draw))
    def limb(p, joints, cuts, mats, bias=0):
        q = [p.px(j) for j in joints]
        group = [(q[i], q[i + 1], cuts[i], mats[i]) for i in range(len(q) - 1)]
        p.add(sum(p.depth(j) for j in joints) / len(joints) + bias, lambda: p.g.slabs(group))
    def finish(p):
        for _, _, draw in sorted(p.parts, key=lambda t: t[:2]): draw()

def bend(a, b, la, lb, out):
    """The joint between two bones, bent towards `out`."""
    d = [b[i] - a[i] for i in range(3)]
    L = math.sqrt(sum(v * v for v in d)) or 1
    L2 = min(L, la + lb - 0.01)
    k = (la * la - lb * lb + L2 * L2) / (2 * L2)
    h = math.sqrt(max(0, la * la - k * k))
    u = [v / L for v in d]
    dot = sum(out[i] * u[i] for i in range(3)); o = [out[i] - dot * u[i] for i in range(3)]
    n = math.sqrt(sum(v * v for v in o)) or 1
    return tuple(a[i] + u[i] * k + o[i] / n * h for i in range(3))

def stride(p, frame, hip, thigh, calf, reach, lift, gap, mat, boot, fat=1.0, idle=False):
    """A pair of legs, half a turn apart, and the hips' own dip."""
    for side in (-1, 1):
        ph = (frame / STRIDE + (0.5 if side > 0 else 0)) * 2 * math.pi + 0.4
        f, up = (side * 1.4, 0) if idle else (math.cos(ph) * reach, max(0, math.sin(ph)) * lift)
        # Forward while it is in the air, back while it bears the weight.
        h = (hip[0], side * gap, hip[2]); foot = (-f, side * (gap + 0.6), 1.5 + up)
        knee = bend(h, foot, thigh, calf, (1, 0, 0.1))
        c = lambda w0, w1, w2: [(0, w0 * fat, w0 * fat), (0.5, w1 * fat, w1 * fat), (1, w2 * fat, w2 * fat)]
        toe = (foot[0] + 4.2, foot[1], foot[2] - (0.8 if up else 0) - 0.4)
        def draw(h=h, knee=knee, foot=foot, toe=toe):
            a, b = p.px((foot[0] - 1.6, foot[1], foot[2])), p.px(toe)
            p.g.slabs([(a, b, straight(2.1, 1.9), boot)])
            p.g.slabs([(p.px(h), p.px(knee), c(2.9, 2.8, 2.1), mat), (p.px(knee), p.px(foot), c(2.1, 2.2, 1.7), mat)])
        p.add(p.depth(knee) + side * 0.01, draw)

def trunk(p, hip, neck, wide, deep, waist, mat, extra=None):
    """The body between hips and neck, as wide on the screen as its heading makes it."""
    s, c = abs(math.sin(p.a)), abs(math.cos(p.a))
    w = lambda k: math.hypot(wide * k * s, deep * k * c)
    a, b = p.px(neck), p.px(hip)
    cut = [(0, w(0.5), w(0.5)), (0.12, w(0.98), w(0.98)), (0.4, w(1), w(1)), (0.85, w(waist), w(waist)), (1, w(waist), w(waist))]
    def draw():
        p.g.slabs([(a, b, cut, mat)])
        if extra: extra(a, b, w)
    p.add(p.depth(((hip[0] + neck[0]) / 2, 0, 0)), draw)

# The gun is laid straight along the aim *on the screen*, through the one line
# a round is drawn on, so the tracer always leaves the muzzle; only its length
# is foreshortened. render.ts draws a round GUN_UP pixels above the feet.
GUN_UP = 19
GUN_LONG = {'e': 1.0, 'se': 0.78, 's': 0.43, 'ne': 0.84, 'n': 0.94}
def barrel(heading, f, up=0):
    a = math.radians(HEADINGS[heading]); k = f * GUN_LONG[heading]
    return 40 + math.cos(a) * k, 52 - GUN_UP + math.sin(a) * k - up

def hold(p, pt, z):
    """The joint at height `z` that is seen at a point of the picture, for a hand to be put there."""
    x, y = pt[0] - p.at[0], (pt[1] - p.at[1] + z * 0.92) / 0.62
    return x * math.cos(p.a) + y * math.sin(p.a), -x * math.sin(p.a) + y * math.cos(p.a), z

def player(heading, frame):
    """Three and a half heads tall in a runner's crouch, both hands on the gun."""
    idle = frame < 0
    # Firing up the screen he leans out to the left of the gun, or his own head would hide it.
    g = G(80, 72); p = Pose(g, heading, (40 - {'n': 6, 'ne': 2}.get(heading, 0), 52))
    dip = 0 if idle else (0.9 if frame % 2 else 0)
    hip, neck = (-0.5, 0, 16.5 - dip), (2.6 if not idle else 1.6, 0, 29.5 - dip)
    # Head on, the legs are planted wide either side of the gun.
    stride(p, max(0, frame), hip, 8.6, 8.4, 6.4, 5, {'s': 4.3, 'n': 3.4}.get(heading, 2.9), 'jeans', 'white', idle=idle)
    twist = 0 if idle else math.cos((frame / STRIDE) * 2 * math.pi + 0.4) * 0.8
    def shirt(a, b, w):
        # Belt, and the numbers of a contestant on his back.
        x, y = b; n = w(0.74)
        g.rect(x - n, y - 1, x + n - 1, y + 1, 'ink')
        if heading in ('s', 'se'): g.rect(x - 2 + (2 if heading == 'se' else 0), y - 1, x + 1 + (2 if heading == 'se' else 0), y + 1, 'gold', 3)
        if heading == 'n': g.stamp(['W.WWW', 'W.W.W', 'W.W.W', 'W.W.W', 'W.WWW'], round(a[0]) - 3, round(a[1]) + 4, inks())
        if heading == 'ne': g.stamp(['WWW', 'W.W', 'W.W', 'WWW'], round(a[0]) - 4, round(a[1]) + 5, inks())
    trunk(p, hip, neck, 6.9, 4.7, 0.72, 'shirt', shirt)
    gz = 21 - dip
    # The arms: a sleeve to the elbow, bare below it; the left hand under the barrel, the right at the grip.
    fore, grip = {'e': (12, 4.5), 'se': (11, 3), 's': (13, 1), 'ne': (12, 3), 'n': (13, 2)}[heading]
    side_of = {'s': 3.4, 'n': 2.4}.get(heading, 0)
    for side, f in ((-1, fore), (1, grip)):
        x, y = barrel(heading, f, -1 if heading == 'e' else 0)
        hand = hold(p, (x + (side_of if heading == 'n' else -side_of) * side, y), gz)
        sh = (neck[0] - 0.6 + twist * side, side * 6.2, neck[2] - 2.4)
        elbow = bend(sh, hand, 7, 7.6, (-0.4, side * 1.0, -0.7))
        half = tuple((sh[i] * 0.42 + elbow[i] * 0.58) for i in range(3))
        cut = straight(1.9, 1.6)
        def arm(sh=sh, half=half, elbow=elbow, hand=hand, cut=cut):
            g.slabs([(p.px(half), p.px(elbow), cut, 'skin'), (p.px(elbow), p.px(hand), cut, 'skin')])
            g.slabs([(p.px(sh), p.px(half), [(0, 2.4, 2.4), (0.4, 2.9, 2.9), (1, 2.6, 2.6)], 'sleeve')])
            x, y = p.px(hand); g.rect(x - 2, y - 2, x + 1, y + 1, 'ink'); g.rect(x - 1, y - 1, x + 1, y + 1, 'skin', 3)
        p.add(p.depth(elbow) * 0.6 + p.depth(hand) * 0.4 + 0.5, arm)
    def gun():
        at = lambda f, up=0: barrel(heading, f, up)
        fat = 1.2 if heading == 's' else 1
        g.slabs([(at(-3), at(3.5), straight(2.2, 2.6), 'gold')])
        if heading in ('e', 'se', 'ne'): g.slabs([(at(8, -1), at(9.5, -5), straight(1.6, 1.5), 'dark')])
        g.slabs([(at(2), at(14), straight(3 * fat), 'steel'), (at(14), at(25), straight(2 * fat, 2.2 * fat), 'steel')])
        if heading == 's':
            # Nearly end on: the slots close up and the bore shows.
            x, y = at(25); x, y = round(x), round(y)
            g.rect(x - 4, y - 3, x + 3, y + 1, 'ink'); g.rect(x - 3, y - 2, x + 2, y, 'steel', 4); g.rect(x + 2, y - 2, x + 2, y, 'steel', 2)
            g.rect(x - 1, y - 1, x, y, 'ink'); x, y = at(6); g.rect(x - 1, y - 1, x, y + 2, 'dark', 1)
            return
        g.slabs([(at(23.6), at(26.5), straight(2.8, 2.8), 'dark')])
        for f in (16, 18.5, 21): x, y = at(f); g.put(x, y, INK)
        x, y = at(6, 2.6); x1, y1 = at(12, 2.6); g.line(x, y, x1, y1, 'dark', 1)
    p.add({'e': 0.6, 'se': 12, 's': 14, 'ne': -8, 'n': -9}[heading], gun)
    head = PLAYER_HEADS[('e', 'se', 's', 'ne', 'n').index(heading)]
    def cap():
        x, y = p.px((neck[0] + 1.3, 0, neck[2] + 5.4)); g.stamp(head, round(x) - 5, round(y) - 6, inks())
    p.add(p.depth((neck[0], 0, 0)) + (1.5 if heading in ('s', 'se', 'e') else 0.6), cap)
    p.finish()
    return g, (40, 52)
MUZZLE = {}
for h in HEADINGS:
    q = barrel(h, 26.5); MUZZLE[h] = (round(q[0] - 40), round(q[1] - 52))
    for f in range(-1, STRIDE): add(f'PLAYER_{h}_{f + 1}', *player(h, f))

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
# Two rows of crest stand over the skull, and the crown has letters of its own
# (C lit, c mid, k dark), so one drawing is a bald head, a cropped one or a
# mohawk by its palette alone (`GRUNT_LOOKS` in the module this writes).
THUG_SIDE = [
    '.xxxxxx..',
    '.xXXYYxx.',
    '..zzzzYx.',
    '.oCCCco..',
    'oCCCcSSo.',
    'okcCbbbo.',
    'odksbbbo.',
    'ossdSSSo.',
    '.oddwwo..',
    '..odsso..',
    '...ooo...']
THUG_FRONT34 = [
    '...xxx...',
    '..xXYx...',
    '..ozzo...',
    '.oCCCco..',
    'oCCCccco.',
    'okbbsbbo.',
    'osbbSbbo.',
    'odsSSsso.',
    '.odwwwo..',
    '..odddo..',
    '...ooo...']
THUG_FRONT = [
    '...xx....',
    '..xXYx...',
    '..ozzo...',
    '.oCCCco..',
    'oCCCccko.',
    'obbbbbbo.',
    'osbbSbbo.',
    'odsSSsdo.',
    '.owwwwo..',
    '..oddo...',
    '...oo....']
THUG_BACK34 = [
    '...xxx...',
    '..xXYYx..',
    '..ozzzo..',
    '.oCCXYco.',
    'oCCCXYcko',
    'oCCcXYSso',
    'oCcckYsbo',
    'okckksSdo',
    '.oksSsdo.',
    '..oSsdo..',
    '..oSsdo..']
THUG_BACK = [
    '...xxx...',
    '..xXYYx..',
    '..ozzzo..',
    '.oCCXYco.',
    'oCCCXYcko',
    'oCCcXYcko',
    'sCccXYkkd',
    'okcckYkko',
    '.okSssko.',
    '..oSsdo..',
    '..oSsdo..']
THUGS = [THUG_SIDE, THUG_FRONT34, THUG_FRONT, THUG_BACK34, THUG_BACK]
def grunt(heading, frame):
    """Shoulders first, head down, one hand clawing ahead and the club coming over."""
    g = G(80, 72); p = Pose(g, heading, (40, 50))
    dip = 0.9 if frame % 2 else 0
    hip, neck = (-2.2, 0, 13.6 - dip), (4.4, 0, 23 - dip)
    stride(p, frame, hip, 7.4, 7.2, 6.6, 4.6, 2.3, 'dark', 'steel', 0.86)
    swing = math.cos((frame / STRIDE) * 2 * math.pi + 0.4)
    away = heading in ('n', 'ne')
    def jacket(a, b, w):
        x, y = b; n = w(0.7); g.rect(x - n, y, x + n - 1, y, 'ink')
        if heading in ('n', 'ne'): x, y = a; g.rect(x - 2, y + 4, x + 1, y + 7, 'dark', 1); g.rect(x - 2, y + 4, x + 1, y + 4, 'gold', 3)
    trunk(p, hip, neck, 6.6, 5.2, 0.66, 'green', jacket)
    # the free arm reaches
    sh = (neck[0] - 1, -5.8, neck[2] - 1.8); hand = (10.5 + swing * 1.6, -9.4 if heading == 'n' else -7 if heading in ('ne', 's') else -4.6, 15.5 + swing)
    el = bend(sh, hand, 6, 6.4, (-0.3, -0.8, -0.8)); half = tuple(sh[i] * 0.4 + el[i] * 0.6 for i in range(3))
    def reach():
        g.slabs([(p.px(half), p.px(el), straight(1.7, 1.6), 'skin'), (p.px(el), p.px(hand), straight(1.6, 1.4), 'skin')])
        g.slabs([(p.px(sh), p.px(half), straight(2.7, 2.4), 'green')])
        x, y = p.px(hand); g.rect(x - 1, y - 1, x + 1, y + 1, 'skin', 3); g.put(x + 1, y + 1, ('skin', 1))
    p.add(p.depth(el), reach)
    # the club arm: up over the shoulder and forward with every other step
    lift = 0.5 - swing * 0.5
    sh2 = (neck[0] - 1.4, 5.8, neck[2] - 1.8); hand2 = (4.6 + lift * 2.6, {'n': 12.4, 'ne': 11.5, 's': 10.5}.get(heading, 8.2), (23 if away else 25) - lift * 6)
    el2 = bend(sh2, hand2, *((6.4, 6.4, (-0.5, 1, -0.9)) if away else (5.6, 5.6, (-0.6, 0.9, -0.5)))); half2 = tuple(sh2[i] * 0.4 + el2[i] * 0.6 for i in range(3))
    ang = 1.95 - lift * 1.3
    tip = (hand2[0] + math.cos(ang) * 14, hand2[1] + ({'n': 5, 'ne': 4, 's': 2 + lift * 8}.get(heading, -0.6)), hand2[2] + math.sin(ang) * 14)
    butt = (hand2[0] - math.cos(ang) * 2.4, hand2[1], hand2[2] - math.sin(ang) * 2.4)
    def club():
        g.slabs([(p.px(butt), p.px(tip), [(0, 1, 1), (0.4, 1.3, 1.3), (0.75, 2.1, 2.1), (1, 2, 2)], 'gold')])
        g.slabs([(p.px(half2), p.px(el2), straight(1.7, 1.6), 'skin'), (p.px(el2), p.px(hand2), straight(1.6, 1.4), 'skin')])
        g.slabs([(p.px(sh2), p.px(half2), straight(2.7, 2.4), 'green')])
        x, y = p.px(hand2); g.rect(x - 1, y - 1, x + 1, y + 1, 'skin', 3); g.put(x + 1, y + 1, ('skin', 1))
    p.add(p.depth(hand2) + (2 if heading in ('e', 'se', 's') else 0), club)
    head = THUGS[('e', 'se', 's', 'ne', 'n').index(heading)]
    def face():
        x, y = p.px((neck[0] + (1.2 if away else 2.6), 0, neck[2] + (4.4 if away else 2.8))); g.stamp(head, round(x) - 4, round(y) - 7, inks())
    p.add(p.depth((neck[0], 0, 0)) + (1.8 if heading in ('s', 'se', 'e') else 0.4), face)
    p.finish()
    return g, (40, 50)
for h in HEADINGS:
    for f in range(STRIDE): add(f'GRUNT_{h}_{f}', *grunt(h, f), order=['green', 'skin', 'crown', 'crest', 'dark', 'gold'])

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
    """A cut-steel ball standing on four lugs, a ring of red lamps round its waist."""
    g = G(26, 26); C = 13
    for sx, sy in ((-1, 1), (1, 1), (-1, -1), (1, -1)):
        x, y = C + sx * 9 - 2, C + sy * 9 - 2
        g.poly([(C - 2 * sy, C + 2 * sx), (C + 2 * sy, C - 2 * sx), (C + sx * 9 + 2 * sy, C + sy * 9 - 2 * sx), (C + sx * 9 - 2 * sy, C + sy * 9 + 2 * sx)], 'orb', 1, True)
        g.rect(x - 1, y - 1, x + 4, y + 4, 'ink'); g.rect(x, y, x + 3, y + 3, 'orb', 2); g.rect(x, y, x + 2, y, 'orb', 4); g.rect(x, y, x, y + 2, 'orb', 3); g.rect(x, y + 3, x + 3, y + 3, 'orb', 0)
    at = lambda i, r: (C + math.cos(math.pi / 8 + i * math.pi / 4) * r, C + math.sin(math.pi / 8 + i * math.pi / 4) * r)
    ring = [at(i, 8.2) for i in range(8)]; core = [at(i, 4) for i in range(8)]
    g.edge(g.inside(ring))
    for i in range(8): g.poly([ring[i], ring[(i + 1) % 8], core[(i + 1) % 8], core[i]], 'orb', tone_of(math.cos(math.pi / 4 * (i + 1) + 2.35) * 0.95))
    g.poly(core, 'orb', 3); g.poly([core[3], core[4], core[5], (C, C)], 'orb', 4)
    for i in range(8): x, y = at(i + 0.5, 6.3); g.rect(round(x) - 1, round(y) - 1, round(x), round(y), 'red', 2); g.put(round(x) - 1, round(y) - 1, ('red', 3))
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
    """Seated to the waist in his tank, seen from above and in front, his trunk turned a little to one side."""
    g = G(108, 138); C = 54
    M = lambda pts: [(108 - x, y) for x, y in pts]
    # the treads: a top that runs back and a front that drops to the floor
    for flip in (False, True):
        F = M if flip else (lambda p: p)
        d = 1 if flip else 0
        g.poly(F([(9, 78), (28, 78), (26, 117), (1, 117)]), 'dark', 3 - d, True); g.poly(F([(1, 117), (26, 117), (26, 136), (4, 136), (1, 131)]), 'dark', 1, True)
        for i, y in enumerate(range(81, 117, 6)):                                # cleats on the top
            x = 9 - (y - 78) * 0.2
            g.poly(F([(x + 1, y), (27, y), (27, y + 3), (x + 0.5, y + 3)]), 'dark', 4 - d); g.poly(F([(x + 1, y + 3), (27, y + 3), (27, y + 4), (x + 1, y + 4)]), 'dark', 0)
        for y in range(119, 136, 6):
            g.poly(F([(3, y), (24, y), (24, y + 3), (3, y + 3)]), 'dark', 3 - d); g.poly(F([(3, y), (24, y), (24, y + 1), (3, y + 1)]), 'steel', 1)
    # the deck, a lid of steel with the hatch he sits in, and exhausts at the back of it
    for x in (31, 73): g.plate(x, 72, x + 5, 86, 'dark', 1); g.rect(x + 1, 73, x + 4, 74, 'ink')
    g.poly([(27, 82), (81, 82), (86, 108), (22, 108)], 'steel', 3, True); g.poly([(27, 82), (34, 82), (30, 108), (22, 108)], 'steel', 4)
    g.poly([(76, 82), (81, 82), (86, 108), (79, 108)], 'steel', 2)
    for x, y in ((29, 85), (77, 85), (26, 104), (80, 104)): g.rect(x, y, x + 1, y + 1, 'dark', 1)
    g.poly([(56, 84), (81, 84), (85, 102), (62, 106), (50, 104)], 'steel', 1)    # the shade he throws on it
    g.poly([(29, 90), (36, 84), (72, 84), (79, 90), (77, 98), (68, 104), (40, 104), (31, 98)], 'dark', 2, True); g.poly([(32, 90), (38, 86), (70, 86), (76, 90), (74, 97), (66, 101), (42, 101), (34, 97)], 'ink', 2)
    # the bow falling away under it: lamps, the hazard plate, a ram with teeth
    g.poly([(22, 108), (86, 108), (90, 122), (18, 122)], 'steel', 2, True); g.poly([(22, 108), (86, 108), (87, 110), (21, 110)], 'steel', 4); g.poly([(76, 110), (87, 110), (90, 122), (80, 122)], 'steel', 1)
    g.plate(42, 111, 65, 120, 'dark', 1)
    for i, x in enumerate(range(43, 65, 6)): g.poly([(x + 3, 112), (x + 6, 112), (x + 3, 120), (x, 120)], 'yellow', 3 if i < 2 else 2)
    for x in (28, 73): g.rect(x - 1, 111, x + 7, 119, 'ink'); g.rect(x, 112, x + 6, 118, 'yellow', 3); g.rect(x, 112, x + 3, 114, 'white', 2); g.rect(x, 118, x + 6, 118, 'yellow', 1)
    g.poly([(18, 122), (90, 122), (88, 130), (20, 130)], 'red', 2, True); g.poly([(18, 122), (90, 122), (90, 124), (18, 124)], 'red', 3); g.poly([(20, 128), (88, 128), (88, 130), (20, 130)], 'red', 1)
    for x in range(22, 86, 9): g.poly([(x, 129), (x + 7, 129), (x + 3.5, 137)], 'steel', 4 if x < 60 else 3, True)
    # a quarter turn of the trunk: its middle is carried round, its edges stay
    g.warp = lambda x, y: (x + 5 * max(0, math.cos((x - C) / 40 * math.pi / 2)) if abs(x - C) < 40 else x, y)
    # torso: lats, then the wall of the belly
    g.poly([(24, 38), (84, 38), (86, 56), (76, 94), (32, 94), (22, 56)], 'green', 2, True)
    g.poly([(24, 38), (36, 38), (34, 60), (38, 94), (32, 94), (22, 56)], 'green', 3)
    g.poly([(72, 60), (84, 38), (86, 56), (76, 94), (66, 94)], 'green', 1); g.poly([(80, 60), (86, 56), (76, 94), (73, 94)], 'green', 0)
    for i, y in enumerate((68, 76, 84)):                                         # the belly in blocks
        w = 13 - i
        g.poly([(C - w, y), (C - 1, y + 1), (C - 1, y + 7), (C - w + 1, y + 6)], 'green', 3, True); g.line(C - w + 1, y, C - 3, y, 'green', 4); g.line(C - w + 1, y + 1, C - 3, y + 1, 'green', 4)
        g.poly([(C + 1, y + 1), (C + w, y), (C + w - 1, y + 6), (C + 1, y + 7)], 'green', 2, True); g.line(C + 3, y + 6, C + w - 3, y + 6, 'green', 0)
    for i, y in enumerate((66, 72, 78)):                                         # ribs down the flanks
        g.line(30 + i, y, 37 + i, y + 4, 'green', 1); g.line(78 - i, y, 71 - i, y + 4, 'green', 0)
    # pectorals, each a slab with a lit top and a hard shadow under it
    for flip in (False, True):
        F = M if flip else (lambda p: p)
        t = 1 if flip else 0
        g.poly(F([(27, 46), (52, 46), (53, 62), (44, 68), (32, 66), (26, 57)]), 'green', 3 - t, True)
        g.poly(F([(29, 47), (50, 47), (46, 52), (31, 53)]), 'green', 4 - t); g.poly(F([(27, 58), (33, 63), (44, 64), (53, 58), (53, 62), (44, 68), (32, 66)]), 'green', 1 - t)
    # the near half of the hatch, over his waist
    g.poly([(31, 88), (54, 91), (77, 88), (76, 97), (32, 97)], 'green', 0)
    g.warp = None
    g.poly([(27, 89), (32, 90), (35, 96), (43, 99), (65, 99), (73, 96), (76, 90), (81, 89), (80, 99), (69, 106), (39, 106), (28, 99)], 'steel', 3, True)
    g.poly([(27, 89), (32, 90), (35, 96), (43, 99), (65, 99), (64, 101), (42, 101), (33, 98)], 'steel', 4); g.poly([(76, 90), (81, 89), (80, 99), (69, 106), (60, 106), (72, 99)], 'steel', 1)
    for x, y in ((31, 98), (40, 102), (52, 102), (65, 102), (75, 98)): g.rect(x, y, x + 1, y + 1, 'dark', 1)
    # arms: deltoid, biceps, forearm in a riveted cuff, fist on a lever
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
        lx = 9 if not flip else 94                                                # the lever, in its rubber boot
        g.poly([F(3, 119), F(6, 111), F(16, 111), F(19, 119)], 'steel', 3 - flip, True)
        for i, y in enumerate((110, 113)): g.plate(lx - 1 - i, y, lx + 5 + i, y + 2, 'dark')
        g.rect(lx, 100, lx + 4, 110, 'ink'); g.rect(lx + 1, 100, lx + 3, 109, 'steel', 3); g.rect(lx + 1, 100, lx + 1, 109, 'steel', 4)
        # the fist: four knuckles, a thumb across them
        g.poly([F(2, 88), F(20, 88), F(21, 97), F(18, 103), F(5, 103), F(1, 97)], 'skin', 2, True)
        for i in range(4):
            x = 3 + i * 4 if not flip else 101 - i * 4
            g.rect(x, 94, x + 2, 102, 'skin', 3 if not flip else 2); g.rect(x, 94, x + 2, 95, 'skin', 4 if not flip else 3); g.rect(x + 3 if not flip else x - 1, 95, x + 3 if not flip else x - 1, 102, 'skin', 0)
        x = 9 if not flip else 88
        g.rect(x, 89, x + 10, 92, 'skin', 3 if not flip else 1); g.rect(x, 93, x + 10, 93, 'skin', 0)
    # trapezius, collar, emblem on its chains
    g.warp = lambda x, y: (x + 4 * max(0, math.cos((x - C) / 40 * math.pi / 2)) if abs(x - C) < 40 else x, y)
    g.both([(34, 38), (44, 26), (54, 26), (54, 44), (32, 44)], 'skin', 2, True)
    g.line(47, 32, 52, 43, 'skin', 0); g.line(60, 32, 55, 43, 'skin', 0)
    g.poly([(18, 38), (32, 37), (46, 42), (62, 42), (76, 37), (90, 38), (87, 46), (66, 50), (42, 50), (21, 46)], 'steel', 2, True)
    g.poly([(18, 38), (32, 37), (46, 42), (62, 42), (76, 37), (90, 38), (89, 40), (76, 40), (62, 44), (46, 44), (32, 40), (19, 40)], 'steel', 4)
    g.poly([(66, 47), (88, 43), (87, 46), (66, 50), (42, 50), (42, 48)], 'steel', 1)
    for x in (24, 32, 74, 82): g.rect(x, 42, x + 2, 44, 'ink'); g.put(x, 42, ('steel', 4))
    g.poly([(44, 47), (64, 47), (64, 56), (54, 66), (44, 56)], 'dark', 2, True)
    g.poly([(46, 49), (62, 49), (54, 63)], 'red', 2); g.poly([(46, 49), (62, 49), (54, 53)], 'red', 4); g.poly([(54, 53), (62, 49), (54, 63)], 'red', 1)
    g.warp = None
    ink = inks(); ink['r'] = ('red', 2); ink['b'] = ('red', 3)
    ink['r'] = ('red', 2)
    head = [r.replace('rrw', 'bbw').replace('wrr', 'wbb') for r in MUTOID_HEAD]
    g.stamp(head, 42, 0, ink)
    for x in range(67, 71):                                                         # stitches over the ear
        if x % 2: g.rect(x - 4, 5, x - 4, 9, 'red', 1)
    g.line(62, 7, 67, 7, 'red', 0)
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
        for x, y, n in ((33, 64, 6), (38, 67, 9), (68, 86, 7), (74, 80, 10), (15, 66, 6), (50, 20, 7), (65, 18, 5)): g.rect(x, y, x + 1, y + n, 'red', 1); g.put(x, y + n, ('red', 3))
        g.line(46, 4, 50, 12, 'red', 1, 2); g.line(50, 12, 48, 17, 'red', 1, 2)
        for x in (55, 61): g.rect(x, 23, x + 2, 24, 'ink')                          # teeth gone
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
    g.rect(49, 16, 50, 84, 'olive', 1)                                             # one face, not two halves with a line between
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
        for x0, y0, x1, y1 in ((22, 25, 14, 14), (24, 22, 21, 10), (77, 25, 86, 13), (75, 22, 80, 9)): g.line(x0, y0, x1, y1, 'ink', 2, 2); g.rect(x1, y1, x1 + 1, y1 + 1, 'yellow', 3)      # torn cable
        for x, y in ((40, 48), (61, 48)): g.rect(x, y, x + 1, y + 12, 'red', 2)
    return g
for m in ('calm', 'rage', 'hurt'): add(f'SCARFACE_{m.upper()}', scarface(m))

# ------------------------------------------------------------ Cobra Death: a plated hooded snake, seen from above
# Head and body both face right, to be turned along the way they are going, so
# they are lit alike on either flank: bright along the spine, dark at the edge.
def cobra_seg(kind, wide=1.0, tip=False):
    """One scale of the back. The next one forward lies over its front, so what shows is the rear fifteen pixels."""
    g = G(46, 48); C = 24
    y = lambda d: C + d * wide
    def two(pts, mat, tone, ink=False):
        for k in (-1, 1): g.poly([(x, y(d * k)) for x, d in pts], mat, tone, ink)
    if wide > 0.6: two([(13, 15), (3, 23.5), (22, 18)], 'purple', 3, True)                     # a spine off each flank
    back = [(0 if tip else 5, 0), (10, 11), (15, 19), (40, 19), (40, -19), (15, -19), (10, -11)]
    g.poly([(x, y(d)) for x, d in back], 'cgreen', 2, True)
    two([(10, 11), (15, 19), (40, 19), (40, 13), (17, 13)], 'cgreen', 1)
    two([(13, 15.6), (15, 19), (40, 19), (40, 16.5), (18, 16.5)], 'cgreen', 0)
    g.poly([(5, C), (8, y(-6)), (40, y(-6)), (40, y(6)), (8, y(6))], 'cgreen', 3)              # the spine
    two([(5, 0), (10, 11), (15, 19), (17, 19), (12.4, 11), (7.6, 0)], 'cgreen', 4 if kind == 'a' else 3)      # its lip
    if kind == 'a': g.poly([(9, C), (15, y(-7)), (21, C), (15, y(7))], 'yellow', 2, True); g.poly([(9, C), (15, y(-7)), (21, C)], 'yellow', 3)
    elif wide > 0.4:
        g.poly([(10, C), (15, y(-3.6)), (40, y(-3.6)), (40, y(3.6)), (15, y(3.6))], 'purple', 2, True); g.poly([(10, C), (15, y(-3.6)), (40, y(-3.6)), (40, C)], 'purple', 3)
    return g
def cobra_head():
    """The hood spread like a kite behind a narrow wedge of a skull."""
    g = G(84, 74); C = 37
    def two(pts, mat, tone, ink=False):
        for k in (-1, 1): g.poly([(x, C + d * k) for x, d in pts], mat, tone, ink)
    hood = [(3, 13), (5, 25), (14, 33.5), (25, 35), (36, 28), (46, 14), (48, 8)]
    g.poly([(x, C - d) for x, d in hood] + [(x, C + d) for x, d in reversed(hood)], 'cgreen', 2, True)
    two([(3, 13), (5, 25), (14, 33.5), (25, 35), (22, 29), (13, 26), (9, 12)], 'cgreen', 1)                   # its rim, falling away
    two([(25, 35), (36, 28), (46, 14), (42, 13), (33, 24), (22, 29)], 'cgreen', 3)
    two([(29, 34), (36, 28), (46, 14), (44, 14), (34, 26)], 'cgreen', 4)
    for x0, d0, x1, d1 in ((14, 31, 27, 12), (22, 32, 32, 13), (31, 28, 37, 13), (8, 24, 22, 11)):            # ribs under the skin
        two([(x0, d0), (x0 + 2, d0), (x1 + 1, d1), (x1, d1)], 'cgreen', 0)
    # the marking: a glaring pair of eyes joined by a chevron
    two([(11, 0), (16, 10), (15, 17), (20, 8), (18, 0)], 'yellow', 2, True)
    two([(12, 20), (20, 13), (30, 17), (22, 26)], 'yellow', 3, True); two([(16, 20), (21, 16), (26, 18), (21, 22)], 'red', 2, True); two([(19, 19), (21, 17), (23, 18.5), (21, 20.5)], 'ink', 2)
    # plates of the neck running up into the skull
    for x, w in ((4, 7), (22, 7), (32, 7.5)):
        g.poly([(x, C), (x + 3, C - w), (x + 14, C - w), (x + 14, C + w), (x + 3, C + w)], 'cgreen', 3, True); g.poly([(x, C), (x + 3, C - w), (x + 5, C - w), (x + 2, C), (x + 5, C + w), (x + 3, C + w)], 'cgreen', 4)
    # fangs out past the lip, then the skull over them
    two([(68, 5), (72, 10), (82, 8), (72, 6)], 'white', 2, True)
    skull = [(38, 7), (45, 14), (54, 14.5), (66, 9), (76, 5), (78, 2)]
    g.poly([(x, C - d) for x, d in skull] + [(x, C + d) for x, d in reversed(skull)], 'cgreen', 2, True)
    two([(38, 7), (45, 14), (54, 14.5), (66, 9), (76, 5), (66, 6), (54, 10), (45, 9)], 'cgreen', 1)
    g.poly([(40, C), (46, C - 6), (62, C - 4), (76, C - 1), (76, C + 1), (62, C + 4), (46, C + 6)], 'cgreen', 3); g.poly([(44, C), (50, C - 3), (74, C), (50, C + 3)], 'cgreen', 4)
    two([(38, 6), (32, 13), (47, 13), (44, 9)], 'purple', 3, True)                                             # a horn over each brow
    # slit eyes set along the wedge
    two([(50, 7), (52, 12), (63, 9), (64, 6.4)], 'ink', 2); two([(52, 8), (53, 11), (62, 8.6), (62, 7)], 'yellow', 3); two([(56, 7.6), (57, 10.6), (59, 10), (58, 7.4)], 'red', 1)
    two([(71, 2), (71, 3.4), (74, 3), (74, 2)], 'ink', 2)
    return g
COBRA_TAIL = (0.95, 0.85, 0.72, 0.58, 0.43, 0.28)
COBRA_KINDS = ['A', 'B'] + [f'T{i}' for i in range(len(COBRA_TAIL))]
add('COBRA_A', cobra_seg('a')); add('COBRA_B', cobra_seg('b'))
for i, w in enumerate(COBRA_TAIL): add(f'COBRA_T{i}', cobra_seg('ab'[i % 2], w, i == len(COBRA_TAIL) - 1))
add('COBRA_HEAD', cobra_head())

# ------------------------------------------------------------ prizes and gear
# Paper money, paler than any clubber's green, or on a busy floor the prize reads as one more of them.
MATS['note'] = ['#2c5a48', '#64a486', '#aadcb8', '#d8f4d4', '#ffffff']
MATS['blue'] = ['#101c5c', '#1c3498', '#2c54d4', '#5c88f4', '#b4ccff']
MATS['pink'] = ['#5c0c3c', '#981c60', '#d83c88', '#f880b4', '#ffd0e4']
MATS['amber'] = ['#6a2c04', '#a84c08', '#e87c18', '#ffa848', '#ffdca0']

def cash():
    """Two banded wads, one on the other."""
    g = G(26, 20)
    for x, y in ((5, 9), (1, 3)):
        g.poly([(x, y + 3), (x + 4, y), (x + 20, y), (x + 17, y + 4), (x + 17, y + 9), (x, y + 9)], 'note', 2, True)
        g.poly([(x + 1, y + 3), (x + 4, y), (x + 20, y), (x + 17, y + 3)], 'note', 4); g.rect(x, y + 3, x + 16, y + 8, 'note', 2)
        g.poly([(x + 17, y + 3), (x + 20, y), (x + 20, y + 5), (x + 17, y + 9)], 'note', 1)
        for k in (5, 7): g.rect(x, y + k, x + 16, y + k, 'note', 1)
        g.poly([(x + 8, y), (x + 13, y), (x + 10, y + 3), (x + 5, y + 3)], 'gold', 4); g.rect(x + 5, y + 3, x + 9, y + 8, 'gold', 3); g.rect(x + 9, y + 3, x + 9, y + 8, 'gold', 1)
    return g
def toaster():
    g = G(26, 24)
    for x in (6, 14): g.poly([(x, 9), (x, 3), (x + 1, 1), (x + 6, 1), (x + 7, 3), (x + 7, 9)], 'amber', 3, True); g.rect(x + 2, 3, x + 5, 8, 'gold', 4); g.rect(x + 3, 4, x + 4, 5, 'gold', 3)
    g.poly([(1, 11), (4, 7), (22, 7), (25, 11), (25, 21), (1, 21)], 'steel', 3, True)
    g.poly([(2, 11), (4, 8), (22, 8), (24, 11)], 'steel', 4); g.rect(5, 9, 20, 9, 'ink')
    g.rect(1, 18, 24, 20, 'steel', 1); g.rect(3, 13, 3, 17, 'white', 2); g.rect(5, 13, 5, 16, 'white', 2); g.rect(17, 12, 20, 17, 'steel', 1); g.rect(18, 13, 19, 14, 'red', 3)
    g.rect(3, 22, 6, 22, 'ink'); g.rect(19, 22, 22, 22, 'ink')
    return g
def vcr():
    g = G(32, 20)
    g.poly([(1, 6), (5, 1), (27, 1), (31, 6), (31, 17), (1, 17)], 'dark', 2, True)
    g.poly([(2, 6), (5, 1), (27, 1), (30, 6)], 'dark', 4); g.poly([(8, 5), (10, 2), (19, 2), (18, 5)], 'dark', 3)
    g.rect(3, 8, 16, 12, 'ink'); g.rect(4, 9, 15, 11, 'steel', 1); g.rect(4, 9, 15, 9, 'steel', 3)
    g.rect(19, 8, 28, 12, 'ink'); g.stamp(['C.CC.CC', 'C..C.C.', 'C.CC.CC'], 20, 9, {'C': ('red', 3)})
    for x in range(4, 16, 3): g.rect(x, 14, x + 1, 15, 'steel', 3)
    g.rect(20, 14, 21, 15, 'red', 3); g.rect(24, 14, 25, 15, 'cgreen', 3); g.rect(3, 18, 6, 18, 'ink'); g.rect(25, 18, 28, 18, 'ink')
    return g
def car():
    """The star prize: a red convertible, three-quarters on."""
    g = G(48, 26)
    for x in (9, 34): g.poly([(x, 15), (x + 8, 15), (x + 10, 19), (x + 8, 24), (x, 24), (x - 2, 19)], 'dark', 1, True)
    g.poly([(1, 13), (6, 9), (18, 8), (30, 8), (43, 10), (47, 14), (47, 20), (1, 20)], 'red', 2, True)
    g.poly([(2, 13), (6, 9), (18, 8), (30, 8), (43, 10), (46, 13)], 'red', 3); g.poly([(32, 9), (43, 10), (45, 12), (33, 11)], 'red', 4); g.rect(1, 18, 46, 19, 'red', 1)
    g.poly([(13, 9), (15, 6), (19, 6), (20, 10), (28, 10), (29, 9), (30, 11), (13, 11)], 'dark', 2, True); g.rect(15, 7, 17, 8, 'gold', 3); g.rect(22, 9, 25, 10, 'gold', 2)
    g.poly([(28, 9), (24, 2), (27, 2), (33, 9)], 'cyan', 4, True); g.line(26, 3, 30, 8, 'cyan', 3)
    for x in (9, 34):
        g.poly([(x + 1, 16), (x + 7, 16), (x + 8, 19), (x + 7, 23), (x + 1, 23), (x, 19)], 'dark', 2); g.rect(x + 2, 18, x + 5, 21, 'steel', 4); g.rect(x + 3, 19, x + 4, 20, 'steel', 1)
    g.rect(20, 14, 31, 14, 'red', 1); g.rect(20, 12, 20, 18, 'red', 1); g.rect(27, 15, 29, 15, 'steel', 4)
    g.rect(44, 13, 46, 15, 'yellow', 4); g.rect(1, 14, 2, 15, 'yellow', 3); g.rect(45, 17, 47, 18, 'steel', 4); g.rect(0, 17, 3, 18, 'steel', 3)
    return g
def key():
    g = G(28, 16)
    g.poly([(2, 5), (5, 1), (10, 1), (13, 5), (13, 10), (10, 14), (5, 14), (2, 10)], 'yellow', 2, True)
    g.poly([(2, 5), (5, 1), (10, 1), (12, 4), (6, 4), (4, 9), (2, 10)], 'yellow', 4); g.poly([(13, 8), (13, 10), (10, 14), (5, 14), (4, 12), (10, 11)], 'yellow', 1)
    g.rect(5, 5, 9, 9, 'ink'); g.rect(6, 6, 8, 8, 'red', 2)
    for x, y in ((18, 9), (23, 9)): g.rect(x - 1, y, x + 2, y + 5, 'ink'); g.rect(x, y, x + 1, y + 4, 'yellow', 1)
    g.rect(13, 5, 26, 9, 'ink'); g.rect(13, 6, 25, 8, 'yellow', 3); g.rect(13, 6, 25, 6, 'yellow', 4); g.rect(13, 8, 25, 8, 'yellow', 1); g.rect(18, 8, 19, 12, 'yellow', 2); g.rect(23, 8, 24, 12, 'yellow', 2)
    return g
def plaque(mat, glyph):
    """Gear is a sign in a steel frame, which is how the arcade drew every pick-up that was not loot."""
    g = G(26, 26); g.plate(1, 1, 24, 24, 'steel', 2); g.rect(3, 3, 22, 22, 'ink'); g.rect(4, 4, 21, 21, mat, 2)
    g.poly([(4, 4), (22, 4), (4, 22)], mat, 3); g.rect(4, 21, 21, 21, mat, 1); g.rect(21, 4, 21, 21, mat, 1); g.rect(4, 4, 21, 4, mat, 4)
    for x, y in ((2, 2), (23, 2), (2, 23), (23, 23)): g.put(x, y, INK)
    glyph(g); return g
def shell(g, x, y, dx, dy):
    a, b = (x, y), (x + dx * 9, y + dy * 9)
    g.slabs([(a, (x + dx * 5, y + dy * 5), straight(1.9), 'gold'), ((x + dx * 5, y + dy * 5), b, [(0, 1.9, 1.9), (0.5, 1.5, 1.5), (1, 0.4, 0.4)], 'white')])
def spread(g): shell(g, 8, 18, -0.42, -0.9); shell(g, 18, 18, 0.42, -0.9); shell(g, 13, 20, 0, -1.35)
def grenade(g):
    g.poly([(8, 12), (11, 9), (16, 9), (18, 12), (18, 18), (15, 21), (11, 21), (8, 18)], 'olive', 1, True); g.poly([(8, 12), (11, 9), (14, 9), (12, 14), (8, 17)], 'olive', 2)
    for x in (11, 15): g.line(x, 10, x, 20, 'olive', 0)
    for y in (13, 17): g.line(9, y, 17, y, 'olive', 0)
    g.rect(11, 6, 15, 8, 'ink'); g.rect(12, 6, 14, 8, 'steel', 3); g.line(15, 5, 19, 8, 'ink', 2, 2); g.line(15, 5, 19, 8, 'steel', 4); g.rect(6, 5, 10, 8, 'ink'); g.rect(7, 6, 9, 7, 'yellow', 3)
def rocket(g):
    g.poly([(7, 21), (4, 16), (9, 14)], 'red', 2, True); g.poly([(12, 16), (11, 21), (6, 21)], 'red', 1, True)
    g.slabs([((8, 18), (17, 9), straight(2.7), 'white')]); g.poly([(14.5, 8), (21, 5), (18, 11.5)], 'red', 3, True); g.rect(12, 12, 13, 13, 'cyan', 2)
def shield(g):
    g.poly([(6, 6), (13, 5), (20, 6), (20, 13), (17, 18), (13, 21), (9, 18), (6, 13)], 'white', 2, True)
    g.poly([(8, 8), (13, 7), (13, 19), (10, 17), (8, 13)], 'cyan', 3); g.poly([(13, 7), (18, 8), (18, 13), (16, 17), (13, 19)], 'cyan', 1); g.rect(9, 9, 10, 12, 'white', 2)
def boots(g):
    g.poly([(9, 5), (15, 5), (15, 13), (21, 16), (21, 20), (8, 20), (8, 12)], 'red', 2, True); g.poly([(9, 5), (12, 5), (11, 18), (8, 18), (8, 12)], 'red', 3)
    g.rect(8, 19, 20, 20, 'white', 1); g.rect(9, 5, 14, 6, 'white', 2); g.rect(9, 7, 14, 7, 'red', 1)
    for y, n in ((9, 3), (12, 4), (15, 3)): g.rect(7 - n, y, 6, y, 'white', 2)
def bomb(g):
    g.poly([(7, 12), (10, 9), (15, 9), (18, 12), (18, 17), (15, 20), (10, 20), (7, 17)], 'dark', 2, True); g.poly([(7, 12), (10, 9), (14, 9), (11, 13), (8, 16)], 'dark', 4)
    g.rect(9, 11, 10, 13, 'white', 2); g.rect(14, 7, 17, 10, 'ink'); g.rect(15, 8, 16, 9, 'steel', 3); g.line(17, 7, 19, 6, 'gold', 3); g.rect(19, 4, 21, 6, 'yellow', 3); g.put(20, 5, ('white', 2))
def life(g):
    g.poly([(13, 21), (5, 13), (5, 8), (8, 5), (11, 5), (13, 8), (15, 5), (18, 5), (21, 8), (21, 13)], 'red', 2, True)
    g.poly([(13, 21), (21, 13), (21, 10), (14, 17)], 'red', 1); g.poly([(5, 8), (8, 5), (11, 5), (12, 8), (8, 13), (5, 12)], 'red', 3); g.rect(7, 7, 9, 9, 'white', 2)
for n, d in (('cash', cash), ('toaster', toaster), ('vcr', vcr), ('car', car), ('key', key)): add(f'ITEM_{n}', d())
for n, mat, d in (('spread', 'cgreen', spread), ('grenade', 'amber', grenade), ('rocket', 'blue', rocket), ('shield', 'purple', shield), ('boots', 'cyan', boots), ('bomb', 'red', bomb), ('life', 'white', life)):
    if n == 'life': MATS['mint'] = ['#0c5c44', '#1c9468', '#44cc94', '#94f0c4', '#dcfff0']; mat = 'mint'
    add(f'ITEM_{n}', plaque(mat, d))

def skull():
    g = G(26, 26)
    g.both([(13, 1), (5, 3), (2, 8), (2, 14), (6, 18), (8, 18), (8, 24), (13, 25)], 'white', 2, True)
    g.rect(12, 2, 14, 24, 'white', 2)
    g.poly([(15, 1), (21, 3), (24, 8), (24, 14), (20, 18), (18, 18), (18, 24), (15, 25), (18, 14), (20, 7)], 'white', 0)
    g.both([(4, 9), (10, 10), (10, 14), (6, 15), (4, 13)], 'ink', 2); g.rect(6, 11, 7, 12, 'red', 3); g.rect(18, 11, 19, 12, 'red', 3)
    g.poly([(13, 14), (15, 18), (11, 18)], 'ink', 2)
    for x in (10, 13, 16): g.rect(x, 20, x, 24, 'ink')
    return g
add('SKULL', skull())

# ------------------------------------------------------------ the small signs: what a room holds, on the map and over its door
ICON_PALETTE = {"k": "#0b0b12", "g": "#2fa84a", "G": "#1b6b2e", "w": "#ffffff", "m": "#9a9aa4", "M": "#5a5a66", "d": "#1a1a22", "y": "#f0c040", "Y": "#b8860b", "r": "#d9342b", "R": "#9c1f18", "b": "#2a4fc9", "B": "#1a3390", "c": "#22d3ee", "o": "#e8742a", "s": "#f1b98a", "p": "#f472b6", "e": "#38bdf8"}
ICONS = {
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
SKULL_ICON = ["..kkkkk..", ".kwwwwwk.", "kwwwwwwwk", "kwkwwwkwk", "kwkkwkkwk", ".kwwwwwk.", ".kkwkwkk.", "..kwkwk..", "...kkk..."]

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
    return dict(rows=rows, palette=palette, at=entry['at'], order=order)
def render(enc, zoom):
    rows, pal, scale = enc['rows'], enc['palette'], 1
    w, h = len(rows[0]), len(rows)
    im = Image.new('RGBA', (w * scale * zoom, h * scale * zoom), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    for y, r in enumerate(rows):
        for x, c in enumerate(r):
            if c == '.': continue
            d.rectangle((x * scale * zoom, y * scale * zoom, (x + 1) * scale * zoom - 1, (y + 1) * scale * zoom - 1), fill=pal[c])
    return im
HEADER = """/**
 * PRIME TIME's figures: everything that stands on the floor, as an authored
 * bitmap. One bitmap pixel is one pixel of the framebuffer (`game.ts`), for
 * every sprite here, so nothing on screen is drawn in fatter pixels than the
 * thing beside it.
 *
 * THIS FILE IS GENERATED by `scripts/primetime-sprite-rig.py`; edit the rig
 * and re-run it rather than the rows. The rig cuts each figure from flat
 * planes, five tones to a material, lit from the top left in hard bands with
 * a dark line round every part and no dither. The contestant and the
 * clubbers are posed skeletons turned to five headings, with a four-frame
 * walk in each; `facing()` finds the frame for a direction and mirrors it
 * for the three headings to the left.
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
  /** The pixel that lands on the point the sprite is drawn at; its middle when left out. */
  at?: readonly [number, number];
}

export interface Sprite {
  canvas: HTMLCanvasElement;
  w: number;
  h: number;
  ax: number;
  ay: number;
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
  const h = def.rows.length;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  def.rows.forEach((row, y) => {
    for (let x = 0; x < w; x++) {
      if (row[x] === '.') continue;
      ctx.fillStyle = def.palette[row[x]];
      ctx.fillRect(x, y, 1, 1);
    }
  });
  const built = { canvas, w, h, ax: def.at?.[0] ?? w >> 1, ay: def.at?.[1] ?? h >> 1 };
  cache.set(name, built);
  return built;
}

/** Headings a turned sprite is kept in. */
const TURNS = 32;

/**
 * A sprite turned by an angle, to the nearest of 32: the bitmap itself is
 * turned, pixel by pixel, and kept, because a canvas rotation would resample
 * it onto a grid that is not the picture's. It turns about its middle, so the
 * upright one is hung there too: hung by its feet it jumped on the first turn.
 */
export function turned(name: string, def: SpriteDef, angle: number): Sprite | null {
  const n = ((Math.round((angle / (Math.PI * 2)) * TURNS) % TURNS) + TURNS) % TURNS;
  const key = `${name}@${n}`;
  const hit = cache.get(key);
  if (hit) return hit;
  if (n === 0) return sprite(key, { rows: def.rows, palette: def.palette });
  const a = (n / TURNS) * Math.PI * 2;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  const w = def.rows[0].length;
  const h = def.rows.length;
  const size = Math.ceil(Math.hypot(w, h)) + 1;
  const rows = Array.from({ length: size }, (_, y) =>
    Array.from({ length: size }, (_, x) => {
      const dx = x + 0.5 - size / 2;
      const dy = y + 0.5 - size / 2;
      return def.rows[Math.floor(dy * cos - dx * sin + h / 2)]?.[Math.floor(dx * cos + dy * sin + w / 2)] ?? '.';
    }).join('')
  );
  return sprite(key, { rows, palette: def.palette });
}

/** The same bitmap in solid white, for the flash on an enemy that has just been hit. */
export function flashDef(def: SpriteDef): SpriteDef {
  return { ...def, palette: Object.fromEntries(Object.keys(def.palette).map(k => [k, def.palette[k] === 'transparent' ? 'transparent' : '#ffffff'])) };
}

/** Blits a sprite with its own point on (x, y), rounded to a whole pixel, optionally mirrored. */
export function drawSprite(ctx: CanvasRenderingContext2D, s: Sprite | null, x: number, y: number, flipX = false): void {
  if (!s) return;
  const px = Math.round(x);
  const py = Math.round(y) - s.ay;
  if (!flipX) {
    ctx.drawImage(s.canvas, px - s.ax, py);
    return;
  }
  ctx.save();
  ctx.translate(px, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(s.canvas, -s.ax, py);
  ctx.restore();
}

/** The five headings a walking figure is drawn in; the mirror makes the other three. */
export type Heading = 'e' | 'se' | 's' | 'ne' | 'n';

/** The heading and the mirror for one of the eight directions, east first and clockwise. */
export const facing = (dir: number): { heading: Heading; flip: boolean } =>
  ({ heading: (['e', 'se', 's', 'se', 'e', 'ne', 'n', 'ne'] as const)[dir], flip: dir >= 3 && dir <= 5 });

/** Frames in a walk. */
export const STRIDE = 4;

/** Five tones of a material, deep to highlight, as the rig lights them. */
export type Tones = [string, string, string, string, string];
"""

def ts_def(enc, indent='  '):
    rows = ',\n'.join(f"{indent}  '{r}'" for r in enc['rows'])
    pal = ', '.join(f"{k}: '{v}'" for k, v in enc['palette'].items())
    at = f"{indent}at: [{enc['at'][0]}, {enc['at'][1]}],\n" if enc['at'] else ''
    return f"{{\n{at}{indent}palette: {{ {pal} }},\n{indent}rows: [\n{rows}\n{indent}]\n{indent[:-2]}}}"

def emit_ts(enc, path):
    out = [HEADER]
    w = out.append
    w("/** The contestant by heading: standing, then his walk. */")
    w("export const PLAYER: Record<Heading, SpriteDef[]> = {")
    for v in HEADINGS:
        w(f"  {v}: [" + ", ".join(ts_def(enc[f'PLAYER_{v}_{f}'], '    ') for f in range(STRIDE + 1)) + "],")
    w("};")
    w("/** Where the gun ends, from the contestant's feet, by heading. */")
    w("export const MUZZLE: Record<Heading, readonly [number, number]> = { " + ', '.join(f"{h}: [{x}, {y}]" for h, (x, y) in MUZZLE.items()) + " };")
    w("/** The fallen contestant for the death. */")
    w("export const PLAYER_DOWN: SpriteDef = " + ts_def(enc['PLAYER_DOWN']) + ";")
    w("""
/**
 * The clubbers' walk. Letters a to e are the suit's five
 * tones and f to j the skin's, so a studio's kit recolours the figure by
 * swapping those two blocks: the first studio's is the arcade's green grunt
 * with a flesh head, the second's orange with a blue-skinned head, the
 * third's purple with a yellow one.
 */
export const GRUNT_KITS: { suit: Tones; skin: Tones }[] = [
  { suit: ['#0f4a1a', '#1e7a2c', '#2fb044', '#5fd86a', '#a8f0a8'], skin: ['#8a3a1a', '#c0683a', '#e8955e', '#f6b98a', '#ffd9bd'] },
  { suit: ['#6a2a08', '#a8481a', '#e8742a', '#ffa050', '#ffd0a0'], skin: ['#1a2a6a', '#3a5acc', '#8fb0ff', '#b8ccff', '#e0ecff'] },
  { suit: ['#2a1050', '#5a2a99', '#8a4bd6', '#b080f0', '#d8c0ff'], skin: ['#6a5010', '#b89a20', '#f0d040', '#f8e080', '#fff8c0'] }
];
/** Heads to a studio: bald, cropped (the crown's dark, mid and light) and a mohawk (its two colours), one row a kit. */
export const GRUNT_LOOKS = 3;
const CROPS: [string, string, string][] = [['#2a1420', '#4a2434', '#74404c'], ['#5c1430', '#94244c', '#d04470'], ['#14304c', '#20507c', '#3c7cb0']];
/** The suit of each look: the kit's own, a worn dark one and a sun-bleached one, so a pack of them is men and not a mass. */
const suitOf = (suit: Tones, look: number): readonly string[] => (look === 1 ? [suit[0], ...suit.slice(0, 4)] : look === 2 ? [...suit.slice(1), suit[4]] : suit);
const CRESTS: [string, string][] = [['#c03018', '#ff7a2c'], ['#d8a010', '#fff06c'], ['#0c94a0', '#5cf4ec']];""")
    w("const GRUNT_FRAMES: Record<Heading, SpriteDef[]> = {")
    for v in HEADINGS: w(f"  {v}: [" + ", ".join(ts_def(enc[f'GRUNT_{v}_{f}'], '    ') for f in range(STRIDE)) + "],")
    w("};")
    w("""/** The clubber's frame in a studio's kit, with one of its heads. */
export function gruntSprite(kit: number, heading: Heading, frame: number, look = 0): SpriteDef {
  const n = kit % GRUNT_KITS.length;
  const k = GRUNT_KITS[n];
  const base = GRUNT_FRAMES[heading][frame];
  const palette = { ...base.palette };
  const dye = (letters: string, colours: readonly string[]) => letters.split('').forEach((c, i) => c in palette && (palette[c] = colours[i]));
  dye('abcde', suitOf(k.suit, look));
  dye('fghij', k.skin);
  dye('lmn', look === 1 ? CROPS[n] : k.skin.slice(1, 4));
  dye('pqrs', look === 2 ? ['#120a16', CRESTS[n][0], ...CRESTS[n]] : ['transparent', '#120a16', ...k.skin.slice(2, 4)]);
  return { ...base, palette };
}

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
    w("/** A mine: a cut-steel ball on four lugs; the renderer blinks its lamps. */")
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
    w("/** Its body from the neck back: two scales by turns, then the six the tail tapers through. */")
    w("export const COBRA_BODY: SpriteDef[] = [" + ", ".join(ts_def(enc[f'COBRA_{k}'], '  ') for k in COBRA_KINDS) + "];")
    w("""
/**
 * The prizes and the gear: loot is the thing itself, gear a glyph on a
 * framed plaque.
 */
export const ITEM_SPRITES: Record<ItemId, SpriteDef> = {""")
    for k in ICONS: w(f"  {k}: " + ts_def(enc[f'ITEM_{k}'], '    ') + ",")
    w("};")
    w("/** The boss marker on the map. */")
    w("export const SKULL: SpriteDef = " + ts_def(enc['SKULL']) + ";")
    pal = ', '.join(f"{k}: '{v}'" for k, v in ICON_PALETTE.items())
    w("""
/** The same prizes ten pixels square, for the signs that say what a room holds. */""")
    w(f"const ICON_PALETTE = {{ {pal} }};")
    w("export const ITEM_ICONS: Record<ItemId, SpriteDef> = {")
    for k, rows in ICONS.items():
        r = ', '.join(f"'{x}'" for x in rows)
        w(f"  {k}: {{ palette: ICON_PALETTE, rows: [{r}] }},")
    w("};")
    r = ', '.join(f"'{x}'" for x in SKULL_ICON)
    w(f"export const SKULL_ICON: SpriteDef = {{ palette: {{ k: '#0b0b12', w: '#ffffff' }}, rows: [{r}] }};")
    w("""
/** Every bitmap the module ships, for the width-and-palette test. */
export const ALL_SPRITES: Record<string, SpriteDef> = {
  ...Object.fromEntries(Object.entries(PLAYER).flatMap(([v, defs]) => defs.map((d, f) => [`PLAYER_${v}_${f}`, d]))),
  PLAYER_DOWN,
  ...Object.fromEntries(
    GRUNT_KITS.flatMap((_, kit) => (['e', 'se', 's', 'ne', 'n'] as const).flatMap(h => [0, 1, 2, 3].flatMap(f => [0, 1, 2].map(k => [`GRUNT_${kit}_${h}_${f}_${k}`, gruntSprite(kit, h, f, k)]))))
  ),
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
  ...Object.fromEntries(COBRA_BODY.map((d, i) => [`COBRA_BODY_${i}`, d])),
  ...Object.fromEntries(Object.entries(ITEM_SPRITES).map(([k, v]) => [`ITEM_${k}`, v])),
  ...Object.fromEntries(Object.entries(ITEM_ICONS).map(([k, v]) => [`ICON_${k}`, v])),
  SKULL,
  SKULL_ICON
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
