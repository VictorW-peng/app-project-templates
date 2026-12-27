import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { AppRuntimeProvider } from '../../src/app/providers/app-runtime-provider';
import { PlatformRuntimeProvider } from '../../src/app/providers/platform-runtime-provider';
import { createPermissionRuntime } from '../../src/base/permissions/permission-runtime';
import { PermissionGuard } from '../../src/shared/components/permission-guard/PermissionGuard';
import { createRuntimeFixture } from '../helpers/runtime-fixture';

describe('permission runtime', () => {
  it('uses only exact grants and the full administrator grant for browser sessions', () => {
    let grants = ['*', 'system:*:list', 'system:user:*', 'business:example:query'];
    const permissions = createPermissionRuntime({ getSessionPermissions: () => grants });
    expect(permissions.can('business:example:query')).toBe(true);
    expect(permissions.can('system:user:list')).toBe(false);
    grants = ['*:*:*'];
    expect(permissions.can('system:user:list')).toBe(true);
    grants = [];
    expect(permissions.can('system:user:list')).toBe(false);
  });

  it('supports exact and resource wildcard permissions', () => {
    const runtime = createPermissionRuntime({
      getPlatformContext: () => ({}),
      localDefaults: ['runtime-state:read', 'document:*'],
    });

    expect(runtime.can('runtime-state:read')).toBe(true);
    expect(runtime.can('runtime-state:write')).toBe(false);
    expect(runtime.can('document:delete')).toBe(true);
  });

  it('uses platform permissions when supplied and safely rejects malformed context', () => {
    let context: Record<string, unknown> = { permissions: ['runtime-state:read'] };
    const runtime = createPermissionRuntime({
      getPlatformContext: () => context,
      localDefaults: ['runtime-state:*'],
    });

    expect(runtime.can('runtime-state:read')).toBe(true);
    expect(runtime.can('runtime-state:write')).toBe(false);

    context = { permissions: ['INVALID PERMISSION'] };
    expect(runtime.can('runtime-state:read')).toBe(false);
  });

  it('renders a controlled forbidden state through PermissionGuard', () => {
    const runtime = createRuntimeFixture();
    runtime.platform.setContext({ permissions: [] });

    render(
      <AppRuntimeProvider runtime={runtime}>
        <PlatformRuntimeProvider platform={runtime.platform}>
          <PermissionGuard permission="runtime-state:read">
            <p>受保护内容</p>
          </PermissionGuard>
        </PlatformRuntimeProvider>
      </AppRuntimeProvider>,
    );

    expect(screen.getByRole('alert').textContent).toContain('无权访问');
    expect(screen.queryByText('受保护内容')).toBeNull();
  });
});
