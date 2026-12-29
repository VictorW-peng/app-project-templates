import { expect, test } from '@playwright/test';

import { installAuthApiMock, signIn } from './mock-auth-backend';

test('application prefix survives navigation and refresh', async ({ page }) => {
  await installAuthApiMock(page);
  const base = process.env.PUBLIC_PATH ?? '/';
  const prefix = base.endsWith('/') ? base : `${base}/`;
  const configResponse = page.waitForResponse(
    (response) => new URL(response.url()).pathname === `${prefix}runtime-config.json`,
  );
  await page.goto(`${prefix}app`);
  const headers = (await configResponse).headers();
  expect(headers['content-type']).toContain('application/json');
  expect(headers['x-app-env']).toBe(process.env.APP_ENV ?? 'local');
  expect(headers['x-app-project']).toBe(process.env.PROJECT_ID ?? 'react-frontend-template');
  expect(headers['x-app-service']).toBe('react-frontend');
  await signIn(page);
  await expect(page.getByText('定位夹具')).toBeVisible();
  expect(
    (await page.context().cookies()).some(
      (cookie) => cookie.path === prefix + 'api' && cookie.httpOnly,
    ),
  ).toBe(true);
  await expect(page.getByText('React Frontend Template').first()).toBeVisible();
  await page.reload();
  await expect(page.getByText('定位夹具')).toBeVisible();
  await expect(page.getByText('React Frontend Template').first()).toBeVisible();
  await page.getByRole('button', { name: '用户菜单' }).click();
  await page.getByRole('menuitem', { name: '成员管理' }).click();
  await expect(page.getByText('一线操作员')).toBeVisible();
  expect(new URL(page.url()).pathname).toBe(prefix + 'admin/members');
  await page.getByRole('link', { name: '返回业务' }).click();
  await expect(page.getByText('定位夹具')).toBeVisible();
  expect(new URL(page.url()).pathname).toBe(prefix + 'app');
  await page.goto(`${prefix}app/integrations`);
  await expect(page.getByRole('heading', { name: 'native', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'iframe', exact: true })).toBeVisible();
  expect(new URL(page.url()).pathname).toBe(`${prefix}app/integrations`);
});
