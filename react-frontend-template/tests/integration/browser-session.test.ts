import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAppRuntime, type AppRuntime } from '@/bootstrap/create-app-runtime';
import { testRuntimeConfig } from '../helpers/runtime-fixture';

const user = {
  id: 7,
  username: 'op',
  display_name: '操作员',
  roles: ['admin'],
  permissions: ['business:example:query'],
};
const me = (seconds = 300) => Response.json({ user, expires_in: seconds });
const denied = (status = 401) =>
  Response.json(
    {
      error: {
        code: status === 401 ? 'unauthenticated' : 'internal_error',
        message: '',
        details: null,
      },
    },
    { status },
  );
const runtimes: AppRuntime[] = [];
async function boot(fetcher: typeof fetch, xinjing = false) {
  vi.stubGlobal('fetch', fetcher);
  const runtime = await createAppRuntime({
    loadConfig: async () => ({
      ...testRuntimeConfig,
      auth: {
        required: true,
        loginPath: '/login',
        ...(xinjing ? { loginMode: 'xinjing' as const, localLoginEnabled: true } : {}),
      },
      permissions: { localDefaults: [] },
      api: { baseUrl: '/orders/api', timeoutMs: 1000 },
    }),
  });
  runtimes.push(runtime);
  return runtime;
}

afterEach(() => {
  history.replaceState({}, '', '/');
  for (const runtime of runtimes.splice(0)) {
    runtime.auth.session?.dispose();
    runtime.router.dispose();
    runtime.queryClient.clear();
  }
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('standalone session', () => {
  it('always verifies me and ignores platform identity and grants', async () => {
    const fetcher = vi.fn().mockResolvedValue(me());
    const runtime = await boot(fetcher);
    expect(fetcher).toHaveBeenCalledWith(
      '/orders/api/auth/me',
      expect.objectContaining({ credentials: 'same-origin' }),
    );
    runtime.platform.bridge.handleMessage({
      origin: 'http://localhost:15010',
      data: {
        type: 'platform:init',
        payload: { context: { username: 'admin', permissions: ['*:*:*'] }, token: 'ignored' },
      },
    });
    runtime.platform.setContext({ username: 'override', permissions: ['*:*:*'] });
    expect(runtime.auth.getToken()).toBeUndefined();
    expect(runtime.platform.context).toEqual({});
    expect(runtime.permissions.list()).toEqual(user.permissions);
    expect(runtime.permissions.can('system:user:list')).toBe(false);
  });

  it('holds a failed landing across focus, history, notifications and a failed explicit login', async () => {
    history.replaceState({}, '', '/login#xj-pending');
    let notify: ((event: { data: string }) => void) | undefined;
    const send = vi.fn();
    vi.stubGlobal(
      'BroadcastChannel',
      class {
        set onmessage(value: typeof notify) {
          notify = value;
        }
        postMessage = send;
        close() {}
      },
    );
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(denied())
      .mockResolvedValueOnce(me())
      .mockResolvedValueOnce(me());
    const runtime = await boot(fetcher, true);
    const session = runtime.auth.session!;
    window.dispatchEvent(new Event('focus'));
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    window.dispatchEvent(new PopStateEvent('popstate'));
    notify?.({ data: 'recheck' });
    expect(fetcher).not.toHaveBeenCalled();
    await expect(session.login({ username: 'op', password: 'mock' })).rejects.toMatchObject({
      status: 401,
    });
    notify?.({ data: 'recheck' });
    expect(session.getSnapshot()).toMatchObject({ status: 'isolated', result: 'pending' });
    expect(send).not.toHaveBeenCalled();
    await session.login({ username: 'op', password: 'mock' });
    expect(fetcher.mock.calls.map(([path]) => path)).toEqual([
      '/orders/api/auth/login',
      '/orders/api/auth/login',
      '/orders/api/auth/me',
    ]);
    expect(send.mock.calls).toEqual([['recheck']]);
    expect(session.getSnapshot().status).toBe('authenticated');
    expect(location.hash).toBe('');
  });

  it('strips only the exact success marker, notifies peers and still requires me', async () => {
    history.replaceState({}, '', '/app#xj-entered');
    const send = vi.fn();
    vi.stubGlobal(
      'BroadcastChannel',
      class {
        postMessage = send;
        close() {}
      },
    );
    const fetcher = vi.fn().mockResolvedValueOnce(denied());
    const runtime = await boot(fetcher, true);
    expect(location.hash).toBe('');
    expect(runtime.auth.session!.getSnapshot().status).toBe('anonymous');
    expect(send.mock.calls).toEqual([['recheck']]);
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it('masks on hard recheck, clears cache and ignores late successes and failures across a switch', async () => {
    let resolveLate!: (value: Response) => void;
    let resolveNext!: (value: Response) => void;
    const late = new Promise<Response>((resolve) => {
      resolveLate = resolve;
    });
    const next = new Promise<Response>((resolve) => {
      resolveNext = resolve;
    });
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(me())
      .mockReturnValueOnce(late)
      .mockReturnValueOnce(late)
      .mockReturnValueOnce(next);
    const runtime = await boot(fetcher);
    const events = vi.fn();
    runtime.auth.subscribe(events);
    runtime.queryClient.setQueryData(['me'], user);
    const old = runtime.apiClient.get('/business/example');
    const download = runtime.apiClient.download('/download');
    void runtime.auth.session!.recheck();
    expect(runtime.permissions.list()).toEqual([]);
    expect(runtime.queryClient.getQueryData(['me'])).toBeUndefined();
    resolveNext(
      Response.json({ user: { ...user, id: 8, permissions: ['*:*:*'] }, expires_in: 60 }),
    );
    await vi.waitFor(() => expect(runtime.permissions.can('system:user:list')).toBe(true));
    expect(events).toHaveBeenCalledWith({ type: 'switch' });
    const cancelled = Promise.all(
      [old, download].map((p) => expect(p).rejects.toMatchObject({ code: 'request_cancelled' })),
    );
    resolveLate(denied());
    await cancelled;
    expect(runtime.permissions.can('system:user:list')).toBe(true);
  });

  it('rechecks at the remaining deadline and distinguishes unavailable from anonymous', async () => {
    vi.useFakeTimers();
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(me(2))
      .mockResolvedValueOnce(denied(500))
      .mockResolvedValueOnce(denied());
    const runtime = await boot(fetcher);
    const events = vi.fn();
    runtime.auth.subscribe(events);
    await vi.advanceTimersByTimeAsync(1999);
    expect(runtime.permissions.list()).toEqual(user.permissions);
    await vi.advanceTimersByTimeAsync(1);
    expect(runtime.permissions.list()).toEqual([]);
    expect(events).toHaveBeenCalledWith({ type: 'restore-failed' });
    expect(runtime.auth.session!.getSnapshot().status).toBe('failed');
    await runtime.auth.session!.recheck();
    expect(runtime.auth.session!.getSnapshot().status).toBe('anonymous');
    expect(fetcher).toHaveBeenCalledTimes(3);
  });

  it('accepts only me after login and broadcasts no user data across tabs', async () => {
    const postMessage = vi.fn();
    const close = vi.fn();
    const channels: { name: string; onmessage?: (event: { data: unknown }) => void }[] = [];
    vi.stubGlobal(
      'BroadcastChannel',
      class {
        postMessage = postMessage;
        close = close;
        constructor(public name: string) {
          channels.push(this);
        }
      },
    );
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(denied())
      .mockResolvedValueOnce(
        Response.json(
          { error: { code: 'invalid_credentials', message: 'invalid', details: null } },
          { status: 401 },
        ),
      )
      .mockResolvedValueOnce(
        Response.json({
          user: { ...user, permissions: ['*:*:*'] },
          expires_in: 200,
        }),
      )
      .mockResolvedValueOnce(me())
      .mockResolvedValueOnce(denied());
    const runtime = await boot(fetcher);
    const session = runtime.auth.session!;
    const input = { username: 'op', password: 'secret-1' };
    await expect(session.login(input)).rejects.toMatchObject({ code: 'invalid_credentials' });
    expect(session.getSnapshot().status).toBe('anonymous');
    expect(postMessage).not.toHaveBeenCalled();
    await session.login(input);
    expect(runtime.permissions.list()).toEqual(user.permissions);
    expect(fetcher.mock.calls[2][1].headers.get('X-App-Client')).toBe('browser');
    expect(fetcher.mock.calls[2][1].headers.has('Authorization')).toBe(false);
    expect(JSON.parse(fetcher.mock.calls[2][1].body)).toEqual(input);
    expect(channels[0].name).toBe('auth:' + runtime.config.app.id + ':local');
    expect(postMessage.mock.calls).toEqual([['recheck']]);
    channels[0].onmessage!({ data: { user } });
    expect(runtime.permissions.list()).toEqual(user.permissions);
    channels[0].onmessage!({ data: 'recheck' });
    expect(runtime.permissions.list()).toEqual([]);
    await vi.waitFor(() => expect(session.getSnapshot().status).toBe('anonymous'));
    expect(postMessage).toHaveBeenCalledOnce();
    session.dispose();
    expect(close).toHaveBeenCalledOnce();
  });

  it('drops a late successful response after logout even if the transport ignores abort', async () => {
    let resolve!: (value: Response) => void;
    const late = new Promise<Response>((done) => {
      resolve = done;
    });
    const runtime = await boot(
      vi
        .fn()
        .mockResolvedValueOnce(me())
        .mockReturnValueOnce(late)
        .mockResolvedValueOnce(new Response(null, { status: 204 })),
    );
    const old = runtime.apiClient.get('/business/example');
    await runtime.auth.session!.logout();
    resolve(Response.json({ code: 200, data: [1] }));
    await expect(old).rejects.toMatchObject({ code: 'request_cancelled' });
  });

  it('prevents a late mutation from publishing a global error after a session change', async () => {
    let reject!: (cause: Error) => void;
    const late = new Promise<Response>((_, fail) => {
      reject = fail;
    });
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(me())
      .mockReturnValueOnce(late)
      .mockResolvedValueOnce(me());
    const runtime = await boot(fetcher);
    const mutation = runtime.queryClient.getMutationCache().build(runtime.queryClient, {
      mutationFn: () => runtime.apiClient.put('/admin/members/8/roles', { role_ids: [] }),
    });
    const result = mutation.execute(undefined);
    await vi.waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));
    await runtime.auth.session!.recheck();
    reject(new TypeError('late'));
    await expect(result).rejects.toMatchObject({ code: 'request_cancelled' });
    expect(runtime.errors.getSnapshot()).toBeUndefined();
  });

  it('blocks business requests when verification fails', async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(denied(500));
    const runtime = await boot(fetcher);
    await expect(runtime.apiClient.post('/admin/members', {})).rejects.toMatchObject({
      code: 'request_cancelled',
    });
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it('holds the mask after unconfirmed logout until explicit retry succeeds', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(me())
      .mockResolvedValueOnce(denied(500))
      .mockResolvedValueOnce(me())
      .mockResolvedValueOnce(me())
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    const runtime = await boot(fetcher);
    const events = vi.fn();
    runtime.auth.subscribe(events);
    await expect(runtime.auth.session!.logout()).rejects.toMatchObject({ status: 500 });
    window.dispatchEvent(new Event('focus'));
    expect(runtime.auth.session!.getSnapshot().status).toBe('logout-failed');
    expect(runtime.permissions.list()).toEqual([]);
    expect(events).not.toHaveBeenCalledWith({ type: 'logout' });
    expect(fetcher).toHaveBeenCalledTimes(3);
    expect(fetcher.mock.calls[2][0]).toBe('/orders/api/auth/me');
    await runtime.auth.session!.logout();
    expect(events).toHaveBeenCalledWith({ type: 'logout' });
    expect(runtime.auth.session!.getSnapshot().status).toBe('anonymous');
    expect(fetcher.mock.calls.map(([url]) => url)).toEqual([
      '/orders/api/auth/me',
      '/orders/api/auth/logout',
      '/orders/api/auth/me',
      '/orders/api/auth/me',
      '/orders/api/auth/logout',
    ]);
  });

  it('R09 revalidates a failed logout before retry even when the tab missed the broadcast', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(me())
      .mockResolvedValueOnce(denied(500))
      .mockResolvedValueOnce(
        Response.json({ user: { ...user, id: 8, permissions: [] }, expires_in: 60 }),
      );
    const runtime = await boot(fetcher);
    const session = runtime.auth.session!;
    await expect(session.logout()).rejects.toMatchObject({ status: 500 });
    const retry = session.getSnapshot();
    await session.logout(retry);
    await session.logout(retry);
    expect(fetcher.mock.calls.map(([url]) => url)).toEqual([
      '/orders/api/auth/me',
      '/orders/api/auth/logout',
      '/orders/api/auth/me',
    ]);
    expect(session.getSnapshot()).toMatchObject({ status: 'authenticated', user: { id: 8 } });
    expect(runtime.permissions.list()).toEqual([]);
  });

  it('R09 broadcasts alone never restore data or resubmit logout for the same identity', async () => {
    const channels: { onmessage?: (event: { data: unknown }) => void }[] = [];
    vi.stubGlobal(
      'BroadcastChannel',
      class {
        onmessage?: (event: { data: unknown }) => void;
        constructor() {
          channels.push(this);
        }
        close() {}
        postMessage() {}
      },
    );
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(me())
      .mockResolvedValueOnce(denied(500))
      .mockResolvedValueOnce(me())
      .mockResolvedValueOnce(denied(500))
      .mockResolvedValueOnce(denied());
    const runtime = await boot(fetcher);
    const session = runtime.auth.session!;
    await expect(session.logout()).rejects.toMatchObject({ status: 500 });
    const failed = session.getSnapshot();
    for (const count of [3, 4, 5]) {
      channels[0].onmessage!({ data: 'recheck' });
      await vi.waitFor(() => expect(fetcher).toHaveBeenCalledTimes(count));
      expect(fetcher.mock.calls.at(-1)?.[0]).toBe('/orders/api/auth/me');
      if (count === 4) await vi.waitFor(() => expect(session.getSnapshot()).not.toBe(failed));
      await vi.waitFor(() =>
        expect(session.getSnapshot().status).toBe(count === 5 ? 'anonymous' : 'logout-failed'),
      );
      expect(runtime.permissions.list()).toEqual([]);
    }
  });

  it('R09 discards an old retry when a switch overtakes its pending verification', async () => {
    let finish!: (value: Response) => void;
    const held = new Promise<Response>((resolve) => {
      finish = resolve;
    });
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(me())
      .mockResolvedValueOnce(denied(500))
      .mockReturnValueOnce(held)
      .mockResolvedValueOnce(
        Response.json({ user: { ...user, id: 8, permissions: [] }, expires_in: 90 }),
      );
    const runtime = await boot(fetcher);
    const session = runtime.auth.session!;
    await expect(session.logout()).rejects.toMatchObject({ status: 500 });
    const retry = session.logout();
    expect(runtime.permissions.list()).toEqual([]);
    await session.recheck();
    finish(me());
    await retry;
    expect(session.getSnapshot()).toMatchObject({ status: 'authenticated', user: { id: 8 } });
    expect(fetcher.mock.calls.filter(([url]) => url.endsWith('/logout'))).toHaveLength(1);
  });

  it('R09 keeps the failure mask if a manual retry cannot verify the identity', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(me())
      .mockResolvedValueOnce(denied(500))
      .mockResolvedValueOnce(denied(500));
    const runtime = await boot(fetcher);
    const session = runtime.auth.session!;
    await expect(session.logout()).rejects.toMatchObject({ status: 500 });
    await session.logout();
    expect(session.getSnapshot().status).toBe('logout-failed');
    expect(runtime.permissions.list()).toEqual([]);
    expect(fetcher.mock.calls.map(([url]) => url)).toEqual([
      '/orders/api/auth/me',
      '/orders/api/auth/logout',
      '/orders/api/auth/me',
    ]);
  });

  it('R10 binds uncancelled 403 to the initiating page and rechecks grants without a stale global notice', async () => {
    history.replaceState({}, '', '/orders/app');
    let resolve!: (response: Response) => void;
    const late = new Promise<Response>((done) => {
      resolve = done;
    });
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(me())
      .mockReturnValueOnce(late)
      .mockResolvedValueOnce(
        Response.json({ user: { ...user, permissions: ['system:user:list'] }, expires_in: 60 }),
      );
    const runtime = await boot(fetcher);
    const old = runtime.apiClient.get('/business/example');
    history.replaceState({}, '', '/orders/admin/members');
    resolve(Response.json({ code: 403, msg: '', errorCode: 'AUTH.FORBIDDEN' }, { status: 403 }));
    await expect(old).rejects.toMatchObject({ status: 403 });
    await vi.waitFor(() => expect(runtime.permissions.list()).toEqual(['system:user:list']));
    expect(runtime.auth.session!.getSnapshot()).toMatchObject({
      status: 'authenticated',
      deniedPath: '/orders/app',
    });
    expect(runtime.errors.getSnapshot()).toBeUndefined();
    expect(fetcher).toHaveBeenCalledTimes(3);
  });

  it('rechecks on protected 403 once, invalidates on protected 401, and never retries either', async () => {
    const forbidden = Response.json(
      { code: 403, msg: 'denied', errorCode: 'AUTH.FORBIDDEN' },
      { status: 403 },
    );
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(me())
      .mockResolvedValueOnce(forbidden)
      .mockResolvedValueOnce(Response.json({ user: { ...user, permissions: [] }, expires_in: 20 }))
      .mockResolvedValueOnce(denied());
    const runtime = await boot(fetcher);
    const request = () =>
      runtime.queryClient.fetchQuery({
        queryKey: ['example'],
        queryFn: () => runtime.apiClient.get('/business/example'),
      });
    await expect(request()).rejects.toBeDefined();
    await vi.waitFor(() =>
      expect(runtime.auth.session!.getSnapshot().status).toBe('authenticated'),
    );
    expect(runtime.permissions.list()).toEqual([]);
    await expect(request()).rejects.toBeDefined();
    expect(runtime.auth.session!.getSnapshot().status).toBe('anonymous');
    expect(runtime.errors.getSnapshot()?.kind).toBe('reauthenticate');
    expect(fetcher).toHaveBeenCalledTimes(4);
  });

  it('A1 skips me and keeps cache on normal focus, mousemove, background requests and staying idle, but rechecks known expiry on focus', async () => {
    vi.useFakeTimers();
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(me(1800))
      .mockResolvedValueOnce(Response.json({ code: 200, msg: 'ok', data: { items: [] } }))
      .mockResolvedValueOnce(me(1800));
    const runtime = await boot(fetcher);
    const session = runtime.auth.session!;
    runtime.queryClient.setQueryData(['roles', 1], { rows: [{ id: 1 }], total: 1 });
    const before = session.getSnapshot();

    window.dispatchEvent(new Event('focus'));
    window.dispatchEvent(new MouseEvent('mousemove'));
    await vi.advanceTimersByTimeAsync(3 * 60 * 1000);
    await runtime.apiClient.get('/business/example');
    window.dispatchEvent(new Event('focus'));
    window.dispatchEvent(new MouseEvent('mousemove'));
    await vi.advanceTimersByTimeAsync(60 * 1000);

    // 停留在页面、普通聚焦、鼠标移动和后台请求均不触发 me、不遮挡也不清空缓存。
    expect(fetcher.mock.calls.map(([url]) => url)).toEqual([
      '/orders/api/auth/me',
      '/orders/api/business/example',
    ]);
    expect(session.getSnapshot()).toBe(before);
    expect(runtime.queryClient.getQueryData(['roles', 1])).toEqual({ rows: [{ id: 1 }], total: 1 });

    // 继续停留超过 5 分钟无操作仍不轮询 me。
    await vi.advanceTimersByTimeAsync(5 * 60 * 1000);
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(session.getSnapshot()).toBe(before);

    // 已知过期时，普通聚焦立即触发硬复核而不延迟。
    runtime.queryClient.setQueryData(['roles', 1], { rows: [{ id: 2 }], total: 1 });
    expect(runtime.queryClient.getQueryData(['roles', 1])).toEqual({ rows: [{ id: 2 }], total: 1 });
    vi.setSystemTime(Date.now() + 30 * 60 * 1000);
    window.dispatchEvent(new Event('focus'));
    expect(session.getSnapshot().status).toBe('checking');
    expect(runtime.queryClient.getQueryData(['roles', 1])).toBeUndefined();
    await vi.waitFor(() => expect(session.getSnapshot().status).toBe('authenticated'));
    expect(fetcher.mock.calls.map(([url]) => url)).toEqual([
      '/orders/api/auth/me',
      '/orders/api/business/example',
      '/orders/api/auth/me',
    ]);
  });

  it('A2 counts 5-minute idle from last real user interaction and coalesces concurrent silent checks', async () => {
    vi.useFakeTimers();
    let resolveSilent!: (value: Response) => void;
    const pendingSilent = new Promise<Response>((resolve) => {
      resolveSilent = resolve;
    });
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(me(3600))
      .mockReturnValueOnce(pendingSilent)
      .mockResolvedValueOnce(me(3600));
    const runtime = await boot(fetcher);
    const session = runtime.auth.session!;
    const events = vi.fn();
    runtime.auth.subscribe(events);
    runtime.queryClient.setQueryData(['roles', 1], { rows: [{ id: 1 }], total: 1 });
    const initialSnapshot = session.getSnapshot();
    expect(initialSnapshot.status).toBe('authenticated');

    // 连续 4 分钟内交互重置空闲计时，超过初次 me 5 分钟也不触发静默 me。
    await vi.advanceTimersByTimeAsync(4 * 60 * 1000);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }));
    await vi.advanceTimersByTimeAsync(4 * 60 * 1000);
    window.dispatchEvent(new MouseEvent('click'));
    expect(fetcher).toHaveBeenCalledTimes(1);

    // 闲置 5 分钟期间 focus/mousemove 不重置计时；5 分钟后首次交互合并为一次静默 me。
    await vi.advanceTimersByTimeAsync(4 * 60 * 1000);
    runtime.queryClient.setQueryData(['roles', 1], { rows: [{ id: 1 }], total: 1 });
    window.dispatchEvent(new Event('focus'));
    window.dispatchEvent(new MouseEvent('mousemove'));
    await vi.advanceTimersByTimeAsync(60 * 1000);
    window.dispatchEvent(new Event('pointerdown'));
    window.dispatchEvent(new MouseEvent('click'));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(fetcher.mock.calls[1][0]).toBe('/orders/api/auth/me');
    // 复核期间保持已登录状态、同一 revision 和原有缓存。
    expect(session.getSnapshot()).toMatchObject({
      status: 'authenticated',
      revision: initialSnapshot.status === 'authenticated' ? initialSnapshot.revision : -1,
    });
    expect(runtime.queryClient.getQueryData(['roles', 1])).toEqual({ rows: [{ id: 1 }], total: 1 });

    // 模拟静默 me 耗时 30 秒才返回；下次 5 分钟仍按用户交互时间计，而非 me 完成时间。
    await vi.advanceTimersByTimeAsync(30 * 1000);
    resolveSilent(me(3600));
    await vi.waitFor(() => {
      const current = session.getSnapshot();
      expect(current.status === 'authenticated' && current.expiresAt).toBeGreaterThan(
        initialSnapshot.status === 'authenticated' ? initialSnapshot.expiresAt : 0,
      );
    });
    expect(session.getSnapshot()).toMatchObject({
      status: 'authenticated',
      revision: initialSnapshot.status === 'authenticated' ? initialSnapshot.revision : -1,
    });
    expect(runtime.queryClient.getQueryData(['roles', 1])).toEqual({ rows: [{ id: 1 }], total: 1 });
    expect(events).not.toHaveBeenCalled();

    // 距交互时间满 5 分钟（距 me 完成仅 4 分 30 秒）再次交互应触发下一次静默 me。
    await vi.advanceTimersByTimeAsync(4 * 60 * 1000 + 30 * 1000);
    window.dispatchEvent(new MouseEvent('click'));
    expect(fetcher).toHaveBeenCalledTimes(3);
  });

  it('A2 holds protected requests during silent check and proceeds only after same-access confirmation', async () => {
    vi.useFakeTimers();
    let resolveSilent!: (value: Response) => void;
    const pendingSilent = new Promise<Response>((resolve) => {
      resolveSilent = resolve;
    });
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(me(3600))
      .mockReturnValueOnce(pendingSilent)
      .mockResolvedValueOnce(Response.json({ code: 200, msg: 'ok', data: { saved: true } }));
    const runtime = await boot(fetcher);

    await vi.advanceTimersByTimeAsync(5 * 60 * 1000);
    window.dispatchEvent(new MouseEvent('click'));
    const savePromise = runtime.apiClient.post('/admin/roles', { name: '质检员' });
    await Promise.resolve();
    // 静默 me 未返回前，受保护写请求不得发出。
    expect(fetcher.mock.calls.map(([url]) => url)).toEqual([
      '/orders/api/auth/me',
      '/orders/api/auth/me',
    ]);

    resolveSilent(me(3600));
    await expect(savePromise).resolves.toEqual({ code: 200, msg: 'ok', data: { saved: true } });
    expect(fetcher.mock.calls.map(([url]) => url)).toEqual([
      '/orders/api/auth/me',
      '/orders/api/auth/me',
      '/orders/api/admin/roles',
    ]);
  });

  it.each([
    [
      'user switch',
      () => Response.json({ user: { ...user, id: 8, permissions: ['*:*:*'] }, expires_in: 3600 }),
      'authenticated',
      'switch',
    ],
    [
      'permission change',
      () => Response.json({ user: { ...user, permissions: [] }, expires_in: 3600 }),
      'authenticated',
      'invalidated',
    ],
    ['unauthenticated 401', () => denied(401), 'anonymous', 'logout'],
    ['verification failure 500', () => denied(500), 'failed', 'restore-failed'],
  ] as const)(
    'A2/A3 cancels waiting protected requests without calling fetch on %s',
    async (_label, responseFactory, expectedStatus, expectedEvent) => {
      vi.useFakeTimers();
      let resolveSilent!: (value: Response) => void;
      const pendingSilent = new Promise<Response>((resolve) => {
        resolveSilent = resolve;
      });
      const fetcher = vi.fn().mockResolvedValueOnce(me(3600)).mockReturnValueOnce(pendingSilent);
      const runtime = await boot(fetcher);
      const events = vi.fn();
      runtime.auth.subscribe(events);
      const initialRevision =
        runtime.auth.session!.getSnapshot().status === 'authenticated'
          ? (runtime.auth.session!.getSnapshot() as { revision: number }).revision
          : -1;

      await vi.advanceTimersByTimeAsync(4 * 60 * 1000);
      runtime.queryClient.setQueryData(['roles', 1], ['old']);
      await vi.advanceTimersByTimeAsync(60 * 1000);
      expect(runtime.queryClient.getQueryData(['roles', 1])).toEqual(['old']);
      window.dispatchEvent(new MouseEvent('click'));
      const mutation = runtime.queryClient.getMutationCache().build(runtime.queryClient, {
        mutationFn: () => runtime.apiClient.post('/admin/roles', { name: '跨身份写入' }),
      });
      const pendingWrite = mutation.execute(undefined);
      await Promise.resolve();
      expect(fetcher).toHaveBeenCalledTimes(2);

      resolveSilent(responseFactory());
      await expect(pendingWrite).rejects.toMatchObject({ code: 'request_cancelled' });
      // 原受保护请求绝不发出，也不污染全局错误通知，且旧缓存与状态已清理。
      expect(fetcher.mock.calls.map(([url]) => url)).toEqual([
        '/orders/api/auth/me',
        '/orders/api/auth/me',
      ]);
      expect(runtime.errors.getSnapshot()).toBeUndefined();
      expect(runtime.queryClient.getQueryData(['roles', 1])).toBeUndefined();
      expect(runtime.auth.session!.getSnapshot().status).toBe(expectedStatus);
      if (expectedStatus === 'authenticated') {
        expect((runtime.auth.session!.getSnapshot() as { revision: number }).revision).toBe(
          initialRevision + 1,
        );
      }
      expect(events).toHaveBeenCalledWith({ type: expectedEvent });
    },
  );

  it('A2/A3 cancels waiting requests on hard recheck, logout, or caller abort without blocking auth endpoints', async () => {
    vi.useFakeTimers();
    let resolveSilent1!: (value: Response) => void;
    const pendingSilent1 = new Promise<Response>((resolve) => {
      resolveSilent1 = resolve;
    });
    let resolveSilent2!: (value: Response) => void;
    const pendingSilent2 = new Promise<Response>((resolve) => {
      resolveSilent2 = resolve;
    });
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(me(3600))
      .mockReturnValueOnce(pendingSilent1)
      .mockResolvedValueOnce(me(3600))
      .mockReturnValueOnce(pendingSilent2)
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    const runtime = await boot(fetcher);

    // 1. 静默核验等待期间被硬复核打断，原受保护请求取消且不发出。
    await vi.advanceTimersByTimeAsync(5 * 60 * 1000);
    window.dispatchEvent(new MouseEvent('click'));
    const blockedByRecheck = runtime.apiClient.post('/admin/roles', { name: 'A' });
    await runtime.auth.session!.recheck();
    resolveSilent1(me(3600));
    await expect(blockedByRecheck).rejects.toMatchObject({ code: 'request_cancelled' });
    expect(fetcher.mock.calls.map(([url]) => url)).toEqual([
      '/orders/api/auth/me',
      '/orders/api/auth/me',
      '/orders/api/auth/me',
    ]);

    // 2. 静默核验等待期间调用方主动 abort 与退出登录均不被拦截。
    await vi.advanceTimersByTimeAsync(5 * 60 * 1000);
    window.dispatchEvent(new MouseEvent('click'));
    const controller = new AbortController();
    const abortedByCaller = runtime.apiClient.get('/business/example', {
      signal: controller.signal,
    });
    const blockedByLogout = runtime.apiClient.post('/admin/roles', { name: 'B' });
    controller.abort();
    await expect(abortedByCaller).rejects.toMatchObject({ code: 'request_cancelled' });
    await runtime.auth.session!.logout();
    resolveSilent2(me(3600));
    await expect(blockedByLogout).rejects.toMatchObject({ code: 'request_cancelled' });
    expect(runtime.auth.session!.getSnapshot().status).toBe('anonymous');
    expect(fetcher.mock.calls.map(([url]) => url)).toEqual([
      '/orders/api/auth/me',
      '/orders/api/auth/me',
      '/orders/api/auth/me',
      '/orders/api/auth/me',
      '/orders/api/auth/logout',
    ]);
  });
});
