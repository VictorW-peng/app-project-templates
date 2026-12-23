import { createContext, useContext, type ReactNode } from 'react';

import type { AppRuntime } from '../../bootstrap/create-app-runtime';

const AppRuntimeContext = createContext<AppRuntime | null>(null);

export function AppRuntimeProvider({
  runtime,
  children,
}: {
  runtime: AppRuntime;
  children: ReactNode;
}) {
  return <AppRuntimeContext value={runtime}>{children}</AppRuntimeContext>;
}

export function useAppRuntime(): AppRuntime {
  const runtime = useContext(AppRuntimeContext);

  if (!runtime) {
    throw new Error('useAppRuntime must be used inside AppRuntimeProvider');
  }

  return runtime;
}

export function useOptionalAppRuntime(): AppRuntime | null {
  return useContext(AppRuntimeContext);
}
