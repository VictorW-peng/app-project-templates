import { expect, test, type Page } from '@playwright/test';
import { installAuthApiMock } from './mock-auth-backend';

const base = (process.env.PUBLIC_PATH ?? '/').replace(/\/?$/, '/');
const drawer = process.env.PLAYWRIGHT_AGENT_DRAWER === '1';

test('the business route makes no chat request until the user opens a surface', async ({
  page,
}) => {
  await installAuthApiMock(page, true);
  const calls: string[] = [];
  await page.route('**/api/agent/**', (route) => {
    calls.push(new URL(route.request().url()).pathname);
    return route.abort();
  });
  await page.goto(base + 'app');
  await expect(page.getByText('定位夹具')).toBeVisible();
  if (drawer) await expect(page.getByRole('button', { name: '智能助手' })).toBeVisible();
  expect(calls).toEqual([]);
});

// 仅在初始化器生成侧栏的隔离工程中增加实装用例。基础宿主不导入聊天模块。
if (drawer) {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.route('**/api/agent/sessions', (r) => r.fulfill({ json: [] }));
  });
  const app = {
    viewer_key: 'mock-view',
    model_configured: true,
    name: '助手',
    welcome: '请提问',
    suggestions: [],
    tools: [],
  };
  const viewerChanged = { status: 409, json: { code: 'viewer_changed', detail: '身份更换' } };

  test('unconfigured model leaves the ledger usable and preserves a local draft', async ({
    page,
  }) => {
    await installAuthApiMock(page, true);
    let configured = false;
    let posts = 0;
    const notice = '模型尚未配置，暂时无法发送';
    await page.route('**/api/agent/app', (route) =>
      route.fulfill({ json: { ...app, model_configured: configured } }),
    );
    await page.route('**/api/agent/runs', (route) => {
      posts++;
      return route.fulfill({
        status: 503,
        json: { code: 'model_not_configured', detail: notice },
      });
    });
    await page.goto(base + 'app');
    await expect(page.getByText('定位夹具')).toBeVisible();
    await page.getByRole('button', { name: '智能助手' }).click();
    const box = page.getByRole('textbox', { name: '本轮问题' });
    const send = page.getByRole('button', { name: '发送', exact: true });
    await box.fill('稍后发送');
    await expect(box).toHaveAccessibleDescription(notice);
    await expect(send).toBeDisabled();
    await box.press('Enter');
    expect(posts).toBe(0);
    configured = true;
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect(send).toBeEnabled();
    await send.click();
    await expect(box).toHaveAccessibleDescription(notice);
    await expect(send).toBeDisabled();
    await expect(box).toHaveValue('稍后发送');
    expect(posts).toBe(1);
    await page.keyboard.press('Escape');
    await expect(page.getByText('定位夹具')).toBeVisible();
  });

  async function holdNext(page: Page, url: string) {
    let release!: () => void;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(
      url,
      async (route) => {
        await held;
        await route.fallback();
      },
      { times: 1 },
    );
    return release;
  }

  test('drawer retains the confirmed draft, restores focus and resets a changed viewer', async ({
    page,
  }) => {
    const state = await installAuthApiMock(page, true);
    let changed = false,
      checks = 0;
    await page.route('**/api/agent/app', (r) => {
      checks++;
      expect(r.request().headers()['x-app-client']).toBe('browser');
      if (changed) return r.fulfill(viewerChanged);
      return r.fulfill({ json: app });
    });
    await page.goto(base + 'app');
    const open = page.getByRole('button', { name: '智能助手' });
    await open.focus();
    await page.keyboard.press('Enter');
    const panel = page.getByRole('complementary', { name: '对话助手' });
    await expect(panel).toHaveAttribute('data-ag-theme', 'light');
    expect((await panel.boundingBox())!.y).toBeGreaterThanOrEqual(64);
    const box = page.getByRole('textbox', { name: '本轮问题' });
    await box.fill('本次对话');
    await page.keyboard.press('Escape');
    await expect(open).toBeFocused();
    await expect(box).not.toBeVisible();
    await open.click();
    await expect(box).toHaveValue('本次对话');
    const count = state.meCalls;
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect.poll(() => checks).toBeGreaterThan(1);
    await expect(page.getByText('正在核验登录状态…')).toHaveCount(0);
    await expect(box).toBeVisible();
    await expect(box).toHaveValue('本次对话');
    expect(state.meCalls).toBe(count);
    // 普通聚焦仅由助手核对 viewer；仅当助手报告换人时才触发宿主强制核验。
    changed = true;
    const releaseViewer = await holdNext(page, '**/api/agent/app');
    const before = state.meCalls;
    try {
      const viewerCheck = page.waitForRequest('**/api/agent/app');
      await page.evaluate(() => window.dispatchEvent(new Event('focus')));
      await viewerCheck;
      await expect(page.getByText('正在核验登录状态…')).toHaveCount(0);
      await expect(box).toBeVisible();
      await expect(box).toHaveValue('本次对话');
      expect(state.meCalls).toBe(before);
      releaseViewer();
      await expect.poll(() => state.meCalls).toBe(before + 1);
    } finally {
      releaseViewer();
    }
    await expect(box).toHaveCount(0);
    await expect(open).toBeVisible();
    await expect(open).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByText('定位夹具')).toBeVisible();
  });

  test('viewer change while idle verification is pending triggers a fresh host check', async ({
    page,
  }) => {
    await page.clock.install();
    await installAuthApiMock(page, true);
    await page.route('**/api/agent/app', (route) => route.fulfill({ json: app }));
    await page.goto(base + 'app');
    const open = page.getByRole('button', { name: '智能助手' });
    await open.click();
    const box = page.getByRole('textbox', { name: '本轮问题' });
    await box.fill('本次对话');
    await page.clock.fastForward(5 * 60 * 1000 + 1000);

    // 静默 me 会被换人强制复核取消，直接观察两次请求发出，不等旧响应完成。
    let attempts = 0;
    page.on('request', (request) => {
      if (new URL(request.url()).pathname === base + 'api/auth/me') attempts++;
    });
    const releaseMe = await holdNext(page, '**/api/auth/me');
    await page.route('**/api/agent/app', (route) => route.fulfill(viewerChanged));
    const releaseViewer = await holdNext(page, '**/api/agent/app');
    try {
      await box.press('End');
      await expect.poll(() => attempts).toBe(1);
      await expect(page.getByText('正在核验登录状态…')).toHaveCount(0);
      await expect(box).toBeVisible();
      await expect(box).toHaveValue('本次对话');
      const viewerCheck = page.waitForRequest('**/api/agent/app');
      await page.evaluate(() => window.dispatchEvent(new Event('focus')));
      await viewerCheck;
      releaseViewer();
      await expect.poll(() => attempts).toBe(2);
    } finally {
      releaseViewer();
      releaseMe();
    }
    await expect(open).toHaveAttribute('aria-expanded', 'false');
    await expect(box).toHaveCount(0);
    await expect(page.getByText('定位夹具')).toBeVisible();
  });

  test('a disconnected stream revalidates and resumes with the latest snapshot cursor', async ({
    page,
  }) => {
    await installAuthApiMock(page, true);
    let snapshots = 0;
    const events: string[] = [];
    const cursors: string[] = [];
    await page.route('**/api/agent/app', (r) => {
      events.push('app');
      return r.fulfill({ json: app });
    });
    await page.route('**/api/agent/runs', (r) => {
      expect(r.request().headers()).toMatchObject({
        'x-app-client': 'browser',
        'x-chat-viewer': app.viewer_key,
      });
      return r.fulfill({ status: 202, json: { session_id: 'S1', run_id: 'R1' } });
    });
    await page.route('**/api/agent/sessions/S1', (r) => {
      events.push('snapshot');
      snapshots++;
      return r.fulfill({
        json: {
          session_id: 'S1',
          title: '测试对话',
          updated_at: '2026-12-27',
          active_run_id: 'R1',
          cursor: snapshots === 1 ? 'S1:3' : 'S1:4',
          context_head_run_id: 'R1',
          runs: [
            {
              session_id: 'S1',
              run_id: 'R1',
              input: '查工装',
              answer: snapshots === 1 ? '在用' : '在用工装',
              status: 'running',
              error: null,
              base_run_id: null,
              retry_of_run_id: null,
              tools: [],
            },
          ],
        },
      });
    });
    await page.route('**/api/agent/sessions/S1/events?*', (r) => {
      events.push('stream');
      const headers = r.request().headers();
      expect(headers).toMatchObject({
        'x-chat-viewer': app.viewer_key,
        'x-app-client': 'browser',
        accept: 'text/event-stream',
      });
      cursors.push(headers['last-event-id']);
      if (cursors.length === 1) return r.abort();
      const delta =
        'id: S1:5\nevent: answer.delta\ndata: {"session_id":"S1","run_id":"R1","text":"清单"}\n\n';
      return r.fulfill({ contentType: 'text/event-stream', body: delta + delta });
    });
    await page.goto(base + 'app');
    await page.getByRole('button', { name: '智能助手' }).click();
    await page.getByRole('textbox', { name: '本轮问题' }).fill('查工装');
    await page.getByRole('button', { name: '发送', exact: true }).click();
    await expect(page.locator('.answer')).toHaveText('在用工装清单');
    expect(events.slice(0, 6)).toEqual(['app', 'snapshot', 'stream', 'app', 'snapshot', 'stream']);
    expect(cursors.slice(0, 2)).toEqual(['S1:3', 'S1:4']);
  });
}
