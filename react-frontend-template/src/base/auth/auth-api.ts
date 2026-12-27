import { z } from 'zod';

import type { BrowserLogin, LoginRequest, Me, PermissionUser } from '../../generated/api';
import type { HttpClient } from '../../shared/api/http-client';

export const authUserSchema = z.strictObject({
  id: z.number().int().positive(),
  username: z.string().min(1),
  display_name: z.string(),
  roles: z.array(z.string()),
  permissions: z.array(z.string()),
});

export type AuthUser = PermissionUser;
const sessionSchema = z.strictObject({
  expires_in: z.number().int().positive(),
  user: authUserSchema,
});
export type LoginInput = LoginRequest;

export interface AuthApi {
  login(body: LoginInput): Promise<BrowserLogin>;
  me(): Promise<Me>;
  logout(): Promise<void>;
}

export function createAuthApi(client: HttpClient): AuthApi {
  return {
    async login({ username, password }) {
      return sessionSchema.parse(await client.post('/auth/login', { username, password }));
    },
    async me() {
      return sessionSchema.parse(await client.get('/auth/me'));
    },
    async logout() {
      await client.request('/auth/logout', { method: 'POST', expectedStatus: 204 });
    },
  };
}
