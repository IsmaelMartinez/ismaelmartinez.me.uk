/**
 * How the wind behaves on each level. A round opens on a wind of its own and
 * every turn moves it from there, so what a player learned from one shot still
 * helps with the next. On veteran it teaches nothing: every turn blows
 * afresh. One draw a turn on every level, since the match's draws are shared.
 */
import type { Difficulty } from './ai';
import { clamp } from '../engine/math';

/** `most` is the strongest it blows, `drift` the most it changes from one turn to the next. */
export const WINDS: Record<Difficulty, { most: number; drift: number | null }> = {
  rookie: { most: 14, drift: 3 },
  gunner: { most: 34, drift: 12 },
  veteran: { most: 50, drift: null }
};

const either = (random: () => number, most: number): number => Math.round((random() * 2 - 1) * most);

export const openingWind = (level: Difficulty, random: () => number): number => either(random, WINDS[level].most);

export function nextWind(level: Difficulty, wind: number, random: () => number): number {
  const { most, drift } = WINDS[level];
  return drift === null ? either(random, most) : clamp(wind + either(random, drift), -most, most);
}
