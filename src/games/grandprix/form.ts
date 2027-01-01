/**
 * The level the rivals race at. Three settings say where to start and how far it
 * may go; between those it follows the player, a little after every race, so that
 * a race is close for whoever is driving it. Pure and DOM-free.
 */
import { clamp } from '../engine/math';
import { POINTS, RIVAL_PACE, type Difficulty } from './race';
import { TEAMS, type TeamId } from './teams';

/**
 * How far each may go. Hard used to stop at 0.85, where the tidiest hands there are were never on the podium in 64 races and quick ones came home in the last two in
 * four races of ten; at 0.8 they win one in sixteen and one in sixty. Whoever has won there meets them no slower for it (`KEPT`).
 */
const REACH: Record<Difficulty, [number, number]> = { rookie: [0.48, 0.82], pro: [0.7, 0.95], ace: [0.8, 1.05] };

/** The level of each setting, and the one somebody first won at. */
export interface Form extends Record<Difficulty, number> {
  won?: Partial<Record<Difficulty, number>>;
}
export const newForm = (): Form => ({ ...RIVAL_PACE });

/** Whoever comes up from the level below finds the next one this much quicker than they had that, and not where it begins for somebody who starts there. */
const STEP = 0.05;
/** And by this much at the least, or there is no order in them: in qualifying medium finds a little more for its one lap than hard does (`ONE_LAP`). */
const LEAST = 0.02;
const LEVELS: Difficulty[] = ['rookie', 'pro', 'ace'];
/**
 * The pace the rivals have at a level: what they found for this player, or, where they have yet to meet, what the levels beside it say of them.
 * None is ever slower than the one below it: hard comes down for whoever is left behind there, and medium, never raced, was then the quicker of the two.
 */
export function paceAt(form: Form, d: Difficulty): number {
  const met = (q?: Difficulty): q is Difficulty => q !== undefined && form[q] !== RIVAL_PACE[q];
  const [below, above] = [LEVELS[LEVELS.indexOf(d) - 1], LEVELS[LEVELS.indexOf(d) + 1]] as (Difficulty | undefined)[];
  let pace = form[d];
  if (!met(d) && met(below)) pace = clamp(form[below] + STEP, REACH[d][0], pace);
  if (!met(d) && met(above)) pace = clamp(form[above] - STEP, REACH[d][0], pace);
  return below ? Math.max(pace, paceAt(form, below) + LEAST) : pace;
}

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
/** Seconds behind the winner that are no race at all, and by how much the rivals may then be let off after it. */
const [FAR, MOST_DOWN] = [20, 0.12];
/**
 * After a race of `time` seconds. `gap` is by how many the player won it, or
 * minus how many they were behind the winner. A race won by a car's length or
 * lost by a few seconds is what is wanted, and changes nothing much. With `held` it may go up and not down. Somebody left `FAR` behind
 * who has never won here is met halfway at once: at the usual step the first three races of the clumsiest were all run at the very back.
 */
export function nextPace(d: Difficulty, pace: number, gap: number, time: number, held = false, won = true): number {
  const off = gap > 0 ? Math.max(0.6, gap - 1) : Math.min(0, gap + 5);
  // A lap goes roughly with the root of the grip, so twice the share of the time is the share of the pace.
  const step = clamp((off > 0 ? CHASE : EASE) * pace * (off / Math.max(60, time)), gap < -FAR && !won ? -MOST_DOWN : -0.05, 0.05);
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
  const now = paceAt(form, d);
  const first = form.won?.[d] ?? (won ? now : undefined);
  const next = nextPace(d, now, gap, time, held, first !== undefined);
  return first === undefined ? { ...form, [d]: next } : { ...form, [d]: Math.max(next, Math.min(first, KEPT[d])), won: { ...form.won, [d]: first } };
}

/** What going without the stop that a race wanted costs, as a share of its time. */
const SKIPPED = 0.03;
/** How much of what a good car is worth in a race counts as the car's doing. Twice as much, and medium was won more often than not by the second season. */
const GIVEN = 0.2;
/** And a race won counts as won by this share of its time, six seconds in three laps, whatever it says at the line: the second man closes up on a player who leads (`zealOf` in `race.ts`), and would hide how much there was in hand. More than any car is let off, so that the rivals always answer a win, however long the race. */
const IN_HAND = 0.025;
/**
 * The gap `nextPace` is to learn from. What was lost for want of a stop says nothing about the driving, so the rivals do not slow down for it.
 * Nor does what the `seat` was worth that somebody fought for all season: without that the rivals took back all there is to be had from a better car, and there was no title in it.
 */
export const drivenGap = (gap: number, time: number, skipped: boolean, seat?: TeamId): number =>
  (gap > 0 ? Math.max(gap, IN_HAND * time) : gap) + (skipped ? SKIPPED * time : 0) - (seat ? GIVEN * time * Math.max(0, TEAMS[seat].grip * Math.sqrt(TEAMS[seat].power) - 1) : 0);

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
