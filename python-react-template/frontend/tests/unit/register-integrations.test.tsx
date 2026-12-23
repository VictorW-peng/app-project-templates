import { describe, expect, it } from 'vitest';

import { registerIntegrations } from '../../src/bootstrap/register-integrations';

describe('registerIntegrations', () => {
  it('registers all built-in adapters and returns configured default', () => {
    const { registry, defaultAdapter } = registerIntegrations({
      defaultAdapter: 'iframe',
      iframeUrl: 'https://example.com/embed',
    });

    for (const kind of ['native', 'iframe'] as const) {
      expect(registry.has(kind)).toBe(true);
    }
    expect(registry.list().map((adapter) => adapter.kind)).toEqual(['native', 'iframe']);
    expect(defaultAdapter.kind).toBe('iframe');
  });
});
