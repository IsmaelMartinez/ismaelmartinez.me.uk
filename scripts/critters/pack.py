"""Packs the renders into the sheets the game loads, and writes where each critter frame lies.

Not in CI. Needs `pip install numpy scipy pillow`:

    python3 scripts/critters/pack.py <crowd dir> <ground dir> <land dir> <props dir> <air dir>

It writes `src/games/lemmings/assets/*.webp` and `src/games/lemmings/sheet.ts`.
Everything is laid out at `PX` pixels to a level unit; the layout of the kits is
repeated in `src/games/lemmings/art.ts`.
"""
import glob
import json
import os
import sys
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, grey_dilation

CROWD, GROUND, LAND, PROPS, AIR = sys.argv[1:6]
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'src', 'games', 'lemmings')
OUT = os.path.join(ROOT, 'assets')
os.makedirs(OUT, exist_ok=True)
PX = 4


def load(path, size=None):
    im = Image.open(path).convert('RGBA')
    if size and im.size != tuple(size):
        im = resize(im, size)
    return im


def resize(im, size):
    """Resamples with the colour weighted by its alpha, so no dark or bright fringe creeps in."""
    a = np.asarray(im.convert('RGBA')).astype('f4') / 255
    p = np.dstack([a[..., :3] * a[..., 3:], a[..., 3]])
    q = np.dstack([np.asarray(Image.fromarray(p[..., k]).resize(size, Image.LANCZOS)) for k in range(4)]).clip(0, 1)
    q[..., :3] = np.where(q[..., 3:] > 1e-3, q[..., :3] / np.maximum(q[..., 3:], 1e-3), 0)
    return Image.fromarray((q.clip(0, 1) * 255 + 0.5).astype('u1'), 'RGBA')


def save(im, name, q=84):
    path = os.path.join(OUT, name + '.webp')
    im.save(path, 'WEBP', quality=q, method=6, alpha_quality=92)
    print(f'{name:12} {im.width}x{im.height} {os.path.getsize(path) // 1024} KB')


# --- The crowd ----------------------------------------------------------------

FRAME, FOOT = (34, 42), 9   # units a frame covers, and how many are under the feet


def inked(im, strength=0.55, reach=3, colour='#300c34'):
    """A soft dark line round the figure, so it stands clear of any background."""
    a = np.asarray(im).astype('f4') / 255
    line = gaussian_filter(grey_dilation(a[..., 3], (reach, reach)), 0.55) * strength
    top = a[..., 3]
    al = top + line * (1 - top)
    ink = np.array([int(colour[i:i + 2], 16) for i in (1, 3, 5)]) / 255
    rgb = (a[..., :3] * top[..., None] + ink * (line * (1 - top))[..., None]) / np.maximum(al, 1e-4)[..., None]
    return Image.fromarray((np.dstack([rgb, al]).clip(0, 1) * 255 + 0.5).astype('u1'), 'RGBA')


def crowd():
    frames = {}
    for f in sorted(glob.glob(os.path.join(CROWD, '*.png'))):
        name, i = os.path.basename(f)[:-4].rsplit('_', 1)
        frames.setdefault(name, []).append((int(i), f))
    cells, wide = [], 1024
    for name, fs in frames.items():
        for i, f in sorted(fs):
            im = inked(load(f, (FRAME[0] * PX, FRAME[1] * PX)))
            box = im.getchannel('A').point(lambda v: 255 if v > 6 else 0).getbbox()
            cells.append((name, im.crop(box), box))
    order = sorted(range(len(cells)), key=lambda k: -cells[k][1].height)
    at, x, y, row = {}, 0, 0, 0
    for k in order:
        im = cells[k][1]
        if x + im.width + 2 > wide:
            x, y, row = 0, y + row + 2, 0
        at[k] = (x, y)
        x += im.width + 2
        row = max(row, im.height)
    sheet = Image.new('RGBA', (wide, y + row))
    out = {}
    for k, (name, im, box) in enumerate(cells):
        sheet.paste(im, at[k])
        # x, y, w, h on the sheet, then where its corner lies from the feet, in pixels.
        out.setdefault(name, []).append([*at[k], im.width, im.height, box[0] - FRAME[0] * PX // 2, box[1] - (FRAME[1] - FOOT) * PX])
    save(sheet, 'crowd', 90)
    with open(os.path.join(ROOT, 'sheet.ts'), 'w') as f:
        f.write('/**\n * Where each critter frame lies on `assets/crowd.webp`: x, y, width and height, then\n'
                ' * the place of its corner from the feet, all in pixels at four to a level unit.\n'
                ' * Written by `scripts/critters/pack.py`; run that rather than editing this.\n */\n')
        f.write('export const FRAMES = {\n')
        f.write(',\n'.join(f'  {n}: [{", ".join(json.dumps(c) for c in v)}]' for n, v in out.items()))
        f.write('\n} as const satisfies Record<string, readonly (readonly [number, number, number, number, number, number])[]>;\n')
    # The skill buttons and the title card show one pose each, twice as sharp.
    cast = [('wave', 3), ('block', 0), ('dig', 1), ('bash', 6), ('build', 2), ('float', 0), ('bomb', 0)]
    s = 8
    im = Image.new('RGBA', (FRAME[0] * s * len(cast), FRAME[1] * s))
    for k, (name, i) in enumerate(cast):
        fs = sorted(frames[name])
        im.paste(inked(load(fs[min(i, len(fs) - 1)][1], (FRAME[0] * s, FRAME[1] * s)), 0.5, 3), (k * FRAME[0] * s, 0))
    save(im, 'cast', 88)


# --- What every act shares --------------------------------------------------------

def shared():
    im = Image.new('RGBA', (8 * 160, 104))
    for f in range(8):
        im.paste(load(f'{PROPS}/crate{f}.png', (160, 104)), (f * 160, 0))
    save(im, 'crate', 88)
    im = Image.new('RGBA', (384, 440))
    im.paste(load(f'{PROPS}/steel.png', (384, 384)), (0, 0))
    im.paste(load(f'{PROPS}/hazard.png', (192, 20)), (0, 384))
    im.paste(load(f'{PROPS}/plank.png', (384, 32)), (0, 404))
    save(im, 'metal', 88)
    save(load(f'{AIR}/blast.png', (16 * 208, 208)), 'blast', 80)
    save(load(f'{PROPS}/sails.png', (120, 120)), 'sails', 88)


# --- One act ------------------------------------------------------------------------

DEEP = ['#4a3028', '#8a4a34', '#3f78aa', '#5c4560']   # what a cave's far wall sinks towards


def glitter(land, wet, column):
    """The low sun's path on the water below `column`: broken flecks, closer and finer as they near the horizon."""
    a = np.asarray(land).astype('f4')
    m = np.asarray(wet.resize(land.size, Image.LANCZOS).getchannel('A')).astype('f4') / 255
    H, W = m.shape
    rows = np.where(m.max(1) > 0.5)[0]
    top = rows[0]
    y, x = np.mgrid[0:H, 0:W].astype('f4')
    v = np.clip((y - top) / (H - top), 0, 1)
    rng = np.random.default_rng(12)
    out = np.zeros((H, W), 'f4')
    # Rows of flecks in perspective: each a flat lens, longer and further apart the nearer it is.
    far, row = 0.0, 0
    while far < H - top:
        size = 1.1 + 4.6 * far / (H - top)
        spread = 26 + 118 * far / (H - top)
        for _ in range(int(9 + 5 * far / (H - top))):
            cx, cy = column * 4 + rng.normal(0, spread * 0.55), top + far + rng.normal(0, size * 0.5)
            hw, hh = size * rng.uniform(2.2, 6.5), size * rng.uniform(0.28, 0.52)
            x0, x1, y0, y1 = int(cx - hw - 2), int(cx + hw + 3), int(cy - hh - 2), int(cy + hh + 3)
            if x0 < 0 or y0 < 0 or y1 >= H:
                continue
            d = ((x[y0:y1, x0:x1] - cx) / hw) ** 2 + ((y[y0:y1, x0:x1] - cy) / hh) ** 2
            fade = np.exp(-((cx - column * 4) / spread) ** 2)
            out[y0:y1, x0:x1] = np.maximum(out[y0:y1, x0:x1], np.clip(1.25 - d, 0, 1) * fade)
        far += size * 1.15
        row += 1
    haze = np.exp(-((x - column * 4) / (60 + 190 * v)) ** 2) * (0.42 - 0.22 * v)
    k = (np.clip(out * (0.95 - 0.35 * v) + haze, 0, 0.96) * m)[..., None]
    gold = np.array([255, 214, 140], 'f4') + np.array([0, 30, 70], 'f4') * np.clip(out[..., None] * 1.4 - 0.5, 0, 1)
    a[..., :3] += (gold - a[..., :3]) * k
    return Image.fromarray(a.clip(0, 255).astype('u1'), 'RGBA')


def act(n):
    land = load(f'{LAND}/land{n}.png', (1920, 800))
    if n == 3:
        land = glitter(land, load(f'{LAND}/water{n}.png', (1920, 800)), 96)
    save(land, f'land{n}', 84)
    Image.open(f'{AIR}/sky{n}.png').convert('RGB').resize((960, 400), Image.LANCZOS).save(os.path.join(OUT, f'sky{n}.webp'), 'WEBP', quality=90, method=6)
    m = load(f'{LAND}/water{n}.png', (960, 400))
    white = Image.new('RGBA', m.size, (255, 255, 255, 0))
    white.putalpha(m.getchannel('A'))
    save(white, f'water{n}', 60)
    body = load(f'{GROUND}/body{n}.png', (1920, 800)).convert('RGB')
    body.save(os.path.join(OUT, f'body{n}.webp'), 'WEBP', quality=84, method=6)
    kit = Image.new('RGBA', (1920, 844))
    kit.paste(load(f'{GROUND}/crust{n}.png', (1920, 64)), (0, 0))
    kit.paste(load(f'{GROUND}/under{n}.png', (1920, 44)), (0, 64))
    line = ['#1d3a1c', '#5a2616', '#1f5a90', '#3a1a3c'][n]
    kit.paste(inked(load(f'{PROPS}/plants{n}.png', (576, 72)), 0.3, 3, line), (0, 108))
    kit.paste(inked(load(f'{PROPS}/door{n}.png', (184, 152)), 0.5, 3, line), (0, 190))
    kit.paste(load(f'{AIR}/clouds{n}.png', (960, 736)), (800, 108))
    save(kit, f'kit{n}', 88)
    w = np.asarray(load(f'{PROPS}/wall{n}.png', (1920, 448))).astype('f4')
    # The far wall is out of the light and out of focus, or it would pass for ground.
    deep = np.array([int(DEEP[n][i:i + 2], 16) for i in (1, 3, 5)])
    far = np.dstack([gaussian_filter(w[..., k], 1.1) for k in range(3)])
    lit = np.linspace(0.34, 0.60, far.shape[0])[:, None, None]
    far = far * lit + deep * (1 - lit) * 0.95
    # Openings have thickness: daylight catches the rock just inside them, most on the sill.
    a = w[..., 3] / 255
    rim = np.clip(1 - gaussian_filter(a, 5), 0, 1) * a
    sill = np.clip(gaussian_filter(np.roll(a, -7, 0), 3) - gaussian_filter(np.roll(a, 7, 0), 3), 0, 1) * a
    day = np.array([[226, 240, 190], [255, 224, 170], [226, 242, 255], [255, 190, 150]][n], 'f4')
    far += (day - far) * np.clip(rim * 0.55 + sill * 0.6, 0, 0.8)[..., None]
    save(Image.fromarray(np.dstack([far, w[..., 3]]).clip(0, 255).astype('u1'), 'RGBA'), f'wall{n}', 76)
    for f in (f'sky{n}', f'body{n}'):
        print(f'{f:12} {os.path.getsize(os.path.join(OUT, f + ".webp")) // 1024} KB')


crowd()
shared()
for n in range(4):
    act(n)
marks = [json.load(open(f'{LAND}/marks{n}.json')) for n in range(4)]
with open(os.path.join(ROOT, 'marks.ts'), 'w') as f:
    f.write('/**\n * Spots on each act\'s panorama that move: [x, y, size] in level units, from its top left.\n'
            ' * Written by `scripts/critters/pack.py`; run that rather than editing this.\n */\n')
    f.write('type Mark = readonly [number, number, number];\n')
    f.write('export const MARKS: readonly { sails?: readonly Mark[]; smoke?: readonly Mark[]; flags?: readonly Mark[] }[] = [\n')
    f.write(',\n'.join('  { ' + ', '.join(f'{k}: {json.dumps(v)}' for k, v in m.items()) + ' }' if m else '  {}' for m in marks))
    f.write('\n];\n')
