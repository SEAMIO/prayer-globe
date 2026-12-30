import { defineConfig } from '@playwright/test'

const baseURL = 'http://127.0.0.1:4341'
export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.e2e.ts',
  use: {
    baseURL,
    viewport: { width: 1366, height: 768 },
    locale: 'en-GB',
    timezoneId: 'America/Los_Angeles',
    channel: process.env.BROWSER_CHANNEL,
    launchOptions: { args: ['--enable-unsafe-swiftshader'] },
  },
  projects: [
    { name: 'Arabic default', testMatch: '**/arabic.e2e.ts' },
    {
      name: 'English preference',
      testIgnore: '**/arabic.e2e.ts',
      use: {
        storageState: {
          cookies: [],
          origins: [{ origin: baseURL, localStorage: [{ name: 'prayer-globe-language', value: 'en' }] }],
        },
      },
    },
  ],
  webServer: { command: 'npm run preview -- --host 127.0.0.1 --port 4341 --strictPort', url: baseURL },
})
