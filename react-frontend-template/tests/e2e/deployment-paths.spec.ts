import { expect, test } from '@playwright/test';

test('application prefix survives navigation and refresh', async ({ page }) => {
  const base = process.env.PUBLIC_PATH ?? '/';
  const prefix = base.endsWith('/') ? base : `${base}/`;
  const configResponse = page.waitForResponse((response) =>
    new URL(response.url()).pathname === `${prefix}runtime-config.json`);
  await page.goto(`${prefix}app`);
  expect((await configResponse).headers()['content-type']).toContain('application/json');
  await expect(page.getByText('React Frontend Template').first()).toBeVisible();
  await page.reload();
  await expect(page.getByText('React Frontend Template').first()).toBeVisible();
  await page.goto(`${prefix}app/integrations`);
  await expect(page.getByRole('heading', { name: 'native', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'iframe', exact: true })).toBeVisible();
  expect(new URL(page.url()).pathname).toBe(`${prefix}app/integrations`);
});
