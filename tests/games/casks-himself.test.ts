import { describe, expect, it } from 'vitest';
import { bodyOf, onHimself } from '../../src/games/casks/himself';
import { CHAIR, spotIn } from '../../src/games/casks/places';
import { handle, visible } from '../../src/games/casks/story';
import { LATE, staged } from './casks-play';

const him = { x: 300, y: 320 };
const middle = { x: 300, y: 270 };

describe('Two Casks: something used on himself', () => {
  it('is used on him when he is pressed, and not when it is the ground beside him', () => {
    expect(onHimself(middle, bodyOf(him), null, null)).toBe(true);
    expect(onHimself({ x: 340, y: 270 }, bodyOf(him), null, null)).toBe(false);
    expect(onHimself({ x: 300, y: 200 }, bodyOf(him), null, null)).toBe(false);
    expect(onHimself({ x: 300, y: 200 }, bodyOf(him, 40), null, null)).toBe(true);
  });

  it('leaves alone what he is standing before, if it is small or is what he came for', () => {
    expect(onHimself(middle, bodyOf(him), { spot: 'sky', box: [0, 0, 640, 300] }, null)).toBe(true);
    expect(onHimself(middle, bodyOf(him), { spot: 'sea', box: [0, 200, 640, 100] }, null)).toBe(true);
    expect(onHimself(middle, bodyOf(him), { spot: 'sea', box: [0, 200, 640, 100] }, 'sea')).toBe(false);
    expect(onHimself(middle, bodyOf(him), { spot: 'thistle', box: [290, 250, 30, 40] }, null)).toBe(false);
  });

  it('has nothing over him at the table, whoever he has just been talking to, and eats', () => {
    const s = staged('house', 'sun', LATE.filter(f => f !== 'washed' && f !== 'against'), ['plate']);
    const at = { x: CHAIR[0], y: CHAIR[1] - 40 };
    for (const spot of visible(s)) {
      const [x, y, w, h] = spotIn(s, spot).box;
      const over = at.x >= x && at.x <= x + w && at.y >= y && at.y <= y + h;
      expect(over, spot).toBe(false);
    }
    expect(onHimself(at, bodyOf({ x: CHAIR[0], y: CHAIR[1] }), null, 'avia')).toBe(true);
    expect(handle(s, 'use', 'plate').some(b => 'line' in b && b.line === 'plate.good')).toBe(true);
  });
});
