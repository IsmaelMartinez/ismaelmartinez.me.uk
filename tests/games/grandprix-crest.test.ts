/**
 * Over a brow. The profile everybody is judged against and the car the player drives have to agree on what it costs, or
 * whoever brakes where the profile says goes off, as they did at Estoril's first corner on every lap.
 */
import { describe, it, expect } from 'vitest';
import { lateralGrip, newBody, newFooting, stepBody, BASE } from '../../src/games/grandprix/car';
import { TRIAL_TEAM } from '../../src/games/grandprix/medals';
import { createSession, tickSession } from '../../src/games/grandprix/race';
import { PLAYER } from '../../src/games/grandprix/teams';
import { buildTrack } from '../../src/games/grandprix/track';
import { keyboardDriver, lineDriver } from './grandprix-policies';

/** What the tyres push sideways, with the wheel hard over at `v`, on a road that bends up or down by `dip`. */
function pull(v: number, dip: number): number {
  const b = newBody();
  [b.vx, b.steer] = [v, 1];
  // Long enough a step that what is eased towards is reached.
  stepBody(b, BASE, { steer: 1, throttle: 0, brake: 0, boost: false }, { ...newFooting(), dip }, false, 1 / 14);
  return b.ay;
}

describe('a crest', () => {
  it('takes from the car what it takes from the profile, and not a share of what the wings press down', () => {
    const [v, dip] = [80, -0.001];
    expect(pull(v, dip) / pull(v, 0)).toBeCloseTo(1 + (1.2 * dip * v * v) / lateralGrip(BASE, v), 5);
  });

  it('is never kinder for being sharper', () => {
    for (const v of [40, 60, 80]) {
      let was = Infinity;
      for (let dip = 0; dip >= -0.003; dip -= 0.00002) {
        const now = pull(v, dip) / pull(v, 0);
        expect(now, `at ${v} m/s over ${dip}`).toBeLessThan(was + 1e-9);
        was = now;
      }
    }
  });

  it('is felt as it was where the road only rises gently', () => {
    const [v, dip] = [80, -0.0001];
    expect(pull(v, dip) / pull(v, 0)).toBeCloseTo(1 + (dip * v * v) / 9.81, 5);
  });

  it('leaves a dip to press with the whole weight, as it did', () => {
    expect(pull(40, 0.001) / pull(40, 0)).toBeCloseTo(1 + (0.001 * 40 * 40) / 9.81, 5);
  });
});

describe('Estoril\'s first corner', () => {
  it.each([
    ['a driver on the line', () => lineDriver(0.97, true)],
    ['a driver at a keyboard', () => keyboardDriver({ lag: 0.13, tap: 0.07, pace: 0.92, hold: 0.45, seed: 5 })]
  ])('is got round by %s braking where the profile says', (_, hands) => {
    const t = buildTrack('estoril');
    const s = createSession(t, { mode: 'trial', laps: 99, entries: [{ driver: PLAYER, team: TRIAL_TEAM, player: true }], difficulty: 'rookie', seed: 5 });
    const drive = hands();
    let [laps, furthest] = [0, 0];
    for (let k = 0; k < 120 * 400 && laps < 3; k++) {
      for (const e of tickSession(s, drive(s), 1 / 120)) if (e.type === 'lap') laps++;
      const { s: at, d } = s.cars[s.player].place;
      if (at > 750 && at < 1100) furthest = Math.max(furthest, Math.abs(d) - t.half);
    }
    expect(laps).toBe(3);
    // Past this the lap is thrown out.
    expect(furthest).toBeLessThan(1.64);
  });
});
