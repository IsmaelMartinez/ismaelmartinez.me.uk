import { describe, expect, it } from 'vitest';
import { createActing } from '../../src/games/casks/acting';
import { flickers } from '../../src/games/casks/angels';
import { portion } from '../../src/games/casks/balloons';
import { dodge, keepOff } from '../../src/games/casks/clear';
import { GRAZES, ROWS } from '../../src/games/casks/hill';
import { fetchPast } from '../../src/games/casks/later';
import { en } from '../../src/games/casks/lines/en';
import { es } from '../../src/games/casks/lines/es';
import { cat } from '../../src/games/casks/lines/cat';
import { OVER } from '../../src/games/casks/places';
import { staged } from './casks-play';

await fetchPast();

describe('Two Casks: pictures', () => {
  it('leaves a halo lit for somebody whose picture stands still', () => {
    expect(flickers(0)).toBe(false);
    const out = Array.from({ length: 6000 }, (_, i) => flickers(i / 60)).filter(Boolean).length / 6000;
    expect(out).toBeGreaterThan(0.01);
    expect(out).toBeLessThan(0.12);
  });

  it('has room between the judges and the goat, and beyond them, for whoever has just crossed', () => {
    const judges = ROWS[1];
    // Half of a sheep, half of him and a little air.
    for (const at of [GRAZES, ...judges]) expect(Math.abs(at - OVER[0]), `${at}`).toBeGreaterThanOrEqual(40);
  });

  it('turns him to the sink, with the cloth in his hand, while the words say that he dries', () => {
    const acting = createActing();
    const story = staged('pub', 'sun', ['bill'], ['towel']);
    const paco = { x: 892, face: -1 as const, walking: false };
    acting({ story, paco, speaking: 'dolors', line: { key: 'glass.loan' }, clock: 1, still: false });
    const dries = acting({ story, paco, speaking: 'title', line: { key: 'glass.dries' }, clock: 4, still: false });
    expect(dries.act).toBe('inspect');
    expect(dries.held).toBe('towel');
    expect(dries.face).toBe(1);
  });

  it('keeps the words of the way down off the people who are standing on one another', () => {
    const story = staged('square', 'wind', ['hat', 'fed', 'down']);
    const off = keepOff(story, 'down.hamish', false, { x: 1214, y: 314 });
    const [x, y, w, h] = dodge([560, 140, 440, 40], off, [500, 0, 640, 360]);
    const tower = { l: 870, r: 980, t: 150, b: 290 };
    expect(x + w <= tower.l || x >= tower.r || y + h <= tower.t || y >= tower.b).toBe(true);
  });

  it('closes and opens the brackets of a line that is told in two, and says when a sentence goes on', () => {
    const under = (n: number) => (s: string) => s.length <= n;
    expect(portion('(He looks at you. Then he looks at your pocket. Then he looks at you.)', under(50))).toEqual(['(He looks at you. Then he looks at your pocket.)', '(Then he looks at you.)']);
    expect(portion('The island is waiting, and so is everybody else on it.', under(30))).toEqual(['The island is waiting…', 'and so is everybody else on it.']);
    expect(portion('Aye.', under(30))).toEqual(['Aye.', '']);
  });

  it('loses no word of any line, however small the balloon', () => {
    const words = (s: string) => s.match(/[\p{L}\p{N}]+/gu)?.join(' ') ?? '';
    for (const lines of [en, es, cat]) for (const text of Object.values(lines)) {
      let [now, rest] = ['', text as string];
      const told: string[] = [];
      for (let i = 0; rest && i < 60; i++) {
        [now, rest] = portion(rest, s => s.length <= 60);
        told.push(now);
      }
      expect(rest).toBe('');
      expect(words(told.join(' '))).toBe(words(text as string));
    }
  });
});
