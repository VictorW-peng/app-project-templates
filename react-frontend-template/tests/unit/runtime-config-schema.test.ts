import { describe, expect, it } from 'vitest';

import { runtimeConfigSchema } from '../../src/shared/config/runtime-config-schema';

const validConfig = {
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
  api: {
    baseUrl: '/api',
    timeoutMs: 10000,
  },
  auth: {
    required: true,
    loginPath: '/login',
  },
  integration: {
    defaultAdapter: 'native',
    iframeUrl: 'https://example.com/embed',
  },
  permissions: {
    localDefaults: [],
  },
  ui: {
    theme: 'light',
    brandColor: '#2563eb',
  },
  observability: {
    consoleLog: true,
  },
};

describe('runtimeConfigSchema', () => {
  it('parses a valid runtime config', () => {
    expect(runtimeConfigSchema.parse(validConfig)).toEqual(validConfig);
  });

  it.each(['app', 'platform', 'api', 'auth', 'integration', 'permissions', 'ui', 'observability'])(
    'rejects config missing %s group',
    (group) => {
      const config = { ...validConfig };
      delete config[group as keyof typeof validConfig];

      expect(() => runtimeConfigSchema.parse(config)).toThrow();
    },
  );

  it('rejects unknown adapter values', () => {
    expect(() =>
      runtimeConfigSchema.parse({
        ...validConfig,
        integration: { ...validConfig.integration, defaultAdapter: 'unknown' },
      }),
    ).toThrow();
  });

  it.each(['api', '/', '//host/api', '/api/', 'ftp://example.com/api', 'https://other.test/api'])(
    'rejects invalid API base URL %s',
    (baseUrl) => {
      expect(() =>
        runtimeConfigSchema.parse({ ...validConfig, api: { ...validConfig.api, baseUrl } }),
      ).toThrow();
    },
  );

  it('rejects unknown configuration fields', () => {
    expect(() => runtimeConfigSchema.parse({ ...validConfig, legacyOption: true })).toThrow();
  });

  it.each([{ required: false }, { tokenStorage: 'session-storage' }])(
    'forbids standalone overrides %o',
    (auth) => {
      expect(() =>
        runtimeConfigSchema.parse({ ...validConfig, auth: { ...validConfig.auth, ...auth } }),
      ).toThrow();
    },
  );

  it.each(['local', 'test', 'production'])(
    'rejects local default permissions in %s',
    (environment) => {
      expect(() =>
        runtimeConfigSchema.parse({
          ...validConfig,
          app: { ...validConfig.app, env: environment },
          permissions: { localDefaults: ['runtime-state:*'] },
        }),
      ).toThrow();
    },
  );
});
