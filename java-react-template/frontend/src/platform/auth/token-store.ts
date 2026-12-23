import { projectIdentity } from '../../shared/config/project-identity';

export function createTokenStore(appId = projectIdentity.id, environment = 'local') {
  const tokenStorageKey = `${appId}.${environment}.token`;
  let token = readStoredToken(tokenStorageKey);

  return {
    getToken: () => token,
    setToken: (nextToken: string | undefined) => {
      token = nextToken;
      writeStoredToken(tokenStorageKey, nextToken);
    },
    clearToken: () => {
      token = undefined;
      writeStoredToken(tokenStorageKey, undefined);
    },
  };
}

export type AuthRuntime = ReturnType<typeof createTokenStore>;

function readStoredToken(tokenStorageKey: string): string | undefined {
  try {
    return window.sessionStorage.getItem(tokenStorageKey) || undefined;
  } catch {
    return undefined;
  }
}

function writeStoredToken(tokenStorageKey: string, token: string | undefined) {
  try {
    if (token) {
      window.sessionStorage.setItem(tokenStorageKey, token);
      return;
    }

    window.sessionStorage.removeItem(tokenStorageKey);
  } catch {
    // Ignore unavailable browser storage; the in-memory token still works for the current page lifetime.
  }
}
