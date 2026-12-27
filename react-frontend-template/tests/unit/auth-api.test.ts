import { describe, expect, it, vi } from 'vitest';

import { createAuthApi } from '@/base/auth/auth-api';
import { ApiError } from '@/shared/api/api-error';

function clientWith(body: unknown, ok = true) {
  return {
    get: vi.fn().mockResolvedValue(body),
    post: vi.fn().mockImplementation(async () => {
      if (!ok)
        throw new ApiError({
          code: 'invalid_credentials',
          status: 401,
          userMessage: '用户名或密码不正确。',
        });
      return body;
    }),
  } as unknown as import('@/shared/api/http-client').HttpClient;
}

describe('auth api contract', () => {
  it('parses the login response shape', async () => {
    const api = createAuthApi(
      clientWith({
        expires_in: 7200,
        user: {
          id: 1,
          username: 'admin',
          display_name: '管理员',
          roles: ['admin'],
          permissions: ['*:*:*'],
        },
      }),
    );

    const response = await api.login({ username: 'admin', password: 'secret-1' });

    expect(response.user.permissions).toEqual(['*:*:*']);
  });

  it('rejects API credentials in browser responses', async () => {
    const user = { id: 1, username: 'op', display_name: 'op', roles: [], permissions: [] };
    const api = createAuthApi(
      clientWith({
        user,
        expires_in: 30,
        access_token: 'unexpected',
        token_type: 'Bearer',
      }),
    );
    await expect(api.login({ username: 'op', password: 'secret-1' })).rejects.toThrow();
    await expect(createAuthApi(clientWith({ user })).me()).rejects.toThrow();
  });

  it('rejects malformed contract responses', async () => {
    const api = createAuthApi(clientWith({ access_token: 'jwt', token_type: 'Bearer' }));
    await expect(api.login({ username: 'admin', password: 'secret-1' })).rejects.toThrow();
  });

  it('surfaces 401 login failures as ApiError', async () => {
    const api = createAuthApi(clientWith(null, false));
    await expect(api.login({ username: 'admin', password: 'bad-password' })).rejects.toBeInstanceOf(
      ApiError,
    );
  });

  it('reads the current user from /auth/me', async () => {
    const client = clientWith({
      expires_in: 30,
      user: { id: 7, username: 'op', display_name: '操作员', roles: [], permissions: [] },
    });
    const api = createAuthApi(client);
    const { user, expires_in } = await api.me();
    expect(expires_in).toBe(30);
    expect(user.username).toBe('op');
    expect(client.get).toHaveBeenCalledWith('/auth/me');
  });
});
