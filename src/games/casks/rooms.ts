/**
 * What there is to be said about the furniture up there: on the hill road, in
 * the distillery and in the house. Everything has an answer of its own to each
 * verb and to whatever gets held out to it, and none of it is needed.
 *
 * The keys are made from the names, `take.<thing>` or `show.<thing>.<item>`.
 */
import { again, ask, asked, cue, has, oneOf, paco, say, times, type Beat, type Item, type Speaker, type Story, type Verb } from './beats';
import type { LineKey } from './lines/en';
import type { Spot } from './places';
import { quip } from './quips';

/** The next of several each time, round and round. */
const round = (s: Story, what: string, ...ways: (() => Beat[])[]): Beat[] => [...ways[times(s, what) % ways.length](), again(what)];
/** The next of several each time, staying on the last. */
const upTo = (s: Story, what: string, ...ways: (() => Beat[])[]): Beat[] => [...ways[Math.min(times(s, what), ways.length - 1)](), again(what)];
/** Each of the first once, and after them the rest, round and round. */
const onwards = (s: Story, what: string, once: (() => Beat[])[], then: (() => Beat[])[]): Beat[] => {
  const n = times(s, what);
  return [...(once[n] ?? then[(n - once.length) % then.length])(), again(what)];
};
const line = (...lines: LineKey[]) => () => paco(...lines);
/** One line and then the others, counted by the name of the first. */
export const turned = (s: Story, ...lines: LineKey[]): Beat[] => round(s, lines[0], ...lines.map(l => line(l)));
const looks = (s: Story, spot: Spot, ...lines: LineKey[]): Beat[] => round(s, `look.${spot}`, ...lines.map(l => line(l)));

/** Whatever has something else to say for itself the second time, by the name of the line. */
export const TWICE: readonly LineKey[] = [
  'look.dresser', 'use.goat', 'use.patch', 'use.copper', 'use.dog', 'use.plant', 'use.coats', 'use.dresser', 'use.basin', 'use.flock', 'use.rack',
  'take.goat', 'take.dog', 'take.plant', 'take.coats', 'take.burn', 'take.family', 'take.telescope', 'take.copper'
];
/** That, or the one thing there is, turn and turn about. */
const again2 = (s: Story, first: LineKey, who: Speaker = 'paco'): Beat[] => (TWICE.includes(first) ? round(s, first, () => say(who, first), () => say(who, `${first}2` as LineKey)) : say(who, first));

/** The roof opens for a cask, and stays open for whoever it woke. */
const open = (s: Story): boolean => !!s.flags.hung || !!s.flags.angels;

function look(s: Story, spot: Spot): Beat[] | null {
  const { angels, washed, given } = s.flags;
  switch (spot) {
    // The distillery.
    case 'sky':
      if (s.place === 'house') return looks(s, spot, 'look.night', 'look2.night');
      return s.place === 'still' && !open(s) ? paco('look.skylight') : null;
    case 'hook': return angels ? paco('look.hookUp') : null;
    case 'patch': return angels ? paco('look.patchUp') : null;
    case 'samples': return angels ? paco('look.samplesUp') : null;
    case 'book': return angels ? looks(s, spot, 'look.bookUp', 'look.book', 'look2.book') : null;
    case 'copper': return looks(s, spot, 'look.copper', 'look2.copper');
    // The hill.
    case 'burn': return times(s, 'burn') > 3 ? paco('look.burnSteps') : null;
    case 'goat': return looks(s, spot, 'look.goat', 'look2.goat');
    case 'still': return looks(s, spot, 'look.still', 'look2.still');
    case 'flock':
      if (s.weather === 'fog') return [...paco('look.flockFog'), cue('bleat'), ...say('sheep', 'sheep.baa')];
      return s.weather === 'wind' ? paco('look.flockWind') : looks(s, spot, 'look.flock', 'look2.flock');
    case 'cow':
      // The same light as on the beach. She is used to it by now.
      return round(s, 'look.cow', line('look.cowHome'), () => [cue('steak'), cue('moo'), ...say('cow', 'cow.moo'), ...paco('look.cowEyes')], line('look2.cowHome'));
    // The house.
    case 'clock': return washed ? paco('look.clockGoing') : turned(s, 'look.clock', 'look2.clock');
    case 'ferran': return washed || times(s, 'ferran') ? paco(washed ? 'look.ferranDone' : 'look.ferranFed') : turned(s, 'look.ferran', 'look2.ferran');
    case 'dog': return given ? paco('look.dogFed') : turned(s, 'look.dog', 'look2.dog');
    case 'avia': return washed ? paco('look.aviaDone') : turned(s, 'look.avia', 'look2.avia');
    case 'plant': return washed ? paco('look.plantDone') : turned(s, 'look.plant', 'look2.plant');
    case 'dresser': return washed ? paco('look.dresserDone') : again2(s, 'look.dresser');
    case 'coats': return washed ? paco('look.coatsDone') : looks(s, spot, 'look.coats', 'look2.coats');
    case 'soup': return washed ? paco('look.soupDone') : looks(s, spot, 'look.soup', 'look2.soup');
    case 'front': return washed ? paco('look.frontDone') : looks(s, spot, 'look.front', 'look2.front');
    case 'trapdoor': return looks(s, spot, 'look.trapdoor', 'look2.trapdoor');
    case 'family': return looks(s, spot, 'look.family', 'look2.family', 'look3.family');
    case 'telescope':
      if (s.flags.against) return gap(s);
      if (washed) return paco('look.telescopeDone');
      return round(s, 'look.telescope', line('look.telescope'), line('look2.telescope'), () => [...paco('look3.telescope'), ...say('avia', 'look3.telescope2')]);
    case 'basin': return washed ? hums(s, 'look.basinDone') : turned(s, 'look.basin', 'look2.basin');
    default: return null;
  }
}

/** The third row, which has been one short since 1951 and has never been told. */
function gap(s: Story): Beat[] {
  if (asked(s, 'gap')) return round(s, 'gap', line('gap.after'), line('gap.after2'));
  return [
    ...paco('gap.up', 'gap.arms'), ...say('nuria', 'gap.shout'), ...say('title', 'gap.back'), ...paco('gap.holds'),
    ...say('ferran', 'gap.still'), ...say('avia', 'gap.lad'), ...say('ferran', 'gap.drop'), ...say('avia', 'gap.let'), ...say('title', 'gap.hands'), ...paco('gap.eye'), ask('gap')
  ];
}

/** She hums as she rinses, and there is a man who can hear that tune through a hill. */
function hums(s: Story, first: LineKey): Beat[] {
  if (!asked(s, 'hums')) return [...(first === 'use.basinDone' ? say('avia', first) : paco(first)), ask('hums')];
  if (asked(s, 'hums.law')) return first === 'use.basinDone' ? say('avia', first) : paco(first);
  return [...say('title', 'hum.hand'), ...say('lawyer', 'hum.bars'), ...say('avia', 'hum.war'), ...say('lawyer', 'hum.out'), ask('hums.law')];
}

function use(s: Story, spot: Spot): Beat[] | null {
  const { angels, washed } = s.flags;
  switch (spot) {
    case 'sky': return s.place === 'house' ? paco('use.night') : s.place === 'still' ? paco(open(s) ? 'use.skylightOpen' : 'use.skylight') : null;
    case 'book': return upTo(s, 'book', line('use.book'), line('use.book2'), line('use.book3'));
    case 'samples': return onwards(s, 'samples', [line('use.samples'), line('use.samples2')], [line('use.samples3'), line('use.samples4'), ...(angels ? [line('use.samples5')] : [])]);
    case 'copper': return again2(s, 'use.copper');
    case 'patch': return again2(s, 'use.patch');
    case 'angels': return angels ? null : paco((['use.angels3', 'use.angels2', 'use.angels'] as const)[Number(has(s, 'empty')) + Number(has(s, 'full'))]);
    case 'rack': return again2(s, 'use.rack');
    case 'hook':
      if (angels) return paco('hook.done');
      return round(s, 'hook', line('use.hook'), line('use.hook2'), () => [...paco('use.hook3'), cue('bleat'), ...say('sheep', 'sheep.baa'), ...paco('use.hook4')]);
    case 'burn': return paco(times(s, 'burn') ? 'use.burn' : 'use.burnDry');
    case 'troll': return paco(s.flags.crossed ? 'use.trollMild' : 'use.troll');
    case 'goat': return again2(s, 'use.goat');
    case 'cow': return paco('use.cowHome');
    case 'flock': return again2(s, 'use.flock');
    // It is the captain who hears about it.
    case 'signpost': return round(s, 'signpost', line('use.signpost'), line('use.signpost2'));
    case 'basin': return washed ? hums(s, 'use.basinDone') : again2(s, 'use.basin', 'avia');
    case 'telescope': return s.flags.against ? gap(s) : onwards(s, 'telescope', [line('use.telescope'), () => [...paco('use.telescope2'), ...say('avia', 'use.telescope3')]], [line('use.telescope4'), line('use.telescope5'), line('use.telescope6')]);
    case 'trapdoor': {
      const below = () => [...paco('use.trapdoor'), ...say('title', 'use.trapdoor2')];
      return upTo(s, 'trapdoor', below, below, () => [...paco('use.trapdoor3'), ...say('title', 'use.trapdoor4', 'use.trapdoor5')]);
    }
    case 'clock': return paco(washed ? 'use.clockDone' : 'use.clock');
    case 'soup': return say('avia', 'use.soup');
    case 'plant': case 'family': case 'ferran': case 'avia': case 'dog': case 'coats': case 'dresser': return again2(s, `use.${spot}`);
    default: return null;
  }
}

function take(s: Story, spot: Spot): Beat[] | null {
  const { angels, washed } = s.flags;
  switch (spot) {
    case 'sky': return s.place === 'house' ? paco('take.night') : null;
    // The first thing anybody would go for is his own, once there is a peg for it.
    case 'coats': return washed ? paco('take.coatsHat') : again2(s, 'take.coats');
    case 'samples': return upTo(s, 'sampled', line('take.samples'), line('take.samples2'), line('take.samples3'));
    case 'angels': return paco(angels ? 'take.angelsUp' : 'take.angels');
    case 'basin': return paco(washed ? 'take.basinDone' : 'take.basin');
    case 'clock': return paco(washed ? 'use.clockDone' : 'take.clock');
    case 'dresser': return [...say('avia', 'take.dresser'), ...paco('take.dresser2')];
    case 'yard': case 'book': case 'copper': case 'hook': case 'patch': case 'rack':
    case 'lane': case 'bridge': case 'burn': case 'signpost': case 'still': case 'gate': case 'goat': case 'cow': case 'flock':
    case 'troll': case 'front': case 'plant': case 'telescope': case 'family': case 'soup': case 'ferran': case 'avia': case 'dog': case 'trapdoor':
      return again2(s, `take.${spot}`);
    default: return null;
  }
}

/** What each of them has an answer of its own to. Whoever is not Paco answers for themselves. */
const SHOWN: Partial<Record<Spot, readonly [Speaker, ...Item[]]>> = {
  yard: ['paco'], book: ['paco'], copper: ['paco'], samples: ['paco'], rack: ['paco', 'receipt', 'empty', 'full'],
  lane: ['paco'], bridge: ['paco'], burn: ['paco', 'empty', 'towel', 'boot'], goat: ['paco', 'halo', 'ticket', 'receipt', 'towel', 'pancetta', 'list'], flock: ['paco', 'towel'],
  signpost: ['paco'], still: ['paco'], gate: ['paco'], cow: ['paco', 'receipt', 'pancetta', 'halo', 'list', 'ticket', 'thistle'],
  sky: ['paco'], front: ['paco'], clock: ['paco'], plant: ['paco', 'pancetta'], telescope: ['paco'], family: ['paco'], trapdoor: ['paco', 'pancetta'], coats: ['paco'], dresser: ['paco'],
  soup: ['paco', 'pancetta', 'halo', 'bread'], dog: ['paco', 'boot', 'halo', 'list', 'fishy', 'bread'], ferran: ['ferran', 'halo', 'pancetta'], basin: ['avia', 'towel', 'boot'],
  avia: ['avia', 'fishy', 'halo', 'towel', 'tenner', 'cloth', 'table', 'boot', 'list', 'ticket', 'bread', 'receipt', 'empty']
};
/** What is as good as something else, to whoever is looking at it. */
const SAME: Partial<Record<Item, Item>> = { tin: 'fishy', oil: 'fishy', rubbed: 'bread', sandwich: 'bread', full: 'empty', shoe: 'boot' };

function show(s: Story, spot: Spot, item: Item): Beat[] | null {
  if (spot === 'sky' && s.place !== 'house') return null;
  const entry = SHOWN[spot];
  if (!entry) return null;
  const [who, ...known] = entry;
  const own = known.includes(item) ? item : known.find(k => k === SAME[item]);
  const name = spot === 'sky' ? 'night' : spot === 'cow' ? 'cowHome' : spot;
  // A cask goes nowhere that anything else would, and has its own things to say.
  if (!own && (item === 'empty' || item === 'full')) return null;
  if (!own) return say(who, spot === 'avia' || spot === 'ferran' || spot === 'goat' ? oneOf(s, `show.${spot}.any1`, `show.${spot}.any2`) : (`show.${name}.any` as LineKey));
  const said = say(who, `show.${name}.${own}` as LineKey);
  if (spot === 'goat' && own === 'list') return [...said, ...say('title', 'show.goat.listFar')];
  if (spot === 'soup' && own === 'bread') return [...said, ...say('avia', 'show.soup.welcome')];
  return said;
}

/** Whatever has something of its own to say, or null for the rest of the rules to answer. */
export function furniture(s: Story, verb: Verb, spot: Spot, item?: Item): Beat[] | null {
  if (item) return verb === 'use' || verb === 'give' ? show(s, spot, item) : null;
  if (verb === 'look') return look(s, spot);
  if (verb === 'use') return use(s, spot);
  if (verb === 'take') return take(s, spot);
  if (verb === 'talk' && spot === 'rack') return [...paco('talk.rack'), ...say('title', 'talk.rack2')];
  if (verb === 'talk' && s.place === 'house') return quip(s, 'talk', spot) ?? say('avia', oneOf(s, 'talk.house', 'talk.house2', 'talk.house3'));
  if (verb === 'moan' && (spot === 'yard' || spot === 'patch')) return paco(`moan.${spot}`);
  return null;
}

/** Whoever moans in this house gets the war, and a different one for everything in it. */
export const WARS = ['sky', 'soup', 'clock', 'plant', 'telescope', 'family', 'basin', 'ferran', 'dog', 'avia', 'front', 'trapdoor', 'coats', 'dresser', 'plate', 'cloth'] as const;
type About = (typeof WARS)[number];
/** What she has over for whoever moans about the same thing twice. */
const MORE = ['war.more1', 'war.more2', 'war.more3', 'war.more4'] as const;
/** How many there are to be got through before she thinks to ask about his. */
export const ENOUGH = 12;

/** She has asked him about his, and has no more of her own but the one. */
const SPENT = ['war.after1', 'war.after2', 'war.after3'] as const;
/** She is in the war, and will be until somebody has done something about it. */
export const FAR_OFF = 'far.off';

export function war(s: Story, about: string): Beat[] | null {
  if (!(WARS as readonly string[]).includes(about)) return null;
  const what = about as About;
  const moan = paco(what === 'clock' && s.flags.washed ? 'moan.clockDone' : `moan.${what === 'sky' ? 'weather' : what}`);
  if (asked(s, 'war.you')) {
    // There is still a man at that table who needs her to look the other way.
    if (has(s, 'plate') && times(s, 'ferran') === 1 && !asked(s, FAR_OFF)) return [...moan, ...say('avia', 'war.one'), again('war')];
    return [...moan, ...say('avia', SPENT[times(s, 'war.spent') % SPENT.length]), again('war.spent')];
  }
  const told = `war.${what}` as const;
  const n = times(s, 'war');
  const more = times(s, 'war.more');
  const fresh = !asked(s, told);
  const heard = WARS.filter(w => asked(s, `war.${w}`)).length + Number(fresh);
  return [
    ...moan,
    ...say('avia', fresh ? told : (MORE[more] ?? 'war.again')),
    again('war'), ...(fresh ? [ask(told)] : [again('war.more')]),
    ...(n >= 4 && !asked(s, 'war.the') ? [...paco('war.the'), ...say('avia', 'war.there'), ask('war.the')] : n >= 8 && !asked(s, 'war.which') ? [...paco('war.which'), ...say('ferran', asked(s, 'ferran.tell') ? 'war.dont' : 'war.fish'), ask('war.which')] : []),
    ...(heard >= ENOUGH && !asked(s, 'war.you') ? [...say('avia', 'war.you'), ...paco('war.lunch'), ...say('avia', 'war.och'), ask('war.you')] : [])
  ];
}
