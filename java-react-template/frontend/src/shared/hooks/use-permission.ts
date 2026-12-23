import { useOptionalPlatformSnapshot } from '../../app/providers/platform-runtime-provider';
import type {
  PermissionName,
  PermissionRuntime,
} from '../../platform/permissions/permission-runtime';
import { useAppRuntime } from './use-app-runtime';

export function usePermission(): PermissionRuntime {
  const runtime = useAppRuntime();
  useOptionalPlatformSnapshot();
  return runtime.permissions;
}

export function useCan(permission: PermissionName): boolean {
  return usePermission().can(permission);
}
