import { z } from 'zod';

const permissionNameSchema = z
  .string()
  .min(1)
  .max(120)
  .regex(/^(?:\*|(?:\*|[a-z][a-z0-9-]*)(?::(?:\*|[a-z][a-z0-9-]*))+)$/);

const platformPermissionContextSchema = z
  .object({ permissions: z.array(permissionNameSchema).max(256) })
  .passthrough();

export type PermissionName = z.infer<typeof permissionNameSchema>;

export interface PermissionRuntime {
  can(permission: PermissionName): boolean;
  list(): PermissionName[];
}

export function createPermissionRuntime(
  options:
    | {
        getPlatformContext: () => Record<string, unknown>;
        localDefaults?: PermissionName[];
      }
    | { getSessionPermissions: () => readonly string[] },
): PermissionRuntime {
  if ('getSessionPermissions' in options) {
    return {
      can(permission) {
        const grants = options.getSessionPermissions();
        return grants.includes('*:*:*') || grants.includes(permission);
      },
      list: () => [...options.getSessionPermissions()].sort(),
    };
  }
  const { getPlatformContext } = options;
  const localDefaults = new Set(permissionNameSchema.array().parse(options.localDefaults ?? []));

  function activePermissions(): Set<PermissionName> {
    const context = getPlatformContext();
    if (Object.hasOwn(context, 'permissions')) {
      const parsed = platformPermissionContextSchema.safeParse(context);
      return new Set(parsed.success ? parsed.data.permissions : []);
    }
    return localDefaults;
  }

  return {
    can(permission) {
      const permissions = activePermissions();
      if (permissions.has('*') || permissions.has(permission)) return true;
      const requestedSegments = permission.split(':');
      return [...permissions].some((candidate) => {
        const candidateSegments = candidate.split(':');
        return (
          candidateSegments.length === requestedSegments.length &&
          candidateSegments.every(
            (segment, index) => segment === '*' || segment === requestedSegments[index],
          )
        );
      });
    },
    list: () => [...activePermissions()].sort(),
  };
}
