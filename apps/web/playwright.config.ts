import { defineConfig, devices } from '@playwright/test';

// Runs against the built site, because the Content-Security-Policy only exists there.
const ORIGIN = 'http://127.0.0.1:4317';
/** The same site built with a stand-in for Telegram, for walking through the login. */
export const FAKE_ORIGIN = 'http://127.0.0.1:4318';

const serve = (outDir: string, port: number, mode = 'production') =>
  `pnpm exec vite build --mode ${mode} --outDir ${outDir} && ` +
  `pnpm exec vite preview --mode ${mode} --outDir ${outDir} --host 127.0.0.1 --port ${port} --strictPort`;

// These win over .env.local: a test must never be built with the real app keys.
const DUMMY = {
  VITE_TG_API_ID: '1',
  VITE_TG_API_HASH: '0'.repeat(32),
  VITE_SHARE_NUMBERS: '',
  VITE_STATS_ORIGIN: '',
};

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
  webServer: [
    {
      command: serve('dist-e2e', 4317),
      url: ORIGIN,
      reuseExistingServer: false,
      env: DUMMY,
    },
    {
      command: serve('dist-fake', 4318, 'fake'),
      url: FAKE_ORIGIN,
      reuseExistingServer: false,
      env: DUMMY,
    },
  ],
});
