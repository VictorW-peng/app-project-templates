import {
  ApiOutlined,
  BellOutlined,
  CodeOutlined,
  HomeOutlined,
  LogoutOutlined,
  ApartmentOutlined,
  MenuOutlined,
  SafetyOutlined,
  SettingOutlined,
  TeamOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { Avatar, Dropdown, Menu, Space, Typography } from 'antd';
import type { ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';

import { useAppRuntime } from '../providers/app-runtime-provider';
import { ROUTES } from '../routes/route-constants';
import { ShellLayout } from './ShellLayout';

export function AppShell({
  title,
  pageTitle,
  children,
}: {
  title?: string;
  pageTitle?: string;
  children: ReactNode;
}) {
  const runtime = useAppRuntime();
  const location = useLocation();
  const navigate = useNavigate();
  const context = runtime.platform.context;
  const userName =
    (typeof context.userName === 'string' && context.userName.trim()) ||
    (typeof context.username === 'string' && context.username.trim()) ||
    '当前用户';
  const handleLogout = async () => {
    try {
      await runtime.apiClient.post('/auth/logout');
    } catch {
      // A missing or expired session is already logged out from the user's perspective.
    } finally {
      runtime.auth.clearToken();
      runtime.platform.setContext({});
      navigate(runtime.config.auth.loginPath, { replace: true });
    }
  };
  const navigationItems = [
    {
      type: 'group' as const,
      label: '工作台',
      children: [
        {
          key: ROUTES.app,
          icon: <HomeOutlined />,
          label: <Link to={ROUTES.app}>应用首页</Link>,
        },
        {
          key: ROUTES.integrations,
          icon: <ApiOutlined />,
          label: <Link to={ROUTES.integrations}>平台接入</Link>,
        },
      ],
    },
    ...(import.meta.env.DEV
      ? [
          {
            type: 'group' as const,
            label: '开发支持',
            children: [
              {
                key: ROUTES.referenceExamples,
                icon: <CodeOutlined />,
                label: <Link to={ROUTES.referenceExamples}>开发样例</Link>,
              },
            ],
          },
        ]
      : []),
    {
      type: 'group' as const,
      label: '系统管理',
      children: [
        {
          key: ROUTES.system,
          icon: <SettingOutlined />,
          label: <Link to={ROUTES.system}>系统概览</Link>,
        },
        {
          key: ROUTES.systemUsers,
          icon: <TeamOutlined />,
          label: <Link to={ROUTES.systemUsers}>用户管理</Link>,
        },
        {
          key: ROUTES.systemRoles,
          icon: <SafetyOutlined />,
          label: <Link to={ROUTES.systemRoles}>角色管理</Link>,
        },
        {
          key: ROUTES.systemDepartments,
          icon: <ApartmentOutlined />,
          label: <Link to={ROUTES.systemDepartments}>部门管理</Link>,
        },
        {
          key: ROUTES.systemMenus,
          icon: <MenuOutlined />,
          label: <Link to={ROUTES.systemMenus}>菜单权限</Link>,
        },
      ],
    },
  ];

  return (
    <ShellLayout
      title={title ?? runtime.config.app.name}
      headerTitle={pageTitle ?? title ?? runtime.config.app.name}
      headerKicker={pageTitle ? '系统管理' : undefined}
      navigation={
        <nav aria-label="应用导航">
          <Menu
            className="shell-navigation"
            mode="inline"
            selectedKeys={[location.pathname]}
            items={navigationItems}
          />
        </nav>
      }
      headerActions={
        <Space className="shell-layout__account" size="middle">
          <button type="button" className="shell-layout__icon-button" aria-label="通知" title="通知">
            <BellOutlined />
          </button>
          <Dropdown
            menu={{
              items: [
                {
                  key: 'logout',
                  icon: <LogoutOutlined />,
                  label: '退出登录',
                },
              ],
              onClick: handleLogout,
            }}
            placement="bottomRight"
          >
            <button type="button" className="shell-layout__account-button" aria-label="用户菜单">
              <Avatar size={30} icon={<UserOutlined />} />
              <Typography.Text className="shell-layout__account-name">{userName}</Typography.Text>
            </button>
          </Dropdown>
        </Space>
      }
    >
      {children}
    </ShellLayout>
  );
}
