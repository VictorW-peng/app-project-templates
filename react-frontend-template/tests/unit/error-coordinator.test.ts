import { describe, expect, it, vi } from 'vitest';

import { createAuthRuntime } from '../../src/platform/auth/auth-context';
import { createErrorCoordinator } from '../../src/platform/errors/error-coordinator';
import { ApiError } from '../../src/shared/api/api-error';

describe('global error coordinator', () => {
  it('clears in-memory authentication and requests reauthentication for 401', () => {
    const auth = createAuthRuntime('demo', 'local', 'memory');
    const reportError = vi.fn();
    auth.setToken('secret-token');
    const coordinator = createErrorCoordinator({ auth, observability: { reportError } });

    const action = coordinator.handle(
      new ApiError({
        code: 'unauthenticated',
        status: 401,
        userMessage: '登录状态已失效，请重新登录。',
        requestId: 'request-1',
      }),
      'query',
    );

    expect(auth.getToken()).toBeUndefined();
    expect(action).toMatchObject({ kind: 'reauthenticate', requestId: 'request-1' });
    expect(reportError).toHaveBeenCalledOnce();
  });

  it.each([
    [403, false, 'forbidden'],
    [404, false, 'refresh'],
    [409, false, 'refresh'],
    [500, true, 'retry'],
  ] as const)('maps status %s to the %s global action', (status, retryable, kind) => {
    const coordinator = createErrorCoordinator({
      auth: createAuthRuntime('demo', 'local', 'memory'),
      observability: { reportError: vi.fn() },
    });

    const action = coordinator.handle(
      new ApiError({ code: 'test_error', status, userMessage: '安全提示', retryable }),
      'mutation',
    );

    expect(action.kind).toBe(kind);
  });
});
