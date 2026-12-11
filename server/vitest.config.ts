import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    globalSetup: './tests/globalSetup.ts',
    setupFiles: './tests/setup.ts',
    // Each file gets its own database, so files can run in parallel safely.
    hookTimeout: 60_000,
    testTimeout: 20_000,
  },
});
