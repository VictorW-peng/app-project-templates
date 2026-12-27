import { DownOutlined, LogoutOutlined, TeamOutlined, SafetyOutlined } from '@ant-design/icons';
import { Dropdown } from 'antd';
import { useNavigate } from 'react-router';
import { useAppRuntime } from '../providers/app-runtime-provider';
import { useSession } from '../../shared/hooks/use-session';

interface MenuDestination {
  path: string;
  title?: string;
  managementPermission?: string;
}

export function UserMenu({ routes, from }: { routes: MenuDestination[]; from: string }) {
  const { auth } = useAppRuntime();
  const current = useSession();
  const navigate = useNavigate();
  const user = current?.status === 'authenticated' ? current.user : undefined;
  return (
    <Dropdown
      trigger={['click']}
      placement="bottomRight"
      autoFocus
      menu={{
        items: [
          {
            key: 'profile',
            disabled: true,
            label: (
              <div className="user-profile">
                <strong>{user?.display_name}</strong>
                <small>@{user?.username}</small>
              </div>
            ),
          },
          { type: 'divider' },
          ...routes.map((route) => ({
            key: route.path,
            label: route.title,
            icon:
              route.managementPermission === 'system:user:list' ? (
                <TeamOutlined />
              ) : (
                <SafetyOutlined />
              ),
          })),
          ...(routes.length ? [{ type: 'divider' as const }] : []),
          { key: 'logout', danger: true, label: '退出登录', icon: <LogoutOutlined /> },
        ],
        onClick: ({ key }) => {
          if (key === 'logout') {
            if (current) void auth.session?.logout(current).catch(() => undefined);
            return;
          }
          if (routes.some((route) => route.path === key)) void navigate(key, { state: { from } });
        },
      }}
    >
      <button type="button" className="user-trigger" aria-label="用户菜单" aria-haspopup="menu">
        <span className="user-avatar" aria-hidden="true">
          {user?.display_name.slice(0, 1)}
        </span>
        <span className="user-name">{user?.display_name}</span>
        <DownOutlined />
      </button>
    </Dropdown>
  );
}
