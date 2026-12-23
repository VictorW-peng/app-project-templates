import { describe, expect, it } from 'vitest';

import {
  appMessageSchema,
  platformMessageSchema,
} from '../../src/platform/messaging/platform-message-schema';

describe('platform message schemas', () => {
  it('accepts valid platform messages', () => {
    expect(
      platformMessageSchema.parse({
        type: 'platform:init',
        payload: { theme: 'dark', token: 'token-1', context: { tenant: 't-1' } },
      }),
    ).toEqual({
      type: 'platform:init',
      payload: { theme: 'dark', token: 'token-1', context: { tenant: 't-1' } },
    });
  });

  it('rejects invalid platform messages', () => {
    expect(() =>
      platformMessageSchema.parse({
        type: 'platform:set-theme',
        payload: { theme: 'blue' },
      }),
    ).toThrow();
  });

  it('accepts app lifecycle messages', () => {
    expect(appMessageSchema.parse({ type: 'app:ready', payload: { appId: 'app-1' } })).toEqual({
      type: 'app:ready',
      payload: { appId: 'app-1' },
    });
    expect(appMessageSchema.parse({ type: 'app:resize', payload: { height: 640 } })).toEqual({
      type: 'app:resize',
      payload: { height: 640 },
    });
    expect(
      appMessageSchema.parse({
        type: 'app:error',
        payload: {
          code: 'network_error',
          message: '网络连接异常，请稍后重试。',
          source: 'query',
          status: 0,
          retryable: true,
          requestId: 'request-1',
        },
      }),
    ).toMatchObject({ type: 'app:error' });
  });

  it('rejects invalid app messages', () => {
    expect(() => appMessageSchema.parse({ type: 'app:resize', payload: { height: -1 } })).toThrow();
  });
});
