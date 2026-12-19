import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  resolve: {
    alias: {
      '@fog-mode/api-types': path.resolve(__dirname, 'packages/api-types/src/index.ts'),
      '@fog-mode/core': path.resolve(__dirname, 'packages/core/src/index.ts'),
      '@fog-mode/adapters': path.resolve(__dirname, 'packages/adapters/src/index.ts'),
      '@fog-mode/sim': path.resolve(__dirname, 'packages/sim/src/index.ts'),
      '@fog-mode/shared': path.resolve(__dirname, 'services/shared/src/index.ts'),
    },
  },
  test: {
    globals: true,
    environment: 'node',
    include: [
      'packages/*/src/**/*.test.ts',
      'packages/*/tests/**/*.test.ts',
      'services/*/src/**/*.test.ts',
      'infra/test/**/*.test.ts',
      'tests/**/*.test.ts',
    ],
    exclude: ['**/node_modules/**', '**/dist/**', 'web/**'],
    testTimeout: 30000,
  },
});
