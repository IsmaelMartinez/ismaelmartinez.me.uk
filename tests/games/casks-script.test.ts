import { describe, expect, it } from 'vitest';
import type { Flag, Item, Story } from '../../src/games/casks/beats';
import { sailAway } from '../../src/games/casks/ferry';
import { hint } from '../../src/games/casks/hints';
import { PAID } from '../../src/games/casks/quips';
import { choices, run, SPITE } from '../../src/games/casks/story';
import { goTo } from '../../src/games/casks/ways';
import { LATE, pick, play, said, staged } from './casks-play';

const at = (place: Story['place'], flags: Flag[], items: Item[] = [], more: Partial<Story> = {}): Story => Object.assign(staged(place, 'sun', flags, items), more);
const MOANED = Object.keys(SPITE).map(w => `moan.${w}`);

describe('Two Casks: the script, read once more', () => {
  it('leaves the weather alone for whoever thinks better of it, and says so in the same words every time', () => {
    const s = at('harbour', ['cowGone'], [], { asked: [...MOANED, 'order'] });
    const words = new Set<string>();
    for (let i = 0; i < 4; i++) {
      play(s, 'moan', 'sky');
      words.add(choices(s).at(-1)!.line);
      expect(pick(s, 'bye')).toEqual(['ask.weather.bye']);
      expect([s.weather, s.talk]).toEqual(['sun', null]);
    }
    expect([...words]).toEqual(['ask.weather.bye']);
  });
  it('has something of their own for each of them to say about the pancetta', () => {
    for (const [place, who] of [['harbour', 'fisher'], ['pub', 'quim'], ['pub', 'dolors'], ['square', 'hamish']] as const) {
      expect(play(at(place, ['cowGone', 'quest', 'hat'], ['pancetta', 'boot']), 'give', who, 'pancetta')).toEqual([`show.${who}.pancetta`]);
    }
  });
  it('has seen that the needle has moved, and that the block has been used', () => {
    expect(play(at('butcher', LATE), 'look', 'scales')).toEqual(['look.scalesAfter']);
    expect(play(at('butcher', LATE), 'look', 'block')).toEqual(['look.blockAfter']);
  });
  it('knows one cask in his trousers from none', () => {
    expect(play(at('beach', ['cowGone'], []), 'use', 'path')).toEqual(['path.casks']);
    expect(play(at('beach', ['cowGone'], ['empty']), 'use', 'path')).toEqual(['path.cask']);
    expect(play(at('beach', ['cowGone'], ['full']), 'use', 'path')).toEqual(['path.cask']);
  });
  it('is only told he was taught by a donkey if he was', () => {
    const dance = (flags: Flag[]) => pick(at('pub', ['quest', 'bill', 'shod', ...flags], [], { talk: 'champion' }), 'dance');
    expect(dance(['waltz'])).toEqual(expect.arrayContaining(['waltz.led', 'waltz.best']));
    expect(dance([])).toEqual(expect.arrayContaining(['waltz.led2', 'waltz.best2']));
    expect(dance([])).not.toContain('waltz.led');
  });
  it('says a thing done again another way', () => {
    const twice = (s: Story, go: (s: Story) => string[]) => [...go(s), ...go(s)];
    expect(twice(at('square', ['cowGone', 'quest']), s => play(s, 'use', 'fountain'))).toEqual(['use.fountain', 'use.fountain2']);
    expect(twice(at('beach', ['cowGone', 'quest'], []), s => play(s, 'look', 'gull'))).toEqual(['look.gull', 'look2.gull']);
    expect(twice(at('harbour', ['cowGone', 'quest'], []), s => play(s, 'look', 'tomatoes'))).toEqual(['look.tomatoes', 'look2.tomatoes']);
    expect(twice(at('beach', ['cowGone', 'quest'], ['button'], { asked: ['captain.home', 'wreck', 'captain.case'] }), s => play(s, 'use', 'wreck', 'button'))).toEqual(['wreck.sandAny', 'wreck.sandAny2']);
    expect(twice(at('hill', LATE), s => { const heard = play(s, 'look', 'cow'); return heard.filter(l => l.startsWith('look')); })).toEqual(['look.cowHome', 'look.cowEyes']);
    expect(twice(at('hill', LATE, [], { talk: 'ramon' }), s => { s.talk = 'ramon'; return pick(s, 'bye').filter(l => l.startsWith('tell')); })).toEqual(['tell.ramon.bye', 'tell.ramon.bye2']);
  });
  it('meets Hamish four ways, and is not told a fourth time where to put his knees', () => {
    const s = at('square', ['cowGone', 'quest', 'hat', 'down']);
    const hello = Array.from({ length: 4 }, () => { const [first] = play(s, 'talk', 'hamish'); pick(s, 'bye'); return first; });
    expect(new Set(hello).size).toBe(4);
    const flown = (flights: number) => pick(at('square', ['cowGone', 'quest', 'hat', 'down'], [], { talk: 'hamish', count: { flights, hup: 1 } }), 'beach')[1];
    expect([0, 1, 2, 3, 4].map(flown)).toEqual(['throw.hup2', 'throw.hup3', 'throw.hup', 'throw.hup4', 'throw.hup4']);
  });
  it('does not take his hat off a peg that says HIS', () => {
    expect(play(at('house', LATE), 'take', 'coats')).toEqual(['take.coatsHat']);
    expect(play(at('house', LATE.filter(f => f !== 'washed')), 'take', 'coats')).toEqual(['take.coats']);
  });
  it('gets an answer to it from Hamish', () => {
    expect(said(goTo(at('harbour', [...LATE], [], { asked: [] }), 'square')).join()).not.toMatch(/news.danced2$/);
    const s = at('harbour', ['quest', 'sawSquare', 'danced']);
    expect(said(goTo(s, 'square'))).toEqual(expect.arrayContaining(['news.danced', 'news.danced2', 'news.danced3']));
  });
  it('is not sent for fog that is there already', () => {
    const s = Object.assign(at('butcher', LATE.filter(f => !['packed', 'aired', 'vegFed', 'against'].includes(f))), { asked: ['hint'] });
    const told = (weather: Story['weather']) => {
      const now = Object.assign(structuredClone(s), { weather });
      run(now, hint(now));
      return said(hint(now));
    };
    expect(told('fog')).toContain('hint.hideFog');
    expect(told('sun')).toContain('hint.hide2');
  });
  it('finds the teeth on the shelf with his shoe gone from it', () => {
    const s = at('shop', ['quest', 'gerald', 'shod']);
    expect(play(s, 'look', 'shelf')).toEqual(['look.shelfBare']);
    expect(play(s, 'look', 'shelf')).toEqual(['teeth.shelf', 'teeth.shelf2']);
  });
  it('hears what the waiter makes of a thing after he has been tipped as well', () => {
    const s = at('wreck', LATE, ['pancetta', 'pound'], { asked: ['tipped', 'waiter'] });
    expect(play(s, 'give', 'waiter', 'pancetta')).toEqual(['show.waiter.pancetta']);
    expect(play(s, 'give', 'waiter', 'pound')).toEqual(['waiter.enough']);
  });
  it('is not said goodbye to over again by whoever has waved him off', () => {
    expect(play(at('square', LATE, ['table'], { asked: [], count: { ended: 1 } }), 'talk', 'nuria').filter(l => l.startsWith('stir.'))).toEqual([]);
    expect(play(at('square', LATE, ['table'], { asked: [] }), 'talk', 'nuria').some(l => l.startsWith('stir.'))).toBe(true);
  });
  it('misses the arm in the porthole once he has gone home', () => {
    const end = (served: boolean) => { const s = at('harbour', served ? LATE : LATE.filter(f => f !== 'served'), ['full', 'table'], { count: { ended: 1 } }); return said(sailAway(s, true)); };
    expect(end(true)).toContain('sail.peg');
    expect(end(true)).not.toContain('sail.arm');
    expect(end(false)).toContain('sail.arm');
    expect(end(false)).not.toContain('sail.peg');
  });
  it('marks by name what the boat has had out of him, for the story he goes back to', () => {
    const s = Object.assign(at('deck', LATE, ['full']), { talk: 'wave', asked: ['snail.up', 'snail.lane', 'teeth.shelf', 'teeth.church'] }) as Story;
    pick(s, 'bye');
    expect(s.asked).toEqual(expect.arrayContaining([...PAID]));
  });
});
