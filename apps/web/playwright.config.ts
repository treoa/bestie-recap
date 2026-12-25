import { defineConfig, devices } from '@playwright/test';

// Runs against the built site, because the Content-Security-Policy only exists there.
const ORIGIN = 'http://127.0.0.1:4317';

const phones = { chromium: devices['Pixel 7'], webkit: devices['iPhone 14'] };
const sizes = [
  { width: 360, height: 800 },
  { width: 390, height: 844 },
];

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  reporter: [['list']],
  use: {
    baseURL: ORIGIN,
    // Far from the demo chat's zone, so a date that leans on the reader's clock shows up.
    timezoneId: 'America/Los_Angeles',
    locale: 'en-US',
    acceptDownloads: true,
  },
  projects: Object.entries(phones).flatMap(([engine, phone]) =>
    sizes.map((viewport) => ({
      name: `${engine}-${viewport.width}x${viewport.height}`,
      use: { ...phone, viewport },
    })),
  ),
  webServer: {
    command: 'pnpm exec vite preview --host 127.0.0.1 --port 4317 --strictPort',
    url: ORIGIN,
    reuseExistingServer: false,
  },
});
