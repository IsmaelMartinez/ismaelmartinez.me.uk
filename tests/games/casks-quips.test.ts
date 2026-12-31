import { describe, it, expect } from 'vitest';
import type { Place, Spot } from '../../src/games/casks/places';
import { act, choose, combine, handle, run, visible, type Item, type Speaker, type Story, type Verb } from '../../src/games/casks/story';
import { LATE, said, staged } from './casks-play';

const shrugs = (keys: string[]): boolean => keys.some(k => /^(no|enough)\./.test(k));
/** Does it, and says what was said. */
const does = (s: Story, verb: Verb, spot: Spot, item?: Item): string[] => {
  const beats = act(s, verb, spot, item);
  run(s, beats);
  return said(beats);
};
const WHERE: Place[] = ['beach', 'harbour', 'pub', 'square', 'shop'];
const fresh = (place: Place): Story => staged(place, 'sun', ['cowGone', 'quest', 'gerald'], ['button', 'receipt']);

describe('Two Casks: what there is to be said about a thing', () => {
  it('is something of its own the first time, whatever is done to whatever', () => {
    const flat: string[] = [];
    for (const place of WHERE) for (const spot of visible(fresh(place))) for (const verb of ['look', 'take', 'use', 'talk', 'moan'] as const) {
      if (shrugs(does(fresh(place), verb, spot))) flat.push(`${place}: ${verb} ${spot}`);
    }
    expect(flat).toEqual([]);
  });

  it('and is not the same the next time', () => {
    const s = fresh('pub');
    const first = does(s, 'take', 'quim');
    expect(first).toEqual(['quip.take.quim']);
    expect(does(s, 'take', 'quim')).not.toEqual(first);
  });

  it('comes from whoever is offered nothing, in their own voice', () => {
    for (const [place, spot, who] of [['harbour', 'captain', 'captain'], ['pub', 'granny', 'granny'], ['square', 'band', 'piper'], ['shop', 'gerald', 'gerald']] as [Place, Spot, Speaker][]) {
      const beats = act(fresh(place), 'give', spot);
      expect(beats.flatMap(b => ('who' in b ? [b.who] : []))).toEqual([who]);
    }
  });

  it('stands in the way of nothing that matters', () => {
    const s = staged('pub', 'sun', ['quest'], ['button']);
    expect(does(s, 'give', 'granny', 'button')).toContain('gran.double');
    expect(said(combine(staged('beach', 'sun', ['cowGone'], ['bread', 'tomato']), 'bread', 'tomato')).some(k => k.startsWith('quip.'))).toBe(false);
    // The ticket that is for staying is not told that they are going home.
    expect(said(handle(staged('harbour', 'sun', ['staying'], ['ticket']), 'talk', 'ticket'))).not.toContain('quip.talk.my.ticket');
  });
});

describe('Two Casks: the two that run all the way through', () => {
  const steps = [['harbour', 'up'], ['square', 'down'], ['hill', 'lane']] as [Place, Spot][];
  const teeth = [['pub', 'eggs'], ['shop', 'shelf'], ['square', 'church']] as [Place, Spot][];
  const boat = (asked: string[]): Story => Object.assign(staged('deck', 'sun', LATE, ['full']), { talk: 'wave', asked });

  it('meets the same snail everywhere, once in each place and in whatever order', () => {
    for (const order of [steps, [...steps].reverse()]) {
      const s = staged('harbour', 'sun', LATE, []);
      const heard = order.flatMap(([place, spot]) => {
        s.place = place;
        return [...does(s, 'look', spot), ...does(s, 'look', spot)].filter(k => k.startsWith('snail.'));
      });
      expect(heard).toEqual(['snail.first', 'snail.second', 'snail.third']);
    }
  });

  it('finds whose teeth they are in three places, once in each', () => {
    const s = staged('pub', 'sun', ['quest', 'gerald'], []);
    for (const [place, spot] of teeth) {
      s.place = place;
      expect(does(s, 'talk', spot).some(k => k.startsWith('teeth.')), spot).toBe(true);
      expect(does(s, 'talk', spot).some(k => k.startsWith('teeth.')), spot).toBe(false);
    }
    // Or by looking twice.
    const again = staged('shop', 'sun', ['quest', 'gerald'], []);
    expect(does(again, 'look', 'shelf')).toEqual(['look.shelf']);
    expect(does(again, 'look', 'shelf')).toEqual(['teeth.shelf', 'teeth.shelf2']);
  });

  it('pays for both of them at the end, once, and only to whoever knows what it is about', () => {
    const knows = ['snail.up', 'snail.lane', 'teeth.shelf', 'teeth.church'];
    const s = boat([...knows]);
    const beats = choose(s, 'bye');
    run(s, beats);
    expect(said(beats)).toEqual(expect.arrayContaining(['snail.sail', 'snail.sail2', 'teeth.sail', 'teeth.sail3']));
    expect(said(choose(boat([...s.asked]), 'bye')).filter(k => /^(snail|teeth)\./.test(k))).toEqual([]);
    expect(said(choose(boat(['snail.up', 'teeth.eggs', 'teeth.church']), 'bye')).filter(k => /^(snail|teeth)\./.test(k))).toEqual([]);
  });
});
