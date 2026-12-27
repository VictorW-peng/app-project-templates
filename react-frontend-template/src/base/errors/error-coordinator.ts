import type { AuthRuntime } from '../auth/auth-context';
import type {
  ErrorSource,
  FrontendObservability,
} from '../../shared/observability/frontend-observability';
import { isSessionExpired, normalizeApiError } from '../../shared/api/api-error';

export type GlobalErrorActionKind = 'reauthenticate' | 'forbidden' | 'refresh' | 'retry' | 'notify';

export interface GlobalErrorAction {
  kind: GlobalErrorActionKind;
  code: string;
  message: string;
  requestId?: string;
}

export function createErrorCoordinator(options: {
  auth: Pick<AuthRuntime, 'clearToken' | 'session'>;
  observability: FrontendObservability;
}) {
  let lastAction: GlobalErrorAction | undefined;
  const subscribers = new Set<() => void>();

  function notify() {
    for (const subscriber of subscribers) subscriber();
  }

  return {
    handle(error: unknown, source: ErrorSource): GlobalErrorAction {
      const normalized = normalizeApiError(error);
      // 浏览器会话由 HTTP 层按请求来源和所属会话处理，避免迟到的 Query 回调影响新身份。
      const expired = isSessionExpired(normalized);
      if (expired && !options.auth.session) options.auth.clearToken();
      options.observability.reportError(normalized, source);

      const action: GlobalErrorAction = {
        kind: expired ? 'reauthenticate' : actionKind(normalized.status, normalized.retryable),
        code: normalized.code,
        message: normalized.userMessage,
        ...(normalized.requestId ? { requestId: normalized.requestId } : {}),
      };
      lastAction = action;
      notify();
      return action;
    },
    clear() {
      lastAction = undefined;
      notify();
    },
    getSnapshot: () => lastAction,
    subscribe(subscriber: () => void) {
      subscribers.add(subscriber);
      return () => subscribers.delete(subscriber);
    },
  };
}

function actionKind(status: number, retryable: boolean): GlobalErrorActionKind {
  if (status === 403) return 'forbidden';
  if (status === 404 || status === 409) return 'refresh';
  if (retryable) return 'retry';
  return 'notify';
}

export type ErrorCoordinator = ReturnType<typeof createErrorCoordinator>;
