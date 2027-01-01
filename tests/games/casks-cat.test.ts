import { describe, expect, it } from 'vitest';
import { VERSES } from '../../src/games/casks/beats';
import { cat } from '../../src/games/casks/lines/cat';
import type { LineKey } from '../../src/games/casks/lines/en';

const line = (key: string): string => cat[key as LineKey];
/** Letters alone, without accents, capitals or what stands between them. */
const bare = (text: string): string => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z ]/gi, ' ').replace(/ +/g, ' ').trim().toLowerCase();

describe('Two Casks in Catalan: the verses', () => {
  /** The last word from the vowel that is stressed: the one before the last in a word that ends in an a, and the last in all the others here. */
  const ending = (key: string): string => bare(line(key).match(/(\p{Lu}+)[!»]*$/u)![1]).match(/[aeiou]+[^aeiou]+a$|[aeiou]+[^aeiou]*$/)![0];
  it.each(VERSES)('rhyme: %s', verse => {
    expect(ending(`cv.${verse}`)).toBe(ending(`tv.${verse}`));
  });

  it('are taught in the words in which they are sung, and written down so', () => {
    const TAUGHT: Partial<Record<(typeof VERSES)[number], string>> = {
      coat: 'tell.hamish.insult', plate: 'tell.champion.insult', school: 'tell.nuria.insult', boot: 'tell.fisher.insult', born: 'tell.granny.insult', door: 'tell.captain.insult',
      hat: 'lesson.gull2', string: 'lesson.band2', head: 'lesson.tower2', chair: 'lesson.goat2', town: 'lesson.statue'
    };
    for (const [verse, key] of Object.entries(TAUGHT)) expect(bare(line(key)), key).toContain(bare(line(`cv.${verse}`)));
    for (const verse of VERSES) expect(bare(line(`cv.${verse}`)), verse).toContain(bare(line(`note.${verse}`).match(/«…(.+?)»/)![1]));
  });
});

describe('Two Casks in Catalan: what each of them calls him', () => {
  /** One name for him each, by which they are known with the picture covered: what they say, and the names that are somebody else's. */
  const NAMES = ['noi', 'menut', 'rei', 'nen', 'criatura', 'fill', 'reiet', 'maco', 'jove'];
  const WHOSE: [RegExp, string][] = [
    [/^(tell|show|idle|bye)\.(captain|regular|quim)\./, 'noi'], [/^(tell|show|idle)\.hamish\./, 'menut'], [/^(tell|show|idle)\.(dolors|champion)\./, 'rei'],
    [/^(gran\.|(tell|show)\.granny\.|stir\.\w+\.granny|moan\.grannyBack)/, 'nen'], [/^tell\.angels\.(wings|sock|egg)$/, 'reiet'], [/^(carme\.|party\.carme|week\.(half|fish)$)/, 'jove']
  ];
  it.each(WHOSE)('%s: %s', (keys, own) => {
    const theirs = Object.entries(cat).filter(([key]) => keys.test(key));
    expect(theirs.some(([, said]) => said.includes(own))).toBe(true);
    for (const [key, said] of theirs) for (const name of NAMES) {
      if (name !== own) expect(said, key).not.toMatch(new RegExp(`, ${name}( meu)?[.,!?…]`, 'i'));
    }
  });
});
