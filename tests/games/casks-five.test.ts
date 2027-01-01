/** The five who had more to say, and the lines that used to stand on one another's feet. */
import { describe, it, expect } from 'vitest';
import { calledFrom } from '../../src/games/casks/fiesta';
import { TAUGHT } from '../../src/games/casks/bridge';
import type { Flag, Item, Story } from '../../src/games/casks/story';
import { choices } from '../../src/games/casks/story';
import type { Place } from '../../src/games/casks/places';
import { LATE, pick, play, staged } from './casks-play';

const at = (place: Place, flags: Flag[], items: Item[] = [], rest: Partial<Story> = {}): Story => Object.assign(staged(place, 'sun', flags, items), rest);
const ids = (s: Story): string[] => choices(s).map(c => c.id);

describe('Two Casks: one joke each, and it gets worse', () => {
  it('has Carme say what today is for, and then what she did for nine years, each of it once', () => {
    const s = at('butcher', LATE.filter(f => f !== 'lastNight'));
    const visits = Array.from({ length: 6 }, () => play(s, 'talk', 'carme'));
    expect(visits[0]).toEqual(['carme.airing']);
    expect(visits[1]).toEqual(['carme.nine', 'carme.sliced', 'carme.what', 'carme.air', 'carme.back', 'carme.salty']);
    expect(visits[2]).toEqual(['carme.heavy']);
    expect(visits[3]).toEqual(['carme.journey', 'carme.owe', 'carme.nothing']);
    for (const later of visits.slice(4)) expect(['carme.airing', 'carme.dog']).toContain(later[0]);
  });

  it('asks the angels about the washing only once they have sent him on, one thing at a time', () => {
    const before = at('still', ['crossed', 'angels'], [], { talk: 'angels' });
    for (const id of ['wings', 'sock', 'egg']) expect(ids(before)).not.toContain(id);
    const s = at('still', ['crossed', 'angels', 'sent'], [], { talk: 'angels' });
    for (const [id, next] of [['wings', 'sock'], ['sock', 'egg'], ['egg', 'bye']]) {
      expect(ids(s).filter(i => ['wings', 'sock', 'egg'].includes(i))).toEqual([id]);
      pick(s, id);
      expect(ids(s)).toContain(next);
      expect(ids(s)).not.toContain(id);
    }
  });

  it('has the talks at the top of the tower get on as he does', () => {
    const s = at('square', ['quest', 'bill', 'hat'], [], { talk: 'nuria' });
    expect(ids(s)).not.toContain('claim');
    s.flags.fed = true;
    pick(s, 'claim');
    expect(ids(s).filter(i => i.startsWith('claim'))).toEqual([]);
    s.flags.crossed = true;
    pick(s, 'claim2');
    expect(ids(s).filter(i => i.startsWith('claim'))).toEqual([]);
    s.flags.washed = true;
    expect(pick(s, 'claim3').at(-1)).toBe('claim.pere');
    // He speaks for himself, from under all of them.
    expect(calledFrom('claim.pere').pere).toBe(true);
  });

  it('keeps Angus one question behind, whatever he is asked', () => {
    const s = at('square', ['quest', 'bill', 'band']);
    const visits = Array.from({ length: 5 }, () => play(s, 'talk', 'band'));
    expect(visits[1].indexOf('piper.twelve')).toBeGreaterThan(visits[1].indexOf('piper.cheerful'));
    expect(visits[2]).toContain('piper.aye');
    expect(visits[3]).toEqual(['piper.called', 'piper.music', 'piper.name']);
    expect(visits[4]).toEqual(visits[0]);
  });

  it('gives the goat something else to say about his books each time', () => {
    const s = at('hill', ['troll', 'crossed'], ['receipt'], { verses: ['chair'], count: { goat: 2 } });
    const visits = Array.from({ length: 4 }, () => play(s, 'talk', 'goat').at(-1));
    expect(new Set(visits).size).toBe(4);
  });
});

describe('Two Casks: nobody treads on a good last line', () => {
  it('ends on the moustache when Quim is asked, and Dolors has hers ready for the next time', () => {
    for (const [first, then, who, other, last] of [['regular', 'dolors', 'champion', 'outdo.champion', 'insult.half2'], ['champion', 'quim', 'regular', 'outdo.regular', 'insult.champion2']] as const) {
      const s = at('pub', ['quest', 'bill', 'hat', 'troll'], ['receipt'], { talk: first, asked: ['noted'] });
      expect(pick(s, 'insult').at(-1)).toBe(last);
      expect(s.verses).toEqual([TAUGHT[`${first}.insult`]]);
      s.talk = null;
      expect(play(s, 'talk', then)[0]).toBe(other);
      expect(s.verses).toContain(TAUGHT[`${who}.insult`]);
      // It is only the once, and there is the rest to talk about.
      expect(s.talk).toBe(who);
      expect(ids(s)).not.toContain('insult');
      s.talk = null;
      expect(play(s, 'talk', then)).not.toContain(other);
    }
  });

  it('opens at table four once, and says what is missing every time', () => {
    const s = at('pub', ['quest'], ['button']);
    expect(play(s, 'talk', 'granny')).toHaveLength(4);
    expect(play(s, 'talk', 'granny')).toEqual(['gran.still']);
    s.excuses = ['granny'];
    expect(play(s, 'talk', 'granny')).toEqual(['gran.still', 'gran.ill', 'gran.who']);
    expect(play(s, 'talk', 'granny')).toEqual(['gran.still']);
  });

  it('says goodbye to the captain in more than one way', () => {
    const s = at('harbour', ['quest']);
    const byes = Array.from({ length: 3 }, () => {
      s.talk = 'captain';
      return pick(s, 'bye').at(-1);
    });
    expect(new Set(byes).size).toBe(3);
  });
});
