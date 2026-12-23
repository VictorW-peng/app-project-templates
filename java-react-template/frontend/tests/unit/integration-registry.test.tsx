import { describe, expect, it } from 'vitest';

import { createIntegrationRegistry } from '../../src/integrations/registry/integration-registry';
import type { IntegrationAdapter } from '../../src/integrations/registry/integration-contract';

const adapter: IntegrationAdapter = {
  kind: 'native',
  supports: (mode) => mode === 'standalone',
  createPage: () => null,
};

describe('IntegrationRegistry', () => {
  it('registers and resolves adapters by kind', () => {
    const registry = createIntegrationRegistry();

    registry.register(adapter);

    expect(registry.resolve('native')).toBe(adapter);
    expect(registry.supports('native', 'standalone')).toBe(true);
    expect(registry.list()).toEqual([adapter]);
  });

  it('rejects unknown adapters with controlled errors', () => {
    const registry = createIntegrationRegistry();

    expect(() => registry.resolve('iframe')).toThrow('Unknown integration adapter: iframe');
  });
});
