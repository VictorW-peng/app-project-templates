import { expect, test } from '@playwright/test';

test('standalone route loads home page', async ({ page }) => {
  await page.goto('/app');

  await expect(page.getByText('Python React Template').first()).toBeVisible();
  await expect(page.getByText(/standalone/i)).toBeVisible();
});

test('integration demo route exposes all adapter states', async ({ page }) => {
  await page.goto('/app/integrations');

  for (const adapter of ['native', 'iframe']) {
    await expect(page.getByRole('heading', { name: adapter })).toBeVisible();
  }
});

test('local reference examples expose the golden CRUD flow', async ({ page }) => {
  await page.goto('/app/reference-examples');

  await expect(page.getByRole('heading', { name: 'Ant Design 业务参考样例' })).toBeVisible();
  await expect(page.getByText('人员在岗监控')).toBeVisible();

  await page.getByPlaceholder('搜索应用名称、负责人').fill('合同');
  await page.getByRole('button', { name: /查询/ }).click();
  await expect(page.getByText('合同风险识别')).toBeVisible();
  await expect(page.getByText('人员在岗监控')).toBeHidden();

  await page.getByRole('button', { name: /重\s*置/ }).click();
  await page.getByRole('button', { name: /新增应用/ }).click();
  const formDialog = page.getByRole('dialog', { name: '新增应用' });
  await page.getByLabel('应用名称').fill('安全巡检助手');
  await page.getByLabel('负责人').fill('测试人员');
  await formDialog.getByRole('button', { name: /取\s*消/ }).click();
  await expect(page.getByText('放弃未保存的修改？')).toBeVisible();
  await page.getByRole('button', { name: '继续编辑' }).click();
  await expect(page.getByLabel('应用名称')).toHaveValue('安全巡检助手');
  await formDialog.getByRole('button', { name: /保\s*存/ }).click();

  const createdRow = page.getByRole('row').filter({ hasText: '安全巡检助手' });
  await expect(createdRow).toBeVisible();
  await createdRow.getByRole('button', { name: /删除/ }).click();
  await page.getByRole('tooltip').getByRole('button', { name: /删\s*除/ }).click();
  await expect(page.getByText('“安全巡检助手”已删除。')).toBeVisible();
  await expect(createdRow).toBeHidden();
});

test('manifest is available for third-party platforms', async ({ request }) => {
  const response = await request.get('/integration/manifest.json');
  const manifest = await response.json();

  expect(response.ok()).toBe(true);
  expect(manifest.entry.embedUrl).toBe('/embed');
  expect(manifest.capabilities.supportsPostMessage).toBe(true);
});

test('real contract reference calls the FastAPI runtime-state endpoint', async ({ page }) => {
  await page.route('**/api/demo/states?*', async (route) => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        items: [
          {
            id: 7,
            component: 'scheduler',
            status: 'ready',
            version: 2,
            created_at: '2026-08-09T00:00:00Z',
            updated_at: '2026-08-09T01:00:00Z',
            created_by: 'SYSTEM',
            updated_by: 'SYSTEM',
          },
        ],
        limit: 10,
        next_cursor: null,
        has_more: false,
      }),
    });
  });
  await page.goto('/app/reference-examples');
  await page.getByRole('tab', { name: '真实 FastAPI 契约' }).click();

  await expect(page.getByText('scheduler')).toBeVisible();
  await expect(page.getByRole('button', { name: '新增运行状态' })).toBeEnabled();
});

test('embed route can be hosted in a third-party iframe and emits lifecycle messages', async ({
  page,
  baseURL,
}) => {
  await page.goto('/app');
  await page.setContent(`
    <script>
      window.messages = [];
      window.addEventListener('message', event => window.messages.push(event.data));
    </script>
    <iframe src="${baseURL}/embed" title="Embedded app"></iframe>
  `);

  await expect(page.frameLocator('iframe').getByText('Python React Template')).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(() =>
        ((window as unknown as { messages: Array<{ type: string }> }).messages ?? []).map(
          (message) => message.type,
        ),
      ),
    )
    .toContain('app:ready');
  await expect
    .poll(() =>
      page.evaluate(() =>
        ((window as unknown as { messages: Array<{ type: string }> }).messages ?? []).map(
          (message) => message.type,
        ),
      ),
    )
    .toContain('app:resize');
});

test('embed route accepts trusted platform messages and rejects untrusted origins', async ({
  page,
  baseURL,
}) => {
  await page.goto('/embed');

  await page.evaluate(() => {
    window.dispatchEvent(
      new MessageEvent('message', {
        origin: 'https://evil.example',
        data: {
          type: 'platform:init',
          payload: { theme: 'dark', context: { tenantId: 'evil' }, token: 'evil-token' },
        },
      }),
    );
  });
  await expect(page.getByText(/theme: light/i)).toBeVisible();
  await expect(page.getByText(/tenant: none/i)).toBeVisible();

  await page.evaluate((origin: string) => {
    window.dispatchEvent(
      new MessageEvent('message', {
        origin,
        data: {
          type: 'platform:init',
          payload: { theme: 'dark', context: { tenantId: 'tenant-1' }, token: 'trusted-token' },
        },
      }),
    );
  }, baseURL!);

  await expect(page.getByText(/theme: dark/i)).toBeVisible();
  await expect(page.getByText(/tenant: tenant-1/i)).toBeVisible();

  const storage = await page.evaluate(() => ({
    local: localStorage.getItem('token'),
    session: sessionStorage.getItem('token'),
    cookie: document.cookie,
    url: window.location.href,
  }));

  expect(storage.local).toBeNull();
  expect(storage.session).toBeNull();
  expect(storage.cookie).not.toContain('trusted-token');
  expect(storage.url).not.toContain('trusted-token');
});

test('embed route ignores token-like query parameters', async ({ page }) => {
  await page.goto('/embed?token=secret-token&access_token=secret-token');

  const storage = await page.evaluate(() => ({
    local: localStorage.getItem('token'),
    session: sessionStorage.getItem('token'),
    cookie: document.cookie,
    url: window.location.href,
  }));

  expect(storage.local).toBeNull();
  expect(storage.session).toBeNull();
  expect(storage.cookie).not.toContain('secret-token');
  expect(storage.url).toContain('/embed');
});
