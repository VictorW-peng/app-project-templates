import type { RouterProviderProps } from 'react-router';

import { createAuthRuntime } from '../../src/platform/auth/auth-context';
import { createPlatformRuntime } from '../../src/platform/messaging/platform-runtime';
import { createQueryClient } from '../../src/bootstrap/create-query-client';
import { createRouter } from '../../src/bootstrap/create-router';
import { registerIntegrations } from '../../src/bootstrap/register-integrations';
import type { AppRuntime } from '../../src/bootstrap/create-app-runtime';
import type { RuntimeConfig } from '../../src/shared/config/runtime-config-schema';
import { createHttpClient } from '../../src/shared/api/http-client';
import { createPermissionRuntime } from '../../src/platform/permissions/permission-runtime';
import { createFrontendObservability } from '../../src/shared/observability/frontend-observability';
import { createErrorCoordinator } from '../../src/platform/errors/error-coordinator';

export const testRuntimeConfig: RuntimeConfig = {
  app: { id: 'react-frontend-template', name: 'React Frontend Template', env: 'local', version: '0.1.0' },
  platform: {
    embedMode: 'standalone',
    enableThemeSync: true,
    enableAutoResize: true,
    postMessageOriginAllowlist: ['http://127.0.0.1:15010', 'http://localhost:15010'],
  },
  api: { baseUrl: '/api', timeoutMs: 1000 },
  auth: { required: false, loginPath: '/login', tokenStorage: 'memory' },
  integration: {
    defaultAdapter: 'native',
    iframeUrl: 'https://example.com/embed',
  },
  permissions: { localDefaults: ['runtime-state:*'] },
  ui: { theme: 'light', brandColor: '#2563eb' },
  observability: { consoleLog: false },
};

export function createRuntimeFixture(
  overrides: {
    config?: Partial<RuntimeConfig>;
    router?: RouterProviderProps['router'];
  } = {},
): AppRuntime {
  const config = { ...testRuntimeConfig, ...overrides.config } as RuntimeConfig;
  const auth = createAuthRuntime(config.app.id, config.app.env, config.auth.tokenStorage);
  const platform = createPlatformRuntime({
    allowedOrigins: config.platform.postMessageOriginAllowlist,
    auth,
    initialTheme: config.ui.theme,
  });
  const { registry: integrationRegistry } = registerIntegrations(config.integration);
  const permissions = createPermissionRuntime({
    getPlatformContext: () => platform.context,
    localDefaults: config.permissions.localDefaults,
  });
  const observability = createFrontendObservability({
    consoleLog: false,
    platform,
    isEmbedded: () => false,
  });
  const errors = createErrorCoordinator({ auth, observability });
  const queryClient = createQueryClient({
    onQueryError: (error) => errors.handle(error, 'query'),
    onMutationError: (error) => errors.handle(error, 'mutation'),
  });

  return {
    config,
    queryClient,
    integrationRegistry,
    platform,
    auth,
    permissions,
    observability,
    errors,
    apiClient: createHttpClient({
      baseUrl: config.api.baseUrl,
      timeoutMs: config.api.timeoutMs,
      getToken: auth.getToken,
    }),
    router: overrides.router ?? createRouter({ initialEntries: ['/app'] }),
  };
}
