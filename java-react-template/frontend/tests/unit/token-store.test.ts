import { describe, expect, it } from 'vitest';

import { createTokenStore } from '../../src/platform/auth/token-store';

describe('createTokenStore', () => {
  it('keeps token in session storage for page refreshes', () => {
    const store = createTokenStore();

    store.setToken('secret-token');

    expect(store.getToken()).toBe('secret-token');
    expect(window.sessionStorage.getItem('java-react-template.local.token')).toBe('secret-token');
    expect(window.localStorage.getItem('token')).toBeNull();
    expect(document.cookie).not.toContain('secret-token');
    expect(window.location.href).not.toContain('secret-token');
  });

  it('restores token from session storage', () => {
    window.sessionStorage.setItem('java-react-template.local.token', 'stored-token');

    const store = createTokenStore();

    expect(store.getToken()).toBe('stored-token');
  });

  it('clears token from memory and session storage', () => {
    const store = createTokenStore();

    store.setToken('secret-token');
    store.clearToken();

    expect(store.getToken()).toBeUndefined();
    expect(window.sessionStorage.getItem('java-react-template.local.token')).toBeNull();
  });

  it('isolates applications and environments on the same origin', () => {
    const orders = createTokenStore('orders', 'production');
    const warehouse = createTokenStore('warehouse', 'production');
    const localOrders = createTokenStore('orders', 'local');
    orders.setToken('orders-token');
    warehouse.setToken('warehouse-token');
    localOrders.setToken('local-token');
    expect(createTokenStore('orders', 'production').getToken()).toBe('orders-token');
    orders.clearToken();
    expect(createTokenStore('orders', 'production').getToken()).toBeUndefined();
    expect(createTokenStore('warehouse', 'production').getToken()).toBe('warehouse-token');
    expect(createTokenStore('orders', 'local').getToken()).toBe('local-token');
  });

  it('does not reuse the legacy shared session', () => {
    window.sessionStorage.setItem('java-react-template.token', 'legacy-token');
    expect(createTokenStore().getToken()).toBeUndefined();
  });
});
