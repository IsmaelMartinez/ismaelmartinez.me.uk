/**
 * The team's board at the pit wall, as in 1992: what it says to whoever comes down the pits' straight, and when it is up. Pure, for `gl/crew.ts`,
 * whose man holds it, and for the tests. In a box's own metres, like the paddock: `x` ahead of its middle, `o` beyond the wall, `up` from the ground.
 */
import type { Sky } from './circuits';
import { boxAt, fromLine, sideOf } from './pits';
import type { Racer } from './race';
import type { Track } from './track';
import { TEAMS } from './teams';
import { clamp } from '../engine/math';

/**
 * Where it is held: its middle, half as wide and as tall as it is, how far round it is turned from square on to the road towards whoever is on
 * that, and how high its foot is when it is up, which is over the net on the wall, a car in the lane and the teams' stands behind it.
 */
export const SIGNAL = { x: -2.7, o: 0.86, half: 0.85, tall: 2.05, turn: 0.35, up: 2.1, down: 0.12 } as const;
/**
 * How many times its own size it is drawn, from its foot up and to both sides, `far` metres from an eye whose lens is `focal` long (half a picture
 * high): at its real size its figures are a few pixels high until it is nearly passed, and off the side of an upright phone before they can be read.
 * So it fills as much of the picture from some ninety metres off as it does where it is its own size, and there is a second to read it in. Over
 * everybody's head all the while, and `over` metres nearer the road for every size more, clear of the other teams' stands where the straight bends. The board's own shader does the same (`gl/signal.ts`).
 */
export const GROWS = { from: 21.5, most: 3.4, over: 0.3 } as const;
export const grown = (far: number, focal: number): number => clamp(far / focal / GROWS.from, 1, GROWS.most);
/** How bright its paint is under each sky, since it is lit by nothing: no brighter than what stands round it, or it glows. */
export const PAINT: Record<Sky, number> = { day: 1, gold: 0.82, soft: 0.8, rain: 0.42, dusk: 0.55 };
/** A letter is this much as wide as a figure, which is what there is to read. */
export const LETTER = 0.62;
/** Metres before the box that it goes up, and seconds that takes; it is down again sooner than that. */
export const SHOWN = 250;
const [UP, DOWN] = [0.5, 0.35];

/** What it says: the place and the laps still to go from the line on, or to come in. */
export type Word = { box: true } | { box: false; place: number; togo: number };

/** Metres the car still has to the box of its own team, on the way it is going. */
const ahead = (t: Track, c: Racer): number => {
  const u = boxAt(TEAMS[c.entry.team].rank) - fromLine(t, c.place.s);
  return ((u % t.length) + t.length) % t.length;
};

/** How many laps this car's race has: once anybody has the flag, everybody's ends as they next cross the line. Nought where there is no race. */
export const lapsFor = (cars: Racer[], player: number, laps: number): number => (laps && cars.some(c => c.finished) ? Math.min(laps, cars[player].lap + 1) : laps);
/** What there is to say to it just now: nothing on the first few hundred metres of a race, in the last lap, in the lane or once it is over. */
export function wordFor(t: Track, c: Racer, laps: number): Word | null {
  if (!laps || c.finished || c.pit || c.dist < t.length / 2 || ahead(t, c) > SHOWN || sideOf(t, fromLine(t, c.place.s), c.place.d) === 'pits') return null;
  const togo = laps - c.lap - (fromLine(t, c.place.s) < 0 ? 1 : 0);
  if (togo < 1) return null;
  return c.boxing ? { box: true } : { box: false, place: c.position, togo };
}

/** The board from one moment to the next: how far up it is, 0 to 1, and what is on it, which nobody changes while it is up. */
export function createSignal(): { up: number; word: Word | null; step(t: Track, c: Racer, laps: number, dt: number): void } {
  const it = {
    up: 0,
    word: null as Word | null,
    step(t: Track, c: Racer, laps: number, dt: number): void {
      const now = wordFor(t, c, laps);
      // To come in is news, and turned round for it.
      if (now && (!it.word || !it.up || (now.box !== it.word.box && ahead(t, c) > 120))) it.word = now;
      it.up = clamp(it.up + (now ? dt / UP : -dt / DOWN), 0, 1);
    }
  };
  return it;
}

/** The two lines of it, a sign to a place: three to a line where a figure has two. */
export const linesOf = (w: Word): [string, string] => (w.box ? ['BOX', '>'] : [`P${w.place}`, `L${w.togo}`]);
