/**
 * The level the rivals race at. Three settings say where to start and how far it
 * may go; between those it follows the player, a little after every race, so that
 * a race is close for whoever is driving it. Pure and DOM-free.
 */
import { clamp } from '../engine/math';
import { POINTS, RIVAL_PACE, type Difficulty } from './race';

const REACH: Record<Difficulty, [number, number]> = { rookie: [0.48, 0.82], pro: [0.74, 0.95], ace: [0.87, 1.05] };

/** The level of each setting, and the one somebody first won at. */
export interface Form extends Record<Difficulty, number> {
  won?: Partial<Record<Difficulty, number>>;
}
export const newForm = (): Form => ({ ...RIVAL_PACE });

type Stored = Partial<Record<Difficulty | 'won', unknown>>;
/** A stored form, held to what each setting allows. */
export function sane(f: Stored): Form {
  const form = newForm();
  const won = (f.won ?? {}) as Partial<Record<Difficulty, unknown>>;
  for (const d of Object.keys(REACH) as Difficulty[]) {
    const [v, w] = [f[d], won[d]];
    if (typeof v === 'number' && Number.isFinite(v)) form[d] = clamp(v, ...REACH[d]);
    if (typeof w === 'number' && Number.isFinite(w)) (form.won ??= {})[d] = clamp(w, ...REACH[d]);
  }
  return form;
}

/** By how much every level was raised on 2026-12-28, when the owner went on winning at all of them. */
const NOTCH = 0.05;
/** What the rivals had found for a player before that, raised with the levels, so that nobody begins to look for it afresh. */
export const raised = (f: Stored): Form => sane(Object.fromEntries(Object.entries(f).map(([d, v]) => [d, typeof v === 'number' ? v + NOTCH : v])));

/** How fast the rivals learn from being beaten, and from a player who is left behind: they are quicker to catch up than to wait. */
const [CHASE, EASE] = [2, 1.3];
/**
 * After a race of `time` seconds. `gap` is by how many the player won it, or
 * minus how many they were behind the winner. A race won by a car's length or
 * lost by a few seconds is what is wanted, and changes nothing much. With `held` it may go up and not down.
 */
export function nextPace(d: Difficulty, pace: number, gap: number, time: number, held = false): number {
  const off = gap > 0 ? Math.max(0.6, gap - 1) : Math.min(0, gap + 5);
  // A lap goes roughly with the root of the grip, so twice the share of the time is the share of the pace.
  const step = clamp((off > 0 ? CHASE : EASE) * pace * (off / Math.max(60, time)), -0.05, 0.05);
  return clamp(pace + (held ? Math.max(0, step) : step), ...REACH[d]);
}
/**
 * Whether a race is no reason to let the rivals off, whatever the winner was ahead by: the named one was beaten (`foe` is their place),
 * the player was on the podium, or it was the water that beat them, which says nothing of the level. Somebody who won their duels from
 * eighth used to have the whole field slowed down for them after every one, as far as it goes. On easy a duel won out of the points is
 * not enough: whoever drives there is to be among the first before long, and beats their rival from the first race on.
 */
export const holds = (d: Difficulty, place: number, foe: number | null, soaked: boolean): boolean => soaked || place <= 3 || (foe !== null && place < foe && (d !== 'rookie' || place <= POINTS.length));

/** How far each level may come down again for somebody who has won at it: on easy as far as it goes. */
const KEPT: Record<Difficulty, number> = { rookie: 0, pro: 0.78, ace: 0.9 };
/** The form after a race. Whoever has won at a level finds the rivals no slower there again than where they were first beaten, or than what is `KEPT`.
 * `won` says so where the gap is not the one at the flag (`drivenGap`). */
export function learn(form: Form, d: Difficulty, gap: number, time: number, held: boolean, won = gap > 0): Form {
  const first = form.won?.[d] ?? (won ? form[d] : undefined);
  const next = nextPace(d, form[d], gap, time, held);
  return first === undefined ? { ...form, [d]: next } : { ...form, [d]: Math.max(next, Math.min(first, KEPT[d])), won: { ...form.won, [d]: first } };
}

/** What going without the stop that a race wanted costs, as a share of its time. */
const SKIPPED = 0.03;
/** The gap `nextPace` is to learn from. What was lost for want of a stop says nothing about the driving, so the rivals do not slow down for it. */
export const drivenGap = (gap: number, time: number, skipped: boolean): number => (skipped ? gap + SKIPPED * time : gap);

/** What the named rival finds in themselves from the first, and the most they ever do: shares of the grip. */
export const EDGE = 0.03;
const MOST = 0.12;
/** Seconds by which they may be beaten and still have been there all race. */
const THERE = 1.5;
/** How fast they come back at whoever left them behind, and let go of somebody they have beaten. */
const [ROUSED, SATED] = [2.2, 1];
/**
 * After a race in which the rival came in `by` seconds behind the player, or before them with less than nought. Whoever is chosen from the
 * field at large is as likely as not to be somewhere else in it all race, and then there is no duel. Only half of what they
 * found is left for whoever is named after them.
 */
export function nextEdge(edge: number, by: number, time: number, settled = false): number {
  const off = by - THERE;
  const now = clamp(edge + clamp(((off > 0 ? ROUSED : SATED) * off) / Math.max(60, time), -0.03, 0.03), 0, MOST);
  return settled ? (EDGE + now) / 2 : now;
}
