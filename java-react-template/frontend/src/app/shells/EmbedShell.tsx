import { useEffect, type ReactNode } from 'react';

import { ShellLayout } from './ShellLayout';
import { reportReady, reportResize } from '../../platform/embed/resize-reporter';
import { useAppRuntime } from '../providers/app-runtime-provider';
import { usePlatformSnapshot } from '../providers/platform-runtime-provider';

export function EmbedShell({ children, appId }: { children: ReactNode; appId?: string }) {
  const runtime = useAppRuntime();
  const platform = usePlatformSnapshot();
  const resolvedAppId = appId ?? runtime.config.app.id;
  const targetOrigin = resolveTargetOrigin({
    allowedOrigins: runtime.config.platform.postMessageOriginAllowlist,
    fallbackOrigin: platform.targetOrigin,
    referrer: document.referrer,
  });

  useEffect(() => {
    runtime.platform.bridge.start();
    return () => runtime.platform.bridge.stop();
  }, [runtime.platform.bridge]);

  useEffect(() => {
    if (!resolvedAppId || window.parent === window || !targetOrigin) {
      return;
    }

    reportReady({ parent: window.parent, targetOrigin, appId: resolvedAppId });
    reportResize({
      parent: window.parent,
      targetOrigin,
      height: document.body.scrollHeight || 1,
    });
  }, [resolvedAppId, targetOrigin]);

  return <ShellLayout>{children}</ShellLayout>;
}

function resolveTargetOrigin({
  allowedOrigins,
  fallbackOrigin,
  referrer,
}: {
  allowedOrigins: string[];
  fallbackOrigin?: string;
  referrer: string;
}) {
  try {
    const referrerOrigin = new URL(referrer).origin;

    if (allowedOrigins.includes(referrerOrigin)) {
      return referrerOrigin;
    }
  } catch {
    return fallbackOrigin;
  }

  return fallbackOrigin;
}
