import { defineConfig } from '@playwright/test';

const port = 4174;
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: './tests',
  outputDir: './test-results/demo',
  testMatch: ['demo.spec.js'],
  workers: 1,
  use: {
    baseURL,
    channel: process.env.HOTEL_TEST_BROWSER || undefined,
  },
  webServer: {
    command: `npx vite preview --mode demo --host 127.0.0.1 --port ${port} --strictPort`,
    url: baseURL,
    reuseExistingServer: false,
  },
});
