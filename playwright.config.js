import { defineConfig } from '@playwright/test';

const E2E_API_PORT = 5055;
const BASELINE_PORT = 4175;
const OPTIMISED_PORT = 4176;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 30_000,
  expect: {
    timeout: 8_000,
  },
  reporter: [
    ['list'],
    ['html', { outputFolder: 'playwright-report', open: 'never' }],
    ['json', { outputFile: 'test-results/e2e-results.json' }],
  ],
  use: {
    headless: true,
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    video: 'off',
    viewport: { width: 1280, height: 800 },
  },
  projects: [
    {
      name: 'baseline',
      use: {
        baseURL: `http://127.0.0.1:${BASELINE_PORT}`,
      },
    },
    {
      name: 'optimised',
      use: {
        baseURL: `http://127.0.0.1:${OPTIMISED_PORT}`,
      },
    },
  ],
  webServer: [
    {
      command: 'node e2e/test-server.js',
      url: `http://127.0.0.1:${E2E_API_PORT}/api/health`,
      reuseExistingServer: false,
      timeout: 20_000,
      env: {
        E2E_API_PORT: String(E2E_API_PORT),
        E2E_DATASET_SIZE: '24',
      },
    },
    {
      command: `npx vite preview --mode baseline --host 127.0.0.1 --port ${BASELINE_PORT} --strictPort`,
      url: `http://127.0.0.1:${BASELINE_PORT}`,
      reuseExistingServer: false,
      timeout: 20_000,
      env: {
        VITE_API_PROXY_TARGET: `http://127.0.0.1:${E2E_API_PORT}`,
      },
    },
    {
      command: `npx vite preview --mode optimised --host 127.0.0.1 --port ${OPTIMISED_PORT} --strictPort`,
      url: `http://127.0.0.1:${OPTIMISED_PORT}`,
      reuseExistingServer: false,
      timeout: 20_000,
      env: {
        VITE_API_PROXY_TARGET: `http://127.0.0.1:${E2E_API_PORT}`,
      },
    },
  ],
});
