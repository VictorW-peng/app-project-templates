import type { QueryClient } from '@tanstack/react-query';

import type { IntegrationRegistry } from '../integrations/registry/integration-registry';
import { createAuthRuntime, type AuthRuntime } from '../platform/auth/auth-context';
import {
  createErrorCoordinator,
  type ErrorCoordinator,
} from '../platform/errors/error-coordinator';
import {
  createPlatformRuntime,
  type PlatformRuntime,
} from '../platform/messaging/platform-runtime';
import {
  createPermissionRuntime,
  type PermissionRuntime,
} from '../platform/permissions/permission-runtime';
import { createHttpClient } from '../shared/api/http-client';
import type { RuntimeConfig } from '../shared/config/runtime-config-schema';
import {
  createFrontendObservability,
  type FrontendObservability,
} from '../shared/observability/frontend-observability';
import { createQueryClient } from './create-query-client';
import { createAppConfig } from '../shared/config/app-config';
import { createRouter, type AppRouter } from './create-router';
import { registerIntegrations } from './register-integrations';
import { createAuthApi } from '../modules/auth/auth-api';

export interface AppRuntime {
  config: RuntimeConfig;
  queryClient: QueryClient;
  integrationRegistry: IntegrationRegistry;
  platform: PlatformRuntime;
  auth: AuthRuntime;
  permissions: PermissionRuntime;
  observability: FrontendObservability;
  errors: ErrorCoordinator;
  apiClient: ReturnType<typeof createHttpClient>;
  router: AppRouter;
}

export async function createAppRuntime(
  options: {
    loadConfig?: () => Promise<RuntimeConfig>;
  } = {},
): Promise<AppRuntime> {
  const config = options.loadConfig
    ? await options.loadConfig()
    : createAppConfig(import.meta.env.APP_ENV);
  const auth = createAuthRuntime(config.app.id, config.app.env);
  const platform = createPlatformRuntime({
    allowedOrigins: config.platform.postMessageOriginAllowlist,
    auth,
    initialTheme: config.ui.theme,
  });
  const permissions = createPermissionRuntime({
    getPlatformContext: () => platform.context,
    localDefaults: config.permissions.localDefaults,
  });
  const observability = createFrontendObservability({
    consoleLog: config.observability.consoleLog,
    platform,
  });
  const errors = createErrorCoordinator({ auth, observability });
  const queryClient = createQueryClient({
    onQueryError: (error) => errors.handle(error, 'query'),
    onMutationError: (error) => errors.handle(error, 'mutation'),
  });
  const apiClient = createHttpClient({
    baseUrl: config.api.baseUrl,
    timeoutMs: config.api.timeoutMs,
    getToken: auth.getToken,
  });
  await restoreAuthenticatedContext({ auth, apiClient, platform });
  const { registry: integrationRegistry } = registerIntegrations(config.integration);
  const router = createRouter();

  return {
    config,
    queryClient,
    integrationRegistry,
    platform,
    auth,
    permissions,
    observability,
    errors,
    apiClient,
    router,
  };
}

async function restoreAuthenticatedContext({
  auth,
  apiClient,
  platform,
}: Pick<AppRuntime, 'auth' | 'apiClient' | 'platform'>): Promise<void> {
  if (!auth.getToken()) return;

  try {
    const authApi = createAuthApi(apiClient);
    const [user, routers] = await Promise.all([authApi.currentUser(), authApi.routers()]);
    platform.setContext({
      userName: user.displayName,
      username: user.username,
      roles: user.roles,
      permissions: user.permissions,
      routers,
    });
  } catch {
    auth.clearToken();
    platform.setContext({});
  }
}
