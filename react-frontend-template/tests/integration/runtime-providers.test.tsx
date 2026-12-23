import { render, screen } from '@testing-library/react';
import { useQueryClient } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';

import { App } from '../../src/app/App';
import { useAppRuntime } from '../../src/shared/hooks/use-app-runtime';
import { createRouter } from '../../src/bootstrap/create-router';
import { createRuntimeFixture } from '../helpers/runtime-fixture';

function RuntimeProbe() {
  const runtime = useAppRuntime();
  const queryClient = useQueryClient();

  return (
    <output aria-label="runtime probe">
      {runtime.config.app.id}:{queryClient === runtime.queryClient ? 'query-ready' : 'query-missing'}:
      {runtime.platform.theme}
    </output>
  );
}

describe('runtime provider wiring', () => {
  it('mounts runtime, query, theme, platform, auth, registry, and router before route content', async () => {
    const router = createRouter({
      initialEntries: ['/app'],
      routeOverrides: [{ path: '/app', element: <RuntimeProbe /> }],
    });
    const runtime = createRuntimeFixture({ router });

    render(<App runtime={runtime} />);

    expect((await screen.findByLabelText('runtime probe')).textContent).toBe(
      'react-frontend-template:query-ready:light',
    );
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(runtime.integrationRegistry.list().map((adapter) => adapter.kind)).toEqual(['native', 'iframe']);
    expect(runtime.auth.getToken()).toBeUndefined();
  });
});
