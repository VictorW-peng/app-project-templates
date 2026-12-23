import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

for (const route of ['/app', '/app/integrations', '/app/reference-examples']) {
  test(`${route} has no serious accessibility violations`, async ({ page }) => {
    await page.goto(route);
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

test('main navigation supports keyboard focus', async ({ page }) => {
  await page.goto('/app');
  const homeLink = page.getByRole('link', { name: '应用首页' });
  for (let attempt = 0; attempt < 8; attempt += 1) {
    if (await homeLink.evaluate((element) => element === document.activeElement)) break;
    await page.keyboard.press('Tab');
  }

  await expect(homeLink).toBeFocused();
});

test('application shell matches the reviewed desktop baseline', async ({ page }) => {
  await page.goto('/app');
  await expect(page.getByRole('heading', { name: 'Python React Template' }).first()).toBeVisible();

  await expect(page).toHaveScreenshot('application-shell.png', { fullPage: true });
});

test('reference examples match the reviewed desktop baseline', async ({ page }) => {
  await page.goto('/app/reference-examples');
  await expect(page.getByText('人员在岗监控')).toBeVisible();

  await expect(page).toHaveScreenshot('reference-examples.png', { fullPage: true });
});
