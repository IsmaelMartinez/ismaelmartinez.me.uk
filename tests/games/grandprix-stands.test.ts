import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { frontage, Soup, type V3 } from '../../src/games/grandprix/gl/build';
import { behindThePits, eased, erect, facing, houseOf, type Frame, type Rib } from '../../src/games/grandprix/gl/stands';
import { loadLand } from '../../src/games/grandprix/gl/land';
import { CIRCUITS, SEASON } from '../../src/games/grandprix/circuits';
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

describe('the masts that a roof hangs from', () => {
  /** How thin the thinnest thing is that stands up into the sky over the roof, in metres, and how high the highest of them comes. */
  const over = (lite: boolean): { thin: number; high: number } => {
    const steel = new Soup();
    const quads: V3[][] = [];
    const quad = steel.quad.bind(steel);
    steel.quad = (a, b, c, d, ...rest) => {
      quads.push([a, b, c, d]);
      quad(a, b, c, d, ...rest);
    };
    const ribs = Array.from({ length: 5 }, (_, k): Frame => ({ a: [k * 6, 0], b: [k * 6, 18], y: 1.5, ga: 0, gb: 0 }));
    erect({ kind: 'mast', house: houseOf(CIRCUITS.suzuka), ribs, flip: false, rows: 20, rise: 9, full: 0.8, seed: 3, behind: true, wet: false, lite, soups: { people: new Soup(), steel, clad: new Soup(), boards: new Soup() }, ground: () => 0 });
    let [thin, high] = [Infinity, 0];
    for (const [a, b, c, d] of quads) {
      const top = Math.max(a[1], b[1], c[1], d[1]);
      // Whatever ends higher than the roof does.
      if (top < 19) continue;
      high = Math.max(high, top);
      const long = (u: number[], v: number[]): number => Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2]);
      thin = Math.min(thin, Math.max(long(a, b), long(c, d)), Math.max(long(b, c), long(d, a)));
    }
    return { thin, high };
  };
  it('are one plate each on a phone, wide enough for a dot of its picture, and have their rods only where those can be seen', () => {
    const [phone, full] = [over(true), over(false)];
    expect(phone.high).toBeCloseTo(full.high, 1);
    expect(phone.thin).toBeGreaterThan(0.5);
    expect(full.thin).toBeLessThan(0.15);
  });
});

describe('what is written along the edge of a roof', () => {
  it('comes from the sheet of boards, before the start line as well', () => {
    const boards = new Soup();
    const uvs: number[] = [];
    const quad = boards.quad.bind(boards);
    boards.quad = (...all) => {
      uvs.push(...(all[7] ?? []));
      quad(...all);
    };
    const ribs = Array.from({ length: 20 }, (_, k): Frame => ({ a: [k * 6, 0], b: [k * 6, 18], y: 1.5, ga: 0, gb: 0 }));
    for (const seed of [-90, -47, 3]) erect({ kind: 'slab', house: houseOf(CIRCUITS.suzuka), ribs, flip: false, rows: 20, rise: 9, full: 0.8, seed, from: seed * 2, behind: true, wet: false, lite: false, soups: { people: new Soup(), steel: new Soup(), clad: new Soup(), boards }, ground: () => 0 });
    expect(uvs.length).toBeGreaterThan(40);
    expect(Math.min(...uvs)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...uvs)).toBeLessThanOrEqual(1);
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
    const hidden: string[] = [];
    for (const id of SEASON) {
      const t = buildTrack(id);
      const off = (p: number[]): number => Math.min(...Array.from(t.x, (x, i) => Math.hypot(x - p[0], t.z[i] - p[1])));
      (await loadLand(id)).terraces.forEach((mapped, k) => {
        const s = facing(t, mapped);
        if (s !== mapped) turned++;
        if (behindThePits(t, s.front.map((a, q) => ({ a, b: s.back[q], y: 0 })))) hidden.push(id);
        const m = s.front.length >> 1;
        if (off(s.back[m]) < off(s.front[m]) - 2) wrong.push(`${id} ${k}`);
      });
    }
    vi.unstubAllGlobals();
    expect(wrong).toEqual([]);
    // Spa's old terrace over the pits is the one that the garages stand in front of; nobody builds seats nobody sees.
    expect(hidden).toEqual(['spa']);
    // The one at Hockenheim, and hardly another.
    expect(turned).toBeGreaterThan(0);
    expect(turned).toBeLessThan(12);
  }, 60000);
});
