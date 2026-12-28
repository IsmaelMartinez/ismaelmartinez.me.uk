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
  kyalami: [19.94, 21.22], mexico: [23.58, 25.56], interlagos: [21.89, 23.38], montmelo: [27.65, 30.5],
  imola: [20.45, 21.83], monaco: [20.68, 22.12], montreal: [20.92, 22.22], magnycours: [21.28, 22.9],
  silverstone: [21.39, 22.95], hockenheim: [20.12, 21.34], hungaroring: [21.2, 22.67], spa: [18.9, 20.12],
  monza: [23.2, 24.97], estoril: [22.69, 24.46], suzuka: [23.12, 24.71], adelaide: [19.97, 21.14]
};
/** The same for whoever leaves some of the braking to the car, which a thumb always does: it comes to the line and the box with more to spare. */
export const PERFECT_HELPED: Times = {
  kyalami: [20.63, 21.79], mexico: [24.53, 26.39], interlagos: [22.89, 24.31], montmelo: [28.75, 31.63],
  imola: [21.12, 22.35], monaco: [21.41, 22.72], montreal: [21.63, 22.79], magnycours: [22.0, 23.48],
  silverstone: [22.43, 23.93], hockenheim: [20.84, 21.91], hungaroring: [21.94, 23.28], spa: [19.55, 20.66],
  monza: [24.27, 25.96], estoril: [23.71, 25.39], suzuka: [24.11, 25.73], adelaide: [20.69, 21.73]
};
export const perfectVisit = (id: CircuitId, wet: boolean, helped = false): number => (helped ? PERFECT_HELPED : PERFECT)[id][Number(wet)];
/**
 * Seconds over that for each medal, by hand and with the help on, where there is less to lose. Whoever presses a quarter of a
 * second after the card lights up has gold in reach on any go, four tenths take a good few of them, and with six it is bronze.
 */
const OVER: readonly [Medal, number, number][] = [['gold', 0.2, 0.12], ['silver', 0.5, 0.4], ['bronze', 1.2, 1]];
export const drillTimes = (id: CircuitId, wet: boolean, helped = false): Record<Medal, number> => Object.fromEntries(OVER.map(([m, o, h]) => [m, perfectVisit(id, wet, helped) + (helped ? h : o)])) as Record<Medal, number>;
