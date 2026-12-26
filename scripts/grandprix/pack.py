"""Packs the raw art into the handful of WebP sheets the game loads.

Not in CI. Needs opencv, numpy and Pillow:

    python3 scripts/grandprix/pack.py <polyhaven dir> <renders dir>

<polyhaven dir> holds hdri/<name>_4k.hdr, bark/<name>.jpg and tex/<name>_<map>.jpg (all CC0);
<renders dir> holds what sprays.py and facades.py wrote.
"""
import json, os, random, sys
import cv2
import numpy as np
from PIL import Image, ImageDraw

SRC, REN = sys.argv[1:3]
ONLY = sys.argv[3].split(',') if len(sys.argv) > 3 else ['sky', 'ground', 'sprays', 'bark', 'facades']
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

SPRAYS = ['maple', 'maple2', 'oak', 'oak2', 'beech', 'beech2', 'birch', 'poplar', 'willow', 'holm', 'olive', 'gum',
          'thorn', 'canopy', 'bloom', 'cedar', 'fir', 'pine', 'umbrella', 'palm']  # five to a row, as TILES in grow.py
# How bright a leaf is in the light, whatever its photograph was: (luminance, tint of blue, green, red).
LEAF = {'maple': (.115, (.80, 1, .86)), 'maple2': (.115, (.80, 1, .92)), 'oak': (.095, (.80, 1, .88)), 'oak2': (.095, (.80, 1, .94)), 'beech': (.110, (.75, 1, .84)), 'beech2': (.105, (.75, 1, .90)),
        'birch': (.125, (.75, 1, .92)), 'poplar': (.110, (.85, 1, .90)), 'willow': (.130, (.85, 1, .92)), 'holm': (.070, (.95, 1, .92)), 'olive': (.140, (1.1, 1, .98)), 'gum': (.105, (1.1, 1, .98)), 'thorn': (.110, (.85, 1, .95)),
        'canopy': (.090, (.70, 1, .82)), 'bloom': (.0, (1, 1, 1)), 'cedar': (.060, (.80, 1, .85)), 'fir': (.050, (1.0, 1, .85)), 'pine': (.075, (1.0, 1, .95)), 'umbrella': (.090, (.85, 1, .92)), 'palm': (.105, (.80, 1, .95))}

def bled(im, size):
    """Smaller, premultiplied so the edges pick up no black, and with the colour carried outwards under the empty pixels."""
    a = im[:, :, 3:]; q = cv2.resize(np.dstack([im[:, :, :3] * a, a]), (size, size), interpolation=cv2.INTER_AREA); rgb, a = q[:, :, :3], q[:, :, 3]
    have = a > 0.3; out = np.where(have[..., None], rgb / np.maximum(a, 1e-4)[..., None], 0)
    for s in (1, 2, 4, 8, 16, 32, 64, 128):
        b, ba = cv2.GaussianBlur(rgb, (0, 0), s), cv2.GaussianBlur(a, (0, 0), s); take = (~have) & (ba > 0.02); out[take] = (b / np.maximum(ba, 1e-5)[..., None])[take]; have = have | take
    return out, a

def sprays():
    col, nor = np.zeros((2048, 2560, 4), np.uint8), np.zeros((2048, 2560, 3), np.uint8)
    for k, t in enumerate(SPRAYS):
        c, n = (cv2.imread(f'{REN}/{t}_{x}.png', cv2.IMREAD_UNCHANGED).astype(np.float32) / 255 for x in 'cn')
        rgb, a = bled(c, 512); nrgb, _ = bled(n, 512); solid = a > .8; lin = rgb ** 2.2
        want, tint = LEAF[t]; lum = (lin * [.07, .72, .21]).sum(2); gain = want / np.median(lum[solid]) if want else .105 / np.median(lum[solid])
        lin = np.clip(lin * gain, 0, 1); g = (lin * [.07, .72, .21]).sum(2, keepdims=True)
        lin = g + (lin - g) * .78  # a photograph of one leaf on a table is greener than a leaf on a tree
        lin = lin * tint; y, x = (k // 5) * 512, (k % 5) * 512
        col[y:y + 512, x:x + 512, :3] = np.clip(lin, 0, 1) ** (1 / 2.2) * 255; col[y:y + 512, x:x + 512, 3] = np.clip(a * 1.1, 0, 1) * 255; nor[y:y + 512, x:x + 512] = np.clip(nrgb, 0, 1) * 255
    save('sprays', col, 82); save('sprays-n', nor, 74)

def bark():
    """Four strips, each going round a trunk once and up it for ever: rough, smooth, birch, red."""
    def strip(name, tint, level):
        im = cv2.resize(cv2.imread(f'{SRC}/bark/{name}.jpg'), (512, 512), interpolation=cv2.INTER_AREA).astype(np.float32) / 255; im = im ** 2.2; g = im.mean(2, keepdims=True); im = (g + (im - g) * .6) * tint
        im = im - cv2.GaussianBlur(np.tile(im, (3, 3, 1)), (0, 0), 90)[512:1024, 512:1024] * .75; im = im - im.mean((0, 1)) + np.array(tint) * level
        return im
    birch = strip('bark_platanus', (1, 1, 1), .52) * .35 + .34; rng = np.random.default_rng(4)
    for _ in range(80):  # the black lips on its white skin
        y, x, w, h = rng.integers(512), rng.integers(512), int(rng.integers(12, 90)), int(rng.integers(2, 9))
        m = np.zeros((512, 512), np.float32); cv2.ellipse(m, (int(x), int(y)), (w // 2, h), 0, 0, 360, 1, -1); m = cv2.GaussianBlur(np.maximum(m, np.roll(m, 256, 1) * 0), (0, 0), 1.2); birch = birch * (1 - m[..., None] * .86)
    save('bark', (np.clip(np.hstack([strip('tree_bark_03', (.82, .92, 1), .105), strip('bark_brown_02', (.92, .97, 1), .17), birch, strip('pine_bark', (.62, .78, 1), .13)]), 0, 1) ** (1 / 2.2) * 255).astype(np.uint8), 80)

def facades():
    t = [cv2.resize(cv2.imread(f'{REN}/facade{k}.png'), (512, 512), interpolation=cv2.INTER_AREA) for k in range(8)]
    save('facades', np.hstack(t), 82)

for job in ONLY:
    globals()[job]()
