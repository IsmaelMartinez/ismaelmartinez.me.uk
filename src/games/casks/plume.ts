/** Smoke, the same wherever it comes from: a ragged ribbon that the light is on top of, that leans with the wind and comes to bits at the far end. */
import { hash01 } from '../engine';
import { slab, type Ctx } from './pixels';

export interface Plume {
  /** Where it comes out, and where it has gone to nothing, in units. */
  x: number;
  y: number;
  toX: number;
  toY: number;
  /** How thick it is at its thickest. */
  thick: number;
  /** In the light, out of it, and the edge of it underneath. */
  tones: readonly [string, string, string];
  /** Units a second. */
  speed: number;
  seed: number;
}

/** How wide of the straight way it goes, at so far along and at a time. */
const sway = (u: number, k: number, seed: number): number => (Math.sin(u * 0.09 + seed) + Math.sin(u * 0.041 + seed * 2)) * (0.6 + k * 1.6);

/**
 * A pixel's worth of it at a time, along whichever way it is longer. What it is
 * made of goes along with it, so that it travels and never boils.
 */
export function plume(ctx: Ctx, t: number, { x, y, toX, toY, thick, tones, speed, seed }: Plume): void {
  const [dx, dy] = [(toX - x) / 2, (toY - y) / 2];
  const flat = Math.abs(dx) > Math.abs(dy);
  const long = Math.round(Math.abs(flat ? dx : dy));
  const way = Math.sign(flat ? dx : dy);
  const gone = Math.floor((t * speed) / 2);
  for (let i = 0; i < long; i++) {
    const k = i / long;
    // Which bit of smoke this is, wherever it has got to.
    const u = i - gone;
    const [clump, mid, bit] = [hash01(Math.floor(u / 7), seed), hash01(Math.floor((u + 3) / 4), seed + 1), hash01(u, seed + 2)];
    // It opens out quickly, and thins for the rest of the way; towards the end there is more and more of nothing.
    const left = k > 0.45 ? (clump * 0.6 + mid * 0.4 - (k - 0.45) * 1.4) * 5 : 1;
    if (left < 0) {
      if (bit > 0.84 && k < 0.95) speck(ctx, tones[0], i, (mid - 0.5) * 6 + sway(u, k, seed));
      continue;
    }
    const full = (thick / 4) * Math.min(1, 0.4 + k * 5) * (1 - k * 0.72) * Math.min(1, 0.3 + left);
    const across = sway(u, k, seed);
    const [over, under] = [Math.max(0.5, full * (0.6 + clump * 0.55 + mid * 0.25)), Math.max(0.5, full * (0.65 + mid * 0.5))];
    const [top, bottom] = [Math.round(across - over), Math.round(across + under)];
    const most = Math.max(1, bottom - top);
    const lit = Math.max(1, Math.round(most * (0.42 + clump * 0.2)));
    const edge = most > 9 ? 2 + Math.round(mid * 3) : most > 2 ? 1 + Math.round(mid * 0.7) : 0;
    band(ctx, tones[1], i, top, most);
    band(ctx, tones[0], i, top, lit);
    if (edge) band(ctx, tones[2], i, top + most - edge, edge);
  }

  /** Across it at `i`, from `from`, for `n`; the light is above, or to the left of what goes straight up. */
  function band(c: Ctx, color: string, i: number, from: number, n: number): void {
    const at = long ? i / long : 0;
    if (flat) slab(c, color, x + way * i * 2, y + Math.round(dy * at + from) * 2, 2, n * 2);
    else slab(c, color, x + Math.round(dx * at + from) * 2, y + way * i * 2, n * 2, 2);
  }
  function speck(c: Ctx, color: string, i: number, off: number): void {
    band(c, color, i, Math.round(off), 1);
  }
}
