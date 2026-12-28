import { describe, expect, it } from 'vitest';
import { LINES } from '../../src/games/casks/lines';
import { VERBS } from '../../src/games/casks/story';
import { readingTime, sentence } from '../../src/games/casks/words';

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

it('gives a long line longer than a short one, and never less than a glance', () => {
  expect(readingTime('…')).toBe(1.6);
  expect(readingTime('x'.repeat(120))).toBeGreaterThan(readingTime('x'.repeat(60)));
});
