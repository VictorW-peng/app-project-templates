import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

import { installAuthApiMock } from './mock-auth-backend';

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

for (const route of ['/login', '/app', '/admin/members', '/admin/roles', '/app/integrations']) {
  test(`${route} has no serious accessibility violations`, async ({ page }) => {
    await installAuthApiMock(page, route !== '/login');
    await page.goto(route);
    await expect(page.getByRole('heading').first()).toBeVisible();
    if (route === '/app' || route === '/admin/members')
      await expect(page.getByRole('table')).toBeVisible();
    if (route === '/admin/roles') await expect(page.getByText('固定权限')).toBeVisible();
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();

    expect(
      results.violations.filter((violation) =>
        ['serious', 'critical'].includes(violation.impact ?? ''),
      ),
    ).toEqual([]);
  });
}

test('user menu supports keyboard focus and opens with Enter', async ({ page }) => {
  await installAuthApiMock(page, true);
  await page.goto('/app');
  const header = page.getByRole('banner');
  const trigger = header.getByRole('button', { name: '用户菜单' });
  await expect(trigger).toBeVisible();
  if (process.env.PLAYWRIGHT_AGENT_DRAWER === '1')
    await expect(header.getByRole('button', { name: '智能助手' })).toBeVisible();
  // 普通宿主首个 Tab 到用户菜单。派生入口排在它之前，每一步都应能用键盘到达。
  const controls = header.getByRole('link').or(header.getByRole('button'));
  for (const control of await controls.all()) {
    await page.keyboard.press('Tab');
    await expect(control).toBeFocused();
  }
  await expect(trigger).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('menuitem', { name: '成员管理' })).toBeVisible();
});

for (const [label, width, height] of [
  ['desktop', 1440, 900],
  ['narrow', 390, 844],
] as const) {
  test(label + ' login and authenticated views fit the viewport', async ({ page }) => {
    await page.setViewportSize({ width, height });
    await installAuthApiMock(page);
    for (const [name, route, ready] of [
      ['login', '/login', '使用本地工作账号登录'],
      ['ledger', '/app', '定位夹具'],
      ['members', '/admin/members', '一线操作员'],
      ['roles', '/admin/roles', '固定权限'],
    ]) {
      if (name === 'ledger')
        await page.context().addCookies([
          {
            name: 'mock_session',
            value: '1',
            domain: '127.0.0.1',
            path: '/api',
            httpOnly: true,
            sameSite: 'Lax',
          },
        ]);
      await page.goto(route);
      await expect(page.getByText(ready, { exact: true })).toBeVisible();
      const frame = page.locator('.shell-layout,.login-shell');
      expect(await frame.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
      if (process.env.REACT_PREVIEW === '1')
        await page.screenshot({
          path: '../.scratch/foundation-local/react-preview/' + name + '-' + label + '.png',
          animations: 'disabled',
        });
    }
  });
}

// 视觉截图基线（application-shell.png / reference-examples.png）待新壳人工确认后，
// 通过 npm run test:e2e:update-snapshots 重建；重建前不进行视觉对比。
