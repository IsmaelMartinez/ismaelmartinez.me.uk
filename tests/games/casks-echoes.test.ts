import { describe, expect, it } from 'vitest';
import { WITNESSES } from '../../src/games/casks/echoes';
import { spotIn, type Place } from '../../src/games/casks/places';
import { act, choices, handle, restore, run, visible, type Item, type Story, type Talker } from '../../src/games/casks/story';
import { SPEECH } from '../../src/games/casks/talk';
import { goTo as walk } from '../../src/games/casks/ways';
import { EARLY, LATE, pick, play, said, staged } from './casks-play';

const WHERE: Record<(typeof WITNESSES)[number], Place> = { captain: 'harbour', fisher: 'harbour', hamish: 'square', nuria: 'square', regular: 'pub', champion: 'pub', granny: 'pub', gerald: 'shop' };
const ids = (s: Story) => choices(s).map(c => c.id);
/** Home again after the first time. */
const back = (place: Place, items: Item[] = []): Story => Object.assign(staged(place, 'sun', LATE, items), { count: { ended: 1 } });

describe('Two Casks: which war it was', () => {
  it('is asked of eight people, who each know a different one, and then of the only one who was in it', () => {
    const s = staged('harbour', 'sun', [...EARLY, 'hat', 'crossed', 'sent', 'sawHouse', 'washed'], []);
    const at = (who: Talker) => Object.assign(s, { place: WHERE[who as 'captain'], talk: who });
    // Nobody asks who has not heard of it.
    for (const who of WITNESSES) expect(ids(at(who))).not.toContain('war');
    s.asked.push('avia.war');
    WITNESSES.forEach((who, i) => {
      Object.assign(s, { place: 'house', talk: null });
      expect(play(s, 'talk', 'avia')).not.toContain('wars.was');
      at(who);
      const lines = pick(s, 'war');
      expect(lines).toContain(`tell.${who}.war`);
      expect(lines.includes('wars.nine')).toBe(i === WITNESSES.length - 1);
      expect(ids(at(who))).not.toContain('war');
    });
    Object.assign(s, { place: 'house', talk: null });
    expect(play(s, 'talk', 'avia')).toEqual(['wars.ask', 'wars.thursday', 'wars.soup', 'wars.all', 'wars.was', 'wars.now', 'wars.always']);
    expect(play(s, 'talk', 'avia')).not.toContain('wars.was');
  });
});

describe('Two Casks: whoever comes back', () => {
  it('finds Tuesday waiting for one thing, and leaves it better', () => {
    const s = back('harbour', []);
    // He had heard the lions before he sailed.
    s.asked.push('news.lions');
    expect(said(walk(s, 'square'))).toEqual(['week.today', 'week.long', 'week.sunday', 'week.second']);
    s.place = 'square';
    // First in the queue, and nothing gets him out of it.
    expect(spotIn(s, 'hamish').box[0]).toBeLessThan(500);
    // Whatever news there is comes first.
    expect(Array.from({ length: 6 }, () => { s.talk = null; return play(s, 'talk', 'hamish'); }).flat()).toContain('week.place');
    expect(ids(s)).not.toContain('beach');
    s.talk = null;
    expect(said(walk(s, 'butcher'))).toContain('week.others');
    Object.assign(s, { place: 'butcher', items: ['rubbed'] });
    expect(visible(s)).toContain('hamish');
    // Each of them has a word of their own about it, once.
    expect(play(s, 'talk', 'dolors')).toEqual(['week.in.dolors']);
    expect(play(s, 'talk', 'dolors')).toEqual(['week.after']);
    const fed = play(s, 'give', 'carme', 'rubbed');
    expect(fed).toEqual(expect.arrayContaining(['week.oil', 'week.first', 'week.quim', 'week.next']));
    expect(s.items).not.toContain('rubbed');
    expect(visible(s)).not.toContain('hamish');
    expect(play(s, 'look', 'slate')).toEqual(['look.slateWeek']);
    s.place = 'square';
    expect(spotIn(s, 'hamish').box[0]).toBeGreaterThan(600);
    expect(play(s, 'talk', 'hamish')).not.toContain('week.place');
    s.talk = null;
    s.place = 'harbour';
    expect(play(s, 'look', 'bollard')).toEqual(['look.bollardCups']);
  });
  it('is nothing to whoever has not sailed', () => {
    const s = staged('butcher', 'sun', LATE, ['rubbed']);
    expect(visible(s)).not.toContain('hamish');
    expect(play(s, 'give', 'carme', 'rubbed')).not.toContain('week.first');
  });
});

describe('Two Casks: what would be told twice', () => {
  it('has something else to say of the crab at a second look, and of the trumpet at a second blow', () => {
    const s = staged('beach', 'sun', ['cowGone'], ['trumpet']);
    expect([0, 1, 2].flatMap(() => play(s, 'look', 'crab'))).toEqual(['look.crab', 'look2.crab', 'look.crab']);
    const blown = [0, 1, 2, 3].flatMap(() => { const beats = handle(s, 'use', 'trumpet'); run(s, beats); return said(beats); });
    expect(blown).toEqual(['use.trumpet', 'use.trumpet2', 'use.trumpet3', 'use.trumpet3']);
  });
});

describe('Two Casks: small things with an end', () => {
  it('has THE OTHERS pointed at one by one, over a reload as well, until it is everybody', () => {
    let s = staged('butcher', 'fog', [...EARLY, 'hat', 'crossed', 'washed', 'sawButcher', 'packed'], []);
    play(s, 'moan', 'sky');
    expect(s.talk).toBe('others');
    expect(pick(s, 'quim')).toEqual(['ask.others.quim', 'tell.others.quim']);
    s = restore(JSON.stringify(s))!;
    expect(ids(s)).toEqual(['hamish', 'dolors', 'granny', 'lawyer', 'all']);
    expect(pick(s, 'all')).toEqual(expect.arrayContaining(['air.look', 'air.bill', 'air.first']));
    expect(s.talk).toBeNull();
  });
  it('puts the speech together once, in the order it was made', () => {
    const s = Object.assign(staged('harbour', 'sun', [...EARLY, 'hat'], []), { asked: SPEECH.slice(1).map(who => `${who}.speech`) }) as Story;
    const enters = () => Array.from({ length: 12 }, () => { s.place = 'harbour'; const beats = walk(s, 'pub'); for (const b of beats) if ('change' in b) b.change(s); return said(beats); }).flat();
    expect(enters()).not.toContain('whole.one');
    s.asked.push('captain.speech');
    expect(enters().filter(l => l.startsWith('whole.'))).toEqual(['whole.one', 'whole.two', 'whole.three', 'whole.then', 'whole.up']);
    expect(s.night).toBeNull();
  });
  it('puts a name on the bridge for whoever has the rosette, one saved long ago included', () => {
    const s = Object.assign(staged('hill', 'sun', ['troll', 'crossed'], []), { count: { rosette: 1 } }) as Story;
    expect(play(s, 'talk', 'troll')).toEqual(['name.never', 'name.what', 'name.wee', 'name.write', 'name.home']);
    s.talk = null;
    expect(play(s, 'look', 'bridge')).toEqual(['look.bridgeNamed']);
    expect(play(s, 'talk', 'troll')).not.toContain('name.never');
  });
  it('has a form for every complaint in the shop, and one for the other thing', () => {
    const s = staged('shop', 'sun', [...EARLY], []);
    const spots = ['father', 'calendar', 'shopdoor', 'sofa', 'drawers', 'till', 'shelf'] as const;
    spots.forEach((spot, i) => expect(play(s, 'moan', spot).includes('form.wall')).toBe(i === spots.length - 1));
    expect(play(s, 'moan', 'till')).toEqual(['moan.till', 'form.more1']);
    expect(play(s, 'moan', 'till')).toEqual(['moan.till', 'form.more2']);
  });
  it('brings breakfast for two to whoever has given her case back, once', () => {
    const s = staged('square', 'sun', LATE, []);
    const all = Array.from({ length: 12 }, () => { s.place = 'square'; const beats = walk(s, 'harbour'); for (const b of beats) if ('change' in b) b.change(s); return said(beats); }).flat();
    expect(all.filter(l => l.startsWith('early.'))).toEqual(['early.crab', 'early.you', 'early.warm']);
  });
  it('lets him ask the captain what is left whenever he likes, and tells him nothing he has not heard of', () => {
    const s = staged('harbour', 'sun', ['cowGone', 'quest', 'bill', 'hat'], []);
    // With nothing left to ask her as well.
    s.asked.push(...['fare', 'where', 'night', 'left', 'home', 'return', 'speech', 'luck'].map(id => `captain.${id}`));
    act(s, 'talk', 'captain');
    play(s, 'talk', 'captain');
    expect(ids(s)).toEqual(['todo', 'bye']);
    const told: string[] = [];
    for (let i = 0; i < 9 && ids(s).includes('todo'); i++) told.push(...pick(s, 'todo').slice(1));
    expect(told).toContain('todo.hill');
    expect(told).toContain('pend.paid');
    for (const line of ['pend.troll', 'pend.halo', 'pend.gerald']) expect(told).not.toContain(line);
    // Each of them once, and then there is nothing more to ask, until something has happened.
    expect(new Set(told).size).toBe(told.length);
    expect(ids(s)).not.toContain('todo');
    s.flags.washed = true;
    if (!s.talk) play(s, 'talk', 'captain');
    expect(ids(s)).toContain('todo');
    expect(pick(s, 'todo')).toContain('todo.tide');
  });
});
