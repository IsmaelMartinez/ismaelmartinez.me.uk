/**
 * TRIAL ONLY (#540). The stand-in for a game: each side's count of shots, and
 * how much of the other's it has seen. The whole state goes in every message,
 * so a lost, repeated or late one does no harm.
 */
export interface Tally {
  /** Shots this side has fired. */
  mine: number;
  /** Shots of the other side's this side has seen. */
  seen: number;
}

const count = (n: unknown): n is number => Number.isSafeInteger(n) && (n as number) >= 0;

export function readTally(value: unknown): Tally | null {
  const t = value as Tally | null;
  return typeof t === 'object' && t !== null && count(t.mine) && count(t.seen) ? { mine: t.mine, seen: t.seen } : null;
}

/** Folds the other side's message into ours. `news` is set when they fired, `landed` when they have seen our latest. */
export function merge(own: Tally, theirs: Tally): { own: Tally; news: boolean; landed: boolean } {
  const seen = Math.max(own.seen, theirs.mine);
  // A page reloaded mid-trial gets its own count back from the other side.
  const mine = Math.max(own.mine, theirs.seen);
  return { own: { mine, seen }, news: seen > own.seen, landed: theirs.seen >= mine };
}
