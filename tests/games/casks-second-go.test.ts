import { describe, expect, it } from 'vitest';
import { VERSES, type Verb } from '../../src/games/casks/beats';
import { mild } from '../../src/games/casks/bridge';
import { en, type LineKey } from '../../src/games/casks/lines/en';
import type { Place, Spot } from '../../src/games/casks/places';
import { TWICE } from '../../src/games/casks/rooms';
import { LATE, play, said, staged } from './casks-play';

/** Where each of those things is. */
const WHERE: Partial<Record<Spot, Place>> = { goat: 'hill', flock: 'hill', burn: 'hill', patch: 'still', copper: 'still', rack: 'still' };

describe('Two Casks: whoever tries a thing again', () => {
  it.each(TWICE)('hears something else of %s, and then the first of it', key => {
    const [verb, spot] = key.split('.') as [Verb, Spot];
    const s = staged(WHERE[spot] ?? 'house', 'sun', LATE.filter(f => f !== 'washed' && f !== 'against'));
    const heard = [0, 1, 2].map(() => play(s, verb, spot));
    expect(heard[0]).toContain(key);
    expect(heard[1]).toContain(`${key}2`);
    expect(heard[2]).toEqual(heard[0]);
  });

  it('serves himself at the counter in three ways', () => {
    const s = staged('butcher', 'sun', LATE, ['button']);
    expect(new Set([0, 1, 2].map(() => play(s, 'give', 'counter', 'button').join())).size).toBe(3);
  });

  it('is not told to halt in the same words after a bout for the fun of it', () => {
    const met = (friendly: number) => said(mild(Object.assign(staged('hill', 'sun', ['troll', 'crossed']), { count: { friendly } })))[0];
    expect(met(0)).toBe('ram.hello');
    expect(new Set([0, 1, 2].map(met)).size).toBe(3);
  });
});

describe('Two Casks: the verses', () => {
  /** What the two last words of each pair have in common to the ear. */
  const RHYMES: Record<(typeof VERSES)[number], RegExp> = {
    park: /ARK$/, coat: /OAT$/, plate: /(ATE|AIT)$/, hat: /AT$/, string: /ING$/, boot: /(EA|EE)$/, head: /EAD$/, school: /(ULE|OOL)$/, chair: /AIR$/, clock: /OCK$/, town: /OWN$/, door: /(OOR|ORE)$/, born: /(IDE|IED)$/
  };
  it('rhyme, his with the one that answers it', () => {
    const last = (key: string) => en[key as LineKey].match(/([A-Z]+)!$/)![1];
    for (const v of VERSES) for (const key of [`tv.${v}`, `cv.${v}`]) expect(last(key), key).toMatch(RHYMES[v]);
  });
});
