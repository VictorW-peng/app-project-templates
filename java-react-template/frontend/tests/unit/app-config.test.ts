import { describe, expect, it, vi } from 'vitest';
import { createAppConfig } from '../../src/shared/config/app-config';
import project from '../../project.json';

describe('compiled frontend config', () => {
  it('uses project identity and derives the API from the application root', () => {
    const config = createAppConfig('production', '/aiapp/orders/');
    expect(config.app).toMatchObject(project);
    expect(config.api.baseUrl).toBe('/aiapp/orders/api');
    expect(config.auth.loginPath).toBe('/login');
  });
  it('initializes offline with same-origin API and no default permissions', () => {
    const fetcher = vi.fn(() => {
      throw new Error('Unexpected network request');
    });
    vi.stubGlobal('fetch', fetcher);
    try {
      for (const environment of ['local', 'test', 'production'] as const) {
        const config = createAppConfig(environment);
        expect(config.app.env).toBe(environment);
        expect(config.api.baseUrl).toBe('/api');
        expect(config.permissions.localDefaults).toEqual([]);
        expect(config.observability.consoleLog).toBe(environment === 'local');
      }
      expect(fetcher).not.toHaveBeenCalled();
      expect(createAppConfig('production').platform.postMessageOriginAllowlist).toEqual([]);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
