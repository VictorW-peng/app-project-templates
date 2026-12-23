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
      element: (
        <AuthGuard>
          <Navigate to={ROUTES.systemUsers} replace />
        </AuthGuard>
      ),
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
    {
      path: ROUTES.systemDictionaries,
      hydrateFallbackElement: <p aria-busy="true">正在加载字典管理…</p>,
      lazy: async () => {
        const [{ AppShell }, { DictionariesPage }] = await Promise.all([
          import('../shells/AppShell'),
          import('../../modules/system/DictionariesPage'),
        ]);
        return {
          Component: () => (
            <AuthGuard>
              <AppShell pageTitle="字典管理">
                <DictionariesPage />
              </AppShell>
            </AuthGuard>
          ),
        };
      },
    },
    {
      path: `${ROUTES.systemDictionaryData}/:dictId?`,
      hydrateFallbackElement: <p aria-busy="true">正在加载字典数据…</p>,
      lazy: async () => {
        const [{ AppShell }, { DictionaryDataPage }] = await Promise.all([
          import('../shells/AppShell'),
          import('../../modules/system/DictionaryDataPage'),
        ]);
        return {
          Component: () => (
            <AuthGuard>
              <AppShell pageTitle="字典数据">
                <DictionaryDataPage />
              </AppShell>
            </AuthGuard>
          ),
        };
      },
    },
    {
      path: ROUTES.systemConfigs,
      hydrateFallbackElement: <p aria-busy="true">正在加载参数设置…</p>,
      lazy: async () => {
        const [{ AppShell }, { ConfigsPage }] = await Promise.all([
          import('../shells/AppShell'),
          import('../../modules/system/ConfigsPage'),
        ]);
        return {
          Component: () => (
            <AuthGuard>
              <AppShell pageTitle="参数设置">
                <ConfigsPage />
              </AppShell>
            </AuthGuard>
          ),
        };
      },
    },
    {
      path: ROUTES.operationLogs,
      hydrateFallbackElement: <p aria-busy="true">正在加载操作日志…</p>,
      lazy: async () => {
        const [{ AppShell }, { OperationLogsPage }] = await Promise.all([
          import('../shells/AppShell'),
          import('../../modules/monitor/OperationLogsPage'),
        ]);
        return {
          Component: () => (
            <AuthGuard>
              <AppShell pageTitle="操作日志">
                <OperationLogsPage />
              </AppShell>
            </AuthGuard>
          ),
        };
      },
    },
    {
      path: ROUTES.loginLogs,
      hydrateFallbackElement: <p aria-busy="true">正在加载登录日志…</p>,
      lazy: async () => {
        const [{ AppShell }, { LoginLogsPage }] = await Promise.all([
          import('../shells/AppShell'),
          import('../../modules/monitor/LoginLogsPage'),
        ]);
        return {
          Component: () => (
            <AuthGuard>
              <AppShell pageTitle="登录日志">
                <LoginLogsPage />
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
      path: '*',
      element: <Navigate to={ROUTES.app} replace />,
    },
  ];
}
