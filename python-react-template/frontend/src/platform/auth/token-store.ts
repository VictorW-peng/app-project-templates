export function createTokenStore() {
  let token: string | undefined;

  return {
    getToken: () => token,
    setToken: (nextToken: string | undefined) => {
      token = nextToken;
    },
    clearToken: () => {
      token = undefined;
    },
  };
}

export type AuthRuntime = ReturnType<typeof createTokenStore>;
