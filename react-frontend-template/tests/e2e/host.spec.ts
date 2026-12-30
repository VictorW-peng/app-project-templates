import { expect, test } from '@playwright/test';
import { installAuthApiMock } from './mock-auth-backend';

const base = (process.env.PUBLIC_PATH ?? '/').replace(/\/?$/, '/');
test('ordinary host keeps the two grants independent and retains a confirmed role draft', async ({
  page,
}) => {
  const state = await installAuthApiMock(page, true);
  const ledger = 'business:example:query';
  const agent = 'business:agent:use';
  await page.route('**/api/admin/permissions', (route) =>
    route.fulfill({
      json: {
        code: 200,
        msg: 'ok',
        data: [
          { code: ledger, label: '查看示例业务' },
          { code: agent, label: '使用助手' },
        ],
      },
    }),
  );
  await page.goto(base + 'admin/roles');
  await page.getByRole('button', { name: /工装查阅员/ }).click();
  const view = page.getByRole('checkbox', { name: /查看示例业务/ });
  const use = page.getByRole('checkbox', { name: /使用助手/ });
  await use.check();
  await view.uncheck();
  const before = state.meCalls;
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect.poll(() => state.meCalls).toBeGreaterThan(before);
  await expect(page.getByText('有未保存的修改')).toBeVisible();
  await expect(use).toBeChecked();
  await expect(view).not.toBeChecked();
  await page.getByRole('button', { name: '保存权限' }).click();
  await expect(page.getByText(/已保存/)).toBeVisible();
  expect(state.roles[3].permissions).toEqual([agent]);
  await view.check();
  await use.uncheck();
  await page.getByRole('button', { name: '保存权限' }).click();
  await expect(page.getByText(/已保存/)).toBeVisible();
  expect(state.roles[3].permissions).toEqual([ledger]);
  await page.getByRole('link', { name: '返回业务' }).click();
  await expect(page.getByText('定位夹具')).toBeVisible();
});

test('refuses incomplete catalogs without dropping an existing grant', async ({ page }) => {
  const state = await installAuthApiMock(page, true);
  state.roles[3].permissions.push('business:agent:use');
  await page.goto(base + 'admin/roles');
  await page.getByRole('button', { name: /工装查阅员/ }).click();
  await expect(page.getByText(/现有授权与权限目录不一致/)).toBeVisible();
  await expect(page.getByRole('checkbox', { name: /查看示例业务/ })).toBeDisabled();
  await expect(page.getByRole('button', { name: '保存权限' })).toHaveCount(0);
  expect(state.roles[3].permissions).toHaveLength(2);
});

for (const mode of ['focus', 'return'] as const) {
  test(`reuses confirmed roles cache after ${mode} revalidation and refreshes in background`, async ({
    page,
  }) => {
    const state = await installAuthApiMock(page, true);
    const permissions = [{ code: 'business:example:query', label: '查看示例业务' }];
    await page.route(
      (url) => url.pathname === base + 'api/admin/permissions',
      (route) => route.fulfill({ json: { code: 200, msg: 'ok', data: permissions } }),
    );
    await page.goto(base + 'admin/roles');
    await page.getByRole('button', { name: /工装查阅员/ }).click();
    await expect(page.getByRole('checkbox', { name: /查看示例业务/ })).toBeChecked();

    let release!: () => void;
    const hold = new Promise<void>((resolve) => {
      release = resolve;
    });
    const slowPaths = [base + 'api/admin/roles', base + 'api/admin/permissions'];
    await page.route(
      (url) => slowPaths.includes(url.pathname),
      async (route) => {
        if (route.request().method() !== 'GET') return route.fallback();
        await hold;
        if (!page.isClosed()) await route.fallback();
      },
    );
    const beforeMe = state.meCalls;
    try {
      state.roles.push({
        id: 5,
        name: '质检审计员',
        key: 'qa-auditor',
        permissions: ['business:example:query'],
        read_only: false,
      });
      permissions.push({ code: 'business:agent:use', label: '使用助手' });

      const slowStarted = Promise.all(
        slowPaths.map((path) =>
          page.waitForRequest(
            (req) => req.method() === 'GET' && new URL(req.url()).pathname === path,
          ),
        ),
      );
      if (mode === 'focus') {
        await page.evaluate(() => window.dispatchEvent(new Event('focus')));
        await expect.poll(() => state.meCalls).toBe(beforeMe + 1);
      } else {
        await page.getByRole('link', { name: '返回业务' }).click();
        await expect.poll(() => state.meCalls).toBe(beforeMe + 1);
        await expect(page.getByText('定位夹具')).toBeVisible();
        await page.getByRole('button', { name: '用户菜单' }).click();
        await page.getByRole('menuitem', { name: '角色与权限' }).click();
      }
      await slowStarted;

      await expect(page.getByText('正在加载角色…')).toHaveCount(0);
      await expect(page.getByRole('heading', { name: '角色列表（4）' })).toBeVisible();
      await expect(page.getByRole('button', { name: /质检审计员/ })).toHaveCount(0);
      if (mode === 'return') await page.getByRole('button', { name: /工装查阅员/ }).click();
      await expect(page.getByRole('checkbox', { name: /查看示例业务/ })).toBeChecked();
      await expect(page.getByRole('checkbox', { name: /使用助手/ })).toHaveCount(0);

      release();
      await expect(page.getByRole('heading', { name: '角色列表（5）' })).toBeVisible();
      await expect(page.getByRole('button', { name: /质检审计员/ })).toBeVisible();
      await expect(page.getByRole('checkbox', { name: /使用助手/ })).toBeVisible();
      await expect(page.getByText('正在加载角色…')).toHaveCount(0);
    } finally {
      release();
    }
  });
}
