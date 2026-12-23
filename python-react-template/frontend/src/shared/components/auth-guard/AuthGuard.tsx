import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';

import { useAppRuntime } from '../../hooks/use-app-runtime';

export function AuthGuard({ children }: { children: ReactNode }) {
  const runtime = useAppRuntime();
  const location = useLocation();

  if (!runtime.config.auth.required || runtime.auth.getToken()) {
    return children;
  }

  return <Navigate to={runtime.config.auth.loginPath} replace state={{ from: location.pathname }} />;
}
