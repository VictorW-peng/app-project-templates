import { describe, expect, it, vi } from 'vitest';

import { createAppRuntime } from '../../src/bootstrap/create-app-runtime';

const config = {
  app: { id: 'java-react-template', name: 'Java React Template', env: 'local', version: '0.1.0' },
  platform: {
    embedMode: 'standalone',
    enableThemeSync: true,
    enableAutoResize: true,
    postMessageOriginAllowlist: ['http://127.0.0.1:8001'],
  },
  api: { baseUrl: '/api', timeoutMs: 10000 },
  auth: { required: false, loginPath: '/login' },
  integration: { defaultAdapter: 'native' },
  permissions: { localDefaults: ['runtime-state:*'] },
  ui: { theme: 'light', brandColor: '#2563eb' },
  observability: { consoleLog: true },
} as const;

describe('createAppRuntime', () => {
  it('assembles runtime dependencies before rendering', async () => {
    const runtime = await createAppRuntime({
      loadConfig: vi.fn().mockResolvedValue(config),
    });

    expect(runtime.config).toEqual(config);
    expect(runtime.queryClient).toBeTruthy();
    expect(runtime.integrationRegistry).toBeTruthy();
    expect(runtime.platform).toBeTruthy();
    expect(runtime.auth).toBeTruthy();
    expect(runtime.permissions.can('runtime-state:read')).toBe(true);
    expect(runtime.observability).toBeTruthy();
    expect(runtime.errors).toBeTruthy();
    expect(runtime.apiClient).toBeTruthy();
    expect(runtime.router).toBeTruthy();
  });

  it('uses the configured application and environment for session storage', async () => {
    const runtime = await createAppRuntime({
      loadConfig: vi.fn().mockResolvedValue({ ...config, app: { ...config.app, id: 'orders', env: 'production' } }),
    });

    runtime.auth.setToken('token-1');

    expect(runtime.auth.getToken()).toBe('token-1');
    expect(window.sessionStorage.getItem('orders.production.token')).toBe('token-1');
    expect(window.sessionStorage.getItem('java-react-template.local.token')).toBeNull();
  });
});
