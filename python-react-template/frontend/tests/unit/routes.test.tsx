import { render, screen } from '@testing-library/react';
import { RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';
import '../../src/app/shells/AppShell';
import '../../src/modules/integration-demo/IntegrationDemoPage';

import { createAppRouteObjects } from '../../src/app/routes/app-routes';
import { ROUTES } from '../../src/app/routes/route-constants';
import { createRouter } from '../../src/bootstrap/create-router';
import { AppRuntimeProvider } from '../../src/app/providers/app-runtime-provider';
import { createRuntimeFixture } from '../helpers/runtime-fixture';

describe('routes', () => {
  it('defines shared route constants', () => {
    expect(ROUTES).toEqual({
      login: '/login',
      app: '/app',
      integrations: '/app/integrations',
      systemUsers: '/app/system/users',
      systemRoles: '/app/system/roles',
      systemDepartments: '/app/system/departments',
      systemMenus: '/app/system/menus',
      system: '/app/system',
      referenceExamples: '/app/reference-examples',
      embed: '/embed',
      error: '/error',
    });
  });

  it('defines standalone and embed routes', () => {
    const paths = createAppRouteObjects().map((route) => route.path);
    expect(paths).toContain('/app');
    expect(paths).toContain('/app/integrations');
    expect(paths).toContain('/app/reference-examples');
    expect(paths).toContain('/embed');
  });

  it('renders configured routes through React Router', async () => {
    const router = createRouter({ initialEntries: ['/app/integrations'] });
    const runtime = createRuntimeFixture({ router });

    render(
      <AppRuntimeProvider runtime={runtime}>
        <RouterProvider router={runtime.router} />
      </AppRuntimeProvider>,
    );

    expect(
      await screen.findByRole('heading', { name: /integration adapters/i }, { timeout: 5_000 }),
    ).toBeTruthy();
    expect(screen.getByRole('navigation')).toBeTruthy();
  });
});
