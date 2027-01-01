/** Whole races by people who mean no harm, at every circuit: they are asked for next to nothing. */
import { describe, expect, it } from 'vitest';
import { createSession, tickSession } from '../../src/games/grandprix/race';
import { buildTrack } from '../../src/games/grandprix/track';
import { SEASON } from '../../src/games/grandprix/circuits';
import { entriesOf, newCareer } from '../../src/games/grandprix/season';
import { handsOf } from '../../scripts/grandprix/careers/hands';
import { lineDriver } from './grandprix-policies';

/** A tidy driver, and the quick, late, thumbing and beginning hands of the careers. */
const DRIVERS = ['line', 'sharp', 'keys', 'thumb', 'beginner'] as const;
/** Charges that are let pass in sixteen races: a wheel well over, now and then, that did save something. */
const MOST = 2;

describe('honest driving', () => {
  it.each(DRIVERS)('is hardly ever charged: %s', name => {
    const charged: string[] = [];
    for (const id of SEASON) {
      const s = createSession(buildTrack(id), { mode: 'race', laps: 3, entries: entriesOf(newCareer()), difficulty: 'pro', seed: 3 });
      const hands = name === 'line' ? lineDriver(0.97) : handsOf(name, 3, 0, 0);
      for (let k = 0; k < 120 * 900 && s.phase !== 'done'; k++) {
        for (const e of tickSession(s, hands(s), 1 / 120)) if (e.type === 'cut') charged.push(`${id} ${e.cost.toFixed(2)}`);
      }
      expect(s.phase, id).toBe('done');
    }
    expect(charged.length, charged.join(', ')).toBeLessThanOrEqual(MOST);
  }, 240000);
});
