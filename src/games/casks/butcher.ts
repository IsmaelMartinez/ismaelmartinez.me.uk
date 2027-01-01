/**
 * The one against. The whole island gave up meat by three hundred and eleven
 * votes to one, and everybody voted for it so as not to upset the others. In
 * the fog they come to the butcher's one at a time to tell a ham about it, and
 * the ham is Paco. Then somebody complains about the fog.
 */
import {
  again, ask, asked, change, cue, flag, gain, has, lose, oneOf, paco, say, talk, times,
  type Beat, type Item, type Speaker, type Story, type Verb
} from './beats';
import { atCarmes } from './echoes';
import type { LineKey } from './lines/en';
import type { Spot } from './places';
import { chat } from './talk';
import { goTo } from './ways';

/** Whether the captain still has a tide to wait for: from the last of the dishes until the island has eaten. */
export const detained = (s: Story): boolean => !!s.flags.washed && !s.flags.against;

/** What she says to a man with a cask, a table and nothing else to do. */
export function tide(s: Story): Beat[] {
  if (s.flags.tide) return chat(s, 'captain', 'tide.again', 'tide.again');
  return [...say('captain', 'tide.ten'), ...paco('tide.made'), ...say('captain', 'tide.stall'), flag('tide')];
}

/** Quim has had it nine years, and it has cost him nothing. */
export const quimKey = (): Beat[] => [
  ...say('quim', 'tell.regular.one'), gain('key'), ...say('quim', 'key.nine'), ...paco('key.and'), ...say('quim', 'key.like'), ...paco('key.try'), ...say('quim', 'key.lock')
];

/** In by the front, and the first time with the key. */
export function openUp(s: Story): Beat[] {
  if (s.flags.sawButcher) return [cue('door'), ...goTo(s, 'butcher')];
  return [
    ...paco('key.turns'), lose('key'), cue('door'), ...goTo(s, 'butcher'), flag('sawButcher'),
    ...say('title', 'shut.bell'), ...paco('shut.smell', 'shut.hams'), cue('choir'), ...say('title', 'shut.hook'), ...paco('shut.hello')
  ];
}

/** Whoever comes in by themselves, in the order they come. The first of them finds only Paco. */
export const CALLERS = ['hamish', 'dolors', 'fisher', 'quim'] as const;
export type Caller = (typeof CALLERS)[number];
/** What it takes to get it out of each of them. */
export const HAM_SAYS: Record<Caller, string> = { hamish: 'nothing', dolors: 'hand', fisher: 'warm', quim: 'free' };
const ENTERS: Record<Caller, readonly (readonly [Speaker, ...LineKey[]])[]> = {
  hamish: [['title', 'in.hamish'], ['hamish', 'ham.look', 'ham.cow', 'ham.hear']],
  dolors: [['title', 'in.dolors'], ['dolors', 'ham.cloth', 'ham.fat', 'ham.kilt'], ['title', 'ham.cries'], ['dolors', 'ham.cry']],
  fisher: [['title', 'in.fisher'], ['fisher', 'ham.evening'], ['title', 'ham.four'], ['fisher', 'ham.chop', 'ham.knew']],
  quim: [['title', 'in.quim'], ['quim', 'ham.five', 'ham.interest', 'ham.mine']]
};
const told = (lines: readonly (readonly [Speaker, ...LineKey[]])[]): Beat[] => lines.flatMap(([who, ...keys]) => say(who, ...keys));
const hook = (who: Caller): Beat => talk(`hook${CALLERS.indexOf(who) + 1}` as 'hook1');
const enter = (who: Caller): Beat[] => [cue('bell'), ...told(ENTERS[who]), hook(who)];

/** What each of them has to say when a ham has said the right thing, and what becomes of them. */
const OWNS_UP: Record<Caller, readonly (readonly [Speaker, ...LineKey[]])[]> = {
  hamish: [['hamish', 'own.knew', 'own.wanted'], ['title', 'own.tear'], ['hamish', 'own.shove']],
  dolors: [['hamish', 'own.holding'], ['dolors', 'own.who'], ['paco', 'own.other'], ['dolors', 'own.both', 'own.salt', 'own.door'], ['paco', 'own.up']],
  fisher: [['title', 'own.swallow'], ['fisher', 'own.sit', 'own.under']],
  quim: [['quim', 'own.say'], ['title', 'own.count'], ['quim', 'own.me'], ['title', 'own.breath'], ['quim', 'own.breathing'], ['paco', 'own.fresh']]
};

/** Up among the hams, which is no use while anybody can see who is coming in. */
function hide(s: Story): Beat[] {
  if (s.weather !== 'fog') {
    return [
      flag('hiding', 'take'), ...paco('hide.up'), ...(s.weather === 'sun' ? [...say('hamish', 'hide.sun')] : say('title', s.weather === 'rain' ? 'hide.rain' : 'hide.wind')),
      ...paco(times(s, 'hid') ? 'hide.see2' : 'hide.see'), again('hid'), change(x => void delete x.flags.hiding)
    ];
  }
  const next = CALLERS.find(who => !asked(s, `ham.${who}`)) ?? 'quim';
  return [flag('hiding', 'take'), ...paco(next === 'hamish' ? 'hide.up' : 'hide.back'), ...enter(next)];
}

/** What a ham says, and what is said to it. Each thing can be said once, and one of them is right. */
export function hooked(s: Story, id: string): Beat[] {
  const n = Number(s.talk!.at(-1));
  const who = CALLERS[n - 1];
  const put = [...paco(`ask.hook${n}.${id}` as LineKey), ask(`hook${n}.${id}`)];
  if (id !== HAM_SAYS[who]) return [...put, ...say(who, `tell.hook${n}.${id}` as LineKey), ...(who === 'dolors' && id === 'curing' ? [...say('hamish', 'cure.no'), ...say('dolors', 'cure.hush')] : [])];
  const said = [...put, ...told(OWNS_UP[who]), ask(`ham.${who}`)];
  const next = CALLERS[n];
  if (next) return [...said, talk(null), ...enter(next)];
  return [
    ...said, talk(null), cue('bell'), ...say('title', 'pack.bell'), cue('bell'), ...say('crowd', 'pack.sorry'), ...say('hamish', 'pack.queue'),
    change(x => {
      delete x.flags.hiding;
      x.flags.packed = true;
    }), ...say('title', 'pack.dark', 'pack.knock'), ...paco('pack.hollow'), ...say('title', 'pack.back'), ...paco('pack.say')
  ];
}

/** The sun comes in, and they see one another. */
export function aired(s: Story, next: Story['weather']): Beat[] {
  if (!s.flags.packed || s.flags.aired || next !== 'sun') return [];
  return [
    flag('aired', 'gasp'), ...say('title', 'air.see', 'air.hooks'), ...say('hamish', 'air.hand'), ...paco('air.paco'), ...say('hamish', 'air.never'),
    ...say('dolors', 'air.polite'), ...say('hamish', 'air.so'), ...say('crowd', 'air.we'), ...say('granny', 'air.twice'), ...say('lawyer', 'air.abstain'),
    ...paco('air.nine'), ...say('hamish', 'air.upset'), ...paco('air.others'), talk('others')
  ];
}

/** Whoever may be pointed at, and how many of them he has to point at himself. */
const SUSPECTS = ['hamish', 'dolors', 'granny', 'lawyer', 'quim'] as const;
const POINTS = 3;
/** He points at somebody, and it is not them. In the end he asks all of them at once. */
export function others(s: Story, id: string): Beat[] {
  const put = [...paco(`ask.others.${id}` as LineKey), ask(`others.${id}`)];
  const says = (who: string): Beat[] => say(who === 'quim' ? 'title' : (who as Speaker), `tell.others.${who}` as LineKey);
  if (id !== 'all') {
    const left = SUSPECTS.filter(who => who !== id && !asked(s, `others.${who}`));
    // By the third everybody knows what is coming, and whoever is left does not wait to be pointed at.
    const rest = left.length > SUSPECTS.length - POINTS ? [] : left.flatMap(who => [...says(who), ask(`others.${who}`)]);
    return [...put, ...says(id), ...rest];
  }
  return [
    ...put, talk(null),
    ...say('dolors', 'air.one'), ...say('title', 'air.glass'), ...say('hamish', 'air.stood'), ...say('quim', 'air.bill'),
    cue('bell'), ...say('nuria', 'air.shop'), ...paco(asked(s, 'told.veg') ? 'air.butcher' : 'air.butcher2'), ...say('carme', 'air.am', 'air.asked', 'air.friday'), ...paco('air.where'), ...say('carme', 'air.dog'), ...say('nuria', 'air.meant'),
    ...say('carme', 'air.yours'), ...say('quim', 'air.pays'), cue('gasp'), ...say('title', 'air.faints'),
    ...say('title', 'air.sleeves'), ...say('carme', 'air.mind'), ...paco('air.first')
  ];
}

/** Whoever is standing about, and how many things they have to say. */
const GUESTS: readonly Spot[] = ['hamish', 'dolors', 'fisher', 'quim', 'granny', 'lawyer', 'captain', 'nuria', 'carme'];

/** What each of them had in a pocket, in case. */
function brings(s: Story, who: Spot, item: Item, made: readonly Item[], ...lines: [LineKey, LineKey]): Beat[] | null {
  if (s.flags.vegFed || has(s, item) || made.some(i => has(s, i))) return null;
  return [...say(who as Speaker, lines[Math.min(1, times(s, `got.${item}`))]), again(`got.${item}`), gain(item)];
}

/** What he would be given by any of them as things stand, if anything. */
const pocketed = (s: Story, who: Spot): Beat[] | null =>
    who === 'dolors' ? brings(s, who, 'bread', ['rubbed', 'sandwich'], 'got.bread', 'got.bread2')
    : who === 'fisher' ? brings(s, who, 'tomato', ['rubbed', 'sandwich'], 'got.tomato', 'got.tomato2')
    : who === 'granny' ? brings(s, who, 'goodoil', ['sandwich'], 'got.oil', 'got.oil2')
    : null;

function guest(s: Story, who: Spot): Beat[] {
  const given = pocketed(s, who);
  if (given) return given;
  if (who === 'nuria' || who === 'carme') return say(who, `party.${who}${s.flags.vegFed ? 'Fed' : ''}` as LineKey);
  return [...say(who as Speaker, `party.${who}${times(s, `party.${who}`) % 2 ? 2 : ''}` as LineKey), again(`party.${who}`)];
}

/** What there is to eat there, for whoever it is held out to. */
const FOOD: readonly Item[] = ['bread', 'tomato', 'goodoil', 'oil', 'rubbed', 'fishy', 'sandwich'];
/** Whoever has what it lacks gives him that, as they would if he had asked. Nobody else takes any of it before the two who have waited. */
function heldOut(s: Story, who: Spot, item: Item): Beat[] {
  if (!FOOD.includes(item) || s.flags.vegFed) return say('title', 'party.any');
  const given = pocketed(s, who);
  // Those two are the ones who have waited, and nobody need be pointed at them.
  if (!given) return say('title', who === 'nuria' || who === 'carme' ? 'party.any' : 'party.them');
  const sees = who === 'granny' ? (item === 'bread' || item === 'rubbed' ? 'got.dry' : null) : who === 'fisher' ? (item === 'bread' ? 'got.just' : null) : item === 'tomato' ? 'got.loose' : null;
  return [...(sees ? say(who as Speaker, sees) : []), ...given];
}

/** The two at the door go first, and are done properly. */
function serve(s: Story, item: Item): Beat[] | null {
  if (s.flags.vegFed) return null;
  if (item === 'bread' || item === 'tomato') return say('nuria', 'veg.dry');
  if (item === 'rubbed') return say('carme', 'veg.nooil');
  if (item === 'fishy') return say('nuria', 'veg.fish');
  if (item !== 'sandwich') return null;
  return [
    lose('sandwich'), ...say('title', 'veg.half'), cue('eat'), ...say('nuria', 'veg.first'), ...say('carme', 'veg.counter'), flag('vegFed'), ...paco('veg.now')
  ];
}

/** One steak, and the question of what one does with it. */
export function carve(s: Story, id: string): Beat[] {
  const put = [...paco(`ask.steak.${id}` as LineKey), ask(`steak.${id}`)];
  if (id === 'whole') return [...put, ...say('title', 'tell.steak.whole'), ...paco('whole.asking')];
  if (id === 'rub') return [...put, cue('gasp'), ...say('nuria', 'tell.steak.rub')];
  return [
    ...put, talk(null), ...say('title', 'cut.plate', 'cut.knife', 'cut.thin'), cue('eat'), ...say('hamish', 'cut.hamish'), ...say('dolors', 'cut.dolors'), ...say('fisher', 'cut.fisher'), ...say('lawyer', 'cut.lawyer'),
    ...say('title', 'crumb.one'), cue('choir'), ...paco('crumb.hello'), ...say('quim', 'crumb.quim'), ...say('granny', 'crumb.granny'), ...say('title', 'crumb.choir'),
    ...paco('crumb.goon'), ...say('nuria', 'crumb.did'), ...paco('crumb.smelled'), ...say('dolors', 'crumb.sit'), ...paco('crumb.minute'),
    ...paco('crumb.get'), ...say('crowd', 'crumb.no'), ...say('title', 'crumb.sits'), ...paco('crumb.bread'),
    ...say('nuria', 'crumb.half'), ...paco('crumb.who'), ...say('nuria', 'crumb.you'),
    ...say('carme', 'tue.open'), ...say('crowd', 'tue.crowd'), cue('cheer'), ...say('captain', 'tue.ten'), ...paco('tue.tide'), ...say('captain', 'tue.queue'),
    flag('against'), cue('door'), change(x => void (x.place = 'square'), 'place'), ...paco('tue.boat')
  ];
}

function steak(s: Story, verb: Verb): Beat[] {
  if (s.flags.aired) {
    if (!s.flags.vegFed) return paco(verb === 'look' ? 'look.steakParty' : verb === 'talk' ? 'steak.tell' : verb === 'moan' ? 'steak.wait' : verb === 'take' ? 'steak.reach' : 'steak.first');
    return verb === 'look' || verb === 'use' || verb === 'take' ? [...paco('steak.now'), talk('steak')] : paco('steak.tell');
  }
  switch (verb) {
    case 'look': return times(s, 'steak') % 2 ? [...paco('look2.steak'), again('steak')] : [cue('choir'), ...paco('look.steak', 'steak.learn'), again('steak')];
    case 'take': return paco('take.steak');
    case 'use': return paco('use.steak');
    case 'talk': return paco('talk.steak');
    case 'moan': return paco('moan.steak');
    default: return paco('steak.give');
  }
}

/** What she did behind that counter for nine years, and the customer she had for it: once each, after she has said what she is doing today. */
function sliced(s: Story): Beat[] | null {
  const on = again('carme');
  switch (times(s, 'carme')) {
    case 0: return [...say('carme', asked(s, 'week.fed') ? 'carme.list' : 'carme.airing'), on];
    case 1: return [...paco('carme.nine'), ...say('carme', 'carme.sliced'), ...paco('carme.what'), ...say('carme', 'carme.air'), ...paco('carme.back'), ...say('carme', 'carme.salty'), on];
    case 2: return [...say('carme', 'carme.heavy'), on];
    case 3: return [...say('carme', 'carme.journey'), ...paco('carme.owe'), ...say('carme', 'carme.nothing'), on];
    default: return null;
  }
}

/** Two things to be said of it, turn and turn about. */
const twice = (s: Story, one: LineKey, two: LineKey): Beat[] => [...paco(times(s, one) % 2 ? two : one), again(one)];

/** In the dark there is nobody there, and there are three hundred and ten of them. */
const dark = (s: Story): Beat[] => {
  const line = oneOf(s, 'dark.breathe', 'dark.sorry', 'dark.nobody');
  return line === 'dark.sorry' ? say('title', line) : paco(line);
};

/** Whatever is particular to it. The rest is as everywhere. */
export function butcher(s: Story, verb: Verb, spot: Spot, item?: Item): Beat[] | null {
  const { aired: light, packed, against } = s.flags;
  if (against) {
    const week = atCarmes(s, verb, spot, item);
    if (week) return week;
    const done = asked(s, 'week.fed');
    if (spot === 'street' && verb === 'use' && !item) return [cue('door'), ...goTo(s, 'square')];
    if (spot === 'carme') return verb === 'look' ? paco('look.carmeAfter') : (verb === 'talk' && !item && sliced(s)) || say('carme', oneOf(s, done ? 'carme.list' : 'carme.airing', 'carme.dog'));
    if (spot === 'hams' && verb === 'look') return paco('look.hamsAfter');
    if (spot === 'block' && verb === 'look') return paco('look.blockAfter');
    // It has had something to do, and it is not what it was.
    if (spot === 'scales' && item !== 'empty' && item !== 'full') return item || verb === 'give' ? paco('scales.anyAfter') : verb === 'look' ? twice(s, 'look.scalesAfter', 'look2.scalesAfter') : paco(`${verb}.scalesAfter`);
    if (spot === 'street' && verb === 'look') return twice(s, 'look.streetAfter', 'look2.streetAfter');
    if ((spot === 'hams' || spot === 'hooks') && verb === 'use') return paco('use.hamsAfter');
    if (spot === 'slate' && verb === 'look') return paco(done ? 'look.slateWeek' : 'look.slateAfter');
  } else if (light) {
    if (spot === 'street' && verb === 'use') return paco('party.door');
    if (GUESTS.includes(spot)) {
      if (item) return ((spot === 'nuria' || spot === 'carme') && serve(s, item)) || heldOut(s, spot, item);
      if (verb === 'look') return paco(`crowd.${spot}` as LineKey);
      return verb === 'moan' ? paco(oneOf(s, 'party.moan', 'party.moan2', 'party.moan3')) : guest(s, spot);
    }
    if ((spot === 'hams' || spot === 'hooks') && verb === 'use') return paco('party.hams');
  } else if (packed) {
    if (spot === 'sky' && (verb === 'moan' || verb === 'look')) return null;
    return spot === 'street' && verb === 'use' ? paco('dark.door') : dark(s);
  } else {
    if (spot === 'street' && verb === 'use' && !item) return [cue('door'), ...goTo(s, 'square')];
    if (spot === 'hams' && verb === 'use' && !item) return hide(s);
    // Nobody hides under a thing that size, nor behind a table, and there is a hook to spare.
    if (spot === 'hooks' && verb === 'use' && !item) return paco('use.hooks');
    if (spot === 'counter' && verb === 'use' && !item) return paco('use.counter', 'use.counter2');
    if (spot === 'hams' && item && item !== 'empty' && item !== 'full') return paco('give.hams');
  }
  if (spot === 'steak') return steak(s, item ? 'give' : verb);
  if (item === 'empty' || item === 'full') return spot === 'scales' ? paco('scales.cask') : null;
  if (item && spot === 'scales') return paco('scales.any');
  if (verb === 'use' && !item && (spot === 'counter' || spot === 'scales' || spot === 'urn' || spot === 'block')) return paco(`use.${spot}`);
  if (verb === 'take' && (spot === 'hams' || spot === 'block')) return paco(`take.${spot}`);
  if (verb === 'talk' && spot === 'hams') return paco('talk.hams', 'talk.hams2');
  return null;
}
