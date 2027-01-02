import { Dropdown, type MenuProps } from 'antd';
import {
  Check,
  ChevronDown,
  LogOut,
  Monitor,
  Moon,
  Shield,
  SlidersHorizontal,
  Sun,
  Users,
} from 'lucide-react';
import { useRef } from 'react';
import { useNavigate } from 'react-router';
import { useAppRuntime } from '../providers/app-runtime-provider';
import { useSession } from '../../shared/hooks/use-session';
import { useThemePreferences } from '../../shared/theme/theme-preferences';
import { restoreFocusToTrigger } from '../../shared/ui';
import type { ThemeMode } from '../../shared/config/runtime-config-types';
import type { DensityMode } from '../../shared/theme/theme-utils';

interface MenuDestination {
  path: string;
  title?: string;
  managementPermission?: string;
}

const themeLabels: Record<ThemeMode, string> = {
  light: '明亮',
  dark: '深色',
  auto: '跟随系统',
};

const densityLabels: Record<DensityMode, string> = {
  comfortable: '标准',
  compact: '紧凑',
};

export function UserMenu({ routes, from }: { routes: MenuDestination[]; from: string }) {
  const { auth, config } = useAppRuntime();
  const current = useSession();
  const navigate = useNavigate();
  const { themeMode, density, setThemeMode, setDensity } = useThemePreferences();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const user = current?.status === 'authenticated' ? current.user : undefined;
  const displayName = user?.display_name?.trim() || user?.username || '';
  const avatarText = Array.from(displayName)[0] ?? '';
  const isStandalone = config.platform.embedMode !== 'iframe';

  const preferenceItems: NonNullable<MenuProps['items']> = isStandalone
    ? [
        {
          key: 'appearance',
          label: `外观：${themeLabels[themeMode]}`,
          icon:
            themeMode === 'dark' ? (
              <Moon size={14} />
            ) : themeMode === 'auto' ? (
              <Monitor size={14} />
            ) : (
              <Sun size={14} />
            ),
          children: (['light', 'dark', 'auto'] as ThemeMode[]).map((mode) => ({
            key: `theme:${mode}`,
            label: (
              <span className="user-menu__item-label">
                <span>{themeLabels[mode]}</span>
                {themeMode === mode ? <Check size={13} aria-hidden="true" /> : null}
              </span>
            ),
          })),
        },
        {
          key: 'density',
          label: `密度：${densityLabels[density]}`,
          icon: <SlidersHorizontal size={14} />,
          children: (['comfortable', 'compact'] as DensityMode[]).map((mode) => ({
            key: `density:${mode}`,
            label: (
              <span className="user-menu__item-label">
                <span>{densityLabels[mode]}</span>
                {density === mode ? <Check size={13} aria-hidden="true" /> : null}
              </span>
            ),
          })),
        },
      ]
    : [];

  const routeItems: NonNullable<MenuProps['items']> = routes.map((route) => ({
    key: route.path,
    label: route.title,
    icon:
      route.managementPermission === 'system:user:list' ? (
        <Users size={14} />
      ) : (
        <Shield size={14} />
      ),
  }));

  const logoutItems: NonNullable<MenuProps['items']> = isStandalone
    ? [{ key: 'logout', danger: true, label: '退出登录', icon: <LogOut size={14} /> }]
    : [];

  const sections: NonNullable<MenuProps['items']>[] = [
    [
      {
        key: 'profile',
        disabled: true,
        label: (
          <div className="user-profile">
            <strong>{displayName}</strong>
            {user?.username ? <small>@{user.username}</small> : null}
          </div>
        ),
      },
    ],
    routeItems,
    preferenceItems,
    logoutItems,
  ].filter((section) => section.length > 0);

  const items: MenuProps['items'] = sections.flatMap((section, index) =>
    index > 0 ? [{ type: 'divider' as const }, ...section] : section,
  );

  return (
    <Dropdown
      trigger={['click']}
      placement="bottomRight"
      autoFocus
      onOpenChange={(nextOpen) => {
        if (!nextOpen) restoreFocusToTrigger(triggerRef.current);
      }}
      menu={{
        items,
        onClick: ({ key }) => {
          if (key === 'logout') {
            if (isStandalone && current) void auth.session?.logout(current).catch(() => undefined);
            return;
          }
          if (key.startsWith('theme:')) {
            if (isStandalone) setThemeMode(key.slice('theme:'.length) as ThemeMode);
            return;
          }
          if (key.startsWith('density:')) {
            if (isStandalone) setDensity(key.slice('density:'.length) as DensityMode);
            return;
          }
          if (routes.some((route) => route.path === key)) void navigate(key, { state: { from } });
        },
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        className="user-trigger"
        aria-label="用户菜单"
        aria-haspopup="menu"
      >
        <span className="user-avatar" aria-hidden="true">
          {avatarText}
        </span>
        <span className="user-name">{displayName}</span>
        <ChevronDown size={14} aria-hidden="true" />
      </button>
    </Dropdown>
  );
}
