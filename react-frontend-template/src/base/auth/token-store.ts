export interface TokenStore {
  getToken: () => string | undefined;
  setToken: (nextToken: string | undefined) => void;
  clearToken: () => void;
}

export function createTokenStore(
  strategy: 'memory' | 'session-storage' = 'memory',
  options: { appId?: string; environment?: string } = {},
): TokenStore {
  const storageKey = options.appId && options.environment ? `${options.appId}.${options.environment}.token` : 'app.token';
  let token = strategy === 'session-storage' ? readStoredToken(storageKey) : undefined;

  return {
    getToken: () => token,
    setToken: (nextToken: string | undefined) => {
      token = nextToken;
      if (strategy === 'session-storage') writeStoredToken(storageKey, nextToken);
    },
    clearToken: () => {
      token = undefined;
      if (strategy === 'session-storage') writeStoredToken(storageKey, undefined);
    },
  };
}

function readStoredToken(key: string): string | undefined {
  try {
    return window.sessionStorage.getItem(key) || undefined;
  } catch {
    return undefined;
  }
}

function writeStoredToken(key: string, value: string | undefined) {
  try {
    if (value) {
      window.sessionStorage.setItem(key, value);
      return;
    }
    window.sessionStorage.removeItem(key);
  } catch {
    // 存储不可用时仅保留内存令牌，当前页面生命周期内仍然可用。
  }
}