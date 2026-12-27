import { defineConfig } from 'vitest/config';
import Balanced from './tests/balance.ts';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    sequence: { sequencer: Balanced },
  },
});
