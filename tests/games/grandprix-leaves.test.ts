import { describe, expect, it } from 'vitest';
import { cover, sample } from '../../src/games/grandprix/gl/trees';

/** The cut-out of a leaf as the shader has it, run here: how much of a pixel is drawn for a cover, a leaf's size in it (`small`), the pixel's own lot and how far inside the crown it is. */
const run = (glsl: string) => {
  const body = glsl.replace(/diffuseColor\.a/g, 'a').replace(/\bfloat /g, 'var ').replace(/discard/g, 'return 0');
  const f = new Function('a', 'small', 'lot', 'deep', 'fwidth', 'smoothstep', 'mix', 'min', 'max', 'clamp', `${body}; return a;`);
  const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
  const step = (p: number, q: number, v: number): number => {
    const t = clamp((v - p) / (q - p), 0, 1);
    return t * t * (3 - 2 * t);
  };
  return (a: number, small: number, lot = 0.5, deep = 1): number => f(a, small, lot, deep, () => 0.3, step, (p: number, q: number, t: number) => p + (q - p) * t, Math.min, Math.max, clamp);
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

  it('are leaves at the edge of a crown, where the sky is meant to be seen between them: half covered is not covered', () => {
    const leaf = run(cover(4));
    // A twig some metres off, its leaves smaller than a pixel: once filled in it was one leaf as long as an arm.
    expect(leaf(0.35, 1, 0.5, 0.2)).toBeLessThan(0.4);
    expect(leaf(0.5, 1, 0.5, 0.2)).toBeLessThan(0.7);
    expect(leaf(0.75, 1, 0.5, 0.2)).toBeGreaterThan(0.94);
    // Deep inside the same twig is as good as shut.
    expect(leaf(0.35, 1, 0.5, 0.9)).toBeGreaterThan(0.75);
    expect(leaf(0.5, 1, 0.5, 0.9)).toBeGreaterThan(0.94);
  });

  it('glitter no more from within a crown than their outlines do: part of what is painted on a leaf comes from a softer picture, and never all of it', () => {
    const own = Number(/vec4 c = texture2D\(sprays, at, ([\d.]+)\)/.exec(sample(4))![1]);
    const [, softer, share] = /c\.rgb = mix\(c\.rgb, texture2D\(sprays, at, ([\d.]+)\)\.rgb, ([\d.]+)\);/.exec(sample(4))!.map(Number);
    // Below this Adelaide's gums shimmered a quarter more against the evening sky than they had with great leaves; above it they had great leaves again.
    expect(own).toBeGreaterThanOrEqual(1.2);
    expect(own).toBeLessThanOrEqual(1.5);
    expect(softer).toBeGreaterThan(own + 0.5);
    expect(share).toBeGreaterThanOrEqual(0.25);
    expect(share).toBeLessThanOrEqual(0.5);
    // Where there are no samples they are soft enough already, and one more read is one too many for a phone.
    expect(sample(0).match(/texture2D\(sprays,/g)).toHaveLength(1);
  });
});
