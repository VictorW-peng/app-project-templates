import { expect, test, type Page } from '@playwright/test';
import { installAuthApiMock, signIn } from './mock-auth-backend';

const base = (process.env.PUBLIC_PATH ?? '/').replace(/\/?$/, '/');
async function configure(page: Page, localLoginEnabled = false) {
  await page.route('**/runtime-config.json', async (route) => {
    const response = await route.fetch();
    const config = await response.json();
    await route.fulfill({
      response,
      json: { ...config, auth: { ...config.auth, loginMode: 'xinjing', localLoginEnabled } },
    });
  });
}
const landing = {
  pending: '账号待管理员授权',
  denied: '暂无应用访问权限',
  disabled: '账号已被停用',
  error: '无法完成芯境登录核验',
};
test('failed landings never recover the other tab on refresh, history, focus or broadcast', async ({
  page,
  context,
}) => {
  const state = await installAuthApiMock(page, true);
  await page.goto(base + 'app');
  await expect(page.getByText('定位夹具')).toBeVisible();
  const other = await context.newPage();
  await configure(other);
  const calls: string[] = [];
  other.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith(base + 'api/')) calls.push(path);
  });
  for (const [marker, title] of Object.entries(landing)) {
    const response = await other.goto(base + 'login#xj-' + marker);
    if (marker === 'pending') {
      expect(response?.headers()['referrer-policy']).toBe('no-referrer');
      expect(response?.headers()['cache-control']).toBe('no-store');
    }
    await expect(other.getByRole('heading', { name: title })).toBeVisible();
    await expect(other.getByRole('banner')).toHaveCount(0);
    await expect(other.getByLabel('账号', { exact: true })).toHaveCount(0);
    await expect(other.getByRole('link')).toHaveCount(0);
    await other.reload();
    await expect(other.getByText(title)).toBeVisible();
  }
  await other.goBack();
  await expect(other.getByText(landing.disabled)).toBeVisible();
  await other.goForward();
  await other.evaluate(() => {
    window.dispatchEvent(new Event('focus'));
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
  });
  await expect(other.getByText(landing.error)).toBeVisible();
  expect(calls).toEqual([]);
  await page.reload();
  await expect(page.getByText('定位夹具')).toBeVisible();
  expect(state.ledgerCalls).toBeGreaterThan(1);
  const third = await context.newPage();
  await configure(third);
  await third.goto(base + 'app#xj-entered');
  await expect(third.getByText('定位夹具')).toBeVisible();
  await expect(other.getByText(landing.error)).toBeVisible();
  expect(calls).toEqual([]);
});

test('local login must be explicit and failed attempts cannot release the isolated tab', async ({
  page,
}) => {
  const state = await installAuthApiMock(page, true);
  await configure(page, true);
  await page.goto(base + 'login#xj-pending');
  await page.getByText('管理员本地账号登录').click();
  await signIn(page, 'operator', 'invalid-input');
  await expect(page.getByRole('alert')).toBeVisible();
  expect(state.meCalls).toBe(0);
  await expect(page.getByText(landing.pending)).toBeVisible();
  await signIn(page);
  await expect(page.getByText('定位夹具')).toBeVisible();
  expect(new URL(page.url()).hash).toBe('');
  await page.getByRole('button', { name: '用户菜单' }).click();
  await page.getByRole('menuitem', { name: '退出登录' }).click();
  await expect(page.getByText(/已退出本应用当前会话/)).toBeVisible();
});

test('entry success uses me for bound and first-visit members, including a user with no grants', async ({
  page,
}) => {
  const state = await installAuthApiMock(page, true);
  await configure(page);
  await page.goto(base + 'app#xj-entered');
  await expect(page.getByText('定位夹具')).toBeVisible();
  expect(new URL(page.url()).hash).toBe('');
  state.members[0].roles = [];
  await page.goto(base + 'app#xj-entered');
  await expect(page.getByText('暂无业务访问权限')).toBeVisible();
  expect(state.meCalls).toBeGreaterThanOrEqual(2);
});

test('a new entry invalidates the other tab and discards its pending confirmation', async ({
  page,
  context,
}) => {
  await installAuthApiMock(page, true);
  await configure(page, true);
  await page.route('**/api/admin/xinjing/identities**', async (route) => {
    const ids = new URL(route.request().url()).searchParams.getAll('member_ids');
    const rows = ids.map((id) => ({ member_id: Number(id), source: 'local' }));
    await route.fulfill({ json: { code: 200, msg: '', rows, total: rows.length } });
  });
  await page.goto(base + 'admin/members');
  await page.getByRole('button', { name: '停用', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  const other = await context.newPage();
  await enterAsOperator(other);
  for (const tab of [page, other]) {
    await expect(tab.getByRole('banner').getByText('一线操作员')).toBeVisible();
    await expect(tab.getByRole('dialog')).toHaveCount(0);
    await expect(tab.getByRole('table', { name: '成员列表' })).toHaveCount(0);
  }
});

async function enterAsOperator(other: Page) {
  await configure(other);
  await other.route('**/api/xinjing/entry', (route) =>
    route.fulfill({
      status: 303,
      headers: {
        location: base + 'app#xj-entered',
        'set-cookie': 'mock_session=2; Path=' + base + 'api; HttpOnly; SameSite=Lax',
      },
    }),
  );
  await other.goto(base + 'api/xinjing/entry');
}

async function setupMembers(page: Page) {
  const state = await installAuthApiMock(page, true);
  await configure(page, true);
  state.members.push({ ...state.members[1], id: 4, username: 'other' });
  const posts: unknown[] = [];
  const sources: number[][] = [];
  let pending = true;
  await page.route('**/api/admin/xinjing/identities**', async (route) => {
    const req = route.request();
    if (req.method() === 'POST') {
      expect(req.headers()['x-app-client']).toBe('browser');
      const body = req.postDataJSON();
      posts.push(body);
      if (body.sub === 'claimed') pending = false;
      if (
        body.expected_sub === 'mismatch' ||
        body.expected_sub === ' mismatch ' ||
        body.sub === 'claimed'
      )
        return route.fulfill({
          status: 409,
          json: { code: 409, msg: '', errorCode: 'COMMON.CONFLICT' },
        });
      pending = false;
      if (body.display_name) {
        const member = {
          ...state.members[1],
          id: 5,
          username: 'xj-5',
          display_name: body.display_name,
        };
        state.members.push(member);
        return route.fulfill({ json: { code: 200, msg: '', data: member } });
      }
      return route.fulfill({
        json: {
          code: 200,
          msg: '',
          data: state.members.find((member) => member.id === body.member_id),
        },
      });
    }
    const ids = new URL(req.url()).searchParams.getAll('member_ids').map(Number);
    if (ids.length) sources.push(ids);
    const rows = ids.length
      ? ids.map((member_id) => ({
          member_id,
          source: member_id === 1 ? 'both' : member_id === 5 ? 'xinjing' : 'local',
        }))
      : pending
        ? [{ id: 17, subject_hint: 'ab…cd', first_seen_at: '2026-12-26T08:00:00Z' }]
        : [];
    return route.fulfill({ json: { code: 200, msg: '', rows, total: rows.length } });
  });
  return { posts, state, sources };
}
async function members(page: Page) {
  const fixture = await setupMembers(page);
  await page.goto(base + 'admin/members');
  await expect(page.getByText('本地 + 芯境')).toBeVisible();
  expect(fixture.sources[0]).toEqual([1, 2, 3, 4]);
  return fixture;
}

async function holdFirstPage(page: Page, path: string, rows: unknown[]) {
  let resume!: () => void;
  const hold = new Promise<void>((resolve) => {
    resume = resolve;
  });
  let done!: () => void;
  const delivered = new Promise<void>((resolve) => {
    done = resolve;
  });
  const match = (url: URL) =>
    url.pathname === base + 'api/admin/' + path && url.searchParams.has('pageNum');
  const started = page.waitForRequest((req) => match(new URL(req.url())));
  await page.route(
    match,
    async (route) => {
      await hold;
      await route.fulfill({ json: { code: 200, msg: '', rows, total: rows.length } });
      done();
    },
    { times: 1 },
  );
  await page.goto(base + 'admin/members');
  const first = await started;
  return async () => {
    resume();
    await delivered;
    return first;
  };
}

async function fillCreation(page: Page) {
  await page.getByRole('button', { name: /待授权首访/ }).click();
  await page.getByRole('button', { name: '开通为新成员' }).click();
  const dialog = page.getByRole('dialog', { name: '开通为新成员' });
  await dialog.getByLabel('完整主体标识').fill('verified-sub');
  await dialog.getByLabel('显示名', { exact: true }).fill('韩梅');
  await dialog.getByRole('checkbox', { name: /工装查阅员/ }).check();
  return dialog;
}

test('R01 opening a member replaces an unfinished first members request', async ({ page }) => {
  const { state, posts } = await setupMembers(page);
  const release = await holdFirstPage(page, 'members', state.members.slice());
  const dialog = await fillCreation(page);
  await dialog.getByRole('button', { name: '确认开通' }).click();
  await expect(page.getByText(/已开通芯境成员/)).toBeVisible();
  const first = await release();
  await page.getByRole('button', { name: /正式成员/ }).click();
  await expect(page.getByRole('row', { name: /韩梅.*xj-5.*芯境已关联/ })).toBeVisible();
  await expect.poll(() => first.failure()?.errorText).toContain('ABORTED');
  expect(posts).toHaveLength(1);
});

test('R01 a pre-link conflict replaces an unfinished first pending request', async ({ page }) => {
  const { posts } = await setupMembers(page);
  const release = await holdFirstPage(page, 'xinjing/identities', [
    { id: 17, subject_hint: 'ab…cd', first_seen_at: '2026-12-26T08:00:00Z' },
  ]);
  await page.getByRole('button', { name: '预先关联芯境身份' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('完整主体标识').fill('claimed');
  await dialog.getByRole('radio', { name: /@other/ }).check();
  await dialog.getByRole('button', { name: '确认预先关联' }).click();
  await expect(page.getByText(/请重新核实/)).toBeVisible();
  const first = await release();
  await page.getByRole('button', { name: /待授权首访/ }).click();
  await expect(page.getByText('暂无待授权首访记录')).toBeVisible();
  await expect(page.getByText('ab…cd')).toHaveCount(0);
  await expect.poll(() => first.failure()?.errorText).toContain('ABORTED');
  expect(posts).toEqual([{ sub: 'claimed', member_id: 4 }]);
});

test('R01 a delayed members page cannot expose old rows after a switch', async ({
  page,
  context,
}) => {
  const { state, posts, sources } = await setupMembers(page);
  const release = await holdFirstPage(page, 'members', state.members.slice());
  const other = await context.newPage();
  await enterAsOperator(other);
  await expect(page.getByRole('banner').getByText('一线操作员')).toBeVisible();
  const first = await release();
  await expect.poll(() => first.failure()?.errorText).toContain('ABORTED');
  await expect(page.getByRole('table', { name: '成员列表' })).toHaveCount(0);
  await expect(page.getByText('应用管理员', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: '无权访问「成员管理」' })).toBeVisible();
  expect(sources).toHaveLength(0);
  expect(posts).toHaveLength(0);
});

test('R02 escape and close protect the creation draft, switch discards it without writing', async ({
  page,
  context,
}) => {
  const { posts } = await members(page);
  const dialog = await fillCreation(page);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: '继续编辑' })).toBeVisible();
  await page.getByRole('button', { name: '继续编辑' }).click();
  await expect(dialog.getByLabel('完整主体标识')).toHaveValue('verified-sub');
  await expect(dialog.getByLabel('显示名', { exact: true })).toHaveValue('韩梅');
  await expect(dialog.getByRole('checkbox', { name: /工装查阅员/ })).toBeChecked();
  expect(
    await page.evaluate(() =>
      [localStorage, sessionStorage].some((s) => JSON.stringify(s).includes('verified-sub')),
    ),
  ).toBe(false);
  await dialog.getByRole('button', { name: /Close|关闭/ }).click();
  await expect(page.getByRole('button', { name: '放弃修改' })).toBeVisible();
  const other = await context.newPage();
  await enterAsOperator(other);
  await expect(page.getByRole('banner').getByText('一线操作员')).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByLabel('完整主体标识')).toHaveCount(0);
  expect(posts).toHaveLength(0);
});

test('R02 navigation can resume a pre-link draft or discard it without posting', async ({
  page,
}) => {
  const { posts } = await setupMembers(page);
  await page.goto(base + 'app');
  await page.getByRole('button', { name: '用户菜单' }).click();
  await page.getByRole('menuitem', { name: '成员管理' }).click();
  await page.getByRole('button', { name: '预先关联芯境身份' }).click();
  const dialog = page.getByRole('dialog', { name: '预先关联芯境身份' });
  await dialog.getByRole('radio', { name: /@other/ }).check();
  await page.evaluate(() => history.back());
  await expect(page.getByRole('button', { name: '继续编辑' })).toBeVisible();
  await page.getByRole('button', { name: '继续编辑' }).click();
  await expect(dialog.getByRole('radio', { name: /@other/ })).toBeChecked();
  await dialog.getByLabel('完整主体标识').fill('unsubmitted');
  await page.evaluate(() => history.back());
  await page.getByRole('button', { name: '放弃修改' }).click();
  await expect(page.getByText('定位夹具')).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(posts).toHaveLength(0);
});

test('an administrator verifies the precise pending subject and opens a passwordless account', async ({
  page,
}) => {
  const { posts } = await members(page);
  await page.getByRole('button', { name: /待授权首访/ }).click();
  await page.getByText('开通为新成员').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel(/密码/)).toHaveCount(0);
  await expect(dialog.getByRole('checkbox', { name: /管理员/ })).toHaveCount(0);
  await dialog.getByLabel('显示名', { exact: true }).fill('韩梅');
  await dialog.getByRole('checkbox', { name: /工装查阅员/ }).check();
  await dialog.getByLabel('完整主体标识').fill('verified-sub');
  await dialog.getByRole('button', { name: '确认开通' }).dblclick();
  await expect(dialog).toHaveCount(0);
  expect(posts).toEqual([
    { pending_id: 17, expected_sub: 'verified-sub', display_name: '韩梅', role_ids: [4] },
  ]);
  await expect(page.getByText('暂无待授权首访记录')).toBeVisible();
  await page.getByRole('button', { name: /正式成员/ }).click();
  await expect(page.getByRole('row', { name: /韩梅.*xj-5.*芯境已关联/ })).toBeVisible();
  await page.getByRole('link', { name: '返回业务' }).click();
  await expect(page.getByText('定位夹具')).toBeVisible();
  const next = await page.context().newPage();
  await configure(next);
  await next.route('**/api/xinjing/entry', (route) =>
    route.fulfill({
      status: 303,
      headers: {
        location: base + 'app#xj-entered',
        'set-cookie': 'mock_session=5; Path=' + base + 'api; HttpOnly; SameSite=Lax',
      },
    }),
  );
  await next.goto(base + 'api/xinjing/entry');
  await expect(next.getByRole('banner').getByText('韩梅')).toBeVisible();
  await expect(next.getByText('定位夹具')).toBeVisible();
});

test('same-name association requires a choice, cancellation writes nothing and conflict refreshes', async ({
  page,
}) => {
  const { posts, sources } = await members(page);
  await page.getByRole('button', { name: /待授权首访/ }).click();
  const open = page.getByRole('button', { name: '关联已有成员' });
  await open.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('radio')).toHaveCount(2);
  await expect(dialog.getByRole('radio', { checked: true })).toHaveCount(0);
  await dialog.getByLabel('完整主体标识').fill('discard');
  await dialog.getByRole('button', { name: /^取\s*消$/ }).click();
  await page.getByRole('button', { name: '放弃修改' }).click();
  await expect(dialog).toHaveCount(0);
  expect(posts).toHaveLength(0);
  await open.click();
  await expect(dialog.getByLabel('完整主体标识')).toHaveValue('');
  await dialog.getByRole('radio', { name: /@other/ }).check();
  await dialog.getByLabel('完整主体标识').fill('mismatch');
  const beforeConflict = sources.length;
  await dialog.getByRole('button', { name: '确认关联' }).click();
  await expect(page.getByText(/请重新核实/)).toBeVisible();
  await expect.poll(() => sources.length).toBeGreaterThan(beforeConflict);
  await open.click();
  await expect(dialog.getByLabel('完整主体标识')).toHaveValue('');
  await expect(dialog.getByRole('radio', { checked: true })).toHaveCount(0);
  await dialog.getByRole('radio', { name: /@line01/ }).check();
  await dialog.getByLabel('完整主体标识').fill('same-name-sub');
  await dialog.getByRole('button', { name: '确认关联' }).click();
  await expect(dialog).toHaveCount(0);
  expect(posts).toEqual([
    { pending_id: 17, expected_sub: 'mismatch', member_id: 4 },
    { pending_id: 17, expected_sub: 'same-name-sub', member_id: 2 },
  ]);
});

test('pre-link uses sub with an existing target and xj- is reserved for managed IDs', async ({
  page,
}) => {
  const { posts } = await members(page);
  await page.getByText('新建成员').click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('登录账号').fill('xj-special');
  await dialog.getByLabel('显示名').fill('测试成员');
  await dialog.getByText('创建成员').click();
  await expect(dialog.getByText(/xj-.*保留/)).toBeVisible();
  await dialog.getByRole('button', { name: '取消' }).click();
  await page.getByRole('button', { name: '放弃修改' }).click();
  await page.getByRole('button', { name: '预先关联芯境身份' }).click();
  await dialog.getByLabel('完整主体标识').fill('pre-linked');
  await dialog.getByRole('radio', { name: /@other/ }).check();
  await dialog.getByRole('button', { name: '确认预先关联' }).click();
  await expect(dialog).toHaveCount(0);
  expect(posts).toEqual([{ sub: 'pre-linked', member_id: 4 }]);
});

test('subject matching sends the precise pending input without trimming', async ({ page }) => {
  const { posts } = await members(page);
  const dialog = await fillCreation(page);
  await dialog.getByLabel('完整主体标识').fill(' mismatch ');
  await dialog.getByRole('button', { name: '确认开通' }).click();
  await expect(page.getByText(/请重新核实/)).toBeVisible();
  await expect(dialog).toHaveCount(0);
  expect(posts).toEqual([
    { pending_id: 17, expected_sub: ' mismatch ', display_name: '韩梅', role_ids: [4] },
  ]);
});

test('subject limits apply only to pre-link', async ({ page }) => {
  const { posts } = await members(page);
  await page.getByRole('button', { name: '预先关联芯境身份' }).click();
  const dialog = page.getByRole('dialog');
  const input = dialog.getByLabel('完整主体标识');
  await dialog.getByRole('radio', { name: /@other/ }).check();
  const limit = '例'.repeat(341) + 'x';
  for (const invalid of [' example', 'example\u3000', '\u00a0example', limit + 'x']) {
    await input.fill(invalid);
    await dialog.getByRole('button', { name: '确认预先关联' }).click();
    await expect(dialog.getByRole('alert')).toContainText(/首尾空白|1024/);
    await expect(input).toHaveValue(invalid);
    expect(posts).toHaveLength(0);
  }
  await input.fill(limit);
  await dialog.getByRole('button', { name: '确认预先关联' }).click();
  await expect(dialog).toHaveCount(0);
  expect(posts).toEqual([{ sub: limit, member_id: 4 }]);
});

test('ordinary mode keeps a single login form and never asks for identity sources', async ({
  page,
}) => {
  await installAuthApiMock(page);
  const paths: string[] = [];
  page.on('request', (r) => {
    if (new URL(r.url()).pathname.includes('/api/admin/xinjing/')) paths.push(r.method());
  });
  await page.goto(base + 'login');
  await expect(page.getByText(/芯境/)).toHaveCount(0);
  await signIn(page);
  await expect(page.getByText('定位夹具')).toBeVisible();
  await page.goto(base + 'admin/members');
  await expect(page.getByText('一线操作员')).toBeVisible();
  await expect(page.getByText('登录来源')).toHaveCount(0);
  expect(paths).toEqual([]);
});
