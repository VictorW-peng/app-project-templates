import { createAuthEvents, type AuthListener, type TokenStorageStrategy } from './auth-events';
import type { BrowserSession } from './browser-session';
import { createTokenStore } from './token-store';

export interface AuthRuntime {
  session?: BrowserSession;
  getToken: () => string | undefined;
  setToken: (nextToken: string | undefined) => void;
  clearToken: () => void;
  /** 嵌入宿主传入令牌的入口。 */
  acceptPlatformToken: (nextToken: string | undefined) => void;
  /** 基座身份事件订阅；模块在挂载时注册。 */
  subscribe: (listener: AuthListener) => () => void;
}

export function createBrowserAuthRuntime(session: BrowserSession): AuthRuntime {
  return {
    session,
    subscribe: session.subscribeIdentity,
    // 独立模式没有可供脚本读写的凭据，旧视图和宿主入口均不能建立会话。
    getToken: () => undefined,
    setToken: () => undefined,
    clearToken: () => undefined,
    acceptPlatformToken: () => undefined,
  };
}

export function createAuthRuntime(
  appId: string,
  environment: string,
  strategy: TokenStorageStrategy = 'memory',
) {
  const events = createAuthEvents();
  const store = createTokenStore(strategy, { appId, environment });
  let current = store.getToken();

  const applyToken = (nextToken: string | undefined, fallback: 'login' | 'switch' | 'logout') => {
    const previous = current;
    store.setToken(nextToken);
    current = store.getToken();
    if (previous && current && previous !== current) {
      events.emit({ type: 'switch' });
      return;
    }
    if (!current && previous) {
      events.emit({ type: 'logout' });
      return;
    }
    if (current && !previous) {
      events.emit({ type: fallback });
    }
  };

  return {
    getToken: store.getToken,
    setToken: (nextToken: string | undefined) => applyToken(nextToken, 'login'),
    clearToken: () => applyToken(undefined, 'logout'),
    acceptPlatformToken: (nextToken: string | undefined) => applyToken(nextToken, 'login'),
    /** 恢复登录态失败时由 runtime 调用；模块据此清空自身状态。 */
    emitRestoreFailed: () => events.emit({ type: 'restore-failed' }),
    subscribe: events.subscribe,
  };
}

export type { AuthIdentityEvent } from './auth-events';
