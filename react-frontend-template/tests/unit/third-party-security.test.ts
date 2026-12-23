import { describe, expect, it, vi } from 'vitest';

import { createPlatformBridge } from '../../src/platform/messaging/platform-message-bus';

describe('third-party host security', () => {
  it('does not allow non-allowlisted hosts to alter theme context or token', () => {
    const onTheme = vi.fn();
    const onContext = vi.fn();
    const onToken = vi.fn();
    const bridge = createPlatformBridge({
      enabled: true,
      allowedOrigins: ['https://trusted.example'],
      onTheme,
      onContext,
      onToken,
    });

    for (const data of [
      { type: 'platform:set-theme', payload: { theme: 'dark' } },
      { type: 'platform:set-context', payload: { context: { tenant: 'evil' } } },
      { type: 'platform:refresh-token', payload: { token: 'evil-token' } },
    ]) {
      bridge.handleMessage({ origin: 'https://evil.example', data } as MessageEvent);
    }

    expect(onTheme).not.toHaveBeenCalled();
    expect(onContext).not.toHaveBeenCalled();
    expect(onToken).not.toHaveBeenCalled();
  });
});
