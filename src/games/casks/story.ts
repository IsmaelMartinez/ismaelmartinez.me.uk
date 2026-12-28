/**
 * The rules of the adventure, with no page in them: what is there, what each
 * verb does to it, and what is said. `act`, `choose` and `begin` answer with a
 * list of beats. A beat either says a line or changes something, in the order
 * the player is to see it, so the game plays them one at a time and a test can
 * run through them at once (`run`).
 *
 * The weather is the island's own. Moan about it and it changes, out of spite,
 * always in the same circle, so no weather a puzzle needs is ever out of reach.
 */
import { PLACES, SPOTS, type Place, type Spot } from './places';
import type { LineKey } from './lines/en';

export const VERBS = ['look', 'take', 'use', 'give', 'talk', 'moan'] as const;
export type Verb = (typeof VERBS)[number];

export type Weather = 'fog' | 'sun' | 'rain' | 'wind';
/** What the weather turns into when somebody complains. */
export const SPITE: Record<Weather, Weather> = { fog: 'sun', sun: 'rain', rain: 'wind', wind: 'fog' };

export const ITEMS = ['button', 'receipt', 'empty', 'full', 'towel', 'tin', 'oil', 'boot', 'tomato'] as const;
export type Item = (typeof ITEMS)[number];

export const FLAGS = ['tasted', 'cowGone', 'quest', 'askedBoots', 'cowSeen', 'done'] as const;
export type Flag = (typeof FLAGS)[number];

export type Talker = 'captain' | 'fisher';
export type Speaker = 'paco' | 'gull' | 'cow' | 'captain' | 'fisher' | 'crowd' | 'dolors' | 'lawyer' | 'title';
/** What the picture and the sound do with a change. */
export type Cue = 'weather' | 'place' | 'take' | 'steak' | 'drop' | 'door' | 'hum' | 'moo' | 'end';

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
}

export type Beat =
  | { who: Speaker; line: LineKey }
  | { change: (s: Story) => void; cue?: Cue };

export function createStory(): Story {
  return { place: 'beach', weather: 'fog', items: ['button', 'receipt'], flags: {}, talk: null, asked: [], turn: 0 };
}

const say = (who: Speaker, ...lines: LineKey[]): Beat[] => lines.map(line => ({ who, line }));
const paco = (...lines: LineKey[]): Beat[] => say('paco', ...lines);
const change = (fn: (s: Story) => void, cue?: Cue): Beat => ({ change: fn, cue });
const cue = (name: Cue): Beat => change(() => {}, name);
const flag = (name: Flag): Beat => change(s => void (s.flags[name] = true));
const gain = (...items: Item[]): Beat => change(s => void s.items.push(...items.filter(i => !s.items.includes(i))), 'take');
const lose = (item: Item): Beat => change(s => void (s.items = s.items.filter(i => i !== item)));

const has = (s: Story, item: Item): boolean => s.items.includes(item);

/** Applies every beat at once, for a test or for a player who has closed the tab. */
export function run(s: Story, beats: Beat[]): Story {
  for (const beat of beats) if ('change' in beat) beat.change(s);
  return s;
}

/** What can be pointed at just now. */
export function visible(s: Story): Spot[] {
  const fog = s.weather === 'fog';
  const out = s.weather === 'sun' || s.weather === 'wind';
  const there: Partial<Record<Spot, boolean>> =
    s.place === 'beach'
      ? {
          gull: !fog,
          thistle: !fog,
          path: !fog,
          towel: !fog && !has(s, 'towel'),
          tin: !fog && has(s, 'towel') && !has(s, 'tin') && !has(s, 'oil'),
          cow: !fog && !s.flags.cowGone,
          empty: !has(s, 'empty'),
          full: !has(s, 'full')
        }
      : { gull: !fog, ferry: !fog, sign: !fog, booth: !fog, captain: out };
  return SPOTS.filter(spot => PLACES[s.place][spot] && there[spot] !== false);
}

/** The opening scene. */
export function begin(): Beat[] {
  return [
    ...say('gull', 'open.gull'),
    ...paco('open.head', 'open.whisky', 'open.hate', 'open.two', 'open.pockets', 'open.receipt', 'open.shoe', 'open.fog')
  ];
}

/** Complaining about the weather, which hears it. */
function spite(s: Story): Beat[] {
  const next = SPITE[s.weather];
  const beats: Beat[] = [
    ...paco(`moan.${s.weather}`),
    change(x => void (x.weather = next), 'weather'),
    ...paco(`turned.${next}`)
  ];
  if (next === 'rain' && s.place === 'beach' && !s.flags.cowGone) {
    beats.push(cue('moo'), ...say('cow', 'cow.leaves'), flag('cowGone'), ...paco('cow.gone'));
  }
  return beats;
}

function goTo(place: Place): Beat[] {
  return [change(s => void (s.place = place), 'place')];
}

/** The way off the beach. */
function leave(s: Story): Beat[] {
  if (!s.flags.cowGone) return paco('path.cow');
  if (!has(s, 'empty') || !has(s, 'full')) return paco('path.casks');
  return [...goTo('harbour'), ...(s.flags.quest ? [] : paco('harbour.first'))];
}

function pub(s: Story): Beat[] {
  if (!s.flags.quest) return paco('door.why');
  if (!has(s, 'boot')) return paco('door.rule', 'door.shoe');
  return [
    ...paco('door.boot'),
    cue('door'),
    ...say('crowd', 'pub.crowd'),
    ...paco('pub.paco'),
    cue('hum'),
    ...say('crowd', 'pub.hum'),
    ...say('lawyer', 'pub.lawyer'),
    ...say('dolors', 'pub.dolors'),
    ...paco('pub.who'),
    ...say('dolors', 'pub.sink'),
    flag('done'),
    cue('end')
  ];
}

/** The captain's rule, which is what the chapter is about. */
function meetCaptain(): Beat[] {
  return [
    ...say('captain', 'cap.hello'),
    ...paco('cap.paco'),
    ...say('captain', 'cap.declare'),
    ...paco('cap.casks'),
    ...say('captain', 'cap.rule'),
    ...paco('cap.empty'),
    ...say('captain', 'cap.badly'),
    ...paco('cap.leave'),
    ...say('captain', 'cap.abandon', 'cap.ask'),
    flag('quest'),
    change(s => void (s.talk = 'captain'))
  ];
}

export interface Choice {
  id: string;
  line: LineKey;
}

const ASK: Record<Talker, string[]> = {
  captain: ['fare', 'where', 'night', 'home'],
  fisher: ['bite', 'boots', 'night', 'name']
};

/** What Paco can say, while he is talking to somebody. */
export function choices(s: Story): Choice[] {
  const who = s.talk;
  if (!who) return [];
  return [...ASK[who].filter(id => !s.asked.includes(`${who}.${id}`)), 'bye'].map(id => ({
    id,
    line: `ask.${who}.${id}` as LineKey
  }));
}

export function choose(s: Story, id: string): Beat[] {
  const who = s.talk;
  if (!who || !choices(s).some(c => c.id === id)) return [];
  const asked = paco(`ask.${who}.${id}` as LineKey);
  if (id === 'bye') return [...asked, change(x => void (x.talk = null)), ...say(who, `tell.${who}.bye`)];
  const mark = change(x => void x.asked.push(`${who}.${id}`));
  switch (`${who}.${id}`) {
    case 'captain.fare':
      return [...asked, mark, ...say('captain', 'tell.captain.fare'), ...paco('fare.button'), ...say('captain', 'fare.nice'), ...paco('fare.receipt'), ...say('captain', 'fare.no')];
    case 'captain.where':
      return [...asked, mark, ...say('captain', 'tell.captain.where', 'where.pub')];
    case 'captain.night':
      return [...asked, mark, ...say('captain', 'tell.captain.night'), ...paco('night.donkey'), ...say('captain', 'night.led')];
    case 'captain.home':
      return [...asked, mark, ...say('captain', 'tell.captain.home')];
    case 'fisher.bite':
      return [...asked, mark, ...say('fisher', 'tell.fisher.bite', 'bite.boots'), ...paco('bite.sorry'), ...say('fisher', 'bite.fish')];
    case 'fisher.boots':
      return [...asked, mark, flag('askedBoots'), ...say('fisher', 'tell.fisher.boots'), ...paco('boots.right'), ...say('fisher', 'boots.all'), ...paco('boots.no'), ...say('fisher', 'boots.trade')];
    case 'fisher.night':
      return [...asked, mark, ...say('fisher', 'tell.fisher.night')];
    default:
      return [...asked, mark, ...say('fisher', 'tell.fisher.name')];
  }
}

/** The tin of sardines, which the fisherman wants and cannot be seen to want. */
function trade(s: Story): Beat[] {
  if (s.weather !== 'fog') {
    return [...say('fisher', 'trade.look'), ...say('fisher', s.weather === 'rain' ? 'trade.booth' : 'trade.seen')];
  }
  return [
    ...say('fisher', 'trade.fog', 'trade.caught'),
    ...paco('trade.lid'),
    ...say('fisher', 'trade.lies'),
    lose('tin'),
    gain('boot'),
    ...say('fisher', 'trade.boot'),
    gain('oil'),
    ...say('fisher', 'trade.oil'),
    ...paco('trade.thanks')
  ];
}

const NOT_YET: LineKey[] = ['notyet.1', 'notyet.2', 'notyet.3', 'notyet.4'];

/** The two casks behave the same on the sand and in his trousers. */
function useCask(s: Story, cask: 'empty' | 'full'): Beat[] {
  if (cask === 'full') return paco(NOT_YET[s.turn % NOT_YET.length]);
  if (s.flags.tasted) return paco('taste.again');
  return [cue('drop'), ...paco('taste.drop', 'taste.verdict'), flag('tasted')];
}

function talkTo(s: Story, spot: Spot): Beat[] | null {
  switch (spot) {
    case 'captain':
      return s.flags.quest ? [...say('captain', 'cap.again'), change(x => void (x.talk = 'captain'))] : meetCaptain();
    case 'fisher':
      return [...say('fisher', s.asked.some(a => a.startsWith('fisher')) ? 'fish.again' : 'fish.hello'), change(x => void (x.talk = 'fisher'))];
    case 'booth':
      return s.weather === 'rain' ? say('captain', 'booth.rain') : paco('talk.booth');
    case 'cow':
      return [...paco('talk.cow'), cue('moo'), ...say('cow', 'cow.moo'), ...paco('talk.cow2')];
    case 'gull':
      return [...paco('talk.gull'), ...say('gull', 'gull.says'), ...paco('talk.gull2')];
    case 'empty':
    case 'full':
      return paco('talk.cask');
    case 'door':
      return pub(s);
    default:
      return null;
  }
}

function takeIt(s: Story, spot: Spot): Beat[] | null {
  switch (spot) {
    case 'empty':
    case 'full':
      return [gain(spot), ...paco(has(s, spot === 'empty' ? 'full' : 'empty') ? 'take.second' : 'take.first')];
    case 'towel':
      return s.flags.cowGone ? [gain('towel'), ...paco('take.towel')] : paco('take.towelCow');
    case 'tin':
      return [gain('tin'), ...paco('take.tin')];
    case 'tomatoes':
      return has(s, 'tomato') ? paco('take.tomatoes') : [gain('tomato'), ...paco('take.tomato')];
    case 'boots':
      return has(s, 'boot') ? paco('take.bootsMore') : say('fisher', 'take.boots');
    case 'cow':
      return paco('take.cow');
    case 'gull':
      return paco('take.gull');
    case 'thistle':
      return paco('take.thistle');
    default:
      return null;
  }
}

function moanAbout(s: Story, spot: Spot): Beat[] | null {
  switch (spot) {
    case 'sky':
      return spite(s);
    case 'captain':
      return [...paco('moan.captain'), ...say('captain', 'moan.captainBack')];
    case 'fisher':
      return [...paco('moan.fisher'), ...say('fisher', 'moan.fisherBack')];
    case 'cow':
      return [...paco('moan.cow'), cue('moo'), ...say('cow', 'cow.moo')];
    case 'sea':
    case 'empty':
    case 'full':
    case 'sign':
    case 'ferry':
    case 'towel':
    case 'gull':
      return paco(`moan.${spot}`);
    default:
      return null;
  }
}

/** An item held out to a thing, whether used on it or given to it. */
function together(s: Story, item: Item, spot: Spot): Beat[] | null {
  if (spot === 'fisher' && item === 'tin') return trade(s);
  if (spot === 'fisher' && (item === 'empty' || item === 'full')) return say('fisher', 'give.fisherCask');
  if (spot === 'captain' && (item === 'empty' || item === 'full')) return say('captain', 'cap.abandon');
  if (spot === 'captain' && (item === 'button' || item === 'receipt')) return say('captain', item === 'button' ? 'fare.nice' : 'fare.no');
  if (spot === 'captain' && item === 'tin') return say('captain', 'give.captainTin');
  if (spot === 'cow' && item === 'button') return paco('give.cowButton');
  if (spot === 'gull' && item === 'tin') return paco('give.gullTin');
  if (spot === 'door' && item === 'boot') return pub(s);
  if (item === 'empty' || item === 'full') return useCask(s, item);
  return null;
}

/** The answers for whatever has none of its own. */
const SHRUG: Record<Exclude<Verb, 'look'> | 'with', LineKey[]> = {
  take: ['no.take1', 'no.take2', 'no.take3'],
  use: ['no.use1', 'no.use2', 'no.use3'],
  give: ['no.give1', 'no.give2'],
  talk: ['no.talk1', 'no.talk2', 'no.talk3'],
  moan: ['no.moan1', 'no.moan2', 'no.moan3'],
  with: ['no.with1', 'no.with2', 'no.with3']
};
const shrug = (s: Story, verb: keyof typeof SHRUG): Beat[] => paco(SHRUG[verb][s.turn % SHRUG[verb].length]);

/** Something done to a place in the picture, with an item in hand or without. */
export function act(s: Story, verb: Verb, spot: Spot, item?: Item): Beat[] {
  if (s.talk || s.flags.done || !visible(s).includes(spot) || (item && !has(s, item))) return [];
  s.turn++;
  if (item && (verb === 'use' || verb === 'give')) return together(s, item, spot) ?? shrug(s, 'with');
  switch (verb) {
    case 'look': {
      if (spot === 'sky') return paco(`look.${s.weather}`);
      if (spot === 'cow') return [...paco('look.cow'), cue('steak'), ...paco(s.flags.cowSeen ? 'look.cow3' : 'look.cow2'), flag('cowSeen')];
      if (spot === 'booth' && s.weather === 'rain') return paco('look.boothRain');
      return paco(`look.${spot}`);
    }
    case 'talk':
      return talkTo(s, spot) ?? shrug(s, 'talk');
    case 'take':
      return takeIt(s, spot) ?? shrug(s, 'take');
    case 'moan':
      return moanAbout(s, spot) ?? shrug(s, 'moan');
    case 'use':
      if (spot === 'path') return leave(s);
      if (spot === 'back') return goTo('beach');
      if (spot === 'door') return pub(s);
      if (spot === 'empty' || spot === 'full') return useCask(s, spot);
      if (spot === 'sea') return paco('use.sea');
      if (spot === 'ferry') return paco('use.ferry');
      return shrug(s, 'use');
    case 'give':
      return shrug(s, 'give');
  }
}

/** Something done to a thing he is carrying. */
export function handle(s: Story, verb: Verb, item: Item): Beat[] {
  if (s.talk || s.flags.done || !has(s, item)) return [];
  s.turn++;
  if (verb === 'look') return paco(`item.${item}.look`);
  if (verb === 'use' && (item === 'empty' || item === 'full')) return useCask(s, item);
  if (verb === 'use' && item === 'boot') return paco('use.boot');
  if (verb === 'use' && item === 'tomato') return paco('use.tomato');
  if (verb === 'moan' && (item === 'empty' || item === 'full')) return paco(`moan.${item}`);
  if (verb === 'take') return paco('no.takeHeld');
  return shrug(s, verb);
}

/** What a plain tap does: the way out is walked, a person is spoken to and anything else is looked at. */
export function plain(spot: Spot): Verb {
  if (spot === 'path' || spot === 'back' || spot === 'door') return 'use';
  return spot === 'captain' || spot === 'fisher' ? 'talk' : 'look';
}

/** A story read back from the device, or null if it is not one this version can carry on. */
export function restore(text: string | null): Story | null {
  if (!text) return null;
  try {
    const raw = JSON.parse(text) as Partial<Story>;
    if (!raw || (raw.place !== 'beach' && raw.place !== 'harbour') || !raw.weather || !Object.hasOwn(SPITE, raw.weather)) return null;
    if (!Array.isArray(raw.items) || !Array.isArray(raw.asked) || typeof raw.flags !== 'object' || !raw.flags) return null;
    const flags: Story['flags'] = {};
    for (const f of FLAGS) if (raw.flags[f]) flags[f] = true;
    if (flags.done) return null;
    return {
      place: raw.place,
      weather: raw.weather,
      items: ITEMS.filter(i => raw.items!.includes(i)),
      flags,
      talk: null,
      asked: raw.asked.filter(a => typeof a === 'string'),
      turn: Number(raw.turn) || 0
    };
  } catch {
    return null;
  }
}
