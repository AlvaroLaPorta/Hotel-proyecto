import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  outputDir: './test-results/electron',
  testMatch: 'electron.spec.js',
  timeout: 45_000,
});
