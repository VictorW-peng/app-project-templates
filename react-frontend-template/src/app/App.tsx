import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from 'react-router';

import type { AppRuntime } from '../bootstrap/create-app-runtime';
import { AppRuntimeProvider } from './providers/app-runtime-provider';
import { PlatformRuntimeProvider } from './providers/platform-runtime-provider';
import { ThemeProvider } from './providers/theme-provider';
import { GlobalErrorBoundary } from '../shared/components/global-error-boundary/GlobalErrorBoundary';
import { GlobalErrorNotice } from '../shared/components/global-error-notice/GlobalErrorNotice';
import { ModuleIdentityBridge } from './modules/ModuleIdentityBridge';

export function App({ runtime, startupError }: { runtime?: AppRuntime; startupError?: Error }) {
  if (startupError) {
    return (
      <main role="alert">
        <h1>Application startup failed</h1>
        <p>应用启动失败，请刷新页面；如果问题持续，请联系管理员。</p>
      </main>
    );
  }

  if (!runtime) {
    return (
      <main role="alert">
        <h1>Application startup failed</h1>
        <p>Runtime is not available.</p>
      </main>
    );
  }

  return (
    <AppRuntimeProvider runtime={runtime}>
      <PlatformRuntimeProvider platform={runtime.platform}>
        <QueryClientProvider client={runtime.queryClient}>
          <ThemeProvider
            theme={{
              theme: runtime.platform.theme,
              brandColor: runtime.config.ui.brandColor,
            }}
          >
            <GlobalErrorBoundary coordinator={runtime.errors}>
              <GlobalErrorNotice coordinator={runtime.errors} />
              <ModuleIdentityBridge />
              <RouterProvider router={runtime.router} />
            </GlobalErrorBoundary>
          </ThemeProvider>
        </QueryClientProvider>
      </PlatformRuntimeProvider>
    </AppRuntimeProvider>
  );
}
