import { expect, test } from '@playwright/test';

import { installAuthApiMock } from './mock-auth-backend';

test('standalone route loads the home page', async ({ page }) => {
  await page.goto('/app');

  await expect(page.getByText('React Frontend Template').first()).toBeVisible();
  await expect(page.getByRole('link', { name: '平台接入' })).toBeVisible();
});

test('integration demo route exposes all adapter states', async ({ page }) => {
  await page.goto('/app/integrations');

  for (const adapter of ['native', 'iframe']) {
    await expect(page.getByRole('heading', { name: adapter })).toBeVisible();
  }
});

test('dev-only reference examples expose the sample workspace', async ({ page }) => {
  await page.goto('/app/reference-examples');

  await expect(page.getByText('Ant Design 业务参考样例').first()).toBeVisible();
});

test('login succeeds against the auth contract and lands on the home page', async ({ page }) => {
  await installAuthApiMock(page);
  await page.goto('/login');

  await page.getByRole('textbox', { name: '账号' }).fill('admin');
  await page.getByRole('textbox', { name: '密码' }).fill('admin-password-1');
  await page.getByRole('button', { name: /登\s*录/ }).click();

  await expect(page).toHaveURL(/\/app$/);
  await expect(page.getByText('管理员').first()).toBeVisible();
});

test('wrong credentials surface a stable error message', async ({ page }) => {
  await installAuthApiMock(page);
  await page.goto('/login');

  await page.getByRole('textbox', { name: '账号' }).fill('admin');
  await page.getByRole('textbox', { name: '密码' }).fill('wrong-password-1');
  await page.getByRole('button', { name: /登\s*录/ }).click();

  await expect(page.getByText('用户名或密码不正确。')).toBeVisible();
});

test('logout returns the user to the login page', async ({ page }) => {
  await installAuthApiMock(page);
  await page.goto('/login');
  await page.getByRole('textbox', { name: '账号' }).fill('admin');
  await page.getByRole('textbox', { name: '密码' }).fill('admin-password-1');
  await page.getByRole('button', { name: /登\s*录/ }).click();
  await expect(page).toHaveURL(/\/app$/);

  await page.getByRole('button', { name: '用户菜单' }).click();
  await page.getByRole('menuitem', { name: '退出登录' }).click();

  await expect(page).toHaveURL(/\/login$/);
});