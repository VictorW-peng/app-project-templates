import { describe, expect, it } from 'vitest';

import { createAuthRuntime } from '../../src/platform/auth/auth-context';
import { createPlatformRuntime } from '../../src/platform/messaging/platform-runtime';

describe('createPlatformRuntime', () => {
  it('applies validated host messages to theme context and memory token state', () => {
    const auth = createAuthRuntime('demo', 'local', 'memory');
    const platform = createPlatformRuntime({
      allowedOrigins: ['https://platform.example'],
      auth,
      initialTheme: 'light',
    });

    platform.bridge.handleMessage({
      origin: 'https://platform.example',
      data: {
        type: 'platform:init',
        payload: { theme: 'dark', context: { tenantId: 'tenant-1' }, token: 'token-1' },
      },
    } as MessageEvent);

    expect(platform.theme).toBe('dark');
    expect(platform.context).toEqual({ tenantId: 'tenant-1' });
    expect(auth.getToken()).toBe('token-1');
  });

  it('ignores non-allowlisted host messages', () => {
    const auth = createAuthRuntime('demo', 'local', 'memory');
    const platform = createPlatformRuntime({
      allowedOrigins: ['https://platform.example'],
      auth,
      initialTheme: 'light',
    });

    platform.bridge.handleMessage({
      origin: 'https://evil.example',
      data: {
        type: 'platform:init',
        payload: { theme: 'dark', context: { tenantId: 'evil' }, token: 'evil-token' },
      },
    } as MessageEvent);

    expect(platform.theme).toBe('light');
    expect(platform.context).toEqual({});
    expect(auth.getToken()).toBeUndefined();
  });
});
