import { describe, it, expect } from 'vitest';
import { seededRng } from '../../src/games/engine/math';
import { HINTS, hint, step } from '../../src/games/casks/hints';
import { LINES } from '../../src/games/casks/lines';
import { en, type LineKey } from '../../src/games/casks/lines/en';
import { DRIPPING, ENTRANCE, ENTRY, FLOOR, H, HEADS, PLACES, PLACE_NAMES, RAISED, WIDTH, type Place, type Spot } from '../../src/games/casks/places';
import { AGAIN } from '../../src/games/casks/replies';
import {
  EXCUSES, FLAGS, ITEMS, NIGHTS, SPITE, TALKERS, VERBS, act, begin, choices, choose, combine, createStory, handle, restore, run, visible,
  type Beat, type Excuse, type Flag, type Item, type Speaker, type Story, type Talker, type Verb, type Weather
} from '../../src/games/casks/story';

const said = (beats: Beat[]): LineKey[] => beats.flatMap(b => ('line' in b ? [b.line] : []));

/** Does one thing as a player would, which means it has to be there to be done. */
function play(s: Story, verb: Verb, spot: Spot, item?: Item): LineKey[] {
  expect(visible(s), `${spot} in the ${s.place} in the ${s.weather}`).toContain(spot);
  if (item) expect(s.items).toContain(item);
  const beats = act(s, verb, spot, item);
  run(s, beats);
  return said(beats);
}

function pick(s: Story, id: string): LineKey[] {
  expect(choices(s).map(c => c.id)).toContain(id);
  const beats = choose(s, id);
  run(s, beats);
  return said(beats);
}

function join(s: Story, one: Item, two: Item): LineKey[] {
  const beats = combine(s, one, two);
  run(s, beats);
  return said(beats);
}

function moanUntil(s: Story, ...weathers: Weather[]): void {
  for (let i = 0; i < 4 && !weathers.includes(s.weather); i++) play(s, 'moan', 'sky');
  expect(weathers).toContain(s.weather);
}

/** Walks to a place by the ways there are. */
function goTo(s: Story, place: Place): void {
  const way: Record<Place, Partial<Record<Place, Spot>>> = {
    beach: { harbour: 'path', pub: 'path', square: 'path', shop: 'path' },
    harbour: { beach: 'back', pub: 'door', square: 'up', shop: 'shop' },
    shop: { beach: 'shopdoor', harbour: 'shopdoor', pub: 'shopdoor', square: 'shopdoor' },
    pub: { beach: 'out', harbour: 'out', square: 'out', shop: 'out' },
    square: { beach: 'down', harbour: 'down', pub: 'down', shop: 'down' }
  };
  for (let i = 0; i < 3 && s.place !== place; i++) {
    if (s.place === 'beach') moanUntil(s, 'sun', 'rain', 'wind');
    play(s, 'use', way[s.place][place]!);
  }
  expect(s.place).toBe(place);
}

/** What flattens whatever has just been said to him: the last of it was never taught. */
const flat = (s: Story): string => (s.duel.excuse === 'final' ? 'pay' : s.duel.excuse!);

/** Loses to Quim until there is nothing left to learn, as anybody would. */
function learn(s: Story): void {
  for (let i = 0; i < 30 && s.answers.length < EXCUSES.length; i++) {
    if (!s.talk) play(s, 'talk', 'quim');
    if (s.duel.excuse) pick(s, s.answers.includes(s.duel.excuse as Excuse) ? s.duel.excuse : 'um');
    else pick(s, choices(s).find(c => c.id !== 'bye' && !s.answers.includes(c.id as never))?.id ?? choices(s)[0].id);
  }
  expect(s.answers).toHaveLength(EXCUSES.length);
}

/** Plays from wherever a story has got to through to the hat, by what is on the screen alone. */
function finish(s: Story): void {
  if (s.talk === 'tomato') pick(s, 'rub');
  if (s.talk === 'dolors') while (s.talk) pick(s, s.duel.excuse === 'final' ? 'pay' : 'um');
  if (s.talk && s.duel.excuse) pick(s, 'um');
  while (s.talk) pick(s, choices(s).at(-1)!.id);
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
}

/** Does what the hints say and nothing else, a move at a time. */
function obey(s: Story, hear: (beats: Beat[]) => void = () => {}): void {
  for (let moves = 0; moves < 120 && !s.flags.done; moves++) {
    for (let asked = 0; asked < 2; asked++) {
      const beats = hint(s);
      hear(beats);
      run(s, beats);
    }
    const { move } = step(s);
    if ('say' in move) pick(s, move.say);
    else if ('join' in move) join(s, ...move.join);
    else play(s, move.verb, move.spot, move.item);
  }
}

/** A player with no plan and no fear. */
function wander(s: Story, rng: () => number, moves: number, hear: (beats: Beat[]) => void = () => {}): void {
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

describe('Two Casks: chapter one, up to the hat', () => {
  it('plays from the beach to the top of the steeple', () => {
    const s = run(createStory(), begin());
    expect(visible(s)).not.toContain('path');
    play(s, 'moan', 'sky');
    expect(s.weather).toBe('sun');
    // The cow is in the way until it rains, and the casks may not be left behind.
    expect(play(s, 'use', 'path')).toEqual(['path.cow']);
    expect(play(s, 'moan', 'sky')).toContain('cow.gone');
    expect(play(s, 'use', 'path')).toEqual(['path.casks']);
    play(s, 'take', 'empty');
    play(s, 'take', 'full');
    // A thistle wants a towel, and a crab wants a thistle.
    expect(play(s, 'take', 'thistle')).toEqual(['take.thistle']);
    play(s, 'take', 'towel');
    play(s, 'take', 'tin');
    play(s, 'take', 'thistle');
    expect(play(s, 'give', 'crab', 'thistle')).toContain('crab.list');
    expect(said(handle(s, 'look', 'list'))).toContain('promise.nuria');
    play(s, 'use', 'path');
    expect(s.place).toBe('harbour');

    // He is going home, not to the pub, and the captain is not coming out in this.
    expect(play(s, 'use', 'door')).toEqual(['door.why']);
    expect(play(s, 'use', 'up')).toEqual(['up.why']);
    for (const spot of ['captain', 'booth'] as const) expect(play(s, 'talk', spot)).toEqual(['booth.rain']);
    play(s, 'moan', 'sky');
    expect(play(s, 'talk', 'captain')).toContain('cap.rule');
    pick(s, 'bye');
    expect(play(s, 'use', 'door')).toEqual(['door.rule', 'door.shoe']);

    // The fisherman has his pride, and only the fog covers it.
    expect(play(s, 'give', 'fisher', 'tin')).toContain('trade.seen');
    expect(s.items).toContain('tin');
    play(s, 'moan', 'sky');
    play(s, 'give', 'fisher', 'tin');
    expect(s.items).toEqual(expect.arrayContaining(['boot', 'oil']));
    play(s, 'take', 'tomatoes');
    expect(play(s, 'use', 'door')).toContain('pub.sink');
    expect(s.place).toBe('pub');

    // No bill without a fight, and no winning it green.
    expect(play(s, 'take', 'loaf')).toEqual(['take.loafNo']);
    expect(play(s, 'talk', 'dolors')).toContain('dol.green');
    pick(s, 'um');
    expect(pick(s, 'um')).toContain('wash.missed');
    learn(s);
    expect(s.talk).toBeNull();
    play(s, 'talk', 'dolors');
    for (let i = 0; i < 3; i++) pick(s, flat(s));
    expect(pick(s, flat(s))).toContain('bill.steeple');
    play(s, 'take', 'loaf');
    expect(play(s, 'use', 'granny', 'button')).toContain('gran.double');
    expect(s.items).toContain('goodoil');
    expect(s.items).not.toContain('button');

    // The house on the hill is told of a thin man, once.
    expect(play(s, 'use', 'out')).toContain('mean.thin');
    expect(s.away).toBe(false);

    // Slicing it is not an option. It is on the list to be tried.
    join(s, 'bread', 'tomato');
    expect(pick(s, 'slice')).toContain('slice.silence');
    expect(s.items).toContain('bread');
    expect(s.items).not.toContain('tomato');
    play(s, 'take', 'tomatoes');
    join(s, 'bread', 'tomato');
    pick(s, 'rub');
    join(s, 'rubbed', 'oil');
    play(s, 'use', 'up');
    expect(s.place).toBe('square');

    // She can tell. He cannot, and has no standards.
    expect(play(s, 'give', 'nuria', 'fishy')).toContain('feed.tell');
    moanUntil(s, 'wind');
    expect(play(s, 'talk', 'hamish')).toBeTruthy();
    expect(pick(s, 'throw')).toContain('throw.nuria');
    pick(s, 'bye');
    expect(visible(s)).toContain('gull');

    goTo(s, 'pub');
    play(s, 'take', 'loaf');
    goTo(s, 'harbour');
    play(s, 'take', 'tomatoes');
    join(s, 'tomato', 'bread');
    pick(s, 'rub');
    join(s, 'goodoil', 'rubbed');
    goTo(s, 'square');
    expect(play(s, 'give', 'nuria', 'sandwich')).toContain('feed.three');

    // Thrown with a tenant in the hat, then without the wind, then properly.
    play(s, 'talk', 'hamish');
    expect(pick(s, 'throw')).toContain('throw.tenant');
    expect(play(s, 'give', 'gull', 'fishy')).toContain('gull.mine');
    expect(s.flags.gullGone).toBe(true);
    moanUntil(s, 'sun');
    expect(play(s, 'use', 'hamish', 'list')).toContain('throw.wind');
    moanUntil(s, 'rain');
    expect(play(s, 'use', 'hamish', 'list')).toContain('throw.rain');
    moanUntil(s, 'wind');
    expect(s.flags.done).toBeUndefined();
    const last = play(s, 'use', 'hamish', 'list');
    expect(last).toEqual(expect.arrayContaining(['hat.pancetta', 'hat.given', 'mean.pancetta']));
    expect(s.flags.done).toBe(true);
  });

  it('can be finished from wherever a player wanders to', () => {
    let byLuck = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const s = run(createStory(), begin());
      wander(s, seededRng(seed * 7919), 40 + seed * 6);
      if (s.flags.done) byLuck++;
      else finish(s);
      expect(s.flags.done, `seed ${seed}`).toBe(true);
    }
    // The wandering has to leave something to finish, or this proves nothing.
    expect(byLuck).toBeLessThan(60);
  });

  it('is finished by anybody who asks for hints and does as told', () => {
    const given = new Set<string>();
    const listen = (beats: Beat[]) => said(beats).forEach(line => given.add(line));
    const s = run(createStory(), begin());
    obey(s, listen);
    expect(s.flags.done).toBe(true);
    let byLuck = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const lost = run(createStory(), begin());
      wander(lost, seededRng(seed * 7919), 20 + seed * 6);
      if (lost.flags.done) byLuck++;
      else obey(lost, listen);
      expect(lost.flags.done, `seed ${seed}`).toBe(true);
    }
    expect(byLuck).toBeLessThan(60);
    // Every hint there is comes up for somebody, as a nudge and as plain words.
    expect(HINTS.flatMap(id => [`hint.${id}`, `hint.${id}2`]).filter(line => !given.has(line))).toEqual([]);
  });

  it('nudges first, and says it straight when asked again', () => {
    const s = run(createStory(), begin());
    expect(said(hint(s))).toEqual(['fernando.psst', 'fernando.who', 'fernando.me', 'hint.fog']);
    run(s, hint(s));
    expect(said(hint(s))).toEqual(['hint.fog2']);
    play(s, 'moan', 'sky');
    expect(said(hint(s))).toEqual(['hint.cow']);
    // Asking changes nothing else, and is remembered by a story that is put away.
    const before = structuredClone(s);
    run(s, hint(s));
    expect({ ...s, asked: before.asked }).toEqual(before);
    expect(said(hint(restore(JSON.stringify(s))!))).toEqual(['hint.cow2']);
  });

  it('has a dance, a free man, two shoes and a whole speech in it for whoever goes looking', () => {
    const s = run(createStory(), begin());
    while (!s.flags.dominoes) {
      const { move } = step(s);
      if ('say' in move) pick(s, move.say);
      else if ('join' in move) join(s, ...move.join);
      else play(s, move.verb, move.spot, move.item);
    }
    const all = (spot: Spot, ...ids: string[]) => {
      play(s, 'talk', spot);
      for (const id of ids) pick(s, id);
      if (s.talk) pick(s, 'bye');
    };
    goTo(s, 'pub');
    play(s, 'talk', 'donkey');
    play(s, 'talk', 'donkey');
    pick(s, 'jig');
    expect(pick(s, 'waltz')).toContain('dance.steps');
    all('dolors', 'speech', 'party', 'dance');
    expect(s.flags.danced).toBe(true);
    all('quim', 'was', 'speech');
    // Nobody gets into the shop while he is still being played for.
    goTo(s, 'harbour');
    expect(play(s, 'use', 'shop')).toEqual(['shop.closed']);
    goTo(s, 'pub');
    expect(play(s, 'talk', 'granny')).toContain('gran.gerald');
    expect(pick(s, 'free')).toContain('ger.lunch');
    goTo(s, 'shop');
    pick(s, 'night');
    pick(s, 'shoe');
    pick(s, 'form');
    for (let i = 0; i < 3; i++) {
      expect(choices(s).map(c => c.id)).not.toContain('bye');
      pick(s, choices(s)[i].id);
    }
    expect(s.flags.shod).toBe(true);
    expect(s.items).toContain('shoe');
    goTo(s, 'harbour');
    all('fisher', 'night', 'speech');
    moanUntil(s, 'sun', 'wind');
    all('captain', 'night', 'speech');
    goTo(s, 'square');
    all('hamish', 'night', 'speech');
    const heard = [play(s, 'talk', 'nuria'), pick(s, 'speech'), pick(s, 'night')].flat();
    expect(heard).toContain('last.all2');
    expect(s.night).toBeNull();
    expect(s.dance).toBeNull();
    pick(s, 'bye');
    const last: LineKey[] = [];
    for (let i = 0; i < 40 && !s.flags.done; i++) {
      const { move } = step(s);
      last.push(...('say' in move ? pick(s, move.say) : 'join' in move ? join(s, ...move.join) : play(s, move.verb, move.spot, move.item)));
    }
    expect(last).toEqual(expect.arrayContaining(['hat.ten', 'speech.way', 'speech.wallet', 'speech.name', 'speech.tree', 'speech.tax', 'speech.same', 'speech.word']));
    expect(s.flags.done).toBe(true);
  });

  it('is won against Dolors by knowing the answers, and by nothing else', () => {
    const inPub = (answers: Story['answers']): Story => {
      const s = createStory();
      Object.assign(s, { place: 'pub', items: ['boot'], answers: [...answers] });
      return s;
    };
    const s = inPub([...EXCUSES]);
    play(s, 'talk', 'dolors');
    pick(s, 'um');
    for (let i = 0; i < 4; i++) pick(s, flat(s));
    expect(s.flags.bill).toBe(true);
    // Two that everybody knows are never enough, wherever she starts.
    for (let turn = 0; turn < 6; turn++) {
      const green = inPub(['wallet', 'last']);
      green.turn = turn;
      play(green, 'talk', 'dolors');
      for (let i = 0; i < 9 && green.talk; i++) pick(green, green.answers.includes(green.duel.excuse as Excuse) ? green.duel.excuse! : 'um');
      expect(green.talk).toBeNull();
      expect(green.flags.bill).toBeUndefined();
    }
  });

  /** A story put down anywhere, whether or not one could get there. */
  const staged = (place: Place, weather: Weather, flags: Flag[], items: Item[] = [...ITEMS]): Story => {
    const s = createStory();
    s.place = place;
    s.weather = weather;
    s.items = [...items];
    for (const f of flags) s.flags[f] = true;
    return s;
  };
  const LATE = FLAGS.filter(f => f !== 'done');

  it('has an answer for every verb on everything, in every weather', () => {
    for (const place of PLACE_NAMES) {
      for (const weather of Object.keys(SPITE) as Weather[]) {
        for (const flags of [[], ['cowGone'], ['quest', 'bill'], LATE] as Flag[][]) {
          for (const items of [[], ['boot'], [...ITEMS]] as Item[][]) {
            const fresh = () => staged(place, weather, flags, items);
            for (const spot of visible(fresh())) {
              for (const verb of VERBS) expect(act(fresh(), verb, spot).length, `${verb} ${spot}`).toBeGreaterThan(0);
              for (const item of items) expect(act(fresh(), 'use', spot, item).length, `${item} on ${spot}`).toBeGreaterThan(0);
            }
          }
        }
      }
    }
    for (const one of ITEMS) for (const two of ITEMS) if (one !== two) expect(combine(staged('beach', 'sun', []), one, two).length, `${one} and ${two}`).toBeGreaterThan(0);
  });

  it('never opens the full cask', () => {
    const s = createStory();
    for (let i = 0; i < 9; i++) {
      const lines = play(s, 'use', 'full');
      expect(lines).toHaveLength(1);
      expect(lines[0]).toMatch(/^notyet\./);
    }
  });

  const COUNTED = ['dishes', 'tomato', 'bread', 'thistle', 'ow', 'pound', 'splash', 'rubbed', 'sliced', 'lawyer', 'trumpet', 'meanwhile', 'lost', ...AGAIN.map(spot => `look.${spot}`), ...VERBS.map(v => `no.${v}`), 'no.with'];
  const ASKED = Object.keys(SPITE).map(w => `moan.${w}`);
  /** Every question that has been put to somebody. */
  const KNOWN = [...Object.keys(en).filter(k => k.startsWith('ask.')).map(k => k.slice(4)), ...Object.keys(SPITE).map(w => `turned.${w}`), 'told', 'hint'];

  it('says every line it has, and has every line it says', () => {
    const heard = new Set<string>();
    const speakers = new Map<Speaker, Set<Place | 'house'>>();
    let where = createStory();
    const listen = (beats: Beat[]) => {
      const s = structuredClone(where);
      for (const b of beats) {
        if ('change' in b) b.change(s);
        else {
          heard.add(b.line);
          speakers.set(b.who, (speakers.get(b.who) ?? new Set()).add(s.away ? 'house' : s.place));
        }
      }
    };
    listen(begin());
    // Everything done to everything, early and late, and every conversation followed down.
    for (const place of PLACE_NAMES) {
      for (const weather of Object.keys(SPITE) as Weather[]) {
        for (const [flags, items] of [[[], ['button']], [['cowGone'], ['button', 'receipt']], [['cowGone'], ['empty', 'towel', 'list']], [['quest', 'bill'], ['boot', 'rubbed', 'oil']], [['cowGone', 'quest', 'cowSeen', 'tasted'], ['boot', 'towel', 'empty', 'full', 'oil']], [['fed'], [...ITEMS]], [['dominoes', 'cowGone'], ['button', 'towel']], [['bill', 'fed', 'gullGone'], [...ITEMS]], [LATE, [...ITEMS]], [['cowGone', 'quest', 'invited'], ['boot']], [LATE, ITEMS.filter(i => i !== 'ticket')], [['quest', 'fed', 'gullGone', 'agreed'], ['pound', 'towel']], [['cowGone', 'quest'], ITEMS.filter(i => i !== 'list' && i !== 'bread' && i !== 'boot')]] as [Flag[], Item[]][]) {
          const every = (then: (s: Story) => Beat[]) => {
            // The first times, and the later ones, when he has done it all before and asked it all.
            for (let turn = 0; turn < 8; turn++) {
              const s = staged(place, weather, flags, items);
              s.turn = turn;
              for (const what of COUNTED) s.count[what] = turn;
              s.count.moans = [0, 4, 8, 9, 12, 16, 20, 24][turn];
              if (turn > 2) s.asked.push(...ASKED, 'fisher.bite', ...(turn > 5 ? KNOWN : []));
              where = s;
              listen(then(s));
            }
          };
          for (const spot of visible(staged(place, weather, flags, items))) {
            for (const verb of VERBS) {
              every(s => act(s, verb, spot));
              for (const item of items) every(s => act(s, verb, spot, item));
            }
          }
          for (const item of items) {
            for (const verb of VERBS) every(s => handle(s, verb, item));
            for (const two of items) every(s => combine(s, item, two));
          }
        }
      }
    }
    where = staged('pub', 'fog', ['quest'], ['boot']);
    where.answers = [...EXCUSES];
    for (const go of [() => act(where, 'talk', 'dolors'), ...Array.from({ length: 4 }, () => () => choose(where, flat(where)))]) {
      const beats = go();
      listen(beats);
      run(where, beats);
    }
    // And every conversation there is, whatever he has with him and whatever he has heard before.
    const TABLE: Record<Talker, Place> = { captain: 'harbour', fisher: 'harbour', mum: 'harbour', message: 'harbour', hamish: 'square', nuria: 'square', quim: 'pub', dolors: 'pub', tomato: 'pub', regular: 'pub', champion: 'pub', donkey: 'pub', granny: 'pub', gerald: 'shop', form1: 'shop', form2: 'shop', form3: 'shop' };
    for (const talk of TALKERS) {
      for (const items of [['boot'], [...ITEMS], ITEMS.filter(i => i !== 'boot' && i !== 'list')] as Item[][]) {
        for (const asked of [[], ['captain.luck', 'fisher.her', 'told', 'gerald.shoe']]) {
          for (const flags of [[], ['quest', 'bill'], ['bill', 'waltz'], ['fed']] as Flag[][]) {
            for (let turn = 0; turn < 3; turn++) {
              const s = staged(TABLE[talk], 'sun', flags, items);
              Object.assign(s, { talk, asked: [...asked], turn, count: { sliced: turn, rubbed: turn }, excuses: [...EXCUSES], answers: [...EXCUSES] });
              if (talk === 'quim' || talk === 'dolors') s.duel = { excuse: talk === 'dolors' && turn ? 'final' : EXCUSES[turn], right: 0, wrong: 0 };
              for (const { id, line } of choices(s)) {
                heard.add(line);
                where = structuredClone(s);
                listen(choose(where, id));
              }
            }
          }
        }
      }
    }
    // The first time in the shop, a tomato cut up in it, the last of the memories, and a speech half remembered.
    const once = (s: Story, beats: (s: Story) => Beat[]) => {
      where = s;
      listen(beats(s));
    };
    once(staged('harbour', 'sun', ['gerald']), s => act(s, 'use', 'shop'));
    once(Object.assign(staged('shop', 'sun', []), { talk: 'tomato' }), s => choose(s, 'slice'));
    once(Object.assign(staged('shop', 'sun', []), { talk: 'gerald', asked: NIGHTS.filter(n => n !== 'gerald').map(n => `last.${n}`) }), s => choose(s, 'night'));
    once(Object.assign(staged('square', 'wind', ['bill', 'fed', 'gullGone', 'agreed']), { talk: 'hamish', asked: ['captain.speech'] }), s => choose(s, 'throw'));
    once(Object.assign(staged('square', 'wind', ['bill', 'fed', 'gullGone', 'agreed']), { talk: 'hamish', asked: ['named'] }), s => choose(s, 'throw'));
    once(Object.assign(staged('harbour', 'sun', [], ['bread', 'tomato']), { count: { rubbed: 1 } }), s => combine(s, 'bread', 'tomato'));
    once(staged('harbour', 'sun', ['quest', 'sawPub', 'shod'], ['boot']), s => act(s, 'use', 'door'));
    once(staged('harbour', 'sun', ['quest', 'sawSquare', 'gerald']), s => act(s, 'use', 'up'));
    for (let seed = 1; seed <= 160; seed++) {
      const s = staged((['harbour', 'pub', 'square'] as const)[seed % 3], (Object.keys(SPITE) as Weather[])[seed % 4], ([['quest', 'sawPub', 'sawSquare', 'fed', 'bill'], ['cowGone', 'quest'], ['quest', 'bill', 'sawPub'], ['quest', 'sawPub']] as Flag[][])[(seed >> 1) % 4], seed % 5 ? [...ITEMS] : seed % 2 ? ['boot', 'tomato', 'bread'] : ['boot', 'button', 'tomato', 'bread']);
      where = s;
      for (let i = 0; i < 4; i++) wander(s, seededRng(seed * 104729 + i), 60, beats => {
        if (s.talk) choices(s).forEach(c => heard.add(c.line));
        listen(beats);
      });
    }
    const spoken = Object.keys(en).filter(k => !/^(ui|verb|spot|hint|fernando)\./.test(k) && !/^item\.\w+$/.test(k));
    expect(spoken.filter(k => !heard.has(k))).toEqual([]);
    expect([...heard].filter(k => !(k in en))).toEqual([]);
    // And whoever speaks has a head in that place for the words to go over.
    for (const [who, places] of speakers) {
      if (who === 'paco' || who === 'fernando' || who === 'title') continue;
      for (const place of places) if (!(place === 'square' && who in RAISED.heads)) expect(HEADS[place][who], `${who} in the ${place}`).toBeDefined();
    }
  });

  it('has the same lines in three languages, none of them left in English', () => {
    const keys = Object.keys(en).sort();
    for (const lang of ['es', 'cat'] as const) {
      expect(Object.keys(LINES[lang]).sort()).toEqual(keys);
      const same = keys.filter(k => en[k as LineKey] === LINES[lang][k as LineKey] && en[k as LineKey].length > 14 && !/HA!|♪/.test(en[k as LineKey]));
      expect(same).toEqual([]);
      for (const key of keys) expect(LINES[lang][key as LineKey].trim(), `${lang} ${key}`).not.toBe('');
    }
  });

  it('keeps everything inside its place, and Paco on the floor of it', () => {
    const onFloor = (place: Place, [x, y]: readonly [number, number], what: string) => {
      expect(x > 0 && x < WIDTH[place], what).toBe(true);
      expect(y >= FLOOR[place][0] && y <= FLOOR[place][1], what).toBe(true);
    };
    for (const place of PLACE_NAMES) {
      for (const [spot, { box: [x, y, w, h], stand }] of [...Object.entries(PLACES[place]), ...(place === 'square' ? Object.entries(RAISED.spots) : [])]) {
        expect(x >= 0 && y >= 0 && x + w <= WIDTH[place] && y + h <= H, spot).toBe(true);
        onFloor(place, stand, spot);
      }
      for (const [from, at] of Object.entries(ENTRY[place])) onFloor(place, at, `${place} from ${from}`);
      if (ENTRANCE[place]) onFloor(place, ENTRANCE[place]!, place);
    }
    onFloor('square', DRIPPING, 'the fountain');
  });

  it('carries on a saved story, and refuses one it cannot read', () => {
    const s = run(createStory(), begin());
    wander(s, seededRng(11), 200);
    while (s.talk) run(s, choose(s, choices(s).at(-1)!.id));
    expect(restore(JSON.stringify(s))).toEqual({ ...s, excuses: EXCUSES.filter(e => s.excuses.includes(e)), answers: EXCUSES.filter(e => s.answers.includes(e)) });
    // One from before there was a pub to go into.
    const old = restore('{"place":"harbour","weather":"wind","items":["button","boot","oil"],"flags":{"quest":true},"talk":null,"asked":["fisher.bite"],"turn":9}')!;
    old.items.push('empty', 'full');
    old.flags.cowGone = true;
    finish(old);
    expect(old.flags.done).toBe(true);
    for (const bad of [null, '', '{', '{}', '[]', 'null', '{"place":"moon"}', '{"place":"beach","weather":"toString"}']) expect(restore(bad)).toBeNull();
    s.flags.done = true;
    expect(restore(JSON.stringify(s))).toBeNull();
  });

  it('goes on with a duel where it was left, and with nothing else he was saying', () => {
    const back = (s: Story) => restore(JSON.stringify(s))!;
    const inPub = (): Story => Object.assign(createStory(), { place: 'pub', items: ['boot'] });
    const s = inPub();
    s.answers = [...EXCUSES];
    s.talk = 'dolors';
    s.duel = { excuse: EXCUSES[0], right: 0, wrong: 0 };
    let bouts = 0;
    let twin = s;
    // Put down and taken up again after every answer, one of them wrong, and won all the same.
    for (; bouts < 9 && twin.talk === 'dolors'; bouts++) {
      const { excuse } = twin.duel;
      const said = choices(twin).map(c => c.id);
      run(twin, choose(twin, bouts === 1 ? said.find(id => id !== excuse)! : flat(twin)));
      const { talk, duel } = twin;
      twin = back(twin);
      expect({ talk: twin.talk, duel: twin.duel }).toEqual(talk === 'dolors' ? { talk, duel } : { talk: null, duel: createStory().duel });
    }
    expect(bouts).toBe(5);
    expect(twin.flags.bill).toBe(true);
    // Quim may be waiting for one.
    const beer = inPub();
    beer.talk = 'quim';
    beer.duel = { excuse: null, right: 1, wrong: 0 };
    expect(back(beer)).toMatchObject({ talk: 'quim', duel: beer.duel });
    // What cannot have been left like that begins again.
    for (const duel of [null, { excuse: null, right: 0, wrong: 0 }, { excuse: 'final', right: 1, wrong: 0 }, { excuse: 'toString', right: 0, wrong: 0 }, { excuse: EXCUSES[0], right: 4, wrong: 0 }, { excuse: EXCUSES[0], right: 0, wrong: 2 }, { excuse: EXCUSES[0], right: -1, wrong: 0 }, { excuse: EXCUSES[0], right: '1', wrong: 0 }]) {
      const odd = inPub();
      Object.assign(odd, { talk: 'dolors', duel });
      expect(back(odd)).toMatchObject({ talk: null, duel: createStory().duel });
    }
    const chatting = inPub();
    chatting.talk = 'granny';
    expect(back(chatting).talk).toBeNull();
    const elsewhere = inPub();
    Object.assign(elsewhere, { place: 'beach', talk: 'dolors', duel: { excuse: EXCUSES[0], right: 1, wrong: 0 } });
    expect(back(elsewhere).talk).toBeNull();
  });
});
