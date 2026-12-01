import { defineConfig } from 'vitest/config';

// Separate from vite.config.mts, which sets the renderer root for the bundle.
export default defineConfig({
  root: '.',
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
