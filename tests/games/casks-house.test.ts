import { describe, expect, it } from 'vitest';
import { fetchPast } from '../../src/games/casks/later';
import { dogWords, givesAt } from '../../src/games/casks/dinner';
import { heightOf } from '../../src/games/casks/helpings';
import { CHAIR, headIn, seated, spotIn, W, WIDTH } from '../../src/games/casks/places';
import { cameraIn, mouthOf } from '../../src/games/casks/render';
import { createStory, type Story } from '../../src/games/casks/story';

// What is past the bridge comes by itself in the game, and has to be here for this.
await fetchPast();

const house = (more: Partial<Story> = {}): Story => ({ ...createStory(), place: 'house', ...more });
const [x, y] = CHAIR;

describe('Two Casks: the house', () => {
  it('has him sit down for everything there is to do at the table', () => {
    for (const spot of ['avia', 'soup', 'ferran', 'dog'] as const) {
      const [sx, sy] = spotIn(house(), spot)!.stand;
      expect(seated(house(), { x: sx, y: sy }), spot).toBe(true);
    }
    expect(seated(house({ asked: ['avia.table'] }), { x, y })).toBe(false);
    expect(seated(house(), { x: x + 40, y })).toBe(false);
  });

  it('has the table and everybody at it in one picture, and the kitchen in another', () => {
    const camera = cameraIn(house(), { x, y });
    for (const who of ['avia', 'ferran', 'dog'] as const) {
      const at = headIn(house(), who)![0];
      expect(at - camera, who).toBeGreaterThan(40);
      expect(W - (at - camera), who).toBeGreaterThan(40);
    }
    const settled = house({ asked: ['avia.table'] });
    expect(cameraIn(settled, { x: 990, y: 324 })).toBe(WIDTH.house - W);
  });

  it('brings every helping up nearer to his hat than the one before', () => {
    const heights = [1, 2, 3, 4].map(heightOf);
    expect(heights).toEqual([...heights].sort((a, b) => a - b));
    expect(new Set(heights).size).toBe(4);
  });

  it('has the words come out of whoever says them, wherever they have got to', () => {
    const s = house({ asked: ['avia.table'] });
    for (const line of ['sink.cloth', 'sink.icecream', 'sink.glass'] as const) expect(mouthOf('avia', s, { x: 990, y: 324 }, false, 760, line).x).toBe(givesAt(line, { x: 990 })!.x);
    expect(dogWords(house(), { x: 176 }).x).toBeLessThan(dogWords(house(), { x }).x);
  });
});
