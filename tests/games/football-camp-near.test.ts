/** The camp sweep, aiming at the near post. It is documented in `football-camp-sweep.ts`. */
import { describe, it, expect } from 'vitest';
import { campsBeatingCompetent, CAMP_TIMEOUT } from './football-camp-sweep';

describe('no fixed camp position beats playing football', () => {
  it('finds no spot in the attacking third that out-points a competent player, aiming at the near post', { timeout: CAMP_TIMEOUT }, () => {
    const beat = campsBeatingCompetent('near');
    expect(beat, `camp spots that beat a competent player:\n  ${beat.join('\n  ')}`).toEqual([]);
  });
});
