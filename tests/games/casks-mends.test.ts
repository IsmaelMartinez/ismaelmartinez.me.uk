/** The last mends to the rules, the pace, the hints and the cards, each held by what it was that went wrong. */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import type { Flag, Item, Story, Weather } from '../../src/games/casks/beats';
import { backAshore, pending, sailAway, waves } from '../../src/games/casks/ferry';
import { hint, step } from '../../src/games/casks/hints';
import { en } from '../../src/games/casks/lines/en';
import { PLACES, type Place } from '../../src/games/casks/places';
import { whereabouts } from '../../src/games/casks/question';
import { act, choices, choose, createStory, restore, run, visible } from '../../src/games/casks/story';
import { SINK_WIN } from '../../src/games/casks/uphill';
import { finish, flat, follow, goTo, LATE, pick, play, said, staged } from './casks-play';

const at = (place: Place, weather: Weather, flags: Flag[], items: Item[] = [], more: Partial<Story> = {}): Story => Object.assign(staged(place, weather, flags, items), more);
const less = (...gone: Flag[]): Flag[] => LATE.filter(f => !gone.includes(f));
const FOUR = ['moan.fog', 'moan.sun', 'moan.rain', 'moan.wind', 'order'];

describe('Two Casks: the last mends, to the rules', () => {
  it('knows that there was a path, and does not find it in the fog', () => {
    expect(visible(at('beach', 'fog', []))).not.toContain('path');
    const s = at('beach', 'fog', ['cowGone', 'sawHarbour'], ['full', 'empty']);
    expect(play(s, 'use', 'path')).toEqual(['path.fog']);
    expect(play(s, 'look', 'path')).toEqual(['path.fog']);
    expect(s.place).toBe('beach');
    // And whoever asks is told to do something about the fog, and not to walk into it.
    expect(step(s).move).toEqual({ verb: 'moan', spot: 'sky' });
  });

  it('gets him off the beach by the hints alone when what he is after wants fog', () => {
    const s = at('beach', 'fog', ['cowGone', 'sawHarbour', 'quest', 'tasted'], ['full', 'empty', 'tin'], { asked: [...FOUR] });
    for (let i = 0; i < 8 && s.place === 'beach'; i++) follow(s, step(s).move);
    expect(s.place).toBe('harbour');
  });

  it('shouts for the sake of it only when that is what he picks', () => {
    for (const weather of ['sun', 'rain', 'wind', 'fog'] as const) {
      const s = at('harbour', weather, ['quest'], [], { talk: 'weather', asked: [...FOUR] });
      expect(choices(s).slice(-2).map(c => c.id)).toEqual(['shout', 'bye']);
      expect(pick(structuredClone(s), 'shout')[1]).toMatch(new RegExp(`^moan\\.${weather}\\d$`));
      pick(s, 'bye');
      expect(s.weather).toBe(weather);
    }
  });

  it('washes one plate less, and an old save at the last of the old four still finishes', () => {
    expect(SINK_WIN).toBe(3);
    const s = at('house', 'sun', less('washed', 'against', 'packed', 'aired', 'vegFed', 'tide', 'blanket', 'done'), ['cloth', 'full', 'empty']);
    s.asked.push('avia.table');
    play(s, 'talk', 'avia');
    for (let i = 0; i < SINK_WIN; i++) pick(s, flat(s));
    expect(s.talk).toBeNull();
    const old = restore(JSON.stringify(at('house', 'sun', less('washed', 'against', 'packed', 'aired', 'vegFed', 'tide'), ['cloth'], { talk: 'washing', duel: { excuse: 'final', right: 3, wrong: 0 }, asked: ['avia.table'] })))!;
    expect(old.duel).toMatchObject({ excuse: 'final', right: SINK_WIN - 1 });
    pick(old, 'pay');
    expect(old.talk).toBeNull();
  });

  it('takes the pound out of the fountain, whichever verb it is that he goes at it with', () => {
    const s = at('square', 'sun', less('pound', 'paid', 'down', 'washed', 'against'), []);
    play(s, 'use', 'fountain');
    play(s, 'use', 'fountain');
    expect(s.items).toContain('pound');
    expect(play(at('square', 'sun', ['quest'], []), 'use', 'fountain')).toEqual(['use.fountain']);
  });

  it('has a snail that can be pressed, in the three places where he is met', () => {
    const met = (['harbour', 'square', 'hill'] as const).map(place => {
      const s = at(place, 'sun', LATE);
      expect(visible(s)).toContain('snail');
      expect(PLACES[place].snail!.box[2]).toBeGreaterThanOrEqual(44);
      expect(visible(at(place, 'fog', LATE))).not.toContain('snail');
      expect(said(act(at(place, 'sun', LATE, ['boot']), 'look', 'snail', 'boot')), 'with something in his hand').toEqual(['snail.firstAlone']);
      play(s, 'look', 'snail');
      return s.asked.filter(id => id.startsWith('snail.')).join();
    });
    expect(met).toEqual(['snail.up', 'snail.down', 'snail.lane']);
  });
});

describe('Two Casks: the last mends, to who says what and when', () => {
  it('hears from the captain about the plumber before he sails, once, and not again as the first reason not to', () => {
    const s = at('harbour', 'sun', less('courted', 'invited', 'weekend', 'halo', 'gerald'), ['full', 'table', 'boot', 'tenner']);
    expect(play(s, 'talk', 'captain')).toContain('pend.tea');
    expect(pending(s).length).toBeGreaterThan(1);
    expect(said(choose(s, 'not'))).not.toContain('pend.tea');
    pick(s, 'not');
    expect(play(s, 'talk', 'captain')).not.toContain('pend.tea');
  });

  it('never says that there is nothing left to somebody who has something left', () => {
    const todo = (s: Story) => said(choose(Object.assign(s, { talk: 'captain' }), 'todo'));
    expect(todo(at('harbour', 'sun', less('halo', 'served'), ['table'], { asked: ['sink.won'] }))).not.toContain('todo.none');
    expect(todo(at('harbour', 'sun', LATE, ['table'], { count: { ended: 1 } }))).toContain('todo.week');
  });

  it('is waved at by those who are there anyway, and only chooses among those he did something for', () => {
    const s = at('harbour', 'sun', LATE, ['full', 'table', 'tenner'], { count: { lawyer: 1 } });
    const heard = said(sailAway(s));
    expect(heard).toEqual(expect.arrayContaining(['bye.lawyer', 'bye.quim', 'bye.dolors2']));
    for (const who of ['quim', 'dolors', 'lawyer']) expect(waves(s)).not.toContain(who);
    // With nobody to choose there is no list with one thing on it.
    const alone = at('harbour', 'sun', ['quest', 'bill', 'hat', 'down', 'crossed', 'washed'], ['full', 'table', 'tenner']);
    run(alone, sailAway(alone));
    expect(alone.talk).toBeNull();
    expect(alone.flags.done).toBe(true);
  });

  it('goes back to the quay with what the boat has had out of him, and with one more voyage behind him', () => {
    const quay = at('harbour', 'sun', LATE, [], { talk: 'leaving', count: { ended: 1 }, asked: ['snail.home'] });
    const back = backAshore(quay, at('deck', 'sun', LATE, [], { asked: ['snail.home', 'teeth.home', 'other'] }));
    expect(back).toMatchObject({ place: 'harbour', talk: null, count: { ended: 2 }, asked: ['snail.home', 'teeth.home'] });
    expect(quay.count.ended).toBe(1);
  });

  it('is called to his dinner from the road until he sits down to it, and never twice the same way', () => {
    const s = at('square', 'sun', less('sawHouse', 'sent', 'given', 'washed', 'against'), ['boot', 'full', 'empty']);
    const calls: string[] = [];
    for (let i = 0; i < 6; i++) {
      calls.push(...play(s, 'use', 'hill').filter(l => l.startsWith('news.supper')));
      goTo(s, 'square');
    }
    expect(calls).toEqual(['news.supper', 'news.supper2', 'news.supper3']);
    expect(play(at('square', 'sun', LATE, ['boot', 'full', 'table']), 'use', 'hill').filter(l => l.startsWith('news.supper'))).toEqual([]);
  });

  it('is not told goodbye a fifth time by somebody he only came to ask something', () => {
    const byes = Array.from({ length: 9 }, (_, n) => said(choose(at('harbour', 'sun', LATE, [], { talk: 'captain', count: { 'byes.captain': n } }), 'bye')).filter(l => l.startsWith('tell.')).length);
    expect(byes).toEqual([1, 1, 1, 1, 1, 0, 0, 0, 1]);
  });
});

describe('Two Casks: the last mends, to the cards', () => {
  const page = readFileSync(new URL('../../src/pages/[lang]/fun/casks.astro', import.meta.url), 'utf8');

  it('tells whoever comes back where he had got to, all the way from the beach', () => {
    const lines = new Set([
      whereabouts(createStory()), whereabouts(at('harbour', 'sun', ['quest'])), whereabouts(at('harbour', 'sun', ['quest'], [], { asked: ['nuria.night'] })), whereabouts(at('pub', 'sun', ['quest', 'bill'])),
      whereabouts(at('square', 'sun', ['quest', 'bill', 'hat'])), whereabouts(at('hill', 'sun', ['hat', 'down'])), whereabouts(at('still', 'sun', ['hat', 'down', 'crossed'])),
      whereabouts(at('house', 'sun', ['hat', 'down', 'crossed'])), whereabouts(at('house', 'sun', ['hat', 'down', 'crossed'], [], { asked: ['avia.table'] })),
      whereabouts(at('night', 'fog', ['hat', 'washed'])), whereabouts(at('harbour', 'sun', ['hat', 'washed'])), whereabouts(at('butcher', 'fog', ['washed', 'packed'])),
      whereabouts(at('square', 'sun', LATE)), whereabouts(at('square', 'sun', LATE, [], { count: { ended: 1 } }))
    ]);
    expect([...lines].sort()).toEqual(Object.keys(en).filter(k => k.startsWith('ui.where.')).sort());
  });

  it('asks whether he is sure over the buttons, and says what is left before it shows the pictures', () => {
    for (const id of ['start-sure', 'end-sure', 'start-lead']) expect(page).toContain(`id="${id}"`);
    expect(page.indexOf('id="end-rest"')).toBeLessThan(page.indexOf('id="album"'));
    expect(page.indexOf('id="end-text"')).toBeLessThan(page.indexOf('id="end-rest"'));
  });

  it('still plays to the end', () => {
    const s = at('harbour', 'sun', ['cowGone', 'quest', 'sawHarbour'], ['full', 'empty', 'boot', 'list', 'button', 'receipt', 'oil']);
    finish(s);
    expect(s.flags.done).toBe(true);
    expect(said(hint(at('harbour', 'sun', LATE, ['full', 'table']))).length).toBeGreaterThan(0);
  });
});
