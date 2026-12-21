// Browser tests: `npm run test:e2e` (builds the site first).
// Starts the real server on a throwaway SQLite database.
import { defineConfig, devices } from '@playwright/test';
import os from 'node:os';
import path from 'node:path';

const PORT = 5180;
const dbFile = path.join(os.tmpdir(), `smol-e2e-${Date.now()}.db`);

export const ADMIN = { email: 'owner@example.test', password: 'e2e-admin-password' };

export default defineConfig({
  testDir: './e2e',
  timeout: 45_000,
  expect: { timeout: 8_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'e2e-report' }]],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: 'node server/index.js',
    url: `http://127.0.0.1:${PORT}/api/health`,
    reuseExistingServer: false,
    timeout: 60_000,
    env: {
      PORT: String(PORT),
      SQLITE_PATH: dbFile,
      ADMIN_EMAIL: ADMIN.email,
      ADMIN_PASSWORD: ADMIN.password,
      AUTH_SECRET: 'e2e-secret-long-enough-0123456789',
      NODE_ENV: 'test',
      DB_HOST: '',
      RAZORPAY_KEY_ID: '',
      RAZORPAY_KEY_SECRET: '',
      SHIPROCKET_API_EMAIL: '',
      SHIPROCKET_API_PASSWORD: '',
      SMTP_HOST: '',
    },
  },
});
