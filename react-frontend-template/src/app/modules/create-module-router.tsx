import { lazy } from 'react';
import { Navigate, type RouteObject } from 'react-router';

import { AuthGuard } from '../../shared/components/auth-guard/AuthGuard';
import { AppShell } from '../shells/AppShell';
import { activeModules } from './registry';
import type { ModuleRoute } from './module-contract';
import { PermissionGuard } from '../../shared/components/permission-guard/PermissionGuard';
import { ROUTES } from '../routes/route-constants';

const fallbackElement = <p aria-busy="true">正在加载页面…</p>;

function wrapRoute(route: ModuleRoute): RouteObject['lazy'] {
  return async () => {
    const Module = lazy(route.component);
    const page = route.permission ? (
      <PermissionGuard permission={route.permission}>
        <Module />
      </PermissionGuard>
    ) : (
      <Module />
    );
    const needsGuard = !route.public || Boolean(route.permission);
    const Component = needsGuard
      ? () => (
          <AuthGuard>
            {route.shell === false ? page : <AppShell route={route}>{page}</AppShell>}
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
    handle: {
      area: route.managementPermission ? 'management' : route.public ? 'public' : 'business',
    },
    lazy: wrapRoute(route),
  };
}

export interface AppRouteOptions {
  /** iframe 嵌入形态才注册 /embed 基座路由。 */
  embedMode: 'standalone' | 'iframe';
  loginPath: string;
}

/**
 * 由注册表生成路由：/login（基座）+ 模块路由（自动守卫与壳）+ 嵌入路由 + 兜底。
 */
export function createAppRouteObjects(options: AppRouteOptions): RouteObject[] {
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
        const { LoginPage } = await import('../../base/auth/login-page/LoginPage');
        return { Component: LoginPage };
      },
    },
    ...moduleRoutes,
    ...embedRoutes,
    { path: '*', element: <Navigate to={ROUTES.app} replace /> },
  ];
}
