import { describe, expect, it } from 'vitest';
import { LINES } from '../../src/games/casks/lines';
import { VERBS } from '../../src/games/casks/story';
import { sentence } from '../../src/games/casks/words';

describe('the sentence line', () => {
  it('runs a preposition and its article together', () => {
    expect(sentence('{verb} {thing}', { verb: 'Quejarse de', thing: 'el sol' })).toBe('Quejarse del sol');
    expect(sentence('{verb} {item} a {thing}', { verb: 'Dar', item: 'el tique', thing: 'el pescador' })).toBe('Dar el tique al pescador');
    expect(sentence('{verb} {thing}', { verb: 'Queixar-se de', thing: 'els tomàquets' })).toBe('Queixar-se dels tomàquets');
    expect(sentence('a {thing}', { thing: 'els pescadors' })).toBe('als pescadors');
    expect(sentence('{verb} {thing}', { verb: 'Quejarse de', thing: 'la lluvia' })).toBe('Quejarse de la lluvia');
  });

  it('leaves no gap unfilled and nothing uncontracted, whatever is chosen', () => {
    for (const lines of Object.values(LINES)) {
      const all = Object.entries(lines);
      const things = all.filter(([k]) => k.startsWith('spot.')).map(([, v]) => v);
      const items = all.filter(([k]) => k.startsWith('item.')).map(([, v]) => v);
      for (const template of ['{verb} {thing}', lines['ui.withBoth'], lines['ui.toBoth']]) {
        for (const v of VERBS) for (const thing of things) for (const item of items) {
          const out = sentence(template, { verb: lines[`verb.${v}`], item, thing });
          expect(out).not.toMatch(/[{}]|\b(de|a) els?\b/i);
        }
      }
    }
  });
});

describe('a verse is the same words wherever it is heard', () => {
  const plain = (s: string): string => s.toLowerCase().replace(/[^\p{L}\d]+/gu, ' ').trim();
  // Who teaches it, for those who say the whole of it.
  const TAUGHT = {
    coat: 'tell.hamish.insult', plate: 'tell.champion.insult', born: 'tell.granny.insult', boot: 'tell.fisher.insult', school: 'tell.nuria.insult',
    door: 'tell.captain.insult', chair: 'lesson.goat2', clock: 'tell.granny.earrings', head: 'lesson.tower2', hat: 'lesson.gull2', string: 'lesson.band2', town: 'lesson.statue'
  } as const;

  it('as it was taught, as it is said on the bridge, and as he wrote it down', () => {
    for (const [lang, lines] of Object.entries(LINES)) {
      for (const [verse, by] of Object.entries(TAUGHT) as [keyof typeof TAUGHT, (typeof TAUGHT)[keyof typeof TAUGHT]][]) {
        expect(plain(lines[by]), `${lang} ${by}`).toContain(plain(lines[`cv.${verse}`]));
        const word = plain(lines[`cv.${verse}`]).split(' ').pop() as string;
        expect(plain(lines[`note.${verse}`]).split(' '), `${lang} note.${verse}`).toContain(word);
      }
      const half = plain(lines['cv.park']).split(' ').slice(-3).join(' ');
      expect(plain(lines['tell.granny.half']), `${lang} the other half`).toContain(half);
    }
  });
});
