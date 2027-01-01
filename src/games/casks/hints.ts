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
import { EXCUSES, choices, murky, visible, type Beat, type Item, type Story, type Verb, type Weather } from './story';
import { WITNESSES, witnesses } from './echoes';
import { VERSES, late, say, times, type Excuse } from './beats';
import { BRIDGE_WIN, TAUGHT, TEACHERS, known, missing, strange, whose, wicked } from './bridge';
import { FERRAN_EATS, byEye, farOff } from './uphill';
import { waiting } from './asides';
import { thirst, unasked, type WaterHint } from './glass';
import { askable, nextOf, type WeekendHint } from './weekend';

export const HINTS = [
  'fog', 'cow', 'casks', 'other', 'towel', 'tin', 'thistle', 'crab', 'captain', 'trade', 'pub', 'quim', 'dolors', 'granny', 'square',
  'bread', 'tomato', 'rub', 'good', 'feed', 'fishy', 'lure', 'wind', 'throw',
  'hill', 'rude', 'bridge', 'still', 'hook', 'patch', 'warm', 'drink', 'gate', 'back', 'dinner', 'eat', 'ferran', 'away', 'dog', 'sink', 'table', 'week', 'sail',
  'key', 'shut', 'hide', 'air', 'loaf', 'chop', 'drop', 'third', 'veg', 'steak',
  'nTin', 'nCow', 'nLetter', 'nSea', 'nCrab', 'nDance', 'nLid', 'nSky', 'nBed'
] as const;
/** For whoever is in the middle of a conversation: a nudge towards one of the replies there are, and then which. */
export const REPLIES = [
  'mum', 'ask', 'insult', 'aboard', 'lose', 'green', 'lady', 'last', 'bout', 'blank', 'final', 'scrub', 'eye', 'who', 'oilcan', 'steeple', 'cut', 'sure', 'step', 'form', 'lead', 'word', 'notes', 'pour', 'order', 'steakSlice', 'others', 'bill', 'speak', 'wave',
  'hamHamish', 'hamDolors', 'hamFisher', 'hamQuim'
] as const;
export type HintId = (typeof HINTS)[number] | WeekendHint | WaterHint | (typeof REPLIES)[number] | 'another' | 'bottle';

export type Move = { verb: Verb; spot: Spot; item?: Item } | { join: readonly [Item, Item] } | { say: string } | { self: Item };
export interface Step {
  hint: HintId;
  move: Move;
  /** The plain words for it, where they go by how far he has got with it. */
  plain?: LineKey;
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
const FORECAST: readonly HintId[] = ['fog', 'cow', 'captain', 'trade', 'wind', 'warm', 'hide', 'air', 'sail', 'nSky', 'sand', 'hinge', 'four', 'oiled', 'unpack', 'fill', 'keep'];
/** Those with something to be said between the nudge and the whole of it, for whoever would sooner work it out. */
const MIDDLE: Partial<Record<HintId, LineKey>> = { dolors: 'hint.dolorsHalf', sink: 'hint.sinkHalf', air: 'hint.airHalf', steak: 'hint.steakHalf', tip: 'hint.tipHalf' };

/** What is done in a place that the plain words for it take as read, for whoever is somewhere else. */
const INSIDE: Partial<Record<Place, readonly HintId[]>> = { still: ['hook', 'patch', 'warm', 'drink'], butcher: ['air', 'loaf', 'chop', 'drop', 'veg', 'steak', 'third'] };
const whither = (s: Story, id: HintId): Beat[] => (['still', 'butcher'] as const).filter(at => s.place !== at && INSIDE[at]!.includes(id)).flatMap(at => say('fernando', `hint.at.${at}`));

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
  if (!f.tucked) return { ...at('nTin', 'use', 'towel', 'tin'), plain: 'hint.nTin3' };
  if (!f.guarded) return at('nCow', 'moan', 'cow');
  if (!f.bottled) {
    if (!items.includes('message')) return { hint: 'nLetter', move: { join: ['letter', 'bottle'] } };
    if (!f.thrown) return at('nSea', 'use', 'sea', 'message');
    return asked.includes('nt.grip') ? { ...at('nCrab', 'give', 'crab', 'message'), plain: 'hint.nCrab3' } : at('nCrab', 'moan', 'crab');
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
    // Whoever has got up from her table has to be told of the gate before anything that is done at it.
    if (s.place !== 'house') return at('back', 'house', 'talk', 'avia');
    if (s.asked.includes('avia.table')) return at('sink', 'house', 'talk', 'avia');
    if (!s.items.includes('plate')) return at('dinner', 'house', 'talk', 'avia');
    if (!n('ate')) return { hint: 'eat', move: { self: 'plate' }, place: 'house' };
    // The second one has to go past her, and she only looks away for a war.
    if (n('ferran') === 1 && !farOff(s)) return at('away', 'house', 'moan', 'soup');
    return n('ferran') < FERRAN_EATS ? { ...at('ferran', 'house', 'give', 'ferran', 'plate'), ...(n('ferran') && { plain: 'hint.ferran3' as const }) } : at('dog', 'house', 'give', 'dog', 'plate');
  }
  // Behind that door there is nothing else, and no way out of it either.
  if (s.place !== 'butcher' && !s.items.includes('table')) return { hint: 'table', move: { join: ['cloth', 'empty'] } };
  if (f.washed && !f.against && (s.place === 'butcher' || f.tide || f.sawButcher || s.items.includes('key') || s.asked.includes('regular.one') || s.asked.includes('news.steak'))) {
    if (!f.sawButcher) return s.items.includes('key') ? at('shut', 'square', 'use', 'stall', 'key') : at('key', 'pub', 'talk', 'quim');
    if (f.packed && !f.aired) return at('air', 'butcher', 'moan', 'sky');
    if (!f.aired) return { ...at('hide', 'butcher', 'use', 'hams'), weather: ['fog'], ...(s.weather === 'fog' && { plain: 'hint.hideFog' as const }) };
    if (f.vegFed) return at('steak', 'butcher', 'use', 'steak');
    if (s.items.includes('sandwich')) return at('veg', 'butcher', 'give', 'nuria', 'sandwich');
    // All of it first, and then his hands do it by themselves.
    const rubbed = s.items.includes('rubbed');
    if (!rubbed && !s.items.includes('bread')) return at('loaf', 'butcher', 'talk', 'dolors');
    if (!rubbed && !s.items.includes('tomato')) return at('chop', 'butcher', 'talk', 'fisher');
    if (!s.items.includes('goodoil')) return at('drop', 'butcher', 'talk', 'granny');
    return { hint: 'third', place: 'butcher', move: { join: rubbed ? ['rubbed', 'goodoil'] : ['bread', 'tomato'] } };
  }
  // There is a queue in the square, and somebody has to have brought the bread.
  if (late(s)) {
    const made = (['sandwich', 'rubbed'] as const).find(i => s.items.includes(i));
    if (made) return at('week', 'butcher', 'give', 'carme', made);
    // Either half of it will do, since somebody in there has the other.
    const half = (['bread', 'tomato'] as const).find(i => s.items.includes(i));
    return half ? at('week', 'butcher', 'give', 'carme', half) : at('week', 'pub', 'take', 'loaf');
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
    return first ? make : { ...make, hint: 'another', plain: `hint.${make.hint}2` as LineKey };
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
  if (!has('list')) return { ...paper(), hint: 'bottle', plain: `hint.${paper().hint}2` as LineKey };
  return { hint: s.weather === 'wind' ? 'throw' : 'wind', move: { verb: 'talk', spot: 'hamish' }, place: 'square', weather: ['wind'] };
}

/** Where he might be asked about her case, and with it under his arm that is anywhere he is not a guest. */
const NEAR: readonly Place[] = ['beach', 'harbour', 'wreck'];
const ABOUT: readonly Place[] = [...NEAR, 'pub', 'square', 'shop'];
/** Her case, for as long as he is where it is to be found and has not been told straight out where to go for it: nobody has to fetch it. */
function weekend(s: Story): Goal | null {
  const id = nextOf(s);
  if (!id || !(id === 'unpack' ? ABOUT : NEAR).includes(s.place)) return null;
  // In front of the waiter there is nothing else to be asked about.
  if (times(s, `hint.${id}2`) && !(id === 'tip' && s.place === 'wreck')) return null;
  const wreck = { verb: 'use', spot: 'wreck' } as const;
  switch (id) {
    case 'sand': return { hint: id, move: wreck, place: 'beach', weather: ['wind'] };
    case 'hinge': return { hint: id, move: wreck, place: 'beach', weather: CLEAR };
    case 'four': return { hint: id, move: { verb: 'talk', spot: 'fisher' }, place: 'harbour', weather: ['fog', 'sun', 'wind'] };
    case 'oiled': return { hint: id, move: { ...wreck, item: 'four' }, place: 'beach', weather: CLEAR };
    case 'unpack': return { hint: id, move: { verb: 'give', spot: s.weather === 'rain' ? 'booth' : 'captain', item: 'case' }, place: 'harbour' };
    case 'tip': {
      const item = (['tomato', 'rubbed', 'pound'] as const).find(i => s.items.includes(i));
      if (item) return { hint: id, move: { verb: 'give', spot: 'waiter', item }, place: 'wreck' };
      return { ...(s.asked.includes('waiter') ? { move: { verb: 'use', spot: 'tables' } } : { move: { verb: 'talk', spot: 'waiter' } }), hint: id, place: 'wreck', plain: 'hint.tipPlate' };
    }
  }
}

/** Everywhere between the pub and the angels, which is as far as a glass of water has to go. */
const ROUND: readonly Place[] = ['pub', 'harbour', 'beach', 'square', 'shop', 'hill', 'still'];
/** The glass of water, on the same terms: until he has been told straight out, and never in the way. */
function water(s: Story): Goal | null {
  const id = thirst(s);
  // Whoever has lost it on the way has to be told what it was that he did.
  const spilt = id === 'fill' && times(s, 'sips') > 0;
  if (!id || !ROUND.includes(s.place) || times(s, `hint.${id}2`) > Number(spilt)) return null;
  switch (id) {
    case 'clean': return { hint: id, move: { verb: 'take', spot: 'samples' }, place: 'still' };
    case 'fill': return { hint: id, move: { verb: 'give', spot: 'sky', item: 'glass' }, place: ['beach', 'square', 'hill'].includes(s.place) ? s.place : 'harbour', weather: ['rain'], ...(spilt && { plain: 'hint.fill3' }) };
    case 'keep': return { hint: id, move: { verb: 'moan', spot: 'sky' }, weather: ['rain'] };
    case 'serve': return { hint: id, move: { verb: 'give', spot: 'sink', item: 'water' }, place: 'pub' };
  }
}
/**
 * Whatever he has begun besides, one thing at a time. What he is here for is
 * said first, all of it, unless the glass is full and there is no time to lose.
 */
const errand = (s: Story): Goal | null => weekend(s) ?? (s.items.includes('water') || times(s, `hint.${goal(s).hint}2`) ? water(s) : null);

/** What to say, for somebody in the middle of a conversation. It is always about what is on the list in front of him. */
function reply(s: Story): Step {
  const talk = s.talk!;
  const excuse = s.duel.excuse as Excuse | 'final' | null;
  const open = choices(s).map(c => c.id);
  const on = (hint: HintId, id: string): Step => ({ hint, move: { say: id } });
  switch (talk) {
    case 'tomato': return on('cut', 'rub');
    case 'weather': {
      const { hint, weather = hint === 'warm' ? (['sun'] as const) : [] } = errand(s) ?? goal(s);
      // Wanting the fog there is already is no use to whoever is stood on the beach, with the way off it gone.
      return on('order', weather.find(w => open.includes(w)) ?? (s.weather === 'fog' ? 'sun' : 'bye'));
    }
    case 'dolors':
      if (excuse === 'final') return on('last', 'pay');
      return on(s.answers.length === EXCUSES.length ? 'lady' : 'green', s.answers.includes(excuse!) ? excuse! : 'um');
    case 'quim': return on('lose', open[0]);
    // Nobody wants advice about a towel while his mother is on the telephone.
    case 'mum': return on('mum', 'bye');
    case 'notes': return on('notes', 'bye');
    case 'troll':
      if (s.flags.crossed) return on('ask', 'enough');
      if (excuse === 'final') return on('final', 'wait');
      return s.verses.includes(excuse!) ? on('bout', excuse!) : on('blank', 'sorry');
    case 'leaving': return on('aboard', 'all');
    case 'washing': return excuse === 'final' ? on('last', 'pay') : on(byEye(s) ? 'eye' : 'scrub', excuse!);
    case 'lead': return on('lead', 'led');
    case 'lid': return on('word', 'notyet');
    case 'steak': return on('steakSlice', 'slice');
    case 'others': return on('others', 'all');
    case 'bill': return on('bill', open[0]);
    case 'steeple': return on('speak', open[0] === 'speak' ? 'speak' : 'none');
    case 'wave': return on('wave', 'bye');
    case 'donkey': if (open.includes('waltz')) return on('step', 'waltz');
  }
  if (talk.startsWith('hook')) {
    const who = CALLERS[Number(talk.at(-1)) - 1];
    return on(HAMS[who], HAM_SAYS[who]);
  }
  if (talk.startsWith('sure')) return on('sure', 'yes');
  if (talk.startsWith('form')) return on('form', open[0]);
  const { hint } = goal(s);
  if (hint === 'rude' && open.includes('insult') && (VERSES as readonly string[]).includes(TAUGHT[`${talk}.insult`] ?? '')) return on('insult', 'insult');
  if (talk === 'angels' && !s.flags.sent) return on('pour', s.asked.includes('angels.first') ? 'drink' : 'first');
  if (talk === 'angels' && open.includes('glass')) return on('clean', 'glass');
  if (talk === 'fisher' && open.includes('hinge')) return on('oilcan', 'hinge');
  if (hint === 'key' && open.includes('one')) return on('who', 'one');
  if (talk === 'hamish' && hint === 'throw') return on('steeple', 'throw');
  // One question to a plate, and whatever else has no way out of it but on.
  if (talk === 'avia' || !open.includes('bye')) return on('dinner', open[0]);
  // Once he has said that he has nothing to add, he may as well say what comes after it.
  return times(s, 'hint.ask2') ? { ...goal(s), move: { say: 'bye' } } : on('ask', 'bye');
}
const HAMS: Record<string, HintId> = { hamish: 'hamHamish', dolors: 'hamDolors', fisher: 'hamFisher', quim: 'hamQuim' };

/** The next move there is to make, from wherever the story has got to. */
export function step(s: Story): Step {
  if (s.talk) return reply(s);
  const side = errand(s);
  const { hint, move, place = s.place, weather, plain } = side ?? goal(s);
  const moan: Move = { verb: 'moan', spot: 'sky' };
  // Nobody finds the path off the beach in the fog.
  if (!side && s.place === 'beach' && s.weather === 'fog' && (place !== 'beach' || weather || hint === 'cow')) return { hint: 'fog', move: moan };
  if (side && s.place === 'beach' && s.weather === 'fog') return { hint, move: moan };
  const next: Move = s.place !== place ? { verb: 'use', spot: WAY[s.place](place) } : move;
  // Whatever cannot be seen cannot be pointed at, and that goes for the way there.
  const hidden = 'spot' in next && (!visible(s).includes(next.spot) || murky(s, next.spot));
  if (!hidden && (s.place !== place || !weather || weather.includes(s.weather))) return { hint, move: next, plain };
  return { hint, move: moan, plain, first: !FORECAST.includes(hint) };
}

/** Whether Fernando has already nudged him about this, and will now say it straight. */
export function nudged(s: Story): boolean {
  const { hint } = step(s);
  const half = MIDDLE[hint];
  return s.asked.includes(`hint.${hint}`) && (!half || times(s, half) > 0);
}

/** One thing there is to do besides: what is said of it, from the nudge to the plain words, and whether it is still to be done. */
type Side = readonly [open: unknown, ...lines: [LineKey, ...LineKey[]]];

/**
 * What there is to do besides, for whoever is ready to go and asks once more.
 * Asked again he stays with the same thing until he has said it plainly, and
 * then it is the turn of whichever he has said least about.
 */
function besides(s: Story): Beat[] {
  const { flags: f, asked } = s;
  const fetch = nextOf(s);
  const thirsts = thirst(s);
  const pound = s.items.includes('pound');
  const half = fetch && MIDDLE[fetch];
  const all: readonly Side[] = [
    // What is under his arm, or sitting in front of him, comes before what is not.
    fetch ? [true, `hint.${fetch}`, ...(half ? [half] : []), fetch === 'tip' && s.place === 'wreck' ? 'hint.tipPlate' : `hint.${fetch}2`] : [askable(s), asked.includes('wreck') ? 'hint.case2' : 'hint.case', 'hint.case2'],
    thirsts ? [true, `hint.${thirsts}`, thirsts === 'fill' && times(s, 'sips') ? 'hint.fill3' : `hint.${thirsts}2`] : [unasked(s), 'hint.unserved', 'hint.unserved2'],
    f.invited ? [!f.courted, 'hint.teaRain'] : [!f.courted, 'hint.tea', 'hint.tea2'],
    [!f.paid || !f.kissed, f.paid ? 'hint.oweKiss' : pound ? 'hint.owePay' : f.kissed ? 'hint.owePound' : 'hint.owe'],
    [!f.shod, f.gerald ? 'hint.gerald3' : 'hint.gerald'],
    f.waltz || f.shod ? [!f.danced, f.waltz ? 'hint.danceHer' : 'hint.danceShod'] : [!f.danced, 'hint.dance', 'hint.dance2'],
    [!f.hat && SPEECH.some(who => !asked.includes(`${who}.speech`)), 'hint.speech'],
    [f.down && !times(s, 'hup') && !times(s, 'hint.hup'), 'hint.hup'], [f.crossed && !f.scarf, 'hint.scarf'],
    [f.sent && !f.halo, s.items.includes('halo') ? 'hint.halo3' : asked.includes('angels.halo') ? 'hint.halo2' : 'hint.halo'], [f.crossed && !wicked(s), 'hint.wicked'],
    [waiting(s, 'pub'), 'hint.byePub'], [waiting(s, 'square'), 'hint.byeSquare'], [waiting(s, 'harbour'), 'hint.byeHarbour'], [s.items.includes('table') && !asked.includes('mum.last'), 'hint.byeMum'],
    s.place === 'house' ? [f.against && !asked.includes('gap'), 'hint.gapHere'] : [f.against && !asked.includes('gap'), 'hint.gap', 'hint.gap2'], [witnesses(s) > 0 && !asked.includes('wars.mine'), witnesses(s) < WITNESSES.length ? 'hint.wars' : 'hint.warsHer']
  ];
  const ends = all.filter(([open]) => open).map(([, ...lines]) => [...new Set(lines)]);
  const told = (lines: LineKey[]) => times(s, lines.at(-1)!);
  const begun = ends.find(lines => times(s, lines[0]) > told(lines));
  const next = begun ?? ends.sort((a, b) => told(a) - told(b))[0] ?? (s.items.includes('table') ? (['hint.byeNone'] as LineKey[]) : null);
  if (!next) return [];
  const line = next.find(l => times(s, l) <= told(next))!;
  return [{ who: 'fernando', line }, ...(line === 'hint.wicked' ? whose(missing(s)!) : []), { change: x => void (x.count[line] = times(x, line) + 1) }];
}

/** Fernando, from behind the headache. */
export function hint(s: Story): Beat[] {
  if (s.flags.done) return [];
  const { hint: id, first, plain = `hint.${id}2` as LineKey } = step(s);
  const met = s.asked.includes('hint');
  const again = nudged(s);
  const more = (id === 'wind' || id === 'throw' || id === 'sail' || id === 'week') && again ? besides(s) : [];
  // What he has said straight he need not say every time, if there is something else.
  const told = times(s, `hint.${id}2`);
  const half = s.asked.includes(`hint.${id}`) && (!again || told % 2) ? MIDDLE[id] : undefined;
  // Once he has said it straight and is asked again for the same, he owns up to it every other time.
  const same = again && told > 1 && told % 2 === 0 && !half && !more.length && !strange(s) && s.place !== 'night' ? say('fernando', told % 4 === 2 ? 'hint.same' : 'hint.same2') : [];
  const line: LineKey = half ?? (again ? plain : id === 'dog' && (s.count.ferran ?? 0) < FERRAN_EATS ? 'hint.dog1' : `hint.${id}`);
  return [
    // That night it is the donkey who knows, and he who has it from him.
    ...(s.place === 'night' ? say('donkey', 'donkey.says') : met ? [] : ([{ who: 'fernando', line: 'fernando.psst' }, { who: 'paco', line: 'fernando.who' }, { who: 'fernando', line: 'fernando.me' }] as const)),
    // In the middle of a bout that nobody has armed him for, or asked twice who there is to ask, he says who.
    ...(strange(s) ? whose(s.duel.excuse!) : more.length && told % 3 ? [] : [...same, ...(again ? whither(s, id) : []), ...(first ? say('fernando', again ? 'hint.first2' : 'hint.first') : []), { who: 'fernando', line } as const, ...(id === 'rude' && again ? whose(teacher(s)[0]) : [])]),
    ...more,
    { change: x => {
      x.asked = [...new Set([...x.asked, ...(x.place === 'night' ? [] : ['hint']), `hint.${id}`])];
      if (again) x.count[`hint.${id}2`] = told + 1;
      if (half) x.count[half] = 1;
    } }
  ];
}
