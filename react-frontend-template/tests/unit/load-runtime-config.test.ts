import { describe, expect, it, vi } from 'vitest';

import { loadRuntimeConfig, RuntimeConfigLoadError } from '../../src/bootstrap/load-runtime-config';

const validConfig = {
  app: { id: 'react-frontend-template', name: 'React Frontend Template', env: 'local', version: '0.1.0' },
  platform: {
    embedMode: 'standalone',
    enableThemeSync: true,
    enableAutoResize: true,
    postMessageOriginAllowlist: ['http://127.0.0.1:15010'],
  },
  api: { baseUrl: '/api', timeoutMs: 10000 },
  auth: { required: false, loginPath: '/login', tokenStorage: 'memory' },
  integration: { defaultAdapter: 'native' },
  permissions: { localDefaults: ['runtime-state:*'] },
  ui: { theme: 'light', brandColor: '#2563eb' },
  observability: { consoleLog: true },
};

describe('loadRuntimeConfig', () => {
  it('fetches and returns a valid runtime config', async () => {
    const fetcher = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(validConfig),
    });

    await expect(loadRuntimeConfig({ fetcher })).resolves.toEqual(validConfig);
    expect(fetcher).toHaveBeenCalledWith('/runtime-config.json');
  });

  it('throws a typed error for invalid config', async () => {
    const fetcher = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ ...validConfig, app: undefined }),
    });

    await expect(loadRuntimeConfig({ fetcher })).rejects.toBeInstanceOf(RuntimeConfigLoadError);
  });

  it('loads configuration and derives the API under the application prefix', async () => {
    const fetcher = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(validConfig),
    });
    const result = await loadRuntimeConfig({ fetcher, publicPath: '/aiapp/python/' });
    expect(fetcher).toHaveBeenCalledWith('/aiapp/python/runtime-config.json');
    expect(result.api.baseUrl).toBe('/aiapp/python/api');
    expect(validConfig.api.baseUrl).toBe('/api');
  });

  it('throws a typed error for network failure', async () => {
    const fetcher = vi.fn().mockResolvedValue({
      ok: false,
      status: 404,
      json: () => Promise.resolve({}),
    });

    await expect(loadRuntimeConfig({ fetcher })).rejects.toMatchObject({
      code: 'runtime_config_fetch_failed',
    });
  });
});
