/**
 * What the story is made of: where it has got to, and the beats it is told in.
 * A beat either says a line or changes something, in the order the player is
 * to see it.
 */
import type { Cast, Place } from './places';
import type { LineKey } from './lines/en';

export const VERBS = ['look', 'take', 'use', 'give', 'talk', 'moan'] as const;
export type Verb = (typeof VERBS)[number];

export type Weather = 'fog' | 'sun' | 'rain' | 'wind';
/** What the weather turns into when somebody complains. */
export const SPITE: Record<Weather, Weather> = { fog: 'sun', sun: 'rain', rain: 'wind', wind: 'fog' };

export const ITEMS = ['button', 'receipt', 'empty', 'full', 'towel', 'thistle', 'list', 'tin', 'oil', 'goodoil', 'boot', 'tomato', 'bread', 'rubbed', 'fishy', 'sandwich', 'pound', 'ticket', 'shoe', 'trumpet', 'pancetta', 'halo', 'plate', 'cloth', 'tenner', 'table', 'key', 'bottle', 'letter', 'message', 'paint', 'four', 'case', 'glass', 'water'] as const;
export type Item = (typeof ITEMS)[number];

export const FLAGS = [
  'tasted', 'cowGone', 'quest', 'cowSeen', 'done',
  /** Been there: a new place is shown to him from end to end, once. */
  'sawHarbour', 'sawPub', 'sawSquare',
  'metMum', 'metQuim', 'metDolors', 'metHamish', 'metNuria', 'bill', 'dominoes', 'fed', 'gullGone', 'agreed', 'meanwhile',
  /** Jaume has been asked to tea, and has gone. */
  'invited', 'courted',
  /** The rest of what was promised to Dolors, and the pound for it. */
  'pound', 'paid', 'kissed',
  /** Up the steeple: his hat is on his head, and what was in it is in his hand. */
  'hat', 'pancetta',
  /** The donkey has taught him again, and Dolors has had her dance. */
  'waltz', 'danced',
  /** Gerald is a free man, and his shop is open; and Paco has both his shoes. */
  'gerald', 'sawShop', 'shod',
  /** The band has its trumpet back, and he has had the chance to go home. */
  'band', 'staying',
  /** Part two: off the steeple, up the hill, and over the bridge. */
  'down', 'sawHill', 'troll', 'crossed', 'scarf',
  /** In the distillery: a cask on the hook opens the roof, the other stands under it, and the angels wake and send him on. */
  'sawStill', 'hung', 'stood', 'angels', 'sent', 'halo',
  /** At dinner: his hat is on the peg, the pancetta is given away, and the dishes are won. */
  'sawHouse', 'pegged', 'given', 'washed',
  /** At the butcher's: the captain has time to spare, the door is open, he is up among the hams, everybody has come in, the sun is on them, the two at the door have eaten, and the island has. */
  'tide', 'sawButcher', 'hiding', 'packed', 'aired', 'vegFed', 'against',
  /** Fernando's turn: it has begun; the towel is down, the tin is under it and the cow is on it; the bottle has been in the sea and is in good hands; there are footprints for two and two words on a lid; the moon has hidden its face, and he has been put to bed. */
  'lastNight', 'laid', 'tucked', 'guarded', 'thrown', 'bottled', 'waltzed', 'lidded', 'blanket', 'slept',
  /** The weekend: the sand is off the hatch of the old ferry, he has been in it, and she has her case back. */
  'dug', 'sawWreck', 'weekend',
  /** The man behind the plates has had his glass of water, and it turns out what he was there for. */
  'served'
] as const;
export type Flag = (typeof FLAGS)[number];

export const TALKERS = ['captain', 'fisher', 'mum', 'hamish', 'nuria', 'quim', 'dolors', 'tomato', 'regular', 'champion', 'message', 'donkey', 'granny', 'gerald', 'form1', 'form2', 'form3', 'troll', 'ramon', 'angels', 'ferran', 'avia', 'washing', 'leaving', 'sure1', 'sure2', 'sure3', 'hook1', 'hook2', 'hook3', 'hook4', 'others', 'steak', 'lead', 'lid', 'notes', 'weather', 'bill', 'steeple', 'wave'] as const;
/** Whoever is waiting for him to say something, one tomato and the back of a receipt included. */
export type Talker = (typeof TALKERS)[number];
/** Fernando is a voice in Paco's head, so he has none of his own for his words to go over. */
export type Speaker = 'paco' | 'fernando' | 'title' | Cast;

/** What they remember of last night, each of which is a picture of it with Fernando in the flesh. */
export const NIGHTS = ['captain', 'fisher', 'hamish', 'nuria', 'regular', 'champion', 'gerald'] as const;
export type Night = (typeof NIGHTS)[number];

/** The island's one sport is getting out of paying: an excuse, and the answer that flattens it. */
export const EXCUSES = ['wallet', 'wee', 'last', 'granny', 'note', 'ferry'] as const;
export type Excuse = (typeof EXCUSES)[number];

/** What the troll sings at whoever wants to cross, the more personal the further down. Each has one answer, which rhymes with it, and no two of them sound alike. */
export const VERSES = ['park', 'coat', 'plate', 'hat', 'string', 'boot', 'head', 'school', 'chair', 'clock', 'town', 'door', 'born'] as const;
export type Verse = (typeof VERSES)[number];
/** Rude things that rhyme with nothing, and answer what he says when he has stopped rhyming. */
export const BLUNT = ['undone', 'legal', 'tired'] as const;

/** What the picture and the sound do with a change. */
export type Cue =
  | 'weather' | 'place' | 'take' | 'steak' | 'drop' | 'door' | 'hum' | 'moo' | 'leaves' | 'ring' | 'plates' | 'bill' | 'gasp' | 'bray' | 'cheer' | 'short' | 'throw' | 'pancetta'
  | 'meanwhile' | 'back' | 'end' | 'catch' | 'hat' | 'stand' | 'night' | 'now' | 'dance'
  | 'interval' | 'dunk' | 'bleat' | 'hook' | 'wake' | 'choir' | 'seats' | 'eat' | 'wash' | 'sail'
  | 'hush' | 'climb' | 'cross' | 'swig' | 'pack' | 'shows' | 'cauliflower' | 'bell' | 'moon' | 'sit' | 'rise' | 'follow' | 'caught' | 'putDown';

export interface Story {
  place: Place;
  weather: Weather;
  items: Item[];
  flags: Partial<Record<Flag, true>>;
  talk: Talker | null;
  /** Questions already asked, so that the list grows shorter. */
  asked: string[];
  /** Counts what was tried, to walk through the answers that have several. */
  turn: number;
  /** How often he has done the things that get a different answer every time. */
  count: Record<string, number>;
  /** The excuses he has heard, and the answers. */
  excuses: Excuse[];
  answers: Excuse[];
  /** The rude things he has been taught to say. */
  verses: string[];
  /** The bout he is in: what has just been said to him, the score, and what the troll means to sing next. The last excuse Dolors has is one that nobody can teach him. */
  duel: { excuse: Excuse | Verse | (typeof BLUNT)[number] | 'final' | null; right: number; wrong: number; song?: string[] };
  /** The picture has gone to see what they are doing in the house on the hill. */
  away: boolean;
  /** The picture has gone back to last night. */
  night: Night | null;
  /** Who he is dancing with. */
  dance: 'donkey' | 'dolors' | null;
  /** What Paco has in his trousers, while they are Fernando's. */
  pockets: Item[] | null;
}

export type Beat =
  /** With `n` of `all` in it, where something is counted. */
  | { who: Speaker; line: LineKey; of?: { n: string; all: string }; /** What he is holding out while it is said, where the line itself does not tell. */ held?: Item }
  | { change: (s: Story) => void; cue?: Cue };

export const say = (who: Speaker, ...lines: LineKey[]): Beat[] => lines.map(line => ({ who, line }));
/** A line that counts something. */
export const lineIn = (who: Speaker, line: LineKey, n: number, all: number): Beat => ({ who, line, of: { n: String(n), all: String(all) } });
export const paco = (...lines: LineKey[]): Beat[] => say('paco', ...lines);
export const change = (fn: (s: Story) => void, cue?: Cue): Beat => ({ change: fn, cue });
export const cue = (name: Cue): Beat => change(() => {}, name);
export const flag = (name: Flag, with_?: Cue): Beat => change(s => void (s.flags[name] = true), with_);
export const gain = (...items: Item[]): Beat => change(s => void s.items.push(...items.filter(i => !s.items.includes(i))), 'take');
export const lose = (item: Item): Beat => change(s => {
  s.items = s.items.filter(i => i !== item);
  if (item === 'tomato' && s.count.spare) s.count.spare = 0;
});
export const ask = (id: string): Beat => change(s => void (s.asked.includes(id) || s.asked.push(id)));
export const talk = (who: Story['talk']): Beat => change(s => void (s.talk = who));

/** One tomato gone, and if he was given one for his nerves as well there is still that. */
export const oneTomato = (s: Story): Beat[] => (times(s, 'spare') ? [change(x => void (x.count.spare = 0))] : [lose('tomato')]);

/** One of several ways of saying the same, taken in turn. */
export const oneOf = (s: Story, ...lines: LineKey[]): LineKey => lines[s.turn % lines.length];

export const has = (s: Story, item: Item): boolean => s.items.includes(item);
export const asked = (s: Story, id: string): boolean => s.asked.includes(id);
/** How often something has been done, and doing it once more. */
export const times = (s: Story, what: string): number => s.count[what] ?? 0;
export const again = (what: string): Beat => change(s => void (s.count[what] = times(s, what) + 1));
/** He has sailed and come back, and it is Tuesday, and nobody has thought of the bread. */
export const late = (s: { flags: Partial<Record<string, true>>; asked?: readonly string[]; count?: Record<string, number> }): boolean => !!s.flags.against && (s.count?.ended ?? 0) > 0 && !s.asked?.includes('week.fed');
/** The next of some lines each time, and round again. */
export const inRound = (s: Story, ...lines: LineKey[]): Beat[] => [...paco(lines[times(s, lines[0]) % lines.length]), again(lines[0])];
/** The next of some lines each time, staying on the last. */
export const inTurn = (s: Story, what: string, ...lines: LineKey[]): Beat[] => [...paco(lines[Math.min(times(s, what), lines.length - 1)]), again(what)];
