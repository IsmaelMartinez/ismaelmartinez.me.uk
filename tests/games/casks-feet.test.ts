import { describe, expect, it } from 'vitest';
import type { Foot } from '../../src/games/casks/figure';
import { CYCLE, cycleFor, footFor, TROT } from '../../src/games/casks/paco';

const GRADES = Array.from({ length: TROT + 1 }, (_, run) => run);

/** Where each foot comes down on the road, over one cycle taken in small pieces: a list for every contact. */
function contacts(foot: (u: number) => Foot, cycle: number): number[][] {
  const all: number[][] = [[]];
  for (let n = 0; n < 1000; n++) {
    const f = foot(n / 1000);
    // Two place units to a pixel of the drawing.
    if (!f.up) all.at(-1)!.push((n / 1000) * cycle + 2 * f.x);
    else if (all.at(-1)!.length) all.push([]);
  }
  return all.filter(c => c.length);
}

describe('Paco on his feet', () => {
  it.each(GRADES)('leaves the planted foot where it is, %i grades into a trot', run => {
    for (const contact of contacts(u => footFor(u, run), cycleFor(run))) expect(Math.max(...contact) - Math.min(...contact)).toBeLessThan(0.01);
  });

  it('walks by the same measure as everybody who draws him walking', () => {
    expect(cycleFor(0)).toBe(CYCLE);
  });

  it('has both feet off the ground at a trot, and never at a walk', () => {
    const flying = (run: number) => Array.from({ length: 100 }, (_, n) => !!footFor(n / 100, run).up && !!footFor(n / 100 + 0.5, run).up).filter(Boolean).length;
    expect(flying(0)).toBe(0);
    expect(flying(TROT)).toBeGreaterThan(30);
  });

  it('goes from one grade to the next without a jump as a foot comes down', () => {
    for (const run of GRADES.slice(1)) for (const u of [0, 0.5]) {
      const [a, b] = [footFor(u, run - 1), footFor(u, run)];
      expect(Math.hypot(a.x - b.x, a.up - b.up)).toBeLessThan(4);
    }
  });
});
