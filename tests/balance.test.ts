import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SECONDS, deal, weigh } from './balance';

const FILES = [...Object.keys(SECONDS), ...Array.from({ length: 80 }, (_, i) => `tests/light-${i}.test.ts`)];
const weight = (hand: string[]) => hand.reduce((sum, file) => sum + weigh(file), 0);

describe('the deal of test files across shards', () => {
  it('gives every file to exactly one shard, however many there are', () => {
    for (const count of [1, 2, 3, 5, 6, 9]) {
      expect(deal(FILES, count).flat().sort(), `${count} shards`).toEqual([...FILES].sort());
    }
  });

  it('deals the same hands whatever order the files arrive in, since each shard deals for itself', () => {
    expect(deal([...FILES].reverse(), 6)).toEqual(deal(FILES, 6));
  });

  it('leaves no shard with more than the heaviest file or a fair share and a bit', () => {
    const fair = weight(FILES) / 6;
    const heaviest = Math.max(...FILES.map(weigh));
    for (const hand of deal(FILES, 6)) expect(weight(hand)).toBeLessThanOrEqual(Math.max(heaviest, fair * 1.2));
  });

  it('names only files that exist', () => {
    for (const file of Object.keys(SECONDS)) expect(existsSync(file), file).toBe(true);
  });
});
