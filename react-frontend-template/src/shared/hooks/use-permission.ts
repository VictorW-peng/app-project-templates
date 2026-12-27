import { useSyncExternalStore } from 'react';
import type { PermissionName, PermissionRuntime } from '../../base/permissions/permission-runtime';
import { useAppRuntime } from './use-app-runtime';

export function usePermission(): PermissionRuntime {
  const runtime = useAppRuntime();
  const { session } = runtime.auth;
  useSyncExternalStore<unknown>(
    session?.subscribe ?? runtime.platform.subscribe,
    session ? session.getSnapshot : runtime.platform.getSnapshot,
  );
  return runtime.permissions;
}

export function useCan(permission: PermissionName): boolean {
  return usePermission().can(permission);
}
