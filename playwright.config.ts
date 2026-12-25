import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'tests',
  testMatch: '*.spec.ts',
  timeout: 60_000,
  retries: process.env.CI ? 1 : 0,
  reporter: 'line',
  projects: [
    {
      name: 'chrome',
      use: { ...devices['Desktop Chrome'], ...(process.env.CHROME ? { launchOptions: { executablePath: process.env.CHROME } } : {}) },
    },
    // Safari cannot be given an invented microphone, so it only runs the tests that type.
    { name: 'safari', use: devices['Desktop Safari'], testMatch: 'page.spec.ts' },
  ],
  webServer: [
    { command: 'npx vite --port 5174 --strictPort --bypass-lock', url: 'http://localhost:5174/' },
    { command: 'npx vite --port 5175 --strictPort --bypass-lock', url: 'http://localhost:5175/', env: { RECOLO_INVENTED: '1' } },
  ],
});
