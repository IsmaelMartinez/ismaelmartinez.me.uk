/**
 * When to offer somebody other rivals. Whoever keeps winning easily is asked whether
 * they want the next level up, and whoever keeps coming in at the very back whether they want the one
 * below. It is only ever asked: nothing changes unless they say so. Pure and DOM-free.
 */
import { easier, harder } from './season';
import type { Difficulty } from './race';

/** What a race says about the level it was driven at. */
export type Sign = 'won' | 'last' | '';
export interface Rungs {
  level: Difficulty;
  /** The last few races at this level, the newest at the end. */
  signs: Sign[];
  /** An offer has been made here and was left alone. */
  asked: boolean;
}

/** Seconds a race has to be won by to have been an easy one at any rate. */
export const EASILY = 5;
/** Of how many races how many have to have been won like that. Medium is set so that a good driver wins one race in four or five there, and three in four was hardly ever seen. */
const NEED: Record<Difficulty, [number, number] | null> = { rookie: [2, 3], pro: [3, 8], ace: null };
/** And downwards: at the back is one of the last two places. Nobody has to be last a third time to have had enough. */
const BACK = 2;
const DOWN = [2, 3] as const;
/** And in a row, once the offer has been left alone. */
const AGAIN = 3;

export const freshRungs = (level: Difficulty): Rungs => ({ level, signs: [], asked: false });
/**
 * `wonBy` is seconds to the second car. A race won from rivals who have been `raised` above where the level begins counts whatever it was won by, since they
 * have long been made quicker so that it should be close. And so does a podium in the `best` car on the easiest level, where there is nothing left to win.
 */
export const signOf = (level: Difficulty, place: number, field: number, wonBy: number, raised: boolean, best: boolean): Sign =>
  (place === 1 && (wonBy > EASILY || raised)) || (level === 'rookie' && best && place <= 3) ? 'won' : place > field - BACK ? 'last' : '';

/** How many races are looked back on. */
export const REMEMBERED = 8;
/** A race more, and what to offer after it. Another level begins its own count. */
export function climb(was: Rungs, level: Difficulty, sign: Sign): { rungs: Rungs; offer: Difficulty | null } {
  const now = was.level === level ? was : freshRungs(level);
  const signs = [...now.signs, sign].slice(-REMEMBERED);
  const row = (q: Sign): boolean => signs.length >= AGAIN && signs.slice(-AGAIN).every(v => v === q);
  const need = NEED[level];
  const up = need !== null && sign === 'won' && (now.asked ? row('won') : signs.slice(-need[1]).filter(v => v === 'won').length >= need[0]);
  const down = level !== 'rookie' && sign === 'last' && (now.asked ? row('last') : signs.slice(-DOWN[1]).filter(v => v === 'last').length >= DOWN[0]);
  // The count begins again with every offer, taken or not.
  return up || down ? { rungs: { level, signs: [], asked: true }, offer: up ? harder(level) : easier(level) } : { rungs: { ...now, signs }, offer: null };
}
