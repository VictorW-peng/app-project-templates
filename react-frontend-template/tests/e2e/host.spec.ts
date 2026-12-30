import { expect, test, type Page } from '@playwright/test';
import { installAuthApiMock } from './mock-auth-backend';

const base = (process.env.PUBLIC_PATH ?? '/').replace(/\/?$/, '/');
const ledger = 'business:example:query';
const agent = 'business:agent:use';
const idleMs = 5 * 60 * 1000 + 1000;

async function setupRoleDraft(page: Page) {
  const state = await installAuthApiMock(page, true);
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
  return { state, view, use };
}

test('ordinary host keeps the two grants independent, preserves draft on focus and skips return recheck', async ({
  page,
}) => {
  const { state, view, use } = await setupRoleDraft(page);
  await use.check();
  await view.uncheck();
  let reloads = 0;
  page.on('request', (req) => {
    const path = new URL(req.url()).pathname;
    if (
      req.method() === 'GET' &&
      (path === base + 'api/admin/roles' || path === base + 'api/admin/permissions')
    ) {
      reloads++;
    }
  });
  const before = state.meCalls;
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(page.getByText('正在核验登录状态…')).toHaveCount(0);
  await expect(page.getByText('正在加载角色…')).toHaveCount(0);
  await expect(page.getByText('有未保存的修改')).toBeVisible();
  await expect(use).toBeChecked();
  await expect(view).not.toBeChecked();
  expect(state.meCalls).toBe(before);
  expect(reloads).toBe(0);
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
  expect(state.meCalls).toBe(before);
});

test('refuses incomplete catalogs without dropping an existing grant', async ({ page }) => {
  const state = await installAuthApiMock(page, true);
  state.roles[3].permissions.push(agent);
  await page.goto(base + 'admin/roles');
  await page.getByRole('button', { name: /工装查阅员/ }).click();
  await expect(page.getByText(/现有授权与权限目录不一致/)).toBeVisible();
  await expect(page.getByRole('checkbox', { name: /查看示例业务/ })).toBeDisabled();
  await expect(page.getByRole('button', { name: '保存权限' })).toHaveCount(0);
  expect(state.roles[3].permissions).toHaveLength(2);
});

test('idling five minutes does not poll; first click silently checks me before saving', async ({
  page,
}) => {
  await page.clock.install();
  const { state, use } = await setupRoleDraft(page);
  await use.check();
  await expect(page.getByText('有未保存的修改')).toBeVisible();

  let meAttempts = 0;
  let putCalls = 0;
  let reloads = 0;
  page.on('request', (req) => {
    const path = new URL(req.url()).pathname;
    if (path === base + 'api/auth/me') meAttempts++;
    if (req.method() === 'PUT' && path === base + 'api/admin/roles/4/permissions') putCalls++;
    if (
      req.method() === 'GET' &&
      (path === base + 'api/admin/roles' || path === base + 'api/admin/permissions')
    ) {
      reloads++;
    }
  });
  const beforeMe = state.meCalls;
  await page.clock.fastForward(idleMs);
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await page.mouse.move(10, 10);
  await page.mouse.move(80, 80);
  expect(meAttempts).toBe(0);
  expect(state.meCalls).toBe(beforeMe);
  expect(reloads).toBe(0);
  await expect(page.getByText('正在核验登录状态…')).toHaveCount(0);
  await expect(page.getByText('正在加载角色…')).toHaveCount(0);

  let releaseMe!: () => void;
  const holdMe = new Promise<void>((resolve) => {
    releaseMe = resolve;
  });
  await page.route(
    (url) => url.pathname === base + 'api/auth/me',
    async (route) => {
      await holdMe;
      if (!page.isClosed()) await route.fallback();
    },
    { times: 1 },
  );
  try {
    const meStarted = page.waitForRequest(
      (req) => new URL(req.url()).pathname === base + 'api/auth/me',
    );
    await page.getByRole('button', { name: '保存权限' }).click();
    await meStarted;
    await page.keyboard.press('ArrowDown');
    await expect(page.getByText('正在核验登录状态…')).toHaveCount(0);
    await expect(page.getByText('正在加载角色…')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: '角色列表（4）' })).toBeVisible();
    await expect(page.getByText('有未保存的修改')).toBeVisible();
    await expect(use).toBeChecked();
    expect(meAttempts).toBe(1);
    expect(putCalls).toBe(0);

    releaseMe();
    await expect(page.getByText(/已保存/)).toBeVisible();
    expect(meAttempts).toBe(1);
    expect(state.meCalls).toBe(beforeMe + 1);
    expect(putCalls).toBe(1);
    expect(state.roles[3].permissions).toEqual([ledger, agent]);
  } finally {
    releaseMe();
  }
});

test('keyboard submit after five idle minutes blocks cross-identity write and clears draft', async ({
  page,
}) => {
  await page.clock.install();
  const { state, use } = await setupRoleDraft(page);
  await use.check();
  const save = page.getByRole('button', { name: '保存权限' });
  await save.focus();

  let meAttempts = 0;
  let putCalls = 0;
  page.on('request', (req) => {
    const path = new URL(req.url()).pathname;
    if (path === base + 'api/auth/me') meAttempts++;
    if (req.method() === 'PUT' && path === base + 'api/admin/roles/4/permissions') putCalls++;
  });
  await page.clock.fastForward(idleMs);
  await page.context().addCookies([
    {
      name: 'mock_session',
      value: '2',
      domain: '127.0.0.1',
      path: base + 'api',
      httpOnly: true,
      sameSite: 'Lax',
      expires: Math.floor(Date.now() / 1000) + state.expires,
    },
  ]);

  let releaseMe!: () => void;
  const holdMe = new Promise<void>((resolve) => {
    releaseMe = resolve;
  });
  await page.route(
    (url) => url.pathname === base + 'api/auth/me',
    async (route) => {
      await holdMe;
      if (!page.isClosed()) await route.fallback();
    },
    { times: 1 },
  );
  try {
    const meStarted = page.waitForRequest(
      (req) => new URL(req.url()).pathname === base + 'api/auth/me',
    );
    await page.keyboard.press('Enter');
    await meStarted;
    await expect(page.getByText('正在核验登录状态…')).toHaveCount(0);
    await expect(page.getByText('有未保存的修改')).toBeVisible();
    expect(meAttempts).toBe(1);
    expect(putCalls).toBe(0);

    releaseMe();
    await expect(page.getByRole('banner').getByText('一线操作员')).toBeVisible();
    await expect(page.getByText('无权访问「角色与权限」')).toBeVisible();
    await expect(page.getByText('有未保存的修改')).toHaveCount(0);
    expect(putCalls).toBe(0);
    expect(state.roles[3].permissions).toEqual([ledger]);
  } finally {
    releaseMe();
  }
});
