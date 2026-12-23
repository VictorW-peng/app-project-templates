import { render, screen } from '@testing-library/react';
import { HttpResponse, http } from 'msw';
import { describe, expect, it } from 'vitest';

import { App } from '../../src/app/App';
import { createAppRouteObjects } from '../../src/app/routes/app-routes';
import { ROUTES } from '../../src/app/routes/route-constants';
import { createRouter } from '../../src/bootstrap/create-router';
import { createRuntimeFixture } from '../helpers/runtime-fixture';
import { server } from '../setup/msw';

describe('routes', () => {
  it('defines shared route constants', () => {
    expect(ROUTES).toEqual({
      login: '/login',
      app: '/app',
      systemUsers: '/app/system/users',
      systemRoles: '/app/system/roles',
      systemDepartments: '/app/system/departments',
      systemMenus: '/app/system/menus',
      systemDictionaries: '/app/system/dictionaries',
      systemDictionaryData: '/app/system/dict-data',
      systemConfigs: '/app/system/configs',
      operationLogs: '/app/monitor/operation-logs',
      loginLogs: '/app/monitor/login-logs',
      referenceExamples: '/app/reference-examples',
    });
  });

  it('defines the selected platform administration routes', () => {
    const paths = createAppRouteObjects().map((route) => route.path);
    expect(paths).toContain('/app');
    expect(paths).toContain('/app/system/users');
    expect(paths).toContain('/app/system/dictionaries');
    expect(paths).toContain('/app/system/dict-data/:dictId?');
    expect(paths).toContain('/app/monitor/operation-logs');
    expect(paths).not.toContain('/embed');
  });

  it('renders configured routes through React Router', async () => {
    server.use(
      http.get('/api/system/user/list', () =>
        HttpResponse.json({ code: 200, msg: 'success', rows: [], total: 0 }),
      ),
    );
    const router = createRouter({ initialEntries: ['/app/system/users'] });
    const runtime = createRuntimeFixture({ router });
    runtime.platform.setContext({ permissions: ['system:user:list'] });

    render(<App runtime={runtime} />);

    expect(
      (await screen.findAllByRole('heading', { name: '用户管理' }, { timeout: 3000 })).length,
    ).toBeGreaterThan(0);
    expect(screen.getByRole('navigation')).toBeTruthy();
  });
});
