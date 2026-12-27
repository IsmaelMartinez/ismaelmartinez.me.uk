/** Medal times: a share over the perfect lap of the best car, so every circuit asks the same of the player. */
import { speedProfile, profileTime } from './car';
import { specFor } from './race';
import type { Track } from './track';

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
