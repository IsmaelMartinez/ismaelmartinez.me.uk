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
 * this one never was: on 600 pairs it read -0.035 +- 0.014, and -0.042 +- 0.023
 * with the kick-off as it used to be. The loss that turns this red, some 0.07,
 * is the one that turned the old one red.
 *
 * Six hundred were too few in their turn: with a standard error of 0.023 they
 * read -0.067 for opponents that 1,800 pairs of the same sequence put at -0.03.
 * It is 1,200 now, for much the same work, because four matches in five or
 * more have no cross in them, and there the control is the same match over again.
 */
import { expect, it } from 'vitest';
import { competent, competentWithout } from './football-policies';
import { DIFFICULTIES, ladderDiff, ladderSe, pairedLine, pairedUnless, playMatch } from './football-paired';

const PAIRS = 1200;
/** Points over the four rungs together that a man may lose by crossing. */
const MARGIN = 0.1;

// Played as the file loads, like the other sweeps, since it takes longer than one test may.
const rows = DIFFICULTIES.map(d => pairedUnless(i => i.b, competent, () => competentWithout('crosses'), d, PAIRS));

it('only leaves out controls that would have been the same match', () => {
  let left = 0;
  for (let i = 0; i < 60; i++) {
    let lofted = false;
    const policy = competent();
    const watched = playMatch((m, dt) => {
      const input = policy(m, dt);
      if (input.b) lofted = true;
      return input;
    }, 0.65, 1 + i * 7919).match;
    if (lofted) continue;
    left++;
    const control = playMatch(competentWithout('crosses'), 0.65, 1 + i * 7919).match;
    expect(control.log).toEqual(watched.log);
  }
  expect(left).toBeGreaterThan(20);
});

it('never makes crosses a net loss', () => {
  const ladder = ladderDiff(rows);
  const se = ladderSe(rows);
  expect(
    ladder - 2 * se,
    `crosses over the ladder = ${ladder.toFixed(3)} +- ${se.toFixed(3)} | ${pairedLine(rows)}`
  ).toBeGreaterThan(-MARGIN);
});
