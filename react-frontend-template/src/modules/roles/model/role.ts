import { z } from 'zod';
import { roleOptionSchema } from '../../../shared/api/application-response';
import type { Role } from '../../../generated/api';
export const roleSchema = roleOptionSchema.extend({
  permissions: z.array(z.string()),
  read_only: z.boolean(),
});
const businessCode = z
  .string()
  .max(120)
  .regex(/^business:[a-z][a-z0-9-]*:[a-z][a-z0-9-]*$/);
export const permissionCatalog = z
  .array(z.object({ code: businessCode, label: z.string().trim().min(1) }))
  .refine((items) => new Set(items.map((item) => item.code)).size === items.length);

export function validSelection(values: string[], catalog: { code: string }[]) {
  const allowed = new Set(catalog.map(({ code }) => code));
  return new Set(values).size === values.length && values.every((code) => allowed.has(code));
}
const reserved = ['admin', 'member-manager', 'role-manager'];
export function protectedRole(role: Role) {
  return role.read_only || role.id === 1 || reserved.includes(role.key);
}
export function roleIssue(name: string, key: string) {
  if (!name || name.length > 30) return '角色名称须为 1 至 30 个字符。';
  if (!/^[a-z][a-z0-9-]{0,99}$/.test(key))
    return '角色标识须以小写字母开头，仅含小写字母、数字和短横线，最多 100 个字符。';
  if (reserved.includes(key)) return '该角色标识为内置角色保留。';
}
