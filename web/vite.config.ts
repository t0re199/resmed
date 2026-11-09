import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// The backend port can be changed with BACKEND_PORT (see scripts/dev.sh).
const apiTarget = `http://127.0.0.1:${process.env['BACKEND_PORT'] ?? '8000'}`;

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': apiTarget,
    },
  },
  preview: {
    proxy: {
      '/api': apiTarget,
    },
  },
  build: {
    chunkSizeWarningLimit: 1200,
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
