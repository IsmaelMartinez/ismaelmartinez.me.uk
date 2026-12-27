/** The drawn snake must not jump when a step ends and the trail it follows moves on by a cell. */
import { describe, expect, it } from 'vitest';
import { along } from '../../src/games/snake/creature';
import type { Vec } from '../../src/games/snake/logic';

const at = (x: number, y: number): Vec => ({ x, y });
/** Right, down, left, down, right: a turn of each hand at the head and later at the tail. */
const PATH = [at(8, 10), at(9, 10), at(10, 10), at(11, 10), at(11, 11), at(10, 11), at(10, 12), at(11, 12), at(12, 12)];
const LENGTH = 3;

/** The trail during the step that brings the head to `PATH[n]`, head first, with the cell the tail leaves. */
const trailAt = (n: number) => PATH.slice(n - LENGTH, n + 1).reverse();

describe('the snake across a step', () => {
  for (let n = LENGTH; n < PATH.length - 1; n++) {
    it(`keeps every point of its body still as step ${n} hands over to the next`, () => {
      for (let d = 0; d <= LENGTH - 1; d += 0.05) {
        const end = along(trailAt(n), d, 0, LENGTH - 1);
        const start = along(trailAt(n + 1), 1 + d, 1, LENGTH);
        expect(Math.hypot(end.x - start.x, end.y - start.y), `${d.toFixed(2)} cells behind the head`).toBeLessThan(1e-6);
      }
    });
  }

  it('moves the head smoothly through a turn', () => {
    const trail = trailAt(4);
    let last = along(trail, 1, 1, LENGTH);
    for (let k = 1; k <= 40; k++) {
      const head = 1 - k / 40;
      const p = along(trail, head, head, head + LENGTH - 1);
      expect(Math.hypot(p.x - last.x, p.y - last.y)).toBeLessThan(1.2);
      last = p;
    }
  });

  it('still rounds a corner in the middle of the body', () => {
    const p = along([at(12, 11), at(11, 11), at(11, 10), at(10, 10), at(9, 10)], 2, 0, 4);
    expect([p.x, p.y]).not.toEqual([230, 210]);
  });
});
