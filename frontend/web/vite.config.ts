import path from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const root = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig(({ command }) => ({
  plugins: [react()],
  resolve:
    command === 'serve'
      ? {
          alias: {
            '@safe-path/shared': path.resolve(root, '../../packages/shared/src/index.ts'),
            '@safe-path/content': path.resolve(root, '../../packages/content/src/index.ts'),
            '@safe-path/nlp': path.resolve(root, '../../packages/nlp/src/index.ts'),
            '@safe-path/portal': path.resolve(root, '../../frontend/portal/src/index.ts'),
            '@safe-path/ui': path.resolve(root, '../../packages/ui/src/index.ts'),
          },
        }
      : {
          alias: {
            '@safe-path/portal': path.resolve(root, '../../frontend/portal/src/index.ts'),
            '@safe-path/ui': path.resolve(root, '../../packages/ui/src/index.ts'),
          },
        },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3001',
        changeOrigin: false,
      },
    },
  },
  build: {
    rollupOptions: {
      output: {
        entryFileNames: 'assets/e-[hash].js',
        chunkFileNames: 'assets/c-[hash].js',
        assetFileNames: 'assets/a-[hash][extname]',
      },
    },
  },
}));
