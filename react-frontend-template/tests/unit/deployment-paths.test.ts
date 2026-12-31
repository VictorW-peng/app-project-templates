import { describe, expect, it } from 'vitest';
import {
  allowProxyPath,
  deploymentPaths,
  rewriteAgentPath,
  rewriteApiPath,
} from '../../src/shared/config/deployment-paths';

describe('deployment paths', () => {
  it.each(['/', '/tools/'])('fences both API upstreams under %s', (base) => {
    for (const suffix of [
      'mcp',
      'api/internal/agent/v1/resolve',
      'api/agent/internal/anything',
      'api/agent/mcp',
      'api/agent/%69nternal',
      'api/agent/api/internal',
      'api/%2569nternal',
      'api/agent//internal',
      'api/agent/x/../mcp',
      'api/internal;a',
      'api/agent%2fmcp',
      'api/agent/%2e%2e/internal',
      'api/actuator',
      'api/actuator/prometheus',
      'api/actuator/metrics',
      'api/actuator/info',
      'api/actuator/health',
      'api/ACTUATOR/prometheus',
      'api/%61ctuator/prometheus',
    ]) {
      expect(allowProxyPath(base + suffix, base, true), suffix).toBe(false);
    }
    const stream = base + 'api/agent/stream?cursor=x%2Fy';
    expect(rewriteAgentPath(stream, base)).toBe('/api/stream?cursor=x%2Fy');
    expect(rewriteAgentPath(stream, base, 'shared')).toBe('/api/agent/stream?cursor=x%2Fy');
    expect(allowProxyPath(base + 'api/agent/stream', base, false)).toBe(false);
    expect(allowProxyPath(base + 'api/agent', base, true)).toBe(false);
    expect(allowProxyPath(base + 'api/agent/stream?cursor=x%2Fy', base, true)).toBe(true);
    expect(allowProxyPath(base + 'api/business/example', base, false)).toBe(true);
    expect(allowProxyPath(base + 'api/health', base, false)).toBe(true);
    expect(allowProxyPath(base + 'api/health/liveness', base, false)).toBe(true);
  });
  it('keeps assets, router and API under one root', () => {
    expect(deploymentPaths('/aiapp/python')).toEqual({
      base: '/aiapp/python/',
      basename: '/aiapp/python',
      apiBaseUrl: '/aiapp/python/api',
    });
    expect(deploymentPaths('/').apiBaseUrl).toBe('/api');
  });

  it('preserves business paths and queries, and maps the health endpoint', () => {
    expect(rewriteApiPath('/aiapp/python/api/users?page=2', '/aiapp/python/')).toBe(
      '/api/users?page=2',
    );
    expect(rewriteApiPath('/aiapp/python/api/health/liveness?probe=1', '/aiapp/python/')).toBe(
      '/health/liveness?probe=1',
    );
  });

  it('rejects external, relative and traversal roots', () => {
    for (const value of ['https://example.com/', '../other/', '/a/../b/', '//host/', '/a?x=1']) {
      expect(() => deploymentPaths(value)).toThrow();
    }
  });
});
