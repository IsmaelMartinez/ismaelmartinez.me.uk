/**
 * The weekend. Montserrat came for one in 1974, on the ferry that is lying on
 * the beach, and left her case in it. Nobody has to fetch it, and if nobody
 * does then nothing afterwards says a word about it.
 */
import { again, ask, asked, change, cue, flag, gain, has, lose, oneTomato, paco, say, times, type Beat, type Item, type Story, type Verb } from './beats';
import type { LineKey } from './lines/en';
import type { Place, Spot } from './places';
import { SHOWN } from './replies';
import { goTo } from './ways';

/** Whether she would tell him about it, which is after tea. */
export const askable = (s: Story): boolean => !!s.flags.courted && !asked(s, 'captain.case');
/** Whether he knows there is a case, and she has not got it back. */
export const begun = (s: Story): boolean => asked(s, 'captain.case') && !s.flags.weekend;
/** Whether the waiter has had his tip. */
export const tipped = (s: Story): boolean => asked(s, 'tipped');

/** What she says when he asks, on the quay or with one foot on the gangway. */
export const remembers = (): Beat[] => [
  ...say('captain', 'tell.captain.case', 'case.left'), ...paco('case.round'), ...say('captain', 'case.raining'), ask('captain.case'), ask('wreck')
];

/** The wind takes the sand off the hatch, whether he is there when it gets up or comes along afterwards. */
export function blown(s: Story, place: Place, weather: Story['weather']): Beat[] {
  if (place !== 'beach' || weather !== 'wind' || !begun(s) || s.flags.dug) return [];
  return [...say('title', 'dig.wind'), flag('dug'), ...paco('dig.chair')];
}

/** Number Four, who would want to help. */
export const lends = (): Beat[] => [
  ...say('fisher', 'tell.fisher.hinge', 'hinge.kept'), gain('four'), ...say('fisher', 'hinge.four'), ...paco('hinge.care'), ...say('fisher', 'hinge.fight')
];

/** The first time in, with a sardine to hold the door. */
function opens(s: Story): Beat[] {
  return [
    lose('four'), ...say('title', 'four.in'), cue('door'), ...say('title', 'four.opens'), ...paco('four.thanks'),
    ...goTo(s, 'wreck'), flag('sawWreck'),
    ...paco('aboard.slant'), ...say('title', 'aboard.laid'), ...paco('aboard.who'), ...say('title', 'aboard.him')
  ];
}

/** The wreck from the outside, once there is something in it. */
export function outside(s: Story, verb: Verb, item?: Item): Beat[] | null {
  if (s.flags.sawWreck) {
    if (verb === 'look') return paco('look.wreckOpen');
    return verb === 'use' ? goTo(s, 'wreck') : null;
  }
  if (!begun(s)) return null;
  if (!s.flags.dug) {
    if (item === 'empty' || item === 'full') return paco('wreck.cask');
    if (item) return [...paco(times(s, 'pushed') % 2 ? 'wreck.sandAny2' : 'wreck.sandAny'), again('pushed')];
    if (verb === 'look') return paco('look.wreckSand');
    if (verb !== 'use') return null;
    return s.weather === 'wind' ? blown(s, s.place, s.weather) : paco('use.wreckSand');
  }
  if (item) return item === 'four' ? opens(s) : paco(item === 'oil' ? 'hinge.oil' : item === 'goodoil' ? 'hinge.good' : s.turn % 2 ? 'hinge.any2' : 'hinge.any');
  if (verb === 'look') return paco('look.wreckHatch');
  return verb === 'use' ? [...paco('use.wreckHinge'), ask('hinge')] : null;
}

export type Tip = 'pound' | 'tomato' | 'rubbed';
/** He gets down off it for a pound, which he gives back, or for a tomato, which he knows what to do with, or for one that has been seen to already. */
function tip(s: Story, item: Tip): Beat[] {
  return [
    ...(item === 'pound' ? [...say('title', 'tip.pound'), ...paco('tip.change')] : item === 'rubbed' ? [...say('title', 'tip.rubbed'), lose('rubbed'), ...paco('tip.here'), ask('rubbed')] : [...say('title', 'tip.tomato'), ...oneTomato(s), ...say('title', 'tip.rubs'), ...paco('tip.here'), ask('rubbed')]),
    ask('tipped'), ...say('title', 'tip.case'), gain('case'), ...paco('tip.light')
  ];
}

/** What he says of it, as Paco understands it. */
const wants = (): Beat[] => [...paco('talk.waiter'), ...say('crab', 'waiter.snip'), ...paco('waiter.says'), ask('waiter')];

/** Pressing the bell, which is not the same as being served. */
const RINGS = ['use.service', 'use.service2', 'use.service3'] as const;

/** Whatever is particular to the saloon. The rest is as everywhere. */
export function aboard(s: Story, verb: Verb, spot: Spot, item?: Item): Beat[] | null {
  if (spot === 'hatch' && verb === 'use' && !item) return goTo(s, 'beach');
  if (spot === 'waiter' || spot === 'case') {
    // What he has an opinion of he has it of still, and it is only money that he will not take twice.
    if (item && tipped(s) && !SHOWN.waiter!.includes(item)) return [...paco(times(s, 'enough.waiter') % 2 ? 'waiter.enough2' : 'waiter.enough'), again('enough.waiter')];
    if (item === 'pound' || item === 'tomato' || item === 'rubbed') return tip(s, item);
    if (item) return null;
    if (spot === 'case') return verb === 'use' || verb === 'take' ? [...paco('take.case'), ask('waiter')] : null;
    if (verb === 'look' && tipped(s)) return paco(s.flags.weekend ? 'look.waiterMonday' : 'look.waiterDone');
    if (verb === 'talk' || verb === 'use') return tipped(s) ? paco('talk.waiterDone') : wants();
    return verb === 'take' ? paco('take.waiter') : null;
  }
  if (item) return spot === 'roll' && item === 'tomato' ? paco('roll.tomato') : null;
  if (spot === 'service' && verb === 'use') {
    const n = Math.min(times(s, 'service'), RINGS.length - 1);
    return [cue('bell'), ...(n === 1 ? say('title', RINGS[n]) : paco(RINGS[n])), again('service')];
  }
  // Somebody did leave him one, and he has never looked.
  if (spot === 'tables' && (verb === 'use' || verb === 'take') && asked(s, 'waiter') && !tipped(s)) return [...paco('tables.tip'), gain('pound'), ...tip(s, 'pound')];
  if (verb === 'use' && spot === 'notice') return [...paco('use.notice'), ask('straight')];
  if (verb === 'use' && USED.includes(spot)) return paco(`use.${spot}` as LineKey);
  if (verb === 'take' && TAKEN.includes(spot)) return paco(`take.${spot}` as LineKey);
  return verb === 'talk' && spot === 'hatch' ? paco('talk.hatch') : null;
}
const USED: readonly Spot[] = ['belts', 'tables', 'teapot', 'roll', 'porthole', 'heap'];
const TAKEN: readonly Spot[] = ['belts', 'notice', 'tables', 'service', 'teapot', 'roll', 'heap'];

/** Whether it is her case he has, and she is where there is room to put it down. */
export const delivers = (s: Story): boolean => has(s, 'case') && s.weather === 'rain' && !!s.flags.courted;

/** She has seen what he has under his arm, and she is not going to wait for the weather. */
export const callsRain = (): Beat[] => [
  ...say('captain', 'case.sees'), change(x => void (x.weather = 'rain'), 'weather'), again('moans'), ...say('title', 'case.pours'), ...unpack()
];

/** In the booth, in the rain, with both of them. */
export function unpack(): Beat[] {
  return [
    ...paco('case.here'), lose('case'), ...say('title', 'case.quiet'), ...say('captain', 'case.bigger'),
    ...say('title', 'case.opens'), ...say('captain', 'case.both'), ...say('title', 'case.ticket', 'case.stirs'), ...say('fisher', 'case.use'),
    ...say('captain', 'case.time'), ...paco('case.beach'), ...say('captain', 'case.missed'), ...say('title', 'case.stamp'),
    ...say('captain', 'case.pity'), ...say('title', 'case.kettle'), flag('weekend'),
    ...say('captain', 'case.you'), ...paco('case.way')
  ];
}

/** On the boat, for whoever knows how long a weekend is. */
export const monday = (s: Story): Beat[] => (s.flags.weekend ? [...paco('sail.monday'), ...say('captain', 'sail.missed')] : []);

/** What there is to do about it next. */
export const WEEKEND_HINTS = ['sand', 'hinge', 'four', 'oiled', 'tip', 'unpack'] as const;
export type WeekendHint = (typeof WEEKEND_HINTS)[number];
export function nextOf(s: Story): WeekendHint | null {
  if (!begun(s)) return null;
  if (has(s, 'case')) return 'unpack';
  if (s.flags.sawWreck) return 'tip';
  if (has(s, 'four')) return 'oiled';
  return !s.flags.dug ? 'sand' : asked(s, 'hinge') ? 'four' : 'hinge';
}
