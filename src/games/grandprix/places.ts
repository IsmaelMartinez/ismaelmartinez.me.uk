/**
 * When a change of place is worth lighting the figure up for. In a pack it changes several times a corner, so one has to have
 * stood for a moment first. No word is said of any of them: the figure is there to be read.
 */

/** Seconds a place has to last before it counts. */
const STILL = 0.5;

export interface Places {
  /** Which way it went, on the look at which it counts: up is a place won. */
  look(now: number, n: number): -1 | 0 | 1;
  /** Known already, or no news: it all counts from here. */
  settle(n: number): void;
}
export function createPlaces(from: number): Places {
  let [seen, at, since] = [from, from, 0];
  return {
    settle(n) {
      seen = at = n;
    },
    look(now, n) {
      if (n !== seen) [seen, since] = [n, now];
      if (now - since < STILL) return 0;
      const moved = Math.sign(at - n) as -1 | 0 | 1;
      at = n;
      return moved;
    }
  };
}
