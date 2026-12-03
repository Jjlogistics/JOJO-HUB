import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  testMatch: /.*\.spec\.ts/,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  reporter: 'html',
  use: {
    baseURL: 'http://localhost:5173',
    browserName: 'chromium',
    headless: true,
    viewport: { width: 1280, height: 720 },
    ignoreHTTPSErrors: true,
    actionTimeout: 10000,
    navigationTimeout: 30000,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: [
    {
      command: 'cmd /c "cd ../backend && node src/index.js"',
      port: 5000,
      // The backend is a long-lived local service: reusing an already running
      // instance is safer than failing the run or terminating a process that
      // may belong to the developer. Opt out with REUSE_BACKEND=false when a
      // clean instance is required.
      reuseExistingServer: process.env.REUSE_BACKEND !== 'false',
      timeout: 120000,
    },
    {
      command: 'cmd /c "npx vite"',
      port: 5173,
      reuseExistingServer: process.env.REUSE_FRONTEND !== 'false',
      timeout: 120000,
    },
  ],
})
