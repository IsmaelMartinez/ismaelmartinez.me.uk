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

/** A visit to the pits is timed against its own ground and its own way of doing it. */
type Times = Record<CircuitId, readonly [number, number]>;
/**
 * Seconds a visit to the pits takes with nothing in it to be done better, dry and wet: every press on its moment, by the test
 * driver in the car of the time attack. `grandprix-drill.test.ts` drives them again, and says so when a pit lane has moved.
 */
export const PERFECT: Times = {
  kyalami: [19.94, 21.28], mexico: [23.58, 27.14], interlagos: [21.89, 24.64], montmelo: [27.66, 31.62],
  imola: [20.45, 21.93], monaco: [20.68, 24.0], montreal: [20.92, 22.34], magnycours: [21.28, 22.96],
  silverstone: [21.47, 24.0], hockenheim: [20.12, 21.68], hungaroring: [21.2, 23.92], spa: [18.9, 20.2],
  monza: [23.26, 25.78], estoril: [22.69, 25.25], suzuka: [23.12, 26.16], adelaide: [19.97, 21.21]
};
/** The same for whoever leaves some of the braking to the car, which a thumb always does: it comes to the line and the box with more to spare. */
export const PERFECT_HELPED: Times = {
  kyalami: [20.63, 21.88], mexico: [24.54, 27.82], interlagos: [22.9, 25.32], montmelo: [28.75, 32.47],
  imola: [21.12, 22.47], monaco: [21.4, 24.62], montreal: [21.63, 22.93], magnycours: [21.99, 23.59],
  silverstone: [22.42, 24.69], hockenheim: [20.84, 22.23], hungaroring: [21.94, 24.53], spa: [19.55, 20.76],
  monza: [24.27, 26.45], estoril: [23.71, 25.89], suzuka: [24.11, 26.9], adelaide: [20.69, 21.78]
};
export const perfectVisit = (id: CircuitId, wet: boolean, helped = false): number => (helped ? PERFECT_HELPED : PERFECT)[id][Number(wet)];
/**
 * Seconds over that for each medal, by hand and with the help on, where there is less to lose. Whoever presses a quarter of a
 * second after the card lights up has gold in reach on any go, four tenths take a good few of them, and with six it is bronze.
 */
const OVER: readonly [Medal, number, number][] = [['gold', 0.2, 0.12], ['silver', 0.5, 0.4], ['bronze', 1.2, 1]];
export const drillTimes = (id: CircuitId, wet: boolean, helped = false): Record<Medal, number> => Object.fromEntries(OVER.map(([m, o, h]) => [m, perfectVisit(id, wet, helped) + (helped ? h : o)])) as Record<Medal, number>;
