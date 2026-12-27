/** The other half of the mashing sweep, documented in `football-mash-sweep.ts`. */
import { describe } from 'vitest';
import { itBeatsEveryMasher } from './football-mash-sweep';

describe('skill beats mashing, at the same reaction', () => {
  itBeatsEveryMasher(1);
});
