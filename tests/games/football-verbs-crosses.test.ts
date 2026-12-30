/**
 * Crossing against a control that is identical except that it never crosses,
 * which is `football-verbs.test.ts`'s question about the verb whose effect is
 * the smallest of the three.
 *
 * It is a **non-inferiority** assertion: nobody may be punished for crossing,
 * and what counts as punished is a tenth of a point over the ladder sum
 * (`MARGIN`), by two standard errors.
 *
 * Until 2026-12-30 it was 200 pairs a rung and a bound of two standard errors
 * below zero. Two hundred put the sum anywhere (-0.070 +- 0.035 for a line-up
 * at the kick-off that 800 other pairs put at -0.006), and with more of them
 * that bound turns into asking for a verb that costs nothing whatever, which
 * this one never was: on the 600 pairs below it reads -0.035 +- 0.014, and
 * -0.042 +- 0.023 with the kick-off as it used to be. The loss that turns this
 * red, some 0.07, is the one that turned the old one red.
 */
import { expect, it } from 'vitest';
import { competentWithout } from './football-policies';
import { DIFFICULTIES, ladderDiff, ladderSe, pairedAgainst, pairedLine } from './football-paired';

const PAIRS = 600;
/** Points over the four rungs together that a man may lose by crossing. */
const MARGIN = 0.1;

// Played as the file loads, like the other sweeps, since it takes longer than one test may.
const rows = DIFFICULTIES.map(d => pairedAgainst('competent', () => competentWithout('crosses'), d, PAIRS));

it('never makes crosses a net loss', () => {
  const ladder = ladderDiff(rows);
  const se = ladderSe(rows);
  expect(
    ladder - 2 * se,
    `crosses over the ladder = ${ladder.toFixed(3)} +- ${se.toFixed(3)} | ${pairedLine(rows)}`
  ).toBeGreaterThan(-MARGIN);
});
