import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

import { installAuthApiMock } from './mock-auth-backend';

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

async function checkAccessibility(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();

  expect(
    results.violations.filter((violation) =>
      ['serious', 'critical'].includes(violation.impact ?? ''),
    ),
  ).toEqual([]);
}

for (const route of ['/login', '/app', '/admin/members', '/admin/roles', '/app/integrations']) {
  test(`${route} has no serious accessibility violations`, async ({ page }) => {
    await installAuthApiMock(page, route !== '/login');
    await page.goto(route);
    await expect(page.getByRole('heading').first()).toBeVisible();
    if (route === '/app' || route === '/admin/members')
      await expect(page.getByRole('table')).toBeVisible();
    if (route === '/admin/roles') await expect(page.getByText('固定权限')).toBeVisible();
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);

    await checkAccessibility(page);
  });
}

test('user menu opens with Enter and restores trigger focus on Escape', async ({ page }) => {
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
  const menu = page.getByRole('menu');
  await expect(menu.and(page.locator(':focus-within'))).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(trigger).toBeFocused();
});

for (const [route, name] of [
  ['/admin/members', '新建成员'],
  ['/admin/roles', '新建角色'],
]) {
  test(`${route} creation dialog restores trigger focus on Escape`, async ({ page }) => {
    await installAuthApiMock(page, true);
    await page.goto(route);
    const trigger = page.getByRole('button', { name });
    await trigger.press('Enter');
    const dialog = page.getByRole('dialog', { name });
    await expect(dialog).toBeVisible();
    await expect(dialog.and(page.locator(':focus-within'))).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
  });
}

test('whitebox controls match Ant Design Select height in both densities and sizes', async ({
  page,
}) => {
  await installAuthApiMock(page, true);
  await page.goto('/app/design-system');
  await page.getByRole('button', { name: /白盒与 Antd/ }).click();
  const row = page.getByRole('group', { name: '同排等高控件' });
  const sizes = page.getByRole('group', { name: '控件尺寸' });
  const controls = {
    Button: row.getByRole('button', { name: '主操作' }),
    Input: row.locator('.ui-input-wrap').filter({ has: page.getByLabel('示例输入框') }),
    SearchInput: row.locator('.ui-input-wrap').filter({ has: page.getByLabel('示例搜索框') }),
    Segmented: row.locator('.ui-segmented'),
    Select: row.locator('.ant-select'),
  };
  for (const [density, md, sm] of [
    ['标准 36px', 36, 30],
    ['紧凑 31px', 31, 26],
  ] as const) {
    await page.getByRole('button', { name: density }).click();
    for (const [size, height] of [
      ['常规', md],
      ['小号', sm],
    ] as const) {
      await sizes.getByRole('button', { name: size }).click();
      // Ant Design 会过渡 Select 的内边距，等过渡结束再比较同一排的几何尺寸。
      await controls.Select.evaluate(async (el) => {
        await Promise.all(el.getAnimations().map((animation) => animation.finished));
      });
      let top: number | undefined;
      for (const [name, control] of Object.entries(controls)) {
        const box = await control.boundingBox();
        const label = `${density} ${size} ${name}`;
        expect(box, label).not.toBeNull();
        expect(Math.round(box!.height), label).toBe(height);
        top ??= Math.round(box!.y);
        expect(Math.round(box!.y), label).toBe(top);
      }
    }
  }
});

test('/embed follows host messages without using standalone preferences', async ({ page }) => {
  await page.route('**/runtime-config.json', async (route) => {
    const response = await route.fetch();
    const config = await response.json();
    config.platform.embedMode = 'iframe';
    config.platform.postMessageOriginAllowlist = [new URL(route.request().url()).origin];
    config.ui.theme = 'light';
    await route.fulfill({ response, json: config });
  });
  await page.route('**/test-host', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<iframe title="Embedded app"></iframe>' }),
  );
  await page.goto('/test-host');
  await page.evaluate(() => {
    localStorage.setItem('app.ui.theme', 'dark');
    localStorage.setItem('app.ui.density', 'compact');
    const frame = document.querySelector('iframe')!;
    window.addEventListener('message', (event) => {
      if (
        event.origin === location.origin &&
        event.source === frame.contentWindow &&
        event.data?.type === 'app:ready'
      )
        frame.dataset.ready = 'true';
    });
    frame.src = '/embed';
  });
  const frame = page.locator('iframe');
  await expect(frame).toHaveAttribute('data-ready', 'true');
  const root = frame.contentFrame().locator('html');
  await expect(root).toHaveAttribute('data-theme', 'light');
  await expect(root).toHaveAttribute('data-density', 'comfortable');
  for (const [type, theme] of [
    ['platform:init', 'auto'],
    ['platform:set-theme', 'dark'],
    ['platform:set-theme', 'light'],
  ]) {
    await frame.evaluate(
      (el: HTMLIFrameElement, message) => {
        el.contentWindow!.postMessage(message, location.origin);
      },
      { type, payload: { theme } },
    );
    await expect(root).toHaveAttribute('data-theme', theme);
    await expect(root).toHaveAttribute('data-density', 'comfortable');
  }
  expect(await page.evaluate(() => localStorage.getItem('app.ui.theme'))).toBe('dark');
  expect(await page.evaluate(() => localStorage.getItem('app.ui.density'))).toBe('compact');
});

for (const [label, width, height] of [
  ['desktop', 1440, 900],
  ['narrow', 390, 844],
] as const) {
  for (const [theme, density, mode, size] of [
    ['明亮', '标准 36px', 'light', 'comfortable'],
    ['明亮', '紧凑 31px', 'light', 'compact'],
    ['深色', '标准 36px', 'dark', 'comfortable'],
    ['深色', '紧凑 31px', 'dark', 'compact'],
  ] as const) {
    test(`${label} /app/design-system ${mode} ${size} is accessible and fits the viewport`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height });
      await installAuthApiMock(page, true);
      await page.goto('/app/design-system');
      await expect(page.getByRole('heading', { name: 'Agentic UI 设计系统样板间' })).toBeVisible();
      await page.getByRole('button', { name: theme, exact: true }).click();
      await page.getByRole('button', { name: density }).click();
      await expect(page.locator('html')).toHaveAttribute('data-theme', mode);
      await expect(page.locator('html')).toHaveAttribute('data-density', size);

      const scenes = page.getByRole('group', { name: '样板间场景切换' });
      for (const [scene, heading] of [
        ['业务+副驾', '产线批次监控台账'],
        ['对话+产物', '对话驱动分析流'],
        ['白盒与 Antd', '同排等高控件与 Ant Design 协同校验'],
        ['Token 刻度', '清透秩序蓝（Precision Hybrid）语义色阶'],
      ]) {
        await test.step(scene, async () => {
          const trigger = scenes.getByRole('button', { name: scene });
          await trigger.click();
          await expect(trigger).toHaveAttribute('aria-pressed', 'true');
          await expect(page.getByRole('heading', { name: heading })).toBeVisible();
          if (scene === '业务+副驾') {
            const batch = page.getByRole('button', { name: 'LOT-2026-0419', exact: true });
            await expect(batch).toHaveAttribute('aria-pressed', 'false');
            await batch.press('Enter');
            await expect(batch).toHaveAttribute('aria-pressed', 'true');
            await expect(page.getByText('当前绑定：LOT-2026-0419')).toBeVisible();
          }
          for (const container of ['html', '.shell-layout', '.ds-page']) {
            const overflow = await page
              .locator(container)
              .evaluate((el) => el.scrollWidth - el.clientWidth);
            expect(overflow, container).toBeLessThanOrEqual(0);
          }
          await checkAccessibility(page);
        });
      }
    });
  }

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
