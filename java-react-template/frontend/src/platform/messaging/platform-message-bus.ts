import { platformMessageSchema, type PlatformMessage } from './platform-message-schema';

export function createPlatformBridge(options: {
  enabled?: boolean;
  allowedOrigins?: string[];
  onTheme?: (theme: 'light' | 'dark' | 'auto') => void;
  onContext?: (context: Record<string, unknown>) => void;
  onToken?: (token: string) => void;
  diagnostics?: (event: { reason: string; origin?: string }) => void;
  onAcceptedOrigin?: (origin: string) => void;
} = {}) {
  const enabled = options.enabled ?? false;
  const allowedOrigins = options.allowedOrigins ?? [];
  let lastAcceptedOrigin: string | undefined;

  function applyMessage(message: PlatformMessage): void {
    if (message.type === 'platform:init') {
      if (message.payload.theme) {
        options.onTheme?.(message.payload.theme);
      }
      if (message.payload.context) {
        options.onContext?.(message.payload.context);
      }
      if (message.payload.token) {
        options.onToken?.(message.payload.token);
      }
    }

    if (message.type === 'platform:set-theme') {
      options.onTheme?.(message.payload.theme);
    }

    if (message.type === 'platform:set-context') {
      options.onContext?.(message.payload.context);
    }

    if (message.type === 'platform:refresh-token') {
      options.onToken?.(message.payload.token);
    }
  }

  function handleMessage(event: Pick<MessageEvent, 'origin' | 'data'>): void {
    if (!enabled) {
      options.diagnostics?.({ reason: 'bridge_inactive', origin: event.origin });
      return;
    }

    if (!allowedOrigins.includes(event.origin)) {
      options.diagnostics?.({ reason: 'origin_not_allowed', origin: event.origin });
      return;
    }

    const result = platformMessageSchema.safeParse(event.data);
    if (!result.success) {
      options.diagnostics?.({ reason: 'invalid_payload', origin: event.origin });
      return;
    }

    lastAcceptedOrigin = event.origin;
    options.onAcceptedOrigin?.(event.origin);
    applyMessage(result.data);
  }

  return {
    mode: enabled ? ('embed' as const) : ('inactive' as const),
    handleMessage,
    start: () => window.addEventListener('message', handleMessage),
    stop: () => window.removeEventListener('message', handleMessage),
    getTargetOrigin: () => lastAcceptedOrigin,
  };
}

export type PlatformBridge = ReturnType<typeof createPlatformBridge>;
