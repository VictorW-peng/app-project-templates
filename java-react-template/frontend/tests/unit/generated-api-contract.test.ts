import { describe, expectTypeOf, it } from 'vitest';

import type { SysRole, SysUser, TableDataInfo } from '../../src/generated/api';

describe('generated OpenAPI types', () => {
  it('exposes the live platform user, role, and page contracts to frontend code', () => {
    expectTypeOf<SysUser['userName']>().toEqualTypeOf<string>();
    expectTypeOf<SysRole['menuCheckStrictly']>().toEqualTypeOf<boolean | undefined>();
    expectTypeOf<TableDataInfo['code']>().toEqualTypeOf<number | undefined>();
  });
});
