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
import { PLACES, PLACE_NAMES, SPOTS, type Cast, type Place, type Spot } from './places';
import type { LineKey } from './lines/en';

export const VERBS = ['look', 'take', 'use', 'give', 'talk', 'moan'] as const;
export type Verb = (typeof VERBS)[number];

export type Weather = 'fog' | 'sun' | 'rain' | 'wind';
/** What the weather turns into when somebody complains. */
export const SPITE: Record<Weather, Weather> = { fog: 'sun', sun: 'rain', rain: 'wind', wind: 'fog' };

export const ITEMS = ['button', 'receipt', 'empty', 'full', 'towel', 'thistle', 'list', 'tin', 'oil', 'goodoil', 'boot', 'tomato', 'bread', 'rubbed', 'fishy', 'sandwich'] as const;
export type Item = (typeof ITEMS)[number];

export const FLAGS = [
  'tasted', 'cowGone', 'quest', 'cowSeen', 'done',
  /** Been there: a new place is shown to him from end to end, once. */
  'sawHarbour', 'sawPub', 'sawSquare',
  'metMum', 'metQuim', 'metDolors', 'metHamish', 'metNuria', 'bill', 'dominoes', 'fed', 'gullGone', 'agreed', 'meanwhile'
] as const;
export type Flag = (typeof FLAGS)[number];

export const TALKERS = ['captain', 'fisher', 'mum', 'hamish', 'nuria', 'quim', 'dolors', 'tomato'] as const;
/** Whoever is waiting for him to say something, one tomato included. */
export type Talker = (typeof TALKERS)[number];
/** Fernando is a voice in Paco's head, so he has none of his own for his words to go over. */
export type Speaker = 'paco' | 'fernando' | 'title' | Cast;

/** The island's one sport is getting out of paying: an excuse, and the answer that flattens it. */
export const EXCUSES = ['wallet', 'wee', 'last', 'granny', 'note', 'ferry'] as const;
export type Excuse = (typeof EXCUSES)[number];
/** How many Dolors has to be beaten by, and how many she can win first. */
export const TO_WIN = 4;
export const TO_LOSE = 2;
/** What the picture and the sound do with a change. */
export type Cue = 'weather' | 'place' | 'take' | 'steak' | 'drop' | 'door' | 'hum' | 'moo' | 'leaves' | 'ring' | 'plates' | 'bill' | 'gasp' | 'bray' | 'cheer' | 'short' | 'throw' | 'pancetta' | 'meanwhile' | 'back' | 'end';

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
  /** The excuses he has heard, and the answers. */
  excuses: Excuse[];
  answers: Excuse[];
  /** The bout he is in: what has just been said to him, and the score. */
  duel: { excuse: Excuse | null; right: number; wrong: number };
  /** The picture has gone to see what they are doing in the house on the hill. */
  away: boolean;
}

export type Beat =
  | { who: Speaker; line: LineKey }
  | { change: (s: Story) => void; cue?: Cue };

export function createStory(): Story {
  return { place: 'beach', weather: 'fog', items: ['button', 'receipt'], flags: {}, talk: null, asked: [], turn: 0, excuses: ['wallet', 'last'], answers: [], duel: { excuse: null, right: 0, wrong: 0 }, away: false };
}

const say = (who: Speaker, ...lines: LineKey[]): Beat[] => lines.map(line => ({ who, line }));
const paco = (...lines: LineKey[]): Beat[] => say('paco', ...lines);
const change = (fn: (s: Story) => void, cue?: Cue): Beat => ({ change: fn, cue });
const cue = (name: Cue): Beat => change(() => {}, name);
const flag = (name: Flag): Beat => change(s => void (s.flags[name] = true));
const gain = (...items: Item[]): Beat => change(s => void s.items.push(...items.filter(i => !s.items.includes(i))), 'take');
const lose = (item: Item): Beat => change(s => void (s.items = s.items.filter(i => i !== item)));

/** One of several ways of saying the same, taken in turn. */
const oneOf = (s: Story, ...lines: LineKey[]): LineKey => lines[s.turn % lines.length];

const has = (s: Story, item: Item): boolean => s.items.includes(item);

/** Applies every beat at once, for a test or for a player who has closed the tab. */
export function run(s: Story, beats: Beat[]): Story {
  for (const beat of beats) if ('change' in beat) beat.change(s);
  return s;
}

/** What can be pointed at just now. */
export function visible(s: Story): Spot[] {
  const clear = s.weather !== 'fog';
  const there: Record<Place, Partial<Record<Spot, boolean>>> = {
    beach: {
      gull: clear, thistle: clear && !has(s, 'thistle'), path: clear, hill: clear, light: clear, wreck: clear, rules: clear, crab: clear,
      towel: clear && !has(s, 'towel'),
      tin: clear && has(s, 'towel') && !has(s, 'tin') && !has(s, 'boot'),
      cow: clear && !s.flags.cowGone,
      empty: !has(s, 'empty'),
      full: !has(s, 'full')
    },
    harbour: { gull: clear, ferry: clear, light: clear, sign: clear, booth: clear, captain: s.weather === 'sun' || s.weather === 'wind' },
    pub: {},
    square: { church: clear, hat: clear, hill: clear, banner: clear, gull: clear && !s.flags.gullGone }
  };
  return SPOTS.filter(spot => PLACES[s.place][spot] && there[s.place][spot] !== false);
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
  // The first time round it is a surprise, and after that he is ordering.
  const old = s.asked.includes(`moan.${s.weather}`);
  const beats: Beat[] = [
    ...paco(old ? `moan.${s.weather}2` : `moan.${s.weather}`),
    change(x => {
      if (!old) x.asked.push(`moan.${x.weather}`);
      x.weather = next;
    }, 'weather'),
    ...paco(old ? `turned.${next}2` : `turned.${next}`)
  ];
  if (next === 'rain' && s.place === 'beach' && !s.flags.cowGone) {
    beats.push(cue('moo'), ...say('cow', 'cow.leaves'), cue('leaves'), flag('cowGone'), ...paco('cow.gone'));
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
  return [...goTo('harbour'), ...(s.flags.sawHarbour ? [] : [flag('sawHarbour'), ...paco('harbour.first')])];
}

/** A short scene somewhere else, as the picture goes to look and comes back. */
function meanwhile(...beats: Beat[]): Beat[] {
  return [
    change(s => void (s.away = true), 'meanwhile'),
    ...say('title', 'mean.title'),
    ...beats,
    change(s => void (s.away = false), 'back')
  ];
}

function pub(s: Story): Beat[] {
  if (!s.flags.quest) return paco('door.why');
  if (!has(s, 'boot')) return paco('door.rule', 'door.shoe');
  if (s.flags.sawPub) return [cue('door'), ...goTo('pub')];
  return [
    ...paco('door.boot'),
    cue('door'),
    ...goTo('pub'),
    flag('sawPub'),
    ...say('crowd', 'pub.crowd'),
    ...paco('pub.paco'),
    cue('hum'),
    ...say('crowd', 'pub.hum'),
    ...say('lawyer', 'pub.lawyer'),
    ...say('dolors', 'pub.dolors'),
    ...paco('pub.who'),
    ...say('dolors', 'pub.sink')
  ];
}

/** Up the steps to the square, which nobody climbs for the exercise. */
function climb(s: Story): Beat[] {
  if (!s.flags.quest) return paco('up.why');
  if (s.flags.sawSquare) return goTo('square');
  // It is worth seeing, and the island knows it: no fog the first time.
  const lifts = s.weather === 'fog';
  return [
    ...(lifts ? [...paco('sq.clears'), change(x => void (x.weather = 'sun'), 'weather')] : []),
    ...goTo('square'),
    flag('sawSquare'),
    ...say('tower', 'sq.crowd'),
    ...paco('sq.paco'),
    ...say('hamish', 'sq.hamish'),
    ...say('tower', 'sq.booked', 'sq.since'),
    ...say('nuria', 'sq.nuria')
  ];
}

/** Out of the pub, and the first time the picture goes up the hill to see who is watching. */
function out(s: Story): Beat[] {
  if (s.flags.meanwhile) return goTo('harbour');
  return [
    ...goTo('harbour'),
    flag('meanwhile'),
    ...meanwhile(
      ...say('avia', 'mean.thin'),
      ...say('ferran', 'mean.soup'),
      ...say('avia', 'mean.sent'),
      ...say('ferran', 'mean.passes'),
      ...say('dog', 'mean.dog'),
      ...say('avia', 'mean.eat')
    )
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
  captain: ['fare', 'where', 'night', 'left', 'home'],
  fisher: ['bite', 'boots', 'night', 'name'],
  mum: ['food', 'money', 'casks', 'home'],
  hamish: ['caber', 'night', 'kilt', 'sport'],
  nuria: ['strike', 'gull', 'top', 'night'],
  quim: [],
  dolors: [],
  tomato: ['rub', 'slice']
};

/** What Paco can say, while he is talking to somebody. */
export function choices(s: Story): Choice[] {
  const who = s.talk;
  if (!who) return [];
  if (who === 'quim' || who === 'dolors') {
    if (s.duel.excuse) {
      return [...s.answers.map(id => ({ id, line: `an.${id}` as LineKey })), { id: 'pay', line: 'an.pay' }, { id: 'um', line: 'an.um' }];
    }
    return [...s.excuses.map(id => ({ id, line: `ex.${id}` as LineKey })), { id: 'bye', line: 'ask.quim.bye' }];
  }
  const ids = [...ASK[who].filter(id => !s.asked.includes(`${who}.${id}`)), ...(who === 'hamish' ? ['throw'] : []), 'bye'];
  return ids.map(id => ({ id, line: `ask.${who}.${id}` as LineKey }));
}

const learn = (list: 'excuses' | 'answers', id: Excuse): Beat =>
  change(s => {
    if (!s[list].includes(id)) s[list].push(id);
  });

/** Quim teaches it by winning. He goes first with the ones Paco has not heard. */
function practise(s: Story, id: string): Beat[] {
  if (!s.duel.excuse) {
    const mine = id as Excuse;
    const fresh = !s.answers.includes(mine);
    const next = EXCUSES.find(e => !s.excuses.includes(e)) ?? EXCUSES.find(e => !s.answers.includes(e) && e !== mine) ?? EXCUSES[s.turn % EXCUSES.length];
    const beats = [...paco(`ex.${mine}`), ...say('quim', `an.${mine}`), ...(fresh ? [learn('answers', mine), ...paco(oneOf(s, 'duel.mine1', 'duel.mine2', 'duel.mine3'))] : [])];
    if (fresh && s.answers.length === EXCUSES.length - 1) return [...beats, change(x => void (x.talk = null)), ...say('quim', 'quim.ready')];
    return [...beats, ...say('quim', 'duel.turn', `ex.${next}`), learn('excuses', next), change(x => void (x.duel.excuse = next))];
  }
  return [
    ...paco(`an.${id}` as LineKey),
    ...say('quim', id === s.duel.excuse ? oneOf(s, 'duel.good1', 'duel.good2', 'duel.good3') : id === 'pay' ? 'duel.pay' : oneOf(s, 'duel.bad1', 'duel.bad2', 'duel.bad3')),
    change(x => void (x.duel.excuse = null))
  ];
}

/** Which excuse Dolors has next: all six, round and round. */
const after = (e: Excuse, by: number): Excuse => EXCUSES[(EXCUSES.indexOf(e) + by) % EXCUSES.length];

/** The real thing. She has no mercy and she has a sink. */
function battle(s: Story, id: string): Beat[] {
  const now = s.duel.excuse!;
  const won = id === now;
  const right = s.duel.right + Number(won);
  const wrong = s.duel.wrong + Number(!won);
  const beats = paco(`an.${id}` as LineKey);
  const over = change(x => {
    x.talk = null;
    x.duel = { excuse: null, right: 0, wrong: 0 };
  });
  if (wrong >= TO_LOSE) {
    return [...beats, over, ...say('dolors', id === 'pay' ? 'dol.pay' : 'dol.lost'), cue('plates'), ...paco(oneOf(s, 'wash.dream', 'wash.film', 'wash.pan')), ...say('dolors', 'wash.missed')];
  }
  if (right < TO_WIN) {
    const next = after(now, 1);
    return [
      ...beats,
      ...say('dolors', won ? oneOf(s, 'dol.hit1', 'dol.hit2', 'dol.hit3') : id === 'pay' ? 'dol.pay' : 'dol.miss', `ex.${next}`),
      change(x => void (x.duel = { excuse: next, right, wrong }))
    ];
  }
  return [
    ...beats,
    over,
    ...say('dolors', 'dol.beaten'),
    cue('bill'),
    ...say('dolors', 'bill.water', 'bill.polite', 'bill.taste', 'bill.compare', 'bill.same', 'bill.donkey', 'bill.all', 'bill.speech', 'bill.paid'),
    ...paco('bill.all2'),
    ...say('dolors', 'bill.hat'),
    ...paco('bill.hat2'),
    ...say('dolors', 'bill.steeple', 'bill.bread'),
    flag('bill')
  ];
}

export function choose(s: Story, id: string): Beat[] {
  const who = s.talk;
  if (!who || !choices(s).some(c => c.id === id)) return [];
  if (who === 'quim' && id !== 'bye') {
    s.turn++;
    return practise(s, id);
  }
  if (who === 'dolors') {
    s.turn++;
    return battle(s, id);
  }
  const asked = paco(`ask.${who}.${id}` as LineKey);
  if (id === 'bye') return [...asked, change(x => void (x.talk = null)), ...(who === 'tomato' ? [] : say(who, `tell.${who}.bye`))];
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
      return [...asked, mark, ...say('fisher', 'tell.fisher.boots'), ...paco('boots.right'), ...say('fisher', 'boots.all'), ...paco('boots.no'), ...say('fisher', 'boots.trade')];
    case 'fisher.night':
      return [...asked, mark, ...say('fisher', 'tell.fisher.night')];
    case 'captain.left':
      return [...asked, mark, ...say('captain', 'tell.captain.left', 'left.bottle'), ...paco('left.where'), ...say('captain', 'left.far')];
    case 'mum.food':
      return [...asked, mark, ...say('mum', 'tell.mum.food'), ...paco('food.veg'), ...say('mum', 'food.war', 'food.lentil')];
    case 'mum.money':
      return [...asked, mark, ...say('mum', 'tell.mum.money'), ...paco('money.party'), ...say('mum', 'money.war')];
    case 'mum.casks':
      return [...asked, mark, ...say('mum', 'tell.mum.casks'), ...paco('casks.know'), ...say('mum', 'casks.coat')];
    case 'mum.home':
      return [...asked, mark, ...say('mum', 'tell.mum.home', 'home.oil')];
    case 'hamish.caber':
      return [...asked, mark, ...say('hamish', 'tell.hamish.caber'), ...paco('caber.shame'), ...say('hamish', 'caber.weigh')];
    case 'hamish.night':
      return [...asked, mark, ...say('hamish', 'tell.hamish.night'), ...paco('caber.no'), ...say('hamish', 'caber.crying')];
    case 'hamish.kilt':
      return [...asked, mark, ...say('hamish', 'tell.hamish.kilt')];
    case 'hamish.sport':
      return [...asked, mark, ...say('hamish', 'tell.hamish.sport'), ...paco('sport.far'), ...say('hamish', 'sport.straight')];
    case 'hamish.throw':
      return throwMe(s);
    case 'nuria.strike':
      return [...asked, mark, ...say('nuria', 'tell.nuria.strike', 'strike.demands')];
    case 'nuria.gull':
      return [...asked, mark, ...say('nuria', 'tell.nuria.gull', 'gull.fish')];
    case 'nuria.top':
      return [...asked, mark, ...say('nuria', 'tell.nuria.top'), ...paco('top.scared'), ...say('nuria', 'top.uncles')];
    case 'nuria.night':
      return [...asked, mark, ...say('nuria', 'tell.nuria.night'), ...paco('nuria.age'), ...say('nuria', 'nuria.window')];
    case 'tomato.rub':
      return [...asked, change(x => void (x.talk = null)), lose('tomato'), lose('bread'), gain('rubbed'), ...paco('rub.done')];
    case 'tomato.slice':
      return [
        ...asked, change(x => void (x.talk = null)), cue('gasp'), ...say('title', 'slice.silence'),
        ...(s.place === 'square' ? [...say('nuria', 'slice.nuria'), ...paco('slice.panic'), ...say('nuria', 'slice.uncle')] : paco('slice.alone')),
        lose('tomato'), ...paco('slice.eat')
      ];
    default:
      return [...asked, mark, ...say('fisher', 'tell.fisher.name')];
  }
}

/** Being a caber: the weather, the tower, the paperwork and the tenant all have to agree. */
function throwMe(s: Story): Beat[] {
  const asked = paco('ask.hamish.throw');
  const hang = change(x => void (x.talk = null));
  if (!has(s, 'list')) return [...asked, ...say('hamish', 'throw.writing', 'throw.incident')];
  const signed = s.flags.agreed ? [] : [...say('hamish', 'throw.writing'), ...paco('throw.list'), ...say('hamish', 'throw.deal'), flag('agreed')];
  if (!s.flags.fed) return [...asked, ...signed, ...say('hamish', 'throw.catch'), ...say('tower', 'throw.nuria')];
  if (s.weather === 'fog') return [...asked, ...signed, ...say('hamish', 'throw.fog')];
  if (s.weather === 'rain') return [...asked, ...signed, ...say('hamish', 'throw.rain')];
  if (s.weather === 'sun') {
    return [...asked, ...signed, hang, ...say('hamish', 'throw.hup'), cue('short'), ...paco('throw.wet'), ...say('nuria', 'throw.two'), ...say('hamish', 'throw.wind')];
  }
  if (!s.flags.gullGone) {
    return [...asked, ...signed, hang, ...say('hamish', 'throw.hup'), cue('throw'), ...say('gull', 'gull.says'), cue('short'), ...paco('throw.tenant'), ...say('nuria', 'throw.five')];
  }
  return [
    ...asked, ...signed, hang,
    ...say('hamish', 'throw.hup'),
    cue('throw'),
    ...paco('hat.got'),
    ...say('nuria', 'hat.nine'),
    ...paco('hat.inside'),
    cue('pancetta'),
    ...paco('hat.pancetta', 'hat.idiot', 'hat.receipt', 'hat.given'),
    ...say('hamish', 'hat.down'),
    ...paco('hat.how'),
    ...meanwhile(...say('dog', 'mean.sniff'), ...say('avia', 'mean.what'), ...say('ferran', 'mean.pancetta'), ...say('avia', 'mean.table')),
    flag('done'),
    cue('end')
  ];
}

/** The strike has demands, and this is the answer to them. */
function feed(s: Story, item: 'sandwich' | 'fishy' | 'rubbed' | 'bread'): Beat[] {
  if (s.flags.fed) return say('nuria', 'feed.full');
  if (item === 'bread') return say('nuria', 'feed.dry');
  if (item === 'rubbed') return say('nuria', 'feed.nooil');
  if (item === 'fishy') return [...say('nuria', 'feed.fish'), ...paco('feed.while'), ...say('nuria', 'feed.tell', 'feed.him')];
  return [
    lose('sandwich'),
    ...say('nuria', 'feed.good', 'feed.over'),
    flag('fed'),
    cue('cheer'),
    ...say('tower', 'feed.up'),
    ...paco('feed.short'),
    ...say('tower', 'feed.three')
  ];
}

/** The gull keeps house in the hat, and everybody has a price. His is fish. */
function lure(s: Story): Beat[] {
  if (s.place !== 'square') return paco('lure.later');
  return [lose('fishy'), ...paco('lure.here'), flag('gullGone'), ...say('gull', 'gull.mine'), ...paco('lure.gone')];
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
    case 'phone':
      return s.flags.metMum
        ? [cue('ring'), ...say('mum', 'mum.again'), change(x => void (x.talk = 'mum'))]
        : [cue('ring'), ...paco('mum.charges'), ...say('mum', 'mum.hello'), ...paco('mum.fine'), ...say('mum', 'mum.eaten'), flag('metMum'), change(x => void (x.talk = 'mum'))];
    case 'quim':
      return [
        ...(s.flags.metQuim ? say('quim', 'quim.again') : [...say('quim', 'quim.hello'), ...paco('quim.sport'), ...say('quim', 'quim.rules', 'quim.go')]),
        flag('metQuim'),
        change(x => {
          x.talk = 'quim';
          x.duel = { excuse: null, right: 0, wrong: 0 };
        })
      ];
    case 'dolors': {
      if (s.flags.bill) return say('dolors', oneOf(s, 'dol.after1', 'dol.after2'));
      const first = EXCUSES[s.turn % EXCUSES.length];
      return [
        ...(s.flags.metDolors ? say('dolors', 'dol.again') : [...paco('dol.ask'), ...say('dolors', 'dol.volumes', 'dol.beat')]),
        ...(s.answers.length < TO_WIN ? say('dolors', 'dol.green') : []),
        flag('metDolors'),
        ...say('dolors', `ex.${first}`),
        change(x => {
          x.talk = 'dolors';
          x.duel = { excuse: first, right: 0, wrong: 0 };
        })
      ];
    }
    case 'granny':
      return s.flags.dominoes ? say('granny', 'gran.won') : [...say('granny', 'gran.hello', 'gran.missing'), ...paco('gran.ill'), ...say('granny', 'gran.who')];
    case 'lawyer':
      return [...say('lawyer', 'law.hello'), ...paco('law.under'), ...say('lawyer', 'law.close')];
    case 'donkey':
      return [...paco('talk.donkey'), cue('bray'), ...say('donkey', 'donkey.says'), ...paco('talk.donkey2')];
    case 'nuria':
      return [...say('nuria', s.flags.fed ? 'nuria.up' : s.flags.metNuria ? 'nuria.again' : 'nuria.hello'), flag('metNuria'), change(x => void (x.talk = 'nuria'))];
    case 'hamish':
      return [...say('hamish', s.flags.metHamish ? 'hamish.again' : 'hamish.hello'), flag('metHamish'), change(x => void (x.talk = 'hamish'))];
    case 'tower':
      return say('tower', s.flags.fed ? 'tower.up' : 'tower.wait');
    case 'band':
      return [...say('piper', 'piper.hello'), ...paco('piper.know'), ...say('piper', 'piper.only')];
    case 'crab':
      return paco(has(s, 'list') ? 'talk.crab2' : 'talk.crab');
    case 'bollard':
      return paco('talk.bollard', 'talk.bollard2');
    case 'statue':
    case 'cat':
    case 'portrait':
    case 'castle':
      return paco(`talk.${spot}`);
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
    case 'loaf':
      if (!s.flags.bill) return say('dolors', 'take.loafNo');
      return has(s, 'bread') ? paco('take.loafMore') : [gain('bread'), ...paco('take.loaf')];
    case 'crab':
      return paco(has(s, 'list') ? 'take.crab' : 'take.bottle');
    case 'bottles':
      return say('dolors', 'take.bottles');
    case 'eggs':
    case 'cat':
    case 'pots':
    case 'poster':
    case 'hat':
    case 'chair':
    case 'trumpet':
      return paco(`take.${spot}`);
    case 'cow':
      return paco(has(s, 'empty') && has(s, 'full') ? 'take.cow' : 'take.cowNo');
    case 'gull':
      return paco('take.gull');
    case 'thistle':
      return has(s, 'towel') ? [gain('thistle'), ...paco('take.thistleSafe')] : paco('take.thistle');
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
    case 'dolors':
      return [...paco('moan.dolors'), ...say('dolors', 'moan.dolorsBack')];
    case 'granny':
      return [...paco('moan.granny'), ...say('granny', 'moan.grannyBack')];
    case 'hamish':
      return [...paco('moan.hamish'), ...say('hamish', 'moan.hamishBack')];
    case 'nuria':
      return [...paco('moan.nuria'), ...say('nuria', 'moan.nuriaBack')];
    case 'phone':
      return paco('moan.phone');
    case 'pipes':
    case 'menu':
    case 'stall':
    case 'up':
    case 'sink':
    case 'band':
    case 'hill':
      return paco(`moan.${spot}`);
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
  if (spot === 'crab' && item === 'thistle') {
    return has(s, 'list')
      ? paco('talk.crab2')
      : [...paco('crab.swap'), lose('thistle'), ...say('crab', 'crab.snip'), gain('list'), ...paco('crab.bottle', 'crab.letter', 'crab.list', 'crab.hand')];
  }
  if (spot === 'crab') return paco('crab.no');
  if (spot === 'thistle' && item === 'towel') return takeIt(s, spot);
  // Whatever is still on the bar or the stall is as good as what he has of it.
  if (spot === 'loaf' && item === 'tomato') return has(s, 'bread') ? rub(s) : takeIt(s, spot);
  if (spot === 'tomatoes' && item === 'bread') return has(s, 'tomato') ? rub(s) : takeIt(s, spot);
  if (spot === 'shop' && (item === 'button' || item === 'receipt')) return paco(item === 'button' ? 'give.shopButton' : 'give.shopReceipt');
  if (spot === 'granny' && item === 'button') {
    return [
      ...paco('gran.button'), ...say('granny', 'gran.holes'), lose('button'), flag('dominoes'), ...say('granny', 'gran.double'),
      ...say('lawyer', 'gran.legal'), ...say('granny', 'gran.oil'), gain('goodoil'), ...paco('gran.thanks')
    ];
  }
  if (spot === 'nuria' && (item === 'sandwich' || item === 'fishy' || item === 'rubbed' || item === 'bread')) return feed(s, item);
  if (spot === 'nuria' && item === 'tomato') return say('nuria', 'feed.tomato');
  if ((spot === 'gull' || spot === 'hat') && item === 'fishy') return spot === 'hat' && s.flags.gullGone ? null : lure(s);
  if (spot === 'gull' && item === 'sandwich') return paco('lure.veg');
  if (spot === 'hamish' && item === 'list') return throwMe(s);
  if (spot === 'donkey' && (item === 'tomato' || item === 'bread')) return [cue('bray'), ...paco('give.donkey')];
  if (spot === 'fire' && item === 'receipt') return paco('give.fire');
  if (spot === 'sink' && item === 'towel') return say('dolors', 'give.sinkTowel');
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

/** Bread and tomato, and the question of what one does with a tomato. */
function rub(s: Story): Beat[] {
  return has(s, 'rubbed') ? paco('make.one') : [...paco('make.how'), change(x => void (x.talk = 'tomato'))];
}

/** Two things he is carrying, one used on the other. */
export function combine(s: Story, one: Item, two: Item): Beat[] {
  if (s.talk || s.flags.done || one === two || !has(s, one) || !has(s, two)) return [];
  s.turn++;
  const both = (a: Item, b: Item) => (one === a && two === b) || (one === b && two === a);
  if (both('tomato', 'bread')) return rub(s);
  if (both('rubbed', 'oil')) return has(s, 'fishy') ? paco('make.one') : [lose('rubbed'), lose('oil'), gain('fishy'), ...paco('make.fishy')];
  if (both('rubbed', 'goodoil')) return [lose('rubbed'), lose('goodoil'), gain('sandwich'), ...paco('make.good')];
  if (both('bread', 'oil') || both('bread', 'goodoil')) return paco('make.first');
  if (both('oil', 'goodoil')) return paco('make.oils');
  if (both('tin', 'bread')) return paco('make.tin');
  if (both('empty', 'full')) return paco('make.casks');
  return shrug(s, 'with');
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
      if (spot === 'gull' && s.place === 'square') return paco('look.gullHat');
      if (spot === 'hat' && !s.flags.bill) return paco('look.hatWhy');
      if (spot === 'crab' && has(s, 'list')) return paco('look.crab2');
      if (spot === 'tower' && s.flags.fed) return paco('look.tower2');
      if (spot === 'hill' && s.place === 'square') return paco('look.hillNear');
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
      if (spot === 'up') return climb(s);
      if (spot === 'down') return goTo('harbour');
      if (spot === 'out') return out(s);
      if (spot === 'phone') return talkTo(s, 'phone')!;
      if (spot === 'sink') return [cue('plates'), ...paco('use.sink'), ...say('dolors', 'wash.missed')];
      if (spot === 'hill') return paco(s.place === 'square' ? 'use.hill' : 'look.hill');
      if (spot === 'fountain' || spot === 'pipes' || spot === 'wreck' || spot === 'castle' || spot === 'stall' || spot === 'trumpet') return paco(`use.${spot}`);
      if (spot === 'door') return pub(s);
      if (spot === 'empty' || spot === 'full') return useCask(s, spot);
      if (spot === 'sea') return paco('use.sea');
      if (spot === 'ferry') return paco('use.ferry');
      return shrug(s, 'use');
    case 'give':
      return shrug(s, 'give');
  }
}

/** What Fernando promised, and which of it Paco has seen to: the list is also the player's. */
function promises(s: Story): LineKey[] {
  const kept: [LineKey, LineKey, boolean][] = [
    ['promise.fish', 'kept.fish', has(s, 'boot')],
    ['promise.bill', 'kept.bill', !!s.flags.bill],
    ['promise.nuria', 'kept.nuria', !!s.flags.fed],
    ['promise.caber', 'kept.caber', !!s.flags.agreed]
  ];
  return [...kept.map(([open, done, yes]) => (yes ? done : open)), 'promise.hat'];
}

/** Something done to a thing he is carrying. */
export function handle(s: Story, verb: Verb, item: Item): Beat[] {
  if (s.talk || s.flags.done || !has(s, item)) return [];
  s.turn++;
  if (verb === 'look' && item === 'list') return paco('item.list.look', ...promises(s));
  if (verb === 'look') return paco(`item.${item}.look`);
  if (verb === 'use' && (item === 'empty' || item === 'full')) return useCask(s, item);
  if (verb === 'use' && item === 'boot') return paco('use.boot');
  if (verb === 'use' && item === 'tomato') return paco('use.tomato');
  if (verb === 'use' && item === 'list') return paco('use.list');
  if (verb === 'use' && (item === 'sandwich' || item === 'fishy')) return paco('use.sandwich');
  if (verb === 'moan' && item === 'list') return paco('moan.list');
  if (verb === 'moan' && (item === 'empty' || item === 'full')) return paco(`moan.${item}`);
  if (verb === 'take') return paco('no.takeHeld');
  return shrug(s, verb);
}

const WAYS: Spot[] = ['path', 'back', 'door', 'up', 'down', 'out', 'phone'];
const PEOPLE: Spot[] = ['captain', 'fisher', 'dolors', 'quim', 'granny', 'lawyer', 'hamish', 'nuria', 'tower', 'band'];

/** What a plain tap does: the way out is walked, a person is spoken to and anything else is looked at. */
export function plain(spot: Spot): Verb {
  if (WAYS.includes(spot)) return 'use';
  return PEOPLE.includes(spot) ? 'talk' : 'look';
}

/** A story read back from the device, or null if it is not one this version can carry on. */
export function restore(text: string | null): Story | null {
  if (!text) return null;
  try {
    const raw = JSON.parse(text) as Partial<Story>;
    if (!raw || !PLACE_NAMES.includes(raw.place as Place) || !raw.weather || !Object.hasOwn(SPITE, raw.weather)) return null;
    if (!Array.isArray(raw.items) || !Array.isArray(raw.asked) || typeof raw.flags !== 'object' || !raw.flags) return null;
    const flags: Story['flags'] = {};
    for (const f of FLAGS) if (raw.flags[f]) flags[f] = true;
    if (flags.done) return null;
    const fresh = createStory();
    return {
      place: raw.place!,
      weather: raw.weather,
      items: [...new Set(raw.items)].filter(i => ITEMS.includes(i)),
      flags,
      talk: null,
      asked: raw.asked.filter(a => typeof a === 'string'),
      turn: Number(raw.turn) || 0,
      // An older story has none of these, and starts with the two everybody knows.
      excuses: EXCUSES.filter(e => fresh.excuses.includes(e) || (Array.isArray(raw.excuses) && raw.excuses.includes(e))),
      answers: EXCUSES.filter(e => Array.isArray(raw.answers) && raw.answers.includes(e)),
      duel: fresh.duel,
      away: false
    };
  } catch {
    return null;
  }
}
