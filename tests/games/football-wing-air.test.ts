/**
 * The wing cross against 7.4's air-goals ceiling, down both flanks. The sweeps
 * and why they are several files are documented in `football-wing-sweep.ts`; this
 * part scans and confirms on matches of its own, so it waits for neither flank.
 */
import { describe, it, expect } from 'vitest';
import { airGoalsOverCeiling, AIR_FINALISTS } from './football-wing-sweep';

describe('the wing cross stays under the ceiling on goals out of the air', () => {
  /**
   * 7.4's air-goals ceiling, on the station each flank's own scan nominated
   * rather than on one a human pinned (issue #273, finding 4). Why the scan
   * needs its own depth to nominate at all, and why the confirm is the only
   * number the ceiling ever sees, are at `airGoalsOverCeiling`.
   */
  it('keeps the left flank under the air-goals ceiling', { timeout: 2700000 }, () => {
    const verdict = airGoalsOverCeiling(-1);
    expect(verdict.measured.length, 'stations confirmed').toBe(AIR_FINALISTS);
    expect(
      verdict.over,
      `left-flank stations over 7.4's air-goals ceiling:\n  ${verdict.measured.join('\n  ')}`
    ).toEqual([]);
  });

  it('keeps the right flank under the air-goals ceiling', { timeout: 2700000 }, () => {
    const verdict = airGoalsOverCeiling(1);
    expect(verdict.measured.length, 'stations confirmed').toBe(AIR_FINALISTS);
    expect(
      verdict.over,
      `right-flank stations over 7.4's air-goals ceiling:\n  ${verdict.measured.join('\n  ')}`
    ).toEqual([]);
  });
});
