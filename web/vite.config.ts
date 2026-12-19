import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@fog-mode/api-types': path.resolve(__dirname, '../packages/api-types/src/index.ts'),
      '@fog-mode/core': path.resolve(__dirname, '../packages/core/src/index.ts'),
      '@fog-mode/sim': path.resolve(__dirname, '../packages/sim/src/index.ts'),
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:4000',
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/api/, ''),
      },
    },
  },
});
