/** What is being asked while he is thinking of an answer, which stays in sight for as long as he is. */
import type { LineKey } from './lines/en';
import type { Beat, Item, Speaker, Talker } from './beats';
import { say } from './beats';
import { notebook } from './bridge';
import type { Story } from './story';
import { challenge, stale } from './talk';

export type Said = Extract<Beat, { line: LineKey }>;

/** What he and Fernando put to themselves. Nobody else has anything to do with it, whoever is standing there. */
const OWN: readonly Talker[] = ['tomato', 'steak', 'donkey', 'lead', 'lid', 'notes', 'weather'];
const HIS: readonly Speaker[] = ['paco', 'fernando'];
/** What belongs to a hint, whoever it is that does the saying: a goat tapping its foot has asked nobody anything. */
const ASIDE = /^(who|hint)\./;

/**
 * The line that the replies are to, once so much has been said: the last thing
 * said if that is what opened it, and after that the last that anybody else
 * said. A hint in the middle of it, or an answer that got none, leaves it as it was.
 */
export function questionOf(told: readonly { who: Speaker; line: LineKey }[], from: Talker | null, to: Talker | null, before: LineKey | null): LineKey | null {
  if (!to) return null;
  const own = OWN.includes(to);
  // A donkey answers most things, and it is not to be taken for a question.
  if (to !== from) return told.filter(b => (!own || HIS.includes(b.who)) && !ASIDE.test(b.line)).at(-1)?.line ?? before;
  if (own) return before;
  return told.filter(b => !HIS.includes(b.who) && !ASIDE.test(b.line)).at(-1)?.line ?? before;
}

/** That line as it stands, with the numbers there are in one of them. In a bout it is whatever has just been thrown at him. */
export function asking(s: Story, heard: LineKey | null): Said | null {
  if (s.talk === 'notes') return notebook(s)[0] as Said;
  // It is listening before he has said a word, and then it is what he would have said.
  const key = challenge(s) ?? (s.talk === 'weather' && !heard?.startsWith('order.') ? 'order.ask1' : heard);
  return key && (say('title', key)[0] as Said);
}

/** Without what they did as they said it, unless that is all they did. */
export const words = (text: string): string => text.replace(/^(\([^)]*\)\s*)+(?=[^\s(])/, '').replace(/(\S)\s*\([^)]*\)$/, '$1');

/** What a thing is called: a boot that he has on is not one to be given away. */
export const itemName = (s: Pick<Story, 'flags'>, item: Item): LineKey => (item === 'boot' && s.flags.sawPub ? (s.flags.shod ? 'item.bootOff' : 'item.bootOn') : `item.${item}`);

/** Where every one of them may be the one that is wanted. */
const ALL_OF_IT: readonly Talker[] = ['quim', 'dolors', 'washing', 'troll', 'notes', 'weather', 'wave'];

/** More than this to say to one person, and what has been there longest is put away behind a line of its own. */
export const MANY = 7;

/** How many of a list are still to be seen, for what there is on the arrow under it: those that end below the foot of what is on show. */
export const unseen = (all: readonly { bottom: number }[], foot: number): number => all.filter(b => b.bottom > foot + 3).length;

/**
 * The replies as they are shown, and those put away. His mother has something
 * to say about everything that has happened, so with her the newest comes
 * first; what he is long past is behind that line however few there are, and
 * what ends it is always there, last of all.
 */
export function laidOut<C extends { id: string }>(who: Talker | null, all: readonly C[], opened: boolean, s?: Story): { list: C[]; away: number } {
  if (who !== 'mum') {
    // With anybody else they stay in the order they came up in, and it is the oldest that make room.
    const rest = all.filter(c => c.id !== 'bye');
    const from = opened || (who && ALL_OF_IT.includes(who)) || all.length <= MANY ? 0 : rest.length - (MANY - 2);
    return { list: [...rest.slice(from), ...all.filter(c => c.id === 'bye')], away: from };
  }
  const list = [...all.filter(c => c.id !== 'bye')].reverse();
  const last = all.filter(c => c.id === 'bye');
  const old = list.filter(c => s && stale(s, c.id));
  const now = list.filter(c => !old.includes(c));
  if (opened || !now.length || (!old.length && all.length <= MANY)) return { list: [...now, ...old, ...last], away: 0 };
  const near = now.slice(0, MANY - 2);
  return { list: [...near, ...last], away: list.length - near.length };
}

/** Where he had got to, for whoever comes back to it: the last thing that anybody would remember. */
export function whereabouts(s: Pick<Story, 'place' | 'flags' | 'asked' | 'count'>): LineKey {
  const f = s.flags;
  if (s.place === 'night') return 'ui.where.night';
  if (s.place === 'butcher' && f.packed && !f.aired) return 'ui.where.ham';
  if (s.count.ended) return 'ui.where.back';
  if (f.against) return 'ui.where.tuesday';
  if (f.washed) return 'ui.where.washed';
  if (s.place === 'house') return s.asked.includes('avia.table') ? 'ui.where.sink' : 'ui.where.dinner';
  if (f.crossed) return 'ui.where.crossed';
  if (f.down) return 'ui.where.hill';
  if (f.hat) return 'ui.where.steeple';
  if (f.bill) return 'ui.where.bill';
  return f.quest ? 'ui.where.quest' : 'ui.where.beach';
}
