/** What is being asked while he is thinking of an answer, which stays in sight for as long as he is. */
import type { LineKey } from './lines/en';
import type { Beat, Item, Speaker, Talker } from './beats';
import { again, has, paco, say, times } from './beats';
import { notebook } from './bridge';
import type { Story } from './story';
import { challenge, choices, seeksHat, stale } from './talk';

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

/** Longer than this away, in milliseconds, and nobody remembers what he was doing. */
const LONG_AWAY = 20 * 3600_000;
/** And longer than this, there is a cask that has been waiting as well. */
const A_MONTH = 30 * 24 * 3600_000;
/** What there is to be said, once, to whoever comes back to it after so long: that night, who he is and what he was at, and anywhere else only after a day. */
export function thread(s: Story, away: number): Beat[] {
  if (s.talk) return [];
  if (s.place === 'night') return times(s, 'back.night') ? [] : [...say('fernando', 'back.night'), again('back.night')];
  if (away > A_MONTH && has(s, 'full') && !times(s, 'back.month')) return [...paco('back.month'), again('back.month')];
  return away > LONG_AWAY && !times(s, 'back.lost') ? [...paco('back.lost'), again('back.lost')] : [];
}
/** Whether it is long enough for the hint button to make itself known. */
export const longAway = (away: number): boolean => away > LONG_AWAY;

/** How many things are tried for nothing new before the hint button makes itself noticed: more while he is still looking about him. */
const STUCK = 12;
const STUCK_AT_FIRST = 20;
/** Whether he is stuck: counted for as long as the next thing to do stays the same, and taken as read of whoever has been gone for long. */
export function createStuck() {
  let on = '';
  let tries = 0;
  return {
    /** He begins, or comes back after `away`. */
    begin(hint: string, away: number): void {
      on = hint;
      tries = longAway(away) ? STUCK_AT_FIRST : 0;
    },
    /** Something has been done, in vain or not. */
    tried(hint: string, vain: boolean): void {
      if (hint !== on) tries = 0;
      else if (vain) tries++;
      on = hint;
    },
    /** He has asked. */
    helped: (): void => void (tries = 0),
    is: (quest: boolean): boolean => tries >= (quest ? STUCK : STUCK_AT_FIRST)
  };
}

/** The one thing left to say, where that is goodbye: a press on the picture says it as well as one on the words. */
export const parting = (s: Story): 'bye' | null => {
  const all = choices(s);
  return all.length === 1 && all[0].id === 'bye' ? 'bye' : null;
};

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
  return !f.quest ? 'ui.where.beach' : seeksHat(s) ? 'ui.where.quest' : 'ui.where.home';
}
