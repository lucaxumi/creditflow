import { defineConfig } from '@playwright/test';

// End-to-end run against an application that is already up, on a disposable database.
export default defineConfig({
  testDir: 'e2e',
  timeout: 180_000,
  expect: { timeout: 10_000 },
  reporter: [['list']],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://127.0.0.1:8080',
    actionTimeout: 10_000,
    trace: 'retain-on-failure',
    ...(process.env.CHROMIUM_PATH
      ? {
          launchOptions: {
            executablePath: process.env.CHROMIUM_PATH,
            args: ['--no-sandbox', '--no-zygote', '--single-process'],
          },
        }
      : {}),
  },
});
