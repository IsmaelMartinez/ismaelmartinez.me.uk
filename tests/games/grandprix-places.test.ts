import { describe, expect, it } from 'vitest';
import { createPlaces } from '../../src/games/grandprix/places';

/** Plays a list of [seconds, place] and gives every light of the figure, up or down. */
function play(from: number, list: [number, number][]): number[] {
  const p = createPlaces(from);
  const lit: number[] = [];
  let t = 10;
  for (const [last, n] of list) for (const end = t + last; t < end; t += 0.05) {
    const moved = p.look(t, n);
    if (moved) lit.push(moved);
  }
  return lit;
}

describe('the figure of the place', () => {
  it('lights up for a place that lasts, and not for a corner side by side', () => {
    expect(play(14, [[1, 13], [1, 14], [1, 13]])).toEqual([1, -1, 1]);
    expect(play(14, [[0.3, 13], [0.3, 14], [0.3, 13], [2, 14]])).toEqual([]);
  });
  it('starts afresh from a place that is known already', () => {
    const p = createPlaces(9);
    p.settle(4);
    expect(p.look(20, 4)).toBe(0);
  });
});
