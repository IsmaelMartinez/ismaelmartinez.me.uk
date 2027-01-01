/** The ground as it is drawn, against the road and the verges that lie over it: no hillside comes in over a barrier. */
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { SEASON, type CircuitId } from '../../src/games/grandprix/circuits';
import { groundOf } from '../../src/games/grandprix/gl/ground';
import { loadLand } from '../../src/games/grandprix/gl/land';
import { facing } from '../../src/games/grandprix/gl/stands';
import { buildTrack, DS, groundY } from '../../src/games/grandprix/track';

beforeAll(() => vi.stubGlobal('fetch', (url: string) => Promise.resolve(new Response(readFileSync(`${process.cwd()}${url}`)))));

describe.each(SEASON)('the ground at %s', id => {
  it('stays below the road and both verges, as far as the walls, all the way round', async () => {
    const [t, mapped] = [buildTrack(id as CircuitId), await loadLand(id as CircuitId)];
    const ground = groundOf(t, { ...mapped, terraces: mapped.terraces.map(s => facing(t, s)) });
    const worst = { over: -Infinity, s: 0, d: 0 };
    for (let i = 0; i < t.n; i++) for (const side of [-1, 1]) {
      const wall = (side < 0 ? t.wallL : t.wallR)[i] - 0.3;
      for (let d = 0; d <= wall; d += 0.5) {
        const off = d * side;
        const over = ground.drawnAt(t.x[i] - t.tz[i] * off, t.z[i] + t.tx[i] * off) - 0.04 - groundY(t, i * DS, off);
        if (over > worst.over) Object.assign(worst, { over, s: i * DS, d: off });
      }
    }
    expect(worst.over, JSON.stringify(worst)).toBeLessThan(0.02);
  });
});
