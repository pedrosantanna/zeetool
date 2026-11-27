import { defineConfig, devices } from '@playwright/test'
import { CHROMIUM_ARGS } from './e2e/helpers/chromium'

// Each spec starts its own `zee-tool dev` server through e2e/helpers/workspace.ts, so there is no webServer block.

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: 'list',
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        // ZEE_CHROMIUM_PATH lets a developer point at an already installed Chromium instead of
        // downloading the build Playwright pins; CI leaves it unset and uses `playwright install`.
        launchOptions: { args: CHROMIUM_ARGS, executablePath: process.env.ZEE_CHROMIUM_PATH || undefined },
      },
    },
  ],
})
