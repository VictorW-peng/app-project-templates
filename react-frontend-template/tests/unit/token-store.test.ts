import { describe, expect, it } from 'vitest';

import { createTokenStore } from '@/platform/auth/token-store';

describe('token store strategies', () => {
  it('keeps memory-only tokens', () => {
    const store = createTokenStore('memory', { appId: 'demo', environment: 'local' });
    expect(store.getToken()).toBeUndefined();
    store.setToken('abc');
    expect(store.getToken()).toBe('abc');
    store.clearToken();
    expect(store.getToken()).toBeUndefined();
  });

  it('restores session-storage tokens for the app id and environment', () => {
    window.sessionStorage.setItem('demo.local.token', 'restored');
    const store = createTokenStore('session-storage', { appId: 'demo', environment: 'local' });
    expect(store.getToken()).toBe('restored');
    store.clearToken();
    expect(window.sessionStorage.getItem('demo.local.token')).toBeNull();
    window.sessionStorage.removeItem('demo.local.token');
  });
});