export type TokenStorageStrategy = 'memory' | 'session-storage';

export type AuthIdentityEventType =
  | 'login'
  | 'logout'
  | 'switch'
  | 'restore-failed'
  | 'invalidated';
export interface AuthIdentityEvent {
  type: AuthIdentityEventType;
}
export type AuthListener = (event: AuthIdentityEvent) => void;

/** 每个 runtime 独立订阅，跨标签只传复核通知。 */
export function createAuthEvents() {
  const listeners = new Set<AuthListener>();
  return {
    subscribe(listener: AuthListener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    emit(event: AuthIdentityEvent) {
      for (const listener of [...listeners]) {
        try {
          listener(event);
        } catch {
          // 单个监听器异常不影响其他模块的重置。
        }
      }
    },
  };
}
