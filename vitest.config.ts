import { defineConfig } from 'vitest/config';
import Balanced from './tests/balance.ts';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    sequence: { sequencer: Balanced },
    // Whole races are played here, and a busy machine is no fault in them.
    testTimeout: 60000,
  },
});
