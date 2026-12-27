"""Skies, clouds and the bomber's blast: light marched through noise, no Blender needed.

Not in CI. Needs `pip install numpy scipy pillow`:

    python3 scripts/critters/air.py <out dir> [sky|clouds|blast ...]
"""
import os
import sys
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates, zoom

OUT = sys.argv[1]
WHAT = sys.argv[2:] or ['sky', 'clouds', 'blast']
SS = float(os.environ.get('SS', 4))
os.makedirs(OUT, exist_ok=True)


def rgb(h):
    return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float) / 255


def lattice(shape, freq, rng):
    """Smooth 3D noise in 0..1 with `freq` cells along each axis."""
    n = rng.random([int(np.ceil(f)) + 4 for f in freq])
    at = np.meshgrid(*[1 + np.linspace(0, f, s, endpoint=False) for f, s in zip(freq, shape)], indexing='ij', sparse=False)
    return map_coordinates(n, at, order=3, mode='nearest')


def fbm3(shape, freq, rng, octaves=5, gain=0.55, billow=False):
    out, a, tot = np.zeros(shape), 1.0, 0.0
    f = np.array(freq, float)
    for _ in range(octaves):
        if max(f) > max(shape):
            break
        n = lattice(shape, f, rng)
        out += a * (1 - np.abs(2 * n - 1) if billow else n)
        tot += a
        a *= gain
        f = f * 2.03
    return out / tot


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# --- Clouds: cumulus with flat bases, lit from the upper left ----------------

def cumulus(seed, w, h, lumps):
    """A `w` by `h` unit cloud: how lit and how solid it is, a pixel at a time."""
    rng = np.random.default_rng(seed)
    r = SS / 2 * 1.5
    nx, ny, nz = int(w * r), int(h * r), int(h * r * 1.1)
    x, y, z = np.meshgrid(np.linspace(0, w, nx), np.linspace(0, h, ny), np.linspace(-h * .55, h * .55, nz), indexing='ij')
    body = np.full(x.shape, -9.0)
    base = h * 0.80
    peak, second = rng.uniform(0.3, 0.7), rng.uniform(0.15, 0.85)
    for k in range(lumps):
        t = (k + 0.5) / lumps
        crown = max(np.exp(-((t - peak) / 0.24) ** 2), 0.62 * np.exp(-((t - second) / 0.16) ** 2))
        rad = h * (0.19 + 0.19 * crown * rng.uniform(0.75, 1.15))
        cx = w * (0.17 + 0.66 * t) + rng.normal(0, w * 0.02)
        cy = base - rad * rng.uniform(0.55, 1.1) - h * 0.26 * crown
        cy = max(cy, rad * 1.12 + h * 0.06)   # room over the crown, or it is cut off flat
        cz = rng.normal(0, h * 0.12)
        d = np.sqrt(((x - cx) / (1.75 - 0.5 * crown)) ** 2 + (y - cy) ** 2 + (z - cz) ** 2)
        body = np.maximum(body, 1 - d / rad)
    f = np.array([w, h, h * 1.1]) / h
    puff = fbm3(x.shape, f * 3.4, rng, 5, 0.52, True)
    dens = body + 0.95 * (puff - 0.62)
    # A flat base, but a soft and uneven one, and never as far as the sides of the picture.
    dens = np.minimum(dens, (base - y) / (h * 0.17) + 1.0 * (puff - 0.55))
    dens = np.minimum(dens, (np.minimum(x, w - x) / w - 0.05) / 0.08 + 0.9 * (puff - 0.55))
    dens = np.minimum(dens, (y / h - 0.05) / 0.10 + 0.6 * (puff - 0.5))
    rho = smooth(0.02, 0.30, dens) * (9.0 / h)
    step = h / ny
    # Light comes down through the cloud from above and a little left and in front.
    lit = np.zeros_like(rho)
    acc = np.zeros((nx, nz))
    shift = 0.45
    for j in range(ny):
        acc = np.stack([np.interp(np.arange(nx) - shift, np.arange(nx), acc[:, k], left=0) for k in range(nz)], 1) if j else acc
        acc = np.concatenate([acc[:, 1:], acc[:, -1:] * 0], 1) * 0.55 + acc * 0.45
        acc = acc + rho[:, j] * step
        lit[:, j] = np.exp(-acc * 0.62) * 0.72 + np.exp(-acc * 0.13) * 0.28
    powder = 1 - 0.35 * np.exp(-rho * 3)
    T = np.exp(-np.cumsum(rho, 2) * step * 1.25)
    T0 = np.concatenate([np.ones((nx, ny, 1)), T[:, :, :-1]], 2)
    seen = T0 - T
    a = 1 - T[:, :, -1]
    l = (seen * lit * powder).sum(2) / np.maximum(a, 1e-4)
    W, H = int(w * SS), int(h * SS)
    up = lambda m: np.clip(zoom(m, (W / nx, H / ny), order=1), 0, 1).T
    return up(l), up(a)


# Two columns: seed, width, height, lumps.
CLOUDS = [
    [(1, 92, 44, 9), (2, 66, 30, 7), (3, 116, 52, 11), (4, 48, 20, 6), (5, 78, 28, 8)],
    [(6, 104, 50, 10), (7, 56, 26, 6), (8, 84, 40, 8), (9, 40, 16, 5), (10, 118, 42, 12)]
]
# Lit side, body and belly of a cloud in each act's light.
TINTS = [('#ffffff', '#e3f0fa', '#9fc0da'), ('#fffaf0', '#fbe6cb', '#dcb295'), ('#ffffff', '#e6edfa', '#a9bfe0'), ('#ffe3b8', '#f59a86', '#9a5f98')]


def clouds():
    pad = 2
    col_w = 120
    wide, tall = col_w * len(CLOUDS), sum(c[2] + pad for c in CLOUDS[0])
    made = [[cumulus(*c) for c in col] for col in CLOUDS]
    for act, (hi, mid, lo) in enumerate(TINTS):
        sheet = np.zeros((int(tall * SS), int(wide * SS), 4))
        for k, (column, shapes) in enumerate(zip(CLOUDS, made)):
            y, x0 = 0, int(k * col_w * SS)
            for (seed, w, h, n), (l, a) in zip(column, shapes):
                v = smooth(0.05, 0.95, (l - 0.10) / 0.62)[..., None]
                col = np.where(v < 0.5, rgb(lo) + (rgb(mid) - rgb(lo)) * v * 2, rgb(mid) + (rgb(hi) - rgb(mid)) * (v - 0.5) * 2)
                spot = sheet[int(y * SS):int(y * SS) + l.shape[0], x0:x0 + l.shape[1]]
                spot[..., :3] = col
                spot[..., 3] = np.clip(a * 1.04 - 0.02, 0, 1)
                y += h + pad
        Image.fromarray((sheet * 255 + 0.5).astype('u1'), 'RGBA').save(f'{OUT}/clouds{act}.png')


# --- Skies -------------------------------------------------------------------

SKIES = [
    ([(0, '#2f8fe6'), (0.34, '#6fbdf3'), (0.60, '#c4e8f7'), (1, '#e4f4f3')], (392, 26, 15, '#fff6d8', 0.55), ('#ffffff', 0.34)),
    ([(0, '#2f9fd4'), (0.30, '#83cddb'), (0.52, '#f7e4b8'), (1, '#fbdcae')], (92, 34, 16, '#fff3cf', 0.65), ('#fff3dc', 0.40)),
    ([(0, '#4f97e4'), (0.34, '#9cccf4'), (0.58, '#e8ebf8'), (1, '#f6e9f0')], (120, 30, 13, '#fffaf0', 0.55), ('#ffffff', 0.42)),
    ([(0, '#4b3f9c'), (0.20, '#8f57ab'), (0.36, '#e47a92'), (0.50, '#ffab78'), (0.60, '#ffd596'), (1, '#ffc79a')], (96, 101, 13, '#fff1bd', 1.0), ('#ff9f8f', 0.62)),
]


def sky():
    W, H = 480, 200
    q = 3
    for act, (stops, (sx, sy, sr, sc, power), (cc, much)) in enumerate(SKIES):
        rng = np.random.default_rng(70 + act)
        y, x = np.meshgrid((np.arange(H * q) + .5) / q, (np.arange(W * q) + .5) / q, indexing='ij')
        t = y / H
        img = np.stack([np.interp(t, [s[0] for s in stops], [rgb(s[1])[k] for s in stops]) for k in range(3)], -1)
        d = np.hypot(x - sx, (y - sy) * (1.25 if act == 3 else 1))
        glow = power * (0.62 * np.exp(-d / 26) + 0.42 * np.exp(-d / 88))
        img = 1 - (1 - img) * (1 - np.clip(glow[..., None] * rgb(sc), 0, 0.97))
        # High ice cloud: long combed streaks, warped so that they curl.
        warp = gaussian_filter(rng.normal(0, 1, y.shape), (26 * q, 60 * q))
        warp /= np.abs(warp).max()
        n = np.zeros(y.shape)
        for k, (fy, fx, w) in enumerate(((9, 70, 1.0), (3.6, 34, .7), (1.5, 15, .5), (0.6, 7, .32))):
            m = gaussian_filter(rng.normal(0, 1, y.shape), (fy * q * .5, fx * q * .5))
            n += w * m / m.std()
        yy = (y + 22 * warp - 0.10 * (x - W / 2)) * q
        n = map_coordinates(n, [yy, x * q - .5], order=1, mode='reflect')
        patch = gaussian_filter(rng.normal(0, 1, y.shape), (17 * q, 42 * q))
        patch /= patch.std()
        c = smooth(0.1, 2.3, n + 0.9 * patch) * np.interp(y, [0, 25, 84, 112], [0.75, 1, 0.9, 0.0]) * much
        lit = rgb(cc) if act < 3 else rgb('#ff8f86') + (rgb('#ffe0a0') - rgb('#ff8f86')) * np.exp(-d / 95)[..., None]
        img = img + (lit - img) * np.clip(c, 0, 1)[..., None]
        disc = smooth(sr * 0.5 + 0.35, sr * 0.5 - 0.35, d)[..., None] if act == 3 else np.exp(-(d / (sr * 0.42)) ** 4)[..., None]
        img = img + (np.array([1, 0.985, 0.90]) - img) * disc
        img = img + rng.normal(0, 0.0035, img.shape)   # enough grain to break up the bands
        Image.fromarray((np.clip(img, 0, 1) * 255 + 0.5).astype('u1')).save(f'{OUT}/sky{act}.png')


# --- The blast ---------------------------------------------------------------

FRAMES, BOX = 16, 52


def blast():
    """A fireball that rolls up into smoke and thins away, `FRAMES` cells of `BOX` units."""
    n = int(BOX * SS / 2)
    rng = np.random.default_rng(11)
    ax = np.linspace(-BOX / 2, BOX / 2, n)
    x, y, z = np.meshgrid(ax, ax, ax, indexing='ij')
    big = fbm3((n,) * 3, (5, 5, 5), rng, 5, 0.55, True)
    fine = fbm3((n,) * 3, (9, 9, 9), rng, 4, 0.55, True)
    sheet = np.zeros((int(BOX * SS), int(BOX * SS) * FRAMES, 4))
    step = BOX / n
    for f in range(FRAMES):
        t = (f + 0.35) / FRAMES
        grow = 1 - (1 - t) ** 3.2
        R = 5 + 15 * grow
        rise = 7 * t * t
        k = 1 / (0.62 + 0.62 * grow)   # the smoke's own pattern swells with it
        at = [np.clip((q * k + BOX / 2) / BOX * (n - 1) + s, 0, n - 1) for q, s in ((x, 0), (y + rise, 6 * t), (z, 0))]
        nb = map_coordinates(big, at, order=1)
        nf = map_coordinates(fine, at, order=1)
        d = np.sqrt(x * x + ((y + rise) * 1.08) ** 2 + z * z) / R
        core = 1.0 - d + 0.95 * (nb - 0.55) + 0.35 * (nf - 0.55)
        hollow = smooth(0.25, 1.0, t) * 0.85 * np.clip(1 - d * 1.15, 0, 1)
        dens = smooth(0.02, 0.38, core - hollow - 0.55 * max(0, t - 0.45) ** 1.2)
        rho = dens * 0.75 * (1 - smooth(0.42, 0.97, t)) ** 1.6
        heat = np.clip((1 - d * 0.55) * 1.35 * np.exp(-t * 4.8) * (0.25 + 1.5 * nb) + 0.35 * np.exp(-t * 14), 0, 1.4)
        fire = np.stack([np.interp(heat, [0, .16, .38, .66, 1.0], v) for v in ([0, .30, 1.35, 2.2, 2.6], [0, .05, .42, 1.45, 2.5], [0, .02, .04, .40, 2.0])], -1)
        acc = np.cumsum(rho, 1) * step
        sun = np.exp(-acc * 0.34)
        smoke = np.array([0.34, 0.30, 0.36]) + (np.array([1.0, 0.95, 0.90]) - np.array([0.34, 0.30, 0.36])) * sun[..., None]
        smoke = smoke * (0.62 + 0.38 * smooth(0.05, 0.5, t))
        T = np.exp(-np.cumsum(rho, 2) * step * 0.9)
        T0 = np.concatenate([np.ones((n, n, 1)), T[:, :, :-1]], 2)
        w = (T0 - T)[..., None]
        a = 1 - T[:, :, -1]
        c = (w * (smoke * (1 - np.clip(heat * 1.4, 0, 1))[..., None] + fire)).sum(2) / np.maximum(a, 1e-4)[..., None]
        s = int(BOX * SS)
        cell = np.dstack([zoom(np.clip(c[..., q], 0, 1), s / n, order=1).T for q in range(3)] + [zoom(a, s / n, order=1).T])
        fade = 1 - smooth(0.72, 1.0, t)
        cell[..., 3] *= fade
        sheet[:, f * s:f * s + s] = cell
    Image.fromarray((np.clip(sheet, 0, 1) * 255 + 0.5).astype('u1'), 'RGBA').save(f'{OUT}/blast.png')


for w in WHAT:
    dict(sky=sky, clouds=clouds, blast=blast)[w]()
