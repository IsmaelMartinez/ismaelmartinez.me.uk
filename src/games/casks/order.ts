/** What he has been told to do: which verb, to what, and with what in his hand, from the press on a button to the end of the walk there. */
import type { Item, Verb } from './beats';
import type { Spot } from './places';

/** Something he is on his way to do. Its verb is spent: whatever is pressed from here on is for the next one. */
export interface Order {
  verb: Verb;
  spot: Spot;
  item: Item | null;
}

interface Chosen {
  verb: Verb | null;
  held: Item | null;
  /** What is under the pointer: a thing in the picture, or one of his own. */
  pointed: Spot | null;
  other: boolean;
}

/**
 * The sentence under the picture. While he walks it is what he is going to do,
 * for as long as nothing else has been picked and nothing else is pointed at.
 */
export function toSay({ verb, held, pointed, other }: Chosen, order: Order | null, plain: (spot: Spot) => Verb): { verb: Verb | null; spot: Spot | null; item: Item | null } {
  if (order && !verb && !held && !other && (!pointed || pointed === order.spot)) return order;
  return { verb: verb ?? (pointed ? plain(pointed) : other ? 'look' : null), spot: pointed, item: held };
}

/** A press on a verb picks it, and a press on the one that is picked puts it back. */
export const picked = (now: Verb | null, pressed: Verb | null): Verb | null => (now === pressed ? null : pressed);

/** What a verb was pressed on with nothing in his hand: the somebody came first, and the thing may still be on its way. */
export interface Waits {
  verb: 'give' | 'use';
  to: Spot | 'self';
  /** How things stood when it was pressed. If anything came of it, it has been answered and waits for nothing. */
  then: string;
}
/** Whoever says to whom before saying what has said all of it, in the other order. */
export const waitsFor = (verb: Verb | null, held: Item | null, to: Spot | 'self', then: string): Waits | null => (!held && (verb === 'give' || verb === 'use') ? { verb, to, then } : null);
/** What is being waited for still, if it is. */
export const stillWaits = (waits: Waits | null, now: string): Waits | null => (waits && waits.then === now ? waits : null);
