import { expect, test, type Page } from '@playwright/test';
import { installAuthApiMock, signIn, testPassword } from './mock-auth-backend';

async function menu(page: Page, name: string) {
  await page.getByRole('button', { name: '用户菜单' }).click();
  await page.getByRole('menuitem', { name }).click();
}
test('standalone opens directly on the ledger', async ({ page }) => {
  await installAuthApiMock(page, true);
  await page.goto('/app');
  await expect(page.getByText('React Frontend Template').first()).toBeVisible();
  await expect(page.getByRole('heading', { name: '产线工装台账' })).toBeVisible();
  await expect(page.getByText('定位夹具')).toBeVisible();
  await expect(page.getByRole('link', { name: '平台接入' })).toHaveCount(0);
});

test('integration demo route exposes all adapter states', async ({ page }) => {
  await installAuthApiMock(page, true);
  await page.goto('/app/integrations');
  for (const adapter of ['native', 'iframe']) {
    await expect(page.getByRole('heading', { name: adapter })).toBeVisible();
  }
});

test('dev-only reference examples expose the sample workspace', async ({ page }) => {
  await installAuthApiMock(page, true);
  await page.goto('/app/reference-examples');
  await expect(page.getByText('Ant Design 业务参考样例').first()).toBeVisible();
});

test('wrong password and disabled account stay anonymous, then login survives reopening with a persistent Cookie', async ({
  page,
  browser,
  baseURL,
}) => {
  const state = await installAuthApiMock(page);
  await page.goto('/app');
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.locator('form input')).toHaveCount(2);
  await signIn(page, 'operator', 'invalid-entry');
  await expect(page.getByText('用户名或密码不正确。')).toBeVisible();
  await signIn(page, 'shift02');
  await expect(page.getByText('用户名或密码不正确。')).toBeVisible();
  await signIn(page);
  await expect(page).toHaveURL(/\/app$/);
  await expect(page.getByText('定位夹具')).toBeVisible();
  expect(state.meCalls).toBeGreaterThanOrEqual(2);
  await page.reload();
  await expect(page.getByText('定位夹具')).toBeVisible();
  const storageState = await page.context().storageState();
  expect(storageState.cookies).toMatchObject([{ httpOnly: true, path: '/api', sameSite: 'Lax' }]);
  expect(storageState.cookies[0].expires).toBeGreaterThan(Date.now() / 1000);
  await page.close();
  const context = await browser.newContext({ storageState, baseURL });
  try {
    const reopened = await context.newPage();
    const next = await installAuthApiMock(reopened);
    await reopened.goto('/app');
    await expect(reopened.getByText('定位夹具')).toBeVisible();
    expect(next.meCalls).toBeGreaterThan(0);
  } finally {
    await context.close();
  }
});

test('create, assign, return, switch and deny admin to a business member', async ({ page }) => {
  const state = await installAuthApiMock(page, true);
  await page.goto('/app?shift=1#today');
  await menu(page, '角色与权限');
  await expect(page.getByText('固定权限')).toBeVisible();
  await expect(page.getByRole('button', { name: '保存权限' })).toHaveCount(0);
  await page.getByRole('button', { name: '新建角色' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('角色名称').fill('现场查阅');
  await dialog.getByLabel('角色标识').fill('line-viewer');
  await dialog.getByRole('checkbox', { name: /查看示例业务/ }).check();
  await dialog.getByRole('button', { name: '创建角色' }).click();
  await expect(page.getByRole('heading', { name: '现场查阅' })).toBeVisible();
  await page.getByRole('checkbox', { name: /查看示例业务/ }).uncheck();
  await expect(page.getByText('有未保存的修改')).toBeVisible();
  await page.getByRole('link', { name: '成员管理' }).click();
  await page.getByRole('button', { name: '放弃修改' }).click();
  await expect(page.getByRole('row', { name: /应用管理员/ })).toContainText('受保护');
  await page.getByRole('button', { name: '新建成员' }).click();
  await dialog.getByLabel('登录账号').fill('reader');
  await dialog.getByLabel('显示名').fill('车间查阅员');
  await dialog.getByLabel('初始密码').fill(testPassword);
  await dialog.getByRole('checkbox', { name: /现场查阅/ }).check();
  await dialog.getByRole('button', { name: '创建成员' }).click();
  const row = page.getByRole('row', { name: /车间查阅员/ });
  await expect(row).toContainText('现场查阅');
  await row.getByRole('button', { name: '分配角色' }).click();
  await dialog.getByRole('checkbox', { name: /工装查阅员/ }).check();
  await dialog.getByRole('button', { name: '保存角色' }).click();
  await expect(row).toContainText('工装查阅员');
  for (const action of ['停用', '启用']) {
    await row.getByRole('button', { name: action }).click();
    await page.getByRole('button', { name: '确认' + action }).click();
    await expect(row).toContainText('已' + action);
  }
  const calls = state.meCalls;
  await page.getByRole('link', { name: '返回业务' }).click();
  await expect(page).toHaveURL(/\/app\?shift=1#today$/);
  await expect(page.getByText('定位夹具')).toBeVisible();
  expect(state.meCalls).toBe(calls);
  await menu(page, '退出登录');
  await expect(page).toHaveURL(/\/login$/);
  await signIn(page, 'reader');
  await expect(page.getByText('定位夹具')).toBeVisible();
  await page.getByRole('button', { name: '用户菜单' }).click();
  await expect(page.getByRole('menuitem', { name: '退出登录' })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: '成员管理' })).toHaveCount(0);
  await page.goto('/admin/roles');
  await expect(page.getByText('无权访问「角色与权限」')).toBeVisible();
});

test('server denial, empty data and permission withdrawal on return stay distinct', async ({
  page,
}) => {
  const state = await installAuthApiMock(page, true);
  state.denied = true;
  await page.goto('/app');
  await expect(page.getByText('访问被拒绝')).toBeVisible();
  expect(state.ledgerCalls).toBe(1);
  state.denied = false;
  state.items.length = 0;
  await page.getByRole('button', { name: '重新加载' }).click();
  await expect(page.getByText('暂无工装台账记录')).toBeVisible();
  await menu(page, '成员管理');
  await expect(page.getByText('一线操作员')).toBeVisible();
  state.members[0].roles = [state.roles[1]];
  await page.getByRole('link', { name: '返回业务' }).click();
  await expect(page.getByText('访问被拒绝')).toBeVisible();
  expect(state.ledgerCalls).toBe(3);
  await page.getByRole('button', { name: '重新加载' }).click();
  await expect(page.getByText('暂无业务访问权限')).toBeVisible();
  expect(state.ledgerCalls).toBe(3);
  await menu(page, '成员管理');
  await expect(page.getByRole('link', { name: '角色与权限' })).toHaveCount(0);
  await page.getByRole('button', { name: '新建成员' }).click();
  await expect(page.getByRole('checkbox', { name: /工装查阅员/ })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: /管理员/ })).toHaveCount(0);
});

test('role-only operator saves removal and restores grants without seeing members', async ({
  page,
}) => {
  const state = await installAuthApiMock(page, true);
  state.members[0].roles = [state.roles[2]];
  await page.goto('/admin/roles');
  await page.getByRole('button', { name: /工装查阅员/ }).click();
  await expect(page.getByRole('link', { name: '成员管理' })).toHaveCount(0);
  const toggle = page.getByRole('checkbox', { name: /查看示例业务/ });
  await toggle.uncheck();
  await page.getByRole('button', { name: '保存权限' }).click();
  await page.getByRole('button', { name: '确认清空' }).click();
  await expect(page.getByText(/已保存/)).toBeVisible();
  expect(state.roles[3].permissions).toEqual([]);
  await toggle.check();
  await page.getByRole('button', { name: '保存权限' }).click();
  await expect(page.getByText(/已保存/)).toBeVisible();
  expect(state.roles[3].permissions).toEqual(['business:example:query']);
});

test('failed logout shields data and retry clears both tabs, then both verify a new identity', async ({
  page,
}) => {
  const state = await installAuthApiMock(page, true);
  await page.goto('/app');
  const other = await page.context().newPage();
  await other.goto('/app');
  await expect(other.getByText('定位夹具')).toBeVisible();
  state.failLogout = true;
  await menu(page, '退出登录');
  await expect(page.getByText('尚未确认退出登录')).toBeVisible();
  await expect(page.getByText('定位夹具')).toHaveCount(0);
  state.failLogout = false;
  await page.getByRole('button', { name: '重试退出' }).click();
  for (const tab of [page, other]) await expect(tab).toHaveURL(/\/login$/);
  await signIn(page, 'line01');
  for (const tab of [page, other]) await expect(tab.getByText('一线操作员')).toBeVisible();
});

test('R09 another tab can log out and switch while the failed tab stays masked until me', async ({
  page,
}) => {
  const state = await installAuthApiMock(page, true);
  await page.goto('/app');
  const other = await page.context().newPage();
  await other.goto('/app');
  await expect(other.getByText('定位夹具')).toBeVisible();
  let posts = 0;
  page.context().on('request', (request) => {
    if (request.url().endsWith('/auth/logout')) posts++;
  });
  state.failLogout = true;
  await menu(page, '退出登录');
  await expect(page.getByText('尚未确认退出登录')).toBeVisible();
  await expect(page.getByText('定位夹具')).toHaveCount(0);
  state.failLogout = false;
  state.members[1].roles = [];
  let release!: () => void;
  const hold = new Promise<void>((done) => {
    release = done;
  });
  await page.route('**/api/auth/me', async (route) => {
    await hold;
    await route.fallback();
  });
  await menu(other, '退出登录');
  await signIn(other, 'line01');
  await expect(other.getByText('一线操作员')).toBeVisible();
  await expect(page.getByText('应用管理员')).toHaveCount(0);
  await expect(page.getByText('定位夹具')).toHaveCount(0);
  release();
  for (const tab of [page, other]) {
    await expect(tab.getByText('一线操作员')).toBeVisible();
    await expect(tab.getByText('暂无业务访问权限')).toBeVisible();
    await expect(tab.getByRole('button', { name: '重试退出' })).toHaveCount(0);
  }
  await other.reload();
  await expect(other.getByText('一线操作员')).toBeVisible();
  expect(posts).toBe(2);
});

test('R10 a late ledger denial cannot block the authorized members page', async ({ page }) => {
  const state = await installAuthApiMock(page, true);
  state.members[0].roles = [state.roles[1], state.roles[3]];
  let release!: () => void;
  let done!: () => void;
  const hold = new Promise<void>((resolve) => {
    release = resolve;
  });
  const delivered = new Promise<void>((resolve) => {
    done = resolve;
  });
  const started = page.waitForRequest((req) => req.url().endsWith('/api/business/example'));
  await page.route(
    '**/api/business/example',
    async (route) => {
      await hold;
      await route.fulfill({
        status: 403,
        json: { code: 403, msg: '', errorCode: 'AUTH.FORBIDDEN' },
      });
      done();
    },
    { times: 1 },
  );
  await page.goto('/app');
  await started;
  state.members[0].roles = [state.roles[1]];
  await menu(page, '成员管理');
  await expect(page.getByText('一线操作员')).toBeVisible();
  const calls = state.meCalls;
  release();
  await delivered;
  await page.getByRole('button', { name: '刷新' }).click();
  await expect(page.getByText('一线操作员')).toBeVisible();
  expect(state.meCalls).toBe(calls);
  await expect(page.getByText('访问被拒绝')).toHaveCount(0);
  await expect(page.getByText(/你没有执行此操作的权限/)).toHaveCount(0);
  await expect(page.getByText('定位夹具')).toHaveCount(0);
  await page.getByRole('link', { name: '返回业务' }).click();
  await expect(page.getByText('访问被拒绝')).toBeVisible();
  expect(state.meCalls).toBe(calls + 1);
  await expect(page.getByText('定位夹具')).toHaveCount(0);
  await page.getByRole('button', { name: '重新加载' }).click();
  await expect(page.getByText('暂无业务访问权限')).toBeVisible();
  await expect(page.getByText('定位夹具')).toHaveCount(0);
});

test('R10 a current 403 removes previously visible rows and rechecks the ledger grant', async ({
  page,
}) => {
  const state = await installAuthApiMock(page, true);
  state.members[0].roles = [state.roles[1], state.roles[3]];
  await page.goto('/app');
  await expect(page.getByText('定位夹具')).toBeVisible();
  const calls = state.meCalls;
  state.members[0].roles = [state.roles[1]];
  await page.getByRole('button', { name: '刷新' }).click();
  await expect(page.getByText('访问被拒绝')).toBeVisible();
  await expect(page.getByText('定位夹具')).toHaveCount(0);
  expect(state.meCalls).toBe(calls + 1);
  await menu(page, '成员管理');
  await expect(page.getByText('一线操作员')).toBeVisible();
});

test('a pending ledger response cannot render after switching accounts', async ({ page }) => {
  const state = await installAuthApiMock(page, true);
  let release!: () => void;
  let completed!: () => void;
  const delivered = new Promise<void>((resolve) => {
    completed = resolve;
  });
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  const started = page.waitForRequest((req) => req.url().endsWith('/api/business/example'));
  await page.route(
    '**/api/business/example',
    async (route) => {
      await pending;
      await route.fulfill({
        json: {
          code: 200,
          msg: 'ok',
          data: { items: [{ id: 42, title: '先前账号的工装', description: '旧数据' }] },
        },
      });
      completed();
    },
    { times: 1 },
  );
  await page.goto('/app');
  await started;
  await menu(page, '退出登录');
  await expect(page).toHaveURL(/\/login$/);
  state.members[1].roles = [];
  await signIn(page, 'line01');
  await expect(page.getByText('暂无业务访问权限')).toBeVisible();
  release();
  await delivered;
  await expect(page.getByText('一线操作员')).toBeVisible();
  await expect(page.getByText('先前账号的工装')).toHaveCount(0);
});

test('fixed deadline and failed verification never leave stale business data visible', async ({
  page,
}) => {
  const state = await installAuthApiMock(page, true);
  state.failMe = true;
  await page.clock.install();
  await page.goto('/app');
  await expect(page.getByText('暂时无法核验登录状态')).toBeVisible();
  state.failMe = false;
  await page.getByRole('button', { name: '重新核验' }).click();
  await expect(page.getByText('定位夹具')).toBeVisible();
  await page.clock.fastForward(71 * 3600 * 1000);
  await expect(page.getByText('定位夹具')).toBeVisible();
  await page.clock.fastForward(40 * 60 * 1000);
  await expect(page.getByText('定位夹具')).toBeVisible();
  state.expired = true;
  await page.clock.fastForward(20 * 60 * 1000);
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByText('定位夹具')).toHaveCount(0);
});
