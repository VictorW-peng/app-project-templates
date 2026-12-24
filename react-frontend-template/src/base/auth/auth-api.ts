import { z } from 'zod';

import type { HttpClient } from '../../shared/api/http-client';

/** standards/auth-contract.md v1 的前端实现；错误信封与稳定码见契约。 */

const permissionUserSchema = z.object({
  id: z.number(),
  username: z.string(),
  display_name: z.string(),
  roles: z.array(z.string()),
  permissions: z.array(z.string()),
});

export const authUserSchema = permissionUserSchema;

export type AuthUser = z.infer<typeof permissionUserSchema>;

const loginResponseSchema = z.object({
  access_token: z.string().min(1),
  token_type: z.literal('Bearer'),
  expires_in: z.number().int().positive(),
  captcha_required: z.boolean().default(false),
  user: permissionUserSchema,
});

export type LoginResponse = z.infer<typeof loginResponseSchema>;

const captchaResponseSchema = z.object({
  captcha_required: z.boolean(),
  image: z.string().optional(),
  captcha_id: z.string().optional(),
});

export type CaptchaChallengeResponse = z.infer<typeof captchaResponseSchema>;

export interface AuthApi {
  captcha(): Promise<CaptchaChallengeResponse>;
  login(body: { username: string; password: string; captcha?: string; captchaId?: string }): Promise<LoginResponse>;
  me(): Promise<AuthUser>;
  logout(): Promise<void>;
}

export function createAuthApi(client: HttpClient): AuthApi {
  return {
    async captcha() {
      return captchaResponseSchema.parse(await client.get('/auth/captcha'));
    },
    async login(body) {
      return loginResponseSchema.parse(
        await client.post('/auth/login', {
          username: body.username,
          password: body.password,
          captcha: body.captcha,
          captcha_id: body.captchaId,
        }),
      );
    },
    async me() {
      const body = z.object({ user: permissionUserSchema }).parse(await client.get('/auth/me'));
      return body.user;
    },
    async logout() {
      await client.post('/auth/logout');
    },
  };
}