/** Whom somebody looks at while somebody else is talking: whoever speaks looks at whoever it is said to, and whoever is near enough to hear it looks at whoever speaks. */
import type { Speaker, Story } from './beats';
import type { LineKey } from './lines/en';
import { headIn, type Cast } from './places';

/** Half a picture: as far off as anybody turns round for. */
export const EARSHOT = 330;
/** The tap over the sink at the back of the pub. */
export const TAP = 914;
/** Lines that are not said to Paco: to whom instead, or to what. */
const TO: Partial<Record<LineKey, Cast | number>> = {
  'glass.lovely': 'dolors', 'glass.rang': 'plumber', 'glass.hands': 'dolors', 'glass.board': 'plumber', 'glass.callout': 'dolors', 'glass.over': 'plumber', 'glass.his': 'dolors', 'glass.loan': 'plumber',
  'glass.there': TAP, 'glass.same': TAP, 'glass.peg': 'dolors', 'glass.kept': 'plumber',
  // Which is not the way he would have it said.
  'air.stood': 'quim', 'air.yours': 'quim'
};
/** Whom the words over the picture are about, for the rest of them to look at. */
const TOLD: Partial<Record<LineKey, Cast | number>> = {
  'glass.takes': TAP, 'glass.drinks': TAP, 'glass.phone': TAP, 'glass.turn': TAP, 'glass.pipes': TAP, 'glass.dries': TAP, 'glass.window': TAP, 'glass.six': 'plumber', 'glass.nobody': 'plumber'
};

interface Seen {
  story: Story;
  paco: { x: number };
  speaking: Speaker | null;
  line: { key: LineKey } | null;
}

/** Where somebody or something is, along the place. */
const whereabouts = (f: Seen, of: Cast | number | 'paco'): number | undefined => (typeof of === 'number' ? of : of === 'paco' ? f.paco.x : headIn(f.story, of)?.[0]);

/** Whom Paco says something to, where the last to speak to him is not who he means. */
export const meantFor = (key: LineKey): Speaker | null => (typeof TO[key] === 'string' ? (TO[key] as Speaker) : null);

/** What there is to look at from `x` for `who`, or nothing for as long as it is quiet. */
export function sought(f: Seen, who: Speaker, x: number): number | null {
  const { speaking, line } = f;
  if (!line || !speaking || speaking === 'fernando') return null;
  const to = speaking === 'title' ? (TOLD[line.key] ?? null) : speaking === who ? (TO[line.key] ?? 'paco') : speaking;
  // What is told of somebody is not told to them.
  if (to === null || to === who) return null;
  const at = whereabouts(f, to);
  return at === undefined || Math.abs(at - x) < 12 || (speaking !== who && Math.abs(at - x) > EARSHOT) ? null : at;
}

/** Which way that has them turned, and the way they stand by themselves when there is nothing in it for them. */
export function turnedTo(f: Seen, who: Speaker, x: number, usual: 1 | -1): 1 | -1 {
  const at = sought(f, who, x);
  return at === null ? usual : at > x ? 1 : -1;
}
