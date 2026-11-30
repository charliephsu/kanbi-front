import { defineConfig, devices } from '@playwright/test'
import { FAKE_API_KEY } from './test/fake-kanbi/constants'

// Not Quasar's default 9000, so a dev server you already have running (talking
// to your real API) is never mistaken for this one.
const PORT = 9321
const BASE_URL = `http://localhost:${PORT}`

export default defineConfig({
  testDir: 'e2e',
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'list' : [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `quasar dev --port ${PORT}`,
    url: BASE_URL,
    // Always a fresh server with the fake's key, never one already running.
    reuseExistingServer: false,
    timeout: 120_000,
    // The shell wins over `.env`, so the app sends the key the fake accepts.
    // Every API request is answered by the fake (see e2e/fixtures.ts).
    env: { API_KEY: FAKE_API_KEY },
  },
})
