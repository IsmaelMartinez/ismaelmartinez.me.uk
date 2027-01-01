/** Every corner of every circuit, straightened: in a race and in qualifying, going across is no quicker than going round. */
import { describe, expect, it } from 'vitest';
import { best, CHORDS, ROAD } from './grandprix-cuts';
import { buildTrack } from '../../src/games/grandprix/track';
import { SEASON } from '../../src/games/grandprix/circuits';

/** Seconds that a wheel too far may be worth: what the rules let pass, and a hair of the sum. */
const LET = 0.35;
/** Where a wall stands at every bend. */
const WALLED = ['adelaide', 'monaco'];

describe('cutting a corner', () => {
  it.each(SEASON)('pays nowhere at %s', id => {
    const t = buildTrack(id);
    const paid: string[] = [];
    const lost: string[] = [];
    let cuts = 0;
    for (let q = 0; q < t.corners.length; q++) {
      for (const mode of ['race', 'quali'] as const) {
        const road = best(t, q, ROAD, { mode });
        if (!road) lost.push(`${mode} ${t.corners[q].apex * 2} m`);
        const cut = best(t, q, CHORDS, { mode }, r => r.off > 0.1);
        if (cut) cuts++;
        if (road && cut && road.time - cut.time > LET) paid.push(`${mode} ${t.corners[q].apex * 2} m: ${(road.time - cut.time).toFixed(2)} s`);
      }
    }
    // And it was asked: a run that is thrown away compares nothing. One bend a lap at the most is beyond this driver, and only between walls is there nowhere to cut.
    expect(new Set(lost.map(l => l.split(' ')[1])).size, String(lost)).toBeLessThanOrEqual(1);
    if (!WALLED.includes(id)) expect(cuts).toBeGreaterThan(8);
    expect(paid).toEqual([]);
  }, 120000);
});
