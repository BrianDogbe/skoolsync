import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      // Works on every Node version (import.meta.dirname needs Node 20.11+).
      '@': path.dirname(fileURLToPath(import.meta.url)),
    },
  },
});
