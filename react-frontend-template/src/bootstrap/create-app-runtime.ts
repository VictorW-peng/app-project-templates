import type { QueryClient } from '@tanstack/react-query';

import type { IntegrationRegistry } from '../integrations/registry/integration-registry';
import { createBrowserSession } from '../base/auth/browser-session';
import {
  createAuthRuntime,
  createBrowserAuthRuntime,
  type AuthRuntime,
} from '../base/auth/auth-context';
import { authUserSchema, createAuthApi } from '../base/auth/auth-api';
import { createErrorCoordinator, type ErrorCoordinator } from '../base/errors/error-coordinator';
import { createPlatformRuntime, type PlatformRuntime } from '../base/messaging/platform-runtime';
import {
  createPermissionRuntime,
  type PermissionRuntime,
} from '../base/permissions/permission-runtime';
import { createHttpClient } from '../shared/api/http-client';
import type { RuntimeConfig } from '../shared/config/runtime-config-schema';
import {
  createFrontendObservability,
  type FrontendObservability,
} from '../shared/observability/frontend-observability';
import { deploymentPaths } from '../shared/config/deployment-paths';
import { captureQueries, createQueryClient } from './create-query-client';
import { loadRuntimeConfig } from './load-runtime-config';
import { createRouter, type AppRouter } from './create-router';
import { registerIntegrations } from './register-integrations';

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
  const config = await (options.loadConfig ?? loadRuntimeConfig)();
  const embedded = config.platform.embedMode === 'iframe';
  const apiClient = createHttpClient({
    baseUrl: config.api.baseUrl,
    timeoutMs: config.api.timeoutMs,
    getToken: embedded ? () => auth.getToken() : undefined,
    getSessionSignal: (protectedRequest) => session?.getSignal(protectedRequest),
    onAccessError: (error, sourcePath) => {
      if (!session) return;
      session.handleAccessError(error, sourcePath);
      if (error.status === 403 && sourcePath !== window.location.pathname) return;
      errors.handle(error, 'http');
    },
  });
  const session = embedded
    ? undefined
    : createBrowserSession({
        appId: config.app.id,
        xinjing:
          config.auth.loginMode === 'xinjing'
            ? {
                base: deploymentPaths(import.meta.env.BASE_URL).base,
                allowLocal: config.auth.localLoginEnabled === true,
              }
            : undefined,
        environment: config.app.env,
        api: createAuthApi(apiClient),
        reset: () => {
          queryClient.clear();
          errors.clear();
        },
        capture: () => captureQueries(queryClient),
      });
  const auth = session
    ? createBrowserAuthRuntime(session)
    : createAuthRuntime(config.app.id, config.app.env, config.auth.tokenStorage);
  const platform = createPlatformRuntime({
    enabled: embedded,
    allowedOrigins: config.platform.postMessageOriginAllowlist,
    auth,
    initialTheme: config.ui.theme,
  });
  const permissions = createPermissionRuntime(
    session
      ? {
          getSessionPermissions: () => {
            const current = session.getSnapshot();
            return current.status === 'authenticated' ? current.user.permissions : [];
          },
        }
      : {
          getPlatformContext: () => platform.context,
          localDefaults: config.permissions.localDefaults,
        },
  );
  const observability = createFrontendObservability({
    consoleLog: config.observability.consoleLog,
    platform,
  });
  const errors = createErrorCoordinator({ auth, observability });
  const queryClient = createQueryClient({
    onQueryError: (error) => errors.handle(error, 'query'),
    onMutationError: (error) => errors.handle(error, 'mutation'),
  });
  if (session) await session.start();
  else if (auth.getToken()) {
    try {
      const body = await apiClient.get<{ user: unknown }>('/auth/me');
      const user = authUserSchema.parse(body.user);
      platform.setContext({
        userName: user.display_name,
        username: user.username,
        roles: user.roles,
        permissions: user.permissions,
      });
    } catch {
      auth.clearToken();
      if ('emitRestoreFailed' in auth) auth.emitRestoreFailed();
      platform.setContext({});
    }
  }
  const { registry: integrationRegistry } = registerIntegrations(config.integration);
  const router = createRouter({
    embedMode: config.platform.embedMode,
    loginPath: config.auth.loginPath,
  });

  if (session) {
    let previous = router.state.matches.at(-1)?.route.handle?.area;
    router.subscribe(({ matches }) => {
      const area = matches.at(-1)?.route.handle?.area;
      const returning = previous === 'management' && area === 'business';
      previous = area;
      if (returning && session.getSnapshot().status === 'authenticated') void session.revalidate();
    });
  }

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
