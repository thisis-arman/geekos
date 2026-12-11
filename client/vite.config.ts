/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

// In development the app runs on :5200 and forwards /api to the API on :4200, so the
// browser sees one origin exactly as in production (cookies stay first-party).
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: {
    port: 5200,
    strictPort: true,
    proxy: { '/api': 'http://localhost:4200' },
  },
  build: { sourcemap: true },
  test: {
    environment: 'jsdom',
    setupFiles: './tests/setup.ts',
  },
});
