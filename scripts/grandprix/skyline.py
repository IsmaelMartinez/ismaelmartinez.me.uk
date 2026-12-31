"""
The hills on the horizon of each circuit: what stands up to be seen between four and a hundred and twenty kilometres away, out of the
public terrain tiles, as a few ridges one behind the other. It goes into the circuit's file in assets/land as `ridge`:
for each of BANDS and each of ROUND directions (clockwise from north) the distance in tens of metres and the height in
metres on the game's own levels, less what the curve of the Earth hides; nought and -999 where there is nothing.

    GP_CACHE=<dir> python3 scripts/grandprix/skyline.py [id ...]      `surroundings.py` does it as well
"""
import os, sys
import numpy as np
from scipy import ndimage as nd
import period, places

BANDS = [(4200, 7500), (7500, 14000), (14000, 30000), (30000, 125000)]
ROUND = 720


def ridges(name, head, data, heights):
    """`heights` is the one of `surroundings.py`: ground level at points east and north of the circuit."""
    n = head['farN']
    level = np.cumsum(data['far'].reshape(n, n).astype(int), axis=1) / 10
    at = np.arange(n) * head['farStep']
    X, Z = np.meshgrid(head['farX'] + at, head['farZ'] + at)
    lift = float(np.median(level - nd.gaussian_filter(heights(name, X, -Z, 11), 0.7)))
    mx, mz = head['farX'] + at[-1] / 2, head['farZ'] + at[-1] / 2
    turn = np.radians(np.arange(ROUND) * 360 / ROUND)
    out = np.zeros((len(BANDS), ROUND, 2), int)
    for k, (a, b) in enumerate(BANDS):
        r = np.geomspace(a, b, 420)[:, None]
        # Single cells that are far off their neighbours are faults of the survey and not hills.
        h = nd.median_filter(heights(name, mx + np.sin(turn) * r, -mz + np.cos(turn) * r, 11 if b < 20000 else 9), 3, mode='nearest')
        h = np.maximum(h, 0) + lift - r * r / 2 / 7.4e6
        eye = level[n // 2, n // 2]
        best = ((h - eye) / r).argmax(0)
        far, tall = r[best, 0], h[best, np.arange(ROUND)]
        seen = np.degrees(np.arctan((tall - eye) / far)) > 0.12
        out[k, :, 0] = np.where(seen, far / 10, 0)
        out[k, :, 1] = np.where(seen, tall, -999)
    data['ridge'] = out.ravel().astype(np.int16)
    up = np.degrees(np.arctan2(out[..., 1] - eye, np.maximum(out[..., 0], 1) * 10)) * (out[..., 0] > 0)
    return ' '.join(f'{b / 1000:.0f} km {u.max():.1f} deg at {u.argmax() * 360 // ROUND}' + (f' {o[u.argmax(), 1]:.0f} m' if u.max() else '') + ',' for (_, b), u, o in zip(BANDS, up, out))


if __name__ == '__main__':
    from surroundings import heights
    for name in sys.argv[1:] or places.IDS:
        head, data = period.read(name)
        was = os.path.getsize(os.path.join(period.LAND, name + '.bin'))
        said = ridges(name, head, data, heights)
        print(f'{name:12} {said} {period.write(name, head, data) - was:+d} bytes', flush=True)
