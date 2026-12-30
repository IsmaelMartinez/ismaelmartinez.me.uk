import { describe, it, expect } from 'vitest';
import { seededRng } from '../../src/games/engine/math';
import { HINTS, hint, step } from '../../src/games/casks/hints';
import { LINES } from '../../src/games/casks/lines';
import { en, type LineKey } from '../../src/games/casks/lines/en';
import { DRIPPING, ENTRANCE, ENTRY, FLOOR, H, PLACES, PLACE_NAMES, RAISED, WIDTH, type Place, type Spot } from '../../src/games/casks/places';
import {
  EXCUSES, ITEMS, SPITE, VERBS, act, begin, choices, choose, combine, createStory, handle, restore, run, visible,
  type Beat, type Excuse, type Flag, type Item, type Story, type Weather
} from '../../src/games/casks/story';
import { LATE, finish, flat, follow, goTo, join, learn, moanUntil, obey, pick, play, said, staged, uphill, wander } from './casks-play';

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
    expect(last).toEqual(expect.arrayContaining(['hat.pancetta', 'hat.given', 'mean.pancetta', 'down.pipe', 'down.go']));
    expect(s.items).toContain('pancetta');
    expect(s.place).toBe('square');
    // And that is only the half of it.
    uphill(s);
    expect(s.flags.done).toBe(true);
    expect(s.place).toBe('deck');
  });

  it('asks for something rude, a warm cask, four plates and the dishes before it lets him go', () => {
    const s = createStory();
    Object.assign(s, { place: 'square', weather: 'wind', items: ['receipt', 'boot', 'empty', 'full', 'pancetta'] });
    for (const f of ['cowGone', 'quest', 'sawHarbour', 'sawPub', 'sawSquare', 'bill', 'dominoes', 'fed', 'gullGone', 'agreed', 'hat', 'pancetta', 'down'] as Flag[]) s.flags[f] = true;
    expect(play(s, 'use', 'hill')).toContain('troll.rhyme');
    expect(play(s, 'use', 'still')).toEqual(['hill.bridge']);
    // With nothing rude to say, he goes in the burn.
    play(s, 'talk', 'troll');
    expect([pick(s, 'sorry'), pick(s, 'sorry'), pick(s, 'sorry')].flat()).toContain('burn.1');
    goTo(s, 'square');
    for (const who of ['hamish', 'nuria'] as const) {
      play(s, 'talk', who);
      pick(s, 'insult');
      pick(s, 'bye');
    }
    goTo(s, 'pub');
    for (const who of ['dolors', 'granny'] as const) {
      play(s, 'talk', who);
      pick(s, 'insult');
      pick(s, 'bye');
    }
    goTo(s, 'hill');
    play(s, 'talk', 'troll');
    for (let i = 0; i < 12 && s.talk && s.duel.excuse !== 'final'; i++) pick(s, s.verses.includes(s.duel.excuse!) ? s.duel.excuse! : 'sorry');
    // The last one is about his mother, and is hers to answer.
    expect(s.duel.excuse).toBe('final');
    expect(pick(s, 'coat')).toContain('tv.no');
    expect(pick(s, 'wait')).toContain('mumcall.scarf');
    play(s, 'use', 'still');
    // A cask left behind comes along by itself, and nobody wakes until both are where they belong in the sun.
    play(s, 'use', 'hook', 'full');
    play(s, 'use', 'yard');
    expect(s.items).toContain('full');
    play(s, 'use', 'still');
    moanUntil(s, 'sun');
    play(s, 'use', 'hook', 'full');
    expect(s.flags.angels).toBeUndefined();
    expect(play(s, 'use', 'patch', 'empty')).toContain('wake.tuesday');
    expect(s.items).toEqual(expect.arrayContaining(['empty', 'full']));
    pick(s, 'first');
    expect(pick(s, 'drink')).toContain('drink.good');
    pick(s, 'bye');
    goTo(s, 'house');
    // One plate, one question; and one of him is not enough for four plates.
    expect(play(s, 'talk', 'avia')[0]).toMatch(/^avia\.eat/);
    follow(s, { self: 'plate' });
    play(s, 'talk', 'avia');
    expect(pick(s, 'first')).toContain('tell.avia.first');
    play(s, 'talk', 'avia');
    follow(s, { self: 'plate' });
    expect(s.items).toContain('plate');
    expect(play(s, 'give', 'dog', 'plate')).toContain('dog.says');
    pick(s, 'yes');
    pick(s, 'yes');
    expect(pick(s, 'yes')).toContain('given.gone');
    expect(s.items).not.toContain('pancetta');
    play(s, 'talk', 'avia');
    expect(pick(s, 'second')).toContain('vsecond.there');
    finish(s);
    expect(s.items).toContain('full');
    expect(s.flags.done).toBe(true);
  });

  it('lets him leave a troll warm and an angel lit, for nothing but the asking', () => {
    const s = staged('hill', 'sun', ['cowGone', 'quest', 'sawHarbour', 'sawPub', 'sawSquare', 'bill', 'dominoes', 'hat', 'down', 'sawHill', 'troll', 'crossed', 'sawStill', 'angels', 'sent'], ['receipt', 'boot', 'empty', 'full', 'pancetta', 'towel']);
    expect(play(s, 'give', 'troll', 'towel')).toContain('scarf.keep');
    play(s, 'use', 'still');
    const ask = (spot: Spot, id: string) => {
      play(s, 'talk', spot);
      const lines = pick(s, id);
      if (s.talk) pick(s, 'bye');
      return lines;
    };
    ask('angels', 'halo');
    goTo(s, 'pub');
    expect(ask('granny', 'halo')).toContain('ghalo.six');
    goTo(s, 'still');
    expect(ask('angels', 'admit')).toContain('aadmit.six');
    goTo(s, 'pub');
    ask('granny', 'admit');
    expect(s.items).toContain('halo');
    goTo(s, 'still');
    expect(play(s, 'give', 'angels', 'halo')).toContain('halo.bless');
    expect(s.items).not.toContain('halo');
    uphill(s);
    expect(s.asked).toEqual(expect.arrayContaining(['angels.halo', 'granny.admit']));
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
      follow(s, move);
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
    for (let i = 0; i < 120 && !s.flags.done; i++) {
      const { move } = step(s);
      last.push(...follow(s, move));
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
