import { describe, expect, it } from 'vitest';
import { createSession, tickSession } from '../../src/games/grandprix/race';
import { entriesOf, newCareer } from '../../src/games/grandprix/season';
import { buildTrack } from '../../src/games/grandprix/track';
import { lineDriver } from './grandprix-policies';

describe('where the slip roads meet the circuit', () => {
  it.each([['silverstone', 3], ['silverstone', 7], ['interlagos', 3], ['interlagos', 11], ['imola', 19], ['mexico', 11], ['monza', 7]] as const)('nobody on the road at %s is stopped dead by somebody going in or coming out, seed %i', (id, seed) => {
    const s = createSession(buildTrack(id, id === 'interlagos'), { mode: 'race', laps: 3, entries: entriesOf(newCareer()), difficulty: 'pro', seed, toll: 'damage' });
    const driver = lineDriver();
    let worst = 0;
    let stops = 0;
    // Speed lost by each in a twelfth of a second, which is a braking as long as it is less than any brakes can do.
    const was = s.cars.map(() => Array<number>(10).fill(0));
    for (let k = 0; k < 120 * 480 && s.phase !== 'done'; k++) {
      s.cars.forEach((c, i) => (was[i][k % 10] = c.vx));
      const out = s.cars.map(c => !c.pit);
      for (const e of tickSession(s, driver(s), 1 / 120)) if (e.type === 'pit' && e.phase === 'stop') stops++;
      s.cars.forEach((c, i) => {
        if (i !== s.player && out[i] && !c.pit && s.cars.some(o => o.pit && Math.hypot(o.x - c.x, o.z - c.z) < 8)) worst = Math.max(worst, was[i][(k + 1) % 10] - c.vx);
      });
    }
    expect(s.phase).toBe('done');
    expect(stops).toBeGreaterThan(3);
    expect(worst).toBeLessThan(7);
  });
});
