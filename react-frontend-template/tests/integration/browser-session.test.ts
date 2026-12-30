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

  it('masks on focus, clears cache and ignores late successes and failures across a switch', async () => {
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
    window.dispatchEvent(new Event('focus'));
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

  it('isolates query cache on focus, restores invalidated data for same access, and isolates late mutations', async () => {
    let resolveMe!: (value: Response) => void;
    let rejectMutation!: (cause: Error) => void;
    const pendingMe = new Promise<Response>((resolve) => {
      resolveMe = resolve;
    });
    const lateMutation = new Promise<Response>((_, reject) => {
      rejectMutation = reject;
    });
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(me())
      .mockReturnValueOnce(lateMutation)
      .mockReturnValueOnce(pendingMe);
    const runtime = await boot(fetcher);
    const events = vi.fn();
    runtime.auth.subscribe(events);
    runtime.queryClient.setQueryData(['roles', 1], { rows: [{ id: 1 }], total: 1 });
    const mutation = runtime.queryClient.getMutationCache().build(runtime.queryClient, {
      mutationFn: () => runtime.apiClient.put('/admin/roles/1/permissions', { permissions: [] }),
    });
    const pendingWrite = mutation.execute(undefined);
    await vi.waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));

    window.dispatchEvent(new Event('focus'));
    expect(runtime.permissions.list()).toEqual([]);
    expect(runtime.queryClient.getQueryData(['roles', 1])).toBeUndefined();
    await expect(runtime.apiClient.get('/admin/roles')).rejects.toMatchObject({
      code: 'request_cancelled',
    });

    resolveMe(me());
    await vi.waitFor(() =>
      expect(runtime.auth.session!.getSnapshot().status).toBe('authenticated'),
    );
    expect(runtime.queryClient.getQueryData(['roles', 1])).toEqual({ rows: [{ id: 1 }], total: 1 });
    expect(runtime.queryClient.getQueryState(['roles', 1])?.isInvalidated).toBe(true);
    expect(events).not.toHaveBeenCalled();

    rejectMutation(new TypeError('late'));
    await expect(pendingWrite).rejects.toMatchObject({ code: 'request_cancelled' });
    expect(runtime.errors.getSnapshot()).toBeUndefined();
  });

  it('keeps the original stash across consecutive focus events and discards it on hard reset or failure', async () => {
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
    let resolveFirst!: (value: Response) => void;
    let resolveSecond!: (value: Response) => void;
    const first = new Promise<Response>((resolve) => {
      resolveFirst = resolve;
    });
    const second = new Promise<Response>((resolve) => {
      resolveSecond = resolve;
    });
    let finishOvertaken!: (value: Response) => void;
    const overtaken = new Promise<Response>((resolve) => {
      finishOvertaken = resolve;
    });
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(me())
      .mockReturnValueOnce(first)
      .mockReturnValueOnce(second)
      .mockResolvedValueOnce(denied(500))
      .mockResolvedValueOnce(me())
      .mockReturnValueOnce(overtaken)
      .mockResolvedValueOnce(me());
    const runtime = await boot(fetcher);
    runtime.queryClient.setQueryData(['roles', 1], { rows: [{ id: 1 }], total: 1 });

    window.dispatchEvent(new Event('focus'));
    window.dispatchEvent(new Event('focus'));
    expect(runtime.queryClient.getQueryData(['roles', 1])).toBeUndefined();
    resolveSecond(me());
    resolveFirst(denied());
    await vi.waitFor(() =>
      expect(runtime.auth.session!.getSnapshot().status).toBe('authenticated'),
    );
    expect(runtime.queryClient.getQueryData(['roles', 1])).toEqual({ rows: [{ id: 1 }], total: 1 });

    // 核验失败后丢弃暂存，后续重试不恢复旧数据
    window.dispatchEvent(new Event('focus'));
    await vi.waitFor(() => expect(runtime.auth.session!.getSnapshot().status).toBe('failed'));
    expect(runtime.queryClient.getQueryData(['roles', 1])).toBeUndefined();
    await runtime.auth.session!.recheck();
    expect(runtime.queryClient.getQueryData(['roles', 1])).toBeUndefined();

    // 即便广播确认的是同一成员，先前的例行复核也不能再恢复原缓存。
    const events = vi.fn();
    runtime.auth.subscribe(events);
    runtime.queryClient.setQueryData(['roles', 1], { rows: [{ id: 2 }], total: 1 });
    const checking = runtime.auth.session!.revalidate();
    channels[0].onmessage!({ data: 'recheck' });
    expect(events).toHaveBeenCalledWith({ type: 'invalidated' });
    await vi.waitFor(() =>
      expect(runtime.auth.session!.getSnapshot().status).toBe('authenticated'),
    );
    finishOvertaken(me());
    await checking;
    expect(runtime.queryClient.getQueryData(['roles', 1])).toBeUndefined();
  });

  it('discards the old list when the previous session expires during verification', async () => {
    vi.useFakeTimers();
    let finish!: (value: Response) => void;
    const pending = new Promise<Response>((resolve) => {
      finish = resolve;
    });
    const runtime = await boot(vi.fn().mockResolvedValueOnce(me(1)).mockReturnValueOnce(pending));
    const events = vi.fn();
    runtime.auth.subscribe(events);
    runtime.queryClient.setQueryData(['roles', 1], ['old']);
    const checking = runtime.auth.session!.revalidate();
    await vi.advanceTimersByTimeAsync(1100);
    finish(me());
    await checking;
    expect(runtime.auth.session!.getSnapshot().status).toBe('authenticated');
    expect(events).toHaveBeenCalledWith({ type: 'invalidated' });
    expect(runtime.queryClient.getQueryData(['roles', 1])).toBeUndefined();
  });

  it('retains the last good response after a failed background refresh', async () => {
    const runtime = await boot(vi.fn().mockImplementation(async () => me()));
    const queryKey = ['roles', 1];
    runtime.queryClient.setQueryData(queryKey, ['cached']);
    await expect(
      runtime.queryClient.fetchQuery({
        queryKey,
        queryFn: async () => {
          throw new Error('offline');
        },
        retry: false,
      }),
    ).rejects.toThrow('offline');
    await runtime.auth.session!.revalidate();
    expect(runtime.queryClient.getQueryState(queryKey)).toMatchObject({
      data: ['cached'],
      status: 'success',
      isInvalidated: true,
    });
  });

  it('never restores cached data on permission change, hard recheck, or expired session', async () => {
    vi.useFakeTimers();
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(me(5))
      .mockResolvedValueOnce(Response.json({ user: { ...user, roles: ['viewer'] }, expires_in: 5 }))
      .mockResolvedValueOnce(Response.json({ user: { ...user, roles: ['viewer'] }, expires_in: 5 }))
      .mockResolvedValueOnce(
        Response.json({ user: { ...user, roles: ['viewer'] }, expires_in: 5 }),
      );
    const runtime = await boot(fetcher);
    const events = vi.fn();
    runtime.auth.subscribe(events);

    runtime.queryClient.setQueryData(['roles', 1], { rows: [{ id: 1 }], total: 1 });
    window.dispatchEvent(new Event('focus'));
    await vi.waitFor(() =>
      expect(runtime.auth.session!.getSnapshot().status).toBe('authenticated'),
    );
    expect(runtime.queryClient.getQueryData(['roles', 1])).toBeUndefined();
    expect(events).toHaveBeenCalledWith({ type: 'invalidated' });

    events.mockClear();
    runtime.queryClient.setQueryData(['roles', 1], { rows: [{ id: 2 }], total: 1 });
    await runtime.auth.session!.recheck();
    expect(runtime.queryClient.getQueryData(['roles', 1])).toBeUndefined();
    expect(events).toHaveBeenCalledWith({ type: 'invalidated' });

    events.mockClear();
    runtime.queryClient.setQueryData(['roles', 1], { rows: [{ id: 3 }], total: 1 });
    await vi.advanceTimersByTimeAsync(5000);
    expect(runtime.queryClient.getQueryData(['roles', 1])).toBeUndefined();
    expect(events).toHaveBeenCalledWith({ type: 'invalidated' });
  });
});
