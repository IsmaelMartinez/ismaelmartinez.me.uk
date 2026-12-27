/** Medal times: a share over the perfect lap of the best car, so every circuit asks the same of the player. */
import { speedProfile, profileTime } from './car';
import { specFor } from './race';
import type { Track } from './track';
import type { CircuitId } from './circuits';

export type Medal = 'gold' | 'silver' | 'bronze';
/** In the rain every bend is caught rather than taken, so the gaps are that much wider. */
const WET_SLACK = 1.7;
export const MEDALS: readonly [Medal, number][] = [['gold', 1.045], ['silver', 1.09], ['bronze', 1.17]];

/** The car every time attack is driven in. */
export const TRIAL_TEAM = 'albion';

export function medalTimes(t: Track): Record<Medal, number> {
  const best = profileTime(t, speedProfile(t, specFor(TRIAL_TEAM, Boolean(t.def.wet))));
  const slack = t.def.wet ? WET_SLACK : 1;
  return Object.fromEntries(MEDALS.map(([m, f]) => [m, best * (1 + (f - 1) * slack)])) as Record<Medal, number>;
}

export const medalFor = (times: Record<Medal, number>, lap: number): Medal | null => MEDALS.find(([m]) => lap <= times[m])?.[0] ?? null;

/**
 * Seconds a visit to the pits takes with nothing in it to be done better, dry and wet: every press on its moment, by the test
 * driver in the car of the time attack. `grandprix-drill.test.ts` drives them again, and says so when a pit lane has moved.
 */
export const PERFECT: Record<CircuitId, readonly [number, number]> = {
  kyalami: [20.06, 21.19], mexico: [23.63, 25.6], interlagos: [21.97, 23.43], montmelo: [27.69, 30.58],
  imola: [20.52, 21.83], monaco: [20.74, 22.12], montreal: [20.93, 22.22], magnycours: [21.27, 22.91],
  silverstone: [21.45, 22.98], hockenheim: [20.2, 21.33], hungaroring: [21.23, 22.67], spa: [18.96, 20.1],
  monza: [23.26, 25.04], estoril: [22.73, 24.51], suzuka: [23.16, 24.78], adelaide: [20.05, 21.16]
};
/** Seconds over that for each medal. With the help on and nothing pressed it is over a second, and a stop missed by a metre two. */
const OVER: readonly [Medal, number][] = [['gold', 0.35], ['silver', 0.85], ['bronze', 1.6]];
export const drillTimes = (id: CircuitId, wet: boolean): Record<Medal, number> => Object.fromEntries(OVER.map(([m, o]) => [m, PERFECT[id][Number(wet)] + o])) as Record<Medal, number>;
