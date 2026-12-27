import type { LinkIdentity, PendingIdentity, MemberSource } from '../../../generated/xinjing';
import { z } from 'zod';
import { resourceId } from '../../../shared/api/application-response';

export const pendingSchema = z.object({
  id: resourceId,
  subject_hint: z.string().min(1),
  first_seen_at: z.iso.datetime({ offset: true }),
});
export const sourceSchema = z.object({
  member_id: resourceId,
  source: z.enum(['local', 'xinjing', 'both']),
  subject_hint: z
    .string()
    .nullish()
    .transform((value) => value ?? undefined),
});
export const sources = { local: '本地账号', xinjing: '芯境已关联', both: '本地 + 芯境' };
export type IdentitySource = MemberSource;
export type IdentityAction =
  | { kind: 'create' | 'link'; pending: PendingIdentity }
  | { kind: 'prelink' };
type Fields<K extends keyof LinkIdentity> = Required<Pick<LinkIdentity, K>>;
export type IdentityLink = (Fields<'pending_id' | 'expected_sub'> | Fields<'sub'>) &
  (Fields<'member_id'> | Fields<'display_name' | 'role_ids'>);
