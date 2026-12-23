import { lazy } from 'react';
import { Navigate, type RouteObject } from 'react-router';

import { AuthGuard } from '../../shared/components/auth-guard/AuthGuard';
import { AppShell } from '../shells/AppShell';
import { appModules } from './registry';
import type { AppModule, ModuleRoute } from './module-contract';
import { ROUTES } from '../routes/route-constants';

const fallbackElement = <p aria-busy="true">正在加载页面…</p>;

function wrapRoute(route: ModuleRoute): RouteObject['lazy'] {
  return async () => {
    const Module = lazy(route.component);
    const needsGuard = !route.public;
    const needsShell = route.shell !== false;
    const Component = needsGuard
      ? needsShell
        ? () => (
            <AuthGuard>
              <AppShell>
                <Module />
              </AppShell>
            </AuthGuard>
          )
        : () => (
            <AuthGuard>
              <Module />
            </AuthGuard>
          )
      : () => <Module />;
    return { Component };
  };
}

function toRouteObject(route: ModuleRoute): RouteObject {
  return {
    path: route.path.replace(/^\//, ''),
    hydrateFallbackElement: fallbackElement,
    lazy: wrapRoute(route),
  };
}

export interface AppRouteOptions {
  /** iframe 嵌入形态才注册 /embed 平台路由。 */
  embedMode: 'standalone' | 'iframe';
  loginPath: string;
}

/**
 * 由注册表生成路由：/login（平台）+ 模块路由（自动守卫与壳）+ 嵌入路由 + 兜底。
 */
export function createAppRouteObjects(options: AppRouteOptions): RouteObject[] {
  const activeModules = appModules.filter((module: AppModule) => !module.devOnly || import.meta.env.DEV);
  const moduleRoutes = activeModules.flatMap((module) => module.routes.map(toRouteObject));

  const embedRoutes: RouteObject[] =
    options.embedMode === 'iframe'
      ? [
          {
            path: ROUTES.embed.slice(1),
            hydrateFallbackElement: fallbackElement,
            lazy: async () => {
              const { EmbedRoute } = await import('../routes/EmbedRoute');
              return { Component: EmbedRoute };
            },
          },
        ]
      : [];

  return [
    {
      path: options.loginPath.slice(1),
      hydrateFallbackElement: fallbackElement,
      lazy: async () => {
        const { LoginPage } = await import('../../platform/auth/login-page/LoginPage');
        return { Component: LoginPage };
      },
    },
    ...moduleRoutes,
    ...embedRoutes,
    { path: '*', element: <Navigate to={ROUTES.app} replace /> },
  ];
}