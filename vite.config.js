import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // three.js alone is ~600 kB; this is a single-page static app
  build: { chunkSizeWarningLimit: 1500 },
});
