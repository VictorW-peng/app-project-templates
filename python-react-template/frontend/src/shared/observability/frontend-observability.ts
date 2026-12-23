import { reportAppError } from '../../platform/embed/resize-reporter';
import type { PlatformRuntime } from '../../platform/messaging/platform-runtime';
import { normalizeApiError } from '../api/api-error';

export type ErrorSource = 'http' | 'query' | 'mutation' | 'react' | 'startup';

export interface FrontendErrorEvent {
  code: string;
  message: string;
  source: ErrorSource;
  status: number;
  retryable: boolean;
  requestId?: string;
}

export interface FrontendObservability {
  reportError(error: unknown, source: ErrorSource): FrontendErrorEvent;
}

export function createFrontendObservability(options: {
  consoleLog: boolean;
  platform: PlatformRuntime;
  parent?: Pick<Window, 'postMessage'>;
  isEmbedded?: () => boolean;
}): FrontendObservability {
  return {
    reportError(error, source) {
      const normalized = normalizeApiError(error);
      const event: FrontendErrorEvent = {
        code: normalized.code,
        message: normalized.userMessage,
        source,
        status: normalized.status,
        retryable: normalized.retryable,
        ...(normalized.requestId ? { requestId: normalized.requestId } : {}),
      };

      if (options.consoleLog) {
        console.error('[frontend-error]', event);
      }

      const parent = options.parent ?? window.parent;
      const isEmbedded = options.isEmbedded?.() ?? window.parent !== window;
      const targetOrigin = options.platform.targetOrigin;
      if (isEmbedded && targetOrigin) {
        reportAppError({ parent, targetOrigin, payload: event });
      }
      return event;
    },
  };
}
