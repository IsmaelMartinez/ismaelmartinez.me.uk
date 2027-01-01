/** How a test plays the adventure: by what is on the screen, as anybody would. */
import { expect } from 'vitest';
import { CALLERS, HAM_SAYS } from '../../src/games/casks/butcher';
import { hint, step, type Move } from '../../src/games/casks/hints';
import { SINK_WIN } from '../../src/games/casks/uphill';
import { type LineKey } from '../../src/games/casks/lines/en';
import { type Place, type Spot } from '../../src/games/casks/places';
import {
  EXCUSES, FLAGS, ITEMS, VERBS, act, choices, choose, combine, createStory, handle, run, visible,
  type Beat, type Flag, type Item, type Story, type Verb, type Weather
} from '../../src/games/casks/story';

export const said = (beats: Beat[]): LineKey[] => beats.flatMap(b => ('line' in b ? [b.line] : []));

/** Does one thing as a player would, which means it has to be there to be done. */
export function play(s: Story, verb: Verb, spot: Spot, item?: Item): LineKey[] {
  expect(visible(s), `${spot} in the ${s.place} in the ${s.weather}`).toContain(spot);
  if (item) expect(s.items).toContain(item);
  const beats = act(s, verb, spot, item);
  run(s, beats);
  return said(beats);
}

export function pick(s: Story, id: string): LineKey[] {
  expect(choices(s).map(c => c.id)).toContain(id);
  const beats = choose(s, id);
  run(s, beats);
  return said(beats);
}

/** On to the end of whatever waits for him half way: the bill, the speech up the steeple, the waving from the boat. */
export function onward(s: Story): LineKey[] {
  const heard: LineKey[] = [];
  for (let i = 0; i < 4 && (s.talk === 'bill' || s.talk === 'steeple' || s.talk === 'wave'); i++) heard.push(...pick(s, s.talk === 'wave' ? 'bye' : choices(s)[0].id));
  return heard;
}

export function join(s: Story, one: Item, two: Item): LineKey[] {
  const beats = combine(s, one, two);
  run(s, beats);
  return said(beats);
}

export function moanUntil(s: Story, ...weathers: Weather[]): void {
  for (let i = 0; i < 4 && !weathers.includes(s.weather); i++) {
    play(s, 'moan', 'sky');
    // Whoever has had all four can have any of them for the begging.
    if (s.talk === 'weather') pick(s, choices(s).find(c => weathers.includes(c.id as Weather))!.id);
  }
  expect(weathers).toContain(s.weather);
}

/** Walks to a place by the ways there are. */
export function goTo(s: Story, place: Place): void {
  const down = { hill: 'up', still: 'up', house: 'up' } as const;
  const out = { hill: 'out', still: 'out', house: 'out' } as const;
  const way: Record<Place, Partial<Record<Place, Spot>>> = {
    beach: { harbour: 'path', pub: 'path', square: 'path', shop: 'path', wreck: 'wreck' },
    harbour: { beach: 'back', pub: 'door', square: 'up', shop: 'shop', ...down },
    shop: { beach: 'shopdoor', harbour: 'shopdoor', pub: 'shopdoor', square: 'shopdoor', hill: 'shopdoor', still: 'shopdoor', house: 'shopdoor' },
    pub: { beach: 'out', harbour: 'out', square: 'out', shop: 'out', ...out },
    square: { beach: 'down', harbour: 'down', pub: 'down', shop: 'down', hill: 'hill', still: 'hill', house: 'hill' },
    hill: { square: 'lane', harbour: 'lane', pub: 'lane', shop: 'lane', beach: 'lane', still: 'still', house: 'gate' },
    still: { hill: 'yard', square: 'yard', harbour: 'yard', pub: 'yard', house: 'yard' },
    house: { hill: 'front', square: 'front', harbour: 'front', pub: 'front', still: 'front' },
    deck: {},
    night: {},
    butcher: { square: 'street', harbour: 'street', pub: 'street', shop: 'street', beach: 'street', hill: 'street', still: 'street', house: 'street' },
    wreck: { beach: 'hatch', harbour: 'hatch', pub: 'hatch', square: 'hatch', shop: 'hatch', hill: 'hatch', still: 'hatch', house: 'hatch' }
  };
  for (let i = 0; i < 6 && s.place !== place; i++) {
    if (s.place === 'beach' || (s.place === 'square' && way.square[place] === 'hill')) moanUntil(s, 'sun', 'rain', 'wind');
    play(s, 'use', way[s.place][place === 'wreck' && s.place !== 'beach' ? 'beach' : place]!);
  }
  expect(s.place).toBe(place);
}

/** Does a move that somebody has worked out for him. */
export function follow(s: Story, move: Move): LineKey[] {
  if ('say' in move) return pick(s, move.say);
  if ('join' in move) return join(s, ...move.join);
  if ('self' in move) {
    const beats = handle(s, 'use', move.self);
    run(s, beats);
    return said(beats);
  }
  return play(s, move.verb, move.spot, move.item);
}

/** What flattens whatever has just been said to him: the last of it was never taught. */
export const flat = (s: Story): string => (s.duel.excuse === 'final' ? 'pay' : s.duel.excuse!);

/** Loses to Quim until there is nothing left to learn, as anybody would. */
export function learn(s: Story): void {
  for (let i = 0; i < 30 && s.answers.length < EXCUSES.length; i++) {
    if (!s.talk) play(s, 'talk', 'quim');
    pick(s, choices(s)[0].id);
  }
  expect(s.answers).toHaveLength(EXCUSES.length);
}

/** The beach the night before, from wherever he has got to with it to the end of it. */
export function lastBeach(s: Story): void {
  if (s.talk === 'lead') pick(s, 'led');
  if (s.talk === 'lid') pick(s, 'notyet');
  if (s.items.includes('towel')) play(s, 'use', 'dry', 'towel');
  if (s.items.includes('tin')) play(s, 'use', 'towel', 'tin');
  if (!s.flags.guarded) play(s, 'moan', 'cow');
  if (s.items.includes('letter')) join(s, 'letter', 'bottle');
  if (!s.flags.thrown) play(s, 'use', 'sea', 'message');
  if (!s.flags.bottled) {
    play(s, 'moan', 'crab');
    play(s, 'give', 'crab', 'message');
  }
  if (!s.flags.waltzed) {
    play(s, 'talk', 'donkey');
    pick(s, 'led');
  }
  if (!s.flags.lidded) {
    play(s, 'use', 'full', 'paint');
    pick(s, 'notyet');
  }
  if (!s.flags.blanket) play(s, 'moan', 'sky');
  play(s, 'use', 'hollow');
  expect(s.place).toBe('house');
}

/** Plays from wherever a story has got to through to the hat, by what is on the screen alone. */
export function finish(s: Story): void {
  if (s.place === 'night') lastBeach(s);
  if (s.talk === 'tomato') pick(s, 'rub');
  if (s.talk === 'dolors') while (s.talk) pick(s, s.duel.excuse === 'final' ? 'pay' : 'um');
  if (s.talk === 'troll' && s.flags.crossed) pick(s, 'enough');
  while (s.talk) pick(s, choices(s).at(-1)!.id);
  if (s.flags.hat) return uphill(s);
  const need = (item: Item) => !s.items.includes(item);
  if (s.place === 'beach' && !s.flags.cowGone) moanUntil(s, 'rain');
  const onBeach = () => {
    if (s.place !== 'beach') goTo(s, 'beach');
    if (!s.flags.cowGone) moanUntil(s, 'rain');
    moanUntil(s, 'sun', 'rain', 'wind');
  };
  if (need('empty') || need('full') || (need('boot') && need('tin')) || need('list')) {
    onBeach();
    for (const cask of ['empty', 'full'] as const) if (need(cask)) play(s, 'take', cask);
    if (need('towel')) play(s, 'take', 'towel');
    if (need('boot') && need('tin')) play(s, 'take', 'tin');
    if (need('list')) {
      if (need('thistle')) play(s, 'take', 'thistle');
      play(s, 'give', 'crab', 'thistle');
    }
  }
  const quay = () => goTo(s, 'harbour');
  if (!s.flags.quest) {
    quay();
    moanUntil(s, 'sun', 'wind');
    play(s, 'talk', 'captain');
    pick(s, 'bye');
  }
  if (need('boot')) {
    quay();
    moanUntil(s, 'fog');
    play(s, 'give', 'fisher', 'tin');
  }
  if (!s.flags.bill) {
    goTo(s, 'pub');
    if (s.answers.length < EXCUSES.length) learn(s);
    if (s.talk) pick(s, s.duel.excuse ? 'um' : 'bye');
    if (s.talk) pick(s, 'bye');
    play(s, 'talk', 'dolors');
    for (let i = 0; i < 4; i++) pick(s, flat(s));
    onward(s);
    expect(s.flags.bill).toBe(true);
  }
  if (!s.flags.dominoes) {
    goTo(s, 'pub');
    play(s, 'give', 'granny', 'button');
  }
  const rubbed = () => {
    if (!need('rubbed')) return;
    if (need('bread')) {
      goTo(s, 'pub');
      play(s, 'take', 'loaf');
    }
    if (need('tomato')) {
      quay();
      play(s, 'take', 'tomatoes');
    }
    join(s, 'tomato', 'bread');
    pick(s, 'rub');
  };
  if (!s.flags.gullGone) {
    if (need('fishy')) {
      rubbed();
      join(s, 'rubbed', 'oil');
    }
    goTo(s, 'square');
    moanUntil(s, 'sun', 'rain', 'wind');
    play(s, 'give', 'gull', 'fishy');
  }
  if (!s.flags.fed) {
    if (need('sandwich')) {
      rubbed();
      join(s, 'goodoil', 'rubbed');
    }
    goTo(s, 'square');
    play(s, 'give', 'nuria', 'sandwich');
  }
  goTo(s, 'square');
  moanUntil(s, 'wind');
  play(s, 'talk', 'hamish');
  pick(s, 'throw');
  onward(s);
  uphill(s);
}

/** From the foot of the church to the ferry, however much of it has been done. */
export function uphill(s: Story): void {
  const need = (item: Item) => !s.items.includes(item);
  if (!s.flags.crossed) {
    if (!s.flags.troll) goTo(s, 'hill');
    const lessons = [['coat', 'hamish', 'square'], ['school', 'nuria', 'square'], ['string', 'band', 'square'], ['head', 'tower', 'square']] as const;
    for (const [verse, who, where] of lessons) {
      if (s.verses.includes(verse)) continue;
      goTo(s, where);
      if (!s.talk) play(s, 'talk', who);
      if (s.talk) pick(s, 'insult');
      if (s.talk) pick(s, 'bye');
    }
    goTo(s, 'hill');
    for (let i = 0; i < 40 && !s.flags.crossed; i++) {
      if (!s.talk) play(s, 'talk', 'troll');
      const now = s.duel.excuse!;
      pick(s, now === 'final' ? 'wait' : s.verses.includes(now) ? now : 'sorry');
    }
    expect(s.flags.crossed).toBe(true);
  }
  if (!s.flags.sent) {
    goTo(s, 'still');
    if (!s.flags.angels) {
      if (!s.flags.hung) play(s, 'use', 'hook', 'full');
      if (!s.flags.angels && !s.flags.stood) play(s, 'use', 'patch', 'empty');
      for (let i = 0; i < 4 && !s.flags.angels; i++) moanUntil(s, s.weather === 'sun' ? 'rain' : 'sun');
    }
    if (!s.talk) play(s, 'talk', 'angels');
    if (!s.asked.includes('angels.first')) pick(s, 'first');
    pick(s, 'drink');
    pick(s, 'bye');
  }
  if (!s.flags.washed) {
    if (s.place !== 'house') goTo(s, 'house');
    for (let i = 0; i < 20 && !s.asked.includes('avia.table'); i++) {
      if (s.talk === 'avia') pick(s, choices(s)[0].id);
      else if (s.items.includes('plate')) {
        if (!s.count.ate) follow(s, { self: 'plate' });
        else if ((s.count.ferran ?? 0) < 2) {
          // The second of them goes by her while she is in the war.
          if (s.count.ferran) play(s, 'moan', 'soup');
          play(s, 'give', 'ferran', 'plate');
        }
        else {
          play(s, 'give', 'dog', 'plate');
          for (let n = 0; n < 3; n++) pick(s, 'yes');
        }
      } else {
        play(s, 'talk', 'avia');
      }
    }
    play(s, 'talk', 'avia');
    for (let i = 0; i < SINK_WIN; i++) pick(s, flat(s));
    expect(s.flags.washed).toBe(true);
  }
  if (s.place === 'night') lastBeach(s);
  if (need('table')) join(s, 'cloth', 'empty');
  butchers(s);
  goTo(s, 'harbour');
  moanUntil(s, 'sun', 'wind');
  play(s, 'talk', 'captain');
  if (s.talk === 'leaving') pick(s, 'all');
  // She makes sure of whoever has hardly done anything for anybody.
  if (s.talk === 'leaving') pick(s, 'all');
  onward(s);
}

/** The one against: from the captain's quay to the last slice, however much of it has been done. */
export function butchers(s: Story): void {
  const need = (item: Item) => !s.items.includes(item);
  if (s.flags.against) return;
  if (!s.flags.sawButcher) {
    if (need('key')) {
      goTo(s, 'pub');
      play(s, 'talk', 'quim');
      pick(s, 'one');
      pick(s, 'bye');
    }
    goTo(s, 'square');
    play(s, 'use', 'stall', 'key');
  }
  if (s.place !== 'butcher') {
    goTo(s, 'square');
    play(s, 'use', 'stall');
  }
  if (!s.flags.packed) {
    moanUntil(s, 'fog');
    play(s, 'use', 'hams');
    for (let i = 0; i < 4 && s.talk; i++) pick(s, HAM_SAYS[CALLERS[Number(s.talk.at(-1)) - 1]]);
  }
  if (!s.flags.aired) moanUntil(s, 'sun');
  if (s.talk === 'others') pick(s, 'all');
  if (s.talk === 'others') pick(s, 'all');
  if (!s.flags.vegFed) {
    if (need('sandwich')) {
      if (need('rubbed')) {
        if (need('bread')) play(s, 'talk', 'dolors');
        if (need('tomato')) play(s, 'talk', 'fisher');
        // His hands see to it by themselves.
        join(s, 'bread', 'tomato');
      }
      if (need('sandwich') && need('goodoil')) play(s, 'talk', 'granny');
      if (need('sandwich')) join(s, 'rubbed', 'goodoil');
    }
    play(s, 'give', 'nuria', 'sandwich');
  }
  play(s, 'use', 'steak');
  pick(s, 'slice');
  expect(s.flags.against).toBe(true);
}

/** Does what the hints say and nothing else, a move at a time. */
export function obey(s: Story, hear: (beats: Beat[]) => void = () => {}): void {
  for (let moves = 0; moves < 200 && !s.flags.done; moves++) {
    for (let asked = 0; asked < 3; asked++) {
      const beats = hint(s);
      hear(beats);
      run(s, beats);
    }
    const { move } = step(s);
    follow(s, move);
  }
}

/** A player with no plan and no fear. */
export function wander(s: Story, rng: () => number, moves: number, hear: (beats: Beat[]) => void = () => {}): void {
  const any = <T>(from: readonly T[]): T => from[Math.floor(rng() * from.length)];
  const go = (beats: Beat[]) => {
    hear(beats);
    run(s, beats);
  };
  for (let i = 0; i < moves && !s.flags.done; i++) {
    const dice = rng();
    if (s.talk) go(choose(s, any(choices(s)).id));
    else if (dice < 0.1) go(handle(s, any(VERBS), any(s.items)));
    else if (dice < 0.2) go(combine(s, any(s.items), any(s.items)));
    else go(act(s, any(VERBS), any(visible(s)), dice < 0.5 ? any(s.items) : undefined));
  }
}

/** A story put down anywhere, whether or not one could get there. */
export const staged = (place: Place, weather: Weather, flags: Flag[], items: Item[] = [...ITEMS]): Story => {
  const s = createStory();
  s.place = place;
  s.weather = weather;
  s.items = [...items];
  for (const f of flags) s.flags[f] = true;
  return s;
};

/** Everything done but the last of it. */
export const LATE = FLAGS.filter(f => f !== 'done');

/** Everything done in the first part but to be thrown at a church, and what there was to be found by then. */
export const EARLY = LATE.slice(0, LATE.indexOf('down')).filter(f => f !== 'hat' && f !== 'pancetta');
export const FOUND = ITEMS.slice(0, ITEMS.indexOf('pancetta'));
