import { defineConfig } from '@playwright/test';

/**
 * Playwright-Konfiguration fuer die Mission-2-Szenarien A-H.
 * Startet die GEBAUTE Web-App (vite preview auf apps/web/dist) — die Tests
 * laufen also gegen den echten Produktions-Bundle, nicht gegen den Dev-Server.
 */
export default defineConfig({
  testDir: './specs',
  timeout: 120_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:4173',
    acceptDownloads: true,
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'pnpm --dir ../../apps/web run preview --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
