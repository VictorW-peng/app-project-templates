import { z } from 'zod';

import type { HttpClient } from '../../shared/api/http-client';
import { parseApiEnvelope } from '../../shared/api/platform-client';

const userSchema = z
  .object({
    userId: z.number(),
    userName: z.string(),
    nickName: z.string(),
    deptId: z.number().nullable().optional(),
    dept: z.object({ deptName: z.string().nullable().optional() }).nullable().optional(),
    avatar: z.string().nullable().optional(),
  })
  .passthrough();

const routerSchema: z.ZodType<PlatformRouter> = z.lazy(() =>
  z
    .object({
      name: z.string().nullable().optional(),
      path: z.string(),
      hidden: z.boolean().optional(),
      redirect: z.string().nullable().optional(),
      component: z.string().nullable().optional(),
      alwaysShow: z.boolean().optional(),
      meta: z
        .object({
          title: z.string(),
          icon: z.string().nullable().optional(),
          noCache: z.boolean().optional(),
          link: z.string().nullable().optional(),
        })
        .passthrough(),
      children: z.array(routerSchema).optional(),
    })
    .passthrough(),
);

export type PlatformRouter = {
  name?: string | null;
  path: string;
  hidden?: boolean;
  redirect?: string | null;
  component?: string | null;
  alwaysShow?: boolean;
  meta: { title: string; icon?: string | null; noCache?: boolean; link?: string | null };
  children?: PlatformRouter[];
};

export type AuthUser = {
  id: number;
  username: string;
  displayName: string;
  deptId?: number;
  deptName?: string;
  avatar?: string;
  roles: string[];
  permissions: string[];
  isDefaultModifyPwd: boolean;
  isPasswordExpired: boolean;
};

export function createAuthApi(client: HttpClient) {
  return {
    async captcha(): Promise<{ enabled: boolean; image?: string; uuid?: string }> {
      const envelope = parseApiEnvelope(await client.get('/captchaImage'));
      return {
        enabled: Boolean(envelope.captchaEnabled),
        image: typeof envelope.img === 'string' ? envelope.img : undefined,
        uuid: typeof envelope.uuid === 'string' ? envelope.uuid : undefined,
      };
    },

    async login(body: { username: string; password: string; code?: string; uuid?: string }): Promise<string> {
      const envelope = parseApiEnvelope(await client.post('/login', body));
      return z.string().min(1).parse(envelope.token);
    },

    async updatePassword(body: { oldPassword: string; newPassword: string; confirmPassword: string }): Promise<void> {
      parseApiEnvelope(await client.put('/system/user/profile/updatePwd', body));
    },

    async currentUser(): Promise<AuthUser> {
      const envelope = parseApiEnvelope(await client.get('/getInfo'));
      const user = userSchema.parse(envelope.user);
      const roles = z.array(z.string()).parse(envelope.roles);
      const permissions = z.array(z.string()).parse(envelope.permissions);
      return {
        id: user.userId,
        username: user.userName,
        displayName: user.nickName,
        deptId: user.deptId ?? undefined,
        deptName: user.dept?.deptName ?? undefined,
        avatar: user.avatar || undefined,
        roles,
        permissions,
        isDefaultModifyPwd: Boolean(envelope.isDefaultModifyPwd),
        isPasswordExpired: Boolean(envelope.isPasswordExpired),
      };
    },

    async routers(): Promise<PlatformRouter[]> {
      const envelope = parseApiEnvelope(await client.get('/getRouters'));
      return z.array(routerSchema).parse(envelope.data);
    },

    async logout(): Promise<void> {
      parseApiEnvelope(await client.post('/logout'));
    },
  };
}
