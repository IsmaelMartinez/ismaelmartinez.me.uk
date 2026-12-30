/**
 * What to do next, for anybody who is stuck. `step` always knows the next move
 * that gets the story on, and `hint` has Fernando say it: he is whoever Paco
 * was last night, and he nudges first and only spells it out if asked again.
 * `tests/games/casks.test.ts` finishes the chapter by doing what it is told.
 */
import type { Place, Spot } from './places';
import { CALLERS, HAM_SAYS } from './butcher';
import type { LineKey } from './lines/en';
import { SPEECH } from './talk';
import { EXCUSES, choices, visible, type Beat, type Item, type Story, type Verb, type Weather } from './story';
import { VERSES, say, times, type Excuse } from './beats';
import { BRIDGE_WIN, TAUGHT, TEACHERS, known, missing, strange, whose, wicked } from './bridge';
import { FERRAN_EATS } from './uphill';
import { waiting } from './asides';
import { askable, begun, nextOf, type WeekendHint } from './weekend';

export const HINTS = [
  'fog', 'cow', 'casks', 'other', 'towel', 'tin', 'thistle', 'crab', 'captain', 'trade', 'pub', 'quim', 'dolors', 'granny', 'square',
  'bread', 'tomato', 'rub', 'good', 'feed', 'another', 'fishy', 'lure', 'bottle', 'wind', 'throw',
  'hill', 'rude', 'bridge', 'still', 'hook', 'patch', 'warm', 'drink', 'gate', 'dinner', 'eat', 'ferran', 'dog', 'sink', 'table', 'sail',
  'key', 'shut', 'hide', 'ham', 'air', 'loaf', 'chop', 'drop', 'third', 'veg', 'steak',
  'nTin', 'nCow', 'nLetter', 'nSea', 'nCrab', 'nDance', 'nLid', 'nSky', 'nBed'
] as const;
export type HintId = (typeof HINTS)[number] | WeekendHint | 'mum';

export type Move = { verb: Verb; spot: Spot; item?: Item } | { join: readonly [Item, Item] } | { say: string } | { self: Item };
export interface Step {
  hint: HintId;
  move: Move;
  /** Whether the weather is in the way of it, which the hint for it would not have said. */
  first?: boolean;
}

interface Goal extends Step {
  /** Where it is done, if that matters, and in what weather. */
  place?: Place;
  weather?: readonly Weather[];
}

const CLEAR: readonly Weather[] = ['sun', 'rain', 'wind'];
/** Whatever is about the weather to begin with, so that nobody need be told of it first. */
const FORECAST: readonly HintId[] = ['fog', 'cow', 'captain', 'trade', 'wind', 'warm', 'hide', 'air', 'sail', 'nSky', 'sand', 'hinge', 'four', 'oiled', 'unpack'];
/** Those with something to be said between the nudge and the whole of it, for whoever would sooner work it out. */
const MIDDLE: Partial<Record<HintId, LineKey>> = { dolors: 'hint.dolorsHalf', sink: 'hint.sinkHalf', air: 'hint.airHalf', steak: 'hint.steakHalf' };

/** The first door on the way from one place to another. The harbour is between all of them. */
const WAY: Record<Place, (to: Place) => Spot> = {
  beach: to => (to === 'wreck' ? 'wreck' : 'path'),
  wreck: () => 'hatch',
  harbour: to => (to === 'beach' || to === 'wreck' ? 'back' : to === 'pub' ? 'door' : to === 'shop' ? 'shop' : 'up'),
  pub: () => 'out',
  shop: () => 'shopdoor',
  butcher: () => 'street',
  square: to => (to === 'butcher' ? 'stall' : to === 'hill' || to === 'still' || to === 'house' ? 'hill' : 'down'),
  hill: to => (to === 'still' ? 'still' : to === 'house' ? 'gate' : 'lane'),
  still: () => 'yard',
  house: () => 'front',
  deck: () => 'sea',
  night: () => 'path'
};

/** What he has still to put out for himself, the night before. */
function lastOrders({ flags: f, items, asked }: Story): Goal {
  const at = (hint: HintId, verb: Verb, spot: Spot, item?: Item): Goal => ({ hint, move: { verb, spot, ...(item && { item }) } });
  if (!f.laid) return at('nTin', 'use', 'dry', 'towel');
  if (!f.tucked) return at('nTin', 'use', 'towel', 'tin');
  if (!f.guarded) return at('nCow', 'moan', 'cow');
  if (!f.bottled) {
    if (!items.includes('message')) return { hint: 'nLetter', move: { join: ['letter', 'bottle'] } };
    if (!f.thrown) return at('nSea', 'use', 'sea', 'message');
    return asked.includes('nt.grip') ? at('nCrab', 'give', 'crab', 'message') : at('nCrab', 'moan', 'crab');
  }
  if (!f.waltzed) return at('nDance', 'talk', 'donkey');
  if (!f.lidded) return at('nLid', 'use', 'full', 'paint');
  return f.blanket ? at('nBed', 'use', 'hollow') : at('nSky', 'moan', 'sky');
}

/** Whoever has something rude for him and is nearest. */
function teacher(s: Story): (typeof TEACHERS)[number] {
  const open = TEACHERS.filter(([verse]) => !s.verses.includes(verse));
  return open.find(t => t[2] === s.place) ?? open[0];
}

/** What there is to do once he is down off the church. */
function upThere(s: Story): Goal {
  const f = s.flags;
  const n = (what: string) => s.count[what] ?? 0;
  const at = (hint: HintId, place: Place, verb: Verb, spot: Spot, item?: Item): Goal => ({ hint, place, move: { verb, spot, ...(item && { item }) } });
  if (!f.sawHill) return at('hill', 'square', 'use', 'hill');
  if (!f.crossed) {
    if (known(s).length >= BRIDGE_WIN) return at('bridge', 'hill', 'talk', 'troll');
    const [, spot, place, weather] = teacher(s);
    return { ...at('rude', place, 'talk', spot), ...(weather && { weather }) };
  }
  if (!f.sent) {
    if (!f.sawStill) return at('still', 'hill', 'use', 'still');
    if (f.angels) return at('drink', 'still', 'talk', 'angels');
    if (!f.hung) return at('hook', 'still', 'use', 'hook', 'full');
    if (!f.stood) return at('patch', 'still', 'use', 'patch', 'empty');
    return at('warm', 'still', 'moan', 'sky');
  }
  if (!f.washed) {
    if (!f.sawHouse) return at('gate', 'hill', 'use', 'gate');
    if (s.asked.includes('avia.table')) return at('sink', 'house', 'talk', 'avia');
    if (!s.items.includes('plate')) return at('dinner', 'house', 'talk', 'avia');
    if (!n('ate')) return { hint: 'eat', move: { self: 'plate' }, place: 'house' };
    return n('ferran') < FERRAN_EATS ? at('ferran', 'house', 'give', 'ferran', 'plate') : at('dog', 'house', 'give', 'dog', 'plate');
  }
  if (!s.items.includes('table')) return { hint: 'table', move: { join: ['cloth', 'empty'] } };
  if (f.washed && !f.against && (f.tide || f.sawButcher || s.items.includes('key') || s.asked.includes('regular.one') || s.asked.includes('news.steak'))) {
    if (!f.sawButcher) return s.items.includes('key') ? at('shut', 'square', 'use', 'stall', 'key') : at('key', 'pub', 'talk', 'quim');
    if (f.packed && !f.aired) return at('air', 'butcher', 'moan', 'sky');
    if (!f.aired) return { ...at('hide', 'butcher', 'use', 'hams'), weather: ['fog'] };
    if (f.vegFed) return at('steak', 'butcher', 'use', 'steak');
    if (s.items.includes('sandwich')) return at('veg', 'butcher', 'give', 'nuria', 'sandwich');
    // All of it first, and then his hands do it by themselves.
    const rubbed = s.items.includes('rubbed');
    if (!rubbed && !s.items.includes('bread')) return at('loaf', 'butcher', 'talk', 'dolors');
    if (!rubbed && !s.items.includes('tomato')) return at('chop', 'butcher', 'talk', 'fisher');
    if (!s.items.includes('goodoil')) return at('drop', 'butcher', 'talk', 'granny');
    return { hint: 'third', place: 'butcher', move: { join: rubbed ? ['rubbed', 'goodoil'] : ['bread', 'tomato'] } };
  }
  return { ...at('sail', 'harbour', 'talk', 'captain'), weather: ['sun', 'wind'] };
}

function goal(s: Story): Goal {
  const has = (item: Item) => s.items.includes(item);
  const take = (hint: HintId, spot: Spot, place: Place): Goal => ({ hint, move: { verb: 'take', spot }, place, ...(place === 'beach' && { weather: CLEAR }) });
  const paper = (): Goal => {
    if (!has('towel')) return take('towel', 'towel', 'beach');
    if (!has('thistle')) return take('thistle', 'thistle', 'beach');
    return { hint: 'crab', move: { verb: 'give', spot: 'crab', item: 'thistle' }, place: 'beach', weather: CLEAR };
  };
  const rubbed = (first: boolean): Goal => {
    const make: Goal = !has('bread') ? take('bread', 'loaf', 'pub') : !has('tomato') ? take('tomato', 'tomatoes', 'harbour') : { hint: 'rub', move: { join: ['bread', 'tomato'] } };
    return first ? make : { ...make, hint: 'another' };
  };

  if (s.place === 'night') return lastOrders(s);
  if (s.flags.hat) return upThere(s);
  if (!s.flags.cowGone) return { hint: 'cow', move: { verb: 'moan', spot: 'sky' }, place: 'beach' };
  for (const cask of ['empty', 'full'] as const) if (!has(cask)) return take(has('empty') || has('full') ? 'other' : 'casks', cask, 'beach');
  // While he is on the beach he may as well have all there is to be had there.
  const tin = !has('tin') && !has('boot');
  if (s.place === 'beach' || (s.flags.quest && tin)) {
    if (!has('towel')) return take('towel', 'towel', 'beach');
    if (tin) return take('tin', 'tin', 'beach');
    if (s.place === 'beach' && !has('list')) return paper();
  }
  if (!s.flags.quest) return { hint: 'captain', move: { verb: 'talk', spot: 'captain' }, place: 'harbour', weather: ['sun', 'wind'] };
  if (!has('boot')) return { hint: 'trade', move: { verb: 'give', spot: 'fisher', item: 'tin' }, place: 'harbour', weather: ['fog'] };
  if (!s.flags.sawPub && s.place !== 'pub') return { hint: 'pub', move: { verb: 'use', spot: 'door' }, place: 'harbour' };
  if (!s.flags.bill) {
    const ready = s.answers.length === EXCUSES.length;
    return { hint: ready ? 'dolors' : 'quim', move: { verb: 'talk', spot: ready ? 'dolors' : 'quim' }, place: 'pub' };
  }
  if (!s.flags.dominoes) return { hint: 'granny', move: { verb: 'give', spot: 'granny', item: 'button' }, place: 'pub' };
  if (!s.flags.sawSquare && s.place !== 'square') return { hint: 'square', move: { verb: 'use', spot: 'up' }, place: 'harbour' };
  if (!s.flags.fed) {
    if (has('sandwich')) return { hint: 'feed', move: { verb: 'give', spot: 'nuria', item: 'sandwich' }, place: 'square' };
    return has('rubbed') ? { hint: 'good', move: { join: ['rubbed', 'goodoil'] } } : rubbed(true);
  }
  if (!s.flags.gullGone) {
    if (has('fishy')) return { hint: 'lure', move: { verb: 'give', spot: 'gull', item: 'fishy' }, place: 'square', weather: CLEAR };
    return has('rubbed') ? { hint: 'fishy', move: { join: ['rubbed', 'oil'] } } : rubbed(false);
  }
  if (!has('list')) return { ...paper(), hint: 'bottle' };
  return { hint: s.weather === 'wind' ? 'throw' : 'wind', move: { verb: 'talk', spot: 'hamish' }, place: 'square', weather: ['wind'] };
}

/** Her case, for as long as he is where it is to be found and has not been told straight out where to go for it: nobody has to fetch it. */
function weekend(s: Story): Goal | null {
  const id = nextOf(s);
  if (!id || !['beach', 'harbour', 'wreck'].includes(s.place) || times(s, `hint.${id}2`)) return null;
  const wreck = { verb: 'use', spot: 'wreck' } as const;
  switch (id) {
    case 'sand': return { hint: id, move: wreck, place: 'beach', weather: ['wind'] };
    case 'hinge': return { hint: id, move: wreck, place: 'beach', weather: CLEAR };
    case 'four': return { hint: id, move: { verb: 'talk', spot: 'fisher' }, place: 'harbour', weather: ['fog', 'sun', 'wind'] };
    case 'oiled': return { hint: id, move: { ...wreck, item: 'four' }, place: 'beach', weather: CLEAR };
    case 'unpack': return { hint: id, move: { verb: 'give', spot: 'booth', item: 'case' }, place: 'harbour', weather: ['rain'] };
    case 'tip': {
      const item = (['tomato', 'pound'] as const).find(i => s.items.includes(i));
      return item ? { hint: id, move: { verb: 'give', spot: 'waiter', item }, place: 'wreck' } : { hint: id, move: { verb: 'take', spot: 'tomatoes' }, place: 'harbour' };
    }
  }
}

/** What to say, for somebody in the middle of a conversation. */
function reply(s: Story): Step {
  const excuse = s.duel.excuse as Excuse | 'final' | null;
  if (s.talk === 'tomato') return { hint: 'rub', move: { say: 'rub' } };
  if (s.talk === 'dolors' && excuse === 'final') return { hint: 'dolors', move: { say: 'pay' } };
  if (s.talk === 'dolors') return { hint: s.answers.length === EXCUSES.length ? 'dolors' : 'quim', move: { say: s.answers.includes(excuse as Excuse) ? excuse! : 'um' } };
  if (s.talk === 'quim') return { hint: 'quim', move: { say: choices(s)[0].id } };
  // Nobody wants advice about a towel while his mother is on the telephone.
  if (s.talk === 'mum') return { hint: 'mum', move: { say: 'bye' } };
  if (s.talk === 'notes') return { hint: goal(s).hint, move: { say: 'bye' } };
  if (s.talk === 'troll') {
    if (s.flags.crossed) return { hint: goal(s).hint, move: { say: 'enough' } };
    if (excuse === 'final') return { hint: 'bridge', move: { say: 'wait' } };
    return { hint: known(s).length >= BRIDGE_WIN ? 'bridge' : 'rude', move: { say: s.verses.includes(excuse!) ? excuse! : 'sorry' } };
  }
  if (s.talk === 'leaving') return { hint: 'sail', move: { say: 'all' } };
  if (s.talk === 'washing') return { hint: 'sink', move: { say: excuse === 'final' ? 'pay' : excuse! } };
  if (s.talk!.startsWith('hook')) return { hint: 'ham', move: { say: HAM_SAYS[CALLERS[Number(s.talk!.at(-1)) - 1]] } };
  if (s.talk === 'lead') return { hint: 'nDance', move: { say: 'led' } };
  if (s.talk === 'lid') return { hint: 'nLid', move: { say: 'notyet' } };
  if (s.talk === 'steak') return { hint: 'steak', move: { say: 'slice' } };
  if (s.talk!.startsWith('sure')) return { hint: 'dog', move: { say: 'yes' } };
  const { hint } = goal(s);
  if (hint === 'rude' && (VERSES as readonly string[]).includes(TAUGHT[`${s.talk}.insult`] ?? '') && choices(s).some(c => c.id === 'insult')) return { hint, move: { say: 'insult' } };
  if (s.talk === 'angels' && !s.flags.sent) return { hint: 'drink', move: { say: s.asked.includes('angels.first') ? 'drink' : 'first' } };
  if (s.talk === 'avia') return { hint: 'dinner', move: { say: choices(s)[0].id } };
  if (!choices(s).some(c => c.id === 'bye')) return { hint, move: { say: choices(s)[0].id } };
  if (s.talk === 'fisher' && choices(s).some(c => c.id === 'hinge')) return { hint: 'four', move: { say: 'hinge' } };
  if (hint === 'key' && choices(s).some(c => c.id === 'one')) return { hint, move: { say: 'one' } };
  return { hint, move: { say: s.talk === 'hamish' && hint === 'throw' ? 'throw' : 'bye' } };
}

/** The next move there is to make, from wherever the story has got to. */
export function step(s: Story): Step {
  if (s.talk) return reply(s);
  const side = weekend(s);
  const { hint, move, place = s.place, weather } = side ?? goal(s);
  const moan: Move = { verb: 'moan', spot: 'sky' };
  // Nobody finds the path off the beach in the fog.
  if (!side && s.place === 'beach' && s.weather === 'fog' && (place !== 'beach' || weather || hint === 'cow')) return { hint: 'fog', move: moan };
  if (side && s.place === 'beach' && s.weather === 'fog') return { hint, move: moan };
  const next: Move = s.place !== place ? { verb: 'use', spot: WAY[s.place](place) } : move;
  // Whatever cannot be seen cannot be pointed at, and that goes for the way there.
  const hidden = 'spot' in next && !visible(s).includes(next.spot);
  if (!hidden && (s.place !== place || !weather || weather.includes(s.weather))) return { hint, move: next };
  return { hint, move: moan, first: !FORECAST.includes(hint) };
}

/** Whether Fernando has already nudged him about this, and will now say it straight. */
export function nudged(s: Story): boolean {
  const { hint } = step(s);
  const half = MIDDLE[hint];
  return s.asked.includes(`hint.${hint}`) && (!half || times(s, half) > 0);
}

/** What there is to do besides, for whoever is ready to go and asks once more: another of them every time, round and round. */
function besides(s: Story): Beat[] {
  const { flags: f, asked } = s;
  const fetch = nextOf(s);
  const pound = s.items.includes('pound');
  // Those that have it in two halves say the second one from the second time on.
  const all: readonly (readonly [LineKey, unknown, LineKey?])[] = [
    [f.invited ? 'hint.teaRain' : 'hint.tea', !f.courted, f.invited ? undefined : 'hint.tea2'], [begun(s) ? `hint.${fetch!}2` : asked.includes('wreck') ? 'hint.case2' : 'hint.case', begun(s) || askable(s)], [f.paid ? 'hint.oweKiss' : pound ? 'hint.owePay' : f.kissed ? 'hint.owePound' : 'hint.owe', !f.paid || !f.kissed], [f.gerald ? 'hint.gerald3' : 'hint.gerald', !f.shod], [f.waltz ? 'hint.danceHer' : 'hint.dance', !f.danced], ['hint.speech', !f.hat && SPEECH.some(who => !asked.includes(`${who}.speech`))],
    ['hint.hup', f.crossed && !times(s, 'hup') && !times(s, 'hint.hup')], ['hint.scarf', f.crossed && !f.scarf], [s.items.includes('halo') ? 'hint.halo3' : asked.includes('angels.halo') ? 'hint.halo2' : 'hint.halo', f.sent && !f.halo], ['hint.wicked', f.crossed && !wicked(s)],
    ['hint.byePub', waiting(s, 'pub')], ['hint.byeSquare', waiting(s, 'square')], ['hint.byeHarbour', waiting(s, 'harbour')], ['hint.byeMum', s.items.includes('table') && !asked.includes('mum.last')]
  ];
  const [next] = all.filter(([, open]) => open).sort(([a], [b]) => times(s, a) - times(s, b));
  const line: LineKey | null = next?.[0] ?? (s.items.includes('table') ? 'hint.byeNone' : null);
  return line ? [{ who: 'fernando', line: (times(s, line) && next?.[2]) || line }, ...(line === 'hint.wicked' ? whose(missing(s)!) : []), { change: x => void (x.count[line] = times(x, line) + 1) }] : [];
}

/** Fernando, from behind the headache. */
export function hint(s: Story): Beat[] {
  if (s.flags.done) return [];
  const { hint: id, first } = step(s);
  const met = s.asked.includes('hint');
  const again = nudged(s);
  const more = (id === 'wind' || id === 'throw' || id === 'sail') && again ? besides(s) : [];
  // What he has said straight he need not say every time, if there is something else.
  const told = times(s, `hint.${id}2`);
  const half = s.asked.includes(`hint.${id}`) && !again ? MIDDLE[id] : undefined;
  const line: LineKey = half ?? (again ? `hint.${id}2` : id === 'dog' && (s.count.ferran ?? 0) < FERRAN_EATS ? 'hint.dog1' : `hint.${id}`);
  return [
    // That night it is the donkey who knows, and he who has it from him.
    ...(s.place === 'night' ? say('donkey', 'donkey.says') : met ? [] : ([{ who: 'fernando', line: 'fernando.psst' }, { who: 'paco', line: 'fernando.who' }, { who: 'fernando', line: 'fernando.me' }] as const)),
    // In the middle of a bout that nobody has armed him for, or asked twice who there is to ask, he says who.
    ...(strange(s) ? whose(s.duel.excuse!) : more.length && told % 2 ? [] : [...(first ? say('fernando', again ? 'hint.first2' : 'hint.first') : []), { who: 'fernando', line } as const, ...(id === 'rude' && again ? whose(teacher(s)[0]) : [])]),
    ...more,
    { change: x => {
      x.asked = [...new Set([...x.asked, ...(x.place === 'night' ? [] : ['hint']), `hint.${id}`])];
      if (again) x.count[`hint.${id}2`] = told + 1;
      if (half) x.count[half] = 1;
    } }
  ];
}
