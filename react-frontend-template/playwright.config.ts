import { defineConfig } from '@playwright/test';

const port = process.env.PLAYWRIGHT_PORT ?? '18081';
const host = '127.0.0.1';
const baseURL = `http://${host}:${port}`;
const channel = process.env.PLAYWRIGHT_CHANNEL;
const publicPath = process.env.PUBLIC_PATH ?? '/';

export default defineConfig({
  testDir: './tests/e2e',
  webServer: {
    command: `npm run dev -- --host ${host} --port ${port} --strictPort`,
    url: `${baseURL}${publicPath.replace(/\/$/, '')}/app`,
    reuseExistingServer: !process.env.CI,
  },
  use: {
    baseURL,
    viewport: { width: 1440, height: 900 },
    colorScheme: 'light',
    ...(channel ? { channel } : {}),
  },
  expect: {
    toHaveScreenshot: {
      animations: 'disabled',
      maxDiffPixelRatio: 0.01,
    },
  },
  snapshotPathTemplate: '{testDir}/__screenshots__/{arg}{ext}',
});
