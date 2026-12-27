import { describe, expect, expectTypeOf, it } from 'vitest';

import schema from '../../openapi/openapi.json';
import type { BrowserLogin, Me, PermissionUser } from '../../src/generated/api';

describe('generated OpenAPI types', () => {
  it('matches the Java browser session and protected resources', () => {
    expectTypeOf<BrowserLogin['user']>().toEqualTypeOf<PermissionUser>();
    expectTypeOf<Me['expires_in']>().toEqualTypeOf<number>();
    expectTypeOf<BrowserLogin>().not.toHaveProperty('access_token');
    expect(Object.keys(schema.paths)).toHaveLength(12);
    expect(Object.keys(schema.components.schemas.LoginRequest.properties).sort()).toEqual([
      'password',
      'username',
    ]);
    expect(Object.keys(schema.components.schemas.BrowserLogin.properties).sort()).toEqual([
      'expires_in',
      'user',
    ]);
    expect(schema.servers[0].url).toBe('/api');
    expect(Object.values(schema.paths).flatMap((path) => Object.keys(path))).toHaveLength(14);
    for (const path of [
      '/auth/me',
      '/auth/logout',
      '/admin/members',
      '/admin/roles',
      '/business/example',
    ])
      expect(schema.paths).toHaveProperty([path]);
  });
});
