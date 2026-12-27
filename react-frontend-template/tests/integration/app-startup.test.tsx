import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import '../../src/modules/home/HomePage';

import { App } from '../../src/app/App';
import { createRouter } from '../../src/bootstrap/create-router';
import { createRuntimeFixture } from '../helpers/runtime-fixture';

describe('App startup rendering', () => {
  it('renders app content with a valid runtime', async () => {
    const runtime = createRuntimeFixture({
      router: createRouter({ initialEntries: ['/app'] }),
    });

    await runtime.router.navigate('/app');

    render(<App runtime={runtime} />);

    expect((await screen.findAllByText('React Frontend Template')).length).toBeGreaterThan(0);
    expect(await screen.findByText('暂无业务访问权限')).toBeTruthy();
  });

  it('renders startup error before normal shell entry', () => {
    render(<App startupError={new Error('Runtime config failed')} />);

    expect(screen.getByRole('alert').textContent).toContain('应用启动失败');
    expect(screen.getByRole('alert').textContent).not.toContain('Runtime config failed');
    expect(screen.queryByText('React Frontend Template')).toBeNull();
  });
});
