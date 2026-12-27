/** The caveat to the mashing sweep, documented in `football-mash-sweep.ts`. */
import { describe } from 'vitest';
import { itBoundsInstantReflexes } from './football-mash-sweep';

describe('mashing with no reaction time at all', () => {
  itBoundsInstantReflexes();
});
