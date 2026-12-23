import type { Page } from '@playwright/test';

const adminUser = {
  id: 1,
  username: 'admin',
  display_name: '管理员',
  roles: ['admin'],
  permissions: ['*:*:*'],
};

const json = (body: unknown, status = 200) => ({
  status,
  contentType: 'application/json',
  body: JSON.stringify(body),
});

/**
 * 拦截认证契约端点（standards/auth-contract.md v1），供 E2E 覆盖登录与登出流程。
 */
export async function installAuthApiMock(page: Page) {
  await page.route((url) => url.pathname.endsWith('/api/auth/captcha'), async (route) => {
    await route.fulfill(json({ captcha_required: false }));
  });
  await page.route((url) => url.pathname.endsWith('/api/auth/login'), async (route) => {
    const body = route.request().postDataJSON() as { username?: string; password?: string };
    if (body.username === 'admin' && body.password === 'admin-password-1') {
      await route.fulfill(json({
        access_token: 'e2e-token',
        token_type: 'Bearer',
        expires_in: 3600,
        captcha_required: false,
        user: adminUser,
      }));
      return;
    }
    await route.fulfill(json({ error: { code: 'invalid_credentials', message: '用户名或密码不正确。', details: null } }, 401));
  });
  await page.route((url) => url.pathname.endsWith('/api/auth/me'), async (route) => {
    if (route.request().headers()['authorization'] !== 'Bearer e2e-token') {
      await route.fulfill(json({ error: { code: 'unauthenticated', message: '未登录。', details: null } }, 401));
      return;
    }
    await route.fulfill(json({ user: adminUser }));
  });
  await page.route((url) => url.pathname.endsWith('/api/auth/logout'), async (route) => {
    await route.fulfill({ status: 204 });
  });
}