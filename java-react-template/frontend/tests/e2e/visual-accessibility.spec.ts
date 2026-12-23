import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

import { installPlatformApiMock, loginAsAdmin } from './mock-platform-backend';

test.beforeEach(async ({ page }) => {
  await installPlatformApiMock(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

async function expectNoSeriousAccessibilityViolations(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(
    results.violations.filter((violation) => ['serious', 'critical'].includes(violation.impact ?? '')),
  ).toEqual([]);
}

test('login and management shell have no serious accessibility violations', async ({ page }) => {
  await page.goto('/login');
  await expectNoSeriousAccessibilityViolations(page);

  await loginAsAdmin(page);
  await expect(page.getByRole('heading', { name: '用户管理', level: 2 })).toBeVisible();
  await expectNoSeriousAccessibilityViolations(page);
});

test('login keyboard order reaches both fields and submit action', async ({ page }) => {
  await page.goto('/login');

  await page.getByRole('textbox', { name: '账号' }).focus();
  await expect(page.getByRole('textbox', { name: '账号' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('textbox', { name: '密码' })).toBeFocused();
  const submit = page.getByRole('button', { name: /登\s*录/ });
  for (let attempt = 0; attempt < 5; attempt += 1) {
    if (await submit.evaluate((element) => element === document.activeElement)) break;
    await page.keyboard.press('Tab');
  }
  await expect(submit).toBeFocused();
});

test('reviewed login and user-management desktop baselines remain stable', async ({ page }) => {
  await page.goto('/login');
  await expect(page).toHaveScreenshot('login-page.png', { fullPage: true });

  await loginAsAdmin(page);
  await expect(page.getByRole('cell', { name: '系统管理员', exact: true })).toBeVisible();
  await expect(page).toHaveScreenshot('user-management.png', { fullPage: true });
});
