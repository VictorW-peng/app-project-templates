import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { createAuthRuntime } from '../../src/platform/auth/auth-context';
import { createErrorCoordinator } from '../../src/platform/errors/error-coordinator';
import { GlobalErrorBoundary } from '../../src/shared/components/global-error-boundary/GlobalErrorBoundary';

function BrokenView(): never {
  throw new Error('database-url=secret');
}

describe('GlobalErrorBoundary', () => {
  it('renders a safe fallback and reports uncaught React errors', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const reportError = vi.fn();
    const coordinator = createErrorCoordinator({
      auth: createAuthRuntime('demo', 'local', 'memory'),
      observability: { reportError },
    });

    render(
      <GlobalErrorBoundary coordinator={coordinator}>
        <BrokenView />
      </GlobalErrorBoundary>,
    );

    expect(screen.getByRole('alert').textContent).toContain('页面运行异常');
    expect(screen.getByRole('alert').textContent).not.toContain('secret');
    expect(reportError).toHaveBeenCalledOnce();
    consoleError.mockRestore();
  });
});
