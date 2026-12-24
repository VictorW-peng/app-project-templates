import type { AuthRuntime } from '../auth/auth-context';
import type {
  ErrorSource,
  FrontendObservability,
} from '../../shared/observability/frontend-observability';
import { normalizeApiError } from '../../shared/api/api-error';

export type GlobalErrorActionKind = 'reauthenticate' | 'forbidden' | 'refresh' | 'retry' | 'notify';

export interface GlobalErrorAction {
  kind: GlobalErrorActionKind;
  code: string;
  message: string;
  requestId?: string;
}

export function createErrorCoordinator(options: {
  auth: Pick<AuthRuntime, 'clearToken'>;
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
      if (normalized.status === 401) options.auth.clearToken();
      options.observability.reportError(normalized, source);

      const action: GlobalErrorAction = {
        kind: actionKind(normalized.status, normalized.retryable),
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
  if (status === 401) return 'reauthenticate';
  if (status === 403) return 'forbidden';
  if (status === 404 || status === 409) return 'refresh';
  if (retryable) return 'retry';
  return 'notify';
}

export type ErrorCoordinator = ReturnType<typeof createErrorCoordinator>;
