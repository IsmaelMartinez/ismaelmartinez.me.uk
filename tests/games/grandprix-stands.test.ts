import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { frontage } from '../../src/games/grandprix/gl/build';
import { eased, facing, type Rib } from '../../src/games/grandprix/gl/around';
import { loadLand } from '../../src/games/grandprix/gl/land';
import { SEASON } from '../../src/games/grandprix/circuits';
import { buildTrack } from '../../src/games/grandprix/track';
import { seededRng } from '../../src/games/engine/math';

describe('the boards along the barriers', () => {
  it('never hangs two in one place, whoever asks and in whatever order', () => {
    const n = 500;
    const rng = seededRng(11);
    const vacant = frontage(n);
    const hung: { at: Set<number>; side: number; out: number; up: number; tall: number }[] = [];
    let refused = 0;
    for (let k = 0; k < 900; k++) {
      const [i, side, out, up, tall] = [Math.floor(rng() * n * 2) - n, rng() < 0.5 ? 1 : -1, rng() < 0.5 ? 0.35 : 4.12, rng() < 0.5 ? 0.98 : 2.4, 0.9] as [number, 1 | -1, number, number, number];
      if (vacant(i, 4, side, out, up, tall)) hung.push({ at: new Set([0, 1, 2, 3].map(e => (((i + e) % n) + n) % n)), side, out, up, tall });
      else refused++;
    }
    expect(refused).toBeGreaterThan(100);
    expect(hung.length).toBeGreaterThan(100);
    const clash = hung.flatMap((a, k) => hung.slice(k + 1).filter(b => a.side === b.side && a.out === b.out && a.up === b.up && [...a.at].some(q => b.at.has(q))));
    expect(clash).toHaveLength(0);
  });

  it('lets one hang over another, low in front of another and across the road from another, but not over its letters', () => {
    const vacant = frontage(100);
    expect(vacant(98, 4, 1, 0.35, 0.98, 0.9)).toBe(true);
    expect(vacant(0, 4, 1, 0.35, 0.98, 0.9)).toBe(false);
    expect(vacant(0, 4, 1, 0.35, 1.9, 0.9)).toBe(true);
    expect(vacant(0, 4, 1, 4.12, 0.98, 0.9)).toBe(false);
    expect(vacant(0, 4, 1, 4.12, 1.7, 0.45)).toBe(true);
    expect(vacant(0, 4, -1, 0.35, 0.98, 0.9)).toBe(true);
  });
});

describe('a stand from the map', () => {
  /** A quarter circle surveyed as maps are: a point every so often, none quite where it should be. */
  const surveyed = (): Rib[] => {
    const rng = seededRng(5);
    return Array.from({ length: 9 }, (_, k) => {
      const a = (k / 8) * (Math.PI / 2) + (k % 8 ? (rng() - 0.5) * 0.06 : 0);
      const [near, far] = [60 + (rng() - 0.5) * 2, 78 + (rng() - 0.5) * 3];
      return { a: [Math.cos(a) * near, Math.sin(a) * near], b: [Math.cos(a) * far, Math.sin(a) * far], y: 0 };
    });
  };
  /** The sharpest corner along its front, in radians. */
  const kink = (run: Rib[]): number => Math.max(...run.slice(2).map((p, k) => {
    const [u, v] = [[run[k], run[k + 1]], [run[k + 1], p]].map(([s, e]) => Math.atan2(e.a[1] - s.a[1], e.a[0] - s.a[0]));
    return Math.abs(Math.atan2(Math.sin(v - u), Math.cos(v - u)));
  }));

  it('is built on a curve rather than on the corners of its survey', () => {
    const raw = surveyed();
    const run = eased(raw, () => true);
    expect(run.length).toBeGreaterThan(raw.length);
    expect(kink(run)).toBeLessThan(kink(raw) / 2);
    const deep = run.map(p => Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1]));
    expect(Math.max(...deep) - Math.min(...deep)).toBeLessThan(3);
    for (const p of run) expect(Math.abs(Math.hypot(...(p.a as [number, number])) - 60)).toBeLessThan(2);
  });

  it('gives way where the road wants its front rows', () => {
    const free = (p: number[]): boolean => Math.hypot(p[0], p[1]) > 64;
    for (const p of eased(surveyed(), free)) expect(free(p.a)).toBe(true);
  });

  it('faces the road, at every circuit', async () => {
    vi.stubGlobal('fetch', (url: string) => Promise.resolve(new Response(readFileSync(`${process.cwd()}${url}`))));
    const wrong: string[] = [];
    let turned = 0;
    for (const id of SEASON) {
      const t = buildTrack(id);
      const off = (p: number[]): number => Math.min(...Array.from(t.x, (x, i) => Math.hypot(x - p[0], t.z[i] - p[1])));
      (await loadLand(id)).terraces.forEach((mapped, k) => {
        const s = facing(t, mapped);
        if (s !== mapped) turned++;
        const m = s.front.length >> 1;
        if (off(s.back[m]) < off(s.front[m]) - 2) wrong.push(`${id} ${k}`);
      });
    }
    vi.unstubAllGlobals();
    expect(wrong).toEqual([]);
    // The one at Hockenheim, and hardly another.
    expect(turned).toBeGreaterThan(0);
    expect(turned).toBeLessThan(12);
  }, 60000);
});
