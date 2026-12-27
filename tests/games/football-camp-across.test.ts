/** The camp sweep, aiming across goal. It is documented in `football-camp-sweep.ts`. */
import { describe, it, expect } from 'vitest';
import { campsBeatingCompetent, CAMP_TIMEOUT } from './football-camp-sweep';
import { CAMP_AIMS } from './football-policies';

describe('no fixed camp position beats playing football', () => {
  it('finds no spot in the attacking third that out-points a competent player, aiming across goal', { timeout: CAMP_TIMEOUT }, () => {
    const beat = campsBeatingCompetent('across');
    expect(beat, `camp spots that beat a competent player:\n  ${beat.join('\n  ')}`).toEqual([]);
  });

  it('has a file for every aim there is', () => {
    expect(CAMP_AIMS).toEqual(['across', 'near']);
  });
});
