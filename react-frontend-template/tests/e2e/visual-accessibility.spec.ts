import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

for (const route of ['/app', '/app/integrations']) {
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

// 视觉截图基线（application-shell.png / reference-examples.png）待新壳人工确认后，
// 通过 npm run test:e2e:update-snapshots 重建；重建前不进行视觉对比。