import { describe, it, expect } from 'vitest';
import { seededRng } from '../../src/games/engine/math';
import { dodge, faceAt, type Box } from '../../src/games/casks/clear';
import { HINTS, hint, step } from '../../src/games/casks/hints';
import { LINES } from '../../src/games/casks/lines';
import { en, type LineKey } from '../../src/games/casks/lines/en';
import { DRIPPING, ENTRANCE, ENTRY, FLOOR, H, PLACES, PLACE_NAMES, RAISED, WIDTH, type Place, type Spot } from '../../src/games/casks/places';
import {
  EXCUSES, ITEMS, SPITE, VERBS, act, begin, choices, choose, combine, createStory, handle, plain, restore, run, visible,
  type Beat, type Excuse, type Flag, type Item, type Story, type Weather
} from '../../src/games/casks/story';
import { LATE, finish, flat, follow, goTo, join, learn, moanUntil, obey, onward, pick, play, said, staged, uphill, wander } from './casks-play';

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
    play(s, 'use', 'door');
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
    // It comes a length at a time, and there is always more of it.
    expect(pick(s, flat(s)).at(-1)).toBe('bill.compare');
    expect(onward(s)).toContain('bill.steeple');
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
    // He took two, and the other one saw.
    expect(s.items).toContain('tomato');
    expect(s.count.spare).toBe(0);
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
    // They want a speech, and he may give them one or not.
    const last = [...play(s, 'use', 'hamish', 'list'), ...onward(s)];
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
    expect(play(s, 'use', 'still')).toEqual(['far.still']);
    expect(play(s, 'use', 'still')[0]).toMatch(/^hill\.bridge\d?$/);
    // With nothing rude to say, he goes in the burn.
    play(s, 'talk', 'troll');
    expect([pick(s, 'sorry'), pick(s, 'sorry'), pick(s, 'sorry')].flat()).toContain('burn.1');
    goTo(s, 'square');
    play(s, 'talk', 'hamish');
    // Asked for one, he is not left to be the only one who has given him any.
    expect(pick(s, 'insult')).toContain('outdo.nuria');
    pick(s, 'bye');
    play(s, 'talk', 'nuria');
    expect(choices(s).map(c => c.id)).not.toContain('insult');
    pick(s, 'bye');
    expect(play(s, 'talk', 'band')).toContain('lesson.band2');
    // The one at the foot of the tower had not waited to be asked.
    expect(s.verses).toContain('head');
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
    // The hat he went up a church for is on his head until somebody tells him about it, and then on a peg for good.
    expect([s.flags.hat, s.flags.pegged]).toEqual([true, undefined]);
    if (s.place === 'still') play(s, 'use', 'yard');
    expect(play(s, 'use', 'gate')).toEqual(expect.arrayContaining(['house.hat', 'house.peg']));
    expect(s.flags.pegged).toBe(true);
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
    // The two of them settle it out of the window, so that he need only walk it once.
    expect(ask('granny', 'halo')).toEqual(expect.arrayContaining(['ghalo.six', 'ghalo.shout', 'ghalo.sixer', 'ghalo.said']));
    expect(s.items).toContain('halo');
    goTo(s, 'still');
    expect(play(s, 'give', 'angels', 'halo')).toContain('halo.bless');
    expect(s.items).not.toContain('halo');
    uphill(s);
    expect(s.asked).toEqual(expect.arrayContaining(['angels.halo', 'granny.halo']));
    expect(s.flags.done).toBe(true);
  });

  it('has everybody say what they make of it, once each, and wave him off', () => {
    const s = staged('square', 'sun', ['cowGone', 'quest', 'sawHarbour', 'sawPub', 'sawSquare', 'bill', 'dominoes', 'fed', 'gullGone', 'hat', 'pancetta', 'down', 'sawHill', 'troll', 'crossed'], ['receipt', 'boot', 'empty', 'full']);
    const greet = (spot: Spot) => {
      const lines = play(s, 'talk', spot);
      if (s.talk) pick(s, 'bye');
      return lines;
    };
    expect(greet('nuria')).toContain('stir.bridge.nuria');
    expect(greet('nuria')).not.toContain('stir.bridge.nuria');
    // What is newest comes first, and the captain never holds anybody up who is ready to sail.
    Object.assign(s.flags, { sent: true, given: true, washed: true });
    expect(greet('hamish')).toContain('stir.dishes.hamish');
    expect(greet('hamish')).toContain('stir.dinner.hamish');
    s.items.push('table');
    expect(greet('hamish')).toContain('stir.table.hamish');
    expect(greet('hamish').filter(line => line.startsWith('stir.'))).toEqual([]);
    goTo(s, 'harbour');
    expect(play(s, 'talk', 'captain').filter(line => line.startsWith('stir.'))).toEqual([]);
  });

  it('gives him something else to be getting on with, every time he asks', () => {
    const s = staged('harbour', 'sun', ['cowGone', 'quest', 'sawHarbour', 'sawPub', 'sawSquare', 'bill', 'dominoes', 'fed', 'gullGone', 'hat', 'pancetta', 'down', 'sawHill', 'troll', 'crossed', 'sawStill', 'angels', 'sent', 'sawHouse', 'given', 'washed', 'sawButcher', 'packed', 'aired', 'vegFed', 'against'], ['receipt', 'boot', 'table', 'full', 'tenner']);
    s.asked = ['hint', 'hint.sail'];
    const besides = Array.from({ length: 6 }, () => {
      const beats = hint(s);
      run(s, beats);
      return said(beats).at(-1);
    });
    expect(new Set(besides).size).toBe(6);
  });

  it('leaves nothing on the beach that has become something else', () => {
    const s = staged('beach', 'sun', ['cowGone', 'scarf'], ['full', 'table', 'boot']);
    expect(visible(s)).not.toContain('empty');
    expect(visible(s)).not.toContain('towel');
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
    // Whoever leaves the angels in the middle of it is sent back to them.
    const left = staged('still', 'sun', LATE.slice(0, LATE.indexOf('sent')).concat('angels', 'crossed', 'hung', 'stood'), ['empty']);
    for (let i = 0; i < 2; i++) {
      const beats = hint(left);
      listen(beats);
      run(left, beats);
    }
    // And whoever has been waved off is told what the queue is waiting for.
    const tuesday = Object.assign(staged('harbour', 'sun', LATE, ['full', 'table', 'boot']), { count: { ended: 1 } });
    for (let i = 0; i < 2; i++) {
      const beats = hint(tuesday);
      listen(beats);
      run(tuesday, beats);
    }
    for (let i = 0; i < 40 && !tuesday.asked.includes('week.fed'); i++) follow(tuesday, step(tuesday).move);
    expect(tuesday.asked).toContain('week.fed');
    // So is whoever gets up from her table in the middle of dinner.
    const fled = staged('square', 'sun', LATE.slice(0, LATE.indexOf('washed')), ['full', 'table']);
    for (let i = 0; i < 2; i++) {
      const beats = hint(fled);
      listen(beats);
      run(fled, beats);
    }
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
    // It is on his foot, and nowhere else.
    expect(s.items).not.toContain('shoe');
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
    // Whoever has all six has nothing to hum about.
    expect(choices(s).map(c => c.id)).not.toContain('um');
    for (let i = 0; i < 4; i++) pick(s, flat(s));
    onward(s);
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

  it('goes on with a duel where it was left', () => {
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
      expect({ talk: twin.talk, duel: twin.duel }).toEqual(talk === 'dolors' ? { talk, duel } : { talk: bouts === 4 ? 'bill' : null, duel: createStory().duel });
    }
    expect(bouts).toBe(5);
    onward(twin);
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
    const elsewhere = inPub();
    Object.assign(elsewhere, { place: 'beach', talk: 'dolors', duel: { excuse: EXCUSES[0], right: 1, wrong: 0 } });
    expect(back(elsewhere).talk).toBeNull();
  });

  it('takes up any other conversation where it was left, with whoever is there to have it', () => {
    const back = (s: Story) => restore(JSON.stringify(s))!;
    const with_ = (place: Place, talk: Story['talk'], more: Partial<Story> = {}): Story => Object.assign(createStory(), { place, talk, weather: 'sun', ...more });
    for (const s of [with_('pub', 'granny'), with_('harbour', 'mum'), with_('still', 'angels'), with_('house', 'sure2'), with_('shop', 'form3'), with_('hill', 'ramon'), with_('beach', 'tomato', { items: ['tomato', 'bread'] })]) {
      expect(back(s).talk, s.talk!).toBe(s.talk);
      expect(choices(back(s))).toEqual(choices(s));
    }
    for (const s of [with_('beach', 'granny'), with_('still', 'sure2'), with_('beach', 'tomato'), with_('pub', 'toString' as Story['talk'])]) expect(back(s).talk, s.talk!).toBeNull();
    // Put down after every word of a wandering, nothing is ever lost of it.
    const s = run(createStory(), begin());
    for (let i = 0; i < 200; i++) {
      wander(s, seededRng(500 + i), 3);
      if (!s.flags.done) expect(back(s).talk).toBe(s.talk);
    }
  });

  it('walks out by whatever way is open on a plain tap, and only looks at the ones that are not', () => {
    const at = (place: Place, ...flags: Flag[]): Story => Object.assign(createStory(), { place, weather: 'sun', flags: Object.fromEntries(flags.map(f => [f, true])) });
    for (const [place, ways] of Object.entries({ beach: ['path'], harbour: ['back', 'door', 'up', 'phone'], pub: ['out'], square: ['down'], shop: ['shopdoor'], hill: ['lane', 'still', 'gate'], still: ['yard'], house: ['front'] }) as [Place, Spot[]][]) {
      for (const spot of ways) expect(plain(spot, at(place)), spot).toBe('use');
    }
    expect(plain('hill', at('square'))).toBe('look');
    expect(plain('hill', at('square', 'hat'))).toBe('use');
    expect(plain('hill', at('beach', 'hat'))).toBe('look');
    expect(plain('shop', at('harbour'))).toBe('look');
    expect(plain('shop', at('harbour', 'gerald'))).toBe('use');
    expect(plain('captain', at('harbour'))).toBe('talk');
    const s = at('square', 'hat');
    run(s, act(s, plain('hill', s), 'hill'));
    expect(s.place).toBe('hill');
  });

  it('keeps the words off faces, and gives up the least of them if there is no room', () => {
    const face = faceAt('captain', 300, 200);
    const words: Box = [250, 150, 160, 70];
    const clear = dodge(words, [face], [0, 0, 640, 360]);
    expect(clear[0] >= face[0] + face[2] || clear[0] + 160 <= face[0] || clear[1] >= face[1] + face[3] || clear[1] + 70 <= face[1]).toBe(true);
    expect(dodge(words, [], [0, 0, 640, 360])).toEqual(words);
    // Everywhere is covered by the second, so only the first is got out of the way of.
    expect(dodge(words, [face, [0, 0, 640, 360]], [0, 0, 640, 360])).toEqual(clear);
  });
});
