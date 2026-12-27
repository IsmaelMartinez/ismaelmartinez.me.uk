"""Trims rendered frames, packs them on one sheet and writes the module that says where each lies."""
import os
import numpy as np
from PIL import Image, ImageFilter


def edged(img, colour=(20, 18, 32), strength=0.9, width=1):
    """A thin dark line round a figure, so that it holds against whatever is behind it."""
    if not width: return img
    a = np.asarray(img).astype(float)
    alpha = Image.fromarray(a[..., 3].astype('uint8'))
    wide = np.asarray(alpha.filter(ImageFilter.MaxFilter(2 * width + 1)).filter(ImageFilter.GaussianBlur(0.6))).astype(float) / 255 * strength
    k = a[..., 3] / 255
    out = np.zeros_like(a)
    total = k + wide * (1 - k)
    for c in range(3): out[..., c] = (a[..., c] * k + colour[c] * wide * (1 - k)) / np.maximum(total, 1e-6)
    out[..., 3] = total * 255
    return Image.fromarray(out.clip(0, 255).round().astype('uint8'))


def pack(src, loops, image, module, origin, scale, about, script, extra='', wide=2048, line=1, quality=90, finish=None):
    """`loops` names lists of frames; `origin` is the pixel of a frame that goes on the figure's own spot."""
    cut, seen = [], {}
    for loop, names in loops.items():
        for i, name in enumerate(names):
            f = Image.open(os.path.join(src, name + '.png')).convert('RGBA')
            if finish: f = finish(f, name)
            f = edged(f, width=line)
            box = f.getchannel('A').point(lambda v: 255 if v > 6 else 0).getbbox()
            ox, oy = origin(name) if callable(origin) else origin
            cut.append([loop, i, f.crop(box), box[0] - ox, box[1] - oy])
    order = sorted(range(len(cut)), key=lambda k: -cut[k][2].height)
    x = y = row = 0; spots = {}
    for k in order:
        w, h = cut[k][2].size
        if x + w + 2 > wide: x, y, row = 0, y + row + 2, 0
        spots[k] = (x, y); x += w + 2; row = max(row, h)
    sheet = Image.new('RGBA', (wide, y + row))
    for k, (px, py) in spots.items(): sheet.paste(cut[k][2], (px, py))
    os.makedirs(os.path.dirname(image), exist_ok=True)
    sheet.save(image, quality=quality, method=6, alpha_quality=95)
    rows = {}
    for k, (loop, i, im, dx, dy) in enumerate(cut): rows.setdefault(loop, {})[i] = [*spots[k], *im.size, round(dx), round(dy)]
    body = ',\n'.join(f"  {n}: [{', '.join(str(r[i]) for i in sorted(r))}]" for n, r in rows.items())
    with open(module, 'w') as f:
        f.write(f"""/**
 * {about}, and where it lies on the sheet: x, y, width and height, then the
 * place of its corner from the figure's own spot, in pixels at {scale:g} to a unit.
 * Written by `{script}`; run that rather than editing this.
 */
import type {{ Cut }} from '../engine';

export const SHEET_SCALE = {scale:g};
{extra}export const FRAMES = {{
{body}
}} as const satisfies Record<string, readonly Cut[]>;
""")
    print(os.path.basename(image), sheet.size, os.path.getsize(image) // 1024, 'KB', flush=True)
