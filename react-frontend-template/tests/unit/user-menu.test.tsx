import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

import { AppRuntimeProvider } from '@/app/providers/app-runtime-provider';
import { UserMenu } from '@/app/shells/UserMenu';
import type { AuthUser } from '@/base/auth/auth-api';
import type { BrowserSession, SessionSnapshot } from '@/base/auth/browser-session';
import { createRuntimeFixture, testRuntimeConfig } from '../helpers/runtime-fixture';

const managementRoutes = [
  { path: '/admin/users', title: '成员', managementPermission: 'system:user:list' },
  { path: '/admin/roles', title: '角色与权限', managementPermission: 'system:role:list' },
];

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="location">{location.pathname}</output>;
}

function createMockSession(snapshot: SessionSnapshot) {
  const logout = vi.fn().mockResolvedValue(undefined);
  const session = {
    getSnapshot: () => snapshot,
    subscribe: () => () => undefined,
    subscribeIdentity: () => () => undefined,
    logout,
  } as unknown as BrowserSession;
  return { session, logout };
}

function renderUserMenu(options: {
  embedMode: 'standalone' | 'iframe';
  routes?: typeof managementRoutes;
  user?: AuthUser;
}) {
  const snapshot: SessionSnapshot = options.user
    ? {
        status: 'authenticated',
        user: options.user,
        expiresAt: Date.now() + 60_000,
        revision: 1,
      }
    : { status: 'anonymous' };
  const { session, logout } = createMockSession(snapshot);
  const runtime = createRuntimeFixture({
    config: {
      platform: {
        ...testRuntimeConfig.platform,
        embedMode: options.embedMode,
      },
    },
  });
  runtime.auth = { ...runtime.auth, session };

  const rendered = render(
    <MemoryRouter initialEntries={['/app']}>
      <AppRuntimeProvider runtime={runtime}>
        <UserMenu routes={options.routes ?? managementRoutes} from="/app" />
        <LocationProbe />
      </AppRuntimeProvider>
    </MemoryRouter>,
  );

  return { ...rendered, logout };
}

describe('UserMenu', () => {
  const adminUser: AuthUser = {
    id: 1,
    username: 'admin',
    display_name: '管理员',
    roles: ['admin'],
    permissions: ['system:user:list', 'system:role:list'],
  };

  it('hides standalone logout and preferences without leaving a trailing divider in iframe mode', async () => {
    renderUserMenu({ embedMode: 'iframe', user: adminUser });

    fireEvent.click(screen.getByRole('button', { name: '用户菜单' }));
    const menu = await screen.findByRole('menu');

    expect(within(menu).getByRole('menuitem', { name: '成员' })).toBeTruthy();
    expect(within(menu).getByRole('menuitem', { name: '角色与权限' })).toBeTruthy();
    expect(within(menu).queryByRole('menuitem', { name: '退出登录' })).toBeNull();
    expect(within(menu).queryByText(/外观：/)).toBeNull();
    expect(within(menu).queryByText(/密度：/)).toBeNull();

    const separators = within(menu).getAllByRole('separator');
    expect(separators).toHaveLength(1);
    const lastChild = menu.lastElementChild;
    expect(lastChild?.getAttribute('role')).not.toBe('separator');
    expect(lastChild?.classList.contains('ant-dropdown-menu-item-divider')).toBe(false);

    fireEvent.click(within(menu).getByRole('menuitem', { name: '成员' }));
    expect(screen.getByTestId('location').textContent).toBe('/admin/users');
  });

  it('omits all dividers in iframe mode when there are no management routes', async () => {
    renderUserMenu({ embedMode: 'iframe', routes: [], user: adminUser });

    fireEvent.click(screen.getByRole('button', { name: '用户菜单' }));
    const menu = await screen.findByRole('menu');

    expect(within(menu).queryByRole('separator')).toBeNull();
    expect(within(menu).queryByRole('menuitem', { name: '退出登录' })).toBeNull();
    expect(within(menu).getByText('管理员')).toBeTruthy();
  });

  it('retains theme, density, and logout items in standalone mode', async () => {
    const { logout } = renderUserMenu({ embedMode: 'standalone', user: adminUser });

    fireEvent.click(screen.getByRole('button', { name: '用户菜单' }));
    const menu = await screen.findByRole('menu');

    expect(within(menu).getByRole('menuitem', { name: '成员' })).toBeTruthy();
    expect(within(menu).getByRole('menuitem', { name: '角色与权限' })).toBeTruthy();
    expect(within(menu).getByText(/外观：/)).toBeTruthy();
    expect(within(menu).getByText(/密度：/)).toBeTruthy();
    const logoutItem = within(menu).getByRole('menuitem', { name: '退出登录' });
    expect(logoutItem).toBeTruthy();
    expect(menu.lastElementChild?.getAttribute('role')).not.toBe('separator');

    fireEvent.click(logoutItem);
    expect(logout).toHaveBeenCalledTimes(1);
  });

  it('falls back safely when display_name is empty or user is missing', () => {
    const { unmount } = renderUserMenu({
      embedMode: 'iframe',
      user: { ...adminUser, display_name: '' },
    });

    const trigger = screen.getByRole('button', { name: '用户菜单' });
    expect(trigger.querySelector('.user-avatar')?.textContent).toBe('a');
    expect(trigger.querySelector('.user-name')?.textContent).toBe('admin');

    unmount();

    renderUserMenu({ embedMode: 'iframe' });
    const anonymousTrigger = screen.getByRole('button', { name: '用户菜单' });
    expect(anonymousTrigger.querySelector('.user-avatar')?.textContent).toBe('');
    expect(anonymousTrigger.querySelector('.user-name')?.textContent).toBe('');
  });
});
