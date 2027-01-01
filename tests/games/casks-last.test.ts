/** The last go over the script: the errands in the middle made shorter, and the end of it. */
import { describe, expect, it } from 'vitest';
import { ends } from '../../src/games/casks/ferry';
import { choices, choose, run, type Flag, type Item, type Story } from '../../src/games/casks/story';
import { learns } from '../../src/games/casks/bridge';
import { LATE, play, said, staged } from './casks-play';

const at = (place: Parameters<typeof staged>[0], weather: Parameters<typeof staged>[1], flags: Flag[], items: Item[] = [], more: Partial<Story> = {}): Story => Object.assign(staged(place, weather, flags, items), structuredClone(more));
const pick = (s: Story, id: string): string[] => {
  const beats = choose(s, id);
  run(s, beats);
  return said(beats);
};

describe('Two Casks: the errands in the middle', () => {
  it('tells him when he has enough to cross on, once', () => {
    const s = at('square', 'sun', ['troll']);
    const told = ['coat', 'school', 'undone', 'string', 'head', 'hat'].map(id => {
      const beats = learns(s, id);
      run(s, beats);
      return said(beats).includes('note.four');
    });
    // The plain one does not count: it is no answer to anything that rhymes.
    expect(told).toEqual([false, false, false, false, true, false]);
  });

  it('counts the one that a neighbour puts in as well, and says it no more than once for the two of them', () => {
    for (const had of [2, 3]) {
      const s = at('square', 'sun', ['troll', 'quest', 'bill', 'metHamish'], [], { talk: 'hamish', verses: ['hat', 'head', 'string'].slice(0, had), asked: ['noted'] });
      const told = pick(s, 'insult');
      expect(s.verses).toHaveLength(had + 2);
      expect(told.filter(l => l === 'note.four'), String(had)).toHaveLength(1);
      expect(told.indexOf('note.four') > told.indexOf('outdo.nuria')).toBe(had === 2);
    }
  });

  it('has him throw nobody in fewer words the second time', () => {
    const ready: Flag[] = ['quest', 'bill', 'sawSquare', 'agreed', 'metHamish'];
    const twice = (weather: 'sun' | 'fog' | 'rain', flags: Flag[]) => {
      const s = at('square', weather, [...ready, ...flags], ['list']);
      return [0, 1].map(() => {
        s.talk = 'hamish';
        return pick(s, 'throw');
      });
    };
    for (const [weather, flags, line] of [['sun', [], 'throw.nuria2'], ['fog', ['fed'], 'throw.wait'], ['rain', ['fed'], 'throw.wait']] as const) {
      const [first, second] = twice(weather, [...flags]);
      expect(first, weather).not.toContain(line);
      expect(second, weather).toEqual(['ask.hamish.throw', line]);
    }
  });

  it('does not let him walk off from the tin without a word, and then lets him', () => {
    const s = at('beach', 'sun', ['cowGone'], ['empty', 'full', 'towel']);
    expect(play(s, 'use', 'path')).toEqual(['tin.left']);
    expect(s.place).toBe('beach');
    play(s, 'use', 'path');
    expect(s.place).toBe('harbour');
    const has = at('beach', 'sun', ['cowGone'], ['empty', 'full', 'towel', 'tin']);
    play(has, 'use', 'path');
    expect(has.place).toBe('harbour');
  });
});

describe('Two Casks: nobody remembers what was never said', () => {
  const asks = (s: Story) => pick(Object.assign(s, { talk: 'others' as const }), 'all');
  const packed = (more: Partial<Story> = {}) => at('butcher', 'sun', ['quest', 'hat', 'washed', 'sawButcher', 'packed', 'aired'], [], more);

  it('brings up what Núria said of her mother only if she said it', () => {
    expect(asks(packed())).toContain('air.butcher2');
    const s = at('square', 'sun', ['quest', 'sawSquare'], ['fishy']);
    play(s, 'give', 'nuria', 'fishy');
    expect(asks(packed({ asked: s.asked }))).toContain('air.butcher');
  });
});

const ENDS = ['courted', 'danced', 'shod', 'scarf', 'halo', 'weekend', 'served', 'band'] as const;

describe('Two Casks: the end of it', () => {
  const quay = (flags: Flag[] = [], more: Partial<Story> = {}) => at('harbour', 'sun', [...LATE.filter(f => !(ENDS as readonly Flag[]).includes(f)), ...flags], ['full', 'table', 'tenner'], { talk: 'leaving', ...more });

  it('makes sure of whoever has left nearly everything undone, once, before the first time', () => {
    const s = quay();
    expect(pick(s, 'all')).toEqual(['ask.leaving.all', 'sail.many']);
    expect(s.place).toBe('harbour');
    expect(choices(s)[0]).toEqual({ id: 'all', line: 'ask.leaving.most' });
    expect(pick(s, 'all')[0]).toBe('ask.leaving.most');
    expect(s.place).toBe('deck');
  });

  it('asks nobody who has done most of it, or has sailed before', () => {
    const most = quay(['courted', 'danced', 'shod', 'scarf', 'halo', 'weekend']);
    expect(ends(most).filter(Boolean)).toHaveLength(6);
    for (const s of [most, quay([], { count: { ended: 1 } })]) {
      expect(pick(s, 'all')).not.toContain('sail.many');
      expect(s.place).toBe('deck');
    }
  });

  it('has the troll shout the verse before he says that he is keeping it', () => {
    const s = at('deck', 'sun', LATE, ['full', 'table'], { talk: 'wave', count: { 'used.coat': 1 } });
    const shouts = pick(s, 'troll');
    expect(shouts.indexOf('cv.coat')).toBeGreaterThan(-1);
    expect(shouts.indexOf('bye.best')).toBe(shouts.indexOf('cv.coat') + 1);
  });

  it('ends with a light on the other side, and the dog', () => {
    const s = at('deck', 'sun', LATE, ['full', 'table'], { talk: 'wave' });
    const last = pick(s, 'bye');
    expect(last.slice(last.indexOf('sail.yes'), last.indexOf('sail.yes') + 2)).toEqual(['sail.yes', 'sail.hurt']);
    expect(last.slice(-3)).toEqual(['mean.lay', 'mean.light', 'mean.dream']);
  });
});
