import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * MoodLab Web — Vite config. JSON data (src/data/*.json) is statically
 * imported and bundled at build time; no runtime fetches.
 *
 * PUBLIC_BASE_PATH steuert das Deploy-Subpath (GitHub Pages): fuer die
 * Auslieferung unter https://<user>.github.io/figura/moodlab/ muss der
 * Build mit `PUBLIC_BASE_PATH=/figura/moodlab/` laufen. Dieser `base` ist
 * die EINE Stelle fuer Asset-Pfade (index.html + JS/CSS-Ausgaben), und
 * `src/main.tsx` leitet das Router-Basename daraus ab (gleiche Quelle).
 */
const publicBasePath = process.env.PUBLIC_BASE_PATH ?? '/';

export default defineConfig({
  // Normalize: leading + trailing slash, e.g. 'figura/moodlab' -> '/figura/moodlab/'
  base: publicBasePath === '/' ? '/' : `/${publicBasePath.replace(/^\/+|\/+$/g, '')}/`,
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
