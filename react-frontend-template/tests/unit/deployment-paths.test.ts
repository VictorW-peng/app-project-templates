import { describe, expect, it } from 'vitest';
import { deploymentPaths, rewriteApiPath } from '../../src/shared/config/deployment-paths';

describe('deployment paths', () => {
  it('keeps assets, router and API under one root', () => {
    expect(deploymentPaths('/aiapp/python')).toEqual({
      base: '/aiapp/python/', basename: '/aiapp/python', apiBaseUrl: '/aiapp/python/api',
    });
    expect(deploymentPaths('/').apiBaseUrl).toBe('/api');
  });

  it('preserves business paths and queries, and maps the health endpoint', () => {
    expect(rewriteApiPath('/aiapp/python/api/users?page=2', '/aiapp/python/'))
      .toBe('/api/users?page=2');
    expect(rewriteApiPath('/aiapp/python/api/health/liveness?probe=1', '/aiapp/python/'))
      .toBe('/health/liveness?probe=1');
  });

  it('rejects external, relative and traversal roots', () => {
    for (const value of ['https://example.com/', '../other/', '/a/../b/', '//host/', '/a?x=1']) {
      expect(() => deploymentPaths(value)).toThrow();
    }
  });
});
