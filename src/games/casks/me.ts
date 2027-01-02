/**
 * Paco pressed himself: by a verb, and with nothing in his hand. He answers
 * like anything else in the picture. Last night it is Fernando, who thinks a
 * good deal more of whoever he finds there.
 */
import { ask, asked, cue, has, paco, say, type Beat, type Item, type Story, type Verb } from './beats';
import type { LineKey } from './lines/en';
import { SETTLED, type Spot } from './places';
import { act, handle, plain } from './story';
import { eat } from './uphill';

/** Whether there is a plate in front of him and a place laid for it. */
export const served = (s: Story): boolean => s.place === 'house' && !SETTLED(s) && has(s, 'plate');

/** Back into his chair, before anything else. */
export const sitDown: Beat[] = [cue('sit')];

/** What he makes of being looked at, spoken to and the rest of it. */
export function self(s: Story, verb: Verb): Beat[] {
  if (s.talk || s.flags.done) return [];
  s.turn++;
  if (s.place === 'night') return say('fernando', `nt.me.${verb}` as LineKey);
  // With his dinner in front of him there is only the one thing he can be used for.
  if (served(s) && (verb === 'use' || verb === 'give')) return eat(s);
  const both = has(s, 'empty') && has(s, 'full');
  return paco(verb === 'look' && both && has(s, 'boot') && !s.flags.shod ? 'me.lookAll' : (`me.${verb}` as LineKey));
}

/** What of his has changed hands, or got him anywhere. */
const standing = ({ place, items, flags, talk }: Story): string => JSON.stringify([place, items, flags, talk]);
const after = (s: Story, go: (then: Story) => Beat[]): Story => {
  const then = structuredClone(s);
  for (const beat of go(then)) if ('change' in beat) beat.change(then);
  return then;
};
const doing = (s: Story, verb: Verb, spot: Spot, item?: Item): string => standing(after(s, x => act(x, verb, spot, item)));
/** Whether it gets him anywhere to hand it over, and not only as far as a word with them would. */
const gets = (s: Story, item: Item, spot: Spot): boolean => ![standing(s), doing(s, 'talk', spot)].includes(doing(s, 'give', spot, item));
/** Whether it was meant for what he stands before and not for him: it gets him somewhere there, and he is not going to eat it. */
export const past = (s: Story, item: Item, spot: Spot): boolean => doing(s, 'use', spot, item) !== standing(s) && has(after(s, x => handle(x, 'use', item)), item);
/** Whoever has looked at the right thing and then gone to the right person has left it in his trousers, and is told so once. */
export const leftIn = (s: Story, item: Item, spot: Spot): Beat[] =>
  s.talk || s.place === 'night' || asked(s, 'left.in') || !has(s, item) || plain(spot, s) !== 'talk' || !gets(s, item, spot) ? [] : [...say('fernando', 'me.left'), ask('left.in')];
