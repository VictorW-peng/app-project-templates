import { expect, test } from '@playwright/test';

import { installPlatformApiMock, loginAsAdmin } from './mock-platform-backend';

test.beforeEach(async ({ page }) => {
  await installPlatformApiMock(page);
});

test('unauthenticated users are redirected to the login page', async ({ page }) => {
  await page.goto('/app/system/users');

  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('heading', { name: '欢迎登录' })).toBeVisible();
});

test('platform super administrator can use every retained management module', async ({ page }) => {
  await loginAsAdmin(page);

  await expect(page.getByRole('heading', { name: '用户管理', level: 1 })).toBeVisible();
  await expect(page.getByRole('cell', { name: '系统管理员', exact: true })).toBeVisible();

  const modules = [
    ['角色管理', '角色管理', '超级管理员'],
    ['菜单管理', '菜单权限', '系统管理'],
    ['部门管理', '部门管理', '平台管理部'],
    ['字典管理', '字典管理', '用户性别'],
    ['参数设置', '参数设置', '账号初始密码修改提醒'],
    ['操作日志', '操作日志', '用户管理'],
    ['登录日志', '登录日志', '登录成功'],
  ] as const;

  for (const [linkName, headingName, expectedText] of modules) {
    await page.getByRole('link', { name: linkName }).click();
    await expect(page.getByRole('heading', { name: headingName, level: 1 })).toBeVisible();
    await expect(page.getByText(expectedText, { exact: true }).first()).toBeVisible();
  }
});

test('dictionary type selection loads dictionary data', async ({ page }) => {
  await loginAsAdmin(page);
  await page.getByRole('link', { name: '字典管理' }).click();
  await page.getByRole('row', { name: /用户性别/ }).getByRole('link').click();

  await expect(page.getByRole('heading', { name: '字典数据', level: 1 })).toBeVisible();
  await expect(page.getByRole('region', { name: '用户性别 · 字典数据列表' })).toBeVisible();
  await expect(page.getByRole('cell', { name: '男', exact: true })).toBeVisible();
});
