import { describe, expect, it } from 'vitest';
import { VERSES, type Flag, type Item, type Story } from '../../src/games/casks/beats';
import { stirred, waiting } from '../../src/games/casks/asides';
import { hears } from '../../src/games/casks/bridge';
import { todo, WITNESSES } from '../../src/games/casks/echoes';
import { pending, riddles, sailAway } from '../../src/games/casks/ferry';
import { step } from '../../src/games/casks/hints';
import { MANY, itemName, laidOut } from '../../src/games/casks/question';
import { choices, choose, handle, restore, run, visible } from '../../src/games/casks/story';
import { LATE, onward, pick, play, said, staged } from './casks-play';

/** A place, with as much behind him as it takes. */
const at = (place: Story['place'], flags: Flag[], items: Item[] = [], more: Partial<Story> = {}): Story => Object.assign(staged(place, 'sun', flags, items), more);
const ids = (s: Story) => choices(s).map(c => c.id);
const DINNER: Flag[] = ['cowGone', 'quest', 'bill', 'hat', 'down', 'crossed', 'sent', 'sawHouse'];
const without = (...less: Flag[]): Flag[] => LATE.filter(f => !less.includes(f));

describe('Two Casks: what was broken', () => {
  it('knows whose peg the hat is on', () => {
    const s = at('harbour', ['hat', 'pegged', 'bill'], ['list']);
    const read = said(run2(s, 'look'));
    expect(read).toContain('kept.hatPeg');
    expect(read).not.toContain('kept.hat');
  });
  it('has nobody still talk of the dinner once the island has eaten together', () => {
    // She has nothing to say of the table, and would go on to the dishes.
    const s = at('harbour', LATE, ['full', 'table']);
    expect(stirred(s, 'captain')).toEqual([]);
    expect(said(stirred(at('harbour', without('against'), ['full', 'table']), 'captain'))).toHaveLength(1);
  });
  it('lets the captain have her say about each thing once, and drops what is in hand', () => {
    expect(pending(at('harbour', without('courted'), ['table']))).toContain('pend.teaRain');
    expect(pending(at('harbour', without('courted', 'invited'), ['table']))).toContain('pend.tea');
    const s = at('harbour', without('paid', 'shod', 'scarf'), ['table'], { asked: WITNESSES.map(w => `${w}.war`) });
    const told: string[] = [];
    for (let i = 0; i < 6; i++) { const beats = todo(s); told.push(...said(beats).slice(1)); run(s, beats); }
    expect(new Set(told).size).toBe(told.length);
    expect(told).toContain('pend.wars');
  });
  it('takes a loaf and a tomato from whoever has rubbed one already, and says where they are to be had', () => {
    const back = (items: Item[]) => at('butcher', LATE, ['full', 'table', ...items], { count: { ended: 1 } });
    const s = back(['rubbed', 'bread']);
    expect(play(s, 'give', 'carme', 'bread')).toContain('week.first');
    expect(s.items).not.toContain('rubbed');
    expect(s.items).not.toContain('bread');
    expect(play(back(['bread']), 'give', 'carme', 'bread')).toEqual(expect.arrayContaining(['week.half', 'week.tomato', 'third.hands', 'week.first']));
    expect(step(back([])).hint).toBe('week');
    expect(riddles(back([]))[0]).toBe('ui.open.week');
  });
  it('says no more goodbyes to whoever has been waved off', () => {
    const wave = (ended: number) => waiting(at('square', LATE, ['full', 'table'], { count: { ended } }), 'square');
    expect(wave(0)).toBe(true);
    expect(wave(1)).toBe(false);
  });
});

describe('Two Casks: dinner', () => {
  it('lets him ask as soon as he has cleared a plate, and brings the next', () => {
    const s = at('house', DINNER, ['full', 'empty', 'pancetta', 'cloth']);
    play(s, 'talk', 'avia');
    if (!s.items.includes('plate')) throw new Error('no plate');
    const eaten = run2(s, 'use', 'plate');
    expect(said(eaten).at(-1)).toMatch(/^avia\.ask2?$/);
    expect(s.talk).toBe('avia');
    pick(s, ids(s)[0]);
    expect(s.talk).toBeNull();
    expect(s.items).toContain('plate');
  });
  it('has it whispered to him, once, that a plate can be eaten', () => {
    const s = at('house', DINNER, ['full', 'empty', 'pancetta', 'plate']);
    expect(play(s, 'give', 'clock', 'plate')).not.toContain('ferran.tried');
    expect(play(s, 'give', 'telescope', 'plate')).toContain('ferran.tried');
    expect(play(s, 'give', 'clock', 'plate')).not.toContain('ferran.tried');
  });
  it('leaves her one war for the man who needs her to be in it', () => {
    const s = at('house', DINNER, ['plate', 'pancetta'], { asked: ['war.you'], count: { ate: 1, ferran: 1 } });
    expect(play(s, 'moan', 'soup')).toEqual(expect.arrayContaining(['war.one', 'war.away']));
    expect(play(s, 'give', 'ferran', 'plate')).toContain('ferran.two');
    s.talk = null;
    expect(play(s, 'moan', 'soup').filter(l => l.startsWith('war.'))).toEqual(['war.after1']);
  });
  it('does not offer what has flattened one of hers again, not even to whoever closes the page', () => {
    const s = at('house', DINNER, ['pancetta'], { talk: 'washing', duel: { excuse: 'wallet', right: 0, wrong: 0 }, answers: ['wallet', 'wee', 'last', 'granny', 'note', 'ferry'], asked: ['avia.table'] });
    const before = ids(s).length;
    const used = s.duel.excuse!;
    pick(s, used);
    expect(ids(s)).not.toContain(used);
    expect(ids(s)).toHaveLength(before - 1);
    expect(ids(restore(JSON.stringify(s))!)).toEqual(ids(s));
  });
});

describe('Two Casks: long conversations', () => {
  it('folds the oldest of a long list away, and leaves goodbye where it was', () => {
    const all = Array.from({ length: 10 }, (_, i) => ({ id: `q${i}`, line: 'ask.captain.night' as const })).concat({ id: 'bye', line: 'ask.captain.night' });
    const s = at('harbour', []);
    const { list, away } = laidOut('captain', all, false, s);
    expect(list.length + 1).toBe(MANY);
    expect(list.at(-1)!.id).toBe('bye');
    expect(list[0].id).toBe('q5');
    expect(away).toBe(5);
    expect(laidOut('captain', all, true, s)).toEqual({ list: all, away: 0 });
    // Whatever he is asked in the middle of a bout, all he knows is in front of him.
    for (const who of ['troll', 'dolors', 'washing', 'quim'] as const) expect(laidOut(who, all, false, s).away).toBe(0);
  });
  it('waves at as many as he likes, and sits down when he likes', () => {
    const s = at('harbour', without('hiding'), ['full', 'table', 'tenner']);
    const off = sailAway(s);
    run(s, off);
    expect(said(off).filter(l => l.startsWith('bye.')).length).toBeLessThan(6);
    expect(s.talk).toBe('wave');
    const there = ids(s).length;
    expect(pick(s, 'dolors')).toContain('bye.dolors2');
    expect(ids(s)).toHaveLength(there - 1);
    expect(s.flags.done).toBeUndefined();
    expect(onward(s)).toEqual(expect.arrayContaining(['bye.hamish', 'sail.sit', 'sail.pause']));
    expect(s.flags.done).toBe(true);
  });
  it('gives the bill a length at a time, from wherever the page was closed', () => {
    const s = at('pub', ['cowGone', 'quest'], ['boot'], { talk: 'bill', count: { pulled: 0 } });
    pick(s, 'back');
    expect(pick(s, 'more')).toContain('bill.vote');
    const twin = restore(JSON.stringify(s))!;
    expect(ids(twin)).toContain('pull');
    expect(pick(twin, 'pull')).toContain('bill.steeple');
    expect(twin.flags.bill).toBe(true);
    expect(twin.talk).toBeNull();
  });
  it('has three things to do about a speech, and one for whoever has heard none of it', () => {
    const up = (asked: string[]) => at('square', ['cowGone', 'quest', 'bill', 'fed', 'agreed', 'hat', 'pancetta'], ['boot'], { talk: 'steeple', asked });
    expect(ids(up([]))).toEqual(['bow', 'none']);
    const s = up(['hamish.speech']);
    pick(s, 'bow');
    expect(ids(s)).toEqual(['speak', 'none']);
    expect(pick(s, 'speak')).toEqual(expect.arrayContaining(['speech.tree', 'hat.down']));
    expect(s.items).toContain('pancetta');
  });
});

describe('Two Casks: what was not clear', () => {
  it('finds the pound at the second try for whoever has seen the bill', () => {
    const tries = (flags: Flag[]) => { const s = at('square', flags, ['boot']); return Array.from({ length: 3 }, () => play(s, 'take', 'fountain')).findIndex(l => l.includes('take.pound3')); };
    expect(tries(['bill'])).toBe(1);
    expect(tries([])).toBe(2);
  });
  it('gives the waiter one that is rubbed already', () => {
    const s = at('wreck', without('weekend'), ['rubbed']);
    s.asked = [];
    expect(play(s, 'give', 'waiter', 'rubbed')).toEqual(expect.arrayContaining(['tip.rubbed', 'tip.case']));
    expect(s.items).toContain('case');
    expect(s.items).not.toContain('rubbed');
  });
  it('says which boot it is', () => {
    expect(itemName({ flags: {} }, 'boot')).toBe('item.boot');
    expect(itemName({ flags: { sawPub: true } }, 'boot')).toBe('item.bootOn');
    expect(itemName({ flags: { sawPub: true, shod: true } }, 'boot')).toBe('item.bootOff');
  });
  it('has the troll hear he is tired on the last word, without losing his place', () => {
    const s = at('hill', ['cowGone', 'quest', 'hat', 'down', 'troll'], [], { verses: [...VERSES, 'tired'], talk: 'troll', duel: { excuse: 'final', right: 3, wrong: 0, song: [] } });
    expect(hears(s)).toBe(false);
    expect(ids(s)).toContain('tired');
    expect(said(choose(s, 'tired'))).toEqual(expect.arrayContaining(['tv.noTired', 'goat.back']));
    expect(visible(s)).toContain('troll');
  });
});

/** What he does to a thing in his trousers. */
function run2(s: Story, verb: 'look' | 'use', item: Item = 'list') {
  const beats = handle(s, verb, item);
  run(s, beats);
  return beats;
}
