import { defineConfig } from '@playwright/test';

const PORT = 4400;
const ci = !!process.env['CI'];

/**
 * End-to-end tests against the browser-only demo, at a desktop size, in the installed
 * Chrome. Outside services are replaced by fixtures in e2e/fixtures.ts.
 */
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: ci,
  retries: ci ? 1 : 0,
  reporter: ci ? [['github'], ['list']] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    channel: 'chrome',
    viewport: { width: 1440, height: 900 },
    reducedMotion: 'reduce',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: `npx ng serve --configuration demo --port ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !ci,
    timeout: 180_000,
  },
});
