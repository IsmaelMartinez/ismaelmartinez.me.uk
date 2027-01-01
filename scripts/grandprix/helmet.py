"""The driver's helmet and what is under it, for car.py (and car_head.py, which makes these alone): bare lists of corners and faces, in the car's axes.

A closed one of the early nineties, not a ball: flat sides drawn in below the ears, a chin bar that stands out past the brow, a level foot, and a
window with a round end at the pivot. The game lays each driver's sheet round it by direction from its middle, so any shape takes the designs.
"""
import math
import numpy as np
from scipy.interpolate import PchipInterpolator

HX, HZ = -0.10, 0.738                  # the middle of the head
TOP, WAIST = 0.1357, 0.010             # the crown, where the crew and the camera over it expect it, and where the dome ends
# Below the dome, from the waist down: height, how far ahead, how far behind, half as wide.
LOW = np.array([[-0.130, 0.136, 0.100, 0.100], [-0.100, 0.154, 0.116, 0.108], [-0.068, 0.158, 0.130, 0.113],
                [-0.030, 0.153, 0.140, 0.120], [WAIST, 0.146, 0.142, 0.123]])
REACH = [PchipInterpolator(LOW[:, 0], LOW[:, k]) for k in (1, 2, 3)]
# The window: how far round it goes either way, where its round end begins, and its top and foot.
END, TURN, BROW, SILL = math.radians(94), math.radians(58), 0.052, -0.030
NECK = HX - 0.022                      # the spine is a little behind the middle of the head

def foot(a):
    """Level all round, but lifted a little under the chin and at the nape."""
    return -0.112 + 0.006 * max(0, math.cos(a)) ** 4 + 0.012 * max(0, -math.cos(a)) ** 2

def at(a, z, grow=0.0):
    """The shell `a` round from straight ahead at height `z`, and `grow` metres proud of it."""
    if z > WAIST:
        s = max(0.0, 1 - ((z - WAIST) / (TOP - WAIST)) ** 2.15) ** 0.5
        ahead, behind, wide = (float(f(WAIST)) * s for f in REACH)
    else:
        ahead, behind, wide = (float(f(z)) for f in REACH)
    c, s = math.cos(a), math.sin(a)
    low = min(1.0, max(0.0, (WAIST - z) / 0.06))
    p = 2.1 + (0.45 if c > 0 else 0.2) * low  # squarer below, and most of all at the chin
    x = (ahead if c > 0 else behind) * math.copysign(abs(c) ** (2 / p), c)
    y = wide * math.copysign(abs(s) ** (2 / p), s)
    n = math.hypot(x, y) or 1.0
    return (HX + x + grow * x / n, y + grow * y / n, HZ + z + (grow * 0.8 if z > 0.09 else 0))

def window(a):
    """The top and the foot of the window at `a` round; they meet in a curve behind the ear."""
    t = min(1.0, max(0.0, (abs(a) - TURN) / (END - TURN)))
    open_ = (1 - t ** 2.4) ** (1 / 2.4)
    mid = 0.014
    return mid + (BROW - mid) * open_, mid + (SILL - mid) * open_

def rounds():
    """Round the head, closer together where the window's end curves."""
    front = [TURN * k / 10 for k in range(10)] + [TURN + (END - TURN) * math.sin(math.pi / 2 * k / 9) for k in range(10)]
    back = [END + (math.pi - END) * k / 9 for k in range(1, 10)]
    half = front + back
    return [-a for a in half[:0:-1]] + half[:-1]

def grid(rows, closed=True):
    """Faces between rows of corners, each row as long as the others; they face outwards when the rows go upwards and round to the left."""
    n = len(rows[0]); verts = [v for r in rows for v in r]
    faces = [(j * n + k, j * n + (k + 1) % n, (j + 1) * n + (k + 1) % n, (j + 1) * n + k) for j in range(len(rows) - 1) for k in range(n if closed else n - 1)]
    return verts, faces

def between(lo, hi, n):
    return [lo + (hi - lo) * k / n for k in range(n + 1)]

def shell():
    a = rounds()
    # Three bands, so that the window's edges are edges of the mesh and not steps: below it, beside it (left out in front), above it.
    chin = grid([[at(q, between(foot(q), window(q)[1], 6)[j]) for q in a] for j in range(7)])
    beside = grid([[at(q, between(window(q)[1], window(q)[0], 5)[j]) for q in a] for j in range(6)])
    n = len(a)
    behind = (beside[0], [f for f in beside[1] if abs(a[f[0] % n]) >= END - 1e-6 and abs(a[f[1] % n]) >= END - 1e-6])
    # The dome by angle, so that the corners crowd towards the crown no more than they must.
    def up(q, j):
        lo = window(q)[0]
        b0 = math.asin(((lo - WAIST) / (TOP - WAIST)) ** 1.0) if lo > WAIST else 0
        return WAIST + (TOP - WAIST) * math.sin(b0 + (math.pi / 2 - b0) * j / 11)
    dome = grid([[at(q, up(q, j)) for q in a] for j in range(12)])
    return [chin, behind, dome]

def visor():
    a = [q for q in rounds() if abs(q) <= END + 1e-6]
    a.sort()
    return grid([[at(q, between(window(q)[1] - 0.002, window(q)[0] + 0.002, 5)[j], 0.0025) for q in a] for j in range(6)], closed=False)

def pipe(path, r, n=6, closed=True):
    """A round bead along a path, for seals and rolled edges."""
    p = [np.array(q) for q in path]; rows = []
    for i, q in enumerate(p):
        d = p[(i + 1) % len(p) if closed else min(i + 1, len(p) - 1)] - p[(i - 1) % len(p) if closed else max(i - 1, 0)]
        d /= np.linalg.norm(d) or 1
        s = np.cross(d, (0, 0, 1) if abs(d[2]) < 0.9 else (0, 1, 0)); s /= np.linalg.norm(s); u = np.cross(s, d)
        rows.append([tuple(q + (s * math.cos(2 * math.pi * k / n) + u * math.sin(2 * math.pi * k / n)) * r) for k in range(n)])
    if closed: rows.append(rows[0])
    return grid(rows)

def seal():
    a = sorted(q for q in rounds() if abs(q) <= END + 1e-6)
    return pipe([at(q, window(q)[0], 0.003) for q in a] + [at(q, window(q)[1], 0.003) for q in reversed(a)][1:-1], 0.0040, 5)

def edge():
    """The rubber rolled round the foot of it."""
    return pipe([at(q, foot(q), -0.001) for q in rounds()], 0.0065)

def oval(x, rx, ry, z, a):
    return [(x + rx * math.cos(q), ry * math.sin(q), HZ + z) for q in a]

def padding():
    """The lining that closes the foot, up and in to the neck."""
    a = rounds()
    return grid([[at(q, foot(q), -0.004) for q in a], oval(NECK, 0.071, 0.069, -0.094, a)])

def balaclava():
    """Cloth from inside the helmet down into the collar, spreading over the shoulders: no ring of any kind."""
    a = rounds()[::2]
    return grid([oval(NECK, rx, ry, z, a) for z, rx, ry in
                 ((-0.180, 0.071, 0.074), (-0.165, 0.072, 0.075), (-0.145, 0.071, 0.071), (-0.122, 0.070, 0.068), (-0.100, 0.072, 0.070), (-0.085, 0.074, 0.071))])

def lift(me, shade):
    """The balaclava is under the helmet and down in the collar, where the baked shade would have it black; it is pale cloth, and is to be seen, if not to shine."""
    slots = [m.name for m in me.materials]
    for v in {v for p in me.polygons if slots[p.material_index] == 'white' for v in p.vertices}: shade[v].color = [max(0.42, q) for q in shade[v].color[:3]] + [1]

def disc(a, z, r, high, n=12):
    """A flat round fitting standing on the shell: a pivot or a vent's boss."""
    o = np.array(at(a, z)); out = np.array(at(a, z, 0.01)) - o; out /= np.linalg.norm(out)
    s = np.cross(out, (0, 0, 1)); s /= np.linalg.norm(s); u = np.cross(s, out)
    rows = [[tuple(o + out * h + (s * math.cos(2 * math.pi * k / n) + u * math.sin(2 * math.pi * k / n)) * q) for k in range(n)]
            for q, h in ((r, -0.002), (r, high * 0.7), (r * 0.72, high), (r * 0.02, high * 1.1))]
    return grid(rows)

def slot(a0, a1, z, r=0.0036):
    return pipe([at(a0 + (a1 - a0) * k / 6, z, 0.002) for k in range(7)], r, 6, closed=False)

def parts():
    """Name, group, material, sharpest angle left smooth, and the mesh."""
    deg = math.radians
    out = [(f'shell{k}', 'driver', 'helmet', 60, m) for k, m in enumerate(shell())]
    out.append(('visor', 'driver', 'visor', 60, visor()))
    out += [('edge', 'lid', 'dark', 50, edge()), ('padding', 'lid', 'pad', 50, padding()), ('balaclava', 'lid', 'white', 60, balaclava()), ('seal', 'lid', 'dark', 50, seal())]
    for s in (1, -1):
        out.append((f'pivot{s}', 'lid', 'dark', 45, disc(s * deg(87), 0.014, 0.0145, 0.0055)))
        out.append((f'vent{s}', 'lid', 'dark', 45, slot(s * deg(17), s * deg(33), -0.064)))
    out += [('vent', 'lid', 'dark', 45, slot(deg(-9), deg(9), -0.056)), ('breather', 'lid', 'dark', 45, slot(deg(-9), deg(9), -0.072)),
            ('tearoff', 'lid', 'nut', 45, slot(deg(66), deg(80), 0.016, 0.0028))]
    return out
