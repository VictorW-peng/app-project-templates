import type { ReactNode } from 'react';

import type { PermissionName } from '../../../platform/permissions/permission-runtime';
import { useCan } from '../../hooks/use-permission';
import { ErrorState } from '../error-state/ErrorState';

export function PermissionGuard({
  permission,
  children,
  fallback,
}: {
  permission: PermissionName;
  children: ReactNode;
  fallback?: ReactNode;
}) {
  const allowed = useCan(permission);

  if (!allowed) {
    return fallback ?? <ErrorState title="无权访问" message="当前账号没有访问此功能的权限。" />;
  }
  return children;
}
