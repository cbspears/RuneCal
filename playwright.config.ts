import { defineConfig } from '@playwright/test'
import { existsSync } from 'node:fs'

export default defineConfig({
  testDir: './tests',
  testMatch: /\.spec\.ts$/,
  fullyParallel: true,
  workers: 3,
  reporter: 'list',
  timeout: 35_000,
  use: {
    browserName: 'chromium',
    channel: existsSync('/usr/bin/google-chrome') ? 'chrome' : undefined,
    viewport: { width: 1440, height: 950 },
    timezoneId: 'America/New_York',
    reducedMotion: 'reduce',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
})
