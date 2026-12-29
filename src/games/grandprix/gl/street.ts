/**
 * What a town has at the level of its pavements: the pavement itself, kerbed
 * and falling with the road, and a floor of shops under the flats, each bay
 * stepped to the pavement in front of it.
 */
import { wrap, type Track } from '../track';
import { beside, type Soup, type V3 } from './build';

const STONE: V3 = [0.4, 0.35, 0.275];
const PALE: V3 = [0.46, 0.415, 0.335];
const DARK: V3 = [0.022, 0.028, 0.034];
const CLOTH: V3[] = [[0.42, 0.045, 0.035], [0.03, 0.13, 0.08], [0.035, 0.07, 0.2], [0.55, 0.48, 0.36], [0.5, 0.2, 0.03]];
const FRAMES: V3[] = [[0.05, 0.07, 0.055], [0.09, 0.045, 0.025], [0.03, 0.03, 0.035], [0.35, 0.33, 0.29]];

/** Pavement from sample `from` to `to`, out from behind the barrier to `deep`. */
export function pavement(t: Track, soup: Soup, from: number, to: number, side: 1 | -1, deep: number): void {
  const N: V3 = [0, 1, 0];
  for (let i = from; i < to; i++) {
    const p = (e: number, out: number, up: number): V3 => beside(t, e, side, out, up);
    // Slabs, two and a kerb's worth to the width, a shade apart.
    const rows = [0.22, 0.42, (0.42 + deep) / 2, deep];
    for (let k = 0; k < 3; k++) {
      const v = k === 0 ? 1.12 : 0.92 + 0.1 * (((wrap(i, t.n) * 7 + k * 3) % 5) / 5);
      soup.quad(p(i, rows[k], 0.14), p(i + 1, rows[k], 0.14), p(i + 1, rows[k + 1], 0.14), p(i, rows[k + 1], 0.14), [0.25 * v, 0.236 * v, 0.21 * v], 0.85, 0, undefined, [N, N, N, N]);
    }
  }
}

/**
 * The street front of a building between two corners of the plan, `n` pointing
 * out of it. `pave` is the height of the pavement along it, `top` the foot of
 * the flats above. On a phone (`lite`) nothing on it is thinner than a dot of
 * the picture is for most of the street: awnings of one cloth, and no bars in
 * the windows.
 */
export function shops(soup: Soup, p: number[], q: number[], n: [number, number], pave: (f: number) => number, low: number, top: number, rng: () => number, lite = false): void {
  const long = Math.hypot(q[0] - p[0], q[1] - p[1]);
  const d = [(q[0] - p[0]) / long, (q[1] - p[1]) / long];
  const a = Math.atan2(d[1], d[0]);
  const at = (f: number, out: number, y: number): V3 => [p[0] + d[0] * f + n[0] * out, y, p[1] + d[1] * f + n[1] * out];
  const slab = (f: number, y: number, l: number, h: number, thick: number, c: V3, rough = 0.85, metal = 0): void => {
    const [x, , z] = at(f, thick / 2 - 0.02, 0);
    soup.box(x, y, z, a, l, h, thick, c, rough, metal, false);
  };
  slab(long / 2, low, long, top - low, 0.04, STONE);
  slab(long / 2, top - 0.28, long + 0.5, 0.3, 0.34, PALE);
  const bays = Math.max(2, Math.round(long / 4));
  const w = long / bays;
  const trade = rng();
  for (let b = 0; b <= bays; b++) slab(b * w, low, b % bays ? 0.55 : 0.8, top - 0.28 - low, 0.2, PALE);
  for (let b = 0; b < bays; b++) {
    const f = (b + 0.5) * w;
    const y = Math.max(pave((b * w) / long), pave(((b + 1) * w) / long));
    const h = Math.min(3, top - 0.9 - y);
    if (h < 1.9) continue;
    const open = w - 0.95;
    const kind = (trade * 5 + b * 0.37 + rng() * 0.6) % 1;
    const frame = FRAMES[Math.floor(rng() * FRAMES.length)];
    if (kind < 0.16) {
      // The way up to the flats, or a garage.
      slab(f, y, 1.9, h, 0.1, PALE);
      slab(f, y, 1.4, h - 0.3, 0.14, frame, 0.5);
      slab(f, y + h - 0.95, 1.2, 0.5, 0.17, DARK, 0.1, 0.4);
      slab(f, y - 0.1, 1.9, 0.18, 0.5, PALE);
      continue;
    }
    slab(f, y - 0.2, open, 0.62, 0.12, frame, 0.6);
    slab(f, y + 0.42, open, h - 0.42, 0.06, DARK, 0.07, 0.45);
    // What stands in the window, lit from inside.
    for (let g = 0; g < 3; g++) if (rng() < 0.75) {
      const c = CLOTH[Math.floor(rng() * CLOTH.length)];
      slab(f + (g - 1) * open * 0.3, y + 0.45, 0.35 + rng() * 0.4, 0.5 + rng() * 0.9, 0.07, [c[0] * 0.5 + 0.1, c[1] * 0.5 + 0.09, c[2] * 0.5 + 0.07], 0.35);
    }
    for (const e of lite ? [] : [-0.5, -0.17, 0.17, 0.5]) slab(f + e * (open - 0.08), y, 0.08, h, 0.13, frame, 0.5);
    if (!lite) slab(f, y + h - 0.72, open, 0.07, 0.13, frame, 0.5);
    const cloth = CLOTH[Math.floor(((trade * 31) % 1) * CLOTH.length)];
    slab(f, y + h, open + 0.2, 0.46, 0.16, kind < 0.6 ? cloth : frame, 0.55);
    slab(f, y + h + 0.16, open * (0.3 + 0.3 * rng()), 0.15, 0.18, [0.7, 0.64, 0.46], 0.4);
    if (kind > 0.42) {
      const [l, r] = [f - open / 2, f + open / 2];
      const [up, down] = [y + h - 0.02, y + h - 0.72];
      const strips = lite ? 1 : Math.max(4, Math.round(open / 0.45));
      for (let s = 0; s < strips; s++) {
        const c: V3 = kind > 0.72 && s % 2 ? [0.62, 0.59, 0.52] : cloth;
        const [x0, x1] = [l + ((r - l) * s) / strips, l + ((r - l) * (s + 1)) / strips];
        soup.quad(at(x0, 0.12, up), at(x1, 0.12, up), at(x1, 1.25, down), at(x0, 1.25, down), c, 0.95);
        soup.quad(at(x0, 1.25, down), at(x1, 1.25, down), at(x1, 1.25, down - 0.24), at(x0, 1.25, down - 0.24), c, 0.95);
      }
    }
  }
}

/** The pavement's height a fraction of the way along a front that runs with the road from `from` to `to`. */
export function fallOf(t: Track, from: number, to: number, side: 1 | -1, back: boolean): (f: number) => number {
  return f => {
    const s = back ? to - (to - from) * f : from + (to - from) * f;
    const i = Math.floor(s);
    const a = beside(t, i, side, 1, 0.14)[1];
    return a + (beside(t, i + 1, side, 1, 0.14)[1] - a) * (s - i);
  };
}
