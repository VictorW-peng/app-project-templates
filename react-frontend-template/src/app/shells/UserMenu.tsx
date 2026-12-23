import { Avatar, Dropdown, Typography } from 'antd';
import { useNavigate } from 'react-router';

import { createAuthApi } from '../../platform/auth/auth-api';
import { useAppRuntime } from '../providers/app-runtime-provider';

import { Space } from 'antd';

/** 用户菜单：显示当前用户并提供退出登录；登出统一走认证契约端点。 */
export function UserMenu() {
  const runtime = useAppRuntime();
  const navigate = useNavigate();
  const context = runtime.platform.context;
  const userName =
    (typeof context.userName === 'string' && context.userName.trim()) ||
    (typeof context.username === 'string' && context.username.trim()) ||
    '当前用户';

  const handleLogout = async () => {
    try {
      await createAuthApi(runtime.apiClient).logout();
    } catch {
      // 会话缺失视为已登出。
    } finally {
      runtime.auth.clearToken();
      runtime.platform.setContext({});
      navigate(runtime.config.auth.loginPath, { replace: true });
    }
  };

  return (
    <Space className="shell-layout__account" size="middle">
      <Dropdown
        menu={{
          items: [{ key: 'logout', label: '退出登录' }],
          onClick: handleLogout,
        }}
        placement="bottomRight"
      >
        <button type="button" className="shell-layout__account-button" aria-label="用户菜单">
          <Avatar size={24}>{userName.slice(0, 1).toUpperCase()}</Avatar>
          <Typography.Text className="shell-layout__account-name">{userName}</Typography.Text>
        </button>
      </Dropdown>
    </Space>
  );
}