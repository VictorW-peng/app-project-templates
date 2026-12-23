import { describe, expect, it } from 'vitest';

import { deploymentPaths, rewriteApiPath } from '../../src/shared/config/deployment-paths';

describe('deployment paths', () => {
  it('preserves root deployment', () => {
    expect(deploymentPaths('/')).toEqual({ base: '/', basename: '/', apiBaseUrl: '/api' });
    expect(rewriteApiPath('/api/login?next=1', '/')).toBe('/api/login?next=1');
  });

  it.each(['/aiapp/orders', '/aiapp/orders/'])('normalizes %s once', (root) => {
    expect(deploymentPaths(root)).toEqual({
      base: '/aiapp/orders/', basename: '/aiapp/orders', apiBaseUrl: '/aiapp/orders/api',
    });
    expect(rewriteApiPath('/aiapp/orders/api/system/user/export?all=true', root))
      .toBe('/api/system/user/export?all=true');
  });

  it.each(['', 'orders', '//host/', 'https://host/', '/a//b/', '/a/../b/', '/a?b', '/a#b', '/a%2fb/', '/a\\b/'])
    ('rejects unsupported roots: %s', (root) => {
      expect(() => deploymentPaths(root)).toThrow('PUBLIC_PATH');
    });
});
