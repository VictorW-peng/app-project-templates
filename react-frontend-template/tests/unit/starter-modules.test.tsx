import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ErrorPage } from '../../src/modules/error/ErrorPage';
import { HomePage } from '../../src/modules/home/HomePage';
import { IntegrationDemoPage } from '../../src/modules/integration-demo/IntegrationDemoPage';
import { createRuntimeFixture } from '../helpers/runtime-fixture';

const runtime = {
  config: {
    app: { name: 'React Frontend Template' },
    platform: { embedMode: 'standalone' },
    integration: { defaultAdapter: 'native' },
  },
};

describe('starter modules', () => {
  it('HomePage shows app identity and runtime mode', () => {
    render(<HomePage runtime={runtime as never} />);

    expect(screen.getByText('React Frontend Template')).toBeTruthy();
    expect(screen.getByText(/standalone/i)).toBeTruthy();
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
