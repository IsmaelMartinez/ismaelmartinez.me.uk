import { describe, expect, it } from 'vitest';
import { EXCUSES, SPITE, type Flag, type Item, type Story } from '../../src/games/casks/beats';
import { hint, step } from '../../src/games/casks/hints';
import { asking } from '../../src/games/casks/question';
import { EARLY, LATE, onward, pick, play, said, staged } from './casks-play';
import { landed } from '../../src/games/casks/ways';
import { choices, combine, handle, restore, run, visible } from '../../src/games/casks/story';
import { ENTRANCE } from '../../src/games/casks/places';

const at = (place: Story['place'], flags: Flag[], items: Item[] = [], more: Partial<Story> = {}): Story => Object.assign(staged(place, 'sun', flags, items), more);
const ALL_MOANED = Object.keys(SPITE).map(w => `moan.${w}`);
const ids = (s: Story) => choices(s).map(c => c.id);
const without = (...less: Flag[]): Flag[] => LATE.filter(f => !less.includes(f));

describe('Two Casks: what the second reading found broken', () => {
  it('does not drink because a cask has been held out to something', () => {
    for (const place of ['harbour', 'square', 'pub'] as const) {
      for (const spot of visible(at(place, EARLY, ['full', 'empty']))) {
        const [alone, with_] = [at(place, EARLY, ['full', 'empty']), at(place, EARLY, ['full', 'empty'])];
        const drinks = said(handle(alone, 'use', 'full'));
        expect(play(with_, 'use', spot, 'full'), `${place} ${spot}`).not.toEqual(drinks);
      }
    }
  });
  it('answers what is held out to somebody with an answer to it', () => {
    expect(play(at('harbour', EARLY, ['pound']), 'use', 'phone', 'pound')).toEqual(['show.phone.pound']);
    expect(play(at('harbour', EARLY, ['oil']), 'give', 'fisher', 'oil')).toEqual(['show.fisher.oil']);
    expect(play(at('harbour', EARLY, ['fishy']), 'give', 'fisher', 'fishy')).toEqual(['show.fisher.fishy']);
    expect(play(at('pub', ['cowGone', 'quest'], ['sandwich']), 'give', 'dolors', 'sandwich')).toEqual(['show.dolors.sandwich']);
  });
  it('opens the butcher\'s for whoever tries the door with the key on him', () => {
    const keyed = at('square', [...LATE.filter(f => !['sawButcher', 'packed', 'aired', 'vegFed', 'against'].includes(f)), 'keyed' as Flag], ['key']);
    const held = structuredClone(keyed);
    play(keyed, 'use', 'stall');
    play(held, 'use', 'stall', 'key');
    expect(keyed.place).toBe('butcher');
    expect(held.place).toBe(keyed.place);
  });
  it('has nobody still wait for the steak that they have eaten', () => {
    expect(play(at('pub', LATE), 'look', 'menu')).toEqual(['look.menuTuesday']);
    expect(play(at('pub', LATE), 'moan', 'menu')).toEqual(['moan.menuTuesday']);
    expect(play(at('pub', without('against')), 'look', 'menu')).not.toContain('look.menuTuesday');
    expect(play(at('square', LATE), 'moan', 'stall')).toEqual(['moan.stallTuesday']);
  });
  it('walks up to the counter before it has a word with whoever is behind it', () => {
    expect(ENTRANCE.shop![0]).toBeGreaterThan(300);
  });
  it('says something to whoever has sailed and is back, the once', () => {
    const s = at('harbour', LATE, ['full', 'table'], { count: { ended: 1 } });
    expect(said(landed(s))).toEqual(['back.quay']);
    run(s, landed(s));
    expect(landed(s)).toEqual([]);
    expect(landed(at('harbour', LATE, ['full', 'table']))).toEqual([]);
  });
  it('has him thrown as soon as he is down off the church, and over the hill once he has been there', () => {
    const DOWN: Flag[] = [...EARLY, 'hat', 'down'];
    const s = at('square', DOWN, ['boot']);
    play(s, 'talk', 'hamish');
    expect(ids(s)).toEqual(expect.arrayContaining(['harbour', 'beach']));
    expect(ids(s)).not.toContain('hill');
    const over = at('square', [...DOWN, 'troll', 'crossed'], ['boot']);
    play(over, 'talk', 'hamish');
    expect(ids(over)).toContain('hill');
  });
});

describe('Two Casks: the same thing three times over', () => {
  it('works himself up to the weather one time in four, and is asked something every time', () => {
    const s = at('harbour', ['cowGone'], [], { asked: [...ALL_MOANED, 'order'] });
    const said_ = [];
    for (let i = 0; i < 8; i++) {
      said_.push(...play(s, 'moan', 'sky'));
      expect(asking(s, null)).not.toBeNull();
      pick(s, ids(s)[0]);
    }
    expect(said_).toEqual(['order.ask1', 'order.ask2']);
  });
  it('gives him the glass full in the rain, without a word the second time, and leaves it raining', () => {
    const s = Object.assign(at('harbour', LATE, ['glass', 'table'], { asked: [...ALL_MOANED, 'water', 'sink.won', 'filled'] }), { weather: 'rain' as const });
    expect(play(s, 'use', 'sky', 'glass')).toEqual(['fill.again', 'fill.full2', 'fill.learnt']);
    expect(s.items).toContain('water');
    expect(s.weather).toBe('rain');
  });
  it('is no use putting a lid on it', () => {
    const s = at('harbour', LATE, ['water', 'towel']);
    expect(said(combine(s, 'water', 'towel'))).toEqual(['make.lid']);
    expect(s.items).toContain('water');
  });
  it('collects two insults with one question where there are two of them to be asked', () => {
    const s = at('square', ['cowGone', 'quest', 'troll', 'bill'], ['receipt']);
    play(s, 'talk', 'hamish');
    const heard = pick(s, 'insult');
    expect(heard).toContain('outdo.nuria');
    expect(s.asked).toContain('nuria.insult');
    expect(s.verses.length).toBeGreaterThan(1);
    // Nobody is beside himself for having been asked second.
    expect(heard.filter(l => l === 'note.first')).toHaveLength(1);
  });
  it('is answered at the sink before she has said it, once he has had the measure of her', () => {
    const s = at('house', without('washed', 'against'), [], { talk: 'washing', answers: [...EXCUSES], duel: { excuse: 'wee', right: 0, wrong: 0, song: [] }, asked: ['avia.table'] });
    // The first is a question and an answer, as it was in the pub.
    expect(asking(s, null)!.line).toMatch(/^av\./);
    const first = pick(s, 'wee');
    expect(first.some(l => l.startsWith('eye.'))).toBe(true);
    expect(first).toContain('sink.eye');
    // From then on there is only a look, which is all that there is over the replies, in a story put away and got out again as well.
    const kept = restore(JSON.stringify(s))!;
    const seen = asking(kept, null)!.line;
    expect(seen).toBe(`eye.${s.duel.excuse}`);
    const second = pick(s, s.duel.excuse!);
    // She says it all the same, after him.
    const mine = second.findIndex(l => l.startsWith('an.'));
    expect(second.slice(mine + 1).some(l => l.startsWith('av.'))).toBe(true);
    expect(second).not.toContain('sink.eye');
    for (let i = 0; i < 4 && s.talk && s.duel.excuse !== 'final'; i++) pick(s, s.duel.excuse!);
    expect(s.duel.excuse).toBe('final');
    pick(s, 'pay');
    onward(s);
    expect(s.flags.washed).toBe(true);
  });
  it('has a pound under a plate for a waiter who has never looked', () => {
    const s = at('wreck', LATE, [], { asked: ['waiter'] });
    expect(play(s, 'use', 'tables')).toContain('tables.tip');
    expect(play(s, 'use', 'tables')).not.toContain('tables.tip');
    // The waiter brought it back as change, so it is his, and the bill he has paid is not paid again with it.
    expect(s.items).toContain('pound');
    s.place = 'pub';
    expect(play(s, 'use', 'dolors', 'pound')).not.toContain('pay.what');
    expect(s.items).toContain('pound');
  });
  it('says the main thing first and what he has begun besides after it', () => {
    const s = at('square', without('against', 'served'), ['glass'], { asked: ['water', 'sink.won'] });
    const main = step(s).hint;
    expect(['clean', 'fill', 'keep', 'serve']).not.toContain(main);
    for (let i = 0; i < 6 && step(s).hint === main; i++) run(s, hint(s));
    expect(['clean', 'fill', 'keep', 'serve']).toContain(step(s).hint);
  });
});
