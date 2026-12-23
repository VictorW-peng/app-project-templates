import { Navigate, type RouteObject } from 'react-router';

import { AuthGuard } from '../../shared/components/auth-guard/AuthGuard';
import { ROUTES } from './route-constants';

export function createAppRouteObjects(): RouteObject[] {
  return [
    {
      path: ROUTES.login,
      hydrateFallbackElement: <p aria-busy="true">正在加载登录页…</p>,
      lazy: async () => {
        const { LoginPage } = await import('../../modules/auth/LoginPage');
        return { Component: LoginPage };
      },
    },
    {
      path: ROUTES.app,
      hydrateFallbackElement: <p aria-busy="true">正在加载应用首页…</p>,
      lazy: async () => {
        const [{ AppShell }, { HomePage }] = await Promise.all([
          import('../shells/AppShell'),
          import('../../modules/home/HomePage'),
        ]);
        return {
          Component: () => (
            <AuthGuard>
              <AppShell>
                <HomePage />
              </AppShell>
            </AuthGuard>
          ),
        };
      },
    },
    {
      path: ROUTES.integrations,
      hydrateFallbackElement: <p aria-busy="true">正在加载平台接入…</p>,
      lazy: async () => {
        const [{ AppShell }, { IntegrationDemoPage }] = await Promise.all([
          import('../shells/AppShell'),
          import('../../modules/integration-demo/IntegrationDemoPage'),
        ]);
        return {
          Component: () => (
            <AuthGuard>
              <AppShell>
                <IntegrationDemoPage />
              </AppShell>
            </AuthGuard>
          ),
        };
      },
    },
    {
      path: ROUTES.system,
      hydrateFallbackElement: <p aria-busy="true">正在加载系统概览…</p>,
      lazy: async () => {
        const [{ AppShell }, { SystemOverviewPage }] = await Promise.all([
          import('../shells/AppShell'),
          import('../../modules/system/SystemOverviewPage'),
        ]);
        return {
          Component: () => (
            <AuthGuard>
              <AppShell pageTitle="系统概览">
                <SystemOverviewPage />
              </AppShell>
            </AuthGuard>
          ),
        };
      },
    },
    {
      path: ROUTES.systemUsers,
      hydrateFallbackElement: <p aria-busy="true">正在加载用户管理…</p>,
      lazy: async () => {
        const [{ AppShell }, { UsersPage }] = await Promise.all([
          import('../shells/AppShell'),
          import('../../modules/system/UsersPage'),
        ]);
        return {
          Component: () => (
            <AuthGuard>
              <AppShell pageTitle="用户管理">
                <UsersPage />
              </AppShell>
            </AuthGuard>
          ),
        };
      },
    },
    {
      path: ROUTES.systemRoles,
      hydrateFallbackElement: <p aria-busy="true">正在加载角色管理…</p>,
      lazy: async () => {
        const [{ AppShell }, { RolesPage }] = await Promise.all([
          import('../shells/AppShell'),
          import('../../modules/system/RolesPage'),
        ]);
        return {
          Component: () => (
            <AuthGuard>
              <AppShell pageTitle="角色管理">
                <RolesPage />
              </AppShell>
            </AuthGuard>
          ),
        };
      },
    },
    {
      path: ROUTES.systemDepartments,
      hydrateFallbackElement: <p aria-busy="true">正在加载部门管理…</p>,
      lazy: async () => {
        const [{ AppShell }, { DepartmentsPage }] = await Promise.all([
          import('../shells/AppShell'),
          import('../../modules/system/DepartmentsPage'),
        ]);
        return {
          Component: () => (
            <AuthGuard>
              <AppShell pageTitle="部门管理">
                <DepartmentsPage />
              </AppShell>
            </AuthGuard>
          ),
        };
      },
    },
    {
      path: ROUTES.systemMenus,
      hydrateFallbackElement: <p aria-busy="true">正在加载菜单权限…</p>,
      lazy: async () => {
        const [{ AppShell }, { MenusPage }] = await Promise.all([
          import('../shells/AppShell'),
          import('../../modules/system/MenusPage'),
        ]);
        return {
          Component: () => (
            <AuthGuard>
              <AppShell pageTitle="菜单权限">
                <MenusPage />
              </AppShell>
            </AuthGuard>
          ),
        };
      },
    },
    ...(import.meta.env.DEV
      ? [
          {
            path: ROUTES.referenceExamples,
            hydrateFallbackElement: <p aria-busy="true">正在加载开发样例…</p>,
            lazy: async () => {
              const [{ AppShell }, { ReferenceExamplesPage }] = await Promise.all([
                import('../shells/AppShell'),
                import('../../modules/reference-examples/ReferenceExamplesPage'),
              ]);

              return {
                Component: () => (
                  <AuthGuard>
                    <AppShell title="Ant Design 业务样例">
                      <ReferenceExamplesPage />
                    </AppShell>
                  </AuthGuard>
                ),
              };
            },
          } satisfies RouteObject,
        ]
      : []),
    {
      path: ROUTES.embed,
      hydrateFallbackElement: <p aria-busy="true">正在加载嵌入页面…</p>,
      lazy: async () => {
        const [{ EmbedShell }, { HomePage }] = await Promise.all([
          import('../shells/EmbedShell'),
          import('../../modules/home/HomePage'),
        ]);
        return {
          Component: () => (
            <EmbedShell>
              <HomePage />
            </EmbedShell>
          ),
        };
      },
    },
    {
      path: ROUTES.error,
      hydrateFallbackElement: <p aria-busy="true">正在加载错误页面…</p>,
      lazy: async () => {
        const [{ AppShell }, { ErrorPage }] = await Promise.all([
          import('../shells/AppShell'),
          import('../../modules/error/ErrorPage'),
        ]);
        return {
          Component: () => (
            <AuthGuard>
              <AppShell>
                <ErrorPage
                  title="Application error"
                  message="A controlled error page is available."
                />
              </AppShell>
            </AuthGuard>
          ),
        };
      },
    },
    {
      path: '*',
      element: <Navigate to={ROUTES.app} replace />,
    },
  ];
}
