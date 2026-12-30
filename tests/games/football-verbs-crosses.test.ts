/**
 * Crossing against a control that is identical except that it never crosses,
 * which is `football-verbs.test.ts`'s question about the verb whose effect is
 * the smallest of the three.
 *
 * It is a **non-inferiority** assertion: nobody may be punished for crossing.
 * The bound is two standard errors below zero on the ladder sum. A man who
 * crosses 0.16 times a match moves that sum by a hundredth or two, so 200 pairs
 * a rung, which is what this had until 2026-12-30, put it anywhere: they read
 * -0.070 +- 0.035 for a line-up at the kick-off that 800 other pairs a rung put
 * at -0.006, against -0.020 for the one before it.
 */
import { expect, it } from 'vitest';
import { competentWithout } from './football-policies';
import { DIFFICULTIES, ladderDiff, ladderSe, pairedAgainst, pairedLine } from './football-paired';

const PAIRS = 600;

// Played as the file loads, like the other sweeps, since it takes longer than one test may.
const rows = DIFFICULTIES.map(d => pairedAgainst('competent', () => competentWithout('crosses'), d, PAIRS));

it('never makes crosses a net loss', () => {
  const ladder = ladderDiff(rows);
  const se = ladderSe(rows);
  expect(
    ladder + 2 * se,
    `crosses over the ladder = ${ladder.toFixed(3)} +- ${se.toFixed(3)} | ${pairedLine(rows)}`
  ).toBeGreaterThan(0);
});
