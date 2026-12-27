import type { RouteObject } from 'react-router';
import { describe, expect, it } from 'vitest';

import { createAppRouteObjects } from '../../src/app/modules/create-module-router';
import { ROUTES } from '../../src/app/routes/route-constants';

describe('app routes', () => {
  it('registers the base login route', () => {
    const routes = createAppRouteObjects({ embedMode: 'standalone', loginPath: ROUTES.login });
    expect(routes.some((route: RouteObject) => route.path === 'login')).toBe(true);
  });

  it('registers module routes from the registry', () => {
    const routes = createAppRouteObjects({ embedMode: 'standalone', loginPath: ROUTES.login });
    expect(routes.some((route: RouteObject) => route.path === 'app')).toBe(true);
  });

  it('registers separate member and role administration routes', () => {
    const routes = createAppRouteObjects({ embedMode: 'standalone', loginPath: ROUTES.login });
    expect(routes.map((route) => route.path)).toEqual(
      expect.arrayContaining(['admin/members', 'admin/roles']),
    );
  });

  it('registers the embed route only in iframe mode', () => {
    const standalone = createAppRouteObjects({ embedMode: 'standalone', loginPath: ROUTES.login });
    const embedded = createAppRouteObjects({ embedMode: 'iframe', loginPath: ROUTES.login });
    expect(standalone.some((route: RouteObject) => route.path === 'embed')).toBe(false);
    expect(embedded.some((route: RouteObject) => route.path === 'embed')).toBe(true);
  });

  it('falls back to /app for unknown paths', () => {
    const routes = createAppRouteObjects({ embedMode: 'standalone', loginPath: ROUTES.login });
    expect(routes[routes.length - 1].path).toBe('*');
  });
});
