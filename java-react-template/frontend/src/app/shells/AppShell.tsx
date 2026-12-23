import {
  ApartmentOutlined,
  AuditOutlined,
  BookOutlined,
  CodeOutlined,
  ControlOutlined,
  FileSearchOutlined,
  LoginOutlined,
  MenuOutlined,
  SettingOutlined,
  TeamOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { Avatar, Dropdown, Form, Input, Menu, Modal, Space, Typography, message } from 'antd';
import type { MenuProps } from 'antd';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';

import { useAppRuntime } from '../providers/app-runtime-provider';
import { ROUTES } from '../routes/route-constants';
import { createAuthApi, type PlatformRouter } from '../../modules/auth/auth-api';
import { getApiErrorMessage } from '../../shared/api/api-error';
import { ShellLayout } from './ShellLayout';

type ModuleDefinition = {
  component: string;
  route: string;
  title: string;
  permission: string;
  hidden?: boolean;
  icon?: ReactNode;
};

type PasswordChangeFields = {
  oldPassword: string;
  newPassword: string;
  confirmPassword: string;
};

const productModules: ModuleDefinition[] = [
  { component: 'system/user/index', route: ROUTES.systemUsers, title: '用户管理', permission: 'system:user:list', icon: <UserOutlined /> },
  { component: 'system/role/index', route: ROUTES.systemRoles, title: '角色管理', permission: 'system:role:list', icon: <TeamOutlined /> },
  { component: 'system/menu/index', route: ROUTES.systemMenus, title: '菜单管理', permission: 'system:menu:list', icon: <MenuOutlined /> },
  { component: 'system/dept/index', route: ROUTES.systemDepartments, title: '部门管理', permission: 'system:dept:list', icon: <ApartmentOutlined /> },
  { component: 'system/dict/index', route: ROUTES.systemDictionaries, title: '字典管理', permission: 'system:dict:list', icon: <BookOutlined /> },
  { component: 'system/dict/data', route: ROUTES.systemDictionaryData, title: '字典数据', permission: 'system:dict:list', hidden: true },
  { component: 'system/config/index', route: ROUTES.systemConfigs, title: '参数设置', permission: 'system:config:list', icon: <SettingOutlined /> },
  { component: 'monitor/operlog/index', route: ROUTES.operationLogs, title: '操作日志', permission: 'monitor:operlog:list', icon: <FileSearchOutlined /> },
  { component: 'monitor/logininfor/index', route: ROUTES.loginLogs, title: '登录日志', permission: 'monitor:logininfor:list', icon: <LoginOutlined /> },
];

const emptyRouters: PlatformRouter[] = [];
const moduleByComponent = new Map(productModules.map((item) => [item.component, item]));
const moduleByRoute = new Map(productModules.map((item) => [item.route, item]));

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
  const [passwordForm] = Form.useForm<PasswordChangeFields>();
  const [messageApi, messageContext] = message.useMessage();
  const context = runtime.platform.context;
  const authApi = createAuthApi(runtime.apiClient);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [passwordChanging, setPasswordChanging] = useState(false);
  const userName =
    (typeof context.userName === 'string' && context.userName.trim()) ||
    (typeof context.username === 'string' && context.username.trim()) ||
    '当前用户';
  const handleLogout = async () => {
    try {
      await authApi.logout();
    } catch {
      // A missing or expired session is already logged out from the user's perspective.
    } finally {
      runtime.auth.clearToken();
      runtime.platform.setContext({});
      navigate(runtime.config.auth.loginPath, { replace: true });
    }
  };
  const handlePasswordChange = async (values: PasswordChangeFields) => {
    setPasswordChanging(true);
    try {
      await authApi.updatePassword(values);
      messageApi.success('密码已修改');
      setPasswordModalOpen(false);
      passwordForm.resetFields();
    } catch (error) {
      messageApi.error(getApiErrorMessage(error));
    } finally {
      setPasswordChanging(false);
    }
  };
  const dynamicRouters = Array.isArray(context.routers) ? (context.routers as PlatformRouter[]) : emptyRouters;
  const routerByComponent = new Map(flattenRouters(dynamicRouters).filter((item) => item.component).map((item) => [item.component!, item]));
  const hasBackendRouterState = Array.isArray(context.routers);
  const currentBackendRoute = [...routerByComponent.values()].find((item) => componentRoute(item.component) === location.pathname);
  const currentTitle = pageTitle ?? currentBackendRoute?.meta.title ?? moduleByRoute.get(location.pathname)?.title ?? title ?? runtime.config.app.name;

  const navigationItems = useMemo<MenuProps['items']>(() => {
    const devItems = import.meta.env.DEV
      ? [
          {
            key: 'dev-support',
            icon: <CodeOutlined />,
            label: '开发支持',
            popupClassName: 'shell-navigation__popup',
            children: [
              { key: ROUTES.referenceExamples, label: <Link to={ROUTES.referenceExamples}>开发样例</Link> },
            ],
          },
        ]
      : [];
    if (hasBackendRouterState) {
      return [...devItems, ...dynamicRouters.flatMap((router) => routerToMenuItems(router, moduleByComponent))];
    }
    return [
      ...devItems,
      {
        key: 'system',
        icon: <ControlOutlined />,
        label: '系统管理',
        popupClassName: 'shell-navigation__popup',
        children: productModules
          .filter((item) => !item.hidden && runtime.permissions.can(item.permission))
          .map((item) => ({ key: item.route, icon: item.icon, label: <Link to={item.route}>{item.title}</Link> })),
      },
    ];
  }, [dynamicRouters, hasBackendRouterState, runtime.permissions]);
  const selectedParentMenuKeys = useMemo(
    () => findAncestorMenuKeys(navigationItems, location.pathname),
    [location.pathname, navigationItems],
  );
  const [openMenuKeys, setOpenMenuKeys] = useState<string[]>(selectedParentMenuKeys);

  useEffect(() => {
    setOpenMenuKeys((current) => mergeMenuKeys(current, selectedParentMenuKeys));
  }, [selectedParentMenuKeys]);

  return (
      <ShellLayout
        title={title ?? runtime.config.app.name}
      brandTitle={runtime.config.app.name}
      brandSubtitle="后台管理工作台"
        headerTitle={currentTitle}
      navigation={(collapsed) => (
        <nav className="shell-layout__navigation" aria-label="应用导航">
          <ShellNavigation
            key={`${collapsed}:${location.pathname}`}
            collapsed={collapsed}
            openKeys={openMenuKeys}
            selectedKey={location.pathname}
            items={navigationItems}
            onOpenChange={setOpenMenuKeys}
          />
        </nav>
      )}
      siderFooter={
        <Space className="shell-layout__account" size="middle">
          <Dropdown
            menu={{
              items: [
                {
                  key: 'change-password',
                  label: '修改密码',
                },
                {
                  type: 'divider',
                },
                {
                  key: 'logout',
                  label: '退出登录',
                },
              ],
              onClick: ({ key }) => {
                if (key === 'change-password') {
                  setPasswordModalOpen(true);
                  return;
                }
                void handleLogout();
              },
            }}
            placement="topRight"
          >
            <button type="button" className="shell-layout__account-button" aria-label="用户菜单">
              <Avatar size={22}>{userName.slice(0, 1).toUpperCase()}</Avatar>
              <Typography.Text className="shell-layout__account-name">{userName}</Typography.Text>
            </button>
          </Dropdown>
        </Space>
      }
    >
      {messageContext}
      {children}
      <Modal
        title="修改密码"
        open={passwordModalOpen}
        destroyOnHidden
        forceRender
        okText="确定"
        cancelText="取消"
        confirmLoading={passwordChanging}
        onCancel={() => setPasswordModalOpen(false)}
        onOk={() => passwordForm.submit()}
      >
        <Form<PasswordChangeFields>
          form={passwordForm}
          layout="vertical"
          requiredMark={false}
          onFinish={handlePasswordChange}
        >
          <Form.Item
            label="旧密码"
            name="oldPassword"
            rules={[{ required: true, min: 5, max: 20, message: '请输入5到20位旧密码' }]}
          >
            <Input.Password autoComplete="current-password" maxLength={20} />
          </Form.Item>
          <Form.Item
            label="新密码"
            name="newPassword"
            rules={[{ required: true, min: 5, max: 20, message: '请输入5到20位新密码' }]}
          >
            <Input.Password autoComplete="new-password" maxLength={20} />
          </Form.Item>
          <Form.Item
            dependencies={['newPassword']}
            label="确认密码"
            name="confirmPassword"
            rules={[
              { required: true, min: 5, max: 20, message: '请再次输入新密码' },
              ({ getFieldValue }) => ({
                validator(_, value) {
                  if (!value || getFieldValue('newPassword') === value) return Promise.resolve();
                  return Promise.reject(new Error('两次输入的新密码不一致'));
                },
              }),
            ]}
          >
            <Input.Password autoComplete="new-password" maxLength={20} />
          </Form.Item>
        </Form>
      </Modal>
    </ShellLayout>
  );

  function componentRoute(component?: string | null) {
    if (!component) return undefined;
    return moduleByComponent.get(component)?.route;
  }
}

function ShellNavigation({ collapsed, openKeys, selectedKey, items, onOpenChange }: {
  collapsed: boolean;
  openKeys: string[];
  selectedKey: string;
  items: MenuProps['items'];
  onOpenChange: (keys: string[]) => void;
}) {
  const [popupKeys, setPopupKeys] = useState<string[]>([]);

  return (
    <Menu
      className="shell-navigation"
      inlineCollapsed={collapsed}
      mode="inline"
      openKeys={collapsed ? popupKeys : openKeys}
      selectedKeys={[selectedKey]}
      items={items}
      onOpenChange={(keys) => (collapsed ? setPopupKeys : onOpenChange)(keys.map(String))}
      onSelect={() => setPopupKeys([])}
    />
  );
}

function flattenRouters(routers: PlatformRouter[]): PlatformRouter[] {
  return routers.flatMap((router) => [router, ...flattenRouters(router.children ?? [])]);
}

function routerToMenuItems(router: PlatformRouter, moduleByComponent: Map<string, ModuleDefinition>): NonNullable<MenuProps['items']> {
  if (router.hidden) return [];
  const route = router.component ? moduleByComponent.get(router.component)?.route : undefined;
  const children = (router.children ?? [])
    .flatMap((child) => routerToMenuItems(child, moduleByComponent));

  if (!route && children.length === 0) return [];
  if (!route && router.meta.title === '日志管理') return children;

  const routeModule = router.component ? moduleByComponent.get(router.component) : undefined;

  return [
    {
      key: route ?? router.path,
      icon: route ? routeModule?.icon : resolveMenuIcon(router.meta.icon, router.meta.title),
      label: route ? <Link to={route}>{router.meta.title}</Link> : router.meta.title,
      popupClassName: children.length > 0 ? 'shell-navigation__popup' : undefined,
      children: children.length > 0 ? children : undefined,
    },
  ];
}

function resolveMenuIcon(icon?: string | null, title?: string): ReactNode {
  if (icon?.includes('system') || title === '系统管理') return <ControlOutlined />;
  if (icon?.includes('monitor') || title === '日志管理') return <AuditOutlined />;
  if (icon?.includes('user')) return <UserOutlined />;
  if (icon?.includes('peoples') || icon?.includes('role')) return <TeamOutlined />;
  if (icon?.includes('tree') || icon?.includes('dept')) return <ApartmentOutlined />;
  if (icon?.includes('dict')) return <BookOutlined />;
  if (icon?.includes('config')) return <SettingOutlined />;
  if (icon?.includes('log')) return <FileSearchOutlined />;
  if (title?.includes('用户')) return <UserOutlined />;
  if (title?.includes('角色')) return <TeamOutlined />;
  if (title?.includes('部门')) return <ApartmentOutlined />;
  if (title?.includes('菜单')) return <MenuOutlined />;
  if (title?.includes('字典')) return <BookOutlined />;
  if (title?.includes('参数')) return <SettingOutlined />;
  if (title?.includes('登录')) return <LoginOutlined />;
  if (title?.includes('日志')) return <FileSearchOutlined />;
  return <ControlOutlined />;
}

type NavigationMenuItem = NonNullable<NonNullable<MenuProps['items']>[number]>;

function findAncestorMenuKeys(items: MenuProps['items'], selectedKey: string): string[] {
  const visit = (nodes: MenuProps['items'], ancestors: string[]): string[] | null => {
    for (const item of nodes ?? []) {
      if (!item || typeof item !== 'object') continue;

      const key = getMenuItemKey(item);
      if (key === selectedKey) return ancestors;

      const children = getMenuItemChildren(item);
      if (!children || !key) continue;

      const matched = visit(children, [...ancestors, key]);
      if (matched) return matched;
    }

    return null;
  };

  return visit(items, []) ?? [];
}

function getMenuItemKey(item: NavigationMenuItem): string | undefined {
  return 'key' in item && item.key != null ? String(item.key) : undefined;
}

function getMenuItemChildren(item: NavigationMenuItem): MenuProps['items'] | undefined {
  return 'children' in item && Array.isArray(item.children) ? item.children : undefined;
}

function mergeMenuKeys(current: string[], required: string[]): string[] {
  const next = [...current];

  for (const key of required) {
    if (!next.includes(key)) next.push(key);
  }

  return next.length === current.length ? current : next;
}
