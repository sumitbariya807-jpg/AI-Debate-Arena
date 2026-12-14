// Runs against an already-running stack (docker compose up -d --wait).
//   cd e2e && npm install && npx playwright install chromium && npm test
// APP_URL / API_URL override the defaults.
import { defineConfig, devices } from '@playwright/test';

export const APP_URL = process.env.APP_URL || 'http://localhost:5173';
export const API_URL = process.env.API_URL || 'http://localhost:3001';

export default defineConfig({
  testDir: './tests',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1, // tests share the dev database; keep them sequential
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['line'], ['junit', { outputFile: 'results.xml' }], ['html', { open: 'never' }]] : [['list'], ['html', { open: 'never' }]],
  globalSetup: './global-setup.js',
  globalTeardown: './global-teardown.js',
  use: {
    baseURL: APP_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    // Animations make timing flaky; the app respects reduced motion
    reducedMotion: 'reduce',
    // Proctored pages need a camera and microphone: use Chromium's fake devices
    permissions: ['camera', 'microphone'],
    launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] },
  },
  // PW_CHANNEL=msedge (or chrome) uses an installed browser instead of the
  // one `npx playwright install chromium` downloads.
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], channel: process.env.PW_CHANNEL || undefined }, testIgnore: /mobile\.spec/ },
    { name: 'mobile', use: { ...devices['Pixel 7'], channel: process.env.PW_CHANNEL || undefined }, testMatch: /mobile\.spec/ },
  ],
});
