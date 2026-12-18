const { defineConfig, devices } = require('@playwright/test');
module.exports = defineConfig({
  testDir: './tests',
  timeout: 45000,
  fullyParallel: true,
  retries: 1,
  reporter: 'list',
  use: { baseURL: 'https://chdmi1.github.io/slungus-games/', ...devices['Desktop Chrome'], headless: true, trace: 'retain-on-failure', screenshot: 'only-on-failure' }
});
