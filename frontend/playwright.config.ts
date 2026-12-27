import { defineConfig } from '@playwright/test';
import { PASSKEY } from './e2e/passkey';

const PORT = 4400;
const API_PORT = 4480;
const ci = !!process.env['CI'];

/**
 * End-to-end tests of the site on the real API, which reads the backend's sample of 55 records.
 * They run at a desktop size, in the installed Chrome. The API must be built first: `./mvnw package`.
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
  webServer: [
    {
      command: `java --enable-native-access=ALL-UNNAMED -jar target/bimap-2.0.0.jar --server.port=${API_PORT}`,
      cwd: '../backend',
      url: `http://localhost:${API_PORT}/actuator/health`,
      env: {
        DB_PATH: 'src/test/resources/bimap.db',
        APP_FRONTEND_URL: `http://localhost:${PORT}`,
        OWNER_DOMAIN: 'localhost',
        OWNER_PASSKEYS: PASSKEY.registration,
        JWT_SECRET: '',
        APP_LIMITS_REQUESTS_PER_MINUTE: '100000',
        APP_LIMITS_CLIENT_PER_DAY: '100000',
      },
      reuseExistingServer: !ci,
      timeout: 60_000,
    },
    {
      command: `npx ng serve --configuration pages --port ${PORT} --define "API_URL='http://localhost:${API_PORT}'"`,
      url: `http://localhost:${PORT}`,
      reuseExistingServer: !ci,
      timeout: 180_000,
    },
  ],
});
