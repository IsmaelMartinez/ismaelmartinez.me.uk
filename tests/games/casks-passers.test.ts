import { describe, expect, it } from 'vitest';
import { createPassers, ELBOWS, STRETCHES, type Street } from '../../src/games/casks/passers';
import { DRIPPING, PLACES, SPLASH } from '../../src/games/casks/places';

/** What nobody walks in front of or behind, with room for an umbrella: anybody with a name, and what there is to read. */
const KEPT: Record<Street, readonly (readonly [from: number, to: number])[]> = {
  harbour: (['fisher', 'captain', 'phone', 'sign', 'gull', 'booth', 'boots'] as const).map(spot => {
    const [x, , w] = PLACES.harbour[spot]!.box;
    return [x, x + w] as const;
  }),
  square: [
    ...(['pipes', 'hamish', 'nuria', 'tower', 'cat'] as const).flatMap(spot => {
      const box = PLACES.square[spot]?.box;
      return box ? [[box[0], box[0] + box[2]] as const] : [];
    }),
    // The one with the trumpet, and the fountain, and whoever has just been thrown into it.
    [250, 296],
    [SPLASH[0] - 60, SPLASH[0] + 60]
  ]
};
const STREETS = ['harbour', 'square'] as const;

describe('who goes by', () => {
  it('keeps clear of everybody with a name, of each other and of Paco', () => {
    for (const street of STREETS) {
      const walkers = createPassers();
      let seen = 0;
      const ends = STRETCHES[street];
      for (let n = 0; n < 9000; n++) {
        const clock = n / 30;
        // He wanders up and down the whole street, no faster than he walks.
        const paco = 850 + Math.sin(clock * 0.09) * 800;
        const them = walkers.step(street, clock, false, paco, false);
        for (const [i, { x }] of them.entries()) {
          seen++;
          for (const [from, to] of KEPT[street]) expect(x + ELBOWS <= from || x - ELBOWS >= to, `${street} ${x} by ${from}`).toBe(true);
          for (const other of them.slice(i + 1)) expect(Math.abs(other.x - x)).toBeGreaterThan(ELBOWS * 2);
        }
      }
      expect(seen, street).toBeGreaterThan(9000 * ends.length * 0.3);
    }
  });

  it('never walks into him where he stands', () => {
    for (const street of STREETS) {
      for (let paco = 0; paco < 1700; paco += 20) {
        const walkers = createPassers();
        for (let n = 0; n < 1200; n++) for (const { x } of walkers.step(street, n / 30, false, paco, false)) expect(Math.abs(x - paco), `${street} ${paco}`).toBeGreaterThan(44);
      }
    }
  });

  it('leaves the picture when something is on, and stays out of it', () => {
    for (const street of STREETS) {
      for (let from = 0; from < 300; from++) {
        const walkers = createPassers();
        for (let n = 0; n < from * 4; n++) walkers.step(street, n / 20, false, DRIPPING[0] + 200, false);
        for (let n = 0; n < 200; n++) {
          const them = walkers.step(street, from / 5 + n / 20, false, DRIPPING[0] + 200, true);
          if (n > 60) expect(them).toEqual([]);
        }
      }
    }
  });

  it('stands still for whoever asked for less motion', () => {
    const walkers = createPassers();
    expect(walkers.step('harbour', 1, true, 900, false)).toEqual(walkers.step('harbour', 7, true, 900, false));
    expect(walkers.step('harbour', 8, true, 900, true)).toEqual([]);
  });
});
