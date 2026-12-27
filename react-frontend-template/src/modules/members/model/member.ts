import { z } from 'zod';
import { resourceId, roleOptionSchema } from '../../../shared/api/application-response';
import type { Member, RoleOption } from '../../../generated/api';
export const memberSchema = z.object({
  id: resourceId,
  username: z.string(),
  display_name: z.string(),
  roles: z.array(roleOptionSchema),
  enabled: z.boolean(),
  read_only: z.boolean(),
});
export function assignable(role: RoleOption, admin: boolean) {
  return (
    role.id !== 1 &&
    role.key !== 'admin' &&
    (admin || !['member-manager', 'role-manager'].includes(role.key))
  );
}
export function protectedMember(member: Member, userId: number, admin: boolean) {
  return (
    member.read_only ||
    member.id === 1 ||
    member.id === userId ||
    member.roles.some((role) => !assignable(role, admin))
  );
}
