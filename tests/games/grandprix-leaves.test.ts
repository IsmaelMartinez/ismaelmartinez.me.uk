import { describe, expect, it } from 'vitest';
import { cover } from '../../src/games/grandprix/gl/trees';

/** The cut-out of a leaf as the shader has it, run here: how much of a pixel is drawn for a cover, a leaf's size in it (`small`) and the pixel's own lot. */
const run = (glsl: string) => {
  const body = glsl.replace(/diffuseColor\.a/g, 'a').replace(/\bfloat /g, 'var ').replace(/discard/g, 'return 0');
  const f = new Function('a', 'small', 'lot', 'fwidth', 'smoothstep', 'mix', 'min', 'max', 'clamp', `${body}; return a;`);
  const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
  const step = (p: number, q: number, v: number): number => {
    const t = clamp((v - p) / (q - p), 0, 1);
    return t * t * (3 - 2 * t);
  };
  return (a: number, small: number, lot = 0.5): number => f(a, small, lot, () => 0.3, step, (p: number, q: number, t: number) => p + (q - p) * t, Math.min, Math.max, clamp);
};
const covers = Array.from({ length: 21 }, (_, k) => k / 20);
const LOTS = [0, 0.3, 0.6, 0.99];

describe('the leaves of a tree', () => {
  it('are there or not by their cover alone where a pixel has no samples, or a wood sparkles', () => {
    const near = run(cover(0));
    for (const small of [0, 0.5, 1]) for (const a of covers) expect(new Set(LOTS.map(lot => near(a, small, lot))).size).toBe(1);
    // Those of a photograph are all smaller than a pixel, and are still dealt out.
    const shot = run(cover(0, true));
    expect(covers.some(a => new Set(LOTS.map(lot => shot(a, 1, lot))).size > 1)).toBe(true);
  });

  it('leave no pinhole of sky in a crown where it has: three quarters covered is as good as covered', () => {
    const leaf = run(cover(4));
    for (const small of [0, 1]) {
      const at = covers.map(a => leaf(a, small));
      expect(at.every((v, k) => !k || v >= at[k - 1])).toBe(true);
      expect(at[0]).toBe(0);
    }
    // Four samples: anything over 7/8 lights them all.
    expect(leaf(0.75 / 1.35, 1)).toBeGreaterThan(0.94);
    expect(leaf(0.1, 1)).toBeLessThan(0.25);
    for (const a of covers) expect(new Set(LOTS.map(lot => leaf(a, 1, lot))).size).toBe(1);
  });
});
