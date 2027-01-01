import { describe, expect, it } from 'vitest';
import { VERSES } from '../../src/games/casks/beats';
import { es } from '../../src/games/casks/lines/es';
import type { LineKey } from '../../src/games/casks/lines/en';

const line = (key: string): string => es[key as LineKey];
/** Letters alone, without accents, capitals or what stands between them. */
const bare = (text: string): string => text.normalize('NFD').replace(/[^a-z ]/gi, ' ').replace(/ +/g, ' ').trim().toLowerCase();
/** The last word from the vowel that is stressed: what has to rhyme. */
const ending = (key: string): string => {
  const word = line(key).match(/(\p{Lu}+)!$/u)![1].toLowerCase(), marked = word.search(/[áéíóú]/);
  if (marked >= 0) return bare(word.slice(marked)).replace(/ /g, '');
  const vowels = [...word.matchAll(/ie|ue|ua|[aeiou]/g)], at = vowels[vowels.length - (/[aeiouns]$/.test(word) ? 2 : 1)];
  return word.slice(at.index + at[0].length - 1);
};

describe('Two Casks in Spanish: the verses', () => {
  it.each(VERSES)('rhyme: %s', verse => {
    expect(ending(`cv.${verse}`)).toBe(ending(`tv.${verse}`));
  });

  it('are taught in the words in which they are sung, and written down so', () => {
    const TAUGHT: Partial<Record<(typeof VERSES)[number], string>> = {
      coat: 'tell.hamish.insult', plate: 'tell.champion.insult', school: 'tell.nuria.insult', boot: 'tell.fisher.insult', born: 'tell.granny.insult', door: 'tell.captain.insult',
      hat: 'lesson.gull2', string: 'lesson.band2', head: 'lesson.tower2', chair: 'lesson.goat2', town: 'lesson.statue'
    };
    for (const [verse, key] of Object.entries(TAUGHT)) expect(bare(line(key)).replace(/¡|a mi querido vecino /g, ''), key).toContain(bare(line(`cv.${verse}`)));
    for (const verse of VERSES) expect(bare(line(`cv.${verse}`)), verse).toContain(bare(line(`note.${verse}`).match(/«…(.+?)»/)![1]));
  });
});

describe('Two Casks in Spanish: what each calls him', () => {
  it('table four has one word for him, and nobody else\'s', () => {
    const hers = Object.keys(es).filter(k => /^(gran\.|moan\.granny|show\.granny|stir\.\w+\.granny|tell\.granny)/.test(k));
    expect(hers.filter(k => /\bchaval\b/i.test(line(k))).length).toBeGreaterThan(5);
    expect(hers.filter(k => /\b(hijo|cielo|cariño|rey|criatura|guapo|mi vida)\b/i.test(line(k)))).toEqual([]);
  });
});
