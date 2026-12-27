import { describe, expect, it, vi } from 'vitest';

import { createAppRuntime } from '../../src/bootstrap/create-app-runtime';

const config = {
  app: {
    id: 'react-frontend-template',
    name: 'React Frontend Template',
    env: 'local',
    version: '0.1.0',
  },
  platform: {
    embedMode: 'standalone',
    enableThemeSync: true,
    enableAutoResize: true,
    postMessageOriginAllowlist: ['http://127.0.0.1:15010'],
  },
  api: { baseUrl: '/api', timeoutMs: 10000 },
  auth: { required: true, loginPath: '/login' },
  integration: { defaultAdapter: 'native' },
  permissions: { localDefaults: ['runtime-state:*'] },
  ui: { theme: 'light', brandColor: '#2563eb' },
  observability: { consoleLog: true },
} as const;

describe('createAppRuntime', () => {
  it.each(['pending', 'denied', 'disabled', 'error'])(
    'isolates the exact %s landing before restoring a previous session',
    async (result) => {
      history.replaceState({}, '', '/login#xj-' + result);
      const fetcher = vi.fn().mockResolvedValue(new Response(null, { status: 401 }));
      vi.stubGlobal('fetch', fetcher);
      const runtime = await createAppRuntime({
        loadConfig: vi
          .fn()
          .mockResolvedValue({
            ...config,
            auth: { ...config.auth, loginMode: 'xinjing', localLoginEnabled: false },
          }),
      });
      try {
        expect(runtime.auth.session?.getSnapshot()).toMatchObject({ status: 'isolated', result });
        await runtime.auth.session!.recheck();
        await expect(
          runtime.auth.session!.login({ username: 'ignored', password: 'mock' }),
        ).rejects.toThrow();
        expect(fetcher).not.toHaveBeenCalled();
        expect(runtime.permissions.list()).toEqual([]);
      } finally {
        runtime.auth.session?.dispose();
        runtime.router.dispose();
        history.replaceState({}, '', '/');
        vi.unstubAllGlobals();
      }
    },
  );

  it('assembles runtime dependencies before rendering', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 401 })));
    const runtime = await createAppRuntime({
      loadConfig: vi.fn().mockResolvedValue(config),
    });

    expect(runtime.config).toEqual(config);
    expect(runtime.queryClient).toBeTruthy();
    expect(runtime.integrationRegistry).toBeTruthy();
    expect(runtime.platform).toBeTruthy();
    expect(runtime.auth).toBeTruthy();
    expect(runtime.permissions.can('runtime-state:read')).toBe(false);
    expect(runtime.auth.session?.getSnapshot().status).toBe('anonymous');
    runtime.auth.session?.dispose();
    runtime.router.dispose();
    vi.unstubAllGlobals();
    expect(runtime.observability).toBeTruthy();
    expect(runtime.errors).toBeTruthy();
    expect(runtime.apiClient).toBeTruthy();
    expect(runtime.router).toBeTruthy();
  });

  it('keeps embedded auth token in memory', async () => {
    const runtime = await createAppRuntime({
      loadConfig: vi
        .fn()
        .mockResolvedValue({ ...config, platform: { ...config.platform, embedMode: 'iframe' } }),
    });

    runtime.auth.setToken('token-1');

    expect(runtime.auth.getToken()).toBe('token-1');
  });
});
