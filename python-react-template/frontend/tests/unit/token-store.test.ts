import { describe, expect, it } from 'vitest';

import { createTokenStore } from '../../src/platform/auth/token-store';

describe('createTokenStore', () => {
  it('keeps token in memory only', () => {
    const store = createTokenStore();

    store.setToken('secret-token');

    expect(store.getToken()).toBe('secret-token');
    expect(window.localStorage.getItem('token')).toBeNull();
    expect(window.sessionStorage.getItem('token')).toBeNull();
    expect(document.cookie).not.toContain('secret-token');
    expect(window.location.href).not.toContain('secret-token');
  });

  it('clears token from memory', () => {
    const store = createTokenStore();

    store.setToken('secret-token');
    store.clearToken();

    expect(store.getToken()).toBeUndefined();
  });
});
