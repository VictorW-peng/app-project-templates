import { describe, expectTypeOf, it } from 'vitest';

import type { ErrorResponse, RuntimeStateItem } from '../../src/generated/api';

describe('generated OpenAPI types', () => {
  it('exposes the backend runtime-state and error contracts to frontend code', () => {
    expectTypeOf<RuntimeStateItem['component']>().toEqualTypeOf<string>();
    expectTypeOf<RuntimeStateItem['version']>().toEqualTypeOf<number>();
    expectTypeOf<ErrorResponse['error']['code']>().toEqualTypeOf<string>();
  });
});
