/**
 * What to do next, for anybody who is stuck. `step` always knows the next move
 * that gets the story on, and `hint` has Fernando say it: he is whoever Paco
 * was last night, and he nudges first and only spells it out if asked again.
 * `tests/games/casks.test.ts` finishes the chapter by doing what it is told.
 */
import type { Place, Spot } from './places';
import type { LineKey } from './lines/en';
import { SPEECH } from './talk';
import { EXCUSES, choices, type Beat, type Item, type Story, type Verb, type Weather } from './story';
import { VERSES, type Excuse } from './beats';
import { BRIDGE_WIN, FERRAN_EATS, TEACHES, known } from './uphill';

export const HINTS = [
  'fog', 'cow', 'casks', 'other', 'towel', 'tin', 'thistle', 'crab', 'captain', 'trade', 'pub', 'quim', 'dolors', 'granny', 'square',
  'bread', 'tomato', 'rub', 'good', 'feed', 'another', 'fishy', 'lure', 'bottle', 'wind', 'throw',
  'hill', 'rude', 'bridge', 'still', 'hook', 'patch', 'warm', 'drink', 'gate', 'dinner', 'eat', 'ferran', 'dog', 'sink', 'table', 'sail'
] as const;
export type HintId = (typeof HINTS)[number];

export type Move = { verb: Verb; spot: Spot; item?: Item } | { join: readonly [Item, Item] } | { say: string } | { self: Item };
export interface Step {
  hint: HintId;
  move: Move;
}

interface Goal extends Step {
  /** Where it is done, if that matters, and in what weather. */
  place?: Place;
  weather?: readonly Weather[];
}

const CLEAR: readonly Weather[] = ['sun', 'rain', 'wind'];

/** The first door on the way from one place to another. The harbour is between all of them. */
const WAY: Record<Place, (to: Place) => Spot> = {
  beach: () => 'path',
  harbour: to => (to === 'beach' ? 'back' : to === 'pub' ? 'door' : to === 'shop' ? 'shop' : 'up'),
  pub: () => 'out',
  shop: () => 'shopdoor',
  square: to => (to === 'hill' || to === 'still' || to === 'house' ? 'hill' : 'down'),
  hill: to => (to === 'still' ? 'still' : to === 'house' ? 'gate' : 'lane'),
  still: () => 'yard',
  house: () => 'front',
  deck: () => 'sea'
};

/** Where whoever can teach him something rude is to be found, nearest first. */
const TEACHERS: readonly (readonly [talker: string, spot: Spot, place: Place, weather?: readonly Weather[]])[] = [
  ['hamish', 'hamish', 'square'], ['nuria', 'nuria', 'square'], ['champion', 'dolors', 'pub'], ['granny', 'granny', 'pub'], ['captain', 'captain', 'harbour', ['sun', 'wind']], ['fisher', 'fisher', 'harbour', ['sun', 'wind']]
];

/** What there is to do once he is down off the church. */
function upThere(s: Story): Goal {
  const f = s.flags;
  const n = (what: string) => s.count[what] ?? 0;
  const at = (hint: HintId, place: Place, verb: Verb, spot: Spot, item?: Item): Goal => ({ hint, place, move: { verb, spot, ...(item && { item }) } });
  if (!f.sawHill) return at('hill', 'square', 'use', 'hill');
  if (!f.crossed) {
    if (known(s).length >= BRIDGE_WIN) return at('bridge', 'hill', 'talk', 'troll');
    const open = TEACHERS.filter(([who]) => !s.verses.includes(TEACHES[who]!));
    const [, spot, place, weather] = open.find(t => t[2] === s.place) ?? open[0];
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

/** What to say, for somebody in the middle of a conversation. */
function reply(s: Story): Step {
  const excuse = s.duel.excuse as Excuse | 'final' | null;
  if (s.talk === 'tomato') return { hint: 'rub', move: { say: 'rub' } };
  if (s.talk === 'dolors' && excuse === 'final') return { hint: 'dolors', move: { say: 'pay' } };
  if (s.talk === 'dolors') return { hint: s.answers.length === EXCUSES.length ? 'dolors' : 'quim', move: { say: s.answers.includes(excuse as Excuse) ? excuse! : 'um' } };
  if (s.talk === 'quim') {
    if (excuse) return { hint: 'quim', move: { say: s.answers.includes(excuse as Excuse) ? excuse : 'um' } };
    const fresh = choices(s).find(c => c.id !== 'bye' && !(s.answers as string[]).includes(c.id));
    if (fresh) return { hint: 'quim', move: { say: fresh.id } };
  }
  if (s.talk === 'troll') {
    if (excuse === 'final') return { hint: 'bridge', move: { say: 'wait' } };
    return { hint: known(s).length >= BRIDGE_WIN ? 'bridge' : 'rude', move: { say: s.verses.includes(excuse!) ? excuse! : 'sorry' } };
  }
  if (s.talk === 'washing') return { hint: 'sink', move: { say: excuse === 'final' ? 'pay' : excuse! } };
  if (s.talk!.startsWith('sure')) return { hint: 'dog', move: { say: 'yes' } };
  const { hint } = goal(s);
  if (hint === 'rude' && (VERSES as readonly string[]).includes(TEACHES[s.talk!] ?? '') && choices(s).some(c => c.id === 'insult')) return { hint, move: { say: 'insult' } };
  if (s.talk === 'angels' && !s.flags.sent) return { hint: 'drink', move: { say: s.asked.includes('angels.first') ? 'drink' : 'first' } };
  if (s.talk === 'avia') return { hint: 'dinner', move: { say: choices(s)[0].id } };
  if (!choices(s).some(c => c.id === 'bye')) return { hint, move: { say: choices(s)[0].id } };
  return { hint, move: { say: s.talk === 'hamish' && hint === 'throw' ? 'throw' : 'bye' } };
}

/** The next move there is to make, from wherever the story has got to. */
export function step(s: Story): Step {
  if (s.talk) return reply(s);
  const { hint, move, place = s.place, weather } = goal(s);
  const moan: Move = { verb: 'moan', spot: 'sky' };
  // Nobody finds the path off the beach in the fog.
  if (s.place === 'beach' && s.weather === 'fog' && (place !== 'beach' || weather || hint === 'cow')) return { hint: 'fog', move: moan };
  if (s.place !== place) return { hint, move: { verb: 'use', spot: WAY[s.place](place) } };
  return { hint, move: weather && !weather.includes(s.weather) ? moan : move };
}

/** Whether Fernando has already nudged him about this, and will now say it straight. */
export const nudged = (s: Story): boolean => s.asked.includes(`hint.${step(s).hint}`);

/** What there is to do besides, for whoever is ready to go and asks once more. */
function besides(s: Story): Beat[] {
  const { flags: f, asked } = s;
  const all: readonly (readonly [LineKey, unknown])[] = [
    ['hint.tea', !f.courted], [f.paid || f.pound ? 'hint.owe3' : 'hint.owe', !f.paid || !f.kissed], [f.gerald ? 'hint.gerald3' : 'hint.gerald', !f.shod], ['hint.dance', !f.danced], ['hint.speech', !f.hat && SPEECH.some(who => !asked.includes(`${who}.speech`))],
    ['hint.scarf', f.crossed && !f.scarf], ['hint.halo', f.sent && !f.halo]
  ];
  const next = all.find(([line, open]) => open && !asked.includes(line));
  return next ? [{ who: 'fernando', line: next[0] }, { change: x => void x.asked.push(next[0]) }] : [];
}

/** Fernando, from behind the headache. */
export function hint(s: Story): Beat[] {
  if (s.flags.done) return [];
  const id = step(s).hint;
  const met = s.asked.includes('hint');
  return [
    ...(met ? [] : ([{ who: 'fernando', line: 'fernando.psst' }, { who: 'paco', line: 'fernando.who' }, { who: 'fernando', line: 'fernando.me' }] as const)),
    { who: 'fernando', line: nudged(s) ? `hint.${id}2` : `hint.${id}` },
    ...((id === 'wind' || id === 'throw' || id === 'sail') && nudged(s) ? besides(s) : []),
    { change: x => void (x.asked = [...new Set([...x.asked, 'hint', `hint.${id}`])]) }
  ];
}
