import { defineConfig } from 'vitest/config';

// Separate from vite.config.mts, which sets the renderer root for the bundle.
export default defineConfig({
  root: '.',
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    setupFiles: ['tests/setup/jsdom.ts'],
    // The full suite runs many files in parallel; under that load some real-git and DOM tests need more than 5 s (063).
    testTimeout: 15_000,
  },
});
