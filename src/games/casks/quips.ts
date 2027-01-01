/**
 * What there is to be said about a thing when nothing is to be done with it.
 * It is asked last of all, just before a shrug, so that nothing here can stand
 * in the way of anything that matters. The second time round he shrugs.
 *
 * The keys are made from the names: `quip.<verb>.<spot>` for a thing in the
 * picture, `quip.on.<spot>.<item>` for something held out to it, and
 * `quip.<verb>.my.<item>` for what is in his trousers.
 *
 * Two jokes run through all of it: a snail that is going the same way as he is,
 * and a set of teeth. Both are met in three places, in any order, and come home at the end.
 */
import { again, ask, asked, paco, say, times, type Beat, type Item, type Speaker, type Story, type Verb } from './beats';
import type { LineKey } from './lines/en';
import type { Place, Spot } from './places';
import { knowsHat } from './talk';

type Flat = 'take' | 'use' | 'talk' | 'moan' | 'give';

const spots = (all: string): Spot[] => all.trim().split(/\s+/) as Spot[];
const ONE: Record<Flat, readonly Spot[]> = {
  take: spots(`snail sea prints castle camp light path wreck rules slept back shop door tally up phone bollard fisher ferry sign booth captain van
    out portrait pipes fire menu sink lawyer donkey dolors quim down band stall statue tower hamish church banner shopdoor father calendar slate counter scales urn porthole hatch
    cushion chart darts register bill hooks card bulb`),
  use: spots(`snail prints camp light crab rules thistle gull slept pots boots tomatoes fisher sign portrait fire bottles loaf eggs lawyer donkey dolors quim ham
    band tower hamish nuria hat banner father calendar gerald shelf tenant cushion chart darts register bill card bulb`),
  talk: spots(`sea prints chair camp trumpet light hill path wreck rules thistle towel slept back shop tally poster up pots boots tomatoes ferry sign van
    out pipes fire menu bottles loaf eggs sink ham down stall fountain church hat banner shopdoor drawers father calendar till shelf
    burn bridge signpost still yard copper samples book hook soup street slate counter scales urn block belts notice case tables service roll teapot porthole heap gate
    cushion chart darts register bill hooks card bulb`),
  moan: spots('snail prints trumpet tenant back bollard van out loaf down cushion chart darts register bill hooks card bulb'),
  give: spots('donkey cow cat gull bollard goat dog waiter')
};
/** Whoever is offered nothing at all has something to say about it. */
const NOTHING: Partial<Record<Spot, Speaker>> = {
  captain: 'captain', fisher: 'fisher', dolors: 'dolors', quim: 'quim', granny: 'granny', lawyer: 'lawyer', gerald: 'gerald', hamish: 'hamish', nuria: 'nuria', tower: 'tower', band: 'piper', troll: 'troll', angels: 'gordon', avia: 'avia', ferran: 'ferran'
};

/** What is in a frame, or on a wee board with its mouth open: each is a picture of its own, and is otherwise only on the wall. */
const HUNG: readonly Spot[] = ['team', 'loch', 'trout'];

/** What depends on how things stand. */
function depends(s: Story, verb: Flat, spot: Spot): LineKey | Beat[] | null {
  const f = s.flags;
  if (HUNG.includes(spot) && verb !== 'give') return `quip.${verb}.hung`;
  const indoors = s.place === 'pub' || s.place === 'shop' || s.place === 'butcher';
  switch (`${verb}.${spot}`) {
    case 'take.sky': return indoors ? 'quip.take.skyIn' : s.place === 'still' || s.place === 'wreck' ? 'quip.take.skyUp' : 'quip.take.sky';
    case 'talk.sky': return `quip.talk.${s.weather}`;
    case 'take.sea': return s.place === 'hill' ? 'quip.take.seaHill' : null;
    case 'talk.sea': return s.place === 'hill' ? 'quip.talk.seaHill' : null;
    case 'take.hill': return !f.hat && knowsHat(s) ? 'quip.take.hill' : 'quip.take.hill2';
    case 'take.nuria': return f.fed ? 'quip.take.nuriaTop' : 'quip.take.nuria';
    case 'take.granny': return [...paco('quip.take.granny'), ...say('granny', 'quip.take.granny2')];
    case 'talk.patch': return f.stood ? 'quip.talk.patchFull' : 'quip.talk.patch';
    case 'use.towel': return f.cowGone ? 'quip.use.towelLeft' : 'quip.use.towel';
    case 'use.booth': return s.weather === 'rain' ? 'quip.use.boothRain' : 'quip.use.booth';
    // Once they are all in there, it is not a secret any more; and on the Tuesday they have all gone home.
    case 'take.street': return f.against ? null : f.packed ? 'quip.take.streetFull' : 'quip.take.street';
    // It says something else once it is going.
    case 'talk.clock': return f.washed ? null : 'quip.talk.clock';
    case 'talk.plant': return say('avia', 'quip.talk.plant');
    case 'use.slate': return f.against ? null : 'quip.use.slate';
    default: return null;
  }
}

/** Something of its own for whatever would only get a shrug, turn and turn about with the shrug. */
export function quip(s: Story, verb: Flat, spot: Spot): Beat[] | null {
  const own = depends(s, verb, spot);
  const who = verb === 'give' ? NOTHING[spot] : undefined;
  if (!own && !who && !ONE[verb].includes(spot)) return null;
  const what = `quip.${verb}.${spot}`;
  if (times(s, what) % 2) return null;
  return [...(Array.isArray(own) ? own : say(who ?? 'paco', own ?? (what as LineKey))), again(what)];
}
/** What a thing makes of something held out to it, and whether it makes anything of all the rest. */
const ON: Partial<Record<Spot, readonly ('any' | Item)[]>> = {
  till: ['any', 'tenner'], sofa: ['any'], father: ['any'], drawers: ['button', 'thistle'], shelf: ['any'], calendar: ['any'],
  eggs: ['any'], pipes: ['any', 'towel'], loaf: ['any', 'rubbed', 'sandwich', 'fishy'], bottles: ['any', 'empty', 'full'], church: ['any'],
  pots: ['any', 'boot'], booth: ['any'], ferry: ['any'], light: ['any'], tally: ['any', 'boot', 'four'], tomatoes: ['any', 'rubbed', 'sandwich'],
  chair: ['any', 'empty', 'full'], prints: ['any'], trumpet: ['any'], towel: ['any'], rules: ['any'], thistle: ['any', 'empty', 'full'],
  counter: ['any'], block: ['any'], urn: ['any'], stall: ['pancetta'], menu: ['pancetta'], banner: ['towel'], poster: ['any'],
  cushion: ['any'], chart: ['any'], darts: ['any'], register: ['any'], bill: ['any'], hooks: ['any'], card: ['any'], bulb: ['any'], team: ['any'], loch: ['any'], trout: ['any']
};
/** Whatever is as good as another of the same. */
const SAME: Partial<Record<Item, Item>> = { sandwich: 'rubbed', fishy: 'rubbed', full: 'empty' };
export function offered(s: Story, item: Item, spot: Spot): Beat[] | null {
  const known = ON[spot];
  if (!known) return null;
  // He serves himself, and has more to say to himself each time.
  if (spot === 'counter' && item !== 'empty' && item !== 'full') {
    const served = ['quip.on.counter.any', 'quip.on.counter.any2', 'quip.on.counter.any3'] as const;
    return [...paco(served[times(s, 'served.self') % served.length]), again('served.self')];
  }
  if (known.includes(item)) return paco(`quip.on.${spot}.${SAME[item] ?? item}` as LineKey);
  // What can be done with a cask is told elsewhere.
  if (!known.includes('any') || item === 'empty' || item === 'full') return null;
  if (HUNG.includes(spot)) return paco('quip.on.hung.any');
  return paco(spot === 'towel' && !s.flags.cowGone ? 'quip.on.towel.cow' : (`quip.on.${spot}.any` as LineKey));
}

/** A cask held out to whatever has nothing to do with casks, turn and turn about with the shrug. */
export function hauled(s: Story, item: Item, spot: Spot, shrug: () => Beat[]): Beat[] | null {
  if (item !== 'empty' && item !== 'full') return null;
  const said = spot === 'flock' ? paco('quip.cask.flock') : s.place === 'house' ? say('avia', 'quip.cask.house') : paco('quip.cask');
  // His own is one joke, and it does for the whole island once. Theirs are counted apart from it, and the shrug takes its turn with those.
  const count = spot === 'flock' || s.place === 'house' ? 'quip.cask.theirs' : 'quip.cask';
  const shrugs = count === 'quip.cask' ? times(s, count) : times(s, count) % 2;
  return [...(shrugs ? shrug() : said), again(count)];
}

/** What he says to what he has got, and against it. */
const MINE: Partial<Record<Verb, readonly Item[]>> = {
  talk: ['button', 'receipt', 'empty', 'full', 'towel', 'thistle', 'list', 'tin', 'boot', 'bread', 'pound', 'ticket', 'trumpet', 'pancetta', 'halo', 'table', 'case'],
  moan: ['button', 'tin', 'thistle', 'pound', 'trumpet', 'ticket', 'pancetta', 'bread', 'halo', 'sandwich']
};
export function mine(s: Story, verb: Verb, item: Item): Beat[] | null {
  // One that is for staying is not going anywhere.
  if (item === 'ticket' && s.flags.staying) return null;
  const what = `quip.${verb}.my.${item}`;
  return MINE[verb]?.includes(item) && !(times(s, what) % 2) ? [...paco(what as LineKey), again(what)] : null;
}

/** For the test: everything here that is counted. */
export const QUIPPED = [...(Object.keys(ONE) as Flat[]).flatMap(v => ONE[v].map(spot => `quip.${v}.${spot}`)), ...Object.keys(NOTHING).map(who => `quip.give.${who}`),
  'quip.cask', ...[...HUNG.flatMap(spot => (['take', 'use', 'talk', 'moan'] as const).map(v => `${v}.${spot}`)), 'talk.clock', 'talk.plant', 'take.sky', 'talk.sky', 'take.hill', 'take.nuria', 'take.granny', 'talk.patch', 'use.towel', 'use.booth', 'take.street', 'use.slate'].map(k => `quip.${k}`),
  ...(['talk', 'moan'] as const).flatMap(v => MINE[v]!.map(item => `quip.${v}.my.${item}`))];

/** Two things that have nothing to do with one another, and get on. */
const PAIRS: readonly (readonly [Item, Item])[] = [
  ['towel', 'thistle'], ['button', 'receipt'], ['boot', 'towel'], ['trumpet', 'tomato'], ['list', 'receipt'], ['pound', 'button'], ['empty', 'trumpet'], ['full', 'thistle'],
  ['pancetta', 'towel'], ['ticket', 'receipt'], ['tomato', 'oil'], ['tomato', 'goodoil']
];
export function pairOff(one: Item, two: Item): Beat[] | null {
  const pair = PAIRS.find(p => p.includes(one) && p.includes(two));
  return pair ? paco(pair[0] === 'tomato' ? 'quip.pair.tomato.oil' : (`quip.pair.${pair.join('.')}` as LineKey)) : null;
}

/** Where the snail goes, and where he is until somebody has seen him there. */
const CLIMBS = ['up', 'down', 'lane'] as const;
type Climb = (typeof CLIMBS)[number];
const met = (s: Story): number => CLIMBS.filter(at => asked(s, `snail.${at}`)).length;
export const snailAt = (s: Story, at: Climb): boolean => !asked(s, `snail.${at}`);
const STEPS: Partial<Record<Place, Climb>> = { harbour: 'up', square: 'down', hill: 'lane' };
/** Whether he is there to be pressed himself, and not only the steps he is on. */
export const snailHere = (s: Story): boolean => s.weather !== 'fog' && !!STEPS[s.place] && snailAt(s, STEPS[s.place]!);
/** He is always there first. */
function snail(s: Story, verb: Verb, spot: Spot): Beat[] | null {
  const alone = verb !== 'look' || spot === 'snail';
  const at = spot === 'snail' ? STEPS[s.place] : CLIMBS.find(c => c === spot);
  if (!at || (verb !== 'look' && verb !== 'talk')) return null;
  // Each of his places has its own once, and there is nothing else to be said to him.
  if (!snailAt(s, at)) return spot === 'snail' ? paco('quip.moan.snail') : null;
  return [...paco(...(alone ? [] : [`look.${at}` as LineKey]), (alone ? (['snail.firstAlone', 'snail.second', 'snail.thirdAlone'] as const) : (['snail.first', 'snail.second', 'snail.third'] as const))[met(s)]), ask(`snail.${at}`)];
}

/** Whose they are: on a shelf, behind a door and in a jar. */
const BITES: Partial<Record<Spot, readonly [Verb, ...LineKey[]]>> = {
  shelf: ['talk', 'teeth.shelf', 'teeth.shelf2'], church: ['talk', 'teeth.church', 'teeth.church2', 'teeth.church3'], eggs: ['talk', 'teeth.eggs', 'teeth.eggs2']
};
function teeth(s: Story, verb: Verb, spot: Spot): Beat[] | null {
  const bite = BITES[spot];
  if (!bite || (verb !== bite[0] && !(verb === 'look' && spot !== 'church' && times(s, `look.${spot}`) > 0)) || asked(s, `teeth.${spot}`)) return null;
  const [, ...keys] = bite;
  return [...keys.flatMap(key => say(key === 'teeth.church2' ? 'title' : 'paco', key)), ask(`teeth.${spot}`)];
}

/** Whichever of the two is waiting in what he has just looked at or spoken to. */
export const running = (s: Story, verb: Verb, spot: Spot): Beat[] | null => snail(s, verb, spot) ?? teeth(s, verb, spot);

/** What is said of either of them on the way out, which is told once however often he sails. */
export const PAID: readonly string[] = ['teeth.home', 'snail.home'];

/** From the steeple, to whoever has seen where they are. */
export const wishes = (s: Story): Beat[] =>
  !asked(s, 'teeth.shelf') || asked(s, 'teeth.home') ? [] : [...say('title', 'teeth.sail'), ...paco('teeth.sail2'), ...say('title', 'teeth.sail3'), ask('teeth.home')];
/** Who has got to the boat before him. */
export const aboardFirst = (s: Story): Beat[] => (met(s) < 2 || asked(s, 'snail.home') ? [] : [...say('title', 'snail.sail'), ...paco('snail.sail2'), ask('snail.home')]);
