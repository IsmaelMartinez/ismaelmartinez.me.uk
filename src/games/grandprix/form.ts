/**
 * The level the rivals race at. Three settings say where to start and how far it
 * may go; between those it follows the player, a little after every race, so that
 * a race is close for whoever is driving it. Pure and DOM-free.
 */
import { clamp } from '../engine/math';
import { RIVAL_PACE, type Difficulty } from './race';

const REACH: Record<Difficulty, [number, number]> = { rookie: [0.44, 0.78], pro: [0.68, 0.9], ace: [0.82, 1] };

export type Form = Record<Difficulty, number>;
export const newForm = (): Form => ({ ...RIVAL_PACE });

/** A stored form, held to what each setting allows. */
export const sane = (f: Partial<Record<Difficulty, unknown>>): Form =>
  Object.fromEntries(Object.entries(REACH).map(([d, [lo, hi]]) => {
    const v = f[d as Difficulty];
    return [d, typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : RIVAL_PACE[d as Difficulty]];
  })) as Form;

/**
 * After a race of `time` seconds. `gap` is by how many the player won it, or
 * minus how many they were behind the winner. A race won by a car's length or
 * lost by a few seconds is what is wanted, and changes nothing much.
 */
export function nextPace(d: Difficulty, pace: number, gap: number, time: number): number {
  const off = gap > 0 ? Math.max(0.6, gap - 1) : Math.min(0, gap + 5);
  // A lap goes roughly with the root of the grip, so twice the share of the time is the share of the pace.
  const step = clamp(1.3 * pace * (off / Math.max(60, time)), -0.05, 0.05);
  return clamp(pace + step, ...REACH[d]);
}

/** What going without the stop that a race wanted costs, as a share of its time. */
const SKIPPED = 0.03;
/** The gap `nextPace` is to learn from. What was lost for want of a stop says nothing about the driving, so the rivals do not slow down for it. */
export const drivenGap = (gap: number, time: number, skipped: boolean): number => (skipped ? gap + SKIPPED * time : gap);
