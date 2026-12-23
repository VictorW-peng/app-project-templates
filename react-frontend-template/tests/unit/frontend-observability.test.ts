import { describe, expect, it, vi } from 'vitest';

import { createAuthRuntime } from '../../src/platform/auth/auth-context';
import { createPlatformRuntime } from '../../src/platform/messaging/platform-runtime';
import { ApiError } from '../../src/shared/api/api-error';
import { createFrontendObservability } from '../../src/shared/observability/frontend-observability';

describe('frontend observability', () => {
  it('reports a sanitized error with request correlation to an embedded host', () => {
    const parent = { postMessage: vi.fn() };
    const platform = createPlatformRuntime({
      allowedOrigins: ['https://platform.example'],
      auth: createAuthRuntime('demo', 'local', 'memory'),
      initialTheme: 'light',
    });
    const observability = createFrontendObservability({
      consoleLog: false,
      platform,
      parent,
      isEmbedded: () => true,
    });

    const event = observability.reportError(
      new ApiError({
        code: 'application_error',
        status: 500,
        userMessage: '服务暂时不可用，请稍后重试。',
        requestId: 'request-7',
        cause: new Error('password=secret'),
      }),
      'query',
    );

    expect(event).toEqual({
      code: 'application_error',
      message: '服务暂时不可用，请稍后重试。',
      source: 'query',
      status: 500,
      retryable: true,
      requestId: 'request-7',
    });
    expect(JSON.stringify(parent.postMessage.mock.calls)).not.toContain('secret');
    expect(parent.postMessage).toHaveBeenCalledWith(
      { type: 'app:error', payload: event },
      'https://platform.example',
    );
  });
});
