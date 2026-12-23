import { expect, test } from '@playwright/test';

import project from '../../project.json' with { type: 'json' };
import { installPlatformApiMock, loginAsAdmin } from './mock-platform-backend';

const publicPath = process.env.PLAYWRIGHT_PUBLIC_PATH ?? '/aiapp/orders/';
test.skip(!process.env.PLAYWRIGHT_PUBLIC_PATH, 'Run with PLAYWRIGHT_PUBLIC_PATH=/aiapp/orders/');

test('subpath supports login, navigation, refresh and same-origin API isolation', async ({ page }) => {
  const rootApiRequests: string[] = [];
  const pageErrors: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname.startsWith('/api/')) rootApiRequests.push(request.url());
  });
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await installPlatformApiMock(page, publicPath);
  await page.goto(`${publicPath}app/system/users`);
  await expect(page).toHaveURL(new RegExp(`${publicPath}login$`));
  await expect(page).toHaveTitle(project.name);
  const favicon = await page.locator('link[rel="icon"]').getAttribute('href');
  expect(favicon).toBe(`${publicPath}favicon.svg`);
  const asset = await page.request.get(favicon!);
  expect(asset.ok()).toBe(true);
  expect(asset.headers()['content-type']).toContain('image/svg+xml');

  await loginAsAdmin(page, publicPath);
  await expect(page.getByRole('heading', { name: '用户管理', level: 1 })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('cell', { name: '系统管理员', exact: true })).toBeVisible();
  await page.getByRole('link', { name: '角色管理' }).click();
  await expect(page).toHaveURL(new RegExp(`${publicPath}app/system/roles$`));
  await expect(page.getByRole('heading', { name: '角色管理', level: 1 })).toBeVisible();
  await page.getByRole('button', { name: '用户菜单' }).click();
  await page.getByRole('menuitem', { name: '退出登录' }).click();
  await expect(page).toHaveURL(new RegExp(`${publicPath}login$`));
  await page.reload();
  await expect(page.getByRole('heading', { name: '欢迎登录' })).toBeVisible();
  expect(rootApiRequests).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test('subpath uploads and downloads use the authenticated API client', async ({ page }) => {
  await installPlatformApiMock(page, publicPath);
  await page.route(`**${publicPath}api/system/user/export*`, async (route) => {
    expect(route.request().method()).toBe('POST');
    expect(route.request().headers().authorization).toBe('Bearer e2e-token');
    await route.fulfill({ contentType: 'application/octet-stream', body: 'mock-export' });
  });
  await page.route(`**${publicPath}api/system/user/importData*`, async (route) => {
    expect(route.request().method()).toBe('POST');
    expect(route.request().headers().authorization).toBe('Bearer e2e-token');
    expect(route.request().headers()['content-type']).toContain('multipart/form-data');
    await route.fulfill({ json: { code: 200, msg: '导入成功' } });
  });
  await loginAsAdmin(page, publicPath);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: /导出$/ }).click();
  expect((await download).suggestedFilename()).toMatch(/\.xlsx$/);
  await page.getByLabel('选择用户导入文件').setInputFiles({
    name: 'users.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: Buffer.from('mock-upload'),
  });
  await expect(page.getByText('用户已导入', { exact: true })).toBeVisible();
});
