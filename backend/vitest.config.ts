import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const rootDir = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      '@safe-path/shared': resolve(rootDir, '../packages/shared/src/index.ts'),
    },
  },
  test: {
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 20_000,
  },
});
