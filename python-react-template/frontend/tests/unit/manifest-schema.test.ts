import manifest from '../../public/integration/manifest.json';
import { describe, expect, it } from 'vitest';

import { manifestSchema } from '../../src/platform/manifest/manifest-schema';

describe('manifestSchema', () => {
  it('accepts the static scaffold manifest', () => {
    expect(manifestSchema.parse(manifest)).toEqual(manifest);
  });

  it('rejects invalid manifest shapes', () => {
    expect(() => manifestSchema.parse({ ...manifest, entry: undefined })).toThrow();
  });
});
