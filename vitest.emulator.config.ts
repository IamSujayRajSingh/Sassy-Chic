import { defineConfig } from 'vitest/config';

/** Tests that need the Firebase Emulator Suite (Java 21 + firebase-tools). Run via npm run test:rules / test:integration. */
export default defineConfig({
  test: {
    include: ['tests/security/**/*.test.ts', 'tests/integration/**/*.test.ts'],
    environment: 'node',
    testTimeout: 30_000,
    fileParallelism: false,
  },
});
