import { emitAuthIdentityEvent, subscribeAuthListeners, type TokenStorageStrategy } from './auth-events';
import { createTokenStore } from './token-store';

export interface AuthRuntime {
  getToken: () => string | undefined;
  setToken: (nextToken: string | undefined) => void;
  clearToken: () => void;
  /** 嵌入宿主传入令牌的入口。 */
  acceptPlatformToken: (nextToken: string | undefined) => void;
  /** 基座身份事件订阅；模块在挂载时注册。 */
  subscribe: typeof subscribeAuthListeners;
  /** 恢复登录态失败时由 runtime 调用。 */
  emitRestoreFailed: () => void;
}

export function createAuthRuntime(appId: string, environment: string, strategy: TokenStorageStrategy = 'memory') {
  const store = createTokenStore(strategy, { appId, environment });
  let current = store.getToken();

  const applyToken = (nextToken: string | undefined, fallback: 'login' | 'switch' | 'logout') => {
    const previous = current;
    store.setToken(nextToken);
    current = store.getToken();
    if (previous && current && previous !== current) {
      emitAuthIdentityEvent({ type: 'switch' });
      return;
    }
    if (!current && previous) {
      emitAuthIdentityEvent({ type: 'logout' });
      return;
    }
    if (current && !previous) {
      emitAuthIdentityEvent({ type: fallback });
    }
  };

  return {
    getToken: store.getToken,
    setToken: (nextToken: string | undefined) => applyToken(nextToken, 'login'),
    clearToken: () => applyToken(undefined, 'logout'),
    acceptPlatformToken: (nextToken: string | undefined) => applyToken(nextToken, 'login'),
    /** 恢复登录态失败时由 runtime 调用；模块据此清空自身状态。 */
    emitRestoreFailed: () => emitAuthIdentityEvent({ type: 'restore-failed' }),
    subscribe: subscribeAuthListeners,
  };
}

export type { AuthIdentityEvent } from './auth-events';
export { subscribeAuthListeners } from './auth-events';
