import type { AuthRuntime } from '../auth/auth-context';
import { createPlatformBridge } from './platform-message-bus';

export type PlatformTheme = 'light' | 'dark' | 'auto';

export type PlatformSnapshot = {
  theme: PlatformTheme;
  context: Record<string, unknown>;
  targetOrigin?: string;
};

export function createPlatformRuntime({
  allowedOrigins,
  auth,
  initialTheme,
  diagnostics,
}: {
  allowedOrigins: string[];
  auth: Pick<AuthRuntime, 'acceptPlatformToken'>;
  initialTheme: PlatformTheme;
  diagnostics?: (event: { reason: string; origin?: string }) => void;
}) {
  let snapshot: PlatformSnapshot = {
    theme: initialTheme,
    context: {},
    targetOrigin: allowedOrigins[0],
  };
  const subscribers = new Set<() => void>();

  const notify = () => {
    for (const subscriber of subscribers) {
      subscriber();
    }
  };

  const updateSnapshot = (next: Partial<PlatformSnapshot>) => {
    snapshot = { ...snapshot, ...next };
    notify();
  };

  const bridge = createPlatformBridge({
    enabled: true,
    allowedOrigins,
    diagnostics,
    onAcceptedOrigin: (origin) => updateSnapshot({ targetOrigin: origin }),
    onTheme: (theme) => updateSnapshot({ theme }),
    onContext: (context) => updateSnapshot({ context }),
    onToken: auth.acceptPlatformToken,
  });

  return {
    bridge,
    get theme() {
      return snapshot.theme;
    },
    get context() {
      return snapshot.context;
    },
    get targetOrigin() {
      return bridge.getTargetOrigin() ?? snapshot.targetOrigin;
    },
    getSnapshot: () => snapshot,
    subscribe: (subscriber: () => void) => {
      subscribers.add(subscriber);
      return () => subscribers.delete(subscriber);
    },
    setTheme: (theme: PlatformTheme) => updateSnapshot({ theme }),
    setContext: (context: Record<string, unknown>) => updateSnapshot({ context }),
  };
}

export type PlatformRuntime = ReturnType<typeof createPlatformRuntime>;
