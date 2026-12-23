import { createTokenStore } from './token-store';

export function createAuthRuntime(appId?: string, environment?: string) {
  const store = createTokenStore(appId, environment);

  return {
    getToken: store.getToken,
    setToken: store.setToken,
    clearToken: store.clearToken,
    acceptPlatformToken: store.setToken,
  };
}

export type AuthRuntime = ReturnType<typeof createAuthRuntime>;
