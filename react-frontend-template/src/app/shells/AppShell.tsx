import { useMemo } from 'react';

import { Menu } from 'antd';
import type { MenuProps } from 'antd';
import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router';

import { appModules } from '../modules/registry';
import { useAppRuntime } from '../providers/app-runtime-provider';
import { ShellLayout } from './ShellLayout';
import { UserMenu } from './UserMenu';

/**
 * 极简应用壳：品牌区 + 模块导航插槽 + 内容区 + 用户菜单。
 * 导航项来自模块注册表的 nav 声明并按权限码过滤；壳不承载任何管理面概念。
 */
export function AppShell({ children, pageTitle }: { children: ReactNode; pageTitle?: string }) {
  const runtime = useAppRuntime();
  const location = useLocation();

  const navigationItems = useMemo<MenuProps['items']>(() => {
    return appModules
      .filter((module) => (!module.devOnly || import.meta.env.DEV) && module.nav)
      .flatMap((module) => module.nav ?? [])
      .filter((item) => !item.permission || runtime.permissions.can(item.permission))
      .map((item) => ({ key: item.path, label: <Link to={item.path}>{item.label}</Link> }));
  }, [runtime.permissions]);

  const selectedKey = useMemo(
    () => findSelectedKey(navigationItems, location.pathname),
    [navigationItems, location.pathname],
  );

  return (
    <ShellLayout
      title={runtime.config.app.name}
      headerTitle={pageTitle ?? runtime.config.app.name}
      navigation={(
        <nav className="shell-layout__navigation" aria-label="应用导航">
          <Menu
            className="shell-navigation"
            mode="inline"
            selectedKeys={selectedKey ? [selectedKey] : []}
            items={navigationItems}
          />
        </nav>
      )}
      headerActions={<UserMenu />}
    >
      {children}
    </ShellLayout>
  );
}

function findSelectedKey(items: MenuProps['items'], pathname: string): string | undefined {
  for (const item of items ?? []) {
    if (!item || typeof item !== 'object' || !('key' in item) || item.key == null) continue;
    const key = String(item.key);
    if (pathname === key || pathname.startsWith(`${key}/`)) return key;
  }
  return undefined;
}