import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'tests/browser',
  testMatch: '**/*.pw.ts',
  workers: 1,
  use: {
    channel: 'chrome',
    launchOptions: { args: ['--enable-gpu'] },
    baseURL: 'http://localhost:3100',
  },
  webServer: {
    command: 'npm run start -- -p 3100',
    url: 'http://localhost:3100',
    reuseExistingServer: true,
  },
})
