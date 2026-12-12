import { defineConfig } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const port = 5101;
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: './tests',
  outputDir: './test-results/browser',
  testMatch: 'reception.spec.js',
  use: {
    baseURL,
    channel: process.env.HOTEL_TEST_BROWSER || undefined,
  },
  webServer: {
    command: `${process.platform === 'win32' ? 'python' : 'python3'} -m tests.serve_test`,
    cwd: fileURLToPath(new URL('../', import.meta.url)),
    env: { FLASK_PORT: String(port), HOTEL_ELECTRON_TOKEN: '' },
    url: `${baseURL}/api/health`,
  },
});
