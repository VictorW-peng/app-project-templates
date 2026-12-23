import { describe, expect, it } from 'vitest';

import { createAuthRuntime } from '../../src/platform/auth/auth-context';

describe('createAuthRuntime', () => {
  it('updates token from platform refresh messages with session persistence', () => {
    const auth = createAuthRuntime();

    auth.acceptPlatformToken('platform-token');

    expect(auth.getToken()).toBe('platform-token');
    expect(window.sessionStorage.getItem('java-react-template.local.token')).toBe('platform-token');
    expect(window.localStorage.getItem('token')).toBeNull();
    expect(document.cookie).not.toContain('platform-token');
    expect(window.location.href).not.toContain('platform-token');
  });
});
