import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    // Whole races are played here, and a busy machine is no fault in them.
    testTimeout: 60000,
  },
});
