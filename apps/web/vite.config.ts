import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// MoodLab Web — Vite config. JSON data (src/data/*.json) is statically
// imported and bundled at build time; no runtime fetches.
export default defineConfig({
  plugins: [react()],
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ['react', 'react-dom', 'react-router-dom'],
        },
      },
    },
  },
  server: {
    port: 5178,
    strictPort: true,
  },
  preview: {
    port: 4178,
    strictPort: true,
  },
});
