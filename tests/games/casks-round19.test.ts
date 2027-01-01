/** What a player who goes at everything in the wrong order found: lines that were said although they were not so. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { hint, step } from '../../src/games/casks/hints';
import { picked, toSay, type Order } from '../../src/games/casks/order';
import { thread, whereabouts } from '../../src/games/casks/question';
import { heldFor } from '../../src/games/casks/acting';
import { act, choices, choose, restore, run, type Flag, type Item, type Story } from '../../src/games/casks/story';
import { LATE, play, said, staged } from './casks-play';

const at = (place: Parameters<typeof staged>[0], weather: Parameters<typeof staged>[1], flags: Flag[], items: Item[] = [], more: Partial<Story> = {}): Story => Object.assign(staged(place, weather, flags, items), structuredClone(more));
const UP: Flag[] = ['cowGone', 'quest', 'bill', 'hat', 'down', 'sawHill', 'troll', 'crossed'];
const asks = (s: Story, n: number): string[][] => Array.from({ length: n }, () => {
  const beats = hint(s);
  run(s, beats);
  return said(beats);
});

describe('Two Casks: nothing is said that is not so', () => {
  it('has the tin under the cow in the sun only while there is any, and not in his hand', () => {
    expect(play(at('beach', 'sun', ['cowGone']), 'take', 'towel')).toContain('take.under');
    expect(play(at('beach', 'rain', ['cowGone']), 'take', 'towel')).toContain('take.under2');
    expect(play(at('beach', 'rain', ['cowGone']), 'take', 'towel')).not.toContain('take.under');
    for (const key of ['take.under', 'take.under2']) expect(heldFor(key)).toBeNull();
  });

  it('counts at the ferry only what he has', () => {
    const ferry = (...items: Item[]) => play(at('harbour', 'sun', ['quest'], items), 'use', 'ferry');
    expect(ferry('button')).toEqual(['use.ferry']);
    expect(ferry()).toEqual(['use.ferry2']);
    expect(ferry('tenner', 'empty', 'full')).toEqual(['use.ferry3']);
  });

  it('jumps for the angels with as many casks as there are in his trousers', () => {
    const jump = (...items: Item[]) => play(at('still', 'rain', UP, items), 'use', 'angels');
    expect(jump('empty', 'full')).toEqual(['use.angels']);
    expect(jump('full')).toEqual(['use.angels2']);
    expect(jump('empty')).toEqual(['use.angels2']);
    expect(jump()).toEqual(['use.angels3']);
  });

  it('has nowhere to put the sea but the shoe, until he has a boot', () => {
    expect(play(at('beach', 'sun', ['cowGone'], ['empty', 'boot']), 'give', 'sea', 'empty')).toEqual(['show.sea.empty']);
    expect(play(at('beach', 'sun', ['cowGone'], ['empty']), 'give', 'sea', 'empty')).toEqual(['show.sea.empty2']);
  });

  it('has him look for a hat only when he has heard that there is one', () => {
    const up = (more: Partial<Story>, flags: Flag[] = ['quest']) => play(at('square', 'sun', [...flags, 'sawSquare'], [], more), 'use', 'hill');
    expect(up({})).toEqual(['use.hill2']);
    for (const asked of [['nuria.night'], ['list.read']]) expect(up({ asked })).toEqual(['use.hill']);
    expect(up({}, ['quest', 'bill'])).toEqual(['use.hill']);
    expect(whereabouts(at('square', 'sun', ['quest']))).toBe('ui.where.home');
    expect(whereabouts(at('square', 'sun', ['quest'], [], { asked: ['nuria.night'] }))).toBe('ui.where.quest');
    const s = at('harbour', 'sun', ['quest'], ['list']);
    play(s, 'look', 'sky');
    run(s, [{ change: x => void (x.asked = []) }]);
    expect(whereabouts(s)).toBe('ui.where.home');
  });

  it('asks his mother for nothing that he has had since', () => {
    const list = (flags: Flag[], items: Item[], more: Partial<Story> = {}) => choices(at('harbour', 'sun', flags, items, { ...more, talk: 'mum' })).map(c => c.id);
    expect(list(['quest'], ['empty', 'full'])).toEqual(expect.arrayContaining(['food', 'money', 'casks']));
    const late = list(LATE, ['full', 'table', 'tenner'], { asked: ['avia.table', 'mum.steak'] });
    for (const id of ['food', 'money', 'casks', 'bread']) expect(late, id).not.toContain(id);
    expect(late).toContain('cask');
    expect(said(choose(at('harbour', 'sun', LATE, ['full', 'table'], { talk: 'mum' }), 'cask'))).toEqual(['ask.mum.cask', 'tell.mum.cask', 'mcask.good', 'mcask.died']);
  });

  it('shuts the sun out of the distillery only when it is shining', () => {
    const bye = (weather: 'sun' | 'rain') => said(choose(at('still', weather, [...UP, 'hung', 'stood', 'angels', 'sent'], [], { talk: 'angels' }), 'bye'));
    expect(bye('sun')).toContain('tell.angels.bye');
    expect(bye('rain')).toContain('tell.angels.bye2');
  });

  it('thinks of the cask when he has been away for a month, and only if he has it', () => {
    const DAY = 24 * 3600_000;
    const s = at('harbour', 'sun', ['quest'], ['full']);
    const beats = thread(s, 40 * DAY);
    expect(said(beats)).toEqual(['back.month']);
    run(s, beats);
    expect(said(thread(s, 40 * DAY))).not.toContain('back.month');
    expect(said(thread(at('harbour', 'sun', ['quest'], ['full']), 2 * DAY))).toEqual(['back.lost']);
    expect(said(thread(at('harbour', 'sun', ['quest']), 40 * DAY))).toEqual(['back.lost']);
  });
});

describe('Two Casks: hints that hold wherever he is', () => {
  it('sends whoever got up from her table back to it, and says which table', () => {
    const fled = [...UP, 'sent', 'sawHouse'] as Flag[];
    for (const asked of [[], ['avia.table']]) {
      const s = at('square', 'sun', fled, ['full', 'plate'], { asked });
      expect(asks(s, 2)).toEqual([expect.arrayContaining(['hint.back']), ['hint.back2']]);
    }
    expect(said(hint(at('house', 'sun', fled, ['full'], { asked: ['hint'] })))).toEqual(['hint.dinner']);
  });

  it('says where it is before it says what to do there', () => {
    const s = at('square', 'sun', [...UP, 'sawStill'], ['full', 'empty']);
    expect(asks(s, 2)[1]).toEqual(['hint.at.still', 'hint.hook2']);
    const there = at('still', 'sun', [...UP, 'sawStill'], ['full', 'empty']);
    expect(asks(there, 2)[1]).toEqual(['hint.hook2']);
  });

  it('owns up to saying the same thing again', () => {
    const s = at('still', 'sun', [...UP, 'sawStill'], ['full', 'empty']);
    expect(asks(s, 6).slice(1)).toEqual([['hint.hook2'], ['hint.hook2'], ['hint.same', 'hint.hook2'], ['hint.hook2'], ['hint.same2', 'hint.hook2']]);
  });

  it('goes on pointing at something that is there', () => {
    const { move } = step(at('square', 'sun', [...UP, 'sent', 'sawHouse'], ['full'], { asked: ['avia.table'] }));
    expect(move).toMatchObject({ spot: 'hill' });
  });
});

describe('Two Casks: what the page does with all that', () => {
  it('spends a verb on what it was pressed for, and shows the whole sentence for as long as he walks', () => {
    const order: Order = { verb: 'use', spot: 'crab', item: 'thistle' };
    const plain = () => 'look' as const;
    const none = { verb: null, held: null, pointed: null, other: false };
    expect(toSay(none, order, plain)).toEqual(order);
    expect(toSay({ ...none, pointed: 'crab' }, order, plain)).toEqual(order);
    // Anything picked or pointed at since is what it is about now.
    expect(toSay({ ...none, verb: 'take' }, order, plain)).toEqual({ verb: 'take', spot: null, item: null });
    expect(toSay({ ...none, pointed: 'sea' }, order, plain)).toEqual({ verb: 'look', spot: 'sea', item: null });
    expect(toSay({ ...none, other: true }, null, plain)).toEqual({ verb: 'look', spot: null, item: null });
    // So the same verb pressed again on the way is picked, where it used to be put out.
    expect(picked(null, 'use')).toBe('use');
    expect(picked('use', 'use')).toBeNull();
    const game = readFileSync(new URL('../../src/games/casks/game.ts', import.meta.url), 'utf8');
    const touch = game.slice(game.indexOf('function touch('), game.indexOf('/** An item is taken in hand'));
    expect(touch).toMatch(/\{ verb: v, spot, item: item \?\? null \}\);[^}]*verb = held = null;/);
    // What was picked on the way is still in his hand when he has done it, and not the verb alone.
    expect(touch).toMatch(/const next = \{ verb, held \};[^}]*attempt\([^}]*\(\{ verb, held \} = next\);/);
  });

  it('keeps a speech that was called for through a reload', () => {
    const s = at('square', 'sun', ['cowGone', 'quest', 'bill', 'hat'], [], { talk: 'steeple', asked: ['captain.speech'] });
    const back = restore(JSON.stringify(s))!;
    expect(back.talk).toBe('steeple');
    expect(choices(back).map(c => c.id)).toEqual(choices(s).map(c => c.id));
    expect(said(choose(back, 'none')).length).toBeGreaterThan(0);
    const game = readFileSync(new URL('../../src/games/casks/game.ts', import.meta.url), 'utf8');
    expect(game).not.toContain("story.talk !== 'steeple'");
  });
});

// Kept apart, so that a shrug is not taken for an answer.
it('has the plant and the shop say something else the second time', () => {
  const plant = at('house', 'sun', [...UP, 'sent', 'sawHouse'], ['plate']);
  expect([0, 1, 2].map(() => play(plant, 'give', 'plant', 'plate')).flat()).toEqual(['plate.plant', 'plate.plant2', 'plate.plant']);
  const s = at('square', 'sun', ['quest']);
  const shop = [0, 1].map(() => said(act(s, 'use', 'shop'))).flat();
  expect(shop.every(l => !/^no\./.test(l))).toBe(true);
});
