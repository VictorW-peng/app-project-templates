import { defineConfig } from '@playwright/test';

const port = process.env.PLAYWRIGHT_PORT ?? '18081';
const host = '127.0.0.1';
const baseURL = `http://${host}:${port}`;
const channel = process.env.PLAYWRIGHT_CHANNEL;
const publicPath = process.env.PLAYWRIGHT_PUBLIC_PATH ?? '/';
const preview = process.env.PLAYWRIGHT_SERVE === 'preview';

export default defineConfig({
  testDir: './tests/e2e',
  webServer: {
    command: `${preview ? 'npm run preview' : 'npm run dev'} -- --host ${host} --port ${port} --strictPort`,
    url: `${baseURL}${publicPath}app`,
    env: { PUBLIC_PATH: publicPath },
    reuseExistingServer: false,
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
