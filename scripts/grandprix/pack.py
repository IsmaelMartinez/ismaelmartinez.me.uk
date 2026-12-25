"""Packs the raw art into the handful of WebP sheets the game loads.

Not in CI. Needs opencv, numpy and Pillow:

    python3 scripts/grandprix/pack.py <polyhaven dir> <renders dir>

<polyhaven dir> holds hdri/<name>_4k.hdr and tex/<name>_<map>.jpg (all CC0);
<renders dir> holds what trees.py and facades.py wrote.
"""
import json, os, random, sys
import cv2
import numpy as np
from PIL import Image, ImageDraw

SRC, REN = sys.argv[1:3]
ONLY = sys.argv[3].split(',') if len(sys.argv) > 3 else ['sky', 'ground', 'trees', 'facades', 'crowd']
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'src/games/grandprix/assets')
os.makedirs(OUT, exist_ok=True)

SKIES = {'day': 'kloofendal_48d_partly_cloudy_puresky', 'gold': 'kloppenheim_06_puresky', 'soft': 'sunflowers_puresky',
         'rain': 'kloofendal_overcast_puresky', 'dusk': 'belfast_sunset_puresky'}
RANGE = 1.8

def save(name, bgr, q=84):
    p = os.path.join(OUT, name + '.webp')
    im = Image.fromarray(cv2.cvtColor(bgr, cv2.COLOR_BGRA2RGBA if bgr.shape[2] == 4 else cv2.COLOR_BGR2RGB))
    im.save(p, quality=q, method=6, exact=True, alpha_quality=90)
    print(name, im.size, os.path.getsize(p) // 1024, 'KB')

def sky():
    """The upper half of each sky, normalised, as a gamma-coded sheet; the sun itself is drawn by the game."""
    info = {}
    for key, name in SKIES.items():
        im = cv2.imread(f'{SRC}/hdri/{name}_4k.hdr', cv2.IMREAD_UNCHANGED).astype(np.float32)
        h, w = im.shape[:2]
        lum = cv2.GaussianBlur(im.sum(2), (0, 0), 6)
        y, x = np.unravel_index(lum.argmax(), lum.shape)
        top = im[:h // 2]
        scale = 0.62 / np.percentile(top.mean(2), 62)
        top = top * scale
        low = top[int(h * 0.40):int(h * 0.495)].reshape(-1, 3)
        info[key] = {'u': round(float(x / w), 4), 'el': round(float(90 - y / h * 180), 1),
                     'horizon': [round(float(v), 3) for v in np.median(low, 0)[::-1]], 'zenith': [round(float(v), 3) for v in np.median(top[:h // 8].reshape(-1, 3), 0)[::-1]]}
        code = np.clip(top / RANGE, 0, 1) ** (1 / 2.2) * 255
        code += np.random.default_rng(1).uniform(-0.5, 0.5, code.shape)
        save('sky-' + key, np.clip(code, 0, 255).astype(np.uint8), 88)
    with open(os.path.join(OUT, 'skies.json'), 'w') as f:
        json.dump(info, f, indent=1)

def lum(name, size=1024, kind='Diffuse'):
    g = cv2.cvtColor(cv2.imread(f'{SRC}/tex/{name}_{kind}.jpg'), cv2.COLOR_BGR2GRAY).astype(np.float32)
    g = cv2.resize(g, (size, size), interpolation=cv2.INTER_AREA)
    pad = np.tile(g, (3, 3))  # take out the slow drift, so the tile does not show as a grid
    g = g - cv2.GaussianBlur(pad, (0, 0), size / 7)[size:2 * size, size:2 * size]
    return np.clip(128 + g * (38 / max(1e-3, g.std())), 0, 255)

def ground():
    save('ground', cv2.merge([lum('gravel_floor_02'), lum('leafy_grass'), lum('clean_asphalt')]).astype(np.uint8), 80)
    n = cv2.resize(cv2.imread(f'{SRC}/tex/asphalt_track_nor_gl.jpg'), (512, 512), interpolation=cv2.INTER_AREA)
    save('ground-n', cv2.merge([lum('concrete_wall_008', 512), n[:, :, 1].astype(np.float32), n[:, :, 2].astype(np.float32)]).astype(np.uint8), 84)

TREES = ['oak', 'maple', 'beech', 'birch', 'poplar', 'willow', 'umbrella', 'cypress', 'holm', 'olive',
         'gum', 'thorn', 'canopy', 'parana', 'bloom', 'sugi', 'fir', 'pine', 'palm', 'shrub']  # five to a row

def trees():
    col, nor = np.zeros((2048, 2560, 4), np.uint8), np.zeros((2048, 2560, 3), np.uint8)
    for k, t in enumerate(TREES):
        p = f'{REN}/trees/{t}_c.png'
        if not os.path.exists(p):
            print('missing', t); continue
        c = cv2.imread(p, cv2.IMREAD_UNCHANGED).astype(np.float32) / 255
        n = cv2.imread(f'{REN}/trees/{t}_n.png', cv2.IMREAD_UNCHANGED).astype(np.float32) / 255
        def down(im):  # premultiplied, so the edges do not pick up black
            a = im[:, :, 3:]
            q = cv2.resize(np.dstack([im[:, :, :3] * a, a]), (512, 512), interpolation=cv2.INTER_AREA)
            rgb, a = q[:, :, :3], q[:, :, 3]
            for s in (1, 2, 4, 8, 16, 32, 64):  # bleed colour outwards under the transparent pixels
                b, ba = cv2.GaussianBlur(rgb, (0, 0), s), cv2.GaussianBlur(a, (0, 0), s)
                fill = b / np.maximum(ba, 1e-5)[..., None]
                if s == 1: out = np.where(a[..., None] > 0.35, rgb / np.maximum(a, 1e-4)[..., None], 0); have = a > 0.35
                take = (~have) & (ba > 0.02)
                out[take] = fill[take]; have = have | take
            return out, a
        crgb, a = down(c); nrgb, _ = down(n)
        if t == 'pine': crgb[:370] *= np.array([0.92, 1.2, 0.93])  # the scan's needles are nearly brown; blue, green, red
        y, x = (k // 5) * 512, (k % 5) * 512
        col[y:y + 512, x:x + 512, :3] = np.clip(crgb * 255, 0, 255); col[y:y + 512, x:x + 512, 3] = np.clip(a * 1.15 * 255, 0, 255)
        nor[y:y + 512, x:x + 512] = np.clip(nrgb * 255, 0, 255)
    save('trees', col, 84); save('trees-n', nor, 78)

def facades():
    t = [cv2.resize(cv2.imread(f'{REN}/facade{k}.png'), (512, 512), interpolation=cv2.INTER_AREA) for k in range(8)]
    save('facades', np.hstack(t), 82)

def crowd():
    """Rows of spectators on their benches: 1024 x 256 covers 16 m by 4 rows."""
    random.seed(11); S = 4
    im = Image.new('RGB', (1024 * S // 2, 256 * S // 2), (74, 76, 80)); d = ImageDraw.Draw(im); W, H = im.size
    shirts = [(200, 36, 34), (236, 232, 224), (236, 196, 40), (30, 72, 160), (24, 120, 70), (30, 32, 38), (226, 120, 40), (150, 190, 220), (120, 30, 60), (90, 90, 96), (240, 240, 236), (196, 30, 34)]
    skin = [(224, 178, 146), (198, 146, 112), (150, 100, 72), (106, 70, 52), (236, 196, 170)]; hair = [(40, 28, 20), (80, 54, 30), (20, 18, 18), (150, 118, 70), (110, 106, 102)]
    for row in range(4):
        y0 = row * H // 4
        d.rectangle([0, y0, W, y0 + H // 4], fill=(66 + row * 3, 68 + row * 3, 72 + row * 3)); d.rectangle([0, y0 + H // 4 - 14, W, y0 + H // 4], fill=(128, 128, 126))
        n = 32
        for k in range(n):
            if random.random() < 0.08: continue
            x = (k + 0.5 + random.uniform(-0.18, 0.18)) * W / n; u = W / n / 40; b = y0 + H // 4 - 6; up = random.choice([0, 0, 0, 10, 16]) * u
            sh = random.choice(shirts); sh2 = tuple(int(c * 0.72) for c in sh)
            d.rounded_rectangle([x - 14 * u, b - 46 * u - up, x + 14 * u, b], 7 * u, fill=sh); d.rectangle([x + 5 * u, b - 40 * u - up, x + 14 * u, b], fill=sh2)
            if random.random() < 0.3:  # an arm in the air
                s = random.choice([-1, 1]); d.line([x + s * 12 * u, b - 40 * u - up, x + s * 19 * u, b - 74 * u - up], fill=random.choice(skin), width=int(6 * u))
                if random.random() < 0.5: d.rectangle([min(x + s * 19 * u, x + s * 40 * u), b - 92 * u - up, max(x + s * 19 * u, x + s * 40 * u), b - 76 * u - up], fill=random.choice(shirts))
            sk = random.choice(skin); d.ellipse([x - 9 * u, b - 68 * u - up, x + 9 * u, b - 46 * u - up], fill=sk)
            top = random.choice(hair) if random.random() < 0.55 else random.choice(shirts)
            d.pieslice([x - 10 * u, b - 71 * u - up, x + 10 * u, b - 48 * u - up], 180, 360, fill=top)
    save('crowd', cv2.cvtColor(np.array(im.resize((1024, 256), Image.LANCZOS)), cv2.COLOR_RGB2BGR), 84)

for job in ONLY:
    globals()[job]()
