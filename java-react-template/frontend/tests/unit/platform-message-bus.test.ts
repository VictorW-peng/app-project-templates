import { describe, expect, it, vi } from 'vitest';

import { createPlatformBridge } from '../../src/platform/messaging/platform-message-bus';

describe('createPlatformBridge', () => {
  it('processes valid messages from allowed origins', () => {
    const onTheme = vi.fn();
    const bridge = createPlatformBridge({
      enabled: true,
      allowedOrigins: ['https://platform.example'],
      onTheme,
    });

    bridge.handleMessage({
      origin: 'https://platform.example',
      data: { type: 'platform:set-theme', payload: { theme: 'dark' } },
    } as MessageEvent);

    expect(onTheme).toHaveBeenCalledWith('dark');
  });

  it('ignores disallowed origins and invalid payloads', () => {
    const onTheme = vi.fn();
    const bridge = createPlatformBridge({
      enabled: true,
      allowedOrigins: ['https://platform.example'],
      onTheme,
    });

    bridge.handleMessage({
      origin: 'https://evil.example',
      data: { type: 'platform:set-theme', payload: { theme: 'dark' } },
    } as MessageEvent);
    bridge.handleMessage({
      origin: 'https://platform.example',
      data: { type: 'platform:set-theme', payload: { theme: 'blue' } },
    } as MessageEvent);

    expect(onTheme).not.toHaveBeenCalled();
  });

  it('is inactive outside embed mode', () => {
    const onTheme = vi.fn();
    const bridge = createPlatformBridge({
      enabled: false,
      allowedOrigins: ['https://platform.example'],
      onTheme,
    });

    bridge.handleMessage({
      origin: 'https://platform.example',
      data: { type: 'platform:set-theme', payload: { theme: 'dark' } },
    } as MessageEvent);

    expect(onTheme).not.toHaveBeenCalled();
  });

  it('registers and removes the message listener during lifecycle', () => {
    const addEventListener = vi.spyOn(window, 'addEventListener');
    const removeEventListener = vi.spyOn(window, 'removeEventListener');
    const bridge = createPlatformBridge({
      enabled: true,
      allowedOrigins: ['https://platform.example'],
    });

    bridge.start();
    bridge.stop();

    expect(addEventListener).toHaveBeenCalledWith('message', bridge.handleMessage);
    expect(removeEventListener).toHaveBeenCalledWith('message', bridge.handleMessage);
  });

  it('records the last accepted origin and reports rejected messages to diagnostics', () => {
    const diagnostics = vi.fn();
    const bridge = createPlatformBridge({
      enabled: true,
      allowedOrigins: ['https://platform.example'],
      diagnostics,
    });

    bridge.handleMessage({
      origin: 'https://evil.example',
      data: { type: 'platform:set-theme', payload: { theme: 'dark' } },
    } as MessageEvent);
    expect(bridge.getTargetOrigin()).toBeUndefined();
    expect(diagnostics).toHaveBeenCalledWith(
      expect.objectContaining({ reason: 'origin_not_allowed', origin: 'https://evil.example' }),
    );

    bridge.handleMessage({
      origin: 'https://platform.example',
      data: { type: 'platform:set-theme', payload: { theme: 'dark' } },
    } as MessageEvent);

    expect(bridge.getTargetOrigin()).toBe('https://platform.example');
  });
});
