/** The crowd on the grass is seen from the road, and a flat, bare place has banks thrown up beside its straights. */
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { beside } from '../../src/games/grandprix/gl/build';
import { loadLand } from '../../src/games/grandprix/gl/land';
import { mounds, raised, rowsAt } from '../../src/games/grandprix/gl/onlookers';
import { buildTrack } from '../../src/games/grandprix/track';

describe('the banks', () => {
  beforeAll(() => vi.stubGlobal('fetch', (url: string) => Promise.resolve(new Response(readFileSync(`${process.cwd()}${url}`)))));
  afterAll(() => vi.unstubAllGlobals());

  const t = buildTrack('silverstone');
  /** Ground that climbs `slope` metres a metre from the barrier's foot, on the right. */
  const climbing = (slope: number) => (x: number, z: number): number => {
    const i = t.nearest(x, z).i;
    const out = (z - t.z[i]) * t.tx[i] - (x - t.x[i]) * t.tz[i] - t.wallR[i];
    return t.wallYR[i] + Math.max(0, out) * slope;
  };

  it('seat nobody behind the boards on flat ground, and begin higher up a slope', () => {
    expect(rowsAt({ t, landAt: climbing(0), free: () => true }, 1, 6).every(q => !q.rows)).toBe(true);
    const landAt = climbing(0.25);
    const up = rowsAt({ t, landAt, free: () => true }, 1, 6);
    const seated = up.map((q, k) => ({ ...q, k })).filter(q => q.rows);
    expect(seated.length).toBeGreaterThan(up.length / 2);
    for (const { k, first } of seated) {
      const p = beside(t, k * 4, 1, first, 0);
      // The boards end 1.88 over the barrier's foot and shoulders are 0.8 over the ground.
      expect(landAt(p[0], p[2]) + 0.8).toBeGreaterThanOrEqual(p[1] + 1.88 - 0.01);
    }
  });

  it('are thrown up along Silverstone’s straights, high enough to be sat on', async () => {
    const out = mounds(t, await loadLand('silverstone'));
    const straight = out.filter(m => m.to - m.from > 60 && [...Array(m.to - m.from).keys()].every(k => Math.abs(t.k[m.from + k]) < 0.004));
    expect(straight.length).toBeGreaterThanOrEqual(2);
    for (const m of straight) expect(raised(m, t.n, Math.round((m.from + m.to) / 2), 15)).toBeGreaterThan(2);
  });
});
