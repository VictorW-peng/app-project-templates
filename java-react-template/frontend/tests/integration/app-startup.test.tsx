import { render, screen } from '@testing-library/react';
import { HttpResponse, http } from 'msw';
import { describe, expect, it } from 'vitest';

import { App } from '../../src/app/App';
import { ROUTES } from '../../src/app/routes/route-constants';
import { createRouter } from '../../src/bootstrap/create-router';
import { createRuntimeFixture } from '../helpers/runtime-fixture';
import { server } from '../setup/msw';

describe('App startup rendering', () => {
  it('renders app content with a valid runtime', async () => {
    server.use(
      http.get('/api/system/user/list', () =>
        HttpResponse.json({ code: 200, msg: 'success', rows: [], total: 0 }),
      ),
    );
    const runtime = createRuntimeFixture({
      router: createRouter({ initialEntries: [ROUTES.systemUsers] }),
    });
    runtime.platform.setContext({ permissions: ['system:user:list'] });

    render(<App runtime={runtime} />);

    expect((await screen.findAllByText(runtime.config.app.name, {}, { timeout: 5000 })).length).toBeGreaterThan(0);
    expect((await screen.findAllByRole('heading', { name: '用户管理' }, { timeout: 5000 })).length).toBeGreaterThan(0);
  });

  it('renders startup error before normal shell entry', () => {
    render(<App startupError={new Error('Runtime config failed')} />);

    expect(screen.getByRole('alert').textContent).toContain('应用启动失败');
    expect(screen.getByRole('alert').textContent).not.toContain('Runtime config failed');
    expect(screen.queryByText('Java React Template')).toBeNull();
  });
});
