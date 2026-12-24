export type TokenStorageStrategy = 'memory' | 'session-storage';

export type AuthIdentityEventType = 'login' | 'logout' | 'switch' | 'restore-failed';

export interface AuthIdentityEvent {
  type: AuthIdentityEventType;
}

type AuthListener = (event: AuthIdentityEvent) => void;

const listeners = new Set<AuthListener>();

/**
 * 基座身份事件订阅。模块在挂载时注册，用于登录、退出、切换账号与恢复失败时重置自身状态；
 * 基座不感知任何具体模块。
 */
export function subscribeAuthListeners(listener: AuthListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function emitAuthIdentityEvent(event: AuthIdentityEvent): void {
  for (const listener of [...listeners]) {
    try {
      listener(event);
    } catch {
      // 单个监听器异常不影响其他模块的重置。
    }
  }
}
