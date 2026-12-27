import { describe, expect, it, vi } from 'vitest';

import { ApiError, createHttpClient } from '../../src/shared/api/http-client';

describe('createHttpClient', () => {
  it('joins base URL, injects token, and parses JSON', async () => {
    const fetcher = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: () => Promise.resolve({ ok: true }),
    });
    const client = createHttpClient({
      baseUrl: 'https://api.example.com/v1',
      timeoutMs: 1000,
      getToken: () => 'token-1',
      fetcher,
      createRequestId: () => 'request-1',
    });

    await expect(client.get('/users')).resolves.toEqual({ ok: true });
    expect(fetcher).toHaveBeenCalledWith(
      'https://api.example.com/v1/users',
      expect.objectContaining({ method: 'GET' }),
    );
    const request = fetcher.mock.calls[0][1] as RequestInit;
    expect(new Headers(request.headers).get('Authorization')).toBe('Bearer token-1');
    expect(new Headers(request.headers).get('X-Request-ID')).toBe('request-1');
  });

  it.each(['POST', 'PUT', 'PATCH', 'DELETE'])(
    'marks same-origin %s and strips caller credentials',
    async (method) => {
      const fetcher = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
      const client = createHttpClient({ baseUrl: '/orders/api', timeoutMs: 1000, fetcher });
      await expect(
        client.request('/auth/logout', {
          method,
          headers: { Authorization: 'unexpected', 'X-App-Client': 'other' },
          credentials: 'omit',
        }),
      ).resolves.toBeUndefined();
      const [url, init] = fetcher.mock.calls[0];
      expect(url).toBe('/orders/api/auth/logout');
      expect(init).toMatchObject({
        credentials: 'same-origin',
        mode: 'same-origin',
        redirect: 'error',
      });
      expect(init.headers.has('Authorization')).toBe(false);
      expect(init.headers.get('X-App-Client')).toBe('browser');
    },
  );

  it('rejects cross-origin browser bases and API path escape', async () => {
    expect(() =>
      createHttpClient({ baseUrl: 'https://other.test/api', timeoutMs: 1000 }),
    ).toThrow();
    const fetcher = vi.fn();
    const client = createHttpClient({ baseUrl: '/api', timeoutMs: 1000, fetcher });
    await expect(client.get('/../auth/me')).rejects.toThrow();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('normalizes non-ok responses into ApiError', async () => {
    const fetcher = vi.fn().mockResolvedValue({
      ok: false,
      status: 500,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: () =>
        Promise.resolve({
          error: { code: 'application_error', message: 'database host leaked' },
        }),
    });
    const client = createHttpClient({
      baseUrl: '/api',
      timeoutMs: 1000,
      fetcher,
      createRequestId: () => 'client-request',
    });

    await expect(client.get('/broken')).rejects.toBeInstanceOf(ApiError);
    await expect(client.get('/broken')).rejects.toMatchObject({
      status: 500,
      code: 'application_error',
      message: '服务暂时不可用，请稍后重试。',
      retryable: true,
      requestId: 'client-request',
    });
  });

  it('serializes JSON request bodies for mutations', async () => {
    const fetcher = vi.fn().mockResolvedValue({
      ok: true,
      status: 201,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: () => Promise.resolve({ id: 1 }),
    });
    const client = createHttpClient({ baseUrl: '/api', timeoutMs: 1000, fetcher });

    await client.post('/states', { status: 'ready' });

    const request = fetcher.mock.calls[0][1] as RequestInit;
    expect(request.method).toBe('POST');
    expect(request.body).toBe('{"status":"ready"}');
    expect(new Headers(request.headers).get('Content-Type')).toBe('application/json');
  });

  it('does not expose legacy FastAPI detail as a user message', async () => {
    const fetcher = vi.fn().mockResolvedValue({
      ok: false,
      status: 404,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: () => Promise.resolve({ detail: 'not found' }),
    });
    const client = createHttpClient({ baseUrl: '/api', timeoutMs: 1000, fetcher });

    await expect(client.get('/missing')).rejects.toMatchObject({
      code: 'resource_not_found',
      message: '请求的数据不存在或已被删除。',
    });
  });

  it('preserves stable backend error codes and validation details', async () => {
    const details = [{ loc: ['body', 'name'], msg: 'required', type: 'missing' }];
    const fetcher = vi.fn().mockResolvedValue({
      ok: false,
      status: 422,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: () =>
        Promise.resolve({
          error: { code: 'validation_error', message: 'request validation failed', details },
        }),
    });
    const client = createHttpClient({ baseUrl: '/api', timeoutMs: 1000, fetcher });

    await expect(client.post('/states', {})).rejects.toMatchObject({
      code: 'validation_error',
      status: 422,
      details,
      retryable: false,
    });
  });

  it('normalizes fetch failures into retryable network errors', async () => {
    const client = createHttpClient({
      baseUrl: '/api',
      timeoutMs: 1000,
      fetcher: vi.fn().mockRejectedValue(new TypeError('private network address leaked')),
    });

    await expect(client.get('/states')).rejects.toMatchObject({
      code: 'network_error',
      message: '网络连接异常，请稍后重试。',
      retryable: true,
    });
  });
});
