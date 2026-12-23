import { createTokenStore } from './token-store';

export function createAuthRuntime() {
  const store = createTokenStore();

  return {
    getToken: store.getToken,
    setToken: store.setToken,
    clearToken: store.clearToken,
    acceptPlatformToken: store.setToken,
  };
}

export type AuthRuntime = ReturnType<typeof createAuthRuntime>;
