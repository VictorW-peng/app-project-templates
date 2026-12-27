import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ErrorPage } from '../../src/modules/error/ErrorPage';
import { HomePage } from '../../src/modules/home/HomePage';
import { IntegrationDemoPage } from '../../src/modules/integration-demo/IntegrationDemoPage';
import { createRuntimeFixture } from '../helpers/runtime-fixture';

import { QueryClientProvider } from '@tanstack/react-query';
import { AppRuntimeProvider } from '../../src/app/providers/app-runtime-provider';

describe('starter modules', () => {
  it('HomePage with no grant hides data and skips the request', () => {
    const runtime = createRuntimeFixture();
    render(
      <AppRuntimeProvider runtime={runtime}>
        <QueryClientProvider client={runtime.queryClient}>
          <HomePage />
        </QueryClientProvider>
      </AppRuntimeProvider>,
    );
    expect(screen.getByText('暂无业务访问权限')).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
    expect(runtime.queryClient.isFetching()).toBe(0);
  });

  it('IntegrationDemoPage renders all built-in adapters through the registry', () => {
    const runtime = createRuntimeFixture();

    render(<IntegrationDemoPage registry={runtime.integrationRegistry} />);

    for (const adapter of ['native', 'iframe']) {
      expect(screen.getByText(adapter)).toBeTruthy();
    }
    expect(screen.getByText('Starter application ready')).toBeTruthy();
  });

  it('ErrorPage renders controlled errors', () => {
    render(<ErrorPage title="Route failed" message="Try again" />);

    expect(screen.getByText('Route failed')).toBeTruthy();
    expect(screen.getByText('Try again')).toBeTruthy();
  });
});
