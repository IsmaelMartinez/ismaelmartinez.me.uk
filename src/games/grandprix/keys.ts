/**
 * Movement written down as an animator would: where something is thrown, and when. Each throw is answered as a limb answers it,
 * by a spring with a weight of its own, so that whatever is thrown gathers speed, swings a little past and settles, and whatever
 * hangs on it comes after. The answers simply add up, which makes a movement a plain function of time: any moment of it can be asked for.
 */

/** How far something has come, from 0 to 1, `t` seconds after it was thrown: `quick` is how fast it answers and `firm` how little it swings past (1 is not at all). */
export function answer(t: number, quick: number, firm: number): number {
  if (t <= 0) return 0;
  const by = firm * quick;
  if (by * t > 9) return 1;
  if (firm >= 1) return 1 - Math.exp(-quick * t) * (1 + quick * t);
  const beat = quick * Math.sqrt(1 - firm * firm);
  return 1 - Math.exp(-by * t) * (Math.cos(beat * t) + (by / beat) * Math.sin(beat * t));
}

/** One thing that moves: a coordinate of a hand, the turn of a head, how far a fist is open. */
export interface Line {
  /** From `at` on it goes to `to`. In order of time; a throw that is as late as one already there comes after it. */
  to(at: number, to: number, quick?: number, firm?: number): void;
  /** Where it is, `t` seconds in. */
  at(t: number): number;
  /** Where it was last told to go. */
  last(): number;
}

export function createLine(first: number, quick = 11, firm = 0.8): Line {
  /** When, by how much, how quick and how firm, four to a throw. */
  const throws: number[] = [];
  let end = first;
  return {
    to(at, to, q = quick, f = firm) {
      if (to === end) return;
      const n = throws.length;
      throws.push(n && at < throws[n - 4] ? throws[n - 4] : at, to - end, q, f);
      end = to;
    },
    at(t) {
      let v = first;
      for (let k = 0; k < throws.length && throws[k] < t; k += 4) v += throws[k + 1] * answer(t - throws[k], throws[k + 2], throws[k + 3]);
      return v;
    },
    last: () => end
  };
}

/** Chances in a row, the same for the same seed. Seeds that lie side by side have nothing in common. */
export function dice(seed: number): () => number {
  let a = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The same things in another order. */
export function shuffled<T>(list: readonly T[], roll: () => number): T[] {
  const out = [...list];
  for (let k = out.length - 1; k > 0; k--) {
    const n = Math.floor(roll() * (k + 1));
    [out[k], out[n]] = [out[n], out[k]];
  }
  return out;
}
