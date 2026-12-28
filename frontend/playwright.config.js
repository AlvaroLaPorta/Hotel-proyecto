import { defineConfig } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const port = 5101;
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: './tests',
  outputDir: './test-results/browser',
  testMatch: ['reception.spec.js', 'inicio.spec.js', 'clientes.spec.js', 'companion.spec.js'],
  workers: 1,
  use: {
    baseURL,
    channel: process.env.HOTEL_TEST_BROWSER || undefined,
  },
  webServer: {
    command: 'node tests/serve-test.js',
    cwd: fileURLToPath(new URL('../', import.meta.url)),
    env: { HOTEL_PORT: String(port) },
    url: `${baseURL}/api/health`,
  },
});
