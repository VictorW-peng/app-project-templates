import { describe, expect, it, vi } from 'vitest';

import { createAuthRuntime } from '@/platform/auth/auth-context';
import { subscribeAuthListeners } from '@/platform/auth/auth-events';

describe('auth identity events', () => {
  it('emits login on first token and logout on clear', () => {
    const auth = createAuthRuntime('demo', 'local', 'memory');
    const events: string[] = [];
    const dispose = auth.subscribe((event) => events.push(event.type));

    auth.setToken('token-1');
    auth.clearToken();
    dispose();

    expect(events).toEqual(['login', 'logout']);
  });

  it('emits switch when the token changes without logout', () => {
    const auth = createAuthRuntime('demo', 'local', 'memory');
    const events: string[] = [];
    auth.subscribe((event) => events.push(event.type));

    auth.setToken('token-1');
    auth.setToken('token-2');

    expect(events).toEqual(['login', 'switch']);
  });

  it('emits restore-failed through emitRestoreFailed', () => {
    const auth = createAuthRuntime('demo', 'local', 'memory');
    const listener = vi.fn();
    subscribeAuthListeners(listener);

    auth.emitRestoreFailed();

    expect(listener).toHaveBeenCalledWith({ type: 'restore-failed' });
  });
});